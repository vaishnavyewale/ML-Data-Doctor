"""Verify migrated metadata, storage and a real queue round trip on loopback."""

import json
import secrets
import time
from http.cookiejar import CookieJar
from urllib.request import HTTPCookieProcessor, Request, build_opener

client = build_opener(HTTPCookieProcessor(CookieJar()))


def call(route, payload=None, method=None):
    raw = (
        payload
        if isinstance(payload, bytes)
        else json.dumps(payload).encode()
        if payload is not None
        else None
    )
    req = Request(
        "http://127.0.0.1:8000" + route,
        data=raw,
        method=method,
        headers={
            "X-Doctor": "1",
            "Content-Type": "application/octet-stream"
            if isinstance(payload, bytes)
            else "application/json",
        },
    )
    with client.open(req, timeout=15) as res:
        return json.load(res)


def main():
    assert all(call("/ready").values())
    account = {"name": secrets.token_hex(10), "password": secrets.token_hex(16)}
    call("/api/register", account)
    call("/api/login", account)
    key = call("/api/upload?extension=.csv&name=synthetic", b"value,label\n1,a\n2,b\n")[
        "id"
    ]
    try:
        job = call("/api/jobs/" + key, {"kind": "profile", "settings": {}})["id"]
        for _ in range(60):
            result = call("/api/job/" + job)
            if result["state"] not in ("queued", "running"):
                assert result["state"] == "completed" and result["result"]["rows"] == 2
                return
            time.sleep(1)
        raise TimeoutError("Worker did not complete")
    finally:
        call("/api/library/" + key, method="DELETE")


if __name__ == "__main__":
    main()
