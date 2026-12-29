/* Call Sheets — the third tab of Movie Maker. One sheet for each shoot day, filled from the schedule.
   What is typed here is kept with the script, in state.extra:
     makerDays   {day number: {v version, sun, set, wx, hn hospital, ha its address, b base camp, p parking,
                 c {CHARACTER: [pickup, makeup, ready]}, bg [[who, time]], x {breakdown item: time}, n [notes],
                 dc {department: time}, cc {person: time}, m [[meal, time, how many]], lc lunch count,
                 r [[who, channel]], l [[who, phone]]}}
     makerCrew   [{id, name, p:[{id, job, name}]}]      makerActors {CHARACTER: actor}
     makerPlaces {location: address}                    makerHide   [sections left off the sheet]
   Times are minutes after midnight. Crew times, meals, radio channels and late numbers carry on from the
   nearest earlier day until they are changed; their times keep the same distance from the crew call. */
window.MW && (window.MW.callSheets = K => {
  const MW = window.MW, {root, rows, sheet, count, view, esc, title, plural, two, f8, sum, CAT, LEFT, RIGHT, TIME, INK, told, place, mins, oclock} = K;
  const KEYS = ['makerDays', 'makerCrew', 'makerActors', 'makerPlaces', 'makerHide'];
  const SECTIONS = [['sun', 'Sunrise and sunset'], ['wx', 'Weather'], ['go', 'Getting there'], ['need', 'Needed today'], ['bg', 'Background'], ['notes', 'Notes'], ['next', 'Next day'], ['crew', 'Crew'], ['meals', 'Meals'], ['radio', 'Radio channels'], ['late', 'Call if you are late']];
  const DEPTS = {Production:['Producer', 'Unit manager', 'Coordinator', 'Assistant'], Directing:['Director', '1st AD', '2nd AD', 'Script supervisor'], Camera:['Cinematographer', 'Operator', '1st assistant', '2nd assistant'], Lighting:['Gaffer', 'Best boy', 'Electrician'], Grip:['Key grip', 'Best boy', 'Dolly grip'], Sound:['Mixer', 'Boom'], 'Art department':['Production designer', 'Art director', 'Props', 'Set dresser'], Wardrobe:['Costume designer', 'Set costumer'], 'Makeup and hair':['Makeup', 'Hair'], Transport:['Captain', 'Driver'], Locations:['Location manager'], Stunts:['Coordinator'], 'Visual effects':['Supervisor'], Catering:['Caterer']};
  const own = (o, k) => o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined;
  const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}, arr = v => Array.isArray(v) ? v : [], str = v => typeof v === 'string' ? v : '', num = v => Number.isFinite(v) ? v : null;
  const lists = v => arr(v).filter(Array.isArray);
  const ex = () => MW.state.extra || (MW.state.extra = {});
  const at = t => t === null ? '' : oclock(t), turn = t => ((t % 1440) + 1440) % 1440;
  const near = (a, b) => turn(a - b + 720) - 720; // from b to a, the short way round the clock
  const newId = () => Math.random().toString(36).slice(2, 10);
  let D = null, B = null, cur = null, F = new Map(), edit = null, last = '', past = [], future = [];

  /* ================= what is stored ================= */
  const recs = () => obj(ex().makerDays), rec = d => obj(own(recs(), d.id));
  const crew = () => arr(ex().makerCrew).filter(d => d && typeof d === 'object').map(d => ({id:String(d.id), name:str(d.name), p:arr(d.p).filter(p => p && typeof p === 'object').map(p => ({id:String(p.id), job:str(p.job), name:str(p.name)}))}));
  const actor = k => str(own(obj(ex().makerActors), k)), address = p => str(own(obj(ex().makerPlaces), p));
  const hidden = k => arr(ex().makerHide).includes(k);
  const snap = () => Object.fromEntries(KEYS.map(k => [k, JSON.stringify(ex()[k])]));
  const putBack = s => KEYS.forEach(k => { if (s[k] === undefined) delete ex()[k]; else ex()[k] = JSON.parse(s[k]); });
  const set = (k, v) => { if (v && (Array.isArray(v) ? v.length : Object.keys(v).length)) ex()[k] = v; else delete ex()[k]; };
  const copy = v => JSON.parse(JSON.stringify(v));
  function putDay(d, fn){ const all = copy(recs()), r = obj(own(all, d.id)); fn(r); Object.keys(r).forEach(k => { const v = r[k]; if (v === '' || v === undefined || v === null || !Array.isArray(v) && typeof v === 'object' && !Object.keys(v).length) delete r[k]; }); if (Object.keys(r).length) all[d.id] = r; else delete all[d.id]; set('makerDays', all); }
  function putCrew(fn){ const c = crew(); set('makerCrew', fn(c) || c); }
  const putKey = (key, k, v) => { const o = {...obj(ex()[key])}; if (v) o[k] = v; else delete o[k]; set(key, o); };
  // one change, one step back. inScript: it also changes a scene heading, which the script's own undo looks after
  function act(fn, inScript){
    past.push({was:snap(), inScript}); if (past.length > 200) past.shift(); future = [];
    if (inScript) K.change(fn); else { fn(); K.render(); } MW.scheduleSave();
  }
  function undo(redo){
    done(true); const from = redo ? future : past, to = redo ? past : future, s = from.pop(); if (!s) return false;
    to.push({was:snap(), inScript:s.inScript}); if (s.inScript){ redo ? MW.doRedo() : MW.doUndo(); MW.refreshNow(); } putBack(s.was); MW.scheduleSave(); K.render(); return true;
  }

  /* ================= one day, worked out ================= */
  const earlier = i => B.days.slice(0, i).reverse();
  // a crew time: typed today, or the same distance from the call as on the nearest earlier day
  function crewTime(i, kind, id){
    const d = B.days[i], v = own(obj(rec(d)[kind]), id); if (v !== undefined) return num(v);
    for (const e of earlier(i)){ const w = own(obj(rec(e)[kind]), id); if (w === undefined) continue; return num(w) === null ? null : e.call === null || d.call === null ? w : turn(d.call + near(w, e.call)); }
    return null;
  }
  const callOf = (i, dept, p) => { const a = p && crewTime(i, 'cc', p.id); if (Number.isFinite(a)) return a; const b = crewTime(i, 'dc', dept.id); return b === null ? B.days[i].call : b; };
  function carried(i, k){
    const d = B.days[i], r = rec(d); if (Array.isArray(r[k])) return lists(r[k]);
    const e = earlier(i).find(e => Array.isArray(rec(e)[k]));
    if (e) return lists(rec(e)[k]).map(x => k === 'm' && num(x[1]) !== null && e.call !== null && d.call !== null ? [x[0], turn(d.call + near(x[1], e.call)), x[2]] : [...x]);
    const phone = k === 'l' && K.words(K.head(), 'phone'); return phone ? [['Production office', phone]] : [];
  }
  const firstPlace = d => d.scenes.map(place).find(Boolean) || '';
  // hospital, base camp and parking: typed for this day, or from the nearest day at the same location
  function going(i, k){
    const d = B.days[i], v = own(rec(d), k); if (v !== undefined) return str(v); const p = firstPlace(d); if (!p) return '';
    const e = B.days.map((x, j) => [Math.abs(j - i) + (j > i ? .5 : 0), x]).filter(([, x]) => x !== d && str(own(rec(x), k)) && firstPlace(x) === p).sort((a, b) => a[0] - b[0])[0]; return e ? str(rec(e[1])[k]) : '';
  }
  function work(i){
    const d = B.days[i], r = rec(d), ck = K.clock(d), O = K.dood(D, B), col = O.days.findIndex(x => x.id === d.id), S = {d, i, r, ck};
    S.first = d.scenes.length ? num(ck.at.get(d.scenes[0])) : null; S.lunch = d.items.find(x => x.ban && /\blunch\b/i.test(x.t)) || null;
    S.places = []; d.scenes.forEach(s => { const p = place(s), k = p || '|' + s.home.key; const e = S.places.find(x => x.k === k); e ? e.scenes.push(s) : S.places.push({k, p, scenes:[s]}); });
    S.cast = col < 0 ? [] : O.rows.filter(c => c.cells[col]?.t).map(c => {
      const t = c.cells[col].t, sc = c.cells[col].scenes || [], T = arr(own(obj(r.c), c.key)), times = [0, 1, 2].map(n => num(T[n])), bad = [];
      const rel = t => d.call === null ? t : turn(t - d.call + 480) - 480 + d.call; // hours before or after the call, across midnight
      const [p, m, q] = times, from = sc.length ? num(ck.at.get([...d.scenes].find(s => sc.includes(s)))) : null, red = new Set();
      if (sc.length && K.isAway(c.key, d.date)) bad.push(c.name + ' is away today.');
      if (sc.length){
        if (p !== null && m !== null && rel(p) > rel(m)){ red.add(0); bad.push('Pickup is after makeup.'); }
        if (m !== null && q !== null && rel(m) > rel(q)){ red.add(1); bad.push('Makeup is after ready.'); }
        if (q !== null && from !== null && rel(q) > from){ red.add(2); bad.push(c.name + ' is ready at ' + oclock(q) + '. Scene ' + [...d.scenes].find(s => sc.includes(s)).label + ' starts at ' + oclock(from) + '.'); }
      }
      return {...c, t:t === 'H' ? 'Hold' : t, sc:d.scenes.filter(s => sc.includes(s)), times, bad, red};
    }).sort((a, b) => (a.t === 'Hold') - (b.t === 'Hold') || a.id - b.id);
    const homes = [...new Set(d.scenes.map(s => s.home))], nums = L => ' (' + L.map(s => s.label).join(', ') + ')';
    const from = c => { const out = new Map(); homes.forEach(h => { const L = d.scenes.filter(s => s.home === h); K.items(h, L, c).forEach(x => { const e = out.get(x.key) || out.set(x.key, {key:c + '|' + x.key, name:x.name, scenes:[]}).get(x.key); e.scenes.push(...(x.all ? L : x.scenes).filter(s => !e.scenes.includes(s))); }); }); return [...out.values()].map(e => ({...e, text:e.name + nums(e.scenes)})); };
    S.need = [...LEFT, ...RIGHT].filter(c => c !== 'extras').map(c => [CAT[c].label, from(c)]).filter(x => x[1].length); S.extras = from('extras');
    S.next = B.days.slice(i + 1).find(x => x.scenes.length) || null; S.warn = S.cast.reduce((n, c) => n + c.bad.length, 0);
    return S;
  }
  const nameNum = k => { const c = D.cast.find(x => x.key === k); return c ? c.id + '\u00a0' + c.name : title(k); };
  const longDate = (v, year) => new Date(v + 'T12:00').toLocaleDateString('en-US', {weekday:'long', month:'long', day:'numeric', ...(year && {year:'numeric'})});
  const map = q => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
  const jobsOf = i => crew().map(d => ({...d, people:d.p.map(p => ({...p, call:callOf(i, d, p), apart:callOf(i, d, p) !== callOf(i, d)}))}));
  // two columns of about the same height
  function halves(L){ const h = d => 3 + d.p.length, all = L.reduce((n, d) => n + h(d), 0); let n = 0, k = 0; while (k < L.length && n + h(L[k]) / 2 <= all / 2) n += h(L[k++]); return [L.slice(0, k), L.slice(k)]; }

  /* ================= the page ================= */
  // a place to type: v what is stored, add what to say while it is empty, time to read it as a clock time
  function cell(k, o){
    F.set(k, o); const v = o.time ? at(o.v) : o.v;
    return '<button type="button" class="cs-f' + (v || o.show ? '' : ' no') + (o.cls ? ' ' + o.cls : '') + '" data-f="' + esc(k) + '"' + (o.label ? ' aria-label="' + esc(o.label + (v ? ', ' + v : '')) + '"' : '') + '>' + esc(o.show || v || o.add) + '</button>';
  }
  const cross = (k, label) => '<button type="button" class="cs-x" data-cut="' + esc(k) + '" aria-label="Remove ' + esc(label) + '" title="Remove">×</button>';
  const mapBtn = q => '<button type="button" class="cs-map" data-map="' + esc(q) + '" aria-label="Open ' + esc(q) + ' in Maps">Map</button>';
  // a part that is changed somewhere else: click it to go there
  const go = (to, t, label, cls = '') => '<button type="button" class="cs-go' + (cls && ' ' + cls) + '" data-to="' + esc(to) + '" aria-label="' + esc(label) + '">' + esc(t) + '</button>';
  const h3 = (t, more = '') => '<h3><span>' + t + '</span>' + more + '</h3>';
  const listEdit = (d, k, get, n, j, v) => putDay(d, r => { const L = get(); if (n >= L.length){ if (!v) return; L.push([]); } L[n][j] = v; for (let q = 0; q < L[n].length; q++) if (L[n][q] === undefined) L[n][q] = null; r[k] = L.filter(x => x[0] || j); });
  function front(S){
    const {d, i, r, ck} = S, h = K.head(), put = k => v => putDay(d, r => { r[k] = v; });
    const pic = K.picOk(h), co = ['company', 'address', 'phone'].filter(k => K.words(h, k)), cr = [['director', 'Director'], ['ad', '1st AD']].filter(([k]) => K.words(h, k));
    const fact = (n, v) => '<div><span>' + n + '</span>' + v + '</div>', day = 'day:' + d.id, at1 = x => 'scene:' + K.keyOf(x), wait = ck.need && d.call !== null ? '<button type="button" class="no" data-to="' + day + '">' + (ck.need === 1 ? '1 scene needs' : ck.need + ' scenes need') + ' a time</button>' : '';
    let out = '<div class="hd"><button type="button" class="co" data-head aria-label="Edit header" title="Edit header">' + (pic ? '<img src="' + pic.src + '" alt="">' : '') + '<span class="f">' + esc(K.film()) + '</span>' + (co.length || pic ? co.map(k => '<span class="' + k + '">' + esc(K.words(h, k)) + '</span>').join('') : '<span class="no">Add picture, company and crew</span>') + '</button>' +
      '<div class="c"><span>Crew call</span>' + cell('call', {v:d.call, time:1, guess:'am', add:'Set time', label:'Crew call', cls:'big', inScript:1, set:v => { d.call = v; K.store(d); }}) + (d.call === null ? '' : '<button type="button" class="mv" data-move aria-haspopup="dialog">Move times</button>') + '</div>' +
      '<div class="d"><b>Day ' + (i + 1) + ' of ' + B.days.length + '</b><p>' + (d.date ? go(day, longDate(d.date, true), longDate(d.date, true) + ', change in Schedule') : '<button type="button" class="no" data-to="' + day + '">Set date in Schedule</button>') + '</p>' + cr.map(([k, n]) => '<p><span class="k">' + n + '</span> ' + esc(K.words(h, k)) + '</p>').join('') + '<p>' + cell('v', {v:str(r.v), show:r.v ? 'Version ' + str(r.v) : '', add:'Add version', label:'Version', max:20, set:put('v')}) + '</p></div></div>';
    out += '<div class="tm">' + (S.first !== null ? fact('First shot', go(at1(d.scenes[0]), oclock(S.first), 'First shot, ' + oclock(S.first) + ', change in Schedule', 'cs-b')) : '') + (S.lunch && num(ck.at.get(S.lunch)) !== null ? fact('Lunch', go(at1(S.lunch), at(ck.at.get(S.lunch)), 'Lunch, ' + at(ck.at.get(S.lunch)) + ', change in Schedule', 'cs-b')) : '') + (ck.wrap !== null ? fact('Wrap', go(day, oclock(ck.wrap), 'Wrap, ' + oclock(ck.wrap) + ', change in Schedule', 'cs-b')) : wait ? fact('Wrap', wait) : '') +
      (hidden('sun') ? '' : fact('Sunrise', cell('sun', {v:num(r.sun), time:1, guess:'am', add:'Set time', label:'Sunrise', cls:'cs-b', set:put('sun')})) + fact('Sunset', cell('set', {v:num(r.set), time:1, guess:'pm', add:'Set time', label:'Sunset', cls:'cs-b', set:put('set')}))) + (hidden('wx') ? '' : fact('Weather', cell('wx', {v:str(r.wx), add:'Add weather', label:'Weather', cls:'cs-b', max:60, set:put('wx')}))) + '</div>';
    if (!d.scenes.length) return out + '<div class="sec"><button type="button" class="no" data-to="' + day + '">No scenes on this day yet. Add them in Schedule</button></div>';
    const way = (k, max, add, label, cls) => cell(k, {v:going(i, k), add, label, cls, max, set:v => putDay(d, r => { r[k] = v; if (!v) r[k] = undefined; })}), hosp = going(i, 'hn'), ha = going(i, 'ha');
    out += '<div class="sec ' + (hidden('go') ? '' : 'g2') + '"><div>' + h3('Locations') + S.places.map((p, n) => '<div class="rw lo"><span class="k">Sc ' + esc(p.scenes.map(s => s.label).join(', ')) + '</span><span>' +
      (p.p ? '<b>' + esc(p.p) + '</b><br>' + cell('ad.' + p.p, {v:address(p.p), add:'Add address', label:'Address of ' + p.p, max:140, set:v => putKey('makerPlaces', p.p, v)}) : cell('lo.' + p.k, {v:'', add:'Add location for ' + p.scenes[0].home.name, max:90, inScript:1, set:v => { if (v) K.putPlace(p.scenes[0], v); }})) + '</span>' + (p.p ? mapBtn(address(p.p) || p.p) : '<i></i>') + '</div>').join('') + '</div>' +
      (hidden('go') ? '' : '<div>' + h3('Getting there') + '<div class="rw ot"><span class="k">Hospital</span><span>' + way('hn', 90, 'Add nearest hospital', 'Nearest hospital', 'cs-b') + (hosp || ha ? '<br>' + way('ha', 140, 'Add address', 'Hospital address') : '') + '</span>' + (hosp || ha ? mapBtn([hosp, ha].filter(Boolean).join(', ')) : '<i></i>') + '</div>' +
        [['b', 'Base camp', 'Add base camp'], ['p', 'Parking', 'Add parking']].map(([k, n, add]) => '<div class="rw ot"><span class="k">' + n + '</span><span>' + way(k, 140, add, n) + '</span>' + (going(i, k) ? mapBtn(going(i, k)) : '<i></i>') + '</div>').join('') + '</div>') + '</div>';
    out += '<div class="sec st"><div class="hh"><h2>Scenes</h2><button type="button" class="mv" data-to="' + day + '">Edit in Schedule</button></div><div class="sh"><span>Sc</span><span>I/E</span><span>Set</span><span>D/N</span><span>Cast</span><span class="r">Pages</span><span class="r">Start</span></div><div class="bx">' + d.items.map(x => { const t = num(ck.at.get(x));
      if (x.ban) return '<div class="bn"><span>' + go(at1(x), x.t || 'Note', (x.t || 'Note') + ', change in Schedule') + '</span><span>' + at(t) + '</span></div>';
      return '<div class="s ' + K.tone(x) + '"><b>' + go(at1(x), x.label, 'Scene ' + x.label + ', change in Schedule') + '</b><span>' + x.ie + '</span><b>' + esc(x.home.name) + '</b><span>' + (TIME[x.dn] || '') + '</span><span>' + esc(x.people.map(nameNum).join(', ')) + '</span><span class="r">' + f8(x.e8) + '</span><b class="r">' + at(t) + '</b><span class="x">' + cell('li.' + x.idx, {v:told(x, 'line'), add:'Description', label:'Description of scene ' + x.label, max:140, inScript:1, set:v => MW.setMeta(x.b, {line:v || null})}) + '</span><span class="y">' + cell('pl.' + x.idx, {v:place(x), add:'Location', label:'Location of scene ' + x.label, max:90, inScript:1, set:v => K.putPlace(x, v)}) + '</span></div>'; }).join('') + '</div></div>';
    if (S.cast.length) out += '<div class="sec"><table><thead><tr><th>#</th><th>Character</th><th>Actor</th><th>Status</th><th>Scenes</th><th class="r">Pickup</th><th class="r">Makeup</th><th class="r">Ready</th></tr></thead><tbody>' + S.cast.map(c => '<tr><td>' + esc(c.id) + '</td><td><b>' + esc(c.name) + '</b></td><td>' + cell('ac.' + c.key, {v:actor(c.key), add:'Add actor', label:'Actor playing ' + c.name, max:60, set:v => putKey('makerActors', c.key, v)}) + '</td><td>' + go('cast:' + c.key, c.t, c.name + ', ' + c.t + ', open Day Out of Days') + '</td><td>' + esc(c.sc.map(s => s.label).join(', ')) + '</td>' +
      ['Pickup', 'Makeup', 'Ready'].map((n, j) => '<td class="r">' + (c.t === 'Hold' ? '' : cell('ti.' + c.key + '.' + j, {v:c.times[j], time:1, add:'Set time', label:n + ', ' + c.name, cls:(j === 2 ? 'cs-b' : '') + (c.red.has(j) ? ' red' : ''), set:v => putDay(d, r => { const all = {...obj(r.c)}, T = [0, 1, 2].map(q => q === j ? v : c.times[q]); if (T.every(x => x === null)) delete all[c.key]; else all[c.key] = T; r.c = all; })})) + '</td>').join('') + '</tr>' + c.bad.map(t => '<tr class="warn"><td></td><td colspan="7" class="red">' + esc(t) + '</td></tr>').join('')).join('') + '</tbody></table></div>';
    const three = [];
    if (!hidden('need')) three.push('<div>' + h3('Needed today', S.need.length ? '<button type="button" class="mv" data-to="breakdown:' + d.scenes[0].idx + '">Edit in Breakdown</button>' : '') + (S.need.length ? S.need.map(([n, L]) => '<div class="rw nd"><span class="k">' + esc(n) + '</span><span>' + esc(L.map(x => x.text).join(', ')) + '</span></div>').join('') : '<div class="rw"><button type="button" class="no" data-to="breakdown:' + d.scenes[0].idx + '">Add in Breakdown</button></div>') + '</div>');
    if (!hidden('bg')){ const L = lists(r.bg), get = () => copy(L); three.push('<div>' + h3('Background') + S.extras.map(x => '<div class="rw ab"><span>' + esc(x.text) + '</span>' + cell('ex.' + x.key, {v:num(own(obj(r.x), x.key)), time:1, add:'Set time', label:'Call for ' + x.name, set:v => putDay(d, r => { r.x = {...obj(r.x), [x.key]:v}; if (v === null) delete r.x[x.key]; })}) + '</div>').join('') +
      [...L, []].map((x, n) => '<div class="rw ab">' + cell('bg.' + n + '.0', {v:str(x[0]), add:'Add background', max:80, set:v => listEdit(d, 'bg', get, n, 0, v)}) + (n < L.length ? cell('bg.' + n + '.1', {v:num(x[1]), time:1, add:'Set time', label:'Call for ' + str(x[0]), set:v => listEdit(d, 'bg', get, n, 1, v)}) + cross('bg.' + n, str(x[0])) : '') + '</div>').join('') + '</div>'); }
    if (!hidden('notes')){ const L = arr(r.n).filter(x => typeof x === 'string'); three.push('<div>' + h3('Notes') + [...L, ''].map((x, n) => '<div class="rw">' + cell('no.' + n, {v:x, add:'Add a note', max:240, set:v => putDay(d, r => { const N = [...L]; N[n] = v; r.n = N.filter(Boolean); if (!r.n.length) delete r.n; })}) + (n < L.length ? cross('no.' + n, 'note') : '') + '</div>').join('') + '</div>'); }
    if (three.length) out += '<div class="sec gn n' + three.length + '">' + three.join('') + '</div>';
    if (S.next && !hidden('next')) out += '<div class="sec">' + h3(nextName(S.next), S.next.call === null ? '' : '<span>Call ' + oclock(S.next.call) + '</span>') + S.next.scenes.map(s => '<div class="rw nx"><b>' + go(at1(s), s.label, 'Scene ' + s.label + ', change in Schedule') + '</b><span>' + s.ie + '</span><b>' + esc(s.home.name) + '</b><span>' + (TIME[s.dn] || '') + '</span><span>' + esc(s.people.map(nameNum).join(', ')) + '</span><span>' + esc(place(s)) + '</span></div>').join('') + '</div>';
    return out;
  }
  const nextName = d => 'Next, Day ' + (B.days.indexOf(d) + 1) + (d.date ? ', ' + longDate(d.date) : '');
  function back(S){
    const {d, i} = S; let out = '';
    if (!hidden('crew')){
      const L = jobsOf(i), dept = q => { const n = L.indexOf(q); return '<div class="dp">' + '<h3><span>' + cell('dn.' + q.id, {v:q.name, add:'Department', max:40, set:v => putCrew(c => { if (v) c[n].name = v; })}) + '</span>' + cross('de.' + q.id, q.name) + cell('dc.' + q.id, {v:callOf(i, q), time:1, add:'Set time', label:'Call for ' + q.name, set:v => putDay(d, r => { r.dc = {...obj(r.dc), [q.id]:v}; })}) + '</h3>' +
        [...q.people, null].map((p, m) => '<div class="rw">' + cell('pj.' + q.id + '.' + m, {v:p ? p.job : '', add:p ? 'Job' : 'Add person', cls:'k', max:50, set:v => putCrew(c => { const P = c[n].p; if (p){ P[m].job = v; if (!v && !p.name) P.splice(m, 1); } else if (v) P.push({id:newId(), job:v, name:''}); })}) + (p ? cell('pn.' + q.id + '.' + m, {v:p.name, add:'Add name', label:'Name, ' + p.job, max:60, set:v => putCrew(c => { c[n].p[m].name = v; })}) + cell('pc.' + q.id + '.' + m, {v:p.call, time:1, add:'Set time', label:'Call for ' + (p.name || p.job), cls:'r' + (p.apart ? ' cs-b' : ''), set:v => putDay(d, r => { r.cc = {...obj(r.cc), [p.id]:v}; })}) + cross('pe.' + q.id + '.' + m, p.name || p.job || 'person') : '') + '</div>').join('') + '</div>'; };
      const spare = Object.keys(DEPTS).filter(n => !L.some(q => q.name === n));
      out += '<div class="cut"></div><h2>Crew</h2><div class="cr">' + halves(L).map(q => '<div>' + q.map(dept).join('') + '</div>').join('') + '</div><div class="add">' + spare.map(n => '<button type="button" data-dept="' + esc(n) + '">Add ' + esc(n.toLowerCase()) + '</button>').join('') + '<button type="button" data-dept="">Add another department</button></div>';
    }
    const three = [], block = (k, t, name, cells, extra = '', when = null) => { const L = carried(i, k), get = () => copy(L), q = extra ? L.filter(x => num(x[1]) !== null && when !== null && near(x[1], d.call) < near(when, d.call)).length : -1; three.push('<div>' + h3(t) + [...L, []].map((x, n) => (n === q ? extra : '') + '<div class="rw ' + k + '">' + cells(x, n, n < L.length, get) + (n < L.length ? cross(k + '.' + n, str(x[0]) || name) : '') + '</div>').join('') + '</div>'); };
    const one = (k, n, j, get, o) => cell(k + '.' + n + '.' + j, {max:60, ...o, set:v => listEdit(d, k, get, n, j, v)});
    if (!hidden('meals')){ const t = S.lunch ? num(S.ck.at.get(S.lunch)) : null; block('m', 'Meals', 'meal', (x, n, is, get) => one('m', n, 0, get, {v:str(x[0]), add:'Add meal'}) + (is ? one('m', n, 1, get, {v:num(x[1]), time:1, add:'Set time', label:'Time, ' + str(x[0])}) + one('m', n, 2, get, {v:str(x[2]), show:x[2] ? 'for ' + str(x[2]) : '', add:'How many', max:12, label:'How many, ' + str(x[0])}) : ''),
      S.lunch ? '<div class="rw m"><span>' + esc(S.lunch.t) + '</span><span>' + at(t) + '</span>' + cell('lc', {v:str(S.r.lc), show:S.r.lc ? 'for ' + str(S.r.lc) : '', add:'How many', max:12, label:'How many for lunch', set:v => putDay(d, r => { r.lc = v; })}) + '</div>' : '', t); }
    if (!hidden('radio')) block('r', 'Radio channels', 'channel', (x, n, is, get) => is ? one('r', n, 1, get, {v:str(x[1]), add:'#', cls:'cs-b', max:6, label:'Channel for ' + str(x[0])}) + one('r', n, 0, get, {v:str(x[0]), add:'Who'}) : '<i></i>' + cell('r.' + n + '.0', {v:'', add:'Add channel', max:60, set:v => { if (v) putDay(d, r => { r.r = [...get(), [v, String(1 + Math.max(0, ...get().map(y => parseInt(y[1]) || 0)))]]; }); }}));
    if (!hidden('late')) block('l', 'Call if you are late', 'number', (x, n, is, get) => one('l', n, 0, get, {v:str(x[0]), add:'Add name'}) + (is ? one('l', n, 1, get, {v:str(x[1]), add:'Add phone', cls:'r', max:30, label:'Phone, ' + str(x[0])}) : ''));
    if (three.length) out += (hidden('crew') ? '<div class="cut"></div>' : '') + '<div class="gn n' + three.length + '">' + three.join('') + '</div>';
    return out;
  }
  const index = () => B ? B.days.findIndex(d => d.id === cur) : -1;
  function render(d, b){
    D = d; B = b; if (edit) return;
    if (index() < 0){ const today = new Date(), v = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0'), L = B.days.filter(x => x.scenes.length); cur = (L.find(x => x.date && x.date >= v) || L[0] || B.days[0]).id; }
    const top = view.scrollTop, held = root.contains(document.activeElement) ? focusKey(document.activeElement) : null; F = new Map();
    const list = B.days.map((x, i) => { const w = x.scenes.length ? work(i).warn : 0; return '<button type="button" class="mk-row' + (x.id === cur ? ' on' : '') + '" data-sheet="' + x.id + '"' + (x.id === cur ? ' aria-current="true"' : ' tabindex="-1"') + '><u>' + two(i + 1) + '</u><b>' + (x.date ? esc(new Date(x.date + 'T12:00').toLocaleDateString('en-US', {weekday:'short', month:'short', day:'numeric'})) : 'Day ' + (i + 1)) + '</b><i>' + (x.call === null ? 'No call yet' : 'Call ' + oclock(x.call)) + (w ? '  ·  <span class="mk-warn">' + plural(w, 'warning') + '</span>' : '') + '</i><em>' + (w ? '' : f8(sum(x.scenes))) + '</em></button>'; }).join('');
    if (list !== last || !rows.querySelector('[data-sheet]')){ last = list; rows.innerHTML = list; }
    const total = D.scenes.length, on = B.days.flatMap(x => x.scenes);
    count.textContent = plural(B.days.length, 'day') + '   ·   ' + (on.length === total ? total : on.length + ' of ' + total) + ' sc   ·   ' + f8(sum(on)) + ' pp';
    if (!on.length) sheet.innerHTML = '<div class="cs"><h1>No scenes scheduled yet</h1><button type="button" class="mv" data-day-go>Open Schedule</button></div>';
    else { const S = work(index()); sheet.innerHTML = '<div class="cs">' + front(S) + back(S) + '</div>'; }
    view.scrollTop = top; if (held) find(held)?.focus({preventScroll:true});
  }
  const focusKey = el => { for (const a of ['data-f', 'data-to', 'data-sheet', 'data-dept', 'data-cut']) { const v = el.getAttribute?.(a); if (v !== null && v !== undefined) return [a, v]; } return el.hasAttribute?.('data-move') ? ['data-move', ''] : null; };
  const find = ([a, v]) => [...root.querySelectorAll('[' + a + ']')].find(x => x.getAttribute(a) === v);

  /* ================= typing ================= */
  // a bare "1:45" is the one that falls in the working day; "am", "pm" and 24-hour times are taken as typed
  function readAt(v, guess){
    const t = K.readClock(v); if (t === null) return null; if (/[ap]/i.test(v) || /^\s*0/.test(v) || t >= 780) return t;
    const a = t % 720, call = B.days[index()].call; if (guess === 'am') return t; if (guess === 'pm') return a + 720; if (call === null) return t;
    return turn(a - call + 180) < 720 ? a : a + 720;
  }
  function type(b){
    const k = b.dataset.f, o = F.get(k); if (!o) return; const f = document.createElement('input'), was = o.time ? at(o.v) : o.v;
    f.value = was; f.maxLength = o.time ? 9 : o.max || 80; f.setAttribute('aria-label', o.label || o.add); f.autocomplete = 'off'; f.spellcheck = /^(li|no)\./.test(k); f.className = b.className.replace('no', ''); if (o.time) f.placeholder = '7:00 AM';
    if (o.time) f.style.width = (o.cls === 'big' ? 210 : 76) + 'px';
    edit = {f, k, o, was}; b.replaceWith(f); f.focus({preventScroll:true}); f.select();
  }
  function done(save){
    if (!edit) return true; const {f, o, was} = edit; edit = null; let v = f.value.replace(/\s+/g, ' ').trim();
    if (!save || v === was){ K.render(); return true; }
    if (o.time){ v = v ? readAt(v, o.guess) : null; if (v === null && f.value.trim()){ MW.toast('Type a time like 7:00 AM'); K.render(); return false; } }
    act(() => o.set(v), o.inScript); return true;
  }
  sheet.addEventListener('focusout', e => { if (edit && e.target === edit.f) setTimeout(() => { if (edit && edit.f === e.target && document.activeElement !== e.target && document.hasFocus()) done(true); }); });
  sheet.addEventListener('keydown', e => {
    if (!edit || e.target !== edit.f) return; e.stopPropagation(); const k = edit.k;
    if (e.key === 'Enter' && !e.isComposing){ e.preventDefault(); done(true); find(['data-f', k])?.focus({preventScroll:true}); }
    else if (e.key === 'Escape'){ e.preventDefault(); done(false); find(['data-f', k])?.focus({preventScroll:true}); }
    else if (e.key === 'Tab'){
      e.preventDefault(); const all = [...F.keys()], i = all.indexOf(k), next = all[i + (e.shiftKey ? -1 : 1)]; done(true);
      const L = [...F.keys()], n = L.indexOf(k), go = n < 0 ? next : L[n + (e.shiftKey ? -1 : 1)], b = go && find(['data-f', go]); if (b){ type(b); edit?.f.scrollIntoView({block:'nearest'}); }
    }
  });
  rows.addEventListener('mousedown', e => { if (edit) e.preventDefault(); });
  function click(e){
    const b = e.target.closest('button'); if (e.target.tagName === 'INPUT') return; if (edit && !b) return done(true); if (!b) return;
    const key = focusKey(b), d = () => B.days[index()]; if (edit){ done(true); }
    if (b.dataset.map !== undefined) return void window.open(map(b.dataset.map), '_blank', 'noopener');
    if (b.hasAttribute('data-day-go')) return K.goDay(cur); if (b.dataset.to !== undefined){ const [w, ...k] = b.dataset.to.split(':'); return K.visit(w, k.join(':')); }
    if (b.hasAttribute('data-move')) return openMove();
    if (b.dataset.f !== undefined){ const n = find(key); return n && type(n); }
    if (b.dataset.dept !== undefined){
      const n = b.dataset.dept, id = newId(), who = {Producer:'producer', Director:'director', '1st AD':'ad'}, h = K.head();
      act(() => putCrew(c => { c.push({id, name:n || 'New department', p:arr(own(DEPTS, n)).map(job => ({id:newId(), job, name:who[job] ? K.words(h, who[job]) : ''}))}); }));
      const to = find(['data-f', (n ? 'pn.' + id + '.0' : 'dn.' + id)]); if (to){ to.scrollIntoView({block:'center'}); n ? to.focus({preventScroll:true}) : type(to); } return;
    }
    if (b.dataset.cut !== undefined){
      const [k, a, n] = b.dataset.cut.split('.'), i = index();
      act(() => {
        if (k === 'de') putCrew(c => c.filter(q => q.id !== a)); else if (k === 'pe') putCrew(c => { c.find(q => q.id === a)?.p.splice(+n, 1); });
        else if (k === 'no') putDay(d(), r => { r.n = arr(r.n).filter((x, j) => j !== +a); if (!r.n.length) delete r.n; });
        else if (k === 'bg') putDay(d(), r => { r.bg = lists(r.bg).filter((x, j) => j !== +a); if (!r.bg.length) delete r.bg; });
        else { const L = carried(i, k).filter((x, j) => j !== +a); putDay(d(), r => { r[k] = L; }); } // an empty list is kept: it stops yesterday's from coming back
      });
    }
  }
  function pick(e){ const b = e.target.closest('[data-sheet]'); if (!b) return; const id = +b.dataset.sheet; done(true); open(id); }
  function open(id){ shutMove(); cur = id; K.render(); view.scrollTop = 0; find(['data-sheet', String(id)])?.focus({preventScroll:true}); find(['data-sheet', String(id)])?.scrollIntoView({block:'nearest'}); }
  function rowKey(e){ const s = {ArrowDown:1, ArrowUp:-1}[e.key]; if (!s) return; e.preventDefault(); const n = B.days[index() + s]; if (n) open(n.id); }

  /* ================= Move times ================= */
  const box = document.createElement('div'); box.id = 'mk-move'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Move times'); document.body.append(box);
  box.innerHTML = '<h3>Move times</h3><label><span>Crew call</span><input maxlength="9" autocomplete="off"></label><button type="button" class="all"></button><button type="button" class="one">Crew call only</button>';
  const field = box.querySelector('input'), all = box.querySelector('.all'), only = box.querySelector('.one');
  const long = n => { n = Math.abs(n); const h = Math.floor(n / 60), m = n % 60; return [h && plural(h, 'hour'), m && plural(m, 'minute')].filter(Boolean).join(' '); };
  function shiftBy(){ const d = B.days[index()], v = field.value.trim(), t = K.readClock(v); if (t === null) return null; const c = /[ap]/i.test(v) || /^0/.test(v) || t >= 780 ? [t] : [t % 720, t % 720 + 720]; return c.map(x => near(x, d.call)).sort((a, b) => Math.abs(a) - Math.abs(b))[0]; }
  function label(){ const n = shiftBy(); all.disabled = only.disabled = !n; all.textContent = n ? 'Move everyone ' + long(n) + (n > 0 ? ' later' : ' earlier') : 'Move everyone'; }
  function openMove(){ if (!box.hidden) return shutMove(true); const r = sheet.querySelector('[data-move]').getBoundingClientRect(); field.value = oclock(B.days[index()].call); label(); box.hidden = false; box.style.left = Math.max(12, r.left + r.width / 2 - box.offsetWidth / 2) + 'px'; box.style.top = Math.min(r.bottom + 8, innerHeight - box.offsetHeight - 10) + 'px'; field.focus({preventScroll:true}); field.select(); }
  function shutMove(back){ if (box.hidden) return; box.hidden = true; if (back) sheet.querySelector('[data-move]')?.focus({preventScroll:true}); }
  function move(everyone){
    const n = shiftBy(); if (!n) return; const i = index(), d = B.days[i], add = t => num(t) === null ? null : turn(t + n), each = o => Object.fromEntries(Object.entries(obj(o)).map(([k, v]) => [k, Array.isArray(v) ? v.map(add) : add(v)]));
    shutMove(); let moved = false;
    act(() => {
      putDay(d, r => {
        if (everyone){ ['c', 'x', 'dc', 'cc'].forEach(k => { if (r[k]) r[k] = each(r[k]); }); ['bg', 'm'].forEach(k => { if (r[k]) r[k] = lists(r[k]).map(x => [x[0], add(x[1]), ...x.slice(2)]); }); }
        else { // times that came from an earlier day would follow the call, so hold them where they are
          const dc = {...obj(r.dc)}, cc = {...obj(r.cc)}; crew().forEach(q => { const t = crewTime(i, 'dc', q.id); if (t !== null) dc[q.id] = t; q.p.forEach(p => { const u = crewTime(i, 'cc', p.id); if (u !== null) cc[p.id] = u; }); }); r.dc = dc; r.cc = cc; const m = carried(i, 'm'); if (m.length) r.m = m;
        }
      });
      if (!everyone){ const b = d.items[0]; if (b?.ban && !/lunch/i.test(b.t) && b.m - n > 0) b.m -= n; else moved = d.scenes.length > 0; } // the time before the first shot takes up the change
      d.call = turn(d.call + n); K.store(d);
    }, true);
    sheet.querySelector('[data-move]')?.focus({preventScroll:true});
    if (moved) MW.toast('The scenes start ' + long(n) + (n > 0 ? ' later' : ' earlier') + ' too', 4000);
  }
  field.oninput = label; all.onclick = () => move(true); only.onclick = () => move(false);
  box.onkeydown = e => { if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); shutMove(true); } else if (e.key === 'Enter' && e.target === field){ e.preventDefault(); if (!all.disabled) move(true); } };
  document.addEventListener('pointerdown', e => { if (!box.contains(e.target) && !e.target.closest?.('[data-move]')) shutMove(); });
  addEventListener('resize', () => shutMove()); view.addEventListener('scroll', () => shutMove(), {passive:true});

  /* ================= the PDF: a front, then the crew on the back ================= */
  function pages(d0, b0){
    D = d0; B = b0; if (index() < 0) cur = (B.days.find(d => d.scenes.length) || B.days[0]).id;
    const S = work(index()), {d, i, r, ck} = S, X0 = 44, X1 = 772, END = 1012, PX = .75, out = [], P = MW.pdfExport.pdfString, wrap = K.wrap, span = K.span, REG = 'F20', BOLD = 'F21', SEMI = 'F22', GREY = {grey:'0.4'};
    let raw = '', links = [], pics = [], y = 0; const n2 = v => (v * PX).toFixed(2), ny = v => (792 - v * PX).toFixed(2);
    const text = (x, yy, s, size = 12.5, face = REG, o = {}) => { s = String(s); const w = span(s, size, face); x = o.right ? x - w : o.mid ? x - w / 2 : x; raw += (o.grey ? o.grey + ' g\n' : '') + 'BT /' + face + ' ' + n2(size) + ' Tf 1 0 0 1 ' + n2(x) + ' ' + ny(yy) + ' Tm ' + P(s) + ' Tj ET\n' + (o.grey ? '0.07 g\n' : ''); if (o.url) links.push({url:map(o.url), rect:[x * PX, 792 - (yy + 4) * PX, (x + w) * PX, 792 - (yy - size) * PX]}); return w; };
    const rule = (a, b, yy, dark) => { raw += (dark ? '0.07 G 1.1 w ' : '0.85 G 0.75 w ') + n2(a) + ' ' + ny(yy) + ' m ' + n2(b) + ' ' + ny(yy) + ' l S\n'; };
    const round = (x, yy, w, h, r = 6) => { const c = r * .4477, p = (a, b) => n2(a) + ' ' + ny(b) + ' ', x2 = x + w, y2 = yy + h; return p(x + r, yy) + 'm ' + p(x2 - r, yy) + 'l ' + p(x2 - c, yy) + p(x2, yy + c) + p(x2, yy + r) + 'c ' + p(x2, y2 - r) + 'l ' + p(x2, y2 - c) + p(x2 - c, y2) + p(x2 - r, y2) + 'c ' + p(x + r, y2) + 'l ' + p(x + c, y2) + p(x, y2 - c) + p(x, y2 - r) + 'c ' + p(x, yy + r) + 'l ' + p(x, yy + c) + p(x + c, yy) + p(x + r, yy) + 'c h '; };
    const finish = () => { if (raw) out.push({items:[], raw:'0.07 g\n' + raw, images:pics, links}); raw = ''; links = []; pics = []; };
    const dayName = 'Day ' + (i + 1) + ' of ' + B.days.length;
    const again = () => { finish(); const a = d.call === null ? 0 : text(X1, 58, 'Crew call ' + oclock(d.call), 12.5, SEMI, {right:1}) + 14, w = text(X1 - a, 58, dayName + (d.date ? ', ' + longDate(d.date) : '') + (r.v ? ', version ' + str(r.v) : ''), 12.5, REG, {right:1}); text(X0, 58, K.cut(K.film(), X1 - X0 - a - w - 24, 16, BOLD), 16, BOLD); y = 76; };
    // columns of rows {h, draw(top), head: stays with the row after it}; what does not fit goes on to a new page
    function flow(cols){
      while (cols.some(c => c.q.length)){
        const top = y; let low = top; const n = cols.reduce((k, c) => k + c.q.length, 0);
        cols.forEach(c => { let at = top; while (c.q.length){ const e = c.q[0], gap = at === top ? 0 : e.gap || 0; if (at + gap + e.h + (e.head && c.q[1] ? c.q[1].h : 0) > END) break; at += gap; e.draw(at); at += e.h; c.q.shift(); } low = Math.max(low, at); });
        y = low; if (cols.some(c => c.q.length)){ if (n === cols.reduce((k, c) => k + c.q.length, 0) && top <= 76) break; again(); }
      }
    }
    const headRow = (x, w, t, right) => ({head:1, gap:16, h:25, draw:a => { text(x, a + 13, t, 13, BOLD); if (right) text(x + w, a + 13, right, 13, BOLD, {right:1}); rule(x, x + w, a + 22, 1); }});
    // one row: parts are {x, w, t, face, grey, right, url}; long words wrap
    const line = (x, w, parts, pad = 5) => { const L = parts.filter(p => p.t || p.t === 0).map(p => ({...p, lines:(Array.isArray(p.t) ? p.t : [[p.t, p.face]]).flatMap(([t, f]) => wrap(t, p.w || 999, 12.5, f || REG).map(l => [l, f || REG]))})), n = Math.max(1, ...L.map(p => p.lines.length)), h = n * 17 + pad * 2; return {h, draw:a => { L.forEach(p => p.lines.forEach(([l, f], j) => text(p.x, a + pad + 13 + j * 17, l, 12.5, f, {right:p.right, grey:p.grey, url:p.url}))); rule(x, x + w, a + h); }}; };

    /* the top: company, crew call, day */
    const h = K.head(), pic = K.picOk(h); let l = 44, q = 44, side = 262;
    if (pic){ const k = Math.min(130 / pic.w, 54 / pic.h), w = pic.w * k, t = pic.h * k; pics.push({x:X0 * PX, y:44 * PX, w:w * PX, h:t * PX, pw:pic.w, ph:pic.h, data:atob(pic.src.split(',')[1]), clip:round(X0, 44, w, t, 3) + 'W n '}); l += t + 6; }
    wrap(K.film(), side, 18, BOLD).forEach(t => { text(X0, l + 17, t, 18, BOLD); l += 21; }); l += 3;
    ['company', 'address', 'phone'].forEach(k => K.words(h, k) && wrap(K.words(h, k), side, 12.5, k === 'company' ? SEMI : REG).forEach(t => { text(X0, l + 13, t, 12.5, k === 'company' ? SEMI : REG); l += 17; }));
    if (d.call !== null){ text(408, 54, 'Crew call', 13, SEMI, {mid:1}); text(408, 95, oclock(d.call), 42, BOLD, {mid:1}); }
    text(X1, q + 17, dayName, 18, BOLD, {right:1}); q += 24; if (d.date){ text(X1, q + 13, longDate(d.date, true), 12.5, REG, {right:1}); q += 17; }
    [['director', 'Director'], ['ad', '1st AD']].forEach(([k, n]) => { const v = K.words(h, k); if (!v) return; const w = text(X1, q + 13, K.cut(v, 190, 12.5, REG), 12.5, REG, {right:1}); text(X1 - w - 5, q + 13, n, 12.5, REG, {right:1, ...GREY}); q += 17; }); if (r.v){ text(X1, q + 13, 'Version ' + str(r.v), 12.5, SEMI, {right:1}); q += 17; }
    y = Math.max(l, q, 106) + 13;
    const facts = [['First shot', at(S.first)], S.lunch && ['Lunch', at(num(ck.at.get(S.lunch)))], ['Wrap', at(ck.wrap)], !hidden('sun') && ['Sunrise', at(num(r.sun))], !hidden('sun') && ['Sunset', at(num(r.set))], !hidden('wx') && ['Weather', str(r.wx)]].filter(x => x && x[1]);
    if (facts.length){ rule(X0, X1, y, 1); let x = X0 + 2; facts.forEach(([n, v], j) => { if (j){ raw += '0.85 G 0.75 w ' + n2(x) + ' ' + ny(y + 1) + ' m ' + n2(x) + ' ' + ny(y + 52) + ' l S\n'; x += 12; } const t = K.cut(v, X1 - x, 14.5, BOLD); text(x, y + 20, n, 11.5, REG, GREY); x += Math.max(text(x, y + 39, t, 14.5, BOLD), span(n, 11.5, REG)) + 12; }); y += 53; rule(X0, X1, y, 1); y += 16; }

    /* where */
    const goL = hidden('go') ? [] : [['Hospital', going(i, 'hn'), going(i, 'ha')], ['Base camp', going(i, 'b')], ['Parking', going(i, 'p')]].filter(x => x[1] || x[2]), locs = S.places.filter(p => p.p), wL = goL.length ? 390 : X1 - X0, xR = 462, wR = X1 - xR, cols = [], wide = Math.max(42, Math.min(110, 10 + Math.max(0, ...locs.map(p => span('Sc ' + p.scenes.map(s => s.label).join(', '), 12.5)))));
    if (locs.length) cols.push({q:[headRow(X0, wL, 'Locations'), ...locs.map(p => { const sc = 'Sc ' + p.scenes.map(s => s.label).join(', '); return line(X0, wL, [{x:X0, w:wide - 8, t:sc, ...GREY}, {x:X0 + wide + 10, w:wL - wide - 10, t:[[p.p, BOLD], address(p.p) && [address(p.p), REG]].filter(Boolean), url:[p.p, address(p.p)].filter(Boolean).join(', ')}]); })]});
    if (goL.length){ const x = locs.length ? xR : X0, w = locs.length ? wR : X1 - X0; cols.push({q:[headRow(x, w, 'Getting there'), ...goL.map(([n, a, b]) => line(x, w, [{x, t:n, ...GREY}, {x:x + 102, w:w - 102, t:[a && [a, n === 'Hospital' ? BOLD : REG], b && [b, REG]].filter(Boolean), url:[a, b].filter(Boolean).join(', ')}]))]}); }
    if (cols.length){ flow(cols); y += 16; }

    /* the scenes */
    if (d.items.length){
      const heads = () => { [[10, 'Sc'], [48, 'I/E'], [88, 'Set'], [351, 'D/N'], [403, 'Cast']].forEach(([x, t]) => text(X0 + x, y + 11, t, 11.5, SEMI)); text(X0 + 636, y + 11, 'Pages', 11.5, SEMI, {right:1}); text(X0 + 718, y + 11, 'Start', 11.5, SEMI, {right:1}); y += 19; };
      const R = d.items.map(s => { if (s.ban) return {s, h:23}; const a = wrap(s.home.name, 255, 12.5, BOLD), b = wrap(s.people.map(nameNum).join(', '), 180), n = Math.max(a.length, b.length), m = told(s, 'line') ? wrap(told(s, 'line'), 255) : [], p = place(s) ? wrap(place(s), 300) : [], k = Math.max(m.length, p.length); return {s, a, b, n, m, p, h:(n + k) * 17 + 10}; });
      if (y + 19 + R[0].h > END) again(); heads(); let top = y, before = raw; raw = '';
      const close = () => { raw = before + 'q ' + round(X0, top, X1 - X0, y - top) + 'W n\n' + raw + 'Q\n0.55 G 0.75 w ' + round(X0, top, X1 - X0, y - top) + 'S\n'; };
      R.forEach(({s, a, b, n, m, p, h}) => {
        if (y + h > END){ close(); again(); heads(); top = y; before = raw; raw = ''; }
        raw += (s.ban ? '0.925 0.925 0.914' : INK[K.tone(s)]) + ' rg ' + n2(X0) + ' ' + ny(y + h) + ' ' + n2(X1 - X0) + ' ' + n2(h) + ' re f\n0.07 g\n'; if (y > top) raw += '0.55 G 0.75 w ' + n2(X0) + ' ' + ny(y) + ' m ' + n2(X1) + ' ' + ny(y) + ' l S\n';
        const t = at(num(ck.at.get(s))); if (s.ban){ text(X0 + 10, y + 16, s.t || 'Note', 12.5, SEMI); text(X0 + 718, y + 16, t, 12.5, SEMI, {right:1}); y += h; return; }
        const g = y + 18; text(X0 + 10, g, s.label, 12.5, BOLD); text(X0 + 48, g, s.ie); a.forEach((l, j) => text(X0 + 88, g + j * 17, l, 12.5, BOLD)); text(X0 + 351, g, TIME[s.dn] || ''); b.forEach((l, j) => text(X0 + 403, g + j * 17, l)); text(X0 + 636, g, f8(s.e8), 12.5, REG, {right:1}); text(X0 + 718, g, t, 12.5, BOLD, {right:1});
        const e = g + n * 17; m.forEach((l, j) => text(X0 + 88, e + j * 17, l, 12.5, REG, {grey:'0.25'})); p.forEach((l, j) => text(X0 + 403, e + j * 17, l, 12.5, REG, {grey:'0.25'})); y += h;
      });
      close(); y += 16;
    }

    /* the cast */
    if (S.cast.length){
      const T = [X0, X0 + 28, X0 + 160, X0 + 330, X0 + 388], E = [X0 + 540, X0 + 634, X1], head = {head:1, h:20, draw:a => { ['#', 'Character', 'Actor', 'Status', 'Scenes'].forEach((t, j) => text(T[j], a + 11, t, 11.5, SEMI)); ['Pickup', 'Makeup', 'Ready'].forEach((t, j) => text(E[j], a + 11, t, 11.5, SEMI, {right:1})); rule(X0, X1, a + 18, 1); }};
      flow([{q:[head, ...S.cast.map(c => line(X0, X1 - X0, [{x:T[0], t:c.id}, {x:T[1], w:124, t:c.name, face:BOLD}, {x:T[2], w:160, t:actor(c.key)}, {x:T[3], t:c.t}, {x:T[4], w:78, t:c.sc.map(s => s.label).join(', ')}, ...c.times.map((t, j) => ({x:E[j], t:at(t), right:1, face:j === 2 ? BOLD : REG}))]))]}]); y += 16;
    }

    /* needed, background, notes, next day */
    const three = (L, gap = 24) => { L = L.filter(x => x[1].length); if (!L.length) return; const w = (X1 - X0 - gap * (L.length - 1)) / L.length; flow(L.map(([t, rows], j) => { const x = X0 + j * (w + gap); return {q:[headRow(x, w, t), ...rows.map(f => f(x, w))]}; })); y += 16; };
    const ends = (a, b, face) => (x, w) => { const e = b ? span(b, 12.5) + 12 : 0; return line(x, w, [{x, w:w - e, t:a, face}, {x:x + w, t:b, right:1}]); };
    const need = !hidden('need') && ['Needed today', S.need.map(([n, L]) => (x, w) => line(x, w, [{x, w:82, t:n, ...GREY}, {x:x + 88, w:w - 88, t:L.map(e => e.text).join(', ')}]))], much = S.need.some(([, L]) => span(L.map(e => e.text).join(', '), 12.5) > 560); // a long list gets the whole width
    if (need && much) three([need]);
    three([!much && need, !hidden('bg') && ['Background', [...S.extras.map(e => ends(e.text, at(num(own(obj(r.x), e.key))))), ...lists(r.bg).map(e => ends(str(e[0]), at(num(e[1]))))]], !hidden('notes') && ['Notes', arr(r.n).filter(x => typeof x === 'string').map(t => ends(t, ''))]].filter(Boolean));
    if (S.next && !hidden('next')) flow([{q:[headRow(X0, X1 - X0, nextName(S.next), S.next.call === null ? '' : 'Call ' + oclock(S.next.call)), ...S.next.scenes.map(s => line(X0, X1 - X0, [{x:X0, t:s.label, face:BOLD}, {x:X0 + 34, t:s.ie}, {x:X0 + 78, w:180, t:s.home.name, face:BOLD}, {x:X0 + 269, t:TIME[s.dn] || ''}, {x:X0 + 323, w:228, t:s.people.map(nameNum).join(', ')}, {x:X0 + 563, w:165, t:place(s)}]))]}]);
    if (d.scenes.length === 0 && !facts.length) text(X0, y + 20, 'No scenes on this day');

    /* the back */
    const team = hidden('crew') ? [] : jobsOf(i).map(q => ({...q, p:q.people.filter(p => p.name)})).filter(q => q.p.length), meals = hidden('meals') ? [] : [...carried(i, 'm').map(x => [str(x[0]), num(x[1]), str(x[2])]), ...(S.lunch ? [[S.lunch.t, num(ck.at.get(S.lunch)), str(r.lc)]] : [])].filter(x => x[2] || !S.lunch || x[0] !== S.lunch.t).sort((a, b) => a[1] === null || b[1] === null ? 0 : near(a[1], d.call || 0) - near(b[1], d.call || 0));
    const radio = hidden('radio') ? [] : carried(i, 'r'), late = hidden('late') ? [] : carried(i, 'l').filter(x => str(x[1]));
    if (team.length || meals.length || radio.length || late.length){
      again(); const w = 348;
      if (team.length){ flow(halves(team).filter(L => L.length).map((L, j) => { const x = X0 + j * 380; return {q:L.flatMap(q => [headRow(x, w, q.name), ...q.p.map(p => line(x, w, [{x, w:130, t:p.job, ...GREY}, {x:x + 137, w:140, t:p.name}, {x:x + w, t:at(p.call), right:1, face:p.apart ? BOLD : REG}], 4))])}; })); y += 26; }
      three([['Meals', meals.map(([n, t, c]) => ends(n, [at(t), c && 'for ' + c].filter(Boolean).join('   ')))], ['Radio channels', radio.map(e => (x, w) => line(x, w, [{x, t:str(e[1]), face:BOLD}, {x:x + 30, w:w - 30, t:str(e[0])}]))], ['Call if you are late', late.map(e => ends(str(e[0]), str(e[1])))]]);
    }
    finish(); return out;
  }

  // the days one part works, for Movie Actor
  function forPart(key, d0, b0){
    const was = [D, B]; D = d0; B = b0;
    try {
      return B.days.map((d, i) => {
        const S = work(i), c = S.cast.find(c => c.key === key); if (!c) return null;
        const spot = (label, name, addr) => name || addr ? [{label, name:name || addr, address:name ? addr : '', map:map([name, addr].filter(Boolean).join(', '))}] : [];
        return {id:d.id, n:i + 1, of:B.days.length, date:d.date, call:at(d.call), hold:c.t === 'Hold', times:['Pickup', 'Makeup', 'Ready'].map((n, k) => [n, at(c.times[k])]).filter(x => x[1]),
          places:S.places.filter(p => p.p && p.scenes.some(s => c.sc.includes(s))).flatMap(p => spot('Sc ' + p.scenes.filter(s => c.sc.includes(s)).map(s => s.label).join(', '), p.p, address(p.p))),
          going:hidden('go') ? [] : [...spot('Base camp', going(i, 'b'), ''), ...spot('Parking', going(i, 'p'), ''), ...spot('Hospital', going(i, 'hn'), going(i, 'ha'))],
          notes:hidden('notes') ? [] : arr(S.r.n).map(str).filter(Boolean), scenes:c.sc.map(s => ({b:s.b, n:s.label, name:s.home.name, when:[s.ie, TIME[s.dn]].filter(Boolean).join(' · '), line:told(s, 'line'), start:at(num(S.ck.at.get(s)))}))};
      }).filter(Boolean);
    } finally { [D, B] = was; }
  }
  // the open day, for a link (maker-links.js): what the PDF has, so nothing from a part that is left off the sheet
  function data(d0, b0){
    const was = [D, B]; D = d0; B = b0;
    try {
      const i = index(), S = work(i), {d, r, ck} = S, h = K.head(), when = x => num(ck.at.get(x)), off = (k, v) => hidden(k) ? [] : v;
      return {id:d.id, n:i + 1, of:B.days.length, date:d.date, v:str(r.v), call:d.call,
        co:['company', 'address', 'phone'].map(k => K.words(h, k)).filter(Boolean), who:[['Director', K.words(h, 'director')], ['1st AD', K.words(h, 'ad')]].filter(x => x[1]),
        facts:[['First shot', S.first], ['Lunch', S.lunch ? when(S.lunch) : null], ['Wrap', ck.wrap], ...off('sun', [['Sunrise', num(r.sun)], ['Sunset', num(r.set)]]), ...off('wx', [['Weather', str(r.wx)]])].filter(x => x[1] !== null && x[1] !== ''),
        places:S.places.filter(p => p.p).map(p => [p.scenes.map(s => s.label), p.p, address(p.p)]),
        going:off('go', [['Base camp', going(i, 'b'), ''], ['Parking', going(i, 'p'), ''], ['Hospital', going(i, 'hn'), going(i, 'ha')]]).filter(x => x[1] || x[2]),
        items:d.items.map(x => x.ban ? [x.t || 'Note', when(x)] : [x.label, x.ie, x.home.name, TIME[x.dn] || '', x.people.map(nameNum), f8(x.e8), when(x), told(x, 'line'), place(x), K.tone(x)]),
        cast:S.cast.map(c => [c.id, c.name, actor(c.key), c.t, c.sc.map(s => s.label), ...c.times]),
        need:off('need', S.need.map(([n, L]) => [n, L.map(x => x.text).join(', ')])), bg:off('bg', [...S.extras.map(x => [x.text, num(own(obj(r.x), x.key))]), ...lists(r.bg).map(x => [str(x[0]), num(x[1])])]),
        notes:off('notes', arr(r.n).map(str).filter(Boolean)),
        next:S.next && !hidden('next') ? [nextName(S.next), S.next.call, S.next.scenes.map(s => [s.label, s.ie, s.home.name, TIME[s.dn] || '', place(s)])] : null,
        crew:off('crew', jobsOf(i).map(q => [q.name, q.people.filter(p => p.job || p.name).map(p => [p.job, p.name, p.call])]).filter(q => q[1].length)),
        meals:off('meals', [...(S.lunch ? [[S.lunch.t, when(S.lunch), str(r.lc)]] : []), ...carried(i, 'm').map(x => [str(x[0]), num(x[1]), str(x[2])])]).sort((a, b) => d.call === null ? 0 : near(a[1] ?? 1e4, d.call) - near(b[1] ?? 1e4, d.call)),
        radio:off('radio', carried(i, 'r').map(x => [str(x[1]), str(x[0])])), late:off('late', carried(i, 'l').map(x => [str(x[0]), str(x[1])]))};
    } finally { [D, B] = was; }
  }
  return {
    data, forPart, render, click, pick, rowKey, done, undo, pages,
    typing:() => !!edit, ids:() => Object.keys(recs()).map(Number).filter(Number.isFinite), name:() => 'Day ' + (index() + 1), check:() => work(index()).warn,
    forget(){ past = []; future = []; shutMove(); last = ''; }, reset(){ edit = null; cur = null; past = []; future = []; last = ''; shutMove(); },
    sections:() => '<b>Show on the sheet</b><div>' + SECTIONS.map(([k, n]) => '<button type="button" data-sec="' + k + '" aria-pressed="' + !hidden(k) + '">' + n + '</button>').join('') + '</div>',
    toggle(k){ done(true); act(() => { const L = arr(ex().makerHide); set('makerHide', L.includes(k) ? L.filter(x => x !== k) : [...L, k]); }); return !hidden(k); }
  };
});
