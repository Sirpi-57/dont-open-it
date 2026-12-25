// Your real hand: where it is in metres, how it is held, and which camera pixels belong to it.
// Google MediaPipe finds 21 points; the cut-out is made here from the same picture. Nothing leaves the phone.
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/', MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], len = a => Math.hypot(...a), unit = a => { const l = len(a) || 1; return a.map(v => v / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let finder, glass, sureOf, zoom = null, lastTime = 0, spot = null, spotAt = -1e9, way = 0, idle = 0;

export async function load(sure = [.35, .4, .4]) {
  const { FilesetResolver, HandLandmarker } = await import(MP + 'vision_bundle.mjs'), files = await FilesetResolver.forVisionTasks(MP + 'wasm');
  zoom = null; sureOf = sure; try { finder?.close(); } catch { /* it died with its picture */ } finder = null; glass = document.createElement('canvas'); const make = (delegate, runningMode = 'VIDEO') => HandLandmarker.createFromOptions(files, { canvas: glass, baseOptions: { modelAssetPath: MODEL, delegate }, runningMode, numHands: 1, minHandDetectionConfidence: sure[0], minHandPresenceConfidence: sure[1], minTrackingConfidence: sure[2] });
  try { finder = await make('GPU'); } catch { finder = await make('CPU'); }
  try { finder.detectForVideo(new ImageData(new Uint8ClampedArray(288 * 512 * 4).fill(40), 288, 512), lastTime = performance.now()); } catch { /* only warms it up */ }
}
// One finder does both looks (each costs an iPhone about 100 MB): while a closer look has the hand, the same closer window is kept, so the finder can go on following it there.
export const lost = () => !!finder && !!glass?.getContext('webgl2')?.isContextLost(), again = () => load(sureOf); // the phone can throw its memory away
const ask = im => finder.detectForVideo(im, lastTime += 1);
export function find(image, now, easy) { // easy: the arm is already being followed, so the slow closer looks can be rare
  if (!finder) return null; lastTime = Math.max(lastTime, now); find.again = false; let r = null;
  if (zoom) { r = closer(image, zoom); const p = r?.landmarks[0]; if (!p) zoom = null; else { const xs = p.map(q => (q.x * image.width - zoom[0]) / zoom[2]), ys = p.map(q => (q.y * image.height - zoom[1]) / zoom[3]); if (Math.min(...xs, ...ys) < .03 || Math.max(...xs, ...ys) > .97) zoom = null; } }
  if (!r) r = ask(image);
  if (!r.landmarks[0] && (!easy || ++idle % 5 === 0) && (now - spotAt < 1500 || ++idle % 4 === 0)) r = lookCloser(image, now) || r; if (r.landmarks[0]) { const p = r.landmarks[0][9]; spot = [p.x, p.y]; spotAt = now; }
  return r.landmarks[0] ? { lm: r.landmarks[0], wl: r.worldLandmarks[0], left: r.handedness[0][0].categoryName === 'Left', sure: r.handedness[0][0].score } : null;
}

// A dark closed fist seen from behind is easy to miss in the whole picture. A brighter, closer look finds it; each look finds different ones, so they take turns.
const WAYS = ['near', 'mid', 'low', 'near', 'all'], light = new Uint8ClampedArray(256).map((_, i) => 255 * (i / 255) ** .68); let piece = null;
function lookCloser(image, now) { const { width: W, height: H } = image;
  const fresh = spot && now - spotAt < 2500, n = WAYS[way % WAYS.length], s = Math.min(W, H); let x0 = 0, y0 = Math.round(H * .2), w = W, h = Math.min(H - y0, s); if (n === 'near' && fresh) { w = h = Math.round(s * .72); x0 = Math.round(clamp(spot[0] * W - w / 2, 0, W - w)); y0 = Math.round(clamp(spot[1] * H - h / 2, 0, H - h)); } else if (n === 'near' || n === 'low') { w = h = Math.round(s * .72); x0 = Math.round((W - w) * .2); y0 = Math.round((H - h) * .62); } else if (n === 'all') { y0 = 0; h = H; }
  const r = closer(image, [x0, y0, w, h]); if (r) { zoom = [x0, y0, w, h]; return r; } way++; return null;
}
function closer({ data, width: W, height: H }, [x0, y0, w, h]) {
  if (!piece || piece.width !== w || piece.height !== h) piece = new ImageData(w, h); const o = piece.data; for (let y = 0; y < h; y++) for (let x = 0, a = ((y + y0) * W + x0) * 4, b = y * w * 4; x < w; x++, a += 4, b += 4) { o[b] = light[data[a]]; o[b + 1] = light[data[a + 1]]; o[b + 2] = light[data[a + 2]]; o[b + 3] = 255; }
  const r = ask(piece), l = r.landmarks[0]; if (!l) return null; find.again = true; const kx = w / W, ky = h / H; return { landmarks: [l.map(p => ({ x: x0 / W + p.x * kx, y: y0 / H + p.y * ky, z: p.z * kx }))], worldLandmarks: r.worldLandmarks, handedness: r.handedness };
}

