// The haunted house, first part: ask what the room has, and let the player mark it: one picture for each thing.
import * as THREE from 'three';
import * as Eye from '../lab/eye.js';
import * as View from '../lab/view.js';
import * as Hand from '../lab/hand.js';
import * as sounds from '../house/sound.js';
import * as P from './pose.js';
import { turnOf, Room } from './keep.js';
import { snap } from './snap.js';
import { Leaf, look } from './leaf.js';
import { Threads, cracks, snow, wipe } from './paint.js';
import * as Game from './play.js';
import * as Marks from './marks.js';
import * as Plan from './plan.js';
const snd = new Proxy(sounds, { get: (o, k) => typeof o[k] !== 'function' ? undefined : (...a) => { try { return o[k](...a); } catch { return undefined; } } }); // a sound that cannot play never stops anything
const { eye } = Eye, { V, view } = View, $ = id => document.getElementById(id), sleep = s => new Promise(r => setTimeout(r, s * 1000));
export const S = { step: 'title', has: { bath: 1, mirror: 1, glass: 1, cupboards: 1, tv: 0 }, things: [], tick: null, plane: 0, spot: V() };
const say = (h, t = '') => { if ($('head').textContent !== h) $('head').textContent = h; if ($('text').textContent !== t) $('text').textContent = t; };
const ask = list => new Promise(ok => { $('row').replaceChildren(...list.map((n, i) => { const b = document.createElement('button'); b.textContent = n; b.className = i ? 'alt' : 'main'; b.onclick = () => { snd.click?.(); $('row').replaceChildren(); ok(i); }; return b; })); });

// ---- the board
const row = (top, high, id, name, opts) => `<fieldset class="on" style="top:${top}%;height:${high}%" data-id="${id}"><legend class="carved">${name}</legend><div class="pick">${opts ? opts.map(([v, t]) => `<button type="button" data-v="${v}">${t}</button>`).join('') : '<button type="button" class="num" data-d="-1" aria-label="One less">\u2212</button><output class="carved" aria-live="polite"></output><button type="button" class="num" data-d="1" aria-label="One more">+</button>'}</div></fieldset>`;
function title() {
  $('page').innerHTML = `<div class="on carved" id="title"><small>Welcome to the</small><h1>Haunted House</h1></div><div class="on carved" id="warn"><p>Your own room becomes the house.</p><p>Sound on. Loud noises and flashing lights.</p></div><div class="go"><button type="button">Come in</button></div>`;
  $('page').querySelector('.go button').onclick = () => { try { snd.start()?.catch?.(() => {}); snd.door(null); } catch { /* no sound */ } S.moving = allow(); fetching(); again().then(m => m ? welcome(m) : questions()); }; const again = () => /[?&]test/.test(location.search) && !/[?&]marks/.test(location.search) ? Promise.resolve(null) : Marks.last();
}
function welcome(m) {
  S.step = 'welcome'; $('page').innerHTML = '<div class="on carved" id="load"><h2>She remembers this room</h2><p>Your last marks are still here.</p></div><div class="go two"><button type="button">Use them</button><button type="button">Mark again</button></div>'; const [a, b] = $('page').querySelectorAll('.go button');
  a.onclick = () => { snd.creak?.(null); S.has = m.has; S.old = m; begin(); }; b.onclick = () => { snd.click?.(); questions(); };
}
async function allow() { const r = [window.DeviceMotionEvent, window.DeviceOrientationEvent].map(E => { try { return E?.requestPermission?.(); } catch { return null; } }); return (await Promise.allSettled(r)).every(x => x.status === 'fulfilled' && (!x.value || x.value === 'granted')); }
function questions() {
  S.step = 'questions'; const H = S.has;
  $('page').innerHTML = row(18.6, 11.6, 'bath', 'Bathroom', [[0, 'Without'], [1, 'With']]) + row(31, 11.4, 'mirror', 'Mirror in the room', [[0, 'No'], [1, 'Wall'], [2, 'Cupboard']]) + row(43.1, 11.2, 'glass', 'Mirror in the bathroom', [[0, 'No'], [1, 'Yes']]) + row(55, 11, 'cupboards', 'Cupboards') + row(66.9, 11.6, 'tv', 'TV in the room', [[0, 'No'], [1, 'Yes']]) + '<div class="go"><button type="button">That\u2019s my room</button></div>';
  const show = () => { if (!H.cupboards && H.mirror === 2) H.mirror = 1; for (const f of $('page').querySelectorAll('fieldset')) { const id = f.dataset.id; f.disabled = id === 'glass' && !H.bath; for (const b of f.querySelectorAll('[data-v]')) b.setAttribute('aria-pressed', String(+b.dataset.v === H[id] && !f.disabled)); const o = f.querySelector('output'); if (o) { o.textContent = H[id]; f.querySelector('[data-d="-1"]').disabled = !H[id]; f.querySelector('[data-d="1"]').disabled = H[id] > 5; } } };
  $('page').onclick = e => { const b = e.target.closest('button'), f = b?.closest('fieldset'); if (!f || f.disabled) return; const id = f.dataset.id; if (b.dataset.v) { H[id] = +b.dataset.v; if (id === 'mirror' && H.mirror === 2 && !H.cupboards) H.cupboards = 1; } else H[id] = Math.max(0, Math.min(6, H[id] + +b.dataset.d)); snd.click?.(); show(); }; show();
  $('page').querySelector('.go button').onclick = () => { snd.creak?.(null); $('page').onclick = null; begin(); };
}

