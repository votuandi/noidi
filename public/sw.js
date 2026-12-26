function localUrl(path) {
  if (typeof path === "string" && path.startsWith("/")) {
    try {
      const url = new URL(path, self.location.origin);
      if (url.origin === self.location.origin) return url.href;
    } catch {}
  }
  return self.location.origin + "/library";
}
self.addEventListener("push", (event) => {
  let data;
  try {
    data = event.data?.json();
  } catch {
    return;
  }
  if (!data) return;
  const icon = "/icons/icon-192.png";
  event.waitUntil(
    self.registration.showNotification(data.title || "NóiĐi", {
      body: data.body,
      icon,
      badge: icon,
      tag: data.tag,
      data: { url: data.url },
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = localUrl(event.notification.data?.url);
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then(async (tabs) => {
        const tab = tabs.find((t) => t.url === url);
        return tab ? tab.focus() : self.clients.openWindow(url);
      }),
  );
});
