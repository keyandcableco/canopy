// Canopy — js/grow/country.js: the endless river: its land and its plan, piece by piece, before anything grows. You fly towards -z along a winding middle line x = mid(z); piece k holds z from -(k+1)L to -kL.
// First there is a way: a smooth line up the river, high enough over whatever lies ahead (line). The gaps hang on it, the trees they need stand round them, and everything else keeps out of the air they need.
// Nothing here depends on the order in which pieces are asked for: every value is worked out from the seed and the place, and kept until forget().
import { rng, noise, sat, smooth, lerp, unit } from './num.js';
import { STEP, SPREAD, hills, carve, rise, heap, litter } from './land.js';
import { Tree, Keep, fins, local } from './plan.js';
import { settle, stretch } from './places.js';
import { hash } from './hash.js';
import { SUN } from '../const.js';

export const L = 60, WIDE = 150, REACH = 52;          // metres: length of a piece, scenery to each side of the middle, and how far things are solid and grown in full
// how the river winds: [metres to the side, over so many metres], and the wiggles of its banks
const COURSE = { wide: [66, 300], bend: [16, 130], stream: [8, 100], wiggle: [0.5, 7] };
// The two ways, the easy one first. at, sway: how far beside the stream, and how it drifts [metres, over so many]. calm: it looks so many metres ahead and behind to be over a rise in time. over: metres above the ground at least.
// tall: [how high it climbs, over how many metres, how much of the time (0 seldom .. 0.5 half)]. room: metres of free air round the line. size: how wide the gaps are made. turn: how far a gap may stand askew
const WAYS = [
  { level: 1, at: -3, sway: [11, 190], calm: 18, over: 1.7, tall: [15, 210, 0.27], room: 1.75, size: [2.3, 2.8], turn: 0 },
  { level: 2, at: 24, sway: [8, 90], calm: 10.5, over: 1.25, tall: [13, 130, 0.36], room: 1.4, size: [1.32, 1.55], turn: 0.14 }
];
const RIVER = { ways: WAYS, every: 52.5, loose: 3.75, sight: [51, 36, 22] }, PEEP = 0.45;          // every, loose: metres from one gap to the next, and how far each may be from its place: so 45 to 60 m apart. sight: from so many metres before a gap of the easy way one shall see it: a straight tunnel this wide (radius) is kept free. 51 m are 3 s at 17 m/s
// The run before the storm (js/run/run.js) has a river of its own: one way for the five-inch, no masts and no camps, gaps closer together from `first` metres on, and the further one comes the tighter they are (tight)
const RUN = { ways: [{ level: 1, at: -3, sway: [10, 110], calm: 12, over: 1.55, tall: [12, 130, 0.36], room: 1.55, turn: 0.08 }], every: 32, loose: 2.5, sight: [32, 22, 13], first: 62, low: ['arch', 'lean', 'arch'], wet: ['span', 'arch', 'lean'], high: ['limb', 'vine', 'fork', 'limb', 'vine'], span: 2 };          // span: a trunk over the stream is no tight gap, there is water below it: only while they are wider than this
export const tight = m => 1.2 + 1.65 * Math.exp(-Math.max(0, m) / 1300), SPARE = 0.75, LEAST = 0.66;          // metres across a gap that far out: 2.9 at the start, 2 after a kilometre, 1.35 after three. They come out about SPARE wider than they are planned, and none is planned tighter than LEAST: below it the flight line has less than 0.3 m to the wood, and gaps begin to fail
const LOW = 2.8;                                // metres over the ground: gaps below this are made of roots and fallen trunks, those above of limbs, vines and forks
// the character of the land, drifting with the way flown: [over how many metres, from, to]
const MOOD = { wall: [420, 4, 26], wallAt: [330, 34, 60], relief: [510, 0.5, 1.5], giants: [380, 0.55, 1.2], big: [600, 0.8, 1.3], mids: [300, 0.45, 1.3], poles: [270, 0.4, 1.3], stream: [450, 0.6, 2.4], under: [260, 0.6, 1.25], vines: [340, 0.4, 1.7], open: [300, -1, 0.6] };
// trees: one to a square of `cell` metres, in `share` of the squares, none nearer than `gap` to one like it
const GIANT = { cell: 15, share: 0.95, gap: 13, gapFar: 18 }, MIDA = { cell: 13, share: 0.75, gap: 5.5 }, MIDB = { cell: 11, share: 0.8, gap: 3.1 }, POLE = { cell: 5.6, share: 0.85, gap: 0.65 }, MIDC = { cell: 6.4, share: 0.68, gap: 1.7 }, POLC = { cell: 2.9, share: 0.8, gap: 0.7 };
// how the gaps of a place are made: for the easy way and the harder one, [low over the ground, higher up]. What is not named here is made as anywhere
const MAKES = { flooded: [[['arch', 'lean', 'arch'], ['limb', 'vine', 'limb']], [['arch', 'lean'], ['limb', 'vine']]], gorge: [[['span', 'span', 'arch'], ['vine', 'span', 'limb']], [null, null]], hall: [[['arch', 'arch', 'lean'], ['limb', 'limb', 'vine']], [['arch'], ['limb', 'vine']]],
  thicket: [[['arch', 'lean'], ['fork', 'vine']], [['arch', 'lean'], ['fork', 'vine', 'vine']]], fallen: [[['lean'], ['limb']], [['lean', 'arch'], null]], figs: [[['fig'], ['fig']], [['fig', 'fig', 'arch'], null]] };

// People were here: a relay mast every LEG pieces, on a tree beside the easy way (or on a pole), and in place of every STAGE-th one a camp, a deck under the easy way to land on. The first camp is where the river begins
export const LEG = 12, STAGE = 12;
const CAMP = { calm: [40, 120], free: 20, flat: [7, 14], drop: 1.6, over: 0.4, trees: 7.5 };          // the easy way stays low so many metres round a camp; no gap within, the ground cut level to, the deck at least so far under the way, and so far over that ground, no tree within (metres)

export const HOLLOW = { in: 1.62, out: 2.05 };          // metres: how wide the fallen giant is inside and outside, from its middle
const S = 1.5, NP = L / S;                      // a way is a row of points, S metres of z apart: point j lies at z = -j * S, piece k has the points k * NP .. (k + 1) * NP - 1
const HOLDS = /^(keep|heaps|cover|planned|post|round .*)$/;          // what is made of things of the pieces beside it
export const pieceOf = z => Math.floor(-z / L);

