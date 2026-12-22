/* MOVIE WRITER feature module: open a screenplay PDF as an editable script
   A PDF holds only words and where they sit on the page. Each line is typed by its column (action, dialogue,
   character...), measured from the file itself because every app uses slightly different margins.
   Page numbers, running headers, (MORE), CONTINUED and margin scene numbers are the page's, not the writer's:
   they are read and left out. The PDF reader (vendor/pdfjs) loads only when a PDF is opened. */
(() => {
const root = typeof window !== 'undefined' ? window : globalThis;
const here = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
const base = here && new URL('../vendor/pdfjs/', here).href;
const SCENE = /^(INT\.?\s*\/\s*EXT|EXT\.?\s*\/\s*INT|I\s*\/\s*E|INT|EXT|EST)\b[\s.:\-–—]/i;
const NUM = /^[A-Z]{0,2}\d{1,4}[A-Z]{0,3}[.)]?$/;
const PAGE_NO = /^(page\s*)?[-–—(]?\s*[A-Z]{0,2}\d{1,4}[A-Z]{0,2}\s*[-–—)]?\.?$/i;
const ROMAN = /^[ivx]{1,5}\.?$/;
const MORE = /^\(?\s*more\s*\)?$/i;
const CONTINUED = /^\(?\s*continued\s*:?\s*\)?\s*:?\s*(\(\d+\))?$/i;
const CONTD = /\s*\(\s*(cont['’]?d\.?|continued|continuing)\s*\)/ig;
const TRANS = /^(?:.*\b(?:CUT|DISSOLVE|FADE|WIPE|IRIS|SMASH|MATCH|JUMP|TIME)\b.*\bTO:?|(?:FADE|IRIS|WIPE) (?:OUT|TO BLACK|TO WHITE)[.:]?|CUT TO BLACK[.:]?|[A-Z' ]+ TO:)$/;
const SHOT = /^(ANGLE ON|ANOTHER ANGLE|CLOSE ON|CLOSE UP|CLOSEUP|CLOSE-UP|C\.U\.|INSERT|REVERSE ANGLE|WIDE ON|WIDER|TIGHT ON)\b/;
const upper = s => s === s.toUpperCase() && /[A-ZÀ-Þ]/.test(s);
const bare = s => s.replace(/\([^)]*\)?/g, '').trim();          // a cue without its (V.O.), (cont'd)
const mode = (list, tol) => {                                    // centre of the busiest cluster
  let best = null, n = 0;
  for(const v of list){ const c = list.filter(o => Math.abs(o - v) <= tol); if(c.length > n){ n = c.length; best = c; } }
  if(!best) return null;
  best.sort((a, b) => a - b); return best[best.length >> 1];
};
const pct = (list, p) => { const s = [...list].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };

/* ---------- words -> lines ---------- */
// items: {s, x, y (down from the top), w, size, f (b/i flags), font}
function lineUp(items){
  const rows = [];
  for(const it of [...items].sort((a, b) => a.y - b.y || a.x - b.x)){
    const row = rows.slice(-4).reverse().find(r => Math.abs(r.y - it.y) <= Math.min(3.5, it.size * .3));
    if(row) row.items.push(it); else rows.push({y: it.y, items: [it]});
  }
  return rows.map(r => segments(r.items, r.y)).filter(r => r.segs.length);
}
// one row -> pieces separated by a wide gap (scene numbers, side by side dialogue)
function segments(items, y){
  items.sort((a, b) => a.x - b.x);
  const segs = []; let cur = null;
  for(const it of items){
    if(!it.s.trim()) continue;
    const cw = it.w / Math.max(1, it.s.length) || it.size * .6;
    // text drawn twice to look bold
    if(cur && cur.last.s === it.s && Math.abs(cur.last.x - it.x) < 1.5){ if(!cur.last.f.includes('b')) cur.pieces.at(-1)[1] = 'b' + cur.last.f; continue; }
    const gap = cur ? it.x - cur.x2 : 0;
    if(!cur || gap > cw * 2.6){ cur = {x: it.x, x2: it.x, pieces: [], size: it.size, font: it.font}; segs.push(cur); }
    else if(gap > cw * .35 && !/\s$/.test(cur.pieces.at(-1)[0]) && !/^\s/.test(it.s)) cur.pieces.push([' '.repeat(Math.max(1, Math.round(gap / cw))), cur.last.f]);
    cur.pieces.push([it.s, it.f]); cur.x2 = Math.max(cur.x2, it.x + it.w); cur.last = it;
  }
  segs.forEach(s => {
    const full = s.pieces.map(p => p[0]).join('');
    s.text = full.trim();
  });
  return {y, segs};
}
const join = (pieces) => {
  let x = ''; const r = [];
  for(const [t, f] of pieces){
    if(f && t){ const l = r.at(-1); if(l && l[1] === x.length && l[2] === f) l[1] += t.length; else r.push([x.length, x.length + t.length, f]); }
    x += t;
  }
  const lead = x.length - x.trimStart().length, end = x.trimEnd().length;
  return {x: x.trim(), r: r.map(([a, b, f]) => [Math.max(0, a - lead), Math.min(end, b) - lead, f]).filter(([a, b]) => b > a)};
};

/* ---------- the page's own furniture ---------- */
function clean(pages){
  const key = s => s.text.replace(/\d+/g, '#').toLowerCase();
  const REV = /\brev(\.|ision|ised)?\b.*\d|^\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}$/i;
  const zone = (l, p) => l.y < 70 ? 't' : l.y > p.h - 58 ? 'b' : '';
  const seen = new Map();
  pages.forEach(p => p.lines.forEach(l => { if(zone(l, p)) l.segs.forEach(s => { const k = key(s); seen.set(k, (seen.get(k) || 0) + 1); }); }));
  const often = Math.max(2, Math.min(4, pages.length * .3));
  pages.forEach(p => {
    p.lines = p.lines.filter(l => {
      const head = l.segs.find(s => SCENE.test(s.text));            // a scene number at the very top is not a page number
      if(zone(l, p)) l.segs = l.segs.filter(s => (head && (s === head || (NUM.test(s.text) && s.x < head.x))) || seen.get(key(s)) < often && !PAGE_NO.test(s.text) && !ROMAN.test(s.text) && !REV.test(s.text));
      const text = l.segs.map(s => s.text).join(' ');
      l.segs = l.segs.filter(s => !/^\*+$/.test(s.text));       // revision marks
      return l.segs.length && !CONTINUED.test(text.replace(/^\S*\d\S*\s+|\s+\S*\d\S*$/g, m => NUM.test(m.trim()) ? '' : m));
    });
    // a page number set a little lower than usual still stands alone at the edge of the page
    for(const at of [0, -1]){
      const l = p.lines.at(at), n = p.lines.at(at ? -2 : 1);
      if(l && n && l.segs.length === 1 && /^\d{1,3}\.?$/.test(l.segs[0].text) && Math.abs(n.y - l.y) > 17 && (l.y < 90 || l.y > p.h - 75) && l.segs[0].x > 250) p.lines.splice(at, 1);
    }
  });
}

/* ---------- title page ---------- */
function isTitle(p, next){
  if(!p || !next || !p.lines.length || p.lines.length > 45) return false;
  if(p.lines.some(l => l.segs.some(s => SCENE.test(s.text)))) return false;
  const text = p.lines.map(l => l.segs.map(s => s.text).join(' ')).join('\n');
  return p.lines[0].y > 140 || /^\s*((written|screenplay|story|teleplay|created)( and \w+)?\s*)?by\b/im.test(text) || p.lines.length < 8;
}
function titleOf(pages, L, R, imp){
  const mid = (L + R) / 2, raw = [], lines = [];
  pages.forEach((p, n) => p.lines.forEach((l, i) => {
    const prev = p.lines[i - 1];
    l.segs.forEach((s, k) => {
      const c = (s.x + s.x2) / 2, centred = Math.abs(c - mid) < 14 || Math.abs(c - p.w / 2) < 8;
      const align = centred ? 'center' : s.x > mid && s.x2 > R - 40 ? 'right' : 'left';
      const gap = !k && prev ? Math.max(0, Math.round((l.y - prev.y) / 12) - 1) : 0;
      raw.push({text: s.text, align, bookmark: '', gap});
      lines.push({s, y: l.y, align, newPage: n > 0 && !i && !k});
    });
  }));
  if(raw.length > 1 && !raw.some(l => l.gap >= 8)){ const k = raw.findIndex((l, i) => i > 0 && l.gap >= 4 && l.align !== 'center'); if(k > 0) raw[k].gap = 8; }
  const title = imp.mapTitlePage(raw.map(l => ({...l})));
  // every line stays where the PDF has it
  let bottom = 72;
  title.importedLines = lines.map(({s, y, align, newPage}) => {
    if(newPage) bottom = 72;
    const size = Math.round(s.size * 10) / 10, top = y - size * .8;
    const styles = f => [f.includes('b') && 'Bold', f.includes('i') && 'Italic'].filter(Boolean).join('+');
    const line = {text: s.text, alignment: align, fontName: s.font || 'Courier', pointSize: size, before: Math.max(0, Math.round((top - bottom) * 10) / 10),
      spans: s.pieces.map(([text, f]) => ({text, font: s.font || 'Courier', size, style: styles(f)}))};
    if(newPage) line.newPage = true;
    bottom = Math.max(bottom, top) + size;
    return line;
  });
  imp.tidyCover(title);
  (title.importedLines || []).forEach((line, i) => {
    const {s, align} = lines[i]; line.alignment = align;
    if(align === 'left') line.leftIn = Math.max(0, s.x / 72);
    if(align === 'right') line.rightIn = Math.min(8.5, s.x2 / 72);
  });
  return title;
}

/* ---------- lines -> screenplay ---------- */
function columns(pages){
  const all = pages.flatMap(p => p.lines), widths = [];
  all.forEach(l => l.segs.forEach(s => { if(s.text.length > 12) widths.push((s.x2 - s.x) / s.text.length); }));
  const cw = widths.length ? pct(widths, .5) : 7.2;
  const gaps = []; pages.forEach(p => p.lines.forEach((l, i) => { const d = i ? l.y - p.lines[i - 1].y : 0; if(d > 6 && d < 20) gaps.push(d); }));
  const lh = mode(gaps, .6) || 12;
  // action margin: the leftmost start many lines share, scene numbers aside
  const starts = all.map(l => { const s = l.segs.length > 1 && NUM.test(l.segs[0].text) ? l.segs[1] : l.segs[0]; return {x: s.x, s}; }).filter(o => !NUM.test(o.s.text));
  const heads = starts.filter(o => SCENE.test(o.s.text)).map(o => o.x);
  let L = heads.length > 2 ? mode(heads, 3) : null;
  if(L == null){ const need = Math.max(2, starts.length * .06); L = [...new Set(starts.map(o => Math.round(o.x)))].sort((a, b) => a - b).find(x => starts.filter(o => Math.abs(o.x - x) <= 3).length >= need) ?? 108; }
  // cue: capitals set well in, with a line right under them that starts further left
  const cues = [], says = [], parens = [];
  pages.forEach(p => p.lines.forEach((l, i) => {
    const s = l.segs[0], n = p.lines[i + 1], prev = p.lines[i - 1];
    if(l.segs.length > 1 || !n || s.x < L + 11 * cw || !upper(bare(s.text)) || n.y - l.y > lh * 1.45 || (prev && l.y - prev.y < lh * 1.45)) return;
    const m = n.segs[0]; if(m.x > s.x - 2 * cw || m.x < L + 3 * cw) return;
    cues.push(s.x); (/^\(/.test(m.text) ? parens : says).push(m.x);
  }));
  const D = mode(says, 3) ?? L + 10 * cw, C = mode(cues, 4) ?? L + 22 * cw;
  const rights = all.filter(l => l.segs.length === 1 && Math.abs(l.segs[0].x - L) < 4).map(l => l.segs[0].x2);
  const R = Math.max(rights.length > 8 ? pct(rights, .97) : 0, L + 55 * cw);
  const dR = pct(all.filter(l => l.segs.length === 1 && Math.abs(l.segs[0].x - D) < 4).map(l => l.segs[0].x2).concat(D + 30 * cw), .97);
  return {cw, lh, L, D, C, R, dR, cues: cues.length};
}

function parse(pages, imp){
  const scan = !!pages.scan, shots = !!pages.shots;
  pages = pages.map(p => ({...p, lines: p.lines || lineUp(p.items)}));
  const roman = new Set(pages.filter(p => p.lines.some(l => (l.y < 70 || l.y > p.h - 58) && l.segs.some(s => ROMAN.test(s.text)))));
  clean(pages);
  const blank = pages.filter(p => !p.lines.length).length;
  if(!pages.some(p => p.lines.length)) throw Error('this PDF is a scan (pictures of pages) and no words could be read from it');
  const first = pages.findIndex(p => p.lines.length);
  const hasTitle = isTitle(pages[first], pages[first + 1]) && (!shots || pages[first].lines.some(l => l.segs.some(s => /\bby:?$/i.test(s.text))));
  let covers = hasTitle ? 1 : 0;
  while(covers && covers < 4 && pages[first + covers + 1] && roman.has(pages[first + covers])) covers++;
  // a scan can carry several cover sheets (title, credits, dedication) before the first scene
  if(covers && scan){ const n = pages.slice(first).findIndex(p => p.lines.some(l => l.segs.some(s => SCENE.test(s.text)))); if(n > 1 && n < 5 && pages.slice(first, first + n).every(p => p.lines.length < 30)) covers = n; }
  const body = pages.slice(first + covers).filter(p => p.lines.length);
  const g = columns(body);
  const before = []; body.forEach(p => p.lines.forEach((l, i) => { if(i && l.segs.some(s => SCENE.test(s.text) && Math.abs(s.x - g.L) < 3)) before.push(Math.round((l.y - p.lines[i - 1].y) / g.lh) - 1); }));
  const sceneRows = before.length > 2 ? mode(before, 0) : 0;
  const {cw, lh, L, D, C, R, dR} = g, mid = (L + R) / 2;
  const blocks = []; let numbered = 0;
  let cur = null;                 // open paragraph {t, pieces, x2, y, right}
  let speech = null;              // cue the next lines belong to
  let more = false, lastCue = '';
  const flush = () => {
    if(!cur) return;
    const {x, r} = join(cur.pieces); const b = {t: cur.t, x, m: cur.m || {}};
    if(r.length){
      // whole-line styling of headings and cues belongs to the format, not the words
      const runs = cur.t === 'scene' || cur.t === 'character' ? r.filter(([a, z]) => z - a < x.length - 1) : r;
      if(runs.length) b.r = runs;
    }
    if(['scene','character','transition'].includes(b.t)){ const u = b.x.toUpperCase(); if(u.length === b.x.length) b.x = u; }
    if(b.x) blocks.push(b);
    cur = null;
  };
  const open = (t, s, y, right, m) => { flush(); cur = {t, pieces: [...s.pieces], x: s.x, x2: s.x2, y, right, m}; };
  // continue a paragraph; a line that stopped short although the next word had room was broken by the writer
  const add = (s, y) => {
    const word = s.text.split(/[\s-]/)[0].length * cw, prev = cur.pieces.at(-1);
    const hard = !scan && cur.x2 + cw + word < cur.right - 2.5 * cw && cur.t !== 'scene' && cur.t !== 'parenthetical' && y > cur.y;
    const text = cur.pieces.map(p => p[0]).join('').trimEnd();
    const glue = hard ? '\n' : /[^\s-]-$/.test(text) || /\S\/$/.test(text) ? '' : ' ';
    prev[0] = prev[0].trimEnd(); const next = s.pieces.map(p => [...p]); next[0][0] = next[0][0].trimStart();
    if(glue) cur.pieces.push([glue, prev[1] && prev[1] === next[0][1] ? prev[1] : '']);
    cur.pieces.push(...next); cur.x2 = s.x2; cur.y = y;
  };
  const cueText = s => s.text.replace(CONTD, '').trim().toUpperCase();
  const speechLine = (s, y, near) => {
    if(/^\(/.test(s.text) && !/^\([^)]*\)\s*[^\s)]/.test(s.text) && (cur?.t !== 'dialogue' || s.x > speech.d + 2 * cw || speech.loose)) open('parenthetical', s, y, dR);
    else if(cur?.t === 'parenthetical' && !/\)\s*$/.test(cur.pieces.map(p => p[0]).join(''))) add(s, y);
    else if(cur?.t === 'dialogue' && near) add(s, y);
    else open('dialogue', s, y, speech.right);
  };

  body.forEach((p, pi) => {
    let prevY = null;
    for(let i = 0; i < p.lines.length; i++){
      const l = p.lines[i]; let segs = l.segs, sn = '';
      const top = prevY == null, gap = top ? 0 : l.y - prevY, near = !top && gap < lh * 1.45;
      // scene number in the margin, on either or both sides
      if(segs.length > 1 && NUM.test(segs[0].text) && segs[0].x < L - cw && Math.abs(segs[1].x - L) < 4 * cw){ sn = segs[0].text; segs = segs.slice(1); }
      else if(segs.length === 1 && segs[0].x < L - 1.5 * cw){
        const m = /^([A-Z]{0,2}\d{1,4}[A-Z]{0,3}[.)]?)\s+(?=\S)/.exec(segs[0].text);
        if(m && m[1].length < 7){ sn = m[1]; const s = segs[0], cut = s.pieces.map(q => q[0]).join(''); const at = cut.indexOf(m[0]) + m[0].length;
          let skip = at; const pieces = []; for(const [t, f] of s.pieces){ if(skip >= t.length){ skip -= t.length; continue; } pieces.push([t.slice(skip), f]); skip = 0; }
          segs = [{...s, x: L, pieces, text: s.text.slice(m[0].length)}]; }
      }
      const lastSeg = segs.at(-1);
      if(segs.length > 1 && NUM.test(lastSeg.text) && lastSeg.x > R - 4 * cw && (sn || SCENE.test(segs[0].text))){ sn = sn || lastSeg.text; segs = segs.slice(0, -1); }
      if(segs.length === 1 && NUM.test(segs[0].text) && (segs[0].x < L - 2 * cw || segs[0].x > R + cw)) continue;
      sn = sn.replace(/[.)]$/, '');

      // two people talking at once
      if(segs.length === 2 && segs.every(s => upper(bare(s.text)) && !SCENE.test(s.text)) && segs[0].x > L + 2 * cw && p.lines[i + 1] && p.lines[i + 1].y - l.y < lh * 1.45){
        const group = [l]; let j = i + 1;
        while(j < p.lines.length && p.lines[j].y - p.lines[j - 1].y < lh * 1.45) group.push(p.lines[j++]);
        const spans = group.flatMap(q => q.segs.map(s => [s.x, s.x2])).sort((a, b) => a[0] - b[0]);
        let end = spans[0][1], gutter = null, best = 0;
        for(const [a, b] of spans){ if(a - end > best && a > segs[0].x && end < segs[1].x2){ best = a - end; gutter = (a + end) / 2; } end = Math.max(end, b); }
        if(gutter && gutter < segs[1].x){
          [0, 1].forEach(side => {
            const rows = group.map(q => ({y: q.y, s: q.segs.find(s => (s.x > gutter) === !!side)})).filter(q => q.s);
            const xs = rows.slice(1).map(q => q.s), right = Math.max(...xs.map(s => s.x2), 0), d = Math.min(...xs.filter(s => !/^\(/.test(s.text)).map(s => s.x));
            open('character', rows[0].s, rows[0].y, R, side ? {dual: true} : undefined); flush();
            speech = {d, right, loose: true}; let py = rows[0].y;
            rows.slice(1).forEach(q => { speechLine(q.s, q.y, q.y - py < lh * 1.45); py = q.y; });
            flush();
          });
          speech = null; lastCue = ''; prevY = p.lines[j - 1].y; i = j - 1; continue;
        }
      }
      // anything else is one line; put the wide gaps back as spaces
      let s = segs[0];
      if(segs.length > 1) s = segs.slice(1).reduce((a, b) => ({...a, pieces: [...a.pieces, [' '.repeat(Math.max(1, Math.round((b.x - a.x2) / cw))), ''], ...b.pieces], x2: b.x2, text: a.text + ' ' + b.text}), s);
      const text = s.text, off = s.x - L, next = p.lines[i + 1], tight = next && next.y - l.y < lh * 1.45;
      if(MORE.test(text) && s.x > D){ more = true; prevY = l.y; continue; }

      const atL = Math.abs(off) < 2.5 * cw;
      const nx = next?.segs[0].x;
      // a page that opens with a bare (CONT'D): the same speech goes on
      if(top && speech && s.x > D && !text.replace(CONTD, '').trim()){ more = false; if(cur) cur.carry = true; prevY = l.y; continue; }
      const cueish = !near && !SCENE.test(text) && upper(bare(text)) && off > 11 * cw && (tight || (next && next.y - l.y < lh * 2.45 && Math.abs(s.x - C) < cw && (Math.abs(nx - D) < cw || (nx > D && /^\(/.test(next.segs[0].text))))) && !/:$/.test(text) &&
        (Math.abs(s.x - C) < 1.6 * cw || (nx >= D - 1.5 * cw && nx < s.x && (Math.abs(nx - D) < 1.5 * cw || /^\(/.test(next.segs[0].text))));
      if(cueish){
        const name = cueText(s);
        // the same speech carried over a page break
        if(top && more && name === lastCue){ more = false; speech = {d: D, right: dR}; if(cur) cur.carry = true; prevY = l.y; continue; }
        open('character', s, l.y, R); flush();
        speech = {d: D, right: dR}; lastCue = name; more = false;
      }
      // a second paragraph in the same speech
      else if(speech && !near && !top && gap < lh * 2.45 && ((Math.abs(s.x - D) < cw && cur?.t === 'dialogue') || (!cur && blocks.at(-1)?.t === 'character' && (Math.abs(s.x - D) < cw || /^\(/.test(text))))){
        if(cur){ cur.pieces.push(['\n\n', ''], ...s.pieces.map(q => [...q])); cur.x2 = s.x2; cur.y = l.y; } else speechLine(s, l.y, false);
      }
      else if(top && cur?.t === 'dialogue' && speech && Math.abs(s.x - D) < cw) add(s, cur.y);
      else if(speech && off > 3 * cw && s.x < C + 2 * cw && !(top && !more && !(cur && /^[a-z]/.test(text))) && (near || top || cur?.carry)){
        speechLine(s, l.y, near || top || cur?.carry); if(cur) cur.carry = false;
      }
      else {
        const wasSpeech = speech; speech = null;
        const rows = Math.round(gap / lh) - 1;
        if(atL && (SCENE.test(text) || (sn && upper(bare(text) || text)) ||
          (sceneRows > 1 && rows === sceneRows && !tight && upper(text) && /[A-Z]{2}/.test(text) && !TRANS.test(text) && !/^(FADE|THE END|END\b)/.test(text)))){
          open('scene', s, l.y, R, sn ? {sn} : undefined); if(sn) numbered++;
        }
        else if(cur?.t === 'scene' && near && upper(text) && Math.abs(s.x - cur.x) < 2 * cw && cur.x2 + (text.split(' ')[0].length + 1) * cw > cur.right - 3 * cw) add(s, l.y);
        else if(upper(text) && TRANS.test(text) && !/^FADE IN/.test(text)) open('transition', s, l.y, R);
        else if(!atL && off > 25 * cw && upper(text) && /:$/.test(text)) open('transition', s, l.y, R);
        else {
          const centred = !atL && Math.abs((s.x + s.x2) / 2 - mid) < 2.5 * cw, align = centred ? 'center' : !atL && s.x2 > R - 2 * cw && off > 20 * cw ? 'right' : '';
          const same = cur?.t === 'action' && (cur.m?.align || '') === align;
          // a paragraph split by the page break: the last line was full, or the sentence runs on
          const runsOn = top && same && !align && !wasSpeech && (/^[a-z]/.test(text) || (!/[.!?:"”)]$/.test(cur.pieces.map(q => q[0]).join('').trim()) && !upper(text)));
          if(same && (near || runsOn)) add(s, runsOn ? cur.y : l.y);
          else if(atL && !tight && upper(text) && SHOT.test(text)) open('shot', s, l.y, R);
          else open('action', s, l.y, R, align ? {align} : undefined);
        }
      }
      prevY = l.y;
    }
  });
  flush();
  blocks.forEach(b => {
    if(b.t === 'parenthetical'){ if(!b.x.startsWith('(')) b.x = '(' + b.x; if(!b.x.endsWith(')')) b.x += ')'; }
    if(/^FADE IN[.:]?$/i.test(b.x)) b.x = 'FADE IN:';
    if(!Object.keys(b.m).length) delete b.m;
  });
  const scenes = blocks.filter(b => b.t === 'scene').length, cues = blocks.filter(b => b.t === 'character').length;
  if(!scenes && cues < (shots ? 1 : 3)) throw Error('this PDF does not look like a screenplay');
  const title = hasTitle ? titleOf(pages.slice(first, first + covers), L, R, imp) : {title:'', credit:'', author:'', source:'', date:'', contact:''};
  if(scan && hasTitle && !title.author){
    const words = pages.slice(first, first + covers).flatMap(p => p.lines.map(l => l.segs.map(s => s.text).join(' '))), at = words.findIndex(w => /\bby:?$/i.test(w));
    if(at >= 0 && words[at + 1]){ title.author = words[at + 1]; title.credit = (/^by/i.test(words[at]) && /^(written|screenplay|story)/i.test(words[at - 1] || '') ? words[at - 1] + ' ' : '') + words[at]; title.contact = ''; }
  }
  const warnings = blank > 1 ? [blank + ' pages had no text to read'] : [];
  // page settings measured from the PDF, so pages break close to where they did
  // (some apps hang (MORE) below the last line instead of giving it a line of its own)
  const span = p => Math.round((p.lines.at(-1).y - p.lines[0].y) / lh) + 1, isMore = p => MORE.test(p.lines.at(-1).segs[0].text);
  const plain = body.filter(p => !isMore(p)).map(span), broken = body.filter(isMore).map(span);
  const rowsOf = plain.length > 3 ? pct(plain, .97) : Math.max(...body.map(span)), hang = broken.length > 1 && Math.max(...broken) > rowsOf;
  const layout = {app: 'PDF', lines: body.length < 4 ? Math.max(54, Math.min(62, rowsOf)) : Math.max(48, Math.min(62, rowsOf))};
  if(hang) layout.hang = true;
  if(sceneRows) layout.space = {scene: Math.max(1, Math.min(3, sceneRows))};
  layout.width = {action: Math.min(75, Math.max(55, Math.round((R - L) / cw))), dialogue: Math.min(45, Math.max(30, Math.round((dR - D) / cw)))};
  return {title, blocks, extra: {layout}, warnings, stats: {images: 0, notes: 0, runs: blocks.reduce((n, b) => n + (b.r?.length || 0), 0), bookmarks: 0}, format: 'PDF', pdf: {pages: body.length, numbered, ...g}};
}

/* ---------- reading the file ---------- */
async function pagesOf(bytes, progress){
  const pdfjs = await import(base + 'pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.mjs';
  const task = pdfjs.getDocument({data: bytes.slice(), isEvalSupported: false, fontExtraProperties: true, cMapUrl: base + 'cmaps/', cMapPacked: true, standardFontDataUrl: base + 'standard_fonts/', wasmUrl: base + 'wasm/'});
  try {
    const doc = await task.promise, out = [];
    for(let n = 1; n <= doc.numPages; n++){
      const page = await doc.getPage(n), view = page.getViewport({scale: 1});
      const [content] = await Promise.all([page.getTextContent(), page.getOperatorList()]);
      const fonts = {};
      const fontOf = id => fonts[id] ??= (() => { try { const f = page.commonObjs.get(id), name = String(f.name || '').replace(/^[A-Z]{6}\+/, '');
        return {name: name.replace(/[-,].*$/, '').replace(/PS(MT)?$|MT$/, ''), f: (f.bold || /bold|black|heavy/i.test(name) ? 'b' : '') + (f.italic || /ital|obliq/i.test(name) ? 'i' : '')}; } catch { return {name: '', f: ''}; } })();
      const items = [];
      for(const it of content.items){
        if(typeof it.str !== 'string' || !it.str) continue;
        const [a, b] = pdfjs.Util.transform(view.transform, it.transform);
        if(Math.abs(b) > Math.abs(a) * .1) continue;               // watermarks set at an angle
        const [x, y] = view.convertToViewportPoint(it.transform[4], it.transform[5]), font = fontOf(it.fontName);
        items.push({s: it.str.replace(/\u00a0/g, ' '), x, y, w: it.width, size: Math.hypot(it.transform[2], it.transform[3]) || 12, f: font.f, font: font.name});
      }
      out.push({w: view.width, h: view.height, items}); page.cleanup();
    }
    // pictures of pages: read the words off them (a site's stamp on every page does not count as text)
    const empty = out.filter(p => p.items.reduce((n, i) => n + i.s.trim().length, 0) < 90).length;
    if(empty > out.length * .6 && !root.MW?.NATIVE){
      let reader; try { reader = await import(new URL('scan-reader.mjs', here).href); } catch { throw Error('the scan reader could not load. Check your connection and try again'); }
      const pages = await reader.readScan(doc, progress); pages.scan = true; return pages;
    }
    return out;
  } catch(err){
    if(err?.name === 'PasswordException') throw Error('this PDF is locked with a password');
    if(err?.name === 'InvalidPDFException') throw Error('this PDF is damaged');
    throw err;
  } finally { await task.destroy(); }
}
async function read(bytes){
  let shown = 0;
  const progress = (n, all) => { if(n && n < all && Date.now() - shown < 700) return; shown = Date.now(); root.MW.toast(n ? `Reading scan: page ${n} of ${all}…` : 'This PDF is a scan. Reading the pages…', 60000); };
  const pages = await pagesOf(bytes, progress), res = parse(pages, root.MW.importer);
  if(pages.scan){ res.pdf.scan = true; res.warnings.push('Read from a scan, so check the spelling'); }
  return res;
}
// pictures of pages, such as screenshots of an actor's sides
async function readShots(files){
  let reader; try { reader = await import(new URL('shot-reader.mjs', here).href); } catch { throw Error('the reader could not load. Check your connection and try again'); }
  const say = n => root.MW.toast(n ? `Reading picture ${n} of ${files.length}…` : files.length > 1 ? 'Reading the pictures…' : 'Reading the picture…', 60000);
  const pages = await reader.readShots(files, n => say(Math.min(n, files.length)));
  if(!pages.length) throw Error('no words could be read');
  let res; try { res = parse(pages, root.MW.importer); } catch(err){ throw Error(err.message.replace('this PDF does', 'the pictures do')); }
  res.format = 'Screenshots'; res.shots = pages.poor > .065 ? 'hard' : 'ok'; delete res.extra.layout;
  res.warnings.push('Read from pictures, so check the words'); return res;
}
const API = {parse, pagesOf, read, readShots};
if(typeof module !== 'undefined' && module.exports) module.exports = API;
else if(root.MW) root.MW.pdfImport = API;
})();
