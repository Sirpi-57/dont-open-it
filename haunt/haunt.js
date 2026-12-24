// The haunted house, first part: ask what the room has, let the player mark it, and learn its doors.
import * as THREE from 'three';
import * as Eye from '../lab/eye.js';
import * as View from '../lab/view.js';
import { Home } from '../lab/home.js';
import * as snd from '../house/sound.js';
import * as M from './marks.js';
import { Leaf, look } from './leaf.js';
import { Threads, cracks, snow, wipe, loupe } from './paint.js';
const { eye } = Eye, { V, view } = View, $ = id => document.getElementById(id), sleep = s => new Promise(r => setTimeout(r, s * 1000)), AIM = .42;
export const S = { step: 'title', has: { bath: 1, mirror: 1, glass: 1, cupboards: 1, tv: 0 }, floor: 0, things: [], tick: null, plane: 0, spot: V(), wait: '' };
const say = (h, t = '') => { if ($('head').textContent !== h) $('head').textContent = h; if ($('text').textContent !== t) $('text').textContent = t; };
const ask = list => new Promise(ok => { $('row').replaceChildren(...list.map((n, i) => { const b = document.createElement('button'); b.textContent = n; b.className = i ? 'alt' : 'main'; b.onclick = () => { snd.click?.(); $('row').replaceChildren(); ok(i); }; return b; })); });

