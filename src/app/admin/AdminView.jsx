import React, { useCallback, useEffect, useState } from "react";
import { NavLink, Navigate, useParams } from "react-router-dom";
import {
  Ban, Hash, LayoutDashboard, LogOut, Mail, MonitorSmartphone, Pencil, Plus, Radio, ScrollText, Search, ShieldCheck,
  SlidersHorizontal, Trash2, UserCheck, Users, Volume2,
} from "lucide-react";
import { useStore } from "../../contexts/AppStore";
import { useToast } from "../../contexts/ToastContext";
import { Avatar, Badge, Button, Card, EmptyState, Field, IconButton, Input, Select, Spinner, Switch } from "../../components/ui/primitives";
import { cn } from "../../lib/utils";
import { ADMIN_ROLES, displayName, isAdmin, relativeTime, ROLE_STYLES } from "../../lib/format";
import { api } from "../../lib/api";
import { AppHeader } from "../AppHeader";
import { CreateChannelModal } from "./CreateChannelModal";
import { Overview } from "./Overview";

const TABS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "members", label: "Members", icon: Users },
  { id: "live", label: "Live sessions", icon: Radio },
  { id: "audit", label: "Audit log", icon: ScrollText },
  { id: "channels", label: "Channels", icon: Hash },
  { id: "settings", label: "Settings", icon: SlidersHorizontal },
];
const ROLES = ["Field Responder", ...ADMIN_ROLES];

