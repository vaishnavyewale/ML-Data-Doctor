"""Transport and temporary workspace handles. Durable ownership lives in SQL."""

import asyncio
import os
import secrets
import time
from contextlib import asynccontextmanager
from pathlib import Path
from threading import RLock
from typing import Literal
from urllib.parse import unquote

import pandas as pd
import yaml
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import select
from starlette.concurrency import run_in_threadpool
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import accounts, jobs, library, operations
from . import database as db
from .assistant import MODEL, Question, explain
from .config import MAX_BYTES, MAX_SESSIONS, TTL
from .contracts import load_contract, propose, validate
from .drift import compare
from .evaluation import Experiment
from .exports import render
from .preprocessing.engine import Plan, Settings
from .profiler.upload import Options, read_upload
from .versions import Workspace

sessions: dict[str, Workspace] = {}
lock = RLock()


def expire(removed=()):
    with lock:
        for key, ws in list(sessions.items()):
            if time.monotonic() - ws.touched >= TTL or ws.key in removed:
                del sessions[key]


async def sweep():
    while True:
        await asyncio.sleep(30)
        try:
            expire(await run_in_threadpool(db.cleanup))
            await run_in_threadpool(jobs.stale)
        except Exception:
            operations.logger.error("Maintenance failed")


@asynccontextmanager
async def lifespan(app):
    db.initialize()
    db.cleanup()
    jobs.stale()
    task = asyncio.create_task(sweep())
    try:
        yield
    finally:
        task.cancel()
        sessions.clear()
        db.engine.dispose()


app = FastAPI(title="ML Data Doctor", lifespan=lifespan, docs_url=None, redoc_url=None)
app.include_router(accounts.router)
app.include_router(operations.router)


def rejection(request: Request):
    """Reject invalid transport metadata before parsing an untrusted body."""
    if request.method == "POST":
        size = request.headers.get("content-length", "")
        limit = MAX_BYTES if request.url.path == "/api/upload" else 65536
        if request.headers.get("x-doctor") != "1":
            return JSONResponse({"detail": "Missing client header."}, 403)
        if not size.isdecimal() or len(size) > 10 or int(size) > limit:
            return JSONResponse(
                {"detail": "Request exceeds limit or lacks Content-Length."}, 413
            )
    if request.method == "DELETE" and request.headers.get("x-doctor") != "1":
        return JSONResponse({"detail": "Missing client header."}, 403)
    return None


@app.middleware("http")
async def guard(request: Request, call_next):
    response = rejection(request) or await operations.observe(request, call_next)
    response.headers.update(
        {
            "Cache-Control": "no-store",
            "Content-Security-Policy": "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:",
            "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
            "X-Content-Type-Options": "nosniff",
            "X-Frame-Options": "DENY",
            "Referrer-Policy": "no-referrer",
        }
    )
    return response


app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=os.getenv("DOCTOR_HOSTS", "localhost,127.0.0.1,testserver").split(
        ","
    ),
)


@app.exception_handler(RequestValidationError)
@app.exception_handler(ValidationError)
@app.exception_handler(yaml.YAMLError)
async def invalid(request, error):
    return JSONResponse(
        {"detail": "Invalid fields or format. Check types and required values."}, 422
    )


@app.exception_handler(ValueError)
async def failure(request, error):
    return JSONResponse(
        {
            "detail": str(error)[:200]
            if type(error) is ValueError
            and len(error.args) == 1
            and isinstance(error.args[0], str)
            and error.args[0].startswith(
                (
                    "Choose",
                    "Use",
                    "Missing",
                    "Review",
                    "Invalid",
                    "Record",
                    "Replace",
                    "Check",
                    "Expected",
                    "Cannot",
                    "Keep",
                    "Select",
                    "Split",
                    "Classification",
                    "A partition",
                    "Unsafe",
                    "No ",
                    "Resolve",
                    "Feature",
                    "One-hot",
                    "Incompatible",
                    "Expansion",
                    "At most",
                    "Insufficient",
                    "This ",
                    "Remove",
                    "Add ",
                    "Repeated",
                    "Specify",
                    "List ",
                    "Experiment",
                    "Too ",
                    "Fewer",
                    "Deduplicate",
                )
            )
            else "Invalid input. Check column types, values and step order."
        },
        422,
    )


