from fastapi import FastAPI, WebSocket, HTTPException, Depends, Query, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from datetime import datetime, timedelta, date, timezone
import json
from audit_logger import log_audit_event
from rate_limiter import RateLimitMiddleware, messages_limiter, emergency_alerts_limiter, broadcast_alerts_limiter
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
from email_templates import get_welcome_email_html, get_daily_digest_html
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
REQUIRED_ENV_VARS = [
    "DATABASE_URL",
    "SECRET_KEY",
    "RESEND_API_KEY",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "ADMIN_CODE"
]

missing_vars = [var for var in REQUIRED_ENV_VARS if not os.environ.get(var)]
if missing_vars:
    logger.critical(f"Critical environment variables are missing! Startup aborted. Missing: {', '.join(missing_vars)}")
    raise RuntimeError(f"Missing critical environment variables: {', '.join(missing_vars)}")

SECRET_KEY = os.environ.get("SECRET_KEY")
DATABASE_URL = os.environ.get("DATABASE_URL")
RESEND_API_KEY = os.getenv("RESEND_API_KEY")
GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID")
GOOGLE_CLIENT_SECRET = os.getenv("GOOGLE_CLIENT_SECRET")
ADMIN_CODE = os.getenv("ADMIN_CODE")

ALGORITHM = "HS256"

# Metrics Tracking
START_TIME = time.time()
messages_sent_today = 0
alerts_sent_today = 0
failed_logins = 0
current_date_str = datetime.now().date().isoformat()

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
CORS_ORIGINS_STR = os.getenv("CORS_ORIGINS", "http://localhost:3000,https://dispatch-cjus.vercel.app,https://daddymommyfinger.xyz,https://www.daddymommyfinger.xyz")
CORS_ORIGINS = [orig.strip() for orig in CORS_ORIGINS_STR.split(",") if orig.strip()]

app.add_middleware(RateLimitMiddleware)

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

            # Create audit_logs table
            cursor.execute('''
                CREATE TABLE IF NOT EXISTS audit_logs (
                    id SERIAL PRIMARY KEY,
                    user_id TEXT,
                    username TEXT,
                    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    ip_address TEXT,
                    action TEXT NOT NULL,
                    details TEXT
                )
            ''')
            # Add is_banned column if it doesn't exist
            try:
                cursor.execute("ALTER TABLE users ADD COLUMN is_banned BOOLEAN DEFAULT FALSE")
            except Exception:
                pass

            # Create system_settings table
            cursor.execute('''
                CREATE TABLE IF NOT EXISTS system_settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                )
            ''')
            
            # Seed default system settings
            default_settings = {
                "daily_digest_enabled": "true",
                "daily_digest_time": "18:00",
                "daily_digest_email": "admin@buildrightstudios.com",
                "emergency_alert_cooldown": "5",
                "broadcast_cooldown": "5"
            }
            for k, val in default_settings.items():
                cursor.execute(
                    "INSERT INTO system_settings (key, value) VALUES (%s, %s) "
                    "ON CONFLICT (key) DO NOTHING",
                    (k, val)
                )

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
active_connections_meta: Dict[str, list] = {}  # {username: [{"ip": ip, "user_agent": ua, "connected_at": iso_str}]}
active_statuses: Dict[str, str] = {}  # {username: status}
pending_disconnects: Dict[str, asyncio.Task] = {}  # {username: Task}

# ==================== Models ====================
class User(BaseModel):
    username: str = Field(..., min_length=3, max_length=50, pattern=r"^[a-zA-Z0-9_\-]+$")
    password: str = Field(..., min_length=8, max_length=128)
    email: str = Field(..., max_length=255)
    role: str = Field("Field Responder", max_length=50)
    admin_code: Optional[str] = Field(None, max_length=100)

class LoginRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=50, pattern=r"^[a-zA-Z0-9_\-]+$")
    password: str = Field(..., min_length=8, max_length=128)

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
        with pool.connection() as conn:
            with conn.cursor() as cursor:
                cursor.execute("SELECT is_banned FROM users WHERE username = %s", (username,))
                row = cursor.fetchone()
                if row and row["is_banned"]:
                    logger.warning(f"Banned user {username} rejected during verify_token")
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
    
    # Log Audit Event
    log_audit_event(user.username, "Registration", ip_address, f"Local user registered as role: {user.role}")
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "username": user.username,
        "role": user.role,
        "refresh_token": refresh_token
    }