export class Country {
  // mood(z, usual): the character of the land there, in place of the usual one with the places of places.js laid over it (for tests: it has to be a function of z alone)
  // run: the river of the run before the storm
  constructor(seed, { mood = null, run = false } = {}) {
    this.seed = seed; this.run = run; this.plan_ = run ? RUN : RIVER; this.ways = this.plan_.ways; this.own = mood; this.nz = noise(seed ^ 0x51ab); this.waterY = 0; this.memo = new Map(); this.lk = this.fk = null; const me = this;
    this.air = { d(x, y, z) { const k = pieceOf(z); if (k !== me.fk) { me.fk = k; me.fa = me.keep(k); } return me.fa.d(x, y, z); }, out: Keep.prototype.out };          // the ways' air, wherever it is asked for
  }
  get(what, k, make) { const m = this.memo; let l = m.get(what); if (!l) m.set(what, l = new Map()); let v = l.get(k); if (v === undefined) l.set(k, v = make()); return v; }
  // keep only what belongs to pieces k0 to k1. What holds things of the pieces beside it goes one piece sooner, so nothing old is ever mixed with something grown again
  forget(k0, k1) { for (const [w, l] of this.memo) { const e = HOLDS.test(w) ? 1 : 0; for (const [key, v] of l) { const k = typeof key === 'number' ? key : v.k; if (k < k0 + e || k > k1 - e) l.delete(key); } } this.lk = this.fk = null; }
  round(what, k) { return this.get('round ' + what, k, () => [k - 1, k, k + 1].flatMap(j => this[what](j))); }

  // ---- the character of the land and the course of the river
  mood(z) { const n = this.nz.n2, M = {}; let c = 11.3; for (const w in MOOD) { const [l, a, b] = MOOD[w]; M[w] = a + (b - a) * sat(0.5 + 0.8 * n(z / l, c)); c += 6.3; } settle(this.seed, -z, M); return this.own ? this.own(z, M) : M; }
  mid(z) { const n = this.nz.n2, { wide: a, bend: b } = COURSE; return a[0] * n(z / a[1], 1.7) + b[0] * n(z / b[1], 8.8); }
  side(x, z) { return Math.abs(x - this.mid(z)); }
  near(x, z) { return this.side(x, z) < REACH; }
  bow(z) { const a = COURSE.stream; return this.mid(z) + a[0] * this.nz.n2(z / a[1], 3.3); }          // the stream without its wiggles
  // the stream: its middle and half width every half metre, for a piece and 30 m to each side of it
  band(k) { return this.get('band', k, () => { const n2 = this.nz.n2, a = COURSE.wiggle, i0 = Math.round((-(k + 1) * L - 30) * 2), n = (L + 60) * 2 + 1, sx = new Float64Array(n), sw = new Float64Array(n); for (let i = 0; i < n; i++) { const z = (i0 + i) / 2; sx[i] = this.bow(z) + a[0] * n2(z / a[1], 3.3); sw[i] = (1.75 + 0.75 * n2(z / 13, 9.1) + 0.4 * n2(z / 4.1, 5.2)) * this.mood(z).stream; } return { i0, sx, sw }; }); }
  at(z) { const b = this.band(pieceOf(z)), i = Math.round(z * 2) - b.i0; return [b.sx[i], b.sw[i]]; }
  // how far the stream's middle is, and its half width there
  stream(x, z) { const b = this.band(pieceOf(z)), near = Math.round(z * 2) - b.i0; if (Math.abs(x - b.sx[near]) > 55) return [60, 1.8]; let best = 1e9, bi = 0; const zz = z * 2 - b.i0;
    for (let i = near - 40; i <= near + 40; i += 2) { const dx = x - b.sx[i], dz = (zz - i) / 2, d = dx * dx + dz * dz; if (d < best) { best = d; bi = i; } } return [Math.sqrt(best), b.sw[bi]]; }

