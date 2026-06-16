from fastapi import FastAPI, WebSocket, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from datetime import datetime, timedelta
import json
import jwt
import asyncio
from typing import Dict, Set
import uvicorn
import os

app = FastAPI()

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Secrets
SECRET_KEY = os.getenv("SECRET_KEY", "your-secret-key-change-in-prod")
ALGORITHM = "HS256"

# In-memory storage (replace with database in production)
users_db = {
    "admin": {"password": "admin123", "email": "admin@pager.local", "role": "Supervisor"},
    "user1": {"password": "pass123", "email": "user1@pager.local", "role": "Field Responder"},
}

messages_history = []
active_connections: Dict[str, Set[WebSocket]] = {}  # {username: {websockets}}
active_statuses: Dict[str, str] = {}  # {username: status}

# ==================== Models ====================
class User(BaseModel):
    username: str
    password: str
    email: str = None
    role: str = "Field Responder"

class Token(BaseModel):
    access_token: str
    token_type: str
    username: str
    role: str = "Field Responder"

class Message(BaseModel):
    type: str  # "channel_msg", "dm", "call_alert", "broadcast"
    sender: str
    content: str
    target: str = None  # username for DM, None for channel
    timestamp: str = None

# ==================== Auth ====================
def create_token(username: str):
    payload = {
        "sub": username,
        "exp": datetime.utcnow() + timedelta(days=7)
    }
    token = jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)
    return token

def verify_token(token: str):
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username = payload.get("sub")
        return username
    except:
        return None

# ==================== HTTP Routes ====================
@app.post("/register", response_model=Token)
async def register(user: User):
    if user.username in users_db:
        raise HTTPException(status_code=400, detail="User already exists")
    
    users_db[user.username] = {
        "password": user.password,
        "email": f"{user.username}@pager.local",
        "role": user.role
    }
    token = create_token(user.username)
    return {
        "access_token": token,
        "token_type": "bearer",
        "username": user.username,
        "role": user.role
    }

@app.post("/login", response_model=Token)
async def login(user: User):
    # Strip role validation from login as only password/username matter
    if user.username not in users_db or users_db[user.username]["password"] != user.password:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    token = create_token(user.username)
    return {
        "access_token": token,
        "token_type": "bearer",
        "username": user.username,
        "role": users_db[user.username].get("role", "Field Responder")
    }

@app.get("/users")
async def get_users():
    """Get list of all registered users"""
    return {"users": list(users_db.keys())}

@app.get("/messages")
async def get_messages(limit: int = 50):
    """Get recent channel messages"""
    return {"messages": messages_history[-limit:]}

# ==================== WebSocket ====================
@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    username = None
    try:
        await websocket.accept()
        
        # Wait for auth token
        auth_msg = await websocket.receive_text()
        auth_data = json.loads(auth_msg)
        token = auth_data.get("token")
        
        username = verify_token(token)
        if not username:
            await websocket.send_json({"type": "error", "message": "Invalid token"})
            await websocket.close()
            return
        
        # Register connection
        if username not in active_connections:
            active_connections[username] = set()
        active_connections[username].add(websocket)
        active_statuses[username] = "available"
        
        # Notify others of user join
        await broadcast({
            "type": "user_join",
            "username": username,
            "role": users_db[username].get("role", "Field Responder") if username in users_db else "Field Responder",
            "status": "available",
            "timestamp": datetime.now().isoformat()
        })
        
        # Send active users list
        await websocket.send_json({
            "type": "active_users",
            "users": [
                {
                    "username": u,
                    "role": users_db[u].get("role", "Field Responder") if u in users_db else "Field Responder",
                    "status": active_statuses.get(u, "available")
                }
                for u in active_connections.keys()
            ]
        })
        
        # Listen for messages
        while True:
            data = await websocket.receive_text()
            msg = json.loads(data)
            msg["timestamp"] = datetime.now().isoformat()
            
            if msg["type"] == "channel_msg":
                # Global channel message
                msg["sender"] = username
                msg["role"] = users_db[username].get("role", "Field Responder") if username in users_db else "Field Responder"
                messages_history.append(msg)
                await broadcast(msg)
            
            elif msg["type"] == "dm":
                # Direct message to specific user
                msg["sender"] = username
                msg["role"] = users_db[username].get("role", "Field Responder") if username in users_db else "Field Responder"
                target = msg["target"]
                
                # Send to target user if online
                if target in active_connections:
                    for ws in active_connections[target]:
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
                msg["role"] = users_db[username].get("role", "Field Responder") if username in users_db else "Field Responder"
                targets = msg.get("targets", [])
                
                for target in targets:
                    if target in active_connections:
                        for ws in active_connections[target]:
                            await ws.send_json(msg)
                
                # Broadcast to channel that call was initiated
                await broadcast({
                    "type": "call_initiated",
                    "caller": username,
                    "role": users_db[username].get("role", "Field Responder") if username in users_db else "Field Responder",
                    "targets": targets,
                    "timestamp": datetime.now().isoformat()
                })
            
            elif msg["type"] == "broadcast":
                # Broadcast alert to everyone
                msg["sender"] = username
                msg["role"] = users_db[username].get("role", "Field Responder") if username in users_db else "Field Responder"
                await broadcast(msg)

            elif msg["type"] == "status_update":
                new_status = msg.get("status", "available")
                active_statuses[username] = new_status
                await broadcast({
                    "type": "status_update",
                    "username": username,
                    "status": new_status,
                    "timestamp": datetime.now().isoformat()
                })

            elif msg["type"] == "typing":
                is_typing = msg.get("typing", False)
                await broadcast_exclude(username, {
                    "type": "typing",
                    "username": username,
                    "typing": is_typing
                })
    
    except Exception as e:
        print(f"WebSocket error: {e}")
    
    finally:
        if username:
            if username in active_connections:
                active_connections[username].discard(websocket)
                if not active_connections[username]:
                    del active_connections[username]
                    if username in active_statuses:
                        del active_statuses[username]
            
            await broadcast({
                "type": "user_left",
                "username": username,
                "timestamp": datetime.now().isoformat()
            })

async def broadcast(message: dict):
    """Send message to all connected users"""
    for users_sockets in list(active_connections.values()):
        for ws in list(users_sockets):
            try:
                await ws.send_json(message)
            except:
                pass

async def broadcast_exclude(exclude_username: str, message: dict):
    """Send message to all connected users except the excluded user"""
    for user, users_sockets in list(active_connections.items()):
        if user == exclude_username:
            continue
        for ws in list(users_sockets):
            try:
                await ws.send_json(message)
            except:
                pass

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)