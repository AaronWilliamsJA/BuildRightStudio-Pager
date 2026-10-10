"""Text and voice channels."""
import re
import uuid
from typing import Optional

from backend.core.database import execute, fetch_all, fetch_one

KINDS = ("text", "voice")


class ChannelError(Exception):
    pass


def serialize(row: dict) -> dict:
    return {
        "id": str(row["id"]),
        "name": row["name"],
        "kind": row["kind"],
        "topic": row.get("topic"),
        "position": row["position"],
        "is_default": row["is_default"],
    }


def list_all() -> list:
    return fetch_all("SELECT * FROM channels ORDER BY kind DESC, position, created_at")


def get(channel_id) -> Optional[dict]:
    try:
        uuid.UUID(str(channel_id))
    except (ValueError, TypeError):
        return None
    return fetch_one("SELECT * FROM channels WHERE id = %s", (str(channel_id),))


def default_text() -> Optional[dict]:
    return fetch_one("SELECT * FROM channels WHERE kind = 'text' ORDER BY is_default DESC, position LIMIT 1")


def _clean_name(name: str, kind: str) -> str:
    name = (name or "").strip()
    if kind == "text":
        name = re.sub(r"\s+", "-", name.lower())
        name = re.sub(r"[^a-z0-9_\-]", "", name)
    if not 1 <= len(name) <= 32:
        raise ChannelError("Channel names are 1-32 characters.")
    return name


def create(name: str, kind: str, topic: Optional[str], created_by) -> dict:
    if kind not in KINDS:
        raise ChannelError("Channel type must be text or voice.")
    name = _clean_name(name, kind)
    position = fetch_one("SELECT COALESCE(max(position), -1) + 1 AS p FROM channels WHERE kind = %s", (kind,))["p"]
    return fetch_one(
        "INSERT INTO channels (name, kind, topic, position, created_by) VALUES (%s, %s, %s, %s, %s) RETURNING *",
        (name, kind, (topic or "").strip()[:200] or None, position, str(created_by)),
    )


def update(channel: dict, name: Optional[str], topic: Optional[str]) -> dict:
    new_name = _clean_name(name, channel["kind"]) if name is not None else channel["name"]
    new_topic = channel.get("topic") if topic is None else ((topic or "").strip()[:200] or None)
    return fetch_one("UPDATE channels SET name = %s, topic = %s WHERE id = %s RETURNING *",
                     (new_name, new_topic, channel["id"]))


def delete(channel: dict):
    if channel["is_default"]:
        raise ChannelError("The default channel can't be deleted.")
    if channel["kind"] == "voice" and fetch_one("SELECT count(*) AS n FROM channels WHERE kind = 'voice'")["n"] <= 1:
        raise ChannelError("Keep at least one voice channel.")
    execute("DELETE FROM channels WHERE id = %s", (channel["id"],))
