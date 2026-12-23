/* Movie Actor, what the actor keeps for themselves: notes on their lines, the lines they keep forgetting,
   and the lines they last knew, so new sides can show only what is different.
   All of it stays on this device. It is not part of the script and is never shared with it. */
(() => {
  const MW = window.MW; if (!MW) return;
  const NOTES = 'mw.actor.notes', WORK = 'mw.actor.work', SEEN = 'mw.actor.seen';
  const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}, own = (o, k) => Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined;
  const get = k => { try { return obj(JSON.parse(localStorage.getItem(k))); } catch { return {}; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
  // {document: {line: value}}. A line is known by its words, see movie-actor.js
  const shelf = key => ({
    all:doc => obj(own(get(key), doc)),
    set(doc, id, v){ const a = get(key), d = obj(own(a, doc)); if (v) d[id] = v; else delete d[id]; if (Object.keys(d).length) a[doc] = d; else delete a[doc]; return put(key, a); },
    forget(doc){ const a = get(key); if (doc in a){ delete a[doc]; put(key, a); } }
  });
  const notes = shelf(NOTES), work = shelf(WORK);

  /* ---------- comparing ---------- */
  const plain = w => w.toLowerCase().replace(/[‘’]/g, "'").replace(/[^\p{L}\p{N}']/gu, '');
  const split = t => t.split(/\s+/).filter(Boolean), same = t => split(t).map(plain).filter(Boolean).join(' ');
  // the longest run of matches in order: [[place in a, place in b]]
  function match(a, b){
    const w = b.length + 1, T = new Uint16Array((a.length + 1) * w), out = [];
    for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) T[i * w + j] = a[i] === b[j] ? T[(i + 1) * w + j + 1] + 1 : Math.max(T[(i + 1) * w + j], T[i * w + j + 1]);
    for (let i = 0, j = 0; i < a.length && j < b.length;) if (a[i] === b[j]) out.push([i++, j++]); else if (T[(i + 1) * w + j] >= T[i * w + j + 1]) i++; else j++;
    return out;
  }
  const alike = (a, b) => { const x = split(a).map(plain), y = split(b).map(plain); return x.length + y.length ? 2 * match(x, y).length / (x.length + y.length) : 1; };
  // word by word: [['same' | 'new' | 'old', words]]
  function words(a, b){
    if (alike(a, b) < .4) return [['old', a], ['new', b]]; // hardly a word in common: the old line, then the new one
    const x = split(a), y = split(b), out = [], add = (k, w) => { const l = out[out.length - 1]; if (l && l[0] === k) l[1] += ' ' + w; else out.push([k, w]); }; let i = 0, j = 0;
    for (const [p, q] of [...match(x.map(plain), y.map(plain)), [x.length, y.length]]){ while (i < p) add('old', x[i++]); while (j < q) add('new', y[j++]); if (q < y.length) add('same', y[j]); i++; j++; }
    return out;
  }

  /* ---------- what changed ---------- */
  // "Blue Harbor (Pink rev. 12-4)" and "Blue Harbor sides" are the same film
  const film = name => { const t = String(name || '').toLowerCase().replace(/\.[a-z]{2,8}$/, '').replace(/\([^)]*\)|\[[^\]]*\]/g, ' '), s = t.replace(/\b(draft|drafts|rev|revs|revised|revision|revisions|version|v\d+|sides|copy|final|new|updated|white pages|pages)\b/g, ' ').replace(/[\d_\-.,/]+/g, ' ').replace(/\s+/g, ' ').trim(); return s || t.trim(); };
  const slot = (name, who) => film(name) + '\n' + who;
  // now: [{scene, text, line}]. Gives null the first time, or when it is plainly another script
  function changes(name, who, now){
    const all = get(SEEN), was = own(all, slot(name, who)); if (!now.length) return [];
    if (!was || !Array.isArray(was.l)){ know(name, who, now); return []; }
    const old = was.l.map(([scene, text]) => ({scene, text})), A = old.map(l => same(l.text)), B = now.map(l => same(l.text)), M = match(A, B), out = [], here = new Set(now.map(l => l.scene));
    if (M.length === B.length && M.length === A.length) return [];
    let i = 0, j = 0, kin = M.length;
    for (const [p, q] of [...M, [old.length, now.length]]){
      const gone = old.slice(i, p), come = now.slice(j, q); let from = 0;
      for (const n of come){ // the old line it most likely was, never out of order
        let best = gone.length === 1 && come.length === 1 && gone[0].scene === n.scene ? 0 : -1, score = .4; for (let k = from; k < gone.length; k++){ const v = alike(gone[k].text, n.text); if (v > score){ score = v; best = k; } }
        if (best >= 0){ for (let k = from; k < best; k++) if (here.has(gone[k].scene)) out.push({kind:'cut', scene:gone[k].scene, was:gone[k].text}); from = best + 1; kin++; out.push({kind:'changed', scene:n.scene, was:gone[best].text, line:n.line, text:n.text}); }
        else out.push({kind:'new', scene:n.scene, line:n.line, text:n.text});
      }
      for (let k = from; k < gone.length; k++) if (here.has(gone[k].scene)) out.push({kind:'cut', scene:gone[k].scene, was:gone[k].text});
      i = p + 1; j = q + 1;
    }
    if (kin < Math.min(now.length, old.length) * .3){ know(name, who, now); return []; }
    return out;
  }
  // these are the lines I know now. Scenes that are not in these pages are kept as they were
  function know(name, who, now){
    const all = get(SEEN), k = slot(name, who), here = new Set(now.map(l => l.scene)), kept = (own(all, k)?.l || []).filter(([s]) => !here.has(s)); delete all[k];
    all[k] = {l:[...now.map(l => [l.scene, l.text]), ...kept]}; const names = Object.keys(all); names.slice(0, Math.max(0, names.length - 40)).forEach(n => delete all[n]); return put(SEEN, all);
  }

  // a line was rewritten: its note goes with it
  function follow(doc, lines){
    const N = notes.all(doc), ids = new Set(lines.map(l => l.id));
    for (const id of Object.keys(N)) if (!ids.has(id)){
      const [who, text = ''] = id.split('\n'); let to = null, score = .5; for (const l of lines) if (l.id.split('\n')[0] === who && !own(N, l.id)){ const v = alike(text, l.id.split('\n')[1]); if (v > score){ score = v; to = l; } }
      if (to){ N[to.id] = N[id]; notes.set(doc, to.id, N[id]); notes.set(doc, id, ''); }
    }
  }
  MW.actorStudy = {notes, work, changes, know, words, follow, forget(doc){ notes.forget(doc); work.forget(doc); }};
})();
