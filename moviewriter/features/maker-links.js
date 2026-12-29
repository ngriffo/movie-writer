/* Movie Maker as links: a call sheet, the one-line schedule, a shot list or the day out of days, copied beside PDF.
   Everything is inside the link (link-code.js); links.js draws it on the phone that opens it. */
window.MW && (window.MW.makerLinks = K => {
  const MW = window.MW, L = window.MWLink, {calls, shots, read, plan, dood, title, told, place, tone, f8, TIME, plural} = K;
  const PAGE = {call:'call', line:'schedule', shots:'shots', shotsall:'shots', days:'days'};
  const film = () => { let h = 5381; for (const c of String(MW.state.id)) h = h * 33 + c.charCodeAt(0) | 0; return (h >>> 0).toString(36); }; // tells one script from another, and nothing about it
  function line(D, B){
    const who = [], n = k => { let i = who.indexOf(k); if (i < 0) i = who.push(k) - 1; return i; };
    const days = B.days.map((d, i) => [i + 1, d.date, d.call, d.scenes.map(s => [s.label, s.ie, s.home.name, TIME[s.dn] || '', s.people.map(n), f8(s.e8), told(s, 'line'), place(s), tone(s)])]).filter(d => d[3].length);
    return {id:'', days, who:who.map(title)};
  }
  function days(D, B){ const O = dood(D, B); return {id:'', days:O.days.map(d => [d.n, d.date]), rows:O.rows.filter(r => r.total).map(r => [r.name, r.cells.map(c => c?.t || ''), r.work, r.hold])}; }
  async function make(kind){
    const D = read(), B = plan(D), p = kind === 'call' ? calls.data(D, B) : kind === 'line' ? line(D, B) : kind === 'days' ? days(D, B) : shots.data(D, B, kind === 'shotsall');
    if (p.groups ? !p.groups.length : p.rows ? !p.rows.length : p.items ? !p.items.length : !p.days.length) throw Error(p.groups ? 'No shots yet' : p.rows ? 'No cast yet' : 'No scenes scheduled yet');
    const t = await L.pack([1, PAGE[kind], {...p, film:film(), title:MW.state.name || 'Untitled', t:Math.floor(Date.now() / 1000)}]);
    if (t.length > L.MOST) throw Error('That is too much for one link. Send the PDF instead');
    return L.SITE + '/' + PAGE[kind] + '#' + t;
  }
  async function copy(kind){
    let why = ''; const url = make(kind).catch(e => { why = e.message; throw e; });
    try {
      if (MW.NATIVE) window.webkit.messageHandlers.mw.postMessage({type:'copy', text:await url});
      else await navigator.clipboard.write([new ClipboardItem({'text/plain':url.then(t => new Blob([t], {type:'text/plain'}))})]); // Safari only allows it when asked at the click, before the link is ready
      const bad = kind === 'call' ? calls.check() : 0; MW.toast('Link copied' + (bad ? ' · ' + plural(bad, 'warning') + ' on this day' : ''), bad ? 6000 : 3500);
    } catch (e){ await url.catch(() => {}); if (!why) console.error(e); MW.toast(why || 'Could not copy the link. Send the PDF instead', 6000); }
  }
  return {copy, make};
});
