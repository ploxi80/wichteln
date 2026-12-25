const CACHE_NAME = 'wichtel-v7';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './icon.png',
  './music.mp3',
  './js/wakelock.js',
  './js/audio.js',
  './js/graphics.js',
  './js/game.js',
  './js/auth.js',
  './js/app.js'
];

// Installation: Cache all app assets for instant & offline playback
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

// Activation: Remove outdated caches immediately
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Fetch: Cache-first for local assets, network with cache fallback for everything else
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).catch(() => caches.match('./index.html'));
    })
  );
});
