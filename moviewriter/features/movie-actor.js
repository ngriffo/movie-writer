/* Movie Actor — the acting side of the same script.
   The logo goes Writer, Maker, Actor. Lines reads everyone else's lines aloud and waits for yours.
   Table Read reads the whole script. Sides saves the script pages for one part.
   A line is one speech: everything under one character cue. The part you play stays on this computer. */
(() => {
  const MW = window.MW;
  if (!MW || !MW.maker || !MW.insights) return;
  const $ = s => document.querySelector(s), body = document.body, main = $('#main');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const title = MW.maker.title;
  let on = false, tab = 'lines', me = '', data = null, stale = true;
  const study = MW.actorStudy; let found = null, day = null, queue = null, seeing = false, noting = null, off = new Set(), ready = null;
  // what there is for this part: its shoot days, the lines to work on, the lines that changed
  function finds(){
    if (found && found.me === me) return found; found = {me, days:[], work:[], news:[]}; if (!me) return found;
    try { found.days = MW.maker.daysFor(me); } catch (e){ console.error(e); }
    found.news = study.changes(MW.state.name, me, myLines()); return found;
  }
  const myLines = () => data.scenes.flatMap(s => s.lines.filter(l => l.who === me).map(l => ({scene:s.name, text:words(l), line:l})));
  const toWork = () => { const W = study.work.all(MW.state.id); return data.scenes.flatMap(s => s.lines).filter(l => l.who === me && Object.prototype.hasOwnProperty.call(W, l.id)); };
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const nextDay = () => finds().days.find(d => d.date && d.date >= today() && !d.hold) || null;
  const dated = (d, long) => d.date ? new Date(d.date + 'T12:00').toLocaleDateString('en-US', long ? {weekday:'long', month:'long', day:'numeric'} : {weekday:'short', month:'short', day:'numeric'}) : 'Day ' + d.n;
  // a run made of lines from all over the script
  const gather = (name, lines) => ({n:'', name, when:'', items:[], lines, turns:data.scenes.flatMap(s => lines.some(l => s.lines.includes(l)) ? lineUp(s, lines) : [])});

  /* ================= the script as speeches ================= */
  function read(){
    const D = MW.maker.read(), heads = new Map(D.scenes.map(s => [s.b, s]));
    const scenes = []; let sc = null, sp = null, skip = false;
    const open = s => { sc = {b:s ? s.b : null, n:s ? s.label : '', name:s ? s.home.name : 'Opening', when:s ? [s.ie, s.time && title(s.time)].filter(Boolean).join(' · ') : '', items:[]}; scenes.push(sc); sp = null; };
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
    study.follow(MW.state.id, scenes.flatMap(s => s.lines)); found = null;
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
    hands = false; MW.toast(why === 'NotAllowedError' ? MW.NATIVE ? 'Hands-free needs the microphone. Allow it in System Settings, Privacy & Security' : 'Hands-free needs the microphone. Allow it for this site, then try again' : 'No microphone found. Tap Next line instead');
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
    if (s.turns) return only ? s.turns.filter(t => only.includes(t.line)) : s.turns;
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
    awake(true); session(hands && tab === 'lines' || !usingRecorded() ? 'auto' : 'playback'); if (usingRecorded()) V?.wake();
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
    else { const l = run.turns[run.at].line, n = study.work.all(MW.state.id)[l.id]; if (n && !run.peeked.has(l)) study.work.set(MW.state.id, l.id, n - 1); } // twice without peeking and it is off the list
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
  function peek(){ if (!run || run.over || mode === 'show') return; const l = run.turns[run.at].line; if (!run.open){ run.peeked.add(l); study.work.set(MW.state.id, l.id, 2); } run.open = !run.open; paint(); }
  const after = () => { if (run.s.turns) return null; const L = queue || listed(); return L[L.indexOf(run.s) + 1]; };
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
    html(jump, (run && run.s.turns ? '<option value="">' + esc(run.s.name) + '</option>' : '') + L.map((s, i) => '<option value="' + i + '">' + esc((s.n ? s.n + '. ' : '') + s.name) + '</option>').join('')); jump.value = run ? L.indexOf(run.s) : '';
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
    seeing ? changed() : run.over ? paintEnd() : paintLines();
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
    html(page, '<div class="ac-run">' + more() + t.cues.map((c, i) => speech(c, run.going && i === run.cue ? ' now' : run.going && i < Math.min(run.cue, t.cues.length - 1) ? ' past' : '')).join('') + '<div class="ac-mine' + (yours ? ' yours' : '') + '"><b>' + esc(t.line.who) + '</b><p>' + line + '</p>' + noteOn(t.line) + '</div></div>');
    html(bar, choice('mode', mode, [['show', 'Show'], ['letters', 'First letters'], ['hide', 'Hide']]) + button('back', 'Back') + (mode === 'show' ? '' : button('peek', run.open ? 'Cover' : 'Peek')) + (canHear() ? button('hands', 'Hands-free', ' hf').replace('data-k', 'aria-pressed="' + hands + '" data-k') : '') + button('go', run.going ? 'Next line' : run.cue < 0 ? 'Start' : 'Go on', ' go'));
    follow(page.querySelector('.now') || page.querySelector('.ac-mine'));
  }
  // before Start: what is waiting for this part
  function more(){
    if (run.going || run.cue >= 0 || run.at || run.s.turns) return ''; const f = finds(), d = nextDay(), n = toWork().length, c = f.news.length;
    const L = [d && button('day', 'Shoot day, ' + esc(dated(d))), c && button('news', plural(c, 'changed line')), n && button('work', plural(n, 'line') + ' to work on')].filter(Boolean);
    return L.length ? '<div class="ac-more">' + L.join('') + '</div>' : '';
  }
  // the note is there to read until the scene runs. Then only its button is
  const noteOn = l => { const n = study.notes.all(MW.state.id)[l.id]; return (n && !run.going ? '<div class="ac-note">' + esc(n) + '</div>' : '') + button('note', n ? run.going ? 'Note' : 'Edit note' : 'Add note', ' nt'); };
  function note(){
    const l = run.turns[run.at].line; hush(); awake(false); noting = l; const was = study.notes.all(MW.state.id)[l.id] || '';
    layer('<div class="ac-top"><button type="button" data-k="n-shut">Cancel</button><b>Note</b><button type="button" class="r" data-k="n-keep">Done</button></div><div class="ac-page"><div class="ac-run"><div class="ac-mine yours"><b>' + esc(l.who) + '</b><p>' + parts(l) + '</p></div><textarea class="ac-write" aria-label="Your note" rows="5" maxlength="2000"></textarea>' + (was ? '<div class="ac-btns">' + button('n-drop', 'Delete note') + '</div>' : '') + '</div></div>');
    const x = over.querySelector('textarea'); x.value = was; x.focus(); x.setSelectionRange(was.length, was.length);
  }
  function noted(keep, text){
    if (!noting) return; const l = noting, v = (text ?? over.querySelector('textarea')?.value ?? '').trim(); noting = null;
    if (keep && !study.notes.set(MW.state.id, l.id, v)) MW.toast('There is no room left on this device for the note'); layer(''); if (on) paint();
  }
  function changed(){
    const N = finds().news, L = N.filter(c => c.line); setHead('', ''); let at = null;
    html(page, '<div class="ac-run ac-news"><h1>' + plural(N.length, 'changed line') + '</h1>' + N.map(c => { const h = c.scene !== at ? '<h2>' + esc(c.scene) + '</h2>' : ''; at = c.scene;
      return h + '<div class="ac-mine yours"><b>' + ({changed:'CHANGED', new:'NEW', cut:'CUT'})[c.kind] + '</b><p>' + (c.kind === 'new' ? esc(c.text) : c.kind === 'cut' ? '<del>' + esc(c.was) + '</del>' : study.words(c.was, c.text).map(([k, w]) => k === 'same' ? esc(w) : k === 'new' ? '<ins>' + esc(w) + '</ins>' : '<del>' + esc(w) + '</del>').join(' ')) + '</p></div>'; }).join('') + '</div>');
    html(bar, button('unsee', 'Back') + button('known', 'I know them') + (L.length ? button('drill', L.length === 1 ? 'Run it' : 'Run them', ' go') : ''));
  }
  function paintEnd(){
    const missed = run.turns.map(t => t.line).filter(l => run.peeked.has(l)), n = missed.length;
    setHead('', '');
    html(page, '<div class="ac-end"><h1>' + (run.s.n ? 'Scene ' + esc(run.s.n) + ' done' : run.s.turns ? 'Done' : 'Scene done') + '</h1>' + (n ? '<p>You peeked at ' + n + ' of ' + plural(run.turns.length, 'line') + '.</p>' + missed.map(l => '<div class="ac-mine yours"><b>' + esc(l.who) + '</b><p>' + parts(l) + '</p></div>').join('') : '') +
      '<div class="ac-btns">' + button('again', run.s.turns ? 'Run them again' : 'Run the scene again') + (n ? button('missed', n === 1 ? 'Just that line' : 'Just those lines') : '') + (after() ? button('go', 'Next scene', ' go') : '') + '</div></div>');
    html(bar, ''); page.scrollTop = 0;
  }
  function paintRead(){
    setHead(run.s.name, run.s.when);
    html(page, '<div class="ac-run">' + run.items.map((l, i) => speech(l, (l.who ? '' : ' act') + (run.going && i === run.at ? ' now' : run.going && i < run.at ? ' past' : ''))).join('') + '</div>');
    html(bar, choice('spare', String(spare), [['false', 'Everything'], ['true', 'Dialogue only']]) + button('back', 'Back') + button('skip', 'Next') + button('go', run.going ? 'Pause' : run.at ? 'Go on' : 'Start', ' go'));
    follow(page.querySelector('.now'));
  }
  const sideDay = () => { const D = finds().days; return day === '' ? null : day === null ? nextDay() : D.find(d => d.id === day) || null; };
  function sides(){
    ready = null; const L = MW.insights.sidesList(me), D = finds().days, d = sideDay(), pickDay = D.length ? '<div class="ac-part ac-days"><select aria-label="Sides for" data-days><option value="">Whole script</option>' + D.map(x => '<option value="' + x.id + '">Day ' + x.n + (x.date ? ', ' + esc(dated(x)) : '') + '</option>').join('') + '</select></div>' : '';
    setHead('', '');
    if (d) shootDay(d, pickDay, L); else wholeSides(L, pickDay);
    const x = page.querySelector('[data-days]'); if (x) x.value = d ? d.id : '';
  }
  function shootDay(d, pickDay, L){
    const spot = p => '<tr><td>' + esc(p.label) + '</td><td><strong>' + esc(p.name) + '</strong>' + (p.address ? '<span>' + esc(p.address) + '</span>' : '') + '</td><td><a href="' + esc(p.map) + '" target="_blank" rel="noopener noreferrer">Map</a></td></tr>';
    const T = [...d.times, ...(d.call ? [['Crew call', d.call]] : [])], where = [...d.places, ...d.going];
    html(page, '<div class="ac-who ac-shoot">' + pickDay + '<h1>' + esc(dated(d, true)) + '</h1><h3>' + (d.date ? 'Day ' + d.n + ' of ' + d.of : '') + (d.hold ? (d.date ? ', ' : '') + 'on hold' : '') + '</h3>' +
      (T.length ? '<div class="ac-times">' + T.map(([n, v]) => '<div><span>' + n + '</span><strong>' + esc(v) + '</strong></div>').join('') + '</div>' : '') +
      (d.scenes.length ? '<table class="sc"><thead><tr><th>Start</th><th>Scene</th><th></th></tr></thead><tbody>' + d.scenes.map((s, i) => { const S = data.scenes.find(x => x.b === s.b), n = S ? mine(S).length : 0; return '<tr><td>' + esc(s.start) + '</td><td><strong>' + esc(s.n + '. ' + s.name) + '</strong><span>' + esc([s.when, n ? plural(n, 'line') : 'No lines'].filter(Boolean).join(' · ')) + '</span>' + (s.line ? '<span>' + esc(s.line) + '</span>' : '') + '</td><td>' + (n ? button('one" data-i="' + i, 'Run') : '') + '</td></tr>'; }).join('') + '</tbody></table>' : '') +
      (where.length ? '<table class="wh"><thead><tr><th colspan="3">Where to go</th></tr></thead><tbody>' + where.map(spot).join('') + '</tbody></table>' : '') +
      (d.notes.length ? '<table class="nt"><thead><tr><th>Notes</th></tr></thead><tbody>' + d.notes.map(n => '<tr><td>' + esc(n) + '</td></tr>').join('') + '</tbody></table>' : '') + '</div>');
    html(bar, (d.scenes.length ? button('pdf', 'Save PDF') + linkButton().replace(' go"', '"') : '') + (dayScenes(d).length ? button('all', 'Run the day', ' go') : ''));
    if (d.scenes.length) wrap(d.scenes.map(s => { const x = L.find(y => y.b === s.b); return {b:s.b, n:s.n, page:x ? x.page : ''}; }));
  }
  const dayScenes = d => d.scenes.map(s => data.scenes.find(x => x.b === s.b)).filter(s => s && mine(s).length);
  function runDay(from){ const d = sideDay(), L = dayScenes(d), s = from === undefined ? L[0] : data.scenes.find(x => x.b === d.scenes[from].b); if (!s) return; open(s); queue = L; if (from === undefined) play(); }
  const sideRows = (L, first) => '<table><thead><tr><th>' + first('Scene', -1) + '</th><th>Lines</th><th>Page</th></tr></thead><tbody>' + L.map((s, i) => '<tr><td>' + first(esc((s.n ? s.n + '   ' : '') + s.head), i) + '</td><td>' + (+s.lines || 'Silent') + '</td><td>' + esc(s.page) + '</td></tr>').join('') + '</tbody></table>';
  function wholeSides(L, pickDay){
    const S = sent(); // these pages came as a link: they are ready to rehearse
    if (S && S.part === me){
      html(page, '<div class="ac-who"><p class="ac-title">' + esc(S.title) + '</p><h1>' + esc(title(me)) + '</h1>' + sideRows(S.list, x => x) + '</div>');
      html(bar, button('hear', 'Read the scenes') + (listed().length ? button('learn', 'Rehearse', ' go') : '')); return;
    }
    const on = L.filter(s => !off.has(s.b)), tick = (x, i) => '<label class="ac-tick"><input type="checkbox" data-tick="' + i + '"' + (i < 0 ? on.length === L.length ? ' checked' : '' : off.has(L[i].b) ? '' : ' checked') + (i < 0 ? ' aria-label="All scenes"' : '') + '><i></i><span>' + x + '</span></label>';
    html(page, '<div class="ac-who">' + pickDay + '<h1>' + esc(title(me)) + '</h1>' + sideRows(L, tick) + '</div>');
    const all = page.querySelector('[data-tick="-1"]'); if (all) all.indeterminate = on.length > 0 && on.length < L.length;
    html(bar, on.length ? button('pdf', 'Save PDF') + linkButton() : ''); if (on.length) wrap(on);
  }
  const sent = () => { const s = MW.state.extra?.sides; return s && typeof s === 'object' && Array.isArray(s.list) ? s : null; };
  // the link is made before it is asked for: a phone only allows copying and sending in the same moment as the tap
  const sends = A.own === 'Phone' && !!navigator.share, linkButton = () => MW.sidesLink?.can ? button('link', sends ? 'Send link' : 'Copy link', ' go').replace('data-k', 'aria-live="polite" data-k') : '';
  function wrap(L){ if (!MW.sidesLink?.can) return; const r = ready = {}; r.wait = MW.sidesLink.make(me, L).then(x => { r.link = x; }).catch(e => { console.error(e); }); }
  async function link(){
    const r = ready; if (!r) return; if (!r.link) await r.wait; const x = r.link;
    if (!x){ MW.toast('Could not make the link. Save the PDF instead'); return; }
    if (x.long){ MW.toast('That is too much for one link. Choose fewer scenes, or save the PDF', 6000); return; }
    let ok = true;
    if (sends) try { await navigator.share({url:x.url}); return; } catch (e){ if (e.name === 'AbortError') return; }
    if (MW.NATIVE) window.webkit.messageHandlers.mw.postMessage({type:'copy', text:x.url}); else try { await navigator.clipboard.writeText(x.url); } catch { ok = false; }
    if (!ok){ MW.toast('Could not copy the link. Save the PDF instead'); return; }
    const b = bar.querySelector('[data-k=link]'); if (!b) return; const was = b.textContent; b.style.minWidth = b.offsetWidth + 'px'; b.textContent = 'Link copied'; setTimeout(() => { b.textContent = was; }, 2500);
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
    me = k; off.clear(); keep(v => { v.parts = v.parts || {}; if (k) v.parts[MW.state.id] = k; else delete v.parts[MW.state.id]; });
    T?.leave(); run = null; day = null; queue = null; seeing = false; tok++; deaf(); shush(); aim(); draw(); page.scrollTop = 0;
  }
  function aim(want){ // a scene ready to go
    if (tab === 'sides' || tab === 'voices' || (tab !== 'read' && !me)){ run = null; return; }
    const L = listed(), s = L.includes(want) ? want : L.find(s => s.b || s.lines.length) || L[0]; // not a page with only FADE IN:
    if (s) load(s); else run = null;
  }
  function sceneOf(b){ for (; b; b = b.previousElementSibling){ const s = data.scenes.find(s => s.b === b); if (s) return s; } }
  function show(k, from){ // from: a line of the script; its scene opens
    if (!on) enter(); if (!on || k === tab && run && !from || V && !V.free() || T?.rolling) return;
    if (k === 'tape') fetchTape();
    noted(true); const was = run?.s; hush(); awake(false); seeing = false; tab = k; found = null; if (stale) read(); aim(sceneOf(from) || was); draw(); page.scrollTop = 0;
  }
  function pdf(){ if (!me){ show('sides'); return; } const d = tab === 'sides' && sideDay(); MW.insights.sides(me, d && d.scenes.length ? {heads:d.scenes.map(s => s.b), short:'Day ' + d.n, label:'Day ' + d.n + (d.date ? ', ' + dated(d, true) : '') + (d.times.length ? ' · ' + d.times.map(t => t.join(' ')).join(' · ') : d.call ? ' · Crew call ' + d.call : '')} : some()); }
  // the scenes that are ticked, when some are not
  function some(){ if (sent() || !off.size) return null; const L = MW.insights.sidesList(me), on = L.filter(s => !off.has(s.b)); return on.length && on.length < L.length ? {heads:on.map(s => s.b), short:on.length > 4 ? on.length + ' scenes' : 'Sc ' + on.map(s => s.n || 'Opening').join(', '), label:new Date().toLocaleDateString([], {year:'numeric', month:'long', day:'numeric'})} : null; }
  tabs.onclick = e => { const b = e.target.closest('[data-ac]'); if (b) show(b.dataset.ac); };
  tabs.onkeydown = root.querySelector('.ac-ptabs [role=tablist]').onkeydown = e => { if (!/^Arrow(Left|Right)$/.test(e.key)) return; e.preventDefault(); const L = [...e.currentTarget.children], b = L[(L.indexOf(e.target) + (e.key === 'ArrowRight' ? 1 : L.length - 1) + L.length) % L.length]; b.focus(); show(b.dataset.ac); };
  pick.onchange = () => choose(pick.value);
  function open(s){ if (!s) return; queue = null; seeing = false; if (tab === 'sides' || tab === 'voices') tab = 'lines'; deaf(); load(s); awake(false); draw(); page.scrollTop = 0; }
  rows.onclick = e => { const b = e.target.closest('.mk-row'); if (b) open(listed()[[...rows.children].indexOf(b)]); };
  jump.onchange = () => { if (jump.value !== '') open(listed()[+jump.value]); };
  page.addEventListener('change', e => { const x = e.target.closest('[data-days]'); if (x){ day = x.value === '' ? '' : +x.value; paint(); page.scrollTop = 0; }
    const t = e.target.closest('[data-tick]'); if (t){ const L = MW.insights.sidesList(me), i = +t.dataset.tick, at = page.scrollTop; (i < 0 ? L : [L[i]]).forEach(s => t.checked ? off.delete(s.b) : off.add(s.b)); paint(); page.scrollTop = at; page.querySelector('[data-tick="' + i + '"]')?.focus({preventScroll:true}); } });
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
    if (k === 'n-shut' || k === 'n-keep' || k === 'n-drop') return noted(k !== 'n-shut', k === 'n-drop' ? '' : undefined);
    ({go, back, peek, pdf, link, note, hear:() => show('read'), learn:() => show('lines'), all:() => runDay(), one:() => runDay(+b.dataset.i), day:() => { day = nextDay()?.id ?? null; show('sides'); },
      news:() => { seeing = true; paint(); page.scrollTop = 0; }, unsee:() => { seeing = false; paint(); page.scrollTop = 0; }, known:() => { study.know(MW.state.name, me, myLines()); found = null; seeing = false; paint(); page.scrollTop = 0; },
      drill:() => { seeing = false; queue = null; start(gather('Changed lines', finds().news.filter(c => c.line).map(c => c.line))); }, work:() => { queue = null; start(gather('Lines to work on', toWork())); }, hands:handsFree, again:() => start(run.s), missed:() => start(run.s, run.turns.map(t => t.line).filter(l => run.peeked.has(l))),
      skip:() => { const was = run.going; if (run.at + 1 < run.items.length || was) run.at++; was ? play() : paint(); }})[b.dataset.k]();
    // redrawing the bar takes the pressed button away; the keyboard stays where it was
    if (!b.isConnected) root.querySelector('[data-k="' + b.dataset.k + '"]')?.focus({preventScroll:true});
  });
  const typing = e => !on || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]') || !(e.target === body || root.contains(e.target)) || e.target === pick || e.target === jump || !!e.target.closest?.('[data-tick]');
  const space = e => e.key === ' ' && !typing(e) && !(e.target.closest('button') && !e.target.closest('.go,.mk-row'));
  addEventListener('keydown', e => {
    if (!on) return;
    if (noting && !document.querySelector('dialog[open]')){ if (e.key === 'Escape' || e.key === 'Enter' && (e.metaKey || e.ctrlKey)){ e.preventDefault(); noted(e.key === 'Enter'); } if (over.contains(e.target)) e.stopImmediatePropagation(); return; }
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
  addEventListener('keyup', e => { if (on && !noting && space(e)){ e.preventDefault(); e.stopImmediatePropagation(); } }, true); // a focused button would press itself again

  /* ================= changing sides ================= */
  function enter(part){
    if (on){ if (part) choose(part); return; }
    MW.maker.leave(); MW.board.close(); MW.insights.close(); MW.closeModals();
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
    noted(true); seeing = false; day = null; queue = null; V?.drop(); T?.leave(); hush(); awake(false); session('auto'); on = false; run = null;
    body.classList.remove('actor'); MW.maker.logo();
    $('.ins-cast')?.classList.remove('open');
    root.hidden = tabs.hidden = voices.hidden = true;
    main.inert = body.matches('.board-open,.ins-dash-on');
  }
  document.addEventListener('visibilitychange', () => { if (!on) return; if (!document.hidden) return T?.back(); hush(); if (V?.hot) V.halt(); T?.hide(); });
  addEventListener('pagehide', () => { if (on){ hush(); T?.hide(); } });
  MW.on('forget', id => { useRecorded(false, id); study.forget(id); import('./actor-voices.mjs').then(m => m.shelf.forget(id)).catch(() => {}); });
  MW.on('document-view', v => { if (v !== 'script') leave(); });
  MW.on('palette', it => { if (on && (it.kind === 'scene' || !/^(file|movie maker|movie actor)$/i.test(it.c.group) || /title page/i.test(it.c.label))) leave(); });
  MW.on('load', () => { off.clear(); if (noting){ noting = null; layer(''); } day = null; queue = null; seeing = false; found = null; stale = true; tok++; deaf(); V?.drop(); T?.leave(); shush(); run = null; V?.load(MW.state.id).then(() => { if (on) paint(); }); T?.load(MW.state.id); if (on) setTimeout(() => { if (!on) return; me = kept().parts?.[MW.state.id] || ''; read(); aim(); draw(); }); });
  // someone writing with you changed the script: pick it up once this scene is not being run
  MW.on('refresh', () => { stale = true; if (on) queueMicrotask(() => {
    if (!on || !stale || noting || V?.busy || T?.rolling || T?.watching || run && (run.going || run.over || run.cue > 0)) return;
    const i = run ? data.scenes.indexOf(run.s) : 0; read(); aim(data.scenes[i]); draw(); }); });
  MW.addCommand('Movie Actor', () => enter(), '', 'Movie Actor');
  MW.addCommand('Run Lines', () => { enter(); show('lines'); }, '', 'Movie Actor');
  MW.addCommand('Self Tape', () => { enter(); show('tape'); }, '', 'Movie Actor');
  MW.addCommand('Record the Other Parts', () => { enter(); useRecorded(true); show('voices'); paint(); }, '', 'Movie Actor');
  MW.addCommand('Save Sides PDF', () => { enter(); pdf(); }, '', 'Movie Actor');
  MW.actor = {enter, leave, show, pdf, get on(){ return on; }, get tab(){ return tab; }, get part(){ return me && title(me); }};
})();
