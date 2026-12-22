/* MOVIE WRITER feature module: board
   Index cards, outline and a freeform beat canvas, all bound to the real script.
   Owns: features/board.js, features/board.css, MW.state.extra.board */
(function(){
'use strict';
const MW = window.MW;
if(!MW){ console.warn('[board] MW not found'); return; }
const D = document;

/* ---------- constants ---------- */
const LS_MODE = 'moviewriter.board.mode';
const MODES = ['cards','outline','beats'];
const COLORS = ['red','amber','green','cyan','blue','violet','pink'];
const ORD = ['ONE','TWO','THREE','FOUR','FIVE','SIX','SEVEN','EIGHT','NINE','TEN','ELEVEN','TWELVE'];
const DEF_ACT = /^ACT (ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE|TEN|ELEVEN|TWELVE|\d+)$/;
const IE_RE = /^(INT\.?\/EXT|INT\/EXT|I\/E|INT|EXT|EST)\.?\s*/;
const SPRING = 'cubic-bezier(.2,1.25,.35,1)';
const ICON = {
  color:'<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="5.2"/><path d="M8 2.8v10.4" /></svg>',
  act:'<svg viewBox="0 0 16 16"><path d="M4 14V2.5"/><path d="M4 3h7.5l-1.8 2.6L11.5 8H4"/></svg>',
  plus:'<svg viewBox="0 0 16 16"><path d="M8 3v10M3 8h10"/></svg>',
  jump:'<svg viewBox="0 0 16 16"><path d="M6 3.5H3.5v9h9V10"/><path d="M9 3h4v4M13 3 7.5 8.5"/></svg>',
  x:'<svg viewBox="0 0 16 16"><path d="m4.5 4.5 7 7M11.5 4.5l-7 7"/></svg>',
  search:'<svg viewBox="0 0 16 16"><circle cx="7" cy="7" r="4.3"/><path d="m10.3 10.3 3.2 3.2"/></svg>',
  cards:'<svg viewBox="0 0 16 16"><rect x="2" y="2.5" width="5" height="4.5" rx="1"/><rect x="9" y="2.5" width="5" height="4.5" rx="1"/><rect x="2" y="9" width="5" height="4.5" rx="1"/><rect x="9" y="9" width="5" height="4.5" rx="1"/></svg>',
  outline:'<svg viewBox="0 0 16 16"><path d="M5.5 4h8M5.5 8h8M5.5 12h8"/><circle cx="2.8" cy="4" r=".6"/><circle cx="2.8" cy="8" r=".6"/><circle cx="2.8" cy="12" r=".6"/></svg>',
  beats:'<svg viewBox="0 0 16 16"><rect x="1.8" y="3" width="5.4" height="4" rx="1" transform="rotate(-6 4.5 5)"/><rect x="8.6" y="2" width="5.4" height="4" rx="1" transform="rotate(5 11.3 4)"/><rect x="5" y="9.2" width="5.4" height="4" rx="1" transform="rotate(-3 7.7 11.2)"/></svg>',
};

/* ---------- small helpers ---------- */
function el(tag, cls, txt){ const e = D.createElement(tag); if(cls) e.className = cls; if(txt != null) e.textContent = txt; return e; }
function iconBtn(name, tip, cls){ const b = el('button', 'board-ib' + (cls ? ' ' + cls : '')); b.type = 'button'; b.innerHTML = ICON[name]; b.dataset.tip = tip; b.setAttribute('aria-label', tip); return b; }
const pad = n => String(n).padStart(2, '0');
const disp = l => l.toLowerCase().replace(/(^|[\s\-:])([a-z])/g, (m, a, c) => a + c.toUpperCase());
const meta = b => MW.getMeta(b);
const headingOf = b => MW.textOf(b).toUpperCase().replace(/\s+/g, ' ').trim();
function todOf(h){
  if(MW.todOf) return MW.todOf(h);
  const tail = h.split(/\s+[-–—]\s+/).slice(1).join(' ');
  if(/NIGHT|EVENING|MIDNIGHT/.test(tail)) return 'night';
  if(/DAWN|SUNRISE|DAYBREAK|FIRST LIGHT/.test(tail)) return 'dawn';
  if(/DUSK|SUNSET|MAGIC HOUR|TWILIGHT/.test(tail)) return 'dusk';
  if(/DAY|MORNING|AFTERNOON|NOON/.test(tail)) return 'day';
  return '';
}
function fmt8(px){
  if(MW.eighths) return MW.eighths(px);
  const e = Math.max(1, Math.round(px / (MW.PAGE_H || 888) * 8)); const p = Math.floor(e / 8), r = e % 8;
  return (p ? p + (r ? ' ' : '') : '') + (r ? r + '/8' : '');
}
const hue = n => MW.hueOf ? MW.hueOf(n) : [...n].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 0);
function pageOf(b){ const p = MW.pageOf; return p && typeof p.get === 'function' ? (p.get(b) || '') : ''; }
function store(){
  const st = MW.state; if(!st.extra) st.extra = {};
  const x = st.extra.board || (st.extra.board = {});
  if(!Array.isArray(x.beats)) x.beats = [];
  if(!x.pan) x.pan = {x: 0, y: 0};
  return x;
}
function isEditable(n){ return !!n && n !== D.body && (n.isContentEditable || n.tagName === 'INPUT' || n.tagName === 'TEXTAREA'); }
function setEditable(n){ try { n.contentEditable = 'plaintext-only'; } catch { n.contentEditable = 'true'; } if(n.contentEditable !== 'plaintext-only') n.contentEditable = 'true'; }
function plainText(n){ return (n.innerText || '').replace(/ /g, ' ').replace(/\n+$/, ''); }

/* ---------- state ---------- */
let root = null, bar = null, strip = null, body = null, tip = null, pop = null;
let open = false;
let mode = MODES.includes(localStorage.getItem(LS_MODE)) ? localStorage.getItem(LS_MODE) : 'cards';
let filter = '';
let itemOf = new Map();          // scene block -> rendered item
let scroller = null;             // current scrollable scene area
let railScroller = null, canvas = null, world = null;
let pending = null, drag = null; // pointer state
let pendingRender = false, pendingFlip = null, flashBlock = null;
let lastModel = null, cachedMode = '', dirty = true, warmTimer;
let barKey = '', groupKeys = [], stripNodes = new Map();
function prepareLater(){
  dirty = true;
  clearTimeout(warmTimer);
  warmTimer = setTimeout(() => {
    if(!open && dirty && MW.pageMetrics){ if(!root) build(); render(); }
  }, 180);
}
const scrollMemo = {};

/* ---------- model ---------- */
function model(){
  const scenes = []; let cur = null;
  for(const b of MW.blocks()){
    const t = b.dataset.t;
    if(MW.isSceneHeading(b)){ cur = {b, px: 0, chars: []}; scenes.push(cur); }
    if(!cur) continue;

    if(t === 'character'){ const c = MW.cleanChar ? MW.cleanChar(MW.textOf(b)) : MW.textOf(b).toUpperCase().trim(); if(c && !cur.chars.includes(c)) cur.chars.push(c); }
  }
  const groups = []; let prevTod = '', total = 0;
  scenes.forEach((s, i) => {
    const h = headingOf(s.b), m = meta(s.b);
    s.n = s.b.dataset.n || i + 1; s.i = i; s.h = h; s.m = m;
    s.syn = m.synopsis || ''; s.color = COLORS.includes(m.color) ? m.color : '';
    let tod = todOf(h);
    if(!tod && /CONTINUOUS|SAME|LATER|MOMENTS|CONT'D/.test(h.split(/\s+[-–—]\s+/).slice(1).join(' '))) tod = prevTod;
    s.tod = tod; prevTod = tod;
    s.ie = ((h.match(IE_RE) || [''])[0]).replace(/[.\s]/g, '');
    s.loc = h.replace(IE_RE, '');
    const positions = MW.pageMetrics;
    s.px = MW.PAGE_H * ((positions.start.get(scenes[i+1]?.b) ?? positions.extent) - positions.start.get(s.b));
    s.len = fmt8(s.px); s.page = pageOf(s.b); total += s.px;
    if(i === 0 || m.act) groups.push({label: m.act || '', first: s, scenes: [], px: 0, i: groups.length});
    const g = groups[groups.length - 1]; g.scenes.push(s); g.px += s.px; s.g = g;
  });
  return {scenes, groups, total: total || 1};
}

/* ---------- build shell ---------- */
function build(){
  root = el('div', 'board-root'); root.tabIndex = -1; if(!MW.NATIVE) root.inert=true; root.id = 'board-panel'; root.setAttribute('role', 'tabpanel'); root.setAttribute('aria-labelledby', 'board-tab');
  bar = el('header', 'board-bar');
  const brand = el('div', 'board-brand');
  brand.append(el('h2', 'board-name'));
  const stats = el('div', 'board-stats');
  const seg = el('div', 'board-seg');
  MODES.forEach((m, i) => {
    const b = el('button'); b.type = 'button'; b.dataset.mode = m;
    b.innerHTML = ICON[m] + '<span></span>'; b.querySelector('span').textContent = m === 'cards' ? 'Cards' : m === 'outline' ? 'Outline' : 'Beats';
    b.onclick = () => setMode(m);
    seg.appendChild(b);
  });
  seg.appendChild(el('i', 'board-seg-glider'));
  const right = el('div', 'board-right');
  const search = el('label', 'board-search');
  search.innerHTML = ICON.search;
  const si = el('input'); si.placeholder = 'Filter'; si.spellcheck = false; si.setAttribute('aria-label', 'Filter scenes');
  const sc = el('span', 'board-search-ct');
  si.addEventListener('input', () => { filter = si.value.trim().toLowerCase(); applyFilter(); });
  si._esc = () => { if(si.value){ si.value = ''; filter = ''; applyFilter(); } else si.blur(); };
  search.append(si, sc);
  const three = el('button', 'board-btn', '3-Act'); three.type = 'button'; three.dataset.tip = 'Apply a three-act structure by page count';
  three.onclick = applyThreeAct;
  right.append(search, three);
  bar.append(brand, seg, right);
  strip = el('div', 'board-strip');
  body = el('div', 'board-body');
  root.append(bar, stats, strip, body);
  D.getElementById('document-workspace').appendChild(root);
  setMode(mode, false);
}

function renderBar(m){
  bar.querySelector('.board-name').textContent = MW.state.name || 'Untitled';
  const acts = m.groups.filter(g => g.label).length;
  const st = root.querySelector('.board-stats'); st.innerHTML = '';
  const stat = (v, l) => { const s = el('span'); s.append(el('b', '', v), el('em', '', l)); st.appendChild(s); };
  stat(MW.pages || Math.max(1, Math.round(m.total / (MW.PAGE_H || 888))), 'pages');
  stat(m.scenes.length, m.scenes.length === 1 ? 'scene' : 'scenes');
  if(m.scenes.length) stat(fmt8(m.total / m.scenes.length), 'avg');
  if(acts) stat(acts, acts === 1 ? 'act' : 'acts');
  if(mode === 'beats') stat(store().beats.length, 'beats');
}

function renderStrip(m){
  const next = new Map();
  strip.hidden = !m.scenes.length;
  m.scenes.forEach((s,i) => {
    let seg = stripNodes.get(s.b);
    if(!seg){
      seg = el('i','board-ss');
      seg.onmouseenter = () => {
        const scene = seg._scene;
        showTip(seg.getBoundingClientRect(),'SC '+pad(scene.n)+' · '+scene.len+' pg'+(scene.g.label?' · '+scene.g.label:''),scene.h||'Untitled scene','below',scene.syn);
      };
      seg.onmouseleave = hideTip;
      seg.onclick = () => reveal(s.b);
    }
    next.set(s.b,seg); seg._scene=s;
    if(strip.children[i]!==seg) strip.insertBefore(seg,strip.children[i]||null);
    const key = JSON.stringify([Math.round(s.px),s.tod,s.color,s.g.first===s && !!s.g.label]);
    if(seg._key===key) return;
    seg._key=key; seg.className='board-ss'; delete seg.dataset.tod;
    seg.style.flexGrow = Math.max(1, Math.round(s.px));
    if(s.tod) seg.dataset.tod = s.tod;
    if(s.color) seg.classList.add('board-c-' + s.color, 'board-has-c');
    if(s.g.first === s && s.g.label) seg.classList.add('board-ss-act');
  });
  for(const [block,node] of stripNodes) if(!next.has(block)) node.remove();
  stripNodes=next;
}

/* ---------- render ---------- */
function render(firsts){
  if(!root)return;
  dirty = false;
  pendingRender = false;
  if(scroller) scrollMemo[scroller.dataset.v] = scroller.scrollTop;
  closePop();
  const prev=lastModel, m=model();
  lastModel=m;
  const nextBar=JSON.stringify([MW.state.name,MW.pages,m.total,m.scenes.length,m.groups.filter(g=>g.label).length,mode,mode==='beats' && store().beats.length]);
  if(nextBar!==barKey){renderBar(m);barKey=nextBar;}
  renderStrip(m);
  const keys=m.groups.map(g=>JSON.stringify([g.label,g.scenes.length,fmt8(g.px),Math.round(100*g.px/m.total)]));
  const sameStructure=prev && cachedMode===mode && prev.scenes.length===m.scenes.length &&
    prev.scenes.every((s,i)=>s.b===m.scenes[i].b && s.g.i===m.scenes[i].g.i);
  if(sameStructure && scroller){
    const lanes=scroller.querySelectorAll('.board-lane');
    m.groups.forEach((g,i)=>{
      lanes[i]._g=g;
      const section=lanes[i].parentNode, header=section.querySelector('.board-act-head');
      if(keys[i]!==groupKeys[i] || section.querySelector('.board-act-input')){
        header?.remove();
        if(g.label || m.groups.length>1)section.prepend(actHead(g,i,m,scroller.dataset.v));
      }
      for(const scene of g.scenes){
        const old=itemOf.get(scene.b);
        if(old._key!==cardKey(scene))old.replaceWith(item(scene,old.dataset.variant));
      }
    });
    groupKeys=keys;
    if(filter)applyFilter();
    if(firsts)flipFrom(firsts);
    return;
  }
  const reusable=cachedMode===mode ? itemOf : new Map();
  cachedMode=mode; groupKeys=keys;
  body.innerHTML = ''; itemOf = new Map(); railScroller = null; canvas = null; world = null;
  if(mode === 'beats'){
    const split = el('div', 'board-split');
    split.appendChild(buildCanvas());
    const rail = el('aside', 'board-rail');
    const rh = el('div', 'board-rail-head');
    rh.append(el('span', 'board-kicker', 'Script'), el('span', 'board-rail-hint', 'Drop a beat between scenes to write it in'));
    scroller = railScroller = el('div', 'board-scroll board-v-compact'); scroller.dataset.v = 'compact';
    renderLanes(scroller, m, 'compact', reusable);
    rail.append(rh, scroller);
    split.appendChild(rail);
    body.appendChild(split);
    renderBeats();
  } else {
    scroller = el('div', 'board-scroll board-v-' + mode); scroller.dataset.v = mode;
    renderLanes(scroller, m, mode === 'cards' ? 'card' : 'row', reusable);
    body.appendChild(scroller);
  }
  scroller.scrollTop = scrollMemo[scroller.dataset.v] || 0;
  applyFilter();
  if(firsts) flipFrom(firsts);
  if(flashBlock){ const it = itemOf.get(flashBlock); flashBlock = null; if(it){ it.scrollIntoView({block: 'nearest'}); flash(it); } }
}

function renderLanes(sc, m, v, reusable){
  if(!m.scenes.length){
    const sec = el('section', 'board-act');
    const lane = el('div', 'board-lane');
    const empty = el('div', 'board-empty');
    empty.append(el('b', '', 'No scenes yet'), el('span', '', 'Write a slugline in the script, or add the first scene here.'));
    sec.appendChild(empty);
    if(v !== 'compact') lane.appendChild(addCard(lane));
    sec.appendChild(lane); sc.appendChild(sec);
    return;
  }
  m.groups.forEach((g, gi) => {
    const sec = el('section', 'board-act');
    const lane = el('div', 'board-lane'); lane._g = g;
    if(g.label || m.groups.length > 1) sec.appendChild(actHead(g, gi, m, v));
    for(const scene of g.scenes){
      const old = reusable.get(scene.b);
      const card = old && old._key===cardKey(scene) ? old : item(scene,v);
      itemOf.set(scene.b,card);
      lane.appendChild(card);
    }
    if(v !== 'compact') lane.appendChild(addCard(lane));
    sec.appendChild(lane); sc.appendChild(sec);
  });
}

function addCard(lane){
  const add = el('button', 'board-add'); add.type = 'button';
  add.innerHTML = ICON.plus + '<span>Scene</span>';
  add.onclick = () => openForm(lane, add);
  return add;
}

function actHead(g, gi, m, v){
  const h = el('header', 'board-act-head');
  const named = !!g.label;
  h.appendChild(el('span', 'board-act-idx', named ? pad(m.groups.filter(x => x.label).indexOf(g) + 1) : '··'));
  const lab = el('button', 'board-act-label' + (named ? '' : ' board-muted'), named ? disp(g.label) : (gi === 0 && m.groups.length > 1 ? 'Before act one' : 'Untitled act'));
  lab.type = 'button'; lab.dataset.tip = named ? 'Rename act' : 'Name this act';
  lab.onclick = () => renameAct(g, lab);
  h.appendChild(lab);
  const pct = Math.round(g.px / m.total * 100);
  h.appendChild(el('span', 'board-act-meta', g.scenes.length + ' sc · ' + fmt8(g.px) + ' pg · ' + pct + '%'));
  const barEl = el('span', 'board-act-bar'); const fill = el('i'); fill.style.width = Math.max(2, pct) + '%'; barEl.appendChild(fill);
  h.appendChild(barEl);
  if(named && v !== 'compact'){
    const rm = iconBtn('x', 'Remove act break', 'board-act-rm');
    rm.onclick = () => removeAct(g.first.b);
    h.appendChild(rm);
  }
  return h;
}

function cardKey(s){
  return JSON.stringify([s.h,s.n,s.i,s.len,s.page,s.color,s.tod,s.syn,s.g.first===s && !!s.g.label,s.chars,s.chars.slice(0,2).map(n=>MW.colorOf?.(n))]);
}
function item(s, v){
  const it = el('div', 'board-item board-' + v);
  it._b = s.b; it._s = s; it._key=cardKey(s); it.dataset.variant=v;
  if(s.tod) it.dataset.tod = s.tod;
  if(s.color) it.classList.add('board-c-' + s.color, 'board-has-c');
  it.style.setProperty('--i', Math.min(s.i, 40));
  itemOf.set(s.b, it);
  const num = el('span', 'board-num', pad(s.n));
  const head = el('span', 'board-head', s.loc || (s.h ? s.h : 'Untitled scene'));
  if(s.h){head.title=s.h;head.onclick=e=>{e.stopPropagation();MW.insights.location(s.h);};}
  if(!s.h) head.classList.add('board-muted');
  const len = el('span', 'board-len', s.len);
  if(v === 'card'){
    const top = el('div', 'board-card-top');
    top.append(num);
    if(s.ie) top.append(el('span', 'board-ie', s.ie));
    top.append(el('span', 'board-sp'), len);
    const foot = el('div', 'board-foot');
    foot.append(chips(s.chars, 2), el('span', 'board-sp'), el('span', 'board-pg', s.page ? 'p' + s.page : ''));
    it.append(el('i', 'board-edge'), top, head, synField(s), foot, tools(s, it));
  } else if(v === 'row'){
    const tick = el('i', 'board-tick');
    const ie = el('span', 'board-ie', s.ie || '—');
    it.append(num, tick, ie, head, synField(s), chips(s.chars, 2), len, el('span', 'board-pg', s.page ? 'p' + s.page : ''), tools(s, it));
  } else {
    it.append(num, el('i', 'board-tick'), head, len);
  }
  it.addEventListener('pointerdown', onItemDown);
  it.addEventListener('dblclick', e => { if(e.target.closest('.board-syn,.board-tools,button')) return; jump(s.b); });
  return it;
}

function chips(names, max){
  const w = el('span', 'board-chips');
  names.slice(0, max).forEach(n => { const c = el('span', 'board-chip'); c.appendChild(el('span', '', n)); c.style.setProperty('--h', hue(n)); if(MW.colorOf) c.style.setProperty('--cc', MW.colorOf(n)); c.title=n;c.onclick=e=>{e.stopPropagation();MW.insights.character(n);};w.appendChild(c); });
  if(names.length > max){ const more = el('span', 'board-chip board-more', '+' + (names.length - max)); more.dataset.tip = names.slice(max).join(', '); w.appendChild(more); }
  return w;
}

function synField(s){
  const d = el('div', 'board-syn'); setEditable(d);
  d.spellcheck = true; d.textContent = s.syn; d.dataset.ph = 'Add a synopsis…'; d.setAttribute('role','textbox'); d.setAttribute('aria-label','Scene synopsis');
  d.addEventListener('focus', () => { MW.commit(); it_(d).classList.add('board-editing'); });
  d.addEventListener('input', () => { const t = plainText(d); s.syn = t; MW.setMeta(s.b, {synopsis: t || null}); });
  d.addEventListener('keydown', e => { if(e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); d.blur(); } });
  d.addEventListener('blur', () => {
    MW.commit(); const it = it_(d); if(it) it.classList.remove('board-editing');
    if(!plainText(d).trim()) d.textContent = '';
    if(pendingRender) setTimeout(() => { if(!editingField()) render(); }, 0);
  });
  return d;
}
const it_ = n => n.closest('.board-item');

function tools(s, it){
  const w = el('div', 'board-tools');
  const color = iconBtn('color', 'Color'); color.onclick = () => colorPop(color, s);
  const isHead = s.g.first === s && !!s.g.label;
  const act = iconBtn('act', isHead ? 'Remove act break' : 'Start act here', isHead ? 'board-on' : '');
  act.onclick = () => isHead ? removeAct(s.b) : startAct(s.b);
  const ins = iconBtn('plus', 'Insert scene after'); ins.onclick = () => openForm(it.parentElement, it.nextElementSibling);
  const go = iconBtn('jump', 'Open in script'); go.onclick = () => jump(s.b);
  w.append(color, act, ins, go);
  w.addEventListener('pointerdown', e => e.stopPropagation());
  w.addEventListener('dblclick', e => e.stopPropagation());
  return w;
}

/* ---------- filter / flash / tip ---------- */
function applyFilter(){
  let hits = 0;
  itemOf.forEach(it => {
    const s = it._s; const hay = (s.h + ' ' + s.syn + ' ' + s.chars.join(' ')).toLowerCase();
    const miss = !!filter && !hay.includes(filter);
    it.classList.toggle('board-dim', miss); if(filter && !miss) hits++;
  });
  if(strip) [...strip.children].forEach((seg, i) => { const s = lastModel && lastModel.scenes[i]; const it = s && itemOf.get(s.b); seg.classList.toggle('board-dim', !!it && it.classList.contains('board-dim')); });
  const ct = bar && bar.querySelector('.board-search-ct'); if(ct) ct.textContent = filter ? hits + '/' + itemOf.size : '';
}
function flash(it){ it.classList.remove('board-flash'); void it.offsetWidth; it.classList.add('board-flash'); setTimeout(() => it.classList.remove('board-flash'), 1300); }
function reveal(b){ const it = itemOf.get(b); if(!it) return; it.scrollIntoView({block: 'center', behavior: 'smooth'}); flash(it); }

function showTip(r, kicker, text, side, sub){
  if(!tip){ tip = el('div', 'board-tip'); D.body.appendChild(tip); }
  tip.innerHTML = '';
  tip.append(el('span', 'board-tip-k', kicker), el('span', 'board-tip-t', text));
  if(sub) tip.append(el('span', 'board-tip-s', sub));
  tip.classList.add('show');
  const tw = tip.offsetWidth, th = tip.offsetHeight;
  let x, y;
  if(side === 'right'){ x = r.right + 12; y = r.top + r.height / 2 - th / 2; }
  else { x = r.left + r.width / 2 - tw / 2; y = r.bottom + 10; }
  x = Math.max(8, Math.min(innerWidth - tw - 8, x)); y = Math.max(8, Math.min(innerHeight - th - 8, y));
  tip.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
}
function hideTip(){ if(tip) tip.classList.remove('show'); }

/* ---------- color popover ---------- */
function colorPop(btn, s){
  closePop();
  pop = el('div', 'board-pop');
  ['', ...COLORS].forEach(c => {
    const sw = el('button', 'board-sw' + (c ? ' board-c-' + c : ' board-sw-none')); sw.type = 'button';
    sw.dataset.tip = c || 'none'; if((s.color || '') === c) sw.classList.add('on');
    sw.onclick = () => {
      MW.commit(); MW.setMeta(s.b, {color: c || null}); MW.commit();
      s.color = c;
      const it = itemOf.get(s.b);
      if(it){ COLORS.forEach(k => it.classList.remove('board-c-' + k)); it.classList.toggle('board-has-c', !!c); if(c) it.classList.add('board-c-' + c); }
      render();
      closePop();
    };
    pop.appendChild(sw);
  });
  root.appendChild(pop);
  const r = btn.getBoundingClientRect();
  pop.style.left = Math.min(innerWidth - pop.offsetWidth - 8, r.left + r.width / 2 - pop.offsetWidth / 2) + 'px';
  pop.style.top = (r.bottom + 8) + 'px';
  requestAnimationFrame(() => pop && pop.classList.add('show'));
}
function closePop(){ if(pop){ pop.remove(); pop = null; } }

/* ---------- acts ---------- */
function renumberActs(){
  let k = 0;
  MW.blocks().forEach(b => {
    if(!MW.isSceneHeading(b)) return;
    const a = meta(b).act; if(!a) return;
    if(DEF_ACT.test(a)){ const want = 'ACT ' + (ORD[k] || k + 1); if(want !== a) MW.setMeta(b, {act: want}); }
    k++;
  });
}
function setAct(b, label){ MW.commit(); MW.setMeta(b, {act: label}); renumberActs(); MW.commit(); MW.scheduleSave(); render(); }
function removeAct(b){
  const lab = meta(b).act;
  MW.commit(); MW.setMeta(b, {act: null}); renumberActs(); MW.commit(); MW.scheduleSave(); render();
  if(lab) MW.toast(lab + ' merged · ⌘Z to undo');
}
function startAct(b){
  let k = 0; for(const x of MW.blocks()){ if(x === b) break; if(MW.isSceneHeading(x) && meta(x).act) k++; }
  setAct(b, 'ACT ' + (ORD[k] || k + 1));
  const it = itemOf.get(b); const lab = it && it.closest('.board-act').querySelector('.board-act-label');
  if(lab) renameAct(it.parentElement._g, lab);
}
function renameAct(g, lab){
  if(!g) return;
  const inp = el('input', 'board-act-input'); inp.value = g.label; inp.placeholder = 'ACT NAME'; inp.spellcheck = false;
  lab.replaceWith(inp); inp.focus(); inp.select();
  let done = false;
  const finish = save => {
    if(done) return; done = true;
    const v = inp.value.trim().toUpperCase();
    if(save && v && v !== g.label) setAct(g.first.b, v);
    else if(save && !v && g.label) removeAct(g.first.b);
    else render();
  };
  inp.addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); finish(true); } });
  inp.addEventListener('blur', () => finish(true));
  inp._esc = () => finish(false);
}
function applyThreeAct(){
  const m = model();
  if(m.scenes.length < 3){ MW.toast('Need at least three scenes'); return; }
  MW.commit();
  let cum = 0; const marks = [0, -1, -1];
  m.scenes.forEach((s, i) => {
    if(marks[1] < 0 && i > 0 && cum >= m.total * 0.25) marks[1] = i;
    if(marks[2] < 0 && i > marks[1] && marks[1] > 0 && cum >= m.total * 0.75) marks[2] = i;
    cum += s.px;
  });
  if(marks[1] < 0) marks[1] = 1;
  if(marks[2] < 0 || marks[2] <= marks[1]) marks[2] = Math.min(m.scenes.length - 1, marks[1] + 1);
  m.scenes.forEach((s, i) => { const k = marks.indexOf(i); MW.setMeta(s.b, {act: k >= 0 ? 'ACT ' + ORD[k] : null}); });
  MW.commit(); MW.scheduleSave(); render();
  MW.toast('Three-act structure applied · ⌘Z to undo');
}

