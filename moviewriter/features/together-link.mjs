/* Write Together: the connection. The only file that knows how two computers reach each other.
   To change the method later, keep openLink() and what it returns.
   Now: Trystero (MIT). Public Nostr relays pass a locked introduction, then everything goes straight between the two computers. */
import {joinRoom, createUserIdentity, exportUserIdentity, importUserIdentity} from '../vendor/together/together.mjs';

// These only tell a computer its own internet address. They never see names or scripts.
const ADDRESS_BOOK = [{urls: ['stun:stun.l.google.com:19302', 'stun:stun.nextcloud.com:3478']}];

export async function newIdentity(){
  const saved = exportUserIdentity(await createUserIdentity());
  return {saved, user: (await importUserIdentity(saved)).userId};
}

// the short code is stretched into a long key; doing that slowly makes guessing codes hopeless
async function stretch(key){
  if(key.length !== 12) return key;
  const text = t => new TextEncoder().encode(t), base = await crypto.subtle.importKey('raw', text(key), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: text('movie-writer/write-together'), iterations: 600000}, base, 384);
  return Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, '0')).join('');
}

/* on: {peer({id, user}), gone(id), message(peer, kind, data), trouble(code)} */
export async function openLink(key, saved, on){
  const identity = await importUserIdentity(saved); key = await stretch(key);
  const room = joinRoom({
    appId: 'movie-writer.vercel.app/write', password: key.slice(16), identity,
    rtcConfig: {iceServers: ADDRESS_BOOK}, relayConfig: {warnOnRelayFailure: false, redundancy: 8}, maxReceiveBytes: 64 * 1024 * 1024
  }, key.slice(0, 16));
  let open = true;
  const pipe = room.makeAction('mw');
  pipe.onMessage((data, c) => { if(open && c.metadata) on.message({id: c.peerId, user: c.userId}, String(c.metadata.k), data); });
  room.onPeerJoin(({peerId, userId}) => { if(open) on.peer({id: peerId, user: userId}); });
  room.onPeerLeave(({peerId}) => { if(open) on.gone(peerId); });
  room.onError(e => { if(open) on.trouble(e.code || ''); });
  return {
    send: (to, kind, data = {}) => open ? pipe.send(data, {target: to, metadata: {k: kind}}).catch(() => {}) : Promise.resolve(),
    close(){ open = false; return Promise.resolve(room.leave()).catch(() => {}); }
  };
}