// ---- the board
const row = (top, high, id, name, opts) => `<fieldset class="on" style="top:${top}%;height:${high}%" data-id="${id}"><legend class="carved">${name}</legend><div class="pick">${opts ? opts.map(([v, t]) => `<button type="button" data-v="${v}">${t}</button>`).join('') : '<button type="button" class="num" data-d="-1" aria-label="One less">\u2212</button><output class="carved" aria-live="polite"></output><button type="button" class="num" data-d="1" aria-label="One more">+</button>'}</div></fieldset>`;
function title() {
  $('page').innerHTML = `<div class="on carved" id="title"><small>Welcome to the</small><h1>Haunted House</h1></div><div class="on carved" id="warn"><p>Your own room becomes the house.</p><p>Sound on. Loud noises and flashing lights.</p></div><div class="go"><button type="button">Come in</button></div>`;
  $('page').querySelector('.go button').onclick = () => { try { snd.start()?.catch?.(() => {}); snd.door(null); } catch { /* no sound */ } S.moving = allow(); fetching(); questions(); };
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
const X = 'https://cdn.jsdelivr.net/npm/@8thwall/engine-binary@1.0.0/dist/', P = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/', FIRST = [[X + 'xr.js', 1036695], [X + 'xr-slam.js', 5538007]], LATER = [[P + 'vision_bundle.mjs', 137735], [P + 'wasm/vision_wasm_internal.js', 204284], [P + 'wasm/vision_wasm_internal.wasm', 9574032], ['https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task', 7819105], ['../room/props.glb', 3432016], ['../ghost.glb', 10318532]];
export const down = { got: 0, all: FIRST.reduce((s, f) => s + f[1], 0), first: null, later: null };
async function pull([url], count) { for (let i = 0; i < 3; i++) { let n = 0; try { const r = await fetch(url), b = r.body.getReader(); if (!r.ok) throw 0; for (;;) { const { done, value } = await b.read(); if (done) return true; n += value.length; if (count) down.got += value.length; } } catch { if (count) down.got -= n; await sleep(1 + i); } } return false; }
function fetching() { down.first ||= Promise.all(FIRST.map(f => pull(f, true))); }
const later = () => { down.later ||= (async () => { const ok = []; for (const f of LATER) ok.push(await pull(f)); return ok.every(Boolean); })(); };
const LINES = ['Put all the lights on.', 'Shut every door and cupboard.', 'Clear the floor. You will be walking.', 'She does not like being measured.'];
function loading() {
  S.step = 'loading'; $('page').innerHTML = '<div class="on carved" id="load"><h2>Waking the house</h2><div id="drip" role="progressbar" aria-valuemin="0" aria-valuemax="100"><i></i></div><p id="line"></p></div>'; const bar = $('drip'), t0 = performance.now(); let shown = 0, on = true;
  (async () => { while (on) { const real = Math.min(1, down.got / down.all) * .82 + (S.opened ? .18 : 0); shown += (real - shown) * .35; bar.firstChild.style.transform = `scaleX(${shown})`; bar.setAttribute('aria-valuenow', Math.round(shown * 100)); $('line').textContent = down.got < down.all ? LINES[((performance.now() - t0) / 2600 | 0) % LINES.length] : S.opened ? LINES[0] : 'Tap Allow when it asks for the camera.'; await sleep(.12); } })(); return () => { on = false; };
}
export async function begin(fake) {
  const stop = loading(); fetching(); const kit = { setup: (c, gl) => { if (gl) c.dataset.walk = 1; return View.setup(c, gl); }, frame }; await S.moving;
  if (!fake && !/[?&]turn/.test(location.search)) { try { await down.first; const slow = sleep(60).then(() => { throw new Error('slow'); }); await Promise.race([Eye.fetchEngine(), slow]); await Eye.walk($('world'), kit); } catch (e) { eye.why = Eye.words(e); eye.mode = ''; const c = $('world').cloneNode(); delete c.dataset.walk; $('world').replaceWith(c); } }
  if (!eye.mode) { try { await Eye.turn($('world'), { ...kit, source: fake }); } catch (e) { stop(); $('page').innerHTML = '<div class="on carved" id="load"><h2>The camera is off</h2><p>Tap Allow when your phone asks.</p></div><div class="go"><button type="button">Try again</button></div>'; $('page').querySelector('button').onclick = () => location.reload(); throw e; } }
  S.opened = true; if (!fake) await sleep(.5); stop(); threads = new Threads(view.scene); glassy = loupe(view.scene, AIM); $('board').classList.add('gone'); setTimeout(() => { $('board').hidden = true; }, 700); $('hud').hidden = $('ui').hidden = false; if (!fake) later(); run().catch(e => { S.err = String(e?.stack || e); throw e; });
}

// ---- each camera picture
let threads, glassy, last = 0, frames = 0, fpsAt = 0; const rays = [];
let helper, first; const work = m => { if (m.do === 'start') first = m; if (helper === undefined) { try { helper = new Worker(new URL('../lab/place-worker.js', import.meta.url), { type: 'module' }); helper.onmessage = e => home.answer(e.data); helper.onerror = () => { if (!helper) return; helper = null; home.busy = false; home.alone = true; if (first) work(first); }; } catch { helper = null; } } if (helper) helper.postMessage(m); else import('../lab/place.js').then(P => setTimeout(() => home.answer(P.handle(m)), 0)); };
export const home = new Home(work);
export const ray = (x = .5, y = AIM) => { const { o, d } = View.ray(x, y); return { o: o.toArray(), d: d.toArray() }; };
function frame({ image, texture, map, now }) {
  const dt = Math.min(.1, (now - last) / 1000 || .016); last = now; frames++; if (now - fpsAt > 1000) { eye.fps = Math.round(frames * 1000 / (now - fpsAt)); frames = 0; fpsAt = now; }
  if (image) S.image = image; S.fresh = image; const cam = view.camera;
  if (eye.mode === 'walk') { const P = cam.projectionMatrix.elements, tall = image ? image.width / image.height : .75, ty = P[5] / P[0] < tall ? 1 / P[5] : 1 / P[0] / tall; eye.raw = { p: cam.position.toArray(), q: cam.quaternion.toArray() }; const o = home.step(eye.raw, { status: eye.tracking, now: performance.now(), picture: image && (() => ({ width: image.width, height: image.height, data: image.data })), tan: [ty * tall, ty], hidden: false }); cam.position.fromArray(o.p); cam.quaternion.fromArray(o.q); cam.updateMatrixWorld(true); }
  View.picture({ map, texture }, eye.w || image?.width || 1, eye.h || image?.height || 1); const d = V(0, 0, -1).applyQuaternion(cam.quaternion); S.yaw = Math.atan2(d.x, -d.z) * 57.3; try { snd.turn(S.yaw); } catch { /* no sound yet */ }
  rays.push({ t: now, ...ray() }); while (rays[0].t < now - 420) rays.shift(); if (!threads) return; threads.begin(cam); finding(); { const b = $('map').getBoundingClientRect(); glassy.show(/^mark/.test(S.step) && !S.wait && $('row').childElementCount > 0, 14 + 54, b.top + 54, 54); } if (!S.wait) S.tick?.(dt, now); threads.end();
}
// A tap shakes the phone, so a mark uses where you pointed just before it.
function steady() { const now = rays.at(-1).t, a = rays.filter(r => r.t < now - 60 && r.t > now - 300), u = a.length ? a : rays.slice(-1), m = k => [0, 1, 2].map(i => u.reduce((s, r) => s + r[k][i], 0) / u.length), d = m('d'), l = Math.hypot(...d); return { o: m('o'), d: d.map(v => v / l) }; }
// When the phone has lost its place, marks would be wrong, so it says what to do and waits.
let told = null; function finding() { const bed = S.things.find(t => t.kind === 'bed' && t.r), far = S.step.includes('glass') || S.step.includes('bath'), lost = eye.mode === 'walk' && S.step !== 'floor' && (eye.tracking !== 'NORMAL' ? 'calm' : bed && !far && home.hide ? 'bed' : '') || ''; if (lost === S.wait) return; if (lost && !told) told = [$('head').textContent, $('text').textContent]; S.wait = lost; $('row').style.visibility = lost ? 'hidden' : ''; if (lost) say(lost === 'bed' ? 'Show me your bed' : 'Slower', lost === 'bed' ? 'Point at the top of it for a moment.' : 'Hold still, and point at something with a pattern.'); else if (told) { say(...told); told = null; } }
const see = r => { const im = S.fresh, cam = view.camera, f = view.fit, m = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), at = (s, t) => { const p = new THREE.Vector4(...M.point(r, s * r.w, t * r.h), 1).applyMatrix4(m); return [.5 * p.w + p.x / 2 * f.x, .5 * p.w - p.y / 2 * f.y, p.w]; }, a = at(0, 0), less = q => q.map((v, i) => v - a[i]), map = { a, b: less(at(1, 0)), c: less(at(0, 1)) }; return (x, y) => look(im, map, x, y); };

