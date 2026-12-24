// What Solids.ray costs over 100 and 400 m, and what a "how much wood is in the way" walk costs. node ray.mjs
import { jungle, Solids, PLAY, temp } from './world.mjs';
const J = jungle(), S = J.solids; console.log('temp', temp());
let seed = 5; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const med = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; }, p95 = a => { const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length * 0.95)]; };

// kinds of solid
{ const k = {}, m = {}; const all = new Set(); for (const c of S.grid.values()) for (const s of c) all.add(s); let ext = 0; for (const s of all) { k[s.t] = (k[s.t] || 0) + 1; m[s.mat] = (m[s.mat] || 0) + 1; } console.log('by kind (0 box 1 sphere 2 capsule 3 cyl 4 tri)', k, 'by mat', m, 'big', S.big.length, 'movers', S.movers.length); let sum = 0, mx = 0; for (const c of S.grid.values()) { sum += c.length; mx = Math.max(mx, c.length); } console.log('solids a cell: mean', (sum / S.grid.size).toFixed(1), 'max', mx); }

// a wide world: the same jungle's solids copied in a row, so that a 400 m ray really runs through wood all the way
const W = new Solids(), step = 170; W.ground = (x, z) => { const k = Math.round(x / step); return J.height(x - k * step, z); };
{ const all = new Set(); for (const c of S.grid.values()) for (const s of c) all.add(s); for (let k = -1; k <= 3; k++) for (const s of all) { const d = k * step; if (s.t === 2) W.capsule(s.a[0] + d, s.a[1], s.a[2], s.b[0] + d, s.b[1], s.b[2], s.r, { mat: s.mat }); else if (s.t === 1) W.sphere(s.c[0] + d, s.c[1], s.c[2], s.r, { mat: s.mat }); else if (s.t === 4) W.tri([s.a[0] + d, s.a[1], s.a[2]], [s.b[0] + d, s.b[1], s.b[2]], [s.c[0] + d, s.c[1], s.c[2]], { mat: s.mat }); else if (s.t === 0) W.box(s.c[0] + d, s.c[1], s.c[2], ...s.h, s.q, { mat: s.mat }); else W.cyl(s.c[0] + d, s.c[1], s.c[2], s.r, s.hh, { mat: s.mat }); } }
console.log('wide world', W.n, 'solids,', W.grid.size, 'cells');

// rays a craft would send: from 1.5 to 20 m above the ground, slightly up towards a far mast (0 to 6 degrees)
const rays = (n, S, x0) => Array.from({ length: n }, () => { const x = x0 + r() * 20 - 10, z = r() * 60 - 30, y = S.ground(x, z) + 1.5 + r() * 18, a = (r() - 0.5) * 0.35, e = r() * 0.1; return [x, y, z, Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]; });
function time(name, list, f) { for (let k = 0; k < 3; k++) for (const q of list) f(q); const t = [], got = []; for (const q of list) { const a = performance.now(); let v; for (let i = 0; i < 8; i++) v = f(q); t.push((performance.now() - a) / 8 * 1000); got.push(v); } console.log(`${name.padEnd(58)} median ${med(t).toFixed(1)} us, p95 ${p95(t).toFixed(1)}, max ${Math.max(...t).toFixed(1)}   (answer median ${med(got).toFixed(1)})`); }
const L1 = rays(1500, W, -80);
for (const max of [30, 100, 400]) { time(`Solids.ray ${max} m, stops at the first hard thing`, L1, q => W.ray(q[0], q[1], q[2], q[3], q[4], q[5], max, true, true)); }
// a ray that never stops: from above the wood
const L2 = L1.map(q => [q[0], 60, q[2], q[3], 0, q[5]]); for (const max of [100, 400]) time(`Solids.ray ${max} m in empty air at 60 m up`, L2, q => W.ray(q[0], q[1], q[2], q[3], q[4], q[5], max, true, true));

