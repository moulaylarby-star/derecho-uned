/* Service worker: guarda la app para abrirla sin conexión. El temario no pasa por aquí: vive en IndexedDB. */
const VERSION = 'derecho-uned-v0.1.0';
const SHELL = ['./', 'index.html', 'app.css', 'manifest.webmanifest', 'js/db.js', 'js/core.js', 'js/app.js', 'js/study.js', 'js/practice.js', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // Primero la copia guardada (rápido y sin conexión); en segundo plano se actualiza si hay red.
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await c.match('index.html') : null);
    const net = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => null);
    return hit || (await net) || new Response('Sin conexión', { status: 503 });
  }));
});
