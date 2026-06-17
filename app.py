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
import psycopg
from psycopg.rows import dict_row
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import BackgroundTasks
from email_templates import get_welcome_email_html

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

# Setup Gmail SMTP
SMTP_SERVER = "smtp.gmail.com"
SMTP_PORT = 587
SMTP_USERNAME = os.getenv("SMTP_USERNAME", "buildrightstudio@gmail.com")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")

# Setup Database and Argon2
ph = PasswordHasher()
DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://postgres.alfscaijtkwkqfniqxcm:IamAaron%4012345@aws-1-ap-south-1.pooler.supabase.com:5432/postgres"
)

def get_db():
    conn = psycopg.connect(DATABASE_URL, row_factory=dict_row)
    return conn

def init_db():
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS users (
            username TEXT PRIMARY KEY,
            password_hash TEXT NOT NULL,
            email TEXT,
            role TEXT DEFAULT 'Field Responder',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    conn.commit()
    cursor.close()
    conn.close()

init_db()

def get_user_role(username: str) -> str:
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT role FROM users WHERE username = %s", (username,))
    row = cursor.fetchone()
    cursor.close()
    conn.close()
    return row["role"] if row else "Field Responder"

def get_all_users() -> list:
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT username FROM users")
    users = [row["username"] for row in cursor.fetchall()]
    cursor.close()
    conn.close()
    return users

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
async def register(user: User, background_tasks: BackgroundTasks):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT username FROM users WHERE username = %s", (user.username,))
    if cursor.fetchone():
        cursor.close()
        conn.close()
        raise HTTPException(status_code=400, detail="User already exists")
    
    password_hash = ph.hash(user.password)
    email = user.email if user.email else f"{user.username}@pager.local"
    
    cursor.execute(
        "INSERT INTO users (username, password_hash, email, role) VALUES (%s, %s, %s, %s)",
        (user.username, password_hash, email, user.role)
    )
    conn.commit()
    cursor.close()
    conn.close()
    
    # Send welcome email asynchronously
    def send_welcome_email(user_email, username):
        import socket
        print(f"Background task send_welcome_email started for user: {username}, email: {user_email}", flush=True)
        if not SMTP_PASSWORD:
            print("Skipping welcome email: SMTP_PASSWORD environment variable is not set.", flush=True)
            return
            
        # Temporarily force socket to use IPv4 only to prevent Render IPv6 "Network is unreachable" errors
        original_getaddrinfo = socket.getaddrinfo
        def forced_ipv4_getaddrinfo(*args, **kwargs):
            # args[0] is host. Force family to AF_INET (IPv4)
            family = socket.AF_INET
            if 'family' in kwargs:
                kwargs['family'] = socket.AF_INET
            args_list = list(args)
            if len(args_list) > 2:
                args_list[2] = socket.AF_INET
            return original_getaddrinfo(*args_list, **kwargs)
            
        socket.getaddrinfo = forced_ipv4_getaddrinfo
        
        try:
            if user_email and not user_email.endswith(".local"):
                # Create MIME message
                msg = MIMEMultipart("alternative")
                msg["Subject"] = "Welcome to Build Right Studios Pager"
                msg["From"] = f"Build Right Studios <{SMTP_USERNAME}>"
                msg["To"] = user_email
                
                html_content = get_welcome_email_html(username)
                msg.attach(MIMEText(html_content, "html"))
                
                # Strip spaces from password in case user copied "xxxx xxxx xxxx xxxx"
                clean_password = SMTP_PASSWORD.replace(" ", "")
                
                # Attempt port 465 (SSL) first, as cloud hosts like Render often block port 587
                try:
                    print("Attempting to send email via Gmail SMTP_SSL (port 465) [IPv4 forced]...", flush=True)
                    server = smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=10)
                    server.login(SMTP_USERNAME, clean_password)
                    server.sendmail(SMTP_USERNAME, user_email, msg.as_string())
                    server.quit()
                    print(f"Gmail SMTP (SSL) email sent successfully to {user_email}", flush=True)
                    return
                except Exception as ssl_err:
                    print(f"SMTP SSL (port 465) failed: {ssl_err}. Falling back to SMTP TLS (port 587)...", flush=True)
                
                # Fallback to port 587 (TLS)
                print("Attempting to send email via Gmail SMTP (port 587) [IPv4 forced]...", flush=True)
                server = smtplib.SMTP("smtp.gmail.com", 587, timeout=10)
                server.starttls()
                server.login(SMTP_USERNAME, clean_password)
                server.sendmail(SMTP_USERNAME, user_email, msg.as_string())
                server.quit()
                print(f"Gmail SMTP (TLS) email sent successfully to {user_email}", flush=True)
            else:
                print(f"Skipping welcome email: no valid email address provided for {username}", flush=True)
        except Exception as e:
            print(f"Failed to send email to {user_email} via Gmail SMTP: {e}", flush=True)
        finally:
            # Restore original DNS resolver function
            socket.getaddrinfo = original_getaddrinfo
            
    background_tasks.add_task(send_welcome_email, email, user.username)
    
    token = create_token(user.username)
    return {
        "access_token": token,
        "token_type": "bearer",
        "username": user.username,
        "role": user.role
    }

@app.post("/login", response_model=Token)
async def login(user: User):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT password_hash, role FROM users WHERE username = %s", (user.username,))
    row = cursor.fetchone()
    cursor.close()
    conn.close()
    
    if not row:
        raise HTTPException(status_code=401, detail="Invalid credentials")
        
    try:
        ph.verify(row["password_hash"], user.password)
    except VerifyMismatchError:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    token = create_token(user.username)
    return {
        "access_token": token,
        "token_type": "bearer",
        "username": user.username,
        "role": row["role"]
    }

@app.get("/users")
async def get_users():
    """Get list of all registered users"""
    return {"users": get_all_users()}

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
            "role": get_user_role(username),
            "status": "available",
            "timestamp": datetime.now().isoformat()
        })
        
        # Send active users list
        await websocket.send_json({
            "type": "active_users",
            "users": [
                {
                    "username": u,
                    "role": get_user_role(u),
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
                msg["role"] = get_user_role(username)
                messages_history.append(msg)
                await broadcast(msg)
            
            elif msg["type"] == "dm":
                # Direct message to specific user
                msg["sender"] = username
                msg["role"] = get_user_role(username)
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
                msg["role"] = get_user_role(username)
                targets = msg.get("targets", [])
                
                for target in targets:
                    if target in active_connections:
                        for ws in active_connections[target]:
                            await ws.send_json(msg)
                
                # Broadcast to channel that call was initiated
                call_initiated_msg = {
                    "type": "call_initiated",
                    "caller": username,
                    "role": get_user_role(username),
                    "targets": targets,
                    "timestamp": datetime.now().isoformat()
                }
                for user, users_sockets in list(active_connections.items()):
                    if user not in targets:
                        for ws in list(users_sockets):
                            try:
                                await ws.send_json(call_initiated_msg)
                            except:
                                pass
            
            elif msg["type"] == "broadcast":
                # Broadcast alert to everyone
                msg["sender"] = username
                msg["role"] = get_user_role(username)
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