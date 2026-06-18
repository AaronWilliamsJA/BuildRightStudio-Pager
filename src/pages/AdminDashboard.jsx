import React from "react";
import { usePresence } from "../hooks/usePresence";
import { DashboardCards } from "../components/DashboardCards";
import { GlassCard } from "../components/GlassCard";

export const AdminDashboard = () => {
  const { activeUsers } = usePresence();

  const respondersCount = activeUsers ? activeUsers.length : 0;
  const dndCount = activeUsers 
    ? activeUsers.filter((u) => u.status === "dnd" || u.status === "busy").length 
    : 0;
  
  const systemStatus = respondersCount > 0 ? "Operational Sync Active" : "Standby Hub Monitor";

  return (
    <div className="flex-1 w-full h-full min-h-0 overflow-y-auto px-2 py-6 custom-scrollbar animate-in fade-in duration-500">
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <span className="text-xs uppercase tracking-[0.25em] text-cyan-400 font-semibold">Supervisor Analytics</span>
          <h2 className="text-3xl font-extrabold mt-1 text-white">System Monitor</h2>
          <p className="text-slate-400 mt-2 text-sm">Real-time diagnostics, presence statistics, and system event logging for high-level operations coordination.</p>
        </div>

        {/* Status Dashboard cards */}
        <DashboardCards 
          respondersCount={respondersCount} 
          dndCount={dndCount} 
          systemStatus={systemStatus} 
        />

        {/* Responders registry details */}
        <GlassCard className="p-6 md:p-8 rounded-2xl">
          <h3 className="text-lg font-bold text-white mb-4">Active Responders Registry</h3>
          <div className="space-y-3">
            {activeUsers && activeUsers.length > 0 ? (
              activeUsers.map((u, idx) => {
                const username = typeof u === "string" ? u : u.username;
                const role = typeof u === "string" ? "Field Responder" : u.role || "Field Responder";
                const status = typeof u === "string" ? "available" : u.status || "available";

                return (
                  <div key={idx} className="flex items-center justify-between py-2 border-b border-white/5 last:border-b-0 text-sm">
                    <div className="flex flex-col">
                      <span className="font-semibold text-slate-200">{username}</span>
                      <span className="text-[10px] text-slate-500 uppercase tracking-wider">{role}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`h-1.5 w-1.5 rounded-full ${status === "available" ? "bg-emerald-400" : status === "busy" ? "bg-amber-400" : "bg-rose-500"}`} />
                      <span className="text-xs text-slate-400 capitalize">{status}</span>
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-xs text-slate-500 text-center py-6">No other responders logged in.</p>
            )}
          </div>
        </GlassCard>
      </div>
    </div>
  );
};
export default AdminDashboard;
