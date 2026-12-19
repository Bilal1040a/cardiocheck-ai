"""Passwords, tokens and the "who is calling" dependency.

Two modes (see config.auth_mode):
* local     - accounts in our own table, scrypt password hashes, HS256 tokens we sign.
* supabase  - the browser signs in with Supabase Auth; we only verify the Supabase JWT.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import os
import secrets
import threading
import time
from datetime import datetime, timedelta, timezone

import logging

import httpx
import jwt
from fastapi import Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import settings
from .db import get_db
from .models import User

# ---------------- passwords ----------------
_N, _R, _P = 2 ** 14, 8, 1


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    dk = hashlib.scrypt(password.encode(), salt=salt, n=_N, r=_R, p=_P, dklen=32)
    return "scrypt$" + base64.b64encode(salt).decode() + "$" + base64.b64encode(dk).decode()


def verify_password(password: str, stored: str | None) -> bool:
    if not stored or not stored.startswith("scrypt$"):
        return False
    try:
        _, salt_b64, dk_b64 = stored.split("$")
        salt, dk = base64.b64decode(salt_b64), base64.b64decode(dk_b64)
        test = hashlib.scrypt(password.encode(), salt=salt, n=_N, r=_R, p=_P, dklen=len(dk))
        return hmac.compare_digest(test, dk)
    except Exception:
        return False


def password_problem(password: str) -> str | None:
    if len(password) < 8:
        return "Use at least 8 characters."
    if len(password) > 128:
        return "Use at most 128 characters."
    if not any(c.isalpha() for c in password) or not any(c.isdigit() for c in password):
        return "Include at least one letter and one number."
    return None


# ---------------- local tokens ----------------
def create_local_token(user_id: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {"sub": user_id, "iss": "cardiocheck-local", "iat": now,
               "exp": now + timedelta(minutes=settings.token_ttl_minutes)}
    return jwt.encode(payload, settings.secret_key, algorithm="HS256")


def hash_reset_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def new_reset_token() -> str:
    return secrets.token_urlsafe(32)


# ---------------- login throttling (local mode, in memory) ----------------
_attempts: dict[str, list[float]] = {}
_attempt_lock = threading.Lock()
MAX_ATTEMPTS, WINDOW_S = 8, 300


def throttle_check(key: str) -> None:
    now = time.time()
    with _attempt_lock:
        hits = [t for t in _attempts.get(key, []) if now - t < WINDOW_S]
        _attempts[key] = hits
        if len(hits) >= MAX_ATTEMPTS:
            raise HTTPException(429, "Too many attempts. Wait a few minutes and try again.")


def throttle_record(key: str) -> None:
    with _attempt_lock:
        _attempts.setdefault(key, []).append(time.time())


def throttle_clear(key: str) -> None:
    with _attempt_lock:
        _attempts.pop(key, None)


# ---------------- Supabase token verification ----------------
_jwks_client = None
_log = logging.getLogger("uvicorn.error")
_remote_cache: dict[str, tuple[float, dict]] = {}


def _remote_claims(token: str) -> dict:
    """Ask Supabase itself whether this token is valid. Needs no JWT secret and works for any signing key."""
    hit = _remote_cache.get(token)
    if hit and hit[0] > time.time():
        return hit[1]
    try:
        r = httpx.get(f"{settings.supabase_url}/auth/v1/user", timeout=8,
                      headers={"apikey": settings.supabase_anon_key, "Authorization": f"Bearer {token}"})
    except httpx.HTTPError as exc:
        _log.warning("Supabase token check could not reach Supabase: %s", exc)
        raise HTTPException(401, "Could not verify your session with Supabase")
    if r.status_code != 200:
        _log.warning("Supabase rejected the token (HTTP %s): %s", r.status_code, r.text[:200])
        raise HTTPException(401, "Invalid or expired session")
    data = r.json()
    claims = {"sub": data.get("id"), "email": data.get("email"), "user_metadata": data.get("user_metadata") or {}}
    if len(_remote_cache) > 500:
        _remote_cache.clear()
    _remote_cache[token] = (time.time() + 60, claims)
    return claims


def _supabase_claims(token: str) -> dict:
    global _jwks_client
    try:
        header = jwt.get_unverified_header(token)
    except jwt.PyJWTError:
        raise HTTPException(401, "Invalid token")
    alg = header.get("alg", "HS256")
    try:
        if alg == "HS256":
            if not settings.supabase_jwt_secret:
                raise HTTPException(500, "SUPABASE_JWT_SECRET is not configured on the server")
            return jwt.decode(token, settings.supabase_jwt_secret, algorithms=["HS256"],
                              audience="authenticated")
        if _jwks_client is None:
            _jwks_client = jwt.PyJWKClient(f"{settings.supabase_url}/auth/v1/.well-known/jwks.json")
        key = _jwks_client.get_signing_key_from_jwt(token).key
        return jwt.decode(token, key, algorithms=["RS256", "ES256"], audience="authenticated")
    except HTTPException:
        raise
    except jwt.PyJWTError as exc:
        _log.warning("Supabase JWT check failed: %s: %s", type(exc).__name__, exc)
        raise HTTPException(401, "Invalid or expired session")


def _bearer(request: Request) -> str:
    header = request.headers.get("authorization", "")
    if not header.lower().startswith("bearer "):
        raise HTTPException(401, "Not signed in")
    return header[7:].strip()


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    token = _bearer(request)
    if settings.auth_mode == "supabase":
        try:
            claims = _supabase_claims(token)
        except HTTPException as exc:
            if exc.status_code != 401:
                raise
            _log.warning("Local JWT check failed (%s); asking Supabase to verify the token instead", exc.detail)
            claims = _remote_claims(token)
        uid, email = claims.get("sub"), (claims.get("email") or "").lower()
        if not uid:
            raise HTTPException(401, "Invalid token")
        user = db.get(User, uid)
        if user is None:
            meta = claims.get("user_metadata") or {}
            user = User(id=uid, email=email or f"{uid}@unknown.local",
                        name=(meta.get("name") or meta.get("full_name") or email.split("@")[0]))
            db.add(user)
            db.commit()
        return user
    try:
        claims = jwt.decode(token, settings.secret_key, algorithms=["HS256"], issuer="cardiocheck-local")
    except jwt.PyJWTError:
        raise HTTPException(401, "Invalid or expired session")
    user = db.get(User, claims.get("sub", ""))
    if user is None:
        raise HTTPException(401, "Account no longer exists")
    return user
