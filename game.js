import { matrix, cameraYaw, angleDiff, floorDistance, place, ghostAt, dangerStep } from './logic.js';
import * as snd from './sound.js';

const $ = id => document.getElementById(id);
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (test, limit = Infinity) => { const t = performance.now(); while (performance.now() - t < limit) { if (test()) return true; await wait(40); } return false; };
const S = { m: matrix(0, 90, 0), yaw: 0, pitch: 90, rot: 0, acc: 0, sensors: 0, video: null, room: 3, tall: 1.75, lives: 2, caught: 0 };
const ghost = { on: false, yaw: 0, dist: 3, pic: 'g1' }, item = { on: false, yaw: 0, pic: 'key' };
let tick = null, last = 0, wanted = null;

function say(head = '', text = '') { $('head').textContent = head; $('text').textContent = text; }
// onTap runs inside the tap itself, which iPhones need for permissions and sound.
function ask(labels, onTap) {
  return new Promise(done => $('row').replaceChildren(...labels.map((l, i) => {
    const b = document.createElement('button'); b.textContent = l; if (i) b.className = 'alt';
    b.onclick = () => { snd.start(); const r = onTap ? onTap(i) : i; if (r === 'stay') return; $('row').replaceChildren(); done(r); };
    return b;
  })));
}

// ---- phone
const VIDEO = { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } };
async function camera() {
  try {
    const s = await navigator.mediaDevices.getUserMedia({ video: VIDEO });
    S.video = s.getVideoTracks()[0]; $('cam').srcObject = s; await $('cam').play(); return true;
  } catch { return false; }
}
let light = false;
function torch(on) { light = on; if (S.video?.readyState === 'live') S.video.applyConstraints({ advanced: [{ torch: on }] }).catch(() => {}); }
// Three slow dips: a failing torch, kept under three flashes a second.
async function flicker(n = 3) {
  for (let i = 0; i < n; i++) {
    $('black').style.opacity = 0.9; torch(false); await wait(170 + Math.random() * 90);
    $('black').style.opacity = 0; torch(true); await wait(200 + Math.random() * 160);
  }
}
function movement() {
  const need = [window.DeviceOrientationEvent, window.DeviceMotionEvent].filter(E => E?.requestPermission);
  const ok = Promise.all(need.map(E => E.requestPermission())).then(r => r.every(x => x === 'granted'), () => false);
  addEventListener('deviceorientation', e => { if (e.alpha == null) return; S.sensors++; S.m = matrix(e.alpha, e.beta, e.gamma); S.yaw = cameraYaw(S.m); });
  addEventListener('devicemotion', e => {
    const r = e.rotationRate, a = e.acceleration;
    if (r) S.rot = Math.hypot(r.alpha || 0, r.beta || 0, r.gamma || 0);
    if (a) S.acc = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
  });
  return ok;
}
let drag = null; // without sensors, drag to look around
addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; });
addEventListener('pointerup', () => { drag = null; if (!S.sensors) S.rot = 0; });
addEventListener('pointermove', e => {
  if (!drag || S.sensors) return;
  const dx = (e.clientX - drag[0]) / 4; S.yaw -= dx; S.pitch += (e.clientY - drag[1]) / 6; S.rot = Math.abs(dx) * 40; drag = [e.clientX, e.clientY];
  S.m = matrix(-S.yaw, S.pitch, 0);
});
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) return; snd.start();
  if (S.video && S.video.readyState !== 'live') await camera(); if (light) torch(true);
});

