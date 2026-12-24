// What marking looks like in the room: rusty nails, blood red thread, and the first tricks on the things you marked.
import * as THREE from 'three';
import { corners, point } from './marks.js';
const v = p => new THREE.Vector3(...p), red = new THREE.MeshBasicMaterial({ color: 0xd42418, toneMapped: false, depthTest: false, transparent: true }), deep = new THREE.MeshBasicMaterial({ color: 0x2a0302, toneMapped: false, depthTest: false, transparent: true, opacity: .75 }), bone = new THREE.MeshBasicMaterial({ color: 0xffe2b0, toneMapped: false, depthTest: false, transparent: true });
const rod = new THREE.CylinderGeometry(1, 1, 1, 7), ball = new THREE.SphereGeometry(1, 14, 10);
// A picture made of threads and nails that is redrawn every frame from the marks; the pieces are kept and used again.
export class Threads {
  constructor(scene) { this.g = new THREE.Group(); this.g.name = 'threads'; scene.add(this.g); this.n = 0; this.pool = []; this.eye = new THREE.Vector3(); }
  begin(camera) { camera.getWorldPosition(this.eye); this.n = 0; }
  piece(geo, mat, order) { let m = this.pool[this.n]; if (!m) { m = this.pool[this.n] = new THREE.Mesh(geo, mat); this.g.add(m); } this.n++; m.geometry = geo; m.material = mat; m.renderOrder = order; m.visible = true; m.quaternion.identity(); return m; }
  line(a, b, faint) { const p = v(a), q = v(b), d = q.clone().sub(p), l = d.length(); if (l < .002) return; const mid = p.clone().addScaledVector(d, .5), r = Math.max(.0022, .0023 * Math.min(this.eye.distanceTo(mid), this.eye.distanceTo(p) + .3, this.eye.distanceTo(q) + .3)) * (faint ? .6 : 1); d.divideScalar(l); for (const [mat, k, o] of faint ? [[red, 1, 11]] : [[deep, 2.1, 10], [red, 1, 11]]) { const m = this.piece(rod, mat, o); m.position.copy(mid); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d); m.scale.set(r * k, l, r * k); } }
  nail(a, hot) { const p = v(a), r = .0085 * Math.max(.5, this.eye.distanceTo(p)); for (const [mat, k, o] of [[deep, 1.5, 12], [hot ? bone : red, 1, 13]]) { const m = this.piece(ball, mat, o); m.position.copy(p); m.scale.setScalar(r * k); } }
  box(r, { nails = true, faint = false } = {}) { const c = corners(r), L = (a, b) => this.line(c[a], c[b], faint); L('bl', 'br'); if (r.h > .01) { L('br', 'tr'); L('tr', 'tl'); L('tl', 'bl'); } if (r.deep) { L('tl', 'fl'); L('tr', 'fr'); L('fl', 'fr'); } if (nails) for (const k in c) if (r.h > .01 || k === 'bl' || k === 'br') this.nail(c[k]); }
  end() { for (let i = this.n; i < this.pool.length; i++) this.pool[i].visible = false; }
}
function sheet(r, map, off = .012) { const m = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.h), new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: false })); m.position.copy(v(point(r, r.w / 2, r.h / 2, -off))); m.rotation.y = -Math.atan2(r.u[1], r.u[0]); m.renderOrder = 5; const g = new THREE.Group(); g.add(m); return g; }
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
// Glass that breaks from one blow: long cracks, rings between them, and bright edges on one side.
export function cracks(r) {
  const k = 620 / Math.max(r.w, r.h), W = Math.max(64, r.w * k | 0), H = Math.max(64, r.h * k | 0), c = canvas(W, H), x = c.getContext('2d'), cx = W * (.4 + Math.random() * .2), cy = H * (.32 + Math.random() * .2), far = Math.hypot(W, H), arms = [];
  for (let i = 0, n = 15; i < n; i++) { let a = (i + Math.random() * .7) / n * 6.283, px = cx, py = cy; const p = [[px, py]]; for (let d = 0; d < far;) { const s = 14 + Math.random() * 38; d += s; a += (Math.random() - .5) * .34; px += Math.cos(a) * s; py += Math.sin(a) * s; p.push([px, py]); } arms.push(p); }
  const draw = (p, w) => { for (const [dx, col, lw] of [[1.6, 'rgba(0,0,0,.75)', w * 1.7], [0, 'rgba(238,246,250,.92)', w], [-1.2, 'rgba(160,185,196,.5)', w * .6]]) { x.strokeStyle = col; x.lineWidth = lw; x.beginPath(); p.forEach(([a, b], i) => i ? x.lineTo(a + dx, b + dx) : x.moveTo(a + dx, b + dx)); x.stroke(); } };
  arms.forEach((p, i) => { const q = arms[(i + 1) % arms.length]; for (let j = 1; j < 8; j += 1 + (Math.random() * 2 | 0)) if (p[j] && q[j]) { if (Math.random() < .3) { x.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '225,238,244'},${.08 + Math.random() * .17})`; x.beginPath(); x.moveTo(...p[j]); x.lineTo(...q[j]); x.lineTo(...(q[j + 1] || q[j])); x.lineTo(...(p[j + 1] || p[j])); x.fill(); } if (Math.random() < .72) draw([p[j], q[j]], 1); } });
  for (const p of arms) draw(p, 1.7); x.fillStyle = 'rgba(5,5,6,.9)'; x.beginPath(); for (let i = 0; i < 9; i++) x.lineTo(cx + Math.cos(i / 9 * 6.28) * (5 + Math.random() * 9), cy + Math.sin(i / 9 * 6.28) * (5 + Math.random() * 9)); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return sheet(r, t);
}
// A dead channel that is not quite dead.
export function snow(r) {
  const W = 192, H = Math.max(48, Math.round(192 * r.h / r.w)), c = canvas(W, H), x = c.getContext('2d', { willReadFrequently: true }), d = x.createImageData(W, H), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; const g = sheet(r, t); let next = 0, begun = 0;
  g.tick = now => { if (now < next) return; next = now + 55; begun ||= now; const age = (now - begun) / 1000, roll = (now / 9 % (H * 1.6)) | 0; for (let y = 0; y < H; y++) { const line = .55 + .45 * (y & 1), bar = Math.abs(y - roll) < 9 ? 45 : 0; for (let i = y * W * 4, e = i + W * 4; i < e; i += 4) { const n = Math.random() * 165 * line + bar; d.data[i] = n * .88; d.data[i + 1] = n * .97; d.data[i + 2] = n * 1.08; d.data[i + 3] = 255; } } x.putImageData(d, 0, 0);
    if (age > 1.1) { const s = Math.min(W / 7.2, H / 3.4), j = () => (Math.random() - .5) * 3, more = Math.min(5, (age - 1.1) * 2 | 0); x.textAlign = 'center'; x.font = `700 ${s}px 'Grenze Gotisch', Georgia, serif`; x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(0, H * .24, W, H * .56); x.fillStyle = '#e8f0f2'; x.fillText('I can see', W / 2 + j(), H * .48 + j()); x.fillStyle = '#d9281a'; x.fillText('yo' + 'u'.repeat(1 + more), W / 2 + j(), H * .72 + j()); } t.needsUpdate = true; };
  return g;
}
export const wipe = g => { g.removeFromParent(); g.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose?.(); }); };
// A round magnifier for the spot under the cross, from the full camera picture.
export function loupe(scene, aim) {
  const back = scene.children.find(o => o.renderOrder === -100).material.uniforms, u = { uVideo: back.uVideo, uFit: back.uFit, uFlip: back.uFlip, uRes: back.uRes, uAim: { value: aim }, uBox: { value: new THREE.Vector4() } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'uniform vec4 uBox; varying vec2 p; void main() { p = position.xy; gl_Position = vec4(uBox.xy + position.xy * uBox.zw, 0., 1.); }',
    fragmentShader: `uniform sampler2D uVideo; uniform vec2 uFit, uRes; uniform float uFlip, uAim; uniform vec4 uBox; varying vec2 p; void main() { float r = length(p), e = 2. / (uBox.w * uRes.y); if (r > 1.) discard; vec2 v = (vec2(.5, 1. - uAim) + p * uBox.zw / 2. / 3. - .5) * uFit + .5; vec3 c = texture2D(uVideo, vec2(v.x, mix(v.y, 1. - v.y, uFlip))).rgb; vec2 a = abs(p); float hair = step(min(a.x, a.y), e * 1.4) * step(.16, max(a.x, a.y)); c = mix(c, vec3(.92, .86, .76), hair * .8); c = mix(c, vec3(.8, .14, .09), 1. - smoothstep(.05, .05 + e * 3., r)); c = mix(c, vec3(.05, .025, .02), smoothstep(.93 - e * 2., .93, r)); gl_FragColor = vec4(c, 1.); }` })); m.frustumCulled = false; m.renderOrder = 30; m.visible = false; scene.add(m);
  return { show(on, x, y, r) { m.visible = on; if (on) u.uBox.value.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2, r / innerWidth * 2, r / innerHeight * 2); } };
}
