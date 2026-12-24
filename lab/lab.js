// The test page: one skill at a time. You say Good or Not good for each.
import * as THREE from 'three';
import * as Eye from './eye.js';
import * as Hand from './hand.js';
import * as View from './view.js';
import { hand, look, Thing, AIM, aimSpot } from './hold.js';
import { Home } from './home.js';
import * as snd from '../house/sound.js';
const { eye } = Eye, { V, view } = View, $ = id => document.getElementById(id), sleep = s => new Promise(r => setTimeout(r, s * 1000));
export const S = { step: '', marks: {}, plane: .5, spot: V(0, .5, -.7), yaw: 0, tick: null };
let last = 0, frames = 0, fpsAt = 0, letters;
const say = (h, t = '') => { $('head').textContent = h; $('text').textContent = t; };
const ask = list => new Promise(ok => { $('row').replaceChildren(...list.map((n, i) => { const b = document.createElement('button'); b.textContent = n; if (i) b.className = 'alt'; b.onclick = () => { $('row').replaceChildren(); ok(i); }; return b; })); });
function frame({ image, texture, map, now }) {
  const dt = Math.min(.1, (now - last) / 1000 || .016); last = now; frames++; if (now - fpsAt > 1000) { eye.fps = Math.round(frames * 1000 / (now - fpsAt)); frames = 0; fpsAt = now; $('stats').textContent = stats(); }
  if (image) { View.matchLight(image); S.image = image; } S.fresh = image; settle(); View.picture({ map, texture }, eye.w || image?.width || 1, eye.h || image?.height || 1); if (S.hands) look(image, now); const d = V(0, 0, -1).applyQuaternion(view.camera.quaternion); S.yaw = Math.atan2(d.x, -d.z) * 57.3; if (snd.turn && S.sound) snd.turn(S.yaw);
  if (!search(now)) S.tick?.(dt, now); point();
}
// The room stands still; when the tracker loses its place, home.js works out where the phone really is (see there).
let helper, first; const work = m => { if (m.do === 'start') first = m; if (helper === undefined) { try { helper = new Worker(new URL('./place-worker.js', import.meta.url), { type: 'module' }); helper.onmessage = e => home.answer(e.data); helper.onerror = () => { if (!helper) return; helper = null; home.busy = false; home.alone = true; if (first) work(first); }; } catch { helper = null; } } if (helper) helper.postMessage(m); else import('./place.js').then(P => setTimeout(() => home.answer(P.handle(m)), 0)); };
export const home = new Home(work);
const bedAt = () => { const ys = [[.5, .5], [.4, .6], [.6, .6], [.5, .7], [.5, .4]].map(([x, y]) => Eye.hit(x, y)).filter(Boolean).map(h => h.map(p => p[1]).sort((a, b) => b - a)[0]).sort((a, b) => a - b); return ys.length > 2 ? ys[ys.length >> 1] : null; };
function settle() {
  if (eye.mode !== 'walk') return; const cam = view.camera, im = S.fresh, P = cam.projectionMatrix.elements, tall = im ? im.width / im.height : .75, high = P[5] / P[0] < tall, ty = high ? 1 / P[5] : 1 / P[0] / tall;
  eye.raw = { p: cam.position.toArray(), q: cam.quaternion.toArray() }; const o = home.step(eye.raw, { status: eye.tracking, now: performance.now(), picture: im && (() => ({ width: im.width, height: im.height, data: im.data })), tan: [ty * tall, ty], hidden: hand.seen, bed: eye.tracking === 'NORMAL' ? bedAt : null });
  cam.position.fromArray(o.p); cam.quaternion.fromArray(o.q); cam.updateMatrixWorld(true);
}
// The things are there but not in the picture: a small arrow shows which way to look.
function point() { const A = S.arrow ||= (() => { const e = document.createElement('div'); e.textContent = '\u27a4'; e.setAttribute('aria-hidden', 'true'); e.style.cssText = 'position:absolute;font-size:34px;line-height:34px;width:34px;text-align:center;margin:-17px;color:#ffb347;text-shadow:0 0 10px #000,0 1px 3px #000;pointer-events:none;display:none'; document.body.append(e); return e; })();
  let d = null; if (S.placed && !away && /stay|board|grab|gun/.test(S.step)) { const p = S.spot.clone().applyMatrix4(view.camera.matrixWorldInverse), o = View.onScreen(S.spot); if (p.z > -.05 || o.x < -.04 || o.x > 1.04 || o.y < -.04 || o.y > 1.04) d = p.z > -.05 ? [p.x || .01, -p.y - .5] : [(o.x - .5) * innerWidth, (o.y - .5) * innerHeight]; }
  A.style.display = d ? 'block' : 'none'; if (d) { const w = innerWidth / 2 - 34, h = innerHeight / 2 - 90, k = Math.min(w / Math.abs(d[0] || 1e-6), h / Math.abs(d[1] || 1e-6)); A.style.left = innerWidth / 2 + d[0] * k + 'px'; A.style.top = innerHeight * .44 + d[1] * k * .8 + 'px'; A.style.transform = `rotate(${Math.atan2(d[1], d[0])}rad)`; } }