// ---- the little drawing that shows which corner to point at
const dot = (x, y) => `<circle cx="${x}" cy="${y}" r="5" fill="#ffb35c" stroke="#1a0b06" stroke-width="2"/><circle cx="${x}" cy="${y}" r="7" fill="none" stroke="#ffb35c" stroke-width="2"><animate attributeName="r" values="6;17" dur="1.1s" repeatCount="indefinite"/><animate attributeName="opacity" values="1;0" dur="1.1s" repeatCount="indefinite"/></circle>`;
const SHAPES = {
  bed: ['<path d="M18 62h54v22H18zM18 62l16-30h54L72 62M72 84l16-30V32"/><path d="M38 38h18l-4 8H33zM62 38h18l-4 8H57z"/>', [[18, 84], [72, 84], [45, 62], [61, 32]]],
  door: ['<path d="M8 90h88M30 90V16h44v74"/><path d="M37 24h30v24H37zM37 56h30v26H37z" opacity=".5"/><circle cx="67" cy="54" r="2.5"/>', [[30, 90], [74, 90], [52, 16], [67, 54]]],
  cupboard: ['<path d="M6 90h92M20 90V18h64v72M52 18v72"/><path d="M47 48v12M57 48v12"/>', [[20, 90], [84, 90], [52, 18]]],
  mirror: ['<path d="M6 90h92"/><path d="M34 20h36v44H34z"/><path d="M42 40l12-12M42 52l20-20" opacity=".5"/><path d="M52 66v22" stroke-dasharray="3 4"/>', [[52, 90], [34, 20], [70, 64]]],
  tv: ['<path d="M6 90h92"/><path d="M20 26h64v36H20z"/><path d="M52 64v24" stroke-dasharray="3 4"/>', [[52, 90], [20, 26], [84, 62]]],
  floor: ['<path d="M8 92L34 48h38l26 44zM20 72h68M44 48l-7 44M60 48l7 44" /><path d="M46 10h14v26H46z"/>', [[52, 74]]],
};
const draw = (kind, i) => { const [p, d] = SHAPES[kind]; $('map').innerHTML = `<g fill="none" stroke="#e9ddc6" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">${p}</g>${d[i] ? dot(...d[i]) : ''}`; };
const pips = () => { $('pips').innerHTML = S.things.map(t => `<i class="${t.r || t.skip ? 'done' : t === S.now ? 'now' : ''}"></i>`).join(''); };

