// Finds which dots of a small picture are a person, away from the page: ended after each mirror, so all of its memory goes back to the phone. Plain worker, because MediaPipe loads its parts with importScripts.
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/', MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite';
let finder = null; const load = (async () => {
  const { FilesetResolver, ImageSegmenter } = await import(MP + 'vision_bundle.mjs'), files = await FilesetResolver.forVisionTasks(MP + 'wasm');
  finder = await ImageSegmenter.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate: 'CPU' }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false }); postMessage({ ready: true });
})().catch(e => postMessage({ why: String(e?.stack || e) }));
onmessage = async e => { await load; if (!finder) return; const { data, size } = e.data; try { const t0 = performance.now(); let m = null; finder.segment(new ImageData(data, size, size), r => { m = Uint8Array.from(r.confidenceMasks.at(-1).getAsFloat32Array(), v => v * 255); }); postMessage({ m, data, ms: performance.now() - t0 }, m ? [m.buffer, data.buffer] : []); } catch (x) { postMessage({ why: String(x) }); } };