def workspace(
    authorization: str = Header(default=""), owner=Depends(accounts.current)
) -> Workspace:
    with lock:
        expire()
        ws = (
            sessions.get(authorization[7:])
            if authorization.startswith("Bearer ")
            else None
        )
        if not ws or ws.owner != owner or (accounts.REQUIRED and not owner):
            raise HTTPException(
                401, "Session expired or unknown. Reopen or upload again."
            )
        ws.touched = time.monotonic()
    if owner:
        with db.transaction() as session:
            db.owned(session, owner, ws.key)
    return ws


def attach(ws, name):
    with lock:
        expire()
        if len(sessions) >= MAX_SESSIONS:
            raise HTTPException(429, "Close another workspace or wait for expiry.")
        token = secrets.token_urlsafe(32)
        sessions[token] = ws
    return dict(
        token=token,
        id=ws.key,
        name=name,
        columns=list(ws.source),
        rows=len(ws.source),
        history=ws.history,
        head=ws.head,
        settings=ws.cfg,
        before=ws.before,
        after=ws.applied[2] if ws.applied else None,
    )


@app.get("/api/info")
def info():
    return dict(maxBytes=MAX_BYTES, ttl=TTL, assistant=bool(MODEL))


@app.post("/api/upload")
async def upload(
    request: Request,
    extension: Literal[".csv", ".xlsx", ".parquet"],
    name: str = Query("Untitled", min_length=1, max_length=100),
    owner=Depends(accounts.current),
):
    if accounts.REQUIRED and not owner:
        raise HTTPException(401, "Sign in first.")
    if (
        any(ord(char) < 32 for char in name)
        or "/" in name
        or "\\" in name
        or name.strip() in {"", ".", ".."}
    ):
        raise HTTPException(422, "Choose a plain file name without a path.")
    if len(request.headers.get("x-import", "")) > 16384:
        raise HTTPException(413, "Import options exceed the size limit.")
    options = Options.model_validate_json(
        unquote(request.headers.get("x-import", "{}"))
    )
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > MAX_BYTES:
            raise HTTPException(413, "Upload too large.")
        data.extend(chunk)

    def ingest():
        raw = bytes(data)
        ws = Workspace(
            read_upload(raw, extension, options), owner, options=options.model_dump()
        )
        result = attach(ws, name)
        try:
            library.save(ws, raw, name, extension)
        except Exception:
            expire([ws.key])
            raise
        return result

    return await run_in_threadpool(ingest)


@app.post("/api/library/{key}/open")
def reopen(key: str, owner=Depends(accounts.require)):
    ws, name = library.load(owner, key)
    return attach(ws, name)


@app.delete("/api/library/{key}")
def delete(key: str, owner=Depends(accounts.require)):
    complete = db.purge(owner, key)
    expire([key])
    if not complete:
        return JSONResponse({"deleted": True, "cleanupPending": True}, status_code=202)
    return {"deleted": True}


@app.delete("/api/session")
def close(authorization: str = Header(default=""), ws: Workspace = Depends(workspace)):
    with lock:
        sessions.pop(authorization[7:], None)
    return {"closed": True}


@app.post("/api/fresh-analysis")
def fresh_analysis(ws: Workspace = Depends(workspace)):
    """Fork the original, never the active version or its fitted parameters."""
    with ws.mutex:
        fresh = Workspace(ws.source.copy(), ws.owner, options=dict(ws.options))
        if not ws.owner:
            return attach(fresh, "Original copy")
        with db.transaction() as session:
            saved = db.owned(session, ws.owner, ws.key)
            receipt = session.get(db.ObjectReceipt, ws.key)
        raw = library.verified_source(ws.key, receipt)
        name = saved.name[:88] + " (new split)"
        result = attach(fresh, name)
        try:
            library.save(fresh, raw, name, saved.extension)
        except Exception:
            expire([fresh.key])
            raise
        return result


@app.post("/api/analyze")
def analyze(cfg: Settings, ws: Workspace = Depends(workspace)):
    with ws.mutex:
        return ws.configure(cfg)


@app.post("/api/preview")
def preview(plan: Plan, ws: Workspace = Depends(workspace)):
    with ws.mutex:
        ws.pending = ()
        for op in plan.steps:
            if op.action not in {"constant", "ordinal"} and op.value is not None:
                raise ValueError(
                    f"Invalid {op.action} on {op.column}: remove the unused parameter."
                )
        ws.pending = ws.candidate(plan)
        return dict(ticket=ws.pending[0], after=ws.pending[2])


