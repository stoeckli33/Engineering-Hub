const scope = new URL(self.registration.scope);
const cacheName = `engineering-hub-shell-v1:${scope.pathname}`;
const shell = new URL('index.html', scope).href;
const assetPrefix = new URL('assets/', scope).pathname;

async function storeShell() {
  const response = await fetch(shell, { cache: 'reload' });
  if (!response.ok) throw new Error('App-Shell fehlt.');
  const html = await response.clone().text();
  const assets = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"?#]+)"/g)].map(([, path]) => new URL(path, scope).href);
  const cache = await caches.open(cacheName);
  await cache.addAll([...new Set(assets)]);
  await cache.put(shell, response);
}

self.addEventListener('install', (event) => {
  event.waitUntil(storeShell().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.origin) return;
  if (request.mode === 'navigate' && (url.pathname === scope.pathname || url.href === shell)) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(shell, response.clone()).catch(() => {});
        return response;
      } catch {
        return (await cache.match(shell)) ?? Response.error();
      }
    })());
  } else if (url.pathname.startsWith(assetPrefix)) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      const saved = await cache.match(request);
      if (saved) return saved;
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone()).catch(() => {});
      return response;
    })());
  }
});
