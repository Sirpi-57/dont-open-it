// A pretend room and a pretend hand, for tests without a camera.
import * as L from '../room/logic.js'; import * as S from './scan.js';
// A pretend room, seen through a pretend recogniser: walls, a bed with its long side `z` metres in front, a door, a cupboard and a mirror.
export const T = [Math.tan(32.5 * Math.PI / 180) * 9 / 16, Math.tan(32.5 * Math.PI / 180)];
export function seeing(m, room, noise = 0) {
  const W = 128, H = 128, ids = new Uint8Array(W * H), sure = new Float32Array(W * H).fill(0.9), o = [0, L.EYE, 0], [x0, x1, z0, z1] = room.walls;
  const box = (d, a, b) => { let n = -1e9, f = 1e9; for (let i = 0; i < 3; i++) { const p = (a[i] - o[i]) / d[i], q = (b[i] - o[i]) / d[i]; n = Math.max(n, Math.min(p, q)); f = Math.min(f, Math.max(p, q)); } return n < f && f > 0 ? Math.max(n, 0) : 1e9; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = S.dirAt(m, (x + .5) / W, (y + .5) / H, ...T); let t = 1e9, k = 0; const hit = (s, c) => { if (s > 0 && s < t) { t = s; k = c; } };
    hit(-L.EYE / d[1], 3); hit((2.7 - L.EYE) / d[1], 5); for (const [s, ax] of [[x0, 0], [x1, 0], [z0, 2], [z1, 2]]) { const q = s / d[ax]; if (q > 0 && q < t) { t = q; const p = [d[0] * q, L.EYE + d[1] * q, d[2] * q]; k = 0; for (const [ax2, s2, a, b, lo, hi, c] of room.flat) if (ax2 === ax && s2 === s && p[2 - ax] > a && p[2 - ax] < b && p[1] > lo && p[1] < hi) k = c; } }
    hit(box(d, ...room.bed), 7); hit(box(d, ...room.cup), 35); ids[y * W + x] = Math.random() < noise ? 0 : k;
  } return { ids, sure, W, H };
}
export const room = { walls: [-1.6, 2, -2.4, .8], bed: [[-.6, 0, -2.3], [1.4, .5, -.35]], cup: [[1.4, 0, .1], [2, 2, .75]], flat: [[0, -1.6, -.5, .4, 0, 2, 14], [2, .8, -.4, .3, .9, 1.7, 27]] };
// A pretend hand 40 cm away
export const make = (curl, x = 0, z = .4, y0 = 0, T = [Math.tan(32.5 * Math.PI / 180) * 9 / 16, Math.tan(32.5 * Math.PI / 180)]) => { const w = [[0, 0, 0], [.03, -.02, 0], [.045, -.04, 0], [.05, -.06, 0], [.055, -.08, 0]]; [[.025, -.09], [.005, -.095], [-.015, -.09], [-.033, -.08]].forEach(([a, b], f) => { for (let i = 0; i < 4; i++) { const l = [0, .035, .06, .08][i]; w.push(curl[f] ? [a, b + [0, -.025, 0, .03][i], -[0, .025, .045, .035][i]] : [a, b - l, 0]); } }); const wl = w.map(p => ({ x: p[0], y: p[1], z: p[2] })), lm = w.map(p => { const d = z + p[2]; return { x: (((p[0] + x) / d) / T[0] + 1) / 2, y: (((p[1] - y0) / d) / T[1] + 1) / 2 }; }); return [lm, wl]; };
