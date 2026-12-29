/* The welcome card, on the website until there is a script of your own. It asks what you came to do, and its logo
   works like the one in the corner: click it and it changes side. Choose how to start and the logo glides to its place. */
(() => {
  const MW = window.MW, card = document.getElementById('welcome-card'), logo = document.getElementById('welcome-logo');
  if (!MW || !card) return;
  const NAME = {writer:'Movie Writer', maker:'Movie Maker', actor:'Movie Actor'}, still = matchMedia('(prefers-reduced-motion:reduce)');
  const jobs = [...card.querySelectorAll('.jobs button')], buttons = Object.fromEntries([...card.querySelectorAll('footer button')].map(b => [b.value, b]));
  const here = () => jobs.filter(b => getComputedStyle(b).display !== 'none').map(b => b.dataset.side); // a small window has no Movie Maker
  const after = () => { const s = here(); return s[(s.indexOf(side) + 1) % s.length]; };
  let side = 'writer', mark = null, waiting = null;
  const morph = () => mark ||= MW.logoMorph?.(logo, logo.firstElementChild, MW.logoFile, true);

  function choose(next){
    side = next;
    jobs.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.side === side)));
    logo.setAttribute('aria-label', NAME[side]); logo.title = 'Switch to ' + NAME[after()];
    buttons.blank.hidden = side !== 'writer'; buttons.import.classList.toggle('primary', side !== 'writer');
    const m = morph(), go = () => { if (side !== next) return; logo.dataset.side = side; m?.go(side); };
    m ? m.ready().then(go) : go();
  }
  function greet(){
    if (MW.NATIVE || card.open || !MW.state.id || /^#(write=|sides=|[a-z2-9]{4}-)/i.test(location.hash)) return;
    if (Object.values(MW.lib()).some(doc => doc.source !== movieWriterDemo.source && (doc.blocks || []).some(block => (block.x || '').trim()))) return;
    if (matchMedia('(max-width:600px)').matches) document.activeElement?.blur(); // closing the card hands focus back, and on a phone that raises the keyboard
    logo.title = 'Switch to ' + NAME[after()];
    card.showModal();
  }
  const enter = to => { if (to === 'maker') MW.maker.enter(); if (to === 'actor') MW.actor.enter(); };
  // from: where the card's logo was. It travels from there to the corner, over whatever opened.
  function glide(from, to){
    const real = document.getElementById('side-switch'), end = real.getBoundingClientRect();
    if (!end.width || still.matches || document.hidden || (to === 'maker') !== MW.maker.on || (to === 'actor') !== MW.actor.on) return;
    const g = document.createElement('div'), at = (r, k) => `translate(${r.left}px,${r.top}px) scale(${k})`;
    g.className = 'logo-glide'; g.dataset.side = to; g.setAttribute('aria-hidden', 'true'); g.append(document.createElement('span')); document.body.append(g);
    real.style.opacity = 0; MW.maker.logoRest();
    const done = () => { g.remove(); real.style.opacity = ''; };
    const move = g.animate([{transform:at(from, from.height / 32)}, {transform:at(end, end.width / real.offsetWidth)}], {duration:1000, easing:'cubic-bezier(.5,0,.15,1)', fill:'forwards'});
    move.onfinish = move.oncancel = done; setTimeout(done, 2500);
  }
  function start(open){
    const from = logo.getBoundingClientRect(); card.close(); open(); enter(side); glide(from, side);
  }
  logo.onclick = () => choose(after());
  jobs.forEach(b => { b.onclick = () => choose(b.dataset.side); });
  buttons.sample.onclick = () => start(() => MW.showSample());
  buttons.blank.onclick = () => start(() => { MW.insights.close(); MW.startWriting(); });
  buttons.import.onclick = () => MW.ACTIONS.import();
  document.getElementById('fileIn').addEventListener('change', event => {
    if (!card.open || !event.target.files.length) return;
    waiting = {side, from:logo.getBoundingClientRect(), at:Date.now()}; card.close();
  }, true);
  MW.on('load', () => { // the script chosen on the card is here: open it on the side they picked
    if (!waiting) return; const w = waiting, ago = Date.now() - w.at; waiting = null; if (ago > 120000) return;
    setTimeout(() => { enter(w.side); if (ago < 1200) glide(w.from, w.side); });
  });
  card.addEventListener('click', event => {
    const box = card.getBoundingClientRect(), out = event.target === card && (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom);
    if (out || event.target.closest('.dismiss')) card.close();
  });
  MW.on('document-ready', greet); // opened with the first page, so nothing moves once the app shows
  addEventListener('DOMContentLoaded', () => { if (card.open) morph(); });
})();
