import React from "react";
import { useAuth } from "../hooks/useAuth";
import { usePresence } from "../hooks/usePresence";
import { GlassCard } from "../components/GlassCard";
import { STATUS_COLORS } from "../utils/constants";
import { cn } from "../utils/helpers";

export const SettingsPage = () => {
  const { auth } = useAuth();
  const { myStatus, handleStatusChange } = usePresence();

  if (!auth) return null;

  return (
    <div className="flex-1 w-full h-full min-h-0 overflow-y-auto px-2 py-6 custom-scrollbar animate-in fade-in duration-500">
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <span className="text-xs uppercase tracking-[0.25em] text-cyan-400 font-semibold">User Settings</span>
          <h2 className="text-3xl font-extrabold mt-1 text-white">Profile & Preferences</h2>
          <p className="text-slate-400 mt-2 text-sm">Review profile details, configure availability states, and manage connection options.</p>
        </div>

        {/* Profile Details card */}
        <GlassCard className="p-6 md:p-8 rounded-2xl">
          <h3 className="text-lg font-bold text-white mb-4">Responder Profile</h3>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4 pb-4 border-b border-white/5 text-sm">
              <span className="text-slate-500">Username</span>
              <span className="font-semibold text-slate-200">{auth.username}</span>
            </div>
            <div className="grid grid-cols-2 gap-4 pb-4 border-b border-white/5 text-sm">
              <span className="text-slate-500">Email Address</span>
              <span className="font-semibold text-slate-200">{auth.email || "Google Account Connected"}</span>
            </div>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <span className="text-slate-500">Command Role</span>
              <span className="font-semibold text-cyan-300">{auth.role || "Field Responder"}</span>
            </div>
          </div>
        </GlassCard>

        {/* Presence Status card */}
        <GlassCard className="p-6 md:p-8 rounded-2xl">
          <h3 className="text-lg font-bold text-white mb-4">Availability Options</h3>
          <p className="text-xs text-slate-400 mb-4">Choose your active display state. Other terminals will synchronize this status within 15ms.</p>
          <div className="flex flex-col sm:flex-row gap-3">
            {["available", "busy", "dnd"].map((status) => {
              const isActive = myStatus === status;
              const labels = {
                available: "Available",
                busy: "Busy",
                dnd: "Do Not Disturb"
              };

              return (
                <button
                  key={status}
                  onClick={() => handleStatusChange(status)}
                  className={cn(
                    "flex-1 py-3 px-4 rounded-xl border flex items-center justify-center gap-2 font-semibold transition text-sm cursor-pointer",
                    isActive
                      ? "bg-white/10 border-cyan-500/50 text-white shadow-lg"
                      : "bg-white/5 border-white/5 text-slate-400 hover:bg-white/10 hover:text-white"
                  )}
                >
                  <span className={cn("h-2.5 w-2.5 rounded-full", STATUS_COLORS[status])} />
                  <span>{labels[status]}</span>
                </button>
              );
            })}
          </div>
        </GlassCard>
      </div>
    </div>
  );
};
export default SettingsPage;
