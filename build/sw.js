const prefix = 'filefree:' + self.registration.scope + ':';
const cacheName = prefix + '__REVISION__';
const assets = ["__ASSETS__"];
const optional = new Set(["__OPTIONAL__"].map(asset => new URL(asset, self.registration.scope).href));
const known = new Set(assets.map(asset => new URL(asset, self.registration.scope).href));
const directories = new Map([...known].filter(url => url.endsWith('/index.html'))
  .map(url => [url.slice(0, -'index.html'.length), url]));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(
    [...known].filter(url => !optional.has(url)).map(url => new Request(url, { cache: 'reload' })),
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
  const clean = address.origin + address.pathname;
  const directory = clean.endsWith('/') ? clean : clean + '/';
  const route = mode === 'navigate' ? directories.get(directory) ??
    (clean.endsWith('/index.html') && known.has(clean) ? clean : undefined) : undefined;
  if (method !== 'GET' || (!known.has(url) && !route)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(route ?? url);
    if (cached) return cached;
    const fresh = await fetch(event.request);
    if (fresh.ok && optional.has(url)) {
      try { await cache.put(url, fresh.clone()); } catch { /* Cache storage may be full. */ }
    }
    return fresh;
  })());
});
