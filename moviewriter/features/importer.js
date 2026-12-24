/* MOVIE WRITER · importer
   Brings scripts in from Fade In (.fadein), Final Draft (.fdx), Fountain (.fountain/.txt/.md/.spmd) and Highland (.highland)
   with everything that matters intact: element types, title page, bold/italic/underline/strikethrough, notes,
   centered title cards, page breaks, scene numbers, revisions, dual dialogue.
   Parsers are pure (no DOM) so they can be tested in Node:  const I = require('./importer.js');
*/
(function(root){
'use strict';

/* ================= tiny XML reader ================= */
const ENT = {amp:'&', lt:'<', gt:'>', quot:'"', apos:"'"};
const decode = s => s.indexOf('&') < 0 ? s : s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENT[e] ?? m));
function parseXml(src){
  const rootNode = {tag:'#root', a:{}, c:[]}, stack = [rootNode];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<\/\s*([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  const attrRe = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while((m = re.exec(src))){
    const top = stack[stack.length - 1];
    if(m[1] !== undefined) top.c.push(m[1]);
    else if(m[2]){ for(let i = stack.length - 1; i > 0; i--) if(stack[i].tag === m[2]){ stack.length = i; break; } }
    else if(m[3]){
      const a = {}; let am; attrRe.lastIndex = 0;
      while((am = attrRe.exec(m[4] || ''))) a[am[1]] = decode(am[2] !== undefined ? am[2] : am[3]);
      const n = {tag: m[3], a, c: []}; top.c.push(n);
      if(!m[5]) stack.push(n);
    } else if(m[6] !== undefined) top.c.push(decode(m[6]));
  }
  return rootNode;
}
const kids = (n, tag) => n ? n.c.filter(x => typeof x === 'object' && (!tag || x.tag === tag)) : [];
const kid = (n, tag) => n ? n.c.find(x => typeof x === 'object' && x.tag === tag) : null;
const textIn = n => typeof n === 'string' ? n : n.c.map(textIn).join('');
function find(n, tag){ if(!n || typeof n !== 'object') return null; if(n.tag === tag) return n; for(const c of n.c){ const f = find(c, tag); if(f) return f; } return null; }
function findAll(n, tag, out = []){ if(n && typeof n === 'object'){ if(n.tag === tag) out.push(n); n.c.forEach(c => findAll(c, tag, out)); } return out; }

/* ================= zip ================= */
async function inflateRaw(bytes){
  if(typeof DecompressionStream !== 'undefined'){
    const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(s).arrayBuffer());
  }
  return new Uint8Array(require('zlib').inflateRawSync(bytes));
}
async function unzip(buf){
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let eocd = -1;
  for(let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) if(dv.getUint32(i, true) === 0x06054b50){ eocd = i; break; }
  if(eocd < 0) throw new Error('not a zip archive');
  const count = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true);
  const files = {};
  for(let k = 0; k < count; k++){
    if(dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const lho = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + xlen + clen;
    const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
    files[name] = {method, data: u8.subarray(start, start + csize)};
  }
  return {
    names: Object.keys(files),
    async read(name){ const f = files[name]; if(!f) return null; return f.method === 0 ? f.data : inflateRaw(f.data); },
    async text(name){ const b = await this.read(name); return b ? new TextDecoder().decode(b) : null; },
  };
}

/* ================= shared helpers ================= */
const SCENE_RE = /^(INT\.?\/EXT|EXT\.?\/INT|INT\/EXT|I\/E|INT|EXT|EST)[\.\s]/i;
const TYPE_OF = {'scene heading':'scene', 'action':'action', 'character':'character', 'dialogue':'dialogue', 'parenthetical':'parenthetical',
  'transition':'transition', 'shot':'shot', 'general':'action', 'normal text':'action', 'cast list':'action', 'new act':'action', 'end of act':'action'};
const uid = () => 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const note = text => ({id: uid(), text, ts: Date.now(), done: false});

// runs: collect [text, flags] pieces -> {x, r}
function joinRuns(pieces){
  let x = '', r = [];
  for(const [t, f] of pieces){
    if(!t) continue;
    if(f){ const last = r[r.length - 1]; if(last && last[1] === x.length && last[2] === f) last[1] += t.length; else r.push([x.length, x.length + t.length, f]); }
    x += t;
  }
  // trim, shifting runs
  const lead = x.length - x.replace(/^\s+/, '').length; x = x.slice(lead);
  const tx = x.replace(/\s+$/, ''); const cut = tx.length; x = tx;
  r = r.map(([a, b, f]) => [Math.max(0, a - lead), Math.min(cut, b - lead), f]).filter(([a, b]) => b > a);
  return {x, r};
}
const flagsOf = (o) => (o.bold ? 'b' : '') + (o.italic ? 'i' : '') + (o.underline ? 'u' : '') + (o.strike ? 's' : '');
// Fade In stores parentheticals bare and draws the "(" ")" itself; Movie Writer keeps them in the text, like Final Draft and Fountain.
function wrapParenthetical(blk){
  if(blk.t !== 'parenthetical' || !blk.x) return blk;
  if(!blk.x.startsWith('(')){ blk.x = '(' + blk.x; if(blk.r) blk.r = blk.r.map(([a, b, f]) => [a + 1, b + 1, f]); }
  if(!blk.x.endsWith(')')) blk.x += ')';
  return blk;
}
function upperKeepRuns(blk){ const up = blk.x.toUpperCase(); if(up.length === blk.x.length) blk.x = up; }
function finish(blk){ if(blk.r && !blk.r.length) delete blk.r; if(blk.m && !Object.keys(blk.m).length) delete blk.m; return blk; }

// "T H E  W O R L D" -> "THE WORLD"
function unspace(s){ return /^(\S )+\S$/.test(s.replace(/ {2,}/g, ' | ').replace(/ \| /g, '|').replace(/\|/g, ' ')) && / \S /.test(s) && !/\S\S/.test(s)
  ? s.split(/ {2,}/).map(w => w.replace(/ /g, '')).join(' ') : s; }

// tidy common mis-styled lines (e.g. "fade in" typed as a scene heading)
function fixups(b){
  const u = b.x.toUpperCase().replace(/[:.\s]+$/, '');
  if(b.t === 'scene' && !SCENE_RE.test(b.x)){
    if(/^(FADE IN|FADE OUT|FADE TO BLACK|CUT TO|SMASH CUT TO|DISSOLVE TO|MATCH CUT TO)$/.test(u)) b.t = /^FADE IN$/.test(u) ? 'action' : 'transition';
  }
  if(b.t === 'transition' || (b.t === 'action' && /^(FADE IN|FADE OUT|FADE TO BLACK)$/.test(u))){ if(/^FADE IN$/.test(u)) b.x = 'FADE IN:'; }
  return b;
}

/* ================= title page ================= */
// template text Fade In and Final Draft put on a new title page; it is dropped unless the writer replaced it
const PLACEHOLDER = /^(title|author'?s name|draft\s*information|contact\s*information|copyright \(c\)\s*\d{4}|script title|name of (first|second) writer|based on, if any|address|phone number|e-?mail( address)?)$/i;
const isPlaceholder = s => PLACEHOLDER.test(s.trim().replace(/\s+/g, ' '));
const DATEY = /\b(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?)\b|\b(19|20)\d\d\b|\bdraft\b|\brevision\b/i;
const CONTACTY = /@|\(?\d{3}\)?[\s.-]*\d{3}[\s.-]*\d{4}|\d{10}|www\.|https?:|\b(agent|manager|management|llc|inc)\b|\b\d+ \w+ (st|street|ave|avenue|rd|road|blvd)\b/i;
// lines: [{text, align, bookmark, gap}] gap = blank lines before it
function mapTitlePage(lines){
  const t = {title:'', credit:'', author:'', source:'', date:'', contact:''};
  const ls = lines.map(l => ({...l, text: l.text.replace(/\s+$/,'')})).filter(l => l.text.trim() && !isPlaceholder(l.text));
  if(!ls.length) return t;
  // split into top (centered) block and bottom block at the first big gap after the title
  let split = ls.length;
  for(let i = 1; i < ls.length; i++) if(ls[i].gap >= 8 || ls[i].bookmark === 'Copyright' || ls[i].bookmark === 'Draft' || ls[i].bookmark === 'Contact'){ split = i; break; }
  const top = ls.slice(0, split), bottom = ls.slice(split);
  const extra = [];
  let i = 0;
  const ti = top.findIndex(l => l.bookmark === 'Title');
  const first = ti >= 0 ? ti : 0;
  // a title page that starts with its credit ("Written by") has no title filled in
  if(ti >= 0 || !/^((written|screenplay|story|teleplay|created)( and \w+)?\s*by|by)$/i.test(top[first].text.trim())){
    t.title = unspace(top[first].text.trim());
    top.splice(first, 1);
  }
  // join split credit "Written" + "by"
  for(let k = 0; k < top.length - 1; k++) if(/^(written|screenplay|story|teleplay)$/i.test(top[k].text.trim()) && /^by$/i.test(top[k+1].text.trim())){ top[k].text = top[k].text.trim() + ' by'; top.splice(k + 1, 1); }
  for(i = 0; i < top.length; i++){
    const s = top[i].text.trim();
    if(top[i].bookmark === 'Author'){ t.author = t.author ? t.author + '\n' + s : s; continue; }
    if(/^((written|screenplay|story|teleplay|created)( and \w+)?\s*by|by)$/i.test(s)){
      t.credit = s; const nx = top[i + 1];
      if(nx && nx.bookmark !== 'Title' && !/^based on/i.test(nx.text.trim())){ t.author = nx.text.trim(); i++; }
      continue;
    }
    if(/^(based on|adapted from|inspired by)/i.test(s)){ const nx = top[i + 1]; t.source = s + (nx && !/^(written\b|by$)/i.test(nx.text.trim()) ? '\n' + nx.text.trim() : ''); if(nx && t.source.includes(nx.text.trim())) i++; continue; }
    extra.push(s);
  }
  if(extra.length) t.title = [t.title, ...extra].join('\n');
  const dates = [], contact = [];
  bottom.forEach(l => {
    const s = l.text.trim();
    if(l.bookmark === 'Contact' || (!/draft|revision/i.test(s) && CONTACTY.test(s))) contact.push(s);
    else if(l.bookmark === 'Draft' || DATEY.test(s)) dates.push(s);
    else if(l.bookmark === 'Copyright') {}
    else contact.push(s);
  });
  t.date = dates.join('\n'); t.contact = contact.join('\n');
  if(!t.credit && t.author) t.credit = 'Written by';
  return t;
}

// Title page lines as imported: template placeholders blanked (their line keeps its space), space-padded lines trimmed
// and aligned the way they were padded, Courier-family text set in Courier 12 (other display fonts are kept),
// the title block centred, and every line tagged with the field it fills so contact sits bottom left and the
// draft/date bottom right.
function tidyCover(t){
  const lines = t.importedLines || [];
  // each field's lines are used once, in order, so a name repeated in the contact block is tagged as contact
  const left = Object.fromEntries(['title','credit','author','source','date','contact'].map(k => [k, (t[k] || '').split('\n').map(l => l.trim()).filter(Boolean)]));
  const fieldOf = text => {
    const k = Object.keys(left).find(k => left[k].includes(text));
    if(k){ left[k].splice(left[k].indexOf(text), 1); return k; }
    return t.credit && t.credit.toLowerCase().split(/\s+/).includes(text.toLowerCase()) ? 'credit' : undefined; // "Written" + "by" on two lines
  };
  const courier = f => !f || /courier/i.test(f);
  // an untouched template keeps only its "Written by": that is a placeholder too
  const untouched = !['title','author','source','date','contact'].some(k => (t[k] || '').trim());
  if(untouched) t.credit = '';
  let bottom = false;
  for(const line of lines){
    if(line.picture) continue;
    const raw = line.spans?.length ? line.spans.map(sp => sp.text || '').join('') : line.text || '';
    if(isPlaceholder(raw) || (untouched && /^\s*(written\s*)?by\s*$/i.test(raw))){ line.text = ''; line.spans = []; delete line.bookmark; continue; }
    const text = raw.trim(), lead = raw.length - raw.replace(/^ +/, '').length;
    if(text !== raw){
      if(lead >= 4 && (!line.alignment || line.alignment === 'left')) line.alignment = lead + text.length / 2 > 42 ? 'right' : 'center';
      line.text = text;
      const spans = (line.spans || []).filter(sp => sp.text);
      if(spans.length){ spans[0].text = spans[0].text.replace(/^\s+/, ''); spans[spans.length - 1].text = spans[spans.length - 1].text.replace(/\s+$/, ''); }
      line.spans = spans.filter(sp => sp.text);
    }
    if(courier(line.fontName)){ line.fontName = 'Courier'; line.pointSize = 12; }
    for(const sp of line.spans || []) if(courier(sp.font) && courier(line.fontName)){ sp.font = 'Courier'; sp.size = 12; }
    if(!text) continue;
    const mark = (line.bookmark || '').toLowerCase(), field = fieldOf(text) || (mark === 'draft' ? 'date' : mark) || undefined;
    if(field) line.bookmark = field; else delete line.bookmark;
    if(['date','contact','copyright'].includes(field)) bottom = true;
    if(!bottom) line.alignment = 'center';
  }
  // nothing left to show: no title page, rather than a blank one
  if(!lines.some(l => l.text || l.picture)) delete t.importedLines;
  return t;
}

/* ================= Fade In / Open Screenplay Format ================= */
function osfStyles(doc){
  const styles = {};
  kids(find(doc, 'styles'), 'style').forEach(s => { styles[(s.a.name || '').toLowerCase()] = s.a; });
  const resolve = (name, depth = 0) => {
    const s = styles[(name || '').toLowerCase()];
    if(!s || depth > 8) return {type: TYPE_OF[(name || '').toLowerCase()] || null, allcaps: false};
    const own = TYPE_OF[(s.name || '').toLowerCase()];
    const base = s.basestyle && s.basestyle !== s.name ? resolve(s.basestyle, depth + 1) : {type: null, allcaps: false};
    return {type: own || base.type, allcaps: s.allcaps === '1' || (s.allcaps === undefined && base.allcaps)};
  };
  return resolve;
}
function osfPara(p, resolve){
  const st = kid(p, 'style') || {a:{}};
  const baseName = st.a.basestyle || st.a.base || st.a.name || 'Action';
  const info = resolve(baseName);
  const pieces = [];
  let images = 0;
  for(const c of p.c){
    if(typeof c !== 'object') continue;
    if(c.tag === 'text'){
      const a = c.a;
      pieces.push([textIn(c), flagsOf({bold: a.bold === '1', italic: a.italic === '1', underline: a.underline === '1', strike: a.strikethrough === '1'})]);
    } else if(c.tag === 'image') images++;
  }
  const {x, r} = joinRuns(pieces);
  return {baseName, info, x, r, images, align: st.a.align, pagebreak: st.a.pagebreakbefore === '1', note: p.a.note, bookmark: p.a.bookmark,
          number: p.a.number || p.a.scene_number || st.a.number, revision: p.a.revision || st.a.revision, dual: p.a.dual === '1' || st.a.dual === '1'};
}
/* the file's own page settings, so its pages break where they did in Fade In (see pagination.js).
   Fade In stores lengths in tenths of a millimetre. */
const LAYOUT_STYLE = {scene:'Scene Heading', action:'Action', character:'Character', parenthetical:'Parenthetical', dialogue:'Dialogue', transition:'Transition', shot:'Shot'};
function osfStyleAttr(doc){
  const styles = {};
  kids(find(doc, 'styles'), 'style').forEach(s => { const k = (s.a.name || '').toLowerCase(); styles[k] = {...(styles[k] || {}), ...s.a}; });
  const attr = (name, key, depth = 0) => {
    const s = styles[(name || '').toLowerCase()];
    if(!s || depth > 8) return undefined;
    if(s[key] != null) return s[key];
    return s.basestyle && s.basestyle.toLowerCase() !== (name || '').toLowerCase() ? attr(s.basestyle, key, depth + 1) : undefined;
  };
  return attr;
}
function osfLayout(doc, attr){
  const set = find(doc, 'settings');
  if(!set) return null;
  const a = set.a, num = (v, d) => Number.isFinite(parseFloat(v)) ? parseFloat(v) : d;
  const inch = v => v / 254;
  const lpi = num(a.normal_linesperinch, 6), spacing = num(a.element_spacing, 1);
  const textWidth = inch(num(a.page_width, 2159) - num(a.margin_left, 317) - num(a.margin_right, 317));
  const layout = {app: 'Fade In', lines: Math.floor(inch(num(a.page_height, 2794) - num(a.margin_top, 266) - num(a.margin_bottom, 228)) * lpi + 1e-6),
    width: {}, space: {}, sentences: a.break_on_sentences !== 'false', hang: true, parens: 'outside'};
  for(const [t, name] of Object.entries(LAYOUT_STYLE)){
    layout.width[t] = Math.max(8, Math.floor((textWidth - inch(num(attr(name, 'leftindent'), 0)) - inch(num(attr(name, 'rightindent'), 0))) * 10 + 1e-6));
    layout.space[t] = Math.round(num(attr(name, 'spacebefore'), 0) * spacing);
  }
  return layout;
}
function parseOsfXml(xml, assets=new Map()){
  const doc = typeof xml==='string' ? parseXml(xml) : xml;
  const resolve = osfStyles(doc);
  const warnings = [], stats = {images: 0, notes: 0, runs: 0, bookmarks: 0};
  // title page
  const tpNode = find(doc, 'titlepage');
  const tpLines = []; let gap = 0;
  if(tpNode) kids(tpNode, 'para').forEach(p => {
    const q = osfPara(p, resolve);
    if(!q.x.trim() || isPlaceholder(q.x)){ gap++; return; }
    q.x.split('\n').forEach((line, k) => tpLines.push({text: line, align: q.align, bookmark: k ? '' : q.bookmark, gap: k ? 0 : gap}));
    gap = 0;
  });
  const title = mapTitlePage(tpLines);
  if(tpNode) title.importedLines=kids(tpNode,'para').map(p=>{
    const q=osfPara(p,resolve), span=kid(p,'text')?.a || {}, style=kid(p,'style')?.a || {};
    const line={text:q.x,alignment:q.align || 'left',spans:kids(p,'text').map(n=>({
      text:textIn(n),font:n.a.font||style.font,size:Number(n.a.size||style.size)||undefined,
      style:[['bold','Bold'],['italic','Italic'],['underline','Underline']].filter(([key])=>(n.a[key]??style[key])==='1').map(([,value])=>value).join('+')
    }))};
    if(q.bookmark) line.bookmark=q.bookmark;
    if(span.font || style.font) line.fontName=span.font || style.font;
    const size=Number(span.size || style.size);if(size>0)line.pointSize=size;
    return line;
  });
  tidyCover(title);
  // body
  const paras = kids(find(doc, 'paragraphs'), 'para');
  const blocks = [];
  const attr = osfStyleAttr(doc), layout = osfLayout(doc, attr);
  // rows before a paragraph as Fade In lays it out: its style's space before, and each blank paragraph above it
  const spaceOf = p => { const st = kid(p, 'style') || {a:{}}; const v = parseFloat(st.a.spacebefore ?? attr(st.a.basestyle || st.a.name || 'Action', 'spacebefore')); return Number.isFinite(v) ? Math.round(v) : 0; };
  const keepsNext = p => { const st = kid(p, 'style') || {a:{}}; return (st.a.keepwithnext ?? attr(st.a.basestyle || st.a.name || 'Action', 'keepwithnext')) === '1'; };
  // keepRows: blank keep-with-next paragraphs (an empty Character) move to the next page with what follows
  let pendingBreak = false, blankRows = 0, keepRows = 0;
  for(const p of paras){
    const q = osfPara(p, resolve);
    // line breaks at the start or end of a paragraph print as blank lines in Fade In
    const raw = layout ? kids(p, 'text').map(textIn).join('') : '', breaks = re => ((re.exec(raw) || [''])[0].match(/\n/g) || []).length;
    if(layout && !q.images && !q.x.trim()){
      const rows = spaceOf(p) + 1 + breaks(/\s*$/);
      keepRows = keepsNext(p) ? keepRows + (keepRows ? rows : rows - spaceOf(p)) : 0;
      blankRows += rows;
    }
    else if(layout) blankRows += breaks(/^\s*/);
    if(q.pagebreak) pendingBreak = true;
    if(q.images){
      const pairId=q.images>1?uid():null;
      let offset=0;
      for(const node of kids(p,'image')){
        const source=assets.get(node.a.src);
        if(!source){
          blocks.push({t:'action',x:'[IMAGE]',m:{notes:[note('The embedded image asset could not be read.')]}});
          warnings.push('An embedded image could not be read');continue;
        }
        const rawScale=Number(node.a.scale), scale=rawScale>0?rawScale:1;
        const aspect=source.pixelWidth/source.pixelHeight;
        // Fade In draws a picture at about 0.45 pt per pixel times its scale (measured from its PDFs)
        const width=Math.min(432,500*aspect*scale,source.pixelWidth*.45*scale);
        const picture={src:source.src,width,height:width/aspect};
        if(pairId){picture.pairId=pairId;picture.pairOffset=offset;offset+=width+12;}
        const meta={picture};if(q.align)meta.align=q.align;
        if(pendingBreak){meta.pageBreak=true;pendingBreak=false;}
        blocks.push({t:'action',x:'',m:meta});stats.images++;
      }
    }
    if(!q.x.trim()){ if(q.note){ const last = blocks[blocks.length - 1]; if(last){ last.m = last.m || {}; (last.m.notes = last.m.notes || []).push(note(q.note.trim())); stats.notes++; } } continue; }
    const t = q.info.type || 'action';
    const b = {t, x: q.x, r: q.r, m: {}};
    if(q.info.allcaps || ['scene','character','transition'].includes(t)) upperKeepRuns(b);
    if(q.align && q.align !== 'left' && (t === 'action' || t === 'shot' || t === 'scene')) b.m.align = q.align;
    if(pendingBreak && blocks.length){ b.m.pageBreak = true; } pendingBreak = false;
    if(q.note && q.note.trim()){ b.m.notes = [note(q.note.trim())]; stats.notes++; }
    if(q.bookmark){ b.m.bookmark = q.bookmark; stats.bookmarks++; }
    if(q.number && t === 'scene') b.m.sn = q.number;
    if(q.revision) b.m.rev = q.revision;
    if(q.dual && t === 'character') b.m.dual = true;
    stats.runs += b.r.length;
    const done = finish(fixups(wrapParenthetical(b)));
    if(layout){
      const sp = spaceOf(p);
      if(sp !== layout.space[done.t]) (done.m = done.m || {}).sp = sp;
      if(blankRows) (done.m = done.m || {}).gap = blankRows;
      if(keepRows) (done.m = done.m || {}).keep = keepRows;
      blankRows = breaks(/\s*$/); keepRows = 0;
    }
    blocks.push(done);
  }
  return layout ? {title, blocks, stats, warnings, extra: {layout}} : {title, blocks, stats, warnings};
}
function rasterInfo(bytes){
  const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(bytes.length>=24 && dv.getUint32(0)===0x89504e47 && dv.getUint32(4)===0x0d0a1a0a){
    const pixelWidth=dv.getUint32(16),pixelHeight=dv.getUint32(20);
    return pixelWidth && pixelHeight ? {format:'png',pixelWidth,pixelHeight} : null;
  }
  if(bytes.length<4 || dv.getUint16(0)!==0xffd8)return null;
  let offset=2;
  while(offset+4<=bytes.length && bytes[offset]===255){
    while(bytes[offset]===255)offset++;
    const marker=bytes[offset++];
    if(marker===0xda || marker===0xd9 || offset+2>bytes.length)return null;
    const length=dv.getUint16(offset);if(length<2 || offset+length>bytes.length)return null;
    if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker) && length>=7){
      const pixelWidth=dv.getUint16(offset+5),pixelHeight=dv.getUint16(offset+3);
      return pixelWidth && pixelHeight ? {format:'jpeg',pixelWidth,pixelHeight} : null;
    }
    offset+=length;
  }
  return null;
}
async function parseFadeIn(bytes){
  const z = await unzip(bytes);
  const name = z.names.find(n => /(^|\/)document\.xml$/i.test(n)) || z.names.find(n => /\.xml$/i.test(n));
  if(!name) throw new Error('no screenplay inside this .fadein file');
  const doc=parseXml(await z.text(name)),assets=new Map();
  for(const src of new Set(findAll(doc,'image').map(node=>node.a.src).filter(Boolean))){
    const bytes=await z.read(src) || await z.read(name.slice(0,name.lastIndexOf('/')+1)+src);
    if(!bytes) continue;
    const info=rasterInfo(bytes);if(!info) continue;
    let binary='';
    for(let i=0;i<bytes.length;i+=8192) binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
    assets.set(src,{...info,src:'data:image/'+info.format+';base64,'+btoa(binary)});
  }
  const res = parseOsfXml(doc,assets);
  res.format = 'Fade In';
  return res;
}