// ---- pointing: one tap for each corner
const FRONT = n => [['Bottom left corner', `Where ${n} meets the floor.`], ['Bottom right corner', 'Along the floor.'], ['Top edge', 'Tilt up to the very top.']];
const HANG = [['The floor under it', 'Where the floor or bed meets that wall.'], ['Its top left corner', ''], ['Its bottom right corner', '']];
const WORDS = { bed: [...FRONT('your side of the bed').slice(0, 2), ['Top of the bed', 'Tilt up to the edge of the mattress.'], ['The far side', 'The edge farthest from you.']], door: [...FRONT('the door'), ['The handle', '']], cupboard: FRONT('it'), hang: HANG };
const WHY = { where: 'I can\u2019t reach that spot. Point again.', 'w small': 'That is too narrow. Try the corners again.', 'w big': 'That is too wide. Try the corners again.', 'h small': 'That is too low. Tilt up more.', 'h big': 'That is too tall. Try again.', 'deep small': 'Point at the edge farthest away.', 'deep big': 'That is too far. Try again.' };
const bedOf = () => S.things.find(t => t.kind === 'bed')?.r, eyeAt = () => view.camera.getWorldPosition(V()).toArray();
const square = () => { const b = S.things.find(t => t.r && /bed|door|cupboard/.test(t.kind)); return b ? M.angle(b.r) : Math.atan2(V(1, 0, 0).applyQuaternion(view.camera.quaternion).z, V(1, 0, 0).applyQuaternion(view.camera.quaternion).x); };
const onCup = q => S.things.filter(t => t.kind === 'cupboard' && t.r).map(t => { const p = M.onWall(q, t.r); return p && { t, off: Math.max(0, -p[0], p[0] - t.r.w) + Math.max(0, -p[1], p[1] - t.r.h) }; }).filter(Boolean).sort((a, b) => a.off - b.off)[0]?.t.r;
// What the taps so far, plus where you point now, make: { r, at, foot }.
function shape(t, marks, q) {
  const a = [...marks, q].filter(Boolean), kind = t.kind, y = S.floor; if (t.way === 'front') {
    const p = a[0] && M.level(a[0], y); if (!p) return {}; if (!a[1]) return { at: p }; const p2 = M.level(a[1], y); if (!p2) return { at: null, a: p }; const r = M.front(p, p2, t.eye || eyeAt()); if (!r) return { at: p2 }; if (!a[2]) return { r, at: p2 };
    const s = M.onWall(a[2], r); if (!s) return { r }; r.h = Math.max(0, s[1]); if (!a[3]) return { r, at: M.point(r, Math.max(0, Math.min(r.w, s[0])), r.h) };
    if (kind === 'bed') { const f = M.level(a[3], y + r.h); if (!f) return { r }; r.deep = Math.max(0, M.local(r, f)[1]); return { r, at: f }; }
    const k = M.onWall(a[3], r); if (!k) return { r }; const h = [Math.max(0, Math.min(r.w, k[0])), Math.max(0, Math.min(r.h, k[1]))]; return { r, knob: h, at: M.point(r, ...h) };
  }
  let base, m = a, foot; if (t.way === 'hang') { foot = a[0] && M.ground(a[0], y, bedOf()); if (!foot) return {}; if (!a[1]) return { at: foot }; const c = a[2] ? [0, 1, 2].map(i => a[1].d[i] + a[2].d[i]) : a[1].d; base = M.wall(foot, square(), t.eye || eyeAt(), c, t.turn || 0); m = a.slice(1); } else { base = a[0] && onCup(a[0]); if (!base) return {}; foot = M.point(base, 0, 0); }
  const p = M.onWall(m[0], base); if (!p) return { foot, base }; if (!m[1]) return { foot, base, at: M.point(base, ...p) }; const r = M.flat(base, m[0], m[1]), e = M.onWall(m[1], base); return { foot, base, r, at: e && M.point(base, ...e) };
}
const need = t => t.way === 'front' ? (/bed|door/.test(t.kind) ? 4 : 3) : t.way === 'hang' ? 3 : 2;
async function point(t) {
  S.now = t; pips(); t.r = null; t.skip = false; S.step = 'mark ' + t.id; if (!t.way) t.way = /bed|door|cupboard/.test(t.kind) ? 'front' : S.has.mirror === 2 && t.id === 'mirror' && S.things.some(c => c.kind === 'cupboard' && c.r) ? 'cup' : 'hang'; let marks = [], note = ''; t.eye = null; t.turn = 0;
  for (;;) {
    const i = marks.length, words = (t.way === 'front' ? WORDS[t.kind] : t.way === 'hang' ? HANG : HANG.slice(1))[i], alts = [i ? 'Back' : 'Not here']; if (!i && t.kind !== 'bed' && t.way === 'front') alts.push('Floor is hidden');
    draw(t.way === 'front' ? t.kind : t.kind === 'tv' ? 'tv' : 'mirror', t.way === 'cup' ? i + 1 : i); say(i ? words[0] : t.name, note || (i ? words[1] : `${words[0]}. ${words[1]}`)); note = '';
    S.tick = () => { const s = shape(t, marks, ray()), b = $('row').firstChild; $('cross').classList.toggle('no', !s.at); if (b) b.disabled = !s.at; if (s.foot && s.base && t.way === 'hang') threads.line(s.foot, [s.foot[0], s.at ? Math.max(s.at[1], s.foot[1] + .3) : s.foot[1] + 1.2, s.foot[2]], true); if (s.r) threads.box(s.r); else for (const m of marks) { const q = t.way === 'front' ? M.level(m, S.floor) : null; if (q) threads.nail(q); } if (s.foot) threads.nail(s.foot); if (s.at) threads.nail(s.at, true); };
    const c = await ask(['Mark', ...alts]); if (c === 1) { if (i) { marks.pop(); continue; } t.skip = true; S.tick = null; return false; } if (c === 2) { t.way = 'hang'; continue; }
    const q = steady(), s = shape(t, marks, q); if (!s.at) { note = i ? WHY.where : 'Point lower, at the floor.'; continue; } if (!i) t.eye = eyeAt();
    const full = i + 1 === need(t), bad = s.r && (full ? M.odd(t.kind, s.r) : t.way === 'front' ? (i === 1 ? M.odd(t.kind, { w: s.r.w }) : i === 2 ? M.odd(t.kind, { h: s.r.h }) : '') : ''); if (bad) { note = WHY[bad]; snd.buzz?.(1); continue; }
    marks.push(q); snd.knock?.(null, 1); snd.buzz?.(1); if (full) { Object.assign(t, { r: s.r, foot: t.way === 'front' ? null : s.foot, knob: s.knob && [s.knob[0] / s.r.w, s.knob[1] / s.r.h], marks }); return true; }
  }
}
// ---- the frame is on the real thing now: drag a corner if it is off
async function fits(t) {
  S.step = 'fit ' + t.id; draw(t.way === 'front' ? t.kind : t.kind === 'tv' ? 'tv' : 'mirror', -1); say('Does it fit?', 'If a corner is off, drag it.'); $('cross').style.display = 'none'; const held = {}, grips = {}; let drag = null;
  const project = p => { const o = View.onScreen(V(...p)); return o.front ? [o.x * innerWidth, o.y * innerHeight] : null; };
  for (const k in M.corners(t.r)) { const b = grips[k] = document.createElement('div'); b.className = 'grip'; b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture(e.pointerId); const p = project(M.corners(t.r)[k]); drag = { k, dx: p[0] - e.clientX, dy: p[1] - e.clientY - 46 }; const c = M.corners(t.r), o = eyeAt(); for (const n in c) held[n] ||= { p: c[n] }; for (const n in c) held[n].ray = toward(o, held[n].p); b.classList.add('held'); $('ui').classList.add('low'); };
    b.onpointermove = e => { if (!drag || drag.k !== k) return; const c = M.corners(t.r), o = eyeAt(); for (const n in c) if (n !== k) held[n].ray = toward(o, held[n].p); held[k].ray = ray((e.clientX + drag.dx) / innerWidth, (e.clientY + drag.dy) / innerHeight); const r = M.fit(t.kind, t.r, Object.fromEntries(Object.entries(held).map(([n, h]) => [n, h.ray])), o, t.foot); if (r && !M.odd(t.kind, r)) { t.r = r; const q = held[k].ray, w = t.foot ? { ...r, x: t.foot[0], y: t.foot[1], z: t.foot[2] } : r, at = /^f/.test(k) ? M.level(q, r.y + r.h) : /^b/.test(k) && !t.foot ? M.level(q, r.y) : (s => s && M.point(w, ...s))(M.onWall(q, w)); if (at) held[k].p = at; } };
    b.onpointerup = b.onpointercancel = () => { drag = null; b.classList.remove('held'); $('ui').classList.remove('low'); }; document.body.append(b); }
  S.tick = () => { threads.box(t.r, { nails: false }); if (t.knob) threads.nail(M.point(t.r, t.knob[0] * t.r.w, t.knob[1] * t.r.h), true); const c = M.corners(t.r); for (const k in grips) { const p = project(c[k]), g = grips[k]; g.style.display = p ? 'block' : 'none'; if (p) { g.style.left = p[0] + 'px'; g.style.top = p[1] + 'px'; } } };
  const list = ['It fits', 'Mark it again']; if (t.way === 'hang') list.push('Turn it'); let a; while ((a = await ask(list)) === 2) { t.turn = (t.turn || 0) ^ 1; const s = shape(t, t.marks, null); if (s.r && s.r.w > .03) t.r = s.r; for (const k in held) delete held[k]; }
  S.tick = null; for (const g of Object.values(grips)) g.remove(); $('cross').style.display = ''; return a === 0;
}
const toward = (o, p) => { const d = p.map((v, i) => v - o[i]), l = Math.hypot(...d); return { o, d: d.map(v => v / l) }; };

