/* Shots — the shot list, a tab of Movie Maker. Every shot is added by hand; nothing is read from the script.
   Shots are kept on their scene heading, in shots: [{id, d description, s size, a angle, m move, l lens,
   c camera, e equipment, t minutes, n the number it was slated with, once it is done}], so they follow the
   scene, undo, Write Together and the saved script. Numbers are worked out: 1, 1A, 1B, without I and O.
   A done shot keeps its number, and the others take the ones that are left.
   A shot's picture is p, the key of one in state.extra.makerPics {src, w, h}, and f when all of it shows instead
   of filling the frame. Pictures stay out of the lines so undo does not copy them. The frame shape is makerFrame. */
window.MW && (window.MW.shotList = K => {
  const MW = window.MW, {root, rows, sheet, count, view, esc, plural, two, f8, TIME, told, hm, readTime, shrink} = K;
  const COLS = [
    ['s', 'Size', ['Wide', 'Full', 'Medium', 'Medium two', 'Close-up', 'Extreme close-up', 'Over shoulder', 'Insert']],
    ['a', 'Angle', ['Eye level', 'Low', 'High', 'Overhead', 'Dutch', 'Point of view']],
    ['m', 'Move', ['Static', 'Pan', 'Tilt', 'Push in', 'Pull out', 'Dolly', 'Tracking', 'Handheld', 'Steadicam', 'Crane', 'Zoom']],
    ['l', 'Lens'], ['c', 'Camera'], ['e', 'Equipment'], ['t', 'Time']];
  const WIDTH = {s:104, a:78, m:78, l:44, c:64, e:92, t:46}, MAX = {d:200, l:20, c:30, e:80, t:8, s:40, a:40, m:40}, KEY = 'mw.maker.shotcols', VIEW = 'mw.maker.shotview', PICS = 'mw.maker.shotpics';
  const SHAPES = [['1.78', '16:9'], ['1.85', '1.85'], ['2.39', '2.39'], ['1.33', '4:3']];
  let shown = ['s', 'a', 'm', 'l', 't'];
  try { const v = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(v)) shown = COLS.map(c => c[0]).filter(k => v.includes(k)); } catch {}
  let boards = false, thumbs = true; try { boards = localStorage.getItem(VIEW) === 'boards'; thumbs = localStorage.getItem(PICS) !== '0'; } catch {}
  const keep = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  const cols = () => COLS.filter(c => shown.includes(c[0]));
  const str = v => typeof v === 'string' ? v : '', newId = () => Math.random().toString(36).slice(2, 10);
  const stored = b => { const a = MW.getMeta(b).shots; return Array.isArray(a) ? a.filter(x => x && typeof x === 'object' && x.id) : []; };
  const empty = x => !x.n && !x.t && !x.p && !['d', 's', 'a', 'm', 'l', 'c', 'e'].some(k => str(x[k]));
  let D = null, B = null, tab = null, day = null, scene = null, F = new Map(), lists = new Map(), edit = null, drag = null, fresh = null, last = '', ate = false;

  /* ================= numbers ================= */
  const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O on a slate
  const suffix = n => { let t = ''; while (n > 0){ n--; t = ABC[n % 24] + t; n = Math.floor(n / 24); } return t; };
  const slate = label => { const m = /^(\d+)([A-Z]+)$/i.exec(label); return m ? m[2].toUpperCase() + m[1] : String(label); }; // scene 12A is slated A12, so 12A stays the second shot of scene 12
  function number(){
    const taken = new Set(MW.blocks().filter(b => MW.isSceneHeading(b)).flatMap(b => stored(b).map(x => str(x.n)).filter(Boolean)));
    lists = new Map(D.scenes.map(s => {
      let i = 0; const next = () => { let t; do t = slate(s.label) + suffix(i++); while (taken.has(t)); return t; };
      return [s, stored(s.b).map(x => ({...x, no:str(x.n) || next()}))];
    }));
  }
  const of = s => lists.get(s) || [], all = L => L.flatMap(of), mins = L => L.reduce((n, x) => n + (+x.t > 0 ? +x.t : 0), 0), done1 = L => L.filter(x => x.n).length;

  /* ================= changes ================= */
  const live = s => s.b.isConnected ? s.b : K.read().scenes.find(x => x.idx === s.idx)?.b;
  function put(s, fn){ K.change(() => { const b = live(s); if (!b) return; const L = fn(stored(b)); MW.setMeta(b, {shots:L.length ? L : null}); }); MW.scheduleSave(); }
  const set = (s, id, k, v) => put(s, L => L.map(x => { if (x.id !== id) return x; x = {...x, [k]:v}; if (!v) delete x[k]; return x; }));

  /* ================= pictures ================= */
  const urls = new Map(), good = new WeakMap(), extra = () => MW.state.extra || (MW.state.extra = {});
  const shape = () => { const v = extra().makerFrame; return SHAPES.some(s => s[0] === v) ? v : '1.78'; };
  function picOf(x){
    const k = str(x.p), P = extra().makerPics, p = k && P && Object.hasOwn(P, k) ? P[k] : null; if (!p || typeof p !== 'object') return null;
    if (!good.has(p)) good.set(p, /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p.src) && p.w > 0 && p.h > 0);
    return good.get(p) ? p : null;
  }
  function urlOf(p){
    if (!urls.has(p)){ const s = atob(p.src.split(',')[1]), u = new Uint8Array(s.length); for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i); urls.set(p, URL.createObjectURL(new Blob([u], {type:'image/jpeg'}))); }
    return urls.get(p);
  }
  // pictures no shot uses any more go when the script is opened again, unless a saved version still has them
  function tidy(){
    urls.forEach(u => URL.revokeObjectURL(u)); urls.clear(); const P = MW.state.extra?.makerPics; if (!P || MW.liveUndo || !Object.keys(P).length) return;
    const used = JSON.stringify([MW.serialize(), MW.state.extra.room?.snapshots]); for (const k of Object.keys(P)) if (!used.includes('"' + k + '"')) delete P[k];
  }
  // the first goes on the shot, the others on the next shots without one, then on new shots
  async function take(files, s, id){
    done(true); const script = MW.state.id, got = []; if (files.length > 1) MW.toast('Adding ' + files.length + ' pictures…', 4000);
    for (const f of files){ try { got.push(await shrink(f, 640, .8)); } catch {} }
    if (MW.state.id !== script) return; if (got.length < files.length) MW.toast(files.length === 1 ? 'That picture could not be opened. Try a JPG or PNG.' : plural(files.length - got.length, 'picture') + ' could not be opened. Try JPG or PNG.', 4000); else if (files.length > 1) MW.toast(got.length + ' pictures added');
    if (!got.length || (id && !of(s).some(x => x.id === id))) return;
    done(true); const P = extra().makerPics || (extra().makerPics = {}), keys = got.map(p => { const k = newId() + newId(); P[k] = p; return k; });
    put(s, L => { L = [...L]; let i = id ? L.findIndex(x => x.id === id) : L.length; keys.forEach((p, n) => { if (n || !id) do i++; while (i < L.length && L[i].p); if (i >= L.length){ L.push({id:newId(), p}); i = L.length - 1; } else { const {f, ...x} = L[i]; L[i] = {...x, p}; } }); return L; });
    if (id && document.activeElement === document.body) find('[data-shot="' + CSS.escape(id) + '"] [data-pic]')?.focus({preventScroll:true});
  }
  const file = document.createElement('input'); file.type = 'file'; file.accept = 'image/*'; file.hidden = true; file.id = 'mk-shotpic'; document.body.append(file); let goes = null;
  function choose(k){ goes = k; file.click(); }
  file.onchange = () => { const L = [...file.files], k = goes; file.value = ''; goes = null; if (!L.length || !k) return; const [, i, id] = k.split('.'), s = byIdx(i); if (s) take(L, s, id); };
  function frame(s, x, cls){
    const p = picOf(x); return '<button type="button" class="' + cls + (p ? '' : ' no') + (x.f ? ' all' : '') + '" data-pic="p.' + s.idx + '.' + esc(x.id) + '" aria-label="' + (p ? 'Picture of' : 'Add picture to') + ' shot ' + esc(x.no) + '"' + (p ? ' aria-haspopup="menu"' : '') + '>' + (p ? '<img src="' + urlOf(p) + '" alt="" draggable="false">' : cls === 'bd-f' ? 'Add picture' : '') + '</button>';
  }
  // dropped pictures: caught before the script page, which would put them in the script
  const ours = e => on() && !root.hidden && !document.querySelector('dialog[open],.modal-bg.open') && [...(e.dataTransfer?.types || [])].includes('Files');
  const isPic = f => /^image\//.test(f.type) || /\.(hei[cf]|jpe?g|png|gif|webp)$/i.test(f.name);
  let over = null; const mark = el => { if (el === over) return; over?.classList.remove('over'); over = el; el?.classList.add('over'); };
  const spotFor = e => e.target.closest?.('[data-shot]') || e.target.closest?.('.sl section') || null;
  addEventListener('dragenter', e => { if (ours(e)){ e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  addEventListener('dragover', e => { if (!ours(e)) return; e.preventDefault(); e.stopImmediatePropagation(); e.dataTransfer.dropEffect = 'copy'; mark(spotFor(e)); }, true);
  addEventListener('dragleave', e => { if (!e.relatedTarget) mark(null); }, true);
  addEventListener('drop', e => {
    if (!ours(e)) return; const to = spotFor(e); mark(null); const L = [...e.dataTransfer.files], P = L.filter(isPic); if (L.length && !P.length) return; // a screenplay opens as usual
    e.preventDefault(); e.stopImmediatePropagation(); if (!P.length) return;
    const s = to && byIdx(to.dataset.of ?? to.dataset.scene); if (!s) return void MW.toast('Drop the picture on a shot'); take(P, s, to.dataset.shot);
  }, true);

  /* ================= the page ================= */
  function cell(k, o){ F.set(k, o); return '<button type="button" class="sl-f' + (o.v ? '' : ' no') + (o.cls ? ' ' + o.cls : '') + '" data-f="' + esc(k) + '" aria-label="' + esc(o.label + (o.v ? ', ' + o.v : '')) + '"' + (o.menu ? ' aria-haspopup="menu"' : '') + '>' + (esc(o.v || o.add || '') || '&nbsp;') + '</button>'; }
  function rowHtml(s, x){
    if (boards) return boardHtml(s, x);
    return '<div class="sl-s' + (x.n ? ' done' : '') + '" data-shot="' + esc(x.id) + '" data-of="' + s.idx + '"><button type="button" class="sl-k" data-tick aria-pressed="' + !!x.n + '" aria-label="Shot ' + esc(x.no) + ' done"></button><b>' + esc(x.no) + '</b>' + (small ? frame(s, x, 'sl-th') : '') +
      words(s, x) + cols().map(c => colCell(s, x, c)).join('') + cutHtml(x) + '</div>';
  }
  const cutHtml = x => '<button type="button" class="sl-x" data-cut aria-label="Remove shot ' + esc(x.no) + '" title="Remove shot">×</button>';
  const words = (s, x) => cell('s.' + s.idx + '.' + x.id + '.d', {v:str(x.d), add:'Description', label:'Description of shot ' + x.no, set:v => set(s, x.id, 'd', v), s, x, cls:'sl-d'});
  const colCell = (s, x, [c, n, menu]) => cell('s.' + s.idx + '.' + x.id + '.' + c, {v:c === 't' ? (x.t > 0 ? hm(x.t) : '') : str(x[c]), add:n, label:n + ', shot ' + x.no, menu, col:c, time:c === 't', set:v => set(s, x.id, c, v), s, x, cls:c === 't' ? 'r' : 'c-' + c});
  const boardHtml = (s, x) => '<div class="bd-s' + (x.n ? ' done' : '') + '" data-shot="' + esc(x.id) + '" data-of="' + s.idx + '">' + frame(s, x, 'bd-f') + '<div class="bd-m"><button type="button" class="sl-k" data-tick aria-pressed="' + !!x.n + '" aria-label="Shot ' + esc(x.no) + ' done"></button><b>' + esc(x.no) + '</b>' +
    ['s', 'l', 't'].map(c => colCell(s, x, COLS.find(q => q[0] === c))).join('') + '</div>' + words(s, x) + cutHtml(x) + '</div>';
  let small = false; // the list shows small pictures once there are some
  function sceneHtml(s){
    const L = of(s);
    return '<section data-scene="' + s.idx + '"><header><h2>' + esc(s.label) + '</h2><span>' + s.ie + '</span><h2 class="set">' + esc(s.home.name) + '</h2><span>' + (TIME[s.dn] || '') + '</span><i></i><span>' + (L.length ? plural(L.length, 'shot') : '') + '</span><b>' + f8(s.e8) + '</b></header><div class="sl-l">' +
      cell('li.' + s.idx, {v:told(s, 'line'), add:'Description', label:'Description of scene ' + s.label, max:140, set:v => K.change(() => MW.setMeta(live(s), {line:v || null}))}) + '</div><div class="sl-rows' + (boards ? ' bd' : '') + '">' + L.map(x => rowHtml(s, x)).join('') + '</div><button type="button" class="sl-add" data-add="' + s.idx + '">Add shot</button></section>';
  }
  const dayName = d => 'Day ' + (B.days.indexOf(d) + 1);
  const theDay = () => B.days.find(d => d.id === day), theScene = () => D.scenes.find(s => s.idx === scene);
  function settle(d, b){
    D = d; B = b; number(); const L = B.days.filter(x => x.scenes.length);
    if (!tab) tab = L.length ? 'days' : 'scenes';
    if (!theDay()){ const n = new Date(), v = n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0'); day = (L.find(x => x.date && x.date >= v) || L[0] || B.days[0])?.id ?? null; }
    if (!theScene()) scene = (theDay()?.scenes[0] || D.scenes[0])?.idx ?? null;
  }
  const facts = L => [[L.length, L.length === 1 ? 'shot' : 'shots'], done1(L) && [done1(L), 'done'], mins(L) && [hm(mins(L)), '']].filter(Boolean);
  const item = (kind, id, on, u, b, i, em) => '<button type="button" class="mk-row' + (on ? ' on' : '') + '" data-pick="' + kind + '.' + id + '"' + (on ? ' aria-current="true"' : ' tabindex="-1"') + '><u>' + esc(u) + '</u><b title="' + esc(b) + '">' + esc(b) + '</b><i>' + esc(i) + '</i><em>' + em + '</em></button>';
  function render(d, b){
    if (edit || drag) return; settle(d, b);
    const top = view.scrollTop, held = root.contains(document.activeElement) ? where(document.activeElement) : null; F = new Map();
    tabs.forEach(t => { const s = t.dataset.shots === tab; t.setAttribute('aria-selected', String(s)); t.tabIndex = s ? 0 : -1; });
    const n = L => L.length ? plural(L.length, 'shot') : 'No shots', t = L => mins(L) ? hm(mins(L)) : '';
    const list = tab === 'days' ? B.days.map((x, i) => { const L = all(x.scenes); return item('days', x.id, x.id === day, two(i + 1), x.date ? K.say(x.date) : 'Day ' + (i + 1), plural(x.scenes.length, 'scene') + '  ·  ' + n(L), t(L)); }).join('')
      : D.scenes.map(s => item('scenes', s.idx, s.idx === scene, two(s.label), s.home.name, [s.ie, TIME[s.dn], n(of(s))].filter(Boolean).join('  ·  '), t(of(s)))).join('');
    if (list !== last || !rows.querySelector('[data-pick]')){ const y = rows.scrollTop; last = list; rows.innerHTML = list; rows.scrollTop = y; }
    const every = all(D.scenes); count.textContent = plural(every.length, 'shot') + '   ·   ' + D.scenes.filter(s => of(s).length).length + ' of ' + plural(D.scenes.length, 'scene');
    const S = tab === 'days' ? theDay()?.scenes || [] : [theScene()].filter(Boolean), L = all(S), at = tab === 'days' ? theDay() : B.days.find(x => x.scenes.includes(S[0]));
    if (!D.scenes.length) sheet.innerHTML = K.headHtml(true) + '<h1>No scenes yet</h1>';
    else if (!S.length) sheet.innerHTML = K.headHtml(true) + '<h1>' + (B.days.some(x => x.scenes.length) ? 'No scenes on ' + dayName(at) : 'No scenes scheduled yet') + '</h1><button type="button" class="sl-go" data-go>Open Schedule</button>';
    else {
      const C = cols(), wide = C.map(c => WIDTH[c[0]] + 'px').join(' '), slim = C.map(c => 'minmax(0,' + WIDTH[c[0]] + 'fr)').join(' ');
      small = thumbs && !boards && all(D.scenes).some(picOf); sheet.style.setProperty('--shape', shape());
      sheet.innerHTML = K.headHtml(true) + '<div class="sl-way" role="group" aria-label="View">' + [['list', 'List'], ['boards', 'Boards']].map(([v, n]) => '<button type="button" data-view="' + v + '" aria-pressed="' + ((v === 'boards') === boards) + '">' + n + '</button>').join('') + '</div><div class="sl-top"><h1>' + (tab === 'days' ? dayName(at) : 'Scene ' + esc(S[0].label)) + '</h1><p class="mk-sum">' + (at && tab !== 'days' ? '<span>' + dayName(at) + '</span>' : '') + (at?.date ? '<span>' + esc(K.say(at.date)) + '</span>' : '') + facts(L).map(([a, w]) => '<span><b>' + a + '</b>' + (w ? ' ' + w : '') + '</span>').join('') + '</p></div>' +
        '<div class="sl' + (boards ? ' boards' : '') + (C.length > 5 || (small && C.length > 4) ? ' many' : '') + (small ? ' pics' : '') + '" style="--wide:44px ' + (small ? '84px ' : '') + 'minmax(0,1fr) ' + wide + ';--slim:44px ' + (small ? '84px ' : '') + (slim || 'minmax(0,1fr)') + '"><div class="sl-c"><span>Shot</span>' + (small ? '<span class="sl-p">Picture</span>' : '') + '<span class="sl-d">Description</span>' + C.map(c => '<span' + (c[0] === 't' ? ' class="r"' : '') + '>' + c[1] + '</span>').join('') + '</div>' + S.map(sceneHtml).join('') + '</div>';
    }
    view.scrollTop = top; if (held) find(held)?.focus({preventScroll:true});
  }
  // where the keyboard is, to put it back after a redraw
  const where = el => el.dataset?.f !== undefined ? '[data-f="' + CSS.escape(el.dataset.f) + '"]' : el.dataset?.pic !== undefined ? '[data-pic="' + CSS.escape(el.dataset.pic) + '"]' : el.dataset?.view !== undefined ? '[data-view="' + el.dataset.view + '"]' : el.dataset?.pick !== undefined ? '[data-pick="' + el.dataset.pick + '"]' : el.dataset?.add !== undefined ? '[data-add="' + el.dataset.add + '"]' : el.dataset?.tick !== undefined ? '[data-shot="' + CSS.escape(el.closest('[data-shot]').dataset.shot) + '"] [data-tick]' : null;
  const find = q => q && root.querySelector(q), field = k => find('[data-f="' + CSS.escape(k) + '"],[data-pic="' + CSS.escape(k) + '"]');
  const byIdx = i => D.scenes.find(s => s.idx === +i);

  /* ================= typing ================= */
  function type(b){
    const k = b?.dataset.f, o = F.get(k); if (!o) return; const f = document.createElement('input');
    f.value = o.v; f.maxLength = o.max || MAX[o.col || 'd']; f.setAttribute('aria-label', o.label); f.autocomplete = 'off'; f.spellcheck = !o.col; f.className = b.className.replace(/\bno\b/, ''); if (o.time) f.placeholder = '0:00'; else if (!o.col) f.placeholder = 'Description';
    edit = {f, k, o}; b.replaceWith(f); f.focus({preventScroll:true}); f.select(); f.scrollIntoView({block:'nearest'});
  }
  // to: the field being gone to. A new shot left with nothing in it goes away again
  function done(save, to = ''){
    if (!edit) return true; const {f, k, o} = edit; edit = null; let v = f.value.replace(/\s+/g, ' ').trim();
    if (o.x && !o.col && empty(o.x) && (!save || !v) && !to.startsWith(k.slice(0, -1))){ fresh = null; put(o.s, L => L.filter(x => x.id !== o.x.id)); return true; }
    if (!save || v === o.v){ K.render(); return true; }
    if (o.time){ v = /^\d+$/.test(v) ? +v : v ? readTime(v) : 0; if (v === null || v === ''){ MW.toast('Type a time like 0:30'); K.render(); return false; } }
    o.set(v); MW.scheduleSave(); return true;
  }
  function add(s){ const id = newId(); fresh = id; put(s, L => [...L, {id}]); type(field('s.' + s.idx + '.' + id + '.d')); }
  function open(k){ const b = k && field(k), o = F.get(k); if (!b) return; if (o.menu){ b.scrollIntoView({block:'nearest'}); openPick(b); } else type(b); }
  function step(k, back){ const L = [...F.keys()], n = L[L.indexOf(k) + (back ? -1 : 1)]; if (edit) done(true, n); open(n); }
  sheet.addEventListener('focusout', e => { if (edit && e.target === edit.f) setTimeout(() => { if (edit && edit.f === e.target && document.activeElement !== e.target && document.hasFocus()) done(true); }); });
  sheet.addEventListener('keydown', e => {
    if (edit && e.target === edit.f){
      e.stopPropagation(); const {k, o, f} = edit;
      if (e.key === 'Enter' && !e.isComposing){
        e.preventDefault(); const more = o.x && !o.col && fresh === o.x.id && f.value.trim() && of(o.s).at(-1)?.id === o.x.id; done(true); // keep adding shots with Return
        if (more) add(byIdx(o.s.idx)); else (field(k) || find('[data-add="' + o.s?.idx + '"]'))?.focus({preventScroll:true});
      }
      else if (e.key === 'Escape'){ e.preventDefault(); done(false); (field(k) || find('[data-add="' + o.s?.idx + '"]'))?.focus({preventScroll:true}); }
      else if (e.key === 'Tab'){ e.preventDefault(); step(k, e.shiftKey); }
      return;
    }
    const r = e.target.closest?.('[data-shot]'); if (!r || !on()) return;
    if (e.altKey && (/^Arrow(Up|Down)$/.test(e.key) || (boards && /^Arrow(Left|Right)$/.test(e.key)))){
      e.preventDefault(); const id = r.dataset.shot, s = byIdx(r.dataset.of), L = of(s).map(x => x.id), i = L.indexOf(id), j = i + (/Up|Left/.test(e.key) ? -1 : 1); if (j < 0 || j >= L.length) return;
      L.splice(i, 1); L.splice(j, 0, id); order(s, L);
    }
    else if (e.key === 'ArrowDown' && F.get(e.target.dataset.f)?.menu){ e.preventDefault(); openPick(e.target); }
  });
  const on = () => K.side() === 'shots';
  const order = (s, ids) => put(s, L => [...L].sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)));
  function click(e){
    if (ate || e.target.tagName === 'INPUT') return; let b = e.target.closest('button'); if (!b) return void done(true);
    const q = where(b), r = b.closest('[data-shot]'), id = r?.dataset.shot, of1 = r?.dataset.of;
    if (edit && !done(true, b.dataset.f || (r ? 's.' + of1 + '.' + id + '.' : ''))) return;
    if (b.dataset.go !== undefined) return K.goDay(day); if (b.dataset.add !== undefined) return add(byIdx(b.dataset.add));
    if (b.dataset.view !== undefined){ if ((b.dataset.view === 'boards') === boards) return; boards = !boards; keep(VIEW, boards ? 'boards' : 'list'); shut(); K.render(); K.named(); return void find('[data-view="' + (boards ? 'boards' : 'list') + '"]')?.focus({preventScroll:true}); }
    if (b.dataset.pic !== undefined) return b.classList.contains('no') ? choose(b.dataset.pic) : openPic(field(b.dataset.pic));
    if (b.dataset.f !== undefined) return open(b.dataset.f);
    const s = byIdx(of1); if (!s) return;
    if (b.dataset.cut !== undefined) return put(s, L => L.filter(x => x.id !== id));
    if (b.dataset.tick !== undefined){ const x = of(s).find(x => x.id === id); if (x) set(s, id, 'n', x.n ? '' : x.no); find(q)?.focus({preventScroll:true}); }
  }

  /* ================= the list on the left ================= */
  const tabs = [...root.querySelectorAll('[data-shots]')];
  tabs.forEach((t, i) => {
    t.onclick = () => { done(true); if (tab === t.dataset.shots) return; if (t.dataset.shots === 'scenes' && theDay()?.scenes.length && !theDay().scenes.some(s => s.idx === scene)) scene = theDay().scenes[0].idx; tab = t.dataset.shots; rows.scrollTop = 0; K.render(); view.scrollTop = 0; rows.querySelector('.on')?.scrollIntoView({block:'nearest'}); };
    t.onkeydown = e => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; e.preventDefault(); const n = tabs[1 - i]; n.click(); n.focus(); };
  });
  function go(v){ const [k, id] = v.split('.'); if (k === 'days') day = +id; else scene = +id; K.render(); view.scrollTop = 0; const b = find('[data-pick="' + v + '"]'); b?.focus({preventScroll:true}); b?.scrollIntoView({block:'nearest'}); }
  function pick(e){ const b = e.target.closest('[data-pick]'); if (!b) return; const v = b.dataset.pick; done(true); go(v); }
  function rowKey(e){ const d = {ArrowDown:'nextElementSibling', ArrowUp:'previousElementSibling'}[e.key]; if (!d) return; e.preventDefault(); const n = rows.querySelector('.on')?.[d]; if (n) go(n.dataset.pick); }

  /* ================= the size, angle and move menus ================= */
  const box = document.createElement('div'); box.id = 'mk-pick'; box.hidden = true; box.setAttribute('role', 'menu'); document.body.append(box); let at = null;
  function shut(back){ if (box.hidden) return; box.hidden = true; const k = at; at = null; field(k)?.classList.remove('open'); if (back) field(k)?.focus({preventScroll:true}); }
  function openPick(b){
    const k = b.dataset.f, o = F.get(k); if (at === k) return shut(true); shut(); at = k; b.classList.add('open');
    const [, name, list] = COLS.find(c => c[0] === o.col), more = [...new Set(all(D.scenes).map(x => str(x[o.col])).filter(v => v && !list.includes(v)))]; // what was typed before is offered again
    box.setAttribute('aria-label', name); box.innerHTML = [...list, ...more].map(v => '<button type="button" role="menuitemradio" aria-checked="' + (v === o.v) + '" data-v="' + esc(v) + '">' + esc(v) + '</button>').join('') + '<button type="button" role="menuitem" data-own>Type your own…</button>' + (o.v ? '<button type="button" role="menuitem" data-v="">Clear</button>' : '');
    show(b);
  }
  function openPic(b){
    const k = b.dataset.pic; if (at === k) return shut(true); shut(); at = k; b.classList.add('open'); const [, i, id] = k.split('.'), x = of(byIdx(i)).find(x => x.id === id), p = picOf(x);
    box.setAttribute('aria-label', 'Picture'); box.innerHTML = '<button type="button" role="menuitem" data-do="new">Change picture</button>' + (x.f || Math.abs(p.w / p.h / shape() - 1) > .03 ? '<button type="button" role="menuitem" data-do="fit">' + (x.f ? 'Fill the frame' : 'Show whole picture') + '</button>' : '') + '<button type="button" role="menuitem" data-do="cut">Remove picture</button>';
    show(b);
  }
  function show(b){
    box.hidden = false; const r = b.getBoundingClientRect(), h = box.offsetHeight; box.style.left = Math.min(r.left - 10, innerWidth - box.offsetWidth - 10) + 'px';
    box.style.top = Math.max(10, r.bottom + 8 + h <= innerHeight - 10 ? r.bottom + 8 : r.top - 8 - h >= 10 ? r.top - 8 - h : innerHeight - h - 10) + 'px';
    (box.querySelector('[aria-checked=true]') || box.firstChild).focus({preventScroll:true});
  }
  box.onclick = e => { const b = e.target.closest('button'), k = at; if (!b) return; shut(); if (b.dataset.do) return picDo(b.dataset.do, k); const f = field(k); if (b.dataset.own !== undefined) return type(f); const o = F.get(k); if (o && b.dataset.v !== o.v){ o.set(b.dataset.v); MW.scheduleSave(); } field(k)?.focus({preventScroll:true}); };
  function picDo(what, k){
    const [, i, id] = k.split('.'), s = byIdx(i), x = s && of(s).find(x => x.id === id); if (!x) return; if (what === 'new') return choose(k);
    if (what === 'fit') set(s, id, 'f', x.f ? '' : 1); else put(s, L => L.map(x => { if (x.id !== id) return x; const {p, f, ...y} = x; return y; }));
    field(k)?.focus({preventScroll:true});
  }
  box.onkeydown = e => {
    const L = [...box.children], i = L.indexOf(document.activeElement);
    if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); shut(true); }
    else if (e.key === 'Tab'){ e.preventDefault(); const k = at; if (k.startsWith('p.')) return shut(true); shut(); step(k, e.shiftKey); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){ e.preventDefault(); L[(i + (e.key === 'ArrowDown' ? 1 : -1) + L.length) % L.length].focus(); }
    else if (/^[a-z]$/i.test(e.key) && !e.metaKey && !e.ctrlKey){ const n = [...L.slice(i + 1), ...L.slice(0, i + 1)].find(b => b.textContent[0].toLowerCase() === e.key.toLowerCase()); if (n){ e.preventDefault(); n.focus(); } }
  };
  document.addEventListener('pointerdown', e => { if (!box.hidden && !e.composedPath().includes(box) && (d => d?.f ?? d?.pic)(e.target.closest?.('[data-f],[data-pic]')?.dataset) !== at) shut(); });
  addEventListener('resize', () => shut()); view.addEventListener('scroll', () => shut(), {passive:true});

  /* ================= dragging a shot up or down its scene ================= */
  let press = null;
  sheet.addEventListener('pointerdown', e => { if (!on() || e.button || edit) return; const r = e.target.closest('[data-shot]'); if (r && !e.target.closest('[data-tick],[data-cut]')) press = {r, y:e.clientY, x:e.clientX}; });
  addEventListener('pointermove', e => {
    if (!press) return; if (!drag){ if (Math.hypot(e.clientY - press.y, e.clientX - press.x) < 6) return; if (!press.r.isConnected){ press = null; return; } shut(); drag = press; drag.home = [...press.r.parentElement.children]; drag.r.classList.add('lift'); document.body.classList.add('mk-dragging'); getSelection()?.removeAllRanges(); }
    e.preventDefault(); const v = view.getBoundingClientRect(); if (e.clientY < v.top + 40) view.scrollTop -= 12; else if (e.clientY > v.bottom - 40) view.scrollTop += 12;
    const L = [...drag.r.parentElement.children].filter(x => x !== drag.r), n = L.find(x => { const q = x.getBoundingClientRect(); return boards ? e.clientY < q.top || (e.clientY < q.bottom && e.clientX < q.left + q.width / 2) : e.clientY < q.top + q.height / 2; }); if (drag.r.nextElementSibling !== (n || null)) drag.r.parentElement.insertBefore(drag.r, n || null);
  });
  function drop(keep){
    press = null; if (!drag) return; const {r, home} = drag; drag = null; r.classList.remove('lift'); document.body.classList.remove('mk-dragging'); ate = true; setTimeout(() => { ate = false; });
    const now = [...(r.parentElement?.children || [])], s = byIdx(r.dataset.of); if (keep && s && now.some((x, i) => x !== home[i])) order(s, now.map(x => x.dataset.shot)); else K.render();
  }
  addEventListener('pointerup', () => drop(true)); addEventListener('pointercancel', () => drop(false)); addEventListener('blur', () => drop(false));
  addEventListener('keydown', e => { if (drag && e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); drop(false); } }, true);

  /* ================= for the PDF ================= */
  // everything, or what is on screen: the scenes, their shots and the columns that show
  function print(d, b, every, as = boards){
    settle(d, b); const by = every ? D.scenes.filter(s => of(s).length) : tab === 'days' ? theDay()?.scenes || [] : [theScene()].filter(Boolean), L = all(by), on1 = !every && (tab === 'days' ? theDay() : null);
    return {boards:as, shape:+shape(), pics:!as && thumbs && all(D.scenes).some(picOf), title:(as ? 'Storyboard' : 'Shot List') + (every ? '' : ', ' + name()), facts:[...(on1?.date ? [['', K.say(on1.date)]] : []), ...facts(L).filter(f => f[1] !== 'done').map(([a, w]) => [String(a), w])], scenes:by.map(s => ({s, line:told(s, 'line'), shots:of(s).map(x => ({...x, pic:picOf(x), time:x.t > 0 ? hm(x.t) : ''}))})), cols:cols().map(([k, n]) => [k, n]), total:L.length};
  }
  const name = () => tab === 'days' ? dayName(theDay()) : 'Scene ' + (theScene()?.label ?? '');
  // the same list for a link (maker-links.js), without the pictures
  function data(d, b, every){
    const p = print(d, b, every, false), day = !every && tab === 'days' ? theDay() : null, keys = p.cols.map(c => c[0]).filter(k => k !== 't');
    return {id:every ? 'all' : day ? 'd' + day.id : 's' + theScene()?.label, name:every ? '' : name(), date:day?.date || '',
      groups:p.scenes.map(({s, line, shots}) => [s.label, s.ie, s.home.name, line, shots.map(x => [x.id.slice(0, 4), x.no, str(x.d), [...keys.map(k => str(x[k])), ...(p.cols.some(c => c[0] === 't') ? [x.time] : [])].filter(Boolean).join(', '), x.n ? 1 : 0])])};
  }
  return {
    data, boards:() => boards, render, click, pick, rowKey, done, print, name, shut, tab:() => tab, typing:() => !!edit || !!drag,
    reset(){ edit = null; drag = press = null; tab = day = scene = fresh = null; last = ''; goes = null; shut(); tidy(); }, forget(){ last = ''; shut(); drop(false); },
    sections:() => '<b>Show in the list</b><div><button type="button" data-sec="p" aria-pressed="' + thumbs + '">Picture</button>' + COLS.map(([k, n]) => '<button type="button" data-sec="' + k + '" aria-pressed="' + shown.includes(k) + '">' + n + '</button>').join('') + '</div><b>Frame shape</b><div>' + SHAPES.map(([v, n]) => '<button type="button" data-sec="' + v + '" aria-pressed="' + (v === shape()) + '">' + n + '</button>').join('') + '</div>',
    toggle(k){
      done(true); if (k === 'p'){ thumbs = !thumbs; keep(PICS, thumbs ? '1' : '0'); K.render(); return thumbs; }
      if (SHAPES.some(s => s[0] === k)){ extra().makerFrame = k; MW.scheduleSave(); SHAPES.forEach(([v]) => document.querySelector('#mk-panel [data-sec="' + v + '"]')?.setAttribute('aria-pressed', String(v === k))); K.render(); return true; }
      shown = COLS.map(c => c[0]).filter(c => c === k ? !shown.includes(c) : shown.includes(c)); try { localStorage.setItem(KEY, JSON.stringify(shown)); } catch {} K.render(); return shown.includes(k); }
  };
});
