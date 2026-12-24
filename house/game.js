import * as L from '../room/logic.js';
import * as W from './world.js';
import * as snd from './sound.js';
import * as Scan from './scan.js';
import * as Hand from './hand.js';
import { cameraYaw, angleDiff } from '../logic.js';

const $ = id => document.getElementById(id);
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (test, limit = Infinity) => { const t = performance.now(); while (performance.now() - t < limit) { if (test()) return true; await wait(40); } return false; };
const S = { m: L.matrix(0, 90, 0), yaw: 0, pitch: 90, sensors: 0, video: null, lives: 2, caught: 0, shots: 2, step: '', bed: null, door: null, cup: null, glass: null, bath: null, hands: false, tan: null };
const LETTERS = await fetch('../room/letters.json').then(r => r.json());
let tick = null, last = 0, wanted = null, past = [], loading = 0, loaded = null;
const R = (a, b) => a + Math.random() * (b - a), mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), ease = k => k * k * (3 - 2 * k);

function say(head = '', text = '') { $('head').textContent = head; $('text').textContent = text; }
// onTap runs inside the tap itself, which iPhones need for permissions and sound.
function ask(labels, onTap) {
  return new Promise(done => $('row').replaceChildren(...labels.map((l, i) => {
    const b = document.createElement('button'); b.textContent = l; if (i) b.className = 'alt';
    b.onclick = () => { snd.start(); const r = onTap ? onTap(i) : i; if (r === 'stay') return; $('row').replaceChildren(); done(r); };
    return b;
  })));
}
// Run f(seconds, dt) every frame until it returns true.
const each = f => new Promise(done => { let t = 0; tick = dt => { t += dt; if (f(t, dt)) { tick = null; done(); } }; });

// ---- phone
async function camera() {
  try {
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
    S.video = s.getVideoTracks()[0]; $('cam').srcObject = s; await $('cam').play(); return true;
  } catch { return false; }
}
let light = false;
function torch(on) { light = on; W.torchOn(on ? 1 : 0); if (S.video?.readyState === 'live') S.video.applyConstraints({ advanced: [{ torch: on }] }).catch(() => {}); }
const black = on => { $('black').style.opacity = on ? 1 : 0; torch(!on); };
// Slow dips: a failing torch, kept under three flashes a second.
async function flicker(n = 2, dark) { for (let i = 0; i < n; i++) { black(true); await wait(R(170, 260)); if (i === n - 1) dark?.(); black(false); await wait(R(200, 360)); } }
function movement() {
  const E = window.DeviceOrientationEvent, ok = E?.requestPermission ? E.requestPermission().then(x => x === 'granted', () => false) : Promise.resolve(true);
  addEventListener('deviceorientation', e => { if (e.alpha == null) return; S.sensors++; S.m = L.matrix(e.alpha, e.beta, e.gamma); S.yaw = cameraYaw(S.m); }); return ok;
}
let drag = null; // without sensors, drag to look around
addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { drag = null; });
addEventListener('pointermove', e => { if (!drag || S.sensors) return; look(S.yaw - (e.clientX - drag[0]) / 4, S.pitch + (e.clientY - drag[1]) / 6); drag = [e.clientX, e.clientY]; });
function look(yaw, pitch) { S.yaw = yaw; S.pitch = Math.max(5, Math.min(175, pitch)); S.m = L.matrix(-yaw, S.pitch, 0); }
document.addEventListener('visibilitychange', async () => { if (document.hidden) return; snd.start(); if (S.video && S.video.readyState !== 'live') await camera(); if (light) torch(true); });

// ---- your hand
const hand = Hand.hand, noHand = () => performance.now() - (S.lastHand || 0) > 7000; // then the old way of playing works too
const handDir = at => Scan.dirAt(S.m, at[0], at[1], ...S.tan.screen), away = (d, p) => Math.acos(Math.max(-1, Math.min(1, L.dot(d, L.unit(L.sub(p, [0, L.EYE, 0])))))) * 180 / Math.PI;
const holding = test => { let t = 0; return dt => (t = test() ? t + dt : 0); };
let labels = []; // names floating over things found in the scan
function chips() { const box = $('chips'); if (!labels.length) { if (box.firstChild) box.replaceChildren(); return; } while (box.children.length < labels.length) box.append(Object.assign(document.createElement('div'), { className: 'chip' })); [...box.children].forEach((c, i) => { const l = labels[i], p = l && W.project(l.p); c.hidden = !p; if (p) { c.textContent = l.name; c.style.left = p[0] * 100 + '%'; c.style.top = p[1] * 100 + '%'; } }); }

