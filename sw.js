// Timeboard: salva l'app sul telefono per usarla anche senza rete.
const CACHE = 'timeboard-v7';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Pagina: prova prima la rete (così vedi subito le versioni nuove), con copia salvata se non c'è rete o è lenta.
// Il resto (icone, manifest): copia salvata subito e aggiornamento in background.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (/\/icon-\d+\.png$/.test(new URL(req.url).pathname)) return;   // le icone vanno sempre prese dalla rete, mai dalla copia salvata
  const isPage = req.mode === 'navigate' || /\/(index\.html)?$/.test(new URL(req.url).pathname);

  if (isPage) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const fromCache = () => cache.match('./index.html').then(r => r || cache.match(req, { ignoreSearch: true }));
      try {
        const net = await Promise.race([
          fetch(req.url, { cache: 'no-cache' }),   // niente copia vecchia del browser: chiede sempre al sito se c'è una versione nuova
          new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3000))
        ]);
        if (net && net.ok) { cache.put('./index.html', net.clone()); return net; }
        return (await fromCache()) || net;
      } catch (err) {
        return (await fromCache()) || Response.error();
      }
    })());
    return;
  }

  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => {
      const net = fetch(req.url, { cache: 'no-cache' }).then(r => {
        if (r && r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        return r;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
