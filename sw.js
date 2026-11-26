/* Service worker: guarda la app para abrirla sin conexión. El temario no pasa por aquí: vive en IndexedDB. */
const VERSION = 'derecho-uned-v0.1.2';
const SHELL = ['./', 'index.html', 'app.css', 'manifest.webmanifest', 'js/db.js', 'js/core.js', 'js/app.js', 'js/study.js', 'js/practice.js', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  // Paquetes cifrados: siempre de la red (la app los guarda en IndexedDB).
  if (url.pathname.includes('/packs/')) return;
  // Páginas: primero la red; sin conexión, la app guardada.
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(r => { if (r.ok && url.pathname.endsWith('/')) caches.open(VERSION).then(c => c.put('./', r.clone())); return r; })
      .catch(() => caches.open(VERSION).then(c => c.match('./').then(h => h || c.match('index.html')))));
    return;
  }
  // Archivos de la app: la copia guardada al momento y actualización en segundo plano.
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(req, { ignoreSearch: true });
    const net = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => null);
    return hit || (await net) || new Response('Sin conexión', { status: 503 });
  }));
});
