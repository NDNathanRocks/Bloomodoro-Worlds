// Keeps the app shell available, so the website opens fast and works offline.
// Live room data always comes from the network.
const CACHE = 'bloom-v25';
const SHELL = ['/', '/index.html', '/css/app.css', '/css/shell.css', '/js/look.js', '/js/shell.js', '/js/main.js', '/js/world.js', '/js/vendor/three/three.module.min.js', '/js/vendor/three/OrbitControls.js', '/js/themes.js', '/js/social.js', '/js/arcade.js', '/js/names.js', '/js/vendor/qrcode.js', '/js/net.js', '/js/live.js', '/js/audio.js', '/js/room.js', '/js/loot.js', '/js/eggs.js', '/js/nest.js', '/js/demo.js', '/js/offline.js', '/js/native.js', '/js/loading.js', '/js/progression.js', '/js/moderation.js', '/fonts/fraunces.woff2', '/fonts/rounded-500.woff2', '/fonts/rounded-700.woff2', '/fonts/rounded-800.woff2', '/manifest.webmanifest', '/icons/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.startsWith('/api') || u.pathname.startsWith('/socket.io')) return;
  if (u.origin === location.origin) {
    // network first, so updates show up; cache as a fallback when offline
    e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('/index.html'))));
  } else if (u.hostname.endsWith('gstatic.com') || u.hostname === 'fonts.googleapis.com') {
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res; })));
  }
});

// Alerts: a round ended, someone paused, a friend nudged you.
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(d.title || 'Bloomodoro Worlds', {
    body: d.body || '', icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', tag: 'bloomodoro', renotify: true,
    data: { url: typeof d.url === 'string' && d.url.startsWith('/') ? d.url : '/' },
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/', self.location.origin).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if (c.url.startsWith(self.location.origin)) { c.navigate(url); return c.focus(); }
    return clients.openWindow(url);
  }));
});
