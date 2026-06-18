import React, { useState, useEffect } from "react";
import { 
  Activity, Server, Database, Mail, Cpu, HardDrive, 
  ShieldCheck, ShieldAlert, ArrowRight, RefreshCw, Clock, Network 
} from "lucide-react";
import { GlassCard } from "../components/GlassCard";
import { BACKEND_URL } from "../utils/constants";
import { cn } from "../utils/helpers";

const formatUptime = (seconds) => {
  if (seconds === undefined || seconds === null) return "N/A";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
};

export const StatusPage = () => {
  const [loading, setLoading] = useState(true);
  const [statusData, setStatusData] = useState(null);
  const [error, setError] = useState(false);
  const [pulse, setPulse] = useState(false);

  const fetchStatus = async () => {
    try {
      setPulse(true);
      setTimeout(() => setPulse(false), 800);
      const res = await fetch(`${BACKEND_URL}/api/public-status`);
      if (res.ok) {
        const data = await res.json();
        setStatusData(data);
        setError(false);
      } else {
        throw new Error("Failed to fetch public status");
      }
    } catch (e) {
      console.error(e);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
    const interval = setInterval(fetchStatus, 5000);
    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return (
      <div 
        className="min-h-screen flex items-center justify-center font-light text-white relative w-full"
        style={{ background: "radial-gradient(ellipse at top left, rgba(56,189,248,0.06) 0%, transparent 45%), radial-gradient(ellipse at bottom right, rgba(99,102,241,0.08) 0%, transparent 50%), #020617" }}
      >
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="h-8 w-8 text-cyan-400 animate-spin" />
          <span className="text-slate-400 text-sm font-semibold tracking-wide">Retrieving Operational Coordinates...</span>
        </div>
      </div>
    );
  }

  const isDegraded = error || statusData?.status !== "healthy";

  return (
    <div 
      className="min-h-screen font-light text-white relative w-full flex flex-col justify-between overflow-x-hidden"
      style={{ background: "radial-gradient(ellipse at top left, rgba(56,189,248,0.06) 0%, transparent 45%), radial-gradient(ellipse at bottom right, rgba(99,102,241,0.08) 0%, transparent 50%), #020617" }}
    >
      {/* Top Header */}
      <header className="w-full max-w-5xl mx-auto px-6 pt-8 pb-4 flex justify-between items-center z-10">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-slate-500 font-bold block">Build Right Studios</span>
          <h1 className="text-lg font-black tracking-tight text-white flex items-center gap-2 mt-0.5">
            <Network className="h-5 w-5 text-cyan-400" /> PAGER DISPATCH
          </h1>
        </div>
        
        {/* Live Indicator */}
        <div className="flex items-center gap-2 bg-slate-900/60 border border-white/5 px-3 py-1.5 rounded-full backdrop-blur-md">
          <span className={cn(
            "h-2 w-2 rounded-full transition-all duration-300",
            pulse ? "scale-125 bg-cyan-400 shadow-[0_0_8px_#22d3ee]" : "bg-cyan-500"
          )} />
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-semibold">Live Monitor</span>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-6 py-6 flex flex-col justify-center gap-6 z-10">
        
        {/* Banner Alert Card */}
        <div className={cn(
          "w-full rounded-[24px] p-6 flex flex-col sm:flex-row items-center gap-5 border backdrop-blur-md transition-all duration-500",
          isDegraded 
            ? "bg-rose-500/5 border-rose-500/20 shadow-[0_0_30px_rgba(239,68,68,0.05)]"
            : "bg-emerald-500/5 border-emerald-500/20 shadow-[0_0_30px_rgba(16,185,129,0.05)]"
        )}>
          <div className={cn(
            "p-4 rounded-full border shadow-inner",
            isDegraded 
              ? "bg-rose-500/10 border-rose-500/30 text-rose-400"
              : "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
          )}>
            {isDegraded ? <ShieldAlert size={28} /> : <ShieldCheck size={28} />}
          </div>
          <div className="text-center sm:text-left flex-1">
            <h2 className="text-xl font-black tracking-tight text-white">
              {isDegraded ? "System Degraded" : "All Systems Operational"}
            </h2>
            <p className="text-slate-400 text-xs mt-1">
              {isDegraded 
                ? "We are currently experiencing database degradation or connection downtime. Incident logs may be delayed."
                : "Continuous diagnostic checks report normal system transactions and network metrics across all active responder nodes."
              }
            </p>
          </div>
          <span className="text-[11px] font-mono text-slate-500 uppercase tracking-wider bg-white/5 border border-white/5 rounded-lg px-2.5 py-1">
            Uptime: {formatUptime(statusData?.metrics?.uptime_seconds)}
          </span>
        </div>

        {/* Services Status Matrix */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
          {[
            {
              name: "API Gateway",
              status: error ? "offline" : statusData?.services?.api,
              label: error ? "Offline" : statusData?.services?.api === "healthy" ? "Healthy" : "Degraded",
              icon: Server,
              color: error ? "rose" : statusData?.services?.api === "healthy" ? "emerald" : "rose",
            },
            {
              name: "Database Link",
              status: error ? "offline" : statusData?.services?.database,
              label: error ? "Offline" : statusData?.services?.database === "connected" ? "Connected" : "Disconnected",
              icon: Database,
              color: error ? "rose" : statusData?.services?.database === "connected" ? "emerald" : "rose",
            },
            {
              name: "WebSocket Server",
              status: error ? "offline" : statusData?.services?.websocket,
              label: error ? "Offline" : statusData?.services?.websocket === "running" ? "Running" : "Offline",
              icon: Activity,
              color: error ? "rose" : statusData?.services?.websocket === "running" ? "emerald" : "rose",
            },
            {
              name: "Email Dispatcher",
              status: error ? "offline" : statusData?.services?.email,
              label: error ? "Offline" : statusData?.services?.email === "ready" ? "Ready" : statusData?.services?.email === "not_configured" ? "Not Configured" : "Offline",
              icon: Mail,
              color: error ? "rose" : statusData?.services?.email === "ready" ? "emerald" : statusData?.services?.email === "not_configured" ? "amber" : "rose",
            },
          ].map((service, idx) => {
            const Icon = service.icon;
            const colorMap = {
              emerald: "bg-emerald-500/10 border-emerald-500/20 text-emerald-400",
              amber: "bg-amber-500/10 border-amber-500/20 text-amber-400",
              rose: "bg-rose-500/10 border-rose-500/20 text-rose-400",
            };
            return (
              <GlassCard key={idx} className={cn("p-4 flex items-center gap-3 border rounded-[20px]", colorMap[service.color])}>
                <div className={cn("p-2 rounded-xl bg-white/5")}>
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

        {/* Resources & Analytics Layout */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Resource progress meters */}
          <GlassCard className="p-6 rounded-[24px] md:col-span-2 space-y-5">
            <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-1">
              <Cpu size={16} className="text-cyan-400" /> Host Machine Resources
            </h3>
            
            {[
              {
                label: "CPU Load",
                value: error ? 0 : statusData?.resources?.cpu ?? 0,
                icon: Cpu,
                description: "Processor core execution thread utilization index"
              },
              {
                label: "Memory Usage",
                value: error ? 0 : statusData?.resources?.memory ?? 0,
                icon: Server,
                description: "System virtual RAM allocation index"
              },
              {
                label: "Disk Capacity",
                value: error ? 0 : statusData?.resources?.disk ?? 0,
                icon: HardDrive,
                description: "Persistent block storage volume utilization footprint"
              }
            ].map((gauge, idx) => {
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
                  {/* Progress Bar Container */}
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

          {/* Operational Metrics stats */}
          <GlassCard className="p-6 rounded-[24px] flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-bold text-white mb-1 flex items-center gap-2">
                <Clock size={16} className="text-cyan-400" /> Dispatch Statistics
              </h3>
              <p className="text-slate-400 text-[11px] mb-4">Diagnostics indicating real-time communication stack activity indices.</p>
            </div>
            
            <div className="space-y-3">
              {[
                { label: "Active Connections", value: error ? "N/A" : statusData?.metrics?.active_connections },
                { label: "Active Responders", value: error ? "N/A" : statusData?.metrics?.active_nodes },
                { label: "Transmitted Messages", value: error ? "N/A" : statusData?.metrics?.messages_today },
                { label: "Alerts Dispatched", value: error ? "N/A" : statusData?.metrics?.alerts_today }
              ].map((item, idx) => (
                <div key={idx} className="flex justify-between items-center text-xs py-2 border-b border-white/5 last:border-b-0">
                  <span className="text-slate-400 font-semibold">{item.label}</span>
                  <span className="font-mono text-white font-bold">{item.value}</span>
                </div>
              ))}
            </div>
          </GlassCard>
        </div>

        {/* Go to Login Portal Action */}
        <div className="flex justify-center pt-2">
          <a
            href="/"
            className="px-6 py-3 rounded-xl bg-white hover:bg-slate-200 text-black font-semibold text-xs tracking-wide transition flex items-center gap-2 group shadow-[0_4px_20px_rgba(255,255,255,0.1)] border border-transparent"
          >
            <span>Proceed to Dispatch Console</span>
            <ArrowRight size={14} className="group-hover:translate-x-0.5 transition" />
          </a>
        </div>
      </main>

      {/* Footer Branding */}
      <footer className="w-full text-center py-6 text-slate-600 text-[10px] tracking-wider uppercase font-mono z-10 border-t border-white/5">
        &copy; {new Date().getFullYear()} Build Right Studios. All systems actively guarded.
      </footer>
    </div>
  );
};
export default StatusPage;
