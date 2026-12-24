/* Movie Actor, the other parts read by a real person, and the shelf the self tapes sit on.
   Both are kept in this browser's own storage on this device. Nothing is sent. */

const DB = 'moviewriter-actor', RATE = 24000;
let opening = null;
const db = () => opening = opening || new Promise((res, rej) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('lines'); r.result.createObjectStore('takes', {keyPath:'id', autoIncrement:true}); };
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opening = null; }; res(r.result); }; r.onerror = () => { opening = null; rej(r.error); };
});
const ask = async (store, how, f) => { const tx = (await db()).transaction(store, how), q = f(tx.objectStore(store)); return new Promise((res, rej) => { tx.oncomplete = () => res(q?.result); tx.onerror = tx.onabort = () => rej(tx.error || new Error('storage')); }); };
const span = doc => IDBKeyRange.bound([doc], [doc, []]);
export const shelf = {
  keys:doc => ask('lines', 'readonly', s => s.getAllKeys(span(doc))).then(k => new Set(k.map(x => x[1]))),
  clip:(doc, id) => ask('lines', 'readonly', s => s.get([doc, id])),
  putClips:(doc, list) => ask('lines', 'readwrite', s => { for (const [id, c] of list) s.put(c, [doc, id]); }),
  dropClips:(doc, ids) => ask('lines', 'readwrite', s => { for (const id of ids) s.delete([doc, id]); }),
  takes:doc => ask('takes', 'readonly', s => s.getAll()).then(L => L.filter(t => t.doc === doc).map(t => t.blob instanceof Blob ? t : {...t, blob:new Blob([t.blob], {type:t.type})})),
  async putTake(t){ try { return await ask('takes', 'readwrite', s => s.add(t)); } catch { const b = await t.blob.arrayBuffer(); return ask('takes', 'readwrite', s => s.add({...t, blob:b, type:t.blob.type})); } }, // a private window keeps no files, only plain data
  dropTake:id => ask('takes', 'readwrite', s => s.delete(id)),
  async forget(doc){ // the script was deleted
    await ask('lines', 'readwrite', s => s.delete(span(doc)));
    const mine = (await shelf.takes(doc)).map(t => t.id); if (mine.length) await ask('takes', 'readwrite', s => { mine.forEach(id => s.delete(id)); });
  }
};

