"""Store immutable originals and reconstruct approved versions on demand."""

import hashlib

from fastapi import HTTPException
from sqlalchemy import select

from . import database as db
from . import storage
from .preprocessing.engine import Settings
from .profiler.upload import Options, read_upload
from .versions import Workspace


def save(ws, raw, name, extension):
    if not ws.owner:
        return
    storage.put(ws.key, raw)
    try:
        with db.transaction() as session:
            session.add(
                db.ObjectReceipt(id=ws.key, checksum=hashlib.sha256(raw).hexdigest())
            )
            session.add(
                db.Dataset(
                    id=ws.key,
                    owner=ws.owner,
                    name=name,
                    extension=extension,
                    options=ws.options,
                )
            )
    except Exception:
        # A connection failure during COMMIT does not prove rollback.
        # Recheck against SQL before compensating. Leave unconfirmed objects intact.
        with db.transaction() as check:
            if not check.get(db.Dataset, ws.key) and not check.get(
                db.ObjectReceipt, ws.key
            ):
                check.add(db.ObjectReceipt(id=ws.key, delete_from=storage.location()))
        db.remove_pending(ws.key)
        raise


def verified_source(key, receipt):
    try:
        raw = storage.get(key)
    except storage.STORE_ERRORS as exc:
        raise HTTPException(
            503,
            "Original unavailable. Check storage and restore the matching backup before retrying.",
        ) from exc
    if receipt and receipt.checksum != hashlib.sha256(raw).hexdigest():
        raise HTTPException(
            409,
            "Original differs from the saved dataset. Restore the matching file before replay.",
        )
    return raw


def load(owner, key):
    with db.transaction() as session:
        d = db.owned(session, owner, key)
        receipt = session.get(db.ObjectReceipt, key)
        tested = (
            session.scalar(
                select(db.Record.id)
                .where(db.Record.dataset == key, db.Record.kind == "final")
                .limit(1)
            )
            is not None
        )
        records = list(
            session.scalars(
                select(db.Record)
                .where(
                    db.Record.dataset == key,
                    db.Record.kind.in_(["version", "head", "retired", "contract"]),
                )
                .order_by(db.Record.sequence)
            )
        )
    raw = verified_source(key, receipt)
    frame = read_upload(raw, d.extension, Options(**d.options))
    ws = Workspace(frame, owner, key, d.options, d.revision)
    head = 0
    ws.name = d.name
    ws.tested = tested
    settings = None
    for event in records:
        item = event.payload
        if event.kind == "version":
            ws.history.append(item)
            ws.next_version = max(ws.next_version, item["version"] + 1)
            head = item["version"]
            settings = item["settings"]
        if event.kind == "head":
            head = item["version"]
            settings = item.get("settings", settings)
        if event.kind == "retired":
            ws.history = [v for v in ws.history if v["version"] != item["version"]]
        if event.kind == "contract":
            ws.contract = item
    if ws.history or settings:
        ws.configure(Settings(**(settings or ws.history[0]["settings"])))
        ws.restore(head, persist=False)
    return ws, d.name
