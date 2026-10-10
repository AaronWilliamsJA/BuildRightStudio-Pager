"""WebSocket gateway (Discord-style): auth handshake, READY payload, live events.

Client -> server frames are {"op": "...", ...}. Server -> client frames are
{"t": "EVENT_NAME", "d": {...}}.
"""
import asyncio
import json
from datetime import datetime, timezone

from fastapi import APIRouter, WebSocket

from backend.core import config
from backend.core.config import logger
from backend.core.database import run
from backend.core.hub import Connection, hub
from backend.core.net import client_ip, user_agent
from backend.core.ratelimit import (
    MESSAGE_BURST_LIMITER, MESSAGE_LIMITER, STATUS_LIMITER, TYPING_LIMITER, VOICE_STATE_LIMITER,
)
from backend.services import channels as channels_svc
from backend.services import incidents as incidents_svc
from backend.services import messages as messages_svc
from backend.services import notify, pages as pages_svc, settings_service
from backend.services import users as users_svc
from backend.services.messages import MessageError
from backend.services.sessions import AuthError, authenticate

router = APIRouter()

AUTH_TIMEOUT = 10
IDLE_TIMEOUT = 75
MAX_FRAME = 16_384
OFFLINE_DEBOUNCE = 5


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _invalid_session_close_code(code: str) -> int:
    return {"token_expired": 4001, "missing_token": 4001, "invalid_token": 4001, "banned": 4004}.get(code, 4003)


async def _reject(ws: WebSocket, code: str, message: str):
    try:
        await ws.send_json({"t": "INVALID_SESSION", "d": {"code": code, "message": message}})
        await ws.close(code=_invalid_session_close_code(code), reason=code)
    except Exception:
        pass


def _ready_payload(user: dict, session_id: str, online: set, voice_states: list) -> dict:
    settings = settings_service.get_all()
    return {
        "user": users_svc.private(user),
        "session_id": session_id,
        "users": [{**users_svc.public(u), "online": str(u["id"]) in online} for u in users_svc.list_all()],
        "channels": [channels_svc.serialize(c) for c in channels_svc.list_all()],
        "voice_states": voice_states,
        "dm_conversations": messages_svc.conversations(user["id"]),
        "pages": pages_svc.list_recent(limit=30, open_only=True),
        "incidents": incidents_svc.list_incidents("active", 100),
        "features": {
            "voice": config.VOICE_ENABLED,
            "push": config.PUSH_ENABLED,
            "push_public_key": config.VAPID_PUBLIC_KEY if config.PUSH_ENABLED else None,
            "sms": bool(config.SMS_ENABLED),
            "email": config.EMAIL_ENABLED,
        },
        "settings": {
            "emergency_alert_cooldown": settings["emergency_alert_cooldown"],
            "broadcast_cooldown": settings["broadcast_cooldown"],
            "who_can_broadcast": settings["who_can_broadcast"],
            "page_ack_timeout_seconds": settings["page_ack_timeout_seconds"],
        },
        "server_time": _now(),
    }


