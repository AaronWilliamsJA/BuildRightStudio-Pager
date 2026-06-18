import React, { useState, useRef, useEffect, useCallback } from "react";
import { LogOut, Shield, MessageSquare, Activity, Settings } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { useNotifications } from "../hooks/useNotifications";
import { usePresence } from "../hooks/usePresence";
import { useDispatch } from "../hooks/useDispatch";
import { useResize } from "../hooks/useResize";
import { MessageList } from "../components/MessageList";
import { UserSidebar } from "../components/UserSidebar";
import { AlertPanel } from "../components/AlertPanel";
import { DispatchPanel } from "../components/DispatchPanel";
import { isAdminRole } from "../utils/permissions";
import { STATUS_COLORS } from "../utils/constants";
import { AdminDashboard } from "./AdminDashboard";
import { SettingsPage } from "./SettingsPage";

export const DispatchPage = ({ setView }) => {
  const { auth, handleLogout } = useAuth();
  const { toasts } = useNotifications();
  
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
  const [subView, setSubView] = useState("chat"); // chat, dashboard, settings
  
  const listRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const [isTypingSent, setIsTypingSent] = useState(false);
  const [containerRef, { width, height }] = useResize();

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
    const textVal = message.content || "";
    const lines = Math.ceil(textVal.length / 55) || 1;
    return 65 + lines * 22;
  }, []);

  const typingUsernames = Object.keys(typingUsers).filter(
    (username) => typingUsers[username] && username !== auth?.username
  );

  const activeUsersCount = activeUsers ? activeUsers.length : 0;
  const showDashboardIcon = auth && isAdminRole(auth.role);

  return (
    <div className="relative min-h-screen bg-slate-950 text-white flex flex-col">
      {/* Toasts overlay */}
      <AlertPanel toasts={toasts} onCloseToast={(id) => toasts.filter((t) => t.id !== id)} />

      {/* Slide-over User Sidebar */}
      <UserSidebar 
        isOpen={isSidebarOpen} 
        onClose={() => setIsSidebarOpen(false)} 
        activeUsers={activeUsers || []} 
        selectedUser={selectedUser}
        setSelectedUser={setSelectedUser}
      />

      <div className="flex flex-col h-[calc(100vh-2rem)] max-w-5xl mx-auto px-4 pt-4 pb-2 w-full">
        {/* Minimal Header */}
        <header className="flex items-center justify-between mb-2 pb-4 border-b border-white/5">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-lg bg-indigo-500/20 flex items-center justify-center border border-indigo-500/30">
              <Shield className="h-4 w-4 text-indigo-400" />
            </div>
            <h1 className="text-lg font-semibold tracking-tight">Dispatch Hub</h1>
          </div>
          
          <div className="flex items-center gap-5">
            {/* View navigation icons */}
            <div className="flex items-center gap-3 bg-white/5 border border-white/10 rounded-full px-3 py-1">
              <button 
                onClick={() => setSubView("chat")}
                className={`p-1 rounded-full hover:text-white transition ${subView === "chat" ? "text-cyan-400" : "text-slate-400"}`}
                title="Global Chat"
              >
                <MessageSquare size={16} />
              </button>
              {showDashboardIcon && (
                <button 
                  onClick={() => setSubView("dashboard")}
                  className={`p-1 rounded-full hover:text-white transition ${subView === "dashboard" ? "text-cyan-400" : "text-slate-400"}`}
                  title="Supervisor Analytics"
                >
                  <Activity size={16} />
                </button>
              )}
              <button 
                onClick={() => setSubView("settings")}
                className={`p-1 rounded-full hover:text-white transition ${subView === "settings" ? "text-cyan-400" : "text-slate-400"}`}
                title="Profile & Status"
              >
                <Settings size={16} />
              </button>
            </div>

            {/* Status Selector */}
            {subView === "chat" && (
              <div className="relative flex items-center gap-2 bg-white/5 border border-white/10 rounded-full px-3 py-1.5 hover:bg-white/10 transition focus-within:ring-2 focus-within:ring-emerald-500/50">
                <span className={`h-2 w-2 rounded-full ${STATUS_COLORS[myStatus] || "bg-emerald-400"}`} />
                <select
                  value={myStatus}
                  onChange={(e) => handleStatusChange(e.target.value)}
                  className="bg-transparent text-xs text-white focus:outline-none cursor-pointer border-none font-medium pr-2 outline-none"
                >
                  <option value="available" className="bg-slate-900 text-white">Available</option>
                  <option value="busy" className="bg-slate-900 text-white">Busy</option>
                  <option value="dnd" className="bg-slate-900 text-white">Do Not Disturb</option>
                </select>
              </div>
            )}

            {/* Logout button */}
            <button
              onClick={() => handleLogout(wsRef, null, setSelectedUser, setView, null, null, null, typingTimeoutRef)}
              className="text-slate-400 hover:text-white transition"
              title="Logout"
            >
              <LogOut size={18} />
            </button>
          </div>
        </header>

        {/* Dynamic Sub-view Workspace */}
        <main className="flex-1 flex flex-col relative overflow-hidden">
          {subView === "chat" && (
            messages.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center px-4 animate-in fade-in duration-1000">
                <h2 className="text-3xl font-medium tracking-tight text-white mb-3">How can I help today?</h2>
                <p className="text-slate-400">Type a message, select a user, or trigger an alert to begin.</p>
              </div>
            ) : (
              <div ref={containerRef} className="flex-1 w-full h-full min-h-0 relative px-2 py-6 pr-4">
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
            )
          )}

          {subView === "dashboard" && <AdminDashboard />}

          {subView === "settings" && <SettingsPage />}
        </main>

        {/* Dispatch Controls (only visible in chat subview) */}
        {subView === "chat" && (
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
        )}
      </div>
    </div>
  );
};
export default DispatchPage;
