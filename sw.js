/* MindForge service worker — generated at build time. */
const VERSION = 'cacd87acee9d';
const CACHE = 'mindforge-' + VERSION;
const PRECACHE = ["./","./assets/inter-latin-var-Dx4kXJAl.woff2","./assets/bricolage-latin-var-C5Lc8Qmc.woff2","./assets/index-BiW3lud0.js","./icons/apple-touch-icon.png","./icons/favicon-32.png","./icons/icon-192.png","./icons/icon-512.png","./icons/icon.svg","./icons/maskable-512.png","./manifest.webmanifest","./splash/splash-1125x2436.png","./splash/splash-1170x2532.png","./splash/splash-1179x2556.png","./splash/splash-1206x2622.png","./splash/splash-1284x2778.png","./splash/splash-1290x2796.png","./splash/splash-1320x2868.png","./splash/splash-750x1334.png","./splash/splash-828x1792.png"];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('mindforge-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // never intercept cloud-sync traffic
  if (url.pathname.endsWith('/version.json')) { e.respondWith(fetch(req, { cache: 'no-store' }).catch(() => caches.match(req))); return; }
  // App shell: network-first for navigations so updates arrive quickly, cache fallback offline.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('./', copy)); return res; })
        .catch(() => caches.match('./').then((r) => r || caches.match('index.html')))
    );
    return;
  }
  // Hashed assets: cache-first.
  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }))
  );
});