// ---- drawing
const src = (el, name) => { if (el.dataset.pic !== name) { el.dataset.pic = name; el.src = name + '.webp'; } };
function put(el, p) { el.style.opacity = p ? 1 : 0; if (p) { el.style.height = p.height + 'px'; el.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-50%) rotate(${p.roll}deg)`; } }
function frame(t) {
  const dt = Math.min(0.1, (t - last) / 1000); last = t; snd.turn(S.yaw); tick?.(dt);
  const w = innerWidth, h = innerHeight, g = $('ghost'), it = $('item');
  src(g.firstElementChild, ghost.pic); src(it.firstElementChild, item.pic);
  g.firstElementChild.style.filter = `brightness(${Math.max(0.5, 1.15 - ghost.dist * 0.12)})`;
  put(g, ghost.on && ghostAt(S.m, ghost.yaw, ghost.dist, S.tall, w, h));
  put(it, item.on && place(S.m, item.yaw, 1.3, -0.12, 0.34, w, h));
  const off = wanted && angleDiff(wanted.yaw, S.yaw), hint = $('turn');
  hint.hidden = !wanted || performance.now() < wanted.from || Math.abs(off) < 24;
  if (!hint.hidden) { hint.className = off < 0 ? 'left' : 'right'; hint.textContent = off < 0 ? '← Turn left' : 'Turn right →'; }
  requestAnimationFrame(frame);
}
const guide = (yaw, delay = 0) => { wanted = { yaw, from: performance.now() + delay }; };
const facing = (yaw, within = 15) => Math.abs(angleDiff(yaw, S.yaw)) < within;
// Resolves once the camera has stayed on that direction for `hold` ms.
async function lookAt(yaw, hold, limit = Infinity, ring = false) {
  const t0 = performance.now(); let got = 0, prev = t0; $('aim').hidden = !ring;
  while (got < hold && performance.now() - t0 < limit) {
    await wait(40); const now = performance.now(); got = facing(yaw) ? got + now - prev : Math.max(0, got - (now - prev)); prev = now;
    $('ring').style.strokeDashoffset = 264 * (1 - Math.min(1, got / hold));
  }
  $('aim').hidden = true; wanted = null; return got >= hold;
}
async function face(ms = 900) {
  const f = $('face'); f.className = 'on'; snd.scream(ms / 1000 + 0.4); navigator.vibrate?.([150, 50, 350]);
  await wait(ms); f.className = '';
}
function lives() {
  $('lives').innerHTML = [0, 1].map(i => `<svg viewBox="0 0 24 44" role="img" aria-label="${i < S.lives ? 'Candle lit' : 'Candle out'}"><rect x="6" y="20" width="12" height="22" rx="2" fill="#d8cfb8" opacity="${i < S.lives ? 1 : 0.35}"/>${i < S.lives ? '<path d="M12 2c5 7 5 9 5 11a5 5 0 0 1-10 0c0-3 3-5 5-11Z" fill="#e6b35c"/>' : ''}</svg>`).join('');
}

// ---- 1. the board
const HOLE = {};
function drawBoard() {
  let t = '';
  for (const [row, cy, span] of [['ABCDEFGHI', 600, 46], ['JKLMNOPQR', 670, 46], ['STUVWXYZ', 740, 42]])
    [...row].forEach((c, i) => {
      const a = (-span / 2 + span * i / (row.length - 1)) * Math.PI / 180, x = 195 + 370 * Math.sin(a), y = cy - 370 * Math.cos(a);
      HOLE[c] = [x, y - 12]; t += `<text x="${x}" y="${y}" transform="rotate(${a * 180 / Math.PI} ${x} ${y})">${c}</text>`;
    });
  let wood = ''; for (let y = 12; y < 844; y += 23) wood += `<path d="M0 ${y}C90 ${y - 9} 210 ${y + 13} 390 ${y - 3}" stroke="#2a1509" stroke-opacity=".5" stroke-width="${1 + y % 3}" fill="none"/>`;
  $('board').innerHTML = `<defs><radialGradient id="w" cx=".5" cy=".45" r=".62"><stop offset="0" stop-color="#a8682f"/><stop offset=".55" stop-color="#6b3a18"/><stop offset="1" stop-color="#150a04"/></radialGradient></defs><rect width="390" height="844" fill="url(#w)"/>${wood}${t}<text x="80" y="160">Yes</text><text x="310" y="160">No</text><g id="pointer"><path d="M0-78C18-40 70-8 70 40c0 38-32 62-70 62s-70-24-70-62C-70-8-18-40 0-78ZM24 0A24 24 0 1 0-24 0A24 24 0 1 0 24 0Z" fill-rule="evenodd" fill="#e2c08a" stroke="#2a1509" stroke-width="3"/><circle r="24" fill="#2a1509" fill-opacity=".12" stroke="#2a1509" stroke-width="4"/><circle cy="62" r="20" fill="none" stroke="#c5281c" stroke-width="3"/></g>`;
  $('pointer').style.transform = 'translate(195px,470px)';
}
async function board() {
  drawBoard(); $('board').toggleAttribute('hidden', false); $('title').hidden = true;
  let touching = false; const down = () => { touching = true; }, up = () => { touching = false; };
  $('board').addEventListener('pointerdown', down); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  say('Put a finger on the pointer', 'Keep it there. Don’t push.'); await until(() => touching); say('', 'Is anyone here?'); await wait(700);
  let word = '';
  for (const c of 'BEHIND') {
    if (!touching) { say('Don’t let go', word.split('').join(' ')); await until(() => touching); }
    const [x, y] = HOLE[c]; $('pointer').style.transform = `translate(${x}px,${y}px)`; snd.creak(); await wait(1150);
    word += c; say(word.split('').join(' '), ''); snd.heartbeat(0.5 + word.length / 12); navigator.vibrate?.(30); await wait(180);
  }
  await wait(700); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
  $('black').style.opacity = 1; torch(false); $('board').toggleAttribute('hidden', true); say(); snd.breath(snd.spot(S.yaw + 180, 0.5)); await wait(2600);
  $('black').style.opacity = 0; torch(true); $('dark').style.opacity = 1;
}
// ---- 2. she is behind you
async function behind() {
  const back = S.yaw + 172, s = snd.spot(back, 1); Object.assign(ghost, { on: true, yaw: back, dist: S.room, pic: 'g1' });
  snd.footsteps(s, 5); await wait(1500); say('She is behind you', 'Turn around slowly, on the spot.'); guide(back, 2500);
  await lookAt(back, 900, 25000); await flicker(); ghost.on = false; s.end(); say(); await wait(900);
}
// ---- 3. find three things
async function find(pic, name, turn, line) {
  const yaw = S.yaw + turn, s = snd.spot(yaw, 1); Object.assign(item, { on: true, yaw, pic });
  say(name, line); snd.chime(s); const ring = setInterval(() => snd.chime(s), 1500); guide(yaw, 3000);
  await lookAt(yaw, 1700, Infinity, true); clearInterval(ring); s.end(); item.on = false;
  $('found').querySelector(`[src="${pic}.webp"]`).className = 'got'; snd.chime(); say();
}
async function search() {
  $('top').hidden = false; lives();
  say('She wants three things back', 'Find them before she does.'); await wait(2800);
  await find('key', 'Find the burnt key', 110, 'Follow the bell sound. Hold it in the circle.');
  await wait(500); const near = snd.spot(S.yaw - 100, 0.6); snd.whisper(near, 9); await wait(2200); near.end();
  await find('doll', 'Find the doll', -125, 'Don’t look at her eyes.');
  await wait(1100); snd.breath(); await wait(1500); await face(650); $('black').style.opacity = 1; await wait(700); $('black').style.opacity = 0;
  await wait(900); const yaw = S.yaw + 140; Object.assign(ghost, { on: true, yaw: S.yaw + 75, dist: Math.min(S.room, 1.6), pic: 'g2' });
  const s = snd.spot(ghost.yaw, 0.8); snd.footsteps(s, 3, 0.35); say('Find the old bell', 'Follow the sound.'); guide(ghost.yaw, 1500);
  await lookAt(ghost.yaw, 250, 15000); snd.hurt(s); await flicker(2); ghost.on = false; s.end(); await wait(500);
  await find('bell', 'Find the old bell', angleDiff(yaw, S.yaw), 'She doesn’t want you to have it.'); await wait(500);
}
// ---- 4. the hunt: movement only, because a live microphone makes iPhones turn the sound down
async function hunt() {
  for (;;) {
    say('Don’t move', 'Hold the phone still. She feels you move.'); $('red').style.opacity = 0.75; $('meter').hidden = false; $('meter').firstElementChild.style.width = 0;
    snd.heartbeat(); await wait(1700);
    const from = Math.max(S.room, 2.4); Object.assign(ghost, { on: true, yaw: S.yaw, dist: from, pic: 'g2' });
    let danger = 0, left = 9, beat = 0; const s = snd.spot(ghost.yaw, 1); snd.footsteps(s, 14, 0.62);
    await new Promise(done => { tick = dt => {
      left -= dt; danger = dangerStep(danger, { dt, rot: S.rot, acc: S.acc });
      ghost.dist = from - (from - 0.95) * Math.max(danger, (9 - left) / 11); s.dist = Math.max(0.4, ghost.dist / 2);
      $('meter').firstElementChild.style.width = danger * 100 + '%'; $('count').textContent = Math.max(0, Math.ceil(left));
      if ((beat -= dt) <= 0) { snd.heartbeat(0.7 + danger * 0.5); beat = 1 - danger * 0.45; }
      if (danger >= 1 || left <= 0) { tick = null; done(); }
    }; });
    $('count').textContent = ''; $('meter').hidden = true; $('red').style.opacity = 0; ghost.on = false; s.end();
    if (left <= 0) { await flicker(2); say('She lost you', ''); await wait(1800); return true; }
    if (!await hit()) return false;
  }
}
async function hit() {
  S.lives--; S.caught++; say(); await face(); lives(); $('black').style.opacity = 1; torch(false); await wait(900);
  if (S.lives <= 0) return false;
  $('black').style.opacity = 0; torch(true); say('One candle left', 'She won’t let you go twice.'); await wait(2600); return true;
}
// ---- 5. salt
async function ritual() {
  say('Now send her back', 'Find her and throw salt. Three times.'); await wait(2600);
  for (let n = 1; n <= 3;) {
    const from = S.room; Object.assign(ghost, { on: true, yaw: S.yaw + [100, -140, 170][n - 1], dist: from, pic: n === 1 ? 'g1' : 'g2' });
    const s = snd.spot(ghost.yaw, 1); snd.footsteps(s, 14, 0.5); if (n > 1) snd.whisper(s, 14); guide(ghost.yaw, 1200);
    say(['She is close', 'Again', 'Once more'][n - 1], 'Get her in the circle, then throw.'); $('aim').hidden = false;
    let result = null, close = 0; const time = 13 - n;
    tick = dt => {
      close += dt / time; ghost.dist = from - (from - 0.8) * Math.min(1, close); s.dist = Math.max(0.4, ghost.dist / 2);
      $('ring').style.strokeDashoffset = facing(ghost.yaw, 13) ? 0 : 264; if (close >= 1) result ??= 'caught';
    };
    ask(['Throw salt'], () => { snd.salt(); if (facing(ghost.yaw, 13)) result ??= 'hit'; else { say('Missed', 'Get her in the circle, then throw.'); return 'stay'; } });
    await until(() => result); tick = null; wanted = null; $('row').replaceChildren(); $('aim').hidden = true;
    if (result === 'hit') { snd.hurt(s); say(); ghost.dist += 0.5; await flicker(n === 3 ? 3 : 1); ghost.on = false; s.end(); n++; await wait(700); }
    else { ghost.on = false; s.end(); if (!await hit()) return false; }
  }
  return true;
}
// ---- the night
async function setup() {
  say('Don’t open it', 'A three-minute ghost game in your own room. Earphones in, volume at half. It has sudden loud screams and flashing lights.');
  const [cam, move] = await ask(['Play'], () => movement().then(async m => [await camera(), m]));
  $('title').hidden = true;
  if (!cam || !move) {
    say(cam ? 'Movement is off' : 'The camera is off', 'The game is much better with both. Close this page, open it again and tap Allow.');
    if (await ask(['Try again', 'Play anyway']) === 0) { location.reload(); await wait(1e6); }
  }
  try { S.lock = await navigator.wakeLock?.request('screen'); } catch { /* the screen may dim, nothing else */ }
  await wait(300);
  const side = Math.random() < 0.5 ? 1 : -1; say('Put your earphones in', 'Which side is the bell on? Turn the volume up until it is clear.');
  const play = () => { const s = snd.spot(S.yaw + side * 90, 0.8); snd.chime(s); s.end(); }; play(); const again = setInterval(play, 1300);
  await ask(['Left', 'Right'], i => { if ((i ? 1 : -1) === side) return i; say('Try again', 'If both sides sound the same, check your earphones are in.'); return 'stay'; }); clearInterval(again);
  torch(true); $('aim').hidden = false; $('ring').style.strokeDashoffset = 264; say('Show me your room', 'Point the circle at the bottom of the wall in front of you, where it meets the floor.');
  await ask(['That’s the wall']); $('aim').hidden = true;
  S.room = Math.min(4, Math.max(1.6, (floorDistance(S.m) ?? 3) - 0.3));
  Object.assign(ghost, { on: true, yaw: S.yaw, dist: S.room, pic: 'g1' }); snd.breath(snd.spot(S.yaw, 1));
  say('She should be your size', 'Look up at her. Change her until she looks real.');
  await ask(['Looks real', 'Smaller', 'Bigger'], i => { if (!i) return 0; S.tall = Math.min(2.8, Math.max(0.9, S.tall * (i === 1 ? 0.9 : 1.11))); return 'stay'; });
  await flicker(2); ghost.on = false;
  say('Lights off', 'Stand in the middle of the room. Turn on the spot. Never walk.'); await ask(['The lights are off']);
}
async function night() {
  S.lives = 2; S.caught = 0; for (const i of $('found').children) i.className = ''; const quiet = snd.drone(), t0 = performance.now();
  await board(); await behind(); await search(); let won = await hunt(); if (won) won = await ritual();
  ghost.on = item.on = false; $('top').hidden = true;
  if (won) { quiet(); say('She is gone', 'You can turn the lights on now.'); await wait(3800); say(); await wait(1100); await face(1000); $('black').style.opacity = 1; } else quiet();
  torch(false); await wait(1300); $('dark').style.opacity = 0; $('black').style.opacity = 0; $('title').hidden = false; src($('title'), 'g2');
  const secs = Math.round((performance.now() - t0) / 1000), time = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  S.result = { won, time, caught: S.caught };
  const text = won ? `I survived Don’t Open It in ${time}. Your turn. Lights off.` : `She got me in Don’t Open It after ${time}. Your turn. Lights off.`;
  say(won ? 'You survived' : 'She has you', won ? `${time}. She ${S.caught ? "caught you once" : "never caught you"}.` : `You lasted ${time}.`);
  await ask(['Play again', 'Dare a friend'], i => {
    if (!i) return 0; const url = location.origin + location.pathname;
    if (navigator.share) navigator.share({ text, url }).catch(() => {}); else navigator.clipboard?.writeText(text + ' ' + url).then(() => { $('text').textContent = 'Copied. Paste it to a friend.'; }, () => {});
    return 'stay';
  });
}
if (location.hostname === 'localhost') window.game = { S, ghost, item, facing, get wanted() { return wanted; }, look(y, p = 90) { S.yaw = y; S.m = matrix(-y, p, 0); } };
requestAnimationFrame(frame); await setup(); for (;;) await night();
