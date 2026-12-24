// Grows the endless jungle piece by piece on top of country.js. Three steps a piece, each kept until forget():
//   wood(k)    trees, gaps, vines, their leaves after the shafts are cut, what hangs and sits on limbs. Asks the plan of k-1..k+1
//   floor(k)   undergrowth, stones, dead wood: needs the sun, so the leaves of k and k+1 (the sun stands ahead)
//   finish(k)  the sky grid and the measuring of the gaps: needs wood(k-1..k+1). Then everything is packed into flat arrays
import { rng, sat, lerp, unit, standing, hyp, TAU } from './num.js';
import { Country, L, WIDE, REACH, STEP, pieceOf } from './country.js';
import { Skin } from './skin.js';
import { Grove } from './trees.js';
import { Glazier, measure } from './windows.js';
import { growVines } from './vines.js';
import { Garden } from './plants.js';
import { cutShafts, SHADOW } from './light.js';
import { Solids } from '../fly/collide.js';
import { SUN } from '../const.js';

const BARKS = ['bark_brown_02', 'japanese_camphor_bark', 'bark_willow_02'], Q = [0, 0, 0, 1], SHARE = 2 * REACH * L / 30172;          // this piece's part of the ground the counts of today were set for
const OY = -2, NY = 44, SKY = 2;          // the sky grid's floor and layers: the same for every piece
export { L, WIDE, REACH, pieceOf };

export class Grower {
  constructor({ seed = 7, meshes, surfaces, plain = false, fix = null, margin = 30, sideways = WIDE } = {}) { this.seed = seed; this.meshes = meshes; this.sizes = BARKS.map(n => surfaces?.[n]?.size || 1); this.C = new Country(seed, { plain, fix }); this.margin = margin; this.t = {}; }
  lap(what, f) { const t = performance.now(), v = f(); this.t[what] = (this.t[what] || 0) + performance.now() - t; return v; }
  forget(k0, k1) { this.C.forget(k0, k1); }

  plan(k) { return this.C.get('planned', k, () => { const C = this.C; this.lap('plan', () => { for (const j of [k - 1, k, k + 1]) { C.trees(j); C.keep(j); } C.spots(k + 1); C.spots(k); C.spots(k - 1); C.cover(k); }); return { k }; }); }

  wood(k) { this.plan(k); return this.C.get('wood', k, () => {
    const C = this.C, land = { nz: C.nz, height: C.height, waterY: 0 }, solids = new Solids(); solids.ground = C.height; solids.groundMat = 'earth';
    const inside = (x, z) => C.near(x, z), skin = Object.assign(new Skin(land, solids, C.nz, this.sizes, inside), { keep: C.air }), all = [k - 1, k, k + 1].flatMap(j => C.trees(j)), mine = C.trees(k), wins = C.wins(k), M = C.mood(-(k + 0.5) * L);
    const grove = new Grove(this.seed, land, skin, C.air, mine, inside); this.lap('trees', () => grove.grow(mine, all)); const glaze = new Glazier(this.seed, land, skin, grove, C.air); this.lap('windows', () => glaze.grow(wins));
    const hang = this.lap('vines', () => growVines(this.seed, 'vines:' + k, { land, skin, grove, keep: C.air, trees: mine, reach: inside }, SHARE * M.vines)), { keep: leaves, cut } = this.lap('sun', () => cutShafts(grove.leaves, [k - 1, k, k + 1].flatMap(j => C.spots(j))));
    const G = this.garden(k, solids, 'tufts:'); this.lap('plants', () => { G.tufts(leaves); G.limbs(skin.perch, hang, M.vines); });
    return { k, solids, skin, leaves, cut, garden: G, logs: glaze.logs, wood: skin.wood }; }); }
  garden(k, solids, name) { return Object.assign(new Garden2(this.seed, this.meshes, { keep: this.C.air, wins: this.C.wins(k, 1), trees: this.C.trees(k), figs: this.C.wins(k, 1).filter(W => W.fig && W.end < 0).map(W => W.fig) }, { height: this.C.height, waterY: 0, nz: this.C.nz, slope: this.C.slope.bind(this.C) }, solids, 0), { r: rng(this.seed, name + k), C: this.C, k }); }

  floor(k) { const A = this.wood(k), B = this.wood(k + 1); return this.C.get('floor', k, () => { const C = this.C, sun = this.lap('sun', () => new SunStrip(C, k, [A, B], this.seed)), G = this.garden(k, A.solids, 'floor:'); this.lap('plants', () => G.under(sun, C.cover(k), A.logs)); return { garden: G, sun }; }); }

