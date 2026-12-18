// Service worker for Grok Bot Tesla PWA Test. All paths are relative to the SW scope,
// so it works when served from a subpath such as /grok-bot-tesla-test/.
const CACHE_VERSION = 'v1';
const CACHE_NAME = 'grok-tesla-pwa-' + CACHE_VERSION;
const PRECACHE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((k) => k.startsWith('grok-tesla-pwa-') && k !== CACHE_NAME)
        .map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isHtml(request) {
  return request.mode === 'navigate' ||
    (request.headers.get('accept') || '').includes('text/html');
}

// HTML: network-first (updates show quickly), fall back to cache when offline.
async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const fresh = await fetch(request);
    if (fresh && fresh.ok) cache.put(request, fresh.clone());
    return fresh;
  } catch (err) {
    const cached = (await cache.match(request)) || (await cache.match('./index.html')) || (await cache.match('./'));
    if (cached) return cached;
    throw err;
  }
}

// Assets: cache-first, fall back to network and store the result.
async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;
  const fresh = await fetch(request);
  if (fresh && fresh.ok) cache.put(request, fresh.clone());
  return fresh;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(isHtml(request) ? networkFirst(request) : cacheFirst(request));
});

async function refreshCache() {
  const cache = await caches.open(CACHE_NAME);
  const results = [];
  for (const u of PRECACHE) {
    try {
      const res = await fetch(new Request(u, { cache: 'reload' }));
      if (res.ok) { await cache.put(u, res.clone()); results.push(u + ' ok'); }
      else results.push(u + ' HTTP ' + res.status);
    } catch (e) {
      results.push(u + ' failed (offline?)');
    }
  }
  return results;
}

self.addEventListener('message', (event) => {
  const data = event.data || {};
  const type = typeof data === 'string' ? data : data.type;
  if (type === 'REFRESH_CACHE') {
    event.waitUntil(refreshCache().then((results) => {
      const reply = { type: 'REFRESH_CACHE_DONE', cache: CACHE_NAME, results };
      if (event.ports && event.ports[0]) event.ports[0].postMessage(reply);
      else if (event.source) event.source.postMessage(reply);
    }));
  } else if (type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
