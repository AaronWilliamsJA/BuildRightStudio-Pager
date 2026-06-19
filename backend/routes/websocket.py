import uuid
import json
import asyncio
from datetime import datetime, date, timezone
from fastapi import APIRouter, WebSocket, Query
from backend.core.config import logger
from backend.core.database import pool
from backend.core.security import verify_token
from backend.services.user_service import get_user_role
from rate_limiter import messages_limiter, emergency_alerts_limiter, broadcast_alerts_limiter
from audit_logger import log_audit_event
import backend.core.state as state

router = APIRouter()

@router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    username = None
    client_session_id = "default_session"
    client_device_id = "default_device"
    connection_id = "default_connection"
    ip_address = websocket.client.host if websocket.client else None
    try:
        await websocket.accept()
        
        # Wait for auth token and session meta
        auth_msg = await websocket.receive_text()
        auth_data = json.loads(auth_msg)
        token = auth_data.get("token")
        
        username = verify_token(token)
        if not username:
            await websocket.send_json({"type": "error", "message": "Invalid token"})
            await websocket.close()
            return

        # Backend-generated secure session identities (if not already existing from reconnect)
        client_session_id = auth_data.get("sessionId")
        if not client_session_id or client_session_id == "default_session":
            client_session_id = str(uuid.uuid4())
            
        client_device_id = auth_data.get("deviceId")
        if not client_device_id or client_device_id == "default_device":
            client_device_id = str(uuid.uuid4())
            
        connection_id = str(uuid.uuid4())
            
        # Terminate duplicate WebSockets sharing the same sessionId
        if username in state.active_connections_meta:
            for sess in list(state.active_connections_meta[username]):
                if sess.get("session_id") == client_session_id:
                    logger.info(f"Cleaning up duplicate WebSocket session {client_session_id} for user {username}")
                    try:
                        old_ws = sess["websocket"]
                        await old_ws.send_json({"type": "error", "message": "Session replaced by new connection"})
                        await old_ws.close(code=1008)
                    except Exception:
                        pass
                    if username in state.active_connections:
                        state.active_connections[username].discard(sess["websocket"])
                    state.active_connections_meta[username] = [
                        m for m in state.active_connections_meta[username]
                        if m["websocket"] != sess["websocket"]
                    ]
        
        # Explicit successful authentication frame returning secure session ids
        await websocket.send_json({
            "type": "authenticated", 
            "username": username,
            "sessionId": client_session_id,
            "deviceId": client_device_id,
            "connectionId": connection_id
        })
        
        # Register connection
        if username in state.pending_disconnects:
            logger.info(f"Cancelling pending disconnect task for user {username} (reconnected)")
            state.pending_disconnects[username].cancel()
            del state.pending_disconnects[username]
            is_new_login = False
        else:
            is_new_login = (username not in state.active_connections or len(state.active_connections[username]) == 0)
            
        if username not in state.active_connections:
            state.active_connections[username] = set()
        state.active_connections[username].add(websocket)
        state.active_statuses[username] = "available"
        
        # Broadcast session update for admin real-time metrics
        await state.broadcast({
            "type": "session_update",
            "username": username,
            "action": "connected",
            "session_id": client_session_id,
            "device_id": client_device_id,
            "connection_id": connection_id,
            "timestamp": datetime.now(timezone.utc).isoformat()
        })
        
        user_agent = websocket.headers.get("user-agent", "Unknown")
        connected_at = datetime.now(timezone.utc).isoformat()
        if username not in state.active_connections_meta:
            state.active_connections_meta[username] = []
            
        state.active_connections_meta[username].append({
            "ip": ip_address,
            "user_agent": user_agent,
            "connected_at": connected_at,
            "session_id": client_session_id,
            "device_id": client_device_id,
            "connection_id": connection_id,
            "websocket": websocket
        })
        
        log_audit_event(username, "Login", ip_address, f"WebSocket session {client_session_id} established and authenticated")
        
        # Notify others of user join (only if first connection)
        if is_new_login:
            await state.broadcast({
                "type": "user_join",
                "username": username,
                "role": get_user_role(username),
                "status": "available",
                "timestamp": datetime.now(timezone.utc).isoformat()
            })
        
        # Send active users list
        await websocket.send_json({
            "type": "active_users",
            "users": [
                {
                    "username": u,
                    "role": get_user_role(u),
                    "status": state.active_statuses.get(u, "available")
                }
                for u in state.active_connections.keys()
            ]
        })
        
        # Listen for messages with timeout monitoring
        while True:
            try:
                data = await asyncio.wait_for(websocket.receive_text(), timeout=45.0)
            except asyncio.TimeoutError:
                logger.warning(f"WebSocket connection timed out for user {username} due to missed heartbeat")
                break
            msg = json.loads(data)
            
            msg_type = msg.get("type")
            
            # WebSocket Rate Limiting
            if msg_type in ("channel_msg", "dm"):
                if not messages_limiter.is_allowed(username):
                    log_audit_event(username, "Rate Limit Violation", ip_address, f"Message rate limit exceeded for user: {username}")
                    await websocket.send_json({"type": "error", "message": "Rate limit exceeded for messages. Limit is 30/minute."})
                    continue
                # Increment messages sent today
                today_str = date.today().isoformat()
                if today_str != state.current_date_str:
                    state.messages_sent_today = 0
                    state.current_date_str = today_str
                state.messages_sent_today += 1
                
                # Check for dispatch resolution
                content = msg.get("content", "")
                if "Acknowledged" in content:
                    log_audit_event(username, "Dispatch Resolution", ip_address, f"Alert acknowledged: {content}")

            elif msg_type == "call_alert":
                if not emergency_alerts_limiter.is_allowed(username):
                    log_audit_event(username, "Rate Limit Violation", ip_address, f"Emergency alert rate limit exceeded for user: {username}")
                    await websocket.send_json({"type": "error", "message": "Rate limit exceeded for emergency calls. Limit is 5/minute."})
                    continue
                state.alerts_sent_today += 1
                
                # Log Alert & Dispatch Creation
                targets = msg.get("targets", [])
                log_audit_event(username, "Dispatch Creation", ip_address, f"Emergency call dispatch initiated targeting: {', '.join(targets)}")
                log_audit_event(username, "Alert Creation", ip_address, f"Emergency call alert triggered by {username}")

            elif msg_type == "broadcast":
                if not broadcast_alerts_limiter.is_allowed(username):
                    log_audit_event(username, "Rate Limit Violation", ip_address, f"Broadcast rate limit exceeded for user: {username}")
                    await websocket.send_json({"type": "error", "message": "Rate limit exceeded for broadcasts. Limit is 3/10 minutes."})
                    continue
                state.alerts_sent_today += 1
                
                # Log Alert Creation
                log_audit_event(username, "Alert Creation", ip_address, "Broadcast emergency alert triggered")

            elif msg_type == "ping":
                await websocket.send_json({"type": "pong"})
                continue

            msg["timestamp"] = datetime.now(timezone.utc).isoformat()
            
            if msg["type"] == "channel_msg":
                # Global channel message
                msg["sender"] = username
                msg["role"] = get_user_role(username)
                
                with pool.connection() as conn_db:
                    with conn_db.cursor() as cursor:
                        cursor.execute(
                            "INSERT INTO messages (type, sender, role, content, timestamp) VALUES (%s, %s, %s, %s, %s)",
                            ("channel_msg", msg["sender"], msg["role"], msg.get("content", ""), msg["timestamp"])
                        )
                
                await state.broadcast(msg)
            
            elif msg["type"] == "dm":
                # Direct message to specific user
                msg["sender"] = username
                msg["role"] = get_user_role(username)
                target = msg["target"]
                
                with pool.connection() as conn_db:
                    with conn_db.cursor() as cursor:
                        cursor.execute(
                            "INSERT INTO messages (type, sender, target, role, content, timestamp) VALUES (%s, %s, %s, %s, %s, %s)",
                            ("dm", msg["sender"], target, msg["role"], msg.get("content", ""), msg["timestamp"])
                        )
                
                # Send to target user if online
                if target in state.active_connections:
                    for ws in state.active_connections[target]:
                        await ws.send_json(msg)
                
                # Send confirmation to sender
                await websocket.send_json({
                    "type": "dm_sent",
                    "target": target,
                    "content": msg["content"]
                })
            
            elif msg["type"] == "call_alert":
                # Alert specific user(s)
                msg["sender"] = username
                msg["role"] = get_user_role(username)
                targets = msg.get("targets", [])
                
                for target in targets:
                    if target in state.active_connections:
                        for ws in state.active_connections[target]:
                            await ws.send_json(msg)
                
                # Broadcast to channel that call was initiated
                call_initiated_msg = {
                    "type": "call_initiated",
                    "caller": username,
                    "role": get_user_role(username),
                    "targets": targets,
                    "timestamp": datetime.now(timezone.utc).isoformat()
                }
                for user, users_sockets in list(state.active_connections.items()):
                    if user not in targets:
                        for ws in list(users_sockets):
                            try:
                                await ws.send_json(call_initiated_msg)
                            except Exception:
                                pass
            
            elif msg["type"] == "broadcast":
                # Broadcast alert to everyone
                msg["sender"] = username
                msg["role"] = get_user_role(username)
                await state.broadcast(msg)
 
            elif msg["type"] == "status_update":
                new_status = msg.get("status", "available")
                state.active_statuses[username] = new_status
                await state.broadcast({
                    "type": "status_update",
                    "username": username,
                    "status": new_status,
                    "timestamp": datetime.now(timezone.utc).isoformat()
                })
 
            elif msg["type"] == "typing":
                is_typing = msg.get("typing", False)
                await state.broadcast_exclude(username, {
                    "type": "typing",
                    "username": username,
                    "typing": is_typing
                })
    
    except Exception as e:
        logger.error(f"WebSocket error for user {username}: {e}")
    
    finally:
        if username:
            # Broadcast session update for admin real-time metrics
            await state.broadcast({
                "type": "session_update",
                "username": username,
                "action": "disconnected",
                "session_id": client_session_id,
                "device_id": client_device_id,
                "connection_id": connection_id,
                "timestamp": datetime.now(timezone.utc).isoformat()
            })
            
            if username in state.active_connections:
                state.active_connections[username].discard(websocket)
                
            if username in state.active_connections_meta:
                state.active_connections_meta[username] = [
                    m for m in state.active_connections_meta[username]
                    if m["websocket"] != websocket
                ]
                if not state.active_connections_meta[username]:
                    del state.active_connections_meta[username]
                    
                    # Schedule delayed disconnect check to handle page refresh without offline flicker
                    async def delayed_disconnect(user_to_clean, ip_to_log):
                        try:
                            await asyncio.sleep(4.0) # 4 seconds debounce
                            if user_to_clean not in state.active_connections or len(state.active_connections[user_to_clean]) == 0:
                                if user_to_clean in state.active_connections:
                                    del state.active_connections[user_to_clean]
                                if user_to_clean in state.active_statuses:
                                    del state.active_statuses[user_to_clean]
                                    
                                log_audit_event(user_to_clean, "Logout", ip_to_log, "WebSocket connection closed (User Logout)")
                                await state.broadcast({
                                    "type": "user_left",
                                    "username": user_to_clean,
                                    "timestamp": datetime.now(timezone.utc).isoformat()
                                })
                        except asyncio.CancelledError:
                            pass
                        finally:
                            if user_to_clean in state.pending_disconnects:
                                del state.pending_disconnects[user_to_clean]

                    # Cancel any existing pending disconnect for this user first
                    if username in state.pending_disconnects:
                        state.pending_disconnects[username].cancel()
                    
                    task = asyncio.create_task(delayed_disconnect(username, ip_address))
                    state.pending_disconnects[username] = task
