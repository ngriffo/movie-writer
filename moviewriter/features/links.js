/* The page a Movie Maker link opens: call sheet, one-line schedule, shot list, day out of days. It stands alone, without
   the writing app. A long link holds everything after its #. A short one, /c/<id>#<key>, comes with it scrambled in the page.
   Nothing in a link is trusted: every word is escaped and every shape is checked.
   Kept on this phone: mw.link.<film>.<page>.<day> {t when it was sent, code, was the one before it, done {shot: 0/1}},
   and mw.me.<film> {key, name}, so a name is picked once for the whole film. */
(() => {
  const $ = s => document.querySelector(s), main = $('main'), foot = $('footer'), meBtn = $('#me');
  const esc = v => (typeof v === 'string' || typeof v === 'number' ? String(v) : '').slice(0, 2000).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const S = v => typeof v === 'string' ? v : '', A = v => Array.isArray(v) ? v.slice(0, 2000) : [], rows = v => A(v).filter(Array.isArray), N = v => Number.isFinite(v) ? v : null;
  const clock = m => { m = N(m); if (m === null) return ''; m = ((Math.round(m) % 1440) + 1440) % 1440; const h = Math.floor(m / 60); return (h % 12 || 12) + ':' + String(m % 60).padStart(2, '0') + (h < 12 ? ' AM' : ' PM'); };
  const isDate = v => /^\d{4}-\d\d-\d\d$/.test(S(v)) && !isNaN(new Date(v + 'T12:00')), date = v => isDate(v) ? new Date(v + 'T12:00').toLocaleDateString('en-US', {weekday:'long', month:'long', day:'numeric'}) : '';
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const sent = p => N(p.t) === null ? '' : 'Sent ' + new Date(p.t * 1000).toLocaleString('en-US', {weekday:'short', month:'short', day:'numeric', hour:'numeric', minute:'2-digit'});
  const WORD = {call:'call sheet', schedule:'schedule', shots:'shot list', days:'day out of days'}, TONES = ['intd', 'extd', 'intn', 'extn', 'dusk'];

  /* ---------- what this phone remembers ---------- */
  const load = k => { try { const v = JSON.parse(localStorage.getItem(k)); return v && typeof v === 'object' ? v : null; } catch { return null; } };
  function save(k, v){
    const put = () => localStorage.setItem(k, JSON.stringify(v));
    try { put(); } catch { try { const all = Object.keys(localStorage).filter(x => x.startsWith('mw.link.') && x !== k).sort((a, b) => (load(a)?.t || 0) - (load(b)?.t || 0)); all.slice(0, Math.ceil(all.length / 2)).forEach(x => localStorage.removeItem(x)); put(); } catch {} } // full or switched off: the page still works
  }
  const CACHE = 'movie-maker-links'; let kind = '', p = null, was = null, slot = '', meKey = '', held = null; // held: the name, for a phone that does not let the page remember
  const me = () => load(meKey) || held;

  /* ---------- pieces ---------- */
  const short = /^\/c\/([A-Za-z0-9]{8})/.exec(location.pathname)?.[1];
  const h3 = (t, r = '') => '<h3><span>' + esc(t) + '</span>' + (r && '<span>' + esc(r) + '</span>') + '</h3>';
  const film = () => '<p class="film">' + esc(p.title) + '</p>';
  const map = (name, addr) => '<a class="bt" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&amp;query=' + encodeURIComponent([S(name), S(addr)].filter(Boolean).join(', ').slice(0, 300)) + '" aria-label="Map, ' + esc(name || addr) + '">Map</a>';
  const spot = (label, name, addr) => '<div class="lo"><div>' + (label ? '<span class="dm">' + esc(label) + '</span><br>' : '') + '<b>' + esc(name || addr) + '</b>' + (name && addr ? '<br>' + esc(addr) : '') + '</div>' + map(name, addr) + '</div>';
  const pair = (a, b) => '<div class="rw"><span>' + esc(a) + '</span><b>' + esc(b) + '</b></div>';
  const strip = (n, set, more, right, tone) => '<div class="st ' + (TONES.includes(tone) ? tone : 'intd') + '"><b>' + esc(n) + '</b><div><b>' + esc(set) + '</b>' + more.filter(x => S(x)).map(x => '<br>' + esc(x)).join('') + '</div><b>' + esc(right) + '</b></div>';
  const late = () => rows(p.late).length ? h3('If you are late') + rows(p.late).map(([n, tel]) => { const d = S(tel).replace(/[^\d+]/g, ''); return '<div class="lo"><div><b>' + esc(n) + '</b><br>' + esc(tel) + '</div>' + (d.length > 2 ? '<a class="bt" href="tel:' + d + '" aria-label="Call ' + esc(n) + '">Call</a>' : '') + '</div>'; }).join('') : '';
  const notes = () => A(p.notes).length ? h3('Notes') + A(p.notes).map(n => '<div class="rw"><span>' + esc(n) + '</span></div>').join('') : '';
  const strips = L => L.filter(x => x.length > 3), sceneRow = x => strip(x[0], x[2], [x[7], [x[1], x[3], S(x[8])].filter(Boolean).join(', ')], clock(x[6]), x[9]);

  /* ---------- one person's day ---------- */
  const people = p => [['Cast', rows(p.cast).map(c => ({key:'c:' + S(c[1]), name:S(c[2]) || S(c[1]), sub:S(c[2]) ? S(c[1]) : '', cast:c}))],
    ...rows(p.crew).map(q => [S(q[0]), rows(q[1]).map(c => ({key:'w:' + (S(c[1]) || S(q[0]) + S(c[0])), name:S(c[1]) || S(c[0]), sub:S(c[1]) ? S(c[0]) : '', crew:c}))])].filter(g => g[1].length);
  function day(p, key){
    const w = people(p).flatMap(g => g[1]).find(x => x.key === key); if (!w) return null; const c = w.cast, all = strips(rows(p.items)), nums = c ? A(c[4]).map(String) : [];
    if (c && c[3] === 'Hold') return {...w, hold:true, times:[], scenes:[], places:[]};
    let times = c ? [['Pickup', N(c[5])], ['Makeup', N(c[6])], ['Ready', N(c[7])]].filter(t => t[1] !== null) : [['Your call', N(w.crew[2])]].filter(t => t[1] !== null);
    if (!times.length && N(p.call) !== null) times = [['Crew call', p.call]];
    if (!c) rows(p.facts).filter(f => /^(First shot|Lunch|Wrap)$/.test(f[0]) && N(f[1]) !== null).forEach(f => times.push([f[0], f[1]]));
    const L = x => A(x[0]).map(String);
    return {...w, times, scenes:c ? all.filter(x => nums.includes(String(x[0]))) : all, places:rows(p.places).filter(x => !c || L(x).some(n => nums.includes(n))).map(x => [c ? L(x).filter(n => nums.includes(n)) : L(x), x[1], x[2]])};
  }
  // what is different for this person since the sheet they had before
  function changed(){
    if (!was) return null; const a = day(was, me()?.key), b = day(p, me()?.key); if (!b) return {t:'Updated.', L:[]}; if (!a) return {t:'You are now on this call sheet.', L:[]}; const L = [];
    if (a.hold !== b.hold) return {t:b.hold ? 'You are now on hold.' : 'You are now working.', L};
    a.times.forEach(([n, t]) => { const x = b.times.find(y => y[0] === n); if (!x) L.push(n + ' ' + clock(t) + ' is gone'); else if (x[1] !== t) L.push(n + ' was ' + clock(t)); }); b.times.forEach(([n]) => { if (!a.times.some(y => y[0] === n)) L.push(n + ' is new'); });
    const more = [], s = d => d.scenes.map(x => x[0]).join(', '); if (s(a) !== s(b)) more.push(s(a) ? 'Your scenes were ' + s(a) : 'Your scenes are new'); if (JSON.stringify(a.places.map(x => [x[1], x[2]])) !== JSON.stringify(b.places.map(x => [x[1], x[2]]))) more.push('Your location changed');
    return {t:L.length ? 'Your times changed.' : more.length ? 'Your day changed.' : 'Updated. Your times are the same.', L:[...L, ...more]};
  }
  const version = p => S(p.v) || N(p.v) !== null ? 'Version ' + p.v : '';
  const ban = (t, L = []) => '<div class="nw" role="status"><b>' + esc(t) + '</b>' + L.map(x => '<br>' + esc(x)).join('') + '</div>';
  const past = () => isDate(p.date) && p.date < today() ? ban('This day has passed.') : '';
  const top = () => [date(p.date), 'Day ' + p.n + (N(p.of) ? ' of ' + p.of : '')].filter(Boolean);

  /* ---------- add to calendar, and got it ---------- */
  const passed = () => isDate(p.date) && p.date < today(), cal = d => isDate(p.date) && !passed() && d.times.length > 0;
  function event(d){
    const at = m => { const x = new Date(p.date + 'T00:00:00Z'); x.setUTCMinutes(m); return x.toISOString().slice(0, 19).replace(/[-:]/g, ''); }; // the set's own clock, wherever the phone is
    const T = d.times.map(t => t[1]), from = d.times[0][1], wrap = N(rows(p.facts).find(f => f[0] === 'Wrap')?.[1]), to = wrap === null ? from + 720 : wrap <= from ? wrap + 1440 : wrap, x = d.places[0] || rows(p.going)[0];
    const say = v => S(v).slice(0, 4000).replace(/\\/g, '\\\\').replace(/([;,])/g, '\\$1').replace(/\r?\n/g, '\\n').replace(/[\x00-\x1f]/g, ' ');
    const about = [d.times.map(([n, t]) => n + ' ' + clock(t)).join('\n'), d.scenes.length ? 'Scenes ' + d.scenes.map(s => S(s[0])).filter(Boolean).join(', ') : '', short ? location.href : ''].filter(Boolean).join('\n\n');
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Movie Maker//Call sheet//EN', 'METHOD:PUBLISH', 'BEGIN:VEVENT', 'UID:' + slot.replace(/[^\w.]/g, '') + '@movie-maker', 'SEQUENCE:' + (N(p.t) || 0), 'DTSTAMP:' + new Date().toISOString().slice(0, 19).replace(/[-:]/g, '') + 'Z', 'DTSTART:' + at(from), 'DTEND:' + at(to), 'SUMMARY:' + say(S(p.title) + ', Day ' + p.n + ': ' + d.times[0][0] + ' ' + clock(from)), x ? 'LOCATION:' + say([S(x[1]), S(x[2])].filter(Boolean).join(', ')) : '', 'DESCRIPTION:' + say(about), 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean);
    const fold = l => { const out = []; let b = '', n = 0; for (const c of l){ const k = new TextEncoder().encode(c).length; if (n + k > 73){ out.push(b); b = ' '; n = 1; } b += c; n += k; } return [...out, b].join('\r\n'); };
    return L.map(fold).join('\r\n') + '\r\n';
  }
  const tell = d => { if (passed()) return ''; const n = rows(p.late).map(x => S(x[1]).replace(/[^\d+]/g, '')).find(x => x.length > 6); if (!n) return ''; const t = d.times[0]; return 'sms:' + n + '?&body=' + encodeURIComponent(d.name + ' here. Got the call sheet for ' + (date(p.date) || 'Day ' + p.n) + '. ' + (d.hold ? 'On hold.' : t ? t[0] + ' ' + clock(t[1]) + '.' : '')); };

  const VIEWS = {
    who(){
      const m = me(), gone = m && !day(p, m.key), G = people(p);
      return {html:past() + (gone ? ban(S(m.name) + ' is not on this call sheet.') : '') + film() + '<h1>' + esc(top()[0]) + '</h1><p class="dm">' + esc([top()[1], version(p)].filter(Boolean).join('  ·  ')) + '<br>' + esc(sent(p)) + '</p><h2>Who are you?</h2>' + G.map(([n, L]) => h3(n) + L.map(x => '<button type="button" class="rw pk" data-me="' + esc(x.key) + '"><b>' + esc(x.name) + '</b><span>' + esc(x.sub) + '</span></button>').join('')).join(''), foot:[['whole', 'Whole call sheet']]};
    },
    mine(){
      const d = day(p, me()?.key); if (!d) return VIEWS.who(); const c = changed(), [big, ...rest] = d.times;
      return {who:d.name, html:past() + (c ? ban([version(p) && version(p) + '.', c.t].filter(Boolean).join(' '), c.L) : '') + '<p class="dm">' + esc(top().join('  ·  ')) + '</p>' +
        (d.hold ? '<div class="big"><small>' + esc(d.sub || 'You') + '</small>On hold</div>' : big ? '<div class="big"><small>' + esc(big[0]) + '</small>' + clock(big[1]) + '</div>' : '<h1 class="gap">No call time yet</h1>') + (rest.length ? '<div class="two">' + rest.map(([n, t]) => '<div><small>' + esc(n) + '</small><b>' + clock(t) + '</b></div>').join('') + '</div>' : '') + (cal(d) ? '<button type="button" class="bt cal" data-cal>Add to calendar</button>' : '') +
        (d.scenes.length ? h3(d.crew ? 'Scenes' : d.scenes.length > 1 ? 'Your scenes' : 'Your scene') + d.scenes.map(sceneRow).join('') : '') +
        (d.places.length || rows(p.going).length ? h3('Where') + d.places.map(x => spot('Scene ' + x[0].join(', '), x[1], x[2])).join('') + rows(p.going).map(x => spot(x[0], x[1], x[2])).join('') : '') + notes() + late(), foot:[...(tell(d) ? [['got', 'Got it', 'go']] : []), ['whole', 'Whole call sheet']]};
    },
    whole(){
      const three = rows(p.next?.[2]), two = (t, L, f) => L.length ? h3(t) + L.map(f).join('') : '', facts = rows(p.facts);
      return {who:me()?.name, html:past() + (was ? ban([version(p) && version(p) + '.', 'Updated.'].filter(Boolean).join(' '), N(was.call) !== N(p.call) && N(was.call) !== null ? ['Crew call was ' + clock(was.call)] : []) : '') + film() + '<h1>' + esc(top()[0]) + '</h1><p class="dm">' + esc([top()[1], version(p)].filter(Boolean).join('  ·  ')) + '<br>' + esc(sent(p)) + '</p>' +
        (N(p.call) !== null ? '<div class="big"><small>Crew call</small>' + clock(p.call) + '</div>' : '') + (facts.length ? '<div class="two">' + facts.map(([n, t]) => '<div' + (N(t) === null ? ' class="wide"' : '') + '><small>' + esc(n) + '</small><b>' + (N(t) !== null ? clock(t) : esc(t)) + '</b></div>').join('') + '</div>' : '') +
        two('Locations', rows(p.places), x => spot('Scene ' + A(x[0]).join(', '), x[1], x[2])) + two('Getting there', rows(p.going), x => spot(x[0], x[1], x[2])) +
        two('Scenes', rows(p.items), x => x.length > 3 ? strip(x[0], x[2], [x[7], [x[1], x[3], S(x[8])].filter(Boolean).join(', '), A(x[4]).filter(S).join(', '), S(x[5]) && x[5] + (x[5] === '1' || /^\d\/8$/.test(x[5]) ? ' page' : ' pages')], clock(x[6]), x[9]) : '<div class="st bn"><span>' + esc(x[0]) + '</span><span>' + clock(x[1]) + '</span></div>') +
        two('Cast', rows(p.cast), c => '<div class="ct"><b>' + esc(c[0]) + '</b><div><b>' + esc(c[1]) + '</b>' + (c[2] ? '<br>' + esc(c[2]) : '') + (c[3] === 'Hold' ? '' : '<br><span class="dm">Scene ' + esc(A(c[4]).join(', ')) + '</span>') + '</div><div>' + (c[3] === 'Hold' ? 'Hold' : [['Pickup', 5], ['Makeup', 6], ['Ready', 7]].filter(x => N(c[x[1]]) !== null).map(([n, i]) => '<span class="dm">' + n + '</span> ' + clock(c[i])).join('<br>')) + '</div></div>') +
        two('Needed today', rows(p.need), x => '<div class="lo"><div><span class="dm">' + esc(x[0]) + '</span><br>' + esc(x[1]) + '</div></div>') + two('Background', rows(p.bg), x => pair(x[0], clock(x[1]))) + notes() +
        (three.length ? h3(p.next[0], N(p.next[1]) !== null ? 'Call ' + clock(p.next[1]) : '') + three.map(x => '<div class="lo"><b>' + esc(x[0]) + '</b><div><b>' + esc(x[2]) + '</b><br>' + esc([x[1], x[3], x[4]].filter(S).join(', ')) + '</div></div>').join('') : '') +
        rows(p.crew).map(q => two(q[0], rows(q[1]), x => '<div class="lo"><div><b>' + esc(x[1] || x[0]) + '</b>' + (x[1] && x[0] ? '<br><span class="dm">' + esc(x[0]) + '</span>' : '') + '</div><b>' + clock(x[2]) + '</b></div>')).join('') +
        two('Meals', rows(p.meals), x => pair(S(x[0]) + (S(x[2]) ? ', for ' + x[2] : ''), clock(x[1]))) + two('Radio channels', rows(p.radio), x => pair(x[1], x[0])) + late() +
        (A(p.co).length || rows(p.who).length ? '<p class="dm end">' + [...rows(p.who).map(x => esc(x[0]) + ' ' + esc(x[1])), ...A(p.co).map(esc)].join('<br>') + '</p>' : ''), foot:people(p).length ? [['mine', me() && day(p, me().key) ? 'My day' : 'Who are you?']] : []};
    },
    schedule(){
      const who = A(p.who), D = rows(p.days);
      return {html:upd() + film() + '<h1>One-line schedule</h1><p class="dm">' + esc(sent(p)) + '</p>' + D.map(d => '<section' + (d[1] === today() ? ' id="today"' : '') + '>' + h3(['Day ' + d[0], date(d[1])].filter(Boolean).join(', '), N(d[2]) !== null ? 'Call ' + clock(d[2]) : '') + rows(d[3]).map(s => strip(s[0], s[2], [s[6], A(s[4]).map(i => S(who[i])).filter(Boolean).join(', '), [s[1], s[3], S(s[7])].filter(Boolean).join(', ')], s[5], s[8])).join('') + '</section>').join('')};
    },
    shots(){
      const mem = load(slot)?.done || {}; let all = 0, got = 0;
      const body = rows(p.groups).map(g => h3([S(g[0]), S(g[1]), S(g[2])].filter(Boolean).join('  ')) + (S(g[3]) ? '<p class="dm ln">' + esc(g[3]) + '</p>' : '') + rows(g[4]).map(x => { const k = S(x[0]) || S(x[1]), on = Object.hasOwn(mem, k) ? !!mem[k] : !!x[4]; all++; got += on; return '<label class="sh"><input type="checkbox" data-shot="' + esc(k) + '"' + (on ? ' checked' : '') + '><b>' + esc(x[1]) + '</b><div>' + (S(x[2]) ? '<b>' + esc(x[2]) + '</b>' : '') + (S(x[2]) && S(x[3]) ? '<br>' : '') + esc(x[3]) + '</div></label>'; }).join('')).join('');
      return {html:upd() + film() + '<h1>Shot list</h1><p class="dm">' + esc([S(p.name), date(p.date)].filter(Boolean).join(', ')) + '</p><p class="dm" id="got" aria-live="polite">' + got + ' of ' + all + ' done</p>' + body};
    },
    days(){
      const D = rows(p.days), R = rows(p.rows);
      return {html:upd() + film() + '<h1>Day out of days</h1><p class="dm">' + esc(sent(p)) + '</p><div class="dd" tabindex="0" role="region" aria-label="Day out of days"><table><thead><tr><th scope="col">Cast</th>' + D.map(d => { const t = isDate(d[1]) && new Date(d[1] + 'T12:00'); return '<th scope="col"' + (d[1] === today() ? ' id="today"' : '') + '>' + esc(d[0]) + (t ? '<small>' + (t.getMonth() + 1) + '/' + t.getDate() + '</small>' : '') + '</th>'; }).join('') + '<th scope="col">Work</th><th scope="col">Hold</th></tr></thead><tbody>' +
        R.map(r => '<tr><th scope="row">' + esc(r[0]) + '</th>' + D.map((_, i) => { const t = S(A(r[1])[i]); return '<td class="' + (t === 'H' ? 'h' : t ? 'w' : '') + '">' + esc(t) + '</td>'; }).join('') + '<td>' + esc(r[2]) + '</td><td>' + esc(r[3]) + '</td></tr>').join('') + '</tbody></table></div><p class="dm">S start  ·  W work  ·  H hold  ·  F finish</p>'};
    },
    old(){ return {html:'<h1 class="gap">This is an old ' + WORD[kind] + '</h1><p class="say">You have opened a newer one on this phone.</p><p class="dm say">' + [version(newer), sent(newer)].filter(Boolean).map(esc).join('<br>') + '</p>', foot:[['new', 'Open the newest', 'go'], ['anyway', 'Open the old one anyway']]}; },
    gone(){ return {html:'<h1 class="gap">This link has been taken down</h1><p class="say">Ask whoever sent it for a new one.</p>'}; },
    wait(){ return {html:'<h1 class="gap">Could not get it just now</h1><p class="say">Check your signal, then try again.</p>', foot:[['again', 'Try again', 'go']]}; },
    bad(){ return {html:'<h1 class="gap">This link is not complete</h1><p class="say">Ask for it again.</p>'}; },
    update(){ return {html:'<h1 class="gap">Update this device to open the link</h1><p class="say">Or ask for the PDF.</p>'}; }
  };
  const upd = () => was ? ban('Updated since you last opened it.') : '';
  let newer = null, view = '';

  function draw(v, keep){
    view = v; const o = VIEWS[v](); main.innerHTML = o.html;
    meBtn.hidden = !o.who; meBtn.textContent = S(o.who); meBtn.setAttribute('aria-label', S(o.who) + ', change name');
    foot.hidden = !o.foot?.length; foot.innerHTML = (o.foot || []).map(([k, t, c]) => '<button type="button" data-go="' + k + '"' + (c ? ' class="' + c + '"' : '') + '>' + t + '</button>').join('');
    if (!keep) scrollTo(0, 0);
  }
  const home = () => kind !== 'call' ? kind : !people(p).length ? 'whole' : me() ? 'mine' : 'who';
  // the phone's own Back goes back a page
  const go = v => { if (v === view) return; history.pushState({v}, ''); draw(v); main.focus({preventScroll:true}); };
  addEventListener('popstate', e => { if (p && VIEWS[e.state?.v]) draw(e.state.v); });
  const start = v => { history.replaceState({v}, ''); draw(v); $('#today')?.scrollIntoView({block:'start', inline:'center'}); };

  const same = (a, b) => JSON.stringify({...a, t:0}) === JSON.stringify({...b, t:0});
  async function read(code){
    const v = await MWLink.unpack(code); if (!Array.isArray(v) || v[0] !== 1 || !Object.hasOwn(WORD, v[1]) || !v[2] || typeof v[2] !== 'object' || Array.isArray(v[2])) throw Error('not a link'); const p = v[2];
    if (!rows({call:p.items, schedule:p.days, shots:p.groups, days:p.rows}[v[1]]).length) throw Error('nothing in it'); return {kind:v[1], p};
  }
  let turn = 0;
  async function open(anyway){
    const mine = ++turn; let code = location.hash.slice(1); was = newer = p = null;
    if (!MWLink.can) return draw('update');
    if (short){
      if (main.dataset.state === 'gone') window.caches?.open(CACHE).then(c => c.delete('/c/' + short)).catch(() => {}); if (main.dataset.state !== 'here') return draw(main.dataset.state === 'gone' ? 'gone' : 'wait');
      try { code = await MWLink.unseal(main.dataset.box, {i:short, k:code}); } catch { if (mine === turn) draw('bad'); return; } if (mine !== turn) return;
    }
    let r; try { r = await read(code); } catch (e){ if (mine === turn){ console.warn('Link', e); draw('bad'); } return; } if (mine !== turn) return;
    kind = r.kind; p = r.p; const id = v => S(v).slice(0, 40).replace(/[^\w ]/g, ''); meKey = 'mw.me.' + id(p.film); slot = 'mw.link.' + [id(p.film), kind, id(String(p.id ?? ''))].join('.');
    document.title = S(p.title).slice(0, 80) + ', ' + (kind === 'call' ? 'call sheet, Day ' + (N(p.n) ?? '') : WORD[kind]);
    const had = load(slot), get = async c => { try { return S(c) ? (await read(c)).p : null; } catch { return null; } }, last = had && had.code !== code ? await get(had.code) : null, before = had?.code === code ? await get(had.was) : null; if (mine !== turn) return;
    if (last && !same(last, p) && (N(last.t) || 0) > (N(p.t) || 0)){ if (short){ p = last; was = await get(had.was); if (mine !== turn) return; } else if (!anyway){ newer = last; return start('old'); } }
    else if (last && !same(last, p)){ was = last; save(slot, {...had, t:N(p.t), code, was:had.code}); }
    else if (!had) save(slot, {t:N(p.t), code});
    else was = last ? await get(had.was) : before;
    start(home());
  }
  document.addEventListener('click', e => {
    const m = e.target.closest('[data-me]'), g = e.target.closest('[data-go]')?.dataset.go;
    if (m){ const w = people(p).flatMap(x => x[1]).find(x => x.key === m.dataset.me); held = {key:w.key, name:w.name}; save(meKey, held); return go('mine'); }
    if (e.target.closest('#me')) return go('who');
    if (e.target.closest('[data-cal]')){ const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([event(day(p, me().key))], {type:'text/calendar'})); a.download = 'Day ' + p.n + '.ics'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return; }
    if (g === 'got'){ location.href = tell(day(p, me().key)); return; } if (g === 'again') return location.reload();
    if (g === 'new') location.hash = load(slot).code; else if (g === 'anyway') open(true); else if (g) go(g === 'mine' && !(me() && day(p, me().key)) ? 'who' : g);
  });
  document.addEventListener('change', e => {
    const b = e.target.closest('[data-shot]'); if (!b) return; const had = load(slot) || {}; save(slot, {...had, done:{...had.done, [b.dataset.shot]:b.checked ? 1 : 0}});
    const all = [...document.querySelectorAll('[data-shot]')]; $('#got').textContent = all.filter(x => x.checked).length + ' of ' + all.length + ' done';
  });
  addEventListener('hashchange', () => open());
  open();
  // a short link can change while it is open, or be shown from the phone's own copy first
  let asked = 0;
  async function fresh(){
    if (!short || Date.now() - asked < 5000) return; asked = Date.now(); const r = await MWLink.look(short), D = main.dataset;
    if (r.status === 404 && D.state !== 'gone'){ D.state = 'gone'; open(); } else if (r.status === 200 && r.box !== D.box){ D.state = 'here'; D.box = r.box; open(); }
  }
  addEventListener('visibilitychange', () => { if (!document.hidden) fresh(); }); addEventListener('online', fresh);
  // sets have bad signal: once opened, the page opens again without it
  if (navigator.serviceWorker) navigator.serviceWorker.register('/link-sw.js', {scope:short ? '/c/' : location.pathname}).then(() => { if (!short) return; if (navigator.serviceWorker.controller) return fresh(); if (main.dataset.state === 'here') return caches.open(CACHE).then(c => c.add('/c/' + short)); }).catch(() => {});
})();