/* ---------- script mutations ---------- */
function rectsOf(sc){ const map = new Map(); if(sc) sc.querySelectorAll('.board-item').forEach(e => { if(e._b) map.set(e._b, e.getBoundingClientRect()); }); return map; }
function flipFrom(first){
  const list = [];
  itemOf.forEach((e, b) => { const r0 = first.get(b); if(r0) list.push([e, r0, e.getBoundingClientRect()]); });
  list.forEach(([e, r0, r1]) => {
    const dx = r0.left - r1.left, dy = r0.top - r1.top;
    if(Math.abs(dx) + Math.abs(dy) > 1) e.animate([{transform: 'translate(' + dx + 'px,' + dy + 'px)'}, {transform: 'none'}], {duration: 460, easing: SPRING});
  });
}
function flipLive(sc, mutate){
  const els = [...sc.querySelectorAll('.board-item, .board-add, .board-act-head, .board-newform')];
  const first = els.map(e => e.getBoundingClientRect());
  els.forEach(e => e.getAnimations().forEach(a => { if(a.id === 'flip') a.cancel(); }));
  mutate();
  const last = els.map(e => e.getBoundingClientRect());
  els.forEach((e, i) => {
    const dx = first[i].left - last[i].left, dy = first[i].top - last[i].top;
    if(Math.abs(dx) + Math.abs(dy) > 1){ const a = e.animate([{transform: 'translate(' + dx + 'px,' + dy + 'px)'}, {transform: 'none'}], {duration: 380, easing: SPRING}); a.id = 'flip'; }
  });
}
const isItem = (c, except) => c && c.classList && c.classList.contains('board-item') && !c.classList.contains('board-ghost') && c !== except;
// where does a slot element (ghost, form, placeholder) sit in script terms?
function targetOf(slot){
  const lane = slot.parentElement;
  let n = slot.nextElementSibling; while(n && !isItem(n, slot)) n = n.nextElementSibling;
  let p = slot.previousElementSibling; while(p && !isItem(p, slot)) p = p.previousElementSibling;
  const g = lane && lane._g;
  if(n) return {before: n._b, first: !p, takeAct: !p && !!meta(n._b).act, g};
  const lanes = [...lane.closest('.board-scroll').querySelectorAll('.board-lane')];
  for(let j = lanes.indexOf(lane) + 1; j < lanes.length; j++){
    const f = [...lanes[j].children].find(c => isItem(c, slot));
    if(f) return {before: f._b, first: !p, takeAct: false, g};
  }
  return {before: null, first: !p, takeAct: false, g};
}
function nextSceneAfter(b){ const r = MW.sceneRange(b); return r[r.length - 1].nextElementSibling; }
function moveSceneTo(b, t){
  const m = meta(b), origG = lastModel && lastModel.scenes.find(s => s.b === b);
  const next = nextSceneAfter(b);
  const ops = [];
  const stayingHead = m.act && t.g && origG && t.g === origG.g && t.first;
  if(m.act && !stayingHead){
    if(next && !meta(next).act) ops.push(() => { MW.setMeta(next, {act: m.act}); MW.setMeta(b, {act: null}); });
    else { ops.push(() => MW.setMeta(b, {act: null})); MW.toast(m.act + ' had no other scenes · removed'); }
  }
  const willHaveAct = m.act && stayingHead;
  if(t.takeAct && t.before && !willHaveAct){
    const lab = meta(t.before).act;
    ops.push(() => { MW.setMeta(b, {act: lab}); MW.setMeta(t.before, {act: null}); });
  }
  const sameOrder = next === t.before;
  if(sameOrder && !ops.length) return false;
  const first = rectsOf(scroller);
  MW.commit();
  ops.forEach(f => f());
  if(!sameOrder){
    const frag = D.createDocumentFragment(); MW.sceneRange(b).forEach(x => frag.appendChild(x));
    if(t.before) MW.ed.insertBefore(frag, t.before); else MW.ed.appendChild(frag);
  }
  renumberActs();
  pendingFlip = first;
  MW.refreshNow(); MW.commit(); MW.scheduleSave();
  if(pendingFlip){ pendingFlip = null; render(first); }
  if(!sameOrder) MW.toast('Scene ' + pad(b.dataset.n || '') + ' moved');
  return true;
}
function insertScene(t, heading, syn, color){
  const m = {}; if(syn) m.synopsis = syn; if(color) m.color = color;
  const first = rectsOf(scroller);
  MW.commit();
  if(t.takeAct && t.before){ const a = meta(t.before).act; if(a){ m.act = a; MW.setMeta(t.before, {act: null}); } }
  const sb = MW.mk('scene', heading || 'UNTITLED SCENE', m), ab = MW.mk('action', '');
  if(t.before){ MW.ed.insertBefore(sb, t.before); MW.ed.insertBefore(ab, t.before); } else MW.ed.append(sb, ab);
  flashBlock = sb; pendingFlip = first;
  MW.refreshNow(); MW.commit(); MW.scheduleSave();
  if(pendingFlip){ pendingFlip = null; render(first); }
  return sb;
}