// ---- every frame
const eye = document.createElement('canvas'); eye.width = eye.height = 8; const ex = eye.getContext('2d', { willReadFrequently: true }); let seen = 0;
function matchLight(t) { // tints her with the colour and brightness of the real picture; nothing leaves the phone
  if (t - seen < 500 || !light || S.video?.readyState !== 'live' || $('cam').readyState < 2) return; seen = t; ex.drawImage($('cam'), 0, 0, 8, 8); const d = ex.getImageData(0, 0, 8, 8).data, c = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) c[k] += d[i + k] / 64; W.match(...c);
}
function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(0.1, Math.max(0, (t - last) / 1000)); last = t; past.push([t, S.m]); while (past.length > 2 && t - past[0][0] > 160) past.shift();
  snd.turn(S.yaw); matchLight(t); W.aim(S.m); const v = $('cam'); S.tan = Scan.tangents(v.videoWidth || 720, v.videoHeight || 1280, innerWidth, innerHeight);
  if (S.hands && S.video?.readyState === 'live') Hand.look(v, t, S.tan.video, S.tan.screen); W.handMask(S.hands && hand.seen ? hand : null); if (hand.seen) S.lastHand = t; chips(); tick?.(dt);
  const hint = $('turn'); let label = '';
  if (wanted && performance.now() > wanted.from) { const off = angleDiff(L.yawOf(wanted.p), S.yaw), up = L.pitchOf(wanted.p) - (S.sensors ? Math.asin(L.ray(S.m)[1]) * 180 / Math.PI : S.pitch - 90), steep = Math.abs(L.pitchOf(wanted.p)) > 62; if (Math.abs(off) > 26 && !steep) label = off < 0 ? '← Turn left' : 'Turn right →'; else if (Math.abs(up) > 18) label = up > 0 ? '↑ Look up' : '↓ Look down'; if (label) hint.className = label.includes('right') ? 'right' : 'left'; }
  hint.hidden = !label; if (label) hint.textContent = label; W.draw(t, dt);
}
const guide = (p, delay = 0) => { wanted = p && { p, from: performance.now() + delay }; };
const spotAt = p => snd.spot(L.yawOf(p), Math.max(0.35, Math.hypot(p[0], p[2])));
// Done once the camera has stayed on that place for `hold` ms.
async function lookAt(p, { hold = 700, within = 13, limit = Infinity, ring = false } = {}) {
  const t0 = performance.now(); let got = 0, prev = t0; $('aim').toggleAttribute('hidden', !ring);
  while (got < hold && performance.now() - t0 < limit) { await wait(40); const now = performance.now(); got = L.angleTo(S.m, p) < within ? got + now - prev : Math.max(0, got - (now - prev)); prev = now; $('ring').style.strokeDashoffset = 264 * (1 - Math.min(1, got / hold)); }
  $('aim').toggleAttribute('hidden', true); wanted = null; return got >= hold;
}
function lives() { $('lives').innerHTML = [0, 1].map(i => `<svg viewBox="0 0 24 44" role="img" aria-label="${i < S.lives ? 'Candle lit' : 'Candle out'}"><rect x="6" y="20" width="12" height="22" rx="2" fill="#d8cfb8" opacity="${i < S.lives ? 1 : 0.35}"/>${i < S.lives ? '<path d="M12 2c5 7 5 9 5 11a5 5 0 0 1-10 0c0-3 3-5 5-11Z" fill="#e6b35c"/>' : ''}</svg>`).join(''); }
async function face(secs = 1.1) {
  W.pistol(false); W.play('scream', { fade: 0, from: 0.25 }); snd.scream(secs + 0.4); navigator.vibrate?.([150, 50, 350]); await each(t => { W.inFace(t); return t > secs; }); $('black').style.opacity = 1; W.hideHer();
}

