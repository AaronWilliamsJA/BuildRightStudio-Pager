import React from "react";
import { Shield, Activity, Wifi, Users } from "lucide-react";
import { STATUS_COLORS } from "../utils/constants";
import { cn } from "../utils/helpers";

export const EmptyStateConsole = ({
  activeUsersCount,
  myStatus,
  onOpenSidebar
}) => {
  return (
    <div className="flex-1 flex flex-col items-center justify-center p-6 md:p-8 animate-in fade-in duration-700">
      <div className="w-full max-w-2xl bg-white/5 border border-white/10 rounded-3xl p-6 md:p-8 backdrop-blur-xl relative overflow-hidden shadow-2xl">
        {/* Decorative background glow */}
        <div className="absolute top-0 right-0 h-40 w-40 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 h-40 w-40 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Header with status badge */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/5 pb-5 mb-6">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-cyan-500/10 flex items-center justify-center border border-cyan-500/20">
              <Shield className="h-5 w-5 text-cyan-400" />
            </div>
            <div>
              <h3 className="font-mono text-sm font-semibold tracking-wider text-slate-400 uppercase">System Status Monitor</h3>
              <h2 className="text-xl font-bold text-white tracking-tight">Dispatch Terminal</h2>
            </div>
          </div>
          <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-full self-start sm:self-auto">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-400">System Operational</span>
          </div>
        </div>

        {/* Telemetry Metrics Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          {/* Card 1: Active units */}
          <div className="bg-white/5 border border-white/5 rounded-2xl p-4 hover:border-white/10 transition-colors">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500">Field Units</span>
              <Users size={14} className="text-cyan-400" />
            </div>
            <div className="text-2xl font-black text-white tracking-tight">{activeUsersCount}</div>
            <button 
              onClick={onOpenSidebar}
              className="text-[10px] font-semibold text-cyan-400 hover:text-cyan-300 hover:underline mt-1 block text-left"
            >
              Monitor Registry &rarr;
            </button>
          </div>

          {/* Card 2: Personal status */}
          <div className="bg-white/5 border border-white/5 rounded-2xl p-4 hover:border-white/10 transition-colors">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500">Your Presence</span>
              <span className={cn("h-2.5 w-2.5 rounded-full", STATUS_COLORS[myStatus] || "bg-emerald-400")} />
            </div>
            <div className="text-lg font-bold text-white capitalize">{myStatus === "dnd" ? "Do Not Disturb" : myStatus}</div>
            <div className="text-[10px] text-slate-500 mt-1">Sync latency: &lt;15ms</div>
          </div>

          {/* Card 3: Network state */}
          <div className="bg-white/5 border border-white/5 rounded-2xl p-4 hover:border-white/10 transition-colors">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500">Network Host</span>
              <span className="relative flex h-3 w-3 inline-block">
                <Wifi size={14} className="text-indigo-400" />
              </span>
            </div>
            <div className="text-sm font-mono font-bold text-slate-300 overflow-hidden text-ellipsis whitespace-nowrap">dispatch-cjus</div>
            <div className="text-[10px] text-indigo-400 mt-1 font-semibold">WebSocket Connected</div>
          </div>
        </div>

        {/* Operating instructions list */}
        <div className="bg-slate-950/40 border border-white/5 rounded-2xl p-5">
          <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-2">
            <Activity size={12} className="text-indigo-400 animate-pulse" /> Coordinator Instructions
          </h4>
          <ul className="space-y-2.5 text-xs text-slate-400">
            <li className="flex items-start gap-2">
              <span className="text-cyan-400 font-bold">&bull;</span>
              <span><strong>Send Transmission</strong>: Message the global channel using the input field below. All active responders will receive it instantly.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-cyan-400 font-bold">&bull;</span>
              <span><strong>Private Coordination</strong>: Click any unit in the active list (bottom pill or right sidebar) to initiate a secure point-to-point DM channel.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-cyan-400 font-bold">&bull;</span>
              <span><strong>Emergency Alerts</strong>: Use the action pills below to trigger priority voice call alerts or system-wide text broadcasts.</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
export default EmptyStateConsole;