  finish(k, exact = false) {
    const W = [this.wood(k - 1), this.wood(k), this.wood(k + 1)], F = this.floor(k), shade = [F.garden.shade]; if (exact) shade.push(this.floor(k - 1).garden.shade, this.floor(k + 1).garden.shade); const me = W[1], C = this.C, land = C.cover(k);
    const sky = this.lap('sky', () => skyStrip(C, k, W, shade, this.margin)), chain = new Chain(W.map(w => w.solids), C.height), windows = this.lap('measure', () => C.wins(k).map(w => { const m = measure(chain, w); return { c: m.c, n: w.n, w: m.w, h: m.h, kind: w.kind, level: w.level, route: w.route, make: w.make, ring: m.ring, R: m.R, good: Math.min(m.w, m.h) >= 0.9 && m.ring > 0.4 }; }));
    const bark = this.lap('pack', () => packBark(me.skin)), items = this.lap('pack', () => { const a = me.garden.items(), b = F.garden.items(), o = {}; for (const n of new Set([...Object.keys(a), ...Object.keys(b)])) { const p = a[n], q = b[n]; if (p && q) { const s = new Float32Array(p.length + q.length); s.set(p); s.set(q, p.length); o[n] = s; } else o[n] = p || q; } return o; }), solids = this.lap('pack', () => flatSolids(me.solids));
    const count = {}; for (const t of C.trees(k)) count[t.kind + (t.near ? '' : ' far')] = (count[t.kind + (t.near ? '' : ' far')] || 0) + 1;
    return { k, ground: { x0: land.x0, z0: land.z0, n: land.n, m: land.m, step: STEP, h: land.h, mix: land.mix }, bark, items, sky, solids, windows, ways: C.ways(k), sunlit: F.sun.share(), stats: { tris: me.skin.tris, by: me.skin.kinds, trees: count, solids: me.solids.n, leaves: me.leaves.length, cut: me.cut, items: Object.values(items).reduce((a, b) => a + b.length / 10, 0) } };
  }
}

// the solids of several pieces asked as one
export class Chain {
  constructor(list, ground) { this.list = list; this.ground = ground; this.t = []; for (const S of list) if (!S.lo) { S.lo = -1e9; S.hi = 1e9; const c = [...S.grid.keys()]; let lo = 1e9, hi = -1e9; for (const k of c) { const z = k % 4096 - 2048; if (z < lo) lo = z; if (z > hi) hi = z; } S.zlo = lo; S.zhi = hi; } }
  near(x, y, z, R, out) { out = out || []; out.length = 0; for (const S of this.list) { S.near(x, y, z, R, this.t); for (const s of this.t) out.push(s); } return out; }
}

