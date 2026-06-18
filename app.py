from fastapi import FastAPI, WebSocket, HTTPException, Depends, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from datetime import datetime, timedelta
import json
import jwt
import asyncio
from typing import Dict, Set, Optional
import uvicorn
import os
import time
def load_env_file(filepath=".env"):
    if os.path.exists(filepath):
        with open(filepath, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#"):
                    continue
                if "=" in line:
                    key, val = line.split("=", 1)
                    key = key.strip()
                    val = val.strip()
                    if (val.startswith('"') and val.endswith('"')) or (val.startswith("'") and val.endswith("'")):
                        val = val[1:-1]
                    os.environ[key] = val

load_env_file()
import psycopg
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool
import resend
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import BackgroundTasks
from email_templates import get_welcome_email_html
import uuid
import urllib.request
import re
import logging

# Setup structured logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s [%(levelname)s] %(message)s')
logger = logging.getLogger("pager-api")

class JSONLogFormatter(logging.Formatter):
    def format(self, record):
        log_obj = {
            "timestamp": self.formatTime(record, self.datefmt),
            "level": record.levelname,
            "message": record.getMessage(),
            "name": record.name
        }
        if record.exc_info:
            log_obj["exception"] = self.formatException(record.exc_info)
        return json.dumps(log_obj)

# Apply JSON logging in production
if os.getenv("ENV") == "production":
    for handler in logging.getLogger().handlers:
        handler.setFormatter(JSONLogFormatter())

app = FastAPI()

# Secrets Validation
SECRET_KEY = os.environ.get("SECRET_KEY")
DATABASE_URL = os.environ.get("DATABASE_URL")

if not SECRET_KEY:
    logger.critical("SECRET_KEY environment variable is missing! Startup aborted.")
    raise RuntimeError("Missing SECRET_KEY environment variable")

if not DATABASE_URL:
    logger.critical("DATABASE_URL environment variable is missing! Startup aborted.")
    raise RuntimeError("Missing DATABASE_URL environment variable")

ALGORITHM = "HS256"
RESEND_API_KEY = os.getenv("RESEND_API_KEY")
GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID")
GOOGLE_CLIENT_SECRET = os.getenv("GOOGLE_CLIENT_SECRET")
ADMIN_CODE = os.getenv("ADMIN_CODE")

resend.api_key = RESEND_API_KEY

# Setup Database Connection Pool
pool = ConnectionPool(
    conninfo=DATABASE_URL,
    min_size=1,
    max_size=10,
    kwargs={"row_factory": dict_row}
)

ph = PasswordHasher()

# CORS configuration
CORS_ORIGINS_STR = os.getenv("CORS_ORIGINS", "http://localhost:3000,https://dispatch-cjus.vercel.app")
CORS_ORIGINS = [orig.strip() for orig in CORS_ORIGINS_STR.split(",") if orig.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory caches for database optimization
registered_users_cache = None
user_roles_cache = {}


def init_db():
    logger.info("Initializing database schema and migrations...")
    with pool.connection() as conn:
        conn.autocommit = True
        with conn.cursor() as cursor:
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
            except Exception:
                pass # ignore if exists
        
            try:
                cursor.execute("ALTER TABLE users ADD COLUMN verification_token TEXT")
            except Exception:
                pass
                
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

            # Create refresh_tokens table
            cursor.execute('''
                CREATE TABLE IF NOT EXISTS refresh_tokens (
                    token TEXT PRIMARY KEY,
                    username TEXT NOT NULL,
                    expires_at TIMESTAMP NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            ''')

            # Create user_sessions table
            cursor.execute('''
                CREATE TABLE IF NOT EXISTS user_sessions (
                    id UUID PRIMARY KEY,
                    username TEXT NOT NULL,
                    user_agent TEXT,
                    ip_address TEXT,
                    last_active TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            ''')

            # Create login_attempts table
            cursor.execute('''
                CREATE TABLE IF NOT EXISTS login_attempts (
                    username TEXT PRIMARY KEY,
                    attempts INTEGER DEFAULT 0,
                    lockout_until TIMESTAMP
                )
            ''')

init_db()

def get_user_role(username: str) -> str:
    global user_roles_cache
    if username not in user_roles_cache:
        with pool.connection() as conn:
            with conn.cursor() as cursor:
                cursor.execute("SELECT role FROM users WHERE username = %s", (username,))
                row = cursor.fetchone()
                user_roles_cache[username] = row["role"] if row else "Field Responder"
    return user_roles_cache[username]

def get_all_users() -> list:
    global registered_users_cache
    if registered_users_cache is None:
        with pool.connection() as conn:
            with conn.cursor() as cursor:
                cursor.execute("SELECT username FROM users")
                registered_users_cache = [row["username"] for row in cursor.fetchall()]
    return registered_users_cache
active_connections: Dict[str, Set[WebSocket]] = {}  # {username: {websockets}}
active_statuses: Dict[str, str] = {}  # {username: status}

# ==================== Models ====================
class User(BaseModel):
    username: str = Field(..., min_length=3, max_length=50, pattern=r"^[a-zA-Z0-9_\-]+$")
    password: str = Field(..., min_length=8, max_length=128)
    email: str = Field(..., max_length=255)
    role: str = Field("Field Responder", max_length=50)
    admin_code: Optional[str] = Field(None, max_length=100)

class Token(BaseModel):
    access_token: str
    token_type: str
    username: str
    role: str = "Field Responder"
    refresh_token: Optional[str] = None

class Message(BaseModel):
    type: str = Field(..., max_length=50)  # "channel_msg", "dm", "call_alert", "broadcast"
    sender: str = Field(..., max_length=50)
    content: str = Field(..., max_length=2000)
    target: Optional[str] = Field(None, max_length=50)
    timestamp: Optional[str] = Field(None, max_length=50)

# ==================== Lockout & Session Helpers ====================
def check_login_lockout(username: str) -> Optional[datetime]:
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT lockout_until FROM login_attempts WHERE username = %s", (username,))
            row = cursor.fetchone()
            if row and row["lockout_until"]:
                if datetime.utcnow() < row["lockout_until"]:
                    return row["lockout_until"]
                else:
                    cursor.execute("UPDATE login_attempts SET attempts = 0, lockout_until = NULL WHERE username = %s", (username,))
    return None

def record_failed_login(username: str):
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(
                "INSERT INTO login_attempts (username, attempts) VALUES (%s, 1) "
                "ON CONFLICT (username) DO UPDATE SET attempts = login_attempts.attempts + 1",
                (username,)
            )
            cursor.execute("SELECT attempts FROM login_attempts WHERE username = %s", (username,))
            row = cursor.fetchone()
            if row and row["attempts"] >= 5:
                lockout_time = datetime.utcnow() + timedelta(minutes=15)
                cursor.execute("UPDATE login_attempts SET lockout_until = %s WHERE username = %s", (lockout_time, username))
                logger.warning(f"User {username} locked out until {lockout_time}")

def record_successful_login(username: str):
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(
                "INSERT INTO login_attempts (username, attempts, lockout_until) VALUES (%s, 0, NULL) "
                "ON CONFLICT (username) DO UPDATE SET attempts = 0, lockout_until = NULL",
                (username,)
            )

def record_session(username: str, user_agent: Optional[str], ip_address: Optional[str]):
    session_id = uuid.uuid4()
    try:
        with pool.connection() as conn:
            with conn.cursor() as cursor:
                cursor.execute(
                    "INSERT INTO user_sessions (id, username, user_agent, ip_address) VALUES (%s, %s, %s, %s)",
                    (session_id, username, user_agent, ip_address)
                )
        logger.info(f"Recorded new session {session_id} for user {username}")
    except Exception as e:
        logger.error(f"Failed to record session: {e}")
    return session_id

# ==================== Auth ====================
def create_token(username: str, expires_delta: Optional[timedelta] = None):
    # Access token expires in 1 hour in production
    expires = datetime.utcnow() + (expires_delta or timedelta(hours=1))
    payload = {
        "sub": username,
        "exp": expires,
        "type": "access"
    }
    token = jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)
    return token

def create_refresh_token(username: str):
    expires = datetime.utcnow() + timedelta(days=30)
    payload = {
        "sub": username,
        "exp": expires,
        "type": "refresh"
    }
    token = jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(
                "INSERT INTO refresh_tokens (token, username, expires_at) VALUES (%s, %s, %s) "
                "ON CONFLICT (token) DO NOTHING",
                (token, username, expires)
            )
    return token

def verify_token(token: str, expected_type: str = "access") -> Optional[str]:
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        if payload.get("type") != expected_type:
            logger.warning(f"Token type mismatch: expected {expected_type}, got {payload.get('type')}")
            return None
        username = payload.get("sub")
        if not username:
            return None
        return username
    except jwt.ExpiredSignatureError:
        logger.warning("Token expired signature")
        return None
    except jwt.InvalidTokenError as e:
        logger.warning(f"Invalid token: {e}")
        return None
    except Exception as e:
        logger.error(f"Unexpected token verification error: {e}")
        return None

# ==================== HTTP Routes ====================
from fastapi import Request
from fastapi.responses import HTMLResponse

@app.post("/register", response_model=Token)
async def register(user: User, request: Request, background_tasks: BackgroundTasks):
    logger.info(f"Registration attempt for username: {user.username}")
    
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT username FROM users WHERE username = %s", (user.username,))
            if cursor.fetchone():
                logger.warning(f"Registration failed: user {user.username} already exists")
                raise HTTPException(status_code=400, detail="User already exists")
                
            if user.role != "Field Responder":
                admin_code_env = os.getenv("ADMIN_CODE")
                if not admin_code_env or user.admin_code != admin_code_env:
                    logger.warning(f"Registration failed: invalid admin passcode for {user.username}")
                    raise HTTPException(status_code=403, detail="Invalid Admin Passcode")
                    
            # Password Strength Validation
            pwd = user.password
            if len(pwd) < 8 or not re.search(r"[A-Z]", pwd) or not re.search(r"\d", pwd) or not re.search(r"[!@#$%^&*(),.?\":{}|<>]", pwd):
                raise HTTPException(status_code=400, detail="Password is too weak. Must be at least 8 characters, with 1 uppercase, 1 number, and 1 special character.")
            
            password_hash = ph.hash(user.password)
            email = user.email
            verification_token = str(uuid.uuid4())
            
            cursor.execute(
                "INSERT INTO users (username, password_hash, email, role, is_verified, verification_token) VALUES (%s, %s, %s, %s, FALSE, %s)",
                (user.username, password_hash, email, user.role, verification_token)
            )
            
            # Update caches
            global registered_users_cache
            if registered_users_cache is not None:
                registered_users_cache.append(user.username)
            user_roles_cache[user.username] = user.role

    # Send welcome email asynchronously
    def send_verification_email(user_email, username, v_token):
        logger.info(f"Background task send_verification_email started for user: {username}")
        try:
            if user_email and not user_email.endswith(".local") and RESEND_API_KEY:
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
                logger.info(f"Resend verification email sent successfully: {response}")
            else:
                logger.info(f"Skipping welcome email for {username} (missing Resend key or local email)")
        except Exception as e:
            logger.error(f"Failed to send verification email to {user_email}: {e}")
            
    background_tasks.add_task(send_verification_email, email, user.username, verification_token)
    
    access_token = create_token(user.username)
    refresh_token = create_refresh_token(user.username)
    
    # Record device session
    user_agent = request.headers.get("user-agent")
    ip_address = request.client.host if request.client else None
    record_session(user.username, user_agent, ip_address)
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "username": user.username,
        "role": user.role,
        "refresh_token": refresh_token
    }