// ---- downloads: what marking needs first; the hands and the ghost come quietly while you mark
const X = 'https://cdn.jsdelivr.net/npm/@8thwall/engine-binary@1.0.0/dist/', MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/', FIRST = [[X + 'xr.js', 1036695], [X + 'xr-slam.js', 5538007]], LATER = [[MP + 'vision_bundle.mjs', 137735], [MP + 'wasm/vision_wasm_internal.js', 204284], [MP + 'wasm/vision_wasm_internal.wasm', 9574032], ['https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task', 7819105], ['https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite', 249537], ['./props.glb', 1256620], ['./ghost.glb', 8991352]];
export const down = { got: 0, all: FIRST.reduce((s, f) => s + f[1], 0), first: null, later: null };
async function pull([url], count) { for (let i = 0; i < 3; i++) { let n = 0; try { const r = await fetch(url), b = r.body.getReader(); if (!r.ok) throw 0; for (;;) { const { done, value } = await b.read(); if (done) return true; n += value.length; if (count) down.got += value.length; } } catch { if (count) down.got -= n; await sleep(1 + i); } } return false; }
function fetching() { down.first ||= Promise.all(FIRST.map(f => pull(f, true))); }
const later = () => { down.later ||= (async () => { const ok = []; for (const f of LATER) ok.push(await pull(f)); return ok.every(Boolean); })(); };
const LINES = ['Put all the lights on.', 'Shut every door and cupboard.', 'She does not like being measured.'];
function loading() {
  S.step = 'loading'; $('page').innerHTML = '<div class="on carved" id="load"><h2>Waking the house</h2><div id="drip" role="progressbar" aria-valuemin="0" aria-valuemax="100"><i></i></div><p id="line"></p></div>'; const bar = $('drip'), t0 = performance.now(); let shown = 0, on = true;
  (async () => { while (on) { const real = Math.min(1, down.got / down.all) * .82 + (S.opened ? .18 : 0); shown += (real - shown) * .35; bar.firstChild.style.transform = `scaleX(${shown})`; bar.setAttribute('aria-valuenow', Math.round(shown * 100)); $('line').textContent = down.got < down.all ? LINES[((performance.now() - t0) / 2600 | 0) % LINES.length] : S.opened ? LINES[0] : 'Tap Allow when it asks for the camera.'; await sleep(.12); } })(); return () => { on = false; };
}
export async function begin(fake) {
  const stop = loading(); fetching(); const kit = { setup: (c, gl) => { if (gl) c.dataset.walk = 1; return View.setup(c, gl); }, frame, lost: () => revive(kit) }; view.sharp = 1.5; await S.moving;
  if (!fake && !/[?&]turn/.test(location.search)) { try { await down.first; const slow = sleep(60).then(() => { throw new Error('slow'); }); await Promise.race([Eye.fetchEngine(), slow]); await Eye.walk($('world'), kit); } catch (e) { eye.why = Eye.words(e); eye.mode = ''; const c = $('world').cloneNode(); delete c.dataset.walk; $('world').replaceWith(c); } }
  if (!eye.mode) { try { kit.source = fake; kit.turned = true; await Eye.turn($('world'), kit); } catch (e) { stop(); $('page').innerHTML = '<div class="on carved" id="load"><h2>The camera is off</h2><p>Tap Allow when your phone asks.</p></div><div class="go"><button type="button">Try again</button></div>'; $('page').querySelector('button').onclick = () => location.reload(); throw e; } }
  S.opened = true; if (!fake) await sleep(.5); stop(); threads = new Threads(view.scene); $('board').classList.add('gone'); setTimeout(() => { $('board').hidden = true; }, 700); $('ui').hidden = false; if (!fake) later(); run().catch(e => { S.err = String(e?.stack || e); throw e; });
}

// An iPhone that runs short of memory throws the whole picture away and hands back an empty one: the camera goes black and stays black. So everything is opened again on a fresh canvas, and the night goes on where it was.
let reviving = null;
export function revive(kit) {
  return reviving ||= (async () => {
    const t0 = performance.now(); S.lost = (S.lost || 0) + 1; Game.g.log.push('picture lost'); $('dark').hidden = false; view.hold = true; view.sharp = S.lost > 1 ? 1 : 1.25; S.catch = null;
    try {
      const open = kit.turned ? Eye.turn : Eye.walk; let tries = 0, c;
      do { if (++tries > 3) throw new Error('lost again'); c = $('world').cloneNode(); delete c.dataset.walk; await Eye.end(); $('world').replaceWith(c); await Promise.race([open(c, kit), sleep(25).then(() => { throw new Error('slow'); })]); await View.refill(); } while (view.renderer.getContext().isContextLost()); view.hold = false; if (Hand.lost()) await Hand.again(); Game.g.log.push(`picture back in ${Math.round(performance.now() - t0)}ms`);
    } catch (e) { S.err = String(e?.stack || e); $('dark').innerHTML = '<h2>The dark took your light</h2><button type="button">Light it again</button>'; $('dark').querySelector('button').onclick = () => location.reload(); return; }
    $('dark').hidden = true; reviving = null;
  })();
}

