// Where a flat thing is, from one picture. Only "which way is down" is taken from the phone; its walking tracker stretches, so its metres are never trusted here.
// World: y up, the camera at 0,0,0. A thing: { a: which way it runs, t: its bottom left corner (a bed: near left) }. Spots on it: [along, up] on a wall, [along, away] on a bed top.
export const turn = (q, x, y, z) => { const [a, b, c, w] = q, tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); return [x + w * tx + b * tz - c * ty, y + w * ty + c * tx - a * tz, z + w * tz + a * ty - b * tx]; };
const back = (q, p) => turn([-q[0], -q[1], -q[2], q[3]], ...p);
export const rayOf = (q, tan, x, y) => { const d = turn(q, (x * 2 - 1) * tan[0], (1 - y * 2) * tan[1], -1), l = Math.hypot(...d); return d.map(v => v / l); };
export const see = (q, tan, p) => { const [x, y, z] = back(q, p); return [.5 - x / z / tan[0] / 2, .5 + y / z / tan[1] / 2, -z]; }; // place in the picture 0..1, and how far
export const put = (o, top, s, v) => { const c = Math.cos(o.a), n = Math.sin(o.a); return top ? [o.t[0] + s * c + v * n, o.t[1], o.t[2] + s * n - v * c] : [o.t[0] + s * c, o.t[1] + v, o.t[2] + s * n]; };
// The spot on the thing that a ray meets.
export function on(o, top, r) { const c = Math.cos(o.a), n = Math.sin(o.a); let k; if (top) { k = o.t[1] / r[1]; } else { const f = -n * r[0] + c * r[2]; k = (-n * o.t[0] + c * o.t[2]) / f; } if (!(k > 0) || !isFinite(k)) return null; const x = r[0] * k - o.t[0], z = r[2] * k - o.t[2], s = x * c + z * n; return [s, top ? x * n - z * c : r[1] * k - o.t[1]]; }
export function solve(A, b) { const n = b.length; for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j; if (Math.abs(A[p][i]) < 1e-9) return null; [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]]; for (let j = i + 1; j < n; j++) { const f = A[j][i] / A[i][i]; if (!f) continue; for (let k = i; k < n; k++) A[j][k] -= f * A[i][k]; b[j] -= f * b[i]; } } for (let i = n - 1; i >= 0; i--) { for (let j = i + 1; j < n; j++) b[i] -= A[i][j] * b[j]; b[i] /= A[i][i]; } return b; }
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// Four corners in the picture (bl br tr tl as rays) -> the true upright, or lying, rectangle that fits them best. size: { w } or { h } it really has, or { y } for how far a bed top is below the phone.
export function rectangle(rays, top, size) {
  const mid = [0, 1, 2].map(i => rays.reduce((s, r) => s + r[i], 0)), test = a => { const o = { a, t: top ? [0, -1, 0] : mid.map(v => v / Math.hypot(mid[0], mid[2])) }, p = rays.map(r => on(o, top, r)); if (p.some(v => !v)) return null; const [bl, br, tr, tl] = p, w = (br[0] + tr[0] - bl[0] - tl[0]) / 2, h = (tl[1] + tr[1] - bl[1] - br[1]) / 2; if (w < .01 || h < .01) return null; return { o, w, h, s: (bl[0] + tl[0]) / 2, v: (bl[1] + br[1]) / 2, e: ((bl[0] - tl[0]) ** 2 + (br[0] - tr[0]) ** 2) / w / w + ((bl[1] - br[1]) ** 2 + (tl[1] - tr[1]) ** 2) / h / h + (top ? 0 : 1e-4 * wrap(a - face) ** 2) }; }, face = Math.atan2(mid[0], -mid[2]);
  let best = null, at = face; for (const [step, n] of [[.06, 21], [.01, 7], [.0015, 8]]) { const c = at; for (let i = -n; i <= n; i++) { const r = test(c + i * step); if (r && (!best || r.e < best.e)) { best = r; at = c + i * step; } } } if (!best) return null;
  const k = size.y || (size.h ? size.h / best.h : size.w / best.w), o = { a: wrap(at), t: put(best.o, top, best.s, best.v).map(v => v * k) }; return { ...o, w: best.w * k, h: best.h * k, off: best.e };
}
// The spot on the thing's own surface that lies at p.
export const back2 = (o, top, p) => { const c = Math.cos(o.a), n = Math.sin(o.a), x = p[0] - o.t[0], z = p[2] - o.t[2]; return [x * c + z * n, top ? x * n - z * c : p[1] - o.t[1]]; };
// Four corners of a bed top, pointed at one by one in any order, as spots around the phone -> the bed. null when they do not make a bed.
export function lying(p) {
  const mx = (p[0][0] + p[1][0] + p[2][0] + p[3][0]) / 4, mz = (p[0][2] + p[1][2] + p[2][2] + p[3][2]) / 4, l = Math.hypot(mx, mz) || 1, r = [-mz / l, mx / l], c = [...p].sort((a, b) => Math.atan2(mz - a[2], a[0] - mx) - Math.atan2(mz - b[2], b[0] - mx));
  for (let i = 0; i < 4; i++) { const [a, b, d] = [c[i], c[(i + 1) % 4], c[(i + 2) % 4]]; if ((b[0] - a[0]) * (b[2] - d[2]) - (a[2] - b[2]) * (d[0] - b[0]) < .06) return null; }
  let k = 0, best = -9; for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4], d = ((b[0] - a[0]) * r[0] + (b[2] - a[2]) * r[1]) / Math.hypot(b[0] - a[0], b[2] - a[2]); if (d > best) { best = d; k = i; } }
  const s = [0, 1, 2, 3].map(i => c[(k + i) % 4]), o = rectangle(s.map(v => { const n = Math.hypot(...v); return v.map(e => e / n); }), true, { y: -p[0][1] }); return o && { ...o, quad: s.map(v => back2(o, true, v)) };
}
// Best place for known spots seen along rays. P: [s, v, rx, ry, rz] each. Returns the place moved from o.
export function polish(o, top, P, rounds = 8, soft = .01) {
  let { a, t } = o; t = [...t]; for (let n = 0; n < rounds; n++) { const A = [0, 1, 2, 3].map(() => [0, 0, 0, 0]), b = [0, 0, 0, 0], c = Math.cos(a), s = Math.sin(a);
    for (const p of P) { const q = put({ a, t }, top, p[0], p[1]), d = q[0] * p[2] + q[1] * p[3] + q[2] * p[4]; if (d < .05) continue; const da = top ? [-p[0] * s + p[1] * c, 0, p[0] * c + p[1] * s] : [-p[0] * s, 0, p[0] * c], e = [0, 1, 2].map(i => q[i] / d - p[2 + i]), m = Math.hypot(...e), w = 1 / (1 + (m / soft) ** 2);
      const R = p.slice(2), J = [da, [1, 0, 0], [0, 1, 0], [0, 0, 1]].map(g => { const k = (g[0] * R[0] + g[1] * R[1] + g[2] * R[2]) / d; return g.map((v, i) => v / d - q[i] / d * k); }); for (let i = 0; i < 4; i++) { b[i] -= w * (J[i][0] * e[0] + J[i][1] * e[1] + J[i][2] * e[2]); for (let j = 0; j < 4; j++) A[i][j] += w * (J[i][0] * J[j][0] + J[i][1] * J[j][1] + J[i][2] * J[j][2]); } }
    for (let i = 0; i < 4; i++) A[i][i] += 1e-6; const x = solve(A, b); if (!x) return null; a += Math.max(-.3, Math.min(.3, x[0])); t = t.map((v, i) => v + x[i + 1]); if (Math.hypot(...x) < 1e-5) break; }
  return { a: wrap(a), t };
}
export const miss = (o, top, p) => { const q = put(o, top, p[0], p[1]), l = Math.hypot(...q); return Math.hypot(q[0] / l - p[2], q[1] / l - p[3], q[2] / l - p[4]); };
// The place when its direction is known: two or more spots are enough.
export function stand(a, top, P) { const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], b = [0, 0, 0]; for (const p of P) { const g = put({ a, t: [0, 0, 0] }, top, p[0], p[1]), r = p.slice(2), k = g[0] * r[0] + g[1] * r[1] + g[2] * r[2]; for (let i = 0; i < 3; i++) { b[i] -= g[i] - r[i] * k; for (let j = 0; j < 3; j++) A[i][j] += (i === j ? 1 : 0) - r[i] * r[j]; } } const t = solve(A, b); return t && Math.hypot(...t) < 12 ? { a, t } : null; }
