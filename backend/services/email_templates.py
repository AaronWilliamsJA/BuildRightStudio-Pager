"""HTML email templates (inline styles for broad client support)."""
from html import escape

BRAND = "Build Right Studios Pager"


def _layout(headline: str, body_html: str, footer_note: str = "") -> str:
    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{escape(headline)}</title></head>
<body style="margin:0;padding:0;background:#f3f6f4;font-family:Arial,Helvetica,sans-serif;color:#24312b;">
  <div style="width:100%;background:#f3f6f4;padding:32px 12px;box-sizing:border-box;">
    <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:10px;overflow:hidden;border:1px solid #dfe7e2;">
      <div style="background:#163d2e;padding:26px 30px;color:#ffffff;">
        <p style="margin:0;font-size:13px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;">{BRAND}</p>
        <h1 style="margin:10px 0 0 0;font-size:24px;line-height:1.25;font-weight:700;">{escape(headline)}</h1>
      </div>
      <div style="padding:30px;font-size:15px;line-height:1.6;">
        {body_html}
        <div style="margin-top:28px;padding-top:20px;border-top:1px solid #e4eae6;">
          <p style="margin:0;font-weight:700;color:#163d2e;">{BRAND} Team</p>
          <p style="margin:4px 0 0 0;font-size:13px;color:#65736b;">Operational communications and alerting</p>
        </div>
      </div>
    </div>
    <p style="text-align:center;color:#6d7972;font-size:12px;margin:18px 0 0 0;">{escape(footer_note)}</p>
  </div>
</body></html>"""


def _button(label: str, url: str) -> str:
    return (f'<p style="margin:28px 0;"><a href="{escape(url, quote=True)}" '
            'style="background:#1b6f4a;color:#ffffff;text-decoration:none;padding:14px 24px;font-weight:700;'
            f'border-radius:6px;display:inline-block;">{escape(label)}</a></p>'
            f'<p style="font-size:12px;color:#65736b;word-break:break-all;">Or paste this link into your browser:<br>'
            f'{escape(url)}</p>')


def verification_email(username: str, url: str) -> str:
    body = (f"<p>Hello {escape(username)},</p>"
            "<p>Confirm your email address to activate your pager account. This link expires in 48 hours.</p>"
            + _button("Verify my account", url))
    return _layout("Verify your email", body, "You received this because someone signed up with this address.")


def password_reset_email(username: str, url: str) -> str:
    body = (f"<p>Hello {escape(username)},</p>"
            "<p>We received a request to reset your password. This link expires in 1 hour and can be used once.</p>"
            + _button("Reset password", url)
            + "<p>If you didn't ask for this, you can ignore this email. Your password stays the same.</p>")
    return _layout("Reset your password", body, "Password reset requested for your pager account.")


def welcome_email(username: str, app_url: str) -> str:
    body = (f"<p>Hello {escape(username)},</p>"
            "<p>Your pager workspace is ready: real-time chat, direct messages, voice channels, incident tickets "
            "and instant alerts for your team.</p>"
            + _button("Open Pager", app_url)
            + "<p><strong>Tip:</strong> enable notifications in Settings so pages reach you even when the app is closed.</p>")
    return _layout("Welcome aboard", body, "You received this because an account was created for you.")


def digest_email(date_str: str, stats: dict, recent_logs: list, app_url: str) -> str:
    cards = "".join(
        f'<td style="padding:6px;"><div style="background:#f1f5f2;border-radius:8px;padding:14px;text-align:center;">'
        f'<div style="font-size:20px;font-weight:700;color:#163d2e;">{escape(str(value))}</div>'
        f'<div style="font-size:10px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:#65736b;">'
        f'{escape(label)}</div></div></td>'
        for label, value in stats.items()
    )
    rows = "".join(
        f'<tr><td style="padding:8px;border-bottom:1px solid #e4eae6;font-size:12px;color:#475569;">{escape(log.get("timestamp") or "")}</td>'
        f'<td style="padding:8px;border-bottom:1px solid #e4eae6;font-size:12px;font-weight:700;">{escape(log.get("username") or "System")}</td>'
        f'<td style="padding:8px;border-bottom:1px solid #e4eae6;font-size:12px;color:#1b6f4a;">{escape(log.get("action") or "")}</td>'
        f'<td style="padding:8px;border-bottom:1px solid #e4eae6;font-size:12px;color:#64748b;">{escape((log.get("details") or "")[:120])}</td></tr>'
        for log in recent_logs
    ) or '<tr><td colspan="4" style="padding:16px;text-align:center;color:#64748b;">No audit events today.</td></tr>'
    body = (f'<table style="width:100%;border-collapse:collapse;"><tr>{cards}</tr></table>'
            '<p style="margin:24px 0 8px 0;font-weight:700;color:#163d2e;text-transform:uppercase;font-size:13px;">Recent audit events</p>'
            f'<table style="width:100%;border-collapse:collapse;text-align:left;">{rows}</table>'
            + _button("Open admin console", f"{app_url}/#/app/admin"))
    return _layout(f"Daily digest: {date_str}", body, "Sent by your pager's daily digest scheduler.")
