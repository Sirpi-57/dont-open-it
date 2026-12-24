// Your real hand, from the camera: where it is in metres, what it is doing. Google MediaPipe, on the phone.
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/', MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = a => Math.hypot(...a);
let finder, last = null, prev = 0, gap = 60;
export const hand = { ok: false, seen: false, at: 0 };
export async function load() {
  const { FilesetResolver, HandLandmarker } = await import(MP + 'vision_bundle.mjs'), files = await FilesetResolver.forVisionTasks(MP + 'wasm');
  const make = delegate => HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: 0.4, minHandPresenceConfidence: 0.4, minTrackingConfidence: 0.4 });
  try { finder = await make('GPU'); } catch { finder = await make('CPU'); }
  try { const c = document.createElement('canvas'); c.width = 270; c.height = 480; c.getContext('2d').fillRect(0, 0, 270, 480); finder.detectForVideo(c, performance.now()); } catch {} // the first look is slow, so it happens while loading
  hand.ok = true;
}
// lm: 21 places in the picture (0..1). wl: the same in metres around the hand's middle. t: tangents of half the picture. s: tangents of half the screen.
export function read(lm, wl, [tx, ty], [sx, sy]) {
  const P = lm.map(p => [(2 * p.x - 1) * tx, (1 - 2 * p.y) * ty]), w = wl.map(p => [p.x, -p.y, -p.z]); let real = 0, shown = 0;
  for (const [a, b] of [[0, 5], [0, 9], [0, 17], [5, 17], [5, 9], [9, 13], [13, 17], [1, 5]]) { real += Math.hypot(w[a][0] - w[b][0], w[a][1] - w[b][1]); shown += Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1]); }
  const z = Math.max(0.12, Math.min(1.2, real / Math.max(shown, 1e-4))), mid = (w[0][2] + w[5][2] + w[17][2]) / 3, pts = P.map((p, i) => { const d = z - (w[i][2] - mid); return [p[0] * d, p[1] * d, -d]; });
  const out = i => len(sub(w[i + 3], w[0])) / Math.max(0.03, len(sub(w[i], w[0]))), F = [5, 9, 13, 17].map(out), up = F.map(v => v > 1.55), down = F.map(v => v < 1.38), palm = [0, 5, 9, 17].reduce((s, i) => s.map((v, k) => v + pts[i][k] / 4), [0, 0, 0]), pinch = len(sub(w[4], w[8]));
  const scr = i => [(P[i][0] / sx + 1) / 2, (1 - P[i][1] / sy) / 2];
  return { pts, palm, z, tip: scr(8), mid: scr(9), grip: scr(4), up: up.filter(Boolean).length, closed: down.filter(Boolean).length >= 3 || (pinch < 0.032 && !up[1]), open: up.filter(Boolean).length >= 3, gun: up[0] && down.slice(1).filter(Boolean).length >= 2 };
}
// Look for the hand in the newest camera picture. Slows itself down on a slow phone.
export function look(video, now, tv, ts) {
  if (!finder || now - prev < gap || video.readyState < 2) return; prev = now; const t0 = performance.now(); let r; try { r = finder.detectForVideo(video, now); } catch { return; } const took = performance.now() - t0; gap += ((took * 2 + 25) - gap) * 0.1; hand.took = took; gap = Math.max(45, Math.min(180, gap));
  update(r.landmarks[0] ? read(r.landmarks[0], r.worldLandmarks[0], tv, ts) : null, now);
}
export function update(h, now) {
  if (!h) { if (now - hand.at > 350) { hand.seen = false; last = null; } return; }
  const dt = Math.max(0.02, (now - hand.at) / 1000), k = last ? 0.55 : 1, pts = h.pts.map((p, i) => last ? p.map((v, j) => last.pts[i][j] + (v - last.pts[i][j]) * k) : p), v = last ? len(sub(h.palm, last.raw)) / dt : 0;
  last = { pts, raw: h.palm }; Object.assign(hand, h, { pts, palm: h.palm, seen: true, at: now, speed: v, fast: Math.max(v, (hand.fast || 0) * Math.exp(-dt * 4)) });
}
// A throw: a closed hand that opens, or vanishes, while moving fast.
export function thrower() { let held = 0, fast = 0; return now => { const h = hand; if (h.seen && h.closed) { held = now; fast = Math.max(fast * 0.9, h.speed || 0); return false; } if (!held || now - held > 700) { held = 0; fast = 0; return false; } fast = Math.max(fast, h.speed || 0); if ((h.seen && h.open && fast > 0.35) || (!h.seen && fast > 0.9)) { held = 0; fast = 0; return true; } return false; }; }
