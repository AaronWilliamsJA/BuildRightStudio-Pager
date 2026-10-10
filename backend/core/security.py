"""Password hashing, token minting and input policies."""
import hashlib
import hmac
import re
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

from backend.core.config import ACCESS_TOKEN_MINUTES, ALGORITHM, SECRET_KEY

_hasher = PasswordHasher()

USERNAME_RE = re.compile(r"^[A-Za-z0-9_.\-]{3,32}$")
PASSWORD_SPECIAL_RE = re.compile(r"[^A-Za-z0-9]")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


# ---------------------------------------------------------------- passwords
def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def password_needs_rehash(password_hash: str) -> bool:
    try:
        return _hasher.check_needs_rehash(password_hash)
    except Exception:
        return False


def password_problem(password: str) -> Optional[str]:
    """Return a human readable problem with the password, or None if it is fine."""
    if not password or len(password) < 8:
        return "Password must be at least 8 characters."
    if len(password) > 128:
        return "Password must be at most 128 characters."
    if not re.search(r"[A-Z]", password):
        return "Password needs at least one uppercase letter."
    if not re.search(r"\d", password):
        return "Password needs at least one number."
    if not PASSWORD_SPECIAL_RE.search(password):
        return "Password needs at least one special character."
    return None


def username_problem(username: str) -> Optional[str]:
    if not username or not USERNAME_RE.match(username):
        return "Usernames are 3-32 characters: letters, numbers, dots, dashes and underscores."
    return None


def constant_time_equals(a: Optional[str], b: Optional[str]) -> bool:
    if a is None or b is None:
        return False
    return hmac.compare_digest(a.encode(), b.encode())


# ---------------------------------------------------------------- opaque tokens
def new_opaque_token() -> str:
    return secrets.token_urlsafe(48)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


# ---------------------------------------------------------------- JWTs
def create_access_token(user_id, session_id) -> tuple:
    """Return (token, expires_at)."""
    now = utcnow()
    expires = now + timedelta(minutes=ACCESS_TOKEN_MINUTES)
    payload = {
        "sub": str(user_id),
        "sid": str(session_id),
        "typ": "access",
        "iat": int(now.timestamp()),
        "exp": int(expires.timestamp()),
        "jti": uuid.uuid4().hex,
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM), expires


class TokenError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


def decode_access_token(token: str) -> dict:
    if not token:
        raise TokenError("missing_token", "Missing access token")
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise TokenError("token_expired", "Access token expired")
    except jwt.InvalidTokenError:
        raise TokenError("invalid_token", "Invalid access token")
    if payload.get("typ") != "access" or not payload.get("sid") or not payload.get("sub"):
        raise TokenError("invalid_token", "Invalid access token")
    return payload


def create_scoped_token(purpose: str, claims: dict, ttl: timedelta) -> str:
    """Short-lived signed token for a single purpose (e.g. acknowledging a page from a push)."""
    now = utcnow()
    payload = {**claims, "typ": purpose, "iat": int(now.timestamp()), "exp": int((now + ttl).timestamp())}
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def decode_scoped_token(token: str, purpose: str) -> Optional[dict]:
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except jwt.InvalidTokenError:
        return None
    if payload.get("typ") != purpose:
        return None
    return payload


def decode_legacy_refresh_token(token: str) -> Optional[str]:
    """v1 refresh tokens were JWTs with sub=username, type=refresh. Returns the username."""
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except jwt.InvalidTokenError:
        return None
    if payload.get("type") != "refresh":
        return None
    return payload.get("sub")
