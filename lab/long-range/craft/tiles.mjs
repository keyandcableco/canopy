// The solids of a world that changes under a flying quad: what it costs to bring a piece in, to ask several pieces, and to throw one away. node tiles.mjs
import { jungle, Solids, temp } from './world.mjs';
const J = jungle(), all = new Set(); for (const c of J.solids.grid.values()) for (const s of c) all.add(s); const list = [...all], ms = () => performance.now();
const med = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };
const T = 48, tiles = new Map(); for (const s of list) { const x = (s.lo[0] + s.hi[0]) / 2, z = (s.lo[2] + s.hi[2]) / 2, k = Math.floor(x / T) + ',' + Math.floor(z / T); if (!tiles.has(k)) tiles.set(k, []); tiles.get(k).push(s); }
const sizes = [...tiles.values()].map(l => l.length).sort((a, b) => a - b); console.log(`${T} m pieces: ${tiles.size}, solids each: median ${med(sizes)}, most ${sizes[sizes.length - 1]}; per square metre ${(list.length / (Math.PI * 98 * 98)).toFixed(2)}`);

// A. today's class, filled on the main thread
const put = (S, s) => { if (s.t === 2) S.capsule(...s.a, ...s.b, s.r, { mat: s.mat }); else if (s.t === 1) S.sphere(...s.c, s.r, { mat: s.mat }); else S.tri(s.a, s.b, s.c, { mat: s.mat }); };
{ const t = []; for (let r = 0; r < 3; r++) for (const l of tiles.values()) { if (l.length < 2000) continue; const a = ms(), S = new Solids(); for (const s of l) put(S, s); t.push((ms() - a) / l.length * 1e3); } console.log(`A. filling a Solids: ${med(t).toFixed(2)} us a solid, so ${(med(t) * med(sizes) / 1000).toFixed(1)} ms for a median piece, ${(med(t) * sizes[sizes.length - 1] / 1000).toFixed(0)} ms for the fullest`); }

