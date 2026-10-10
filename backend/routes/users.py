"""Profiles, directory, chat history and DM history."""
from typing import Optional

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, Field

from backend.core.deps import Principal, current_user, http_error
from backend.core.hub import hub
from backend.core.net import client_ip
from backend.services import audit, channels as channels_svc, messages as messages_svc, sessions
from backend.services import users as users_svc
from backend.services.messages import MessageError
from backend.services.users import ProfileError

router = APIRouter()


class ProfileUpdate(BaseModel):
    username: Optional[str] = Field(None, max_length=64)
    display_name: Optional[str] = Field(None, max_length=64)
    phone: Optional[str] = Field(None, max_length=20)
    sms_alerts: Optional[bool] = None


class MessageEdit(BaseModel):
    content: str = Field(..., max_length=4000)


@router.get("/users/me")
def me(user: Principal = Depends(current_user)):
    return users_svc.private(user)


@router.patch("/users/me")
def update_me(body: ProfileUpdate, request: Request, user: Principal = Depends(current_user)):
    old_name = user["username"]
    try:
        updated = users_svc.update_profile(user, username=body.username, display_name=body.display_name,
                                           phone=body.phone, sms_alerts=body.sms_alerts)
    except ProfileError as exc:
        raise http_error(400, str(exc), "invalid_profile")
    sessions.invalidate_cache(user_id=user.id)
    if updated["username"] != old_name:
        audit.log(updated, "Username Change", client_ip(request), f"{old_name} -> {updated['username']}")
        hub.call_threadsafe(lambda: hub.update_user(user.id, username=updated["username"]))
    hub.emit_threadsafe("USER_UPDATE", users_svc.public(updated))
    return users_svc.private(updated)


@router.get("/users")
def directory(user: Principal = Depends(current_user)):
    online = hub.online_user_ids()
    return {"users": [{**users_svc.public(u), "online": str(u["id"]) in online} for u in users_svc.list_all()]}


@router.get("/channels")
def list_channels(user: Principal = Depends(current_user)):
    return {"channels": [channels_svc.serialize(c) for c in channels_svc.list_all()]}


@router.get("/channels/{channel_id}/messages")
def channel_messages(channel_id: str, before: Optional[int] = None, after: Optional[int] = None,
                     limit: int = Query(50, ge=1, le=100), user: Principal = Depends(current_user)):
    channel = channels_svc.get(channel_id)
    if not channel or channel["kind"] != "text":
        raise http_error(404, "Channel not found.", "not_found")
    return {"messages": messages_svc.channel_history(channel["id"], before, after, limit)}


@router.get("/messages")
def legacy_messages(limit: int = Query(50, ge=1, le=100), user: Principal = Depends(current_user)):
    """v1 compatibility: recent messages in the default channel."""
    channel = channels_svc.default_text()
    return {"messages": messages_svc.channel_history(channel["id"], None, None, limit) if channel else []}


@router.get("/dms")
def dm_conversations(user: Principal = Depends(current_user)):
    return {"conversations": messages_svc.conversations(user.id)}


@router.get("/dms/{peer_id}/messages")
def dm_messages(peer_id: str, before: Optional[int] = None, after: Optional[int] = None,
                limit: int = Query(50, ge=1, le=100), user: Principal = Depends(current_user)):
    peer = users_svc.get(peer_id)
    if not peer:
        raise http_error(404, "User not found.", "not_found")
    return {"messages": messages_svc.dm_history(user.id, peer["id"], before, after, limit)}


def _editable_message(message_id: int, user: Principal, allow_admin: bool) -> dict:
    row = messages_svc.get(message_id)
    if not row:
        raise http_error(404, "Message not found.", "not_found")
    is_owner = row.get("sender_id") and str(row["sender_id"]) == user.id
    if not is_owner and not (allow_admin and users_svc.is_admin(user) and row["type"] != "dm"):
        raise http_error(403, "You can only change your own messages.", "forbidden")
    return row


def _audience(row: dict) -> Optional[list]:
    if row["type"] == "dm":
        return [str(row["sender_id"]), str(row["recipient_id"])]
    return None


@router.patch("/messages/{message_id}")
def edit_message(message_id: int, body: MessageEdit, user: Principal = Depends(current_user)):
    row = _editable_message(message_id, user, allow_admin=False)
    try:
        content = messages_svc.clean_content(body.content)
    except MessageError as exc:
        raise http_error(400, str(exc), "invalid_message")
    updated = messages_svc.edit(row["id"], content)
    data = messages_svc.serialize(updated)
    hub.emit_threadsafe("MESSAGE_UPDATE", data, user_ids=_audience(row))
    return data


@router.delete("/messages/{message_id}")
def delete_message(message_id: int, request: Request, user: Principal = Depends(current_user)):
    row = _editable_message(message_id, user, allow_admin=True)
    messages_svc.delete(row["id"])
    if str(row.get("sender_id")) != user.id:
        audit.log(user, "Message Deleted", client_ip(request), f"Removed message {row['id']} by {row['sender_name']}")
    hub.emit_threadsafe("MESSAGE_DELETE", {
        "id": row["id"],
        "channel_id": str(row["channel_id"]) if row.get("channel_id") else None,
        "kind": "dm" if row["type"] == "dm" else "channel",
    }, user_ids=_audience(row))
    return {"ok": True}
