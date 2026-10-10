import { BACKEND_URL } from "./config";
import { clearSession, readSession, withSessionLock, writeSession } from "./session";

const REFRESH_MARGIN_MS = 5 * 60 * 1000;

export class ApiError extends Error {
  constructor(status, code, message, data) {
    super(message);
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

function describe(detail, fallback) {
  if (!detail) return fallback;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail[0]?.msg || fallback;
  return detail.message || fallback;
}

async function parse(response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { detail: text };
  }
}

async function rawFetch(path, { method = "GET", body, token, signal } = {}) {
  if (!BACKEND_URL) {
    throw new ApiError(0, "not_configured", "The app isn't connected to a server. Set REACT_APP_BACKEND_URL.");
  }
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(`${BACKEND_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err.name === "AbortError") throw err;
    throw new ApiError(0, "network", "Can't reach the server. It may be waking up, so try again in a moment.");
  }
  const data = await parse(response);
  if (!response.ok) {
    const detail = data?.detail;
    throw new ApiError(
      response.status,
      (detail && typeof detail === "object" && !Array.isArray(detail) && detail.code) || `http_${response.status}`,
      describe(detail, response.statusText || "Request failed"),
      data
    );
  }
  return data;
}

let inflight = null;

/**
 * Exchange the refresh token for a fresh access token. Coordinated across tabs:
 * if another tab already refreshed, its result is reused instead of rotating again.
 */
export function refreshSession({ failedToken } = {}) {
  if (inflight) return inflight;
  inflight = withSessionLock(async () => {
    const current = readSession();
    if (!current?.refresh_token) throw new ApiError(401, "no_session", "Signed out");
    const stillFresh = current.access_token && current.expires_at - Date.now() > 60 * 1000;
    if (stillFresh && current.access_token !== failedToken) return current;
    try {
      const bundle = await rawFetch("/auth/refresh", { method: "POST", body: { refresh_token: current.refresh_token } });
      return writeSession(bundle, current);
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        // The grace-window case: another tab rotated first; storage now holds the winner.
        const latest = readSession();
        if (latest?.refresh_token && latest.refresh_token !== current.refresh_token) return latest;
        clearSession();
      }
      throw err;
    }
  }).finally(() => {
    inflight = null;
  });
  return inflight;
}

export async function getAccessToken() {
  const session = readSession();
  if (!session?.refresh_token && !session?.access_token) return null;
  if (!session.access_token || session.expires_at - Date.now() < REFRESH_MARGIN_MS) {
    try {
      return (await refreshSession()).access_token;
    } catch (err) {
      if (err.code === "network" && session.access_token && session.expires_at > Date.now()) return session.access_token;
      throw err;
    }
  }
  return session.access_token;
}

export async function api(path, { method = "GET", body, auth = true, signal, retries } = {}) {
  const attempts = retries ?? (method === "GET" ? 2 : 0);
  for (let attempt = 0; ; attempt += 1) {
    try {
      const token = auth ? await getAccessToken() : undefined;
      if (auth && !token) throw new ApiError(401, "no_session", "Please sign in.");
      try {
        return await rawFetch(path, { method, body, token, signal });
      } catch (err) {
        if (auth && err.status === 401 && ["token_expired", "invalid_token"].includes(err.code)) {
          const fresh = await refreshSession({ failedToken: token });
          return await rawFetch(path, { method, body, token: fresh.access_token, signal });
        }
        if (auth && err.status === 401 && ["session_revoked", "session_expired", "missing_token"].includes(err.code)) {
          clearSession();
        }
        throw err;
      }
    } catch (err) {
      if (err.code === "network" && attempt < attempts) {
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
}

api.get = (path, opts) => api(path, { ...opts, method: "GET" });
api.post = (path, body, opts) => api(path, { ...opts, method: "POST", body: body ?? {} });
api.patch = (path, body, opts) => api(path, { ...opts, method: "PATCH", body });
api.put = (path, body, opts) => api(path, { ...opts, method: "PUT", body });
api.del = (path, opts) => api(path, { ...opts, method: "DELETE" });
