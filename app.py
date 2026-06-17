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
import resend
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import BackgroundTasks
from email_templates import get_welcome_email_html
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests
import uuid
import urllib.request
import re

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

# Setup Resend
resend.api_key = os.getenv("RESEND_API_KEY", "re_JtUBNiLZ_EvzkfATjWFS28R9jDQaQtSSz")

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
            admin_code TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    
    # Add new columns for email verification if they don't exist
    try:
        cursor.execute("ALTER TABLE users ADD COLUMN is_verified BOOLEAN DEFAULT FALSE")
        conn.commit()
    except Exception as e:
        conn.rollback() # ignore if exists

    try:
        cursor.execute("ALTER TABLE users ADD COLUMN verification_token TEXT")
        conn.commit()
    except Exception as e:
        conn.rollback()
        
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS messages (
            id SERIAL PRIMARY KEY,
            type TEXT,
            sender TEXT,
            role TEXT,
            target TEXT,
            content TEXT,
            timestamp TEXT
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
active_connections: Dict[str, Set[WebSocket]] = {}  # {username: {websockets}}
active_statuses: Dict[str, str] = {}  # {username: status}

# ==================== Models ====================
class User(BaseModel):
    username: str
    password: str
    email: str
    role: str = "Field Responder"
    admin_code: str = None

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
        
    if user.role != "Field Responder":
        if user.admin_code != "BRS-ADMIN-2026":
            cursor.close()
            conn.close()
            raise HTTPException(status_code=403, detail="Invalid Admin Passcode")
            
    # Password Strength Validation
    pwd = user.password
    if len(pwd) < 8 or not re.search(r"[A-Z]", pwd) or not re.search(r"\d", pwd) or not re.search(r"[!@#$%^&*(),.?\":{}|<>]", pwd):
        cursor.close()
        conn.close()
        raise HTTPException(status_code=400, detail="Password is too weak. Must be at least 8 characters, with 1 uppercase, 1 number, and 1 special character.")
    
    password_hash = ph.hash(user.password)
    email = user.email
    verification_token = str(uuid.uuid4())
    
    cursor.execute(
        "INSERT INTO users (username, password_hash, email, role, is_verified, verification_token) VALUES (%s, %s, %s, %s, FALSE, %s)",
        (user.username, password_hash, email, user.role, verification_token)
    )
    conn.commit()
    cursor.close()
    conn.close()
    
    # Send welcome email asynchronously
    def send_verification_email(user_email, username, v_token):
        print(f"Background task send_verification_email started for user: {username}, email: {user_email}", flush=True)
        try:
            if user_email and not user_email.endswith(".local"):
                verify_link = f"https://dispatch-cjus.onrender.com/verify?token={v_token}"
                html_content = f"""
                <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
                    <h2>Welcome to Build Right Studios Pager, {username}!</h2>
                    <p>We're excited to have you on board. Please verify your email address to activate your account and access the dispatch dashboard.</p>
                    <br/>
                    <a href="{verify_link}" style="background-color: #06b6d4; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">Verify My Account</a>
                    <br/><br/>
                    <p>If you did not request this, please ignore this email.</p>
                </div>
                """
                response = resend.Emails.send({
                    "from": "Build Right Studios <welcome@daddymommyfinger.xyz>",
                    "to": user_email,
                    "subject": "Verify Your Account - Build Right Studios",
                    "html": html_content
                })
                print(f"Resend email dispatched successfully: {response}", flush=True)
            else:
                print(f"Skipping welcome email: no valid email address provided for {username}", flush=True)
        except Exception as e:
            print(f"Failed to send email to {user_email} via Resend: {e}", flush=True)
            
    background_tasks.add_task(send_verification_email, email, user.username, verification_token)
    
    token = create_token(user.username)
    return {
        "access_token": token,
        "token_type": "bearer",
        "username": user.username,
        "role": user.role
    }

from fastapi.responses import HTMLResponse

@app.get("/verify", response_class=HTMLResponse)
async def verify_email(token: str):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT username FROM users WHERE verification_token = %s", (token,))
    row = cursor.fetchone()
    
    if not row:
        cursor.close()
        conn.close()
        return "<h1>Invalid or expired verification link.</h1>"
        
    username = row["username"]
    cursor.execute("UPDATE users SET is_verified = TRUE, verification_token = NULL WHERE username = %s", (username,))
    conn.commit()
    cursor.close()
    conn.close()
    
    return f"""
    <html>
        <body style="font-family: sans-serif; text-align: center; margin-top: 50px; background-color: #0f172a; color: white;">
            <h1 style="color: #22d3ee;">Email Verified Successfully!</h1>
            <p>Welcome to Dispatch, {username}. You may now close this window and log in to the app.</p>
            <br/>
            <a href="https://dispatch-cjus.vercel.app" style="color: #22d3ee;">Go to Pager App</a>
        </body>
    </html>
    """

class GoogleLoginRequest(BaseModel):
    token: str

@app.post("/auth/google", response_model=Token)
async def google_login(req: GoogleLoginRequest, background_tasks: BackgroundTasks):
    try:
        req_auth = urllib.request.Request("https://www.googleapis.com/oauth2/v3/userinfo")
        req_auth.add_header("Authorization", f"Bearer {req.token}")
        with urllib.request.urlopen(req_auth) as response:
            idinfo = json.loads(response.read().decode())
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Invalid Google access token: {str(e)}")
        
    email = idinfo.get('email')
    if not email:
        raise HTTPException(status_code=400, detail="Google token does not contain email")
        
    name = idinfo.get('name', email.split('@')[0])
    
    conn = get_db()
    cursor = conn.cursor()
    
    # 1. Check if user exists by email
    cursor.execute("SELECT * FROM users WHERE email = %s", (email,))
    user = cursor.fetchone()
    
    if not user:
        # 2. Check if username exists (resolve clashes)
        cursor.execute("SELECT * FROM users WHERE username = %s", (name,))
        if cursor.fetchone():
            name = f"{name}_{str(uuid.uuid4())[:6]}"
            
        # 3. Create new user with dummy password hash
        dummy_hash = ph.hash(f"google_oauth_dummy_{uuid.uuid4()}")
        cursor.execute(
            "INSERT INTO users (username, password_hash, email, role, is_verified) VALUES (%s, %s, %s, %s, TRUE) RETURNING *",
            (name, dummy_hash, email, "Field Responder")
        )
        user = cursor.fetchone()
        conn.commit()
        
        # Send welcome email asynchronously
        def send_welcome_email_google(user_email, username):
            print(f"Background task send_welcome_email started for Google user: {username}, email: {user_email}", flush=True)
            try:
                if user_email and not user_email.endswith(".local"):
                    response = resend.Emails.send({
                        "from": "Build Right Studios <welcome@daddymommyfinger.xyz>",
                        "to": user_email,
                        "subject": "Welcome to Build Right Studios Pager",
                        "html": get_welcome_email_html(username)
                    })
                    print(f"Resend email dispatched successfully: {response}", flush=True)
            except Exception as e:
                print(f"Failed to send email to {user_email} via Resend: {e}", flush=True)
                
        background_tasks.add_task(send_welcome_email_google, email, name)
        
    cursor.close()
    conn.close()
    
    username = user["username"]
    role = user["role"]
    access_token = create_token(username)
    return Token(access_token=access_token, token_type="bearer", username=username, role=role)

@app.post("/login", response_model=Token)
async def login(user: User):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT password_hash, role, is_verified FROM users WHERE username = %s", (user.username,))
    row = cursor.fetchone()
    cursor.close()
    conn.close()
    
    if not row:
        raise HTTPException(status_code=401, detail="Invalid credentials")
        
    if not row.get("is_verified", True):
        raise HTTPException(status_code=403, detail="Please check your email to verify your account first.")
        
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
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT type, sender, role, target, content, timestamp FROM messages WHERE type = 'channel_msg' ORDER BY id DESC LIMIT %s", (limit,))
    rows = cursor.fetchall()
    cursor.close()
    conn.close()
    # Reverse so they are chronological
    messages = list(reversed(rows))
    return {"messages": messages}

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
                
                conn_db = get_db()
                cursor = conn_db.cursor()
                cursor.execute(
                    "INSERT INTO messages (type, sender, role, content, timestamp) VALUES (%s, %s, %s, %s, %s)",
                    ("channel_msg", msg["sender"], msg["role"], msg.get("content", ""), msg["timestamp"])
                )
                conn_db.commit()
                cursor.close()
                conn_db.close()
                
                await broadcast(msg)
            
            elif msg["type"] == "dm":
                # Direct message to specific user
                msg["sender"] = username
                msg["role"] = get_user_role(username)
                target = msg["target"]
                
                conn_db = get_db()
                cursor = conn_db.cursor()
                cursor.execute(
                    "INSERT INTO messages (type, sender, target, role, content, timestamp) VALUES (%s, %s, %s, %s, %s, %s)",
                    ("dm", msg["sender"], target, msg["role"], msg.get("content", ""), msg["timestamp"])
                )
                conn_db.commit()
                cursor.close()
                conn_db.close()
                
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