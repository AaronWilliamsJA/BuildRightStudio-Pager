"""Registration, login, sessions and account recovery."""
import re
import uuid
from typing import Optional

import httpx
from fastapi import APIRouter, BackgroundTasks, Depends, Request
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field

from backend.core import config
from backend.core.config import ADMIN_CODE, ALL_ROLES, EMAIL_ENABLED, FRONTEND_URL, GOOGLE_CLIENT_ID, logger
from backend.core.deps import Principal, current_user, http_error
from backend.core.hub import hub
from backend.core.net import client_ip, user_agent
from backend.core.security import (
    constant_time_equals, hash_password, password_needs_rehash, password_problem, username_problem,
    verify_password,
)
from backend.services import audit, auth_tokens, email_service, email_templates, sessions
from backend.services import users as users_svc
from backend.services.sessions import AuthError

router = APIRouter()
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


class RegisterRequest(BaseModel):
    username: str = Field(..., max_length=64)
    email: str = Field(..., max_length=255)
    password: str = Field(..., max_length=256)
    role: str = Field("Field Responder", max_length=50)
    admin_code: Optional[str] = Field(None, max_length=200)


class LoginRequest(BaseModel):
    username: str = Field(..., max_length=255, description="Username or email")
    password: str = Field(..., max_length=256)


class TokenRequest(BaseModel):
    token: str = Field(..., max_length=4096)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(..., max_length=4096)


class EmailRequest(BaseModel):
    email: str = Field(..., max_length=255)


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., max_length=512)
    new_password: str = Field(..., max_length=256)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., max_length=256)
    new_password: str = Field(..., max_length=256)


def _frontend(path: str) -> str:
    return f"{FRONTEND_URL}/#{path}"


def _send_verification(user: dict):
    token = auth_tokens.create(user["id"], auth_tokens.VERIFY_EMAIL)
    url = _frontend(f"/verify-email?token={token}")
    email_service.send(user["email"], "Verify your account - Build Right Studios Pager",
                       email_templates.verification_email(user["username"], url))


@router.get("/config")
def public_config():
    """Feature flags the frontend uses to show or hide integrations."""
    return {
        "google_client_id": GOOGLE_CLIENT_ID,
        "email_verification": EMAIL_ENABLED,
        "push_public_key": config.VAPID_PUBLIC_KEY if config.PUSH_ENABLED else None,
        "voice_enabled": config.VOICE_ENABLED,
        "sms_enabled": bool(config.SMS_ENABLED),
        "admin_registration": bool(ADMIN_CODE),
        "roles": list(ALL_ROLES),
    }


@router.post("/auth/register")
@router.post("/register", include_in_schema=False)
def register(body: RegisterRequest, request: Request, background: BackgroundTasks):
    ip = client_ip(request)
    username = body.username.strip()
    email = body.email.strip().lower()
    problem = username_problem(username) or password_problem(body.password)
    if problem:
        raise http_error(400, problem, "invalid_input")
    if not EMAIL_RE.match(email):
        raise http_error(400, "Enter a valid email address.", "invalid_input")
    role = body.role if body.role in ALL_ROLES else "Field Responder"
    if role != "Field Responder":
        if not ADMIN_CODE or not constant_time_equals(body.admin_code or "", ADMIN_CODE):
            audit.log(None, "Failed Registration", ip, f"Invalid admin passcode for {username}", username=username)
            raise http_error(403, "Invalid admin passcode.", "invalid_admin_code")
    if users_svc.username_taken(username):
        raise http_error(409, "That username is already taken.", "username_taken")
    if users_svc.get_by_email(email):
        raise http_error(409, "An account with this email already exists. Try signing in or resetting your password.",
                         "email_taken")

    user = users_svc.create(username, email, hash_password(body.password), role, verified=not EMAIL_ENABLED)
    audit.log(user, "Registration", ip, f"Registered as {role}")
    hub.emit_threadsafe("USER_CREATE", users_svc.public(user))

    if EMAIL_ENABLED:
        background.add_task(_send_verification, user)
        return {"status": "verification_required", "email": email}
    return {"status": "ok", **sessions.issue(user, user_agent(request), ip)}


