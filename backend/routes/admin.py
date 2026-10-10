"""Supervisor console API."""
from typing import Optional

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, Field

from backend.core import config
from backend.core.database import fetch_all, fetch_one
from backend.core.deps import Principal, http_error, require_admin
from backend.core.hub import hub
from backend.core.net import client_ip
from backend.services import audit, channels as channels_svc, digest, sessions, settings_service, system_service
from backend.services import users as users_svc
from backend.services.channels import ChannelError
from backend.services.users import ProfileError

router = APIRouter(prefix="/admin")


class UserAdminUpdate(BaseModel):
    role: Optional[str] = Field(None, max_length=50)
    banned: Optional[bool] = None
    verified: Optional[bool] = None


class ChannelCreate(BaseModel):
    name: str = Field(..., max_length=64)
    kind: str = Field("text", max_length=10)
    topic: Optional[str] = Field(None, max_length=300)


class ChannelUpdate(BaseModel):
    name: Optional[str] = Field(None, max_length=64)
    topic: Optional[str] = Field(None, max_length=300)


def _audit_row(row: dict) -> dict:
    ts = row["timestamp"]
    return {
        "id": row["id"],
        "username": row["username"],
        "actor_id": str(row["actor_id"]) if row.get("actor_id") else None,
        "timestamp": (ts.isoformat() + "Z") if ts and ts.tzinfo is None else (ts.isoformat() if ts else None),
        "ip_address": row["ip_address"],
        "action": row["action"],
        "details": row["details"],
    }


@router.get("/overview")
def overview(admin: Principal = Depends(require_admin)):
    recent = fetch_all("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 15")
    return {
        "today": system_service.today_counts(),
        "live": system_service.live_counts(),
        "series": system_service.daily_series(7),
        "recent_audit": [_audit_row(r) for r in recent],
        "health": {
            "api": "healthy",
            "database_latency_ms": system_service.db_latency_ms(),
            "uptime_seconds": system_service.uptime_seconds(),
            "resources": system_service.resources(),
            "features": {
                "email": config.EMAIL_ENABLED,
                "push": config.PUSH_ENABLED,
                "voice": config.VOICE_ENABLED,
                "sms": bool(config.SMS_ENABLED),
                "google": bool(config.GOOGLE_CLIENT_ID),
                "discord_webhook": bool(config.DISCORD_WEBHOOK_URL),
                "telegram": bool(config.TELEGRAM_BOT_TOKEN and config.TELEGRAM_CHAT_ID),
            },
        },
    }


@router.get("/users")
def list_users(admin: Principal = Depends(require_admin)):
    online = hub.online_user_ids()
    return {"users": [{**users_svc.admin_view(u), "online": str(u["id"]) in online}
                      for u in users_svc.list_all(include_banned=True)]}


@router.patch("/users/{user_id}")
def update_user(user_id: str, body: UserAdminUpdate, request: Request, admin: Principal = Depends(require_admin)):
    target = users_svc.get(user_id)
    if not target:
        raise http_error(404, "User not found.", "not_found")
    ip = client_ip(request)
    if str(target["id"]) == admin.id and (body.banned or (body.role and body.role not in config.ADMIN_ROLES)):
        raise http_error(400, "You can't ban or demote yourself.", "self_action")
    updated = target
    try:
        if body.role is not None and body.role != target["role"]:
            updated = users_svc.set_role(target["id"], body.role)
            audit.log(admin, "Role Change", ip, f"{target['username']}: {target['role']} -> {body.role}")
            hub.call_threadsafe(lambda: hub.update_user(target["id"], role=body.role))
        if body.banned is not None and body.banned != bool(target.get("is_banned")):
            updated = users_svc.set_banned(target["id"], body.banned)
            audit.log(admin, "Ban User" if body.banned else "Unban User", ip, target["username"])
            if body.banned:
                sessions.revoke_all(target["id"], reason="banned")
                hub.call_threadsafe(
                    hub.close_where, lambda c: c.user_id == str(target["id"]), 4004, "Banned",
                    {"t": "INVALID_SESSION", "d": {"code": "banned", "message": "This account was suspended."}},
                )
        if body.verified and not target.get("is_verified"):
            users_svc.mark_verified(target["id"])
            updated = users_svc.get(target["id"])
            audit.log(admin, "User Verified", ip, f"Manually verified {target['username']}")
    except ProfileError as exc:
        raise http_error(400, str(exc), "invalid")
    sessions.invalidate_cache(user_id=target["id"])
    hub.emit_threadsafe("USER_UPDATE", users_svc.public(updated))
    return users_svc.admin_view(updated)


@router.post("/users/{user_id}/logout-all")
def logout_user_everywhere(user_id: str, request: Request, admin: Principal = Depends(require_admin)):
    target = users_svc.get(user_id)
    if not target:
        raise http_error(404, "User not found.", "not_found")
    count = sessions.revoke_all(target["id"], reason="admin_logout")
    audit.log(admin, "Session Termination", client_ip(request), f"Signed out {target['username']} everywhere ({count})")
    return {"revoked": count}


