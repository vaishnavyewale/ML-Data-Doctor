"""Immutable source blobs, addressed only by generated UUIDs."""

import os
from pathlib import Path
from uuid import UUID

from .config import MAX_BYTES

HOME = Path(os.getenv("DOCTOR_HOME", ".doctor"))
BUCKET = os.getenv("DOCTOR_BUCKET")


def remote():
    import boto3

    endpoint = os.getenv("DOCTOR_ENDPOINT")
    if not endpoint:
        raise RuntimeError("Configure a private object storage endpoint.")
    return boto3.client("s3", endpoint_url=endpoint)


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
        return remote().get_object(Bucket=BUCKET, Key=name)["Body"].read(MAX_BYTES + 1)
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
