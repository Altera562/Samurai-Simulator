const V = 'samurai-v3', FILES = ['./', 'index.html', 'manifest.webmanifest', 'main.js', 'physics.js', 'cut.js', 'scenes.js',
  'icon-192.png', 'icon-512.png', 'maskable-512.png', 'apple-touch-icon.png'];
addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES))); self.skipWaiting(); });
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== V).map(n => caches.delete(n)))).then(() => clients.claim())));
// Network first so updates show up; falls back to cache offline.
addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
});