  // ---- masts and camps. campAt(z): metres to the middle of the nearest camp; level(z): where the ground is made even for one, and how high it may be there
  campAt(z) { if (this.run) return 1e6; const D = LEG * STAGE * L, c = Math.max(0, Math.round((-z - L / 2) / D)); return z + c * D + L / 2; }
  level(z) { const d = this.campAt(z); if (Math.abs(d) > CAMP.flat[1]) return null; const cz = z - d; return this.get('level', pieceOf(cz), () => { const x = this.bed0(0, cz), { n2 } = this.nz, M = this.mood(cz); return { x, z: cz, y: Math.min(1.1, Math.max(0.5, hills(n2, x, cz, M.relief))), k: pieceOf(cz) }; }); }
  bed0(s, z) { return this.bow(z) + this.off(s, z); }          // where a way runs, from above
  // how far beside the stream (without its wiggles). In a gorge the easy way keeps to the water and the harder one runs along the rim; among the figs and by the fallen giant it stays on dry land, in a clearing near the water
  off(s, z, M = this.mood(z)) { const W = this.ways[s], a = W.sway, o = W.at + a[0] * this.nz.n2(z / a[1], 71 + s * 5), g = sat(M.gorge / 17); return s ? o + 7 * g : lerp(lerp(lerp(o, o * 0.3, g), -10.5 + 0.35 * (o - W.at), Math.max(M.figs, M.fallen)), -1 + 0.4 * (o - W.at), M.clear); }
  gapless(k) { const near = this.wins(k, 1).filter(w => w.route === 0); return z => near.reduce((d, w) => Math.min(d, Math.abs(w.z - z)), 99); }          // metres along the river to the nearest gap of the easy way
  // the giant a mast hangs on, planted for it like those of the gaps: beside the easy way, on dry land, away from gaps and from the harder way. mast: the point of the easy way it stands beside. null: there is no room for one
  mastTree(k) { return this.get('mast', k, () => {
    if (this.run || k < 0 || k % LEG || !(k / LEG % STAGE)) return null; const r = rng(this.seed, 'mast:' + k), R = r.in(0.62, 0.85), clear = this.gapless(k), hosts = [k - 1, k, k + 1].flatMap(j => this.slots(j).flatMap(([s, i]) => this.slot(s, i).trees)), other = this.way(1, k), off = R * 1.35 + 3.3; let b = null;
    for (let i = 5; i < NP - 5; i++) for (const side of [-1, 1]) { const [x, y, z] = this.point(0, k * NP + i), t = this.along(0, k * NP + i), l = Math.hypot(t[0], t[2]), X = x - t[2] / l * side * off, Z = z + t[0] / l * side * off, [d, w] = this.stream(X, Z), dry = d - w - R - 1.3, g = clear(z); if (dry < 0 || g < 8 || other.some(p => Math.hypot(p[0] - X, p[2] - Z) < R * 1.3 + 2.4) || hosts.some(h => Math.hypot(h.px - X, h.pz - Z) < (h.kind === 'giant' ? 9 : 4))) continue;
      const q = Math.max(0, 15 - g) * 0.5 + Math.max(0, y - 14) * 0.3 + r() * 0.5; if (!b || q < b.q) b = { q, i, X, Z }; }
    if (!b) return null; const t = new Tree(r, this.nz, 'giant', b.X, b.Z, R, r.in(31, 35) + R * 5.5, { crown: 10.6 + R * 3.4 + r.in(0, 2.4), lx: 0, lz: 0 }); return Object.assign(t, { px: b.X, pz: b.Z, near: true, r, key: 'mast' + k, mast: b.i }); }); }
  // the mast of piece k, or its camp, or null. p: the lamp; out: which way it hangs over from its trunk, towards the easy way; foot: where it is fixed; top: the aerial; cable: up the trunk; pole: it has no tree, so it stands on a pole at foot
  post(k) { return this.get('post', k, () => {
    if (this.run || k < 0 || k % LEG) return null; const m = k / LEG, P = this.line(0, k), camp = !(m % STAGE), at = i => this.along(0, k * NP + i);
    if (camp) { const [x, y, z] = P[NP / 2 + 1], t = at(NP / 2), l = Math.hypot(t[0], t[2]), f = [t[0] / l, t[2] / l], h = e => this.height(x - f[1] * e * 4, z + f[0] * e * 4), side = Math.abs(h(1) - this.waterY) > Math.abs(h(-1) - this.waterY) ? 1 : -1, d = Math.min(y - CAMP.drop, this.level(z).y + CAMP.over);          // f: up the river. side: 1, its things stand to the right of it, where there is more land
      const q = [x - f[1] * side * 3.1 + f[0] * 1.5, z + f[0] * side * 3.1 + f[1] * 1.5]; return { k, m, camp, pole: true, p: [q[0], d + 3.1, q[1]], out: [f[1] * side, -f[0] * side], foot: [q[0], d, q[1]], top: [q[0], d + 34, q[1]], R: 0.05, cable: [], pad: { p: [x, d, z], f, side } }; }
    const t = this.mastTree(k); if (t) { const [x, y, z] = P[t.mast + 1], up = y + 0.5 - t.y0, [ax, az] = t.axis(up), l = Math.hypot(x - ax, z - az), dx = (x - ax) / l, dz = (z - az) / l, a = Math.atan2(dz, dx), r = t.surf(up, a), e = r + 0.62, cable = []; for (let y = up + 0.1; y < Math.min(up + 16, t.H * 0.72); y += 0.8) { const o = t.axis(y), g = a + 0.35, s = t.surf(y, g) + 0.012; cable.push([o[0] + Math.cos(g) * s, t.y0 + y, o[1] + Math.sin(g) * s]); }
      return { k, m, camp, pole: false, p: [ax + dx * e, t.y0 + up, az + dz * e], out: [dx, dz], foot: [ax + dx * r, t.y0 + up, az + dz * r], top: [t.axis(t.H)[0], t.y0 + t.H + 3, t.axis(t.H)[1]], R: r, cable, pad: null }; }
    const all = this.trees(k), clear = this.gapless(k); let b = null; for (let q = 0; q < 2 * (NP - 8); q++) { const i = 4 + (NP / 2 + (q >> 2) * (q & 2 ? 1 : -1) + NP) % (NP - 8), s = q & 1 ? 1 : -1, [x, y, z] = P[i + 1], t = at(i), l = Math.hypot(t[0], t[2]), nx = -t[2] / l * s, nz = t[0] / l * s, X = x + nx * 3.2, Z = z + nz * 3.2; b = [X, y, Z, nx, nz]; if (clear(z) > 9 && !all.some(t => Math.hypot(t.x - X, t.z - Z) < t.R * 1.6 + 1)) break; }          // no tree in reach
    const [x, y, z, nx, nz] = b; return { k, m, camp, pole: true, p: [x, y + 0.5, z], out: [-nx, -nz], foot: [x, this.height(x, z) - 0.2, z], top: [x, y + 30, z], R: 0.05, cable: [], pad: null }; }); }

