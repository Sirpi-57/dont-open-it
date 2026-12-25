import test from 'node:test'; import assert from 'node:assert'; import { square } from './outline.js';
const M = [[.3, .2], [.6, .2], [.6, .7], [.3, .7]];
test('the square covers the mirror and stays in the picture', () => { const [a, b, c, d] = square(M, 384, 512); assert.ok(a >= 0 && b >= 0 && c <= 384 && d <= 512 && Math.abs((c - a) - (d - b)) < 1e-6); assert.ok(a <= .3 * 384 && c >= .6 * 384 && b <= .2 * 512 && d >= .7 * 512); });
test('a mirror partly or wholly outside the picture', () => { const q = square([[.8, .1], [1.3, .1], [1.3, .9], [.8, .9]], 384, 512); assert.ok(q[2] >= 384 - 1e-6); assert.equal(square([[1.2, 0], [1.5, 0], [1.5, 1], [1.2, 1]], 384, 512), null); assert.equal(square([[NaN, NaN], ...M], 384, 512), null); });
