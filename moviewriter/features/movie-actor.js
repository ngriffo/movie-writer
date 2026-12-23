/* Movie Actor — the acting side of the same script.
   The logo goes Writer, Maker, Actor. Lines reads everyone else's lines aloud and waits for yours.
   Table Read reads the whole script. Sides saves the script pages for one part.
   A line is one speech: everything under one character cue. The part you play stays on this computer. */
(() => {
  const MW = window.MW;
  if (!MW || MW.NATIVE || !MW.maker || !MW.insights) return;
  const $ = s => document.querySelector(s), body = document.body, main = $('#main');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const title = MW.maker.title;
  let on = false, tab = 'lines', me = '', data = null, stale = true;

  /* ================= the script as speeches ================= */
  function read(){
    const D = MW.maker.read(), heads = new Map(D.scenes.map(s => [s.b, s]));
    const scenes = []; let sc = null, sp = null, skip = false;
    const open = s => { sc = {n:s ? s.label : '', name:s ? s.home.name : 'Opening', when:s ? [s.ie, s.time && title(s.time)].filter(Boolean).join(' · ') : '', items:[]}; scenes.push(sc); sp = null; };
    for (const b of MW.blocks()){
      const t = b.dataset.t, x = MW.textOf(b).trim();
      if (t === 'scene' && MW.isSceneHeading(b)){ const s = heads.get(b); skip = !s; if (s) open(s); continue; }
      if (skip || !x) continue;
      if (!sc) open(null);
      if (t === 'character'){ sp = {who:MW.cleanChar(x), parts:[]}; if (sp.who) sc.items.push(sp); else sp = null; }
      else if ((t === 'dialogue' || t === 'parenthetical') && sp) sp.parts.push([t === 'dialogue', x]);
      else { sp = null; if (t === 'action' || t === 'shot' || t === 'scene') sc.items.push({who:'', parts:[[true, x]]}); }
    }
    const said = new Map();
    scenes.forEach(s => { s.items = s.items.filter(i => i.parts.some(p => p[0])); s.lines = s.items.filter(i => i.who); s.lines.forEach(l => { const k = l.who + '\n' + words(l), n = said.get(k) || 0; said.set(k, n + 1); l.id = k + '\n' + n; }); }); // a recording belongs to these words, so only a changed line asks for a new one
    const cast = new Map();
    scenes.forEach(s => s.lines.forEach(l => { const c = cast.get(l.who) || cast.set(l.who, {key:l.who, lines:0, scenes:new Set()}).get(l.who); c.lines++; c.scenes.add(s); }));
    data = {scenes, cast:[...cast.values()].sort((a, b) => b.lines - a.lines)}; stale = false;
    if (me && !cast.has(me)) me = '';
  }
  const mine = s => s.lines.filter(l => l.who === me);
  const listed = () => tab === 'read' || !me ? data.scenes.filter(s => s.items.length) : data.scenes.filter(s => mine(s).length);
  const words = l => l.parts.filter(p => p[0]).map(p => p[1]).join(' ');
  const parts = (l, f = esc) => l.parts.map(([said, x]) => said ? f(x) : '<i>' + esc(x) + '</i>').join(' ');
  const letters = x => esc(x.replace(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’]*/gu, w => { const c = [...w]; return c[0] + '·'.repeat(c.length - 1); }));

  // which part, for which script, on this computer only
  const KEY = 'mw.actor';
  const kept = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
  const keep = f => { try { const v = kept(); f(v); localStorage.setItem(KEY, JSON.stringify(v)); } catch {} };
  let mode = ['show', 'letters', 'hide'].includes(kept().mode) ? kept().mode : 'show', spare = kept().spare === true;

  /* ================= the screen ================= */
  const tabs = document.createElement('div');
  tabs.className = 'document-tabs mk-tabs ac-tabs'; tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Movie Actor'); tabs.hidden = true;
  tabs.innerHTML = [['lines', 'Lines'], ['read', 'Table Read'], ['sides', 'Sides'], ['tape', 'Self Tape']].map(([k, n]) => '<button type="button" role="tab" data-ac="' + k + '" aria-controls="movie-actor">' + n + '</button>').join('');
  ($('.mk-tabs') || $('.document-tabs')).after(tabs);
  const voices = document.createElement('button');
  voices.type = 'button'; voices.id = 'ac-voices'; voices.textContent = 'Voices'; voices.hidden = true;
  voices.onclick = () => show('voices');
  $('.hud.top .tools').before(voices);
  const root = document.createElement('section');
  root.id = 'movie-actor'; root.hidden = true; root.setAttribute('aria-label', 'Movie Actor');
  // the phone has its own top: logo, part, X, and the tabs under them
  root.innerHTML = '<span class="ac-logo" role="img" aria-label="Movie Actor"></span><button type="button" class="ac-x" aria-label="Back to Movie Writer"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><div class="ac-ptabs"><div role="tablist" aria-label="Movie Actor">' + tabs.innerHTML + '</div><button type="button" class="ac-pv" data-ac="voices">Voices</button></div>' +
    '<div class="mk-side"><div class="ac-part"><select aria-label="Your part"></select></div><div class="mk-rows"></div></div><div class="ac-view"><div class="ac-head"><b></b><select aria-label="Scene"></select><span></span></div><div class="ac-page" tabindex="-1"></div><div class="ac-bar"></div></div><div class="ac-view ac-over" hidden></div>';
  body.append(root);
  const pick = root.querySelector('.ac-part select'), jump = root.querySelector('.ac-head select'), rows = root.querySelector('.mk-rows'), page = root.querySelector('.ac-page'), bar = root.querySelector('.ac-bar'), over = root.querySelector('.ac-over'), head = root.querySelector('.ac-head');

  /* ================= running ================= */
  // turns: [{cues, line}]; at: which turn; cue: which cue is being read (-1 before Start, cues.length when it is your turn)
  let run = null, tok = 0, lock = null;
  // Hands-free: the microphone hears when you stop talking. Open from Start to the end of the scene, off at all other times.
  // Kept open under the reader's voice on purpose: opening it for each line makes an iPhone play the voice quietly
  const canHear = () => !!navigator.mediaDevices?.getUserMedia;
  let hands = canHear() && kept().hands === true, ears = null, earsCome = null;
  const fetchEars = () => earsCome = earsCome || import('./hands-free.mjs').then(m => ears = m.ear()).catch(() => { earsCome = null; });
  const deaf = () => ears?.end();
  async function hear(mineNow){ // true once it is listening
    let why = '';
    try { if (!ears) await fetchEars(); if (tok !== mineNow) return false; await ears.open(); }
    catch (e){ why = e?.name || 'Error'; }
    if (tok !== mineNow || !hands){ if (!run?.going || !hands) deaf(); return false; }
    if (ears?.on) return true;
    hands = false; MW.toast(why === 'NotAllowedError' ? 'Hands-free needs the microphone. Allow it for this site, then try again' : 'No microphone found. Tap Next line instead');
    return false;
  }
  function handsFree(){
    hands = !hands; keep(v => { v.hands = hands; });
    if (!hands) deaf(); else fetchEars();
    if (hands && run.going) play(); else paint();
  }
  /* The other parts read by a real person, and Self Tape. Both arrive after the page does */
  let V = null, T = null, coming = null, tapeComing = null;
  const usingRecorded = () => kept().recorded?.[MW.state.id] === true, session = t => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch {} };
  const useRecorded = (yes, id = MW.state.id) => keep(v => { v.recorded = v.recorded || {}; if (yes) v.recorded[id] = true; else delete v.recorded[id]; });
  const shush = () => { MW.insights.sayStop(); V?.stop(); };
  function say(l, done){ if (usingRecorded() && V?.have(l.id)) V.play(l, ok => ok ? done() : MW.insights.say(l.who, words(l), done)); else MW.insights.say(l.who, words(l), done); }
  const layer = x => { if (over.hidden !== !x) over.hidden = !x; root.querySelector('.mk-side').inert = root.querySelector('.ac-view').inert = !!x; html(over, x); const me = over.querySelector('.ac-mine'); if (me) me.scrollIntoView({block:'center'}); };
  const A = {root, page, bar, esc, plural, title, parts, letters, words, awake, session, kept, keep, usingRecorded, useRecorded, own:matchMedia('(pointer:coarse)').matches ? 'Phone' : 'Computer',
    html:(...a) => html(...a), button:(...a) => button(...a), choice:(...a) => choice(...a), setHead:(...a) => setHead(...a), me:() => me, doc:() => MW.state.id, over:layer, redraw:() => draw(), hush:() => hush(),
    say:(l, done) => MW.insights.say(l.who, words(l), done), hushSay:() => MW.insights.sayStop(), wake:() => MW.insights.sayWake(), busy:() => !!V?.busy, ready:s => !!V?.ready(s), others:s => V.others(s), have:id => V.have(id), clip:l => V.clip(l), recordParts:s => V.record(s)};
  const fetchVoices = () => coming = coming || import('./actor-voices.mjs').then(async m => { const x = m.voices(A); await x.load(MW.state.id); V = x; if (on) paint(); }).catch(() => { coming = null; });
  const fetchTape = () => tapeComing = tapeComing || fetchVoices().then(() => import('./self-tape.mjs')).then(async m => { const x = m.selfTape(A); await x.load(MW.state.id); T = x; if (on) paint(); }).catch(() => { tapeComing = null; if (on && tab === 'tape') MW.toast('Self Tape did not load. Check the connection, then try again'); });
  function hush(){
    deaf(); tok++; shush();
    if (run && run.going){ run.going = false; if (on) paint(); }
  }
  async function awake(yes){
    try {
      if (yes && !lock && navigator.wakeLock && !document.hidden){ lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
      else if (!yes && lock) await lock.release();
    } catch { lock = null; }
  }
  function lineUp(s, only){
    const turns = []; let cues = [];
    s.lines.forEach((l, i) => {
      if (l.who !== me) return cues.push(l);
      if (!only || only.includes(l)) turns.push({cues:only ? (i && s.lines[i - 1].who !== me ? [s.lines[i - 1]] : []) : cues, line:l});
      cues = [];
    });
    return turns;
  }
  function load(s, only){
    tok++; shush();
    if (tab === 'read') run = {s, items:s.items.filter(i => i.who || !spare), at:0, going:false};
    else run = {s, turns:lineUp(s, only), at:0, cue:-1, peeked:new Set(), open:false, eased:false, going:false, over:false};
  }
  function start(s, only){ load(s, only); play(); }
  function play(){
    MW.insights.stop(true); awake(true); session(hands && tab === 'lines' || !usingRecorded() ? 'auto' : 'playback'); if (usingRecorded()) V?.wake();
    run.going = true; const mineNow = ++tok;
    if (tab === 'read'){
      const next = () => {
        if (tok !== mineNow || !on) return;
        const i = run.items[run.at];
        if (!i){
          const L = listed().filter(s => !spare || s.lines.length), s = L[L.indexOf(run.s) + 1] || data.scenes.slice(data.scenes.indexOf(run.s) + 1).find(x => spare ? x.lines.length : x.items.length);
          if (!s){ load(run.s); awake(false); return draw(); }
          load(s); return play();
        }
        paint(); say(i, () => { if (tok === mineNow){ run.at++; next(); } });
      };
      draw(); next(); return;
    }
    if (run.cue < 0) run.cue = 0;
    const next = () => {
      if (tok !== mineNow || !on) return;
      const t = run.turns[run.at], c = t.cues[run.cue]; paint();
      if (c) say(c, () => { if (tok === mineNow){ run.cue++; next(); } });
      else if (hands && ears?.on) ears.wait(words(t.line).split(/\s+/).length, () => { if (tok === mineNow && hands) go(); });
    };
    draw();
    if (!hands || ears?.on) return next();
    MW.insights.sayWake(); hear(mineNow).then(() => { if (tok === mineNow) next(); });
  }
  function go(){ // the big button
    if (!run || tab === 'tape') return;
    if (tab === 'read') return run.going ? hush() : play();
    if (run.over) return nextScene();
    if (!run.going) return play();
    if (mode === 'show') run.eased = true;
    if (run.at + 1 >= run.turns.length){ tok++; shush(); run.going = false; run.over = true; deaf(); awake(false); return draw(); }
    turn(run.at + 1);
  }
  function turn(at){ tok++; shush(); run.at = at; run.cue = 0; run.open = false; play(); }
  function back(){
    if (!run || tab === 'tape') return;
    if (tab === 'read'){ const was = run.going; run.at = Math.max(0, run.at - 1); return was ? play() : paint(); }
    if (run.over){ run.over = false; return turn(run.turns.length - 1); }
    turn(Math.max(0, run.at - (run.going || run.cue < 0 ? 1 : 0)));
  }
  function peek(){ if (!run || run.over || mode === 'show') return; run.peeked.add(run.turns[run.at].line); run.open = !run.open; paint(); }
  const after = () => { const L = listed(); return L[L.indexOf(run.s) + 1]; };
  function nextScene(){ const s = after(); if (s) start(s); }

  /* ================= drawing ================= */
  const speech = (l, cls = '') => '<div class="ac-say' + cls + '">' + (l.who ? '<b>' + esc(l.who) + '</b>' : '') + '<p>' + parts(l) + '</p></div>';
  const button = (k, label, cls = '') => '<button type="button" class="ac-b' + cls + '" data-k="' + k + '">' + label + '</button>';
  const choice = (key, now, list) => '<div class="ac-seg" role="group" aria-label="' + ({mode:'Your lines', spare:'Read', voices:'Other parts', tape:'My lines on screen', face:'Camera', cues:'Other parts'})[key] + '">' + list.map(([v, n]) => '<button type="button" data-' + key + '="' + v + '" aria-pressed="' + (v === now) + '">' + n + '</button>').join('') + '</div>';
  const html = (el, x) => { if (el._x !== x){ el.innerHTML = x; el._x = x; } };
  function setHead(a, b){ head.firstChild.textContent = a; jump.hidden = !run || tab === 'sides'; head.lastChild.textContent = b; head.hidden = !a && !b; }

  function draw(){
    if (!on) return;
    voices.setAttribute('aria-pressed', String(tab === 'voices')); if (tab !== 'tape') T?.leave();
    root.dataset.tab = tab;
    [...tabs.children, ...root.querySelectorAll('[data-ac]')].forEach(b => { const y = b.dataset.ac === tab; b.setAttribute('aria-selected', String(y)); b.tabIndex = y ? 0 : -1; });
    html(pick, '<option value="">Choose a part</option>' + data.cast.map(c => '<option value="' + esc(c.key) + '">' + esc(title(c.key)) + '</option>').join('')); pick.value = me;
    const L = me || tab === 'read' ? listed() : [];
    html(rows, L.map(s => { const n = tab === 'read' ? s.lines.length : mine(s).length;
      return '<button type="button" class="mk-row' + (run && run.s === s ? ' on' : '') + '"' + (run && run.s === s ? ' aria-current="true"' : '') + '><u>' + (s.n ? esc(String(s.n).padStart(2, '0')) : '') + '</u><b>' + esc(s.name) + '</b><i>' + esc(s.when) + '</i><em>' + (n ? plural(n, 'line') : '') + '</em></button>'; }).join(''));
    html(jump, L.map((s, i) => '<option value="' + i + '">' + esc((s.n ? s.n + '. ' : '') + s.name) + '</option>').join('')); jump.value = run ? L.indexOf(run.s) : '';
    rows.querySelector('.on')?.scrollIntoView({block:'nearest'});
    paint();
  }
  function paint(){
    if (!on) return;
    if (!data.cast.length){ setHead('', ''); html(page, '<div class="ac-empty"><h1>No lines yet</h1></div>'); html(bar, ''); T?.leave(); return; }
    if (tab === 'voices'){ setHead('', ''); return V ? V.page(page, bar, listed(), data.cast, A.own) : html(page, ''); }
    if (tab !== 'read' && !me){ T?.leave(); return who(); }
    if (tab === 'sides') return sides();
    if (!run) return;
    if (tab === 'tape') return T ? T.enter(run.s) : (html(page, ''), html(bar, ''));
    if (tab === 'read') return paintRead();
    run.over ? paintEnd() : paintLines();
  }
  function who(){
    setHead('', '');
    html(page, '<div class="ac-who"><h1>Who are you playing?</h1><table><thead><tr><th>Character</th><th>Lines</th><th>Scenes</th></tr></thead><tbody>' + data.cast.map(c => '<tr data-who="' + esc(c.key) + '"><td><button type="button">' + esc(title(c.key)) + '</button></td><td>' + c.lines + '</td><td>' + c.scenes.size + '</td></tr>').join('') + '</tbody></table></div>');
    html(bar, '');
  }
  function paintLines(){
    const t = run.turns[run.at], yours = run.going && run.cue >= t.cues.length, clear = mode === 'show' || run.open;
    setHead(run.s.name, 'Line ' + (run.at + 1) + ' of ' + run.turns.length);
    const line = clear ? parts(t.line) : mode === 'letters' ? parts(t.line, letters) : '<span class="ac-hid" aria-hidden="true">' + parts(t.line, letters) + '</span>';
    html(page, '<div class="ac-run">' + t.cues.map((c, i) => speech(c, run.going && i === run.cue ? ' now' : run.going && i < Math.min(run.cue, t.cues.length - 1) ? ' past' : '')).join('') + '<div class="ac-mine' + (yours ? ' yours' : '') + '"><b>' + esc(t.line.who) + '</b><p>' + line + '</p></div></div>');
    html(bar, choice('mode', mode, [['show', 'Show'], ['letters', 'First letters'], ['hide', 'Hide']]) + button('back', 'Back') + (mode === 'show' ? '' : button('peek', run.open ? 'Cover' : 'Peek')) + (canHear() ? button('hands', 'Hands-free', ' hf').replace('data-k', 'aria-pressed="' + hands + '" data-k') : '') + button('go', run.going ? 'Next line' : run.cue < 0 ? 'Start' : 'Go on', ' go'));
    follow(page.querySelector('.now') || page.querySelector('.ac-mine'));
  }
  function paintEnd(){
    const missed = run.turns.map(t => t.line).filter(l => run.peeked.has(l)), n = missed.length;
    setHead('', '');
    html(page, '<div class="ac-end"><h1>' + (run.s.n ? 'Scene ' + esc(run.s.n) + ' done' : 'Scene done') + '</h1>' + (n ? '<p>You peeked at ' + n + ' of ' + plural(run.turns.length, 'line') + '.</p>' + missed.map(l => '<div class="ac-mine yours"><b>' + esc(l.who) + '</b><p>' + parts(l) + '</p></div>').join('') : '') +
      '<div class="ac-btns">' + button('again', 'Run the scene again') + (n ? button('missed', n === 1 ? 'Just that line' : 'Just those lines') : '') + (after() ? button('go', 'Next scene', ' go') : '') + '</div></div>');
    html(bar, ''); page.scrollTop = 0;
  }
  function paintRead(){
    setHead(run.s.name, run.s.when);
    html(page, '<div class="ac-run">' + run.items.map((l, i) => speech(l, (l.who ? '' : ' act') + (run.going && i === run.at ? ' now' : run.going && i < run.at ? ' past' : ''))).join('') + '</div>');
    html(bar, choice('spare', String(spare), [['false', 'Everything'], ['true', 'Dialogue only']]) + button('back', 'Back') + button('skip', 'Next') + button('go', run.going ? 'Pause' : run.at ? 'Go on' : 'Start', ' go'));
    follow(page.querySelector('.now'));
  }
  function sides(){
    const L = MW.insights.sidesList(me);
    setHead('', '');
    html(page, '<div class="ac-who"><h1>' + esc(title(me)) + '</h1><table><thead><tr><th>Scene</th><th>Lines</th><th>Page</th></tr></thead><tbody>' + L.map(s => '<tr><td>' + esc((s.n ? s.n + '   ' : '') + s.head) + '</td><td>' + (s.lines || 'Silent') + '</td><td>' + esc(s.page) + '</td></tr>').join('') + '</tbody></table></div>');
    html(bar, button('pdf', 'Save PDF', ' go'));
  }
  function follow(el){
    if (!el) return;
    const a = el.getBoundingClientRect(), v = page.getBoundingClientRect(), k = bar.getBoundingClientRect(), end = k.height ? Math.min(v.bottom, k.top) : v.bottom, my = page.querySelector('.ac-mine')?.getBoundingClientRect();
    if (my && page.scrollHeight <= page.clientHeight) return;
    // keep your own line in sight too when both fit
    const low = my && my.bottom - a.top < end - v.top - 40 ? my.bottom : a.bottom;
    if (a.top < v.top + 10) page.scrollTop += a.top - v.top - 24; else if (low > end - 10) page.scrollTop += Math.min(low - end + 24, a.top - v.top - 24);
  }

  /* ================= hands ================= */
  function choose(k){
    me = k; keep(v => { v.parts = v.parts || {}; if (k) v.parts[MW.state.id] = k; else delete v.parts[MW.state.id]; });
    T?.leave(); run = null; tok++; deaf(); shush(); aim(); draw(); page.scrollTop = 0;
  }
  function aim(want){ // a scene ready to go
    if (tab === 'sides' || tab === 'voices' || (tab !== 'read' && !me)){ run = null; return; }
    const L = listed(), s = L.includes(want) ? want : L[0]; if (s) load(s); else run = null;
  }
  function show(k){
    if (!on) enter(); if (!on || k === tab && run || V && !V.free() || T?.rolling) return;
    if (k === 'tape') fetchTape();
    const was = run?.s; hush(); awake(false); tab = k; if (stale) read(); aim(was); draw(); page.scrollTop = 0;
  }
  function pdf(){ if (!me){ show('sides'); return; } MW.insights.sides(me); }
  tabs.onclick = e => { const b = e.target.closest('[data-ac]'); if (b) show(b.dataset.ac); };
  tabs.onkeydown = root.querySelector('.ac-ptabs [role=tablist]').onkeydown = e => { if (!/^Arrow(Left|Right)$/.test(e.key)) return; e.preventDefault(); const L = [...e.currentTarget.children], b = L[(L.indexOf(e.target) + (e.key === 'ArrowRight' ? 1 : L.length - 1) + L.length) % L.length]; b.focus(); show(b.dataset.ac); };
  pick.onchange = () => choose(pick.value);
  function open(s){ if (!s) return; if (tab === 'sides' || tab === 'voices') tab = 'lines'; deaf(); load(s); awake(false); draw(); page.scrollTop = 0; }
  rows.onclick = e => { const b = e.target.closest('.mk-row'); if (b) open(listed()[[...rows.children].indexOf(b)]); };
  jump.onchange = () => open(listed()[+jump.value]);
  root.querySelector('.ac-x').onclick = () => leave();
  root.addEventListener('click', e => {
    const p = e.target.closest('[data-ac]'); if (p) return show(p.dataset.ac);
    const w = e.target.closest('[data-who]'); if (w) return choose(w.dataset.who);
    const m = e.target.closest('[data-mode]'); if (m){ mode = m.dataset.mode; run.open = false; keep(v => { v.mode = mode; }); return paint(); }
    const d = e.target.closest('[data-spare]'); if (d){ const s = run.s; hush(); spare = d.dataset.spare === 'true'; keep(v => { v.spare = spare; }); load(s); return draw(); }
    const o = e.target.closest('[data-voices]'); if (o){ useRecorded(o.dataset.voices === 'rec'); return paint(); }
    const t = e.target.closest('[data-tape],[data-face],[data-cues]'); if (t){ const k = ['tape', 'face', 'cues'].find(k => t.dataset[k]); return T.choose(k, t.dataset[k]); }
    const b = e.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k;
    if (/^v-/.test(k)){ if (k === 'v-cast') return MW.insights.castVoices(); const s = listed().filter(s => V.others(s).length)[[...page.querySelectorAll('.ac-sc')].indexOf(b.closest('.ac-sc'))]; return k === 'v-rec' ? V.record(s) : V.open(s); }
    if (V?.key(k) || T?.key(k, b)) return void (!b.isConnected && root.querySelector('[data-k="' + k + '"]')?.focus({preventScroll:true}));
    ({go, back, peek, pdf, hands:handsFree, again:() => start(run.s), missed:() => start(run.s, run.turns.map(t => t.line).filter(l => run.peeked.has(l))),
      skip:() => { const was = run.going; if (run.at + 1 < run.items.length || was) run.at++; was ? play() : paint(); }})[b.dataset.k]();
    // redrawing the bar takes the pressed button away; the keyboard stays where it was
    if (!b.isConnected) root.querySelector('[data-k="' + b.dataset.k + '"]')?.focus({preventScroll:true});
  });
  const typing = e => !on || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]') || !(e.target === body || root.contains(e.target)) || e.target === pick || e.target === jump;
  const space = e => e.key === ' ' && !typing(e) && !(e.target.closest('button') && !e.target.closest('.go,.mk-row'));
  addEventListener('keydown', e => {
    if (!on) return;
    const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
    if (mod){
      if (k === 'p'){ e.preventDefault(); e.stopImmediatePropagation(); pdf(); }
      else if (k === 'z'){ e.preventDefault(); e.stopImmediatePropagation(); } // the script is not in sight, so nothing in it is undone
      else if (k === 'r' && e.shiftKey){ e.preventDefault(); e.stopImmediatePropagation(); show('read'); }
      else if (k === 'f') leave();
      return;
    }
    if (space(e)){ e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat || T?.space()) return; if (V?.hot) over.querySelector('.go').click(); else if (run && !V?.busy) go(); }
    else if (V?.busy || tab === 'tape') return;
    else if (/^Arrow(Left|Right)$/.test(e.key) && !typing(e) && run){ e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return; if (e.key === 'ArrowLeft') back(); else if (tab === 'lines') go(); else root.querySelector('[data-k=skip]')?.click(); }
  }, true);
  addEventListener('keyup', e => { if (on && space(e)){ e.preventDefault(); e.stopImmediatePropagation(); } }, true); // a focused button would press itself again

  /* ================= changing sides ================= */
  function enter(part){
    if (on){ if (part) choose(part); return; }
    MW.maker.leave(); MW.board.close(); MW.insights.close(); MW.insights.stop(true); MW.closeModals();
    if (body.classList.contains('focus')) MW.ACTIONS.focus();
    document.activeElement?.blur?.();
    on = true; tab = 'lines'; me = part || kept().parts?.[MW.state.id] || '';
    body.classList.add('actor'); MW.maker.logo(); main.inert = true;
    root.hidden = tabs.hidden = voices.hidden = false;
    if (hands) fetchEars();
    fetchVoices();
    read(); if (part && me) choose(me); else { aim(); draw(); }
  }
  function leave(){
    if (!on) return;
    V?.drop(); T?.leave(); hush(); awake(false); session('auto'); on = false; run = null;
    body.classList.remove('actor'); MW.maker.logo();
    $('.ins-cast')?.classList.remove('open');
    root.hidden = tabs.hidden = voices.hidden = true;
    main.inert = body.matches('.board-open,.ins-dash-on');
  }
  document.addEventListener('visibilitychange', () => { if (!on) return; if (!document.hidden) return T?.back(); hush(); if (V?.hot) V.halt(); T?.hide(); });
  addEventListener('pagehide', () => { if (on){ hush(); T?.hide(); } });
  MW.on('forget', id => { useRecorded(false, id); import('./actor-voices.mjs').then(m => m.shelf.forget(id)).catch(() => {}); });
  MW.on('document-view', v => { if (v !== 'script') leave(); });
  MW.on('palette', it => { if (on && (it.kind === 'scene' || !/^(file|movie maker|movie actor)$/i.test(it.c.group) || /title page/i.test(it.c.label))) leave(); });
  MW.on('load', () => { stale = true; tok++; deaf(); V?.drop(); T?.leave(); shush(); run = null; V?.load(MW.state.id).then(() => { if (on) paint(); }); T?.load(MW.state.id); if (on) setTimeout(() => { if (!on) return; me = kept().parts?.[MW.state.id] || ''; read(); aim(); draw(); }); });
  // someone writing with you changed the script: pick it up once this scene is not being run
  MW.on('refresh', () => { stale = true; if (on) queueMicrotask(() => {
    if (!on || !stale || V?.busy || T?.rolling || T?.watching || run && (run.going || run.over || run.cue > 0)) return;
    const i = run ? data.scenes.indexOf(run.s) : 0; read(); aim(data.scenes[i]); draw(); }); });
  MW.addCommand('Movie Actor', () => enter(), '', 'Movie Actor');
  MW.addCommand('Run Lines', () => { enter(); show('lines'); }, '', 'Movie Actor');
  MW.addCommand('Self Tape', () => { enter(); show('tape'); }, '', 'Movie Actor');
  MW.addCommand('Record the Other Parts', () => { enter(); useRecorded(true); show('voices'); paint(); }, '', 'Movie Actor');
  MW.addCommand('Save Sides PDF', () => { enter(); pdf(); }, '', 'Movie Actor');
  MW.actor = {enter, leave, show, pdf, get on(){ return on; }, get tab(){ return tab; }, get part(){ return me && title(me); }};
})();