/* ---------- new scene form ---------- */
function openForm(lane, ref){
  if(!lane) return;
  root.querySelectorAll('.board-newform').forEach(f => f._cancel && f._cancel());
  const f = el('div', 'board-newform' + (mode === 'outline' ? ' board-newform-row' : ''));
  const k = el('span', 'board-kicker', 'New scene');
  const hi = el('input', 'board-nf-h'); hi.placeholder = 'INT. LOCATION - DAY'; hi.spellcheck = false;
  const ti = el('textarea', 'board-nf-s'); ti.placeholder = 'What happens'; ti.rows = 2;
  const hint = el('div', 'board-nf-hint'); hint.innerHTML = '<kbd>↵</kbd> add <kbd>esc</kbd> cancel';
  f.append(k, hi, ti, hint);
  let done = false;
  const cancel = () => { if(done) return; done = true; flipLive(lane.closest('.board-scroll'), () => f.remove()); };
  const submit = () => {
    if(done) return;
    const h = hi.value.trim().toUpperCase(), s = ti.value.trim();
    if(!h && !s) return cancel();
    done = true; const t = targetOf(f); f.remove();
    insertScene(t, h, s);
  };
  f._cancel = cancel;
  hi._esc = ti._esc = cancel;
  hi.addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); if(e.metaKey || e.ctrlKey) submit(); else ti.focus(); } });
  ti.addEventListener('keydown', e => { if(e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); submit(); } });
  f.addEventListener('focusout', e => { if(!f.contains(e.relatedTarget)) setTimeout(() => { if(!f.contains(D.activeElement)) submit(); }, 0); });
  flipLive(lane.closest('.board-scroll'), () => lane.insertBefore(f, ref || null));
  hi.focus();
  f.scrollIntoView({block: 'nearest'});
}

