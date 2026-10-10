"""Versioned, non-destructive schema migrations.

Each migration runs once, inside its own transaction, guarded by a Postgres
advisory lock so two booting instances never migrate at the same time.
Existing v1 data (username-keyed users, messages, audit logs, settings) is
preserved and upgraded in place.
"""
from backend.core.config import logger
from backend.core.database import pool

MIGRATION_LOCK_ID = 727_274_001

# --- 1: the v1 schema, recreated idempotently so fresh databases match old ones ---
V1_BASELINE = """
CREATE TABLE IF NOT EXISTS users (
    username TEXT PRIMARY KEY,
    password_hash TEXT NOT NULL,
    email TEXT,
    role TEXT DEFAULT 'Field Responder',
    admin_code TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_verified BOOLEAN DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS verification_token TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_banned BOOLEAN DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS messages (
    id SERIAL PRIMARY KEY,
    type TEXT,
    sender TEXT,
    role TEXT,
    target TEXT,
    content TEXT,
    timestamp TEXT
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
    token TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id SERIAL PRIMARY KEY,
    user_id TEXT,
    username TEXT,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    ip_address TEXT,
    action TEXT NOT NULL,
    details TEXT
);

CREATE TABLE IF NOT EXISTS system_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
"""

# --- 2: v2 identity model, sessions, messaging, alerting, incidents, voice ---
V2_SCHEMA = r"""
-- Stable user ids so usernames can change without breaking history.
ALTER TABLE users ADD COLUMN IF NOT EXISTS id UUID;
UPDATE users SET id = gen_random_uuid() WHERE id IS NULL;
ALTER TABLE users ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE users ALTER COLUMN id SET NOT NULL;
ALTER TABLE users ALTER COLUMN username SET NOT NULL;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_pkey CASCADE;
ALTER TABLE users ADD CONSTRAINT users_pkey PRIMARY KEY (id);
CREATE UNIQUE INDEX IF NOT EXISTS users_username_key ON users (username);
CREATE INDEX IF NOT EXISTS users_username_lower_idx ON users (lower(username));
CREATE INDEX IF NOT EXISTS users_email_lower_idx ON users (lower(email));

ALTER TABLE users ADD COLUMN IF NOT EXISTS display_name TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'available';
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS sms_alerts BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS username_changed_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_provider TEXT NOT NULL DEFAULT 'local';
UPDATE users SET role = 'Field Responder' WHERE role IS NULL OR btrim(role) = '';
UPDATE users SET is_banned = FALSE WHERE is_banned IS NULL;
UPDATE users SET is_verified = FALSE WHERE is_verified IS NULL;

-- Text + voice channels.
CREATE TABLE IF NOT EXISTS channels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('text', 'voice')),
    topic TEXT,
    position INT NOT NULL DEFAULT 0,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO channels (name, kind, topic, position, is_default)
SELECT 'general', 'text', 'Team-wide chat and dispatch traffic', 0, TRUE
WHERE NOT EXISTS (SELECT 1 FROM channels WHERE kind = 'text');
INSERT INTO channels (name, kind, position)
SELECT v.name, 'voice', v.position FROM (VALUES ('Lounge', 0), ('Ops Net', 1)) AS v(name, position)
WHERE NOT EXISTS (SELECT 1 FROM channels WHERE kind = 'voice');

-- Messages now reference users and channels by id.
ALTER TABLE messages ADD COLUMN IF NOT EXISTS sender_id UUID;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS recipient_id UUID;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS channel_id UUID;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS edited_at TIMESTAMPTZ;
ALTER TABLE messages ALTER COLUMN created_at SET DEFAULT now();

UPDATE messages m SET sender_id = u.id FROM users u
WHERE m.sender_id IS NULL AND m.sender = u.username;
UPDATE messages m SET recipient_id = u.id FROM users u
WHERE m.recipient_id IS NULL AND m.type = 'dm' AND m.target = u.username;
UPDATE messages SET channel_id = (SELECT id FROM channels WHERE kind = 'text' AND is_default LIMIT 1)
WHERE channel_id IS NULL AND (type = 'channel_msg' OR type IS NULL);

CREATE OR REPLACE FUNCTION pg_temp.try_ts(t TEXT) RETURNS TIMESTAMPTZ AS $$
BEGIN
    RETURN t::timestamptz;
EXCEPTION WHEN others THEN
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;
UPDATE messages SET created_at = COALESCE(pg_temp.try_ts(timestamp), now()) WHERE created_at IS NULL;

CREATE INDEX IF NOT EXISTS messages_channel_idx ON messages (channel_id, id DESC) WHERE type = 'channel_msg';
CREATE INDEX IF NOT EXISTS messages_dm_pair_idx
    ON messages (LEAST(sender_id, recipient_id), GREATEST(sender_id, recipient_id), id DESC) WHERE type = 'dm';
CREATE INDEX IF NOT EXISTS messages_recipient_idx ON messages (recipient_id, sender_id, id) WHERE type = 'dm';

CREATE TABLE IF NOT EXISTS dm_reads (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    peer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    last_read_id BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, peer_id)
);
-- Existing DMs start out read, so nobody gets a wall of old "unread" badges.
INSERT INTO dm_reads (user_id, peer_id, last_read_id)
SELECT recipient_id, sender_id, max(id) FROM messages
WHERE type = 'dm' AND recipient_id IS NOT NULL AND sender_id IS NOT NULL AND recipient_id <> sender_id
GROUP BY recipient_id, sender_id
ON CONFLICT DO NOTHING;

-- Discord-style rotating refresh sessions.
CREATE TABLE IF NOT EXISTS auth_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    refresh_hash TEXT NOT NULL UNIQUE,
    previous_hash TEXT,
    rotated_at TIMESTAMPTZ,
    user_agent TEXT,
    ip_address TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_used_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    revoke_reason TEXT
);
CREATE INDEX IF NOT EXISTS auth_sessions_user_idx ON auth_sessions (user_id);
CREATE INDEX IF NOT EXISTS auth_sessions_previous_idx ON auth_sessions (previous_hash);

-- One-time tokens (email verification, password reset), stored hashed.
CREATE TABLE IF NOT EXISTS user_tokens (
    token_hash TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    purpose TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS user_tokens_user_idx ON user_tokens (user_id, purpose);

-- Login throttling keyed by username + IP (no global account lockout DoS).
CREATE TABLE IF NOT EXISTS auth_throttle (
    key TEXT PRIMARY KEY,
    failures INT NOT NULL DEFAULT 0,
    locked_until TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL UNIQUE,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_success_at TIMESTAMPTZ,
    failures INT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON push_subscriptions (user_id);

CREATE TABLE IF NOT EXISTS incidents (
    id BIGSERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('critical', 'high', 'medium', 'low')),
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'in_progress', 'resolved')),
    location TEXT,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    assignee_ids UUID[] NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    acknowledged_at TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS incidents_status_idx ON incidents (status, id DESC);

CREATE TABLE IF NOT EXISTS incident_events (
    id BIGSERIAL PRIMARY KEY,
    incident_id BIGINT NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    kind TEXT NOT NULL,
    body TEXT,
    data JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS incident_events_incident_idx ON incident_events (incident_id, id);

CREATE TABLE IF NOT EXISTS pages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    kind TEXT NOT NULL CHECK (kind IN ('emergency', 'broadcast', 'incident')),
    sender_id UUID REFERENCES users(id) ON DELETE SET NULL,
    message TEXT NOT NULL,
    target_ids UUID[] NOT NULL DEFAULT '{}',
    incident_id BIGINT REFERENCES incidents(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'acknowledged', 'resolved', 'unanswered')),
    escalation_level INT NOT NULL DEFAULT 0,
    next_escalation_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    acknowledged_at TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ,
    resolved_by UUID REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS pages_status_idx ON pages (status, next_escalation_at);
CREATE INDEX IF NOT EXISTS pages_created_idx ON pages (created_at DESC);

CREATE TABLE IF NOT EXISTS page_acks (
    page_id UUID NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    acked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (page_id, user_id)
);

ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS actor_id UUID;
CREATE INDEX IF NOT EXISTS audit_logs_action_idx ON audit_logs (action);
CREATE INDEX IF NOT EXISTS audit_logs_timestamp_idx ON audit_logs (timestamp DESC);

INSERT INTO system_settings (key, value) VALUES
    ('daily_digest_enabled', 'true'),
    ('daily_digest_time', '18:00'),
    ('daily_digest_email', 'admin@buildrightstudios.com'),
    ('digest_timezone', 'Asia/Kolkata'),
    ('emergency_alert_cooldown', '5'),
    ('broadcast_cooldown', '5'),
    ('page_ack_timeout_seconds', '60'),
    ('page_max_escalations', '3'),
    ('page_escalate_everyone', 'true'),
    ('who_can_broadcast', 'everyone')
ON CONFLICT (key) DO NOTHING;
"""

MIGRATIONS = [
    (1, "v1 baseline", V1_BASELINE),
    (2, "v2 identity, sessions, messaging, alerts, incidents", V2_SCHEMA),
]


def run_migrations():
    with pool.connection() as conn:
        conn.autocommit = True
        conn.execute("SELECT pg_advisory_lock(%s)", (MIGRATION_LOCK_ID,))
        try:
            conn.execute(
                "CREATE TABLE IF NOT EXISTS schema_migrations ("
                " version INT PRIMARY KEY, name TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())"
            )
            applied = {row["version"] for row in conn.execute("SELECT version FROM schema_migrations").fetchall()}
            for version, name, sql in MIGRATIONS:
                if version in applied:
                    continue
                logger.info("Applying migration %s: %s", version, name)
                with conn.transaction():
                    conn.execute(sql)
                    conn.execute("INSERT INTO schema_migrations (version, name) VALUES (%s, %s)", (version, name))
                logger.info("Migration %s applied", version)
        finally:
            conn.execute("SELECT pg_advisory_unlock(%s)", (MIGRATION_LOCK_ID,))
            conn.autocommit = False