// ---- 1. your room
// Where the phone pointed just before the tap, because tapping nudges it.
const steady = () => (past[0] && performance.now() - past[0][0] < 400 ? past[0][1] : S.m);
async function mark(head, text, read, other) {
  for (say(head, text); ;) {
    let got = null; const i = await ask(['Mark'].concat(other || []), i => { if (!i) { got = read(steady()); if (got == null) { $('text').textContent = 'Point lower, at the floor. ' + text; return 'stay'; } } return i; });
    if (i) return null; snd.click(); navigator.vibrate?.(20); return got;
  }
}
const NICE = { bed: 'Bed', door: 'Door', cupboard: 'Cupboard', mirror: 'Mirror', table: 'Table', window: 'Window', screen: 'Screen', curtain: 'Curtain' };
let worker = null, wait1 = null;
const pix = document.createElement('canvas'); pix.width = pix.height = 512; const px = pix.getContext('2d', { willReadFrequently: true });
function eyes() { // the recogniser lives in a worker only while scanning
  if (S.fakeSeg) return Promise.resolve(true); worker = new Worker('seg-worker.js', { type: 'module' });
  return new Promise(ok => { worker.onerror = () => ok(false); worker.onmessage = e => { if (e.data.ready) ok(true); else if (e.data.error && !wait1) ok(false); else { const f = wait1; wait1 = null; f?.(e.data.error ? null : e.data); } }; worker.postMessage('load'); });
}
function recognise(m) { if (S.fakeSeg) return Promise.resolve(S.fakeSeg(m)); px.drawImage($('cam'), 0, 0, 512, 512); const b = px.getImageData(0, 0, 512, 512).data.buffer; return new Promise(ok => { wait1 = ok; worker.postMessage({ pixels: b }, [b]); setTimeout(() => { if (wait1 === ok) { wait1 = null; ok(null); } }, 15000); }); }
const closeEyes = () => { worker?.terminate(); worker = null; wait1 = null; };
const pitchNow = () => Math.asin(L.ray(S.m)[1]) * 180 / Math.PI;
// Turn once looking ahead, once looking down. Everything it recognises goes into one map.
async function sweep() {
  S.step = 'scan'; const pano = new Scan.Pano(), got = [new Set(), new Set()], bar = $('sweep'); bar.replaceChildren(...Array.from({ length: 24 }, () => document.createElement('i'))); bar.hidden = false; let done = false, found = {}, n = 0, nap = 0;
  ask(['That’s everything']).then(() => { done = true; });
  while (!done) {
    const down = got[0].size >= 11, m = steady(), turn = past[0] ? Math.acos(Math.min(1, L.dot(L.ray(S.m), L.ray(past[0][1])))) * 180 / Math.PI / Math.max(0.05, (performance.now() - past[0][0]) / 1000) : 0, names = Object.keys(found).filter(k => NICE[k]).map(k => NICE[k].toLowerCase());
    say(turn > 55 ? 'Slower' : down ? 'Now look down' : 'Turn slowly', (down ? 'Tilt towards your feet and turn all the way round again.' : 'All the way round, on the spot. Lights on.') + (names.length ? ` I see your ${names.join(', ')}.` : ''));
    if (turn > 55) { await wait(120); continue; }
    const p = pitchNow(), row = p < -36 ? 1 : 0, sec = Math.floor(((cameraYaw(m) + 720) % 360) / 30) % 12; if (got[row].has(sec) && nap++ < 6) { await wait(60); continue; } nap = 0;
    const r = await recognise(m); if (r) { pano.add(m, r, S.tan.video); got[row].add(sec); bar.children[row * 12 + sec].className = 'on'; navigator.vibrate?.(8); if (++n % 2 === 0) { found = {}; for (const o of Scan.understand(pano).all) found[o.kind] = 1; if (pano.things('bed')[0]) found.bed = 1; } } else await wait(200);
    if (got[0].size >= 11 && got[1].size >= 10) done = true;
  }
  $('row').replaceChildren(); bar.hidden = true; return Scan.understand(pano);
}
async function markBed() {
  $('cross').hidden = false; $('aim').toggleAttribute('hidden', false); $('ring').style.strokeDashoffset = 264;
  for (;;) {
    const l = await mark('Where do you sleep?', 'Point at the bottom left corner of your bed, where it meets the floor.', L.floorPoint), r = await mark('And the other end', 'Point at the bottom right corner, on the floor.', L.floorPoint), top = await mark('How high?', 'Point at the top edge of the mattress.', m => L.heightOn(m, l, r) ?? 0);
    if (L.validBed(l, r, top)) { S.bed = L.makeBed(l, r, top, 0.2); break; } say('That didn’t look like a bed', 'Hold the phone at chest height, and only turn on the spot.'); await ask(['Mark it again']);
  }
  $('cross').hidden = true; $('aim').toggleAttribute('hidden', true);
}
async function markDoor() { $('cross').hidden = false; S.door = await mark('Where is the door?', 'Point at the floor in front of it.', L.floorPoint); $('cross').hidden = true; }
async function mapRoom() {
  S.step = 'map'; W.outline(null); W.setMirror(null); W.buildRoom(null); S.glass = S.cup = null;
  if (S.bath !== false) { say('What is your home like?', 'One room at a time. The bigger homes open later.'); $('row').className = 'homes'; const p = ask(['Bedroom, bathroom', 'Only a bedroom', '2 BHK', '3 BHK']); [...$('row').children].slice(2).forEach(b => { b.disabled = true; b.textContent += ' (locked)'; }); S.wantBath = await p === 0; $('row').className = ''; }
  say('Go to your bedroom', 'Lights on. Stand beside the bed. Remember that spot.'); const ready = eyes(); await ask(['I’m here']); say('Opening my eyes'); let ok = await ready;
  for (;;) {
    let r = {}; if (ok) r = await sweep(); else say('I can’t see on this phone', 'Show me the room yourself.'), await ask(['Okay']);
    S.bed = r.bed ? L.makeBed(r.bed.l, r.bed.r, 0.5, 0.2) : null; S.door = r.door || null; S.cup = r.cupboard || null; S.glass = r.mirror || null; if (!S.bed) await markBed(); if (!S.door) await markDoor();
    const check = () => { W.outline(S.bed); W.setMirror(S.glass); W.edge(true); labels = [{ name: 'Bed', p: L.onBed(S.bed, S.bed.width / 2, 0.1) }, { name: 'Door', p: L.add(S.door, [0, 1, 0], 1) }, ...(S.cup ? [{ name: 'Cupboard', p: L.add(S.cup, [0, 1, 0], 1) }] : []), ...(S.glass ? [{ name: 'Mirror', p: S.glass.c }] : []), ...(r.all || []).filter(o => ['table', 'window', 'screen'].includes(o.kind)).map(o => ({ name: NICE[o.kind], p: L.add(o.p, [0, 1, 0], 0.9) }))]; };
    let a; do { check(); say('Did I get it right?', 'Look around. The yellow lines should follow your bed.'); a = await ask(['Yes', 'Fix the bed', 'Scan again']); labels = []; W.outline(null); W.edge(false); if (a === 1) await markBed(); } while (a === 1); if (a === 0) break;
  }
  say('Is there a gap under the bed?', 'Big enough for an arm.'); if (await ask(['Yes', 'No'])) S.bed.gap = 0; if (S.wantBath) await mapBath(); closeEyes();
}
async function mapBath() {
  S.step = 'bath map'; W.setMirror(null); say('Now the bathroom', 'Walk there, light on. Stand facing the mirror.'); await ask(['I’m at the mirror']); const pano = new Scan.Pano(); let m = null, skip = false; say('Look at the mirror', 'Move the phone slowly over all of it.'); ask(['Mark it myself']).then(() => { skip = true; });
  if (worker || S.fakeSeg) for (let i = 0; i < 40 && !skip; i++) { const at = steady(), r = await recognise(at); if (r) pano.add(at, r, S.tan.video); const t = pano.things('mirror')[0]; if (t && t.size > 14) { m = Scan.flatOn(t.yaw, t.left, t.right, t.low, t.high, Math.max(0.5, Math.min(1.4, pano.wall(t.yaw) || 0.8))); W.setMirror(m); W.edge(true); } if (i >= 6 && m) break; await wait(60); }
  $('row').replaceChildren(); if (m && !skip) { say('Is this your mirror?', 'The yellow frame should sit on its edges.'); if (await ask(['Yes', 'Mark it myself'])) m = null; }
  if (!m || skip) { $('cross').hidden = false; const dir = q => { const d = L.ray(q); return [L.yawOf(d), Math.asin(d[1]) * 180 / Math.PI]; }, a = await mark('Top left', 'Point at the top left corner of the mirror.', dir), b = await mark('Bottom right', 'Point at the bottom right corner.', dir), mid = a[0] + angleDiff(b[0], a[0]) / 2, half = Math.max(6, Math.abs(angleDiff(b[0], a[0])) / 2); m = Scan.flatOn(mid, -half, half, Math.min(a[1], b[1]), Math.max(a[1], b[1]) + 0.5, 0.8); $('cross').hidden = true; }
  W.setMirror(null); S.bathGlass = m;
}
function places() { // where things lie and where she can be, all worked out from your marks
  const b = S.bed, near = b.near < b.width / 2 ? 1 : -1, clamp = v => Math.max(0.24, Math.min(b.width - 0.24, v)), P = {};
  P.board = L.onBed(b, Math.max(0.33, Math.min(b.width - 0.33, b.near)), 0.27); P.doll = L.onBed(b, clamp(b.near + near * 0.75), 0.5);
  const side = R(0, 1) < 0.5 ? 1 : -1; P.exit = L.exitAlong(b, 1.05, side); P.mouth = L.add(b.l, b.e, P.exit);
  const free = p => { const d = Math.hypot(p[0], p[2]); return d < 0.35 ? L.add([0, 0, 0], L.unit(d < 0.05 ? L.flat(b.back).map(v => -v) : L.flat(p)), 0.35) : p; };
  P.photo = free(S.door); P.key = free(S.cup || L.add(b.l, b.e, b.near < b.width / 2 ? b.width - 0.1 : 0.1)); if (L.len(L.sub(P.key, P.photo)) < 0.35) P.key = L.onBed(b, clamp(b.near - near * 0.6), 0.3); return P;
}

