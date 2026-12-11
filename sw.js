const CACHE_PREFIX = 'wealth-pwa-' + encodeURIComponent(new URL(self.registration.scope).pathname) + ':';
const CACHE_NAME = CACHE_PREFIX + 'v2.2-stage6-r14';
const CORE_ASSETS = [
  './', './index.html', './assets/wealth.js?v=2.2-stage6-r14',
  './assets/wealth.css?v=2.2-stage6-r14', './manifest.json?v=2.2-stage6-r14',
  './icon-192.png?v=2.2-stage6-r14', './icon-512.png?v=2.2-stage6-r14',
  './apple-touch-icon.png?v=2.2-stage6-r14'
];
const urls = new Set(CORE_ASSETS.map(asset => new URL(asset, self.registration.scope).href));
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache =>
    cache.addAll(CORE_ASSETS.map(asset => new Request(new URL(asset, self.registration.scope), { cache: 'reload' })))
  ));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME) await caches.delete(key);
      if (/^wealth-pwa-v\d[\w.-]*$/.test(key)) {
        const legacy = await caches.open(key);
        const requests = await legacy.keys();
        if (requests.length && requests.every(request => request.url.startsWith(self.registration.scope))) {
          await caches.delete(key);
        }
      }
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (!urls.has(req.url) && (req.mode !== 'navigate' || !req.url.startsWith(self.registration.scope))) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    return await cache.match(req.mode === 'navigate' ? './index.html' : req) || fetch(req);
  })());
});
