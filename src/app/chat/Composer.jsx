import React, { useEffect, useRef, useState } from "react";
import { SendHorizonal } from "lucide-react";
import { cn } from "../../lib/utils";
import { displayName } from "../../lib/format";

const MAX = 2000;

export function Composer({ placeholder, onSend, onTyping, disabled, typingUsers = [], connected }) {
  const [value, setValue] = useState("");
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [value]);

  const submit = () => {
    const text = value.trim();
    if (!text || text.length > MAX || disabled) return;
    onSend(text);
    setValue("");
    onTyping?.(false);
  };

  const typingText = (() => {
    const names = typingUsers.map(displayName);
    if (!names.length) return "";
    if (names.length === 1) return `${names[0]} is typing…`;
    if (names.length === 2) return `${names[0]} and ${names[1]} are typing…`;
    return "Several people are typing…";
  })();

  return (
    <div className="shrink-0 px-3 pb-[max(env(safe-area-inset-bottom),12px)] pt-1 sm:px-4">
      <div
        className={cn(
          "flex items-end gap-2 rounded-2xl border bg-[#18181d] px-3 py-2 transition-colors",
          value.length > MAX ? "border-rose-500/50" : "border-white/[0.08] focus-within:border-cyan-400/40"
        )}
      >
        <textarea
          ref={ref}
          rows={1}
          value={value}
          disabled={disabled}
          aria-label={placeholder}
          placeholder={connected ? placeholder : "Reconnecting… messages will send when you're back online"}
          onChange={(e) => {
            setValue(e.target.value);
            onTyping?.(e.target.value.trim().length > 0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          className="max-h-[200px] min-h-[24px] flex-1 resize-none bg-transparent py-1.5 text-[15px] leading-6 text-white placeholder:text-zinc-500 outline-none"
        />
        {value.length > MAX - 200 && (
          <span className={cn("pb-2 text-[11px] tabular-nums", value.length > MAX ? "text-rose-400" : "text-zinc-500")}>
            {MAX - value.length}
          </span>
        )}
        <button
          type="button"
          onClick={submit}
          disabled={!value.trim() || value.length > MAX || disabled}
          aria-label="Send message"
          className="mb-0.5 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-400 text-zinc-950 transition hover:bg-cyan-300 disabled:bg-white/[0.06] disabled:text-zinc-500"
        >
          <SendHorizonal className="h-[18px] w-[18px]" />
        </button>
      </div>
      <div className="h-5 px-1 pt-1 text-xs text-zinc-400" aria-live="polite">
        {typingText && (
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex gap-0.5">
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-400 [animation-delay:-0.3s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-400 [animation-delay:-0.15s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-400" />
            </span>
            {typingText}
          </span>
        )}
      </div>
    </div>
  );
}
