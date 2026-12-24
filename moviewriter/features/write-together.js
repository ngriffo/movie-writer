/* Write Together: two people, one script, live. This small part is always here; the rest loads when it is used. */
(() => {
const MW = window.MW;
if(!MW || MW.together) return;
if(!window.RTCPeerConnection || !window.indexedDB){
  const sorry = () => MW.toast('Live writing is turned off on this device. Try another browser or computer.', 7000);
  MW.addCommand('Write Together…', sorry, '', 'File'); MW.on('document-ready', () => { if(/^#(write=|[a-z2-9]{4}-)/i.test(location.hash)) sorry(); }); return;
}
const here = document.currentScript.src, at = f => new URL(f, here).href;
const parts = ['write-together.mjs', 'together-doc.mjs', 'together-link.mjs', '../vendor/together/together.mjs'];
const pause = ms => new Promise(ok => setTimeout(ok, ms));
// make sure every part really arrives before starting it: one bad download must not stop someone from joining
async function arrives(file){
  if(MW.NATIVE) return; // the Mac app carries every part inside it
  for(let n = 0; ; n++){
    try { const r = await fetch(at(file), n ? {cache: 'reload'} : {}); if(r.ok && /javascript/.test(r.headers.get('content-type'))){ await r.arrayBuffer(); return; } } catch {}
    if(n === 4) throw Error('could not load ' + file);
    await pause(400 * (n + 1));
  }
}
let loading = null;
const load = () => loading ||= Promise.all(parts.map(arrives)).then(() => import(at('write-together.mjs'))).catch(e => { loading = null; throw e; });
const invited = () => /^#(write=|[a-z2-9]{4}-)/i.test(location.hash);
const AGAIN = 'moviewriter.togetherAgain';
const run = go => load().then(t => { sessionStorage.removeItem(AGAIN); return go(t); }).catch(e => {
  console.warn('Write Together', e);
  if(invited() && navigator.onLine && !sessionStorage.getItem(AGAIN)){ sessionStorage.setItem(AGAIN, '1'); location.reload(); return; }
  MW.toast('Write Together could not load. Check your connection and reload the page.', 7000);
});
MW.together = {open: from => run(t => t.show(from))};
MW.addCommand('Write Together…', () => MW.together.open(), '', 'File');
const join = () => { if(invited()) run(t => t.join(location.hash)); };
addEventListener('hashchange', join);
const kept = () => { try { return JSON.parse(localStorage.getItem('moviewriter.together') || '[]').includes(MW.state.id); } catch { return false; } };
let loaded = false;
const again = () => { if(!loaded && kept()){ loaded = true; run(t => t.resume()); } };
MW.on('load', again); MW.on('document-ready', join);
if(MW.state.id){ again(); join(); } // this file itself came late
})();