// ---- light
// how thick leaves and wood lie along each ray of the sun, for the ground of one piece (the same rule as SunMap)
class SunStrip {
  constructor(C, k, woods, seed) {
    const S = this.S = 0.5, g = C.land(k), kx = this.kx = SUN[0] / SUN[1], kz = this.kz = SUN[2] / SUN[1], X0 = this.X0 = g.x0 - 20, Z0 = this.Z0 = g.z0 - 3, NX = this.NX = Math.ceil((g.n * STEP + 24) / S), NZ = this.NZ = Math.ceil((L + 26) / S), m = this.m = new Float32Array(NX * NZ); this.g = g; this.C = C; this.k = k;
    // the map lies on y = 0 along the rays: ground at height y shows up at z - y * kz, which is up to 20 m nearer to you on the valley's sides
    for (const w of woods) { const r = rng(seed, 'sunmap' + w.k + (w.k === k ? '' : 'b'));
      for (const l of w.leaves) { const y = l.y + l.d[1] * l.size * 0.42, x = (l.x + l.d[0] * l.size * 0.42 - y * kx - X0) / S, z = (l.z + l.d[2] * l.size * 0.42 - y * kz - Z0) / S, R = l.size * 0.62 / S; if (z + R < 0 || z - R > NZ || x + R < 0 || x - R > NX) continue; for (let q = Math.max(0, Math.floor(z - R)); q <= Math.min(NZ - 1, z + R); q++) for (let i = Math.max(0, Math.floor(x - R)); i <= Math.min(NX - 1, x + R); i++) { const d = ((i - x) ** 2 + (q - z) ** 2) / (R * R); if (d < 1) m[q * NX + i] += SHADOW * 2.5 * (1 - d) * (0.35 + 1.3 * r()); } }
      const a = w.wood; for (let i = 0; i < a.length; i += 7) { const q = a[i + 6]; if (q < 0.03) continue; const x0 = (a[i] - a[i + 1] * kx - X0) / S, z0 = (a[i + 2] - a[i + 1] * kz - Z0) / S, x1 = (a[i + 3] - a[i + 4] * kx - X0) / S, z1 = (a[i + 5] - a[i + 4] * kz - Z0) / S, R = q / S; if (Math.max(z0, z1) + R < 0 || Math.min(z0, z1) - R > NZ) continue; const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) * 1.3) + 1, c = Math.ceil(R - 0.4);
        for (let j = 0; j <= n; j++) { const x = x0 + (x1 - x0) * j / n, z = z0 + (z1 - z0) * j / n; for (let b = -c; b <= c; b++) for (let e = -c; e <= c; e++) { const X = Math.round(x + e), Z = Math.round(z + b); if (X < 0 || Z < 0 || X >= NX || Z >= NZ || e * e + b * b > (R + 0.5) ** 2) continue; m[Z * NX + X] += R > 0.5 ? 9 : R * 1.2 / 1.3; } } } }
  }
  sun(x, y, z) { const i = Math.round((x - y * this.kx - this.X0) / this.S), k = Math.round((z - y * this.kz - this.Z0) / this.S); return i < 0 || k < 0 || i >= this.NX || k >= this.NZ ? 0 : Math.exp(-this.m[k * this.NX + i]); }
  share() { let a = 0, n = 0; const C = this.C; for (let z = this.g.z0 + 1; z < this.g.z0 + L; z += 1.5) for (let x = C.mid(z) - 48; x < C.mid(z) + 48; x += 1.5) { a += this.sun(x, C.on(this.g, x, z), z); n++; } return a / n; }
}

