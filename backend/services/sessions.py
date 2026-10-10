"""Discord-style sessions.

* Access tokens are short-lived JWTs (2h by default) bound to a session id.
* Refresh tokens are opaque, stored hashed, and rotated on every use. The
  session's expiry slides forward on each refresh, so active users stay signed
  in indefinitely while idle sessions expire after REFRESH_TOKEN_DAYS.
* Presenting an already-rotated refresh token outside a short grace window is
  treated as theft and revokes the whole session.
"""
import time
from datetime import timedelta
from typing import Optional

from backend.core.config import REFRESH_TOKEN_DAYS, logger
from backend.core.database import execute, fetch_all, fetch_one, transaction
from backend.core.hub import hub
from backend.core.security import (
    TokenError, create_access_token, decode_access_token, decode_legacy_refresh_token, hash_token,
    new_opaque_token, utcnow,
)
from backend.services import users as users_svc

ROTATION_GRACE = timedelta(seconds=30)

# Small cache so every API call doesn't need a session lookup.
_auth_cache: dict = {}
_AUTH_CACHE_TTL = 20


class AuthError(Exception):
    def __init__(self, code: str, message: str, status: int = 401):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


def _expiry():
    return utcnow() + timedelta(days=REFRESH_TOKEN_DAYS)


def create_session(user_id, user_agent: Optional[str], ip: Optional[str]) -> tuple:
    refresh = new_opaque_token()
    row = fetch_one(
        "INSERT INTO auth_sessions (user_id, refresh_hash, user_agent, ip_address, expires_at) "
        "VALUES (%s, %s, %s, %s, %s) RETURNING id",
        (str(user_id), hash_token(refresh), user_agent, ip, _expiry()),
    )
    return str(row["id"]), refresh


def issue(user: dict, user_agent: Optional[str], ip: Optional[str]) -> dict:
    """Create a new session for a freshly authenticated user and return the token bundle."""
    session_id, refresh = create_session(user["id"], user_agent, ip)
    return bundle(user, session_id, refresh)


def bundle(user: dict, session_id: str, refresh: Optional[str]) -> dict:
    access, expires = create_access_token(user["id"], session_id)
    return {
        "access_token": access,
        "token_type": "bearer",
        "expires_at": expires.isoformat(),
        "expires_in": int((expires - utcnow()).total_seconds()),
        "refresh_token": refresh,
        "session_id": session_id,
        "user": users_svc.private(user),
    }


def rotate(refresh_token: str, user_agent: Optional[str], ip: Optional[str]) -> dict:
    if not refresh_token:
        raise AuthError("invalid_refresh", "Missing refresh token")
    token_hash = hash_token(refresh_token)
    reused_session = None
    with transaction() as conn:
        session = conn.execute(
            "SELECT * FROM auth_sessions WHERE refresh_hash = %s FOR UPDATE", (token_hash,)
        ).fetchone()
        if session:
            if session["revoked_at"] is not None or session["expires_at"] <= utcnow():
                raise AuthError("session_expired", "Session expired. Please sign in again.")
            new_refresh = new_opaque_token()
            conn.execute(
                "UPDATE auth_sessions SET refresh_hash = %s, previous_hash = %s, rotated_at = now(), "
                "last_used_at = now(), expires_at = %s, user_agent = COALESCE(%s, user_agent), "
                "ip_address = COALESCE(%s, ip_address) WHERE id = %s",
                (hash_token(new_refresh), token_hash, _expiry(), user_agent, ip, session["id"]),
            )
            session_id, refresh_out = str(session["id"]), new_refresh
        else:
            previous = conn.execute(
                "SELECT * FROM auth_sessions WHERE previous_hash = %s FOR UPDATE", (token_hash,)
            ).fetchone()
            if not previous:
                raise AuthError("invalid_refresh", "Invalid refresh token")
            if previous["revoked_at"] is not None:
                raise AuthError("session_expired", "Session expired. Please sign in again.")
            if previous["rotated_at"] and utcnow() - previous["rotated_at"] <= ROTATION_GRACE:
                # Two tabs refreshed at once; the other tab already holds the new token.
                session_id, refresh_out = str(previous["id"]), None
            else:
                conn.execute(
                    "UPDATE auth_sessions SET revoked_at = now(), revoke_reason = 'refresh_token_reuse' WHERE id = %s",
                    (previous["id"],),
                )
                reused_session = str(previous["id"])
    if reused_session:
        # Raised after the transaction commits so the revocation sticks.
        logger.warning("Refresh token reuse detected for session %s; session revoked", reused_session)
        _close_sessions([reused_session])
        raise AuthError("session_revoked", "This session was signed out for your security.")
    user = users_svc.get(session["user_id"] if session else previous["user_id"])
    if not user or user.get("is_banned"):
        raise AuthError("banned", "This account is suspended.", 403)
    return bundle(user, session_id, refresh_out)


