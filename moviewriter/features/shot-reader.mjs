/* MOVIE WRITER: read screenshots of a screenplay (an actor's sides, saved from a casting app) into pages of words.
   Loaded only when someone opens pictures. Everything runs on this device; no picture is sent anywhere.
   Finds the sheet of paper inside each screenshot, reads it with scan-reader.mjs, brings zoomed pictures back to
   page size and joins screenshots that show the same lines twice. pdf-import.js then types the lines. */
import {readRaw, tidy, names, distance} from './scan-reader.mjs';
const median = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] ?? 0; };
const CELL = 7.2, LEFT = 108;                                      // a typed character and the action margin on a Letter page

async function picture(file){
  const img = new Image(), url = URL.createObjectURL(file);
  try { img.src = url; await img.decode(); } catch { throw Error('one of the pictures could not be opened'); } finally { setTimeout(() => URL.revokeObjectURL(url), 60000); }
  return img;
}
// the order they were taken: camera numbers when every name has one, else the time on the file, else as chosen
export function inOrder(files){
  const list = [...files], n = list.map(f => /^(?:IMG|DSC|PXL|Screenshot)[_ -]?(\d{3,6})\b/i.exec(f.name)?.[1]);
  if(n.every(Boolean) && new Set(n).size === n.length) return list.sort((a, b) => /(\d{3,6})/.exec(a.name)[1] - /(\d{3,6})/.exec(b.name)[1]);
  const t = list.map(f => f.lastModified); return new Set(t).size === t.length ? list.sort((a, b) => a.lastModified - b.lastModified) : list;
}

/* the sheets of paper in one screenshot: white from top to bottom, with the app's bars and backdrop left out */
export function sheets(d, W, H){
  const lum = (x, y) => d[(y * W + x) * 4 + 1], step = Math.max(1, Math.round(W / 100));
  const runs = (n, white, gap) => { const out = []; let s = -1, miss = 0; for(let i = 0; i <= n; i++){ const w = i < n && white(i, s >= 0); if(w){ if(s < 0) s = i; miss = 0; } else if(s >= 0 && (++miss > gap || i === n)){ out.push([s, i - miss + 1]); s = -1; miss = 0; } } return out; };
  let total = 0, count = 0; for(let y = 0; y < H; y += step * 2) for(let x = 0; x < W; x += step * 2){ total += lum(x, y); count++; }
  const dark = total / count < 100;
  if(!dark) for(const least of [249, 236]){
    // a stamp over a full line leaves little white, but only the backdrop leaves none
    const row = (y, inside) => { let n = 0, all = 0; for(let x = 1; x < W; x += step){ all++; if(lum(x, y) > least) n++; } return n > all * (inside ? .06 : .3); };
    let found = runs(H, row, 2).filter(([a, b]) => b - a > H * .035);
    const body = found.filter(([a, b]) => !(a < H * .02 && b < H * .15) && !(b > H * .98 && a > H * .86));
    if(body.length) found = body;
    const out = found.map(([a, b]) => {
      const cols = runs(W, x => { let n = 0, all = 0; for(let y = a; y < b; y += step){ all++; if(lum(x, y) > least) n++; } return n > all * .4; }, W * .05).sort((p, q) => q[1] - q[0] - p[1] + p[0])[0];
      return cols && cols[1] - cols[0] > W * .4 ? {x: cols[0], y: a, w: cols[1] - cols[0], h: b - a} : null;
    }).filter(Boolean);
    if(out.length && out.reduce((n, s) => n + s.h, 0) > H * .12) return {dark, boxes: out};
  }
  return {dark, boxes: [{x: 0, y: 0, w: W, h: H}]};
}