const EXP = Float32Array.from({ length: 1024 }, (_, i) => Math.exp(-(i + 0.5) / 128));
// the sky grid of one piece (the same rule as skyGrid), worked out with `margin` metres of its neighbours on both sides
export function skyStrip(C, k, woods, shades, margin, full = false) {
  const g = C.land(k), step = SKY, X0 = Math.floor(g.x0 / 2) * 2, nx = Math.ceil(g.n * STEP / step) + 2, mz = Math.ceil(margin / step), Z0 = g.z0 - mz * step, nz = L / step + 1 + 2 * mz, ny = NY, oy = OY, f = new Float32Array(nx * ny * nz), vol = step ** 3, q = nx * ny;
  const add = (x, y, z, a) => { x = (x - X0) / step; y = (y - oy) / step; z = (z - Z0) / step; const i = Math.floor(x), j = Math.floor(y), c = Math.floor(z); if (i < 0 || j < 0 || c < 0 || i >= nx - 1 || j >= ny - 1 || c >= nz - 1) return; x -= i; y -= j; z -= c; const p = (c * ny + j) * nx + i; a /= vol;
    f[p] += a * (1 - x) * (1 - y) * (1 - z); f[p + 1] += a * x * (1 - y) * (1 - z); f[p + nx] += a * (1 - x) * y * (1 - z); f[p + nx + 1] += a * x * y * (1 - z); f[p + q] += a * (1 - x) * (1 - y) * z; f[p + q + 1] += a * x * (1 - y) * z; f[p + q + nx] += a * (1 - x) * y * z; f[p + q + nx + 1] += a * x * y * z; };
  for (const w of woods) { for (const l of w.leaves) { if (l.z < Z0 - 6 || l.z > Z0 + nz * step + 6) continue; const a = SHADOW * l.size * l.size / 5, s = l.size * 0.28, cx = l.x + l.d[0] * l.size * 0.42, cy = l.y + l.d[1] * l.size * 0.42, cz = l.z + l.d[2] * l.size * 0.42; add(cx, cy, cz, a); add(cx + s, cy, cz + s, a); add(cx - s, cy, cz + s, a); add(cx + s, cy, cz - s, a); add(cx - s, cy, cz - s, a); }
    const o = w.wood; for (let i = 0; i < o.length; i += 7) { const r = o[i + 6]; if (r < 0.03) continue; add((o[i] + o[i + 3]) / 2, (o[i + 1] + o[i + 4]) / 2, (o[i + 2] + o[i + 5]) / 2, 1.6 * r * hyp(o[i + 3] - o[i], o[i + 4] - o[i + 1], o[i + 5] - o[i + 2])); } }
  for (const s of shades) for (const [x, y, z, a] of s) add(x, y, z, a * 0.4);
  // from the top layer that holds anything downwards. Inside the grid no index needs a limit; only the rim does. exp() comes from a table
  let top = ny - 1; for (; top > 1; top--) { let any = false; for (let c = 0; c < nz && !any; c++) { const o = (c * ny + top) * nx; for (let i = 0; i < nx; i++) if (f[o + i] > 0) { any = true; break; } } if (any) break; } top = Math.min(ny - 1, top + 1);
  const sum = new Float32Array(nx * ny * nz); let T = new Float32Array(nx * nz), U = new Float32Array(nx * nz), W = 0; const i0s = new Int32Array(nx), i1s = new Int32Array(nx), mz0 = mz, mz1 = nz - mz;
  for (const [el, n] of [[78, 4], [56, 7], [37, 8], [21, 7]]) for (let d = 0; d < n; d++) {
    const e = el * Math.PI / 180, az = (d + el * 0.013) / n * TAU, w = (0.35 + 0.65 * Math.sin(e)) * Math.cos(e) / n, s1 = 1 / Math.tan(e), dx = Math.cos(az) * s1, dz = Math.sin(az) * s1, sub = Math.max(1, Math.ceil(s1 / 1.1)), ds = step / Math.sin(e) / sub; W += w; T.fill(0);
    const fx = dx / sub, fz = dz / sub, ix = Math.floor(fx), iz = Math.floor(fz), ax = fx - ix, a2 = fz - iz, w00 = (1 - ax) * (1 - a2), w10 = ax * (1 - a2), w01 = (1 - ax) * a2, w11 = ax * a2; for (let i = 0; i < nx; i++) { i0s[i] = Math.max(0, Math.min(nx - 1, i + ix)); i1s[i] = Math.max(0, Math.min(nx - 1, i + ix + 1)); }
    const ia = Math.max(0, -ix), ib = Math.min(nx, nx - 1 - ix);
    for (let j = top; j >= 0; j--) { const base = j * nx;
      if (j < ny - 1) for (let s = 0; s < sub; s++) { const up = (sub - s - 0.5) / sub, lo = (1 - up) * ds, hi = up * ds;
        for (let c = 0; c < nz; c++) { let c0 = c + iz, c1 = c0 + 1; c0 = c0 < 0 ? 0 : c0 >= nz ? nz - 1 : c0; c1 = c1 < 0 ? 0 : c1 >= nz ? nz - 1 : c1; const p = c0 * nx, r = c1 * nx, o = c * nx, h = c * q + base; for (let i = 0; i < ia; i++) U[o + i] = T[p + i0s[i]] * w00 + T[p + i1s[i]] * w10 + T[r + i0s[i]] * w01 + T[r + i1s[i]] * w11 + f[h + i] * lo + f[h + nx + i] * hi; for (let i = ib; i < nx; i++) U[o + i] = T[p + i0s[i]] * w00 + T[p + i1s[i]] * w10 + T[r + i0s[i]] * w01 + T[r + i1s[i]] * w11 + f[h + i] * lo + f[h + nx + i] * hi;
          const p0 = p + ix, r0 = r + ix; for (let i = ia; i < ib; i++) U[o + i] = T[p0 + i] * w00 + T[p0 + i + 1] * w10 + T[r0 + i] * w01 + T[r0 + i + 1] * w11 + f[h + i] * lo + f[h + nx + i] * hi; } const t = T; T = U; U = t; }
      for (let c = mz0; c < mz1; c++) { const o = c * nx, h = c * q + base; for (let i = 0; i < nx; i++) { const t = T[o + i] * 128; sum[h + i] += w * (t < 1023 ? EXP[t | 0] : 0); } } } }
  for (let c = mz0; c < mz1; c++) for (let j = top + 1; j < ny; j++) sum.fill(W, (c * ny + j) * nx, (c * ny + j + 1) * nx);
  const n2 = L / step + 1, v = new Uint8Array(nx * ny * n2); for (let i = 0; i < v.length; i++) v[i] = Math.round(255 * sat(sum[i + mz * q] / W)); return { o: [X0, oy, g.z0], step, n: [nx, ny, n2], v };
}