/* ================= Final Draft ================= */
// AllCaps is a display style in Final Draft (the file keeps the typed case): bring it in as the capitals the writer sees
const capsOf = (t, s) => /allcaps/i.test(t.a.Style || '') && s.toUpperCase().length === s.length ? s.toUpperCase() : s;
function fdxRuns(p){
  const pieces = [];
  kids(p, 'Text').forEach(t => {
    const st = (t.a.Style || '').toLowerCase();
    pieces.push([capsOf(t, textIn(t)), flagsOf({bold: st.includes('bold'), italic: st.includes('italic'), underline: st.includes('underline'), strike: st.includes('strikeout') || st.includes('strikethrough')})]);
  });
  return joinRuns(pieces);
}
/* Final Draft keeps more than Movie Writer edits (element settings, header, SmartType lists, scene properties, note details).
   Those pieces are kept with the script so Save as Final Draft writes them back. */
const xmlEsc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function toXml(n){
  if(typeof n === 'string') return xmlEsc(n);
  const mixed = n.c.some(c => typeof c === 'object');
  const c = n.c.filter(k => typeof k === 'object' || !mixed || k.trim());
  const a = Object.entries(n.a).map(([k, v]) => ' ' + k + '="' + xmlEsc(v) + '"').join('');
  return c.length ? '<' + n.tag + a + '>' + c.map(toXml).join('') + '</' + n.tag + '>' : '<' + n.tag + a + '/>';
}
const FDX_NAME = {scene:'scene heading', action:'action', character:'character', dialogue:'dialogue', parenthetical:'parenthetical', transition:'transition', shot:'shot'};
// written fresh on export / window state that points into the old text
const FDX_OWN = new Set(['Content', 'TitlePage', 'Revisions', 'LockedPages', 'Images', 'SmartType']);
const FDX_DROP = /^(WindowState|TextState|SplitState|Navigator|\w*NavigatorPreferences)$/;
const FDX_RUN_STYLE = /^(bold|italic|underline|strikeout|strikethrough)$/i;
function fdxKeep(fd){
  const order = [];
  for(const n of kids(fd)){
    if(n.tag === 'ScriptNotes' && kids(n, 'ScriptNote').length) continue;
    if(FDX_OWN.has(n.tag)) order.push([n.tag]);
    else if(!FDX_DROP.test(n.tag)) order.push([n.tag, toXml(n)]);
  }
  const tp = kid(fd, 'TitlePage'), hf = kid(tp, 'HeaderAndFooter');
  const smart = {}, st = kid(fd, 'SmartType');
  if(st) for(const list of kids(st)){
    smart[list.tag] = kids(list).map(textIn).map(x => x.trim()).filter(Boolean);
    if(list.a.Separator != null) smart[list.tag + 'Separator'] = list.a.Separator;
  }
  const rv = kid(fd, 'Revisions');
  return {version: fd.a.Version || '', order, titleHeader: hf ? toXml(hf) : '', smart: st ? smart : null,
    revisions: rv ? {a: rv.a, sets: kids(rv, 'Revision').map(r => r.a)} : null};
}
/* the file's own page settings, same shape as osfLayout (see pagination.js). Final Draft stores
   margins and SpaceBefore in points, page size and indents in inches from the page's left edge.
   Header and footer sit inside the top and bottom margins, so they don't cost body rows. */
