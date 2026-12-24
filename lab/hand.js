// Your real hand: where it is in metres, how it is held, and which camera pixels belong to it.
// Google MediaPipe finds 21 points; the cut-out is made here from the same picture. Nothing leaves the phone.
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/', MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], len = a => Math.hypot(...a), unit = a => { const l = len(a) || 1; return a.map(v => v / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let finder, lastTime = 0;

export async function load() {
  const { FilesetResolver, HandLandmarker } = await import(MP + 'vision_bundle.mjs'), files = await FilesetResolver.forVisionTasks(MP + 'wasm');
  const make = delegate => HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: 0.45, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
  try { finder = await make('GPU'); } catch { finder = await make('CPU'); }
  try { finder.detectForVideo(new ImageData(new Uint8ClampedArray(288 * 512 * 4).fill(40), 288, 512), lastTime = performance.now()); } catch { /* only warms it up */ }
}
export function find(image, now) {
  if (!finder) return null; lastTime = Math.max(lastTime + 1, now); const r = finder.detectForVideo(image, lastTime);
  return r.landmarks[0] ? { lm: r.landmarks[0], wl: r.worldLandmarks[0], left: r.handedness[0][0].categoryName === 'Left', sure: r.handedness[0][0].score } : null;
}

// ---- where the hand is. lm: places in the picture 0..1. wl: metres around the hand's middle. t: tangents of half the picture.
// Finds the one spot in front of the lens where the metric hand lands exactly on the 21 points in the picture.
export function solve(lm, wl, [tx, ty]) {
  const w = wl.map(p => [p.x, -p.y, -p.z]), A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], b = [0, 0, 0];
  lm.forEach((p, i) => { const x = (2 * p.x - 1) * tx, y = (1 - 2 * p.y) * ty, k = [0, 5, 9, 13, 17].includes(i) ? 3 : 1; for (const [r, v] of [[[1, 0, x], -(w[i][0] + x * w[i][2])], [[0, 1, y], -(w[i][1] + y * w[i][2])]]) for (let m = 0; m < 3; m++) { b[m] += k * r[m] * v; for (let n = 0; n < 3; n++) A[m][n] += k * r[m] * r[n]; } });
  const det = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]), D = det(A); if (Math.abs(D) < 1e-9) return null;
  const at = [0, 1, 2].map(c => det(A.map((r, i) => r.map((v, j) => j === c ? b[i] : v))) / D); at[2] = clamp(at[2], -1.3, -0.12);
  return { at, w };
}
// The palm as three directions: along the fingers, out of the palm, and across the knuckles.
export function palm(w, left) { const along = unit(sub(add(add(w[5], w[9]), w[13]).map(v => v / 3), w[0])), across = unit(sub(w[17], w[5])); let out = unit(cross(along, across)); if (left) out = out.map(v => -v); const side = unit(cross(out, along)); return { along, out, side }; }
// 0 = open and flat, 1 = a closed fist.
export function grip(w) { const f = [5, 9, 13, 17].map(i => { const a = sub(w[i + 1], w[i]), c = sub(w[i + 3], w[i + 1]), root = sub(w[i], w[0]), bend = Math.acos(clamp(dot(unit(root), unit(a)), -1, 1)) + Math.acos(clamp(dot(unit(a), unit(c)), -1, 1)); return clamp((bend - 0.6) / 1.7, 0, 1); }); f.sort((a, b) => a - b); return { all: (f[1] + f[2] + f[3]) / 3, pinch: len(sub(w[4], w[8])), index: f }; }

// ---- steady but quick: still when you are still, no lag when you move (One Euro filter)
export class Steady { constructor(min = 1.2, beta = 8) { this.min = min; this.beta = beta; this.x = null; } step(v, dt) { const a = f => 1 / (1 + 1 / (6.2832 * f * dt)); if (!this.x) { this.x = [...v]; this.d = v.map(() => 0); return [...v]; } const kd = a(1.5); let s = 0; v.forEach((q, i) => { this.d[i] += ((q - this.x[i]) / dt - this.d[i]) * kd; s += this.d[i] ** 2; }); const k = a(this.min + this.beta * Math.sqrt(s)); this.x = this.x.map((q, i) => q + (v[i] - q) * k); return [...this.x]; } }

