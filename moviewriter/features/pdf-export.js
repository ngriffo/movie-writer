/* Movie Writer — one-click PDF and script backups (web).
   Export PDF: builds the same pages the app prints, reads where every letter sits,
   and writes a real PDF file (US Letter, Courier) that downloads straight away.
   Backups: File → Back Up All Scripts… / Restore from Backup…, asks the browser to keep
   saved scripts, and gives a gentle reminder after real writing. */
(() => {
  const mw = window.MW;
  if (!mw) return;

  /* ---------- PDF writer ---------- */
  const WIN = {0x20AC:0x80,0x201A:0x82,0x0192:0x83,0x201E:0x84,0x2026:0x85,0x2020:0x86,0x2021:0x87,0x02C6:0x88,0x2030:0x89,0x0160:0x8A,0x2039:0x8B,0x0152:0x8C,0x017D:0x8E,
    0x2018:0x91,0x2019:0x92,0x201C:0x93,0x201D:0x94,0x2022:0x95,0x2013:0x96,0x2014:0x97,0x02DC:0x98,0x2122:0x99,0x0161:0x9A,0x203A:0x9B,0x0153:0x9C,0x017E:0x9E,0x0178:0x9F};
  function winByte(ch){
    const c = ch.codePointAt(0);
    if (c >= 32 && c < 127) return c;
    if (c >= 160 && c <= 255) return c;
    if (WIN[c]) return WIN[c];
    if (c === 0x2212 || c === 0x2010 || c === 0x2011) return 45;
    if (c === 0x00A0 || c === 0x2009 || c === 0x200A || c === 0x202F) return 32;
    return 63; // ?
  }
  function pdfString(text){
    let s = '(';
    for (const ch of text){
      const b = winByte(ch);
      if (b === 40 || b === 41 || b === 92) s += '\\' + String.fromCharCode(b);
      else if (b < 32 || b > 126) s += '\\' + b.toString(8).padStart(3, '0');
      else s += String.fromCharCode(b);
    }
    return s + ')';
  }
  const FAMS = {Courier:['Courier','Courier-Bold','Courier-Oblique','Courier-BoldOblique'],
    Times:['Times-Roman','Times-Bold','Times-Italic','Times-BoldItalic'],
    Helvetica:['Helvetica','Helvetica-Bold','Helvetica-Oblique','Helvetica-BoldOblique']};
  const FONT_LIST = [].concat(FAMS.Courier, FAMS.Times, FAMS.Helvetica);
  function pdfFont(cs){
    const f = cs.fontFamily.toLowerCase();
    const first = f.split(',')[0];
    const fam = /courier|mono/.test(first) ? 'Courier' : /times|georgia|garamond|baskerville|caslon|serif/.test(first) && !/sans/.test(first) ? 'Times' : 'Helvetica';
    const bold = (parseInt(cs.fontWeight, 10) || 400) >= 600 || /impact|black|heavy|bebas|anton|oswald|condensed/.test(first), ital = cs.fontStyle !== 'normal';
    return 'F' + (FONT_LIST.indexOf(FAMS[fam][(bold ? 1 : 0) + (ital ? 2 : 0)]) + 1);
  }
  function inkOf(cs){
    const m = cs.color.match(/[\d.]+/g); if (!m) return null;
    const [r, g, b] = m.map(Number);
    if (Math.max(r, g, b) - Math.min(r, g, b) < 40) return null; // greys print black
    return [r / 255, g / 255, b / 255].map(v => v.toFixed(3)).join(' ');
  }
  const baseCache = new Map();
  function baselineOffset(el, cs){
    const key = cs.fontFamily + '|' + cs.fontSize + '|' + cs.fontWeight + '|' + cs.fontStyle;
    if (baseCache.has(key)) return baseCache.get(key);
    const span = document.createElement('span'); span.textContent = 'Hg';
    span.style.cssText = 'position:absolute;left:0;top:0;white-space:pre;line-height:normal;font:inherit';
    const probe = document.createElement('i'); probe.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
    span.appendChild(probe); el.appendChild(span);
    const range = document.createRange(); range.selectNodeContents(span.firstChild);
    const off = probe.getBoundingClientRect().top - range.getBoundingClientRect().top;
    span.remove(); baseCache.set(key, off); return off;
  }
  function decorated(node, kind){
    for (let e = node.parentElement; e && !e.classList.contains('pagination-sheet'); e = e.parentElement){
      if (getComputedStyle(e).textDecorationLine.includes(kind)) return true;
    }
    return false;
  }
  // every visible run of text on one sheet → {x,y,size,font,ink,text,w,under,strike} in points from the top-left
  function readSheet(sheet){
    const out = [], box = sheet.getBoundingClientRect(), K = 0.75; // px → pt
    const walker = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let n = walker.nextNode(); n; n = walker.nextNode()){
      const text = n.nodeValue; if (!text || !text.trim()) continue;
      const el = n.parentElement, cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) continue;
      const base = baselineOffset(el, cs), size = parseFloat(cs.fontSize) * K;
      const font = pdfFont(cs), ink = inkOf(cs);
      const under = decorated(n, 'underline'), strike = decorated(n, 'line-through');
      // group characters into lines by their top (handles wrapped title-page text)
      let line = null;
      for (let i = 0; i < text.length; i++){
        range.setStart(n, i); range.setEnd(n, i + 1);
        const r = range.getClientRects()[0]; if (!r || (!r.width && text[i] !== ' ')) continue;
        if (line && Math.abs(r.top - line.top) < 1 && r.left >= line.right - 1){ line.text += text[i]; line.right = r.right; continue; }
        if (line) out.push(line);
        line = {top: r.top, left: r.left, right: r.right, text: text[i]};
      }
      if (line) out.push(line);
      for (let k = out.length - 1; k >= 0 && out[k].font === undefined; k--){
        const L = out[k]; const t = L.text.replace(/\s+$/, ''); if (!t.trim()){ out.splice(k, 1); continue; }
        Object.assign(L, {x: (L.left - box.left) * K, y: (L.top - box.top + base) * K, w: (L.right - L.left) * K, size, font, ink, under, strike, text: t});
        L.tz = fitWidth(L, cs);
      }
    }
    return out;
  }
  // non-Courier text: stretch the standard PDF font to the exact width it has on screen, so centering holds
  const meter = document.createElement('canvas').getContext('2d');
  function fitWidth(L, cs){
    const n = parseInt(L.font.slice(1), 10) - 1; if (n < 4) return 100;
    const name = FONT_LIST[n], bold = /Bold/.test(name), ital = /Oblique|Italic/.test(name);
    meter.font = (ital ? 'italic ' : '') + (bold ? 'bold ' : '') + '100px ' + (/Times/.test(name) ? '"Times New Roman", Times' : 'Helvetica, Arial');
    const w = meter.measureText(L.text).width * L.size / 100;
    const domW = L.w; // already in points
    return w > 0 ? Math.max(40, Math.min(250, domW / w * 100)) : 100;
  }
  // pictures: drawn into JPEG and placed where they sit on the page
  function readImages(sheet){
    const box = sheet.getBoundingClientRect(), K = 0.75, out = [];
    for (const img of sheet.querySelectorAll('img')){
      const r = img.getBoundingClientRect(); if (!r.width || !r.height || !img.naturalWidth) continue;
      const c = document.createElement('canvas'); const scale = Math.min(2, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
      c.width = Math.max(1, Math.round(img.naturalWidth * Math.max(scale, 0.25))); c.height = Math.max(1, Math.round(img.naturalHeight * Math.max(scale, 0.25)));
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      const bin = atob(c.toDataURL('image/jpeg', 0.9).split(',')[1]);
      out.push({x: (r.left - box.left) * K, y: (r.top - box.top) * K, w: r.width * K, h: r.height * K, pw: c.width, ph: c.height, data: bin});
    }
    return out;
  }
  function pageStream(items){
    let s = '';
    for (const it of items){
      const y = (792 - it.y).toFixed(2), x = it.x.toFixed(2);
      if (it.ink) s += it.ink + ' rg\n';
      s += 'BT /' + it.font + ' ' + it.size.toFixed(2) + ' Tf ' + ((it.tz || 100).toFixed(1) + ' Tz ') + '1 0 0 1 ' + x + ' ' + y + ' Tm ' + pdfString(it.text) + ' Tj ET\n';
      if (it.under || it.strike){
        const ly = (792 - it.y + (it.under ? -it.size * 0.12 : it.size * 0.28)).toFixed(2);
        s += (it.ink || '0 0 0') + ' RG ' + (it.size * 0.05).toFixed(2) + ' w ' + x + ' ' + ly + ' m ' + (it.x + it.w).toFixed(2) + ' ' + ly + ' l S\n';
      }
      if (it.ink) s += '0 0 0 rg\n';
    }
    return s;
  }
  // a page is upright letter unless it brings its own size, e.g. [792, 612]
  function writePdf(pages, title, faces = []){
    const objs = []; // objs[i] = body of object i+1
    const add = body => { objs.push(body); return objs.length; };
    const catalog = add(''), pagesObj = add('');
    // a real font file carried inside the PDF (a width per letter, WinAnsi letters)
    const embed = f => {
      const file = add('<< /Length ' + f.data.length + ' /Length1 ' + f.data.length + ' >>\nstream\n' + f.data + '\nendstream');
      const desc = add('<< /Type /FontDescriptor /FontName /' + f.name + ' /Flags 32 /FontBBox [-170 -245 1300 990] /ItalicAngle 0 /Ascent 950 /Descent -225 /CapHeight 723 /StemV ' + f.stem + ' /FontFile2 ' + file + ' 0 R >>');
      return add('<< /Type /Font /Subtype /TrueType /BaseFont /' + f.name + ' /FirstChar 32 /LastChar 255 /Widths [' + f.widths.join(' ') + '] /FontDescriptor ' + desc + ' 0 R /Encoding /WinAnsiEncoding >>');
    };
    const fontIds = FONT_LIST.map(name => add('<< /Type /Font /Subtype /Type1 /BaseFont /' + name + ' /Encoding /WinAnsiEncoding >>'));
    const fontRes = '<< ' + fontIds.map((id, i) => '/F' + (i + 1) + ' ' + id + ' 0 R').join(' ') + faces.map(f => ' /' + f.id + ' ' + embed(f) + ' 0 R').join('') + ' >>';
    const kids = [];
    for (const pg of pages){
      let stream = '', xo = '';
      (pg.images || []).forEach((im, k) => {
        const id = add('<< /Type /XObject /Subtype /Image /Width ' + im.pw + ' /Height ' + im.ph + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + im.data.length + ' >>\nstream\n' + im.data + '\nendstream');
        xo += '/Im' + k + ' ' + id + ' 0 R ';
        stream += 'q ' + (im.clip || '') + im.w.toFixed(2) + ' 0 0 ' + im.h.toFixed(2) + ' ' + im.x.toFixed(2) + ' ' + ((pg.size ? pg.size[1] : 792) - im.y - im.h).toFixed(2) + ' cm /Im' + k + ' Do Q\n';
      });
      stream += pageStream(pg.items) + (pg.raw || '');
      for (const [x1, y1, x2, y2] of pg.lines || []) stream += '0.62 0.62 0.62 RG 0.8 w ' + x1.toFixed(2) + ' ' + (792 - y1).toFixed(2) + ' m ' + x2.toFixed(2) + ' ' + (792 - y2).toFixed(2) + ' l S 0 0 0 RG\n';
      const content = add('<< /Length ' + stream.length + ' >>\nstream\n' + stream + 'endstream');
      const links = (pg.links || []).map(l => add('<< /Type /Annot /Subtype /Link /Border [0 0 0] /Rect [' + l.rect.map(n => n.toFixed(2)).join(' ') + '] /A << /S /URI /URI (' + l.url.replace(/[()\\\\]/g, c => '%' + c.charCodeAt(0).toString(16)) + ') >> >>') + ' 0 R');
      kids.push(add('<< /Type /Page /Parent ' + pagesObj + ' 0 R /MediaBox [0 0 ' + (pg.size || [612, 792]).join(' ') + '] /Resources << /Font ' + fontRes + (xo ? ' /XObject << ' + xo + '>>' : '') + ' >> /Contents ' + content + ' 0 R' + (links.length ? ' /Annots [' + links.join(' ') + ']' : '') + ' >>'));
    }
    objs[catalog - 1] = '<< /Type /Catalog /Pages ' + pagesObj + ' 0 R >>';
    objs[pagesObj - 1] = '<< /Type /Pages /Kids [' + kids.map(k => k + ' 0 R').join(' ') + '] /Count ' + kids.length + ' >>';
    const info = add('<< /Title ' + pdfString(title) + ' /Producer (Movie Writer) /Creator (Movie Writer) >>');
    let pdf = '%PDF-1.4\n%âãÏÓ\n'; const offs = [];
    objs.forEach((body, i) => { offs.push(pdf.length); pdf += (i + 1) + ' 0 obj\n' + body + '\nendobj\n'; });
    const xref = pdf.length;
    pdf += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
    pdf += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root ' + catalog + ' 0 R /Info ' + info + ' 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
    const bytes = new Uint8Array(pdf.length); for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i) & 255;
    return bytes;
  }
  async function exportPdf(){
    try { mw.saveNow(); } catch {}
    mw.toast('Making PDF…', 4000);
    await new Promise(r => setTimeout(r, 30));
    try { await document.fonts?.ready; } catch {}
    let host;
    try {
      mw.pagination.buildPrint();
      host = document.getElementById('paginationPrint');
      document.body.classList.remove('pagination-printing');
      if (!host) throw Error('no pages');
      host.style.cssText = 'display:block!important;position:fixed;left:-20000px;top:0;zoom:1;transform:none';
      host.classList.add('mw-pdf-measure');
      await Promise.all([...host.querySelectorAll('img')].map(i => i.decode ? i.decode().catch(() => {}) : null));
      const pages = [...host.querySelectorAll('.pagination-sheet')].map(sh => ({items: readSheet(sh), images: readImages(sh)}));
      const title = mw.state.name || 'Screenplay';
      const bytes = writePdf(pages, title);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([bytes], {type: 'application/pdf'}));
      a.download = (mw.safeName ? mw.safeName() : title) + '.pdf'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      if (!mw.NATIVE) mw.toast('PDF saved to your Downloads · ' + pages.length + ' pages', 3500); // the Mac app says where it went
    } catch (err){
      console.error(err);
      mw.toast('Could not make the PDF here. Opening the print window instead.', 4000);
      setTimeout(() => mw.pagination.print(), 300);
    } finally {
      try { mw.pagination.removePrint(); } catch {}
    }
  }
  mw.pdfExport = {exportPdf, readSheet, readImages, writePdf, pdfString, winByte};
  if (mw.NATIVE) return; // the Mac app prints scripts itself and keeps its own backups
  mw.ACTIONS.exportPdf = exportPdf;

  /* ---------- backups ---------- */
  const SAMPLE = d => !!d && typeof movieWriterDemo !== 'undefined' && d.source === movieWriterDemo.source;
  const realScripts = () => Object.entries(mw.lib()).filter(([, d]) => !SAMPLE(d) && (d.blocks || []).some(b => (b.x || '').trim()));
  const BK_AT = 'moviewriter.backedUpAt', WORK = 'moviewriter.workSinceBackup';
  function backup(){
    try { mw.saveNow(); } catch {}
    const scripts = Object.fromEntries(Object.entries(mw.lib()));
    const n = Object.keys(scripts).length;
    if (!n){ mw.toast('No scripts to back up yet.'); return; }
    const d = new Date(), stamp = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const file = JSON.stringify({app: 'Movie Writer', kind: 'backup', version: 1, savedAt: d.toISOString(), scripts}, null, 0);
    mw.download('Movie Writer Backup ' + stamp + '.mwbackup', file, 'application/json');
    localStorage.setItem(BK_AT, String(Date.now())); localStorage.setItem(WORK, '0');
    hideNudge();
    mw.toast('Backed up ' + n + (n === 1 ? ' script' : ' scripts') + ' to your Downloads. Keep that file somewhere safe.', 5000);
  }
  function restore(){
    const pick = document.createElement('input'); pick.type = 'file'; pick.accept = '.mwbackup,.json,application/json';
    pick.onchange = async () => {
      const f = pick.files[0]; if (!f) return;
      let data; try { data = JSON.parse(await f.text()); } catch { mw.toast('That file is not a Movie Writer backup.'); return; }
      const scripts = data && data.kind === 'backup' && data.scripts;
      if (!scripts || typeof scripts !== 'object'){ mw.toast('That file is not a Movie Writer backup.'); return; }
      const l = mw.lib(); let added = 0, updated = 0;
      for (const [id, doc] of Object.entries(scripts)){
        if (!doc || !Array.isArray(doc.blocks)) continue;
        if (!l[id]){ l[id] = doc; added++; }
        else if ((doc.updated || 0) > (l[id].updated || 0)){ l[id] = doc; updated++; }
      }
      mw.saveLib(l);
      try { mw.renderLib(); } catch {}
      mw.toast(added || updated ? 'Restored: ' + added + ' added, ' + updated + ' updated. Open them from File → Scripts…' : 'Everything in that backup is already here.', 5000);
    };
    pick.click();
  }
  mw.ACTIONS.backupAll = backup; mw.ACTIONS.restoreBackup = restore;
  mw.backup = {backup, restore};

  // ask the browser not to clear saved scripts once someone writes their own
  let asked = false;
  function keepSafe(){ if (asked || !navigator.storage?.persist) return; asked = true; navigator.storage.persisted().then(p => p || navigator.storage.persist()).catch(() => {}); }

  // gentle reminder: after ~30 minutes of writing your own scripts since the last backup
  let nudge = null, last = 0;
  function hideNudge(){ if (nudge){ nudge.remove(); nudge = null; } }
  function showNudge(){
    if (nudge || sessionStorage.getItem('mw.nudged')) return;
    sessionStorage.setItem('mw.nudged', '1');
    nudge = document.createElement('div'); nudge.className = 'mw-backup-nudge glass'; nudge.setAttribute('role', 'status');
    nudge.innerHTML = '<span>Keep a backup copy of your scripts in a folder?</span><button data-k="yes">Back Up</button><button data-k="no">Not now</button>';
    nudge.addEventListener('click', e => { const k = e.target.closest('button')?.dataset.k; if (k === 'yes') backup(); else if (k === 'no') hideNudge(); });
    document.body.appendChild(nudge);
  }
  mw.on?.('change', () => {
    if (SAMPLE(mw.lib()[mw.state.id])) return;
    keepSafe();
    const now = Date.now();
    if (now - last < 60000) return; // count writing minutes, at most one per minute
    last = now;
    const mins = +(localStorage.getItem(WORK) || 0) + 1; localStorage.setItem(WORK, String(mins));
    if (mins >= 30 && realScripts().length) showNudge();
  });
  const css = document.createElement('style');
  css.textContent = '.mw-backup-nudge{position:fixed;z-index:80;right:20px;bottom:20px;display:flex;align-items:center;gap:10px;padding:10px 12px 10px 16px;border-radius:12px;font:13px/1.4 var(--sans,system-ui);background:var(--panel-solid,#fff);color:var(--ink,#111);box-shadow:0 10px 30px rgba(0,0,0,.18)}'+
    '.mw-backup-nudge button{font:inherit;border:0;border-radius:8px;padding:5px 10px;cursor:pointer;background:var(--hover,#eee);color:inherit}.mw-backup-nudge button[data-k=yes]{background:var(--accent,#e5533d);color:#fff}';
  document.head.appendChild(css);
})();
