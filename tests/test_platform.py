import io
import json
import os
import subprocess
import sys
import time
from pathlib import Path
from zipfile import ZipFile

import pandas as pd
import pytest
from fastapi.testclient import TestClient
from pypdf import PdfReader

from ml_data_doctor import database, jobs, operations, storage
from ml_data_doctor.api import app
from ml_data_doctor.contracts import main
from ml_data_doctor.replay import replay

DATA = (
    "x,city,y\n"
    + "".join(f"{i},{'AA' if i % 4 < 2 else 'BB'},{i % 2}\n" for i in range(80))
).encode()
CFG = {"task": "classification", "target": "y", "holdout": 0.2}
PLAN = {"steps": [{"action": "scale", "column": "x"}]}


@pytest.fixture
def client():
    operations.buckets.clear()
    with TestClient(app, headers={"X-Doctor": "1"}) as c:
        yield c


def signup(c):
    data = dict(name=database.uid(), password=database.uid())
    assert c.post("/api/register", json=data).status_code == 200
    assert c.post("/api/login", json=data).status_code == 200
    return data


def create(c, data=DATA):
    result = (
        c.post("/api/upload?extension=.csv&name=synthetic", content=data)
        .raise_for_status()
        .json()
    )
    c.headers["Authorization"] = "Bearer " + result["token"]
    return result["id"]


def apply(c, plan=PLAN, status=200):
    ticket = c.post("/api/preview", json=plan).raise_for_status().json()["ticket"]
    res = c.post("/api/apply", headers={"X-Preview": ticket})
    assert res.status_code == status, res.text
    return res.json()


def test_ownership_and_history(client):
    c = client
    assert c.get("/ready").status_code == 200
    assert c.get("/health").json()["status"] == "alive"
    data = signup(c)
    key = create(c)
    c.post("/api/analyze", json=CFG).raise_for_status()
    assert apply(c)[0]["version"] == 1
    assert apply(c, {"steps": []})[-1]["parent"] == 1
    assert c.post("/api/restore/1", json={}).json()["after"]["score"] == 100
    assert c.delete("/api/versions/1").status_code == 409
    assert c.delete("/api/versions/2").status_code == 200
    assert c.get("/api/library?q=syn").json()[0]["id"] == key
    c.post("/api/logout", json={})
    signup(c)
    assert c.get("/api/rows").status_code == 401
    assert c.post(f"/api/library/{key}/open", json={}).status_code == 404
    assert c.delete("/api/library/" + key).status_code == 404
    c.post("/api/login", json=data).raise_for_status()

    def reopen():
        r = c.post(f"/api/library/{key}/open", json={}).raise_for_status().json()
        assert r["head"] == 1
        return "Bearer " + r["token"]

    first, second = reopen(), reopen()
    c.headers["Authorization"] = first
    # Make a real edit so the second writer is stale even with idempotent apply.
    assert apply(c, {"steps": [dict(action="robust", column="x")]})[-1]["version"] == 3
    c.headers["Authorization"] = second
    apply(c, status=409)
    assert c.delete("/api/library/" + key).json()["deleted"]
    with pytest.raises(FileNotFoundError):
        storage.get(key)
    assert c.get("/api/rows").status_code == 401


