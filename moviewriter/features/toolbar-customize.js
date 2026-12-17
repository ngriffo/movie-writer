// Customize Toolbar: put any built-in control or any command in the top bar, in any order, or nothing at all.
// The list lives in the workspace model (toolbarCustom + toolbarItems), so saved layouts carry it.
(() => {
  const mw = window.MW, top = document.querySelector('.top'), nav = top.querySelector('.tools');
  const tabs = top.querySelector('.document-tabs'), view = top.querySelector('.writing-view');
  // the Element picker: a compact select that shows and sets the current line's element
  const elementSel = document.createElement('select');
  elementSel.className = 'tb-element tb-off'; elementSel.title = 'Element  ⌘1–⌘7'; elementSel.setAttribute('aria-label', 'Element');
  (mw.TYPES || []).forEach(t => elementSel.add(new Option(mw.LABEL[t], t)));
  elementSel.addEventListener('change', () => { mw.runCommand('Element: ' + mw.LABEL[elementSel.value]); mw.ed.focus({ preventScroll: true }); });
  nav.append(elementSel);
  document.addEventListener('selectionchange', () => { if (elementSel.classList.contains('tb-off')) return; const t = mw.curBlock?.()?.dataset.t; if (t && elementSel.value !== t) elementSel.value = t; });
  const svg = d => '<svg viewBox="0 0 24 24">' + d + '</svg>';
  const ICON = {
    'Bold': '<span class="tb-glyph" style="font-weight:700">B</span>',
    'Italic': '<span class="tb-glyph" style="font-style:italic;font-family:var(--serif);font-size:17px">I</span>',
    'Underline': '<span class="tb-glyph" style="text-decoration:underline;text-underline-offset:3px">U</span>',
    'Dual Dialogue': svg('<path d="M4 6h6M4 10h6M4 14h5M14 8h6M14 12h6M14 16h5"/>'),
    'Find': svg('<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/>'),
    'Find & replace': svg('<circle cx="10" cy="10" r="5"/><path d="m14 14 3 3M14 20h6M17 17v6"/>'),
    'Add note to current line': svg('<path d="M5 5h14v10H10l-4 4v-4H5z"/>'),
    'Table read from caret': svg('<path d="M8 6v12l10-6z"/>'),
    'Insights dashboard': svg('<path d="M5 19V11M10 19V6M15 19v-9M20 19v-5"/>'),
    'Board': svg('<rect x="4" y="5" width="7" height="6"/><rect x="13" y="5" width="7" height="6"/><rect x="4" y="13" width="7" height="6"/><rect x="13" y="13" width="7" height="6"/>'),
    'Scene numbers': '<span class="tb-glyph" style="font-family:var(--mono);font-size:13px">#</span>',
    'Typewriter scrolling': svg('<path d="M4 7h16M4 12h16M4 17h16" opacity=".35"/><path d="M4 12h16"/>'),
    'Spotlight current line': svg('<path d="M4 12h16"/><path d="M4 7h16M4 17h16" opacity=".25"/>'),
    'Zoom In': svg('<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4M8.5 11h5M11 8.5v5"/>'),
    'Zoom Out': svg('<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4M8.5 11h5"/>'),
    'Save draft snapshot': svg('<path d="M6 4h9l3 3v13H6z"/><path d="M9 4v5h6"/>'),
    'Undo': svg('<path d="M9 7 5 11l4 4"/><path d="M5 11h9a5 5 0 0 1 0 10h-2"/>'),
  };
  const TOGGLE = { 'Scene numbers': 'numbers', 'Typewriter scrolling': 'typewriter', 'Spotlight current line': 'dim' };
  const TEXT = ['cmd:Bold', 'cmd:Italic', 'cmd:Underline', 'element', 'cmd:Dual Dialogue', 'cmd:Find', 'cmd:Find & replace', 'cmd:Add note to current line'];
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
    ['element', 'Element', () => elementSel],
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
      elementSel.classList.add('tb-off');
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
          el = document.createElement('button'); el.type = 'button';
          if (ICON[label]) { el.className = 'ico tb-made'; el.innerHTML = ICON[label]; el.setAttribute('aria-label', label); }
          else { el.className = 'tb-cmd tb-made'; el.textContent = label.replace(/…$/, ''); }
          el.title = label + (c?.kbd ? '  ' + c.kbd : '');
          el.addEventListener('mousedown', e => e.preventDefault());   // keep the writer's text selection
          el.onclick = () => { mw.runCommand(label); syncToggles(); };
        }
        el.dataset.tb = id; nav.append(el);
      }
      el.style.order = String(i);
    });
  }

  function syncToggles() {
    nav.querySelectorAll(':scope>.tb-made[data-tb^="cmd:"]').forEach(el => {
      const key = TOGGLE[el.dataset.tb.slice(4)]; if (!key) return;
      const on = !!mw.state.opts[key]; el.classList.toggle('on', on); el.setAttribute('aria-pressed', String(on));
    });
  }
  mw.on?.('opts', syncToggles);
  function textTools(on) {
    let items = current().filter(id => !['cmd:Bold', 'cmd:Italic', 'cmd:Underline', 'element', 'cmd:Dual Dialogue'].includes(id));
    if (on) {
      const at = Math.max(0, items.findIndex(id => id === 'view') + 1);
      items.splice(at, 0, newSep(), 'cmd:Bold', 'cmd:Italic', 'cmd:Underline', 'element', 'cmd:Dual Dialogue');
    } else items = items.filter((id, i, a) => !(id.startsWith('sep:') && (i === 0 || a[i - 1].startsWith('sep:'))));
    commit(items);
  }

  // ---------- the Customize Toolbar sheet ----------
  // Layout: header (mono kicker + serif title), a live miniature of the bar, then an index: groups on the left, tools on the right.
  const sheet = document.createElement('section');
  sheet.id = 'toolbar-customize'; sheet.hidden = true;
  sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-labelledby', 'tbc-title');
  sheet.innerHTML = `
    <header class="tbc-head"><div><label>Workspace</label><h2 id="tbc-title">Customize Toolbar</h2></div><button type="button" class="btn tbc-done" data-tbc="done">Done</button></header>
    <div class="tbc-sec"><label>Your toolbar</label><span>Drag to reorder. Drag off to remove.</span></div>
    <div class="tbc-bar"><span class="tbc-logo" aria-hidden="true"></span><i class="tbc-rule"></i><div class="tbc-strip" aria-label="Your toolbar items" role="list"></div></div>
    <div class="tbc-sec"><label>All tools</label><input type="search" placeholder="Find a tool" aria-label="Find a tool" spellcheck="false"></div>
    <div class="tbc-index"><nav class="tbc-groups" aria-label="Tool groups"></nav><div class="tbc-lib" role="list"></div></div>
    <footer class="tbc-foot"><button type="button" data-tbc="defaults">Restore defaults</button><button type="button" data-tbc="clear">Remove all</button><span></span><em class="tbc-count"></em></footer>`;
  document.body.append(sheet);
  const strip = sheet.querySelector('.tbc-strip'), lib = sheet.querySelector('.tbc-lib'), groupsNav = sheet.querySelector('.tbc-groups'), find = sheet.querySelector('input');
  let group = 'Text';

  // a token in the miniature bar: the real icon for built-ins, a word for everything else
  function token(id) {
    const b = document.createElement('div'); b.className = 'tbc-chip tbc-tok'; b.dataset.id = id; b.dataset.where = 'strip';
    b.tabIndex = 0; b.setAttribute('role', 'listitem'); b.title = nameOf(id) + ' · drag to move, drag off or press Delete to remove';
    const el = BUILTIN.find(x => x[0] === id)?.[2]();
    if (id.startsWith('sep:')) b.classList.add('is-sep');
    else if (id === 'tabs') b.innerHTML = '<span class="seg"><u>Script</u><u>Board</u><u>Insights</u></span>';
    else if (id === 'view') b.innerHTML = '<span class="seg"><u>Continuous</u><u>Pages</u></span>';
    else if (id === 'act:palette') b.innerHTML = '<span class="word box">' + (mw.NATIVE ? 'Command' : 'Search') + ' <kbd>⌘K</kbd></span>';
    else if (id === 'help') b.innerHTML = '<span class="word box">Help</span>';
    else if (id === 'element') b.innerHTML = '<span class="word box">Action ▾</span>';
    else if (id.startsWith('cmd:') && ICON[id.slice(4)]) { b.classList.add('is-ico'); b.innerHTML = ICON[id.slice(4)]; }
    else if (el?.querySelector('svg')) { b.classList.add('is-ico'); b.append(el.querySelector('svg').cloneNode(true)); }
    else { const w = document.createElement('span'); w.className = 'word'; w.textContent = nameOf(id).replace(/…$/, ''); b.append(w); }
    const x = document.createElement('i'); x.className = 'tbc-x'; x.textContent = '×'; x.setAttribute('aria-hidden', 'true'); b.append(x);
    return b;
  }
  function catalog() {
    const q = find.value.trim().toLowerCase(), all = [];
    const kbdOf = id => commands().find(c => 'cmd:' + c.label === id)?.kbd;
    TEXT.forEach(id => (id === 'element' || commands().some(c => 'cmd:' + c.label === id)) && all.push(['Text', id, id === 'element' ? '⌘1–7' : kbdOf(id)]));
    builtinEls().filter(([id]) => id !== 'element').forEach(([id]) => all.push(['Built in', id]));
    all.push(['Built in', 'sep:new']);
    for (const c of commands()) if (!TEXT.includes('cmd:' + c.label)) all.push([c.group, 'cmd:' + c.label, c.kbd]);
    const groups = [...new Set(all.map(x => x[0]))];
    const shown = q ? all.filter(([g, id]) => (id === 'sep:new' ? 'separator' : nameOf(id)).toLowerCase().includes(q) || g.toLowerCase().includes(q)) : all.filter(x => x[0] === group);
    return { groups, all, shown, q };
  }
  function draw() {
    const items = current();
    strip.replaceChildren(...items.map(token));
    if (!items.length) { const e = document.createElement('div'); e.className = 'tbc-empty'; e.textContent = 'Empty. Just the logo and your title.'; strip.append(e); }
    const { groups, all, shown, q } = catalog();
    if (!groups.includes(group)) group = groups[0];
    groupsNav.replaceChildren(...groups.map(g => {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.group = g;
      const on = all.filter(x => x[0] === g && items.includes(x[1])).length;
      b.innerHTML = '<span></span><em></em>'; b.firstChild.textContent = g; b.lastChild.textContent = on || '';
      b.setAttribute('aria-pressed', String(!q && g === group)); return b;
    }));
    lib.replaceChildren();
    let last = null;
    for (const [g, id, kbd] of shown) {
      if (q && g !== last) { const h = document.createElement('div'); h.className = 'tbc-gh'; h.textContent = g; lib.append(h); last = g; }
      const row = document.createElement('div'); row.className = 'tbc-chip tbc-row'; row.dataset.id = id; row.dataset.where = 'lib';
      row.tabIndex = 0; row.setAttribute('role', 'checkbox');
      const on = id !== 'sep:new' && items.includes(id); row.setAttribute('aria-checked', String(on)); if (on) row.classList.add('is-in');
      row.innerHTML = '<i class="box"></i><span></span><kbd></kbd>';
      row.children[1].textContent = id === 'sep:new' ? 'Separator (add one)' : nameOf(id);
      row.children[2].textContent = kbd || '';
      row.title = id === 'sep:new' ? 'Add a separator line' : on ? 'In your toolbar · click to remove' : 'Click to add · or drag to a spot';
      lib.append(row);
    }
    if (!shown.length) { const e = document.createElement('div'); e.className = 'tbc-empty'; e.textContent = 'Nothing matches.'; lib.append(e); }
    sheet.querySelector('.tbc-count').textContent = items.length + (items.length === 1 ? ' item' : ' items') + ' in your toolbar';
  }
  function insert(id, at) {
    const items = current().slice(), from = items.indexOf(id);
    if (id === 'sep:new') id = newSep();
    else if (from >= 0) { items.splice(from, 1); if (from < at) at--; }
    items.splice(Math.max(0, Math.min(at, items.length)), 0, id); commit(items); draw();
  }
  function remove(id) { commit(current().filter(x => x !== id)); draw(); }
  function toggle(id) { if (id !== 'sep:new' && current().includes(id)) remove(id); else insert(id, current().length); }

  // pointer drag: from the list or the bar into the bar; off the bar removes
  let drag = null;
  const toks = () => [...strip.querySelectorAll('.tbc-tok:not(.is-dragging)')];
  function dropIndex(x, y) {
    const t = toks();
    for (let i = 0; i < t.length; i++) { const r = t[i].getBoundingClientRect(); if (y < r.bottom && (y < r.top || x < r.left + r.width / 2)) return i; }
    return t.length;
  }
  function overStrip(x, y) { const r = sheet.querySelector('.tbc-bar').getBoundingClientRect(); return x > r.left - 16 && x < r.right + 16 && y > r.top - 20 && y < r.bottom + 20; }
  sheet.addEventListener('pointerdown', e => {
    const c = e.target.closest('.tbc-chip'); if (!c || e.button !== 0 || e.target.closest('.tbc-x')) return;
    drag = { c, id: c.dataset.id, from: c.dataset.where, x: e.clientX, y: e.clientY, moved: false };
  });
  window.addEventListener('pointermove', e => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return;
    if (!drag.moved) {
      drag.moved = true; document.body.classList.add('tbc-dragging');
      drag.ghost = document.createElement('div'); drag.ghost.className = 'tbc-ghost'; drag.ghost.textContent = drag.id === 'sep:new' ? 'Separator' : nameOf(drag.id); document.body.append(drag.ghost);
      if (drag.from === 'strip') drag.c.classList.add('is-dragging');
      drag.mark = document.createElement('i'); drag.mark.className = 'tbc-mark';
    }
    drag.ghost.style.transform = `translate(${e.clientX + 10}px,${e.clientY + 10}px)`;
    if (overStrip(e.clientX, e.clientY)) { const t = toks(); strip.insertBefore(drag.mark, t[dropIndex(e.clientX, e.clientY)] || null); sheet.classList.add('is-target'); drag.ghost.classList.remove('is-out'); }
    else { drag.mark.remove(); sheet.classList.remove('is-target'); drag.ghost.classList.toggle('is-out', drag.from === 'strip'); }
  });
  window.addEventListener('pointerup', e => {
    if (!drag) return; const d = drag; drag = null;
    document.body.classList.remove('tbc-dragging'); sheet.classList.remove('is-target');
    d.ghost?.remove(); d.mark?.remove(); d.c.classList.remove('is-dragging');
    if (!d.moved) return;
    sheet.dataset.justDragged = '1'; setTimeout(() => delete sheet.dataset.justDragged, 0);
    if (overStrip(e.clientX, e.clientY)) insert(d.id, dropIndex(e.clientX, e.clientY));
    else if (d.from === 'strip') remove(d.id);
  });
  sheet.addEventListener('click', e => {
    if (sheet.dataset.justDragged) return;
    const g = e.target.closest('[data-group]'); if (g) { group = g.dataset.group; find.value = ''; draw(); lib.scrollTop = 0; return; }
    const c = e.target.closest('.tbc-chip');
    if (c?.dataset.where === 'strip' && e.target.closest('.tbc-x')) return remove(c.dataset.id);
    if (c?.dataset.where === 'lib') { toggle(c.dataset.id); return; }
    const cmd = e.target.closest('[data-tbc]')?.dataset.tbc;
    if (cmd === 'defaults') { mw.workspace.set({ toolbarCustom: false, toolbarItems: [] }); draw(); }
    else if (cmd === 'clear') { commit([]); draw(); }
    else if (cmd === 'done') close();
  });
  sheet.addEventListener('keydown', e => {
    const c = e.target.closest?.('.tbc-chip');
    if (c?.dataset.where === 'lib' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); const id = c.dataset.id; toggle(id); lib.querySelector('[data-id="' + CSS.escape(id) + '"]')?.focus(); return; }
    if (c?.dataset.where !== 'strip') return;
    const items = current(), i = items.indexOf(c.dataset.id);
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(c.dataset.id); toks()[Math.min(i, toks().length - 1)]?.focus(); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault(); const j = i + (e.key === 'ArrowLeft' ? -1 : 1); if (j < 0 || j >= items.length) return;
      [items[i], items[j]] = [items[j], items[i]]; commit(items); draw(); toks()[j]?.focus();
    }
  });
  find.addEventListener('input', draw);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.hidden) { e.stopPropagation(); close(); } }, true);

  let lastFocus = null;
  function open() {
    if (!sheet.hidden) return;
    const ws0 = document.getElementById('workspace-settings'); if (ws0 && !ws0.hidden) ws0.querySelector('[data-command=close]')?.click();
    lastFocus = document.activeElement; find.value = ''; group = 'Text'; draw(); sheet.hidden = false;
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
  mw.toolbarCustomize = { open, close, apply, defaults, current, textTools };
  apply(ws());
})();
