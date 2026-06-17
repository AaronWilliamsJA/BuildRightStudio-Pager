# 📡 Pager App - Discord-like Real-time Alert System

A professional on-call pager/alert system built with React, FastAPI, and Electron. Connect your team across multiple devices with real-time messaging, call alerts, and broadcast notifications.

## ✨ Features

- **Global Channel** - Real-time messaging visible to all connected users
- **Direct Messages** - Private 1-to-1 conversations with alert sounds
- **Call Alerts** - Urgent notifications with red highlight and sound
- **Broadcast Alerts** - Emergency notifications in yellow to all users
- **User Presence** - See who's online in real-time
- **Multi-Device** - Connect from desktop, web, or multiple machines
- **WebSocket** - Sub-100ms latency real-time delivery
- **JWT Auth** - Secure token-based authentication
- **Argon2id Hashing** - Industry-standard secure password hashing
- **Supabase Persistence** - Persistent storage via Supabase PostgreSQL
- **Email Notifications** - Automated welcome emails via Resend API

## 🏗 System Architecture

```
Desktop/Web Clients (React + Electron)
        ↓
    WebSocket
        ↓
    FastAPI Backend (Python)
        ↓
  Supabase PostgreSQL (via psycopg v3)
```

## 🚀 Quick Start

### Prerequisites
- **Python 3.9+**
- **Node.js 14+** (for Electron/React)
- **pip** (Python package manager)
- **npm** or **yarn**

### 1️⃣ Backend Setup

```bash
# Install Python dependencies
pip install -r requirements.txt

# Start the server
python app.py
```

**Backend runs on:** `http://localhost:8000`

**API Endpoints:**
- `POST /register` - Create new user
- `POST /login` - Login and get JWT token
- `GET /users` - List all users
- `GET /messages` - Get channel history
- `WebSocket /ws` - Real-time connection

### 2️⃣ Frontend Setup (in another terminal)

```bash
# Install Node dependencies
npm install

# Start React dev server + Electron
npm run dev
```

**Frontend runs on:** `http://localhost:3000`

### 3️⃣ Login

Use one of the default accounts:

| Username | Password   |
|----------|-----------|
| admin    | admin123  |
| user1    | pass123   |

Or **Register** a new account in the app.

## 📁 Project Structure

```
pager-app/
├── app.py                 # FastAPI backend (port 8000)
├── PagerApp.jsx          # React frontend component
├── main.js               # Electron main process
├── package.json          # Node dependencies & scripts
├── requirements.txt      # Python dependencies
├── README.md             # This file
├── .gitignore           # Git ignore rules
└── FLOWCHART.md         # System flowchart (optional)
```

## 🎮 How to Use

### Global Channel
1. Type a message in the input box
2. Click **Send** or press Enter
3. **Everyone** connected sees the message instantly
4. Messages persist for the current session

### Direct Message
1. Click a user in the sidebar (green dot = online)
2. Type your message
3. Click **Send**
4. **Only that user** gets notified with a sound
5. Message appears only in the DM channel

### Call Alert
1. Select a user in the sidebar
2. Click **Call [username]** button
3. RED alert with sound goes to that user
4. Click without selecting user for general call alert

### Broadcast Alert
1. Click **Broadcast** button
2. YELLOW emergency alert goes to **everyone**
3. All users hear alert sound
4. Great for server down / critical incidents

## 🔒 Authentication & Security

- **JWT Tokens** - Secure session management (7-day expiry)
- **Password Hashing** - Secure password storage using Argon2id (`argon2-cffi`)
- **WebSocket Auth** - Token sent on connection
- **CORS Enabled** - Cross-origin requests allowed
- **Resend Integration** - Sends styled welcome emails to registered users

### Database Setup

The backend connects to a persistent **Supabase PostgreSQL** database using `psycopg` (v3). It connects through the session pooler (`aws-1-ap-south-1.pooler.supabase.com:5432`) to bypass IPv6 limitations on Render.

## ⚙️ Configuration

### Change Backend Port

**In `app.py` (last line):**
```python
uvicorn.run(app, host="0.0.0.0", port=8080)  # Change 8000 to 8080
```

