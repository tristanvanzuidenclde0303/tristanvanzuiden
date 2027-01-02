/* Second Brain OS service worker. Generated at build time by vite.config.ts — do not edit dist/sw.js. */
const VERSION = '__VERSION__';
const CACHE = `sbos-shell-${VERSION}`;
const SHELL = __ASSETS__;

// Install: cache the app shell. Wait for the user before taking over (see SKIP_WAITING).
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
});

// Activate: remove shells from older versions.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('sbos-shell-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (!event.data) return;
  if (event.data.type === 'SKIP_WAITING') self.skipWaiting();
  // Settings shows which version is installed.
  if (event.data.type === 'GET_VERSION' && event.ports && event.ports[0]) event.ports[0].postMessage({ version: VERSION, files: SHELL.length });
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Personal data is never cached: the API always goes to the network.
  if (url.pathname.startsWith('/api/')) return;

  // Pages: network first, the cached shell when offline.
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('/index.html', { ignoreVary: true }).then((r) => r || Response.error())));
    return;
  }
  // Built assets are content-hashed: cache first. ignoreVary because module
  // scripts send an Origin header that the cached copy (from install) did not.
  event.respondWith(caches.match(request, { ignoreVary: true }).then((cached) => cached || fetch(request)));
});
