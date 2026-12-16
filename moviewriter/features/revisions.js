/* MOVIE WRITER feature module: revisions
   Production revisions the way a script coordinator issues them.
   - Revision sets in WGA color order (Blue, Pink ... Cherry, Double White, Double Blue ...),
     each with a date. Issuing a set freezes its page list and starts the next color.
   - Changes are marked by character range on each paragraph (meta.rr = [[start,end,set]]),
     so printed pages get an asterisk on each changed line, not on whole paragraphs.
     meta.rev keeps the latest set (older code and reports read it); meta.revs keeps history.
   - Printed pages and Page View carry "Blue Rev. 12/15/26" next to the page number,
     optional colored paper, and "Print revised pages" prints only the pages of one set. */
(() => {
'use strict';
const MW = window.MW; if(!MW) return;
const ed = MW.ed;
const $ = s => document.querySelector(s);
const h = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* ---------- colors and order ---------- */
// [paper tint used for colored pages (Final Draft's page colors), screen color]
const COLORS = {
  White:['#ffffff','#f2f1ec'], Blue:['#c6edfe','#6c9dff'], Pink:['#fdccd4','#ff8fc8'], Yellow:['#fdffab','#ffdc4a'],
  Green:['#d1fed0','#4fd98a'], Goldenrod:['#facd39','#e2a52c'], Buff:['#fced9d','#e4c995'], Salmon:['#f8ae8e','#ff8e74'],
  Cherry:['#fba4b4','#e8335d'], Tan:['#fdf1c7','#d2b48c'],
};
const WGA = ['White','Blue','Pink','Yellow','Green','Goldenrod','Buff','Salmon','Cherry'];
const PASSES = ['', 'Double ', 'Triple ', 'Quadruple '];
const SEQ = PASSES.flatMap(p => WGA.map(c => p + c)).slice(1); // White is the locked production draft
const baseColor = name => {
  const c = String(name || '').replace(/^(?:double|triple|quadruple|2nd|3rd|4th)\s+/i, '').toLowerCase();
  return Object.keys(COLORS).find(k => k.toLowerCase() === c) || null;
};
const paperOf = name => (COLORS[baseColor(name)] || COLORS.White)[0];
const inkOf = name => COLORS[baseColor(name)] ? COLORS[baseColor(name)][1] : '#9aa0a6';
const rank = name => { const i = SEQ.indexOf(name); return i < 0 ? 999 : i; };
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const shortDate = iso => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(iso || ''); return m ? m[2] + '/' + m[3] + '/' + m[1].slice(2) : ''; };
const headerOf = set => set ? (set.name + ' Rev. ' + shortDate(set.date || today())).trim() : '';

/* ---------- state: MW.state.extra.production.rev ----------
   {on, sets:[{name,date,issued,base?,pages?}], current, show:'current'|'all', paper} */
function prod(){ const ex = MW.state.extra || (MW.state.extra = {}); return ex.production || (ex.production = {}); }
function st(){
  const p = prod(), rs = p.rev || (p.rev = {on:false});
  if(!Array.isArray(rs.sets)){
    // documents from before revision sets: one tag per paragraph, one color at a time
    const names = new Set();
    for(const b of MW.blocks()) for(const r of runsOf(b)) names.add(r[2]);
    if(rs.on && rs.color) names.add(rs.color);
    const list = [...names].sort((a, b) => rank(a) - rank(b));
    rs.sets = list.map((name, i) => ({name, date:null, issued:i < list.length - 1}));
    rs.current = list.at(-1) || null;
  }
  if(!rs.show) rs.show = 'current';
  rs.color = rs.current || rs.color; // older readers
  return rs;
}
const setOf = name => st().sets.find(s => s.name === name) || null;
const current = () => { const rs = st(); const s = setOf(rs.current); return s && !s.issued ? s : null; };
const order = name => st().sets.findIndex(s => s.name === name);
const marking = () => { const rs = st(); return !!(rs.on && current()); };
function nextName(){
  const used = new Set(st().sets.map(s => s.name));
  const last = st().sets.reduce((m, s) => Math.max(m, rank(s.name) === 999 ? -1 : rank(s.name)), -1);
  return SEQ.slice(last + 1).find(n => !used.has(n)) || SEQ.find(n => !used.has(n)) || 'Revision ' + (used.size + 1);
}

/* ---------- marks on a paragraph ---------- */
function runsFrom(m, text){
  const n = text.length;
  const raw = Array.isArray(m.rr) ? m.rr
    : m.fdxRevisions && m.fdxRevisions.text === text ? m.fdxRevisions.runs
    : m.rev ? [[0, n, m.rev]] : [];
  return raw.filter(r => Array.isArray(r) && typeof r[2] === 'string')
    .map(([a, z, s]) => { a = Math.max(0, Math.min(n, a | 0)); z = Math.max(a, Math.min(n, z | 0)); return [a, z, s]; });
}
const runsOf = b => runsFrom(MW.getMeta(b), MW.textOf(b));
function tidy(runs){
  const out = [];
  for(const r of runs.slice().sort((x, y) => x[0] - y[0] || x[1] - y[1])){
    const hit = out.find(o => o[2] === r[2] && r[0] <= o[1] && r[1] >= o[0]);
    if(hit) hit[1] = Math.max(hit[1], r[1]); else out.push([r[0], r[1], r[2]]);
  }
  return out;
}
function writeRuns(b, runs){
  const m = MW.getMeta(b);
  runs = tidy(runs);
  delete m.fdxRevisions;
  if(runs.length){
    const names = [...new Set(runs.map(r => r[2]))];
    m.rr = runs;
    m.rev = names.reduce((a, c) => order(c) >= order(a) ? c : a);
    m.revs = [...new Set([...(m.revs || []), ...names])].sort((a, c) => order(a) - order(c));
  } else { delete m.rr; delete m.rev; }
  if(Object.keys(m).length) b.dataset.m = JSON.stringify(m); else delete b.dataset.m;
}

/* ---------- following edits ---------- */
const seen = new WeakMap(); // block -> [type, text] as last seen
function seed(){ for(const b of ed.children) seen.set(b, [b.dataset.t, MW.textOf(b)]); }
function diff(before, after){
  let head = 0, tail = 0;
  while(head < before.length && head < after.length && before[head] === after[head]) head++;
  while(tail < before.length - head && tail < after.length - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
  return {head, oldEnd: before.length - tail, newEnd: after.length - tail, delta: after.length - before.length};
}
function shift(runs, d){
  return runs.map(([a, z, s]) => {
    a = a < d.head ? a : a >= d.oldEnd ? a + d.delta : d.head;
    z = z <= d.head ? z : z >= d.oldEnd ? z + d.delta : d.newEnd;
    return [a, Math.max(a, z), s];
  });
}
let redraw = 0;
const mo = new MutationObserver(recs => {
  let anySeen = false;
  for(const b of ed.children){ if(seen.has(b)){ anySeen = true; break; } }
  if(!anySeen){ seed(); return; } // a load or undo replaced every paragraph
  const tracking = marking(), name = tracking ? st().current : null;
  const touched = new Set(), gaps = [];
  for(const r of recs){
    if(r.target === ed){
      r.addedNodes.forEach(x => { if(x.nodeType === 1 && x.classList.contains('b')) touched.add(x); });
      if(tracking) r.removedNodes.forEach(x => { if(x.nodeType === 1 && seen.get(x)?.[1].trim()) gaps.push([r.previousSibling, r.nextSibling]); });
      continue;
    }
    const el = r.target.nodeType === 1 ? r.target : r.target.parentElement;
    const b = el && el.closest && el.closest('.b');
    if(b && b.parentNode === ed) touched.add(b);
  }
  let changed = false;
  touched.forEach(b => {
    if(b.parentNode !== ed) return;
    const now = [b.dataset.t, MW.textOf(b)], was = seen.get(b);
    if(was && was[0] === now[0] && was[1] === now[1]) return;
    seen.set(b, now);
    const m = MW.getMeta(b);
    if(!was){
      if(tracking && now[1].trim()){ writeRuns(b, [...runsFrom(m, now[1]), [0, now[1].length, name]]); changed = true; }
      return;
    }
    const before = runsFrom(m, was[1]);
    if(!before.length && !tracking) return;
    const d = diff(was[1], now[1]), runs = shift(before, d);
    if(tracking) runs.push(was[0] !== now[0] ? [0, now[1].length, name] : [d.head, d.newEnd, name]);
    writeRuns(b, runs); changed = true;
  });
  // a removed paragraph leaves a mark where it was
  for(const [prev, next] of gaps){
    const b = prev && prev.parentNode === ed && prev.classList?.contains('b') ? prev : next && next.parentNode === ed && next.classList?.contains('b') ? next : null;
    if(!b) continue;
    const at = b === prev ? MW.textOf(b).length : 0;
    writeRuns(b, [...runsOf(b), [at, at, name]]); changed = true;
  }
  if(changed){
    MW.scheduleSave();
    // marks are written after the editor's own refresh may already have drawn: draw again
    cancelAnimationFrame(redraw); redraw = requestAnimationFrame(() => MW.refresh());
  }
});
mo.observe(ed, {childList:true, characterData:true, subtree:true, attributes:true, attributeFilter:['data-t']});

/* ---------- pages ---------- */
const CONTD = /\s*\(\s*CONT['’]?D\s*\)\s*$/i;
const keyOf = p => String(p.label || p.n);
function hashOf(p){
  const s = JSON.stringify(p.rows.map(r => [r.y, r.t, r.t === 'character' ? String(r.text).replace(CONTD, '') : r.text]));
  let x = 0; for(let i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) | 0;
  return (x >>> 0).toString(36);
}
const draftPages = () => MW.pagination.layout(MW.blocks(), {contd:false}).pages;
function snapshot(pages){ const o = {}; for(const p of pages) o[keyOf(p)] = hashOf(p); return o; }
function rowNames(r, cache){
  if(!r.b || r.picture) return null;
  let runs = cache.get(r.b);
  if(!runs){ runs = runsOf(r.b); cache.set(r.b, runs); }
  if(!runs.length) return null;
  const a = r.o != null ? r.o : 0, z = r.o != null ? r.o + String(r.text).length : MW.textOf(r.b).length;
  const names = runs.filter(([s, e]) => s < e ? s < z && e > a : s >= a && s <= z).map(x => x[2]);
  return names.length ? [...new Set(names)] : null;
}
// Which pages belong to each set, and the latest set on every page.
function analyze(pages){
  const rs = st(), cache = new Map(), info = new Map();
  for(const p of pages){
    const rows = new Map(), names = new Set();
    for(const r of p.rows){ const n = rowNames(r, cache); if(n){ rows.set(r, n); n.forEach(x => names.add(x)); } }
    info.set(p, {key:keyOf(p), rows, names, hash:hashOf(p), set:null});
  }
  const member = new Map();
  for(const s of rs.sets){
    const keys = new Set(s.issued ? s.pages || [] : []);
    for(const i of info.values()){
      if(i.names.has(s.name)) keys.add(i.key);
      else if(!s.issued && s.base && s.base[i.key] !== i.hash) keys.add(i.key);
    }
    // an A-page follows the page it grew from (30 -> 30A -> 30B)
    let prev = null;
    for(const p of pages){
      const k = keyOf(p), base = (/^(\d+)/.exec(k) || [])[1];
      if(/^\d+[A-Z]+$/.test(k) && prev && prev.base === base && keys.has(prev.key)) keys.add(k);
      prev = {key:k, base};
    }
    member.set(s.name, keys);
  }
  for(const i of info.values()){
    for(let k = rs.sets.length - 1; k >= 0; k--) if(member.get(rs.sets[k].name).has(i.key)){ i.set = rs.sets[k].name; break; }
  }
  return {info, member};
}
const pagesIn = (name, pages = draftPages()) => {
  const keys = analyze(pages).member.get(name) || new Set();
  return pages.filter(p => keys.has(keyOf(p))).map(keyOf);
};

/* ---------- printed pages: asterisks, header, paper ---------- */
let ctx = null; // set by prepare() for the pages about to be drawn
function prepare(pages, opts = {}){
  const rs = st();
  const focus = opts.revised || rs.current || rs.sets.at(-1)?.name || null;
  ctx = {pages, a:analyze(pages), focus, only:opts.revised || null, all:!opts.revised && rs.show === 'all', paper:opts.paper != null ? !!opts.paper : !!rs.paper};
  const keys = ctx.only ? ctx.a.member.get(ctx.only) || new Set() : null;
  return keys ? p => keys.has(keyOf(p)) : null;
}
function decorate(s, page){
  const rs = st(); if(!rs.sets.length) return;
  let c = ctx;
  if(!c || !c.a.info.has(page)) c = {a:analyze([page]), focus:rs.current || rs.sets.at(-1)?.name, only:null, all:rs.show === 'all', paper:!!rs.paper};
  const i = c.a.info.get(page); if(!i) return;
  const name = c.only || i.set; if(!name) return;
  const set = setOf(name);
  const ys = new Set();
  for(const [r, names] of i.rows){
    if(!(c.all ? names.length : names.includes(c.focus)) || ys.has(r.y)) continue;
    ys.add(r.y);
    const d = document.createElement('div'); d.className = 'pagination-r pagination-rev'; d.textContent = '*';
    d.style.top = (1 + r.y / 6).toFixed(4) + 'in';
    s.appendChild(d);
  }
  const head = document.createElement('div'); head.className = 'pagination-revhead'; head.textContent = headerOf(set);
  const num = page.n > 1 ? String(page.label || page.n).length + 1 : 0;
  head.style.right = num ? (1 + num * .1 + .3).toFixed(2) + 'in' : '1in';
  s.appendChild(head);
  if(c.paper){ s.classList.add('pagination-revpaper'); s.style.setProperty('--rev-paper', paperOf(name)); }
}
function done(){ ctx = null; }

/* ---------- editor marks ---------- */
const tint = document.createElement('style');
tint.textContent = [...SEQ, 'Tan'].map(n => '#editor .b[data-m*=\'"rev":"' + n + '"\']{--rc:' + inkOf(n) + '}').join('\n');
document.head.appendChild(tint);
let stats = {pages:0, blocks:0};
function drawMarks(){
  const layer = $('#pageLayer'); if(!layer) return;
  layer.querySelectorAll('.prod-mark').forEach(x => x.remove());
  const rs = st(), focus = rs.current || rs.sets.at(-1)?.name, frag = document.createDocumentFragment();
  let n = 0;
  ed.querySelectorAll('.b[data-m*="\\"rev\\""]').forEach(b => {
    const runs = runsOf(b); if(!runs.length) return;
    const names = new Set(runs.map(r => r[2]));
    if(rs.show !== 'all' && !names.has(focus)) return;
    const col = rs.show !== 'all' ? focus : MW.getMeta(b).rev;
    const d = document.createElement('div'); d.className = 'prod-mark';
    d.style.top = b.offsetTop + 'px'; d.style.height = Math.max(14, b.offsetHeight) + 'px';
    d.style.setProperty('--rc', inkOf(col)); d.dataset.rev = col; d.title = col + ' revision';
    frag.appendChild(d); n++;
  });
  layer.appendChild(frag);
  const cur = current(), last = MW.pagination.last;
  stats = {blocks:n, pages:cur && last ? pagesIn(cur.name, last.pages).length : 0};
}
function summary(){
  const cur = current();
  return {marking:marking(), name:cur ? cur.name : st().sets.at(-1)?.name || '', ink:inkOf(cur?.name), pages:stats.pages, marks:stats.blocks};
}

/* ---------- actions ---------- */
function changed(msg){ seed(); MW.scheduleSave(); MW.refreshNow(); updateLabels(); MW.emit('revisions'); if(dlg.classList.contains('open')) render(); if(msg) MW.toast(msg, 3200); }
function start(name){
  const rs = st();
  if(current()){ rs.on = true; changed('Marking ' + rs.current + ' revisions'); return; }
  name = name || nextName();
  rs.sets.push({name, date:today(), issued:false, base:snapshot(draftPages())});
  rs.current = name; rs.on = true;
  changed('Started the ' + name + ' revision. Changes are marked with *');
}
function setMarking(on){
  if(on && !current()) return start();
  st().on = !!on; changed(on ? 'Marking ' + st().current + ' revisions' : 'Revision marks paused');
}
function issue(){
  const cur = current();
  if(!cur){ MW.toast('Start a revision first'); return; }
  const pages = pagesIn(cur.name);
  if(!confirm('Issue the ' + cur.name + ' revision (' + pages.length + ' page' + (pages.length === 1 ? '' : 's') + ') and start ' + nextName() + '?')) return;
  cur.pages = pages; cur.issued = true; if(!cur.dateSet) cur.date = today(); delete cur.base;
  const issuedName = cur.name;
  start();
  MW.toast(issuedName + ' revision issued. Now marking ' + st().current + '.', 3600);
}
function clearMarks(){
  const marked = MW.blocks().filter(b => runsOf(b).length || MW.getMeta(b).revs);
  if(!marked.length && !st().sets.length){ MW.toast('No revision marks'); return; }
  if(!confirm('Remove every revision mark and page list? Locked page numbers stay. This can be undone with Undo for the marks only.')) return;
  MW.commit();
  marked.forEach(b => { const m = MW.getMeta(b); delete m.rr; delete m.rev; delete m.revs; delete m.fdxRevisions; if(Object.keys(m).length) b.dataset.m = JSON.stringify(m); else delete b.dataset.m; });
  const rs = st(), snap = snapshot(draftPages());
  rs.sets.forEach(s => { if(s.issued) s.pages = []; else s.base = snap; });
  MW.commit();
  changed('Cleared ' + marked.length + ' revision mark' + (marked.length === 1 ? '' : 's'));
}
function rename(name){
  const cur = current(); if(!cur || !name || name === cur.name || setOf(name)) return;
  const from = cur.name;
  for(const b of MW.blocks()){
    const runs = runsOf(b); if(!runs.some(r => r[2] === from)) continue;
    const m = MW.getMeta(b); if(m.revs) m.revs = m.revs.map(x => x === from ? name : x); b.dataset.m = JSON.stringify(m);
    writeRuns(b, runs.map(r => [r[0], r[1], r[2] === from ? name : r[2]]));
  }
  cur.name = name; st().current = name;
  changed('This revision is now ' + name);
}

/* ---------- print revised pages ---------- */
function revisedSets(){
  const pages = draftPages(), a = analyze(pages);
  return st().sets.map(s => ({set:s, pages:pages.filter(p => a.member.get(s.name).has(keyOf(p))).map(keyOf)}));
}
function defaultPrintSet(list){
  const cur = list.find(x => x.set === current());
  if(cur && cur.pages.length) return cur.set.name;
  return [...list].reverse().find(x => x.pages.length)?.set.name || list.at(-1)?.set.name || '';
}
function buildRevised(name, paper){
  MW.pagination.buildPrint({revised:name, paper});
  return document.querySelectorAll('#paginationPrint > .pagination-sheet').length;
}
function printRevised(name, paper){
  try { MW.saveNow(); } catch {}
  const go = () => { if(!buildRevised(name, paper)){ MW.pagination.removePrint(); MW.toast('No pages changed in the ' + name + ' revision'); return; } window.print(); };
  if(document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(go); else go();
}

/* ---------- Revisions window ---------- */
const dlg = document.createElement('div');
dlg.className = 'modal-bg'; dlg.id = 'revModal';
dlg.innerHTML = '<div class="modal glass rev-modal" role="dialog" aria-label="Revisions">' +
  '<div class="m-head"><label>Production</label><h2>Revisions</h2></div>' +
  '<div class="rev-body"></div>' +
  '<div class="row"><button class="btn ghost" data-act="clear">Clear all marks</button><span class="spacer"></span><button class="btn primary" data-act="close">Done</button></div></div>';
document.body.appendChild(dlg);
dlg.addEventListener('mousedown', e => { if(e.target === dlg) MW.closeModals(); });
let printChoice = '';
function render(){
  const rs = st(), cur = current(), list = revisedSets();
  const locked = !!MW.state.extra?.pageLocks;
  if(!list.some(x => x.set.name === printChoice)) printChoice = defaultPrintSet(list);
  const rows = list.map(({set, pages}) => '<div class="rev-set' + (set === cur ? ' on' : '') + '" style="--rc:' + inkOf(set.name) + ';--rp:' + paperOf(set.name) + '">' +
    '<i></i><b>' + h(set.name) + '</b>' +
    (set === cur ? '<input type="date" data-date value="' + h(set.date || today()) + '" aria-label="Revision date">' : '<span class="rev-date">' + h(shortDate(set.date)) + '</span>') +
    '<span class="rev-state">' + (set === cur ? (rs.on ? 'Marking changes' : 'Paused') : set.issued ? 'Issued' : '') + '</span>' +
    '<span class="rev-pages" title="' + h(pages.join(', ')) + '">' + (pages.length ? pages.length + (pages.length === 1 ? ' page' : ' pages') : 'No pages') + '</span></div>').join('');
  const next = nextName();
  const options = SEQ.filter(n => !setOf(n) || n === cur?.name).slice(0, 18).map(n => '<option' + (n === (cur ? cur.name : next) ? ' selected' : '') + '>' + n + '</option>').join('');
  const body = dlg.querySelector('.rev-body');
  body.innerHTML =
    (locked ? '' : '<p class="rev-note">Pages are not locked, so page numbers will move as you edit. Lock pages before issuing revisions. <button class="btn ghost" data-act="lock">Lock pages</button></p>') +
    (rows ? '<div class="rev-sets">' + rows + '</div>' : '<p class="rev-note">No revisions yet. Start the first revision to mark every change with an asterisk.</p>') +
    '<div class="rev-row"><label>' + (cur ? 'This revision' : 'Next revision') + '</label><select data-color>' + options + '</select>' +
    (cur ? '<label class="prod-switch"><input type="checkbox" data-on' + (rs.on ? ' checked' : '') + '><i></i><span>Mark changes</span></label>'
         : '<button class="btn primary" data-act="start">Start revision</button>') + '</div>' +
    (cur ? '<div class="rev-row"><button class="btn" data-act="issue">Issue ' + h(cur.name) + ' and start ' + h(next) + '</button></div>' : '') +
    '<div class="rev-row"><label>Asterisks</label><select data-show><option value="current"' + (rs.show !== 'all' ? ' selected' : '') + '>Current revision only</option><option value="all"' + (rs.show === 'all' ? ' selected' : '') + '>All revisions</option></select>' +
    '<label class="prod-switch"><input type="checkbox" data-paper' + (rs.paper ? ' checked' : '') + '><i></i><span>Print on colored pages</span></label></div>' +
    (list.length ? '<div class="rev-row rev-print"><label>Print revised pages</label><select data-print>' + list.map(({set, pages}) => '<option value="' + h(set.name) + '"' + (set.name === printChoice ? ' selected' : '') + '>' + h(set.name) + ' (' + pages.length + ')</option>').join('') + '</select>' +
      '<button class="btn primary" data-act="print">Print revised pages</button></div><p class="rev-list">' + h(pageList(list, printChoice)) + '</p>' : '');
}
const pageList = (list, name) => { const x = list.find(l => l.set.name === name); return x && x.pages.length ? 'Pages ' + x.pages.join(', ') : 'No pages changed in this revision yet.'; };
dlg.addEventListener('click', e => {
  const act = e.target.closest('[data-act]')?.dataset.act; if(!act) return;
  if(act === 'close') MW.closeModals();
  else if(act === 'start') start(dlg.querySelector('[data-color]').value);
  else if(act === 'issue') issue();
  else if(act === 'clear') clearMarks();
  else if(act === 'lock'){ MW.pageLocks?.lock(); render(); }
  else if(act === 'print'){ MW.closeModals(); printRevised(printChoice, st().paper); }
});
dlg.addEventListener('change', e => {
  const t = e.target, rs = st();
  if(t.matches('[data-on]')) setMarking(t.checked);
  else if(t.matches('[data-color]')){ if(current()) rename(t.value); }
  else if(t.matches('[data-date]')){ const c = current(); if(c && t.value){ c.date = t.value; c.dateSet = true; changed(); } }
  else if(t.matches('[data-show]')){ rs.show = t.value; changed(); }
  else if(t.matches('[data-paper]')){ rs.paper = t.checked; changed(); }
  else if(t.matches('[data-print]')){ printChoice = t.value; dlg.querySelector('.rev-list').textContent = pageList(revisedSets(), printChoice); }
});
function open(focusPrint){ render(); MW.openModal('#revModal'); if(focusPrint) dlg.querySelector('[data-print]')?.focus(); }

/* ---------- commands (Final Draft wording) ----------
   One place for every revision command. Menus pick these up by label through
   MW.runCommand; the functions are also exported on MW.revisions.commands. */
const commands = {
  revisions: () => open(),
  startRevision: () => setMarking(!marking()),
  issueRevision: issue,
  printRevisedPages: () => { if(!st().sets.length){ MW.toast('No revisions yet. Start a revision first.'); return; } open(true); },
  clearRevisionMarks: clearMarks,
};
const add = (label, fn) => MW.addCommand(label, fn, '', 'Production');
add('Revisions…', commands.revisions);
const cMark = add('Start Revision', commands.startRevision);
add('Issue Revision / Next Color', commands.issueRevision);
add('Print Revised Pages…', commands.printRevisedPages);
add('Clear Revision Marks', commands.clearRevisionMarks);
function updateLabels(){
  const cur = current();
  cMark.label = marking() ? 'Pause Revision (' + cur.name + ')' : cur ? 'Resume Revision (' + cur.name + ')' : 'Start Revision (' + nextName() + ')';
}

/* ---------- lifecycle ---------- */
MW.on('refresh', () => { drawMarks(); MW.emit('revisions'); });
MW.on('load', () => { seed(); st(); updateLabels(); MW.emit('revisions'); });
seed(); updateLabels();

MW.revisions = {commands, SEQ, COLORS, paperOf, inkOf, headerOf, shortDate, nextName, start, setMarking, issue, clearMarks, rename, open,
  prepare, decorate, done, analyze, pagesIn, buildRevised, printRevised, summary, runsOf, state:st,
  fdxSets(){ const rs = st(); return {sets:rs.sets.map(s => ({...s, base:undefined})), current:rs.current, on:!!rs.on, show:rs.show, paper:!!rs.paper}; }};
})();
