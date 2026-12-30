// Football Play Designer service worker.
// Pages: network-first (fresh every time you're online, cached copy if offline or the network is slow).
// Other files: served from cache and refreshed in the background.
const VERSION = 'v14-2026-12-30-film-block-save';
const PREFIX = 'pd-root-';
const CACHE = PREFIX + VERSION;
const BASE = new URL('./', self.location).pathname;
// only answer for files that sit directly in this folder (the root app must not grab /play-designer/ and vice versa)
const mine = u => u.origin === self.location.origin && u.pathname.startsWith(BASE) && !u.pathname.slice(BASE.length).includes('/');
const ASSETS = ['./', './index.html', './manifest.webmanifest', './apple-touch-icon.png', './icon-192.png', './icon-512.png', './icon-512-maskable.png', './qr.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(ASSETS.map(a => c.add(new Request(a, { cache: 'reload' })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
    const cl = await self.clients.matchAll({ type: 'window' });
    // Pages from the old cache-first versions (v1-v6) can't show the update notice, so reload them once into this version.
    const fromOld = PREFIX === 'play-designer-' && keys.some(k => /^play-designer-v[1-6]-/.test(k));
    cl.forEach(c => { if (fromOld && c.navigate) c.navigate(c.url).catch(() => c.postMessage({ type: 'pd-updated', version: VERSION })); else c.postMessage({ type: 'pd-updated', version: VERSION }); });
  })());
});
self.addEventListener('message', e => { if (e.data === 'version' && e.source) e.source.postMessage({ type: 'pd-version', version: VERSION }); });
const isPage = req => req.mode === 'navigate' || /\/(index\.html)?$/.test(new URL(req.url).pathname);
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || !mine(new URL(req.url))) return;
  if (isPage(req)) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const net = fetch(req, { cache: 'no-cache' }).then(res => { if (res && res.ok) cache.put('./index.html', res.clone()); return res; });
      const cached = await cache.match('./index.html');
      if (!cached) return net.catch(() => Response.error());
      const timeout = new Promise(r => setTimeout(() => r(null), 3500));
      try { const res = await Promise.race([net, timeout]); return res || cached; } catch (_) { return cached; }
    })());
    return;
  }
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    const net = fetch(req).then(res => { if (res && res.ok && res.type === 'basic') cache.put(req, res.clone()); return res; });
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net.catch(() => Response.error());
  })());
});
