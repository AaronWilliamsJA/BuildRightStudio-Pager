import React, { useMemo, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  Hash, Headphones, Mic, MicOff, Plus, Settings, Siren, Volume2, PhoneOff, Signal, Wifi, WifiOff,
  LogOut, Circle, MoonStar, MinusCircle,
} from "lucide-react";
import { HeadphoneOff } from "../components/icons";
import { useStore } from "../contexts/AppStore";
import { useVoice } from "../contexts/VoiceContext";
import { useSession } from "../contexts/SessionContext";
import { useUI } from "./UIContext";
import { Avatar, Button, CountBadge, IconButton, MenuItem, Popover, SectionLabel } from "../components/ui/primitives";
import { LogoMark } from "../components/Logo";
import { cn } from "../lib/utils";
import { displayName, isAdmin, STATUS_META } from "../lib/format";
import { CreateChannelModal } from "./admin/CreateChannelModal";

const STATUS_ICONS = { available: Circle, busy: MinusCircle, dnd: MoonStar };

function ConnectionPill({ status }) {
  const map = {
    ready: { label: "Live", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-500/20", Icon: Wifi },
    connecting: { label: "Connecting", cls: "text-amber-300 bg-amber-500/10 border-amber-500/20", Icon: Signal },
    authenticating: { label: "Signing in", cls: "text-amber-300 bg-amber-500/10 border-amber-500/20", Icon: Signal },
    reconnecting: { label: "Reconnecting", cls: "text-amber-300 bg-amber-500/10 border-amber-500/20", Icon: Signal },
    offline: { label: "Offline", cls: "text-rose-300 bg-rose-500/10 border-rose-500/20", Icon: WifiOff },
    idle: { label: "Offline", cls: "text-zinc-400 bg-white/5 border-white/10", Icon: WifiOff },
  };
  const m = map[status] || map.idle;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold", m.cls)}>
      <m.Icon className={cn("h-3 w-3", status !== "ready" && status !== "idle" && "animate-pulse")} />
      {m.label}
    </span>
  );
}

function ChannelLink({ to, icon: Icon, children, badge, onNavigate }) {
  return (
    <NavLink
      to={to}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          "group flex items-center gap-2 rounded-lg px-2 py-1.5 text-[15px] transition-colors",
          isActive ? "bg-white/[0.08] text-white" : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
        )
      }
    >
      <Icon className="h-[18px] w-[18px] shrink-0 opacity-70" />
      <span className="flex-1 truncate">{children}</span>
      {badge}
    </NavLink>
  );
}