// Each step is laid out facing the side of the bed you stand on now.
const face1 = () => { if (S.placed && !home.lost && view.camera) { const c = view.camera.getWorldPosition(V()); if (Math.hypot(c.x - S.spot.x, c.z - S.spot.z) > .25) base.copy(c); } };
// While it is not sure where the bed is, nothing is shown: better gone for a moment than in a wrong place or size.
let away = false, told; function search(now) { const v = S.placed && home.lost && now - home.since > 1200; if (v !== away) { away = v; if (v) { told = [$('head').textContent, $('text').textContent]; say('Point at your bed', 'Show it a big part of the bed for a moment.'); } else if ($('head').textContent === 'Point at your bed') say(...told); } if (v) for (const o of view.scene.children) if (o.isGroup && o.visible) { o.visible = false; (S.gone ||= new Set()).add(o); } if (!v && S.gone) { for (const o of S.gone) o.visible = true; S.gone = null; } return v; }
const stats = () => `${eye.mode === 'walk' ? 'walking ' + (eye.tracking === 'NORMAL' ? 'ok' : 'finding') : 'turning only'} · ${eye.fps} pictures/s · hand ${Math.round(hand.ms + hand.cutMs)} ms`;

export async function begin(fake) {
  say('Getting ready', 'About 25 MB the first time. It can take a minute. Tap Allow if it asks.'); try { snd.start(); S.sound = true; } catch { /* no sound */ }
  if (!fake) { for (const E of [window.DeviceMotionEvent, window.DeviceOrientationEvent]) { try { if (E?.requestPermission) await E.requestPermission(); } catch { /* asked again below */ } } }
  const kit = { setup: (c, gl) => { if (gl) c.dataset.walk = 1; return View.setup(c, gl); }, frame };
  const fetched = Promise.all([Hand.load().then(() => { S.hands = true; }), fetch('../room/letters.json').then(r => r.json()).then(j => { letters = j; })]);
  if (!fake && !/[?&]turn/.test(location.search)) { try { const slow = sleep(60).then(() => { throw new Error('slow'); }); await Promise.race([Eye.fetchEngine(), slow]); await Eye.walk($('world'), kit); } catch (e) { eye.why = Eye.words(e); eye.mode = ''; const c = $('world').cloneNode(); delete c.dataset.walk; $('world').replaceWith(c); } }
  if (!eye.mode) { try { await Eye.turn($('world'), { ...kit, source: fake }); } catch (e) { say('The camera is off', 'Close this page, open it again and tap Allow. ' + (e?.message || '')); throw e; } }
  await View.load(); await fetched; $('tools').hidden = false; run();
}
$('torch').onclick = async () => { const on = !eye.torch; $('torch').textContent = await Eye.torch(on) ? 'Torch ' + (on ? 'on' : 'off') : 'No torch'; };