// ---- the floor: everything stands on it, so its height is measured first
async function floor() {
  S.step = 'floor'; draw('floor', 0); $('cross').hidden = false; home.reset(); if (eye.mode !== 'walk') { S.floor = 0; return; } say('Point at the floor', 'Walk one slow step sideways and back.'); const ys = []; let y = null, good = 0; const t0 = performance.now(); $('row').replaceChildren();
  const found = await new Promise(ok => { let asked = false; S.tick = (dt, now) => { const cam = eyeAt(); if (eye.tracking === 'NORMAL') for (const [a, b] of [[.5, .42], [.35, .4], [.65, .4], [.5, .55], [.3, .55], [.7, .55], [.5, .3]]) { const h = Eye.hit(a, b); if (h) for (const p of h) ys.push(p[1]); } while (ys.length > 420) ys.shift(); const n = M.lowest(ys, cam[1]); if (n != null) { good = y != null && Math.abs(n - y) < .025 ? good + dt : 0; y = n; const c = M.level(ray(), y); if (c) for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .4, b = a + Math.PI / 2, k = .22 * Math.min(1, good / 1.4); threads.line([c[0] + Math.cos(a) * k, y, c[2] + Math.sin(a) * k], [c[0] + Math.cos(b) * k, y, c[2] + Math.sin(b) * k]); } if (good > 1.4 && ys.length > 60) ok(true); } if (now - t0 > 9000 && !asked) { asked = true; ask(['Floor is too plain']).then(() => ok(false)); } }; });
  S.tick = null; $('row').replaceChildren(); if (found) { S.floor = y; snd.knock?.(null, 1); return; }
  for (;;) { say('Pick one corner on the floor', 'A bed leg or a tile corner. Point right at it.'); S.tick = null; await ask(['Mark']); const a = steady(); say('Step sideways', 'Then point at that same corner again.'); S.tick = () => { const b = $('row').firstChild, q = eyeAt(); if (b) b.disabled = Math.hypot(q[0] - a.o[0], q[2] - a.o[2]) < .3; }; await ask(['Mark']); const c = M.cross(a, steady()); if (c && c.miss < .12 && a.o[1] - c.p[1] > .6 && a.o[1] - c.p[1] < 2.1) { S.floor = c.p[1]; snd.knock?.(null, 1); return; } say('That missed', 'Once more, slowly.'); await sleep(1.2); }
}

