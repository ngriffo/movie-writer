/* The logo's change of side. The word sinks into one thin line and the next word rises out of it;
   while someone writes with you the line stretches, and the 2, the s and the two heads grow from it too.
   For every point of the drawings we know how far it is from the edge of the ink, so shapes and line join
   with a clean outline. MOVIE never changes. At rest the logo is the plain drawing in app-icons. */
(() => {
  const MW = window.MW;
  if (!MW) return;
  MW.logoLine = (logo, word, load) => {
    const W = 712, H = 142, OX = 130, OY = 6, LINE = 92 + OY, SIDE = 27.75, SPEED = 1.7; // four units to a pixel; the 2 stands left of Writer
    const HEAD = {size:.937, top:32.3, left:379}; // the heads' own drawing, set beside the s
    const NAME = {writer:'writer', maker:'maker', actor:'actor', two:'writers'}, LONG = {writer:1.28, maker:1.28, actor:1.28, two:2.35};
    const calm = matchMedia('(prefers-reduced-motion:reduce)');
    const c01 = u => u < 0 ? 0 : u > 1 ? 1 : u, soft = u => { u = c01(u); return u * u * (3 - 2 * u); }, mix = (a, b, u) => a + (b - a) * u;
    const glide = u => { u = c01(u); return u < .5 ? 4 * u * u * u : 1 - (2 - 2 * u) ** 3 / 2; }, lift = u => 1 - (1 - soft(u)) ** 1.9;
    const late = x => .5 + .3 * Math.sin(x * .041 + 1.3) + .2 * Math.sin(x * .097 + 4); // no two parts of a word move at quite the same moment
    const art = document.createElement('canvas'), ink = art.getContext('2d', {willReadFrequently:true});
    art.width = W; art.height = H; art.setAttribute('aria-hidden', 'true'); logo.append(art);

    /* ---------- the drawings, as distances from the edge ---------- */
    const shapes = {}, field = new Float32Array(W * H), up = new Float32Array(W);
    function distances(paint){
      const w = W * 2, h = H * 2, c = document.createElement('canvas'), x = c.getContext('2d', {willReadFrequently:true}); c.width = w; c.height = h;
      x.setTransform(2, 0, 0, 2, OX * 2, OY * 2); x.lineWidth = 2.2; x.lineJoin = 'round'; paint(x); const a = x.getImageData(0, 0, w, h).data;
      const line = (f, n) => { const d = new Float32Array(n), v = new Int32Array(n + 1), z = new Float64Array(n + 2); let k = 0; z[0] = -1e12; z[1] = 1e12; // squared distance along one line
        for (let q = 1; q < n; q++){ let s; while ((s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k])) <= z[k]) k--; v[++k] = q; z[k] = s; z[k + 1] = 1e12; }
        for (let q = 0, i = 0; q < n; q++){ while (z[i + 1] < q) i++; d[q] = (q - v[i]) ** 2 + f[v[i]]; } return d; };
      const far = inside => { const g = new Float32Array(w * h), col = new Float32Array(h); for (let i = 0; i < g.length; i++) g[i] = (a[i * 4 + 3] > 127) === inside ? 0 : 1e7;
        for (let i = 0; i < w; i++){ for (let y = 0; y < h; y++) col[y] = g[y * w + i]; const r = line(col, h); for (let y = 0; y < h; y++) g[y * w + i] = r[y]; }
        for (let y = 0; y < h; y++) g.set(line(g.subarray(y * w, y * w + w), w), y * w); return g; };
      const o = far(true), n = far(false), d = new Float32Array(W * H), at = i => Math.sqrt(n[i]) - Math.sqrt(o[i]) + (o[i] ? .5 : -.5);
      let l = W, r = 0, t = H, b = 0;
      for (let y = 0; y < H; y++) for (let i = 0; i < W; i++){ const j = y * 2 * w + i * 2, v = d[y * W + i] = (at(j) + at(j + 1) + at(j + w) + at(j + w + 1)) / 8; if (v > 0){ if (i < l) l = i; if (i > r) r = i; if (y < t) t = y; if (y > b) b = y; } }
      return {d, l, r, t, b, mid:(t + b) / 2}; // above 0 is ink
    }
    async function draw(){
      const paths = async f => [...new TextDecoder().decode(await load('app-icons/' + f + '.svg')).matchAll(/<path[^>]* d="([^"]+)"/g)].map(m => new Path2D(m[1]));
      const [writer, maker, actor, two, heads] = await Promise.all(['movie-writer', 'movie-maker', 'movie-actor', 'two-writers', 'two-heads'].map(paths));
      const face = (p, x0) => x => { x.translate(x0, HEAD.top); x.scale(HEAD.size, HEAD.size); x.fill(p); };
      const jobs = {movie:x => x.fill(writer[0]), writer:x => x.fill(writer[1]), maker:x => x.fill(maker[1]), actor:x => x.fill(actor[1]),
        writers:x => { x.fill(two[1]); x.fill(two[3]); x.stroke(two[3]); }, 2:x => { x.fill(two[2]); x.stroke(two[2]); }, left:face(heads[0], HEAD.left), right:face(heads[1], HEAD.left)};
      for (const k in jobs){ await new Promise(r => setTimeout(r, 30)); shapes[k] = distances(jobs[k]); } // one at a time, so typing never waits
      shapes.ready = true;
    }
    setTimeout(() => draw().catch(() => {}), 1500); // without the drawings the logo simply changes

    /* ---------- one moment of the change ---------- */
    const join = (i, v, k) => { const a = field[i]; if (k < .05){ if (v > a) field[i] = v; return; } const h = Math.max(k - Math.abs(a - v), 0) / k; field[i] = Math.max(a, v) + h * h * k / 4; };
    const down = (s, t0, d, w) => x => 1 - glide((s - t0 - w * late(x)) / d), rise = (s, t0, d, w) => x => lift((s - t0 - w * late(x)) / d);
    function moment({from, to, s, rgb, dim}){
      const two = to === 'two', out = from === 'two', parts = [], A = shapes[NAME[from]], B = shapes[NAME[to]], t = two ? .92 : out ? 1 : .56;
      if (s < t){ parts.push([A, down(s, .1, .4, .05)]); if (out) for (const k of ['2', 'left', 'right']) parts.push([shapes[k], down(s, .12, .46, .03)]); }
      else parts.push([B, rise(s, t, .62, .07)]);
      if (two) parts.push([shapes[2], rise(s, 1.02, .8, .035)], [shapes.left, rise(s, 1.18, .82, .035)], [shapes.right, rise(s, 1.44, .84, .035)]);
      // how far up each column stands; the line gives way there, and between two shapes once both have risen
      up.fill(0); const seen = new Uint8Array(W);
      for (const p of parts){ const S = p[0], h = p[2] = new Float32Array(W); p[3] = 0; for (let x = Math.max(0, S.l - 14); x < Math.min(W, S.r + 14); x++){ h[x] = p[1](x); if (h[x] > p[3]) p[3] = h[x]; if (h[x] > up[x]) up[x] = h[x]; if (h[x] > 0) seen[x] = 1; } }
      for (let x = 0; x < W; x++){ if (seen[x]) continue; let e = x; while (e < W && !seen[e]) e++; up.fill(Math.min(x ? up[x - 1] : 0, e < W ? up[e] : 0), x, e); x = e; }
      const raw = up.slice(), at = x => raw[x < 0 ? 0 : x >= W ? W - 1 : x]; let sum = 0; for (let x = -7; x <= 7; x++) sum += at(x);
      for (let x = 0; x < W; x++){ up[x] = sum / 15; sum += at(x + 8) - at(x - 7); }
      // the line: there once the word has gone down, stretched, then used up by what grows from it
      const l2 = shapes[2].l + 4, r2 = shapes.right.r - 6, u = two ? glide((s - .46) / .62) : out ? glide((s - .5) / .58) : glide((s - .4) / .3);
      const l = mix(out ? l2 : A.l + 3, two ? l2 : B.l + 3, u), r = mix(out ? r2 : A.r - 3, two ? r2 : B.r - 3, u);
      const there = soft((s - .2) / .22) * (1 - (two ? soft((s - 1.5) / .62) : soft((s - t - .16) / .4))), thick = 3.3 * there * (two || out ? 1 - .28 * Math.sin(Math.PI * c01(u)) : 1), k = 9 * there;
      field.fill(-99);
      for (const [S, , h, most] of parts){ if (most <= .004) continue;
        const x0 = Math.max(0, S.l - 14), x1 = Math.min(W, S.r + 14), y0 = Math.max(0, Math.min(S.t, LINE) - 7), y1 = Math.min(H, Math.max(S.b, LINE) + 7);
        for (let x = x0; x < x1; x++){ const q = h[x], tall = .07 + .93 * q, mid = LINE + (S.mid - LINE) * q, weight = .55 * soft((1 - q) / .6) - .55 * soft((.12 - q) / .12);
          for (let y = y0; y < y1; y++){ const i = y * W + x; if (q >= .9995){ join(i, S.d[i], k); continue; }
            const v = Math.max(0, Math.min(H - 1.01, S.mid + (y - mid) / tall)), j = v | 0, d = mix(S.d[j * W + x], S.d[j * W + W + x], v - j);
            join(i, d * Math.min(1, tall + (d > 0 ? .25 : .12)) + weight, k); } } }
      if (thick > .12){ const c = (l + r) / 2, half = (r - l) / 2;
        for (let x = Math.max(0, l - 16 | 0); x < Math.min(W, r + 16); x++){ const dx = Math.abs(x - c), R = thick * (.45 + .55 * c01((half - dx) / 22)) * (1 - soft((up[x] - .1) / .3)); if (R < .06) continue;
          const body = R + R * .16 * (Math.sin(x * .05 + s * 2.1) + .6 * Math.sin(x * .021 - s * 1.5)), over = Math.max(0, dx - half + thick);
          for (let y = LINE - 18; y < LINE + 18; y++) join(y * W + x, body - Math.hypot(over, y - LINE), k); } }
      const still = shapes.movie.d; for (let i = 0; i < field.length; i++) if (still[i] > field[i]) field[i] = still[i];
      // ink on the page. On a dark desk the heads go dim, so the light in them reads as light
      const im = ink.createImageData(W, H), px = im.data, dark = !dim ? 0 : two ? soft((s - 1.5) / .7) : out ? 1 - soft((s - .1) / .35) : 0, edge = shapes.writers.r + 4;
      for (let x = 0; x < W; x++){ const e = dark && x > edge ? dark * soft((x - edge) / 12) : 0, c = e ? rgb.map((v, i) => mix(v, dim[i], e)) : rgb;
        for (let y = 0; y < H; y++){ const i = y * W + x, a = field[i] / 2.2 + .5; if (a <= 0) continue; const j = i * 4; px[j] = c[0]; px[j + 1] = c[1]; px[j + 2] = c[2]; px[j + 3] = a >= 1 ? 255 : a * 255; } }
      ink.putImageData(im, 0, 0);
      const slide = two ? glide((s - .42) / .86) : out ? 1 - glide((s - .42) / .8) : 0; art.style.transform = 'translateX(' + (SIDE * slide).toFixed(2) + 'px)';
    }

    /* ---------- the change ---------- */
    let at = 'writer', goal = 'writer', run = null, raf = 0, end = 0;
    const heads = () => document.getElementById('tw-button');
    // while the logo says 2 Movie Writers, the Write Together heads stand beside it; otherwise they are in the bar, before the title
    function place(){
      const two = goal === 'two', b = heads(), brand = logo.parentNode, title = document.getElementById('film-name'); document.body.classList.toggle('logo-two', two);
      if (!b || (b.parentNode === brand) === two) return; b.getAnimations().forEach(a => a.cancel()); const x0 = title?.getBoundingClientRect().left, held = document.activeElement === b;
      if (two) brand.append(b); else document.getElementById('tw-line').before(b);
      if (held) b.focus({preventScroll:true}); if (calm.matches || document.hidden) return;
      if (!two && !b.hidden) b.animate([{opacity:0}, {opacity:1}], {duration:500, delay:600, fill:'backwards'});
      requestAnimationFrame(() => { dispatchEvent(new Event('resize')); const dx = title && x0 - title.getBoundingClientRect().left; if (dx) title.animate([{transform:`translateX(${dx}px)`}, {transform:'none'}], {duration:700, easing:'cubic-bezier(.45,0,.2,1)'}); });
    }
    function rest(){
      cancelAnimationFrame(raf); clearTimeout(end); const came = run && goal === 'two'; run = null; at = goal; logo.classList.remove('morph'); word.style.removeProperty('background');
      const light = came && heads()?.querySelector('svg'); if (light){ light.setCurrentTime?.(0); light.animate([{opacity:0}, {opacity:1}], {duration:700}); }
    }
    function start(){
      word.style.removeProperty('background'); ink.fillStyle = getComputedStyle(word).backgroundColor; ink.fillRect(0, 0, 1, 1); const rgb = [...ink.getImageData(0, 0, 1, 1).data].slice(0, 3);
      run = {from:at, to:goal, s:.05, rgb, dim:document.body.classList.contains('paper') ? null : MW.DIM_HEADS}; logo.classList.add('morph'); word.style.setProperty('background', 'transparent', 'important'); moment(run);
      let last = 0; const step = now => {
        if (last) run.s += Math.min(50, now - last) / 1000 * SPEED * (goal === run.to ? 1 : 2.5); last = now; // clicked again: hurry this one through
        const long = run.from === 'two' ? 1.72 : LONG[run.to];
        if (run.s >= long){ at = run.to; if (goal === at) return rest(); return start(); }
        moment(run); raf = requestAnimationFrame(step); };
      raf = requestAnimationFrame(step); clearTimeout(end); end = setTimeout(rest, 6000);
    }
    return {
      go(next){
        if (goal === next) return; goal = next; place();
        if (!shapes.ready || calm.matches || document.hidden) return rest();
        if (run){ // still sinking: go straight to the new word. Maker to Actor passes through Writer in one click
          if (goal !== run.from && (run.s < .12 || run.s < .4 && run.to !== 'two' && goal !== 'two')) run.to = goal; else if (goal === run.from && run.s < .12) rest(); return; }
        art.animate({scale:[1, .975, 1]}, {duration:150}); start();
      },
      snap(next){ if (goal === next) return; goal = next; place(); rest(); }
    };
  };
  MW.DIM_HEADS = [116, 115, 111];
})();
