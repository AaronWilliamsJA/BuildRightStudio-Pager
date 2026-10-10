"""Pages (alerts) with server-side acknowledgement and escalation.

Lifecycle: active -> acknowledged (first ack stops escalation) -> resolved.
If nobody acknowledges within the timeout, the page re-rings its recipients;
at level 2 a targeted page widens to everyone (if enabled); after the last
level it is marked "unanswered". Escalation state lives in the database, so a
sleeping Render instance catches up as soon as it wakes.
"""
import time
import uuid
from datetime import timedelta
from typing import Optional

from backend.core.database import execute, fetch_all, fetch_one, transaction
from backend.core.security import utcnow
from backend.services import settings_service
from backend.services import users as users_svc

KINDS = ("emergency", "broadcast", "incident")
MAX_MESSAGE = 500
ESCALATING_KINDS = ("emergency", "incident")

_last_page_at: dict = {}


class PageError(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.message = message
        self.status = status


def _iso(value):
    return value.isoformat() if value else None


def serialize(page: dict, acks: Optional[list] = None) -> dict:
    if acks is None:
        acks = fetch_all("SELECT user_id, acked_at FROM page_acks WHERE page_id = %s ORDER BY acked_at", (page["id"],))
    return {
        "id": str(page["id"]),
        "kind": page["kind"],
        "sender_id": str(page["sender_id"]) if page.get("sender_id") else None,
        "message": page["message"],
        "target_ids": [str(t) for t in (page.get("target_ids") or [])],
        "incident_id": page.get("incident_id"),
        "status": page["status"],
        "escalation_level": page["escalation_level"],
        "next_escalation_at": _iso(page.get("next_escalation_at")),
        "created_at": _iso(page["created_at"]),
        "acknowledged_at": _iso(page.get("acknowledged_at")),
        "resolved_at": _iso(page.get("resolved_at")),
        "resolved_by": str(page["resolved_by"]) if page.get("resolved_by") else None,
        "acks": [{"user_id": str(a["user_id"]), "acked_at": _iso(a["acked_at"])} for a in acks],
    }


def get(page_id) -> Optional[dict]:
    try:
        uuid.UUID(str(page_id))
    except (ValueError, TypeError):
        return None
    return fetch_one("SELECT * FROM pages WHERE id = %s", (str(page_id),))


def recipients(page: dict) -> list:
    """Users who should be alerted for this page (never the sender)."""
    sender = str(page["sender_id"]) if page.get("sender_id") else None
    targets = [str(t) for t in (page.get("target_ids") or [])]
    if targets:
        rows = fetch_all(f"SELECT {users_svc.USER_COLUMNS} FROM users WHERE id = ANY(%s::uuid[]) "
                         "AND NOT COALESCE(is_banned, FALSE)", (targets,))
    else:
        rows = users_svc.list_all()
    return [r for r in rows if str(r["id"]) != sender]


def check_cooldown(user: dict, kind: str):
    key = (str(user["id"]), kind)
    setting = "broadcast_cooldown" if kind == "broadcast" else "emergency_alert_cooldown"
    cooldown = settings_service.get(setting) or 0
    last = _last_page_at.get(key)
    now = time.monotonic()
    if last and now - last < cooldown:
        raise PageError(f"Please wait {int(cooldown - (now - last)) + 1}s before sending another page.", 429)
    _last_page_at[key] = now


def create(sender: dict, kind: str, message: str, target_ids: list, incident_id: Optional[int] = None) -> dict:
    if kind not in KINDS:
        raise PageError("Unknown page type.")
    message = (message or "").strip()
    if not message:
        raise PageError("Add a short message so people know what's happening.")
    if len(message) > MAX_MESSAGE:
        raise PageError(f"Page messages are limited to {MAX_MESSAGE} characters.")
    if kind == "broadcast" and settings_service.get("who_can_broadcast") == "admins" and not users_svc.is_admin(sender):
        raise PageError("Only supervisors can send broadcasts.", 403)

    clean_targets = []
    for tid in target_ids or []:
        try:
            clean_targets.append(str(uuid.UUID(str(tid))))
        except ValueError:
            raise PageError("Invalid recipient.")
    clean_targets = [t for t in dict.fromkeys(clean_targets) if t != str(sender["id"])]
    if clean_targets:
        found = fetch_one("SELECT count(*) AS n FROM users WHERE id = ANY(%s::uuid[])", (clean_targets,))["n"]
        if found != len(clean_targets):
            raise PageError("One or more recipients no longer exist.")
    if kind == "broadcast":
        clean_targets = []

    timeout = settings_service.get("page_ack_timeout_seconds")
    escalates = kind in ESCALATING_KINDS and settings_service.get("page_max_escalations") > 0
    next_at = utcnow() + timedelta(seconds=timeout) if escalates else None
    return fetch_one(
        "INSERT INTO pages (kind, sender_id, message, target_ids, incident_id, next_escalation_at) "
        "VALUES (%s, %s, %s, %s::uuid[], %s, %s) RETURNING *",
        (kind, str(sender["id"]), message, clean_targets, incident_id, next_at),
    )


def acknowledge(page_id, user: dict) -> tuple:
    """Record an acknowledgement. Returns (page, newly_acked, incident_id_acknowledged)."""
    page = get(page_id)
    if not page:
        raise PageError("Page not found.", 404)
    if page["status"] == "resolved":
        return page, False, None
    inserted = fetch_one(
        "INSERT INTO page_acks (page_id, user_id) VALUES (%s, %s) ON CONFLICT DO NOTHING RETURNING user_id",
        (page["id"], str(user["id"])),
    )
    incident_acked = None
    if page["status"] in ("active", "unanswered"):
        page = fetch_one(
            "UPDATE pages SET status = 'acknowledged', acknowledged_at = now(), next_escalation_at = NULL "
            "WHERE id = %s RETURNING *", (page["id"],),
        )
        if page.get("incident_id"):
            incident_acked = page["incident_id"]
    return page, bool(inserted), incident_acked


def resolve(page_id, user: dict) -> dict:
    page = get(page_id)
    if not page:
        raise PageError("Page not found.", 404)
    if str(page.get("sender_id")) != str(user["id"]) and not users_svc.is_admin(user):
        raise PageError("Only the sender or a supervisor can resolve this page.", 403)
    return fetch_one(
        "UPDATE pages SET status = 'resolved', resolved_at = now(), resolved_by = %s, next_escalation_at = NULL "
        "WHERE id = %s RETURNING *", (str(user["id"]), page["id"]),
    )


def list_recent(limit: int = 50, open_only: bool = False) -> list:
    where = "WHERE status IN ('active', 'acknowledged', 'unanswered') AND created_at > now() - interval '24 hours'" \
        if open_only else ""
    rows = fetch_all(f"SELECT * FROM pages {where} ORDER BY created_at DESC LIMIT %s", (limit,))
    if not rows:
        return []
    acks = fetch_all("SELECT page_id, user_id, acked_at FROM page_acks WHERE page_id = ANY(%s::uuid[]) ORDER BY acked_at",
                     ([str(r["id"]) for r in rows],))
    by_page: dict = {}
    for a in acks:
        by_page.setdefault(str(a["page_id"]), []).append(a)
    return [serialize(r, by_page.get(str(r["id"]), [])) for r in rows]


def claim_due_escalations() -> list:
    """Atomically advance every page whose escalation is due. Returns [(page, widened)]."""
    max_levels = settings_service.get("page_max_escalations")
    timeout = settings_service.get("page_ack_timeout_seconds")
    widen = settings_service.get("page_escalate_everyone")
    results = []
    with transaction() as conn:
        due = conn.execute(
            "SELECT * FROM pages WHERE status = 'active' AND next_escalation_at IS NOT NULL "
            "AND next_escalation_at <= now() ORDER BY next_escalation_at LIMIT 20 FOR UPDATE SKIP LOCKED"
        ).fetchall()
        for page in due:
            level = page["escalation_level"] + 1
            if level > max_levels:
                updated = conn.execute(
                    "UPDATE pages SET status = 'unanswered', next_escalation_at = NULL WHERE id = %s RETURNING *",
                    (page["id"],),
                ).fetchone()
                results.append((updated, False))
                continue
            widened = bool(widen and level >= 2 and page["target_ids"])
            updated = conn.execute(
                "UPDATE pages SET escalation_level = %s, next_escalation_at = %s, "
                "target_ids = CASE WHEN %s THEN '{}'::uuid[] ELSE target_ids END WHERE id = %s RETURNING *",
                (level, utcnow() + timedelta(seconds=timeout), widened, page["id"]),
            ).fetchone()
            results.append((updated, widened))
    return results


def count_today() -> int:
    return fetch_one("SELECT count(*) AS n FROM pages WHERE created_at >= date_trunc('day', now())")["n"]


def expire_stale():
    """Close pages nobody resolved after a day so the alert feed stays clean."""
    execute("UPDATE pages SET status = 'resolved', resolved_at = now(), next_escalation_at = NULL "
            "WHERE status IN ('active', 'acknowledged', 'unanswered') AND created_at < now() - interval '24 hours'")