// ---- the cut-out. Bones with their thickness, in palm widths.
const BONES = [[1, 2, .30, .22], [2, 3, .21, .19], [3, 4, .19, .15], [5, 6, .20, .17], [6, 7, .165, .15], [7, 8, .15, .12], [9, 10, .20, .17], [10, 11, .165, .15], [11, 12, .15, .12], [13, 14, .19, .16], [14, 15, .155, .14], [15, 16, .14, .11], [17, 18, .175, .145], [18, 19, .14, .125], [19, 20, .125, .10]], PALM = [0, 1, 5, 9, 13, 17];
const BINS = 16, HB = BINS ** 3; let skin = null, buf = null;
const bin = (d, j) => (d[j] >> 4) << 8 | (d[j + 1] >> 4) << 4 | d[j + 2] >> 4;
function soften(h) { for (const s of [1, 16, 256]) for (let r = 0; r < 1; r++) { const o = h.slice(); for (let i = 0; i < HB; i++) { const c = (i / s | 0) & 15; h[i] = o[i] * .5 + (c ? o[i - s] : o[i]) * .25 + (c < 15 ? o[i + s] : o[i]) * .25; } } return h; }
export function forget() { skin = null; }
// d: RGBA picture W x H. lm: 21 points 0..1. z: metres from the lens of each point. Returns { m: how much each pixel is hand 0..255, z: how far, box }.
export function cut(d, W, H, lm, depth) {
  const P = lm.map(p => [p.x * W, p.y * H]), wide = Math.max(8, Math.hypot(P[5][0] - P[17][0], P[5][1] - P[17][1]), Math.hypot(P[9][0] - P[0][0], P[9][1] - P[0][1]) * .82), N = W * H;
  if (!buf || buf.N !== N) buf = { N, m: new Uint8Array(N), z: new Float32Array(N), f: new Uint8Array(N), s: new Float32Array(N), a: new Float32Array(N), t: new Float32Array(N), q: new Int32Array(N), l: new Uint8Array(N) }; buf.m.fill(0); buf.z.fill(9);
  // the wrist and forearm carry on from the palm
  const mid = [(P[5][0] + P[17][0] + P[9][0]) / 3, (P[5][1] + P[17][1] + P[9][1]) / 3], ax = P[0][0] - mid[0], ay = P[0][1] - mid[1], al = Math.hypot(ax, ay) || 1, arm = [P[0][0] + ax / al * wide * 4.5, P[0][1] + ay / al * wide * 4.5];
  const seg = BONES.map(([a, b, r, s]) => [P[a][0], P[a][1], P[b][0], P[b][1], r * wide, s * wide, depth[a], depth[b]]); seg.push([P[0][0], P[0][1], arm[0], arm[1], .40 * wide, .62 * wide, depth[0], depth[0] - .02]);
  for (const i of [5, 9, 13, 17, 1]) seg.push([P[0][0], P[0][1], P[i][0], P[i][1], .27 * wide, .22 * wide, depth[0], depth[i]]);
  let x0 = W, y0 = H, x1 = 0, y1 = 0; for (const s of seg) { const r = Math.max(s[4], s[5]) + wide * .55; x0 = Math.min(x0, s[0] - r, s[2] - r); x1 = Math.max(x1, s[0] + r, s[2] + r); y0 = Math.min(y0, s[1] - r, s[3] - r); y1 = Math.max(y1, s[1] + r, s[3] + r); }
  x0 = clamp(Math.floor(x0), 0, W); y0 = clamp(Math.floor(y0), 0, H); x1 = clamp(Math.ceil(x1), 0, W); y1 = clamp(Math.ceil(y1), 0, H); if (x1 - x0 < 4 || y1 - y0 < 4) return null;
  const fg = new Float32Array(HB), bg = new Float32Array(HB), S = buf.s, Z = buf.z, poly = PALM.map(i => P[i]); let nf = 0, nb = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    let s = 1e9, zz = 9, far = 1e9, near = 0; for (let i = 0; i < seg.length; i++) { const g = seg[i], dx = g[2] - g[0], dy = g[3] - g[1], u = clamp(((x - g[0]) * dx + (y - g[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), ex = x - g[0] - dx * u, ey = y - g[1] - dy * u, r = g[4] + (g[5] - g[4]) * u, e = Math.sqrt(ex * ex + ey * ey) - r; if (e < s) { s = e; near = i; } const z = g[6] + (g[7] - g[6]) * u; if (e < 0) { if (z < zz) zz = z; } else if (e < far) { far = e; if (zz === 9) Z[y * W + x] = z; } }
    let inside = false; for (let i = 0, j = 5; i < 6; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside; } if (inside && s > -wide * .15) s = -wide * .15;
    const i = y * W + x, j = i * 4; if (zz < 9) Z[i] = zz; S[i] = s / wide; buf.f[i] = near < 15 && near % 3 ? 255 : 0; if (s < -wide * .07) { fg[bin(d, j)]++; nf++; } else if (s > wide * .3) { bg[bin(d, j)]++; nb++; }
  }
  if (nf < 20) return null; soften(fg); soften(bg); for (let i = 0; i < HB; i++) { fg[i] /= nf; bg[i] /= nb || 1; } if (!skin) skin = fg.slice(); else for (let i = 0; i < HB; i++) skin[i] += (fg[i] - skin[i]) * .15;
  const A = buf.a; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * W + x, k = bin(d, i * 4), f = fg[k] * .5 + skin[k] * .5, c = Math.log((f + 1.5e-4) / (bg[k] + 1.5e-4)); A[i] = clamp(c, -2.6, 2.6) * .8 - S[i] * 21 - .45; if (S[i] < -.09) A[i] = Math.max(A[i], 2); if (S[i] > .42) A[i] = -4; }
  // smooth out speckles, then keep only what is joined to the hand
  const T = buf.t, w = x1 - x0; for (let pass = 0; pass < 5; pass++) { for (let y = y0; y < y1; y++) { for (let x = x0; x < x1; x++) { const i = y * W + x, l = x > x0 ? A[i - 1] : A[i], r = x < x1 - 1 ? A[i + 1] : A[i]; T[i] = (l + 2 * A[i] + r) / 4; } } for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * W + x, u = y > y0 ? T[i - W] : T[i], v = y < y1 - 1 ? T[i + W] : T[i]; A[i] = (u + 2 * T[i] + v) / 4; } }
  const Q = buf.q, L = buf.l; L.fill(0); let n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * W + x; if (S[i] < -.09) { L[i] = 1; Q[n++] = i; } } for (let h = 0; h < n; h++) { const i = Q[h], x = i % W, y = i / W | 0; for (const [q, ok] of [[i - 1, x > x0], [i + 1, x < x1 - 1], [i - W, y > y0], [i + W, y < y1 - 1]]) if (ok && !L[q] && A[q] > -1.2) { L[q] = 1; if (A[q] > 0) Q[n++] = q; } }
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * W + x; if (L[i]) buf.m[i] = 255 / (1 + Math.exp(-A[i] * 2.2)); }
  return { m: buf.m, f: buf.f, z: Z, box: [x0, y0, x1, y1] };
}
