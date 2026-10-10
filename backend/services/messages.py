"""Channel messages, direct messages and read state."""
from typing import Optional

from backend.core.database import execute, fetch_all, fetch_one

MAX_LENGTH = 2000
PAGE_SIZE = 50

_SELECT = (
    "SELECT m.id, m.type, m.channel_id, m.sender_id, m.recipient_id, m.content, m.created_at, m.edited_at, "
    "COALESCE(u.username, m.sender) AS sender_name FROM messages m LEFT JOIN users u ON u.id = m.sender_id "
)


class MessageError(Exception):
    pass


def clean_content(content: Optional[str]) -> str:
    text = (content or "").replace("\r\n", "\n").strip()
    if not text:
        raise MessageError("Message is empty.")
    if len(text) > MAX_LENGTH:
        raise MessageError(f"Messages are limited to {MAX_LENGTH} characters.")
    return text


def serialize(row: dict, nonce: Optional[str] = None) -> dict:
    data = {
        "id": row["id"],
        "kind": "dm" if row["type"] == "dm" else "channel",
        "channel_id": str(row["channel_id"]) if row.get("channel_id") else None,
        "sender_id": str(row["sender_id"]) if row.get("sender_id") else None,
        "recipient_id": str(row["recipient_id"]) if row.get("recipient_id") else None,
        "sender_name": row.get("sender_name"),
        "content": row["content"] or "",
        "created_at": row["created_at"].isoformat() if row.get("created_at") else None,
        "edited_at": row["edited_at"].isoformat() if row.get("edited_at") else None,
    }
    if nonce:
        data["nonce"] = nonce
    return data


def _page(where: str, params: list, before: Optional[int], after: Optional[int], limit: int) -> list:
    limit = max(1, min(int(limit or PAGE_SIZE), 100))
    if after is not None:
        rows = fetch_all(f"{_SELECT} WHERE {where} AND m.id > %s ORDER BY m.id ASC LIMIT %s", params + [after, limit])
        return [serialize(r) for r in rows]
    if before is not None:
        where += " AND m.id < %s"
        params = params + [before]
    rows = fetch_all(f"{_SELECT} WHERE {where} ORDER BY m.id DESC LIMIT %s", params + [limit])
    return [serialize(r) for r in reversed(rows)]


def channel_history(channel_id, before=None, after=None, limit=PAGE_SIZE) -> list:
    return _page("m.type = 'channel_msg' AND m.channel_id = %s", [str(channel_id)], before, after, limit)


def dm_history(user_id, peer_id, before=None, after=None, limit=PAGE_SIZE) -> list:
    return _page(
        "m.type = 'dm' AND LEAST(m.sender_id, m.recipient_id) = LEAST(%s::uuid, %s::uuid) "
        "AND GREATEST(m.sender_id, m.recipient_id) = GREATEST(%s::uuid, %s::uuid)",
        [str(user_id), str(peer_id), str(user_id), str(peer_id)], before, after, limit,
    )


def create_channel_message(channel_id, sender: dict, content: str) -> dict:
    row = fetch_one(
        "INSERT INTO messages (type, channel_id, sender_id, sender, role, content, timestamp, created_at) "
        "VALUES ('channel_msg', %s, %s, %s, %s, %s, now()::text, now()) "
        "RETURNING id, type, channel_id, sender_id, recipient_id, content, created_at, edited_at",
        (str(channel_id), str(sender["id"]), sender["username"], sender.get("role"), content),
    )
    row["sender_name"] = sender["username"]
    return row


def create_dm(sender: dict, recipient: dict, content: str) -> dict:
    row = fetch_one(
        "INSERT INTO messages (type, sender_id, recipient_id, sender, target, role, content, timestamp, created_at) "
        "VALUES ('dm', %s, %s, %s, %s, %s, %s, now()::text, now()) "
        "RETURNING id, type, channel_id, sender_id, recipient_id, content, created_at, edited_at",
        (str(sender["id"]), str(recipient["id"]), sender["username"], recipient["username"], sender.get("role"),
         content),
    )
    row["sender_name"] = sender["username"]
    # Sending a DM means you've read the conversation up to here.
    mark_read(sender["id"], recipient["id"], row["id"])
    return row


def get(message_id) -> Optional[dict]:
    try:
        message_id = int(message_id)
    except (TypeError, ValueError):
        return None
    return fetch_one(f"{_SELECT} WHERE m.id = %s", (message_id,))


def edit(message_id: int, content: str) -> dict:
    execute("UPDATE messages SET content = %s, edited_at = now() WHERE id = %s", (content, message_id))
    return get(message_id)


def delete(message_id: int):
    execute("DELETE FROM messages WHERE id = %s", (message_id,))


def mark_read(user_id, peer_id, message_id: int):
    execute(
        "INSERT INTO dm_reads (user_id, peer_id, last_read_id) VALUES (%s, %s, %s) "
        "ON CONFLICT (user_id, peer_id) DO UPDATE SET last_read_id = GREATEST(dm_reads.last_read_id, EXCLUDED.last_read_id)",
        (str(user_id), str(peer_id), int(message_id)),
    )


def conversations(user_id) -> list:
    """DM conversations for a user: peer, last message and unread count."""
    rows = fetch_all(
        """
        WITH mine AS (
            SELECT CASE WHEN sender_id = %(me)s THEN recipient_id ELSE sender_id END AS peer_id, max(id) AS last_id
            FROM messages
            WHERE type = 'dm' AND (sender_id = %(me)s OR recipient_id = %(me)s)
              AND sender_id IS NOT NULL AND recipient_id IS NOT NULL
            GROUP BY 1
        )
        SELECT mine.peer_id, m.id, m.content, m.created_at, m.sender_id,
               (SELECT count(*) FROM messages x
                 WHERE x.type = 'dm' AND x.recipient_id = %(me)s AND x.sender_id = mine.peer_id
                   AND x.id > COALESCE(r.last_read_id, 0)) AS unread,
               COALESCE(r.last_read_id, 0) AS last_read_id
        FROM mine
        JOIN messages m ON m.id = mine.last_id
        LEFT JOIN dm_reads r ON r.user_id = %(me)s AND r.peer_id = mine.peer_id
        ORDER BY m.id DESC
        """,
        {"me": str(user_id)},
    )
    return [{
        "peer_id": str(r["peer_id"]),
        "last_message": {
            "id": r["id"],
            "content": (r["content"] or "")[:140],
            "created_at": r["created_at"].isoformat() if r["created_at"] else None,
            "sender_id": str(r["sender_id"]) if r["sender_id"] else None,
        },
        "unread": int(r["unread"]),
        "last_read_id": int(r["last_read_id"]),
    } for r in rows]


def count_today() -> int:
    return fetch_one("SELECT count(*) AS n FROM messages WHERE created_at >= date_trunc('day', now())")["n"]