// ---- plants: today's rules, with counts per piece instead of for the whole square
class Garden2 extends Garden {
  tufts(leaves) { const r = this.r, G = this.g.canopy, C = this.C; let soft = 0; this.low = this.plan.wins.filter(W => W.up < 4.5);
    for (const l of leaves) { const id = l.t.id, m = G[(id + (r() < 0.22 ? 1 + id % 3 : 0)) % G.length], s = Math.max(0.35, Math.min(3.2, l.size / ((m.w + m.h) / 2))), low = (l.y - l.t.y0) / l.t.H; this.add(m, l.x, l.y, l.z, standing(l.d, r() * TAU, Q), s, l.low ? r.in(0, 0.7) : (id % 7) / 5 - 0.7 + r.in(-0.25, 0.25), l.low ? r.in(0.8, 1) : lerp(0.7, 1, sat((low - 0.6) / 0.35)));
      if (l.size > 1.9 && C.near(l.x, l.z)) { const c = [l.x + l.d[0] * l.size * 0.45, l.y + l.d[1] * l.size * 0.45, l.z + l.d[2] * l.size * 0.45], d = this.plan.keep.d(...c); if (d > l.size * 0.3 + 0.75 && d < 4.4) { this.solids.sphere(c[0], c[1], c[2], l.size * 0.3, { mat: 'leaf' }); soft++; } } } this.soft = soft; }
  limbs(perch, hang, density) { const total = perch.filter(p => this.C.near(p[0], p[2])).reduce((a, p) => a + p[7], 0); this.reach = 1e12; this.epiphytes(perch.filter(p => this.C.near(p[0], p[2])), hang, 1500 * density * SHARE * 0 + total * 0.135 * (0.6 + 0.4 * density) / 1500); }          // about 0.135 plants for each metre-ish of limb, as today, wherever the piece lies

