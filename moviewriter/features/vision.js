/* Vision: a floating image board for the script.
   Images live in IndexedDB. The script keeps every image id in state.extra.vision.pool (order = board order).
   An image can be tethered to one scene: the scene heading keeps its ids in meta.vision.ids.
   Untethered images are loose. Right click an image to tether it. */
(() => {
const mw = window.MW; if(!mw) return;
const DB = 'moviewriter-vision', STORE = 'img', MAX = 2000;
let dbp;
const db = () => dbp || (dbp = new Promise((res, rej) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE, {keyPath: 'id'});
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
}));
const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction(STORE, mode); const out = fn(t.objectStore(STORE)); t.oncomplete = () => res(out && out.result !== undefined ? out.result : out); t.onerror = () => rej(t.error); }); };
const urls = new Map();
async function url(id){
  if(urls.has(id)) return urls.get(id);
  const rec = await tx('readonly', s => s.get(id));
  const u = rec ? URL.createObjectURL(rec.blob) : '';
  urls.set(id, u); return u;
}
async function shrink(file){
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const type = /png|gif|webp/.test(file.type) && k === 1 && file.size < 1.5e6 ? file.type : 'image/jpeg';
  const blob = type === file.type ? file : await new Promise(r => c.toBlob(r, 'image/jpeg', .88));
  return {blob, w: c.width, h: c.height};
}
async function store(file){
  const id = 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const {blob, w, h} = await shrink(file);
  await tx('readwrite', s => s.put({id, blob, w, h, name: file.name || ''}));
  return id;
}

/* ---------- data ---------- */
const scenes = () => mw.blocks().filter(mw.isSceneHeading);
const sMeta = b => (mw.getMeta(b).vision) || {};
const ids = b => (sMeta(b).ids || []).slice();
function setIds(b, list){ const v = Object.assign(sMeta(b), {ids: list}); mw.setMeta(b, {vision: list.length ? v : undefined}); }
const ext = () => { const st = mw.state; st.extra = st.extra || {}; return (st.extra.vision = st.extra.vision || {pool: []}); };
function pool(){
  // every image in the script: pool order first, then anything tethered that the pool missed (older scripts, pasted scenes)
  const p = (ext().pool || []).slice(), seen = new Set(p);
  for(const b of scenes()) for(const id of ids(b)) if(!seen.has(id)){ seen.add(id); p.push(id); }
  return p;
}
function setPool(p){ ext().pool = p; mw.scheduleSave && mw.scheduleSave(); }
function sceneFor(id){ for(const b of scenes()) if(ids(b).includes(id)) return b; return null; }
const label = b => (b && mw.textOf(b).trim()) || 'Untitled scene';
const numOf = b => scenes().indexOf(b) + 1;
const pad = n => String(n).padStart(2, '0');
function sceneOf(b){ while(b && !mw.isSceneHeading(b)) b = b.previousElementSibling; return b || null; }
let edScene = null;
const here = () => { const s = sceneOf(mw.curBlock()); if(s) edScene = s; return edScene && edScene.isConnected ? edScene : s; };

