// Draws the camera picture, the things in your room, and your own hand in front of them.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
export const V = (...a) => new THREE.Vector3(...a);
export const view = { props: {} };
// Real sizes: how big each thing is compared with the model file.
const SIZE = { Key: .92, Photo: .60, Doll: .78, Pistol: .80, Board: 1, Planchette: 1, Candle: 1.25, Bell: .8 };
const U = { uVideo: { value: null }, uFit: { value: new THREE.Vector2(1, 1) }, uFlip: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uHand: { value: null }, uDim: { value: 0.86 }, uSpot: { value: new THREE.Vector4(.5, .5, .1, 0) }, uTall: { value: 1 }, uNight: { value: 0 }, uBeam: { value: 1 } };
const HEAD = `uniform sampler2D uVideo, uHand; uniform vec2 uFit, uRes; uniform float uFlip, uDim, uTall, uNight, uBeam; uniform vec4 uSpot;
vec2 seen() { return (gl_FragCoord.xy / uRes - .5) * uFit + .5; }
vec3 room(vec2 v) { vec3 c = texture2D(uVideo, vec2(v.x, mix(v.y, 1. - v.y, uFlip))).rgb * uDim; if (uNight < .001) return c; // night: the lit room is shown as if only a torch lights it
  vec2 d = ((v - .5) / uFit + vec2(0., .04)) * vec2(uTall * uFit.x / uFit.y, 1.); float r = length(d), beam = (1. - smoothstep(.10, .47, r)) * uBeam, l = dot(c, vec3(.3, .59, .11)); vec3 far = l * l * vec3(.070, .085, .115), near = pow(c, vec3(1.45)) * vec3(1.12, 1., .82) * 1.1; return mix(c, far + near * beam, uNight); }
vec4 hand(vec2 v);
vec3 roomHere(vec2 v) { vec2 d = (v - uSpot.xy) * vec2(uTall, 1.); return room(v) * (1. - uSpot.w * exp(-dot(d, d) / (uSpot.z * uSpot.z)) * smoothstep(.3, .7, hand(v).r)); } // with the shadow of what you hold
vec4 hand(vec2 v) { return texture2D(uHand, vec2(v.x, 1. - v.y)); }
`;
let renderer, scene, camera, back, handTex, torch, glow, flames = [], env;
const swap = { Board: 0 };

function start(canvas, gl) { renderer = new THREE.WebGLRenderer(gl ? { canvas, context: gl, antialias: true } : { canvas, antialias: true, powerPreference: 'high-performance' }); renderer.autoClear = false; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; view.renderer = renderer; }
// The phone can throw the whole picture away when its memory runs short. Everything is drawn anew on a fresh canvas; nothing in the room moves.
function again(canvas, gl) { const o = renderer; start(canvas, gl); try { o.dispose(); } catch { /* it is gone already */ } wide = 0; wrap = null; sky(); torch.shadow.map = null; handTex.needsUpdate = true; for (const s of Object.values(stores)) s.t.needsUpdate = true; size(); return { camera, render }; }
function sky() { const p = new THREE.PMREMGenerator(renderer); env = p.fromScene(new RoomEnvironment(), .04).texture; p.dispose(); scene.environment = env; }
export function setup(canvas, gl) {
  if (scene) return again(canvas, gl); start(canvas, gl);
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(65, 1, .03, 30); scene.add(camera); Object.assign(view, { scene, camera });
  sky(); scene.environmentIntensity = .28;
  torch = new THREE.SpotLight(0xfff1dc, 2.6, 9, .75, .9, 1.25); torch.position.set(.035, .06, .02); torch.target.position.set(0, 0, -3); torch.castShadow = true; torch.shadow.mapSize.set(1024, 1024); torch.shadow.camera.near = .1; torch.shadow.camera.far = 5; torch.shadow.bias = -.001; torch.shadow.normalBias = .01; torch.shadow.radius = 5; camera.add(torch, torch.target);
  glow = new THREE.PointLight(0xffbd80, 0, 2.5, 1.8); scene.add(glow); view.flash = new THREE.PointLight(0xffc27a, 0, 6, 1.5); camera.add(view.flash);
  handTex = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat); U.uHand.value = handTex;
  back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: U, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'void main() { gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: HEAD + `void main() { vec2 v = seen(); gl_FragColor = vec4(roomHere(v), 1.); }` })); back.frustumCulled = false; back.renderOrder = -100; scene.add(back);
  size(); addEventListener('resize', () => size()); return { camera, render };
}
let wide = 0;
function size() { const w = innerWidth, h = innerHeight; if (renderer.domElement.dataset.walk && wide === w) return; wide = w; /* the walking engine measured this size: Safari's bars sliding must not change it */ renderer.setPixelRatio(Math.min(devicePixelRatio || 1, view.sharp || 2)); renderer.setSize(w, h, false); }