// ---- 2. the board
// Your fingertip rides on the pointer. She moves it, you follow. Without a hand in view, looking at the board is enough.
let ptr = [.5, .74];
const riding = P => { if (hand.seen) { const p = W.project(W.where('Planchette')); return p && Math.hypot((p[0] - hand.tip[0]) * innerWidth, (p[1] - hand.tip[1]) * innerHeight) < innerWidth * 0.24; } return noHand() && L.angleTo(S.m, P.board) < 26; };
async function spell(word, P) {
  let shown = ''; const list = [...word];
  for (const c of list) {
    const to = LETTERS[c], from = ptr, big = c.length > 1, turn = R(-.25, .25), far = Math.hypot(to[0] - from[0], to[1] - from[1]), secs = 0.75 + far * 0.9; let k = 0, off = 0, told = false; snd.drag(spotAt(P.board), 0.8);
    await each((t, dt) => { if (riding(P)) { off = 0; if (told) { told = false; say(shown); } } else off += dt; if (off > 0.9 && !told) { told = true; say('Stay on it', 'Keep your finger on the pointer.'); } if (off < 0.9) k = Math.min(1, k + dt / secs); const e = ease(k); W.planchette(from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e, turn * e + 0.05 * Math.sin(t * 7)); return k >= 1; });
    ptr = to; shown = big ? c : (shown + ' ' + c).trim(); say(shown); snd.heartbeat(0.7); snd.buzz(); await wait(big ? 900 : 200);
  }
  await wait(600);
}
async function board(P) {
  S.step = 'board'; S.hands = true; S.lastHand = performance.now() + 5000; const yaw = W.faceYaw(P.board); W.put('Board', P.board, yaw, 0, 1.5); ptr = [.5, .74]; W.planchette(...ptr); const right = S.bed.near > S.bed.width / 2 ? -1 : 1; W.put('Candle', L.add(L.add(P.board, S.bed.e, right * 0.42), S.bed.back, 0.12)); W.candle(true); black(false);
  say('Look at your bed'); guide(P.board, 900); await lookAt(P.board, { hold: 900, within: 16 });
  say('Put your finger on the pointer', 'Your real finger, in front of the camera. Don’t touch the screen.'); const on = holding(() => riding(P)); await each((t, dt) => { W.planchette(ptr[0], ptr[1], 0.02 * Math.sin(t * 5)); return on(dt) > 0.7; });
  say('Is anyone here?', 'Follow it. Don’t push.'); await wait(1300); await spell(['YES'], P); say('Where are you?'); await wait(1300); await spell(S.bed.gap > 0.1 ? 'BENEATH' : 'BEHIND', P);
  W.candle(false); black(true); say(); const s = spotAt(P.mouth); snd.breath(s); await wait(1500); snd.knock(s, 3); await wait(1700); s.end(); W.drop('Board'); W.drop('Planchette'); W.drop('Candle'); black(false); await wait(500);
}

