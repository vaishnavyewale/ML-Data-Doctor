"""Immutable source blobs, addressed only by generated UUIDs."""

import hashlib
import os
from contextlib import closing
from pathlib import Path
from urllib.parse import urlsplit
from uuid import UUID

from botocore.exceptions import BotoCoreError, ClientError

from .config import MAX_BYTES

STORE_ERRORS = (OSError, BotoCoreError, ClientError, RuntimeError)

HOME = Path(os.getenv("DOCTOR_HOME", ".doctor"))
BUCKET = os.getenv("DOCTOR_BUCKET")


def location() -> str:
    """Bind pending deletions to their original backend without recording credentials."""
    scope = (
        f"{os.getenv('DOCTOR_ENDPOINT')}/{BUCKET}"
        if BUCKET
        else str((HOME / "objects").resolve())
    )
    return hashlib.sha256(scope.encode()).hexdigest()


def remote():
    import boto3

    endpoint = os.getenv("DOCTOR_ENDPOINT")
    url = urlsplit(endpoint or "")
    if (
        url.scheme not in {"http", "https"}
        or not url.hostname
        or url.username is not None
        or url.query
        or url.fragment
    ):
        raise RuntimeError("Configure a private object storage endpoint.")
    from botocore.config import Config

    return boto3.client(
        "s3",
        endpoint_url=endpoint,
        config=Config(
            connect_timeout=2, read_timeout=5, retries={"total_max_attempts": 2}
        ),
    )


def put(key: str, data: bytes):
    name = UUID(key).hex
    if BUCKET:
        remote().put_object(Bucket=BUCKET, Key=name, Body=data, IfNoneMatch="*")
    else:
        folder = HOME / "objects"
        folder.mkdir(parents=True, exist_ok=True)
        with (folder / name).open("xb") as file:
            file.write(data)


def get(key: str) -> bytes:
    name = UUID(key).hex
    if BUCKET:
        response = remote().get_object(Bucket=BUCKET, Key=name)
        with closing(response["Body"]) as body:
            data = body.read(MAX_BYTES + 1)
        if len(data) != response["ContentLength"] or len(data) > MAX_BYTES:
            raise OSError("Invalid stored object size.")
        return data
    with (HOME / "objects" / name).open("rb") as file:
        return file.read(MAX_BYTES + 1)


def remove(key: str):
    name = UUID(key).hex
    if BUCKET:
        remote().delete_object(Bucket=BUCKET, Key=name)
    else:
        (HOME / "objects" / name).unlink(missing_ok=True)


def available():
    if BUCKET:
        remote().head_bucket(Bucket=BUCKET)
    return HOME.is_dir() and os.access(HOME, os.W_OK)
