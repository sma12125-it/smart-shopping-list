const VERSION = '2.0.1';
const CACHE = `smart-shopping-list-${VERSION}`;
const ASSETS = [
  './',
  'index.html',
  'styles.css',
  'manifest.webmanifest',
  'src/amount.js',
  'src/app.js',
  'src/ask.js',
  'src/catalog.js',
  'src/chart.js',
  'src/dishes.js',
  'src/due.js',
  'src/fmt.js',
  'src/history.js',
  'src/inline.js',
  'src/layer.js',
  'src/listx.js',
  'src/money.js',
  'src/motion.js',
  'src/num.js',
  'src/pager.js',
  'src/parse.js',
  'src/rewind.js',
  'src/share.js',
  'src/sheets.js',
  'src/side.js',
  'src/store.js',
  'src/suggest.js',
  'src/sync.js',
  'src/tray.js',
  'src/undo.js',
  'src/voice.js',
  'src/water.js',
  'src/week.js',
  'src/weekly.js',
  'vendor/qrcodegen.js',
  'fonts/Vazirmatn.woff2',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('smart-shopping-list-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request, { ignoreSearch: request.mode === 'navigate' })
      ?? (request.mode === 'navigate' ? await cache.match('index.html') : undefined);
    if (hit) return hit;
    const res = await fetch(request);
    if (res.ok) cache.put(request, res.clone());
    return res;
  })());
});
