const prefix = 'filefree:' + self.registration.scope + ':';
const cacheName = prefix + '__REVISION__';
const assets = ["__ASSETS__"];
const index = new URL('index.html', self.registration.scope).href;
const known = new Set(assets.map(asset => new URL(asset, self.registration.scope).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(
    [...known].map(url => new Request(url, { cache: 'reload' })),
  )));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await Promise.all((await caches.keys())
      .filter(key => key.startsWith(prefix) && key !== cacheName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { url, method, mode } = event.request;
  const address = new URL(url);
  const home = address.origin + address.pathname === index ||
    address.origin + address.pathname === self.registration.scope;
  if (method !== 'GET' || (!known.has(url) && !(mode === 'navigate' && home))) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(mode === 'navigate' && home ? index : url) ?? fetch(event.request);
  })());
});