/* ---------- drag engine: scenes ---------- */
function onItemDown(e){
  if(e.button !== 0 || drag) return;
  const t = e.target;
  if(t.closest('button, input, textarea, .board-tools')) return;
  const syn = t.closest('.board-syn'); if(syn && D.activeElement === syn) return;
  pending = {kind: 'scene', src: e.currentTarget, x: e.clientX, y: e.clientY};
  listen();
}
function listen(){ window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp); }
function unlisten(){ window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp); }
function onMove(e){
  if(pending && !drag){
    if(Math.hypot(e.clientX - pending.x, e.clientY - pending.y) < 5) return;
    startDrag(e);
  }
  if(!drag) return;
  e.preventDefault();
  drag.vx = drag.vx * 0.6 + (e.clientX - drag.px) * 0.4;
  drag.px = e.clientX; drag.py = e.clientY; drag.dirty = true;
}
function startDrag(e){
  const p = pending; pending = null;
  const src = p.src; const r = src.getBoundingClientRect();
  if(isEditable(D.activeElement)) D.activeElement.blur();
  getSelection().removeAllRanges(); hideTip(); closePop();
  const float = src.cloneNode(true);
  float.classList.remove('board-item', 'board-ghost', 'board-editing', 'board-flash');
  float.classList.add('board-float');
  float.querySelectorAll('[contenteditable]').forEach(n => n.removeAttribute('contenteditable'));
  float.style.width = r.width + 'px'; float.style.height = r.height + 'px';
  root.appendChild(float);
  src.classList.add('board-ghost');
  D.body.classList.add('board-dragging');
  drag = {kind: p.kind, src, float, ox: p.x - r.left, oy: p.y - r.top, px: e.clientX, py: e.clientY, vx: 0, tilt: 0, dirty: true, slot: null,
    scope: p.kind === 'scene' ? src.closest('.board-scroll') : railScroller, bt: p.bt};
  if(p.kind === 'beat') src.classList.add('board-beat-lifted');
  loop();
}
function loop(){
  if(!drag || drag.landing) return;
  const d = drag;
  d.tilt += (Math.max(-7, Math.min(7, d.vx * 0.5)) - d.tilt) * 0.18;
  d.vx *= 0.9;
  d.float.style.transform = 'translate(' + (d.px - d.ox) + 'px,' + (d.py - d.oy) + 'px) rotate(' + d.tilt.toFixed(2) + 'deg) scale(1.035)';
  const sc = d.scope;
  if(sc){
    const r = sc.getBoundingClientRect(); const inX = d.px > r.left - 40 && d.px < r.right + 40;
    let v = 0;
    if(inX && d.py < r.top + 70) v = -Math.ceil((r.top + 70 - d.py) / 5);
    else if(inX && d.py > r.bottom - 70) v = Math.ceil((d.py - (r.bottom - 70)) / 5);
    if(v){ const before = sc.scrollTop; sc.scrollTop += Math.max(-26, Math.min(26, v)); if(sc.scrollTop !== before) d.dirty = true; }
  }
  if(d.dirty){ d.dirty = false; updateSlot(); }
  requestAnimationFrame(loop);
}
function findSlot(sc, px, py, grid){
  const lanes = [...sc.querySelectorAll('.board-lane')]; if(!lanes.length) return null;
  let lane = null, best = Infinity;
  lanes.forEach(l => {
    const r = l.getBoundingClientRect();
    const dy = py < r.top - 36 ? r.top - 36 - py : py > r.bottom ? py - r.bottom : 0;
    const dx = px < r.left ? r.left - px : px > r.right ? px - r.right : 0;
    const dd = dy * 4 + dx; if(dd < best){ best = dd; lane = l; }
  });
  const lr = lane.getBoundingClientRect(); const lx = px - lr.left, ly = py - lr.top;
  const items = [...lane.children].filter(c => isItem(c));
  let ref = null;
  for(const o of items){
    const top = o.offsetTop, left = o.offsetLeft, w = o.offsetWidth, h = o.offsetHeight;
    const before = grid ? (ly < top || (ly < top + h && lx < left + w / 2)) : ly < top + h / 2;
    if(before){ ref = o; break; }
  }
  return {lane, ref: ref || lane.querySelector(':scope > .board-add')};
}
function updateSlot(){
  const d = drag;
  if(d.kind === 'scene'){
    const s = findSlot(d.scope, d.px, d.py, mode === 'cards');
    if(!s) return;
    if(d.src.parentElement === s.lane && d.src.nextElementSibling === s.ref) return;
    if(s.ref === d.src) return;
    flipLive(d.scope, () => s.lane.insertBefore(d.src, s.ref));
  } else if(d.kind === 'beat'){
    const rail = railScroller; if(!rail) return;
    const r = rail.parentElement.getBoundingClientRect();
    const over = d.px > r.left && d.px < r.right && d.py > r.top && d.py < r.bottom;
    d.float.classList.toggle('board-float-drop', over);
    rail.parentElement.classList.toggle('board-rail-hot', over);
    if(!over){ if(d.slot){ const sl = d.slot; d.slot = null; flipLive(rail, () => sl.remove()); } return; }
    const s = findSlot(rail, d.px, d.py, false); if(!s) return;
    if(!d.slot){ d.slot = el('div', 'board-item board-ghost board-compact board-slotnew'); d.slot.textContent = 'New scene'; }
    if(d.slot.parentElement === s.lane && d.slot.nextElementSibling === s.ref) return;
    flipLive(rail, () => s.lane.insertBefore(d.slot, s.ref));
  }
}
function onUp(){
  unlisten();
  if(pending && !drag){ pending = null; return; }
  if(!drag || drag.landing) return;
  finishDrag();
}
function endDragVisuals(){ D.body.classList.remove('board-dragging'); if(railScroller) railScroller.parentElement.classList.remove('board-rail-hot'); }
function finishDrag(){
  const d = drag; d.landing = true;
  const land = d.kind === 'beat' ? (d.slot || null) : d.src;
  const done = () => {
    d.float.remove(); drag = null; endDragVisuals();
    if(d.kind === 'scene'){ d.src.classList.remove('board-ghost'); moveSceneTo(d.src._b, targetOf(d.src)); }
    else dropBeat(d);
    if(pendingRender && !editingField()) render();
  };
  if(land){
    const r = land.getBoundingClientRect();
    const sx = r.width / d.float.offsetWidth, sy = r.height / d.float.offsetHeight;
    const a = d.float.animate([{transform: d.float.style.transform, opacity: 1},
      {transform: 'translate(' + r.left + 'px,' + r.top + 'px) rotate(0deg) scale(' + sx + ',' + sy + ')', opacity: d.kind === 'beat' ? 0.2 : 1}],
      {duration: 240, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'forwards'});
    a.onfinish = done;
  } else done();
}
function cancelDrag(){
  unlisten(); pending = null;
  if(!drag) return;
  const d = drag; drag = null; d.float.remove(); if(d.slot) d.slot.remove(); endDragVisuals();
  d.src.classList.remove('board-ghost', 'board-beat-lifted');
  if(open) render();
}

