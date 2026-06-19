import React from "react";
import { Settings } from "lucide-react";
import { GlassCard } from "../GlassCard";

export const SettingsTab = ({
  settings,
  setSettings,
  actionLoading,
  handleSaveSettings,
}) => {
  return (
    <GlassCard className="p-6 rounded-2xl animate-in slide-in-from-bottom-4 duration-300">
      <h3 className="text-base font-bold text-white mb-4 flex items-center gap-2">
        <Settings size={18} className="text-cyan-400" /> Operations Parameters Matrix
      </h3>
      
      <form onSubmit={handleSaveSettings} className="space-y-6">
        <div className="space-y-4">
          <h4 className="text-xs font-bold text-cyan-400 uppercase tracking-wider font-mono">Transmission Cooldown Limits</h4>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Emergency Call Cooldown (Seconds)</label>
              <input
                type="number"
                value={settings.emergency_alert_cooldown}
                onChange={(e) => setSettings({ ...settings, emergency_alert_cooldown: parseInt(e.target.value, 10) || 0 })}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-cyan-500/50 font-mono"
              />
            </div>
            
            <div className="space-y-1.5">
              <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">System Broadcast Cooldown (Seconds)</label>
              <input
                type="number"
                value={settings.broadcast_cooldown}
                onChange={(e) => setSettings({ ...settings, broadcast_cooldown: parseInt(e.target.value, 10) || 0 })}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-cyan-500/50 font-mono"
              />
            </div>
          </div>
          
          <p className="text-[10px] text-slate-500 leading-relaxed">
            These parameters govern limits for outgoing signals on all coordinate consoles. Updates are applied instantly upon saving.
          </p>
        </div>

        <div className="pt-4 border-t border-white/5 flex justify-end">
          <button
            type="submit"
            disabled={actionLoading}
            className="px-4 py-2 bg-cyan-500 hover:bg-cyan-600 text-black font-bold text-xs tracking-wide rounded-xl transition cursor-pointer"
          >
            Save Operations Config
          </button>
        </div>
      </form>
    </GlassCard>
  );
};
