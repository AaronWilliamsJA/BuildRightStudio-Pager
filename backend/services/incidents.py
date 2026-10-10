"""Incident tickets with an activity timeline."""
import uuid
from typing import Optional

from psycopg.types.json import Jsonb

from backend.core.database import fetch_all, fetch_one, transaction

PRIORITIES = ("critical", "high", "medium", "low")
STATUSES = ("open", "acknowledged", "in_progress", "resolved")
STATUS_LABEL = {"open": "Open", "acknowledged": "Acknowledged", "in_progress": "In progress", "resolved": "Resolved"}


class IncidentError(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.message = message
        self.status = status


def _iso(value):
    return value.isoformat() if value else None


def serialize(row: dict) -> dict:
    return {
        "id": row["id"],
        "title": row["title"],
        "description": row.get("description"),
        "priority": row["priority"],
        "status": row["status"],
        "location": row.get("location"),
        "created_by": str(row["created_by"]) if row.get("created_by") else None,
        "assignee_ids": [str(a) for a in (row.get("assignee_ids") or [])],
        "created_at": _iso(row["created_at"]),
        "updated_at": _iso(row["updated_at"]),
        "acknowledged_at": _iso(row.get("acknowledged_at")),
        "resolved_at": _iso(row.get("resolved_at")),
        "comment_count": row.get("comment_count"),
    }


def serialize_event(row: dict) -> dict:
    return {
        "id": row["id"],
        "incident_id": row["incident_id"],
        "user_id": str(row["user_id"]) if row.get("user_id") else None,
        "kind": row["kind"],
        "body": row.get("body"),
        "data": row.get("data"),
        "created_at": _iso(row["created_at"]),
    }


def _clean_ids(ids) -> list:
    out = []
    for value in ids or []:
        try:
            out.append(str(uuid.UUID(str(value))))
        except ValueError:
            raise IncidentError("Invalid assignee.")
    out = list(dict.fromkeys(out))
    if out:
        found = fetch_one("SELECT count(*) AS n FROM users WHERE id = ANY(%s::uuid[])", (out,))["n"]
        if found != len(out):
            raise IncidentError("One or more assignees no longer exist.")
    return out


def _event(conn, incident_id: int, user_id, kind: str, body: Optional[str] = None, data: Optional[dict] = None) -> dict:
    return conn.execute(
        "INSERT INTO incident_events (incident_id, user_id, kind, body, data) VALUES (%s, %s, %s, %s, %s) RETURNING *",
        (incident_id, str(user_id) if user_id else None, kind, body, Jsonb(data) if data else None),
    ).fetchone()


def create(user: dict, title: str, description: Optional[str], priority: str, location: Optional[str],
           assignee_ids) -> tuple:
    title = (title or "").strip()
    if not 3 <= len(title) <= 140:
        raise IncidentError("Titles are 3-140 characters.")
    if priority not in PRIORITIES:
        raise IncidentError("Unknown priority.")
    description = (description or "").strip()[:4000] or None
    location = (location or "").strip()[:200] or None
    assignees = _clean_ids(assignee_ids)
    with transaction() as conn:
        incident = conn.execute(
            "INSERT INTO incidents (title, description, priority, location, created_by, assignee_ids) "
            "VALUES (%s, %s, %s, %s, %s, %s::uuid[]) RETURNING *",
            (title, description, priority, location, str(user["id"]), assignees),
        ).fetchone()
        event = _event(conn, incident["id"], user["id"], "created", None, {"priority": priority})
    return incident, [event]


def get(incident_id) -> Optional[dict]:
    try:
        incident_id = int(incident_id)
    except (TypeError, ValueError):
        return None
    return fetch_one("SELECT * FROM incidents WHERE id = %s", (incident_id,))


def events(incident_id: int) -> list:
    return [serialize_event(e) for e in
            fetch_all("SELECT * FROM incident_events WHERE incident_id = %s ORDER BY id", (incident_id,))]


def list_incidents(status: Optional[str] = None, limit: int = 100) -> list:
    params = []
    where = ""
    if status == "active":
        where = "WHERE i.status <> 'resolved'"
    elif status in STATUSES:
        where = "WHERE i.status = %s"
        params.append(status)
    params.append(max(1, min(limit, 200)))
    rows = fetch_all(
        "SELECT i.*, (SELECT count(*) FROM incident_events e WHERE e.incident_id = i.id AND e.kind = 'comment') "
        f"AS comment_count FROM incidents i {where} "
        "ORDER BY (i.status = 'resolved'), array_position(ARRAY['critical','high','medium','low'], i.priority), "
        "i.id DESC LIMIT %s",
        params,
    )
    return [serialize(r) for r in rows]


def update(incident: dict, user: dict, *, status=None, priority=None, title=None, description=None,
           location=None, assignee_ids=None) -> tuple:
    sets, params, new_events = [], [], []
    with transaction() as conn:
        if status is not None and status != incident["status"]:
            if status not in STATUSES:
                raise IncidentError("Unknown status.")
            sets.append("status = %s")
            params.append(status)
            if status == "acknowledged" and not incident.get("acknowledged_at"):
                sets.append("acknowledged_at = now()")
            if status == "resolved":
                sets.append("resolved_at = now()")
            elif incident["status"] == "resolved":
                sets.append("resolved_at = NULL")
            new_events.append(_event(conn, incident["id"], user["id"], "status", None,
                                     {"from": incident["status"], "to": status}))
        if priority is not None and priority != incident["priority"]:
            if priority not in PRIORITIES:
                raise IncidentError("Unknown priority.")
            sets.append("priority = %s")
            params.append(priority)
            new_events.append(_event(conn, incident["id"], user["id"], "priority", None,
                                     {"from": incident["priority"], "to": priority}))
        if title is not None and title.strip() != incident["title"]:
            title = title.strip()
            if not 3 <= len(title) <= 140:
                raise IncidentError("Titles are 3-140 characters.")
            sets.append("title = %s")
            params.append(title)
            new_events.append(_event(conn, incident["id"], user["id"], "edited", None, {"field": "title"}))
        if description is not None:
            sets.append("description = %s")
            params.append(description.strip()[:4000] or None)
        if location is not None:
            sets.append("location = %s")
            params.append(location.strip()[:200] or None)
        if assignee_ids is not None:
            clean = _clean_ids(assignee_ids)
            if set(clean) != {str(a) for a in incident["assignee_ids"] or []}:
                sets.append("assignee_ids = %s::uuid[]")
                params.append(clean)
                new_events.append(_event(conn, incident["id"], user["id"], "assigned", None, {"assignee_ids": clean}))
        if not sets:
            return incident, []
        sets.append("updated_at = now()")
        params.append(incident["id"])
        updated = conn.execute(f"UPDATE incidents SET {', '.join(sets)} WHERE id = %s RETURNING *", params).fetchone()
    return updated, new_events


def comment(incident: dict, user: dict, body: str) -> dict:
    body = (body or "").strip()
    if not body:
        raise IncidentError("Comment is empty.")
    if len(body) > 2000:
        raise IncidentError("Comments are limited to 2000 characters.")
    with transaction() as conn:
        event = _event(conn, incident["id"], user["id"], "comment", body)
        conn.execute("UPDATE incidents SET updated_at = now() WHERE id = %s", (incident["id"],))
    return event


def record_page(incident_id: int, user_id, page_id: str) -> dict:
    with transaction() as conn:
        return _event(conn, incident_id, user_id, "paged", None, {"page_id": page_id})


def acknowledge_from_page(incident_id: int, user: dict) -> tuple:
    incident = get(incident_id)
    if not incident or incident["status"] != "open":
        return incident, []
    return update(incident, user, status="acknowledged")


def open_count() -> int:
    return fetch_one("SELECT count(*) AS n FROM incidents WHERE status <> 'resolved'")["n"]