  under(sun, cover, logs) {
    const { r, land, plan, C, k } = this, h = land.height, n2 = land.nz.n2, g = this.g, z0 = -(k + 1) * L, z1 = -k * L, M = C.mood((z0 + z1) / 2), density = SHARE * M.under; this.low = plan.wins.filter(W => W.up < 4.5);
    const mix = (x, z, c) => { const i = Math.max(0, Math.min(cover.n - 1, Math.round((x - cover.x0) / STEP))), j = Math.max(0, Math.min(cover.m - 1, Math.round((z - z0) / STEP))); return cover.mix[(j * cover.n + i) * 4 + c] / 255; }, light = (x, z) => { let s = 0; for (const [a, b] of [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]]) s += sun.sun(x + a, h(x + a, z + b), z + b); return s / 5; };
    const cells = new Map(), key = (i, j) => i * 100000 + j; for (const j of [k - 1, k, k + 1]) for (const t of C.trees(j)) { const q = key(Math.floor(t.x / 8), Math.floor(t.z / 8)), R = t.kind === 'giant' ? t.R * 1.3 : t.R * 1.3 + 0.1; (cells.get(q) || cells.set(q, []).get(q)).push([t.x, t.z, R]); }
    const trunk = (x, z, gap) => { const i = Math.floor(x / 8), j = Math.floor(z / 8); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const s of cells.get(key(i + a, j + b)) || []) if ((s[0] - x) ** 2 + (s[1] - z) ** 2 < (s[2] + gap) ** 2) return true; return plan.figs.some(F => Math.hypot(F.x - x, F.z - z) < F.R + 0.5); };
    const line = C.ways(k).flat(2).filter(p => p[2] >= z0 && p[2] < z1), spot = i => { if (i % 5 === 0) { const z = r.in(z0, z1); return [C.mid(z) + r.sign() * r.in(REACH - 6, REACH + 34), z]; } if (i % 5 < 3 && line.length) { const p = r.pick(line), a = r() * TAU, e = 1.6 + r() * r() * 11; return [p[0] + Math.cos(a) * e, p[2] + Math.sin(a) * e]; } const z = r.in(z0, z1); return [C.mid(z) + r.in(-REACH - 5, REACH + 5), z]; };
    const plant = (m, x, z, s, tint, occ, tilt = 0.6) => { const y = h(x, z), foot = m.w * s, top = m.top * s; if (y < 0.03 || trunk(x, z, foot * 0.12) || !this.free(x, y, z, top, foot)) return false; const u = land.slope(x, z), d = unit(u[0] * tilt + r.bell() * 0.12, 1, u[2] * tilt + r.bell() * 0.12); this.add(m, x, y - 0.015 * s, z, standing(d, r() * TAU, Q), s, tint, occ); this.shade.push([x, y + top * 0.6, z, foot * foot * 0.7]); return true; };
    const patches = (group, count, want, per, spread, size, by, tint, fall = 0.45) => { const G = g[group]; if (!G) return; const kinds = [...new Set(G.map(m => m.sp))]; let made = 0; count = Math.round(count * density * 1.8);
      for (let i = 0; i < count * 14 && made < count; i++) { const [x, z] = spot(i); if (h(x, z) < 0.05 || want(x, z) < r()) continue; const sp = r.pick(kinds), K = G.filter(m => m.sp === sp), n = r.int(per[0], per[1]), R = spread * r.in(0.6, 1.4) * Math.sqrt(n / per[1]), k0 = r.in(size[0], size[1]), stretch = r.in(1, 2.2), a0 = r() * TAU, T = tint(x, z);
        for (let j = 0; j < n; j++) { const e = Math.sqrt((j + 0.3) / n), a = r() * TAU, u = Math.cos(a) * e * R * stretch, v = Math.sin(a) * e * R / stretch, px = x + u * Math.cos(a0) - v * Math.sin(a0), pz = z + u * Math.sin(a0) + v * Math.cos(a0), m = r.pick(K), real = by === 'h' ? m.top : m.w, s = Math.max(0.45, Math.min(3.4, k0 * (1 - fall * e) * r.in(0.75, 1.2) / real)); plant(m, px, pz, s, T + r.bell() * 0.35, lerp(0.72, 1, e)); } made++; } };
    const damp = (x, z) => sat(mix(x, z, 3) * 0.9 + mix(x, z, 2) * 0.5 + 0.42 * n2(x / 17 + 3, z / 17) + 0.34), lush = (x, z) => damp(x, z) * 1.3 - 0.45, edge = (x, z) => sat((C.side(x, z) - REACH + 8) / 8);
    patches('shrub', 560, (x, z) => sat(light(x, z) * 1.6 + 0.12 + 0.4 * n2(x / 13, z / 13 + 8)) + edge(x, z) * 0.7, [2, 6], 2.0, [1.2, 3.0], 'h', lush);
    patches('fern', 500, (x, z) => damp(x, z) * 0.95 + 0.05 + edge(x, z) * 0.3, [4, 13], 2.5, [1.4, 3.1], 'w', lush);
    patches('broad', 430, (x, z) => sat(damp(x, z) * 1.2 - 0.12), [3, 11], 1.8, [1.1, 2.4], 'w', lush);
    patches('small', 420, (x, z) => 0.35 + 0.5 * mix(x, z, 0) + light(x, z) * 0.5, [5, 14], 2.0, [0.34, 0.95], 'w', (x, z) => lush(x, z) + 0.1, 0.3);
    const F = g.fern, B = g.broad, near = (x, z, n, R, q) => { for (let i = 0; i < n * M.under; i++) { const a = r() * TAU, e = R * (0.6 + 0.5 * r()), m = r.pick(r() < 0.72 ? F : B); plant(m, x + Math.cos(a) * e, z + Math.sin(a) * e, Math.max(0.5, Math.min(2.8, r.in(0.8, 2.1) * q / m.w)), r.in(0, 0.8), 0.85); } };
    for (const t of C.trees(k)) if (t.kind === 'giant' && t.near) near(t.x, t.z, r.int(5, 12), t.R * 1.5 + 1.0, 1); const band = C.band(k); for (let z = z0 + 0.5; z < z1; z += 1.1) { const i = Math.round(z * 2) - band.i0, x = band.sx[i], w = band.sw[i]; for (const s of [-1, 1]) if (r() < 0.55 + 0.5 * n2(z / 6, s * 9)) near(x + s * (w + 0.9), z, r.int(1, 3), 0.7, 0.9); }
    for (const { S: P } of logs) for (let i = 1; i < P.length; i += 2) if (P[i][1] - h(P[i][0], P[i][2]) < 1.6) near(P[i][0], P[i][2], 2, P[i][3] + 0.55, 0.9);
    this.stones2(density, band, z0, z1); this.wood2(SHARE, z0, z1);
    const K = g.stick; for (let i = 0; i < 850 * SHARE; i++) { const [x, z] = spot(i); if (h(x, z) < 0.02) continue; const m = r.pick(K), s = r.in(0.7, 1.9), u = land.slope(x, z); this.add(m, x, h(x, z) + 0.03 * s, z, standing(unit(u[0] + r.bell() * 0.12, u[1], u[2] + r.bell() * 0.12), r() * TAU, Q), s, r.in(-1, 0.2), 0.9); }
  }
  stones2(density, band, z0, z1) { const { r, land, C } = this, G = this.g.rock, h = land.height;
    const put = (x, z, size) => { const m = r.pick(G), s = Math.max(0.12, Math.min(2.2, size / Math.max(m.wx, m.wz))), y = h(x, z), ht = m.hi[1] * s; if (this.plan.keep.d(x, y + ht, z) < 0.25 + size * 0.25) return; const u = land.slope(x, z), yaw = r() * TAU, q = standing(unit(u[0] * 0.7 + r.bell() * 0.1, 1, u[2] * 0.7 + r.bell() * 0.1), yaw, Q), sink = (Math.max(0, -m.lo[1]) * 0.2 + r.in(0.04, 0.2) * m.hi[1]) * s; this.add(m, x, y - sink, z, q, s, r.in(-0.6, 0.6), 1); if (size < 0.35 || !C.near(x, z)) return;
      const a = m.wx * s / 2, b = m.wz * s / 2, ay = (m.hi[1] - Math.max(m.lo[1], -0.1)) * s / 2, long = a > b, R = Math.min(ay * 1.05, Math.min(a, b) * 0.95), D = Math.max(0, Math.max(a, b) - R) * 0.9, c = Math.cos(yaw), k = Math.sin(yaw), dx = long ? c : k, dz = long ? -k : c, Y = y - sink + m.hi[1] * s - R; for (const t of D > R * 0.4 ? [-1, -0.33, 0.33, 1] : [0]) this.solids.sphere(x + dx * D * t, Y - Math.abs(t) * R * 0.25, z + dz * D * t, R, { mat: 'hard', what: 'stone' }); };
    for (let z = z0 + 0.6; z < z1; z += 1.25) { const i = Math.round(z * 2) - band.i0, x = band.sx[i], w = band.sw[i], n = land.nz.n2(z / 9, 2.2); for (let q = 0; q < 3; q++) if (r() < 0.42 + n * 0.8) { const s = r.sign(); put(x + s * w * r.in(0.35, 1.5), z + r.bell(), Math.pow(r(), 2.2) * 1.5 + 0.16); } }
    for (let i = 0; i < 20; i++) { const z = r.in(z0, z1), x = C.mid(z) + r.in(-75, 75), big = Math.pow(r(), 2) * 2.2 + 0.4; put(x, z, big); for (let q = r.int(1, 4); q > 0; q--) put(x + r.bell() * (big + 0.6), z + r.bell() * (big + 0.6), big * r.in(0.15, 0.5)); } }
  wood2(density, z0, z1) { const { r, land, C } = this, G = this.g.log, h = land.height;
    for (let i = 0, n = 0; i < 80 && n < 34 * density; i++) { const z = r.in(z0, z1), x = C.mid(z) + r.in(-REACH - 4, REACH + 4), m = r.pick(G), s = r.in(0.8, 1.5), yaw = r() * TAU, along = m.wx > m.wz, D = Math.max(m.wx, m.wz) * s * 0.46, c = Math.cos(yaw), k = Math.sin(yaw), dx = along ? c : k, dz = along ? -k : c, a = h(x - dx * D, z - dz * D), b = h(x + dx * D, z + dz * D), y = Math.max(h(x, z), (a + b) / 2), R = Math.min(m.wx, m.wz, m.h) * s * 0.42; if (y < 0.1 || [-1.1, -0.7, -0.35, 0, 0.35, 0.7, 1.1].some(t => this.plan.keep.d(x + dx * D * t, lerp(a, b, t / 2 + 0.5) + R, z + dz * D * t) < R + 0.3) || C.bigs(this.k).some(t => Math.hypot(t.x - x, t.z - z) < t.R + 1.7)) continue;
      this.add(m, x, y - 0.03, z, standing(unit(-dx * (b - a) / (2 * D), 1, -dz * (b - a) / (2 * D)), yaw, Q), s, r.in(-0.6, 0.5), 1); if (C.near(x, z)) this.solids.capsule(x - dx * D, a + R * 0.75, z - dz * D, x + dx * D, b + R * 0.75, z + dz * D, R, { mat: 'hard', what: 'dead wood' }); n++;
      for (let j = 0; j < 6; j++) { const t = r.in(-1, 1), sd = r.sign() * (R + r.in(0.25, 0.6)), f = r.pick(this.g.fern), px = x + dx * D * t - dz * sd, pz = z + dz * D * t + dx * sd; this.add(f, px, h(px, pz), pz, standing(unit(r.bell() * 0.2, 1, r.bell() * 0.2), r() * TAU, Q), Math.min(2, r.in(0.5, 1.1) / f.w), r.in(0, 0.8), 0.8); } } }
}

