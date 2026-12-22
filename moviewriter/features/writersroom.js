'use strict';
/* =========================================================
   MOVIE WRITER feature module: WRITERS' ROOM
   Find & replace · margin notes · draft snapshots + diff · writing goals
   ========================================================= */
(() => {
const MW = window.MW;
if(!MW) return;

/* ---------- tiny helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const h = (tag, cls, txt) => { const e = document.createElement(tag); if(cls) e.className = cls; if(txt != null) e.textContent = txt; return e; };
const escH = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const wc = s => (String(s).match(/\S+/g) || []).length;
const nf = n => Math.round(n).toLocaleString();
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const ed = () => MW.ed;
const main = () => $('#main');
const sheet = () => $('#scriptSheet');
const ICON = {
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>',
  replace: '<svg viewBox="0 0 24 24"><path d="M4 8h11a4 4 0 0 1 0 8H9"/><path d="m12 13-3 3 3 3"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="m6 14 6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="m6 10 6 6 6-6"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  chev: '<svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg>',
  restore: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/></svg>',
  snap: '<svg viewBox="0 0 24 24"><rect x="3.5" y="6" width="17" height="13" rx="2.5"/><path d="M8.5 6 10 3.5h4L15.5 6"/><circle cx="12" cy="12.5" r="3.4"/></svg>',
};
const tsLabel = ts => {
  const d = new Date(ts), now = new Date();
  const time = d.toLocaleTimeString(undefined, {hour:'numeric', minute:'2-digit'});
  if(d.toDateString() === now.toDateString()) return 'Today ' + time;
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if(d.toDateString() === y.toDateString()) return 'Yesterday ' + time;
  return d.toLocaleDateString(undefined, {month:'short', day:'numeric'}) + ' ' + time;
};
const ago = ts => {
  const s = (Date.now() - ts) / 1000;
  if(s < 60) return 'just now'; if(s < 3600) return Math.floor(s / 60) + 'm ago';
  if(s < 86400) return Math.floor(s / 3600) + 'h ago'; return Math.floor(s / 86400) + 'd ago';
};
function cmd(group, label, fn, kbd){ try { MW.addMenuItem(group, label, fn, kbd); } catch(err){ console.warn('[writersroom] command', label, err); } }
function room(){
  const s = MW.state; if(!s.extra) s.extra = {};
  if(!s.extra.room || typeof s.extra.room !== 'object') s.extra.room = {};
  const r = s.extra.room; if(!Array.isArray(r.snapshots)) r.snapshots = [];
  return r;
}
/* y offset of a block inside #scriptSheet in layout (unscaled) pixels */
function yIn(b, root){ let y = 0, n = b; while(n && n !== root){ y += n.offsetTop; n = n.offsetParent; } return n === root ? y : null; }
function rangeFor(b, s, e){
  const r = document.createRange(); let pos = 0, started = false, n;
  const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
  while((n = w.nextNode())){
    const len = n.length;
    if(!started && s <= pos + len){ r.setStart(n, s - pos); started = true; }
    if(started && e <= pos + len){ r.setEnd(n, e - pos); return r; }
    pos += len;
  }
  return null;
}
function scrollIntoMain(rect, ratio = .35){
  const m = main(); if(!m || !rect) return;
  const mr = m.getBoundingClientRect();
  if(rect.top < mr.top + 130 || rect.bottom > mr.bottom - 110) m.scrollTop += rect.top - mr.top - mr.height * ratio;
}
function sceneOf(b){ let s = b; while(s && s.dataset.t !== 'scene') s = s.previousElementSibling; return s; }
function speakerMap(){
  const map = new Map(); let sp = '';
  MW.blocks().forEach(b => {
    const t = b.dataset.t;
    if(t === 'character') sp = MW.cleanChar(MW.textOf(b));
    else if(t !== 'dialogue' && t !== 'parenthetical') sp = '';
    map.set(b, sp);
  });
  return map;
}

/* =========================================================
   1. FIND & REPLACE
   ========================================================= */
const F = {open:false, matches:[], idx:-1, re:null, opts:{case:false, word:false, regex:false}, type:'all', speaker:'', rep:false, cur:null};
const HL = !!(window.CSS && CSS.highlights && window.Highlight);
const bar = h('div', 'room-find glass');
bar.setAttribute('role', 'search');
bar.innerHTML = `
  <div class="room-frow">
    <button class="room-ico room-twist" data-f="twist" title="Toggle replace  ⌥⌘F">${ICON.chev}</button>
    <label class="room-input">${ICON.search}<input data-f="q" placeholder="Find in script" spellcheck="false" autocomplete="off"><span class="room-count" data-f="count"></span></label>
    <div class="room-toggles">
      <button class="room-tog" data-opt="case" title="Match case">Aa</button>
      <button class="room-tog" data-opt="word" title="Whole word"><span class="room-ww">ab</span></button>
      <button class="room-tog" data-opt="regex" title="Regular expression">.*</button>
    </div>
    <span class="room-vsep"></span>
    <button class="room-ico" data-f="prev" title="Previous  ⇧↵">${ICON.up}</button>
    <button class="room-ico" data-f="next" title="Next  ↵">${ICON.down}</button>
    <button class="room-ico" data-f="close" title="Close  esc">${ICON.x}</button>
  </div>
  <div class="room-rep"><div class="room-frow">
    <span class="room-twist-sp"></span>
    <label class="room-input">${ICON.replace}<input data-f="r" placeholder="Replace with" spellcheck="false" autocomplete="off"></label>
    <button class="room-btn" data-f="one" title="Replace current  ⌘↵">Replace</button>
    <button class="room-btn" data-f="all" title="Replace every match (undoable)">Replace all</button>
  </div></div>
  <div class="room-scope">
    <span class="room-lbl">In</span><span class="room-select"><select data-f="type"></select></span>
    <span class="room-lbl">Spoken by</span><span class="room-select"><select data-f="speaker"></select></span>
    <span class="spacer"></span>
    <span class="room-keys"><kbd>↵</kbd><kbd>⇧↵</kbd> step</span>
  </div>`;
document.body.appendChild(bar);
const fq = $('[data-f=q]', bar), fr = $('[data-f=r]', bar), fcount = $('[data-f=count]', bar);
const ftype = $('[data-f=type]', bar), fspk = $('[data-f=speaker]', bar);
[['all','All elements'], ...MW.TYPES.map(t => [t, MW.LABEL[t]])].forEach(([v, l]) => { const o = h('option', '', l); o.value = v; ftype.appendChild(o); });

function fillSpeakers(){
  const cur = F.speaker; fspk.innerHTML = '';
  const any = h('option', '', 'Anyone'); any.value = ''; fspk.appendChild(any);
  MW.characters().forEach(n => { const o = h('option', '', n); o.value = n; fspk.appendChild(o); });
  fspk.value = cur; if(fspk.value !== cur){ F.speaker = ''; fspk.value = ''; }
  fspk.parentElement.classList.toggle('on', !!F.speaker);
  ftype.parentElement.classList.toggle('on', F.type !== 'all');
}
function buildRe(){
  const q = fq.value; if(!q) return null;
  let src = F.opts.regex ? q : q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if(F.opts.word) src = '(?<![\\p{L}\\p{N}_])(?:' + src + ')(?![\\p{L}\\p{N}_])';
  try { return new RegExp(src, 'gu' + (F.opts.case ? '' : 'i')); } catch { return 'bad'; }
}
function inScope(b, spk){
  const t = b.dataset.t;
  if(F.type !== 'all' && t !== F.type) return false;
  if(F.speaker && (!['character','dialogue','parenthetical'].includes(t) || spk.get(b) !== F.speaker)) return false;
  return true;
}
function search(keep){
  const re = buildRe(); F.re = re; const prev = keep ? F.cur : null; F.matches = [];
  if(re && re !== 'bad'){
    const spk = speakerMap();
    for(const b of MW.blocks()){
      if(!inScope(b, spk)) continue;
      let txt = MW.textOf(b);
      if(F.opts.case && MW.UPPER.has(b.dataset.t)){ const u = txt.toUpperCase(); if(u.length === txt.length) txt = u; }
      re.lastIndex = 0; let m;
      while((m = re.exec(txt))){
        if(!m[0].length){ re.lastIndex++; continue; }
        F.matches.push({b, s:m.index, e:m.index + m[0].length, m:[...m]});
        if(F.matches.length >= 5000) break;
      }
      if(F.matches.length >= 5000) break;
    }
  }
  // pick the current match: keep position, else start from the caret
  F.idx = -1;
  if(F.matches.length){
    const order = new Map(MW.blocks().map((b, i) => [b, i]));
    let ref = prev;
    if(!ref){ const b = F.origin && F.origin.isConnected ? F.origin : null; if(b) ref = {b, s:0}; }
    if(ref && order.has(ref.b)){
      const ri = order.get(ref.b);
      F.idx = F.matches.findIndex(m => { const mi = order.get(m.b); return mi > ri || (mi === ri && m.s >= ref.s); });
    }
    if(F.idx < 0) F.idx = 0;
  }
  F.cur = F.idx >= 0 ? {b:F.matches[F.idx].b, s:F.matches[F.idx].s} : null;
  paint(!keep);
}
function paint(scroll){
  const n = F.matches.length;
  bar.classList.toggle('bad', F.re === 'bad');
  bar.classList.toggle('none', !!fq.value && !n && F.re !== 'bad');
  fcount.textContent = F.re === 'bad' ? 'Bad pattern' : !fq.value ? '' : n ? (F.idx + 1) + ' / ' + (n >= 5000 ? '5000+' : n) : 'No results';
  fcount.classList.toggle('has', n > 0);
  if(!HL) return;
  CSS.highlights.delete('room-find'); CSS.highlights.delete('room-cur');
  if(!F.open || !n) return;
  const all = new Highlight(); let curR = null;
  F.matches.forEach((m, i) => { const r = rangeFor(m.b, m.s, m.e); if(!r) return; if(i === F.idx) curR = r; else all.add(r); });
  CSS.highlights.set('room-find', all);
  if(curR){ CSS.highlights.set('room-cur', new Highlight(curR)); if(scroll) scrollIntoMain(curR.getBoundingClientRect()); }
}
function step(d){
  const n = F.matches.length; if(!n) return;
  F.idx = (F.idx + d + n) % n; F.cur = {b:F.matches[F.idx].b, s:F.matches[F.idx].s};
  paint(true);
  bar.classList.remove('tick'); void bar.offsetWidth; bar.classList.add('tick');
}
function expand(m){
  const rep = fr.value;
  if(!F.opts.regex || !(F.re instanceof RegExp)) return rep;
  try { return m.m[0].replace(new RegExp(F.re.source, F.re.flags.replace('g', '')), rep); } catch { return rep; }
}
function afterEdit(){ MW.refreshNow(); MW.scheduleSave(); }
function replaceOne(){
  if(F.idx < 0 || !F.matches.length) return;
  const m = F.matches[F.idx]; const txt = MW.textOf(m.b); const rep = expand(m);
  MW.commit();
  MW.setText(m.b, txt.slice(0, m.s) + rep + txt.slice(m.e));
  MW.commit(); afterEdit();
  F.cur = {b:m.b, s:m.s + rep.length}; search(true); paint(true);
}
function replaceAll(){
  const n = F.matches.length; if(!n) return;
  const by = new Map();
  F.matches.forEach(m => { if(!by.has(m.b)) by.set(m.b, []); by.get(m.b).push(m); });
  MW.commit();
  by.forEach((list, b) => {
    let txt = MW.textOf(b);
    for(let i = list.length - 1; i >= 0; i--){ const m = list[i]; txt = txt.slice(0, m.s) + expand(m) + txt.slice(m.e); }
    MW.setText(b, txt);
  });
  MW.commit(); afterEdit();
  MW.toast('Replaced ' + n + ' in ' + by.size + (by.size === 1 ? ' element' : ' elements') + ' · ⌘Z undoes');
  F.cur = null; search(true);
}
function setRep(on){ F.rep = on; bar.classList.toggle('rep-open', on); }
function openFind(withRep){
  const sel = getSelection(); let pre = '';
  if(sel.rangeCount && !sel.isCollapsed && ed().contains(sel.anchorNode)){ const t = sel.toString(); if(t && !/\n/.test(t) && t.length < 80) pre = t; }
  F.origin = MW.curBlock() || $('#editor .b.active');
  F.open = true; bar.classList.add('open'); if(withRep) setRep(true);
  fillSpeakers();
  if(pre) fq.value = pre;
  (withRep && fq.value ? fr : fq).focus(); fq.select();
  F.cur = null; search(false);
}
function closeFind(toEditor = true){
  if(!F.open) return;
  F.open = false; bar.classList.remove('open');
  if(HL){ CSS.highlights.delete('room-find'); CSS.highlights.delete('room-cur'); }
  if(!toEditor) return;
  const m = F.matches[F.idx];
  if(document.body.classList.contains('phone')){ document.activeElement?.blur(); if(m && m.b.isConnected) MW.jumpTo(m.b); return; } // stay at the match, keyboard down
  ed().focus();
  if(m && m.b.isConnected){ const r = rangeFor(m.b, m.s, m.e); if(r){ const s = getSelection(); s.removeAllRanges(); s.addRange(r); } }
}
bar.addEventListener('mousedown', e => { if(e.target.closest('button')) e.preventDefault(); });
bar.addEventListener('click', e => {
  const b = e.target.closest('button'); if(!b) return;
  if(b.dataset.opt){ F.opts[b.dataset.opt] = !F.opts[b.dataset.opt]; b.classList.toggle('on', F.opts[b.dataset.opt]); search(true); return; }
  const f = b.dataset.f;
  if(f === 'twist'){ setRep(!F.rep); (F.rep ? fr : fq).focus(); }
  else if(f === 'prev') step(-1);
  else if(f === 'next') step(1);
  else if(f === 'close') closeFind();
  else if(f === 'one') replaceOne();
  else if(f === 'all') replaceAll();
});
fq.addEventListener('input', () => { F.cur = null; search(false); });
ftype.addEventListener('change', () => { F.type = ftype.value; fillSpeakers(); search(true); });
fspk.addEventListener('change', () => { F.speaker = fspk.value; fillSpeakers(); search(true); });
[fq, fr].forEach(inp => inp.addEventListener('keydown', e => {
  const mod = e.metaKey || e.ctrlKey;
  if(e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); closeFind(); return; }
  if(e.key === 'Enter'){
    e.preventDefault();
    if(inp === fr){ mod && e.altKey ? replaceAll() : replaceOne(); }
    else if(mod && F.rep) replaceOne();
    else step(e.shiftKey ? -1 : 1);
  }
  if(e.key === 'Tab' && !e.shiftKey && inp === fq && F.rep){ e.preventDefault(); fr.focus(); }
  if(e.key === 'Tab' && e.shiftKey && inp === fr){ e.preventDefault(); fq.focus(); }
}));
let findTimer = null;
MW.on('change', () => { if(F.open){ clearTimeout(findTimer); findTimer = setTimeout(() => search(true), 160); } });
MW.on('load', () => { if(F.open){ F.cur = null; fillSpeakers(); search(true); } });

/* =========================================================
   2. NOTES — live on the block (meta.notes), drawn as margin overlays
   ========================================================= */
const notesOf = b => { const n = MW.getMeta(b).notes; return Array.isArray(n) ? n : []; };
function setNotes(b, arr){
  MW.commit();
  MW.setMeta(b, {notes: arr.length ? arr : undefined});
  MW.commit();
  renderMarks(); renderNotesPanel();
}
const marks = h('div', 'room-marks'); marks.setAttribute('aria-hidden', 'true');
const tip = h('div', 'room-tip'); document.body.appendChild(tip);
function renderMarks(){
  const sh = sheet(); if(!sh) return;
  if(marks.parentElement !== sh) sh.appendChild(marks);
  marks.innerHTML = '';
  MW.blocks().forEach(b => {
    if(!b.dataset.m) return;
    const ns = notesOf(b); if(!ns.length) return;
    const y = yIn(b, sh); if(y == null) return;
    const open = ns.filter(n => !n.done).length;
    const d = h('button', 'room-mark' + (open ? '' : ' done'));
    d.style.top = (y + 1) + 'px';
    if(ns.length > 1) d.dataset.n = ns.length;
    d._b = b;
    marks.appendChild(d);
  });
}
marks.addEventListener('mousedown', e => { if(e.target.closest('.room-mark')) e.preventDefault(); });
marks.addEventListener('click', e => { const m = e.target.closest('.room-mark'); if(m && m._b){ hideTip(); openNotePop(m._b, false); } });
marks.addEventListener('mouseover', e => {
  const m = e.target.closest('.room-mark'); if(!m || !m._b) return;
  const ns = notesOf(m._b); if(!ns.length) return;
  tip.innerHTML = ns.slice(0, 4).map(n => `<div class="room-tip-n${n.done ? ' done' : ''}">${escH(n.text)}</div>`).join('') + (ns.length > 4 ? `<div class="room-tip-more">+${ns.length - 4} more</div>` : '');
  const r = m.getBoundingClientRect();
  tip.style.top = (r.top - 4) + 'px';
  tip.style.left = Math.min(innerWidth - 280, r.right + 10) + 'px';
  tip.classList.add('show');
});
marks.addEventListener('mouseout', e => { if(e.target.closest('.room-mark')) hideTip(); });
function hideTip(){ tip.classList.remove('show'); }
function pulseMark(b){ [...marks.children].forEach(m => { if(m._b === b){ m.classList.remove('pulse'); void m.offsetWidth; m.classList.add('pulse'); } }); }

/* note popover */
const pop = h('div', 'room-pop glass'); pop.setAttribute('role', 'dialog');
document.body.appendChild(pop);
let popBlock = null, popCaret = null;
function blockLabel(b){
  const s = sceneOf(b);
  return MW.LABEL[b.dataset.t] + (s && s.dataset.n ? ' · Sc ' + s.dataset.n : '');
}
function openNotePop(b, focusNew = true){
  if(!b) return;
  if(document.body.classList.contains('phone') && MW.phoneNote){ MW.phoneNote(b, focusNew); return; }
  popBlock = b; const c = MW.caret(); popCaret = c && c.b === b ? c.off : null;
  const ns = notesOf(b);
  const snippet = MW.textOf(b).trim() || '(empty ' + MW.LABEL[b.dataset.t].toLowerCase() + ')';
  pop.innerHTML = `
    <div class="room-pop-head"><span class="room-lbl">Note</span><span class="room-pop-where">${escH(blockLabel(b))}</span><button class="room-ico room-pop-x" data-p="close" title="Close  esc">${ICON.x}</button></div>
    <div class="room-pop-snip" data-t="${b.dataset.t}">${escH(snippet.length > 120 ? snippet.slice(0, 118) + '…' : snippet)}</div>
    <div class="room-pop-list">${ns.map(n => `
      <div class="room-note${n.done ? ' done' : ''}" data-id="${escH(n.id)}">
        <button class="room-chk" data-p="done" title="${n.done ? 'Reopen' : 'Resolve'}">${ICON.check}</button>
        <div class="room-note-body"><div class="room-note-t">${escH(n.text)}</div><div class="room-note-m">${escH(ago(n.ts))}</div></div>
        <button class="room-ico room-del" data-p="del" title="Delete note">${ICON.trash}</button>
      </div>`).join('')}</div>
    <textarea class="room-pop-in" placeholder="${ns.length ? 'Add another note…' : 'Write a note on this line…'}" rows="3"></textarea>
    <div class="room-pop-foot"><span class="room-keys"><kbd>⌘↵</kbd> save <kbd>esc</kbd> close</span><span class="spacer"></span><button class="btn primary room-sm" data-p="add">Add note</button></div>`;
  const sh = sheet(), br = b.getBoundingClientRect(), sr = sh ? sh.getBoundingClientRect() : br;
  pop.classList.add('open');
  const pw = pop.offsetWidth, ph = pop.offsetHeight;
  let left = sr.right + 14, top;
  if(left + pw <= innerWidth - 12) top = br.top - 10;
  else {   // no room beside the page: sit just under the line, right-aligned to the text column
    left = Math.max(12, Math.min(innerWidth - pw - 12, br.right - pw + 20));
    top = br.bottom + 10; if(top + ph > innerHeight - 16) top = br.top - ph - 10;
  }
  top = Math.max(76, Math.min(top, innerHeight - ph - 16));
  pop.style.left = left + 'px'; pop.style.top = top + 'px';
  const ta = $('.room-pop-in', pop);
  if(focusNew || !ns.length) ta.focus({preventScroll:true});
}
function closeNotePop(back = true){
  if(!pop.classList.contains('open')) return;
  pop.classList.remove('open');
  const b = popBlock; popBlock = null;
  if(back && b && b.isConnected){ ed().focus(); MW.setCaret(b, popCaret != null ? Math.min(popCaret, MW.textOf(b).length) : MW.textOf(b).length); }
}
function addNote(){
  const ta = $('.room-pop-in', pop); const text = ta.value.trim(); const b = popBlock;
  if(!text || !b) return closeNotePop();
  setNotes(b, [...notesOf(b), {id:uid(), text, ts:Date.now(), done:false}]);
  closeNotePop(); pulseMark(b);
}
pop.addEventListener('click', e => {
  const btn = e.target.closest('[data-p]'); if(!btn || !popBlock) return;
  const p = btn.dataset.p, b = popBlock;
  if(p === 'close') return closeNotePop();
  if(p === 'add') return addNote();
  const id = btn.closest('.room-note') && btn.closest('.room-note').dataset.id;
  if(p === 'done'){ setNotes(b, notesOf(b).map(n => n.id === id ? Object.assign({}, n, {done:!n.done}) : n)); openNotePop(b, false); }
  if(p === 'del'){ const rest = notesOf(b).filter(n => n.id !== id); setNotes(b, rest); rest.length ? openNotePop(b, false) : closeNotePop(); }
});
pop.addEventListener('keydown', e => {
  if(e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); closeNotePop(); }
  else if(e.key === 'Enter' && (e.metaKey || e.ctrlKey)){ e.preventDefault(); addNote(); }
});
document.addEventListener('mousedown', e => {
  if(pop.classList.contains('open') && !pop.contains(e.target) && !e.target.closest('.room-mark')) closeNotePop(false);
}, true);
function noteForCurrent(){
  const b = MW.curBlock() || $('#editor .b.active');
  if(!b){ MW.toast('Put the caret on a line first'); return; }
  openNotePop(b, true);
}

