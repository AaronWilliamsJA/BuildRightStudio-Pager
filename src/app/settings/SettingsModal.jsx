import React, { useCallback, useEffect, useState } from "react";
import {
  Bell, KeyRound, Laptop, LogOut, Mic, MonitorSmartphone, Smartphone, User, Volume2,
} from "lucide-react";
import { useStore } from "../../contexts/AppStore";
import { useSession } from "../../contexts/SessionContext";
import { useToast } from "../../contexts/ToastContext";
import { useVoice } from "../../contexts/VoiceContext";
import { Avatar, Badge, Button, Card, Field, Input, Modal, Select, Spinner, Switch } from "../../components/ui/primitives";
import { cn } from "../../lib/utils";
import { displayName, relativeTime } from "../../lib/format";
import { api } from "../../lib/api";
import { IS_DESKTOP } from "../../lib/config";
import { currentSubscription, disablePush, enablePush, pushSupported } from "../../lib/push";
import { getSoundPrefs, setSoundPrefs, sounds } from "../../lib/sounds";
import { getPasswordStrength } from "../../utils/validators";
import { useUI } from "../UIContext";

const TABS = [
  { id: "account", label: "My account", icon: User },
  { id: "security", label: "Password", icon: KeyRound },
  { id: "devices", label: "Devices", icon: MonitorSmartphone },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "voice", label: "Voice & audio", icon: Mic },
];