async function addFiles(files, tetherTo){
  const imgs = [...files].filter(f => /^image\//.test(f.type)); if(!imgs.length) return;
  const p = pool(), added = [];
  for(const f of imgs){ try { const id = await store(f); p.push(id); added.push(id); } catch(e){ console.warn('[vision]', e); } }
  setPool(p);
  if(tetherTo) setIds(tetherTo, ids(tetherTo).concat(added));
  changed(); mw.toast && mw.toast(added.length === 1 ? 'Image added' : added.length + ' images added');
}
function tether(id, b){ const from = sceneFor(id); if(from === b) return; if(from) setIds(from, ids(from).filter(x => x !== id)); if(b) setIds(b, ids(b).concat(id)); changed(); }
function removeImg(id){ const from = sceneFor(id); if(from) setIds(from, ids(from).filter(x => x !== id)); setPool(pool().filter(x => x !== id)); changed(); }
function reorder(id, beforeId, scene){
  if(scene){ const a = ids(scene).filter(x => x !== id); const i = beforeId ? a.indexOf(beforeId) : -1; a.splice(i < 0 ? a.length : i, 0, id); setIds(scene, a); }
  else { const a = pool().filter(x => x !== id); const i = beforeId ? a.indexOf(beforeId) : -1; a.splice(i < 0 ? a.length : i, 0, id); setPool(a); }
  changed();
}

/* ---------- shared bits ---------- */
const el = (tag, cls, txt) => { const e = document.createElement(tag); if(cls) e.className = cls; if(txt != null) e.textContent = txt; return e; };
function picker(cb){ const i = el('input'); i.type = 'file'; i.accept = 'image/*'; i.multiple = true; i.onchange = () => cb(i.files); i.click(); }
let drag = null; // image id being dragged
function thumb(id, ctx = {}){
  const f = el('figure', 'vz-th'); f.draggable = true; f.dataset.id = id;
  const img = el('img'); img.alt = ''; img.decoding = 'async'; url(id).then(u => img.src = u); f.append(img);
  const sc = sceneFor(id);
  if(sc && ctx.badge !== false){ const t = el('span', 'vz-tag', pad(numOf(sc))); t.title = label(sc); f.append(t); }
  f.ondragstart = e => { drag = id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'vision:' + id); f.classList.add('drag'); };
  f.ondragend = () => { drag = null; f.classList.remove('drag'); document.querySelectorAll('.vz-over,.vz-drop').forEach(n => n.classList.remove('vz-over', 'vz-drop')); };
  f.ondragover = e => { if(drag && drag !== id){ e.preventDefault(); f.classList.add('vz-over'); } };
  f.ondragleave = () => f.classList.remove('vz-over');
  f.ondrop = e => { if(!drag) return; e.preventDefault(); e.stopPropagation(); f.classList.remove('vz-over');
    if(ctx.scene){ if(sceneFor(drag) !== ctx.scene) tether(drag, ctx.scene); reorder(drag, id, ctx.scene); } else reorder(drag, id, null); };
  f.onclick = () => lightbox(id, ctx.list);
  f.oncontextmenu = e => { e.preventDefault(); menu(id, e.clientX, e.clientY); };
  return f;
}
function dropTarget(node, getScene){
  node.addEventListener('dragover', e => { if(drag || [...(e.dataTransfer.types || [])].includes('Files')){ e.preventDefault(); node.classList.add('vz-drop'); } });
  node.addEventListener('dragleave', e => { if(!node.contains(e.relatedTarget)) node.classList.remove('vz-drop'); });
  node.addEventListener('drop', e => {
    node.classList.remove('vz-drop'); const sc = getScene ? getScene() : null;
    if(drag){ e.preventDefault(); if(sc !== undefined) tether(drag, sc); return; }
    if(e.dataTransfer.files.length){ e.preventDefault(); addFiles(e.dataTransfer.files, sc || null); }
  });
}

/* ---------- right-click menu ---------- */
let menuEl = null;
function closeMenu(){ menuEl?.remove(); menuEl = null; }
function menu(id, x, y){
  closeMenu(); menuEl = el('div', 'vz-menu'); menuEl.setAttribute('role', 'menu');
  const item = (txt, fn, cls) => { const b = el('button', 'vz-mi' + (cls ? ' ' + cls : ''), txt); b.onclick = () => { closeMenu(); fn(); }; menuEl.append(b); return b; };
  const cur = here(), on = sceneFor(id);
  item('Open', () => lightbox(id));
  menuEl.append(el('hr'));
  if(cur && cur !== on) item('Tether to ' + pad(numOf(cur)) + ' ' + label(cur), () => tether(id, cur));
  const sub = el('div', 'vz-sub');
  const q = el('input', 'vz-q'); q.placeholder = 'Tether to scene…'; q.spellcheck = false;
  const list = el('div', 'vz-sl');
  const fill = () => { list.innerHTML = ''; const t = q.value.trim().toLowerCase(); scenes().forEach((b, i) => { const l = label(b); if(t && !l.toLowerCase().includes(t) && !String(i + 1).startsWith(t)) return; const r = el('button', 'vz-mi vz-sc' + (b === on ? ' on' : '')); r.append(el('span', 'vz-n', pad(i + 1)), el('span', '', l)); r.onclick = () => { closeMenu(); tether(id, b); }; list.append(r); }); };
  q.oninput = fill; q.onkeydown = e => { if(e.key === 'Enter'){ list.querySelector('button')?.click(); } if(e.key === 'Escape') closeMenu(); e.stopPropagation(); };
  fill(); sub.append(q, list); menuEl.append(sub);
  if(on){ menuEl.append(el('hr')); item('Untether (make loose)', () => tether(id, null)); }
  menuEl.append(el('hr')); item('Remove image', () => removeImg(id), 'vz-danger');
  document.body.append(menuEl);
  const r = menuEl.getBoundingClientRect();
  menuEl.style.left = Math.min(x, innerWidth - r.width - 8) + 'px'; menuEl.style.top = Math.min(y, innerHeight - r.height - 8) + 'px';
  setTimeout(() => q.focus(), 0);
}
document.addEventListener('pointerdown', e => { if(menuEl && !menuEl.contains(e.target)) closeMenu(); }, true);

