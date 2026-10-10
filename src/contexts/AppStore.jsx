import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef } from "react";
import { api } from "../lib/api";
import { displayName } from "../lib/format";
import { Gateway } from "../lib/gateway";
import { showLocalNotification } from "../lib/push";
import { sounds, startRinging, stopRinging } from "../lib/sounds";
import { useSession } from "./SessionContext";
import { useToast } from "./ToastContext";

const StoreContext = createContext(null);
const MAX_MESSAGES = 400;

export const channelKey = (id) => `c:${id}`;
export const dmKey = (peerId) => `d:${peerId}`;

const initialState = {
  status: "idle",
  ready: false,
  me: null,
  users: {},
  channels: [],
  messages: {},
  conversations: {},
  typing: {},
  voice: {},
  pages: {},
  incidents: {},
  incidentEvents: {},
  settings: {},
  features: {},
  adminEvents: [],
  sessionTick: 0,
  dismissedPages: {},
};

function upsertMessages(bucket, incoming, { prepend = false, replaceNonce } = {}) {
  const items = bucket?.items ? [...bucket.items] : [];
  const byId = new Map(items.map((m, i) => [m.id ?? m.nonce, i]));
  incoming.forEach((msg) => {
    if (replaceNonce && msg.nonce && byId.has(msg.nonce)) {
      items[byId.get(msg.nonce)] = msg;
      byId.set(msg.id, byId.get(msg.nonce));
      return;
    }
    if (msg.id != null && byId.has(msg.id)) {
      items[byId.get(msg.id)] = { ...items[byId.get(msg.id)], ...msg };
      return;
    }
    if (prepend) items.unshift(msg);
    else items.push(msg);
  });
  items.sort((a, b) => (a.id ?? Infinity) - (b.id ?? Infinity));
  const trimmed = items.length > MAX_MESSAGES ? items.slice(items.length - MAX_MESSAGES) : items;
  return { loaded: true, hasMore: true, ...bucket, items: trimmed };
}

function messageKeyFor(msg, meId) {
  if (msg.kind === "dm") return dmKey(msg.sender_id === meId ? msg.recipient_id : msg.sender_id);
  return channelKey(msg.channel_id);
}

