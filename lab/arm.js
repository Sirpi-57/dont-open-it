// When the hand finder cannot see a fist (dark, closed, from behind), the arm is still plain to see: one smooth shape of your own skin's colour
// that comes in from the edge of the picture. The fist is at its end. The colours are learnt from the moments when the hand is found.
// Three clues, each learnt: the tint, how bright, and how smooth (skin is even, cloth is patterned).
const C = 4, TN = 24, TB = TN * TN, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), PALM = [0, 5, 9, 13, 17];
let model = null, last = null, taught = 0, grid = null;
export function forget() { model = last = null; taught = 0; }
export const knows = () => taught > 2;
const blur1 = (h, n) => { const o = h.slice(); for (let i = 0; i < n; i++) h[i] = o[i] * .5 + (i ? o[i - 1] : o[i]) * .25 + (i < n - 1 ? o[i + 1] : o[i]) * .25; return h; };
const blur2 = h => { for (const s of [1, TN]) { const o = h.slice(); for (let i = 0; i < TB; i++) { const c = (i / s | 0) % TN; h[i] = o[i] * .5 + (c ? o[i - s] : o[i]) * .25 + (c < TN - 1 ? o[i + s] : o[i]) * .25; } } return h; };
// The picture in small squares: tint, brightness and unevenness of each.
function squares({ data: d, width: W, height: H }) {
  const w = W / C | 0, h = H / C | 0, n = w * h; if (!grid || grid.n !== n) grid = { n, w, h, t: new Uint16Array(n), l: new Uint8Array(n), e: new Uint8Array(n), y: new Float32Array(n) }; const g = grid, r1 = new Float32Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let r = 0, gg = 0, b = 0, lo = 1e9, hi = 0; for (let k = 0; k < 4; k++) { const j = ((y * C + (k >> 1) * 2 + 1) * W + x * C + (k & 1) * 2 + (k >> 1)) * 4, q = d[j] + d[j + 1] + d[j + 2]; r += d[j]; gg += d[j + 1]; b += d[j + 2]; if (q < lo) lo = q; if (q > hi) hi = q; }
    const s = r + gg + b + 24, i = y * w + x; g.t[i] = clamp(((r - gg) / s + .12) * 60 | 0, 0, TN - 1) * TN + clamp(((gg - b) / s + .12) * 60 | 0, 0, TN - 1); g.y[i] = Math.log(s / 12 + 4); g.l[i] = clamp((g.y[i] - 1.8) * 4.2 | 0, 0, 15); r1[i] = (hi - lo) / (s / 4 + 20); }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let q = 0, a = 9, b = 0; for (let j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(w - 1, x + 1); i++) { const k = j * w + i; q += r1[k]; if (g.y[k] < a) a = g.y[k]; if (g.y[k] > b) b = g.y[k]; } g.e[y * w + x] = clamp((q / 9 + (b - a) * .5) * 16 | 0, 0, 11); }
  return g;
}
// The hand was found: these are its colours, and those are the room's.
export function learn(image, lm) {
  const { width: W, height: H } = image, g = squares(image), P = lm.map(p => [p.x * W, p.y * H]), mid = PALM.reduce((s, i) => [s[0] + P[i][0] / 5, s[1] + P[i][1] / 5], [0, 0]), wide = Math.max(8, Math.hypot(P[5][0] - P[17][0], P[5][1] - P[17][1]), Math.hypot(P[9][0] - P[0][0], P[9][1] - P[0][1]) * .82);
  const ax = P[0][0] - mid[0], ay = P[0][1] - mid[1], l = Math.hypot(ax, ay) || 1, ux = ax / l, uy = ay / l, N = [0, 0], h = [0, 1].map(() => [new Float32Array(TB), new Float32Array(16), new Float32Array(12)]);
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) { const dx = (x + .5) * C - mid[0], dy = (y + .5) * C - mid[1], t = dx * ux + dy * uy, s = Math.abs(dx * uy - dy * ux), i = y * g.w + x, c = t > -wide * .35 && t < wide * 2.4 && s < wide * .33 ? 0 : (t < 0 ? Math.hypot(dx, dy) > wide * 1.9 : s > wide * (1.5 + t / wide * .25)) ? 1 : -1; if (c < 0) continue; h[c][0][g.t[i]]++; h[c][1][g.l[i]]++; h[c][2][g.e[i]]++; N[c]++; }
  if (N[0] < 15 || N[1] < 200) return; const k = taught ? .1 : 1; model ||= [0, 1].map(() => [new Float32Array(TB), new Float32Array(16), new Float32Array(12)]); taught++;
  for (const c of [0, 1]) { blur2(h[c][0]); for (let r = 0; r < 3; r++) blur1(h[c][1], 16); blur1(h[c][2], 12); h[c].forEach((a, q) => { for (let i = 0; i < a.length; i++) model[c][q][i] += (a[i] / N[c] - model[c][q][i]) * k; }); }
}
// Gives the end of the arm: { x, y: middle of the fist, tx, ty: its tip, ux, uy: which way the arm points, wide }, all in picture dots; or null.
export function find(image, now = 0) {
  if (!model) return null; const g = squares(image), { w, h, n } = g, v = new Float32Array(n), s = new Float32Array(n), R = [[1.5e-3, 2.2, 1], [.02, 1.2, .8], [.02, 1.6, 1]].map(([e, m, k], q) => model[0][q].map((a, i) => clamp(Math.log((a + e) / (model[1][q][i] + e)), -m, m) * k));
  for (let i = 0; i < n; i++) v[i] = R[0][g.t[i]] + R[1][g.l[i]] + R[2][g.e[i]];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let q = 0, c = 0; for (let j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(w - 1, x + 1); i++) { q += v[j * w + i]; c++; } s[y * w + x] = q / c; }
  // thin threads to look-alike colours are cut before the pieces are told apart
  const on = new Uint8Array(n), core = new Uint8Array(n); for (let i = 0; i < n; i++) on[i] = s[i] > .5 ? 1 : 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let ok = 1; for (let j = -1; j <= 1 && ok; j++) for (let i = -1; i <= 1; i++) { const X = Math.max(0, Math.min(w - 1, x + i)), Y = Math.max(0, Math.min(h - 1, y + j)); if (!on[Y * w + X]) { ok = 0; break; } } core[y * w + x] = ok; }
  const id = new Int32Array(n), Q = new Int32Array(n), near = last && now - last.now < 1200 ? last.m : null; let best = null, k = 0;
  const flood = (seeds, far, dist) => { let a = 0, b = 0; for (const i of seeds) { Q[b++] = i; } while (a < b) { const i = Q[a++], x = i % w, y = i / w | 0; for (let e = 0; e < 4; e++) { const X = x + (e === 0 ? -1 : e === 1 ? 1 : 0), Y = y + (e === 2 ? -1 : e === 3 ? 1 : 0); if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (far(j)) { if (dist) dist[j] = dist[i] + 1; Q[b++] = j; } } } return b; };
  for (let i = 0; i < n; i++) if (core[i] && !id[i]) { id[i] = ++k; const size = flood([i], j => core[j] && !id[j] ? (id[j] = k, true) : false); if (size < 60) continue; let edge = 0, over = 0; for (let q = 0; q < size; q++) { const j = Q[q], x = j % w, y = j / w | 0; if (x < 1 || x > w - 2 || y > h - 2) edge++; if (near && near[j]) over++; } if (edge < 3) continue; const score = size + over * 3; if (!best || score > best.score) best = { k, size, score, over }; }
  if (!best || best.size > n * .45 || near && best.over < 12) return null;
  const dist = new Int32Array(n).fill(-1), start = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < 1 || x > w - 2 || y > h - 2) { const i = y * w + x; if (id[i] === best.k) { dist[i] = 0; start.push(i); } }
  const size = flood(start, j => id[j] === best.k && dist[j] < 0, dist), order = Q.slice(0, size), top = dist[order[size - 1]]; if (top < 12) return null;
  const band = (a, b) => { let x = 0, y = 0, c = 0; for (const i of order) if (dist[i] >= a && dist[i] <= b) { x += i % w; y += i / w | 0; c++; } return c ? [x / c, y / c, c] : null; };
  const tip = band(top - 2, top); let L = 8; for (let r = 0; r < 3; r++) { const b = band(top - L * 2.4, top - L * .6); if (!b) break; L = Math.max(5, Math.min(26, b[2] / (L * 1.8))); } // how wide the arm is near the hand
  const fist = band(top - L * 1.25, top), back = band(top - L * 3.2, top - L * 2); if (!fist || !back) return null; const ux = fist[0] - back[0], uy = fist[1] - back[1], l = Math.hypot(ux, uy) || 1;
  const m = new Uint8Array(n); for (const i of order) m[i] = 1; last = { m, now }; const o = q => (q + .5) * C; return { x: o(fist[0]), y: o(fist[1]), tx: o(tip[0]), ty: o(tip[1]), ux: ux / l, uy: uy / l, wide: L * C, m, w, h, s };
}
// The cut-out of the whole arm and fist, for drawing it in front of what it holds. far: metres from the lens.
export function cut(A, far) {
  const { m, s, w, h } = A, G = new Float32Array(w * h).fill(-3), k = C / 2, W = w * k, H = h * k, M = new Uint8Array(W * H), z = new Float32Array(W * H).fill(9), f = new Uint8Array(W * H); let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let near = 0; for (let j = Math.max(0, y - 2); j <= Math.min(h - 1, y + 2) && !near; j++) for (let i = Math.max(0, x - 2); i <= Math.min(w - 1, x + 2); i++) if (m[j * w + i]) { near = 1; break; } if (!near) continue; G[y * w + x] = m[y * w + x] ? Math.max(1, s[y * w + x]) : clamp(s[y * w + x], -3, 3); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(w - 1, x1 + 1); y1 = Math.min(h - 1, y1 + 1);
  for (let y = y0 * k; y < (y1 + 1) * k; y++) for (let x = x0 * k; x < (x1 + 1) * k; x++) { const fx = clamp((x + .5) / k - .5, 0, w - 1.001), fy = clamp((y + .5) / k - .5, 0, h - 1.001), i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, o = j * w + i, q = (G[o] * (1 - u) + G[o + 1] * u) * (1 - v) + (G[o + w] * (1 - u) + G[o + w + 1] * u) * v, n = y * W + x; M[n] = 255 / (1 + Math.exp(-(q - .15) * 3)); z[n] = far; }
  return { m: M, f, t: f, z, w: W, h: H, box: [x0 * k, y0 * k, (x1 + 1) * k, (y1 + 1) * k] };
}
