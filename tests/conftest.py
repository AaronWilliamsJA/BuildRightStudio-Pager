"""Test harness: a real Postgres seeded with a v1-era schema, then the v2 app on top.

Set TEST_DATABASE_ADMIN_URL to an existing server (e.g. postgresql://postgres@localhost/postgres);
otherwise an embedded server from the `pgserver` package is started.
"""
import os
import sys
import tempfile
from pathlib import Path

import psycopg
import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

TEST_DB = "pager_test"


def _admin_url() -> str:
    url = os.getenv("TEST_DATABASE_ADMIN_URL")
    if url:
        return url
    import pgserver  # embedded Postgres for local runs
    data_dir = Path(os.getenv("PGSERVER_DATA", Path(tempfile.gettempdir()) / "brs-pager-pgdata"))
    server = pgserver.get_server(str(data_dir), cleanup_mode=None)
    return server.get_uri()


def _with_db(url: str, dbname: str) -> str:
    base, _, _ = url.rpartition("/")
    return f"{base}/{dbname}"


# v1 schema + data exactly as the old app created it (incl. sql_migrations.sql FKs).
V1_SETUP = """
CREATE TABLE users (username TEXT PRIMARY KEY, password_hash TEXT NOT NULL, email TEXT,
  role TEXT DEFAULT 'Field Responder', admin_code TEXT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
ALTER TABLE users ADD COLUMN is_verified BOOLEAN DEFAULT FALSE;
ALTER TABLE users ADD COLUMN verification_token TEXT;
CREATE TABLE messages (id SERIAL PRIMARY KEY, type TEXT, sender TEXT, role TEXT, target TEXT, content TEXT, timestamp TEXT);
CREATE TABLE refresh_tokens (token TEXT PRIMARY KEY, username TEXT NOT NULL REFERENCES users(username) ON DELETE CASCADE,
  expires_at TIMESTAMP NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE user_sessions (id UUID PRIMARY KEY, username TEXT NOT NULL REFERENCES users(username) ON DELETE CASCADE,
  user_agent TEXT, ip_address TEXT, last_active TIMESTAMP DEFAULT CURRENT_TIMESTAMP, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE login_attempts (username TEXT PRIMARY KEY REFERENCES users(username) ON DELETE CASCADE,
  attempts INTEGER DEFAULT 0, lockout_until TIMESTAMP);
CREATE TABLE audit_logs (id SERIAL PRIMARY KEY, user_id TEXT, username TEXT, timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  ip_address TEXT, action TEXT NOT NULL, details TEXT);
ALTER TABLE users ADD COLUMN is_banned BOOLEAN DEFAULT FALSE;
CREATE TABLE system_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
INSERT INTO system_settings VALUES ('daily_digest_enabled','true'),('daily_digest_time','18:00'),
  ('daily_digest_email','admin@buildrightstudios.com'),('emergency_alert_cooldown','5'),('broadcast_cooldown','5');
"""


@pytest.fixture(scope="session")
def database_url():
    admin = _admin_url()
    with psycopg.connect(admin, autocommit=True) as conn:
        conn.execute(f"DROP DATABASE IF EXISTS {TEST_DB} WITH (FORCE)")
        conn.execute(f"CREATE DATABASE {TEST_DB}")
    url = _with_db(admin, TEST_DB)

    from argon2 import PasswordHasher
    import jwt
    from datetime import datetime, timedelta, timezone

    ph = PasswordHasher()
    legacy_refresh = jwt.encode({"sub": "aaron", "type": "refresh", "exp": datetime.now(timezone.utc) + timedelta(days=5)},
                                "test-secret-key-that-is-long-enough-0123456789", algorithm="HS256")
    with psycopg.connect(url, autocommit=True) as conn:
        conn.execute(V1_SETUP)
        conn.execute("INSERT INTO users (username, password_hash, email, role, is_verified) VALUES "
                     "('aaron', %s, 'aaron@example.com', 'Supervisor', TRUE), "
                     "('bravo', %s, 'bravo@example.com', 'Field Responder', TRUE)",
                     (ph.hash("Legacy#Pass1"), ph.hash("Legacy#Pass2")))
        conn.execute("INSERT INTO messages (type, sender, role, content, timestamp) VALUES "
                     "('channel_msg', 'aaron', 'Supervisor', 'hello from v1', '2026-06-20T10:00:00+00:00'), "
                     "('channel_msg', 'ghost', 'Field Responder', 'from a deleted user', 'not-a-date')")
        conn.execute("INSERT INTO messages (type, sender, target, role, content, timestamp) VALUES "
                     "('dm', 'bravo', 'aaron', 'Field Responder', 'old dm', '2026-06-21T10:00:00+00:00')")
        conn.execute("INSERT INTO refresh_tokens (token, username, expires_at) VALUES (%s, 'aaron', now() + interval '5 days')",
                     (legacy_refresh,))
    os.environ["LEGACY_REFRESH_TOKEN"] = legacy_refresh
    return url


@pytest.fixture(scope="session")
def app(database_url):
    os.environ.update({
        "DATABASE_URL": database_url,
        "SECRET_KEY": "test-secret-key-that-is-long-enough-0123456789",
        "CORS_ORIGINS": "http://localhost:3000",
        "ENV": "test",
        "ADMIN_CODE": "letmein-admin",
        "FRONTEND_URL": "http://localhost:3000",
    })
    for key in ("RESEND_API_KEY", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "LIVEKIT_URL", "RENDER"):
        os.environ.pop(key, None)
    import app as app_module
    return app_module.app


@pytest.fixture(scope="session")
def client(app):
    from fastapi.testclient import TestClient
    with TestClient(app) as c:
        yield c


@pytest.fixture(autouse=True)
def reset_limiters():
    from backend.core import ratelimit
    limiters = list(ratelimit.HTTP_RULES.values()) + [
        ratelimit.WS_HANDSHAKE_LIMITER, ratelimit.MESSAGE_LIMITER, ratelimit.MESSAGE_BURST_LIMITER,
        ratelimit.TYPING_LIMITER, ratelimit.STATUS_LIMITER, ratelimit.VOICE_STATE_LIMITER,
        ratelimit.EMERGENCY_LIMITER, ratelimit.BROADCAST_LIMITER,
    ]
    for limiter in limiters:
        limiter.history.clear()
    from backend.services import pages
    pages._last_page_at.clear()
    yield


@pytest.fixture
def db(database_url):
    with psycopg.connect(database_url, autocommit=True) as conn:
        yield conn
