"""Web Push (VAPID) delivery. Blocking calls: run via database.run / to_thread."""
import json
from typing import Callable, Iterable

from backend.core.config import PUSH_ENABLED, VAPID_PRIVATE_KEY, VAPID_SUBJECT, logger
from backend.core.database import execute, fetch_all

try:
    from pywebpush import WebPushException, webpush
except ImportError:  # pragma: no cover
    webpush = None
    WebPushException = Exception


def save_subscription(user_id, endpoint: str, p256dh: str, auth: str, user_agent: str):
    execute(
        "INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent) VALUES (%s, %s, %s, %s, %s) "
        "ON CONFLICT (endpoint) DO UPDATE SET user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh, "
        "auth = EXCLUDED.auth, user_agent = EXCLUDED.user_agent, failures = 0",
        (str(user_id), endpoint, p256dh, auth, user_agent),
    )


def delete_subscription(user_id, endpoint: str):
    execute("DELETE FROM push_subscriptions WHERE user_id = %s AND endpoint = %s", (str(user_id), endpoint))


def count_for_user(user_id) -> int:
    rows = fetch_all("SELECT count(*) AS n FROM push_subscriptions WHERE user_id = %s", (str(user_id),))
    return rows[0]["n"] if rows else 0


def send_to_users(user_ids: Iterable, payload_for: Callable[[str], dict], *, ttl: int = 3600,
                  urgency: str = "high") -> int:
    """Send a push to every subscription of the given users. Returns deliveries."""
    if not PUSH_ENABLED or webpush is None:
        return 0
    ids = [str(u) for u in set(user_ids)]
    if not ids:
        return 0
    delivered = 0
    for sub in fetch_all("SELECT * FROM push_subscriptions WHERE user_id = ANY(%s::uuid[])", (ids,)):
        payload = json.dumps(payload_for(str(sub["user_id"])))
        try:
            webpush(
                subscription_info={"endpoint": sub["endpoint"], "keys": {"p256dh": sub["p256dh"], "auth": sub["auth"]}},
                data=payload,
                vapid_private_key=VAPID_PRIVATE_KEY,
                vapid_claims={"sub": VAPID_SUBJECT},
                ttl=ttl,
                headers={"Urgency": urgency},
                timeout=10,
            )
            delivered += 1
            execute("UPDATE push_subscriptions SET last_success_at = now(), failures = 0 WHERE id = %s", (sub["id"],))
        except WebPushException as exc:
            status = getattr(getattr(exc, "response", None), "status_code", None)
            if status in (404, 410):
                execute("DELETE FROM push_subscriptions WHERE id = %s", (sub["id"],))
            else:
                logger.warning("Push to %s failed (%s): %s", sub["user_id"], status, exc)
                execute("UPDATE push_subscriptions SET failures = failures + 1 WHERE id = %s", (sub["id"],))
                execute("DELETE FROM push_subscriptions WHERE id = %s AND failures > 20", (sub["id"],))
        except Exception as exc:  # network errors etc.
            logger.warning("Push delivery error for %s: %s", sub["user_id"], exc)
    return delivered
