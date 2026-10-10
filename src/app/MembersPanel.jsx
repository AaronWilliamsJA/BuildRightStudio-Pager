import React, { useMemo } from "react";
import { Volume2 } from "lucide-react";
import { useStore } from "../contexts/AppStore";
import { Avatar } from "../components/ui/primitives";
import { cn } from "../lib/utils";
import { displayName, ROLE_STYLES } from "../lib/format";
import { useUI } from "./UIContext";

const ROLE_ORDER = ["Command Staff", "Supervisor", "Radio Operator", "Field Responder"];

function MemberRow({ user, inVoice, onClick }) {
  const offline = !user.online;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-white/[0.05]", offline && "opacity-45")}
    >
      <Avatar user={user} size={32} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-sm font-medium text-zinc-100">{displayName(user)}</span>
          {inVoice && <Volume2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-label="In voice" />}
        </span>
        {user.role && user.role !== "Field Responder" && (
          <span className={cn("mt-0.5 inline-block rounded border px-1 text-[9px] font-bold uppercase tracking-wide", ROLE_STYLES[user.role])}>
            {user.role}
          </span>
        )}
      </span>
    </button>
  );
}

export function MembersPanel() {
  const { state } = useStore();
  const { openProfile } = useUI();

  const { online, offline } = useMemo(() => {
    const users = Object.values(state.users);
    const sorter = (a, b) =>
      ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role) || displayName(a).localeCompare(displayName(b));
    return {
      online: users.filter((u) => u.online).sort(sorter),
      offline: users.filter((u) => !u.online).sort((a, b) => displayName(a).localeCompare(displayName(b))),
    };
  }, [state.users]);

  return (
    <aside className="flex h-full min-h-0 flex-col bg-[#101014]" aria-label="Members">
      <div className="flex h-14 shrink-0 items-center border-b border-white/5 px-4 text-sm font-semibold text-white">Members</div>
      <div className="flex-1 overflow-y-auto px-2 pb-4 custom-scrollbar">
        <div className="px-2 pb-1 pt-4 text-[11px] font-bold uppercase tracking-[0.08em] text-zinc-500">Online — {online.length}</div>
        {online.map((u) => (
          <MemberRow key={u.id} user={u} inVoice={Boolean(state.voice[u.id])} onClick={() => openProfile(u.id)} />
        ))}
        <div className="px-2 pb-1 pt-5 text-[11px] font-bold uppercase tracking-[0.08em] text-zinc-500">Offline — {offline.length}</div>
        {offline.map((u) => (
          <MemberRow key={u.id} user={u} onClick={() => openProfile(u.id)} />
        ))}
      </div>
    </aside>
  );
}
