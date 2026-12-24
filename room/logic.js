// Room maths. World: metres, x right, y up, -z where the phone faced at the start. The player stands at 0,0.
import { matrix, EYE } from '../logic.js';
export { matrix, EYE };
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(...a), unit = a => { const l = len(a) || 1; return a.map(v => v / l); };
export const flat = a => [a[0], 0, a[2]];
// Which way the camera points, and the compass-style yaw of a place (degrees, clockwise).
export const ray = m => [-m[0][2], -m[2][2], m[1][2]];
export const yawOf = p => Math.atan2(p[0], -p[2]) * 180 / Math.PI;
export const pitchOf = p => Math.atan2(p[1] - EYE, Math.hypot(p[0], p[2])) * 180 / Math.PI;
export function angleTo(m, p) { return Math.acos(Math.max(-1, Math.min(1, dot(ray(m), unit(sub(p, [0, EYE, 0])))))) * 180 / Math.PI; }
// The place on the floor in the middle of the picture. Null when pointing too high.
export function floorPoint(m) { const d = ray(m); if (d[1] > -0.1) return null; const k = -EYE / d[1]; return k > 6 ? null : [d[0] * k, 0, d[2] * k]; }
// Height where the camera line meets the upright side of the bed (the wall through a and b).
export function heightOn(m, a, b) {
  const e = unit(flat(sub(b, a))), n = [-e[2], 0, e[0]], d = ray(m), t = dot(n, d); if (Math.abs(t) < 1e-3) return null;
  const k = dot(n, sub(a, [0, EYE, 0])) / t; return k <= 0 ? null : EYE + d[1] * k;
}
// Everything the game needs to know about the bed: which side is away from you, and where she can come out.
export function makeBed(l, r, top, gap = 0) {
  const e = unit(flat(sub(r, l))), width = len(flat(sub(r, l))); let back = [-e[2], 0, e[0]]; if (dot(back, l) < 0) back = back.map(v => -v);
  const near = Math.max(0, Math.min(width, -dot(l, e))), dist = dot(back, l);
  return { l, r, e, back, width, dist, near, top: Math.max(0.15, Math.min(1.1, top)), gap: Math.max(0, Math.min(gap, 0.6)) };
}
export const onBed = (bed, along, deep) => add(add([bed.l[0], bed.top, bed.l[2]], bed.e, along), bed.back, deep);
// Where along the bed she comes out: about a metre from you if the room allows it, never right at a corner.
export function exitAlong(bed, want = 1.05, side = 1) {
  const slide = Math.sqrt(Math.max(0, want ** 2 - bed.dist ** 2)), lo = Math.min(0.35, bed.width / 2), hi = bed.width - lo, c = v => Math.max(lo, Math.min(hi, v));
  const a = c(bed.near + slide * side), b = c(bed.near - slide * side); return Math.abs(Math.abs(a - bed.near) - slide) <= Math.abs(Math.abs(b - bed.near) - slide) + 0.05 ? a : b;
}
// Keep a standing ghost far enough away that you see her face, even in a tiny room.
export function standAt(p, least = 0.85) { const d = Math.hypot(p[0], p[2]); return d >= least ? flat(p) : flat(p).map(v => v * least / Math.max(d, 0.01)); }
export function validBed(l, r, top) { const w = len(flat(sub(r, l))); return w > 0.4 && w < 4 && top != null && top > 0.1 && top < 1.3; }
