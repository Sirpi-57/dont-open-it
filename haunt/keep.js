// Keeps every marked thing where it really is. Each thing is known by its own picture; the walking tracker only fills the moments in between, and when it jumps or stretches it cannot take a thing along.
import { put, see, on } from './pose.js';
import { middle, rot } from './map.js';
const spin = (a, q) => { const s = Math.sin(a / 2), c = Math.cos(a / 2), [x, y, z, w] = q; return [c * x + s * z, c * y + s * w, c * z - s * x, c * w - s * y]; }, facing = q => { const [x, y, z, w] = q; return Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)); }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const about = (a, [x, y, z]) => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)], less = (a, b) => a.map((v, i) => v - b[i]), len = a => Math.hypot(...a);
const PITCH = q => { const [x, y, z, w] = q; return Math.asin(Math.max(-1, Math.min(1, 2 * (w * x - y * z)))); };
export class Room {
  constructor() { this.things = []; this.A = 0; this.path = [0, 0, 0]; this.jump = 0; this.was = null; this.k = .9; this.gone = 0; this.log = []; this.map = null; this.cost = 0; this.jobs = 0; this.me = null; this.group = {}; this.keys = []; }
  // Every camera picture. raw: what the tracker says. Returns how the phone is held, in our own directions.
  step(raw, status, now) {
    const w = this.was; if (w) { const d = less(raw.p, w.raw.p), dt = Math.max(.001, (now - w.now) / 1000), broke = (status === 'NORMAL') !== (w.status === 'NORMAL') || len(d) > Math.max(this.leap || .25, 6 * dt);
      if (broke) { const turned = wrap(facing(raw.q) - facing(w.raw.q)); if (Math.abs(facing(raw.q)) < .07 && Math.abs(turned) > .12 || Math.abs(turned) > Math.max(.8, 4 * dt)) this.A = wrap(this.A - turned); this.jump++; this.log.push(['jump', now]); }
      else { const m = about(this.A, d); this.path = this.path.map((v, i) => v + m[i]); this.gone += len(d); } }
    this.was = { raw, status, now }; this.q = spin(this.A, raw.q); return this.q;
  }
  // Where a thing is now, seen from the phone. sure: 1 just recognised .. 0 better not shown.
  at(t, path = this.path) { if (this.own(t) < .8 && this.via(t) > .02) return this.mapped(t, path); const m = less(path, t.path); return { a: t.a, t: t.t.map((v, i) => v - m[i] * (t.k || this.k)) }; }
  own(t) { return t.loose || t.jump !== this.jump ? 0 : Math.max(0, Math.min(1, 1.35 - (this.gone - t.gone) * .55)); } // from having been seen itself
  via(t) { return this.map?.[t.id] && this.me ? this.here() * (this.group[t.id] === this.group[this.me.by] ? 1 : .12) : 0; } // from the map, because it is known where you are
  here() { const m = this.me; return m ? Math.max(0, Math.min(1, 1.25 - (this.gone - m.gone) * .14 - (this.jump - m.jump) * .35)) : 0; }
  sure(t) { return Math.max(this.own(t), this.via(t), t.loose && !this.map && t.jump === this.jump ? Math.max(0, 1.35 - (this.gone - t.gone) * .55) : 0); }
  shown(t) { return Math.max(this.own(t), this.via(t)); }
  // ---- the map: where you are in the room, and so where everything else is
  where(path = this.path) { const m = this.me, d = less(path, m.path), r = rot(m.turn, d[0], d[2]); return { turn: m.turn, p: [m.p[0] + r[0] * this.k, m.p[1] + d[1] * this.k, m.p[2] + r[1] * this.k] }; }
  mapped(t, path) { const w = this.where(path), M = this.map[t.id], r = rot(-w.turn, M.c[0] - w.p[0], M.c[2] - w.p[2]), o = { a: wrap(M.a - w.turn), t: [r[0], M.c[1] - w.p[1], r[1]] }, e = middle(t, { a: o.a, t: [0, 0, 0] }); o.t = less(o.t, e); return o; }
  stand(t, o, stamp) { const M = this.map?.[t.id]; if (!M) return; const m = middle(t, o), old = this.here() > .3 && this.me.jump === stamp.jump ? this.where(stamp.path) : null, saw = wrap(M.a - o.a), turn = old ? wrap(old.turn + wrap(saw - old.turn) * (Math.abs(wrap(saw - old.turn)) > .5 ? 1 : .3)) : saw, r = rot(turn, m[0], m[2]); let p = [M.c[0] - r[0], M.c[1] - m[1], M.c[2] - r[1]]; if (old && len(less(p, old.p)) < 1) p = p.map((v, i) => old.p[i] + (v - old.p[i]) * .6); this.me = { turn, p, path: stamp.path, gone: stamp.gone, jump: stamp.jump, now: stamp.now, by: t.id }; }
  // Every good sighting is written down; the map is worked out from them.
  note(t, o, stamp, n = o.n) { if (!(n >= 18) || !t.quad) return; const f = [t.id, n, { a: o.a, t: o.t }], K = this.keys, l = K.at(-1); if (l && l.now === stamp.now) { if (!l.f.some(e => e[0] === t.id)) l.f.push(f); return; } // from the same spot the same thing is worth writing down once, in its best picture
    { const b = K.findLast(k => k.seg === stamp.jump && k.f.some(e => e[0] === t.id)); if (b && len(less(b.p, stamp.path)) < .12) { const e = b.f.find(e => e[0] === t.id); if (b.f.length === 1 && n > e[1] * 1.2 && Math.abs(wrap(b.f[0][2].a - o.a)) < .2) { e[1] = n; e[2] = f[2]; b.p = stamp.path; } return; } } const [x, y, z, w] = stamp.q; K.push({ now: stamp.now, t: stamp.now / 1000, seg: stamp.jump, p: stamp.path, gone: stamp.gone, look: Math.atan2(2 * (x * x + y * y) - 1, -2 * (x * z + w * y)), f: [f] });
    if (K.length > 130) { const many = {}; for (const k of K) for (const e of k.f) many[e[0]] = (many[e[0]] || 0) + 1; let best = 1, at = -1; for (let i = 0; i < K.length - 12; i++) { const v = Math.max(...K[i].f.map(e => 1 / many[e[0]])) + (K[i].f.length - 1) * .5 + (K[i].seg !== K[i - 1]?.seg && K[i].seg !== K[i + 1]?.seg ? 0 : -.01) + i * 1e-5; if (v < best) { best = v; at = i; } } if (at >= 0) K.splice(at, 1); } }
  forget(id) { for (const k of this.keys) k.f = k.f.filter(f => f[0] !== id); this.keys = this.keys.filter(k => k.f.length); if (this.map) delete this.map[id]; }
  job() { const ids = new Set(this.keys.flatMap(k => k.f.map(f => f[0]))); return this.keys.length < 2 ? null : { things: this.things.filter(t => t.quad && ids.has(t.id)).map(t => ({ id: t.id, w: t.w, h: t.h, top: !!t.top, tall: t.tall, fixed: !!t.fixed })), keys: this.keys, was: this.map && { things: this.map, cost: this.cost, again: ++this.jobs % 4 === 0 } }; }
  learn(m) { this.cost = m.cost; { // things that were seen without the tracker restarting in between are tied together well
      const G = {}, top = i => G[i] === i ? i : top(G[i]), last = {}; for (const k of this.keys) for (const f of k.f) { G[f[0]] ??= f[0]; const l = last[k.seg]; if (l) G[top(f[0])] = top(l); last[k.seg] = f[0]; } this.group = Object.fromEntries(Object.keys(G).map(i => [i, top(i)])); }
    this.map = Object.fromEntries(Object.entries(m.things).filter(([id]) => this.things.some(t => t.id === id))); const l = m.keys.at(-1), k = this.keys.findLast(k => k.t === l?.t); if (k && (!this.me || k.seg === this.jump)) this.me = { turn: m.segs[k.seg].turn, p: l.p, path: k.p, gone: k.gone, jump: k.seg, now: k.now, by: k.f[0][0] }; }
  // The map from last time. Its sightings still count, but how the phone moved since then is unknown.
  recall({ things, group, cost, keys }) { this.map = things; this.group = group || {}; this.cost = cost || 0; const T = keys.at(-1)?.t || 0; this.keys = keys.map(k => ({ ...k, seg: 'old ' + k.seg, t: k.t - T - 1000, now: -1e9, gone: -1e9 })); }
  // The map also knows how big things really are. From here on every size stays as it is.
  settle() { for (const t of this.things) { const M = this.map?.[t.id]; if (!M || t.fixed) continue; const s = Math.max(.5, Math.min(2.2, M.s)), by = v => v * s; t.unit = (t.unit || 1) * s; t.w *= s; t.h *= s; t.quad = t.quad.map(c => c.map(by)); t.t = t.t.map(by); t.trail = []; if (t.tall) t.tall *= s; if (t.gap) t.gap *= s; for (const k of this.keys) for (const f of k.f) if (f[0] === t.id) f[2] = { a: f[2].a, t: f[2].t.map(by) }; M.s = 1; t.fixed = true; t.show = null; } }
  exact(t) { return t.jump === this.jump && this.gone - t.gone < .35; } // good enough to judge what it looks like
  add(t, o, stamp) { Object.assign(t, { a: o.a, t: o.t, path: stamp.path, jump: stamp.jump, gone: stamp.gone, seen: stamp.now, trail: [{ t: o.t, path: stamp.path, jump: stamp.jump }], k: 0, ks: [], show: null, loose: false, born: stamp.now, unit: 1, fixed: false }); if (!this.things.includes(t)) this.things.push(t); this.forget(t.id); if (stamp.jump >= 0) this.note(t, o, stamp, 60); }
  stamp(now) { return { path: this.path, jump: this.jump, gone: this.gone, A: this.A, q: this.q, now }; }
  // What the picture taken at stamp showed: o = the place, n = how many corners agreed, of = out of how many.
  believe(t, o, stamp) {
    if (stamp.A !== this.A || stamp.jump !== this.jump) return false; const g = this.at(t, stamp.path), m = less(stamp.path, this.own(t) >= .8 || !(this.via(t) > .02) ? t.path : this.me.path), fresh = this.own(t) > .1 || this.via(t) > .3 && this.me.jump === stamp.jump, off = len(less(o.t, g.t)), far = len(o.t), turned = Math.abs(wrap(o.a - g.a)); if (far > 9 || far < .15) return false;
    const strong = o.n >= 26 || o.n >= 20 && o.n > o.of * .3, near = (fresh || this.via(t) > .3 || t.jump === stamp.jump) && turned < .3 && off < .18 + far * .15 + .5 * len(m); const wanted = !strong && this.want?.includes(t.id) && o.n >= 7 && o.wide > .05; /* the one thing the player was sent to: steady but weak sightings count too */ if (!strong && !wanted && !(near && o.n >= 9 && o.wide > .08)) { return false; }
    if (o.n >= (near ? 18 : 30)) this.note(t, o, stamp); // even one that is not believed yet: the map decides
    if (!near) { // Doors can look alike: never take the place of another thing, and without a jump a thing does not simply turn up somewhere else.
      const mid = (p, w) => { const m = put(p, t.top, w.w / 2 || 0, w.h / 2 || 0), l = len(m); return m.map(v => v / l); }, here = mid(o, t); for (const u of this.things) if (u !== t && u.top === t.top && u.jump === this.jump && this.shown(u) > .3) { const c = mid(this.at(u), u); if (here[0] * c[0] + here[1] * c[1] + here[2] * c[2] > .93) return false; }
      if ((fresh || wanted) && !(o.n >= 34 && off < 1.3 && turned < .45)) { const h = t.hint, same = h && stamp.now - h.now < 6000 && len(less(h.o.t, o.t)) < .5 && Math.abs(wrap(h.o.a - o.a)) < .25; t.hint = { o, n: same ? h.n + 1 : 1, now: stamp.now }; if (t.hint.n < (o.n >= 40 ? 2 : wanted ? 5 : 3)) return false; } } t.hint = null;
    if (strong) { for (const b of t.trail) { const d = less(stamp.path, b.path), l = len(d); if (b.jump !== stamp.jump || l < .12) continue; const e = less(b.t, o.t), k = (e[0] * d[0] + e[1] * d[1] + e[2] * d[2]) / l / l; if (k > .15 && k < 3) { t.ks.push(k); if (t.ks.length > 9) t.ks.shift(); const s = [...t.ks].sort((x, y) => x - y); t.k = this.k = s[s.length >> 1]; break; } } t.trail.push({ t: o.t, path: stamp.path, jump: stamp.jump }); if (t.trail.length > 6) t.trail.shift(); }
    // After a jump the first thing that is recognised puts the others back too.
    if (!this.map && !fresh && strong) { const d = wrap(o.a - g.a), e = less(o.t, about(-d, g.t)); for (const u of this.things) if (u !== t && u.jump !== this.jump && u.t && u.jump === t.jump) { const h = less(stamp.path, u.path), r = u.t.map((v, i) => v - h[i] * (u.k || this.k)); Object.assign(u, { a: wrap(u.a + d), t: about(-d, r).map((v, i) => v + e[i]), path: stamp.path, jump: stamp.jump, gone: stamp.gone - 1.2, trail: [], loose: true }); } }
    Object.assign(t, { a: o.a, t: o.t, path: stamp.path, jump: stamp.jump, gone: stamp.gone, seen: stamp.now, n: o.n, loose: false }); this.note(t, o, stamp); this.stand(t, o, stamp); return true;
  }
  // The place to draw: small corrections glide, so nothing twitches.
  draw(t, dt, now) { const g = this.at(t); if (!t.show || t.showJump !== this.jump && !this.map || len(less(t.show.t, g.t)) > .5) t.show = { a: g.a, t: g.t, last: this.path }; else { const m = less(this.path, t.show.last), p = t.show.t.map((v, i) => v - m[i] * (t.k || this.k)), k = Math.min(1, dt * 9); t.show = { a: t.show.a + wrap(g.a - t.show.a) * k, t: p.map((v, i) => v + (g.t[i] - v) * k), last: this.path }; } t.showJump = this.jump; return t.show; }
}
// Which way to try turning a lost bed: small drifts first and often, the far ways now and then.
export const turnOf = n => { const m = n % 7, f = (n / 7 | 0) * 2 + m - 5; return .3 * (m < 5 ? [0, 1, -1, 2, -2][m] : (f % 16 >> 1) * (f % 2 ? 1 : -1) + (f % 2 ? 3 : -3)); };
// The worker's side: remembers the views and answers "what is in this picture?"
export const pack = (o, top, t, v) => put(o, top, t, v);
export { see, on, wrap };
