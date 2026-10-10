import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, refreshSession } from "../lib/api";
import { clearSession, readSession, subscribeSession, updateSessionUser, writeSession } from "../lib/session";

const SessionContext = createContext(null);
const REFRESH_AHEAD_MS = 5 * 60 * 1000;

export function SessionProvider({ children }) {
  const [session, setSession] = useState(readSession);
  const [config, setConfig] = useState(null);
  const [signOutReason, setSignOutReason] = useState(null);

  useEffect(() => subscribeSession(setSession), []);

  useEffect(() => {
    let cancelled = false;
    api.get("/config", { auth: false, retries: 3 })
      .then((data) => !cancelled && setConfig(data))
      .catch(() => !cancelled && setConfig({}));
    return () => {
      cancelled = true;
    };
  }, []);

  // Upgrade a v1 session (or recover a missing access token) right away.
  useEffect(() => {
    const current = readSession();
    if (current?.refresh_token && !current.access_token) refreshSession().catch(() => {});
  }, []);

  // Discord-style silent refresh: renew a few minutes before expiry, and again
  // whenever the tab wakes up or the network comes back.
  useEffect(() => {
    if (!session?.refresh_token || !session.expires_at) return undefined;
    const due = Math.max(5000, session.expires_at - Date.now() - REFRESH_AHEAD_MS);
    const timer = setTimeout(() => refreshSession().catch(() => {}), Math.min(due, 2 ** 31 - 1));
    const wake = () => {
      const s = readSession();
      if (document.visibilityState === "visible" && s?.refresh_token && s.expires_at - Date.now() < REFRESH_AHEAD_MS) {
        refreshSession().catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
    };
  }, [session?.refresh_token, session?.expires_at]);

  const finish = useCallback((bundle) => {
    setSignOutReason(null);
    return writeSession(bundle, null);
  }, []);

  const login = useCallback(
    async (username, password) => finish(await api.post("/auth/login", { username, password }, { auth: false })),
    [finish]
  );

  const register = useCallback(
    async (payload) => {
      const result = await api.post("/auth/register", payload, { auth: false });
      if (result.status === "ok") finish(result);
      return result;
    },
    [finish]
  );

  const googleLogin = useCallback(
    async (accessToken) => finish(await api.post("/auth/google", { token: accessToken }, { auth: false })),
    [finish]
  );

  const verifyEmail = useCallback(
    async (token) => finish(await api.post("/auth/verify-email", { token }, { auth: false })),
    [finish]
  );

  const logout = useCallback(async (reason = null) => {
    if (!reason) {
      try {
        await api.post("/auth/logout", {}, { retries: 0 });
      } catch {
        /* signing out locally regardless */
      }
    }
    setSignOutReason(reason);
    clearSession();
  }, []);

  const setUser = useCallback((user) => updateSessionUser(user), []);

  const value = useMemo(
    () => ({
      session,
      user: session?.user || null,
      isAuthenticated: Boolean(session?.refresh_token),
      config,
      signOutReason,
      login,
      register,
      googleLogin,
      verifyEmail,
      logout,
      setUser,
    }),
    [session, config, signOutReason, login, register, googleLogin, verifyEmail, logout, setUser]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside SessionProvider");
  return ctx;
}
