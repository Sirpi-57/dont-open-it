// One hand holding real-sized things: reach, close, turn, open, drop, and aim.
import * as THREE from 'three';
import * as Hand from './hand.js';
import * as Arm from './arm.js';
import { V, view, tell, onScreen, handShadow, handPicture, tangents } from './view.js';
const avg = (p, l) => l.reduce((s, i) => s.add(p[i]), V()).multiplyScalar(1 / l.length), ease = (a, b, dt, s) => a + (b - a) * (1 - Math.exp(-dt * s));
export const hand = { seen: false, last: -1e9, grip: 0, ms: 0, cutMs: 0, found: 0, looked: 0, loose: 0, holdAt: -1e9 };
let f = {}, prev = 0, votes = 0, flip = 0, openAt = -1e9, blank = true;
const fresh = () => { f = { xy: new Hand.Steady(3, 1.6), z: new Hand.Steady(0.9, 5), q: null, tip: new Hand.Steady(3.5, 30) }; };
fresh();

// Look for the hand in this picture, cut it out, and work out how it is held.
export function look(image, now) {
  if (!image) return; const dt = Math.min(.2, Math.max(.008, (now - prev) / 1000)); prev = now; const t0 = performance.now(), held = now - hand.holdAt < 250, gun = held && hand.hold === 'Pistol', arm = held && Arm.knows() ? Arm.find(image, now) : null; let r = Hand.find(image, now, !!arm); const t1 = performance.now(); hand.ms += (t1 - t0 - hand.ms) * .1; hand.looked++; hand.new = false;
  hand.tan = tangents(); const W = image.width, H = image.height; hand.arm = !!arm;
  if (r) { const m = [0, 5, 9, 13, 17].reduce((s, i) => [s[0] + r.lm[i].x * W / 5, s[1] + r.lm[i].y * H / 5], [0, 0]); if (arm && Math.hypot(m[0] - arm.x, m[1] - arm.y) > arm.wide * 2.2) r = null; /* it took something else for a hand */ else if (r.sure > .6 && ++teach % 4 === 1) Arm.learn(image, r.lm); }
  const s = r && Hand.solve(r.lm, r.wl, hand.tan), open = s && Hand.grip(s.w).all; if (s) hand.loose = arm && Math.min(reach(arm, r.lm[12], W, H) - .2, reach(arm, r.lm[16], W, H)) < .6 ? 0 /* a real open hand reaches forward; a fist read wrongly does not */ : open < (hand.back ? .22 : .45) ? hand.loose + dt : open > (hand.back ? .35 : .55) ? 0 : hand.loose; else if (arm) hand.loose = 0;
  if (arm && (gun ? hand.loose < .25 : !s)) { follow(arm, s, image, now, dt, gun, open); hand.cutMs += (performance.now() - t1 - hand.cutMs) * .1; if (!s) return; }
  if (!s) { if (now - hand.last > 200 && !blank) { handPicture(null, image.width, image.height); blank = true; } if (now - hand.last > 260) { hand.seen = false; fresh(); } return; }
  if (!hand.seen && now - hand.last > 1500) { Hand.forget(); votes = 0; } hand.found++; hand.new = true; const g = Hand.grip(s.w), clear = (r.sure > .85 ? 1 : .3) * (g.all < .5 ? 1 : .2); votes = Math.max(-14, Math.min(14, votes + (r.left ? clear : -clear))); /* which hand: learnt from clear, open views */ const { along, out } = Hand.palm(s.w, votes > 0), turn = Hand.turn(r.lm, image.width / image.height) * (votes > 0 ? -1 : 1); if (hand.back == null || !hand.seen) hand.back = turn > 0; else { const b = turn > (hand.back ? -.2 : .2); flip = b !== hand.back ? flip + dt : 0; if (flip > .07) { hand.back = b; flip = 0; } } const [tx, ty] = hand.tan, odd = Math.abs(turn) > .35 && out[2] * (turn > 0 ? 1 : -1) > .1; // the bones disagree with what the picture shows: keep the last good turn
  const far = arm && gun && hand.loose < .25 ? hand.far : f.d =  Math.exp(f.z.step([Math.log(-s.at[2])], dt)[0]), depth = s.w.map(p => Math.max(.1, far - p[2]));
  const byArm = arm && gun && hand.loose < .25; if (!byArm) { const c = Hand.cut(image.data, W, H, r.lm, depth); handPicture(c, W, H); blank = false; } hand.cutMs += (performance.now() - t1 - hand.cutMs) * .1;
  const pts = r.lm.map((p, i) => V((2 * p.x - 1) * tx * depth[i], (1 - 2 * p.y) * ty * depth[i], -depth[i])), A = V(...along), O = V(...out), T = pts[5].clone().sub(pts[17]); T.addScaledVector(A, -T.dot(A)).addScaledVector(O, -T.dot(O)); const X = O.clone().cross(A).multiplyScalar(T.dot(O.clone().cross(A)) < 0 ? -1 : 1).normalize();
  const mirror = Math.sign(X.clone().cross(A).dot(O)) || 1, q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X.clone().multiplyScalar(mirror), A, O)); // x: towards the thumb (or away on the other hand), y: along the fingers, z: out of the palm
  if (!f.q) f.q = q.clone(); else if (!odd) { const a = f.q.angleTo(q); f.q.slerp(q, 1 - Math.exp(-dt * (5 + a * 34))); }
  const fist = avg(pts, [5, 9, 13, 8, 12, 16]), flat = avg(pts, [0, 5, 9, 13, 17]); hand.grip = hand.seen ? ease(hand.grip, g.all, dt, 22) : g.all; if (hand.grip < .42) openAt = now;
  if (byArm) { Object.assign(hand, { k: 1, q: f.q, mirror, pinch: g.pinch, openAt, pts, sure: r.sure }); return; }
  if (arm) { const u = arm.ux, v = arm.uy, m = [0, 5, 9, 13, 17].reduce((q, i) => [q[0] + r.lm[i].x * W / 5, q[1] + r.lm[i].y * H / 5], [-arm.x, -arm.y]); hand.beside = [(m[0] * u + m[1] * v) / arm.wide, (m[1] * u - m[0] * v) / arm.wide]; }
  const k = THREE.MathUtils.smoothstep(hand.grip, .35, .65), mid = flat.lerp(fist, k), [sx, sy] = f.xy.step([mid.x / -mid.z * 10, mid.y / -mid.z * 10], dt), md = -mid.z; Object.assign(hand, { seen: true, last: now, at: V(sx / 10 * md, sy / 10 * md, -md), k, q: f.q, mirror, far, pinch: g.pinch, openAt, pts, sure: r.sure });
  const [ux, uy] = f.tip.step([r.lm[8].x, r.lm[8].y], dt), fit = view.fit; hand.tip = { x: (ux - .5) / fit.x + .5, y: (uy - .5) / fit.y + .5 }; const w = hand.at.clone().applyMatrix4(view.camera.matrixWorld), o = onScreen(w); hand.x = o.x; hand.y = o.y;
}

