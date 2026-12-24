// The 3D scene drawn over the camera picture: her, the props, torchlight, shadows, and your bed as something she can hide behind.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EYE } from '../room/logic.js';
const V = (a = [0, 0, 0]) => new THREE.Vector3(...a);
export const W = { props: {}, clips: {}, ready: false, fps: 60, level: 1 };
let glass = new THREE.Group(), pane, frost, fingers = [], skins = new Set(), neck = [], renderer, scene, camera, torch, fill, envTex, her, mixer, action, headBone, morphs = [], hide = new THREE.Group(), shadows = new THREE.Group(), bodyShade, canvas, candleLight, flame, flash, salt;
const target = new THREE.Quaternion(), mat4 = new THREE.Matrix4();

export function setup(el) {
  canvas = el; renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, stencil: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0, 0); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(65, 1, 0.03, 20); camera.position.set(0, EYE, 0); scene.add(camera);
  const pm = new THREE.PMREMGenerator(renderer); envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environment = envTex; scene.environmentIntensity = 0.10;
  // the phone's own torch sits a few centimetres from its lens
  torch = new THREE.SpotLight(0xfff1dc, 4, 9, 0.72, 0.85, 1.25); torch.position.set(0.035, 0.06, 0.02); torch.target.position.set(0, 0, -3); camera.add(torch, torch.target);
  torch.castShadow = true; torch.shadow.mapSize.set(1024, 1024); torch.shadow.camera.near = 0.15; torch.shadow.camera.far = 6; torch.shadow.bias = -0.0012; torch.shadow.normalBias = 0.012; torch.shadow.radius = 5;
  fill = new THREE.AmbientLight(0x8fa0b8, 0.10); scene.add(fill);
  candleLight = new THREE.PointLight(0xffa04a, 0, 2.5, 1.8); scene.add(candleLight); flash = new THREE.PointLight(0xffc27a, 0, 6, 1.5); flash.position.set(0.05, -0.05, -0.55); camera.add(flash);
  scene.add(hide, shadows, glass); makeFingers(); size(); addEventListener('resize', size);
}
function size() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, W.level > 0 ? 2 : 1.3)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }

