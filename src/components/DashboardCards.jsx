import React from "react";
import { Users, Shield, Activity } from "lucide-react";
import { GlassCard } from "./GlassCard";

export const DashboardCards = React.memo(({ respondersCount, dndCount, systemStatus }) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
      <GlassCard className="p-5 md:p-6 rounded-2xl flex items-center gap-4">
        <div className="h-10 w-10 rounded-xl bg-cyan-500/10 flex items-center justify-center border border-cyan-500/20 text-cyan-400">
          <Users className="h-5 w-5" />
        </div>
        <div>
          <div className="text-xs text-slate-500 font-medium uppercase tracking-wider">Online Responders</div>
          <div className="text-2xl font-bold text-white mt-0.5">{respondersCount}</div>
        </div>
      </GlassCard>

      <GlassCard className="p-5 md:p-6 rounded-2xl flex items-center gap-4">
        <div className="h-10 w-10 rounded-xl bg-rose-500/10 flex items-center justify-center border border-rose-500/20 text-rose-400">
          <Shield className="h-5 w-5" />
        </div>
        <div>
          <div className="text-xs text-slate-500 font-medium uppercase tracking-wider">Busy / Do Not Disturb</div>
          <div className="text-2xl font-bold text-white mt-0.5">{dndCount}</div>
        </div>
      </GlassCard>

      <GlassCard className="p-5 md:p-6 rounded-2xl flex items-center gap-4">
        <div className="h-10 w-10 rounded-xl bg-emerald-500/10 flex items-center justify-center border border-emerald-500/20 text-emerald-400 animate-pulse">
          <Activity className="h-5 w-5" />
        </div>
        <div>
          <div className="text-xs text-slate-500 font-medium uppercase tracking-wider">System State</div>
          <div className="text-sm font-semibold text-emerald-400 mt-1 uppercase tracking-wider">{systemStatus}</div>
        </div>
      </GlassCard>
    </div>
  );
});

DashboardCards.displayName = "DashboardCards";