  // ---- the ground. Bare, from the formula alone (mid and mood of that z may be handed in)
  raw(x, z, mid = this.mid(z), M = this.mood(z)) { const d = Math.abs(x - mid), [e, w] = this.stream(x, z), h = carve(this.nz.n2, x, z, this.open(x, z, d, M), e, w, d > 80) + this.rock(x, z, e, w, M) - 0.75 * M.flood * (1 - smooth(w, w + 15, e)), c = this.level(z); if (!c) return h; const q = 1 - smooth(...CAMP.flat, Math.hypot(x - c.x, z - c.z)); return q > 0 && h > c.y ? lerp(h, c.y, q) : h; }          // the valley's sides rise
  bare(x, z) { const M = this.mood(z); return this.open(x, z, Math.abs(x - this.mid(z)), M) + (M.gorge ? this.rock(x, z, Math.abs(x - this.bow(z)), 1.8 * M.stream, M) : 0); }          // the same without the stream, which is quick wherever one asks (the video link: js/journey/link.js)
  // the land before the stream is cut into it, d metres from the middle line. A flooded wood lies below the water but for a few humps, its shores where the valley's sides begin
  open(x, z, d, M) { const h = hills(this.nz.n2, x, z, M.relief) + M.wall * smooth(M.wallAt, M.wallAt + 50, d); return M.flood ? lerp(h, h * 0.62 - 3.5, M.flood) : h; }
  // the walls of a gorge, e metres from the stream's middle, which is w wide to each side: a first cliff, a ledge that comes and goes, a second one, and the rim. They stand back where the easy way comes near
  rock(x, z, e, w, M) {
    if (!M.gorge) return 0; const n = this.nz.n2, o = this.off(0, z, M), foot = Math.max(w + 4.4 + 1.6 * n(x / 27, z / 27 + 4) + 1.1 * n(x / 9.5 + 3, z / 9.5) + 0.55 * n(x / 3.9, z / 3.9 + 6), (x > this.bow(z)) === (o > 0) ? Math.abs(o) + 3.4 : 0), q = e - foot; if (q <= 0) return 0;
    const step = 0.5 + 0.12 * n(x / 40, z / 40 + 11), ledge = 1.2 + 2.6 * sat(0.5 + 0.9 * n(z / 17, 5 + (x > this.mid(z) ? 9 : 0)));          // how high the first cliff goes; how wide the ledge is
    const y = M.gorge * (1 + 0.13 * n(x / 33 + 9, z / 33)) * (step * smooth(0, 2.7, q) + (1 - step) * smooth(2.4 + ledge, 5.6 + ledge, q)); return y + 0.3 * sat(y / 3) * (1 - smooth(5 + ledge, 8 + ledge, q)) * Math.sin(y * 2.7 + 3 * n(x / 15, z / 15 + 2)); }          // (the sine: beds in the stone)
  // is this on the face of a wall? there no tree finds a hold
  cliff(x, z) { const M = this.mood(z); if (M.gorge < 1) return false; const f = (x, z) => { const [e, w] = this.stream(x, z); return this.rock(x, z, e, w, M); }, a = f(x - 0.8, z) - f(x + 0.8, z), b = f(x, z - 0.8) - f(x, z + 0.8); return a * a + b * b > 1.7; }
  // the open middle of a clearing, e metres wider or narrower
  glade(x, z, e = 0) { const p = stretch(this.seed, -z); return !!p && p.name === 'clearing' && Math.hypot(x - this.bed0(0, z) - 3, (z + p.mid) * 0.52) < 29 + e; }
  // the ground of a piece, a point every half metre, its first corner on a multiple of 2 m. The rows on its borders are worked out by both neighbours and come out the same: earth pushed up by the giants is always added in the same order
  land(k) { return this.get('land', k, () => {
    const B = this.heaps(k), z0 = -(k + 1) * L, m = L / STEP + 1; let lo = 1e9, hi = -1e9; for (let z = z0; z <= z0 + L; z += 2) { const c = this.mid(z); lo = Math.min(lo, c); hi = Math.max(hi, c); }
    const x0 = Math.floor((lo - WIDE - 6) / 2) * 2, n = (Math.ceil((hi + WIDE + 6) / 2) * 2 - x0) / STEP + 1, g = { k, x0, z0, n, m, h: new Float32Array(n * m) };
    for (let j = 0, o = 0; j < m; j++) { const z = z0 + j * STEP, c = this.mid(z), M = this.mood(z); for (let i = 0; i < n; i++, o++) g.h[o] = this.raw(x0 + i * STEP, z, c, M); }
    for (const b of B) heap(g, b); return g; }); }
  heaps(k) { return this.get('heaps', k, () => this.round('giants', k).slice().sort((a, b) => a.key < b.key ? -1 : 1).flatMap(t => t.bumps)); }
  // the same height for one point of the lattice (x = i / 2, z = j / 2) without the grid: past its sides, or where no piece stands
  lone(i, j) {
    const x = i * STEP, z = j * STEP; let h = Math.fround(this.raw(x, z)); const at = v => Math.round(v / STEP);
    for (const b of this.heaps(pieceOf(z))) { const R = b[2] * SPREAD; if (j < at(Math.min(b[1], b[5]) - R) || j > at(Math.max(b[1], b[5]) + R) || i < at(Math.min(b[0], b[4]) - R) || i > at(Math.max(b[0], b[4]) + R)) continue; h = Math.fround(h + rise(b, x - b[0], z - b[1])); } return h;
  }
  height = (x, z) => { const k = pieceOf(z); if (k !== this.lk) { this.lk = k; this.lg = this.land(k); } return over(this.lg, x, z); };
  slope(x, z, e = 0.6) { const h = this.height, a = (h(x - e, z) - h(x + e, z)) / (2 * e), b = (h(x, z - e) - h(x, z + e)) / (2 * e), l = Math.sqrt(a * a + 1 + b * b); return [a / l, 1 / l, b / l]; }
  // what lies on it. Past the border the neighbours' ground is asked, past the sides the formula
  cover(k) { return this.get('cover', k, () => {
    const T = this.round('trees', k).filter(t => t.kind !== 'pole').map(t => [t.x, t.z, t.R]), g = this.land(k), A = this.land(k - 1), B = this.land(k + 1);          // k + 1 lies on the side of smaller z
    const beyond = (i, j) => { const P = j < 0 ? B : j >= g.m ? A : g, q = i + (g.x0 - P.x0) / STEP; return q < 0 || q >= P.n ? this.lone(g.x0 / STEP + i, g.z0 / STEP + j) : P.h[(j < 0 ? j + P.m - 1 : j >= g.m ? j - g.m + 1 : j) * P.n + q]; };
    return { k, mix: litter(g, T, this.nz.n2, beyond) }; }); }

  // ---- the ways. The ground under one, a row of points for a piece: [x, height of whatever is there, water or earth]
  bed(s, k) { return this.get('bed' + s, k, () => { const x = new Float64Array(NP), y = new Float64Array(NP); for (let i = 0; i < NP; i++) { const z = -(k * NP + i) * S; x[i] = this.bed0(s, z); y[i] = Math.max(this.waterY, this.raw(x[i], z)); } return { x, y }; }); }
  // The line itself, points -1 .. NP of a piece. Its height: the highest ground within `calm` metres ahead and behind, that evened out over the same distance (so it is over a rise before it comes, and never bends hard), `over` metres on top, and a slow climb now and then
  line(s, k) { return this.get('line' + s, k, () => {
    const W = this.ways[s], w = Math.round(W.calm / S), n = NP + 2 + 4 * w, X = new Float64Array(n), Y = new Float64Array(n), out = [], [tall, long, often] = W.tall;
    for (let i = 0; i < n; i++) { const j = k * NP - 1 - 2 * w + i, q = Math.floor(j / NP), b = this.bed(s, q); X[i] = b.x[j - q * NP]; Y[i] = b.y[j - q * NP]; const z = -j * S, c = s ? null : this.level(z); if (c && Math.abs(z - c.z) < 3) Y[i] = Math.max(Y[i], c.y + CAMP.over + CAMP.drop - W.over); }      // over a camp it is high enough for the deck to stand clear of the ground
    const top = Y.map((_, i) => { let m = -1e9; for (let a = Math.max(0, i - w); a <= Math.min(n - 1, i + w); a++) m = Math.max(m, Y[a]); return m; }), bell = Array.from({ length: 2 * w + 1 }, (_, i) => (1 + Math.cos(Math.PI * (i - w) / (w + 1))) / (2 * w + 2));
    for (let i = 0; i < NP + 2; i++) { const z = -(k * NP - 1 + i) * S, u = sat(often + this.nz.n2(z / long, 21 + s * 7)) * this.mood(z).tall ** 0.5 * (s ? 1 : smooth(...CAMP.calm, Math.abs(this.campAt(z)))); let y = 0; for (let a = 0; a <= 2 * w; a++) y += bell[a] * top[i + w + a]; out.push([X[i + 2 * w], y + W.over + tall * u * u, z]); } return out; }); }
  point(s, j) { const k = Math.floor(j / NP); return this.line(s, k)[j - k * NP + 1]; }
  along(s, j) { const k = Math.floor(j / NP), l = this.line(s, k), i = j - k * NP + 1, a = l[i - 1], b = l[i + 1]; return unit(b[0] - a[0], b[1] - a[1], b[2] - a[2]); }
  way(s, k) { return this.line(s, k).slice(1, NP + 1); }
  // metres to the nearest point of a way, seen from above (right up to about 7 m)
  road = (x, z) => { const j = Math.round(-z / S); let b = 1e9; for (let s = 0; s < this.ways.length; s++) for (let i = j - 5; i <= j + 5; i++) { const p = this.point(s, i), d = (p[0] - x) ** 2 + (p[2] - z) ** 2; if (d < b) b = d; } return Math.sqrt(b); };

