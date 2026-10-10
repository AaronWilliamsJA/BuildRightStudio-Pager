import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Navigate, NavLink, Route, Routes, useLocation, useMatch, useNavigate, useParams } from "react-router-dom";
import { BellRing, ClipboardList, MessageSquare, Settings, ShieldCheck, WifiOff, X } from "lucide-react";
import { isPageForMe, useStore } from "../contexts/AppStore";
import { Button, CountBadge, IconButton, Spinner } from "../components/ui/primitives";
import { LogoMark } from "../components/Logo";
import { cn } from "../lib/utils";
import { isAdmin } from "../lib/format";
import { currentSubscription, enablePush, pushSupported } from "../lib/push";
import { useToast } from "../contexts/ToastContext";
import { AlertsView } from "./alerts/AlertsView";
import { IncomingPage } from "./alerts/IncomingPage";
import { PageComposer } from "./alerts/PageComposer";
import { AdminView } from "./admin/AdminView";
import { ChatView } from "./chat/ChatView";
import { IncidentComposer } from "./incidents/IncidentComposer";
import { IncidentsView } from "./incidents/IncidentsView";
import { MembersPanel } from "./MembersPanel";
import { NewDmModal, ProfileModal } from "./ProfileModal";
import { SettingsModal } from "./settings/SettingsModal";
import { Sidebar } from "./Sidebar";
import { UIProvider, useUI } from "./UIContext";
import { VoiceRoom } from "./voice/VoiceRoom";

const LAST_CHAT_KEY = "brs_last_chat";
const MEMBERS_KEY = "brs_members_open";

function useRailItems() {
  const { state, ringing } = useStore();
  const openPages = Object.values(state.pages).filter((p) => p.status === "active" && isPageForMe(p, state.me?.id)).length;
  const openIncidents = Object.values(state.incidents).filter((i) => i.status !== "resolved").length;
  const unreadDms = Object.values(state.conversations).reduce((n, c) => n + (c.unread || 0), 0);
  let lastChat = "/app";
  try {
    lastChat = localStorage.getItem(LAST_CHAT_KEY) || "/app";
  } catch {
    /* ignore */
  }
  const items = [
    { to: lastChat, match: ["/app/channels", "/app/dm"], label: "Chat", icon: MessageSquare, badge: unreadDms },
    { to: "/app/alerts", match: ["/app/alerts"], label: "Alerts", icon: BellRing, badge: Math.max(openPages, ringing.length), urgent: ringing.length > 0 },
    { to: "/app/incidents", match: ["/app/incidents"], label: "Incidents", icon: ClipboardList, badge: openIncidents, neutral: true },
  ];
  if (isAdmin(state.me)) items.push({ to: "/app/admin", match: ["/app/admin"], label: "Admin", icon: ShieldCheck });
  return items;
}

function Rail() {
  const items = useRailItems();
  const location = useLocation();
  const { openSettings } = useUI();
  return (
    <nav className="hidden w-[72px] shrink-0 flex-col items-center gap-2 border-r border-white/5 bg-[#08080a] py-3 lg:flex" aria-label="Sections">
      <NavLink to="/app" aria-label="Home" className="mb-2"><LogoMark size={44} /></NavLink>
      <div className="h-px w-8 bg-white/10" />
      {items.map((item) => {
        const active = item.match.some((m) => location.pathname.startsWith(m));
        return (
          <NavLink key={item.label} to={item.to} aria-label={item.label} title={item.label} className="group relative">
            <span className={cn("absolute -left-3 top-1/2 w-1 -translate-y-1/2 rounded-r-full bg-white transition-all", active ? "h-8" : "h-0 group-hover:h-4")} />
            <span className={cn(
              "flex h-12 w-12 items-center justify-center transition-all",
              active ? "rounded-2xl bg-gradient-to-br from-cyan-500 to-indigo-500 text-white" : "rounded-3xl bg-white/[0.05] text-zinc-300 group-hover:rounded-2xl group-hover:bg-white/10",
              item.urgent && "animate-pulse bg-rose-500/80 text-white"
            )}>
              <item.icon className="h-[22px] w-[22px]" />
            </span>
            <CountBadge count={item.badge} className={cn("absolute -bottom-0.5 -right-0.5 ring-[3px] ring-[#08080a]", item.neutral && "bg-zinc-600")} />
          </NavLink>
        );
      })}
      <div className="flex-1" />
      <IconButton label="Settings" size="lg" className="rounded-3xl bg-white/[0.05] hover:rounded-2xl" onClick={() => openSettings("account")}>
        <Settings className="h-5 w-5" />
      </IconButton>
    </nav>
  );
}

