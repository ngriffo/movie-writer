'use strict';
const $ = s => document.querySelector(s);
const ed = $('#editor');
const TYPES = ['scene','action','character','parenthetical','dialogue','transition','shot'];
const LABEL = {scene:'Scene Heading',action:'Action',character:'Character',parenthetical:'Parenthetical',dialogue:'Dialogue',transition:'Transition',shot:'Shot'};
const PH = {scene:'INT. LOCATION - DAY',action:'Action',character:'CHARACTER',parenthetical:'(beat)',dialogue:'Dialogue',transition:'CUT TO:',shot:'ANGLE ON'};
const NEXT = {scene:'action',action:'action',character:'dialogue',parenthetical:'dialogue',dialogue:'action',transition:'scene',shot:'action'};
const TAB = {action:'character',character:'transition',transition:'scene',scene:'action',dialogue:'parenthetical',parenthetical:'dialogue',shot:'action'};
const STAB = {action:'scene',scene:'transition',transition:'character',character:'action',dialogue:'parenthetical',parenthetical:'dialogue',shot:'action'};
const UPPER = new Set(['scene','character','transition','shot']);
const TIMES = ['DAY','NIGHT','CONTINUOUS','LATER','MOMENTS LATER','MORNING','AFTERNOON','EVENING','DAWN','DUSK','SAME'];
const TRANSITIONS = ['CUT TO:','SMASH CUT TO:','MATCH CUT TO:','DISSOLVE TO:','FADE OUT.','FADE IN:','FADE TO BLACK.','CUT TO BLACK.','JUMP CUT TO:','INTERCUT WITH:'];
const SCENE_RE = /^(INT\.?\/EXT|INT\/EXT|I\/E|INT|EXT|EST)[\.\s]/i;
const PX_PER_IN = 96, PAGE_H = 9.25 * PX_PER_IN; // printable body height per page

let state = {id:null, name:'Untitled', title:{}, opts:{}, extra:{}};
/* ---------- plugin API ---------- */
const listeners = {};
function on(ev, fn){ (listeners[ev] = listeners[ev] || []).push(fn); }
function emit(ev, data){ let handled = false; (listeners[ev] || []).forEach(fn => { try { if(fn(data)) handled = true; } catch(err){ console.error('[MW plugin ' + ev + ']', err); } }); return handled; }

/* ---------- block helpers ---------- */
function mk(t, text='', meta=null, runs=null){
  const d = document.createElement('div');
  d.className = 'b'; d.dataset.t = t;
  if(meta && Object.keys(meta).length) d.dataset.m = JSON.stringify(meta);
  if(runs && runs.length) setRich(d, text, runs); else setText(d, text);
  if(meta?.picture){
    const img=pictureElement(meta.picture);
    if(img) d.replaceChildren(img);
  }

  syncAttrs(d);
  return d;
}
/* ---------- inline formatting: runs = [[start, end, 'biu s']] over the block's text ---------- */
const FMT_TAG = {b:'B', i:'I', u:'U', s:'S'};
const TAG_FMT = {B:'b', STRONG:'b', I:'i', EM:'i', U:'u', S:'s', STRIKE:'s', DEL:'s'};
function runsOf(b){
  const out = []; let pos = 0;
  const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); let n;
  while((n = w.nextNode())){
    let f = ''; for(let p = n.parentElement; p && p !== b; p = p.parentElement){ const k = TAG_FMT[p.tagName]; if(k && !f.includes(k)) f += k; }
    f = 'bius'.split('').filter(k => f.includes(k)).join('');
    const len = n.length;
    if(f && len){ const last = out[out.length - 1]; if(last && last[1] === pos && last[2] === f) last[1] += len; else out.push([pos, pos + len, f]); }
    pos += len;
  }
  return out;
}
function setRich(b, text, runs){
  b.textContent = '';
  if(!text){ b.appendChild(document.createElement('br')); return; }
  const flags = new Array(text.length).fill('');
  (runs || []).forEach(([a, z, f]) => { for(let k = Math.max(0, a); k < Math.min(text.length, z); k++) flags[k] = f; });
  let k = 0;
  while(k < text.length){
    let j = k; while(j < text.length && flags[j] === flags[k]) j++;
    let node = document.createTextNode(text.slice(k, j));
    for(const f of flags[k].split('').reverse()){ if(!FMT_TAG[f]) continue; const e = document.createElement(FMT_TAG[f]); e.appendChild(node); node = e; }
    b.appendChild(node); k = j;
  }
}
const sliceRuns = (runs, a, z) => runs.map(([s, e, f]) => [Math.max(s, a) - a, Math.min(e, z) - a, f]).filter(([s, e]) => e > s);
const shiftRuns = (runs, d) => runs.map(([s, e, f]) => [s + d, e + d, f]);
function syncAttrs(b){
  const m = getMeta(b);
  if(m.align === 'center' || m.align === 'right') b.dataset.align = m.align; else delete b.dataset.align;
  if(m.pageBreak) b.dataset.pb = '1'; else delete b.dataset.pb;
}
function toggleFormat(flag){
  const sel = getSelection(); if(!sel.rangeCount) return;
  const r = sel.getRangeAt(0); if(r.collapsed) return;
  const startB = (r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement).closest('.b');
  const endB = (r.endContainer.nodeType === 1 ? r.endContainer : r.endContainer.parentElement).closest('.b');
  if(!startB || !endB || startB.parentNode !== ed || endB.parentNode !== ed) return;
  const offIn = (b, node, off) => { const pre = document.createRange(); pre.selectNodeContents(b); pre.setEnd(node, off); return pre.toString().length; };
  const all = blocks(), i0 = all.indexOf(startB), i1 = all.indexOf(endB);
  const s0 = offIn(startB, r.startContainer, r.startOffset), e1 = offIn(endB, r.endContainer, r.endOffset);
  const spans = [];
  for(let i = i0; i <= i1; i++){ const b = all[i], len = textOf(b).length; spans.push([b, i === i0 ? s0 : 0, i === i1 ? e1 : len]); }
  // turn on unless every selected character already has it
  const has = ([b, a, z]) => { const fl = new Array(z - a).fill(false); runsOf(b).forEach(([s, e, f]) => { if(f.includes(flag)) for(let k = Math.max(s, a); k < Math.min(e, z); k++) fl[k - a] = true; }); return fl.every(Boolean); };
  const on = !spans.filter(([, a, z]) => z > a).every(has);
  commit();
  spans.forEach(([b, a, z]) => {
    if(z <= a) return;
    const text = textOf(b), flags = new Array(text.length).fill('');
    runsOf(b).forEach(([s, e, f]) => { for(let k = s; k < e; k++) flags[k] = f; });
    for(let k = a; k < z; k++){ let f = flags[k].replace(flag, ''); if(on) f += flag; flags[k] = 'bius'.split('').filter(c => f.includes(c)).join(''); }
    const runs = []; for(let k = 0; k < text.length; k++){ if(!flags[k]) continue; const last = runs[runs.length - 1]; if(last && last[1] === k && last[2] === flags[k]) last[1]++; else runs.push([k, k + 1, flags[k]]); }
    setRich(b, text, runs);
  });
  // restore the selection over the same characters
  const pos = (b, off) => { const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); let n, rem = off; while((n = w.nextNode())){ if(rem <= n.length) return [n, rem]; rem -= n.length; } return [b, b.childNodes.length]; };
  const nr = document.createRange(); nr.setStart(...pos(startB, s0)); nr.setEnd(...pos(endB, e1)); applyRange(nr);
  scheduleSave(); commit();
}
function getMeta(b){ try { return b.dataset.m ? JSON.parse(b.dataset.m) : {}; } catch { return {}; } }
function setMeta(b, patch){ const m = Object.assign(getMeta(b), patch); Object.keys(m).forEach(k => (m[k] === undefined || m[k] === null || m[k] === '') && delete m[k]); if(Object.keys(m).length) b.dataset.m = JSON.stringify(m); else delete b.dataset.m; syncAttrs(b); scheduleSave(); }
function setText(b, text){
  b.textContent = text;
  if(!text) b.appendChild(document.createElement('br'));
}
const blocks = () => [...ed.children];
const textOf = b => b.textContent.replace(/ /g,' ');
function serialize(){
  return blocks().map(b => {
    let x = textOf(b);
    if(UPPER.has(b.dataset.t)) x = x.toUpperCase();
    const o = {t:b.dataset.t, x};
    if(b.dataset.m) o.m = getMeta(b);
    if(b.firstElementChild && b.firstElementChild.tagName !== 'BR'){ const r = runsOf(b); if(r.length) o.r = r; }
    return o;
  });
}
function load(arr){
  ed.innerHTML = '';
  if(!arr || !arr.length) arr = [{t:'scene',x:''}];
  const frag = document.createDocumentFragment();
  arr.forEach(o => frag.appendChild(mk(TYPES.includes(o.t)?o.t:'action', o.x||'', o.m, o.r)));
  ed.appendChild(frag);
  refreshNow();
}
function normalize(editedBlock){
  // keep the editor a flat list of .b divs
  (editedBlock ? [editedBlock] : [...ed.childNodes]).forEach(n => {
    if(n.nodeType === 3){
      if(!n.textContent.trim()){ n.remove(); return; }
      const d = mk('action', ''); d.textContent = n.textContent; n.replaceWith(d);
    } else if(n.nodeType === 1 && !(n.tagName === 'DIV' && n.classList.contains('b'))){
      if(n.tagName === 'BR'){ n.remove(); return; }
      const d = mk('action',''); d.textContent = n.textContent; n.replaceWith(d);
    } else if(n.nodeType === 1){
      if(!TYPES.includes(n.dataset.t)) n.dataset.t = 'action';
      n.querySelectorAll('div,p').forEach(inner => {
        const nb = mk(inner.dataset.t || n.dataset.t, inner.textContent);
        inner.remove(); n.after(nb);
      });
      // strip formatting spans the browser sometimes injects
      if(n.querySelector('span,font,strong,em,strike,del,a,div,p')){ const c = caret(); setRich(n, n.textContent, runsOf(n)); if(c && c.b===n) setCaret(n,c.off); }
    }
  });
  if(!ed.children.length) ed.appendChild(mk('scene',''));
}

/* ---------- caret ---------- */
function caret(){
  const s = getSelection(); if(!s.rangeCount) return null;
  const r = s.getRangeAt(0);
  let n = r.startContainer, b;
  if(n === ed){ b = ed.children[Math.min(r.startOffset, ed.children.length-1)]; if(!b) return null; return {b, off:0, collapsed:r.collapsed, r}; }
  b = (n.nodeType === 1 ? n : n.parentElement)?.closest('.b');
  if(!b || b.parentNode !== ed) return null;
  const pre = document.createRange(); pre.selectNodeContents(b); pre.setEnd(r.startContainer, r.startOffset);
  return {b, off:pre.toString().length, collapsed:r.collapsed, r};
}
function setCaret(b, off){
  const r = document.createRange(); let rem = off, n;
  const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
  while((n = w.nextNode())){
    if(rem <= n.length){ r.setStart(n, rem); r.collapse(true); return applyRange(r); }
    rem -= n.length;
  }
  r.selectNodeContents(b); r.collapse(off === 0); applyRange(r);
}
function applyRange(r){ const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
function curBlock(){
  const selection = getSelection();
  if(!selection.rangeCount)return null;
  const range = selection.getRangeAt(0);
  const node = range.startContainer;
  if(node === ed)return ed.children[Math.min(range.startOffset, ed.children.length-1)] || null;
  const block = (node.nodeType === 1 ? node : node.parentElement)?.closest('.b');
  return block?.parentNode === ed ? block : null;
}

/* ---------- undo ---------- */
let undo = [], redo = [], snapTimer = null;
// ⌘S in the browser: save, and keep a version you can go back to (Drafts). Skips the version if nothing changed.
function saveWithSnapshot(){
  saveNow();
  const room = MW.room, snaps = (MW.state.extra?.room?.snapshots) || [];
  let kept = false;
  try {
    const now = JSON.stringify(MW.serialize()), last = snaps[snaps.length - 1];
    if(room?.takeSnapshot && (!last || JSON.stringify(last.blocks) !== now)){
      room.takeSnapshot('Saved ' + new Date().toLocaleString([], {month:'short', day:'numeric', hour:'numeric', minute:'2-digit'}), true);
      kept = true;
    }
  } catch {}
  toast(kept ? 'Version saved' : 'Saved.');
}
// days off and days away in the schedule are not in the script's lines, so undo remembers them beside it
const UNDO_EXTRA = ['makerOff', 'makerAway'];
const extras = () => JSON.stringify(UNDO_EXTRA.map(k => state.extra?.[k] ?? null));
function snapshot(){
  const c = caret();
  return {json: JSON.stringify(serialize()), extra: extras(), i: c ? blocks().indexOf(c.b) : 0, off: c ? c.off : 0};
}
function commit(){
  clearTimeout(snapTimer);
  const s = snapshot();
  if(!undo.length || undo[undo.length-1].json !== s.json || undo[undo.length-1].extra !== s.extra){ undo.push(s); if(undo.length > 300) undo.shift(); redo = []; }
  else undo[undo.length-1] = s;
}
function restore(s){
  if(extras() !== s.extra){ state.extra = state.extra || {}; JSON.parse(s.extra).forEach((v, i) => { if(v === null) delete state.extra[UNDO_EXTRA[i]]; else state.extra[UNDO_EXTRA[i]] = v; }); scheduleSave(); }
  if(JSON.stringify(serialize()) === s.json) return; // only the schedule changed: the script stays put
  load(JSON.parse(s.json));
  const b = ed.children[Math.min(s.i, ed.children.length-1)];
  if(b) setCaret(b, Math.min(s.off, textOf(b).length));
  scheduleSave();
}
const NATIVE = !!(window.__MW_NATIVE && window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.mw);
function native(msg){ if(NATIVE) window.webkit.messageHandlers.mw.postMessage(msg); }
const inField = () => { const a = document.activeElement; return a && a !== ed && /^(INPUT|TEXTAREA)$/.test(a.tagName); };
// while two people write, undo takes back only what you typed (features/together-doc.mjs)
function doUndo(){ if(inField()){ document.execCommand('undo'); return; } if(MW.liveUndo){ MW.liveUndo.undo(); return; } commit(); if(undo.length < 2) return; redo.push(undo.pop()); restore(undo[undo.length-1]); }
function doRedo(){ if(inField()){ document.execCommand('redo'); return; } if(MW.liveUndo){ MW.liveUndo.redo(); return; } const s = redo.pop(); if(!s) return; undo.push(s); restore(s); }

/* ---------- element type changes ---------- */
function setType(b, t, keepCaret=true){
  const c = caret(); const prev = b.dataset.t; let txt = textOf(b);
  let off = c && c.b === b ? c.off : txt.length;
  if(prev === 'parenthetical' && t !== 'parenthetical'){
    const m = txt.match(/^\((.*)\)$/s); if(m){ txt = m[1]; off = Math.max(0, Math.min(off-1, txt.length)); setText(b, txt); }
  }
  b.dataset.t = t;
  if(t === 'parenthetical' && !txt.startsWith('(')){ txt = '(' + txt + ')'; setText(b, txt); off = txt.length - 1; }
  if(keepCaret) setCaret(b, off);
  refresh();
  if(keepCaret && t==='character' && !txt && state.opts.suggestSpeaker) sugg.update();
}

/* ---------- key handling ---------- */
ed.addEventListener('keydown', e => {
  if(emit('editorKeydown', e) || e.defaultPrevented) return;
  const mod = e.metaKey || e.ctrlKey;
  if(sugg.open){
    if(e.key === 'ArrowDown'){ e.preventDefault(); sugg.move(1); return; }
    if(e.key === 'ArrowUp'){ e.preventDefault(); sugg.move(-1); return; }
    if(e.key === 'Tab' || (e.key === 'Enter' && !mod)){ if(sugg.accept()){ e.preventDefault(); return; } }
    if(e.key === 'Escape'){ e.preventDefault(); sugg.hide(true); return; }
  }
  if(mod && !e.shiftKey && !e.altKey && /^[1-7]$/.test(e.key)){
    e.preventDefault(); const b = curBlock(); if(b){ commit(); setType(b, TYPES[+e.key-1]); commit(); } return;
  }
  if(mod && e.key.toLowerCase() === 'z'){ e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); return; }
  if(mod && e.key.toLowerCase() === 'y'){ e.preventDefault(); doRedo(); return; }
  if(mod && ['b','i','u'].includes(e.key.toLowerCase())){ e.preventDefault(); return; }

  if(e.key === 'Tab'){
    e.preventDefault(); const b = curBlock(); if(!b) return;
    commit();
    // Final Draft: Tab after a character name starts a parenthetical below it
    if(!e.shiftKey && b.dataset.t === 'character' && textOf(b).trim()){
      const nb = mk('parenthetical', '()'); b.after(nb); setCaret(nb, 1); keepInView(nb); refresh(); commit(); scheduleSave(); return;
    }
    setType(b, (e.shiftKey ? STAB : TAB)[b.dataset.t]); commit(); return;
  }
  if(e.key === 'Enter'){ e.preventDefault(); onEnter(); return; }
  if(e.key === 'Backspace'){ if(onBackspace()) e.preventDefault(); return; }
  if(e.key === 'Delete'){ if(onDelete()) e.preventDefault(); return; }
  if(e.key === '('){
    const c = caret();
    if(c && c.collapsed && c.b.dataset.t === 'dialogue' && !textOf(c.b).trim()){ e.preventDefault(); commit(); setType(c.b,'parenthetical'); }
  }
  if(e.key === ')'){
    const c = caret();
    if(c && c.collapsed && c.b.dataset.t === 'parenthetical' && textOf(c.b).slice(c.off) === ')'){ e.preventDefault(); setCaret(c.b, c.off+1); }
  }
});

