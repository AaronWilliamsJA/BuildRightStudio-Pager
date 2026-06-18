import React from "react";
import { 
  RiUserAddLine, 
  RiUserSharedLine
} from "@remixicon/react";
import { formatTimestamp } from "../utils/helpers";

export const MessageItem = React.memo(({ index, style, messages, username, setSelectedUser, ws, acknowledgedAlerts, handleAcknowledgeAlert }) => {
  const message = messages[index];
  if (!message) return null;

  const isSelf = message.sender === username || message.caller === username;
  const timestampStr = formatTimestamp(message.timestamp);

  // 1. User Join/Left Events
  if (message.type === "user_join" || message.type === "user_left") {
    const isJoin = message.type === "user_join";
    return (
      <div style={style} className="flex justify-center py-2">
        <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs text-slate-400">
          {isJoin ? <RiUserAddLine className="h-3 w-3 text-emerald-400" /> : <RiUserSharedLine className="h-3 w-3 text-rose-400" />}
          {message.username} {isJoin ? "joined" : "left"}
          <span className="opacity-50 ml-1 font-mono text-[10px]">{timestampStr}</span>
        </span>
      </div>
    );
  }

  // 2. Broadcast / Call Events (PagerDuty Inspired Incident Cards)
  if (message.type === "broadcast" || message.type === "call_initiated" || message.type === "call_alert") {
    const isCall = message.type !== "broadcast";
    const statusColor = isCall ? "border-rose-500/30 bg-rose-500/5 text-rose-300" : "border-amber-500/30 bg-amber-500/5 text-amber-300";
    const title = isCall ? "EMERGENCY CALL" : "BROADCAST ALERT";
    const caller = message.caller || message.sender;
    const isAcknowledged = acknowledgedAlerts && acknowledgedAlerts[message.timestamp];

    return (
      <div style={style} className="px-4 py-2">
        <div className={`w-full max-w-3xl mx-auto rounded-xl border ${statusColor} p-4 bg-slate-950/40 relative overflow-hidden`}>
          {/* Status glow border */}
          <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${isCall ? "bg-rose-500" : "bg-amber-500"}`} />
          
          <div className="flex items-center justify-between mb-3 pl-2">
            <div className="flex items-center gap-2">
              <span className={`text-[10px] font-mono font-black px-2 py-0.5 rounded ${isCall ? "bg-rose-500/20 text-rose-400 border border-rose-500/30" : "bg-amber-500/20 text-amber-400 border border-amber-500/30"} uppercase tracking-wider`}>
                {title}
              </span>
              {isAcknowledged ? (
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 px-2 py-0.5 rounded">
                  ✓ Acknowledged
                </span>
              ) : (
                <span className={`text-[10px] font-mono font-black uppercase tracking-wider animate-pulse ${isCall ? "bg-rose-500/10 text-rose-400" : "bg-amber-500/10 text-amber-400"} px-2 py-0.5 rounded`}>
                  ⚠️ Action Required
                </span>
              )}
            </div>
            <span className="text-[10px] font-mono text-slate-500">{timestampStr}</span>
          </div>

          <p className="text-sm font-semibold text-white pl-2 mb-3">
            {isCall ? `${caller} triggered a voice alert` : message.content}
          </p>

          <div className="flex items-center justify-between mt-3 pl-2 border-t border-white/5 pt-3">
            <span className="text-[10px] font-mono text-slate-400">Initiator: {message.sender || caller}</span>
            {!isAcknowledged && (
              <button 
                onClick={() => handleAcknowledgeAlert(message)}
                className="px-3.5 py-1 rounded-lg text-xs font-semibold bg-white text-black hover:bg-slate-200 transition cursor-pointer"
              >
                Acknowledge Alert
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 3. Normal / DM Messages (High-Density Professional Stream)
  const isDm = message.type === "dm" || message.type === "dm_sent";
  const role = message.role || "Field Responder";

  return (
    <div style={style} className="px-4 py-2 border-b border-white/[0.03] last:border-b-0 hover:bg-white/[0.01] transition-colors group">
      <div className="max-w-3xl mx-auto w-full flex flex-col">
        {/* Header line: Sender, Role, Time */}
        <div className="flex items-center justify-between mb-1.5">
          <div className="flex items-center gap-2">
            <span 
              onClick={() => setSelectedUser(message.sender)}
              className="text-xs font-bold text-slate-200 cursor-pointer hover:text-cyan-400 hover:underline"
            >
              {message.sender}
            </span>
            <span className="text-[9px] uppercase tracking-wider bg-white/5 border border-white/10 text-slate-400 px-1.5 py-0.5 rounded font-mono">
              {role}
            </span>
            {isDm && (
              <span className="text-[9px] font-mono text-cyan-400 bg-cyan-500/10 border border-cyan-500/20 px-1.5 py-0.5 rounded uppercase font-bold">
                Direct Message {isSelf && " (Sent)"}
              </span>
            )}
          </div>
          <span className="text-[10px] font-mono text-slate-500">{timestampStr}</span>
        </div>

        {/* Message Content */}
        <div className="text-[14px] leading-relaxed text-slate-300 pl-0.5">
          {message.content}
        </div>

        {/* Action triggers shown on hover */}
        {!isSelf && (
          <div className="flex gap-3 mt-2 pl-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
            <button 
              onClick={() => setSelectedUser(message.sender)} 
              className="text-[10px] font-mono font-bold text-slate-500 hover:text-cyan-400 uppercase tracking-wider cursor-pointer"
            >
              [Reply]
            </button>
            <button 
              onClick={() => {
                setSelectedUser(message.sender);
                setTimeout(() => {
                  if (ws) {
                    ws.send(JSON.stringify({ 
                      type: "call_alert", 
                      targets: [message.sender], 
                      content: `Calling ${message.sender}` 
                    }));
                  }
                }, 50);
              }} 
              className="text-[10px] font-mono font-bold text-slate-500 hover:text-rose-400 uppercase tracking-wider cursor-pointer"
            >
              [Call]
            </button>
          </div>
        )}
      </div>
    </div>
  );
});

MessageItem.displayName = "MessageItem";
