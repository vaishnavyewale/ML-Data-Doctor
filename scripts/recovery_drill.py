"""Run from repository root. Creates a fresh disposable Compose project."""

import os
import secrets
import subprocess
import time
from urllib.error import HTTPError

import stack_smoke as smoke


def run(*args, code=None):
    return subprocess.run(
        ["docker", "compose", *args],
        input=code,
        text=True,
        check=True,
        stdout=subprocess.PIPE,
        timeout=300,
    ).stdout.strip()


def python(code):
    return run("exec", "-T", "app", "python", "-", code=code)


def sql(command):
    return run(
        "exec",
        "-T",
        "db",
        "psql",
        "-U",
        "doctor",
        "-At",
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
        command,
    )


def eventually(predicate):
    for _ in range(100):
        try:
            if predicate():
                return
        except HTTPError as exc:
            if exc.code != 503:
                raise
        time.sleep(1)
    raise TimeoutError("Recovery deadline exceeded")


def drill():
    call = smoke.call
    creds = dict(name=secrets.token_hex(10), password=secrets.token_hex(16))
    call("/api/register", creds)
    call("/api/login", creds)
    upload = call("/api/upload?extension=.csv&name=synthetic", smoke.source)
    key = upload["id"]
    smoke.verify(key, {"Authorization": "Bearer " + upload["token"]}, False)
    run("exec", "-T", "app", "python", "-m", "alembic", "check")
    run(
        "exec",
        "-T",
        "db",
        "sh",
        "-ec",
        "pg_dump -U doctor -Fc doctor >/tmp/drill.dump && createdb -U doctor recovered && pg_restore -U doctor -d recovered --exit-on-error /tmp/drill.dump",
    )
    # Snapshot the only synthetic original outside both object stores.
    python(f"""
from pathlib import Path
from ml_data_doctor import storage
key={key!r}
assert [x["Key"] for x in storage.remote().list_objects_v2(Bucket=storage.BUCKET)["Contents"]]==[key]
Path('/tmp/original.backup').write_bytes(storage.get(key))
""")
    run("pause", "s3")
    try:
        python(f"""
import os
from pathlib import Path
os.environ["DOCTOR_ENDPOINT"]="http://restored:5000"
os.environ["DOCTOR_BUCKET"]="independent-copy"
os.environ['DOCTOR_DATABASE']=os.environ['DOCTOR_DATABASE'].rsplit('/',1)[0]+'/recovered'
from ml_data_doctor import database as db, library, storage
key={key!r}
with db.transaction() as session:
    owner=session.get(db.Dataset,key).owner
    assert session.get(db.ObjectReceipt,key).checksum
storage.remote().create_bucket(Bucket=storage.BUCKET)
storage.put(key,Path('/tmp/original.backup').read_bytes())
assert storage.get(key)=={smoke.source!r}
ws,_=library.load(owner,key)
assert ws.history[-1]['version']==1
assert ws.materialize(1)[3]['value'].tolist()==[1,3,5]
""")
    finally:
        run("unpause", "s3")
    print("Independent SQL and object restore passed with the source offline")
    route = "/api/jobs/" + key
    task = dict(kind="profile", settings={})
    for service in ("db", "s3", "queue"):
        # Moto is memory-backed. Freeze it to simulate an outage without erasing the bucket.
        run("pause" if service == "s3" else "stop", service)
        smoke.require_unavailable()
        if service == "queue":
            try:
                call(route, task)
            except HTTPError as exc:
                assert exc.code == 503
            else:
                raise AssertionError("Submission succeeded without queue")
        run("unpause" if service == "s3" else "start", service)
        if service == "queue":
            run("restart", "worker")
        eventually(lambda: all(call("/ready").values()))
        assert call("/api/library/" + key + "/open", {})["head"] == 1
        print(service, "recovered")
    # Block version replay after the SQL claim commits.
    run(
        "exec",
        "-d",
        "db",
        "psql",
        "-U",
        "doctor",
        "-c",
        "BEGIN; LOCK records IN ACCESS EXCLUSIVE MODE; SELECT pg_sleep(120)",
    )
    eventually(
        lambda: (
            sql(
                "SELECT count(*) FROM pg_locks WHERE relation='records'::regclass AND mode='AccessExclusiveLock' AND granted"
            )
            == "1"
        )
    )
    job = call(route, task)["id"]
    second = call(route, dict(kind="preprocess", settings={}, plan=smoke.plan))["id"]
    assert job != second

    def state():
        return call("/api/job/" + job)["state"]

    eventually(
        lambda: (
            state() == "running" and call("/api/job/" + second)["state"] == "running"
        )
    )
    assert sql("SELECT count(*) FROM jobs WHERE state='running'") == "2"
    assert all(item["started"] for item in call(route) if item["state"] == "running")
    print("Concurrent workers claimed distinct tasks")
    assert call(route, task)["id"] == job
    run("kill", "worker")
    sql(
        "SELECT pg_terminate_backend(pid) FROM pg_locks WHERE relation='records'::regclass AND mode='AccessExclusiveLock' AND granted"
    )
    run("start", "worker")
    eventually(
        lambda: state() == "failed" and call("/api/job/" + second)["state"] == "failed"
    )
    retry = call(route, task)["id"]
    assert retry != job and smoke.job_result(retry)["rows"] == 3
    assert state() == "failed"
    # Keep saved split settings immutable and vary the treatments instead.
    batch = []
    for action in ("median", "mean", "indicator", "constant"):
        step = {"action": action, "column": "value"}
        if action == "constant":
            step["value"] = "2"
        job_id = call(
            route, dict(kind="preprocess", settings={}, plan={"steps": [step]})
        )["id"]
        batch.append(job_id)
    assert len(set(batch)) == 4
    results = [smoke.job_result(k) for k in batch]
    assert [r["rows"] for r in results] == [3] * 4
    assert [r["missing"] for r in results] == [0, 0, 1, 0]
    assert results[3]["sample"][1][0] == 2
    assert results[2]["columns"][-1]["name"] == "value__missing"
    assert sql("SELECT count(*) FROM jobs WHERE state IN ('running','queued')") == "0"
    call("/api/library/" + key, method="DELETE")
    assert not call("/api/library")
    python(
        "from ml_data_doctor import storage as s; assert not s.remote().list_objects_v2(Bucket=s.BUCKET)['KeyCount']"
    )
    print("Worker loss, duplicate suppression, explicit retry and deletion passed")


