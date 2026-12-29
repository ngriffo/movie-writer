/* Short links from Movie Maker and Movie Actor: /c/<id>#<key>.
   What is sent arrives here already scrambled (features/link-code.js). The key is after the #, which no browser sends to a
   server, so it cannot be read here. Readable: only what the link's picture shows (kind, title, day, date, crew call, bar colors).
   Each one is kept as c:<id> {h: hash of the sender's password, u: how many versions, card, box} and deletes itself.
   Storage is Redis over the web (Upstash, added in Vercel). Without it, saving answers 503 and the app sends a long link. */
import {createHash, createHmac, timingSafeEqual} from 'node:crypto';
import {card, can} from './_card.mjs';

const DAY = 86400, BIG = 40000, HOURLY = 120, DAILY = 3000, KINDS = {call:'Call sheet', schedule:'One-line schedule', shots:'Shot list', days:'Day out of days', sides:'Sides'};
const ID = /^([A-Za-z0-9]{8})(?:-\d{1,4})?(\.png)?$/;
const db = () => { const e = process.env, url = e.KV_REST_API_URL || e.UPSTASH_REDIS_REST_URL, key = e.KV_REST_API_TOKEN || e.UPSTASH_REDIS_REST_TOKEN; return url && key ? {url, key} : null; };
async function redis(...list){
  const d = db(); if (!d) throw Error('no storage');
  const r = await fetch(d.url.replace(/\/$/, '') + '/pipeline', {method:'POST', headers:{Authorization:'Bearer ' + d.key}, body:JSON.stringify(list), signal:AbortSignal.timeout(5000)}), v = await r.json().catch(() => null);
  if (!r.ok || !Array.isArray(v) || v.some(x => x.error)) throw Error('storage ' + r.status + ' ' + (Array.isArray(v) ? v.find(x => x.error)?.error : v?.error || '')); // says why in the log, never what was sent
  return v.map(x => x.result);
}
const hash = t => createHash('sha256').update(t).digest('base64url'), same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const json = (status, v) => new Response(JSON.stringify(v), {status, headers:{'Content-Type':'application/json', 'Cache-Control':'no-store', 'Access-Control-Allow-Origin':'*'}}); // the Mac app asks from a page of its own

/* ---------- what the picture shows ---------- */
const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b ? v : null;
const clean = c => c && typeof c === 'object' && Object.hasOwn(KINDS, c.k) ? {k:c.k, t:typeof c.t === 'string' ? [...c.t.replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, 120).join('') : '', n:int(c.n, 1, 9999), of:int(c.of, 1, 9999), d:/^\d{4}-\d\d-\d\d$/.test(c.d) && !isNaN(new Date(c.d + 'T12:00Z')) ? c.d : '', c:int(c.c, 0, 1439), b:/^[a-e]{1,6}$/.test(c.b) ? c.b : ''} : null;
const clock = m => (Math.floor(m / 60) % 12 || 12) + ':' + String(m % 60).padStart(2, '0') + (m < 720 ? ' AM' : ' PM');
const date = d => d ? new Date(d + 'T12:00Z').toLocaleDateString('en-US', {weekday:'long', month:'long', day:'numeric', timeZone:'UTC'}) : '';
const day = c => c.n ? 'Day ' + c.n : '', caption = (c, u) => [c.t || KINDS[c.k], c.k === 'call' ? day(c) : c.t && KINDS[c.k], u > 1 && (c.k === 'call' ? 'new times' : 'updated')].filter(Boolean).join(', ');
const picture = (c, u) => { const time = c.k === 'call' && c.c !== null, title = c.t && can(c.t) ? c.t : KINDS[c.k]; return card({title, right:[day(c) && day(c) + (c.of ? ' of ' + c.of : ''), date(c.d)], small:time ? 'Crew call' : '', big:time ? clock(c.c) : title === KINDS[c.k] && c.k !== 'call' ? '' : KINDS[c.k], time, bars:c.b, tag:u > 1 ? c.k === 'call' ? 'New times' : 'Updated' : ''}); };