// Every thing we draw asks, for each dot on the screen: is my player's real hand in front of me here? If so it shows the camera picture instead.
export function under(m, name) {
  if (m.userData.under) return; m.userData.under = true; m.userData.held = { value: 0 }; m.userData.front = { value: 1 }; m.userData.lit = { value: 0 }; const clear = m.transparent;
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U, { uHeld: m.userData.held, uFront: m.userData.front, uLit: m.userData.lit });
    s.fragmentShader = s.fragmentShader.replace('void main() {', HEAD + 'uniform float uHeld, uFront, uLit;\nvoid main() {').replace('#include <map_fragment>', '#include <map_fragment>\n' + (/Key|Pistol/.test(name) ? '{ float g = dot(diffuseColor.rgb, vec3(.3, .59, .11)), red = smoothstep(.45, .8, (diffuseColor.r - diffuseColor.b) / (diffuseColor.r + .02)); vec3 iron = mix(vec3(.115, .12, .125), vec3(.15, .15, .15), smoothstep(.02, .25, g)); iron = mix(iron, vec3(.13, .10, .08), red * .35); diffuseColor.rgb = mix(diffuseColor.rgb, iron, METAL * .95); }' : '')).replace('METAL', /wood|walnut|grip|stock/i.test(m.name) ? '0.' : '1.').replace('#include <dithering_fragment>', `#include <dithering_fragment>
{ vec2 v = seen(); vec4 h = hand(v); float mine = smoothstep(.32, .68, h.r), far = 1. / gl_FragCoord.w;
  float cover = uHeld > .5 ? mine * mix(${/Photo|Doll/.test(name) ? 'smoothstep(.35, .65, h.a)' : 'smoothstep(.35, .65, h.b)'} * uFront, 1., clamp(uFront - 1., 0., 1.)) : mine * smoothstep(-.02, .02, far - h.g * 1.3);
  if (uHeld < .5) { float s = 0.; for (int i = 0; i < 5; i++) { float a = float(i) * 1.2566; s += hand(v + vec2(.016, .022) + .012 * vec2(cos(a), sin(a) * uTall)).r; } gl_FragColor.rgb *= 1. - .55 * s / 5.; }
  gl_FragColor.rgb += uLit * vec3(.30, .19, .06);
  ${clear ? 'gl_FragColor.a *= 1. - cover;' : 'gl_FragColor.rgb = mix(gl_FragColor.rgb, roomHere(v), cover);'} }`); };
  m.customProgramCacheKey = () => 'under' + clear + name + m.name; m.needsUpdate = true;
}
// Sends every picture of a model to the graphics chip one by one and lets go of the browser's own copy: an iPhone closes a page that keeps both.
const let_go = []; // which picture came from which file, so it can be fetched again
export async function settle(root, file) { const all = new Set(); root.traverse(o => { for (const m of [].concat(o.material || [])) for (const k in m) if (m[k]?.isTexture) all.add(m[k]); }); for (const t of all) { if (!t.image?.close) continue; send(t); if (file) let_go.push({ t, file }); await new Promise(r => setTimeout(r, 30)); } for (const t of all) t.image?.close?.(); }
const send = t => { renderer.resetState(); renderer.initTexture(t); renderer.resetState(); };
export async function refill() {
  for (const file of new Set(let_go.map(e => e.file))) { const d = await (await fetch(file)).arrayBuffer(), n = new DataView(d).getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(d, 20, n))), mine = let_go.filter(e => e.file === file);
    for (const im of j.images) { const ts = mine.filter(e => e.t.name === im.name).map(e => e.t); if (!ts.length) continue; const v = j.bufferViews[im.bufferView], p = await createImageBitmap(new Blob([new Uint8Array(d, 28 + n + (v.byteOffset || 0), v.byteLength)], { type: im.mimeType }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); for (const t of ts) { t.image = p; t.needsUpdate = true; } for (const t of ts) send(t); p.close(); await new Promise(r => setTimeout(r, 0)); } }
}
export async function load(file = '../room/props.glb') {
  const g = (await new GLTFLoader().loadAsync(file)).scene, blob = document.createElement('canvas'); blob.width = blob.height = 128; const x = blob.getContext('2d'), gr = x.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,.8)'); gr.addColorStop(.45, 'rgba(0,0,0,.42)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); const dark = new THREE.CanvasTexture(blob);
  const fire = new THREE.TextureLoader().load('../room/flame.png'); fire.colorSpace = THREE.SRGBColorSpace; view.fire = fire;
  for (const o of [...g.children]) { const holder = new THREE.Group(), k = SIZE[o.name] || 1; o.position.set(0, 0, 0); o.scale.setScalar(k); holder.add(o); holder.visible = false; holder.name = o.name; const b = new THREE.Box3().setFromObject(o), s = b.getSize(V()); holder.userData = { size: s, mid: b.getCenter(V()), r: Math.max(s.x, s.z) / 2 };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s.x * 1.3 + .02, s.z * 1.3 + .02), new THREE.MeshBasicMaterial({ map: dark, transparent: true, depthWrite: false, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.position.set(holder.userData.mid.x, .002, holder.userData.mid.z); m.renderOrder = -50; m.name = 'shade'; holder.add(m);
    holder.traverse(c => { if (!c.isMesh) return; c.frustumCulled = false; if (c.name !== 'shade') { c.castShadow = c.receiveShadow = true; } if (c.name !== 'shade') { const own = q => { const n = q.clone(); n.userData = {}; return n; }; c.material = Array.isArray(c.material) ? c.material.map(own) : own(c.material); } /* never shared: what is held or lit is told to one thing only */ for (const q of [].concat(c.material)) under(q, o.name); }); view.props[o.name] = holder; scene.add(holder); }
}
export function copy(name) { const o = view.props[name].clone(true); o.traverse(c => { if (c.isMesh && c.name !== 'shade') { c.material = c.material.clone(); c.material.userData = {}; under(c.material, name); } }); o.userData = view.props[name].userData; scene.add(o); return o; }
export function flame(o, on = true) { if (!o.userData.flame) { o.userData = { ...o.userData }; const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: view.fire, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); f.scale.set(.042, .062, 1); f.position.set(.002, .118, 0); o.add(f); o.userData.flame = f; flames.push(f); under(f.material, 'fire'); } o.userData.flame.visible = on; }
export function tell(o, { held, front, lit }) { o.traverse(c => { if (c.isMesh) for (const m of [].concat(c.material)) { const u = m.userData; if (!u.held) continue; if (held != null) u.held.value = held; if (front != null) u.front.value = front; if (lit != null) u.lit.value = lit; } if (c.name === 'shade' && held != null) c.visible = !held; }); }

