import React from "react";
import { Users, Phone, Bell, BookOpen, ArrowRight } from "lucide-react";
import { cn } from "../utils/helpers";

export const DispatchPanel = React.memo(({
  input,
  setInput,
  handleInputChange,
  handleSendMessage,
  selectedUser,
  setSelectedUser,
  handleCallAlert,
  handleBroadcast,
  callCooldown,
  broadcastCooldown,
  activeUsersCount,
  onOpenSidebar,
  typingUsernames
}) => {
  return (
    <div className="w-full max-w-3xl mx-auto pt-2">
      <div className="h-5 flex items-center justify-center mb-1">
        {typingUsernames && typingUsernames.length > 0 && (
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <span>{typingUsernames.join(", ")} is typing</span>
            <span className="flex gap-0.5">
              <span className="h-1 w-1 rounded-full bg-slate-500 animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="h-1 w-1 rounded-full bg-slate-500 animate-bounce" style={{ animationDelay: '150ms' }} />
              <span className="h-1 w-1 rounded-full bg-slate-500 animate-bounce" style={{ animationDelay: '300ms' }} />
            </span>
          </div>
        )}
      </div>

      <form onSubmit={(e) => { e.preventDefault(); handleSendMessage(input); setInput(""); }} className="relative group">
        <div className="absolute inset-0 bg-gradient-to-b from-indigo-500/20 to-purple-500/20 rounded-[24px] blur-xl opacity-0 group-focus-within:opacity-100 transition duration-500" />
        <div className="relative flex items-center bg-[#09090b] border border-white/10 rounded-[24px] px-2 py-2 shadow-2xl focus-within:border-white/20 transition-colors">
          <div className="pl-3 pr-2">
            <button type="button" className="text-slate-400 hover:text-white transition">
              <BookOpen className="h-5 w-5" />
            </button>
          </div>
          <input
            value={input}
            onChange={handleInputChange}
            placeholder={selectedUser ? `Reply privately to ${selectedUser}...` : "Message the global channel..."}
            className="flex-1 bg-transparent py-3 px-2 text-[15px] text-white placeholder-slate-500 outline-none"
          />
          <button
            type="submit"
            disabled={!input.trim()}
            className="flex items-center justify-center h-10 w-10 rounded-full bg-white text-black disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-200 transition"
          >
            <ArrowRight className="h-5 w-5" />
          </button>
        </div>
      </form>

      {/* Action Pills */}
      <div className="flex flex-wrap items-center justify-center gap-2 mt-4 text-xs">
        <button
          onClick={() => setSelectedUser("")}
          className={cn(
            "flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition",
            !selectedUser 
              ? "bg-indigo-500/20 border-indigo-500/30 text-indigo-300" 
              : "bg-white/5 border-white/5 text-slate-400 hover:text-white hover:bg-white/10"
          )}
        >
          <Users className="h-3.5 w-3.5" /> Global Chat
        </button>
        
        <button
          onClick={handleCallAlert}
          disabled={callCooldown > 0}
          className={cn(
            "flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition",
            callCooldown > 0
              ? "bg-rose-500/10 border-rose-500/20 text-rose-400/50 cursor-not-allowed opacity-50"
              : "border-white/5 bg-white/5 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 hover:border-rose-500/20"
          )}
        >
          <Phone className="h-3.5 w-3.5" /> {callCooldown > 0 ? `Emergency Call (${callCooldown}s)` : "Emergency Call"}
        </button>

        <button
          onClick={handleBroadcast}
          disabled={broadcastCooldown > 0}
          className={cn(
            "flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition",
            broadcastCooldown > 0
              ? "bg-amber-500/10 border-amber-500/20 text-amber-400/50 cursor-not-allowed opacity-50"
              : "border-white/5 bg-white/5 text-slate-400 hover:text-amber-400 hover:bg-amber-500/10 hover:border-amber-500/20"
          )}
        >
          <Bell className="h-3.5 w-3.5" /> {broadcastCooldown > 0 ? `Broadcast (${broadcastCooldown}s)` : "Broadcast"}
        </button>

        <button 
          onClick={onOpenSidebar}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-white/5 bg-white/5 text-slate-400 hover:text-white hover:bg-white/10 transition"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> {activeUsersCount} Online
        </button>
      </div>
    </div>
  );
});

DispatchPanel.displayName = "DispatchPanel";
