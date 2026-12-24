// Turns many recognised camera pictures into one map of the room: a panorama of "what is in that direction", then real places in metres.
import * as L from '../room/logic.js';
const rad = Math.PI / 180, NY = 180, NP = 90; // two-degree cells
export const KIND = { 0: 'wall', 3: 'floor', 5: 'ceiling', 7: 'bed', 8: 'window', 10: 'cupboard', 14: 'door', 15: 'table', 18: 'curtain', 19: 'chair', 23: 'sofa', 24: 'cupboard', 27: 'mirror', 28: 'floor', 33: 'table', 35: 'cupboard', 37: 'bath', 44: 'cupboard', 45: 'cupboard', 47: 'sink', 58: 'door', 64: 'table', 65: 'toilet', 73: 'sink', 89: 'screen', 143: 'screen', 145: 'shower' };
export const NAMES = [...new Set(Object.values(KIND))], INDEX = Object.fromEntries(NAMES.map((n, i) => [n, i]));
// Direction in the room of a place in the picture. u, v: 0..1 from top left. tx, ty: tangent of half the picture's width and height.
export function dirAt(m, u, v, tx, ty) { const a = [(2 * u - 1) * tx, (1 - 2 * v) * ty, -1], w = [0, 1, 2].map(i => m[i][0] * a[0] + m[i][1] * a[1] + m[i][2] * a[2]); return L.unit([w[0], w[2], -w[1]]); }
// How much of the world the whole video and the screen show, when the video fills the screen and is cropped.
export function tangents(vw, vh, sw, sh, vfov = 65) { const t = Math.tan(vfov / 2 * rad), s = Math.max(sw / vw, sh / vh); return { screen: [t * sw / sh, t], video: [t * vw * s / sh, t * vh * s / sh] }; }
export class Pano {
  constructor() { this.votes = new Float32Array(NAMES.length * NY * NP); }
  add(m, { ids, sure, W, H }, [tx, ty]) {
    for (let y = 1; y < H - 1; y += 2) for (let x = 1; x < W - 1; x += 2) {
      const i = y * W + x, k = INDEX[KIND[ids[i]]]; if (k === undefined || sure[i] < 0.35) continue;
      const d = dirAt(m, (x + 0.5) / W, (y + 0.5) / H, tx, ty), a = Math.floor(((Math.atan2(d[0], -d[2]) / rad + 360) % 360) / 2) % NY, p = Math.min(NP - 1, Math.floor((Math.asin(d[1]) / rad + 90) / 2));
      this.votes[(k * NP + p) * NY + a] += sure[i];
    }
  }
  labels() { // the best class of every direction, or -1; small holes are filled from the sides
    const g = new Int8Array(NY * NP).fill(-1); for (let c = 0; c < NY * NP; c++) { let v = 0.3; for (let k = 0; k < NAMES.length; k++) if (this.votes[k * NY * NP + c] > v) { v = this.votes[k * NY * NP + c]; g[c] = k; } }
    const o = g.slice(); for (let p = 0; p < NP; p++) for (let a = 0; a < NY; a++) if (g[p * NY + a] < 0) { const l = g[p * NY + (a + NY - 1) % NY], r = g[p * NY + (a + 1) % NY]; if (l >= 0 && l === r) o[p * NY + a] = l; } return o;
  }
  // Separate things of one kind, biggest first: which directions they fill.
  things(kind, g = this.labels()) {
    const k = INDEX[kind], seen = new Uint8Array(NY * NP), out = [];
    for (let c = 0; c < NY * NP; c++) {
      if (g[c] !== k || seen[c]) continue; const cells = [], st = [c]; seen[c] = 1;
      while (st.length) { const q = st.pop(), p = Math.floor(q / NY), a = q % NY; cells.push([a, p]); for (let dp = -1; dp <= 1; dp++) for (let da = -2; da <= 2; da++) { const pp = p + dp; if (pp < 0 || pp >= NP) continue; const n = pp * NY + (a + da + NY) % NY; if (g[n] === k && !seen[n]) { seen[n] = 1; st.push(n); } } }
      const size = cells.reduce((s, [, p]) => s + Math.cos((p * 2 - 89) * rad), 0); if (size < 12) continue;
      let sx = 0, sy = 0; for (const [a] of cells) { sx += Math.cos((a * 2 + 1) * rad); sy += Math.sin((a * 2 + 1) * rad); } const mid = Math.atan2(sy, sx) / rad, rel = cells.map(([a]) => ((a * 2 + 1 - mid + 540) % 360 + 360) % 360 - 180).sort((x, y) => x - y), pit = cells.map(([, p]) => p * 2 - 89).sort((x, y) => x - y), at = (l, f) => l[Math.floor((l.length - 1) * f)];
      out.push({ kind, size, yaw: mid, left: at(rel, 0.03), right: at(rel, 0.97), low: at(pit, 0.03), high: at(pit, 0.97), cells });
    }
    return out.sort((x, y) => y.size - x.size);
  }
  // Where a thing meets the floor, one point for each direction it fills.
  feet(t) { const low = {}; for (const [a, p] of t.cells) if (low[a] === undefined || p < low[a]) low[a] = p; return Object.entries(low).filter(([, p]) => p * 2 - 90 < -9).map(([a, p]) => { const d = L.EYE / Math.tan(-(p * 2 - 90) * rad), y = (a * 2 + 1) * rad; return [Math.sin(y) * d, 0, -Math.cos(y) * d]; }).filter(p => L.len(p) < 5); }
  // How far the wall is in one direction: where floor stops.
  wall(yaw, g = this.labels()) { const a0 = Math.floor(((yaw + 720) % 360) / 2), ds = []; for (let da = -4; da <= 4; da++) { const a = (a0 + da + NY) % NY; let top = -1; for (let p = 0; p < NP / 2; p++) if (g[p * NY + a] === INDEX.floor) top = p; if (top >= 0 && top < 41) ds.push(L.EYE / Math.tan(-(top * 2 - 88) * rad)); } ds.sort((x, y) => x - y); return ds.length > 2 ? ds[ds.length >> 1] : null; }
}
// The long straight side of the bed facing you, from the points where it meets the floor.
export function bedSide(pts) {
  let best = null;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    const a = pts[i], b = pts[j], w = L.len(L.sub(b, a)); if (w < 0.5 || w > 2.6) continue; const e = L.unit(L.sub(b, a)), n = [-e[2], 0, e[0]], on = pts.filter(p => Math.abs(L.dot(L.sub(p, a), n)) < 0.07), t = on.map(p => L.dot(L.sub(p, a), e)).sort((x, y) => x - y), len = t[t.length - 1] - t[0], score = Math.min(len, 2.1) * on.length; if (len < 2.8 && (!best || score > best.score)) best = { score, l: L.add(a, e, t[0]), r: L.add(a, e, t[t.length - 1]) };
  }
  return best;
}
const spot = (yaw, d) => [Math.sin(yaw * rad) * d, 0, -Math.cos(yaw * rad) * d], median = l => l.slice().sort((a, b) => a - b)[l.length >> 1];
// A flat thing on a wall (a mirror): centre, size and which way it faces.
export function flatOn(yaw, left, right, low, high, dist) { const w = (Math.tan(right * rad) - Math.tan(left * rad)) * dist, y = (Math.tan(low * rad) + Math.tan(high * rad)) / 2 * dist + L.EYE, c = spot(yaw, dist); c[1] = y; return { c, w: Math.max(0.2, Math.min(2.2, w)), h: Math.max(0.2, Math.min(2.4, (Math.tan(high * rad) - Math.tan(low * rad)) * dist)), n: L.unit([-c[0], 0, -c[2]]) }; }
export function understand(pano) {
  const g = pano.labels(), r = { all: [] }, on = t => { const f = pano.feet(t), d = f.length > 1 ? median(f.map(L.len)) : pano.wall(t.yaw, g) || 1.6; return spot(t.yaw, Math.max(0.35, Math.min(4, d))); };
  const beds = [...pano.things('bed', g), ...pano.things('sofa', g)]; for (const b of beds) { const s = bedSide(pano.feet(b)); if (s) { r.bed = s; break; } }
  for (const kind of ['door', 'cupboard', 'table', 'window', 'screen', 'curtain']) for (const t of pano.things(kind, g).slice(0, 3)) { const p = on(t), o = { kind, p, size: t.size, high: t.high, yaw: t.yaw }; r.all.push(o); if (!r[kind] && t.size > 25) r[kind] = p; }
  const m = pano.things('mirror', g)[0]; if (m && m.size > 14) { r.mirror = flatOn(m.yaw, m.left, m.right, m.low, m.high, Math.max(0.5, Math.min(3, pano.wall(m.yaw, g) || 1.2))); r.all.push({ kind: 'mirror', p: r.mirror.c, size: m.size }); }
  return r;
}
