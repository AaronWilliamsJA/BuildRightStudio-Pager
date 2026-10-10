"""Build Right Studios Pager API (v2).

Run locally:   python app.py
Production:    uvicorn app:app --host 0.0.0.0 --port $PORT --proxy-headers --forwarded-allow-ips="*"
Keep a single worker: realtime state (presence, voice, sockets) lives in memory.
"""
import asyncio
import os
from contextlib import asynccontextmanager

import uvicorn
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.core.config import CORS_ORIGIN_REGEX, CORS_ORIGINS, IS_PRODUCTION, logger
from backend.core.database import close_pool, open_pool
from backend.core.hub import hub
from backend.core.migrations import run_migrations
from backend.core.ratelimit import RateLimitMiddleware
from backend.routes import admin, alerts, auth, gateway, public, users
from backend.services import scheduler


@asynccontextmanager
async def lifespan(_app: FastAPI):
    hub.bind_loop(asyncio.get_running_loop())
    await asyncio.to_thread(open_pool)
    await asyncio.to_thread(run_migrations)
    tasks = scheduler.start_all()
    logger.info("BRS Pager API ready")
    yield
    for task in tasks:
        task.cancel()
    await asyncio.to_thread(close_pool)


app = FastAPI(
    title="Build Right Studios Pager API",
    version="2.0.0",
    lifespan=lifespan,
    docs_url=None if IS_PRODUCTION else "/docs",
    redoc_url=None,
    openapi_url=None if IS_PRODUCTION else "/openapi.json",
)


class SecurityHeadersMiddleware:
    HEADERS = [
        (b"x-content-type-options", b"nosniff"),
        (b"x-frame-options", b"DENY"),
        (b"referrer-policy", b"no-referrer"),
        (b"permissions-policy", b"camera=(), microphone=(), geolocation=()"),
        (b"cross-origin-opener-policy", b"same-origin"),
        (b"cache-control", b"no-store"),
    ]

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def send_with_headers(message):
            if message["type"] == "http.response.start":
                headers = list(message.get("headers", []))
                existing = {k.lower() for k, _ in headers}
                headers += [(k, v) for k, v in self.HEADERS if k not in existing]
                if IS_PRODUCTION:
                    headers.append((b"strict-transport-security", b"max-age=31536000; includeSubDomains"))
                message["headers"] = headers
            await send(message)

        await self.app(scope, receive, send_with_headers)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_request: Request, exc: RequestValidationError):
    first = exc.errors()[0] if exc.errors() else {}
    field = ".".join(str(p) for p in first.get("loc", [])[1:]) or "request"
    return JSONResponse(status_code=422, content={"detail": {
        "code": "validation_error",
        "message": f"Invalid {field}: {first.get('msg', 'bad value')}",
    }})


# Middleware order: the last one added runs first. CORS must be outermost so
# preflight requests (and 429s) always carry CORS headers.
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(RateLimitMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_origin_regex=CORS_ORIGIN_REGEX,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
    max_age=600,
)

for module in (public, auth, users, alerts, admin, gateway):
    app.include_router(module.router)


if __name__ == "__main__":
    uvicorn.run("app:app", host="0.0.0.0", port=int(os.getenv("PORT", "8000")), reload=not IS_PRODUCTION,
                proxy_headers=True, forwarded_allow_ips="*")
