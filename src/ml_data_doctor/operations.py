"""Operational diagnostics without payloads or per-user metric labels."""

import json
import logging
import os
import time
from collections import deque
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse, Response
from prometheus_client import (
    CONTENT_TYPE_LATEST,
    Counter,
    Gauge,
    Histogram,
    generate_latest,
)
from sqlalchemy import func, select, text

from . import database as db
from . import jobs, storage

router = APIRouter()
stored = Gauge("doctor_stored_jobs", "Retained jobs across workers", ["state"])
worker = Gauge("doctor_worker_available", "Configured execution backend available")
requests = Counter("doctor_requests", "HTTP requests", ["operation", "status"])
latency = Histogram("doctor_http_seconds", "HTTP time to headers", ["operation"])
buckets: dict[tuple[str, bool], deque[float]] = {}
logger = logging.getLogger("uvicorn.error")


async def observe(request, call_next):
    rid = uuid4().hex
    start = time.monotonic()
    if request.method in ("POST", "DELETE"):
        auth = request.url.path in ("/api/login", "/api/register")
        addr = request.client.host if request.client else "local"
        key = (addr, auth)
        if len(buckets) > 2048:
            buckets.clear()
        bucket = buckets.setdefault(key, deque())
        while bucket and start - bucket[0] > 60:
            bucket.popleft()
        if len(bucket) >= (15 if auth else 120):
            return JSONResponse({"detail": "Wait before retrying."}, 429)
        bucket.append(start)
    try:
        response = await call_next(request)
    except Exception as exc:
        logger.error(json.dumps(dict(request=rid, error=type(exc).__name__)))
        response = JSONResponse(
            {"detail": "Operation failed. Check local dependencies."}, 500
        )
    route = request.scope.get("route")
    operation = getattr(route, "name", "static")
    elapsed = time.monotonic() - start
    requests.labels(operation, str(response.status_code)).inc()
    latency.labels(operation).observe(elapsed)
    response.headers["X-Request-ID"] = rid
    logger.info(
        json.dumps(
            dict(
                request=rid,
                operation=operation,
                status=response.status_code,
                seconds=round(elapsed, 4),
            )
        )
    )
    return response


@router.get("/health")
def health():
    return {"status": "alive"}


@router.get("/api/version")
def version():
    return {"version": "0.2.0"}


@router.get("/ready")
def ready():
    try:
        with db.engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        if not storage.available() or not jobs.healthy():
            raise RuntimeError()
    except Exception as e:
        raise HTTPException(503, "Dependency unavailable.") from e
    return dict(database=True, storage=True, worker=True)


@router.get("/metrics")
def metrics(request: Request):
    if os.getenv("DOCTOR_METRICS") != "1":
        raise HTTPException(404, "Disabled")
    with db.transaction() as session:
        counts = dict(
            session.execute(
                select(db.Job.state, func.count()).group_by(db.Job.state)
            ).all()
        )
    for state in ("queued", "running", "failed", "completed", "cancelled"):
        stored.labels(state).set(counts.get(state, 0))
    worker.set(int(jobs.healthy()))
    return Response(generate_latest(), headers={"Content-Type": CONTENT_TYPE_LATEST})