/* items -> rows, top to bottom */
function rowsOf(items){
  const rows = [];
  for(const it of [...items].sort((a, b) => a.y - b.y || a.x - b.x)){ const r = rows.at(-1); if(r && it.y - r.y < 4) r.items.push(it); else rows.push({y: it.y, items: [it]}); }
  rows.forEach(r => { r.items.sort((a, b) => a.x - b.x); r.x = r.items[0].x; r.text = r.items.map(i => i.s).join(' ').toLowerCase().replace(/[^a-z0-9]/g, ''); });
  return rows;
}
const same = (a, b) => a === b || (Math.max(a.length, b.length) > 4 && distance(a, b) <= Math.max(a.length, b.length) * .25);
/* where the second piece starts inside the first, when both show the same lines */
export function overlap(A, B){
  let best = null;
  for(let o = 0; o < A.length; o++){
    const n = Math.min(A.length - o, B.length); let hit = 0, chars = 0; const dy = [], dx = [];
    for(let i = 0; i < n; i++) if(A[o + i].text && same(A[o + i].text, B[i].text)){ hit++; chars += B[i].text.length; dy.push(A[o + i].y - B[i].y); dx.push(A[o + i].x - B[i].x); }
    if(chars < 18 || hit < n * .7) continue;
    const my = median(dy), mx = median(dx);
    if(dy.filter(v => Math.abs(v - my) < 9).length < hit * .6 || dx.filter(v => Math.abs(v - mx) < 9).length < hit * .6) continue;
    if(!best || chars > best.chars) best = {o, n, dy: my, dx: mx, chars};
  }
  return best;
}
/* where the page's action margin sits in a piece whose sides are cut off */
function margin(rows){
  const starts = rows.map(r => r.x), near = x => rows.filter(r => Math.abs(r.x - x) < 5);
  const head = rows.find(r => /^(INT|EXT)\b/.test(r.items[0].s)); if(head) return head.x;
  const first = [...starts].sort((a, b) => a - b).find(x => near(x).length > 1) ?? Math.min(...starts);
  // speeches only: names stand about twelve characters in from the words under them
  const cue = rows.some((r, i) => rows[i + 1] && Math.abs(rows[i + 1].x - first) < 5 && r.items[0].s === r.items[0].s.toUpperCase() && r.x - first > 6 * CELL && r.x - first < 19 * CELL);
  const long = near(first).some(r => r.items.at(-1).end - r.x > 40 * CELL);
  return cue && !long ? first - 10 * CELL : first;
}