const things = {}, base = V(), clear = () => { S.tick = null; S.gone = null; hand.let = null; hand.pick = null; for (const t of Object.values(things)) t.hide?.(); for (const o of view.scene.children) if (o.isGroup) o.visible = false; View.candle(null); View.handShadow(0, 0, 1, 0); };
const at = (x, z, y = 0) => { const f = V(S.spot.x - base.x, 0, S.spot.z - base.z).normalize(), r = V(-f.z, 0, f.x); return S.spot.clone().addScaledVector(r, x).addScaledVector(f, -z).setY(S.plane + y); }, facing = () => Math.atan2(base.x - S.spot.x, base.z - S.spot.z);
const mark = async (name, list = ['Good', 'Not good']) => { const i = await ask(list); if (i < 2) S.marks[name] = i ? 'not good' : 'good'; return i; };

// ---- 0: find the top of the bed
async function place() {
  clear(); S.step = 'place'; const ring = view.ring ||= (() => { const m = new THREE.Mesh(new THREE.RingGeometry(.13, .145, 48), new THREE.MeshBasicMaterial({ color: 0xe6b35c, toneMapped: false, side: THREE.DoubleSide, depthTest: false })); m.rotation.x = -Math.PI / 2; const g = new THREE.Group(); g.add(m); view.scene.add(g); return g; })();
  const ys = []; let ok = null, calm = 0, all = 0; S.placed = false; home.reset(); const walk = eye.mode === 'walk'; $('row').replaceChildren(); say('Point at an empty part of your bed', walk ? 'Move the phone slowly left and right, then a little closer and back.' : 'Hold the phone at chest height.');
  S.tick = dt => { if (walk) { all += dt; if (eye.tracking !== 'NORMAL' && all < 14) { calm = 0; ring.visible = false; return; } calm += dt; for (const [x, y] of [[.5, .5], [.42, .5], [.58, .5], [.5, .44], [.5, .56]]) { const h = Eye.hit(x, y); if (h) { h.sort((a, b) => b[1] - a[1]); ys.push(h[0][1]); if (ys.length > 90) ys.shift(); } } if (ys.length > 24) { const s = [...ys].sort((a, b) => a - b); S.plane = s[s.length >> 1]; } }
    const p = View.onPlane(.5, .5, S.plane), c = view.camera.getWorldPosition(V()); ring.visible = !!p && (!walk || ys.length > 24); if (p) ring.position.copy(p); ok = ring.visible && calm > (walk ? 1.2 : -1) ? { p, c } : null; const B = $('row').firstChild; if (B && B.disabled === !!ok) { B.disabled = !ok; if (ok) say('Is the ring lying flat on the bed?', 'Point it where you want the board.'); } };
  { const got = ask(['Put it here']); $('row').firstChild.disabled = true; await got; }
  S.spot.copy(ok.p); base.copy(ok.c); S.tick = null; S.placed = true; ring.visible = false; if (eye.mode === 'walk') home.start(ok.p.x, ok.p.z, S.plane);
}
// ---- 1: does it stay?
async function stay() { clear(); S.step = 'stay'; const b = view.props.Board, c = view.props.Candle; b.position.copy(at(0, 0)); b.rotation.y = facing(); c.position.copy(at(.15, -.27)); b.visible = c.visible = true; View.flame(c); S.tick = () => View.candle(c.position); say('1. Does it stay put?', eye.mode === 'walk' ? 'Walk closer, then around it. It should grow as you get near and never slide.' : 'Walking tracking did not start, so only turning works. Look away and back.'); return mark('Stays in place'); }
// ---- 2: the board
async function board() {
  face1();
  clear(); S.step = 'board'; const b = view.props.Board, c = view.props.Candle, p = view.props.Planchette, W = .42, D = .294; b.position.copy(at(0, 0)); b.rotation.y = facing(); b.updateMatrixWorld(true); c.position.copy(at(.15, -.27)); View.flame(c); p.visible = b.visible = c.visible = true; let u = .5, v = .72, on = false, word = 'HELLO', i = 0, dwell = 0; const EYE = -.012;
  const spot = view.mark ||= (() => { const m = new THREE.Mesh(new THREE.CircleGeometry(.021, 32), new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: .5, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending })); m.rotation.x = -Math.PI / 2; const g = new THREE.Group(); g.add(m); view.scene.add(g); return g; })();
  const face = () => say(i < word.length ? '2. Slide it to ' + word[i] : 'HELLO', i ? word.slice(0, i) : 'Put your fingertip on the wooden pointer and slide it.'); face(); const done = mark('Board'); S.board = () => ({ u, v, on, i });
  S.tick = (dt, now) => { View.candle(c.position); const top = S.plane + .014; if (hand.seen) { const q = View.onPlane(hand.tip.x, hand.tip.y, top + .016); if (q) { const l = b.worldToLocal(q.clone()), near = Math.hypot(l.x - (u - .5) * W, l.z - .05 - (v - .5) * D); if (!on && near < .06) { on = true; snd.click?.(); } if (on && near > .22) on = false; if (on) { const k = 1 - Math.exp(-dt * 20); u += (Math.max(.04, Math.min(.96, l.x / W + .5)) - u) * k; v += (Math.max(.06, Math.min(.95, (l.z - .05) / D + .5)) - v) * k; } } } else on = false;
    p.position.copy(b.localToWorld(V((u - .5) * W, .0145, (v - .5) * D - EYE))); p.rotation.y = b.rotation.y; View.lens(p, u, v, letters, W, D); View.tell(p, { lit: on ? .25 : .5 + .3 * Math.sin(now / 200) });
    const t = letters[word[i]]; spot.visible = !!t; if (t) { spot.position.copy(b.localToWorld(V((t[0] - .5) * W, .0152, (t[1] - .5) * D))); if (Math.hypot((t[0] - u) * W, (t[1] - v) * D) < .02) { dwell += dt; if (dwell > .3) { i++; dwell = 0; snd.chime?.(); face(); } } else dwell = 0; } };
  return done;
}
// ---- 3: pick up, turn, lay on the palm
async function grab() {
  face1();
  clear(); S.step = 'grab'; const names = ['Photo', 'Key', 'Doll'], list = names.map((n, i) => { const t = things[n] ||= new Thing(view.props[n]); t.put(at((i - 1) * .16, i === 1 ? .02 : -.02), facing()); return t; }), used = new Set(); for (const t of list) t.others = list; let held = null;
  const intro = () => say('3. Pick something up', 'Put your open hand over it. When it glows, close your hand.'); intro(); const done = mark('Grabbing and turning');
  S.tick = (dt, now) => { hand.pick = [...list].sort((a, b) => a.gap() - b.gap())[0]; for (const t of list) { if (held && t !== held) continue; const e = t.step(now, dt); if (e === 'grab') { held = t; used.add(t.name); snd.click?.(); say('You have it', 'Palm up and open: it rests on your hand. To drop it, turn your hand over and open your fingers.'); } if (e === 'drop' || e === 'lost') { held = null; say('Dropped', 'Take your hand away. Then put your open hand over anything and close it.'); } if (e === 'land') { snd.click?.(); } } }; S.things = list;
  return done;
}
// ---- 4: the pistol
async function gun() {
  face1();
  clear(); S.step = 'gun'; const g = things.Pistol ||= new Thing(view.props.Pistol); g.put(at(0, .02), facing() + Math.PI / 2); const cups = [-.32, 0, .32].map((x, i) => { const o = (S.cups ||= [])[i] ||= View.copy('Candle'); o.position.copy(at(x, -.62, 0)); o.visible = true; View.flame(o); o.lit = true; return o; }); let ready = 0, aim = 0, left = 3; const smoke = S.puff ||= (() => { const n = 160, a = new THREE.BufferGeometry(); a.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const p = new THREE.Points(a, new THREE.PointsMaterial({ color: 0xf3efe6, size: .008, transparent: true, opacity: 0, depthWrite: false })); p.frustumCulled = false; p.v = new Float32Array(n * 3); view.scene.add(p); return p; })();
  say('4. Pick up the pistol', 'Put your open hand over it, then close your hand.'); const done = mark('Pistol'); S.gun = () => ({ state: g.state, off: g.off, left, aim });
  const fire = (o, now) => { snd.shot?.(); snd.buzz?.(2); g.kick = 1; ready = now + 1100; aim = 0; view.flash.intensity = 5; setTimeout(() => { view.flash.intensity = 0; }, 70); const m = g.o.localToWorld(V(0, .035, -.21)), d = o.position.clone().add(V(0, .12, 0)).sub(m).normalize(), pos = smoke.geometry.attributes.position; for (let i = 0; i < pos.count; i++) { pos.setXYZ(i, m.x, m.y, m.z); const s = 2 + Math.random() * 3, r = () => (Math.random() - .5) * .22; smoke.v.set([(d.x + r()) * s, (d.y + r()) * s, (d.z + r()) * s], i * 3); } pos.needsUpdate = true; smoke.material.opacity = 1; o.lit = false; setTimeout(() => View.flame(o, false), 90); left--; say(left ? `${left} left` : 'All out', left ? 'Bring the red spot to the next flame.' : 'Try again as often as you like.'); if (!left) setTimeout(() => { if (S.step !== 'gun') return; left = 3; for (const c of cups) { c.lit = true; View.flame(c); } }, 3500); };
  const dot = S.dot ||= (() => { const m = new THREE.Mesh(new THREE.CircleGeometry(.011, 24), new THREE.MeshBasicMaterial({ color: 0xff3b1f, transparent: true, opacity: .85, depthTest: false, depthWrite: false, toneMapped: false })), g = new THREE.Group(); g.add(m); view.scene.add(g); return g; })();
  S.tick = (dt, now) => { View.candle(cups[1].position); let best = null, off = 1e9; const spot = aimSpot(); for (const o of cups) if (o.lit) { const p = View.onScreen(o.position.clone().add(V(0, .1, 0))), a = p.front ? Math.hypot((p.x - spot.x) * innerWidth / innerHeight, p.y - spot.y) : 9; if (a < off) { off = a; best = o; } } const e = g.step(now, dt, best && best.position.clone().add(V(0, .1, 0))); if (e === 'grab') { snd.click?.(); say('Point it at a flame', 'Bring the red spot to a flame and hold still. It fires by itself.'); } if (e === 'drop' || e === 'lost') say('4. Pick up the pistol', 'Put your open hand over it, then close your hand.');
    dot.visible = g.state === 'held' && hand.seen && g.k > .5 && g.blend === 1 && !!g.to; if (dot.visible) { const c = view.camera.getWorldPosition(V()), floor = View.onPlane(spot.x, spot.y, S.plane + .004); dot.position.copy(g.off < AIM || !floor ? g.to : floor); dot.quaternion.copy(view.camera.quaternion); dot.scale.setScalar(Math.max(.5, c.distanceTo(dot.position))); }
    for (const o of cups) View.tell(o, { lit: o === best && g.state === 'held' && g.off < AIM ? 1.2 : 0 }); const good = g.state === 'held' && g.blend === 1 && hand.seen && g.k > .5 && g.off < AIM && now > ready; aim = good ? aim + dt : Math.max(0, aim - dt * 2); if (aim > .4 && best) fire(best, now);
    if (smoke.material.opacity > 0) { const p = smoke.geometry.attributes.position; for (let i = 0; i < p.count; i++) { p.setXYZ(i, p.getX(i) + smoke.v[i * 3] * dt, p.getY(i) + smoke.v[i * 3 + 1] * dt, p.getZ(i) + smoke.v[i * 3 + 2] * dt); smoke.v[i * 3 + 1] -= 2.5 * dt; } p.needsUpdate = true; smoke.material.opacity = Math.max(0, smoke.material.opacity - dt * 1.3); } };
  return done;
}
const steps = { place, stay, board, grab, gun };
async function run() { await place(); for (const n of ['stay', 'board', 'grab', 'gun']) await steps[n](); clear(); S.step = 'end'; for (;;) { say('Thank you', Object.entries(S.marks).map(([k, v]) => `${k}: ${v}`).join('. ') + '. Take a screenshot of this and send it. ' + stats() + `, hand found ${Math.round(100 * hand.found / Math.max(1, hand.looked))}%.` + (eye.mode === 'walk' ? '' : ' ' + eye.why)); const i = await ask(['Board', 'Grab', 'Pistol', 'Start again']); if (i === 3) { await place(); await stay(); } else await [board, grab, gun][i](); clear(); S.step = 'end'; } }
window.lab = { home, S, eye, hand, view, View, Hand, Eye, begin, steps, things, base, stats, clear };
if (!/[?&]test/.test(location.search)) { say('Your hand, step by step', 'Four short tests on your bed. Lights on for the first try.'); ask(['Start']).then(() => begin()); }