@app.get("/verify", response_class=HTMLResponse)
async def verify_email(token: str, request: Request):
    logger.info("Email verification requested")
    ip_address = request.client.host if request.client else None
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT username FROM users WHERE verification_token = %s", (token,))
            row = cursor.fetchone()
            
            if not row:
                logger.warning("Email verification failed: token not found")
                log_audit_event(None, "Email Verification Failed", ip_address, f"Invalid token used: {token}")
                return "<h1>Invalid or expired verification link.</h1>"
                
            username = row["username"]
            cursor.execute("UPDATE users SET is_verified = TRUE, verification_token = NULL WHERE username = %s", (username,))
            logger.info(f"User {username} successfully verified email")
            log_audit_event(username, "Email Verified", ip_address, "User email verification completed successfully")
            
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
    is_new_registration = False
    
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            # 1. Check if user exists by email
            cursor.execute("SELECT * FROM users WHERE email = %s", (email,))
            user = cursor.fetchone()
            
            if not user:
                is_new_registration = True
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
    
    if is_new_registration:
        log_audit_event(username, "Registration", ip_address, "User registered via Google OAuth")
    else:
        log_audit_event(username, "Login", ip_address, "User logged in via Google OAuth")
        
    return Token(
        access_token=access_token, 
        token_type="bearer", 
        username=username, 
        role=role,
        refresh_token=refresh_token
    )

@app.post("/login", response_model=Token)
async def login(user: LoginRequest, request: Request):
    logger.info(f"Login attempt for user: {user.username}")
    ip_address = request.client.host if request.client else None
    
    # Check rate limiting / lockout
    lockout_until = check_login_lockout(user.username)
    if lockout_until:
        retry_after = int((lockout_until - datetime.utcnow()).total_seconds())
        logger.warning(f"Login rejected: user {user.username} is locked out")
        log_audit_event(user.username, "Failed Login", ip_address, f"Rejected login: locked out for {retry_after}s")
        raise HTTPException(
            status_code=429, 
            detail=f"Too many failed login attempts. Please try again in {retry_after} seconds."
        )

    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT password_hash, role, is_verified FROM users WHERE username = %s", (user.username,))
            row = cursor.fetchone()
            
    if not row:
        global failed_logins
        failed_logins += 1
        record_failed_login(user.username)
        log_audit_event(user.username, "Failed Login", ip_address, f"User {user.username} not found")
        raise HTTPException(status_code=401, detail="Invalid credentials")
        
    if not row.get("is_verified", True):
        log_audit_event(user.username, "Failed Login", ip_address, "Attempted login on unverified account")
        raise HTTPException(status_code=403, detail="Please check your email to verify your account first.")
        
    try:
        ph.verify(row["password_hash"], user.password)
    except VerifyMismatchError:
        failed_logins += 1
        record_failed_login(user.username)
        log_audit_event(user.username, "Failed Login", ip_address, "Incorrect password provided")
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    record_successful_login(user.username)
    
    # Update cache
    user_roles_cache[user.username] = row["role"]
    
    access_token = create_token(user.username)
    refresh_token = create_refresh_token(user.username)
    
    # Record device session
    user_agent = request.headers.get("user-agent")
    record_session(user.username, user_agent, ip_address)
    
    log_audit_event(user.username, "Login", ip_address, "Successful local credentials login")
    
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
async def reset_password(req: ResetPasswordRequest, request: Request):
    logger.info("Password reset submission requested")
    ip_address = request.client.host if request.client else None
    
    # Password Strength Validation
    pwd = req.new_password
    if len(pwd) < 8 or not re.search(r"[A-Z]", pwd) or not re.search(r"\d", pwd) or not re.search(r"[!@#$%^&*(),.?\":{}|<>]", pwd):
        raise HTTPException(status_code=400, detail="Password is too weak. Must be at least 8 characters, with 1 uppercase, 1 number, and 1 special character.")

    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT username FROM users WHERE verification_token = %s", (req.token,))
            row = cursor.fetchone()
            if not row:
                log_audit_event(None, "Password Change Failed", ip_address, f"Invalid token used: {req.token}")
                raise HTTPException(status_code=400, detail="Invalid or expired reset token")
                
            username = row["username"]
            new_hash = ph.hash(req.new_password)
            cursor.execute("UPDATE users SET password_hash = %s, verification_token = NULL WHERE username = %s", (new_hash, username))
            # Revoke all previous refresh tokens
            cursor.execute("DELETE FROM refresh_tokens WHERE username = %s", (username,))
            logger.info(f"Password reset successfully completed for user {username}")
            log_audit_event(username, "Password Change", ip_address, "User reset password successfully via token")
            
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

