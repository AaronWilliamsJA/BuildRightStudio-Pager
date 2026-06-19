import os
import time
import logging
from dotenv import load_dotenv

# Setup structured logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s [%(levelname)s] %(message)s')
logger = logging.getLogger("pager-api")

# Load environment
load_dotenv()

REQUIRED_ENV_VARS = [
    "DATABASE_URL",
    "SECRET_KEY",
    "RESEND_API_KEY",
    "GOOGLE_CLIENT_ID",
    "ADMIN_CODE"
]

missing_vars = [var for var in REQUIRED_ENV_VARS if not os.environ.get(var)]
if missing_vars:
    logger.critical(f"Critical environment variables are missing! Startup aborted. Missing: {', '.join(missing_vars)}")
    raise RuntimeError(f"Missing critical environment variables: {', '.join(missing_vars)}")

SECRET_KEY = os.environ.get("SECRET_KEY")
DATABASE_URL = os.environ.get("DATABASE_URL")
RESEND_API_KEY = os.getenv("RESEND_API_KEY")
GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID")
ADMIN_CODE = os.getenv("ADMIN_CODE")
ALGORITHM = "HS256"
ENV = os.getenv("ENV", "development")

CORS_ORIGINS_STR = os.getenv("CORS_ORIGINS", "")
CORS_ORIGINS = [orig.strip() for orig in CORS_ORIGINS_STR.split(",") if orig.strip()]

# Startup validation for CORS
if not CORS_ORIGINS:
    logger.critical("CORS_ORIGINS environment variable is empty or not configured! Startup aborted.")
    raise RuntimeError("CORS_ORIGINS is empty or not configured. Set CORS_ORIGINS in your environment.")

logger.info(f"Loaded config successfully. Allowed CORS origins: {CORS_ORIGINS}")