**Also update `PagerApp.jsx`:**
```javascript
fetch("http://localhost:8080/users")  // All fetch calls
const wsUrl = `ws://localhost:8080/ws`;  // WebSocket URL
```

### Change Secret Key

**In `app.py`:**
```python
SECRET_KEY = "your-super-secret-key-here"
```

### Customize UI Colors

Edit Tailwind classes in `PagerApp.jsx`:
- Background: `bg-gray-900` → `bg-slate-900`
- Accent: `indigo-600` → `blue-600`
- Call color: `red-600` → `orange-600`

## 🗄 Message Format

### Global Channel Message
```json
{
  "type": "channel_msg",
  "sender": "aaron",
  "content": "New deployment ready",
  "timestamp": "2024-06-14T14:32:00"
}
```

### Direct Message
```json
{
  "type": "dm",
  "sender": "aaron",
  "target": "user1",
  "content": "Can you review the PR?",
  "timestamp": "2024-06-14T14:32:00"
}
```

### Call Alert
```json
{
  "type": "call_alert",
  "sender": "aaron",
  "targets": ["user1", "user2"],
  "content": "Emergency on-call needed",
  "timestamp": "2024-06-14T14:32:00"
}
```

### Broadcast Alert
```json
{
  "type": "broadcast",
  "sender": "aaron",
  "content": "DATABASE IS DOWN - ALL HANDS ON DECK",
  "timestamp": "2024-06-14T14:32:00"
}
```

## 📊 WebSocket Events

### Client → Server
```
{ "type": "channel_msg", "content": "..." }
{ "type": "dm", "target": "user1", "content": "..." }
{ "type": "call_alert", "targets": ["user1"], "content": "..." }
{ "type": "broadcast", "content": "..." }
```

### Server → Client
```
{ "type": "channel_msg", "sender": "...", "content": "...", "timestamp": "..." }
{ "type": "active_users", "users": ["user1", "user2", ...] }
{ "type": "user_join", "username": "user1", "timestamp": "..." }
{ "type": "user_left", "username": "user1", "timestamp": "..." }
{ "type": "call_alert", "sender": "...", "targets": [...], "content": "..." }
{ "type": "broadcast", "sender": "...", "content": "...", "timestamp": "..." }
```

## 🚢 Production Deployment

### Backend (Python)

**Using Gunicorn + Uvicorn:**
```bash
pip install gunicorn
gunicorn app:app --workers 4 --worker-class uvicorn.workers.UvicornWorker --bind 0.0.0.0:8000
```

**Using Docker:**
```dockerfile
FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY app.py .
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]
```

### Frontend (Electron)

**Build distributable:**
```bash
npm run build
```

Creates executables in `/dist/`:
- Windows: `.exe`
- Mac: `.dmg`
- Linux: `.AppImage`

### Environment Variables

Create `.env` file:
```
SECRET_KEY=your-production-secret-key
BACKEND_URL=https://api.your-domain.com
WEBSOCKET_URL=wss://api.your-domain.com/ws
```

## 🐛 Troubleshooting

### WebSocket connection fails
- ✅ Ensure backend is running (`python app.py`)
- ✅ Check backend is on `localhost:8000`
- ✅ Verify firewall isn't blocking port 8000
- ✅ Check browser console for errors

### Sound not playing
- ✅ Check browser audio permissions
- ✅ Ensure speakers are not muted
- ✅ Check Web Audio API is supported

### "Invalid token" error
- ✅ Clear browser storage and re-login
- ✅ Backend may have restarted (invalidates old tokens)
- ✅ Check SECRET_KEY is consistent

### Messages not appearing
- ✅ Verify WebSocket connected (green in sidebar)
- ✅ Check user is online
- ✅ For DM, ensure target user is online

### Electron app won't start
- ✅ Ensure React dev server is running first
- ✅ Try `npm install` to reinstall dependencies
- ✅ Check Node.js version with `node --version`

## 📈 Future Enhancements

- [ ] Database persistence (PostgreSQL/MongoDB)
- [ ] Message encryption (TLS/SSL)
- [ ] File sharing
- [ ] Video/audio calls
- [ ] User profiles with avatars
- [ ] Message reactions/emojis
- [ ] Create custom channels
- [ ] Typing indicators
- [ ] Message search
- [ ] Scheduled announcements
- [ ] Message history export
- [ ] Push notifications
- [ ] Mobile apps (iOS/Android)

## 🤝 Contributing

Feel free to fork and submit PRs for improvements!

## 📝 License

Proprietary License - Copyright (c) 2026 Build Right Studios. All rights reserved. 

Unauthorized copying, distribution, modification, or use of this software without express authorization is strictly prohibited.

## 💬 Support

For issues or questions:
1. Check the troubleshooting section above
2. Check the console for error messages
3. Verify all services are running
4. Create an issue with details

---

**Built with ❤️ for teams that need instant alerts**

Happy paging! 📡
