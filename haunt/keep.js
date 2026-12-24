// Keeps every marked thing where it really is. Each thing is known by its own picture; the walking tracker only fills the moments in between, and when it jumps or stretches it cannot take a thing along.
import { put, see, on } from './pose.js';
const spin = (a, q) => { const s = Math.sin(a / 2), c = Math.cos(a / 2), [x, y, z, w] = q; return [c * x + s * z, c * y + s * w, c * z - s * x, c * w - s * y]; }, facing = q => { const [x, y, z, w] = q; return Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)); }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const about = (a, [x, y, z]) => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)], less = (a, b) => a.map((v, i) => v - b[i]), len = a => Math.hypot(...a);
const PITCH = q => { const [x, y, z, w] = q; return Math.asin(Math.max(-1, Math.min(1, 2 * (w * x - y * z)))); };
export class Room {
  constructor() { this.things = []; this.A = 0; this.path = [0, 0, 0]; this.jump = 0; this.was = null; this.k = .9; this.gone = 0; this.log = []; }
  // Every camera picture. raw: what the tracker says. Returns how the phone is held, in our own directions.
  step(raw, status, now) {
    const w = this.was; if (w) { const d = less(raw.p, w.raw.p), dt = Math.max(.001, (now - w.now) / 1000), broke = (status === 'NORMAL') !== (w.status === 'NORMAL') || len(d) > Math.max(this.leap || .25, 6 * dt);
      if (broke) { const turned = wrap(facing(raw.q) - facing(w.raw.q)); if (Math.abs(facing(raw.q)) < .07 && Math.abs(turned) > .12 || Math.abs(turned) > Math.max(.8, 4 * dt)) this.A = wrap(this.A - turned); this.jump++; this.log.push(['jump', now]); }
      else { const m = about(this.A, d); this.path = this.path.map((v, i) => v + m[i]); this.gone += len(d); } }
    this.was = { raw, status, now }; this.q = spin(this.A, raw.q); return this.q;
  }
  // Where a thing is now, seen from the phone. sure: 1 just recognised .. 0 better not shown.
  at(t) { const m = less(this.path, t.path); return { a: t.a, t: t.t.map((v, i) => v - m[i] * (t.k || this.k)) }; }
  sure(t) { return t.jump !== this.jump ? 0 : Math.max(0, Math.min(1, 1.35 - (this.gone - t.gone) * .55)); }
  shown(t) { return t.loose ? 0 : this.sure(t); } // after a jump the others are only a guess until each has been seen itself
  exact(t) { return t.jump === this.jump && this.gone - t.gone < .35; } // good enough to judge what it looks like
  add(t, o, stamp) { Object.assign(t, { a: o.a, t: o.t, path: stamp.path, jump: stamp.jump, gone: stamp.gone, seen: stamp.now, trail: [{ t: o.t, path: stamp.path, jump: stamp.jump }], k: 0, ks: [], show: null, loose: false, born: stamp.now }); if (!this.things.includes(t)) this.things.push(t); }
  stamp(now) { return { path: this.path, jump: this.jump, gone: this.gone, A: this.A, q: this.q, now }; }
  // What the picture taken at stamp showed: o = the place, n = how many corners agreed, of = out of how many.
  believe(t, o, stamp) {
    if (stamp.A !== this.A || stamp.jump !== this.jump) return false; const m = less(stamp.path, t.path), g = { a: t.a, t: t.t.map((v, i) => v - m[i] * (t.k || this.k)) }, fresh = t.jump === stamp.jump, off = len(less(o.t, g.t)), far = len(o.t), turned = Math.abs(wrap(o.a - g.a)); if (far > 9 || far < .15) return false;
    const strong = o.n >= 26 || o.n >= 20 && o.n > o.of * .3, near = fresh && turned < .3 && off < .18 + far * .15 + .5 * len(m); if (!strong && !(near && o.n >= 9 && o.wide > .08)) { return false; }
    if (!near) { // Doors can look alike: never take the place of another thing, and without a jump a thing does not simply turn up somewhere else.
      const mid = (p, w) => { const m = put(p, t.top, w.w / 2 || 0, w.h / 2 || 0), l = len(m); return m.map(v => v / l); }, here = mid(o, t); for (const u of this.things) if (u !== t && u.top === t.top && u.jump === this.jump && this.shown(u) > .3) { const c = mid(this.at(u), u); if (here[0] * c[0] + here[1] * c[1] + here[2] * c[2] > .93) return false; }
      if (fresh && !(o.n >= 34 && off < 1.3 && turned < .45)) { const h = t.hint, same = h && len(less(h.o.t, o.t)) < .5 && Math.abs(wrap(h.o.a - o.a)) < .25; t.hint = { o, n: same ? h.n + 1 : 1, since: same ? h.since : stamp.now }; if (t.hint.n < 6 || stamp.now - t.hint.since < 1500) return false; } } t.hint = null;
    if (strong) { for (const b of t.trail) { const d = less(stamp.path, b.path), l = len(d); if (b.jump !== stamp.jump || l < .12) continue; const e = less(b.t, o.t), k = (e[0] * d[0] + e[1] * d[1] + e[2] * d[2]) / l / l; if (k > .15 && k < 3) { t.ks.push(k); if (t.ks.length > 9) t.ks.shift(); const s = [...t.ks].sort((x, y) => x - y); t.k = this.k = s[s.length >> 1]; break; } } t.trail.push({ t: o.t, path: stamp.path, jump: stamp.jump }); if (t.trail.length > 6) t.trail.shift(); }
    // After a jump the first thing that is recognised puts the others back too.
    if (!fresh && strong) { const d = wrap(o.a - g.a), e = less(o.t, about(-d, g.t)); for (const u of this.things) if (u !== t && u.jump !== this.jump && u.t && u.jump === t.jump) { const h = less(stamp.path, u.path), r = u.t.map((v, i) => v - h[i] * (u.k || this.k)); Object.assign(u, { a: wrap(u.a + d), t: about(-d, r).map((v, i) => v + e[i]), path: stamp.path, jump: stamp.jump, gone: stamp.gone - 1.2, trail: [], loose: true }); } }
    Object.assign(t, { a: o.a, t: o.t, path: stamp.path, jump: stamp.jump, gone: stamp.gone, seen: stamp.now, n: o.n, loose: false }); return true;
  }
  // The place to draw: small corrections glide, so nothing twitches.
  draw(t, dt, now) { const g = this.at(t); if (!t.show || t.showJump !== this.jump || len(less(t.show.t, g.t)) > .5) t.show = { a: g.a, t: g.t, last: this.path }; else { const m = less(this.path, t.show.last), p = t.show.t.map((v, i) => v - m[i] * (t.k || this.k)), k = Math.min(1, dt * 9); t.show = { a: t.show.a + wrap(g.a - t.show.a) * k, t: p.map((v, i) => v + (g.t[i] - v) * k), last: this.path }; } t.showJump = this.jump; return t.show; }
}
// The worker's side: remembers the views and answers "what is in this picture?"
export const pack = (o, top, t, v) => put(o, top, t, v);
export { see, on, wrap };
