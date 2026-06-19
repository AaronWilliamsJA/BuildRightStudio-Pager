import React from "react";
import { useWebSocket } from "../hooks/useWebSocket";
import { cn } from "../utils/helpers";

export const ConnectionStatusBar = () => {
  const { connState } = useWebSocket();

  let stateColor = "bg-rose-500";
  let statePingColor = "bg-rose-400";
  let label = "Offline";

  if (connState === "AUTHENTICATED") {
    stateColor = "bg-emerald-500";
    statePingColor = "bg-emerald-400";
    label = "Connected";
  } else if (connState === "CONNECTING" || connState === "AUTHENTICATING" || connState === "RECONNECTING") {
    stateColor = "bg-amber-500";
    statePingColor = "bg-amber-400";
    label = connState === "RECONNECTING" ? "Reconnecting..." : "Syncing...";
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 animate-in fade-in slide-in-from-bottom-2 duration-500 pointer-events-none">
      <div className="bg-[#0b0f19]/80 border border-white/10 backdrop-blur-md px-3 py-2 rounded-2xl flex items-center gap-2.5 shadow-2xl shadow-black/60 pointer-events-auto hover:bg-[#0b0f19] transition">
        <span className="relative flex h-2 w-2 shrink-0">
          <span className={cn("animate-ping absolute inline-flex h-full w-full rounded-full opacity-75", statePingColor)} />
          <span className={cn("relative inline-flex rounded-full h-2 w-2", stateColor)} />
        </span>
        <span className="text-[10px] font-mono font-black uppercase tracking-wider text-slate-300">
          {label}
        </span>
      </div>
    </div>
  );
};
