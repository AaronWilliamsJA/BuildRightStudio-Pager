"""Host resource metrics and aggregate stats."""
import time
from datetime import datetime, time as dt_time, timedelta
from zoneinfo import ZoneInfo

from backend.core.database import fetch_all, fetch_one
from backend.core.hub import START_TIME, hub
from backend.services import settings_service

try:
    import psutil
    psutil.cpu_percent(interval=None)  # prime the counter so later calls return a real delta
except Exception:  # pragma: no cover
    psutil = None


def resources() -> dict:
    if psutil is None:
        return {"cpu": None, "memory": None, "disk": None}
    try:
        disk = psutil.disk_usage("/").percent
    except Exception:
        disk = None
    return {
        "cpu": round(psutil.cpu_percent(interval=None), 1),
        "memory": round(psutil.virtual_memory().percent, 1),
        "disk": disk,
    }


def db_latency_ms():
    started = time.perf_counter()
    try:
        fetch_one("SELECT 1 AS ok")
        return round((time.perf_counter() - started) * 1000, 1)
    except Exception:
        return None


def uptime_seconds() -> float:
    return round(time.time() - START_TIME, 1)


def _local_midnight(tz: ZoneInfo, days_ago: int = 0) -> datetime:
    day = datetime.now(tz).date() - timedelta(days=days_ago)
    return datetime.combine(day, dt_time.min, tzinfo=tz)


def today_counts() -> dict:
    tz = ZoneInfo(settings_service.get("digest_timezone"))
    start = _local_midnight(tz)
    row = fetch_one(
        """
        SELECT
          (SELECT count(*) FROM messages WHERE created_at >= %(start)s) AS messages,
          (SELECT count(*) FROM pages WHERE created_at >= %(start)s) AS pages,
          (SELECT count(*) FROM incidents WHERE status <> 'resolved') AS open_incidents,
          (SELECT count(*) FROM audit_logs WHERE action = 'Failed Login'
             AND timestamp > (now() AT TIME ZONE 'UTC') - interval '24 hours') AS failed_logins,
          (SELECT count(*) FROM users) AS users
        """,
        {"start": start},
    )
    return {k: int(v) for k, v in row.items()}


def daily_series(days: int = 7) -> list:
    tz = ZoneInfo(settings_service.get("digest_timezone"))
    starts = [_local_midnight(tz, days_ago) for days_ago in range(days - 1, -1, -1)]
    ends = starts[1:] + [_local_midnight(tz) + timedelta(days=1)]
    rows = fetch_all(
        """
        SELECT d.day,
          (SELECT count(*) FROM messages m WHERE m.created_at >= d.s AND m.created_at < d.e) AS messages,
          (SELECT count(*) FROM pages p WHERE p.created_at >= d.s AND p.created_at < d.e) AS pages
        FROM unnest(%s::date[], %s::timestamptz[], %s::timestamptz[]) AS d(day, s, e)
        ORDER BY d.day
        """,
        ([s.date() for s in starts], starts, ends),
    )
    return [{"day": r["day"].isoformat(), "messages": int(r["messages"]), "pages": int(r["pages"])} for r in rows]


def live_counts() -> dict:
    return {"online_users": len(hub.online_user_ids()), "connections": hub.connection_count(),
            "in_voice": len(hub.voice_states)}
