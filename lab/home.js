// Keeps the room still. The walking tracker sometimes loses its place and starts counting from somewhere else, with another scale.
// Nothing in the room is ever moved for that: we work out where the phone really is, by recognising the bed, and correct the phone's place instead.
const turnY = (a, x, z) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];
const spin = (a, q) => { const s = Math.sin(a / 2), c = Math.cos(a / 2), [x, y, z, w] = q; return [c * x + s * z, c * y + s * w, c * z - s * x, c * w - s * y]; };
const facing = q => { const [x, y, z, w] = q; return Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)); }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const angle = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])));
// The tracker counts height from the bed itself, so our height over the bed against its height gives the length of its metre.
const metre = (high, raw) => raw.p[1] > .15 ? Math.max(.5, Math.min(2, high / raw.p[1])) : null;
export class Home {
  constructor(ask) { this.ask = ask; this.reset(); } // ask(message) sends work to place.js; its answers come back through answer()
  reset() { this.f = { a: 0, k: 1, t: [0, 0, 0] }; this.on = false; this.lost = false; this.was = null; this.maybe = null; this.id = (this.id || 0) + 1; this.busy = false; this.tried = 0; this.log = []; }
  put({ p, q }, f = this.f) { const [x, z] = turnY(f.a, p[0] * f.k, p[2] * f.k); return { p: [x + f.t[0], p[1] * f.k + f.t[1], z + f.t[2]], q: spin(f.a, q) }; }
  start(x, z, plane) { this.on = true; this.lost = false; this.plane = plane; this.mid = [x, z]; this.views = []; this.ever = false; this.solid = true; this.weak = this.checks = 0; this.ready = false; this.next = 0; this.id++; this.busy = false; this.ask({ do: 'start', x, z, plane }); }
  // raw: what the tracker says. Returns where the phone is in our room.
  step(raw, { status, now, picture, tan, hidden }) {
    const w = this.was, dt = w ? Math.max(.001, (now - w.now) / 1000) : 1; let out = this.put(raw);
    if (this.on && w) {
      const jump = Math.hypot(...raw.p.map((v, i) => v - w.raw.p[i])), broke = (w.status === 'NORMAL') !== (status === 'NORMAL') || jump > Math.max(this.leap || .25, 6 * dt);
      if (broke) { // carry on from where it was a moment ago, until the bed is recognised
        if (status === 'NORMAL' && Math.abs(facing(raw.q)) < .07) this.f = { ...this.f, a: facing(w.out.q) }; // it starts again facing "ahead"
        const k = metre(w.out.p[1] - this.plane, raw); this.f = { ...this.f, k: k || this.f.k, t: [0, 0, 0] }; const o = this.put(raw); this.f.t = w.out.p.map((v, i) => v - o.p[i]); if (!this.lost) { this.views = []; this.ever = this.lost = true; this.top = 0; this.solid = false; this.misses = 0; this.doubt = 0; this.from = w.out; this.since = now; this.sureAt = [w.out.p[0], w.out.p[2]]; } this.maybe = null; this.id++; this.busy = false; this.next = now + 120; this.log.push(['lost', now]); out = this.put(raw);
      } else if (this.lost && Math.hypot(out.p[0] - w.out.p[0], out.p[2] - w.out.p[2]) > 3 * dt + .05) { this.f.t = this.f.t.map((v, i) => v + w.out.p[i] - out.p[i]); out = this.put(raw); }
    }
    if (this.goal) { const k = Math.min(1, dt * 4), g = this.goal, f = this.f = { ...this.f }; f.a += wrap(g.a - f.a) * k; f.k += (g.k - f.k) * k; f.t = f.t.map((v, i) => v + (g.t[i] - v) * k); if (k === 1 || now > this.goalEnd) this.goal = null; out = this.put(raw); }
    if (this.on && picture && !this.busy && now >= this.next) {
      const still = w && angle(w.raw.q, raw.q) / dt < .9, high = out.p[1] - this.plane;
      if (this.lost && now - this.since > (this.top < .36 ? 8000 : 45000) && status === 'NORMAL') { this.lost = false; this.log.push(['kept', now]); } // a plain sheet, perhaps: carry on, but keep checking
      // Lost: first the quick question, is it still where we left it? Then wider and wider.
      if (this.lost && this.ready) { if (still || now - this.tried > 700) { this.tried = now; this.busy = true; const quick = this.misses < 2; this.sent = { raw, quick }; this.sentF = this.f; this.ask({ do: 'find', id: this.id, image: picture(), q: out.q, tan, high: Math.max(.35, Math.min(1.5, high)), guess: { x: this.sureAt[0], z: this.sureAt[1] }, wide: quick ? (this.misses++, { quick, prior: { x: out.p[0], z: out.p[2] } }) : this.misses++ % 5 !== 4 ? { tall: .32, reach: 1, turn: .6, prior: { x: out.p[0], z: out.p[2] } } : { tall: .32, reach: 1.5, turn: 3.14, cx: this.mid[0], cz: this.mid[1], prior: { x: out.p[0], z: out.p[2] } } }); } }
      else if (this.lost) { if (now - this.since > 1500 && status === 'NORMAL') { this.lost = false; this.log.push(['kept', now]); } }
      else if (still && (!hidden || !this.solid)) { // solid: the bed agrees with where we think we are. Only then is anything learnt; until then keep checking, now and then all round
        const shaky = this.ever && status !== 'NORMAL'; this.count = (this.count || 0) + 1; this.busy = true; // shaky: the tracker is still settling and slides about, so the bed is asked every time
        if (this.ready && (shaky || !this.solid || this.count % (this.ever ? 2 : 5) === 0 && status === 'NORMAL')) { const round = !this.solid && this.checks++ % 2 === 1; this.sent = { raw, round }; this.sentF = this.f; this.ask({ do: 'find', id: this.id, image: picture(), q: out.q, tan, high: round ? Math.max(.5, Math.min(1.3, high)) : high, guess: { x: out.p[0], z: out.p[2] }, wide: round ? { tall: .32, reach: 1.5, turn: 3.14, cx: this.mid[0], cz: this.mid[1] } : { tall: .16, reach: .3, turn: .1 } }); }
        else this.ask({ do: 'learn', id: this.id, image: picture(), q: out.q, p: out.p, tan, keep: this.ever }); this.next = now + (shaky ? 120 : 450);
      }
    }
    // Shown or not? Stay visible while the place is plausible; hide only when the bed says we are wrong, or after going far without seeing it.
    if (!this.solid && this.from) { const far = Math.hypot(...out.p.map((v, i) => v - this.from.p[i])) > .7 || angle(out.q, this.from.q) > 1.2; this.hide = this.doubt > 2 || far && now - this.since > 1200; } else this.hide = false;
    this.was = { raw, out, status, now }; return out;
  }
  answer(m) {
    if (m.ready != null) this.ready = m.ready; if (m.id !== this.id) return; this.busy = false; if (m.did !== 'find') return; if (m.dark) { this.misses = 0; this.next = this.was.now + 80; return; } const r = m.found, { raw, round, quick } = this.sent; this.last = r; if (!r) return; this.top = Math.max(this.top || 0, r.sure);
    const good = r.sure > .62 && r.sure - r.next > .2, now = this.was.now, local = !this.lost && !round, base = this.sentF;
    const n = r.near; if (this.lost) { // it still fits where we left it: that is where it is
      const same = r.here > (quick ? .5 : .42) && r.here > (n ? n.sure : 0) - .12 && r.here > r.sure - .14; // good enough exactly where it was: do not move it at all
      if (same) { const at = this.put(raw); this.views = [{ raw, at: at.p, a: base.a, k: metre(at.p[1] - this.plane, raw), w: r.here * r.here }]; this.goal = null; this.lost = false; this.solid = r.here > .5; this.weak = this.doubt = 0; this.maybe = null; this.next = now; this.log.push(['stayed', now, r.here]); return; }
      if (n && n.sure > (quick ? .56 : .5) && n.sure > r.sure - .07) { this.views = [{ raw, at: [n.x, this.plane + n.high, n.z], a: wrap(base.a + n.turn), k: metre(n.high, raw), w: n.sure * n.sure }]; this.goal = this.fit(this.views); this.goalEnd = now + 1500; this.lost = false; this.solid = n.sure > .6; this.weak = this.doubt = 0; this.maybe = null; this.next = now; this.log.push(['stayed', now, n.sure]); return; }
      if (quick) return; this.doubt = r.sure > .5 && (!n || n.sure < r.sure - .15) ? this.doubt + 1 : Math.max(0, this.doubt - 1);
    }
    const view = { raw, at: [r.x, this.plane + r.high, r.z], a: wrap(base.a + r.turn), k: metre(r.high, raw), w: r.sure * r.sure };
    if (local) {
      if (r.sure > .55) { this.solid = true; this.weak = 0; } else if (r.sure < .4 && ++this.weak > 3) this.solid = false;
      if (!this.ever || r.sure < .46 || r.high < .45) return;
      if (this.was.status !== 'NORMAL') { if (r.sure > .6 && r.here < r.sure - .08) { this.views = [view]; this.goal = this.fit(this.views); this.goalEnd = now + 700; this.log.push(['held', now, r.sure]); } return; } this.views.push(view); if (this.views.length > 14) this.views.splice(1, 1);
      const f = this.fit(this.views), was = this.put(this.was.raw), to = this.put(this.was.raw, f), off = Math.hypot(...to.p.map((v, i) => v - was.p[i])); if (off > .012 && off < .5) { this.goal = f; this.goalEnd = now + 1500; this.log.push(['nudged', now, +off.toFixed(3)]); } return;
    }
    if (r.sure < .54 || r.sure - r.next < .06) return; const old = this.put(raw, base); if (round && !this.lost && Math.hypot(r.x - old.p[0], r.z - old.p[2]) < .3 && Math.abs(r.turn) < .3) return;
    let views = [view]; if (!good) { // not certain: a clearly different view must agree
      const list = this.maybe ||= [], f = this.fit([view]), here = this.put(this.was.raw, f), same = list.filter(o => { const p = this.put(this.was.raw, this.fit([o])), moved = Math.hypot(...o.raw.p.map((v, i) => v - raw.p[i])) > .2 || angle(o.raw.q, raw.q) > .3; return moved && Math.hypot(...p.p.map((v, i) => v - here.p[i])) < .25 && Math.abs(wrap(o.a - f.a)) < .16; });
      list.push(view); if (list.length > 10) list.shift(); if (!same.length) return; views = [...same, view];
    }
    this.views = views; this.f = this.fit(views); this.goal = null; this.lost = false; this.solid = good; this.weak = 0; this.maybe = null; this.next = now; this.was.out = this.put(this.was.raw); this.log.push(['found', now, r.sure]);
  }
  // One turn, scale and shift that explain all the recognised views together. After a loss the tracker's metre can be a third longer or shorter.
  fit(views) {
    const go = V => { const W = V.reduce((s, v) => s + v.w, 0); let sn = 0, cs = 0, lk = 0, nk = 0; for (const v of V) { sn += v.w * Math.sin(v.a); cs += v.w * Math.cos(v.a); if (v.k) { lk += v.w * Math.log(v.k); nk += v.w; } } const a = Math.atan2(sn, cs), k0 = nk ? Math.exp(lk / nk) : 1;
      const R = V.map(v => { const [x, z] = turnY(a, v.raw.p[0], v.raw.p[2]); return [x, v.raw.p[1], z]; }), mr = [0, 1, 2].map(i => V.reduce((s, v, n) => s + v.w * R[n][i], 0) / W), mo = [0, 1, 2].map(i => V.reduce((s, v) => s + v.w * v.at[i], 0) / W); let up = .03 * k0, dn = .03;
      V.forEach((v, n) => { for (let i = 0; i < 3; i++) { up += v.w * (R[n][i] - mr[i]) * (v.at[i] - mo[i]); dn += v.w * (R[n][i] - mr[i]) ** 2; } }); const k = Math.max(.5, Math.min(2, up / dn)); return { a, k, t: mo.map((v, i) => v - k * mr[i]) }; };
    let f = go(views); if (views.length > 3) { const off = v => Math.hypot(...this.put(v.raw, f).p.map((p, i) => p - v.at[i])), all = views.map(off), mid = [...all].sort((a, b) => a - b)[views.length >> 1], keep = views.filter((_, i) => all[i] <= Math.max(.06, mid * 2)); if (keep.length > 1) f = go(keep); } return f;
  }
}
