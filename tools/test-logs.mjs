#!/usr/bin/env node
// Canopy: the loose logs, against the meshes that are drawn: solid where one sees wood and nowhere else, and lying on the ground. (2026-12-27: one could not fly under a log over the river, because its solid was a thick bar where there was only air.)
//   node tools/test-logs.mjs [--seed 7] [--first 0] [--count 40]        a piece of river takes about 0.7 s
import fs from 'node:fs';
import { Grower } from '../js/grow/piece.js';
import { Garden } from '../js/grow/plants.js';
const arg = process.argv.slice(2), num = (k, d) => arg.includes('--' + k) ? +arg[arg.indexOf('--' + k) + 1] : d, seed = num('seed', 7), first = num('first', 0), count = num('count', 40), file = f => fs.readFileSync(new URL('../assets/' + f, import.meta.url));
const A = JSON.parse(file('assets.json')), bin = file('meshes.bin'), P = new Float32Array(bin.buffer.slice(bin.byteOffset, bin.byteOffset + A.layout.nor[0])), corners = m => { const l = m.lods.at(-1), out = []; for (let i = l.v[0]; i < l.v[0] + l.v[1]; i++) out.push([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]); return out; };
const turn = ([x, y, z, w], [a, b, c]) => { const i = 2 * (y * c - z * b), j = 2 * (z * a - x * c), k = 2 * (x * b - y * a); return [a + w * i + y * k - z * j, b + w * j + z * i - x * k, c + w * k + x * j - y * i]; };
// every log as it is set out, with the solids it is given
const logs = [], wood = Garden.prototype.wood; Garden.prototype.wood = function (o) {
  const S = this.solids, h = this.land.height; let now = null; this.add = (m, x, y, z, q, s, ...more) => { if (m.group === 'log') logs.push(now = { name: m.name, at: [x, y, z], q: [...q], s, h, solids: [] }); Garden.prototype.add.call(this, m, x, y, z, q, s, ...more); };
  S.capsule = (...v) => { now.solids.push(v); return Object.getPrototypeOf(S).capsule.apply(S, v); }; wood.call(this, o); delete S.capsule; delete this.add; };
const G = new Grower({ seed, meshes: A.meshes, surfaces: A.surfaces }); for (let k = first; k < first + count; k++) { G.grow(k); G.forget(k - 2, k + 3); }
const off = (p, [ax, ay, az, bx, by, bz, r]) => { const d = [bx - ax, by - ay, bz - az], t = Math.max(0, Math.min(1, ((p[0] - ax) * d[0] + (p[1] - ay) * d[1] + (p[2] - az) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1))); return Math.hypot(p[0] - ax - d[0] * t, p[1] - ay - d[1] * t, p[2] - az - d[2] * t) - r; };
const shape = Object.fromEntries(['log_a', 'log_b'].map(n => [n, corners(A.meshes[n])])); let bare = 0, air = 0, hang = 0, n = 0, deep = 0; const worst = {};
const note = (k, v, l) => { if (!(worst[k]?.v >= v)) worst[k] = { v, l }; };
for (const l of logs) {
  const V = shape[l.name].map(p => { const v = turn(l.q, p); return [l.at[0] + v[0] * l.s, l.at[1] + v[1] * l.s, l.at[2] + v[2] * l.s]; }), feet = new Map(); for (let i = 0; i < V.length; i++) { const g = V[i][1] - l.h(V[i][0], V[i][2]), c = Math.floor((shape[l.name][i][0] + 3.04) / 6.08 * 6); if (!(feet.get(c) <= g)) feet.set(c, g); }
  const f = [...feet.entries()].sort((a, b) => a[0] - b[0]).map(e => e[1]), h = Math.max(f[0], f.at(-1)); note('hangs', h, l); if (h > 0.6) hang++; if (Math.min(...f) < -0.9) deep++;
  if (!l.solids.length) continue; n++; const seen = V.map(p => Math.min(...l.solids.map(c => off(p, c)))).sort((a, b) => a - b), b = seen[Math.floor(seen.length * 0.97)] / l.s; note('drawn, not solid', b * l.s, l); if (b > 0.25) bare++;
  let a = 0; for (const c of l.solids) for (let i = 0; i <= 8; i++) for (const u of [-1, 1]) { const p = [0, 1, 2].map(j => c[j] + (c[j + 3] - c[j]) * i / 8); p[1] += u * c[6]; a = Math.max(a, Math.min(...V.map(v => Math.hypot(v[0] - p[0], v[1] - p[1], v[2] - p[2])))); } a /= l.s; note('solid, not drawn', a * l.s, l); if (a > 0.45) air++;
}
let bad = 0; const ok = (what, good, more) => { if (!good) bad++; console.log(`${good ? '  ok ' : 'FAIL '} ${what}  ${more}`); }, at = k => { const w = worst[k]; return w ? `worst ${w.v.toFixed(2)} m, ${w.l.name} at ${w.l.at.map(v => v.toFixed(0)).join(', ')}, ${(6 * w.l.s).toFixed(0)} m long` : ''; };
console.log(`\nseed ${seed}, pieces ${first} to ${first + count - 1}: ${logs.length} loose logs, ${n} of them within reach`); ok('there are some', logs.length > count * 3, `${(logs.length / count).toFixed(1)} a piece`); ok('solid wherever one sees wood', !bare, at('drawn, not solid')); ok('and nowhere else', !air, at('solid, not drawn')); ok('both ends on the ground', hang <= logs.length * 0.01, `${hang} hang; ${at('hangs')}`); ok('and not buried', !deep, `${deep}`);
console.log(bad ? `\n${bad} FAILED` : '\nall good'); process.exit(bad ? 1 : 0);