  // ---- gaps. place(s, i): the i-th of way s, where it hangs, how it is made and how big
  place(s, i) { return this.get('place', s + ':' + i, () => {
    const W = this.ways[s], T = this.plan_, r = rng(this.seed, `w${s}:${i}`), j = Math.round(((i + 0.5) * T.every + T.loose * (2 * r() - 1)) / S), z = -j * S, M = this.mood(z), what = M.much > 0.6 ? M.place.name : '', k = Math.floor(j / NP), p = this.point(s, j), up = p[1] - this.bed(s, k).y[j - k * NP], [sx, sw] = this.at(z), off = p[0] - sx, dry = Math.abs(off) - sw;          // dry: metres from the water's edge
    let make = up < LOW ? r.pick(dry < -0.5 && W.level === 1 ? ['span', 'arch', 'span', 'lean'] : ['arch', 'lean', 'arch', 'fig']) : r.pick(['limb', 'vine', 'fork', 'limb', 'vine']); if (make === 'fig' && dry < 3) make = 'arch'; if (make === 'fork' && dry < 1) make = 'limb';
    if (this.run) make = r.pick(up >= LOW ? T.high : dry < -0.5 && tight(-z) > T.span ? T.wet : T.low); else if (what && MAKES[what]) { const l = MAKES[what][s][up < LOW ? 0 : 1]; if (l) make = r.pick(l); } if (what === 'clearing' && !s && !this.run && Math.abs(z + M.place.mid) < 58) make = 'span'; if (what === 'fallen' && !s && this.middle(i, M.place)) make = 'hollow';
    const q = Math.max(LEAST, tight(-z) - SPARE), [lo, hi] = W.size || [q, q]; let w = r.in(lo, hi) * r.in(1, 1.18), h = r.in(lo, hi) * (make === 'fork' ? 1.25 : r.in(1, 1.15)); if (make === 'fig') { w = W.level === 1 ? 2.7 : 1.7; h = W.level === 1 ? 3.3 : 2.5; } if (make === 'span') { w = 3; h = 2.4; } if (make === 'hollow') w = h = 2.9; if (up < LOW && make !== 'hollow') h = Math.max(lo, Math.min(h, 2 * up - 0.24));
    return { p, j, k, make, up, w, h, r, M, side: Math.abs(off) < sw + 5 ? (off < 0 ? -1 : 1) : r.sign() }; }); }          // its tree stands on the side away from the water
  // is the i-th gap of the easy way the one nearest to the middle of place p
  middle(i, p) { const { every, loose } = this.plan_, at = i => Math.abs(Math.round(((i + 0.5) * every + loose * (2 * rng(this.seed, `w0:${i}`)() - 1)) / S) * S - p.mid), d = at(i); return d < 28 && d < at(i - 1) && d <= at(i + 1); }
  // the gap with the trees it hangs on, which belong to it wherever they stand; or the two doors of a hollow fig
  slot(s, i) { return this.get('slot', s + ':' + i, () => {
    const A = this.place(s, i), { r, k } = A, Y = this.ways[s], t = this.along(s, A.j), q = r.bell() * Y.turn, n0 = unit(t[0] + q * t[2], 0, t[2] - q * t[0]), u0 = unit(-n0[2], 0, n0[0]), n = unit(n0[0], A.make === 'span' ? 0 : Math.max(-0.24, Math.min(0.24, t[1] / Math.hypot(t[0], t[2]))), n0[2]), u = u0, v = [u[1] * n[2] - u[2] * n[1], u[2] * n[0] - u[0] * n[2], u[0] * n[1] - u[1] * n[0]];
    const W = { id: (i * 2 + s) * 2, key: `${s}:${i}`, k, c: A.p.slice(), x: A.p[0], z: A.p[2], up: A.up, n, n0, u, u0, v, a: A.w / 2, b: A.h / 2, make: A.make, level: Y.level, side: A.side, route: s, kind: { arch: 'root', fig: 'root', limb: 'limb', fork: 'fork', vine: 'vine', lean: 'log', span: 'log', hollow: 'log' }[A.make] }, list = []; let fig = null; W.grand = 1 + 0.9 * A.M.fallen + 0.65 * A.M.clear; const stout = 1 + 0.5 * A.M.hall;          // grand, stout: how much bigger the fallen trunks and the standing ones are
    if (A.make === 'hollow') W.hull = HOLLOW, W.path = Array.from({ length: 17 }, (_, i) => this.point(0, A.j - 8 + i));
    if (A.make === 'fig') { fig = { x: W.x, z: W.z, R: Y.level === 1 ? 2.55 : 1.95, H: r.in(11, 13), n, wins: [] }; for (const e of [-1, 1]) { const c = local(W, 0, 0, fig.R * e), V = { ...W, id: W.id + (e + 1) / 2, key: W.key + (e < 0 ? 'a' : 'b'), c, x: c[0], z: c[2], fig, end: e }; fig.wins.push(V); list.push(V); } } else list.push(W);
    const trees = [], add = t => { t.key = `h${W.key}:${trees.length}`; trees.push(t); return t; }, giant = (x, z, R, p) => add(new Tree(r, this.nz, 'giant', x, z, R, r.in(30, 34) + R * 5.5, { crown: 10.6 + R * 3.4 + r.in(0, 2.4), ...p })), mid = (x, z, R, H, p) => add(new Tree(r, this.nz, 'mid', x, z, R, H, { crown: r.in(2.6, 3.4) + R * 4.5, ...p }));
    const beside = (p, y, make) => { const t = make(0, 0), o = t.off(y); t.x = W.x + u[0] * p - o[0]; t.z = W.z + u[2] * p - o[1]; t.at = [p, y]; return t; }, shift = (t, p) => { t.x += u[0] * p; t.z += u[2] * p; t.at[0] = p; }, g = W.side;          // p: metres to the right of the gap, y: how high up the trunk that is meant
    if (W.make === 'arch') { const R = r.in(0.75, 1.1) * stout; W.host = beside(g * (W.a + R * 1.35 + 0.35), W.up, (x, z) => giant(x, z, R)); }
    else if (W.make === 'limb') { const R = r.in(0.6, 0.95) * stout; W.host = beside(0, W.up, (x, z) => giant(x, z, R)); shift(W.host, g * (W.a + W.host.rad(W.up) * 1.08 + r.in(0.1, 0.35))); }
    else if (W.make === 'fork') { const R = r.in(0.27, 0.36) + W.up * 0.012 + W.a * 0.05; W.host = beside(g * W.a * 0.26, W.up - W.b, (x, z) => mid(x, z, R, W.up + r.in(9, 12), { fork: W, amp: 0.25 })); }
    else if (W.make === 'vine') { const big = r() < 0.5; W.posts = [-1, 1].map(e => { const R = (e === g) === big ? r.in(0.55, 0.8) : r.in(0.2, 0.3), t = beside(0, W.up, (x, z) => R > 0.5 ? giant(x, z, R) : mid(x, z, R, Math.max(W.up + 7, r.in(15, 21)))); shift(t, e * (W.a + t.rad(W.up) + r.in(0.35, 0.95))); return t; }); }
    else if (W.make === 'lean') { const R = r.in(0.5, 0.75) * stout; W.host = beside(g * (W.a + R * 1.25 + 0.25), W.up + 2, (x, z) => giant(x, z, R, { fins: 5, low: 0.55 })); }
    else if (fig) fig.tree = giant(fig.x, fig.z, 1.0, { crown: 10.5, H: 34, fig, amp: 0.2, lx: 0, lz: 0 });
    for (const t of trees) { t.px = t.x; t.pz = t.z; t.near = true; t.r = r; } return { k, list, trees, fig }; }); }
  // [way, number] of the gaps in piece k
  slots(k) { return this.get('slots', k, () => { const out = [], { every, first = -1e9 } = this.plan_; this.ways.forEach((_, s) => { for (let i = Math.floor(k * L / every) - 1, e = Math.ceil((k + 1) * L / every); i <= e; i++) { const { k: j, p } = this.place(s, i); if (j === k && -p[2] > first && (Math.abs(this.campAt(p[2])) > CAMP.free || s && Math.abs(p[0] - this.bed0(0, p[2])) > CAMP.free)) out.push([s, i]); } }); return out; }); }
  wins(k, wide = 0) { return this.get('wins' + wide, k, () => { const o = []; for (let j = k - wide; j <= k + wide; j++) for (const [s, i] of this.slots(j)) o.push(...this.slot(s, i).list); return o; }); }
  // where one looks at the i-th gap of the easy way from: straight lines to it, [x0, y0, z0, x1, y1, z1]
  peeps(i) { return this.get('peeps', 'p' + i, () => { const { p, j, k } = this.place(0, i), l = this.plan_.sight.map(d => [...this.point(0, j - Math.round(d / S)), ...p]); l.k = k; return l; }); }
  ahead(z0, z1) { const out = [], { every, sight } = this.plan_; for (let i = Math.floor(-z1 / every) - 1, e = Math.ceil((sight[0] - z0) / every); i <= e; i++) out.push(...this.peeps(i)); return out; }          // those that pass between z0 and z1