export async function load(onProgress) {
  const part = [0, 0], tell = () => onProgress?.((part[0] * 10.3 + part[1] * 3.4) / 13.7), L = new GLTFLoader();
  const get = (url, i, total) => new Promise((ok, no) => L.load(url, g => { part[i] = 1; tell(); ok(g); }, e => { part[i] = Math.min(1, e.loaded / (e.total || total)); tell(); }, no));
  const [g, p] = await Promise.all([get('../ghost.glb', 0, 10.3e6), get('../room/props.glb', 1, 3.4e6)]), aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const dress = (root, solid) => root.traverse(o => {
    if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
    for (const m of [].concat(o.material)) { for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k]) m[k].anisotropy = aniso; if (m.alphaTest) { m.alphaToCoverage = true; m.alphaTest = 0.35; } if (solid && m.name !== 'Dress') m.side = THREE.FrontSide; }
  });
  her = new THREE.Group(); her.add(g.scene); her.visible = false; scene.add(her); dress(g.scene, false); g.scene.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) skins.add(m); });
  g.scene.traverse(o => { if (o.isBone && /Head$/.test(o.name)) headBone = o; if (o.morphTargetDictionary && 'Scream' in o.morphTargetDictionary) morphs.push([o, o.morphTargetDictionary.Scream]); });
  her.updateMatrixWorld(true); neck = [headBone.parent, headBone].map(b => [b, V([0, 0, 1]).applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()).invert())]);
  mixer = new THREE.AnimationMixer(g.scene); for (const c of g.animations) W.clips[c.name] = c;
  // how far her head sits in front of her feet in each movement, so she can be placed by her face
  W.lead = {}; W.high = {};
  for (const [n, c] of Object.entries(W.clips)) { const a = mixer.clipAction(c); a.play(); let z = 0, y = 0; for (let i = 0; i < 8; i++) { mixer.setTime(c.duration * i / 8); her.updateMatrixWorld(true); const h = headBone.getWorldPosition(V()); z += h.z / 8; y += h.y / 8; } a.stop(); W.lead[n] = z; W.high[n] = y; }
  dress(p.scene, true); for (const o of [...p.scene.children]) { const holder = new THREE.Group(); o.position.set(0, 0, 0); holder.add(o); holder.visible = false; holder.name = o.name; scene.add(holder); W.props[o.name] = holder; }
  const blob = document.createElement('canvas'); blob.width = blob.height = 128; const x = blob.getContext('2d'), gr = x.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,.8)'); gr.addColorStop(0.45, 'rgba(0,0,0,.42)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(blob), shade = (w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.rotation.x = -Math.PI / 2; m.position.y = 0.003; m.renderOrder = 1; return m; };
  for (const [n, w, h] of [['Board', .52, .39], ['Doll', .34, .36], ['Bell', .15, .15], ['Photo', .25, .30], ['Key', .09, .19], ['Candle', .10, .10]]) W.props[n].add(shade(w, h));
  bodyShade = shade(0.95, 1.5); bodyShade.visible = false; scene.add(bodyShade);
  const ft = new THREE.TextureLoader().load('../room/flame.png'); ft.colorSpace = THREE.SRGBColorSpace; flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: ft, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); flame.scale.set(0.035, 0.05, 1); flame.position.set(0.0015, 0.096, 0); flame.visible = false; W.props.Candle.add(flame);
  const n = 260, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); salt = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xf3efe6, size: 0.011, transparent: true, opacity: 0, depthWrite: false })); salt.frustumCulled = false; salt.v = new Float32Array(n * 3); salt.life = 0; scene.add(salt);
  try { await renderer.compileAsync(scene, camera); } catch { /* compiled on first use instead */ } W.ready = true;
}
// The real bed: an unseen block that covers whatever is behind it, plus unseen surfaces that catch shadows.
export function buildRoom(bed) {
  for (const g of [hide, shadows]) for (const c of [...g.children]) { g.remove(c); c.geometry.dispose(); }
  const catcher = new THREE.ShadowMaterial({ opacity: 0.62, transparent: true, depthWrite: false }), floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), catcher); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; shadows.add(floor);
  const under = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshBasicMaterial({ colorWrite: false })); under.rotation.x = -Math.PI / 2; under.position.y = -0.004; under.renderOrder = -10; hide.add(under);
  if (!bed) return;
  const h = bed.top - bed.gap, deep = 2, mid = V(bed.l).addScaledVector(V(bed.e), bed.width / 2).addScaledVector(V(bed.back), deep / 2 + 0.01), turn = Math.atan2(-bed.e[2], bed.e[0]);
  const block = new THREE.Mesh(new THREE.BoxGeometry(bed.width + 0.04, h, deep), new THREE.MeshBasicMaterial({ colorWrite: false })); block.position.set(mid.x, bed.gap + h / 2, mid.z); block.rotation.y = turn; block.renderOrder = -10; hide.add(block);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(bed.width, deep), catcher); top.rotation.set(-Math.PI / 2, 0, turn); top.position.set(mid.x, bed.top + 0.004, mid.z); top.receiveShadow = true; shadows.add(top);
}
export function aim(m) { mat4.set(m[0][0], m[0][1], m[0][2], 0, m[2][0], m[2][1], m[2][2], 0, -m[1][0], -m[1][1], -m[1][2], 0, 0, 0, 0, 1); target.setFromRotationMatrix(mat4); }