def test_roundtrip(client, tmp_path):
    c = client
    signup(c)
    ref = create(c, DATA.replace(b"AA", b"CC"))
    key = create(c)
    assert (
        c.post("/api/analyze", json=CFG).json()["readiness"]["categories"]["target"]
        == 100
    )
    apply(c)
    assert c.get("/api/rows?column=city&q=AA").json()["rows"] > 0
    doc = c.get("/api/contract").json()
    result = c.post(
        "/api/contract", json=dict(text=json.dumps(doc), approve=True, reference=ref)
    ).json()
    assert result["valid"]
    assert (
        c.post("/api/drift?reference=" + ref, json={}).json()["features"][1][
            "newCategories"
        ]
        == 1
    )
    assert (
        c.post("/api/evaluate", json={"model": "dummy"}).json()["results"][0][
            "summary"
        ]["accuracy"]["n"]
        == 3
    )
    assert len(c.get("/api/events").json()) >= 5
    for kind in ["quality", "evaluation", "drift", "readiness"]:
        payload = c.get("/api/export/" + kind).raise_for_status().content
        assert payload.startswith(b"%PDF")
        pages = PdfReader(io.BytesIO(payload), strict=True).pages
        marker = {
            "evaluation": "Fold mean accuracy",
            "quality": "Quality score",
            "drift": "Population stability",
            "readiness": "Heuristic readiness",
        }[kind]
        assert marker in pages[0].extract_text()
        assert b"210 8 re f" in pages[0].get_contents().get_data()
        for i, page in enumerate(pages, 1):
            assert f"Page {i}" in page.extract_text()
        if dest := os.getenv("DOCTOR_SAMPLE_DIR"):
            with (Path(dest) / (kind + ".pdf")).open("xb") as out:
                out.write(payload)
    for kind in ["parquet", "excel", "yaml", "contract", "schema", "python", "test"]:
        assert c.get("/api/export/" + kind).status_code == 200
    source = tmp_path / "raw.csv"
    source.write_bytes(DATA)
    with ZipFile(io.BytesIO(c.get("/api/export/bundle").content)) as z:
        z.extractall(tmp_path)
        expected = pd.read_csv(io.BytesIO(z.read("clean.csv")))
    replay(source, tmp_path / "config.json", tmp_path / "replayed")
    pd.testing.assert_frame_equal(
        expected, pd.read_csv(tmp_path / "replayed/clean.csv")
    )
    env = {**os.environ, "PYTHONPATH": str(tmp_path)}
    subprocess.run(
        [
            sys.executable,
            "-c",
            "from preprocessing_pipeline import fit; fit('raw.csv')[0].to_csv('actual.csv',index=False)",
        ],
        cwd=tmp_path,
        env=env,
        check=True,
        timeout=90,
    )
    pd.testing.assert_frame_equal(expected, pd.read_csv(tmp_path / "actual.csv"))
    assert c.delete("/api/library/" + key).status_code == 200


def test_jobs(client, monkeypatch):
    c = client
    signup(c)
    key = create(c)

    def submit(kind):
        return (
            c.post("/api/jobs/" + key, json=dict(kind=kind, settings=CFG, plan=PLAN))
            .raise_for_status()
            .json()["id"]
        )

    job = submit("profile")
    for _ in range(150):
        state = c.get("/api/job/" + job).json()
        if state["state"] == "completed":
            break
        time.sleep(0.03)
    assert state["result"]["rows"] == 64
    monkeypatch.setattr(jobs.pool, "submit", lambda *a: None)
    job = submit("evaluation")
    assert submit("evaluation") == job
    assert c.delete("/api/job/" + job).json()["state"] == "cancelled"
    jobs.perform(job)
    assert c.get("/api/job/" + job).json()["state"] == "cancelled"
    bad = submit("preprocess")
    monkeypatch.setattr(jobs, "load", lambda *_: (_ for _ in ()).throw(OSError()))
    jobs.perform(bad)
    assert c.get("/api/job/" + bad).json()["state"] == "failed"
    assert len(c.get("/api/jobs/" + key).json()) == 3


def test_excel_safety(client):
    create(client, b"city,n\n=untrusted,1\nA,2")
    client.post("/api/analyze", json={})
    apply(client, {"steps": []})
    assert b"'=untrusted" in client.get("/api/export/clean").content


def test_cli(tmp_path, monkeypatch):
    d = tmp_path / "data.csv"
    d.write_bytes(DATA)
    p = tmp_path / "contract.yaml"
    monkeypatch.setattr(sys, "argv", ["contracts", str(d), str(p)])
    assert main() == 2
    p.write_text("columns: {x: {kind: number, minimum: 1}}")
    assert main() == 1
    p.write_text("columns: {x: {kind: number, minimum: 0}}")
    assert main() == 0


def test_migration(tmp_path):
    env = {
        **os.environ,
        "DOCTOR_DATABASE": "sqlite:///" + (tmp_path / "test.db").as_posix(),
    }
    for args in (["upgrade", "head"], ["check"]):
        subprocess.run(
            [sys.executable, "-m", "alembic", *args], env=env, check=True, timeout=45
        )


@pytest.mark.parametrize("role", ["identifiers", "group", "time", "unavailable"])
def test_excluded_derivatives(role):
    from ml_data_doctor.evaluation import candidate
    from ml_data_doctor.preprocessing.engine import Plan, Settings

    cfg = Settings(
        **CFG, **{role: ["city"] if role in ("identifiers", "unavailable") else "city"}
    )
    frame = pd.read_csv(io.BytesIO(DATA))
    plan = Plan(steps=[{"action": "onehot", "column": "city"}])
    with pytest.raises(ValueError, match="excluded columns"):
        candidate(frame.iloc[:60], frame.iloc[60:], cfg, "selected", plan)


