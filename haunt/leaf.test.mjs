import test from 'node:test'; import assert from 'node:assert/strict';
import { Leaf, look, change, NX, NY } from './leaf.js';
const pic = f => ({ width: 180, height: 300, data: Uint8ClampedArray.from({ length: 180 * 300 * 4 }, (_, i) => f((i >> 2) % 180, (i >> 2) / 180 | 0) + Math.random() * 5) }), put = { a: [0, 1, 1], b: [1, 0, 0], c: [0, -1, 0] };
for (const [name, a, b] of [['patterned', (x, y) => 110 + 40 * Math.sin(x / 9) * Math.cos(y / 14), (x, y) => 40 + 50 * Math.sin(x / 23 + 2) + (y > 200 ? 60 : 0)], ['plain white', () => 200, (x, y) => 70 + (x > 90 ? 60 : 0) + (y > 190 ? 45 : 0)], ['plain, dark inside', () => 180, () => 18]]) test('door learns open and shut: ' + name, () => {
  const L = new Leaf(); let now = 0; const run = (f, n) => { const r = []; for (let i = 0; i < n; i++) { const im = pic(f), s = L.step(now += 150, (x, y) => look(im, put, x, y)); if (s) r.push(s); } return r; };
  const first = pic(a); assert.ok(L.keep('shut', (x, y) => look(first, put, x, y))); L.state = 'shut'; assert.deepEqual(run(a, 20), []); assert.deepEqual(run((x, y) => a(x, y) * .62 + 4, 12), [], 'dimmer light is not an open door'); assert.deepEqual(run(b, 12), ['open']); assert.deepEqual(run(b, 10), []); assert.deepEqual(run(a, 8), ['shut']); assert.deepEqual(run(b, 8), ['open']);
});