# ==================== Admin Models & Routes ====================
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

def get_system_resources():
    import shutil
    import platform
    
    cpu_usage = 0.0
    memory_usage = 0.0
    disk_usage = 0.0
    
    # Disk usage (cross-platform shutil)
    try:
        total, used, free = shutil.disk_usage("/")
        disk_usage = round((used / total) * 100, 1)
    except Exception:
        pass
        
    # CPU and Memory (Linux proc fs vs Windows stub)
    if platform.system() == "Linux":
        try:
            # Read CPU load from /proc/stat
            with open("/proc/stat", "r") as f:
                line = f.readline()
            fields = [float(column) for column in line.strip().split()[1:]]
            idle_time = fields[3]
            total_time = sum(fields)
            cpu_usage = round((1 - idle_time / total_time) * 100, 1)
        except Exception:
            pass
            
        try:
            # Read Memory usage from /proc/meminfo
            with open("/proc/meminfo", "r") as f:
                lines = f.readlines()
            mem_total = 0
            mem_free = 0
            for line in lines:
                if "MemTotal" in line:
                    mem_total = int(line.split()[1])
                elif "MemFree" in line:
                    mem_free = int(line.split()[1])
            if mem_total > 0:
                mem_used = mem_total - mem_free
                memory_usage = round((mem_used / mem_total) * 100, 1)
        except Exception:
            pass
    else:
        # Fallback/stub for local Windows development
        cpu_usage = 12.4
        memory_usage = 38.2
        
    return {
        "cpu_usage_percent": cpu_usage,
        "memory_usage_percent": memory_usage,
        "disk_usage_percent": disk_usage
    }

@app.get("/admin/stats")
async def get_admin_stats(current_user: str = Depends(get_current_admin)):
    active_users = len(active_connections)
    active_ws = sum(len(s) for s in active_connections.values())
    uptime = time.time() - START_TIME
    
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT COUNT(*) as cnt FROM users")
            total_users = cursor.fetchone()["cnt"]
            
            cursor.execute("SELECT COUNT(*) as cnt FROM audit_logs")
            total_audit_logs = cursor.fetchone()["cnt"]
            
    active_sessions_list = []
    for u, sessions in active_connections_meta.items():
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
        "messages_sent_today": messages_sent_today,
        "alerts_sent_today": alerts_sent_today,
        "failed_logins": failed_logins,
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

@app.get("/admin/users")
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

@app.post("/admin/users/role")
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
    
    await broadcast({
        "type": "role_change",
        "username": target_username,
        "role": new_role,
        "timestamp": datetime.now(timezone.utc).isoformat()
    })
    
    return {"message": f"Successfully updated role for {target_username} to {new_role}"}

@app.post("/admin/users/ban")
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
    
    if is_ban and target_username in active_connections:
        sockets = list(active_connections[target_username])
        for ws in sockets:
            try:
                await ws.send_json({"type": "error", "message": "Your account has been banned by an administrator"})
                await ws.close(code=1008, reason="User is banned")
            except Exception:
                pass
                
    return {"message": f"Successfully updated ban status for {target_username} to {is_ban}"}

@app.post("/admin/users/terminate")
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
    if target_username in active_connections:
        target_websockets = []
        if target_session or target_connection:
            if target_username in active_connections_meta:
                for sess in active_connections_meta[target_username]:
                    match_session = not target_session or sess.get("session_id") == target_session
                    match_conn = not target_connection or sess.get("connection_id") == target_connection
                    if match_session and match_conn:
                        target_websockets.append(sess["websocket"])
        else:
            target_websockets = list(active_connections[target_username])
            
        for ws in target_websockets:
            try:
                await ws.send_json({"type": "error", "message": "Your active session has been terminated by an administrator"})
                await ws.close(code=1008, reason="Session terminated by administrator")
                terminated_count += 1
            except Exception:
                pass
                
    return {"message": f"Successfully terminated {terminated_count} session(s) for user {target_username}"}