@app.post("/api/apply")
def apply(ticket: str = Header(alias="X-Preview"), ws: Workspace = Depends(workspace)):
    with ws.mutex:
        return ws.promote(ticket)


@app.post("/api/restore/{number}")
def restore(number: int, ws: Workspace = Depends(workspace)):
    with ws.mutex:
        return ws.restore(number)


@app.delete("/api/versions/{number}")
def retire(number: int, ws: Workspace = Depends(workspace)):
    with ws.mutex:
        return ws.delete_version(number)


@app.post("/api/ask")
def ask(question: Question, ws: Workspace = Depends(workspace)):
    if not ws.before:
        raise HTTPException(409, "Analyze first.")
    return {"answer": explain(ws.before, question)}


def selected(ws):
    if not ws.parts:
        raise HTTPException(409, "Analyze first.")
    return ws.applied[3] if ws.applied else ws.parts[0]


@app.get("/api/rows")
def rows(
    page: int = Query(0, ge=0, le=50000),
    column: str = "",
    q: str = "",
    descending: bool = False,
    condition: str = Query(
        "contains",
        pattern="^(contains|equals|starts|greater|less|between|missing|present)$",
    ),
    upper: str = "",
    size: int = Query(25, ge=1, le=100),
    ws: Workspace = Depends(workspace),
):
    frame = selected(ws)
    if column and column not in frame:
        raise ValueError("Choose an existing column.")
    if column:
        values = frame[column]
        if condition in ("missing", "present"):
            frame = frame[values.isna() if condition == "missing" else values.notna()]
        elif condition in ("greater", "less", "between"):
            import math

            try:
                lo = float(q)
                hi = float(upper) if condition == "between" else lo
                if (
                    not all(map(math.isfinite, (lo, hi)))
                    or lo > hi
                    or not pd.api.types.is_numeric_dtype(values)
                ):
                    raise ValueError()
            except ValueError as exc:
                raise ValueError(
                    "Use a numeric column and finite, ordered bounds."
                ) from exc
            frame = frame[
                values.gt(lo)
                if condition == "greater"
                else values.lt(lo)
                if condition == "less"
                else values.between(lo, hi)
            ]
        elif q:
            strings = values.astype("string").str.casefold()
            term = q.casefold()
            frame = frame[
                strings.eq(term)
                if condition == "equals"
                else strings.str.startswith(term, na=False)
                if condition == "starts"
                else strings.str.contains(term, regex=False, na=False)
            ]
        frame = frame.sort_values(column, ascending=not descending, kind="stable")
    view = frame.iloc[page * size : (page + 1) * size]
    return dict(
        rows=len(frame),
        columns=list(frame),
        sampleIds=view.index.tolist(),
        sample=view.astype(object).where(view.notna(), None).values.tolist(),
    )


@app.get("/api/relationship")
def relationship(
    x: str,
    y: str,
    z: str = "",
    group: str = "",
    aggregate: str = Query("mean", pattern="^(mean|median|sum)$"),
    ws: Workspace = Depends(workspace),
):
    """Bound visual data to original training features and exclude identifiers."""
    if not ws.parts:
        raise HTTPException(409, "Analyze first.")
    allowed = {c["name"] for c in ws.before["columns"] if c["role"] == "feature"}
    names = [n for n in (x, y, z, group) if n]
    frame = ws.parts[0]
    if (
        not x
        or not y
        or len(set(names)) != len(names)
        or set(names) - allowed
        or not all(pd.api.types.is_numeric_dtype(frame[c]) for c in (x, y, z) if c)
    ):
        raise ValueError("Choose distinct numeric features and an optional group.")
    data = frame[names].dropna()
    total = len(data)
    if z:
        if group:
            raise ValueError("Use grouping only for scatter plots.")
        data = data.groupby(x, as_index=False, sort=True)[[y, z]].agg(aggregate)
        if len(data) > 500:
            raise ValueError(
                "Choose an ordered feature with at most 500 distinct values."
            )
    elif total > 500:
        data = data.sample(500, random_state=42)
    return dict(
        total=total,
        points=data.values.tolist()
        if not group
        else [list(row) for row in data.itertuples(index=False, name=None)],
    )


@app.get("/api/contract")
def contract(ws: Workspace = Depends(workspace)):
    return ws.contract or propose(selected(ws)).model_dump()


class Document(BaseModel):
    text: str = Field(max_length=64000)
    approve: bool = False
    reference: str | None = None


