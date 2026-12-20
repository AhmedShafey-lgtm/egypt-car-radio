const CACHE_NAME = 'egypt-car-radio-v10';
const APP_SHELL = [
  './',
  './index.html',
  './app.js?v=3.5',
  './maspero.js?v=3.5',
  './maspero-data.js?v=3.5',
  './theme.js?v=3.5',
  './prayer.js?v=3.5',
  './voice.js?v=3.5',
  './assets/adhan.min.js?v=3.5',
  './privacy.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './assets/app.css?v=3.5',
  './assets/fonts.css?v=3.5',
  './assets/lucide.min.js?v=3.5',
  './assets/fonts/cairo-arabic-400-normal.woff2',
  './assets/fonts/cairo-arabic-600-normal.woff2',
  './assets/fonts/cairo-arabic-700-normal.woff2',
  './assets/fonts/cairo-arabic-800-normal.woff2',
  './assets/fonts/cairo-latin-400-normal.woff2',
  './assets/fonts/cairo-latin-600-normal.woff2',
  './assets/fonts/cairo-latin-700-normal.woff2',
  './assets/fonts/cairo-latin-800-normal.woff2'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL.map((u) => new Request(u, { cache: 'reload' })))).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Never intercept cross-origin live radio streams or API requests
  if (url.origin !== self.location.origin) return;

  // Page itself: network first so new versions arrive, cache when offline
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then((res) => {
        const clone = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', clone));
        return res;
      }).catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Static assets: cache first (الملفات تحمل رقم إصدار ?v= فتتجدد مع كل تحديث)
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return res;
      });
    })
  );
});
