import React, { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity, AlertTriangle, BellRing, ClipboardList, Cpu, Database, HardDrive, MemoryStick, MessageSquare, RefreshCw, Users,
} from "lucide-react";
import { useStore } from "../../contexts/AppStore";
import { Card, IconButton, Spinner } from "../../components/ui/primitives";
import { cn } from "../../lib/utils";
import { formatDuration, relativeTime } from "../../lib/format";
import { api } from "../../lib/api";

function StatCard({ icon: Icon, label, value, tone = "cyan", series, seriesKey }) {
  const tones = {
    cyan: "from-cyan-400/20 text-cyan-300",
    rose: "from-rose-500/20 text-rose-300",
    amber: "from-amber-400/20 text-amber-300",
    emerald: "from-emerald-400/20 text-emerald-300",
    violet: "from-violet-400/20 text-violet-300",
  };
  const max = series ? Math.max(1, ...series.map((d) => d[seriesKey])) : 1;
  return (
    <Card className="relative overflow-hidden p-4">
      <div className={cn("pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-gradient-to-br to-transparent blur-2xl", tones[tone])} />
      <div className="relative flex items-center gap-2 text-xs font-semibold text-zinc-400">
        <Icon className={cn("h-4 w-4", tones[tone].split(" ")[1])} /> {label}
      </div>
      <div className="relative mt-2 text-3xl font-bold tabular-nums text-white">{value ?? "—"}</div>
      {series && (
        <div className="relative mt-3 flex h-10 items-end gap-1" aria-label={`${label}, last 7 days`}>
          {series.map((d, i) => (
            <motion.div
              key={d.day}
              initial={{ height: 0 }}
              animate={{ height: `${Math.max(6, (d[seriesKey] / max) * 100)}%` }}
              transition={{ delay: i * 0.04, type: "spring", stiffness: 200, damping: 22 }}
              className={cn("flex-1 rounded-sm", i === series.length - 1 ? "bg-cyan-400" : "bg-white/15")}
              title={`${d.day}: ${d[seriesKey]}`}
            />
          ))}
        </div>
      )}
    </Card>
  );
}

function Meter({ icon: Icon, label, value }) {
  const pct = typeof value === "number" ? value : null;
  const color = pct == null ? "bg-zinc-600" : pct > 85 ? "bg-rose-400" : pct > 65 ? "bg-amber-400" : "bg-emerald-400";
  return (
    <div>
      <div className="flex items-center justify-between text-xs">
        <span className="inline-flex items-center gap-1.5 text-zinc-400"><Icon className="h-3.5 w-3.5" />{label}</span>
        <span className="tabular-nums text-zinc-200">{pct == null ? "n/a" : `${pct}%`}</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
        <motion.div className={cn("h-full rounded-full", color)} initial={{ width: 0 }} animate={{ width: `${pct || 0}%` }} />
      </div>
    </div>
  );
}

const FEATURE_LABELS = {
  email: "Email (Resend)", push: "Push notifications", voice: "Voice (LiveKit)", sms: "SMS",
  google: "Google sign-in", discord_webhook: "Discord webhook", telegram: "Telegram",
};

export function Overview() {
  const { state } = useStore();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await api.get("/admin/overview"));
    } catch {
      /* shown as empty */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load]);

  if (!data) return <div className="flex justify-center py-16"><Spinner /></div>;
  const { today, live, series, health } = data;
  const feed = [
    ...state.adminEvents.map((e) => ({ ...e, live: true })),
    ...data.recent_audit,
  ].slice(0, 14);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-zinc-400">Live numbers for your workspace. Refreshes every 30s.</p>
        <IconButton label="Refresh" onClick={load}><RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} /></IconButton>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard icon={Users} label="Online now" value={live.online_users} tone="emerald" />
        <StatCard icon={MessageSquare} label="Messages today" value={today.messages} series={series} seriesKey="messages" />
        <StatCard icon={BellRing} label="Pages today" value={today.pages} tone="rose" series={series} seriesKey="pages" />
        <StatCard icon={ClipboardList} label="Open incidents" value={today.open_incidents} tone="amber" />
        <StatCard icon={AlertTriangle} label="Failed logins (24h)" value={today.failed_logins} tone="violet" />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <Card className="p-4 lg:col-span-1">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-white"><Activity className="h-4 w-4 text-emerald-400" /> System health</h3>
          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-white/[0.03] p-3">
              <div className="text-zinc-500">Uptime</div>
              <div className="mt-1 text-sm font-semibold text-white">{formatDuration(health.uptime_seconds)}</div>
            </div>
            <div className="rounded-xl bg-white/[0.03] p-3">
              <div className="inline-flex items-center gap-1 text-zinc-500"><Database className="h-3 w-3" />DB latency</div>
              <div className={cn("mt-1 text-sm font-semibold", health.database_latency_ms == null ? "text-rose-300" : "text-white")}>
                {health.database_latency_ms == null ? "Down" : `${health.database_latency_ms} ms`}
              </div>
            </div>
            <div className="rounded-xl bg-white/[0.03] p-3">
              <div className="text-zinc-500">Connections</div>
              <div className="mt-1 text-sm font-semibold text-white">{live.connections}</div>
            </div>
            <div className="rounded-xl bg-white/[0.03] p-3">
              <div className="text-zinc-500">In voice</div>
              <div className="mt-1 text-sm font-semibold text-white">{live.in_voice}</div>
            </div>
          </div>
          <div className="mt-4 space-y-3">
            <Meter icon={Cpu} label="CPU" value={health.resources.cpu} />
            <Meter icon={MemoryStick} label="Memory" value={health.resources.memory} />
            <Meter icon={HardDrive} label="Disk" value={health.resources.disk} />
          </div>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {Object.entries(health.features).map(([key, on]) => (
              <span key={key} className={cn("rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                on ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200" : "border-white/10 text-zinc-500")}>
                {FEATURE_LABELS[key] || key}
              </span>
            ))}
          </div>
        </Card>

        <Card className="p-4 lg:col-span-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
            <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" /></span>
            Live activity
          </h3>
          <ul className="mt-3 divide-y divide-white/5">
            {feed.length === 0 && <li className="py-6 text-center text-sm text-zinc-500">No activity yet.</li>}
            {feed.map((e, i) => (
              <li key={`${e.id || e.timestamp}-${i}`} className="flex items-start gap-3 py-2.5">
                <span className={cn("mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full", /fail|ban|revok|termin/i.test(e.action) ? "bg-rose-400" : /page/i.test(e.action) ? "bg-amber-400" : "bg-cyan-400")} />
                <div className="min-w-0 flex-1">
                  <div className="text-sm text-zinc-200"><span className="font-semibold text-white">{e.username || "Anonymous"}</span> · {e.action}</div>
                  {e.details && <div className="truncate text-xs text-zinc-500">{e.details}</div>}
                </div>
                <span className="shrink-0 text-[11px] text-zinc-500">{relativeTime(e.timestamp)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
