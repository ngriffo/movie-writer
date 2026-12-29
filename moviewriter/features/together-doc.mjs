/* Write Together: two people typing in one script. Yjs (MIT) does the merging.
   The editor stays the editor: local() reads what changed in it, draw() puts the partner's changes in place. */
import {Y} from '../vendor/together/together.mjs';
const MW = window.MW, J = JSON.stringify;

// what goes to the partner. Drafts, notes and Vision pictures stay here unless the writer ticks the box; pictures always stay.
const PRIVATE_META = new Set(['notes', 'vision', 'synopsis', 'tags']);
const SHARED_EXTRA = ['layout', 'castSeed', 'castColors', 'castCustom', 'filmStock', 'pageLocks', 'makerHead', 'makerAway', 'makerOff', 'makerDays', 'makerCrew', 'makerActors', 'makerPlaces', 'makerHide', 'makerFrame', 'makerSent'];
// each storyboard picture is shared by itself, so adding one does not send the others again
const isPic = n => /^pic:[a-z0-9]{1,40}$/.test(n), texts = new WeakMap();
const picText = p => { if(!texts.has(p)) texts.set(p, JSON.stringify(p)); return texts.get(p); };
const DRAFTS_EXTRA = ['room', 'sceneTakes', 'board', 'production'];
const newId = () => crypto.randomUUID().slice(0, 13);
const parse = s => { try { return JSON.parse(s); } catch { return undefined; } };
const isPlain = v => v && typeof v === 'object' && !Array.isArray(v);

/* the longest run of numbers that already goes up: those blocks stay, the others moved */
function rising(list){
  const tails = [], back = new Array(list.length);
  list.forEach((v, i) => {
    let a = 0, z = tails.length;
    while(a < z){ const m = (a + z) >> 1; if(list[tails[m]] < v) a = m + 1; else z = m; }
    back[i] = a ? tails[a - 1] : -1; tails[a] = i;
  });
  const keep = new Set(); for(let i = tails.length ? tails[tails.length - 1] : -1; i >= 0; i = back[i]) keep.add(i);
  return keep;
}