  // ---- a tree stands where it may, unless one with a higher number stands too near. Asked of any tree at any time the answer is the same, however far the question has to travel
  cand(layer, i, j) { return this.get(layer.name, i + ',' + j, () => { const r = rng(this.seed, layer.name + i + ',' + j), x = (i + r()) * layer.cell, z = (j + r()) * layer.cell, c = { x, z, pri: r(), k: pieceOf(z), ok: undefined, t: null, gap: layer.gap }; if (this.side(x, z) > WIDE - 1.5 || r() > layer.share * this.mood(z)[layer.much]) c.ok = false; else { c.t = layer.make(r, x, z, c); if (!c.t) c.ok = false; } return c; }); }
  stands(layer, c) {
    if (c.ok !== undefined) return c.ok; if (!layer.may(c)) return c.ok = false; const m = Math.ceil(c.gap / layer.cell), i0 = Math.floor(c.x / layer.cell), j0 = Math.floor(c.z / layer.cell);
    for (let j = j0 - m; j <= j0 + m; j++) for (let i = i0 - m; i <= i0 + m; i++) { const q = this.cand(layer, i, j); if (q !== c && q.ok !== false && q.pri > c.pri && (q.x - c.x) ** 2 + (q.z - c.z) ** 2 < c.gap * c.gap && this.stands(layer, q)) return c.ok = false; } return c.ok = true;
  }
  lay(layer, k) { return this.get('all ' + layer.name, k, () => { const z0 = -(k + 1) * L, z1 = -k * L, out = [], g = layer.cell; let lo = 1e9, hi = -1e9; for (let z = z0; z <= z1; z += 5) { const c = this.mid(z); lo = Math.min(lo, c); hi = Math.max(hi, c); }
    for (let j = Math.floor(z0 / g); j * g < z1; j++) for (let i = Math.floor((lo - WIDE) / g); i * g < hi + WIDE; i++) { const c = this.cand(layer, i, j); if (c.k === k && this.stands(layer, c)) { c.t.key = layer.name + i + ',' + j; out.push(c.t); } } return out; }); }
  camping(x, z, e = 0) { const d = this.campAt(z); return Math.abs(d) < CAMP.trees + e && Math.hypot(x - this.bed0(0, z - d), d) < CAMP.trees + e; }          // is this on a camp's ground
  hosts(k) { return this.get('hosts', k, () => { const t = this.mastTree(k); return this.slots(k).flatMap(([s, i]) => this.slot(s, i).trees).concat(t || []); }); }
  tree(kind, r, x, z, R, H, p) { const t = new Tree(r, this.nz, kind, x, z, R, H, p); t.near = this.near(x, z); t.r = r; t.px = x; t.pz = z; return t; }
  GIANT = { name: 'g', much: 'giants', ...GIANT, make: (r, x, z, c) => { const far = !this.near(x, z), R = (Math.pow(r(), 1.5) * 0.62 + (far ? 0.7 : 0.52)) * this.mood(z).big; if (far) c.gap = GIANT.gapFar; else if (this.mood(z).hall > 0.5) c.gap = 16; if (!far && r.fig === undefined && this.mood(z).figs > 0.5 && hash(Math.round(x * 8), Math.round(z * 8), this.seed)() < 0.68) return this.tree('giant', r, x, z, 1, 34, { crown: 10.5, amp: 0.2, lx: 0, lz: 0, fig: { x, z, R: r.in(1.8, 2.7), H: r.in(10, 17), n: [0, 0, 1], wins: [], plain: true } }); return this.tree('giant', r, x, z, R, r.in(30, 34) + R * 5.5, { crown: 10.6 + R * 3.4 + r.in(0, 2.4), ...(far ? { crown: r.in(14, 17) } : {}) }); },
    may: c => { const t = c.t, girth = t.fig ? t.fig.R * 1.05 : t.R; if (this.camping(c.x, c.z, 2) || this.glade(c.x, c.z, t.R * 1.5 + 2) || this.cliff(c.x, c.z)) return false; for (const h of this.round('hosts', c.k)) if (Math.hypot(h.px - c.x, h.pz - c.z) < (h.kind === 'giant' ? c.gap : 5)) return false; const [d, w] = this.stream(c.x, c.z); return d >= w + girth + 1.2 && this.road(c.x, c.z) >= girth * 1.3 + 2.3 && this.ahead(c.z - 2, c.z + 2).every(l => beside(l, c.x, c.z) > girth * 1.3 + PEEP + 0.4); } };
  // the giants of a piece with their buttresses, and the earth those push up
  giants(k) { return this.get('giants', k, () => { const all = [...this.hosts(k).filter(t => t.kind === 'giant'), ...this.lay(this.GIANT, k)], near = this.wins(k, 1); for (const t of all) { t.finList = fins(t.r, t, this.road, near); t.bumps = [[t.x, t.z, t.R * 1.7 + 0.5, 0.35 + 0.25 * t.R, t.x, t.z]];
    for (const f of t.finList) { const c = Math.cos(f.a), s = Math.sin(f.a), x1 = t.x + c * f.L * 1.25, z1 = t.z + s * f.L * 1.25; if (!near.some(W => W.up < 3.5 && Math.hypot(W.x - x1, W.z - z1) < 3.4)) t.bumps.push([t.x + c * t.R, t.z + s * t.R, 0.75, 0.24 + 0.03 * f.L, x1, z1]); } } return all; }); }