// ---- 3. three things that are hers, taken with your own hand
async function take(i, name, p, head, text, note, pose = [0, 0]) {
  S.step = 'find ' + name; W.put(name, p, W.faceYaw(p) + pose[0], pose[1]); const s = spotAt(p), mid = L.add(p, [0, 1, 0], name === 'Doll' ? 0.12 : 0.02); say(head, text); snd.chime(s); const ring = setInterval(() => snd.chime(s), 1700); guide(mid, 3000);
  const near = () => hand.seen && Math.min(away(handDir(hand.mid), mid), away(handDir(hand.grip), mid)) < 11, grip = holding(() => near() && hand.closed), stare = holding(() => noHand() && L.angleTo(S.m, mid) < 11); let told = 0, byHand = false;
  await each((t, dt) => { const looking = L.angleTo(S.m, mid) < 20; if (looking && t > 1) { wanted = null; if (told < 1) { told = 1; say('Reach out and take it', 'Put your hand over it, then close your fingers.'); } } const a = stare(dt); $('aim').toggleAttribute('hidden', !(a > 0)); $('ring').style.strokeDashoffset = 264 * (1 - Math.min(1, a / 1.4)); byHand = grip(dt) > 0.12; return byHand || a > 1.4; });
  $('aim').toggleAttribute('hidden', true); wanted = null; clearInterval(ring); s.end(); snd.click(); snd.buzz(2); W.dimNear(name === 'Doll' ? 0.6 : 0.45);
  if (byHand) { let lost = 0; const open = holding(() => hand.seen && hand.open); say(note[0], note[1] + ' Turn it over. Open your hand to keep it.'); await each((t, dt) => { lost = hand.seen ? 0 : lost + dt; if (hand.seen) W.carry(name, hand, dt); return (t > 2.2 && open(dt) > 0.25) || lost > 1.3 || t > 14; }); W.letGo(name); }
  else { const turn = W.hold(name); say(...note); await each(t => { turn(t); return t > 3.6; }); W.drop(name); }
  W.dimNear(1); snd.click(); $('found').children[i].className = 'got'; say();
}
// Beside a bed you can't see under it, so her head slides out by your feet, looks up at you, and is gone. With no gap she rises behind the bed.
async function peek(P) {
  W.W.stare = 1;   S.step = 'peek'; const b = S.bed, low = b.gap > 0.1, s = spotAt(P.mouth), H = W.W.high.crawl; snd.knock(s, 3); await wait(1300); snd.nails(s); say(low ? 'Something is under your bed' : 'Something is behind your bed', 'Look.'); W.play('crawl', { fade: 0, speed: 0.12 });
  // out: 0 hidden, 1 looking at you
  const show = out => { if (low) { const d = 0.45 - out * 0.75; W.putHer(L.add(P.mouth, b.back, d), mix(L.add(P.mouth, b.back, d - 1), [0, 0, 0], ease(Math.max(0, out * 2 - 1))), W.sink(b.gap) * (1 - ease(Math.max(0, Math.min(1, (out - 0.6) / 0.4))))); } else W.putHer(L.add(P.mouth, b.back, 1.05), [0, 0, 0], b.top - H - 0.25 + out * 0.42); };
  const aim = low ? L.add(L.add(P.mouth, b.back, -0.25), [0, 1, 0], 0.3) : [P.mouth[0] + b.back[0], b.top + 0.15, P.mouth[2] + b.back[2]]; guide(aim, 900); let out = 0; show(0); tick = dt => { out = Math.min(1, out + dt / (L.angleTo(S.m, aim) < 25 ? 1.8 : 6)); show(ease(out)); };
  await lookAt(aim, { hold: 1700, within: 17, limit: 14000 }); await until(() => out >= 1, 3000); await wait(350); tick = null; say(); W.scream(0.7); W.pace(3); snd.growl(s, 0.9); snd.drag(s, 0.7); await each(t => { show(1 - Math.min(1, t / 0.32)); return t > 0.34; }); W.hideHer(); s.end(); await flicker(1); await wait(900);
}
async function behind() {
  W.W.stare = 0.6; S.step = 'behind'; const a = S.yaw * Math.PI / 180 + Math.PI, p = [Math.sin(a) * 0.95, 0, -Math.cos(a) * 0.95], s = spotAt(p); await wait(700); snd.breath(s); await wait(1700); snd.speak(s, 'behind'); W.play('lurk', { fade: 0 }); W.putHer(p, [0, 0, 0]); say('Don’t turn around'); await wait(1900);
  const h = [p[0], W.W.high.lurk, p[2]]; guide(h, 3500); let step = 0; tick = dt => { step = Math.min(0.12, step + dt * 0.02); W.putHer(L.add(p, L.unit(p), -step), [0, 0, 0]); };
  await lookAt(h, { hold: 380, within: 24, limit: 15000 }); tick = null; W.scream(0.8); snd.hurt(s); await wait(420); await flicker(2, W.hideHer); s.end(); say(); await wait(900);
}
// She walks around you and says things into your ear.
function company() {
  let stop = false; (async () => { const words = ['see', 'here', 'back', 'mine', 'behind']; let i = 0; for (;;) { await wait(R(9000, 16000)); if (stop) return; const side = Math.random() < 0.5 ? 95 : -95, s = snd.spot(S.yaw + side * 1.7, 1.2), t0 = performance.now(), y0 = s.yaw; snd.footsteps(s, 3, 0.55); const id = setInterval(() => { s.yaw = y0 - side * 0.7 * Math.min(1, (performance.now() - t0) / 1700); s.dist = 1.2 - 0.8 * Math.min(1, (performance.now() - t0) / 1700); }, 50); await wait(1800); clearInterval(id); if (!stop) snd.speak(s, words[i++ % words.length]); await wait(2200); s.end(); } })(); return () => { stop = true; };
}
// Only her reflection is there. Look round and the room is empty.
const beside = (m, back, side) => { const t = [m.n[2], 0, -m.n[0]]; return [m.n[0] * back + t[0] * side, 0, m.n[2] * back + t[2] * side]; };
async function sneak(m) {
  S.step = 'sneak'; W.setMirror(m); const c = m.c; say('Look in the mirror'); guide(c, 600); await lookAt(c, { hold: 700, within: 17, limit: 20000 }); W.play('lurk', { fade: 0 }); let back = 1.9; W.reflect(beside(m, back, 0.45), c); await wait(900); say();
  for (const b of [1.2, 0.6]) { await flicker(1, () => { back = b; W.reflect(beside(m, back, b * 0.3 + 0.1), c); }); await wait(900); } const s = snd.spot(S.yaw + 165, 0.45); snd.speak(s, 'behind'); say('Turn around'); const a = L.yawOf(c) + 180, p = [Math.sin(a * Math.PI / 180), L.EYE, -Math.cos(a * Math.PI / 180)]; guide(p, 1200); await lookAt(p, { hold: 500, within: 35, limit: 12000 }); W.hideHer(); say('', 'Nobody.'); await wait(1300); snd.speak(s, 'see'); await wait(1300); s.end(); W.setMirror(null); say();
}
async function knocks() {
  S.step = 'knocks'; const s = spotAt(S.door), h = L.add(S.door, [0, 1, 0], 1.1); snd.knock(s, 3, 0.42); say('Someone is at the door'); guide(h, 900); await wait(1500); snd.knock(s, 4, 0.26); await lookAt(h, { hold: 900, within: 18, limit: 15000 }); snd.door(s); await wait(1700); say('', 'Nobody is there.'); await wait(1500); s.end(); snd.speak(null, 'up', 1.8); await wait(900);
}
async function above() {
  W.W.stare = 1; S.step = 'above'; const H = 2.5, a = S.yaw * Math.PI / 180 + 0.5, from = [Math.sin(a) * 0.95, 0, -Math.cos(a) * 0.95], s = spotAt(from); snd.nails(s); await wait(900); snd.nails(s); W.play('ceiling', { fade: 0, speed: 0.05 }); const sit = p => W.putHer(p, [0, 0, 0], H, true); sit(from);
  const h = W.herHead(); say('Look up'); guide(h, 900); await lookAt(h, { hold: 900, within: 17, limit: 14000 }); say(); await wait(500); W.scream(1); snd.growl(s, 1); W.pace(1); await each(t => { sit(mix(from, L.flat(from).map(v => v * 0.35), Math.min(1, t / 0.7))); return t > 0.75; }); black(true); W.hideHer(); s.end(); await wait(1100); black(false); await wait(600);
}