/* ---------- floating window ---------- */
const POS = 'moviewriter.vision.window';
const win = el('section', 'vz-win glass'); win.hidden = true; win.tabIndex = -1; win.setAttribute('aria-label', 'Vision');
win.innerHTML = '<header class="vz-wh"><span class="vz-kick">Vision</span><div class="vz-seg"></div><span class="vz-sp"></span><button class="vz-close" title="Close">×</button></header><div class="vz-body"></div><footer class="vz-foot"><button class="vz-link" data-a="add">Add images</button><button class="vz-link" data-a="board">Vision board</button></footer>';
document.body.append(win);
let view = 'all';
try { const s = JSON.parse(localStorage.getItem(POS) || '{}'); if(s.w){ win.style.width = s.w + 'px'; win.style.height = s.h + 'px'; } if(s.x != null){ win.style.left = s.x + 'px'; win.style.top = s.y + 'px'; } if(s.view) view = s.view; } catch {}
const keep = () => { const r = win.getBoundingClientRect(); try { localStorage.setItem(POS, JSON.stringify({x: r.left, y: r.top, w: r.width, h: r.height, view})); } catch {} };
const wh = win.querySelector('.vz-wh');
wh.addEventListener('pointerdown', e => {
  if(e.target.closest('button')) return;
  const r = win.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top; wh.setPointerCapture(e.pointerId);
  const mv = ev => { win.style.left = Math.max(0, Math.min(innerWidth - 80, ev.clientX - dx)) + 'px'; win.style.top = Math.max(28, Math.min(innerHeight - 40, ev.clientY - dy)) + 'px'; };
  const up = () => { wh.removeEventListener('pointermove', mv); wh.removeEventListener('pointerup', up); keep(); };
  wh.addEventListener('pointermove', mv); wh.addEventListener('pointerup', up);
});
new ResizeObserver(() => { if(!win.hidden) keep(); }).observe(win);
win.querySelector('.vz-close').onclick = () => toggle(false);
win.querySelector('[data-a=add]').onclick = () => picker(f => addFiles(f, view === 'scene' ? here() : null));
win.querySelector('[data-a=board]').onclick = openBoard;
dropTarget(win, () => view === 'scene' ? here() : undefined);
win.addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])]; if(f.length){ e.preventDefault(); addFiles(f, view === 'scene' ? here() : null); } });
function toggle(on = win.hidden){ win.hidden = !on; if(on){ renderWin(); win.focus(); } window.dispatchEvent(new Event('mw-vision')); }
function renderWin(){
  if(win.hidden) return;
  const seg = win.querySelector('.vz-seg'); seg.innerHTML = '';
  for(const [k, t] of [['all', 'All'], ['loose', 'Loose'], ['scene', 'This scene']]){ const b = el('button', k === view ? 'on' : '', t); b.onclick = () => { view = k; keep(); renderWin(); }; seg.append(b); }
  const body = win.querySelector('.vz-body'); const y = body.scrollTop; body.innerHTML = '';
  const cur = here();
  let list = pool();
  if(view === 'loose') list = list.filter(id => !sceneFor(id));
  if(view === 'scene'){
    const cap = el('div', 'vz-cap'); cap.append(el('span', 'vz-n', cur ? pad(numOf(cur)) : '—'), el('span', 'vz-h', cur ? label(cur) : 'Put the cursor in a scene')); body.append(cap);
    list = cur ? ids(cur) : [];
  }
  if(!list.length){
    const z = el('button', 'vz-empty');
    z.innerHTML = view === 'scene' ? '<b>No images for this scene</b><span>Drop images here, or right click any image and tether it.</span>' : view === 'loose' ? '<b>Nothing loose</b><span>Every image is tethered to a scene.</span>' : '<b>Drop images here</b><span>or click to add. Paste works too. Right click an image to tether it to a scene.</span>';
    z.onclick = () => picker(f => addFiles(f, view === 'scene' ? cur : null)); body.append(z); return;
  }
  const grid = el('div', 'vz-grid'); for(const id of list) grid.append(thumb(id, {scene: view === 'scene' ? cur : null, badge: view !== 'scene', list})); body.append(grid);
  body.scrollTop = y;
}
let lastScene = null;
document.addEventListener('selectionchange', () => { const s0 = sceneOf(mw.curBlock()); if(s0) edScene = s0; if(view !== 'scene' || win.hidden) return; const s = here(); if(s !== lastScene){ lastScene = s; renderWin(); } });

