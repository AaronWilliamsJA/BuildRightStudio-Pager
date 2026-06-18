# 📡 Build Right Studios Pager — Enterprise Dispatch & On-Call Dashboard

[![License](https://img.shields.io/badge/license-Proprietary-rose)](LICENSE)
[![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=flat&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![React](https://img.shields.io/badge/React-20232A?style=flat&logo=react&logoColor=61DAFB)](https://react.dev)
[![Electron](https://img.shields.io/badge/Electron-47848F?style=flat&logo=electron&logoColor=white)](https://www.electronjs.org)
[![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?style=flat&logo=supabase&logoColor=white)](https://supabase.com)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-06B6D4?style=flat&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)

Build Right Studios Pager is a high-performance, low-latency, desktop-class enterprise dispatch and emergency alert system. Built with a robust **FastAPI** backend, **Supabase PostgreSQL** pool, **React** split dashboard, and **Electron** wrapper, the platform coordinates field units in real-time with sub-100ms message delivery.

---

## 🌟 Architectural Features

### 1. Dual-Scope Split UI Dashboard
- **Operator Profile & Status Controls**: Dedicated operator navigation sidebar with dynamic status modifiers (`Available`, `Busy`, `Do Not Disturb`).
- **Live Responder Roster**: Permanent sidebar feed displaying active operators, roles, and status beacons. Click a node to coordinate private DMs.
- **Incident Terminal Feed**: Right-side high-density log with docked voice call triggers, system broadcasts, and incident input terminals.
- **WebSocket Heartbeat Indicator**: Blinking neon green, yellow, or red status dot indicating live sync state (`CONNECTED`, `SYNCING`, `DISCONNECTED`).

### 2. Presence & Session Management (Priority 1 & 2)
- **Tab Session Deduplication**: Restricts duplicate active WS sockets. Utilizes client-lived `sessionId` (sessionStorage) and `deviceId` (localStorage) handshakes to evict older connections with WS code `1008` (Policy Violation).
- **Ghost Socket Pruning**: Monitors WebSocket connection read loops under a 45-second `asyncio.wait_for` timeout, forcefully garbage collecting dead sockets if heartbeats cease.
- **Starlette CORS Preflight Patch**: Intercepts preflight `OPTIONS` requests first via optimized middleware ordering, resolving 400 Bad Request blocker bugs.

### 3. Supervisor Control Console
- **Production Scorecard**: Displays calculated readiness percentiles evaluating DB pools, rate limits, mail queues, and JWT layers.
- **Command Controls**: Evict and ban active sessions, alter roles, and manage broadcast transmissions.
- **Security Audit Logger**: Feed tracking administrative changes, login attempts, and command actions with IP and metadata tracking.

### 4. Real-Time Public Status Page (`/status`)
- **Unauthenticated Bypass**: Directly accessible at `/status` path, bypassing the login portal without generating active WebSocket session overhead.
- **Live Diagnostics Grid**: Service indicators mapping API, PostgreSQL DB, WebSockets, and Resend mail gateway connectivity.
- **System resource meters**: Native progress bar diagnostics for Host CPU, RAM, and Disk space with automated 5-second polling cycles.

---

## 🏗 System Architecture

```
                 [ CLIENT LAYER ]
    +-----------------------------------------+
    |  Desktop App (Electron) | Web Client    |
    +-----------------------------------------+
             ↓                         ↓
         (HTTP API)               (WebSockets)
             ↓                         ↓
    +-----------------------------------------+
    |          FastAPI Application            |  ← [Rate Limits / CORS Middlewares]
    +-----------------------------------------+
       ↓                  ↓                ↓
  [Supabase DB]    [Resend Mailer]   [System Proc Diagnostics]
```

---

## 🚀 Quick Start

### Prerequisites
- **Python 3.10+**
- **Node.js 18+**
- **npm** or **yarn**

### 1️⃣ Backend Configuration & Launch

1. **Setup Environment Variables**
   Create a `.env` file in the root directory:
   ```env
   SECRET_KEY=your-jwt-signing-secret
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_KEY=your-supabase-service-key
   RESEND_API_KEY=re_your_resend_api_key
   CORS_ORIGINS=http://localhost:3000,https://dispatch-cjus.onrender.com,https://daddymommyfinger.xyz
   ```

2. **Install Python Dependencies**
   ```bash
   pip install -r requirements.txt
   ```

3. **Start the FastAPI Server**
   ```bash
   python app.py
   ```
   *The server initializes on:* `http://localhost:8000`

### 2️⃣ Frontend Setup & Electron Launch

1. **Install Dependencies**
   ```bash
   npm install
   ```

2. **Launch React and Electron Developers Workspace**
   ```bash
   npm run dev
   ```
   *The web console loads on:* `http://localhost:3000`

---

## 🔒 Security & Performance Compliance

- **Argon2id Hashing**: Password hashing compliant with OWASP guidelines.
- **Rate-Limiting Middleware**: Slide-window rate limiting on critical routes (e.g., login, register) returning `429 Too Many Requests`.
- **Audit Logs Feed**: Comprehensive logging of authorization attempts, role edits, and sessions terminations.
- **Session Pooling**: Connects database instances using Supabase Transaction Pooler over port `5432` to bypass serverless/container network resource limits.

---

## 🗄 JSON WebSocket Payload Protocols

### Client → Server Transmissions

#### Channel/Broadcast Message
```json
{
  "type": "channel_msg",
  "content": "Database migration completed successfully."
}
```

#### Private Direct Message (DM)
```json
{
  "type": "dm",
  "target": "field_unit_a",
  "content": "Awaiting status validation at checkpoint."
}
```

#### Emergency Call Alert
```json
{
  "type": "call_alert",
  "targets": ["field_unit_b"],
  "content": "Emergency dispatch requested."
}
```

### Server → Client Dispatches

#### Authenticated Frame
```json
{
  "type": "authenticated",
  "username": "supervisor_aaron"
}
```

#### Active Roster Update
```json
{
  "type": "active_users",
  "users": [
    { "username": "aaron", "role": "Supervisor", "status": "available" },
    { "username": "user1", "role": "Field Responder", "status": "busy" }
  ]
}
```

---

## 🚢 Production Deployment

### Backend (Gunicorn + Uvicorn)
```bash
gunicorn app:app --workers 4 --worker-class uvicorn.workers.UvicornWorker --bind 0.0.0.0:8000
```

### Frontend (Electron Build)
Compile optimized native system binaries:
```bash
# Build native installer (.exe, .dmg, .AppImage)
npm run build
```

---

## 🤝 Support & Contribution

For bugs, database issues, or active server coordination metrics:
1. Review the local `c:\Users\Igaar\.gemini\antigravity\brain\` task logs.
2. Check the Supervisor Control Console's **Chronological Security Feed**.
3. Verify that your environment CORS origins align with the client domain.

---

**Built with ❤️ for teams that need instant alerts**

*Copyright (c) 2026 Build Right Studios. All rights reserved.*
