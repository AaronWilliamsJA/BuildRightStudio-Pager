const trimSlash = (value) => (value || "").replace(/\/+$/, "");

const fallbackBackend =
  typeof window !== "undefined" && window.location.hostname === "localhost"
    ? "http://localhost:8000"
    : "";

export const BACKEND_URL = trimSlash(process.env.REACT_APP_BACKEND_URL) || fallbackBackend;

export const WS_URL =
  trimSlash(process.env.REACT_APP_WS_URL) ||
  (BACKEND_URL ? BACKEND_URL.replace(/^http/, "ws") + "/ws" : "");

export const GOOGLE_CLIENT_ID = process.env.REACT_APP_GOOGLE_CLIENT_ID || "";

export const IS_DESKTOP = typeof window !== "undefined" && Boolean(window.brsDesktop?.isDesktop);

export const APP_NAME = "BRS Pager";