// ---- each camera picture
let threads, last = 0, frames = 0, fpsAt = 0, helper, busy = false, nextLook = 0, turnTry = 0, idle = 0; export const room = new Room();
const back = q => { if (q.did === 'more') return; if (q.did === 'learn') { const t = S.things.find(t => t.id === q.id); if (t) t.points = q.points; return; } busy = false; for (const id of q.asked) { const t = room.things.find(t => t.id === id); if (!t) continue; const f = q.found.find(f => f.id === id); if (f && t.unit) f.o.t = f.o.t.map(v => v * t.unit); /* the pictures were learned before the true sizes were known */ if (f && q.stamp.now > t.born && room.believe(t, f.o, q.stamp)) t.miss = 0; else t.miss = (t.miss || 0) + 1; } };
const lessons = {}, work = m => { if (m.do === 'learn') lessons[m.id] = [m]; else if (m.do === 'more') (lessons[m.id] ||= []).push(m); if (helper === undefined) { try { helper = new Worker(new URL('./spot-worker.js', import.meta.url), { type: 'module' }); helper.onmessage = e => back(e.data); helper.onerror = () => { helper = null; busy = false; }; } catch { helper = null; } } if (helper) helper.postMessage(m); else import('./spot.js').then(s => setTimeout(() => back(s.handle(m)), 0)); };
// The map of the room is worked out beside everything else, again and again as more is seen.
let mapper, mapping = null, mapAt = 0, mapKeys = 0; const chart = (rounds = 6) => { const j = !mapping && room.job(); return mapping || (j ? mapping = new Promise(ok => { const n = room.keys.at(-1).now, done = m => { mapping = null; mapKeys = n; if (m) room.learn(m); ok(!!m); }; if (mapper === undefined) { try { mapper = new Worker(new URL('./map-worker.js', import.meta.url), { type: 'module' }); mapper.onerror = () => { mapper = null; mapping = null; ok(false); }; } catch { mapper = null; } } if (mapper) { mapper.onmessage = e => done(e.data); mapper.postMessage({ ...j, rounds }); } else import('./map.js').then(m => done(m.solve(j.things, j.keys, j.was, rounds)), () => done(null)); }) : Promise.resolve(false)); };
const live = t => room.shown(t) > .15;
const copy = i => ({ width: i.width, height: i.height, data: i.data });
function frame({ image, texture, map, now }) {
  const dt = Math.min(.1, (now - last) / 1000 || .016); last = now; frames++; if (now - fpsAt > 1000) { eye.fps = Math.round(frames * 1000 / (now - fpsAt)); frames = 0; fpsAt = now; }
  if (image) S.image = image; S.fresh = image; const cam = view.camera, P5 = cam.projectionMatrix.elements;
  View.picture({ map, texture }, eye.w || image?.width || 1, eye.h || image?.height || 1); { const tall = image ? image.width / image.height : .75, ty = P5[5] / P5[0] < tall ? 1 / P5[5] : 1 / P5[0] / tall; S.tan = [ty * tall, ty]; }
  eye.raw = { p: cam.position.toArray(), q: cam.quaternion.toArray() }; const q = room.step(eye.raw, eye.tracking, now); cam.position.set(0, 0, 0); cam.quaternion.fromArray(q); cam.updateMatrixWorld(true); // the phone is always the middle; things are placed around it
  const d = V(0, 0, -1).applyQuaternion(cam.quaternion); S.yaw = Math.atan2(d.x, -d.z) * 57.3; try { snd.turn(S.yaw); } catch { /* no sound yet */ }
  if (!threads || !$('dark').hidden) return; if (image) S.catch?.(image, q, now);
  if (image && !busy && now > nextLook && room.things.length && $('photo').hidden) { nextLook = now + 90; busy = true; const wanted = t => !!S.game && !!room.want?.includes(t.id), seen = t => { const g = room.at(t), p = P.see(q, S.tan, P.put(g, t.top, t.w / 2, t.h / 2)); return (room.sure(t) ? 0 : 2) + (p[2] > 0 ? Math.hypot(p[0] - .5, p[1] - .5) : 3) + (t.asked || 0) * -.4 - (wanted(t) ? 4 : 0); }, list = [...room.things].sort((a, b) => seen(a) - seen(b)); list.forEach((t, i) => { t.asked = i < 3 ? 0 : (t.asked || 0) + 1; }); /* the tracker can lose its sense of direction: a bed that stays unfound is also looked for turned the other ways */ const lost = list.slice(0, 3).some(t => t.top && (t.miss || 0) > 8), twist = !lost ? (turnTry = 0) : room.things.some(t => t.top && wanted(t)) || !S.game || ++idle % 3 === 0 ? turnOf(turnTry++) : 0, ask = twist ? list.filter(t => t.top) : list.slice(0, 3); work({ do: 'look', image: copy(image), q, tan: S.tan, twist, stamp: room.stamp(now), list: ask.map(t => ({ id: t.id, a: room.at(t).a, guess: room.sure(t) > .15 ? (o => ({ a: o.a, t: o.t.map(v => v / (t.unit || 1)) }))(room.at(t)) : null, tight: room.sure(t) > .4 && !(room.me && room.me.jump !== room.jump) && (t.miss || 0) < 2 })) }); }
  if (now > mapAt && !mapping && room.keys.length && room.keys.at(-1).now !== mapKeys) { mapAt = now + (S.game ? 6000 : 3000); chart(); }
  threads.begin(cam); for (const t of room.things) { const o = room.draw(t, dt, now); t.r = { x: o.t[0], y: o.t[1], z: o.t[2], u: [Math.cos(o.a), Math.sin(o.a)], w: t.w, h: t.h, deep: 0 }; } if (S.game) { threads.end(); Game.frame(image, dt, now); return; } S.tick?.(dt, now); threads.end();
}
// The thread around a real thing, exactly through the corners the player saw in the picture.
const trace = (t, faint) => { const c = t.quad.map(p => P.put(t.show, t.top, ...p)); for (let i = 0; i < 4; i++) threads.line(c[i], c[(i + 1) % 4], faint); };
const mapOf = (o, t) => { const at = (s, v) => { const e = P.see(room.q, S.tan, P.put(o, t.top, s * t.w, v * t.h)); return [e[0] * e[2], e[1] * e[2], e[2]]; }, a = at(0, 0), l = p => p.map((v, i) => v - a[i]); return { a, b: l(at(1, 0)), c: l(at(0, 1)) }; };

