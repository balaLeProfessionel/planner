// Service worker : fonctionnement hors ligne + notifications push.
const CACHE = 'planning-v7';
const SHELL = ['/', '/index.html', '/app.js', '/shared.js', '/style.css', '/tokens.css', '/icons.js', '/pages.js', '/admin.js', '/i18n.js', '/theme.js', '/i18n/fr.js', '/i18n/en.js', '/i18n/ar.js', '/i18n/es.js', '/fonts/naskh-arabic.woff2', '/fonts/literata-var.woff2', '/fonts/atkinson-400.woff2', '/fonts/atkinson-700.woff2', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/badge.png', '/icons/apple-touch-icon.png', '/icons/favicon-32.png', '/favicon.ico'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Réseau d'abord (pour avoir la dernière version), cache si hors ligne.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request).then((r) => r || caches.match('/index.html')))
  );
});

self.addEventListener('push', (e) => {
  let msg = {};
  try { msg = e.data ? e.data.json() : {}; } catch { msg = { title: 'Mon Planning', body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(msg.title || 'Mon Planning', {
    body: msg.body || '',
    tag: msg.tag,
    icon: '/icons/icon-192.png',
    badge: '/icons/badge.png',
    data: { url: msg.url || '/#jour' },
    renotify: !!msg.tag,
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/#jour', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) {
      if (new URL(c.url).origin === self.location.origin) {
        c.postMessage({ url });
        return c.focus();
      }
    }
    return self.clients.openWindow(url);
  }));
});
