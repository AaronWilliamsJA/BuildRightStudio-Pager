import time
from datetime import datetime
from typing import Dict, Set, List
from fastapi import WebSocket

START_TIME = time.time()
messages_sent_today = 0
alerts_sent_today = 0
failed_logins = 0
current_date_str = datetime.now().date().isoformat()

active_connections: Dict[str, Set[WebSocket]] = {}  # {username: {websockets}}
active_connections_meta: Dict[str, List[dict]] = {}  # {username: [{"ip": ip, "user_agent": ua, ...}]}
active_statuses: Dict[str, str] = {}  # {username: status}
pending_disconnects: Dict[str, any] = {}  # {username: Task}

async def broadcast(message: dict):
    """Send message to all connected users"""
    for users_sockets in list(active_connections.values()):
        for ws in list(users_sockets):
            try:
                await ws.send_json(message)
            except Exception:
                pass

async def broadcast_exclude(exclude_username: str, message: dict):
    """Send message to all connected users except the excluded user"""
    for user, users_sockets in list(active_connections.items()):
        if user == exclude_username:
            continue
        for ws in list(users_sockets):
            try:
                await ws.send_json(message)
            except Exception:
                pass
