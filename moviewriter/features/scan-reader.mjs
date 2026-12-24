/* MOVIE WRITER: read a scanned screenplay (pictures of pages) into words and places.
   Loaded only when someone opens a scan. Everything runs on this computer; no page is sent anywhere.
   vendor/tesseract finds the words. This file straightens each page, lines the pages up with each other and
   drops specks, punch holes and (CONTINUED) lines, then pdf-import.js types the lines like any other PDF. */
const vendor = new URL('../vendor/tesseract/', import.meta.url).href;
const median = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] ?? 0; };
const straight = s => s.replace(/[‘’`´]/g, "'").replace(/[“”„]/g, '"').replace(/''/g, '"').replace(/[®©™°]/g, '').replace(/—|–-|-–|-~|~-/g, '--').replace(/–/g, '-').replace(/…/g, '...');

export function distance(a, b){
  let row = Array.from({length: b.length + 1}, (_, i) => i);
  for(let i = 1; i <= a.length; i++){
    const next = [i];
    for(let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    row = next;
  }
  return row[b.length];
}

/* dust: tiny dark dots with nothing beside them (the dot of an i has its stem) */
function dust(ctx, W, H){
  const img = ctx.getImageData(0, 0, W, H), px = new Uint32Array(img.data.buffer), d = img.data, dark = i => d[i * 4 + 1] < 150;
  const stack = new Int32Array(64);
  for(let y = 1; y < H - 1; y++) for(let x = 1, i = y * W + 1; x < W - 1; x++, i++){
    if(!dark(i) || dark(i - 1) || dark(i - W)) continue;
    let n = 1, at = 0; stack[0] = i;
    while(at < n && n < 18){
      const c = stack[at++], cx = c % W; if(cx < 1 || cx > W - 2 || c < W || c >= W * (H - 1)) continue;
      for(const o of [c - 1, c + 1, c - W, c + W, c - W - 1, c - W + 1, c + W - 1, c + W + 1]) if(dark(o) && !stack.subarray(0, n).includes(o)) stack[n++] = o;
    }
    if(n >= 18) continue;
    let alone = true;
    for(let v = Math.max(0, y - 9); alone && v < Math.min(H, y + 14); v++) for(let u = Math.max(0, x - 11); u < Math.min(W, x + 12); u++){ const o = v * W + u; if(dark(o) && !stack.subarray(0, n).includes(o)){ alone = false; break; } }
    if(alone) for(let k = 0; k < n; k++) px[stack[k]] = 0xffffffff;
  }
  ctx.putImageData(img, 0, 0);
}

/* lines of words -> straightened pieces of text */
export function tidy(page){
  const lines = page.lines.filter(l => l.words.length);
  const widths = lines.flatMap(l => l.words.filter(w => w.s.length > 3).map(w => (w.x2 - w.x) / (w.s.length - .2)));
  const cw = median(widths) || 7.2;
  const slope = median(lines.filter(l => l.b[2] - l.b[0] > 120).map(l => (l.b[3] - l.b[1]) / (l.b[2] - l.b[0])));
  const items = [];
  for(const l of lines){
    const y0 = (l.b[1] + l.b[3]) / 2, x0 = (l.b[0] + l.b[2]) / 2;
    let words = l.words.map(w => ({...w, s: /^[—–]$/.test(w.s) && w.x2 - w.x < 1.4 * cw ? '-' : straight(w.s)})).filter(w => w.s.trim());
    // marks in the margins, and specks standing on their own
    if(words.length > 1 && words[0].x < 108 && /^[Il|]$/.test(words[0].s) && /^(INT|EXT)/.test(words[1].s)) words[0].s = '1';
    words = words.filter((w, i) => {
      if(!i && w.x < 108 && w.x2 > 46 && /^[A-F]{0,2}\d{1,3}[A-F]{0,2}$/.test(w.s) && (w.c === 99 || /^[A-Z]{3}/.test(words[1]?.s || ''))) return true;   // scene number
      if(words.length === 1 && w.s.length < 5 && /[^A-Za-z0-9.()'!?-]/.test(w.s)) return false;
      if(w.x2 < 46 || w.x > page.w - 22) return false;
      const near = Math.min(i ? w.x - words[i - 1].x2 : 99, i < words.length - 1 ? words[i + 1].x - w.x2 : 99) < 2.6 * cw;
      if(/^[*]+$/.test(w.s)) return false;
      if(!/[A-Za-z0-9]/.test(w.s)) return near && /^(--+|-|\.{2,}|&|"|\/|\(|\)|\|)$/.test(w.s);
      if(near) return true;
      return w.c >= 40 && !(w.s.length < 3 && /[a-z]/.test(w.s) && w.c < 85);
    });
    let part = null;
    words.forEach((w, i) => {
      if(w.s === '|' || w.s === 'l' || (w.s === '1' && /^[a-z']/.test(words[i + 1]?.s || ''))) w.s = 'I';
      if(/^1[?!]$/.test(w.s) && /^[a-z]/.test(words[i - 1]?.s || '')) w.s = 'I' + w.s[1];
      w.s = w.s.replace(/^1i?(?=(s|n|f|t|ts|nto|t's|sn't)[.,?!;:]*$)/, 'i').replace(/^\.(?=[a-z])/, '').replace(/^[1l|](?=['](m|ll|d|ve|M|LL|D|VE)\b)/, 'I');
      const x = w.x + slope * ((w.y0 + w.y1) / 2 - page.h / 2), y = y0 + slope * ((w.x + w.x2) / 2 - x0) - slope * ((w.x + w.x2) / 2 - page.w / 2);
      const heading = part && /[A-Z)]$/.test(part.s) && /^[A-Z]{3}/.test(w.s) && /^(\S+ )?(INT|EXT)\b/.test(part.s);
      if(part && !(part.end < 112 && /^[A-F]{0,2}\d{1,3}[A-F]{0,2}$/.test(part.s)) && w.x - part.end < (heading ? 6 : 3.4) * cw){
        // a dash in a heading too faint to read still leaves its gap
        const lost = heading && w.x - part.end > 2.4 * cw;
        part.s += (lost ? ' - ' : ' ') + w.s; part.w = x + w.x2 - w.x - part.x; part.end = w.x2; }
      else items.push(part = {s: w.s, x, y, w: w.x2 - w.x, end: w.x2, size: 12, f: '', font: 'Courier'});
    });
  }
  return {w: page.w, h: page.h, cw, items: items.map(fix).filter(Boolean)};
}
/* the usual misreadings in the words a screenplay is built from */
function fix(it){
  let s = it.s.trim().replace(/^\W+(?=(INT|EXT)\.)/, '').replace(/^([^a-z]*\))['"]$/, '$1').replace(/\(V\.0\./, '(V.O.').replace(/\(0\.S\./, '(O.S.').replace(/^[.,:;'"~_=-]\s+(?=[A-Z])/, '').replace(/\s+[.,:;'~_=|]$/, '');
  s = s.replace(/^(\S{1,4}\s+)?[1Il|]NT\s*[.,:;]?\s+(?=[A-Z])/, (m, n = '') => (/^\d|^[A-Z]\d/.test(n) || !n ? n : '') + 'INT. ')
       .replace(/^(\S{1,4}\s+)?EX[TI1]\s*[.,:;]?\s+(?=[A-Z])/, (m, n = '') => (/^\d|^[A-Z]\d/.test(n) || !n ? n : '') + 'EXT. ');
  s = s.replace(/([A-Za-z])"(?=[sS]\b)/g, "$1'");
  if(/^(\S{1,4} )?(INT|EXT)\./.test(s)) s = s.replace(/ -- /g, ' - ');
  const letters = s.replace(/[^A-Za-z]/g, '').toUpperCase();
  if(letters.length > 6 && letters.length < 12 && s === s.toUpperCase() && distance(letters, 'CONTINUED') <= 2) return null;
  if(/^[({\[]?\s*M[O0Q]RE\s*[)}\]]?$/.test(s)) s = '(MORE)';
  s = s.replace(/[({\[]\s*C[O0]NT\s*['".,]?\s*[D0O]\s*[.]?\s*[)}\]]/g, "(CONT'D)");
  if(s === s.toUpperCase()) s = s.replace(/\(([O0])(\.?)\s?[S8](\.?)\)$/, '(O$2S$3)').replace(/\(V(\.?)\s?[O0]+(\.?)\)$/, '(V$1O$2)');
  return s ? {...it, s} : null;
}
/* sheets shift in the scanner: move each page so its columns sit where the other pages have them */
function align(pages){
  const starts = pages.map(p => p.items.map(i => i.x));
  const shift = pages.map(() => 0);
  for(let round = 0; round < 3; round++){
    const seen = new Float32Array(800);
    starts.forEach((s, n) => s.forEach(x => { const k = Math.round(x + shift[n]); if(k > 1 && k < 798) seen[k]++; }));
    const soft = seen.map((v, i) => v + .6 * ((seen[i - 1] || 0) + (seen[i + 1] || 0)) + .2 * ((seen[i - 2] || 0) + (seen[i + 2] || 0)));
    starts.forEach((s, n) => {
      if(s.length < 6) return;
      let best = -1;
      for(let d = -30; d <= 30; d += .5){ const v = s.reduce((t, x) => t + Math.sqrt(soft[Math.round(x + d)] || 0), 0) - Math.abs(d) * .01; if(v > best){ best = v; shift[n] = d; } }
    });
  }
  pages.forEach((p, n) => p.items.forEach(i => { i.x += shift[n]; }));
}
/* a name misread once or twice is put right from the times it was read well */
export function names(pages){
  const isName = s => s === s.toUpperCase() && /^[A-Z][A-Z .'#&\d-]{2,28}$/.test(s);
  const bare = s => s.replace(/\s*\(.*$/, '').trim(), count = new Map();
  pages.forEach(p => p.items.forEach(i => { const n = bare(i.s); if(i.x > 200 && isName(n)) count.set(n, (count.get(n) || 0) + 1); }));
  const good = [...count].filter(([, n]) => n > 4).map(([n]) => n);
  pages.forEach(p => p.items.forEach(i => {
    const n = bare(i.s); if(i.x <= 200 || n.length < 4 || (count.get(n) || 0) > 2 || n !== n.toUpperCase()) return;
    const digits = s => s.replace(/\D/g, '');
    const hit = good.find(g => g !== n && Math.abs(g.length - n.length) < 2 && distance(g, n) === 1 && digits(g) === digits(n) && count.get(g) > 4 * (count.get(n) || 1));
    if(hit) i.s = hit + i.s.slice(n.length);
  }));
}

/* one digit alone in the margin is easily passed over: look again beside each scene heading */
async function sceneNumbers(w, ctx, page, k){
  const small = document.createElement('canvas'), g = small.getContext('2d'); let turned = false;
  try {
    for(const l of page.lines){
      const head = l.words.find(q => q.x > 46);
      if(!head || !/^[\W_]?([I1l|]NT|EXT)\b/.test(head.s)) continue;
const beside = page.lines.flatMap(o => o.words.filter(q => q !== head && q.x2 > 46 && q.x2 < head.x && Math.abs(q.y1 - head.y1) < 6));
      const read = beside.find(q => /^[A-F]{0,2}\d{1,3}[A-F]{0,2}$/.test(q.s)); if(read){ read.c = 99; continue; }
      const x0 = Math.round(48 / k), y0 = Math.max(0, Math.round((head.y0 - 3) / k)), W = Math.round((head.x - 7) / k) - x0, H = Math.round((head.y1 - head.y0 + 6) / k);
      if(W < 20 || H < 10) continue;
      const d = ctx.getImageData(x0, y0, W, H).data; let a = W, b = -1, t = H, u = -1;
      for(let y = 0; y < H; y++) for(let x = 0; x < W; x++) if(d[(y * W + x) * 4 + 1] < 140){ a = Math.min(a, x); b = Math.max(b, x); t = Math.min(t, y); u = Math.max(u, y); }
      if(b < 0 || u - t < 5 / k || b - a > 40 / k) continue;
      small.width = (b - a + 41) * 2; small.height = (u - t + 41) * 2; g.fillStyle = '#fff'; g.fillRect(0, 0, small.width, small.height);
      g.drawImage(ctx.canvas, x0 + a, y0 + t, b - a + 1, u - t + 1, 40, 40, (b - a + 1) * 2, (u - t + 1) * 2);
      if(!turned){ await w.setParameters({tessedit_pageseg_mode: '7', tessedit_char_whitelist: '0123456789ABCDEF'}); turned = true; }
      const {data} = await w.recognize(small, {}, {text: true}), n = data.text.trim();
      if(/^([A-F]{0,2}\d{1,3}[A-F]{0,2})$/.test(n)) beside.forEach(q => { q.s = ''; });
      if(/^([A-F]{0,2}\d{1,3}[A-F]{0,2})$/.test(n)) l.words = [{s: n, c: 99, x: (x0 + a) * k, x2: (x0 + b) * k, y0: head.y0, y1: head.y1}, ...l.words.slice(l.words.indexOf(head))];
    }
  } finally { if(turned) await w.setParameters({tessedit_pageseg_mode: '4', tessedit_char_whitelist: ''}); }
}

export function clean(raw){
  const pages = raw.map(tidy);
  align(pages); names(pages);
  return pages;
}

/* doc is an open pdf.js document. progress(done, total) after every page */
export const readScan = async (doc, progress) => clean(await readRaw(doc, progress));
// plain: pictures that are not whole pages, so there is no margin to look for scene numbers in
export async function readRaw(doc, progress, {plain} = {}){
  const {default: T} = await import(vendor + 'tesseract.esm.min.js');
  const phone = Math.min(screen.width, screen.height) < 700, cores = navigator.hardwareConcurrency || 4;
  const count = Math.min(doc.numPages, phone ? 2 : Math.max(2, Math.min(6, cores - 2)));
  const words = await fetch(vendor + 'eng.traineddata.gz').then(r => r.arrayBuffer()), raw = Array(doc.numPages), workers = []; // read here and handed over: in the Mac app the reader can't open it itself
  let next = 1, done = 0;
  try {
    // the first worker fetches the reader, the rest find it already there
    const start = async () => {
      const w = await T.createWorker([{code: 'eng', data: new Uint8Array(words)}], 1, {workerPath: vendor + 'worker.min.js', corePath: vendor + 'tesseract-core-simd-lstm.js', workerBlobURL: false, cacheMethod: 'none', errorHandler: () => {}});
      workers.push(w); await w.setParameters({tessedit_pageseg_mode: '4', user_defined_dpi: '200'}); return w;
    };
    progress?.(0, doc.numPages);
    const run = async w => {
      const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', {willReadFrequently: true});
      while(next <= doc.numPages){
        const n = next++, page = await doc.getPage(n), size = page.getViewport({scale: 1}), view = page.getViewport({scale: 1700 / size.width});
        canvas.width = Math.round(view.width); canvas.height = Math.round(view.height);
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({canvasContext: ctx, canvas, viewport: view}).promise; page.cleanup();
        dust(ctx, canvas.width, canvas.height);
        const {data} = await w.recognize(canvas, {}, {blocks: true, text: false}), k = 612 / canvas.width;
        raw[n - 1] = {w: 612, h: canvas.height * k, lines: (data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines.map(l => ({
          b: [l.baseline.x0 * k, l.baseline.y0 * k, l.baseline.x1 * k, l.baseline.y1 * k],
          words: l.words.map(q => ({s: q.text, c: q.confidence, x: q.bbox.x0 * k, x2: q.bbox.x1 * k, y0: q.bbox.y0 * k, y1: q.bbox.y1 * k}))
        }))))};
        if(!plain) await sceneNumbers(w, ctx, raw[n - 1], k);
        progress?.(++done, doc.numPages);
      }
      canvas.width = canvas.height = 0;
    };
    const first = await start();
    await Promise.all([run(first), ...Array.from({length: count - 1}, async () => run(await start()))]);
  } finally { workers.forEach(w => w.terminate()); }
  return raw;
}
