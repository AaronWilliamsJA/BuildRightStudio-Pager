import React, { useState, useEffect, useRef } from "react";
import { ShieldAlert, CheckCircle, XCircle, ArrowRight, Shield, Activity } from "lucide-react";
import { GlassCard } from "../GlassCard";

export const OverviewTab = ({
  stats,
  realtimeStats,
  activeUsers,
  scoreDetails,
  broadcastMessage,
  setBroadcastMessage,
  handleManualBroadcast,
  messages,
}) => {
  const [liveFeed, setLiveFeed] = useState([]);
  const lastMessageLengthRef = useRef(messages.length);

  // Initialize live feed from audit logs on load
  useEffect(() => {
    if (stats?.recent_audit_logs) {
      setLiveFeed(stats.recent_audit_logs.slice(0, 10));
    }
  }, [stats]);

  // Prepend real-time events as they arrive via WebSocket
  useEffect(() => {
    if (messages.length > lastMessageLengthRef.current) {
      const newMsgs = messages.slice(lastMessageLengthRef.current);
      const newEvents = [];
      
      newMsgs.forEach((m) => {
        if (m.type === "admin_update") {
          newEvents.push({
            username: m.username || "System",
            action: m.action || "Event",
            timestamp: m.timestamp || new Date().toISOString(),
            details: m.details || `${m.username} executed ${m.action}`
          });
        }
      });

      if (newEvents.length > 0) {
        setLiveFeed((prev) => [...newEvents, ...prev].slice(0, 10));
      }
    }
    lastMessageLengthRef.current = messages.length;
  }, [messages]);

  return (
    <div className="space-y-6">
      {/* Telemetry Metrics Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 animate-in slide-in-from-top-4 duration-300">
        {[
          { label: "Active Field Units", value: activeUsers.length, desc: "Synchronized nodes" },
          { label: "Alerts Dispatched Today", value: realtimeStats.alerts_sent_today, desc: "Voice & Broadcast" },
          { label: "Messages Exchanged", value: realtimeStats.messages_sent_today, desc: "Global & DMs" },
          { label: "System Uptime", value: stats ? `${Math.round(stats.system_uptime_seconds / 3600)}h` : "N/A", desc: "Continuous monitoring" }
        ].map((stat, idx) => (
          <div key={idx} className="bg-white/5 border border-white/5 rounded-2xl p-4">
            <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider block">{stat.label}</span>
            <span className="text-3xl font-black text-white tracking-tight mt-2 block">{stat.value}</span>
            <span className="text-[10px] text-slate-400 mt-1 block">{stat.desc}</span>
          </div>
        ))}
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* Scorecard Card */}
        <GlassCard className="p-6 rounded-2xl md:col-span-2 flex flex-col justify-between animate-in slide-in-from-left-4 duration-300">
          <div>
            <h3 className="text-base font-bold text-white mb-2 flex items-center gap-2">
              <ShieldAlert size={18} className="text-cyan-400" /> Production Readiness Scorecard
            </h3>
            <p className="text-slate-400 text-xs mb-4">Evaluates security controls, active rate limiting parameters, database replication links, and email routing.</p>
          </div>
          
          <div className="flex flex-col sm:flex-row items-center gap-6 py-4">
            {/* Circle Score */}
            <div className="relative h-28 w-28 shrink-0 flex items-center justify-center rounded-full bg-cyan-500/5 border-4 border-cyan-500/20 shadow-[0_0_15px_rgba(34,211,238,0.15)] animate-pulse">
              <span className="text-3xl font-black text-cyan-400 tracking-tight">{scoreDetails.score}%</span>
            </div>
            
            {/* Checklist */}
            <div className="flex-1 space-y-2.5 w-full">
              {scoreDetails.items.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between text-xs py-1 border-b border-white/5 last:border-b-0">
                  <span className="text-slate-300 font-semibold">{item.name}</span>
                  <span className="flex items-center gap-1.5">
                    {item.status ? (
                      <>
                        <CheckCircle size={14} className="text-emerald-400" />
                        <span className="text-[10px] font-mono uppercase text-emerald-400 font-bold">Active</span>
                      </>
                    ) : (
                      <>
                        <XCircle size={14} className="text-rose-500" />
                        <span className="text-[10px] font-mono uppercase text-rose-500 font-bold">Missing</span>
                      </>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </GlassCard>

        {/* Quick Broadcast Panel */}
        <GlassCard className="p-6 rounded-2xl flex flex-col justify-between animate-in slide-in-from-right-4 duration-300">
          <div>
            <h3 className="text-base font-bold text-white mb-2">Emergency Dispatch</h3>
            <p className="text-slate-400 text-xs mb-4">Broadcast a high-priority system notification to all terminal units immediately.</p>
          </div>

          <form onSubmit={handleManualBroadcast} className="space-y-3">
            <textarea
              value={broadcastMessage}
              onChange={(e) => setBroadcastMessage(e.target.value)}
              placeholder="Type broadcast payload..."
              rows={3}
              className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-xs text-white placeholder-slate-500 outline-none focus:border-cyan-500/50 resize-none"
            />
            <button
              type="submit"
              disabled={!broadcastMessage.trim()}
              className="w-full py-2.5 rounded-xl bg-white text-black font-semibold text-xs tracking-wide hover:bg-slate-200 transition disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Transmit Alert</span>
              <ArrowRight size={14} />
            </button>
          </form>
        </GlassCard>
      </div>

      {/* Live Operations Feed Section */}
      <GlassCard className="p-6 rounded-2xl animate-in slide-in-from-bottom-4 duration-300">
        <h3 className="text-sm font-bold text-white mb-4 flex items-center gap-2">
          <Activity size={16} className="text-cyan-400 animate-pulse" /> Live Operations Feed
        </h3>
        <div className="space-y-3 max-h-[220px] overflow-y-auto pr-2 custom-scrollbar">
          {liveFeed.length > 0 ? (
            liveFeed.map((feedItem, idx) => {
              const timeFormatted = feedItem.timestamp 
                ? feedItem.timestamp.substring(11, 19)
                : "N/A";
              return (
                <div key={idx} className="flex items-start gap-3 text-xs border-b border-white/5 pb-2.5 last:border-0 last:pb-0 animate-in fade-in slide-in-from-left-2 duration-300">
                  <span className="font-mono text-cyan-400 font-bold shrink-0">{timeFormatted}</span>
                  <div className="flex-1">
                    <span className="font-semibold text-slate-300 mr-1.5">{feedItem.username}</span>
                    <span className="text-slate-400">{feedItem.action}:</span>
                    <span className="text-slate-200 ml-1.5 block font-mono text-[11px] leading-relaxed">{feedItem.details}</span>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="flex flex-col items-center justify-center py-6 text-slate-500">
              <Shield size={24} className="mb-2 text-slate-600" />
              <p className="text-xs">Awaiting audit signals...</p>
            </div>
          )}
        </div>
      </GlassCard>
    </div>
  );
};
