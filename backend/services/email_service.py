import resend
import time
import asyncio
from datetime import datetime, date
from backend.core.config import RESEND_API_KEY, logger
from backend.core.database import pool
import backend.core.state as state
from email_templates import get_welcome_email_html, get_daily_digest_html

resend.api_key = RESEND_API_KEY

def send_verification_email(user_email: str, username: str, verification_token: str):
    logger.info(f"Background task send_verification_email started for user: {username}")
    try:
        if user_email and not user_email.endswith(".local") and RESEND_API_KEY:
            verify_link = f"https://dispatch-cjus.onrender.com/verify?token={verification_token}"
            html_content = f"""
            <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
                <h2>Welcome to Build Right Studios Pager, {username}!</h2>
                <p>We're excited to have you on board. Please verify your email address to activate your account and access the dispatch dashboard.</p>
                <br/>
                <a href="{verify_link}" style="background-color: #06b6d4; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">Verify My Account</a>
                <br/><br/>
                <p>If you did not request this, please ignore this email.</p>
            </div>
            """
            response = resend.Emails.send({
                "from": "Build Right Studios <welcome@daddymommyfinger.xyz>",
                "to": user_email,
                "subject": "Verify Your Account - Build Right Studios",
                "html": html_content
            })
            logger.info(f"Resend verification email sent successfully: {response}")
        else:
            logger.info(f"Skipping verification email for {username} (missing Resend key or local email)")
    except Exception as e:
        logger.error(f"Failed to send verification email to {user_email}: {e}")

def send_welcome_email_google(user_email: str, username: str):
    logger.info(f"Background task send_welcome_email started for Google user: {username}")
    try:
        if user_email and not user_email.endswith(".local") and RESEND_API_KEY:
            response = resend.Emails.send({
                "from": "Build Right Studios <welcome@daddymommyfinger.xyz>",
                "to": user_email,
                "subject": "Welcome to Build Right Studios Pager",
                "html": get_welcome_email_html(username)
            })
            logger.info(f"Resend welcome email sent successfully: {response}")
    except Exception as e:
        logger.error(f"Failed to send welcome email to {user_email}: {e}")

async def send_daily_digest_email(email_address: str):
    logger.info(f"Compiling daily digest stats for {email_address}...")
    active_users = len(state.active_connections)
    uptime = time.time() - state.START_TIME
    
    stats_data = {
        "active_users": active_users,
        "messages_sent_today": state.messages_sent_today,
        "alerts_sent_today": state.alerts_sent_today,
        "failed_logins": state.failed_logins,
        "system_uptime_seconds": round(uptime, 2)
    }
    
    with pool.connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(
                "SELECT username, timestamp, ip_address, action, details FROM audit_logs "
                "ORDER BY id DESC LIMIT 20"
            )
            logs = cursor.fetchall()
            
    recent_logs = []
    for lg in logs:
        recent_logs.append({
            "username": lg["username"],
            "timestamp": lg["timestamp"].strftime("%Y-%m-%d %H:%M:%S") if lg["timestamp"] else None,
            "ip_address": lg["ip_address"],
            "action": lg["action"],
            "details": lg["details"]
        })
        
    date_str = date.today().strftime("%B %d, %Y")
    html_content = get_daily_digest_html(date_str, stats_data, recent_logs)
    
    if email_address and not email_address.endswith(".local") and RESEND_API_KEY:
        try:
            response = resend.Emails.send({
                "from": "Build Right Studios <noreply@buildrightstudios.com>",
                "to": [email_address],
                "subject": f"BRS Pager Daily System Digest — {date_str}",
                "html": html_content
            })
            logger.info(f"Daily digest email successfully sent to {email_address}: {response}")
            return True
        except Exception as e:
            logger.error(f"Failed to send daily digest email via Resend: {e}")
            return False
    else:
        logger.warning(f"Resend not configured or local email target. Daily digest content logged instead:")
        logger.info(f"DIGEST TARGET: {email_address}")
        logger.info(f"STATS: {stats_data}")
        logger.info(f"AUDIT LOGS COUNT: {len(recent_logs)}")
        return True

async def daily_digest_scheduler():
    logger.info("Daily digest scheduler started.")
    last_sent_date = None
    while True:
        try:
            enabled = True
            digest_time = "18:00"
            digest_email = "admin@buildrightstudios.com"
            with pool.connection() as conn:
                with conn.cursor() as cursor:
                    cursor.execute("SELECT value FROM system_settings WHERE key = 'daily_digest_enabled'")
                    row = cursor.fetchone()
                    if row:
                        enabled = (row["value"] == "true")
                    cursor.execute("SELECT value FROM system_settings WHERE key = 'daily_digest_time'")
                    row = cursor.fetchone()
                    if row:
                        digest_time = row["value"]
                    cursor.execute("SELECT value FROM system_settings WHERE key = 'daily_digest_email'")
                    row = cursor.fetchone()
                    if row:
                        digest_email = row["value"]
            
            if enabled:
                now = datetime.now()
                today = date.today().isoformat()
                
                # Parse scheduled time (expects HH:MM format)
                if ":" in digest_time:
                    try:
                        scheduled_hour, scheduled_minute = map(int, digest_time.split(":"))
                        if now.hour == scheduled_hour and now.minute == scheduled_minute and last_sent_date != today:
                            logger.info(f"Triggering scheduled daily digest for {today} at {now.isoformat()}")
                            await send_daily_digest_email(digest_email)
                            last_sent_date = today
                    except ValueError:
                        logger.error(f"Invalid digest scheduled time format in db: {digest_time}")
        except Exception as e:
            logger.error(f"Error in daily digest scheduler: {e}")
        
        await asyncio.sleep(60)