@app.get("/verify", response_class=HTMLResponse)
async def verify_email(token: str):
    logger.info("Email verification requested")
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT username FROM users WHERE verification_token = %s", (token,))
            row = cursor.fetchone()
            
            if not row:
                logger.warning("Email verification failed: token not found")
                return "<h1>Invalid or expired verification link.</h1>"
                
            username = row["username"]
            cursor.execute("UPDATE users SET is_verified = TRUE, verification_token = NULL WHERE username = %s", (username,))
            logger.info(f"User {username} successfully verified email")
            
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
async def google_login(req: GoogleLoginRequest, request: Request, background_tasks: BackgroundTasks):
    logger.info("Google OAuth login requested")
    try:
        req_auth = urllib.request.Request("https://www.googleapis.com/oauth2/v3/userinfo")
        req_auth.add_header("Authorization", f"Bearer {req.token}")
        with urllib.request.urlopen(req_auth) as response:
            idinfo = json.loads(response.read().decode())
    except Exception as e:
        logger.error(f"Google login authentication failed: {e}")
        raise HTTPException(status_code=401, detail=f"Invalid Google access token: {str(e)}")
        
    email = idinfo.get('email')
    if not email:
        logger.warning("Google login failed: token lacks email")
        raise HTTPException(status_code=400, detail="Google token does not contain email")
        
    name = idinfo.get('name', email.split('@')[0])
    
    with pool.connection() as conn:
        with conn.cursor() as cursor:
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
                
                # Update caches
                global registered_users_cache
                if registered_users_cache is not None:
                    registered_users_cache.append(name)
                user_roles_cache[name] = "Field Responder"
                
                # Send welcome email asynchronously
                def send_welcome_email_google(user_email, username):
                    logger.info(f"Background task send_welcome_email started for Google user: {username}")
                    try:
                        if user_email and not user_email.endswith(".local") and RESEND_API_KEY:
                            response = resend.Emails.send({
                                "from": "Build Right Studios <welcome@daddymommyfinger.xyz>",
                                "to": user_email,
                                "subject": "Welcome to Build Right Studios Pager",
                                "html": get_welcome_email_html(username)
                            })
                            logger.info(f"Resend welcome email sent successfully: {response}")
                    except Exception as e:
                        logger.error(f"Failed to send welcome email to {user_email}: {e}")
                        
                background_tasks.add_task(send_welcome_email_google, email, name)
                
    username = user["username"]
    role = user["role"]
    access_token = create_token(username)
    refresh_token = create_refresh_token(username)
    
    # Record device session
    user_agent = request.headers.get("user-agent")
    ip_address = request.client.host if request.client else None
    record_session(username, user_agent, ip_address)
    
    return Token(
        access_token=access_token, 
        token_type="bearer", 
        username=username, 
        role=role,
        refresh_token=refresh_token
    )

