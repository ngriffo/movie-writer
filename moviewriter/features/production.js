'use strict';
// MOVIE WRITER feature module: production
// Revision mode, locked scene numbers, breakdown tagging, production reports, stripboard export.
(function(){
  const MW = window.MW; if(!MW) return;
  const ed = MW.ed;
  const $ = s => document.querySelector(s);
  const h = s => String(s == null ? '' : s).replace(/[&<>"]/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));
  const PAGE_H = MW.PAGE_H || 888;

  /* ================= constants ================= */
  const REV = [
    {id:'White', c:'#f2f1ec'}, {id:'Blue', c:'#6c9dff'}, {id:'Pink', c:'#ff8fc8'},
    {id:'Yellow', c:'#ffdc4a'}, {id:'Green', c:'#4fd98a'}, {id:'Goldenrod', c:'#e2a52c'},
    {id:'Buff', c:'#e4c995'}, {id:'Salmon', c:'#ff8e74'}, {id:'Cherry', c:'#e8335d'},
  ];
  const revColor = id => (REV.find(r => r.id === id) || REV[1]).c;
  const CATS = [
    {id:'cast', label:'Cast', key:'C', c:'#ff4b3a'},
    {id:'extras', label:'Extras', key:'E', c:'#35d07f'},
    {id:'props', label:'Props', key:'P', c:'#b98cff'},
    {id:'wardrobe', label:'Wardrobe', key:'W', c:'#ffb547'},
    {id:'makeup', label:'Makeup/Hair', key:'H', c:'#ff8fc8'},
    {id:'vehicles', label:'Vehicles', key:'V', c:'#6c9dff'},
    {id:'animals', label:'Animals', key:'A', c:'#c9a06b'},
    {id:'stunts', label:'Stunts', key:'S', c:'#ff7a29'},
    {id:'sfx', label:'SFX', key:'X', c:'#2fd4c8'},
    {id:'vfx', label:'VFX', key:'F', c:'#8f7bff'},
    {id:'setdressing', label:'Set Dressing', key:'D', c:'#a3d65c'},
    {id:'sound', label:'Sound', key:'N', c:'#5cc8ff'},
    {id:'music', label:'Music', key:'U', c:'#f5d547'},
  ];
  const CAT = Object.fromEntries(CATS.map(c => [c.id, c]));
  const catOf = id => CAT[id] || CATS.find(c => c.label.toLowerCase() === String(id).toLowerCase());

  const prod = () => { const ex = MW.state.extra || (MW.state.extra = {}); return ex.production || (ex.production = {}); };
  const revState = () => { const p = prod(); return p.rev || (p.rev = {on:false, color:'Blue'}); };
  // bulk-safe meta write: no scheduleSave per block (caller saves once)
  function rawMeta(b, patch){
    const m = Object.assign(MW.getMeta(b), patch);
    Object.keys(m).forEach(k => (m[k] === undefined || m[k] === null || m[k] === '') && delete m[k]);
    if(Object.keys(m).length) b.dataset.m = JSON.stringify(m); else delete b.dataset.m;
  }
  const scenesOf = (bl = MW.blocks()) => bl.filter(b => MW.isSceneHeading(b));
  function sceneOfBlock(b){ while(b && !MW.isSceneHeading(b)) b = b.previousElementSibling; return b || null; }
  let lastBlock = null;
  document.addEventListener('selectionchange', () => { const c = document.activeElement === ed && MW.curBlock(); if(c) lastBlock = c; });
  const activeBlock = () => MW.curBlock() || (lastBlock && lastBlock.parentNode === ed ? lastBlock : null);

  /* ================= 1. revision mode ================= */
  const seen = new WeakMap();
  const sig = b => b.dataset.t + '|' + MW.textOf(b);
  function seed(){ for(const b of ed.children) seen.set(b, sig(b)); }
  const mo = new MutationObserver(recs => {
    // a load() / undo restore replaces every block: reseed, mark nothing
    let anySeen = false;
    for(const b of ed.children){ if(seen.has(b)){ anySeen = true; break; } }
    if(!anySeen){ seed(); return; }
    const touched = new Set();
    for(const r of recs){
      if(r.target === ed){ r.addedNodes.forEach(x => { if(x.nodeType === 1 && x.classList.contains('b')) touched.add(x); }); continue; }
      const el = r.target.nodeType === 1 ? r.target : r.target.parentElement;
      const b = el && el.closest && el.closest('.b');
      if(b && b.parentNode === ed) touched.add(b);
    }
    const rs = revState(); let changed = false;
    touched.forEach(b => {
      if(b.parentNode !== ed) return;
      const s = sig(b); if(seen.get(b) === s) return;
      seen.set(b, s);
      if(rs.on && MW.textOf(b).trim() && MW.getMeta(b).rev !== rs.color){ rawMeta(b, {rev: rs.color}); changed = true; }
    });
    if(changed) MW.scheduleSave();
  });
  mo.observe(ed, {childList:true, characterData:true, subtree:true, attributes:true, attributeFilter:['data-t']});

  function setRevision(on, color){
    const rs = revState();
    if(color) rs.color = color;
    rs.on = on;
    seed(); MW.scheduleSave(); renderHud(); updateLabels();
    MW.toast(on ? 'Revision mode · ' + rs.color.toUpperCase() + ' pages' : 'Revision mode off');
  }
  function clearRevisions(){
    const marked = MW.blocks().filter(b => MW.getMeta(b).rev);
    if(!marked.length){ MW.toast('No revision marks'); return; }
    MW.commit(); marked.forEach(b => rawMeta(b, {rev:null})); MW.commit(); MW.scheduleSave();
    MW.refreshNow(); MW.toast('Cleared ' + marked.length + ' revision mark' + (marked.length === 1 ? '' : 's'));
  }
  function drawRevMarks(bl, pageOf){
    const layer = $('#pageLayer'); if(!layer) return {blocks:0, pages:0};
    layer.querySelectorAll('.prod-mark').forEach(x => x.remove());
    const marked = ed.querySelectorAll('.b[data-m*="\\"rev\\""]');
    const pages = new Set(); const frag = document.createDocumentFragment();
    marked.forEach(b => {
      const col = MW.getMeta(b).rev; if(!col) return;
      const d = document.createElement('div'); d.className = 'prod-mark';
      d.style.top = b.offsetTop + 'px'; d.style.height = Math.max(14, b.offsetHeight) + 'px';
      d.style.setProperty('--rc', revColor(col)); d.dataset.rev = col; d.title = col + ' revision';
      frag.appendChild(d);
      if(pageOf && pageOf.get(b)) pages.add(pageOf.get(b));
    });
    layer.appendChild(frag);
    return {blocks: marked.length, pages: pages.size};
  }

  /* ---------- revision picker ---------- */
  const revModal = document.createElement('div');
  revModal.className = 'modal-bg'; revModal.id = 'prodRevModal';
  revModal.innerHTML = '<div class="modal glass prod-revm">' +
    '<div class="m-head"><label>Revision set · WGA order</label><h2>Revision color</h2></div>' +
    '<div class="prod-sw"></div>' +
    '<label class="prod-switch"><input type="checkbox" id="prodRevOn"><i></i><span>Track changes in this color</span></label>' +
    '<div class="row"><button class="btn ghost" id="prodRevClear">Clear all marks</button><span class="spacer"></span><button class="btn primary" data-pclose>Done</button></div></div>';
  document.body.appendChild(revModal);
  revModal.addEventListener('mousedown', e => { if(e.target === revModal) MW.closeModals(); });
  revModal.querySelector('[data-pclose]').onclick = () => MW.closeModals();
  revModal.querySelector('#prodRevClear').onclick = () => { clearRevisions(); renderRevModal(); };
  revModal.querySelector('#prodRevOn').onchange = e => { setRevision(e.target.checked); renderRevModal(); };
  function renderRevModal(){
    const rs = revState(); const counts = {};
    MW.blocks().forEach(b => { const r = MW.getMeta(b).rev; if(r) counts[r] = (counts[r] || 0) + 1; });
    const sw = revModal.querySelector('.prod-sw'); sw.innerHTML = '';
    REV.forEach((r, i) => {
      const d = document.createElement('button'); d.className = 'prod-swatch' + (rs.color === r.id ? ' on' : '');
      d.style.setProperty('--rc', r.c);
      d.innerHTML = '<span class="chip-c"></span><span class="ix">' + String(i + 1).padStart(2, '0') + '</span><span class="nm">' + r.id + '</span><span class="ct">' + (counts[r.id] ? counts[r.id] + ' marked' : '—') + '</span>';
      d.onclick = () => { setRevision(true, r.id); renderRevModal(); };
      sw.appendChild(d);
    });
    revModal.querySelector('#prodRevOn').checked = !!rs.on;
  }
  function openRevModal(){ renderRevModal(); MW.openModal('#prodRevModal'); }

  /* ---------- HUD badge ---------- */
  const hud = document.createElement('div');
  hud.className = 'prod-hud'; hud.hidden = true;
  hud.innerHTML = '<button class="prod-hud-rev" title="Revision color"><i></i><label>REV</label><b></b><s></s></button><button class="prod-hud-lock" title="Scene numbers locked"><svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg><label>SC</label><b>LOCKED</b></button>';
  const tools = document.querySelector('.hud.top .tools');
  if(tools) tools.before(hud); else { hud.classList.add('glass', 'float'); document.body.appendChild(hud); }
  hud.querySelector('.prod-hud-rev').onclick = openRevModal;
  hud.querySelector('.prod-hud-lock').onclick = () => { if(confirm('Unlock scene numbers? Scenes will be renumbered sequentially.')) unlockNumbers(); };
  let revStats = {blocks:0, pages:0};
  function renderHud(){
    const rs = revState(), p = prod();
    const rb = hud.querySelector('.prod-hud-rev'), lb = hud.querySelector('.prod-hud-lock');
    rb.hidden = !rs.on; lb.hidden = !p.locked;
    rb.style.setProperty('--rc', revColor(rs.color));
    rb.querySelector('b').textContent = rs.color.toUpperCase();
    rb.querySelector('s').textContent = revStats.pages ? revStats.pages + (revStats.pages === 1 ? ' PG' : ' PGS') : '';
    hud.hidden = !rs.on && !p.locked;
  }

  /* ================= 2. locked scene numbers ================= */
  function bumpSuffix(sfx){
    if(!sfx) return 'A';
    const a = sfx.split(''); let i = a.length - 1;
    while(i >= 0){ if(a[i] !== 'Z'){ a[i] = String.fromCharCode(a[i].charCodeAt(0) + 1); return a.join(''); } a[i] = 'A'; i--; }
    return 'A' + a.join('');
  }
  function nextLabel(lab){
    const m = String(lab).match(/^(.*\d)([A-Z]*)$/);
    return m ? m[1] + bumpSuffix(m[2]) : lab + 'A';
  }
  function sceneLabels(scenes){
    const out = new Map();
    if(!prod().locked){ scenes.forEach((b, i) => out.set(b, String(i + 1))); return out; }
    const used = new Set(); scenes.forEach(b => { const s = MW.getMeta(b).sn; if(s) used.add(String(s)); });
    let last = null, lead = 0;
    scenes.forEach(b => {
      const sn = MW.getMeta(b).sn;
      if(sn){ last = String(sn); out.set(b, last); return; }
      let lab;
      if(last === null){ do { lab = 'A' + (++lead); } while(used.has(lab)); }
      else { lab = nextLabel(last); while(used.has(lab)) lab = nextLabel(lab); }
      used.add(lab); last = lab; out.set(b, lab);
    });
    return out;
  }
  function lockNumbers(){
    const sc = scenesOf(); if(!sc.length){ MW.toast('No scenes to lock'); return; }
    const labels = sceneLabels(sc);
    MW.commit();
    if(prod().locked) sc.forEach(b => { if(!MW.getMeta(b).sn) rawMeta(b, {sn: labels.get(b)}); });
    else sc.forEach((b, i) => rawMeta(b, {sn: String(i + 1)}));
    prod().locked = true; MW.commit(); MW.scheduleSave();
    if(!MW.state.opts.numbers && MW.ACTIONS.numbers) MW.ACTIONS.numbers();
    MW.refreshNow(); updateLabels();
    MW.toast('Locked ' + sc.length + ' scene numbers');
  }
  function unlockNumbers(){
    MW.commit(); scenesOf().forEach(b => rawMeta(b, {sn:null})); prod().locked = false; MW.commit(); MW.scheduleSave();
    MW.refreshNow(); updateLabels(); MW.toast('Scene numbers unlocked');
  }
  function omitScene(){
    const s = sceneOfBlock(activeBlock()); if(!s){ MW.toast('Place the cursor in a scene first'); return; }
    const m = MW.getMeta(s); if(m.omit){ MW.toast('Scene already omitted'); return; }
    if(!prod().locked) lockNumbers();
    const range = MW.sceneRange(s);
    const label = sceneLabels(scenesOf()).get(s);
    MW.commit();
    const body = range.slice(1).map(b => { const o = {t:b.dataset.t, x:MW.textOf(b)}; if(b.dataset.m) o.m = MW.getMeta(b); return o; });
    rawMeta(s, {sn: m.sn || label, omit: {h: MW.textOf(s), body}});
    range.slice(1).forEach(b => b.remove());
    MW.setText(s, 'OMITTED'); seen.set(s, sig(s));
    MW.setCaret(s, 0); MW.commit(); MW.scheduleSave(); MW.refreshNow();
    MW.toast('Scene ' + label + ' omitted');
  }
  function restoreScene(){
    const s = sceneOfBlock(activeBlock()); const m = s && MW.getMeta(s);
    if(!m || !m.omit){ MW.toast('Cursor is not in an omitted scene'); return; }
    MW.commit();
    MW.setText(s, m.omit.h || '');
    let at = s;
    (m.omit.body || []).forEach(o => { const nb = MW.mk(o.t, o.x, o.m); at.after(nb); at = nb; });
    rawMeta(s, {omit:null});
    MW.setCaret(s, 0); MW.commit(); MW.scheduleSave(); MW.refreshNow();
    MW.toast('Scene restored');
  }
  const pad = l => /^\d+$/.test(l) ? l.padStart(2, '0') : l;
  function applyNumbers(scenes){
    if(!prod().locked) return null;
    const labels = sceneLabels(scenes);
    scenes.forEach(b => { b.dataset.n = labels.get(b); b.classList.toggle('prod-omit', !!MW.getMeta(b).omit); });
    const fix = () => {
      document.querySelectorAll('#scenesPanel .scene-item').forEach(it => {
        const b = it._block; const n = it.querySelector('.n'); if(!b || !n || !labels.has(b)) return;
        n.textContent = pad(labels.get(b)); it.classList.toggle('prod-omit', !!MW.getMeta(b).omit);
      });
      const cur = sceneOfBlock(activeBlock()); const ft = $('#ftScene');
      if(ft && cur && labels.has(cur)) ft.textContent = pad(labels.get(cur));
    };
    fix(); queueMicrotask(fix); // run again after later modules rebuild the rail
    return labels;
  }

  /* ================= 3. breakdown tagging ================= */
  let lastSel = null;
  function readSelection(){
    const s = getSelection(); if(!s.rangeCount || s.isCollapsed) return null;
    const r = s.getRangeAt(0); if(!ed.contains(r.startContainer)) return null;
    const sn = r.startContainer; const b = (sn.nodeType === 1 ? sn : sn.parentElement).closest('.b');
    if(!b || b.parentNode !== ed) return null;
    const rr = document.createRange(); rr.setStart(r.startContainer, r.startOffset);
    if(b.contains(r.endContainer)) rr.setEnd(r.endContainer, r.endOffset); else rr.setEnd(b, b.childNodes.length);
    const text = rr.toString().replace(/\s+/g, ' ').trim().replace(/^[^\w'"]+|[^\w'")]+$/g, '').slice(0, 80);
    if(!text) return null;
    const rects = rr.getClientRects(); const rect = rects.length ? rects[0] : b.getBoundingClientRect();
    return {b, text, rect};
  }
  document.addEventListener('selectionchange', () => {
    if(document.activeElement !== ed) return;
    const s = readSelection(); if(s) lastSel = s;
    placeTagChip(s);
  });
  function tagsOf(b){ const t = MW.getMeta(b).tags; return Array.isArray(t) ? t : []; }
  function liveTags(b){ const up = MW.textOf(b).toUpperCase(); return tagsOf(b).filter(t => t && t.text && up.includes(String(t.text).toUpperCase())); }
  function toggleTag(b, cat, text){
    const arr = tagsOf(b).slice(); const key = text.toUpperCase();
    const i = arr.findIndex(t => t.cat === cat && String(t.text).toUpperCase() === key);
    MW.commit();
    if(i >= 0) arr.splice(i, 1); else arr.push({cat, text});
    MW.setMeta(b, {tags: arr.length ? arr : null});
    MW.commit(); MW.refresh();
    MW.toast((i >= 0 ? 'Untagged “' : 'Tagged “') + text + '” · ' + CAT[cat].label);
  }
  function untagAll(cat, key){
    const hits = MW.blocks().filter(b => tagsOf(b).some(t => t.cat === cat && String(t.text).toUpperCase() === key));
    if(!hits.length) return;
    MW.commit();
    hits.forEach(b => { const arr = tagsOf(b).filter(t => !(t.cat === cat && String(t.text).toUpperCase() === key)); rawMeta(b, {tags: arr.length ? arr : null}); });
    MW.commit(); MW.scheduleSave(); MW.refreshNow();
    MW.toast('Removed ' + key + ' from ' + CAT[cat].label);
  }

  /* ---------- picker ---------- */
  const picker = document.createElement('div');
  picker.className = 'prod-picker glass'; picker.hidden = true;
  document.body.appendChild(picker);
  let pick = null, pickIdx = 0;
  function openPicker(sel){
    sel = sel || readSelection() || (lastSel && lastSel.b.parentNode === ed ? lastSel : null);
    if(!sel){ MW.toast('Select a word or phrase to tag  ·  ⌘⇧T'); return; }
    pick = sel; pickIdx = 0;
    const have = new Set(tagsOf(sel.b).filter(t => String(t.text).toUpperCase() === sel.text.toUpperCase()).map(t => t.cat));
    picker.innerHTML = '<div class="prod-pk-head"><label>Breakdown tag</label><q></q></div><div class="prod-pk-grid"></div><div class="prod-pk-foot"><span><kbd>letter</kbd> tag</span><span><kbd>↑↓←→</kbd> move</span><span><kbd>↵</kbd> apply</span><span><kbd>esc</kbd></span></div>';
    picker.querySelector('q').textContent = sel.text;
    const grid = picker.querySelector('.prod-pk-grid');
    CATS.forEach((c, i) => {
      const d = document.createElement('button'); d.className = 'prod-pk-item' + (have.has(c.id) ? ' has' : '');
      d.style.setProperty('--cc', c.c);
      d.innerHTML = '<i></i><span>' + c.label + '</span>' + (have.has(c.id) ? '<em>✓</em>' : '') + '<kbd>' + c.key + '</kbd>';
      d.onmousedown = e => e.preventDefault();
      d.onclick = () => applyPick(i);
      d.onmousemove = () => { if(pickIdx !== i){ pickIdx = i; markPick(); } };
      grid.appendChild(d);
    });
    markPick();
    picker.hidden = false;
    const r = sel.rect, pw = picker.offsetWidth, ph = picker.offsetHeight;
    let x = Math.min(Math.max(12, r.left), innerWidth - pw - 12), y = r.bottom + 10;
    if(y + ph > innerHeight - 12) y = Math.max(12, r.top - ph - 10);
    picker.style.left = x + 'px'; picker.style.top = y + 'px';
    requestAnimationFrame(() => picker.classList.add('open'));
    tagChip.classList.remove('show');
  }
  function markPick(){ picker.querySelectorAll('.prod-pk-item').forEach((d, i) => d.classList.toggle('on', i === pickIdx)); }
  function closePicker(){ picker.classList.remove('open'); picker.hidden = true; pick = null; }
  function applyPick(i){ const p = pick; closePicker(); if(p && p.b.parentNode === ed) toggleTag(p.b, CATS[i].id, p.text); }
  document.addEventListener('keydown', e => {
    if(!pick) return;
    const k = e.key;
    if(k === 'Escape'){ e.preventDefault(); e.stopPropagation(); closePicker(); return; }
    if(k === 'ArrowDown'){ pickIdx = Math.min(CATS.length - 1, pickIdx + 2); }
    else if(k === 'ArrowUp'){ pickIdx = Math.max(0, pickIdx - 2); }
    else if(k === 'ArrowRight'){ pickIdx = Math.min(CATS.length - 1, pickIdx + 1); }
    else if(k === 'ArrowLeft'){ pickIdx = Math.max(0, pickIdx - 1); }
    else if(k === 'Enter'){ e.preventDefault(); e.stopPropagation(); applyPick(pickIdx); return; }
    else if(/^[a-z]$/i.test(k) && !e.metaKey && !e.ctrlKey){
      const i = CATS.findIndex(c => c.key === k.toUpperCase());
      e.preventDefault(); e.stopPropagation(); if(i >= 0) applyPick(i); return;
    } else if(!['Shift','Meta','Control','Alt'].includes(k)){ closePicker(); return; }
    else return;
    e.preventDefault(); e.stopPropagation(); markPick();
  }, true);
  document.addEventListener('mousedown', e => { if(pick && !picker.contains(e.target)) closePicker(); });
  document.getElementById('main') && document.getElementById('main').addEventListener('scroll', () => { if(pick) closePicker(); tagChip.classList.remove('show'); });

  // floating "Tag" chip over a selection while the Breakdown tab is open
  const tagChip = document.createElement('button');
  tagChip.className = 'prod-tagchip glass'; tagChip.innerHTML = '<i></i>Tag<kbd>⌘⇧T</kbd>';
  tagChip.onmousedown = e => { e.preventDefault(); openPicker(); };
  document.body.appendChild(tagChip);
  function placeTagChip(s){
    if(!s || !panel || panel.hidden || pick){ tagChip.classList.remove('show'); return; }
    tagChip.style.left = Math.max(12, s.rect.left) + 'px'; tagChip.style.top = Math.max(70, s.rect.top - 38) + 'px';
    tagChip.classList.add('show');
  }

  MW.on('editorKeydown', e => {
    const mod = e.metaKey || e.ctrlKey;
    if(e.code === 'KeyT' && ((mod && e.shiftKey) || (e.altKey && !mod))){
      e.preventDefault(); openPicker(); return true;
    }
    return false;
  });

  /* ---------- highlights (CSS Custom Highlight API: no DOM changes) ---------- */
  const HL = !!(window.CSS && CSS.highlights && window.Highlight);
  function drawHighlights(){
    if(!HL) return;
    CATS.forEach(c => CSS.highlights.delete('prod-' + c.id));
    if(prod().hl === false) return;
    const sets = {};
    ed.querySelectorAll('.b[data-m*="\\"tags\\""]').forEach(b => {
      const tags = liveTags(b); if(!tags.length) return;
      const nodes = []; const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); let n, acc = 0;
      while((n = w.nextNode())){ nodes.push([n, acc]); acc += n.length; }
      const full = nodes.map(x => x[0].data).join('').toUpperCase();
      const at = off => { for(let i = nodes.length - 1; i >= 0; i--) if(off >= nodes[i][1]) return [nodes[i][0], off - nodes[i][1]]; return null; };
      tags.forEach(t => {
        const key = String(t.text).toUpperCase(); if(!key || !CAT[t.cat]) return;
        let i = full.indexOf(key);
        while(i >= 0){
          const s = at(i), e = at(i + key.length);
          if(s && e){ const r = new Range(); try { r.setStart(s[0], s[1]); r.setEnd(e[0], e[1]); (sets[t.cat] = sets[t.cat] || []).push(r); } catch(err){} }
          i = full.indexOf(key, i + key.length);
        }
      });
    });
    Object.entries(sets).forEach(([cat, ranges]) => CSS.highlights.set('prod-' + cat, new Highlight(...ranges)));
  }

  /* ================= analysis ================= */
  const IE_RE = /^(INT\.?\s*\/\s*EXT|EXT\.?\s*\/\s*INT|INT\/EXT|I\/E|INT|EXT|EST)\.?\s*/;
  function parseHeading(x){
    const up = x.toUpperCase().trim();
    const m = up.match(IE_RE);
    let ie = '';
    if(m){ const k = m[1].replace(/\s|\./g, ''); ie = /\//.test(k) ? 'I/E' : (k === 'EST' ? 'EXT' : k); }
    const rest = m ? up.slice(m[0].length) : up;
    const parts = rest.split(/\s+[-–—]\s+/);
    const set = (parts.length > 1 ? parts.slice(0, -1).join(' - ') : parts[0]).trim();
    const time = parts.length > 1 ? parts[parts.length - 1].trim() : '';
    return {ie, set, time};
  }
  function dnOf(time, prev){
    if(/NIGHT|EVENING|MIDNIGHT/.test(time)) return 'N';
    if(/DUSK|DAWN|SUNSET|SUNRISE|MAGIC HOUR|TWILIGHT/.test(time)) return /DAWN|SUNRISE/.test(time) ? 'DAWN' : 'DUSK';
    if(/DAY|MORNING|AFTERNOON|NOON/.test(time)) return 'D';
    if(/CONTINUOUS|LATER|SAME|MOMENTS/.test(time) && prev) return prev;
    return '';
  }
  const fmt8 = n => { if(!n) return '0'; const p = Math.floor(n / 8), r = n % 8; return (p ? p + (r ? ' ' : '') : '') + (r ? r + '/8' : ''); };
  function analyze(){
    const bl = MW.blocks(); const pageOf = MW.pageOf || new Map();
    const sc = scenesOf(bl); const labels = sceneLabels(sc);
    const scenes = []; let cur = null, prevDN = '';
    bl.forEach(b => {
      if(MW.isSceneHeading(b)){ cur = {b, blocks:[b]}; scenes.push(cur); }
      else if(cur) cur.blocks.push(b);
    });
    const chars = new Map(); const elems = new Map(); // cat -> Map(key -> {label, scenes:Set, refs:[]})
    const addEl = (cat, label, s, ref) => {
      const key = label.toUpperCase();
      const m = elems.get(cat) || elems.set(cat, new Map()).get(cat);
      const e = m.get(key) || m.set(key, {label, key, scenes:new Set(), refs:[], auto: cat === 'cast'}).get(key);
      if(s) e.scenes.add(s); if(ref) e.refs.push(ref);
      return e;
    };
    // calibrate eighths to the paginator's page count so a scene's eighths sum to the real page total
    const firstB = scenes.length ? scenes[0].b : null, endB = bl[bl.length - 1];
    const spanPx = firstB ? endB.offsetTop + endB.offsetHeight - (bl[0].offsetTop) : 0;
    const pxPerPage = spanPx && MW.pages ? Math.max(PAGE_H * 0.6, spanPx / MW.pages) : PAGE_H;
    scenes.forEach((s, i) => {
      const meta = MW.getMeta(s.b);
      s.label = labels.get(s.b) || String(i + 1); s.idx = i;
      s.omit = !!meta.omit;
      s.heading = MW.textOf(s.b).toUpperCase().trim();
      const ph = parseHeading(s.omit ? (meta.omit.h || '') : s.heading);
      Object.assign(s, ph); if(s.omit){ s.ie = ''; s.time = ''; }
      s.dn = s.omit ? '' : dnOf(ph.time, prevDN); if(s.dn) prevDN = s.dn;
      const nxt = scenes[i + 1], lastB = s.blocks[s.blocks.length - 1];
      const px = (nxt ? nxt.b.offsetTop : lastB.offsetTop + lastB.offsetHeight) - s.b.offsetTop;
      s.e8 = s.omit ? 0 : Math.max(1, Math.round(px / pxPerPage * 8));
      s.page = pageOf.get(s.b) || 1;
      s.cast = new Map(); s.tags = {};
      s.rev = s.blocks.some(x => MW.getMeta(x).rev);
      let speaker = null;
      s.blocks.forEach(x => {
        const t = x.dataset.t;
        if(t === 'character'){
          const n = MW.cleanChar(MW.textOf(x)); speaker = null; if(!n) return;
          s.cast.set(n, (s.cast.get(n) || 0) + 1);
          const c = chars.get(n) || chars.set(n, {name:n, lines:0, words:0, scenes:new Set(), first:Infinity, last:0, firstIdx:Infinity}).get(n);
          c.lines++; c.scenes.add(s); const pg = pageOf.get(x) || s.page;
          c.first = Math.min(c.first, pg); c.last = Math.max(c.last, pg); c.firstIdx = Math.min(c.firstIdx, i);
          speaker = c; addEl('cast', n, s, x);
        } else if(t === 'dialogue' || t === 'parenthetical'){
          if(speaker && t === 'dialogue') speaker.words += (MW.textOf(x).match(/\S+/g) || []).length;
        } else speaker = null;
        liveTags(x).forEach(tg => {
          if(!CAT[tg.cat]) return;
          const e = addEl(tg.cat, String(tg.text).toUpperCase() === tg.text ? tg.text : String(tg.text), s, x);
          e.auto = false;
          (s.tags[tg.cat] = s.tags[tg.cat] || new Map()).set(e.key, e.label);
          if(tg.cat === 'cast'){ const n = String(tg.text).toUpperCase(); if(!s.cast.has(n)) s.cast.set(n, 0); }
        });
      });
    });
    // cast IDs: most scenes first, then first appearance
    const castNames = new Set([...chars.keys()]);
    scenes.forEach(s => s.cast.forEach((v, n) => castNames.add(n)));
    const castList = [...castNames].map(n => {
      const sc2 = scenes.filter(s => s.cast.has(n));
      return {name:n, scenes: sc2.length, first: sc2.length ? sc2[0].idx : 9e9};
    }).sort((a, b) => b.scenes - a.scenes || a.first - b.first);
    const castId = new Map(castList.map((c, i) => [c.name, i + 1]));
    return {scenes, chars, elems, castId, pageOf};
  }

  /* ================= sidebar: Breakdown ================= */
  const panel = MW.addSidebarTab ? MW.addSidebarTab('breakdown', 'Breakdown') : null;
  const cycle = {};
  function renderPanel(){
    if(!panel || panel.hidden) return;
    const A = analyze();
    const total = [...A.elems.values()].reduce((s, m) => s + m.size, 0);
    const open = prod().open || {};
    let html = '<div class="prod-bd-head"><div><label>Elements</label><b>' + total + '</b></div><div><label>Tagged</label><b>' +
      [...A.elems.entries()].filter(([c]) => c !== 'cast').reduce((s, [, m]) => s + m.size, 0) + '</b></div>' +
      '<button class="prod-bd-tag" data-p="tag" title="Tag selected text"><i></i>Tag selection<kbd>⌘⇧T</kbd></button></div>';
    if(!total) html += '<div class="empty-note">Select a word in the script and press <kbd>⌘⇧T</kbd> to tag a prop, vehicle, stunt… Speaking characters are counted as Cast automatically.</div>';
    CATS.forEach(c => {
      const m = A.elems.get(c.id); if(!m || !m.size) return;
      const list = [...m.values()].sort((a, b) => b.scenes.size - a.scenes.size || a.label.localeCompare(b.label));
      const closed = open[c.id] === false;
      html += '<section class="prod-bd-cat' + (closed ? ' closed' : '') + '" style="--cc:' + c.c + '"><header data-cat="' + c.id + '"><i></i><span>' + c.label + '</span><em>' + list.length + '</em><svg viewBox="0 0 24 24"><path d="m8 10 4 4 4-4"/></svg></header><div class="prod-bd-list">';
      list.forEach(e => {
        html += '<div class="prod-bd-item" data-cat="' + c.id + '" data-key="' + h(e.key) + '"><span class="nm">' + h(e.label) + '</span><span class="ct">' + e.scenes.size + ' SC</span>' +
          (e.auto ? '' : '<button class="x" title="Remove tag everywhere">×</button>') + '</div>';
      });
      html += '</div></section>';
    });
    panel.innerHTML = html;
    panel._A = A;
  }
  if(panel){
    panel.addEventListener('mousedown', e => { if(e.target.closest('[data-p=tag]')) e.preventDefault(); });
    panel.addEventListener('click', e => {
      if(e.target.closest('[data-p=tag]')){ openPicker(); return; }
      const hd = e.target.closest('header[data-cat]');
      if(hd){ const p = prod(); p.open = p.open || {}; const c = hd.dataset.cat; p.open[c] = p.open[c] === false; hd.parentElement.classList.toggle('closed', p.open[c] === false); MW.scheduleSave(); return; }
      const it = e.target.closest('.prod-bd-item'); if(!it || !panel._A) return;
      const cat = it.dataset.cat, key = it.dataset.key;
      if(e.target.closest('.x')){ untagAll(cat, key); return; }
      const el = panel._A.elems.get(cat).get(key); const refs = el.refs.filter(r => r.parentNode === ed);
      if(!refs.length) return;
      const k = (cycle[cat + key] || 0) % refs.length; cycle[cat + key] = k + 1;
      MW.jumpTo(refs[k]);
      panel.querySelectorAll('.prod-bd-item.cur').forEach(x => x.classList.remove('cur')); it.classList.add('cur');
    });
  }
  MW.on('tab', id => { if(id === 'breakdown') renderPanel(); tagChip.classList.remove('show'); });

  /* ================= 4. reports console ================= */
  const rep = document.createElement('div');
  rep.className = 'modal-bg prod-rep-bg'; rep.id = 'prodReports';
  rep.innerHTML = '<div class="prod-console glass">' +
    '<header class="prod-c-head"><div class="prod-c-title"><label>Production · Reports</label><h2></h2></div>' +
    '<div class="prod-tabs"></div><span class="spacer"></span>' +
    '<label class="prod-find"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg><input placeholder="Filter" spellcheck="false"></label>' +
    '<button class="btn" data-r="csv">Export CSV</button><button class="btn" data-r="strip">Stripboard CSV</button><button class="prod-x" data-r="close" title="Close  esc">×</button></header>' +
    '<div class="prod-kpis"></div><div class="prod-c-body"></div>' +
    '<footer class="prod-c-foot"><span><kbd>click</kbd> row to jump</span><span><kbd>click</kbd> header to sort</span><span><kbd>←→</kbd> switch report</span><span><kbd>esc</kbd> close</span></footer></div>';
  document.body.appendChild(rep);
  rep.addEventListener('mousedown', e => { if(e.target === rep) MW.closeModals(); });
  const TABS = [['scenes','Scenes'],['chars','Characters'],['locs','Locations'],['sheets','Breakdown sheets']];
  let rTab = 'scenes', rData = null, rFilter = '';
  const sortState = {scenes:{k:'idx', d:1}, chars:{k:'lines', d:-1}, locs:{k:'scenes', d:-1}, sheets:{}};
  const natural = (a, b) => String(a).localeCompare(String(b), undefined, {numeric:true, sensitivity:'base'});

  function dnPill(dn){ if(!dn) return '<span class="prod-pill">—</span>'; const cls = dn === 'D' ? 'day' : dn === 'N' ? 'night' : 'dusk'; return '<span class="prod-pill ' + cls + '">' + (dn === 'D' ? 'DAY' : dn === 'N' ? 'NIGHT' : dn) + '</span>'; }
  const iePill = ie => '<span class="prod-pill ie">' + (ie || '—') + '</span>';
  const castNames = (s, A) => [...s.cast.keys()].sort((a, b) => A.castId.get(a) - A.castId.get(b));

  function columns(tab, A){
    if(tab === 'scenes') return [
      {k:'idx', l:'Sc', v:s => s.idx, csv:s => s.label, r:s => '<b class="sn">' + h(s.label) + '</b>', w:'72px'},
      {k:'heading', l:'Heading', w:'34%', v:s => s.heading, csv:s => s.omit ? 'OMITTED' : s.heading, r:s => s.omit ? '<span class="omit">OMITTED</span>' : '<span class="hd">' + h(s.heading) + '</span>' + (s.rev ? '<i class="revdot" title="Revised"></i>' : '')},
      {k:'ie', l:'I/E', v:s => s.ie, r:s => iePill(s.ie), w:'86px'},
      {k:'dn', l:'D/N', v:s => s.dn, csv:s => s.dn, r:s => dnPill(s.dn), w:'100px'},
      {k:'page', l:'Page', v:s => s.page, num:1, w:'60px'},
      {k:'e8', l:'Length', v:s => s.e8, csv:s => fmt8(s.e8), num:1, r:s => '<span class="e8"><span>' + fmt8(s.e8) + '</span><i style="width:' + Math.min(100, s.e8 / 16 * 100) + '%"></i></span>', w:'110px'},
      {k:'cast', l:'Cast', v:s => s.cast.size, csv:s => castNames(s, A).join('; '), r:s => '<span class="cast">' + castNames(s, A).map(n => '<span><i>' + A.castId.get(n) + '</i>' + h(n) + '</span>').join('') + '</span>'},
    ];
    if(tab === 'chars') return [
      {k:'id', l:'ID', v:c => c.id, num:1, w:'52px', r:c => '<b class="sn">' + c.id + '</b>'},
      {k:'name', l:'Character', v:c => c.name, r:c => '<span class="hd">' + h(c.name) + '</span>'},
      {k:'lines', l:'Lines', v:c => c.lines, num:1, w:'130px', r:c => '<span class="e8"><span>' + c.lines + '</span><i style="width:' + (c.lines / rData.maxLines * 100) + '%"></i></span>'},
      {k:'words', l:'Words', v:c => c.words, num:1, w:'80px', r:c => c.words.toLocaleString()},
      {k:'scenes', l:'Scenes', v:c => c.scenes.size, num:1, w:'76px'},
      {k:'first', l:'First pg', v:c => c.first, num:1, w:'80px'},
      {k:'last', l:'Last pg', v:c => c.last, num:1, w:'80px'},
    ];
    if(tab === 'locs') return [
      {k:'set', l:'Location', v:l => l.set, r:l => '<span class="hd">' + h(l.set || '(none)') + '</span>'},
      {k:'ie', l:'I/E', v:l => [...l.ie].join(' '), r:l => [...l.ie].map(iePill).join(' '), w:'110px'},
      {k:'scenes', l:'Scenes', v:l => l.list.length, num:1, w:'76px'},
      {k:'dn', l:'Day / Night', v:l => l.d - l.n, csv:l => l.d + ' D / ' + l.n + ' N' + (l.o ? ' / ' + l.o + ' other' : ''), r:l => '<span class="dnbar"><i class="day" style="flex:' + l.d + '"></i><i class="dusk" style="flex:' + l.o + '"></i><i class="night" style="flex:' + l.n + '"></i></span><span class="dnct">' + l.d + 'D · ' + l.n + 'N</span>', w:'170px'},
      {k:'e8', l:'Length', v:l => l.e8, csv:l => fmt8(l.e8), num:1, w:'90px', r:l => fmt8(l.e8)},
      {k:'first', l:'Pages', v:l => l.first, csv:l => l.first + (l.last !== l.first ? '-' + l.last : ''), w:'90px', r:l => l.first + (l.last !== l.first ? '–' + l.last : '')},
      {k:'scs', l:'Scene nos.', v:l => l.list[0].idx, csv:l => l.list.map(s => s.label).join(' '), r:l => '<span class="scs">' + l.list.map(s => h(s.label)).join(' ') + '</span>'},
    ];
    return [];
  }
  function rows(tab, A){
    if(tab === 'scenes') return A.scenes;
    if(tab === 'chars'){
      const out = [...A.chars.values()].map(c => Object.assign(c, {id: A.castId.get(c.name)}));
      rData.maxLines = Math.max(1, ...out.map(c => c.lines)); return out;
    }
    if(tab === 'locs'){
      const m = new Map();
      A.scenes.forEach(s => { if(s.omit) return; const k = s.set || '';
        const l = m.get(k) || m.set(k, {set:k, ie:new Set(), list:[], d:0, n:0, o:0, e8:0, first:Infinity, last:0}).get(k);
        if(s.ie) l.ie.add(s.ie); l.list.push(s); l.e8 += s.e8; l.first = Math.min(l.first, s.page); l.last = Math.max(l.last, s.page);
        if(s.dn === 'D') l.d++; else if(s.dn === 'N') l.n++; else l.o++;
      });
      return [...m.values()];
    }
    return A.scenes.filter(s => !s.omit);
  }
  function sorted(tab, list, cols){
    const st = sortState[tab]; const col = cols.find(c => c.k === st.k); if(!col) return list;
    return list.slice().sort((a, b) => { const x = col.v(a), y = col.v(b); return (typeof x === 'number' && typeof y === 'number' ? x - y : natural(x, y)) * st.d; });
  }
  const matches = (o, cols) => !rFilter || cols.some(c => String(c.csv ? c.csv(o) : c.v(o)).toUpperCase().includes(rFilter));

  function renderKpis(A){
    const live = A.scenes.filter(s => !s.omit);
    const e8 = live.reduce((a, s) => a + s.e8, 0);
    const ints = live.filter(s => s.ie === 'INT').length, exts = live.filter(s => s.ie === 'EXT').length;
    const day = live.filter(s => s.dn === 'D').length, night = live.filter(s => s.dn === 'N').length;
    const locs = new Set(live.map(s => s.set)).size;
    const tagged = [...A.elems.entries()].filter(([c]) => c !== 'cast').reduce((s, [, m]) => s + m.size, 0);
    const k = (l, v, sub) => '<div><label>' + l + '</label><b>' + v + '</b>' + (sub ? '<s>' + sub + '</s>' : '') + '</div>';
    rep.querySelector('.prod-kpis').innerHTML =
      k('Scenes', live.length, A.scenes.length - live.length ? (A.scenes.length - live.length) + ' omitted' : '') +
      k('Pages', MW.pages || 1, fmt8(e8) + ' eighths') +
      k('Speaking', A.chars.size, 'roles') + k('Locations', locs, '') +
      k('Int / Ext', ints + '<i>/</i>' + exts, live.length - ints - exts ? (live.length - ints - exts) + ' mixed' : '') +
      k('Day / Night', day + '<i>/</i>' + night, live.length - day - night ? (live.length - day - night) + ' other' : '') +
      k('Tagged', tagged, 'elements') +
      k('Revision', revState().on ? revState().color.toUpperCase() : 'OFF', revStats.blocks ? revStats.blocks + ' marks · ' + revStats.pages + ' pp' : '');
  }
  function renderReport(){
    const A = rData.A; const body = rep.querySelector('.prod-c-body');
    rep.querySelectorAll('.prod-tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === rTab));
    if(rTab === 'sheets'){ renderSheets(A, body); return; }
    const cols = columns(rTab, A); const st = sortState[rTab];
    const list = sorted(rTab, rows(rTab, A), cols).filter(o => matches(o, cols));
    let html = '<table class="prod-table"><colgroup>' + cols.map(c => '<col' + (c.w ? ' style="width:' + c.w + '"' : '') + '>').join('') + '</colgroup><thead><tr>' +
      cols.map(c => '<th data-k="' + c.k + '" class="' + (c.num ? 'num ' : '') + (st.k === c.k ? 'sorted ' + (st.d > 0 ? 'asc' : 'desc') : '') + '">' + c.l + '<i></i></th>').join('') + '</tr></thead><tbody>';
    list.forEach((o, i) => {
      html += '<tr data-i="' + i + '"' + (o.omit ? ' class="omit"' : '') + '>' + cols.map(c => '<td' + (c.num ? ' class="num"' : '') + '>' + (c.r ? c.r(o) : h(c.v(o))) + '</td>').join('') + '</tr>';
    });
    if(!list.length) html += '<tr class="none"><td colspan="' + cols.length + '">Nothing to show' + (rFilter ? ' for “' + h(rFilter) + '”' : '') + '</td></tr>';
    html += '</tbody></table>';
    body.innerHTML = html; body._list = list; body.scrollTop = 0;
  }
  function renderSheets(A, body){
    const list = rows('sheets', A).filter(s => !rFilter || (s.label + ' ' + s.heading + ' ' + [...s.cast.keys()].join(' ') + ' ' + Object.values(s.tags).map(m => [...m.values()].join(' ')).join(' ')).toUpperCase().includes(rFilter));
    let html = '<div class="prod-sheets">';
    list.forEach((s, i) => {
      const cls = s.dn === 'D' ? 'day' : s.dn === 'N' ? 'night' : s.dn ? 'dusk' : '';
      html += '<article class="prod-sheet ' + cls + '" data-i="' + i + '"><header><b>' + h(s.label) + '</b><div><span class="hd">' + h(s.heading) + '</span><span class="meta">' + iePill(s.ie) + dnPill(s.dn) + '<span>PG ' + s.page + '</span><span>' + fmt8(s.e8) + (s.e8 > 8 ? ' PGS' : ' PG') + '</span></span></div></header><div class="prod-sheet-grid">';
      const cast = castNames(s, A);
      const cell = (c, items) => '<div class="prod-cell" style="--cc:' + c.c + '"><label><i></i>' + c.label + '</label>' + items + '</div>';
      if(cast.length) html += cell(CAT.cast, cast.map(n => '<span><em>' + A.castId.get(n) + '</em>' + h(n) + '</span>').join(''));
      CATS.forEach(c => { if(c.id === 'cast') return; const m = s.tags[c.id]; if(m && m.size) html += cell(c, [...m.values()].map(x => '<span>' + h(x) + '</span>').join('')); });
      if(!cast.length && !Object.keys(s.tags).length) html += '<div class="prod-cell empty">No elements tagged</div>';
      html += '</div></article>';
    });
    if(!list.length) html += '<div class="empty-note">No scenes' + (rFilter ? ' match “' + h(rFilter) + '”' : '') + '</div>';
    body.innerHTML = html + '</div>'; body._list = list; body.scrollTop = 0;
  }
  rep.querySelector('.prod-tabs').innerHTML = TABS.map(([id, l]) => '<button data-tab="' + id + '">' + l + '</button>').join('');
  rep.addEventListener('click', e => {
    const tb = e.target.closest('.prod-tabs button'); if(tb){ rTab = tb.dataset.tab; renderReport(); return; }
    const th = e.target.closest('th[data-k]');
    if(th){ const st = sortState[rTab]; if(st.k === th.dataset.k) st.d = -st.d; else { st.k = th.dataset.k; st.d = th.classList.contains('num') ? -1 : 1; } renderReport(); return; }
    const act = e.target.closest('[data-r]');
    if(act){ const a = act.dataset.r; if(a === 'close') MW.closeModals(); else if(a === 'csv') exportTab(rTab); else if(a === 'strip') exportStrip(); return; }
    const row = e.target.closest('tr[data-i], article[data-i]');
    if(row){
      const o = rep.querySelector('.prod-c-body')._list[+row.dataset.i];
      const target = o && (o.b || (o.list && o.list[0] && o.list[0].b) || (o.scenes && [...o.scenes][0] && [...o.scenes][0].b));
      if(target && target.parentNode === ed){ MW.closeModals(); setTimeout(() => MW.jumpTo(target), 30); }
    }
  });
  const findIn = rep.querySelector('.prod-find input');
  findIn.addEventListener('input', () => { rFilter = findIn.value.trim().toUpperCase(); renderReport(); });
  rep.addEventListener('keydown', e => {
    if(!rep.classList.contains('open') || e.target === findIn) return;
    if(e.key === 'ArrowRight' || e.key === 'ArrowLeft'){
      const i = TABS.findIndex(t => t[0] === rTab); rTab = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length][0]; renderReport(); e.preventDefault();
    }
  });
  function openReports(tab){
    MW.refreshNow();
    rData = {A: analyze()}; if(tab) rTab = tab;
    rep.querySelector('.prod-c-title h2').textContent = MW.state.name || 'Untitled';
    renderKpis(rData.A); renderReport();
    MW.openModal('#prodReports'); rep.querySelector('.prod-console').focus();
  }
  rep.querySelector('.prod-console').tabIndex = -1;

  /* ================= CSV ================= */
  const csvCell = v => { const s = String(v == null ? '' : v); return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const csvOf = (head, rowsArr) => '﻿' + [head, ...rowsArr].map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
  function tabCsv(tab, A){
    A = A || analyze();
    if(tab === 'sheets'){
      const out = [];
      A.scenes.filter(s => !s.omit).forEach(s => {
        castNames(s, A).forEach(n => out.push([s.label, s.heading, 'Cast', n, A.castId.get(n)]));
        CATS.forEach(c => { if(c.id === 'cast') return; const m = s.tags[c.id]; if(m) [...m.values()].forEach(x => out.push([s.label, s.heading, c.label, x, ''])); });
      });
      return csvOf(['Scene','Heading','Category','Element','Cast ID'], out);
    }
    const saved = rData; rData = {A};
    const cols = columns(tab, A); const list = sorted(tab, rows(tab, A), cols);
    rData = saved;
    const extra = tab === 'scenes' ? [['Eighths', s => s.e8], ['Cast IDs', s => castNames(s, A).map(n => A.castId.get(n)).join(' ')]] : [];
    return csvOf(cols.map(c => c.l).concat(extra.map(x => x[0])), list.map(o => cols.map(c => c.csv ? c.csv(o) : c.v(o)).concat(extra.map(x => x[1](o)))));
  }
  function stripCsv(A){
    A = A || analyze();
    const cats = CATS.filter(c => c.id !== 'cast');
    const head = ['Scene','I/E','Set','D/N','Time','Eighths','Pages','Page','Cast IDs','Cast'].concat(cats.map(c => c.label), ['Omitted','Revised']);
    const out = A.scenes.map(s => {
      const cast = castNames(s, A);
      return [s.label, s.ie, s.set, s.dn, s.time, s.e8, fmt8(s.e8), s.page, cast.map(n => A.castId.get(n)).join(' '), cast.join('; ')]
        .concat(cats.map(c => s.tags[c.id] ? [...s.tags[c.id].values()].join('; ') : ''), [s.omit ? 'OMITTED' : '', s.rev ? 'Y' : '']);
    });
    return csvOf(head, out);
  }
  const fileBase = () => (MW.safeName ? MW.safeName() : 'Script');
  function exportTab(tab){
    const name = {scenes:'Scenes', chars:'Characters', locs:'Locations', sheets:'Breakdown'}[tab];
    MW.download(fileBase() + ' - ' + name + '.csv', tabCsv(tab), 'text/csv'); MW.toast('Exported ' + name + ' CSV');
  }
  function exportStrip(){ MW.refreshNow(); MW.download(fileBase() + ' - Stripboard.csv', stripCsv(), 'text/csv'); MW.toast('Exported stripboard CSV'); }

  /* ================= commands ================= */
  const add = (label, fn, kbd) => MW.addCommand ? MW.addCommand(label, fn, kbd || '', 'Production') : MW.addMenuItem('Production', label, fn, kbd || '');
  const cRev = add('Revision mode', () => setRevision(!revState().on));
  add('Revision color…', openRevModal);
  add('Clear revision marks', clearRevisions);
  const cLock = add('Lock scene numbers', () => prod().locked ? unlockNumbers() : lockNumbers());
  add('Omit scene', omitScene);
  add('Restore omitted scene', restoreScene);
  add('Tag selection for breakdown…', () => openPicker(), '⌘⇧T');
  const cHl = add('Breakdown highlights', () => { const p = prod(); p.hl = p.hl === false; drawHighlights(); updateLabels(); MW.scheduleSave(); MW.toast('Breakdown highlights ' + (p.hl === false ? 'off' : 'on')); });
  add('Reports', () => openReports());
  add('Reports: Characters', () => openReports('chars'));
  add('Reports: Breakdown sheets', () => openReports('sheets'));
  add('Export stripboard CSV', exportStrip);
  function updateLabels(){
    const rs = revState(), p = prod();
    if(cRev && 'label' in cRev) cRev.label = rs.on ? 'Revision mode · stop (' + rs.color + ')' : 'Revision mode · start (' + rs.color + ')';
    if(cLock && 'label' in cLock) cLock.label = p.locked ? 'Unlock scene numbers' : 'Lock scene numbers';
    if(cHl && 'label' in cHl) cHl.label = 'Breakdown highlights · ' + (p.hl === false ? 'show' : 'hide');
  }

  /* ================= lifecycle ================= */
  MW.on('refresh', d => {
    const bl = (d && d.blocks) || MW.blocks();
    applyNumbers(scenesOf(bl));
    revStats = drawRevMarks(bl, d && d.pageOf);
    drawHighlights(); renderHud(); renderPanel();
  });
  MW.on('load', () => { seed(); closePicker(); updateLabels(); renderHud(); });
  updateLabels();

  MW.production = {analyze, stripCsv, tabCsv, openReports, openPicker, toggleTag, lockNumbers, unlockNumbers, omitScene, restoreScene, setRevision, clearRevisions, sceneLabels, CATS, REV};
})();
