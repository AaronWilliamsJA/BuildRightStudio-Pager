import React, { useState, useRef, useEffect, useCallback } from "react";
import { LogOut, Shield, MessageSquare, Activity, Settings, Menu, X, RefreshCw } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { useNotifications } from "../hooks/useNotifications";
import { usePresence } from "../hooks/usePresence";
import { useDispatch } from "../hooks/useDispatch";
import { useResize } from "../hooks/useResize";
import { useWebSocket } from "../hooks/useWebSocket";
import { useNavigate, useLocation } from "react-router-dom";
import { MessageList } from "../components/MessageList";
import { AlertPanel } from "../components/AlertPanel";
import { DispatchPanel } from "../components/DispatchPanel";
import { isAdminRole } from "../utils/permissions";
import { STATUS_COLORS } from "../utils/constants";
import { AdminDashboard } from "./AdminDashboard";
import { SettingsPage } from "./SettingsPage";
import { ConnectionStatusBar } from "../components/ConnectionStatusBar";

export const DispatchPage = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { auth, handleLogout } = useAuth();
  const { toasts } = useNotifications();
  const { connState } = useWebSocket();
  
  const {
    activeUsers,
    typingUsers,
    sendTypingNotification,
    myStatus,
    handleStatusChange,
  } = usePresence();

  const {
    handleSendMessage,
    handleCallAlert,
    handleBroadcast,
    callCooldown,
    broadcastCooldown,
    selectedUser,
    setSelectedUser,
    messages,
    wsRef,
    acknowledgedAlerts,
    handleAcknowledgeAlert
  } = useDispatch();

  const [input, setInput] = useState("");
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  
  const subView = pathname.includes("/admin") 
    ? "dashboard" 
    : (pathname.includes("/settings") ? "settings" : "chat");
  
  const listRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const [isTypingSent, setIsTypingSent] = useState(false);
  const [containerRef, { width, height }] = useResize();
  const [hasConnectedOnce, setHasConnectedOnce] = useState(false);

  useEffect(() => {
    if (connState === "AUTHENTICATED") {
      setHasConnectedOnce(true);
    }
  }, [connState]);

  // Scroll to bottom on new messages
  useEffect(() => {
    if (messages && messages.length > 0 && listRef.current) {
      listRef.current.scrollToRow({ index: messages.length - 1, align: "end" });
    }
  }, [messages]);

  const handleInputChange = (e) => {
    const val = e.target.value;
    setInput(val);
    
    if (val.trim() === "") {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      sendTypingNotification(false);
      setIsTypingSent(false);
      return;
    }

    if (!isTypingSent) {
      setIsTypingSent(true);
      sendTypingNotification(true);
    }

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      sendTypingNotification(false);
      setIsTypingSent(false);
    }, 1500);
  };

  const onSendMessage = (text) => {
    handleSendMessage(text);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    sendTypingNotification(false);
    setIsTypingSent(false);
  };

  const getRowHeight = useCallback((index, rowProps) => {
    const { messages: listMsgs } = rowProps;
    const message = listMsgs[index];
    if (!message) return 80;
    if (message.type === "user_join" || message.type === "user_left") {
      return 55;
    }
    if (message.type === "broadcast" || message.type === "call_initiated" || message.type === "call_alert") {
      return 180;
    }

    const prevMessage = index > 0 ? listMsgs[index - 1] : null;
    const isNormalType = message.type !== "user_join" && 
                         message.type !== "user_left" && 
                         message.type !== "broadcast" && 
                         message.type !== "call_initiated" && 
                         message.type !== "call_alert";
                         
    const isPrevNormalType = prevMessage && 
                             prevMessage.type !== "user_join" && 
                             prevMessage.type !== "user_left" && 
                             prevMessage.type !== "broadcast" && 
                             prevMessage.type !== "call_initiated" && 
                             prevMessage.type !== "call_alert";

    let isGrouped = false;
    if (isNormalType && isPrevNormalType && prevMessage.sender === message.sender && prevMessage.type === message.type) {
      try {
        const timeDiff = (new Date(message.timestamp) - new Date(prevMessage.timestamp)) / 1000;
        if (timeDiff >= 0 && timeDiff < 300) {
          isGrouped = true;
        }
      } catch (e) {}
    }

    const textVal = message.content || "";
    const lines = Math.ceil(textVal.length / 65) || 1;

    if (isGrouped) {
      return 26 + lines * 20;
    } else {
      return 56 + lines * 20;
    }
  }, []);

  const typingUsernames = Object.keys(typingUsers).filter(
    (username) => typingUsers[username] && username !== auth?.username
  );

  const activeUsersCount = activeUsers ? activeUsers.length : 0;
  const showDashboardIcon = auth && isAdminRole(auth.role);

  if (!hasConnectedOnce && (connState === "CONNECTING" || connState === "AUTHENTICATING")) {
    return (
      <div 
        className="min-h-screen flex flex-col items-center justify-center font-light text-white relative w-full"
        style={{ background: "radial-gradient(ellipse at top left, rgba(56,189,248,0.06) 0%, transparent 45%), radial-gradient(ellipse at bottom right, rgba(99,102,241,0.08) 0%, transparent 50%), #020617" }}
      >
        <div className="flex flex-col items-center gap-4 text-center">
          <RefreshCw className="h-10 w-10 text-cyan-400 animate-spin" />
          <h2 className="text-xl font-bold tracking-tight text-white mt-2">Synchronizing Dispatch Terminal</h2>
          <p className="text-slate-400 text-xs max-w-xs leading-relaxed">
            Connecting to secure WebSocket gateways and loading incident registries...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-[#09090b] text-white flex overflow-hidden font-sans w-full">
      {/* Toast alerts */}
      <AlertPanel toasts={toasts} onCloseToast={(id) => toasts.filter((t) => t.id !== id)} />

      {/* Mobile Drawer Backdrop */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 z-40 bg-black/60 md:hidden backdrop-blur-sm"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar (Permanent on Desktop, Drawer on Mobile) */}
      <aside className={`
        fixed inset-y-0 left-0 z-50 w-[260px] bg-[#0c0c0f] border-r border-white/5 flex flex-col transition-transform duration-300 shrink-0
        md:relative md:translate-x-0 md:z-30 md:flex
        ${isSidebarOpen ? "translate-x-0" : "-translate-x-full"}
      `}>
        {/* Sidebar Header */}
        <div className="h-16 flex items-center justify-between px-6 border-b border-white/5">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-lg bg-indigo-500/20 flex items-center justify-center border border-indigo-500/30">
              <Shield className="h-4 w-4 text-indigo-400" />
            </div>
            <span className="font-bold text-sm tracking-wide text-slate-200 uppercase">Dispatch Hub</span>
          </div>
          <button 
            className="md:hidden text-slate-400 hover:text-white transition"
            onClick={() => setIsSidebarOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        {/* User presence selector */}
        <div className="p-4 border-b border-white/5">
          <div className="bg-white/[0.02] border border-white/5 rounded-2xl p-4 flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-sm font-semibold truncate text-slate-200">{auth?.username}</span>
              <span className="text-[10px] uppercase tracking-wider font-mono text-slate-500">{auth?.role}</span>
            </div>
            <div className="relative flex items-center gap-2 bg-white/5 border border-white/10 rounded-xl px-3 py-2 hover:bg-white/10 transition">
              <span className={`h-2.5 w-2.5 rounded-full ${STATUS_COLORS[myStatus] || "bg-emerald-400"}`} />
              <select
                value={myStatus}
                onChange={(e) => handleStatusChange(e.target.value)}
                className="bg-transparent text-xs text-white focus:outline-none cursor-pointer border-none font-medium pr-2 outline-none w-full"
              >
                <option value="available" className="bg-slate-950 text-white">Available</option>
                <option value="busy" className="bg-slate-950 text-white">Busy</option>
                <option value="dnd" className="bg-slate-950 text-white">Do Not Disturb</option>
              </select>
            </div>
          </div>
        </div>

        {/* Navigation links */}
        <nav className="p-4 space-y-1.5 border-b border-white/5">
          <button
            onClick={() => { navigate("/dispatch"); setIsSidebarOpen(false); }}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition ${
              subView === "chat" 
                ? "bg-indigo-500/10 text-cyan-400 border border-indigo-500/20" 
                : "text-slate-400 hover:text-white hover:bg-white/[0.02]"
            }`}
          >
            <MessageSquare size={16} />
            <span>Global Chat</span>
          </button>
          
          {showDashboardIcon && (
            <button
              onClick={() => { navigate("/dispatch/admin"); setIsSidebarOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition ${
                subView === "dashboard" 
                  ? "bg-indigo-500/10 text-cyan-400 border border-indigo-500/20" 
                  : "text-slate-400 hover:text-white hover:bg-white/[0.02]"
              }`}
            >
              <Activity size={16} />
              <span>Supervisor Console</span>
            </button>
          )}

          <button
            onClick={() => { navigate("/dispatch/settings"); setIsSidebarOpen(false); }}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition ${
              subView === "settings" 
                ? "bg-indigo-500/10 text-cyan-400 border border-indigo-500/20" 
                : "text-slate-400 hover:text-white hover:bg-white/[0.02]"
            }`}
          >
            <Settings size={16} />
            <span>Settings & SOP</span>
          </button>
        </nav>

        {/* Online Responders Roster */}
        <div className="flex-1 flex flex-col min-h-0">
          <div className="px-6 py-4 flex items-center justify-between text-[11px] font-semibold text-slate-500 tracking-wider uppercase">
            <span>Online Responders ({activeUsersCount})</span>
          </div>
          <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-2 pr-2 custom-scrollbar">
            {activeUsers.length === 0 ? (
              <p className="text-xs text-slate-600 text-center py-8 font-mono">No other units active.</p>
            ) : (
              activeUsers.map((userObj, idx) => {
                const username = typeof userObj === "string" ? userObj : userObj.username;
                const role = typeof userObj === "string" ? "Field Responder" : userObj.role || "Field Responder";
                const status = typeof userObj === "string" ? "available" : userObj.status || "available";
                const isSelected = selectedUser === username;

                return (
                  <div
                    key={idx}
                    onClick={() => {
                      setSelectedUser(isSelected ? null : username);
                      setIsSidebarOpen(false);
                    }}
                    className={`p-3 rounded-xl border transition cursor-pointer flex items-center justify-between ${
                      isSelected
                        ? "bg-indigo-500/10 border-indigo-500/30 text-white"
                        : "bg-white/[0.02] border-white/5 text-slate-300 hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="text-xs font-semibold truncate">{username}</span>
                      <span className="text-[9px] text-slate-500 uppercase tracking-wider truncate font-mono">{role}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`h-2.5 w-2.5 rounded-full ${STATUS_COLORS[status] || "bg-emerald-400"}`} />
                      <span className="text-[10px] text-slate-500 capitalize">{status}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </aside>

      {/* Main Workspace Column */}
      <div className="flex-1 flex flex-col h-screen min-w-0 overflow-hidden bg-[#09090b]">
        {/* Workspace Header */}
        <header className="h-16 flex items-center justify-between px-6 border-b border-white/5 shrink-0 bg-[#0c0c0f]">
          <div className="flex items-center gap-3">
            <button 
              className="md:hidden text-slate-400 hover:text-white transition p-1 rounded-lg hover:bg-white/5"
              onClick={() => setIsSidebarOpen(true)}
            >
              <Menu size={18} />
            </button>
            <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
              {subView === "chat" 
                ? (selectedUser ? `🔒 Private DM: ${selectedUser}` : "💬 Global Dispatch Stream")
                : (subView === "dashboard" ? "📊 Supervisor Console" : "⚙️ Settings & System SOP")
              }
            </h2>
            {subView === "chat" && selectedUser && (
              <button 
                onClick={() => setSelectedUser(null)}
                className="text-[10px] bg-white/5 border border-white/10 hover:bg-white/10 hover:text-white text-slate-300 px-2.5 py-1 rounded-full transition ml-2 font-mono uppercase font-bold"
              >
                Return to Global
              </button>
            )}
          </div>

          <div className="flex items-center gap-4">
            {/* Live Connection status badge */}
            <div className="flex items-center gap-2 bg-white/[0.02] border border-white/5 px-3 py-1.5 rounded-full">
              <span className="relative flex h-2 w-2">
                <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  connState === "AUTHENTICATED" ? "bg-emerald-400" : (connState === "DISCONNECTED" ? "bg-rose-500" : "bg-amber-400")
                }`} />
                <span className={`relative inline-flex rounded-full h-2 w-2 ${
                  connState === "AUTHENTICATED" ? "bg-emerald-500" : (connState === "DISCONNECTED" ? "bg-rose-600" : "bg-amber-500")
                }`} />
              </span>
              <span className="text-[10px] font-mono font-bold tracking-wider text-slate-400 uppercase">
                {connState === "AUTHENTICATED" ? "Connected (dispatch-cjus)" : (connState === "DISCONNECTED" ? "Offline" : "Syncing...")}
              </span>
            </div>

            {/* Logout */}
            <button
              onClick={() => {
                handleLogout(wsRef, null, setSelectedUser, null, null, null, null, typingTimeoutRef);
                navigate("/login");
              }}
              className="text-slate-400 hover:text-white transition p-1.5 rounded-lg hover:bg-white/5"
              title="Logout"
            >
              <LogOut size={16} />
            </button>
          </div>
        </header>

        {/* Dynamic Inner View */}
        <main className="flex-1 flex flex-col min-h-0 relative overflow-hidden">
          {subView === "chat" && (
            <>
              {/* Chat Messages Log */}
              <div className="flex-1 min-h-0 w-full relative">
                {messages.filter((m) => m.type !== "user_join" && m.type !== "user_left").length === 0 ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
                    <div className="h-12 w-12 rounded-2xl bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20 mb-4 animate-pulse">
                      <Shield className="h-6 w-6 text-indigo-400" />
                    </div>
                    <h3 className="text-base font-bold text-white mb-1">Incident Transmission Log</h3>
                    <p className="text-xs text-slate-500 max-w-sm">
                      {selectedUser 
                        ? `This is the start of your secure direct message channel with ${selectedUser}.`
                        : "Ready for secure transmissions. All alerts and messages are logged to the central database."
                      }
                    </p>
                  </div>
                ) : (
                  <div ref={containerRef} className="absolute inset-0 w-full h-full min-h-0 px-2 py-4">
                    {height > 0 && (
                      <MessageList
                        listRef={listRef}
                        height={height}
                        width={width}
                        messages={messages}
                        username={auth?.username}
                        setSelectedUser={setSelectedUser}
                        ws={wsRef.current}
                        getRowHeight={getRowHeight}
                        acknowledgedAlerts={acknowledgedAlerts}
                        handleAcknowledgeAlert={handleAcknowledgeAlert}
                      />
                    )}
                  </div>
                )}
              </div>

              {/* Message Input form directly at the bottom */}
              <div className="px-6 pb-6 shrink-0 bg-[#09090b]">
                <DispatchPanel
                  input={input}
                  setInput={setInput}
                  handleInputChange={handleInputChange}
                  handleSendMessage={onSendMessage}
                  selectedUser={selectedUser}
                  setSelectedUser={setSelectedUser}
                  handleCallAlert={handleCallAlert}
                  handleBroadcast={handleBroadcast}
                  callCooldown={callCooldown}
                  broadcastCooldown={broadcastCooldown}
                  typingUsernames={typingUsernames}
                  activeUsersCount={activeUsersCount}
                  onOpenSidebar={() => setIsSidebarOpen(true)}
                />
              </div>
            </>
          )}

          {subView === "dashboard" && (
            <div className="flex-1 overflow-y-auto custom-scrollbar p-6">
              <AdminDashboard />
            </div>
          )}

          {subView === "settings" && (
            <div className="flex-1 overflow-y-auto custom-scrollbar p-6">
              <SettingsPage />
            </div>
          )}
        </main>
      </div>
      <ConnectionStatusBar />
    </div>
  );
};

export default DispatchPage;
