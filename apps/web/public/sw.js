// Trame's notifications (spec 038). It only shows what arrives and opens the right place: it keeps
// no page and answers no request, so Trame always loads from the network.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let notice = {};
  try {
    notice = event.data ? event.data.json() : {};
  } catch {
    // Not ours: shown bare, since a browser requires something to be shown.
  }
  event.waitUntil(
    self.registration.showNotification(notice.title || 'Trame', {
      body: notice.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      data: { path: notice.path || '/' },
      // It stays until it is seen, and each one is kept beside the others (spec 061).
      requireInteraction: true,
      vibrate: [120, 60, 120],
      timestamp: Date.now(),
    }),
  );
  self.navigator.setAppBadge?.().catch(() => undefined);
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  self.navigator.clearAppBadge?.().catch(() => undefined);
  // Only ever a page of Trame, whatever the message says.
  const asked = new URL(event.notification.data?.path || '/', self.location.origin);
  const url = asked.origin === self.location.origin ? asked.href : self.location.origin;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (open) => {
      for (const client of open) {
        try {
          await client.focus();
          await client.navigate(url);
          return;
        } catch {
          // That window cannot be moved: the next one, or a new one.
        }
      }
      await self.clients.openWindow(url);
    }),
  );
});
