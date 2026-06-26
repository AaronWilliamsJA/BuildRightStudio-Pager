import time
from datetime import datetime, date, timezone
from fastapi import APIRouter, Request
from backend.core.config import RESEND_API_KEY, logger
from backend.core.database import pool
from backend.services.system_service import get_system_resources
import backend.core.state as state

router = APIRouter()

@router.get("/")
@router.head("/")
async def root_endpoint():
    """Root endpoint for health checks"""
    return {"status": "healthy", "service": "pager-api"}

@router.get("/riot.txt")
@router.head("/riot.txt")
async def riot_verification():
    """Riot Games ownership verification"""
    from fastapi.responses import PlainTextResponse
    return PlainTextResponse("2a7f4824-7ebc-4d9c-8b52-fcf2512b5cd6")


@router.get("/api/public-status")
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
    active_users = len(state.active_connections)
    active_ws = sum(len(s) for s in state.active_connections.values())
    uptime = time.time() - state.START_TIME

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
            "messages_today": state.messages_sent_today,
            "alerts_today": state.alerts_sent_today
        },
        "timestamp": datetime.now(timezone.utc).isoformat()
    }

@router.get("/health")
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

@router.get("/metrics")
async def metrics_endpoint():
    """Return runtime performance and synchronization metrics"""
    # Check date reset
    today_str = date.today().isoformat()
    if today_str != state.current_date_str:
        state.messages_sent_today = 0
        state.alerts_sent_today = 0
        state.failed_logins = 0
        state.current_date_str = today_str
        
    active_users = len(state.active_connections)
    active_ws = sum(len(s) for s in state.active_connections.values())
    uptime = time.time() - state.START_TIME
    
    return {
        "active_users": active_users,
        "active_websocket_connections": active_ws,
        "messages_sent_today": state.messages_sent_today,
        "alerts_sent_today": state.alerts_sent_today,
        "failed_logins": state.failed_logins,
        "system_uptime_seconds": round(uptime, 2)
    }
