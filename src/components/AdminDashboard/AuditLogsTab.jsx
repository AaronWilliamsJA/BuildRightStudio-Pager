import React from "react";
import { FileText, RefreshCw } from "lucide-react";
import { GlassCard } from "../GlassCard";

export const AuditLogsTab = ({
  auditLogs,
  fetchAuditLogs,
  actionLoading,
}) => {
  return (
    <GlassCard className="p-6 rounded-2xl animate-in slide-in-from-bottom-4 duration-300">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <FileText size={18} className="text-cyan-400" /> System Security Log
        </h3>
        <button 
          onClick={fetchAuditLogs} 
          disabled={actionLoading}
          className="p-1.5 rounded-lg hover:bg-white/5 border border-white/10 text-slate-400 hover:text-white transition cursor-pointer"
        >
          <RefreshCw size={14} className={actionLoading ? "animate-spin" : ""} />
        </button>
      </div>
      {auditLogs && auditLogs.length > 0 ? (
        <div className="overflow-x-auto custom-scrollbar max-h-[400px]">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-slate-400">
                <th className="py-3 font-semibold uppercase tracking-wider">Timestamp</th>
                <th className="py-3 font-semibold uppercase tracking-wider">User</th>
                <th className="py-3 font-semibold uppercase tracking-wider">Action</th>
                <th className="py-3 font-semibold uppercase tracking-wider">IP Host</th>
                <th className="py-3 font-semibold uppercase tracking-wider">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 font-mono">
              {auditLogs.map((log, idx) => {
                const timeFormatted = log.timestamp ? log.timestamp.substring(11, 19) : "N/A";
                return (
                  <tr key={idx} className="hover:bg-white/5 transition-colors">
                    <td className="py-3 text-slate-400 text-[11px] whitespace-nowrap">
                      {timeFormatted}
                    </td>
                    <td className="py-3 text-slate-200">{log.username || "System"}</td>
                    <td className="py-3 text-cyan-400 font-semibold">{log.action}</td>
                    <td className="py-3 text-slate-500">{log.ip_address || "N/A"}</td>
                    <td className="py-3 text-slate-400 text-[11px]">{log.details}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-12 text-center border border-white/5 rounded-2xl bg-white/[0.02]">
          <FileText className="h-10 w-10 text-slate-600 mb-3" />
          <p className="text-slate-400 font-semibold text-xs uppercase tracking-wider">No Security Logs</p>
          <p className="text-slate-500 text-[11px] mt-1 max-w-sm">No security events or administrative actions recorded yet.</p>
        </div>
      )}
    </GlassCard>
  );
};