/* ---------- vision board (every scene) ---------- */
let boardEl = null, onlyWith = false;
function openBoard(){ if(!boardEl){ boardEl = el('div', 'vz-board'); boardEl.setAttribute('role', 'dialog'); boardEl.setAttribute('aria-label', 'Vision board'); document.body.append(boardEl); } boardEl.hidden = false; renderBoard(); }
function closeBoard(){ if(boardEl) boardEl.hidden = true; }
function row(title, num, list, scene, onLabel){
  const r = el('section', 'vz-row' + (list.length ? '' : ' vz-row-empty'));
  const lab = el('div', 'vz-rlab'); lab.append(el('span', 'vz-n', num), el('span', 'vz-h', title)); if(onLabel){ lab.title = 'Go to scene'; lab.onclick = onLabel; } else lab.classList.add('vz-static');
  const strip = el('div', 'vz-rstrip'); for(const id of list) strip.append(thumb(id, {scene, badge: false, list}));
  const add = el('button', 'vz-radd', '+'); add.title = 'Add images'; add.onclick = () => picker(f => addFiles(f, scene)); strip.append(add);
  dropTarget(r, () => scene); r.append(lab, strip); return r;
}
function renderBoard(){
  if(!boardEl || boardEl.hidden) return;
  const y = boardEl.querySelector('.vz-rows')?.scrollTop || 0; boardEl.innerHTML = '';
  const head = el('header', 'vz-bhead');
  const ti = el('div'); ti.append(el('span', 'vz-kick', 'Vision board'), el('h2', '', (document.getElementById('docName')?.value || 'Script').trim()));
  const tools = el('div', 'vz-btools');
  const only = el('label', 'vz-only'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = onlyWith; cb.onchange = () => { onlyWith = cb.checked; renderBoard(); }; only.append(cb, document.createTextNode(' Scenes with images'));
  const x = el('button', 'vz-close', '×'); x.title = 'Close'; x.onclick = closeBoard; tools.append(only, x); head.append(ti, tools); boardEl.append(head);
  const rows = el('div', 'vz-rows');
  const loose = pool().filter(id => !sceneFor(id));
  rows.append(row('Loose', '··', loose, null, null));
  scenes().forEach((b, i) => { const l = ids(b); if(onlyWith && !l.length) return; rows.append(row(label(b), pad(i + 1), l, b, () => { closeBoard(); mw.setCaret(b, 0); b.scrollIntoView({block: 'center'}); })); });
  boardEl.append(rows); rows.scrollTop = y;
}

/* ---------- lightbox ---------- */
let lb = null, lbList = [], lbAt = 0;
function lightbox(id, list){
  lbList = list && list.length ? list.slice() : pool(); lbAt = Math.max(0, lbList.indexOf(id));
  if(!lb){
    lb = el('div', 'vz-lb'); lb.innerHTML = '<img alt=""><div class="vz-lbcap"><span class="vz-n"></span><span class="vz-h"></span><span class="vz-c"></span></div><button class="vz-lbp" aria-label="Previous">‹</button><button class="vz-lbn" aria-label="Next">›</button>';
    lb.onclick = e => { if(e.target === lb) closeLb(); };
    lb.querySelector('.vz-lbp').onclick = () => stepLb(-1); lb.querySelector('.vz-lbn').onclick = () => stepLb(1);
    lb.querySelector('img').oncontextmenu = e => { e.preventDefault(); menu(lbList[lbAt], e.clientX, e.clientY); };
    document.body.append(lb);
  }
  lb.hidden = false; showLb();
}
function showLb(){
  const id = lbList[lbAt]; if(!id) return closeLb();
  url(id).then(u => lb.querySelector('img').src = u);
  const sc = sceneFor(id);
  lb.querySelector('.vz-n').textContent = sc ? pad(numOf(sc)) : 'Loose';
  lb.querySelector('.vz-h').textContent = sc ? label(sc) : '';
  lb.querySelector('.vz-c').textContent = (lbAt + 1) + ' / ' + lbList.length;
}
function stepLb(d){ if(!lbList.length) return; lbAt = (lbAt + d + lbList.length) % lbList.length; showLb(); }
function closeLb(){ if(lb) lb.hidden = true; }
document.addEventListener('keydown', e => {
  if(menuEl && e.key === 'Escape'){ closeMenu(); e.preventDefault(); e.stopPropagation(); return; }
  if(lb && !lb.hidden){ if(e.key === 'Escape'){ closeLb(); e.preventDefault(); e.stopPropagation(); } else if(e.key === 'ArrowRight'){ stepLb(1); e.preventDefault(); } else if(e.key === 'ArrowLeft'){ stepLb(-1); e.preventDefault(); } return; }
  if(boardEl && !boardEl.hidden && e.key === 'Escape'){ closeBoard(); e.preventDefault(); e.stopPropagation(); }
}, true);

/* ---------- board card covers (and drop an image on a card to tether it) ---------- */
function decorate(item){
  const b = item._b; if(!b || !item.classList.contains('board-card')) return;
  if(!item._vz){ item._vz = 1; dropTarget(item, () => item._b); }
  item.querySelector('.vz-cover')?.remove();
  const l = ids(b); if(!l.length) return;
  const c = el('div', 'vz-cover'); const im = el('img'); im.alt = ''; url(l[0]).then(u => im.src = u); c.append(im);
  if(l.length > 1) c.append(el('span', 'vz-count', String(l.length)));
  c.onclick = e => { e.stopPropagation(); lightbox(l[0], l); };
  item.prepend(c);
}
new MutationObserver(ms => { for(const m of ms) for(const n of m.addedNodes){ if(n.nodeType !== 1) continue; if(n.classList?.contains('board-item')) decorate(n); n.querySelectorAll?.('.board-item').forEach(decorate); } })
  .observe(document.body, {childList: true, subtree: true});

/* ---------- updates + commands ---------- */
let raf = 0;
function changed(){ cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { renderWin(); renderBoard(); document.querySelectorAll('.board-item.board-card').forEach(decorate); }); }
mw.on('refresh', () => { if(boardEl && !boardEl.hidden) renderBoard(); });
mw.on('load', () => changed());
mw.addMenuItem && mw.addMenuItem('View', 'Vision', () => toggle(), '⌥⌘V');
mw.addMenuItem && mw.addMenuItem('View', 'Vision board', openBoard);
document.addEventListener('keydown', e => { if(e.altKey && e.metaKey && e.code === 'KeyV'){ e.preventDefault(); toggle(); } });
mw.vision = {get isOpen(){ return !win.hidden; }, toggle, open: openBoard, close: closeBoard, add: addFiles, tether, ids, pool, sceneFor};
})();
