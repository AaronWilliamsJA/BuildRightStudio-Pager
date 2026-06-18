from html import escape


def get_welcome_email_html(username: str) -> str:
    safe_username = escape(username or "there")

    return f"""
    <!DOCTYPE html>
    <html lang="en">
    <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Welcome to Build Right Studios Pager</title>
    <style>
        body {{
            margin: 0;
            padding: 0;
            background-color: #f3f6f4;
            font-family: Arial, Helvetica, sans-serif;
            color: #24312b;
            -webkit-font-smoothing: antialiased;
        }}
        .wrapper {{
            width: 100%;
            background-color: #f3f6f4;
            padding: 32px 12px;
        }}
        .card {{
            max-width: 600px;
            margin: 0 auto;
            background-color: #ffffff;
            border-radius: 10px;
            overflow: hidden;
            border: 1px solid #dfe7e2;
            box-shadow: 0 12px 30px rgba(27, 75, 54, 0.08);
        }}
        .header {{
            background-color: #163d2e;
            padding: 28px 32px;
            color: #ffffff;
        }}
        .brand {{
            margin: 0;
            font-size: 14px;
            line-height: 1.3;
            font-weight: 700;
            letter-spacing: 0.08em;
            text-transform: uppercase;
        }}
        .headline {{
            margin: 12px 0 0 0;
            font-size: 26px;
            line-height: 1.25;
            font-weight: 700;
        }}
        .content {{
            padding: 34px 32px 30px 32px;
        }}
        p {{
            font-size: 15px;
            line-height: 1.6;
            margin: 0 0 18px 0;
        }}
        .lead {{
            font-size: 16px;
            color: #1f2d26;
        }}
        .button-container {{
            margin: 30px 0 32px 0;
        }}
        .button {{
            background-color: #1b6f4a;
            color: #ffffff;
            text-decoration: none;
            padding: 14px 24px;
            font-weight: 700;
            font-size: 15px;
            border-radius: 6px;
            display: inline-block;
        }}
        .section-title {{
            color: #163d2e;
            font-size: 14px;
            font-weight: 700;
            margin: 0 0 12px 0;
            text-transform: uppercase;
            letter-spacing: 0.05em;
        }}
        .feature-list {{
            margin: 0;
            padding: 0;
            list-style: none;
        }}
        .feature-list li {{
            margin: 0 0 12px 0;
            padding: 14px 16px;
            background-color: #f7faf8;
            border: 1px solid #e3ece7;
            border-radius: 8px;
            font-size: 14px;
            line-height: 1.5;
        }}
        .feature-list strong {{
            color: #163d2e;
        }}
        .footer {{
            margin-top: 30px;
            padding-top: 22px;
            border-top: 1px solid #e4eae6;
        }}
        .signature-name {{
            font-weight: 700;
            font-size: 15px;
            margin: 0;
            color: #163d2e;
        }}
        .signature-title {{
            font-size: 13px;
            margin: 4px 0 0 0;
            color: #65736b;
        }}
        .outer-footer {{
            text-align: center;
            padding: 18px 20px 0 20px;
            color: #6d7972;
            font-size: 12px;
        }}
        .outer-footer a {{
            color: #1b6f4a;
            text-decoration: none;
        }}
        @media only screen and (max-width: 480px) {{
            .header,
            .content {{
                padding-left: 22px;
                padding-right: 22px;
            }}
            .headline {{
                font-size: 22px;
            }}
            .button {{
                display: block;
                text-align: center;
            }}
        }}
    </style>
    </head>
    <body>
        <div class="wrapper">
            <div class="card">
                <div class="header">
                    <p class="brand">Build Right Studios Pager</p>
                    <h1 class="headline">Your pager workspace is ready</h1>
                </div>
                <div class="content">
                    <p class="lead">Hello {safe_username},</p>

                    <p>Welcome to Build Right Studios Pager. Your account has been created, and you can now access the workspace for real-time dispatch, urgent alerts, and direct team communication.</p>

                    <p>Use the button below to open Pager and get started.</p>
                    
                    <div class="button-container">
                        <a href="https://pager-app-package.vercel.app/" class="button" style="background-color: #1b6f4a; color: #ffffff !important; text-decoration: none; padding: 14px 24px; font-weight: 700; font-size: 15px; border-radius: 6px; display: inline-block;">Open Pager</a>
                    </div>
                    
                    <p class="section-title">What you can do</p>
                    <ul class="feature-list">
                        <li><strong>Monitor global communications</strong><br>Review activity and stay aligned with incoming operational updates.</li>
                        <li><strong>Message team members directly</strong><br>Coordinate quickly through focused, secure conversations.</li>
                        <li><strong>Receive emergency alerts</strong><br>Stay informed when priority signals require immediate attention.</li>
                    </ul>
                    
                    <div class="footer">
                        <p class="signature-name">Build Right Studios Pager Team</p>
                        <p class="signature-title">Operational communications and alerting</p>
                    </div>
                </div>
            </div>
            
            <div class="outer-footer">
                <p>You received this email because an account was created for Build Right Studios Pager.</p>
                <p><a href="https://pager-app-package.vercel.app/">Open Pager</a></p>
            </div>
        </div>
    </body>
    </html>
    """