@app.post("/login", response_model=Token)
async def login(user: User, request: Request):
    logger.info(f"Login attempt for user: {user.username}")
    
    # Check rate limiting / lockout
    lockout_until = check_login_lockout(user.username)
    if lockout_until:
        retry_after = int((lockout_until - datetime.utcnow()).total_seconds())
        logger.warning(f"Login rejected: user {user.username} is locked out")
        raise HTTPException(
            status_code=429, 
            detail=f"Too many failed login attempts. Please try again in {retry_after} seconds."
        )

    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT password_hash, role, is_verified FROM users WHERE username = %s", (user.username,))
            row = cursor.fetchone()
            
    if not row:
        record_failed_login(user.username)
        raise HTTPException(status_code=401, detail="Invalid credentials")
        
    if not row.get("is_verified", True):
        raise HTTPException(status_code=403, detail="Please check your email to verify your account first.")
        
    try:
        ph.verify(row["password_hash"], user.password)
    except VerifyMismatchError:
        record_failed_login(user.username)
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    record_successful_login(user.username)
    
    # Update cache
    user_roles_cache[user.username] = row["role"]
    
    access_token = create_token(user.username)
    refresh_token = create_refresh_token(user.username)
    
    # Record device session
    user_agent = request.headers.get("user-agent")
    ip_address = request.client.host if request.client else None
    record_session(user.username, user_agent, ip_address)
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "username": user.username,
        "role": row["role"],
        "refresh_token": refresh_token
    }

