/* Movie Actor, Self Tape: the camera films you while the other parts are read.
   Recorded parts are mixed straight into the video. A computer voice cannot be, so then the microphone picks it up from the room.
   Takes stay in this browser's own storage on this device. Nothing is sent. */
import {listener} from './hands-free.mjs';
import {shelf, sound} from './actor-voices.mjs';

export function selfTape(A){
  const {esc, html, button, plural} = A, W = ms => new Promise(r => setTimeout(r, ms)), handheld = matchMedia('(pointer:coarse)').matches;
  let on = false, s = null, doc = '', view = 'ready', stream = null, opening = 0, why = '', takes = [], roll = null, watching = null, url = '';
  let show = ['off', 'letters', 'show'].includes(A.kept().tape) ? A.kept().tape : 'off', face = A.kept().face === 'environment' ? 'environment' : 'user';
  const film = document.createElement('div'); film.className = 'ac-film'; film.hidden = true; film.innerHTML = '<video playsinline muted autoplay></video><div class="ac-near" hidden></div><div class="ac-time" hidden></div><div class="ac-fb"></div><div class="ac-count" hidden></div>'; A.root.append(film);
  const cam = film.querySelector('video'), near = film.querySelector('.ac-near'), time = film.querySelector('.ac-time'), fb = film.querySelector('.ac-fb'), count = film.querySelector('.ac-count');
  const phone = () => document.body.classList.contains('phone'), recorded = () => A.usingRecorded() && A.ready(s); // the other parts: a real person, or the phone's own voices
  const here = () => takes.filter(t => t.scene === key()), key = () => s.n + '|' + s.name, clock = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  const mins = t => clock(Math.max(1, Math.round(t)));

  /* ---------- the camera ---------- */
  function off(){ opening++; stream?.getTracks().forEach(t => { t.onended = null; t.stop(); }); stream = null; cam.srcObject = null; }
  let waking = null; const camera = () => waking = waking || wakeCamera().finally(() => { waking = null; }); // one question to the phone at a time
  async function wakeCamera(){
    off(); const id = opening, echo = recorded(); why = '';
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new DOMException('', 'NotSupportedError');
      A.session('auto');
      const x = await navigator.mediaDevices.getUserMedia({video:{facingMode:face, width:{ideal:1920}, height:{ideal:1080}}, audio:{echoCancellation:echo, noiseSuppression:false, autoGainControl:false}});
      if (id !== opening || !on) return void x.getTracks().forEach(t => t.stop());
      stream = x; stream.echo = echo; x.getTracks().forEach(t => t.onended = () => { if (stream !== x) return; roll ? finish() : off(); why = 'The camera stopped.'; draw(); });
    } catch (e){
      if (id !== opening) return;
      why = e.name === 'NotAllowedError' ? ('Self Tape needs the camera and the microphone. Allow them ' + (MW.NATIVE ? 'in System Settings, Privacy & Security' : 'for this site') + ', then try again.') : e.name === 'NotFoundError' ? 'No camera found.' : e.name === 'NotSupportedError' ? 'This browser cannot film.' : 'The camera did not start.';
    }
    draw();
  }
  const side = matchMedia('(orientation:landscape) and (max-height:500px)'), full = () => A.root.classList.toggle('filming', on && !film.hidden && (!!roll || side.matches)); // a phone on its side: the picture fills the screen
  side.addEventListener('change', full); matchMedia('(max-width:600px)').addEventListener('change', () => { if (on && !roll) draw(); });
  const shows = [['off', 'Off'], ['letters', 'First letters'], ['show', 'Show']];
  const row = (k, label, list) => '<label class="ac-row"><span>' + label + '</span><select data-pick="' + k + '">' + list.map(([v, n]) => '<option value="' + v + '">' + n + '</option>').join('') + '</select></label>';
  A.root.addEventListener('change', e => { const x = e.target.closest('[data-pick]'); if (x) choose(x.dataset.pick, x.value); });
  const live = () => on && !document.hidden && view === 'ready' && !roll && !watching && !A.busy();
  function draw(){
    if (!on || !s) return;
    const L = here(), all = recorded(), cues = A.others(s).length;
    film.hidden = !(roll || view === 'ready' && stream && !A.busy()); full(); film.classList.toggle('back', face !== 'user'); A.root.classList.toggle('upright', view === 'ready' && phone());
    if (view === 'takes'){
      A.setHead(s.name, plural(L.length, 'take'));
      html(A.page, '<div class="ac-tape">' + L.slice().reverse().map(t => '<div class="ac-tk"><img alt="" src="' + t.pic + '"><div><b>Take ' + t.n + '</b><span>' + mins(t.dur) + '</span></div>' + button('t-watch" data-id="' + t.id, 'Watch') + button('t-save" data-id="' + t.id, 'Save', ' go') + '</div>').join('') + '</div>');
      return html(A.bar, button('t-again', 'Record another', ' go'));
    }
    A.setHead(s.name, plural(s.lines.filter(l => l.who === A.me()).length, 'line'));
    const voices = [['own', A.own + ' voices'], ['rec', A.ready(s) ? 'Recorded' : 'Record them']], small = phone();
    html(A.page, '<div class="ac-tape"><div class="ac-cam' + (face === 'user' ? '' : ' back') + '">' + (why ? '<p>' + esc(why) + '</p>' + button('t-cam', 'Try again') : '<video playsinline muted autoplay></video>') + (small && !why ? button('t-flip', 'Flip') : '') + '</div>' + (small ? '' :
      (cues ? '<div class="ac-opt"><em>Other parts</em>' + A.choice('cues', all ? 'rec' : 'own', voices) + '</div>' : '') +
      '<div class="ac-opt"><em>My lines on screen</em>' + A.choice('tape', show, shows) + '</div>' +
      (handheld ? '<div class="ac-opt"><em>Camera</em>' + A.choice('face', face, [['user', 'Front'], ['environment', 'Back']]) + '</div>' : '')) + '</div>');
    const v = A.page.querySelector('video'); if (v && v.srcObject !== stream){ v.srcObject = stream; if (stream) v.play().catch(() => {}); }
    if (cam.srcObject !== stream){ cam.srcObject = stream; if (stream) cam.play().catch(() => {}); }
    const go = button('t-roll', 'Record', ' go');
    html(A.bar, (small ? (cues ? row('cues', 'Other parts', voices) : '') + row('tape', 'My lines on screen', shows) : '') + (L.length ? button('t-takes', plural(L.length, 'take')) : '') + go);
    A.bar.querySelectorAll('[data-pick]').forEach(x => { x.value = x.dataset.pick === 'cues' ? all ? 'rec' : 'own' : show; });
    if (!roll) html(fb, go);
    if (live() && !why && (!stream && !draw.asked || stream && stream.echo !== all)){ draw.asked = true; camera().finally(() => { draw.asked = false; if (live() && !stream && !why) draw(); }); }
  }

  /* ---------- filming ---------- */
  async function start(){
    if (roll || start.early) return; A.wake(); // inside the tap, or the phone's voices stay silent
    if (!stream){ start.early = true; why = ''; const was = key(); try { await camera(); if (!stream && !why && on) await camera(); } finally { start.early = false; } if (!stream || !live() || key() !== was) return; } // pressed before the camera was ready: it films as soon as it is
    const mine = roll = {items:s.lines, scene:s, key:key(), over:false, ctx:new (window.AudioContext || window.webkitAudioContext)()}, ctx = mine.ctx, dead = () => roll !== mine || mine.over;
    ctx.resume().catch(() => {}); A.awake(true); draw(); near.hidden = time.hidden = true;
    html(fb, button('t-stop', 'Cancel')); count.hidden = false;
    // the actor's own voice comes from across the room: lifted, then held under the ceiling
    const src = ctx.createMediaStreamSource(new MediaStream(stream.getAudioTracks())), cut = ctx.createBiquadFilter(), ear = ctx.createAnalyser(), buf = new Float32Array(2048), lift = ctx.createGain(), hold = ctx.createDynamicsCompressor(), out = mine.out = ctx.createMediaStreamDestination();
    cut.type = 'highpass'; cut.frequency.value = 90; ear.fftSize = 2048; lift.gain.value = stream.echo ? 3 : 4; hold.threshold.value = -16; hold.knee.value = 10; hold.ratio.value = 8; hold.attack.value = .004; hold.release.value = .2;
    src.connect(cut); cut.connect(ear); cut.connect(lift); lift.connect(hold); hold.connect(out);
    mine.level = () => { ear.getFloatTimeDomainData(buf); let q = 0; for (const x of buf) q += x * x; return 10 * Math.log10(q / buf.length + 1e-12); };
    // everything is fetched before the first word, so no line comes late
    mine.clips = new Map(); if (A.usingRecorded()) try { for (const l of A.others(s)) if (A.have(l.id)) mine.clips.set(l.id, await A.clip(l)); } catch {}
    for (let n = 5; n; n--){ count.textContent = n; await W(1000); if (dead()) return; }
    count.hidden = true; if (ctx.state !== 'running') await Promise.race([ctx.resume(), W(500)]);
    const type = ['video/mp4', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)) || '', parts = mine.parts = [];
    try {
      mine.rec = new MediaRecorder(new MediaStream([...stream.getVideoTracks(), ...out.stream.getAudioTracks()]), {...(type && {mimeType:type}), videoBitsPerSecond:6e6, audioBitsPerSecond:16e4});
      mine.rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); }; await new Promise((r, no) => { mine.rec.onstart = r; mine.rec.onerror = e => no(e.error || e); mine.rec.start(); setTimeout(r, 1500); });
    } catch { stopAll(); MW.toast('This device could not start filming'); return draw(); }
    if (dead()) return; mine.rec.onerror = () => finish();
    mine.from = performance.now(); mine.n = Math.max(0, ...here().map(t => t.n)) + 1; mine.pic = still();
    const tick = () => { time.textContent = 'Take ' + mine.n + '\u2002' + clock((performance.now() - mine.from) / 1000); }; tick(); time.hidden = false; mine.tick = setInterval(tick, 250);
    buttons(false); await W(600);
    for (const l of mine.items){
      if (dead()) return; const my = l.who === A.me(); card(l, my); buttons(my);
      if (my) await mineTurn(mine, l); else await theirs(mine, l);
    }
    if (dead()) return; card(null); buttons(false); await W(1000); if (!dead()) finish();
  }
  const buttons = my => html(fb, (my ? button('t-next', 'Next line') : '') + button('t-stop', 'Stop', ' go'));
  // always says whose turn it is. Your own words only when you asked for them
  function card(l, my){
    near.hidden = !l; if (!l) return; near.classList.toggle('theirs', !my);
    near.innerHTML = '<b>' + esc(l.who) + '</b>' + (my && show === 'off' ? '' : '<p>' + (my && show === 'letters' ? A.parts(l, A.letters) : A.parts(l)) + '</p>'); near.scrollTop = 0; near.classList.toggle('right', screen.orientation?.type === 'landscape-secondary');
  }
  const theirs = (r, l) => new Promise(done => {
    r.go = done; const c = r.clips.get(l.id); if (!c) return A.say(l, done);
    const b = r.src = sound(r.ctx, c), t = setTimeout(done, c.pcm.length / c.rate * 1000 + 1200); b.connect(r.ctx.destination); b.connect(r.out); b.onended = () => { clearTimeout(t); done(); }; b.start(r.ctx.currentTime + .12);
  });
  const mineTurn = (r, l) => new Promise(done => {
    const e = listener(A.words(l).split(/\s+/).length), from = performance.now() + 250; clearInterval(r.ear);
    r.go = () => { clearInterval(r.ear); done(); };
    r.ear = setInterval(() => { const t = performance.now(); if (t > from && e.hear(r.level(), t)) r.go(); }, 40);
  });
  function still(){ try { const c = document.createElement('canvas'), w = cam.videoWidth, h = cam.videoHeight; c.width = 288; c.height = 162; const k = Math.max(288 / w, 162 / h); c.getContext('2d').drawImage(cam, (288 - w * k) / 2, (162 - h * k) / 2, w * k, h * k); return c.toDataURL('image/jpeg', .7); } catch { return ''; } }
  function stopAll(){ // everything but the recorder
    const r = roll; if (!r) return; r.over = true; roll = null; clearInterval(r.tick); clearInterval(r.ear); try { r.src?.stop(); } catch {} A.hushSay(); A.awake(false); near.hidden = time.hidden = count.hidden = true; r.go?.(); r.shut = () => r.ctx.close().catch(() => {}); if (!r.rec) r.shut();
  }
  async function finish(){
    const r = roll; if (!r) return; if (!r.from){ stopAll(); if (r.rec) r.shut(); return draw(); }
    const dur = (performance.now() - r.from) / 1000, end = new Promise(k => { r.rec.onstop = k; setTimeout(k, 6000); }); stopAll();
    try { r.rec.state !== 'inactive' && r.rec.stop(); } catch {} await end; r.shut(); off();
    const blob = new Blob(r.parts, {type:(r.rec.mimeType || 'video/mp4').split(';')[0]});
    if (blob.size && dur > 1){
      const t = {doc:A.doc(), scene:r.key, label:r.scene.n, part:A.me(), n:r.n, dur, pic:r.pic, blob, at:Date.now()};
      try { t.id = await shelf.putTake(t); } catch { t.id = 'm' + Date.now(); MW.toast('No room to keep this take. Save it now, before you close Movie Actor', 8000); }
      if (t.doc === A.doc()) takes.push(t); navigator.storage?.persist?.().catch(() => {}); if (s && key() === r.key) view = 'takes';
    }
    draw(); if (on) A.page.scrollTop = 0;
  }

  /* ---------- the takes ---------- */
  const find = b => takes.find(t => String(t.id) === b.dataset.id) || watching;
  function name(t){ return (A.title(t.part) + (t.label ? ', Scene ' + t.label : '') + ', Take ' + t.n).replace(/[\\/:*?"<>|]/g, ' ') + (/mp4/.test(t.blob.type) ? '.mp4' : '.webm'); }
  async function save(t){
    const f = new File([t.blob], name(t), {type:t.blob.type});
    if (handheld && navigator.canShare?.({files:[f]})){ try { await navigator.share({files:[f]}); } catch (e){ if (e.name !== 'AbortError') MW.toast('Could not save. Try again'); } return; }
    const a = document.createElement('a'), u = URL.createObjectURL(t.blob); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000);
  }
  function watch(t){ watching = t; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(t.blob); A.session('playback');
    A.over('<div class="ac-top"><button type="button" data-k="t-shut">Back</button><b>Take ' + t.n + '</b><span>' + mins(t.dur) + '</span></div><div class="ac-watch"><video controls playsinline autoplay src="' + url + '"></video></div><div class="ac-bar">' + button('t-bin', 'Delete') + button('t-save" data-id="' + t.id, 'Save', ' go') + '</div>'); }
  function shut(){ if (!watching) return; watching = null; A.over(''); URL.revokeObjectURL(url); url = ''; }
  async function bin(){ const t = watching; if (!t || !confirm('Delete take ' + t.n + '? This cannot be undone.')) return; try { if (typeof t.id === 'number') await shelf.dropTake(t.id); } catch { return MW.toast('Could not delete it. Try again'); } takes = takes.filter(x => x !== t); shut(); if (!here().length) view = 'ready'; draw(); }

  function choose(k, v){
    if (k === 'cues'){ if (v === 'rec' && !A.ready(s)){ off(); return A.recordParts(s); } A.useRecorded(v === 'rec'); }
    else if (k === 'tape'){ show = v; A.keep(o => { o.tape = v; }); }
    else { face = v; A.keep(o => { o.face = v; }); off(); why = ''; }
    draw();
  }
  const keys = {
    't-roll':start, 't-stop':finish, 't-next':() => roll?.go?.(), 't-cam':() => { why = ''; draw(); }, 't-flip':() => choose('face', face === 'user' ? 'environment' : 'user'), 't-takes':() => { off(); view = 'takes'; draw(); }, 't-again':() => { view = 'ready'; why = ''; draw(); },
    't-watch':b => watch(find(b)), 't-save':b => { const t = find(b); if (t) save(t); }, 't-shut':() => { shut(); draw(); }, 't-bin':bin
  };
  return {
    draw, get rolling(){ return !!roll; }, get watching(){ return !!watching; }, finish,
    async load(doc){ takes = []; try { const L = await shelf.takes(doc); if (doc === A.doc()) takes = L; } catch {} if (on){ if (here().length && view === 'ready' && !stream) view = 'takes'; draw(); } },
    enter(scene){ on = true; if (s !== scene){ const was = s && doc + key(); s = scene; doc = A.doc(); if (was !== doc + key() || view === 'takes' && !here().length){ why = ''; view = here().length ? 'takes' : 'ready'; } } draw(); }, // the same scene read again, as when the phone is turned, stays where it was
    leave(){ if (!on) return; on = false; shut(); if (roll) finish(); off(); film.hidden = true; full(); A.root.classList.remove('upright'); why = ''; },
    hide(){ if (roll) finish(); else off(); }, back(){ if (on) draw(); },
    space(){ if (!roll) return false; if (fb.querySelector('[data-k=t-next]')) roll.go?.(); return true; },
    choose,
    key(k, b){ if (!keys[k]) return false; keys[k](b); return true; }
  };
}
