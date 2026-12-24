/* Movie Maker — the production side of the same script.
   The logo switches sides. Breakdown lists every set, scene, prop and cast member from the
   script's headings, cues and ⌥T tags. Items added here with + and the check marks are kept
   on the scene heading itself, so they follow a renamed set, undo, and save with the script.
   Schedule is the stripboard: each heading carries shoot {d: day, o: order, date}, date on a
   day's first strip only, so strips travel with their scenes, undo and Write Together.
   Banners (lunch, company moves) ride on the strip above them: shoot.a after it, shoot.z before
   a day's first strip. mins on a heading is its shoot time. The header and days away are
   state.extra.makerHead and makerAway. A scene's one-line description is line on its heading. A set's
   real location is loc on every heading of the set; loc1 is one scene shot somewhere else. A day's call
   is shoot.call (minutes after midnight) on its first strip. Shooting weekdays and named days off are
   state.extra.makerOff {week, days}. Shots is features/shot-list.js and Call Sheets is features/call-sheets.js. */
(() => {
  const MW = window.MW;
  if (!MW || !MW.production) return;
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  // a file of ours: the Mac app reads it from inside the app, where fetch is not allowed
  const load = f => !MW.NATIVE ? fetch(f).then(r => { if (!r.ok) throw Error(f + ' ' + r.status); return r.arrayBuffer(); }) : new Promise((done, no) => {
    const x = new XMLHttpRequest(); x.open('GET', f); x.responseType = 'arraybuffer'; x.onload = () => x.response?.byteLength ? done(x.response) : no(Error(f)); x.onerror = () => no(Error(f)); x.send(); });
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
  /* ---------- the one-line description and the real location, both typed by hand ---------- */
  const told = (s, k) => { const v = MW.getMeta(s.b)[k]; return typeof v === 'string' ? v : ''; };
  const setPlace = home => { const n = new Map(); home.scenes.forEach(s => { const v = told(s, 'loc'); if (v) n.set(v, (n.get(v) || 0) + 1); }); return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] || ''; };
  const place = s => told(s, 'loc1') || setPlace(s.home);
  const putSet = (home, v) => home.scenes.forEach(s => { if (told(s, 'loc') !== v) MW.setMeta(s.b, {loc:v || null}); if (told(s, 'loc1') === v) MW.setMeta(s.b, {loc1:null}); });
  // typed on one scene: the first location of a set is the set's; after that it is only this scene's
  function putPlace(s, v){ const all = setPlace(s.home); if (!all) putSet(s.home, v); else if (v === all || !v) MW.setMeta(s.b, {loc1:null}); else MW.setMeta(s.b, {loc1:v}); }
  let busy = false; // one redraw per change
  function change(fn){ MW.shutToast(); busy = true; try { MW.commit(); fn(); MW.commit(); MW.refreshNow(); } finally { busy = false; } render(); }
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
  logo.type = 'button'; logo.id = 'side-switch';
  word.before(logo); logo.append(word);
  const narrow = () => small.matches || document.body.classList.contains('phone'); // Movie Maker needs the room
  const nameLogo = () => { const t = 'Switch to Movie ' + (MW.actor?.on ? 'Writer' : on || narrow() ? 'Actor' : 'Maker'); logo.title = t; logo.setAttribute('aria-label', t); };
  logo.onclick = () => { if (MW.actor?.on) MW.actor.leave(); else if (on || narrow()) MW.actor?.enter(); else enter(); };
  /* The ink of one logo flows into the next: Writer, Maker, or 2 Writers while someone is writing with you.
     For every point of the drawings we know how far it is from the edge of the letters; blending those
     distances gives a clean outline all the way. MOVIE is the same in all, so it stays still. */
  const calm = matchMedia('(prefers-reduced-motion:reduce)'), roomy = matchMedia('(min-width:1051px)'), OX = 111, GW = 472, GH = 160, SLOW = 1500, SIDE = 27.75; // the 2 stands left of Writer
  const art = document.createElement('canvas'), ink = art.getContext('2d', {willReadFrequently:true}); art.width = GW; art.height = GH; art.setAttribute('aria-hidden', 'true'); logo.append(art);
  let shapes = null, morph = {at:'writer', p:1, raf:0, end:0, rgb:[0, 0, 0]}; const seen = new Float32Array(GW * GH);
  function edges(paths, lined){
    ink.clearRect(0, 0, GW, GH); ink.fillStyle = '#000'; ink.setTransform(1, 0, 0, 1, OX, 0); ink.lineWidth = 2.2; ink.lineJoin = 'round';
    paths.forEach((d, i) => { const q = new Path2D(d); ink.fill(q); if (i === lined) ink.stroke(q); }); ink.setTransform(1, 0, 0, 1, 0, 0); const a = ink.getImageData(0, 0, GW, GH).data; ink.clearRect(0, 0, GW, GH);
    const line = (f, n) => { const d = new Float32Array(n), v = [0], z = [-1e9, 1e9]; let k = 0; // squared distance along one line
      for (let q = 1; q < n; q++){ let x; while ((x = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k])) <= z[k]) k--; v[++k] = q; z[k] = x; z[k + 1] = 1e9; }
      for (let q = 0, i = 0; q < n; q++){ while (z[i + 1] < q) i++; d[q] = (q - v[i]) ** 2 + f[v[i]]; } return d; };
    const far = inside => { const g = new Float32Array(GW * GH); for (let i = 0; i < g.length; i++) g[i] = (a[i * 4 + 3] > 127) === inside ? 0 : 1e6;
      for (let x = 0; x < GW; x++){ const c = new Float32Array(GH); for (let y = 0; y < GH; y++) c[y] = g[y * GW + x]; line(c, GH).forEach((v, y) => { g[y * GW + x] = v; }); }
      for (let y = 0; y < GH; y++) g.set(line(g.slice(y * GW, y * GW + GW), GW), y * GW); return g; };
    const o = far(true), n = far(false); return o.map((v, i) => Math.sqrt(n[i]) - Math.sqrt(v) + (v ? .5 : -.5)); // above 0 is ink
  }
  async function loadLogo(){
    try { const [writer, maker, two, actor] = await Promise.all(['movie-writer', 'movie-maker', 'two-writers', 'movie-actor'].map(async f => [...new TextDecoder().decode(await load('app-icons/' + f + '.svg')).matchAll(/<path[^>]* d="([^"]+)"/g)].map(x => x[1])));
      shapes = {writer:edges(writer), maker:edges(maker), two:edges(two, 2), actor:edges(actor)}; } catch { shapes = null; }
  }
  setTimeout(loadLogo, 1500);
  const near = v => v < -14 ? -14 : v > 14 ? 14 : v, glide = u => 1 - (1 - Math.max(0, Math.min(1, u))) ** 2.4; // moves on the first frame, settles slowly
  function drawLogo(){
    const im = ink.createImageData(GW, GH), px = im.data, {from:A, to:Q, wide, p} = morph, [r, g, b] = morph.rgb;
    for (let x = 0; x < GW; x++){
      // Writer to Maker runs left to right; the 2 and the s arrive from the middle outward
      const t = glide(wide ? p * 1.2 - Math.abs(x - 236) / 236 * .2 : p * 1.12 - Math.max(0, x - OX) / 340 * .12), swell = (wide ? 3.5 : 5) * t * (1 - t);
      for (let y = 0; y < GH; y++){ const i = y * GW + x; let a = A[i], q = Q[i], v = a;
        if (a !== q){ if (wide){ a = near(a); q = near(q); } v = a + (q - a) * t + (wide && a === q ? 0 : swell); }
        seen[i] = v; if (v > -1){ const k = i * 4; px[k] = r; px[k + 1] = g; px[k + 2] = b; px[k + 3] = v > 1 ? 255 : (v + 1) * 127.5; } }
    }
    ink.putImageData(im, 0, 0); morph.x = morph.x0 + (morph.x1 - morph.x0) * glide(p); art.style.transform = 'translateX(' + morph.x.toFixed(2) + 'px)';
  }
  function rest(){ const moved = logo.classList.contains('morph') && morph.wide; cancelAnimationFrame(morph.raf); clearTimeout(morph.end); morph.p = 1; logo.classList.remove('morph'); word.style.removeProperty('background'); if (moved) dispatchEvent(new Event('resize')); }
  function bend(){
    nameLogo(); const was = morph.at, next = on ? 'maker' : MW.actor?.on ? 'actor' : roomy.matches && document.body.classList.contains('tw-two') ? 'two' : 'writer'; if (was === next) return;
    const going = logo.classList.contains('morph'); morph.at = next; if (!shapes || calm.matches || document.hidden) return rest();
    morph.from = going ? seen.slice() : shapes[was]; morph.to = shapes[next]; morph.wide = was === 'two' || next === 'two' || going && morph.wide; morph.x0 = going ? morph.x : was === 'two' ? SIDE : 0; morph.x1 = next === 'two' ? SIDE : 0; morph.p = .02;
    cancelAnimationFrame(morph.raf); clearTimeout(morph.end); word.style.removeProperty('background'); logo.classList.add('morph');
    ink.fillStyle = getComputedStyle(word).backgroundColor; ink.fillRect(0, 0, 1, 1); morph.rgb = [...ink.getImageData(0, 0, 1, 1).data].slice(0, 3); word.style.setProperty('background', 'transparent', 'important'); drawLogo();
    let last = 0; const step = now => { if (last) morph.p += Math.min(50, now - last) / (morph.wide ? SLOW * 1.3 : SLOW); last = now; if (morph.p >= 1) return rest(); drawLogo(); morph.raf = requestAnimationFrame(step); };
    morph.raf = requestAnimationFrame(step); morph.end = setTimeout(rest, SLOW * 3);
  }

  /* ================= the Movie Maker screen ================= */
  const tabs = document.createElement('div');
  tabs.className = 'document-tabs mk-tabs'; tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Movie Maker'); tabs.hidden = true;
  tabs.innerHTML = '<button type="button" role="tab" data-side="breakdown" aria-selected="true" aria-controls="movie-maker">Breakdown</button><button type="button" role="tab" data-side="schedule" aria-selected="false" aria-controls="movie-maker" tabindex="-1">Schedule</button><button type="button" role="tab" data-side="shots" aria-selected="false" aria-controls="movie-maker" tabindex="-1">Shots</button><button type="button" role="tab" data-side="sheets" aria-selected="false" aria-controls="movie-maker" tabindex="-1">Call Sheets</button>';
  $('.document-tabs').after(tabs);
  const pdf = document.createElement('button');
  pdf.type = 'button'; pdf.id = 'mk-pdf'; pdf.textContent = 'PDF'; pdf.title = 'Breakdown PDF  ⌘P'; pdf.hidden = true;
  /* Display: how Movie Maker looks for this person, on this computer */
  const disp = document.createElement('button'), panel = document.createElement('div');
  disp.type = 'button'; disp.id = 'mk-display'; disp.textContent = 'Display'; disp.hidden = true; disp.setAttribute('aria-expanded', 'false'); disp.setAttribute('aria-controls', 'mk-panel');
  panel.id = 'mk-panel'; panel.hidden = true; panel.setAttribute('role', 'group'); panel.setAttribute('aria-label', 'Display');
  const radios = (key, label, list) => '<div class="mk-opt" data-key="' + key + '"><b id="mk-o-' + key + '">' + label + '</b><div role="group" aria-labelledby="mk-o-' + key + '">' + list.map(([v, t]) => '<button type="button" data-v="' + v + '">' + t + '</button>').join('') + '</div></div>';
  panel.innerHTML = radios('size', 'Text size', [['1', 'Standard'], ['2', 'Large'], ['3', 'Largest']]) + radios('room', 'Spacing', [['', 'Tight'], ['1', 'Roomy']]) + radios('more', 'Details', [['1', 'On'], ['', 'Off']]) + radios('nums', 'Cast', [['', 'Names'], ['1', 'Numbers']]) + radios('grid', 'Grid lines', [['', 'Off'], ['1', 'On']]) + '<div class="mk-secs" hidden></div>';
  $('.hud.top .tools').before(disp, pdf); document.body.append(panel);
  let look = {size:'1', room:'', more:'1', nums:'', grid:'1'};
  try { const v = JSON.parse(localStorage.getItem('mw.maker.display')); if (v && typeof v === 'object') look = {size:['1', '2', '3'].includes(v.size) ? v.size : '1', room:v.room ? '1' : '', more:v.more === '' ? '' : '1', nums:v.nums ? '1' : '', grid:v.grid === '' ? '' : '1'}; } catch {}
  function applyLook(){
    document.body.classList.toggle('mk-t2', look.size === '2'); document.body.classList.toggle('mk-t3', look.size === '3'); document.body.classList.toggle('mk-lines', !!look.grid); document.body.classList.toggle('mk-roomy', !!look.room); document.body.classList.toggle('mk-lean', !look.more);
    panel.querySelectorAll('.mk-opt').forEach(o => o.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === look[o.dataset.key]))));
  }
  applyLook();
  function closePanel(back){ if (panel.hidden) return; panel.hidden = true; disp.setAttribute('aria-expanded', 'false'); if (back) disp.focus({preventScroll:true}); }
  disp.onclick = () => {
    if (!panel.hidden) return closePanel(true);
    panel.querySelector('[data-key=grid]').hidden = !(side === 'schedule' && sched === 'cast'); panel.querySelector('[data-key=room]').hidden = side !== 'schedule'; panel.querySelector('[data-key=more]').hidden = panel.querySelector('[data-key=nums]').hidden = side !== 'schedule' || sched === 'cast'; const secs = panel.querySelector('.mk-secs'); secs.hidden = side !== 'sheets' && side !== 'shots'; secs.innerHTML = secs.hidden ? '' : (side === 'shots' ? shots : calls).sections();
    panel.hidden = false; disp.setAttribute('aria-expanded', 'true');
    const r = disp.getBoundingClientRect(), bar = $('.hud.top').getBoundingClientRect();
    panel.style.right = Math.max(12, innerWidth - r.right) + 'px'; panel.style.top = bar.bottom + 6 + 'px';
  };
  panel.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.sec){ b.setAttribute('aria-pressed', String((side === 'shots' ? shots : calls).toggle(b.dataset.sec))); return; } const k = b.closest('.mk-opt').dataset.key; if (k === 'nums'){ keep(); done(true); } look[k] = b.dataset.v; applyLook(); if (k === 'nums') render();
    try { localStorage.setItem('mw.maker.display', JSON.stringify(look)); } catch {}
  };
  addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden){ e.preventDefault(); e.stopPropagation(); closePanel(true); } }, true);
  document.addEventListener('pointerdown', e => { if (!panel.contains(e.target) && !disp.contains(e.target)) closePanel(); });
  addEventListener('resize', () => closePanel());
  const root = document.createElement('section');
  root.id = 'movie-maker'; root.hidden = true; root.setAttribute('aria-label', 'Breakdown');
  root.innerHTML = '<div class="mk-side"><div class="mk-lists" role="tablist" aria-label="Breakdown lists">' +
    [['sets','Sets'],['scenes','Scenes'],['props','Props'],['cast','Cast']].map(([k, n]) => '<button type="button" role="tab" data-list="' + k + '">' + n + '</button>').join('') +
    '</div><div class="mk-lists mk-sched" role="tablist" aria-label="Schedule lists" hidden><button type="button" role="tab" data-sched="days">Days</button><button type="button" role="tab" data-sched="bone">Boneyard</button><button type="button" role="tab" data-sched="cast">Cast</button></div><div class="mk-lists mk-sched mk-shots" role="tablist" aria-label="Shot lists" hidden><button type="button" role="tab" data-shots="days">Days</button><button type="button" role="tab" data-shots="scenes">Scenes</button></div><div class="mk-lists mk-sched mk-calls" hidden><button type="button" aria-selected="true" tabindex="-1">Days</button></div><div class="mk-rows"></div><div class="mk-count"></div></div><div class="mk-view"><article class="mk-sheet"></article></div>';
  document.body.append(root);
  const rows = root.querySelector('.mk-rows'), view = root.querySelector('.mk-view'), sheet = root.querySelector('.mk-sheet'), count = root.querySelector('.mk-count');
  const listTabs = [...root.querySelectorAll('[data-list]')];
  const calls = {ids:() => []}, shots = {}; // the Call Sheets and Shots tabs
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
  const about = L => '<div class="mk-about">' + L.map(([k, n, v, add]) => '<span>' + n + '</span>' + (adding === k ? '<input maxlength="' + (k === '@line' ? 140 : 90) + '" value="' + esc(v) + '" spellcheck="' + (k === '@line') + '" aria-label="' + n + '">' : '<button type="button" data-more="' + k + '"' + (v ? '' : ' class="no"') + '>' + esc(v || add) + '</button>')).join('') + '</div>';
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
    return '<div class="mk-two"><div>' + l + '</div><div>' + r + '</div></div>' + (spare.length ? '<div class="mk-more">' + spare.map(c => '<button type="button" data-more="' + c + '">Add ' + CAT[c].label.replace(/\b[A-Z](?=[a-z])/g, l => l.toLowerCase()) + '</button>').join('') + '</div>' : '');
  }
  const SHEETS = {
    sets(k){ const s = D.sets.find(x => x.key === k); ctx = {set:s, scenes:s.scenes, one:false};
      return '<h1>' + esc(s.name) + '</h1>' + facts([s.ie && [s.ie], word1(s.scenes.length, 'scene'), [f8(sum(s.scenes)), 'pages']]) + about([['@loc', 'Location', setPlace(s), 'Add location']]) + table(s.scenes) + groups(); },
    scenes(k){ const s = D.scenes.find(x => String(x.idx) === k); ctx = {set:s.home, scenes:[s], one:true};
      return '<h1>' + esc(s.home.name) + '</h1>' + facts([['Scene ' + s.label], s.ie && [s.ie], s.time && [title(s.time)], [f8(s.e8), 'pages']]) + about([['@line', 'Description', told(s, 'line'), 'Add description'], ['@loc', 'Location', place(s), 'Add location']]) + table([s]) + groups(); },
    props(k){ const p = D.props.find(x => x.key === k);
      return '<h1>' + esc(p.name) + '</h1>' + facts([word1(p.scenes.length, 'scene'), word1(p.where.length, 'set')]) + table(p.scenes, true); },
    cast(k){ const c = D.cast.find(x => x.key === k);
      return '<h1>' + esc(c.name) + '</h1>' + facts([word1(c.scenes.length, 'scene'), [f8(sum(c.scenes)), 'pages'], word1(new Set(c.scenes.map(s => s.home)).size, 'set')]) + table(c.scenes, true); }
  };
  const EMPTY = {sets:'No sets yet', scenes:'No scenes yet', props:'No props yet', cast:'No cast yet'};
  function render(){
    if (!on) return;
    if (side === 'schedule') return renderBoard();
    if (side === 'shots'){ if (shots.typing()) return; D = read(); B = plan(D); ctx = null; pdf.disabled = !D.scenes.length; return shots.render(D, B); }
    if (side === 'sheets'){ if (calls.typing()) return; D = read(); B = plan(D); ctx = null; pdf.disabled = !B.days.some(d => d.scenes.length); return calls.render(D, B); }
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
    sheet.innerHTML = headHtml() + (chosen[list] === null ? '<h1>' + EMPTY[list] + '</h1>' : SHEETS[list](chosen[list]));
    const input = sheet.querySelector('input'); if (input){ input.focus({preventScroll:true}); if (adding?.[0] === '@') input.select(); }
    pdf.disabled = !D.sets.length;
  }
  function choose(key){ if (side !== 'breakdown') return; chosen[list] = key; adding = null; render(); view.scrollTop = 0; rows.querySelector('.on')?.scrollIntoView({block:'nearest'}); }
  function toScript(idx){ const s = D.scenes.find(x => x.idx === idx); if (!s) return; leave(); MW.jumpTo(s.b); }
  listTabs.forEach((b, i) => {
    b.onclick = () => { list = b.dataset.list; adding = null; rows.scrollTop = 0; render(); view.scrollTop = 0; rows.querySelector('.on')?.scrollIntoView({block:'nearest'}); };
    b.onkeydown = e => { const d = {ArrowRight:1, ArrowLeft:-1}[e.key]; if (!d) return; e.preventDefault(); const n = listTabs[(i + d + listTabs.length) % listTabs.length]; n.click(); n.focus(); };
  });
  rows.onclick = e => { if (side === 'schedule') return pickRow(e); if (side === 'shots') return shots.pick(e); if (side === 'sheets') return calls.pick(e); const b = e.target.closest('.mk-row'); if (b){ choose(b.dataset.key); rows.querySelector('.on')?.focus({preventScroll:true}); } };
  rows.onkeydown = e => {
    if (side === 'schedule') return; if (side === 'shots') return shots.rowKey(e); if (side === 'sheets') return calls.rowKey(e);
    const d = {ArrowDown:1, ArrowUp:-1}[e.key]; if (!d) return; e.preventDefault();
    const cur = rows.querySelector('.on'), n = cur && (d > 0 ? cur.nextElementSibling : cur.previousElementSibling); if (!n) return;
    choose(n.dataset.key); rows.querySelector('.on').focus({preventScroll:true});
  };
  sheet.addEventListener('mousedown', e => { if (sheet.querySelector('input') && e.target.closest('button')) e.preventDefault(); });
  sheet.onclick = e => {
    if (e.target.closest('[data-head]')){ keep(); calls.done(true); shots.done(true); return openHead(); }
    if (side === 'schedule') return clickBoard(e); if (side === 'shots') return shots.click(e); if (side === 'sheets') return calls.click(e);
    const t = e.target, cat = t.closest('[data-cat]')?.dataset.cat, key = t.closest('[data-key]')?.dataset.key;
    const tr = t.closest('tr[data-scene]'); if (tr) return toScript(+tr.dataset.scene);
    if (t.closest('[data-add],[data-more]')){ keep(); adding = t.dataset.more || cat; render(); return; }
    if (!key) return;
    keep();
    if (t.closest('.mk-x')) removeItem(ctx, cat, key);
    else { tick(ctx.set, cat, key); if (t.closest('.mk-tick')) [...sheet.querySelectorAll('[data-cat="' + cat + '"] [data-key]')].find(x => x.dataset.key === key)?.querySelector('.mk-tick').focus({preventScroll:true}); }
  };
  // save what is in the open + row
  function keep(){ const f = sheet.querySelector('input'), c = adding; if (!f || !c) return; const v = f.value; f.value = ''; adding = null; if (c[0] === '@') return about1(c, v); if (v.trim()) addItem(ctx, c, v); }
  function about1(k, v){
    v = v.replace(/\s+/g, ' ').trim(); const s = ctx.scenes[0], was = k === '@line' ? told(s, 'line') : ctx.one ? place(s) : setPlace(ctx.set); if (v === was) return;
    change(() => k === '@line' ? MW.setMeta(s.b, {line:v || null}) : ctx.one ? putPlace(s, v) : putSet(ctx.set, v)); MW.scheduleSave();
  }
  sheet.addEventListener('keydown', e => {
    if (e.target.tagName !== 'INPUT' || side !== 'breakdown') return;
    if (e.key === 'Enter' && !e.isComposing){ e.preventDefault(); const c = adding, had = e.target.value.trim(); keep(); if (had && c[0] !== '@') adding = c; render(); if (c[0] === '@') sheet.querySelector('[data-more="' + c + '"]')?.focus({preventScroll:true}); }
    else if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); const c = adding; e.target.value = ''; adding = null; render(); if (c?.[0] === '@') sheet.querySelector('[data-more="' + c + '"]')?.focus({preventScroll:true}); }
  });
  sheet.addEventListener('focusout', e => { if (e.target.tagName === 'INPUT' && adding) setTimeout(() => { const f = sheet.querySelector('input'); if (!f || !adding || document.activeElement === f || !document.hasFocus()) return; keep(); render(); }); });

  /* ================= the header: picture, company, crew ================= */
  const LEFTY = [['company', 'Company'], ['address', 'Address'], ['phone', 'Phone'], ['email', 'Email']], RIGHTY = [['director', 'Director'], ['producer', 'Producer'], ['ad', '1st AD'], ['version', 'Version'], ['note', 'Note']];
  const head = () => { const h = MW.state.extra?.makerHead; return h && typeof h === 'object' ? h : {}; };
  const words = (h, k) => typeof h[k] === 'string' ? h[k].trim() : '';
  const picOk = h => h.pic && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(h.pic.src) && h.pic.w > 0 && h.pic.h > 0 ? h.pic : null;
  const film = () => MW.state.name || 'Untitled';
  function headHtml(ask){
    const h = head(), pic = picOk(h), l = LEFTY.filter(([k]) => words(h, k)), r = RIGHTY.filter(([k]) => words(h, k));
    if (!pic && !l.length && !r.length) return ask ? '<div class="mk-film">' + esc(film()) + '</div><button type="button" class="mk-letter none" data-head>Add picture, company and crew</button>' : '';
    return '<button type="button" class="mk-letter" data-head title="Edit header" aria-label="Edit header">' + (pic ? '<img src="' + pic.src + '" alt="">' : '') + '<span class="co"><span class="film">' + esc(film()) + '</span>' + l.map(([k]) => '<span class="' + k + '">' + esc(words(h, k)) + '</span>').join('') + '</span><span class="cr">' + r.map(([k, n]) => '<span>' + n + '</span><span>' + esc(words(h, k)) + '</span>').join('') + '</span></button>';
  }
  const form = document.createElement('dialog'); form.id = 'mk-head'; form.setAttribute('aria-labelledby', 'mk-head-t');
  const field = ([k, n]) => '<label>' + n + '<input name="' + k + '" maxlength="' + (k === 'address' ? 140 : 90) + '" autocomplete="off" spellcheck="false"></label>';
  form.innerHTML = '<form method="dialog"><h2 id="mk-head-t">Header</h2><div class="pic"><button type="button" data-pic></button><button type="button" data-nopic>Remove</button><input type="file" accept="image/*" hidden></div><div class="cols"><div>' + LEFTY.map(field).join('') + '</div><div>' + RIGHTY.map(field).join('') + '</div></div><div class="end"><button type="button" data-cancel>Cancel</button><button type="submit">Done</button></div></form>';
  document.body.append(form);
  let newPic = null; const picBtn = form.querySelector('[data-pic]'), file = form.querySelector('[type=file]');
  function showPic(){ picBtn.innerHTML = newPic ? '<img src="' + newPic.src + '" alt="">' : 'Add a picture or logo'; picBtn.setAttribute('aria-label', newPic ? 'Change picture' : 'Add a picture or logo'); form.querySelector('[data-nopic]').hidden = !newPic; }
  function openHead(){ const h = head(); newPic = picOk(h); form.querySelectorAll('[name]').forEach(f => { f.value = words(h, f.name); }); showPic(); form.showModal(); form.querySelector('[name=company]').focus(); }
  // kept small, on white, so it saves with the script and prints cleanly
  async function shrink(f, max, q){
    const url = URL.createObjectURL(f), img = new Image();
    try {
      img.src = url; await img.decode(); if (!img.naturalWidth) throw Error('no size'); const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      return {src:c.toDataURL('image/jpeg', q), w:c.width, h:c.height};
    } finally { URL.revokeObjectURL(url); }
  }
  async function takePic(f){ if (f) try { newPic = await shrink(f, 720, .88); showPic(); } catch { MW.toast('That picture could not be opened. Try a JPG or PNG.', 4000); } }
  picBtn.onclick = () => file.click(); file.onchange = () => { takePic(file.files[0]); file.value = ''; };
  form.querySelector('[data-nopic]').onclick = () => { newPic = null; showPic(); picBtn.focus(); };
  form.querySelector('[data-cancel]').onclick = () => form.close('no');
  form.addEventListener('dragover', e => { e.preventDefault(); e.stopPropagation(); }); form.addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); takePic(e.dataTransfer.files[0]); });
  form.addEventListener('keydown', e => e.stopPropagation());
  form.querySelector('form').onsubmit = () => {
    const h = {}; form.querySelectorAll('[name]').forEach(f => { const v = f.value.replace(/\s+/g, ' ').trim(); if (v) h[f.name] = v; }); if (newPic) h.pic = newPic;
    const ex = MW.state.extra || (MW.state.extra = {}); if (Object.keys(h).length) ex.makerHead = h; else delete ex.makerHead;
    MW.scheduleSave(); render();
  };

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
  const nextWorkday = v => { const d = new Date(v + 'T12:00'); let n = 0; do d.setDate(d.getDate() + 1); while (++n < 800 && (!week().includes(d.getDay()) || iso(d) in daysOff())); return iso(d); };
  const off = () => { const v = MW.state.extra?.makerOff; return v && typeof v === 'object' ? v : {}; };
  const week = () => { const w = Array.isArray(off().week) ? off().week.filter(n => n >= 0 && n < 7) : []; return w.length ? w : [1, 2, 3, 4, 5]; };
  const daysOff = () => { const v = off().days; return v && typeof v === 'object' ? v : {}; };
  const say = v => new Date(v + 'T12:00').toLocaleDateString('en-US', {weekday:'short', month:'short', day:'numeric'}) + (Math.abs(new Date(v + 'T12:00') - Date.now()) < 300 * 864e5 ? '' : ', ' + v.slice(0, 4));
  /* A day holds its strips and banners in order. A banner is {ban:true, t:text, m:minutes}. */
  const bans = v => Array.isArray(v) ? v.filter(x => Array.isArray(x)).map(([t, m]) => ({ban:true, t:String(t || '').slice(0, 80), m:+m > 0 ? +m : 0})) : [];
  const newDay = (id, own = '') => ({id, own, call:null, items:[], get scenes(){ return this.items.filter(x => !x.ban); }});
  const mins = x => x.ban ? x.m : Math.max(0, +MW.getMeta(x.b).mins || 0);
  const time = L => L.reduce((n, x) => n + mins(x), 0), hm = m => Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0');
  // "1:30", "90", "1.5", "1h 30m", "45m": small whole numbers are hours, the rest minutes
  function readTime(v){
    v = String(v).trim().toLowerCase(); let m; if (!v) return 0;
    if (m = v.match(/^(\d*):(\d{1,2})$/)) return (+m[1] || 0) * 60 + +m[2];
    if (m = v.match(/^(?:(\d*\.?\d+)\s*h[a-z]*\.?)?\s*(?:(\d+)\s*m?[a-z]*\.?)?$/)) if (/[hm]/.test(v)) return Math.round((+m[1] || 0) * 60) + (+m[2] || 0);
    const n = Number(v); if (!Number.isFinite(n) || n < 0) return null;
    return Math.round(n <= 12 ? n * 60 : n);
  }
  // a call time: "7", "7:30", "6pm", "18:00", "0645". A bare hour is the morning, 12 is noon
  function readClock(v){
    const m = String(v).trim().toLowerCase().replace(/\./g, ':').match(/^(\d{1,2})(?::?(\d\d))?\s*(?:([ap]):?(?:m:?)?)?$/); if (!m) return null;
    let h = +m[1]; const n = +(m[2] || 0); if (n > 59 || h > 23 || m[3] && (h > 12 || !h)) return null;
    if (m[3]) h = h % 12 + (m[3] === 'p' ? 12 : 0); return h * 60 + n;
  }
  const oclock = t => { t %= 1440; const h = Math.floor(t / 60); return (h % 12 || 12) + ':' + String(t % 60).padStart(2, '0') + (h < 12 ? ' AM' : ' PM'); };
  // when each strip starts. After a scene with no shoot time nobody can say, so it says nothing
  function clock(d, L = d.items){
    const at = new Map(); let t = d.call;
    L.forEach(x => { at.set(x, t); if (t !== null) t = x.ban || mins(x) ? t + mins(x) : null; });
    const need = L.filter(x => !x.ban && !mins(x)).length, any = L.some(x => !x.ban);
    return {at, need, wrap:any && t !== null ? t : null, open:d.call !== null && any && need > 0};
  }
  const wrapSay = c => c.wrap !== null ? 'Wrap <b>' + oclock(c.wrap) + '</b>' : c.open ? (c.need === 1 ? '1 scene needs' : c.need + ' scenes need') + ' a time' : '';
  // the days between two shoot days
  function between(a, b){
    if (!a?.date || !b.date || b.date <= a.date) return null; const L = [], d = new Date(a.date + 'T12:00');
    for (d.setDate(d.getDate() + 1); iso(d) < b.date && L.length < 400; d.setDate(d.getDate() + 1)) L.push(iso(d)); if (!L.length) return null;
    const names = daysOff(), one = v => say(v) + (names[v] ? ', ' + names[v] : '');
    return {n:plural(L.length, 'day') + ' off', list:L.length > 4 ? [say(L[0]) + ' to ' + say(L[L.length - 1]), ...new Set(L.map(v => names[v]).filter(Boolean))] : L.map(one)};
  }
  function plan(D){
    const days = new Map(), bone = [], groups = new Map();
    Object.keys(local()).forEach(k => { const id = +k; if (Number.isFinite(id)) days.set(id, newDay(id)); });
    D.scenes.forEach(s => { const v = spot(s); if (!v){ bone.push(s); return; } if (!days.has(v.d)) days.set(v.d, newDay(v.d)); (groups.get(v.d) || groups.set(v.d, []).get(v.d)).push(s); });
    const list = [...days.values()].sort((a, b) => a.id - b.id); if (!list.length) list.push(newDay(1));
    let prev = '';
    list.forEach(d => {
      const L = (groups.get(d.id) || []).sort((a, b) => (spot(a).o || 0) - (spot(b).o || 0) || a.idx - b.idx), kept = local()[d.id];
      const own = L.length ? L.map(s => spot(s).date).find(isDate) : kept && typeof kept === 'object' ? kept.date : kept;
      d.items = L.length ? L.flatMap(s => [...bans(spot(s).z), s, ...bans(spot(s).a)]) : bans(kept?.b);
      const call = L.length ? L.map(s => spot(s).call).find(Number.isFinite) : kept?.call; d.call = Number.isFinite(call) ? call : null;
      d.own = isDate(own) ? own : ''; d.date = d.own || (prev ? nextWorkday(prev) : ''); prev = d.date;
    });
    return {days:list, bone};
  }
  // write a day's order (and its own date, on the first strip) back to the headings
  function store(day){
    const L = day.scenes, pack = b => [b.t, b.m];
    if (L.length) delete local()[day.id]; // only days without scenes need remembering
    else local()[day.id] = day.items.length || day.call !== null ? {date:day.own || '', b:day.items.map(pack), ...(day.call !== null && {call:day.call})} : day.own || '';
    L.forEach((s, i) => {
      const at = day.items.indexOf(s), rest = day.items.slice(at + 1), stop = rest.findIndex(x => !x.ban), a = (stop < 0 ? rest : rest.slice(0, stop)).map(pack), z = i ? [] : day.items.slice(0, at).map(pack);
      const v = {d:day.id, o:i}; if (!i && day.own) v.date = day.own; if (!i && day.call !== null) v.call = day.call; if (z.length) v.z = z; if (a.length) v.a = a;
      if (JSON.stringify(MW.getMeta(s.b).shoot) !== JSON.stringify(v)) MW.setMeta(s.b, {shoot:v});
    });
  }
  const fresh = days => Math.floor(Math.max(0, ...days.map(d => d.id), ...calls.ids())) + 1; // never the number of a removed day that has a call sheet
  // to: {day:id | 'new' | 'bone', at: place among that day's other strips}. A banner dropped in the Boneyard is gone.
  function moveStrips(moving, to){
    const set = new Set(moving), P = B;
    if (to.day === 'bone' && moving.every(s => !s.ban && !spot(s))) return;
    change(() => {
      P.days.forEach(d => { d.items = d.items.filter(s => !set.has(s)); });
      if (to.day === 'bone') moving.forEach(s => s.ban || MW.setMeta(s.b, {shoot:null}));
      else {
        const target = to.day === 'new' ? newDay(fresh(P.days)) : P.days.find(d => d.id === to.day);
        if (to.day === 'new') P.days.push(target);
        target.items.splice(Math.min(to.at ?? 1e9, target.items.length), 0, ...moving);
      }
      P.days.forEach(store);
    });
    MW.scheduleSave();
  }
  function dropDay(id){
    const d = B.days.find(x => x.id === id); if (!d) return; const no = B.days.indexOf(d) + 1, n = d.scenes.length;
    change(() => { delete local()[id]; d.scenes.forEach(s => MW.setMeta(s.b, {shoot:null})); B.days.filter(x => x !== d).forEach(store); });
    MW.scheduleSave();
    MW.toast('Day ' + no + ' removed.' + (n ? ' ' + plural(n, 'scene') + (n === 1 ? ' is' : ' are') + ' back in the Boneyard.' : ''), 9000, {label:'Undo', run:() => MW.maker.undo()}); // any other change takes the button away
  }
  function setDate(id, v){ const d = B.days.find(x => x.id === id); if (!d) return; change(() => { d.own = isDate(v) ? v : ''; B.days.forEach(store); }); MW.scheduleSave(); }
  /* ---------- days away ---------- */
  const away = () => { const ex = MW.state.extra || (MW.state.extra = {}); return ex.makerAway && typeof ex.makerAway === 'object' ? ex.makerAway : {}; };
  const isAway = (key, date) => !!date && Array.isArray(away()[key]) && away()[key].includes(date);
  const clash = d => [...new Set(d.scenes.flatMap(s => s.people))].filter(k => isAway(k, d.date));
  // day out of days: who works which shooting days, read straight off the board
  function dood(D, P){
    const days = P.days.map((d, i) => ({id:d.id, date:d.date, scenes:d.scenes, n:i + 1})).filter(d => d.scenes.length);
    const monday = v => { const d = new Date(v + 'T12:00'); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return iso(d); };
    days.forEach((d, i) => { d.wk = i > 0 && (d.date && days[i - 1].date ? monday(d.date) !== monday(days[i - 1].date) : i % week().length === 0); });
    const rows = D.cast.map(c => {
      const on = days.map(d => d.scenes.filter(s => s.people.includes(c.key))), a = on.findIndex(L => L.length), z = on.findLastIndex(L => L.length);
      const cells = on.map((L, i) => {
        const out = isAway(c.key, days[i].date), run = a >= 0 && i >= a && i <= z;
        if (!run) return out ? {t:'', away:true} : null;
        return {t:L.length ? (i === a ? 'S' : '') + 'W' + (i === z ? 'F' : '') : 'H', scenes:L.length ? L : null, date:days[i].date, away:out};
      });
      const work = on.filter(L => L.length).length, hold = cells.filter(x => x?.t === 'H').length;
      return {...c, cells, work, hold, total:work + hold, first:a < 0 ? 1e9 : a};
    }).sort((a, b) => a.first - b.first || b.work - a.work || a.id - b.id);
    const add = k => rows.reduce((n, r) => n + r[k], 0);
    return {days, rows, set:days.map(d => new Set(d.scenes.flatMap(s => s.people)).size), facts:[[rows.length, 'cast'], word1(days.length, 'day'), [add('work'), 'work'], [add('hold'), 'hold']]};
  }
  const dayDate = d => { if (!d.date) return ['', '']; const at = new Date(d.date + 'T12:00'); return [at.toLocaleDateString('en-US', {weekday:'short'}), (at.getMonth() + 1) + '/' + at.getDate()]; };
  function doodHtml(){
    const O = dood(D, B); if (!O.days.length) return '<h1>No scenes scheduled yet</h1>';
    const w = O.days.length > 12 ? 39 : O.days.length > 7 ? 42 : 66;
    const cell = (c, d) => { const k = d.wk ? ' class="wk"' : ''; if (!c) return '<td' + k + '></td>';
      const say = [c.scenes && (c.scenes.length === 1 ? 'Scene ' : 'Scenes ') + c.scenes.map(s => s.label).join(', '), c.away && 'Away'].filter(Boolean).join(' · ');
      return '<td' + k + '><div class="' + (c.scenes ? (c.away ? 'w x' : 'w') + (c.t.length > 1 ? ' sf' : '') : c.away ? 'a' : 'h') + '"' + (say ? ' title="' + esc(say) + '"' : '') + (c.away && !c.t ? ' aria-label="Away"' : '') + '>' + c.t + '</div></td>'; };
    return '<div class="mk-top"><h1>Day Out of Days</h1>' + facts(O.facts) + '</div><div class="mk-dood" tabindex="0" role="region" aria-label="Day out of days"><table style="min-width:' + (345 + O.days.reduce((n, d) => n + w, 0)) + 'px"><colgroup><col>' + O.days.map(d => '<col style="width:' + w + 'px">').join('') + '<col class="n first"><col class="n"><col class="n"></colgroup><thead><tr><th scope="col">Cast</th>' +
      O.days.map(d => { const [a, b] = dayDate(d); return '<th scope="col"' + (d.wk ? ' class="wk"' : '') + '><button type="button" data-goday="' + d.id + '" aria-label="Day ' + d.n + (d.date ? ', ' + esc(say(d.date)) : '') + '"><b>' + d.n + '</b>' + (a ? a + '<br>' + b : '') + '</button></th>'; }).join('') + '<th scope="col">Work</th><th scope="col">Hold</th><th scope="col">Total</th></tr></thead><tbody>' +
      O.rows.map(r => '<tr data-who="' + esc(r.key) + '"' + (r.key === who ? ' class="on"' : '') + '><th scope="row"><i>' + esc(r.id) + '</i><span>' + esc(r.name) + '</span></th>' + r.cells.map((c, i) => cell(c, O.days[i])).join('') + [r.work, r.hold, r.total].map(n => '<td class="n' + (n ? '' : ' z') + '">' + n + '</td>').join('') + '</tr>').join('') +
      '</tbody><tfoot><tr><th scope="row"><i></i><span>On set</span></th>' + O.set.map((n, i) => '<td' + (O.days[i].wk ? ' class="wk"' : '') + '>' + n + '</td>').join('') + '<td></td><td></td><td></td></tr></tfoot></table></div>';
  }
  const keyOf = x => x.ban ? 'b' + B.days.findIndex(d => d.items.includes(x)) + '.' + B.days.find(d => d.items.includes(x))?.items.indexOf(x) : String(x.idx);
  const itemAt = k => { if (k[0] !== 'b') return D.scenes.find(s => s.idx === +k); const [d, i] = k.slice(1).split('.'); return B.days[+d]?.items[+i]; };
  const banner = x => '<div class="mk-ban" data-strip="' + keyOf(x) + '" tabindex="0" role="button" aria-label="Banner, ' + esc(x.t || 'Note') + '"><button type="button" class="pt' + (x.t ? '' : ' no') + '" data-text tabindex="-1">' + esc(x.t || 'Note') + '</button><i></i><button type="button" class="mk-x" data-unban aria-label="Remove ' + esc(x.t || 'banner') + '" title="Remove" tabindex="-1">×</button><button type="button" class="pt r' + (x.m ? '' : ' no') + '" data-mins aria-label="Length" title="Length" tabindex="-1">' + (x.m ? hm(x.m) : 'Time') + '</button></div>';
  /* Cast as numbers: the same number a person has on the day out of days and the call sheets */
  const castNo = (D, k) => D.cast.find(c => c.key === k)?.id ?? '';
  const onBoard = (D, B) => { const L = new Set(B.days.flatMap(d => d.scenes.flatMap(s => s.people))); return D.cast.filter(c => L.has(c.key)).sort((a, b) => a.id - b.id); };
  const castKey = () => { const L = look.nums ? onBoard(D, B) : []; return L.length ? '<div class="mk-key">' + L.map(c => '<span><b>' + c.id + '</b>' + esc(c.name) + '</span>').join('') + '</div>' : ''; };
  const strip = (s, d, cls = '', at = null) => {
    if (s.ban) return banner(s);
    const out = d ? s.people.filter(k => isAway(k, d.date)) : [], m = mins(s);
    return '<div class="mk-strip ' + tone(s) + (picked.has(s.idx) ? ' picked' : '') + (out.length ? ' bad' : '') + cls + '" data-strip="' + s.idx + '" tabindex="0" role="button" aria-pressed="' + picked.has(s.idx) + '" aria-label="Scene ' + esc(s.label) + ', ' + esc(s.home.name) + (out.length ? ', ' + esc(out.map(title).join(', ')) + ' away' : '') + '"><b>' + esc(s.label) + '</b><span>' + s.ie + '</span><b>' + esc(s.home.name) + '</b><span>' + (TIME[s.dn] || '') + '</span><span' + (look.nums && s.people.length ? ' title="' + esc(s.people.map(title).join(', ')) + '"' : '') + '>' + s.people.map(k => { const n = look.nums ? castNo(D, k) : esc(title(k)); return out.includes(k) ? '<em>' + n + ' away</em>' : n; }).join(look.nums ? '\u2002' : ', ') + '</span><span class="r">' + f8(s.e8) + '</span><button type="button" class="pt r' + (m ? '' : ' no') + '" data-mins aria-label="Shoot time" title="Shoot time" tabindex="-1">' + (m ? hm(m) : 'Time') + '</button>' + more(s, at) + '</div>';
  };
  const more = (s, at) => { const l = told(s, 'line'), p = place(s); return '<button type="button" class="pt ds' + (l ? '' : ' no') + '" data-desc tabindex="-1">' + esc(l || 'Description') + '</button><button type="button" class="pt lc' + (p ? '' : ' no') + '" data-loc tabindex="-1">' + esc(p || 'Location') + '</button><span class="pt ck">' + (at === null ? '' : oclock(at)) + '</span>'; };
  function boardHtml(){
    const out = drag ? new Set(drag.scenes) : null, gap = drag ? '<div class="mk-gap" style="height:' + drag.height + 'px"></div>' : '';
    return '<button type="button" class="mk-offbtn" data-off aria-haspopup="dialog">Days off</button><div class="mk-cols" aria-hidden="true"><span>Scene</span><span>I/E</span><span>Set</span><span>D/N</span><span>Cast</span><span class="r">Pages</span><span class="r">Time</span></div>' + castKey() + B.days.map((d, i) => {
      const L = out ? d.items.filter(s => !out.has(s)) : d.items, here = drag?.to && drag.to.day === d.id, ck = clock(d, L), cells = L.map(s => strip(s, d, '', ck.at.get(s))), gone = drag ? null : between(B.days[i - 1], d), all = here ? [...L, ...drag.scenes] : L, sc = all.filter(x => !x.ban), t = time(all), away1 = clash({scenes:sc, date:d.date}).length;
      if (here) cells.splice(Math.min(drag.to.at, cells.length), 0, gap);
      return (gone ? '<div class="mk-off"><b>' + gone.n + '</b>' + gone.list.map(x => '<span>' + esc(x) + '</span>').join('') + '</div>' : '') + '<section class="mk-day" data-day="' + d.id + '"><header><h2>Day ' + (i + 1) + '</h2><label class="mk-date' + (d.date ? '' : ' none') + '"><span>' + (d.date ? esc(say(d.date)) : 'Set date') + '</span><input type="date" value="' + d.date + '" aria-label="Date of day ' + (i + 1) + '"></label>' +
        '<button type="button" class="mk-addban" data-addban aria-haspopup="menu" aria-label="Add a banner to day ' + (i + 1) + '">Add banner</button>' +
        (B.days.length > 1 || d.items.length ? '<button type="button" class="mk-x" data-drop aria-label="Remove day ' + (i + 1) + '" title="Remove day">×</button>' : '') +
        '<i></i>' + (d.date in daysOff() ? '<span class="mk-warn">Day off</span>' : '') + (away1 ? '<span class="mk-warn">' + (away1 === 1 ? '1 person' : away1 + ' people') + ' away</span>' : '') + '<span>' + plural(sc.length, 'scene') + '</span><b>' + f8(sum(sc)) + '</b><b class="pt mk-tot">' + (t ? hm(t) : '') + '</b></header><div class="mk-call"><span>Call <button type="button" class="pt' + (d.call === null ? ' no' : '') + '" data-call aria-label="Call time, day ' + (i + 1) + '">' + (d.call === null ? 'Set time' : oclock(d.call)) + '</button></span><span class="pt">' + wrapSay(ck) + '</span></div><div class="mk-stack">' + (cells.join('') || '<div class="mk-gap empty"></div>') + '</div></section>';
    }).join('') + '<button type="button" class="mk-newday' + (drag?.to?.day === 'new' ? ' over' : '') + '" data-newday>Add day ' + (B.days.length + 1) + '</button>';
  }
  function dayRows(out = new Set()){
    return B.days.map((d, i) => {
      const here = drag?.to?.day === d.id, L = [...d.items.filter(s => !out.has(s)), ...(here ? drag.scenes : [])], sc = L.filter(x => !x.ban), t = time(L), off = clash({scenes:sc, date:d.date}).length;
      return '<button type="button" class="mk-row' + (here ? ' on' : '') + '" data-go="' + d.id + '"><u>' + two(i + 1) + '</u><b>' + (d.date ? esc(say(d.date)) : 'Day ' + (i + 1)) + '</b><i class="pt">' + plural(sc.length, 'scene') + (t ? '  ·  ' + hm(t) : '') + (off ? '  ·  <span class="mk-warn">' + off + ' away</span>' : '') + '</i><em>' + f8(sum(sc)) + '</em></button>';
    }).join('');
  }
  /* Typing on the board: a time or a banner's words. What is on screen is updated in place, so the
     click that leaves the box still lands on what was clicked. */
  let edit = null;
  function touch(fn){ busy = true; try { MW.commit(); fn(); MW.commit(); MW.refreshNow(); MW.scheduleSave(); } finally { busy = false; } }
  function patch(){
    const t = document.createElement('div');
    [[sheet, boardHtml()], ...(sched === 'days' ? [[rows, dayRows()]] : [])].forEach(([el, html]) => { t.innerHTML = html; const a = el.querySelectorAll('.pt'), b = t.querySelectorAll('.pt'); if (a.length === b.length) a.forEach((x, i) => { if (x.innerHTML !== b[i].innerHTML && !x.querySelector('input')) x.innerHTML = b[i].innerHTML; x.classList.toggle('no', b[i].classList.contains('no')); }); });
  }
  const PART = {mins:'Time', text:'Banner', desc:'Description', loc:'Location', call:'Call time'}, CELL = Object.keys(PART).map(k => '[data-' + k + ']').join(',');
  const cellKey = cell => cell.closest('[data-strip]')?.dataset.strip, spotOf = cell => cellKey(cell) !== undefined ? '[data-strip="' + cellKey(cell) + '"]' : '[data-day="' + cell.closest('[data-day]').dataset.day + '"]';
  const value = (x, k) => k === 'mins' ? (mins(x) ? hm(mins(x)) : '') : k === 'text' ? x.t : k === 'desc' ? told(x, 'line') : k === 'loc' ? place(x) : x.call === null ? '' : oclock(x.call);
  const blank = {mins:'Time', text:'Note', desc:'Description', loc:'Location', call:'Set time'};
  function type(cell){
    const part = Object.keys(PART).find(k => cell.hasAttribute('data-' + k)), spot = spotOf(cell); done(true);
    if (!cell.isConnected) cell = sheet.querySelector(spot + ' [data-' + part + ']');
    const x = cell && (part === 'call' ? B.days.find(d => d.id === +cell.closest('[data-day]').dataset.day) : itemAt(cellKey(cell))); if (!x) return;
    const words = part === 'text' || part === 'desc' || part === 'loc', was = value(x, part), f = document.createElement('input');
    f.value = was; f.maxLength = {text:80, desc:140, loc:90}[part] || 8; f.spellcheck = part === 'desc'; f.setAttribute('aria-label', part === 'mins' ? 'Time, as hours and minutes' : PART[part]); if (!words) f.placeholder = part === 'call' ? '7:00 AM' : '0:00';
    edit = {f, x, cell, part, words, was}; cell.textContent = ''; cell.append(f); f.focus({preventScroll:true}); f.select();
  }
  function done(save){
    if (!edit) return; const {f, x, cell, part, was} = edit; edit = null; let v = f.value.replace(/\s+/g, ' ').trim(); f.remove();
    if (save && v !== was){
      if (part === 'mins') v = readTime(v); else if (part === 'call' && v){ v = readClock(v); }
      if (v === null) MW.toast(part === 'call' ? 'Type a time like 7:00 AM' : 'Type a time like 1:30');
      else touch(() => {
        if (part === 'call'){ x.call = v === '' ? null : v; store(x); }
        else if (part === 'desc') MW.setMeta(x.b, {line:v || null});
        else if (part === 'loc') putPlace(x, v);
        else if (x.ban){ x[part === 'text' ? 't' : 'm'] = v; B.days.filter(d => d.items.includes(x)).forEach(store); }
        else MW.setMeta(x.b, {mins:v || null});
      });
    }
    cell.textContent = value(x, part) || blank[part];
    if (late){ late = false; render(); } else patch();
  }
  sheet.addEventListener('focusout', e => { if (edit && e.target === edit.f && document.hasFocus()) done(true); });
  sheet.addEventListener('keydown', e => {
    if (!edit || e.target !== edit.f) return; e.stopPropagation();
    const {part} = edit, at0 = spotOf(edit.cell), back = () => root.querySelector(at0 + (part === 'call' ? ' [data-call]' : ''))?.focus({preventScroll:true});
    if (e.key === 'Enter' && !e.isComposing){ e.preventDefault(); done(true); back(); }
    else if (e.key === 'Escape'){ e.preventDefault(); done(false); back(); }
    else if (e.key === 'Tab'){ // on to the next one
      const all = [...sheet.querySelectorAll('[data-' + part + ']')], at = all.indexOf(edit.cell), next = part === 'text' ? edit.cell.parentElement.querySelector('[data-mins]') : all[at + (e.shiftKey ? -1 : 1)];
      if (next){ e.preventDefault(); done(true); type(next); edit?.f.scrollIntoView({block:'nearest'}); }
    }
  }, true);
  /* Add banner */
  const kinds = document.createElement('div'); let banDay = null, banBtn = null;
  kinds.id = 'mk-kinds'; kinds.hidden = true; kinds.setAttribute('role', 'menu'); kinds.setAttribute('aria-label', 'Add a banner');
  kinds.innerHTML = ['Lunch', 'Company move', 'Note'].map(t => '<button type="button" role="menuitem">' + t + '</button>').join(''); document.body.append(kinds);
  const shutKinds = back => { if (kinds.hidden) return; kinds.hidden = true; if (back && banBtn?.isConnected) banBtn.focus({preventScroll:true}); };
  function openKinds(btn, day){
    if (!kinds.hidden && banDay === day) return shutKinds(true);
    banDay = day; banBtn = btn; kinds.hidden = false; const r = btn.getBoundingClientRect();
    kinds.style.left = r.left + 'px'; kinds.style.top = Math.min(r.bottom + 6, innerHeight - kinds.offsetHeight - 10) + 'px'; kinds.firstChild.focus({preventScroll:true});
  }
  kinds.onclick = e => {
    done(true);
    const b = e.target.closest('button'), d = B.days.find(x => x.id === banDay); if (!b || !d) return; shutKinds();
    const t = b.textContent, x = {ban:true, t:t === 'Note' ? '' : t, m:t === 'Lunch' ? 60 : 0}, i = d.items.findLastIndex(s => !s.ban && picked.has(s.idx)); // under the picked strip, or last
    d.items.splice(i < 0 ? d.items.length : i + 1, 0, x); const at = B.days.indexOf(d) + '.' + d.items.indexOf(x);
    change(() => B.days.forEach(store)); MW.scheduleSave();
    const el = sheet.querySelector('[data-strip="b' + at + '"]'); el?.scrollIntoView({block:'nearest'}); if (el) t === 'Lunch' ? el.focus({preventScroll:true}) : type(el.querySelector('[data-text]'));
  };
  kinds.onkeydown = e => {
    const L = [...kinds.children], i = L.indexOf(document.activeElement);
    if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); shutKinds(true); } else if (e.key === 'Tab') shutKinds(true);
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){ e.preventDefault(); L[(i + (e.key === 'ArrowDown' ? 1 : -1) + L.length) % L.length].focus(); }
  };
  document.addEventListener('pointerdown', e => { if (!kinds.contains(e.target) && !e.target.closest?.('[data-addban]')) shutKinds(); });
  /* the days someone is away: a month to click on, under their name */
  const cal = document.createElement('div'); let calWho = null, month = null, paintAway = null;
  cal.id = 'mk-cal'; cal.hidden = true; cal.setAttribute('role', 'dialog'); document.body.append(cal);
  const calRow = () => [...rows.children].find(b => b.dataset.cast === calWho);
  function drawCal(){
    const c = D.cast.find(x => x.key === calWho); if (!c) return shutCal();
    const [y, m] = month, n = new Date(y, m + 1, 0).getDate(), shoot = new Set(B.days.filter(d => d.scenes.length && d.date).map(d => d.date)), id = i => y + '-' + String(m + 1).padStart(2, '0') + '-' + String(i).padStart(2, '0');
    cal.setAttribute('aria-label', c.name + ', days away');
    cal.innerHTML = '<h3>' + esc(c.name) + ', days away</h3><div class="m"><button type="button" data-step="-1" aria-label="Month before">‹</button><b>' + new Date(y, m, 1).toLocaleDateString('en-US', {month:'long', year:'numeric'}) + '</b><button type="button" data-step="1" aria-label="Next month">›</button></div><div class="g">' + ['S','M','T','W','T','F','S'].map(x => '<i>' + x + '</i>').join('') + '<s></s>'.repeat(new Date(y, m, 1).getDay()) +
      Array.from({length:n}, (_, k) => { const v = id(k + 1), out = isAway(calWho, v); return '<button type="button" data-date="' + v + '" class="' + (shoot.has(v) ? 'shoot' : '') + '" aria-pressed="' + out + '" aria-label="' + esc(say(v)) + (shoot.has(v) ? ', shoot day' : '') + '">' + (k + 1) + '</button>'; }).join('') + '</div><div class="k"><span><u class="o"></u>Away</span><span><u></u>Shoot day</span></div>';
  }
  function placeCal(){ const r = calRow()?.getBoundingClientRect(); if (!r) return shutCal(); cal.style.left = r.left + 'px'; cal.style.top = Math.max(104, r.bottom + 6 + cal.offsetHeight > innerHeight - 8 ? r.top - 6 - cal.offsetHeight : r.bottom + 6) + 'px'; if (cal.getBoundingClientRect().bottom > innerHeight - 8){ cal.style.left = r.right + 8 + 'px'; cal.style.top = Math.max(104, innerHeight - 12 - cal.offsetHeight) + 'px'; } }
  function openCal(key){
    calWho = key; const v = (away()[key] || [])[0] || B.days.find(d => d.date)?.date || iso(new Date()); month = [+v.slice(0, 4), +v.slice(5, 7) - 1];
    drawCal(); cal.hidden = false; placeCal();
  }
  function shutCal(back){ if (cal.hidden) return; cal.hidden = true; if (back) calRow()?.focus({preventScroll:true}); }
  function setAway(v, out){
    const ex = MW.state.extra || (MW.state.extra = {}), L = new Set(away()[calWho] || []); if (L.has(v) === out) return; out ? L.add(v) : L.delete(v);
    const all = {...away()}; if (L.size) all[calWho] = [...L].sort(); else delete all[calWho]; MW.commit(); if (Object.keys(all).length) ex.makerAway = all; else delete ex.makerAway; MW.commit();
    MW.scheduleSave(); cal.querySelector('[data-date="' + v + '"]')?.setAttribute('aria-pressed', String(out)); render();
  }
  cal.addEventListener('pointerdown', e => { const b = e.target.closest('[data-date]'); if (!b || e.button) return; if (b.hasPointerCapture?.(e.pointerId)) b.releasePointerCapture(e.pointerId); paintAway = b.getAttribute('aria-pressed') !== 'true'; setAway(b.dataset.date, paintAway); });
  cal.addEventListener('pointerover', e => { const b = e.target.closest('[data-date]'); if (b && paintAway !== null && e.buttons) setAway(b.dataset.date, paintAway); });
  addEventListener('pointerup', () => { setTimeout(() => { paintAway = null; }); });
  cal.onclick = e => {
    const st = e.target.closest('[data-step]'), b = e.target.closest('[data-date]');
    if (st){ const d = new Date(month[0], month[1] + +st.dataset.step, 1); month = [d.getFullYear(), d.getMonth()]; drawCal(); cal.querySelector('[data-step="' + st.dataset.step + '"]').focus({preventScroll:true}); }
    else if (b && !e.detail) setAway(b.dataset.date, b.getAttribute('aria-pressed') !== 'true'); // keyboard
  };
  cal.onkeydown = e => {
    if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); return shutCal(true); }
    const step = {ArrowLeft:-1, ArrowRight:1, ArrowUp:-7, ArrowDown:7}[e.key], L = [...cal.querySelectorAll('[data-date]')], i = L.indexOf(document.activeElement); if (step && i >= 0){ e.preventDefault(); L[i + step]?.focus(); }
  };
  document.addEventListener('pointerdown', e => { if (!cal.contains(e.target) && !e.target.closest?.('[data-cast]')) shutCal(); });
  addEventListener('resize', () => { shutCal(); shutKinds(); shutOff(); }); view.addEventListener('scroll', () => shutKinds(), {passive:true}); rows.addEventListener('scroll', () => { if (!cal.hidden) placeCal(); }, {passive:true});
  /* ---------- days off: the weekdays you shoot, then holidays and travel by name ---------- */
  const offBox = document.createElement('div'); let offMonth = null, offBtn = null, paintOff = null;
  offBox.id = 'mk-off'; offBox.hidden = true; offBox.setAttribute('role', 'dialog'); offBox.setAttribute('aria-label', 'Days off'); document.body.append(offBox);
  // after undo, an open calendar shows the days as they are now and keeps the keyboard where it was
  function repaint(){
    for (const [box, draw, place] of [[offBox, drawOff, placeOff], [cal, drawCal, placeCal]]){
      if (box.hidden) continue; const a = box.contains(document.activeElement) && document.activeElement.dataset, at = a && ['date', 'wd', 'step'].find(k => k in a);
      draw(); place(); if (a) (at && box.querySelector('[data-' + at + '="' + a[at] + '"]') || box.querySelector('button'))?.focus({preventScroll:true});
    }
  }
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function saveOff(w, days){
    const ex = MW.state.extra || (MW.state.extra = {}), v = {}; if (String([...w].sort()) !== '1,2,3,4,5') v.week = [...w].sort(); if (Object.keys(days).length) v.days = days;
    MW.commit(); if (Object.keys(v).length) ex.makerOff = v; else delete ex.makerOff; MW.commit(); MW.scheduleSave(); render();
  }
  function drawOff(){
    const w = week(), days = daysOff(), L = Object.keys(days).filter(isDate).sort(); let grid = '<button type="button" class="ad" data-addoff>Add a day off</button>';
    if (offMonth){
      const [y, m] = offMonth, n = new Date(y, m + 1, 0).getDate(), shoot = new Set(B.days.filter(d => d.scenes.length && d.date).map(d => d.date)), id = i => y + '-' + String(m + 1).padStart(2, '0') + '-' + String(i).padStart(2, '0');
      grid = '<div class="m"><button type="button" data-step="-1" aria-label="Month before">‹</button><b>' + new Date(y, m, 1).toLocaleDateString('en-US', {month:'long', year:'numeric'}) + '</b><button type="button" data-step="1" aria-label="Next month">›</button></div><div class="g">' + ['S','M','T','W','T','F','S'].map(x => '<i>' + x + '</i>').join('') + '<s></s>'.repeat(new Date(y, m, 1).getDay()) +
        Array.from({length:n}, (_, k) => { const v = id(k + 1); return '<button type="button" data-date="' + v + '" class="' + (shoot.has(v) ? 'shoot' : '') + '" aria-pressed="' + (v in days) + '" aria-label="' + esc(say(v)) + (shoot.has(v) ? ', shoot day' : '') + '">' + (k + 1) + '</button>'; }).join('') + '</div><div class="k"><span><u class="o"></u>Day off</span><span><u></u>Shoot day</span></div>';
    }
    const top = offBox.querySelector('.rows')?.scrollTop || 0;
    offBox.innerHTML = '<h3>Shooting days</h3><div class="wk" role="group" aria-label="Shooting days">' + [1, 2, 3, 4, 5, 6, 0].map(n => '<button type="button" data-wd="' + n + '" aria-pressed="' + w.includes(n) + '" aria-label="' + DAYS[n] + '">' + DAYS[n][0] + '</button>').join('') + '</div><h3>Days off</h3>' +
      (L.length ? '<div class="rows">' + L.map(v => '<div class="rw" data-v="' + v + '"><span>' + esc(say(v)) + '</span><input maxlength="60" value="' + esc(typeof days[v] === 'string' ? days[v] : '') + '" placeholder="Name" aria-label="Name for ' + esc(say(v)) + '" autocomplete="off"><button type="button" data-nooff aria-label="Remove ' + esc(say(v)) + '" title="Remove">×</button></div>').join('') + '</div>' : '') + grid;
    const box = offBox.querySelector('.rows'); if (box) box.scrollTop = top;
  }
  function placeOff(){ const b = sheet.querySelector('[data-off]'); if (!b) return shutOff(); const r = b.getBoundingClientRect(); offBox.style.right = Math.max(12, innerWidth - r.right) + 'px'; offBox.style.top = Math.max(104, Math.min(r.bottom + 6, innerHeight - 10 - offBox.offsetHeight)) + 'px'; }
  function openOff(){ if (!offBox.hidden) return shutOff(true); offMonth = null; offBox.hidden = false; drawOff(); placeOff(); offBox.querySelector('button').focus({preventScroll:true}); }
  function shutOff(back){ if (offBox.hidden) return; keepNames(); offBox.hidden = true; if (back) sheet.querySelector('[data-off]')?.focus({preventScroll:true}); }
  function keepNames(){
    const days = {...daysOff()}; let diff = false; offBox.querySelectorAll('.rw').forEach(q => { const v = q.dataset.v, t = q.querySelector('input').value.replace(/\s+/g, ' ').trim(); if (v in days && days[v] !== t){ days[v] = t; diff = true; } }); if (diff) saveOff(week(), days);
  }
  function setOff(v, out){ keepNames(); const days = {...daysOff()}; if (v in days === out) return; if (out) days[v] = ''; else delete days[v]; saveOff(week(), days); drawOff(); placeOff(); }
  offBox.addEventListener('pointerdown', e => { const b = e.target.closest('[data-date]'); if (!b || e.button) return; if (b.hasPointerCapture?.(e.pointerId)) b.releasePointerCapture(e.pointerId); e.preventDefault(); paintOff = b.getAttribute('aria-pressed') !== 'true'; setOff(b.dataset.date, paintOff); });
  offBox.addEventListener('pointerover', e => { const b = e.target.closest('[data-date]'); if (b && paintOff !== null && e.buttons) setOff(b.dataset.date, paintOff); });
  addEventListener('pointerup', () => { setTimeout(() => { paintOff = null; }); });
  offBox.onclick = e => {
    const t = e.target, wd = t.closest('[data-wd]'), st = t.closest('[data-step]'), b = t.closest('[data-date]'), again = s => offBox.querySelector(s)?.focus({preventScroll:true});
    if (wd){ keepNames(); const n = +wd.dataset.wd, w = new Set(week()); w.has(n) ? w.delete(n) : w.add(n); if (w.size) saveOff(w, daysOff()); drawOff(); again('[data-wd="' + n + '"]'); }
    else if (t.closest('[data-addoff]')){ const v = B.days.find(d => d.date)?.date || iso(new Date()); offMonth = [+v.slice(0, 4), +v.slice(5, 7) - 1]; keepNames(); drawOff(); placeOff(); again('[data-step]'); }
    else if (t.closest('[data-nooff]')) setOff(t.closest('.rw').dataset.v, false);
    else if (st){ const d = new Date(offMonth[0], offMonth[1] + +st.dataset.step, 1); offMonth = [d.getFullYear(), d.getMonth()]; keepNames(); drawOff(); placeOff(); again('[data-step="' + st.dataset.step + '"]'); }
    else if (b && !e.detail){ setOff(b.dataset.date, b.getAttribute('aria-pressed') !== 'true'); again('[data-date="' + b.dataset.date + '"]'); } // keyboard
  };
  offBox.addEventListener('change', e => { if (e.target.tagName === 'INPUT') keepNames(); });
  offBox.onkeydown = e => {
    if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); return shutOff(true); }
    if (e.key === 'Enter' && e.target.tagName === 'INPUT'){ e.preventDefault(); keepNames(); return e.target.blur(); }
    const step = {ArrowLeft:-1, ArrowRight:1, ArrowUp:-7, ArrowDown:7}[e.key], L = [...offBox.querySelectorAll('[data-date]')], i = L.indexOf(document.activeElement); if (step && i >= 0){ e.preventDefault(); L[i + step]?.focus(); }
  };
  document.addEventListener('pointerdown', e => { if (!e.composedPath().includes(offBox) && !e.target.closest?.('[data-off]')) shutOff(); /* the path, because picking a day redraws the panel */ });
  addEventListener('resize', () => shutOff()); view.addEventListener('scroll', () => shutOff(), {passive:true});
  function renderBoard(){
    if (drag) return; if (edit){ late = true; return; }
    D = read(); B = plan(D); ctx = null; pdf.disabled = !D.scenes.length;
    [...picked].forEach(i => { if (!D.scenes.some(s => s.idx === i)) picked.delete(i); });
    if (!sched) sched = B.days.some(d => d.scenes.length) ? 'days' : 'bone';
    const held = document.activeElement?.closest?.('[data-strip]')?.dataset.strip, top = view.scrollTop, rtop = rows.scrollTop;
    paint();
    view.scrollTop = top; rows.scrollTop = rtop;
    if (held !== undefined) root.querySelector('[data-strip="' + held + '"]')?.focus({preventScroll:true});
  }
  const awayNote = r => { const hit = r.cells.filter(c => c?.away && c.scenes); return hit.length ? '  ·  <span class="mk-warn">away ' + (hit.length === 1 ? esc(new Date(hit[0].date + 'T12:00').toLocaleDateString('en-US', {month:'short', day:'numeric'})) : hit.length + ' days') + '</span>' : ''; };
  function paint(){
    const out = drag ? new Set(drag.scenes) : new Set();
    schedTabs.forEach(b => { const s = b.dataset.sched === sched; b.setAttribute('aria-selected', String(s)); b.tabIndex = s ? 0 : -1; b.classList.toggle('over', drag?.to?.day === 'bone'  && b.dataset.sched === 'bone'); });
    const bone = B.bone.filter(s => !out.has(s)), nBone = bone.length + (drag?.to?.day === 'bone' ? drag.scenes.filter(x => !x.ban).length : 0);
    schedTabs[1].textContent = 'Boneyard' + (nBone ? ' ' + nBone : '');
    if (sched === 'days') rows.innerHTML = dayRows(out);
    else if (sched === 'cast') rows.innerHTML = dood(D, B).rows.map((r, i) => '<button type="button" class="mk-row' + (r.key === who ? ' on' : '') + '" data-cast="' + esc(r.key) + '" aria-haspopup="dialog"><u>' + two(r.id) + '</u><b title="' + esc(r.name) + '">' + esc(r.name) + '</b><i>' + (r.total ? r.work + ' work' + (r.hold ? '  ·  ' + r.hold + ' hold' : '') : 'Not scheduled') + awayNote(r) + '</i><em>' + (r.total || '') + '</em></button>').join('');
    else rows.innerHTML = bone.map(s => '<div class="mk-row mk-bone ' + tone(s) + (picked.has(s.idx) ? ' picked' : '') + '" data-strip="' + s.idx + '" tabindex="0" role="button" aria-pressed="' + picked.has(s.idx) + '"><u>' + esc(two(s.label)) + '</u><b title="' + esc(s.home.name) + '">' + esc(s.home.name) + '</b><i>' + [s.ie, TIME[s.dn]].filter(Boolean).join('  ·  ') + '</i><em>' + f8(s.e8) + '</em></div>').join('');
    const total = D.scenes.length, done = D.scenes.filter(s => !B.bone.includes(s));
    count.textContent = plural(B.days.length, 'day') + '   ·   ' + (done.length === total ? total + ' sc   ·   ' + (MW.pages || 1) + ' pp' : done.length + ' of ' + total + ' sc   ·   ' + f8(sum(done)) + ' pp');
    pdf.title = what() + ' PDF  ⌘P';
    const across = sheet.querySelector('.mk-dood')?.scrollLeft;
    sheet.innerHTML = headHtml(true) + (total ? (sched === 'cast' ? doodHtml() : boardHtml()) : '<h1>No scenes yet</h1>');
    if (across) { const t = sheet.querySelector('.mk-dood'); if (t) t.scrollLeft = across; }
  }
  const named = () => { pdf.title = what() + ' PDF  ⌘P'; };
  const what = () => side === 'sheets' ? 'Call Sheet' : side === 'shots' ? (shots.boards() ? 'Storyboard' : 'Shot List') : side !== 'schedule' ? 'Breakdown' : sched === 'cast' ? 'Day Out of Days' : 'Schedule';
  function show(which){
    if (!on || side === which) return;
    keep(); done(true); calls.done(true); calls.forget(); shots.done(true); shots.forget(); shutCal(); shutKinds(); shutOff(); closePanel(); side = which; picked.clear(); anchor = null; sched = null;
    sideTabs.forEach(b => { const s = b.dataset.side === which; b.setAttribute('aria-selected', String(s)); b.tabIndex = s ? 0 : -1; });
    const board = which === 'schedule';
    root.querySelector('.mk-lists:not(.mk-sched)').hidden = which !== 'breakdown'; root.querySelector('.mk-sched').hidden = !board; root.querySelector('.mk-calls').hidden = which !== 'sheets'; root.classList.toggle('sheets', which === 'sheets'); root.querySelector('.mk-shots').hidden = which !== 'shots'; root.classList.toggle('shots', which === 'shots');
    root.classList.toggle('board', board); root.setAttribute('aria-label', sideTabs.find(b => b.dataset.side === which).textContent);
    rows.scrollTop = 0; render(); pdf.title = what() + ' PDF  ⌘P'; view.scrollTop = 0;
  }
  const arrows = (L, i, e) => { const d = {ArrowRight:1, ArrowLeft:-1}[e.key]; if (!d) return; e.preventDefault(); const n = L[(i + d + L.length) % L.length]; n.click(); n.focus(); };
  sideTabs.forEach((b, i) => { b.onclick = () => show(b.dataset.side); b.onkeydown = e => arrows(sideTabs, i, e); });
  schedTabs.forEach((b, i) => { b.onclick = () => { done(true); shutCal(); shutOff(); const flip = (sched === 'cast') !== (b.dataset.sched === 'cast'); sched = b.dataset.sched; rows.scrollTop = 0; paint(); if (flip) view.scrollTop = 0; }; b.onkeydown = e => arrows(schedTabs, i, e); });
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
  function goDay(id){ show('schedule'); sched = 'days'; paint(); sheet.querySelector('[data-day="' + id + '"]')?.scrollIntoView({block:'start'}); }
  function pickRow(e){
    if (ate) return; const st = e.target.closest('[data-strip]'); if (st) return select(+st.dataset.strip, e);
    const c = e.target.closest('[data-cast]');
    if (c){ const open = !cal.hidden && calWho === c.dataset.cast; who = open ? null : c.dataset.cast; const top = view.scrollTop, rtop = rows.scrollTop; paint(); view.scrollTop = top; rows.scrollTop = rtop; if (who) sheet.querySelector('tr.on')?.scrollIntoView({block:'nearest'}); [...rows.children].find(b => b.dataset.cast === c.dataset.cast)?.focus({preventScroll:true}); open ? shutCal() : openCal(c.dataset.cast); return; }
    const go = e.target.closest('[data-go]'); if (go) sheet.querySelector('[data-day="' + go.dataset.go + '"]')?.scrollIntoView({block:'start', behavior:matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth'});
  }
  function clickBoard(e){
    if (ate) return; const t = e.target; if (edit && !edit.cell.contains(t) && !t.closest(CELL)) done(true);
    const st = t.closest('[data-strip]'), day = +t.closest('[data-day]')?.dataset.day;
    const add = t.closest('[data-addban]'); if (add) return openKinds(add, day);
    if (t.closest('[data-off]')) return openOff(t); const cell = t.closest(CELL); if (cell && !(e.metaKey || e.ctrlKey || e.shiftKey)){ if (!cell.querySelector('input')) type(cell); return; }
    if (t.closest('[data-unban]')) return moveStrips([itemAt(st.dataset.strip)], {day:'bone'});
    if (st) return st.classList.contains('mk-ban') ? undefined : select(+st.dataset.strip, e);
    const jump = t.closest('[data-goday]'); if (jump){ sched = 'days'; paint(); sheet.querySelector('[data-day="' + jump.dataset.goday + '"]')?.scrollIntoView({block:'start'}); return; }
    if (t.closest('[data-drop]')) return dropDay(day);
    if (t.closest('[data-newday]')){
      change(() => { B.days.forEach(store); local()[fresh(B.days)] = ''; }); MW.scheduleSave(); view.scrollTop = view.scrollHeight; return;
    }
    if (t.closest('.mk-date')){ try { t.closest('.mk-date').querySelector('input').showPicker(); } catch {} return; }
    if (picked.size){ picked.clear(); const top = view.scrollTop; paint(); view.scrollTop = top; }
  }
  sheet.addEventListener('change', e => { if (e.target.type === 'date') setDate(+e.target.closest('[data-day]').dataset.day, e.target.value); });
  root.addEventListener('dblclick', e => { const st = side === 'schedule' && e.target.closest('[data-strip]'); if (st && !st.classList.contains('mk-ban') && !e.target.closest(CELL)) toScript(+st.dataset.strip); });
  root.addEventListener('keydown', e => {
    const st = side === 'schedule' && e.target.closest?.('[data-strip]'); if (!st || drag || edit) return;
    const s = itemAt(st.dataset.strip), idx = s.ban ? null : s.idx, v = s.ban ? {d:B.days.find(d => d.items.includes(s)).id} : spot(s);
    if (e.key === 'Enter'){ e.preventDefault(); s.ban ? type(st.querySelector('[data-text]')) : toScript(idx); }
    else if (e.key.toLowerCase() === 't' && !e.metaKey && !e.ctrlKey && !e.altKey && st.querySelector('[data-mins]')){ e.preventDefault(); type(st.querySelector('[data-mins]')); }
    else if (e.key === ' ' && !s.ban){ e.preventDefault(); select(idx, {metaKey:true}); }
    else if (e.key === 'Delete' || e.key === 'Backspace'){ e.preventDefault(); if (v){ const L = !s.ban && picked.has(idx) ? visible().filter(x => picked.has(x.idx)) : [s]; picked.clear(); moveStrips(L, {day:'bone'}); } }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){
      e.preventDefault(); const up = e.key === 'ArrowUp';
      if (!e.altKey){ const all = [...st.parentElement.closest('.mk-rows,.mk-sheet').querySelectorAll('[data-strip]')]; all[all.indexOf(st) + (up ? -1 : 1)]?.focus(); return; }
      if (!v) return moveStrips([s], {day:B.days[0].id});
      const i = B.days.findIndex(d => d.id === v.d), at = B.days[i].items.indexOf(s), to = up ? (at ? {day:v.d, at:at - 1} : B.days[i - 1] && {day:B.days[i - 1].id}) : at < B.days[i].items.length - 1 ? {day:v.d, at:at + 1} : B.days[i + 1] && {day:B.days[i + 1].id, at:0};
      if (to){ moveStrips([s], to); if (s.ban) root.querySelector('[data-strip="' + keyOf(s) + '"]')?.focus({preventScroll:true}); }
    }
  });
  /* ---------- dragging ---------- */
  let press = null;
  root.addEventListener('pointerdown', e => {
    ate = false; if (side !== 'schedule' || e.button || !e.isPrimary) return;
    const st = e.target.closest('[data-strip]'); if (!st || e.target.tagName === 'INPUT') return;
    press = {x:e.clientX, y:e.clientY, el:st, key:st.dataset.strip, id:e.pointerId};
  });
  function lift(e){
    done(true); const s = itemAt(press.key), many = !s.ban && picked.has(s.idx) && picked.size > 1;
    const L = many ? visible().filter(x => picked.has(x.idx)) : [s]; // boneyard strips stay picked even when the Days list is showing
    if (!L.includes(s)) L.push(s);
    const box = press.el.getBoundingClientRect(), sample = sheet.querySelector('.mk-day').getBoundingClientRect();
    const ghost = document.createElement('div'); ghost.className = 'mk-ghost'; ghost.style.width = sample.width + 'px'; ghost.classList.add('mk-size');
    ghost.innerHTML = strip(s, null, ' lift') + (L.length > 1 ? '<em>' + L.length + '</em>' : ''); document.body.append(ghost);
    ghost.querySelector('[data-strip]').removeAttribute('data-strip');
    const share = Math.min(.5, (press.x - box.left) / box.width);
    drag = {scenes:L, to:null, ghost, dx:share * sample.width, dy:15, height:Math.min(L.length, 4) * (look.room ? 37 : 30), x:e.clientX, y:e.clientY};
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
        to = {day:+el.dataset.day, at:[...el.querySelectorAll('.mk-strip,.mk-ban')].filter(q => { const r = q.getBoundingClientRect(); return r.top + r.height / 2 < y; }).length};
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
    if (narrow()){ MW.toast('Movie Maker needs a wider window'); return; }
    MW.actor?.leave(); MW.board.close(); MW.insights.close(); MW.closeModals();
    if (document.body.classList.contains('focus')) MW.ACTIONS.focus();
    document.activeElement?.blur?.();
    on = true; adding = null;
    document.body.classList.add('maker'); bend(); main.inert = true;
    root.hidden = tabs.hidden = pdf.hidden = disp.hidden = false;
    render(); view.scrollTop = 0;
    rows.querySelector('.on')?.focus({preventScroll:true});
  }
  function leave(){
    if (!on) return;
    drop(false); keep(); done(true); calls.done(true); calls.forget(); shots.done(true); shots.forget(); shutCal(); shutKinds(); shutOff(); on = false; adding = null;
    document.body.classList.remove('maker'); bend();
    root.hidden = tabs.hidden = pdf.hidden = disp.hidden = true; closePanel();
    main.inert = document.body.matches('.board-open,.ins-dash-on');
  }
  nameLogo();
  MW.on('document-view', v => { if (v !== 'script') leave(); });
  MW.on('palette', it => { if (on && (it.kind === 'scene' || !/^(file|movie maker)$/i.test(it.c.group) || /title page/i.test(it.c.label))) leave(); });
  MW.on('load', () => { chosen = {}; adding = null; picked.clear(); sched = null; who = null; edit = null; calls.reset(); shots.reset(); shutCal(); shutKinds(); shutOff(); drop(false); const f = sheet.querySelector('input'); if (f) f.value = ''; if (on) setTimeout(render); });
  MW.on('refresh', () => { if (on && !busy && !drag) queueMicrotask(render); });
  small.addEventListener('change', () => { if (small.matches) leave(); nameLogo(); });
  addEventListener('keydown', e => {
    if (!on) return;
    const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(); if (!mod) return;
    if (k === 'p'){ e.preventDefault(); e.stopPropagation(); makePdf(); }
    else if (k === 'z' && e.target.tagName !== 'INPUT'){ e.preventDefault(); e.stopPropagation(); MW.maker.undo(e.shiftKey); }
    else if (k === 'f') leave(); // Find and Focus belong to the script
  }, true);
  MW.addCommand('Movie Maker', enter, '', 'Movie Maker');
  MW.addCommand('Movie Writer', leave, '', 'Movie Maker');
  MW.addCommand('Breakdown PDF', () => makePdf('breakdown'), '', 'Movie Maker');
  MW.addCommand('Schedule PDF', () => makePdf('schedule'), '', 'Movie Maker');
  MW.addCommand('One-Line Schedule PDF', () => makePdf('oneline'), '', 'Movie Maker');
  MW.addCommand('Day Out of Days', () => { enter(); show('schedule'); schedTabs[2].click(); }, '', 'Movie Maker');
  MW.addCommand('Day Out of Days PDF', () => makePdf('dood'), '', 'Movie Maker');
  MW.addCommand('Production Header', () => { enter(); if (on) openHead(); }, '', 'Movie Maker');
  MW.addCommand('Shot List', () => { enter(); show('shots'); }, '', 'Movie Maker');
  MW.addCommand('Shot List PDF', () => makePdf('shotslist'), '', 'Movie Maker');
  MW.addCommand('Storyboard PDF', () => makePdf('shotsboards'), '', 'Movie Maker');
  MW.addCommand('Call Sheets', () => { enter(); show('sheets'); }, '', 'Movie Maker');
  MW.addCommand('Call Sheet PDF', () => { enter(); if (on){ show('sheets'); makePdf('sheets'); } }, '', 'Movie Maker');
  MW.addCommand('Schedule', () => { enter(); show('schedule'); }, '', 'Movie Maker');

  /* ================= printable breakdown ================= */
  let fonts = null;
  // how wide each letter is, from character 32 to 255, in thousandths of the type size
  const FACES = [
    ['F20', 'Regular', 80, '243 251 426 603 658 904 708 248 302 309 394 554 242 378 225 350 612 407 596 630 628 640 622 600 648 624 226 240 546 554 546 521 831 710 670 688 694 620 594 733 766 283 388 682 578 886 754 734 636 748 676 670 594 700 672 954 688 607 637 303 350 303 473 518 218 553 596 544 596 566 396 622 576 248 262 562 303 865 577 566 596 596 391 506 389 580 504 780 564 535 480 328 263 332 568 521 600 521 242 456 425 768 458 458 324 1304 670 278 1118 521 637 521 521 240 232 419 410 316 555 1117 344 912 506 278 948 521 480 607 243 252 542 613 540 612 263 490 296 817 409 454 554 378 539 328 463 554 367 402 218 586 559 230 231 240 406 478 792 866 918 518 710 710 710 710 710 710 974 688 620 620 620 620 283 283 283 283 707 754 734 734 734 734 734 540 750 700 700 700 700 607 650 590 553 553 553 553 553 553 914 544 566 566 566 566 242 242 242 302 566 577 566 566 566 566 566 554 586 580 580 580 580 535 590 535'],
    ['F21', 'Bold', 140, '226 282 480 616 680 939 784 261 333 336 473 588 277 393 270 381 644 428 635 665 656 675 660 626 671 659 270 278 578 588 578 534 828 726 684 718 720 634 614 759 770 308 402 717 578 918 782 760 652 773 696 692 616 724 704 968 717 668 670 337 381 337 484 553 264 566 608 547 608 576 396 628 592 267 288 580 329 896 593 576 607 607 412 527 416 595 520 788 588 563 496 384 268 384 612 534 652 534 277 519 498 894 520 520 378 1352 692 309 1127 534 670 534 534 263 262 480 478 353 592 1148 416 953 527 308 934 534 496 668 226 282 561 648 578 659 268 512 381 830 406 500 588 393 552 393 474 588 392 425 264 604 599 259 273 256 403 511 831 902 960 544 726 726 726 726 726 726 1040 718 634 634 634 634 308 308 308 308 749 782 760 760 760 760 760 576 776 724 724 724 724 668 680 627 566 566 566 566 566 566 914 547 576 576 576 576 264 264 264 384 576 593 576 576 576 576 576 588 612 595 595 595 595 563 604 563'],
    ['F22', 'SemiBold', 115, '234 268 455 610 670 923 750 255 320 324 437 573 260 386 250 368 630 418 618 649 644 659 643 614 660 643 250 261 563 573 563 528 829 719 678 704 708 628 604 747 768 296 396 701 578 903 770 748 645 762 687 682 606 714 690 962 704 640 654 322 368 322 479 536 243 560 603 546 603 572 396 626 585 258 276 572 317 882 586 571 602 602 402 518 404 588 513 784 577 550 489 358 266 360 592 528 628 528 260 490 465 837 492 492 354 1330 682 295 1123 528 654 528 528 252 248 452 447 336 576 1134 383 934 518 294 940 528 489 640 234 268 552 632 560 638 266 502 342 824 408 479 573 386 546 364 469 573 380 414 243 596 581 246 254 249 404 496 813 886 940 532 719 719 719 719 719 719 1010 704 628 628 628 628 296 296 296 296 730 770 748 748 748 748 748 560 764 714 714 714 714 640 667 610 560 560 560 560 560 560 914 546 572 572 572 572 254 254 254 346 571 586 571 571 571 571 571 573 600 588 588 588 588 550 598 550']
  ].map(([id, file, stem, w]) => ({id, file, stem, widths:w.split(' ').map(Number)}));
  const LETTERS = Object.fromEntries(FACES.map(f => [f.id, f.widths]));
  async function loadFonts(){
    return fonts || (fonts = await Promise.all(FACES.map(async ({id, file, stem, widths}) => {
            const u = new Uint8Array(await load('fonts/PublicSans-Print-' + file + '.ttf')); let data = ''; for (let i = 0; i < u.length; i += 8192) data += String.fromCharCode.apply(null, u.subarray(i, i + 8192));
      return {id, name:'PublicSans-' + file, data, stem, widths};
    })));
  }
  const PX = 0.75, L0 = 64, R0 = 752, END = 990;
  const span = (s, size, face = 'F20') => { let n = 0; for (const ch of String(s)) n += LETTERS[face][MW.pdfExport.winByte(ch) - 32]; return n * size / 1000; };
  const cut = (s, w, size, face) => { if (span(s, size, face) <= w) return s; while (s && span(s + '…', size, face) > w) s = s.slice(0, -1); return s.trimEnd() + '…'; };
  function wrap(text, w, size = 11, face = 'F20'){
    const out = [], over = s => span(s, size, face) > w; let line = '';
    String(text).split(' ').forEach(t => {
      while (t.length > 1 && over(t)){ if (line){ out.push(line); line = ''; } let n = t.length - 1; while (n > 1 && over(t.slice(0, n))) n--; out.push(t.slice(0, n)); t = t.slice(n); }
      if (line && over(line + ' ' + t)){ out.push(line); line = t; } else line = line ? line + ' ' + t : t;
    });
    out.push(line); return out;
  }
  const INK = {intd:'1 1 1', extd:'0.957 0.804 0.333', intn:'0.663 0.776 0.902', extn:'0.612 0.78 0.604', dusk:'0.945 0.671 0.545'};
  function layout(D, name, kind){
    const wide = kind === 'dood', L0 = 64, R0 = wide ? 992 : 752, tallPt = wide ? 612 : 792;
    const pages = [], dept = wide ? 'Day Out of Days' : kind === 'schedule' ? 'Shooting Schedule' : kind === 'oneline' ? 'One-Line Schedule' : kind.shots ? kind.title : 'Art Department'; let raw = '', y = 0, pics = [];
    const n2 = v => (v * PX).toFixed(2), ny = v => (tallPt - v * PX).toFixed(2);
    const text = (x, yy, s, size = 11, face = 'F20', o = {}) => {
      s = String(s); const P = MW.pdfExport.pdfString, wd = LETTERS[face], num = o.right && /\d/.test(s) && !/[a-z]/i.test(s); // figures in a column line up
      const w = num ? [...s].reduce((n, c) => n + (/\d/.test(c) ? wd[16] : span(c, 1000, face)), 0) * size / 1000 : span(s, size, face);
      const show = num ? '[' + [...s].map(c => { const k = /\d/.test(c) ? (wd[c.charCodeAt(0) - 32] - wd[16]) / 2 : 0; return k + ' ' + P(c) + ' ' + k; }).join(' ') + '] TJ' : P(s) + ' Tj';
      raw += (o.grey ? o.grey + ' g\n' : '') + 'BT /' + face + ' ' + n2(size) + ' Tf 1 0 0 1 ' + n2(o.right ? x - w : x) + ' ' + ny(yy) + ' Tm ' + show + ' ET\n' + (o.grey ? '0.07 g\n' : ''); return w;
    };
    const rule = (x1, x2, yy, dark) => { raw += (dark ? '0.07 G 1.1 w ' : '0.8 G 0.75 w ') + n2(x1) + ' ' + ny(yy) + ' m ' + n2(x2) + ' ' + ny(yy) + ' l S\n'; };
    const box = (x, yy, done) => { const a = x + .5, b = yy + .5; raw += '0.07 G 0.75 w ' + n2(a) + ' ' + ny(b + 9) + ' ' + n2(9) + ' ' + n2(9) + ' re S\n'; if (done) raw += n2(a + 2) + ' ' + ny(b + 2) + ' m ' + n2(a + 7) + ' ' + ny(b + 7) + ' l ' + n2(a + 7) + ' ' + ny(b + 2) + ' m ' + n2(a + 2) + ' ' + ny(b + 7) + ' l S\n'; };
    // a box with rounded corners, the same as on screen
    const round = (x, yy, w, h, r = 5) => {
      const c = r * .4477, p = (a, b) => n2(a) + ' ' + ny(b) + ' ', x2 = x + w, y2 = yy + h;
      return p(x + r, yy) + 'm ' + p(x2 - r, yy) + 'l ' + p(x2 - c, yy) + p(x2, yy + c) + p(x2, yy + r) + 'c ' + p(x2, y2 - r) + 'l ' + p(x2, y2 - c) + p(x2 - c, y2) + p(x2 - r, y2) + 'c ' + p(x + r, y2) + 'l ' + p(x + c, y2) + p(x, y2 - c) + p(x, y2 - r) + 'c ' + p(x, yy + r) + 'l ' + p(x, yy + c) + p(x + c, yy) + p(x + r, yy) + 'c h ';
    };
    const framed = (x, yy, w, h, before, line) => { raw = before + 'q ' + round(x, yy, w, h) + 'W n\n' + raw + 'Q\n' + line + ' ' + round(x, yy, w, h) + 'S\n'; };
    // the top of the first page: picture, the film, company and crew
    const letter = () => {
      const h = head(), pic = picOk(h), l = LEFTY.filter(([k]) => words(h, k)), r = RIGHTY.filter(([k]) => words(h, k));
      let x = L0, low = 64; if (pic){ const k = Math.min(150 / pic.w, 78 / pic.h), w = pic.w * k, t = pic.h * k; pics.push({x:x * PX, y:64 * PX, w:w * PX, h:t * PX, pw:pic.w, ph:pic.h, data:atob(pic.src.split(',')[1]), clip:round(x, 64, w, t, 3) + 'W n '}); x += w + 18; low += t; }
      const mid = r.length ? R0 - 62 - Math.min(wide ? 250 : 190, Math.max(...r.map(([k]) => span(words(h, k), 11, 'F22'))) + 1) : R0; let at = 80;
      wrap(name, mid - x - 16, 20, 'F21').forEach(q => { text(x, at, q, 20, 'F21'); at += 24; }); at -= 5;
      l.forEach(([k]) => { const f = k === 'company' ? 'F22' : 'F20'; wrap(words(h, k), mid - x - 16, 11, f).forEach(q => { text(x, at, q, 11, f); at += 15; }); }); low = Math.max(low, at - 11); at = 75;
      r.forEach(([k, n]) => { text(mid, at, n, 11, 'F20', {grey:'0.4'}); wrap(words(h, k), R0 - mid - 62, 11, 'F22').forEach(q => { text(mid + 62, at, q, 11, 'F22'); at += 15; }); });
      return Math.max(low, at - 11);
    };
    const start = (h, sumup) => {
      raw = '0.07 g\n'; const first = !pages.length;
      if (first) y = letter();
      else { text(L0, 69, cut(name, 460, 11, 'F22'), 11, 'F22'); text(R0, 69, dept, 11, 'F20', {right:1}); rule(L0, R0, 81, 1); y = 81; }
      const put = x => sumup.forEach(([b, t]) => { x += text(x, y, b, 12, 'F21'); if (t) x += text(x, y, ' ' + t, 12); x += 20; });
      if (kind === 'breakdown'){ y += 16; wrap(h, R0 - L0, 26, 'F21').forEach(l => { y += 30; text(L0, y, l, 26, 'F21'); }); y += 24; put(L0); y += 36; }
      else if (first){ y += 42; text(L0, y, h, 24, 'F21'); put(R0 + 20 - sumup.reduce((n, [b, t]) => n + span(b, 12, 'F21') + (t ? span(' ' + t, 12) : 0) + 20, 0)); y += 16; }
      else y += 20;
    };
    const finish = () => { text(R0, wide ? 773 : 1013, pages.length + 1, 10, 'F20', {right:1}); pages.push({items:[], raw, images:pics, size:wide ? [792, 612] : undefined}); raw = ''; pics = []; };
    const heads = (h, cols) => { cols.forEach(c => c[1] && text(c[0], y, c[1], 10.5, 'F22', {right:c[2]})); y += 9; rule(L0, R0, y, 1); };
    // rows of cells: [x, text, {width,right,face,size,grey}]; carries on to a new page when full
    function grid(h, sumup, cols, body, pitch, tickAt){
      heads(h, cols);
      body.forEach(r => {
        const cells = r.cells.map(c => ({...c, lines:c.w ? wrap(c.t, c.w, c.size || 11, c.face || 'F20') : [String(c.t)]}));
        const tall = pitch + (Math.max(...cells.map(c => c.lines.length)) - 1) * 14;
        if (y + tall > END){ finish(); start(h, sumup); heads(h, cols); }
        const base = y + pitch / 2 + 4;
        if (tickAt !== undefined) box(tickAt, base - 9, r.done);
        cells.forEach(c => c.lines.forEach((l, i) => l && text(c.x, base + i * 14, l, c.size || 11, c.face || 'F20', {right:c.right, grey:c.grey})));
        y += tall; rule(L0, R0, y);
      });
    }
    if (wide){
      const O = dood(D, plan(D)), mid = (x, yy, s, size, face, o) => text(x - span(s, size, face) / 2, yy, s, size, face, o);
      const ROW = 24, area = R0 - L0 - 200 - 168, per = Math.ceil(O.days.length / Math.ceil(O.days.length / 14)), w = Math.min(56, area / per), nx = [R0 - 140, R0 - 84, R0 - 28];
      const down = (x, a, b, ink) => { raw += ink + ' w ' + n2(x) + ' ' + ny(a) + ' m ' + n2(x) + ' ' + ny(b) + ' l S\n'; };
      for (let r = 0; r < O.rows.length;){
        let next = r;
        for (let c = 0; c < O.days.length; c += per){
          start('Day Out of Days', O.facts); const cols = O.days.slice(c, c + per), x0 = R0 - 168 - w * cols.length, X = i => x0 + w * i, top = y, body = top + 50;
          next = Math.min(O.rows.length, r + Math.max(1, Math.floor((740 - body) / ROW))); const last = next === O.rows.length, low = body + (next - r) * ROW, end = low + (last ? 26 : 0), before = raw; raw = '';
          O.rows.slice(r, next).forEach((q, j) => q.cells.slice(c, c + per).forEach((k, i) => { if (k?.scenes) raw += (k.t.length > 1 ? '0.765 0.839 0.925' : '0.875 0.91 0.953') + ' rg ' + n2(X(i)) + ' ' + ny(body + (j + 1) * ROW) + ' ' + n2(w) + ' ' + n2(ROW) + ' re f\n'; }));
          raw += '0.07 g\n';
          if (look.grid){ for (let j = 1; j < next - r; j++) rule(L0, R0, body + j * ROW); [...cols.map((d, i) => i), cols.length].forEach(i => down(X(i), top, end, '0.7 G 0.75')); [112, 56].forEach(v => down(R0 - v, top, end, '0.7 G 0.75')); }
          cols.forEach((d, i) => { if (i && d.wk) down(X(i), top, end, '0.07 G 1.1'); });
          rule(L0, R0, body, 1); if (last) rule(L0, R0, low, 1);
          framed(L0, top, R0 - L0, end - top, before, '0.07 G 1.1 w');
          text(L0 + 9, top + 29, 'Cast', 10.5, 'F22');
          cols.forEach((d, i) => { const x = X(i) + w / 2, [a, b] = dayDate(d); mid(x, top + (a ? 18 : 30), d.n, 13, 'F21'); if (a){ mid(x, top + 31, a, 9.5, 'F22'); mid(x, top + 42, b, 9.5, 'F22'); } });
          ['Work', 'Hold', 'Total'].forEach((t, i) => mid(nx[i], top + 29, t, 10.5, 'F22'));
          O.rows.slice(r, next).forEach((q, j) => {
            const at = body + j * ROW + 16; text(L0 + 9, at, q.id, 11, 'F20', {grey:'0.4'}); text(L0 + 34, at, cut(q.name, x0 - L0 - 42, 11, 'F22'), 11, 'F22');
            q.cells.slice(c, c + per).forEach((k, i) => { if (k?.t) mid(X(i) + w / 2, at, k.t, 11, k.t.length > 1 ? 'F21' : 'F20', k.scenes ? {} : {grey:'0.35'}); });
            [q.work, q.hold, q.total].forEach((n, i) => n && mid(nx[i], at, n, 11, i === 2 ? 'F21' : 'F20'));
          });
          if (last){ text(L0 + 34, low + 17, 'On set', 11, 'F22'); cols.forEach((d, i) => mid(X(i) + w / 2, low + 17, O.set[c + i], 11, 'F21')); }
          text(L0, 773, 'S start   W work   H hold   F finish', 10.5); finish();
        }
        r = next;
      }
      return pages;
    }
    // a picture in its frame, filling it or all of it showing, cut to the frame the same as on screen
    const still = (x, yy, w, h, s) => {
      const p = s.pic; if (p){ const k = Math[s.f ? 'min' : 'max'](w / p.w, h / p.h), a = p.w * k, b = p.h * k; pics.push({x:(x + (w - a) / 2) * PX, y:(yy + (h - b) / 2) * PX, w:a * PX, h:b * PX, pw:p.w, ph:p.h, data:atob(p.src.split(',')[1]), clip:round(x, yy, w, h, 3) + 'W n '}); }
      raw += '0.6 G 0.75 w ' + round(x, yy, w, h, 3) + 'S\n';
    };
    // the shot list: each scene, then its shots with a box to tick
    if (kind.shots){
      const W = {s:92, a:74, m:72, l:44, c:60, e:92, t:46}, X = {}; let right = R0 - 8; [...kind.cols].reverse().forEach(([k]) => { X[k] = k === 't' ? right : right - W[k] + 8; right -= W[k]; });
      const px = L0 + 80, small = kind.pics && right - px - 96 > 100, th = Math.round(78 / kind.shape), dx = small ? px + 92 : L0 + 84, dw = right - dx - 4, begin = () => { const first = !pages.length; start(kind.title, kind.facts); if (kind.boards && !first) return void (y -= 16); rule(L0, R0, y, 1); if (kind.boards) return; y += 16; [[L0 + 32, 'Shot'], ...(small ? [[px, 'Picture']] : []), [dx, 'Description'], ...kind.cols.map(([k, n]) => [X[k], n, k === 't'])].forEach(c => text(c[0], y, c[1], 10.5, 'F22', {right:c[2]})); y += 8; rule(L0, R0, y, 1); };
      const head = ({s, line, shots}, more) => {
        const side = plural(shots.length, 'shot'), room = R0 - 8 - span(side, 11) - 16; y += 31; let x = L0 + 8; x += text(x, y, s.label, 14, 'F21') + 12; const n = cut(s.home.name, room - x - 90, 14, 'F21'); x += text(x, y, n, 14, 'F21') + 14; [s.ie, TIME[s.dn]].filter(Boolean).forEach(t => { x += text(x, y, t) + 12; });
        text(R0 - 8, y, side, 11, 'F20', {right:1}); const l = more ? ['continued'] : line ? wrap(line, R0 - L0 - 16) : []; l.forEach(t => { y += 15; text(L0 + 8, y, t, 11, 'F20', {grey:'0.3'}); }); y += 8; rule(L0, R0, y, 1);
      };
      begin();
      if (kind.boards){
        const w = (R0 - L0 - 32) / 3, h = w / kind.shape;
        kind.scenes.forEach(q => {
          const R = []; q.shots.forEach((x, i) => { if (i % 3 === 0) R.push([]); R.at(-1).push({x, L:x.d ? wrap(x.d, w) : []}); }); const high = r => 12 + h + 19 + Math.max(0, ...r.map(c => c.L.length)) * 13 + 4;
          if (y + 39 + (q.line ? wrap(q.line, R0 - L0 - 16).length * 15 : 0) + (R[0] ? high(R[0]) : 0) > END){ finish(); begin(); }
          head(q);
          R.forEach(r => {
            if (y + high(r) > END){ finish(); begin(); head(q, true); }
            r.forEach(({x, L}, i) => {
              const a = L0 + i * (w + 16), t = y + 12, b = t + h + 17; still(a, t, w, h, x); box(a, b - 9, x.n); let e = a + 17; e += text(e, b, x.no, 11, 'F21') + 8; let z = a + w; if (x.time) z -= text(z, b, x.time, 11, 'F20', {right:1}) + 9; if (x.l){ const l = cut(x.l, 60, 11); z -= text(z, b, l, 11, 'F20', {right:1}) + 9; }
              if (x.s) text(e, b, cut(x.s, z - e, 11)); L.forEach((s, j) => text(a, b + 15 + j * 13, s));
            });
            y += high(r);
          });
        });
        finish(); return pages;
      }
      kind.scenes.forEach(q => {
        const R = q.shots.map(x => { const c = [[L0 + 32, wrap(x.no, 46, 11, 'F21'), 'F21'], [dx, x.d ? wrap(x.d, dw) : []], ...kind.cols.filter(([k]) => k !== 't').map(([k]) => [X[k], x[k] ? wrap(x[k], W[k] - 8) : []])]; return {x, c, h:25 + (Math.max(1, ...c.map(z => z[1].length)) - 1) * 13}; }); if (small) R.forEach(r => { r.h = Math.max(r.h, th + 12); });
        if (y + 39 + (q.line ? wrap(q.line, R0 - L0 - 16).length * 15 : 0) + (R[0]?.h || 0) > END){ finish(); begin(); }
        head(q);
        R.forEach(({x, c, h}) => {
          if (y + h > END){ finish(); begin(); head(q, true); }
          const at = y + (small ? Math.max(16, h / 2 - (Math.max(1, ...c.map(z => z[1].length)) - 1) * 6.5 + 4) : 16); if (small) still(px, y + (h - th) / 2, 78, th, x); box(L0 + 8, at - 9, x.n); c.forEach(([a, L, f]) => L.forEach((t, j) => t && text(a, at + j * 13, t, 11, f || 'F20'))); if (X.t && x.time) text(X.t, at, x.time, 11, 'F20', {right:1}); y += h; rule(L0, R0, y);
        });
      });
      finish(); return pages;
    }
    // cast numbers, spaced apart, and who they are
    const castNos = s => s.people.map(k => castNo(D, k)).join('\u00a0\u00a0 ');
    const keyRow = L => {
      let x = L0 + 8; y += 16; L.forEach(c => { const a = span(c.id, 11, 'F21') + 5, w = a + span(c.name, 11); if (x > L0 + 8 && x + w > R0 - 8){ x = L0 + 8; y += 15; } text(x, y, c.id, 11, 'F21'); text(x + a, y, c.name); x += w + 18; }); y += 9;
    };
    if (kind === 'oneline'){
      const P = plan(D), used = P.days.filter(d => d.scenes.length), set = used.flatMap(d => d.scenes), facts = [word1(used.length, 'day'), word1(set.length, 'scene'), [f8(sum(set)), 'pages']];
      const begin = () => {
        const first = !pages.length; start('One-Line Schedule', facts); rule(L0, R0, y, 1); const K = first ? onBoard(D, P) : []; if (K.length){ keyRow(K); rule(L0, R0, y, 1); }
        y += 16; [[L0 + 8, 'Scene'], [L0 + 50, 'I/E'], [L0 + 86, 'Set'], [L0 + 262, 'Description'], [L0 + 488, 'D/N'], [L0 + 534, 'Cast'], [R0 - 8, 'Pages', 1]].forEach(c => text(c[0], y, c[1], 10.5, 'F22', {right:c[2]})); y += 8; rule(L0, R0, y, 1);
      };
      const head = (d, more) => {
        y += 28; const w = text(L0 + 8, y, 'Day ' + (P.days.indexOf(d) + 1), 14, 'F21'); text(L0 + w + 22, y, more ? 'continued' : [d.date && say(d.date), d.call !== null && 'Call ' + oclock(d.call)].filter(Boolean).join('     '));
        const n = text(R0 - 8, y, f8(sum(d.scenes)), 11, 'F21', {right:1}); text(R0 - 18 - n, y, plural(d.scenes.length, 'scene'), 11, 'F20', {right:1}); y += 9; rule(L0, R0, y, 1);
      };
      begin();
      used.forEach(d => {
        const R = d.scenes.map(s => { const l = told(s, 'line'), c = [wrap(s.label, 38, 11, 'F21'), wrap(s.home.name, 166, 11, 'F21'), l ? wrap(l, 216) : [], wrap(castNos(s), 98)]; return {s, c, h:23 + (Math.max(...c.map(x => x.length)) - 1) * 13}; });
        if (y + 37 + R[0].h > END){ finish(); begin(); }
        head(d);
        R.forEach(({s, c, h}) => {
          if (y + h > END){ finish(); begin(); head(d, true); }
          const at = y + 15; [[L0 + 8, 'F21'], [L0 + 86, 'F21'], [L0 + 262, 'F20'], [L0 + 534, 'F20']].forEach(([x, f], i) => c[i].forEach((t, j) => t && text(x, at + j * 13, t, 11, f)));
          text(L0 + 50, at, s.ie); text(L0 + 488, at, TIME[s.dn] || ''); text(R0 - 8, at, f8(s.e8), 11, 'F20', {right:1}); y += h; rule(L0, R0, y);
        });
      });
      finish(); return pages;
    }
    if (kind === 'schedule'){
      const timed = P => P.days.some(d => time(d.items));
      const P = plan(D), set = P.days.flatMap(d => d.scenes), used = P.days.filter(d => d.items.length), clock1 = timed(P), facts = [word1(used.length, 'day'), word1(set.length, 'scene'), [f8(sum(set)), 'pages']];
      const begin = () => { const K = look.nums && !pages.length ? onBoard(D, P) : []; start('Schedule', facts); rule(L0, R0, y, 1); if (K.length){ keyRow(K); rule(L0, R0, y, 1); } y += 16; [[L0 + 8, 'Scene'], [L0 + 48, 'I/E'], [L0 + 82, 'Set'], [L0 + 326, 'D/N'], [L0 + 368, 'Cast'], [R0 - (clock1 ? 56 : 8), 'Pages', 1], clock1 && [R0 - 8, 'Time', 1]].forEach(c => c && text(c[0], y, c[1], 10.5, 'F22', {right:c[2]})); y += 8; rule(L0, R0, y, 1); y += 16; };
      const head = (big, small, L) => { const w = text(L0 + 1, y + 15, big, 16, 'F21'); if (small) text(L0 + w + 14, y + 15, small, 11); const sc = L.filter(x => !x.ban), t = time(L); let x = R0 - 1; [t && big !== 'Boneyard' ? hm(t) : '', f8(sum(sc))].forEach(n => { if (n) x -= text(x, y + 15, n, 11, 'F21', {right:1}) + 14; }); text(x, y + 15, plural(sc.length, 'scene'), 11, 'F20', {right:1}); y += 22; rule(L0, R0, y, 1); y += 4; };
      const block = (big, small, L, at) => {
        const tall = s => { if (s.ban) return {s, h:19}; const a = wrap(s.home.name, 236, 11, 'F21'), b = wrap(look.nums ? castNos(s) : s.people.map(title).join(', '), clock1 ? 226 : 274); const n = Math.max(a.length, b.length), l = look.more && told(s, 'line'), p = look.more && place(s), t = look.more && at?.get(s);
          const m = l ? wrap(l, 276) : [], q = p ? wrap(p, clock1 ? 210 : 274) : [], k = Math.max(m.length, q.length, Number.isFinite(t) ? 1 : 0); return {s, a, b, n, m, q, t, h:21 + (n - 1 + k) * 13 + (k ? 2 : 0)}; }, R = L.map(tall);
        if (y + 27 + R[0].h > END){ finish(); begin(); }
        // each day is one block with rounded ends; a day that runs over a page gets rounded ends on both
        let top, before; const open = () => { top = y; before = raw; raw = ''; }, close = () => { if (y > top) framed(L0, top, R0 - L0, y - top, before, '0.62 G 0.75 w'); else raw = before; };
        head(big, small, L); open();
        R.forEach(({s, a, b, n, m, q, t, h}) => {
          if (y + h > END){ close(); finish(); begin(); head(big, 'continued', L); open(); }
          raw += (s.ban ? '0.925 0.925 0.914' : INK[tone(s)]) + ' rg ' + n2(L0) + ' ' + ny(y + h) + ' ' + n2(R0 - L0) + ' ' + n2(h) + ' re f\n0.07 g\n';
          if (y > top) raw += '0.62 G 0.75 w ' + n2(L0) + ' ' + ny(y) + ' m ' + n2(R0) + ' ' + ny(y) + ' l S\n';
          if (s.ban){ text(L0 + 8, y + 13.5, s.t || 'Note', 11, 'F22'); if (s.m) text(R0 - 8, y + 13.5, hm(s.m), 11, 'F22', {right:1}); y += h; return; }
          const at = y + 14.5; text(L0 + 8, at, s.label, 11, 'F21'); text(L0 + 48, at, s.ie); a.forEach((l, i) => text(L0 + 82, at + i * 13, l, 11, 'F21')); text(L0 + 326, at, TIME[s.dn] || ''); b.forEach((l, i) => l && text(L0 + 368, at + i * 13, l)); text(R0 - (clock1 ? 56 : 8), at, f8(s.e8), 11, 'F20', {right:1}); if (mins(s)) text(R0 - 8, at, hm(mins(s)), 11, 'F21', {right:1});
          const sub = at + n * 13 + 1, soft = {grey:'0.25'}; m.forEach((l, i) => text(L0 + 82, sub + i * 13, l, 11, 'F20', soft)); q.forEach((l, i) => text(L0 + 368, sub + i * 13, l, 11, 'F20', soft)); if (Number.isFinite(t)) text(R0 - 8, sub, oclock(t), 10.5, 'F20', {right:1, ...soft});
          y += h;
        });
        close(); y += 14;
      };
      begin();
      used.forEach((d, i) => {
        const gone = between(used[i - 1], d), ck = clock(d);
        if (gone){ const s = cut(gone.list.join('     '), R0 - L0 - 100, 11); if (y + 60 > END){ finish(); begin(); } raw += '0.8 G 0.75 w ' + round(L0, y - 4, R0 - L0, 21) + 'S\n'; text(L0 + 8, y + 10.5, gone.n, 11, 'F22'); text(L0 + 84, y + 10.5, s, 11, 'F20', {grey:'0.25'}); y += 28; }
        block('Day ' + (P.days.indexOf(d) + 1), [d.date && say(d.date), d.call !== null && 'Call ' + oclock(d.call), ck.wrap !== null && 'Wrap ' + oclock(ck.wrap)].filter(Boolean).join('     '), d.items, ck.at);
      });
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
      const facts = [[i + 1, 'of ' + D.sets.length], s.ie && [s.ie], word1(s.scenes.length, 'scene'), [f8(sum(s.scenes)), 'pages'], setPlace(s) && [cut(setPlace(s), 400, 12, 'F21')]].filter(Boolean);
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
              const side = wrap(e.where, 120), lines = wrap(e.name, c.r - c.x - 32 - Math.max(...side.map(l => span(l, 11)))), h = 27 + (Math.max(lines.length, side.length) - 1) * 14;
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
    keep(); done(true); calls.done(true); shots.done(true); const data = read(), list = /^shots/.test(kind) && shots.print(data, plan(data), kind !== 'shots', {shotslist:false, shotsboards:true}[kind]), what = list ? list.title.replace(',', '') : {schedule:'Schedule', oneline:'One-Line Schedule', dood:'Day Out of Days', sheets:'Call Sheet ' + calls.name()}[kind] || 'Breakdown';
    if (!data.scenes.length){ MW.toast('No scenes yet'); return; }
    if (kind === 'dood' && !data.cast.length){ MW.toast('No cast yet'); return; }
    if (list && !list.total){ MW.toast('No shots yet'); return; }
    if (!list && kind !== 'breakdown' && plan(data).bone.length === data.scenes.length){ MW.toast('No scenes scheduled yet'); return; }
    try {
      MW.toast('Making PDF…', 4000);
      const faces = await loadFonts(), name = MW.state.name || 'Untitled', pages = kind === 'sheets' ? calls.pages(data, plan(data)) : layout(data, name, list ? {...list, shots:true} : kind);
      const bytes = MW.pdfExport.writePdf(pages, name + ' ' + what, faces);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([bytes], {type:'application/pdf'}));
      a.download = (MW.safeName ? MW.safeName() : name) + ' ' + what + '.pdf'; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      const check = kind === 'sheets' ? calls.check() : 0; if (!MW.NATIVE) MW.toast('PDF saved to your Downloads · ' + plural(pages.length, 'page') + (check ? ' · ' + plural(check, 'warning') + ' on this day' : ''), check ? 6000 : 3500); else if (check) MW.toast(plural(check, 'warning') + ' on this day', 6000); // the Mac app asks where to save, then says so
    } catch (err){ console.error(err); MW.toast('Could not make the PDF. Try again.', 4000); }
  }
  // Schedule and Shots print more than one way, so their PDF button asks which. ⌘P makes the one on screen
  const ways = document.createElement('div'), WAYS = [['schedule', 'Full schedule'], ['oneline', 'One-line schedule'], ['dood', 'Day out of days']];
  ways.id = 'mk-ways'; ways.hidden = true; ways.setAttribute('role', 'menu'); ways.setAttribute('aria-label', 'PDF');
  document.body.append(ways);
  function shutWays(back){ if (ways.hidden) return; ways.hidden = true; pdf.setAttribute('aria-expanded', 'false'); if (back) pdf.focus({preventScroll:true}); }
  pdf.onclick = () => {
    if (side !== 'schedule' && side !== 'shots') return makePdf(); if (!ways.hidden) return shutWays(true);
    shots.done(true); ways.innerHTML = (side === 'shots' ? [['shots', esc(shots.name())], ['shotsall', 'All shots']] : WAYS).map(([k, t]) => '<button type="button" role="menuitem" data-way="' + k + '">' + t + '</button>').join('');
    ways.hidden = false; pdf.setAttribute('aria-expanded', 'true'); const r = pdf.getBoundingClientRect();
    ways.style.right = Math.max(12, innerWidth - r.right) + 'px'; ways.style.top = $('.hud.top').getBoundingClientRect().bottom + 6 + 'px'; ways.firstChild.focus({preventScroll:true});
  };
  ways.onclick = e => { const b = e.target.closest('[data-way]'); if (!b) return; shutWays(true); makePdf(b.dataset.way); };
  ways.onkeydown = e => {
    const L = [...ways.children], i = L.indexOf(document.activeElement);
    if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); shutWays(true); } else if (e.key === 'Tab') shutWays(true);
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){ e.preventDefault(); L[(i + (e.key === 'ArrowDown' ? 1 : -1) + L.length) % L.length].focus(); }
  };
  document.addEventListener('pointerdown', e => { if (!ways.contains(e.target) && !pdf.contains(e.target)) shutWays(); });
  addEventListener('resize', () => shutWays()); new MutationObserver(() => { if ((side === 'schedule' || side === 'shots') && !pdf.hidden) pdf.setAttribute('aria-haspopup', 'menu'); else { pdf.removeAttribute('aria-haspopup'); pdf.removeAttribute('aria-expanded'); ways.hidden = true; } }).observe(pdf, {attributes:true, attributeFilter:['hidden', 'title']});
  Object.assign(calls, MW.callSheets({root, rows, sheet, count, view, esc, title, by, plural, two, f8, sum, CAT, LEFT, RIGHT, TIME, INK, items, told, place, putPlace, mins, tone, clock, oclock, readClock, dood, store, change, render:() => render(), show:s => show(s), goDay, isAway, head, words, picOk, film, span, wrap, cut}));
  Object.assign(shots, MW.shotList({root, rows, sheet, count, view, esc, plural, two, f8, TIME, told, hm, readTime, say, headHtml, change, read, goDay, shrink, named:() => named(), side:() => side, render:() => render()}));
  MW.maker = {read, title, daysFor:k => { const D = read(); return calls.forPart(k, D, plan(D)); }, enter, leave, makePdf, logo:bend, get on(){ return on; }, get side(){ return side; }, get pdfName(){ return what(); }, show,
    undo:again => { if (!on) return false; MW.shutToast(); if (!(side === 'sheets' && calls.undo(again))){ again ? MW.doRedo() : MW.doUndo(); MW.refreshNow(); render(); repaint(); } return true; }};
})();
