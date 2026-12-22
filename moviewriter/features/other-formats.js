/* MOVIE WRITER feature module: less common screenplay files
   Trelby (.trelby), Celtx desktop (.celtx), Word (.docx), rich text (.rtf) and plain text laid out with spaces.
   Files that keep the element types (Trelby, Celtx, named Word styles) are read directly. The rest only have
   indents, so they go through the same column reader as a PDF. */
(() => {
const MW = window.MW, I = MW.importer;
const EMPTY = () => ({title:'', credit:'', author:'', source:'', date:'', contact:''});
const done = (format, blocks, title) => ({format, title: title || EMPTY(), blocks: blocks.filter(b => b.x.trim()).map(fix), warnings: [],
  stats: {images: 0, notes: blocks.reduce((n, b) => n + (b.m?.notes?.length || 0), 0), runs: 0, bookmarks: 0}});
function fix(b){
  b = {...b, x: b.x.replace(/\u00a0/g, ' ').replace(/^[ \t]+|\s+$/g, '')};
  if(['scene','character','transition'].includes(b.t)) b.x = b.x.toUpperCase();
  if(b.t === 'parenthetical'){ if(!b.x.startsWith('(')) b.x = '(' + b.x; if(!b.x.endsWith(')')) b.x += ')'; }
  if(b.m && !Object.keys(b.m).length) delete b.m;
  return b;
}
const note = text => ({id: 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), text, ts: Date.now(), done: false});

/* ---------- Trelby: one row per printed line, "<break><type><text>" ---------- */
function trelby(text){
  const T = {'\\':'scene', '.':'action', '_':'character', ':':'dialogue', '(':'parenthetical', '/':'transition', '=':'shot', '@':'action', '%':'note'};
  const J = {'>':' ', '+':'  ', '&':'', '|':'\n'};
  const blocks = [], titles = [], notes = []; let cur = '', t = null;
  for(const line of text.replace(/^\ufeff/, '').split(/\r?\n/)){
    if(/^#Title-String /.test(line)){ const c = line.replace(/^#Title-String /, '').split(','); titles.push({y: +c[1] || 0, lines: c.slice(6).join(',').split('\\n').filter(s => s.trim())}); continue; }
    if(line.startsWith('#') || line.length < 2 || !(line[0] in J || line[0] === '.') || !(line[1] in T)) continue;
    t = T[line[1]]; cur += line.slice(2);
    if(line[0] !== '.'){ cur += J[line[0]]; continue; }
    if(t === 'note') notes.push(note(cur)); else { blocks.push({t, x: cur, m: notes.length ? {notes: notes.splice(0)} : {}}); }
    cur = '';
  }
  if(notes.length && blocks.length) (blocks.at(-1).m.notes ||= []).push(...notes);
  // top to bottom; whatever is placed after the author, or low on the page, is contact and rights lines
  const rows = titles.sort((a, b) => a.y - b.y).flatMap(t => t.lines.map((s, i) => ({text: s, y: t.y, first: !i, align: 'center', bookmark: '', gap: 0})));
  const by = rows.findIndex(r => /^((written|screenplay|story|teleplay|created)( and \w+)?\s*by|by)$/i.test(r.text.trim()));
  const low = rows.find((r, i) => r.first && i && (by >= 0 ? i > by + 1 : r.y >= 225)); if(low) low.gap = 8;
  const title = I.mapTitlePage(rows);
  return done('Trelby', blocks, title);
}

/* ---------- Celtx desktop: a zip with the script as a web page ---------- */
async function celtx(bytes){
  const z = await I.unzip(bytes), names = z.names.filter(n => /(^|\/)script[^/]*\.html?$/i.test(n));
  if(!names.length) throw Error('no script inside this Celtx file');
  const T = {sceneheading:'scene', action:'action', character:'character', dialog:'dialogue', dialogue:'dialogue', parenthetical:'parenthetical', transition:'transition', shot:'shot', act:'action', text:'action'};
  const kid = (n, tag) => n.c.find(c => typeof c === 'object' && c.tag === tag), docs = new Map();
  try {
    const walk = n => { if(n.tag === 'cx:Document' && n.a['cx:localFile']) docs.set(n.a['cx:localFile'], {name: n.a['dc:title'] || '', film: /ScriptDocument$/.test(kid(n, 'cx:doctype')?.a['RDF:resource'] || '')}); n.c.forEach(c => typeof c === 'object' && walk(c)); };
    walk(I.parseXml(await z.text('project.rdf')));
  } catch {}
  const found = [];
  for(const name of names){
    // parsed as an inert document: nothing in it loads or runs
    const doc = new DOMParser().parseFromString(await z.text(name), 'text/html'), blocks = [];
    for(const p of doc.body.querySelectorAll('p')){
      p.querySelectorAll('br').forEach(br => br.replaceWith('\n'));
      const kind = [...p.classList].map(c => T[c.toLowerCase()]).find(Boolean) || 'action';
      blocks.push({t: kind, x: p.textContent.replace(/[ \t\r]*\n[ \t\r]*/g, kind === 'action' || kind === 'dialogue' ? '\n' : ' ')});
    }
    const meta = n => (doc.querySelector('meta[name="' + n + '"]')?.content || '').trim(), about = docs.get(name.split('/').pop()) || {};
    const title = EMPTY(), named = doc.title.trim();
    title.author = meta('Author'); title.source = meta('DC.source'); title.contact = meta('CX.contact');
    let by = meta('CX.byline'); if(/^c\/o\b/i.test(by)){ title.contact = [by, title.contact].filter(Boolean).join('\n'); by = ''; }
    // Celtx names every new script after its type; that is not a title
    if(!/^(screenplay|stageplay|script|untitled)$/i.test(named)) title.title = named;
    if(title.title || title.author) title.credit = by || (title.author ? 'Written by' : '');
    const res = done('Celtx', blocks, title);
    if(res.blocks.length) found.push({...about, res});
  }
  if(!found.length) throw Error('no script inside this Celtx file');
  found.sort((a, b) => !!b.film - !!a.film);
  // a project can hold several scripts: each one is offered on its own
  const first = found[0].res;
  if(found.length > 1){ first.part = found[0].name || 'Script 1'; first.others = found.slice(1).map((f, i) => ({...f.res, part: f.name || 'Script ' + (i + 2)})); }
  return first;
}

/* ---------- paragraphs that only have indents ---------- */
// a first line hung all the way back to the margin is an export quirk: the paragraph's own indent counts
const indent = (left, first) => left > 40 && first < -left * .6 ? left : left + first;
const STYLE = name => {
  const s = (name || '').toLowerCase().replace(/[^a-z]/g, '');
  return /scene|slug/.test(s) ? 'scene' : /parenthe|wryl/.test(s) ? 'parenthetical' : /dialog/.test(s) ? 'dialogue' : /character|^cue/.test(s) ? 'character' :
    /transition/.test(s) ? 'transition' : /^shot/.test(s) ? 'shot' : /action|description/.test(s) ? 'action' : null;
};
// paras: {text, pieces:[[text, flags]], x (points from the paper edge), align, before (blank rows above), style, page}
function fromParagraphs(paras, format, plain){
  const styled = paras.filter(p => p.text.trim() && STYLE(p.style));
  if(new Set(styled.map(p => STYLE(p.style))).size >= 3){
    // a Word title page: paragraphs in Title, Subtitle, Author or contact styles before the script starts
    const start = paras.findIndex(p => p.text.trim() && STYLE(p.style)), front = paras.slice(0, start).filter(p => p.text.trim());
    const mark = p => { const s = (p.style || '').toLowerCase().replace(/[^a-z]/g, ''); return s === 'title' ? 'Title' : /^author/.test(s) ? 'Author' : /contact|company|address/.test(s) ? 'Contact' : ''; };
    const cover = front.some(p => mark(p) === 'Title');
    const title = cover ? I.mapTitlePage(front.map(p => ({text: p.text.trim(), align: 'center', bookmark: mark(p), gap: 0}))) : null;
    return done(format, paras.slice(cover ? start : 0).map(p => {
      let t = STYLE(p.style) || 'action';
      // one style shared by headings and action ("Action/Scene Setting"): the words decide
      if(t === 'scene' && /action/i.test(p.style) && !/^[\s\[(]*(INT|EXT|EST|I\/E)\b/i.test(p.text)) t = 'action';
      return {t, x: p.text, m: p.align === 'center' && !STYLE(p.style) ? {align: 'center'} : {}};
    }), title);
  }
  const xs = new Set(paras.filter(p => p.text.trim()).map(p => Math.round(p.x / 15)));
  if(xs.size < 3){ const res = I.parseFountainRich(plain, MW.parseFountain); res.format = format; return res; }
  const cw = 7.2, pages = [{w: 612, h: 1e9, items: []}]; let y = 84;
  // paragraphs are already apart here, even when no space is shown between them
  const tally = new Map(); paras.forEach(p => { if(!p.align && p.text.trim()) tally.set(Math.round(p.x), (tally.get(Math.round(p.x)) || 0) + 1); });
  const L = Math.min(...[...tally].filter(([, n]) => n >= paras.length * .06).map(([x]) => x));
  for(const p of paras){
    const caps = p.text === p.text.toUpperCase() && /[A-Z]/.test(p.text);
    if(!p.before && (p.align || p.x < L + 20 || (caps && p.x > L + 11 * cw))) p.before = 1;
    if(p.page && pages.at(-1).items.length){ pages.push({w: 612, h: 1e9, items: []}); y = 84; }
    y += 12 * (p.before || 0);
    // wrapped to its own column, the way it prints, so the column reader can measure it
    for(const hard of split(p.pieces)){
      let x = p.x, col = 0; const lead = hard.map(q => q[0]).join('').match(/^ */)[0].length;
      const full = hard.map(q => q[0]).join(''), len = full.trim().length;
      if(p.align === 'center') x = 324 - len * cw / 2; else if(p.align === 'right') x = 540 - len * cw;
      const width = p.align ? 999 : Math.max(20, Math.round(((p.right || 540) - x) / cw) - lead);
      const words = []; for(const [t, f] of hard) for(const w of t.match(/ +|[^ ]+/g) || []) words.push([w, f]);
      let at = p.align ? 0 : lead, first = true;
      for(const [w, f] of words){
        if(!w.trim()){ if(!first) col += w.length; continue; }
        if(!first && col + w.length > width){ y += 12; col = 0; }
        pages.at(-1).items.push({s: w, x: x + (at + col) * cw, y, w: w.length * cw, size: 12, f, font: 'Courier'});
        col += w.length; first = false;
      }
      y += 12;
    }
  }
  const res = MW.pdfImport.parse(pages, I); res.format = format; delete res.extra.layout; delete res.pdf; return res;
}
function split(pieces){
  const out = [[]];
  for(const [t, f] of pieces) t.split('\n').forEach((part, k) => { if(k) out.push([]); if(part) out.at(-1).push([part, f]); });
  return out;
}

/* ---------- Word ---------- */
async function docx(bytes){
  const z = await I.unzip(bytes), xml = await z.text('word/document.xml');
  if(!xml) throw Error('no text inside this Word file');
  const kids = (n, tag) => n ? n.c.filter(x => typeof x === 'object' && x.tag.replace(/^w:/, '') === tag) : [], kid = (n, tag) => kids(n, tag)[0];
  const val = (n, key = 'val') => n ? n.a['w:' + key] ?? n.a[key] : undefined, num = v => Number.isFinite(parseFloat(v)) ? parseFloat(v) : undefined;
  const on = n => !!n && !/^(0|false|none|off)$/.test(val(n) || '1');
  const all = (n, tag, out = []) => { if(n && typeof n === 'object'){ if(n.tag.replace(/^w:/, '') === tag) out.push(n); n.c.forEach(c => all(c, tag, out)); } return out; };
  const read = pr => { const i = kid(pr, 'ind'), s = kid(pr, 'spacing'), o = {}; const l = num(val(i, 'left') ?? val(i, 'start')), r = num(val(i, 'right') ?? val(i, 'end')), f = num(val(i, 'firstLine')), h = num(val(i, 'hanging'));
    if(l != null) o.left = l / 20; if(r != null) o.right = r / 20; if(f != null || h != null) o.first = (f || 0) / 20 - (h || 0) / 20;
    const b = num(val(s, 'before')), a = num(val(s, 'after')); if(b != null) o.before = b / 20; if(a != null) o.after = a / 20;
    const j = val(kid(pr, 'jc')); if(j) o.align = /center/.test(j) ? 'center' : /right|end/.test(j) ? 'right' : ''; if(on(kid(pr, 'pageBreakBefore'))) o.page = true; return o; };
  const styles = {}; let normal = '';
  const sx = await z.text('word/styles.xml');
  if(sx) all(I.parseXml(sx), 'style').forEach(s => { const id = val(s, 'styleId'); styles[id] = {name: val(kid(s, 'name')) || id, base: val(kid(s, 'basedOn')), caps: on(kid(kid(s, 'rPr'), 'caps')), ...{p: read(kid(s, 'pPr'))}}; if(val(s, 'default') === '1' && val(s, 'type') === 'paragraph') normal = id; });
  const style = (id, n = 0) => { const s = styles[id]; if(!s || n > 8) return {p: {}, caps: false}; const b = style(s.base, n + 1); return {name: s.name, caps: s.caps || b.caps, p: {...b.p, ...s.p}}; };
  const doc = I.parseXml(xml), paras = [], mar = all(doc, 'pgMar').at(-1), margin = (num(val(mar, 'left')) ?? 1440) / 20;
  let after = 0, page = false;
  for(const p of all(doc, 'p')){
    const pr = kid(p, 'pPr'), s = style(val(kid(pr, 'pStyle')) || normal), o = {...s.p, ...read(pr)}, pieces = [];
    for(const r of all(p, 'r')){
      const rp = kid(r, 'rPr'), f = (on(kid(rp, 'b')) ? 'b' : '') + (on(kid(rp, 'i')) ? 'i' : '') + (on(kid(rp, 'u')) ? 'u' : ''), caps = s.caps || on(kid(rp, 'caps'));
      for(const c of r.c){ if(typeof c !== 'object') continue; const t = c.tag.replace(/^w:/, '');
        if(t === 't'){ const x = c.c.filter(q => typeof q === 'string').join(''); pieces.push([caps ? x.toUpperCase() : x, f]); }
        else if(t === 'tab') pieces.push(['     ', f]); else if(t === 'br'){ if(val(c, 'type') === 'page') page = true; else pieces.push(['\n', f]); } }
    }
    const text = pieces.map(q => q[0]).join('');
    if(!text.trim()){ after += 12; continue; }
    paras.push({text, pieces, x: margin + indent(o.left || 0, o.first || 0), right: 540 - (o.right || 0), align: o.align || '', before: Math.round((Math.max(after % 12, 0) + Math.floor(after / 12) * 12 + (o.before || 0)) / 12), style: s.name, page: page || o.page});
    page = false; after = o.after || 0;
  }
  return fromParagraphs(paras, 'Word', paras.map(p => '\n'.repeat(p.before ? 2 : 1) + p.text).join(''));
}

/* ---------- rich text ---------- */
function rtf(bytes){
  const src = new TextDecoder('latin1').decode(bytes), cp = new TextDecoder('windows-1252');
  const SKIP = /^(fonttbl|colortbl|stylesheet|info|pict|header[lrf]?|footer[lrf]?|footnote|listtable|listoverridetable|generator|object|themedata|expandedcolortbl)$/;
  const paras = []; let st = {b: 0, i: 0, u: 0, caps: 0, skip: false, uc: 1}, pa = {li: 0, fi: 0, ri: 0, align: '', sb: 0, sa: 0}, stack = [], pieces = [], gap = 0, page = false, eat = 0, margin = 90, star = false;
  const put = t => { if(st.skip) return; if(eat){ eat--; return; } const f = (st.b ? 'b' : '') + (st.i ? 'i' : '') + (st.u ? 'u' : ''), l = pieces.at(-1); if(st.caps) t = t.toUpperCase(); if(l && l[1] === f) l[0] += t; else pieces.push([t, f]); };
  const end = () => {
    const text = pieces.map(p => p[0]).join('');
    if(text.trim()){ paras.push({text, pieces, x: margin + indent(pa.li, pa.fi), right: 540 - pa.ri, align: pa.align, before: Math.round((gap + pa.sb) / 12), page}); gap = pa.sa; page = false; } else gap += 12;
    pieces = [];
  };
  const re = /\\([a-z]+)(-?\d+)? ?|\\'([0-9a-f]{2})|\\([^a-z])|([{}])|[\r\n]+|([^\\{}\r\n]+)/gi; let m;
  while((m = re.exec(src))){
    const [, w, n, hex, sym, br, text] = m, v = n === undefined ? 1 : +n;
    if(br === '{'){ stack.push({...st}); star = false; }
    else if(br === '}'){ st = stack.pop() || st; eat = 0; }
    else if(sym){ if(sym === '*') star = true; else if(sym === '~') put(' '); else if(sym === '_') put('-'); else if(/[\\{}]/.test(sym)) put(sym); else if(/[\r\n]/.test(sym) && !st.skip) end(); }
    else if(hex) put(cp.decode(Uint8Array.of(parseInt(hex, 16))));
    else if(text){ if(eat){ const k = Math.min(eat, text.length); eat -= k; if(text.length > k) put(text.slice(k)); } else put(text); }
    else if(w){
      if(star || SKIP.test(w)){ st.skip = true; star = false; continue; }
      if(st.skip) continue;
      if(w === 'par' || w === 'sect') end(); else if(w === 'line') put('\n'); else if(w === 'tab') put('     '); else if(w === 'page') page = true;
      else if(w === 'pard') pa = {li: 0, fi: 0, ri: 0, align: '', sb: 0, sa: 0};
      else if(w === 'li' || w === 'fi' || w === 'ri' || w === 'sb' || w === 'sa') pa[w] = (n === undefined ? 0 : v) / 20;
      else if(w === 'qc') pa.align = 'center'; else if(w === 'qr') pa.align = 'right'; else if(w === 'ql' || w === 'qj') pa.align = '';
      else if(w === 'margl') margin = v / 20; else if(w === 'pagebb') page = true;
      else if(w === 'b' || w === 'i' || w === 'caps') st[w] = v; else if(w === 'ul') st.u = v; else if(w === 'ulnone') st.u = 0; else if(w === 'plain'){ st.b = st.i = st.u = st.caps = 0; }
      else if(w === 'uc') st.uc = v; else if(w === 'u'){ eat = 0; put(String.fromCharCode(v < 0 ? v + 65536 : v)); eat = st.uc; }
      else { const c = {emdash:'—', endash:'–', lquote:'‘', rquote:'’', ldblquote:'“', rdblquote:'”', bullet:'•'}[w]; if(c) put(c); }
    }
  }
  end();
  return fromParagraphs(paras, 'Rich Text', paras.map(p => '\n'.repeat(p.before ? 2 : 1) + p.text).join(''));
}

/* ---------- plain text laid out with spaces, as old programs and script archives save it ---------- */
function laidOut(text){
  const lines = text.replace(/\t/g, '        ').split(/\r?\n/), ind = lines.filter(l => l.trim()).map(l => l.search(/\S/));
  if(ind.length < 20 || !/^\s*(\d+\S*\s+)?(INT|EXT|I\/E)[\s.]/m.test(text)) return null;
  const deep = ind.filter(n => n >= 8).length / ind.length;
  // Fountain has no meaningful indents; a laid out script has at least two deep columns
  if(deep < .25 || new Set(ind.filter(n => n >= 8 && ind.filter(m => m === n).length > 2)).size < 2) return null;
  const pages = [{w: 612, h: 1e9, items: []}]; let y = 84;
  for(const raw of lines){
    if(/^\s{40,}\d{1,3}\.?\s*$/.test(raw)){ y += 12; continue; }          // page number
    for(const [k, part] of raw.split('\f').entries()){
      if(k && pages.at(-1).items.length){ pages.push({w: 612, h: 1e9, items: []}); y = 84; }
      for(const m of part.matchAll(/\S+/g)) pages.at(-1).items.push({s: m[0], x: 40 + m.index * 7.2, y, w: m[0].length * 7.2, size: 12, f: '', font: 'Courier'});
    }
    y += 12;
  }
  try { const res = MW.pdfImport.parse(pages, I); res.format = 'Text'; delete res.extra.layout; delete res.pdf; return res; } catch { return null; }
}

// formats only their own program can open
const CLOSED = {fdr:'Final Draft 7 or older', mmsw:'Movie Magic Screenwriter', mmx:'Movie Magic Screenwriter', scw:'Movie Magic Screenwriter', wdz:'WriterDuet', starc:'Story Architect', kitsp:'KIT Scenarist', pages:'Pages', doc:'an old Word file'};
function closed(ext){ return CLOSED[ext] ? 'only ' + (ext === 'doc' ? 'Word' : CLOSED[ext].replace(/ 7 or older/, '')) + ' can open .' + ext + ' files. Save it there as ' + (/doc|pages/.test(ext) ? 'PDF' : 'Final Draft (.fdx) or PDF') + ', then open that' : ''; }
MW.otherFormats = {trelby, celtx, docx, rtf, laidOut, closed};
})();