@router.post("/auth/verify-email")
def verify_email(body: TokenRequest, request: Request):
    user_id = auth_tokens.consume(body.token, auth_tokens.VERIFY_EMAIL)
    if not user_id:
        raise http_error(400, "This verification link is invalid or has expired.", "invalid_token")
    users_svc.mark_verified(user_id)
    user = users_svc.get(user_id)
    audit.log(user, "Email Verified", client_ip(request), "Email verification completed")
    if not user or user.get("is_banned"):
        raise http_error(403, "This account is suspended.", "banned")
    return sessions.issue(user, user_agent(request), client_ip(request))


@router.get("/verify", include_in_schema=False)
def legacy_verify_link(token: str = ""):
    """Old emailed links pointed at the API; hand them to the frontend."""
    return RedirectResponse(_frontend(f"/verify-email?token={token}"), status_code=302)


@router.post("/auth/resend-verification")
def resend_verification(body: EmailRequest, background: BackgroundTasks):
    user = users_svc.get_by_email(body.email.strip())
    if user and not user.get("is_verified") and EMAIL_ENABLED:
        background.add_task(_send_verification, user)
    return {"message": "If that account needs verification, a new link is on its way."}


@router.post("/auth/login")
@router.post("/login", include_in_schema=False)
def login(body: LoginRequest, request: Request):
    ip = client_ip(request)
    identifier = body.username.strip()
    locked = auth_tokens.lockout_remaining(identifier, ip)
    if locked:
        raise http_error(429, f"Too many failed attempts. Try again in {max(1, locked // 60)} minute(s).", "locked_out")

    user = users_svc.get_by_login(identifier)
    if not user or not verify_password(user["password_hash"], body.password):
        auth_tokens.record_failure(identifier, ip)
        audit.log(user, "Failed Login", ip, f"Bad credentials for '{identifier[:64]}'", username=identifier[:64])
        raise http_error(401, "Invalid username or password.", "invalid_credentials")
    if user.get("is_banned"):
        audit.log(user, "Failed Login", ip, "Banned account attempted login")
        raise http_error(403, "This account is suspended.", "banned")
    if EMAIL_ENABLED and not user.get("is_verified"):
        raise http_error(403, "Please verify your email first. Check your inbox for the link.", "email_not_verified")

    auth_tokens.clear_failures(identifier, ip)
    if password_needs_rehash(user["password_hash"]):
        users_svc.set_password(user["id"], hash_password(body.password))
    audit.log(user, "Login", ip, "Password login")
    return sessions.issue(user, user_agent(request), ip)


def _google_identity(access_token: str) -> dict:
    if not GOOGLE_CLIENT_ID:
        raise http_error(400, "Google sign-in is not configured.", "google_disabled")
    try:
        info = httpx.get("https://oauth2.googleapis.com/tokeninfo", params={"access_token": access_token}, timeout=10)
        if info.status_code != 200:
            raise http_error(401, "Google sign-in failed. Please try again.", "google_invalid")
        claims = info.json()
        # The token must have been issued to *our* OAuth client, not any other app.
        if GOOGLE_CLIENT_ID not in (claims.get("aud"), claims.get("azp")):
            raise http_error(401, "Google token was not issued for this app.", "google_audience")
        if str(claims.get("email_verified")).lower() != "true" or not claims.get("email"):
            raise http_error(401, "Your Google account email is not verified.", "google_unverified")
        profile = {}
        try:
            resp = httpx.get("https://www.googleapis.com/oauth2/v3/userinfo",
                             headers={"Authorization": f"Bearer {access_token}"}, timeout=10)
            if resp.status_code == 200:
                profile = resp.json()
        except httpx.HTTPError:
            pass
        return {"email": claims["email"].lower(), "name": profile.get("name") or claims["email"].split("@")[0]}
    except httpx.HTTPError as exc:
        logger.error("Google verification error: %s", exc)
        raise http_error(502, "Could not reach Google. Please try again.", "google_unreachable")


@router.post("/auth/google")
def google_login(body: TokenRequest, request: Request, background: BackgroundTasks):
    ip = client_ip(request)
    identity = _google_identity(body.token)
    user = users_svc.get_by_email(identity["email"])
    if not user:
        username = users_svc.unique_username(identity["name"].replace(" ", ""))
        user = users_svc.create(username, identity["email"], hash_password(uuid.uuid4().hex + "Aa1!"),
                                verified=True, provider="google")
        audit.log(user, "Registration", ip, "Registered via Google")
        hub.emit_threadsafe("USER_CREATE", users_svc.public(user))
        background.add_task(email_service.send, identity["email"], "Welcome to Build Right Studios Pager",
                            email_templates.welcome_email(user["username"], FRONTEND_URL))
    else:
        if user.get("is_banned"):
            raise http_error(403, "This account is suspended.", "banned")
        if not user.get("is_verified"):
            users_svc.mark_verified(user["id"])  # Google has proven ownership of the address.
            user = users_svc.get(user["id"])
        audit.log(user, "Login", ip, "Google login")
    return sessions.issue(user, user_agent(request), ip)


