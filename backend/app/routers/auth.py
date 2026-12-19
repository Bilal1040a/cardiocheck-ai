from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..util import iso
from ..models import PasswordReset, User
from ..schemas import ForgotIn, LoginIn, RegisterIn, ResetIn
from .. import security as sec

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _local_only():
    if settings.auth_mode != "local":
        raise HTTPException(400, "This server uses Supabase Auth. Sign in through Supabase instead.")


def user_out(u: User) -> dict:
    return {"id": u.id, "name": u.name, "email": u.email, "created_at": iso(u.created_at),
            "preferences": u.preferences or {}, "auth_mode": settings.auth_mode}


@router.post("/register")
def register(body: RegisterIn, db: Session = Depends(get_db)):
    _local_only()
    problem = sec.password_problem(body.password)
    if problem:
        raise HTTPException(422, problem)
    email = body.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(409, "An account with this email already exists. Try signing in.")
    u = User(name=body.name.strip(), email=email, password_hash=sec.hash_password(body.password))
    db.add(u)
    db.commit()
    return {"token": sec.create_local_token(u.id), "user": user_out(u)}


@router.post("/login")
def login(body: LoginIn, request: Request, db: Session = Depends(get_db)):
    _local_only()
    email = body.email.lower()
    key = f"{email}|{request.client.host if request.client else ''}"
    sec.throttle_check(key)
    u = db.scalar(select(User).where(User.email == email))
    if not u or not sec.verify_password(body.password, u.password_hash):
        sec.throttle_record(key)
        raise HTTPException(401, "Email or password is incorrect.")
    sec.throttle_clear(key)
    return {"token": sec.create_local_token(u.id), "user": user_out(u)}


@router.post("/forgot-password")
def forgot(body: ForgotIn, db: Session = Depends(get_db)):
    _local_only()
    u = db.scalar(select(User).where(User.email == body.email.lower()))
    out = {"ok": True, "message": "If an account exists for that email, a reset link has been prepared."}
    if u:
        token = sec.new_reset_token()
        db.add(PasswordReset(token_hash=sec.hash_reset_token(token), user_id=u.id,
                             expires_at=datetime.now(timezone.utc) + timedelta(minutes=30)))
        db.commit()
        if settings.app_env != "production":
            # No email service in development mode, so the token is shown on screen and labelled as such.
            out["dev_mode"] = True
            out["dev_reset_token"] = token
            out["message"] = "Development mode: no email is sent. Use the reset link below."
    return out


@router.post("/reset-password")
def reset(body: ResetIn, db: Session = Depends(get_db)):
    _local_only()
    problem = sec.password_problem(body.password)
    if problem:
        raise HTTPException(422, problem)
    row = db.get(PasswordReset, sec.hash_reset_token(body.token))
    now = datetime.now(timezone.utc)
    exp = row.expires_at if row else None
    if exp is not None and exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if not row or row.used or exp < now:
        raise HTTPException(400, "This reset link is invalid or has expired. Request a new one.")
    u = db.get(User, row.user_id)
    u.password_hash = sec.hash_password(body.password)
    row.used = True
    db.commit()
    return {"ok": True}
