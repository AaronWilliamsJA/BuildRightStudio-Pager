// Token storage shared by every tab. Tabs coordinate refreshes with the Web
// Locks API and learn about changes through the `storage` event, so one
// rotation of the refresh token is visible everywhere instantly.

const KEY = "brs_session";
const LEGACY_KEY = "brs_auth";
const listeners = new Set();

function safeParse(raw) {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function readSession() {
  let session = null;
  try {
    session = safeParse(localStorage.getItem(KEY));
    if (!session) {
      // v1 stored {access_token, refresh_token, username, role}; keep its refresh
      // token so the server can upgrade it to a v2 session without a re-login.
      const legacy = safeParse(localStorage.getItem(LEGACY_KEY));
      if (legacy?.refresh_token) {
        session = { access_token: null, refresh_token: legacy.refresh_token, expires_at: 0, user: null, legacy: true };
      }
    }
  } catch {
    return null;
  }
  return session;
}

function notify(session) {
  listeners.forEach((fn) => {
    try {
      fn(session);
    } catch (e) {
      console.error(e);
    }
  });
}

export function writeSession(bundle, previous = readSession()) {
  const session = {
    access_token: bundle.access_token,
    refresh_token: bundle.refresh_token || previous?.refresh_token || null,
    expires_at: bundle.expires_at ? Date.parse(bundle.expires_at) : Date.now() + (bundle.expires_in || 0) * 1000,
    session_id: bundle.session_id || previous?.session_id || null,
    user: bundle.user || previous?.user || null,
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(session));
    localStorage.removeItem(LEGACY_KEY);
  } catch {
    /* storage unavailable (private mode); session lives in memory for this tab */
  }
  notify(session);
  return session;
}

export function updateSessionUser(user) {
  const current = readSession();
  if (!current) return;
  writeSession({ ...current, expires_at: new Date(current.expires_at).toISOString(), user }, current);
}

export function clearSession() {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(LEGACY_KEY);
  } catch {
    /* ignore */
  }
  notify(null);
}

export function subscribeSession(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === KEY || event.key === null) notify(readSession());
  });
}

export async function withSessionLock(fn) {
  if (typeof navigator !== "undefined" && navigator.locks?.request) {
    return navigator.locks.request("brs-session-refresh", fn);
  }
  return fn();
}

export function getDeviceId() {
  try {
    let id = localStorage.getItem("brs_device_id");
    if (!id) {
      id = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)) + "";
      localStorage.setItem("brs_device_id", id);
    }
    return id;
  } catch {
    return null;
  }
}