function onEnter(){
  let c = caret(); if(!c) return;
  commit();
  if(!c.collapsed){ document.execCommand('delete'); normalize(); c = caret(); if(!c) return; }
  const b = c.b, t = b.dataset.t, text = textOf(b);
  if(!text.trim() || (t === 'parenthetical' && text.replace(/[()\s]/g,'') === '')){
    setText(b, '');
    setType(b, t === 'action' ? 'character' : 'action'); commit(); return;
  }
  let before = text.slice(0, c.off), after = text.slice(c.off), cur = t;
  if(t === 'parenthetical' && after.trim() === ')'){ before = text; after = ''; }
  if(t === 'action' && !after && /^[A-Z][A-Z .']*TO:$/.test(before.trim())) cur = 'transition';
  const runs = runsOf(b), cut = before.length;
  setRich(b, before, sliceRuns(runs, 0, cut)); b.dataset.t = cur;
  const nt = after ? cur : NEXT[cur];
  const nb = mk(nt, after, null, after ? sliceRuns(runs, text.length - after.length, text.length) : null);
  b.after(nb);
  if(nt === 'parenthetical' && !after){ setText(nb, '()'); setCaret(nb, 1); } else setCaret(nb, 0);
  keepInView(nb); refresh(); commit();
}
function onBackspace(){
  const c = caret(); if(!c || !c.collapsed || c.off !== 0) return false;
  const b = c.b, prev = b.previousElementSibling;
  if(!prev){ if(!textOf(b) && b.dataset.t !== 'action'){ commit(); setType(b,'action'); } return true; }
  commit();
  const pt = textOf(prev), t = textOf(b);
  if(!t.trim() || (b.dataset.t === 'parenthetical' && t === '()')){ b.remove(); setCaret(prev, pt.length); }
  else { setRich(prev, pt + t, [...runsOf(prev), ...shiftRuns(runsOf(b), pt.length)]); b.remove(); setCaret(prev, pt.length); }
  refresh(); commit(); return true;
}
function onDelete(){
  const c = caret(); if(!c || !c.collapsed) return false;
  const b = c.b, t = textOf(b); if(c.off !== t.length) return false;
  const next = b.nextElementSibling; if(!next) return true;
  commit(); setRich(b, t + textOf(next), [...runsOf(b), ...shiftRuns(runsOf(next), t.length)]); next.remove(); setCaret(b, t.length); refresh(); commit(); return true;
}

ed.addEventListener('beforeinput', e => {
  if(e.inputType === 'historyUndo'){ e.preventDefault(); doUndo(); }
  if(e.inputType === 'historyRedo'){ e.preventDefault(); doRedo(); }
  if(e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak'){ e.preventDefault(); onEnter(); }
  if(e.inputType && e.inputType.startsWith('format')) e.preventDefault();
});

let typingBlock = null;
ed.addEventListener('beforeinput', event => {
  typingBlock = event.inputType === 'insertText' && getSelection().isCollapsed ? curBlock() : null;
});
ed.addEventListener('input', event => {
  // Ordinary insertions only affect the current paragraph. Structural edits need the full pass.
  const local = event.inputType === 'insertText' && typingBlock?.parentNode === ed && typingBlock === curBlock();
  normalize(local ? typingBlock : null);
  typingBlock = null;
  const c = caret();
  if(c && c.b.dataset.t === 'action' && SCENE_RE.test(textOf(c.b))) setType(c.b, 'scene');
  clearTimeout(snapTimer); snapTimer = setTimeout(commit, 600);
  refresh(); sugg.update(); scheduleSave();
  if(c) keepInView(c.b);
});

/* ---------- clipboard ---------- */
ed.addEventListener('paste', e => {
  e.preventDefault();
  const text = (e.clipboardData.getData('text/plain') || '').replace(/\r\n?/g,'\n');
  if(!text) return;
  if(!text.includes('\n')){ document.execCommand('insertText', false, text); return; }
  commit();
  if(!getSelection().isCollapsed){ document.execCommand('delete'); normalize(); }
  const c = caret(); if(!c) return;
  const parsed = parseFountain(text).blocks;
  const b = c.b, full = textOf(b), before = full.slice(0,c.off), after = full.slice(c.off);
  let anchor = b;
  if(before.trim()) setText(b, before); else { anchor = b.previousElementSibling; b.remove(); }
  let last = null; const frag = document.createDocumentFragment();
  parsed.forEach(o => { last = mk(o.t, o.x); frag.appendChild(last); });
  if(after.trim()) frag.appendChild(mk(b.dataset.t, after));
  if(anchor) anchor.after(frag); else ed.prepend(frag);
  normalize();
  if(last) setCaret(last, textOf(last).length);
  refresh(); commit(); scheduleSave();
});
function selectionToFountain(){
  const s = getSelection(); if(!s.rangeCount || s.isCollapsed) return null;
  const r = s.getRangeAt(0);
  const list = blocks().filter(b => r.intersectsNode(b));
  if(list.length < 2) return null;
  const out = list.map(b => {
    const rr = document.createRange(); rr.selectNodeContents(b);
    if(b.contains(r.startContainer)) rr.setStart(r.startContainer, r.startOffset);
    if(b.contains(r.endContainer)) rr.setEnd(r.endContainer, r.endOffset);
    let x = rr.toString(); if(UPPER.has(b.dataset.t)) x = x.toUpperCase();
    return {t:b.dataset.t, x};
  });
  return toFountain(out, null).trim();
}
ed.addEventListener('copy', e => { const f = selectionToFountain(); if(f){ e.preventDefault(); e.clipboardData.setData('text/plain', f); } });
ed.addEventListener('cut', e => { const f = selectionToFountain(); if(f){ e.preventDefault(); e.clipboardData.setData('text/plain', f); commit(); document.execCommand('delete'); } });

/* ---------- autocomplete ---------- */
const sugg = {
  el: $('#sugg'), items: [], idx: 0, open: false, block: null, dismissedFor: null,
  update(){
    const c = caret();
    if(!c || !c.collapsed || c.off !== textOf(c.b).length){ return this.hide(); }
    const b = c.b, t = b.dataset.t, raw = textOf(b), up = raw.toUpperCase();
    if(this.dismissedFor === b && this.dismissedText === raw) return this.hide();
    let items = [];
    if(t==='character' && state.opts.suggestCharacters===false || t==='scene' && state.opts.suggestScenes===false) return this.hide();
    if(t==='character' && !up.trim() && state.opts.suggestSpeaker){
      let lastSpeaker='';
      for(let prev=b.previousElementSibling;prev && !isSceneHeading(prev);prev=prev.previousElementSibling){
        if(prev.dataset.t!=='character')continue;
        const name=cleanChar(textOf(prev));
        if(!name)continue;
        if(lastSpeaker && name!==lastSpeaker){items=[{label:name,val:name}];break}
        lastSpeaker=name;
      }
    } else if(t === 'character' && up.trim()){
      items = characters().filter(n => n.startsWith(up.trim()) && n !== up.trim()).map(n => ({label:n, val:n}));
    } else if(t === 'transition' && up.trim()){
      items = TRANSITIONS.filter(x => x.startsWith(up.trim()) && x !== up.trim()).map(x => ({label:x, val:x}));
    } else if(t === 'scene'){
      const dash = up.lastIndexOf(' - ');
      const pm = up.match(/^((?:INT\.?\/EXT|INT\/EXT|I\/E|INT|EXT|EST)\.?\s+)(.*)$/);
      if(dash >= 0){
        const base = raw.slice(0, dash+3), tail = up.slice(dash+3).trim();
        items = TIMES.filter(x => x.startsWith(tail) && x !== tail).map(x => ({label:x, val:base + x}));
      } else if(pm){
        const loc = pm[2].trim();
        if(loc) items = locations(b).filter(l => l.startsWith(loc) && l !== loc).map(l => ({label:l, val:pm[1] + l + ' - '}));
      } else if(up.trim() && !up.includes(' ')){
        items = ['INT. ','EXT. ','INT./EXT. ','I/E. '].filter(p => p.startsWith(up) && p.trim() !== up.trim()).map(p => ({label:p.trim(), val:p}));
      }
    }
    if(!items.length) return this.hide();
    this.items = items.slice(0, 8); this.idx = 0; this.block = b; this.open = true;
    this.render();
    const rect = (() => { const r = getSelection().getRangeAt(0).getClientRects(); return r.length ? r[0] : b.getBoundingClientRect(); })();
    const br = b.getBoundingClientRect();
    this.el.style.left = Math.max(rect.left, br.left) + 'px';
    this.el.style.top = (rect.bottom + 4) + 'px';
    this.el.style.display = 'block';
  },
  render(){
    this.el.innerHTML = '';
    this.items.forEach((it, i) => {
      const d = document.createElement('div'); d.textContent = it.label; if(i === this.idx) d.className = 'on';
      d.onmousedown = ev => { ev.preventDefault(); this.idx = i; this.accept(); };
      this.el.appendChild(d);
    });
  },
  move(d){ this.idx = (this.idx + d + this.items.length) % this.items.length; this.render(); },
  accept(){
    if(!this.open || !this.block) return false;
    const it = this.items[this.idx]; commit();
    setText(this.block, it.val); setCaret(this.block, it.val.length);
    this.hide(); refresh(); scheduleSave(); commit();
    setTimeout(() => this.update(), 0);
    return true;
  },
  hide(dismiss){
    if(dismiss && this.block){ this.dismissedFor = this.block; this.dismissedText = textOf(this.block); }
    this.open = false; this.el.style.display = 'none';
  }
};
function cleanChar(x){ return x.toUpperCase().replace(/\s*\^$/,'').replace(/\s*\(.*?\)\s*/g,' ').trim(); }
function characters(){
  const counts = {};
  blocks().forEach(b => { if(b.dataset.t === 'character'){ const n = cleanChar(textOf(b)); if(n) counts[n] = (counts[n]||0) + 1; } });
  return Object.keys(counts).sort((a,b) => counts[b]-counts[a]);
}
function locations(except){
  const set = new Set();
  blocks().forEach(b => {
    if(b === except || b.dataset.t !== 'scene') return;
    const m = textOf(b).toUpperCase().match(/^(?:INT\.?\/EXT|INT\/EXT|I\/E|INT|EXT|EST)\.?\s+(.*?)(?:\s+-\s+.*)?$/);
    if(m && m[1]) set.add(m[1].trim());
  });
  return [...set].sort();
}

/* ---------- refresh: pages, navigator, stats ---------- */
let refreshTimer = null;
function refresh(){ updateActive(); clearTimeout(refreshTimer); refreshTimer = setTimeout(refreshNow, 120); }
function isSceneHeading(block){
  return block?.dataset.t === 'scene' && !!textOf(block).trim() && !/^(?:TITLE|FADE IN)\s*:\s*$/i.test(textOf(block).trim());
}
// Physical page offsets are measured in screenplay pages (zero based).
function measurePages(blocks, layout, pageOf, pages){
  const start = new Map(), end = new Map();
  let extent = 0;
  for(const [i,page] of (layout?.pages || []).entries()){
    for(const row of page.rows){
      if(!row.b) continue;
      const top = i + Math.max(0, Math.min(1, row.y / layout.lines));
      const bottom = i + Math.min(1, Math.max(0, (row.y + (row.heightLines || 1)) / layout.lines));
      if(!start.has(row.b)) start.set(row.b,top);
      end.set(row.b,bottom);
      extent = Math.max(extent,bottom);
    }
  }
  let previous = 0;
  for(const block of blocks){
    if(!start.has(block)) start.set(block,Math.max(previous,(pageOf.get(block) || 1)-1));
    previous = start.get(block);
    if(!end.has(block)) end.set(block,previous);
  }
  return {start,end,extent:Math.max(extent,pages-1,previous),pages};
}
function screenSeconds(type, text){
  const words = text.match(/[\p{L}\p{N}]+(?:['’–-][\p{L}\p{N}]+)*/gu);
  if(!words) return 0;
  if(type === 'dialogue') return words.length * 60 / 150 + 0.5;
  if(type === 'parenthetical') return /\b(beat|pause|silence)\b/i.test(text) ? 2 : 0;
  if(type !== 'action' && type !== 'shot') return 0;
  // Respect directions such as “Hold for 15 seconds” without timing incidental numbers.
  const hold = text.match(/\b(?:hold[s]?|wait[s]?|pause[s]?|silence|black)(?:\s+for)?\s+(\d+(?:\.\d+)?)\s+(seconds?|minutes?)\b/i);
  if(hold) return Number(hold[1]) * (hold[2][0].toLowerCase()==='m' ? 60 : 1);
  // An untimed action paragraph describes a visual beat. Extra detail can be simultaneous.
  // Use a bounded placeholder rather than charging screen time for every written word.
  return words.length <= 8 ? 2 : words.length <= 30 ? 3 : 5;
}
function runtimeLabel(seconds){
  if(seconds <= 0) return '0m';
  if(seconds < 60) return '<1m';
  const mins = Math.round(seconds / 60);
  return mins >= 60 ? Math.floor(mins/60) + 'h ' + (mins%60) + 'm' : mins + 'm';
}
const blockStats = new WeakMap();
function refreshIfPending(){ if(refreshTimer !== null) refreshNow(); }
// Keep the navigator nodes and drag handlers when an edit leaves their data unchanged.
let sceneRows = [];
function refreshNow(){
  clearTimeout(refreshTimer); refreshTimer = null;
  const bl = blocks();
  // placeholders and scene numbers
  let sn = 0;
  bl.forEach(b => {
    const empty = !textOf(b);
    b.classList.toggle('ph', empty);
    if(empty){ if(b.dataset.ph !== PH[b.dataset.t]) b.dataset.ph = PH[b.dataset.t]; } else if(b.hasAttribute('data-ph')) delete b.dataset.ph;
    if(isSceneHeading(b)){ sn++; if(b.dataset.n !== String(sn)) b.dataset.n = sn; } else if(b.hasAttribute('data-n')) delete b.dataset.n;
  });
  // pagination (estimate of printed layout; a feature module may replace MW.paginate)
  const layer = $('#pageLayer'); layer.innerHTML = '';
  if(MW.paginate){ const r = MW.paginate(bl, layer); refreshNow.pageOf = r.pageOf; refreshNow.pages = r.pages; }
  else {
  const top0 = ed.offsetTop; let pageStart = 0, page = 1;
  const pageOf = new Map();
  for(let i = 0; i < bl.length; i++){
    const b = bl[i]; const top = b.offsetTop - top0; const bottom = top + b.offsetHeight;
    if(bottom - pageStart > PAGE_H && i > 0){
      let brk = b;
      // keep character cues/headings with what follows
      if(b.dataset.t === 'dialogue' || b.dataset.t === 'parenthetical'){
        let p = b.previousElementSibling;
        while(p && (p.dataset.t === 'parenthetical' || p.dataset.t === 'character')){ brk = p; if(p.dataset.t === 'character') break; p = p.previousElementSibling; }
      }
      const pv = brk.previousElementSibling;
      if(pv && (pv.dataset.t === 'scene' || pv.dataset.t === 'shot')) brk = pv;
      pageStart = brk.offsetTop - top0; page++;
      const line = document.createElement('div'); line.className = 'pbreak';
      line.style.top = (brk.offsetTop - 7) + 'px';
      line.innerHTML = '<span>' + page + '.</span>';
      layer.appendChild(line);
      let x = brk; while(x && x !== b.nextElementSibling){ pageOf.set(x, page); x = x.nextElementSibling; }
    }
    if(!pageOf.has(b)) pageOf.set(b, page);
  }
  refreshNow.pageOf = pageOf; refreshNow.pages = page;
  }
  const page = refreshNow.pages, pageOf = refreshNow.pageOf;

  // scenes panel
  const sp = $('#scenesPanel');
  const scenes = bl.filter(isSceneHeading);
  if(!scenes.length && !sp.querySelector('.empty-note')) sp.innerHTML = '<div class="empty-note">Scenes appear here as you write sluglines. Drag to reorder.</div>';
  const metrics = measurePages(bl,MW.pagination?.last,pageOf,page);
  refreshNow.metrics = metrics;
  const lens = scenes.map((b,i) => PAGE_H * ((metrics.start.get(scenes[i+1]) ?? metrics.extent) - metrics.start.get(b)));
  const maxLen = Math.max(1, ...lens);
  const rows = scenes.map((b,i) => ({b, head:textOf(b).toUpperCase(), number:b.dataset.n,
    page:pageOf.get(b), length:lens[i], meta:b.dataset.m}));
  const sameRows = rows.length === sceneRows.length && rows.every((r,i) => {
    const old = sceneRows[i];
    return r.b===old.b && r.head===old.head && r.number===old.number && r.page===old.page &&
      r.length===old.length && r.meta===old.meta;
  });
  sceneRows = rows;
  if(sameRows && state.opts.sceneColors){
    for(const row of sp.querySelectorAll('.scene-item')) {
      if(row._block.dataset.sceneTime!==row.dataset.tod) row._block.dataset.sceneTime=row.dataset.tod;
    }
  }
  if(!sameRows && scenes.length){
    sp.replaceChildren();
    let previousTime = '';
    scenes.forEach((b, i) => {
      const d = document.createElement('div'); d.className = 'scene-item'; d.draggable = true;
      const head = rows[i].head;
      previousTime = sceneTime(head,previousTime);
      d.dataset.tod = previousTime;
      if(state.opts.sceneColors && b.dataset.sceneTime!==previousTime)b.dataset.sceneTime=previousTime;
      d.innerHTML = '<span class="n"></span><span class="h"></span><span class="meta"><span class="tag"></span><span class="bar"><i></i></span><span class="p"></span></span>';
      d.querySelector('.n').textContent = String(b.dataset.n || i + 1).padStart(2, '0');
      const location = head.replace(/^(INT\.?\/EXT|INT\/EXT|I\/E|INT|EXT|EST)\.?\s+/, '') || 'UNTITLED SCENE';
      const place = location.split(/\s+[-–—]\s+/)[0];
      const room = place.includes(',') ? place.slice(place.lastIndexOf(',')+1).trim() : '';
      d.querySelector('.h').textContent = room || location;
      const ie = (head.match(/^(INT\.?\/EXT|INT\/EXT|I\/E|INT|EXT|EST)/) || [''])[0].replace('.', '');
      const tag = d.querySelector('.tag'); if(ie) tag.textContent = ie; else if(!previousTime) tag.remove();
      d.querySelector('.bar i').style.width = Math.max(4, lens[i] / maxLen * 100) + '%';
      d.querySelector('.p').textContent = eighths(lens[i]);
      d.title = head + '  ·  p' + (pageOf.get(b) || 1);
      d.onclick = () => { jumpTo(b); };
      d._block = b;
      d.addEventListener('dragstart', ev => { dragScene = b; d.classList.add('dragging'); ev.dataTransfer.effectAllowed = 'move'; });
      d.addEventListener('dragend', () => { d.classList.remove('dragging'); dragScene = null; });
      d.addEventListener('dragover', ev => { if(!dragScene) return; ev.preventDefault(); sp.querySelectorAll('.drop-before').forEach(x => x.classList.remove('drop-before')); d.classList.add('drop-before'); });
      d.addEventListener('drop', ev => { ev.preventDefault(); d.classList.remove('drop-before'); moveScene(dragScene, b); });
      sp.appendChild(d);
    });
    {
      const end = document.createElement('div'); end.style.height = '40px';
      end.addEventListener('dragover', ev => { if(dragScene) ev.preventDefault(); });
      end.addEventListener('drop', ev => { ev.preventDefault(); moveScene(dragScene, null); });
      sp.appendChild(end);
    }
  }
  // characters panel
  const cp = $('#charsPanel');
  const counts = {}, firstAt = {};
  assignCastColors(bl);
  bl.forEach(b => { if(b.dataset.t === 'character'){ const n = cleanChar(textOf(b)); if(state.opts.characterColors){
      const color=n?colorOf(n):'';
      if(b.style.getPropertyValue('--speaker-color')!==color)b.style.setProperty('--speaker-color',color);
    } if(!n) return; counts[n] = (counts[n]||0)+1; if(!firstAt[n]) firstAt[n] = []; firstAt[n].push(b); } });
  const names = Object.keys(counts).sort((a,b) => counts[b]-counts[a]);
  const castKey = JSON.stringify(names.map(n => [n,counts[n],colorOf(n)]));
  // Keep navigation targets current even if the visible counts did not change.
  cp._firstAt = firstAt;
  if(cp._castKey !== castKey){
    cp._castKey = castKey;
    cp.replaceChildren();
    if(!names.length) cp.innerHTML = '<div class="empty-note">Characters appear here once they speak. Click a name to step through their lines.</div>';
    const top = counts[names[0]] || 1;
    names.forEach(n => {
      const d = document.createElement('div'); d.className = 'char-item';
      d.style.setProperty('--c', 'color-mix(in srgb,' + colorOf(n) + ' 82%,#fff)');
      d.innerHTML = '<span class="av"></span><div><div class="nm"></div><div class="share"><i></i></div></div><span class="ct"></span>';
      d.querySelector('.av').textContent = n.split(/\s+/).map(w => w[0]).join('').slice(0, 2);
      d.querySelector('.av').title = 'Change color'; d.querySelector('.av').onclick = e => { e.stopPropagation(); castColorPicker(n, d.querySelector('.av')); };
      d.querySelector('.nm').textContent = n;d.querySelector('.nm').title=n;d.querySelector('.nm').onclick=e=>{e.stopPropagation();MW.insights.character(n);};
      d.querySelector('.share i').style.width = (counts[n] / top * 100) + '%';
      d.querySelector('.ct').textContent = counts[n];
      let k = 0; d.onclick = () => { const arr = cp._firstAt[n]; jumpTo(arr[k % arr.length]); k++; };
      cp.appendChild(d);
    });
  }
  // stats
  let words = 0, seconds = 0;
  for(const block of bl){
    const text = textOf(block);
    const type = block.dataset.t === 'scene' && !isSceneHeading(block) ? 'action' : block.dataset.t;
    let stats = blockStats.get(block);
    if(!stats || stats.text !== text || stats.type !== type){
      stats = {text, type, words:(text.match(/\S+/g) || []).length, seconds:screenSeconds(type,text)};
      blockStats.set(block,stats);
    }
    words += stats.words;
    seconds += stats.seconds;
  }
  $('#stPages').textContent = page; $('#stScenes').textContent = scenes.length; $('#stWords').textContent = words.toLocaleString();
  $('#stRun').textContent = runtimeLabel(seconds);
  fitDesk();
  $('#ftPages').textContent = page;
  activePageMap = null;
  updateActive();
  emit('refresh', {blocks: bl, pageOf, pages: page});
}
/* Words a writer puts before the time: NEXT MORNING, LATE AFTERNOON, LATER THAT NIGHT */
const TOD_LEAD = /^(?:(?:THE|THAT|NEXT|SAME|FOLLOWING|LATE|LATER|EARLY|MID|PRE|ANOTHER)[\s-]+)+(?=\S)/;
const TOD_WORDS = [['night','NIGHT|EVENING|MIDNIGHT'],['dawn','DAWN|SUNRISE|DAYBREAK|FIRST LIGHT'],['dusk','DUSK|SUNSET|SUNDOWN|MAGIC HOUR|TWILIGHT'],['day','DAY|MORNING|AFTERNOON|NOON']]
  .map(([k, w]) => [k, new RegExp('^(?:' + w + ')\\b'), new RegExp('^(?:' + w + ')$')]);
function todOf(h){
  // Notes in parentheses are not the time: NIGHT (1742 - FLASHBACK) is night
  const segs = h.toUpperCase().replace(/\([^)]*(?:\)|$)/g, ' ').split(/\s+[-–—]\s+/).map(s => s.trim()).filter(Boolean);
  for(let i = segs.length - 1; i >= 0; i--){
    const last = i === segs.length - 1, s = segs[i].replace(TOD_LEAD, '');
    // an earlier part counts only when it is nothing but a time: DAY - LATER, never NIGHT CLUB - LATER
    const hit = TOD_WORDS.find(([, starts, whole]) => (last ? starts : whole).test(s));
    if(hit) return hit[0];
  }
  return '';
}
function sceneTime(head,previous){
  const cue=head.toUpperCase().split(/\s+[-–—]\s+/).slice(1).join(' ');
  return todOf(head) || (/CONTINUOUS|LATER|SAME|MOMENTS|CONT'D|CONTD/.test(cue)?previous:'');
}
// "BAKER STREET" -> "Baker Street". keepIe leaves the INT. or EXT. in front as it is; anything already in small letters is left alone.
function tidyCase(s, keepIe){
  s = String(s || ''); if(s !== s.toUpperCase()) return s;
  const ie = keepIe ? (s.match(/^(INT\.?\/EXT|EXT\.?\/INT|I\/E|INT|EXT|EST)\.?\s+/) || [''])[0] : '';
  return ie + s.slice(ie.length).toLowerCase().replace(/(^|[^\p{L}\p{N}'’])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/(\d)([a-z])\b/g, (m, d, c) => d + c.toUpperCase());
}
// a title keeps its little words little: "The Hound of the Baskervilles"
const tidyTitle = s => tidyCase(s) === s ? s : tidyCase(s).replace(/(\S\s+)(A|An|And|As|At|But|By|For|In|Of|On|Or|The|To)(?=\s)/g, (m, a, w) => a + w.toLowerCase()).replace(/(\S\s+)(A|An|And|As|At|But|By|For|In|Of|On|Or|The|To)(?=\s)/g, (m, a, w) => a + w.toLowerCase());
const TIME_WORDS = /\s+[-–—]\s+((?:(?:LATE|EARLY|NEXT|SAME|MOMENTS|A FEW|MINUTES|SECONDS|SHORTLY|MUCH)\s+)*(?:DAY|NIGHT|DUSK|DAWN|SUNSET|SUNRISE|MORNING|EVENING|AFTERNOON|NOON|MIDNIGHT|CONTINUOUS|CONT'D|LATER|TIME|MOMENT|DAYS|NIGHTS|PRESENT|FLASHBACK)\b.*)$/i;
// "221B BAKER STREET - MORNING" -> ["221B Baker Street", "Morning"]
function sceneName(loc){ const m = TIME_WORDS.exec(loc); return m ? [tidyCase(loc.slice(0, m.index)), tidyCase(m[1])] : [tidyCase(loc), '']; }
function eighths(px){
  const e = Math.max(1, Math.round(px / PAGE_H * 8)); const p = Math.floor(e / 8), r = e % 8;
  return (p ? p + (r ? ' ' : '') : '') + (r ? r + '/8' : '');
}
/* Character colors (Kodachrome). Every character with 3+ lines gets a color, locked once given.
   Ranked by who talks most: ranks 1-8 draw from the 8 strongest colors, 9-18 from the next 10, after that new hues are generated.
   The order within each group is shuffled per screenplay (seeded by the script id), so every script looks different but stays stable. */
const CAST_TOP = ['#2f63c4','#d24a7c','#d9a21b','#b23a2a','#2e7d4f','#d4692a','#2a8a8f','#7a3f86'];
const CAST_MORE = ['#5b9bd5','#8a8a2a','#ea7f6c','#7fa37a','#8c2a4a','#b48a55','#9a86c9','#4fb3a0','#5d6f86','#c060b0'];
const CAST_GREY = '#8a8f98', CAST_LOCK = 3;
/* Film stocks: each sets the character colors and the dawn/day/dusk/night colors for a script.
   Rules every stock keeps: day is a sunlight yellow, night the deepest blue but still readable on the Black Desk, dawn and dusk clearly apart. */
const FILM_STOCKS = {
  solaris:      {name:'Solaris Blue', note:'Cerebral sci-fi', sat:0.55,       top:['#649ec4','#d67a4b','#9382ba','#5c9e8f','#6f8a4e','#b86a7c','#a8453b','#b59e6e'], tod:{dawn:'#d6885e', day:'#e1e5ea', dusk:'#4d5b82', night:'#1d2742'}},
  kodachrome:   {name:'Kodachrome',   note:'American nostalgia', sat:1,        top:CAST_TOP, more:CAST_MORE, tod:{dawn:'#ff8f7a', day:'#f2c230', dusk:'#b0559a', night:'#4a6fd6'}},
  technicolor:  {name:'Technicolor',  note:'Golden Age Hollywood', sat:1.1,      top:['#c8102e','#0b5fa5','#e2a400','#14804a','#9b1d6a','#e0612a','#1f9aa0','#55308d'], tod:{dawn:'#ff6855', day:'#ffd328', dusk:'#a32b82', night:'#2f4fd0'}},
  eastmancolor: {name:'Eastmancolor', note:'Mid-century cinema', sat:0.62,        top:['#b5524a','#4a7a8c','#c9a14a','#6f8f5e','#a0567a','#d08a5a','#4f8f88','#7b6aa0'], tod:{dawn:'#ef997e', day:'#ecc96a', dusk:'#ab707c', night:'#5a72a0'}},
  vision3:      {name:'Vision3',      note:'Contemporary Hollywood', sat:0.7,    top:['#2f6f9f','#d07a3a','#8a9a3a','#b0413e','#3a8f82','#c9a24a','#6a5a9a','#9a4f6a'], tod:{dawn:'#ed9065', day:'#ffc65c', dusk:'#805880', night:'#3f6f8f'}},
  fujicolor:    {name:'Fujicolor',    note:'Japanese naturalism', sat:0.82,       top:['#2f8f6a','#3a7fb5','#c95a7a','#8fae3a','#e0a03a','#5aa8b8','#7a5aa0','#c0603a'], tod:{dawn:'#f4a7ae', day:'#d8d66a', dusk:'#967db6', night:'#3f6fb0'}},
  eterna:       {name:'Eterna',       note:'Understated modern cinema', sat:0.38, top:['#5f7f94','#a0706a','#8a8a5f','#6f8f80','#9a7a9a','#b0905f','#5f6f9a','#8f5f5f'], tod:{dawn:'#d69e91', day:'#d9c58e', dusk:'#88778f', night:'#5a7090'}},
  agfacolor:    {name:'Agfacolor',    note:'European vintage', sat:0.6,          top:['#8f2f2f','#2f5f6f','#9f8f3f','#4f6f3f','#6f3f5f','#b0603f','#3f7f7f','#5f4f7f'], tod:{dawn:'#cc8070', day:'#c7b65e', dusk:'#80617a', night:'#52709a'}},
  ferraniacolor:{name:'Ferraniacolor',note:'Italian summer', sat:0.78,            top:['#e07a5a','#e8a83c','#4f9fb0','#d07090','#8fb04f','#c0905a','#6f98d0','#b07ab0'], tod:{dawn:'#df7552', day:'#f2bb57', dusk:'#a45263', night:'#2f7a80'}},
};
/* Film stock choice is parked for later: every script uses one look until a single 2027 palette is picked. Flip STOCKS_ON to bring the chooser back. */
const STOCKS_ON = false;
function stockId(){ const s = STOCKS_ON && state.extra && state.extra.filmStock; return FILM_STOCKS[s] ? s : 'kodachrome'; }
function stockMore(st){
  if(st.more) return st.more;
  // the next ten: each lead color turned a little and lightened, so supporting roles stay in the stock's family
  return st.more = st.top.concat(st.top.slice(0, 2)).slice(0, 10).map((h, k) => {
    const r = parseInt(h.slice(1,3),16)/255, g = parseInt(h.slice(3,5),16)/255, b = parseInt(h.slice(5,7),16)/255;
    const mx = Math.max(r,g,b), mn = Math.min(r,g,b), d = mx - mn, l = (mx + mn) / 2, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
    let hue = !d ? 0 : mx === r ? 60 * (((g - b) / d) % 6) : mx === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
    hue = (hue + (k < 8 ? 24 : -30) + 360) % 360;
    return 'hsl(' + Math.round(hue) + ' ' + Math.round(s * 85) + '% ' + Math.round(Math.min(70, l * 100 + 12)) + '%)';
  });
}
function applyStock(){
  const t = FILM_STOCKS[stockId()].tod, st = document.documentElement.style;
  for(const k in t) st.setProperty('--' + k, t[k]);
  st.setProperty('--stock-s', FILM_STOCKS[stockId()].sat || 1);
}
function setFilmStock(id){
  if(!FILM_STOCKS[id]) return;
  state.extra = state.extra || {}; state.extra.filmStock = id; paletteFor = null;
  applyStock(); scheduleSave(); refresh();
  if(MW.emit) MW.emit('stock', {id});
}
function seededShuffle(list, seed){
  let h = 2166136261; for(const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const rnd = () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
  const a = list.slice(); for(let i = a.length - 1; i > 0; i--){ const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a;
}
let paletteFor = null, paletteCache = null;
function castPalette(){
  const sid = stockId(), st = FILM_STOCKS[sid];
  const id = (state.id || 'script') + ':' + ((state.extra && state.extra.castSeed) || 0) + ':' + sid;
  if(paletteFor !== id){ paletteFor = id; paletteCache = seededShuffle(st.top, id + ':a').concat(seededShuffle(stockMore(st), id + ':b')); applyStock(); }
  return paletteCache;
}
function castSlotColor(i){
  const p = castPalette(); if(i < p.length) return p[i];
  const k = i - p.length, hue = Math.round((k * 137.508 + 17) % 360), light = k % 2 ? 42 : 56;
  return 'hsl(' + hue + ' 48% ' + light + '%)';
}
function castMap(){ state.extra = state.extra || {}; const m = state.extra.castColors; return (m && typeof m === 'object') ? m : (state.extra.castColors = {}); }
function assignCastColors(bl){
  const lines = {}, words = {}; let cur = null;
  for(const b of bl){
    if(b.dataset.t === 'character'){ cur = cleanChar(textOf(b)); if(cur){ lines[cur] = (lines[cur] || 0) + 1; words[cur] = words[cur] || 0; } }
    else if(b.dataset.t === 'dialogue' && cur) words[cur] += (textOf(b).match(/\S+/g) || []).length;
    else if(b.dataset.t !== 'parenthetical' && b.dataset.t !== 'dialogue') cur = null;
  }
  const m = castMap(); let changed = false;
  for(const n of Object.keys(m)) if(!lines[n]){ delete m[n]; changed = true; }
  const used = new Set(Object.values(m));
  const ranked = Object.keys(lines).filter(n => !(n in m) && lines[n] >= CAST_LOCK).sort((a, b) => words[b] - words[a]);
  for(const n of ranked){ let i = 0; while(used.has(i)) i++; m[n] = i; used.add(i); changed = true; }
  if(changed && state.id) scheduleSave();
}
function castCustom(){ state.extra = state.extra || {}; const c = state.extra.castCustom; return (c && typeof c === 'object') ? c : (state.extra.castCustom = {}); }
function colorOf(name){ const own = castCustom()[name]; if(own) return own; const i = castMap()[name]; return i != null ? castSlotColor(i) : CAST_GREY; }
/* pick a character's color: click their dot in the Cast list */
let castPick = null;
function castColorPicker(name, anchor){
  castPick?.remove();
  const box = document.createElement('div'); box.className = 'cast-pick'; castPick = box;
  const head = document.createElement('div'); head.className = 'cast-pick-h'; head.textContent = name; box.appendChild(head);
  const grid = document.createElement('div'); grid.className = 'cast-pick-g'; box.appendChild(grid);
  const cur = colorOf(name);
  FILM_STOCKS[stockId()].top.concat(stockMore(FILM_STOCKS[stockId()])).forEach(c => { const b = document.createElement('button'); b.style.background = c; b.title = c; if(c === cur) b.className = 'on'; b.onclick = () => { castCustom()[name] = c; done(); }; grid.appendChild(b); });
  const own = document.createElement('label'); own.className = 'cast-pick-own'; const inp = document.createElement('input'); inp.type = 'color'; inp.value = /^#/.test(cur) ? cur : '#888888'; inp.oninput = () => { castCustom()[name] = inp.value; scheduleSave(); refresh(); }; own.append(inp, document.createTextNode(' Any color'));
  const reset = document.createElement('button'); reset.className = 'cast-pick-r'; reset.textContent = 'Reset'; reset.onclick = () => { delete castCustom()[name]; done(); };
  const foot = document.createElement('div'); foot.className = 'cast-pick-f'; foot.append(own, reset); box.appendChild(foot);
  document.body.appendChild(box);
  const r = anchor.getBoundingClientRect(); box.style.left = Math.min(r.left, innerWidth - box.offsetWidth - 8) + 'px'; box.style.top = Math.min(r.bottom + 6, innerHeight - box.offsetHeight - 8) + 'px';
  function done(){ box.remove(); castPick = null; scheduleSave(); refresh(); }
  setTimeout(() => document.addEventListener('pointerdown', function off(e){ if(!box.contains(e.target)){ box.remove(); castPick = null; document.removeEventListener('pointerdown', off, true); } }, true));
}
function shuffleCastColors(){ state.extra = state.extra || {}; state.extra.castSeed = ((state.extra.castSeed || 0) + 1); paletteFor = null; scheduleSave(); refresh(); }
function hexHue(h){ if(h[0] !== '#') return +(h.match(/hsl\((\d+)/) || [0, 0])[1]; const r = parseInt(h.slice(1,3),16)/255, g = parseInt(h.slice(3,5),16)/255, b = parseInt(h.slice(5,7),16)/255, mx = Math.max(r,g,b), mn = Math.min(r,g,b), d = mx - mn; if(!d) return 0; let x = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return Math.round((x * 60 + 360) % 360); }
function hueOf(name){ const own = castCustom()[name]; if(own) return hexHue(own); const i = castMap()[name]; if(i != null) return hexHue(castSlotColor(i)); let h = 0; for(const c of name) h = (h * 31 + c.charCodeAt(0)) % 360; return h; }
let dragScene = null;
function sceneRange(b){
  const out = [b]; let n = b.nextElementSibling;
  while(n && n.dataset.t !== 'scene'){ out.push(n); n = n.nextElementSibling; }
  return out;
}
function moveScene(src, before){
  if(!src || src === before) return;
  commit();
  const part = sceneRange(src);
  if(before && part.includes(before)) return;
  const frag = document.createDocumentFragment(); part.forEach(x => frag.appendChild(x));
  if(before) ed.insertBefore(frag, before); else ed.appendChild(frag);
  refreshNow(); commit(); scheduleSave();
}
// On a phone, opening a script or going to a scene is for reading: mark the line, but leave the keyboard down until a tap.
// Asks the screen, not the phone class: the first script opens before that class is set.
const reading = () => !NATIVE && matchMedia('(max-width:600px)').matches && !document.body.classList.contains('ph-edit');
function rest(b){ ed.blur(); getSelection().removeAllRanges(); updateActive(b); }
function jumpTo(b){
  if(reading()) rest(b); else { ed.focus(); setCaret(b, 0); }
  const m = $('#main'); const r = b.getBoundingClientRect(), mr = m.getBoundingClientRect();
  m.scrollTop += r.top - mr.top - mr.height * 0.3;
  if(!reading()) updateActive();
  emit('jump', b);
}
function keepInView(b){
  const m = $('#main'); const r = b.getBoundingClientRect(), mr = m.getBoundingClientRect();
  if(state.opts.typewriter || document.body.classList.contains('typewriter')){
    const selection=getSelection();
    const range=selection.rangeCount && selection.getRangeAt(0);
    const line=range && range.collapsed && b.contains(range.startContainer) ? range.getBoundingClientRect() : null;
    m.scrollTop += (line?.height ? line.top : r.top) - (mr.top + mr.height * 0.45);
    return;
  }
  if(r.bottom > mr.bottom - 60) m.scrollTop += r.bottom - mr.bottom + 120;
  else if(r.top < mr.top + 20) m.scrollTop += r.top - mr.top - 60;
}
let lastActive = null, lastType = null, activePageMap = null;
function updateActive(at){
  const b = at || curBlock();
  if(lastActive && lastActive !== b) lastActive.classList.remove('active');
  if(!b) return;
  if(b === lastActive && lastType === b.dataset.t && activePageMap === refreshNow.pageOf && b.classList.contains('active'))return;
  lastType = b.dataset.t;
  activePageMap = refreshNow.pageOf;
  b.classList.add('active'); lastActive = b;
  const t = b.dataset.t;
  document.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c.dataset.t === t)); $('#ftType').textContent = LABEL[t];
  const pg = refreshNow.pageOf && refreshNow.pageOf.get(b); if(pg) $('#ftPage').textContent = MW.pagination?.last?.pages[pg-1]?.label || pg;
  // current scene
  let s = b; while(s && s.dataset.t !== 'scene') s = s.previousElementSibling;
  $('#ftScene').textContent = s && s.dataset.n ? String(s.dataset.n).padStart(2, '0') : '–';
  document.querySelectorAll('.scene-item').forEach(x => x.classList.toggle('cur', x._block === s));
}
document.addEventListener('selectionchange', () => { if(document.activeElement === ed){ updateActive(); if(sugg.open && curBlock() !== sugg.block) sugg.hide(); } });
ed.addEventListener('blur', () => setTimeout(() => sugg.hide(), 100));

/* ---------- Fountain ---------- */
function parseFountain(src){
  src = src.replace(/\r\n?/g,'\n').replace(/\/\*[\s\S]*?\*\//g,'');
  const lines = src.split('\n');
  const title = {}; let i = 0;
  // title page: key: value block at top
  if(/^\s*(title|credit|author|authors|source|draft date|date|contact)\s*:/i.test(lines[0] || '')){
    let key = null;
    for(; i < lines.length; i++){
      const l = lines[i]; if(!l.trim()) { i++; break; }
      const m = l.match(/^\s*([A-Za-z ]+):\s*(.*)$/);
      if(m && !/^\s{2,}|\t/.test(l)){ key = m[1].toLowerCase(); title[key] = m[2].trim(); }
      else if(key) title[key] = (title[key] ? title[key] + '\n' : '') + l.trim();
    }
  }
  const out = [];
  const isBlank = k => { if(k < 0 || k >= lines.length) return true; const t = lines[k].replace(/\[\[[\s\S]*?\]\]/g,'').trim(); return !t || /^=(?!=)/.test(t); };
  let inDialogue = false, pendingAct = null, pendingBreak = false;
  const lastScene = () => { for(let k = out.length - 1; k >= 0; k--) if(out[k].t === 'scene') return out[k]; return null; };
  const addMeta = (o, patch) => { o.m = Object.assign(o.m || {}, patch); };
  for(; i < lines.length; i++){
    let raw = lines[i];
    // [[notes]] attach to the element they sit in
    const notes = [];
    raw = raw.replace(/\s*\[\[([\s\S]*?)\]\]/g, (_, n) => { if(n.trim()) notes.push(n.trim()); return ''; });
    const l = raw.trim();
    if(!l){
      if(notes.length && out.length){ const o = out[out.length-1]; addMeta(o, {notes: (o.m && o.m.notes || []).concat(notes.map((text, k) => ({id: 'n' + Date.now().toString(36) + k + i, text, ts: Date.now(), done: false})))}); }
      if(!lines[i].trim()) inDialogue = false;
      continue;
    }
    if(/^={3,}$/.test(l)) { inDialogue = false; pendingBreak = true; continue; }       // page break
    if(/^#(?!#)/.test(l)) { pendingAct = l.replace(/^#+\s*/, ''); inDialogue = false; continue; }   // act
    if(/^#/.test(l)) { inDialogue = false; continue; }                                  // deeper sections
    if(/^=(?!=)/.test(l)) { const sc = lastScene(); if(sc) addMeta(sc, {synopsis: ((sc.m && sc.m.synopsis) ? sc.m.synopsis + ' ' : '') + l.replace(/^=\s*/, '')}); inDialogue = false; continue; }
    const before = out.length;
    const after = () => {
      const o = out[out.length-1];
      if(out.length > before || o){
        if(o && o.t === 'scene' && pendingAct){ addMeta(o, {act: pendingAct}); pendingAct = null; }
        if(o && pendingBreak && out.length > before){ addMeta(o, {pageBreak: true}); pendingBreak = false; }
        if(o && notes.length) addMeta(o, {notes: (o.m && o.m.notes || []).concat(notes.map((text, k) => ({id: 'n' + Date.now().toString(36) + k + i, text, ts: Date.now(), done: false})))});
      }
    };
    try { parseLine(); } finally { after(); }
    continue;
    function parseLine(){
    if(inDialogue){
      if(/^\(.*\)$/.test(l)) out.push({t:'parenthetical', x:l});
      else {
        const last = out[out.length-1];
        if(last && last.t === 'dialogue' && raw.startsWith('  ') === false && false) last.x += '\n' + l;
        else if(last && last.t === 'dialogue') last.x += ' ' + l;
        else out.push({t:'dialogue', x:l});
      }
      return;
    }
    if(l.startsWith('!')){ out.push({t:'action', x:l.slice(1)}); return; }
    if(/^\.[^.]/.test(l)){ out.push({t:'scene', x:l.slice(1).replace(/\s*#.*#$/,'')}); return; }
    if(SCENE_RE.test(l) && isBlank(i+1)){ out.push({t:'scene', x:l.replace(/\s*#.*#$/,'')}); return; }
    if(l.startsWith('>') && l.endsWith('<')){ out.push({t:'action', x:l.slice(1,-1).trim(), m:{align:'center'}}); return; }
    if(l.startsWith('>')){ out.push({t:'transition', x:l.slice(1).trim()}); return; }
    if(/^[A-Z0-9 .'\-]+TO:$/.test(l) && isBlank(i-1) && isBlank(i+1)){ out.push({t:'transition', x:l}); return; }
    const forcedChar = l.startsWith('@');
    const nm = forcedChar ? l.slice(1) : l;
    if((forcedChar || (/[A-Z]/.test(nm) && nm.replace(/\(.*?\)/g,'') === nm.replace(/\(.*?\)/g,'').toUpperCase())) && isBlank(i-1) && !isBlank(i+1)){
      const dual = /\^$/.test(nm.trim()); // Fountain dual dialogue: "LEE ^"
      out.push(dual ? {t:'character', x:nm.trim().replace(/\s*\^$/, ''), m:{dual:true}} : {t:'character', x:nm.trim()}); inDialogue = true; return;
    }
    const last = out[out.length-1];
    if(last && last.t === 'action' && !isBlank(i-1)) last.x += '\n' + raw.replace(/^\s+/,'');
    else out.push({t:'action', x:raw.replace(/^\s{0,4}/,'')});
    }
  }
  return {title, blocks: out};
}
function toFountain(arr, title){
  let s = '';
  if(title){
    const map = [['Title','title'],['Credit','credit'],['Author','author'],['Source','source'],['Draft date','date'],['Contact','contact']];
    const lines = map.filter(([,k]) => title[k]).map(([lab,k]) => {
      const v = title[k]; return v.includes('\n') ? lab + ':\n' + v.split('\n').map(x => '    ' + x).join('\n') : lab + ': ' + v;
    });
    if(lines.length) s += lines.join('\n') + '\n\n';
  }
  const marked = o => {
    let x = o.x.replace(/([*_\\])/g, '\\$1');
    if(!o.r || !o.r.length) return x;
    // rebuild from runs, escaping literal * and _
    const esc = t => t.replace(/([*_\\])/g, '\\$1');
    let out = '', k = 0;
    [...o.r].sort((a, b) => a[0] - b[0]).forEach(([a, z, f]) => {
      out += esc(o.x.slice(k, a));
      const open = (f.includes('u') ? '_' : '') + (f.includes('b') && f.includes('i') ? '***' : f.includes('b') ? '**' : f.includes('i') ? '*' : '');
      const close = open.split('').reverse().join('');
      const inner = o.x.slice(a, z);
      const lead = inner.match(/^\s*/)[0], trail = inner.match(/\s*$/)[0], core = inner.trim();
      out += core ? lead + open + esc(core) + close + trail : inner; k = z;
    });
    return out + esc(o.x.slice(k));
  };
  arr.forEach((o, idx) => {
    const x = marked(o); const prev = arr[idx-1];
    const tight = prev && (o.t === 'dialogue' || o.t === 'parenthetical') && ['character','dialogue','parenthetical'].includes(prev.t);
    if(idx > 0) s += tight ? '\n' : '\n\n';
    const m = o.m || {};
    if(m.pageBreak && idx > 0) s += '===\n\n';
    if(o.t === 'scene' && m.act) s += '# ' + m.act + '\n\n';
    if(o.t === 'scene') s += (SCENE_RE.test(x) ? '' : '.') + x;
    else if(o.t === 'shot') s += x;
    else if(o.t === 'character') s += (x === x.toUpperCase() && /[A-Z]/.test(x) ? '' : '@') + x + (m.dual ? ' ^' : ''); // ^ = dual dialogue
    else if(o.t === 'transition') s += (/TO:$/.test(x) ? '' : '> ') + x;
    else if(o.t === 'parenthetical') s += (x.startsWith('(') ? '' : '(') + x + (x.endsWith(')') ? '' : ')');
    else if(o.t === 'action' && m.align === 'center') s += '> ' + x + ' <';
    else if(o.t === 'action'){
      const looksSpecial = (x === x.toUpperCase() && /[A-Z]/.test(x)) || SCENE_RE.test(x) || /^[.>@!#=~]/.test(x);
      s += (looksSpecial ? '!' : '') + x;
    }
    else s += x;
    if(Array.isArray(m.notes)) m.notes.filter(n => n && n.text && !n.done).forEach(n => { s += ' [[' + n.text.replace(/\]\]/g, '] ]') + ']]'; });
    if(o.t === 'scene' && m.synopsis) s += '\n= ' + m.synopsis.replace(/\n+/g, ' ');
  });
  return s + '\n';
}

/* ---------- FDX ---------- */
const FDX_IN = {'Scene Heading':'scene','Action':'action','Character':'character','Dialogue':'dialogue','Parenthetical':'parenthetical','Transition':'transition','Shot':'shot','General':'action'};
const FDX_OUT = Object.fromEntries(Object.entries(FDX_IN).filter(([k]) => k !== 'General').map(([k,v]) => [v,k]));
const esc = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function parseFdx(xml){
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const content = [...doc.documentElement.children].find(n => n.tagName === 'Content');
  const out = [];
  if(content) [...content.children].filter(n => n.tagName === 'Paragraph').forEach(p => {
    const x = [...p.getElementsByTagName('Text')].map(t => t.textContent).join('');
    out.push({t: FDX_IN[p.getAttribute('Type')] || 'action', x});
  });
  const title = {};
  const tp = doc.getElementsByTagName('TitlePage')[0];
  if(tp){
    const paras = [...tp.getElementsByTagName('Paragraph')].map(p => [...p.getElementsByTagName('Text')].map(t => t.textContent).join('').trim()).filter(Boolean);
    if(paras[0]) title.title = paras[0];
    const wi = paras.findIndex(x => /^(written|screenplay|story|teleplay)\b/i.test(x));
    if(wi > 0){ title.credit = paras[wi]; if(paras[wi+1]) title.author = paras[wi+1]; }
  }
  return {title, blocks: out};
}
function scaledCoverPicture(picture){
  const scale=Math.min(picture.scale || 1,468/picture.width);
  return {...picture,width:picture.width*scale,height:picture.height*scale};
}
function fdxImagePlacements(){
  const live=MW.blocks(), indices=new Map(live.map((b,i)=>[b,i])), placements=new Map();
  if(!live.some(b=>b.querySelector('img'))) return placements;
  for(const page of MW.pagination.layout(live,{contd:MW.pagination.contd}).pages){
    let previous=null;
    for(const row of page.rows){
      if(!row.picture){previous=null;continue;}
      const index=indices.get(row.b), m=MW.getMeta(row.b),display=row.pictureDisplay || row.picture;
      const paired=previous && index===previous.index+1 && ((row.pointY!=null && previous.y!=null && Math.abs(row.pointY-previous.y)<3) ||
        (m.picture.pairId && m.picture.pairId===previous.pairId));
      const placement={width:display.width,height:display.height,x:row.pictureX,index,
        y:row.pointY,pairId:m.picture.pairId,first:paired?previous.first:index};
      placements.set(index,placement);previous=placement;
    }
  }
  return placements;
}
/* Final Draft 13's own settings, as in a file it wrote (element formatting, page, header, (MORE)/(CONT'D), scene numbers,
   SmartType lists, revision colors). Two changes so Final Draft lays the script out the way Movie Writer prints it:
   bold scene headings and two blank lines before a shot. A script that came from Final Draft keeps its own settings. */
const FD_FONT = (style='', font='Courier Final Draft', size='12', color='#000000000000') => '<FontSpec AdornmentStyle="0" Background="#FFFFFFFFFFFF" Color="'+color+'" Font="'+font+'" RevisionID="0" Size="'+size+'" Style="'+style+'"/>';
// type, style, font, size, color, alignment, first indent, left, right, space before, new page, paginate as, return key, shortcut, Windows shortcut, outline can hide, outline level
const FD_ELEMENTS = [
  ['General','','Courier Final Draft','12','#000000000000','Left','0.00','1.50','7.50','0','No','General','General','0','0','No','1'],
  ['Scene Heading','Bold+AllCaps','Courier Final Draft','12','#000000000000','Left','0.00','1.50','7.50','24','No','Scene Heading','Action','1','1','No','2'],
  ['Action','','Courier Final Draft','12','#000000000000','Left','0.00','1.50','7.50','12','No','Action','Action','2','2','No','1'],
  ['Character','AllCaps','Courier Final Draft','12','#000000000000','Left','0.00','3.50','7.25','12','No','Character','Dialogue','3','3','No','1'],
  ['Parenthetical','','Courier Final Draft','12','#000000000000','Left','-0.10','3.00','5.50','0','No','Parenthetical','Dialogue','4','4','No','1'],
  ['Dialogue','','Courier Final Draft','12','#000000000000','Left','0.00','2.50','6.00','0','No','Dialogue','Action','5','5','No','1'],
  ['Transition','AllCaps','Courier Final Draft','12','#000000000000','Right','0.00','5.50','7.10','12','No','Transition','Scene Heading','6','6','No','1'],
  ['Shot','AllCaps','Courier Final Draft','12','#000000000000','Left','0.00','1.50','7.50','24','No','Scene Heading','Action','7','7','No','1'],
  ['Cast List','AllCaps','Courier Final Draft','12','#000000000000','Left','0.00','1.50','7.50','0','No','Action','Action','8','8','No','1'],
  ['New Act','Bold+Underline+AllCaps','Courier Final Draft','12','#000000000000','Center','0.00','1.00','7.50','12','Yes','Scene Heading','Scene Heading','9','9','No','6'],
  ['Sequence','Bold+Underline+AllCaps','Courier Final Draft','12','#000000000000','Left','0.00','1.25','7.50','24','No','Scene Heading','Scene Heading','Ctrl+8','Shift+8','No','4'],
  ['End of Act','Bold+Underline+AllCaps','Courier Final Draft','12','#000000000000','Center','0.00','1.00','7.50','24','No','Character','New Act','Ctrl+9','Shift+9','No','6'],
  ['Summary','HiddenText','Arial','12','#87878F8FE0E0','Left','0.00','0.88','7.50','12','No','Outline Body','Summary','Ctrl+0','Shift+0','Yes','0'],
  ['Outline 1','Bold+HiddenText','Arial','16','#87878F8FE0E0','Left','0.00','0.88','7.50','16','No','Outline','Summary','Ctrl+1','Shift+1','Yes','7'],
  ['Outline 2','Bold+HiddenText','Arial','14','#87878F8FE0E0','Left','0.00','1.12','7.50','14','No','Outline','Summary','Ctrl+2','Shift+2','Yes','5'],
  ['Outline 3','Bold+HiddenText','Arial','12','#87878F8FE0E0','Left','0.00','1.38','7.50','12','No','Outline','Summary','Ctrl+3','Shift+3','Yes','3'],
  ['Note','Italic+HiddenText','Arial','12','#87878F8FE0E0','Left','0.00','1.62','7.50','12','No','Outline','Summary','Ctrl+4','Shift+4','Yes','1'],
];
const FD_PARA = (al, left, right, extra='') => '<Paragraph Alignment="'+al+'" FirstIndent="0.00" Leading="Regular" LeftIndent="'+left+'" OutlineLevel="1" RightIndent="'+right+'" SpaceBefore="0" Spacing="1" StartsNewPage="No"'+extra;
const FD_TEXT = '<Text AdornmentStyle="0" Background="#FFFFFFFFFFFF" Color="#000000000000" Font="Courier Final Draft" RevisionID="0" Size="12" Style="">';
const FD_LABEL = type => '<DynamicLabel AdornmentStyle="0" Background="#RRRRGGGGBBBB" Color="#000000000000" Font="Courier Final Draft" RevisionID="0" Size="12" Style="" Type="'+type+'"/>';
const FD_HEADER = '<HeaderAndFooter FooterFirstPage="Yes" FooterVisible="No" HeaderFirstPage="No" HeaderVisible="Yes" StartingPage="1"><Header>'+FD_PARA('Left','1.25','-1.00','>')+
  FD_TEXT+'\t</Text>'+FD_LABEL('Collated Revisions')+FD_TEXT+'\t</Text>'+FD_LABEL('Page #')+FD_TEXT+'.</Text><Tabstops><Tabstop Position="4.50" Type="Center"/><Tabstop Position="7.25" Type="Right"/></Tabstops></Paragraph></Header>'+
  '<Footer>'+FD_PARA('Right','1.25','-1.25','>')+FD_TEXT+' </Text></Paragraph></Footer></HeaderAndFooter>';
const FD_TITLE_HEADER = '<HeaderAndFooter FooterFirstPage="Yes" FooterVisible="No" HeaderFirstPage="No" HeaderVisible="Yes" StartingPage="1"><Header>'+FD_PARA('Right','1.25','-1.25','>')+
  FD_LABEL('Page #')+FD_TEXT+'.</Text></Paragraph></Header><Footer>'+FD_PARA('Right','1.25','-1.25','/>')+'</Footer></HeaderAndFooter>';
const FD_PAGE = '<PageLayout BackgroundColor="#FFFFFFFFFFFF" BottomMargin="72" BreakDialogueAndActionAtSentences="Yes" DocumentLeading="Normal" FooterMargin="36" ForegroundColor="#000000000000" HeaderMargin="36" InvisiblesColor="#808080808080" TopMargin="72" UsesSmartQuotes="Yes"><PageSize Height="11.00" Width="8.50"/><AutoCastList AddParentheses="Yes" AutomaticallyGenerate="Yes" CastListElement="Cast List"/></PageLayout>';
const FD_MORES = contd => '<MoresAndContinueds>'+FD_FONT()+'<DialogueBreaks AutomaticCharacterContinueds="'+(contd?'Yes':'No')+'" BottomOfPage="Yes" DialogueBottom="(MORE)" DialogueTop="(CONT\'D)" TopOfNext="Yes"/><SceneBreaks ContinuedNumber="No" SceneBottom="(CONTINUED)" SceneBottomOfPage="No" SceneTop="CONTINUED:" SceneTopOfNext="No"/></MoresAndContinueds>';
const FD_SCENE_NUMBERS = '<SceneNumberOptions LeftLocation="0.75" NumberScheme="1A" RightLocation="7.38" ShowNumbersOnLeft="Yes" ShowNumbersOnRight="Yes">'+FD_FONT()+'</SceneNumberOptions>';
const FD_SMART = {Characters:[], Extensions:['(V.O.)','(O.S.)','(O.C.)',"(CONT'D)"], SceneIntros:['INT','EXT','I/E'], Locations:[],
  TimesOfDay:['DAY','NIGHT','AFTERNOON','MORNING','EVENING','LATER','MOMENTS LATER','CONTINUOUS','THE NEXT DAY','MAGIC HOUR','DAWN','DUSK','SAME','SAME TIME'],
  Transitions:['CUT TO:','FADE IN:','FADE OUT.','FADE TO:','DISSOLVE TO:','BACK TO:','MATCH CUT TO:','JUMP CUT TO:','FADE TO BLACK.','SMASH CUT TO:','CUT TO BLACK.','TIME CUT:'],
  SceneIntrosSeparator:'. ', TimesOfDaySeparator:' - '};
const FD_SMART_ITEM = {Characters:'Character', Extensions:'Extension', SceneIntros:'SceneIntro', Locations:'Location', TimesOfDay:'TimeOfDay', Transitions:'Transition'};
const FD_REVISION_COLORS = ['Blue','Pink','Yellow','Green','Goldenrod','Buff','Salmon','Cherry','Tan','2nd White','2nd Blue','2nd Pink','2nd Yellow','2nd Green','2nd Goldenrod','2nd Buff','2nd Salmon','2nd Cherry','2nd Tan'];
// board scene colors as Final Draft writes colors (16 bits per channel)
const FD_SCENE_COLOR = {red:'#FFFF5F5F5757',amber:'#FFFFB3B33B3B',green:'#5252C8C87A7A',cyan:'#4A4AC4C4D9D9',blue:'#5A5A8E8EF2F2',violet:'#A0A07272F0F0',pink:'#F7F77C7CBDBD'};
// where Final Draft puts each top-level part, for parts a file did not have
const FD_ORDER = ['DocumentRef','Content','Watermarking','HeaderAndFooter','SpellCheckIgnoreLists','PageLayout','WindowState','TextState','UserDocumentData','ElementSettings','TitlePage','ScriptNoteDefinitions','UnanchoredScriptNotes','SmartType','MoresAndContinueds','LockedPages','Revisions','DeletedText','SplitState','Macros','Actors','Cast','SceneNumberOptions','CastList','CharacterHighlighting','ScriptNavigatorPreferences','CharacterNavigatorPreferences','TagsNavigatorPreferences','AltCollection','TargetScriptLength','ListItems','DisplayBoards','Writers','WriterMarkup','TagData','Characters','ScriptNotes','Navigator','Images','Outlines'];
// SmartType: the file's own lists (or Final Draft's), plus every name, extension, location, time and transition in the script
function fdxSmartType(arr, saved){
  const lists = {}, seen = {};
  const add = (k, v) => { v = String(v || '').replace(/\s+/g, ' ').trim(); const key = v.toUpperCase(); if(!v || (seen[k] ||= new Set()).has(key)) return; seen[k].add(key); (lists[k] ||= []).push(v); };
  for(const k of Object.keys(FD_SMART_ITEM)) (saved?.[k] || FD_SMART[k]).forEach(v => add(k, v));
  for(const b of arr){
    const x = (b.x || '').trim(); if(!x) continue;
    if(b.t === 'character'){ add('Characters', x.replace(/\s*\^$/, '').replace(/\s*\(.*$/, '')); (x.match(/\([^()]*\)/g) || []).forEach(e => add('Extensions', e.toUpperCase())); }
    else if(b.t === 'transition') add('Transitions', x.toUpperCase());
    else if(b.t === 'scene'){
      const m = /^(INT\.?\s*\/\s*EXT|EXT\.?\s*\/\s*INT|I\/E|INT|EXT|EST)\.?\s+(.*)$/i.exec(x.toUpperCase().replace(/^\.(?=\S)/, ''));
      if(!m) continue;
      add('SceneIntros', m[1].replace(/\s+/g, ''));
      const at = m[2].lastIndexOf(' - ');
      if(at > 0){ add('Locations', m[2].slice(0, at)); add('TimesOfDay', m[2].slice(at + 3).replace(/\s*\(.*$/, '')); }
      else add('Locations', m[2]);
    }
  }
  return '<SmartType>'+Object.entries(FD_SMART_ITEM).map(([k, item]) => {
    const sep = k + 'Separator', separator = saved ? saved[sep] : FD_SMART[sep];
    const open = '<'+k+(separator != null ? ' Separator="'+esc(separator)+'"' : '');
    return lists[k]?.length ? open+'>'+lists[k].map(v => '<'+item+'>'+esc(v)+'</'+item+'>').join('')+'</'+k+'>' : open+'/>';
  }).join('')+'</SmartType>';
}
const fdStamp = ts => { const d = new Date(Number(ts) || Date.now()), p = n => String(n).padStart(2, '0'); return d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+'T'+p(d.getHours())+p(d.getMinutes())+p(d.getSeconds()); };
// counted like Final Draft counts text positions: outline paragraphs kept as notes still take their place
const fdxOutlineLength = (b, after) => (b.m?.notes || []).filter(n => n?.fdx?.type && !!n.fdx.after === after).reduce((s, n) => s + (n.text || '').length + 1, 0);
function toFdx(arr, title = {}, locks = [], placements = new Map(), revisionSets = null, kept = null, options = {}){
  const fdx = kept && typeof kept === 'object' && Array.isArray(kept.order) ? kept : null;
  const version = fdx?.version || '6', withIds = Number(version) >= 6;
  // Final Draft writes attributes in alphabetical order; ours (mw:) go last
  const attrs = o => Object.keys(o).filter(k => o[k] != null).sort((a, z) => (a.startsWith('mw:') - z.startsWith('mw:')) || (a < z ? -1 : a > z ? 1 : 0)).map(k => ' '+k+'="'+esc(String(o[k]))+'"').join('');
  const attr = (name,value) => value == null || value === '' ? '' : ' '+name+'="'+esc(String(value))+'"';
  const styles = {b:'Bold',i:'Italic',u:'Underline',s:'Strikeout'};
  const usedIds = new Set();
  const paragraphId = id => { if(!withIds) return undefined; if(!id || usedIds.has(id)) id = crypto.randomUUID(); usedIds.add(id); return id; };
  // Revision marks are character ranges [start,end,set] (meta.rr); older documents
  // carry one set per paragraph (meta.rev) or the runs of an imported FDX.
  function revisionRunsOf(b){
    const m=b.m || {}, x=b.x || '';
    const raw=Array.isArray(m.rr) ? m.rr : m.fdxRevisions && m.fdxRevisions.text===x && m.fdxRevisions.active===m.rev ? m.fdxRevisions.runs : m.rev ? [[0,x.length,m.rev]] : [];
    return raw.filter(r=>r && typeof r[2]==='string').map(([a,z,n])=>[Math.max(0,Math.min(x.length,a|0)),Math.max(0,Math.min(x.length,z|0)),n]).filter(([a,z])=>z>a);
  }
  const setList=(revisionSets?.sets || []).map(s=>({...s}));
  for(const b of arr) for(const r of revisionRunsOf(b)) if(!setList.some(s=>s.name===r[2])) setList.push({name:r[2]});
  const revisionNames=setList.map(s=>s.name);
  const PAPER={White:'FFFFFFFFFFFF',Blue:'C6C6EDEDFEFE',Pink:'FDFDCCCCD4D4',Yellow:'FDFDFFFFABAB',Green:'D1D1FEFED0D0',Goldenrod:'FAFACDCD3939',Buff:'FCFCEDED9D9D',Salmon:'F8F8AEAE8E8E',Cherry:'FBFBA4A4B4B4',Tan:'FDFDF1F1C7C7'};
  const paperOf=name=>'#'+(PAPER[String(name).replace(/^(?:double|triple|quadruple|2nd|3rd|4th)\s+/i,'').replace(/^./,c=>c.toUpperCase())] || PAPER.White);
  const fdDate=iso=>{const d=/^(\d{4})-(\d\d)-(\d\d)$/.exec(iso || '');return d ? d[2]+'/'+d[3]+'/'+d[1].slice(2) : '';};
  const images=[];
  // Final Draft packs little-endian four-byte words into five XML-safe base85 digits.
  function pictureNode(p,display=p,offset=null){
    const raw=atob(p.src.slice(p.src.indexOf(',')+1));
    const id=crypto.randomUUID();
    const chunks=[];
    for(let i=0;i<raw.length;i+=4){
      let word=((raw.charCodeAt(i)||0) | (raw.charCodeAt(i+1)<<8) | (raw.charCodeAt(i+2)<<16) | (raw.charCodeAt(i+3)<<24))>>>0;
      if(!word){chunks.push('~');continue;}
      let digits='';
      for(let k=0;k<5;k++){
        const ch=String.fromCharCode(33+word%85);
        digits=({'&':'v','<':'w','>':'x'}[ch] || ch)+digits;
        word=Math.floor(word/85);
      }
      chunks.push(digits);
    }
    images.push('<Image'+attr('Id',id)+attr('Length',raw.length)+' Path="">'+chunks.join('')+'</Image>');
    return '<Picture'+attr('Id',id)+attr('Width',Math.max(1,Math.round(display.width)))+attr('Height',Math.max(1,Math.round(display.height)))+attr('mw:Width',display.width)+attr('mw:Height',display.height)+attr('mw:Scale',p.scale)+attr('mw:Offset',offset)+'/>';
  }
  // Final Draft keeps script notes inside the paragraph they belong to
  function noteNode(n){
    const a={Author:'',Color:'#000000000000',DateModified:fdStamp(n.ts),DateTime:fdStamp(n.ts),Name:'',Type:'',...(n.fdx?.a || {})};
    return '<ScriptNote'+attrs(a)+'>'+String(n.text).split('\n').map(line=>'<Paragraph Alignment="Left" FirstIndent="0.00" Leading="Regular" LeftIndent="0.00" RightIndent="1.39" SpaceBefore="0" Spacing="1" StartsNewPage="No"><Text AdornmentStyle="0" Background="#FFFFFFFFFFFF" Color="#000000000000" Font="Arial" RevisionID="0" Size="12" Style="">'+esc(line)+'</Text></Paragraph>').join('')+'</ScriptNote>';
  }
  // Outline 1-3, Summary, Sequence and Note paragraphs came in as notes; they go back as their own paragraphs
  const outlineParagraphs=(b,after)=>(b.m?.notes || []).filter(n=>n?.fdx?.type && n.text && !!n.fdx.after===after)
    .map(n=>{const {id,...a}=n.fdx.a || {};return '<Paragraph'+attrs({...a,Type:n.fdx.type,id:paragraphId(id)})+'><Text'+attrs(n.fdx.t || {})+'>'+esc(n.text)+'</Text></Paragraph>';});
  function sceneProperties(b){
    const m=b.m || {}, scene=m.fdx?.scene, synopsis=m.synopsis || '', color=FD_SCENE_COLOR[m.color];
    if(scene){
      const a={...scene.a};let inner=scene.inner || '';
      if(synopsis!==(scene.syn || '')){a.Title=synopsis;inner=inner.replace(/<Summary[\s>\/][\s\S]*?(?:<\/Summary>|\/>)/g,'');}
      if(color) a.Color=color;
      return '<SceneProperties'+attrs(a)+(inner ? '>'+inner+'</SceneProperties>' : '/>');
    }
    return synopsis || color ? '<SceneProperties'+attrs({Color:color,Title:synopsis || undefined})+'/>' : '';
  }
  function paragraph(b,index){
    const m=b.m || {}, x=b.x || '', fx=m.fdx || {};
    const cuts=new Set([0,x.length]);
    const revisionRuns=revisionRunsOf(b);
    // Final Draft text details (font, size, color, hidden text) by run while the words are unchanged, else the first run's
    const saved=fx.runs && Array.isArray(fx.runs.r) ? fx.runs : null, same=saved && saved.x===x;
    for(const [a,z] of [...(b.r || []),...revisionRuns,...(same ? saved.r : [])]){ cuts.add(Math.min(x.length,Math.max(0,a)));cuts.add(Math.min(x.length,Math.max(0,z))); }
    const points=[...cuts].sort((a,z)=>a-z);
    let body='';
    for(let i=1;i<points.length;i++){
      const a=points[i-1],z=points[i];
      const run=(b.r || []).find(r=>r[0]<=a && r[1]>=z);
      let extra=(same ? saved.r.find(r=>r[0]<=a && r[1]>=z)?.[2] : saved?.r[0]?.[2]) || {};
      if(!same && extra.Style){ const {Style,...rest}=extra; extra=rest; }
      const style=[...Array.from(run?.[2] || '').map(k=>styles[k]).filter(Boolean),...(extra.Style ? extra.Style.split('+') : [])].join('+');
      // overlapping sets: the latest one owns the text
      const id=revisionRuns.filter(r=>r[0]<=a && r[1]>=z).reduce((n,r)=>Math.max(n,revisionNames.indexOf(r[2])+1),0);
      const full=Object.keys(extra).some(k=>k!=='Style');
      body+='<Text'+attrs({...extra,Font:same ? extra.Font : m.fontOverride || extra.Font,RevisionID:revisionNames.length ? id : full ? '0' : undefined,Style:style || (full ? '' : undefined)})+'>'+esc(x.slice(a,z))+'</Text>';
    }
    if(m.picture){
      const display=placements.get(index) || {width:m.picture.width*(m.picture.scale||1),height:m.picture.height*(m.picture.scale||1)};
      body+=pictureNode(m.picture,display);
    }
    const choice=m.picture ? (m.picture.justify || m.align || 'center') : m.align;
    const p={...(fx.p || {})};
    if(choice) p.Alignment=choice[0].toUpperCase()+choice.slice(1);
    else if(/^(center|right)$/i.test(p.Alignment || '')) delete p.Alignment;
    const type=fx.type && (FDX_IN[fx.type] || 'action')===b.t ? fx.type : FDX_OUT[b.t] || 'Action';
    Object.assign(p,{Type:type,Number:m.sn || undefined,StartsNewPage:m.pageBreak?'Yes':undefined,id:paragraphId(p.id)});
    const notes=(m.notes || []).filter(n=>n && n.text && !n.fdx?.type).map(noteNode).join('');
    const head=b.t==='scene' ? sceneProperties(b) : '';
    return [...outlineParagraphs(b,false),'<Paragraph'+attrs(p)+'>'+head+notes+(body || '<Text/>')+(fx.kids || '')+'</Paragraph>',...outlineParagraphs(b,true)].join('\n    ');
  }
  const body=[];
  for(let i=0;i<arr.length;){
    let j=i+1;
    if(arr[i].t==='character'){
      while(j<arr.length && ['dialogue','parenthetical'].includes(arr[j].t)) j++;
      if(arr[j]?.t==='character' && arr[j].m?.dual){
        j++;
        while(j<arr.length && ['dialogue','parenthetical'].includes(arr[j].t)) j++;
        body.push('<Paragraph'+attrs({id:paragraphId()})+'><DualDialogue>'+arr.slice(i,j).map(paragraph).join('')+'</DualDialogue></Paragraph>');i=j;continue;
      }
    }
    const entry=placements.get(i);
    if(entry && placements.get(i+1)?.first===i){
      const scale=arr[i].m.picture.scale || 1, align=arr[i].m.picture.justify || arr[i].m.align || 'center';
      let content=pictureNode(arr[i].m.picture,entry,0),right=entry.x+entry.width;
      while(j<arr.length && placements.get(j)?.first===i){
        const d=placements.get(j), gap=Math.max(.01,d.x-right);
        content+='<Text'+attr('Font','Courier Final Draft')+attr('Size',(gap/0.6).toFixed(3))+'> </Text>'+pictureNode(arr[j].m.picture,d,(d.x-entry.x)/scale);
        right=d.x+d.width;j++;
      }
      body.push('<Paragraph'+attrs({Alignment:align[0].toUpperCase()+align.slice(1),LeftIndent:'1.50',RightIndent:'7.50',Type:'Action',id:paragraphId()})+'>'+content+'</Paragraph>');i=j;continue;
    }
    body.push(paragraph(arr[i],i));i++;
  }
  const cover=title.importedLines || ['title','credit','author','source','date','contact'].filter(k=>title[k]).flatMap(k=>title[k].split('\n').map(text=>({text,bookmark:k,alignment:['date','contact'].includes(k)?'left':'center'})));
  const tp=cover.map(line=>{
    const picture=line.picture, align=picture?.justify || line.alignment || 'left';
    const display=picture ? scaledCoverPicture(picture) : null;
    // the title page's own runs (font, size, bold, color) while its words are unchanged
    const spans=Array.isArray(line.spans) && line.spans.length && line.spans.map(s=>s.text || '').join('').trim()===String(line.text || '').trim() ? line.spans : null;
    const inner=picture ? pictureNode(picture,display) : spans ? spans.map(s=>'<Text'+attrs({Color:s.color || undefined,Font:s.font || line.fontName || undefined,Size:s.size || line.pointSize || undefined,Style:s.style ?? undefined})+'>'+esc(s.text || '')+'</Text>').join('')
      : '<Text'+attr('Font',line.fontName)+attr('Size',line.pointSize)+'>'+esc(line.text || '')+'</Text>';
    const num=(v,d)=>Number.isFinite(Number(v)) && v!=null && v!=='' ? Number(v).toFixed(2) : d;
    return '<Paragraph'+attrs({Alignment:align==='centre'?'Center':align.replace(/^./,c=>c.toUpperCase()),FirstIndent:'0.00',Leading:'Regular',LeftIndent:num(line.leftIn,'1.00'),RightIndent:num(line.rightIn,'7.50'),
      SpaceBefore:Number.isFinite(Number(line.before)) && line.before!=null ? String(line.before) : '0',Spacing:'1',StartsNewPage:line.newPage?'Yes':'No','mw:Bookmark':line.bookmark || undefined})+'>'+inner+'</Paragraph>';
  }).join('\n    ');
  // Final Draft keeps the date in the set name ("Blue Rev. (12/15/26)") and the paper color in PageColor.
  // After the script's own sets come the rest of the file's (or Final Draft's) revision colors, unused.
  const setKey=name=>String(name || '').replace(/\s+Rev\..*$/i,'').trim().replace(/^2nd\s+/i,'Double ').replace(/^3rd\s+/i,'Triple ').replace(/^4th\s+/i,'Quadruple ').toLowerCase();
  const template=(fdx?.revisions?.sets || FD_REVISION_COLORS.map(c=>({FullRevision:'No',Mark:'*',Name:c+' Rev. (mm/dd/yy)',PageColor:paperOf(c),Style:''})))
    .filter(r=>!revisionNames.some(n=>setKey(n)===setKey(r.Name)));
  const revisions=setList.map((s,i)=>'<Revision Color="#000000000000" FullRevision="No"'+attr('ID',i+1)+' Mark="*"'+attr('Name',s.name+' Rev.'+(s.date?' ('+fdDate(s.date)+')':''))+attr('PageColor',paperOf(s.name))+' Style=""'+attr('mw:Set',s.name)+attr('mw:Date',s.date)+attr('mw:Issued',s.issued?'Yes':'')+attr('mw:Pages',(s.pages || []).join(','))+'/>')
    .concat(template.map((r,i)=>'<Revision'+attrs({...r,ID:setList.length+i+1})+'/>')).join('');
  const activeSet=Math.max(1,revisionNames.indexOf(revisionSets?.current)+1 || revisionNames.length);
  const revisionsHead='<Revisions'+attr('ActiveSet',activeSet)+attr('Location',setList.length ? '7.55' : fdx?.revisions?.a?.Location || '7.75')+attr('RevisionMode',revisionSets?.on?'Yes':'No')+attr('RevisionsShown',revisionSets?.show==='all'?'All':'Active')+attr('ShowAllMarks',revisionSets?.show==='all'?'Yes':'No')+attr('ShowAllSets',revisionSets?.show==='all'?'Yes':'No')+attr('ShowPageColor',revisionSets?.paper?'Yes':'No')+'>';
  const starts=[0];
  for(const b of arr){ starts[starts.length-1]+=fdxOutlineLength(b,false); starts.push(starts.at(-1)+(b.m?.picture ? 1 : b.x.length)+1+fdxOutlineLength(b,true)); }
  let lastPosition=-1;
  const locked=locks.map((anchor,i)=>{
    if(!Number.isInteger(anchor.index) || anchor.index<0 || anchor.index>arr.length) throw Error('A locked page could not be located in this draft.');
    const length=arr[anchor.index]?.x.length || 0;
    if(!Number.isInteger(anchor.offset) || anchor.offset<0 || anchor.offset>length) throw Error('A locked page offset is outside its paragraph.');
    const pos=starts[anchor.index]+anchor.offset;
    if(pos<lastPosition) throw Error('Locked page positions are out of order.');
    lastPosition=pos;
    return '<LockedPage'+attr('Deleted',anchor.deleted?1:0)+attr('LevelIndex',anchor.levelIndex ?? i)+attr('LockLevel',anchor.level ?? (/^[0-9]+[A-Z]+$/.test(anchor.label)?1:0))+attr('PageNumber',anchor.label)+attr('Position',pos)+'/>';
  }).join('');
  const sections={
    Content:'<Content>\n    '+body.join('\n    ')+'\n  </Content>',
    TitlePage:'<TitlePage>'+(fdx?.titleHeader || FD_TITLE_HEADER)+'<Content>\n    '+tp+'\n  </Content></TitlePage>',
    SmartType:fdxSmartType(arr,fdx?.smart),
    Revisions:revisionsHead+revisions+'</Revisions>',
    LockedPages:locked ? '<LockedPages>'+locked+'</LockedPages>' : '<LockedPages/>',
    Images:images.length ? '<Images>'+images.join('')+'</Images>' : '',
  };
  // parts this file lacks get Final Draft's defaults; everything else Final Draft wrote is kept as it was
  const defaults={HeaderAndFooter:FD_HEADER,PageLayout:FD_PAGE,ElementSettings:FD_ELEMENTS.map(([type,style,font,size,color,al,fi,li,ri,sb,np,pag,ret,sc,wsc,hide,lvl])=>
      '<ElementSettings Type="'+esc(type)+'">'+FD_FONT(style,font,size,color)+'<ParagraphSpec Alignment="'+al+'" FirstIndent="'+fi+'" Leading="Regular" LeftIndent="'+li+'" RightIndent="'+ri+'" SpaceBefore="'+sb+'" Spacing="1" StartsNewPage="'+np+'" Type="'+esc(type)+'"/>'+
      '<Behavior PaginateAs="'+pag+'" ReturnKey="'+ret+'" Shortcut="'+sc+'" WinShortcut="'+wsc+'"/><Outline CanHide="'+hide+'" Level="'+lvl+'"/></ElementSettings>').join('\n  '),
    MoresAndContinueds:FD_MORES(options.contd),SceneNumberOptions:FD_SCENE_NUMBERS};
  const parts=(fdx?.order || []).map(([tag,xml])=>[tag,xml==null ? sections[tag] : xml]);
  const rank=tag=>{const i=FD_ORDER.indexOf(tag);return i<0 ? FD_ORDER.length : i;};
  for(const [tag,xml] of Object.entries({...sections,...defaults})){
    if(parts.some(p=>p[0]===tag)) continue;
    let at=parts.length;
    while(at>0 && rank(parts[at-1][0])>rank(tag)) at--;
    parts.splice(at,0,[tag,xml]);
  }
  const doc=parts.map(p=>p[1]).filter(Boolean).join('\n\n  ');
  return '<?xml version="1.0" encoding="UTF-8" standalone="no" ?>\n<FinalDraft DocumentType="Script" Template="No"'+attr('Version',version)+(/\smw:/.test(doc)?' xmlns:mw="urn:moviewriter:exchange:1"':'')+'>\n\n  '+doc+'\n\n</FinalDraft>\n';
}

/* ---------- FadeIn (.fadein = zip of Open Screenplay Format XML) ---------- */
async function unzipFirstXml(buf){
  const dv = new DataView(buf); let eocd = -1;
  for(let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--){ if(dv.getUint32(i, true) === 0x06054b50){ eocd = i; break; } }
  if(eocd < 0) throw new Error('Not a zip file');
  const count = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true);
  const entries = [];
  for(let k = 0; k < count; k++){
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const lho = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nlen));
    entries.push({name, method, csize, lho}); p += 46 + nlen + xlen + clen;
  }
  const e = entries.find(x => /document\.xml$/i.test(x.name)) || entries.find(x => /\.xml$/i.test(x.name));
  if(!e) throw new Error('No XML in file');
  const start = e.lho + 30 + dv.getUint16(e.lho + 26, true) + dv.getUint16(e.lho + 28, true);
  const data = new Uint8Array(buf, start, e.csize);
  if(e.method === 0) return new TextDecoder().decode(data);
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return await new Response(stream).text();
}
function parseOsf(xml){
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const out = [], title = {};
  const tp = doc.getElementsByTagName('titlepage')[0];
  [...doc.getElementsByTagName('para')].forEach(p => {
    const st = p.getElementsByTagName('style')[0];
    const base = st ? (st.getAttribute('basestyle') || st.getAttribute('base') || '') : '';
    const x = [...p.getElementsByTagName('text')].map(t => t.textContent).join('');
    if(tp && tp.contains(p)){ if(x.trim() && !title.title) title.title = x.trim(); return; }
    out.push({t: FDX_IN[base] || 'action', x});
  });
  return {title, blocks: out};
}

/* ---------- persistence ---------- */
const LIB_KEY = 'moviewriter.library', CUR_KEY = 'moviewriter.current';
/* Library storage. Held in memory; written to disk in the Mac app (Application Support, no size limit)
   and to IndexedDB in a browser. localStorage (~5 MB) is only a fallback for small libraries. */
let LIB = null;
const SAVED_AT = 'moviewriter.savedAt';
function mergeLib(a, b){ const out = {...(a || {})}; Object.entries(b || {}).forEach(([id, d]) => { if(!out[id] || (d.updated || 0) >= (out[id].updated || 0)) out[id] = d; }); return out; }
function readLocal(){ try { return JSON.parse(localStorage.getItem(LIB_KEY) || '{}'); } catch { return {}; } }
function lib(){
  if(LIB) return LIB;
  const local = readLocal();
  if(NATIVE && window.__MW_NATIVE_LIBRARY){
    LIB = mergeLib(local, window.__MW_NATIVE_LIBRARY);
    // one-time move off localStorage: keep a copy on disk, then stop using it so deleted scripts can't come back
    if(Object.keys(local).length){ native({type:'backupLegacy', data: JSON.stringify(local)}); try { localStorage.removeItem(LIB_KEY); } catch {} }
  } else { LIB = local; markSynced(+(localStorage.getItem(SAVED_AT) || 0)); }
  return LIB;
}
function saveLib(l, edited=false){
  LIB = l;
  if(NATIVE){ native({type:'persist', data: JSON.stringify(l)}); return; }
  if(!pullTabs()){ dirty = dirty || edited; pullBig().then(() => { writeLib(); dirty = false; }); return; } // still unsaved while waiting
  writeLib();
}
/* A script only goes away when it is on this list. Being missing from another tab's copy is not enough. */
const GONE_KEY = 'moviewriter.deleted';
function gone(){ try { return new Set(JSON.parse(localStorage.getItem(GONE_KEY) || '[]')); } catch { return new Set(); } }
function noteDeleted(){
  const g = gone(), size = g.size; let back = false;
  for(const id of synced.keys()) if(!LIB[id]) g.add(id);
  for(const id of Object.keys(LIB)) if(g.delete(id)) back = true; // restored from a backup
  if(back || g.size !== size) try { localStorage.setItem(GONE_KEY, JSON.stringify([...g].slice(-500))); } catch {}
}
function writeLib(){
  noteDeleted();
  const json = JSON.stringify(LIB), at = Math.max(Date.now(), libAt + 1);
  let small = true;
  try { localStorage.setItem(LIB_KEY, json); }
  catch { small = false; try { localStorage.removeItem(LIB_KEY); } catch {} }
  try { localStorage.setItem(SAVED_AT, String(at)); } catch {}
  markSynced(at);
  idbPut(json, at).catch(() => { if(!small) setStatus('Storage full', 'error'); });
}
/* Several tabs or windows share one library. Before writing, take in what the others saved,
   so no tab writes over a script it has not seen. */
let libAt = 0, synced = new Map(), dirty = false;
function markSynced(at){ libAt = at; synced = new Map(Object.entries(LIB).map(([id, d]) => [id, d.updated || 0])); }
const sameText = (a, b) => JSON.stringify([a.name, a.title || {}, a.blocks]) === JSON.stringify([b.name, b.title || {}, b.blocks]);
function mergeTabs(theirs, at){
  const open = state.id, mine = LIB[open], g = gone();
  for(const id of Object.keys(LIB)) if(!theirs[id] && g.has(id) && synced.has(id) && !(id === open && dirty)) delete LIB[id]; // deleted in another tab
  for(const [id, d] of Object.entries(theirs)){
    const own = LIB[id];
    if(!own){ if(!synced.has(id) && !g.has(id)) LIB[id] = d; continue; }   // new there, or deleted here
    if((d.updated || 0) <= (synced.get(id) ?? -1)) continue; // unchanged there
    if(id !== open){ if((d.updated || 0) >= (own.updated || 0)) LIB[id] = d; continue; }
    if(sameText(d, own)) continue;
    if(dirty){ // written in two tabs at the same moment: keep both
      LIB['s' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)] = {...d, name: (d.name || 'Untitled') + ' (other window)'};
      toast('This script was also changed in another window. Both versions are in your scripts.', 7000);
    } else LIB[id] = d;
  }
  markSynced(at);
  if(open && LIB[open] && LIB[open] !== mine) showSaved(LIB[open]);
  if($('#libModal').classList.contains('open')) renderLib();
}
/* false: the library is too big for localStorage, so it has to come from IndexedDB */
function pullTabs(){
  const at = +(localStorage.getItem(SAVED_AT) || 0);
  if(!LIB || at === libAt) return true;
  const raw = localStorage.getItem(LIB_KEY);
  if(!raw) return !at;
  try { mergeTabs(JSON.parse(raw), at); } catch {}
  return true;
}
async function pullBig(){
  for(let i = 0; i < 10; i++){ // the other tab may still be writing
    const at = +(localStorage.getItem(SAVED_AT) || 0), rec = await idbGet();
    if(rec && rec.at >= at){ try { mergeTabs(JSON.parse(rec.json), rec.at); } catch {} return; }
    await new Promise(r => setTimeout(r, 100));
  }
}
/* the open script was changed in another tab: show that version, and stay at the same place */
function showSaved(d){
  const main = $('#main'), top = main.scrollTop, spot = document.hasFocus() && ed.contains(document.activeElement) && caret();
  const at = spot && {block: blocks().indexOf(spot.b), off: spot.off};
  state.name = d.name || 'Untitled'; state.title = d.title || {}; state.extra = d.extra || {};
  $('#docName').value = state.name; renderTitle();
  load(d.blocks); undo = []; redo = []; commit();
  if(at && ed.children[at.block]) setCaret(ed.children[at.block], Math.min(at.off, ed.children[at.block].textContent.length));
  main.scrollTop = top;
  emit('load', {id: state.id});
  clearTimeout(saveTimer); dirty = false; setStatus('Saved');
}
if(!NATIVE) window.addEventListener('storage', e => { if(e.key === SAVED_AT && LIB && !pullTabs()) pullBig(); });
/* IndexedDB (browser) */
function idb(){ return idb.p || (idb.p = new Promise((res, rej) => { if(!window.indexedDB) return rej(new Error('no indexedDB')); const r = indexedDB.open('moviewriter', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); })); }
function idbPut(json, at){ return idb().then(db => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put({json, at}, 'library'); return new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = tx.onabort = () => rej(tx.error); }); }); }
function idbGet(){ return idb().then(db => new Promise(res => { const q = db.transaction('kv').objectStore('kv').get('library'); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); })).catch(() => null); }
async function loadIdbLibrary(){
  if(NATIVE) return;
  const rec = await idbGet(); if(!rec) return;
  const localAt = +(localStorage.getItem(SAVED_AT) || 0);
  if(rec.at > localAt || !localStorage.getItem(LIB_KEY)){
    try { LIB = JSON.parse(rec.json); } catch { return; }
    markSynced(rec.at);
    const cur = localStorage.getItem(CUR_KEY);
    if(cur && LIB[cur] && cur !== state.id) openScript(cur);
    else if(LIB[state.id] && (LIB[state.id].updated || 0) > Date.now() - 1e12) { /* current script already loaded */ }
    if($('#libModal').classList.contains('open')) renderLib();
  }
}
let saveTimer = null;
function setStatus(txt, cls=''){ const el = $('#saved'); el.className = 'status ' + cls; el.querySelector('em').textContent = txt; }
function scheduleSave(){ dirty = true; emit('change'); setStatus('Writing', 'editing'); clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 700); }
function saveNow(){
  const l = lib();
  if(!NATIVE) pullTabs();
  if(!NATIVE && !l[state.id] && synced.size && !dirty) return; // deleted in another tab
  const previous = l[state.id] || {};
  const cursor = caret();
  const position = cursor ? {block: blocks().indexOf(cursor.b), offset: cursor.off} : previous.position || {};
  l[state.id] = {...previous, position: {...position, scroll: $('#main').scrollTop}, name: state.name, title: state.title, extra: state.extra, blocks: serialize(), updated: Date.now(), pages: refreshNow.pages || 1};
  const edited = dirty; dirty = false;
  try { saveLib(l, edited); localStorage.setItem(CUR_KEY, state.id); setStatus('Saved'); native({type:'title', title: state.name || 'MOVIE WRITER'}); }
  catch(err){ setStatus('Storage full', 'error'); }
}
function updateSampleContact(doc){
  if(NATIVE || doc?.source !== movieWriterDemo.source || doc.sampleContactUpdated) return;
  const title = doc.title;
  const lines = title?.importedLines;
  if(Array.isArray(lines) && /^\d{10}$/.test(lines[51]?.text?.trim())){
    lines[51].text = '';
    if(lines[50]?.text && lines[50].text === title.contact){
      title.contact = movieWriterDemo.title.contact;
      lines[50].text = title.contact;
    }
  }
  doc.sampleContactUpdated = true;
}
// The sample opens with beats, a shooting day and shots. Once for each copy, and never over anything someone put there.
function fillSample(doc){
  if(doc.source !== movieWriterDemo.source || doc.roomsFilled || isEditedSample(doc)) return;
  doc.roomsFilled = true;
  if(doc.extra?.board?.beats?.length || doc.blocks.some(b => b.m?.shoot || b.m?.shots)) return;
  const R = movieWriterDemoRooms, scenes = doc.blocks.filter(b => b.t === 'scene'), put = (n, m) => { const b = scenes[n - 1]; b.m = {...m, ...b.m}; };
  const day = new Date(); day.setDate(day.getDate() + 7 + (8 - day.getDay()) % 7); // a Monday, at least a week away
  const date = [day.getFullYear(), day.getMonth() + 1, day.getDate()].map(x => String(x).padStart(2, '0')).join('-');
  R.day.forEach(({n, mins, line, a, call}, o) => put(n, {mins, line, loc:R.place, shoot:{d:1, o, ...(!o && {date, call}), ...(a && {a})}}));
  for(const [n, list] of Object.entries(R.shots)) put(n, {shots:list.map((x, i) => ({id:'sample' + n + i, ...x}))});
  doc.extra = doc.extra || {};
  doc.extra.board = {pan:{x:0, y:0}, ...doc.extra.board, beats:R.beats.map(([color, x, y, text], i) => ({id:'sample' + i, x, y, text, color}))};
}
function openScript(id){
  if(state.id) saveNow();
  const l = lib(); const d = l[id]; if(!d) return;
  updateSampleContact(d);
  fillSample(d);
  state.id = id; state.name = d.name || 'Untitled'; state.title = d.title || {}; state.extra = d.extra || {};
  $('#docName').value = state.name; renderTitle();
  load(d.blocks); undo = []; redo = []; commit();
  localStorage.setItem(CUR_KEY, id);
  const position = d.position || {};
  const target = ed.children[position.block] || ed.firstElementChild;
  const quiet = reading() && ed.textContent.trim(); // an empty page still opens ready to type
  if(quiet) rest(target); else ed.focus({preventScroll:true});
  if(target && !quiet) setCaret(target, Math.min(position.offset || 0, target.textContent.length));
  requestAnimationFrame(() => {
    if(state.id !== id) return;
    const main = $('#main');
    const firstPage = $('#scriptSheet').getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop - 96;
    main.scrollTop = Number.isFinite(position.scroll) ? position.scroll : document.body.classList.contains('phone') ? 0 : Math.max(0, firstPage);
  });
  native({type:'openedScript',id});
  emit('load', {id});
}
function newScript(name='Untitled', blocksArr=null, title={}){
  if(state.id) saveNow();
  const id = 's' + Date.now().toString(36);
  const l = lib(); l[id] = {name, title, blocks: blocksArr || [{t:'scene',x:''}], updated: Date.now()}; saveLib(l);
  openScript(id);
}

/* add scripts without opening them (batch import). entries: [{name, title, blocks, extra, folder, source}] -> ids */
function addToLibrary(entries){
  const l = lib(), ids = [];
  entries.forEach((e, k) => {
    const id = 's' + Date.now().toString(36) + k.toString(36) + Math.random().toString(36).slice(2, 5);
    l[id] = {name: e.name || 'Untitled', title: e.title || {}, blocks: e.blocks || [{t:'scene', x:''}], extra: e.extra || {},
             folder: e.folder || '', source: e.source || '', updated: Date.now() + k};
    ids.push(id);
  });
  saveLib(l);
  return ids;
}

/* ---------- title page ---------- */
function pictureElement(picture,maximumWidth=432){
  if(!picture || typeof picture.src!=='string' || !/^data:image\/(png|jpeg|gif);base64,/.test(picture.src)) return null;
  const img=document.createElement('img'); img.src=picture.src;img.alt='Screenplay illustration';
  img.style.width=Math.min(maximumWidth,Math.max(1,picture.width))+'pt';img.style.maxWidth='100%';img.style.height='auto';
  return img;
}
function drawCover(host,t){
  const lines=t.importedLines;
  host.classList.toggle('original-cover',Array.isArray(lines) && lines.length>0);
  if(!host.classList.contains('original-cover')) return false;
  for(const line of lines){
    const row=document.createElement('div');
    const size=Math.max(4,Math.min(144,Number(line.pointSize)||12));
    row.style.fontSize=row.style.lineHeight=size+'pt';
    row.style.minHeight=size+'pt';
    row.style.fontFamily=JSON.stringify(line.fontName || 'Courier')+', Courier, monospace';
    row.style.textAlign=line.picture?.justify || (line.alignment==='centre'?'center':line.alignment || 'left');
    row.textContent=line.text;
    if(line.picture){const img=pictureElement(scaledCoverPicture(line.picture),468);if(img) row.append(img);}
    host.append(row);
  }
  return true;
}
function renderTitle(){
  const t = state.title || {}; const tp = $('#titlePage');
  tp.classList.toggle('blank', !t.title);
  const div = (cls, txt) => { const d = document.createElement('div'); d.className = cls; d.textContent = txt; return d; };
  tp.innerHTML = '';
  if(MW.coverDesigner) return MW.coverDesigner.display(tp,t);
  if(drawCover(tp,t)) return;
  tp.appendChild(div('hint', 'Title page · click to edit'));
  tp.appendChild(div('tt', t.title || 'Untitled'));
  tp.appendChild(div('tc', t.credit || 'Written by'));
  tp.appendChild(div('ta', t.author || ''));
  if(t.source) tp.appendChild(div('ts', t.source));
  if(t.contact) tp.appendChild(div('tcontact', t.contact));
  if(t.date) tp.appendChild(div('tdate', t.date));
}
function openTitleDesigner(){ MW.coverDesigner.open(); }

/* ---------- files ---------- */
function download(name, text, type='text/plain'){
  if(NATIVE){ native({type:'save', name, text, key: state.id + ':' + name.split('.').pop(), saveAs: true}); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type}));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const safeName = () => (state.name || 'Untitled').replace(/[\\/:*?"<>|]+/g,'').trim() || 'Untitled';
function saveToDisk(saveAs=false){
  return MW.saveProject(saveAs === true);
}
$('#fileIn').onchange = async e => {
  const files = [...e.target.files]; e.target.value = ''; if(!files.length) return;
  if(window.MW && typeof MW.importFiles === 'function') return MW.importFiles(files);   // features/importer.js
  const f = files[0];
  try{
    let parsed;
    if(/\.fadein$/i.test(f.name)) parsed = parseOsf(await unzipFirstXml(await f.arrayBuffer()));
    else {
      const text = await f.text();
      parsed = /\.fdx$/i.test(f.name) || /<FinalDraft/.test(text.slice(0, 500)) ? parseFdx(text) : parseFountain(text);
    }
    if(!parsed.blocks.length) throw new Error('No script content found');
    const t = parsed.title || {};
    const title = {title: t.title || '', credit: t.credit || '', author: t.author || t.authors || '', source: t.source || '', date: t['draft date'] || t.date || '', contact: t.contact || ''};
    closeModals();
    newScript(title.title || f.name.replace(/\.[^.]+$/,''), parsed.blocks, title);
    toast('Imported ' + parsed.blocks.length + ' elements from ' + f.name);
  }catch(err){ toast('Could not read ' + f.name + ': ' + err.message, 4000); }
};

/* ---------- library modal ---------- */
const LIB_FOLD = 'moviewriter.lib.folded';
let libQuery = '';
function renderLib(){
  const l = lib(); const list = $('#libList'); list.innerHTML = '';
  const all = Object.entries(l);
  let folded; try { folded = new Set(JSON.parse(localStorage.getItem(LIB_FOLD) || '[]')); } catch { folded = new Set(); }
  // filter field, only once there are enough scripts to need it
  if(all.length > 8){
    const f = document.createElement('input'); f.className = 'lib-filter'; f.placeholder = 'Filter ' + all.length + ' scripts'; f.value = libQuery; f.spellcheck = false;
    f.oninput = () => { libQuery = f.value; const pos = f.selectionStart; renderLib(); const g = $('#libList .lib-filter'); g.focus(); g.setSelectionRange(pos, pos); };
    list.appendChild(f);
  }
  const q = libQuery.trim().toLowerCase();
  const shown = all.filter(([, d]) => !q || (d.name || '').toLowerCase().includes(q) || (d.folder || '').toLowerCase().includes(q));
  // group by folder; groups ordered by their most recent edit, loose scripts first
  const groups = new Map();
  shown.sort((a, b) => (b[1].updated || 0) - (a[1].updated || 0)).forEach(e => { const k = e[1].folder || ''; if(!groups.has(k)) groups.set(k, []); groups.get(k).push(e); });
  const keys = [...groups.keys()].sort((a, b) => (a === '' ? -1 : b === '' ? 1 : 0) || (groups.get(b)[0][1].updated || 0) - (groups.get(a)[0][1].updated || 0));
  const named = keys.some(k => k);
  keys.forEach(k => {
    const items = groups.get(k);
    const open = q || !folded.has(k) || items.some(([id]) => id === state.id);
    if(named){
      const h = document.createElement('button'); h.className = 'lib-group' + (open ? ' open' : '');
      h.innerHTML = '<span class="lib-gname"></span><span class="lib-gcount"></span>';
      h.firstChild.textContent = k || 'Loose scripts'; h.lastChild.textContent = items.length + (items.length === 1 ? ' script' : ' scripts');
      h.onclick = () => { folded.has(k) ? folded.delete(k) : folded.add(k); localStorage.setItem(LIB_FOLD, JSON.stringify([...folded])); renderLib(); };
      list.appendChild(h);
      if(!open) return;
    }
    items.forEach(([id, d]) => list.appendChild(libRow(id, d)));
  });
  if(!shown.length){ const e = document.createElement('div'); e.className = 'lib-empty'; e.textContent = q ? 'Nothing matches.' : 'No scripts yet.'; list.appendChild(e); }
}
function libRow(id, d){
  const row = document.createElement('div'); row.className = 'lib-item' + (id === state.id ? ' cur' : '');
  const pages = d.pages || (d.blocks ? Math.max(1, Math.round(d.blocks.length / 34)) : 0);
  const th = document.createElement('span'); th.className = 'thumb'; th.textContent = pages ? pages + 'p' : '';
  const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = tidyTitle(d.name || 'Untitled');
  const meta = document.createElement('span'); meta.className = 'meta';
  meta.textContent = new Date(d.updated).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
  const del = document.createElement('button'); del.className = 'btn ghost lib-del'; del.textContent = 'Delete';
  del.onclick = ev => {
    ev.stopPropagation();
    if(!confirm('Delete "' + (d.name || 'Untitled') + '"? This cannot be undone. (Save a .fountain copy first if you want one.)')) return;
    const l2 = lib(); delete l2[id]; saveLib(l2); emit('forget', id);
    if(id === state.id){ state.id = null; const rest = Object.keys(l2); rest.length ? openScript(rest[0]) : newScript(); }
    renderLib();
  };
  row.append(th, nm, meta, del);
  row.onclick = () => { closeModals(); openScript(id); };
  return row;
}

/* ---------- UI wiring ---------- */
function openModal(sel){ closeMenus(); $(sel).classList.add('open'); }
function closeModals(){ document.querySelectorAll('.modal-bg.open').forEach(m => m.classList.remove('open')); }
function closeMenus(){ document.querySelectorAll('.menu.open').forEach(m => m.classList.remove('open')); }
document.querySelectorAll('[data-close]').forEach(b => b.onclick = closeModals);
document.querySelectorAll('.modal-bg').forEach(m => m.addEventListener('mousedown', e => { if(e.target === m) closeModals(); }));
document.querySelectorAll('[data-menu]').forEach(b => b.onclick = e => { e.stopPropagation(); const m = b.parentElement; const was = m.classList.contains('open'); closeMenus(); if(!was) m.classList.add('open'); });
document.addEventListener('click', closeMenus);
/* Messages are one small pill at the bottom: just above the typing bar or the phone's tabs, or low on the page when there
   is no bar. Black on a light page and light on a dark one. While one is up it follows the page (focus mode, sidebar, window size). */
function placeToast(t){
  const body = document.body.classList, small = innerWidth <= 600, panel = body.contains('board-open') ? $('.board-root') : body.contains('ins-dash-on') ? $('.ins-dash') : null;
  let x = innerWidth / 2, wide = innerWidth, floor = innerHeight - (small ? 24 : 36);
  const page = !panel && $('#scriptSheet')?.getBoundingClientRect();
  if(page?.width){
    const left = Math.max(0, page.left), right = Math.min(innerWidth, page.right);
    if(right - left > 200){ x = page.left >= 0 && page.right <= innerWidth ? page.left + page.width / 2 : (left + right) / 2; wide = right - left; }
  }
  for(const bar of [$('#dock'), $('#ph-nav')]){
    if(!bar?.offsetWidth || +getComputedStyle(bar).opacity < .5 || getComputedStyle(bar).visibility === 'hidden') continue;
    const r = bar.getBoundingClientRect();
    if(r.top < innerHeight / 3 || r.top >= innerHeight || r.width < r.height) continue;      // moved to the top or a side: not in the way
    floor = Math.min(floor, r.top - 12); if(!small && !panel) x = r.left + r.width / 2;
  }
  let color = null;
  for(let el = panel || $('#scriptSheet') || document.body; el && !color; el = el.parentElement){ const c = getComputedStyle(el).backgroundColor.match(/[\d.]+/g); if(c && (c[3] === undefined || +c[3] > .9)) color = c.slice(0, 3); }
  color ||= [255, 255, 255];
  const dark = (0.2126 * color[0] + 0.7152 * color[1] + 0.0722 * color[2]) / 255 < .5, room = Math.min(560, wide - 32), key = [floor, x, room, dark, innerHeight].join();
  if(t._at === key) return;
  t._at = key;
  t.classList.toggle('on-dark', dark);
  Object.assign(t.style, {top: 'auto', bottom: innerHeight - floor + 'px', left: x + 'px', maxWidth: room + 'px'});
}
function followToast(){
  cancelAnimationFrame(followToast.frame);
  const t = $('#toast'), step = () => { if(toast.animation?.playState !== 'running') return; placeToast(t); followToast.frame = requestAnimationFrame(step); };
  step();
}
/* A message ending in … is work still going on: it stays, with moving dots, until the next message. */
function toast(msg, ms=1300, act){ // act: one button after the words, {label, run}
  if(!NATIVE && (document.body.classList.contains('phone') || matchMedia('(hover:none)').matches)) msg = msg.replace(/ · ⌘Z.*$/, ''); // no such key there
  const t = $('#toast'), going = /…$/.test(msg), text = going ? msg.slice(0, -1) : msg;
  if(going && t.classList.contains('going') && toast.animation?.playState === 'running') t.firstChild.data = text;   // keep the dots moving evenly
  else {
    t.textContent = text; t.classList.toggle('going', going);
    if(going){ const dots = document.createElement('span'); dots.className = 'dots'; dots.innerHTML = '<i>.</i><i>.</i><i>.</i>'; t.append(dots); }
  }
  toast.animation?.cancel();
  t.classList.toggle('act', !!act);
  if(act){
    const b = document.createElement('button'); b.type = 'button'; b.textContent = act.label; t.append(b);
    b.onclick = () => { shutToast(); act.run(); };
  }
  placeToast(t);
  toast.animation = t.animate(going ? [{opacity:1}, {opacity:1}] : [{opacity:1}, {opacity:1, offset:act ? .95 : .6}, {opacity:0}], {
    duration: ms, easing: 'linear', fill: 'backwards'
  });
  if(act) toast.animation.onfinish = shutToast;
  followToast();
}
function shutToast(){ const t = $('#toast'); if(!t.classList.contains('act')) return; toast.animation?.cancel(); t.classList.remove('act'); t.textContent = ''; }

const appearanceIds=['light','dark','mixed'];
function appearanceMode(){
  const body=document.body,desk=body.dataset.deskColor || 'auto',paper=body.dataset.paperColor || 'auto';
  if(body.hasAttribute('data-custom-ink'))return 'custom';
  if(!state.opts.paper && desk==='black' && paper==='white')return 'mixed';
  if(desk==='auto' && paper==='auto')return state.opts.paper ? 'light':'dark';
  return 'custom';
}
function syncAppearance(){
  const mode=appearanceMode(),select=$('#appearanceChoice');
  if(select.dataset.current===mode && select.value===mode)return;
  select.value=mode;select.dataset.current=mode;
  $('#appearanceHint').textContent='Appearance · '+select.selectedOptions[0].textContent+'  ⌘⇧D';
  native({type:'appearanceState',mode});
}
function chooseAppearance(mode){
  if(!appearanceIds.includes(mode)) return;
  MW.workspace.set({deskColor:mode==='mixed'?'black':'auto',paperColor:mode==='mixed'?'white':'auto',inkColor:'auto'});
  setOpt('paper',mode==='light');
  toast({light:'Light',dark:'Dark',mixed:'Black Desk'}[mode]);
}
$('#appearanceChoice').addEventListener('change',e=>chooseAppearance(e.target.value));
/* one click cycles Light → Dark → Black Desk; no list */
function cycleAppearance(){
  const next=appearanceIds[(appearanceIds.indexOf(appearanceMode())+1)%appearanceIds.length];
  chooseAppearance(next);
}
$('#appearanceChoice').addEventListener('mousedown',e=>{e.preventDefault();cycleAppearance();});
$('#appearanceChoice').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '||e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();cycleAppearance();}});
window.addEventListener('workspacechange',syncAppearance);
function setOpt(k, v){
  const changed = !!state.opts[k] !== !!v;
  state.opts[k] = v; localStorage.setItem('moviewriter.opts', JSON.stringify(state.opts));
  if(['suggestSpeaker','suggestCharacters','suggestScenes'].includes(k)) sugg.hide();
  document.body.classList.toggle('paper', !!state.opts.paper);
  document.body.classList.toggle('focus', !!state.opts.focus);
  document.body.classList.toggle('focus-dim', !!state.opts.dim);
  document.body.classList.toggle('script-scene-colors',!!state.opts.sceneColors);
  document.body.classList.toggle('script-character-colors',!!state.opts.characterColors);
  document.body.classList.toggle('numbers', !!state.opts.numbers);
  document.querySelectorAll('[data-opt]').forEach(b=>{
    const active=!!state.opts[b.dataset.opt]; b.classList.toggle('on',active);b.setAttribute('aria-pressed',String(active));
  });
  native({type:'viewStates',values:{writingPages:!!state.opts.writingPages,paper:!!state.opts.paper,focus:!!state.opts.focus,dim:!!state.opts.dim,typewriter:!!state.opts.typewriter,numbers:!!state.opts.numbers,
    boldHeadings:!state.opts.plainHeadings,underlineHeadings:!!state.opts.underlineHeadings,
    sceneColors:!!state.opts.sceneColors,characterColors:!!state.opts.characterColors,printColors:!!state.opts.printColors}});
  native({type:'theme', paper: !!state.opts.paper}); emit('opts', state.opts);
  if(changed && k === 'writingPages') toast(v ? 'Page View' : 'Continuous');
  if(changed && k === 'dim') toast(v ? 'Spotlight' : 'Spotlight off');
  if(changed && k === 'numbers') toast(v ? 'Scene numbers on' : 'Scene numbers off');
  if(changed && k === 'sceneColors') toast(v ? 'Scene colors on' : 'Scene colors off');
  if(changed && k === 'characterColors') toast(v ? 'Character colors on' : 'Character colors off');
  if(changed && k === 'focus'){
    focusZoom = 0; fitDesk();
    const full = !v || document.body.matches('.phone,.seamless-focus');
    if(full) fullScreen(!!v);
    toast(v ? document.body.classList.contains('phone') ? 'Focus' : 'Focus · Esc to leave' : 'Focus off');
  }
  setTimeout(refreshNow, 480);
}
/* Seamless Focus is the whole screen, on the website and the Mac. Leaving full screen any other way (Esc, the back gesture, the green button) leaves Focus too.
   iPhones have no full screen for websites, and iPads put up a warning when you type in it, so Focus there stays inside Safari. */
function fullScreen(on){
  if(NATIVE) return native({type:'focusScreen', on});
  const page = document.documentElement, now = document.fullscreenElement || document.webkitFullscreenElement;
  if(on && !now && !(/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1)){
    try { (page.requestFullscreen || page.webkitRequestFullscreen)?.call(page, {navigationUI:'hide'})?.catch?.(() => {}); } catch {}
  } else if(!on && now) (document.exitFullscreen || document.webkitExitFullscreen).call(document)?.catch?.(() => {});
}
function leftFullScreen(){ if(state.opts.focus && document.body.matches('.phone,.seamless-focus')) setOpt('focus', false); }
for(const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, () => { if(!document.fullscreenElement && !document.webkitFullscreenElement) leftFullScreen(); });
const ACTIONS = {
  insights(){ MW.insights.open(); },
  library(){ renderLib(); openModal('#libModal'); },
  new(){ closeModals(); newScript(); },
  import(){
    const pick = $('#fileIn');
    // phones gray out file types they do not know (.fadein, .fdx, .fountain): let every file be chosen there
    if(/iPhone|iPad|iPod|Android/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1)) pick.removeAttribute('accept');
    pick.click();
  },
  save: saveToDisk,
  exportFountain(){ download(safeName()+'.fountain',toFountain(serialize(),state.title)); },
  exportFdx(){ saveNow(); download(safeName() + '.fdx', toFdx(serialize(), state.title, MW.pageLocks?.anchors() || [],fdxImagePlacements(),MW.revisions?.fdxSets(),state.extra?.fdx,{contd:MW.pagination?.contd}), 'application/xml'); toast('Exported .fdx'); },
  print(){ saveNow(); window.print(); },
  exportPdf(){ saveNow(); toast('In the print window, set Destination to “Save as PDF”, Paper size to US Letter, and turn off Headers and footers.', 9000); setTimeout(() => window.print(), 700); },
  titlepage: openTitleDesigner,
  keys(){},   // features/browser-help.js opens the list
  theme(){ cycleAppearance(); },
  palette(){ openPalette(); },
  bold(){ toggleFormat('b'); }, italic(){ toggleFormat('i'); }, underline(){ toggleFormat('u'); },
  focus(){ setOpt('focus', !state.opts.focus); },
  sidebar(){ const ws=window.MW&&MW.workspace; if(!ws) return; const h=ws.state().hidden||{}; ws.set({hidden:{...h,rail:!h.rail}}); },
  dim(){ setOpt('dim', !state.opts.dim); },
  typewriter(){ setOpt('typewriter', !state.opts.typewriter); toast('Typewriter scrolling ' + (state.opts.typewriter ? 'on' : 'off')); },
  numbers(){ setOpt('numbers', !state.opts.numbers); },
};
document.addEventListener('click', e => { const a = e.target.closest('[data-act]'); if(a && !a.matches('select,.appearance-trigger') && ACTIONS[a.dataset.act]){ e.preventDefault(); closeMenus(); ACTIONS[a.dataset.act](); } });
document.addEventListener('keydown', e => {
  const mod = e.metaKey || e.ctrlKey; if(!mod) {
    if(e.key === 'Escape'){
      const busy = e.defaultPrevented || document.querySelector('.modal-bg.open,dialog[open],[popover]:popover-open');
      closeModals();
      if(!busy && state.opts.focus && !document.body.matches('.phone,.board-open,.ins-dash-on')) setOpt('focus', false);
    }
    return;
  }
  const k = e.key.toLowerCase();
  if(k === 's' && !e.shiftKey){ e.preventDefault(); if(NATIVE) ACTIONS.save(); else saveWithSnapshot(); }
  else if(k === 'o'){ e.preventDefault(); ACTIONS.import(); }
  else if(k === 'p'){ e.preventDefault(); ACTIONS.print(); }
  else if(k === '/'){ e.preventDefault(); ACTIONS.keys(); }
  else if(k === 'k' && !e.shiftKey){ e.preventDefault(); $('#palModal').classList.contains('open') ? closeModals() : openPalette(); }
  else if(e.shiftKey && k === 'f'){ e.preventDefault(); ACTIONS.focus(); }
  else if(k === '\\' && !e.shiftKey){ e.preventDefault(); ACTIONS.sidebar(); }
  else if(e.shiftKey && k === 'd'){ e.preventDefault(); ACTIONS.theme(); }
  else if(!e.shiftKey && !e.altKey && (k === 'b' || k === 'i' || k === 'u') && document.activeElement === ed){ e.preventDefault(); toggleFormat(k); }
});

document.querySelectorAll('#chips .chip').forEach(c => {
  const t = c.dataset.t;
  c.addEventListener('mousedown', e => e.preventDefault()); // keep the caret in the editor
  c.onclick = () => { const b = curBlock() || lastActive; if(!b) return; if(document.activeElement !== ed){ ed.focus(); setCaret(b, textOf(b).length); } commit(); setType(b, t); commit(); scheduleSave(); };
});

/* ---------- command bar ---------- */
const COMMANDS = [];
function addCommand(label, run, kbd='', group='Commands', opt=null){ const c = {label, run, kbd, group, opt}; COMMANDS.push(c); return c; }
const GROUPS = {file:'File', view:'View', tools:'Tools'};
let palItems = [], palIdx = 0;
function fuzzy(q, s){
  if(!q) return {score: 0, hits: []};
  const L = s.toLowerCase(); let qi = 0, score = 0, last = -2; const hits = [];
  const sub = L.indexOf(q);
  if(sub >= 0){ for(let i = 0; i < q.length; i++) hits.push(sub + i); return {score: 100 - sub + (sub === 0 ? 50 : 0), hits}; }
  for(let i = 0; i < L.length && qi < q.length; i++){ if(L[i] === q[qi]){ hits.push(i); score += (i === last + 1 ? 6 : 1); last = i; qi++; } }
  return qi === q.length ? {score, hits} : null;
}
function hl(label, hits){ const set = new Set(hits); return [...label].map((ch, i) => { const e = ch.replace(/[&<>]/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[m])); return set.has(i) ? '<b>' + e + '</b>' : e; }).join(''); }
function dropUnder(el, anchor, w){
  // place a dropdown under its toolbar button; if that button is hidden, under the toolbar's right edge
  const r = anchor && anchor.getBoundingClientRect(), top = $('.top')?.getBoundingClientRect();
  const ok = r && r.width && r.height;
  const right = ok ? r.right : (top ? top.right : innerWidth - 12);
  el.style.setProperty('--drop-x', Math.round(Math.max(8, Math.min(right - w, innerWidth - w - 8))) + 'px');
  el.style.setProperty('--drop-y', Math.round((ok ? r.bottom : (top ? top.bottom : 60)) + 8) + 'px');
  el.style.setProperty('--drop-w', w + 'px');
}
window.mwDropUnder = dropUnder;
function openPalette(){
  const pm = $('#palModal'); pm.classList.add('drop'); dropUnder(pm, $('#all-tools'), Math.min(440, innerWidth - 16));
  openModal('#palModal'); const inp = $('#palIn'); inp.value = ''; inp.focus(); renderPalette();
}
function renderPalette(){
  const q = $('#palIn').value.trim().toLowerCase();
  const pm = $('#palModal'); pm.classList.toggle('blank', !q);
  if(!q){ palItems = []; palIdx = 0; $('#palList').innerHTML = ''; return; }
  const items = [];
  COMMANDS.forEach(c => { const m = fuzzy(q, c.label); if(m) items.push({kind:'cmd', c, m}); });
  blocks().filter(isSceneHeading).forEach(b => {
    const lab = (b.dataset.n ? b.dataset.n + '  ' : '') + textOf(b).toUpperCase();
    const m = q ? fuzzy(q, lab) : null; if(m) items.push({kind:'scene', b, lab, m});
  });
  if(q) items.sort((a, b) => b.m.score - a.m.score);
  if(!q && !NATIVE) items.sort((a,b) => a.c.group.localeCompare(b.c.group));
  palItems = q || NATIVE ? items.slice(0,60) : items; palIdx = 0;
  const list = $('#palList'); list.innerHTML = '';
  if(!palItems.length){ list.innerHTML = '<div class="pal-empty">Nothing matches</div>'; return; }
  let lastGroup = null;
  palItems.forEach((it, i) => {
    const g = it.kind === 'scene' ? 'Scenes' : it.c.group;
    if(!q && g !== lastGroup){ const h = document.createElement('div'); h.className = 'pal-group'; h.textContent = g; list.appendChild(h); lastGroup = g; }
    const d = document.createElement('div'); d.className = 'pal-item' + (i === palIdx ? ' on' : '');
    if(it.kind === 'scene'){
      d.innerHTML = '<span class="dot ' + todOf(textOf(it.b).toUpperCase()) + '"></span><span class="lbl mono">' + hl(it.lab, it.m.hits) + '</span>';
    } else {
      const on = it.c.opt && state.opts[it.c.opt];
      d.innerHTML = '<span class="lbl">' + hl(it.c.label, it.m.hits) + '</span>' + (on ? '<span class="chk">ON</span>' : '') + (it.c.kbd ? '<kbd>' + it.c.kbd + '</kbd>' : '');
    }
    d.onmousemove = () => { if(palIdx !== i){ palIdx = i; markPal(); } };
    d.onclick = () => runPal(i);
    list.appendChild(d);
  });
}
function markPal(){ const els = [...document.querySelectorAll('.pal-item')]; els.forEach((e, i) => e.classList.toggle('on', i === palIdx)); els[palIdx] && els[palIdx].scrollIntoView({block:'nearest'}); }
function runPal(i){
  const it = palItems[i]; if(!it) return; closeModals(); emit('palette', it);
  if(it.kind === 'scene') jumpTo(it.b); else { ed.focus(); it.c.run(); }
}
$('#palIn').addEventListener('input', renderPalette);
$('#palIn').addEventListener('keydown', e => {
  if(e.key === 'ArrowDown'){ e.preventDefault(); palIdx = Math.min(palItems.length - 1, palIdx + 1); markPal(); }
  else if(e.key === 'ArrowUp'){ e.preventDefault(); palIdx = Math.max(0, palIdx - 1); markPal(); }
  else if(e.key === 'Enter'){ e.preventDefault(); runPal(palIdx); }
});
[
  ['file','Scripts…',() => ACTIONS.library(),NATIVE?'⌘⇧O':''], ['file','New Script',() => ACTIONS.new()], ['file','Open…',() => ACTIONS.import(),'⌘O'],
  ['file','Save',() => ACTIONS.save(),'⌘S'], ['file','Save as Fountain…',() => ACTIONS.exportFountain()], ['file','Save as Final Draft…',() => ACTIONS.exportFdx()], ['file','Print…',() => ACTIONS.print(),'⌘P'],
  ['file','Title Page…',() => ACTIONS.titlepage()],
].forEach(([g, l, f, k]) => addCommand(l, f, k, GROUPS[g]));
addCommand('Light, Dark or Black Desk', () => ACTIONS.theme(), '⌘⇧D', 'View');
addCommand('Shuffle Character Colors', () => shuffleCastColors(), '', 'View');
if (STOCKS_ON) Object.entries(FILM_STOCKS).forEach(([id, s]) => addCommand('Film stock: ' + s.name, () => { setFilmStock(id); toast('Film stock: ' + s.name); }, '', 'View'));
addCommand('Bold', () => ACTIONS.bold(), '⌘B', 'Format');
addCommand('Italic', () => ACTIONS.italic(), '⌘I', 'Format');
addCommand('Underline', () => ACTIONS.underline(), '⌘U', 'Format');

addCommand('Focus', () => ACTIONS.focus(), '⌘⇧F', 'View', 'focus');
addCommand('Sidebar', () => ACTIONS.sidebar(), '⌘\\', 'View');
addCommand('Spotlight Current Line', () => ACTIONS.dim(), '', 'View', 'dim');
addCommand('Typewriter Scrolling', () => ACTIONS.typewriter(), '', 'View', 'typewriter');
addCommand('Scene Numbers', () => ACTIONS.numbers(), '', 'View', 'numbers');
addCommand('Keyboard Shortcuts', () => ACTIONS.keys(), '⌘/', 'View');
TYPES.forEach((t, i) => addCommand('Element: ' + LABEL[t], () => { const b = curBlock() || lastActive; if(b){ commit(); setType(b, t); commit(); } }, '⌘' + (i+1), 'Elements'));

/* ---------- fit page to window ---------- */
const deskSteps=[50,75,100,125,150,175,200];
const deskZoomKey='moviewriter.writingZoom';
// No saved choice: open at 100%, but fall back to Fit when 100% would not fit the window.
let deskAuto=!localStorage.getItem(deskZoomKey), deskChoice=localStorage.getItem(deskZoomKey) || '100', deskScale=1;
if(deskChoice!=='fit' && !deskSteps.includes(+deskChoice)) deskChoice='100';
let focusZoom=0, filled=false;
const filling=()=>document.body.matches('.focus.seamless-focus:not(.phone,.board-open,.ins-dash-on)');
function fitDesk(){
  const main=$('#main'),desk=$('#desk'),extent=$('#deskExtent');
  const cs=getComputedStyle(main),width=desk.offsetWidth;
  if(!width) return;
  const available=main.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight);
  // Focus: the page is as wide as the screen, with at least 24 lines in view. The zoom used at the desk is left alone.
  const fill=filling(), fit=deskChoice==='fit' || (deskAuto && available<width), was=deskScale, y=main.clientHeight*.45, at=(main.scrollTop+y-extent.offsetTop)/was;
  deskScale=fill ? focusZoom || Math.min(main.clientWidth/(width*(document.body.classList.contains('typewriter') ? 1.14 : 1)), main.clientHeight/384) : fit ? Math.max(.25,Math.min(2,available/width)) : +deskChoice/100;
  desk.style.transform='scale('+deskScale+')';
  extent.style.width=width*deskScale+'px';
  extent.style.height=desk.offsetHeight*deskScale+'px';
  if(deskScale!==was && (fill || filled)) main.scrollTop=extent.offsetTop+at*deskScale-y; // keep the same line in front of the writer
  filled=fill;
  const selector=$('#deskZoom');
  selector.options[0].textContent=fit?'Fit · '+Math.round(deskScale*100)+'%':'Fit to Width';
  selector.value=fit?'fit':deskChoice;
}
function zoomWritingPage(command){
  if(MW.pagination?.zoomCommand(command)) return;
  const main=$('#main'), extent=$('#deskExtent'), box=extent.getBoundingClientRect(),cs=getComputedStyle(main);
  const left=parseFloat(cs.paddingLeft), right=parseFloat(cs.paddingRight);
  const x=left+(main.clientWidth-left-right)*.5,y=Math.max(100,main.clientHeight*.45);
  const anchorX=(x-box.left)/deskScale, anchorY=(y-box.top)/deskScale;
  const percent=Math.round(deskScale*100);
  if(filling()){ // zoom in Focus lasts until you leave it
    focusZoom=command==='fit' ? 0 : (command==='in' ? percent+25 : command==='out' ? Math.max(50,percent-25) : +command)/100; fitDesk();
    if(document.activeElement===ed && curBlock()) keepInView(curBlock()); toast(Math.round(deskScale*100)+'%'); return;
  }
  if(command==='in') deskChoice=String(deskSteps.find(n=>n>percent) || 200);
  else if(command==='out') deskChoice=String([...deskSteps].reverse().find(n=>n<percent) || 50);
  else if(command==='fit' || deskSteps.includes(+command)) deskChoice=String(command);
  else return;
  deskAuto=false;localStorage.setItem(deskZoomKey,deskChoice);fitDesk();
  toast(deskChoice==='fit' ? 'Fit to width' : Math.round(deskScale*100)+'%');
  const next=extent.getBoundingClientRect();
  main.scrollLeft+=next.left+anchorX*deskScale-x; main.scrollTop+=next.top+anchorY*deskScale-y;
}
$('#deskZoom').onchange=e=>zoomWritingPage(e.target.value);
new ResizeObserver(fitDesk).observe($('#desk'));
// Re-fit whenever the writing area changes width (sidebar shown/hidden, focus mode, window resize).
new ResizeObserver(()=>{ if(deskChoice==='fit' || deskAuto || filling()) fitDesk(); }).observe($('#main'));
document.addEventListener('keydown',e=>{
  if(!(e.metaKey || e.ctrlKey) || e.altKey || e.defaultPrevented)return;
  const cmd=({'+':'in','=':'in','-':'out','0':e.shiftKey?'fit':'100',')':'fit'})[e.key];
  if(cmd){e.preventDefault();zoomWritingPage(cmd);}
});
for(const [label,command,key] of [['Zoom In','in','⌘+'],['Zoom Out','out','⌘−'],['Actual Size','100','⌘0'],['Fit to Width','fit','⌘⇧0']]){
  addCommand(label,()=>zoomWritingPage(command),key,'View');
}

/* ---------- sidebar tabs ---------- */
function selectTab(btn){
  const seg = btn.parentElement;
  seg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === btn));
  document.querySelectorAll('aside .panel').forEach(x => x.hidden = x.id !== btn.dataset.tab + 'Panel');
  placeGlider(); emit('tab', btn.dataset.tab);
}
function placeGlider(){
  const seg = document.querySelector('.seg'); const on = seg.querySelector('button.on'); const g = seg.querySelector('.seg-glider');
  if(on && g){ g.style.width = on.offsetWidth + 'px'; g.style.transform = 'translateX(' + (on.offsetLeft - 3) + 'px)'; }
}

$('#docName').addEventListener('input', e => { state.name = e.target.value; scheduleSave(); });
$('#docName').addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); ed.focus(); } });
document.querySelectorAll('.tabs button[data-tab]').forEach(b => b.onclick = () => selectTab(b));
window.addEventListener('resize', () => { fitDesk(); placeGlider(); refresh(); });
window.addEventListener('beforeunload', () => { if(state.id) saveNow(); });
// phones close or freeze a page without 'beforeunload'
const saveIfDirty = () => { if(state.id && dirty) saveNow(); };
window.addEventListener('pagehide', saveIfDirty);
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'hidden') saveIfDirty(); });
$('#main').addEventListener('scroll', () => sugg.open && sugg.hide());

/* ---------- boot ---------- */
function openWelcomeGuide(){
  const existing=Object.entries(lib()).find(([,doc])=>doc.source==='Movie Writer Quick Start');
  const name='Movie Writer Quick Start';
  const id=existing?.[0] || addToLibrary([{
    name, source:'Movie Writer Quick Start', title:{title:name,credit:'Writing and files'},
    blocks:[
      {t:'scene',x:'INT. EDIT ROOM – NIGHT'},
      {t:'action',x:'A cursor blinks on an empty screen.'},
      {t:'character',x:'EDITOR'},
      {t:'dialogue',x:'Start here.'},
      {t:'action',x:'A scene heading gives the location and time. Action describes what appears on screen. A character name sits above each line of dialogue.'},
      {t:'action',x:'Choose File → New Script for a new script. Type a scene heading and press Return for action. On an empty action line, press Tab for a character name. Type the name and press Return for dialogue.'},
      {t:'scene',x:'INT. EDIT ROOM – MORNING'},
      {t:'action',x:'Each scene heading appears in the left sidebar. Click one to jump there. Drag the sidebar edge to resize it. Change the page zoom at the bottom right.'},
      {t:'action',x:'Press ⌘O or choose File → Open to open a Final Draft, Fade In or Fountain file. Your other drafts are under File → Scripts. Movie Writer reads Fade In, Final Draft, Fountain and Movie Writer files.'},
      {t:'action',x:'Edits save automatically. To send a script, choose File → Save as Final Draft (.fdx) or File → Export PDF.'},
      {t:'action',x:'Press ⌘K to find a command by name. Search for “title page” or “picture.” Open this guide again from Help → Quick Start.'}
    ]
  }])[0];
  openScript(id);
}
addCommand('Quick Start',openWelcomeGuide,'','Help');
// The sample is a demo: it always opens as the untouched original. Edited copies stay under File → Scripts.
const sampleSig = d => JSON.stringify([d.title, (d.blocks || []).map(b => [b.t, b.x])]);
const isEditedSample = d => d?.source === movieWriterDemo.source && sampleSig(d) !== sampleSig(movieWriterDemo);
function cleanEmptySamples(){
  // Remove empty sample copies left by a crash on 12-15 (sample source, no text at all).
  const all = lib(); let cleaned = false;
  for(const [k, d] of Object.entries(all)) if(d.source === movieWriterDemo.source && !(d.blocks || []).some(b => (b.x || '').trim())){ delete all[k]; cleaned = true; }
  // The old sample (PENETRATION) was replaced on 12-20 by The Hound of the Baskervilles: remove its copies.
  for(const [k, d] of Object.entries(all)) if(d.source === 'Movie Writer public screenplay · PENETRATION'){ delete all[k]; cleaned = true; }
  if(cleaned) saveLib(all);
}
function showSample(fresh=false){
  const original = sampleSig(movieWriterDemo);
  const existing = Object.entries(lib()).find(([,doc]) => doc.source === movieWriterDemo.source && sampleSig(doc) === original);
  const id = existing && !fresh ? existing[0] : addToLibrary([structuredClone(movieWriterDemo)])[0];
  if(state.id !== id) openScript(id);
  // older saved copies of the sample predate its stored Fade In page settings
  if(movieWriterDemo.extra?.layout && !state.extra?.layout){ state.extra = state.extra || {}; state.extra.layout = structuredClone(movieWriterDemo.extra.layout); try { refresh(); } catch {} }
  MW.board.close();
  MW.insights.close();
  // "see sample" always starts at the title page, with the title itself in view (not the blank top of the page)
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if(state.id !== id) return;
    const main = $('#main'); const first = ed.firstElementChild; if(first) reading() ? rest(first) : setCaret(first, 0);
    main.scrollTop = 0;
    const title = [...document.querySelectorAll('#titlePage *')].find(el => !el.children.length && el.textContent.trim() && el.getBoundingClientRect().height);
    if(title){ const m = main.getBoundingClientRect(), r = title.getBoundingClientRect(); main.scrollTop = Math.max(0, r.top - m.top - m.height * 0.38); }
  }));
}
function startWriting(){
  const blank = Object.entries(lib()).find(([,d]) => (d.name || 'Untitled') === 'Untitled' && !d.source && (d.blocks || []).every(b => !(b.x || '').trim()));
  closeModals();
  if(blank) openScript(blank[0]); else newScript();
}
function boot(){
  if(NATIVE){
    document.body.classList.add('mac-app');
    try { const l = lib(); if(window.__MW_NATIVE_LIBRARY === null || Object.keys(l).length !== Object.keys(window.__MW_NATIVE_LIBRARY || {}).length) saveLib(l); } catch {}
    // the bar drags the window wherever nothing under the pointer can be pressed
    document.addEventListener('mousedown', e => {
      if(e.button || !e.target.closest('.top,.browser-menubar') || e.target.closest('button,input,a,select,textarea,label,[role=button],[contenteditable]')) return;
      e.preventDefault(); native({type:'grab', twice: e.detail === 2});
    });
  }
  try { state.opts = JSON.parse(localStorage.getItem('moviewriter.opts') || '{"paper":true}'); } catch { state.opts = {}; }
  setOpt('_', 0);
  const pick = () => {
    if(!NATIVE) cleanEmptySamples();
    const l = lib(); const cur = localStorage.getItem(CUR_KEY);
    const choice=window.__MW_START_CHOICE;
    delete window.__MW_START_CHOICE;
    const sampleRequested = !NATIVE && ['hound','penetration','valkaama'].includes(new URLSearchParams(location.search).get('sample'));
    if(sampleRequested) showSample();
    else if(choice?.new) newScript();
    else if(choice?.id && l[choice.id]) openScript(choice.id);
    else if(!NATIVE && !Object.values(l).some(doc=>doc.source===movieWriterDemo.source) &&
      ['https://www.valkaama.com/index.php?l=en&page=sources','Movie Writer demo'].includes(l[cur]?.source)) showSample();
    else if(!NATIVE && cur && isEditedSample(l[cur])) showSample();
    else if(cur && l[cur]) openScript(cur);
    else if(Object.keys(l).length){
      const first = Object.keys(l)[0];
      if(!NATIVE && isEditedSample(l[first])) showSample(); else openScript(first);
    }
    else if(!NATIVE && !localStorage.getItem('moviewriter.didLaunch')) showSample();
    else if(!localStorage.getItem('moviewriter.didLaunch')) openWelcomeGuide();
    else newScript();
    localStorage.setItem('moviewriter.didLaunch','1');
    emit('document-ready');
  };
  // Browser: a library too big for localStorage lives only in IndexedDB. Read it before anything can save over it.
  if(!NATIVE && !localStorage.getItem(LIB_KEY) && localStorage.getItem(SAVED_AT)){
    idbGet().then(rec => { if(rec){ try { LIB = JSON.parse(rec.json); markSynced(rec.at); } catch {} } pick(); refreshNow(); });
  } else { pick(); if(!NATIVE) loadIdbLibrary(); }
  document.fonts && document.fonts.ready.then(() => { refreshNow(); placeGlider(); });
  placeGlider();
  emit('ready');
}
// commands that were renamed: a toolbar someone made with the old name keeps working
const RENAMED = {'Library':'Scripts…', 'Import Fountain / FDX / FadeIn…':'Open…', 'Save screenplay':'Save', 'Export Fountain':'Save as Fountain…', 'Export Final Draft (.fdx)':'Save as Final Draft…', 'Print / PDF':'Print…', 'Edit title page':'Title Page…',
  'Save Movie Writer Project…':'Save as Project…', 'Toggle sidebar':'Sidebar', 'Go to writing page…':'Go to Page…', "Auto (CONT'D) in print":"Automatic (CONT'D)", 'Tag selection for breakdown…':'Tag for Breakdown…',
  'Breakdown highlights · hide':'Show Breakdown Tags', 'Breakdown highlights · show':'Show Breakdown Tags', 'Reports':'Reports…', 'Add note to current line':'Add Note…', 'Save draft snapshot':'Save Draft…', 'Drafts: compare & restore':'Compare Drafts…', 'Find':'Find…', 'Find & replace':'Find & Replace…',
  'Issue Revision / Next Color':'Next Revision Color', 'Table read from caret':'Table Read', 'Table read: cast voices':'Cast Voices…', 'Insights dashboard':'Insights', 'Workspace settings':'Workspace Settings…'};
function commandName(label){ const now = RENAMED[label] || label; return (COMMANDS.find(c => c.label === now) || COMMANDS.find(c => c.label.toLowerCase() === now.toLowerCase()))?.label || now; }
function runCommand(label){ const now = commandName(label), c = COMMANDS.find(x => x.label === now); if(c){ c.run(); return true; } toast('Not available: ' + label); return false; }
function commandList(){ return COMMANDS.map(c => ({label: c.label, group: c.group, kbd: c.kbd || ''})); }
function addMenuItem(menu, label, fn, kbd=''){ return addCommand(label, fn, kbd, GROUPS[menu] || menu || 'Commands'); }
window.MW = {
  screenSeconds, runtimeLabel,
  get ed(){ return ed; }, get state(){ return state; }, TYPES, LABEL, UPPER, SCENE_RE, PX_PER_IN, PAGE_H,
  renderTitle, drawCover, pictureElement, blocks, isSceneHeading, mk, textOf, setText, setRich, runsOf, toggleFormat, syncAttrs, serialize, load, normalize, caret, setCaret, curBlock, getMeta, setMeta, setType,
  commit, doUndo, doRedo, resetUndo(){ undo = []; redo = []; commit(); }, refresh, refreshNow, refreshIfPending, saveNow, scheduleSave, newScript, openScript, lib, saveLib, addToLibrary, renderLib,
  parseFountain, toFountain, parseFdx, toFdx, parseOsf, unzipFirstXml, download, safeName, toast, shutToast, jumpTo, keepInView, fitDesk, suggesting: () => sugg.open,
  characters, locations, cleanChar, sceneRange, openModal, closeModals, closeMenus, ACTIONS, on, emit,
  addMenuItem, addCommand, runCommand, commandName, commandList, NATIVE, setOpt, fullScreen, leftFullScreen, todOf, sceneTime, sceneName, tidyCase, hueOf, colorOf, shuffleCastColors, FILM_STOCKS, STOCKS_ON, stockId, setFilmStock, applyStock, eighths, chooseAppearance, appearanceMode, fitDesk, zoomWritingPage, placeGlider, paginate: null, openWelcomeGuide, showSample, startWriting, saveWithSnapshot, boot,
  get pageMetrics(){ return refreshNow.metrics; }, get pageOf(){ return refreshNow.pageOf; }, get pages(){ return refreshNow.pages; },
};

/* film stock colors follow the open script */
try { MW.on('load', () => applyStock()); applyStock(); } catch {}
