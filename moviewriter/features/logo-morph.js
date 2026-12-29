/* The logo's change of side, soft and quick: the word gives a little when clicked, its letters go soft and run
   together, turn into the next word and settle: Writer, Maker, Actor, or 2 Writers while someone is writing with
   you. For every point of the drawings we know how far it is from the edge of the letters; blending those
   distances gives a clean outline all the way. MOVIE is the same in all, so it stays still. At rest the logo is
   the plain drawing in app-icons. */
(() => {
  const MW = window.MW;
  if (!MW) return;
  let drawn = null; // measured once, for the logo in the bar and the one on the welcome card
  MW.logoMorph = (logo, word, load, card) => {
    const W = 496, H = 176, OX = 123, OY = 8, SIDE = 27.75, TIME = 600, SETTLE = 320, ROUND = [0, 2.5, 6, 11]; // four units to a pixel; the 2 stands left of Writer
    const calm = matchMedia('(prefers-reduced-motion:reduce)'), soft = u => { u = u < 0 ? 0 : u > 1 ? 1 : u; return u * u * (3 - 2 * u); };
    const art = document.createElement('canvas'), ink = art.getContext('2d', {willReadFrequently:true}), seen = new Float32Array(W * H);
    art.width = W; art.height = H; art.setAttribute('aria-hidden', 'true'); logo.append(art);
    let shapes = null, movie = null, at = 'writer', run = null, raf = 0, end = 0, x = 0;

    function distances(paths, lined){
      const w = W * 2, h = H * 2, c = document.createElement('canvas'), p = c.getContext('2d', {willReadFrequently:true}); c.width = w; c.height = h;
      p.setTransform(2, 0, 0, 2, OX * 2, OY * 2); p.lineWidth = 2.2; p.lineJoin = 'round'; paths.forEach((d, i) => { const q = new Path2D(d); p.fill(q); if (i >= lined) p.stroke(q); });
      const a = p.getImageData(0, 0, w, h).data;
      const line = (f, n) => { const d = new Float32Array(n), v = new Int32Array(n + 1), z = new Float64Array(n + 2); let k = 0; z[0] = -1e12; z[1] = 1e12; // squared distance along one line
        for (let q = 1; q < n; q++){ let s; while ((s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k])) <= z[k]) k--; v[++k] = q; z[k] = s; z[k + 1] = 1e12; }
        for (let q = 0, i = 0; q < n; q++){ while (z[i + 1] < q) i++; d[q] = (q - v[i]) ** 2 + f[v[i]]; } return d; };
      const far = inside => { const g = new Float32Array(w * h), col = new Float32Array(h); for (let i = 0; i < g.length; i++) g[i] = (a[i * 4 + 3] > 127) === inside ? 0 : 1e7;
        for (let i = 0; i < w; i++){ for (let y = 0; y < h; y++) col[y] = g[y * w + i]; const r = line(col, h); for (let y = 0; y < h; y++) g[y * w + i] = r[y]; }
        for (let y = 0; y < h; y++) g.set(line(g.subarray(y * w, y * w + w), w), y * w); return g; };
      const o = far(true), n = far(false), d = new Float32Array(W * H), edge = i => Math.sqrt(n[i]) - Math.sqrt(o[i]) + (o[i] ? .5 : -.5);
      for (let y = 0; y < H; y++) for (let i = 0; i < W; i++){ const j = y * 2 * w + i * 2; d[y * W + i] = (edge(j) + edge(j + 1) + edge(j + w) + edge(j + w + 1)) / 8; }
      return d; // above 0 is ink
    }
    function rounder(src, r){ // the same outline with its corners melted: two passes of a sliding average each way
      r = Math.round(r); let a = src; if (r) for (let pass = 0; pass < 2; pass++) for (const [n, step, lines, next] of [[W, 1, H, W], [H, W, W, 1]]){
        const o = new Float32Array(a.length); for (let l = 0; l < lines; l++){ const b = l * next, v = i => a[b + (i < 0 ? 0 : i >= n ? n - 1 : i) * step]; let sum = 0;
          for (let i = -r; i <= r; i++) sum += v(i); for (let i = 0; i < n; i++){ o[b + i * step] = sum / (2 * r + 1); sum += v(i + r + 1) - v(i - r); } } a = o; }
      return a;
    }
    async function draw(){
      const files = {writer:'movie-writer', maker:'movie-maker', actor:'movie-actor', two:'two-writers'}, made = {}, pause = () => new Promise(r => setTimeout(r, 30)); // a piece at a time, so typing never waits
      for (const k in files){ const text = new TextDecoder().decode(await load('app-icons/' + files[k] + '.svg')), paths = [...text.matchAll(/<path[^>]* d="([^"]+)"/g)].map(m => m[1]); await pause();
        if (!movie){ movie = distances(paths.slice(0, 1), 1); await pause(); }
        const plain = distances(paths.slice(1), 1), ink = [...plain.keys()].filter(i => plain[i] > 0), across = ink.map(i => i % W), end = f => across.reduce((a, b) => f(a, b)); await pause();
        made[k] = {melt:ROUND.map(r => rounder(plain, r)), left:end(Math.min), right:end(Math.max), foot:Math.floor(ink[ink.length - 1] / W)}; }
      return {made, movie};
    }
    const ready = () => (drawn ||= draw()).then(d => { shapes = d.made; movie = d.movie; }).catch(() => {}); // without the drawings the logo simply changes
    setTimeout(ready, card ? 400 : 1500);

    function moment(){
      const {from:A, to:B, ms, x0, x1, rgb:[r, g, b]} = run, s = ms / 1000, p = ms / TIME, t = soft((p - .2) / .6), goo = soft(p / .45) * (1 - soft((p - .5) / .5)), free = s - TIME * .00074;
      const press = soft(s / .08) * (1 - soft((s - .08) / .12)), give = free > 0 ? Math.exp(-7.5 * free) * Math.sin(21 * free) : 0, wave = .5 * (goo + (free > 0 ? 1.1 * Math.min(1, free * 9) * Math.exp(-6 * free) : 0));
      const sx = 1 + .0225 * press + .022 * give, sy = 1 - .045 * press - .04 * give, cx = (A.left + A.right) / 2 * (1 - t) + (B.left + B.right) / 2 * t, foot = Math.max(A.foot, B.foot), fat = 3.2 * goo + 1.2 * t * (1 - t);
      const m = goo * .45 * 3, k = Math.min(2, Math.floor(m)), f = m - k, a0 = A.melt[k], a1 = A.melt[k + 1], b0 = B.melt[k], b1 = B.melt[k + 1], wa0 = (1 - t) * (1 - f), wa1 = (1 - t) * f, wb0 = t * (1 - f), wb1 = t * f;
      const im = ink.createImageData(W, H), px = im.data, lift = new Float64Array(W), at = h => a0[h] * wa0 + a1[h] * wa1 + b0[h] * wb0 + b1[h] * wb1; for (let i = 0; i < W; i++) lift[i] = wave * Math.sin(i * .035 - s * 24);
      for (let y = 0; y < H; y++){ const yy = foot + (y - foot) / sy, slide = cx + wave * .5 * Math.sin(y * .05 + s * 20);
        for (let i = 0; i < W; i++){ // where this point sits in the resting drawings
          const u = Math.max(0, Math.min(W - 1.01, slide + (i - cx) / sx)), v = Math.max(0, Math.min(H - 1.01, yy + lift[i])), c = Math.floor(u), d = Math.floor(v), fu = u - c, fv = v - d, h = d * W + c, n = y * W + i;
          const word = seen[n] = fat + (at(h) * (1 - fu) + at(h + 1) * fu) * (1 - fv) + (at(h + W) * (1 - fu) + at(h + W + 1) * fu) * fv, e = word > movie[n] ? word : movie[n]; if (e <= -1.3) continue;
          const q = n * 4; px[q] = r; px[q + 1] = g; px[q + 2] = b; px[q + 3] = e > 1.3 ? 255 : (e / 2.6 + .5) * 255; } }
      ink.putImageData(im, 0, 0); x = x0 + (x1 - x0) * soft(p); art.style.transform = 'translateX(' + x.toFixed(2) + 'px)';
    }
    function rest(){ cancelAnimationFrame(raf); clearTimeout(end); run = null; x = at === 'two' ? SIDE : 0; logo.classList.remove('morph'); word.style.removeProperty('background'); }

    // while the logo says 2 Movie Writers, the Write Together heads stand beside it; otherwise they are in the bar, before the title
    function place(){
      const two = at === 'two', b = document.getElementById('tw-button'), brand = logo.parentNode, title = document.getElementById('film-name'), still = calm.matches || document.hidden; document.body.classList.toggle('logo-two', two);
      if (!b || (b.parentNode === brand) === two) return; b.getAnimations().forEach(a => a.cancel()); const x0 = title?.getBoundingClientRect().left, held = document.activeElement === b, heads = b.querySelector('canvas');
      if (!two && heads && !still){ const ghost = document.createElement('canvas'); ghost.className = 'logo-heads'; ghost.width = heads.width; ghost.height = heads.height; ghost.getContext('2d').drawImage(heads, 0, 0); brand.append(ghost); ghost.animate([{opacity:1}, {opacity:0}], {duration:350}).onfinish = () => ghost.remove(); }
      if (two) brand.append(b); else document.getElementById('tw-line').before(b);
      if (held) b.focus({preventScroll:true}); if (still) return;
      b.querySelector('svg')?.setCurrentTime?.(0); b.animate([{opacity:0}, {opacity:1}], {duration:700, delay:350, fill:'backwards'});
      requestAnimationFrame(() => { dispatchEvent(new Event('resize')); const dx = title && x0 - title.getBoundingClientRect().left; if (dx) title.animate([{transform:`translateX(${dx}px)`}, {transform:'none'}], {duration:700, easing:'cubic-bezier(.45,0,.2,1)'}); });
    }
    return {
      ready, rest,
      go(next){
        if (next === at) return; const was = at, wide = was === 'two' || next === 'two'; at = next; if (!card) place();
        if (!shapes || calm.matches || document.hidden) return rest();
        let from = shapes[was]; if (run){ const now = seen.slice(); from = {...from, melt:[now, now, now, now]}; } cancelAnimationFrame(raf); clearTimeout(end); word.style.removeProperty('background'); // clicked again: carry on from what is on screen
        ink.fillStyle = getComputedStyle(word).backgroundColor; ink.fillRect(0, 0, 1, 1); const rgb = [...ink.getImageData(0, 0, 1, 1).data].slice(0, 3);
        run = {from, to:shapes[next], ms:12, x0:x, x1:next === 'two' ? SIDE : 0, rgb}; logo.classList.add('morph'); word.style.setProperty('background', 'transparent', 'important'); moment();
        let last = 0; const step = now => { if (last) run.ms += Math.min(50, now - last) / (wide ? 1.25 : 1); last = now; if (run.ms >= TIME + SETTLE) return rest(); moment(); raf = requestAnimationFrame(step); };
        raf = requestAnimationFrame(step); end = setTimeout(rest, 4000);
      },
      snap(next){ if (next === at) return; at = next; place(); rest(); }
    };
  };
})();