/* Notes sidebar tab */
let notesPanel = null, notesFilter = 'open';
try { notesPanel = MW.addSidebarTab('notes', 'Notes'); notesPanel.classList.add('room-np'); } catch(err){ console.warn('[writersroom] sidebar tab', err); }
function renderNotesPanel(){
  if(!notesPanel || notesPanel.hidden) return;
  const groups = []; let cur = {scene:null, items:[]}; let open = 0, done = 0;
  MW.blocks().forEach(b => {
    if(b.dataset.t === 'scene'){ cur = {scene:b, items:[]}; groups.push(cur); }
    if(!b.dataset.m) return;
    notesOf(b).forEach(n => {
      n.done ? done++ : open++;
      if(notesFilter === 'open' && n.done) return;
      cur.items.push({b, n});
      if(!groups.includes(cur)) groups.unshift(cur);
    });
  });
  notesPanel.innerHTML = '';
  const head = h('div', 'room-np-head');
  head.innerHTML = `<div class="room-np-stat"><b>${open}</b><span>Open</span></div><div class="room-np-stat"><b>${done}</b><span>Resolved</span></div>
    <div class="room-mini-seg"><button data-nf="open" class="${notesFilter === 'open' ? 'on' : ''}">Open</button><button data-nf="all" class="${notesFilter === 'all' ? 'on' : ''}">All</button></div>`;
  notesPanel.appendChild(head);
  const filled = groups.filter(g => g.items.length);
  if(!filled.length){
    const em = h('div', 'room-np-empty');
    em.innerHTML = open + done && notesFilter === 'open' ? 'Every note is resolved. Clean slate.' : 'No notes yet.<span class="keys-only"><br>Put the caret on any line and press <kbd>⌘⇧M</kbd>.</span>';
    notesPanel.appendChild(em); return;
  }
  filled.forEach(g => {
    const gh = h('div', 'room-np-scene');
    gh.innerHTML = g.scene ? `<span class="n">${escH(g.scene.dataset.n || '')}</span><span class="h">${escH(document.body.classList.contains('phone') && [...document.querySelectorAll('#scenesPanel .scene-item')].find(x => x._block === g.scene)?.querySelector('.h')?.textContent || MW.textOf(g.scene) || '(untitled scene)')}</span>` : '<span class="h">Before first scene</span>';
    notesPanel.appendChild(gh);
    g.items.forEach(({b, n}) => {
      const it = h('div', 'room-np-item' + (n.done ? ' done' : ''));
      it.innerHTML = `<div class="room-np-t">${escH(n.text)}</div>
        <div class="room-np-m"><span>${escH(MW.LABEL[b.dataset.t])}</span><span>·</span><span>${escH(ago(n.ts))}</span><span class="spacer"></span>
        <button class="room-ico" data-a="done" title="${n.done ? 'Reopen' : 'Resolve'}">${ICON.check}</button><button class="room-ico" data-a="del" title="Delete">${ICON.trash}</button></div>`;
      it.onclick = e => {
        const a = e.target.closest('[data-a]');
        if(a && a.dataset.a === 'done'){ setNotes(b, notesOf(b).map(x => x.id === n.id ? Object.assign({}, x, {done:!x.done}) : x)); return; }
        if(a && a.dataset.a === 'del'){ setNotes(b, notesOf(b).filter(x => x.id !== n.id)); return; }
        MW.jumpTo(b); setTimeout(() => pulseMark(b), 60);
      };
      notesPanel.appendChild(it);
    });
  });
}
if(notesPanel) notesPanel.addEventListener('click', e => { const f = e.target.closest('[data-nf]'); if(f){ notesFilter = f.dataset.nf; renderNotesPanel(); } });
MW.on('tab', id => { if(id === 'notes') renderNotesPanel(); });
MW.on('refresh', () => { renderMarks(); renderNotesPanel(); });
window.addEventListener('resize', () => requestAnimationFrame(renderMarks));