def upgrade_legacy(refresh_token: str, user_agent: Optional[str], ip: Optional[str]) -> Optional[dict]:
    """Swap a v1 JWT refresh token for a v2 session so existing users stay signed in."""
    username = decode_legacy_refresh_token(refresh_token)
    if not username:
        return None
    row = fetch_one("SELECT token FROM refresh_tokens WHERE token = %s", (refresh_token,))
    if not row:
        return None
    user = users_svc.get_by_username(username)
    if not user or user.get("is_banned"):
        return None
    execute("DELETE FROM refresh_tokens WHERE token = %s", (refresh_token,))
    return issue(user, user_agent, ip)


def authenticate(access_token: str) -> tuple:
    """Validate an access token. Returns (user, session_id) or raises AuthError."""
    try:
        claims = decode_access_token(access_token)
    except TokenError as exc:
        raise AuthError(exc.code, exc.message)
    sid = claims["sid"]
    cached = _auth_cache.get(sid)
    now = time.monotonic()
    if cached and now - cached[0] < _AUTH_CACHE_TTL:
        user = cached[1]
    else:
        user = fetch_one(
            f"SELECT {', '.join('u.' + c.strip() for c in users_svc.USER_COLUMNS.split(','))}, "
            "s.revoked_at AS session_revoked_at, s.expires_at AS session_expires_at "
            "FROM auth_sessions s JOIN users u ON u.id = s.user_id WHERE s.id = %s",
            (sid,),
        )
        if user:
            _auth_cache[sid] = (now, user)
    if not user or str(user["id"]) != claims["sub"]:
        raise AuthError("session_revoked", "Session not found. Please sign in again.")
    if user["session_revoked_at"] is not None or user["session_expires_at"] <= utcnow():
        raise AuthError("session_revoked", "Session was signed out. Please sign in again.")
    if user.get("is_banned"):
        raise AuthError("banned", "This account is suspended.", 403)
    return user, sid


def invalidate_cache(session_ids=None, user_id=None):
    if session_ids:
        for sid in session_ids:
            _auth_cache.pop(str(sid), None)
    if user_id:
        for sid, (_, user) in list(_auth_cache.items()):
            if str(user["id"]) == str(user_id):
                _auth_cache.pop(sid, None)


def _close_sessions(session_ids):
    ids = {str(s) for s in session_ids}
    invalidate_cache(session_ids=ids)
    hub.call_threadsafe(
        hub.close_where,
        lambda conn: conn.session_id in ids,
        4003,
        "Session revoked",
        {"t": "INVALID_SESSION", "d": {"code": "session_revoked", "message": "This session was signed out."}},
    )


def revoke(session_id, reason: str = "logout"):
    execute("UPDATE auth_sessions SET revoked_at = now(), revoke_reason = %s WHERE id = %s AND revoked_at IS NULL",
            (reason, str(session_id)))
    _close_sessions([session_id])


def revoke_all(user_id, *, except_session=None, reason: str = "logout_all") -> int:
    rows = fetch_all(
        "UPDATE auth_sessions SET revoked_at = now(), revoke_reason = %s "
        "WHERE user_id = %s AND revoked_at IS NULL AND (%s::uuid IS NULL OR id <> %s::uuid) RETURNING id",
        (reason, str(user_id), except_session, except_session),
    )
    ids = [str(r["id"]) for r in rows]
    if ids:
        _close_sessions(ids)
    invalidate_cache(user_id=user_id)
    return len(ids)


def list_for_user(user_id, current_session=None) -> list:
    rows = fetch_all(
        "SELECT id, user_agent, ip_address, created_at, last_used_at, expires_at FROM auth_sessions "
        "WHERE user_id = %s AND revoked_at IS NULL AND expires_at > now() ORDER BY last_used_at DESC",
        (str(user_id),),
    )
    online = {c.session_id for c in hub.user_connections(user_id)}
    return [{
        "id": str(r["id"]),
        "user_agent": r["user_agent"],
        "ip_address": r["ip_address"],
        "created_at": r["created_at"].isoformat(),
        "last_used_at": r["last_used_at"].isoformat(),
        "expires_at": r["expires_at"].isoformat(),
        "current": str(r["id"]) == str(current_session),
        "online": str(r["id"]) in online,
    } for r in rows]


def prune_expired():
    execute("DELETE FROM auth_sessions WHERE expires_at < now() - interval '7 days' "
            "OR (revoked_at IS NOT NULL AND revoked_at < now() - interval '7 days')")
    execute("DELETE FROM user_tokens WHERE expires_at < now() - interval '1 day'")
    execute("DELETE FROM refresh_tokens WHERE expires_at < now()")