/* ---------- beats canvas ---------- */
function buildCanvas(){
  canvas = el('div', 'board-canvas');
  world = el('div', 'board-world');
  canvas.appendChild(world);
  const ctl = el('div', 'board-canvas-ctl');
  const add = el('button', 'board-btn board-btn-hot'); add.type = 'button'; add.innerHTML = ICON.plus + '<span>Beat</span>';
  add.onclick = () => { const r = canvas.getBoundingClientRect(); const pan = store().pan; addBeat(r.width / 2 - 110 - pan.x + (Math.random() * 60 - 30), r.height / 2 - 50 - pan.y + (Math.random() * 60 - 30)); };
  const center = el('button', 'board-btn'); center.type = 'button'; center.textContent = 'Recenter';
  center.onclick = recenter;
  ctl.append(add, center);
  canvas.appendChild(ctl);
  const hint = el('div', 'board-canvas-hint');
  hint.append(el('b', '', 'Beat canvas'), el('span', '', document.body.classList.contains('phone') ? 'Tap + Beat to pin one. Drag it onto the script below to turn it into a scene.' : 'Double-click anywhere to pin a beat. Drag across empty space to pan. Drop a beat on the script rail to turn it into a scene.'));
  canvas.appendChild(hint);
  canvas.addEventListener('dblclick', e => {
    if(e.target !== canvas && e.target !== world) return;
    const r = canvas.getBoundingClientRect(); const pan = store().pan;
    addBeat(e.clientX - r.left - pan.x - 20, e.clientY - r.top - pan.y - 20);
  });
  canvas.addEventListener('pointerdown', e => {
    if(e.button !== 0 || (e.target !== canvas && e.target !== world)) return;
    if(isEditable(D.activeElement)) D.activeElement.blur();
    const pan = store().pan; const s = {x: e.clientX, y: e.clientY, px: pan.x, py: pan.y};
    canvas.classList.add('board-panning');
    const mv = ev => { pan.x = s.px + ev.clientX - s.x; pan.y = s.py + ev.clientY - s.y; applyPan(); };
    const up = () => { canvas.classList.remove('board-panning'); window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); MW.scheduleSave(); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  });
  let wheelT = null;
  canvas.addEventListener('wheel', e => {
    e.preventDefault(); const pan = store().pan; pan.x -= e.deltaX; pan.y -= e.deltaY; applyPan();
    clearTimeout(wheelT); wheelT = setTimeout(() => MW.scheduleSave(), 400);
  }, {passive: false});
  return canvas;
}
function applyPan(){
  if(!world) return; const p = store().pan;
  world.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px)';
  canvas.style.backgroundPosition = p.x + 'px ' + p.y + 'px';
}
function recenter(){
  const bs = store().beats; const p = store().pan;
  if(!bs.length || !canvas){ p.x = 0; p.y = 0; applyPan(); return; }
  const minX = Math.min(...bs.map(b => b.x)), maxX = Math.max(...bs.map(b => b.x + 220));
  const minY = Math.min(...bs.map(b => b.y)), maxY = Math.max(...bs.map(b => b.y + 110));
  const r = canvas.getBoundingClientRect();
  p.x = Math.round(r.width / 2 - (minX + maxX) / 2); p.y = Math.round(r.height / 2 - (minY + maxY) / 2);
  world.style.transition = 'transform .5s var(--ease)'; canvas.style.transition = 'background-position .5s var(--ease)';
  applyPan(); setTimeout(() => { if(world) world.style.transition = ''; if(canvas) canvas.style.transition = ''; }, 520);
  MW.scheduleSave();
}
function renderBeats(focusId){
  if(!world) return;
  world.innerHTML = '';
  const bs = store().beats;
  canvas.classList.toggle('board-canvas-empty', !bs.length);
  bs.forEach(bt => world.appendChild(beatEl(bt)));
  applyPan();
  if(focusId){ const n = [...world.children].find(c => c._bt && c._bt.id === focusId); if(n){ n.classList.add('board-beat-new'); n.querySelector('.board-beat-text').focus(); } }
}
function beatEl(bt){
  const d = el('div', 'board-beat board-c-' + (COLORS.includes(bt.color) ? bt.color : 'amber'));
  d._bt = bt; d.style.left = bt.x + 'px'; d.style.top = bt.y + 'px';
  const grip = el('div', 'board-beat-grip'); grip.appendChild(el('span', 'board-kicker', 'Beat'));
  const del = iconBtn('x', 'Delete beat', 'board-beat-del'); grip.appendChild(del);
  const tx = el('div', 'board-beat-text'); setEditable(tx); tx.textContent = bt.text || ''; tx.dataset.ph = 'What happens…';
  tx.addEventListener('input', () => { bt.text = plainText(tx); MW.scheduleSave(); });
  tx.addEventListener('keydown', e => { if(e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); tx.blur(); } });
  tx.addEventListener('blur', () => { if(!plainText(tx).trim()) tx.textContent = ''; });
  const sw = el('div', 'board-beat-sw');
  COLORS.forEach(c => {
    const b = el('button', 'board-sw board-c-' + c + (bt.color === c ? ' on' : '')); b.type = 'button'; b.setAttribute('aria-label', c);
    b.onclick = () => { bt.color = c; MW.scheduleSave(); COLORS.forEach(k => d.classList.remove('board-c-' + k)); d.classList.add('board-c-' + c); sw.querySelectorAll('.board-sw').forEach(x => x.classList.toggle('on', x === b)); };
    sw.appendChild(b);
  });
  del.onclick = () => {
    const bs = store().beats; const i = bs.indexOf(bt); if(i < 0) return;
    bs.splice(i, 1); MW.scheduleSave();
    d.animate([{opacity: 1, transform: 'scale(1)'}, {opacity: 0, transform: 'scale(.9)'}], {duration: 160, easing: 'ease-in'}).onfinish = () => { renderBeats(); renderBar(lastModel || model()); };
  };
  [del, sw].forEach(n => n.addEventListener('pointerdown', e => e.stopPropagation()));
  d.append(grip, tx, sw);
  d.addEventListener('dblclick', e => e.stopPropagation());
  d.addEventListener('pointerdown', e => {
    if(e.button !== 0 || drag) return;
    if(e.target.closest('.board-beat-text') && D.activeElement === tx) return;
    pending = {kind: 'beat', src: d, bt, x: e.clientX, y: e.clientY};
    listen();
  });
  return d;
}
function addBeat(x, y){
  const bs = store().beats;
  const used = bs.length ? bs[bs.length - 1].color : 'blue';
  const bt = {id: 'bt' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), x: Math.round(x), y: Math.round(y), text: '', color: COLORS[(COLORS.indexOf(used) + 1) % COLORS.length]};
  bs.push(bt); MW.scheduleSave();
  renderBeats(bt.id); renderBar(lastModel || model());
  return bt;
}
function dropBeat(d){
  const bt = d.bt;
  if(d.slot && d.slot.parentElement){
    const t = targetOf(d.slot); d.slot.remove();
    const lines = (bt.text || '').split('\n'); let heading = '', syn = (bt.text || '').trim();
    if(MW.SCENE_RE && MW.SCENE_RE.test(lines[0].trim())){ heading = lines[0].trim().toUpperCase(); syn = lines.slice(1).join(' ').trim(); }
    const bs = store().beats; const i = bs.indexOf(bt); if(i >= 0) bs.splice(i, 1);
    const sb = insertScene(t, heading, syn, bt.color);
    MW.toast('Beat became scene ' + pad(sb.dataset.n || ''));
    return;
  }
  d.src.classList.remove('board-ghost', 'board-beat-lifted');
  if(!canvas) return;
  const r = canvas.getBoundingClientRect(); const pan = store().pan;
  if(d.px >= r.left && d.px <= r.right && d.py >= r.top && d.py <= r.bottom){
    bt.x = Math.round(d.px - d.ox - r.left - pan.x); bt.y = Math.round(d.py - d.oy - r.top - pan.y);
    d.src.style.left = bt.x + 'px'; d.src.style.top = bt.y + 'px';
    MW.scheduleSave();
  }
}