/* ---------- opening ---------- */
const esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
function page(status, id, r){
  const c = r?.card, title = c ? caption(c, r.u) : 'Movie Maker', about = !c || c.k === 'call' ? 'Your call time, your scenes and where to go.' : KINDS[c.k], img = 'https://movie-writer.vercel.app' + (c ? '/c/' + id + '-' + r.u + '.png' : '/og-call.png');
  return new Response(`<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#fdfdfb">
<meta name="description" content="${esc(about)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Movie Maker">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(about)}">
<meta property="og:image" content="${img}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" sizes="192x192" href="/app-icons/192.png">
<link rel="apple-touch-icon" href="/app-icons/apple-touch-icon.png">
<link rel="stylesheet" href="/features/links.css">
</head><body>
<header><img src="/app-icons/movie-maker.svg" alt="Movie Maker"><button type="button" id="me" hidden></button></header>
<main tabindex="-1" data-state="${r ? 'here' : status === 404 ? 'gone' : 'wait'}" data-kind="${c ? c.k : ''}" data-box="${r ? r.box : ''}"><noscript>This page needs JavaScript turned on.</noscript></main>
<footer hidden></footer>
<script src="/features/link-code.js"></script>
<script src="/features/links.js"></script>
</body></html>`, {status, headers:{'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'max-age=0, must-revalidate', ...(status === 200 ? {'Vercel-CDN-Cache-Control':'max-age=5'} : {}), 'Referrer-Policy':'no-referrer', 'X-Robots-Tag':'noindex', 'X-Frame-Options':'SAMEORIGIN',
    'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'"}});
}
export async function GET(req){
  const u = new URL(req.url), raw = u.searchParams.get('id') || /^\/c\/([^/]+)$/.exec(u.pathname)?.[1] || '', data = u.searchParams.has('data');
  try {
    if (!raw){ await redis(['SET', 'awake', 1, 'EX', 40 * DAY]); return json(200, {ready:true}); } // once a day, so storage nobody used for a month is not cleared away
    const m = ID.exec(raw); if (!m) return data ? json(404, {}) : page(404, '');
    const r = JSON.parse((await redis(['GET', 'c:' + m[1]]))[0] || 'null');
    if (data) return r ? json(200, {u:r.u, kind:r.card.k, box:r.box}) : json(404, {});
    if (m[2]) return r ? new Response(picture(r.card, r.u), {headers:{'Content-Type':'image/png', 'Cache-Control':'public, max-age=600', 'X-Robots-Tag':'noindex'}}) : new Response('', {status:404});
    return page(r ? 200 : 404, m[1], r);
  } catch (e){ console.error(e.message); return !raw || data ? json(503, {}) : page(503, ''); }
}

/* ---------- saving, and taking down ---------- */
export async function POST(req){
  if (!db()) return json(503, {});
  let b; try { const t = await req.text(); if (t.length > BIG + 2000) return json(413, {}); b = JSON.parse(t); } catch { return json(400, {}); }
  const c = clean(b?.card), gone = b?.gone === true;
  if (!/^[A-Za-z0-9]{8}$/.test(b?.id) || !/^[\w-]{22}$/.test(b?.pw) || !gone && (!c || !/^[\w-]{40,}$/.test(b?.box) || b.box.length > BIG)) return json(400, {});
  try {
    const now = Math.floor(Date.now() / 1000), from = 'n:' + createHmac('sha256', db().key).update(String(req.headers.get('x-real-ip') || '')).digest('base64url').slice(0, 16) + ':' + Math.floor(now / 3600), all = 'all:' + Math.floor(now / DAY);
    const [mine, , total, , had] = await redis(['INCR', from], ['EXPIRE', from, 3600], ['INCR', all], ['EXPIRE', all, DAY], ['GET', 'c:' + b.id]);
    if (mine > HOURLY || total > DAILY) return json(429, {});
    const r = JSON.parse(had || 'null'), h = hash(b.pw); if (r && !same(r.h, h)) return json(403, {});
    if (gone){ await redis(['DEL', 'c:' + b.id]); return json(200, {gone:true}); }
    // kept two weeks past the last shoot day; at least two weeks, at most a year
    const ends = Math.min(Math.max(int(b.ends, 0, 4e9) || 0, now) + 14 * DAY, now + 366 * DAY), v = {h, u:(r?.u || 0) + (r && b.quiet === true ? 0 : 1), card:c, box:b.box};
    await redis(['SET', 'c:' + b.id, JSON.stringify(v), 'EX', ends - now]); return json(200, {u:v.u});
  } catch (e){ console.error(e.message); return json(503, {}); }
}