@app.get("/admin/audit-logs")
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

@app.get("/admin/settings")
async def get_admin_settings(current_user: str = Depends(get_current_admin)):
    settings = {}
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT key, value FROM system_settings")
            rows = cursor.fetchall()
            for r in rows:
                settings[r["key"]] = r["value"]
    return settings

@app.post("/admin/settings")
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


@app.get("/")
@app.head("/")
async def root_endpoint():
    """Root endpoint for health checks"""
    return {"status": "healthy", "service": "pager-api"}

@app.get("/api/public-status")
async def get_public_status():
    """Return public system status and resource metrics for status page"""
    try:
        with pool.connection() as conn:
            with conn.cursor() as cursor:
                cursor.execute("SELECT 1")
        db_status = "connected"
    except Exception:
        db_status = "disconnected"

    resources = get_system_resources()
    active_users = len(active_connections)
    active_ws = sum(len(s) for s in active_connections.values())
    uptime = time.time() - START_TIME

    overall_status = "healthy" if db_status == "connected" else "degraded"

    return {
        "status": overall_status,
        "services": {
            "api": "healthy",
            "database": db_status,
            "websocket": "running",
            "email": "ready" if RESEND_API_KEY else "not_configured"
        },
        "resources": {
            "cpu": resources["cpu_usage_percent"],
            "memory": resources["memory_usage_percent"],
            "disk": resources["disk_usage_percent"]
        },
        "metrics": {
            "uptime_seconds": round(uptime, 2),
            "active_nodes": active_users,
            "active_connections": active_ws,
            "messages_today": messages_sent_today,
            "alerts_today": alerts_sent_today
        },
        "timestamp": datetime.now(timezone.utc).isoformat()
    }

@app.get("/health")
async def health_check():
    """Verify backend and database connection status"""
    try:
        with pool.connection() as conn:
            with conn.cursor() as cursor:
                cursor.execute("SELECT 1")
        db_status = "connected"
    except Exception as e:
        logger.error(f"Health check database error: {e}")
        db_status = "disconnected"
        
    return {
        "status": "healthy" if db_status == "connected" else "unhealthy",
        "database": db_status,
        "websocket": "running",
        "email": "ready" if RESEND_API_KEY else "not_configured",
        "timestamp": datetime.now(timezone.utc).isoformat()
    }

@app.get("/metrics")
async def metrics_endpoint():
    """Return runtime performance and synchronization metrics"""
    global messages_sent_today, alerts_sent_today, failed_logins, current_date_str
    
    # Check date reset
    today_str = date.today().isoformat()
    if today_str != current_date_str:
        messages_sent_today = 0
        alerts_sent_today = 0
        failed_logins = 0
        current_date_str = today_str
        
    active_users = len(active_connections)
    active_ws = sum(len(s) for s in active_connections.values())
    uptime = time.time() - START_TIME
    
    return {
        "active_users": active_users,
        "active_websocket_connections": active_ws,
        "messages_sent_today": messages_sent_today,
        "alerts_sent_today": alerts_sent_today,
        "failed_logins": failed_logins,
        "system_uptime_seconds": round(uptime, 2)
    }