// Things are lit as brightly as your room looks in the camera, so a board does not glow in a dark room.
let bright = .35;
export function matchLight({ data, width, height }) { let s = 0, n = 0; for (let y = height * .2 | 0; y < height * .85; y += 9) for (let x = width * .1 | 0; x < width * .9; x += 9) { const i = (y * width + x) * 4; s += data[i] * .3 + data[i + 1] * .59 + data[i + 2] * .11; n++; } bright += (s / n / 255 - bright) * .06; view.bright = bright; if (U.uNight.value > .5) return; renderer.toneMappingExposure = Math.max(.3, Math.min(1.15, .16 + bright * 1.75)); }
// The letter under the pointer, shown in its glass.
let glass, shown = '';
export function lens(p, u, v, letters, W, D) { let best = '', far = .021; for (const k in letters) { const [a, b] = letters[k], d = Math.hypot((a - u) * W, (b - v) * D); if (d < far) { far = d; best = k; } } if (!glass) { const c = document.createElement('canvas'); c.width = c.height = 128; glass = { x: c.getContext('2d'), t: new THREE.CanvasTexture(c) }; glass.t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.CircleGeometry(.0165, 32), new THREE.MeshBasicMaterial({ map: glass.t, transparent: true, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.position.set(0, .0185, -.012); m.renderOrder = 5; under(m.material, 'glass'); p.add(m); glass.m = m; }
  if (best !== shown) { shown = best; const { x, t } = glass; x.clearRect(0, 0, 128, 128); x.fillStyle = '#f1dfb8'; x.beginPath(); x.arc(64, 64, 63, 0, 7); x.fill(); x.fillStyle = '#1c0f08'; x.textAlign = 'center'; x.font = `700 ${best.length > 1 ? 44 : 104}px 'Grenze Gotisch', Georgia, serif`; x.fillText(best, 64, best.length > 1 ? 78 : 98); t.needsUpdate = true; } glass.m.visible = !!best; return best; }
// ---- one frame
let wrap;
export function picture({ map, texture }, vw, vh) {
  if (map) { U.uVideo.value = map; U.uFlip.value = 0; } else { if (!wrap) { wrap = new THREE.Texture(); wrap.colorSpace = THREE.NoColorSpace; } const p = renderer.properties.get(wrap); p.__webglTexture = texture; p.__webglInit = true; U.uVideo.value = wrap; U.uFlip.value = view.flip ?? 1; }
  const c = renderer.domElement, s = Math.max(c.width / vw, c.height / vh); U.uRes.value.set(c.width, c.height); U.uFit.value.set(c.width / (vw * s), c.height / (vh * s)); U.uTall.value = vw / vh; view.fit = U.uFit.value;
}
let store;
const stores = {};
export function handPicture(c, W, H) { if (c) { W = c.w; H = c.h; }
  const s = stores[W * H] ||= (() => { const d = new Uint8Array(W * H * 4), t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; return { d, t }; })(); store = s.d; handTex = s.t; U.uHand.value = handTex;
  store.fill(0); if (c) { const [x0, y0, x1, y1] = c.box; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * W + x, j = i * 4; store[j] = c.m[i]; store[j + 1] = Math.max(0, Math.min(255, c.z[i] / 1.3 * 255)); store[j + 2] = c.f[i]; store[j + 3] = c.t[i]; } } handTex.needsUpdate = true;
}
export function handShadow(x, y, r, k) { U.uSpot.value.set(x, y, r, k); }
export const tangents = () => { const e = camera.projectionMatrixInverse.elements; return [e[0] / view.fit.x, e[5] / view.fit.y]; }; // half the whole camera picture, as slopes
export function onScreen(p) { const v = p.clone().project(camera); return { x: (v.x + 1) / 2, y: (1 - v.y) / 2, front: v.z < 1 && p.clone().applyMatrix4(camera.matrixWorldInverse).z < 0 }; }
export function ray(x, y) { const v = V(x * 2 - 1, 1 - y * 2, .5).unproject(camera), o = camera.getWorldPosition(V()); return { o, d: v.sub(o).normalize() }; }
export function onPlane(x, y, h) { const { o, d } = ray(x, y); if (d.y > -.05) return null; const t = (h - o.y) / d.y; return t > 0 && t < 6 ? o.addScaledVector(d, t) : null; }
export function candle(p) { glow.intensity = p ? .28 + Math.sin(performance.now() / 90) * .03 + Math.sin(performance.now() / 37) * .02 : 0; if (p) glow.position.copy(p).add(V(0, .16, 0)); for (const f of flames) { const t = performance.now() / 1000 + f.id; f.scale.set(.042 + Math.sin(t * 13) * .002, .062 + Math.sin(t * 9) * .005, 1); } }
export function render() { if (view.hold) return; /* pictures are still being fetched again */ renderer.resetState(); renderer.clear(true, true, true); renderer.render(scene, camera); renderer.resetState(); }
// How dark the room is shown (0 as it is, 1 night) and how strong the torch is.
export function night(k, beam = 1, lamp = 1) { U.uNight.value = k; U.uBeam.value = beam; torch.intensity = k > .5 ? 7.5 * beam * lamp : 2.6; torch.angle = k > .5 ? .5 : .75; scene.environmentIntensity = k > .5 ? .025 + .03 * beam : .28; if (k > .5) renderer.toneMappingExposure = .95; }
