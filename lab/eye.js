// The camera and where the phone is. One picture at a time: the same picture is shown, searched for the hand and matched to the phone's place, so nothing trails behind.
// This product includes the XR Engine software developed by Niantic Spatial, Inc. Copyright (c) 2026 Niantic Spatial, Inc. All rights reserved. License: https://github.com/8thwall/engine/blob/main/LICENSE
import * as THREE from 'three';
const ENGINE = 'https://cdn.jsdelivr.net/npm/@8thwall/engine-binary@1.0.0/dist/xr.js', LONG = 512, TALL = 1.4;
export const eye = { mode: '', tracking: 'none', why: '', torch: null, fps: 0, w: 0, h: 0, off: 0 };
let script; export const words = e => { if (!e) return ''; if (e.message) return e.message; try { return JSON.stringify(e).slice(0, 300); } catch { return String(e); } };
export function fetchEngine() { return script ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = ENGINE; s.crossOrigin = 'anonymous'; s.async = true; s.dataset.preloadChunks = 'slam'; addEventListener('xrloaded', () => ok(window.XR8), { once: true }); s.onerror = () => { script = null; no(new Error('engine')); }; document.head.append(s); if (window.XR8) ok(window.XR8); }); }
async function light(on) { const t = eye.track; if (!t) return false; try { await t.applyConstraints({ advanced: [{ torch: on }] }); eye.torch = on; return true; } catch { return false; } }
export const torch = light;
// Lets go of the camera and the tracker, so both can be started afresh.
export async function end() { cancelAnimationFrame(eye.raf); try { window.XR8.stop(); window.XR8.clearCameraPipelineModules(); } catch { /* already stopped */ } try { eye.track?.stop(); } catch { /* gone */ } eye.track = null; eye.mode = ''; eye.tracking = 'none'; await new Promise(r => setTimeout(r, 400)); }

// Walking tracking: position and real metres.
export function walk(canvas, { setup, frame, lost }) {
  return new Promise((ok, no) => {
    const XR8 = window.XR8; let begun = false, three;
    const give = setTimeout(() => { if (!begun) stop(new Error('camera')); }, 75000), stop = e => { clearTimeout(give); try { XR8.stop(); XR8.clearCameraPipelineModules(); } catch { /* already stopped */ } no(e); };
    XR8.XrController.configure({ disableWorldTracking: !!eye.still, scale: 'absolute' });
    XR8.addCameraPipelineModules([XR8.CameraPixelArray.pipelineModule({ luminance: false, maxDimension: LONG }), XR8.XrController.pipelineModule(), {
      name: 'house',
      onCameraStatusChange: ({ status, stream, video }) => { if (status === 'hasStream') eye.track = stream?.getVideoTracks()[0]; if (status === 'hasVideo' && video) { eye.w = video.videoWidth; eye.h = video.videoHeight; } if (status === 'failed') stop(new Error('camera refused')); },
      onStart: ({ canvas, GLctx, videoWidth, videoHeight }) => {
        begun = true; clearTimeout(give); canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost?.(); }, { once: true }); eye.mode = 'walk'; eye.w = videoWidth; eye.h = videoHeight; three = setup(canvas, GLctx);
        XR8.XrController.updateCameraProjectionMatrix({ cam: { pixelRectWidth: canvas.width, pixelRectHeight: canvas.height, nearClipPlane: 0.03, farClipPlane: 30 }, origin: { x: 0, y: TALL, z: 0 }, facing: { w: 1, x: 0, y: 0, z: 0 } }); ok('walk');
      },
      onVideoSizeChange: ({ videoWidth, videoHeight }) => { eye.w = videoWidth; eye.h = videoHeight; },
      onException: e => { eye.why = words(e); (eye.errors ||= []).push(e); if (!begun) stop(e); },
      onUpdate: ({ processGpuResult, processCpuResult }) => {
        const r = processCpuResult.reality, p = processGpuResult.camerapixelarray; if (!r?.realityTexture || !three) return; const { camera } = three;
        eye.tracking = r.trackingStatus || 'none'; eye.why = r.trackingReason || '';
        if (r.intrinsics) { camera.projectionMatrix.fromArray(r.intrinsics); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); } if (r.rotation) camera.quaternion.set(r.rotation.x, r.rotation.y, r.rotation.z, r.rotation.w); if (r.position) camera.position.set(r.position.x, r.position.y, r.position.z); camera.updateMatrixWorld(true);
        if (p?.srcTex && p.srcTex !== r.realityTexture) eye.off++;
        let image = null; if (p?.pixels) { const { rows, cols, rowBytes, pixels } = p, d = new Uint8ClampedArray(rows * cols * 4); if (rowBytes === cols * 4) d.set(pixels.subarray(0, d.length)); else for (let y = 0; y < rows; y++) d.set(pixels.subarray(y * rowBytes, y * rowBytes + cols * 4), y * cols * 4); image = new ImageData(d, cols, rows); }
        frame({ image, texture: r.realityTexture, now: performance.now() });
      },
      onRender: () => three?.render(),
    }]);
    XR8.run({ canvas, allowedDevices: XR8.XrConfig.device().ANY, cameraConfig: { direction: XR8.XrConfig.camera().BACK }, glContextConfig: { antialias: true, alpha: false, stencil: true, powerPreference: 'high-performance' } });
  });
}
// A real point the camera can see at this place on the screen, or null.
export function hit(x, y) { if (eye.mode !== 'walk' || eye.still) return null; const r = window.XR8.XrController.hitTest(x, y, ['FEATURE_POINT']); return r.length ? r.map(h => [h.position.x, h.position.y, h.position.z]) : null; }

