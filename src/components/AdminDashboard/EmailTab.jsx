import React from "react";
import { Mail, RefreshCw } from "lucide-react";
import { GlassCard } from "../GlassCard";

export const EmailTab = ({
  settings,
  setSettings,
  actionLoading,
  handleSaveSettings,
  handleTriggerDigest,
}) => {
  return (
    <GlassCard className="p-6 rounded-2xl animate-in slide-in-from-bottom-4 duration-300">
      <h3 className="text-base font-bold text-white mb-4 flex items-center gap-2">
        <Mail size={18} className="text-cyan-400" /> Daily Security & Operations Digest
      </h3>
      
      <form onSubmit={handleSaveSettings} className="space-y-6">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs text-white font-semibold block">Enable Digest Worker</span>
              <span className="text-[10px] text-slate-400">Trigger daily report of all network transactions.</span>
            </div>
            <input
              type="checkbox"
              checked={settings.daily_digest_enabled}
              onChange={(e) => setSettings({ ...settings, daily_digest_enabled: e.target.checked })}
              className="h-4 w-4 bg-[#09090b] border-white/10 rounded cursor-pointer accent-cyan-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Digest Scheduled Time (HH:MM)</label>
              <input
                type="text"
                value={settings.daily_digest_time}
                onChange={(e) => setSettings({ ...settings, daily_digest_time: e.target.value })}
                placeholder="18:00"
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-cyan-500/50 font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Recipient Email Address</label>
              <input
                type="email"
                value={settings.daily_digest_email}
                onChange={(e) => setSettings({ ...settings, daily_digest_email: e.target.value })}
                placeholder="supervisor@buildrightstudios.com"
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-cyan-500/50 font-mono"
              />
            </div>
          </div>
          
          <div className="pt-2">
            <button
              type="button"
              onClick={handleTriggerDigest}
              disabled={actionLoading}
              className="px-4 py-2 rounded-xl border border-white/10 text-xs font-semibold text-slate-300 hover:text-white hover:bg-white/5 transition flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw size={12} className={actionLoading ? "animate-spin" : ""} />
              <span>Compile & Dispatch Digest Now</span>
            </button>
          </div>
        </div>

        <div className="pt-4 border-t border-white/5 flex justify-end">
          <button
            type="submit"
            disabled={actionLoading}
            className="px-4 py-2 bg-cyan-500 hover:bg-cyan-600 text-black font-bold text-xs tracking-wide rounded-xl transition cursor-pointer"
          >
            Save Digest Settings
          </button>
        </div>
      </form>
    </GlassCard>
  );
};