function VoiceChannel({ channel, members, onNavigate }) {
  const { state } = useStore();
  const voice = useVoice();
  const navigate = useNavigate();
  const connectedHere = voice.channelId === channel.id;
  return (
    <div>
      <button
        type="button"
        onClick={() => {
          navigate(`/app/channels/${channel.id}`);
          onNavigate?.();
          if (!connectedHere) voice.join(channel);
        }}
        className={cn(
          "group flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[15px] transition-colors",
          connectedHere ? "text-emerald-300 bg-emerald-500/[0.07]" : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
        )}
      >
        <Volume2 className="h-[18px] w-[18px] shrink-0 opacity-70" />
        <span className="flex-1 truncate">{channel.name}</span>
        {members.length > 0 && <span className="text-[11px] text-zinc-500">{members.length}</span>}
      </button>
      {members.length > 0 && (
        <div className="mb-1 ml-6 space-y-0.5">
          {members.map((vs) => {
            const user = state.users[vs.user_id];
            const talking = connectedHere && voice.speaking[vs.user_id];
            return (
              <div key={vs.user_id} className="flex items-center gap-2 rounded-md px-2 py-1 text-[13px] text-zinc-300">
                <Avatar user={user} size={22} speaking={talking} showStatus={false} />
                <span className={cn("flex-1 truncate", talking && "text-white")}>{displayName(user)}</span>
                {vs.deafened ? (
                  <HeadphoneOff className="h-3.5 w-3.5 text-rose-400" aria-label="Deafened" />
                ) : vs.muted ? (
                  <MicOff className="h-3.5 w-3.5 text-rose-400" aria-label="Muted" />
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function VoiceConnectedPanel() {
  const voice = useVoice();
  const { state } = useStore();
  const navigate = useNavigate();
  if (!voice.channelId) return null;
  const channel = state.channels.find((c) => c.id === voice.channelId);
  const connecting = voice.connection !== "connected";
  return (
    <div className="border-t border-white/5 px-3 py-2.5">
      <div className="flex items-center gap-2">
        <button type="button" className="min-w-0 flex-1 text-left" onClick={() => navigate(`/app/channels/${voice.channelId}`)}>
          <div className={cn("flex items-center gap-1.5 text-[13px] font-semibold", connecting ? "text-amber-300" : "text-emerald-400")}>
            <Signal className={cn("h-4 w-4", connecting && "animate-pulse")} />
            {connecting ? (voice.connection === "reconnecting" ? "Reconnecting…" : "Connecting…") : "Voice connected"}
          </div>
          <div className="truncate text-xs text-zinc-400">{channel?.name || "Voice"}</div>
        </button>
        <IconButton label="Disconnect from voice" tone="danger" onClick={() => voice.leave()}>
          <PhoneOff className="h-[18px] w-[18px]" />
        </IconButton>
      </div>
      {voice.needsAudioUnlock && (
        <button type="button" onClick={voice.unlockAudio} className="mt-2 w-full rounded-lg bg-amber-500/15 px-2 py-1.5 text-xs font-semibold text-amber-200">
          Tap to enable voice audio
        </button>
      )}
    </div>
  );
}

function UserPanel() {
  const { state, setStatus } = useStore();
  const { logout } = useSession();
  const voice = useVoice();
  const { openSettings } = useUI();
  const [menu, setMenu] = useState(false);
  const me = state.me ? state.users[state.me.id] || state.me : null;
  if (!me) return null;
  return (
    <div className="relative flex items-center gap-1 border-t border-white/5 bg-black/25 px-2 py-2">
      <button
        type="button"
        onClick={() => setMenu((v) => !v)}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1.5 py-1 text-left hover:bg-white/[0.06]"
        aria-label="Change status"
      >
        <Avatar user={{ ...me, online: true }} size={34} />
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-white">{displayName(me)}</span>
          <span className="block truncate text-[11px] text-zinc-400">{STATUS_META[me.status || "available"]?.label}</span>
        </span>
      </button>
      <Popover open={menu} onClose={() => setMenu(false)} className="bottom-[60px] left-2">
        {["available", "busy", "dnd"].map((s) => {
          const Icon = STATUS_ICONS[s];
          return (
            <MenuItem key={s} icon={Icon} onClick={() => { setStatus(s); setMenu(false); }}
              right={<span className={cn("h-2.5 w-2.5 rounded-full", STATUS_META[s].dot)} />}>
              {STATUS_META[s].label}
            </MenuItem>
          );
        })}
        <div className="my-1 h-px bg-white/5" />
        <MenuItem icon={Settings} onClick={() => { openSettings("account"); setMenu(false); }}>Settings</MenuItem>
        <MenuItem icon={LogOut} tone="danger" onClick={() => logout()}>Log out</MenuItem>
      </Popover>
      <IconButton label={voice.muted ? "Unmute" : "Mute"} tone={voice.muted ? "danger" : "default"} active={voice.muted} onClick={voice.toggleMute} disabled={!voice.channelId}>
        {voice.muted ? <MicOff className="h-[18px] w-[18px]" /> : <Mic className="h-[18px] w-[18px]" />}
      </IconButton>
      <IconButton label={voice.deafened ? "Undeafen" : "Deafen"} tone={voice.deafened ? "danger" : "default"} active={voice.deafened} onClick={voice.toggleDeafen} disabled={!voice.channelId}>
        {voice.deafened ? <HeadphoneOff className="h-[18px] w-[18px]" /> : <Headphones className="h-[18px] w-[18px]" />}
      </IconButton>
      <IconButton label="User settings" onClick={() => openSettings("account")}>
        <Settings className="h-[18px] w-[18px]" />
      </IconButton>
    </div>
  );
}

export function Sidebar({ onNavigate }) {
  const { state } = useStore();
  const { openPageComposer, openNewDm } = useUI();
  const [createKind, setCreateKind] = useState(null);
  const admin = isAdmin(state.me);

  const textChannels = state.channels.filter((c) => c.kind === "text");
  const voiceChannels = state.channels.filter((c) => c.kind === "voice");
  const voiceByChannel = useMemo(() => {
    const map = {};
    Object.values(state.voice).forEach((vs) => {
      (map[vs.channel_id] = map[vs.channel_id] || []).push(vs);
    });
    Object.values(map).forEach((list) => list.sort((a, b) => (a.joined_at || "").localeCompare(b.joined_at || "")));
    return map;
  }, [state.voice]);

  const conversations = useMemo(
    () => Object.values(state.conversations).sort((a, b) => (b.last_message?.id || 0) - (a.last_message?.id || 0)),
    [state.conversations]
  );

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#101014]">
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-white/5 px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <LogoMark size={26} className="lg:hidden" />
          <span className="truncate text-[15px] font-bold text-white">Build Right Studios</span>
        </div>
        <ConnectionPill status={state.status} />
      </div>

      <div className="px-3 pt-3">
        <Button variant="danger" className="w-full" icon={Siren} onClick={() => { openPageComposer({}); onNavigate?.(); }}>
          Send a page
        </Button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 pb-3 custom-scrollbar" aria-label="Channels">
        <SectionLabel action={admin && (
          <IconButton label="Create text channel" size="sm" onClick={() => setCreateKind("text")}><Plus className="h-4 w-4" /></IconButton>
        )}>Text channels</SectionLabel>
        {textChannels.map((c) => (
          <ChannelLink key={c.id} to={`/app/channels/${c.id}`} icon={Hash} onNavigate={onNavigate}>{c.name}</ChannelLink>
        ))}

        <SectionLabel action={admin && (
          <IconButton label="Create voice channel" size="sm" onClick={() => setCreateKind("voice")}><Plus className="h-4 w-4" /></IconButton>
        )}>Voice channels</SectionLabel>
        {voiceChannels.map((c) => (
          <VoiceChannel key={c.id} channel={c} members={voiceByChannel[c.id] || []} onNavigate={onNavigate} />
        ))}
        {!state.features.voice && state.ready && (
          <p className="px-2 pt-1 text-[11px] leading-snug text-zinc-500">Voice needs LiveKit keys on the server.</p>
        )}

        <SectionLabel action={
          <IconButton label="New direct message" size="sm" onClick={openNewDm}><Plus className="h-4 w-4" /></IconButton>
        }>Direct messages</SectionLabel>
        {conversations.length === 0 && <p className="px-2 py-1 text-xs text-zinc-500">No conversations yet.</p>}
        {conversations.map((c) => {
          const user = state.users[c.peer_id];
          if (!user) return null;
          return (
            <NavLink
              key={c.peer_id}
              to={`/app/dm/${c.peer_id}`}
              onClick={onNavigate}
              className={({ isActive }) => cn(
                "flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors",
                isActive ? "bg-white/[0.08]" : "hover:bg-white/[0.04]"
              )}
            >
              <Avatar user={user} size={30} />
              <span className="min-w-0 flex-1">
                <span className={cn("block truncate text-sm", c.unread ? "font-semibold text-white" : "text-zinc-300")}>{displayName(user)}</span>
                <span className="block truncate text-[11px] text-zinc-500">{c.last_message?.content}</span>
              </span>
              <CountBadge count={c.unread} />
            </NavLink>
          );
        })}
      </nav>

      <VoiceConnectedPanel />
      <UserPanel />
      <CreateChannelModal kind={createKind} onClose={() => setCreateKind(null)} />
    </div>
  );
}

