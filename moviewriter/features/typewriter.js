/* Typewriter Mode: a small extra for those who look for it (Search, "typewriter"). It is Focus with a sliding page:
   the paper moves under one spot where a type bar strikes each letter, and comes back to the middle when you stop.
   Silent unless Typewriter Sound is turned on. Esc ends it, and it never comes back by itself. */
(() => {
  const mw = window.MW, body = document.body, main = document.getElementById('main'), extent = document.getElementById('deskExtent'), ed = mw.ed;
  const calm = matchMedia('(prefers-reduced-motion:reduce)'), on = () => body.classList.contains('typewriter');
  const style = document.createElement('style');
  style.textContent = `@media screen{
    body.typewriter #deskExtent{transition:transform .07s cubic-bezier(.2,.9,.3,1)}
    body.typewriter.tw-turn #deskExtent{transition:transform .32s cubic-bezier(.45,.05,.25,1)}
    body.typewriter.tw-page #deskExtent{transition:transform .75s cubic-bezier(.3,.05,.2,1)}
    body.typewriter.tw-rest #deskExtent{transition:transform .8s cubic-bezier(.3,.05,.15,1)}
    body.typewriter:not(.tw-rest) #editor{caret-color:transparent!important}
    #tw{position:fixed;z-index:19;left:0;top:0;pointer-events:none;perspective:900px}
    #tw .guide{position:absolute;left:-1.2em;top:1.72em;width:3.4em;height:.95em;background:#3a3b3e;border-radius:2px;clip-path:polygon(0 0,34% 0,34% 45%,66% 45%,66% 0,100% 0,100% 100%,0 100%);transition:opacity .4s}
    #tw .bar{position:absolute;left:.02em;top:.2em;width:.96em;height:13em;transform-origin:50% 100%;opacity:0}
    #tw .bar::before{content:"";position:absolute;inset:0 0 auto;height:1.6em;border-radius:2px;background:linear-gradient(90deg,#8d8f93,#d7d8da 45%,#83858a)}
    #tw .bar::after{content:"";position:absolute;left:34%;right:34%;top:1.5em;bottom:0;background:linear-gradient(90deg,#6d6f74,#b9bbbf 50%,#62646a);-webkit-mask:linear-gradient(#000 40%,transparent);mask:linear-gradient(#000 40%,transparent)}
    body:not(.paper) #tw .guide{background:#5a5d63}
    body.tw-rest #tw .guide{opacity:0}
    body:not(.typewriter) #tw{display:none}}
    @media print{#tw{display:none}}`;
  document.head.append(style);
  const rig = document.createElement('div'); rig.id = 'tw'; rig.setAttribute('aria-hidden', 'true'); rig.innerHTML = '<div class="guide"></div><div class="bar"></div>'; body.append(rig);
  const bar = rig.lastChild;

  let slid = 0, rest, late, due = null, top = 0, line = 0, rung = '', page = 0, typed = 0;
  // where the caret is on the page, whatever the page is doing on screen
  function spot(){
    const s = getSelection(); if (!s.rangeCount || !ed.contains(s.anchorNode)) return null;
    const b = mw.curBlock(); if (!b) return null;
    const x = extent.getBoundingClientRect(), r = s.getRangeAt(0).getBoundingClientRect(), k = extent.offsetWidth / 816, cell = 9.6 * k;
    const box = b.getBoundingClientRect(), pad = parseFloat(getComputedStyle(b).paddingLeft) * k, seen = r.height > 0;
    return {b, cell, x: (seen ? r.left : box.left + pad) - x.left, y: (seen ? r.top : box.top) - x.top, h: seen ? r.height : 16 * k, end: box.right - x.left};
  }
  const strikeAt = () => Math.round(innerWidth * .635);
  const move = (x, y = 0) => { extent.style.transform = x || y ? `translate(${x}px,${y}px)` : ''; };
  const pace = c => { body.classList.remove('tw-turn', 'tw-page', 'tw-rest'); if (c) body.classList.add(c); };
  function settle(){ clearTimeout(rest); clearTimeout(late); due = null; slid = 0; pace('tw-rest'); move(0); }
  /* one thing was typed. The browser has already put it on the page and scrolled to the line. */
  function step(struck){
    const p = spot(); if (!p) return settle();
    const left = main.getBoundingClientRect().left + extent.offsetLeft, up = main.scrollTop - top, turned = Math.abs(p.y - line) > p.h * .5, x = strikeAt() - left - p.x;
    top = main.scrollTop; line = p.y; clearTimeout(late); due?.(); // a fast typist never leaves the page behind
    const fresh = turned && typed && +document.getElementById('ftPage').textContent > page; page = +document.getElementById('ftPage').textContent; typed = 1;
    rig.style.transform = `translate(${strikeAt()}px,${main.getBoundingClientRect().top + extent.offsetTop - main.scrollTop + p.y}px)`; rig.style.fontSize = p.cell + 'px';
    if (calm.matches){ sound(struck, turned); return; }
    if (turned && up && Math.abs(up) < innerHeight){ // the page rolls up to the new line; a new page comes up from below
      pace(''); extent.style.transition = 'none'; move(slid, fresh ? innerHeight * .5 : up); extent.offsetWidth; extent.style.transition = '';
    }
    pace(fresh ? 'tw-page' : turned || Math.abs(x - slid) > p.cell * 1.5 ? 'tw-turn' : '');
    const go = () => { due = null; slid = x; move(x); const s = document.getElementById('sugg'); if (mw.suggesting?.()) s.style.left = strikeAt() + 'px'; };
    if (struck){ bar.animate([{opacity: 0, transform: 'rotateX(78deg) scaleY(.5)'}, {opacity: 1, transform: 'rotateX(30deg)', offset: .2}, {opacity: 1, transform: 'none', offset: .36}, {opacity: 1, transform: 'rotateX(4deg)', offset: .46}, {opacity: 0, transform: 'rotateX(78deg) scaleY(.5)'}], {duration: 125}); }
    if (struck && !turned && slid){ due = go; late = setTimeout(go, 45); } else go();
    clearTimeout(rest); rest = setTimeout(settle, 1500);
    sound(struck, turned, fresh);
    const id = Math.round(p.y), margin = p.end - p.x < p.cell * 7 && !['character', 'transition'].includes(p.b.dataset.t);
    if (struck && margin && rung !== id){ rung = id; snd.bell(); }
  }
  ed.addEventListener('beforeinput', () => { if (on()) top = main.scrollTop; });
  ed.addEventListener('keydown', e => { if (!on() || e.metaKey || e.ctrlKey) return;
    if (e.defaultPrevented && ['Enter', 'Tab', 'Backspace', 'Delete'].includes(e.key)) step(false); // the editor did these itself
    else if (/^(Arrow|Home|End|Page)/.test(e.key)){ typed = 0; settle(); } });
  ed.addEventListener('input', e => { if (on()) step(e.inputType === 'insertText' && !!e.data?.trim()); });
  addEventListener('mouseup', () => { if (on()){ typed = 0; settle(); } });
  addEventListener('resize', () => { if (on()) settle(); });
  mw.on('load', () => { if (on()){ typed = 0; settle(); } });

  function start(){
    if (body.classList.contains('phone')) return mw.toast('Typewriter Mode needs a computer');
    if (body.classList.contains('maker')) mw.maker.leave(); if (body.classList.contains('actor')) mw.actor.leave();
    if (!body.classList.contains('seamless-focus')) mw.workspace.set({seamlessFocus: true});
    body.classList.add('typewriter', 'tw-rest'); typed = 0; mw.setOpt('focus', true); mw.fitDesk();
    if (document.activeElement !== ed){ const b = mw.curBlock() || mw.blocks().at(-1); if (b && !ed.contains(getSelection().anchorNode)) mw.setCaret(b, b.textContent.length); ed.focus({preventScroll: true}); }
    setTimeout(() => { if (on() && mw.curBlock()) mw.keepInView(mw.curBlock()); top = main.scrollTop; }, 600);
    mw.toast('Typewriter Mode · Esc to leave');
  }
  function stop(){ settle(); body.classList.remove('typewriter', 'tw-rest', 'tw-turn', 'tw-page'); extent.style.transform = ''; mw.fitDesk(); }
  mw.on('opts', o => { if (on() && !o.focus) stop(); });
  mw.addCommand('Typewriter Mode', () => on() ? mw.setOpt('focus', false) : start(), '', 'View');
  mw.addCommand('Typewriter Sound', () => { loud = !loud; try { localStorage.setItem('moviewriter.typewriterSound', loud ? '1' : ''); } catch {} mw.toast('Typewriter sound ' + (loud ? 'on' : 'off')); if (loud) snd.key(); }, '', 'View');

  // sound, made here: no recordings
  let loud = false; try { loud = !!localStorage.getItem('moviewriter.typewriterSound'); } catch {}
  function sound(struck, turned, fresh){ if (fresh) snd.page(); else if (turned) snd.back(); else snd.key(!struck); }
  const snd = (() => {
    let C, out, noise; const r = (a, b) => a + Math.random() * (b - a);
    const now = () => { if (!loud) return 0;
      if (!C){ C = new (window.AudioContext || window.webkitAudioContext)(); const k = C.createDynamicsCompressor(); out = C.createGain(); out.gain.value = .5; out.connect(k).connect(C.destination);
        noise = C.createBuffer(1, C.sampleRate, C.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      if (C.state !== 'running') C.resume(); return C.currentTime + .002; };
    const fade = (t, g, len) => { const v = C.createGain(); v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.0004, t + len); v.connect(out); return v; };
    const burst = (t, f, q, g, len, type = 'bandpass', to) => { const s = C.createBufferSource(), b = C.createBiquadFilter(); s.buffer = noise; b.type = type; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + len); b.Q.value = q; s.connect(b).connect(fade(t, g, len)); s.start(t, Math.random() * .5, len + .02); };
    const tone = (t, f, g, len, to) => { const o = C.createOscillator(); o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len); o.connect(fade(t, g, len)); o.start(t); o.stop(t + len + .02); };
    const tick = (t, g) => { burst(t, r(3200, 3900), 3, g, .018); tone(t, r(850, 950), g * .25, .02); };
    return {
      key(soft){ const t = now(); if (!t) return; if (soft){ burst(t, 900, 1, .4, .05); tone(t, 120, .45, .07, 65); return; } const g = r(.8, 1.1); burst(t, r(1700, 2300), 1.1, .75 * g, .035); burst(t + .004, r(4200, 5600), 2, .32 * g, .02); tone(t, r(165, 205), .5 * g, .06, 80); },
      back(){ const t = now(); if (!t) return; for (let i = 0; i < 2; i++) tick(t + .03 + i * .045, .3); burst(t + .08, 700, .7, .16, .26, 'bandpass', 1700); for (let i = 0; i < 9; i++) tick(t + .1 + i * .024, .07); tone(t + .34, 95, .6, .09, 50); burst(t + .34, 1100, 1, .5, .05); },
      bell(){ const t = now(); if (!t) return; for (const [m, g, l] of [[1, .16, 1.5], [2.01, .07, .9], [2.76, .05, .6], [5.4, .025, .25]]) tone(t + .05, 2280 * m, g, l); },
      page(){ const t = now(); if (!t) return; for (let i = 0; i < 10; i++) tick(t + i * .032, .16); burst(t, 1500, .6, .22, .38, 'highpass', 5200); for (let i = 0; i < 12; i++) tick(t + .42 + i * .03, .12); tone(t + .8, 95, .5, .09, 50); }
    };
  })();
})();
