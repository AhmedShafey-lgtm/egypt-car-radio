/* راديو ومشغل السيارة — عامل الخدمة: يحفظ هيكل التطبيق ليعمل دون اتصال.
 * عند كل إصدار: غيّر VERSION هنا ورقم ‎?v=‎ في index.html معاً. */
const VERSION = '4.1.2';
const CACHE_NAME = 'egypt-car-radio-v14';
const V = '?v=' + VERSION;
const APP_SHELL = [
  './',
  './index.html',
  './app.js' + V,
  './home.js' + V,
  './tv.js' + V,
  './maspero.js' + V,
  './maspero-data.js' + V,
  './theme.js' + V,
  './prayer.js' + V,
  './voice.js' + V,
  './assets/adhan.min.js' + V,
  './assets/icons.js' + V,
  './assets/app.css' + V,
  './assets/fonts.css' + V,
  './privacy.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-192.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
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
  // كل ملف يُحفظ منفرداً: فشل ملف واحد لا يُفشل حفظ الباقي
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => Promise.all(APP_SHELL.map((u) =>
      fetch(new Request(u, { cache: 'reload' })).then((res) => { if (res && res.ok) return cache.put(u, res); }).catch(() => {})
    )))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Never intercept cross-origin live radio streams or API requests
  if (url.origin !== self.location.origin) return;
  // طلبات المدى (ملفات صوتية) تُترك للشبكة
  if (req.headers.has('range')) return;

  // Page itself: network first so new versions arrive, cache when offline
  if (req.mode === 'navigate') {
    const isPrivacy = url.pathname.endsWith('/privacy.html');
    const fallback = isPrivacy ? './privacy.html' : './index.html';
    event.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(fallback, clone));
        }
        return res;
      }).catch(() => caches.match(fallback).then((r) => r || caches.match('./')))
    );
    return;
  }

  // Static assets: cache first (الملفات تحمل رقم إصدار ?v= فتتجدد مع كل تحديث)
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return res;
      }).catch(() => caches.match(req, { ignoreSearch: true }));
    })
  );
});
