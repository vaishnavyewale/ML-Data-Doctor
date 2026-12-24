"""Owned metadata and optimistic updates. Keep source bytes out of SQL."""

import os
import time
from contextlib import contextmanager
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import (
    JSON,
    ForeignKey,
    UniqueConstraint,
    create_engine,
    delete,
    event,
    select,
    update,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column

from . import storage


class Base(DeclarativeBase):
    pass


def uid():
    return uuid4().hex


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(primary_key=True, default=uid)
    name: Mapped[str] = mapped_column(unique=True)
    password: Mapped[str]
    preferences: Mapped[dict] = mapped_column(JSON, default=dict)


class Login(Base):
    __tablename__ = "logins"
    digest: Mapped[str] = mapped_column(primary_key=True)
    owner: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    expires: Mapped[float] = mapped_column(index=True)


class Dataset(Base):
    __tablename__ = "datasets"
    id: Mapped[str] = mapped_column(primary_key=True)
    owner: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str]
    extension: Mapped[str]
    options: Mapped[dict] = mapped_column(JSON)
    created: Mapped[float] = mapped_column(default=time.time, index=True)
    updated: Mapped[float] = mapped_column(default=time.time, onupdate=time.time)
    revision: Mapped[int] = mapped_column(default=0)


class ObjectReceipt(Base):
    """An original's checksum, or a durable deletion request after metadata removal."""

    __tablename__ = "object_receipts"
    id: Mapped[str] = mapped_column(primary_key=True)
    checksum: Mapped[str | None]
    delete_from: Mapped[str | None] = mapped_column(index=True)


class Record(Base):
    """Immutable version, assessment, contract, audit or experiment event."""

    __tablename__ = "records"
    __table_args__ = (UniqueConstraint("dataset", "sequence"),)
    id: Mapped[str] = mapped_column(primary_key=True, default=uid)
    dataset: Mapped[str] = mapped_column(
        ForeignKey("datasets.id", ondelete="CASCADE"), index=True
    )
    sequence: Mapped[int]
    kind: Mapped[str] = mapped_column(index=True)
    payload: Mapped[dict] = mapped_column(JSON)
    created: Mapped[float] = mapped_column(default=time.time)


class Job(Base):
    __tablename__ = "jobs"
    id: Mapped[str] = mapped_column(primary_key=True)
    dataset: Mapped[str] = mapped_column(
        ForeignKey("datasets.id", ondelete="CASCADE"), index=True
    )
    state: Mapped[str]
    request: Mapped[dict] = mapped_column(JSON)
    result: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created: Mapped[float] = mapped_column(default=time.time)
    updated: Mapped[float] = mapped_column(default=time.time, onupdate=time.time)


class JobStart(Base):
    __tablename__ = "job_starts"
    id: Mapped[str] = mapped_column(
        ForeignKey("jobs.id", ondelete="CASCADE"), primary_key=True
    )
    started: Mapped[float] = mapped_column(default=time.time)


URL = os.environ.get(
    "DOCTOR_DATABASE", f"sqlite:///{storage.HOME.as_posix()}/doctor.db"
)
engine = create_engine(
    URL or f"sqlite:///{storage.HOME.as_posix()}/doctor.db",
    pool_pre_ping=True,
    hide_parameters=True,
)
if engine.dialect.name == "sqlite":

    @event.listens_for(engine, "connect")
    def constraints(conn, _):
        conn.execute("PRAGMA foreign_keys=ON")


def initialize():
    storage.HOME.mkdir(parents=True, exist_ok=True)
    if engine.dialect.name == "sqlite":
        Base.metadata.create_all(engine)
    with transaction() as db:
        db.execute(select(User.id).limit(1))


@contextmanager
def transaction():
    with Session(engine, expire_on_commit=False) as session, session.begin():
        yield session


def owned(db, owner, key):
    data = db.get(Dataset, key)
    if not data or not owner or data.owner != owner:
        raise HTTPException(404, "Dataset unavailable.")
    return data


def append(ws, kind, payload):
    if not ws.owner:
        return
    with transaction() as db:
        updated = db.execute(
            update(Dataset)
            .where(
                Dataset.id == ws.key,
                Dataset.owner == ws.owner,
                Dataset.revision == ws.revision,
            )
            .values(revision=Dataset.revision + 1)
        )
        if updated.rowcount != 1:
            raise HTTPException(409, "Dataset changed. Reopen from library.")
        db.add(
            Record(dataset=ws.key, kind=kind, sequence=ws.revision + 1, payload=payload)
        )
    ws.revision += 1


def remove_pending(key):
    """Only remove from the store that accepted the delete, never a restored copy."""
    with transaction() as db:
        receipt = db.get(ObjectReceipt, key)
        if not receipt:
            return True
        if receipt.delete_from != storage.location() or db.get(Dataset, key):
            return False
        try:
            storage.remove(key)
        except storage.STORE_ERRORS:
            return False
        db.execute(delete(ObjectReceipt).where(ObjectReceipt.id == key))
    return True


def purge(owner, key):
    with transaction() as db:
        data = owned(db, owner, key)
        receipt = db.get(ObjectReceipt, key)
        if not receipt:
            receipt = ObjectReceipt(id=key)
            db.add(receipt)
        receipt.delete_from = storage.location()
        db.delete(data)
    return remove_pending(key)


def cleanup():
    with transaction() as db:
        db.execute(delete(Login).where(Login.expires <= time.time()))
        retry = list(
            db.scalars(
                select(ObjectReceipt.id)
                .where(ObjectReceipt.delete_from == storage.location())
                .limit(10)
            )
        )
        days = int(os.getenv("DOCTOR_RETENTION_DAYS", "30"))
        ids = (
            db.execute(
                select(Dataset.owner, Dataset.id).where(
                    Dataset.created < time.time() - 86400 * days
                )
            ).all()
            if days > 0
            else []
        )
    for key in retry:
        remove_pending(key)
    for owner, key in ids:
        purge(owner, key)
    return {key for _, key in ids}
