// Canopy — js/grow/piece.js: grows the endless river piece by piece on the plan of country.js, with the same trees, windows, vines and plants as the round jungle. Pure numbers; runs in the worker (river-worker.js) or right in the thread that asks.
//   const G = new Grower({ seed, meshes, surfaces }); const { piece, hand } = G.grow(k); G.forget(k0, k1);          hand: the big arrays, to give away with postMessage
// Three steps a piece, each kept until forget(), so that the piece beside it costs little:
//   wood(k)    trees, gaps, vines, their leaves after the shafts are cut, what hangs and sits on limbs. Asks the plan of k-1..k+1
//   floor(k)   undergrowth, stones, dead wood: needs the sun, so the leaves of k and k+1 (the sun stands ahead)
//   grow(k)    the sky and the measuring of the gaps, which need wood(k-1..k+1); then everything is packed into flat arrays, counted from the piece's own corner
// The same k gives the same numbers whatever was grown before it. A piece is described in DEV.md.
import { rng } from './num.js';
import { STEP } from './land.js';
import { Country, L, WIDE, REACH } from './country.js';
import { Skin } from './skin.js';
import { Grove } from './trees.js';
import { Glazier, measure } from './windows.js';
import { growVines, growSlings } from './vines.js';
import { Garden, STAND_IN } from './plants.js';
import { cutShafts, SunMap, skyStrip } from './light.js';
import { hash } from './hash.js';
import { Solids, bounds } from '../fly/collide.js';
import { packPlants, handOver } from '../render/pack.js';
import { Remains } from './remains.js';

const BARKS = ['bark_brown_02', 'japanese_camphor_bark', 'bark_willow_02'], STONES = { 6: 'rock_face_03', 7: 'mossy_rock', 9: 'large_sandstone_blocks_01', 10: 'concrete_layers_02' };          // a skin's surf is the layer the card draws it with (js/render/assets.js SURFACES); the stone ones as js/grow/index.js has them
const SHARE = 2 * REACH * L / 30172;                        // this piece's part of the ground (m2) the counts of the round jungle were set for
const FLOOR = { under: 1.8, stones: 20, wood: 34 * SHARE, sticks: 850 * SHARE }, EPI = 0.135, DROPS = 0.047;          // undergrowth; so many of each in a piece; ferns, and vines hanging down, for each metre of limb or so
const SKY = { y: -2, n: [128, 44, L / 2 + 1], margin: 15 }; // the grid of openness: its floor, columns, layers and rows of 2 m, and how many more on each side are worked out for the light that comes from there
export const DECK = [2.2, -1.9, 3.9], CRATES = [[-1.2, 3.1, 0.7, 0.42], [-0.2, 3.3, 0.5, 0.42], [-1.0, 3.3, 0.5, 0.84]], TARP = [[-2.1, 2.5, 2.15], [1.1, 2.5, 2.15], [1.1, 4.1, 1.75], [-2.1, 4.1, 1.75]];          // a camp's deck: half its length along the river, from where to where across it. What stands on it: [along, across, width, height]. The corners of the sheet over that: [along, across, up]
const RIM = 36;                                             // metres past REACH where undergrowth still is

export class Grower {
  constructor({ seed = 7, meshes = null, surfaces = null, mood = null, run = false } = {}) { this.seed = seed; this.meshes = meshes && Object.keys(meshes).length ? meshes : STAND_IN; this.sizes = BARKS.map(n => surfaces?.[n]?.size || 1); for (const k in STONES) this.sizes[k] = surfaces?.[STONES[k]]?.size || 3; this.C = new Country(seed, { mood, run }); this.t = {}; }
  lap(what, f) { const t = performance.now(), v = f(); this.t[what] = (this.t[what] || 0) + performance.now() - t; return v; }
  forget(k0, k1) { this.C.forget(k0, k1); }

