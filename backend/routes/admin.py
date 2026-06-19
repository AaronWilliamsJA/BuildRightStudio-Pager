import time
import os
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Header, Request, Query
from pydantic import BaseModel

from backend.core.config import logger, RESEND_API_KEY
from backend.core.database import pool
from backend.core.security import verify_token
from backend.services.user_service import get_user_role, user_roles_cache
from backend.services.system_service import get_system_resources
from backend.services.email_service import send_daily_digest_email
from audit_logger import log_audit_event
import backend.core.state as state

router = APIRouter()

# Request Models
class RoleChangeRequest(BaseModel):
    username: str
    role: str

class BanRequest(BaseModel):
    username: str
    banned: bool

class TerminateRequest(BaseModel):
    username: str
    session_id: Optional[str] = None
    connection_id: Optional[str] = None

class SystemSettingsRequest(BaseModel):
    daily_digest_enabled: bool
    daily_digest_time: str
    daily_digest_email: str
    emergency_alert_cooldown: int
    broadcast_cooldown: int

def get_current_admin(authorization: Optional[str] = Header(None)) -> str:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Invalid authorization header format")
    token = authorization.split(" ")[1]
    username = verify_token(token)
    if not username:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    
    role = get_user_role(username)
    if role not in ("Supervisor", "Radio Operator", "Command Staff"):
        raise HTTPException(status_code=403, detail="Permission denied: Requires supervisor/admin role")
    
    return username

@router.get("/admin/stats")
async def get_admin_stats(current_user: str = Depends(get_current_admin)):
    active_users = len(state.active_connections)
    active_ws = sum(len(s) for s in state.active_connections.values())
    uptime = time.time() - state.START_TIME
    
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT COUNT(*) as cnt FROM users")
            total_users = cursor.fetchone()["cnt"]
            
            cursor.execute("SELECT COUNT(*) as cnt FROM audit_logs")
            total_audit_logs = cursor.fetchone()["cnt"]
            
    active_sessions_list = []
    for u, sessions in state.active_connections_meta.items():
        for s in sessions:
            active_sessions_list.append({
                "username": u,
                "role": get_user_role(u),
                "ip_address": s["ip"],
                "user_agent": s["user_agent"],
                "connected_at": s["connected_at"],
                "session_id": s.get("session_id"),
                "device_id": s.get("device_id"),
                "connection_id": s.get("connection_id")
            })
            
    resources = get_system_resources()
    
    db_status = "connected"
    try:
        with pool.connection() as conn_db:
            with conn_db.cursor() as cursor:
                cursor.execute("SELECT 1")
    except Exception:
        db_status = "disconnected"
        
    return {
        "active_users": active_users,
        "active_websocket_connections": active_ws,
        "messages_sent_today": state.messages_sent_today,
        "alerts_sent_today": state.alerts_sent_today,
        "failed_logins": state.failed_logins,
        "system_uptime_seconds": round(uptime, 2),
        "total_users": total_users,
        "total_audit_logs": total_audit_logs,
        "active_sessions": active_sessions_list,
        "health": {
            "api_status": "healthy",
            "database_status": db_status,
            "websocket_status": "running",
            "email_status": "ready" if RESEND_API_KEY else "not_configured",
            "cpu_usage_percent": resources["cpu_usage_percent"],
            "memory_usage_percent": resources["memory_usage_percent"],
            "disk_usage_percent": resources["disk_usage_percent"],
            "email_queue": "idle"
        }
    }

@router.get("/admin/users")
async def get_admin_users(current_user: str = Depends(get_current_admin)):
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT username, email, role, created_at, is_banned, is_verified FROM users ORDER BY username ASC")
            users_list = cursor.fetchall()
            
    formatted_users = []
    for u in users_list:
        formatted_users.append({
            "username": u["username"],
            "email": u["email"],
            "role": u["role"],
            "created_at": u["created_at"].replace(tzinfo=timezone.utc).isoformat() if u["created_at"] else None,
            "is_banned": u["is_banned"],
            "is_verified": u["is_verified"]
        })
    return {"users": formatted_users}

@router.post("/admin/users/role")
async def change_user_role(req: RoleChangeRequest, request: Request, current_user: str = Depends(get_current_admin)):
    ip_address = request.client.host if request.client else None
    target_username = req.username
    new_role = req.role
    
    if new_role not in ("Field Responder", "Supervisor", "Radio Operator", "Command Staff"):
        raise HTTPException(status_code=400, detail="Invalid role specified")
        
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("UPDATE users SET role = %s WHERE username = %s", (new_role, target_username))
            
    if target_username in user_roles_cache:
        user_roles_cache[target_username] = new_role
        
    log_audit_event(current_user, "Role Change", ip_address, f"Changed role of user {target_username} to {new_role}")
    
    await state.broadcast({
        "type": "role_change",
        "username": target_username,
        "role": new_role,
        "timestamp": datetime.now(timezone.utc).isoformat()
    })
    
    return {"message": f"Successfully updated role for {target_username} to {new_role}"}