  // ---- now that the ground is known: the trees a gap hangs on move a little, so that each is where it is needed at the height of the gap
  gap(s, i) { return this.get('gap', s + ':' + i, () => { const G = this.slot(s, i), h = this.height; this.giants(G.k);          // first: buttresses and earth come from where the trees stood before they moved, and the ground asked below may be remembered from an earlier time
    for (const W of G.list) for (const t of W.posts || (W.host ? [W.host] : [])) { t.y0 = h(t.x, t.z); const o = t.off((W.make === 'fork' ? W.c[1] - W.b : W.c[1]) - t.y0); t.x = W.x + W.u[0] * t.at[0] - o[0]; t.z = W.z + W.u[2] * t.at[0] - o[1]; t.y0 = h(t.x, t.z); t.H = Math.max(t.H, W.c[1] - t.y0 + 9); if (t.kind === 'mid') t.hb = Math.max(t.hb, W.c[1] - t.y0 + W.b + 2.2); }
    if (G.fig) G.fig.tree.y0 = h(G.fig.x, G.fig.z); return G; }); }
  // the air the ways need over a piece
  keep(k) { return this.get('keep', k, () => {
    const z0 = -(k + 1) * L, z1 = -k * L, wins = this.wins(k, 1), least = this.run ? 0.6 : 0, half = w => Math.max(least, Math.min(w.a, w.b)); let lo = 1e9, hi = -1e9; for (let z = z0; z <= z1; z += 5) { const c = this.mid(z); lo = Math.min(lo, c); hi = Math.max(hi, c); } const K = new Keep([Math.floor(lo) - 58, -3, z0], [Math.ceil(hi) - Math.floor(lo) + 117, 40, L + 1]);
    const put = (x, y, z, r) => { if (z > z0 - r - 4.6 && z < z1 + r + 4.6) K.add(x, y, z, r); }, tube = (a, b, r) => { const m = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (this.run ? 0.5 : 0.7)); for (let j = 0; j < m; j++) { const t = j / m, p = [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; put(...p, r(p)); } };
    this.ways.forEach((Y, s) => { const near = wins.filter(w => w.route === s), wide = p => { let r = Y.room; for (const w of near) { const d = Math.hypot(p[0] - w.c[0], p[1] - w.c[1], p[2] - w.c[2]); if (d < 7) r = Math.min(r, lerp(half(w), Y.room, smooth(1.2, 7, d))); } return r; }; for (let j = k * NP - 5; j < (k + 1) * NP + 5; j++) tube(this.point(s, j), this.point(s, j + 1), wide); });
    for (const w of wins) for (const d of [-4, -2.8, -1.6, -0.6, 0.6, 1.6, 2.8, 4]) { const m = half(w), e = Math.max(w.a, w.b) - m, q = 1 - 0.12 * Math.abs(d); put(...local(w, 0, 0, d), m); if (e > 0.1) for (const s of [-1, 1]) put(...(w.a > w.b ? local(w, s * e * q, 0, d) : local(w, 0, s * e * q, d)), m * 0.97); }
    for (const w of wins) if (w.path) for (let i = 1; i < w.path.length; i++) tube(w.path[i - 1], w.path[i], () => HOLLOW.out - 0.05);          // where the hollow trunk lies
    for (const l of this.ahead(z0, z1)) tube(l.slice(0, 3), l.slice(3), () => PEEP);
    const c = this.campAt((z0 + z1) / 2); if (Math.abs(c) < L) { const z = (z0 + z1) / 2 - c, q = pieceOf(z), [x, y] = this.point(0, q * NP + NP / 2); for (let h = -1.5; h < 14; h += 2) put(x, y + h, z, 3.4); }          // the air over a camp's deck
    return K; }); }

