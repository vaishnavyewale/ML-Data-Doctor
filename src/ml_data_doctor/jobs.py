"""Durable job status, local bounded execution or a dedicated RQ process."""

import os
import time
from concurrent.futures import ThreadPoolExecutor
from threading import Lock
from typing import Literal

from fastapi import HTTPException
from prometheus_client import Counter, Gauge, Histogram
from pydantic import BaseModel, ConfigDict, Field
from redis import Redis
from rq import Queue, Worker
from rq.serializers import JSONSerializer
from sqlalchemy import select, update

from . import database as db
from .config import MAX_SECONDS
from .drift import compare
from .evaluation import Experiment, evaluate
from .library import load
from .preprocessing.engine import Plan, Settings
from .roles import identifiers

URL = os.getenv("DOCTOR_REDIS")
pool = ThreadPoolExecutor(1, thread_name_prefix="doctor")
guard = Lock()
duration = Histogram(
    "doctor_operation_seconds", "Background operation duration", ["operation"]
)
queued = Histogram("doctor_queue_seconds", "Wait until work begins")
finished = Counter("doctor_jobs", "Completed jobs", ["state"])
active = Gauge("doctor_active_jobs", "Running processes")


class Task(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: Literal["profile", "preprocess", "evaluation", "drift"]
    settings: Settings
    plan: Plan = Field(default_factory=lambda: Plan(steps=[]))
    experiment: Experiment = Field(default_factory=Experiment)
    reference: str | None = None
    version: int = Field(default=0, ge=0)
    referenceVersion: int = Field(default=0, ge=0)
    threshold: float = Field(default=0.2, gt=0, le=1)


def queue():
    return Queue(
        "doctor",
        connection=Redis.from_url(URL, socket_connect_timeout=3),
        serializer=JSONSerializer,
    )


def healthy():
    return bool(Worker.all(connection=queue().connection)) if URL else True


def finish(key, state, result=None):
    with db.transaction() as session:
        changed = session.execute(
            update(db.Job)
            .where(db.Job.id == key, db.Job.state.in_(["running", "queued"]))
            .values(state=state, result=result)
        )
        if changed.rowcount:
            finished.labels(state).inc()


def perform(key):
    with db.transaction() as session:
        change = session.execute(
            update(db.Job)
            .where(db.Job.id == key, db.Job.state == "queued")
            .values(state="running")
        )
        if not change.rowcount:
            return
        session.add(db.JobStart(id=key))
        job = session.get(db.Job, key)
        owner = session.get(db.Dataset, job.dataset).owner
        queued.observe(max(0, time.time() - job.created))
    start = time.monotonic()

    def check():
        if time.monotonic() - start > MAX_SECONDS:
            raise TimeoutError()
        with db.transaction() as session:
            if (
                session.scalar(select(db.Job.state).where(db.Job.id == key))
                != "running"
            ):
                raise InterruptedError()

    try:
        task = Task(**job.request)
        with active.track_inprogress(), duration.labels(task.kind).time():
            ws, _ = load(owner, job.dataset)
            if task.version:
                ws.restore(task.version, persist=False)
                if task.kind == "evaluation" and ws.applied[1] != task.plan:
                    raise ValueError("Select the saved plan for this version.")
            elif ws.cfg and ws.cfg != task.settings:
                ws.change_analysis(task.settings)
            report = ws.configure(task.settings)
            check()
            if task.kind == "profile":
                result = ws.applied[2] if task.version else report
            elif task.kind == "preprocess":
                result = ws.candidate(task.plan)[2]
            elif task.kind == "drift":
                ref, _ = load(owner, task.reference)
                if not ref.cfg:
                    ref.configure(Settings())
                result = compare_versions(
                    ref, task.referenceVersion, ws, task.version, task.threshold
                )
            else:
                result = experiment(ws, task.plan, task.experiment, check)
            check()
            finish(key, "completed", result)
    except InterruptedError:
        finish(key, "cancelled")
    except TimeoutError:
        finish(
            key,
            "failed",
            {"detail": "Processing limit reached. Try fewer folds or a smaller input."},
        )
    except ValueError:
        finish(
            key,
            "failed",
            {
                "detail": "Invalid task input. Review feature roles, class support, split and step order."
            },
        )
    except HTTPException as exc:
        finish(
            key,
            "failed",
            {
                "detail": "Storage unavailable. Verify the original before retrying."
                if exc.status_code == 503
                else "Workspace or version unavailable. Reopen the dataset and verify the saved recipe."
            },
        )
    except OSError:
        finish(
            key,
            "failed",
            {
                "detail": "Storage unavailable. Check the original object before retrying."
            },
        )
    except Exception:
        finish(
            key,
            "failed",
            {
                "detail": "Check feature roles, fold support, schema and processing budget."
            },
        )


def ignored_keys(ref, ws):
    return identifiers(ref.parts[0], ref.cfg) | identifiers(ws.parts[0], ws.cfg)


def frame(ws, version):
    return ws.materialize(version)[3] if version else ws.parts[0]


def compare_versions(ref, reference_version, ws, current_version, threshold):
    def snapshot(work, number):
        if number and number != work.head:
            from .versions import Workspace

            copy = Workspace(work.source, history=work.history, name=work.name)
            copy.restore(number, persist=False)
            work = copy
        return work, work.applied[3] if number else work.parts[0]

    left, a = snapshot(ref, reference_version)
    right, b = snapshot(ws, current_version)
    result = compare(a, b, threshold, ignored=ignored_keys(left, right))
    expected = []
    if ref.key == ws.key and current_version and current_version != reference_version:
        for step in right.applied[1].steps:
            if (
                step.action == "onehot"
                and step.column in result["removed"]
                and any(c.startswith(step.column + "__") for c in result["added"])
            ):
                expected.append(step.column)
    result.update(
        referenceName=ref.name,
        currentName=ws.name,
        referenceVersion=reference_version,
        currentVersion=current_version,
        referenceRows=len(a),
        currentRows=len(b),
        encoded=expected,
        target=right.cfg.target,
        stable=sum(f["status"] == "stable" for f in result["features"]),
    )
    return result


def experiment(ws, plan, options, check=lambda: None):
    if not ws.cfg or not ws.cfg.target:
        raise ValueError("Choose a supervised split first.")
    if ws.before["readiness"]["blockers"]:
        raise ValueError(
            "Resolve blocking leakage or integrity issues before evaluation."
        )
    train = ws.parts[0]
    result = evaluate(ws.source.loc[train.index], ws.cfg, plan, options, check)
    result.update(
        settings=ws.cfg.model_dump(mode="json"),
        steps=plan.model_dump()["steps"],
        training=len(train),
        testing=ws.before["heldOut"],
        inputs=list(train),
        identifiers=sorted(identifiers(train, ws.cfg)),
        split=ws.before["readiness"]["strategy"],
    )
    return result


def submit(owner, key, task):
    if task.kind == "evaluation" and (
        not task.settings.target
        or task.settings.task == "explore"
        or not task.settings.holdout
    ):
        raise HTTPException(
            422,
            "Choose classification or regression, a target and a holdout before evaluation.",
        )
    if task.kind == "drift" and not task.reference:
        raise HTTPException(422, "Choose a reference dataset before drift analysis.")
    payload = task.model_dump(mode="json")
    with guard, db.transaction() as session:
        dataset = db.owned(session, owner, key)
        if db.engine.dialect.name == "postgresql":
            session.refresh(dataset, with_for_update=True)
        if task.kind == "drift":
            db.owned(session, owner, task.reference)
        pending = list(
            session.scalars(
                select(db.Job).where(db.Job.state.in_(["queued", "running"]))
            )
        )
        for item in pending:
            if item.dataset == key and item.request == payload:
                return item.id
        if len(pending) >= 12:
            raise HTTPException(429, "Queue full.")
        job_id = db.uid()
        session.add(db.Job(id=job_id, dataset=key, request=payload, state="queued"))
    try:
        if URL:
            queue().enqueue(perform, job_id, job_timeout=MAX_SECONDS, result_ttl=0)
        else:
            pool.submit(perform, job_id)
    except Exception as exc:
        finish(
            job_id,
            "failed",
            {"detail": "Queue unavailable. Retry when the worker and Redis are ready."},
        )
        raise HTTPException(503, "Queue unavailable.") from exc
    return job_id


def stale():
    """Expire lost claims independently of the maximum queue wait."""
    now = time.time()
    with db.transaction() as session:
        for state, budget in (
            ("running", MAX_SECONDS + 30),
            ("queued", MAX_SECONDS * 14),
        ):
            expired = session.execute(
                update(db.Job)
                .where(db.Job.state == state, db.Job.updated < now - budget)
                .values(
                    state="failed",
                    result={"detail": "Job expired. Submit again to retry."},
                )
            )
            if expired.rowcount:
                finished.labels("failed").inc(expired.rowcount)
