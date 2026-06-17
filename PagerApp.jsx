import React, { useState, useEffect, useRef } from "react";
import { Bell, Send, Phone, Volume2, LogOut, Users } from "lucide-react";

export default function PagerApp() {
  const [auth, setAuth] = useState(null);
  const [messages, setMessages] = useState([]);
  const [users, setUsers] = useState([]);
  const [input, setInput] = useState("");
  const [selectedUser, setSelectedUser] = useState(null);
  const [ws, setWs] = useState(null);
  const [loginData, setLoginData] = useState({ username: "", password: "" });
  const [isRegistering, setIsRegistering] = useState(false);
  const [activeUsers, setActiveUsers] = useState([]);
  const messagesEndRef = useRef(null);
  const audioRef = useRef(null);

  // Fetch users list
  useEffect(() => {
    fetch("http://localhost:8000/users")
      .then((r) => r.json())
      .then((data) => setUsers(data.users || []))
      .catch((e) => console.error("Failed to fetch users:", e));
  }, []);

  // Scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Handle login
  const handleLogin = async (e) => {
    e.preventDefault();
    const endpoint = isRegistering ? "/register" : "/login";

    try {
      const res = await fetch(`http://localhost:8000${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginData),
      });

      if (!res.ok) {
        alert("Login failed");
        return;
      }

      const data = await res.json();
      setAuth(data);
      connectWebSocket(data.access_token);
    } catch (e) {
      alert("Error: " + e.message);
    }
  };

  // WebSocket connection
  const connectWebSocket = (token) => {
    const wsUrl = `ws://localhost:8000/ws`;
    const socket = new WebSocket(wsUrl);

    socket.onopen = () => {
      socket.send(JSON.stringify({ token }));
    };

    socket.onmessage = (event) => {
      const msg = JSON.parse(event.data);

      if (msg.type === "active_users") {
        setActiveUsers(msg.users.map(u => u.username));
      } else if (msg.type === "user_join") {
        setActiveUsers((prev) => prev.includes(msg.username) ? prev : [...prev, msg.username]);
        setMessages((prev) => [...prev, msg]);
      } else if (msg.type === "user_left") {
        setActiveUsers((prev) => prev.filter(u => u !== msg.username));
        setMessages((prev) => [...prev, msg]);
      } else if (msg.type === "call_alert") {
        // Play alert sound
        playSound();
        setMessages((prev) => [...prev, msg]);
      } else if (msg.type === "broadcast") {
        playSound();
        setMessages((prev) => [...prev, msg]);
      } else if (msg.type === "dm") {
        playSound();
        setMessages((prev) => [...prev, msg]);
      } else {
        setMessages((prev) => [...prev, msg]);
      }
    };

    socket.onerror = () => alert("WebSocket error");
    socket.onclose = () => console.log("WebSocket closed");

    setWs(socket);
  };

  // Play alert sound
  const playSound = () => {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.frequency.value = 800;
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);

    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.5);
  };

  // Send message
  const handleSendMessage = (e) => {
    e.preventDefault();
    if (!input.trim() || !ws) return;

    const msg = {
      type: selectedUser ? "dm" : "channel_msg",
      content: input,
      target: selectedUser,
    };

    ws.send(JSON.stringify(msg));
    setInput("");
  };

  // Send call alert
  const handleCallAlert = () => {
    if (!ws) return;

    const targets = selectedUser ? [selectedUser] : [];

    const msg = {
      type: "call_alert",
      targets,
      content: selectedUser
        ? `Calling ${selectedUser}`
        : "General call alert",
    };

    ws.send(JSON.stringify(msg));
  };

  // Send broadcast alert
  const handleBroadcast = () => {
    if (!ws) return;

    const msg = {
      type: "broadcast",
      content: "ALERT: Broadcast message from " + auth.username,
    };

    ws.send(JSON.stringify(msg));
  };

  // Logout
  const handleLogout = () => {
    if (ws) ws.close();
    setAuth(null);
    setMessages([]);
    setSelectedUser(null);
  };

  // ==================== Render ====================
  if (!auth) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-indigo-900 to-purple-900">
        <div className="bg-gray-900 p-8 rounded-lg shadow-2xl w-96">
          <h1 className="text-3xl font-bold text-white mb-6 text-center">
            📡 Pager
          </h1>

          <form onSubmit={handleLogin} className="space-y-4">
            <input
              type="text"
              placeholder="Username"
              value={loginData.username}
              onChange={(e) =>
                setLoginData({ ...loginData, username: e.target.value })
              }
              className="w-full px-4 py-2 bg-gray-800 text-white rounded border border-gray-700 focus:border-indigo-500 outline-none"
            />
            <input
              type="password"
              placeholder="Password"
              value={loginData.password}
              onChange={(e) =>
                setLoginData({ ...loginData, password: e.target.value })
              }
              className="w-full px-4 py-2 bg-gray-800 text-white rounded border border-gray-700 focus:border-indigo-500 outline-none"
            />

            <button
              type="submit"
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-2 rounded font-semibold transition"
            >
              {isRegistering ? "Create Account" : "Login"}
            </button>
          </form>

          <button
            onClick={() => setIsRegistering(!isRegistering)}
            className="w-full mt-4 text-indigo-400 hover:text-indigo-300 text-sm"
          >
            {isRegistering
              ? "Already have account? Login"
              : "No account? Register"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-gray-900 text-white">
      {/* Sidebar */}
      <div className="w-64 bg-gray-800 border-r border-gray-700 flex flex-col">
        <div className="p-4 border-b border-gray-700">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold text-lg">📡 Pager</h2>
              <p className="text-sm text-gray-400">{auth.username}</p>
            </div>
            <button
              onClick={handleLogout}
              className="p-2 hover:bg-gray-700 rounded"
              title="Logout"
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>

        {/* Active Users */}
        <div className="p-4 border-b border-gray-700">
          <div className="flex items-center gap-2 mb-3">
            <Users size={16} />
            <span className="text-sm font-semibold">Online ({activeUsers.length})</span>
          </div>
          <div className="space-y-2">
            {activeUsers.map((user) => (
              <button
                key={user}
                onClick={() => setSelectedUser(selectedUser === user ? null : user)}
                className={`w-full text-left px-3 py-2 rounded transition ${
                  selectedUser === user
                    ? "bg-indigo-600"
                    : "hover:bg-gray-700"
                }`}
              >
                <span className="inline-block w-2 h-2 bg-green-500 rounded-full mr-2"></span>
                {user}
              </button>
            ))}
          </div>
        </div>

        {/* Quick Actions */}
        <div className="p-4 space-y-2 flex-1">
          <button
            onClick={handleCallAlert}
            className="w-full flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 px-4 py-2 rounded font-semibold transition"
          >
            <Phone size={18} />
            {selectedUser ? `Call ${selectedUser}` : "Call Alert"}
          </button>

          <button
            onClick={handleBroadcast}
            className="w-full flex items-center justify-center gap-2 bg-yellow-600 hover:bg-yellow-700 px-4 py-2 rounded font-semibold transition"
          >
            <Bell size={18} />
            Broadcast
          </button>
        </div>
      </div>

      {/* Main Chat */}
      <div className="flex-1 flex flex-col">
        {/* Header */}
        <div className="bg-gray-800 border-b border-gray-700 px-6 py-4">
          <h2 className="text-xl font-bold">
            {selectedUser ? `💬 ${selectedUser}` : "📢 Global Channel"}
          </h2>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {messages.map((msg, idx) => (
            <div
              key={idx}
              className={`p-3 rounded-lg ${
                msg.type === "call_alert"
                  ? "bg-red-900 border-l-4 border-red-500"
                  : msg.type === "broadcast"
                    ? "bg-yellow-900 border-l-4 border-yellow-500"
                    : msg.type === "user_join" || msg.type === "user_left"
                      ? "bg-gray-700 text-gray-400 text-sm italic"
                      : "bg-gray-800"
              }`}
            >
              {msg.type === "user_join" ? (
                <span>✓ {msg.username} joined</span>
              ) : msg.type === "user_left" ? (
                <span>✗ {msg.username} left</span>
              ) : (
                <>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-indigo-400">
                      {msg.type === "dm_sent" ? `To: ${msg.target}` : msg.sender}
                    </span>
                    <span className="text-xs text-gray-500">
                      {msg.timestamp
                        ? new Date(msg.timestamp).toLocaleTimeString()
                        : ""}
                    </span>
                  </div>
                  <p className="text-white">{msg.content}</p>
                </>
              )}
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>

        {/* Message Input */}
        <div className="bg-gray-800 border-t border-gray-700 p-4">
          <form onSubmit={handleSendMessage} className="flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                selectedUser
                  ? `Message ${selectedUser}...`
                  : "Message global channel..."
              }
              className="flex-1 px-4 py-2 bg-gray-700 text-white rounded border border-gray-600 focus:border-indigo-500 outline-none"
            />
            <button
              type="submit"
              className="bg-indigo-600 hover:bg-indigo-700 px-6 py-2 rounded font-semibold transition flex items-center gap-2"
            >
              <Send size={18} />
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