@router.post("/admin/users/ban")
async def set_user_ban(req: BanRequest, request: Request, current_user: str = Depends(get_current_admin)):
    ip_address = request.client.host if request.client else None
    target_username = req.username
    is_ban = req.banned
    
    if target_username == current_user:
        raise HTTPException(status_code=400, detail="You cannot ban yourself")
        
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("UPDATE users SET is_banned = %s WHERE username = %s", (is_ban, target_username))
            
    action = "Ban User" if is_ban else "Unban User"
    log_audit_event(current_user, action, ip_address, f"{action} action performed on: {target_username}")
    
    if is_ban and target_username in state.active_connections:
        sockets = list(state.active_connections[target_username])
        for ws in sockets:
            try:
                await ws.send_json({"type": "error", "message": "Your account has been banned by an administrator"})
                await ws.close(code=1008, reason="User is banned")
            except Exception:
                pass
                
    return {"message": f"Successfully updated ban status for {target_username} to {is_ban}"}

@router.post("/admin/users/terminate")
async def terminate_user_session(req: TerminateRequest, request: Request, current_user: str = Depends(get_current_admin)):
    ip_address = request.client.host if request.client else None
    target_username = req.username
    target_session = req.session_id
    target_connection = req.connection_id
    
    details = f"Forced websocket connection termination for user: {target_username}"
    if target_session:
        details += f", session: {target_session}"
    if target_connection:
        details += f", connection: {target_connection}"
        
    log_audit_event(current_user, "Session Termination", ip_address, details)
    
    terminated_count = 0
    if target_username in state.active_connections:
        target_websockets = []
        if target_session or target_connection:
            if target_username in state.active_connections_meta:
                for sess in state.active_connections_meta[target_username]:
                    match_session = not target_session or sess.get("session_id") == target_session
                    match_conn = not target_connection or sess.get("connection_id") == target_connection
                    if match_session and match_conn:
                        target_websockets.append(sess["websocket"])
        else:
            target_websockets = list(state.active_connections[target_username])
            
        for ws in target_websockets:
            try:
                await ws.send_json({"type": "error", "message": "Your active session has been terminated by an administrator"})
                await ws.close(code=1008, reason="Session terminated by administrator")
                terminated_count += 1
            except Exception:
                pass
                
    return {"message": f"Successfully terminated {terminated_count} session(s) for user {target_username}"}

@router.get("/admin/audit-logs")
async def get_admin_audit_logs(limit: int = Query(100, ge=1, le=500), offset: int = Query(0, ge=0), current_user: str = Depends(get_current_admin)):
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(
                "SELECT username, timestamp, ip_address, action, details FROM audit_logs "
                "ORDER BY id DESC LIMIT %s OFFSET %s",
                (limit, offset)
            )
            logs = cursor.fetchall()
            
    formatted_logs = []
    for lg in logs:
        formatted_logs.append({
            "username": lg["username"],
            "timestamp": lg["timestamp"].replace(tzinfo=timezone.utc).isoformat() if lg["timestamp"] else None,
            "ip_address": lg["ip_address"],
            "action": lg["action"],
            "details": lg["details"]
        })
    return {"logs": formatted_logs}

@router.get("/admin/settings")
async def get_admin_settings(current_user: str = Depends(get_current_admin)):
    settings = {}
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT key, value FROM system_settings")
            rows = cursor.fetchall()
            for r in rows:
                settings[r["key"]] = r["value"]
    return settings

@router.post("/admin/settings")
async def save_admin_settings(req: SystemSettingsRequest, request: Request, current_user: str = Depends(get_current_admin)):
    ip_address = request.client.host if request.client else None
    
    settings_dict = {
        "daily_digest_enabled": "true" if req.daily_digest_enabled else "false",
        "daily_digest_time": req.daily_digest_time,
        "daily_digest_email": req.daily_digest_email,
        "emergency_alert_cooldown": str(req.emergency_alert_cooldown),
        "broadcast_cooldown": str(req.broadcast_cooldown)
    }
    
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            for k, val in settings_dict.items():
                cursor.execute(
                    "INSERT INTO system_settings (key, value) VALUES (%s, %s) "
                    "ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
                    (k, val)
                )
                
    log_audit_event(current_user, "System Configuration", ip_address, "System settings updated by supervisor")
    return {"message": "System settings saved successfully"}

@router.post("/admin/digest/trigger")
async def trigger_daily_digest(current_user: str = Depends(get_current_admin)):
    digest_email = "admin@buildrightstudios.com"
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT value FROM system_settings WHERE key = 'daily_digest_email'")
            row = cursor.fetchone()
            if row:
                digest_email = row["value"]
                
    success = await send_daily_digest_email(digest_email)
    if success:
        return {"message": f"Daily digest sent successfully to {digest_email}"}
    else:
        raise HTTPException(status_code=500, detail="Failed to send digest email. Check server logs.")