function reducer(state, action) {
  switch (action.type) {
    case "status":
      return { ...state, status: action.status };
    case "reset":
      return initialState;
    case "ready": {
      const d = action.data;
      const users = {};
      d.users.forEach((u) => {
        users[u.id] = u;
      });
      users[d.user.id] = { ...users[d.user.id], ...d.user, online: true };
      const conversations = {};
      d.dm_conversations.forEach((c) => {
        conversations[c.peer_id] = c;
      });
      const voice = {};
      d.voice_states.forEach((v) => {
        voice[v.user_id] = v;
      });
      const pages = {};
      d.pages.forEach((p) => {
        pages[p.id] = p;
      });
      const incidents = {};
      d.incidents.forEach((i) => {
        incidents[i.id] = i;
      });
      return {
        ...state,
        ready: true,
        status: "ready",
        me: d.user,
        users,
        channels: d.channels,
        conversations,
        voice,
        pages: { ...state.pages, ...pages },
        incidents: { ...state.incidents, ...incidents },
        settings: d.settings,
        features: d.features,
      };
    }
    case "history": {
      const bucket = state.messages[action.key];
      const next = upsertMessages(bucket, action.items, { prepend: action.prepend });
      next.loading = false;
      if (action.prepend || action.initial) next.hasMore = action.items.length >= action.limit;
      return { ...state, messages: { ...state.messages, [action.key]: next } };
    }
    case "historyLoading":
      return {
        ...state,
        messages: { ...state.messages, [action.key]: { items: [], hasMore: true, ...state.messages[action.key], loading: action.loading } },
      };
    case "message": {
      const key = messageKeyFor(action.msg, state.me?.id);
      const bucket = state.messages[key];
      const messages = bucket ? { ...state.messages, [key]: upsertMessages(bucket, [action.msg], { replaceNonce: true }) } : state.messages;
      let conversations = state.conversations;
      if (action.msg.kind === "dm") {
        const peer = key.slice(2);
        const prev = state.conversations[peer] || { peer_id: peer, unread: 0, last_read_id: 0 };
        const mine = action.msg.sender_id === state.me?.id;
        conversations = {
          ...state.conversations,
          [peer]: {
            ...prev,
            last_message: { id: action.msg.id, content: action.msg.content, created_at: action.msg.created_at, sender_id: action.msg.sender_id },
            unread: mine || action.viewing ? 0 : (prev.unread || 0) + 1,
            last_read_id: mine || action.viewing ? action.msg.id : prev.last_read_id,
          },
        };
      }
      // Clear the sender's typing indicator.
      const typing = { ...state.typing };
      if (typing[key]?.[action.msg.sender_id]) {
        typing[key] = { ...typing[key] };
        delete typing[key][action.msg.sender_id];
      }
      return { ...state, messages, conversations, typing };
    }
    case "pending": {
      const bucket = state.messages[action.key] || { items: [], loaded: true, hasMore: false };
      return { ...state, messages: { ...state.messages, [action.key]: { ...bucket, items: [...bucket.items, action.msg] } } };
    }
    case "pendingFailed": {
      const messages = { ...state.messages };
      Object.keys(messages).forEach((key) => {
        const bucket = messages[key];
        if (bucket.items.some((m) => m.nonce === action.nonce && m.pending)) {
          messages[key] = {
            ...bucket,
            items: bucket.items.map((m) => (m.nonce === action.nonce && m.pending ? { ...m, failed: action.error || "Not sent" } : m)),
          };
        }
      });
      return { ...state, messages };
    }
    case "removePending": {
      const bucket = state.messages[action.key];
      if (!bucket) return state;
      return { ...state, messages: { ...state.messages, [action.key]: { ...bucket, items: bucket.items.filter((m) => m.nonce !== action.nonce || m.id != null) } } };
    }
    case "messageUpdate": {
      const key = messageKeyFor(action.msg, state.me?.id);
      const bucket = state.messages[key];
      if (!bucket) return state;
      return { ...state, messages: { ...state.messages, [key]: { ...bucket, items: bucket.items.map((m) => (m.id === action.msg.id ? { ...m, ...action.msg } : m)) } } };
    }
    case "messageDelete": {
      const messages = { ...state.messages };
      Object.keys(messages).forEach((key) => {
        if (messages[key].items.some((m) => m.id === action.id)) {
          messages[key] = { ...messages[key], items: messages[key].items.filter((m) => m.id !== action.id) };
        }
      });
      return { ...state, messages };
    }
    case "read": {
      const prev = state.conversations[action.peerId];
      if (!prev) return state;
      return { ...state, conversations: { ...state.conversations, [action.peerId]: { ...prev, unread: 0, last_read_id: Math.max(prev.last_read_id || 0, action.lastId || 0) } } };
    }
    case "typing": {
      const { key, userId, typing } = action;
      const bucket = { ...(state.typing[key] || {}) };
      if (typing) bucket[userId] = Date.now() + 8000;
      else delete bucket[userId];
      return { ...state, typing: { ...state.typing, [key]: bucket } };
    }
    case "presence": {
      const d = action.data;
      const prev = state.users[d.user_id];
      if (!prev) return state;
      const next = { ...prev, online: d.online };
      if (d.status) next.status = d.status;
      if (d.last_seen_at) next.last_seen_at = d.last_seen_at;
      const me = state.me && state.me.id === d.user_id && d.status ? { ...state.me, status: d.status } : state.me;
      return { ...state, me, users: { ...state.users, [d.user_id]: next } };
    }
    case "user": {
      const prev = state.users[action.user.id] || {};
      const me = state.me && state.me.id === action.user.id ? { ...state.me, ...action.user } : state.me;
      return { ...state, me, users: { ...state.users, [action.user.id]: { ...prev, ...action.user } } };
    }
    case "voice": {
      const voice = { ...state.voice };
      if (action.data.channel_id) voice[action.data.user_id] = action.data;
      else delete voice[action.data.user_id];
      return { ...state, voice };
    }
    case "page":
      return { ...state, pages: { ...state.pages, [action.page.id]: action.page } };
    case "dismissPage":
      return { ...state, dismissedPages: { ...state.dismissedPages, [action.id]: action.until || true } };
    case "incident":
      return { ...state, incidents: { ...state.incidents, [action.incident.id]: { ...state.incidents[action.incident.id], ...action.incident } } };
    case "incidentEvents":
      return { ...state, incidentEvents: { ...state.incidentEvents, [action.id]: action.events } };
    case "incidentEvent": {
      const list = state.incidentEvents[action.event.incident_id];
      if (!list) return state;
      if (list.some((e) => e.id === action.event.id)) return state;
      return { ...state, incidentEvents: { ...state.incidentEvents, [action.event.incident_id]: [...list, action.event] } };
    }
    case "channels": {
      let channels = state.channels;
      if (action.op === "create") channels = [...channels, action.channel];
      if (action.op === "update") channels = channels.map((c) => (c.id === action.channel.id ? action.channel : c));
      if (action.op === "delete") channels = channels.filter((c) => c.id !== action.channel.id);
      return { ...state, channels };
    }
    case "settings":
      return { ...state, settings: { ...state.settings, ...action.settings } };
    case "adminEvent":
      return { ...state, adminEvents: [action.event, ...state.adminEvents].slice(0, 50) };
    case "sessionTick":
      return { ...state, sessionTick: state.sessionTick + 1 };
    default:
      return state;
  }
}

