// Turns "I am pointing here" into real things in the room: a floor corner, a front, a flat thing on a wall. Metres, y up. No drawing here.
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), along = (r, t) => r.o.map((v, i) => v + r.d[i] * t);
export const LIMIT = { bed: { w: [.6, 3.2], h: [.15, 1.3], deep: [.6, 3.2] }, door: { w: [.45, 1.8], h: [1.5, 2.9] }, cupboard: { w: [.25, 5], h: [.35, 3.4] }, mirror: { w: [.12, 3], h: [.12, 2.8] }, tv: { w: [.35, 2.6], h: [.2, 1.6] } };
const FAR = 8;
export function level(ray, y) { if (ray.d[1] > -.03) return null; const t = (y - ray.o[1]) / ray.d[1]; return t > .15 && t < FAR ? along(ray, t) : null; }
// The place you point at below you: the floor, or the top of the bed when the bed is in the way.
export function ground(ray, floor, bed) {
  if (bed) { const p = level(ray, floor + bed.h); if (p) { const [s, back] = local(bed, p); if (s > -.03 && s < bed.w + .03 && back > -.03 && back < bed.deep + .06) return p; } }
  return level(ray, floor);
}
export const normal = r => [-r.u[1], 0, r.u[0]];
export const local = (r, p) => { const x = p[0] - r.x, z = p[2] - r.z; return [x * r.u[0] + z * r.u[1], x * r.u[1] - z * r.u[0], p[1] - r.y]; }; // along the front, behind the front, up
export const point = (r, s, up, back = 0) => [r.x + r.u[0] * s + r.u[1] * back, r.y + up, r.z + r.u[1] * s - r.u[0] * back];
// Where a ray meets the endless wall a thing stands in: [along, up], or null.
export function onWall(ray, r) { const n = normal(r), k = dot(ray.d, n); if (Math.abs(k) < .06) return null; const t = dot(sub([r.x, r.y, r.z], ray.o), n) / k; if (t < .1 || t > FAR) return null; const p = along(ray, t), [s, , up] = local(r, p); return [s, up]; }
export function front(a, b, eye) { // two points on the floor, in any order: left becomes left as you see it
  const w = Math.hypot(b[0] - a[0], b[2] - a[2]); if (w < .02) return null; const r = { x: a[0], y: a[1], z: a[2], u: [(b[0] - a[0]) / w, (b[2] - a[2]) / w], w, h: 0 };
  return dot(normal(r), sub(eye, a)) >= 0 ? r : front(b, a, eye);
}
// A wall through one point. Rooms are square, so it faces like the bed or a quarter turn from it: the one that looks at you most.
export function wall(foot, square, eye, aim, turn = 0) { const c = [0, 1, 2, 3].map(i => { const a = square + i * Math.PI / 2, r = { x: foot[0], y: foot[1], z: foot[2], u: [Math.cos(a), Math.sin(a)], w: 0, h: 0 }, to = aim || sub(foot, eye), l = Math.hypot(to[0], to[2]) || 1; return [-(normal(r)[0] * to[0] + normal(r)[2] * to[2]) / l, r]; }).sort((a, b) => b[0] - a[0]); return c[turn % 2][1]; }
export const angle = r => Math.atan2(r.u[1], r.u[0]);
export function flat(base, a, b) { const p = onWall(a, base), q = onWall(b, base); if (!p || !q) return null; const s = Math.min(p[0], q[0]), y = Math.min(p[1], q[1]), c = point(base, s, y); return { x: c[0], y: c[1], z: c[2], u: base.u, w: Math.abs(p[0] - q[0]), h: Math.abs(p[1] - q[1]) }; }
export const NAMES = ['bl', 'br', 'tr', 'tl'];
export const corners = r => ({ bl: point(r, 0, 0), br: point(r, r.w, 0), tr: point(r, r.w, r.h), tl: point(r, 0, r.h), ...(r.deep ? { fl: point(r, 0, r.h, r.deep), fr: point(r, r.w, r.h, r.deep) } : {}) });
// The best true rectangle for corners that were dragged by hand.
export function fit(kind, r, rays, eye, foot) {
  if (!foot) { const a = level(rays.bl, r.y), b = level(rays.br, r.y); if (!a || !b) return null; const o = front(a, b, eye); if (!o) return null; const t = [onWall(rays.tl, o), onWall(rays.tr, o)].filter(Boolean); if (!t.length) return null; o.h = t.reduce((s, v) => s + v[1], 0) / t.length; if (r.deep) { const f = [rays.fl, rays.fr].map(q => level(q, o.y + o.h)).filter(Boolean); if (!f.length) return null; o.deep = f.reduce((s, p) => s + local(o, p)[1], 0) / f.length; } return o; }
  const a0 = angle(r), test = a => { const base = { x: foot[0], y: foot[1], z: foot[2], u: [Math.cos(a), Math.sin(a)] }, p = NAMES.map(n => onWall(rays[n], base)); if (p.some(v => !v)) return null; const [bl, br, tr, tl] = p; return { e: (bl[0] - tl[0]) ** 2 + (br[0] - tr[0]) ** 2 + (bl[1] - br[1]) ** 2 + (tl[1] - tr[1]) ** 2 + (a - a0) ** 2 * 2e-4, base, s: [(bl[0] + tl[0]) / 2, (br[0] + tr[0]) / 2], y: [(bl[1] + br[1]) / 2, (tl[1] + tr[1]) / 2] }; };
  let best = null, at = a0; for (const step of [.05, .008, .0015]) { const c = at; for (let i = -14; i <= 14; i++) { const t = test(c + i * step); if (t && (!best || t.e < best.e)) { best = t; at = c + i * step; } } } if (!best || best.s[1] <= best.s[0] || best.y[1] <= best.y[0]) return null;
  const c = point(best.base, best.s[0], best.y[0]); return { x: c[0], y: c[1], z: c[2], u: best.base.u, w: best.s[1] - best.s[0], h: best.y[1] - best.y[0] };
}
export function odd(kind, r) { if (!r) return 'where'; const L = LIMIT[kind]; for (const k of ['w', 'h', 'deep']) if (L[k] && r[k] != null) { if (r[k] < L[k][0]) return k + ' small'; if (r[k] > L[k][1]) return k + ' big'; } return ''; }
// The same spot seen from two places gives its true height: used when the floor is too plain to measure.
export function cross(a, b) { const w = sub(a.o, b.o), ab = dot(a.d, b.d), k = 1 - ab * ab; if (k < .004) return null; const da = dot(a.d, w), db = dot(b.d, w), s = (ab * db - da) / k, t = (db - ab * da) / k; if (s < .2 || t < .2) return null; const p = along(a, s), q = along(b, t); return { p: p.map((v, i) => (v + q[i]) / 2), miss: Math.hypot(...sub(p, q)) }; }
// The floor from many measured points: the lowest height that many of them share.
export function lowest(ys, eye) { const y = ys.filter(v => v < eye - .55 && v > eye - 2.1).sort((a, b) => a - b); if (y.length < 14) return null; let best = null; for (let i = 0; i < y.length; i++) { let j = i; while (j < y.length && y[j] < y[i] + .05) j++; const n = j - i; if (!best || n > best.n * 1.6) best = { n, y: y[(i + j - 1) >> 1] }; } return best.n >= Math.max(10, y.length * .2) ? best.y : null; }
