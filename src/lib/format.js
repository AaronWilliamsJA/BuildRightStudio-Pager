export function displayName(user) {
  if (!user) return "Unknown";
  return user.display_name || user.username || "Unknown";
}

const PALETTE = [
  ["#22d3ee", "#0e7490"],
  ["#818cf8", "#4338ca"],
  ["#f472b6", "#be185d"],
  ["#34d399", "#047857"],
  ["#fbbf24", "#b45309"],
  ["#fb7185", "#be123c"],
  ["#a78bfa", "#6d28d9"],
  ["#60a5fa", "#1d4ed8"],
];

export function colorFor(id = "") {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}

export function initials(user) {
  const name = displayName(user).replace(/[^A-Za-z0-9 ]/g, " ").trim();
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return (name.slice(0, 2) || "?").toUpperCase();
}

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const dateFmt = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });
const shortDateFmt = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });

export function formatTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : timeFmt.format(d);
}

export function isSameDay(a, b) {
  const x = new Date(a);
  const y = new Date(b);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
}

export function formatDay(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  if (isSameDay(d, now)) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(d, yesterday)) return "Yesterday";
  return dateFmt.format(d);
}

export function formatStamp(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  if (isSameDay(d, now)) return `Today at ${timeFmt.format(d)}`;
  return `${shortDateFmt.format(d)}, ${timeFmt.format(d)}`;
}

export function relativeTime(iso) {
  if (!iso) return "";
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 45) return "just now";
  if (diff < 3600) return `${Math.round(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.round(diff / 3600)}h ago`;
  if (diff < 86400 * 7) return `${Math.round(diff / 86400)}d ago`;
  return shortDateFmt.format(new Date(iso));
}

export function formatDuration(seconds) {
  if (seconds == null) return "—";
  const s = Math.floor(seconds);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  return `${m}m ${s % 60}s`;
}

export const ROLE_STYLES = {
  "Command Staff": "text-rose-300 bg-rose-500/10 border-rose-500/20",
  Supervisor: "text-violet-300 bg-violet-500/10 border-violet-500/20",
  "Radio Operator": "text-emerald-300 bg-emerald-500/10 border-emerald-500/20",
  "Field Responder": "text-sky-300 bg-sky-500/10 border-sky-500/20",
};

export const ADMIN_ROLES = ["Supervisor", "Radio Operator", "Command Staff"];
export const isAdmin = (user) => Boolean(user && ADMIN_ROLES.includes(user.role));

export const STATUS_META = {
  available: { label: "Available", dot: "bg-emerald-400", ring: "ring-emerald-400/40" },
  busy: { label: "Busy", dot: "bg-amber-400", ring: "ring-amber-400/40" },
  dnd: { label: "Do not disturb", dot: "bg-rose-500", ring: "ring-rose-500/40" },
  offline: { label: "Offline", dot: "bg-zinc-500", ring: "ring-zinc-500/30" },
};

export const PRIORITY_META = {
  critical: { label: "Critical", cls: "text-rose-200 bg-rose-500/15 border-rose-500/30", dot: "bg-rose-500" },
  high: { label: "High", cls: "text-orange-200 bg-orange-500/15 border-orange-500/30", dot: "bg-orange-400" },
  medium: { label: "Medium", cls: "text-amber-200 bg-amber-500/10 border-amber-500/25", dot: "bg-amber-300" },
  low: { label: "Low", cls: "text-sky-200 bg-sky-500/10 border-sky-500/25", dot: "bg-sky-400" },
};

export const INCIDENT_STATUS_META = {
  open: { label: "Open", cls: "text-rose-200 bg-rose-500/10 border-rose-500/25" },
  acknowledged: { label: "Acknowledged", cls: "text-amber-200 bg-amber-500/10 border-amber-500/25" },
  in_progress: { label: "In progress", cls: "text-sky-200 bg-sky-500/10 border-sky-500/25" },
  resolved: { label: "Resolved", cls: "text-emerald-200 bg-emerald-500/10 border-emerald-500/25" },
};

export const PAGE_KIND_META = {
  emergency: { label: "Emergency page", short: "Emergency", cls: "text-rose-200", accent: "from-rose-500 to-orange-500" },
  broadcast: { label: "Broadcast", short: "Broadcast", cls: "text-amber-200", accent: "from-amber-400 to-yellow-500" },
  incident: { label: "Incident page", short: "Incident", cls: "text-orange-200", accent: "from-orange-500 to-rose-500" },
};
