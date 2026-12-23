"""Store immutable originals and reconstruct approved versions on demand."""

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
                db.Dataset(
                    id=ws.key,
                    owner=ws.owner,
                    name=name,
                    extension=extension,
                    options=ws.options,
                )
            )
    except Exception:
        storage.remove(ws.key)
        raise


def load(owner, key):
    with db.transaction() as session:
        d = db.owned(session, owner, key)
        records = list(
            session.scalars(
                select(db.Record)
                .where(db.Record.dataset == key)
                .order_by(db.Record.sequence)
            )
        )
    frame = read_upload(storage.get(key), d.extension, Options(**d.options))
    ws = Workspace(frame, owner, key, d.options, d.revision)
    head = 0
    for event in records:
        item = event.payload
        if event.kind == "version":
            ws.history.append(item)
            ws.next_version = max(ws.next_version, item["version"] + 1)
            head = item["version"]
        if event.kind == "head":
            head = item["version"]
        if event.kind == "retired":
            ws.history = [v for v in ws.history if v["version"] != item["version"]]
        if event.kind == "contract":
            ws.contract = item
    if ws.history:
        ws.configure(Settings(**ws.history[0]["settings"]))
        ws.restore(head, persist=False)
    return ws, d.name
