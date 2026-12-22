/* Write Together: two people, one script, live. This small part is always here; the rest loads when it is used. */
(() => {
const MW = window.MW;
if(!MW || MW.NATIVE || !window.RTCPeerConnection || !window.indexedDB) return;
const here = document.currentScript.src;
const load = () => import(new URL('write-together.mjs', here).href);
const run = go => load().then(go).catch(e => { console.warn('Write Together', e); MW.toast('Write Together could not load. Check your connection and try again.', 5000); });
MW.together = {open: from => run(t => t.show(from))};
MW.addCommand('Write Together…', () => MW.together.open(), '', 'File');
const invited = () => location.hash.startsWith('#write=');
const join = () => { if(invited()) run(t => t.join(location.hash)); };
addEventListener('hashchange', join);
const kept = () => { try { return JSON.parse(localStorage.getItem('moviewriter.together') || '[]').includes(MW.state.id); } catch { return false; } };
let loaded = false;
MW.on('load', () => { if(!loaded && kept()){ loaded = true; run(t => t.resume()); } });
MW.on('document-ready', () => { if(invited()) join(); });
})();