  wood(k) { return this.C.get('wood', k, () => {
    const C = this.C, near = [k - 1, k, k + 1]; this.lap('plan', () => C.plan(k)); const g = C.land(k), land = { nz: C.nz, height: C.height, waterY: 0, slope: C.slope.bind(C) }, solids = new Solids(); solids.ground = C.height; solids.groundMat = 'earth';
    const inside = (x, z) => C.near(x, z), skin = Object.assign(new Skin(land, solids, C.nz, this.sizes, inside, [g.x0, g.z0]), { keep: C.air }), all = C.round('trees', k), mine = C.trees(k), wins = C.wins(k), M = C.mood(-(k + 0.5) * L);
    const grove = new Stand(this.seed, land, skin, C.air, mine, inside); grove.stone = (x, z) => C.built(x, z, 0.5); this.lap('trees', () => grove.grow(all)); this.stand(C.post(k), solids); const glaze = new Panes(this.seed, land, skin, grove, C.air); glaze.snug = C.run; this.lap('windows', () => glaze.grow(wins)); const stone = this.lap('stone', () => this.remains(k, { skin, solids, grove })); for (const t of mine) t.nb = null;          // a tree knows its neighbours only while it grows: kept, each would hold on to the next, all the way back to where the river begins
    const hang = this.lap('vines', () => growVines(this.seed, { land, skin, grove, keep: C.air, trees: mine, name: 'vines:' + k }, SHARE * M.vines).concat(M.gorge > 4 ? growSlings(this.seed, { skin, keep: C.air, C, k, L }) : [])), { keep: lit, cut } = this.lap('sun', () => cutShafts(grove.leaves, C.round('spots', k))), leaves = M.cold ? lit.filter(l => l.needle || hash(Math.round(l.x * 16), Math.round(l.z * 16), this.seed ^ 0x1eaf)() >= 0.4 * C.cold(l.z)) : lit;          // where it snows the leaf trees have lost two leaves in five
    if (stone) { hang.push(...stone.hang); skin.perch.push(...stone.perch); }
    const near1 = C.wins(k, 1).concat(...near.map(j => C.frees(j))), plan = { keep: C.air, wins: near1, figs: near1.filter(W => W.fig && W.end < 0).map(W => W.fig) }, garden = name => new Garden(this.seed, this.meshes, plan, land, solids, inside, name + k), G = garden('tufts:');
    this.lap('plants', () => { G.canopy(leaves, l => inside(l.x, l.z), 1e9); G.epiphytes(skin.perch, hang, total => { const n = total * (0.6 + 0.4 * M.vines); return [n * EPI, n * DROPS]; }); });
    return { k, solids, skin, leaves, cut, wood: skin.wood, tufts: G, garden, logs: glaze.logs, stone: stone?.stats }; }); }
  // the stone of piece k (js/grow/remains.js): the gaps people built and the buildings whose middle lies in it. null where there is none
  remains(k, to) {
    const C = this.C, all = [...C.wins(k).filter(W => W.stone).map(W => new Remains(C, W.key, W.look).gap(W)), ...C.sites(k).map(s => new Remains(C, s.key, s.kind).site(s))]; if (!all.length) return null; const out = { hang: [], perch: [], stats: { tris: 0, hard: 0, boxes: 0, blocks: 0, roots: 0, opens: [] } };
    for (const R of all) { R.settle(); if (C.run) R.roots.length = 0; R.build(to); out.hang.push(...R.hang); out.perch.push(...R.perch); for (const w in out.stats) if (w === 'opens') out.stats.opens.push(...R.stats.opens); else out.stats[w] += R.stats[w]; } out.stats.corners = 0; for (const b of to.skin.cells.values()) if (b.surf >= 6) out.stats.corners += b.nv; return out;
  }

  // what a mast or a camp has that one can hit. How it looks: js/journey/posts.js
  stand(M, S) {
    if (!M) return; const hard = { mat: 'hard', what: 'mast' }, { p, foot: f } = M; S.sphere(...p, 0.2, hard); if (M.pole) S.capsule(...f, f[0], p[1] + 0.6, f[2], 0.07, hard); else S.capsule(...f, ...p, 0.06, hard); if (!M.pad) return;
    const { p: [x, y, z], f: [a, b], side } = M.pad, at = (u, v, h) => [x + a * u - b * v * side, y + h, z + b * u + a * v * side], [u, v0, v1] = DECK, Q = [at(-u, v0, 0), at(u, v0, 0), at(u, v1, 0), at(-u, v1, 0)]; S.tri(Q[0], Q[1], Q[2], hard); S.tri(Q[0], Q[2], Q[3], hard);          // u along the river, v across, towards its things
    S.tri(at(...TARP[0]), at(...TARP[1]), at(...TARP[2]), hard); S.tri(at(...TARP[0]), at(...TARP[2]), at(...TARP[3]), hard); for (const [u0, v, w, h] of CRATES) S.capsule(...at(u0 - w / 2, v, h - 0.22), ...at(u0 + w / 2, v, h - 0.22), 0.22, hard);
  }

