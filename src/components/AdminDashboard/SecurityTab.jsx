import React from "react";
import { Server, Database, Activity, Mail, Cpu, HardDrive, Terminal, ShieldAlert } from "lucide-react";
import { GlassCard } from "../GlassCard";
import { cn } from "../../utils/helpers";

export const SecurityTab = ({ stats, realtimeStats }) => {
  if (!stats) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center border border-white/5 rounded-2xl bg-white/[0.02] animate-in fade-in duration-300">
        <ShieldAlert className="h-10 w-10 text-slate-600 mb-3 animate-pulse" />
        <p className="text-slate-400 font-semibold text-xs uppercase tracking-wider">No Health Data Available</p>
        <p className="text-slate-500 text-[11px] mt-1 max-w-sm">System telemetry status could not be read. Check backend server logs.</p>
      </div>
    );
  }

  const services = [
    {
      name: "API Gateway",
      status: stats.health?.api_status,
      label: stats.health?.api_status === "healthy" ? "Healthy" : "Degraded",
      icon: Server,
      color: stats.health?.api_status === "healthy" ? "emerald" : "rose",
    },
    {
      name: "Database Link",
      status: stats.health?.database_status,
      label: stats.health?.database_status === "connected" ? "Connected" : "Disconnected",
      icon: Database,
      color: stats.health?.database_status === "connected" ? "emerald" : "rose",
    },
    {
      name: "WebSocket Server",
      status: stats.health?.websocket_status,
      label: stats.health?.websocket_status === "running" ? "Running" : "Offline",
      icon: Activity,
      color: stats.health?.websocket_status === "running" ? "emerald" : "rose",
    },
    {
      name: "Email Dispatcher",
      status: stats.health?.email_status,
      label: stats.health?.email_status === "ready" 
        ? "Ready" 
        : stats.health?.email_status === "not_configured" 
          ? "Not Configured" 
          : "Offline",
      icon: Mail,
      color: stats.health?.email_status === "ready" 
        ? "emerald" 
        : stats.health?.email_status === "not_configured" 
          ? "amber" 
          : "rose",
    },
  ];

  const gauges = [
    {
      label: "CPU Utilization",
      value: stats.health?.cpu_usage_percent ?? 0,
      icon: Cpu,
      description: "Process thread utilization across active cores"
    },
    {
      label: "Memory Utilization",
      value: stats.health?.memory_usage_percent ?? 0,
      icon: Server,
      description: "System virtual RAM allocation index"
    },
    {
      label: "Disk Space Allocation",
      value: stats.health?.disk_usage_percent ?? 0,
      icon: HardDrive,
      description: "Persistent storage footprint on root volume"
    }
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Service Status Matrix */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        {services.map((service, idx) => {
          const Icon = service.icon;
          const colorMap = {
            emerald: "bg-emerald-500/10 border-emerald-500/20 text-emerald-400",
            amber: "bg-amber-500/10 border-amber-500/20 text-amber-400",
            rose: "bg-rose-500/10 border-rose-500/20 text-rose-400",
          };
          return (
            <GlassCard key={idx} className={cn("p-4 flex items-center gap-3 border", colorMap[service.color])}>
              <div className="p-2 rounded-xl bg-white/5">
                <Icon size={20} />
              </div>
              <div>
                <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider">{service.name}</span>
                <span className="text-xs font-black tracking-tight">{service.label}</span>
              </div>
            </GlassCard>
          );
        })}
      </div>

      {/* Hardware Diagnostics & Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Hardware Load Gauges */}
        <GlassCard className="p-6 rounded-2xl md:col-span-2 space-y-5">
          <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-2">
            <Cpu size={16} className="text-cyan-400" /> Infrastructure Resource Utilization
          </h3>
          
          {gauges.map((gauge, idx) => {
            const pct = Math.round(gauge.value);
            let barColor = "bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]";
            if (pct >= 85) {
              barColor = "bg-rose-500 shadow-[0_0_10px_rgba(239,68,68,0.5)]";
            } else if (pct >= 70) {
              barColor = "bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.5)]";
            }
            return (
              <div key={idx} className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-semibold flex items-center gap-1.5">
                    <gauge.icon size={14} className="text-slate-400" /> {gauge.label}
                  </span>
                  <span className="font-mono text-cyan-400 font-bold">{pct}%</span>
                </div>
                <div className="h-2 w-full bg-white/5 rounded-full overflow-hidden border border-white/5">
                  <div 
                    className={cn("h-full rounded-full transition-all duration-1000", barColor)}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="text-[10px] text-slate-500 block">{gauge.description}</span>
              </div>
            );
          })}
        </GlassCard>

        {/* Performance Telemetry Stats */}
        <GlassCard className="p-6 rounded-2xl flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-white mb-2 flex items-center gap-2">
              <Terminal size={16} className="text-cyan-400" /> Workload Diagnostics
            </h3>
            <p className="text-slate-400 text-xs mb-4">Diagnostics indicating real-time communication stack activity indices.</p>
          </div>
          
          <div className="space-y-3">
            {[
              { label: "Active WebSocket Connections", value: stats.active_websocket_connections },
              { label: "Failed Auth Logs", value: stats.failed_logins },
              { label: "Daily Message Flow", value: realtimeStats.messages_sent_today },
              { label: "Daily Alert Triggers", value: realtimeStats.alerts_sent_today },
              { label: "Email Worker Status", value: stats.health?.email_queue === "idle" ? "Idle" : "Processing" }
            ].map((item, idx) => (
              <div key={idx} className="flex justify-between items-center text-xs py-1.5 border-b border-white/5 last:border-b-0">
                <span className="text-slate-400 font-semibold">{item.label}</span>
                <span className="font-mono text-white font-bold">{item.value}</span>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>
    </div>
  );
};