function fdxLayout(fd){
  const pl = kid(fd, 'PageLayout'), els = kids(fd, 'ElementSettings');
  if(!pl && !els.length) return null;
  const num = (v, d) => Number.isFinite(parseFloat(v)) ? parseFloat(v) : d;
  const a = pl ? pl.a : {}, size = kid(pl, 'PageSize');
  const layout = {app: 'Final Draft', lines: Math.floor((num(size?.a.Height, 11) * 72 - num(a.TopMargin, 72) - num(a.BottomMargin, 72)) / 12 + 1e-6),
    width: {}, space: {}, sentences: a.BreakDialogueAndActionAtSentences !== 'No', hang: false, parens: 'inside'};
  for(const [t, name] of Object.entries(LAYOUT_STYLE)){
    const e = els.find(x => (x.a.Type || '').toLowerCase() === name.toLowerCase()), ps = kid(e, 'ParagraphSpec');
    if(!ps) continue;
    const pt = num(kid(e, 'FontSpec')?.a.Size, 12), l = num(ps.a.LeftIndent, NaN), r = num(ps.a.RightIndent, NaN);
    if(Number.isFinite(l) && Number.isFinite(r) && r > l) layout.width[t] = Math.floor((r - l) * 120 / pt + 1e-6);
    if(ps.a.SpaceBefore != null) layout.space[t] = Math.round(num(ps.a.SpaceBefore, 0) / 12);
  }
  const db = kid(kid(fd, 'MoresAndContinueds'), 'DialogueBreaks');
  if(db){
    layout.more = db.a.BottomOfPage === 'No' ? '' : (db.a.DialogueBottom || '(MORE)');
    layout.contd = db.a.TopOfNext === 'No' ? '' : (db.a.DialogueTop || "(CONT'D)");
  }
  return layout;
}
// per-paragraph details Movie Writer does not model; runs are only reused while the text is unchanged
function fdxParagraph(p, type, x){
  const fx = {};
  if(FDX_NAME[type] !== (p.a.Type || 'Action').toLowerCase()) fx.type = p.a.Type || 'Action';
  const pa = {};
  for(const [k, v] of Object.entries(p.a)) if(!['Type', 'Number', 'StartsNewPage'].includes(k)) pa[k] = v;
  if(Object.keys(pa).length) fx.p = pa;
  const texts = kids(p, 'Text'), runs = [];
  let raw = '';
  for(const t of texts){
    const s = capsOf(t, textIn(t)), at = {};
    for(const [k, v] of Object.entries(t.a)) if(k !== 'Style' && k !== 'RevisionID') at[k] = v;
    const odd = (t.a.Style || '').split('+').filter(w => w && !FDX_RUN_STYLE.test(w));
    if(odd.length) at.Style = odd.join('+');
    runs.push([raw.length, raw.length + s.length, at]); raw += s;
  }
  if(runs.some(r => Object.keys(r[2]).length)){
    const lead = raw.length - raw.replace(/^\s+/, '').length;
    fx.runs = {x, r: runs.map(([a, z, at]) => [Math.max(0, a - lead), Math.min(x.length, z - lead), at]).filter(([a, z]) => z > a || !x.length)};
  }
  const other = kids(p).filter(n => !['Text', 'SceneProperties', 'ScriptNote', 'Picture', 'DualDialogue'].includes(n.tag) && (kids(n).length || textIn(n).trim() || Object.keys(n.a).length));
  if(other.length) fx.kids = other.map(toXml).join('');
  return fx;
}
function parseFdx(xml){
  const doc = parseXml(xml);
  const fd = find(doc, 'FinalDraft');
  if(!fd) throw new Error('not a Final Draft file');
  const content = kid(fd, 'Content');
  const warnings = [], stats = {images: 0, notes: 0, runs: 0, bookmarks: 0};
  const blocks = [];
  const imageData=new Map(kids(kid(fd,'Images'),'Image').map(im=>[im.a.Id,im]));
  function readPicture(p,pic=kid(p,'Picture')){
    if(!pic) return null;
    const entry=imageData.get(pic.a.Id);
    if(!entry) throw Error('Missing FDX image data');
    const encoded=textIn(entry).replace(/\s/g,''), size=Number(entry.a.Length);
    if(!Number.isSafeInteger(size)||size<1||size>4*encoded.length) throw Error('Invalid FDX image size');
    const bytes=new Uint8Array(size);
    let next=0;
    for(let i=0;i<encoded.length;){
      let word=0;
      if(encoded[i]==='~') i++;
      else {
        if(i+5>encoded.length) throw Error('Incomplete FDX image');
        for(let j=0;j<5;j++){
          const c=encoded[i++],digit=({'v':'&','w':'<','x':'>'}[c]||c).charCodeAt(0)-33;
          if(digit<0||digit>=85) throw Error('Invalid FDX image');
          word=word*85+digit;
        }
        if(word>0xffffffff) throw Error('Invalid FDX image word');
      }
      if(next>=size) throw Error('Unexpected FDX image data');
      for(let j=0;j<4 && next<size;j++){bytes[next++]=word&255;word>>>=8;}
    }
    if(next!==size) throw Error('Truncated FDX image');
    let parts=[];for(let i=0;i<size;i+=8192) parts.push(String.fromCharCode(...bytes.subarray(i,i+8192)));
    const mime=bytes[0]===0xff?'jpeg':bytes[0]===71?'gif':'png';
    const scale=Math.min(100,Math.max(.01,Number(pic.a['mw:Scale'])||1));
    const width=Number(pic.a['mw:Width'])||Number(pic.a.Width)||300;
    const height=Number(pic.a['mw:Height'])||Number(pic.a.Height)||200;
    return {src:'data:image/'+mime+';base64,'+btoa(parts.join('')),width:width/scale,height:height/scale,...(scale!==1?{scale}:{})};
  }
  // "Blue Rev. (12/15/26)", "2nd Pink Rev. (mm/dd/yy)" -> set name and ISO date
  const revisionSet=n=>{
    let name=n.a['mw:Set'] || String(n.a.Name || '').replace(/\s+Rev\..*$/i,'').trim() || 'Revision '+n.a.ID;
    name=name.replace(/^2nd\s+/i,'Double ').replace(/^3rd\s+/i,'Triple ').replace(/^4th\s+/i,'Quadruple ');
    let date=n.a['mw:Date'] || '';
    const d=/(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})/.exec(n.a.Name || '');
    if(!date && d) date=(d[3].length===2?'20'+d[3]:d[3])+'-'+d[1].padStart(2,'0')+'-'+d[2].padStart(2,'0');
    return {id:Number(n.a.ID),name,date:date || null,issued:n.a['mw:Issued']==='Yes',pages:n.a['mw:Pages'] ? n.a['mw:Pages'].split(',') : null};
  };
  const revisionNode=kid(fd,'Revisions');
  const revisionList=findAll(fd,'Revision').map(revisionSet);
  const revisions=new Map(revisionList.map(r=>[String(r.id),r.name]));
  const usedRevisions=new Set();
  // Final Draft outline elements (Outline 1-3, Summary, Sequence, Note) do not print: keep them as notes on the next element
  let outlineNotes = [];
  const noteText = n => findAll(n, 'Text').map(textIn).join('').trim();
  const push = (p, dual) => {
    const kind = (p.a.Type || 'Action').toLowerCase();
    if(/^(outline \d|summary|sequence|note)$/.test(kind)){
      const txt = fdxRuns(p).x.trim(); if(!txt) return;
      const {Type, ...a} = p.a; const n = note(txt); n.fdx = {type: Type, a};
      const {RevisionID, ...t} = kid(p, 'Text')?.a || {}; if(Object.keys(t).length) n.fdx.t = t;
      outlineNotes.push(n); return;
    }
    const type = TYPE_OF[kind] || 'action';
    const {x, r} = fdxRuns(p);
    const pictures=kids(p,'Picture');
    if(pictures.length){
      const pairId=pictures.length>1?uid():null,align=(p.a.Alignment || 'center').toLowerCase();
      let offset=0;
      for(const node of pictures){
        const picture=readPicture(p,node);
        if(pairId){picture.pairId=pairId;picture.pairOffset=Number(node.a['mw:Offset'] ?? offset);}
        blocks.push({t:'action',x:'',m:{picture,align}});stats.images++;offset+=picture.width;
      }
      return;
    }
    const b = {t: type, x, r, m: {}};
    const fx = fdxParagraph(p, type, x);
    const first=kid(p,'Text');
    if(first?.a.Font) b.m.fontOverride=first.a.Font;
    const revisionRuns=[];let revisionOffset=0;
    for(const n of kids(p,'Text')){
      const end=revisionOffset+textIn(n).length,name=revisions.get(n.a.RevisionID);
      if(name && end>revisionOffset) revisionRuns.push([revisionOffset,end,name]);
      revisionOffset=end;
    }
    if(revisionRuns.length){
      const at=name=>revisionList.findIndex(r=>r.name===name);
      const merged=[];
      for(const r of revisionRuns){ const last=merged.at(-1); if(last && last[2]===r[2] && last[1]===r[0]) last[1]=r[1]; else merged.push(r); }
      b.m.rr=merged;
      b.m.revs=[...new Set(merged.map(r=>r[2]))].sort((p,q)=>at(p)-at(q));
      b.m.rev=b.m.revs.at(-1);
      b.m.revs.forEach(n=>usedRevisions.add(n));
    }
    const al = (p.a.Alignment || '').toLowerCase();
    if((al === 'center' || al === 'right')) b.m.align = al;
    if(p.a.StartsNewPage === 'Yes') b.m.pageBreak = true;
    if(p.a.Number && type === 'scene') b.m.sn = p.a.Number;
    if(dual && type === 'character' && dual.seen++ === 1) b.m.dual = true;
    const sp = kid(p, 'SceneProperties');
    if(sp){
      const summary = kid(sp, 'Summary'), syn = summary ? findAll(summary, 'Text').map(textIn).join('').trim() : '';
      if(sp.a.Title) b.m.synopsis = sp.a.Title;
      if(syn) b.m.synopsis = (b.m.synopsis ? b.m.synopsis + '. ' : '') + syn;
      fx.scene = {a: sp.a, inner: kids(sp).map(toXml).join(''), syn: b.m.synopsis || ''};
    }
    // notes Final Draft stores inline in the paragraph, plus any outline text waiting for an element
    const inline = kids(p, 'ScriptNote').map(n => { const t = noteText(n); if(!t) return null; const o = note(t); o.fdx = {a: n.a}; return o; }).filter(Boolean);
    const notes = [...outlineNotes, ...inline]; outlineNotes = [];
    if(notes.length){ b.m.notes = notes; stats.notes += notes.length; }
    if(Object.keys(fx).length) b.m.fdx = fx;
    stats.runs += r.length;
    blocks.push(finish(b));
  };
  if(content) kids(content, 'Paragraph').forEach(p => {
    const dd = kid(p, 'DualDialogue');
    if(dd){ const d = {seen: 0}; kids(dd, 'Paragraph').forEach(q => push(q, d)); return; }
    push(p);
  });
  const tail = blocks[blocks.length - 1];
  if(outlineNotes.length && tail){ tail.m = tail.m || {}; outlineNotes.forEach(n => { n.fdx.after = true; }); (tail.m.notes = tail.m.notes || []).push(...outlineNotes); stats.notes += outlineNotes.length; }
  // script notes: attach to the paragraph whose text range contains them (by order), else to the first block
  const notesNode = kid(fd, 'ScriptNotes');
  if(notesNode) kids(notesNode, 'ScriptNote').forEach(n => {
    const txt = findAll(n, 'Text').map(textIn).join('').trim(); if(!txt) return;
    const range = (n.a.Range || '').split(','); const pos = parseInt(range[0], 10);
    let target = blocks[0];
    if(!isNaN(pos)){ let acc = 0; for(const b of blocks){ if(acc + b.x.length + 1 > pos){ target = b; break; } acc += b.x.length + 1; } }
    if(target){ target.m = target.m || {}; (target.m.notes = target.m.notes || []).push(note(txt)); stats.notes++; }
  });
  // title page
  const tp = kid(fd, 'TitlePage');
  const lines = []; let gap = 0;
  // only the title page's own Content: its HeaderAndFooter holds the page-number header ("."), not title text
  const tpParas = kids(kid(tp, 'Content'), 'Paragraph');
  tpParas.forEach(p => {
    const {x} = fdxRuns(p);
    if(!x.trim() || isPlaceholder(x)){ gap++; return; }
    x.split('\n').forEach((line, k) => lines.push({text: line, align: (p.a.Alignment || '').toLowerCase(), bookmark: '', gap: k ? 0 : gap}));
    gap = 0;
  });
  if(lines.length && !lines.some(l => l.gap >= 8)){ const k = lines.findIndex((l, i) => i > 0 && l.align !== 'center'); if(k > 0) lines[k].gap = 8; }
  const title=mapTitlePage(lines);
  if(tp){
    title.importedLines=tpParas.map(p=>{
      const t=kid(p,'Text'),line={text:fdxRuns(p).x,alignment:(p.a.Alignment || 'left').toLowerCase()};
      const picture=readPicture(p);if(picture){line.picture=picture;stats.images++;}
      line.spans=kids(p,'Text').map(n=>({text:textIn(n),font:n.a.Font,size:Number(n.a.Size)||undefined,style:n.a.Style,color:n.a.Color}));
      line.newPage=p.a.StartsNewPage==='Yes';
      for(const [key,attr] of [['leftIn','LeftIndent'],['rightIn','RightIndent'],['before','SpaceBefore']]){
        if(p.a[attr]!=null && Number.isFinite(Number(p.a[attr])))line[key]=Number(p.a[attr]);
      }
      if(t?.a.Font) line.fontName=t.a.Font;
      if(Number(t?.a.Size)>0) line.pointSize=Number(t.a.Size);
      if(p.a['mw:Bookmark']) line.bookmark=p.a['mw:Bookmark'];
      return line;
    });
    const fields={title:'title',credit:'credit',author:'author',source:'source',draft:'date',date:'date',contact:'contact'};
    const tagged={};
    for(const line of title.importedLines){const k=fields[line.bookmark?.toLowerCase()];if(k)(tagged[k] ||= []).push(line.text);}
    for(const [k,v] of Object.entries(tagged)) title[k]=v.join('\n');
    tidyCover(title);
  }
  const extra={fdx:fdxKeep(fd)}, layout=fdxLayout(fd);
  if(layout) extra.layout=layout;
  // Final Draft lists its whole template of sets; keep the ones in use and the active one.
  const activeId=Number(revisionNode?.a.ActiveSet) || 0, mode=revisionNode?.a.RevisionMode==='Yes';
  const keptSets=revisionList.filter(r=>usedRevisions.has(r.name) || (mode && r.id===activeId));
  if(keptSets.length){
    const active=keptSets.find(r=>r.id===activeId) || keptSets.at(-1);
    extra.production={rev:{on:mode,current:active.name,show:revisionNode?.a.RevisionsShown==='All'?'all':'current',paper:revisionNode?.a.ShowPageColor==='Yes',
      sets:keptSets.map(r=>({name:r.name,date:r.date,issued:r.issued || r.id<active.id,...(r.pages?{pages:r.pages}:{})}))}};
  }
  const locked=kids(kid(fd,'LockedPages'),'LockedPage');
  if(locked.length){
    // outline paragraphs (kept as notes) still count in Final Draft's text positions
    const outline=(b,after)=>(b.m?.notes || []).filter(n=>n.fdx?.type && !!n.fdx.after===after).reduce((s,n)=>s+n.text.length+1,0);
    const starts=[0];
    for(const b of blocks){ starts[starts.length-1]+=outline(b,false); starts.push(starts.at(-1)+(b.m?.picture ? 1 : b.x.length)+1+outline(b,true)); }
    const records=blocks.map(b=>{
      const meta=b.m ||= {};
      meta.lockId=uid();
      return {id:meta.lockId,text:b.x,kind:b.t,style:JSON.stringify([meta.pageBreak,meta.align,meta.fontOverride,meta.sn,meta.picture?.width,meta.picture?.height])};
    });
    let index=0,previous=-1;
    const pages=locked.map((n,i)=>{
      const pos=Number(n.a.Position),label=n.a.PageNumber;
      if(!/^\d+$/.test(n.a.Position || '') || !Number.isSafeInteger(pos) || pos<previous || pos>starts.at(-1) || !label || (!i && pos!==0)) throw Error('Invalid or unsupported FDX locked page position');
      previous=pos;
      while(index<blocks.length && starts[index+1]<=pos) index++;
      return {id:records[index]?.id || null, offset:Math.min(pos-starts[index],blocks[index]?.x.length || 0), rows:null,label,deleted:n.a.Deleted==='1',level:Number(n.a.LockLevel)||0,levelIndex:Number(n.a.LevelIndex)||0};
    });
    extra.pageLocks={records,pages};
  }
  return {title, blocks, extra, stats, warnings, format:'Final Draft'};
}