export async function readShots(files, progress){
  const list = inOrder(files), pieces = [];
  for(let n = 0; n < list.length; n++){
    const img = await picture(list[n]), W = img.naturalWidth, H = img.naturalHeight, c = document.createElement('canvas');
    // big photos are looked at small; the reading itself uses the picture
    const k = Math.min(1, 1200 / W); c.width = Math.round(W * k); c.height = Math.round(H * k);
    const g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(img, 0, 0, c.width, c.height);
    const {dark, boxes} = sheets(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height); c.width = c.height = 0;
    boxes.forEach(b => pieces.push({img: n, file: list[n], dark, x: b.x / k, y: b.y / k, w: b.w / k, h: b.h / k, whole: H, wide: W}));
  }
  const doc = {numPages: pieces.length, getPage: async n => {
    const p = pieces[n - 1], img = await picture(p.file);
    return {getViewport: ({scale}) => ({width: 612 * scale, height: 612 * scale * p.h / p.w}), cleanup(){ img.src = ''; },
      render: ({canvasContext: g, canvas}) => { g.drawImage(img, p.x, p.y, p.w, p.h, 0, 0, canvas.width, canvas.height);
        if(p.dark){ g.globalCompositeOperation = 'difference'; g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height); g.globalCompositeOperation = 'source-over'; }
        return {promise: Promise.resolve()}; }};
  }};
  const raw = await readRaw(doc, progress, {plain: true});
  const read = raw.flatMap(p => p.lines.flatMap(l => l.words)).filter(w => /[A-Za-z]{2}/.test(w.s)), poor = read.filter(w => w.c < 70).length / Math.max(1, read.length);

  // the phone's own clock, titles and buttons: the same words at the same height in most pictures
  const spot = new Map(), key = l => l.words.map(w => w.s).join('').replace(/\d+/g, '#').toLowerCase();
  const high = (p, l) => pieces[p].y + (l.b[1] + l.b[3]) / 2 * pieces[p].w / 612;
  const edge = (p, l) => { const y = high(p, l) / pieces[p].whole; return y < .16 || y > .88; };
  raw.forEach((p, n) => p.lines.forEach(l => { if(edge(n, l)){ const id = key(l) + '@' + Math.round(high(n, l) / pieces[n].whole * 60); spot.set(id, (spot.get(id) || new Set()).add(pieces[n].img)); } }));
  raw.forEach((p, n) => { p.lines = p.lines.filter(l => {
    if(!l.words.length) return false;
    const tall = pieces[n].whole / pieces[n].wide > 1.9 && pieces[n].y < pieces[n].whole * .02;
    if(tall && high(n, l) < pieces[n].whole * .055) return false;        // the status bar
    const row = Math.round(high(n, l) / pieces[n].whole * 60);
    return !(edge(n, l) && list.length > 2 && [row - 1, row, row + 1].some(r => (spot.get(key(l) + '@' + r)?.size || 0) >= Math.max(3, list.length * .6)));
  }); });

  // size: a whole sheet is Letter or A4; anything else is measured by its type
  const cells = raw.map(p => median(p.lines.flatMap(l => l.words.filter(w => w.s.length > 3).map(w => (w.x2 - w.x) / (w.s.length - .2)))));
  const zoom = raw.map((p, n) => {
    const shape = pieces[n].h / pieces[n].w, xs = p.lines.filter(l => l.words.length > 2);
    if((Math.abs(shape - 1.294) < .05 || Math.abs(shape - 1.414) < .04) && xs.length && Math.min(...xs.map(l => l.words[0].x)) > 60 && Math.max(...xs.map(l => l.words.at(-1).x2)) < 590) return 1;
    const alike = cells.filter(c => c && Math.abs(c / cells[n] - 1) < .05), c = median(alike); return !c || Math.abs(CELL / c - 1) < .035 ? 1 : CELL / c;
  });
  const pages = [];
  raw.forEach((p, n) => {
    const s = zoom[n], full = s === 1 && pieces[n].w * 1.2 < pieces[n].h;
    // keep the words clear of tidy()'s margins, then put them where the page has them
    const push = full ? 0 : 60, move = w => ({...w, x: w.x * s + push, x2: w.x2 * s + push, y0: w.y0 * s, y1: w.y1 * s});
    const cut = p.lines.filter(l => { const y0 = Math.min(...l.words.map(w => w.y0)), y1 = Math.max(...l.words.map(w => w.y1)); return full || (y0 > 1.5 && y1 < p.h - 1.5); });   // half a line at the edge
    const t = tidy({w: full ? 612 : 612 * s + 160, h: p.h * s, lines: cut.map(l => ({b: l.b.map((v, i) => v * s + (i % 2 ? 0 : push)), words: l.words.map(move)}))});
    if(t.items.length) pages.push({w: 612, h: t.h, items: t.items, full, rows: rowsOf(t.items)});
  });

  // join pictures that share lines
  const out = [];
  for(const p of pages){
    // one picture can hold the end of a sheet and the start of the next, so look a few sheets back
    let last, hit = null;
    for(const q of out.slice(-3).reverse()){ const h = overlap(q.rows, p.rows); if(h && (!hit || h.chars > hit.chars)){ hit = h; last = q; } }
    if(!hit){ out.push(p); continue; }
    if(hit.o + p.rows.length <= last.rows.length) continue;             // nothing new in this one
    const half = hit.n >> 1, seam = []; for(let i = Math.max(0, half - 2); i <= Math.min(hit.n - 1, half + 2); i++) if(same(last.rows[hit.o + i].text, p.rows[i].text)) seam.push(last.rows[hit.o + i].y - p.rows[i].y);
    if(seam.length) hit.dy = median(seam);
    const keep = last.rows.slice(0, hit.o + half), add = p.rows.slice(half);
    add.forEach(r => { r.y += hit.dy; r.x += hit.dx; r.items.forEach(i => { i.y += hit.dy; i.x += hit.dx; i.end += hit.dx; }); });
    last.rows = [...keep, ...add]; last.items = last.rows.flatMap(r => r.items); last.h = Math.max(last.h, p.h + hit.dy); last.full = last.full && p.full && hit.dy < 20;
  }
  out.forEach(p => { if(p.full || !p.rows.length) return; const d = LEFT - margin(p.rows); p.items.forEach(i => { i.x += d; }); });
  // page numbers left between joined sheets
  out.forEach(p => { p.items = p.items.filter(i => !(i.x > 440 && /^\d{1,3}\.$/.test(i.s))); });
  names(out);
  const done = out.map(({w, h, items}) => ({w, h, items}));
  done.scan = done.shots = true; done.poor = poor; return done;
}