// The fist cannot be read, but the arm can: the fist is at its end. How big the arm looks tells how far it is.
let teach = 0;
const reach = (A, p, W, H) => ((p.x * W - A.x) * A.ux + (p.y * H - A.y) * A.uy) / A.wide; // how far past the fist, in hand widths
function follow(A, s, image, now, dt, gun, open) {
  const W = image.width, H = image.height, [tx, ty] = hand.tan, usual = .06 * W / 2 / tx; if (s) { const v = Math.max(usual * .75, Math.min(usual * 1.35, -s.at[2] * A.wide)); hand.span = hand.span ? hand.span + (v - hand.span) * .03 : usual; }
  hand.wide = now - hand.last < 400 && hand.wide ? hand.wide + (A.wide - hand.wide) * (1 - Math.exp(-dt * 3)) : A.wide; // slowly: what you hold must not pulse in size
  const far = f.d = ease(f.d || hand.far || .55, Math.max(.3, Math.min(.72, .58 * ((hand.span || usual) / hand.wide / .58) ** .6)), dt, 6), b = !gun && hand.beside || [0, 0], x = A.x + (A.ux * b[0] - A.uy * b[1]) * A.wide, y = A.y + (A.uy * b[0] + A.ux * b[1]) * A.wide, [sx, sy] = f.xy.step([(2 * x / W - 1) * tx * 10, (1 - 2 * y / H) * ty * 10], dt);
  handPicture(Arm.cut(A, far), W, H); blank = false; if (!s) hand.grip = ease(hand.grip, Math.max(hand.grip, .85), dt, 12); Object.assign(hand, { seen: true, last: now, far, at: V(sx / 10 * far, sy / 10 * far, -far) }); f.q ||= hand.q || new THREE.Quaternion(); hand.q ||= f.q; hand.mirror ||= 1;
  const o = onScreen(hand.at.clone().applyMatrix4(view.camera.matrixWorld)); hand.x = o.x; hand.y = o.y;
}