// ---- 4. rock salt
// Raise your hand and the gun is in it. With no hand in view for a while, it is held for you and a tap shoots.
const gun = (dt, load = 0) => { if (hand.seen) W.gunHand(hand, dt, load); else if (noHand()) W.pistol(true, load); else W.gunAway(dt); };
const barrels = () => [...$('shots').children].forEach((x, i) => { x.className = i < S.shots ? '' : 'no'; });
async function wave(n, P) {
  S.step = 'wave ' + n; const b = S.bed, low = b.gap > 0.1, kind = ['bed', 'door', 'rush'][n - 1], end = d => p => { const u = L.unit(L.flat(p)); return [u[0] * d, 0, u[2] * d]; };
  let A, B, C, y0 = 0, secs, clip;
  if (kind === 'door') { A = L.standAt(P.photo, 1.0); C = end(0.5)(A); B = mix(A, C, 0.5); clip = 'walk'; secs = 6.5; }
  else { const m = P.mouth; A = L.add(m, b.back, low ? 0.42 : 0.9); B = L.add(m, b.back, -0.18); C = end(0.42)(B); clip = kind === 'rush' ? 'scuttle' : 'crawl'; secs = kind === 'rush' ? 3.6 : 7; y0 = low ? 0 : b.top; }
  W.W.stare = 1; const s = spotAt(A), pos = k => { const u = 1 - k; return [0, 1, 2].map(i => u * u * A[i] + 2 * u * k * B[i] + k * k * C[i]); }; const span = L.len(L.sub(A, B)) + L.len(L.sub(B, C)), pace0 = { crawl: 0.43, walk: 0.34, scuttle: 2.3 }[clip];
  W.play(clip, { fade: 0, speed: Math.max(0.7, Math.min(2.2, span / secs / pace0)) }); let k = 0, result = null, dirty = 0, busy = 0, foot = 0; S.target = null;
  snd[kind === 'door' ? 'creak' : 'drag'](s); say(['She’s coming out', 'The door', 'Again. Faster.'][n - 1], 'Point your finger at her.');
  const place = () => { const p = pos(k), q = pos(Math.min(1, k + 0.04)), turn = Math.min(1, k * 1.6), to = mix(L.add(p, L.unit(L.sub(k < 0.96 ? q : [0, 0, 0], p)), 1), [0, 0, 0], turn), up = kind === 'door' ? 1 : Math.max(0, Math.min(1, L.dot(L.sub(P.mouth, p), b.back) / (low ? 0.2 : 0.3))); W.putHer(p, to, (low && kind !== 'door' ? W.sink(b.gap) : y0) * (1 - ease(up))); S.target = W.herHead(); s.yaw = L.yawOf(p); s.dist = Math.max(0.3, Math.hypot(p[0], p[2])); };
  place(); guide(P.mouth, 1e9);
  const pull = byHand => {
    if (busy > 0 || result) return; if (!S.shots) return; S.shots--; barrels(); W.fire(); if (byHand) W.saltFrom(hand.pts[8], handDir(hand.tip)); snd.shot(); snd.buzz(5); busy = 0.45; const t = S.target, chest = L.add(t, [0, -0.22, 0]); if (k > (kind === 'door' ? 0.05 : 0.2) && (byHand || Math.min(L.angleTo(S.m, t), L.angleTo(S.m, chest)) < 13)) { W.burst(t); result = 'hit'; } else say('Missed', S.shots ? 'One barrel left.' : 'Reloading.'); if (!S.shots && result !== 'hit') dirty = 1.7;
  };
  const point = holding(() => hand.seen && hand.gun && S.target && Math.min(away(handDir(hand.tip), S.target), away(handDir(hand.tip), L.add(S.target, [0, -0.22, 0]))) < 12);
  const tap = () => pull(); $('world').addEventListener('pointerdown', tap); S.pull = pull;
  await each((t, dt) => { busy = Math.max(0, busy - dt); if (dirty > 0) { dirty -= dt; gun(dt, Math.sin(Math.min(1, (1.7 - dirty) / 1.7) * Math.PI)); if (dirty <= 0) { S.shots = 2; barrels(); snd.click(2); say('Loaded', 'Aim at her face.'); } } else gun(dt); k = Math.min(1, k + dt / secs); place(); if (point(dt) > 0.22 && !busy && S.shots && k > (kind === 'door' ? 0.08 : 0.24)) pull(true); wanted = { p: S.target, from: 0 }; if ((foot -= dt) < 0) { snd[clip === 'walk' ? 'footsteps' : 'nails'](s, 1); foot = clip === 'walk' ? 0.8 : 0.7; } if (k > 0.75) W.scream((k - 0.75) * 4); if (k >= 1) result ??= 'caught'; return result; });
  $('world').removeEventListener('pointerdown', tap); wanted = null; S.pull = null; S.target = null; say();
  if (result === 'caught') { s.end(); return false; }
  if (kind === 'door') W.play('hit', { fade: 0.08, once: true, speed: 1.3 }); else W.pace(0.15); W.scream(1); snd.hurt(s); const k0 = k; await each((t, dt) => { gun(dt); return t > 0.55; });
  if (kind === 'door') await flicker(2, W.hideHer); else { W.play('scuttle', { fade: 0.1, speed: -1.4 }); snd.drag(s, 0.8); await each((t, dt) => { gun(dt); k = k0 * (1 - Math.min(1, t / 0.6)); place(); return t > 0.62; }); W.hideHer(); S.target = null; }
  s.end(); if (S.shots < 2) { await each((t, dt) => { gun(dt, Math.sin(Math.min(1, t / 1.2) * Math.PI)); return t > 1.2; }); S.shots = 2; barrels(); snd.click(2); } const rest = R(0.6, 1.6); await each((t, dt) => { gun(dt); return t > rest; }); return true;
}
async function fight(P) {
  S.step = 'gun'; const p = L.add(P.board, [0, 1, 0], 0.028); W.put('Pistol', p, W.faceYaw(p) + 0.5); W.W.props.Pistol.rotation.z = Math.PI / 2; const s = spotAt(p); say('Something on your bed', 'She hates salt.'); snd.click(2); guide(p, 1500);
  const grip = holding(() => hand.seen && hand.closed && away(handDir(hand.mid), p) < 13), stare = holding(() => noHand() && L.angleTo(S.m, p) < 14); await each((t, dt) => { if (t > 1 && L.angleTo(S.m, p) < 20 && wanted) { wanted = null; say('Take it', 'Close your hand on it.'); } return grip(dt) > 0.12 || stare(dt) > 1; });
  wanted = null; s.end(); snd.click(); snd.buzz(2); S.shots = 2; barrels(); $('shots').hidden = false; say('Two shots of salt', noHand() ? 'Tap to shoot.' : 'Raise your hand and point your finger. It fires when it’s on her.'); await each((t, dt) => { gun(dt); return t > 4; });
  for (let n = 1; n <= 3;) { if (await wave(n, P)) { n++; continue; } if (!await caught()) { $('shots').hidden = true; return false; } S.shots = 2; barrels(); await each((t, dt) => { gun(dt); return t > 2.4; }); }
  $('shots').hidden = true; W.pistol(false); return true;
}
async function caught() { S.lives--; S.caught++; await face(); lives(); torch(false); W.pistol(false); await wait(1000); if (!S.lives) return false; black(false); say('One candle left', 'She won’t let you go twice.'); return true; }

