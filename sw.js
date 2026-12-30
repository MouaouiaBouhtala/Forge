// Keeps FORGE working without internet. Own files: newest first, stored copy when offline. Map tiles are never stored.
const CACHE = 'forge-1798590367', FILES = ["./", "css/app.css", "icon-192.png", "icon-512.png", "index.html", "js/app.js", "js/data.js", "js/demos.js", "js/figure.js", "js/icons.js", "js/logic.js", "js/logo.js", "js/run.js", "js/store.js", "js/ui.js", "js/views.js", "manifest.webmanifest"], LIB = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(async c => { await c.addAll(FILES); await c.add(LIB).catch(() => {}); }).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('forge-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  const keep = r => { if (r.ok || r.type === 'opaque') { const c = r.clone(); caches.open(CACHE).then(q => q.put(e.request, c)); } return r; };
  if (u.origin === location.origin) e.respondWith(fetch(e.request).then(keep).catch(() => caches.match(e.request, { ignoreSearch: true })));
  else if (/cdnjs|fonts\.(googleapis|gstatic)/.test(u.host)) e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(keep)));
});
