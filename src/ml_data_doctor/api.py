"""Same-origin local application. A capability token identifies one private workspace."""

import asyncio
import json
import logging
import secrets
import time
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from io import BytesIO
from pathlib import Path
from threading import RLock
from typing import Literal
from zipfile import ZIP_DEFLATED, ZipFile

import joblib
import pandas as pd
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .assistant import MODEL, Question, explain
from .config import MAX_BYTES, MAX_SESSIONS, TTL
from .preprocessing.engine import Plan, Settings, execute, split
from .profiler.upload import read_upload
from .validation.compare import assess


@dataclass
class Workspace:
    source: pd.DataFrame
    touched: float = field(default_factory=time.monotonic)
    cfg: Settings | None = None
    parts: tuple = ()
    before: dict = field(default_factory=dict)
    pending: tuple = ()
    applied: tuple = ()
    history: list = field(default_factory=list)


sessions: dict[str, Workspace] = {}
lock = RLock()
log = logging.getLogger("uvicorn.error")


def expire():
    with lock:
        for key in list(sessions):
            if time.monotonic() - sessions[key].touched >= TTL:
                del sessions[key]


async def sweep():
    while True:
        await asyncio.sleep(30)
        await run_in_threadpool(expire)


@asynccontextmanager
async def lifespan(app):
    task = asyncio.create_task(sweep())
    try:
        yield
    finally:
        task.cancel()
        sessions.clear()


app = FastAPI(title="ML Data Doctor", lifespan=lifespan, docs_url=None, redoc_url=None)
app.add_middleware(
    TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1", "testserver"]
)


@app.middleware("http")
async def guard(request: Request, call_next):
    if request.method == "POST":
        size = request.headers.get("content-length", "")
        limit = MAX_BYTES if request.url.path == "/api/upload" else 65536
        if request.headers.get("x-doctor") != "1":
            return JSONResponse({"detail": "Missing client header."}, 403)
        if not size.isdecimal() or len(size) > 10 or int(size) > limit:
            return JSONResponse(
                {"detail": "Request exceeds limit or lacks Content-Length."}, 413
            )
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    return response


@app.exception_handler(RequestValidationError)
async def invalid(request, error):
    return JSONResponse({"detail": "Invalid request fields or types."}, 422)


@app.exception_handler(ValueError)
async def failure(request, error):
    return JSONResponse({"detail": str(error)[:250]}, 422)


@app.exception_handler(Exception)
async def unexpected(request, error):
    log.error("Operation failed (%s)", type(error).__name__)
    return JSONResponse(
        {"detail": "Operation failed. Check dataset and selection."}, 500
    )


def workspace(authorization: str = Header(default="")) -> Workspace:
    with lock:
        expire()
        if not authorization.startswith("Bearer ") or authorization[7:] not in sessions:
            raise HTTPException(401, "Session expired or unknown. Upload again.")
        ws = sessions[authorization[7:]]
        ws.touched = time.monotonic()
        return ws


@app.get("/api/info")
def info():
    return dict(maxBytes=MAX_BYTES, ttl=TTL, assistant=bool(MODEL))


@app.post("/api/upload")
async def upload(request: Request, extension: Literal[".csv", ".xlsx"]):
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > MAX_BYTES:
            raise HTTPException(413, "Upload too large.")
        data.extend(chunk)
    frame = await run_in_threadpool(read_upload, bytes(data), extension)
    with lock:
        expire()
        if len(sessions) >= MAX_SESSIONS:
            raise HTTPException(
                429, "All workspaces active. Close a dataset or wait for expiry."
            )
        key = secrets.token_urlsafe(32)
        sessions[key] = Workspace(frame)
    log.info("Created workspace")
    return dict(token=key, columns=list(frame), rows=len(frame))


@app.delete("/api/session")
def close(authorization: str = Header(default=""), ws: Workspace = Depends(workspace)):
    with lock:
        sessions.pop(authorization[7:], None)
    return {"closed": True}