@router.websocket("/ws")
async def gateway(ws: WebSocket):
    await ws.accept()
    try:
        message = await asyncio.wait_for(ws.receive(), AUTH_TIMEOUT)
        if message["type"] == "websocket.disconnect":
            return
        frame = json.loads(message.get("text") or "{}")
    except (asyncio.TimeoutError, ValueError):
        await _reject(ws, "auth_timeout", "Authenticate within 10 seconds.")
        return

    try:
        user, session_id = await run(authenticate, frame.get("token") or "")
    except AuthError as exc:
        await _reject(ws, exc.code, exc.message)
        return

    client = str(frame.get("client") or "web")[:16]
    device_id = str(frame.get("device_id") or frame.get("deviceId") or "")[:64] or None
    conn = Connection(ws, user, session_id, client_ip(ws), user_agent(ws), device_id, client)
    came_online = hub.add(conn)
    try:
        ready = await run(_ready_payload, user, session_id, hub.online_user_ids(), hub.voice_state_list())
        conn.send({"t": "READY", "d": ready})
        if came_online:
            hub.emit("PRESENCE_UPDATE", {"user_id": conn.user_id, "online": True,
                                         "status": user.get("status") or "available"})
        hub.emit("SESSION_UPDATE", {"action": "connected", **conn.describe()}, admins_only=True)

        while True:
            message = await asyncio.wait_for(ws.receive(), IDLE_TIMEOUT)
            if message["type"] == "websocket.disconnect":
                break
            raw = message.get("text")
            if raw is None:
                continue
            if len(raw) > MAX_FRAME:
                conn.send({"t": "ERROR", "d": {"code": "frame_too_large", "message": "Message too large."}})
                continue
            try:
                frame = json.loads(raw)
            except ValueError:
                continue
            if isinstance(frame, dict):
                await _handle(conn, frame)
    except asyncio.TimeoutError:
        logger.info("Gateway idle timeout for %s", conn.username)
    except Exception as exc:
        if "disconnect" not in type(exc).__name__.lower():
            logger.exception("Gateway error for %s: %s", conn.username, exc)
    finally:
        await _cleanup(conn)


async def _cleanup(conn: Connection):
    await conn.close()
    last = hub.remove(conn)
    hub.emit("SESSION_UPDATE", {"action": "disconnected", **conn.describe()}, admins_only=True)
    voice = hub.voice_states.get(conn.user_id)
    if voice and voice.get("connection_id") == conn.id:
        hub.set_voice_state(conn.user_id, None)
        hub.emit("VOICE_STATE_UPDATE", {"user_id": conn.user_id, "channel_id": None})
    if last:
        user_id = conn.user_id

        async def go_offline():
            try:
                await asyncio.sleep(OFFLINE_DEBOUNCE)
                if hub.is_online(user_id):
                    return
                await run(users_svc.touch_last_seen, user_id)
                hub.emit("PRESENCE_UPDATE", {"user_id": user_id, "online": False, "last_seen_at": _now()})
            except asyncio.CancelledError:
                pass
            finally:
                if hub.pending_offline.get(user_id) is asyncio.current_task():
                    hub.pending_offline.pop(user_id, None)

        hub.pending_offline[user_id] = asyncio.create_task(go_offline())


def _error(conn: Connection, code: str, message: str, nonce=None):
    conn.send({"t": "ERROR", "d": {"code": code, "message": message, "nonce": nonce}})


def _sender(conn: Connection) -> dict:
    return {"id": conn.user_id, "username": conn.username, "role": conn.role}


