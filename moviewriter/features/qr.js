/* A QR code for a short link, as rows of true (black) and false. One size only: version 5, medium correction, up to 84 letters. */
window.MWQR = t => {
  const N = 37, data = new TextEncoder().encode(t); if (data.length > 84) return null;
  // the letters, then filler, as 86 bytes in two halves, each with 24 bytes of correction
  let bits = '0100' + data.length.toString(2).padStart(8, '0') + [...data].map(b => b.toString(2).padStart(8, '0')).join('') + '0000'; bits = bits.slice(0, 688); bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, '0');
  const D = bits.match(/.{8}/g).map(b => parseInt(b, 2)); for (let i = 0; D.length < 86; i++) D.push(i % 2 ? 17 : 236);
  const E = [], L = []; for (let i = 0, x = 1; i < 255; i++){ E[i] = x; L[x] = i; x = x << 1 ^ (x & 128 ? 285 : 0); } const mul = (a, b) => a && b ? E[(L[a] + L[b]) % 255] : 0;
  let G = [1]; for (let i = 0; i < 24; i++) G = [...G, 0].map((v, j) => v ^ mul(G[j - 1] || 0, E[i]));
  const fix = B => { const r = [...B, ...Array(24).fill(0)]; for (let i = 0; i < B.length; i++){ const f = r[i]; if (f) G.forEach((g, j) => { r[i + j] ^= mul(g, f); }); } return r.slice(B.length); };
  const H = [D.slice(0, 43), D.slice(43)], C = H.map(fix), all = []; for (let i = 0; i < 43; i++) all.push(H[0][i], H[1][i]); for (let i = 0; i < 24; i++) all.push(C[0][i], C[1][i]);
  const flow = all.map(b => b.toString(2).padStart(8, '0')).join('') + '0000000';
  const M = Array.from({length:N}, () => Array(N).fill(null)), square = (x, y, r) => { for (let j = -r - (r === 3); j <= r + (r === 3); j++) for (let i = -r - (r === 3); i <= r + (r === 3); i++) if (M[y + j]?.[x + i] !== undefined){ const d = Math.max(Math.abs(i), Math.abs(j)); M[y + j][x + i] = r === 3 ? d !== 2 && d !== 4 : d !== 1; } };
  square(3, 3, 3); square(N - 4, 3, 3); square(3, N - 4, 3); square(30, 30, 2);
  for (let i = 8; i < N - 8; i++) M[6][i] = M[i][6] = i % 2 === 0;
  const spots = m => { let f = m, r = m << 10; for (let i = 14; i > 9; i--) if (r >> i & 1) r ^= 1335 << i - 10; f = (f << 10 | r) ^ 21522; return f; };
  const mark = (Q, f) => { for (let i = 0; i < 15; i++){ const b = !!(f >> i & 1); if (i < 6) Q[i][8] = b; else if (i < 8) Q[i + 1][8] = b; else Q[N - 15 + i][8] = b; if (i < 8) Q[8][N - 1 - i] = b; else if (i === 8) Q[8][7] = b; else Q[8][14 - i] = b; } Q[N - 8][8] = true; };
  mark(M, 0); const path = []; let up = true;
  for (let x = N - 1; x > 0; x -= 2, up = !up){ if (x === 6) x--; for (let k = 0; k < N; k++){ const y = up ? N - 1 - k : k; for (const i of [x, x - 1]) if (M[y][i] === null) path.push([y, i]); } }
  const way = [(y, x) => (x + y) % 2, y => y % 2, (y, x) => x % 3, (y, x) => (x + y) % 3, (y, x) => ((y >> 1) + Math.floor(x / 3)) % 2, (y, x) => x * y % 2 + x * y % 3, (y, x) => (x * y % 2 + x * y % 3) % 2, (y, x) => ((x + y) % 2 + x * y % 3) % 2];
  const make = m => { const Q = M.map(r => [...r]); path.forEach(([y, x], i) => { Q[y][x] = (flow[i] === '1') !== !way[m](y, x); }); mark(Q, spots(m)); return Q; };
  // of the eight ways to scatter it, the one with the fewest runs and blocks of one color reads best
  const cost = Q => { let n = 0; for (const R of [Q, Q[0].map((_, i) => Q.map(r => r[i]))]) for (const r of R){ let k = 1; for (let i = 1; i <= N; i++) if (r[i] === r[i - 1]) k++; else { if (k > 4) n += k - 2; k = 1; } } for (let y = 1; y < N; y++) for (let x = 1; x < N; x++) if (Q[y][x] === Q[y - 1][x] && Q[y][x] === Q[y][x - 1] && Q[y][x] === Q[y - 1][x - 1]) n += 3; return n; };
  return way.map((_, m) => make(m)).sort((a, b) => cost(a) - cost(b))[0];
};
