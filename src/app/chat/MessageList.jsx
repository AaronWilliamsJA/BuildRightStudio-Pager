import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, Copy, Pencil, RotateCw, Trash2 } from "lucide-react";
import { Avatar, IconButton, Spinner, Textarea } from "../../components/ui/primitives";
import { cn } from "../../lib/utils";
import { displayName, formatDay, formatStamp, formatTime, isSameDay, ROLE_STYLES } from "../../lib/format";
import { api } from "../../lib/api";
import { useToast } from "../../contexts/ToastContext";

const URL_RE = /(https?:\/\/[^\s<>()]+[^\s<>().,!?;:'"])/g;
const GROUP_WINDOW_MS = 5 * 60 * 1000;

function RichText({ text }) {
  const parts = text.split(URL_RE);
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer nofollow" className="text-cyan-300 underline-offset-2 hover:underline break-all">
        {part}
      </a>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}

function MessageRow({ msg, grouped, author, isMine, canModerate, onRetry, onOpenProfile }) {
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(msg.content);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const text = draft.trim();
    if (!text || text === msg.content) {
      setEditing(false);
      return;
    }
    setBusy(true);
    try {
      await api.patch(`/messages/${msg.id}`, { content: text });
      setEditing(false);
    } catch (err) {
      toast({ type: "destructive", title: "Edit failed", description: err.message });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm("Delete this message?")) return;
    try {
      await api.del(`/messages/${msg.id}`);
    } catch (err) {
      toast({ type: "destructive", title: "Delete failed", description: err.message });
    }
  };

  const name = author ? displayName(author) : msg.sender_name || "Deleted user";
  const role = author?.role;

  return (
    <div
      className={cn(
        "group relative flex gap-3 px-4 transition-colors hover:bg-white/[0.025] sm:px-5",
        grouped ? "py-0.5" : "pt-3 pb-0.5",
        msg.pending && "opacity-60",
        msg.failed && "opacity-100"
      )}
    >
      <div className="w-10 shrink-0">
        {grouped ? (
          <span className="mt-1 hidden text-[10px] text-zinc-600 group-hover:block">{formatTime(msg.created_at)}</span>
        ) : (
          <button type="button" onClick={() => author && onOpenProfile(author.id)} aria-label={`View ${name}`}>
            <Avatar user={author || { username: name, id: name }} size={40} showStatus={false} />
          </button>
        )}
      </div>
      <div className="min-w-0 flex-1">
        {!grouped && (
          <div className="flex flex-wrap items-baseline gap-x-2">
            <button type="button" onClick={() => author && onOpenProfile(author.id)} className="text-[15px] font-semibold text-white hover:underline">
              {name}
            </button>
            {role && role !== "Field Responder" && (
              <span className={cn("rounded border px-1 py-px text-[9px] font-bold uppercase tracking-wide", ROLE_STYLES[role])}>{role}</span>
            )}
            <span className="text-[11px] text-zinc-500">{formatStamp(msg.created_at)}</span>
          </div>
        )}
        {editing ? (
          <div className="mt-1 space-y-2">
            <Textarea
              value={draft}
              autoFocus
              rows={Math.min(8, draft.split("\n").length + 1)}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  save();
                }
                if (e.key === "Escape") setEditing(false);
              }}
            />
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <span>Enter to save · Esc to cancel</span>
              {busy && <Spinner className="h-3.5 w-3.5" />}
            </div>
          </div>
        ) : (
          <div className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-zinc-200">
            <RichText text={msg.content} />
            {msg.edited_at && <span className="ml-1 text-[10px] text-zinc-500">(edited)</span>}
          </div>
        )}
        {msg.failed && (
          <button type="button" onClick={() => onRetry(msg)} className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-rose-300 hover:text-rose-200">
            <RotateCw className="h-3 w-3" /> {msg.failed} · Retry
          </button>
        )}
      </div>
      {!msg.pending && !editing && msg.id != null && (
        <div className="absolute -top-3 right-4 hidden items-center gap-0.5 rounded-lg border border-white/10 bg-[#18181d] p-0.5 shadow-xl group-hover:flex">
          <IconButton label="Copy text" size="sm" onClick={() => navigator.clipboard?.writeText(msg.content)}>
            <Copy className="h-3.5 w-3.5" />
          </IconButton>
          {isMine && (
            <IconButton label="Edit message" size="sm" onClick={() => { setDraft(msg.content); setEditing(true); }}>
              <Pencil className="h-3.5 w-3.5" />
            </IconButton>
          )}
          {(isMine || canModerate) && (
            <IconButton label="Delete message" size="sm" tone="danger" onClick={remove}>
              <Trash2 className="h-3.5 w-3.5" />
            </IconButton>
          )}
        </div>
      )}
    </div>
  );
}

