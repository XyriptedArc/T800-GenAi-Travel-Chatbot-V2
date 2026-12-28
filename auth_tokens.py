"""
Stateless JWT authentication helpers for Vercel Serverless Functions.
Replaces the in-memory _TOKENS dictionary from bridge_server.py so user sessions
remain valid across concurrent and scale-to-zero Fluid Compute instances.
"""

from __future__ import annotations

import os
import time
from typing import Optional

import jwt

JWT_ALGORITHM = "HS256"
TOKEN_TTL_SECONDS = 86400 * 7  # 7 days


def _get_jwt_secret() -> str:
    secret = (
        os.environ.get("JWT_SECRET")
        or os.environ.get("AUTH_SECRET")
        or ""
    ).strip()
    if not secret:
        raise RuntimeError(
            "JWT_SECRET environment variable is missing. Configure JWT_SECRET in Vercel project settings."
        )
    return secret


def issue_token_for_user(user_id: int, username: str = "") -> str:
    """Issue a signed stateless JWT for an authenticated user."""
    now = int(time.time())
    payload = {
        "sub": str(int(user_id)),
        "usr": username,
        "iat": now,
        "exp": now + TOKEN_TTL_SECONDS,
    }
    return jwt.encode(payload, _get_jwt_secret(), algorithm=JWT_ALGORITHM)


def resolve_token(token: str) -> Optional[int]:
    """Verify a signed JWT and return user_id, or None if invalid/expired."""
    clean = (token or "").strip()
    if not clean:
        return None
    if clean.lower().startswith("bearer "):
        clean = clean[7:].strip()
    try:
        payload = jwt.decode(clean, _get_jwt_secret(), algorithms=[JWT_ALGORITHM])
        sub = payload.get("sub")
        return int(sub) if sub is not None else None
    except Exception:
        return None