// ---- packing: one block for the whole piece, ready for the card (28 bytes a corner, as forest.js wants it), z counted from the piece's own border so that numbers stay small
function packBark(skin) { let nv = 0, ni = 0; const cells = []; for (const b of skin.cells.values()) { if (b.ni) { nv += b.nv; ni += b.ni; } } const buf = new ArrayBuffer(nv * 28), F = new Float32Array(buf), I = new Int8Array(buf), U = new Uint8Array(buf), idx = new Uint32Array(ni); let v = 0, i = 0;
  for (const b of skin.cells.values()) { if (!b.ni) continue; const v0 = v, i0 = i, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let k = 0; k < b.nv; k++, v++) { const o = v * 7, q = v * 28; for (let c = 0; c < 3; c++) { const p = b.pos[k * 3 + c]; F[o + c] = p; if (p < lo[c]) lo[c] = p; if (p > hi[c]) hi[c] = p; I[q + 12 + c] = b.nor[k * 3 + c] * 127; } F[o + 4] = b.uv[k * 2]; F[o + 5] = b.uv[k * 2 + 1]; U[q + 24] = b.col[k * 4]; U[q + 25] = b.col[k * 4 + 1]; U[q + 26] = b.col[k * 4 + 2]; U[q + 27] = b.col[k * 4 + 3]; }
    for (let k = 0; k < b.ni; k++) idx[i++] = b.idx[k] + v0; cells.push({ lo, hi, surf: b.surf, at: i0, count: b.ni, v0, nv: b.nv }); }
  return { buf, idx, cells }; }
