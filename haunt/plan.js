// Your room from above, as the game knows it: the bed, the walls with what hangs on them, and you.
const NS = 'http://www.w3.org/2000/svg', el = (n, a) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; };
let svg; export function hide() { svg?.remove(); svg = null; }
export function draw(room, q) {
  const M = room.map, B = M && room.things.find(t => t.top && M[t.id]); if (!B) return hide(); if (!svg) { svg = el('svg', { id: 'plan', role: 'img', 'aria-label': 'Your room from above' }); document.body.append(svg); }
  const b = M[B.id], c = Math.cos(-b.a), s = Math.sin(-b.a), to = (x, z) => [(x - b.c[0]) * c - (z - b.c[2]) * s, (x - b.c[0]) * s + (z - b.c[2]) * c], shapes = [], all = [];
  for (const t of room.things) { const m = M[t.id]; if (!m) continue; const k = m.s, u = t.w * k / 2, v = t.top ? t.h * k / 2 : 0, p = [[-u, -v], [u, -v], [u, v], [-u, v]].map(([x, y]) => to(m.c[0] + x * Math.cos(m.a) - y * Math.sin(m.a), m.c[2] + x * Math.sin(m.a) + y * Math.cos(m.a))); all.push(...p); shapes.push([t, p]); }
  const me = room.me && room.here() > .1 ? room.where() : null, at = me && to(me.p[0], me.p[2]); if (at) all.push(at); const x0 = Math.min(...all.map(p => p[0])) - .35, x1 = Math.max(...all.map(p => p[0])) + .35, z0 = Math.min(...all.map(p => p[1])) - .35, z1 = Math.max(...all.map(p => p[1])) + .35; svg.setAttribute('viewBox', `${x0} ${z0} ${x1 - x0} ${z1 - z0}`); svg.replaceChildren();
  for (const [t, p] of shapes) { const now = room.own(t) > .3 && room.gone - t.gone < .6; svg.append(el('polygon', { points: p.map(e => e.join()).join(' '), class: (t.top ? 'bed' : t.kind) + (now ? ' now' : '') })); }
  if (at) { const [x, y, z, w] = q, a = Math.atan2(2 * (x * x + y * y) - 1, -2 * (x * z + w * y)) + me.turn - b.a, r = d => [at[0] + Math.cos(a + d) * .75, at[1] + Math.sin(a + d) * .75].join(); svg.append(el('polygon', { points: `${at.join()} ${r(-.42)} ${r(.42)}`, class: 'view' }), el('circle', { cx: at[0], cy: at[1], r: .13, class: 'me' })); }
}