def test_lost_claim_and_invalid_payload(client, monkeypatch):
    signup(client)
    key = create(client)
    monkeypatch.setattr(jobs.pool, "submit", lambda *args: None)

    def submit():
        return (
            client.post("/api/jobs/" + key, json={"kind": "profile", "settings": {}})
            .raise_for_status()
            .json()["id"]
        )

    first = submit()
    with database.transaction() as session:
        row = session.get(database.Job, first)
        row.state = "running"
        row.updated = time.time() - jobs.MAX_SECONDS - 31
    jobs.stale()
    jobs.finish(first, "completed", {})
    assert client.get("/api/job/" + first).json()["state"] == "failed"
    retry = submit()
    assert retry != first
    with database.transaction() as session:
        session.get(database.Job, retry).request = {}
    jobs.perform(retry)
    assert client.get("/api/job/" + retry).json()["state"] == "failed"


def test_storage_endpoint_rejects_inline_credentials(monkeypatch):
    monkeypatch.setenv("DOCTOR_ENDPOINT", "https://example:secret@localhost")
    with pytest.raises(RuntimeError, match="endpoint"):
        storage.remote()


def test_visual_data_and_security(client):
    create(client)
    result = client.post("/api/analyze", json=CFG).raise_for_status()
    assert "frame-ancestors 'none'" in result.headers["content-security-policy"]
    assert client.get("/api/relationship?x=x&y=y").status_code == 422
    page = (
        client.get("/api/rows?column=x&condition=between&q=10&upper=20&size=5")
        .raise_for_status()
        .json()
    )
    assert len(page["sample"]) <= 5 and all(10 <= r[0] <= 20 for r in page["sample"])
    assert client.get("/api/rows?column=city&condition=greater&q=3").status_code == 422
    assert (
        client.get("/api/rows?column=x&condition=between&q=20&upper=10").status_code
        == 422
    )
    assert client.get("/api/rows?column=invalid").status_code == 422
    assert client.get("/api/rows?size=101").status_code == 422
    assert client.get("/api/rows?column=city&condition=starts&q=a").json()["rows"] > 0


def test_queue_prerequisites(client):
    signup(client)
    key = create(client)
    for kind in ("evaluation", "drift"):
        assert (
            client.post(
                "/api/jobs/" + key, json={"kind": kind, "settings": {}}
            ).status_code
            == 422
        )


def test_corrupt_source_and_deferred_delete(client, monkeypatch):
    signup(client)
    key = create(client)
    raw = storage.get(key)
    with monkeypatch.context() as patch:
        patch.setattr(storage, "get", lambda _: b"x,y\n0,1")
        assert client.post(f"/api/library/{key}/open", json={}).status_code == 409

    def offline(_):
        raise OSError("synthetic outage")

    with monkeypatch.context() as patch:
        patch.setattr(storage, "remove", offline)
        response = client.delete("/api/library/" + key)
        assert response.status_code == 202 and response.json()["cleanupPending"]
        assert storage.get(key) == raw
        assert client.post(f"/api/library/{key}/open", json={}).status_code == 404
    with monkeypatch.context() as patch:
        patch.setattr(storage, "location", lambda: "different backend")
        database.cleanup()
        assert storage.get(key) == raw
    database.cleanup()
    with pytest.raises(FileNotFoundError):
        storage.get(key)
    assert database.remove_pending(key)


def test_rollback_preserves_original(client, monkeypatch):
    signup(client)
    key = create(client)
    from sqlalchemy.orm import Session

    with monkeypatch.context() as patch:

        def rollback(self, obj):
            raise RuntimeError("failed SQL delete")

        patch.setattr(Session, "delete", rollback)
        assert client.delete("/api/library/" + key).status_code == 500
    database.cleanup()
    assert storage.get(key) == DATA
    assert client.post(f"/api/library/{key}/open", json={}).status_code == 200


def test_retry_is_owned_and_terminal(client, monkeypatch):
    account = signup(client)
    key = create(client)
    monkeypatch.setattr(jobs.pool, "submit", lambda *a: None)
    first = client.post(
        "/api/jobs/" + key, json=dict(kind="profile", settings={})
    ).json()["id"]
    retry = "/api/job/" + first + "/retry"
    assert client.post(retry, json={}).status_code == 409
    jobs.finish(first, "failed")
    signup(client)
    assert client.post(retry, json={}).status_code == 404
    client.post("/api/login", json=account).raise_for_status()
    second = client.post(retry, json={}).raise_for_status().json()["id"]
    assert first != second and client.post(retry, json={}).json()["id"] == second
    jobs.perform(second)
    latest = client.get("/api/jobs/" + key).json()[0]
    assert latest["state"] == "completed"
    assert latest["created"] <= latest["started"] <= latest["updated"]


