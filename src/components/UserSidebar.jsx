import React from "react";
import { Users, X } from "lucide-react";
import { cn } from "../utils/helpers";
import { STATUS_COLORS } from "../utils/constants";

export const UserSidebar = React.memo(({ isOpen, onClose, activeUsers, selectedUser, setSelectedUser }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-80 bg-slate-950/95 border-l border-white/10 backdrop-blur-md shadow-2xl p-6 flex flex-col transition-all duration-300 animate-in slide-in-from-right duration-300">
      <div className="flex items-center justify-between pb-4 border-b border-white/5 mb-4">
        <div className="flex items-center gap-2 font-semibold text-slate-200">
          <Users className="h-4 w-4 text-cyan-400" />
          <span>Active Responders ({activeUsers.length})</span>
        </div>
        <button 
          onClick={onClose}
          className="text-slate-400 hover:text-white transition"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto space-y-3 pr-2 custom-scrollbar">
        {activeUsers.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-8">No other responders online.</p>
        ) : (
          activeUsers.map((userObj, idx) => {
            const username = typeof userObj === "string" ? userObj : userObj.username;
            const role = typeof userObj === "string" ? "Field Responder" : userObj.role || "Field Responder";
            const status = typeof userObj === "string" ? "available" : userObj.status || "available";
            const isSelected = selectedUser === username;

            return (
              <div
                key={idx}
                onClick={() => setSelectedUser(isSelected ? null : username)}
                className={cn(
                  "p-3 rounded-xl border transition cursor-pointer flex items-center justify-between",
                  isSelected
                    ? "bg-indigo-500/10 border-indigo-500/30 text-white"
                    : "bg-white/5 border-white/5 text-slate-300 hover:bg-white/10"
                )}
              >
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-semibold">{username}</span>
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider">{role}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={cn("h-2 w-2 rounded-full", STATUS_COLORS[status] || "bg-emerald-400")} />
                  <span className="text-xs text-slate-400 capitalize">{status}</span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
});

UserSidebar.displayName = "UserSidebar";