/* ---------- open / close ---------- */
function setMode(m, rerender = true){
  if(!MODES.includes(m)) return;
  if(drag) cancelDrag();
  mode = m; localStorage.setItem(LS_MODE, m);
  if(!root) return;
  root.dataset.mode = m;
  const seg = bar.querySelector('.board-seg');
  seg.style.setProperty('--i', MODES.indexOf(m));
  seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
  if(open && rerender){ scroller = null; render(); root.focus({preventScroll: true}); }
}
function openBoard(m, focusBoard = true){
  MW.insights.close();
  MW.refreshIfPending();
  if(!root) build();
  if(m && m !== mode) setMode(m, false);
  if(open){ if(dirty || cachedMode!==mode)render(); if(focusBoard)root.focus({preventScroll:true}); return; }
  open = true;
  MW.closeModals && MW.closeModals();
  if(dirty || cachedMode!==mode)render();
  const previous = root.querySelector('.board-cur');
  let scene = MW.curBlock();
  while(scene && !MW.isSceneHeading(scene)) scene = scene.previousElementSibling;
  const current = itemOf.get(scene);
  // Center the card while the cached layout is still valid.
  if(current && current!==previous)current.scrollIntoView({block:'center'});
  if(previous!==current){
    previous?.classList.remove('board-cur');
    current?.classList.add('board-cur');
  }
  D.body.classList.add('board-open'); MW.emit('document-view', 'board');
  if(!MW.NATIVE) root.inert=false; root.classList.add('open');
  if(focusBoard)root.focus({preventScroll: true});
}
function closeBoard(){
  if(!open) return;
  cancelDrag(); closePop(); hideTip();
  if(isEditable(D.activeElement) && root.contains(D.activeElement)) D.activeElement.blur();
  open = false;
  if(!MW.NATIVE) root.inert=true; root.classList.remove('open');
  D.body.classList.remove('board-open'); MW.emit('document-view', 'script');
}
function toggleBoard(){ open ? closeBoard() : openBoard(); }
function jump(b){ closeBoard(); MW.jumpTo(b); }
function editingField(){ const a = D.activeElement; return !!(root && a && root.contains(a) && body.contains(a) && isEditable(a)); }

