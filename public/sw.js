/* BRS Pager service worker: push notifications with one-tap acknowledge. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: "BRS Pager", body: event.data ? event.data.text() : "" };
  }
  const isPage = data.type === "page";
  const options = {
    body: data.body || "",
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-72.png",
    tag: isPage ? "page-" + data.page_id : data.tag || undefined,
    renotify: Boolean(isPage || data.tag),
    requireInteraction: isPage,
    vibrate: isPage ? [500, 150, 500, 150, 900] : [120],
    timestamp: Date.now(),
    data: data,
    actions: isPage && data.ack_url ? [{ action: "ack", title: "Acknowledge" }, { action: "open", title: "Open" }] : [],
  };
  event.waitUntil(self.registration.showNotification(data.title || "BRS Pager", options));
});

async function focusOrOpen(path) {
  const target = self.registration.scope + "#" + (path || "/app");
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  for (const client of windows) {
    if (client.url.startsWith(self.registration.scope)) {
      await client.focus();
      client.postMessage({ type: "navigate", hash: path || "/app" });
      return;
    }
  }
  await self.clients.openWindow(target);
}

self.addEventListener("notificationclick", (event) => {
  const data = event.notification.data || {};
  event.notification.close();
  if (event.action === "ack" && data.ack_url && data.ack_token) {
    event.waitUntil(
      fetch(data.ack_url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: data.ack_token }),
      })
        .then((res) =>
          self.registration.showNotification(res.ok ? "Acknowledged" : "Couldn't acknowledge", {
            body: res.ok ? "The sender knows you're on it." : "Open the app to respond.",
            icon: "/icons/icon-192.png",
            badge: "/icons/badge-72.png",
            tag: "page-" + data.page_id,
          })
        )
        .catch(() => focusOrOpen(data.path))
    );
    return;
  }
  event.waitUntil(focusOrOpen(data.path));
});