def main():
    if not __debug__:
        raise RuntimeError("Assertions required")
    project = "doctorverify" + secrets.token_hex(8)
    os.environ.update(
        COMPOSE_PROJECT_NAME=project,
        COMPOSE_FILE=os.pathsep.join(["compose.yaml", "scripts/drill.yaml"]),
        COMPOSE_PROFILES="",
        COMPOSE_DISABLE_ENV_FILE="1",
        DOCTOR_PORT="0",
        DOCTOR_REGISTRATION="1",
        DB_PASSWORD=secrets.token_hex(20),
        DASHBOARD_PASSWORD=secrets.token_hex(20),
        DOCTOR_BUCKET="doctor-drill",
        DOCTOR_ENDPOINT="http://s3:5000",
        AWS_ACCESS_KEY_ID="testing",
        AWS_SECRET_ACCESS_KEY="testing",
        AWS_DEFAULT_REGION="us-east-1",
    )
    print(project)
    try:
        run("up", "-d", "--no-build", "s3", "db", "queue")
        run(
            "run",
            "--rm",
            "--no-deps",
            "-T",
            "app",
            "python",
            "-c",
            "from ml_data_doctor import storage as s; s.remote().create_bucket(Bucket=s.BUCKET)",
        )
        run(
            "up", "--no-build", "--scale", "worker=2", "--wait", "--wait-timeout", "240"
        )
        smoke.base = "http://" + run("port", "app", "8000")
        assert smoke.base.startswith("http://127.0.0.1:")
        drill()
    finally:
        run("down", "--volumes")


if __name__ == "__main__":
    main()