// how many metres of wood lie along the way: walks the same grid, does not stop, sums the chords (capsules and balls; the triangles near routes are counted as a 0.3 m knock)
const CELL = 2, key = (i, j, k) => ((i + 2048) * 4096 + (j + 2048)) * 4096 + (k + 2048);
function chord(s, ox, oy, oz, dx, dy, dz, max) {
  if (s.t === 2) { const a = s.a, b = s.b, bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = ox - a[0], py = oy - a[1], pz = oz - a[2], bb = bx * bx + by * by + bz * bz, bd = bx * dx + by * dy + bz * dz, bo = bx * px + by * py + bz * pz, A = bb - bd * bd; if (A < 1e-9 * bb) return 0; const B = bb * (px * dx + py * dy + pz * dz) - bo * bd, C = bb * (px * px + py * py + pz * pz - s.r * s.r) - bo * bo, h = B * B - A * C; if (h <= 0) return 0; const t = -B / A; if (t < 0 || t > max) return 0; const y = bo + t * bd; if (y < 0 || y > bb) return 0; return 2 * Math.sqrt(h) / A; }
  if (s.t === 1) { const px = ox - s.c[0], py = oy - s.c[1], pz = oz - s.c[2], b = px * dx + py * dy + pz * dz, c = px * px + py * py + pz * pz - s.r * s.r, h = b * b - c; if (h <= 0 || -b < 0 || -b > max) return 0; return 2 * Math.sqrt(h); }
  return 0;
}
function wood(S, ox, oy, oz, dx, dy, dz, max) {
  const st = ++S.stamp; let sum = 0, i = Math.floor(ox / CELL), j = Math.floor(oy / CELL), k = Math.floor(oz / CELL); const si = dx > 0 ? 1 : -1, sj = dy > 0 ? 1 : -1, sk = dz > 0 ? 1 : -1, di = dx ? Math.abs(CELL / dx) : Infinity, dj = dy ? Math.abs(CELL / dy) : Infinity, dk = dz ? Math.abs(CELL / dz) : Infinity;
  let ti = dx ? ((i + (dx > 0 ? 1 : 0)) * CELL - ox) / dx : Infinity, tj = dy ? ((j + (dy > 0 ? 1 : 0)) * CELL - oy) / dy : Infinity, tk = dz ? ((k + (dz > 0 ? 1 : 0)) * CELL - oz) / dz : Infinity, t = 0;
  while (t <= max) { const c = S.grid.get(key(i, j, k)); if (c) for (let n = 0; n < c.length; n++) { const s = c[n]; if (s._st !== st && s.mat !== 'leaf') { s._st = st; sum += chord(s, ox, oy, oz, dx, dy, dz, max); } } if (ti < tj && ti < tk) { t = ti; ti += di; i += si; } else if (tj < tk) { t = tj; tj += dj; j += sj; } else { t = tk; tk += dk; k += sk; } }
  return sum;
}
for (const max of [30, 60, 100, 400]) time(`metres of wood along ${max} m`, L1, q => wood(W, q[0], q[1], q[2], q[3], q[4], q[5], max));
time('4 ground heights', L1, q => J.height(q[0], q[2]) + J.height(q[0] + 1, q[2]) + J.height(q[0], q[2] + 1) + J.height(q[0] + 1, q[2] + 1));

// how thick is the wood the video would have to come through: along level lines at 1.5 to 20 m, metres of wood per 100 m, and the share of clear lines by length
for (const [lo, hi] of [[1.5, 4], [4, 10], [10, 20], [20, 30]]) { const out = []; for (const D of [10, 20, 40, 80, 100]) { let clear = 0, sum = 0, n = 800; for (let i = 0; i < n; i++) { const a = r() * 6.283, x = r() * 60 - 30, z = r() * 60 - 30, y = S.ground(x, z) + lo + r() * (hi - lo), w = wood(S, x, y, z, Math.cos(a), 0, Math.sin(a), D); sum += w; if (S.ray(x, y, z, Math.cos(a), 0, Math.sin(a), D, true, true) >= D - 0.01) clear++; } out.push(`${D} m: ${(clear / n * 100).toFixed(0)}% clear, ${(sum / n).toFixed(2)} m wood`); } console.log(`level lines ${lo} to ${hi} m up:  ` + out.join('   ')); }
console.log('temp', temp());
