// Learns how a door looks shut and open, and tells which it is now. It looks straight at the door as a flat small picture, so walking about does not matter.
export const NX = 18, NY = 30, N = NX * NY;
const M = 5; // each square is the average of M x M spots, so fine patterns do not flicker
// map: three corners' worth of picture place, [x, y, depth] each: where = a + s * b + t * c, then divide by depth (0..1 across the door, 0..1 up; 0..1 in the picture).
export function look({ data, width: W, height: H }, { a, b, c }, ds = 0, dt = 0) {
  const g = new Float32Array(N), ok = new Uint8Array(N); let n = 0;
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { let q = 0, k = 0; for (let m = 0; m < M * M; m++) { const s = (i + (m % M + .5) / M) / NX + ds, t = (j + ((m / M | 0) + .5) / M) / NY + dt, z = a[2] + s * b[2] + t * c[2]; if (z < .05) continue; const x = (a[0] + s * b[0] + t * c[0]) / z * W | 0, y = (a[1] + s * b[1] + t * c[1]) / z * H | 0; if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue; const o = (y * W + x) * 4; q += data[o] * .3 + data[o + 1] * .59 + data[o + 2] * .11; k++; } if (k > M * M * .6) { g[j * NX + i] = q / k; ok[j * NX + i] = 1; n++; } }
  return { g, ok, part: n / N };
}
function compare(a, b, use) { let A = 0, B = 0; const n = use.length; for (const i of use) { A += a.g[i]; B += b.g[i]; } A /= n; B /= n; let aa = 0, bb = 0, ab = 0; for (const i of use) { const p = a.g[i] - A, q = b.g[i] - B; aa += p * p; bb += q * q; ab += p * q; } return { A, B, aa: aa / n, bb: bb / n, ab: ab / n }; }
// How different two looks are, whatever the light: 0 the same, about 1 unsure, more is another thing.
export const change = (a, b) => { const p = half(a, b), q = p != null && p < 1.6 ? half(b, a) : p; return p == null ? null : Math.max(p, q); };
function half(a, b) {
  const all = []; for (let i = 0; i < N; i++) if (a.ok[i] && b.ok[i]) all.push(i); if (all.length < N * .3) return null; let s = compare(a, b, all), kept = 1;
  for (let n = 0; n < 3; n++) { const k = Math.max(.35, Math.min(2.8, (s.ab + 2) / (s.bb + 2))), off = all.map(i => Math.abs(a.g[i] - s.A - k * (b.g[i] - s.B))), mid = [...off].sort((x, y) => x - y)[off.length * .7 | 0], lim = Math.max(7, mid), big = Math.max(20, 1.3 * Math.sqrt(s.aa)); kept = off.filter(v => v <= big).length / all.length; s = compare(a, b, all.filter((_, q) => off[q] <= lim)); } // an arm or a head in the way is left out
  const { A, B, aa, bb, ab } = s, r = ab / Math.sqrt((aa + 4) * (bb + 4)), left = (p, q) => { const k = Math.max(.35, Math.min(2.8, ab / (q + 1))); return Math.sqrt(Math.max(0, p - 2 * k * ab + k * k * q)); }, off = Math.max(left(aa, bb), left(bb, aa)), level = Math.abs(Math.log((A + 12) / (B + 12)));
  return Math.min(off / 7, (1 - r) * 2 + off / 30) + Math.max(0, .65 - kept) * 12 + Math.max(0, level - .75) * 1.8;
}
export class Leaf {
  constructor() { this.shut = this.open = null; this.state = ''; this.since = 0; this.was = null; this.want = 'shut'; }
  // see(shift): the door as it looks now. Small shifts forgive a mark that is a few centimetres off.
  near(ref, see) { let best = null; for (const [x, y] of [[0, 0], [.07, 0], [-.07, 0], [0, .03], [0, -.03]]) { const l = see(x, y), d = change(l, ref); if (d != null && (best == null || d < best)) best = d; if (best != null && best < .5) break; } return best; }
  keep(what, see) { const l = see(0, 0); if (l.part < .36) return false; this[what] = l; return true; }
  // Call often. Returns 'open' or 'shut' once it is sure of a new state, else ''. this.part tells how much of the door is in view.
  step(now, see) {
    const l = see(0, 0); this.part = l.part; if (!this.shut || l.part < .34) { this.since = 0; this.was = null; return ''; }
    const s = this.near(this.shut, see), o = this.open && this.near(this.open, see); if (s == null) { this.since = 0; return ''; } this.last = [s, o];
    const calm = this.was && change(l, this.was); this.was = l; let now1 = s < .75 && (o == null || s <= o * 1.1) ? 'shut' : o == null ? (s > 1.3 ? 'open' : '') : s > .95 && o < s * .75 ? 'open' : '';
    if (now1 === 'open' && !this.open && !(calm != null && calm < 1.1)) now1 = ''; // still swinging
    if (!now1 || now1 === this.state) { this.since = 0; this.maybe = now1; return ''; } if (this.maybe !== now1) { this.maybe = now1; this.since = now; return ''; } if (!this.since) this.since = now;
    if (now - this.since < (now1 === 'open' && !this.open ? 950 : 450)) return ''; if (now1 === 'open' && !this.open) this.open = l; this.state = now1; this.since = 0; return now1;
  }
}
