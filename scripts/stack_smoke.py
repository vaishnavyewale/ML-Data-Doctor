"""Test a disposable loopback Compose stack using synthetic data only."""

import argparse
import csv
import json
import os
import re
import secrets
import subprocess
import time
from http.cookiejar import CookieJar
from io import StringIO
from urllib.error import HTTPError
from urllib.request import HTTPCookieProcessor, ProxyHandler, Request, build_opener

client = build_opener(ProxyHandler({}), HTTPCookieProcessor(CookieJar()))
base = f"http://127.0.0.1:{int(os.getenv('DOCTOR_PORT', '8000'))}"
source = b"value,label\n1,a\n,b\n5,c\n"
plan = {"steps": [{"action": "median", "column": "value"}]}


def call(route, payload=None, method=None, headers=None, binary=False):
    raw = (
        payload
        if isinstance(payload, bytes)
        else json.dumps(payload).encode()
        if payload is not None
        else None
    )
    req = Request(
        base + route,
        data=raw,
        method=method,
        headers={
            "X-Doctor": "1",
            "Content-Type": "application/octet-stream"
            if isinstance(payload, bytes)
            else "application/json",
            **(headers or {}),
        },
    )
    with client.open(req, timeout=20) as res:
        return res.read() if binary else json.load(res)


def compose(*args):
    subprocess.run(["docker", "compose", *args], check=True, timeout=300)


def job_result(job):
    for _ in range(90):
        result = call("/api/job/" + job)
        if result["state"] not in ("queued", "running"):
            assert result["state"] == "completed", "Worker did not complete the task"
            return result["result"]
        time.sleep(1)
    raise TimeoutError("Worker did not complete")


def require_unavailable():
    try:
        call("/ready")
    except HTTPError as exc:
        if exc.code == 503:
            return
        raise
    raise AssertionError("Readiness must fail without a registered worker")


def verify(key, auth, restart):
    original = call("/api/analyze", {}, headers=auth)
    assert original["rows"] == 3 and original["missing"] == 1
    preview = call("/api/preview", plan, headers=auth)
    assert preview["after"]["missing"] == 0
    history = call("/api/apply", {}, headers={**auth, "X-Preview": preview["ticket"]})
    assert history[-1]["version"] == 1
    route = "/api/jobs/" + key
    if restart:
        compose("stop", "worker")
    try:
        if restart:
            require_unavailable()
        job = call(route, {"kind": "profile", "settings": {}})["id"]
        if restart:
            assert call("/api/job/" + job)["state"] == "queued"
            compose("stop", "app", "queue", "db")
    finally:
        if restart:
            compose("up", "--no-build", "--wait", "--wait-timeout", "240")
    assert all(call("/ready").values())
    report = job_result(job)
    assert report["rows"] == 3 and report["missing"] == 1
    reopened = call("/api/library/" + key + "/open", {})
    assert reopened["head"] == 1 and reopened["after"]["missing"] == 0
    auth = {"Authorization": "Bearer " + reopened["token"]}
    second = call(route, {"kind": "preprocess", "settings": {}, "plan": plan})["id"]
    transformed = job_result(second)
    assert transformed["affected"] == 1 and transformed["missing"] == 0
    data = call("/api/export/clean", headers=auth, binary=True)
    rows = list(csv.DictReader(StringIO(data.decode("utf-8-sig"))))
    assert [float(row["value"]) for row in rows] == [1, 3, 5]
    assert [row["label"] for row in rows] == ["a", "b", "c"]
    pdf = call("/api/export/quality", headers=auth, binary=True)
    assert pdf.startswith(b"%PDF") and pdf.rstrip().endswith(b"%%EOF")
    assert b"doctor_worker_available 1.0" in call("/metrics", binary=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--restart",
        action="store_true",
        help="Stop and restart a dedicated doctorverify project",
    )
    args = parser.parse_args()
    if args.restart and not re.fullmatch(
        "doctorverify[a-z0-9]+", os.getenv("COMPOSE_PROJECT_NAME", "")
    ):
        parser.error("Restart requires an isolated doctorverify project name")
    if args.restart:
        published = subprocess.check_output(
            ["docker", "compose", "port", "app", "8000"], text=True, timeout=20
        ).strip()
        if "http://" + published != base:
            parser.error("The selected stack does not own the test port")
    if not __debug__:
        raise RuntimeError("Run without Python optimization to enable checks")
    assert b"<html" in call("/", binary=True)
    assert call("/health")["status"] == "alive"
    assert all(call("/ready").values())
    account = {"name": secrets.token_hex(10), "password": secrets.token_hex(16)}
    call("/api/register", account)
    call("/api/login", account)
    upload = call("/api/upload?extension=.csv&name=synthetic", source)
    key = upload["id"]
    try:
        verify(key, {"Authorization": "Bearer " + upload["token"]}, args.restart)
    finally:
        call("/api/library/" + key, method="DELETE")
    assert not call("/api/library")
    print(
        "Passed synthetic upload, profile, preview, apply, worker jobs, reopen, CSV/PDF and deletion."
    )


if __name__ == "__main__":
    main()
