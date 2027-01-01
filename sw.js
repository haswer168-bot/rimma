// Держит сам плеер в кэше, чтобы он открывался без интернета. Музыку не трогает: она лежит в IndexedDB.
const V = 'rimma-9';
const F = ['./', 'index.html', 'style.css', 'p2p.js', 'store.js', 'sync.js', 'sources.js', 'player.js', 'disc.js', 'ext.js', 'artists.js', 'look.js', 'yt.js', 'albums.js', 'bg.js', 'spotify.js', 'wave.js', 'offline.js', 'eq.js', 'ui.js', 'manifest.json', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  'fonts/dela-gothic-one-cyrillic-400-normal.woff2', 'fonts/dela-gothic-one-latin-400-normal.woff2', 'fonts/golos-text-cyrillic-wght-normal.woff2', 'fonts/golos-text-latin-wght-normal.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(F)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => /^(tonarm|rimma)-/.test(x) && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(V).then(async c => {
    const have = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok && r.status === 200) c.put(e.request, r.clone()); return r; });
    if (have) { net.catch(() => {}); return have; }   // сразу из кэша, обновление подтянется к следующему запуску
    return net;
  }));
});
