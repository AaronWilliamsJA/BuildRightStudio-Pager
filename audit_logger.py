from typing import Optional
import logging

logger = logging.getLogger("pager-audit")

def log_audit_event(username: Optional[str], action: str, ip_address: Optional[str], details: Optional[str]):
    from backend.core.database import pool
    from backend.core.state import broadcast
    import asyncio
    from datetime import datetime, timezone
    
    try:
        with pool.connection() as conn:
            with conn.cursor() as cursor:
                cursor.execute(
                    "INSERT INTO audit_logs (user_id, username, ip_address, action, details) "
                    "VALUES (%s, %s, %s, %s, %s)",
                    (username, username, ip_address, action, details)
                )
        logger.info(f"[AUDIT LOG] Action: '{action}' | User: '{username}' | IP: '{ip_address}' | Details: {details}")
        
        # Fire real-time admin update broadcast
        async def _push():
            try:
                await broadcast({
                    "type": "admin_update", 
                    "action": action, 
                    "username": username, 
                    "timestamp": datetime.now(timezone.utc).isoformat()
                })
            except Exception as e:
                logger.error(f"Failed to broadcast admin update: {e}")
                
        try:
            loop = asyncio.get_running_loop()
            loop.create_task(_push())
        except RuntimeError:
            pass
            
    except Exception as e:
        logger.error(f"Failed to record audit log event: {e}", exc_info=True)