// solids as numbers: kind, material, then 7 (capsule), 9 (triangle) or 4 (ball) floats, and a 2 m grid as one long list with a table of where each cell starts
export function flatSolids(S) { const list = [...new Set([...S.grid.values()].flat())].sort((a, b) => a.id - b.id), n = list.length, kind = new Uint8Array(n), at = new Uint32Array(n + 1), data = []; const num = new Map(); list.forEach((s, i) => { num.set(s, i); kind[i] = s.t | (s.mat === 'leaf' ? 8 : 0); at[i] = data.length; if (s.t === 1) data.push(...s.c, s.r); else if (s.t === 2) data.push(...s.a, ...s.b, s.r); else data.push(...s.a, ...s.b, ...s.c); }); at[n] = data.length;
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const s of list) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], Math.floor(s.lo[c] / 2)); hi[c] = Math.max(hi[c], Math.floor(s.hi[c] / 2)); } const d = lo.map((v, c) => hi[c] - v + 1), start = new Uint32Array(d[0] * d[1] * d[2] + 1), refs = [];
  let p = 0; for (let k = 0; k < d[2]; k++) for (let j = 0; j < d[1]; j++) for (let i = 0; i < d[0]; i++) { start[p++] = refs.length; const c = S.grid.get(((i + lo[0] + 2048) * 4096 + (j + lo[1] + 2048)) * 4096 + (k + lo[2] + 2048)); if (c) for (const s of c) refs.push(num.get(s)); } start[p] = refs.length;
  return { n, kind, at, data: Float32Array.from(data), lo, d, start, refs: Uint32Array.from(refs) }; }
export const bytes = p => ({ ground: p.ground.h.byteLength + p.ground.mix.byteLength, bark: p.bark.buf.byteLength + p.bark.idx.byteLength, items: Object.values(p.items).reduce((a, b) => a + b.byteLength, 0), sky: p.sky.v.byteLength, solids: p.solids.kind.byteLength + p.solids.at.byteLength + p.solids.data.byteLength + p.solids.start.byteLength + p.solids.refs.byteLength });
