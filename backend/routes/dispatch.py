from fastapi import APIRouter, Query
from typing import Optional
from backend.core.database import pool
from backend.services.user_service import get_all_users

router = APIRouter()

@router.get("/users")
async def get_users():
    """Get list of all registered users"""
    return {"users": get_all_users()}

@router.get("/messages")
async def get_messages(limit: int = Query(50, ge=1, le=100), before_id: Optional[int] = None):
    """Get recent channel messages with keyset pagination"""
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            if before_id is not None:
                cursor.execute(
                    "SELECT type, sender, role, target, content, timestamp, id FROM messages "
                    "WHERE type = 'channel_msg' AND id < %s ORDER BY id DESC LIMIT %s", 
                    (before_id, limit)
                )
            else:
                cursor.execute(
                    "SELECT type, sender, role, target, content, timestamp, id FROM messages "
                    "WHERE type = 'channel_msg' ORDER BY id DESC LIMIT %s", 
                    (limit,)
                )
            rows = cursor.fetchall()
            
    messages = list(reversed(rows))
    return {"messages": messages}
