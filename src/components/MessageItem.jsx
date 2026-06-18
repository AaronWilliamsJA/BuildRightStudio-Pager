import React from "react";
import { 
  RiUserAddLine, 
  RiUserSharedLine, 
  RiVolumeUpLine, 
  RiAlertFill 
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
          <span className="opacity-50 ml-1">{timestampStr}</span>
        </span>
      </div>
    );
  }

  // 2. Broadcast / Call Events
  if (message.type === "broadcast" || message.type === "call_initiated" || message.type === "call_alert") {
    const isCall = message.type !== "broadcast";
    const colorClass = isCall ? "border-rose-500/30 bg-rose-500/10 text-rose-300" : "border-amber-500/30 bg-amber-500/10 text-amber-300";
    const Icon = isCall ? RiVolumeUpLine : RiAlertFill;
    const title = isCall ? "EMERGENCY CALL" : "BROADCAST ALERT";
    const caller = message.caller || message.sender;
    const isAcknowledged = acknowledgedAlerts && acknowledgedAlerts[message.timestamp];

    return (
      <div style={style} className="px-2 py-2">
        <div className={`w-full max-w-3xl mx-auto rounded-2xl border ${colorClass} p-4 backdrop-blur-sm`}>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Icon className="h-4 w-4" /> {title}
            </div>
            <span className="text-xs opacity-60">{timestampStr}</span>
          </div>
          <p className="text-sm font-medium text-white mb-3">
            {isCall ? `${caller} triggered a voice alert` : message.content}
          </p>
          <div className="flex items-center justify-between mt-3">
            <span className="text-xs opacity-70">From: {message.sender || caller}</span>
            {isAcknowledged ? (
              <button 
                disabled 
                className="px-4 py-1.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 cursor-not-allowed opacity-80"
              >
                ✓ Acknowledged
              </button>
            ) : (
              <button 
                onClick={() => handleAcknowledgeAlert(message)}
                className="px-4 py-1.5 rounded-full text-xs font-semibold bg-white/10 hover:bg-white/20 transition cursor-pointer"
              >
                Acknowledge
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 3. Normal / DM Messages
  const isDm = message.type === "dm" || message.type === "dm_sent";
  const role = message.role || "Field Responder";

  return (
    <div style={style} className="px-2 py-2">
      <div className={`flex flex-col ${isSelf ? "items-end" : "items-start"} max-w-3xl mx-auto w-full`}>
        <div className="flex items-center gap-2 mb-1 px-1">
          <span className="text-xs font-medium text-slate-300">{message.sender}</span>
          {!isSelf && <span className="text-[10px] uppercase tracking-wider text-slate-500">{role}</span>}
          <span className="text-[10px] text-slate-600 ml-1">{timestampStr}</span>
        </div>
        <div className={`px-5 py-3.5 rounded-[20px] max-w-[85%] sm:max-w-[75%] text-[15px] leading-relaxed ${
          isDm 
            ? (isSelf ? "bg-sky-600 text-white rounded-br-sm" : "bg-sky-950/50 border border-sky-500/30 text-sky-50 rounded-bl-sm")
            : (isSelf ? "bg-white/10 text-white rounded-br-sm border border-white/5" : "bg-white/5 border border-white/10 text-slate-200 rounded-bl-sm")
        }`}>
          {message.content}
        </div>
        {!isSelf && (
          <div className="flex gap-3 mt-1.5 px-2 opacity-0 hover:opacity-100 transition-opacity">
            <button onClick={() => setSelectedUser(message.sender)} className="text-[11px] text-slate-500 hover:text-indigo-400 font-medium">Reply</button>
            <button onClick={() => {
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
              }} className="text-[11px] text-slate-500 hover:text-rose-400 font-medium">
              Call
            </button>
          </div>
        )}
      </div>
    </div>
  );
});

MessageItem.displayName = "MessageItem";