// ---- her
export function play(name, { speed = 1, from = 0, once = false, fade = 0.18 } = {}) {
  const a = mixer.clipAction(W.clips[name]); if (action !== a) { a.reset(); a.time = from * W.clips[name].duration; a.play(); if (action && fade) a.crossFadeFrom(action, fade, false); else action?.stop(); action = a; }
  a.timeScale = speed; a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity); a.clampWhenFinished = once; W.clip = name; if (!fade) mixer.update(0); return a;
}
// She keeps her eyes on the phone: bend the neck, then the head, up to a limit, whatever the body is doing.
function stare(k) {
  const c = camera.getWorldPosition(V()), q = new THREE.Quaternion(), w = new THREE.Quaternion(), p = new THREE.Quaternion(), none = new THREE.Quaternion();
  neck.forEach(([b, front], i) => { b.updateWorldMatrix(true, false); b.getWorldQuaternion(w); const now = front.clone().applyQuaternion(w), want = c.clone().sub(b.getWorldPosition(V())).normalize(); q.setFromUnitVectors(now, want); const a = 2 * Math.acos(Math.min(1, Math.abs(q.w))), most = i ? 0.75 : 0.55, share = (i ? 1 : 0.5) * k; q.slerpQuaternions(none, q.clone(), Math.min(share, a > 0 ? most / a : 1)); b.parent.getWorldQuaternion(p); b.quaternion.copy(p.invert().multiply(q).multiply(w)); });
}
export const pace = speed => { if (action) action.timeScale = speed; };
export const frameAt = f => { if (action) { action.time = f * W.clips[W.clip].duration; } };
// Put her face above `head` (x, z), body stretching away behind it, turned to `toward`.
export function putHer(head, toward, y = 0, upside = false) {
  if (her.parent !== scene) { scene.add(her); inGlass(false); } const dir = Math.atan2(toward[0] - head[0], toward[2] - head[2]), k = W.lead[W.clip]; her.scale.setScalar(1); her.rotation.set(0, dir, upside ? Math.PI : 0); her.position.set(head[0] - Math.sin(dir) * k, y, head[2] - Math.cos(dir) * k); her.visible = true;
  const crawl = /crawl|scuttle/.test(W.clip); bodyShade.visible = !upside; bodyShade.scale.set(crawl ? 1 : 0.75, crawl ? 1 : 0.42, 1); bodyShade.rotation.z = dir; bodyShade.position.set(head[0] - Math.sin(dir) * (crawl ? 0.5 : k), y + 0.004, head[2] - Math.cos(dir) * (crawl ? 0.5 : k));
}
export function hideHer() { if (her) { her.visible = false; bodyShade.visible = false; scream(0); hide.visible = true; torch.color.set(0xfff1dc); } W.faceOn = false; }
export function scream(v) { for (const [o, i] of morphs) o.morphTargetInfluences[i] = v; }
export const herHead = () => { const p = headBone.getWorldPosition(V()); return [p.x, p.y, p.z]; };
// How far to sink her so the top of her head fits under something `gap` high.
export function sink(gap) { if (her.parent !== scene) scene.add(her); her.updateMatrixWorld(true); return Math.min(0, gap - 0.21 - (headBone.getWorldPosition(V()).y - her.position.y)); }
export const herShown = () => !!her?.visible;
// In your face: fixed to the phone, so there is no looking away.
export function inFace(t) {
  if (her.parent !== camera) { inGlass(false); camera.add(her); W.faceOn = true; hide.visible = false; bodyShade.visible = false; } her.visible = true; her.rotation.set(0, 0, 0); her.position.set(0, 0, 0); her.updateMatrixWorld(true);
  const h = camera.worldToLocal(headBone.getWorldPosition(V())), d = 0.62 - 0.27 * Math.min(1, t / 0.12), j = 0.012; her.position.set(-h.x + (Math.random() - .5) * j, -h.y - 0.075 + (Math.random() - .5) * j, -h.z - d); scream(Math.min(1, t / 0.08));
}
// ---- things
export function put(name, p, yaw = 0, pitch = 0, big = 1) { const o = W.props[name]; if (o.parent !== scene) scene.add(o); o.traverse(c => { c.castShadow = c.isMesh && c.renderOrder !== 1; }); o.scale.setScalar(big); o.position.set(...p); o.rotation.set(pitch, yaw, 0, 'YXZ'); o.visible = true; for (const c of o.children) if (c.renderOrder === 1) c.visible = !pitch; return o; }
export const drop = name => { W.props[name].visible = false; };
export const where = name => { const p = W.props[name].getWorldPosition(V()); return [p.x, p.y, p.z]; };
export const faceYaw = p => Math.atan2(-p[0], -p[2]);
// Bring a thing up to the player's eyes and turn it over.
const POSE = { Photo: [1.25, .34, 0], Key: [1.2, .24, .5], Doll: [.12, .46, -.12], Bell: [.25, .32, 0], Pistol: [.1, .5, 1.1], Board: [1.1, .5, 0] };
export function hold(name) {
  const o = W.props[name], a = o.getWorldPosition(V()), q = o.getWorldQuaternion(new THREE.Quaternion()); camera.attach(o); o.traverse(c => { c.castShadow = false; }); const p0 = o.position.clone(), q0 = o.quaternion.clone(), [tilt, d] = POSE[name]; for (const c of o.children) if (c.renderOrder === 1) c.visible = false;
  return t => { const k = 1 - (1 - Math.min(1, t / 0.7)) ** 3, turn = POSE[name][2] + Math.sin(t * 0.9) * 0.55; const q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, turn, 0, 'XYZ')); o.position.lerpVectors(p0, new THREE.Vector3(0, name === 'Doll' ? -0.13 : -0.01, -d), k); o.quaternion.slerpQuaternions(q0, q1, k); };
}
export function pistol(on, reload = 0) { const o = W.props.Pistol; W.armed = false; if (!on) { o.visible = false; return; } if (o.parent !== camera) { camera.add(o); o.traverse(c => { c.castShadow = false; }); } W.kick = (W.kick || 0) * 0.86; o.visible = true; o.scale.setScalar(1); o.position.set(0.062, -0.135 - reload * 0.12, -0.30 + W.kick * 0.06); o.rotation.set(W.kick * 0.55 - reload * 0.9, 0.07, 0); }
export function fire(dirHit) {
  W.kick = 1; flash.intensity = 14; const p = salt.geometry.attributes.position, d = camera.getWorldDirection(V()), o = V([0.05, -0.06, -0.55]).applyMatrix4(camera.matrixWorld);
  for (let i = 0; i < p.count; i++) { p.setXYZ(i, o.x, o.y, o.z); const s = 3 + Math.random() * 7, r = () => (Math.random() - .5) * 0.16; salt.v.set([(d.x + r()) * s, (d.y + r()) * s, (d.z + r()) * s], i * 3); } salt.life = 0.7; p.needsUpdate = true;
}
export function burst(p) { const a = salt.geometry.attributes.position; for (let i = 0; i < a.count; i++) { a.setXYZ(i, ...p); salt.v.set([(Math.random() - .5) * 3, Math.random() * 2.2, (Math.random() - .5) * 3], i * 3); } salt.life = 0.9; a.needsUpdate = true; }
export function candle(on) { flame.visible = on; W.candle = on; }
export function planchette(u, v, turn = 0) { // letters.json place on the board -> world
  const b = W.props.Board, o = W.props.Planchette, p = b.localToWorld(V([(u - .5) * .42, .0142, (v - .5) * .294 + .0])); if (o.parent !== scene) scene.add(o); o.visible = true; o.scale.copy(b.scale); o.position.copy(p); o.rotation.set(0, b.rotation.y + turn, 0);
}
export function torchOn(k) { W.torch = k; }
// Match the light of the real camera picture: its brightness and its colour.
export function match(r, g, b) { W.lum = (r + g + b) / 3; const m = Math.max(r, g, b, 1); W.tint = [0.55 + 0.45 * r / m, 0.55 + 0.45 * g / m, 0.55 + 0.45 * b / m]; }

