"""Transactional email via the Resend HTTP API."""
import httpx

from backend.core.config import EMAIL_ENABLED, EMAIL_FROM, RESEND_API_KEY, logger

RESEND_URL = "https://api.resend.com/emails"


def send(to: str, subject: str, html: str) -> bool:
    if not EMAIL_ENABLED:
        logger.info("Email disabled (no RESEND_API_KEY); skipped '%s' to %s", subject, to)
        return False
    if not to or to.endswith(".local"):
        return False
    try:
        response = httpx.post(
            RESEND_URL,
            headers={"Authorization": f"Bearer {RESEND_API_KEY}"},
            json={"from": EMAIL_FROM, "to": [to], "subject": subject, "html": html},
            timeout=15,
        )
        if response.status_code >= 300:
            logger.error("Resend rejected '%s' to %s: %s %s", subject, to, response.status_code, response.text[:300])
            return False
        logger.info("Email '%s' sent to %s", subject, to)
        return True
    except httpx.HTTPError as exc:
        logger.error("Failed to send email '%s' to %s: %s", subject, to, exc)
        return False
