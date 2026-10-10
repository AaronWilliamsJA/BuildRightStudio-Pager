import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, ClipboardList, Megaphone, Siren, TimerReset } from "lucide-react";
import { isPageForMe, useStore } from "../../contexts/AppStore";
import { useToast } from "../../contexts/ToastContext";
import { Avatar, Button } from "../../components/ui/primitives";
import { cn } from "../../lib/utils";
import { displayName, isAdmin, PAGE_KIND_META, relativeTime } from "../../lib/format";

const STATUS = {
  active: { label: "Ringing", cls: "bg-rose-500/15 text-rose-200 border-rose-500/30", pulse: true },
  acknowledged: { label: "Acknowledged", cls: "bg-emerald-500/15 text-emerald-200 border-emerald-500/30" },
  unanswered: { label: "Unanswered", cls: "bg-amber-500/15 text-amber-200 border-amber-500/30" },
  resolved: { label: "Resolved", cls: "bg-white/5 text-zinc-400 border-white/10" },
};

function useCountdown(iso) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!iso) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [iso]);
  if (!iso) return null;
  return Math.max(0, Math.round((new Date(iso).getTime() - now) / 1000));
}

export function PageCard({ page, compact = false }) {
  const { state, ackPage, resolvePage } = useStore();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(null);
  const meId = state.me?.id;
  const sender = state.users[page.sender_id];
  const meta = PAGE_KIND_META[page.kind] || PAGE_KIND_META.emergency;
  const status = STATUS[page.status] || STATUS.active;
  const ackedByMe = page.acks.some((a) => a.user_id === meId);
  const canAck = isPageForMe(page, meId) && !ackedByMe && page.status !== "resolved";
  const canResolve = page.status !== "resolved" && (page.sender_id === meId || isAdmin(state.me));
  const countdown = useCountdown(page.status === "active" ? page.next_escalation_at : null);
  const recipients = page.target_ids.length
    ? page.target_ids.map((id) => displayName(state.users[id])).join(", ")
    : "Everyone";
  const Icon = page.kind === "broadcast" ? Megaphone : Siren;

  const run = async (which, fn) => {
    setBusy(which);
    try {
      await fn(page.id);
    } catch (err) {
      toast({ type: "destructive", title: "Action failed", description: err.message });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={cn(
      "relative overflow-hidden rounded-2xl border bg-[#141418] p-4",
      page.status === "active" ? "border-rose-500/30" : "border-white/[0.07]"
    )}>
      <div className={cn("absolute inset-y-0 left-0 w-1 bg-gradient-to-b", meta.accent)} />
      <div className="flex items-start gap-3 pl-1">
        <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white", meta.accent, page.status === "active" && "animate-pulse")}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={cn("text-sm font-bold", meta.cls)}>{meta.label}</span>
            <span className={cn("rounded-full border px-2 py-0.5 text-[10px] font-semibold", status.cls)}>{status.label}</span>
            {page.escalation_level > 0 && (
              <span className="rounded-full border border-orange-400/30 bg-orange-500/10 px-2 py-0.5 text-[10px] font-semibold text-orange-200">
                Escalation {page.escalation_level}
              </span>
            )}
            <span className="text-xs text-zinc-500">{relativeTime(page.created_at)}</span>
          </div>
          <p className="mt-1.5 whitespace-pre-wrap break-words text-[15px] text-white">{page.message}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <Avatar user={sender} size={18} showStatus={false} /> {displayName(sender)}
            </span>
            <span>→ {recipients}</span>
            {countdown != null && countdown > 0 && (
              <span className="inline-flex items-center gap-1 text-amber-300">
                <TimerReset className="h-3.5 w-3.5" /> re-pages in {countdown}s
              </span>
            )}
          </div>
          {page.acks.length > 0 && !compact && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              {page.acks.map((a) => (
                <span key={a.user_id} className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 py-0.5 pl-0.5 pr-2 text-xs text-emerald-200">
                  <Avatar user={state.users[a.user_id]} size={18} showStatus={false} />
                  {displayName(state.users[a.user_id])} · {relativeTime(a.acked_at)}
                </span>
              ))}
            </div>
          )}
          {(canAck || canResolve || page.incident_id) && (
            <div className="mt-3 flex flex-wrap gap-2">
              {canAck && (
                <Button size="sm" variant="success" icon={CheckCircle2} loading={busy === "ack"} onClick={() => run("ack", ackPage)}>
                  Acknowledge
                </Button>
              )}
              {canResolve && (
                <Button size="sm" variant="subtle" loading={busy === "resolve"} onClick={() => run("resolve", resolvePage)}>
                  Resolve
                </Button>
              )}
              {page.incident_id && (
                <Button size="sm" variant="ghost" icon={ClipboardList} onClick={() => navigate(`/app/incidents/${page.incident_id}`)}>
                  Incident #{page.incident_id}
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