@router.get("/connections")
def connections(admin: Principal = Depends(require_admin)):
    return {"connections": hub.describe_connections()}


@router.post("/connections/{connection_id}/terminate")
def terminate_connection(connection_id: str, request: Request, admin: Principal = Depends(require_admin)):
    conn = hub.connections.get(connection_id)
    if not conn:
        raise http_error(404, "Connection not found.", "not_found")
    hub.call_threadsafe(
        hub.close_where, lambda c: c.id == connection_id, 4005, "Terminated by supervisor",
        {"t": "INVALID_SESSION", "d": {"code": "terminated", "message": "A supervisor disconnected this device."}},
    )
    audit.log(admin, "Session Termination", client_ip(request), f"Disconnected {conn.username} ({conn.client})")
    return {"ok": True}


@router.get("/audit-logs")
def audit_logs(limit: int = Query(100, ge=1, le=500), offset: int = Query(0, ge=0),
               action: Optional[str] = None, q: Optional[str] = Query(None, max_length=100),
               admin: Principal = Depends(require_admin)):
    where, params = [], []
    if action:
        where.append("action = %s")
        params.append(action)
    if q:
        where.append("(username ILIKE %s OR details ILIKE %s OR ip_address ILIKE %s)")
        params += [f"%{q}%"] * 3
    clause = f"WHERE {' AND '.join(where)}" if where else ""
    rows = fetch_all(f"SELECT * FROM audit_logs {clause} ORDER BY id DESC LIMIT %s OFFSET %s", params + [limit, offset])
    total = fetch_one(f"SELECT count(*) AS n FROM audit_logs {clause}", params)["n"]
    actions = [r["action"] for r in fetch_all("SELECT DISTINCT action FROM audit_logs ORDER BY action")]
    return {"logs": [_audit_row(r) for r in rows], "total": total, "actions": actions}


@router.get("/settings")
def get_settings(admin: Principal = Depends(require_admin)):
    return settings_service.get_all(fresh=True)


@router.put("/settings")
@router.post("/settings", include_in_schema=False)
def save_settings(body: dict, request: Request, admin: Principal = Depends(require_admin)):
    try:
        values = settings_service.update(body)
    except (ValueError, TypeError) as exc:
        raise http_error(400, str(exc), "invalid_settings")
    audit.log(admin, "System Configuration", client_ip(request), "Settings updated: " + ", ".join(sorted(body.keys()))[:300])
    hub.emit_threadsafe("SETTINGS_UPDATE", {
        "emergency_alert_cooldown": values["emergency_alert_cooldown"],
        "broadcast_cooldown": values["broadcast_cooldown"],
        "who_can_broadcast": values["who_can_broadcast"],
        "page_ack_timeout_seconds": values["page_ack_timeout_seconds"],
    })
    return values


@router.post("/channels")
def create_channel(body: ChannelCreate, request: Request, admin: Principal = Depends(require_admin)):
    try:
        channel = channels_svc.create(body.name, body.kind, body.topic, admin.id)
    except ChannelError as exc:
        raise http_error(400, str(exc), "invalid_channel")
    data = channels_svc.serialize(channel)
    hub.emit_threadsafe("CHANNEL_CREATE", data)
    audit.log(admin, "Channel Created", client_ip(request), f"{channel['kind']} #{channel['name']}")
    return data


@router.patch("/channels/{channel_id}")
def update_channel(channel_id: str, body: ChannelUpdate, admin: Principal = Depends(require_admin)):
    channel = channels_svc.get(channel_id)
    if not channel:
        raise http_error(404, "Channel not found.", "not_found")
    try:
        channel = channels_svc.update(channel, body.name, body.topic)
    except ChannelError as exc:
        raise http_error(400, str(exc), "invalid_channel")
    data = channels_svc.serialize(channel)
    hub.emit_threadsafe("CHANNEL_UPDATE", data)
    return data


@router.delete("/channels/{channel_id}")
def delete_channel(channel_id: str, request: Request, admin: Principal = Depends(require_admin)):
    channel = channels_svc.get(channel_id)
    if not channel:
        raise http_error(404, "Channel not found.", "not_found")
    try:
        channels_svc.delete(channel)
    except ChannelError as exc:
        raise http_error(400, str(exc), "invalid_channel")
    hub.emit_threadsafe("CHANNEL_DELETE", {"id": str(channel["id"]), "kind": channel["kind"]})
    audit.log(admin, "Channel Deleted", client_ip(request), f"{channel['kind']} #{channel['name']}")
    return {"ok": True}


@router.post("/digest/trigger")
def trigger_digest(request: Request, admin: Principal = Depends(require_admin)):
    target = settings_service.get("daily_digest_email")
    if not config.EMAIL_ENABLED:
        raise http_error(503, "Email isn't configured (RESEND_API_KEY missing).", "email_disabled")
    if not digest.send_digest(target):
        raise http_error(502, "The email provider rejected the digest. Check the server logs.", "email_failed")
    audit.log(admin, "Digest Sent", client_ip(request), f"Manual digest to {target}")
    return {"message": f"Digest sent to {target}."}
