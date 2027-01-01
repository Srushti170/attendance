// Keeps the whole app on the phone so it opens without internet.
// Change VERSION whenever any file below changes, or phones keep the old copy.
const VERSION = 'attendance-3';
const FILES = [
  './', 'index.html', 'css/style.css', 'js/app.js', 'js/engine.js', 'js/data.js', 'js/themes.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png',
  'themes/castle/castle.webp', 'themes/castle/mira.webp', 'themes/castle/zubin.webp', 'themes/castle/tove.webp',
  'themes/castle/owl.webp', 'themes/castle/book.webp', 'themes/castle/telescope.webp', 'themes/castle/hourglass.webp',
  'themes/castle/letter.webp', 'themes/castle/key.webp', 'themes/castle/cauldron.webp', 'themes/castle/potion.webp',
  'themes/castle/hat.webp', 'themes/castle/chest.webp', 'themes/castle/candle.webp', 'themes/castle/candleout.webp',
  'themes/cats/biscuit.webp', 'themes/cats/miso.webp', 'themes/cats/mochi.webp', 'themes/cats/pepper.webp',
  'themes/cats/tofu.webp', 'themes/cats/ginger.webp', 'themes/cats/siam.webp', 'themes/cats/shadow.webp',
  'themes/cats/ash.webp', 'themes/cats/patches.webp', 'themes/cats/snow.webp', 'themes/cats/cocoa.webp',
  'themes/cats/lilac.webp', 'themes/cats/paw.webp',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith('attendance-') && n !== VERSION).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== location.origin) return;
  event.respondWith(
    caches.open(VERSION).then(async (cache) => (await cache.match(event.request, { ignoreSearch: true })) || fetch(event.request)),
  );
});
