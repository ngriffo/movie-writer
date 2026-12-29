/* Send, beside PDF in Movie Maker: a call sheet, the one-line schedule, a shot list or the day out of days as a link.
   One link for each, kept with the script in state.extra.makerSent {<kind>:<day or scene>: {i, k, w (link-code.js), u version,
   n who changed since it was last passed on, s it has been passed on}, hide: 1 when the title stays off the picture}.
   After a change, Update puts the new one behind the same link. links.js draws it on the phone that opens it.
   With no storage or no internet, everything goes inside a long link instead. */
window.MW && (window.MW.makerLinks = K => {
  const MW = window.MW, L = window.MWLink, {calls, shots, read, plan, dood, title, told, place, tone, f8, TIME, plural, esc, faces, span, wrap} = K;
  const PAGE = {call:'call', line:'schedule', shots:'shots', shotsall:'shots', days:'days'}, NAME = {call:'call sheet', schedule:'one-line schedule', shots:'shot list', days:'day out of days'}, BAR = {intd:'a', extd:'b', intn:'c', extn:'d', dusk:'e'};
  const film = () => { let h = 5381; for (const c of String(MW.state.id)) h = h * 33 + c.charCodeAt(0) | 0; return (h >>> 0).toString(36); }; // tells one script from another, and nothing about it
  const list = v => Array.isArray(v) ? v : [], isDate = d => /^\d{4}-\d\d-\d\d$/.test(d), long = d => new Date(d + 'T12:00').toLocaleDateString('en-US', {weekday:'long', month:'long', day:'numeric'});
  const clock = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return (Math.floor(m / 60) % 12 || 12) + ':' + String(m % 60).padStart(2, '0') + (m < 720 ? ' AM' : ' PM'); };

  /* ---------- what goes in ---------- */
  function line(D, B){
    const who = [], n = k => { let i = who.indexOf(k); if (i < 0) i = who.push(k) - 1; return i; };
    const days = B.days.map((d, i) => [i + 1, d.date, d.call, d.scenes.map(s => [s.label, s.ie, s.home.name, TIME[s.dn] || '', s.people.map(n), f8(s.e8), told(s, 'line'), place(s), tone(s)])]).filter(d => d[3].length);
    return {id:'', days, who:who.map(title)};
  }
  function days(D, B){ const O = dood(D, B); return {id:'', days:O.days.map(d => [d.n, d.date]), rows:O.rows.filter(r => r.total).map(r => [r.name, r.cells.map(c => c?.t || ''), r.work, r.hold])}; }
  function gather(kind){
    const D = read(), B = plan(D), p = kind === 'call' ? calls.data(D, B) : kind === 'line' ? line(D, B) : kind === 'days' ? days(D, B) : shots.data(D, B, kind === 'shotsall');
    if (p.groups ? !p.groups.length : p.rows ? !p.rows.length : p.items ? !p.items.length : !p.days.length) throw Error(p.groups ? 'No shots yet' : p.rows ? 'No cast yet' : 'No scenes scheduled yet');
    return {...p, film:film(), title:MW.state.name || 'Untitled', t:Math.floor(Date.now() / 1000)};
  }
  const pack = (kind, p) => L.pack([1, PAGE[kind], p]);
  function whole(kind, code){ if (code.length > L.MOST) throw Error('That is too much for one link. Send the PDF instead'); return L.SITE + '/' + PAGE[kind] + '#' + code; }

  /* ---------- the link itself ---------- */
  const kept = () => { const v = MW.state.extra?.makerSent; return v && typeof v === 'object' ? v : {}; };
  const own = k => { const r = MW.state.extra?.makerSent?.[k]; return r && r.i && r.k && r.w ? r : null; };
  const keep = (k, r) => { const all = {...kept()}, x = MW.state.extra ||= {}; if (r) all[k] = r; else delete all[k]; if (Object.keys(all).length) x.makerSent = all; else delete x.makerSent; MW.scheduleSave(); };
  const url = r => L.SITE + '/c/' + r.i + (r.u > 1 ? '-' + r.u : '') + '#' + r.k; // a new ending makes message apps fetch the new picture; it opens the same page
  // all the server can read: what the picture on the link shows
  function card(kind, p){
    const t = kept().hide ? '' : p.title, c = {k:PAGE[kind], t}; if (kind === 'call') Object.assign(c, {n:p.n, of:p.of, d:p.date || '', c:Number.isFinite(p.call) ? ((Math.round(p.call) % 1440) + 1440) % 1440 : null});
    const T = kind === 'call' ? p.items.filter(x => x.length > 3).map(x => x[9]) : kind === 'line' ? p.days.flatMap(d => d[3].map(s => s[8])) : []; return {...c, b:T.slice(0, 6).map(x => BAR[x] || 'a').join('')};
  }
  const ends = p => { const d = [p.date, ...list(p.days).map(d => d[1])].filter(isDate).sort().pop(); return Math.floor((d ? new Date(d + 'T12:00').getTime() : Date.now() + 46 * 864e5) / 1000); };
  async function put(kind, p, code, r, quiet){ const a = await L.put({id:r.i, pw:r.w, card:card(kind, p), box:await L.seal(code, r), ends:ends(p), quiet}); if (a.status !== 200) throw Object.assign(Error('not kept'), {status:a.status}); return {...r, u:a.u}; }

  /* ---------- who changed ---------- */
  function people(p){
    const N = Number.isFinite, M = new Map();
    list(p.cast).forEach(c => M.set('c' + c[1], {name:c[2] || title(c[1]), hold:c[3] === 'Hold', sc:list(c[4]).join(', '), times:[['Pickup', c[5]], ['Makeup', c[6]], ['Ready', c[7]]].filter(t => N(t[1]))}));
    list(p.crew).forEach(q => list(q[1]).forEach(c => M.set('w' + q[0] + c[0] + c[1], {name:c[1] || c[0], times:N(c[2]) ? [['Call', c[2]]] : []})));
    for (const x of M.values()) if (!x.hold && !x.times.length && N(p.call)) x.times = [['Crew call', p.call]]; return M;
  }
  const PARTS = {call:'Crew call', places:'Locations', going:'Getting there', items:'Scenes', facts:'Day times', need:'Needed today', bg:'Background', notes:'Notes', next:'Next day', meals:'Meals', radio:'Radio channels', late:'Late numbers', date:'Date'};
  function changes(a, b){
    if (!b.items) return {who:[], parts:[]}; const A = people(a), B = people(b), who = [];
    for (const [k, y] of B){ const x = A.get(k); if (!x){ who.push([y.name, 'New on this sheet']); continue; }
      if (x.hold !== y.hold){ who.push([y.name, y.hold ? 'Now on hold' : 'Now working']); continue; }
      const d = y.times.map(([n, t]) => { const o = x.times.find(q => q[0] === n); return !o ? n + ' ' + clock(t) : o[1] !== t ? n + ' ' + clock(t) + ', was ' + clock(o[1]) : ''; }).filter(Boolean), gone = x.times.filter(t => !y.times.some(q => q[0] === t[0]));
      if (d.length || gone.length) who.push([y.name, d[0] || 'No ' + gone[0][0].toLowerCase()]); else if (x.sc !== y.sc) who.push([y.name, 'Scenes ' + y.sc]); }
    for (const [k, x] of A) if (!B.has(k)) who.push([x.name, 'Not on it now']);
    return {who, parts:Object.keys(PARTS).filter(k => JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null)).map(k => PARTS[k])};
  }
  const brief = d => d.who.length > 5 ? 'Times changed for ' + d.who.length + ' people.' : d.who.length ? 'Changed: ' + d.who.map(x => x[0]).join(', ') + '.' : d.parts.length ? 'Changed: ' + d.parts.join(', ') + '.' : '';
  const ago = t => { const d = new Date(t * 1000), day = x => new Date(x).setHours(0, 0, 0, 0), n = Math.round((day(Date.now()) - day(d)) / 864e5); return n < 1 ? 'at ' + d.toLocaleTimeString('en-US', {hour:'numeric', minute:'2-digit'}) : n === 1 ? 'yesterday' : 'on ' + d.toLocaleDateString('en-US', {weekday:'long', month:'long', day:'numeric'}); };
  function words(kind, p, news){
    if (kind !== 'call') return (news ? 'New ' : 'Here is the ') + NAME[PAGE[kind]] + (kind === 'shots' && p.name ? ' for ' + p.name : '') + '.';
    const n = list(p.cast).length + list(p.crew).length; return [(news ? 'New call sheet for ' : 'Call sheet for ') + (isDate(p.date) ? long(p.date) : 'Day ' + p.n) + '.', news || (Number.isFinite(p.call) ? 'Crew call ' + clock(p.call) + '.' : ''), n ? 'Tap your name to see your day.' : ''].filter(Boolean).join(' ');
  }
  const same = (a, b) => JSON.stringify({...a, t:0}) === JSON.stringify({...b, t:0});

  /* ---------- the panel ---------- */
  const box = document.createElement('div'); box.id = 'mk-send'; box.hidden = true; box.setAttribute('role', 'dialog'); document.body.append(box);
  let S = null, from = null; const $ = s => box.querySelector(s);
  function shut(back){ if (box.hidden) return; box.hidden = true; box.textContent = ''; S = null; from?.setAttribute('aria-expanded', 'false'); if (back) from?.focus({preventScroll:true}); }
  function place2(){ const r = from.getBoundingClientRect(), w = box.offsetWidth; box.style.left = Math.min(Math.max(12, r.right - w), innerWidth - w - 12) + 'px'; box.style.top = document.querySelector('.hud.top').getBoundingClientRect().bottom + 6 + 'px'; }
  const row = (n, t) => '<div class="who"><b>' + esc(n) + '</b><span>' + esc(t) + '</span></div>', btn = (k, t, c = '') => '<button type="button" data-do="' + k + '"' + (c ? ' class="' + c + '"' : '') + '>' + t + '</button>';
  function draw(){
    const s = S, typed = $('textarea')?.value, wait = s.busy ? ' disabled' : ''; let h = '';
    if (s.view === 'qr') h = '<div class="qr">' + s.svg + '</div><div class="act">' + btn('print', 'PDF to print', 'go') + btn('back', 'Back') + '</div>';
    else if (s.view === 'down') h = '<h3>Take this link down?</h3><p>Nobody will be able to open it.</p><div class="act">' + btn('gone', 'Take it down', 'go') + btn('back', 'Keep it') + '</div>';
    else if (s.diff) h = '<h3>Changed since you sent it ' + esc(ago(s.old.t)) + '</h3>' + s.diff.who.slice(0, 6).map(x => row(x[0], x[1])).join('') + (s.diff.who.length > 6 ? row('And ' + (s.diff.who.length - 6) + ' more', '') : '') + (!s.diff.who.length && s.diff.parts.length ? row(s.diff.parts.join(', '), '') : '') + '<div class="act">' + btn('update', s.busy ? 'Updating…' : 'Update the link', 'go') + '</div>' + (s.why ? '<p role="alert">' + s.why + '</p>' : '');
    else h = '<h3 id="mk-send-h">Message</h3><textarea rows="4" aria-labelledby="mk-send-h"></textarea><div class="act">' + (MW.NATIVE || navigator.share ? btn('share', 'Send…', 'go') + btn('copy', 'Copy') : btn('copy', 'Copy', 'go')) + '<a data-do="see" target="_blank" rel="noopener"' + (s.url ? ' href="' + esc(s.url) + '"' : '') + '>See it</a></div>' +
      (s.r ? '<div class="more">' + btn('qr', 'QR code') + btn('ask', 'Take it down') + '</div><button type="button" class="sw" role="switch" data-do="title" aria-checked="' + !kept().hide + '">Title on the picture<i></i></button>' : '');
    box.innerHTML = h; if (wait) box.querySelectorAll('.act button,.more button,.sw').forEach(b => { b.disabled = true; });
    const t = $('textarea'); if (t) t.value = typed ?? s.msg; place2();
  }
  async function open(kind, button){
    if (!box.hidden && S?.kind === kind) return shut(true); shut();
    let p; try { p = gather(kind); } catch (e){ return MW.toast(e.message, 5000); }
    from = button; const s = S = {kind, p, slot:kind + ':' + (p.id ?? ''), busy:true, script:MW.state.id}; s.r = own(s.slot); s.msg = words(kind, p, s.r?.n || '');
    box.setAttribute('aria-label', 'Send ' + NAME[PAGE[kind]]); box.hidden = false; button.setAttribute('aria-expanded', 'true'); draw(); (MW.NATIVE || !matchMedia('(pointer:coarse)').matches) && $('textarea').focus({preventScroll:true});
    const bad = kind === 'call' ? calls.check() : 0; if (bad) MW.toast(plural(bad, 'warning') + ' on this day', 5000);
    const on = () => S === s && MW.state.id === s.script;
    try {
      s.code = await pack(kind, p); const a = s.r && await L.look(s.r.i); if (!on()) return;
      if (a?.status === 200){
        let old = null; try { old = (await L.unpack(await L.unseal(a.box, s.r)))[2]; } catch {} if (!on()) return; s.r.u = a.u;
        if (old && same(old, p)){ s.url = url(s.r); s.busy = false; return draw(); }
        if (old && s.r.s){ s.old = old; s.diff = changes(old, p); s.busy = false; return draw(); }
      } else if (a?.status === 404) s.r = null; // it ran out or was taken down: a new one
      else if (a) throw Object.assign(Error('not reached'), {status:a.status});
      const r = await put(kind, p, s.code, s.r || L.fresh(), !!s.r); if (!on()) return; s.r = r; keep(s.slot, r); s.url = url(r);
    } catch (e){
      if (!on()) return; if (e.status === undefined) console.error(e);
      s.r = null; try { s.url = whole(kind, s.code); } catch (x){ shut(); return MW.toast(e.status === 0 ? 'No internet. Send the PDF instead' : x.message, 6000); }
    }
    s.busy = false; draw();
  }
  async function update(){
    const s = S; s.busy = true; s.why = ''; draw();
    try { const n = brief(s.diff) || 'It has changed.', r = await put(s.kind, s.p, s.code, s.r); r.n = n; keep(s.slot, r); if (S !== s) return; s.r = r; s.diff = null; s.url = url(r); s.msg = words(s.kind, s.p, n); }
    catch (e){ if (S !== s) return; s.why = e.status === 429 ? 'Too many changes at once. Try again in an hour.' : 'Could not reach the internet. Try again.'; }
    s.busy = false; draw();
  }
  function passed(s){ if (s.r){ const r = {...s.r, s:1}; delete r.n; s.r = r; keep(s.slot, r); } }
  async function share(s, b){
    const text = $('textarea').value.trim();
    if (MW.NATIVE){ const r = b.getBoundingClientRect(); window.webkit.messageHandlers.mw.postMessage({type:'share', text, url:s.url, x:r.x, y:r.y, w:r.width, h:r.height}); return passed(s); }
    try { await navigator.share({text, url:s.url}); passed(s); shut(); } catch (e){ if (e.name !== 'AbortError'){ console.error(e); MW.toast('Could not open it. Use Copy', 5000); } }
  }
  async function copy(s){
    const text = [$('textarea').value.trim(), s.url].filter(Boolean).join('\n');
    try { if (MW.NATIVE) window.webkit.messageHandlers.mw.postMessage({type:'copy', text}); else await navigator.clipboard.writeText(text); passed(s); MW.toast('Copied', 2500); } catch (e){ console.error(e); MW.toast('Could not copy it. Send the PDF instead', 6000); }
  }
  // a page to print or tape up
  async function print(s){
    try {
      const Q = window.MWQR(s.url), F = await faces(), n = v => v.toFixed(2), P = MW.pdfExport.pdfString, at = 396 / Q.length; let raw = '0.07 g\n';
      const mid = (t, y, size, face) => { raw += 'BT /' + face + ' ' + size + ' Tf 1 0 0 1 ' + n(306 - span(t, size, face) / 2) + ' ' + n(792 - y) + ' Tm ' + P(t) + ' Tj ET\n'; };
      const name = kept().hide ? '' : s.p.title.toUpperCase(), T = name ? wrap(name, 480, 24, 'F21').slice(0, 2) : []; T.forEach((t, i) => mid(t, 84 + i * 29, 24, 'F21'));
      mid(s.kind === 'call' ? ['Call sheet', 'Day ' + s.p.n, isDate(s.p.date) && long(s.p.date)].filter(Boolean).join(', ') : NAME[PAGE[s.kind]].replace(/^./, c => c.toUpperCase()), 150, 17, 'F20');
      Q.forEach((r, y) => r.forEach((on, x) => { if (on) raw += n(108 + x * at) + ' ' + n(792 - 200 - (y + 1) * at) + ' ' + n(at + .05) + ' ' + n(at + .05) + ' re f\n'; }));
      mid('Point your phone camera here', 644, 20, 'F21'); if (s.kind === 'call') mid('Tap your name to see your day', 670, 15, 'F20');
      const what = (s.kind === 'call' ? 'Call Sheet Day ' + s.p.n : NAME[PAGE[s.kind]].replace(/\b\w/g, c => c.toUpperCase())) + ' QR', bytes = MW.pdfExport.writePdf([{items:[], raw}], (name || 'Movie Maker') + ' ' + what, F), a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([bytes], {type:'application/pdf'})); a.download = (MW.safeName ? MW.safeName() : 'Movie Maker') + ' ' + what + '.pdf'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); passed(s);
      if (!MW.NATIVE) MW.toast('PDF saved to your Downloads', 3500);
    } catch (e){ console.error(e); MW.toast('Could not make the PDF. Try again.', 4000); }
  }
  box.onclick = async e => {
    const b = e.target.closest('[data-do]'), s = S; if (!b || !s) return; const k = b.dataset.do;
    if (k === 'share') share(s, b); else if (k === 'copy') copy(s); else if (k === 'update') update(); else if (k === 'print') print(s);
    else if (k === 'qr'){ const Q = window.MWQR(s.url); if (!Q) return; s.msg = $('textarea').value; s.svg = '<svg role="img" aria-label="QR code" viewBox="-3 -3 43 43" shape-rendering="crispEdges"><path fill="#fff" d="M-3-3h43v43h-43z"/><path d="' + Q.map((r, y) => r.map((on, x) => on ? 'M' + x + ' ' + y + 'h1v1h-1z' : '').join('')).join('') + '"/></svg>'; s.view = 'qr'; draw(); $('.go').focus(); }
    else if (k === 'ask'){ s.msg = $('textarea').value; s.view = 'down'; draw(); $('[data-do=back]').focus(); }
    else if (k === 'back'){ s.view = ''; draw(); $('textarea').focus(); }
    else if (k === 'title' || k === 'gone'){
      const gone = k === 'gone', hide = kept().hide; if (!gone) keep('hide', hide ? 0 : 1); s.busy = true; s.msg = $('textarea')?.value ?? s.msg; draw();
      try {
        if (gone){ const a = await L.put({id:s.r.i, pw:s.r.w, gone:true}); if (a.status !== 200) throw Error('not taken down'); keep(s.slot, null); if (S === s) shut(true); return MW.toast('The link is down', 3500); }
        const r = await put(s.kind, s.p, s.code, s.r, true); s.r = r; keep(s.slot, r);
      } catch { if (!gone) keep('hide', hide); MW.toast('Could not reach the internet. Try again', 5000); }
      s.busy = false; if (S === s){ draw(); $(gone ? '.go' : '.sw')?.focus(); }
    }
  };
  box.onkeydown = e => { if (e.key === 'Escape'){ e.preventDefault(); shut(true); } e.stopPropagation(); };
  document.addEventListener('pointerdown', e => { if (!box.contains(e.target) && !from?.contains(e.target)) shut(); });
  addEventListener('resize', () => { if (!box.hidden) place2(); }); MW.on?.('document-ready', () => shut());
  return {open, shut, make:async kind => whole(kind, await pack(kind, gather(kind)))};
});
