"""Unauthenticated endpoints: health checks, public status, ownership files."""
from datetime import datetime, timezone

from fastapi import APIRouter
from fastapi.responses import PlainTextResponse

from backend.core import config
from backend.services import system_service

router = APIRouter()


@router.get("/")
@router.head("/")
def root():
    return {"status": "healthy", "service": "brs-pager-api", "version": "2.0.0"}


@router.get("/health")
@router.head("/health")
def health():
    """Cheap liveness probe. Point an uptime pinger here to keep a free Render instance awake."""
    latency = system_service.db_latency_ms()
    return {
        "status": "healthy" if latency is not None else "degraded",
        "database": "connected" if latency is not None else "disconnected",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/api/public-status")
def public_status():
    latency = system_service.db_latency_ms()
    live = system_service.live_counts()
    try:
        today = system_service.today_counts()
    except Exception:
        today = {"messages": 0, "pages": 0}
    return {
        "status": "healthy" if latency is not None else "degraded",
        "services": {
            "api": "healthy",
            "database": "connected" if latency is not None else "disconnected",
            "websocket": "running",
            "email": "ready" if config.EMAIL_ENABLED else "not_configured",
            "push": "ready" if config.PUSH_ENABLED else "not_configured",
            "voice": "ready" if config.VOICE_ENABLED else "not_configured",
        },
        "resources": system_service.resources(),
        "metrics": {
            "uptime_seconds": system_service.uptime_seconds(),
            "database_latency_ms": latency,
            "active_nodes": live["online_users"],
            "active_connections": live["connections"],
            "messages_today": today["messages"],
            "alerts_today": today["pages"],
        },
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/riot.txt", response_class=PlainTextResponse)
@router.head("/riot.txt", response_class=PlainTextResponse)
def riot_verification():
    """Riot Games ownership verification."""
    return "2a7f4824-7ebc-4d9c-8b52-fcf2512b5cd6"