/* ================= Fountain ================= */
// emphasis: ***bold italic***, **bold**, *italic*, _underline_ ; \* escapes
function emphasis(src){
  if(!/[*_]/.test(src)) return {x: src.replace(/\\([*_])/g, '$1'), r: []};
  const flags = [], out = [];
  let i = 0; const open = {b: false, i: false, u: false};
  const cur = () => (open.b ? 'b' : '') + (open.i ? 'i' : '') + (open.u ? 'u' : '');
  const closes = (tok, from) => { const k = src.indexOf(tok, from); return k > from; };
  while(i < src.length){
    const c = src[i];
    if(c === '\\' && (src[i+1] === '*' || src[i+1] === '_')){ out.push(src[i+1]); flags.push(cur()); i += 2; continue; }
    if(src.startsWith('***', i) && (open.b && open.i || closes('***', i + 3))){ open.b = open.i = !(open.b && open.i); i += 3; continue; }
    if(src.startsWith('**', i) && (open.b || closes('**', i + 2))){ open.b = !open.b; i += 2; continue; }
    if(c === '*' && (open.i || closes('*', i + 1))){ open.i = !open.i; i++; continue; }
    if(c === '_' && (open.u || closes('_', i + 1))){ open.u = !open.u; i++; continue; }
    out.push(c); flags.push(cur()); i++;
  }
  const pieces = []; let k = 0;
  while(k < out.length){ let j = k; while(j < out.length && flags[j] === flags[k]) j++; pieces.push([out.slice(k, j).join(''), flags[k]]); k = j; }
  return joinRuns(pieces);
}
function parseFountainRich(text, baseParse){
  const parse = baseParse || (root.MW && root.MW.parseFountain);
  if(!parse) throw new Error('Fountain parser unavailable');
  const res = parse(text.replace(/^﻿/, ''));
  const stats = {images: 0, notes: 0, runs: 0, bookmarks: 0};
  const blocks = res.blocks.filter(b => b.x && b.x.trim()).map(b => {
    const e = emphasis(b.x);
    const nb = {t: b.t, x: e.x, r: e.r, m: b.m ? {...b.m} : {}};
    if(nb.m.notes) stats.notes += nb.m.notes.length;
    if(/^>\s*.*\s*<$/.test(b.x)) {}
    stats.runs += nb.r.length;
    return finish(nb);
  });
  const t = res.title || {};
  const title = {title: unspace((t.title || '').trim()), credit: t.credit || '', author: t.author || t.authors || '', source: t.source || '',
                 date: t['draft date'] || t.date || '', contact: t.contact || ''};
  title.fieldRuns={};
  for(const key of Object.keys(title)){
    if(typeof title[key]!=='string')continue;
    const styled=emphasis(title[key]);title[key]=styled.x;
    if(styled.r.length)title.fieldRuns[key]=styled.r;
  }
  return {title, blocks, stats, warnings: [], format: 'Fountain'};
}
async function parseHighland(bytes, baseParse){
  const z = await unzip(bytes);
  const name = z.names.find(n => /\.(fountain|md|markdown|txt)$/i.test(n) && !/__MACOSX/.test(n));
  if(!name) throw new Error('no script text inside this .highland file');
  const res = parseFountainRich(await z.text(name), baseParse); res.format = 'Highland'; return res;
}

