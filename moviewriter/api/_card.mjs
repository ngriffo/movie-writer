// The picture on a link: the top of the call sheet, drawn as a PNG. No packages: letters come from _letters.mjs.
import {inflateSync, deflateSync} from 'node:zlib';
import letters from './_letters.mjs';

const W = 1200, H = 630, TONE = {a:[255, 255, 255], b:[244, 205, 85], c:[169, 198, 230], d:[156, 199, 154], e:[241, 171, 139]};
const faces = {}; for (const [k, f] of Object.entries(letters)) faces[k] = {...f, px:inflateSync(Buffer.from(f.z, 'base64'))};
export const can = t => [...t].every(c => faces.bold.G[c]);

function sheet(){
  const px = Buffer.alloc(W * H * 3);
  const box = (x, y, w, h, [r, g, b]) => { for (let j = Math.max(0, y); j < Math.min(H, y + h); j++) for (let i = Math.max(0, x); i < Math.min(W, x + w); i++){ const o = (j * W + i) * 3; px[o] = r; px[o + 1] = g; px[o + 2] = b; } };
  const width = (face, size, t, track = 0) => { const f = faces[face], k = size / f.size; let w = 0, p = ''; for (const c of t){ w += ((f.G[c]?.[0] || 0) + (f.K[p + c] || 0)) * k + track * size; p = c; } return w; };
  function text(face, size, x, y, t, color = 17, track = 0){
    const f = faces[face], k = f.size / size; let p = '';
    for (const c of t){
      const g = f.G[c]; if (!g) continue; x += (f.K[p + c] || 0) / k; p = c;
      if (g.length > 1){
        const [, l, a, w, h, at] = g, x0 = x - l / k, y0 = y - a / k;
        for (let j = Math.max(0, Math.floor(y0)); j < Math.min(H, y0 + h / k); j++) for (let i = Math.max(0, Math.floor(x0)); i < Math.min(W, x0 + w / k); i++){
          // the share of this pixel the letter covers
          const u0 = Math.max(0, (i - x0) * k), u1 = Math.min(w, (i + 1 - x0) * k), v0 = Math.max(0, (j - y0) * k), v1 = Math.min(h, (j + 1 - y0) * k); let s = 0;
          for (let v = Math.floor(v0); v < v1; v++){ const hv = Math.min(v + 1, v1) - Math.max(v, v0); for (let u = Math.floor(u0); u < u1; u++) s += f.px[at + v * w + u] * hv * (Math.min(u + 1, u1) - Math.max(u, u0)); }
          s /= k * k * 255; if (s > .003){ const o = (j * W + i) * 3; if (s > 1) s = 1; for (let q = 0; q < 3; q++) px[o + q] = Math.round(px[o + q] * (1 - s) + color * s); }
        }
      }
      x += g[0] / k + track * size;
    }
    return x;
  }
  return {px, box, width, text};
}
const crcs = Array.from({length:256}, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
function png(px){
  const crc = b => { let c = ~0; for (const x of b) c = crcs[(c ^ x) & 255] ^ c >>> 8; return ~c >>> 0; };
  const part = (name, d) => { const b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length); b.write(name, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, d.length + 8)), d.length + 8); return b; };
  const head = Buffer.from([0, 0, W >> 8, W & 255, 0, 0, H >> 8, H & 255, 8, 2, 0, 0, 0]), raw = Buffer.alloc((W * 3 + 1) * H); for (let y = 0; y < H; y++) px.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(raw)), part('IEND', Buffer.alloc(0))]);
}

// {title, right:[bold, light], small, big, time: is it a clock, bars, tag}
export function card(c){
  const {px, box, width, text} = sheet(), L = 124, R = 1076;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){ const dx = Math.max(70 - x, x - 1129, 0), dy = Math.max(62 - y, 0), s = dx || dy ? .13 * Math.exp(-(dx * dx + dy * dy) / 700) : 0, o = (y * W + x) * 3; px[o] = 228 * (1 - s); px[o + 1] = 226 * (1 - s); px[o + 2] = 220 * (1 - s); }
  box(70, 56, 1060, H, [255, 255, 255]);
  let at = R; c.right.forEach((t, i) => { if (!t) return; const f = i ? 'text' : 'bold', s = i ? 29 : 34, w = width(f, s, t); text(f, s, R - w, 134 + i * 44, t, i ? 85 : 17); at = Math.min(at, R - w); });
  // the title: as large as fits on two lines, then cut
  const T = can(c.title) ? c.title.toUpperCase() : '', room = at - L - 44; let size = 50, lines = [];
  for (; T; size -= 4){ lines = ['']; for (const w of T.split(/\s+/).filter(Boolean)){ const t = (lines.at(-1) + ' ' + w).trim(); if (width('bold', size, t) <= room || !lines.at(-1)) lines[lines.length - 1] = t; else lines.push(w); } if (size <= 34 || lines.length < 3 && lines.every(l => width('bold', size, l) <= room)) break; }
  if (lines.length > 2){ lines.length = 2; lines[1] += '…'; }
  lines = lines.map(l => { while (width('bold', size, l) > room && l.length > 2) l = l.replace(/…$/, '').slice(0, -1) + '…'; return l; });
  lines.forEach((l, i) => text('bold', size, L, 142 + i * size * 1.08, l));
  const y = 236; box(L, y, R - L, 4, [17, 17, 17]);
  text('text', 31, L, y + 54, c.small);
  const end = c.time ? text('big', 150, L - 6, y + 182, c.big, 17, -.035) : text('bold', 104, L - 4, y + 166, c.big, 17, -.02);
  if (c.tag){ const w = width('bold', 32, c.tag), x = Math.round(Math.min(end + 30, R - w - 44)), t = y + 104; for (let j = 0; j < 56; j++){ const q = Math.round(28 - Math.sqrt(Math.max(0, 784 - (j - 27.5) ** 2))); box(x + q, t + j, Math.round(w) + 44 - 2 * q, 1, [17, 17, 17]); } text('bold', 32, x + 22, t + 39, c.tag, 255); }
  const bars = c.bars || '', h = bars.length > 3 ? Math.floor(150 / Math.min(bars.length, 6)) : 46;
  [...bars].slice(0, 6).forEach((k, i) => { box(L, 474 + i * h, R - L, h, [17, 17, 17]); box(L, 477 + i * h, R - L, h - 3, TONE[k] || TONE.a); if (k === 'a'){ box(L, 477 + i * h, 2, h - 3, [205, 203, 197]); box(R - 2, 477 + i * h, 2, h - 3, [205, 203, 197]); } });
  if (bars) box(L, 474 + Math.min(bars.length, 6) * h, R - L, 3, [17, 17, 17]);
  return png(px);
}