let clock = 0, slow = 0, near = 1, nearTo = 1;
export const dimNear = v => { nearTo = v; }; // a camera darkens the picture when something bright fills it

export function draw(t, dt) {
  if (!renderer) return; clock += dt; near += (nearTo - near) * Math.min(1, dt * 6); W.fps += ((dt ? 1 / dt : 60) - W.fps) * 0.03; if (W.ready && W.level > 0 && dt < 0.2) { slow = W.fps < 24 ? slow + dt : 0; if (slow > 3) { W.level = 0; torch.shadow.mapSize.set(512, 512); torch.shadow.map?.dispose(); torch.shadow.map = null; size(); } }
  camera.quaternion.slerp(target, W.snap ? 1 : 1 - Math.exp(-dt * 26)); mixer?.update(dt); if (her?.visible && !W.faceOn && W.stare && her.parent === scene) stare(W.stare); const on = W.torch ?? 1, dim = W.lum == null ? 1 : Math.max(0.55, Math.min(1.5, 0.55 + W.lum / 110));
  torch.intensity = (W.faceOn ? 1.3 : 4) * dim * on * near; if (W.tint && !W.faceOn) torch.color.setRGB(W.tint[0], W.tint[1] * 0.98, W.tint[2] * 0.94); fill.intensity = 0.05 + 0.10 * dim * on; scene.environmentIntensity = 0.02 + 0.09 * dim * on; flash.intensity *= Math.exp(-dt * 16);
  if (flame) { const f = 1 + 0.07 * Math.sin(clock * 11) + 0.05 * Math.sin(clock * 23.7); flame.scale.set(0.035 * (2 - f), 0.05 * f, 1); candleLight.intensity = W.candle ? 0.30 * f : 0; if (W.candle) { candleLight.position.copy(flame.getWorldPosition(V())); candleLight.position.y += 0.03; } }
  if (salt?.life > 0) { salt.life -= dt; const p = salt.geometry.attributes.position; for (let i = 0; i < p.count; i++) { salt.v[i * 3 + 1] -= 6 * dt; p.setXYZ(i, p.getX(i) + salt.v[i * 3] * dt, Math.max(0.004, p.getY(i) + salt.v[i * 3 + 1] * dt), p.getZ(i) + salt.v[i * 3 + 2] * dt); } p.needsUpdate = true; salt.material.opacity = Math.max(0, Math.min(1, salt.life * 2)); }
  renderer.render(scene, camera);
}
export const shotOf = () => { renderer.render(scene, camera); return canvas.toDataURL('image/png'); };
export const debug = () => ({ scene, camera, her, torch, renderer });
// ---- mapping helpers and a pretend room for testing without a camera
let line;
export function outline(bed) {
  if (line) { scene.remove(line); line.traverse(o => o.geometry?.dispose()); line = null; } if (!bed) return; const P = [], c = (a, y, d) => V(bed.l).addScaledVector(V(bed.e), a).addScaledVector(V(bed.back), d).setY(y), seg = (a, b) => P.push(a, b), w = bed.width, t = bed.top, g = bed.gap;
  seg(c(0, g, 0), c(w, g, 0)); seg(c(0, t, 0), c(w, t, 0)); seg(c(0, 0, 0), c(0, t, 0)); seg(c(w, 0, 0), c(w, t, 0)); seg(c(0, t, 0), c(0, t, .5)); seg(c(w, t, 0), c(w, t, .5));
  line = new THREE.Group(); const mat = new THREE.MeshBasicMaterial({ color: 0xe6b35c, depthTest: false, toneMapped: false });
  for (let i = 0; i < P.length; i += 2) { const a = P[i], b = P[i + 1], m = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, Math.max(0.01, a.distanceTo(b)), 8), mat); m.position.copy(a).lerp(b, 0.5); m.quaternion.setFromUnitVectors(V([0, 1, 0]), b.clone().sub(a).normalize()); m.renderOrder = 9; m.frustumCulled = false; line.add(m); } scene.add(line);
}
export function pretend(bed) {
  const g = new THREE.Group(), box = (w, h, d, x, y, z, c, r = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: c, roughness: .9 })); m.position.set(x, y, z); m.rotation.y = r; m.receiveShadow = m.castShadow = true; if (h > 2 || w === 9) { m.material.depthWrite = false; m.renderOrder = y < 0 ? -28 : -29; m.castShadow = false; } g.add(m); };
  W.skin();
  const mid = V(bed.l).addScaledVector(V(bed.e), bed.width / 2).addScaledVector(V(bed.back), 1), h = bed.top - bed.gap;
  box(bed.width - .01, h - .01, 1.98, mid.x, bed.gap + h / 2, mid.z, 0x6d7886, Math.atan2(-bed.e[2], bed.e[0])); box(9, .1, 9, 0, -.052, 0, 0x5d5148); box(.1, 2.7, 9, -1.5, 1.35, 0, 0x8f8778); box(.1, 2.7, 9, 2.1, 1.35, 0, 0x8f8778); box(9, 2.7, .1, 0, 1.35, -2.4, 0x8f8778); box(9, 2.7, .1, 0, 1.35, .75, 0x8f8778); box(9, .1, 9, 0, 2.72, 0, 0x9a948a); g.pretend = true; scene.add(g); hide.traverse(o => { if (o.isMesh) o.material.visible = false; });
}