@app.post("/api/analyze")
def analyze(cfg: Settings, ws: Workspace = Depends(workspace)):
    with lock:
        if ws.cfg and cfg != ws.cfg:
            raise HTTPException(409, "Start a new upload to change split or objective.")
        if not ws.cfg:
            parts = split(ws.source, cfg)
            ws.before = assess(*parts, cfg)
            ws.parts = parts
            ws.cfg = cfg
        return ws.before


@app.post("/api/preview")
def preview(plan: Plan, ws: Workspace = Depends(workspace)):
    with lock:
        if not ws.cfg:
            raise HTTPException(409, "Analyze first.")
        ws.pending = ()
        try:
            train, test, model = execute(*ws.parts, ws.cfg, plan)
            after = assess(train, test, ws.cfg)
        except (TypeError, OverflowError, KeyError) as exc:
            raise ValueError("Incompatible step or data type.") from exc
        ticket = secrets.token_urlsafe(20)
        ws.pending = (ticket, plan, after, train, test, model)
        return dict(ticket=ticket, after=after)


@app.post("/api/apply")
def apply(ticket: str = Header(alias="X-Preview"), ws: Workspace = Depends(workspace)):
    with lock:
        if not ws.pending or ws.pending[0] != ticket:
            raise HTTPException(409, "Preview again before applying.")
        ws.applied = ws.pending
        ws.pending = ()
        _, plan, after, *_ = ws.applied
        ws.history.append(
            dict(
                version=len(ws.history) + 1,
                steps=plan.model_dump()["steps"],
                rows=after["rows"],
                score=after["score"],
            )
        )
        return ws.history


@app.post("/api/ask")
def ask(question: Question, ws: Workspace = Depends(workspace)):
    if not ws.before:
        raise HTTPException(409, "Analyze first.")
    return {"answer": explain(ws.before, question)}


@app.get("/api/export/{kind}")
def export(
    kind: Literal["clean", "test", "report", "history", "config", "bundle"],
    ws: Workspace = Depends(workspace),
):
    with lock:
        if not ws.applied:
            raise HTTPException(409, "Apply a preview first.")
        _, plan, after, train, test, model = ws.applied
        files = {
            "config.json": dict(
                settings=ws.cfg.model_dump(),
                steps=[
                    {
                        "action": o.action,
                        "column": o.column,
                        **({"value": o.value} if o.value else {}),
                    }
                    for o in plan.steps
                ],
            ),
            "report.json": dict(
                before=ws.before,
                after=after,
                formula="100 * complete cell fraction * distinct row fraction",
            ),
            "history.json": ws.history,
        }
        if kind == "test" and test is None:
            raise HTTPException(409, "No holdout.")

        def csv(frame):
            return frame.to_csv(index=False).encode("utf-8-sig")

        if kind == "bundle":
            stream = BytesIO()
            with ZipFile(stream, "w", ZIP_DEFLATED) as z:
                for name, value in files.items():
                    z.writestr(name, json.dumps(value, indent=2))
                z.writestr("clean.csv", csv(train))
                if test is not None:
                    z.writestr("test.csv", csv(test))
                buf = BytesIO()
                joblib.dump(model, buf)
                z.writestr("pipeline.joblib", buf.getvalue())
            data, mime, name = stream.getvalue(), "application/zip", "doctor.zip"
        elif kind in ("clean", "test"):
            data, mime, name = (
                csv(train if kind == "clean" else test),
                "text/csv",
                kind + ".csv",
            )
        else:
            name = kind + ".json"
            data, mime = json.dumps(files[name], indent=2), "application/json"
        return Response(
            data,
            media_type=mime,
            headers={"Content-Disposition": f'attachment; filename="{name}"'},
        )


dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if dist.is_dir():
    app.mount("/", StaticFiles(directory=dist, html=True))
