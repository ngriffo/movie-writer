/* Write Together: the link, letting someone in, reconnecting, and the card.
   Loaded by write-together.js only when it is used. */
import {newIdentity, openLink} from './together-link.mjs';
import {openDoc} from './together-doc.mjs';

const MW = window.MW, $ = s => document.querySelector(s), body = document.body;
const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = new URL('write-together.css', import.meta.url).href; document.head.append(css);
const el = (tag, cls, text) => { const e = document.createElement(tag); if(cls) e.className = cls; if(text) e.textContent = text; return e; };
const cleanName = n => String(n ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').trim().slice(0, 40);
const toMac = m => webkit.messageHandlers.mw.postMessage(m);
const VERSION = 2; // both sides must speak the same one
const NAME = 'moviewriter.writerName', FLAG = 'moviewriter.together';
const myName = () => cleanName(localStorage.getItem(NAME));
const SITE = MW.NATIVE ? 'https://movie-writer.vercel.app' : location.origin; // an invite from the Mac app opens the website
const linkOf = r => SITE + (r.key.length === 12 ? '/write#' + r.key.match(/.{4}/g).join('-') : '/#write=' + r.key + '.' + r.host.slice(0, 16));
const INVITE = /^#(write=|[a-z2-9]{4}-)/i;
// #k7mq-2xrb-9tfl, or the long links made before 12-22
// the script's name, for the invitation. It goes in the writer's own message and straight to the partner, never to the site.
const cleanTitle = t => { const x = typeof t === 'string' ? t.replace(/[\p{C}\s]+/gu, ' ').trim() : '', c = [...x]; return /^untitled( \d+)?$/i.test(x) ? '' : c.length > 80 ? c.slice(0, 79).join('').trim() + '…' : x; };
const inviteOf = r => { const t = cleanTitle(MW.state.name); return 'Let’s write ' + (t ? t + ' ' : '') + 'together.\n' + linkOf(r); };
function readLink(hash){
  const long = /^#write=([\w-]{44})\.([\w-]{16})$/.exec(hash); if(long) return {key: long[1], host: long[2]};
  const code = /^#([a-hjkmnp-z2-9]{4})-([a-hjkmnp-z2-9]{4})-([a-hjkmnp-z2-9]{4})[^a-z0-9]*$/.exec(hash.toLowerCase()); return code && {key: code[1] + code[2] + code[3], host: ''};
}
// the whole message, just the link, or the code read out loud
const inviteIn = t => (/#write=[\w-]{44}\.[\w-]{16}/.exec(t) || /#[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}/i.exec(t) || ['#' + t.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^(.{4})(.{4})(.{4})$/, '$1-$2-$3')])[0];
function newCode(){ // no i, l, o, 0 or 1, so it can be read out loud
  const set = 'abcdefghjkmnpqrstuvwxyz23456789'; let out = '';
  while(out.length < 12) for(const n of crypto.getRandomValues(new Uint8Array(24))) if(n < 248 && out.length < 12) out += set[n % 31];
  return out;
}

/* ---------- what is kept on this computer, so a session survives closing the page ---------- */
const db = new Promise((ok, no) => {
  const r = indexedDB.open('moviewriter-together', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('sessions', {keyPath: 'id'}); r.result.createObjectStore('changes', {autoIncrement: true}).createIndex('id', 'id'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const wait = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const store = async (name, mode = 'readonly') => (await db).transaction(name, mode).objectStore(name);
let ready = null; db.then(d => ready = d).catch(() => {});
const saveRecord = async r => wait((await store('sessions', 'readwrite')).put(r));
const allRecords = async () => wait((await store('sessions')).getAll());
const changesOf = async id => wait((await store('changes')).index('id').getAll(id));
function keepChange(id, u){ // starts at once, before the script itself is saved
  try { ready.transaction('changes', 'readwrite').objectStore('changes').add({id, u, at: Date.now()}); } catch {}
}
async function dropChanges(id, record){
  const tx = (await db).transaction(['sessions', 'changes'], 'readwrite');
  record ? tx.objectStore('sessions').put(record) : tx.objectStore('sessions').delete(id);
  const cur = tx.objectStore('changes').index('id').openKeyCursor(IDBKeyRange.only(id));
  cur.onsuccess = () => { const c = cur.result; if(c){ tx.objectStore('changes').delete(c.primaryKey); c.continue(); } };
  return new Promise(ok => { tx.oncomplete = tx.onerror = ok; });
}
function flag(id, on){
  const list = new Set(JSON.parse(localStorage.getItem(FLAG) || '[]')); on ? list.add(id) : list.delete(id);
  list.size ? localStorage.setItem(FLAG, JSON.stringify([...list])) : localStorage.removeItem(FLAG);
}

/* ---------- the session ----------
   record: {id (script), role, key, host (their user id), me (saved identity), notes, partner: {user, name}} */
let S = null;
const who = () => S?.record?.partner?.name || (S?.record.role === 'guest' ? S.hostName : '') || 'your partner';

async function connect(){
  const s = S; if(!s || s.link || s.connecting) return;
  s.connecting = true; clearTimeout(s.slow);
  try {
    const link = await openLink(s.record.key, s.record.me, {
      peer: p => S === s && onPeer(s, p), gone: id => S === s && onGone(s, id),
      message: (p, k, d) => { if(S === s) try { onMessage(s, p, k, d); } catch(e){ console.warn('Write Together', e); } },
      trouble: code => S === s && onTrouble(s, code)
    });
    if(S !== s){ link.close(); return; }
    s.link = link;
    if(s.record.role === 'guest' && !s.doc) s.slow = setTimeout(() => { if(S === s && !s.peer && s.asked) card('away'); }, 15000);
  } catch(e){ console.warn('Write Together', e); if(S === s) onTrouble(s, 'relay-failed'); }
  finally { s.connecting = false; }
}
async function reconnect(){
  const s = S; if(!s || s.connecting) return;
  const old = s.link; s.link = null; s.peer = null; s.peers.clear(); status();
  if(old) await old.close(); if(S === s) connect();
}
const live = () => !!(S?.peer && S.doc);
const tell = (kind, data, to = S?.peer) => { if(S?.link && to) S.link.send(to, kind, data); };

function onPeer(s, p){
  s.peers.set(p.id, p.user);
  if(s.record.role === 'host'){ s.link.send(p.id, 'host', {name: myName(), v: VERSION, title: s.record.id === MW.state.id ? cleanTitle(MW.state.name) : ''}); return; }
  // the link carries the start of the host's id, so nobody else holding the link can pose as the host
}
function onGone(s, id){
  s.peers.delete(id);
  if(s.asking?.id === id){ s.asking = null; if(open === 'ask') shut(); }
  if(s.peer === id){ s.peer = null; s.cursor = null; status(); if(open === 'here') card('here'); }
}
function onTrouble(s, code){
  if(live()) return;
  if(code === 'peer-connect-failed' || code === 'relay-failed'){ s.failed = code; if(open && open !== 'ask' && (s.asked || s.record.role === 'host')) card('failed'); }
}
function onMessage(s, p, kind, d){
  if(s.held){ s.held.push([p, kind, d]); return; } // the first copy is still being opened
  const host = s.record.role === 'host', known = s.record.partner?.user === p.user;
  if(host){
    if(kind === 'ask'){
      if(d?.v !== VERSION){ s.link.send(p.id, 'old'); card('old'); return; }
      const name = cleanName(d?.name) || 'A writer';
      if(known){ s.record.partner.name = name; admit(s, p); return; }
      if(s.peer){ s.link.send(p.id, 'full'); return; }
      const n = s.turned.get(p.user) || 0; if(n > 2 || s.asking) return;
      s.asking = {...p, name}; card('ask'); return;
    }
    if(p.id !== s.peer) return; // nothing else is heard from anyone who was not let in
  } else {
    if(!s.hostMark){ if(kind === 'host') s.hostMark = p.user; else if(kind !== 'old') return; } // from here on, only this host is heard
    if(!p.user.startsWith(s.hostMark)) return;
    if(kind === 'old' || (kind === 'host' && d?.v !== VERSION)){ s.asked = false; card('old'); return; }
    if(kind === 'host'){
      s.hostName = cleanName(d?.name); s.title = cleanTitle(d?.title); s.hostPeer = p.id; clearTimeout(s.slow);
      if(s.record.partner) s.record.partner.name = s.hostName || s.record.partner.name;
      if(s.asked) s.link.send(p.id, 'ask', {name: myName(), v: VERSION});
      if(['join', 'away', 'failed'].includes(open)) card(s.asked ? 'asked' : 'join');
      return;
    }
    if(kind === 'no'){ s.asked = false; card('no'); return; }
    if(kind === 'full'){ s.asked = false; if(!s.doc) card('full'); return; }
    if(kind === 'in'){ s.peer = p.id; if(!s.doc) s.record.notes = d?.notes === true; // both send notes, or neither does
      s.link.send(p.id, s.doc ? 'have' : 'new', s.doc ? s.doc.vector() : {}); if(s.doc) joined(s); return; }
    if(kind === 'all' && !s.doc && s.peer === p.id){
      s.held = [];
      arrive(s, d).catch(e => { console.warn('Write Together', e); if(S === s){ S = null; finish(s); shut(); MW.toast('The script could not be opened. Ask your partner for a new link.', 6000); } })
        .then(() => { const h = s.held; s.held = null; if(S === s) h.forEach(m => onMessage(s, ...m)); });
      return;
    }
    if(kind === 'drafts' && s.doc && s.fresh){ s.fresh = false; takeDrafts(s, d); return; }
    if(p.id !== s.peer) return;
  }
  s.heard = Date.now();
  if(kind === 'new' && host && s.doc){ s.doc.purge(); s.link.send(p.id, 'all', s.doc.since()); if(s.record.notes) s.link.send(p.id, 'drafts', s.doc.drafts()); joined(s); }
  else if(kind === 'have' && s.doc){ s.doc.local(); s.link.send(p.id, 'change', s.doc.since(d)); if(host){ s.link.send(p.id, 'have', s.doc.vector()); joined(s); } }
  else if(kind === 'change' && s.doc){ s.changed = Date.now(); const u = new Uint8Array(d); keepChange(s.record.id, u); s.doc.receive(u); }
  else if(kind === 'cursor'){ s.cursor = d?.at || null; drawCursor(); }
  else if(kind === 'ping') tell('pong');
  else if(kind === 'check' && s.doc && !host && !soon && Date.now() - (s.changed || 0) > 1200){
    if(s.doc.sum() === d?.sum) s.off = 0;
    else if((s.off = (s.off || 0) + 1) <= 4){ console.warn('Write Together: the copies differ, repairing'); tell('have', s.doc.vector()); }
  }
  else if(kind === 'bye') ended(s);
}
function admit(s, p){
  s.peer = p.id; s.link.send(p.id, 'in', {notes: !!s.record.notes});
}
function joined(s){
  s.heard = s.changed = Date.now();
  const first = !s.met; s.met = true; s.failed = ''; s.lastCursor = ''; status(); sendCursor();
  if(first || open) card('here');
}
async function letIn(){
  const s = S, p = s?.asking; if(!p) return;
  s.asking = null; s.record.partner = {user: p.user, name: p.name}; await saveRecord(s.record);
  if(S === s && s.peers.has(p.id)) admit(s, p); else shut();
}
/* the partner's first copy: a new script in their library. Whatever they had open stays as it was. */
async function arrive(s, d){
  const u = new Uint8Array(d), shell = openDoc({notes: true, update(){}, drawn(){}});
  let copy; try { shell.receiveOnly(u); copy = shell.copy(); } finally { shell.close(); }
  s.opening = true; MW.board.close(); MW.insights.close();
  const [id] = MW.addToLibrary([copy]); s.record.id = id;
  s.record.host = s.hostMark; s.record.partner = {user: s.peers.get(s.peer), name: s.hostName || 'Your partner'};
  await hold(id); await dropChanges(id, s.record); flag(id, true); keepChange(id, u);
  MW.openScript(id); s.opening = false; s.fresh = true;
  if(INVITE.test(location.hash)) history.replaceState(history.state, '', location.pathname + (location.search === '?write' ? '' : location.search));
  mount(s, [u], 'copy'); status(true); joined(s);
}
function takeDrafts(s, d){
  if(!d || typeof d !== 'object') return;
  const extra = MW.state.extra ||= {}; s.doc.draftKeys.forEach(k => { if(d[k] && typeof d[k] === 'object') extra[k] = d[k]; });
  MW.scheduleSave(); MW.emit('load', {id: MW.state.id});
}

/* ---------- typing ---------- */
let soon;
function mount(s, updates, trust){
  s.doc = openDoc({
    notes: s.record.notes, host: s.record.role === 'host',
    update(u, mine){ if(mine){ keepChange(s.record.id, u); s.changed = Date.now(); tell('change', u); } },
    drawn: drawCursor
  });
  updates ? s.doc.resume(updates, trust) : s.doc.fill();
  s.doc.start();
}
// every letter goes out almost at once; only a very long script on a slow device waits a little longer
let pace = 20;
const later = () => { if(!soon) soon = setTimeout(push, pace); };
function push(){ clearTimeout(soon); soon = 0; if(S?.doc && S.record.id === MW.state.id){ const t = performance.now(); S.doc.local(); sendCursor(); drawCursor(); pace = Math.max(20, Math.min(110, 3 * (performance.now() - t))); } }
MW.on('change', () => { if(S?.doc) later(); });
MW.on('refresh', () => { if(S?.doc){ later(); S.doc.settle(); drawCursor(); } });
function sendCursor(){ if(!live()) return; const at = S.doc.cursor(), k = JSON.stringify(at); if(at && k !== S.lastCursor){ S.lastCursor = k; tell('cursor', {at}); } }
document.addEventListener('selectionchange', () => { if(live()) later(); });

/* the partner's cursor, with their name */
const mark = el('div', 'tw-cursor'), tag = el('b'); mark.append(tag); mark.hidden = true; mark.setAttribute('aria-hidden', 'true'); $('#scriptSheet').append(mark);
function drawCursor(){
  const at = live() && S.cursor && S.doc.place(S.cursor); mark.hidden = !at; if(!at) return;
  const [n, off] = at.at, r = document.createRange(); let box, right = false;
  if(n.nodeType === 3 && n.length){ const i = Math.min(off, n.length - 1); right = off > i; r.setStart(n, i); r.setEnd(n, i + 1); const all = r.getClientRects(); box = right ? all[all.length - 1] : all[0]; }
  if(!box){ box = at.el.getBoundingClientRect(); right = false; }
  const sheet = $('#scriptSheet'), base = sheet.getBoundingClientRect(), scale = base.width / sheet.offsetWidth || 1;
  mark.style.left = ((right ? box.right : box.left) - base.left) / scale - sheet.clientLeft + 'px'; mark.style.top = (box.top - base.top) / scale - sheet.clientTop + 'px';
  mark.style.height = Math.min(box.height / scale, 24) + 'px'; tag.textContent = who();
}
addEventListener('resize', () => requestAnimationFrame(drawCursor));

/* ---------- start, resume, leave ---------- */
let release = null;
async function hold(id){ // one window at a time holds a session
  release?.(); release = null; if(!navigator.locks) return true;
  return new Promise(ok => navigator.locks.request('movie-writer-together-' + id, {ifAvailable: true}, lock => { if(!lock){ ok(false); return; } return new Promise(done => { release = done; ok(true); }); }).catch(() => ok(true)));
}
const session = (record, more) => ({record, peers: new Map(), turned: new Map(), peer: null, hostMark: record.host, ...more});
async function host(notes){
  const st = MW.state, saved = MW.lib()[st.id];
  if(typeof movieWriterDemo === 'object' && saved?.source === movieWriterDemo.source){ // the sample stays as it is; you write in a copy
    MW.saveNow(); const [id] = MW.addToLibrary([{...structuredClone(MW.lib()[st.id]), source: ''}]); MW.openScript(id);
  }
  const {saved: me, user} = await newIdentity(), key = newCode();
  const record = {id: MW.state.id, v: VERSION, role: 'host', key, host: user, me, notes, partner: null};
  await hold(record.id); await dropChanges(record.id, record); flag(record.id, true);
  S = session(record); mount(S); status(true); connect(); return record;
}
async function resume(){
  const id = MW.state.id, opened = MW.lib()[id]?.updated || 0;
  if(S || !JSON.parse(localStorage.getItem(FLAG) || '[]').includes(id)) return;
  const record = (await allRecords()).find(r => r.id === id); if(!record){ flag(id, false); return; }
  const changes = await changesOf(id);
  if(S || MW.state.id !== id) return;
  if(record.v !== VERSION){ await dropChanges(id); flag(id, false); return; }
  if(!await hold(id)){ MW.toast('You are writing together on this script in another window.', 5000); return; }
  if(S || MW.state.id !== id) return;
  S = session(record, {asked: record.role === 'guest', hostMark: record.host, met: !!record.partner});
  if(changes.length){
    const last = Math.max(...changes.map(c => c.at));
    mount(S, changes.map(c => c.u), opened > last ? 'editor' : 'copy');
    if(changes.length > 60){ const all = S.doc.since(); await dropChanges(id, record); keepChange(id, all); }
  } else if(record.role === 'host') mount(S);
  else { await dropChanges(id); flag(id, false); S = null; return; }
  status(); connect();
}
function pause(){ // another script was opened: this one connects again when it is opened again
  const s = S; S = null; clearTimeout(s.slow); clearTimeout(soon); soon = 0; s.link?.close(); s.doc?.close(); release?.(); release = null;
  shut(); status(); drawCursor();
}
MW.on('load', ({id} = {}) => {
  if(S?.opening) return;
  if(S?.doc && S.record.id === MW.state.id){ push(); return; }
  if(S?.doc) pause();
  if(!S) resume();
});
async function leave(){
  const s = S; if(!s) return;
  push(); MW.saveNow(); const said = s.link && s.peer ? Promise.race([s.link.send(s.peer, 'bye'), new Promise(ok => setTimeout(ok, 800))]) : null;
  S = null; await said; finish(s); shut(); MW.toast(s.record.partner ? 'You left. The full script is in your scripts.' : 'The link is closed.', 3500);
}
function finish(s){
  clearTimeout(s.slow); s.link?.close(); s.doc?.close(); release?.(); release = null;
  if(s.record.id){ dropChanges(s.record.id); flag(s.record.id, false); }
  if(INVITE.test(location.hash)) history.replaceState(history.state, '', location.pathname + (location.search === '?write' ? '' : location.search));
  status(); drawCursor();
}
function ended(s){ const name = who(); S = null; MW.saveNow(); finish(s); shut(); MW.toast(name + ' left. The full script is in your scripts.', 6000); }

/* While connected: the host sends a fingerprint after every pause, so a lost message gets noticed and repaired.
   And a partner who went silent (frozen, asleep) is noticed instead of shown as here. */
setInterval(() => {
  const s = S; if(!live()) return; const now = Date.now();
  if(s.record.role === 'host' && !soon && now - s.changed > 2500 && s.checked !== s.changed){ s.checked = s.changed; tell('check', {sum: s.doc.sum()}); }
  if(now - (s.pinged || 0) > 9000){ s.pinged = now; tell('ping'); }
  if(document.visibilityState === 'visible' && now - s.heard > 32000 && now - tick < 8000) reconnect();
}, 1000);

// after a sleep, a dropped network, or the back button, meet again
let tick = Date.now(); setInterval(() => { const slept = Date.now() - tick > 45000; tick = Date.now(); if(slept && S?.link && document.visibilityState === 'visible') reconnect(); }, 5000);
addEventListener('online', () => { if(S && !live()) reconnect(); });
addEventListener('pageshow', e => { if(e.persisted && S) reconnect(); });
addEventListener('pagehide', () => { if(S?.doc && S.record.id === MW.state.id) S.doc.local(); });

/* someone opened a link */
export async function join(hash){
  const m = readLink(hash); if(!m){ card('bad'); return; }
  const mine = (await allRecords()).find(r => r.key === m.key);
  if(mine){
    history.replaceState(history.state, '', location.pathname + (location.search === '?write' ? '' : location.search));
    if(MW.lib()[mine.id]){ if(MW.state.id !== mine.id) MW.openScript(mine.id); else await resume(); for(let i = 0; i < 40 && !S; i++) await new Promise(ok => setTimeout(ok, 50)); show(); return; }
    await dropChanges(mine.id); flag(mine.id, false);
  }
  if(S) pause();
  const {saved: me} = await newIdentity();
  S = session({id: '', v: VERSION, role: 'guest', key: m.key, host: m.host, me, notes: true, partner: null}, {hostMark: m.host, asked: false});
  card('join'); connect();
}
async function ask(name){
  const s = S; if(!s) return; localStorage.setItem(NAME, name); s.asked = true;
  if(s.hostPeer && s.peers.has(s.hostPeer)) s.link.send(s.hostPeer, 'ask', {name, v: VERSION});
  else { clearTimeout(s.slow); s.slow = setTimeout(() => { if(S === s && !s.peer) card(s.failed ? 'failed' : 'away'); }, 12000); }
  card('asked');
}

/* ---------- the two heads ---------- */
const HEADS = {"L":"M39.89 0.00 C44.15 0.09 48.76 0.27 52.66 1.06 C56.56 1.86 60.28 3.10 63.30 4.79 C66.31 6.47 68.79 8.78 70.74 11.17 C72.70 13.56 73.94 16.40 75.00 19.15 C76.06 21.90 76.56 24.82 77.13 27.66 C77.70 30.50 78.12 33.78 78.40 36.17 C78.69 38.56 78.42 40.34 78.83 42.02 C79.24 43.71 79.98 44.86 80.85 46.28 C81.72 47.70 83.01 49.20 84.04 50.53 C85.07 51.86 86.45 53.24 87.02 54.26 C87.59 55.27 87.68 55.89 87.45 56.60 C87.22 57.30 86.47 57.98 85.64 58.51 C84.80 59.04 83.00 59.11 82.45 59.79 C81.90 60.46 82.29 61.70 82.34 62.55 C82.39 63.40 82.96 64.11 82.77 64.89 C82.57 65.67 81.35 66.49 81.17 67.23 C80.99 67.98 81.84 68.65 81.70 69.36 C81.56 70.07 80.80 70.85 80.32 71.49 C79.84 72.13 78.97 72.34 78.83 73.19 C78.69 74.04 79.49 75.41 79.47 76.60 C79.45 77.78 79.29 79.22 78.72 80.32 C78.16 81.42 77.57 82.30 76.06 83.19 C74.56 84.08 71.99 84.96 69.68 85.64 C67.38 86.31 64.01 86.26 62.23 87.23 C60.46 88.21 59.82 89.36 59.04 91.49 C58.26 93.62 57.80 98.58 57.55 100.00 L11.17 100.00 C11.31 97.87 12.23 91.49 12.02 87.23 C11.81 82.98 11.06 78.90 9.89 74.47 C8.72 70.04 6.42 65.60 5.00 60.64 C3.58 55.67 2.09 49.65 1.38 44.68 C0.67 39.72 0.44 35.28 0.74 30.85 C1.05 26.42 1.81 21.81 3.19 18.09 C4.57 14.36 6.65 11.08 9.04 8.51 C11.44 5.94 14.54 3.99 17.55 2.66 C20.57 1.33 23.40 0.98 27.13 0.53 C30.85 0.09 35.64 -0.09 39.89 0.00 Z","R":"M161.00 0.00 C156.74 0.09 152.13 0.27 148.23 1.06 C144.33 1.86 140.61 3.10 137.60 4.79 C134.58 6.47 132.10 8.78 130.15 11.17 C128.20 13.56 126.96 16.40 125.89 19.15 C124.83 21.90 124.33 24.82 123.77 27.66 C123.20 30.50 122.77 33.78 122.49 36.17 C122.21 38.56 122.47 40.34 122.06 42.02 C121.66 43.71 120.91 44.86 120.04 46.28 C119.17 47.70 117.88 49.20 116.85 50.53 C115.82 51.86 114.44 53.24 113.87 54.26 C113.30 55.27 113.22 55.89 113.45 56.60 C113.68 57.30 114.42 57.98 115.26 58.51 C116.09 59.04 117.90 59.11 118.45 59.79 C119.00 60.46 118.61 61.70 118.55 62.55 C118.50 63.40 117.93 64.11 118.13 64.89 C118.32 65.67 119.55 66.49 119.72 67.23 C119.90 67.98 119.05 68.65 119.19 69.36 C119.33 70.07 120.10 70.85 120.57 71.49 C121.05 72.13 121.92 72.34 122.06 73.19 C122.21 74.04 121.41 75.41 121.43 76.60 C121.44 77.78 121.60 79.22 122.17 80.32 C122.74 81.42 123.32 82.30 124.83 83.19 C126.34 84.08 128.91 84.96 131.21 85.64 C133.52 86.31 136.89 86.26 138.66 87.23 C140.43 88.21 141.07 89.36 141.85 91.49 C142.63 93.62 143.09 98.58 143.34 100.00 L189.72 100.00 C189.58 97.87 188.66 91.49 188.87 87.23 C189.09 82.98 189.83 78.90 191.00 74.47 C192.17 70.04 194.48 65.60 195.89 60.64 C197.31 55.67 198.80 49.65 199.51 44.68 C200.22 39.72 200.45 35.28 200.15 30.85 C199.85 26.42 199.09 21.81 197.70 18.09 C196.32 14.36 194.24 11.08 191.85 8.51 C189.46 5.94 186.35 3.99 183.34 2.66 C180.33 1.33 177.49 0.98 173.77 0.53 C170.04 0.09 165.26 -0.09 161.00 0.00 Z","W":200.89,"H":100,"mL":[39.89,34.04],"mR":[161.0,34.04]};
let count = 0; const still = matchMedia('(prefers-reduced-motion:reduce)');
/* the moving light: wait sits in your head, ask and here cross over and back */
function light(state){
  const g = 'tw' + ++count, [lx, ly] = HEADS.mL, [rx, ry] = HEADS.mR, W = HEADS.W;
  const path = `M${lx} ${ly}Q${W / 2} ${ly - 10} ${rx} ${ry}`, at = state === 'wait' || (still.matches && state === 'ask') ? [lx, ly] : [0, 0];
  const go = state === 'wait' || still.matches ? '' : `<animateMotion path="${path}" dur="8s" keyPoints="0;0;1;1;0" keyTimes="0;.2;.5;.7;1" calcMode="spline" keySplines="0 0 1 1;.45 0 .55 1;0 0 1 1;.45 0 .55 1" repeatCount="indefinite"/>`;
  const p = go ? '' : ` transform="translate(${state === 'here' ? rx : at[0]} ${at[1] || ly})"`;
  const t = document.createElement('template');
  t.innerHTML = `<svg viewBox="-2 -2 ${W + 4} 104"><defs><radialGradient id="${g}"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><filter id="${g}h" x="-2" y="-2" width="5" height="5"><feGaussianBlur stdDeviation="4"/></filter></defs><g class="slide"><g${p}>${go}<circle class="halo" r="9" filter="url(#${g}h)"/><circle r="17" fill="url(#${g})" opacity=".75"/><circle r="3.4" fill="#fff"/></g></g></svg>`;
  return t.content.firstChild;
}
/* One head splits into two, the second an outline; when your partner arrives its ink fills in.
   Drawn like the logo: every point knows how far it is from the edge, and those distances are blended. */
function edges(path, w, h, k){
  const c = document.createElement('canvas'), x = c.getContext('2d', {willReadFrequently: true}); c.width = w; c.height = h; x.setTransform(k, 0, 0, k, 2 * k, 2 * k); x.fill(new Path2D(path)); const a = x.getImageData(0, 0, w, h).data;
  const line = (f, n) => { const d = new Float32Array(n), v = [0], z = [-1e9, 1e9]; let j = 0;
    for(let q = 1; q < n; q++){ let s; while((s = (f[q] + q * q - f[v[j]] - v[j] * v[j]) / (2 * q - 2 * v[j])) <= z[j]) j--; v[++j] = q; z[j] = s; z[j + 1] = 1e9; }
    for(let q = 0, i = 0; q < n; q++){ while(z[i + 1] < q) i++; d[q] = (q - v[i]) ** 2 + f[v[i]]; } return d; };
  const far = inside => { const g = new Float32Array(w * h); for(let i = 0; i < g.length; i++) g[i] = (a[i * 4 + 3] > 127) === inside ? 0 : 1e6;
    for(let i = 0; i < w; i++){ const col = new Float32Array(h); for(let y = 0; y < h; y++) col[y] = g[y * w + i]; line(col, h).forEach((v, y) => { g[y * w + i] = v; }); }
    for(let y = 0; y < h; y++) g.set(line(g.slice(y * w, y * w + w), w), y * w); return g; };
  const o = far(true), n = far(false); return o.map((v, i) => (Math.sqrt(n[i]) - Math.sqrt(v) + (v ? .5 : -.5)) / k);
}
const ease = u => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); }, MID = 56.4, APART = 52;
function makeHeads(css, thin, isDark, ink, dim){ // css: width to draw at; thin: outline in drawing units; dim: on a dark desk, the color once you are both here
  const e = el('span', 'tw-heads'), c = el('canvas'), k = css * 2 / (HEADS.W + 4), w = c.width = Math.round((HEADS.W + 4) * k), h = c.height = Math.round(104 * k), x = c.getContext('2d');
  e.setAttribute('aria-hidden', 'true'); e.append(c); let L, R, raf = 0, lamp = null, now = {split: 1, fill: 0}, state = '';
  const pick = (D, i, y) => { if(i < 0 || i >= w - 1) return -40; const f = i | 0, t = i - f; return D[y * w + f] * (1 - t) + D[y * w + f + 1] * t; };
  function draw(){
    L ||= edges(HEADS.L, w, h, k); R ||= edges(HEADS.R, w, h, k);
    const im = x.createImageData(w, h), d = im.data, s = ease(now.split), turn = ease(now.split * 1.25 - .12), hollow = ease(now.split * 1.6 - .6) * (1 - ease(now.fill)), lit = dim ? ease(now.fill) : 0, drk = isDark(), edge = thin * (drk ? .8 : 1);
    e.classList.toggle('dark', drk); x.fillStyle = drk ? '#f2f1ee' : ink || getComputedStyle(e).color; x.fillRect(0, 0, 1, 1); const [r, g, b] = x.getImageData(0, 0, 1, 1).data;
    for(let y = 0; y < h; y++) for(let i = 0; i < w; i++){
      const l = pick(L, i - (1 - s) * MID * k, y), ra = pick(L, i - (MID + s * APART) * k, y), rb = pick(R, i + (1 - s) * APART * k, y), whole = ra + (rb - ra) * turn;
      const second = hollow > 0 ? Math.min(whole, edge + (1 - hollow) * 45 - whole) : whole, v = Math.max(l, second) * k, j = (y * w + i) * 4;
      if(!drk){ if(v > -1){ d[j] = r; d[j + 1] = g; d[j + 2] = b; d[j + 3] = v > 1 ? 255 : (v + 1) * 127.5; } continue; }
      const u = Math.max(l, whole), ring = Math.max(0, Math.min(1, (Math.min(u, edge - u) * k + 1) / 2)) * (l < whole ? 1 - hollow * .45 : 1), body = Math.max(0, Math.min(1, (v + 1) / 2)), all = ring + body * (1 - ring);
      if(all > 0){ const mix = (one, two, both) => { const v = (one * ring + two * body * (1 - ring)) / all; return lit ? v + (both - v) * lit : v; };
        d[j] = mix(r, 16, dim?.[0]); d[j + 1] = mix(g, 18, dim?.[1]); d[j + 2] = mix(b, 23, dim?.[2]); d[j + 3] = all * 255; }
    }
    x.putImageData(im, 0, 0); lamp?.querySelector('.slide').setAttribute('transform', `translate(${((1 - s) * MID).toFixed(2)} 0)`);
  }
  function to(split, fill, next, slowly){
    if(next !== state || !lamp){ const old = lamp; lamp = light(next); old ? old.replaceWith(lamp) : e.append(lamp); state = next; }
    cancelAnimationFrame(raf); if(!slowly || still.matches || document.hidden){ now = {split, fill}; draw(); return; }
    let last = 0; const move = (a, b, by) => a < b ? Math.min(b, a + by) : Math.max(b, a - by);
    const step = t => { if(last){ const by = Math.min(50, t - last); now.split = move(now.split, split, by / 2100); now.fill = move(now.fill, fill, by / 1900); } last = t; draw(); if(now.split !== split || now.fill !== fill) raf = requestAnimationFrame(step); };
    draw(); raf = requestAnimationFrame(step);
  }
  return {el: e, to, draw, stop: () => cancelAnimationFrame(raf)};
}
const button = el('button'), line = el('span', 'sep'); button.id = 'tw-button'; button.type = 'button'; button.hidden = line.hidden = true; line.id = 'tw-line';
($('#film-name') || $('#docName')).before(button, line); button.onclick = () => show(button);
const small = makeHeads(96, 3, () => !body.classList.contains('paper'), null, [116, 115, 111]);
let shown = '', wasDark = null;
new MutationObserver(() => { const d = !body.classList.contains('paper'); if(d !== wasDark && shown){ wasDark = d; small.draw(); } }).observe(body, {attributes: true, attributeFilter: ['class', 'style']});
// a new link: the header opens a space, then the heads fade up in it
function easeIn(){
  if(still.matches) return;
  [button, line].forEach(e => {
    const c = getComputedStyle(e), size = {width: c.width, marginLeft: c.marginLeft, marginRight: c.marginRight, paddingLeft: c.paddingLeft, paddingRight: c.paddingRight}; if(c.display === 'none') return;
    const none = Object.fromEntries(Object.keys(size).map(k => [k, '0px']));
    e.animate([{...none, overflow: 'hidden'}, {...size, overflow: 'hidden'}], {duration: 2600, easing: 'cubic-bezier(.45,0,.2,1)'});
    e.animate([{opacity: 0}, {opacity: 1}], {duration: 3600, delay: 1200, easing: 'ease-in-out', fill: 'backwards'});
  });
}
function status(slowly){
  const now = !S?.doc ? '' : live() ? 'here' : 'wait';
  body.classList.toggle('tw-two', now === 'here');
  const word = $('.toolbar-wordmark'); if(word) word.setAttribute('aria-label', now === 'here' ? '2 Movie Writers' : 'Movie Writer');
  button.hidden = line.hidden = !now;
  if(now && now !== shown){ if(small.el.parentNode !== button) button.replaceChildren(small.el); button.title = now === 'here' ? 'Writing with ' + who() : 'Waiting for ' + who(); button.setAttribute('aria-label', button.title); }
  if(now && now !== shown) small.to(1, now === 'here' ? 1 : 0, now, !!shown);
  const moved = now !== shown, grow = slowly === true && now && !shown; shown = now; MW.maker?.logo?.(); const beside = button.parentNode.matches('.brand'); if(moved && beside) small.to(1, 1, now); if(moved) dispatchEvent(new Event('resize')); // the title makes room for them
  if(grow && !beside) requestAnimationFrame(easeIn); // after the title has measured, so it never runs under the tabs
}

/* ---------- the card ---------- */
let open = '', box = null, faces = null, from = null, titleWas = '';
const dark = () => MW.appearanceMode() !== 'light';
function center(){
  if(!box) return; const r = innerWidth > 600 && !body.matches('.board-open,.ins-dash-on') && $('#dock').getBoundingClientRect();
  box.style.left = (r && r.width ? r.left + r.width / 2 : innerWidth / 2) + 'px';
}
addEventListener('resize', center);
function shut(){
  if(!box) return; const b = box; box = null; open = ''; faces.stop(); if(titleWas){ document.title = titleWas; titleWas = ''; }
  // give the keyboard back at once, then shrink
  const inside = b.contains(document.activeElement), modal = b.matches(':modal'); if(modal){ b.close(); b.setAttribute('open', ''); }
  if(inside && innerWidth > 600 && !body.matches('.board-open,.ins-dash-on')) MW.ed.focus({preventScroll: true});
  b.inert = true; const end = () => b.remove();
  if(still.matches || document.hidden) end(); else b.animate([{opacity: 1, transform: 'translate(-50%,-50%)'}, {opacity: 0, transform: start(b, .7)}], {duration: 260, easing: 'cubic-bezier(.4,0,.8,.4)'}).onfinish = end;
}
function start(b, size){ // grows out of what was clicked
  const r = from?.isConnected && from.getBoundingClientRect(); if(!r?.width) return 'translate(-50%,-50%) scale(.96)';
  return `translate(calc(-50% + ${r.left + r.width / 2 - parseFloat(b.style.left)}px),calc(-50% + ${r.top + r.height / 2 - innerHeight / 2}px)) scale(${1 - size})`;
}
function show(origin){ from = origin || null; const s = S; card(!s ? 'start' : s.record.role === 'guest' && !s.doc ? (s.asked ? 'asked' : 'join') : s.asking ? 'ask' : s.record.partner ? 'here' : 'link'); }
export {show};

const big = t => el('p', 'big', t), dim = t => el('p', 'dim', t), sub = t => { const p = el('p', 'dim sub', t); p.hidden = !t; return p; };
const film = () => MW.state.name || 'Untitled';
const btn = (text, fn, main) => { const b = el('button', 'tw-b' + (main ? ' main' : ''), text); b.type = 'button'; b.onclick = fn; return b; };
const quiet = (text, fn) => { const b = btn(text, fn); b.classList.add('quiet'); return b; };
const row = (...b) => { const d = el('div', 'tw-row'); d.append(...b); return d; };
function field(value, label, action, ro){
  const f = el('form', 'tw-field'), i = el('input'); i.value = value; i.setAttribute('aria-label', label); i.placeholder = ro ? '' : label; i.readOnly = !!ro; if(!ro){ i.maxLength = 40; i.autocomplete = 'given-name'; } i.spellcheck = false;
  const b = el('button', 'tw-b main', action[0]); f.append(i, b); f.onsubmit = e => { e.preventDefault(); action[1](i, b); }; return f;
}
// the code, large; an older long link keeps its field
const linkField = () => field(linkOf(S.record).replace(/^https?:\/\//, ''), 'Link', ['Copy link', (i, b) => copyLink(b)], true);
function code(){
  if(S.record.key.length !== 12) return [linkField()];
  const d = el('div', 'tw-code'); d.setAttribute('role', 'img'); d.setAttribute('aria-label', 'Code ' + [...S.record.key].join(' ')); d.append(...S.record.key.match(/.{4}/g).map(t => el('span', '', t)));
  const b = btn('Copy link', () => copyLink(b), true); b.classList.add('wide'); return [d, b];
}
async function copyLink(b){
  const text = inviteOf(S.record); let ok = true;
  if(MW.NATIVE) toMac({type: 'copy', text}); else try { await navigator.clipboard.writeText(text); } catch { const c = box?.querySelector('.tw-code'); if(c){ c.nextSibling.remove(); c.replaceWith(linkField()); b = box.querySelector('.tw-field button'); } const i = box?.querySelector('input[readonly]'); i?.select(); ok = !!i && document.execCommand('copy'); }
  if(b) b.textContent = ok ? 'Link copied' : 'Copy it by hand'; return ok;
}
const VIEWS = { // where the heads stand, then what is under them
  start(){
    let notes = false; const l = el('label', 'tw-check'), c = el('input'); c.type = 'checkbox'; c.onchange = () => { notes = c.checked; }; l.append(c, 'Include my drafts and notes');
    const go = async (i, b) => {
      const name = cleanName(i.value); if(!name){ i.focus(); return; } localStorage.setItem(NAME, name); b.disabled = true; b.textContent = 'Making the link';
      // Safari only lets a page copy during the click itself, so hand it the link as a promise
      const made = host(notes), text = made.then(r => new Blob([inviteOf(r)], {type: 'text/plain'})); text.catch(() => {});
      let copied = MW.NATIVE; if(!copied) try { await navigator.clipboard.write([new ClipboardItem({'text/plain': text})]); copied = true; } catch {}
      try { await made; } catch(e){ console.warn('Write Together', e); shut(); MW.toast('Write Together could not start. Your script is safe on this computer.', 5000); return; }
      if(MW.NATIVE) toMac({type: 'copy', text: inviteOf(S.record)}); else if(!copied) try { await navigator.clipboard.writeText(inviteOf(S.record)); copied = true; } catch {}
      card('link'); if(copied) box.querySelector('.tw-b.main').textContent = 'Link copied';
    };
    return ['one', big('Write together'), field(myName(), 'Your name', ['Copy invite link', go]), l, quiet('I have an invite', () => card('paste')), dim('encrypted.')];
  },
  paste(){
    const f = field('', 'Paste the invite', ['Join', i => { const t = i.value.trim(); if(t) join(inviteIn(t)); else i.focus(); }]), i = f.firstChild; i.removeAttribute('maxlength'); i.autocomplete = 'off';
    return ['wait', big('Join a script'), f];
  },
  link: () => ['wait', big('Send the link, keep this open'), ...code(), quiet('Cancel invite', leave)],
  ask: () => ['ask', big(S.asking.name + ' wants to write with you'), sub(film() + (S.record.notes ? ', with your drafts and notes' : '')), row(btn('Not now', () => { const p = S?.asking; if(p){ S.asking = null; S.turned.set(p.user, (S.turned.get(p.user) || 0) + 1); S.link.send(p.id, 'no'); } shut(); }), btn('Let in', letIn, true))],
  join: () => ['wait', big(S.hostName ? S.hostName + ' invited you' : 'You’re invited'), sub(S.title || ''), field(myName(), 'Your name', ['Ask to join', i => { const n = cleanName(i.value); n ? ask(n) : i.focus(); }])],
  asked: () => ['ask', big('Asking ' + (S.hostName || 'your partner') + ' to let you in'), dim('Keep this open.'), quiet('Cancel', cancel)],
  away: () => ['wait', big('Your partner isn’t here yet'), dim('Ask them to open the script in Movie Writer. You’ll connect by yourself when they do.'), row(btn('Try again', again, true))],
  no: () => ['wait', big('Not right now'), dim('Your partner didn’t let you in. You can ask again.'), row(btn('Ask again', () => ask(myName()), true))],
  full: () => ['here', big('Two people are already writing this script'), row(btn('Close', cancel, true))],
  old: () => ['wait', big('One of you has an older Movie Writer'), ...MW.NATIVE ? [dim('Choose Check for Updates in the app. On the website, reload the page. Then open the link again.'), row(btn('Close', shut, true))] : [dim('Reload the page on both computers, then open the link again.'), row(btn('Reload', () => location.reload(), true))]],
  bad: () => ['wait', big('This link is incomplete'), dim('Ask your partner to copy it again.'), row(btn('Close', shut, true))],
  failed: () => ['wait', big('Couldn’t connect'), dim(S.failed === 'relay-failed' ? 'Movie Writer can’t get online. Check your connection. Your script is safe on this computer.' : 'One of your networks blocks direct connections. Try home Wi-Fi or a phone hotspot. Your script is safe on this computer.'), row(btn('Try again', again, true))],
  here: () => live() ? ['here', big('You’re writing with ' + who()), sub(film()), row(btn('Leave', leave), btn('Keep writing', shut, true))]
    : ['wait', big(who() + ' isn’t here right now'), dim('Keep writing. You’ll catch up when you both have the script open.'), row(btn('Leave', leave), S.record.role === 'host' ? btn('Copy link', e => copyLink(e.target)) : '', btn('Keep writing', shut, true))]
};
function cancel(){ const s = S; S = null; if(s) finish(s); shut(); }
function again(){ S.failed = ''; card(S.record.role === 'host' ? (S.record.partner ? 'here' : 'link') : 'asked'); const s = S; reconnect(); if(s.record.role === 'guest' && !s.doc){ clearTimeout(s.slow); s.slow = setTimeout(() => { if(S === s && !s.peer) card(s.failed ? 'failed' : 'away'); }, 15000); } }
function card(name){
  const calmly = name === 'ask' || (name === 'here' && !open), had = box; // never takes the keyboard from someone typing
  // the invitation is redrawn when the host's name arrives: only its title changes, so a name being typed stays
  if(name === 'join' && open === 'join' && box){ const [, a, b] = VIEWS.join(); box.querySelector('.big').replaceWith(a); box.querySelector('.sub').replaceWith(b); return; }
  const [state, ...parts] = VIEWS[name]();
  if(name === 'ask' && MW.NATIVE) toMac({type: 'attention'}); // the Dock icon bounces once if you are in another app
  if(name === 'ask' && document.hidden && !titleWas){ titleWas = document.title; document.title = S.asking.name + ' wants to write'; }
  const inner = el('div', 'tw-in'), x = el('button', 'tw-x'), tall = had?.offsetHeight; if(!had) faces = makeHeads(190, 1.3, dark, '#161616');
  x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.onclick = out; inner.append(faces.el, ...parts); if(name !== 'ask') inner.append(x);
  if(!had){
    box = document.createElement('dialog'); box.className = 'tw-card'; box.setAttribute('aria-label', 'Write Together'); body.append(box);
    box.oncancel = e => { e.preventDefault(); out(); }; box.onclick = e => { if(e.target === box) out(); };
  }
  box.classList.toggle('dark', dark()); box.replaceChildren(inner); center();
  faces.to(state === 'one' ? 0 : 1, state === 'here' ? 1 : 0, state === 'one' ? 'wait' : state, !!had);
  if(had && !still.matches && box.offsetHeight !== tall) box.animate([{height: tall + 'px', overflow: 'hidden'}, {height: box.offsetHeight + 'px', overflow: 'hidden'}], {duration: 520, easing: 'cubic-bezier(.4,0,.2,1)'});
  if(!had){
    calmly ? box.setAttribute('open', '') : box.showModal();
    if(!still.matches) { box.animate([{opacity: 0, transform: start(box, .92)}, {opacity: 1, offset: .35}, {opacity: 1, transform: 'translate(-50%,-50%)'}], {duration: from ? 950 : 420, easing: 'cubic-bezier(.22,.8,.24,1)'}); }
  }
  if(!still.matches) [...inner.children].forEach((c, i) => (!had || c !== faces.el) && c.animate([{opacity: 0}, {opacity: 1}], {duration: 380, delay: had ? 0 : (from ? 300 : 60) + i * 60, fill: 'backwards'}));
  open = name;
  if(!calmly){ const f = inner.querySelector('input:not([type=checkbox]):not([readonly])') || inner.querySelector('.main') || inner.querySelector('button'); if(f?.matches('input') && f.value) (inner.querySelector('.main') || f).focus({preventScroll: true}); else f?.focus({preventScroll: true}); }
}
function out(){ if(open === 'ask') return; if(S && S.record.role === 'guest' && !S.doc) cancel(); else shut(); }
export {resume};