// ---- your hand: unseen fingers that hide whatever is behind them, and things that sit in the palm
const BONES = [[1, 2, .013], [2, 3, .012], [3, 4, .011], [5, 6, .0115], [6, 7, .0105], [7, 8, .0095], [9, 10, .0115], [10, 11, .0105], [11, 12, .0095], [13, 14, .011], [14, 15, .010], [15, 16, .009], [17, 18, .010], [18, 19, .009], [19, 20, .008], [0, 1, .016], [0, 5, .015], [0, 9, .015], [0, 13, .015], [0, 17, .014], [5, 17, .012]];
function makeFingers() { const m = new THREE.MeshBasicMaterial({ colorWrite: false }); W.skin = () => { m.dispose(); const k = new THREE.MeshStandardMaterial({ color: 0xb98563, roughness: .7 }); for (const o of fingers) o.material = k; }; fingers = BONES.map(([, , r]) => { const o = new THREE.Mesh(new THREE.CapsuleGeometry(r, 1, 3, 8), m); o.visible = false; o.renderOrder = -9; o.frustumCulled = false; camera.add(o); return o; }); }
const UP = new THREE.Vector3(0, 1, 0);
export function handMask(h) { const armed = W.props.Pistol?.visible && W.armed; BONES.forEach(([a, b, r], i) => { const o = fingers[i]; o.visible = !!h && !(armed && (i < 6 || i > 14)); if (!o.visible) return; // the gun lies along the pointing finger, over it
    const A = V(h.pts[a]), B = V(h.pts[b]), d = B.clone().sub(A), l = d.length(); o.position.copy(A).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(UP, d.normalize()); o.scale.set(1, Math.max(.2, l), 1); }); }
