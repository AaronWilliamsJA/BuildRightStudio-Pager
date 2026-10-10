"""Admin-editable system settings stored in the system_settings table."""
import re
import time
from zoneinfo import ZoneInfo

from backend.core.database import execute, fetch_all

DEFAULTS = {
    "daily_digest_enabled": True,
    "daily_digest_time": "18:00",
    "daily_digest_email": "admin@buildrightstudios.com",
    "digest_timezone": "Asia/Kolkata",
    "emergency_alert_cooldown": 5,
    "broadcast_cooldown": 5,
    "page_ack_timeout_seconds": 60,
    "page_max_escalations": 3,
    "page_escalate_everyone": True,
    "who_can_broadcast": "everyone",
}

_cache = {"at": 0.0, "values": None}
_TTL = 15


def _coerce(key, raw):
    default = DEFAULTS.get(key)
    if isinstance(default, bool):
        return str(raw).lower() in ("1", "true", "yes", "on")
    if isinstance(default, int):
        try:
            return int(raw)
        except (TypeError, ValueError):
            return default
    return raw


def get_all(fresh: bool = False) -> dict:
    now = time.monotonic()
    if not fresh and _cache["values"] is not None and now - _cache["at"] < _TTL:
        return dict(_cache["values"])
    values = dict(DEFAULTS)
    for row in fetch_all("SELECT key, value FROM system_settings"):
        if row["key"] in DEFAULTS:
            values[row["key"]] = _coerce(row["key"], row["value"])
    _cache.update(at=now, values=values)
    return dict(values)


def get(key: str):
    return get_all().get(key, DEFAULTS.get(key))


def validate(updates: dict) -> dict:
    clean = {}
    for key, value in updates.items():
        if key not in DEFAULTS or value is None:
            continue
        if key == "daily_digest_time":
            if not re.match(r"^([01]\d|2[0-3]):[0-5]\d$", str(value)):
                raise ValueError("Digest time must be HH:MM (24h).")
        elif key == "digest_timezone":
            try:
                ZoneInfo(str(value))
            except Exception:
                raise ValueError("Unknown timezone.")
        elif key == "daily_digest_email":
            if not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", str(value)):
                raise ValueError("Digest email is not a valid address.")
        elif key == "who_can_broadcast" and value not in ("everyone", "admins"):
            raise ValueError("who_can_broadcast must be 'everyone' or 'admins'.")
        elif key in ("emergency_alert_cooldown", "broadcast_cooldown"):
            value = int(value)
            if not 0 <= value <= 3600:
                raise ValueError("Cooldowns must be between 0 and 3600 seconds.")
        elif key == "page_ack_timeout_seconds":
            value = int(value)
            if not 15 <= value <= 3600:
                raise ValueError("Acknowledgement timeout must be 15-3600 seconds.")
        elif key == "page_max_escalations":
            value = int(value)
            if not 0 <= value <= 10:
                raise ValueError("Max escalations must be 0-10.")
        clean[key] = _coerce(key, value)
    return clean


def update(updates: dict) -> dict:
    clean = validate(updates)
    for key, value in clean.items():
        stored = ("true" if value else "false") if isinstance(value, bool) else str(value)
        execute(
            "INSERT INTO system_settings (key, value) VALUES (%s, %s) "
            "ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
            (key, stored),
        )
    return get_all(fresh=True)