@router.post("/auth/refresh")
def refresh(body: RefreshRequest, request: Request):
    ip, ua = client_ip(request), user_agent(request)
    try:
        return sessions.rotate(body.refresh_token, ua, ip)
    except AuthError as exc:
        if exc.code == "invalid_refresh":
            upgraded = sessions.upgrade_legacy(body.refresh_token, ua, ip)
            if upgraded:
                return upgraded
        raise http_error(exc.status, exc.message, exc.code)


@router.post("/auth/logout")
def logout(request: Request, user: Principal = Depends(current_user)):
    sessions.revoke(user.session_id, "logout")
    audit.log(user, "Logout", client_ip(request), "Signed out")
    return {"ok": True}


@router.get("/auth/sessions")
def list_sessions(user: Principal = Depends(current_user)):
    return {"sessions": sessions.list_for_user(user.id, user.session_id)}


@router.delete("/auth/sessions/{session_id}")
def revoke_session(session_id: str, request: Request, user: Principal = Depends(current_user)):
    owned = {s["id"] for s in sessions.list_for_user(user.id)}
    if session_id not in owned:
        raise http_error(404, "Session not found.", "not_found")
    sessions.revoke(session_id, "revoked_by_user")
    audit.log(user, "Session Revoked", client_ip(request), f"Signed out session {session_id[:8]}")
    return {"ok": True}


@router.post("/auth/sessions/revoke-others")
def revoke_other_sessions(request: Request, user: Principal = Depends(current_user)):
    count = sessions.revoke_all(user.id, except_session=user.session_id, reason="revoked_by_user")
    audit.log(user, "Session Revoked", client_ip(request), f"Signed out {count} other session(s)")
    return {"revoked": count}


def _send_reset(user: dict):
    token = auth_tokens.create(user["id"], auth_tokens.RESET_PASSWORD)
    url = _frontend(f"/reset-password?token={token}")
    email_service.send(user["email"], "Reset your password - Build Right Studios Pager",
                       email_templates.password_reset_email(user["username"], url))


@router.post("/auth/forgot-password")
def forgot_password(body: EmailRequest, request: Request, background: BackgroundTasks):
    if not EMAIL_ENABLED:
        raise http_error(503, "Password reset email is not configured on this server. Ask a supervisor.", "email_disabled")
    user = users_svc.get_by_email(body.email.strip())
    if user and not user.get("is_banned"):
        background.add_task(_send_reset, user)
        audit.log(user, "Password Reset Requested", client_ip(request), "Reset link emailed")
    return {"message": "If that email is registered, a reset link is on its way."}


@router.post("/auth/reset-password")
def reset_password(body: ResetPasswordRequest, request: Request):
    problem = password_problem(body.new_password)
    if problem:
        raise http_error(400, problem, "weak_password")
    user_id = auth_tokens.consume(body.token, auth_tokens.RESET_PASSWORD)
    if not user_id:
        raise http_error(400, "This reset link is invalid or has expired.", "invalid_token")
    users_svc.set_password(user_id, hash_password(body.new_password))
    users_svc.mark_verified(user_id)
    sessions.revoke_all(user_id, reason="password_reset")
    user = users_svc.get(user_id)
    audit.log(user, "Password Change", client_ip(request), "Password reset via email link")
    return {"message": "Password updated. You can sign in now."}


@router.post("/auth/change-password")
def change_password(body: ChangePasswordRequest, request: Request, user: Principal = Depends(current_user)):
    if not verify_password(user["password_hash"], body.current_password):
        raise http_error(400, "Your current password is incorrect.", "invalid_credentials")
    problem = password_problem(body.new_password)
    if problem:
        raise http_error(400, problem, "weak_password")
    users_svc.set_password(user.id, hash_password(body.new_password))
    revoked = sessions.revoke_all(user.id, except_session=user.session_id, reason="password_changed")
    audit.log(user, "Password Change", client_ip(request), f"Password changed; {revoked} other session(s) signed out")
    return {"message": "Password changed.", "other_sessions_signed_out": revoked}