export function openDoc({notes, host, update, drawn}){
  const doc = new Y.Doc(), list = doc.getArray('order'), lines = doc.getMap('lines'), info = doc.getMap('info');
  const LOCAL = {}, REMOTE = {}, REPAIR = {};
  let order = [], cells = new Map(), names = new WeakMap(), seen = new Map(), seenInfo = new Map();
  let elOf = new Map(), idOf = new WeakMap(), composing = false, late = [], dead = false;
  const hidden = k => k === 'vision' || (!notes && PRIVATE_META.has(k));

  /* ---- reading the shared copy ---- */
  // a line keeps its cell for good; moving it only moves its id, so words typed in it meanwhile stay
  function index(){
    order = []; cells = new Map();
    lines.forEach((c, id) => { if(c instanceof Y.Map) names.set(c, id); });
    list.toArray().forEach(id => {
      const c = typeof id === 'string' && lines.get(id);
      if(c instanceof Y.Map && c.get('x') instanceof Y.Text && !cells.has(id)){ order.push(id); cells.set(id, c); }
    });
  }
  function read(c){
    let x = '', r = [];
    c.get('x').toDelta().forEach(p => {
      if(typeof p.insert !== 'string') return;
      const f = [...'bius'].filter(k => p.attributes?.[k]).join('');
      if(f) r.push([x.length, x.length + p.insert.length, f]);
      x += p.insert;
    });
    const m = {}, src = c.get('m');
    if(src instanceof Y.Map) [...src.keys()].sort().forEach(k => { const v = parse(src.get(k)); if(!hidden(k) && v !== undefined) m[k] = v; });
    const t = MW.TYPES.includes(c.get('t')) ? c.get('t') : 'action';
    // capitals are applied on reading, so two people never both correct the same letter
    if(MW.UPPER.has(t)){ const up = x.toUpperCase(); if(up.length === x.length) x = up; }
    return {t, x, r, m};
  }
  const same = (a, b) => a && a.t === b.t && a.x === b.x && J(a.r) === J(b.r) && J(a.m) === J(b.m);
  function item(o){
    const m = {}; Object.keys(o.m || {}).sort().forEach(k => { if(!hidden(k)) m[k] = o.m[k]; });
    return {t: o.t, x: o.x, r: o.r || [], m};
  }

  /* ---- editor to shared copy ---- */
  function writeText(y, was, now){
    if(was === now) return;
    let a = 0, z = 0; const most = Math.min(was.length, now.length);
    while(a < most && was[a] === now[a]) a++;
    while(z < most - a && was[was.length - 1 - z] === now[now.length - 1 - z]) z++;
    // a word typed next to a similar one: say it went in as a whole word, not from its second letter
    const long = now.length > was.length ? now : was, size = Math.abs(now.length - was.length);
    if(size > 1 && a + z === most && a < was.length) for(let k = 0; k <= a && k < 60; k++){
      if(k && long[a - k] !== long[a - k + size]) break;
      if(a === k || (/\s/.test(long[a - k - 1]) !== /\s/.test(long[a - k])) && /\s/.test(long[a - k + size - 1]) !== /\s/.test(long[a - k + size] ?? ' ')){ a -= k; z += k; break; }
    }
    // never cut an emoji in half
    if(a && /[\uD800-\uDBFF]/.test(now[a - 1] || '')) a--;
    if(z && /[\uDC00-\uDFFF]/.test(now[now.length - z] || '')) z--;
    if(was.length - a - z > 0) y.delete(a, was.length - a - z);
    if(now.length - a - z > 0) y.insert(a, now.slice(a, now.length - z));
  }
  function writeRuns(y, x, r){
    const spread = runs => { const f = new Array(x.length).fill(''); runs.forEach(([s, e, k]) => { for(let i = s; i < Math.min(e, x.length); i++) f[i] = k; }); return f; };
    const now = []; let at = 0;
    y.toDelta().forEach(p => { const f = [...'bius'].filter(k => p.attributes?.[k]).join(''); if(f) now.push([at, at + p.insert.length, f]); at += p.insert.length; });
    const a = spread(now), b = spread(r);
    for(let i = 0; i < x.length;){
      if(a[i] === b[i]){ i++; continue; }
      let j = i; while(j < x.length && a[j] === a[i] && b[j] === b[i]) j++;
      const f = {}; for(const k of 'bius') if(a[i].includes(k) !== b[i].includes(k)) f[k] = b[i].includes(k) ? true : null;
      y.format(i, j - i, f); i = j;
    }
  }
  function writeCell(c, was, now){
    if(was.t !== now.t) c.set('t', now.t);
    const y = c.get('x'); writeText(y, was.x, now.x);
    if(J(was.r) !== J(now.r) || (was.x !== now.x && (was.r.length || now.r.length))) writeRuns(y, now.x, now.r);
    const m = c.get('m');
    for(const k of new Set([...Object.keys(was.m), ...Object.keys(now.m)])) if(J(was.m[k]) !== J(now.m[k])) now.m[k] === undefined ? m.delete(k) : m.set(k, J(now.m[k]));
  }
  function cell(o){
    const c = new Y.Map(), x = new Y.Text(), m = new Y.Map();
    c.set('t', o.t);
    if(o.x) x.insert(0, o.x, {});
    o.r.forEach(([s, e, f]) => x.format(s, e - s, Object.fromEntries([...f].map(k => [k, true]))));
    for(const k in o.m) m.set(k, J(o.m[k]));
    c.set('x', x); c.set('m', m); return c;
  }
  /* blocks the editor built again (undo, a draft, find and replace) are matched back to the ones they came from */
  function match(els, data){
    const at = new Map(order.map((id, i) => [id, i])), used = new Set();
    const ids = els.map(el => { const id = idOf.get(el); if(id === undefined || !at.has(id) || used.has(id)) return null; used.add(id); return id; });
    if(!ids.includes(null) || used.size === order.length) return ids;
    const key = o => o.t + '\n' + o.x;
    for(let i = 0; i < ids.length; i++){
      if(ids[i] !== null) continue;
      let j = i; while(j < ids.length && ids[j] === null) j++;
      const lo = i ? at.get(ids[i - 1]) + 1 : 0, hi = j < ids.length ? at.get(ids[j]) : order.length;
      const free = []; for(let k = lo; k < hi; k++) if(!used.has(order[k])) free.push(order[k]);
      const take = (n, id) => { ids[n] = id; used.add(id); };
      let a = i, z = j - 1, p = 0, q = free.length - 1;
      while(a <= z && p <= q && key(data[a]) === key(seen.get(free[p]))) take(a++, free[p++]);
      while(a <= z && p <= q && key(data[z]) === key(seen.get(free[q]))) take(z--, free[q--]);
      const places = new Map(); for(let k = p; k <= q; k++){ const s = key(seen.get(free[k])); places.has(s) ? places.get(s).push(k) : places.set(s, [k]); }
      let last = p - 1, from = a; const pair = (n, k) => { if(n - from === k - last - 1) for(let d = 0; from + d < n; d++) take(from + d, free[last + 1 + d]); };
      for(let n = a; n <= z; n++){
        const k = places.get(key(data[n]))?.find(v => v > last); if(k === undefined) continue;
        pair(n, k); take(n, free[k]); last = k; from = n + 1;
      }
      pair(z + 1, q + 1);
      i = j - 1;
    }
    return ids;
  }
  function local(){
    if(dead) return;
    const els = MW.blocks(), data = MW.serialize().map(item), ids = match(els, data);
    const want = ids.map((id, n) => { id ??= newId(); idOf.set(els[n], id); elOf.set(id, els[n]); return id; });
    const facts = readInfo(), step = write(want, data, facts);
    if(!step) return;
    order.forEach((id, n) => { idOf.set(els[n], id); elOf.set(id, els[n]); });
    if(step.length) remember(step);
  }
  /* Text that jumps from one line to another (Enter, Backspace, deleting) notes exactly which letters it took.
     If both writers did it to the same line at the same moment, the notes tell what was doubled and what got left behind. */
  function letters(y, a = 0, z = Infinity){ // visible letters a to z, as [writer, first, count]
    const out = []; let at = 0;
    for(let it = y._start; it && at < z; it = it.right){
      if(it.deleted || !it.countable) continue;
      const f = Math.max(a, at), t = Math.min(z, at + it.length); if(t > f) out.push([it.id.client, it.id.clock + f - at, t - f]); at += it.length;
    }
    return out;
  }
  const spell = runs => (Array.isArray(runs) ? runs : []).flatMap(([c, k, n]) => Array.from({length: Math.min(n, 1e5) || 0}, (_, i) => c + ':' + (k + i)));
  const pack = ids => { const out = []; ids.forEach(k => { const [c, n] = k.split(':').map(Number), l = out[out.length - 1]; l && l[0] === c && l[1] + l[2] === n ? l[2]++ : out.push([c, n, 1]); }); return out; };
  const visible = y => spell(letters(y));
  const takes = c => [...c.keys()].filter(k => k.startsWith('took')).map(k => parse(c.get(k))).filter(t => t && Array.isArray(t.runs) && typeof t.x === 'string');
  let taken = 0;
  const took = (c, o) => c.set('took' + doc.clientID + '.' + ++taken, J(o));
  const up = x => x.toUpperCase();
  // Backspace at the start of a line joins it to the one above: which one
  function joined(c, step){
    if(!c.was.x.trim()) return '';
    const x = up(c.was.x.trim()), to = step.find(s => s.id !== c.id && s.now && s.was && up(s.now.x).trimEnd().endsWith(x) && s.now.x.length > s.was.x.length && !up(s.was.x).trimEnd().endsWith(x));
    return to ? to.id : '';
  }
  // Enter inside a line: which new line got the rest of it
  function parted(c, step){
    if(!c.was || !c.now || c.now.x.length >= c.was.x.length || !up(c.was.x).startsWith(up(c.now.x).trimEnd())) return null;
    const a = c.now.x.trimEnd().length, rest = c.was.x.slice(a), lead = rest.length - rest.trimStart().length, x = rest.trim(); if(!x) return null;
    const to = step.find(s => !s.was && s.now && up(s.now.x).trim() === up(x)); return to && {to: to.id, a: a + lead, x};
  }
  /* make the shared copy hold these blocks in this order. Gives back what changed, for undo. */
  function write(want, data, facts = []){
    const old = new Map(order.map((id, i) => [id, i]));
    const kept = want.filter(id => old.has(id)), stay = rising(kept.map(id => old.get(id))), fixed = new Set(kept.filter((_, i) => stay.has(i)));
    const edits = want.map((id, n) => [id, data[n]]).filter(([id, o]) => !fixed.has(id) || !same(seen.get(id), o));
    if(!edits.length && fixed.size === order.length && !facts.length) return null;
    const goes = new Set(want), step = [];
    order.forEach((id, n) => { if(!goes.has(id)) step.push({id, was: seen.get(id), now: null, after: order[n - 1], before: order[n + 1]}); });
    edits.forEach(([id, o]) => step.push({id, was: old.has(id) ? seen.get(id) : null, now: o, ...(old.has(id) && !fixed.has(id) && {moved: true, after: order[old.get(id) - 1], before: order[old.get(id) + 1]})}));
    doc.transact(() => {
      if(edits.length || fixed.size !== order.length){
        const raw = list.toArray(), was = new Map(order.map((id, i) => [id, i]));
        const moves = [];
        step.forEach(c => {
          const p = c.now ? parted(c, step) : null; if(c.now && !p) return;
          const src = cells.get(c.id), y = src.get('x'), x = p ? p.x : c.was.x, a = p ? p.a : 0;
          moves.push({src, x, a, to: p ? p.to : joined(c, step), runs: letters(y, a, a + x.length), ...(!p && {gone: true, after: order[was.get(c.id) - 1] || ''})});
        });
        moves.forEach(m => { const y = m.src.get('x'); if(m.gone && y.length) y.delete(0, y.length); });
        for(let i = raw.length - 1; i >= 0; i--) if(was.has(raw[i]) && !fixed.has(raw[i])){ let j = i; while(j > 0 && was.has(raw[j - 1]) && !fixed.has(raw[j - 1])) j--; list.delete(j, i - j + 1); raw.splice(j, i - j + 1); i = j; }
        for(let n = 0, at = 0; n < want.length; n++){
          if(fixed.has(want[n])){ at = raw.indexOf(want[n], at) + 1; continue; }
          let j = n; while(j < want.length && !fixed.has(want[j])) j++;
          const add = want.slice(n, j); list.insert(at, add); raw.splice(at, 0, ...add); at += add.length; n = j - 1;
        }
        edits.forEach(([id, o]) => {
          const c = lines.get(id); if(!(c instanceof Y.Map)){ lines.set(id, cell(o)); return; }
          writeCell(c, cells.has(id) ? seen.get(id) : read(c), o);
        });
        moves.forEach(({src, x, to, runs, gone, after}) => { // where each letter ended up
          let got = [], from = runs; const y = to && lines.get(to)?.get('x'), t = x.trim(), n = y && t ? up(y.toString()).lastIndexOf(up(t)) : -1;
          if(n >= 0){ const lead = x.length - x.trimStart().length, all = spell(runs), ids = spell(letters(y, n, n + t.length)); if(ids.length === t.length){ from = pack(all.slice(lead, lead + t.length)); got = pack(ids); } }
          took(src, {x: gone ? x : '', runs: from, got, ...(gone && {gone, after, whole: runs})});
        });
      }
      facts.forEach(([k, v]) => { v === undefined ? (info.delete(k), seenInfo.delete(k)) : (info.set(k, v), seenInfo.set(k, v)); });
    }, LOCAL);
    index(); seen = new Map(order.map((id, n) => [id, data[n]]));
    return step;
  }
  /* script name, title page, and the settings that decide how pages and colors come out */
  function infoNow(){
    const s = MW.state, out = new Map([['name', J(s.name || 'Untitled')]]);
    Object.keys(s.title || {}).forEach(k => { if(s.title[k] !== undefined) out.set('title:' + k, J(s.title[k])); });
    SHARED_EXTRA.forEach(k => { if(s.extra?.[k] !== undefined) out.set('extra:' + k, J(s.extra[k])); });
    Object.entries(s.extra?.makerPics || {}).forEach(([k, p]) => { if(p && typeof p === 'object' && isPic('pic:' + k)) out.set('extra:pic:' + k, picText(p)); });
    return out;
  }
  function readInfo(){
    const now = infoNow(), out = [];
    now.forEach((v, k) => { if(seenInfo.get(k) !== v) out.push([k, v]); });
    seenInfo.forEach((v, k) => { if(!now.has(k)) out.push([k, undefined]); });
    return out;
  }

  /* ---- shared copy to editor ---- */
  function spot(node, off){
    const el = (node.nodeType === 1 ? node : node.parentElement)?.closest?.('.b'), id = el && el.parentNode === MW.ed ? idOf.get(el) : undefined;
    if(id === undefined || !cells.has(id)) return null;
    const r = document.createRange(); r.selectNodeContents(el); r.setEnd(node, off);
    const n = Math.min(r.toString().length, cells.get(id).get('x').length);
    return {id, n, at: order.indexOf(id), rel: Y.createRelativePositionFromTypeIndex(cells.get(id).get('x'), n, -1)};
  }
  function find(s){
    const p = Y.createAbsolutePositionFromRelativePosition(s.rel, doc), c = p?.type?.parent, id = c && cells.get(names.get(c)) === c ? names.get(c) : null;
    if(id && order.includes(id)) return {id, n: p.index};
    if(cells.has(s.id)) return {id: s.id, n: Math.min(s.n, cells.get(s.id).get('x').length)};
    return null;
  }
  function selection(){
    const s = getSelection();
    if(document.activeElement !== MW.ed || !s.rangeCount || !MW.ed.contains(s.anchorNode) || s.anchorNode === MW.ed) return null;
    const a = spot(s.anchorNode, s.anchorOffset), f = s.isCollapsed ? a : s.focusNode === MW.ed ? null : spot(s.focusNode, s.focusOffset);
    return a && {a, f: f || a};
  }
  function point(el, off){
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n, rem = off;
    while((n = w.nextNode())){ if(rem <= n.length) return [n, rem]; rem -= n.length; }
    return [el, 0];
  }
  function select(s){
    const put = p => { const f = find(p); if(f) return point(elOf.get(f.id), f.n); const el = MW.ed.children[Math.max(0, Math.min(p.at - 1, MW.ed.children.length - 1))]; return point(el, el.textContent.length); };
    const a = put(s.a), f = s.f === s.a ? a : put(s.f);
    getSelection().setBaseAndExtent(a[0], a[1], f[0], f[1]);
  }
  /* keep the line you are looking at where it is */
  let hold = null;
  function keepView(){
    const main = document.getElementById('main'), box = main.getBoundingClientRect(), sees = el => { const r = el.getBoundingClientRect(); return r.bottom > box.top && r.top < box.bottom; };
    if(hold && hold.scroll === main.scrollTop && hold.el.isConnected) return;
    const cur = MW.ed.querySelector('.b.active');
    let el = cur && document.activeElement === MW.ed && sees(cur) ? cur : null;
    if(!el){ let a = 0, z = MW.ed.children.length - 1; while(a < z){ const m = (a + z) >> 1; if(MW.ed.children[m].getBoundingClientRect().bottom > box.top) z = m; else a = m + 1; } el = MW.ed.children[a]; }
    hold = el && sees(el) ? {el, top: el.getBoundingClientRect().top, scroll: main.scrollTop} : null;
  }
  function settle(done){
    if(!hold) return;
    const main = document.getElementById('main');
    if(hold.el.isConnected && Math.abs(main.scrollTop - hold.scroll) < 1.5 || hold.fresh){
      const d = hold.el.getBoundingClientRect().top - hold.top;
      if(Math.abs(d) >= 1){ main.scrollTop += d; hold.scroll = main.scrollTop; }
    }
    hold.fresh = false; if(done) hold = null;
  }
  function putCell(el, o, was){
    if(el.dataset.t !== o.t) el.dataset.t = o.t;
    const mine = MW.getMeta(el), m = {...o.m}; Object.keys(mine).forEach(k => { if(hidden(k)) m[k] = mine[k]; });
    if(J(mine) !== J(m)){ if(Object.keys(m).length) el.dataset.m = J(m); else delete el.dataset.m; MW.syncAttrs(el); }
    if(J(was?.m.picture) !== J(o.m.picture)){ const p = o.m.picture && MW.pictureElement(o.m.picture); if(p){ el.replaceChildren(p); return; } MW.setRich(el, o.x, o.r); return; }
    if(!was || was.x !== o.x || J(was.r) !== J(o.r) || (was.t !== o.t && MW.textOf(el) !== o.x)){ if(!o.m.picture) MW.setRich(el, o.x, o.r); }
  }
  let dirty = new Set();
  function draw(caret){
    const sel = caret ? null : selectionBefore, was = order, old = cells, moved = new Set(); selectionBefore = null;
    index(); keepView();
    if(hold) hold.fresh = true;
    if(!order.length){ local(); return; }
    const next = new Map(); let end = null;
    order.forEach(id => {
      let el = elOf.get(id); const c = cells.get(id), before = seen.get(id);
      if(el && before && old.get(id) === c && !dirty.has(c)){ next.set(id, before); return; }
      const o = read(c); next.set(id, o); // changed, new, or moved (a moved block is a new cell with the same id)
      if(!el){ el = MW.mk(o.t, o.x, o.m, o.r); elOf.set(id, el); idOf.set(el, id); }
      else if(!same(before, o)) putCell(el, o, before);
      if(!same(before, o)){
        moved.add(id);
        if(!end && caret){ let z = 0; const p = before?.x || ''; while(z < Math.min(p.length, o.x.length) && p[p.length - 1 - z] === o.x[o.x.length - 1 - z]) z++; end = {id, n: before ? o.x.length - z : o.x.length}; }
      }
    });
    dirty = new Set(); seen = next;
    const live = new Set(order.map(id => elOf.get(id)));
    [...MW.ed.children].forEach(el => { if(!live.has(el)){ el.remove(); moved.add(idOf.get(el)); } });
    let cur = MW.ed.firstElementChild;
    order.forEach(id => { const el = elOf.get(id); if(el === cur) cur = cur.nextElementSibling; else { MW.ed.insertBefore(el, cur); moved.add(id); } });
    if(sel && [sel.a.id, sel.f.id].some(id => moved.has(id))) select(sel);
    if(caret && MW.ed.children.length){
      if(!end){ const i = was.findIndex((id, n) => order[n] !== id), id = order[Math.max(0, Math.min((i < 0 ? order.length : i) - 1, order.length - 1))]; end = {id, n: seen.get(id).x.length}; }
      if(document.activeElement === MW.ed || caret === 'focus'){ MW.setCaret(elOf.get(end.id), end.n); MW.keepInView(elOf.get(end.id)); hold = null; }
    }
    drawInfo(); settle(false);
    MW.scheduleSave(); MW.refresh(); drawn();
  }
  function drawInfo(){
    const now = new Map(); info.forEach((v, k) => { if(typeof v === 'string' && (k === 'name' || k.startsWith('title:') || SHARED_EXTRA.includes(k.slice(6)) || (k.startsWith('extra:') && isPic(k.slice(6))))) now.set(k, v); });
    let title = false; const s = MW.state;
    const set = (k, v) => {
      if(k === 'name'){ const n = typeof v === 'string' ? v.slice(0, 200) : 'Untitled', f = document.getElementById('docName'); s.name = n; if(document.activeElement !== f){ f.value = n; f.dispatchEvent(new Event('input')); } return; }
      const [where, name] = [k.slice(0, 5), k.slice(6)]; if(name === '__proto__') return;
      if(where === 'extra' && isPic(name)){ const P = ((s.extra ||= {}).makerPics ||= {}); if(v && typeof v === 'object') P[name.slice(4)] = v; else delete P[name.slice(4)]; return; }
      const to = where === 'title' ? (s.title ||= {}) : (s.extra ||= {}); if(where === 'title') title = true;
      if(v === undefined) delete to[name]; else to[name] = v;
    };
    now.forEach((v, k) => { if(seenInfo.get(k) !== v) set(k, parse(v)); });
    seenInfo.forEach((v, k) => { if(!now.has(k) && k !== 'name') set(k, undefined); });
    seenInfo = now;
    if(title && !document.body.classList.contains('editing-title-pages')) MW.renderTitle();
  }

  /* ---- wiring ---- */
  let selectionBefore = null;
  list.observe((e, tr) => { if(tr.origin !== LOCAL) look = true; });
  lines.observeDeep((events, tr) => {
    if(tr.origin === LOCAL) return;
    events.forEach(e => {
      if(e.keysChanged && [...e.keysChanged].some(k => String(k).startsWith('took'))) look = true;
      if(e.target === lines){ look = true; e.keysChanged?.forEach(k => dirty.add(lines.get(k))); return; }
      let t = e.target; while(t && t.parent !== lines) t = t.parent; if(t){ dirty.add(t); if(!cells.has(names.get(t))) look = true; }
    });
  });
  doc.on('update', (u, origin) => update(u, origin !== REMOTE));
  /* A word the keyboard has not finished (suggestions on a phone, accents) must not be redrawn under the writer.
     Only changes to that one line wait for it; a second copy tells which ones those are. Everything else shows at once. */
  let ahead = null, quiet = 0;
  const flush = () => { clearTimeout(quiet); composing = false; if(dead) return; local(); const l = late; late = []; l.forEach(receive); };
  const rest = () => { clearTimeout(quiet); quiet = setTimeout(flush, 2500); }; // some keyboards never say that they finished
  const onStart = () => { composing = true; rest(); }, onEnd = () => { composing = false; setTimeout(flush); }, onInput = () => { if(composing) rest(); };
  MW.ed.addEventListener('compositionstart', onStart); MW.ed.addEventListener('compositionupdate', onStart); MW.ed.addEventListener('compositionend', onEnd); MW.ed.addEventListener('input', onInput);
  doc.on('update', u => { if(ahead) Y.applyUpdate(ahead, u); });
  function mustWait(u){
    const el = getSelection().anchorNode, b = (el?.nodeType === 1 ? el : el?.parentElement)?.closest?.('.b'), id = b && idOf.get(b);
    if(!id || !cells.has(id)) return true;
    if(!ahead){ ahead = new Y.Doc(); Y.applyUpdate(ahead, Y.encodeStateAsUpdate(doc)); }
    Y.applyUpdate(ahead, u);
    const now = cells.get(id), then = ahead.getMap('lines').get(id), look = c => J([c.get('t'), c.get('x').toDelta(), c.get('m')]);
    return !(then instanceof Y.Map) || look(now) !== look(then) || !ahead.getArray('order').toArray().includes(id);
  }
  function receive(u){
    if(dead) return;
    local();
    if(composing && mustWait(u)){ late.push(u); return; } selectionBefore = selection();
    Y.applyUpdate(doc, u, REMOTE); if(host) tidy(); draw();
  }
  /* the host settles what two people did at the same moment, or while they were apart */
  let look = true;
  function tidy(){
    if(!look) return; look = false;
    const found = new Set(), extra = [], left = []; let raw = list.toArray();
    raw.forEach((id, i) => { if(found.has(id) || !(lines.get(id) instanceof Y.Map)) extra.push(i); else found.add(id); });
    const from = new Map(); let twice = false;
    lines.forEach((c, id) => {
      if(!(c instanceof Y.Map) || !(c.get('x') instanceof Y.Text)) return;
      const all = takes(c), had = all.length > 1 ? new Set() : null;
      all.forEach(t => {
        const ids = spell(t.runs); spell(t.got).forEach((k, i) => { if(k !== ids[i]) from.set(k, ids[i]); });
        if(had) ids.forEach(k => { if(had.has(k)) twice = true; had.add(k); });
      });
      if(!found.has(id) && c.get('x').toString().trim()) left.push([id, c, all]);
    });
    if(!extra.length && !twice && !left.length) return;
    const root = k => { for(let n = 0; from.has(k) && n < 5000; n++) k = from.get(k); return k; };
    const place = id => { for(let n = 0; id && !found.has(id) && n < 5000; n++) id = lines.get(id) instanceof Y.Map ? takes(lines.get(id)).filter(t => t.gone).pop()?.after : ''; return list.toArray().indexOf(id) + 1; };
    doc.transact(() => {
      extra.reverse().forEach(i => list.delete(i)); raw = list.toArray();
      if(twice){ // the same letter shows in two places: keep one, first of all where someone kept writing in it
        const count = new Map(), rows = raw.map(id => { const ids = visible(lines.get(id).get('x')).map(root); ids.forEach(k => count.set(k, (count.get(k) || 0) + 1)); return {id, ids}; });
        rows.forEach(w => { const d = w.ids.map(k => count.get(k) > 1), a = d.indexOf(true), z = d.lastIndexOf(true); w.hit = a >= 0; w.lived = a >= 0 && d.slice(a, z).includes(false); });
        const kept = new Set();
        rows.filter(w => w.hit).sort((a, b) => b.lived - a.lived).forEach(w => {
          const y = lines.get(w.id).get('x'), out = []; w.ids.forEach((k, i) => { if(count.get(k) > 1){ if(kept.has(k)) out.push(i); else kept.add(k); } });
          for(let i = out.length - 1; i >= 0; i--){ let j = i; while(j > 0 && out[j - 1] === out[j] - 1) j--; y.delete(out[j], i - j + 1); i = j; }
          if(out.length && !y.toString().trim() && list.length > 1){
            const i = list.toArray().indexOf(w.id); took(lines.get(w.id), {x: '', runs: [], got: [], gone: true, after: list.get(i - 1) || ''}); list.delete(i); found.delete(w.id);
          }
        });
      }
      // words typed in a line that went away. If its text went on to another such line, that one is settled after it.
      const open = new Set(left.map(l => l[0])), late = new Map(left.map(l => [l[0], l])), sorted = [], met = new Set();
      const map = () => { const w = new Map(); [...open, ...found].forEach(f => { const t = lines.get(f).get('x'); visible(t).forEach(k => w.set(root(k), [t, k, f])); }); return w; };
      const parts = c => {
        const near = [], words = [];
        for(let it = c.get('x')._start; it; it = it.right){
          if(!it.deleted){ if(it.content.str) words.push([near.length, it.content.str, spell([[it.id.client, it.id.clock, it.length]])]); continue; }
          for(let i = 0; i < it.length; i++) near.push(it.id.client + ':' + (it.id.clock + i));
        }
        return {near, words};
      };
      const spot = ({near, words}, where, id) => words.map(([n]) => {
        const ok = k => { const w = where.get(root(k)); return w && w[2] !== id ? w : null; };
        for(let i = n - 1; i >= 0; i--){ const w = ok(near[i]); if(w) return [...w, 1]; } for(let i = n; i < near.length; i++){ const w = ok(near[i]); if(w) return [...w, 0]; } return null;
      });
      if(left.length > 1){
        const where = map(), visit = id => { if(met.has(id)) return; met.add(id); spot(parts(late.get(id)[1]), where, id).forEach(w => { if(w && open.has(w[2])) visit(w[2]); }); sorted.unshift(late.get(id)); };
        left.forEach(l => visit(l[0]));
      } else sorted.push(...left);
      sorted.forEach(([id, c, all]) => {
        const y = c.get('x'), {near, words} = parts(c), where = map(), spots = spot({near, words}, where, id); open.delete(id);
        const trace = (runs, got) => { spell(got).forEach((k, i) => { const f = spell(runs)[i]; if(f && f !== k) from.set(k, f); }); return {x: '', runs, got}; };
        if(words.length && spots.every(Boolean)){
          for(let i = words.length - 1; i >= 0; i--){
            const [t, k, , d] = spots[i], n = visible(t).indexOf(k) + d; t.insert(n, words[i][1]); took(c, trace(pack(words[i][2]), letters(t, n, n + words[i][1].length)));
          }
          y.delete(0, y.length); return;
        }
        // nothing around it is left: the line comes back as it was, with the new words in it
        const g = all.filter(t => t.gone).pop(), whole = g ? spell(g.whole) : [], order = new Map(whole.map((k, i) => [k, i]));
        if(g?.x && whole.length === g.x.length){
          const back = words.map(([n, x, ids]) => { let i = n - 1; while(i >= 0 && !order.has(near[i])) i--; return [i < 0 ? 0 : order.get(near[i]) + 1, x, ids]; }); let out = ''; const ids = [];
          for(let i = 0; i <= g.x.length; i++){ back.forEach(([n, x, k]) => { if(n === i){ out += x; ids.push(...k); } }); if(i < g.x.length && !where.has(root(whole[i]))){ out += g.x[i]; ids.push(whole[i]); } }
          y.delete(0, y.length); y.insert(0, out); took(c, trace(pack(ids), letters(y)));
        }
        list.insert(place(g?.after), [id]); found.add(id);
      });
    }, REPAIR);
  }
  /* Undo and redo take back only what was typed here, as ordinary edits, so the partner's words stay. */
  let past = [], future = [], lastEdit = 0;
  function remember(step){
    const now = Date.now(); future = [];
    if(past.length && now - lastEdit < 600) past[past.length - 1].push(step); else past.push([step]);
    if(past.length > 300) past.shift(); lastEdit = now;
  }
  const span = (from, to) => { let a = 0, z = 0; const most = Math.min(from.length, to.length); while(a < most && from[a] === to[a]) a++; while(z < most - a && from[from.length - 1 - z] === to[to.length - 1 - z]) z++; return {a, out: from.slice(a, from.length - z), put: to.slice(a, to.length - z)}; };
  // take my change (was to now) back out of o, which the partner may have changed since
  function without(o, was, now){
    const m = {...o.m}, n = {t: o.t === now.t ? was.t : o.t, x: o.x, r: o.r, m};
    for(const k of new Set([...Object.keys(was.m), ...Object.keys(now.m)])) if(J(o.m[k]) === J(now.m[k])){ if(was.m[k] === undefined) delete m[k]; else m[k] = was.m[k]; }
    if(o.x === now.x){ if(J(o.r) === J(now.r) || was.x !== now.x){ n.x = was.x; n.r = was.r; } return n; }
    if(was.x === now.x) return n;
    const mine = span(was.x, now.x), theirs = span(now.x, o.x), end = mine.a + mine.put.length, shift = theirs.put.length - theirs.out.length;
    let at = mine.a, len = mine.put.length, back = mine.out;
    if(theirs.a >= end);                                               // they wrote after it
    else if(theirs.a + theirs.out.length <= mine.a) at += shift;       // before it
    else if(theirs.a >= mine.a && theirs.a + theirs.out.length <= end){ len += shift; back += theirs.put; } // inside it: theirs stays
    else { // around it: look for my words
      if(len < 3) return n;
      const right = o.x.indexOf(mine.put, mine.a), left = o.x.lastIndexOf(mine.put, mine.a); at = right < 0 || (left >= 0 && mine.a - left < right - mine.a) ? left : right; if(at < 0) return n;
    }
    n.x = o.x.slice(0, at) + back + o.x.slice(at + len);
    const move = v => v <= at ? v : v >= at + len ? v + back.length - len : at;
    n.r = o.r.map(([s, e, f]) => [move(s), move(e), f]).filter(([s, e]) => e > s);
    return n;
  }
  function turn(from, to){
    local(); const entry = from.pop(); if(!entry) return;
    const now = order.map(id => ({id, o: seen.get(id)})), where = id => now.findIndex(c => c.id === id);
    const place = c => { const a = where(c.after), b = where(c.before); return a >= 0 ? a + 1 : b >= 0 ? b : now.length; };
    entry.slice().reverse().forEach(step => step.slice().reverse().forEach(c => {
      const i = where(c.id);
      if(!c.now){ if(i < 0) now.splice(place(c), 0, {id: c.id, o: c.was}); return; }
      if(i < 0) return;
      if(!c.was){ if(now[i].o.x === c.now.x){ if(now.length > 1) now.splice(i, 1); else now[i].o = {t: 'action', x: '', r: [], m: {}}; } else now[i].o = without(now[i].o, {...c.now, x: '', r: []}, c.now); return; }
      now[i].o = without(now[i].o, c.was, c.now);
      if(c.moved){ const [b] = now.splice(i, 1); now.splice(place(c), 0, b); }
    }));
    const before = new Map(seen), keep = {order, cells}, step = write(now.map(c => c.id), now.map(c => c.o)); lastEdit = 0;
    if(!step?.length) return;
    to.push([step]); step.forEach(c => dirty.add(cells.get(c.id))); seen = before; order = keep.order; cells = keep.cells; draw('caret');
  }
  let started = false;
  return {
    doc, local, receive,
    receiveOnly(u){ Y.applyUpdate(doc, u, REMOTE); },
    /* a new session: this script becomes the shared copy */
    fill(){ index(); seen = new Map(); seenInfo = new Map(); local(); },
    /* a session kept from before. trust: 'editor' when the script was saved after the shared copy, else 'copy' */
    resume(updates, trust){
      doc.transact(() => updates.forEach(u => Y.applyUpdate(doc, u, REMOTE)), REMOTE);
      index(); cells.forEach((c, id) => seen.set(id, read(c)));
      info.forEach((v, k) => { if(typeof v === 'string') seenInfo.set(k, v); }); dirty = new Set();
      if(trust === 'editor'){ local(); return; }
      const els = MW.blocks(), data = MW.serialize().map(item);
      match(els, data).forEach((id, n) => { if(id !== null){ idOf.set(els[n], id); elOf.set(id, els[n]); } });
      els.forEach((el, n) => { const id = idOf.get(el); if(id !== undefined) seen.set(id, data[n]); });
      cells.forEach(c => dirty.add(c)); seenInfo = infoNow(); draw();
    },
    start(){
      started = true; past = []; future = [];
      MW.liveUndo = {undo: () => turn(past, future), redo: () => turn(future, past)};
    },
    /* title, blocks: what a partner's first copy is made of */
    copy(){
      index(); const title = {}, extra = {};
      info.forEach((v, k) => { const o = parse(v), n = k.slice(6); if(o === undefined || n === '__proto__') return; if(k.startsWith('title:')) title[n] = o; else if(k.startsWith('extra:') && SHARED_EXTRA.includes(n)) extra[n] = o; else if(k.startsWith('extra:') && isPic(n) && o && typeof o === 'object') (extra.makerPics ||= {})[n.slice(4)] = o; });
      return {name: String(parse(info.get('name')) || 'Untitled').slice(0, 200), title, extra, blocks: order.map(id => { const {t, x, r, m} = read(cells.get(id)); return {t, x, ...(Object.keys(m).length && {m}), ...(r.length && {r})}; })};
    },
    /* before a new partner gets the script: lines deleted earlier go for good */
    purge(){ local(); const keep = new Set(order); doc.transact(() => [...lines.keys()].forEach(id => { if(!keep.has(id)) lines.delete(id); }), REPAIR); },
    /* a short fingerprint, to check that both copies are the same */
    sum(){
      local(); const text = J([order.map(id => { const {t, x, r, m} = read(cells.get(id)); return [id, t, x, r, m]; }), [...info.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1)]);
      let a = 0xdeadbeef, b = 0x41c6ce57; for(let i = 0; i < text.length; i++){ const k = text.charCodeAt(i); a = Math.imul(a ^ k, 2654435761); b = Math.imul(b ^ k, 1597334677); }
      return (a >>> 0).toString(36) + (b >>> 0).toString(36);
    },
    drafts: () => notes ? Object.fromEntries(DRAFTS_EXTRA.filter(k => MW.state.extra?.[k]).map(k => [k, MW.state.extra[k]])) : {},
    draftKeys: DRAFTS_EXTRA,
    vector: () => Y.encodeStateVector(doc),
    since: v => Y.encodeStateAsUpdate(doc, v),
    cursor(){ const s = selection(); return s && Y.relativePositionToJSON(s.f.rel); },
    place(json){
      let f = null; try { f = find({rel: Y.createRelativePositionFromJSON(json), id: '', n: 0}); } catch {}
      return f && elOf.get(f.id)?.isConnected ? {el: elOf.get(f.id), at: point(elOf.get(f.id), f.n)} : null;
    },
    settle: () => settle(true),
    close(){
      dead = true; doc.destroy(); if(started){ delete MW.liveUndo; MW.resetUndo(); }
      clearTimeout(quiet); ahead?.destroy(); MW.ed.removeEventListener('compositionstart', onStart); MW.ed.removeEventListener('compositionupdate', onStart); MW.ed.removeEventListener('compositionend', onEnd); MW.ed.removeEventListener('input', onInput);
    }
  };
}
