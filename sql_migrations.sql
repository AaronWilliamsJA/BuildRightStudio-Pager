-- SQL migrations and optimizations for Build Right Studios Pager

-- 1. Create proper indexes for the users table
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_verification_token ON users(verification_token);

-- 2. Create proper indexes for the messages table to optimize message feeds and pagination
CREATE INDEX IF NOT EXISTS idx_messages_type_id ON messages(type, id DESC);
CREATE INDEX IF NOT EXISTS idx_messages_dm ON messages(type, sender, target);

-- 3. Create table for Refresh Tokens
CREATE TABLE IF NOT EXISTS refresh_tokens (
    token TEXT PRIMARY KEY,
    username TEXT NOT NULL REFERENCES users(username) ON DELETE CASCADE,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_username ON refresh_tokens(username);

-- 4. Create table for User Device Sessions tracking
CREATE TABLE IF NOT EXISTS user_sessions (
    id UUID PRIMARY KEY,
    username TEXT NOT NULL REFERENCES users(username) ON DELETE CASCADE,
    user_agent TEXT,
    ip_address TEXT,
    last_active TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_user_sessions_username ON user_sessions(username);

-- 5. Create table for Login Rate Limiting & Account Lockout
CREATE TABLE IF NOT EXISTS login_attempts (
    username TEXT PRIMARY KEY REFERENCES users(username) ON DELETE CASCADE,
    attempts INTEGER DEFAULT 0,
    lockout_until TIMESTAMP
);
