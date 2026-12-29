/* What is sent as a link is packed small on the sender's computer and unpacked where it is opened. Two kinds:
   long, with everything after the #, so it never reaches a server; and short, /c/<id>#<key>, where the packed words are
   scrambled here first, kept on the server (api/c.mjs) and only the key travels in the link, where no server sees it. */
window.MWLink = (() => {
  const pipe = (bytes, way) => new Blob([bytes]).stream().pipeThrough(way);
  const text = b => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const bytes = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  async function pack(v){
    return text(new Uint8Array(await new Response(pipe(JSON.stringify(v), new CompressionStream('deflate'))).arrayBuffer()));
  }
  async function unpack(t){
    const r = pipe(bytes(t), new DecompressionStream('deflate')).getReader(), D = new TextDecoder();
    let s = '', n = 0; for (;;){ const {done, value} = await r.read(); if (done) break; if ((n += value.length) > 3e6){ r.cancel(); throw Error('too big'); } s += D.decode(value, {stream:true}); }
    return JSON.parse(s + D.decode());
  }
  /* ---------- short links ---------- */
  const SITE = 'https://movie-writer.vercel.app', HOME = location.protocol === 'file:' ? SITE : '', random = n => crypto.getRandomValues(new Uint8Array(n)); // the Mac app's page is a file
  const fresh = () => { let i = ''; while (i.length < 8) for (const x of random(16)) if (x < 248 && i.length < 8) i += 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[x % 62]; return {i, k:text(random(16)), w:text(random(16))}; }; // i: which one, k: the key, w: the password only the sender has
  const lock = (k, use) => crypto.subtle.importKey('raw', bytes(k), 'AES-GCM', false, [use]), about = (iv, i) => ({name:'AES-GCM', iv, additionalData:new TextEncoder().encode(i)});
  async function seal(code, r){ const iv = random(12), b = new Uint8Array(await crypto.subtle.encrypt(about(iv, r.i), await lock(r.k, 'encrypt'), bytes(code))), all = new Uint8Array(12 + b.length); all.set(iv); all.set(b, 12); return text(all); }
  async function unseal(box, r){ const b = bytes(box); return text(new Uint8Array(await crypto.subtle.decrypt(about(b.slice(0, 12), r.i), await lock(r.k, 'decrypt'), b.slice(12)))); }
  // {status: 0 no internet, 200, 404 gone, 503 not switched on or down, ...what it says}
  async function ask(path, o){ try { const r = await fetch(HOME + '/api/c' + path, {...o, cache:'no-store', credentials:'omit', signal:AbortSignal.timeout(12000)}); return {...await r.json().catch(() => ({})), status:r.status}; } catch { return {status:0}; } }
  const put = v => ask('', {method:'POST', body:JSON.stringify(v)}), look = i => ask('?data&id=' + i);

  // MOST letters: longer than this and some message apps may cut the link
  return {pack, unpack, fresh, seal, unseal, put, look, SITE, MOST:8000, can:!!(window.CompressionStream && window.DecompressionStream)};
})();
