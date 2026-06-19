import uuid
from datetime import datetime, timedelta
from typing import Optional, List
from backend.core.config import logger
from backend.core.database import pool

# In-memory caches for database optimization
registered_users_cache = None
user_roles_cache = {}

def get_user_role(username: str) -> str:
    global user_roles_cache
    if username not in user_roles_cache:
        with pool.connection() as conn:
            with conn.cursor() as cursor:
                cursor.execute("SELECT role FROM users WHERE username = %s", (username,))
                row = cursor.fetchone()
                user_roles_cache[username] = row["role"] if row else "Field Responder"
    return user_roles_cache[username]

def get_all_users() -> List[str]:
    global registered_users_cache
    if registered_users_cache is None:
        with pool.connection() as conn:
            with conn.cursor() as cursor:
                cursor.execute("SELECT username FROM users")
                registered_users_cache = [row["username"] for row in cursor.fetchall()]
    return registered_users_cache

def invalidate_user_cache(username: str = None):
    global registered_users_cache, user_roles_cache
    registered_users_cache = None
    if username and username in user_roles_cache:
        del user_roles_cache[username]

def check_login_lockout(username: str) -> Optional[datetime]:
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT lockout_until FROM login_attempts WHERE username = %s", (username,))
            row = cursor.fetchone()
            if row and row["lockout_until"]:
                if datetime.utcnow() < row["lockout_until"]:
                    return row["lockout_until"]
                else:
                    cursor.execute("UPDATE login_attempts SET attempts = 0, lockout_until = NULL WHERE username = %s", (username,))
    return None

def record_failed_login(username: str):
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(
                "INSERT INTO login_attempts (username, attempts) VALUES (%s, 1) "
                "ON CONFLICT (username) DO UPDATE SET attempts = login_attempts.attempts + 1",
                (username,)
            )
            cursor.execute("SELECT attempts FROM login_attempts WHERE username = %s", (username,))
            row = cursor.fetchone()
            if row and row["attempts"] >= 5:
                lockout_time = datetime.utcnow() + timedelta(minutes=15)
                cursor.execute("UPDATE login_attempts SET lockout_until = %s WHERE username = %s", (lockout_time, username))
                logger.warning(f"User {username} locked out until {lockout_time}")

def record_successful_login(username: str):
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(
                "INSERT INTO login_attempts (username, attempts, lockout_until) VALUES (%s, 0, NULL) "
                "ON CONFLICT (username) DO UPDATE SET attempts = 0, lockout_until = NULL",
                (username,)
            )

def record_session(username: str, user_agent: Optional[str], ip_address: Optional[str], session_id: uuid.UUID):
    try:
        with pool.connection() as conn:
            with conn.cursor() as cursor:
                cursor.execute(
                    "INSERT INTO user_sessions (id, username, user_agent, ip_address) VALUES (%s, %s, %s, %s)",
                    (session_id, username, user_agent, ip_address)
                )
        logger.info(f"Recorded new session {session_id} for user {username}")
    except Exception as e:
        logger.error(f"Failed to record session: {e}")