// B. flat arrays, made in a worker, handed over without copying; objects are made only for what the quad comes near
const CELL = 2;
class Flat {
  static pack(l, ox, oz) {      // in the worker: kind, mat, 9 numbers each relative to the piece, and which solids lie in each cell
    const n = l.length, kind = new Uint8Array(n), leaf = new Uint8Array(n), v = new Float32Array(n * 9), b = new Float32Array(n * 6); let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    l.forEach((s, i) => { kind[i] = s.t; leaf[i] = s.mat === 'leaf' ? 1 : 0; const o = i * 9, P = s.t === 1 ? [s.c] : s.t === 2 ? [s.a, s.b] : [s.a, s.b, s.c]; P.forEach((p, k) => { v[o + k * 3] = p[0] - ox; v[o + k * 3 + 1] = p[1]; v[o + k * 3 + 2] = p[2] - oz; }); if (s.t !== 4) v[o + 8] = s.r; for (let k = 0; k < 3; k++) { const f = k === 0 ? ox : k === 2 ? oz : 0; b[i * 6 + k] = s.lo[k] - f; b[i * 6 + 3 + k] = s.hi[k] - f; lo[k] = Math.min(lo[k], b[i * 6 + k]); hi[k] = Math.max(hi[k], b[i * 6 + 3 + k]); } });
    const c0 = lo.map(x => Math.floor(x / CELL)), nn = hi.map((x, k) => Math.floor(x / CELL) - c0[k] + 1), N = nn[0] * nn[1] * nn[2], count = new Uint32Array(N + 1), each = f => { for (let i = 0; i < n; i++) { const a = [], e = []; for (let k = 0; k < 3; k++) { a[k] = Math.floor(b[i * 6 + k] / CELL) - c0[k]; e[k] = Math.floor(b[i * 6 + 3 + k] / CELL) - c0[k]; } for (let x = a[0]; x <= e[0]; x++) for (let y = a[1]; y <= e[1]; y++) for (let z = a[2]; z <= e[2]; z++) f((x * nn[1] + y) * nn[2] + z, i); } };
    each(c => count[c + 1]++); for (let i = 0; i < N; i++) count[i + 1] += count[i]; const at = count.slice(), idx = new Uint32Array(count[N]); each((c, i) => { idx[at[c]++] = i; }); return { ox, oz, n, kind, leaf, v, b, lo, hi, c0, nn, count, idx };
  }
  constructor(d) { Object.assign(this, d); this.obj = new Array(d.n); this.st = new Uint32Array(d.n); this.stamp = 0; }
  make(i) { const o = i * 9, v = this.v, X = this.ox, Z = this.oz, p = k => [v[o + k * 3] + X, v[o + k * 3 + 1], v[o + k * 3 + 2] + Z], s = { t: this.kind[i], mat: this.leaf[i] ? 'leaf' : 'hard', r: v[o + 8] }; if (s.t === 1) s.c = p(0); else { s.a = p(0); s.b = p(1); if (s.t === 4) s.c = p(2); } return this.obj[i] = s; }
  near(x, y, z, R, out) { x -= this.ox; z -= this.oz; const { lo, hi, c0, nn, count, idx, b, st } = this; if (x + R < lo[0] || x - R > hi[0] || y + R < lo[1] || y - R > hi[1] || z + R < lo[2] || z - R > hi[2]) return; const t = ++this.stamp, q = (v, k) => Math.max(0, Math.min(nn[k] - 1, Math.floor(v / CELL) - c0[k])), i1 = q(x + R, 0), j1 = q(y + R, 1), k0 = q(z - R, 2), k1 = q(z + R, 2);
    for (let i = q(x - R, 0); i <= i1; i++) for (let j = q(y - R, 1); j <= j1; j++) for (let k = k0; k <= k1; k++) { const c = (i * nn[1] + j) * nn[2] + k; for (let m = count[c], e = count[c + 1]; m < e; m++) { const s = idx[m]; if (st[s] === t) continue; st[s] = t; const o = s * 6; if (b[o] <= x + R && b[o + 3] >= x - R && b[o + 1] <= y + R && b[o + 4] >= y - R && b[o + 2] <= z + R && b[o + 5] >= z - R) out.push(this.obj[s] || this.make(s)); } } }
}
class World { constructor() { this.t = []; } near(x, y, z, R, out) { out.length = 0; for (let i = 0; i < this.t.length; i++) this.t[i].near(x, y, z, R, out); return out; } }
{ const t = [], mk = [], by = []; let W = new World(); for (const [k, l] of tiles) { const [i, j] = k.split(',').map(Number), a = ms(), d = Flat.pack(l, i * T, j * T); if (l.length > 2000) t.push((ms() - a) / l.length * 1e3); by.push((d.v.byteLength + d.b.byteLength + d.idx.byteLength + d.count.byteLength + d.n * 2) / 1e6); const c = ms(), f = new Flat(d); mk.push(ms() - c); W.t.push(f); }
  console.log(`B. flat: packing ${med(t).toFixed(2)} us a solid (in the worker); taking a piece over on the main thread ${(med(mk) * 1000).toFixed(0)} us (most ${(Math.max(...mk) * 1000).toFixed(0)}); ${med(by).toFixed(2)} MB a piece`);
  // the same answers, and what asking costs
  let s = 3; const r = () => (s = s * 16807 % 2147483647) / 2147483647, Q = Array.from({ length: 20000 }, () => { const a = r() * 6.283, d = Math.sqrt(r()) * 90, x = Math.cos(a) * d, z = Math.sin(a) * d; return [x, J.height(x, z) + 0.3 + r() * 20, z]; }), A = [], B = []; let bad = 0, na = 0; for (const q of Q) { J.solids.near(...q, 0.6, A); W.near(...q, 0.6, B); na += A.length; if (A.length !== B.length) bad++; }
  const run = (f, o) => { const t = ms(); for (const q of Q) f(q, o); return (ms() - t) / Q.length * 1000; }; for (let k = 0; k < 3; k++) { run(q => J.solids.near(q[0], q[1], q[2], 0.6, A)); run(q => W.near(q[0], q[1], q[2], 0.6, B)); }
  console.log(`   ${Q.length} questions, ${(na / Q.length).toFixed(1)} solids each, different answers: ${bad}.  one Solids ${run(q => J.solids.near(q[0], q[1], q[2], 0.6, A)).toFixed(2)} us, ${W.t.length} flat pieces ${run(q => W.near(q[0], q[1], q[2], 0.6, B)).toFixed(2)} us`);
}
console.log('temp', temp());
