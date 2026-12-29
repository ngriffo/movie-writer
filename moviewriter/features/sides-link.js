/* Sides as a link. The scenes travel inside the link itself, after the #, so they never reach a server:
   packed small on the sender's computer, unpacked on the actor's. Anyone who has the link can read them. */
(() => {
  const MW = window.MW; if (!MW) return;
  const SITE = 'https://movie-writer.vercel.app', IN = /^#sides=([\w-]*)/, MOST = 8000; // letters. Longer than this and some message apps may cut it
  const KINDS = ['scene', 'action', 'character', 'parenthetical', 'dialogue', 'transition', 'shot'], can = !!(window.CompressionStream && window.DecompressionStream);

  /* ---------- packing. The last bytes are a checksum, so a link that was cut short is noticed ---------- */
  const pipe = (bytes, way) => new Blob([bytes]).stream().pipeThrough(way);
  async function pack(v){
    const b = new Uint8Array(await new Response(pipe(JSON.stringify(v), new CompressionStream('deflate'))).arrayBuffer());
    let s = ''; for (const x of b) s += String.fromCharCode(x);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  async function unpack(t){
    const b = Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), r = pipe(b, new DecompressionStream('deflate')).getReader(), D = new TextDecoder();
    let s = '', n = 0; for (;;){ const {done, value} = await r.read(); if (done) break; if ((n += value.length) > 3e6){ r.cancel(); throw Error('too big'); } s += D.decode(value, {stream:true}); }
    return JSON.parse(s + D.decode());
  }

  /* ---------- sending ---------- */
  // only what is on the page: words, bold and italic, side by side dialogue. Never notes, tags, drafts or the title page
  function line(b){
    const m = MW.getMeta(b), x = MW.textOf(b), r = MW.runsOf(b), o = [KINDS.indexOf(b.dataset.t), MW.UPPER.has(b.dataset.t) ? x.toUpperCase() : x];
    if (r.length || m.dual) o.push(r); if (m.dual) o.push(1); return o;
  }
  // scenes: [{b: first line, n: number, page, head, lines}]
  async function make(part, scenes){
    if (!can) return null;
    const S = scenes.map(s => { const L = []; for (let b = s.b; b && (b === s.b || !MW.isSceneHeading(b)); b = b.nextElementSibling) if (KINDS.includes(b.dataset.t) && MW.textOf(b).trim()) L.push(line(b)); return [String(s.n), s.page, L]; });
    const t = await pack([1, MW.state.name || 'Untitled', part, S]);
    return {url:SITE + '/sides#' + t, long:t.length > MOST};
  }

  /* ---------- opening ---------- */
  const text = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
  function script(v){ // nothing in a link is trusted
    if (!Array.isArray(v) || v[0] !== 1 || !Array.isArray(v[3]) || !v[3].length || v[3].length > 400) throw Error('not sides');
    const title = text(v[1], 200) || 'Untitled', part = text(v[2], 80), blocks = [], list = [];
    for (const [n, page, L] of v[3]){
      if (!Array.isArray(L)) throw Error('not sides');
      const at = blocks.length;
      for (const [k, x, r, dual] of L){
        if (!KINDS[k] || typeof x !== 'string') throw Error('not sides');
        const o = {t:KINDS[k], x:x.slice(0, 20000)}, m = {};
        if (k === 0 && n) m.sn = text(n, 12); if (dual) m.dual = true; if (Object.keys(m).length) o.m = m;
        const R = Array.isArray(r) ? r.filter(q => Array.isArray(q) && Number.isInteger(q[0]) && Number.isInteger(q[1]) && q[0] >= 0 && q[1] > q[0] && q[1] <= o.x.length && /^[bius]{1,4}$/.test(q[2])).map(q => [q[0], q[1], q[2]]) : []; if (R.length) o.r = R;
        blocks.push(o);
      }
      const mine = blocks.slice(at); list.push({n:text(n, 12), page:Number.isInteger(page) ? page : '', head:mine[0]?.t === 'scene' ? mine[0].x : 'Opening', lines:mine.filter(b => b.t === 'character' && MW.cleanChar(b.x) === part).length});
    }
    if (!blocks.length || blocks.length > 20000) throw Error('not sides');
    return {name:title + ' - ' + MW.maker.title(part) + ' sides', title:{title}, blocks, extra:{production:{locked:true}, sides:{title, part, list}}};
  }
  const mark = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = h * 33 + t.charCodeAt(i) | 0; return t.length + '.' + (h >>> 0).toString(36); };
  let busy = false;
  async function open(){
    const t = IN.exec(location.hash)?.[1]; if (t === undefined || busy || !MW.state.id || !MW.actor) return; busy = true;
    try {
      if (!can){ MW.toast('Update this device to open the link, or ask for the PDF', 7000); return; }
      const d = script(await unpack(t)), key = d.extra.sides.key = mark(t);
      // the same link again opens the same copy, with the actor's notes in it
      const id = Object.entries(MW.lib()).find(([, x]) => x.extra?.sides?.key === key)?.[0] || MW.addToLibrary([d])[0];
      MW.actor.leave(); MW.closeModals(); document.querySelectorAll('dialog[open]').forEach(x => x.close());
      if (MW.state.id !== id) MW.openScript(id);
      MW.actor.enter(d.extra.sides.part); MW.actor.show('sides');
    } catch (e){ console.warn('Sides link', e); MW.toast('This link is not complete. Ask for it again', 7000); }
    finally { history.replaceState(history.state, '', location.pathname + (location.search === '?write' ? '' : location.search)); show?.(); show = null; busy = false; }
  }
  // the actor should see their sides first, not the writing page for a moment
  let show = null; if (IN.test(location.hash) && window.mwShow){ show = window.mwShow; window.mwShow = () => {}; }
  // the script may be open before this file is read, or after: whichever comes last opens the link
  MW.on('document-ready', open); addEventListener('DOMContentLoaded', open); addEventListener('hashchange', open);
  MW.sidesLink = {make, can};
})();
