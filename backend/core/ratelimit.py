"""Sliding-window rate limiting for HTTP routes, WebSocket handshakes and gateway ops."""
import json
import time
from collections import deque
from typing import Deque, Dict

from backend.core.net import client_ip_from_scope


class SlidingWindowLimiter:
    def __init__(self, limit: int, window_seconds: float):
        self.limit = limit
        self.window = window_seconds
        self.history: Dict[str, Deque[float]] = {}
        self._last_prune = time.monotonic()

    def hit(self, key: str) -> float:
        """Record a hit. Returns 0 if allowed, otherwise seconds until the next slot frees up."""
        now = time.monotonic()
        bucket = self.history.setdefault(key, deque())
        cutoff = now - self.window
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()
        if len(bucket) >= self.limit:
            return max(0.0, bucket[0] + self.window - now)
        bucket.append(now)
        self._maybe_prune(now)
        return 0.0

    def allowed(self, key: str) -> bool:
        return self.hit(key) == 0.0

    def _maybe_prune(self, now: float):
        if now - self._last_prune < 300:
            return
        self._last_prune = now
        cutoff = now - self.window
        for key in [k for k, b in self.history.items() if not b or b[-1] <= cutoff]:
            self.history.pop(key, None)


# HTTP limits per client IP: (method, path) -> limiter
HTTP_RULES = {
    ("POST", "/auth/login"): SlidingWindowLimiter(10, 5 * 60),
    ("POST", "/login"): SlidingWindowLimiter(10, 5 * 60),
    ("POST", "/auth/register"): SlidingWindowLimiter(10, 60 * 60),
    ("POST", "/register"): SlidingWindowLimiter(10, 60 * 60),
    ("POST", "/auth/google"): SlidingWindowLimiter(20, 5 * 60),
    ("POST", "/auth/forgot-password"): SlidingWindowLimiter(5, 60 * 60),
    ("POST", "/auth/reset-password"): SlidingWindowLimiter(10, 60 * 60),
    ("POST", "/auth/resend-verification"): SlidingWindowLimiter(5, 60 * 60),
    ("GET", "/verify"): SlidingWindowLimiter(20, 60 * 60),
    ("POST", "/auth/refresh"): SlidingWindowLimiter(60, 5 * 60),
    ("POST", "/pages/ack-token"): SlidingWindowLimiter(60, 5 * 60),
}
WS_HANDSHAKE_LIMITER = SlidingWindowLimiter(40, 5 * 60)

# Gateway limits per user
MESSAGE_LIMITER = SlidingWindowLimiter(30, 60)
MESSAGE_BURST_LIMITER = SlidingWindowLimiter(6, 4)
TYPING_LIMITER = SlidingWindowLimiter(40, 60)
STATUS_LIMITER = SlidingWindowLimiter(15, 60)
VOICE_STATE_LIMITER = SlidingWindowLimiter(40, 60)

# Paging limits per user (on top of the admin-configurable cooldowns)
EMERGENCY_LIMITER = SlidingWindowLimiter(5, 60)
BROADCAST_LIMITER = SlidingWindowLimiter(3, 10 * 60)


class RateLimitMiddleware:
    """Pure ASGI middleware so it also sees WebSocket handshakes."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http":
            limiter = HTTP_RULES.get((scope["method"], scope["path"]))
            if limiter:
                wait = limiter.hit(client_ip_from_scope(scope))
                if wait:
                    body = json.dumps({"detail": {"code": "rate_limited",
                                                  "message": "Too many requests. Please slow down and try again shortly."}}).encode()
                    await send({
                        "type": "http.response.start",
                        "status": 429,
                        "headers": [
                            (b"content-type", b"application/json"),
                            (b"retry-after", str(int(wait) + 1).encode()),
                        ],
                    })
                    await send({"type": "http.response.body", "body": body})
                    return
        elif scope["type"] == "websocket" and scope["path"] == "/ws":
            if WS_HANDSHAKE_LIMITER.hit(client_ip_from_scope(scope)):
                await send({"type": "websocket.close", "code": 1013})
                return
        await self.app(scope, receive, send)
