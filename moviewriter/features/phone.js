/* Phone layout. The look is in phone.css; this adds the bottom tabs, the menu, and the typing bar. */
(() => {
const MW = window.MW, $ = s => document.querySelector(s), body = document.body;
if(!MW || MW.NATIVE) return;
const small = matchMedia('(max-width:600px)');
const el = (tag, id, text) => { const e = document.createElement(tag); e.id = id; if(tag === 'button') e.type = 'button'; if(text) e.textContent = text; return e; };

/* menu */
const menu = el('div', 'ph-menu'); menu.popover = 'auto';
const act = a => () => $('.tools [data-act=' + a + ']').click();
[['New script', () => MW.runCommand('New script')], ['My scripts…', act('library')], ['Open a file…', act('import')], ['Write Together…', () => MW.runCommand('Write Together…')], null,
 ['Save as Final Draft', () => MW.runCommand('Export Final Draft (.fdx)')], ['Print or PDF…', act('print')], null,
 ['Title page…', () => { tab.script.click(); MW.coverDesigner.open(0, 0, false); }], ['Find…', () => MW.runCommand('Find')], ['Focus', () => { tab.script.click(); MW.setOpt('focus', true); full(true); }], ['Light or dark', () => MW.chooseAppearance(body.classList.contains('paper') ? 'dark' : 'light')], ['Help', () => $('#browser-help').click()]
].forEach(x => {
  if(!x){ menu.append(document.createElement('hr')); return; }
  const b = el('button', '', x[0]); b.removeAttribute('id'); b.onclick = () => { menu.hidePopover(); x[1](); }; menu.append(b);
});
const more = el('button', 'ph-more'); more.setAttribute('aria-label', 'Menu'); more.popoverTargetElement = menu;
more.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>';
const done = el('button', 'ph-done', 'Done'); done.onclick = () => { MW.ed.blur(); typing(false); };

const addNote = el('button', 'ph-note', 'Note');
for(const t of ['pointerdown', 'mousedown']) addNote.addEventListener(t, e => e.preventDefault()); // the line keeps its caret until the note opens
addNote.onclick = () => MW.room.noteForCurrent();

/* bottom tabs */
const nav = el('nav', 'ph-nav'); nav.setAttribute('aria-label', 'Views');
const tab = {};
for(const [k, label] of [['script', 'Script'], ['scenes', 'Scenes'], ['board', 'Board'], ['insights', 'Insights'], ['actor', 'Actor']]){
  const b = tab[k] = el('button', 'ph-' + k, label);
  b.onclick = () => { if(k === 'actor'){ body.classList.remove('ph-scenes'); MW.actor?.enter(); mark(); return; } if(k !== 'scenes'){ $('#' + k + '-tab').click(); } else $('#script-tab').click(); body.classList.toggle('ph-scenes', k === 'scenes'); mark(); };
  nav.append(b);
}
// focus mode: just the script, with one button to come back
const exit = el('button', 'ph-exit'); exit.setAttribute('aria-label', 'Leave Focus');
exit.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
exit.onpointerdown = e => e.preventDefault(); // a keyboard that is up stays up
exit.onclick = () => { MW.setOpt('focus', false); full(false); };
// Focus takes the whole screen, address bar included, where the phone allows it (Android does, iPhones do not)
function full(on){
  const page = document.documentElement;
  if(on){ if(small.matches) page.requestFullscreen?.({navigationUI:'hide'})?.catch(() => {}); }
  else if(document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
// the phone's back gesture leaves full screen: leave Focus with it
document.addEventListener('fullscreenchange', () => { if(!document.fullscreenElement && small.matches && MW.state.opts.focus) MW.setOpt('focus', false); });
body.append(nav, menu, exit);
function mark(){
  const now = body.classList.contains('ph-scenes') ? 'scenes' : ['board', 'insights'].find(k => $('#' + k + '-tab').getAttribute('aria-selected') === 'true') || 'script';
  for(const k in tab) k === now ? tab[k].setAttribute('aria-current', 'page') : tab[k].removeAttribute('aria-current');
}
new MutationObserver(() => { if(['board', 'insights'].some(k => $('#' + k + '-tab').getAttribute('aria-selected') === 'true')) body.classList.remove('ph-scenes'); mark(); }).observe($('.document-tabs'), {subtree:true, attributes:true, attributeFilter:['aria-selected']});
// picking a scene goes to the script
$('#scenesPanel').addEventListener('click', e => { if(small.matches && e.target.closest('.scene-item')){ body.classList.remove('ph-scenes'); mark(); } });

// anything that goes to a line shows the script
MW.on('jump', () => { if(body.classList.contains('ph-scenes')){ body.classList.remove('ph-scenes'); mark(); } });

/* notes: one sheet, for writing a note on a line and for reading the ones that are there */
const sheet = el('div', 'ph-sheet'); sheet.hidden = true; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', 'Note'); body.append(sheet);
let noteLine = null, noteId = null, noteText = '';
const put = (tag, cls, text) => { const e = document.createElement(tag); if(tag === 'button') e.type = 'button'; e.className = cls; if(text) e.textContent = text; return e; };
const press = (text, run, cls = '') => { const b = put('button', cls, text); b.onclick = run; return b; };
function shutNote(){ document.activeElement?.blur(); sheet.hidden = true; noteLine = noteId = null; }
function quote(){ return put('div', 'ph-quote', MW.textOf(noteLine).trim() || 'Empty line'); }
function writeNote(b, note){
  noteLine = b; noteId = note?.id || null; noteText = MW.textOf(b);
  const head = put('header', ''), box = put('textarea', ''); box.value = note?.text || ''; box.setAttribute('aria-label', 'Note'); box.rows = 3;
  head.append(press('Cancel', shutNote), put('b', '', 'Note'), press('Save', () => saveNote(box.value.trim()), 'main'));
  sheet.replaceChildren(head, quote(), box); sheet.hidden = false;
  box.focus({preventScroll: true}); box.setSelectionRange(box.value.length, box.value.length);
}
function saveNote(text){
  // in Write Together the line can be replaced while the note is being written
  const b = noteLine?.isConnected ? noteLine : MW.blocks().find(x => MW.textOf(x) === noteText);
  if(!text) return shutNote();
  if(!b){ MW.toast('That line is no longer in the script'); return; }
  const all = MW.room.notesOf(b), old = all.find(n => n.id === noteId);
  MW.room.setNotes(b, old ? all.map(n => n === old ? {...n, text} : n) : [...all, {id: 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), text, ts: Date.now(), done: false}]);
  shutNote();
}
function readNotes(b){
  const all = MW.room.notesOf(b); if(!all.length) return shutNote();
  noteLine = b; noteId = null;
  const head = put('header', ''), change = to => { MW.room.setNotes(b, to); readNotes(b); };
  head.append(put('b', '', all.length > 1 ? 'Notes' : 'Note'), press('Close', shutNote, 'main'));
  sheet.replaceChildren(head, quote(), ...all.map(n => {
    const one = put('section', n.done ? 'done' : ''), row = put('footer', '');
    row.append(press('Delete', () => change(all.filter(x => x !== n))), press('Edit', () => writeNote(b, n)), press(n.done ? 'Reopen' : 'Resolve', () => change(all.map(x => x === n ? {...n, done: !n.done} : x)), 'main'));
    one.append(put('p', '', n.text), put('small', '', MW.room.ago(n.ts)), row); return one;
  }));
  sheet.hidden = false;
}
MW.phoneNote = (b, fresh) => fresh ? writeNote(b) : readNotes(b);
MW.on('load', shutNoteOnLoad);
function shutNoteOnLoad(){ sheet.hidden = true; noteLine = noteId = null; }
// reading: a tap outside puts it away. Writing: only Cancel does, so a stray tap never loses a note.
const veil = el('div', 'ph-veil'); veil.onclick = () => { if(!sheet.querySelector('textarea')) shutNote(); }; sheet.before(veil);

/* title page: a tap opens the form; scrolling past it does nothing */
for(const type of ['pointerdown', 'mousedown']) addEventListener(type, e => {
  if(!small.matches || !e.target.closest?.('#titlePage,.front-sheet')) return;
  e.stopPropagation(); if(type === 'mousedown') e.preventDefault();
}, true);
$('#desk').addEventListener('click', e => { if(small.matches && e.target.closest('#titlePage,.front-sheet')) MW.coverDesigner.open(0, 0, false); });
// big title lettering shrinks just enough for its longest word to fit, and empty lines around the words take no room.
// Written as style rules, so the title page itself is never touched.
const pen = document.createElement('canvas').getContext('2d'), fit = el('style'); document.head.append(fit);
function fitTitles(){
  if(!small.matches) return;
  const room = document.documentElement.clientWidth - 44, rules = [];
  document.querySelectorAll('#titlePage,.front-sheet').forEach((page, n) => {
    if(page.querySelector('.cover-object')) return;
    [...page.children].forEach((flow, f) => {
      if(!flow.matches('.title-flow')) return;
      const at = `body.phone #desk>:nth-child(${[...page.parentNode.children].indexOf(page) + 1})>:nth-child(${f + 1})`, lines = [...flow.children], full = lines.map(p => !!p.textContent.trim());
      if(!full.includes(true)){ if(n || f) rules.push(at + '{display:none!important}'); return; }
      lines.forEach((p, i) => {
        if(i < full.indexOf(true) || i > full.lastIndexOf(true)){ rules.push(at + `>:nth-child(${i + 1}){display:none!important}`); return; }
        let widest = 0;
        [p, ...p.querySelectorAll('span')].forEach(e => {
          const c = getComputedStyle(e), gap = parseFloat(c.letterSpacing) || 0; pen.font = `${c.fontStyle} ${c.fontWeight} ${c.fontSize} ${c.fontFamily}`;
          e.textContent.split(/\s+/).forEach(w => { widest = Math.max(widest, pen.measureText(w).width + gap * w.length); });
        });
        if(widest > room) rules.push(at + `>:nth-child(${i + 1}){zoom:${(room / widest).toFixed(3)}}`);
      });
    });
  });
  fit.textContent = '@media screen and (max-width:600px){' + rules.join('') + '}';
}
const fresh = new MutationObserver(fitTitles); fresh.observe($('#desk'), {childList: true}); fresh.observe($('#titlePage'), {childList: true}); document.fonts?.ready.then(fitTitles);
const titleDone = el('button', 'ph-title-done', 'Done');
titleDone.onclick = () => { document.activeElement?.blur(); MW.coverDesigner.hide(); };
$('#title-inspector header').append(titleDone);

// the film title shrinks to fit the bar, down to 16px (smaller and iPhones zoom the page when it is tapped)
const name = $('#docName'); let bar = 0;
function fitName(){
  if(!small.matches || !name.clientWidth) return;
  pen.font = "italic 400 24px 'Cormorant Infant'"; pen.letterSpacing = '-.36px';
  const size = Math.max(16, Math.min(24, Math.floor(24 * (name.clientWidth - 4) / pen.measureText(name.value).width * 4) / 4));
  body.style.setProperty('--ph-name', size + 'px');
}
name.addEventListener('input', fitName); MW.on('load', fitName); document.fonts?.load("italic 400 24px 'Cormorant Infant'").then(fitName);
new ResizeObserver(() => { if(bar !== name.clientWidth){ bar = name.clientWidth; fitName(); } }).observe(name);

/* reading in Focus: the page itself scrolls, because that is what makes a phone's browser shrink its address bar.
   Typing goes back to #main scrolling. The words keep their place either way, and the rest of the app goes on
   asking #main where it is, so #main answers for the page while the page is the one that moves. */
const main = $('#main'), root = document.documentElement, native = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop');
let paged = false, spot = 0;
Object.defineProperty(main, 'scrollTop', {configurable: true, get(){ return paged ? scrollY : native.get.call(main); }, set(y){ if(paged) scrollTo(0, y); else native.set.call(main, y); }});
main.getBoundingClientRect = () => paged ? new DOMRect(0, 44, root.clientWidth, innerHeight - 44) : Element.prototype.getBoundingClientRect.call(main);
function paging(){
  const c = body.classList, on = small.matches && c.contains('phone') && c.contains('focus') && !['ph-edit', 'board-open', 'ins-dash-on', 'ph-scenes'].some(k => c.contains(k));
  if(on === paged) return;
  const y = spot;
  if(on){ paged = true; root.classList.add('ph-page'); scrollTo(0, y); }
  else { scrollTo(0, 0); paged = false; root.classList.remove('ph-page', 'ph-down'); native.set.call(main, y); }
  spot = y;
}
main.addEventListener('scroll', e => { if(!paged && e.isTrusted) spot = native.get.call(main); }, {passive: true});
addEventListener('scroll', () => {
  if(!paged) return;
  const y = Math.max(0, scrollY), by = y - spot; spot = y;
  if(Math.abs(by) > 3 || y < 40) root.classList.toggle('ph-down', by > 0 && y >= 40); // the X goes and comes back with the address bar
  main.dispatchEvent(new Event('scroll'));
}, {passive: true});
new MutationObserver(paging).observe(body, {attributes: true, attributeFilter: ['class']});

/* typing: only after a tap in the script, so opening a script shows the tabs, not the typing bar */
let tapped = 0;
function typing(on){ body.classList.toggle('ph-edit', on && small.matches); paging(); if(on) keyboard(); }
MW.ed.addEventListener('pointerup', () => { tapped = Date.now(); setTimeout(() => { if(document.activeElement === MW.ed) typing(true); }, 60); });
MW.ed.addEventListener('focus', () => { if(Date.now() - tapped < 800) typing(true); });
MW.ed.addEventListener('blur', () => setTimeout(() => { if(document.activeElement !== MW.ed) typing(false); }, 150));
$('#dock').addEventListener('pointerdown', e => { if(small.matches) e.preventDefault(); });
const vv = window.visualViewport;
function keyboard(){
  if(!vv || !small.matches || vv.scale > 1.05) return; // a pinch zoom is not a keyboard
  if(document.activeElement === MW.ed){
    if(document.documentElement.clientHeight - vv.height > 150) { body.classList.add('ph-edit'); paging(); } // also when the keyboard came up without a tap
    if(scrollY && !paged) scrollTo(0, 0); // iPhones slide the whole page up; the script scrolls by itself, so the page stays put
  }
  body.style.setProperty('--ph-kb', Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)) + 'px');
  body.style.setProperty('--ph-shift', Math.max(0, Math.round(vv.offsetTop)) + 'px'); // iPhones slide the page up under the keyboard
  // keep the line being written above the keyboard
  const b = body.classList.contains('ph-edit') && document.querySelector('#editor .b.active');
  if(b){ const m = $('#main'), r = b.getBoundingClientRect(), mr = m.getBoundingClientRect(); if(r.bottom > mr.bottom - 12) m.scrollTop += Math.min(r.bottom - mr.bottom + 40, r.top - mr.top - 20); }
}
if(vv){ vv.addEventListener('resize', keyboard); vv.addEventListener('scroll', keyboard); }

function layout(){
  const on = small.matches;
  body.classList.toggle('phone', on);
  if(on){
    $('.hud.top').append(addNote, done, more);
    body.style.setProperty('--ph-zoom', (document.documentElement.clientWidth / 816).toFixed(4));
    if(body.classList.contains('writing-pages')) $('.writing-view [data-pages=false]').click();
  } else { body.classList.remove('ph-edit', 'ph-scenes'); sheet.hidden = true; }
  mark(); fitTitles();
}
small.addEventListener('change', layout); addEventListener('resize', layout); layout();
})();