def test_upload_transport_and_log_privacy(client, caplog):
    import logging

    secret = "internal-synthetic-value"
    caplog.set_level(logging.INFO, logger="uvicorn.error")
    assert (
        client.post(
            "/api/upload?extension=.csv&name=../directory", content=DATA
        ).status_code
        == 422
    )
    assert client.post("/api/upload?extension=.exe", content=DATA).status_code == 422
    result = client.post(
        "/api/upload?extension=.csv&name=" + secret,
        content=("x,y\n" + secret + ",1").encode(),
    )
    token = result.raise_for_status().json()["token"]
    client.headers["Authorization"] = "Bearer " + token
    assert client.post("/api/analyze", json={}).status_code == 200
    assert secret not in caplog.text and token not in caplog.text
    assert "no-store" in result.headers["cache-control"]
    assert result.headers["x-content-type-options"] == "nosniff"
    assert "frame-ancestors 'none'" in result.headers["content-security-policy"]
    assert "camera=()" in result.headers["permissions-policy"]


def test_supervised_fork_never_uses_processed_input(client):
    signup(client)
    key = create(client)
    client.post("/api/analyze", json={}).raise_for_status()
    apply(client)
    fresh = client.post("/api/fresh-analysis", json={}).raise_for_status().json()
    assert fresh["head"] == 0 and not fresh["history"] and fresh["id"] != key
    assert storage.get(fresh["id"]) == storage.get(key) == DATA
    client.headers["Authorization"] = "Bearer " + fresh["token"]
    result = client.post("/api/analyze", json=CFG).raise_for_status().json()
    assert result["heldOut"] == 16 and result["rows"] == 64
    original = (
        client.post("/api/library/" + key + "/open", json={}).raise_for_status().json()
    )
    assert original["head"] == 1 and original["settings"]["task"] == "explore"


def test_typed_filter_sort_and_pages(client):
    create(
        client,
        b"employee_id,age\n00025,25\n00002,25.0\n00003,-2.5\n00004,\n00005,25\n00006,25\n",
    )
    client.post("/api/analyze", json={}).raise_for_status()

    def rows(q, column="age", condition="equals", **kwargs):
        return (
            client.get(
                "/api/rows",
                params=dict(q=q, column=column, condition=condition, **kwargs),
            )
            .raise_for_status()
            .json()
        )

    assert rows("25") == rows("25.0")
    assert rows("25")["rows"] == 4
    assert rows("25", sort="employee_id", page=1, size=2, descending=True)[
        "sampleIds"
    ] == [4, 1]
    assert rows("25", "employee_id")["rows"] == 0
    assert rows("00025", "employee_id")["sampleIds"] == [0]
    assert rows("00025", condition="contains")["rows"] == 0
    assert rows("-2.50")["sampleIds"] == [2]
    assert rows("", condition="missing")["sampleIds"] == [3]
    assert rows("-3", condition="between", upper="-2.49")["rows"] == 1
    for query in ("bad", "NaN", "Inf", "9e308", ""):
        assert (
            client.get(
                "/api/rows", params={"q": query, "column": "age", "condition": "equals"}
            ).status_code
            == 422
        )


