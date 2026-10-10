import React, { useEffect, useState } from "react";
import { Megaphone, Siren, Users } from "lucide-react";
import { useStore } from "../../contexts/AppStore";
import { useToast } from "../../contexts/ToastContext";
import { Button, Field, Modal, Textarea } from "../../components/ui/primitives";
import { cn } from "../../lib/utils";
import { isAdmin } from "../../lib/format";
import { UserPicker } from "../UserPicker";
import { useUI } from "../UIContext";

const TEMPLATES = ["Need help ASAP", "Jump in voice now", "Server is down", "Check the incident board", "Call me back"];

export function PageComposer() {
  const { pageComposer, closePageComposer } = useUI();
  const { state, sendPage } = useStore();
  const { toast } = useToast();
  const [kind, setKind] = useState("emergency");
  const [everyone, setEveryone] = useState(true);
  const [targets, setTargets] = useState([]);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const open = Boolean(pageComposer);
  const broadcastBlocked = state.settings.who_can_broadcast === "admins" && !isAdmin(state.me);

  useEffect(() => {
    if (!pageComposer) return;
    const preset = pageComposer.targetIds || [];
    setKind(pageComposer.kind || "emergency");
    setTargets(preset);
    setEveryone(preset.length === 0);
    setMessage(pageComposer.message || "");
  }, [pageComposer]);

  const timeout = state.settings.page_ack_timeout_seconds || 60;
  const submit = async () => {
    if (!message.trim()) {
      toast({ type: "warning", title: "Add a message", description: "Say what's happening so people can respond fast." });
      return;
    }
    if (kind === "emergency" && !everyone && targets.length === 0) {
      toast({ type: "warning", title: "Pick someone to page", description: "Or switch to Everyone." });
      return;
    }
    setSending(true);
    try {
      await sendPage({
        kind,
        message: message.trim(),
        target_ids: kind === "broadcast" || everyone ? [] : targets,
        incident_id: pageComposer?.incidentId,
      });
      toast({
        type: "success",
        title: kind === "broadcast" ? "Broadcast sent" : "Page sent",
        description: kind === "broadcast" || everyone ? "Everyone is being alerted now." : `Alerting ${targets.length} ${targets.length === 1 ? "person" : "people"} now.`,
      });
      closePageComposer();
    } catch (err) {
      toast({ type: "destructive", title: "Page not sent", description: err.message });
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={closePageComposer}
      title="Send a page"
      description="Pages ring loudly on every device, even when the app is closed (if notifications are on)."
      footer={
        <>
          <Button variant="ghost" onClick={closePageComposer}>Cancel</Button>
          <Button variant={kind === "broadcast" ? "subtle" : "danger"} icon={kind === "broadcast" ? Megaphone : Siren} loading={sending} onClick={submit}>
            {kind === "broadcast" ? "Broadcast" : "Page now"}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-2">
          {[
            { id: "emergency", label: "Emergency", Icon: Siren, desc: "Rings until acknowledged, escalates", cls: "border-rose-500/50 bg-rose-500/10" },
            { id: "broadcast", label: "Broadcast", Icon: Megaphone, desc: "Announcement to everyone", cls: "border-amber-400/50 bg-amber-400/10" },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={opt.id === "broadcast" && broadcastBlocked}
              onClick={() => setKind(opt.id)}
              className={cn(
                "rounded-2xl border p-3 text-left transition disabled:opacity-40",
                kind === opt.id ? opt.cls : "border-white/10 hover:bg-white/[0.04]"
              )}
            >
              <opt.Icon className={cn("h-5 w-5", opt.id === "emergency" ? "text-rose-300" : "text-amber-300")} />
              <div className="mt-2 text-sm font-semibold text-white">{opt.label}</div>
              <div className="text-xs text-zinc-400">{opt.id === "broadcast" && broadcastBlocked ? "Supervisors only" : opt.desc}</div>
            </button>
          ))}
        </div>

        {kind === "emergency" && (
          <Field label="Who should be paged?">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEveryone(true)}
                className={cn("flex flex-1 items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition",
                  everyone ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-200" : "border-white/10 text-zinc-300 hover:bg-white/[0.04]")}
              >
                <Users className="h-4 w-4" /> Everyone
              </button>
              <button
                type="button"
                onClick={() => setEveryone(false)}
                className={cn("flex-1 rounded-xl border px-3 py-2 text-sm font-semibold transition",
                  !everyone ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-200" : "border-white/10 text-zinc-300 hover:bg-white/[0.04]")}
              >
                Specific people {targets.length > 0 && `(${targets.length})`}
              </button>
            </div>
          </Field>
        )}
        {kind === "emergency" && !everyone && <UserPicker selected={targets} onChange={setTargets} />}

        <Field label="Message">
          <Textarea rows={3} maxLength={500} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="What's going on?" />
          <div className="flex flex-wrap gap-1.5 pt-1">
            {TEMPLATES.map((t) => (
              <button key={t} type="button" onClick={() => setMessage(t)} className="rounded-full border border-white/10 px-2.5 py-1 text-xs text-zinc-300 hover:border-cyan-400/40 hover:text-white">
                {t}
              </button>
            ))}
          </div>
        </Field>

        {pageComposer?.incidentId && (
          <p className="rounded-xl border border-orange-400/20 bg-orange-500/10 px-3 py-2 text-xs text-orange-200">Linked to incident #{pageComposer.incidentId}.</p>
        )}
        {kind === "emergency" && (
          <p className="text-xs leading-relaxed text-zinc-500">
            If nobody acknowledges within {timeout}s, it rings again. Unanswered targeted pages widen to everyone on the second escalation.
          </p>
        )}
      </div>
    </Modal>
  );
}
