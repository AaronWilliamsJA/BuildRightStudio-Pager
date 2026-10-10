import { api } from "./api";
import { IS_DESKTOP } from "./config";

export const pushSupported = () =>
  !IS_DESKTOP &&
  typeof window !== "undefined" &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window &&
  window.isSecureContext;

export async function registerServiceWorker() {
  if (!("serviceWorker" in navigator) || !window.isSecureContext || IS_DESKTOP) return null;
  try {
    return await navigator.serviceWorker.register(`${process.env.PUBLIC_URL || ""}/sw.js`);
  } catch (err) {
    console.warn("Service worker registration failed", err);
    return null;
  }
}

function urlBase64ToUint8Array(base64) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

export async function currentSubscription() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

export async function enablePush(publicKey) {
  if (!pushSupported()) throw new Error("This browser can't receive push notifications. On iPhone, add the app to your Home Screen first.");
  if (!publicKey) throw new Error("Push isn't configured on the server yet.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notifications are blocked. Allow them in your browser's site settings.");
  const reg = (await navigator.serviceWorker.getRegistration()) || (await registerServiceWorker());
  if (!reg) throw new Error("Couldn't start the notification service.");
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) });
  }
  await api.post("/push/subscribe", sub.toJSON());
  return sub;
}

export async function disablePush() {
  const sub = await currentSubscription();
  if (!sub) return;
  try {
    await api.post("/push/unsubscribe", sub.toJSON());
  } finally {
    await sub.unsubscribe();
  }
}

/** Desktop (Electron) and foreground fallback: a native OS notification. */
export function showLocalNotification(title, options = {}) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return null;
  try {
    const n = new Notification(title, { icon: "/icons/icon-192.png", badge: "/icons/badge-72.png", ...options });
    n.onclick = () => {
      window.focus();
      options.onClick?.();
      n.close();
    };
    return n;
  } catch {
    return null;
  }
}
