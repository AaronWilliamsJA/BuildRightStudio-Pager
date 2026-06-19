from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool
from backend.core.config import DATABASE_URL, logger

# Setup Database Connection Pool
pool = ConnectionPool(
    conninfo=DATABASE_URL,
    min_size=5,
    max_size=20,
    kwargs={"row_factory": dict_row}
)

def init_db():
    logger.info("Initializing database schema and migrations...")
    with pool.connection() as conn:
        conn.autocommit = True
        with conn.cursor() as cursor:
            cursor.execute('''
                CREATE TABLE IF NOT EXISTS users (
                    username TEXT PRIMARY KEY,
                    password_hash TEXT NOT NULL,
                    email TEXT,
                    role TEXT DEFAULT 'Field Responder',
                    admin_code TEXT,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            ''')
            
            # Add new columns for email verification if they don't exist
            try:
                cursor.execute("ALTER TABLE users ADD COLUMN is_verified BOOLEAN DEFAULT FALSE")
            except Exception:
                pass # ignore if exists
        
            try:
                cursor.execute("ALTER TABLE users ADD COLUMN verification_token TEXT")
            except Exception:
                pass
                
            cursor.execute('''
                CREATE TABLE IF NOT EXISTS messages (
                    id SERIAL PRIMARY KEY,
                    type TEXT,
                    sender TEXT,
                    role TEXT,
                    target TEXT,
                    content TEXT,
                    timestamp TEXT
                )
            ''')

            # Create refresh_tokens table
            cursor.execute('''
                CREATE TABLE IF NOT EXISTS refresh_tokens (
                    token TEXT PRIMARY KEY,
                    username TEXT NOT NULL,
                    expires_at TIMESTAMP NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            ''')

            # Create user_sessions table
            cursor.execute('''
                CREATE TABLE IF NOT EXISTS user_sessions (
                    id UUID PRIMARY KEY,
                    username TEXT NOT NULL,
                    user_agent TEXT,
                    ip_address TEXT,
                    last_active TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            ''')

            # Create login_attempts table
            cursor.execute('''
                CREATE TABLE IF NOT EXISTS login_attempts (
                    username TEXT PRIMARY KEY,
                    attempts INTEGER DEFAULT 0,
                    lockout_until TIMESTAMP
                )
            ''')

            # Create audit_logs table
            cursor.execute('''
                CREATE TABLE IF NOT EXISTS audit_logs (
                    id SERIAL PRIMARY KEY,
                    user_id TEXT,
                    username TEXT,
                    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    ip_address TEXT,
                    action TEXT NOT NULL,
                    details TEXT
                )
            ''')
            # Add is_banned column if it doesn't exist
            try:
                cursor.execute("ALTER TABLE users ADD COLUMN is_banned BOOLEAN DEFAULT FALSE")
            except Exception:
                pass

            # Create system_settings table
            cursor.execute('''
                CREATE TABLE IF NOT EXISTS system_settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                )
            ''')
            
            # Seed default system settings
            default_settings = {
                "daily_digest_enabled": "true",
                "daily_digest_time": "18:00",
                "daily_digest_email": "admin@buildrightstudios.com",
                "emergency_alert_cooldown": "5",
                "broadcast_cooldown": "5"
            }
            for k, val in default_settings.items():
                cursor.execute(
                    "INSERT INTO system_settings (key, value) VALUES (%s, %s) "
                    "ON CONFLICT (key) DO NOTHING",
                    (k, val)
                )
