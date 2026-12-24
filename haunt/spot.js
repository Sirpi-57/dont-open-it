// Knows a thing again by its picture: small corners in the picture, each with a fingerprint that survives light, distance and a turned phone.
import { rayOf, see, on, put, polish, miss, stand } from './pose.js';
const LEVELS = [1, .71, .5, .36], WORDS = 8, R = 13;
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, g = () => (rnd() + rnd() + rnd() - 1.5) * 1.0;
const PAIRS = Float32Array.from({ length: WORDS * 32 * 4 }, () => Math.max(-1, Math.min(1, g())) * R);
const RING = [[0, -3], [1, -3], [2, -2], [3, -1], [3, 0], [3, 1], [2, 2], [1, 3], [0, 3], [-1, 3], [-2, 2], [-3, 1], [-3, 0], [-3, -1], [-2, -2], [-1, -3]];
function gray({ data: d, width: W, height: H }) { const a = new Float32Array(W * H); for (let i = 0, j = 0; i < a.length; i++, j += 4) a[i] = d[j] * .3 + d[j + 1] * .59 + d[j + 2] * .11; return { a, w: W, h: H }; }
function shrink(p, k) { const w = p.w * k | 0, h = p.h * k | 0, a = new Float32Array(w * h), f = 1 / k, m = f > 1.8 ? 3 : 2; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let v = 0; v < m; v++) for (let u = 0; u < m; u++) s += p.a[Math.min(p.h - 1, (y + (v + .5) / m) * f | 0) * p.w + Math.min(p.w - 1, (x + (u + .5) / m) * f | 0)]; a[y * w + x] = s / m / m; } return { a, w, h }; }
function soft({ a, w, h }) { const t = new Float32Array(w * h), o = new Float32Array(w * h); for (let y = 0; y < h; y++) { const r = y * w; for (let x = 2; x < w - 2; x++) t[r + x] = (a[r + x - 2] + a[r + x + 2] + 4 * (a[r + x - 1] + a[r + x + 1]) + 6 * a[r + x]) / 16; } for (let i = 2 * w; i < w * (h - 2); i++) o[i] = (t[i - 2 * w] + t[i + 2 * w] + 4 * (t[i - w] + t[i + w]) + 6 * t[i]) / 16; return { a: o, w, h }; }
// Corners spread over the whole picture: the best few of every small square.
function corners(p, lim, cell, each) {
  const { a, w, h } = p, off = RING.map(([x, y]) => y * w + x), nx = Math.ceil(w / cell), best = new Map(), M = R * 1.45 + 3 | 0;
  for (let y = M; y < h - M; y++) for (let x = M; x < w - M; x++) { const i = y * w + x, c = a[i], hi = c + lim, lo = c - lim; const n = a[i + off[0]], s = a[i + off[8]], e = a[i + off[4]], v = a[i + off[12]]; if ((n > hi) + (s > hi) + (e > hi) + (v > hi) < 2 && (n < lo) + (s < lo) + (e < lo) + (v < lo) < 2) continue;
    let run = 0, top = 0, dark = 0, most = 0, sum = 0; for (let k = 0; k < 25; k++) { const q = a[i + off[k & 15]]; if (q > hi) { run++; if (run > top) top = run; } else run = 0; if (q < lo) { dark++; if (dark > most) most = dark; } else dark = 0; if (k < 16) sum += Math.max(0, Math.abs(q - c) - lim); } if (top < 9 && most < 9) continue;
    const key = (y / cell | 0) * nx + (x / cell | 0), l = best.get(key) || []; const near = l.findIndex(o => Math.abs(o.x - x) < 4 && Math.abs(o.y - y) < 4); if (near >= 0) { if (l[near].s < sum) l[near] = { x, y, s: sum }; } else l.push({ x, y, s: sum }); l.sort((p, q) => q.s - p.s); if (l.length > each) l.pop(); best.set(key, l); }
  return [...best.values()].flat();
}
// All corners of a picture. roll: how far the phone is tilted sideways, so fingerprints are always taken upright.
export function find(image, q, tan, most = 460) {
  const base = gray(image), out = [], up = see(q, tan, rayOf(q, tan, .5, .5).map((v, i) => v + (i === 1 ? .02 : 0))), roll = Math.atan2((up[0] - .5) * base.w, (.5 - up[1]) * base.h), flat = Math.hypot((up[0] - .5) * base.w, (up[1] - .5) * base.h) < 1.2 ? 0 : roll, c = Math.cos(flat), s = Math.sin(flat);
  for (const k of LEVELS) { const p = soft(k === 1 ? base : shrink(base, k)), P = PAIRS, { a, w } = p; for (const f of corners(p, 7, k > .6 ? 24 : 22, k > .6 ? 3 : 3)) { const d = new Uint32Array(WORDS); for (let i = 0; i < WORDS * 32; i++) { const j = i * 4, u = a[(f.y + s * P[j] + c * P[j + 1] + .5 | 0) * w + (f.x + c * P[j] - s * P[j + 1] + .5 | 0)], v = a[(f.y + s * P[j + 2] + c * P[j + 3] + .5 | 0) * w + (f.x + c * P[j + 2] - s * P[j + 3] + .5 | 0)]; if (u < v) d[i >> 5] |= 1 << (i & 31); } out.push({ x: (f.x + .5) / k / base.w, y: (f.y + .5) / k / base.h, k, s: f.s, d }); } }
  if (out.length > most) { out.sort((p, q) => q.s - p.s); out.length = most; } for (const f of out) f.r = rayOf(q, tan, f.x, f.y); return out;
}
const bits = v => { v -= v >>> 1 & 0x55555555; v = (v & 0x33333333) + (v >>> 2 & 0x33333333); return Math.imul(v + (v >>> 4) & 0x0f0f0f0f, 0x01010101) >>> 24; };
const far = (a, b, stop) => { let n = 0; for (let i = 0; i < WORDS; i++) { n += bits(a[i] ^ b[i]); if (n > stop) return 999; } return n; };
// Remember a thing: box = [s0, v0, s1, v1], the part of its wall that belongs to the memory.
export function learn(feats, o, top, box) { const L = []; for (const f of feats) { const p = on(o, top, f.r); if (p && p[0] > box[0] && p[0] < box[2] && p[1] > box[1] && p[1] < box[3]) L.push({ p, d: f.d, k: f.k }); } return L; }
// Is this thing in the picture, and where? guess: where it should be (or null). Returns { a, t, n: how many corners agree }.
export function where(feats, views, top, { guess, q, tan, tight = false } = {}) {
  let best = null; for (const view of views) { const M = []; for (const m of view) { let look = null; if (guess && tight) { const e = put(guess, top, ...m.p); look = see(q, tan, e); if (look[2] < .1) continue; } let b1 = 999, b2 = 999, hit = null; for (const f of feats) { if (look && (Math.abs(f.x - look[0]) > .13 || Math.abs(f.y - look[1]) > .1)) continue; const d = far(m.d, f.d, b2); if (d < b1) { if (hit && Math.hypot(hit.x - f.x, hit.y - f.y) > .012) b2 = b1; b1 = d; hit = f; } else if (d < b2 && Math.hypot(hit.x - f.x, hit.y - f.y) > .012) b2 = d; } if (hit && b1 < 70 && b1 < b2 * .84) M.push([...m.p, ...hit.r, b1]); }
    if (M.length < 7) continue; M.sort((a, b) => a[5] - b[5]); if (M.length > 140) M.length = 140; const yaws = []; if (guess) for (const d of [0, -.07, .07]) yaws.push(guess.a + d); if (!guess || !tight) { const m = [0, 1, 2].map(i => M.reduce((s, p) => s + p[2 + i], 0)), f = Math.atan2(m[0], -m[2]); if (top) for (let i = 0; i < 40; i++) yaws.push(i * .157); else for (let i = -9; i <= 9; i++) yaws.push(f + i * .14); }
    let lead = null; for (const a of yaws) for (let i = 0; i < 46; i++) { const n = Math.min(M.length, 12 + i * 2), u = M[Math.random() * n | 0], v = M[Math.random() * n | 0]; if (Math.hypot(u[0] - v[0], u[1] - v[1]) < .15 || u[2] * v[2] + u[3] * v[3] + u[4] * v[4] > .9995) continue; const o = stand(a, top, [u, v]); if (!o || Math.hypot(...o.t) > 8) continue; const e = put(o, top, u[0], u[1]); if (e[0] * u[2] + e[1] * u[3] + e[2] * u[4] < .25) continue; let c = 0; for (const p of M) if (miss(o, top, p) < .032) c++; if (!lead || c > lead.c) lead = { o, c }; }
    if (!lead || lead.c < 6) continue; let o = lead.o; for (const lim of [.04, .022, .013]) { const near = M.filter(p => miss(o, top, p) < lim); if (near.length < 6) { o = null; break; } o = polish(o, top, near); if (!o) break; } if (!o) continue;
    const good = M.filter(p => miss(o, top, p) < .009), n = good.length; if (n < 7) continue; const spread = i => { const v = good.map(p => p[i]).sort((x, y) => x - y); return v[v.length * .9 | 0] - v[v.length * .1 | 0]; }; const wide = spread(0) * spread(1); if (Math.hypot(...o.t) > 8 || Math.hypot(spread(2), spread(3), spread(4)) < .1) continue; if (!best || n > best.n) best = { ...o, n, of: M.length, wide }; }
  return best;
}
// The worker's side: the memory of every thing, and "what is in this picture?"
const mem = new Map(), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), slant = o => wrap(Math.atan2(o.t[0], -o.t[2]) - o.a);
export function handle(m) {
  const feats = find(m.image, m.q, m.tan); if (m.do === 'learn') { let v = learn(feats, m.o, m.top, m.box); if (m.hole) v = v.filter(f => !(f.p[0] > m.hole[0] && f.p[0] < m.hole[2] && f.p[1] > m.hole[1] && f.p[1] < m.hole[3])); mem.set(m.id, { views: [v], from: [m.o], top: m.top, box: m.box, hole: m.hole }); return { did: 'learn', id: m.id, points: v.length }; }
  if (m.do === 'more') { const t = mem.get(m.id); if (t) { t.views.push(learn(feats, m.o, t.top, t.box)); t.from.push(m.o); } return { did: 'more', id: m.id, points: t?.views.at(-1).length }; }
  const found = []; for (const { id, guess, tight } of m.list) { const t = mem.get(id); if (!t) continue; const o = where(feats, t.views, t.top, { guess, tight, q: m.q, tan: m.tan }); if (!o) continue; found.push({ id, o }); if (o.n >= 60 && t.views.length < 6 && !t.hole) { const l = Math.hypot(...o.t); if (t.from.every(p => { const k = Math.hypot(...p.t) / l; return k > 1.35 || k < .74 || Math.abs(wrap(slant(p) - slant(o))) > .4; })) { t.views.push(learn(feats, o, t.top, t.box)); t.from.push(o); } } }
  return { did: 'look', stamp: m.stamp, asked: m.list.map(l => l.id), found };
}
