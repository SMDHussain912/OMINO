self.addEventListener("push", (event) => {
  event.waitUntil((async () => {
    let payload = {};
    try { payload = event.data ? event.data.json() : {}; } catch {}
    const title = typeof payload.title === "string" ? payload.title : "OMINO update";
    const body = typeof payload.body === "string" ? payload.body : "You have a new update. Open OMINO to view it.";
    const url = typeof payload.url === "string" && payload.url.startsWith("/")
      ? payload.url
      : "/";
    await self.registration.showNotification(title, {
      body,
      tag: typeof payload.tag === "string" ? payload.tag : "omino-update",
      data: { url },
      renotify: true,
      silent: false,
      vibrate: [180, 80, 180],
    });
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(
    event.notification.data && event.notification.data.url
      ? event.notification.data.url
      : "/",
    self.location.origin,
  ).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if ("focus" in client) {
        await client.navigate(target);
        return client.focus();
      }
    }
    return self.clients.openWindow(target);
  })());
});