async def _handle(conn: Connection, frame: dict):
    op = frame.get("op") or frame.get("type")
    nonce = str(frame.get("nonce"))[:64] if frame.get("nonce") is not None else None

    if op == "ping":
        conn.send({"t": "PONG", "d": {"ts": frame.get("ts")}})

    elif op == "reauth":
        try:
            user, session_id = await run(authenticate, frame.get("token") or "")
        except AuthError as exc:
            conn.send({"t": "INVALID_SESSION", "d": {"code": exc.code, "message": exc.message}})
            return
        if str(user["id"]) != conn.user_id:
            _error(conn, "forbidden", "Token belongs to a different user.")
            return
        conn.session_id = session_id
        conn.role = user.get("role") or conn.role

    elif op == "send_message":
        if MESSAGE_LIMITER.hit(conn.user_id) or MESSAGE_BURST_LIMITER.hit(conn.user_id):
            _error(conn, "rate_limited", "You're sending messages too fast.", nonce)
            return
        try:
            content = messages_svc.clean_content(frame.get("content"))
        except MessageError as exc:
            _error(conn, "invalid_message", str(exc), nonce)
            return
        channel = await run(channels_svc.get, frame.get("channel_id"))
        if not channel or channel["kind"] != "text":
            _error(conn, "unknown_channel", "That channel doesn't exist.", nonce)
            return
        row = await run(messages_svc.create_channel_message, channel["id"], _sender(conn), content)
        hub.emit("MESSAGE_CREATE", messages_svc.serialize(row, nonce))

    elif op == "send_dm":
        if MESSAGE_LIMITER.hit(conn.user_id) or MESSAGE_BURST_LIMITER.hit(conn.user_id):
            _error(conn, "rate_limited", "You're sending messages too fast.", nonce)
            return
        try:
            content = messages_svc.clean_content(frame.get("content"))
        except MessageError as exc:
            _error(conn, "invalid_message", str(exc), nonce)
            return
        recipient = await run(users_svc.get, frame.get("to"))
        if not recipient or recipient.get("is_banned") or str(recipient["id"]) == conn.user_id:
            _error(conn, "unknown_user", "You can't message that user.", nonce)
            return
        row = await run(messages_svc.create_dm, _sender(conn), recipient, content)
        hub.emit("MESSAGE_CREATE", messages_svc.serialize(row, nonce), user_ids=[conn.user_id, str(recipient["id"])])
        if not hub.is_online(recipient["id"]):
            hub.spawn(run(notify.deliver_dm, str(recipient["id"]), conn.username, content, conn.user_id))

    elif op == "typing":
        if TYPING_LIMITER.hit(conn.user_id):
            return
        typing = bool(frame.get("typing"))
        if frame.get("to"):
            hub.emit("TYPING", {"user_id": conn.user_id, "dm": True, "typing": typing}, user_ids=[str(frame["to"])])
        elif frame.get("channel_id"):
            others = hub.online_user_ids() - {conn.user_id}
            hub.emit("TYPING", {"user_id": conn.user_id, "channel_id": str(frame["channel_id"]), "typing": typing},
                     user_ids=others)

    elif op == "set_status":
        if STATUS_LIMITER.hit(conn.user_id):
            return
        status = frame.get("status")
        if status not in users_svc.STATUSES:
            _error(conn, "invalid_status", "Unknown status.")
            return
        await run(users_svc.set_status, conn.user_id, status)
        hub.emit("PRESENCE_UPDATE", {"user_id": conn.user_id, "online": True, "status": status})

    elif op == "voice_state":
        if VOICE_STATE_LIMITER.hit(conn.user_id):
            return
        channel_id = frame.get("channel_id")
        current = hub.voice_states.get(conn.user_id)
        if not channel_id:
            if current:
                hub.set_voice_state(conn.user_id, None)
                hub.emit("VOICE_STATE_UPDATE", {"user_id": conn.user_id, "channel_id": None})
            return
        channel = await run(channels_svc.get, channel_id)
        if not channel or channel["kind"] != "voice":
            _error(conn, "unknown_channel", "That voice channel doesn't exist.")
            return
        same_channel = current and current.get("channel_id") == str(channel["id"])
        state = {
            "channel_id": str(channel["id"]),
            "muted": bool(frame.get("muted")),
            "deafened": bool(frame.get("deafened")),
            "connection_id": conn.id,
            "joined_at": current["joined_at"] if same_channel else _now(),
        }
        hub.set_voice_state(conn.user_id, state)
        hub.emit("VOICE_STATE_UPDATE", {"user_id": conn.user_id, **{k: v for k, v in state.items()
                                                                     if k != "connection_id"}})

    elif op == "mark_read":
        try:
            message_id = int(frame.get("message_id"))
        except (TypeError, ValueError):
            return
        peer = frame.get("peer_id")
        if not await run(users_svc.get, peer):
            return
        await run(messages_svc.mark_read, conn.user_id, peer, message_id)
        hub.emit("DM_READ", {"peer_id": str(peer), "last_read_id": message_id}, user_ids=[conn.user_id])