/* ---------- keyboard ---------- */
window.addEventListener('keydown', e => {
  const mod = e.metaKey || e.ctrlKey;
  if(mod && e.shiftKey && !e.altKey && (e.code === 'KeyB' || e.key.toLowerCase() === 'b')){
    e.preventDefault(); e.stopPropagation(); toggleBoard(); return;
  }
  if(!open) return;
  if(D.querySelector('.modal-bg.open')) return;
  if(e.key === 'Escape'){
    e.preventDefault();
    if(drag || pending){ cancelDrag(); return; }
    if(pop){ closePop(); return; }
    const a = D.activeElement;
    if(a && root.contains(a) && a !== root){ if(a._esc) a._esc(); else a.blur(); if(D.activeElement === D.body) root.focus({preventScroll: true}); return; }
    closeBoard(); return;
  }
  if(mod && !e.altKey && !isEditable(D.activeElement)){
    const k = e.key.toLowerCase();
    if(k === 'z' || k === 'y'){
      e.preventDefault(); e.stopPropagation();
      (k === 'y' || e.shiftKey) ? MW.doRedo() : MW.doUndo();
      root.focus({preventScroll: true});
      if(open && !pendingRender) render();
      return;
    }
    if(k === 'f' && !e.shiftKey){ e.preventDefault(); e.stopPropagation(); const si = bar.querySelector('.board-search input'); si.focus(); si.select(); return; }
  }
  if(!mod && !isEditable(D.activeElement) && /^[123]$/.test(e.key) && !e.altKey){ setMode(MODES[+e.key - 1]); e.preventDefault(); }
}, true);

