/* Chapter Practice — Service Worker
   Strategy:
   - App shell (html/css/js/icons/manifest): cache-first, falls back to network,
     and refreshes the cache in the background (stale-while-revalidate).
   - Firebase / Google / font / any cross-origin request: network-only
     (never cached — auth & live data must always be fresh).
   - Navigation requests fall back to the cached index.html when offline.
*/

const CACHE_NAME = 'vm-practice-v1';
const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './script.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-512-maskable.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(
        names.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;

  // Only handle GET requests.
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Never intercept cross-origin requests (Firebase Auth/Firestore, Google
  // Fonts, gstatic, etc.) — always go straight to the network so auth and
  // live data stay correct.
  if (url.origin !== self.location.origin) {
    return;
  }

  // Navigation requests: try network first, fall back to cached shell so the
  // app still opens (offline / poor network) and shows the last-cached UI.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Same-origin static assets: stale-while-revalidate.
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
