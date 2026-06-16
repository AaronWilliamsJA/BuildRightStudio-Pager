def get_welcome_email_html(username: str) -> str:
    return f"""
    <!DOCTYPE html>
    <html>
    <head>
    <meta charset="UTF-8">
    <title>Touchdown confirmed, Astronaut.</title>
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
        .header-image {{
            background-color: #0d1b11;
            width: 100%;
            padding: 30px 20px;
            text-align: center;
            border-bottom: 2px solid #5bff5b;
            box-sizing: border-box;
            background-image: radial-gradient(circle at center, #1b3a24 0%, #0d1b11 100%);
        }}
        .header-image h2 {{
            color: #ffffff;
            margin: 0;
            font-size: 24px;
            letter-spacing: 2px;
            font-weight: normal;
        }}
        .header-image p {{
            color: #5bff5b;
            margin: 10px 0 0 0;
            font-size: 14px;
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
            display: flex;
            align-items: center;
        }}
        .avatar {{
            width: 60px;
            height: 60px;
            border-radius: 50%;
            background-color: #e0e0e0;
            margin-right: 15px;
            display: inline-block;
            vertical-align: middle;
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
                <div class="header-image">
                    <h2>UNPACKED</h2>
                    <p>Planet Dispatch (Unpacked Day 1) &nbsp;&nbsp; Points total: <span style="color:#ffffff;">450</span></p>
                </div>
                <div class="content">
                    <h1>Welcome to Planet Dispatch</h1>
                    
                    <p>Ah, Astronaut {username}, so glad you could make it! I'm Molly, and I will be your alien guide over the next two days.</p>
                    
                    <p>Heard there was some turbulence and a brief stop on that wretched planet Churn-7. But you're safe now on Planet Dispatch.</p>
                    
                    <p>Enjoy two-half days of learning from Earth's best communicators.</p>
                    
                    <div class="button-container">
                        <a href="#" class="button">Enter Dispatch Hub</a>
                    </div>
                    
                    <p>Signals you won't want to miss:</p>
                    <ul style="padding-left: 20px;">
                        <li style="margin-bottom: 10px;"><strong>Global Comms</strong> - See how AI agents classify radio chatter automatically.</li>
                        <li style="margin-bottom: 10px;"><strong>Direct Messaging</strong> - Instant secure comms between units.</li>
                        <li style="margin-bottom: 10px;"><strong>Emergency Alerts</strong> - Instant dispatch signals across the network.</li>
                    </ul>
                    
                    <p>Grab your rocket fuel, show up, and collect <strong>+200 mission points</strong> towards the mystery prize.</p>
                    
                    <p>See you in there, astronaut.</p>
                    
                    <div class="footer">
                        <div class="avatar" style="background-image: url('https://i.pravatar.cc/150?img=5'); background-size: cover;"></div>
                        <div class="signature-text">
                            <p class="signature-name">Möl'lysär-8</p>
                            <p class="signature-title">Cartographer of Content<br>Planet Dispatch</p>
                        </div>
                    </div>
                </div>
            </div>
            
            <div class="outer-footer">
                <p>&#10093;&#10093;</p>
                <p>
                    <a href="#">LinkedIn</a> | <a href="#">X</a> | <a href="#">YouTube</a> | <a href="#">Instagram</a>
                </p>
                <p>Don't want to receive learning and events updates? <a href="#">Review your email preferences</a>.</p>
            </div>
        </div>
    </body>
    </html>
    """
