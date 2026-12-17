// Customize Toolbar: put any built-in control or any command in the top bar, in any order, or nothing at all.
// The list lives in the workspace model (toolbarCustom + toolbarItems), so saved layouts carry it.
(() => {
  const mw = window.MW, top = document.querySelector('.top'), nav = top.querySelector('.tools');
  const tabs = top.querySelector('.document-tabs'), view = top.querySelector('.writing-view');
  const homeOfTabs = tabs?.nextElementSibling, BUILTIN = [
    ['tabs', 'Script · Board · Insights', () => tabs],
    ['view', 'Continuous · Pages', () => view],
    ['act:library', 'Scripts', () => nav.querySelector(':scope>[data-act=library]')],
    ['act:import', 'Import', () => nav.querySelector(':scope>[data-act=import]')],
    ['act:save', 'Save', () => nav.querySelector(':scope>[data-act=save]')],
    ['act:print', 'Print / PDF', () => nav.querySelector(':scope>[data-act=print]')],
    ['act:focus', 'Focus', () => nav.querySelector(':scope>[data-act=focus]')],
    ['act:glass', 'Glass material', () => nav.querySelector(':scope>[data-act=glass]')],
    ['act:theme', 'Appearance', () => nav.querySelector(':scope>[data-act=theme]')],
    ['workspace', 'Workspace', () => document.getElementById('workspace-button')],
    ['act:palette', mw.NATIVE ? 'Command bar' : 'Search', () => document.getElementById('all-tools')],
    ['help', 'Help', () => document.getElementById('browser-help')],
  ];
  const builtinEls = () => BUILTIN.map(([id, name, el]) => [id, name, el()]).filter(([, , el]) => el && !(el.id === 'browser-help' && mw.NATIVE));
  const commands = () => mw.commandList().filter(c => c.label !== 'Customize Toolbar…');
  const nameOf = id => id.startsWith('sep:') ? 'Separator' : id.startsWith('cmd:') ? id.slice(4) : (BUILTIN.find(b => b[0] === id)?.[1] || id);
  const newSep = () => 'sep:' + Math.random().toString(36).slice(2, 8);
  const ws = () => mw.workspace.state();

  function defaults() {
    const hidden = ws().hiddenControls || [], order = ws().toolbarOrder || [];
    const acts = builtinEls().filter(([id]) => id.startsWith('act:') && !hidden.includes('tool:' + id.slice(4))).map(([id]) => id);
    if (order.length) acts.sort((a, b) => ((order.indexOf(a.slice(4)) + 1) || 99) - ((order.indexOf(b.slice(4)) + 1) || 99));
    const list = ['tabs', 'view', ...acts.filter(id => id !== 'act:palette')];
    const split = list.indexOf('act:focus'); if (split > 0) list.splice(split, 0, newSep());
    list.push('workspace'); if (acts.includes('act:palette')) list.push('act:palette');
    if (builtinEls().some(([id]) => id === 'help')) list.push('help');
    return list;
  }
  const current = () => ws().toolbarCustom ? (ws().toolbarItems || []) : defaults();
  function commit(items) { mw.workspace.set({ toolbarCustom: true, toolbarItems: items }); }

  // ---------- render the real toolbar from the model ----------
  function apply(model) {
    nav.querySelectorAll(':scope>.tb-made').forEach(el => { if (!model.toolbarCustom || !model.toolbarItems.includes(el.dataset.tb)) el.remove(); });
    if (!model.toolbarCustom) {
      if (tabs && tabs.parentNode === nav) top.insertBefore(tabs, homeOfTabs);
      if (view && view.parentNode === nav) top.insertBefore(view, homeOfTabs);
      top.classList.remove('tb-custom');
      for (const [, , el] of builtinEls()) { el.classList.remove('tb-off'); if (el === tabs || el === view || !el.dataset.act) el.style.order = ''; }
      nav.querySelectorAll(':scope>.sep:not(.tb-made)').forEach(s => s.classList.remove('tb-off'));
      return;
    }
    top.classList.add('tb-custom');
    nav.classList.remove('workspace-reordered');
    if (tabs && tabs.parentNode !== nav) nav.prepend(tabs);
    if (view && view.parentNode !== nav) nav.prepend(view);
    const list = model.toolbarItems;
    for (const [id, , el] of builtinEls()) { const i = list.indexOf(id); el.classList.toggle('tb-off', i < 0); el.style.order = String(i); }
    nav.querySelectorAll(':scope>.sep:not(.tb-made)').forEach(s => s.classList.add('tb-off'));
    const labels = new Set(mw.commandList().map(c => c.label));
    list.forEach((id, i) => {
      if (!id.startsWith('sep:') && !id.startsWith('cmd:')) return;
      let el = nav.querySelector(':scope>.tb-made[data-tb="' + CSS.escape(id) + '"]');
      if (id.startsWith('cmd:') && !labels.has(id.slice(4))) { el?.remove(); return; }
      if (!el) {
        if (id.startsWith('sep:')) { el = document.createElement('span'); el.className = 'sep tb-made'; }
        else {
          const label = id.slice(4), c = mw.commandList().find(x => x.label === label);
          el = document.createElement('button'); el.type = 'button'; el.className = 'tb-cmd tb-made';
          el.textContent = label.replace(/…$/, ''); el.title = label + (c?.kbd ? '  ' + c.kbd : '');
          el.onclick = () => mw.runCommand(label);
        }
        el.dataset.tb = id; nav.append(el);
      }
      el.style.order = String(i);
    });
  }

  // ---------- the Customize Toolbar sheet ----------
  const sheet = document.createElement('section');
  sheet.id = 'toolbar-customize'; sheet.hidden = true;
  sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-labelledby', 'tbc-title');
  sheet.innerHTML = `
    <header><h2 id="tbc-title">Customize Toolbar</h2><p>Click a tool to turn it on or off. Drag to place it exactly. Leave the bar empty if you like.</p></header>
    <div class="tbc-label">Your toolbar</div>
    <div class="tbc-strip" aria-label="Your toolbar items" role="list"></div>
    <div class="tbc-lib-head"><div class="tbc-label">All tools</div><input type="search" placeholder="Find a tool" aria-label="Find a tool" spellcheck="false"></div>
    <div class="tbc-lib"></div>
    <footer><button type="button" data-tbc="defaults">Restore defaults</button><button type="button" data-tbc="clear">Remove all</button><span></span><button type="button" data-tbc="done" class="tbc-done">Done</button></footer>`;
  document.body.append(sheet);
  const strip = sheet.querySelector('.tbc-strip'), lib = sheet.querySelector('.tbc-lib'), find = sheet.querySelector('input');

  function chip(id, where) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tbc-chip' + (id.startsWith('sep:') ? ' is-sep' : '');
    b.dataset.id = id; b.dataset.where = where;
    b.innerHTML = '<span></span>' + (where === 'strip' ? '<i aria-hidden="true">×</i>' : '');
    b.firstChild.textContent = id.startsWith('sep:') ? '│' : nameOf(id);
    if (where === 'strip') { b.setAttribute('role', 'listitem'); b.title = nameOf(id) + ' · drag to move, drag out or press Delete to remove'; }
    else b.title = 'Add ' + nameOf(id);
    return b;
  }
  function draw() {
    const items = current();
    strip.replaceChildren(...items.map(id => chip(id, 'strip')));
    if (!items.length) { const e = document.createElement('div'); e.className = 'tbc-empty'; e.textContent = 'Empty toolbar. Just the logo and your title.'; strip.append(e); }
    const q = find.value.trim().toLowerCase(), groups = new Map();
    const add = (g, id) => { if (q && !nameOf(id).toLowerCase().includes(q) && !g.toLowerCase().includes(q)) return; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(id); };
    builtinEls().forEach(([id]) => add('Built in', id)); add('Built in', 'sep:new');
    for (const c of commands()) add(c.group, 'cmd:' + c.label);
    lib.replaceChildren();
    for (const [g, ids] of groups) {
      const h = document.createElement('div'); h.className = 'tbc-group'; h.textContent = g;
      const row = document.createElement('div'); row.className = 'tbc-row';
      ids.forEach(id => { const c = chip(id, 'lib'); if (items.includes(id)) { c.classList.add('is-in'); c.title = 'In your toolbar. Click to remove ' + nameOf(id); } c.setAttribute('aria-pressed', items.includes(id) ? 'true' : 'false'); row.append(c); });
      lib.append(h, row);
    }
  }
  function insert(id, at) {
    const items = current().slice(), from = items.indexOf(id);
    if (id === 'sep:new') id = newSep();
    else if (from >= 0) { items.splice(from, 1); if (from < at) at--; }
    items.splice(Math.max(0, Math.min(at, items.length)), 0, id); commit(items); draw();
  }
  function remove(id) { commit(current().filter(x => x !== id)); draw(); }

  // pointer drag between the library and the strip (and out of the strip to remove)
  let drag = null;
  function dropIndex(x, y) {
    const chips = [...strip.querySelectorAll('.tbc-chip:not(.is-dragging)')];
    for (let i = 0; i < chips.length; i++) {
      const r = chips[i].getBoundingClientRect();
      if (y < r.bottom && (y < r.top || x < r.left + r.width / 2)) return i;
    }
    return chips.length;
  }
  function overStrip(x, y) { const r = strip.getBoundingClientRect(); return x > r.left - 24 && x < r.right + 24 && y > r.top - 24 && y < r.bottom + 24; }
  sheet.addEventListener('pointerdown', e => {
    const c = e.target.closest('.tbc-chip'); if (!c || e.button !== 0) return;
    if (e.target.closest('i')) return;
    drag = { c, id: c.dataset.id, from: c.dataset.where, x: e.clientX, y: e.clientY, moved: false, ghost: null, mark: null };
  });
  window.addEventListener('pointermove', e => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return;
    if (!drag.moved) {
      drag.moved = true; document.body.classList.add('tbc-dragging');
      drag.ghost = drag.c.cloneNode(true); drag.ghost.classList.add('tbc-ghost'); document.body.append(drag.ghost);
      if (drag.from === 'strip') drag.c.classList.add('is-dragging');
      drag.mark = document.createElement('div'); drag.mark.className = 'tbc-mark';
    }
    drag.ghost.style.transform = `translate(${e.clientX + 8}px,${e.clientY + 8}px)`;
    if (overStrip(e.clientX, e.clientY)) {
      const chips = [...strip.querySelectorAll('.tbc-chip:not(.is-dragging)')], i = dropIndex(e.clientX, e.clientY);
      strip.insertBefore(drag.mark, chips[i] || null); strip.classList.add('is-target'); drag.ghost.classList.remove('is-out');
    } else { drag.mark.remove(); strip.classList.remove('is-target'); drag.ghost.classList.toggle('is-out', drag.from === 'strip'); }
  });
  window.addEventListener('pointerup', e => {
    if (!drag) return; const d = drag; drag = null;
    document.body.classList.remove('tbc-dragging'); strip.classList.remove('is-target');
    d.ghost?.remove(); d.mark?.remove(); d.c.classList.remove('is-dragging');
    if (!d.moved) return; // plain click handled below
    sheet.dataset.justDragged = '1'; setTimeout(() => delete sheet.dataset.justDragged, 0);
    if (overStrip(e.clientX, e.clientY)) insert(d.id, dropIndex(e.clientX, e.clientY));
    else if (d.from === 'strip') remove(d.id);
  });
  sheet.addEventListener('click', e => {
    if (sheet.dataset.justDragged) return;
    const c = e.target.closest('.tbc-chip');
    if (c && e.target.closest('i')) return remove(c.dataset.id);
    if (c?.dataset.where === 'lib') { if (c.classList.contains('is-in')) remove(c.dataset.id); else insert(c.dataset.id, current().length); return; }
    const cmd = e.target.closest('[data-tbc]')?.dataset.tbc;
    if (cmd === 'defaults') { mw.workspace.set({ toolbarCustom: false, toolbarItems: [] }); draw(); }
    else if (cmd === 'clear') { commit([]); draw(); }
    else if (cmd === 'done') close();
  });
  strip.addEventListener('keydown', e => {
    const c = e.target.closest('.tbc-chip'); if (!c) return;
    const items = current(), i = items.indexOf(c.dataset.id);
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(c.dataset.id); strip.children[Math.min(i, strip.children.length - 1)]?.focus(); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault(); const j = i + (e.key === 'ArrowLeft' ? -1 : 1); if (j < 0 || j >= items.length) return;
      [items[i], items[j]] = [items[j], items[i]]; commit(items); draw(); strip.children[j]?.focus();
    }
  });
  find.addEventListener('input', draw);
  sheet.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });

  let lastFocus = null;
  function open() {
    if (!sheet.hidden) return;
    const ws0=document.getElementById('workspace-settings'); if(ws0 && !ws0.hidden) ws0.querySelector('[data-command=close]')?.click();
    lastFocus = document.activeElement; find.value = ''; draw(); sheet.hidden = false;
    document.body.classList.add('tbc-open'); sheet.querySelector('.tbc-done').focus();
  }
  function close() { sheet.hidden = true; document.body.classList.remove('tbc-open'); lastFocus?.focus?.(); }
  document.addEventListener('pointerdown', e => { if (!sheet.hidden && !sheet.contains(e.target) && !top.contains(e.target) && !drag) close(); }, true);

  // right-click on the toolbar (not the title field) opens it
  top.addEventListener('contextmenu', e => {
    if (e.target.closest('input,textarea,select')) return;
    e.preventDefault(); open();
  });
  window.addEventListener('workspacechange', () => { apply(ws()); if (!sheet.hidden && !drag) draw(); });
  mw.addCommand('Customize Toolbar…', open, '', 'View');
  mw.toolbarCustomize = { open, close, apply, defaults };
  apply(ws());
})();
