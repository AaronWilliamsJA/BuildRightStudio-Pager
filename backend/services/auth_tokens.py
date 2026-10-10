"""One-time email tokens and login throttling."""
from datetime import timedelta
from typing import Optional

from backend.core.database import execute, fetch_one, transaction
from backend.core.security import hash_token, new_opaque_token, utcnow

VERIFY_EMAIL = "verify_email"
RESET_PASSWORD = "reset_password"
TTL = {VERIFY_EMAIL: timedelta(hours=48), RESET_PASSWORD: timedelta(hours=1)}

MAX_FAILURES = 5
LOCKOUT = timedelta(minutes=15)


def create(user_id, purpose: str) -> str:
    token = new_opaque_token()
    with transaction() as conn:
        # Only the newest link of each kind works.
        conn.execute("UPDATE user_tokens SET used_at = now() WHERE user_id = %s AND purpose = %s AND used_at IS NULL",
                     (str(user_id), purpose))
        conn.execute(
            "INSERT INTO user_tokens (token_hash, user_id, purpose, expires_at) VALUES (%s, %s, %s, %s)",
            (hash_token(token), str(user_id), purpose, utcnow() + TTL[purpose]),
        )
    return token


def consume(token: str, purpose: str) -> Optional[str]:
    """Mark a token used and return its user id, or None if invalid/expired/used."""
    if not token:
        return None
    row = fetch_one(
        "UPDATE user_tokens SET used_at = now() WHERE token_hash = %s AND purpose = %s "
        "AND used_at IS NULL AND expires_at > now() RETURNING user_id",
        (hash_token(token), purpose),
    )
    return str(row["user_id"]) if row else None


def peek(token: str, purpose: str) -> Optional[str]:
    if not token:
        return None
    row = fetch_one(
        "SELECT user_id FROM user_tokens WHERE token_hash = %s AND purpose = %s AND used_at IS NULL AND expires_at > now()",
        (hash_token(token), purpose),
    )
    return str(row["user_id"]) if row else None


# ------------------------------------------------------------------ throttling
def _key(identifier: str, ip: str) -> str:
    return f"{(identifier or '').strip().lower()}|{ip}"


def lockout_remaining(identifier: str, ip: str) -> int:
    row = fetch_one("SELECT locked_until FROM auth_throttle WHERE key = %s", (_key(identifier, ip),))
    if row and row["locked_until"] and row["locked_until"] > utcnow():
        return int((row["locked_until"] - utcnow()).total_seconds()) + 1
    return 0


def record_failure(identifier: str, ip: str):
    key = _key(identifier, ip)
    row = fetch_one(
        "INSERT INTO auth_throttle (key, failures, updated_at) VALUES (%s, 1, now()) "
        "ON CONFLICT (key) DO UPDATE SET failures = CASE "
        "  WHEN auth_throttle.updated_at < now() - interval '15 minutes' THEN 1 "
        "  ELSE auth_throttle.failures + 1 END, updated_at = now() "
        "RETURNING failures",
        (key,),
    )
    if row and row["failures"] >= MAX_FAILURES:
        execute("UPDATE auth_throttle SET locked_until = %s, failures = 0 WHERE key = %s", (utcnow() + LOCKOUT, key))


def clear_failures(identifier: str, ip: str):
    execute("DELETE FROM auth_throttle WHERE key = %s", (_key(identifier, ip),))
