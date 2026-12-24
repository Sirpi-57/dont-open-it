// Finds the bed, door, cupboard, mirror and so on in a camera picture. Runs on the phone, in its own worker so the memory is given back after the scan. No picture leaves the phone.
const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/', MODEL = 'https://huggingface.co/Xenova/segformer-b0-finetuned-ade-512-512/resolve/main/onnx/model_quantized.onnx';
const SIZE = 512;
let ort, session;
async function load() { if (session) return; ort = await import(ORT + 'ort.wasm.min.mjs'); ort.env.wasm.wasmPaths = ORT; ort.env.wasm.numThreads = 1; session = await ort.InferenceSession.create(MODEL, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }); }
// d: 512 x 512 RGBA. Returns a 128 x 128 map of class numbers and how sure it is.
async function segment(d) {
  const n = SIZE * SIZE, x = new Float32Array(n * 3), mean = [0.485, 0.456, 0.406], sd = [0.229, 0.224, 0.225];
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) x[i + c * n] = (d[i * 4 + c] / 255 - mean[c]) / sd[c];
  const r = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, SIZE, SIZE]) }), t = r[session.outputNames[0]], [, C, H, W] = t.dims, a = t.data, ids = new Uint8Array(H * W), sure = new Float32Array(H * W);
  for (let i = 0; i < H * W; i++) { let b = 0, v = -1e9, z = 0; for (let c = 0; c < C; c++) { const q = a[c * H * W + i]; if (q > v) { v = q; b = c; } } for (let c = 0; c < C; c++) z += Math.exp(a[c * H * W + i] - v); ids[i] = b; sure[i] = 1 / z; }
  return { ids, sure, W, H };
}
onmessage = async e => { try { if (e.data === 'load') { await load(); postMessage({ ready: true }); } else { const r = await segment(new Uint8ClampedArray(e.data.pixels)); postMessage({ id: e.data.id, ...r }, [r.ids.buffer, r.sure.buffer]); } } catch (err) { postMessage({ id: e.data?.id, error: String(err) }); } };