// ---- where the hand is. lm: places in the picture 0..1. wl: metres around the hand's middle. t: tangents of half the picture.
// Finds the one spot in front of the lens where the metric hand lands exactly on the 21 points in the picture.
export function solve(lm, wl, [tx, ty]) {
  const w = wl.map(p => [p.x, -p.y, -p.z]), A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], b = [0, 0, 0];
  lm.forEach((p, i) => { const x = (2 * p.x - 1) * tx, y = (1 - 2 * p.y) * ty, k = [0, 5, 9, 13, 17].includes(i) ? 3 : 1; for (const [r, v] of [[[1, 0, x], -(w[i][0] + x * w[i][2])], [[0, 1, y], -(w[i][1] + y * w[i][2])]]) for (let m = 0; m < 3; m++) { b[m] += k * r[m] * v; for (let n = 0; n < 3; n++) A[m][n] += k * r[m] * r[n]; } });
  const det = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]), D = det(A); if (Math.abs(D) < 1e-9) return null;
  const at = [0, 1, 2].map(c => det(A.map((r, i) => r.map((v, j) => j === c ? b[i] : v))) / D); at[2] = clamp(at[2], -1.3, -0.12);
  const near = byeye(lm, [tx, ty]), z = clamp(-at[2], near * .9, near * 1.1); at[0] *= z / -at[2]; at[1] *= z / -at[2]; at[2] = -z;
  return { at, w };
}
// How far the hand must be for its palm to look this big. The palm's bones do not bend, so the least tilted one gives it away. Without this a hand seen from behind can be read as far too near, and what it holds turns giant.
const SPAN = [[0, 5, .092], [0, 9, .090], [0, 13, .085], [0, 17, .082], [5, 17, .064], [1, 5, .064]];
export function byeye(lm, [tx, ty]) { const d = SPAN.map(([a, b, l]) => l / (Math.hypot((lm[a].x - lm[b].x) * 2 * tx, (lm[a].y - lm[b].y) * 2 * ty) || 1e-6)).sort((a, b) => a - b); return clamp((d[0] + d[1]) / 2, .14, 1.3); }
// The palm as three directions: along the fingers, out of the palm, and across the knuckles.
export function palm(w, left) { const along = unit(sub(add(add(w[5], w[9]), w[13]).map(v => v / 3), w[0])), across = unit(sub(w[17], w[5])); let out = unit(cross(along, across)); if (left) out = out.map(v => -v); const side = unit(cross(out, along)); return { along, out, side }; }
// Which way round the palm lies in the picture itself. For a right hand: above 0 you see its back, below 0 its palm.
export function turn(lm, wide) { const a = [(lm[5].x - lm[0].x) * wide, lm[5].y - lm[0].y], b = [(lm[17].x - lm[0].x) * wide, lm[17].y - lm[0].y]; return (a[0] * b[1] - a[1] * b[0]) / (Math.hypot(...a) * Math.hypot(...b) || 1); }
// 0 = open and flat, 1 = a closed fist.
export function grip(w) { const f = [5, 9, 13, 17].map(i => { const a = sub(w[i + 1], w[i]), c = sub(w[i + 3], w[i + 1]), root = sub(w[i], w[0]), bend = Math.acos(clamp(dot(unit(root), unit(a)), -1, 1)) + Math.acos(clamp(dot(unit(a), unit(c)), -1, 1)); return clamp((bend - 0.6) / 1.7, 0, 1); }); f.sort((a, b) => a - b); return { all: (f[1] + f[2] + f[3]) / 3, pinch: len(sub(w[4], w[8])), index: f }; }

// ---- steady but quick: still when you are still, no lag when you move (One Euro filter)
export class Steady { constructor(min = 1.2, beta = 8) { this.min = min; this.beta = beta; this.x = null; } step(v, dt) { const a = f => 1 / (1 + 1 / (6.2832 * f * dt)); if (!this.x) { this.x = [...v]; this.d = v.map(() => 0); return [...v]; } const kd = a(1.5); let s = 0; v.forEach((q, i) => { this.d[i] += ((q - this.x[i]) / dt - this.d[i]) * kd; s += this.d[i] ** 2; }); const k = a(this.min + this.beta * Math.sqrt(s)); this.x = this.x.map((q, i) => q + (v[i] - q) * k); return [...this.x]; } }

