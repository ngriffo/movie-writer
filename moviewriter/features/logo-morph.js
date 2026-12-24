/* The logo's change of side, kept quiet: the ink of one word flows into the next: Writer, Maker, Actor, or
   2 Writers while someone is writing with you. For every point of the drawings we know how far it is from the
   edge of the letters; blending those distances gives a clean outline all the way. MOVIE is the same in all, so
   it stays still. At rest the logo is the plain drawing in app-icons. */
(() => {
  const MW = window.MW;
  if (!MW) return;
  MW.logoMorph = (logo, word, load) => {
    const W = 472, H = 160, OX = 111, SIDE = 27.75, TIME = 650; // four units to a pixel; the 2 stands left of Writer
    const calm = matchMedia('(prefers-reduced-motion:reduce)'), soft = u => u * u * (3 - 2 * u), near = v => v < -14 ? -14 : v > 14 ? 14 : v;
    const art = document.createElement('canvas'), ink = art.getContext('2d', {willReadFrequently:true}), seen = new Float32Array(W * H);
    art.width = W; art.height = H; art.setAttribute('aria-hidden', 'true'); logo.append(art);
    let shapes = null, at = 'writer', run = null, raf = 0, end = 0, x = 0;

    function distances(paths, lined){
      const w = W * 2, h = H * 2, c = document.createElement('canvas'), p = c.getContext('2d', {willReadFrequently:true}); c.width = w; c.height = h;
      p.setTransform(2, 0, 0, 2, OX * 2, 0); p.lineWidth = 2.2; p.lineJoin = 'round'; paths.forEach((d, i) => { const q = new Path2D(d); p.fill(q); if (i >= lined) p.stroke(q); });
      const a = p.getImageData(0, 0, w, h).data;
      const line = (f, n) => { const d = new Float32Array(n), v = new Int32Array(n + 1), z = new Float64Array(n + 2); let k = 0; z[0] = -1e12; z[1] = 1e12; // squared distance along one line
        for (let q = 1; q < n; q++){ let s; while ((s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k])) <= z[k]) k--; v[++k] = q; z[k] = s; z[k + 1] = 1e12; }
        for (let q = 0, i = 0; q < n; q++){ while (z[i + 1] < q) i++; d[q] = (q - v[i]) ** 2 + f[v[i]]; } return d; };
      const far = inside => { const g = new Float32Array(w * h), col = new Float32Array(h); for (let i = 0; i < g.length; i++) g[i] = (a[i * 4 + 3] > 127) === inside ? 0 : 1e7;
        for (let i = 0; i < w; i++){ for (let y = 0; y < h; y++) col[y] = g[y * w + i]; const r = line(col, h); for (let y = 0; y < h; y++) g[y * w + i] = r[y]; }
        for (let y = 0; y < h; y++) g.set(line(g.subarray(y * w, y * w + w), w), y * w); return g; };
      const o = far(true), n = far(false), d = new Float32Array(W * H), edge = i => Math.sqrt(n[i]) - Math.sqrt(o[i]) + (o[i] ? .5 : -.5);
      for (let y = 0; y < H; y++) for (let i = 0; i < W; i++){ const j = y * 2 * w + i * 2; d[y * W + i] = near((edge(j) + edge(j + 1) + edge(j + w) + edge(j + w + 1)) / 8); }
      return d; // above 0 is ink
    }
    async function draw(){
      const files = {writer:'movie-writer', maker:'movie-maker', actor:'movie-actor', two:'two-writers'}, made = {};
      for (const k in files){ const text = new TextDecoder().decode(await load('app-icons/' + files[k] + '.svg')); await new Promise(r => setTimeout(r, 30)); // one at a time, so typing never waits
        made[k] = distances([...text.matchAll(/<path[^>]* d="([^"]+)"/g)].map(m => m[1]), 2); }
      shapes = made;
    }
    setTimeout(() => draw().catch(() => {}), 1500); // without the drawings the logo simply changes

    function moment(){
      const {from, to, p, x0, x1, rgb:[r, g, b]} = run, t = soft(p), swell = 1.2 * t * (1 - t), im = ink.createImageData(W, H), px = im.data;
      for (let i = 0; i < seen.length; i++){ const a = from[i], q = to[i], v = seen[i] = a === q ? a : a + (q - a) * t + swell; if (v <= -1.3) continue;
        const k = i * 4; px[k] = r; px[k + 1] = g; px[k + 2] = b; px[k + 3] = v > 1.3 ? 255 : (v / 2.6 + .5) * 255; }
      ink.putImageData(im, 0, 0); x = x0 + (x1 - x0) * t; art.style.transform = 'translateX(' + x.toFixed(2) + 'px)';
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
      go(next){
        if (next === at) return; const was = at, wide = was === 'two' || next === 'two'; at = next; place();
        if (!shapes || calm.matches || document.hidden) return rest();
        const from = run ? seen.slice() : shapes[was]; cancelAnimationFrame(raf); clearTimeout(end); word.style.removeProperty('background'); // clicked again: carry on from what is on screen
        ink.fillStyle = getComputedStyle(word).backgroundColor; ink.fillRect(0, 0, 1, 1); const rgb = [...ink.getImageData(0, 0, 1, 1).data].slice(0, 3);
        run = {from, to:shapes[next], p:.02, x0:x, x1:next === 'two' ? SIDE : 0, rgb}; logo.classList.add('morph'); word.style.setProperty('background', 'transparent', 'important'); moment();
        let last = 0; const step = now => { if (last) run.p += Math.min(50, now - last) / (wide ? TIME * 1.3 : TIME); last = now; if (run.p >= 1) return rest(); moment(); raf = requestAnimationFrame(step); };
        raf = requestAnimationFrame(step); end = setTimeout(rest, TIME * 4);
      },
      snap(next){ if (next === at) return; at = next; place(); rest(); }
    };
  };
})();