/* =========================================================
   3. DRAFTS — snapshots, restore, compare (Myers diff)
   ========================================================= */
const MAX_SNAPS = 30, MAX_BYTES = 1.6e6;
function blocksWords(arr){ return arr.reduce((s, o) => s + wc(o.x), 0); }
function pruneSnaps(r){
  while(r.snapshots.length > MAX_SNAPS || (r.snapshots.length > 1 && JSON.stringify(r.snapshots).length > MAX_BYTES)){
    let i = r.snapshots.findIndex(s => s.auto); if(i < 0) i = 0;   // oldest auto first, then oldest
    r.snapshots.splice(i, 1);
  }
}
function takeSnapshot(name, auto = false){
  const r = room(); const blocks = MW.serialize();
  const snap = {id:uid(), name: name || 'Draft ' + (r.snapshots.filter(s => !s.auto).length + 1), ts:Date.now(), auto,
    title: JSON.parse(JSON.stringify(MW.state.title || {})), blocks, pages: MW.pages || 1, words: blocksWords(blocks),
    scenes: blocks.filter(o => o.t === 'scene').length};
  r.snapshots.push(snap); pruneSnaps(r); MW.emit('drafts-changed');
  MW.saveNow ? MW.saveNow() : MW.scheduleSave();
  return snap;
}
function restoreSnapshot(snap){
  takeSnapshot('Before restoring “' + snap.name + '”', true);
  MW.commit();
  MW.load(JSON.parse(JSON.stringify(snap.blocks)));
  MW.commit(); MW.scheduleSave(); goalsRebase();
  MW.toast('Restored “' + snap.name + '” · ⌘Z undoes');
}

