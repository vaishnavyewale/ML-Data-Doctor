"""Explicit opt-in persistence for local accounts. Same origin, HttpOnly session."""

import hashlib
import os
import secrets
import time

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field, SecretStr
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

from .database import Dataset, Login, User, transaction

router = APIRouter(prefix="/api")
hasher = PasswordHasher()
REQUIRED = os.getenv("DOCTOR_REQUIRE_LOGIN") == "1"


class Credentials(BaseModel):
    name: str = Field(pattern=r"^[a-zA-Z0-9_.-]{3,48}$")
    password: SecretStr = Field(min_length=12, max_length=128)


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def current(request: Request):
    token = request.cookies.get("doctor")
    if not token:
        return None
    with transaction() as db:
        login = db.get(Login, digest(token))
        return login.owner if login and login.expires > time.time() else None


def require(owner=Depends(current)):
    if not owner:
        raise HTTPException(401, "Sign in first.")
    return owner


@router.post("/register")
def register(data: Credentials):
    if os.getenv("DOCTOR_REGISTRATION", "0" if REQUIRED else "1") != "1":
        raise HTTPException(403, "Registration closed.")
    try:
        with transaction() as db:
            db.add(
                User(
                    name=data.name.lower(),
                    password=hasher.hash(data.password.get_secret_value()),
                )
            )
    except IntegrityError as e:
        raise HTTPException(409, "Choose another account name.") from e
    return {"created": True}


@router.post("/login")
def login(data: Credentials, response: Response):
    with transaction() as db:
        user = db.scalar(select(User).where(User.name == data.name.lower()))
        try:
            if not user or not hasher.verify(
                user.password, data.password.get_secret_value()
            ):
                raise HTTPException(401, "Check credentials.")
        except VerificationError as e:
            raise HTTPException(401, "Check credentials.") from e
        token = secrets.token_urlsafe(32)
        db.add(Login(owner=user.id, digest=digest(token), expires=time.time() + 28800))
        response.set_cookie(
            "doctor",
            token,
            httponly=True,
            samesite="strict",
            secure=os.getenv("DOCTOR_HTTPS") == "1",
            max_age=28800,
        )
        return {"name": user.name}


@router.post("/logout")
def logout(request: Request, response: Response):
    with transaction() as db:
        db.execute(
            delete(Login).where(
                Login.digest == digest(request.cookies.get("doctor", ""))
            )
        )
    response.delete_cookie("doctor")
    return {"closed": True}


@router.get("/me")
def me(owner=Depends(current)):
    if not owner:
        return dict(name=None, required=REQUIRED)
    with transaction() as db:
        user = db.get(User, owner)
        return dict(name=user.name, preferences=user.preferences, required=REQUIRED)


@router.post("/preferences")
def preferences(dark: bool, owner=Depends(require)):
    with transaction() as db:
        db.get(User, owner).preferences = {"dark": dark}
    return {"dark": dark}


@router.get("/library")
def library(
    q: str = Query("", max_length=100),
    page: int = Query(0, ge=0, le=10000),
    owner=Depends(require),
):
    with transaction() as db:
        rows = db.scalars(
            select(Dataset)
            .where(Dataset.owner == owner, Dataset.name.contains(q, autoescape=True))
            .order_by(Dataset.created.desc())
            .offset(page * 20)
            .limit(20)
        )
        return [
            dict(id=d.id, name=d.name, created=d.created, revision=d.revision)
            for d in rows
        ]
