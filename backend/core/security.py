import jwt
import re
from datetime import datetime, timedelta
from typing import Optional
from argon2 import PasswordHasher
from backend.core.config import SECRET_KEY, ALGORITHM, logger
from backend.core.database import pool

ph = PasswordHasher()

def create_token(username: str, expires_delta: Optional[timedelta] = None):
    expires = datetime.utcnow() + (expires_delta or timedelta(hours=1))
    payload = {
        "sub": username,
        "exp": expires,
        "type": "access"
    }
    token = jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)
    return token

def create_refresh_token(username: str):
    expires = datetime.utcnow() + timedelta(days=30)
    payload = {
        "sub": username,
        "exp": expires,
        "type": "refresh"
    }
    token = jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(
                "INSERT INTO refresh_tokens (token, username, expires_at) VALUES (%s, %s, %s) "
                "ON CONFLICT (token) DO NOTHING",
                (token, username, expires)
            )
    return token

def verify_token(token: str, expected_type: str = "access") -> Optional[str]:
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        if payload.get("type") != expected_type:
            logger.warning(f"Token type mismatch: expected {expected_type}, got {payload.get('type')}")
            return None
        username = payload.get("sub")
        if not username:
            return None
        with pool.connection() as conn:
            with conn.cursor() as cursor:
                cursor.execute("SELECT is_banned FROM users WHERE username = %s", (username,))
                row = cursor.fetchone()
                if row and row["is_banned"]:
                    logger.warning(f"Banned user {username} rejected during verify_token")
                    return None
        return username
    except jwt.ExpiredSignatureError:
        logger.warning("Token expired signature")
        return None
    except jwt.InvalidTokenError as e:
        logger.warning(f"Invalid token: {e}")
        return None
    except Exception as e:
        logger.error(f"Unexpected token verification error: {e}")
        return None

def validate_password_strength(password: str) -> bool:
    if len(password) < 8:
        return False
    if not re.search(r"[A-Z]", password):
        return False
    if not re.search(r"\d", password):
        return False
    if not re.search(r"[!@#$%^&*(),.?\":{}|<>]", password):
        return False
    return True
