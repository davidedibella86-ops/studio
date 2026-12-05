/* Studio eCampus - funzionamento offline.
   I file dell'app vengono serviti subito dalla memoria del telefono e aggiornati in sottofondo:
   dopo aver pubblicato una nuova versione basta aprire l'app due volte. */
const CACHE = 'studio-ecampus-v3';
const FILE = ['./', 'index.html', 'style.css', 'app.js', 'labs.js', 'lib/pdf.iife.js', 'lib/pdf.worker.iife.js',
  'manifest.webmanifest', 'icon.svg', 'icone/icona-192.png', 'icone/icona-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const key = u.pathname.endsWith('/') ? './' : e.request;
    const vecchio = await c.match(key, { ignoreSearch: true });
    const nuovo = fetch(e.request).then(r => { if (r.ok) c.put(key, r.clone()); return r; }).catch(() => vecchio || Response.error());
    return vecchio || nuovo;
  }));
});