class RefreshRequest(BaseModel):
    refresh_token: str

@app.post("/auth/refresh", response_model=Token)
async def refresh_token_route(req: RefreshRequest):
    logger.info("Refresh token requested")
    username = verify_token(req.refresh_token, expected_type="refresh")
    if not username:
        raise HTTPException(status_code=401, detail="Invalid or expired refresh token")
        
    # Check if refresh token exists in database
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT token FROM refresh_tokens WHERE token = %s AND username = %s", (req.refresh_token, username))
            if not cursor.fetchone():
                raise HTTPException(status_code=401, detail="Refresh token has been revoked")
                
            # Update user role cache
            cursor.execute("SELECT role FROM users WHERE username = %s", (username,))
            user_row = cursor.fetchone()
            role = user_row["role"] if user_row else "Field Responder"
            user_roles_cache[username] = role

    # Issue new access token and keep refresh token
    new_access_token = create_token(username)
    return {
        "access_token": new_access_token,
        "token_type": "bearer",
        "username": username,
        "role": role,
        "refresh_token": req.refresh_token
    }

class ForgotPasswordRequest(BaseModel):
    email: str

@app.post("/auth/forgot-password")
async def forgot_password(req: ForgotPasswordRequest, background_tasks: BackgroundTasks):
    logger.info(f"Password reset requested for email: {req.email}")
    
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT username, verification_token FROM users WHERE email = %s", (req.email,))
            row = cursor.fetchone()
            
    if not row:
        # Avoid user enumeration by returning a generic success message
        return {"message": "If the email is registered, a password reset link has been sent."}
        
    username = row["username"]
    # We can repurpose/generate a verification token for password resets
    reset_token = str(uuid.uuid4())
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("UPDATE users SET verification_token = %s WHERE username = %s", (reset_token, username))
            
    def send_reset_email(user_email, username, r_token):
        try:
            if user_email and not user_email.endswith(".local") and RESEND_API_KEY:
                # In production this would link to a frontend password reset page
                reset_link = f"https://dispatch-cjus.vercel.app/reset-password?token={r_token}"
                html_content = f"""
                <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
                    <h2>Password Reset Request</h2>
                    <p>Hello {username},</p>
                    <p>We received a request to reset your password. Click the link below to set a new password. This link will expire in 24 hours.</p>
                    <br/>
                    <a href="{reset_link}" style="background-color: #f43f5e; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">Reset Password</a>
                    <br/><br/>
                    <p>If you did not request this, please ignore this email.</p>
                </div>
                """
                resend.Emails.send({
                    "from": "Build Right Studios <welcome@daddymommyfinger.xyz>",
                    "to": user_email,
                    "subject": "Reset Your Password - Build Right Studios Pager",
                    "html": html_content
                })
                logger.info(f"Reset email dispatched successfully for {username}")
        except Exception as e:
            logger.error(f"Failed to send password reset email to {user_email}: {e}")
            
    background_tasks.add_task(send_reset_email, req.email, username, reset_token)
    return {"message": "If the email is registered, a password reset link has been sent."}

