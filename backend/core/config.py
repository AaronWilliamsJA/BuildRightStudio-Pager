"""Runtime configuration.

Only DATABASE_URL, SECRET_KEY and CORS_ORIGINS are required. Every other
integration (email, Google login, push, voice, SMS, webhooks) is optional and
switches itself off cleanly when its variables are missing, so a deploy never
crashes because a new feature has not been configured yet.
"""
import os
import logging
from dotenv import load_dotenv

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("pager-api")

load_dotenv()


def _env(name: str, default=None):
    value = os.getenv(name)
    if value is None:
        return default
    value = value.strip()
    return value if value else default


def _env_int(name: str, default: int) -> int:
    try:
        return int(_env(name, default))
    except (TypeError, ValueError):
        logger.warning("Invalid integer for %s, using default %s", name, default)
        return default


def _env_bool(name: str, default: bool) -> bool:
    value = _env(name)
    if value is None:
        return default
    return value.lower() in ("1", "true", "yes", "on")


def _env_list(name: str) -> list:
    return [item.strip().rstrip("/") for item in (_env(name, "") or "").split(",") if item.strip()]


missing = [name for name in ("DATABASE_URL", "SECRET_KEY", "CORS_ORIGINS") if not _env(name)]
if missing:
    logger.critical("Missing required environment variables: %s", ", ".join(missing))
    raise RuntimeError(f"Missing required environment variables: {', '.join(missing)}")

DATABASE_URL = _env("DATABASE_URL")
SECRET_KEY = _env("SECRET_KEY")
if len(SECRET_KEY) < 32:
    logger.warning("SECRET_KEY is shorter than 32 characters. Use a long random value in production.")

ENV = _env("ENV", "production" if _env("RENDER") else "development")
IS_PRODUCTION = ENV == "production"

CORS_ORIGINS = _env_list("CORS_ORIGINS")
# Optional regex for preview deployments, e.g. https://brs-pager-.*\.vercel\.app
CORS_ORIGIN_REGEX = _env("CORS_ORIGIN_REGEX")

# Public URLs used in emails and redirects.
FRONTEND_URL = (_env("FRONTEND_URL") or next((o for o in CORS_ORIGINS if o.startswith("https://")), None)
                or (CORS_ORIGINS[0] if CORS_ORIGINS else "http://localhost:3000")).rstrip("/")
BACKEND_PUBLIC_URL = (_env("BACKEND_PUBLIC_URL") or _env("RENDER_EXTERNAL_URL") or "").rstrip("/")

# Trust X-Forwarded-For / CF-Connecting-IP (Render sits behind a proxy).
TRUST_PROXY = _env_bool("TRUST_PROXY", bool(_env("RENDER")))

# Sessions
ALGORITHM = "HS256"
ACCESS_TOKEN_MINUTES = _env_int("ACCESS_TOKEN_MINUTES", 120)
REFRESH_TOKEN_DAYS = _env_int("REFRESH_TOKEN_DAYS", 30)

# Database pool
DB_POOL_MIN = _env_int("DB_POOL_MIN", 1)
DB_POOL_MAX = _env_int("DB_POOL_MAX", 10)

# Registration
ADMIN_CODE = _env("ADMIN_CODE")
GOOGLE_CLIENT_ID = _env("GOOGLE_CLIENT_ID")

# Email (Resend)
RESEND_API_KEY = _env("RESEND_API_KEY")
EMAIL_FROM = _env("EMAIL_FROM", "Build Right Studios <welcome@daddymommyfinger.xyz>")
EMAIL_ENABLED = bool(RESEND_API_KEY)

# Web push (VAPID). Generate keys with: python scripts/generate_vapid_keys.py
VAPID_PUBLIC_KEY = _env("VAPID_PUBLIC_KEY")
VAPID_PRIVATE_KEY = _env("VAPID_PRIVATE_KEY")
VAPID_SUBJECT = _env("VAPID_SUBJECT", "mailto:admin@buildrightstudios.com")
PUSH_ENABLED = bool(VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY)

# Voice (LiveKit Cloud)
LIVEKIT_URL = _env("LIVEKIT_URL")
LIVEKIT_API_KEY = _env("LIVEKIT_API_KEY")
LIVEKIT_API_SECRET = _env("LIVEKIT_API_SECRET")
VOICE_ENABLED = bool(LIVEKIT_URL and LIVEKIT_API_KEY and LIVEKIT_API_SECRET)

# Alert fallbacks
DISCORD_WEBHOOK_URL = _env("DISCORD_WEBHOOK_URL")
TELEGRAM_BOT_TOKEN = _env("TELEGRAM_BOT_TOKEN")
TELEGRAM_CHAT_ID = _env("TELEGRAM_CHAT_ID")

# SMS (pluggable): "twilio" or "console". Anything else disables SMS.
SMS_PROVIDER = (_env("SMS_PROVIDER", "") or "").lower()
TWILIO_ACCOUNT_SID = _env("TWILIO_ACCOUNT_SID")
TWILIO_AUTH_TOKEN = _env("TWILIO_AUTH_TOKEN")
TWILIO_FROM_NUMBER = _env("TWILIO_FROM_NUMBER")
SMS_ENABLED = SMS_PROVIDER == "console" or (
    SMS_PROVIDER == "twilio" and bool(TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN and TWILIO_FROM_NUMBER)
)

ADMIN_ROLES = ("Supervisor", "Radio Operator", "Command Staff")
ALL_ROLES = ("Field Responder",) + ADMIN_ROLES

logger.info(
    "Config loaded (env=%s). CORS origins: %s | email=%s push=%s voice=%s sms=%s",
    ENV, CORS_ORIGINS, EMAIL_ENABLED, PUSH_ENABLED, VOICE_ENABLED, SMS_ENABLED or False,
)
