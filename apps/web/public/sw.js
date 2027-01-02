// Trame's notifications (spec 038), what other apps share with it and the page to write on without a
// network (spec 075). It keeps no page of Trame and no answer: online, everything comes from the network.
importScripts('/outbox.js');
const KEPT = 'trame-offline-2';
const ALONE = [
  '/offline.html',
  '/offline.js',
  '/outbox.js',
  '/panda.svg',
  '/favicon.svg',
  '/fonts/gabarito-latin.woff2',
  '/fonts/inter-latin-wght-normal.woff2',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(KEPT).then((c) => c.addAll(ALONE)));
  self.skipWaiting();
});
self.addEventListener('activate', (event) =>
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches
        .keys()
        .then((all) => Promise.all(all.filter((k) => k !== KEPT).map((k) => caches.delete(k)))),
    ]),
  ),
);

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.method === 'POST' && url.pathname === '/share') event.respondWith(receive(request));
  else if (request.method !== 'GET') return;
  else if (request.mode === 'navigate')
    event.respondWith(fetch(request).catch(() => caches.match('/offline.html')));
  else if (ALONE.includes(url.pathname))
    event.respondWith(fetch(request).catch(() => caches.match(url.pathname)));
});

/** Another app shares something: it waits on the device until the person says what to do with it. */
async function receive(request) {
  try {
    const form = await request.formData();
    const words = ['title', 'text', 'url']
      .map((k) => form.get(k))
      .filter((v) => typeof v === 'string' && v);
    await trameOutbox.putShare({
      // The same address often comes twice, in the text and beside it.
      text: words
        .filter((w, n) => !words.some((o, k) => k !== n && o.includes(w) && (o !== w || k < n)))
        .join('\n'),
      files: form.getAll('files').filter((f) => typeof f !== 'string' && f.size),
      at: Date.now(),
    });
  } catch {
    // The page says that nothing came.
  }
  return Response.redirect('/share', 303);
}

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