function AccountTab() {
  const { state, dispatch } = useStore();
  const { setUser } = useSession();
  const { toast } = useToast();
  const me = state.me ? { ...state.me, ...state.users[state.me.id] } : null;
  const [form, setForm] = useState({ username: "", display_name: "", phone: "", sms_alerts: false });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (me) setForm({ username: me.username, display_name: me.display_name || "", phone: me.phone || "", sms_alerts: Boolean(me.sms_alerts) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.id]);

  if (!me) return null;
  const save = async () => {
    setSaving(true);
    try {
      const updated = await api.patch("/users/me", {
        username: form.username.trim() !== me.username ? form.username.trim() : undefined,
        display_name: form.display_name,
        phone: state.features.sms ? form.phone : undefined,
        sms_alerts: state.features.sms ? form.sms_alerts : undefined,
      });
      dispatch({ type: "user", user: updated });
      setUser(updated);
      toast({ type: "success", title: "Profile saved" });
    } catch (err) {
      toast({ type: "destructive", title: "Couldn't save", description: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card className="overflow-hidden">
        <div className="h-20 bg-gradient-to-r from-cyan-500/40 via-indigo-500/40 to-fuchsia-500/30" />
        <div className="flex items-end gap-4 px-5 pb-4">
          <Avatar user={{ ...me, username: form.username, display_name: form.display_name, online: true }} size={72} className="-mt-9 rounded-full ring-4 ring-[#121216]" />
          <div className="min-w-0 pb-1">
            <div className="truncate text-lg font-bold text-white">{form.display_name || form.username}</div>
            <div className="text-sm text-zinc-400">@{form.username} · {me.role}</div>
          </div>
        </div>
      </Card>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Display name" hint="What people see in chat. Optional.">
          <Input value={form.display_name} maxLength={32} onChange={(e) => setForm({ ...form, display_name: e.target.value })} />
        </Field>
        <Field label="Username" hint="3-32 letters, numbers, . _ -. You can change it every 15 minutes.">
          <Input value={form.username} maxLength={32} onChange={(e) => setForm({ ...form, username: e.target.value })} />
        </Field>
        <Field label="Email">
          <Input value={me.email || ""} disabled />
        </Field>
        {state.features.sms && (
          <Field label="Phone for SMS alerts" hint="International format, e.g. +919876543210">
            <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91…" />
          </Field>
        )}
      </div>
      {state.features.sms && (
        <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/20 px-4 py-3">
          <div>
            <div className="text-sm font-semibold text-white">Text me when a page escalates</div>
            <div className="text-xs text-zinc-500">SMS goes out if you haven't acknowledged within the timeout.</div>
          </div>
          <Switch checked={form.sms_alerts} onChange={(v) => setForm({ ...form, sms_alerts: v })} label="SMS alerts" />
        </div>
      )}
      <div className="flex justify-end">
        <Button loading={saving} onClick={save}>Save changes</Button>
      </div>
    </div>
  );
}

function SecurityTab() {
  const { toast } = useToast();
  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const [saving, setSaving] = useState(false);
  const strength = getPasswordStrength(form.next);
  const save = async () => {
    if (form.next !== form.confirm) {
      toast({ type: "warning", title: "Passwords don't match" });
      return;
    }
    setSaving(true);
    try {
      const r = await api.post("/auth/change-password", { current_password: form.current, new_password: form.next });
      toast({ type: "success", title: "Password changed", description: r.other_sessions_signed_out ? `${r.other_sessions_signed_out} other device(s) signed out.` : undefined });
      setForm({ current: "", next: "", confirm: "" });
    } catch (err) {
      toast({ type: "destructive", title: "Couldn't change password", description: err.message });
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="max-w-md space-y-4">
      <Field label="Current password"><Input type="password" autoComplete="current-password" value={form.current} onChange={(e) => setForm({ ...form, current: e.target.value })} /></Field>
      <Field label="New password" hint="8+ characters with an uppercase letter, a number and a symbol.">
        <Input type="password" autoComplete="new-password" value={form.next} onChange={(e) => setForm({ ...form, next: e.target.value })} />
      </Field>
      {form.next && (
        <div className="space-y-1">
          <div className="h-1.5 overflow-hidden rounded-full bg-white/5"><div className={cn("h-full transition-all", strength.color)} style={{ width: `${strength.percentage}%` }} /></div>
          <p className="text-xs text-zinc-400">{strength.label}</p>
        </div>
      )}
      <Field label="Confirm new password"><Input type="password" autoComplete="new-password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} /></Field>
      <p className="text-xs text-zinc-500">Changing your password signs out every other device.</p>
      <Button loading={saving} onClick={save} disabled={!form.current || !form.next}>Change password</Button>
    </div>
  );
}

function deviceLabel(ua = "") {
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  const app = /Electron\//.test(ua) ? "Desktop app" : browser;
  return { name: `${app}${os ? ` on ${os}` : ""}`, mobile: /Android|iPhone|iPad/.test(ua) };
}

function DevicesTab() {
  const { toast } = useToast();
  const [sessions, setSessions] = useState(null);
  const load = useCallback(() => api.get("/auth/sessions").then((d) => setSessions(d.sessions)).catch(() => setSessions([])), []);
  useEffect(() => { load(); }, [load]);

  const revoke = async (id) => {
    try {
      await api.del(`/auth/sessions/${id}`);
      load();
    } catch (err) {
      toast({ type: "destructive", title: "Couldn't sign out device", description: err.message });
    }
  };
  const revokeOthers = async () => {
    try {
      const r = await api.post("/auth/sessions/revoke-others");
      toast({ type: "success", title: `Signed out ${r.revoked} device(s)` });
      load();
    } catch (err) {
      toast({ type: "destructive", title: "Failed", description: err.message });
    }
  };

  if (!sessions) return <div className="flex justify-center py-10"><Spinner /></div>;
  return (
    <div className="space-y-3">
      <p className="text-sm text-zinc-400">You stay signed in on each device until you sign it out or it goes unused for 30 days. Sessions renew themselves quietly in the background.</p>
      {sessions.map((s) => {
        const d = deviceLabel(s.user_agent);
        const Icon = d.mobile ? Smartphone : Laptop;
        return (
          <Card key={s.id} className="flex items-center gap-3 p-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.05]"><Icon className="h-5 w-5 text-zinc-300" /></div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-semibold text-white">{d.name}</span>
                {s.current && <Badge className="border-cyan-400/30 bg-cyan-400/10 text-cyan-200">This device</Badge>}
                {s.online && !s.current && <Badge className="border-emerald-500/30 bg-emerald-500/10 text-emerald-200">Online</Badge>}
              </div>
              <div className="truncate text-xs text-zinc-500">{s.ip_address || "unknown IP"} · active {relativeTime(s.last_used_at)} · signed in {relativeTime(s.created_at)}</div>
            </div>
            {!s.current && <Button size="sm" variant="subtle" onClick={() => revoke(s.id)}>Sign out</Button>}
          </Card>
        );
      })}
      {sessions.length > 1 && <Button variant="danger" icon={LogOut} onClick={revokeOthers}>Sign out all other devices</Button>}
    </div>
  );
}

function NotificationsTab() {
  const { state } = useStore();
  const { toast } = useToast();
  const [subscribed, setSubscribed] = useState(null);
  const [busy, setBusy] = useState(false);
  const [soundPrefs, setSoundPrefsState] = useState(getSoundPrefs);
  const [autoLaunch, setAutoLaunch] = useState(null);
  const supported = pushSupported();
  const publicKey = state.features.push_public_key;

  useEffect(() => {
    currentSubscription().then((s) => setSubscribed(Boolean(s))).catch(() => setSubscribed(false));
    window.brsDesktop?.getAutoLaunch?.().then(setAutoLaunch).catch(() => {});
  }, []);

  const toggle = async (on) => {
    setBusy(true);
    try {
      if (on) {
        await enablePush(publicKey);
        setSubscribed(true);
        toast({ type: "success", title: "Notifications on", description: "This device will ring for pages even when the app is closed." });
      } else {
        await disablePush();
        setSubscribed(false);
      }
    } catch (err) {
      toast({ type: "destructive", title: "Couldn't change notifications", description: err.message });
    } finally {
      setBusy(false);
    }
  };

  const updateSound = (patch) => {
    setSoundPrefs(patch);
    setSoundPrefsState(getSoundPrefs());
  };

  return (
    <div className="space-y-4">
      {IS_DESKTOP ? (
        <Card className="p-4">
          <div className="text-sm font-semibold text-white">Desktop app</div>
          <p className="mt-1 text-xs text-zinc-400">The desktop app keeps running in the tray when you close the window, so pages still ring.</p>
          {autoLaunch !== null && (
            <div className="mt-3 flex items-center justify-between">
              <span className="text-sm text-zinc-200">Start with my computer</span>
              <Switch checked={autoLaunch} onChange={(v) => window.brsDesktop.setAutoLaunch(v).then(setAutoLaunch)} label="Start with my computer" />
            </div>
          )}
        </Card>
      ) : (
        <Card className="p-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-white">Push notifications on this device</div>
              <div className="mt-1 text-xs text-zinc-400">
                {!publicKey ? "The server doesn't have push keys configured yet."
                  : !supported ? "Not supported here. On iPhone, tap Share → Add to Home Screen, then open the app from there."
                    : "Pages ring even when this tab or app is closed. Tap Acknowledge right from the notification."}
              </div>
            </div>
            {subscribed === null ? <Spinner /> : (
              <Switch checked={subscribed} disabled={!supported || !publicKey || busy} onChange={toggle} label="Push notifications" />
            )}
          </div>
          {subscribed && (
            <Button size="sm" variant="subtle" className="mt-3" onClick={() => api.post("/push/test").then((r) => toast({ type: "info", title: r.delivered ? "Test sent" : "No device received it" }))}>
              Send a test notification
            </Button>
          )}
        </Card>
      )}
      <Card className="p-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-white">Sounds</span>
          <Switch checked={soundPrefs.enabled} onChange={(v) => updateSound({ enabled: v })} label="Sounds" />
        </div>
        <div className="mt-3 flex items-center gap-3">
          <Volume2 className="h-4 w-4 text-zinc-400" />
          <input type="range" min="0" max="1" step="0.05" value={soundPrefs.volume} aria-label="Sound volume"
            onChange={(e) => updateSound({ volume: Number(e.target.value) })} className="flex-1 accent-cyan-400" />
          <Button size="sm" variant="ghost" onClick={() => sounds.dm()}>Test</Button>
        </div>
        <p className="mt-2 text-xs text-zinc-500">Emergency pages always ring, even on Do Not Disturb.</p>
      </Card>
    </div>
  );
}

function VoiceTab() {
  const voice = useVoice();
  const [listening, setListening] = useState(false);
  const { refreshDevices } = voice;
  useEffect(() => {
    refreshDevices();
  }, [refreshDevices]);
  useEffect(() => {
    if (!listening) return undefined;
    const onKey = (e) => {
      e.preventDefault();
      voice.savePrefs({ pttKey: e.code });
      setListening(false);
    };
    window.addEventListener("keydown", onKey, { once: true });
    return () => window.removeEventListener("keydown", onKey);
  }, [listening, voice]);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Input device">
          <Select value={voice.prefs.inputId} onChange={(e) => voice.setDevice("audioinput", e.target.value)}>
            <option value="default">Default</option>
            {voice.devices.audioinput.filter((d) => d.deviceId && d.deviceId !== "default").map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label || "Microphone"}</option>)}
          </Select>
        </Field>
        <Field label="Output device">
          <Select value={voice.prefs.outputId} onChange={(e) => voice.setDevice("audiooutput", e.target.value)}>
            <option value="default">Default</option>
            {voice.devices.audiooutput.filter((d) => d.deviceId && d.deviceId !== "default").map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label || "Speaker"}</option>)}
          </Select>
        </Field>
      </div>
      <Card className="divide-y divide-white/5">
        <div className="flex items-center justify-between p-4">
          <div>
            <div className="text-sm font-semibold text-white">Noise suppression</div>
            <div className="text-xs text-zinc-500">Filters background noise. Applies next time you join.</div>
          </div>
          <Switch checked={voice.prefs.noiseSuppression} onChange={(v) => voice.savePrefs({ noiseSuppression: v })} label="Noise suppression" />
        </div>
        <div className="flex items-center justify-between p-4">
          <div>
            <div className="text-sm font-semibold text-white">Push to talk</div>
            <div className="text-xs text-zinc-500">Only transmit while holding a key. Off means voice activity.</div>
          </div>
          <Switch checked={voice.prefs.pushToTalk} onChange={(v) => voice.savePrefs({ pushToTalk: v })} label="Push to talk" />
        </div>
        {voice.prefs.pushToTalk && (
          <div className="flex items-center justify-between p-4">
            <span className="text-sm text-zinc-200">Shortcut</span>
            <Button size="sm" variant="subtle" onClick={() => setListening(true)}>
              {listening ? "Press any key…" : voice.prefs.pttKey.replace(/^Key|^Digit/, "")}
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}

export function SettingsModal() {
  const { settings, openSettings, closeSettings } = useUI();
  const { state } = useStore();
  const { logout } = useSession();
  const tab = settings || "account";
  const Content = { account: AccountTab, security: SecurityTab, devices: DevicesTab, notifications: NotificationsTab, voice: VoiceTab }[tab] || AccountTab;

  return (
    <Modal open={Boolean(settings)} onClose={closeSettings} size="xl" className="sm:h-[min(720px,90dvh)]">
      <div className="flex flex-col gap-4 sm:flex-row sm:gap-6">
        <nav className="flex shrink-0 gap-1 overflow-x-auto sm:w-48 sm:flex-col custom-scrollbar" aria-label="Settings sections">
          <div className="hidden px-2 pb-2 sm:block">
            <div className="text-xs font-bold uppercase tracking-wider text-zinc-500">User settings</div>
            <div className="mt-1 truncate text-sm text-zinc-300">{displayName(state.me)}</div>
          </div>
          {TABS.map((t) => (
            <button key={t.id} type="button" onClick={() => openSettings(t.id)}
              className={cn("inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition",
                tab === t.id ? "bg-white/10 text-white" : "text-zinc-400 hover:bg-white/[0.04] hover:text-white")}>
              <t.icon className="h-4 w-4" /> {t.label}
            </button>
          ))}
          <button type="button" onClick={() => logout()} className="inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-rose-300 hover:bg-rose-500/10 sm:mt-4">
            <LogOut className="h-4 w-4" /> Log out
          </button>
        </nav>
        <div className="min-w-0 flex-1">
          <h2 className="mb-4 text-xl font-bold text-white">{TABS.find((t) => t.id === tab)?.label}</h2>
          <Content />
        </div>
      </div>
    </Modal>
  );
}