// ---- open it, shut it: the phone learns both
async function learn(t) {
  S.step = 'shut ' + t.id; const L = t.leaf = new Leaf(), n = t.id.startsWith('cup') ? 'it' : 'the door'; draw(t.kind, -1); const box = () => threads.box(t.r, { nails: false, faint: true });
  for (;;) { say(`Is ${n} shut?`, 'Shut it, step back, and keep all of it in view.'); S.tick = () => { box(); const b = $('row').firstChild, l = S.fresh && see(t.r)(0, 0); if (b && l) b.disabled = l.part < .38; }; if (await ask(['It\u2019s shut', 'Skip this']) === 1) { S.tick = null; t.leaf = null; return; } let ok = false; for (let i = 0; i < 20 && !ok; i++) { if (S.fresh) ok = L.keep('shut', see(t.r)); if (!ok) await sleep(.05); } if (ok) break; }
  L.state = 'shut'; for (const want of ['open', 'shut']) {
    S.step = `${want} ${t.id}`; const head = want === 'open' ? `Now open ${n}` : `And shut it again`; say(head, 'Then step back and look at it.'); let next = 0; $('row').replaceChildren(); const t0 = performance.now(); let offered = false;
    await new Promise(ok => { S.tick = (dt, now) => { box(); if (S.fresh && now > next) { next = now + 140; const s = L.step(now, see(t.r)); t.state = L.state; if (s === want) return ok(); if (L.part < .34) say(head, 'Step back until you see all of it.'); else say(head, 'Then step back and look at it.'); } if (!offered && now - t0 > 7000) { offered = true; ask([want === 'open' ? 'It\u2019s open' : 'It\u2019s shut']).then(() => { if (S.fresh && want === 'open' && !L.open) L.keep('open', see(t.r)); L.state = want; ok(); }); } }; });
    S.tick = null; $('row').replaceChildren(); t.state = want; if (want === 'open') snd.door?.(null); else snd.knock?.(null, 2); say(want === 'open' ? 'I saw that' : 'Good', ''); S.tick = box; await sleep(.7);
  }
  S.tick = null;
}

