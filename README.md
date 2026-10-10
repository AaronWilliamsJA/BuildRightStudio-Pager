# BRS Pager

A private paging and team-comms app for Build Right Studios: instant pages that ring every device, Discord-style chat and voice channels, incident tickets, and a supervisor console.

- **Frontend:** React (CRA) + Tailwind, deployed on Vercel. It's an installable PWA, plus an Electron desktop app.
- **Backend:** FastAPI on Render, Postgres on Supabase, voice on LiveKit Cloud.

## Features

| Area | What you get |
| --- | --- |
| **Paging** | Emergency pages to everyone or specific people. They ring full-screen, play an alarm and push to phones even when the app is closed. One tap acknowledges, including straight from the notification. |
| **Escalation** | If nobody acknowledges within the timeout, the page re-rings. On the 2nd escalation a targeted page widens to everyone, and SMS/Discord/Telegram fallbacks fire if configured. State lives in Postgres, so it survives Render sleeps and restarts. |
| **Incidents** | Priority, status (Open → Acknowledged → In progress → Resolved), assignees, comments and a full timeline. High and critical incidents page their assignees automatically. |
| **Chat** | Text channels, DMs with history and unread badges, edit/delete, typing indicators, clickable links. History loads on sign-in and missed messages fill in after reconnects. |
| **Voice** | Discord-style voice channels: see who's in each channel, speaking glow, mute/deafen, per-user volume, device picker, push-to-talk. |
| **Accounts** | Change username (history follows, because messages reference user IDs), display name, password, and a list of signed-in devices you can revoke. Email verification and password reset via Resend; Google sign-in. |
| **Sessions** | Discord-style: 2-hour access tokens renewed silently in the background. Refresh tokens rotate on every use, and a stolen refresh token gets the whole session revoked. You stay signed in until you go 30 days without using it. |
| **Supervisor console** | Live stats with 7-day charts, system health, members (roles, bans, verify, sign out everywhere), live sessions, searchable audit log, channel management, escalation/cooldown/digest settings. |
| **Mobile** | Responsive layout with slide-over drawers. Installable PWA; on iPhone, Add to Home Screen to get push notifications. |
| **Desktop** | Electron app that lives in the tray, so pages still ring with the window closed. Taskbar flash, unread badge, optional start-on-boot. |

## Run it locally

You need Python 3.12, Node 18+ and a Postgres database (local, Docker or a Supabase dev project).

```bash
python -m venv .venv
```
```bash
.venv/Scripts/pip install -r requirements.txt
```
Copy `.env.example` to `.env` and set at least `DATABASE_URL`, `SECRET_KEY` and `CORS_ORIGINS=http://localhost:3000`. Then:
```bash
.venv/Scripts/python app.py
```
```bash
npm install
```
```bash
npm start
```
The web app runs on http://localhost:3000 and talks to the API on http://localhost:8000. Database migrations run automatically on API startup, and existing v1 data is upgraded in place.

Run the backend tests (they use a throwaway database; set `TEST_DATABASE_ADMIN_URL` or `pip install pgserver` for an embedded one):
```bash
.venv/Scripts/python -m pytest
```

## Deploy

1. **Supabase:** copy the *session pooler* connection string (port 5432) into `DATABASE_URL`.
2. **Render (API):** New → Blueprint → this repo (uses `render.yaml`), or create a Python web service with:
   - Build: `pip install -r requirements.txt`
   - Start: `uvicorn app:app --host 0.0.0.0 --port $PORT --proxy-headers --forwarded-allow-ips="*"`
   - Keep **one** instance and worker. Presence, voice state and sockets live in memory.
3. **Vercel (web):** set `REACT_APP_BACKEND_URL` to the Render URL. Security headers and CSP come from `vercel.json`.
4. **Push notifications:** run `python scripts/generate_vapid_keys.py` once and put both values in Render.
5. **Voice:** create a LiveKit Cloud project and set `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` on Render.
6. **Free Render plan:** the API sleeps after ~15 minutes idle, and waking takes ~30-60s. Point a free uptime monitor (e.g. UptimeRobot, every 5 minutes) at `https://<api>/health` so pages go out instantly. A single always-on service fits inside Render's free 750 hours/month.

Every variable is documented in [`.env.example`](.env.example). Integrations you don't configure switch themselves off: the app still runs, and the console's health card shows what's enabled.

## Desktop app

```bash
npm run desktop
```
That runs the dev desktop app. To build an installer, set `config.appUrl` in `package.json` to your Vercel URL first, so the desktop app always loads the latest web build, then:
```bash
npm run desktop:build
```

## Realtime protocol (WebSocket `/ws`)

Client → server frames are `{"op": ...}`. Authenticate first with `{"op":"auth","token":"<access token>"}`, then send `ping`, `send_message`, `send_dm`, `typing`, `set_status`, `voice_state`, `mark_read` or `reauth`.

Server → client frames are `{"t": EVENT, "d": data}`: `READY`, `MESSAGE_CREATE/UPDATE/DELETE`, `TYPING`, `PRESENCE_UPDATE`, `USER_UPDATE`, `VOICE_STATE_UPDATE`, `PAGE_CREATE/UPDATE/RING`, `INCIDENT_CREATE/UPDATE/EVENT`, `CHANNEL_*`, `DM_READ`, `SETTINGS_UPDATE`, plus `ADMIN_EVENT` and `SESSION_UPDATE` (supervisors only) and `INVALID_SESSION`.

## Security notes

- Passwords are hashed with Argon2id. Refresh and one-time tokens are stored only as SHA-256 hashes.
- Every data endpoint requires a session. Banning a user, signing out or resetting a password closes their live sockets immediately.
- Google sign-in verifies the token was issued for *this* app's client ID and that the email is verified.
- Rate limits are per IP (behind Render's proxy) for auth routes and WebSocket handshakes, and per user for messages and pages. Login lockout is per username + IP, so nobody can lock someone else out.
- API responses send `nosniff`, `DENY` framing, `no-referrer`, HSTS (production) and `no-store`. The web app ships a strict CSP.

---

Copyright (c) 2026 Build Right Studios. All rights reserved.
