// Remembers how the bed looks from straight above, so that when the phone loses its place it can recognise the cloth and put everything back where it was.
const CELL = .02, N = 160, HALF = N / 2; // 3.2 m square around the board
let sum, known, cx = 0, cz = 0, y = 0, level = null;
export const ready = () => !!sum && known.reduce((n, v) => n + (v > 0), 0) > 1500;
export function start(x, z, plane) { sum = new Float32Array(N * N); known = new Float32Array(N * N); cx = x; cz = z; y = plane; level = null; }
export function moved(x, z, plane) { cx = x; cz = z; y = plane; }
// A small, evened-out grey picture: shadows and torchlight are taken away, only the pattern stays.
export function grey(img) {
  const { width: W, height: H, data: d } = img, k = Math.max(1, Math.round(Math.max(W, H) / 256)), w = Math.floor(W / k), h = Math.floor(H / k), a = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let s = 0; for (let v = 0; v < k; v++) for (let u = 0; u < k; u++) { const o = ((j * k + v) * W + i * k + u) * 4; s += d[o] * .3 + d[o + 1] * .6 + d[o + 2] * .1; } a[j * w + i] = Math.log(8 + s / (k * k)); }
  const I = new Float64Array((w + 1) * (h + 1)); for (let j = 0; j < h; j++) { let r = 0; for (let i = 0; i < w; i++) { r += a[j * w + i]; I[(j + 1) * (w + 1) + i + 1] = I[j * (w + 1) + i + 1] + r; } }
  const box = (i, j, R) => { const x0 = Math.max(0, i - R), x1 = Math.min(w, i + R + 1), y0 = Math.max(0, j - R), y1 = Math.min(h, j + R + 1); return (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0)); };
  const out = new Float32Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) out[j * w + i] = box(i, j, 1) - box(i, j, 28); let mean = 0; for (const v of a) mean += v; return { a: out, w, h, dark: mean / a.length < 2.9 };
}
const turnBack = (q, x, yy, z) => { const [a, b, c, w] = [-q[0], -q[1], -q[2], q[3]], tx = 2 * (b * z - c * yy), ty = 2 * (c * x - a * z), tz = 2 * (a * yy - b * x); return [x + w * tx + b * tz - c * ty, yy + w * ty + c * tx - a * tz, z + w * tz + a * ty - b * tx]; };
// What the picture shows at a point (dx, -high, dz) away from the phone; tan = half width and height of the view at 1 m.
function look(g, q, tan, dx, high, dz) { const [x, yy, z] = turnBack(q, dx, -high, dz); if (z > -.15) return null; const u = (x / -z / tan[0] * .5 + .5) * g.w - .5, v = (.5 - yy / -z / tan[1] * .5) * g.h - .5, i = Math.floor(u), j = Math.floor(v); if (i < 2 || j < 2 || i > g.w - 4 || j > g.h - 4) return null; const s = u - i, t = v - j, o = j * g.w + i, a = g.a; return (a[o] * (1 - s) + a[o + 1] * s) * (1 - t) + (a[o + g.w] * (1 - s) + a[o + g.w + 1] * s) * t; }
export function learn(g, q, p, tan, keep) { // keep: only fill what is still unknown; what was learnt before the first loss stays the truth
  if (!sum) return; const high = p[1] - y; if (high < .2) return;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const dx = cx + (i - HALF) * CELL - p[0], dz = cz + (j - HALF) * CELL - p[2]; if (dx * dx + dz * dz > high * high * 4) continue; const v = look(g, q, tan, dx, high, dz); if (v == null) continue; const o = j * N + i, n = Math.min(12, known[o]); if (keep && n > 2) continue; sum[o] = (sum[o] * n + v) / (n + 1); known[o] = n + 1; } level = null;
}
// Coarser copies of the memory make the first, wide search quick.
function smaller(f) { const n = N / f | 0, a = new Float32Array(n * n), k = new Uint8Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let v = 0; v < f; v++) for (let u = 0; u < f; u++) { const o = (j * f + v) * N + i * f + u; if (known[o]) { s += sum[o]; c++; } } if (c * 2 >= f * f) { a[j * n + i] = s / c; k[j * n + i] = 1; } } return { a, k, n, cell: CELL * f }; }
function points(g, q, tan, high, step) { const P = [], R = high * 1.7; for (let z = -R; z <= R; z += step) for (let x = -R; x <= R; x += step) { let v = 0, n = 0; const e = step / 4; for (const [a, b] of [[-e, -e], [e, -e], [-e, e], [e, e]]) { const s = look(g, q, tan, x + a, high, z + b); if (s != null) { v += s; n++; } } if (n === 4) P.push(x, z, v / 4); } return P; }
function match(m, P, c, s, x, z, need) { const { a, k, n, cell } = m, h = n / 2; let S = 0, T = 0, SS = 0, TT = 0, ST = 0, c0 = 0; for (let i = 0; i < P.length; i += 3) { const X = Math.round((x + P[i] * c + P[i + 1] * s) / cell + h - .5 + .5), Z = Math.round((z - P[i] * s + P[i + 1] * c) / cell + h - .5 + .5); if (X < 0 || Z < 0 || X >= n || Z >= n) continue; const o = Z * n + X; if (!k[o]) continue; const u = P[i + 2], v = a[o]; S += u; T += v; SS += u * u; TT += v * v; ST += u * v; c0++; } if (c0 < need) return -1; const d = (SS - S * S / c0) * (TT - T * T / c0); return d > 0 ? (ST - S * T / c0) / Math.sqrt(d) : -1; }
// Where was the phone, in the old numbers? q: how it is held now, high: its height over the bed now, guess: { x, z } the last place we were sure of.
// Gives the turn (old = turned new), the place, the height scale and how sure it is.
export function find(g, q, tan, high, guess, { turn = .3, tall = .16, reach = 1.1, cx: mx, cz: mz, prior, quick } = {}) {
  if (mx != null) guess = { x: mx, z: mz }; const all = turn > 1, dr = all ? .13 : .1, dx = all ? .075 : .06;
  level ||= [smaller(3), smaller(1)]; const gx = guess.x - cx, gz = guess.z - cz, [far, near] = level, list = [];
  if (!quick) for (let s = -Math.round(tall / .08); s <= Math.round(tall / .08); s++) { const h = high * Math.exp(s * .08), P = points(g, q, tan, h, .07), need = P.length / 3 * .5; if (P.length < 200) continue; const few = []; for (let i = 0, n = 0; i < P.length; i += 3) if (n++ % 4 === (i / 60 | 0) % 4) few.push(P[i], P[i + 1], P[i + 2]); const some = few.length / 3 * .45; // a rough look first, a proper one only where it is promising
    for (let r = -Math.round(turn / dr); r <= Math.round(turn / dr); r++) { const c = Math.cos(r * dr), sn = Math.sin(r * dr); for (let z = gz - reach; z <= gz + reach; z += dx) for (let x = gx - reach; x <= gx + reach; x += dx) { if (match(far, few, c, sn, x, z, some) < .08) continue; const v = match(far, P, c, sn, x, z, need); if (v > .15) list.push({ v, x, z, r: r * dr, h }); } } }
  list.sort((a, b) => b.v - a.v); const best = []; for (const l of list) { if (best.length > 9) break; if (!best.some(b => Math.hypot(b.x - l.x, b.z - l.z) < .13 && Math.abs(b.r - l.r) < .15 && Math.abs(b.h / l.h - 1) < .1)) best.push(l); }
  if (prior) { let top = null; for (const h of [.86, .93, 1, 1.07, 1.15].map(k => k * high)) { const P = points(g, q, tan, h, .07), need = P.length / 3 * .5; if (P.length < 200) continue; for (let r = -2; r <= 2; r++) { const c = Math.cos(r * .07), s = Math.sin(r * .07); for (let z = -.24; z <= .25; z += .06) for (let x = -.24; x <= .25; x += .06) { const v = match(far, P, c, s, prior.x - cx + x, prior.z - cz + z, need); if (v > (top ? top.v : .1)) top = { v, x: prior.x - cx + x, z: prior.z - cz + z, r: r * .07, h }; } } } if (top) best.push(Object.assign(top, { prior: true })); } // the place we expect always gets its own chance
  for (const b of best) { b.v = -1; let sx = .03, sr = .05, sh = .04; const P0 = {}; for (let n = 0; n < 5; n++) { let top = { ...b }; for (const dh of [-1, 0, 1]) { const h = b.h * Math.exp(dh * sh), P = P0[h] ||= points(g, q, tan, h, .045), need = P.length / 3 * .5; for (const dr of [-1, 0, 1]) { const r = b.r + dr * sr, c = Math.cos(r), s = Math.sin(r); for (const dz of [-1, 0, 1]) for (const dx of [-1, 0, 1]) { const v = match(near, P, c, s, b.x + dx * sx, b.z + dz * sx, need); if (v > top.v) top = { v, x: b.x + dx * sx, z: b.z + dz * sx, r, h }; } } } if (top.x === b.x && top.z === b.z && top.r === b.r && top.h === b.h) { sx /= 2; sr /= 2; sh /= 2; } Object.assign(b, top); } }
  best.sort((a, b) => b.v - a.v); const [a] = best; if (!a) return null; const other = best.find(b => Math.hypot(b.x - a.x, b.z - a.z) > .12);
  const Q = points(g, q, tan, high, .045), here = match(near, Q, 1, 0, prior ? prior.x - cx : gx, prior ? prior.z - cz : gz, Q.length / 3 * .5);
  const p = best.find(b => b.prior); return { here, near: p && p.v > 0 ? { x: p.x + cx, z: p.z + cz, turn: p.r, high: p.h, sure: p.v } : null, x: a.x + cx, z: a.z + cz, turn: a.r, high: a.h, sure: a.v, next: other ? other.v : 0 };
}
export const memory = () => ({ sum, known, N });
export function handle(m) {
  if (m.do === 'start') { start(m.x, m.z, m.plane); return { did: 'start', ready: false }; }
  const g = grey(m.image); if (g.dark) return m.do === 'learn' ? { did: 'learn', id: m.id, ready: ready() } : { did: 'find', id: m.id, dark: true, found: null }; // nothing to see: no point in searching
  if (m.do === 'learn') { learn(g, m.q, m.p, m.tan, m.keep); return { did: 'learn', id: m.id, ready: ready() }; }
  return { did: 'find', id: m.id, found: find(g, m.q, m.tan, m.high, m.guess, m.wide) };
}
