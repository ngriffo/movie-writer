/* What is sent as a link travels inside the link itself, after the #, so it never reaches a server: packed small on
   the sender's computer, unpacked where it is opened. The last bytes are a checksum, so a link cut short is noticed. */
window.MWLink = (() => {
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
  // MOST letters: longer than this and some message apps may cut the link
  return {pack, unpack, SITE:'https://movie-writer.vercel.app', MOST:8000, can:!!(window.CompressionStream && window.DecompressionStream)};
})();
