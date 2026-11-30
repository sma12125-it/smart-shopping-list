const VERSION = '2.0.3';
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

let upgrade = false;
self.addEventListener('install', event => {
  upgrade = !!self.registration.active;
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('smart-shopping-list-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
      .then(() => { if (upgrade) reloadOldPages(); }),
  );
});

// Pages from before 2.0.3 (v1 included) cannot reload themselves when this worker takes over, so they
// would keep showing old HTML. On an upgrade each open window is asked, and one that does not answer is
// reloaded once. On a first install the pages came from the network and are current.
// activate runs once per version, so this cannot loop; pages that answer handle the update themselves.
// It runs after activation, not inside waitUntil: the reload's own request waits for activation to finish.
const answers = client => new Promise(resolve => {
  const ch = new MessageChannel();
  ch.port1.onmessage = () => resolve(true);
  client.postMessage('version?', [ch.port2]);
  setTimeout(() => resolve(false), 1500);
});
async function reloadOldPages() {
  const windows = await self.clients.matchAll({ type: 'window' });
  await Promise.all(windows.map(async w => { if ('navigate' in w && !(await answers(w))) await w.navigate(w.url).catch(() => {}); }));
}

self.addEventListener('message', event => {
  if (event.data === 'version?') event.ports[0]?.postMessage(VERSION);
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