// ---- the cut-out. Bones with their thickness, in palm widths.
const BONES = [[1, 2, .30, .22], [2, 3, .21, .19], [3, 4, .19, .15], [5, 6, .20, .17], [6, 7, .165, .15], [7, 8, .15, .12], [9, 10, .20, .17], [10, 11, .165, .15], [11, 12, .15, .12], [13, 14, .19, .16], [14, 15, .155, .14], [15, 16, .14, .11], [17, 18, .175, .145], [18, 19, .14, .125], [19, 20, .125, .10]], PALM = [0, 1, 5, 9, 13, 17];
const BINS = 16, HB = BINS ** 3; let skin = null, buf = null, half = null; const bufs = {};
const bin = (d, j) => (d[j] >> 4) << 8 | (d[j + 1] >> 4) << 4 | d[j + 2] >> 4;
function soften(h) { for (const s of [1, 16, 256]) for (let r = 0; r < 1; r++) { const o = h.slice(); for (let i = 0; i < HB; i++) { const c = (i / s | 0) & 15; h[i] = o[i] * .5 + (c ? o[i - s] : o[i]) * .25 + (c < 15 ? o[i + s] : o[i]) * .25; } } return h; }
export function forget() { skin = null; }
// d: RGBA picture W x H. lm: 21 points 0..1. z: metres from the lens of each point. Returns { m: how much each pixel is hand 0..255, z: how far, box }.
export function cut(d, W, H, lm, depth, small) {
  const P = lm.map(p => [p.x * W, p.y * H]), wide = Math.max(8, Math.hypot(P[5][0] - P[17][0], P[5][1] - P[17][1]), Math.hypot(P[9][0] - P[0][0], P[9][1] - P[0][1]) * .82), N = W * H;
  buf = bufs[N] ||= { N, m: new Uint8Array(N), z: new Float32Array(N), f: new Uint8Array(N), th: new Uint8Array(N), s: new Float32Array(N), a: new Float32Array(N), t: new Float32Array(N), q: new Int32Array(N), l: new Uint8Array(N) }; buf.m.fill(0); buf.z.fill(9);
  // the wrist and forearm carry on from the palm
  const mid = [(P[5][0] + P[17][0] + P[9][0]) / 3, (P[5][1] + P[17][1] + P[9][1]) / 3], ax = P[0][0] - mid[0], ay = P[0][1] - mid[1], al = Math.hypot(ax, ay) || 1, arm = [P[0][0] + ax / al * wide * 4.5, P[0][1] + ay / al * wide * 4.5];
  const seg = BONES.map(([a, b, r, s]) => [P[a][0], P[a][1], P[b][0], P[b][1], r * wide, s * wide, depth[a], depth[b]]); seg.push([P[0][0], P[0][1], arm[0], arm[1], .40 * wide, .62 * wide, depth[0], depth[0] - .02]);
  for (const i of [5, 9, 13, 17, 1]) seg.push([P[0][0], P[0][1], P[i][0], P[i][1], .27 * wide, .22 * wide, depth[0], depth[i]]);
  let x0 = W, y0 = H, x1 = 0, y1 = 0; for (const s of seg) { const r = Math.max(s[4], s[5]) + wide * .55; x0 = Math.min(x0, s[0] - r, s[2] - r); x1 = Math.max(x1, s[0] + r, s[2] + r); y0 = Math.min(y0, s[1] - r, s[3] - r); y1 = Math.max(y1, s[1] + r, s[3] + r); }
  x0 = clamp(Math.floor(x0), 0, W); y0 = clamp(Math.floor(y0), 0, H); x1 = clamp(Math.ceil(x1), 0, W); y1 = clamp(Math.ceil(y1), 0, H); if (x1 - x0 < 4 || y1 - y0 < 4) return null;
  // a hand close to the lens fills the picture: half the dots are plenty for it, and four times quicker
  if (!small && (x1 - x0) * (y1 - y0) > 42000) { const w = W >> 1, h = H >> 1; if (!half || half.length !== w * h * 4) half = new Uint8ClampedArray(w * h * 4); for (let y = Math.max(0, (y0 >> 1) - 1); y < Math.min(h, (y1 >> 1) + 1); y++) for (let x = Math.max(0, (x0 >> 1) - 1); x < Math.min(w, (x1 >> 1) + 1); x++) { const o = (y * w + x) * 4, a = (y * 2 * W + x * 2) * 4, b = a + W * 4; for (let c = 0; c < 3; c++) half[o + c] = (d[a + c] + d[a + 4 + c] + d[b + c] + d[b + 4 + c]) >> 2; } return cut(half, w, h, lm, depth, true); }
  const fg = new Float32Array(HB), bg = new Float32Array(HB), S = buf.s, Z = buf.z, poly = PALM.map(i => P[i]); let nf = 0, nb = 0;
  // how far each place is from the bones: worked out on every third dot and filled in between
  const G = 3, gw = Math.ceil((x1 - x0) / G) + 2, gh = Math.ceil((y1 - y0) / G) + 2, gs = new Float32Array(gw * gh), gz = new Float32Array(gw * gh), gf = new Uint8Array(gw * gh), gt = new Uint8Array(gw * gh); // gf: a finger or the thumb, gt: the thumb
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) { const x = x0 + gx * G, y = y0 + gy * G;
    let s = 1e9, zz = 9, zo = 9, far = 1e9, near = 0; for (let i = 0; i < seg.length; i++) { const g = seg[i], dx = g[2] - g[0], dy = g[3] - g[1], u = clamp(((x - g[0]) * dx + (y - g[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), ex = x - g[0] - dx * u, ey = y - g[1] - dy * u, r = g[4] + (g[5] - g[4]) * u, e = Math.sqrt(ex * ex + ey * ey) - r; if (e < s) { s = e; near = i; } const z = g[6] + (g[7] - g[6]) * u; if (e < 0) { if (z < zz) zz = z; } else if (e < far) { far = e; zo = z; } }
    let inside = false; for (let i = 0, j = 5; i < 6; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside; } if (inside && s > -wide * .15) s = -wide * .15;
    if (near === 15 && s < -wide * .05 && Math.hypot(x - P[0][0], y - P[0][1]) > wide * .45) s = -wide * .05; /* a forearm bends: there only the colour decides */ const k = gy * gw + gx; gs[k] = s / wide; gz[k] = zz < 9 ? zz : zo; gf[k] = near < 15 && near % 3 ? 255 : 0; gt[k] = near === 1 || near === 2 ? 255 : 0; }
  for (let y = y0; y < y1; y++) { const fy = (y - y0) / G, iy = fy | 0, v = fy - iy; for (let x = x0; x < x1; x++) { const fx = (x - x0) / G, ix = fx | 0, u = fx - ix, k = iy * gw + ix, s = ((gs[k] * (1 - u) + gs[k + 1] * u) * (1 - v) + (gs[k + gw] * (1 - u) + gs[k + gw + 1] * u) * v), n = k + (u > .5 ? 1 : 0) + (v > .5 ? gw : 0), i = y * W + x, j = i * 4;
    S[i] = s; Z[i] = gz[n]; const mix = g => (g[k] * (1 - u) + g[k + 1] * u) * (1 - v) + (g[k + gw] * (1 - u) + g[k + gw + 1] * u) * v; buf.f[i] = mix(gf); buf.th[i] = mix(gt); if (s < -.07) { fg[bin(d, j)]++; nf++; } else if (s > .3) { bg[bin(d, j)]++; nb++; } } }
  if (nf < 20) return null; soften(fg); soften(bg); for (let i = 0; i < HB; i++) { fg[i] /= nf; bg[i] /= nb || 1; } if (!skin) skin = fg.slice(); else for (let i = 0; i < HB; i++) skin[i] += (fg[i] - skin[i]) * .15;
  const A = buf.a; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * W + x, k = bin(d, i * 4), f = fg[k] * .5 + skin[k] * .5, c = Math.log((f + 1.5e-4) / (bg[k] + 1.5e-4)); A[i] = clamp(c, -2.6, 2.6) * .8 - S[i] * 21 - .45; if (S[i] < -.09) A[i] = Math.max(A[i], 2); if (S[i] > .42) A[i] = -4; }
  // smooth out speckles, then keep only what is joined to the hand
  const T = buf.t, w = x1 - x0; for (let pass = 0; pass < 5; pass++) { for (let y = y0; y < y1; y++) { for (let x = x0; x < x1; x++) { const i = y * W + x, l = x > x0 ? A[i - 1] : A[i], r = x < x1 - 1 ? A[i + 1] : A[i]; T[i] = (l + 2 * A[i] + r) / 4; } } for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * W + x, u = y > y0 ? T[i - W] : T[i], v = y < y1 - 1 ? T[i + W] : T[i]; A[i] = (u + 2 * T[i] + v) / 4; } }
  const Q = buf.q, L = buf.l; L.fill(0); let n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * W + x; if (S[i] < -.09) { L[i] = 1; Q[n++] = i; } } for (let h = 0; h < n; h++) { const i = Q[h], x = i % W, y = i / W | 0; for (let e = 0; e < 4; e++) { const q = e === 0 ? i - 1 : e === 1 ? i + 1 : e === 2 ? i - W : i + W; if ((e === 0 ? x > x0 : e === 1 ? x < x1 - 1 : e === 2 ? y > y0 : y < y1 - 1) && !L[q] && A[q] > -1.2) { L[q] = 1; if (A[q] > 0) Q[n++] = q; } } }
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * W + x; if (L[i]) buf.m[i] = 255 / (1 + Math.exp(-A[i] * 2.2)); }
  return { m: buf.m, f: buf.f, t: buf.th, z: Z, w: W, h: H, box: [x0, y0, x1, y1] };
}