/* One spoken line: the quiet before and after cut off, brought to an even loudness. null when nobody spoke. */
export async function tidy(chunks, rate){
  const n = chunks.reduce((a, c) => a + c.length, 0), x = new Float32Array(n); let at = 0; for (const c of chunks){ x.set(c, at); at += c.length; }
  const w = Math.round(rate * .02), L = [];
  for (let i = 0; i + w <= n; i += w){ let s = 0, m = 0; for (let j = i; j < i + w; j++) m += x[j]; m /= w; for (let j = i; j < i + w; j++) s += (x[j] - m) ** 2; L.push(10 * Math.log10(s / w + 1e-12)); }
  if (L.length < 10) return null;
  const S = [...L].sort((a, b) => a - b), top = S[Math.floor(S.length * .95)], low = S[Math.floor(S.length * .1)], over = Math.max(top - 32, Math.min(low + 9, top - 8));
  const said = L.map(d => d > over), count = said.filter(Boolean).length;
  if (top < -58 || count < 8 || top - low < 8 && top < -45) return null;
  // a click or a tap on its own is not where the line starts or ends
  const solid = i => said[i] && (said[i + 1] && said[i + 2] || said[i - 1] && said[i - 2] || said[i - 1] && said[i + 1]);
  let a = 0, b = L.length - 1; while (a < b && !solid(a)) a++; while (b > a && !solid(b)) b--;
  const from = Math.max(0, a * w - Math.round(rate * .12)), to = Math.min(n, (b + 1) * w + Math.round(rate * .22));
  const V = L.filter((d, i) => said[i]).sort((p, q) => p - q), gain = 10 ** (Math.max(-12, Math.min(34, -19 - V[Math.floor(V.length * .7)])) / 20);
  const off = new OfflineAudioContext(1, Math.ceil((to - from) / rate * RATE), RATE), buf = off.createBuffer(1, to - from, rate); buf.copyToChannel(x.subarray(from, to), 0);
  const src = off.createBufferSource(), cut = off.createBiquadFilter(); cut.type = 'highpass'; cut.frequency.value = 80; src.buffer = buf; src.connect(cut); cut.connect(off.destination); src.start();
  const y = (await off.startRendering()).getChannelData(0), pcm = new Int16Array(y.length), edge = RATE * .012;
  for (let i = 0; i < y.length; i++){ let v = y[i] * gain; const h = Math.abs(v); if (h > .7) v = Math.sign(v) * (.7 + .28 * Math.tanh((h - .7) / .28)); pcm[i] = v * Math.min(1, i / edge, (y.length - 1 - i) / edge) * 32767; }
  return {pcm, rate:RATE};
}
export function sound(ctx, clip){
  const b = ctx.createBuffer(1, clip.pcm.length, clip.rate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = clip.pcm[i] / 32768;
  const s = ctx.createBufferSource(); s.buffer = b; return s;
}
const Ctx = () => new (window.AudioContext || window.webkitAudioContext)();
const TAP = "registerProcessor('mw-tap',class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(2048);this.n=0}process(i){const c=i[0][0];if(c)for(let k=0;k<c.length;k++){this.b[this.n++]=c[k];if(this.n===2048){this.port.postMessage(this.b.slice());this.n=0}}return true}})";

export function voices(A){
  const {esc, html, button, plural} = A;
  let have = new Set(), doc = '', ctx = null, src = null, turn = 0, rec = null, mic = null;
  const others = s => s.lines.filter(l => l.who !== A.me()), got = s => others(s).filter(l => have.has(l.id)).length;

  /* ---------- playing ---------- */
  const wake = () => { ctx = ctx && ctx.state !== 'closed' ? ctx : Ctx(); if (ctx.state !== 'running') ctx.resume().catch(() => {}); return ctx; }; // inside a tap
  const stop = () => { turn++; try { src?.stop(); } catch {} src = null; };
  // reads one line, then done(true). done(false): there is no recording that can be played, so someone else has to read it
  async function play(l, done){
    stop(); const id = turn; let c = null;
    try { c = rec?.got.get(l.id) || await shelf.clip(doc, l.id); wake(); if (ctx.state !== 'running') await Promise.race([ctx.resume(), new Promise(r => setTimeout(r, 600))]); } catch {}
    if (id !== turn) return; if (!c || ctx.state !== 'running') return done(false);
    const s = src = sound(ctx, c); let over = false; s.connect(ctx.destination);
    const end = () => { if (over || id !== turn) return; over = true; clearTimeout(t); src = null; done(true); }, t = setTimeout(end, c.pcm.length / c.rate * 1000 + 1200);
    s.onended = end; s.start(ctx.currentTime + .1);
  }

  /* ---------- recording ---------- */
  function micOff(){ mic?.stream.getTracks().forEach(t => t.stop()); mic?.ctx.close().catch(() => {}); mic = null; }
  async function micOn(mine){
    const c = Ctx(); c.resume().catch(() => {}); let stream = null;
    try {
      A.session('auto'); stream = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true, noiseSuppression:false, autoGainControl:false}});
      const url = URL.createObjectURL(new Blob([TAP], {type:'text/javascript'})); try { await c.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
      if (c.state !== 'running') await c.resume();
      if (rec !== mine) throw new DOMException('', 'AbortError');
      const node = new AudioWorkletNode(c, 'mw-tap'), mute = c.createGain(); mute.gain.value = 0; node.port.onmessage = e => { if (rec?.hot) rec.heard.push(e.data); };
      c.createMediaStreamSource(stream).connect(node); node.connect(mute); mute.connect(c.destination); mic = {stream, ctx:c, node};
      stream.getTracks()[0].onended = () => { if (rec === mine && rec.hot) halt(); };
      return true;
    } catch (e){
      stream?.getTracks().forEach(t => t.stop()); c.close().catch(() => {});
      if (rec === mine) MW.toast(e.name === 'NotAllowedError' ? ('Recording needs the microphone. Allow it ' + (MW.NATIVE ? 'in System Settings, Privacy & Security' : 'for this site') + ', then try again') : e.name === 'NotFoundError' ? 'No microphone found' : 'The microphone did not start. Try again');
      return false;
    }
  }
  async function record(s, again){
    A.hush(); stop(); micOff(); const L = others(s), todo = again ? L : L.filter(l => !have.has(l.id)); if (!todo.length) return;
    const mine = rec = {s, L, todo, at:0, got:new Map(), heard:[], hot:false, end:false, nudged:false}; await listen(mine);
  }
  async function listen(mine){
    draw(); if (!await micOn(mine)){ if (rec === mine && !rec.got.size) close(); else if (rec === mine) halt(); return; }
    A.awake(true); mine.heard = []; mine.hot = true; draw();
  }
  function halt(){ if (!rec) return; rec.hot = false; rec.heard = []; micOff(); A.awake(false); if (!rec.got.size) return close(); rec.end = true; draw(); }
  function close(){ rec = null; stop(); micOff(); A.awake(false); A.over(''); A.redraw(); }
  async function next(){
    if (!rec?.hot || rec.busy) return; const mine = rec, l = rec.todo[rec.at], heard = rec.heard; rec.heard = []; rec.busy = true;
    const c = await tidy(heard, mic.ctx.sampleRate).catch(() => null); if (rec !== mine) return; rec.busy = false;
    if (!c && !rec.nudged){ rec.nudged = true; rec.heard = heard.concat(rec.heard); return MW.toast('Nothing heard. Say it again, or press Next line once more to skip it'); }
    rec.nudged = false; if (c) rec.got.set(l.id, c); step(1);
  }
  function step(d){ rec.at = Math.max(0, rec.at + d); rec.heard = []; rec.nudged = false; if (rec.at >= rec.todo.length){ rec.at = rec.todo.length - 1; if (!rec.got.size) return close(); halt(); } else draw(); }
  async function use(){
    const mine = rec, id = doc; if (mine.saving) return; mine.saving = true;
    try { await shelf.putClips(id, mine.got); } catch { mine.saving = false; return MW.toast('There is no room left on this device for the recording'); }
    navigator.storage?.persist?.().catch(() => {});
    if (doc === id) mine.got.forEach((c, k) => have.add(k)); A.useRecorded(true, id); if (rec === mine) close();
  }
  function hear(){ // plays the scene's recorded lines, one after the other
    if (rec.playing){ stop(); rec.playing = 0; return draw(); }
    const mine = rec, L = rec.L.filter(l => rec.got.has(l.id) || have.has(l.id)); A.session('playback'); wake();
    const go = i => { if (rec !== mine) return; rec.playing = i < L.length ? i + 1 : 0; draw(); if (rec.playing) play(L[i], () => go(i + 1)); }; go(0);
  }
  async function wipe(){
    if (rec.got.size){ if (!confirm('Delete this recording?')) return; return close(); }
    if (!confirm('Delete the recording of this scene?')) return; const ids = rec.L.map(l => l.id);
    try { await shelf.dropClips(doc, ids); ids.forEach(i => have.delete(i)); } catch { MW.toast('Could not delete it. Try again'); } close();
  }
  function draw(){
    if (!rec) return; const s = rec.s, top = (l, m, r) => '<div class="ac-top">' + l + '<b>' + esc(s.name) + '</b><span>' + r + '</span></div>';
    if (!rec.end){
      const l = rec.todo[rec.at], i = s.lines.indexOf(l), one = (x, c) => x ? '<div class="ac-say ' + c + '"><b>' + esc(x.who) + '</b><p>' + A.parts(x) + '</p></div>' : '';
      return A.over(top('<button type="button" data-k="r-stop">Cancel</button>', '', (rec.at + 1) + ' of ' + rec.todo.length) +
        '<div class="ac-page"><div class="ac-run">' + one(s.lines[i - 1], 'past') + '<div class="ac-mine yours"><b>' + esc(l.who) + '</b><p>' + A.parts(l) + '</p></div>' + one(s.lines[i + 1], 'past') + '</div></div>' +
        '<div class="ac-bar">' + button('r-back', 'Back') + button('r-redo', 'Say it again') + button('r-next', rec.hot ? 'Next line' : 'One moment', ' go') + '</div>');
    }
    const n = rec.L.filter(l => rec.got.has(l.id) || have.has(l.id)).length, all = n === rec.L.length, fresh = rec.got.size > 0;
    A.over(top(fresh ? '<i></i>' : '<button type="button" data-k="r-close">Back</button>', '', '') + '<div class="ac-page"><div class="ac-end"><h1>' + (s.n ? 'Scene ' + esc(s.n) : 'Scene') + (all ? ' recorded' : '') + '</h1><p>' + (rec.playing ? 'Playing ' + rec.playing + ' of ' + n : all ? plural(n, 'line') : n + ' of ' + rec.L.length + ' lines recorded') + '</p><div class="ac-btns">' +
      (fresh ? button('r-use', 'Use it', ' go') : '') + (all ? '' : button('r-more', 'Carry on')) + button('r-hear', rec.playing ? 'Stop' : 'Listen', fresh ? '' : ' go') + (all ? button('r-again', 'Record it again') : '') + button('r-wipe', 'Delete') + '</div></div></div>');
  }
  function free(){ // may the page be changed? What was just read is not thrown away by a stray tap
    if (!rec) return true; if (!rec.end && rec.got.size){ halt(); return false; }
    if (rec.got.size){ MW.toast('Press Use it or Delete first'); return false; } close(); return true;
  }
  function drop(){ if (!rec) return; if (rec.got.size) use(); close(); } // leaving altogether: kept
  const keys = {
    'r-stop':() => rec.got.size ? halt() : close(), 'r-close':close, 'r-back':() => { if (rec.hot) step(-1); }, 'r-redo':() => { rec.heard = []; rec.got.delete(rec.todo[rec.at].id); rec.nudged = false; MW.toast('Say it again'); }, 'r-next':next,
    'r-use':use, 'r-hear':hear, 'r-wipe':wipe, 'r-again':() => { const s = rec.s; close(); record(s, true); },
    'r-more':() => { stop(); rec.playing = 0; rec.end = false; rec.todo = rec.L.filter(l => !have.has(l.id) && !rec.got.has(l.id)); rec.at = 0; listen(rec); }
  };

  /* ---------- the Voices page ---------- */
  function page(el, bar, scenes, cast, own){
    const using = A.usingRecorded(), seg = '<div class="ac-opt"><em>Other parts</em>' + A.choice('voices', using ? 'rec' : 'own', [['own', own + ' voices'], ['rec', 'Recorded']]) + '</div>';
    if (!using) html(el, '<div class="ac-who">' + seg + '<table><thead><tr><th>Character</th><th>Voice</th></tr></thead><tbody>' + cast.map(c => '<tr><td>' + esc(A.title(c.key)) + '</td><td>' + esc((MW.insights.cfgFor(c.key).voice?.name || 'Automatic').replace(/\s*\(.*\)$/, '')) + '</td></tr>').join('') + '</tbody></table></div>');
    else html(el, '<div class="ac-who">' + seg + '<div class="ac-scs">' + scenes.map(s => { const n = others(s).length, k = got(s); return n ? '<div class="ac-sc"><u>' + esc(s.n) + '</u><div><b>' + esc(s.name) + '</b><span>' + (k === n ? plural(n, 'line') + ', recorded' : k ? k + ' of ' + n + ' lines recorded' : plural(n, 'line')) + '</span></div>' + button(k === n ? 'v-play' : 'v-rec', k === n ? 'Play' : 'Record', k === n ? '' : ' go') + '</div>' : ''; }).join('') + '</div></div>');
    html(bar, using ? '' : button('v-cast', 'Change voices', ' go'));
  }
  return {
    shelf, others, play, stop, wake, record, hear, have:id => have.has(id),
    ready:s => others(s).every(l => have.has(l.id)), clip:l => shelf.clip(doc, l.id), page,
    get busy(){ return !!rec; }, get hot(){ return !!rec && !rec.end; }, halt, free, drop,
    async load(id){ doc = id; have = new Set(); try { const k = await shelf.keys(id); if (doc === id) have = k; } catch {} },
    open(s){ A.hush(); rec = {s, L:others(s), todo:[], at:0, got:new Map(), heard:[], end:true}; hear(); },
    key(k){ if (!rec || !keys[k]) return false; keys[k](); return true; }
  };
}