// How the palm is turned: x across the knuckles, y towards the fingers, z out of the back of the hand.
function palmTurn(h) { const y = V(h.pts[9]).sub(V(h.pts[0])).normalize(), x = V(h.pts[17]).sub(V(h.pts[5])), z = x.cross(y).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z)); }
const LIE = { Key: [1.35, Math.PI, 0], Photo: [1.4, 0, 0], Doll: [.1, 0, 0], Bell: [0, 0, 0] }, GRIP = { Key: [0, 0, -.062], Photo: [0, 0, .085], Doll: [0, .06, 0], Bell: [0, .1, 0] };
let kept = null; // GRIP: where on the thing your fingers close
// Carry a thing in the hand. It starts where it lay and turns as the hand turns.
export function carry(name, h, dt) {
  const o = W.props[name]; if (kept !== name) { camera.attach(o); o.scale.setScalar(1); o.traverse(c => { c.castShadow = false; if (c.renderOrder === 1) c.visible = false; }); kept = name; o.turn0 = null; }
  const q = palmTurn(h), side = Math.sign(V([0, 0, 1]).applyQuaternion(q).z) || 1; if (o.side !== side && o.turn0) o.turn0 = null; o.side = side; // re-seat when the palm flips over
  if (!o.turn0) { const face = new THREE.Quaternion().setFromEuler(new THREE.Euler(...LIE[name])); o.turn0 = q.clone().invert().multiply(face); }
  const at = V(h.pts[4]).add(V(h.pts[8])).add(V(h.pts[9])).multiplyScalar(1 / 3), k = 1 - Math.exp(-dt * 13); o.quaternion.slerp(q.multiply(o.turn0), k); at.sub(V(GRIP[name]).applyQuaternion(o.quaternion)); o.position.lerp(at, k);
}
export function letGo(name) { if (kept === name) kept = null; W.props[name].visible = false; }
// The pistol in the fist, barrels along the line from your eye past your fingertip.
export function gunHand(h, dt, reload = 0) {
  const o = W.props.Pistol; if (o.parent !== camera) { camera.add(o); o.traverse(c => { c.castShadow = false; }); o.position.set(.05, -.4, -.35); } W.kick = (W.kick || 0) * Math.exp(-dt * 9); o.visible = true; W.armed = true; o.scale.setScalar(.85);
  const aimed = V(h.pts[8]).normalize().multiplyScalar(3), at = V(h.pts[0]).lerp(V(h.pts[5]), .72).add(V([0, .012 - reload * .1, W.kick * .05])), k = 1 - Math.exp(-dt * 16); o.position.lerp(at, k);
  const m = new THREE.Matrix4().lookAt(at, aimed, UP), q = new THREE.Quaternion().setFromRotationMatrix(m).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(W.kick * .6 - reload * .9, 0, 0))); o.quaternion.slerp(q, k);
}
export function gunAway(dt) { const o = W.props.Pistol; if (o.parent === camera && o.visible) { o.position.y -= dt * 1.4; if (o.position.y < -.6) o.visible = false; } }
export function saltFrom(p, dir) { const a = salt.geometry.attributes.position, o = V(p).applyMatrix4(camera.matrixWorld); for (let i = 0; i < a.count; i++) { a.setXYZ(i, o.x, o.y, o.z); const s = 1.5 + Math.random() * 3, r = () => (Math.random() - .5) * .35; salt.v.set([(dir[0] + r()) * s, (dir[1] + r()) * s + .6, (dir[2] + r()) * s], i * 3); } salt.life = 1; a.needsUpdate = true; }
export function haze(p, on) { if (!on) { if (W.pinch) W.pinch.visible = false; return; } if (!W.pinch) { const g = new THREE.BufferGeometry(), n = 90, a = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) a[i] = (Math.random() + Math.random() + Math.random() - 1.5) * .022; g.setAttribute('position', new THREE.BufferAttribute(a, 3)); W.pinch = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xf3efe6, size: .005 })); W.pinch.frustumCulled = false; camera.add(W.pinch); } W.pinch.visible = true; W.pinch.position.set(...p); }

