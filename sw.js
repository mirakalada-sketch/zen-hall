const CACHE_NAME = 'zen-hall-v3.0.0';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/storage.js',
  './js/audio.js',
  './js/presence.js',
  './js/hall.js',
  './js/breath.js',
  './js/timer.js',
  './js/app.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './assets/figures/teacher.png',
  './assets/figures/peer_female.png',
  './assets/figures/peer_male.png',
  './assets/figures/peer_earth.png',
  './assets/figures/self_avatar.png',
  './assets/figures/self_female.png',
  './assets/figures/cushion_empty.png',
  './audio/ambient/birds.mp3',
  './audio/ambient/stream.mp3',
  './audio/ambient/wind.mp3',
  './audio/ambient/rain.mp3',
  './audio/ambient/bowl.mp3',
  './audio/voice/qizhi_1.mp3',
  './audio/voice/qizhi_2.mp3',
  './audio/voice/qizhi_3.mp3',
  './audio/voice/qizhi_4.mp3',
  './audio/voice/qizhi_5.mp3',
  './audio/voice/qizhi_6.mp3',
  './audio/voice/qizhi_7.mp3',
  './audio/voice/breath_inhale.mp3',
  './audio/voice/breath_inhale_slow.mp3',
  './audio/voice/breath_inhale_deep.mp3',
  './audio/voice/breath_inhale_topup.mp3',
  './audio/voice/breath_hold.mp3',
  './audio/voice/breath_hold_short.mp3',
  './audio/voice/breath_exhale.mp3',
  './audio/voice/breath_exhale_long.mp3',
  './audio/voice/breath_rest.mp3',
  './audio/voice/breath_closing.mp3'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS))
  );
  self.skipWaiting();
});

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

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never cache real-time presence API requests
  if (url.pathname.startsWith('/api/') || url.pathname.includes('/api/hall')) {
    return;
  }

  // Only handle same-origin static requests
  if (url.origin !== self.location.origin) return;

  const isCodeOrDoc =
    request.mode === 'navigate' ||
    /\.(html|css|js|json)$/i.test(url.pathname) ||
    url.pathname.endsWith('/');

  if (isCodeOrDoc) {
    // Network-first with HTTP revalidation so PWA upgrades cleanly, with instant offline cache fallback
    event.respondWith(
      fetch(request, { cache: 'no-cache' })
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then((cached) => {
            if (cached) return cached;
            if (request.mode === 'navigate') return caches.match('./index.html');
            return new Response('', { status: 503, statusText: 'Offline' });
          })
        )
    );
    return;
  }

  // Cache-first for heavy immutable media assets (3D PNG sprites & voice MP3s)
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => new Response('', { status: 503, statusText: 'Offline' }));
    })
  );
});
