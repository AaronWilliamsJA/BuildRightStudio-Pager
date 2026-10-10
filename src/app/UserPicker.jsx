import React, { useMemo, useState } from "react";
import { Check, Search } from "lucide-react";
import { useStore } from "../contexts/AppStore";
import { Avatar, Input } from "../components/ui/primitives";
import { cn } from "../lib/utils";
import { displayName } from "../lib/format";

export function UserPicker({ selected = [], onChange, multiple = true, excludeMe = true, maxHeight = 260 }) {
  const { state } = useStore();
  const [query, setQuery] = useState("");
  const users = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.values(state.users)
      .filter((u) => !(excludeMe && u.id === state.me?.id))
      .filter((u) => !q || u.username.toLowerCase().includes(q) || (u.display_name || "").toLowerCase().includes(q))
      .sort((a, b) => Number(b.online) - Number(a.online) || displayName(a).localeCompare(displayName(b)));
  }, [state.users, state.me, query, excludeMe]);

  const toggle = (id) => {
    if (!multiple) return onChange([id]);
    return onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  };

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search people" className="pl-9" aria-label="Search people" />
      </div>
      <div className="space-y-0.5 overflow-y-auto rounded-xl border border-white/5 bg-black/20 p-1 custom-scrollbar" style={{ maxHeight }}>
        {users.length === 0 && <p className="px-3 py-4 text-center text-sm text-zinc-500">No one matches “{query}”.</p>}
        {users.map((u) => {
          const on = selected.includes(u.id);
          return (
            <button
              key={u.id}
              type="button"
              onClick={() => toggle(u.id)}
              aria-pressed={on}
              className={cn("flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors", on ? "bg-cyan-400/10" : "hover:bg-white/[0.05]")}
            >
              <Avatar user={u} size={30} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-zinc-100">{displayName(u)}</span>
                <span className="block truncate text-[11px] text-zinc-500">@{u.username} · {u.online ? "online" : "offline"}</span>
              </span>
              <span className={cn("flex h-5 w-5 items-center justify-center rounded-md border", on ? "border-cyan-400 bg-cyan-400 text-zinc-950" : "border-white/20")}>
                {on && <Check className="h-3.5 w-3.5" />}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