export function isPageForMe(page, meId) {
  if (!page || !meId || page.sender_id === meId) return false;
  return page.target_ids.length === 0 || page.target_ids.includes(meId);
}

export function StoreProvider({ children }) {
  const { isAuthenticated, logout, setUser } = useSession();
  const { toast } = useToast();
  const [state, dispatch] = useReducer(reducer, initialState);
  const stateRef = useRef(state);
  stateRef.current = state;
  const gatewayRef = useRef(null);
  const viewRef = useRef(null);
  const nonceRef = useRef(0);
  const typingSentRef = useRef({});

  const isViewing = useCallback((key) => viewRef.current === key && document.visibilityState === "visible", []);

  const notifyDesktop = useCallback((title, body, onClick) => {
    window.brsDesktop?.flash?.();
    if (document.visibilityState !== "visible" || !document.hasFocus()) showLocalNotification(title, { body, onClick, tag: title });
  }, []);

  const markRead = useCallback((peerId) => {
    const convo = stateRef.current.conversations[peerId];
    const bucket = stateRef.current.messages[dmKey(peerId)];
    const lastId = Math.max(convo?.last_message?.id || 0, ...(bucket?.items || []).map((m) => m.id || 0));
    if (!lastId || (convo && !convo.unread && convo.last_read_id >= lastId)) return;
    dispatch({ type: "read", peerId, lastId });
    gatewayRef.current?.send("mark_read", { peer_id: peerId, message_id: lastId });
  }, []);

  const fetchHistory = useCallback(async (key, { before, after, initial } = {}) => {
    const [kind, id] = [key.slice(0, 1), key.slice(2)];
    const base = kind === "c" ? `/channels/${id}/messages` : `/dms/${id}/messages`;
    const limit = 50;
    const qs = new URLSearchParams({ limit: String(limit) });
    if (before) qs.set("before", String(before));
    if (after) qs.set("after", String(after));
    dispatch({ type: "historyLoading", key, loading: true });
    try {
      const data = await api.get(`${base}?${qs}`);
      dispatch({ type: "history", key, items: data.messages, prepend: Boolean(before), initial, limit });
    } catch (err) {
      dispatch({ type: "historyLoading", key, loading: false });
      if (err.code !== "no_session") toast({ type: "destructive", title: "Couldn't load messages", description: err.message });
    }
  }, [toast]);

  const handleEvent = useCallback((t, d) => {
    const s = stateRef.current;
    const meId = s.me?.id;
    switch (t) {
      case "READY": {
        dispatch({ type: "ready", data: d });
        setUser(d.user);
        // Fill any gap in conversations we already had open before a reconnect.
        Object.entries(s.messages).forEach(([key, bucket]) => {
          const last = [...(bucket.items || [])].reverse().find((m) => m.id != null);
          if (last) fetchHistory(key, { after: last.id });
        });
        if (viewRef.current && !s.messages[viewRef.current]) fetchHistory(viewRef.current, { initial: true });
        break;
      }
      case "MESSAGE_CREATE": {
        const key = messageKeyFor(d, meId);
        const viewing = isViewing(key);
        dispatch({ type: "message", msg: d, viewing });
        if (d.sender_id !== meId) {
          const sender = s.users[d.sender_id];
          if (d.kind === "dm") {
            if (viewing) markRead(d.sender_id);
            else {
              sounds.dm();
              notifyDesktop(`DM from ${displayName(sender)}`, d.content);
            }
          } else if (!viewing && s.me?.status !== "dnd") {
            sounds.message();
          }
        }
        break;
      }
      case "MESSAGE_UPDATE":
        dispatch({ type: "messageUpdate", msg: d });
        break;
      case "MESSAGE_DELETE":
        dispatch({ type: "messageDelete", id: d.id });
        break;
      case "DM_READ":
        dispatch({ type: "read", peerId: d.peer_id, lastId: d.last_read_id });
        break;
      case "TYPING": {
        const key = d.dm ? dmKey(d.user_id) : channelKey(d.channel_id);
        dispatch({ type: "typing", key, userId: d.user_id, typing: d.typing });
        break;
      }
      case "PRESENCE_UPDATE":
        dispatch({ type: "presence", data: d });
        break;
      case "USER_CREATE":
      case "USER_UPDATE":
        dispatch({ type: "user", user: d });
        if (d.id === meId) setUser({ ...s.me, ...d });
        break;
      case "VOICE_STATE_UPDATE": {
        const mine = s.voice[meId]?.channel_id;
        const before = s.voice[d.user_id]?.channel_id;
        dispatch({ type: "voice", data: d });
        if (d.user_id !== meId && mine) {
          if (d.channel_id === mine && before !== mine) sounds.join();
          if (before === mine && d.channel_id !== mine) sounds.leave();
        }
        break;
      }
      case "PAGE_CREATE":
      case "PAGE_UPDATE":
        dispatch({ type: "page", page: d });
        if (t === "PAGE_CREATE" && isPageForMe(d, meId)) {
          const sender = s.users[d.sender_id];
          notifyDesktop(`${d.kind === "broadcast" ? "Broadcast" : "PAGE"} from ${displayName(sender)}`, d.message);
        }
        break;
      case "PAGE_RING": {
        const page = s.pages[d.page_id];
        dispatch({ type: "dismissPage", id: d.page_id, until: false });
        if (page) notifyDesktop(`Still unanswered: page from ${displayName(s.users[page.sender_id])}`, page.message);
        break;
      }
      case "INCIDENT_CREATE":
      case "INCIDENT_UPDATE":
        dispatch({ type: "incident", incident: d });
        break;
      case "INCIDENT_EVENT":
        dispatch({ type: "incidentEvent", event: d });
        break;
      case "CHANNEL_CREATE":
        dispatch({ type: "channels", op: "create", channel: d });
        break;
      case "CHANNEL_UPDATE":
        dispatch({ type: "channels", op: "update", channel: d });
        break;
      case "CHANNEL_DELETE":
        dispatch({ type: "channels", op: "delete", channel: d });
        break;
      case "SETTINGS_UPDATE":
        dispatch({ type: "settings", settings: d });
        break;
      case "ADMIN_EVENT":
        dispatch({ type: "adminEvent", event: d });
        break;
      case "SESSION_UPDATE":
        dispatch({ type: "sessionTick" });
        break;
      case "ERROR":
        if (d.nonce) dispatch({ type: "pendingFailed", nonce: d.nonce, error: d.message });
        else toast({ type: "warning", title: "Heads up", description: d.message });
        break;
      default:
        break;
    }
  }, [fetchHistory, isViewing, markRead, notifyDesktop, setUser, toast]);

  const handlerRef = useRef(handleEvent);
  handlerRef.current = handleEvent;

  // Connect while signed in.
  useEffect(() => {
    if (!isAuthenticated) {
      gatewayRef.current?.stop();
      gatewayRef.current = null;
      dispatch({ type: "reset" });
      stopRinging();
      return undefined;
    }
    const gateway = new Gateway({
      onEvent: (t, d) => handlerRef.current(t, d),
      onStatus: (status) => dispatch({ type: "status", status }),
      onFatal: (info) => {
        const reasons = {
          banned: "This account was suspended by a supervisor.",
          terminated: "A supervisor disconnected this device.",
          session_revoked: "This device was signed out.",
          session_expired: "Your session expired. Please sign in again.",
        };
        logout(reasons[info.code] || info.message || "Signed out");
      },
    });
    gatewayRef.current = gateway;
    gateway.start();
    return () => gateway.stop();
  }, [isAuthenticated, logout]);

  // Expire stale typing indicators.
  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      Object.entries(stateRef.current.typing).forEach(([key, bucket]) => {
        Object.entries(bucket).forEach(([userId, until]) => {
          if (until < now) dispatch({ type: "typing", key, userId, typing: false });
        });
      });
    }, 3000);
    return () => clearInterval(timer);
  }, []);

  // Ringing: any active page addressed to me that I haven't acknowledged or dismissed.
  const ringing = useMemo(() => {
    const meId = state.me?.id;
    return Object.values(state.pages)
      .filter((p) => p.status === "active" && isPageForMe(p, meId) && !p.acks.some((a) => a.user_id === meId) && !state.dismissedPages[p.id])
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [state.pages, state.me, state.dismissedPages]);

  // Emergencies ring through Do Not Disturb; broadcasts respect it.
  const audible = ringing.find((p) => p.kind !== "broadcast" || state.me?.status !== "dnd");
  const ringKey = audible ? `${audible.id}:${audible.kind}` : "";
  useEffect(() => {
    if (ringKey) startRinging(ringKey.split(":")[1]);
    else stopRinging();
  }, [ringKey]);
  useEffect(() => () => stopRinging(), []);

  // Unread + ringing count in the tab title and the desktop tray badge.
  const unreadDms = Object.values(state.conversations).reduce((n, c) => n + (c.unread || 0), 0);
  const badge = ringing.length + unreadDms;
  useEffect(() => {
    document.title = badge ? `(${badge}) BRS Pager` : "BRS Pager";
    window.brsDesktop?.setBadge?.(badge);
  }, [badge]);

  // ------------------------------------------------------------ actions
  const nextNonce = () => `${Date.now().toString(36)}-${(nonceRef.current += 1)}`;

  const send = useCallback((op, data) => gatewayRef.current?.send(op, data) || false, []);

  const sendMessage = useCallback((target, content) => {
    const text = content.trim();
    if (!text) return;
    const me = stateRef.current.me;
    const nonce = nextNonce();
    const isDm = target.type === "dm";
    const key = isDm ? dmKey(target.id) : channelKey(target.id);
    dispatch({
      type: "pending",
      key,
      msg: {
        id: null, nonce, pending: true, kind: isDm ? "dm" : "channel", channel_id: isDm ? null : target.id,
        sender_id: me?.id, recipient_id: isDm ? target.id : null, content: text, created_at: new Date().toISOString(),
      },
    });
    const ok = isDm ? send("send_dm", { to: target.id, content: text, nonce }) : send("send_message", { channel_id: target.id, content: text, nonce });
    if (!ok) dispatch({ type: "pendingFailed", nonce, error: "Not connected. Tap to retry." });
    typingSentRef.current[key] = 0;
  }, [send]);

  const retryMessage = useCallback((target, msg) => {
    const key = target.type === "dm" ? dmKey(target.id) : channelKey(target.id);
    dispatch({ type: "removePending", key, nonce: msg.nonce });
    sendMessage(target, msg.content);
  }, [sendMessage]);

  const setTyping = useCallback((target, typing) => {
    const key = target.type === "dm" ? dmKey(target.id) : channelKey(target.id);
    const last = typingSentRef.current[key] || 0;
    if (typing && Date.now() - last < 4000) return;
    typingSentRef.current[key] = typing ? Date.now() : 0;
    send("typing", target.type === "dm" ? { to: target.id, typing } : { channel_id: target.id, typing });
  }, [send]);

  const setView = useCallback((key) => {
    viewRef.current = key;
    if (!key) return;
    if (!stateRef.current.messages[key]?.loaded && !stateRef.current.messages[key]?.loading) fetchHistory(key, { initial: true });
    if (key.startsWith("d:")) markRead(key.slice(2));
  }, [fetchHistory, markRead]);

  const loadOlder = useCallback((key) => {
    const bucket = stateRef.current.messages[key];
    if (!bucket || bucket.loading || !bucket.hasMore) return;
    const first = bucket.items.find((m) => m.id != null);
    if (first) fetchHistory(key, { before: first.id });
  }, [fetchHistory]);

  const setStatus = useCallback((status) => send("set_status", { status }), [send]);

  const sendPage = useCallback(async (payload) => {
    const page = await api.post("/pages", payload);
    dispatch({ type: "page", page });
    return page;
  }, []);

  const ackPage = useCallback(async (id) => {
    const page = await api.post(`/pages/${id}/ack`);
    dispatch({ type: "page", page });
    sounds.ack();
    return page;
  }, []);

  const resolvePage = useCallback(async (id) => {
    const page = await api.post(`/pages/${id}/resolve`);
    dispatch({ type: "page", page });
    return page;
  }, []);

  const dismissPage = useCallback((id) => dispatch({ type: "dismissPage", id }), []);

  const loadIncident = useCallback(async (id) => {
    const data = await api.get(`/incidents/${id}`);
    const { events, ...incident } = data;
    dispatch({ type: "incident", incident });
    dispatch({ type: "incidentEvents", id: incident.id, events });
    return data;
  }, []);

  const loadIncidents = useCallback(async (status) => {
    const data = await api.get(`/incidents${status ? `?status=${status}` : ""}`);
    data.incidents.forEach((incident) => dispatch({ type: "incident", incident }));
    return data.incidents;
  }, []);

  const loadPages = useCallback(async () => {
    const data = await api.get("/pages?limit=60");
    data.pages.forEach((page) => dispatch({ type: "page", page }));
    return data.pages;
  }, []);

  const value = useMemo(() => ({
    state,
    ringing,
    send,
    sendMessage,
    retryMessage,
    setTyping,
    setView,
    loadOlder,
    markRead,
    setStatus,
    sendPage,
    ackPage,
    resolvePage,
    dismissPage,
    loadIncident,
    loadIncidents,
    loadPages,
    dispatch,
  }), [state, ringing, send, sendMessage, retryMessage, setTyping, setView, loadOlder, markRead, setStatus, sendPage,
    ackPage, resolvePage, dismissPage, loadIncident, loadIncidents, loadPages]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside StoreProvider");
  return ctx;
}
