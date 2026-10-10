"""User accounts and profiles."""
import re
import uuid
from datetime import timedelta, timezone
from typing import Optional

from backend.core.config import ADMIN_ROLES, ALL_ROLES
from backend.core.database import execute, fetch_all, fetch_one
from backend.core.security import username_problem, utcnow

USER_COLUMNS = (
    "id, username, display_name, email, role, status, is_verified, is_banned, phone, sms_alerts, "
    "auth_provider, created_at, last_seen_at, username_changed_at, password_hash"
)
STATUSES = ("available", "busy", "dnd")
USERNAME_COOLDOWN = timedelta(minutes=15)


class ProfileError(Exception):
    pass


def _iso(value):
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.isoformat()


def is_admin(user: dict) -> bool:
    return (user or {}).get("role") in ADMIN_ROLES


def public(user: dict) -> dict:
    return {
        "id": str(user["id"]),
        "username": user["username"],
        "display_name": user.get("display_name") or None,
        "role": user.get("role") or "Field Responder",
        "status": user.get("status") or "available",
        "created_at": _iso(user.get("created_at")),
        "last_seen_at": _iso(user.get("last_seen_at")),
    }


def private(user: dict) -> dict:
    data = public(user)
    data.update({
        "email": user.get("email"),
        "is_verified": bool(user.get("is_verified")),
        "phone": user.get("phone"),
        "sms_alerts": bool(user.get("sms_alerts")),
        "auth_provider": user.get("auth_provider") or "local",
        "username_changed_at": _iso(user.get("username_changed_at")),
        "is_admin": is_admin(user),
    })
    return data


def admin_view(user: dict) -> dict:
    data = private(user)
    data["is_banned"] = bool(user.get("is_banned"))
    return data


def get(user_id) -> Optional[dict]:
    try:
        uuid.UUID(str(user_id))
    except (ValueError, TypeError):
        return None
    return fetch_one(f"SELECT {USER_COLUMNS} FROM users WHERE id = %s", (str(user_id),))


def get_by_username(username: str) -> Optional[dict]:
    return fetch_one(f"SELECT {USER_COLUMNS} FROM users WHERE lower(username) = lower(%s) ORDER BY created_at LIMIT 1",
                     (username,))


def get_by_email(email: str) -> Optional[dict]:
    return fetch_one(f"SELECT {USER_COLUMNS} FROM users WHERE lower(email) = lower(%s) ORDER BY created_at LIMIT 1",
                     (email,))


def get_by_login(identifier: str) -> Optional[dict]:
    identifier = (identifier or "").strip()
    if "@" in identifier:
        return get_by_email(identifier)
    return get_by_username(identifier)


def list_all(include_banned: bool = False) -> list:
    where = "" if include_banned else "WHERE NOT COALESCE(is_banned, FALSE)"
    return fetch_all(f"SELECT {USER_COLUMNS} FROM users {where} ORDER BY lower(username)")


def username_taken(username: str, exclude_id=None) -> bool:
    row = fetch_one("SELECT id FROM users WHERE lower(username) = lower(%s)", (username,))
    return bool(row) and str(row["id"]) != str(exclude_id or "")


def unique_username(base: str) -> str:
    candidate = re.sub(r"[^A-Za-z0-9_.\-]", "", base or "")[:24] or "user"
    if len(candidate) < 3:
        candidate = f"{candidate}user"
    name = candidate
    while username_taken(name):
        name = f"{candidate}_{uuid.uuid4().hex[:4]}"
    return name


def create(username: str, email: Optional[str], password_hash: str, role: str = "Field Responder",
           verified: bool = False, provider: str = "local") -> dict:
    if role not in ALL_ROLES:
        role = "Field Responder"
    return fetch_one(
        f"INSERT INTO users (username, email, password_hash, role, is_verified, auth_provider) "
        f"VALUES (%s, %s, %s, %s, %s, %s) RETURNING {USER_COLUMNS}",
        (username, email, password_hash, role, verified, provider),
    )


def update_profile(user: dict, *, username: Optional[str] = None, display_name=None, phone=None,
                   sms_alerts: Optional[bool] = None) -> dict:
    sets, params = [], []
    if username is not None and username != user["username"]:
        problem = username_problem(username)
        if problem:
            raise ProfileError(problem)
        changed_at = user.get("username_changed_at")
        if changed_at and utcnow() - changed_at < USERNAME_COOLDOWN and username.lower() != user["username"].lower():
            raise ProfileError("You changed your username recently. Try again in a few minutes.")
        if username_taken(username, exclude_id=user["id"]):
            raise ProfileError("That username is already taken.")
        sets += ["username = %s", "username_changed_at = now()"]
        params.append(username)
    if display_name is not None:
        display_name = display_name.strip()
        if len(display_name) > 32:
            raise ProfileError("Display names are at most 32 characters.")
        sets.append("display_name = %s")
        params.append(display_name or None)
    if phone is not None:
        phone = phone.strip()
        if phone and not re.match(r"^\+[1-9]\d{7,14}$", phone):
            raise ProfileError("Phone numbers must be in international format, e.g. +919876543210.")
        sets.append("phone = %s")
        params.append(phone or None)
    if sms_alerts is not None:
        sets.append("sms_alerts = %s")
        params.append(bool(sms_alerts))
    if not sets:
        return user
    params.append(str(user["id"]))
    # Messages reference users by id, so history follows the new name automatically.
    return fetch_one(f"UPDATE users SET {', '.join(sets)} WHERE id = %s RETURNING {USER_COLUMNS}", params)


def set_status(user_id, status: str):
    if status not in STATUSES:
        raise ProfileError("Unknown status.")
    execute("UPDATE users SET status = %s WHERE id = %s", (status, str(user_id)))


def set_password(user_id, password_hash: str):
    execute("UPDATE users SET password_hash = %s WHERE id = %s", (password_hash, str(user_id)))


def mark_verified(user_id):
    execute("UPDATE users SET is_verified = TRUE, verification_token = NULL WHERE id = %s", (str(user_id),))


def touch_last_seen(user_id):
    execute("UPDATE users SET last_seen_at = now() WHERE id = %s", (str(user_id),))


def set_role(user_id, role: str) -> Optional[dict]:
    if role not in ALL_ROLES:
        raise ProfileError("Invalid role.")
    return fetch_one(f"UPDATE users SET role = %s WHERE id = %s RETURNING {USER_COLUMNS}", (role, str(user_id)))


def set_banned(user_id, banned: bool) -> Optional[dict]:
    return fetch_one(f"UPDATE users SET is_banned = %s WHERE id = %s RETURNING {USER_COLUMNS}",
                     (bool(banned), str(user_id)))