// ---- the whole house, one thing after another
function plan() { const H = S.has, a = [{ id: 'bed', kind: 'bed', name: 'Your bed' }, { id: 'door', kind: 'door', name: 'The room door' }]; for (let i = 1; i <= H.cupboards; i++) a.push({ id: 'cup' + i, kind: 'cupboard', name: H.cupboards > 1 ? `Cupboard ${i}` : 'The cupboard' }); if (H.mirror) a.push({ id: 'mirror', kind: 'mirror', name: 'The mirror' }); if (H.tv) a.push({ id: 'tv', kind: 'tv', name: 'The TV' }); if (H.bath) { a.push({ id: 'bathdoor', kind: 'door', name: 'The bathroom door' }); if (H.glass) a.push({ id: 'glass', kind: 'mirror', name: 'The bathroom mirror' }); } S.things = a; }
async function one(t) {
  if (t.id === 'glass') { S.step = 'walk glass'; S.now = t; pips(); draw('mirror', -1); say('Go into the bathroom', 'Light on. Stand facing the mirror.'); if (await ask(['I\u2019m there', 'Not here']) === 1) { t.skip = true; return; } }
  for (;;) { if (!await point(t)) return; if (await fits(t)) break; t.way = null; } if (t.kind === 'bed' && eye.mode === 'walk') { const c = M.point(t.r, t.r.w / 2, t.r.h, t.r.deep / 2); S.plane = c[1]; S.spot.set(...c); home.start(c[0], c[2], c[1]); }
  if (/door|cupboard/.test(t.kind)) { await learn(t); } pips();
}
async function check() {
  S.step = 'check'; S.now = null; pips(); $('map').style.display = 'none'; $('cross').style.display = 'none'; const all = S.things.filter(t => t.r), seen = {}; let next = 0; say('The house knows your room', 'Look at each thing. Open a door.');
  S.tick = (dt, now) => { const q = ray(), look2 = S.fresh && now > next; if (look2) next = now + 160; for (const t of all) { if (t.trick) t.trick.tick?.(now); if (!t.trick) threads.box(t.r, { nails: false, faint: !(t.state === 'open') }); const p = M.onWall(q, t.r), on = p && p[0] > 0 && p[0] < t.r.w && p[1] > 0 && p[1] < t.r.h || t.kind === 'bed' && M.level(q, t.r.y + t.r.h) && (l => l[0] > 0 && l[0] < t.r.w && l[1] > 0 && l[1] < t.r.deep)(M.local(t.r, M.level(q, t.r.y + t.r.h)));
      if (look2 && t.leaf && on) { const s = t.leaf.step(now, see(t.r)); if (s) { t.state = s; say(s === 'open' ? `${t.name} is open` : `${t.name} is shut`, ''); if (s === 'open') snd.door?.(place(t)); else snd.knock?.(place(t), 2); } }
      seen[t.id] = on ? (seen[t.id] || 0) + dt : 0; if (seen[t.id] > .8 && !t.done) { t.done = true; if (t.kind === 'mirror') { t.trick = cracks(t.r); view.scene.add(t.trick); snd.glass?.(); } else if (t.kind === 'tv') { t.trick = snow(t.r); view.scene.add(t.trick); setTimeout(() => snd.speak?.(place(t), SEE), 1100); } else if (t.kind === 'bed') snd.creak?.(place(t)); else if (!t.leaf) snd.knock?.(place(t), 3); } } };
  const a = await ask(['Everything fits', 'Fix something']); S.tick = null; for (const t of all) { if (t.trick) wipe(t.trick); t.trick = null; t.done = false; } $('map').style.display = $('cross').style.display = ''; if (!a) return true;
  say('What is off?', ''); const i = await ask(['Nothing', ...S.things.map(t => t.name)]); if (i) { const t = S.things[i - 1]; t.way = null; await one(t); } return false;
}
const SEE = '../../house/voice/see', place = t => { const c = M.point(t.r, t.r.w / 2, t.r.h / 2), e = eyeAt(), s = snd.spot(Math.atan2(c[0] - e[0], -(c[2] - e[2])) * 57.3, Math.max(.6, Math.hypot(c[0] - e[0], c[2] - e[2]))); setTimeout(() => s.end(), 4000); return s; };
async function run() {
  plan(); pips(); snd.voice?.([SEE]); await floor(); for (const t of S.things) await one(t);
  if (S.has.glass && S.has.bath && S.things.at(-1).r) { S.step = 'walk back'; say('Go back to your bed', 'Point at it when you are there.'); await ask(['I\u2019m there']); } while (!await check());
  S.step = 'end'; say('Your room is ready', S.things.filter(t => t.skip).length ? 'She will leave out what you skipped.' : 'She has seen every door.'); S.house = { floor: S.floor, things: S.things.map(({ id, kind, r, knob, state, skip }) => ({ id, kind, r, knob, state, skip })) }; S.tick = () => { for (const t of S.things) if (t.r) threads.box(t.r, { nails: false, faint: true }); }; await ask(['Mark another room']); location.reload();
}
window.lab = { S, eye, view, View, Eye, home, things: {}, hand: { seen: false, ms: 0, cutMs: 0, grip: 0 }, M, begin, down, steady, ray, shape };
title();
