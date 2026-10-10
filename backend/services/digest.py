"""Daily digest email."""
from datetime import datetime
from zoneinfo import ZoneInfo

from backend.core.config import FRONTEND_URL
from backend.core.database import fetch_all
from backend.services import email_service, email_templates, settings_service, system_service


def send_digest(email_address: str) -> bool:
    tz = ZoneInfo(settings_service.get("digest_timezone"))
    counts = system_service.today_counts()
    live = system_service.live_counts()
    stats = {
        "Online now": live["online_users"],
        "Messages today": counts["messages"],
        "Pages today": counts["pages"],
        "Open incidents": counts["open_incidents"],
        "Failed logins 24h": counts["failed_logins"],
    }
    logs = []
    for row in fetch_all("SELECT username, timestamp, action, details FROM audit_logs ORDER BY id DESC LIMIT 20"):
        ts = row["timestamp"]
        logs.append({
            "username": row["username"],
            "timestamp": ts.strftime("%H:%M") if ts else "",
            "action": row["action"],
            "details": row["details"],
        })
    date_str = datetime.now(tz).strftime("%d %B %Y")
    return email_service.send(email_address, f"BRS Pager daily digest: {date_str}",
                              email_templates.digest_email(date_str, stats, logs, FRONTEND_URL))
