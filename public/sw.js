// Service worker för Mariahton: tar emot pushnotiser även när sidan är stängd.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data?.text() };
  }
  const title = data.title || "🎶 Mariahton";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "Någon hörde låten!",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: data.tag || "mariahton",
      renotify: true,
      vibrate: [120, 60, 120, 60, 240],
      data: { url: "/" },
    }),
  );
});

// Klick på notisen: visa en öppen Mariahton-flik, annars öppna en ny
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const existing = all.find((c) => new URL(c.url).origin === self.location.origin);
      if (existing) return existing.focus();
      return self.clients.openWindow(event.notification.data?.url || "/");
    })(),
  );
});