class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str

@app.post("/auth/reset-password")
async def reset_password(req: ResetPasswordRequest):
    logger.info("Password reset submission requested")
    
    # Password Strength Validation
    pwd = req.new_password
    if len(pwd) < 8 or not re.search(r"[A-Z]", pwd) or not re.search(r"\d", pwd) or not re.search(r"[!@#$%^&*(),.?\":{}|<>]", pwd):
        raise HTTPException(status_code=400, detail="Password is too weak. Must be at least 8 characters, with 1 uppercase, 1 number, and 1 special character.")

    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT username FROM users WHERE verification_token = %s", (req.token,))
            row = cursor.fetchone()
            if not row:
                raise HTTPException(status_code=400, detail="Invalid or expired reset token")
                
            username = row["username"]
            new_hash = ph.hash(req.new_password)
            cursor.execute("UPDATE users SET password_hash = %s, verification_token = NULL WHERE username = %s", (new_hash, username))
            # Revoke all previous refresh tokens
            cursor.execute("DELETE FROM refresh_tokens WHERE username = %s", (username,))
            logger.info(f"Password reset successfully completed for user {username}")
            
    return {"message": "Password updated successfully. Please log in with your new password."}

@app.get("/users")
async def get_users():
    """Get list of all registered users"""
    return {"users": get_all_users()}

@app.get("/messages")
async def get_messages(limit: int = Query(50, ge=1, le=100), before_id: Optional[int] = None):
    """Get recent channel messages with keyset pagination"""
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            if before_id is not None:
                cursor.execute(
                    "SELECT type, sender, role, target, content, timestamp, id FROM messages "
                    "WHERE type = 'channel_msg' AND id < %s ORDER BY id DESC LIMIT %s", 
                    (before_id, limit)
                )
            else:
                cursor.execute(
                    "SELECT type, sender, role, target, content, timestamp, id FROM messages "
                    "WHERE type = 'channel_msg' ORDER BY id DESC LIMIT %s", 
                    (limit,)
                )
            rows = cursor.fetchall()
            
    messages = list(reversed(rows))
    return {"messages": messages}

@app.get("/health")
async def health_check():
    """Verify backend and database connection status"""
    try:
        with pool.connection() as conn:
            with conn.cursor() as cursor:
                cursor.execute("SELECT 1")
        return {
            "status": "healthy", 
            "database": "connected", 
            "timestamp": datetime.utcnow().isoformat()
        }
    except Exception as e:
        logger.error(f"Health check failed: {e}")
        raise HTTPException(
            status_code=500, 
            detail={"status": "unhealthy", "error": str(e)}
        )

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
        last_messages = []
        while True:
            data = await websocket.receive_text()
            msg = json.loads(data)
            
            msg_type = msg.get("type")
            if msg_type != "typing":
                now = time.time()
                last_messages = [t for t in last_messages if now - t < 3.0]
                if len(last_messages) >= 6:
                    await websocket.send_json({
                        "type": "error",
                        "message": "Rate limit exceeded. Please slow down."
                    })
                    continue
                last_messages.append(now)

            msg["timestamp"] = datetime.now().isoformat()
            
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
                
                await broadcast(msg)
            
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
            elif msg["type"] == "ping":
                await websocket.send_json({"type": "pong"})
    
    except Exception as e:
        logger.error(f"WebSocket error for user {username}: {e}")
    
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