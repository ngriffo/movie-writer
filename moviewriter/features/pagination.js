/* MOVIE WRITER feature module: pagination
   Industry line-based pagination engine (Courier 12pt, 10 cpi, 6 lpi),
   exact paginated print / PDF, and a full-screen Page View (⌘⇧P). */
(() => {
'use strict';
const MW = window.MW; if(!MW) return;

/* ---------- metrics (mirror core.css) ---------- */
const TOP_IN = 1, LEFT_IN = 1.5, LPI = 6;
// print geometry (sheet rendering); line counts and wrap widths come from the page layout below
const IND = {scene:0, action:0, shot:0, transition:0, character:2.2, parenthetical:1.6, dialogue:1.0, more:2.2};
const WID = {scene:60, action:60, shot:60, transition:60, character:33, parenthetical:20, dialogue:35, more:33};
const LS_CONTD = 'moviewriter.opts.contd', LS_ZOOM = 'moviewriter.pg.zoom';
const getContd = () => localStorage.getItem(LS_CONTD) !== '0';
const CONTD_RE = /\(\s*CONT['’]?D\s*\)|\(\s*CONTINUING\s*\)/i;

/* ---------- page layout ----------
   A script imported from Fade In or Final Draft keeps that file's own page settings
   (MW.state.extra.layout, written by the importer), so its pages break where they did there.
   Everything else uses Final Draft 13's standard template.
     lines      body rows per page (6 lines per inch)
     width      wrap width in characters (10 per inch)
     space      blank rows before each element
     sentences  break dialogue and action only at sentence ends
     hang       (MORE) sits below the last body row and the continued cue above the first,
                so neither costs a body row (Fade In); otherwise both take a row (Final Draft)
     parens     'outside': a parenthetical's brackets sit outside its margins (Fade In)
     more/contd text at a dialogue break ('' = none; Final Draft's More and Continueds) */
const FD13 = {app:'Final Draft', lines:54,
  width:{scene:60, action:60, shot:60, transition:16, character:37, parenthetical:25, dialogue:35},
  space:{scene:2, action:1, shot:1, transition:1, character:1, parenthetical:0, dialogue:0},
  sentences:true, hang:false, parens:'inside', more:'(MORE)', contd:"(CONT'D)"};
function pageLayout(){
  const L = MW.state && MW.state.extra && MW.state.extra.layout;
  if(!L || typeof L !== 'object') return FD13;
  const n = (v, d, lo, hi) => Number.isFinite(+v) && v !== null && v !== '' ? Math.max(lo, Math.min(hi, Math.round(+v))) : d;
  const width = {}, space = {};
  for(const t of Object.keys(FD13.width)){
    width[t] = n(L.width && L.width[t], FD13.width[t], 8, 120);
    space[t] = n(L.space && L.space[t], FD13.space[t], 0, 6);
  }
  return {app: L.app || 'Final Draft', lines: n(L.lines, FD13.lines, 20, 120), width, space, sentences: L.sentences !== false, hang: !!L.hang, parens: L.parens === 'outside' ? 'outside' : 'inside',
    more: typeof L.more === 'string' ? L.more.slice(0, 40) : FD13.more, contd: typeof L.contd === 'string' ? L.contd.slice(0, 40) : FD13.contd};
}
let P = FD13;
const widthOf = t => P.width[t] || P.width.action;
// a sentence ends at . ! ? or … followed by a space, unless the next word starts lower case ("water... so")
const SENT = /(?<=[.!?…]+["'”’)\]]*\s+)(?![a-z])|(?<=\n)/;

/* ---------- wrapping ---------- */
// lines break at spaces and, like Final Draft and Fade In, after a hyphen, slash or ellipsis inside a word
// ("three-|dimensional", "mall/|apartment", "hobos...|deranged"); spaces inside a line are kept as typed ("today...  I")
const HYPHEN = /(?<=[^-\/\s.][-\/]+|[^\s.]\.\.\.|[^\s]…)(?=[^-\/\s.…])/;
function wrap(s, w){
  const out = [];
  String(s).split('\n').forEach(p => {
    p = p.replace(/\s+$/, '');
    if(!p){ out.push(''); return; }
    // words with the spaces before them; a lone dash never starts a line: it stays with the word before it ("something -")
    const words = [];
    p.replace(/( *)([^ ]+)/g, (_, sp, word) => {
      if(/^[-–—]+$/.test(word) && words.length) words[words.length - 1].word += sp + word;
      else words.push({sp, word});
      return '';
    });
    let line = '';
    words.forEach(({sp, word}) => {
      word.split(HYPHEN).forEach((part, k) => {
        const gap = line && !k ? (sp || ' ') : '';
        if(line.length + gap.length + part.length <= w){ line += gap + part; return; }
        if(line){ out.push(line); line = ''; }
        while(part.length > w){ out.push(part.slice(0, w)); part = part.slice(w); }
        line = part;
      });
    });
    out.push(line);
  });
  return out.length ? out : [''];
}
// the source text left after the first n wrapped lines
function restAfter(text, lines, n){
  let at = 0;
  for(let k = 0; k < n; k++){ const i = text.indexOf(lines[k], at); if(i < 0) return lines.slice(n).join(' '); at = i + lines[k].length; }
  return text.slice(at).replace(/^\s+/, '');
}
const wrapCache = new WeakMap();
function wrapBlock(b, t, x){
  const w = widthOf(t), key = t + '\u0000' + w + '\u0000' + x; const c = wrapCache.get(b);
  if(c && c.key === key) return c.lines;
  let lines;
  const inner = t === 'parenthetical' && P.parens === 'outside' && /^\s*\(([\s\S]*)\)\s*$/.exec(x);
  if(inner){
    // Fade In draws a parenthetical's brackets outside its margins: only the words inside wrap
    lines = wrap(inner[1].trim(), w).slice();
    lines[0] = '(' + lines[0]; lines[lines.length - 1] += ')';
  } else lines = wrap(x, w);
  wrapCache.set(b, {key, lines}); return lines;
}
/* split text so the first part fits in maxLines: at the last sentence end that fits when the
   layout breaks at sentences, else at the last line that fits. lineFallback: a fresh page
   that must break somewhere may cut at a line even when breaking at sentences. */
function bestSplit(text, w, maxLines, minFirst, minRest, lineFallback){
  if(maxLines < minFirst) return null;
  // a paragraph splits only if, as printed whole, it has enough lines for both parts (a 3-line paragraph never splits 2/2)
  const whole = wrap(text, w);
  if(whole.length < minFirst + minRest) return null;
  if(P.sentences){
    const segs = text.split(SENT);
    for(let j = segs.length - 1; j >= 1; j--){
      const a = segs.slice(0, j).join('').replace(/\s+$/, ''); if(!a) break;
      const la = wrap(a, w);
      if(la.length > maxLines) continue;
      if(la.length < minFirst) break;
      const b = segs.slice(j).join('').replace(/^\s+/, ''); if(!b) continue;
      const lb = wrap(b, w);
      if(lb.length >= minRest) return {aLines: la, bLines: lb, bText: b};
    }
  }
  if(!P.sentences || lineFallback){
    const L = whole;
    const k = Math.min(maxLines, L.length - minRest);
    if(k >= minFirst){ const bl = L.slice(k); return {aLines: L.slice(0, k), bLines: bl, bText: restAfter(text, L, k)}; }
  }
  return null;
}

/* ---------- the engine ---------- */
function layout(bl, opts = {}){
  P = pageLayout();
  const result=MW.pageLocks?.layout(bl,opts,flowLayout) || MW.referencePages?.layout(bl) || flowLayout(bl,opts);
  for(const page of result.pages) MW.pictures?.arrange(page.rows);
  return result;
}
// spacing carried over from the source file: m.sp = rows before this element when its source
// style differs from its type (Fade In "Normal Text", Final Draft "General"); m.gap = rows of
// blank paragraphs the source had before it; m.keep = how many of those rows move with it to a new page
function spacingOf(b, t){
  let sp = P.space[t] ?? 1, gap = 0, keep = 0;
  const raw = b.dataset && b.dataset.m;
  if(raw && (raw.includes('"sp"') || raw.includes('"gap"'))){
    const m = MW.getMeta(b);
    if(Number.isFinite(m.sp)) sp = Math.max(0, Math.min(6, m.sp));
    if(Number.isFinite(m.gap)) gap = Math.max(0, Math.min(P.lines - 2, m.gap));
    if(Number.isFinite(m.keep)) keep = Math.max(0, Math.min(gap, m.keep));
  }
  return {sp, gap, keep};
}
function flowLayout(bl,opts = {}){
  P = pageLayout();
  const LINES = P.lines;
  const els = bl.map(b => {
    const t = MW.TYPES.includes(b.dataset.t) ? b.dataset.t : 'action';
    let x = MW.textOf(b); if(MW.UPPER.has(t)) x = x.toUpperCase();
    return {t, x, b, ...spacingOf(b, t)};
  });
  const pages = [], pageOf = new Map();
  let cur = null, y = 0;
  const newPage = first => { cur = {n: pages.length + 1, rows: [], first: first || null}; pages.push(cur); y = 0; };
  newPage();
  const srcOf = new Map(), seek = new Map();
  els.forEach(e => srcOf.set(e.b, e.x));
  const put = (t, text, b, frac, extra) => {
    if(!cur.first && b) cur.first = {b, frac: frac || 0};
    if(b && !pageOf.has(b)) pageOf.set(b, cur.n);
    const r = {y, t, text}; if(b) r.b = b; if(extra) Object.assign(r, extra);
    if(b && text && srcOf.has(b)){
      const at = srcOf.get(b).indexOf(text, seek.get(b) || 0);
      if(at >= 0){ r.o = at; seek.set(b, at + text.length); }
    }
    cur.rows.push(r); y++;
  };
  const putLines = it => it.lines.forEach((ln, k) => put(it.t, ln, it.b, it.total ? (it.off + k) / it.total : 0));
  const nonEmpty = k => { while(k < els.length && !els[k].x.trim()) k++; return k; };
  // rows a dialogue break costs: the (MORE) line and the repeated cue, unless they hang in the margins
  const breakCost = P.hang || !P.more ? 0 : 1;

  function groupItems(i){
    const items = []; let j = i + 1, blank = 0;
    for(; j < els.length && (els[j].t === 'parenthetical' || els[j].t === 'dialogue'); j++){
      const x = els[j];
      // blank paragraphs inside a speech are blank rows
      if(!x.x.trim()){ blank += x.sp + x.gap + 1; continue; }
      let lines = wrapBlock(x.b, x.t, x.x);
      const pre = blank + x.sp + x.gap; blank = 0;
      if(pre) lines = Array(pre).fill('').concat(lines);
      items.push({t: x.t, b: x.b, text: x.x, lines, off: 0, total: lines.length});
    }
    return {items, end: j};
  }
  // can the unit starting at k begin on this page if the cursor were at yy?
  function fitsNext(k, yy){
    k = nonEmpty(k); const e = els[k]; if(!e || e.t === 'scene') return true;
    const sp = e.sp + e.gap;
    if(e.t === 'character'){
      const {items} = groupItems(k);
      if(yy + sp + 1 + items.reduce((a, it) => a + it.lines.length, 0) <= LINES) return true;
      const avail = LINES - yy - sp - 1 - breakCost;
      return avail >= 1 && !!splitDialogue(items, avail, false);
    }
    const lines = wrapBlock(e.b, e.t, e.x);
    if(yy + sp + lines.length <= LINES) return true;
    return e.t === 'action' && !!bestSplit(e.x, widthOf('action'), LINES - yy - sp, 2, 2, false);
  }

  // a new page for an element that did not fit: blank keep-with-next paragraphs come along
  const pushPage = (e, sp) => { newPage(); y = e ? e.keep : 0; return y ? e.sp : sp; };
  function placeFlow(e, sp, splittable, extra){
    const w = widthOf(e.t);
    let text = e.x, lines = wrapBlock(e.b, e.t, e.x), off = 0; const total = lines.length;
    for(let guard = 0; guard < 500; guard++){
      const s = y ? sp : 0;
      if(y + s + lines.length <= LINES){ y += s; lines.forEach((ln, k) => put(e.t, ln, e.b, (off + k) / total, k === 0 && off === 0 ? extra : null)); return; }
      const avail = LINES - y - s;
      const r = splittable && avail >= 2 ? bestSplit(text, w, avail, 2, 2, y === 0) : null;
      if(r){
        y += s; r.aLines.forEach((ln, k) => put(e.t, ln, e.b, (off + k) / total, k === 0 && off === 0 ? extra : null));
        off += r.aLines.length; newPage({b: e.b, frac: off / total});
        text = r.bText; lines = r.bLines; sp = 0; continue;
      }
      if(y > 0){ sp = pushPage(e, sp); continue; }
      // fresh page and still too long: hard split by lines
      const head = lines.slice(0, LINES);
      head.forEach((ln, k) => put(e.t, ln, e.b, (off + k) / total, k === 0 && off === 0 ? extra : null));
      off += head.length; text = restAfter(text, lines, head.length); lines = lines.slice(LINES);
      if(!lines.length) return;
      newPage({b: e.b, frac: off / total}); sp = 0;
    }
  }

  // break a speech: at least 2 rows of it before (MORE) and 2 after
  function splitDialogue(items, avail, force){
    const linesIn = list => list.reduce((a, it) => a + it.lines.length, 0);
    let rem = avail, used = 0; const now = []; let later = null;
    for(let k = 0; k < items.length; k++){
      const it = items[k];
      if(it.lines.length <= rem){ now.push(it); rem -= it.lines.length; used += it.lines.length; continue; }
      if(it.t === 'dialogue' && rem >= 1){
        const after = linesIn(items.slice(k + 1));
        const r = bestSplit(it.text, widthOf('dialogue'), rem, Math.max(1, 2 - used), Math.max(1, 2 - after), force);
        if(r){
          now.push({t: it.t, b: it.b, text: '', lines: r.aLines, off: it.off, total: it.total});
          later = [{t: it.t, b: it.b, text: r.bText, lines: r.bLines, off: it.off + r.aLines.length, total: it.total}].concat(items.slice(k + 1));
          return {now, later};
        }
      }
      later = items.slice(k); break;
    }
    if(!later) return null;
    while(now.length && now[now.length - 1].t === 'parenthetical') later.unshift(now.pop());
    if(!later.length || !now.length) return null;
    if(!now.some(x => x.t === 'dialogue')) return null;
    if(!force && (linesIn(now) < 2 || linesIn(later) < 2)) return null;
    return {now, later};
  }

  function placeGroup(cueText, cueB, items, sp, e){
    for(let guard = 0; guard < 500; guard++){
      const s = y > 0 ? sp : 0;
      const need = s + 1 + items.reduce((a, it) => a + it.lines.length, 0);
      if(y + need <= LINES){ y += s; put('character', cueText, cueB, 0); items.forEach(putLines); return; }
      const avail = LINES - y - s - 1 - breakCost; // cue line (+ the (MORE) line)
      const plan = avail >= 1 ? splitDialogue(items, avail, y <= 0) : null;
      if(plan){
        y += s; put('character', cueText, cueB, 0);
        plan.now.forEach(putLines);
        if(P.more) put('more', P.more, null);
        const nx = plan.later[0];
        newPage({b: nx.b, frac: nx.total ? nx.off / nx.total : 0});
        items = plan.later; cueText = !P.contd || CONTD_RE.test(cueText) || cueText.includes(P.contd) ? cueText : cueText + ' ' + P.contd; cueB = null; sp = 0;
        if(P.hang) y = -1; // the continued cue sits above the first body row
        continue;
      }
      if(y > 0){ sp = pushPage(e, sp); e = null; continue; }
      // fresh page, unsplittable: force it down line by line
      put('character', cueText, cueB, 0);
      items.forEach(it => it.lines.forEach((ln, k) => { if(y >= LINES) newPage({b: it.b, frac: it.total ? (it.off + k) / it.total : 0}); put(it.t, ln, it.b, it.total ? (it.off + k) / it.total : 0); }));
      return;
    }
  }

  let lastSpeaker = null, sceneNo = 0;
  for(let i = 0; i < els.length; i++){
    const e = els[i];
    if(e.t === 'scene'){ sceneNo++; lastSpeaker = null; }
    if(e.b.querySelector('img')){
      const picture=MW.getMeta(e.b).picture;
      if(picture){
        const group=[{e,picture}];
        while(picture.pairId && i+1<els.length && els[i+1].b.querySelector('img')){
          const next=MW.getMeta(els[i+1].b).picture;
          if(next?.pairId!==picture.pairId)break;
          group.push({e:els[++i],picture:next});
        }
        const firstOffset=picture.pairOffset || 0;
        const span=Math.max(...group.map(item=>(item.picture.pairOffset || 0)-firstOffset+item.picture.width));
        const scale=Math.min(picture.scale || 1,432/span);
        const height=Math.max(1,Math.round(Math.max(...group.map(item=>item.picture.height))*scale/12));
        // a picture is a paragraph: its space before, then its height in rows; the next element brings its own space
        const sp=e.sp+e.gap;
        if(y && (e.b.hasAttribute('data-pb') || y+sp+height>LINES))newPage();
        if(y)y+=sp;
        const rowY=y;
        for(const item of group){y=rowY;put('action','',item.e.b,0,{picture:item.picture,heightLines:height});}
        y=rowY+height;continue;
      }
    }
    if(!e.x.trim()){
      // a blank paragraph is a blank row (plus its spacing), but never opens a page
      pageOf.set(e.b, cur.n);
      if(y > 0 && nonEmpty(i + 1) < els.length) y = Math.min(LINES, y + e.sp + e.gap + 1);
      continue;
    }
    if(y > 0 && e.b.hasAttribute('data-pb')) newPage({b: e.b, frac: 0});
    const sp = e.sp + (y > 0 ? e.gap : 0);
    /* DUAL DIALOGUE (features/dual-dialogue.js): two speeches side by side, the taller column sets the height */
    if(e.t === 'character' && MW.dualDialogue){
      const d = MW.dualDialogue.layoutPair(els, i, groupItems, wrap, {contd: opts.contd, last: lastSpeaker});
      if(d && d.height <= LINES){
        if(y > 0 && y + sp + d.height > LINES) newPage(); else if(y) y += sp;
        const rowY = y;
        d.cols.forEach((col, c) => { y = rowY; col.forEach(r => put(r.t, r.text, r.b, r.frac, {dual: c})); });
        y = rowY + d.height; lastSpeaker = d.lastSpeaker;
        for(let k = i + 1; k < d.end; k++) if(!pageOf.has(els[k].b)) pageOf.set(els[k].b, cur.n);
        i = d.end - 1; continue;
      }
    }
    /* end DUAL DIALOGUE */
    if(e.t === 'character'){
      const {items, end: j} = groupItems(i);
      let cue = e.x.trim();
      const name = MW.cleanChar ? MW.cleanChar(cue) : cue;
      if(opts.contd && name && name === lastSpeaker && !CONTD_RE.test(cue)) cue += " (CONT'D)";
      lastSpeaker = name;
      placeGroup(cue, e.b, items, sp, e);
      // empty skipped items still need a page
      for(let k = i + 1; k < j; k++) if(!pageOf.has(els[k].b)) pageOf.set(els[k].b, cur.n);
      i = j - 1; continue;
    }
    if(e.t === 'scene' || e.t === 'shot'){
      const lines = wrapBlock(e.b, e.t, e.x);
      let s = sp;
      if(y > 0 && (y + sp + lines.length > LINES || !fitsNext(i + 1, y + sp + lines.length))) s = pushPage(e, sp);
      placeFlow(e, s, false, e.t === 'scene' ? {sn: e.b.dataset.n || String(sceneNo)} : null);
      continue;
    }
    placeFlow(e, sp, e.t === 'action', null);
  }
  if(pages.length > 1 && !cur.rows.length) pages.pop();
  return {pages, pageOf, lines: LINES};
}

/* simple fallback so a bug here never takes down the app */
function fallback(bl){
  const pageOf = new Map(); let y = 0, page = 1;
  bl.forEach(b => {
    const t = b.dataset.t; const n = Math.max(1, Math.ceil((MW.textOf(b).length || 1) / widthOf(t))) + (y ? (P.space[t] ?? 1) : 0);
    if(y + n > P.lines && y){ page++; y = 0; }
    y += n; pageOf.set(b, page);
  });
  return {pageOf, pages: page};
}

/* ---------- editor page-break markers ---------- */
let last = null;
MW.paginate = (bl, layer) => {
  try {
    const r = layout(bl, {contd: false});
    last = r;
    const marks = r.pages.slice(1).map(p => {
      if(!p.first || !p.first.b) return null;
      const b = p.first.b;
      return {n: p.label || p.n, top: p.first.frac > 0 ? b.offsetTop + Math.round(p.first.frac * b.offsetHeight) - 2 : b.offsetTop - 7};
    });
    if(layer){
      const frag = document.createDocumentFragment();
      marks.forEach(m => {
        if(!m) return;
        const d = document.createElement('div'); d.className = 'pbreak pagination-mark'; d.style.top = m.top + 'px';
        const s = document.createElement('span'); s.textContent = m.n + '.'; d.appendChild(s); frag.appendChild(d);
      });
      layer.appendChild(frag);
    }
    return {pageOf: r.pageOf, pages: Math.max(1, r.pages.length)};
  } catch(err){
    console.error('[pagination]', err);
    last = null; return fallback(bl);
  }
};

/* ---------- page rendering (shared by page view and print) ---------- */
const el = (tag, cls, txt) => { const d = document.createElement(tag); if(cls) d.className = cls; if(txt != null) d.textContent = txt; return d; };
function sheet(page, numbers, colors){
  const s = el('div', 'pagination-sheet');
  if(page.n > 1) s.appendChild(el('div', 'pagination-num', (page.label || page.n) + '.'));
  const frag = document.createDocumentFragment();
  page.rows.forEach(r => {
    const d = el('div', 'pagination-r pagination-' + r.t);
    if(colors?.has(r.b) && (r.t==='scene'||r.t==='character'))d.style.color=colors.get(r.b);
    if(r.picture){ const img=MW.pictureElement(r.pictureDisplay || r.picture);if(img) d.append(img); }
    else fillRow(d, r);
    const top = (TOP_IN + r.y / LPI).toFixed(4) + 'in';
    d.style.top = top; d.style.left = (LEFT_IN + (IND[r.t] || 0)) + 'in';
    if(r.dual != null && MW.dualDialogue) d.style.left = (LEFT_IN + MW.dualDialogue.left(r.dual, r.t)) + 'in'; // DUAL DIALOGUE
    const al = r.b && r.b.dataset.align;
    if(al === 'center' || al === 'right'){ d.style.width = ((WID[r.t] || 60) / 10) + 'in'; d.style.textAlign = al; }
    if(r.pointX!=null){
      d.style.left=r.pointX+'pt'; d.style.top=(r.pointY-(r.picture ? r.picture.height : r.size*.8))+'pt';
      d.style.fontSize=r.size+'pt'; d.style.width='auto';d.style.textAlign='left';
    }
    if(r.pictureX!=null){d.style.left=r.pictureX+'pt';d.style.width='auto';d.style.textAlign='left';}
    frag.appendChild(d);
    if(r.sn && numbers){
      const a = el('div', 'pagination-r pagination-sn', r.sn); a.style.top = top; a.style.left = '.75in';
      const b = el('div', 'pagination-r pagination-sn pagination-snr', r.sn); b.style.top = top;
      frag.appendChild(a); frag.appendChild(b);
    }
  });
  s.appendChild(frag);
  MW.revisions?.decorate(s, page);
  return s;
}
/* a printed line with the block's bold / italic / underline / strike runs applied */
const TAGS = {b: 'b', i: 'i', u: 'u', s: 's'};
const runCache = new WeakMap();
function runsFor(b){
  const key = b.textContent; const c = runCache.get(b);
  if(c && c.key === key) return c.runs;
  const runs = MW.runsOf ? MW.runsOf(b) : []; runCache.set(b, {key, runs}); return runs;
}
function fillRow(d, r){
  const runs = r.b && r.o != null ? runsFor(r.b) : null;
  if(!runs || !runs.length){ d.textContent = r.text; return; }
  const a = r.o, z = r.o + r.text.length;
  const cuts = new Set([a, z]);
  runs.forEach(([s, e]) => { if(s > a && s < z) cuts.add(s); if(e > a && e < z) cuts.add(e); });
  const pts = [...cuts].sort((x, y) => x - y);
  for(let k = 0; k < pts.length - 1; k++){
    const s = pts[k], e = pts[k + 1], txt = r.text.slice(s - a, e - a);
    const run = runs.find(([rs, re]) => rs <= s && re >= e);
    let node = document.createTextNode(txt);
    if(run) for(const f of run[2]){ const w = document.createElement(TAGS[f]); w.appendChild(node); node = w; }
    d.appendChild(node);
  }
}
function titleSheet(t,index=0){
  const s = el('div', 'pagination-sheet pagination-title');
  if(MW.coverDesigner){ MW.coverDesigner.paint(s,MW.coverDesigner.pages(t)[index]); return s; }
  if(MW.drawCover(s,t)) return s;
  const c = el('div', 'pagination-tblock');
  c.appendChild(el('div', 'pagination-tt', (t.title || '').toUpperCase()));
  if(t.credit) c.appendChild(el('div', 'pagination-tc', t.credit));
  if(t.author) c.appendChild(el('div', 'pagination-ta', t.author));
  if(t.source) c.appendChild(el('div', 'pagination-ts', t.source));
  s.appendChild(c);
  if(t.contact) s.appendChild(el('div', 'pagination-tcontact', t.contact));
  if(t.date) s.appendChild(el('div', 'pagination-tdate', t.date));
  return s;
}
const numbersOn = () => document.body.classList.contains('numbers') || !!(MW.state.opts && MW.state.opts.numbers);
const titleOn = () => MW.state.title?.layoutPages?.length || MW.state.title?.importedLines?.length || !!(MW.state.title && MW.state.title.title && MW.state.title.title.trim());

/* ---------- print / PDF ---------- */
let printHost = null, oldTitle = null;
function printPalette(blocks){
  const colors=new Map();
  const {sceneColors,characterColors}=MW.state.opts;
  const both=!sceneColors&&!characterColors;
  let previous='';
  for(const b of blocks){
    if((sceneColors||both)&&MW.isSceneHeading(b)){
      previous=MW.sceneTime(MW.textOf(b),previous);
      if(previous)colors.set(b,'color-mix(in srgb,var(--'+previous+') 48%,#111)');
    }else if((characterColors||both)&&b.dataset.t==='character'){
      const name=MW.cleanChar(MW.textOf(b));
      if(name)colors.set(b,'color-mix(in srgb,'+(MW.colorOf?MW.colorOf(name):'hsl('+MW.hueOf(name)+' 70% 55%)')+' 48%,#111)');
    }
  }
  return colors;
}
/* opts.revised: print only the pages changed in that revision set */
function buildPrint(opts = {}){
  removePrint();
  const blocks=MW.blocks();
  const r = layout(blocks, {contd: getContd()});
  const colors=MW.state.opts.printColors ? printPalette(blocks) : null;
  const keep = MW.revisions?.prepare(r.pages, opts);
  printHost = el('div', 'pagination-print'); printHost.id = 'paginationPrint';
  if(titleOn() && !opts.revised) (MW.coverDesigner?.pages(MW.state.title) || [[]]).forEach((_,i)=>printHost.appendChild(titleSheet(MW.state.title,i)));
  const nums = numbersOn();
  (opts.revised && keep ? r.pages.filter(keep) : r.pages).forEach(p => printHost.appendChild(sheet(p, nums, colors)));
  document.body.appendChild(printHost);
  document.body.classList.add('pagination-printing');
  oldTitle = document.title;
  try { document.title = MW.safeName ? MW.safeName() : oldTitle; } catch {}
}
function removePrint(){
  if(printHost){ printHost.remove(); printHost = null; }
  document.body.classList.remove('pagination-printing');
  if(oldTitle != null){ document.title = oldTitle; oldTitle = null; }
}
window.addEventListener('beforeprint', () => { if(!printHost) buildPrint(); });
window.addEventListener('afterprint', removePrint);
function doPrint(){
  try { MW.saveNow && MW.saveNow(); } catch {}
  const go = () => { buildPrint(); window.print(); };
  if(document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(go); else go();
}
MW.ACTIONS.print = doPrint;

/* ---------- Page View ---------- */
let view = null, viewPages = null, zoom = +(localStorage.getItem(LS_ZOOM) || 62), curPg = 1;
const ICON_X = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>';
function buildView(){
  view = el('div', 'pagination-view'); view.id = 'paginationView'; view.tabIndex = -1;
  view.innerHTML = `
  <div class="pagination-bar glass">
    <div class="pagination-brand"><i></i><span>Page view</span><em class="pagination-doc"></em></div>
    <span class="sep"></span>
    <div class="pagination-read">
      <label>PG</label><input class="pagination-jump" inputmode="numeric" aria-label="Jump to page"><s>/</s><b class="pagination-total">0</b>
      <label class="pagination-rt">RUN</label><b class="pagination-run">0m</b>
    </div>
    <div class="spacer"></div>
    <label class="pagination-switch" title="Add (CONT'D) when a speaker resumes after action, in print and page view">
      <input type="checkbox" class="pagination-contd"><i></i><span>Auto (CONT'D)</span>
    </label>
    <span class="sep"></span>
    <div class="pagination-zoom">
      <button class="ico pagination-zm" data-z="-1" title="Zoom out  −"><svg viewBox="0 0 24 24"><path d="M6 12h12"/></svg></button>
      <input type="range" min="25" max="150" step="1" class="pagination-range" aria-label="Zoom">
      <button class="ico pagination-zm" data-z="1" title="Zoom in  +"><svg viewBox="0 0 24 24"><path d="M6 12h12M12 6v12"/></svg></button>
      <output class="pagination-zv">62%</output>
    </div>
    <span class="sep"></span>
    <button class="btn primary pagination-printbtn">Print / PDF <kbd>⌘P</kbd></button>
    <button class="ico pagination-close" title="Close  Esc">${ICON_X}</button>
  </div>
  <div class="pagination-scroll"><div class="pagination-grid"></div></div>
  <div class="pagination-ruler" aria-hidden="true"><div class="pagination-ticks"></div><i class="pagination-cur"></i></div>
  <div class="pagination-hint"><span><kbd>←</kbd><kbd>→</kbd> page</span><span><kbd>−</kbd><kbd>+</kbd> zoom</span><span><kbd>click</kbd> edit page</span><span><kbd>esc</kbd> close</span></div>`;
  document.body.appendChild(view);
  const q = s => view.querySelector(s);
  const range = q('.pagination-range');
  range.addEventListener('input', () => setZoom(+range.value, true));
  view.querySelectorAll('.pagination-zm').forEach(b => b.onclick = () => setZoom(zoom + (+b.dataset.z) * 10, true));
  q('.pagination-close').onclick = closeView;
  q('.pagination-printbtn').onclick = () => doPrint();
  const cb = q('.pagination-contd');
  cb.onchange = () => { setContd(cb.checked); renderView(true); };
  const jump = q('.pagination-jump');
  jump.addEventListener('keydown', e => {
    if(e.key === 'Enter'){ e.preventDefault(); const n = parseInt(jump.value, 10); if(n) goPage(n); jump.blur(); }
    else if(e.key === 'Escape'){ e.preventDefault(); jump.blur(); }
    e.stopPropagation();
  });
  jump.addEventListener('focus', () => jump.select());
  jump.addEventListener('blur', () => { jump.value = curPg; });
  q('.pagination-scroll').addEventListener('scroll', () => { cancelAnimationFrame(spy.raf); spy.raf = requestAnimationFrame(spy); }, {passive: true});
  const ruler = q('.pagination-ruler');
  ruler.addEventListener('mousedown', e => {
    const pick = ev => { const r = ruler.getBoundingClientRect(); const f = Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height)); goPage(1 + Math.round(f * ((viewPages || []).length - 1)), true); };
    pick(e); const mv = ev => pick(ev); const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); };
    addEventListener('mousemove', mv); addEventListener('mouseup', up);
  });
}
function setZoom(z, keep){
  const sc = view.querySelector('.pagination-scroll');
  const anchor = keep ? pageWrap(curPg) : null; const before = anchor ? anchor.getBoundingClientRect().top : 0;
  zoom = Math.max(25, Math.min(150, Math.round(z)));
  localStorage.setItem(LS_ZOOM, zoom);
  const g = view.querySelector('.pagination-grid'); g.style.zoom = zoom / 100; g.style.setProperty('--pz', zoom / 100);
  view.querySelector('.pagination-range').value = zoom;
  view.querySelector('.pagination-range').style.setProperty('--pagination-fill', ((zoom - 25) / 125 * 100) + '%');
  view.querySelector('.pagination-zv').textContent = zoom + '%';
  if(anchor) sc.scrollTop += anchor.getBoundingClientRect().top - before;
}
const pageWrap = n => view && view.querySelector('.pagination-wrap[data-n="' + n + '"]');
function goPage(n, instant){
  if(!viewPages) return;
  n = Math.max(1, Math.min(viewPages.length, n));
  const w = pageWrap(n); if(!w) return;
  const sc = view.querySelector('.pagination-scroll');
  const top = sc.scrollTop + w.getBoundingClientRect().top - sc.getBoundingClientRect().top - 84;
  sc.scrollTo({top, behavior: instant ? 'auto' : 'smooth'});
  setCur(n);
}
function setCur(n){
  curPg = n;
  const j = view.querySelector('.pagination-jump'); if(document.activeElement !== j) j.value = n;
  const tot = (viewPages || []).length || 1;
  view.querySelector('.pagination-cur').style.top = ((tot > 1 ? (n - 1) / (tot - 1) : 0) * 100) + '%';
  view.querySelectorAll('.pagination-wrap.seen').forEach(x => x.classList.remove('seen'));
  const w = pageWrap(n); if(w) w.classList.add('seen');
}
function spy(){
  if(!view || !viewPages) return;
  const sc = view.querySelector('.pagination-scroll'); const line = sc.getBoundingClientRect().top + 120;
  let best = 1;
  for(const w of view.querySelectorAll('.pagination-wrap[data-n]')){
    const r = w.getBoundingClientRect();
    if(r.top <= line) best = +w.dataset.n; else break;
  }
  if(best !== curPg) setCur(best);
}
function renderView(keep){
  const r = layout(MW.blocks(), {contd: getContd()});
  MW.revisions?.prepare(r.pages);
  viewPages = r.pages;
  const grid = view.querySelector('.pagination-grid');
  const keepPg = keep ? curPg : null;
  grid.innerHTML = '';
  const nums = numbersOn();
  const caretB = MW.curBlock && MW.curBlock() || MW.ed.querySelector('.b.active');
  const caretPg = caretB ? r.pageOf.get(caretB) : null;
  const frag = document.createDocumentFragment();
  if(titleOn()) (MW.coverDesigner?.pages(MW.state.title) || [[]]).forEach((_,i)=>{
    const w = el('div', 'pagination-wrap pagination-wrap-title');
    w.appendChild(titleSheet(MW.state.title,i)); w.appendChild(el('div', 'pagination-cap', i?'Opening Page '+i:'Title Page'));
    w.onclick = () => { closeView(); MW.coverDesigner.open(i); };
    frag.appendChild(w);
  });
  r.pages.forEach(p => {
    const w = el('div', 'pagination-wrap'); w.dataset.n = p.n;
    if(p.n === caretPg) w.classList.add('caret');
    w.appendChild(sheet(p, nums));
    const cap = el('div', 'pagination-cap'); cap.appendChild(el('b', null, String(p.label || p.n)));
    const sc = p.rows.find(x => x.t === 'scene'); if(sc) cap.appendChild(el('span', null, sc.text));
    w.appendChild(cap);
    w.onclick = () => { const b = p.first && p.first.b; closeView(); if(b && b.isConnected) MW.jumpTo(b); };
    frag.appendChild(w);
  });
  grid.appendChild(frag);
  // ruler ticks
  const ticks = view.querySelector('.pagination-ticks'); ticks.innerHTML = '';
  const tot = r.pages.length;
  const step = tot > 200 ? 25 : tot > 60 ? 10 : 5;
  for(let n = 1; n <= tot; n++){
    const minor = tot > 300 ? step : Math.max(1, step / 5);
    if(n !== 1 && n % minor) continue;
    const t = el('i', n === 1 || n % step === 0 ? 'major' : ''); t.style.top = ((tot > 1 ? (n - 1) / (tot - 1) : 0) * 100) + '%';
    if(n === 1 || n % step === 0) t.dataset.n = n;
    ticks.appendChild(t);
  }
  view.querySelector('.pagination-total').textContent = tot;
  const rt = view.querySelector('.pagination-run'); rt.textContent = tot >= 60 ? Math.floor(tot / 60) + 'h ' + (tot % 60) + 'm' : tot + 'm';
  view.querySelector('.pagination-doc').textContent = MW.state.name || '';
  view.querySelector('.pagination-contd').checked = getContd();
  setZoom(zoom);
  if(keepPg) goPage(keepPg, true);
  return caretPg;
}
function openView(){
  if(!view) buildView();
  if(view.classList.contains('open')) return;
  const caretPg = renderView(false);
  view.classList.add('open'); document.body.classList.add('pagination-viewing');
  view.focus({preventScroll: true});
  requestAnimationFrame(() => goPage(caretPg || 1, true));
}
function closeView(){
  if(!view || !view.classList.contains('open')) return;
  view.classList.remove('open'); document.body.classList.remove('pagination-viewing');
  setTimeout(() => { if(view && !view.classList.contains('open')){ view.querySelector('.pagination-grid').innerHTML = ''; viewPages = null; } }, 400);
  if(!document.body.classList.contains('phone')) MW.ed.focus({preventScroll: true});
}
const viewOpen = () => !!(view && view.classList.contains('open'));

window.addEventListener('keydown', e => {
  const mod = e.metaKey || e.ctrlKey;
  if(mod && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'p'){
    e.preventDefault(); e.stopImmediatePropagation();
    viewOpen() ? closeView() : openView(); return;
  }
  if(!viewOpen()) return;
  if(mod) return; // let ⌘P etc. through
  const inInput = e.target && e.target.closest && e.target.closest('input');
  const k = e.key;
  if(k === 'Escape'){ e.preventDefault(); e.stopImmediatePropagation(); closeView(); return; }
  if(inInput && e.target.type !== 'range' && e.target.type !== 'checkbox') return;
  let used = true;
  if(k === 'ArrowRight' || k === 'PageDown' || k === 'ArrowDown' && e.shiftKey) goPage(curPg + 1);
  else if(k === 'ArrowLeft' || k === 'PageUp' || k === 'ArrowUp' && e.shiftKey) goPage(curPg - 1);
  else if(k === 'Home') goPage(1);
  else if(k === 'End') goPage(viewPages ? viewPages.length : 1);
  else if(k === '+' || k === '=') setZoom(zoom + 10, true);
  else if(k === '-' || k === '_') setZoom(zoom - 10, true);
  else if(k === 'g' || k === 'G'){ const j = view.querySelector('.pagination-jump'); j.focus(); }
  else used = false;
  if(used){ e.preventDefault(); e.stopImmediatePropagation(); }
}, true);

/* ---------- Auto (CONT'D) option ---------- */
function setContd(on){
  localStorage.setItem(LS_CONTD, on ? '1' : '0');
  if(MW.state.opts) MW.state.opts.contd = on;
}
function toggleContd(){
  setContd(!getContd());
  MW.toast("Auto (CONT'D) " + (getContd() ? 'on' : 'off') + ' · print and page view');
  if(viewOpen()) renderView(true);
}

/* ---------- registration ---------- */
const reg = () => {
  if(MW.addCommand){
    MW.addCommand('Page view', openView, '⌘⇧P', 'View');
    MW.addCommand("Auto (CONT'D) in print", toggleContd, '', 'View', 'contd');
  } else if(MW.addMenuItem){
    MW.addMenuItem('view', 'Page view', openView, '⌘⇧P');
    MW.addMenuItem('view', "Auto (CONT'D) in print", toggleContd);
  }
};
try { reg(); } catch(err){ MW.on && MW.on('ready', () => { try { reg(); } catch(e2){ console.error('[pagination]', e2); } }); }
MW.on && MW.on('ready', () => { if(MW.state.opts) MW.state.opts.contd = getContd(); });
MW.on && MW.on('load', () => { if(viewOpen()) closeView(); });

function zoomCommand(command){
  if(!viewOpen())return false;
  const available=view.querySelector('.pagination-scroll').clientWidth-60;
  const value=command==='in'?zoom+10:command==='out'?zoom-10:command==='fit'?100*available/(8.5*96):Number(command);
  if(Number.isFinite(value))setZoom(value,true);
  return true;
}
MW.pagination = {sheet,zoomCommand,layout, wrap, get LINES(){ return pageLayout().lines; }, pageLayout, FD13, openView, closeView, print: doPrint, buildPrint, removePrint, get last(){ return last; }, get contd(){ return getContd(); }, setContd};
})();
