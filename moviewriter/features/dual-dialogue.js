/* MOVIE WRITER feature module: dual dialogue
   Two speeches side by side, as in Final Draft (Format → Dual Dialogue, ⌘D).
   Data: the SECOND speech's character block carries m.dual = true (same as the FDX / Fade In importers
   and the FDX exporter in core.js). A flag only counts when that speech directly follows another speech;
   pairs are read greedily from the top, so a stray flag is simply ignored.
   Geometry: the 6in text area splits into two 2.8in columns 0.4in apart (left column at the action margin). */
(() => {
'use strict';
const MW = window.MW; if(!MW) return;

const COL = [0, 3.2];                                            // column starts, inches from the left margin
const IND = {character: 0.9, parenthetical: 0.3, dialogue: 0, more: 0.9};   // indents inside a column
const WID = {character: 23, parenthetical: 22, dialogue: 28};      // characters per line (Courier 10 cpi)
const CONTD_RE = /\(\s*CONT['’]?D\s*\)|\(\s*CONTINUING\s*\)/i;
const SPEECH = new Set(['dialogue', 'parenthetical']);
const isDual = b => !!(b && b.dataset.m && MW.getMeta(b).dual);
const typeOf = b => b.dataset.t;
const text = b => MW.textOf(b).trim();

/* ---------- pairs in the editor's block list ---------- */
// end of the speech that starts with the character block at i (exclusive)
function speechEnd(bl, i){ let j = i + 1; while(j < bl.length && SPEECH.has(typeOf(bl[j]))) j++; return j; }
function pairs(bl = MW.blocks()){
  const out = [];
  for(let i = 0; i < bl.length;){
    if(typeOf(bl[i]) !== 'character' || !text(bl[i])){ i++; continue; }
    const j = speechEnd(bl, i);
    if(j < bl.length && typeOf(bl[j]) === 'character' && isDual(bl[j]) && text(bl[j])){
      const k = speechEnd(bl, j);
      out.push({left: bl.slice(i, j), right: bl.slice(j, k)}); i = k;
    } else i = j;
  }
  return out;
}

/* ---------- pagination: called from flowLayout in features/pagination.js ---------- */
function layoutPair(els, i, groupItems, wrap, ctx = {}){
  const e = els[i];
  if(!e || e.t !== 'character' || !e.x.trim()) return null;
  // a flagged speech right after another speech is the right column of a pair, never a left one
  if(isDual(e.b) && i > 0 && SPEECH.has(els[i - 1].t)) return null;
  const L = groupItems(i), r = els[L.end];
  if(!r || r.t !== 'character' || !isDual(r.b) || !r.x.trim()) return null;
  const R = groupItems(L.end);
  let lastSpeaker = ctx.last;
  const cols = [[e, L], [r, R]].map(([c, g], side) => {
    let cue = c.x.trim();
    const name = MW.cleanChar ? MW.cleanChar(cue) : cue;
    if(side === 0 && ctx.contd && name && name === ctx.last && !CONTD_RE.test(cue)) cue += " (CONT'D)";
    lastSpeaker = name;
    const rows = [{t: 'character', text: cue, b: c.b, frac: 0}];
    g.items.forEach(it => {
      const lines = wrap(it.text, WID[it.t] || WID.dialogue);
      lines.forEach((ln, k) => rows.push({t: it.t, text: ln, b: it.b, frac: k / lines.length}));
    });
    return rows;
  });
  return {cols, height: Math.max(cols[0].length, cols[1].length), end: R.end, lastSpeaker};
}
const left = (side, t) => COL[side] + (IND[t] || 0);

/* ---------- editor: side by side without changing the flat block list ---------- */
const style = document.createElement('style');
style.textContent = ['character', 'parenthetical', 'dialogue'].map(t => [0, 1].map(side => {
  const sel = '#editor .b[data-dual="' + 'lr'[side] + '"][data-t=' + t + ']';
  const x = left(side, t);
  return sel + '{margin-left:' + x + 'in;width:' + (WID[t] / 10) + 'in}' + sel + '.active::before{left:-' + (x + 0.42).toFixed(2) + 'in}';
}).join('')).join('');
document.head.appendChild(style);

let styled = new Set();
function arrange(bl){
  styled.forEach(b => { delete b.dataset.dual; b.style.removeProperty('margin-top'); b.style.removeProperty('padding-bottom'); });
  styled = new Set();
  const list = pairs(bl);
  if(!list.length) return;
  list.forEach(p => {
    p.left.forEach(b => { b.dataset.dual = 'l'; styled.add(b); });
    p.right.forEach(b => { b.dataset.dual = 'r'; styled.add(b); });
  });
  // measure everything first, then write, so the browser lays out once
  const plan = list.map(p => {
    const l0 = p.left[0], l1 = p.left.at(-1), r0 = p.right[0], r1 = p.right.at(-1);
    const lTop = l0.offsetTop, lH = l1.offsetTop + l1.offsetHeight - lTop;
    const rTop = r0.offsetTop, rH = r1.offsetTop + r1.offsetHeight - rTop;
    return {r0, r1, shift: rTop - lTop, extra: lH - rH, mt: parseFloat(getComputedStyle(r0).marginTop) || 0};
  });
  plan.forEach(q => {
    q.r0.style.marginTop = (q.mt - q.shift) + 'px';
    if(q.extra > 0) q.r1.style.paddingBottom = q.extra + 'px';
  });
}
// run before pagination measures block positions for the page-break markers
const paginate = MW.paginate;
if(paginate) MW.paginate = (bl, layer) => { try { arrange(bl); } catch(err){ console.error('[dual dialogue]', err); } return paginate(bl, layer); };
else MW.on('refresh', d => { arrange(d.blocks); });
MW.ed.addEventListener('input', () => { if(styled.size || MW.ed.querySelector('[data-m*="dual"]')) requestAnimationFrame(() => arrange(MW.blocks())); });

/* ---------- Format → Dual Dialogue ---------- */
function speechStart(bl, k){
  while(k >= 0 && SPEECH.has(typeOf(bl[k]))) k--;
  return k >= 0 && typeOf(bl[k]) === 'character' ? k : -1;
}
function blockOf(node){ const n = node && (node.nodeType === 1 ? node : node.parentElement); const b = n && n.closest('.b'); return b && b.parentNode === MW.ed ? b : null; }
function toggle(){
  const bl = MW.blocks(), sel = getSelection();
  const r = sel.rangeCount ? sel.getRangeAt(0) : null;
  const a = blockOf(r?.startContainer) || MW.curBlock?.(), z = blockOf(r?.endContainer) || a;
  const say = () => MW.toast('Put the cursor in a speech, or select two speeches in a row.');
  if(!a) return say();
  const s1 = speechStart(bl, bl.indexOf(a)), s2 = speechStart(bl, bl.indexOf(z));
  if(s1 < 0) return say();
  const pair = pairs(bl).find(p => [s1, s2].some(s => p.left[0] === bl[s] || p.right[0] === bl[s]));
  let target = null, on = true;
  if(pair && s1 === s2){ target = pair.right[0]; on = false; }             // cursor in a pair: undo it
  else if(s2 !== s1){                                                       // selection over two speeches
    if(speechEnd(bl, s1) !== s2) return MW.toast('Dual Dialogue works on two speeches in a row.');
    target = bl[s2]; on = !isDual(target);
  } else {
    const prevEnd = s1;                                                     // the speech before this one, if it ends here
    const prev = speechStart(bl, s1 - 1);
    const next = speechEnd(bl, s1);
    if(prev >= 0 && speechEnd(bl, prev) === prevEnd && !pairs(bl).some(p => p.right[0] === bl[prev])) target = bl[s1];
    else if(next < bl.length && typeOf(bl[next]) === 'character') target = bl[next];
    else return MW.toast('Dual Dialogue needs two speeches in a row.');
  }
  if(on && (!text(bl[s1]) || !text(target))) return MW.toast('Type both character names first.');
  MW.commit();
  MW.setMeta(target, {dual: on || undefined});
  MW.commit();
  MW.scheduleSave(); MW.refreshNow();
  MW.toast(on ? 'Dual Dialogue' : 'Dual Dialogue off');
}

MW.addCommand('Dual Dialogue', toggle, '⌘D', 'Format');
// Final Draft 13 (Mac): ⌘D. ⌘⇧D stays the app's light/dark switch.
MW.on('editorKeydown', e => {
  if((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'd'){ e.preventDefault(); toggle(); return true; }
});

MW.dualDialogue = {layoutPair, left, pairs, toggle, COL, IND, WID};
})();