export function MessageList({ bucket, users, meId, canModerate, onLoadOlder, onRetry, onOpenProfile, intro }) {
  const scrollRef = useRef(null);
  const atBottomRef = useRef(true);
  const prevRef = useRef({ firstId: null, height: 0, count: 0 });
  const [showJump, setShowJump] = useState(false);
  const items = useMemo(() => bucket?.items || [], [bucket?.items]);

  const scrollToBottom = useCallback((smooth = false) => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }, []);

  // Keep the viewport stable when older messages are prepended, and stick to the
  // bottom when new ones arrive while the user is already at the bottom.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const firstId = items.find((m) => m.id != null)?.id ?? null;
    const prev = prevRef.current;
    if (prev.firstId != null && firstId != null && firstId < prev.firstId) {
      el.scrollTop += el.scrollHeight - prev.height;
    } else if (atBottomRef.current || (items.length && items[items.length - 1]?.pending)) {
      el.scrollTop = el.scrollHeight;
    } else if (items.length > prev.count) {
      setShowJump(true);
    }
    prevRef.current = { firstId, height: el.scrollHeight, count: items.length };
  }, [items]);

  useEffect(() => {
    atBottomRef.current = true;
    setShowJump(false);
    requestAnimationFrame(() => scrollToBottom());
  }, [bucket?.loaded, scrollToBottom]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    atBottomRef.current = distance < 80;
    if (atBottomRef.current) setShowJump(false);
    if (el.scrollTop < 200 && bucket?.hasMore && !bucket?.loading) onLoadOlder();
  };

  return (
    <div className="relative min-h-0 flex-1">
      <div ref={scrollRef} onScroll={onScroll} className="absolute inset-0 overflow-y-auto overscroll-contain pb-4 custom-scrollbar" role="log" aria-live="polite">
        {bucket?.loading && (
          <div className="flex justify-center py-4"><Spinner /></div>
        )}
        {bucket?.loaded && !bucket.hasMore && intro}
        {!bucket?.loaded && !bucket?.loading && <div className="flex justify-center py-10"><Spinner /></div>}
        {items.map((msg, index) => {
          const prev = items[index - 1];
          const newDay = !prev || !isSameDay(prev.created_at, msg.created_at);
          const grouped = !newDay && prev && prev.sender_id === msg.sender_id && prev.sender_name === msg.sender_name &&
            new Date(msg.created_at) - new Date(prev.created_at) < GROUP_WINDOW_MS;
          const author = msg.sender_id ? users[msg.sender_id] : null;
          return (
            <React.Fragment key={msg.id ?? msg.nonce}>
              {newDay && (
                <div className="relative my-4 flex items-center px-5" role="separator">
                  <div className="h-px flex-1 bg-white/[0.06]" />
                  <span className="mx-3 text-[11px] font-semibold text-zinc-500">{formatDay(msg.created_at)}</span>
                  <div className="h-px flex-1 bg-white/[0.06]" />
                </div>
              )}
              <MessageRow
                msg={msg}
                grouped={grouped}
                author={author}
                isMine={msg.sender_id === meId}
                canModerate={canModerate && msg.kind !== "dm"}
                onRetry={onRetry}
                onOpenProfile={onOpenProfile}
              />
            </React.Fragment>
          );
        })}
      </div>
      {showJump && (
        <button
          type="button"
          onClick={() => {
            atBottomRef.current = true;
            setShowJump(false);
            scrollToBottom(true);
          }}
          className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-cyan-400/30 bg-[#0f1a20]/95 px-3 py-1.5 text-xs font-semibold text-cyan-200 shadow-xl"
        >
          <ArrowDown className="h-3.5 w-3.5" /> New messages
        </button>
      )}
    </div>
  );
}

