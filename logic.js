// Pure maths, no browser needed, so it can be tested in Node.
const rad = d => d * Math.PI / 180;
export const EYE = 1.4; // metres from the floor to a phone held up to look through

// Phone angles -> rotation matrix, phone axes to world (x east, y north, z up). W3C Z-X'-Y'' order.
export function matrix(alpha, beta, gamma) {
  const a = rad(alpha), b = rad(beta), g = rad(gamma);
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
  return [
    [ca * cg - sa * sb * sg, -sa * cb, ca * sg + sa * sb * cg],
    [sa * cg + ca * sb * sg, ca * cb, sa * sg - ca * sb * cg],
    [-cb * sg, sb, cb * cg]];
}
export function cameraYaw(m) { return Math.atan2(-m[0][2], -m[1][2]) * 180 / Math.PI; }
export function angleDiff(a, b) { return ((a - b + 540) % 360 + 360) % 360 - 180; }
// Distance to the spot on the floor the camera points at. Null when not pointing down.
export function floorDistance(m) {
  const down = Math.asin(Math.max(-1, Math.min(1, m[2][2])));
  return down < rad(4) ? null : EYE / Math.tan(down);
}
const toPhone = (m, p) => [0, 1, 2].map(i => m[0][i] * p[0] + m[1][i] * p[1] + m[2][i] * p[2]);
// A thing `size` metres tall, centred `z` metres above the phone -> place on screen, or null when behind you.
export function place(m, yaw, dist, z, size, w, h, vfov = 65) {
  const y = rad(yaw), [x, up, back] = toPhone(m, [Math.sin(y) * dist, Math.cos(y) * dist, z]);
  const depth = -back;
  if (depth < 0.15) return null;
  const f = h / 2 / Math.tan(rad(vfov / 2)), u = toPhone(m, [0, 0, 1]);
  return { x: w / 2 + f * x / depth, y: h / 2 - f * up / depth, height: f * size / depth, roll: Math.atan2(u[0], u[1]) * 180 / Math.PI };
}
// A ghost with her feet on the floor.
export const ghostAt = (m, yaw, dist, tall, w, h) => place(m, yaw, dist, tall / 2 - EYE, tall, w, h);
// How close she is to catching you, 0 to 1. rot: deg/s, acc: m/s2.
export function dangerStep(d, { dt, rot = 0, acc = 0 }) {
  const add = Math.max(0, rot - 25) / 60 + Math.max(0, acc - 0.8) / 2;
  return Math.min(1, Math.max(0, d + (add > 0 ? add : -0.05) * dt));
}
