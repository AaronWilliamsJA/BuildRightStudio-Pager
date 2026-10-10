"""Out-of-app alert delivery: web push, Discord/Telegram webhooks and SMS.

Everything here is blocking network I/O and best-effort; callers run it in a
worker thread so the event loop never waits on a third-party API.
"""
from datetime import timedelta
from typing import Iterable, Optional

import httpx

from backend.core import config
from backend.core.config import logger
from backend.core.security import create_scoped_token
from backend.services import push

KIND_LABEL = {"emergency": "EMERGENCY PAGE", "broadcast": "BROADCAST", "incident": "INCIDENT PAGE"}


# ------------------------------------------------------------------ SMS
def send_sms(to: str, body: str) -> bool:
    if not config.SMS_ENABLED or not to:
        return False
    body = body[:300]
    if config.SMS_PROVIDER == "console":
        logger.info("[SMS console] to=%s body=%s", to, body)
        return True
    if config.SMS_PROVIDER == "twilio":
        try:
            resp = httpx.post(
                f"https://api.twilio.com/2010-04-01/Accounts/{config.TWILIO_ACCOUNT_SID}/Messages.json",
                auth=(config.TWILIO_ACCOUNT_SID, config.TWILIO_AUTH_TOKEN),
                data={"From": config.TWILIO_FROM_NUMBER, "To": to, "Body": body},
                timeout=15,
            )
            if resp.status_code >= 300:
                logger.error("Twilio SMS to %s failed: %s %s", to, resp.status_code, resp.text[:200])
                return False
            return True
        except httpx.HTTPError as exc:
            logger.error("Twilio SMS error: %s", exc)
    return False


# ------------------------------------------------------------------ webhooks
def send_webhooks(text: str):
    if config.DISCORD_WEBHOOK_URL:
        try:
            httpx.post(config.DISCORD_WEBHOOK_URL, json={"content": text[:1900], "allowed_mentions": {"parse": []}},
                       timeout=10)
        except httpx.HTTPError as exc:
            logger.warning("Discord webhook failed: %s", exc)
    if config.TELEGRAM_BOT_TOKEN and config.TELEGRAM_CHAT_ID:
        try:
            httpx.post(f"https://api.telegram.org/bot{config.TELEGRAM_BOT_TOKEN}/sendMessage",
                       json={"chat_id": config.TELEGRAM_CHAT_ID, "text": text[:4000]}, timeout=10)
        except httpx.HTTPError as exc:
            logger.warning("Telegram webhook failed: %s", exc)


# ------------------------------------------------------------------ pages
def deliver_page(page: dict, sender_name: str, recipients: Iterable[dict], *, escalation_level: int = 0,
                 sms: bool = False):
    recipients = [r for r in recipients if r]
    label = KIND_LABEL.get(page["kind"], "PAGE")
    prefix = f"[Escalation {escalation_level}] " if escalation_level else ""
    title = f"{prefix}{label} from {sender_name}"
    body = page["message"]

    def payload_for(user_id: str) -> dict:
        ack_token = create_scoped_token("page_ack", {"sub": user_id, "pid": str(page["id"])}, timedelta(hours=6))
        return {
            "type": "page",
            "page_id": str(page["id"]),
            "kind": page["kind"],
            "title": title,
            "body": body,
            "ack_token": ack_token,
            "ack_url": f"{config.BACKEND_PUBLIC_URL}/pages/ack-token" if config.BACKEND_PUBLIC_URL else None,
            "path": "/app/alerts",
            "level": escalation_level,
        }

    push.send_to_users([r["id"] for r in recipients], payload_for, ttl=3600, urgency="high")
    send_webhooks(f"🚨 {title}: {body}\n{config.FRONTEND_URL}/#/app/alerts")
    if sms:
        for r in recipients:
            if r.get("sms_alerts") and r.get("phone"):
                send_sms(r["phone"], f"{title}: {body} Open: {config.FRONTEND_URL}")


def deliver_dm(recipient_id: str, sender_name: str, content: str, sender_id: str):
    push.send_to_users([recipient_id], lambda _uid: {
        "type": "dm",
        "title": f"{sender_name}",
        "body": content[:180],
        "path": f"/app/dm/{sender_id}",
        "tag": f"dm-{sender_id}",
    }, ttl=600, urgency="normal")


def deliver_test(user_id: str) -> int:
    return push.send_to_users([user_id], lambda _uid: {
        "type": "test",
        "title": "Notifications are on",
        "body": "This device will receive pages even when the app is closed.",
        "path": "/app",
    }, ttl=120, urgency="normal")


def summary_for_incident(incident: dict, sender_name: Optional[str]) -> str:
    return f"[{incident['priority'].upper()}] {incident['title']}" + (f" (by {sender_name})" if sender_name else "")