// How each thing sits: which way its own axes point, in the hand's directions [thumb, fingers, out of palm]. First pair for a closed fist, second for an open palm. `at` is the part you hold.
const SIT = {
  Key: { shut: { y: 'o', z: 't' }, flat: { y: 'o', z: 'a' }, at: [0, 0, -.046], lie: .006 }, Photo: { shut: { y: 'o', z: '-t' }, flat: { y: 'o', z: '-a' }, at: [0, 0, .056], lie: .004 },
  Doll: { shut: { y: 't', z: 'o' }, flat: { y: 'a', z: 'o' }, at: [0, .062, 0], mid: [0, .085, 0], lie: .045 }, Pistol: { shut: { y: 't', z: '-a' }, flat: { x: 'o', z: '-a' }, at: [0, -.026, .062], mid: [0, 0, -.03], lie: .018 },
};
function turned(map) { const M = hand.mirror, dirs = { t: V(M, 0, 0), a: V(0, 1, 0), o: V(0, 0, 1) }, get = k => { const v = dirs[k.slice(-1)].clone(); return k[0] === '-' ? v.negate() : v; }, b = {}; for (const k in map) b[k] = get(map[k]); if (!b.x) b.x = b.y.clone().cross(b.z); if (!b.y) b.y = b.z.clone().cross(b.x); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(b.x, b.y, b.z)); }

