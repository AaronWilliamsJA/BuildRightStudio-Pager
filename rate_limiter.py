import time
from collections import defaultdict
from typing import Dict, List, Optional
from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

class SlidingWindowLimiter:
    def __init__(self, limit: int, window_seconds: float):
        self.limit = limit
        self.window_seconds = window_seconds
        self.history: Dict[str, List[float]] = defaultdict(list)

    def is_allowed(self, key: str) -> bool:
        now = time.time()
        # Filter timestamps outside the window
        cutoff = now - self.window_seconds
        self.history[key] = [t for t in self.history[key] if t > cutoff]
        
        if len(self.history[key]) < self.limit:
            self.history[key].append(now)
            return True
        return False

# Initialize rate limiters
login_limiter = SlidingWindowLimiter(limit=5, window_seconds=15 * 60)
registration_limiter = SlidingWindowLimiter(limit=3, window_seconds=60 * 60)
password_reset_limiter = SlidingWindowLimiter(limit=3, window_seconds=60 * 60)
verification_email_limiter = SlidingWindowLimiter(limit=5, window_seconds=60 * 60)
ws_connection_limiter = SlidingWindowLimiter(limit=20, window_seconds=5 * 60)

# WebSocket message rate limiters (per user/connection)
messages_limiter = SlidingWindowLimiter(limit=30, window_seconds=60)
emergency_alerts_limiter = SlidingWindowLimiter(limit=5, window_seconds=60)
broadcast_alerts_limiter = SlidingWindowLimiter(limit=3, window_seconds=10 * 60)

class RateLimitMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        ip = request.client.host if request.client else "unknown"
        path = request.url.path
        method = request.method

        if path == "/login" and method == "POST":
            if not login_limiter.is_allowed(ip):
                from audit_logger import log_audit_event
                log_audit_event(None, "Rate Limit Violation", ip, f"Login rate limit exceeded for IP {ip}")
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Rate limit exceeded. 5 attempts per 15 minutes allowed."}
                )
        elif path == "/register" and method == "POST":
            if not registration_limiter.is_allowed(ip):
                from audit_logger import log_audit_event
                log_audit_event(None, "Rate Limit Violation", ip, f"Registration rate limit exceeded for IP {ip}")
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Rate limit exceeded. 3 registrations per hour allowed."}
                )
        elif path == "/auth/forgot-password" and method == "POST":
            if not password_reset_limiter.is_allowed(ip):
                from audit_logger import log_audit_event
                log_audit_event(None, "Rate Limit Violation", ip, f"Password reset rate limit exceeded for IP {ip}")
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Rate limit exceeded. 3 password reset requests per hour allowed."}
                )
        elif path == "/verify" and method == "GET":
            if not verification_email_limiter.is_allowed(ip):
                from audit_logger import log_audit_event
                log_audit_event(None, "Rate Limit Violation", ip, f"Email verification rate limit exceeded for IP {ip}")
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Rate limit exceeded. 5 verification checks per hour allowed."}
                )
        elif path == "/ws":
            if not ws_connection_limiter.is_allowed(ip):
                from audit_logger import log_audit_event
                log_audit_event(None, "Rate Limit Violation", ip, f"WebSocket connection rate limit exceeded for IP {ip}")
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Rate limit exceeded. 20 connections per 5 minutes allowed."}
                )

        return await call_next(request)
