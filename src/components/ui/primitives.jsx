import React, { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2, X } from "lucide-react";
import { cn } from "../../lib/utils";
import { colorFor, initials, STATUS_META } from "../../lib/format";

export function Avatar({ user, size = 36, status, speaking = false, className, showStatus = true }) {
  const [from, to] = colorFor(user?.id || user?.username || "");
  const effective = status || (user ? (user.online === false ? "offline" : user.status || "available") : null);
  const meta = STATUS_META[effective] || STATUS_META.offline;
  const dot = Math.max(10, Math.round(size * 0.32));
  return (
    <span className={cn("relative inline-flex shrink-0", className)} style={{ width: size, height: size }}>
      <span
        className={cn(
          "flex h-full w-full items-center justify-center rounded-full font-semibold text-white select-none transition-shadow duration-150",
          speaking && "ring-2 ring-emerald-400 ring-offset-2 ring-offset-[#101014] shadow-[0_0_18px_rgba(52,211,153,0.45)]"
        )}
        style={{ background: `linear-gradient(135deg, ${from}, ${to})`, fontSize: Math.max(10, size * 0.38) }}
        aria-hidden="true"
      >
        {initials(user)}
      </span>
      {showStatus && effective && (
        <span
          className={cn("absolute -bottom-0.5 -right-0.5 rounded-full border-[3px] border-[#101014]", meta.dot)}
          style={{ width: dot, height: dot }}
          title={meta.label}
        />
      )}
    </span>
  );
}

export const IconButton = React.forwardRef(function IconButton(
  { label, children, className, active, tone = "default", size = "md", ...props },
  ref
) {
  const tones = {
    default: active ? "bg-white/10 text-white" : "text-zinc-400 hover:text-white hover:bg-white/[0.07]",
    danger: active ? "bg-rose-500/20 text-rose-300" : "text-zinc-400 hover:text-rose-300 hover:bg-rose-500/10",
  };
  const sizes = { sm: "h-7 w-7", md: "h-9 w-9", lg: "h-11 w-11" };
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 disabled:opacity-40 disabled:pointer-events-none",
        sizes[size],
        tones[tone],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
});

export function Button({ children, variant = "primary", size = "md", loading, className, icon: Icon, ...props }) {
  const variants = {
    primary: "bg-gradient-to-b from-cyan-400 to-cyan-500 text-zinc-950 hover:from-cyan-300 hover:to-cyan-400 shadow-[0_0_0_1px_rgba(34,211,238,0.4),0_8px_24px_-8px_rgba(34,211,238,0.5)]",
    danger: "bg-gradient-to-b from-rose-500 to-rose-600 text-white hover:from-rose-400 hover:to-rose-500 shadow-[0_0_0_1px_rgba(244,63,94,0.45),0_10px_28px_-10px_rgba(244,63,94,0.7)]",
    subtle: "bg-white/[0.06] text-zinc-100 hover:bg-white/[0.1] border border-white/10",
    ghost: "text-zinc-300 hover:text-white hover:bg-white/[0.06]",
    success: "bg-gradient-to-b from-emerald-400 to-emerald-500 text-zinc-950 hover:from-emerald-300 hover:to-emerald-400",
  };
  const sizes = { sm: "h-8 px-3 text-xs gap-1.5", md: "h-10 px-4 text-sm gap-2", lg: "h-12 px-5 text-base gap-2" };
  return (
    <button
      type="button"
      className={cn(
        "inline-flex items-center justify-center rounded-xl font-semibold transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/70 disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap",
        variants[variant],
        sizes[size],
        className
      )}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : Icon ? <Icon className="h-4 w-4" /> : null}
      {children}
    </button>
  );
}

export function Spinner({ className }) {
  return <Loader2 className={cn("h-5 w-5 animate-spin text-zinc-400", className)} aria-label="Loading" />;
}

export function Badge({ children, className }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide", className)}>
      {children}
    </span>
  );
}

export function CountBadge({ count, className }) {
  if (!count) return null;
  return (
    <span className={cn("inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white", className)}>
      {count > 99 ? "99+" : count}
    </span>
  );
}

export function Switch({ checked, onChange, label, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 disabled:opacity-40",
        checked ? "bg-cyan-500" : "bg-zinc-700"
      )}
    >
      <span className={cn("inline-block h-5 w-5 rounded-full bg-white shadow transition-transform", checked ? "translate-x-[22px]" : "translate-x-0.5")} />
    </button>
  );
}