function Members() {
  const { state } = useStore();
  const { toast } = useToast();
  const [users, setUsers] = useState(null);
  const [query, setQuery] = useState("");

  const load = useCallback(() => api.get("/admin/users").then((d) => setUsers(d.users)).catch(() => setUsers([])), []);
  useEffect(() => { load(); }, [load]);

  const update = async (user, body, success) => {
    try {
      const updated = await api.patch(`/admin/users/${user.id}`, body);
      setUsers((list) => list.map((u) => (u.id === user.id ? { ...u, ...updated } : u)));
      toast({ type: "success", title: success });
    } catch (err) {
      toast({ type: "destructive", title: "Update failed", description: err.message });
    }
  };

  const logoutAll = async (user) => {
    try {
      const { revoked } = await api.post(`/admin/users/${user.id}/logout-all`);
      toast({ type: "success", title: `Signed ${user.username} out`, description: `${revoked} session(s) ended.` });
    } catch (err) {
      toast({ type: "destructive", title: "Failed", description: err.message });
    }
  };

  if (!users) return <div className="flex justify-center py-16"><Spinner /></div>;
  const q = query.toLowerCase();
  const filtered = users.filter((u) => !q || u.username.toLowerCase().includes(q) || (u.email || "").toLowerCase().includes(q));

  return (
    <div className="space-y-3">
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
        <Input className="pl-9" placeholder="Search members" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search members" />
      </div>
      <div className="space-y-2">
        {filtered.map((u) => {
          const live = state.users[u.id];
          const self = u.id === state.me?.id;
          return (
            <Card key={u.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar user={{ ...u, online: live?.online, status: live?.status }} size={40} />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate font-semibold text-white">{displayName(u)}</span>
                    <span className="text-xs text-zinc-500">@{u.username}</span>
                    {u.is_banned && <Badge className="border-rose-500/30 bg-rose-500/10 text-rose-200">Banned</Badge>}
                    {!u.is_verified && <Badge className="border-amber-500/30 bg-amber-500/10 text-amber-200">Unverified</Badge>}
                    {u.auth_provider === "google" && <Badge className="border-white/10 text-zinc-400">Google</Badge>}
                  </div>
                  <div className="truncate text-xs text-zinc-500">
                    {u.email || "no email"} · {live?.online ? "online now" : u.last_seen_at ? `seen ${relativeTime(u.last_seen_at)}` : "never online"}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Select className="h-9 w-[170px] text-xs" value={u.role} disabled={self} aria-label={`Role for ${u.username}`}
                  onChange={(e) => update(u, { role: e.target.value }, `${u.username} is now ${e.target.value}`)}>
                  {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                </Select>
                {!u.is_verified && (
                  <IconButton label="Mark email verified" onClick={() => update(u, { verified: true }, "Marked verified")}><UserCheck className="h-4 w-4" /></IconButton>
                )}
                <IconButton label="Sign out everywhere" onClick={() => logoutAll(u)}><LogOut className="h-4 w-4" /></IconButton>
                {!self && (
                  <IconButton label={u.is_banned ? "Unban" : "Ban"} tone="danger" active={u.is_banned}
                    onClick={() => {
                      if (!u.is_banned && !window.confirm(`Ban ${u.username}? They'll be disconnected immediately.`)) return;
                      update(u, { banned: !u.is_banned }, u.is_banned ? "Unbanned" : "Banned");
                    }}>
                    <Ban className="h-4 w-4" />
                  </IconButton>
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function LiveSessions() {
  const { state } = useStore();
  const { toast } = useToast();
  const [connections, setConnections] = useState(null);
  const load = useCallback(() => api.get("/admin/connections").then((d) => setConnections(d.connections)).catch(() => setConnections([])), []);
  useEffect(() => { load(); }, [load, state.sessionTick]);

  const terminate = async (c) => {
    try {
      await api.post(`/admin/connections/${c.connection_id}/terminate`);
      toast({ type: "success", title: `Disconnected ${c.username}` });
    } catch (err) {
      toast({ type: "destructive", title: "Failed", description: err.message });
    }
  };

  if (!connections) return <div className="flex justify-center py-16"><Spinner /></div>;
  if (!connections.length) return <EmptyState icon={Radio} title="Nobody connected">Live WebSocket connections show up here.</EmptyState>;
  return (
    <div className="space-y-2">
      {connections.map((c) => (
        <Card key={c.connection_id} className="flex items-center gap-3 p-3">
          <Avatar user={state.users[c.user_id] || { id: c.user_id, username: c.username }} size={36} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-white">{c.username}</span>
              <Badge className="border-white/10 text-zinc-400"><MonitorSmartphone className="h-3 w-3" />{c.client}</Badge>
            </div>
            <div className="truncate text-xs text-zinc-500">{c.ip_address} · connected {relativeTime(c.connected_at)} · {c.user_agent}</div>
          </div>
          <Button size="sm" variant="subtle" onClick={() => terminate(c)}>Disconnect</Button>
        </Card>
      ))}
    </div>
  );
}

function AuditLog() {
  const [data, setData] = useState(null);
  const [q, setQ] = useState("");
  const [action, setAction] = useState("");
  const [page, setPage] = useState(0);
  const limit = 50;

  useEffect(() => {
    const t = setTimeout(() => {
      const qs = new URLSearchParams({ limit: String(limit), offset: String(page * limit) });
      if (q) qs.set("q", q);
      if (action) qs.set("action", action);
      api.get(`/admin/audit-logs?${qs}`).then(setData).catch(() => setData({ logs: [], total: 0, actions: [] }));
    }, 250);
    return () => clearTimeout(t);
  }, [q, action, page]);

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <Input className="pl-9" placeholder="Search user, IP or details" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} aria-label="Search audit log" />
        </div>
        <Select className="sm:w-56" value={action} onChange={(e) => { setAction(e.target.value); setPage(0); }} aria-label="Filter by action">
          <option value="">All actions</option>
          {(data?.actions || []).map((a) => <option key={a} value={a}>{a}</option>)}
        </Select>
      </div>
      {!data ? <div className="flex justify-center py-16"><Spinner /></div> : (
        <Card className="divide-y divide-white/5">
          {data.logs.length === 0 && <p className="p-6 text-center text-sm text-zinc-500">No matching events.</p>}
          {data.logs.map((log) => (
            <div key={log.id} className="grid gap-1 px-4 py-2.5 text-sm sm:grid-cols-[150px_140px_1fr] sm:gap-3">
              <span className="text-xs text-zinc-500">{new Date(log.timestamp).toLocaleString()}</span>
              <span className={cn("text-xs font-semibold", /fail|ban|revok|termin|reuse/i.test(log.action) ? "text-rose-300" : "text-cyan-300")}>{log.action}</span>
              <span className="min-w-0 text-zinc-300">
                <span className="font-semibold text-white">{log.username || "Anonymous"}</span>
                {log.details && <span className="text-zinc-400"> · {log.details}</span>}
                {log.ip_address && <span className="ml-1 text-[11px] text-zinc-600">({log.ip_address})</span>}
              </span>
            </div>
          ))}
        </Card>
      )}
      {data && data.total > limit && (
        <div className="flex items-center justify-between text-xs text-zinc-400">
          <span>{page * limit + 1}–{Math.min(data.total, (page + 1) * limit)} of {data.total}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="subtle" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Newer</Button>
            <Button size="sm" variant="subtle" disabled={(page + 1) * limit >= data.total} onClick={() => setPage((p) => p + 1)}>Older</Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Channels() {
  const { state } = useStore();
  const { toast } = useToast();
  const [create, setCreate] = useState(null);

  const rename = async (c) => {
    const name = window.prompt("New channel name", c.name);
    if (!name || name === c.name) return;
    try {
      await api.patch(`/admin/channels/${c.id}`, { name });
    } catch (err) {
      toast({ type: "destructive", title: "Rename failed", description: err.message });
    }
  };
  const remove = async (c) => {
    if (!window.confirm(`Delete ${c.kind} channel "${c.name}"?${c.kind === "text" ? " Its messages will stay in the database but won't be visible." : ""}`)) return;
    try {
      await api.del(`/admin/channels/${c.id}`);
    } catch (err) {
      toast({ type: "destructive", title: "Delete failed", description: err.message });
    }
  };

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {["text", "voice"].map((kind) => (
        <Card key={kind} className="p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">{kind === "text" ? "Text channels" : "Voice channels"}</h3>
            <Button size="sm" variant="subtle" icon={Plus} onClick={() => setCreate(kind)}>Add</Button>
          </div>
          <div className="mt-3 space-y-1">
            {state.channels.filter((c) => c.kind === kind).map((c) => (
              <div key={c.id} className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-white/[0.03]">
                {kind === "text" ? <Hash className="h-4 w-4 text-zinc-500" /> : <Volume2 className="h-4 w-4 text-zinc-500" />}
                <span className="flex-1 truncate text-sm text-zinc-200">{c.name}</span>
                {c.is_default && <Badge className="border-white/10 text-zinc-500">default</Badge>}
                <IconButton label={`Rename ${c.name}`} size="sm" onClick={() => rename(c)}><Pencil className="h-3.5 w-3.5" /></IconButton>
                {!c.is_default && <IconButton label={`Delete ${c.name}`} size="sm" tone="danger" onClick={() => remove(c)}><Trash2 className="h-3.5 w-3.5" /></IconButton>}
              </div>
            ))}
          </div>
        </Card>
      ))}
      <CreateChannelModal kind={create} onClose={() => setCreate(null)} />
    </div>
  );
}

function SettingsTab() {
  const { toast } = useToast();
  const [values, setValues] = useState(null);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  useEffect(() => { api.get("/admin/settings").then(setValues).catch(() => setValues({})); }, []);
  if (!values) return <div className="flex justify-center py-16"><Spinner /></div>;
  const set = (key, value) => setValues((v) => ({ ...v, [key]: value }));

  const save = async () => {
    setSaving(true);
    try {
      setValues(await api.put("/admin/settings", values));
      toast({ type: "success", title: "Settings saved" });
    } catch (err) {
      toast({ type: "destructive", title: "Couldn't save", description: err.message });
    } finally {
      setSaving(false);
    }
  };
  const sendDigest = async () => {
    setSending(true);
    try {
      const r = await api.post("/admin/digest/trigger");
      toast({ type: "success", title: "Digest sent", description: r.message });
    } catch (err) {
      toast({ type: "destructive", title: "Digest failed", description: err.message });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <h3 className="text-sm font-semibold text-white">Paging & escalation</h3>
        <p className="mt-1 text-xs text-zinc-500">How long a page rings before it escalates, and how far it escalates.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Acknowledge within (seconds)">
            <Input type="number" min={15} max={3600} value={values.page_ack_timeout_seconds} onChange={(e) => set("page_ack_timeout_seconds", Number(e.target.value))} />
          </Field>
          <Field label="Max escalations" hint="0 disables escalation">
            <Input type="number" min={0} max={10} value={values.page_max_escalations} onChange={(e) => set("page_max_escalations", Number(e.target.value))} />
          </Field>
          <Field label="Emergency cooldown per person (s)">
            <Input type="number" min={0} max={3600} value={values.emergency_alert_cooldown} onChange={(e) => set("emergency_alert_cooldown", Number(e.target.value))} />
          </Field>
          <Field label="Broadcast cooldown per person (s)">
            <Input type="number" min={0} max={3600} value={values.broadcast_cooldown} onChange={(e) => set("broadcast_cooldown", Number(e.target.value))} />
          </Field>
          <Field label="Who can broadcast">
            <Select value={values.who_can_broadcast} onChange={(e) => set("who_can_broadcast", e.target.value)}>
              <option value="everyone">Everyone</option>
              <option value="admins">Supervisors only</option>
            </Select>
          </Field>
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/20 px-3 py-2 sm:mt-6">
            <span className="text-sm text-zinc-200">Widen unanswered pages to everyone</span>
            <Switch checked={values.page_escalate_everyone} onChange={(v) => set("page_escalate_everyone", v)} label="Widen unanswered pages to everyone" />
          </div>
        </div>
      </Card>
      <Card className="p-5">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-white"><Mail className="h-4 w-4 text-zinc-400" /> Daily digest email</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/20 px-3 py-2">
            <span className="text-sm text-zinc-200">Send daily digest</span>
            <Switch checked={values.daily_digest_enabled} onChange={(v) => set("daily_digest_enabled", v)} label="Send daily digest" />
          </div>
          <Field label="Send to">
            <Input type="email" value={values.daily_digest_email} onChange={(e) => set("daily_digest_email", e.target.value)} />
          </Field>
          <Field label="Time (24h)">
            <Input type="time" value={values.daily_digest_time} onChange={(e) => set("daily_digest_time", e.target.value)} />
          </Field>
          <Field label="Timezone">
            <Input value={values.digest_timezone} onChange={(e) => set("digest_timezone", e.target.value)} placeholder="Asia/Kolkata" />
          </Field>
        </div>
        <div className="mt-4">
          <Button size="sm" variant="subtle" icon={Mail} loading={sending} onClick={sendDigest}>Send a digest now</Button>
        </div>
      </Card>
      <div className="flex justify-end">
        <Button loading={saving} onClick={save}>Save settings</Button>
      </div>
    </div>
  );
}

export function AdminView() {
  const { tab = "overview" } = useParams();
  const { state } = useStore();
  if (state.me && !isAdmin(state.me)) return <Navigate to="/app" replace />;
  const active = TABS.find((t) => t.id === tab) || TABS[0];
  const content = { overview: Overview, members: Members, live: LiveSessions, audit: AuditLog, channels: Channels, settings: SettingsTab }[active.id];
  const Content = content;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppHeader>
        <ShieldCheck className="h-5 w-5 text-zinc-500" />
        <span className="text-[15px] font-semibold text-white">Supervisor console</span>
        {state.me?.role && <span className={cn("hidden rounded border px-1.5 py-px text-[10px] font-bold uppercase sm:inline", ROLE_STYLES[state.me.role])}>{state.me.role}</span>}
      </AppHeader>
      <div className="flex-1 overflow-y-auto custom-scrollbar">
        <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6">
          <nav className="mb-5 flex gap-1 overflow-x-auto pb-1 custom-scrollbar" aria-label="Admin sections">
            {TABS.map((t) => (
              <NavLink
                key={t.id}
                to={`/app/admin/${t.id}`}
                className={cn("inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition",
                  active.id === t.id ? "bg-white/10 text-white" : "text-zinc-400 hover:bg-white/[0.04] hover:text-white")}
              >
                <t.icon className="h-4 w-4" /> {t.label}
              </NavLink>
            ))}
          </nav>
          <Content />
        </div>
      </div>
    </div>
  );
}
