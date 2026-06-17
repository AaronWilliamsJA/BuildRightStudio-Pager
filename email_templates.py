def get_welcome_email_html(username: str) -> str:
    return f"""
    <!DOCTYPE html>
    <html>
    <head>
    <meta charset="UTF-8">
    <title>Welcome to Build Right Studios Pager.</title>
    <style>
        body {{
            margin: 0;
            padding: 0;
            background-color: #2b2b2b;
            font-family: 'Courier New', Courier, monospace;
            color: #333333;
            -webkit-font-smoothing: antialiased;
        }}
        .wrapper {{
            width: 100%;
            background-color: #2b2b2b;
            padding: 40px 10px;
        }}
        .card {{
            max-width: 600px;
            margin: 0 auto;
            background-color: #ffffff;
            border-radius: 8px;
            overflow: hidden;
            box-shadow: 0 4px 15px rgba(0,0,0,0.5);
        }}
        .content {{
            padding: 40px 30px;
        }}
        h1 {{
            color: #1b4b36;
            font-size: 20px;
            text-align: center;
            margin-top: 0;
            margin-bottom: 30px;
        }}
        p {{
            font-size: 15px;
            line-height: 1.6;
            margin-bottom: 20px;
        }}
        .button-container {{
            text-align: center;
            margin: 40px 0;
        }}
        .button {{
            background-color: #5bff5b;
            color: #000000;
            text-decoration: none;
            padding: 15px 30px;
            font-weight: bold;
            font-size: 16px;
            border-radius: 4px;
            display: inline-block;
            box-shadow: 0 4px 6px rgba(91, 255, 91, 0.3);
            text-transform: uppercase;
        }}
        .footer {{
            margin-top: 40px;
            padding-top: 20px;
            border-top: 1px dashed #cccccc;
        }}
        .signature-text {{
            display: inline-block;
            vertical-align: middle;
        }}
        .signature-name {{
            font-weight: bold;
            font-size: 16px;
            margin: 0;
            color: #1b4b36;
        }}
        .signature-title {{
            font-size: 13px;
            margin: 5px 0 0 0;
            color: #666666;
        }}
        .outer-footer {{
            text-align: center;
            padding: 20px;
            color: #888888;
            font-size: 12px;
        }}
        .outer-footer a {{
            color: #5bff5b;
            text-decoration: none;
            margin: 0 5px;
        }}
    </style>
    </head>
    <body>
        <div class="wrapper">
            <div class="card">
                <div class="content">
                    <h1>Welcome to Build Right Studios Pager</h1>
                    
                    <p>Hello {username}, welcome aboard! We are excited to have you join our operations.</p>
                    
                    <p>Build Right Studios Pager is your central hub for real-time dispatch, instant alerts, and secure direct communications across all network stations.</p>
                    
                    <p>Prepare for deployment.</p>
                    
                    <div class="button-container">
                        <a href="https://pager-app-package.vercel.app/" class="button">OPEN PAGER</a>
                    </div>
                    
                    <p>Core systems online:</p>
                    <ul style="padding-left: 20px;">
                        <li style="margin-bottom: 10px;"><strong>Global Comms</strong> - See how AI agents classify radio chatter automatically.</li>
                        <li style="margin-bottom: 10px;"><strong>Direct Messaging</strong> - Instant secure comms between units.</li>
                        <li style="margin-bottom: 10px;"><strong>Emergency Alerts</strong> - Instant dispatch signals across the network.</li>
                    </ul>
                    
                    <div class="footer">
                        <div class="signature-text">
                            <p class="signature-name">Dispatch Command</p>
                            <p class="signature-title">Build Right Studios Pager</p>
                        </div>
                    </div>
                </div>
            </div>
            
            <div class="outer-footer">
                <p>&#10093;&#10093;</p>
                <p>Don't want to receive updates? <a href="#">Review your email preferences</a>.</p>
            </div>
        </div>
    </body>
    </html>
    """
