/* Movie Maker — the production side of the same script.
   The logo switches sides. Breakdown lists every set, scene, prop and cast member from the
   script's headings, cues and ⌥T tags. Items added here with + and the check marks are kept
   on the scene heading itself, so they follow a renamed set, undo, and save with the script.
   Schedule is the stripboard: each heading carries shoot {d: day, o: order, date}, date on a
   day's first strip only, so strips travel with their scenes, undo and Write Together. */
(() => {
  const MW = window.MW;
  if (!MW || MW.NATIVE || !MW.production) return;
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const small = matchMedia('(max-width:900px)');
  const main = $('#main');
  const by = (a, b) => String(a).localeCompare(String(b), undefined, {numeric:true, sensitivity:'base'});
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const curly = s => s.replace(/(\w)'/g, '$1’');
  const title = s => curly(String(s).toLowerCase().replace(/(^|[^a-z0-9'’])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/(\d)([a-z])\b/g, (m, d, c) => d + c.toUpperCase()).replace(/\b(pov|tv|fbi|cia|nyc|usa)\b/gi, m => m.toUpperCase()).replace(/\b([OD]['’])([a-z])/g, (m, a, b) => a + b.toUpperCase()));
  const itemName = s => { const t = String(s).trim(); return curly((t === t.toUpperCase() ? t.toLowerCase() : t).replace(/^[a-z]/, c => c.toUpperCase())); };
  const f8 = n => { const p = Math.floor(n / 8), r = n % 8; return ((p || '') + (p && r ? ' ' : '') + (r ? r + '/8' : '')) || '0'; };
  const sum = L => L.reduce((n, s) => n + s.e8, 0);
  const CAT = Object.fromEntries(MW.production.CATS.map(c => [c.id, c]));
  const LEFT = ['setdressing', 'vehicles', 'animals', 'sfx', 'vfx', 'sound', 'music'], RIGHT = ['props', 'wardrobe', 'makeup', 'extras', 'stunts'];
  const ALWAYS = new Set(['setdressing', 'props', 'sfx', 'wardrobe']);

  const WHEN = /^((late|early|next|same|that|the|following|moments|a few|minutes|hours|days)\s+)*(day|night|dawn|dusk|morning|evening|afternoon|noon|midnight|sunset|sunrise|later|continuous|same)$/i;

  /* ================= data ================= */
  function read(){
    MW.refreshIfPending();
    const A = MW.production.analyze();
    const scenes = A.scenes.filter(s => !s.omit), sets = new Map();
    scenes.forEach(s => {
      // "WAREHOUSE - DAY - LATER" is the Warehouse; the extra time words belong with the time
      const parts = (s.set || '').replace(/\s+/g, ' ').split(/\s[-–—]\s/), when = parts.slice(1).filter(p => WHEN.test(p));
      const place = parts.filter((p, i) => !i || !WHEN.test(p)).join(' - ');
      if (when.length) s.time = [...when, s.time].filter(Boolean).join(', ');
      const name = title((place || 'No location').replace(/ - /g, ', ')), key = s.ie + '|' + place;
      s.home = sets.get(key) || sets.set(key, {key, name, ie:s.ie, scenes:[]}).get(key);
      s.home.scenes.push(s);
      s.people = [...s.cast.keys()].sort((a, b) => A.castId.get(a) - A.castId.get(b));
    });
    const list = [...sets.values()].sort((a, b) => by(a.name, b.name) || by(a.ie, b.ie));
    const props = new Map();
    list.forEach(set => items(set, set.scenes, 'props').forEach(i => {
      const p = props.get(i.key) || props.set(i.key, {key:i.key, name:i.name, scenes:[], where:[], done:true}).get(i.key);
      p.scenes.push(...(i.all ? set.scenes : i.scenes)); p.where.push(set); p.done = p.done && i.done;
    }));
    props.forEach(p => p.scenes.sort((a, b) => a.idx - b.idx));
    const cast = [...A.castId].map(([name, id]) => ({key:name, id, name:title(name), scenes:scenes.filter(s => s.cast.has(name))})).filter(c => c.scenes.length);
    return {scenes, sets:list, props:[...props.values()].sort((a, b) => by(a.name, b.name)), cast};
  }
  const own = s => { const a = MW.getMeta(s.b).items; return Array.isArray(a) ? a.filter(i => i && i.text && CAT[i.cat]) : []; };
  const got = s => { const a = MW.getMeta(s.b).got; return Array.isArray(a) ? a : []; };
  function items(set, scenes, cat){
    const out = new Map();
    const at = (text) => { const key = String(text).trim().toUpperCase(); return out.get(key) || out.set(key, {key, cat, name:itemName(text), scenes:[], all:false}).get(key); };
    scenes.forEach(s => (s.tags[cat] || new Map()).forEach(label => { at(label).scenes.push(s); }));
    set.scenes.forEach(s => own(s).forEach(i => {
      if (i.cat !== cat || (!i.all && !scenes.includes(s))) return;
      const e = at(i.text);
      if (i.all) e.all = true; else if (!e.scenes.includes(s)) e.scenes.push(s);
    }));
    out.forEach(e => {
      e.scenes.sort((a, b) => a.idx - b.idx);
      e.done = set.scenes.some(s => got(s).includes(cat + '|' + e.key));
      if (e.all && set.scenes.length === 1) e.scenes = [...set.scenes];
      e.where = e.all && set.scenes.length > 1 ? '' : e.scenes.map(s => s.label).join(', ');
    });
    return [...out.values()].sort((a, b) => by(a.name, b.name));
  }
  let busy = false; // one redraw per change
  function change(fn){ busy = true; try { MW.commit(); fn(); MW.commit(); MW.refreshNow(); } finally { busy = false; } render(); }
  const setList = (b, key, list) => MW.setMeta(b, {[key]: list.length ? list : null});
  function addItem(ctx, cat, text){
    text = text.replace(/\s+/g, ' ').trim().slice(0, 80); if (!text) return;
    if (items(ctx.set, ctx.scenes, cat).some(i => i.key === text.toUpperCase())) return;
    const s = ctx.scenes[0];
    change(() => setList(s.b, 'items', [...own(s), ctx.one ? {cat, text} : {cat, text, all:true}]));
  }
  function removeItem(ctx, cat, key){
    const same = i => i.cat === cat && String(i.text).trim().toUpperCase() === key;
    change(() => {
      ctx.set.scenes.forEach(s => {
        const a = own(s), b = a.filter(i => !(same(i) && (i.all || ctx.scenes.includes(s))));
        if (b.length !== a.length) setList(s.b, 'items', b);
        const g = got(s), h = g.filter(x => x !== cat + '|' + key); if (h.length !== g.length) setList(s.b, 'got', h);
      });
      ctx.scenes.forEach(s => s.blocks.forEach(b => {
        const a = MW.getMeta(b).tags; if (!Array.isArray(a)) return;
        const t = a.filter(i => !same(i)); if (t.length !== a.length) setList(b, 'tags', t);
      }));
    });
  }
  function tick(set, cat, key){
    const id = cat + '|' + key, on = set.scenes.some(s => got(s).includes(id));
    change(() => {
      if (on) set.scenes.forEach(s => { const g = got(s); if (g.includes(id)) setList(s.b, 'got', g.filter(x => x !== id)); });
      else setList(set.scenes[0].b, 'got', [...got(set.scenes[0]), id]);
    });
  }

  /* ================= the logo switch ================= */
  const word = $('.brand .toolbar-wordmark');
  const logo = document.createElement('button');
  logo.type = 'button'; logo.id = 'side-switch'; logo.setAttribute('aria-haspopup', 'menu'); logo.setAttribute('aria-expanded', 'false');
  logo.title = 'Switch between Movie Writer and Movie Maker'; logo.setAttribute('aria-label', 'Movie Writer, switch side');
  word.before(logo); logo.append(word);
  const pick = document.createElement('div');
  pick.id = 'side-menu'; pick.hidden = true; pick.setAttribute('role', 'menu'); pick.setAttribute('aria-label', 'Switch side');
  pick.innerHTML = '<button type="button" role="menuitemradio" data-side="writer" aria-label="Movie Writer"><i class="mk-writer"></i></button><button type="button" role="menuitemradio" data-side="maker" aria-label="Movie Maker"><i class="mk-maker"></i></button>';
  document.body.append(pick);
  const sides = [...pick.children];
  function openPick(){
    sides.forEach(b => b.setAttribute('aria-checked', String((b.dataset.side === 'maker') === on)));
    pick.hidden = false; logo.setAttribute('aria-expanded', 'true');
    const r = logo.getBoundingClientRect(), bar = $('.hud.top').getBoundingClientRect();
    pick.style.left = Math.max(8, r.left - 24) + 'px'; pick.style.top = bar.bottom - 4 + 'px';
    sides[on ? 1 : 0].focus({preventScroll:true});
  }
  function closePick(back){ if (pick.hidden) return; pick.hidden = true; logo.setAttribute('aria-expanded', 'false'); if (back) logo.focus({preventScroll:true}); }
  logo.onclick = () => pick.hidden ? openPick() : closePick(true);
  logo.onkeydown = e => { if (e.key === 'ArrowDown'){ e.preventDefault(); openPick(); } };
  pick.onclick = e => { const b = e.target.closest('button'); if (!b) return; closePick(); b.dataset.side === 'maker' ? enter() : leave(); };
  pick.onkeydown = e => {
    if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); closePick(true); }
    else if (e.key === 'Tab') closePick(true);
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){ e.preventDefault(); sides[document.activeElement === sides[0] ? 1 : 0].focus(); }
  };
  document.addEventListener('pointerdown', e => { if (!pick.contains(e.target) && !logo.contains(e.target)) closePick(); });
  addEventListener('resize', () => closePick());

  /* ================= the Movie Maker screen ================= */
  const tabs = document.createElement('div');
  tabs.className = 'document-tabs mk-tabs'; tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Movie Maker'); tabs.hidden = true;
  tabs.innerHTML = '<button type="button" role="tab" data-side="breakdown" aria-selected="true" aria-controls="movie-maker">Breakdown</button><button type="button" role="tab" data-side="schedule" aria-selected="false" aria-controls="movie-maker" tabindex="-1">Schedule</button>';
  $('.document-tabs').after(tabs);
  const pdf = document.createElement('button');
  pdf.type = 'button'; pdf.id = 'mk-pdf'; pdf.textContent = 'PDF'; pdf.title = 'Breakdown PDF  ⌘P'; pdf.hidden = true;
  /* Display: how Movie Maker looks for this person, on this computer */
  const disp = document.createElement('button'), panel = document.createElement('div');
  disp.type = 'button'; disp.id = 'mk-display'; disp.textContent = 'Display'; disp.hidden = true; disp.setAttribute('aria-expanded', 'false'); disp.setAttribute('aria-controls', 'mk-panel');
  panel.id = 'mk-panel'; panel.hidden = true; panel.setAttribute('role', 'group'); panel.setAttribute('aria-label', 'Display');
  const radios = (key, label, list) => '<div class="mk-opt" data-key="' + key + '"><b id="mk-o-' + key + '">' + label + '</b><div role="group" aria-labelledby="mk-o-' + key + '">' + list.map(([v, t]) => '<button type="button" data-v="' + v + '">' + t + '</button>').join('') + '</div></div>';
  panel.innerHTML = radios('size', 'Text size', [['1', 'Standard'], ['2', 'Large'], ['3', 'Largest']]) + radios('lines', 'Grid lines', [['', 'Off'], ['1', 'On']]);
  $('.hud.top .tools').before(disp, pdf); document.body.append(panel);
  let look = {size:'1', lines:''};
  try { const v = JSON.parse(localStorage.getItem('mw.maker.display')); if (v && typeof v === 'object') look = {size:['1', '2', '3'].includes(v.size) ? v.size : '1', lines:v.lines ? '1' : ''}; } catch {}
  function applyLook(){
    document.body.classList.toggle('mk-t2', look.size === '2'); document.body.classList.toggle('mk-t3', look.size === '3'); document.body.classList.toggle('mk-lines', !!look.lines);
    panel.querySelectorAll('.mk-opt').forEach(o => o.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === look[o.dataset.key]))));
  }
  applyLook();
  function closePanel(back){ if (panel.hidden) return; panel.hidden = true; disp.setAttribute('aria-expanded', 'false'); if (back) disp.focus({preventScroll:true}); }
  disp.onclick = () => {
    if (!panel.hidden) return closePanel(true);
    panel.querySelector('[data-key=lines]').hidden = !(side === 'schedule' && sched === 'cast');
    panel.hidden = false; disp.setAttribute('aria-expanded', 'true');
    const r = disp.getBoundingClientRect(), bar = $('.hud.top').getBoundingClientRect();
    panel.style.right = Math.max(12, innerWidth - r.right) + 'px'; panel.style.top = bar.bottom + 6 + 'px';
  };
  panel.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; look[b.closest('.mk-opt').dataset.key] = b.dataset.v; applyLook();
    try { localStorage.setItem('mw.maker.display', JSON.stringify(look)); } catch {}
  };
  addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden){ e.preventDefault(); e.stopPropagation(); closePanel(true); } }, true);
  document.addEventListener('pointerdown', e => { if (!panel.contains(e.target) && !disp.contains(e.target)) closePanel(); });
  addEventListener('resize', () => closePanel());
  const root = document.createElement('section');
  root.id = 'movie-maker'; root.hidden = true; root.setAttribute('aria-label', 'Breakdown');
  root.innerHTML = '<div class="mk-side"><div class="mk-lists" role="tablist" aria-label="Breakdown lists">' +
    [['sets','Sets'],['scenes','Scenes'],['props','Props'],['cast','Cast']].map(([k, n]) => '<button type="button" role="tab" data-list="' + k + '">' + n + '</button>').join('') +
    '</div><div class="mk-lists mk-sched" role="tablist" aria-label="Schedule lists" hidden><button type="button" role="tab" data-sched="days">Days</button><button type="button" role="tab" data-sched="bone">Boneyard</button><button type="button" role="tab" data-sched="cast">Cast</button></div><div class="mk-rows"></div><div class="mk-count"></div></div><div class="mk-view"><article class="mk-sheet"></article></div>';
  document.body.append(root);
  const rows = root.querySelector('.mk-rows'), view = root.querySelector('.mk-view'), sheet = root.querySelector('.mk-sheet'), count = root.querySelector('.mk-count');
  const listTabs = [...root.querySelectorAll('[data-list]')];
  let on = false, side = 'breakdown', list = 'sets', chosen = {}, D = null, ctx = null, adding = null, late = false;

  const row = (key, n, name, sub, len) => '<button type="button" class="mk-row" data-key="' + esc(key) + '"><u>' + esc(n) + '</u><b title="' + esc(name) + '">' + esc(name) + '</b><i>' + esc(sub) + '</i><em>' + esc(len) + '</em></button>';
  const two = n => /^\d$/.test(n) ? '0' + n : String(n);
  const LISTS = {
    sets: () => D.sets.map((s, i) => [s.key, two(i + 1), s.name, [s.ie, plural(s.scenes.length, 'scene')].filter(Boolean).join('  ·  '), f8(sum(s.scenes))]),
    scenes: () => D.scenes.map(s => [String(s.idx), two(s.label), s.home.name, [s.ie, title(s.time)].filter(Boolean).join('  ·  '), f8(s.e8)]),
    props: () => D.props.map((p, i) => [p.key, two(i + 1), p.name, p.where.length === 1 ? p.where[0].name : plural(p.where.length, 'set'), '']),
    cast: () => D.cast.map(c => [c.key, two(c.id), c.name, plural(c.scenes.length, 'scene'), f8(sum(c.scenes))])
  };
  const table = (scenes, withSet) => '<table' + (withSet ? ' class="wide"' : '') + '><thead><tr><th>Scene</th>' + (withSet ? '<th>Set</th><th></th>' : '') + '<th>Time</th>' + (withSet ? '' : '<th>Cast</th>') + '<th class="r">Page</th><th class="r">Length</th></tr></thead><tbody>' +
    scenes.map(s => '<tr data-scene="' + s.idx + '" title="Open scene ' + esc(s.label) + ' in the script"><td><button type="button">' + esc(s.label) + '</button></td>' + (withSet ? '<td>' + esc(s.home.name) + '</td><td>' + s.ie + '</td>' : '') + '<td>' + esc(title(s.time)) + '</td>' +
      (withSet ? '' : '<td>' + esc(s.people.map(title).join(', ')) + '</td>') + '<td class="r">' + s.page + '</td><td class="r">' + f8(s.e8) + '</td></tr>').join('') + '</tbody></table>';
  const facts = L => '<p class="mk-sum">' + L.filter(Boolean).map(([b, t]) => '<span><b>' + esc(b) + '</b>' + (t ? ' ' + t : '') + '</span>').join('') + '</p>';
  const word1 = (n, w) => [n, w + (n === 1 ? '' : 's')];
  function groups(){
    const full = c => items(ctx.set, ctx.scenes, c), spare = [];
    const col = L => L.map(c => {
      const l = full(c); if (!l.length && !ALWAYS.has(c) && adding !== c){ spare.push(c); return ''; }
      return '<section class="mk-group" data-cat="' + c + '"><h2>' + CAT[c].label + '<button type="button" data-add aria-label="Add to ' + CAT[c].label + '">+</button></h2>' +
        l.map(i => '<div class="mk-item' + (i.done ? ' done' : '') + '" data-key="' + esc(i.key) + '"><button type="button" class="mk-tick" role="checkbox" aria-checked="' + i.done + '" aria-label="' + esc(i.name) + '"></button><span>' + esc(i.name) + '</span><em>' + esc(i.where) + '</em><button type="button" class="mk-x" aria-label="Remove ' + esc(i.name) + '" title="Remove">×</button></div>').join('') +
        (adding === c ? '<div class="mk-item"><i class="mk-tick"></i><input maxlength="80" spellcheck="true" aria-label="New ' + CAT[c].label + ' item"></div>' : '') + '</section>';
    }).join('');
    const l = col(LEFT), r = col(RIGHT);
    return '<div class="mk-two"><div>' + l + '</div><div>' + r + '</div></div>' + (spare.length ? '<div class="mk-more">' + spare.map(c => '<button type="button" data-more="' + c + '">+ ' + CAT[c].label + '</button>').join('') + '</div>' : '');
  }
  const SHEETS = {
    sets(k){ const s = D.sets.find(x => x.key === k); ctx = {set:s, scenes:s.scenes, one:false};
      return '<h1>' + esc(s.name) + '</h1>' + facts([s.ie && [s.ie], word1(s.scenes.length, 'scene'), [f8(sum(s.scenes)), 'pages']]) + table(s.scenes) + groups(); },
    scenes(k){ const s = D.scenes.find(x => String(x.idx) === k); ctx = {set:s.home, scenes:[s], one:true};
      return '<h1>' + esc(s.home.name) + '</h1>' + facts([['Scene ' + s.label], s.ie && [s.ie], s.time && [title(s.time)], [f8(s.e8), 'pages']]) + table([s]) + groups(); },
    props(k){ const p = D.props.find(x => x.key === k);
      return '<h1>' + esc(p.name) + '</h1>' + facts([word1(p.scenes.length, 'scene'), word1(p.where.length, 'set')]) + table(p.scenes, true); },
    cast(k){ const c = D.cast.find(x => x.key === k);
      return '<h1>' + esc(c.name) + '</h1>' + facts([word1(c.scenes.length, 'scene'), [f8(sum(c.scenes)), 'pages'], word1(new Set(c.scenes.map(s => s.home)).size, 'set')]) + table(c.scenes, true); }
  };
  const EMPTY = {sets:'No sets yet', scenes:'No scenes yet', props:'No props yet', cast:'No cast yet'};
  function render(){
    if (!on) return;
    if (side === 'schedule') return renderBoard();
    const field = sheet.querySelector('input');
    if (field && adding && document.activeElement === field && field.value){ late = true; return; } // finish typing first
    late = false; D = read(); ctx = null;
    const L = LISTS[list](), hadRow = rows.contains(document.activeElement), top = rows.scrollTop;
    if (!L.some(r => r[0] === chosen[list])) chosen[list] = L.length ? L[0][0] : null;
    listTabs.forEach(b => { const s = b.dataset.list === list; b.setAttribute('aria-selected', String(s)); b.tabIndex = s ? 0 : -1; });
    rows.innerHTML = L.map(r => row(...r)).join(''); rows.scrollTop = top;
    [...rows.children].forEach(b => { const s = b.dataset.key === chosen[list]; b.classList.toggle('on', s); b.tabIndex = s ? 0 : -1; if (s) b.setAttribute('aria-current', 'true'); });
    if (hadRow) rows.querySelector('.on')?.focus({preventScroll:true});
    const e8 = sum(D.scenes);
    count.textContent = plural(D.sets.length, 'set') + '   ·   ' + D.scenes.length + ' sc   ·   ' + (MW.pages || Math.max(1, Math.round(e8 / 8))) + ' pp';
    sheet.innerHTML = chosen[list] === null ? '<h1>' + EMPTY[list] + '</h1>' : SHEETS[list](chosen[list]);
    const input = sheet.querySelector('input'); if (input) input.focus({preventScroll:true});
    pdf.disabled = !D.sets.length;
  }
  function choose(key){ if (side === 'schedule') return; chosen[list] = key; adding = null; render(); view.scrollTop = 0; rows.querySelector('.on')?.scrollIntoView({block:'nearest'}); }
  function toScript(idx){ const s = D.scenes.find(x => x.idx === idx); if (!s) return; leave(); MW.jumpTo(s.b); }
  listTabs.forEach((b, i) => {
    b.onclick = () => { list = b.dataset.list; adding = null; rows.scrollTop = 0; render(); view.scrollTop = 0; rows.querySelector('.on')?.scrollIntoView({block:'nearest'}); };
    b.onkeydown = e => { const d = {ArrowRight:1, ArrowLeft:-1}[e.key]; if (!d) return; e.preventDefault(); const n = listTabs[(i + d + listTabs.length) % listTabs.length]; n.click(); n.focus(); };
  });
  rows.onclick = e => { if (side === 'schedule') return pickRow(e); const b = e.target.closest('.mk-row'); if (b){ choose(b.dataset.key); rows.querySelector('.on')?.focus({preventScroll:true}); } };
  rows.onkeydown = e => {
    if (side === 'schedule') return;
    const d = {ArrowDown:1, ArrowUp:-1}[e.key]; if (!d) return; e.preventDefault();
    const cur = rows.querySelector('.on'), n = cur && (d > 0 ? cur.nextElementSibling : cur.previousElementSibling); if (!n) return;
    choose(n.dataset.key); rows.querySelector('.on').focus({preventScroll:true});
  };
  sheet.addEventListener('mousedown', e => { if (sheet.querySelector('input') && e.target.closest('button')) e.preventDefault(); });
  sheet.onclick = e => {
    if (side === 'schedule') return clickBoard(e);
    const t = e.target, cat = t.closest('[data-cat]')?.dataset.cat, key = t.closest('[data-key]')?.dataset.key;
    const tr = t.closest('tr[data-scene]'); if (tr) return toScript(+tr.dataset.scene);
    if (t.closest('[data-add],[data-more]')){ keep(); adding = t.dataset.more || cat; render(); return; }
    if (!key) return;
    keep();
    if (t.closest('.mk-x')) removeItem(ctx, cat, key);
    else { tick(ctx.set, cat, key); if (t.closest('.mk-tick')) [...sheet.querySelectorAll('[data-cat="' + cat + '"] [data-key]')].find(x => x.dataset.key === key)?.querySelector('.mk-tick').focus({preventScroll:true}); }
  };
  // save what is in the open + row
  function keep(){ const f = sheet.querySelector('input'), c = adding; if (!f || !c) return; const v = f.value; f.value = ''; adding = null; if (v.trim()) addItem(ctx, c, v); }
  sheet.addEventListener('keydown', e => {
    if (e.target.tagName !== 'INPUT') return;
    if (e.key === 'Enter' && !e.isComposing){ e.preventDefault(); const c = adding, had = e.target.value.trim(); keep(); if (had) adding = c; render(); }
    else if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); e.target.value = ''; adding = null; render(); }
  });
  sheet.addEventListener('focusout', e => { if (e.target.tagName === 'INPUT' && adding) setTimeout(() => { const f = sheet.querySelector('input'); if (!f || !adding || document.activeElement === f || !document.hasFocus()) return; keep(); render(); }); });

  /* ================= schedule: the stripboard ================= */
  const schedTabs = [...root.querySelectorAll('[data-sched]')], sideTabs = [...tabs.children];
  const picked = new Set(); // scene numbers (idx) selected on the board
  let who = null; // the cast member picked in the left list
  let sched = null, anchor = null, drag = null, B = null;
  const TIME = {D:'Day', N:'Night', DAWN:'Dawn', DUSK:'Dusk'};
  const tone = s => s.dn === 'DAWN' || s.dn === 'DUSK' ? 'dusk' : s.dn === 'N' ? (s.ie === 'INT' ? 'intn' : 'extn') : s.ie === 'INT' || !s.ie ? 'intd' : 'extd';
  const local = () => { const ex = MW.state.extra || (MW.state.extra = {}), p = ex.production || (ex.production = {}); return p.shootDays && typeof p.shootDays === 'object' ? p.shootDays : (p.shootDays = {}); };
  const spot = s => { const v = MW.getMeta(s.b).shoot; return v && Number.isFinite(v.d) ? v : null; };
  const isDate = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(new Date(v + 'T12:00'));
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const nextWorkday = v => { const d = new Date(v + 'T12:00'); do d.setDate(d.getDate() + 1); while (d.getDay() % 6 === 0); return iso(d); };
  const say = v => new Date(v + 'T12:00').toLocaleDateString('en-US', {weekday:'short', month:'short', day:'numeric'}) + (Math.abs(new Date(v + 'T12:00') - Date.now()) < 300 * 864e5 ? '' : ', ' + v.slice(0, 4));
  function plan(D){
    const days = new Map(), bone = [];
    Object.keys(local()).forEach(k => { const id = +k; if (Number.isFinite(id)) days.set(id, {id, scenes:[], own:''}); });
    D.scenes.forEach(s => { const v = spot(s); if (!v){ bone.push(s); return; } (days.get(v.d) || days.set(v.d, {id:v.d, scenes:[], own:''}).get(v.d)).scenes.push(s); });
    const list = [...days.values()].sort((a, b) => a.id - b.id); if (!list.length) list.push({id:1, scenes:[], own:''});
    let prev = '';
    list.forEach(d => {
      d.scenes.sort((a, b) => (spot(a).o || 0) - (spot(b).o || 0) || a.idx - b.idx);
      const own = d.scenes.length ? d.scenes.map(s => spot(s).date).find(isDate) : local()[d.id];
      d.own = isDate(own) ? own : ''; d.date = d.own || (prev ? nextWorkday(prev) : ''); prev = d.date;
    });
    return {days:list, bone};
  }
  // write a day's order (and its own date, on the first strip) back to the headings
  function store(day){
    if (day.scenes.length) delete local()[day.id]; else local()[day.id] = day.own || ''; // only empty days need remembering
    day.scenes.forEach((s, i) => {
      const v = {d:day.id, o:i}; if (!i && day.own) v.date = day.own;
      if (JSON.stringify(MW.getMeta(s.b).shoot) !== JSON.stringify(v)) MW.setMeta(s.b, {shoot:v});
    });
  }
  const fresh = days => Math.floor(Math.max(0, ...days.map(d => d.id))) + 1;
  // to: {day:id | 'new' | 'bone', at: place among that day's other strips}
  function moveStrips(moving, to){
    const set = new Set(moving), P = plan(D);
    if (to.day === 'bone' && moving.every(s => !spot(s))) return;
    change(() => {
      P.days.forEach(d => { d.scenes = d.scenes.filter(s => !set.has(s)); });
      let target = null;
      if (to.day === 'bone') moving.forEach(s => MW.setMeta(s.b, {shoot:null}));
      else {
        target = to.day === 'new' ? {id:fresh(P.days), scenes:[], own:''} : P.days.find(d => d.id === to.day);
        if (to.day === 'new') P.days.push(target);
        target.scenes.splice(Math.min(to.at ?? 1e9, target.scenes.length), 0, ...moving);
      }
      P.days.forEach(store);
    });
  }
  function dropDay(id){
    const d = B.days.find(x => x.id === id); if (!d) return;
    change(() => { delete local()[id]; d.scenes.forEach(s => MW.setMeta(s.b, {shoot:null})); B.days.filter(x => x !== d).forEach(store); });
    MW.scheduleSave();
  }
  function setDate(id, v){ const d = B.days.find(x => x.id === id); if (!d) return; change(() => { d.own = isDate(v) ? v : ''; B.days.forEach(store); }); MW.scheduleSave(); }
  // day out of days: who works which shooting days, read straight off the board
  function dood(D, P){
    const days = P.days.map((d, i) => ({...d, n:i + 1})).filter(d => d.scenes.length);
    const rows = D.cast.map(c => {
      const on = days.map(d => d.scenes.filter(s => s.people.includes(c.key))), a = on.findIndex(L => L.length), z = on.findLastIndex(L => L.length);
      const cells = on.map((L, i) => L.length ? {t:(i === a ? 'S' : '') + 'W' + (i === z ? 'F' : ''), scenes:L} : i > a && i < z && a >= 0 ? {t:'H'} : null);
      const work = on.filter(L => L.length).length, hold = cells.filter(x => x?.t === 'H').length;
      return {...c, cells, work, hold, total:work + hold};
    });
    const add = k => rows.reduce((n, r) => n + r[k], 0);
    return {days, rows, facts:[[rows.length, 'cast'], word1(days.length, 'day'), word1(add('work'), 'work day'), word1(add('hold'), 'hold day')]};
  }
  const dayDate = d => { if (!d.date) return ['', '']; const at = new Date(d.date + 'T12:00'); return [at.toLocaleDateString('en-US', {weekday:'short'}), at.toLocaleDateString('en-US', {month:'short', day:'numeric'})]; };
  function doodHtml(){
    const O = dood(D, B); if (!O.days.length) return '<h1>No scenes scheduled yet</h1>';
    const w = O.days.length > 7 ? 54 : 70;
    return '<h1>Day Out of Days</h1>' + facts(O.facts) + '<div class="mk-dood" tabindex="0" role="region" aria-label="Day out of days"><table style="min-width:' + (340 + w * O.days.length) + 'px"><colgroup><col>' + ('<col style="width:' + w + 'px">').repeat(O.days.length) + '<col class="n"><col class="n"><col class="n"></colgroup><thead><tr><th scope="col">Cast</th>' +
      O.days.map(d => { const [a, b] = dayDate(d); return '<th scope="col"><button type="button" data-goday="' + d.id + '" aria-label="Day ' + d.n + (d.date ? ', ' + esc(say(d.date)) : '') + '"><b>' + d.n + '</b>' + (a ? a + '<br>' + b : '') + '</button></th>'; }).join('') + '<th scope="col">Work</th><th scope="col">Hold</th><th scope="col">Total</th></tr></thead><tbody>' +
      O.rows.map(r => '<tr data-who="' + esc(r.key) + '"' + (r.key === who ? ' class="on"' : '') + '><th scope="row">' + esc(r.name) + '</th>' + r.cells.map(c => '<td>' + (c ? '<div class="' + (c.scenes ? 'w' : 'h') + '"' + (c.scenes ? ' title="' + (c.scenes.length === 1 ? 'Scene ' : 'Scenes ') + esc(c.scenes.map(s => s.label).join(', ')) + '"' : '') + '>' + c.t + '</div>' : '') + '</td>').join('') + [r.work, r.hold, r.total].map(n => '<td class="n' + (n ? '' : ' z') + '">' + n + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
  }
  const strip = (s, cls = '') => '<div class="mk-strip ' + tone(s) + (picked.has(s.idx) ? ' picked' : '') + cls + '" data-strip="' + s.idx + '" tabindex="0" role="button" aria-pressed="' + picked.has(s.idx) + '" aria-label="Scene ' + esc(s.label) + ', ' + esc(s.home.name) + '"><b>' + esc(s.label) + '</b><span>' + s.ie + '</span><b>' + esc(s.home.name) + '</b><span>' + (TIME[s.dn] || '') + '</span><span>' + esc(s.people.map(title).join(', ')) + '</span><span class="r">' + f8(s.e8) + '</span></div>';
  function boardHtml(){
    const out = drag ? new Set(drag.scenes) : null, gap = drag ? '<div class="mk-gap" style="height:' + drag.height + 'px"></div>' : '';
    return B.days.map((d, i) => {
      const L = out ? d.scenes.filter(s => !out.has(s)) : d.scenes, here = drag?.to && drag.to.day === d.id, cells = L.map(s => strip(s)), all = here ? [...L, ...drag.scenes] : L;
      if (here) cells.splice(Math.min(drag.to.at, cells.length), 0, gap);
      return '<section class="mk-day" data-day="' + d.id + '"><header><h2>Day ' + (i + 1) + '</h2><label class="mk-date' + (d.date ? '' : ' none') + '"><span>' + (d.date ? esc(say(d.date)) : 'Set date') + '</span><input type="date" value="' + d.date + '" aria-label="Date of day ' + (i + 1) + '"></label>' +
        (B.days.length > 1 || d.scenes.length ? '<button type="button" class="mk-x" data-drop aria-label="Remove day ' + (i + 1) + '" title="Remove day">×</button>' : '') +
        '<i></i><span>' + plural(all.length, 'scene') + '</span><b>' + f8(sum(all)) + '</b></header>' + (cells.join('') || '<div class="mk-gap empty"></div>') + '</section>';
    }).join('') + '<button type="button" class="mk-newday' + (drag?.to?.day === 'new' ? ' over' : '') + '" data-newday>+ Day ' + (B.days.length + 1) + '</button>';
  }
  function renderBoard(){
    if (drag) return;
    D = read(); B = plan(D); ctx = null; pdf.disabled = !D.scenes.length;
    [...picked].forEach(i => { if (!D.scenes.some(s => s.idx === i)) picked.delete(i); });
    if (!sched) sched = B.days.some(d => d.scenes.length) ? 'days' : 'bone';
    const held = document.activeElement?.closest?.('[data-strip]')?.dataset.strip, top = view.scrollTop, rtop = rows.scrollTop;
    paint();
    view.scrollTop = top; rows.scrollTop = rtop;
    if (held !== undefined) root.querySelector('[data-strip="' + held + '"]')?.focus({preventScroll:true});
  }
  function paint(){
    const out = drag ? new Set(drag.scenes) : new Set();
    schedTabs.forEach(b => { const s = b.dataset.sched === sched; b.setAttribute('aria-selected', String(s)); b.tabIndex = s ? 0 : -1; b.classList.toggle('over', drag?.to?.day === 'bone'  && b.dataset.sched === 'bone'); });
    const bone = B.bone.filter(s => !out.has(s)), nBone = bone.length + (drag?.to?.day === 'bone' ? drag.scenes.length : 0);
    schedTabs[1].textContent = 'Boneyard' + (nBone ? ' ' + nBone : '');
    if (sched === 'days') rows.innerHTML = B.days.map((d, i) => {
      const here = drag?.to?.day === d.id, L = [...d.scenes.filter(s => !out.has(s)), ...(here ? drag.scenes : [])];
      return '<button type="button" class="mk-row' + (here ? ' on' : '') + '" data-go="' + d.id + '"><u>' + two(i + 1) + '</u><b>' + (d.date ? esc(say(d.date)) : 'Day ' + (i + 1)) + '</b><i>' + plural(L.length, 'scene') + '</i><em>' + f8(sum(L)) + '</em></button>';
    }).join('');
    else if (sched === 'cast') rows.innerHTML = dood(D, B).rows.map((r, i) => '<button type="button" class="mk-row' + (r.key === who ? ' on' : '') + '" data-cast="' + esc(r.key) + '"><u>' + two(i + 1) + '</u><b title="' + esc(r.name) + '">' + esc(r.name) + '</b><i>' + (r.total ? r.work + ' work' + (r.hold ? '  ·  ' + r.hold + ' hold' : '') : 'Not scheduled') + '</i><em>' + (r.total || '') + '</em></button>').join('');
    else rows.innerHTML = bone.map(s => '<div class="mk-row mk-bone ' + tone(s) + (picked.has(s.idx) ? ' picked' : '') + '" data-strip="' + s.idx + '" tabindex="0" role="button" aria-pressed="' + picked.has(s.idx) + '"><u>' + esc(two(s.label)) + '</u><b title="' + esc(s.home.name) + '">' + esc(s.home.name) + '</b><i>' + [s.ie, TIME[s.dn]].filter(Boolean).join('  ·  ') + '</i><em>' + f8(s.e8) + '</em></div>').join('');
    const total = D.scenes.length, done = D.scenes.filter(s => !B.bone.includes(s));
    count.textContent = plural(B.days.length, 'day') + '   ·   ' + (done.length === total ? total + ' sc   ·   ' + (MW.pages || 1) + ' pp' : done.length + ' of ' + total + ' sc   ·   ' + f8(sum(done)) + ' pp');
    pdf.title = what() + ' PDF  ⌘P';
    const across = sheet.querySelector('.mk-dood')?.scrollLeft;
    sheet.innerHTML = total ? (sched === 'cast' ? doodHtml() : boardHtml()) : '<h1>No scenes yet</h1>';
    if (across) { const t = sheet.querySelector('.mk-dood'); if (t) t.scrollLeft = across; }
  }
  const what = () => side !== 'schedule' ? 'Breakdown' : sched === 'cast' ? 'Day Out of Days' : 'Schedule';
  function show(which){
    if (!on || side === which) return;
    keep(); side = which; picked.clear(); anchor = null; sched = null;
    sideTabs.forEach(b => { const s = b.dataset.side === which; b.setAttribute('aria-selected', String(s)); b.tabIndex = s ? 0 : -1; });
    const board = which === 'schedule';
    root.querySelector('.mk-lists:not(.mk-sched)').hidden = board; root.querySelector('.mk-sched').hidden = !board;
    root.classList.toggle('board', board); root.setAttribute('aria-label', board ? 'Schedule' : 'Breakdown');
    rows.scrollTop = 0; render(); pdf.title = what() + ' PDF  ⌘P'; view.scrollTop = 0;
  }
  const arrows = (L, i, e) => { const d = {ArrowRight:1, ArrowLeft:-1}[e.key]; if (!d) return; e.preventDefault(); const n = L[(i + d + L.length) % L.length]; n.click(); n.focus(); };
  sideTabs.forEach((b, i) => { b.onclick = () => show(b.dataset.side); b.onkeydown = e => arrows(sideTabs, i, e); });
  schedTabs.forEach((b, i) => { b.onclick = () => { const flip = (sched === 'cast') !== (b.dataset.sched === 'cast'); sched = b.dataset.sched; rows.scrollTop = 0; paint(); if (flip) view.scrollTop = 0; }; b.onkeydown = e => arrows(schedTabs, i, e); });
  const visible = () => [...(sched === 'bone' ? B.bone : []), ...B.days.flatMap(d => d.scenes)];
  function select(idx, e){
    if (e.shiftKey && anchor !== null){
      const V = visible(), a = V.findIndex(s => s.idx === anchor), b = V.findIndex(s => s.idx === idx);
      if (a >= 0 && b >= 0){ if (!e.metaKey && !e.ctrlKey) picked.clear(); V.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(s => picked.add(s.idx)); }
    } else if (e.metaKey || e.ctrlKey){ picked.has(idx) ? picked.delete(idx) : picked.add(idx); anchor = idx; }
    else { const only = picked.size === 1 && picked.has(idx); picked.clear(); if (!only) picked.add(idx); anchor = idx; }
    const top = view.scrollTop, rtop = rows.scrollTop; paint(); view.scrollTop = top; rows.scrollTop = rtop;
    root.querySelector('[data-strip="' + idx + '"]')?.focus({preventScroll:true});
  }
  let ate = false; // the click that ends a drag is not a click
  function pickRow(e){
    if (ate) return; const st = e.target.closest('[data-strip]'); if (st) return select(+st.dataset.strip, e);
    const c = e.target.closest('[data-cast]');
    if (c){ who = who === c.dataset.cast ? null : c.dataset.cast; const top = view.scrollTop, rtop = rows.scrollTop; paint(); view.scrollTop = top; rows.scrollTop = rtop; if (who) sheet.querySelector('tr.on')?.scrollIntoView({block:'nearest'}); [...rows.children].find(b => b.dataset.cast === c.dataset.cast)?.focus({preventScroll:true}); return; }
    const go = e.target.closest('[data-go]'); if (go) sheet.querySelector('[data-day="' + go.dataset.go + '"]')?.scrollIntoView({block:'start', behavior:matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth'});
  }
  function clickBoard(e){
    if (ate) return; const t = e.target, st = t.closest('[data-strip]'), day = +t.closest('[data-day]')?.dataset.day;
    if (st) return select(+st.dataset.strip, e);
    const jump = t.closest('[data-goday]'); if (jump){ sched = 'days'; paint(); sheet.querySelector('[data-day="' + jump.dataset.goday + '"]')?.scrollIntoView({block:'start'}); return; }
    if (t.closest('[data-drop]')) return dropDay(day);
    if (t.closest('[data-newday]')){
      change(() => { B.days.forEach(store); local()[fresh(B.days)] = ''; }); MW.scheduleSave(); view.scrollTop = view.scrollHeight; return;
    }
    if (t.closest('.mk-date')){ try { t.closest('.mk-date').querySelector('input').showPicker(); } catch {} return; }
    if (picked.size){ picked.clear(); const top = view.scrollTop; paint(); view.scrollTop = top; }
  }
  sheet.addEventListener('change', e => { if (e.target.type === 'date') setDate(+e.target.closest('[data-day]').dataset.day, e.target.value); });
  root.addEventListener('dblclick', e => { const st = side === 'schedule' && e.target.closest('[data-strip]'); if (st) toScript(+st.dataset.strip); });
  root.addEventListener('keydown', e => {
    const st = side === 'schedule' && e.target.closest?.('[data-strip]'); if (!st || drag) return;
    const idx = +st.dataset.strip, s = D.scenes.find(x => x.idx === idx), v = spot(s);
    if (e.key === 'Enter'){ e.preventDefault(); toScript(idx); }
    else if (e.key === ' '){ e.preventDefault(); select(idx, {metaKey:true}); }
    else if (e.key === 'Delete' || e.key === 'Backspace'){ e.preventDefault(); if (v){ const L = picked.has(idx) ? visible().filter(x => picked.has(x.idx)) : [s]; picked.clear(); moveStrips(L, {day:'bone'}); } }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){
      e.preventDefault(); const up = e.key === 'ArrowUp';
      if (!e.altKey){ const all = [...st.parentElement.closest('.mk-rows,.mk-sheet').querySelectorAll('[data-strip]')]; all[all.indexOf(st) + (up ? -1 : 1)]?.focus(); return; }
      if (!v) return moveStrips([s], {day:B.days[0].id});
      const i = B.days.findIndex(d => d.id === v.d), at = B.days[i].scenes.indexOf(s), to = up ? (at ? {day:v.d, at:at - 1} : B.days[i - 1] && {day:B.days[i - 1].id}) : at < B.days[i].scenes.length - 1 ? {day:v.d, at:at + 1} : B.days[i + 1] && {day:B.days[i + 1].id, at:0};
      if (to) moveStrips([s], to);
    }
  });
  /* ---------- dragging ---------- */
  let press = null;
  root.addEventListener('pointerdown', e => {
    ate = false; if (side !== 'schedule' || e.button || !e.isPrimary) return;
    const st = e.target.closest('[data-strip]'); if (!st) return;
    press = {x:e.clientX, y:e.clientY, el:st, idx:+st.dataset.strip, id:e.pointerId};
  });
  function lift(e){
    const s = D.scenes.find(x => x.idx === press.idx), many = picked.has(press.idx) && picked.size > 1;
    const L = many ? visible().filter(x => picked.has(x.idx)) : [s]; // boneyard strips stay picked even when the Days list is showing
    if (!L.includes(s)) L.push(s);
    const box = press.el.getBoundingClientRect(), sample = sheet.querySelector('.mk-day').getBoundingClientRect();
    const ghost = document.createElement('div'); ghost.className = 'mk-ghost'; ghost.style.width = sample.width + 'px'; ghost.classList.add('mk-size');
    ghost.innerHTML = strip(s, ' lift') + (L.length > 1 ? '<em>' + L.length + '</em>' : ''); document.body.append(ghost);
    ghost.querySelector('[data-strip]').removeAttribute('data-strip');
    const share = Math.min(.5, (press.x - box.left) / box.width);
    drag = {scenes:L, to:null, ghost, dx:share * sample.width, dy:17, height:Math.min(L.length, 4) * 37 - 3, x:e.clientX, y:e.clientY};
    document.body.classList.add('mk-dragging'); try { root.setPointerCapture(press.id); } catch {}
    paint(); aim(); drag.raf = requestAnimationFrame(creep);
  }
  function aim(){
    const {x, y, ghost, dx, dy} = drag; ghost.style.transform = 'translate(' + (x - dx) + 'px,' + (y - dy) + 'px) rotate(-.6deg)';
    let to = null; const inside = (el, pad = 0) => { const r = el.getBoundingClientRect(); return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad; };
    if (inside(root.querySelector('.mk-side'))){
      const go = [...rows.querySelectorAll('[data-go]')].find(b => inside(b));
      if (go) to = {day:+go.dataset.go, at:1e9}; else if (sched === 'bone' || inside(schedTabs[1], 6)) to = {day:'bone'};
    } else if (inside(view)){
      const nd = sheet.querySelector('[data-newday]').getBoundingClientRect();
      if (y >= nd.top) to = {day:'new', at:0};
      else {
        const days = [...sheet.querySelectorAll('.mk-day')], el = days.filter(d => d.getBoundingClientRect().top <= y).pop() || days[0];
        to = {day:+el.dataset.day, at:[...el.querySelectorAll('.mk-strip')].filter(q => { const r = q.getBoundingClientRect(); return r.top + r.height / 2 < y; }).length};
      }
    }
    if (JSON.stringify(to) === JSON.stringify(drag.to)) return;
    drag.to = to; const top = view.scrollTop, rtop = rows.scrollTop; paint(); view.scrollTop = top; rows.scrollTop = rtop;
  }
  function creep(){ // scroll while holding a strip near the top or bottom
    if (!drag) return; const r = view.getBoundingClientRect(), edge = 60, {x, y} = drag;
    if (x > r.left){ const by = y < r.top + edge ? y - r.top - edge : y > r.bottom - edge ? y - r.bottom + edge : 0; if (by){ const was = view.scrollTop; view.scrollTop += Math.max(-14, Math.min(14, by / 4)); if (view.scrollTop !== was) aim(); } }
    drag.raf = requestAnimationFrame(creep);
  }
  function drop(commit){
    press = null; if (!drag) return; const g = drag; drag = null; cancelAnimationFrame(g.raf); g.ghost.remove(); document.body.classList.remove('mk-dragging');
    if (commit && g.to){ picked.clear(); moveStrips(g.scenes, g.to); }
    if (on) render();
  }
  addEventListener('pointermove', e => {
    if (!press || e.pointerId !== press.id) return;
    if (!drag){ if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < 5) return; lift(e); }
    drag.x = e.clientX; drag.y = e.clientY; aim();
  });
  addEventListener('pointerup', e => { if (press && e.pointerId === press.id){ ate = !!drag; drop(true); if (ate) setTimeout(() => { ate = false; }); } });
  addEventListener('pointercancel', () => drop(false));
  addEventListener('blur', () => drop(false));
  addEventListener('keydown', e => { if (drag && e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); drop(false); } }, true);

  /* ================= changing sides ================= */
  function enter(){
    if (on) return;
    if (small.matches || document.body.classList.contains('phone')){ MW.toast('Movie Maker needs a wider window'); return; }
    MW.board.close(); MW.insights.close(); MW.closeModals();
    if (document.body.classList.contains('focus')) MW.ACTIONS.focus();
    document.activeElement?.blur?.();
    on = true; adding = null;
    document.body.classList.add('maker'); logo.setAttribute('aria-label', 'Movie Maker, switch side'); main.inert = true;
    root.hidden = tabs.hidden = pdf.hidden = disp.hidden = false;
    render(); view.scrollTop = 0;
    rows.querySelector('.on')?.focus({preventScroll:true});
  }
  function leave(){
    if (!on) return;
    drop(false); keep(); on = false; adding = null;
    document.body.classList.remove('maker'); logo.setAttribute('aria-label', 'Movie Writer, switch side');
    root.hidden = tabs.hidden = pdf.hidden = disp.hidden = true; closePanel();
    main.inert = document.body.matches('.board-open,.ins-dash-on');
  }
  MW.on('document-view', v => { if (v !== 'script') leave(); });
  MW.on('palette', it => { if (on && (it.kind === 'scene' || !/^(file|movie maker)$/i.test(it.c.group) || /title page/i.test(it.c.label))) leave(); });
  MW.on('load', () => { chosen = {}; adding = null; picked.clear(); sched = null; who = null; drop(false); const f = sheet.querySelector('input'); if (f) f.value = ''; if (on) setTimeout(render); });
  MW.on('refresh', () => { if (on && !busy && !drag) queueMicrotask(render); });
  small.addEventListener('change', () => { if (small.matches) leave(); });
  addEventListener('keydown', e => {
    if (!on) return;
    const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(); if (!mod) return;
    if (k === 'p'){ e.preventDefault(); e.stopPropagation(); makePdf(); }
    else if (k === 'z' && e.target.tagName !== 'INPUT'){ e.preventDefault(); e.stopPropagation(); e.shiftKey ? MW.doRedo() : MW.doUndo(); MW.refreshNow(); render(); }
    else if (k === 'f') leave(); // Find and Focus belong to the script
  }, true);
  MW.addCommand('Movie Maker', enter, '', 'Movie Maker');
  MW.addCommand('Movie Writer', leave, '', 'Movie Maker');
  MW.addCommand('Breakdown PDF', () => makePdf('breakdown'), '', 'Movie Maker');
  MW.addCommand('Schedule PDF', () => makePdf('schedule'), '', 'Movie Maker');
  MW.addCommand('Day Out of Days', () => { enter(); show('schedule'); schedTabs[2].click(); }, '', 'Movie Maker');
  MW.addCommand('Day Out of Days PDF', () => makePdf('dood'), '', 'Movie Maker');
  MW.addCommand('Schedule', () => { enter(); show('schedule'); }, '', 'Movie Maker');

  /* ================= printable breakdown ================= */
  let fonts = null;
  const FACES = [['F20', 'PaperMono-Regular', 'Regular', 80], ['F21', 'PaperMono-Bold', 'Bold', 140], ['F22', 'PaperMono-ExtraBold', 'ExtraBold', 160]];
  async function loadFonts(){
    return fonts || (fonts = await Promise.all(FACES.map(async ([id, name, file, stem]) => {
      const r = await fetch('fonts/PaperMono-Print-' + file + '.ttf'); if (!r.ok) throw Error('font ' + r.status);
      const u = new Uint8Array(await r.arrayBuffer()); let data = ''; for (let i = 0; i < u.length; i += 8192) data += String.fromCharCode.apply(null, u.subarray(i, i + 8192));
      return {id, name, data, stem, width:606};
    })));
  }
  const EM = 0.606, PX = 0.75, L0 = 64, R0 = 752, END = 990;
  const fit = (w, size) => Math.max(4, Math.floor(w / (size * EM)));
  function wrap(text, n){
    const out = []; let line = '';
    String(text).split(' ').forEach(w => {
      while (w.length > n){ if (line){ out.push(line); line = ''; } out.push(w.slice(0, n)); w = w.slice(n); }
      if (line && (line + ' ' + w).length > n){ out.push(line); line = w; } else line = line ? line + ' ' + w : w;
    });
    out.push(line); return out;
  }
  const INK = {intd:'1 1 1', extd:'0.957 0.804 0.333', intn:'0.663 0.776 0.902', extn:'0.612 0.78 0.604', dusk:'0.945 0.671 0.545'};
  function layout(D, name, kind){
    const wide = kind === 'dood', L0 = 64, R0 = wide ? 992 : 752, tallPt = wide ? 612 : 792;
    const pages = [], dept = wide ? 'Day Out of Days' : kind === 'schedule' ? 'Shooting Schedule' : 'Art Department'; let raw = '', y = 0;
    const n2 = v => (v * PX).toFixed(2), ny = v => (tallPt - v * PX).toFixed(2);
    const text = (x, yy, s, size = 11, face = 'F20', o = {}) => {
      s = String(s); const tr = o.track || 0, w = s.length * (size * EM + tr);
      raw += (o.grey ? o.grey + ' g\n' : '') + 'BT /' + face + ' ' + n2(size) + ' Tf ' + n2(tr) + ' Tc 1 0 0 1 ' + n2(o.right ? x - w : x) + ' ' + ny(yy) + ' Tm ' + MW.pdfExport.pdfString(s) + ' Tj ET\n' + (o.grey ? '0.07 g\n' : ''); return w;
    };
    const rule = (x1, x2, yy, dark) => { raw += (dark ? '0.07' : '0.85') + ' G 0.75 w ' + n2(x1) + ' ' + ny(yy) + ' m ' + n2(x2) + ' ' + ny(yy) + ' l S\n'; };
    const box = (x, yy, done) => { const a = x + .5, b = yy + .5; raw += '0.07 G 0.75 w ' + n2(a) + ' ' + ny(b + 9) + ' ' + n2(9) + ' ' + n2(9) + ' re S\n'; if (done) raw += n2(a + 2) + ' ' + ny(b + 2) + ' m ' + n2(a + 7) + ' ' + ny(b + 7) + ' l ' + n2(a + 7) + ' ' + ny(b + 2) + ' m ' + n2(a + 2) + ' ' + ny(b + 7) + ' l S\n'; };
    const start = (h, sumup) => {
      raw = '0.07 g\n';
      text(L0, 69, name.length > 70 ? name.slice(0, 69) + '…' : name, 10, 'F21'); text(R0, 69, dept, 10, 'F20', {right:1}); rule(L0, R0, 81, 1);
      y = 101; wrap(h, 36).forEach(l => { y += 36; text(L0, y, l, 34, 'F22', {track:-1.53}); });
      y += 28; let x = L0;
      sumup.forEach(([b, t]) => { x += text(x, y, b, 12, 'F21'); if (t) x += text(x, y, ' ' + t, 12); x += 22; });
      y += 38;
    };
    const finish = () => { text(R0, wide ? 773 : 1013, pages.length + 1, 10, 'F20', {right:1}); pages.push({items:[], raw, size:wide ? [792, 612] : undefined}); raw = ''; };
    const heads = (h, cols) => { cols.forEach(c => c[1] && text(c[0], y, c[1], 9.5, 'F20', {right:c[2], grey:'0.4'})); y += 9; rule(L0, R0, y, 1); };
    // rows of cells: [x, text, {width,right,face,size,grey}]; carries on to a new page when full
    function grid(h, sumup, cols, body, pitch, tickAt){
      heads(h, cols);
      body.forEach(r => {
        const cells = r.cells.map(c => ({...c, lines:c.w ? wrap(c.t, fit(c.w, c.size || 11)) : [String(c.t)]}));
        const tall = pitch + (Math.max(...cells.map(c => c.lines.length)) - 1) * 14;
        if (y + tall > END){ finish(); start(h, sumup); heads(h, cols); }
        const base = y + pitch / 2 + 4;
        if (tickAt !== undefined) box(tickAt, base - 9, r.done);
        cells.forEach(c => c.lines.forEach((l, i) => l && text(c.x, base + i * 14, l, c.size || 11, c.face || 'F20', {right:c.right, grey:c.grey})));
        y += tall; rule(L0, R0, y);
      });
    }
    if (wide){
      const O = dood(D, plan(D)), mid = (x, yy, s, size, face, o) => text(x - String(s).length * size * EM / 2, yy, s, size, face, o);
      const NAME = 196, area = R0 - L0 - NAME - 168, per = Math.ceil(O.days.length / Math.ceil(O.days.length / 14)), w = Math.min(78, area / per), short = s => s.length > 29 ? s.slice(0, 28) + '…' : s;
      for (let r = 0; r < O.rows.length;){
        let next = r;
        for (let c = 0; c < O.days.length; c += per){
          start('Day Out of Days', O.facts); const cols = O.days.slice(c, c + per), x0 = R0 - 168 - w * per, nx = [R0 - 140, R0 - 84, R0 - 28];
          text(L0, y + 13, 'Cast', 10);
          cols.forEach((d, i) => { const x = x0 + w * (i + .5), [a, b] = dayDate(d); mid(x, y, d.n, 12, 'F21'); if (a){ mid(x, y + 14, a, 9); mid(x, y + 26, b, 9); } });
          ['Work', 'Hold', 'Total'].forEach((t, i) => mid(nx[i], y + 13, t, 10)); y += 37; rule(L0, R0, y, 1); y += 4;
          next = Math.min(O.rows.length, r + Math.floor((738 - y) / 27));
          O.rows.slice(r, next).forEach(q => {
            const at = y + 15.5; text(L0 + 2, at, short(q.name), 10.5, 'F21');
            if (look.lines){ rule(L0, R0, y + 25.5); }
            q.cells.slice(c, c + per).forEach((k, i) => {
              if (!k) return; const x = x0 + w * i + 2, box = n2(x) + ' ' + ny(y + 24) + ' ' + n2(w - 4) + ' ' + n2(24) + ' re ';
              if (k.scenes){ raw += '0.07 g ' + box + 'f\n'; mid(x + w / 2 - 2, at, k.t, 10, 'F21', {grey:'1'}); } else { raw += '0.6 G 1 w ' + box + 'S\n'; mid(x + w / 2 - 2, at, k.t, 10, 'F20', {grey:'0.27'}); }
            });
            [q.work, q.hold, q.total].forEach((n, i) => mid(nx[i], at, n, 10.5, n ? 'F21' : 'F20', n ? {} : {grey:'0.55'})); y += 27;
          });
          if (look.lines) for (let i = 0; i <= per + 3; i++){ const x = i <= per ? x0 + w * i : R0 - 168 + 56 * (i - per); raw += '0.85 G 0.75 w ' + n2(x) + ' ' + ny(y - 27 * (next - r) - 4) + ' m ' + n2(x) + ' ' + ny(y - 1.5) + ' l S\n'; }
          text(L0, 773, 'S start   W work   H hold   F finish', 10); finish();
        }
        r = next;
      }
      return pages;
    }
    if (kind === 'schedule'){
      const P = plan(D), set = P.days.flatMap(d => d.scenes), used = P.days.filter(d => d.scenes.length), facts = [word1(used.length, 'day'), word1(set.length, 'scene'), [f8(sum(set)), 'pages']];
      const begin = () => { start('Schedule', facts); y -= 22; };
      const head = (big, small, L) => { const w = text(L0, y + 14, big, 14, 'F22', {track:-.42}); if (small) text(L0 + w + 14, y + 14, small, 10); const n = f8(sum(L)); text(R0, y + 14, n, 10, 'F21', {right:1}); text(R0 - n.length * 6.06 - 12, y + 14, plural(L.length, 'scene'), 10, 'F20', {right:1}); y += 22; rule(L0, R0, y, 1); y += 2.5; };
      const block = (big, small, L) => {
        const tall = s => { const a = wrap(s.home.name, 38), b = wrap(s.people.map(title).join(', '), 40); return {s, a, b, h:18 + (Math.max(a.length, b.length) - 1) * 12}; }, R = L.map(tall);
        if (y + 25 + R[0].h > END){ finish(); begin(); }
        head(big, small, L);
        R.forEach(({s, a, b, h}) => {
          if (y + h > END){ finish(); begin(); head(big, 'continued', L); }
          raw += INK[tone(s)] + ' rg 0.8 G 0.5 w ' + n2(L0) + ' ' + ny(y + h) + ' ' + n2(R0 - L0) + ' ' + n2(h) + ' re B\n0.07 g\n';
          const at = y + 12.5; text(L0 + 7, at, s.label, 10, 'F21'); text(L0 + 36, at, s.ie, 10); a.forEach((l, i) => text(L0 + 66, at + i * 12, l, 10, 'F21')); text(L0 + 310, at, TIME[s.dn] || '', 10); b.forEach((l, i) => l && text(L0 + 354, at + i * 12, l, 10)); text(R0 - 7, at, f8(s.e8), 10, 'F20', {right:1});
          y += h + 2;
        });
        y += 9;
      };
      begin();
      used.forEach(d => block('Day ' + (P.days.indexOf(d) + 1), d.date ? say(d.date) : '', d.scenes));
      if (P.bone.length) block('Boneyard', '', P.bone);
      finish(); return pages;
    }
    const nums = L => L.map(s => s.label).join(', ');
    // 1. every set
    const all = [word1(D.sets.length, 'set'), word1(D.scenes.length, 'scene'), [f8(sum(D.scenes)), 'pages']];
    start('Sets', all);
    const many = (s, c) => items(s, s.scenes, c).length || '';
    grid('Sets', all, [[64,'#'],[90,'Set'],[413,'Scenes'],[566,'Pages',1],[635,'Dressing',1],[682,'Props',1],[752,'Vehicles',1]], D.sets.map((s, i) => ({cells:[
      {x:64,t:i + 1},{x:90,t:s.name,w:280,face:'F21'},{x:379,t:s.ie},{x:413,t:nums(s.scenes),w:100},{x:566,t:f8(sum(s.scenes)),right:1},
      {x:635,t:many(s,'setdressing'),right:1},{x:682,t:many(s,'props'),right:1},{x:752,t:many(s,'vehicles'),right:1}]})), 31);
    finish();
    // 2. a page for each set
    D.sets.forEach((s, i) => {
      const facts = [[i + 1, 'of ' + D.sets.length], s.ie && [s.ie], word1(s.scenes.length, 'scene'), [f8(sum(s.scenes)), 'pages']].filter(Boolean);
      start(s.name, facts);
      grid(s.name, facts, [[64,'Scene'],[124,'Time'],[213,'Cast'],[680,'Page',1],[752,'Length',1]], s.scenes.map(c => ({cells:[
        {x:64,t:c.label,face:'F21'},{x:124,t:title(c.time),w:84},{x:213,t:c.people.map(title).join(', '),w:420},{x:680,t:c.page,right:1},{x:752,t:f8(c.e8),right:1}]})), 31);
      const flow = L => L.flatMap(c => { const l = items(s, s.scenes, c); return l.length ? [{head:CAT[c].label, n:l.length}, ...l] : []; });
      const cols = [{x:64, r:390, q:flow(LEFT)}, {x:426, r:752, q:flow(RIGHT)}];
      let top = y + 44, low = y;
      if (cols.some(c => c.q.length) && top + 80 > END){ finish(); start(s.name, facts); top = y; }
      while (cols.some(c => c.q.length)){
        low = top;
        cols.forEach(c => {
          let at = top, last = null;
          while (c.q.length){
            const e = c.q[0];
            if (e.head){
              const gap = at === top ? 0 : 38; if (at + gap + 48 > END) break;
              at += gap; text(c.x, at, e.head, 12, 'F21'); text(c.r, at, e.n, 12, 'F20', {right:1, grey:'0.4'}); rule(c.x, c.r, at + 11, 1); at += 14; last = e;
            } else {
              const side = wrap(e.where, 16), lines = wrap(e.name, fit(c.r - c.x - 28 - Math.max(...side.map(l => l.length)) * 11 * EM, 11)), h = 27 + (Math.max(lines.length, side.length) - 1) * 14;
              if (at + h > END) break;
              box(c.x, at + 8, e.done);
              lines.forEach((l, k) => text(c.x + 19, at + 17 + k * 14, l)); side.forEach((l, k) => l && text(c.r, at + 17 + k * 14, l, 11, 'F20', {right:1, grey:'0.27'}));
              at += h; rule(c.x, c.r, at);
            }
            c.q.shift();
          }
          low = Math.max(low, at);
          if (c.q.length && last && !c.q[0].head) c.q.unshift({head:last.head, n:last.n});
        });
        if (cols.some(c => c.q.length)){ finish(); start(s.name, facts); top = y; }
      }
      if (low + 40 < 845){ text(L0, 845, 'Notes', 12, 'F21'); rule(L0, R0, 856, 1); for (let k = 1; k < 5; k++) rule(L0, R0, 856 + k * 28); }
      finish();
    });
    // 3. every prop
    if (D.props.length){
      const facts = [word1(D.props.length, 'prop'), word1(new Set(D.props.flatMap(p => p.scenes)).size, 'scene')];
      start('Props', facts);
      grid('Props', facts, [[82,'Prop'],[311,'Scenes'],[398,'Sets']], D.props.map(p => ({done:p.done, cells:[
        {x:82,t:p.name,w:215,face:'F21'},{x:311,t:nums(p.scenes),w:76},{x:398,t:p.where.map(s => s.name).join(' / '),w:354,size:10.5,grey:'0.27'}]})), 24.5, 64);
      finish();
    }
    return pages;
  }
  async function makePdf(kind = side === 'schedule' && sched === 'cast' ? 'dood' : side){
    keep(); const data = read(), what = {schedule:'Schedule', dood:'Day Out of Days'}[kind] || 'Breakdown';
    if (!data.scenes.length){ MW.toast('No scenes yet'); return; }
    if (kind === 'dood' && !data.cast.length){ MW.toast('No cast yet'); return; }
    if (kind !== 'breakdown' && plan(data).bone.length === data.scenes.length){ MW.toast('No scenes scheduled yet'); return; }
    try {
      MW.toast('Making PDF…', 4000);
      const faces = await loadFonts(), name = MW.state.name || 'Untitled', pages = layout(data, name, kind);
      const bytes = MW.pdfExport.writePdf(pages, name + ' ' + what, faces);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([bytes], {type:'application/pdf'}));
      a.download = (MW.safeName ? MW.safeName() : name) + ' ' + what + '.pdf'; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      MW.toast('PDF saved to your Downloads · ' + plural(pages.length, 'page'), 3500);
    } catch (err){ console.error(err); MW.toast('Could not make the PDF. Try again.', 4000); }
  }
  pdf.onclick = () => makePdf();
  MW.maker = {enter, leave, makePdf, get on(){ return on; }, get side(){ return side; }, get pdfName(){ return what(); }, show};
})();
