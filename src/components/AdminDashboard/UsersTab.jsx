import React from "react";
import { Activity, Users } from "lucide-react";
import { GlassCard } from "../GlassCard";
import { cn } from "../../utils/helpers";

export const UsersTab = ({
  auth,
  stats,
  usersList,
  actionLoading,
  handleTerminateSession,
  handleBanToggle,
  handleRoleChange,
}) => {
  const activeSessions = stats?.active_sessions || [];

  return (
    <div className="space-y-6">
      
      {/* 1. Live WebSocket Sessions */}
      <GlassCard className="p-6 rounded-2xl animate-in slide-in-from-top-4 duration-300">
        <h3 className="text-base font-bold text-white mb-4">Live WebSocket Sessions</h3>
        {activeSessions.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="py-3 font-semibold uppercase tracking-wider">Unit</th>
                  <th className="py-3 font-semibold uppercase tracking-wider">Role</th>
                  <th className="py-3 font-semibold uppercase tracking-wider">IP Address</th>
                  <th className="py-3 font-semibold uppercase tracking-wider">User-Agent</th>
                  <th className="py-3 font-semibold uppercase tracking-wider text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {activeSessions.map((sess, idx) => (
                  <tr key={idx} className="hover:bg-white/5 transition-colors">
                    <td className="py-3 font-mono font-bold text-slate-200">{sess.username}</td>
                    <td className="py-3 text-cyan-400 font-semibold">{sess.role}</td>
                    <td className="py-3 font-mono text-slate-400">{sess.ip_address || "N/A"}</td>
                    <td className="py-3 text-slate-400 max-w-[150px] truncate" title={sess.user_agent}>{sess.user_agent}</td>
                    <td className="py-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        onClick={() => handleTerminateSession(sess.username, sess.session_id, sess.connection_id)}
                        disabled={actionLoading}
                        className="px-2.5 py-1.5 rounded-lg border border-rose-500/20 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 font-semibold text-[10px] tracking-wide transition cursor-pointer"
                      >
                        Terminate
                      </button>
                      {sess.username !== auth.username && (
                        <button
                          onClick={() => handleBanToggle(sess.username, false)}
                          disabled={actionLoading}
                          className="px-2.5 py-1.5 rounded-lg border border-red-500/30 bg-red-600/20 text-red-300 hover:bg-red-600/30 font-semibold text-[10px] tracking-wide transition cursor-pointer"
                        >
                          Ban
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-12 text-center border border-white/5 rounded-2xl bg-white/[0.02]">
            <Activity className="h-10 w-10 text-slate-600 mb-3 animate-pulse" />
            <p className="text-slate-400 font-semibold text-xs uppercase tracking-wider">No Active Sessions</p>
            <p className="text-slate-500 text-[11px] mt-1 max-w-sm">No coordinate terminals currently connected via WebSocket sync.</p>
          </div>
        )}
      </GlassCard>

      {/* 2. Registered Users Registry */}
      <GlassCard className="p-6 rounded-2xl animate-in slide-in-from-bottom-4 duration-300">
        <h3 className="text-base font-bold text-white mb-4">Command Staff & Responders</h3>
        {usersList && usersList.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="py-3 font-semibold uppercase tracking-wider">Name</th>
                  <th className="py-3 font-semibold uppercase tracking-wider">Email Address</th>
                  <th className="py-3 font-semibold uppercase tracking-wider">Role Matrix</th>
                  <th className="py-3 font-semibold uppercase tracking-wider">Registration</th>
                  <th className="py-3 font-semibold uppercase tracking-wider text-right">Ban Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {usersList.map((user, idx) => (
                  <tr key={idx} className="hover:bg-white/5 transition-colors">
                    <td className="py-3 font-bold text-slate-200">{user.username}</td>
                    <td className="py-3 text-slate-400 font-mono">{user.email || "N/A"}</td>
                    <td className="py-3">
                      <select
                        value={user.role}
                        onChange={(e) => handleRoleChange(user.username, e.target.value)}
                        disabled={actionLoading}
                        className="bg-[#09090b] border border-white/15 rounded-lg px-2 py-1 text-slate-200 outline-none focus:border-cyan-500 text-[11px] cursor-pointer"
                      >
                        <option value="Field Responder">Field Responder</option>
                        <option value="Supervisor">Supervisor</option>
                        <option value="Radio Operator">Radio Operator</option>
                        <option value="Command Staff">Command Staff</option>
                      </select>
                    </td>
                    <td className="py-3 text-slate-400 font-mono">
                      {user.created_at ? user.created_at.substring(0, 10) : "N/A"}
                    </td>
                    <td className="py-3 text-right">
                      {user.username === auth.username ? (
                        <span className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Self</span>
                      ) : (
                        <button
                          onClick={() => handleBanToggle(user.username, user.is_banned)}
                          disabled={actionLoading}
                          className={cn(
                            "px-3 py-1.5 rounded-lg font-bold text-[10px] tracking-wide transition border cursor-pointer",
                            user.is_banned
                              ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20"
                              : "bg-red-500/10 border-red-500/20 text-red-400 hover:bg-red-500/20"
                          )}
                        >
                          {user.is_banned ? "Unban User" : "Ban User"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-12 text-center border border-white/5 rounded-2xl bg-white/[0.02]">
            <Users className="h-10 w-10 text-slate-600 mb-3" />
            <p className="text-slate-400 font-semibold text-xs uppercase tracking-wider">No User Records</p>
            <p className="text-slate-500 text-[11px] mt-1 max-w-sm">No registered personnel accounts found in system database.</p>
          </div>
        )}
      </GlassCard>
    </div>
  );
};