// Where the pistol points, on the screen, and how close to a target counts (parts of the screen's height).
export const AIM = .12; export const aimSpot = () => ({ x: hand.x, y: hand.y - .2 });
// You just let something go: nothing can be picked up until the hand has moved away from there (or rested for a while).
function resting() { const l = hand.let; if (!l) return false; const t = performance.now() - l.t; if (t > 3000 || t > 500 && hand.seen && Math.hypot((hand.x - l.x) * innerWidth / innerHeight, hand.y - l.y) > .2) hand.let = null; return !!hand.let; }
export class Thing {
  constructor(o, name = o.name) { this.o = o; this.name = name; this.state = 'lying'; this.front = 0; this.blend = 1; this.kick = 0; this.lit = 0; }
  put(p, yaw = 0) { this.o.position.copy(p); this.o.rotation.set(0, yaw, 0); if (this.name === 'Pistol') { this.o.rotation.set(0, yaw, Math.PI / 2, 'YXZ'); this.o.position.y += .022; } if (this.name === 'Doll') { this.o.rotation.set(-Math.PI / 2, 0, yaw, 'YXZ'); this.o.rotation.set(-Math.PI / 2, yaw, 0, 'YXZ'); this.o.position.y += .05; } this.floor = p.y; this.home = { p: this.o.position.clone(), q: this.o.quaternion.clone() }; this.o.visible = true; this.state = 'lying'; tell(this.o, { held: 0, lit: 0 }); }
  middle() { return this.o.localToWorld(this.o.userData.mid.clone()); }
  // Is the hand over it, near enough to pick up?
  near() { if (resting() || hand.pick && hand.pick !== this) return false; return this.gap() < 1; }
  // 0 = the hand is right on it, 1 = just in reach.
  gap() { if (!hand.seen) return 9; const p = this.middle(), s = onScreen(p), d = p.distanceTo(view.camera.getWorldPosition(V())); return s.front && d < 1.35 ? Math.hypot((s.x - hand.x) * innerWidth / innerHeight, s.y - hand.y) / (.13 + .5 * this.o.userData.r / d) : 9; }
  step(now, dt, target) {
    const { o } = this, sit = SIT[this.name], cam = view.camera; let event = '';
    if (this.state === 'lying') {
      const near = this.near(); this.lit = ease(this.lit, near ? .8 + .2 * Math.sin(now / 160) : 0, dt, 10); tell(o, { lit: this.lit }); this.reach = near;
      const M = this.min ||= []; if (near && hand.new && hand.far < .8) M.push([now, hand.grip, hand.pinch]); while (M[0] && now - M[0][0] > 1300) M.shift(); // closing over it counts, as a fist or as a pinch; a hand that was already closed does not
      const shut = near && hand.new && M.length > 3 && (hand.grip > .5 && hand.grip - Math.min(...M.map(m => m[1])) > .17 || hand.pinch < .036 && Math.max(...M.map(m => m[2])) - hand.pinch > .02); if (!near) M.length = 0; if (shut) { M.length = 0; this.state = 'held'; this.blend = 0; this.from = { p: o.position.clone().applyMatrix4(cam.matrixWorldInverse), q: cam.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(o.quaternion) }; this.since = now; this.down = 0; tell(o, { held: 1, lit: 0 }); this.front = 0; event = 'grab'; }
    }
    if (this.state === 'held') { hand.hold = this.name; hand.holdAt = now;
      if (!hand.seen) { if (now - hand.last > (Arm.knows() ? 350 : 900)) o.visible = false; if (now - hand.last > 6000) { o.visible = true; this.fall(); event = 'lost'; } return event; } o.visible = true; // it leaves the picture with your hand and comes back with it
      const k = this.k = this.name === 'Pistol' ? (this.shutness = ease(this.shutness ?? 1, hand.loose > .25 ? 0 : 1, dt, 14)) : hand.k, q = hand.q.clone().multiply(turned(sit.flat).slerp(turned(sit.shut), k)), palmUp = V(0, 0, 1).applyQuaternion(hand.q), size = o.scale.x;
      if (this.name === 'Pistol' && k > .5) { // it points where you look over your fist: the spot a little above the hand
        const from = hand.at, far = target ? target.clone().applyMatrix4(cam.matrixWorldInverse) : null, spot = aimSpot(), d = far ? -far.z : 1.4, e = cam.projectionMatrixInverse.elements, to = V((spot.x * 2 - 1) * e[0] * d, (1 - spot.y * 2) * e[5] * d, -d); this.off = 9;
        if (far) { const o = onScreen(target); this.off = Math.hypot((o.x - spot.x) * innerWidth / innerHeight, o.y - spot.y); to.lerp(far, THREE.MathUtils.smoothstep(AIM + .06 - this.off, 0, .08)); }
        this.to = to.clone().applyMatrix4(cam.matrixWorld); const way = to.sub(from).normalize(); way.addScaledVector(V(0, 1, 0), this.kick * .5).normalize(); const tilt = V(0, 1, 0).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion()).invert()); q.setFromRotationMatrix(new THREE.Matrix4().lookAt(V(), way, tilt.lerp(V(0, 1, 0), .5))); }
      const grab = V(...(sit.mid || [0, 0, 0])).lerp(V(...sit.at), k).applyQuaternion(q), at = hand.at.clone().addScaledVector(palmUp, (1 - k) * sit.lie).sub(grab); at.z += this.kick * .04; this.kick *= Math.exp(-dt * 8);
      this.blend = Math.min(1, this.blend + dt / .22); const e = 1 - (1 - this.blend) ** 3; if (e < 1) { at.lerpVectors(this.from.p, at, e); q.slerpQuaternions(this.from.q, q, e); }
      if (!this.soft) this.soft = q.clone(); this.soft.slerp(q, 1 - Math.exp(-dt * 26)); o.quaternion.copy(cam.getWorldQuaternion(new THREE.Quaternion())).multiply(e < 1 ? q : this.soft); o.position.copy(at).applyMatrix4(cam.matrixWorld);
      // which part of your hand is in front of it: nothing on an open palm, the curled fingers in a fist, the whole hand from behind
      const want = this.name === 'Pistol' && k > .5 ? 2 : hand.back ? 2 : k > (this.front > .5 ? .4 : .6) ? 1 : 0; this.front = ease(this.front, want, dt, 30); tell(o, { front: this.front });
      const m = onScreen(this.middle()), fit = view.fit; handShadow((m.x - .5) * fit.x + .5, (.5 - m.y) * fit.y + .5, .05 / hand.far * .5, .42 * (k < .5 && palmUp.z > 0 ? 1 : .5));
      const world = palmUp.clone().applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion())); const gun = this.name === 'Pistol', open = (gun ? hand.loose > .25 && hand.grip < .24 : hand.grip < .38) && hand.pinch > .045, low = this.o.position.y - this.floor < .1; if (hand.grip > .6) this.shut = now; this.down = open && (hand.back || world.y < -.1 || low && now - (this.shut || 0) < 900) ? this.down + dt * (gun || !hand.back ? .5 : 1) : 0; if (this.down > .16 && now - this.since > 500) { this.fall(); for (const t of this.others || [this]) t.min = []; hand.let = { x: hand.x, y: hand.y, t: performance.now() }; event = 'drop'; }
    }
    if (this.state === 'falling') { this.v += 9.8 * dt; o.position.y -= this.v * dt; o.quaternion.slerp(this.home.q, 1 - Math.exp(-dt * 9)); if (o.position.y <= this.home.p.y) { o.position.y = this.home.p.y; o.quaternion.copy(this.home.q); this.state = 'lying'; event = 'land'; } }
    return event;
  }
  fall() { handShadow(0, 0, 1, 0); const o = this.o, cam = view.camera.getWorldPosition(V()), d = o.position.clone().sub(this.home.p); d.y = 0; if (o.position.y < this.home.p.y || d.length() > .7 || (this.others || []).some(t => t !== this && t.state !== 'gone' && Math.hypot(t.o.position.x - o.position.x, t.o.position.z - o.position.z) < .15) || cam.distanceTo(o.position) > 1.2) { o.position.x = this.home.p.x; o.position.z = this.home.p.z; o.position.y = Math.max(o.position.y, this.home.p.y + .1); } this.state = 'falling'; this.v = 0; this.soft = null; o.visible = true; tell(o, { held: 0, lit: 0 }); }
  hide() { this.o.visible = false; this.state = 'gone'; handShadow(0, 0, 1, 0); }
}