D.addEventListener('pointerdown', e => { if(pop && !pop.contains(e.target)) closePop(); }, true);

/* ---------- core hooks ---------- */
MW.on('change', () => { if(!open)prepareLater(); });
MW.on('refresh', () => {
  decorateScenesPanel();
  if(!open){prepareLater();return;}
  if(drag || editingField()){ pendingRender = true; return; }
  const f = pendingFlip; pendingFlip = null;
  render(f || undefined);
});
MW.on('load', () => {
  if(open)closeBoard();
  lastModel=null; cachedMode=''; barKey=''; scrollMemo.cards=scrollMemo.outline=scrollMemo.compact=0;
  scroller=null; prepareLater();
});

// scene-panel synopsis tooltip
function decorateScenesPanel(){
  D.querySelectorAll('#scenesPanel .scene-item').forEach(x => {
    const b = x._block; if(!b) return;
    const m = meta(b);
    x.classList.toggle('board-has-syn', !!m.synopsis);
    if(m.synopsis) x.removeAttribute('title');
    if(COLORS.includes(m.color)){ x.classList.add('board-has-c'); COLORS.forEach(k => x.classList.toggle('board-c-' + k, k === m.color)); }
    else { x.classList.remove('board-has-c'); COLORS.forEach(k => x.classList.remove('board-c-' + k)); }
  });
}
function hookScenesPanel(){
  const sp = D.getElementById('scenesPanel'); if(!sp || sp._boardTip) return; sp._boardTip = true;
  let curItem = null;
  sp.addEventListener('mouseover', e => {
    const it = e.target.closest('.scene-item');
    if(it === curItem) return; curItem = it;
    if(!it || !it._block || D.body.classList.contains('board-dragging')) return hideTip();
    const m = meta(it._block); if(!m.synopsis) return hideTip();
    if(it.hasAttribute('title')) it.removeAttribute('title');
    const len = it.querySelector('.p'); const b = it._block;
    showTip(it.getBoundingClientRect(), 'SC ' + pad(b.dataset.n || '') + (len && len.textContent ? ' · ' + len.textContent + ' pg' : '') + (m.act ? ' · ' + m.act : ''), m.synopsis, 'right');
  });
  sp.addEventListener('mouseleave', () => { curItem = null; hideTip(); });
  sp.addEventListener('dragstart', hideTip);
}

// typing into the script (e.g. a scene jump from the command bar) closes the board
function hookEditor(){
  const ed = MW.ed; if(!ed) return;
  ed.addEventListener('focus', () => { if(open) setTimeout(() => { if(open && D.activeElement === ed) closeBoard(); }, 0); });
}

function addCommands(){
  const add = (g, label, fn, kbd) => { try { MW.addMenuItem(g, label, fn, kbd || ''); } catch(err){ /* command bar unavailable */ } };
  add('view', 'Board', toggleBoard, '⌘⇧B');
  add('view', 'Board: Index cards', () => openBoard('cards'));
  add('view', 'Board: Outline', () => openBoard('outline'));
  add('view', 'Board: Beat canvas', () => openBoard('beats'));
  add('tools', 'Board: Apply three-act structure', () => { openBoard(); applyThreeAct(); });
  add('tools', 'Board: New beat', () => { openBoard('beats'); requestAnimationFrame(() => { const r = canvas && canvas.getBoundingClientRect(); const p = store().pan; if(r) addBeat(r.width / 2 - 110 - p.x, r.height / 2 - 50 - p.y); }); });
}

let inited = false;
function init(){ if(inited) return; inited = true; addCommands(); hookScenesPanel(); hookEditor(); decorateScenesPanel(); }
MW.on('ready', init);
if(D.readyState !== 'loading' && MW.state && MW.state.id) init();

MW.board = {open: openBoard, close: closeBoard, toggle: toggleBoard, get isOpen(){ return open; }, render: () => render(), setMode};
})();
