import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { BellOff, CheckCircle2, Megaphone, MessageSquare, Siren } from "lucide-react";
import { useStore } from "../../contexts/AppStore";
import { useToast } from "../../contexts/ToastContext";
import { Avatar, Button } from "../../components/ui/primitives";
import { displayName, PAGE_KIND_META, relativeTime } from "../../lib/format";

/** Full-screen ringing alert, shown above everything until acknowledged or silenced. */
export function IncomingPage() {
  const { state, ringing, ackPage, dismissPage } = useStore();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const page = ringing[0];
  const sender = page ? state.users[page.sender_id] : null;
  const meta = page ? PAGE_KIND_META[page.kind] || PAGE_KIND_META.emergency : null;
  const Icon = page?.kind === "broadcast" ? Megaphone : Siren;

  const acknowledge = async () => {
    setBusy(true);
    try {
      await ackPage(page.id);
      toast({ type: "success", title: "Acknowledged", description: `${displayName(sender)} knows you're on it.` });
    } catch (err) {
      toast({ type: "destructive", title: "Couldn't acknowledge", description: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {page && (
        <motion.div
          key={page.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          role="alertdialog"
          aria-modal="true"
          aria-label={`${meta.label} from ${displayName(sender)}`}
        >
          <motion.div
            initial={{ scale: 0.9, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 24 }}
            className="relative w-full max-w-md overflow-hidden rounded-[28px] border border-rose-500/30 bg-[#140d10] p-6 text-center shadow-[0_0_120px_-20px_rgba(244,63,94,0.6)] sm:p-8"
          >
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(244,63,94,0.25),transparent_60%)]" />
            <div className="relative mx-auto mb-5 flex h-28 w-28 items-center justify-center">
              {[0, 1, 2].map((i) => (
                <motion.span
                  key={i}
                  className="absolute inset-0 rounded-full border-2 border-rose-400/60"
                  animate={{ scale: [1, 1.7], opacity: [0.7, 0] }}
                  transition={{ duration: 1.8, repeat: Infinity, delay: i * 0.6, ease: "easeOut" }}
                />
              ))}
              <div className={`relative flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br ${meta.accent} shadow-2xl`}>
                <Icon className="h-9 w-9 text-white" />
              </div>
            </div>
            <p className="relative text-xs font-bold uppercase tracking-[0.25em] text-rose-300">
              {meta.label}{page.escalation_level > 0 ? ` · escalation ${page.escalation_level}` : ""}
            </p>
            <div className="relative mt-3 flex items-center justify-center gap-2">
              <Avatar user={sender} size={28} showStatus={false} />
              <span className="text-lg font-bold text-white">{displayName(sender)}</span>
              <span className="text-xs text-zinc-500">{relativeTime(page.created_at)}</span>
            </div>
            <p className="relative mt-4 whitespace-pre-wrap break-words text-xl font-semibold leading-snug text-white">{page.message}</p>
            {ringing.length > 1 && <p className="relative mt-2 text-xs text-rose-200/80">+{ringing.length - 1} more ringing</p>}

            <div className="relative mt-7 space-y-2.5">
              <Button variant="success" size="lg" className="w-full" icon={CheckCircle2} loading={busy} onClick={acknowledge} data-autofocus>
                Acknowledge
              </Button>
              <div className="grid grid-cols-2 gap-2.5">
                <Button variant="subtle" icon={MessageSquare} onClick={() => { dismissPage(page.id); navigate(`/app/dm/${page.sender_id}`); }}>
                  Reply
                </Button>
                <Button variant="subtle" icon={BellOff} onClick={() => dismissPage(page.id)}>
                  Silence
                </Button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