  floor(k) { const A = this.wood(k), B = this.wood(k + 1); return this.C.get('floor', k, () => {
    const C = this.C, { seed } = this, g = C.land(k), { mix } = C.cover(k), G = A.garden('floor:'), r = G.r, z0 = g.z0, z1 = z0 + L, M = C.mood((z0 + z1) / 2); let lo = 1e9, hi = -1e9; for (let z = z0; z <= z1; z += 5) { const c = C.mid(z); lo = Math.min(lo, c); hi = Math.max(hi, c); }
    const X0 = Math.floor(lo - REACH - RIM - 25), sun = this.lap('sun', () => new SunMap(X0, z0 - 3, (Math.ceil(hi + REACH + RIM + 3) - X0) * 2, (L + 26) * 2, 0).add(A.leaves, A.wood, rng(seed, 'sunmap' + k)).add(B.leaves, B.wood, rng(seed, 'sunmap+' + (k + 1))));          // (ground 20 m up on the valley's side shows that much nearer to you on the map)
    const line = C.ways.flatMap((_, s) => C.way(s, k)), strip = e => { const z = r.in(z0, z1); return [C.mid(z) + r.in(-e, e), z]; };
    this.lap('plants', () => G.floor({
      density: SHARE * M.under * FLOOR.under, each: M.under, sun, trees: C.round('trees', k), feet: C.trees(k), logs: A.logs, steep: M.gorge > 1, room: (x, z) => !C.camping(x, z, -3.5) && !C.built(x, z, 0.12), edge: (x, z) => Math.max(0, Math.min(1, (C.side(x, z) - REACH + 8) / 8)),
      spot: i => { if (i % 5 === 0) { const z = r.in(z0, z1); return [C.mid(z) + r.sign() * r.in(REACH - 6, REACH + RIM - 2), z]; } return i % 5 < 3 ? G.beside(r.pick(line)) : strip(REACH + 5); },
      mix: (x, z, c) => mix[(Math.max(0, Math.min(g.m - 1, Math.round((z - z0) / STEP))) * g.n + Math.max(0, Math.min(g.n - 1, Math.round((x - g.x0) / STEP)))) * 4 + c] / 255,
      stream: z => C.at(z), banks: [z0 + 0.5, z1], bed: [z0 + 0.6, z1], stones: FLOOR.stones * (1 + M.gorge / 12), stoneAt: () => strip(75), stoneRoom: (x, z) => !C.camping(x, z, -2.5) && !C.cliff(x, z) && !C.built(x, z, 0.7), wood: FLOOR.wood * (1 + 3 * M.fallen), woodSize: 1 + 1.1 * M.fallen, tries: 80 + 200 * M.fallen, woodAt: () => { let p = strip(REACH + 4); for (let i = 0; i < 9 && (C.cliff(...p) || C.built(p[0], p[1], 3)); i++) p = strip(REACH + 4); return p; }, sticks: FLOOR.sticks }));
    let lit = 0, n = 0; for (let z = z0 + 1; z < z1; z += 1.5) for (let x = C.mid(z) - 48, e = x + 96; x < e; x += 1.5) { lit += sun.sun(x, C.height(x, z), z); n++; }
    return { garden: G, sunlit: lit / n }; }); }