/* save-snapshot modal */
const snapModal = h('div', 'modal-bg room-snapm');
snapModal.innerHTML = `<div class="modal glass">
  <div class="m-head"><label>Drafts</label><h2>Save a snapshot</h2></div>
  <div class="room-snap-meta"></div>
  <div class="field"><label>Name</label><input data-s="name" spellcheck="false" autocomplete="off"></div>
  <div class="row"><button class="btn ghost" data-s="list">View all drafts</button><span class="spacer"></span><button class="btn" data-s="cancel">Cancel</button><button class="btn primary" data-s="save">Save snapshot</button></div>
</div>`;
document.body.appendChild(snapModal);
const snapName = $('[data-s=name]', snapModal);
function openSnap(){
  MW.closeModals();
  const r = room(); const blocks = MW.serialize();
  snapName.value = 'Draft ' + (r.snapshots.filter(s => !s.auto).length + 1);
  $('.room-snap-meta', snapModal).innerHTML =
    `<span><b>${nf(MW.pages || 1)}</b> pages</span><span><b>${nf(blocksWords(blocks))}</b> words</span><span><b>${blocks.filter(o => o.t === 'scene').length}</b> scenes</span><span><b>${r.snapshots.length}</b> saved</span>`;
  snapModal.classList.add('open');
  setTimeout(() => { snapName.focus(); snapName.select(); }, 30);
}
function saveSnapFromModal(){
  takeSnapshot(snapName.value.trim());
  snapModal.classList.remove('open'); ed().focus();
  MW.toast('Version saved');
}
snapModal.addEventListener('mousedown', e => { if(e.target === snapModal) snapModal.classList.remove('open'); });
snapModal.addEventListener('click', e => {
  const s = e.target.closest('[data-s]'); if(!s) return;
  if(s.dataset.s === 'cancel') snapModal.classList.remove('open');
  if(s.dataset.s === 'save') saveSnapFromModal();
  if(s.dataset.s === 'list'){ snapModal.classList.remove('open'); openDrafts(); }
});
snapName.addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); saveSnapFromModal(); } });

