// Pages opened from a Movie Maker link (call, schedule, shots, days): kept on the phone so they open again without signal.
// The newest copy wins when there is one within two seconds. What is in the link itself is never seen here.
const NAME = 'movie-maker-links';
const FILES = ['/features/links.css', '/features/link-code.js', '/features/links.js', '/app-icons/movie-maker.svg', '/fonts/PublicSans-VF.ttf', '/fonts/CormorantInfant-Italic-Latin.woff'];
const page = new URL(self.registration.scope).pathname, KEEP = [page, ...FILES];
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(KEEP)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== self.location.origin || !KEEP.includes(u.pathname)) return;
  e.respondWith((async () => {
    const c = await caches.open(NAME), had = await c.match(u.pathname);
    const net = fetch(e.request).then(r => { if (r.ok) e.waitUntil(c.put(u.pathname, r.clone())); return r; });
    if (!had) return net;
    return Promise.race([net.catch(() => had), new Promise(r => setTimeout(() => r(had), 2000))]);
  })());
});
