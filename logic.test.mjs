import test from 'node:test'; import assert from 'node:assert/strict';
import { matrix, cameraYaw, angleDiff, floorDistance, ghostAt, dangerStep, EYE } from './logic.js';
const near = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`), up = matrix(0, 90, 0);
test('turning right raises yaw and moves her left', () => { near(cameraYaw(up), 0); near(cameraYaw(matrix(270, 90, 0)), 90); assert.ok(ghostAt(matrix(-15, 90, 0), 0, 3, 1.75, 390, 844).x < 195); });
test('behind you is hidden', () => assert.equal(ghostAt(up, 180, 3, 1.75, 390, 844), null));
test('angles wrap', () => { near(angleDiff(170, -170), -20); near(angleDiff(725, 0), 5); });
test('floor distance: 45 degrees down is one eye height away; level is unknown', () => { near(floorDistance(matrix(0, 45, 0)), EYE); near(floorDistance(matrix(77, 65, 0)), EYE / Math.tan(25 * Math.PI / 180)); assert.equal(floorDistance(up), null); });
test('at any size her feet stay on the spot you pointed at', () => {
  const m = matrix(0, 65, 0), d = floorDistance(m);
  for (const tall of [1.2, 1.75, 2.3]) { // her feet, projected as a tiny ghost on the floor, land mid-screen
    near(ghostAt(m, 0, d, 0.001, 390, 844).y, 422, 1); const p = ghostAt(up, 0, d, tall, 390, 844), f = 422 / Math.tan(32.5 * Math.PI / 180); near(p.y + p.height / 2, 422 + f * EYE / d, 0.1); } });
test('danger: handheld tremor is safe, a turn catches you', () => { const run = o => { let d = 0; for (let i = 0; i < 80; i++) d = dangerStep(d, { dt: 0.1, ...o }); return d; }; assert.equal(run({ rot: 12, acc: 0.4 }), 0); assert.equal(run({ rot: 90 }), 1); });