// ---- 5. the bathroom
async function count(n, m) { // hold up that many fingers
  say(['Call her', 'Again', 'Once more'][n - 1], `Hold up ${['one finger', 'two fingers', 'three fingers'][n - 1]} to the mirror.`); const ok = holding(() => hand.seen && hand.up === n), quiet = holding(() => noHand() && L.angleTo(S.m, m.c) < 25); await each((t, dt) => ok(dt) > 0.35 || quiet(dt) > 2.5); snd.speak(null, ['one', 'two', 'three'][n - 1], 1.8); snd.buzz(); say(); await wait(700);
}
async function bathroom() {
  S.step = 'follow'; W.buildRoom(null); W.unpretend(); say('She went into the bathroom', 'Follow her. Watch your step. Stand facing the mirror.'); await ask(['I’m at the mirror']); let m = S.bathGlass; if (S.pretend) W.pretendBath(m); say('Look into the middle of the mirror', 'Hold still.'); $('aim').toggleAttribute('hidden', false); let old = S.m; const still = holding(() => { const d = L.dot(L.ray(old), L.ray(S.m)); old = S.m; return d > 0.99985; });
  await each((t, dt) => { const k = still(dt); $('ring').style.strokeDashoffset = 264 * (1 - Math.min(1, k / 1.3)); return k > 1.3 || t > 8; }); $('aim').toggleAttribute('hidden', true);
  { // you may stand a little differently now: put the mirror where you are looking
    const d = L.ray(S.m), f = L.unit(L.flat(d)), dist = Math.hypot(m.c[0], m.c[2]); if (!S.pretend) m = { ...m, c: [f[0] * dist, L.EYE + Math.max(-0.5, Math.min(0.5, d[1] / Math.hypot(d[0], d[2]) * dist)), f[2] * dist], n: L.unit([-f[0], 0, -f[2]]) }; }
  W.setMirror(m); W.W.stare = 0; S.lastHand = performance.now(); const c = m.c, back = snd.spot(L.yawOf(c) + 180, 0.7), glass = snd.spot(L.yawOf(c), 0.7);
  S.step = 'call'; await count(1, m); snd.knock(back, 3); await wait(1500); await count(2, m); snd.breath(glass); await each(t => { W.mist('', Math.min(1, t / 1.6)); return t > 1.6; }); snd.nails(glass); W.mist('SAY IT'); await wait(1500); await count(3, m);
  S.step = 'mirror'; black(true); snd.breath(back); await wait(2200); W.mist('', 0); W.play('lurk', { fade: 0 }); let d = 1.7; const stand = () => W.reflect(beside(m, d, 0.28 + d * 0.14), c); stand(); black(false); await wait(1700); snd.speak(back, 'behind'); say('Turn around', 'She is right there.'); const a = (L.yawOf(c) + 180) * Math.PI / 180, b = [Math.sin(a), L.EYE, -Math.cos(a)]; guide(b, 1500); await lookAt(b, { hold: 500, within: 35, limit: 12000 }); say('', 'Nobody.'); d = 0.62; stand(); await wait(1400); snd.speak(back, 'see'); await wait(900); say('Look in the mirror'); guide(c, 800); await lookAt(c, { hold: 500, within: 18, limit: 15000 }); say(); snd.heartbeat(1.4); await wait(1100); await flicker(1, () => { d = 0.32; stand(); }); W.scream(0.5); snd.growl(back, 1.2); await wait(1100);
  // she is on the other side of the glass, and wants out
  S.step = 'glass'; black(true); await wait(500); let hits = 0, shown = 0; const lift = () => c[1] - W.W.high.attack + 0.02, near = (x, e) => W.reflect(L.add(L.add([c[0], 0, c[2]], m.n, 0.24 + e), [m.n[2], 0, -m.n[0]], x), L.add([c[0], 0, c[2]], m.n, -3), lift()); W.play('attack', { fade: 0, speed: 0.8 }); near(0, 0); W.scream(1); black(false); snd.glass(); W.crack(1); snd.buzz(4);
  const spots = [0, -0.16, 0.16]; let tapped = false; const tap = () => { tapped = true; }; $('world').addEventListener('pointerdown', tap); S.pull = tap; let result = null;
  while (hits < 3 && !result) {
    const throwing = Hand.thrower(), limit = 11 - hits * 1.5; tapped = false; say(['Salt! Throw it at her', 'Again', 'Once more'][hits], 'Close your hand, then throw it open at the glass.'); let bang = 1.5;
    await each((t, dt) => { const e = Math.max(0, 0.5 - t * 0.5) * (hits ? 1 : 0) - 0.05 * Math.min(1, t / limit); near(spots[hits] * Math.min(1, m.w), e); W.haze(hand.seen ? hand.palm : [0, 0, 0], hand.seen && hand.closed); if ((bang -= dt) < 0) { snd.knock(glass, 1); bang = Math.max(0.35, 1.3 - t * 0.09); } const now = performance.now(); if ((throwing(now) || (tapped && noHand())) && t > 0.5 && L.angleTo(S.m, c) < 32) { W.saltFrom(hand.pts ? hand.palm : [0, -.1, -.4], L.unit(L.sub(c, [0, L.EYE, 0]))); result = 'hit'; } tapped = false; if (t > limit) result ??= 'caught'; return result; });
    W.haze(null, false); if (result === 'caught') break; result = null; hits++; snd.salt(); snd.buzz(3); await wait(220); snd.hurt(glass); W.play('hit', { fade: 0.05, once: true, speed: 1.4 }); await wait(420); snd.glass(); W.crack(hits < 3 ? 1 : 2); await flicker(1, () => { W.hideHer(); }); await wait(700); if (hits < 3) { W.play('attack', { fade: 0, speed: 0.8 + hits * 0.2 }); W.scream(1); snd.growl(glass, 0.8); }
  }
  $('world').removeEventListener('pointerdown', tap); S.pull = null; W.hideHer(); say(); back.end(); glass.end();
  if (result === 'caught') { if (!await caught()) return false; W.setMirror(null); await wait(1500); }
  S.step = 'quiet'; await wait(1500); return true;
}