/* ================= detection + stats ================= */
function detect(name, head){
  const ext = (name.match(/\.([^.\/]+)$/) || [,''])[1].toLowerCase();
  if(/<document[^>]+Open Screenplay Format|<document[\s>][\s\S]*<paragraphs/i.test(head)) return 'osf';
  if(/^\s*<\?xml[\s\S]*<FinalDraft/i.test(head)) return 'fdx';
  if(ext === 'pdf' || head.startsWith('%PDF')) return 'pdf';
  if(ext === 'fadein') return head.startsWith('PK') ? 'fadein' : (/^\s*</.test(head) ? 'osf' : 'fadein');
  if(['trelby','celtx','docx','rtf'].includes(ext)) return ext;
  if(head.startsWith('{\\rtf')) return 'rtf';
  if(root.MW?.otherFormats?.closed(ext)) return 'closed';
  if(ext === 'osf') return 'osf';
  if(ext === 'fdx' || ext === 'fdxt' || /<FinalDraft/i.test(head)) return 'fdx';
  if(ext === 'moviewriter') return 'moviewriter';
  if(ext === 'highland') return 'highland';
  if(/<document[^>]+Open Screenplay Format/i.test(head)) return 'osf';
  if(head.startsWith('PK')) return 'fadein';
  if(['fountain','txt','md','markdown','spmd','text'].includes(ext) || !ext) return 'fountain';
  return 'unknown';
}
const WIDTH = {action: 61, scene: 61, shot: 61, transition: 61, character: 38, parenthetical: 25, dialogue: 35};
function estimatePages(blocks){
  let lines = 0;
  blocks.forEach((b, i) => {
    const w = WIDTH[b.t] || 61;
    const n = b.x.split('\n').reduce((s, l) => s + Math.max(1, Math.ceil(l.length / w)), 0);
    const tight = (b.t === 'dialogue' || b.t === 'parenthetical');
    lines += n + (tight ? 0 : (b.t === 'scene' ? 2 : 1));
  });
  return Math.max(1, Math.round(lines / 54));
}
function summarize(res){
  const chars = new Set(), b = res.blocks;
  b.forEach(x => { if(x.t === 'character') chars.add(x.x.replace(/\s*\(.*$/, '').replace(/\^$/, '').trim()); });
  return {pages: res.reference?.pages.length || estimatePages(b), scenes: b.filter(x => x.t === 'scene' && !/^(?:TITLE|FADE IN)\s*:\s*$/i.test(x.x.trim())).length, characters: chars.size, ...res.stats};
}
function hashBlocks(blocks){ let h = 2166136261; const s = blocks.map(b => b.t[0] + b.x).join('\n'); for(let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
// "Foo-20240405222946" / "Foo-20230712172423-20230716154900" -> base "Foo", backup true
function baseName(name){
  const n = name.replace(/^.*\//, '').replace(/\.[^.]+$/, '');
  const m = n.match(/^(.*?)((?:-\d{14})+)$/);
  return m ? {base: m[1].trim(), backup: true, stamp: m[2].slice(-14)} : {base: n.trim(), backup: false, stamp: ''};
}
function stampDate(s){ if(!s) return ''; return s.slice(0,4) + '-' + s.slice(4,6) + '-' + s.slice(6,8); }

async function parseAny(name, bytes, baseParse, shots){
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
  const head = new TextDecoder().decode(u8.subarray(0, 600));
  const kind = shots ? 'shots' : detect(name, head);
  let res;
  if(shots) res = await root.MW.pdfImport.readShots(shots);
  else if(kind === 'pdf') res = await root.MW.pdfImport.read(u8);
  else if(kind === 'closed') throw Error(root.MW.otherFormats.closed(name.split('.').pop().toLowerCase()));
  else if(kind === 'celtx' || kind === 'docx' || kind === 'rtf') res = await root.MW.otherFormats[kind](u8);
  else if(kind === 'fadein') res = await parseFadeIn(u8);
  else if(kind === 'highland') res = await parseHighland(u8, baseParse);
  else {
    const text = new TextDecoder().decode(u8);
    if(kind === 'moviewriter'){
      const doc=JSON.parse(text);
      if(!Array.isArray(doc.blocks)) throw Error('Missing Movie Writer screenplay blocks');
      if(doc.format==='Movie Writer Project'){
        if(doc.version!==1) throw Error('This project requires a newer Movie Writer.');
        if(!doc.blocks.every(b=>b && typeof b.t==='string' && typeof b.x==='string')) throw Error('Invalid screenplay elements');
        res={format:'Movie Writer Project',title:doc.title || {},blocks:doc.blocks,extra:doc.extra || {}};
      } else {
        const cover=doc.cover || {};
        const blocks=await Promise.all(doc.blocks.map(async block => {
          if(typeof block.text!=='string') throw Error('Invalid screenplay paragraph');
          const m={};
          if(block.fontOverride) m.fontOverride=block.fontOverride;
          if(block.type!=='image') return {t:block.type,x:block.text,m};
          const mime=block.text.startsWith('/9j/') ? 'image/jpeg' : block.text.startsWith('R0lG') ? 'image/gif' : 'image/png';
          const img=new Image();img.src='data:'+mime+';base64,'+block.text;
          await img.decode();
          const scale=Math.max(.1,Math.min(1,block.pictureScale || 1));
          const aspect=img.naturalWidth/img.naturalHeight;
          const width=Math.min(432,500*aspect)*scale;
          return {t:'action',x:'',m:{picture:{src:img.src,width,height:width/aspect},align:block.pictureAlignment}};
        }));
        const reference=await root.MW?.referencePages?.read(text,blocks);
        res={format:'Movie Writer',reference,blocks,title:{...cover,title:doc.title || '',author:doc.author || ''}};
      }
    }
    else if(kind === 'fdx') res = parseFdx(text);
    else if(kind === 'osf'){ res = parseOsfXml(text); res.format = /\.fadein$/i.test(name) ? 'Fade In' : 'Open Screenplay'; }
    else if(kind === 'trelby') res = root.MW.otherFormats.trelby(text);
    else if(kind === 'fountain') res = (/\.(txt|text)$/i.test(name) && root.MW?.otherFormats?.laidOut(text)) || parseFountainRich(text, baseParse);
    else throw new Error('unsupported file type');
  }
  if(!res.blocks.length) throw new Error('no script content found');
  // Title pages come only from the file's own title page section. Everything in the script body, including a cold open,
  // "FADE IN:" or an epigraph before the first scene heading, stays in the script and is paginated from page 1.
  res.summary = summarize(res);
  res.hash = hashBlocks(res.blocks);
  for(const other of res.others || []){ other.summary = summarize(other); other.hash = hashBlocks(other.blocks); }
  if(['Final Draft','Fountain','PDF'].includes(res.format))res.hash+=':'+hashBlocks([{t:'title',x:JSON.stringify(res.title)}]);
  if(res.format==='Movie Writer Project') res.hash=hashBlocks([{t:'project',x:JSON.stringify([res.title,res.blocks,res.extra])}]);
  else if(kind==='moviewriter') res.hash += ':'+hashBlocks([{t:'title',x:JSON.stringify(res.title.importedLines || res.title.title)}]);
  return res;
}

const API = {parseXml, unzip, parseOsfXml, parseFadeIn, parseFdx, parseFountainRich, parseHighland, emphasis, mapTitlePage, tidyCover, detect, parseAny, summarize, baseName, hashBlocks, estimatePages};
if(typeof module !== 'undefined' && module.exports){ module.exports = API; return; }

/* ================= UI ================= */
const MW = root.MW;
MW.importer = API;
const projectHandles = new Map();
async function saveProject(saveAs=true){
  MW.saveNow();
  const data={format:'Movie Writer Project',version:1,title:MW.state.title,blocks:MW.serialize(),extra:MW.state.extra};
  const name=MW.safeName()+'.moviewriter', text=JSON.stringify(data);
  if(MW.NATIVE) window.webkit.messageHandlers.mw.postMessage({type:'save',name,text,key:MW.state.id+':project',saveAs});
  else {
    const id=MW.state.id;
    if(typeof window.showSaveFilePicker==='function'){
      try {
        const handle=(!saveAs && projectHandles.get(id)) || await window.showSaveFilePicker({
          suggestedName:name,types:[{description:'Movie Writer project',accept:{'application/json':['.moviewriter']}}]
        });
        const stream=await handle.createWritable();
        await stream.write(text);await stream.close();projectHandles.set(id,handle);
        MW.toast('Saved '+handle.name);return;
      } catch(error){
        if(error.name==='AbortError')return;
        projectHandles.delete(id);
      }
    }
    MW.download(name,text,'application/json');MW.toast('Downloaded '+name);
  }
}
MW.saveProject=saveProject;
MW.addCommand('Save Movie Writer Project…',saveProject,'','File');
const $ = s => document.querySelector(s);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if(cls) e.className = cls; if(txt !== undefined) e.textContent = txt; return e; };
const b64 = s => { const bin = atob(s); const u = new Uint8Array(bin.length); for(let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };

async function readItem(it){
  if(typeof File !== 'undefined' && it instanceof File) return {name: it.name, path: it.webkitRelativePath || it.name, bytes: new Uint8Array(await it.arrayBuffer())};
  const name = it.name || (it.path || 'Untitled').split('/').pop();
  if(it.data) return {name, path: it.path || name, bytes: it.data instanceof Uint8Array ? it.data : new Uint8Array(it.data)};
  if(it.base64) return {name, path: it.path || name, bytes: b64(it.base64)};
  if(typeof it.text === 'string') return {name, path: it.path || name, bytes: new TextEncoder().encode(it.text)};
  throw new Error('nothing to read');
}

let modal;
function ensureModal(){
  if(modal) return modal;
  modal = el('div', 'modal-bg imp-bg'); modal.id = 'impModal';
  modal.innerHTML = `<div class="modal glass wide imp">
    <div class="m-head"><label>Import</label><h2 class="imp-h">Bringing your scripts in</h2></div>
    <div class="imp-sub"></div>
    <div class="imp-list"></div>
    <div class="row imp-foot"><label class="imp-skip"><input type="checkbox" checked> <span>Skip backups and duplicates</span></label><span class="spacer"></span>
      <button class="btn" data-close>Cancel</button><button class="btn primary imp-go">Import</button></div>
  </div>`;
  document.body.appendChild(modal);
  modal.addEventListener('click', e => { if(e.target === modal || e.target.closest('[data-close]')) MW.closeModals(); });
  return modal;
}

function fmtDate(ms){ try { return new Date(ms).toLocaleDateString(undefined, {month:'short', day:'numeric', year:'numeric'}); } catch { return ''; } }

async function importFiles(list){
  const picture = /\.(png|jpe?g|heic|heif|webp)$/i;
  let items = [...(list || [])].map(f => f.base64 && picture.test(f.name) ? new File([Uint8Array.from(atob(f.base64), c => c.charCodeAt(0))], f.name, {lastModified: f.modified || 0}) : f); // from the Mac app's start window
  // pictures chosen together are the pages of one script
  const isShot = f => typeof File !== 'undefined' && f instanceof File && !f.webkitRelativePath && (/^image\//.test(f.type) || picture.test(f.name));
  const shots = items.filter(isShot);
  if(shots.length) items = [...items.filter(f => !isShot(f)), {shots, name: 'Sides ' + new Date().toLocaleDateString(undefined, {month: 'short', day: 'numeric'})}];
  if(!items.length) return;
  const results = [];
  for(const it of items){
    let r;
    try {
      const f = it.shots ? {name: it.name, path: it.name} : await readItem(it);
      const t0 = performance.now();
      const res = await parseAny(f.name, f.bytes, MW.parseFountain, it.shots);
      const folderParts = (f.path || '').split('/').slice(0, -1).filter(Boolean);
      const bn = baseName(f.name);
      r = {ok: true, name: f.name, path: f.path, folder: folderParts.length ? folderParts[folderParts.length - 1] : '', res, base: bn.base, backup: bn.backup, stamp: bn.stamp, ms: performance.now() - t0,
           modified: it.lastModified || it.modified || 0};
    } catch(err){
      const msg = err.message || String(err);
      r = {ok: false, name: it.name || '?', error: /zip|xml|screenplay inside/i.test(msg) ? "Can't read this file. It may be damaged or from another app." : msg};
    }
    results.push(r);
    // one file with several scripts inside (a Celtx project): list each of them
    if(r.ok && r.res.others){
      const base = r.base; r.base = base + ' · ' + r.res.part;
      for(const res of r.res.others) results.push({...r, res, name: r.name + ' · ' + res.part, base: base + ' · ' + res.part});
    }
  }
  // duplicates (identical content) and backups
  const seen = new Map();
  // the copy to keep: not a timestamp backup, not named "... copy", then the shortest name
  const rank = r => (r.backup ? 4 : 0) + (/\bcopy( \d+)?$|\(\d+\)$/i.test(r.base) ? 2 : 0);
  results.filter(r => r.ok).sort((a, b) => rank(a) - rank(b) || a.name.length - b.name.length || a.name.localeCompare(b.name))
    .forEach(r => { const d = seen.get(r.res.hash); if(d){ r.dupOf = d.name; } else seen.set(r.res.hash, r); });
  const bases = new Set(results.filter(r => r.ok && !r.backup).map(r => (r.folder + '/' + r.base).toLowerCase()));
  results.forEach(r => { if(r.ok && r.backup && bases.has((r.folder + '/' + r.base).toLowerCase())) r.hasMaster = true; });
  // also detect scripts already in the library
  const libHashes = new Map();
  for(const d of Object.values(MW.lib())){
    let hash=hashBlocks(d.blocks || []);
    if(['Final Draft','Fountain','PDF'].includes(d.source))hash+=':'+hashBlocks([{t:'title',x:JSON.stringify(d.title)}]);
    if(d.source==='Movie Writer Project') hash=hashBlocks([{t:'project',x:JSON.stringify([d.title,d.blocks,d.extra])}]);
    if(d.source==='Movie Writer') hash+=':'+hashBlocks([{t:'title',x:JSON.stringify(d.title?.importedLines || d.title?.title)}]);
    libHashes.set(hash,d.name);
  }
  results.forEach(r => { if(r.ok && libHashes.has(r.res.hash)) r.inLibrary = libHashes.get(r.res.hash); });

  if(results.length===1 && results[0].res?.reference){
    const ref=results[0].res.reference;
    const entry=Object.entries(MW.lib()).find(([,d])=>d.source==='Movie Writer' && JSON.stringify(d.title?.importedLines)===JSON.stringify(results[0].res.title.importedLines) &&
      d.blocks?.length===ref.signature.length && d.blocks.every((b,i)=>b.t===results[0].res.blocks[i].t && (MW.UPPER.has(b.t) ? b.x.toUpperCase()===results[0].res.blocks[i].x.toUpperCase() : b.x===results[0].res.blocks[i].x)));
    if(entry){
      MW.openScript(entry[0]);
      if(MW.referencePages.matches(ref,MW.blocks())){
        MW.state.extra.referencePages=ref; MW.refreshNow();MW.saveNow();return;
      }
    }
  }
  const ok = results.filter(r => r.ok);
  if(results.length === 1 && ok.length === 1 && !ok[0].inLibrary) return commit(ok, {single: true});
  if(!ok.length){ MW.toast('Could not read ' + results.map(r => r.name + ' (' + r.error + ')').join(', '), 5000); return; }
  showSheet(results);
}

function nameFor(r){
  const t = r.res.title && r.res.title.title ? r.res.title.title.split('\n')[0] : '';
  return r.base || t || 'Untitled';
}

function showSheet(results){
  const m = ensureModal(), list = m.querySelector('.imp-list'), skip = m.querySelector('.imp-skip input'), go = m.querySelector('.imp-go');
  list.innerHTML = '';
  const ok = results.filter(r => r.ok);
  const pages = ok.reduce((s, r) => s + r.res.summary.pages, 0);
  const groups = new Map();
  results.forEach(r => { const g = r.folder || ''; if(!groups.has(g)) groups.set(g, []); groups.get(g).push(r); });
  const skippable = r => r.ok && (r.dupOf || r.inLibrary || (r.backup && r.hasMaster));
  [...groups.entries()].sort((a, b) => (a[0] ? 1 : 0) - (b[0] ? 1 : 0) || a[0].localeCompare(b[0])).forEach(([g, rs]) => {
    if(g){ const h = el('div', 'imp-group'); h.append(el('span', 'imp-gname', g), el('span', 'imp-gcount', rs.length + (rs.length > 1 ? ' files' : ' file'))); list.appendChild(h); }
    rs.sort((a, b) => (a.base || a.name).localeCompare(b.base || b.name) || (a.backup ? 1 : 0) - (b.backup ? 1 : 0) || (b.stamp || '').localeCompare(a.stamp || ''));
    rs.forEach(r => {
      const row = el('label', 'imp-row' + (r.ok ? '' : ' bad'));
      const cb = el('input'); cb.type = 'checkbox'; cb.disabled = !r.ok; cb.checked = r.ok && !skippable(r); r.cb = cb;
      const main = el('div', 'imp-main');
      main.append(el('div', 'imp-name', r.ok ? nameFor(r) : r.name));
      const meta = el('div', 'imp-meta');
      if(r.ok){
        const s = r.res.summary;
        meta.append(el('span', 'imp-fmt', r.res.format));
        const pl = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
        meta.append(el('span', '', pl(s.pages, 'page')), el('span', '', pl(s.scenes, 'scene')));
        if(s.characters) meta.append(el('span', '', s.characters + ' speaking'));
        if(s.runs) meta.append(el('span', '', s.runs + ' styled'));
        if(s.notes) meta.append(el('span', '', s.notes + (s.notes === 1 ? ' note' : ' notes')));
      } else meta.append(el('span', 'imp-err', r.error));
      main.append(meta);
      const tag = el('span', 'imp-tag');
      if(r.ok){
        if(r.inLibrary){ tag.textContent = 'Already in library'; tag.classList.add('dim'); }
        else if(r.dupOf){ tag.textContent = 'Same as ' + baseName(r.dupOf).base; tag.classList.add('dim'); }
        else if(r.backup){ tag.textContent = 'Backup · ' + stampDate(r.stamp); tag.classList.add('dim'); }
        else if(r.res.warnings.length){ tag.textContent = r.res.warnings[0]; }
      }
      row.append(cb, main, tag);
      list.appendChild(row);
    });
  });
  const update = () => {
    const n = results.filter(r => r.cb && r.cb.checked).length;
    go.textContent = n ? 'Import ' + n + (n === 1 ? ' script' : ' scripts') : 'Nothing selected';
    go.disabled = !n;
  };
  m.querySelector('.imp-sub').textContent = (results.some(r => r.res?.part) ? ok.length + ' scripts found · about ' : ok.length + ' of ' + results.length + ' files read · about ') + pages + ' pages' +
    (results.some(skippable) ? ' · backups and duplicates are unticked' : '');
  skip.checked = true;
  skip.onchange = () => { results.forEach(r => { if(r.cb && skippable(r)) r.cb.checked = !skip.checked; }); update(); };
  list.onchange = update; update();
  m.querySelector('.imp-h').textContent = results.length === 1 ? 'Import ' + nameFor(results[0]) : 'Bringing in ' + results.length + (results.some(r => r.res?.part) ? ' scripts' : ' files');
  go.onclick = () => commit(results.filter(r => r.cb && r.cb.checked));
  MW.openModal('#impModal');
}

function toTitle(t){ return {...t,title: t.title || '', credit: t.credit || '', author: t.author || '', source: t.source || '', date: t.date || '', contact: t.contact || ''}; }

function commit(chosen, opts = {}){
  if(!chosen.length) return;
  const entries = chosen.map(r => ({name: r.backup ? r.base + ' · ' + stampDate(r.stamp) : nameFor(r), title: toTitle(r.res.title), blocks: r.res.blocks,
                                    extra: {...r.res.extra,...(r.res.reference ? {referencePages:r.res.reference} : {})}, folder: r.folder || '', source: r.res.format}));
  let ids;
  try { ids = MW.addToLibrary(entries); }
  catch(err){ MW.toast(/quota|storage/i.test(String(err && (err.name + err.message))) ? 'Storage full: could not save the imported scripts' : 'Import failed: ' + err.message, 5000); return; }
  MW.closeModals();
  const first = ids[0];
  if(first) MW.openScript(first);
  if(chosen[0].res.format==='Movie Writer' && chosen[0].res.title.importedLines?.length){
    requestAnimationFrame(()=>{if(MW.state.id===first) document.querySelector('#main').scrollTop=0;});
  }
  if(chosen.length === 1){
    MW.refreshNow();
    const s = {...chosen[0].res.summary, pages:MW.pages, scenes:MW.blocks().filter(MW.isSceneHeading).length};
    if(chosen[0].res.shots) MW.toast(chosen[0].res.shots === 'hard' ? 'These pictures were hard to read. Many words may be wrong, so check them' : 'Read from your pictures. Check the words before you use them', 6000);
    else MW.toast('Imported ' + entries[0].name + ' · ' + s.pages + (s.pages === 1 ? ' page, ' : ' pages, ') + s.scenes + (s.scenes === 1 ? ' scene' : ' scenes') + (s.notes ? ', ' + s.notes + ' notes' : ''), 3200);
  } else MW.toast('Imported ' + chosen.length + ' scripts', 3000);
  if(MW.renderLib) try { MW.renderLib(); } catch {}
}

MW.importFiles = importFiles;

// drop files anywhere (the Mac app handles drops natively and only toggles the overlay)
const isFiles = e => e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
let dragDepth = 0;
document.addEventListener('dragenter', e => { if(!isFiles(e) || MW.NATIVE) return; dragDepth++; document.body.classList.add('dropping'); });
document.addEventListener('dragleave', e => { if(!isFiles(e) || MW.NATIVE) return; if(--dragDepth <= 0){ dragDepth = 0; document.body.classList.remove('dropping'); } });
document.addEventListener('dragover', e => { if(isFiles(e)){ e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
document.addEventListener('drop', e => {
  if(!isFiles(e)) return;
  e.preventDefault(); dragDepth = 0; document.body.classList.remove('dropping');
  if(!MW.NATIVE && e.dataTransfer.files.length) importFiles([...e.dataTransfer.files]);
});
const veil = el('div', 'imp-drop'); veil.innerHTML = '<div><label>Drop to import</label><h3>Final Draft, Fade In, Fountain, PDF</h3></div>';
document.body.appendChild(veil);
})(typeof window !== 'undefined' ? window : globalThis);
