// Every sound is made in code. Sounds in the room have a yaw, and move around you as you turn.
let ctx, out, noiseBuf, yaw = 0;
const spots = new Set();
export function start(c) {
  if (!ctx || c) {
    ctx = c || new (window.AudioContext || window.webkitAudioContext)();
    // iPhone: play like music, so the silent switch does not mute the game.
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older phones */ }
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -20; comp.knee.value = 12; comp.ratio.value = 8; comp.attack.value = 0.003; comp.release.value = 0.18;
    out = ctx.createGain(); out.gain.value = 1; const end = ctx.createGain(); end.gain.value = 1.25;
    out.connect(comp); comp.connect(end); end.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return ctx.state === 'running' || c ? null : ctx.resume();
}
function aim(s) {
  const a = (s.yaw - yaw) * Math.PI / 180, x = Math.sin(a) * s.dist, z = -Math.cos(a) * s.dist, p = s.node;
  if (p.positionX) { p.positionX.value = x; p.positionZ.value = z; } else p.setPosition(x, 0, z);
}
export function turn(y) { yaw = y; for (const s of spots) aim(s); }
export function spot(atYaw, dist = 1.2) {
  const node = ctx.createPanner(); node.panningModel = 'HRTF'; node.distanceModel = 'inverse'; node.refDistance = 1; node.rolloffFactor = 0.6; node.connect(out);
  const s = { node, yaw: atYaw, dist }; spots.add(s); aim(s); s.end = () => { spots.delete(s); setTimeout(() => node.disconnect(), 3000); }; return s;
}
const to = s => s?.node ?? out;
function noise(dest, t, dur, type, freq, q, peak, attack = 0.005) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
function tone(dest, t, f0, f1, dur, peak, type = 'sine') {
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
}
export function footsteps(s, n = 5, gap = 0.6) {
  for (let i = 0; i < n; i++) {
    const t = ctx.currentTime + 0.05 + i * gap + Math.random() * 0.04, d = to(s);
    tone(d, t, 170, 55, 0.18, 2.2, 'triangle'); noise(d, t, 0.12, 'lowpass', 1300, 0.7, 2); noise(d, t + 0.13, 0.26, 'bandpass', 2600, 1, 0.5, 0.08);
  }
}
export function whisper(s, syllables = 8) {
  let t = ctx.currentTime + 0.05; const d = to(s);
  for (let i = 0; i < syllables; i++) {
    const len = 0.14 + Math.random() * 0.2, f = 750 + Math.random() * 900;
    noise(d, t, len, 'bandpass', f, 3, 5, len * 0.3); noise(d, t, len, 'bandpass', f * 2.3, 4, 4, len * 0.3);
    if (Math.random() < 0.5) noise(d, t + len * 0.7, 0.15, 'highpass', 4800, 0.7, 1.2, 0.03);
    t += len * 0.85 + (Math.random() < 0.25 ? 0.18 : 0);
  }
}
export function breath(s) { const t = ctx.currentTime, d = to(s); noise(d, t, 1.1, 'bandpass', 900, 1.2, 2.6, 0.7); noise(d, t + 1.2, 1.5, 'bandpass', 560, 1.4, 3, 0.4); }
export function chime(s) { const t = ctx.currentTime, d = to(s); for (const [f, p] of [[1180, 1], [1770, 0.5], [2950, 0.35], [4130, 0.15]]) tone(d, t, f, f * 0.995, 1.1, p); }
export function creak(s) { const t = ctx.currentTime, d = to(s); for (let i = 0; i < 16; i++) tone(d, t + i * (0.045 + i * 0.003), 300 + i * 17 + Math.random() * 40, 210 + i * 12, 0.05, 1, 'sawtooth'); }
export function salt() { const t = ctx.currentTime; noise(out, t, 0.35, 'highpass', 3500, 0.7, 1.6, 0.05); }
export function hurt(s) { const t = ctx.currentTime, d = to(s); for (const f of [520, 777, 1010]) tone(d, t, f, f * 1.7, 0.6, 0.6, 'sawtooth'); noise(d, t, 0.6, 'bandpass', 2000, 1, 1.6, 0.02); }
export function heartbeat(level = 1) { const t = ctx.currentTime; for (const [d, p] of [[0, 1.6], [0.21, 1.1]]) { tone(out, t + d, 95, 42, 0.18, level * p, 'triangle'); noise(out, t + d, 0.05, 'lowpass', 300, 0.7, level * p); } }
export function drone() {
  const g = ctx.createGain(); g.gain.value = 0.0001; g.gain.linearRampToValueAtTime(0.16, ctx.currentTime + 4); g.connect(out);
  const os = [55, 58.3, 110.9, 164].map(f => { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.connect(g); o.start(); return o; });
  return () => { const t = ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0.0001, t, 0.12); os.forEach(o => o.stop(t + 1)); };
}
export function scream(len = 1.4) {
  const t = ctx.currentTime, g = ctx.createGain(); g.gain.setValueAtTime(2, t); g.gain.setValueAtTime(2, t + len * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + len); g.connect(out);
  for (const f of [640, 683, 911, 1290]) {
    const o = ctx.createOscillator(), l = ctx.createOscillator(), lg = ctx.createGain(), og = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 0.7, t); o.frequency.linearRampToValueAtTime(f * 1.35, t + 0.15); o.frequency.linearRampToValueAtTime(f * 0.8, t + len);
    l.frequency.value = 37 + f / 60; lg.gain.value = f * 0.13; l.connect(lg); lg.connect(o.frequency); og.gain.value = 0.22; o.connect(og); og.connect(g);
    o.start(t); l.start(t); o.stop(t + len); l.stop(t + len);
  }
  noise(g, t, len, 'bandpass', 2300, 0.8, 1, 0.01); tone(g, t, 120, 30, 0.7, 1.4, 'triangle');
}
// ---- room game
export function shot() { const t = ctx.currentTime; noise(out, t, 0.5, 'lowpass', 1800, 0.6, 5, 0.002); noise(out, t, 0.09, 'highpass', 2500, 0.7, 3, 0.001); tone(out, t, 150, 32, 0.4, 3, 'triangle'); noise(out, t + 0.06, 1.1, 'bandpass', 500, 0.6, 0.8, 0.04); }
export function click(n = 1) { for (let i = 0; i < n; i++) { const t = ctx.currentTime + i * 0.16; noise(out, t, 0.04, 'bandpass', 3200, 3, 2.4, 0.001); tone(out, t, 900, 420, 0.05, 0.7, 'square'); } }
export function knock(s, n = 3, gap = 0.34) { for (let i = 0; i < n; i++) { const t = ctx.currentTime + 0.02 + i * gap, d = to(s); tone(d, t, 210, 82, 0.13, 3.2, 'triangle'); noise(d, t, 0.06, 'lowpass', 900, 0.8, 2.4, 0.001); } }
export function drag(s, len = 1.4) { const t = ctx.currentTime, d = to(s); noise(d, t, len, 'bandpass', 420, 0.8, 2.6, len * 0.35); noise(d, t + 0.05, len * 0.9, 'bandpass', 1500, 1.4, 0.8, len * 0.5); for (let i = 0; i < 5; i++) noise(d, t + Math.random() * len * 0.8, 0.09, 'highpass', 2600, 1, 0.9, 0.004); }
export function nails(s) { for (let i = 0; i < 9; i++) { const t = ctx.currentTime + i * 0.075 + Math.random() * 0.03; noise(to(s), t, 0.05, 'bandpass', 3400 + Math.random() * 1500, 5, 2.6, 0.001); } }
export function growl(s, len = 1.3) {
  const t = ctx.currentTime, d = to(s), o = ctx.createOscillator(), l = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain(), f = ctx.createBiquadFilter();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(74, t); o.frequency.linearRampToValueAtTime(52, t + len); l.frequency.value = 23; lg.gain.value = 26; l.connect(lg); lg.connect(o.frequency); f.type = 'bandpass'; f.frequency.setValueAtTime(320, t); f.frequency.linearRampToValueAtTime(700, t + len * 0.5); f.frequency.linearRampToValueAtTime(260, t + len); f.Q.value = 2;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(3, t + len * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(f); f.connect(g); g.connect(d); o.start(t); l.start(t); o.stop(t + len); l.stop(t + len); noise(d, t, len, 'bandpass', 900, 1.5, 1.4, len * 0.3);
}
// ---- house: whispered words, glass, and the small tap that some iPhones allow
const voices = {};
export async function voice(names) { await Promise.all(names.map(async n => { try { const b = await fetch(`voice/${n}.mp3`).then(r => r.arrayBuffer()); voices[n] = await new Promise((ok, no) => ctx.decodeAudioData(b, ok, no)); } catch { /* the made-up whisper is used instead */ } })); }
export function speak(s, name, level = 2.6) { if (!voices[name]) return whisper(s, 5); const b = ctx.createBufferSource(), g = ctx.createGain(); b.buffer = voices[name]; b.playbackRate.value = 0.9; g.gain.value = level; b.connect(g); g.connect(to(s)); b.start(); }
export function glass() { const t = ctx.currentTime; noise(out, t, 0.25, 'highpass', 3000, 0.7, 4, 0.001); for (let i = 0; i < 14; i++) tone(out, t + Math.random() * 0.5, 2200 + Math.random() * 4200, 2000 + Math.random() * 3000, 0.12 + Math.random() * 0.3, 0.5); }
export function door(s) { const t = ctx.currentTime, d = to(s); for (let i = 0; i < 26; i++) tone(d, t + i * (0.05 + Math.random() * 0.02), 190 + i * 9 + Math.random() * 60, 150 + i * 6, 0.07, 1.1, 'sawtooth'); }
const hiss = (s, len = 1.2) => { const t = ctx.currentTime, d = to(s); noise(d, t, len, 'highpass', 1900, .6, 1.5, .03); noise(d, t, len, 'bandpass', 620, .8, .8, .03); }; export { hiss as static };
export function buzz(times = 1) { // iPhone browsers have no vibration; flicking a switch gives a tiny tap on some versions, and a low thump does the rest
  if (navigator.vibrate) { navigator.vibrate(times > 1 ? [90, 40, 140] : 40); return; }
  for (let i = 0; i < times; i++) setTimeout(() => { const l = document.createElement('label'), b = document.createElement('input'); b.type = 'checkbox'; b.setAttribute('switch', ''); l.style.display = 'none'; l.append(b); document.head.append(l); l.click(); l.remove(); }, i * 45);
  if (ctx) tone(out, ctx.currentTime, 62, 40, 0.16, 1.6);
}
