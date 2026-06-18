from typing import Optional
import logging

logger = logging.getLogger("pager-audit")

def log_audit_event(username: Optional[str], action: str, ip_address: Optional[str], details: Optional[str]):
    # Import pool locally to avoid circular dependencies
    from app import pool
    try:
        with pool.connection() as conn:
            with conn.cursor() as cursor:
                cursor.execute(
                    "INSERT INTO audit_logs (user_id, username, ip_address, action, details) "
                    "VALUES (%s, %s, %s, %s, %s)",
                    (username, username, ip_address, action, details)
                )
        logger.info(f"[AUDIT LOG] Action: '{action}' | User: '{username}' | IP: '{ip_address}' | Details: {details}")
    except Exception as e:
        logger.error(f"Failed to record audit log event: {e}", exc_info=True)