function MobileSections({ onNavigate }) {
  const items = useRailItems();
  const location = useLocation();
  return (
    <div className="flex gap-1 border-b border-white/5 bg-[#08080a] p-2">
      {items.map((item) => {
        const active = item.match.some((m) => location.pathname.startsWith(m));
        return (
          <NavLink key={item.label} to={item.to} onClick={onNavigate}
            className={cn("relative flex flex-1 flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] font-semibold",
              active ? "bg-white/10 text-white" : "text-zinc-400")}>
            <item.icon className="h-5 w-5" />
            {item.label}
            <CountBadge count={item.badge} className={cn("absolute right-2 top-1", item.neutral && "bg-zinc-600")} />
          </NavLink>
        );
      })}
    </div>
  );
}

function Drawer({ side, open, onClose, children, label }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[120] lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-label={label}
            initial={{ x: side === "left" ? "-100%" : "100%" }}
            animate={{ x: 0 }}
            exit={{ x: side === "left" ? "-100%" : "100%" }}
            transition={{ type: "spring", stiffness: 420, damping: 40 }}
            className={cn("absolute inset-y-0 flex w-[86%] max-w-[340px] flex-col overflow-hidden bg-[#101014] shadow-2xl", side === "left" ? "left-0" : "right-0")}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function ConnectionBanner() {
  const { state } = useStore();
  const [slow, setSlow] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const reconnecting = state.ready && state.status !== "ready";
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);
  useEffect(() => {
    if (!reconnecting) {
      setSlow(false);
      return undefined;
    }
    const t = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(t);
  }, [reconnecting]);
  if (!reconnecting && online) return null;
  return (
    <div className={cn("flex items-center justify-center gap-2 px-3 py-1.5 text-center text-xs font-semibold", online ? "bg-amber-500/15 text-amber-200" : "bg-rose-500/15 text-rose-200")} role="status">
      {online ? <Spinner className="h-3.5 w-3.5 text-amber-200" /> : <WifiOff className="h-3.5 w-3.5" />}
      {!online ? "You're offline. Pages will arrive when you reconnect."
        : slow ? "Still reconnecting… the server may be waking up (free hosting can take ~30s)."
          : "Reconnecting… messages will sync automatically."}
    </div>
  );
}

function NotificationPrompt() {
  const { state } = useStore();
  const { toast } = useToast();
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const key = state.features.push_public_key;

  useEffect(() => {
    if (!key || !pushSupported()) return;
    let dismissed = false;
    try {
      dismissed = Number(localStorage.getItem("brs_push_prompt_dismissed") || 0) > Date.now();
    } catch {
      /* ignore */
    }
    if (dismissed || Notification.permission === "denied") return;
    currentSubscription().then((sub) => setShow(!sub)).catch(() => {});
  }, [key]);

  if (!show) return null;
  const later = () => {
    try {
      localStorage.setItem("brs_push_prompt_dismissed", String(Date.now() + 3 * 86400000));
    } catch {
      /* ignore */
    }
    setShow(false);
  };
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-cyan-400/20 bg-gradient-to-r from-cyan-500/10 to-indigo-500/10 px-4 py-2.5">
      <BellRing className="h-5 w-5 shrink-0 text-cyan-300" />
      <p className="min-w-0 flex-1 text-sm text-zinc-200">Turn on notifications so pages reach you even when the app is closed.</p>
      <div className="flex gap-2">
        <Button size="sm" loading={busy} onClick={async () => {
          setBusy(true);
          try {
            await enablePush(key);
            setShow(false);
            toast({ type: "success", title: "Notifications on" });
          } catch (err) {
            toast({ type: "destructive", title: "Couldn't enable notifications", description: err.message });
          } finally {
            setBusy(false);
          }
        }}>Enable</Button>
        <IconButton label="Not now" size="sm" onClick={later}><X className="h-4 w-4" /></IconButton>
      </div>
    </div>
  );
}

function ChannelRoute({ membersOpen, onToggleMembers }) {
  const { channelId } = useParams();
  const { state } = useStore();
  const channel = state.channels.find((c) => c.id === channelId);
  if (!channel) return state.ready ? <Navigate to="/app" replace /> : null;
  if (channel.kind === "voice") return <VoiceRoom key={channel.id} channel={channel} />;
  return <ChatView key={channel.id} target={{ type: "channel", id: channel.id }} membersOpen={membersOpen} onToggleMembers={onToggleMembers} />;
}