// iPhones need a moment to let go of the camera after the walking tracker stops.
async function openCamera() { const want = { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } }; for (let i = 0; ; i++) { try { return await navigator.mediaDevices.getUserMedia(want); } catch (e) { if (i > 2 || e.name === 'NotAllowedError') throw e; await new Promise(r => setTimeout(r, 900)); } } }
// Turning only: the plain camera and the phone's gyroscope. Used when walking tracking cannot start.
let first = null; // which way was ahead when the camera first opened
export async function turn(canvas, { setup, frame, source, lost }) {
  const video = document.createElement('video'); video.playsInline = video.muted = true; const still = source?.getContext ? source : null, stream = still ? null : source || await openCamera();
  if (stream) { eye.track = stream.getVideoTracks()[0]; video.srcObject = stream; try { await video.play(); } catch { await new Promise(r => setTimeout(r, 600)); await video.play(); } } eye.mode = 'turn'; eye.tracking = 'NORMAL'; canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost?.(); }, { once: true });
  const three = setup(canvas, null), { camera } = three, small = document.createElement('canvas'), x = small.getContext('2d', { willReadFrequently: true }), tex = new THREE.Texture(still || video); tex.colorSpace = THREE.NoColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; tex.isVideoTexture = true; tex.update = () => {}; // sent to the screen only when a new picture is searched for the hand
 
  const q0 = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), e = new THREE.Euler(), rad = Math.PI / 180; let pose = null;
  addEventListener('deviceorientation', o => { if (o.beta == null) return; const q = new THREE.Quaternion().setFromEuler(e.set(o.beta * rad, o.alpha * rad, -o.gamma * rad, 'YXZ')).multiply(q0); if (first == null) { const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q); first = Math.atan2(-f.x, -f.z); } pose = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -first).multiply(q); });
  camera.position.set(0, TALL, 0); let last = -1;
  const loop = () => { eye.raf = requestAnimationFrame(loop); if (!still && video.readyState < 2) return; const at = still ? performance.now() : video.currentTime; if (at !== last) { last = at; const W = eye.w = still?.width || video.videoWidth, H = eye.h = still?.height || video.videoHeight, k = LONG / Math.max(W, H); if (small.width !== Math.round(W * k)) { small.width = Math.round(W * k); small.height = Math.round(H * k); } x.drawImage(still || video, 0, 0, small.width, small.height); tex.needsUpdate = true; if (pose) camera.quaternion.copy(pose); if (eye.pose) eye.pose(camera); const a = canvas.width / canvas.height, s = Math.max(canvas.width / W, canvas.height / H); camera.fov = 2 * Math.atan(Math.tan(32.5 * rad) * canvas.height / (H * s)) / rad; camera.aspect = a; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); frame({ image: x.getImageData(0, 0, small.width, small.height), map: tex, now: performance.now() }); three.render(); } };
  loop(); return 'turn';
}
