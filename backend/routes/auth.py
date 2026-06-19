import uuid
import re
import urllib.request
import json
from datetime import datetime, timedelta
from typing import Optional
from fastapi import APIRouter, HTTPException, Depends, Request, BackgroundTasks
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field

from backend.core.config import logger, RESEND_API_KEY, GOOGLE_CLIENT_ID
from backend.core.database import pool
from backend.core.security import (
    ph, create_token, create_refresh_token, verify_token, validate_password_strength
)
from backend.services.user_service import (
    check_login_lockout, record_failed_login, record_successful_login,
    record_session, get_user_role, user_roles_cache, registered_users_cache, invalidate_user_cache
)
from backend.services.email_service import send_verification_email, send_welcome_email_google
from audit_logger import log_audit_event
from argon2.exceptions import VerifyMismatchError
import backend.core.state as state

router = APIRouter()

# Models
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

class GoogleLoginRequest(BaseModel):
    token: str

class RefreshRequest(BaseModel):
    refresh_token: str

class ForgotPasswordRequest(BaseModel):
    email: str

class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str

@router.post("/register", response_model=Token)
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
            if not validate_password_strength(user.password):
                raise HTTPException(
                    status_code=400,
                    detail="Password is too weak. Must be at least 8 characters, with 1 uppercase, 1 number, and 1 special character."
                )
            
            password_hash = ph.hash(user.password)
            email = user.email
            verification_token = str(uuid.uuid4())
            
            cursor.execute(
                "INSERT INTO users (username, password_hash, email, role, is_verified, verification_token) VALUES (%s, %s, %s, %s, FALSE, %s)",
                (user.username, password_hash, email, user.role, verification_token)
            )
            
            # Update caches
            invalidate_user_cache(user.username)
            user_roles_cache[user.username] = user.role
            global registered_users_cache
            # Re-seed registered cache
            if state := globals().get("registered_users_cache"):
                state.append(user.username)

    background_tasks.add_task(send_verification_email, email, user.username, verification_token)
    
    access_token = create_token(user.username)
    refresh_token = create_refresh_token(user.username)
    
    # Record device session
    user_agent = request.headers.get("user-agent")
    ip_address = request.client.host if request.client else None
    sess_id = uuid.uuid4()
    record_session(user.username, user_agent, ip_address, sess_id)
    
    log_audit_event(user.username, "Registration", ip_address, f"Local user registered as role: {user.role}")
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "username": user.username,
        "role": user.role,
        "refresh_token": refresh_token
    }

@router.get("/verify", response_class=HTMLResponse)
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

@router.post("/auth/google", response_model=Token)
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
            cursor.execute("SELECT * FROM users WHERE email = %s", (email,))
            user = cursor.fetchone()
            
            if not user:
                is_new_registration = True
                cursor.execute("SELECT * FROM users WHERE username = %s", (name,))
                if cursor.fetchone():
                    name = f"{name}_{str(uuid.uuid4())[:6]}"
                    
                dummy_hash = ph.hash(f"google_oauth_dummy_{uuid.uuid4()}")
                cursor.execute(
                    "INSERT INTO users (username, password_hash, email, role, is_verified) VALUES (%s, %s, %s, %s, TRUE) RETURNING *",
                    (name, dummy_hash, email, "Field Responder")
                )
                user = cursor.fetchone()
                
                invalidate_user_cache(name)
                user_roles_cache[name] = "Field Responder"
                
                background_tasks.add_task(send_welcome_email_google, email, name)
                
    username = user["username"]
    role = user["role"]
    access_token = create_token(username)
    refresh_token = create_refresh_token(username)
    
    # Record device session
    user_agent = request.headers.get("user-agent")
    ip_address = request.client.host if request.client else None
    sess_id = uuid.uuid4()
    record_session(username, user_agent, ip_address, sess_id)
    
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

@router.post("/login", response_model=Token)
async def login(user: LoginRequest, request: Request):
    logger.info(f"Login attempt for user: {user.username}")
    ip_address = request.client.host if request.client else None
    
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
        state.failed_logins += 1
        record_failed_login(user.username)
        log_audit_event(user.username, "Failed Login", ip_address, f"User {user.username} not found")
        raise HTTPException(status_code=401, detail="Invalid credentials")
        
    if not row.get("is_verified", True):
        log_audit_event(user.username, "Failed Login", ip_address, "Attempted login on unverified account")
        raise HTTPException(status_code=403, detail="Please check your email to verify your account first.")
        
    try:
        ph.verify(row["password_hash"], user.password)
    except VerifyMismatchError:
        state.failed_logins += 1
        record_failed_login(user.username)
        log_audit_event(user.username, "Failed Login", ip_address, "Incorrect password provided")
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    record_successful_login(user.username)
    
    user_roles_cache[user.username] = row["role"]
    
    access_token = create_token(user.username)
    refresh_token = create_refresh_token(user.username)
    
    user_agent = request.headers.get("user-agent")
    sess_id = uuid.uuid4()
    record_session(user.username, user_agent, ip_address, sess_id)
    
    log_audit_event(user.username, "Login", ip_address, "Successful local credentials login")
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "username": user.username,
        "role": row["role"],
        "refresh_token": refresh_token
    }

@router.post("/auth/refresh", response_model=Token)
async def refresh_token_route(req: RefreshRequest):
    logger.info("Refresh token requested")
    username = verify_token(req.refresh_token, expected_type="refresh")
    if not username:
        raise HTTPException(status_code=401, detail="Invalid or expired refresh token")
        
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT token FROM refresh_tokens WHERE token = %s AND username = %s", (req.refresh_token, username))
            if not cursor.fetchone():
                raise HTTPException(status_code=401, detail="Refresh token has been revoked")
                
            cursor.execute("SELECT role FROM users WHERE username = %s", (username,))
            user_row = cursor.fetchone()
            role = user_row["role"] if user_row else "Field Responder"
            user_roles_cache[username] = role

    new_access_token = create_token(username)
    return {
        "access_token": new_access_token,
        "token_type": "bearer",
        "username": username,
        "role": role,
        "refresh_token": req.refresh_token
    }

@router.post("/auth/forgot-password")
async def forgot_password(req: ForgotPasswordRequest, background_tasks: BackgroundTasks):
    logger.info(f"Password reset requested for email: {req.email}")
    
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT username, verification_token FROM users WHERE email = %s", (req.email,))
            row = cursor.fetchone()
            
    if not row:
        return {"message": "If the email is registered, a password reset link has been sent."}
        
    username = row["username"]
    reset_token = str(uuid.uuid4())
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("UPDATE users SET verification_token = %s WHERE username = %s", (reset_token, username))
            
    def send_reset_email(user_email, username, r_token):
        try:
            if user_email and not user_email.endswith(".local") and RESEND_API_KEY:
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

@router.post("/auth/reset-password")
async def reset_password(req: ResetPasswordRequest, request: Request):
    logger.info("Password reset submission requested")
    ip_address = request.client.host if request.client else None
    
    if not validate_password_strength(req.new_password):
        raise HTTPException(
            status_code=400,
            detail="Password is too weak. Must be at least 8 characters, with 1 uppercase, 1 number, and 1 special character."
        )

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
            cursor.execute("DELETE FROM refresh_tokens WHERE username = %s", (username,))
            logger.info(f"Password reset successfully completed for user {username}")
            log_audit_event(username, "Password Change", ip_address, "User reset password successfully via token")
            
    return {"message": "Password updated successfully. Please log in with your new password."}