def test_paired_history_and_explicit_test(client):
    signup(client)
    key = create(client)
    client.post("/api/analyze", json={}).raise_for_status()
    apply(client, {"steps": []})
    cfg = {**CFG, "availability_confirmed": True}
    client.post("/api/change-analysis", json=cfg).raise_for_status()
    apply(client)
    options = dict(models=["linear", "tree"], folds=3, metric="f1")
    result = client.post("/api/evaluate", json=options).raise_for_status().json()
    assert result["version"] == 2 and len(result["assignments"]) == 3
    assert [r["model"] for r in result["results"]] == ["linear", "tree", "dummy"]
    for row in result["results"]:
        assert row["strategy"] == "selected"
        assert sum(f["validation"] for f in row["folds"]) == 64
        assert row["folds"][0]["preparation"]["encoded"] == ["city"]
        assert row["folds"][0]["preparation"]["excluded"] == ["y"]
        assert row["folds"][0]["preparation"]["steps"] == [
            {"action": "scale", "column": "x", "value": None}
        ]
        assert "matrix" in row["folds"][0]
    second = client.post("/api/evaluate", json=options).raise_for_status().json()
    assert (
        second["assignments"] == result["assignments"]
        and second["run"] != result["run"]
    )
    pick = dict(run=result["run"], model="tree", strategy="selected")
    assert (
        client.post("/api/final", json={**pick, "model": "forest"}).status_code == 422
    )
    final = client.post("/api/final", json=pick).raise_for_status().json()
    assert (
        final["settings"]["task"] == "classification" and "accuracy" in final["metrics"]
    )
    assert final["testing"] == 16 and not final["repeated"]
    assert client.post("/api/final", json=pick).status_code == 409
    assert client.post("/api/final", json={**pick, "acknowledge": True}).json()[
        "repeated"
    ]
    original = client.post("/api/restore/1", json={}).raise_for_status().json()
    assert original["settings"]["task"] == "explore" and original["after"]["rows"] == 80
    assert client.post("/api/final", json=pick).status_code == 409
    reopened = (
        client.post(f"/api/library/{key}/open", json={}).raise_for_status().json()
    )
    client.headers["Authorization"] = "Bearer " + reopened["token"]
    records = client.get("/api/experiments").raise_for_status().json()
    assert records["tested"] and len(records["runs"]) == 4
    assert records["evaluated"] == [2] and not records["more"]
    assert client.post("/api/restore/2", json={}).json()["before"]["heldOut"] == 16
    assert client.post("/api/final", json=pick).status_code == 409


def test_missing_target_and_worker_version(client, monkeypatch):
    signup(client)
    data = DATA.replace(b"0,AA,0", b"0,AA,", 1) + b"1,AA,1\n"
    key = create(client, data)
    info = client.get("/api/eligibility?column=y").json()
    assert info.pop("columns") == ["x", "city", "y"]
    assert info.pop("sample") == [["0", "AA", None]]
    assert info == dict(missing=1, visible=1, indices=[0], duplicates=1, labelled=80)
    assert client.post("/api/analyze", json=CFG).status_code == 422
    settings = dict(CFG, exclude_missing_target=True, deduplicate_before_split=True)
    report = client.post("/api/analyze", json=settings).raise_for_status().json()
    assert report["rows"] + report["heldOut"] == 79
    assert report["readiness"]["categories"]["leakage"] is None
    assert storage.get(key) == data
    plan = {"steps": [{"action": "onehot", "column": "city"}]}
    apply(client, plan)
    monkeypatch.setattr(jobs.pool, "submit", lambda *args: None)
    payload = dict(version=1, settings=settings, plan=plan)
    profile = client.post(
        f"/api/jobs/{key}", json=dict(payload, kind="profile")
    ).json()["id"]
    cv = client.post(
        f"/api/jobs/{key}",
        json=dict(
            payload,
            kind="evaluation",
            experiment=dict(models=["tree", "linear"], folds=2),
        ),
    ).json()["id"]
    apply(client, PLAN)
    jobs.perform(profile)
    result = client.get("/api/job/" + profile).json()["result"]
    assert "city" not in [c["name"] for c in result["columns"]]
    jobs.perform(cv)
    assert client.post("/api/collect/" + cv, json={}).status_code == 409
    client.post("/api/restore/1", json={}).raise_for_status()
    event = client.post("/api/collect/" + cv, json={}).raise_for_status().json()
    assert event["options"]["folds"] == 2 and len(event["results"]) == 3
    assert client.post("/api/collect/" + cv, json={}).json()["run"] == event["run"]