def get_daily_digest_html(date_str: str, stats: dict, recent_logs: list) -> str:
    # Format audit log rows
    log_rows_html = ""
    if recent_logs:
        for log in recent_logs:
            username_safe = escape(log.get("username") or "System")
            action_safe = escape(log.get("action") or "Unknown")
            ip_safe = escape(log.get("ip_address") or "N/A")
            details_safe = escape(log.get("details") or "")
            ts_safe = escape(log.get("timestamp") or "")
            log_rows_html += f"""
            <tr>
                <td style="padding: 10px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #475569;">{ts_safe}</td>
                <td style="padding: 10px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #1e293b; font-weight: 600;">{username_safe}</td>
                <td style="padding: 10px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #1b6f4a; font-weight: 500;">{action_safe}</td>
                <td style="padding: 10px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #475569;">{ip_safe}</td>
                <td style="padding: 10px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #64748b;">{details_safe}</td>
            </tr>
            """
    else:
        log_rows_html = """
        <tr>
            <td colspan="5" style="padding: 20px; text-align: center; color: #64748b; font-size: 14px;">No security audit events recorded today.</td>
        </tr>
        """

    return f"""
    <!DOCTYPE html>
    <html lang="en">
    <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>BRS Pager Daily Digest - {escape(date_str)}</title>
    <style>
        body {{
            margin: 0;
            padding: 0;
            background-color: #f8fafc;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            color: #1e293b;
        }}
        .wrapper {{
            width: 100%;
            background-color: #f8fafc;
            padding: 32px 12px;
        }}
        .card {{
            max-width: 700px;
            margin: 0 auto;
            background-color: #ffffff;
            border-radius: 12px;
            overflow: hidden;
            border: 1px solid #e2e8f0;
            box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05), 0 2px 4px -1px rgba(0,0,0,0.03);
        }}
        .header {{
            background-color: #0f172a;
            padding: 24px 32px;
            color: #ffffff;
        }}
        .brand {{
            margin: 0;
            font-size: 12px;
            font-weight: 700;
            letter-spacing: 0.1em;
            text-transform: uppercase;
            color: #38bdf8;
        }}
        .headline {{
            margin: 8px 0 0 0;
            font-size: 22px;
            line-height: 1.25;
            font-weight: 800;
        }}
        .content {{
            padding: 32px;
        }}
        .section-title {{
            color: #0f172a;
            font-size: 14px;
            font-weight: 700;
            margin: 0 0 16px 0;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            border-bottom: 2px solid #f1f5f9;
            padding-bottom: 8px;
        }}
        .stats-grid {{
            display: table;
            width: 100%;
            margin-bottom: 32px;
        }}
        .stats-row {{
            display: table-row;
        }}
        .stat-card {{
            display: table-cell;
            width: 20%;
            padding: 16px;
            background-color: #f1f5f9;
            border-radius: 8px;
            text-align: center;
            border: 4px solid #ffffff;
        }}
        .stat-val {{
            font-size: 20px;
            font-weight: 700;
            color: #0f172a;
            margin-bottom: 4px;
        }}
        .stat-lbl {{
            font-size: 10px;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            color: #64748b;
        }}
        .table-container {{
            width: 100%;
            overflow-x: auto;
        }}
        table {{
            width: 100%;
            border-collapse: collapse;
            text-align: left;
        }}
        th {{
            padding: 12px 10px;
            background-color: #f8fafc;
            border-bottom: 2px solid #e2e8f0;
            font-size: 11px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            color: #475569;
        }}
    </style>
    </head>
    <body>
        <div class="wrapper">
            <div class="card">
                <div class="header">
                    <p class="brand">Build Right Studios Pager</p>
                    <h1 class="headline">Daily System Digest — {escape(date_str)}</h1>
                </div>
                <div class="content">
                    <p class="section-title">Operational metrics</p>
                    <div class="stats-grid">
                        <div class="stats-row">
                            <div class="stat-card">
                                <div class="stat-val">{stats.get("active_users", 0)}</div>
                                <div class="stat-lbl">Active Users</div>
                            </div>
                            <div class="stat-card">
                                <div class="stat-val">{stats.get("messages_sent_today", 0)}</div>
                                <div class="stat-lbl">Messages</div>
                            </div>
                            <div class="stat-card">
                                <div class="stat-val">{stats.get("alerts_sent_today", 0)}</div>
                                <div class="stat-lbl">Alerts</div>
                            </div>
                            <div class="stat-card">
                                <div class="stat-val">{stats.get("failed_logins", 0)}</div>
                                <div class="stat-lbl">Failed Logins</div>
                            </div>
                            <div class="stat-card">
                                <div class="stat-val">{stats.get("system_uptime_seconds", 0)}s</div>
                                <div class="stat-lbl">Uptime</div>
                            </div>
                        </div>
                    </div>

                    <p class="section-title">Security & Audit Event Log</p>
                    <div class="table-container">
                        <table>
                            <thead>
                                <tr>
                                    <th style="width: 20%;">Timestamp</th>
                                    <th style="width: 20%;">User</th>
                                    <th style="width: 20%;">Action</th>
                                    <th style="width: 15%;">IP Address</th>
                                    <th style="width: 25%;">Details</th>
                                </tr>
                            </thead>
                            <tbody>
                                {log_rows_html}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    </body>
    </html>
    """

