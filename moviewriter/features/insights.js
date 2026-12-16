'use strict';
/* =========================================================
   MOVIE WRITER feature module: insights
   1. Table read  (⌘⇧R)  speechSynthesis read-through with cast voices
   2. Insights    (⌘⇧I)  full-screen script telemetry dashboard
   ========================================================= */
(function(){
  const MW = window.MW;
  if(!MW) return;

  /* ---------------- shared helpers ---------------- */
  const $ = s => document.querySelector(s);
  const escH = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const words = s => (String(s).match(/[A-Za-z0-9'’]+/g) || []).length;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hue = n => {
    if(typeof MW.hueOf === 'function'){ try { return MW.hueOf(n); } catch(e){} }
    let h = 0; for(const c of n) h = (h * 31 + c.charCodeAt(0)) % 360; return h;
  };
  const cleanName = x => (MW.cleanChar ? MW.cleanChar(x) : String(x).toUpperCase().replace(/\s*\(.*?\)\s*/g,' ').trim());
  const textOf = b => MW.textOf(b);
  function settings(){
    const ex = MW.state.extra || (MW.state.extra = {});
    if(!ex.insights || typeof ex.insights !== 'object') ex.insights = {};
    const s = ex.insights;
    if(!s.voices) s.voices = {};
    if(s.rate == null) s.rate = 1;
    return s;
  }
  function persist(){ try { MW.scheduleSave(); } catch(e){} }
  function cmd(group, label, fn, kbd){ try { MW.addMenuItem(group, label, fn, kbd); } catch(e){ /* command bar not available */ } }
  const mainEl = () => $('#main');
  function scrollToBlock(b, smooth){
    const m = mainEl(); if(!m || !b) return;
    const r = b.getBoundingClientRect(), mr = m.getBoundingClientRect();
    const target = m.scrollTop + r.top - mr.top - mr.height * 0.38;
    if(Math.abs(r.top - (mr.top + mr.height * 0.38)) < mr.height * 0.18) return;
    m.scrollTo({top: target, behavior: smooth ? 'smooth' : 'auto'});
  }

  /* =========================================================
     ANALYSIS (pure: items = [{t, x, y, h}], unit = px per page)
     ========================================================= */
  function todOf(head){
    const H = head.toUpperCase();
    if(typeof MW.todOf === 'function'){ try { const r = MW.todOf(H); if(r) return r; } catch(e){} }
    const tail = H.split(' - ').slice(1).join(' ');
    if(/NIGHT|EVENING|MIDNIGHT/.test(tail)) return 'night';
    if(/DUSK|DAWN|SUNSET|SUNRISE|MAGIC HOUR|TWILIGHT/.test(tail)) return 'dusk';
    if(/DAY|MORNING|AFTERNOON|NOON/.test(tail)) return 'day';
    return '';
  }
  const INHERIT_RE = /CONTINUOUS|LATER|SAME|MOMENTS|CONT'D|CONTD/;

  function analyze(items, unit){
    unit = unit || MW.PAGE_H || 888;
    const n = items.length;
    const last = items[n - 1];
    const totalY = n ? Math.max(1, last.y + last.h) : 1;
    const total = totalY / unit;                                   // pages (fractional)
    const scenes = [];
    let cur = null, realN = 0;
    const open = (i, head, opening) => {
      cur = {i, head, n: opening ? 0 : ++realN, tod: '', y0: items[i] ? items[i].y : 0, y1: 0,
        dlg: 0, act: 0, speak: {}, present: new Set()};
      scenes.push(cur);
    };
    items.forEach((it, i) => {
      if(it.t === 'scene'){ open(i, it.x.trim() || '(untitled scene)'); }
      else if(!cur){ if(!it.x.trim()) return; open(i, 'OPENING', true); cur.opening = true; }
    });
    // second pass: fill scene content
    const chars = {};
    const speeches = [];
    let si = -1, speaker = null, speech = null;
    const sceneStarts = scenes.map(s => s.i);
    items.forEach((it, i) => {
      while(si + 1 < scenes.length && sceneStarts[si + 1] <= i) si++;
      const sc = scenes[si]; if(!sc) return;
      const w = words(it.x);
      if(it.t === 'character'){
        speaker = cleanName(it.x);
        if(!speaker){ speech = null; return; }
        const c = chars[speaker] || (chars[speaker] = {name: speaker, words: 0, cues: 0, scenes: new Set(), mentions: new Set(), first: i});
        c.cues++; c.scenes.add(si); sc.present.add(speaker);
        speech = {name: speaker, i, words: 0, text: '', scene: sc.n, si};
        speeches.push(speech);
        return;
      }
      if((it.t === 'dialogue' || it.t === 'parenthetical') && speaker && speech){
        if(it.t === 'dialogue'){
          chars[speaker].words += w; sc.speak[speaker] = (sc.speak[speaker] || 0) + w;
          speech.words += w; speech.text += (speech.text ? ' ' : '') + it.x.trim();
        }
        sc.dlg += w; return;
      }
      speaker = null; speech = null;
      if(it.t !== 'transition') sc.act += w;
    });
    // geometry + time of day inheritance
    let prevTod = '';
    scenes.forEach((s, k) => {
      const next = scenes[k + 1];
      s.y1 = next ? items[next.i].y : totalY;
      s.pg = items[s.i] && items[s.i].pg || null;
      s.p0 = s.y0 / unit; s.p1 = s.y1 / unit; s.len = Math.max(0, s.p1 - s.p0);
      let tod = s.opening ? '' : todOf(s.head);
      if(!tod && !s.opening && INHERIT_RE.test(s.head.toUpperCase().split(' - ').slice(1).join(' '))) tod = prevTod;
      s.tod = tod; if(tod) prevTod = tod;
    });
    // action-line mentions count as presence (first token of name, whole word)
    const names = Object.keys(chars);
    const keyOf = {};
    names.forEach(nm => { const k = nm.trim(); if(k.length >= 2) keyOf[nm] = new RegExp('(^|[^A-Za-z])' + k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\s+/g, '\\s+') + '(?![A-Za-z])', 'i'); });
    si = -1;
    items.forEach((it, i) => {
      while(si + 1 < scenes.length && sceneStarts[si + 1] <= i) si++;
      if(si < 0 || (it.t !== 'action' && it.t !== 'shot')) return;
      names.forEach(nm => { if(keyOf[nm] && keyOf[nm].test(it.x) && !chars[nm].scenes.has(si)){ chars[nm].mentions.add(si); scenes[si].present.add(nm); } });
    });
    const totalDlg = names.reduce((a, nm) => a + chars[nm].words, 0);
    const cast = names.map(nm => chars[nm]).sort((a, b) => (b.words - a.words) || (b.cues - a.cues));
    cast.forEach(c => { c.share = totalDlg ? c.words / totalDlg : 0; c.hue = hue(c.name); });

    // disappearances: long gaps between appearances
    const thr = Math.max(1.5, total * 0.18);
    const gaps = [];
    cast.forEach(c => {
      const pres = [...new Set([...c.scenes, ...c.mentions])].sort((a, b) => a - b);
      if(c.cues < 2 || pres.length < 2) return;
      let best = null;
      for(let k = 1; k < pres.length; k++){
        const a = scenes[pres[k - 1]], b = scenes[pres[k]];
        const g = b.p0 - a.p1;
        if(g >= thr && (!best || g > best.gap)) best = {name: c.name, hue: c.hue, gap: g, from: a, to: b, missed: pres[k] - pres[k - 1] - 1};
      }
      if(best && best.missed > 0) gaps.push(best);
    });
    gaps.sort((a, b) => b.gap - a.gap);

    // density bins
    const bin = total <= 24 ? 0.5 : 1;
    const nb = Math.max(1, Math.ceil(total / bin - 1e-6));
    const dens = Array.from({length: nb}, (_, k) => ({p0: k * bin, p1: Math.min(total, (k + 1) * bin), dlg: 0, act: 0, bi: -1}));
    items.forEach((it, idx) => {
      const kb = clamp(Math.floor(it.y / unit / bin), 0, nb - 1);
      if(dens[kb].bi < 0 && it.x.trim()) dens[kb].bi = idx;
      const w = words(it.x); if(!w) return;
      const key = (it.t === 'dialogue' || it.t === 'parenthetical') ? 'dlg' : (it.t === 'action' || it.t === 'shot' || it.t === 'scene') ? 'act' : null;
      if(!key) return;
      // spread a block's words over the vertical span it occupies
      const a = it.y / unit / bin, b = Math.max(a + 1e-6, (it.y + Math.max(1, it.h)) / unit / bin);
      for(let k = Math.floor(a); k < b && k < nb; k++){
        const ov = Math.min(b, k + 1) - Math.max(a, k);
        if(ov > 0) dens[clamp(k, 0, nb - 1)][key] += w * ov / (b - a);
      }
    });

    dens.forEach(d => { d.dlg = Math.round(d.dlg); d.act = Math.round(d.act); });
    // structure markers
    const marks = [0.25, 0.5, 0.75].map((f, k) => {
      const p = total * f;
      const s = scenes.find(x => p >= x.p0 && p < x.p1) || scenes[scenes.length - 1] || null;
      return {f, p, scene: s, label: ['Act I break', 'Midpoint', 'Act II break'][k]};
    });

    const realScenes = scenes.filter(s => !s.opening);
    const avg = realScenes.length ? realScenes.reduce((a, s) => a + s.len, 0) / realScenes.length : 0;
    const totAct = scenes.reduce((a, s) => a + s.act, 0);
    const todLen = {day: 0, night: 0, dusk: 0, '': 0};
    realScenes.forEach(s => { todLen[s.tod || ''] += s.len; });
    return {
      total, unit, scenes, realScenes, cast, speeches: speeches.filter(s => s.words > 0).sort((a, b) => b.words - a.words).slice(0, 8),
      gaps, dens, bin, marks, avg, totalDlg, totAct, todLen,
      longest: realScenes.slice().sort((a, b) => b.len - a.len)[0] || null,
    };
  }

  function collect(){
    const ed = MW.ed; const bl = MW.blocks();
    const top0 = ed.offsetTop;
    const pOf = MW.pageOf;
    let items = bl.map(b => ({t: b.dataset.t, x: textOf(b), y: b.offsetTop - top0, h: b.offsetHeight, pg: pOf && pOf.get ? pOf.get(b) : null}));
    const totalY = items.length ? items[items.length - 1].y + items[items.length - 1].h : 0;
    if(!totalY){
      // editor not laid out (hidden view): estimate geometry from text length
      const W = {scene: 61, action: 61, shot: 61, transition: 61, character: 38, dialogue: 35, parenthetical: 19};
      const GAP = {dialogue: 0, parenthetical: 0};
      let y = 0;
      items = items.map((it, i) => {
        const lines = Math.max(1, Math.ceil(it.x.length / (W[it.t] || 61)));
        const gap = i ? (GAP[it.t] === 0 ? 0 : (it.t === 'scene' ? 32 : 16)) : 0;
        y += gap; const o = Object.assign(it, {y, h: lines * 16}); y += lines * 16; return o;
      });
    }
    const ty = items.length ? items[items.length - 1].y + items[items.length - 1].h : 1;
    const PH = MW.PAGE_H || 888;
    const pg = MW.pages;
    const unit = pg && pg > 0 ? Math.max(PH, ty / pg) : PH;
    return {bl, data: analyze(items, unit)};
  }

  /* =========================================================
     TABLE READ
     ========================================================= */
  const NOVELTY = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Pipe Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Deranged|Hysterical)\b/i;
  const TR = {on: false, playing: false, cur: null, tok: 0, timer: null, watch: null, silent: false, misses: 0, sayTok: 0};
  const hasTTS = 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function';
  let voiceCache = [];
  function allVoices(){
    if(!hasTTS) return [];
    try { const v = speechSynthesis.getVoices() || []; if(v.length) voiceCache = v; } catch(e){}
    return voiceCache;
  }
  function voicePool(){
    const all = allVoices(); if(!all.length) return [];
    const lang = (document.documentElement.lang || navigator.language || 'en').slice(0, 2).toLowerCase();
    let pool = all.filter(v => (v.lang || '').toLowerCase().startsWith(lang) && !NOVELTY.test(v.name));
    if(!pool.length) pool = all.filter(v => !NOVELTY.test(v.name));
    if(!pool.length) pool = all.slice();
    // one entry per base voice name (prefer the user's locale) so cast members never share a voice
    const loc = (navigator.language || 'en-US').toLowerCase(), seen = new Map();
    pool.forEach(v => {
      const base = v.name.replace(/\s*\(.*\)$/, '').trim();
      const cur = seen.get(base);
      if(!cur || ((v.lang || '').toLowerCase() === loc && (cur.lang || '').toLowerCase() !== loc) || (v.default && !cur.default)) seen.set(base, v);
    });
    return [...seen.values()];
  }
  if(hasTTS){ try { speechSynthesis.addEventListener('voiceschanged', () => { allVoices(); if(castPop && castPop.classList.contains('open')) renderCast(); }); } catch(e){} allVoices(); }
  function waitVoices(ms){
    return new Promise(res => {
      if(!hasTTS || allVoices().length) return res(allVoices());
      const t = setTimeout(() => res(allVoices()), ms);
      try { speechSynthesis.addEventListener('voiceschanged', function h(){ clearTimeout(t); speechSynthesis.removeEventListener('voiceschanged', h); res(allVoices()); }); } catch(e){ res([]); }
    });
  }
  const NARR = '__narrator';
  function autoCfg(name){
    const pool = voicePool(); const s = settings();
    const narrIdx = (() => { const d = pool.findIndex(v => v.default); return d >= 0 ? d : 0; })();
    if(name === NARR) return {voice: pool[narrIdx] || null, pitch: 1, rate: 1};
    const cast = MW.characters();
    let k = cast.indexOf(name); if(k < 0) k = cast.length + (hue(name) % 7);
    const h = hue(name);
    let voice = null;
    if(pool.length > 1){
      const others = pool.filter((_, i) => i !== narrIdx);
      voice = others[k % others.length];
    } else voice = pool[0] || null;
    // when voices repeat, spread pitch/rate so each person still sounds distinct
    const lap = pool.length > 1 ? Math.floor(k / Math.max(1, pool.length - 1)) : k;
    const pitch = clamp(0.92 + ((h % 5) - 2) * 0.05 + (lap % 2 ? 0.22 : 0) * (lap % 4 > 1 ? -1 : 1), 0.55, 1.7);
    const rate = clamp(0.97 + ((h >> 2) % 5 - 2) * 0.03, 0.8, 1.2);
    void s;
    return {voice, pitch: +pitch.toFixed(2), rate: +rate.toFixed(2)};
  }
  function cfgFor(name){
    const a = autoCfg(name); const o = settings().voices[name];
    if(!o) return a;
    const pool = allVoices();
    const voice = o.v ? (pool.find(v => v.voiceURI === o.v) || pool.find(v => v.name === o.v) || a.voice) : a.voice;
    return {voice, pitch: o.p != null ? o.p : a.pitch, rate: o.r != null ? o.r : a.rate, custom: true};
  }

  function speakerOf(b){
    const t = b.dataset.t;
    if(t !== 'dialogue') return null;
    let p = b.previousElementSibling;
    while(p && (p.dataset.t === 'dialogue' || p.dataset.t === 'parenthetical')) p = p.previousElementSibling;
    return p && p.dataset.t === 'character' ? cleanName(textOf(p)) || null : null;
  }
  function readable(b){
    if(!b || !b.classList || !b.classList.contains('b')) return false;
    const x = textOf(b).trim(); if(!x) return false;
    const s = settings(), t = b.dataset.t;
    if(t === 'character') return false;
    if(t === 'parenthetical') return !s.skipParen;
    if(t === 'action' || t === 'shot' || t === 'transition') return !s.skipAction;
    return true;
  }
  function nextReadable(b, dir){
    let x = b ? (dir < 0 ? b.previousElementSibling : b.nextElementSibling) : null;
    while(x && !readable(x)) x = dir < 0 ? x.previousElementSibling : x.nextElementSibling;
    return x;
  }
  function spoken(b){
    let x = textOf(b).trim(); const t = b.dataset.t;
    if(t === 'scene'){
      x = x.toUpperCase()
        .replace(/^(INT\.?\/EXT\.?|INT\/EXT\.?|I\/E\.?)\s*/, 'Interior, exterior. ')
        .replace(/^INT\.?\s*/, 'Interior. ').replace(/^EXT\.?\s*/, 'Exterior. ').replace(/^EST\.?\s*/, 'Establishing. ')
        .replace(/\s+-\s+/g, '. ').replace(/#.*?#/g, '');
      x = x.toLowerCase().replace(/(^|[.!?]\s+)([a-z])/g, (m, a, c) => a + c.toUpperCase());
    } else if(t === 'parenthetical') x = x.replace(/^\(|\)$/g, '');
    else if(t === 'transition') x = x.toLowerCase().replace(/:$/, '.');
    else if(t === 'shot') x = x.toLowerCase();
    // shouted all-caps words read badly as acronyms: soften long caps words
    x = x.replace(/\b([A-Z]{4,})\b/g, w => w.charAt(0) + w.slice(1).toLowerCase());
    return x;
  }
  function chunks(text){
    const parts = text.match(/[^.!?…]+[.!?…]*["”’)]?\s*/g) || [text];
    const out = []; let buf = '';
    parts.forEach(p => { if((buf + p).length > 180 && buf){ out.push(buf.trim()); buf = p; } else buf += p; });
    if(buf.trim()) out.push(buf.trim());
    return out.length ? out : [text];
  }

  /* ---------- transport UI ---------- */
  let bar = null, castPop = null;
  const ICON = {
    prev: '<svg viewBox="0 0 24 24"><path d="M7 6v12"/><path d="M18 6.5v11L9.5 12z" class="f"/></svg>',
    next: '<svg viewBox="0 0 24 24"><path d="M17 6v12"/><path d="M6 6.5v11L14.5 12z" class="f"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13L19 12z" class="f"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><rect x="7" y="5.5" width="3.4" height="13" rx="1" class="f"/><rect x="13.6" y="5.5" width="3.4" height="13" rx="1" class="f"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7 7 17"/></svg>',
    cast: '<svg viewBox="0 0 24 24"><circle cx="9" cy="9" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><path d="M15.5 6.2a3 3 0 0 1 0 5.6M17.5 14.3c1.7.6 2.7 2.2 3 4.7"/></svg>',
  };
  function buildBar(){
    if(bar) return bar;
    bar = document.createElement('div');
    bar.className = 'ins-tr glass';
    bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Table read');
    bar.innerHTML = `
      <div class="ins-tr-tag"><i></i><span>Table read</span></div>
      <div class="ins-tr-ctl">
        <button class="ins-ib" data-k="prev" title="Previous line  ⇧←">${ICON.prev}</button>
        <button class="ins-ib ins-play" data-k="play" title="Play / pause">${ICON.pause}</button>
        <button class="ins-ib" data-k="next" title="Next line  ⇧→">${ICON.next}</button>
      </div>
      <div class="ins-tr-who">
        <span class="ins-tr-av"></span>
        <div class="ins-tr-meta"><b class="ins-tr-name">—</b><em class="ins-tr-voice"></em></div>
        <div class="ins-wave" aria-hidden="true">${'<i></i>'.repeat(18)}</div>
      </div>
      <div class="ins-tr-opts">
        <label class="ins-spd" title="Speed"><span>SPD</span><select data-k="rate">
          ${[0.75, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2].map(v => `<option value="${v}">${v}×</option>`).join('')}
        </select></label>
        <button class="ins-tg" data-k="skipAction" title="Skip action, shots and transitions">Action</button>
        <button class="ins-tg" data-k="skipParen" title="Skip parentheticals">Parens</button>
        <button class="ins-ib" data-k="cast" title="Cast voices">${ICON.cast}</button>
        <button class="ins-ib" data-k="stop" title="Stop  Esc">${ICON.close}</button>
      </div>
      <div class="ins-tr-prog"><i></i></div>
      <div class="ins-tr-silent" hidden>No voice · silent read-along</div>`;
    document.body.appendChild(bar);
    bar.addEventListener('mousedown', e => { if(!e.target.closest('select')) e.preventDefault(); });
    bar.addEventListener('click', e => {
      const k = e.target.closest('[data-k]'); if(!k) return;
      const s = settings();
      switch(k.dataset.k){
        case 'prev': step(-1); break;
        case 'next': step(1); break;
        case 'play': TR.playing ? pause() : resume(); break;
        case 'stop': stop(); break;
        case 'cast': toggleCast(); break;
        case 'skipAction': case 'skipParen':
          s[k.dataset.k] = !s[k.dataset.k]; persist(); syncBar();
          if(TR.cur && !readable(TR.cur) && TR.playing){ const nb = nextReadable(TR.cur, 1); nb ? speakBlock(nb) : finish(); }
          break;
      }
    });
    bar.querySelector('select[data-k=rate]').addEventListener('change', e => {
      settings().rate = +e.target.value; persist();
      if(TR.playing && TR.cur) speakBlock(TR.cur);
    });
    return bar;
  }
  function syncBar(){
    if(!bar) return;
    const s = settings();
    bar.querySelector('select[data-k=rate]').value = String(s.rate);
    // toggles show what is *read*: lit = included
    bar.querySelector('[data-k=skipAction]').classList.toggle('on', !s.skipAction);
    bar.querySelector('[data-k=skipParen]').classList.toggle('on', !s.skipParen);
    bar.querySelector('.ins-play').innerHTML = TR.playing ? ICON.pause : ICON.play;
    bar.classList.toggle('playing', TR.playing);
    bar.querySelector('.ins-tr-silent').hidden = !TR.silent;
  }
  function setWho(name, cfg, isNarr){
    if(!bar) return;
    const av = bar.querySelector('.ins-tr-av');
    if(isNarr){ av.style.removeProperty('--h'); av.classList.add('narr'); av.textContent = 'N'; }
    else { av.classList.remove('narr'); av.style.setProperty('--h', hue(name)); av.textContent = name.charAt(0); }
    bar.style.setProperty('--h', isNarr ? '' : hue(name));
    bar.classList.toggle('narr', !!isNarr);
    bar.querySelector('.ins-tr-name').textContent = isNarr ? 'Narrator' : name;
    bar.querySelector('.ins-tr-voice').textContent = TR.silent ? 'silent' : (cfg && cfg.voice ? cfg.voice.name.replace(/\s*\(.*\)$/, '') : 'system voice');
  }
  function setProgress(b){
    if(!bar) return;
    const bl = MW.blocks(); const i = bl.indexOf(b);
    bar.querySelector('.ins-tr-prog i').style.width = (bl.length ? (i + 1) / bl.length * 100 : 0) + '%';
  }
  let liveT = null;
  function live(on){ if(bar) bar.classList.toggle('live', on); }
  function kick(){
    if(!bar) return;
    const w = bar.querySelector('.ins-wave');
    w.style.setProperty('--amp', (0.55 + Math.random() * 0.45).toFixed(2));
    w.classList.remove('kick'); void w.offsetWidth; w.classList.add('kick');
    clearTimeout(liveT);
  }

  /* ---------- highlight ---------- */
  function mark(b){
    document.querySelectorAll('#editor .b.ins-reading').forEach(x => { if(x !== b){ x.classList.remove('ins-reading'); x.style.removeProperty('--ins-h'); } });
    if(b){ b.classList.add('ins-reading'); }
  }

  /* ---------- engine ---------- */
  function clearTimers(){ clearTimeout(TR.timer); clearTimeout(TR.watch); clearTimeout(TR.endWatch); TR.timer = TR.watch = TR.endWatch = null; }
  function hush(){ TR.tok++; clearTimers(); if(hasTTS){ try { speechSynthesis.cancel(); } catch(e){} } live(false); }
  function startBlock(){
    let b = MW.curBlock && MW.curBlock();
    if(!b) b = document.querySelector('#editor .b.active');
    if(!b) b = MW.blocks()[0];
    if(b && b.dataset.t === 'character'){ const n = b.nextElementSibling; if(n) b = n; }
    if(b && !readable(b)) b = nextReadable(b, 1) || b;
    return b;
  }
  async function startRead(){
    if(TR.on){ stop(); return; }
    const b = startBlock();
    if(!b || !textOf(b).trim() && !nextReadable(b, 1)){ MW.toast('Nothing to read yet'); return; }
    buildBar();
    TR.on = true; TR.misses = 0; TR.ever = false;
    document.body.classList.add('ins-reading-on');
    requestAnimationFrame(() => bar.classList.add('open'));
    const v = await waitVoices(900);
    if(!TR.on) return;
    TR.silent = !hasTTS || !v.length;
    if(TR.silent) MW.toast('No speech voices available. Running a silent read-along', 2600);
    syncBar();
    speakBlock(readable(b) ? b : (nextReadable(b, 1) || b));
  }
  function speakBlock(b){
    hush();
    if(!TR.on) return;
    if(!b || !b.isConnected){ stop(); return; }
    const tok = TR.tok;
    TR.cur = b; TR.playing = true; syncBar();
    mark(b); scrollToBlock(b, true); setProgress(b);
    const t = b.dataset.t;
    const who = t === 'dialogue' ? speakerOf(b) : null;
    const cfg = cfgFor(who || NARR);
    b.style.setProperty('--ins-h', who ? hue(who) : '');
    b.classList.toggle('ins-narr', !who);
    setWho(who || NARR, cfg, !who);
    const text = spoken(b);
    const rate = clamp(settings().rate * (cfg.rate || 1), 0.3, 3);
    if(TR.silent || !text){ silentLine(b, text, rate, tok); return; }
    const parts = chunks(text);
    let started = false;
    const sayPart = k => {
      if(tok !== TR.tok) return;
      const u = new SpeechSynthesisUtterance(parts[k]);
      if(cfg.voice){ u.voice = cfg.voice; u.lang = cfg.voice.lang; }
      u.pitch = clamp(cfg.pitch || 1, 0, 2); u.rate = rate;
      u.volume = t === 'parenthetical' ? 0.75 : 1;
      u.onstart = () => { if(tok !== TR.tok) return; started = true; TR.misses = 0; TR.ever = true; clearTimeout(TR.watch); live(true); };
      u.onboundary = () => { if(tok === TR.tok) kick(); };
      u.onend = () => {
        if(tok !== TR.tok) return;
        clearTimeout(TR.endWatch);
        if(k + 1 < parts.length) sayPart(k + 1);
        else { live(false); advance(b, tok); }
      };
      u.onerror = e => {
        if(tok !== TR.tok) return;
        if(e && (e.error === 'interrupted' || e.error === 'canceled')) return;
        clearTimeout(TR.watch); silentLine(b, parts.slice(k).join(' '), rate, tok);
      };
      TR.utt = u;
      try { speechSynthesis.speak(u); } catch(err){ silentLine(b, text, rate, tok); return; }
      // guard against engines that drop onend: move on after ~2.5x the expected duration
      clearTimeout(TR.endWatch);
      TR.endWatch = setTimeout(() => { if(tok === TR.tok){ try { speechSynthesis.cancel(); } catch(e){} live(false); advance(b, tok); } },
        4000 + words(parts.slice(k).join(' ')) * 60000 / (165 * rate) * 2.5);
      if(!started){
        clearTimeout(TR.watch);
        TR.watch = setTimeout(() => {
          if(tok !== TR.tok || started) return;
          // engine never started: fall back to timed read-along for this line
          try { speechSynthesis.cancel(); } catch(e){}
          TR.misses++;
          if((TR.misses >= 2 || !TR.ever) && !TR.silent){ TR.silent = true; syncBar(); MW.toast('Speech engine is not responding. Switched to silent read-along', 2600); }
          silentLine(b, text, rate, tok);
        }, 2600);
      }
    };
    sayPart(0);
  }
  function silentLine(b, text, rate, tok){
    if(tok !== TR.tok) return;
    live(true);
    const w = Math.max(1, words(text));
    const ms = Math.max(850, w * 60000 / (175 * rate));
    let left = Math.ceil(ms / 240);
    const pulse = () => { if(tok !== TR.tok) return; kick(); if(--left > 0) TR.watch = setTimeout(pulse, 240); };
    pulse();
    TR.timer = setTimeout(() => { if(tok !== TR.tok) return; live(false); advance(b, tok); }, ms);
  }
  function advance(b, tok){
    if(tok !== TR.tok || !TR.on) return;
    if(!b.isConnected){ stop(true); return; }
    const nb = nextReadable(b, 1);
    if(!nb){ finish(); return; }
    const pause = nb.dataset.t === 'scene' ? 650 : (b.dataset.t === 'dialogue' && nb.dataset.t === 'dialogue' ? 140 : 260);
    TR.timer = setTimeout(() => { if(tok === TR.tok) speakBlock(nb); }, pause / Math.max(0.5, settings().rate));
  }
  function step(dir){
    if(!TR.on) return;
    const nb = nextReadable(TR.cur, dir);
    if(nb) speakBlock(nb); else if(dir > 0) finish();
  }
  function pause(){ if(!TR.on) return; hush(); TR.playing = false; syncBar(); }
  function resume(){ if(!TR.on) return; if(TR.cur && TR.cur.isConnected) speakBlock(TR.cur); else stop(); }
  function finish(){ stop(); MW.toast('Table read complete. That’s a wrap'); }
  function stop(keepCaret){
    if(!TR.on) return;
    hush();
    TR.on = false; TR.playing = false;
    mark(null);
    document.querySelectorAll('#editor .b.ins-narr').forEach(x => x.classList.remove('ins-narr'));
    document.body.classList.remove('ins-reading-on');
    if(castPop) castPop.classList.remove('open');
    if(bar){ bar.classList.remove('open', 'live', 'playing'); }
    const b = TR.cur; TR.cur = null;
    // leave the caret where the read stopped
    if(!keepCaret && b && b.isConnected){ try { MW.ed.focus({preventScroll: true}); MW.setCaret(b, 0); } catch(e){} }
  }

  /* ---------- cast voice panel ---------- */
  function toggleCast(force){
    buildCast();
    const open = force != null ? force : !castPop.classList.contains('open');
    if(open) renderCast();
    castPop.classList.toggle('open', open);
  }
  function buildCast(){
    if(castPop) return;
    castPop = document.createElement('div');
    castPop.className = 'ins-cast glass';
    document.body.appendChild(castPop);
    castPop.addEventListener('input', e => {
      const row = e.target.closest('[data-name]'); if(!row) return;
      const nm = row.dataset.name; const s = settings();
      const o = s.voices[nm] || (s.voices[nm] = {});
      if(e.target.dataset.f === 'v') o.v = e.target.value || undefined;
      if(e.target.dataset.f === 'p'){ o.p = +e.target.value; row.querySelector('[data-o=p]').textContent = o.p.toFixed(2); }
      if(e.target.dataset.f === 'r'){ o.r = +e.target.value; row.querySelector('[data-o=r]').textContent = o.r.toFixed(2); }
      Object.keys(o).forEach(k => o[k] === undefined && delete o[k]);
      if(!Object.keys(o).length) delete s.voices[nm];
      row.classList.toggle('custom', !!s.voices[nm]);
      persist();
    });
    castPop.addEventListener('click', e => {
      const a = e.target.closest('[data-a]'); if(!a) return;
      if(a.dataset.a === 'close'){ castPop.classList.remove('open'); return; }
      const row = a.closest('[data-name]'); const nm = row && row.dataset.name;
      if(a.dataset.a === 'test') audition(nm);
      if(a.dataset.a === 'reset'){ delete settings().voices[nm]; persist(); renderCast(); }
      if(a.dataset.a === 'resetall'){ settings().voices = {}; persist(); renderCast(); }
    });
  }
  function audition(nm){
    if(!hasTTS || !allVoices().length){ MW.toast('No speech voices in this browser'); return; }
    if(TR.on && TR.playing) pause();
    const cfg = cfgFor(nm);
    let line = 'Every story needs a voice.';
    if(nm === NARR) line = 'Interior. Projection booth. Night.';
    else {
      const b = MW.blocks().find(x => x.dataset.t === 'dialogue' && speakerOf(x) === nm);
      if(b) line = spoken(b).slice(0, 160);
    }
    try { speechSynthesis.cancel(); } catch(e){}
    const u = new SpeechSynthesisUtterance(line);
    if(cfg.voice){ u.voice = cfg.voice; u.lang = cfg.voice.lang; }
    u.pitch = cfg.pitch; u.rate = clamp(cfg.rate * settings().rate, 0.3, 3);
    speechSynthesis.speak(u);
  }
  function renderCast(){
    const pool = voicePool(); const all = allVoices();
    const names = [NARR].concat(MW.characters());
    const opts = (sel) => '<option value="">Auto</option>' + (pool.length ? pool : all).map(v =>
      `<option value="${escH(v.voiceURI)}"${v.voiceURI === sel ? ' selected' : ''}>${escH(v.name.replace(/\s*\(.*\)$/, ''))} · ${escH(v.lang || '')}</option>`).join('');
    const s = settings();
    castPop.innerHTML = `
      <div class="ins-cast-h"><div><label>Table read</label><h3>Cast voices</h3></div>
        <span class="spacer"></span><button class="ins-lnk" data-a="resetall">Reset all</button><button class="ins-ib" data-a="close" title="Close">${ICON.close}</button></div>
      ${!all.length ? '<div class="ins-cast-empty">This browser exposes no speech voices. Table read runs as a silent, timed read-along. Voices you pick here are remembered for browsers that have them.</div>' : ''}
      <div class="ins-cast-list">${names.map(nm => {
        const c = cfgFor(nm); const o = s.voices[nm] || {};
        const narr = nm === NARR;
        return `<div class="ins-cast-row${s.voices[nm] ? ' custom' : ''}${narr ? ' narr' : ''}" data-name="${escH(nm)}" style="--h:${narr ? 0 : hue(nm)}">
          <span class="ins-av">${narr ? 'N' : escH(nm.charAt(0))}</span>
          <div class="ins-cast-nm"><b>${narr ? 'Narrator' : escH(nm)}</b><em>${narr ? 'headings · action · parens' : (s.voices[nm] ? '' : 'auto · ') + escH(c.voice ? c.voice.name.replace(/\s*\(.*\)$/, '') : 'system')}</em></div>
          <select data-f="v" ${all.length ? '' : 'disabled'}>${opts(o.v)}</select>
          <label class="ins-rng"><span>PIT <i data-o="p">${(+c.pitch).toFixed(2)}</i></span><input type="range" data-f="p" min="0.5" max="1.8" step="0.02" value="${c.pitch}"></label>
          <label class="ins-rng"><span>RATE <i data-o="r">${(+c.rate).toFixed(2)}</i></span><input type="range" data-f="r" min="0.6" max="1.6" step="0.02" value="${c.rate}"></label>
          <button class="ins-ib sm" data-a="test" title="Audition">${ICON.play}</button>
          <button class="ins-lnk" data-a="reset" title="Back to auto">Auto</button>
        </div>`; }).join('')}</div>`;
  }

  /* ---------- table read input handling ---------- */
  MW.on('editorKeydown', e => {
    if(!TR.on) return false;
    if(e.metaKey || e.ctrlKey || e.altKey) return false;
    if(e.key.length === 1 || e.key === 'Backspace' || e.key === 'Delete' || e.key === 'Enter' || e.key === 'Tab') stop(true);
    return false;
  });
  MW.ed.addEventListener('beforeinput', () => { if(TR.on) stop(true); }, true);
  MW.on('load', () => { stop(true); if(dash && dash.classList.contains('open')) closeDash(); });

  /* =========================================================
     INSIGHTS DASHBOARD
     ========================================================= */
  let dash = null, dashData = null, dashBlocks = [], tip = null, rz = null;
  const LBL = 132; // label gutter shared by timeline charts
  function buildDash(){
    if(dash) return dash;
    dash = document.createElement('div');
    dash.className = 'ins-dash';
    dash.setAttribute('role', 'dialog'); dash.setAttribute('aria-label', 'Insights');
    dash.innerHTML = '<div class="ins-shell glass" tabindex="-1"><div class="ins-scroll"></div><div class="ins-tip"></div></div>';
    document.body.appendChild(dash);
    tip = dash.querySelector('.ins-tip');
    dash.addEventListener('mousedown', e => { if(e.target === dash) closeDash(); });
    function jumpToBlock(index){
      const block = dashBlocks[index];
      if(!block?.isConnected) return;
      closeDash();
      MW.jumpTo(block);
    }
    dash.addEventListener('change', e => {
      if(e.target.matches('.ins-jump') && e.target.value !== '') jumpToBlock(Number(e.target.value));
    });
    dash.addEventListener('click', e => {
      if(e.target.closest('[data-x=board]')){ closeDash(); MW.board.open('cards'); return; }
      if(e.target.closest('[data-x=close]')){ closeDash(); return; }
      if(e.target.closest('[data-x=read]')){ closeDash(); setTimeout(startRead, 60); return; }
      const j = e.target.closest('[data-bi]');
      if(j) jumpToBlock(Number(j.dataset.bi));
    });
    dash.addEventListener('mousemove', e => {
      const el = e.target.closest('[data-tip]');
      if(!el){ tip.classList.remove('show'); return; }
      const lines = el.getAttribute('data-tip').split('\n');
      tip.innerHTML = '<b>' + escH(lines[0]) + '</b>' + lines.slice(1).map(l => '<span>' + escH(l) + '</span>').join('');
      const sh = dash.querySelector('.ins-shell').getBoundingClientRect();
      let x = e.clientX - sh.left + 16, y = e.clientY - sh.top + 18;
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      if(x + tw > sh.width - 10) x = e.clientX - sh.left - tw - 14;
      if(y + th > sh.height - 10) y = e.clientY - sh.top - th - 12;
      tip.style.transform = `translate(${x}px,${y}px)`;
      tip.classList.add('show');
    });
    dash.addEventListener('mouseleave', () => tip.classList.remove('show'));
    window.addEventListener('resize', () => { if(dash.classList.contains('open')){ clearTimeout(rz); rz = setTimeout(renderDash, 120); } });
    return dash;
  }
  function openDash(){
    if(TR.on) pause();
    buildDash();
    try { MW.closeModals(); } catch(e){}
    try { MW.refreshNow(); } catch(e){}
    const c = collect(); dashData = c.data; dashBlocks = c.bl;
    dash.classList.add('open'); document.body.classList.add('ins-dash-on');
    document.querySelectorAll('[data-act=insights]').forEach(button=>button.setAttribute('aria-expanded','true'));
    renderDash();
    dash.querySelector('.ins-scroll').scrollTop = 0;
    try { MW.ed.blur(); dash.querySelector('.ins-shell').focus({preventScroll: true}); } catch(e){}
  }
  function closeDash(){ if(!dash) return; dash.classList.remove('open'); document.body.classList.remove('ins-dash-on'); document.querySelectorAll('[data-act=insights]').forEach(button=>button.setAttribute('aria-expanded','false')); tip && tip.classList.remove('show'); }
  function toggleDash(){ dash && dash.classList.contains('open') ? closeDash() : openDash(); }

  const fmtP = p => p < 1 ? (Math.max(1, Math.round(p * 8))) + '/8 pg' : (Math.round(p * 10) / 10) + ' pg';
  const fmtT = p => { const s = Math.round(p * 60); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const short = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;
  function niceTicks(total, w){
    const want = Math.max(2, Math.floor(w / 70));
    const steps = [0.5, 1, 2, 5, 10, 15, 20, 25, 30, 50];
    const st = steps.find(s => total / s <= want) || 50;
    const out = []; for(let p = 0; p <= total + 1e-6; p += st) out.push(+p.toFixed(2)); return out;
  }
  function smooth(pts){
    if(pts.length < 2) return '';
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for(let i = 0; i < pts.length - 1; i++){
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
      const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += `C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
    }
    return d;
  }
  const scn = s => s.opening ? 'opening' : 'sc ' + s.n;
  function todLabel(t){ return t ? t.toUpperCase() : 'UNSPECIFIED'; }

  function renderDash(){
    const D = dashData; if(!D) return;
    const root = dash.querySelector('.ins-scroll');
    const name = MW.state.name || 'Untitled';
    const pages = MW.pages || Math.max(1, Math.ceil(D.total));
    const speakRoles = D.cast.length;
    const dlgPct = D.totalDlg + D.totAct ? Math.round(D.totalDlg / (D.totalDlg + D.totAct) * 100) : 0;
    const tl = D.todLen, tt = (tl.day + tl.night + tl.dusk + tl['']) || 1;
    if(!D.scenes.length || !dashBlocks.some(b => textOf(b).trim())){
      root.innerHTML = head(name, pages) + '<div class="ins-empty"><b>No signal yet</b><span>Write a few scene headings and some dialogue, then open Insights again.</span></div>';
      return;
    }
    root.innerHTML = head(name, pages) + `
      <section class="ins-kpis">
        ${kpi('Pages', pages, '≈ ' + (pages >= 60 ? Math.floor(pages / 60) + 'h ' + (pages % 60) + 'm' : pages + ' min') + ' runtime')}
        ${kpi('Scenes', D.realScenes.length, D.longest ? 'longest ' + fmtP(D.longest.len) + ' · sc ' + D.longest.n : '')}
        ${kpi('Avg scene', fmtP(D.avg).replace(' pg', ''), 'pages · ≈ ' + fmtT(D.avg) + ' screen time', 'pg')}
        ${kpi('Speaking roles', speakRoles, D.cast[0] ? 'lead ' + D.cast[0].name + ' ' + Math.round(D.cast[0].share * 100) + '%' : '')}
        ${kpi('Dialogue', dlgPct + '%', 'of words · action ' + (100 - dlgPct) + '%')}
        <div class="ins-kpi ins-todk"><label>Day / night</label>
          <div class="ins-todbar">${['day', 'dusk', 'night', ''].map(k => tl[k] ? `<i class="ins-tod-${k || 'unk'}" style="flex:${tl[k]}" data-tip="${todLabel(k)}\n${fmtP(tl[k])} · ${Math.round(tl[k] / tt * 100)}% of scene time"></i>` : '').join('')}</div>
          <small>${['day', 'dusk', 'night'].map(k => `<span class="ins-tod-${k}-t">${k} ${Math.round(tl[k] / tt * 100)}%</span>`).join('')}</small></div>
      </section>
      <section class="ins-card ins-wide"><header><label>01</label><h3>Scene timeline</h3><span class="ins-sub">bar width = page length · height = relative length · color = time of day</span>
        <span class="spacer"></span><span class="ins-legend"><i class="ins-tod-day"></i>Day<i class="ins-tod-dusk"></i>Dusk<i class="ins-tod-night"></i>Night<i class="ins-tod-unk"></i>Unspecified</span></header>
        <div class="ins-chart" data-c="timeline"></div>
        <div class="ins-marks">${D.marks.map(m => m.scene ? `<button class="ins-mark" data-bi="${m.scene.i}" data-tip="${escH(m.label)} · ${Math.round(m.f * 100)}%\n${escH(m.scene.head)}\nScene ${m.scene.n} · p${(m.p).toFixed(1)}">
            <span class="ins-mk-f">${Math.round(m.f * 100)}%</span><span class="ins-mk-l">${m.label}</span><b>${escH(short(m.scene.head, 46))}</b><em>Scene ${m.scene.opening ? '–' : m.scene.n} · p ${m.scene.pg || Math.floor(m.p) + 1}</em></button>` : '').join('')}</div>
      </section>
      <section class="ins-card ins-wide"><header><label>02</label><h3>Presence</h3><span class="ins-sub">who is on screen, scene by scene · solid = speaks · outline = named in action</span></header>
        <div class="ins-chart" data-c="heat"></div></section>
      <section class="ins-card ins-span2"><header><label>03</label><h3>Dialogue vs action density</h3><span class="ins-sub">words per ${D.bin === 1 ? 'page' : 'half page'}</span>
        <span class="spacer"></span><span class="ins-legend"><i class="ins-k-dlg"></i>Dialogue<i class="ins-k-act"></i>Action</span></header>
        <div class="ins-chart" data-c="dens"></div></section>
      <section class="ins-card"><header><label>04</label><h3>Dialogue share</h3><span class="ins-sub">${D.totalDlg.toLocaleString()} spoken words</span></header>
        <div class="ins-share">${D.cast.slice(0, 12).map(c => `<button class="ins-sh" style="--h:${c.hue};--w:${(c.share / (D.cast[0].share || 1) * 100).toFixed(1)}%" data-bi="${c.first}" data-tip="${escH(c.name)}\n${c.words.toLocaleString()} words · ${c.cues} speeches\nin ${c.scenes.size} of ${D.realScenes.length || D.scenes.length} scenes">
            <span class="ins-sh-n">${escH(c.name)}</span><span class="ins-sh-v">${(c.share * 100).toFixed(1)}%</span><span class="ins-sh-bar"><i></i></span></button>`).join('') || '<div class="ins-none">No dialogue yet.</div>'}
          ${D.cast.length > 12 ? `<div class="ins-none">+ ${D.cast.length - 12} more speaking roles</div>` : ''}</div></section>
      <section class="ins-card ins-span2"><header><label>05</label><h3>Longest speeches</h3><span class="ins-sub">click to jump</span></header>
        <div class="ins-speech">${D.speeches.map((s, k) => `<button class="ins-sp" style="--h:${hue(s.name)}" data-bi="${s.i}" data-tip="${escH(s.name)} · ${s.scene ? 'scene ' + s.scene : 'opening'}\n${s.words} words · ≈ ${Math.round(s.words / 2.4)}s spoken">
            <span class="ins-sp-r">${String(k + 1).padStart(2, '0')}</span><span class="ins-sp-who"><i></i>${escH(s.name)}</span>
            <span class="ins-sp-x">${escH(short(s.text, 140))}</span><span class="ins-sp-w">${s.words}<small>w</small></span></button>`).join('') || '<div class="ins-none">No speeches yet.</div>'}</div></section>
      <section class="ins-card"><header><label>06</label><h3>Vanishing acts</h3><span class="ins-sub">long absences</span></header>
        <div class="ins-gaps">${D.gaps.slice(0, 8).map(g => `<button class="ins-gap" style="--h:${g.hue}" data-bi="${g.to.i}" data-tip="${escH(g.name)} returns\n${escH(g.to.head)}\nafter ${g.missed} scene${g.missed === 1 ? '' : 's'} away">
            <span class="ins-gap-n"><i></i>${escH(g.name)}</span><span class="ins-gap-v">${g.gap.toFixed(1)}<small>pp</small></span>
            <span class="ins-gap-r">gone after ${scn(g.from)} → back in ${scn(g.to)}</span>
            <span class="ins-gap-bar"><i style="left:${(g.from.p1 / D.total * 100).toFixed(2)}%;width:${(g.gap / D.total * 100).toFixed(2)}%"></i></span></button>`).join('') || '<div class="ins-none">Nobody disappears for long. Every recurring character stays in play.</div>'}</div></section>`;
    root.insertAdjacentHTML('beforeend', `<nav class="ins-navigation" aria-label="Script navigation">
      ${D.realScenes.length ? `<select class="ins-jump" aria-label="Go to scene"><option value="">Go to scene…</option>${D.realScenes.map(scene => `<option value="${scene.i}">${scene.n}. ${escH(scene.head)}</option>`).join('')}</select>` : ''}
      <button class="btn" data-x="board">Scene Board</button>
    </nav>`);
    drawTimeline(root.querySelector('[data-c=timeline]'), D);
    drawHeat(root.querySelector('[data-c=heat]'), D);
    drawDens(root.querySelector('[data-c=dens]'), D);
  }
  function head(name, pages){
    return `<header class="ins-top"><div class="ins-brand"><i></i><span>Telemetry</span><b>Insights</b></div>
      <div class="ins-title"><label>Script</label><h2>${escH(name)}</h2></div><span class="spacer"></span>
      <span class="ins-live"><i></i>Snapshot · ${new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}</span>
      <button class="btn" data-x="read" title="Table read from caret">Table read <kbd>⌘⇧R</kbd></button>
      <button class="ins-ib" data-x="close" title="Close  Esc">${ICON.close}</button></header>`;
  }
  function kpi(l, v, sub, unit){ return `<div class="ins-kpi"><label>${l}</label><b>${escH(String(v))}${unit ? `<small>${unit}</small>` : ''}</b><span>${escH(sub || '')}</span></div>`; }

  function axis(W, x, total, y, h){
    const ticks = niceTicks(total, W - LBL);
    return ticks.map(p => `<g class="ins-tick"><line x1="${x(p)}" x2="${x(p)}" y1="${y}" y2="${y + 4}"/><text x="${x(p)}" y="${y + 15}">${p === 0 ? 'P1' : Math.round(p * 10) / 10}</text></g>`).join('')
      + `<line class="ins-axis" x1="${LBL}" x2="${W - 8}" y1="${y}" y2="${y}"/>`
      + (h ? ticks.map(p => `<line class="ins-grid" x1="${x(p)}" x2="${x(p)}" y1="${y - h}" y2="${y}"/>`).join('') : '');
  }
  function markLines(D, x, y0, y1, withLabel){
    return D.marks.map(m => `<g class="ins-ml"><line x1="${x(m.p)}" x2="${x(m.p)}" y1="${y0}" y2="${y1}"/>${withLabel ? `<text x="${x(m.p) + 5}" y="${y0 + 9}">${Math.round(m.f * 100)}%</text>` : ''}</g>`).join('');
  }
  function drawTimeline(el, D){
    const W = Math.max(480, el.clientWidth), H = 150, base = 112;
    const x = p => LBL + (p / D.total) * (W - LBL - 8);
    const maxL = Math.max(...D.scenes.map(s => s.len), 0.01);
    const bars = D.scenes.map(s => {
      const x0 = x(s.p0), x1 = x(s.p1), w = Math.max(1.2, x1 - x0 - 1.2);
      const h = 14 + Math.sqrt(s.len / maxL) * 80;
      const tod = s.opening ? 'unk' : (s.tod || 'unk');
      const top3 = Object.entries(s.speak).sort((a, b) => b[1] - a[1]).slice(0, 3).map(a => a[0]).join(', ');
      return `<g class="ins-bar ins-tod-${tod}" data-bi="${s.i}" data-tip="${s.opening ? 'Before first scene' : 'Scene ' + s.n + ' · ' + todLabel(s.tod)}\n${escH(s.head)}\n${fmtP(s.len)} · ≈ ${fmtT(s.len)} · from p${Math.floor(s.p0) + 1}${top3 ? '\nSpeaking: ' + escH(top3) : ''}">
        <rect class="ins-hit" x="${x0}" y="8" width="${Math.max(2, x1 - x0)}" height="${base - 8}"/>
        <rect class="ins-b" x="${x0}" y="${base - h}" width="${w}" height="${h}" rx="${Math.min(2, w / 2)}"/>
        <rect class="ins-cap" x="${x0}" y="${base - h}" width="${w}" height="1.5"/></g>`;
    }).join('');
    const avgH = 14 + Math.sqrt(D.avg / maxL) * 80;
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" class="ins-svg">
      <defs><linearGradient id="insBarG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
      <text class="ins-rl" x="0" y="20">SCENES</text><text class="ins-rl dim" x="0" y="34">${D.realScenes.length} · avg ${fmtP(D.avg)}</text>
      ${axis(W, x, D.total, base, base - 10)}
      <line class="ins-avg" x1="${LBL}" x2="${W - 8}" y1="${base - avgH}" y2="${base - avgH}"/><text class="ins-avgt" x="${LBL - 6}" y="${base - avgH + 3}">AVG</text>
      ${bars}${markLines(D, x, 2, base, true)}</svg>`;
  }
  function drawHeat(el, D){
    const cast = D.cast.slice(0, 14);
    if(!cast.length){ el.innerHTML = '<div class="ins-none">Characters appear here once they speak.</div>'; return; }
    const W = Math.max(480, el.clientWidth), rh = 20, top = 6, H = top + cast.length * rh + 26;
    const x = p => LBL + (p / D.total) * (W - LBL - 8);
    let rows = '';
    cast.forEach((c, r) => {
      const y = top + r * rh;
      const maxW = Math.max(1, ...D.scenes.map(s => s.speak[c.name] || 0));
      rows += `<g class="ins-hrow" style="--h:${c.hue}"><rect class="ins-hbg" x="${LBL}" y="${y + 3}" width="${W - LBL - 8}" height="${rh - 6}" rx="3"/>
        <g class="ins-hname" data-bi="${c.first}" data-tip="${escH(c.name)}\n${c.cues} speeches · ${c.scenes.size} scenes\nclick to jump to first line"><circle cx="5" cy="${y + rh / 2}" r="3.2"/><text x="15" y="${y + rh / 2 + 3.5}">${escH(short(c.name, 15))}</text></g>`;
      D.scenes.forEach((s, k) => {
        const sp = s.speak[c.name], men = c.mentions.has(k);
        if(!sp && !men && !c.scenes.has(k)) return;
        const x0 = x(s.p0), w = Math.max(2, x(s.p1) - x0 - 1);
        const a = sp ? 0.35 + 0.65 * Math.sqrt(sp / maxW) : 0;
        rows += `<rect class="ins-cell${sp || c.scenes.has(k) ? '' : ' men'}" style="--a:${a.toFixed(2)}" x="${x0}" y="${y + 3}" width="${w}" height="${rh - 6}" rx="2" data-bi="${s.i}" data-tip="${escH(c.name)} · ${scn(s)}\n${escH(s.head)}\n${sp ? sp + ' words spoken' : 'present, silent'}"/>`;
      });
      const g = D.gaps.find(g => g.name === c.name);
      if(g){ rows += `<line class="ins-gapl" x1="${x(g.from.p1) + 2}" x2="${x(g.to.p0) - 2}" y1="${y + rh / 2}" y2="${y + rh / 2}" data-bi="${g.to.i}" data-tip="${escH(c.name)} vanishes\n${g.gap.toFixed(1)} pages · back in scene ${g.to.n}"/>`; }
      rows += '</g>';
    });
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" class="ins-svg">${rows}
      ${markLines(D, x, top, top + cast.length * rh, false)}${axis(W, x, D.total, top + cast.length * rh + 4, 0)}</svg>`;
  }
  function drawDens(el, D){
    const W = Math.max(380, el.clientWidth), H = 190, base = 158, top = 14;
    const x = p => LBL + (p / D.total) * (W - LBL - 8);
    const mx = Math.max(10, ...D.dens.map(d => Math.max(d.dlg, d.act)));
    const y = v => base - (v / mx) * (base - top);
    const mid = d => x((d.p0 + d.p1) / 2);
    const pts = k => [[x(0), y(D.dens[0][k])]].concat(D.dens.map(d => [mid(d), y(d[k])]), [[x(D.total), y(D.dens[D.dens.length - 1][k])]]);
    const line = k => smooth(pts(k));
    const area = k => line(k) + `L${x(D.total).toFixed(1)},${base}L${x(0).toFixed(1)},${base}Z`;
    const yt = [0, 0.5, 1].map(f => Math.round(mx * f));
    const cols = D.dens.map(d => {
      const tot = d.dlg + d.act;
      return `<g class="ins-col"${d.bi >= 0 ? ` data-bi="${d.bi}"` : ''}><rect x="${x(d.p0)}" y="${top}" width="${Math.max(1, x(d.p1) - x(d.p0))}" height="${base - top}" data-tip="p${(d.p0 + 1).toFixed(d.p0 % 1 ? 1 : 0)}–${(d.p1 + (d.p1 % 1 ? 1 : 0)).toFixed(0)}\nDialogue ${d.dlg} w · Action ${d.act} w\n${tot ? Math.round(d.dlg / tot * 100) + '% talk · click to jump' : 'empty'}"/>
        <line x1="${mid(d)}" x2="${mid(d)}" y1="${top}" y2="${base}"/><circle class="d" cx="${mid(d)}" cy="${y(d.dlg)}" r="3"/><circle class="a" cx="${mid(d)}" cy="${y(d.act)}" r="3"/></g>`;
    }).join('');
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" class="ins-svg">
      <defs>
        <linearGradient id="insDl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="ins-gs-d" stop-opacity=".42"/><stop offset="1" class="ins-gs-d" stop-opacity="0"/></linearGradient>
        <linearGradient id="insAc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="ins-gs-a" stop-opacity=".26"/><stop offset="1" class="ins-gs-a" stop-opacity="0"/></linearGradient>
        <filter id="insGlow" x="-10%" y="-50%" width="120%" height="200%"><feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <text class="ins-rl" x="0" y="20">WORDS</text><text class="ins-rl dim" x="0" y="34">peak ${mx}</text>
      ${yt.map(v => `<line class="ins-grid h" x1="${LBL}" x2="${W - 8}" y1="${y(v)}" y2="${y(v)}"/><text class="ins-yt" x="${LBL - 6}" y="${y(v) + 3}">${v}</text>`).join('')}
      ${axis(W, x, D.total, base, 0)}
      <path class="ins-area-a" d="${area('act')}" fill="url(#insAc)"/><path class="ins-line-a" d="${line('act')}"/>
      <path class="ins-area-d" d="${area('dlg')}" fill="url(#insDl)"/><path class="ins-line-d" d="${line('dlg')}" filter="url(#insGlow)"/>
      ${markLines(D, x, top - 6, base, true)}${cols}</svg>`;
  }

  /* =========================================================
     Commands + shortcuts
     ========================================================= */
  cmd('tools', 'Table read from caret', () => startRead(), '⌘⇧R');
  cmd('tools', 'Table read: cast voices', () => { toggleCast(true); });
  cmd('view', 'Insights dashboard', () => openDash(), '⌘⇧I');

  document.addEventListener('keydown', e => {
    const mod = e.metaKey || e.ctrlKey;
    if(mod && e.shiftKey && !e.altKey && (e.code === 'KeyR' || e.key.toLowerCase() === 'r')){
      e.preventDefault(); e.stopPropagation();
      if(dash && dash.classList.contains('open')) closeDash();
      TR.on ? stop() : startRead(); return;
    }
    if(mod && e.shiftKey && !e.altKey && (e.code === 'KeyI' || e.key.toLowerCase() === 'i')){
      e.preventDefault(); e.stopPropagation(); toggleDash(); return;
    }
    if(e.key === 'Escape'){
      if(dash && dash.classList.contains('open')){ e.preventDefault(); e.stopPropagation(); closeDash(); return; }
      if(castPop && castPop.classList.contains('open') && !TR.on){ castPop.classList.remove('open'); return; }
      if(TR.on){ e.preventDefault(); stop(); return; }
    }
    if(TR.on && !mod && e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.target.closest('input,select,textarea')){
      e.preventDefault(); step(e.key === 'ArrowLeft' ? -1 : 1); return;
    }
    if(TR.on && e.key === ' ' && document.activeElement !== MW.ed && !e.target.closest('input,select,textarea,button')){
      e.preventDefault(); TR.playing ? pause() : resume();
    }
  }, true);
  window.addEventListener('beforeunload', () => { if(hasTTS) try { speechSynthesis.cancel(); } catch(e){} });

  MW.insights = {analyze, collect, open: openDash, close: closeDash, toggle: toggleDash, read: startRead, stop, pause, resume, step, castVoices: () => toggleCast(true), get reading(){ return TR.on; }, get state(){ return TR; }};
})();