  // ---- middle trees and poles
  small(c, T, giantGap, midGap) { for (const t of T) { const D = (t.x - c.x) ** 2 + (t.z - c.z) ** 2, g = t.kind === 'giant' ? (t.fig ? t.fig.R : t.R * 1.5) + giantGap : midGap; if (D < g * g) return false; } const [d, w] = this.stream(c.x, c.z); if (d < w + 0.7 || this.camping(c.x, c.z) || this.glade(c.x, c.z) || this.cliff(c.x, c.z)) return false; for (const W of this.wins(c.k, 1)) if (W.fig && Math.hypot(W.fig.x - c.x, W.fig.z - c.z) < W.fig.R + 3) return false; const t = c.t; t.y0 = this.height(c.x, c.z); if (t.near) for (let y = 0; ; y = Math.min(t.H, y + 1.5)) { const a = t.axis(y); if (this.air.d(a[0], t.y0 + y, a[1]) < t.rad(y) + 0.3) return false; if (y >= t.H) break; } return true; }
  big(k) { return this.get('big', k, () => { for (const [s, i] of this.slots(k)) this.gap(s, i); const G = this.lay(this.GIANT, k), m = this.mastTree(k); if (m) m.y0 = this.height(m.x, m.z); for (const t of G) t.y0 = this.height(t.x, t.z); const l = [...this.hosts(k), ...G]; for (const t of l) crownOf(t); return l; }); }
  thin = (r, x, z) => this.nz.n2(x / 19 + 40, z / 19) >= r.in(-0.75, 0.25) || this.side(x, z) > REACH || this.mood(z).thick > 0.5;          // here and there the small ones leave a glade
  MIDA = { name: 'm', much: 'mids', ...MIDA, make: (r, x, z) => { if (!this.thin(r, x, z)) return null; const R = r.in(0.2, 0.36); return this.tree('mid', r, x, z, R, 13 + R * 32 + r.in(-1.5, 2.5), { crown: r.in(2.6, 3.6) + R * 6.5 }); }, may: c => { const T = this.round('big', c.k); return !T.some(t => t.kind === 'giant' && Math.hypot(t.x - c.x, t.z - c.z) < t.crown0 * 0.85) && this.small(c, T, 1.7, 5.5); } };
  MIDB = { name: 'n', much: 'mids', ...MIDB, make: (r, x, z) => { if (!this.thin(r, x, z)) return null; const R = Math.pow(r(), 1.4) * 0.22 + 0.08; return this.tree('mid', r, x, z, R, 8 + R * 34 + r.in(-1.5, 2.5), { crown: r.in(1.9, 2.8) + R * 5.5 }); }, may: c => this.small(c, this.round('big', c.k), 1.7, 3.1) && this.small(c, this.round('midsA', c.k), 1.7, 3.1) };
  POLE = { name: 'p', much: 'poles', ...POLE, make: (r, x, z) => { if (!this.thin(r, x, z)) return null; const R = r() < 0.55 ? r.in(0.009, 0.02) : r.in(0.018, 0.062); return this.tree('pole', r, x, z, R, 1.1 + R * 105 + r.in(-0.5, 1.2), { crown: r.in(0.6, 1.1) + R * 8, amp: r.in(0.1, 0.5), per: r.in(1.1, 2.4), lx: r.bell() * 0.16, lz: r.bell() * 0.16 }); }, may: c => this.small(c, this.round('big', c.k), 0.6, 1.3) && this.small(c, this.round('midsA', c.k), 0.6, 1.3) && this.small(c, this.round('midsB', c.k), 0.6, 1.3) };
  // a thicket has more of both: young stems close together
  MIDC = { name: 'y', much: 'thick', ...MIDC, make: (r, x, z) => { if (this.side(x, z) > REACH) return null; const R = Math.pow(r(), 1.6) * 0.12 + 0.055; return this.tree('mid', r, x, z, R, 8.5 + R * 45 + r.in(-1.5, 2.5), { crown: r.in(1.3, 2) + R * 5 }); }, may: c => this.small(c, this.round('big', c.k), 1.2, 1.7) && this.small(c, this.round('midsA', c.k), 1.2, 1.7) && this.small(c, this.round('midsB', c.k), 1.2, 1.7) };
  POLC = { name: 'q', much: 'thick', ...POLC, make: (r, x, z) => { if (this.side(x, z) > REACH - 8) return null; const R = r.in(0.014, 0.055); return this.tree('pole', r, x, z, R, 2.5 + R * 110 + r.in(-0.5, 1.2), { leafy: true, crown: r.in(0.6, 1.1) + R * 8, amp: r.in(0.1, 0.5), per: r.in(1.1, 2.4), lx: r.bell() * 0.2, lz: r.bell() * 0.2 }); }, may: c => this.small(c, this.round('big', c.k), 0.6, 1) && ['midsA', 'midsB', 'midsC'].every(l => this.small(c, this.round(l, c.k), 0.6, 1)) };
  thick(k) { return [0, 0.25, 0.5, 0.75, 1].some(e => this.mood(-(k + e) * L).thick > 0); }
  midsA(k) { return this.lay(this.MIDA, k); } midsB(k) { return this.lay(this.MIDB, k); } midsC(k) { return this.thick(k) ? this.lay(this.MIDC, k) : []; }
  trees(k) { return this.get('trees', k, () => { const l = [...this.big(k), ...this.midsA(k), ...this.midsB(k), ...this.midsC(k), ...this.lay(this.POLE, k), ...(this.thick(k) ? this.lay(this.POLC, k) : [])]; for (const t of l) crownOf(t); return l; }); }

  // ---- where the sun shall come down: behind the gaps of the easy way and half of the others, and here and there along both. Only trunks are asked whether they stand in its way
  spots(k) { return this.get('spots', k, () => { const r = rng(this.seed, 'shafts:' + k), T = this.round('big', k).concat(this.round('midsA', k)), out = [], [sx, sy, sz] = SUN, hl = sx * sx + sz * sz, z0 = -(k + 1) * L, z1 = -k * L;
    const free = (x, y, z) => T.every(t => { const s = ((t.x - x) * sx + (t.z - z) * sz) / hl; if (s < 0 || y + s * sy > t.y0 + t.H * 0.8) return true; return Math.hypot(x + s * sx - t.x, z + s * sz - t.z) > t.rad(Math.max(0, y + s * sy - t.y0)) + 0.1; }), spot = (x, y, z, R) => { let p = [x, y, z]; for (let i = 0; i < 14; i++) { const a = r() * 6.283, e = i ? 0.4 + i * 0.2 : 0, q = [x + Math.cos(a) * e, y, z + Math.sin(a) * e]; if (free(...q)) { p = q; break; } } out.push([...p, R]); };
    for (const W of this.wins(k)) if (W.fig ? W.end > 0 : W.level === 1 || r() < 0.5) spot(...local(W, r.bell() * 0.8, 0, r.in(1.5, 5)), r.in(0.8, 1.9)); for (let s = 0; s < this.ways.length; s++) { const P = this.way(s, k); for (let i = 9; i < P.length; i += 20) spot(P[i][0] + r.bell() * 2, P[i][1], P[i][2] + r.bell() * 2, r.in(0.9, 2.4)); }
    const c = this.post(k); if (c && c.camp) out.push([...c.pad.p, 5]);
    for (const W of this.wins(k)) if (W.path) for (const d of [-5, -2, 2, 5]) out.push([...local(W, 0, 0, d), 2]); for (const e of [-34, 0, 34]) { const p = stretch(this.seed, (k + 0.5) * L), z = p && e - p.mid; if (p && p.name === 'clearing' && pieceOf(z) === k) { const x = this.bed0(0, z) + 3; out.push([x, this.height(x, z), z, e ? 24 : 30]); } }
    const open = this.mood((z0 + z1) / 2).open; if (open > 0) { const z = r.in(z0, z1), x = this.mid(z) + r.in(-20, 20); out.push([x, this.height(x, z), z, 5 + 16 * open]); }          // a tree fell here not long ago: a clearing
    return out; }); }
  // everything of a piece that others may ask about
  plan(k) { return this.get('planned', k, () => { for (const j of [k - 1, k, k + 1]) { this.trees(j); this.keep(j); this.spots(j); } this.cover(k); return { k }; }); }
}
// the height at (x, z) between the four points of a patch of ground around it. Past its rim the last points hold
export function over(g, x, z) { const { n, m, h } = g; let u = (x - g.x0) / STEP, v = (z - g.z0) / STEP; u = u < 0 ? 0 : u > n - 1 ? n - 1 : u; v = v < 0 ? 0 : v > m - 1 ? m - 1 : v; const i = Math.min(u | 0, n - 2), j = Math.min(v | 0, m - 2), a = u - i, b = v - j, o = j * n + i; return (h[o] * (1 - a) + h[o + 1] * a) * (1 - b) + (h[o + n] * (1 - a) + h[o + n + 1] * a) * b; }
// metres from (x, z) to a straight line of sight, from above
function beside([x0, , z0, x1, , z1], x, z) { const ex = x1 - x0, ez = z1 - z0, t = sat(((x - x0) * ex + (z - z0) * ez) / (ex * ex + ez * ez)); return Math.hypot(x0 + ex * t - x, z0 + ez * t - z); }
// what neighbours need to know of a crown, fixed before anything grows
function crownOf(t) { if (t.cx0) return; t.top = t.H * (t.kind === 'giant' ? 0.78 : 0.88); t.cx0 = t.axis(t.top); t.crown0 = t.crown; }