# ==================== WebSocket ====================
@app.websocket("/ws")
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
        client_session_id = auth_data.get("sessionId", "default_session")
        client_device_id = auth_data.get("deviceId", "default_device")
        connection_id = auth_data.get("connectionId", str(uuid.uuid4()))
        
        username = verify_token(token)
        if not username:
            await websocket.send_json({"type": "error", "message": "Invalid token"})
            await websocket.close()
            return
            
        # Terminate duplicate WebSockets sharing the same sessionId
        if username in active_connections_meta:
            for sess in list(active_connections_meta[username]):
                if sess.get("session_id") == client_session_id:
                    logger.info(f"Cleaning up duplicate WebSocket session {client_session_id} for user {username}")
                    try:
                        old_ws = sess["websocket"]
                        await old_ws.send_json({"type": "error", "message": "Session replaced by new connection"})
                        await old_ws.close(code=1008)
                    except Exception:
                        pass
                    if username in active_connections:
                        active_connections[username].discard(sess["websocket"])
                    active_connections_meta[username] = [
                        m for m in active_connections_meta[username]
                        if m["websocket"] != sess["websocket"]
                    ]
        
        # Explicit successful authentication frame
        await websocket.send_json({"type": "authenticated", "username": username})
        
        # Register connection
        if username in pending_disconnects:
            logger.info(f"Cancelling pending disconnect task for user {username} (reconnected)")
            pending_disconnects[username].cancel()
            del pending_disconnects[username]
            is_new_login = False
        else:
            is_new_login = (username not in active_connections or len(active_connections[username]) == 0)
        if username not in active_connections:
            active_connections[username] = set()
        active_connections[username].add(websocket)
        active_statuses[username] = "available"
        
        # Broadcast session update for admin real-time metrics
        await broadcast({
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
        if username not in active_connections_meta:
            active_connections_meta[username] = []
            
        active_connections_meta[username].append({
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
            await broadcast({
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
                    "status": active_statuses.get(u, "available")
                }
                for u in active_connections.keys()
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
                global messages_sent_today, current_date_str
                today_str = date.today().isoformat()
                if today_str != current_date_str:
                    messages_sent_today = 0
                    current_date_str = today_str
                messages_sent_today += 1
                
                # Check for dispatch resolution
                content = msg.get("content", "")
                if "Acknowledged" in content:
                    log_audit_event(username, "Dispatch Resolution", ip_address, f"Alert acknowledged: {content}")

            elif msg_type == "call_alert":
                if not emergency_alerts_limiter.is_allowed(username):
                    log_audit_event(username, "Rate Limit Violation", ip_address, f"Emergency alert rate limit exceeded for user: {username}")
                    await websocket.send_json({"type": "error", "message": "Rate limit exceeded for emergency calls. Limit is 5/minute."})
                    continue
                # Increment alerts metrics
                global alerts_sent_today
                alerts_sent_today += 1
                
                # Log Alert & Dispatch Creation
                targets = msg.get("targets", [])
                log_audit_event(username, "Dispatch Creation", ip_address, f"Emergency call dispatch initiated targeting: {', '.join(targets)}")
                log_audit_event(username, "Alert Creation", ip_address, f"Emergency call alert triggered by {username}")

            elif msg_type == "broadcast":
                if not broadcast_alerts_limiter.is_allowed(username):
                    log_audit_event(username, "Rate Limit Violation", ip_address, f"Broadcast rate limit exceeded for user: {username}")
                    await websocket.send_json({"type": "error", "message": "Rate limit exceeded for broadcasts. Limit is 3/10 minutes."})
                    continue
                # Increment alerts metrics
                alerts_sent_today += 1
                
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
                    "timestamp": datetime.now(timezone.utc).isoformat()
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
                    "timestamp": datetime.now(timezone.utc).isoformat()
                })
 
            elif msg["type"] == "typing":
                is_typing = msg.get("typing", False)
                await broadcast_exclude(username, {
                    "type": "typing",
                    "username": username,
                    "typing": is_typing
                })
    
    except Exception as e:
        logger.error(f"WebSocket error for user {username}: {e}")
    
    finally:
        if username:
            # Broadcast session update for admin real-time metrics
            await broadcast({
                "type": "session_update",
                "username": username,
                "action": "disconnected",
                "session_id": client_session_id,
                "device_id": client_device_id,
                "connection_id": connection_id,
                "timestamp": datetime.now(timezone.utc).isoformat()
            })
            
            if username in active_connections:
                active_connections[username].discard(websocket)
                
            if username in active_connections_meta:
                active_connections_meta[username] = [
                    m for m in active_connections_meta[username]
                    if m["websocket"] != websocket
                ]
                if not active_connections_meta[username]:
                    del active_connections_meta[username]
                    
                    # Schedule delayed disconnect check to handle page refresh without offline flicker
                    async def delayed_disconnect(user_to_clean, ip_to_log):
                        try:
                            await asyncio.sleep(4.0) # 4 seconds debounce
                            if user_to_clean not in active_connections or len(active_connections[user_to_clean]) == 0:
                                if user_to_clean in active_connections:
                                    del active_connections[user_to_clean]
                                if user_to_clean in active_statuses:
                                    del active_statuses[user_to_clean]
                                    
                                log_audit_event(user_to_clean, "Logout", ip_to_log, "WebSocket connection closed (User Logout)")
                                await broadcast({
                                    "type": "user_left",
                                    "username": user_to_clean,
                                    "timestamp": datetime.now(timezone.utc).isoformat()
                                })
                        except asyncio.CancelledError:
                            pass
                        finally:
                            if user_to_clean in pending_disconnects:
                                del pending_disconnects[user_to_clean]

                    # Cancel any existing pending disconnect for this user first
                    if username in pending_disconnects:
                        pending_disconnects[username].cancel()
                    
                    task = asyncio.create_task(delayed_disconnect(username, ip_address))
                    pending_disconnects[username] = task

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

# ==================== Daily Digest Scheduler ====================
async def send_daily_digest_email(email_address: str):
    logger.info(f"Compiling daily digest stats for {email_address}...")
    active_users = len(active_connections)
    uptime = time.time() - START_TIME
    
    stats = {
        "active_users": active_users,
        "messages_sent_today": messages_sent_today,
        "alerts_sent_today": alerts_sent_today,
        "failed_logins": failed_logins,
        "system_uptime_seconds": round(uptime, 2)
    }
    
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(
                "SELECT username, timestamp, ip_address, action, details FROM audit_logs "
                "ORDER BY id DESC LIMIT 20"
            )
            logs = cursor.fetchall()
            
    recent_logs = []
    for lg in logs:
        recent_logs.append({
            "username": lg["username"],
            "timestamp": lg["timestamp"].strftime("%Y-%m-%d %H:%M:%S") if lg["timestamp"] else None,
            "ip_address": lg["ip_address"],
            "action": lg["action"],
            "details": lg["details"]
        })
        
    date_str = date.today().strftime("%B %d, %Y")
    html_content = get_daily_digest_html(date_str, stats, recent_logs)
    
    if email_address and not email_address.endswith(".local") and RESEND_API_KEY:
        try:
            response = resend.Emails.send({
                "from": "Build Right Studios <noreply@buildrightstudios.com>",
                "to": [email_address],
                "subject": f"BRS Pager Daily System Digest — {date_str}",
                "html": html_content
            })
            logger.info(f"Daily digest email successfully sent to {email_address}: {response}")
            return True
        except Exception as e:
            logger.error(f"Failed to send daily digest email via Resend: {e}")
            return False
    else:
        logger.warning(f"Resend not configured or local email target. Daily digest content logged instead:")
        logger.info(f"DIGEST TARGET: {email_address}")
        logger.info(f"STATS: {stats}")
        logger.info(f"AUDIT LOGS COUNT: {len(recent_logs)}")
        return True

async def daily_digest_scheduler():
    logger.info("Daily digest scheduler started.")
    last_sent_date = None
    while True:
        try:
            enabled = True
            digest_time = "18:00"
            digest_email = "admin@buildrightstudios.com"
            with pool.connection() as conn:
                with conn.cursor() as cursor:
                    cursor.execute("SELECT value FROM system_settings WHERE key = 'daily_digest_enabled'")
                    row = cursor.fetchone()
                    if row:
                        enabled = (row["value"] == "true")
                    cursor.execute("SELECT value FROM system_settings WHERE key = 'daily_digest_time'")
                    row = cursor.fetchone()
                    if row:
                        digest_time = row["value"]
                    cursor.execute("SELECT value FROM system_settings WHERE key = 'daily_digest_email'")
                    row = cursor.fetchone()
                    if row:
                        digest_email = row["value"]
            
            if enabled:
                now = datetime.now()
                today = date.today().isoformat()
                
                # Parse scheduled time (expects HH:MM format)
                if ":" in digest_time:
                    try:
                        scheduled_hour, scheduled_minute = map(int, digest_time.split(":"))
                        if now.hour == scheduled_hour and now.minute == scheduled_minute and last_sent_date != today:
                            logger.info(f"Triggering scheduled daily digest for {today} at {now.isoformat()}")
                            await send_daily_digest_email(digest_email)
                            last_sent_date = today
                    except ValueError:
                        logger.error(f"Invalid digest scheduled time format in db: {digest_time}")
        except Exception as e:
            logger.error(f"Error in daily digest scheduler: {e}")
        
        await asyncio.sleep(60)

@app.on_event("startup")
async def startup_event():
    asyncio.create_task(daily_digest_scheduler())

@app.post("/admin/digest/trigger")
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

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)