def test_issue_rows_and_reviewed_employee_cohort(client):
    from ml_data_doctor.samples import employees

    signup(client)
    key = create(client, employees())
    report = client.post("/api/analyze", json={}).json()

    def inspect(kind):
        issue = next(i for i in report["issues"] if i["kind"] == kind)
        return client.get(f"/api/issues/{issue['id']}/rows").raise_for_status().json()

    duplicates = inspect("duplicates")
    assert duplicates["totalGroups"] == 2 and duplicates["indices"] == [6, 98, 7, 99]
    assert duplicates["kept"] == [True, False, True, False]
    assert inspect("missing")["indices"] == list(range(6))
    outliers = inspect("outliers")
    assert outliers["indices"] == [97] and outliers["sample"][0][3] == 950000
    assert outliers["proposed"] == [outliers["high"]]
    cfg = dict(
        task="regression", target="salary", holdout=0.2, deduplicate_before_split=True
    )
    report = client.post("/api/change-analysis", json=cfg).raise_for_status().json()
    assert (report["rows"], report["heldOut"]) == (78, 20)
    assert report["unlabelled"] == 0 and report["duplicatesExcluded"] == 2
    assert storage.get(key) == employees()
    plan = {
        "steps": [
            {"action": "median", "column": "age"},
            {"action": "onehot", "column": "team"},
        ]
    }
    saved = apply(client, plan)
    assert saved[0]["impacts"][1] == 78
    drift = client.post("/api/drift?threshold=0.15", json={}).raise_for_status().json()
    assert drift["encoded"] == ["team"] and drift["target"] == "salary"
    assert (
        drift["excludedIdentifiers"] == ["employee_id"] and drift["threshold"] == 0.15
    )
    assert drift["referenceRows"] == drift["currentRows"] == 78
    assert client.get("/api/library/" + key + "/versions").json() == [
        {"version": 1, "rows": 78}
    ]
    client.post("/api/logout", json={})
    assert client.get("/api/issues/I1/rows").status_code == 401
    assert client.get("/api/experiments").status_code == 401


def test_validation_evidence_pages_and_disabled_rules(client):
    create(client)
    client.post("/api/analyze", json={}).raise_for_status()
    rule = dict(
        columns={
            "x": {"kind": "number", "minimum": 25},
            "y": {"kind": "number", "minimum": 99, "enabled": False},
        }
    )
    document = dict(text=json.dumps(rule))
    result = client.post("/api/contract", json=document).raise_for_status().json()
    assert result["failed"] == 1 and result["checked"] == result["passed"] + 1
    assert result["violations"][0]["indices"] == list(range(20))
    more = client.post("/api/contract?evidence=0&page=1", json=document).json()
    assert [r[0] for r in more["sample"]] == more["indices"] == list(range(20, 25))
    rule["columns"]["x"]["maximum"] = 1
    assert (
        client.post("/api/contract", json=dict(text=json.dumps(rule))).status_code
        == 422
    )


def test_setup_keeps_reserved_records_out_of_alternative_target_sample(client):
    create(
        client, b"x,other,y\n" + b"".join(f"{i},,{i % 2}\n".encode() for i in range(80))
    )
    client.post("/api/analyze", json=CFG).raise_for_status()
    info = client.get("/api/eligibility?column=other").raise_for_status().json()
    assert info["missing"] == 80 and info["visible"] == 64
    assert set(info["indices"]) <= set(
        client.get("/api/rows?size=100").json()["sampleIds"]
    )


def test_repeat_plan_only_noops_for_active_unchanged_version(client):
    signup(client)
    create(client)
    client.post("/api/analyze", json=CFG).raise_for_status()
    saved = apply(client)
    repeated = client.post("/api/preview", json=PLAN).json()
    assert repeated["alreadyApplied"]
    headers = {"X-Preview": repeated["ticket"]}
    assert client.post("/api/apply", headers=headers).json() == saved
    assert client.post("/api/apply", headers=headers).status_code == 409
    assert len(apply(client, {"steps": []})) == 2
    client.post("/api/restore/1", json={}).raise_for_status()
    assert len(apply(client)) == 2
    client.post("/api/change-analysis", json=dict(CFG, seed=19)).raise_for_status()
    assert len(apply(client)) == 3


def test_version_index_covers_results_outside_current_page(client):
    signup(client)
    create(client)
    client.post("/api/analyze", json=CFG).raise_for_status()
    apply(client)
    cv = (
        client.post("/api/evaluate", json=dict(models=["linear"], folds=2))
        .raise_for_status()
        .json()
    )
    apply(client, {"steps": []})
    for _ in range(10):
        client.post(
            "/api/evaluate", json=dict(models=["tree"], folds=2)
        ).raise_for_status()
    page = client.get("/api/experiments").raise_for_status().json()
    assert len(page["runs"]) == 10 and page["evaluated"] == [1, 2] and page["more"]
    summary = client.get("/api/experiments?summary=true").raise_for_status().json()
    assert summary == {"evaluated": [1, 2], "tested": False}
    assert all(r["version"] == 2 for r in page["runs"])
    previous = client.get("/api/experiments?page=1").json()
    assert previous["runs"][0]["run"] == cv["run"] and not previous["more"]