/* Myers O(ND) diff over arrays of strings. Returns [['=',i,j] | ['-',i,-1] | ['+',-1,j]] */
function diffSeq(a, b){
  let s = 0; while(s < a.length && s < b.length && a[s] === b[s]) s++;
  let ea = a.length, eb = b.length; while(ea > s && eb > s && a[ea - 1] === b[eb - 1]){ ea--; eb--; }
  const A = a.slice(s, ea), B = b.slice(s, eb), N = A.length, M = B.length;
  let mid = [];
  if(!N) mid = B.map((_, j) => ['+', -1, j]);
  else if(!M) mid = A.map((_, i) => ['-', i, -1]);
  else {
    const max = N + M, off = max + 1, v = new Int32Array(2 * max + 3), trace = [], CAP = 2500;
    let found = -1;
    for(let d = 0; d <= Math.min(max, CAP); d++){
      trace.push(v.slice(off - d - 1, off + d + 2));
      for(let k = -d; k <= d; k += 2){
        let x = (k === -d || (k !== d && v[off + k - 1] < v[off + k + 1])) ? v[off + k + 1] : v[off + k - 1] + 1;
        let y = x - k;
        while(x < N && y < M && A[x] === B[y]){ x++; y++; }
        v[off + k] = x;
        if(x >= N && y >= M){ found = d; break; }
      }
      if(found >= 0) break;
    }
    if(found < 0) mid = [...A.map((_, i) => ['-', i, -1]), ...B.map((_, j) => ['+', -1, j])];
    else {
      let x = N, y = M; const ops = [];
      for(let d = found; d >= 0; d--){
        const vv = trace[d], g = k => vv[k + d + 1], k = x - y;
        const pk = (k === -d || (k !== d && g(k - 1) < g(k + 1))) ? k + 1 : k - 1;
        const px = g(pk), py = px - pk;
        while(x > px && y > py){ ops.push(['=', x - 1, y - 1]); x--; y--; }
        if(d > 0){ if(x === px) ops.push(['+', -1, y - 1]); else ops.push(['-', x - 1, -1]); }
        x = px; y = py;
      }
      mid = ops.reverse();
    }
  }
  const out = [];
  for(let i = 0; i < s; i++) out.push(['=', i, i]);
  mid.forEach(o => out.push([o[0], o[1] < 0 ? -1 : o[1] + s, o[2] < 0 ? -1 : o[2] + s]));
  for(let i = ea, j = eb; i < a.length; i++, j++) out.push(['=', i, j]);
  return out;
}
const tok = s => s.match(/\s+|[\p{L}\p{N}'’_-]+|[^\s\p{L}\p{N}]/gu) || [];
function wordDiff(a, b){
  const ta = tok(a), tb = tok(b), ops = diffSeq(ta, tb);
  let html = '', run = null, buf = '', eq = 0;
  const flush = () => { if(!buf) return; html += run === '=' ? escH(buf) : run === '-' ? '<del>' + escH(buf) + '</del>' : '<ins>' + escH(buf) + '</ins>'; buf = ''; };
  ops.forEach(([op, i, j]) => {
    const t = op === '+' ? tb[j] : ta[i];
    if(op === '=' && /\S/.test(t)) eq++;
    // whitespace between two changed tokens stays in the change run, so highlights read as phrases
    const o = op === '=' && !/\S/.test(t) && run && run !== '=' ? run : op;
    if(o !== run){ flush(); run = o; } buf += t;
  });
  flush();
  const na = ta.filter(t => /\S/.test(t)).length, nb = tb.filter(t => /\S/.test(t)).length;
  return {html, sim: (na + nb) ? 2 * eq / (na + nb) : 1};
}
function diffScripts(oldB, newB){
  const key = o => o.t + '\u0001' + o.x;
  const ops = diffSeq(oldB.map(key), newB.map(key));
  const rows = []; let i = 0;
  while(i < ops.length){
    if(ops[i][0] === '='){ rows.push({k:'eq', a:ops[i][1], b:ops[i][2]}); i++; continue; }
    const dels = [], ins = [];
    while(i < ops.length && ops[i][0] !== '='){ ops[i][0] === '-' ? dels.push(ops[i][1]) : ins.push(ops[i][2]); i++; }
    // pair similar blocks in the run as revisions, keep the rest as pure add/remove
    let di = 0, ii = 0;
    while(di < dels.length || ii < ins.length){
      if(di < dels.length && ii < ins.length){
        const A = oldB[dels[di]], B = newB[ins[ii]];
        const wd = wordDiff(A.x, B.x);
        if(wd.sim >= .34 || (A.t !== B.t && A.x === B.x)){ rows.push({k:'chg', a:dels[di], b:ins[ii], html:wd.html, ta:A.t, tb:B.t}); di++; ii++; continue; }
        // look ahead: is the insert similar to a later delete? then emit this delete first
        const laterDel = dels.slice(di + 1).some(x => wordDiff(oldB[x].x, B.x).sim >= .34);
        if(laterDel){ rows.push({k:'del', a:dels[di++]}); continue; }
        rows.push({k:'add', b:ins[ii++]}); continue;
      }
      if(di < dels.length) rows.push({k:'del', a:dels[di++]});
      else rows.push({k:'add', b:ins[ii++]});
    }
  }
  return rows;
}

/* drafts modal */
const dm = h('div', 'modal-bg room-dm-bg');
dm.innerHTML = `<div class="modal glass room-dm">
  <aside class="room-dl">
    <div class="m-head"><label>Writers' room</label><h2>Drafts</h2></div>
    <button class="btn primary room-dl-new" data-d="snap">${ICON.snap}<span>Snapshot now</span><kbd>⌘⇧S</kbd></button>
    <div class="room-dl-list"></div>
    <div class="room-dl-foot"></div>
  </aside>
  <section class="room-dv">
    <header class="room-dv-head">
      <div class="room-dv-title"><span class="room-lbl">Compare</span><div class="room-dv-pair"><b class="room-dv-a"></b><span class="room-arrow">→</span><span class="room-select"><select data-d="target"></select></span></div></div>
      <div class="room-dv-stats"></div>
      <label class="room-switch"><input type="checkbox" data-d="only" checked><i></i><span>Changes only</span></label>
      <button class="room-ico" data-d="close" title="Close  esc">${ICON.x}</button>
    </header>
    <div class="room-diff"></div>
  </section>
</div>`;
document.body.appendChild(dm);
let dSel = null, armed = null, armTimer = null;
const dList = $('.room-dl-list', dm), dDiff = $('.room-diff', dm), dTarget = $('[data-d=target]', dm), dOnly = $('[data-d=only]', dm);
function openDrafts(){
  MW.closeModals(); snapModal.classList.remove('open');
  const r = room();
  if(!dSel || !r.snapshots.find(s => s.id === dSel)) { const named = r.snapshots.filter(s => !s.auto); const pick = named[named.length - 1] || r.snapshots[r.snapshots.length - 1]; dSel = pick ? pick.id : null; }
  renderDraftList(); renderCompare();
  dm.classList.add('open');
}
function renderDraftList(){
  const r = room(); dList.innerHTML = '';
  if(!r.snapshots.length){
    dList.innerHTML = '<div class="room-np-empty">No snapshots yet.<br>Press <kbd>⌘⇧S</kbd> to freeze this draft, then come back to compare.</div>';
  }
  [...r.snapshots].reverse().forEach(s => {
    const it = h('div', 'room-dl-item' + (s.id === dSel ? ' on' : '') + (s.auto ? ' auto' : ''));
    it.innerHTML = `<div class="room-dl-nm"></div>
      <div class="room-dl-meta"><span>${escH(tsLabel(s.ts))}</span><span>${s.pages || '?'} pp</span><span>${nf(s.words || 0)} w</span></div>
      <div class="room-dl-acts"><button class="room-pill-btn" data-d="restore">${ICON.restore}<span>Restore</span></button><button class="room-pill-btn ghost" data-d="del">${ICON.trash}<span>Delete</span></button></div>`;
    $('.room-dl-nm', it).textContent = s.name;
    it._s = s; dList.appendChild(it);
  });
  const bytes = JSON.stringify(r.snapshots).length;
  $('.room-dl-foot', dm).innerHTML = `<span>${r.snapshots.length} / ${MAX_SNAPS} snapshots</span><span>${(bytes / 1024).toFixed(0)} KB</span>`;
}
function renderCompare(){
  const r = room(); const s = r.snapshots.find(x => x.id === dSel);
  const prevT = dTarget.value || 'current';
  dTarget.innerHTML = '<option value="current">Current draft</option>' + r.snapshots.filter(x => x.id !== dSel).reverse().map(x => `<option value="${escH(x.id)}">${escH(x.name)}</option>`).join('');
  dTarget.value = [...dTarget.options].some(o => o.value === prevT) ? prevT : 'current';
  $('.room-dv-a', dm).textContent = s ? s.name : '—';
  if(!s){ dDiff.innerHTML = '<div class="room-diff-empty">Save a snapshot to compare drafts side by side.</div>'; $('.room-dv-stats', dm).innerHTML = ''; return; }
  const tgt = dTarget.value === 'current' ? {blocks:MW.serialize()} : r.snapshots.find(x => x.id === dTarget.value);
  const A = s.blocks, B = tgt.blocks;
  const rows = diffScripts(A, B);
  let add = 0, del = 0, chg = 0;
  rows.forEach(x => x.k === 'add' ? add++ : x.k === 'del' ? del++ : x.k === 'chg' ? chg++ : 0);
  const dw = blocksWords(B) - blocksWords(A);
  $('.room-dv-stats', dm).innerHTML = `<span class="room-st add">+${add}<em>added</em></span><span class="room-st del">−${del}<em>cut</em></span><span class="room-st chg">~${chg}<em>revised</em></span><span class="room-st w">${dw >= 0 ? '+' : '−'}${nf(Math.abs(dw))}<em>words</em></span>`;
  const only = dOnly.checked, CTX = 1;
  const keep = rows.map(() => !only);
  if(only) rows.forEach((x, i) => { if(x.k !== 'eq') for(let j = Math.max(0, i - CTX); j <= Math.min(rows.length - 1, i + CTX); j++) keep[j] = true; });
  const frag = document.createDocumentFragment();
  const rowEl = x => {
    const el = h('div', 'room-dr ' + x.k);
    const t = x.k === 'add' ? B[x.b].t : x.k === 'del' ? A[x.a].t : x.k === 'chg' ? x.tb : A[x.a].t;
    const sign = {eq:'', add:'+', del:'−', chg:'~'}[x.k];
    const type = x.k === 'chg' && x.ta !== x.tb ? MW.LABEL[x.ta] + ' → ' + MW.LABEL[x.tb] : MW.LABEL[t];
    const txt = x.k === 'chg' ? x.html : escH((x.k === 'add' ? B[x.b] : A[x.a]).x) || '<span class="room-blank">(blank)</span>';
    el.innerHTML = `<span class="room-ln">${x.a >= 0 && x.a != null ? x.a + 1 : ''}</span><span class="room-ln">${x.b >= 0 && x.b != null ? x.b + 1 : ''}</span><span class="room-sg">${sign}</span><span class="room-ty">${escH(type)}</span><div class="room-tx" data-t="${t}">${txt}</div>`;
    return el;
  };
  let i = 0, changes = 0;
  while(i < rows.length){
    if(keep[i]){ frag.appendChild(rowEl(rows[i])); if(rows[i].k !== 'eq') changes++; i++; continue; }
    let j = i; while(j < rows.length && !keep[j]) j++;
    const hidden = rows.slice(i, j);
    const fold = h('button', 'room-fold');
    const sc = hidden.filter(x => A[x.a] && A[x.a].t === 'scene').length;
    fold.innerHTML = `<span>⋯ ${hidden.length} unchanged ${hidden.length === 1 ? 'element' : 'elements'}${sc ? ' · ' + sc + (sc === 1 ? ' scene' : ' scenes') : ''}</span><em>Expand</em>`;
    fold.onclick = () => { const f2 = document.createDocumentFragment(); hidden.forEach(x => f2.appendChild(rowEl(x))); fold.replaceWith(f2); };
    frag.appendChild(fold); i = j;
  }
  dDiff.innerHTML = '';
  if(!changes && only) dDiff.innerHTML = '<div class="room-diff-empty">No differences. These drafts are identical.</div>';
  else dDiff.appendChild(frag);
  dDiff.scrollTop = 0;
}
function disarm(){ if(armed){ armed.classList.remove('armed'); const sp = $('span', armed); if(sp) sp.textContent = armed.dataset.d === 'restore' ? 'Restore' : 'Delete'; armed = null; } }
dm.addEventListener('mousedown', e => { if(e.target === dm) dm.classList.remove('open'); });
dm.addEventListener('keydown', e => { if(e.key === 'Escape') dm.classList.remove('open'); });
dm.addEventListener('click', e => {
  const btn = e.target.closest('[data-d]'); const item = e.target.closest('.room-dl-item');
  const d = btn && btn.dataset.d;
  if(d === 'close'){ dm.classList.remove('open'); return; }
  if(d === 'snap'){ takeSnapshot(); dSel = room().snapshots[room().snapshots.length - 1].id; renderDraftList(); renderCompare(); MW.toast('Version saved'); return; }
  if(item && (d === 'restore' || d === 'del')){
    if(armed !== btn){ disarm(); armed = btn; btn.classList.add('armed'); $('span', btn).textContent = d === 'restore' ? 'Confirm' : 'Really?'; clearTimeout(armTimer); armTimer = setTimeout(disarm, 3200); return; }
    disarm();
    if(d === 'restore'){ restoreSnapshot(item._s); dm.classList.remove('open'); return; }
    const r = room(); r.snapshots = r.snapshots.filter(x => x !== item._s); if(dSel === item._s.id) dSel = null;
    MW.emit('drafts-changed'); MW.scheduleSave(); openDrafts(); return;
  }
  if(item && !btn){ dSel = item._s.id; disarm(); renderDraftList(); renderCompare(); }
});
dTarget.addEventListener('change', renderCompare);
dOnly.addEventListener('change', renderCompare);
MW.on('load', () => { dSel = null; if(dm.classList.contains('open')) openDrafts(); });

/* =========================================================
   4. WRITING GOALS — global across scripts (own localStorage key)
   ========================================================= */
const GKEY = 'moviewriter.room.goals';
let G; try { G = JSON.parse(localStorage.getItem(GKEY) || 'null'); } catch { G = null; }
if(!G || typeof G !== 'object') G = {};
G.kind = G.kind === 'pages' ? 'pages' : 'words';
G.words = +G.words > 0 ? +G.words : 1000; G.pages = +G.pages > 0 ? +G.pages : 3;
G.days = G.days && typeof G.days === 'object' ? G.days : {};
const saveG = () => { try { localStorage.setItem(GKEY, JSON.stringify(G)); } catch {} };
const dayKey = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const today = () => (G.days[dayKey()] = G.days[dayKey()] || {w:0, p:0});
const session = {w:0, start:Date.now()};
let base = null, gTimer = null;
const countWords = () => MW.blocks().reduce((s, b) => s + wc(MW.textOf(b)), 0);
function goalsRebase(){ base = countWords(); }
const goalVal = () => G.kind === 'pages' ? G.pages : G.words;
const dayVal = d => d ? (G.kind === 'pages' ? d.p : d.w) : 0;
function wordsPerPage(){ const p = MW.pages || 1; const w = base || countWords(); return p >= 3 ? Math.min(320, Math.max(110, w / p)) : 180; }
function track(){
  const w = countWords(); if(base == null){ base = w; return; }
  const d = w - base; base = w;
  if(d <= 0 || d > 400) return;          // deletions and big pastes/imports don't count as writing
  const t = today(); const was = dayVal(t) >= goalVal();
  t.w += d; t.p = +(t.p + d / wordsPerPage()).toFixed(3); session.w += d;
  // keep 120 days of history
  const keys = Object.keys(G.days).sort(); while(keys.length > 120) delete G.days[keys.shift()];
  saveG(); renderPill();
  
}
function streak(){
  const g = goalVal(); let cur = 0, best = 0, run = 0;
  const d = new Date(); const met = x => dayVal(G.days[dayKey(x)]) >= g;
  const c = new Date(d); if(!met(c)) c.setDate(c.getDate() - 1);
  while(met(c)){ cur++; c.setDate(c.getDate() - 1); }
  Object.keys(G.days).sort().forEach((k, i, arr) => {
    if(dayVal(G.days[k]) >= g){
      const prev = i > 0 ? new Date(arr[i - 1] + 'T12:00') : null, now = new Date(k + 'T12:00');
      run = prev && dayVal(G.days[arr[i - 1]]) >= g && Math.round((now - prev) / 864e5) === 1 ? run + 1 : 1;
      best = Math.max(best, run);
    } else run = 0;
  });
  return {cur, best:Math.max(best, cur)};
}
const fmtVal = v => G.kind === 'pages' ? (Math.round(v * 10) / 10).toString() : nf(v);
const pill = h('button', 'room-goal glass');
pill.title = 'Writing goals';
pill.innerHTML = `<svg class="room-ring" viewBox="0 0 36 36"><circle class="trk" cx="18" cy="18" r="14"/><circle class="val" cx="18" cy="18" r="14" pathLength="100"/></svg>
  <span class="room-goal-n"><b></b><s></s></span><span class="room-goal-u"></span><span class="room-goal-st" title="Day streak"></span>`;
/* daily goals pill removed 12-17: not shown */
const gp = h('div', 'room-gp glass');
document.body.appendChild(gp);
function renderPill(){
  const v = dayVal(today()), g = goalVal(), pct = Math.min(1, v / g);
  $('.val', pill).style.strokeDasharray = (pct * 100).toFixed(2) + ' 100';
  $('b', pill).textContent = fmtVal(v); $('s', pill).textContent = '/' + fmtVal(g);
  $('.room-goal-u', pill).textContent = G.kind;
  const st = streak().cur; const se = $('.room-goal-st', pill);
  se.textContent = st ? st + 'd' : ''; se.hidden = !st;
  pill.classList.toggle('hit', v >= g);
  if(gp.classList.contains('open')) renderGoalsPop();
}
function renderGoalsPop(){
  const t = today(), v = dayVal(t), g = goalVal(), pct = Math.min(1, v / g), st = streak();
  const mins = Math.max(1, Math.round((Date.now() - session.start) / 60000));
  const cells = [];
  for(let i = 29; i >= 0; i--){
    const d = new Date(); d.setDate(d.getDate() - i); const k = dayKey(d); const x = dayVal(G.days[k]);
    const r = x / g; const lvl = !x ? 0 : r >= 1 ? 4 : r >= .66 ? 3 : r >= .33 ? 2 : 1;
    cells.push(`<i class="l${lvl}${i === 0 ? ' today' : ''}" title="${d.toLocaleDateString(undefined, {weekday:'short', month:'short', day:'numeric'})} · ${fmtVal(x)} ${G.kind}"></i>`);
  }
  gp.innerHTML = `
    <div class="room-gp-head"><span class="room-lbl">Writing goals</span><span class="spacer"></span><button class="room-ico" data-g="close">${ICON.x}</button></div>
    <div class="room-gp-hero">
      <svg class="room-ring big" viewBox="0 0 36 36"><circle class="trk" cx="18" cy="18" r="15"/><circle class="val" cx="18" cy="18" r="15" pathLength="100" style="stroke-dasharray:${(pct * 100).toFixed(2)} 100"/></svg>
      <div class="room-gp-pct"><b>${Math.round(pct * 100)}<small>%</small></b><span>${fmtVal(v)} of ${fmtVal(g)} ${G.kind} today</span></div>
    </div>
    <div class="room-gp-stats">
      <div><label>Session</label><b>${nf(session.w)}</b><span>words · ${mins}m</span></div>
      <div><label>Streak</label><b>${st.cur}</b><span>${st.cur === 1 ? 'day' : 'days'}</span></div>
      <div><label>Best</label><b>${st.best}</b><span>${st.best === 1 ? 'day' : 'days'}</span></div>
    </div>
    <div class="room-gp-heat"><div class="room-gp-heat-h"><span class="room-lbl">Last 30 days</span><span class="room-gp-legend"><i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i></span></div><div class="room-heat">${cells.join('')}</div></div>
    <div class="room-gp-set">
      <span class="room-lbl">Daily goal</span>
      <div class="room-mini-seg"><button data-g="words" class="${G.kind === 'words' ? 'on' : ''}">Words</button><button data-g="pages" class="${G.kind === 'pages' ? 'on' : ''}">Pages</button></div>
      <input type="number" min="1" step="${G.kind === 'pages' ? 0.5 : 50}" value="${g}" data-g="val">
    </div>`;
}
pill.addEventListener('click', e => { e.stopPropagation(); gp.classList.toggle('open'); if(gp.classList.contains('open')) renderGoalsPop(); });
gp.addEventListener('click', e => {
  const b = e.target.closest('[data-g]'); if(!b) return; const g = b.dataset.g;
  if(g === 'close') gp.classList.remove('open');
  if(g === 'words' || g === 'pages'){ G.kind = g; saveG(); renderPill(); renderGoalsPop(); }
});
gp.addEventListener('change', e => {
  if(e.target.dataset.g !== 'val') return; const v = +e.target.value;
  if(v > 0){ G[G.kind] = v; saveG(); renderPill(); }
});
document.addEventListener('mousedown', e => { if(gp.classList.contains('open') && !gp.contains(e.target) && !pill.contains(e.target)) gp.classList.remove('open'); });
document.addEventListener('keydown', e => { if(e.key === 'Escape') gp.classList.remove('open'); });
MW.on('change', () => { clearTimeout(gTimer); gTimer = setTimeout(track, 900); });
MW.on('load', () => { clearTimeout(gTimer); goalsRebase(); renderPill(); });
MW.on('ready', () => { goalsRebase(); renderPill(); renderMarks(); });
setInterval(() => { if(gp.classList.contains('open')) renderGoalsPop(); else renderPill(); }, 60000);

/* =========================================================
   KEYS + COMMANDS
   ========================================================= */
window.addEventListener('keydown', e => {
  if(!(e.metaKey || e.ctrlKey)) return;
  const k = e.code === 'KeyF' ? 'f' : e.code === 'KeyS' ? 's' : e.code === 'KeyM' ? 'm' : '';
  const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  if(k === 'f' && !e.shiftKey){ stop(); if(e.altKey) openFind(true); else if(F.open && document.activeElement === fq){ fq.select(); } else openFind(false); }
  else if(k === 's' && e.shiftKey && !e.altKey){ stop(); openSnap(); }
  else if(k === 'm' && e.shiftKey && !e.altKey){ stop(); noteForCurrent(); }
}, true);

cmd('Writers’ room', 'Find', () => openFind(false), '⌘F');
cmd('Writers’ room', 'Find & replace', () => openFind(true), '⌥⌘F');
cmd('Writers’ room', 'Add note to current line', noteForCurrent, '⌘⇧M');
cmd('Writers’ room', 'Show notes', () => { const t = document.querySelector('.tabs button[data-tab=notes]'); if(t) t.click(); });
cmd('Writers’ room', 'Save draft snapshot', openSnap, '⌘⇧S');
cmd('Writers’ room', 'Drafts: compare & restore', openDrafts);

MW.room = {openFind, closeFind, openDrafts, openSnap, takeSnapshot, restoreSnapshot, diffScripts, noteForCurrent, openNotePop, notesOf, setNotes, pulseMark, ago, renderMarks, goals:() => G};
})();
