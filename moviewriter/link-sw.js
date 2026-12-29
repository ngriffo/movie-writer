// Pages opened from a Movie Maker link (call, schedule, shots, days, and short links, /c/): kept on the phone so they open again
// without signal. The newest copy wins when there is one within two seconds. The key to a short link is never seen here.
const NAME = 'movie-maker-links', SHORT = /^\/c\/([A-Za-z0-9]{8})(-\d+)?$/;
const FILES = ['/features/links.css', '/features/link-code.js', '/features/links.js', '/app-icons/movie-maker.svg', '/fonts/PublicSans-VF.ttf', '/fonts/CormorantInfant-Italic-Latin.woff'];
const page = new URL(self.registration.scope).pathname, KEEP = page === '/c/' ? FILES : [page, ...FILES];
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(KEEP)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
async function keep(c, at, r){
  if (r.ok) await c.put(at, r); else if (SHORT.test(at) && r.status === 404) await c.delete(at); // taken down
  const old = (await c.keys()).map(q => new URL(q.url).pathname).filter(x => SHORT.test(x)); for (const x of old.slice(0, Math.max(0, old.length - 40))) if (x !== at) await c.delete(x);
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), id = SHORT.exec(u.pathname)?.[1], at = id ? '/c/' + id : u.pathname; if (e.request.method !== 'GET' || u.origin !== self.location.origin || !id && !KEEP.includes(at)) return;
  e.respondWith((async () => {
    const c = await caches.open(NAME), had = await c.match(at);
    const net = fetch(e.request).then(r => { e.waitUntil(keep(c, at, r.clone())); return had && r.status > 499 ? had : r; });
    if (!had) return net;
    return Promise.race([net.catch(() => had), new Promise(r => setTimeout(() => r(had), 2000))]);
  })());
});