  grow(k) {
    const t0 = performance.now(), W = [this.wood(k - 1), this.wood(k), this.wood(k + 1)], F = this.floor(k), me = W[1], C = this.C, g = C.land(k), o = [g.x0, g.z0];
    const sky = this.lap('sky', () => skyStrip([Math.round(C.mid(g.z0 + L / 2) / 2) * 2 - SKY.n[0], SKY.y, g.z0], SKY.n, SKY.margin, W, [F.garden.shade]));
    // the gaps as they really came out. One that is too tight or has no frame to speak of is no gap: it stays as it grew, but nobody is told of it
    const several = new Several(W.map(w => w.solids), C.height), windows = [], lost = []; this.lap('measure', () => { for (const w of C.wins(k).concat(C.frees(k))) { const m = measure(several, w); (Math.min(m.w, m.h) >= (C.run ? 0.66 : 0.9) && m.ring > 0.4 ? windows : lost).push({ id: w.id, c: m.c, n: w.n, w: m.w, h: m.h, kind: w.kind, level: w.level, route: w.route, make: w.make, ring: m.ring, R: m.R, ...(Math.abs(w.n[1]) > 0.9 ? { right: w.u } : {}) }); } });          // (right: a hole in a roof says how it is turned, as in js/grow/index.js: js/fly/flight.js cannot tell from a normal that points down)
    const [bark, solids, items] = this.lap('pack', () => [packBark(me.skin), packSolids(me.solids, o), merge(me.tufts.out, F.garden.out)]), plants = this.lap('pack', () => packPlants(items, this.meshes, o)); let low = 0, high = 0; for (const h of g.h) if (h < low) low = h; else if (h > high) high = h; for (const c of bark.cells) high = Math.max(high, c.hi[1]); for (const l of me.leaves) high = Math.max(high, l.y + l.size);
    const trees = {}; for (const t of C.trees(k)) { const n = t.kind + (t.near ? '' : ' far'); trees[n] = (trees[n] || 0) + 1; }
    const piece = { k, o, cold: C.cold(-(k + 0.5) * L) /* at its middle, 0..1 (climate.js): the picture needs it before a pixel of the piece is drawn */, ground: { n: g.n, m: g.m, step: STEP, h: g.h.slice(), mix: C.cover(k).mix.slice() }, bark, plants, sky, solids, windows, post: C.post(k), ways: C.ways.map((_, s) => C.way(s, k)), low, high, crowns: Float64Array.from(C.trees(k).filter(t => t.kind === 'giant').flatMap(t => [t.cx0[0], t.y0 + t.H, t.cx0[1], t.crown0])), cones: Uint8Array.from(C.trees(k).filter(t => t.kind === 'giant').map(t => t.cone ? 1 : 0)) /* one for each of the crowns: 1 a fir or a pine */,
      stats: { ms: performance.now() - t0, tris: Math.round(me.skin.tris), by: me.skin.kinds, trees, solids: solids.kind.length, soft: me.tufts.soft, leaves: me.leaves.length, cut: me.cut, plants: plants.n, sunlit: F.sunlit, lost, ...(me.stone ? { stone: me.stone } : {}) } };
    return { piece, hand: [piece.ground.h, piece.ground.mix, bark.buf, bark.idx, sky.v, solids.kind, solids.at, solids.data, solids.start, solids.refs].map(a => a.buffer || a).concat(handOver(plants)) };
  }
}

