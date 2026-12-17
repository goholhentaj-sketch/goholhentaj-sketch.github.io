const CACHE_NAME = 'agi-app-shell-v3';
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/styles.css',
  '/fleet.css',
  '/ios.css',
  '/leaflet.css',
  '/leaflet.js',
  '/offline-api.js',
  '/app.js',
  '/offline-map.svg',
  '/agi-app-logo.png',
  '/agi-app-icon.png',
  '/agi-app-icon-180.png'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith('agi-app-shell-') && key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  event.respondWith(
    caches.match(request).then(cached => {
      if (cached) return cached;
      return fetch(request).then(response => {
        if (!response.ok) return response;
        const copy = response.clone();
        const cacheKey = request.mode === 'navigate' ? '/index.html' : request;
        event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.put(cacheKey, copy)));
        return response;
      }).catch(() => request.mode === 'navigate'
        ? caches.match('/index.html')
        : Response.error());
    })
  );
});