// ---- one picture for each thing
// The outline to aim with: corners bottom left, bottom right, top right, top left, as parts of the free part of the screen.
const GUIDE = { door: [[.25, .97], [.75, .97], [.77, .05], [.23, .05]], cupboard: [[.17, .95], [.83, .95], [.85, .06], [.15, .06]], mirror: [[.24, .82], [.76, .82], [.76, .2], [.24, .2]], tv: [[.12, .7], [.88, .7], [.88, .32], [.12, .32]] };
const HINT = { door: 'Fit all of it in the outline.', cupboard: 'Fit it in the outline. Some may stick out.', mirror: 'Fit it in the outline. Stand a little to the side.', tv: 'Fit it in the outline.' }, SIZE = { door: { h: 2.03 }, cupboard: { h: 2 }, mirror: { h: .8 }, tv: { w: 1 } }, SHAPE = { door: [.32, .95], cupboard: [.18, 3], mirror: [.2, 4], tv: [1.2, 2.3] };
const pips = () => { $('pips').innerHTML = S.things.map(t => `<i class="${t.quad || t.skip ? 'done' : t === S.now ? 'now' : ''}"></i>`).join(''); };
const free = () => { const top = 14, end = $('ui').getBoundingClientRect().top - 14; return { x: 0, y: top, w: innerWidth, h: end - top }; }, line = p => 'M' + p.map(c => c.map(v => v.toFixed(1)).join(' ')).join('L') + 'Z';
const outline = kind => { const f = free(); return GUIDE[kind].map(([x, y]) => [f.x + x * f.w, f.y + y * f.h]); };
const inPicture = ([x, y]) => [(x / innerWidth - .5) * view.fit.x + .5, (y / innerHeight - .5) * view.fit.y + .5];
let shotTo, shotScene; // the whole camera picture, sharp, for the still
function photograph() { const { renderer, scene } = view, b = scene.children.find(o => o.renderOrder === -100), u = b.material.uniforms, H = Math.min(1280, Math.max(eye.w || 0, eye.h || 0) || 1024), W = Math.round(H * S.image.width / S.image.height), res = u.uRes.value.clone(), fit = u.uFit.value.clone(); if (!shotTo || shotTo.width !== W) { shotTo = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false }); shotScene = new THREE.Scene(); const m = new THREE.Mesh(b.geometry, b.material); m.frustumCulled = false; shotScene.add(m); }
  u.uRes.value.set(W, H); u.uFit.value.set(1, 1); renderer.resetState(); renderer.setRenderTarget(shotTo); renderer.render(shotScene, view.camera); const d = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(shotTo, 0, 0, W, H, d); renderer.setRenderTarget(null); renderer.resetState(); u.uRes.value.copy(res); u.uFit.value.copy(fit); const c = document.createElement('canvas'); c.width = W; c.height = H; const im = new ImageData(W, H); for (let y = 0; y < H; y++) im.data.set(d.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; c.getContext('2d').putImageData(im, 0, 0); return c; }
