"""Security audit log. Writes are best-effort and never break the caller."""
import logging
from datetime import datetime, timezone
from typing import Optional

from backend.core.config import logger
from backend.core.database import execute
from backend.core.hub import hub

audit_logger = logging.getLogger("pager-audit")


def log(actor: Optional[dict], action: str, ip: Optional[str], details: Optional[str] = None,
        *, username: Optional[str] = None):
    """Record an audit event. `actor` is a user row/dict (or None for anonymous events)."""
    actor_id = str(actor["id"]) if actor else None
    name = actor["username"] if actor else username
    try:
        execute(
            "INSERT INTO audit_logs (user_id, actor_id, username, ip_address, action, details) "
            "VALUES (%s, %s, %s, %s, %s, %s)",
            (name, actor_id, name, ip, action, (details or "")[:2000]),
        )
        audit_logger.info("[AUDIT] %s | user=%s ip=%s | %s", action, name, ip, details)
        hub.emit_threadsafe("ADMIN_EVENT", {
            "action": action,
            "username": name,
            "user_id": actor_id,
            "ip_address": ip,
            "details": details,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }, admins_only=True)
    except Exception as exc:  # pragma: no cover - logging must never raise
        logger.error("Failed to write audit log (%s): %s", action, exc)