// ---- the mirror: she stands in the reflected room, seen only through the glass
function inGlass(on) { her.traverse(o => { if (o.isMesh) o.castShadow = !on; }); for (const m of skins) if (m.stencilWrite !== on) { m.stencilWrite = on; m.stencilRef = 1; m.stencilFunc = on ? THREE.EqualStencilFunc : THREE.AlwaysStencilFunc; m.needsUpdate = true; } }
export function setMirror(m) {
  if (pane) { scene.remove(pane); pane.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); pane = null; } W.mirror = m; if (!m) return;
  pane = new THREE.Group(); pane.position.set(...m.c); pane.rotation.y = Math.atan2(m.n[0], m.n[2]); const g = new THREE.PlaneGeometry(m.w, m.h), hole = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp })); hole.renderOrder = -20;
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(Math.min(1024, 512 * m.h / m.w)); frost = { c, x: c.getContext('2d'), t: new THREE.CanvasTexture(c) }; frost.t.colorSpace = THREE.SRGBColorSpace; const skin = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: frost.t, transparent: true, depthWrite: false, toneMapped: false })); skin.position.z = .004; skin.renderOrder = 8; pane.add(hole, skin); scene.add(pane);
  // reflection in the plane of the glass
  const n = V(m.n), d = -n.dot(V(m.c)); glass.matrixAutoUpdate = false; glass.matrix.set(1 - 2 * n.x * n.x, -2 * n.x * n.y, -2 * n.x * n.z, -2 * n.x * d, -2 * n.x * n.y, 1 - 2 * n.y * n.y, -2 * n.y * n.z, -2 * n.y * d, -2 * n.x * n.z, -2 * n.y * n.z, 1 - 2 * n.z * n.z, -2 * n.z * d, 0, 0, 0, 1); glass.matrixWorldNeedsUpdate = true;
}
// Stand her at a real place `p` in the room, but only her reflection is there. `y` lifts her.
export function reflect(p, toward, y = 0) { if (her.parent !== glass) { glass.add(her); inGlass(true); } hide.visible = false; bodyShade.visible = false; const dir = Math.atan2(toward[0] - p[0], toward[2] - p[2]), k = W.lead[W.clip]; her.scale.setScalar(1); her.rotation.set(0, dir, 0); her.position.set(p[0] - Math.sin(dir) * k, y, p[2] - Math.cos(dir) * k); her.visible = true; }
// Drawing on the glass: breath with words wiped into it, and cracks.
export function mist(word, k = 1) { const { c, x, t } = frost; x.clearRect(0, 0, c.width, c.height); if (k <= 0) { t.needsUpdate = true; return; } x.globalAlpha = .55 * k; const g = x.createRadialGradient(c.width / 2, c.height / 2, 20, c.width / 2, c.height / 2, Math.max(c.width, c.height) * .62); g.addColorStop(0, '#c9d2d4'); g.addColorStop(.7, '#9aa5a8'); g.addColorStop(1, 'rgba(120,130,134,0)'); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height); if (word) { x.globalAlpha = k; x.globalCompositeOperation = 'destination-out'; const L = word.split(' '); let f = 150; const font = () => { x.font = `700 ${f}px 'Grenze Gotisch', Georgia, serif`; }; font(); while (f > 40 && Math.max(...L.map(w => x.measureText(w).width)) > c.width * .84) { f -= 6; font(); } x.textAlign = 'center'; L.forEach((w, i) => { const y = c.height / 2 + (i - (L.length - 1) / 2) * f * 1.05 + f * .3; x.fillText(w, c.width / 2, y); x.fillRect(c.width / 2 - 60 + i * 50, y, 4, 40 + i * 30); }); x.globalCompositeOperation = 'source-over'; } x.globalAlpha = 1; t.needsUpdate = true; }
export function crack(stage) { const { c, x, t } = frost; x.lineCap = 'round'; const R = Math.random, ox = c.width * (.35 + R() * .3), oy = c.height * (.35 + R() * .3); for (let i = 0; i < 13; i++) { let a = i / 13 * 6.28 + R() * .3, px = ox, py = oy, w = 4; for (let k = 0; k < 14; k++) { a += (R() - .5) * .5; const l = 14 + R() * 30, qx = px + Math.cos(a) * l, qy = py + Math.sin(a) * l; x.strokeStyle = 'rgba(12,14,16,.75)'; x.lineWidth = w + 1.5; x.beginPath(); x.moveTo(px + 1.5, py + 1.5); x.lineTo(qx + 1.5, qy + 1.5); x.stroke(); x.strokeStyle = 'rgba(236,242,244,.9)'; x.lineWidth = w * .5; x.beginPath(); x.moveTo(px, py); x.lineTo(qx, qy); x.stroke(); px = qx; py = qy; w = Math.max(.8, w * .88); if (stage < 2 && k > 7) break; } } t.needsUpdate = true; }
export function edge(on) { const o = pane?.getObjectByName('edge'); if (o) { o.visible = on; return; } if (!on || !pane) return; const { w, h } = W.mirror, g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: 0xe6b35c, depthTest: false, toneMapped: false }); g.name = 'edge'; for (const [a, b, x, y] of [[w, .012, 0, h / 2], [w, .012, 0, -h / 2], [.012, h, w / 2, 0], [.012, h, -w / 2, 0]]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(a, b), m); q.position.set(x, y, .006); q.renderOrder = 9; g.add(q); } pane.add(g); }
export function project(p) { const v = V(p).project(camera), f = V(p).applyMatrix4(camera.matrixWorldInverse); return f.z < -.05 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 ? [(v.x + 1) / 2, (1 - v.y) / 2] : null; }
export function pretendBath(m) { const g = new THREE.Group(), n = V(m.n), box = (w, h, d, p, c, r = 0) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: c, roughness: .5 })); q.position.copy(p); q.rotation.y = r; q.receiveShadow = true; q.material.depthWrite = false; q.renderOrder = -29; g.add(q); return q; }, r = Math.atan2(n.x, n.z), c = V(m.c); box(4, 2.7, .1, c.clone().setY(1.35).addScaledVector(n, -.07), 0x93a5a3, r); const q = box(m.w, m.h, .01, c.clone().addScaledVector(n, -.008), 0x10171a, r); q.renderOrder = -28; box(4, .1, 6, V([0, -.06, 0]), 0x77807e, r); g.pretend = true; scene.add(g); return g; }
export const unpretend = () => { for (const c of [...scene.children]) if (c.isGroup && c.pretend) scene.remove(c); };
