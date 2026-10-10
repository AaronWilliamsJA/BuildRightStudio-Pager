"""Background loops: page escalation, daily digest, housekeeping.

All state is in Postgres, so after a Render free-tier sleep the loops simply
catch up on whatever became due while the instance was asleep.
"""
import asyncio
from datetime import datetime
from zoneinfo import ZoneInfo

from backend.core.config import EMAIL_ENABLED, logger
from backend.core.database import execute, fetch_value, run
from backend.core.hub import hub
from backend.services import digest, incidents as incidents_svc, notify, pages as pages_svc, sessions
from backend.services import settings_service
from backend.services import users as users_svc

ESCALATION_INTERVAL = 5


def _escalate_once() -> list:
    """Advance due pages and return work for the event loop: [(serialized, ring_ids, page, level, sender, recips)]."""
    work = []
    for page, widened in pages_svc.claim_due_escalations():
        data = pages_svc.serialize(page)
        sender = users_svc.get(page["sender_id"]) if page.get("sender_id") else None
        sender_name = (sender.get("display_name") or sender["username"]) if sender else "System"
        ring, recips = [], []
        if page["status"] == "active":
            acked = {a["user_id"] for a in data["acks"]}
            recips = [r for r in pages_svc.recipients(page) if str(r["id"]) not in acked]
            ring = [str(r["id"]) for r in recips]
            if page.get("incident_id"):
                with_event = incidents_svc.record_page(page["incident_id"], None, data["id"])
                hub.emit_threadsafe("INCIDENT_EVENT", incidents_svc.serialize_event(with_event))
        work.append((data, ring, page, page["escalation_level"], sender_name, recips, widened))
    return work


async def escalation_loop():
    logger.info("Escalation loop started")
    while True:
        try:
            for data, ring, page, level, sender_name, recips, widened in await run(_escalate_once):
                hub.emit("PAGE_UPDATE", data)
                if ring:
                    hub.emit("PAGE_RING", {"page_id": data["id"], "level": level, "widened": widened}, user_ids=ring)
                    hub.spawn(run(notify.deliver_page, page, sender_name, recips, escalation_level=level, sms=True))
                logger.info("Page %s escalated to level %s (status=%s, ringing %s)", data["id"][:8], level,
                            data["status"], len(ring))
        except Exception as exc:
            logger.error("Escalation loop error: %s", exc)
        await asyncio.sleep(ESCALATION_INTERVAL)


def _digest_tick():
    settings = settings_service.get_all(fresh=True)
    if not settings["daily_digest_enabled"] or not EMAIL_ENABLED:
        return
    tz = ZoneInfo(settings["digest_timezone"])
    now = datetime.now(tz)
    hour, minute = (int(x) for x in settings["daily_digest_time"].split(":"))
    if (now.hour, now.minute) < (hour, minute):
        return
    today = now.date().isoformat()
    if fetch_value("SELECT value FROM system_settings WHERE key = 'digest_last_sent'") == today:
        return
    # Claim the day first so a restart can't double-send.
    execute("INSERT INTO system_settings (key, value) VALUES ('digest_last_sent', %s) "
            "ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", (today,))
    logger.info("Sending daily digest for %s", today)
    digest.send_digest(settings["daily_digest_email"])


async def digest_loop():
    while True:
        try:
            await run(_digest_tick)
        except Exception as exc:
            logger.error("Digest loop error: %s", exc)
        await asyncio.sleep(60)


async def maintenance_loop():
    while True:
        try:
            await run(sessions.prune_expired)
            await run(pages_svc.expire_stale)
        except Exception as exc:
            logger.error("Maintenance loop error: %s", exc)
        await asyncio.sleep(3600)


def start_all() -> list:
    return [hub.spawn(escalation_loop()), hub.spawn(digest_loop()), hub.spawn(maintenance_loop())]