function DmRoute() {
  const { userId } = useParams();
  const { state } = useStore();
  if (!state.users[userId]) return state.ready ? <Navigate to="/app" replace /> : null;
  if (userId === state.me?.id) return <Navigate to="/app" replace />;
  return <ChatView key={userId} target={{ type: "dm", id: userId }} />;
}

function HomeRedirect() {
  const { state } = useStore();
  const first = state.channels.find((c) => c.kind === "text" && c.is_default) || state.channels.find((c) => c.kind === "text");
  return first ? <Navigate to={`/app/channels/${first.id}`} replace /> : null;
}

function LoadingScreen() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 5000);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="flex h-[100dvh] flex-col items-center justify-center gap-5 bg-[#0b0b0e] px-6 text-center">
      <motion.div animate={{ scale: [1, 1.06, 1] }} transition={{ repeat: Infinity, duration: 1.6 }}>
        <LogoMark size={64} />
      </motion.div>
      <div>
        <p className="text-lg font-semibold text-white">Connecting to your pager…</p>
        <p className="mt-1 max-w-sm text-sm text-zinc-400">
          {slow ? "The server is waking up. On free hosting this can take up to a minute the first time." : "Syncing channels, people and alerts."}
        </p>
      </div>
      <Spinner />
    </div>
  );
}

function Shell() {
  const { state } = useStore();
  const ui = useUI();
  const location = useLocation();
  const navigate = useNavigate();
  const channelMatch = useMatch("/app/channels/:channelId");
  const [membersOpen, setMembersOpen] = useState(() => {
    try {
      return localStorage.getItem(MEMBERS_KEY) !== "0";
    } catch {
      return true;
    }
  });

  useEffect(() => {
    ui.closeDrawer();
    if (location.pathname.startsWith("/app/channels") || location.pathname.startsWith("/app/dm")) {
      try {
        localStorage.setItem(LAST_CHAT_KEY, location.pathname);
      } catch {
        /* ignore */
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  // Service worker notification clicks ask the app to navigate.
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return undefined;
    const onMessage = (event) => {
      if (event.data?.type === "navigate" && event.data.hash) navigate(event.data.hash.replace(/^#/, ""));
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [navigate]);

  const toggleMembers = () => {
    setMembersOpen((v) => {
      try {
        localStorage.setItem(MEMBERS_KEY, v ? "0" : "1");
      } catch {
        /* ignore */
      }
      return !v;
    });
  };

  const currentChannel = channelMatch ? state.channels.find((c) => c.id === channelMatch.params.channelId) : null;
  const showMembers = currentChannel?.kind === "text";

  const routes = (
    <Routes>
      <Route index element={<HomeRedirect />} />
      <Route path="channels/:channelId" element={<ChannelRoute membersOpen={membersOpen} onToggleMembers={toggleMembers} />} />
      <Route path="dm/:userId" element={<DmRoute />} />
      <Route path="alerts" element={<AlertsView />} />
      <Route path="incidents" element={<IncidentsView />} />
      <Route path="incidents/:incidentId" element={<IncidentsView />} />
      <Route path="admin" element={<AdminView />} />
      <Route path="admin/:tab" element={<AdminView />} />
      <Route path="*" element={<Navigate to="/app" replace />} />
    </Routes>
  );

  if (!state.ready) return <LoadingScreen />;

  return (
    <div className="flex h-[100dvh] overflow-hidden bg-[#0b0b0e] text-white">
      <Rail />
      <div className="hidden w-[272px] shrink-0 border-r border-white/5 lg:flex lg:flex-col">
        <Sidebar />
      </div>
      <main className="flex min-w-0 flex-1 flex-col">
        <ConnectionBanner />
        <NotificationPrompt />
        {routes}
      </main>
      {showMembers && membersOpen && (
        <div className="hidden w-[248px] shrink-0 border-l border-white/5 xl:flex xl:flex-col">
          <MembersPanel />
        </div>
      )}

      <Drawer side="left" open={ui.drawer === "nav"} onClose={ui.closeDrawer} label="Navigation">
        <MobileSections onNavigate={ui.closeDrawer} />
        <div className="min-h-0 flex-1"><Sidebar onNavigate={ui.closeDrawer} /></div>
      </Drawer>
      <Drawer side="right" open={ui.drawer === "members"} onClose={ui.closeDrawer} label="Members">
        <MembersPanel />
      </Drawer>

      <IncomingPage />
      <PageComposer />
      <IncidentComposer />
      <SettingsModal />
      <ProfileModal />
      <NewDmModal />
    </div>
  );
}

export function AppShell() {
  return (
    <UIProvider>
      <Shell />
    </UIProvider>
  );
}