export const Input = React.forwardRef(function Input({ className, ...props }, ref) {
  return (
    <input
      ref={ref}
      className={cn(
        "h-10 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-sm text-white placeholder:text-zinc-500 outline-none transition focus:border-cyan-400/50 focus:ring-2 focus:ring-cyan-400/20 disabled:opacity-60",
        className
      )}
      {...props}
    />
  );
});

export const Textarea = React.forwardRef(function Textarea({ className, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      className={cn(
        "w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 outline-none transition focus:border-cyan-400/50 focus:ring-2 focus:ring-cyan-400/20 resize-none",
        className
      )}
      {...props}
    />
  );
});

export function Select({ className, children, ...props }) {
  return (
    <select
      className={cn(
        "h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-sm text-white outline-none transition focus:border-cyan-400/50 focus:ring-2 focus:ring-cyan-400/20",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function Field({ label, hint, children, className }) {
  return (
    <label className={cn("block space-y-1.5", className)}>
      <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">{label}</span>
      {children}
      {hint && <span className="block text-xs text-zinc-500">{hint}</span>}
    </label>
  );
}

export function Modal({ open, onClose, title, description, children, footer, size = "md", className }) {
  const panelRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", onKey);
    const prev = document.activeElement;
    setTimeout(() => panelRef.current?.querySelector("input, textarea, select, button[data-autofocus]")?.focus(), 50);
    return () => {
      window.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);
  const widths = { sm: "sm:max-w-sm", md: "sm:max-w-lg", lg: "sm:max-w-2xl", xl: "sm:max-w-4xl" };
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center p-0 sm:p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={typeof title === "string" ? title : undefined}
            initial={{ y: 24, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 24, opacity: 0, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            className={cn(
              "relative w-full max-h-[92dvh] overflow-hidden rounded-t-3xl sm:rounded-3xl border border-white/10 bg-[#121216] shadow-2xl flex flex-col",
              widths[size],
              className
            )}
          >
            {(title || onClose) && (
              <div className="relative z-10 flex items-start justify-between gap-4 px-5 pt-5 pb-3">
                <div className="min-w-0">
                  {title && <h2 className="text-lg font-bold text-white">{title}</h2>}
                  {description && <p className="mt-1 text-sm text-zinc-400">{description}</p>}
                </div>
                {onClose && (
                  <IconButton label="Close" onClick={onClose} size="sm">
                    <X className="h-4 w-4" />
                  </IconButton>
                )}
              </div>
            )}
            <div className="flex-1 overflow-y-auto px-5 pb-5 custom-scrollbar">{children}</div>
            {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-white/5 bg-black/20 px-5 py-3">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Popover({ open, onClose, children, className, align = "left" }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    };
    const onKey = (e) => e.key === "Escape" && onClose();
    setTimeout(() => document.addEventListener("pointerdown", onDown), 0);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={ref}
          initial={{ opacity: 0, y: 6, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 6, scale: 0.97 }}
          transition={{ duration: 0.12 }}
          className={cn(
            "absolute z-[150] min-w-[220px] rounded-2xl border border-white/10 bg-[#18181d] p-1.5 shadow-2xl",
            align === "right" ? "right-0" : "left-0",
            className
          )}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function MenuItem({ icon: Icon, children, onClick, tone = "default", right }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition-colors",
        tone === "danger" ? "text-rose-300 hover:bg-rose-500/10" : "text-zinc-200 hover:bg-white/[0.07]"
      )}
    >
      {Icon && <Icon className="h-4 w-4 shrink-0 opacity-80" />}
      <span className="flex-1 truncate">{children}</span>
      {right}
    </button>
  );
}

export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {Icon && (
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.08] to-transparent">
          <Icon className="h-6 w-6 text-cyan-300" />
        </div>
      )}
      <h3 className="text-base font-semibold text-white">{title}</h3>
      {children && <p className="mt-1.5 max-w-sm text-sm text-zinc-400">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Card({ className, children, ...props }) {
  return (
    <div
      className={cn("rounded-2xl border border-white/[0.07] bg-gradient-to-b from-white/[0.04] to-white/[0.01] backdrop-blur-sm", className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function SectionLabel({ children, action }) {
  return (
    <div className="flex items-center justify-between px-2 pb-1 pt-4 text-[11px] font-bold uppercase tracking-[0.08em] text-zinc-500">
      <span>{children}</span>
      {action}
    </div>
  );
}
