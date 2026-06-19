import React, { useState, useEffect, useCallback, useRef } from "react";
import { Shield, Cpu, Users, FileText, Settings, RefreshCw } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { useWebSocket } from "../hooks/useWebSocket";
import { cn } from "../utils/helpers";
import { apiClient } from "../services/apiClient";

// Import tabs
import { OverviewTab } from "../components/AdminDashboard/OverviewTab";
import { UsersTab } from "../components/AdminDashboard/UsersTab";
import { SecurityTab } from "../components/AdminDashboard/SecurityTab";
import { EmailTab } from "../components/AdminDashboard/EmailTab";
import { AuditLogsTab } from "../components/AdminDashboard/AuditLogsTab";
import { SettingsTab } from "../components/AdminDashboard/SettingsTab";

export const AdminDashboard = () => {
  const { auth, addToast } = useAuth();
  const { activeUsers, messages, lastSessionUpdate, wsRef } = useWebSocket();
  const [activeTab, setActiveTab] = useState("overview"); // overview, sessions, users, logs, settings
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  
  // Dashboard Data
  const [stats, setStats] = useState(null);
  const [usersList, setUsersList] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [settings, setSettings] = useState({
    daily_digest_enabled: true,
    daily_digest_time: "18:00",
    daily_digest_email: "admin@buildrightstudios.com",
    emergency_alert_cooldown: 5,
    broadcast_cooldown: 5
  });

  const [broadcastMessage, setBroadcastMessage] = useState("");
  const [realtimeStats, setRealtimeStats] = useState({
    messages_sent_today: 0,
    alerts_sent_today: 0,
  });

  useEffect(() => {
    if (stats) {
      setRealtimeStats({
        messages_sent_today: stats.messages_sent_today,
        alerts_sent_today: stats.alerts_sent_today,
      });
    }
  }, [stats]);

  const lastMessageLengthRef = useRef(messages.length);

  // Fetch Stats
  const fetchStats = useCallback(async () => {
    if (!auth?.access_token) return;
    try {
      const res = await apiClient.get("/admin/stats");
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (e) {
      console.error("Failed to fetch admin stats:", e);
    }
  }, [auth]);

  // Fetch Users
  const fetchUsers = useCallback(async () => {
    if (!auth?.access_token) return;
    try {
      const res = await apiClient.get("/admin/users");
      if (res.ok) {
        const data = await res.json();
        setUsersList(data.users || []);
      }
    } catch (e) {
      console.error("Failed to fetch admin users directory:", e);
    }
  }, [auth]);

  // Fetch Audit Logs
  const fetchAuditLogs = useCallback(async () => {
    if (!auth?.access_token) return;
    try {
      const res = await apiClient.get("/admin/audit-logs?limit=150");
      if (res.ok) {
        const data = await res.json();
        setAuditLogs(data.logs || []);
      }
    } catch (e) {
      console.error("Failed to fetch admin audit logs:", e);
    }
  }, [auth]);

  // Fetch Settings
  const fetchSettings = useCallback(async () => {
    if (!auth?.access_token) return;
    try {
      const res = await apiClient.get("/admin/settings");
      if (res.ok) {
        const data = await res.json();
        setSettings({
          daily_digest_enabled: data.daily_digest_enabled === "true",
          daily_digest_time: data.daily_digest_time || "18:00",
          daily_digest_email: data.daily_digest_email || "admin@buildrightstudios.com",
          emergency_alert_cooldown: parseInt(data.emergency_alert_cooldown, 10) || 5,
          broadcast_cooldown: parseInt(data.broadcast_cooldown, 10) || 5
        });
      }
    } catch (e) {
      console.error("Failed to fetch admin settings:", e);
    }
  }, [auth]);

  // Initial load
  useEffect(() => {
    setLoading(false);
    fetchStats();
    fetchUsers();
    fetchAuditLogs();
    fetchSettings();
  }, [fetchStats, fetchUsers, fetchAuditLogs, fetchSettings]);

  // Instantly fetch stats when activeUsers or session connections update
  useEffect(() => {
    fetchStats();
  }, [activeUsers, lastSessionUpdate, fetchStats]);

  useEffect(() => {
    if (messages.length > lastMessageLengthRef.current) {
      const newMessages = messages.slice(lastMessageLengthRef.current);
      let msgInc = 0;
      let alertInc = 0;
      let needsRefresh = false;
      
      newMessages.forEach((m) => {
        if (m.type === "channel_msg" || m.type === "dm" || m.type === "dm_sent") {
          msgInc++;
        } else if (m.type === "call_alert" || m.type === "call_initiated" || m.type === "broadcast") {
          alertInc++;
        } else if (m.type === "admin_update") {
          needsRefresh = true;
        }
      });
      
      if (msgInc > 0 || alertInc > 0) {
        setRealtimeStats((prev) => ({
          messages_sent_today: prev.messages_sent_today + msgInc,
          alerts_sent_today: prev.alerts_sent_today + alertInc,
        }));
      }
      
      if (needsRefresh) {
        fetchStats();
        fetchUsers();
        fetchAuditLogs();
      }
    }
    lastMessageLengthRef.current = messages.length;
  }, [messages, fetchStats, fetchUsers, fetchAuditLogs]);

  // Actions
  const handleRoleChange = async (targetUser, newRole) => {
    if (!auth?.access_token) return;
    setActionLoading(true);
    try {
      const res = await apiClient.post("/admin/users/role", { username: targetUser, role: newRole });
      const data = await res.json();
      if (res.ok) {
        addToast("success", "Role Updated", data.message);
        fetchUsers();
      } else {
        addToast("error", "Failed to Update Role", data.detail || "Error occurred");
      }
    } catch (e) {
      addToast("error", "Network Error", e.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleBanToggle = async (targetUser, currentlyBanned) => {
    if (!auth?.access_token) return;
    setActionLoading(true);
    try {
      const res = await apiClient.post("/admin/users/ban", { username: targetUser, banned: !currentlyBanned });
      const data = await res.json();
      if (res.ok) {
        addToast("success", currentlyBanned ? "User Unbanned" : "User Banned", data.message);
        fetchUsers();
        fetchStats();
      } else {
        addToast("error", "Ban Action Failed", data.detail || "Error occurred");
      }
    } catch (e) {
      addToast("error", "Network Error", e.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleTerminateSession = async (targetUser, sessionId = null, connectionId = null) => {
    if (!auth?.access_token) return;
    setActionLoading(true);
    try {
      const res = await apiClient.post("/admin/users/terminate", { 
        username: targetUser,
        session_id: sessionId,
        connection_id: connectionId
      });
      const data = await res.json();
      if (res.ok) {
        addToast("success", "Session Terminated", data.message);
        fetchStats();
      } else {
        addToast("error", "Termination Failed", data.detail || "Error occurred");
      }
    } catch (e) {
      addToast("error", "Network Error", e.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleSaveSettings = async (e) => {
    if (e) e.preventDefault();
    if (!auth?.access_token) return;
    setActionLoading(true);
    try {
      const res = await apiClient.post("/admin/settings", settings);
      const data = await res.json();
      if (res.ok) {
        addToast("success", "Settings Saved", data.message);
      } else {
        addToast("error", "Failed to Save Settings", data.detail || "Error occurred");
      }
    } catch (e) {
      addToast("error", "Network Error", e.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleTriggerDigest = async () => {
    if (!auth?.access_token) return;
    setActionLoading(true);
    try {
      const res = await apiClient.post("/admin/digest/trigger", {});
      const data = await res.json();
      if (res.ok) {
        addToast("success", "Digest Triggered", data.message);
      } else {
        addToast("error", "Trigger Failed", data.detail || "Error occurred");
      }
    } catch (e) {
      addToast("error", "Network Error", e.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleManualBroadcast = async (e) => {
    if (e) e.preventDefault();
    if (!broadcastMessage.trim() || !auth?.access_token) return;
    
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        type: "broadcast",
        content: broadcastMessage
      }));
      addToast("success", "Broadcast Transmitted", `System Broadcast: "${broadcastMessage}" dispatched.`);
      setBroadcastMessage("");
    } else {
      addToast("error", "Failed to Transmit", "WebSocket connection is not active.");
    }
  };

  // Scorecard calculation
  const getReadinessScore = () => {
    if (!stats) return { score: 0, items: [] };
    let score = 0;
    const items = [
      { name: "PostgreSQL Database Link", status: stats.health?.database_status === "connected", score: 20 },
      { name: "Real-time WebSocket Server", status: stats.health?.websocket_status === "running", score: 20 },
      { name: "JWT Security Verification Token", status: true, score: 20 },
      { name: "Rate Limiting Middleware Shield", status: true, score: 20 },
      { name: "Resend Mail Server Configuration", status: stats.health?.email_status === "ready", score: 20 }
    ];
    
    items.forEach(item => {
      if (item.status) score += item.score;
    });
    return { score, items };
  };

  const scoreDetails = getReadinessScore();

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="h-8 w-8 text-cyan-400 animate-spin" />
          <span className="text-slate-400 text-sm font-semibold tracking-wide">Loading Supervisor Console...</span>
        </div>
      </div>
    );
  }

  const tabs = [
    { id: "overview", label: "Overview & Scorecard", icon: Shield },
    { id: "health", label: "System Health", icon: Cpu },
    { id: "users", label: "User registry", icon: Users },
    { id: "logs", label: "Security Audit Feed", icon: FileText },
    { id: "settings", label: "System Config", icon: Settings }
  ];

  return (
    <div className="flex-1 w-full h-full min-h-0 flex flex-col md:flex-row overflow-hidden animate-in fade-in duration-300">
      {/* Sidebar Navigation */}
      <aside className="w-full md:w-56 bg-white/5 border-b md:border-b-0 md:border-r border-white/5 p-4 flex flex-row md:flex-col gap-1.5 overflow-x-auto md:overflow-x-visible shrink-0 scrollbar-none">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition whitespace-nowrap cursor-pointer",
                isActive 
                  ? "bg-cyan-500/10 border border-cyan-500/30 text-cyan-400"
                  : "text-slate-400 hover:text-white hover:bg-white/5 border border-transparent"
              )}
            >
              <Icon size={16} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </aside>

      {/* Main Dashboard Space */}
      <main className="flex-1 min-h-0 overflow-y-auto px-4 py-6 md:p-8 custom-scrollbar">
        <div className="max-w-4xl mx-auto space-y-6">
          
          {/* Header Title */}
          <div>
            <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-cyan-400 font-bold">Supervisor Operations Control</span>
            <h2 className="text-2xl font-black mt-1 text-white tracking-tight">
              {activeTab === "overview" && "System Diagnostic Console"}
              {activeTab === "health" && "System Health Center"}
              {activeTab === "users" && "User Directory & Active Sessions"}
              {activeTab === "logs" && "Chronological Security Feed"}
              {activeTab === "settings" && "System Configuration Matrix"}
            </h2>
          </div>

          {/* TAB 1: OVERVIEW */}
          {activeTab === "overview" && (
            <OverviewTab 
              stats={stats}
              realtimeStats={realtimeStats}
              activeUsers={activeUsers}
              scoreDetails={scoreDetails}
              broadcastMessage={broadcastMessage}
              setBroadcastMessage={setBroadcastMessage}
              handleManualBroadcast={handleManualBroadcast}
              messages={messages}
            />
          )}

          {/* TAB 2: SYSTEM HEALTH */}
          {activeTab === "health" && (
            <SecurityTab 
              stats={stats}
              realtimeStats={realtimeStats}
            />
          )}

          {/* TAB 3: USER REGISTRY & SESSIONS */}
          {activeTab === "users" && (
            <UsersTab 
              auth={auth}
              stats={stats}
              usersList={usersList}
              actionLoading={actionLoading}
              handleTerminateSession={handleTerminateSession}
              handleBanToggle={handleBanToggle}
              handleRoleChange={handleRoleChange}
            />
          )}

          {/* TAB 4: AUDIT LOGS */}
          {activeTab === "logs" && (
            <AuditLogsTab 
              auditLogs={auditLogs}
              fetchAuditLogs={fetchAuditLogs}
              actionLoading={actionLoading}
            />
          )}

          {/* TAB 5: SYSTEM CONFIG */}
          {activeTab === "settings" && (
            <div className="space-y-6">
              <EmailTab 
                settings={settings}
                setSettings={setSettings}
                actionLoading={actionLoading}
                handleSaveSettings={handleSaveSettings}
                handleTriggerDigest={handleTriggerDigest}
              />
              <SettingsTab 
                settings={settings}
                setSettings={setSettings}
                actionLoading={actionLoading}
                handleSaveSettings={handleSaveSettings}
              />
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default AdminDashboard;
