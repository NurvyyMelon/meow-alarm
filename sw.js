const CACHE_NAME = 'meow-alarm-v2.1.0';
const PRECACHE = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './alarm-logic.js',
  './cat-data.js',
  './cat-canvas.js',
  './sound-synth.js',
  './sound-engine.js',
  './native-bridge.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './scenes/scene_cozy_bedroom.png',
  './scenes/scene_tokyo_night.png',
  './scenes/scene_sakura_garden.png',
  './scenes/scene_matcha_cafe.png',
  './scenes/scene_pixel_galaxy.png',
  './scenes/scene_beach_sunrise.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
          }
          return res;
        })
        .catch(() => caches.match('./index.html'));
    }),
  );
});
