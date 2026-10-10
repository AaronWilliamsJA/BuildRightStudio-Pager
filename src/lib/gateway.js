import { getAccessToken, refreshSession } from "./api";
import { IS_DESKTOP, WS_URL } from "./config";
import { getDeviceId, subscribeSession } from "./session";

const HEARTBEAT_MS = 25000;
const PONG_TIMEOUT_MS = 60000;
const FATAL_CODES = new Set(["session_revoked", "session_expired", "banned", "terminated"]);

/**
 * Resilient WebSocket client: authenticates with the current access token,
 * re-authenticates after silent refreshes, reconnects with jittered backoff and
 * reconnects immediately when the device comes back online.
 */
export class Gateway {
  constructor({ onEvent, onStatus, onFatal }) {
    this.onEvent = onEvent;
    this.onStatus = onStatus;
    this.onFatal = onFatal;
    this.ws = null;
    this.status = "idle";
    this.attempts = 0;
    this.stopped = true;
    this.timers = {};
    this.lastPong = Date.now();
    this.currentToken = null;
    this.handleOnline = () => this.reconnectNow();
    this.handleVisible = () => {
      if (document.visibilityState === "visible" && !this.isOpen()) this.reconnectNow();
    };
  }

  setStatus(status) {
    if (this.status === status) return;
    this.status = status;
    this.onStatus?.(status);
  }

  isOpen() {
    return this.ws && this.ws.readyState === WebSocket.OPEN;
  }

  start() {
    if (!this.stopped) return;
    this.stopped = false;
    window.addEventListener("online", this.handleOnline);
    document.addEventListener("visibilitychange", this.handleVisible);
    this.unsubscribe = subscribeSession((session) => {
      if (session?.access_token && session.access_token !== this.currentToken && this.isOpen()) {
        this.currentToken = session.access_token;
        this.send("reauth", { token: session.access_token });
      }
    });
    this.connect();
  }

  stop() {
    this.stopped = true;
    window.removeEventListener("online", this.handleOnline);
    document.removeEventListener("visibilitychange", this.handleVisible);
    this.unsubscribe?.();
    this.clearTimers();
    if (this.ws) {
      try {
        this.ws.close(1000, "client stop");
      } catch {
        /* ignore */
      }
    }
    this.ws = null;
    this.setStatus("idle");
  }

  clearTimers() {
    Object.values(this.timers).forEach((t) => clearTimeout(t) || clearInterval(t));
    this.timers = {};
  }

  reconnectNow() {
    if (this.stopped || this.isOpen() || this.status === "connecting") return;
    this.attempts = 0;
    clearTimeout(this.timers.reconnect);
    this.connect();
  }

  scheduleReconnect() {
    if (this.stopped) return;
    const base = Math.min(30000, 1000 * 2 ** this.attempts);
    const delay = Math.round(base * (0.5 + Math.random() * 0.5));
    this.attempts += 1;
    this.setStatus("reconnecting");
    clearTimeout(this.timers.reconnect);
    this.timers.reconnect = setTimeout(() => this.connect(), delay);
  }

  connect() {
    if (this.stopped) return;
    if (!WS_URL) {
      this.setStatus("offline");
      return;
    }
    this.clearTimers();
    this.setStatus(this.attempts ? "reconnecting" : "connecting");
    let ws;
    try {
      ws = new WebSocket(WS_URL);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;

    ws.onopen = async () => {
      this.setStatus("authenticating");
      let token;
      try {
        token = await getAccessToken();
      } catch (err) {
        if (err.status === 401 || err.status === 403) {
          this.stopped = true;
          this.onFatal?.({ code: err.code || "session_expired", message: err.message });
        }
        try {
          ws.close();
        } catch {
          /* ignore */
        }
        return;
      }
      if (ws !== this.ws || ws.readyState !== WebSocket.OPEN) return;
      this.currentToken = token;
      ws.send(JSON.stringify({ op: "auth", token, device_id: getDeviceId(), client: IS_DESKTOP ? "desktop" : "web" }));
      this.lastPong = Date.now();
      this.timers.heartbeat = setInterval(() => {
        if (!this.isOpen()) return;
        if (Date.now() - this.lastPong > PONG_TIMEOUT_MS) {
          try {
            ws.close(4000, "heartbeat timeout");
          } catch {
            /* ignore */
          }
          return;
        }
        ws.send(JSON.stringify({ op: "ping", ts: Date.now() }));
      }, HEARTBEAT_MS);
    };

    ws.onmessage = async (message) => {
      let frame;
      try {
        frame = JSON.parse(message.data);
      } catch {
        return;
      }
      if (frame.t === "PONG") {
        this.lastPong = Date.now();
        return;
      }
      this.lastPong = Date.now();
      if (frame.t === "READY") {
        this.attempts = 0;
        this.setStatus("ready");
      }
      if (frame.t === "INVALID_SESSION") {
        const code = frame.d?.code;
        if (FATAL_CODES.has(code)) {
          this.stopped = true;
          this.onFatal?.(frame.d);
          return;
        }
        if (code === "token_expired" || code === "invalid_token") {
          try {
            await refreshSession({ failedToken: this.currentToken });
          } catch (err) {
            if (err.status === 401 || err.status === 403) {
              this.stopped = true;
              this.onFatal?.({ code: "session_expired", message: "Your session expired. Please sign in again." });
            }
          }
        }
        return;
      }
      this.onEvent?.(frame.t, frame.d);
    };

    ws.onclose = () => {
      clearInterval(this.timers.heartbeat);
      if (ws !== this.ws) return;
      if (this.stopped) {
        this.setStatus("idle");
        return;
      }
      this.scheduleReconnect();
    };

    ws.onerror = () => {
      /* onclose follows and handles reconnection */
    };
  }

  send(op, data = {}) {
    if (!this.isOpen() || this.status !== "ready") {
      if (op !== "reauth" || !this.isOpen()) return false;
    }
    this.ws.send(JSON.stringify({ op, ...data }));
    return true;
  }
}
