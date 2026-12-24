// Does the flying keep its precision 5, 10 and 50 km out? The same sticks at the middle and far away, in the air and against wood and ground. node far.mjs
import { Solids, qrot } from './world.mjs';
import { CRAFT, LR, Quad, Pilot } from './spec-lr.mjs';
const DT = 0.001;
function world(ox, oz, wood) { const s = new Solids(); s.ground = (x, z) => 0.3 * Math.sin((x - ox) * 0.7) * Math.cos((z - oz) * 0.6); if (wood) for (let i = -6; i <= 6; i++) for (let k = -10; k <= 2; k++) { const x = ox + i * 3 + (k & 1), z = oz + k * 3; s.capsule(x, 0, z, x + 0.4, 12, z + 0.2, 0.25, { mat: 'hard' }); } return s; }
const wind = (ox, oz) => (x, y, z, t, o) => { x -= ox; z -= oz; o[0] = 0.2 * Math.sin(t * 0.31 + x * 0.05); o[1] = 0; o[2] = 0.2 * Math.sin(t * 0.23 + z * 0.06); };
function fly(spec, ox, oz, wood, secs, single = false) {
  const q = new Quad(spec, { solids: world(ox, oz, wood), gravity: 9.81, wind: wind(ox, oz) }), f = new Pilot(q); q.place(ox + 1.5, 3, oz + 4, 0.3); q.armed = true; f.reset(); q.mw.fill(q.d.hoverW); let s = 7, hits = 0, first = -1; const r = () => (s = s * 16807 % 2147483647) / 1073741823.5 - 1, st = { roll: 0, pitch: 0, yaw: 0, thr: 0.5 }, tr = [], F = Math.fround;
  for (let i = 0; i < secs * 1000; i++) { if (i % 400 === 0) { st.roll = r(); st.pitch = 0.3 + r() * 0.7; st.yaw = r() * 0.5; st.thr = 0.5 + r() * 0.35; } f.step(DT, st); q.step(DT, f.out); if (single) for (let k = 0; k < 3; k++) q.p[k] = F(q.p[k]); if (q.hits.length) { hits += q.hits.length; if (first < 0) first = i; q.hits.length = 0; } if (i % 100 === 99) tr.push([q.p[0] - ox, q.p[1], q.p[2] - oz]); }
  return { tr, hits, first, y: q.p[1] };
}
const gap = (a, b, upto = 1e9) => { let m = 0; for (let i = 0; i < Math.min(a.length, upto); i++) m = Math.max(m, Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1], a[i][2] - b[i][2])); return m; };
for (const [name, spec] of [['5 inch', CRAFT.spec], ['7 inch', LR]]) for (const wood of [false, true]) {
  const a = fly(spec, 0, 0, wood, 20); console.log(`${name}, ${wood ? 'among trunks' : 'open air over ground'}: ${a.hits} hits, first at ${a.first} ms`);
  for (const d of [2000, 5000, 10000, 50000, 1000000]) { const b = fly(spec, d, -d, wood, 20), pre = a.first < 0 ? 200 : Math.floor(a.first / 100); console.log(`   ${String(d / 1000).padStart(5)} km out: off by ${gap(a.tr, b.tr, pre).toExponential(1)} m before the first touch, ${gap(a.tr, b.tr).toExponential(1)} m over 20 s (${b.hits} hits)`); }
}
// what would happen if the place were kept in 32 bits
console.log('\nif the place were a 32 bit number (the graphics card and Float32Array):'); { const a = fly(LR, 0, 0, false, 20); for (const d of [0, 500, 2000, 5000, 10000, 50000]) { const b = fly(LR, d, -d, false, 20, true); console.log(`   ${String(d / 1000).padStart(5)} km: step of the number ${(2 ** (Math.floor(Math.log2(Math.max(d, 1))) - 23) * 1000).toFixed(3)} mm, flight off by ${gap(a.tr, b.tr).toExponential(1)} m after 20 s`); } }
{ // hovering, Easy, hands off, with 32 bit places: does it move at all in small steps
  for (const d of [0, 5000, 10000, 50000]) { const q = new Quad(LR, { solids: new Solids(), gravity: 9.81, wind: null }), f = new Pilot(q); q.place(d, 20, d, 0); q.armed = true; f.reset(); q.mw.fill(q.d.hoverW); const st = { roll: 0.1, pitch: 0, yaw: 0, thr: 0.5 }; let v = 0; for (let i = 0; i < 6000; i++) { f.step(DT, st); q.step(DT, f.out); q.p[0] = Math.fround(q.p[0]); q.p[2] = Math.fround(q.p[2]); v += q.v[0] * DT; } console.log(`   gentle stick at ${d / 1000} km: it believes it went ${v.toFixed(2)} m, the place says ${(q.p[0] - d).toFixed(2)} m`); } }

// the 2 m grid's key: 4096 cells a side = 8192 m. What happens past 4 km
{ const S = new Solids(); let n = 0; const at = (x, y, z) => { S.sphere(x, y, z, 0.5, { mat: 'hard', n: n++ }); }; const CELL = 2, key = (x, y, z) => ((Math.floor(x / CELL) + 2048) * 4096 + (Math.floor(y / CELL) + 2048)) * 4096 + (Math.floor(z / CELL) + 2048);
  console.log('\ngrid key'); console.log('  z = 5000, y = 10 has the same key as z = 5000 - 8192, y = 12:', key(0, 10, 5000) === key(0, 12, 5000 - 8192)); console.log('  largest key at 50 km', key(50000, 40, 50000), 'below 2^53:', key(50000, 40, 50000) < 2 ** 53);
  for (const d of [100, 3000, 5000, 10000, 50000, 200000]) for (const [sx, sz] of [[1, 1], [-1, -1]]) { const T = new Solids(), x = d * sx, z = d * sz; T.sphere(x + 5, 3, z, 0.5, { mat: 'hard' }); T.capsule(x, 0, z + 6, x, 9, z + 6, 0.3, { mat: 'hard' }); const a = T.ray(x, 3, z, 1, 0, 0, 30, true), b = T.ray(x, 3, z, 0, 0, 1, 30, true), c = T.near(x + 5, 3, z, 1, []).length; if (Math.abs(a - 4.5) > 1e-6 || Math.abs(b - 5.7) > 1e-6 || c !== 1) console.log('  WRONG at', x, z, a, b, c); else console.log(`  ${x}, ${z}: ray and near right (ray off by ${Math.abs(b - 5.7).toExponential(0)})`); }
  // whole world held at once would collide; count false friends if 1 km of solids were kept on both sides of a wrap
}
// a pack of sine: the noise in the land repeats
console.log('\nland noise repeats every 256 cells: at a wavelength of 62 m that is', 62 * 256 / 1000, 'km; 29 m:', 29 * 256 / 1000, 'km; 9.3 m:', (9.3 * 256 / 1000).toFixed(1), 'km; 1.25 m:', (1.25 * 256 / 1000).toFixed(2), 'km');