// ---- trees and gaps with random numbers of their own, one stream each, so that it does not matter who grows them and when
class Stand extends Grove {
  // all: the trees of the pieces beside this one too
  grow(all) {
    const big = all.filter(t => t.kind === 'giant'), mids = all.filter(t => t.kind === 'mid');
    for (const t of this.trees) { this.r = rng(this.seed, 'grow:' + t.key); const l = t.kind === 'giant' ? big : t.kind === 'mid' ? mids : null, gap = t.kind === 'giant' ? 1 : 0.5; if (l) t.nb = l.filter(q => q !== t && Math.hypot(q.x - t.x, q.z - t.z) < t.crown0 + q.crown0 + gap); if (t.kind === 'giant') { t.cx = t.cx0; this.sky(t, big); } this.tree(t); }
  }
  // a limb or twig whose points keep out of the ways' air may still cut a corner of it between them: then there is no room for it
  line(a, b, d0, d1, r0, r1, o = {}) { const M = super.line(a, b, d0, d1, r0, r1, o); if (M && !o.free) for (let i = 1; i < M.length; i++) for (let e = i > 1 ? 0.25 : 0.75; e < 1; e += 0.25) { const p = M[i - 1], q = M[i]; if (this.keep.d(p[0] + (q[0] - p[0]) * e, p[1] + (q[1] - p[1]) * e, p[2] + (q[2] - p[2]) * e) < q[3] + 0.1) return null; } return M; }
  // the points of the sky that are t's (the rule of share(), asked from the tree's side)
  sky(t, big) {
    const step = t.near ? 2.7 : 4.3, c = t.cx0, R = 1.7 * t.crown0, l = big.filter(q => q !== t && Math.hypot(q.cx0[0] - c[0], q.cx0[1] - c[1]) < R + 1.8 * q.crown0); t.pts = [];
    for (let i = Math.floor((c[0] - R) / step); i * step < c[0] + R; i++) for (let k = Math.floor((c[1] - R) / step); k * step < c[1] + R; k++) { const h = hash(i, k, this.seed), x = (i + 0.15 + 0.7 * h()) * step, z = (k + 0.15 + 0.7 * h()) * step, da = Math.hypot(x - c[0], z - c[1]) / t.crown0; if (da > 1.7) continue;
      let ok = true, db = 9; for (const q of l) { const d = Math.hypot(x - q.cx0[0], z - q.cx0[1]) / q.crown0; if (d < da) { ok = false; break; } if (d < db) db = d; } if (ok && (db - da) * t.crown0 > 0.55 + 0.5 * h()) t.pts.push([x, z, da * t.crown0]); }
  }
}
class Panes extends Glazier { wary = true; grow(wins) { for (const W of wins) { this.r = this.grove.r = rng(this.seed, 'glaze:' + W.key); super.grow([W]); } } }

// the solids of several pieces asked as one
export class Several {
  constructor(list, ground) { this.list = list; this.ground = ground; this.t = []; }
  near(x, y, z, R, out) { out.length = 0; for (const S of this.list) { S.near(x, y, z, R, this.t); for (const s of this.t) out.push(s); } return out; }
}