async function begin() {
  say('Do not open', 'Earphones in. Loud sounds and flashing lights.'); W.setup($('world')); torch(false); requestAnimationFrame(frame);
  S.hands = false; const fetchAll = () => { loaded = W.load(v => { loading = v; }).then(() => true, e => { console.error(e); return false; }); }; fetchAll();
  const [cam, move] = await ask(['Open'], () => movement().then(async m => [await camera(), m])); $('shade').className = 'full';
  if (!cam || !move) { say(cam ? 'Movement is off' : 'The camera is off', 'Close this page, open it again and tap Allow.'); if (await ask(['Try again', 'Play anyway']) === 0) { location.reload(); await wait(1e6); } }
  try { S.lock = await navigator.wakeLock?.request('screen'); } catch { /* the screen may dim, nothing else */ }
  loaded.then(() => Hand.load()).catch(e => { console.warn('hands', e); }); snd.voice(['behind', 'up', 'turn', 'back', 'see', 'here', 'mine', 'one', 'two', 'three']); await mapRoom(); let ready = null; loaded.then(v => { ready = v; });
  while (!ready) { say('Almost ready', `${Math.round(loading * 100)}%`); await until(() => ready != null, 300); if (ready === false) { say('The download stopped', 'Check your internet.'); await ask(['Try again']); ready = null; fetchAll(); loaded.then(v => { ready = v; }); } }
}
async function night() {
  S.lives = 2; S.caught = 0; for (const i of $('found').children) i.className = ''; W.buildRoom(S.bed); if (S.pretend) W.pretend(S.bed); const P = S.P = places();
  if (!hand.ok) { say('Almost ready', 'Learning to see your hand.'); await until(() => hand.ok || S.pretend, 15000); }
  say('Turn off the lights', 'Go back to your spot by the bed. Keep one hand free. Then tap.'); await ask(['It’s dark']); say(); $('dark').style.opacity = 0.8; const quiet = snd.drone(), t0 = performance.now();
  await board(P); $('top').hidden = false; lives(); say('She wants three things back'); await wait(2200); const alone = company();
  await take(0, 'Photo', P.photo, 'Find her photograph', 'By the door. Follow the bell.', ['', 'Someone scratched her face out.']); await peek(P);
  await take(1, 'Doll', P.doll, 'Find her doll', 'She slept with it.', ['', 'It’s still warm.']); if (S.glass) await sneak(S.glass); else await behind();
  await take(2, 'Key', P.key, 'Find the key', S.cup ? 'By the cupboard.' : 'Near your bed.', ['', 'They locked her in.']); alone(); await knocks(); await above();
  let won = await fight(P); if (won && S.bathGlass && S.wantBath) won = await bathroom(); $('top').hidden = true; say();
  if (won) { quiet(); say('She is gone', 'You can turn the lights on now.'); S.step = 'gone'; await wait(3800); say(); await wait(1300); await face(1.2); } else quiet(); S.hands = false; W.setMirror(null);
  torch(false); $('black').style.opacity = 1; await wait(1300); $('dark').style.opacity = 0; $('shade').className = 'full on'; S.step = 'end';
  const secs = Math.round((performance.now() - t0) / 1000), time = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`; S.result = { won, time, caught: S.caught };
  say(won ? 'You survived' : 'She has you', won ? `${time}. She ${S.caught ? 'caught you once' : 'never caught you'}.` : `You lasted ${time}.`); const i = await ask(['Play again', 'Scan again']); $('black').style.opacity = 0; $('shade').className = 'full'; if (i) await mapRoom();
}
if (location.hostname === 'localhost') window.game = { S, W, L, Scan, Hand, snd, look, get wanted() { return wanted; } };
await begin(); for (;;) await night();