const picture = image => { try { return photograph(); } catch (e) { S.shotWhy = String(e); const c = document.createElement('canvas'); c.width = image.width; c.height = image.height; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(image.data), image.width, image.height), 0, 0); return c; } };
const crisp = ({ data, width: W, height: H }) => { let s = 0; for (let y = 8; y < H - 8; y += 3) for (let x = 8; x < W - 8; x += 3) { const i = (y * W + x) * 4 + 1; s += Math.abs(data[i] - data[i + 4]) + Math.abs(data[i] - data[i + W * 4]); } return s; };
// The tap shakes the phone, so the sharpest of the next few pictures is taken.
const capture = () => new Promise(ok => { let best = null, n = 0; const t0 = performance.now(); S.catch = (image, q, now) => { const c = crisp(image); if (!best || c > best.c * 1.03) best = { c, image: copy(image), q, tan: S.tan, stamp: room.stamp(now), still: picture(image) }; if (++n >= 4 || performance.now() - t0 > 450) { S.catch = null; ok(best); } }; });
async function aim(t) { S.step = 'aim ' + t.id; $('ui').classList.add('slim'); say(t.name, HINT[t.kind]); $('guide').removeAttribute('hidden'); let seen; const tune = () => { seen = outline(t.kind); const d = line(seen); /* the panel shrinks at the tap, so remember what the player saw */ for (const p of $('guide').children) p.setAttribute('d', d); }; const a = ask(['Take picture', 'Not here']); tune(); addEventListener('resize', tune); const no = await a; $('ui').classList.remove('slim'); removeEventListener('resize', tune); const at = seen.map(inPicture); $('guide').setAttribute('hidden', ''); if (no) return null; const s = await capture(); $('flash').classList.remove('go2'); void $('flash').offsetWidth; $('flash').classList.add('go2'); snd.knock?.(null, 1); return { ...s, at }; }
// The still picture: the frame has jumped onto the real edges. Drag a corner or a side only if it is off.
async function adjust(t, s) {
  S.step = 'fit ' + t.id; $('photo').hidden = false; $('ui').classList.add('slim'); const can = $('still'), svg = $('photo').querySelector('svg'), dots = [...svg.querySelectorAll('circle')], lens = $('lens'), lx = lens.getContext('2d'); say(t.name, 'Is the red frame on it? Drag a corner if not.'); const done = ask(['Yes', 'Again']); let q4 = s.at, box, hold = null;
  const place = () => { const f = free(), r = s.still.width / s.still.height, h = Math.min(f.h * .9, f.w * .84 / r), w = h * r; box = { x: (innerWidth - w) / 2, y: f.y + (f.h - h) / 2, w, h }; can.width = s.still.width; can.height = s.still.height; can.getContext('2d').drawImage(s.still, 0, 0); Object.assign(can.style, { left: box.x + 'px', top: box.y + 'px', width: w + 'px', height: h + 'px' }); }, screen = p => [box.x + p[0] * box.w, box.y + p[1] * box.h];
  const paint = () => { const c = q4.map(screen), d = line(c); for (const p of svg.querySelectorAll('path')) p.setAttribute('d', d); dots.forEach((o, i) => { o.setAttribute('cx', c[i][0]); o.setAttribute('cy', c[i][1]); o.classList.toggle('held', !!hold && hold.who.includes(i)); }); S.q4 = q4.map(p => p.map(v => +v.toFixed(3))); };
  const zoom = p => { const [x, y] = [p[0] * s.still.width, p[1] * s.still.height], r = s.still.width * .075, c = screen(p); lx.fillStyle = '#070504'; lx.fillRect(0, 0, 240, 240); lx.drawImage(s.still, x - r, y - r, r * 2, r * 2, 0, 0, 240, 240); lx.strokeStyle = '#e0301f'; lx.lineWidth = 4; const k = q4.map(v => [(v[0] - p[0]) * s.still.width / r * 120 + 120, (v[1] - p[1]) * s.still.height / r * 120 + 120]); lx.beginPath(); k.forEach((v, i) => i ? lx.lineTo(...v) : lx.moveTo(...v)); lx.closePath(); lx.stroke(); Object.assign(lens.style, { display: 'block', left: (c[0] < innerWidth / 2 ? innerWidth - 134 : 14) + 'px', top: '14px' }); };
  place(); addEventListener('resize', place); paint(); const to = snap(s.image, s.q, s.tan, q4, SHAPE[t.kind]), from = q4, t0 = performance.now(); if (to !== from) for (;;) { const k = Math.min(1, (performance.now() - t0) / 320), e = 1 - (1 - k) ** 3; if (hold) break; q4 = from.map((p, i) => p.map((v, j) => v + (to[i][j] - v) * e)); paint(); if (k === 1) break; await new Promise(requestAnimationFrame); }
  const el = $('photo'), dist = (p, a, b) => { const l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, k = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l)); return Math.hypot(p[0] - a[0] - k * (b[0] - a[0]), p[1] - a[1] - k * (b[1] - a[1])); };
  el.onpointerdown = e => { const p = [e.clientX, e.clientY], c = q4.map(screen), near = c.map((v, i) => [Math.hypot(v[0] - p[0], v[1] - p[1]), i]).sort((a, b) => a[0] - b[0])[0]; let who = [near[1]]; if (near[0] > 52) { const side = [0, 1, 2, 3].map(i => [dist(p, c[i], c[(i + 1) % 4]), i]).sort((a, b) => a[0] - b[0])[0]; if (side[0] > 70) return; who = near[0] < side[0] + 24 ? who : [side[1], (side[1] + 1) % 4]; } el.setPointerCapture?.(e.pointerId); hold = { who, x: p[0], y: p[1], q: q4 }; paint(); };
  el.onpointermove = e => { if (!hold) return; const dx = (e.clientX - hold.x) / box.w, dy = (e.clientY - hold.y) / box.h, edge = [10 / box.w, 6 / box.h], x0 = -box.x / box.w + edge[0], x1 = (innerWidth - box.x) / box.w - edge[0]; q4 = hold.q.map((p, i) => hold.who.includes(i) ? [Math.max(x0, Math.min(x1, p[0] + dx)), Math.max(-.12, Math.min(1.12, p[1] + dy))] : p); paint(); zoom(hold.who.length > 1 ? hold.who.reduce((m, i) => [m[0] + q4[i][0] / 2, m[1] + q4[i][1] / 2], [0, 0]) : q4[hold.who[0]]); };
  el.onpointerup = el.onpointercancel = () => { hold = null; lens.style.display = 'none'; paint(); };
  const again = await done; removeEventListener('resize', place); el.onpointerdown = el.onpointermove = el.onpointerup = el.onpointercancel = null; hold = null; lens.style.display = 'none'; el.hidden = true; $('ui').classList.remove('slim'); return again ? null : q4;
}
function remember(t, s, q4) {
  const rays = q4.map(p => P.rayOf(s.q, s.tan, ...p)), o = P.rectangle(rays, false, SIZE[t.kind]); if (!o) return false; const quad = rays.map(r => P.on(o, false, r)); if (quad.some(p => !p) || o.w > 9 || o.h > 9) return false;
  const g = t.kind === 'mirror' || t.kind === 'tv' ? 1.4 : 1.2, m = .02 * Math.min(o.w, o.h); Object.assign(t, { w: o.w, h: o.h, quad, box: [-g, -Math.min(g, .9), o.w + g, o.h + g], hole: t.kind === 'mirror' || t.kind === 'tv' ? [m, m, o.w - m, o.h - m] : null, miss: 0 }); room.add(t, { a: o.a, t: o.t }, s.stamp); work({ do: 'learn', id: t.id, image: s.image, q: s.q, tan: s.tan, o, top: false, box: t.box, hole: t.hole });
  if (/door|cupboard/.test(t.kind)) { const L = t.leaf = new Leaf(), at = (a, b) => { const e = P.see(s.q, s.tan, P.put(o, false, a * o.w, b * o.h)); return [e[0] * e[2], e[1] * e[2], e[2]]; }, a = at(0, 0), l = p => p.map((v, i) => v - a[i]), map = { a, b: l(at(1, 0)), c: l(at(0, 1)) }; L.keep('shut', (x, y) => look(s.image, map, x, y)); L.state = t.state = 'shut'; } return true;
}
// The bed is too big for one picture: stand still, point the dot at each corner, tap. The first corner's picture ties them all together.
const now1 = t => new Promise(ok => { S.catch = (i, q, now) => { S.catch = null; ok({ image: { width: i.width, height: i.height, data: new Uint8ClampedArray(i.data) }, q, tan: S.tan, stamp: room.stamp(now), g: room.things.includes(t) ? room.at(t) : null }); }; });
async function four(t) {
  const N = ['first', 'second', 'third', 'last'], BED = .9; let pts = [], got = [], sorry = ''; const drop = () => { room.things = room.things.filter(o => o !== t); t.quad = null; pts = []; got = []; }, dot = () => [innerWidth / 2, innerHeight * .4], ring = () => { const [x, y] = dot(), d = `M${x - 17} ${y}a17 17 0 1 0 34 0a17 17 0 1 0-34 0M${x - .1} ${y}h.2`; for (const p of $('guide').children) p.setAttribute('d', d); };
  for (;;) {
    S.step = 'corner bed'; S.corners = pts.length; $('ui').classList.add('slim'); say(pts.length ? `Now the ${N[pts.length]} corner` : 'Your bed', sorry || (pts.length ? pts.length === 1 ? 'Stay where you are and turn. Point at the next one.' : 'If it is hidden, point where it should be.' : 'Stand where you can see it. Point the dot at a corner.')); sorry = '';
    const a = ask([`Mark corner ${pts.length + 1}`, pts.length ? 'Undo' : 'Not here']); $('guide').removeAttribute('hidden'); ring(); addEventListener('resize', ring);
    S.tick = () => { if (!pts.length) return; const g = t.show, c = pts.map(p => P.put(g, true, ...p)), e = P.on(g, true, P.rayOf(room.q, S.tan, ...inPicture(dot()))); for (let i = 1; i < c.length; i++) threads.line(c[i - 1], c[i]); if (e && Math.hypot(e[0] - pts.at(-1)[0], e[1] - pts.at(-1)[1]) < 5) { threads.line(c.at(-1), P.put(g, true, ...e), true); if (pts.length === 3) threads.line(P.put(g, true, ...e), c[0], true); } };
    const no = await a, at = inPicture(dot()); removeEventListener('resize', ring); if (no) { $('guide').setAttribute('hidden', ''); if (!pts.length) { S.tick = null; $('ui').classList.remove('slim'); return false; } pts.pop(); got.pop(); if (!pts.length) drop(); continue; }
    const s = await now1(t), r = P.rayOf(s.q, s.tan, ...at); if (r[1] > -.12) { sorry = 'Lower. Point at the top of the bed.'; continue; }
    if (!pts.length) { const o = { a: Math.atan2(r[0], -r[2]), t: r.map(v => v * BED / -r[1]) }; Object.assign(t, { w: 0, h: 0, miss: 0 }); room.add(t, o, s.stamp); s.g = o; pts.push([0, 0]); work({ do: 'learn', id: t.id, image: s.image, q: s.q, tan: s.tan, o, top: true, box: [-2.6, -2.6, 2.6, 2.6] }); }
    else { const p = P.on(s.g, true, r); if (!p || Math.hypot(...p) > 6) { sorry = 'Lower. Point at the top of the bed.'; continue; } if (pts.some(o => Math.hypot(o[0] - p[0], o[1] - p[1]) < .3)) { sorry = 'That corner is done. Point at another one.'; continue; } pts.push(p); }
    got.push(s); snd.knock?.(null, 1); if (pts.length < 4) continue;
    const g = s.g, o = P.lying(pts.map(p => P.put(g, true, ...p))); if (!o || Math.max(o.w, o.h) > 4.5 || Math.min(o.w, o.h) < .4) { sorry = 'Those corners do not make a bed. Once more.'; drop(); continue; }
    const [u, v] = P.back2(g, true, o.t), da = o.a - g.a, m = .15; Object.assign(t, { w: o.w, h: o.h, quad: o.quad, box: [-m, -m, o.w + m, o.h + m], hole: null, miss: 0 }); room.add(t, { a: o.a, t: o.t }, s.stamp); t.born = last;
    got.forEach((c, i) => work({ do: i ? 'more' : 'learn', id: t.id, image: c.image, q: c.q, tan: c.tan, o: { a: c.g.a + da, t: P.put(c.g, true, u, v) }, top: true, box: t.box }));
    $('guide').setAttribute('hidden', ''); S.step = 'fit bed'; say(t.name, 'Is the red line around it?'); S.tick = () => { if (room.sure(t)) trace(t); }; const again = await ask(['Yes', 'Again']); S.tick = null; if (!again) { await below(t); $('ui').classList.remove('slim'); return true; } $('ui').classList.remove('slim'); drop();
  }
}
// How high the bed is, and the gap under it: she needs to know where she can hide. The dot meets the upright side of the bed that faces us.
function side(t, r) { const g = room.at(t), c = [[0, 0], [t.w, 0], [t.w, t.h], [0, t.h]].map(p => P.put(g, true, ...p)), mid = P.put(g, true, t.w / 2, t.h / 2); let best = null; for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4], e = [b[0] - a[0], b[2] - a[2]], l = Math.hypot(...e); let n = [-e[1] / l, e[0] / l]; if ((mid[0] - a[0]) * n[0] + (mid[2] - a[2]) * n[1] > 0) n = n.map(v => -v); const d = r[0] * n[0] + r[2] * n[1], k = (a[0] * n[0] + a[2] * n[1]) / d; if (d > -.08 || !(k > 0)) continue; const x = r[0] * k, z = r[2] * k, u = ((x - a[0]) * e[0] + (z - a[2]) * e[1]) / l, y = r[1] * k; if (u < -.35 || u > l + .35) continue; if (!best || k > best.k) best = { k, i, u, down: a[1] - y, a, b }; } return best; }
async function below(t) {
  const dot = () => [innerWidth / 2, innerHeight * .4], ring = () => { const [x, y] = dot(), d = `M${x - 17} ${y}a17 17 0 1 0 34 0a17 17 0 1 0-34 0M${x - .1} ${y}h.2`; for (const p of $('guide').children) p.setAttribute('d', d); };
  S.step = 'under bed'; say('Under the bed', 'Is there an open gap a cat could walk into?'); const gap = !await ask(['Yes, a gap', 'No, closed']); let floor = 0, low = 0, sorry = '';
  const point = async (label, text) => { S.step = label; for (;;) { say('Under the bed', sorry || text); sorry = ''; $('guide').removeAttribute('hidden'); ring(); addEventListener('resize', ring); S.tick = () => { if (!room.sure(t)) return; trace(t, true); const s = side(t, P.rayOf(room.q, S.tan, ...inPicture(dot()))); if (s && s.down > 0 && s.down < 1.1) { const dn = p => [p[0], p[1] - s.down, p[2]]; threads.line(dn(s.a), dn(s.b)); threads.line(s.a, dn(s.a), true); threads.line(s.b, dn(s.b), true); } }; const no = await ask(['Mark', 'Skip']); S.tick = null; removeEventListener('resize', ring); $('guide').setAttribute('hidden', ''); if (no) return 0; const s = room.sure(t) ? side(t, P.rayOf(room.q, S.tan, ...inPicture(dot()))) : null; if (s && s.down > .04 && s.down < 1.1) { snd.knock?.(null, 1); return s.down; } sorry = 'Point at the side of the bed that faces you.'; } };
  floor = await point('floor bed', 'Put the red line where the bed meets the floor.'); if (gap) low = await point('gap bed', 'Now put the line on the bottom edge of the bed.'); t.tall = floor > .15 ? floor : .5; t.gap = gap ? Math.max(.14, Math.min(t.tall - .08, low > .05 && low < t.tall ? t.tall - low : .25)) : 0;
}
async function one(t) {
  S.now = t; t.skip = false; t.top = t.kind === 'bed'; room.things = room.things.filter(o => o !== t); t.quad = null; pips(); let sorry = '';
  if (t.id === 'glass') { S.step = 'walk glass'; say('Go into the bathroom', 'Light on. Stand facing the mirror.'); if (await ask(['I\u2019m there', 'Not here'])) { t.skip = true; return; } }
  if (t.top) { t.skip = !await four(t); pips(); return; }
  for (;;) { const a = aim(t); if (sorry) say(t.name, sorry); const s = await a; if (!s) { t.skip = true; break; } const q = await adjust(t, s); if (!q) continue; if (remember(t, s, q)) break; sorry = 'That frame was too crooked. Once more.'; } pips();
}

