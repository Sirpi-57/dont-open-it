// Which camera pixels are a person: she is hidden behind your real outline in a mirror. Google MediaPipe finds it, only inside the mirror's part of the picture. Nothing leaves the phone.
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/', MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite', N = 256;
let finder = null, piece = null, out = null; export const stat = { ms: 0, looks: 0, found: 0, why: '' };
let loading = null; export const load = () => finder ? Promise.resolve() : loading ||= begin().finally(() => { loading = null; });
async function begin() {
  try {
    const { FilesetResolver, ImageSegmenter } = await import(MP + 'vision_bundle.mjs'), files = await FilesetResolver.forVisionTasks(MP + 'wasm');
    const make = delegate => ImageSegmenter.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
    try { finder = await make('GPU'); } catch { finder = await make('CPU'); } finder.segment(new ImageData(new Uint8ClampedArray(N * N * 4).fill(40), N, N), r => {}); // only warms it up
  } catch (e) { finder = null; stat.why = String(e); }
}
export const ready = () => !!finder;
export function close() { try { finder?.close(); } catch { /* already gone */ } finder = piece = out = null; }

// The square of the picture to look at: all of the mirror with some room around it, never so small that it is only blur. [x0, y0, x1, y1] in picture dots, or null.
export function square(pts, W, H) {
  const xs = pts.map(p => p[0] * W), ys = pts.map(p => p[1] * H), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); if (![x0, x1, y0, y1].every(Number.isFinite) || x1 < 4 || y1 < 4 || x0 > W - 4 || y0 > H - 4) return null;
  const s = Math.min(Math.max(Math.max(x1 - x0, y1 - y0) * 1.15, 96), Math.max(W, H)), at = (a, b, full) => { const m = (Math.max(0, a) + Math.min(full, b)) / 2 - s / 2; return s >= full ? (full - s) / 2 : Math.max(0, Math.min(full - s, m)); }, x = at(x0, x1, W), y = at(y0, y1, H); return [x, y, x + s, y + s];
}
// image: the camera picture. pts: the mirror's corners in it, 0..1. Returns { m: how much each dot is a person, ... } like the hand's cut-out, or null when nobody is seen.
export function find(image, pts) {
  if (!finder) return null; const W = image.width, H = image.height, d = image.data, q = square(pts, W, H); if (!q) return null; const t0 = performance.now(), k = (q[2] - q[0]) / N; piece ||= new ImageData(N, N); const o = piece.data;
  for (let y = 0; y < N; y++) { const v = Math.max(0, Math.min(H - 1.001, q[1] + (y + .5) * k - .5)), j = v | 0, b = v - j; for (let x = 0; x < N; x++) { const u = Math.max(0, Math.min(W - 1.001, q[0] + (x + .5) * k - .5)), i = u | 0, a = u - i, p = (j * W + i) * 4, r = p + W * 4, n = (y * N + x) * 4; for (let c = 0; c < 3; c++) o[n + c] = (d[p + c] * (1 - a) + d[p + 4 + c] * a) * (1 - b) + (d[r + c] * (1 - a) + d[r + 4 + c] * a) * b; o[n + 3] = 255; } }
  let M = null; try { finder.segment(piece, r => { M = r.confidenceMasks?.at(-1)?.getAsFloat32Array().slice() || null; }); } catch (e) { stat.why = String(e); close(); } if (!M) return null;
  if (!out || out.w !== W || out.h !== H) out = { m: new Uint8Array(W * H), z: new Float32Array(W * H), f: new Uint8Array(W * H), t: new Uint8Array(W * H), w: W, h: H }; // z 0: nearer than anything, so it always covers her
  const box = [Math.max(0, Math.ceil(q[0])), Math.max(0, Math.ceil(q[1])), Math.min(W, Math.floor(q[2])), Math.min(H, Math.floor(q[3]))]; let sum = 0;
  for (let y = box[1]; y < box[3]; y++) { const v = Math.max(0, Math.min(N - 1.001, (y + .5 - q[1]) / k - .5)), j = v | 0, b = v - j; for (let x = box[0]; x < box[2]; x++) { const u = Math.max(0, Math.min(N - 1.001, (x + .5 - q[0]) / k - .5)), i = u | 0, a = u - i, p = j * N + i, s = (M[p] * (1 - a) + M[p + 1] * a) * (1 - b) + (M[p + N] * (1 - a) + M[p + N + 1] * a) * b; out.m[y * W + x] = s * 255; if (s > .5) sum++; } }
  stat.looks++; stat.ms += (performance.now() - t0 - stat.ms) * (stat.looks < 5 ? .5 : .1); if (sum < (box[2] - box[0]) * (box[3] - box[1]) * .02) return null; stat.found++; out.box = box; return out;
}
