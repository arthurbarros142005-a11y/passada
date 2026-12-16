// Service worker: guarda o app no aparelho para funcionar sem internet.
// Ao publicar uma versão nova, mude CACHE para forçar a atualização.
importScripts('./audio-list.js');
const CACHE = 'passada-v2.1.0';
const ASSETS = [
  './', './index.html', './styles.css', './app.js', './logic.js', './manifest.webmanifest', './audio-list.js',
  './fonts/archivo-latin.woff2',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
  ...self.AUDIO_FILES.map((f) => `./audio/${f}`),
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('./index.html').then((r) => r || fetch(req)));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((r) => r || fetch(req).catch(() => new Response('', { status: 404 }))));
});