// ---- packing
const merge = (a, b) => { const o = {}; for (const n of new Set([...Object.keys(a), ...Object.keys(b)])) o[n] = Float64Array.from([...(a[n] || []), ...(b[n] || [])]); return o; };          // plants by mesh, in true places (full numbers: they are only small once pack.js has taken the corner off)
// bark: one block for the whole piece, 28 bytes a corner as the card reads them: x, y, z | normal, four signed bytes | u, v | close, moss, wet, sway, four bytes. Its cells for culling: { lo, hi, surf, at, count: their part of idx, v0, nv: of the corners }
function packBark(skin) {
  const list = [...skin.cells.values()].filter(b => b.ni); let nv = 0, ni = 0; for (const b of list) { nv += b.nv; ni += b.ni; } const buf = new ArrayBuffer(nv * 28), F = new Float32Array(buf), I = new Int8Array(buf), U = new Uint8Array(buf), idx = new Uint32Array(ni), cells = []; let v = 0, i = 0;
  for (const b of list) {
    const v0 = v, at = i, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let k = 0; k < b.nv; k++, v++) { const o = v * 7, q = v * 28; for (let c = 0; c < 3; c++) { const p = F[o + c] = b.pos[k * 3 + c]; if (p < lo[c]) lo[c] = p; if (p > hi[c]) hi[c] = p; I[q + 12 + c] = b.nor[k * 3 + c] * 127; } F[o + 4] = b.uv[k * 2]; F[o + 5] = b.uv[k * 2 + 1]; for (let c = 0; c < 4; c++) U[q + 24 + c] = b.col[k * 4 + c]; }
    for (let k = 0; k < b.ni; k++) idx[i++] = b.idx[k] + v0; cells.push({ lo, hi, surf: b.surf, at, count: b.ni, v0, nv: b.nv }); }
  return { buf, idx, cells };
}
// solids as numbers, counted from the corner o, the way js/fly/patches.js reads them. Of each: kind (0 box, 1 ball, 2 capsule, 3 upright cylinder, 4 triangle; 8 more: a leaf, 16 more: stone), at: where its numbers begin in data
// (box: centre, half sizes, and its turn as four numbers, all 0 if it stands straight; ball: centre and radius; capsule: two ends and radius; cylinder: centre, radius, half height; triangle: three corners).
// Boxes and cylinders are kept as they are, not cut into triangles: only a whole one pushes a craft out that has got inside it. One more than 12 m across would not be in the grid (Solids keeps such in `big`) and be lost without a word: so it is refused.
// And a grid of 2 m cells, lined up with the world's because o is a multiple of 2: lo its first cell, d how many each way, start: where the list of a cell begins in refs (x first, then y, then z)
export function packSolids(S, o) {
  for (const s of S.big) if (s.t === 0 || s.t === 3) throw new Error('packSolids: a box or cylinder too big for the grid of a piece');
  const list = [...new Set([...S.grid.values()].flat())].sort((a, b) => a.id - b.id), n = list.length, kind = new Uint8Array(n), at = new Uint32Array(n + 1), all = [], put = p => all.push(p[0] - o[0], p[1], p[2] - o[1]);
  list.forEach((s, i) => { kind[i] = s.t | (s.mat === 'leaf' ? 8 : s.mat === 'stone' ? 16 : 0); at[i] = all.length; if (s.t === 1) { put(s.c); all.push(s.r); } else if (s.t === 2) { put(s.a); put(s.b); all.push(s.r); } else if (s.t === 0) { put(s.c); all.push(...s.h, ...(s.q || [0, 0, 0, 0])); } else if (s.t === 3) { put(s.c); all.push(s.r, s.hh); } else { put(s.a); put(s.b); put(s.c); } }); at[n] = all.length;
  const data = Float32Array.from(all), C = 2, box = new Int16Array(n * 6), lo = n ? [1e9, 1e9, 1e9] : [0, 0, 0], hi = n ? [-1e9, -1e9, -1e9] : [0, 0, 0];          // box: the cells each one touches, from the numbers as they are handed out
  const whole = (i, t, p) => { const c = [data[p], data[p + 1], data[p + 2]], q = [data[p + 6], data[p + 7], data[p + 8], data[p + 9]], [a, b] = bounds(t ? { t, c, r: data[p + 3], hh: data[p + 4] } : { t, c, h: [data[p + 3], data[p + 4], data[p + 5]], q: q.some(v => v) ? q : null });
    for (let c = 0; c < 3; c++) { if (b[c] - a[c] > 12) throw new Error('packSolids: a box or cylinder more than 12 m across'); const u = box[i * 6 + c] = Math.floor(a[c] / C), v = box[i * 6 + 3 + c] = Math.floor(b[c] / C); if (u < lo[c]) lo[c] = u; if (v > hi[c]) hi[c] = v; } };
  for (let i = 0; i < n; i++) { const t = kind[i] & 7, p = at[i]; if (t === 0 || t === 3) { whole(i, t, p); continue; } const m = t === 1 ? 1 : t === 2 ? 2 : 3, r = t === 4 ? 0 : data[p + m * 3]; for (let c = 0; c < 3; c++) { let a = data[p + c], b = a; for (let q = 1; q < m; q++) { const v = data[p + q * 3 + c]; if (v < a) a = v; if (v > b) b = v; } const u = box[i * 6 + c] = Math.floor((a - r) / C), v = box[i * 6 + 3 + c] = Math.floor((b + r) / C); if (u < lo[c]) lo[c] = u; if (v > hi[c]) hi[c] = v; } }
  const d = lo.map((v, c) => hi[c] - v + 1), start = new Uint32Array(d[0] * d[1] * d[2] + 1), cells = (i, f) => { const q = i * 6; for (let z = box[q + 2]; z <= box[q + 5]; z++) for (let y = box[q + 1]; y <= box[q + 4]; y++) for (let x = box[q]; x <= box[q + 3]; x++) f(((z - lo[2]) * d[1] + y - lo[1]) * d[0] + x - lo[0]); };
  for (let i = 0; i < n; i++) cells(i, c => start[c + 1]++); for (let i = 1; i < start.length; i++) start[i] += start[i - 1]; const refs = new Uint32Array(start[start.length - 1]), fill = start.slice(); for (let i = 0; i < n; i++) cells(i, c => { refs[fill[c]++] = i; });
  return { kind, at, data, lo, d, start, refs };
}