@app.post("/api/contract")
def check_contract(doc: Document, ws: Workspace = Depends(workspace)):
    with ws.mutex:
        rule = load_contract(doc.text)
        frame = selected(ws)
        if doc.reference:
            ref, _ = library.load(ws.owner, doc.reference)
            if not ref.cfg:
                ref.configure(Settings())
            frame = selected(ref)
        result = validate(frame, rule)
        if doc.approve:
            db.append(ws, "contract", rule.model_dump())
            ws.contract = rule.model_dump()
        db.append(
            ws, "validation", dict(version=ws.head, reference=doc.reference, **result)
        )
        ws.results["validation"] = result
        return result


@app.get("/api/events")
def events(ws: Workspace = Depends(workspace)):
    if not ws.owner:
        raise HTTPException(401, "Sign in first.")
    with db.transaction() as session:
        records = session.scalars(
            select(db.Record)
            .where(db.Record.dataset == ws.key)
            .order_by(db.Record.sequence.desc())
            .limit(50)
        )
        return [
            dict(kind=r.kind, sequence=r.sequence, created=r.created, payload=r.payload)
            for r in records
        ]


@app.post("/api/evaluate")
def evaluate(options: Experiment, ws: Workspace = Depends(workspace)):
    with ws.mutex:
        if not ws.applied:
            raise HTTPException(409, "Apply an approved plan first.")
        result = jobs.experiment(ws, ws.applied[1], options)
        db.append(ws, "evaluation", dict(version=ws.head, **result))
        ws.results["evaluation"] = result
        return result


@app.post("/api/drift")
def drift(
    reference: str = "",
    version: int = 0,
    current: int | None = None,
    threshold: float = 0.2,
    ws: Workspace = Depends(workspace),
):
    with ws.mutex:
        ref = ws
        if reference and reference != ws.key:
            ref, _ = library.load(ws.owner, reference)
            if not ref.cfg:
                ref.configure(Settings())
        result = compare(
            jobs.frame(ref, version),
            selected(ws) if current is None else jobs.frame(ws, current),
            threshold,
            ignored=jobs.ignored_keys(ref, ws),
        )
        db.append(
            ws,
            "drift",
            dict(
                reference=reference,
                version=version,
                current=current if current is not None else ws.head,
                **result,
            ),
        )
        ws.results["drift"] = result
        return result


@app.post("/api/jobs/{key}")
def submit(key: str, task: jobs.Task, owner=Depends(accounts.require)):
    return dict(id=jobs.submit(owner, key, task))


@app.get("/api/jobs/{key}")
def job_list(key: str, owner=Depends(accounts.require)):
    with db.transaction() as session:
        db.owned(session, owner, key)
        items = session.execute(
            select(db.Job, db.JobStart.started)
            .outerjoin(db.JobStart, db.JobStart.id == db.Job.id)
            .where(db.Job.dataset == key)
            .order_by(db.Job.created.desc())
            .limit(30)
        )
        return [
            dict(
                id=j.id,
                state=j.state,
                kind=j.request.get("kind", "unknown"),
                created=j.created,
                updated=j.updated,
                started=started,
                version=j.request.get("version", 0),
            )
            for j, started in items
        ]


@app.get("/api/job/{key}")
def job(key: str, owner=Depends(accounts.require)):
    with db.transaction() as session:
        item = session.get(db.Job, key)
        if not item:
            raise HTTPException(404, "Unavailable job.")
        db.owned(session, owner, item.dataset)
        return dict(state=item.state, result=item.result)


@app.post("/api/job/{key}/retry")
def retry(key: str, owner=Depends(accounts.require)):
    with db.transaction() as session:
        item = session.get(db.Job, key)
        if not item:
            raise HTTPException(404, "Unavailable job.")
        db.owned(session, owner, item.dataset)
        if item.state != "failed":
            raise HTTPException(409, "Only failed tasks can be retried.")
        task = jobs.Task.model_validate(item.request)
    return {"id": jobs.submit(owner, item.dataset, task)}


@app.delete("/api/job/{key}")
def cancel(key: str, owner=Depends(accounts.require)):
    job(key, owner)
    jobs.finish(key, "cancelled")
    return job(key, owner)


@app.get("/api/export/{kind}")
def export(kind: str, ws: Workspace = Depends(workspace)):
    with ws.mutex:
        return render(ws, kind)


dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if dist.is_dir():
    app.mount("/", StaticFiles(directory=dist, html=True))
