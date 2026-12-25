// Canopy — tools/test-far.mjs: the land one sees from above the trees (js/grow/wide.js): does it go on where the real one ends, are its crowns where trees will stand, is it the same whichever way one comes?
//   node tools/test-far.mjs [--seed 7]
import { Country, L, WIDE } from '../js/grow/country.js';
import { Wide, SIGHT } from '../js/grow/wide.js';
const args = process.argv.slice(2), i0 = args.indexOf('--seed'), seeds = i0 < 0 ? [7, 11, 3] : [+args[i0 + 1]]; let bad = 0;
const ok = (what, good, more = '') => { if (!good) bad++; console.log(`${good ? '  ok ' : 'FAIL '} ${what}${more !== '' ? '  ' + more : ''}`); }, part = (l, q) => [...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * q))];
for (const seed of seeds) {
  console.log('river ' + seed); const C = new Country(seed), W = new Wide(C), off = [], step = [], high = []; let odd = 0;
  for (let k = 4; k < 440; k += 3) { const z = -(k + 0.43) * L, m = C.mid(z); for (const s of [-1, 1]) { for (const d of [20, 60, 100, 140]) off.push(Math.abs(W.land(m + s * d, z) - C.bare(m + s * d, z))); let was = W.land(m + s * (WIDE - 4), z); for (let d = WIDE - 3; d < WIDE + 60; d++) { const h = W.land(m + s * d, z); step.push(Math.abs(h - was)); was = h; } let top = -99; for (const d of [600, 900, 1300, 2000, 3500, 5000]) { const h = W.land(m + s * d, z); if (!(h > -30 && h < 700)) odd++; top = Math.max(top, h); } high.push(top); } }
  ok('it is the same land near the river', part(off, .9) < 1.5 && part(off, 1) < 25, `metres off: half ${part(off, .5).toFixed(2)}, nine tenths ${part(off, .9).toFixed(2)}, most ${part(off, 1).toFixed(1)}`);
  ok('no step where the ridges begin', part(step, .99) < 1.6, `metres a metre: 99 of 100 ${part(step, .99).toFixed(2)}, most ${part(step, 1).toFixed(2)}`);
  ok('a figure everywhere, no hole and no spike', !odd); ok('ridges to both sides', part(high, .1) > 90 && part(high, 1) < 480, `metres: ${part(high, .1).toFixed(0)}, ${part(high, .5).toFixed(0)}, ${part(high, 1).toFixed(0)}`);
  let hit = 0, real = 0, far = 0, tall = []; const some = [22, 60, 131, 200, 290, 377]; for (const k of some) { const c = W.crowns(k), g = []; for (let i = 0; i < c.length; i += 5) c[i + 4] ? far++ : g.push([c[i], c[i + 1], c[i + 2]]); for (const r of C.big(k).filter(t => t.kind === 'giant')) { real++; const q = g.find(q => Math.hypot(q[0] - r.x, q[2] - r.z) < 1); if (q) { hit++; tall.push(Math.abs(q[1] - r.y0 - r.H)); } } }
  ok('most of the guessed crowns are real trees later', hit / real > .6 && part(tall, .9) < 3, `${hit} of ${real}, nine tenths within ${part(tall, .9).toFixed(1)} m of their height`); ok('and crowns stand beyond', far / some.length > 40 && far / some.length < 200, (far / some.length).toFixed(0) + ' a piece, to ' + SIGHT + ' m');
  const A = some.map(k => JSON.stringify(W.crowns(k))), C2 = new Country(seed), W2 = new Wide(C2), B = [...some].reverse().map(k => JSON.stringify(W2.crowns(k))).reverse(); ok('the same crowns, whichever way one comes', A.every((a, i) => a === B[i]));
}
console.log(bad ? `\n${bad} FAILED` : '\nall good'); process.exit(bad ? 1 : 0);
