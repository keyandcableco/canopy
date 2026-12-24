// A video link in decibels, cheap enough for every frame, tried on an endless analytic land and on the real jungle's wood. node signal.mjs
//
// margin (dB) = budget - 20 log10(d) - leaves - hill - wood +- fading.   0 dB: the picture is gone. 20 dB and more: a clean picture
//   budget   what is left at 1 m: DJI's 15 km in the open at 5.8 GHz is a path of 131 dB, so 131 - 47.7 = 83.5 (47.7 dB is the first metre's loss at 5.8 GHz)
//   leaves   Weissberger's foliage model (14 to 400 m of leaves; below that a straight line), for the metres the line runs inside the forest, thinner below the crowns
//   hill     one knife edge (ITU-R P.526), the worst of the samples
//   wood     metres of trunk in the first 60 m, from the real solids
import { jungle, Solids, temp } from './world.mjs';
import { noise } from '/home/gregory/canopy/js/grow/num.js';
export const F = 5.8, BUDGET = 83.5, LAMBDA = 0.0517, TOP = 30, CROWN = 14, UNDER = 0.35;
const nz = noise(99), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// hills for a long flight: today's humps, and 25 m swells about 900 m long
export const land = (x, z) => 4 + 3.1 * nz.n2(x / 62, z / 62) + 1.9 * nz.n2(x / 29, z / 29 + 7) + 26 * nz.n2(x / 900 + 4, z / 900) + 9 * nz.n2(x / 310, z / 310 + 2);
export const flat = () => 4;
const leafLoss = s => s <= 0 ? 0 : s < 14 ? 0.45 * F ** 0.284 * s : 1.33 * F ** 0.284 * Math.min(s, 400) ** 0.588;
export function link(p, a, H, o = {}, N = 14) {
  const dx = a[0] - p[0], dy = a[1] - p[1], dz = a[2] - p[2], d = Math.max(1, Math.hypot(dx, dy, dz)); let s = 0, nu = -9, was = 0;
  for (let i = 1; i <= N; i++) { const t = (i / N) ** 2, u = (t + was) / 2, x = p[0] + dx * u, y = p[1] + dy * u, z = p[2] + dz * u, h = y - H(x, z), L = (t - was) * d; was = t;      // closer together near the quad, where the line is still low
    s += h > TOP ? 0 : h > CROWN ? L : L * UNDER; const d1 = u * d, d2 = d - d1, v = -h * Math.sqrt(2 * d / (LAMBDA * d1 * d2)); if (v > nu) nu = v; }
  const hill = nu < -0.78 ? 0 : 6.9 + 20 * Math.log10(Math.sqrt((nu - 0.1) ** 2 + 1) + nu - 0.1);
  o.d = d; o.leaf = leafLoss(s); o.s = s; o.hill = Math.max(0, hill); o.free = 20 * Math.log10(d); o.db = BUDGET - o.free - o.leaf - o.hill; return o;
}
const isMain = process.argv[1].endsWith('signal.mjs');
if (isMain) {
  const pad = (v, n = 7) => String(v).padStart(n), O = {};
  // 1. margin by distance, for four places the other end can be, and four heights of the quad. Mean of 60 directions, with how often it is lost
  for (const [name, H] of [['flat land', flat], ['hills of 25 m', land]]) for (const [ant, up] of [['home on the ground, 2 m', 2], ['a relay in a giant\'s top, 42 m', 42], ['a balloon at 150 m', 150], ['a balloon at 400 m', 400]]) {
    console.log(`\n${name}, ${ant}: dB left (share of directions where the picture is gone)`); const Ds = [50, 100, 150, 200, 300, 500, 800, 1200, 2000, 4000, 8000]; console.log('  quad at    ' + Ds.map(d => pad(d + 'm', 10)).join(''));
    for (const h of [3, 12, 24, 40]) { let row = `  ${pad(h, 3)} m up   `; for (const D of Ds) { let sum = 0, lost = 0; for (let k = 0; k < 60; k++) { const a = k / 60 * 6.283, x = Math.cos(a) * D, z = Math.sin(a) * D, m = link([x, H(x, z) + h, z], [0, H(0, 0) + up, 0], H, O).db; sum += m; if (m < 0) lost++; } row += pad(`${(sum / 60).toFixed(0)} (${Math.round(lost / 60 * 100)}%)`, 10); } console.log(row); }
  }
  // 2. what it costs
  { const P = Array.from({ length: 4000 }, (_, i) => [Math.sin(i) * 1500, 12, Math.cos(i * 1.7) * 1500]); for (let r = 0; r < 5; r++) for (const p of P) link(p, [0, 46, 0], land, O); const t = performance.now(); for (let r = 0; r < 10; r++) for (const p of P) link(p, [0, 46, 0], land, O); console.log(`\none link over analytic land (4 noises a sample, 14 samples): ${((performance.now() - t) / 40000 * 1000).toFixed(2)} us`); }
  // 3. a flight straight away from a relay at 14 m/s, 8 m above the ground: how long from the first snow to the loss
  { console.log('\nflying straight away from a relay in a giant\'s top (42 m) at 14 m/s, 8 m up, hills: seconds from 20 dB to 10, to 5, to 0, and metres out at 0'); const out = []; for (let k = 0; k < 24; k++) { const a = k / 24 * 6.283, at = {}; for (let D = 10; D < 6000; D += 2) { const x = Math.cos(a) * D, z = Math.sin(a) * D, m = link([x, land(x, z) + 8, z], [0, land(0, 0) + 42, 0], land, O).db; for (const L of [20, 10, 5, 0]) if (m < L && at[L] === undefined) at[L] = D; if (m < 0) break; } out.push([(at[10] - at[20]) / 14, (at[5] - at[10]) / 14, (at[0] - at[5]) / 14, at[0]]); } const q = (i, f) => { const b = out.map(o => o[i]).sort((x, y) => x - y); return b[Math.floor(f * (b.length - 1))]; }; console.log(`   20 to 10 dB: ${q(0, .5).toFixed(0)} s (worst ${q(0, 0).toFixed(1)});  10 to 5: ${q(1, .5).toFixed(0)} s (worst ${q(1, 0).toFixed(1)});  5 to 0: ${q(2, .5).toFixed(0)} s (worst ${q(2, 0).toFixed(1)});  lost at ${q(3, .5).toFixed(0)} m (${q(3, 0).toFixed(0)} to ${q(3, 1).toFixed(0)})`); }
  // 4. climbing: how much a climb from 5 m to over the trees gives, 600 m from the relay
  { const row = []; for (const h of [3, 8, 14, 20, 26, 32, 40]) { let s = 0; for (let k = 0; k < 40; k++) { const a = k / 40 * 6.283, x = Math.cos(a) * 600, z = Math.sin(a) * 600; s += link([x, land(x, z) + h, z], [0, land(0, 0) + 42, 0], land, O).db; } row.push(`${h} m: ${(s / 40).toFixed(0)}`); } console.log('\n600 m from that relay, dB by height of the quad:  ' + row.join('   ')); }
  console.log('temp', temp());
}