// ---- the whole house, one thing after another
function plan() { const H = S.has, a = [{ id: 'door', kind: 'door', name: 'The room door' }]; for (let i = 1; i <= H.cupboards; i++) a.push({ id: 'cup' + i, kind: 'cupboard', name: H.cupboards > 1 ? `Cupboard ${i}` : 'The cupboard' }); if (H.mirror) a.push({ id: 'mirror', kind: 'mirror', name: 'The mirror' }); if (H.tv) a.push({ id: 'tv', kind: 'tv', name: 'The TV' }); a.push({ id: 'bed', kind: 'bed', name: 'Your bed' }); if (H.bath) { a.push({ id: 'bathdoor', kind: 'door', name: 'Bathroom door' }); if (H.glass) a.push({ id: 'glass', kind: 'mirror', name: 'Bathroom mirror' }); } S.things = a; }
async function check() {
  S.step = 'check'; S.now = null; pips(); const all = room.things, seen = {}; let next = 0; say('Now look around', all.some(t => t.leaf) ? 'Look at each thing and watch the little map. Then open a door.' : 'Look at each thing and watch the little map.');
  S.tick = (dt, now) => { const r = P.rayOf(room.q, S.tan, .5, .45), look2 = S.fresh && now > next; if (look2) next = now + 160; for (const t of all) { if (look2) Plan.draw(room, room.q); const see = live(t); if (t.trick) { t.trick.visible = see; t.trick.position.fromArray(t.show.t); t.trick.rotation.y = -t.show.a; t.trick.tick?.(now); } else if (see) trace(t, t.state !== 'open'); const p = see && P.on(t.show, t.top, r), on = p && p[0] > 0 && p[0] < t.w && p[1] > 0 && p[1] < t.h;
      if (look2 && t.leaf && !room.exact(t)) t.leaf.was = null; else if (look2 && t.leaf) { const map = mapOf(room.at(t), t), im = S.fresh, s = t.leaf.step(now, (x, y) => look(im, map, x, y)); if (s) { t.state = s; say(s === 'open' ? `${t.name} is open` : `${t.name} is shut`, ''); if (s === 'open') snd.door?.(sound(t)); else snd.knock?.(sound(t), 2); } }
      seen[t.id] = on ? (seen[t.id] || 0) + dt : 0; if (seen[t.id] > .7 && !t.done) { t.done = true; if (t.kind === 'mirror') { t.trick = cracks(t); view.scene.add(t.trick); snd.glass?.(); } else if (t.kind === 'tv') { t.trick = snow(t); view.scene.add(t.trick); setTimeout(() => snd.speak?.(sound(t), SEE), 1100); } else if (t.kind === 'bed') snd.creak?.(sound(t)); else snd.knock?.(sound(t), 3); } } };
  const a = await ask(['Everything fits', 'Fix something']); S.tick = null; for (const t of all) { if (t.trick) wipe(t.trick); t.trick = null; t.done = false; } Plan.hide(); if (!a) { say('One moment', ''); await chart(16); await chart(16); room.settle(); keep(); return true; }
  say('What is off?', ''); const i = await ask(['Nothing', ...S.things.map(t => t.name)]); if (i) { await one(S.things[i - 1]); keep(); } return false;
}
const SEE = '../../house/voice/see', sound = t => { const c = P.put(t.show, t.top, t.w / 2, t.h / 2), s = snd.spot(Math.atan2(c[0], -c[2]) * 57.3, Math.max(.6, Math.hypot(c[0], c[2]))); setTimeout(() => { try { s.end(); } catch { /* quiet */ } }, 4000); return s; };
const keep = () => Marks.save(S.has, S.things, room, lessons);
// Last time's marks: where the things are now is not known yet; each is found again by its picture.
function restore(m) {
  S.things = m.things.map(({ shut, open, place, ...t }) => { if (place) { room.add(t, place, { path: room.path, jump: -1, gone: room.gone, now: -1e9 }); t.loose = true; t.unit = t.scale || 1; t.fixed = !!t.scale; if (shut) { t.leaf = new Leaf(); Object.assign(t.leaf, { shut, open: open || null, state: 'shut' }); t.state = 'shut'; } } return t; }); for (const l of m.lessons) work(l); if (m.map) room.recall(m.map); S.old = null;
}
async function run() {
  snd.voice?.([SEE]); const t0 = performance.now(); if (S.old) restore(S.old); else { plan(); for (const t of S.things) await one(t); } S.took = Math.round((performance.now() - t0) / 1000); keep(); $('still').width = $('still').height = 0; shotTo?.dispose(); shotTo = null; /* the big stills are let go before the game comes in */ Game.ready(snd).catch(() => {}); while (!await check());
  S.step = 'end'; S.house = { things: S.things.map(({ id, kind, w, h, quad, state, skip, tall, gap }) => ({ id, kind, w, h, quad, state, skip, tall, gap })) }; if (!S.things.some(t => t.top && !t.skip)) { say('She needs a bed', 'The game is played around it.'); await ask(['Mark the bed']); await one(S.things.find(t => t.kind === 'bed')); keep(); return run2(); } return run2();
}
async function run2() {
  for (;;) { S.step = 'end'; const bath = S.things.some(t => /bathdoor|glass/.test(t.id) && !t.skip); say('Your room is ready', 'Keep a light on so she can find you. The screen makes it night. Clear the floor around the bed.'); S.tick = (dt, now) => { for (const t of room.things) if (live(t)) trace(t, true); }; const list = bath ? ['Room and bathroom', 'Only the room', 'Fix a mark'] : ['Start', 'Fix a mark'], i = await ask(list); if (list[i] === 'Fix a mark') { S.tick = null; say('What is off?', ''); const n = await ask(S.things.map(t => t.name)); await one(S.things[n]); keep(); continue; } S.tick = null; await Game.play({ S, room, snd, say, ask, look, mapOf, leaf: look, bath: bath && i === 0, inPicture }); }
}
window.lab = { revive, Game, S, eye, view, View, Eye, room, things: {}, hand: { seen: false, ms: 0, cutMs: 0, grip: 0 }, P, begin, down };
title();
