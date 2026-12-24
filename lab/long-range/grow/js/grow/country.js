// The endless land and its plan, piece by piece. You fly towards -z along a winding middle line x = mid(z). Piece k holds z from -(k+1)L to -kL.
// Nothing here depends on the order in which pieces are asked for: every value is worked out from the seed and the place, and kept in a memo until forget().
import { rng, noise, sat, smooth, lerp, unit, TAU } from './num.js';
import { Tree, Keep, fins, local } from './plan.js';
import { hash } from './hash.js';
import { SUN } from '../const.js';

export const L = 60, WIDE = globalThis.GROW_WIDE ?? 120, REACH = globalThis.GROW_REACH ?? 52, STEP = 0.5;          // length of a piece, half its width, how far to the side things are solid and grown in full
const STRANDS = [{ level: 1, room: 1.75, gap: 24, at: -5, sway: 14 }, { level: 2, room: 1.4, gap: 26, at: 25, sway: 9 }], SIZE = { 1: [2.1, 2.6], 2: [1.28, 1.5], 3: [0.88, 1.02] };
export const pieceOf = z => Math.floor(-z / L);

class Strip {          // the routes' air over one piece, on the same 1 m lattice as its neighbours'
  constructor(x0, nx, z0, nz) { this.o = [x0, -3, z0]; this.n = [nx, 40, nz]; this.v = new Float32Array(nx * 40 * nz).fill(5); }
}
Strip.prototype.add = Keep.prototype.add; Strip.prototype.d = Keep.prototype.d;

export class Country {
  constructor(seed, o = {}) { this.seed = seed; this.o = o; this.nz = noise(seed ^ 0x51ab); this.waterY = 0; this.memo = new Map(); this.times = {}; this.lk = null; this.fk = null;
    const me = this; this.air = { d(x, y, z) { const k = pieceOf(z); if (k !== me.fk) { me.fk = k; me.fa = me.keep(k); } return me.fa.d(x, y, z); }, out: Keep.prototype.out }; }
  get(what, k, make) { const m = this.memo; let l = m.get(what); if (!l) m.set(what, l = new Map()); let v = l.get(k); if (v === undefined) l.set(k, v = make()); return v; }
  // what holds things of the pieces beside it goes one piece sooner, so nothing old is ever mixed with something grown again
  forget(k0, k1) { for (const [w, l] of this.memo) { const e = /^(leg|way|ways|flat|around|wins1|keep|round .*)$/.test(w) ? 1 : 0; for (const k of l.keys()) { const q = typeof k === 'number' ? k : l.get(k)?.k; if (q !== undefined && (q < k0 + e || q > k1 - e)) l.delete(k); } } this.lk = this.fk = null; }
  lap(what, f) { const t = performance.now(), v = f(); this.times[what] = (this.times[what] || 0) + performance.now() - t; return v; }

  // ---- the character of the land, drifting with the way flown
  mood(z) { return this.o.fix ? { ...this.drift(z), ...this.o.fix } : this.drift(z); }
  drift(z) { const n = this.nz.n2, w = (l, c, a, b) => a + (b - a) * sat(0.5 + 0.8 * n(z / l, c)); if (this.o.plain) return { wall: 9, wallAt: 50, relief: 1, giants: 1, big: 1, mids: 1, poles: 1, stream: 1, under: 1, vines: 1, open: 0 };
    return { wall: w(420, 11.3, 4, 26), wallAt: w(330, 17.1, 30, 58), relief: w(510, 23.9, 0.5, 1.5), giants: w(380, 31.7, 0.55, 1.2), big: w(600, 37.3, 0.8, 1.3), mids: w(300, 41.9, 0.45, 1.3), poles: w(270, 44.4, 0.4, 1.3), stream: w(450, 47.7, 0.6, 2.4), under: w(260, 53.1, 0.6, 1.25), vines: w(340, 59.7, 0.4, 1.7), open: w(300, 67.9, -1, 0.6) }; }
  mid(z) { const n = this.nz.n2; return 60 * n(z / 260, 1.7) + 20 * n(z / 95, 8.8); }
  side(x, z) { return Math.abs(x - this.mid(z)); }
  near(x, z) { return this.side(x, z) < REACH; }

  // ---- the stream: its middle and half width every half metre, for a piece and 30 m to each side of it
  band(k) { return this.get('band', k, () => { const n2 = this.nz.n2, i0 = Math.round((-(k + 1) * L - 30) * 2), n = (L + 60) * 2 + 1, sx = new Float64Array(n), sw = new Float64Array(n); for (let i = 0; i < n; i++) { const z = (i0 + i) / 2, m = this.mood(z).stream; sx[i] = this.mid(z) + 9 * n2(z / 41, 3.3) + 0.5 * n2(z / 7, 3.3); sw[i] = (1.75 + 0.75 * n2(z / 13, 9.1) + 0.4 * n2(z / 4.1, 5.2)) * m; } return { i0, n, sx, sw }; }); }
  stream(x, z) { const b = this.band(pieceOf(z)), near = Math.round(z * 2) - b.i0; if (Math.abs(x - b.sx[near]) > 55) return [60, 1.8]; let best = 1e9, bi = 0; const zz = z * 2 - b.i0;
    for (let i = near - 40; i <= near + 40; i += 2) { const dx = x - b.sx[i], dz = (zz - i) / 2, d = dx * dx + dz * dz; if (d < best) { best = d; bi = i; } } return [Math.sqrt(best), b.sw[bi]]; }
  streamX(z) { const b = this.band(pieceOf(z)); return b.sx[Math.round(z * 2) - b.i0]; }

  // ---- the ground of a piece: 0.5 m lattice, the rows on its borders are worked out by both neighbours and come out the same
  raw(x, z, mid, M) {
    const { n2 } = this.nz, d0 = Math.abs(x - mid); let t = 3.9 + M.relief * (3.1 * n2(x / 62 + 3.1, z / 62) + 1.9 * n2(x / 29, z / 29 + 7.7)); t = t > 1.6 ? t : 1.6 - 0.7 * (1 - Math.exp(-(1.6 - t)));
    t += M.wall * smooth(M.wallAt, M.wallAt + 50, d0);          // the valley's sides
    const fine = d0 > 80 ? 0.34 * n2(x / 9.3, z / 9.3 + 2) : 0.34 * n2(x / 9.3, z / 9.3 + 2) + 0.13 * n2(x / 3.4 + 5, z / 3.4) + 0.045 * n2(x / 1.25, z / 1.25 + 9);
    const [d, w] = this.stream(x, z), reach = 13 + 5 * n2(x / 21 + 8, z / 21), q = sat((d - w) / reach), bank = q * q * (3 - 2 * q) * 0.6 + Math.sqrt(q) * 0.4;
    const bed = d < w ? -0.14 - 0.42 * (1 - (d / w) ** 2) : -0.14 + 0.30 * sat((d - w) / 0.8); return lerp(bed, t, bank) + fine * (0.25 + 0.75 * sat((d - w) / 5));
  }
  land(k) { return this.get('land', k, () => { const G = [k - 1, k, k + 1].map(j => this.giants(j)); return this.lap('land', () => {
    const z0 = -(k + 1) * L, m = L / STEP + 1; let lo = 1e9, hi = -1e9; for (let j = 0; j < m; j += 4) { const c = this.mid(z0 + j * STEP); lo = Math.min(lo, c); hi = Math.max(hi, c); }
    const x0 = Math.floor(lo) - WIDE - 6, n = (Math.ceil(hi) + WIDE + 6 - x0) / STEP + 1, h = new Float32Array(n * m);
    for (let j = 0, o = 0; j < m; j++) { const z = z0 + j * STEP, c = this.mid(z), M = this.mood(z); for (let i = 0; i < n; i++, o++) h[o] = this.raw(x0 + i * STEP, z, c, M); }
    // earth pushed up by the giants, always in the same order, so that a point on the border gets the same sum on both sides
    const g = { x0, z0, n, m, h, k }; for (const t of G.flat().sort((a, b) => a.key < b.key ? -1 : 1)) for (const b of t.bumps) bump(g, b); return g; }); }); }
  height = (x, z) => { const k = pieceOf(z); if (k !== this.lk) { this.lk = k; this.lg = this.land(k); } return this.on(this.lg, x, z); };
  on(g, x, z) { let u = (x - g.x0) / STEP, v = (z - g.z0) / STEP; const { n, m, h } = g; u = u < 0 ? 0 : u > n - 1.001 ? n - 1.001 : u; v = v < 0 ? 0 : v > m - 1.001 ? m - 1.001 : v; const i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * n + i; return (h[o] * (1 - a) + h[o + 1] * a) * (1 - b) + (h[o + n] * (1 - a) + h[o + n + 1] * a) * b; }
  slope(x, z, e = 0.6) { const h = this.height, a = (h(x - e, z) - h(x + e, z)) / (2 * e), b = (h(x, z - e) - h(x, z + e)) / (2 * e), l = Math.sqrt(a * a + 1 + b * b); return [a / l, 1 / l, b / l]; }
  // what lies on the ground (today's rule); the hollows ask the neighbours' ground across the border
  cover(k) { return this.get('cover', k, () => { const T = [k - 1, k, k + 1].flatMap(j => this.trees(j)).filter(t => t.kind !== 'pole'), A = this.land(k - 1), C = this.land(k + 1), g = this.land(k); return this.lap('cover', () => {
    const { n2 } = this.nz, { x0, z0, n, m, h } = g, mix = new Uint8Array(n * m * 4), near = new Float32Array(n * m);
    for (const t of T) { const r = t.R, R = r * 2 + 2, ai = v => Math.max(0, Math.min(n - 1, Math.round((v - x0) / STEP))), ak = v => Math.max(0, Math.min(m - 1, Math.round((v - z0) / STEP))); if (t.z + R < z0 || t.z - R > z0 + L) continue; for (let q = ak(t.z - R); q <= ak(t.z + R); q++) for (let i = ai(t.x - R); i <= ai(t.x + R); i++) { const d = Math.hypot(x0 + i * STEP - t.x, z0 + q * STEP - t.z), v = sat(1 - (d - r) / (R - r)); if (v > near[q * n + i]) near[q * n + i] = v; } }
    // piece k+1 lies on the side of smaller z
    const at = (i, q) => q < 0 ? pick(C, i, q + C.m - 1) : q >= m ? pick(A, i, q - m + 1) : h[q * n + i], pick = (P, i, q) => { const j = Math.round((x0 - P.x0) / STEP) + i; return P.h[q * P.n + (j < 0 ? 0 : j >= P.n ? P.n - 1 : j)]; };
    for (let q = 0, o = 0; q < m; q++) for (let i = 0; i < n; i++, o++) {
      const x = x0 + i * STEP, z = z0 + q * STEP, y = h[o], hollow = ((i > 3 ? h[o - 4] : y) + (i < n - 4 ? h[o + 4] : y) + (q > 3 ? h[o - 4 * n] : at(i, q - 4)) + (q < m - 4 ? h[o + 4 * n] : at(i, q + 4))) / 4 - y, a = n2(x / 5.3, z / 5.3 + 4), b = n2(x / 2.1 + 6, z / 2.1), c = n2(x / 11 + 2, z / 11);
      const wet = sat(1.15 - (y - 0.02) / 0.75 + 0.25 * b) * 0.9 + sat(hollow * 2.2 + 0.35 * c - 0.1) * 0.55, mud = sat(1.25 - y / 0.6 + 0.45 * b) + sat(1.6 * a + 0.7 * b - 0.62) * 0.7 + sat(hollow * 2.5 - 0.2) * 0.5;
      const moss = sat(near[o] * 0.9 + 0.8 * c + 0.55 * b - 0.28 + sat(1 - Math.abs(y - 0.7) / 0.6) * 0.45) * sat((y - 0.12) / 0.25), M = sat(mud) * (1 - 0.75 * moss), G = moss * 0.85, F = Math.max(0, 1 - M - G); mix[o * 4] = F * 255; mix[o * 4 + 1] = M * 255; mix[o * 4 + 2] = G * 255; mix[o * 4 + 3] = sat(wet) * 255;
    } return { ...g, mix }; }); }); }

  // ---- windows. slot(s, i): the i-th gap of strand s, or the two doors of a hollow fig. First where it stands, seen from above
  place(s, i) { return this.get('place', s + ':' + i, () => { const S = STRANDS[s], r = rng(this.seed, `w${s}:${i}`), z = -((i + 0.5) * S.gap + 3 * r.bell()), hi = sat(0.42 + 1.0 * this.nz.n2(z / 120, 21 + s * 7)), tall = 1.4 + 14 * hi * hi; let x = this.mid(z) + S.at + S.sway * this.nz.n2(z / 58, 71 + s * 5) + 1.6 * r.bell(), make = tall < 2.9 ? r.pick(['arch', 'lean', 'arch', 'span', 'fig']) : r.pick(['limb', 'vine', 'fork', 'limb', 'vine']), n = null, up = tall < 2.9 ? r.in(1.2, 2.1) : tall * r.in(0.92, 1.08);
    if (make === 'span') { const q = this.streamX(z); if (Math.abs(q - x) < 12) { x = q; n = [0, 0, -1]; up = 1.35; } else make = 'arch'; } if (make === 'fig') up = 2.2;
    const [lo, hi2] = SIZE[S.level], w = make === 'fig' ? (S.level === 1 ? 2.5 : 1.7) : make === 'span' ? 3 : r.in(lo, hi2) * r.in(1, 1.18), h = make === 'fig' ? (S.level === 1 ? 3.3 : 2.5) : make === 'span' ? 2.3 : r.in(lo, hi2) * (make === 'fork' ? 1.25 : r.in(1, 1.15)); return { x, z, make, up, w, h, n, r, side: r.sign(), k: pieceOf(z) }; }); }
  slot(s, i) { return this.get('slot', s + ':' + i, () => {
    const A = this.place(s, i), b = this.place(s, i - 1), c = this.place(s, i + 1), r = A.r, t1 = unit(A.x - b.x, 0, A.z - b.z), t2 = unit(c.x - A.x, 0, c.z - A.z), q = r.bell() * 0.16, n = A.n || unit(t1[0] + t2[0] + q * t1[2], 0, t1[2] + t2[2] - q * t1[0]), u = unit(-n[2], 0, n[0]), k = A.k, S = STRANDS[s];
    const W = { key: `${s}:${i}`, k, x: A.x, z: A.z, up: A.up, n, n0: n, u, u0: u, v: [0, 1, 0], a: A.w / 2, b: A.h / 2, make: A.make, level: S.level, side: A.side, route: s, kind: { arch: 'root', fig: 'root', limb: 'limb', fork: 'fork', vine: 'vine', lean: 'log', span: 'log' }[A.make] }, list = []; let fig = null;
    if (A.make === 'fig') { fig = { x: A.x, z: A.z, R: S.level === 1 ? 2.55 : 1.95, H: r.in(11, 13), n, wins: [] }; for (const e of [-1, 1]) { const V = { ...W, key: W.key + (e < 0 ? 'a' : 'b'), x: A.x + n[0] * fig.R * e, z: A.z + n[2] * fig.R * e, fig, end: e }; fig.wins.push(V); list.push(V); } } else list.push(W);
    // the trees it hangs on belong to it, wherever they stand
    const trees = [], add = t => { t.key = `h${W.key}:${trees.length}`; trees.push(t); return t; }, giant = (x, z, R, p) => add(new Tree(r, this.nz, 'giant', x, z, R, r.in(30, 34) + R * 5.5, { crown: 10.6 + R * 3.4 + r.in(0, 2.4), ...p })), mid = (x, z, R, H, p) => add(new Tree(r, this.nz, 'mid', x, z, R, H, { crown: r.in(2.6, 3.4) + R * 4.5, ...p }));
    const beside = (W, p, y, make) => { const t = make(0, 0), o = t.off(y); t.x = W.x + W.u[0] * p - o[0]; t.z = W.z + W.u[2] * p - o[1]; t.of = W; t.at = [p, y]; return t; }, g = W.side;
    if (W.make === 'arch') { const R = r.in(0.75, 1.1); W.host = beside(W, g * (W.a + R * 1.35 + 0.35), W.up, (x, z) => giant(x, z, R)); }
    else if (W.make === 'limb') { const R = r.in(0.6, 0.95); W.host = beside(W, 0, W.up, (x, z) => giant(x, z, R)); const p = g * (W.a + W.host.rad(W.up) * 1.08 + r.in(0.1, 0.35)); W.host.x += W.u[0] * p; W.host.z += W.u[2] * p; W.host.at[0] = p; }
    else if (W.make === 'fork') { const R = r.in(0.27, 0.36) + W.up * 0.012 + W.a * 0.05; W.host = beside(W, g * W.a * 0.26, W.up - W.b, (x, z) => mid(x, z, R, W.up + r.in(9, 12), { fork: W, amp: 0.25 })); }
    else if (W.make === 'vine') { const big = r() < 0.5; W.posts = [-1, 1].map(e => { const R = (e === W.side) === big ? r.in(0.55, 0.8) : r.in(0.2, 0.3), t = beside(W, 0, W.up, (x, z) => R > 0.5 ? giant(x, z, R) : mid(x, z, R, Math.max(W.up + 7, r.in(15, 21)))), p = e * (W.a + t.rad(W.up) + r.in(0.35, 0.95)); t.x += W.u[0] * p; t.z += W.u[2] * p; t.at[0] = p; return t; }); }
    else if (W.make === 'lean') { const R = r.in(0.5, 0.75); W.host = beside(W, g * (W.a + R * 1.25 + 0.25), W.up + 2, (x, z) => giant(x, z, R, { fins: 5, low: 0.55 })); }
    else if (fig) { const t = giant(fig.x, fig.z, 1.0, { crown: 10.5, H: 34, fig, amp: 0.2, lx: 0, lz: 0 }); fig.tree = t; }
    for (const t of trees) { t.px = t.x; t.pz = t.z; t.near = true; t.r = r; } return { key: W.key, k, list, trees, fig, W }; }); }
  slots(k) { return this.get('slots', k, () => { const out = []; STRANDS.forEach((S, s) => { const a = Math.floor(k * L / S.gap) - 2, b = Math.ceil((k + 1) * L / S.gap) + 2; for (let i = a; i <= b; i++) if (this.place(s, i).k === k) out.push([s, i]); }); return out; }); }
  // the way from gap i to the next, from above: [x, z, the window it belongs to or null, metres before or behind it]
  leg(s, i) { return this.get('leg', s + ':' + i, () => { const A = this.slot(s, i), B = this.slot(s, i + 1), out = []; if (A.fig) out.push([A.list[0].x, A.list[0].z, A.list[0], 0]); out.push(...bend(A.list[A.list.length - 1], B.list[0])); out.k = A.k; return out; }); }
  around(k) { return this.get('around', k, () => STRANDS.map((S, s) => { const l = []; for (const [t, i] of [...this.slots(k - 1), ...this.slots(k), ...this.slots(k + 1)]) if (t === s) l.push(i); return l; })); }
  flat(k) { return this.get('flat', k, () => this.around(k).flatMap((l, s) => l.flatMap(i => this.leg(s, i))).filter(p => p[1] > -(k + 1) * L - 14 && p[1] < -k * L + 14)); }
  road = (x, z) => { let b = 1e9; for (const p of this.flat(pieceOf(z))) { const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < b) b = d; } return Math.sqrt(b); };
  wins(k, wide = 0) { return this.get('wins' + wide, k, () => { const o = []; for (let j = k - wide; j <= k + wide; j++) for (const [s, i] of this.slots(j)) o.push(...this.slot(s, i).list); return o; }); }

  // ---- a tree stands where it may, unless one with a higher number stands too near. Asked of any tree at any time the answer is the same, however far the question has to travel
  cand(layer, i, j) { return this.get(layer.name, i + ',' + j, () => { const r = rng(this.seed, layer.name + i + ',' + j), x = (i + r()) * layer.cell, z = (j + r()) * layer.cell, c = { x, z, pri: r(), k: pieceOf(z), ok: undefined, t: null, gap: 0 }; if (this.side(x, z) > WIDE - 1.5 || r() > layer.chance(this.mood(z), x, z)) c.ok = false; else { c.r = r; c.t = layer.make(r, x, z, c); if (!c.t) c.ok = false; } return c; }); }
  stands(layer, c) {
    if (c.ok !== undefined) return c.ok; if (!layer.may(c)) return c.ok = false; const m = Math.ceil(c.gap / layer.cell), i0 = Math.floor(c.x / layer.cell), j0 = Math.floor(c.z / layer.cell);
    for (let j = j0 - m; j <= j0 + m; j++) for (let i = i0 - m; i <= i0 + m; i++) { const q = this.cand(layer, i, j); if (q !== c && q.ok !== false && q.pri > c.pri && (q.x - c.x) ** 2 + (q.z - c.z) ** 2 < c.gap * c.gap && this.stands(layer, q)) return c.ok = false; } return c.ok = true;
  }
  lay(layer, k) { return this.get('all ' + layer.name, k, () => { const z0 = -(k + 1) * L, z1 = -k * L, out = [], g = layer.cell; let lo = 1e9, hi = -1e9; for (let z = z0; z <= z1; z += 5) { const c = this.mid(z); lo = Math.min(lo, c); hi = Math.max(hi, c); }
    for (let j = Math.floor(z0 / g); j * g < z1; j++) for (let i = Math.floor((lo - WIDE) / g); i * g < hi + WIDE; i++) { const c = this.cand(layer, i, j); if (c.k === k && this.stands(layer, c)) { c.t.key = layer.name + i + ',' + j; out.push(c.t); } } return out; }); }
  hosts(k) { return this.get('hosts', k, () => this.slots(k).flatMap(([s, i]) => this.slot(s, i).trees)); }
  round(what, k) { return this.get('round ' + what, k, () => [k - 1, k, k + 1].flatMap(j => this[what](j))); }
  GIANT = { name: 'g', cell: 15, chance: M => 0.95 * M.giants, make: (r, x, z, c) => { const out = !this.near(x, z), M = this.mood(z), R = (Math.pow(r(), 1.5) * 0.62 + (out ? 0.7 : 0.52)) * M.big; c.gap = out ? 18 : 13; const t = new Tree(r, this.nz, 'giant', x, z, R, r.in(30, 34) + R * 5.5, { crown: 10.6 + R * 3.4 + r.in(0, 2.4), ...(out ? { crown: r.in(14, 17) } : {}) }); t.near = !out; t.r = r; t.px = x; t.pz = z; return t; },
    may: c => { const t = c.t; for (const h of this.round('hosts', c.k)) { const d = Math.hypot(h.px - c.x, h.pz - c.z); if (d < (h.kind === 'giant' ? c.gap : 5)) return false; } const [d, w] = this.stream(c.x, c.z); return d >= w + t.R + 1.2 && this.road(c.x, c.z) >= t.R * 1.3 + 2.3; } };
  // the giants of a piece with their buttresses, and the earth those push up
  giants(k) { return this.get('giants', k, () => { const all = [...this.hosts(k).filter(t => t.kind === 'giant'), ...this.lay(this.GIANT, k)], near = this.wins(k, 1); for (const t of all) { t.finList = fins(t.r, t, this.road, near); t.bumps = [[t.x, t.z, t.R * 1.7 + 0.5, 0.35 + 0.25 * t.R, t.x, t.z]];
    for (const f of t.finList) { const c = Math.cos(f.a), s = Math.sin(f.a), x1 = t.x + c * f.L * 1.25, z1 = t.z + s * f.L * 1.25; if (!near.some(W => W.up < 3.5 && Math.hypot(W.x - x1, W.z - z1) < 3.4)) t.bumps.push([t.x + c * t.R, t.z + s * t.R, 0.75, 0.24 + 0.03 * f.L, x1, z1]); } } return all; }); }

  // ---- heights. First each gap's own, then its tilt between its neighbours, then the trees that hold it, then the line from gap to gap
  level(s, i) { return this.get('level', s + ':' + i, () => { const S = this.slot(s, i), land = { height: this.height }; for (const W of S.list) { const g = (p, d) => land.height(W.x + W.u[0] * p + W.n[0] * d, W.z + W.u[2] * p + W.n[2] * d), low = W.up < 3.4, m = Math.min(W.a, W.b);
    if (W.make === 'span') W.y = this.waterY + W.b + 0.22; else W.y = land.height(W.x, W.z) + W.up; if (W.fig) W.y = land.height(W.fig.x, W.fig.z) + W.up; if (low && !W.fig) { const e = sat((g(0, 5) - g(0, -5)) / 10 / 0.24 * 0.5 + 0.5) * 0.48 - 0.24; W.n = unit(W.n[0], W.make === 'span' ? 0 : e, W.n[2]); }
    if (low) for (let d = -4.5; d <= 4.5; d += 0.5) for (const p of [-0.35, 0, 0.35]) W.y = Math.max(W.y, g(p * W.a, d) + 0.8 * m + 0.14 - W.n[1] / Math.hypot(W.n[0], W.n[2]) * d); if (W.make === 'arch' || W.make === 'lean') W.y = Math.max(W.y, g(0, 0) + W.b + 0.08); }
    if (S.fig) { const y = Math.max(...S.list.map(w => w.y)); for (const w of S.list) w.y = y; } return { k: S.k }; }); }
  gap(s, i) { return this.get('gap', s + ':' + i, () => { for (const j of [i - 1, i, i + 1]) this.level(s, j); const S = this.slot(s, i), A = this.slot(s, i - 1).W, B = this.slot(s, i + 1).W, h = this.height, ya = this.slot(s, i - 1).list.at(-1).y, yb = this.slot(s, i + 1).list[0].y;
    for (const W of S.list) { if (W.up >= 3.4 && !W.fig) { const q = (yb - ya) / (Math.hypot(B.x - W.x, B.z - W.z) + Math.hypot(W.x - A.x, W.z - A.z)); W.n = unit(W.n[0], Math.max(-0.2, Math.min(0.2, q * 0.9)), W.n[2]); } const n = W.n; W.c = [W.x, W.y, W.z]; W.u = unit(-n[2], 0, n[0]); W.v = [W.u[1] * n[2] - W.u[2] * n[1], W.u[2] * n[0] - W.u[0] * n[2], W.u[0] * n[1] - W.u[1] * n[0]]; }
    for (const W of S.list) for (const t of W.posts || (W.host ? [W.host] : [])) { t.y0 = h(t.x, t.z); const o = t.off(W.make === 'fork' ? W.c[1] - W.b - t.y0 : W.c[1] - t.y0); t.x = W.x + W.u[0] * t.at[0] - o[0]; t.z = W.z + W.u[2] * t.at[0] - o[1]; t.y0 = h(t.x, t.z); if (t.H < W.c[1] - t.y0 + 8) t.H = W.c[1] - t.y0 + 9; if (t.kind === 'mid') t.hb = Math.max(t.hb, W.c[1] - t.y0 + W.b + 2.2); }
    if (S.fig) S.fig.tree.y0 = h(S.fig.tree.x, S.fig.tree.z); return S; }); }
  way(s, i) { return this.get('way', s + ':' + i, () => { this.gap(s, i); const N = this.gap(s, i + 1), f = [...this.leg(s, i), [N.list[0].x, N.list[0].z, N.list[0], 0]], sl = W => W.n[1] / Math.hypot(W.n[0], W.n[2]), ys = f.map(p => p[2] ? p[2].c[1] + sl(p[2]) * p[3] : null), out = [];
    for (let a = 0; a < f.length; a++) if (ys[a] === null) { let b = a; while (ys[b] === null) b++; const y0 = ys[a - 1], y1 = ys[b], len = []; let q = 0; for (let k = a - 1; k < b; k++) { len.push(q); q += Math.hypot(f[k + 1][0] - f[k][0], f[k + 1][1] - f[k][1]); } const m0 = sl(f[a - 1][2]) * q, m1 = sl(f[b][2]) * q;
      for (let k = a; k < b; k++) { const t = len[k - a + 1] / q, t2 = t * t, t3 = t2 * t; ys[k] = Math.max((2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * m1, this.height(f[k][0], f[k][1]) + 1.15); } a = b; }
    f.forEach((p, k) => out.push([p[0], ys[k], p[1]])); out.k = N.k; return out; }); }          // ends on the next gap's middle
  ways(k) { return this.get('ways', k, () => this.around(k).map((l, s) => l.map(i => this.way(s, i)))); }

  // ---- the routes' air over a piece
  keep(k) { return this.get('keep', k, () => { const W = this.ways(k), wins = this.wins(k, 1); return this.lap('keep', () => {
    const z0 = -(k + 1) * L, z1 = -k * L; let lo = 1e9, hi = -1e9; for (let z = z0; z <= z1; z += 5) { const c = this.mid(z); lo = Math.min(lo, c); hi = Math.max(hi, c); } const K = new Strip(Math.floor(lo) - 58, Math.ceil(hi) - Math.floor(lo) + 117, z0, L + 1), put = (x, y, z, r) => { if (z > z0 - r - 4.6 && z < z1 + r + 4.6) K.add(x, y, z, r); };
    W.forEach((l, s) => { const S = STRANDS[s], near = wins.filter(w => w.route === s); for (const P of l) for (let q = 0; q + 1 < P.length; q++) { const a = P[q], b = P[q + 1]; if (Math.min(a[2], b[2]) > z1 + 7 || Math.max(a[2], b[2]) < z0 - 7) continue; const m = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.7); for (let j = 0; j < m; j++) { const t = j / m, x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), z = lerp(a[2], b[2], t); let r = S.room; for (const w of near) { const d = Math.hypot(x - w.c[0], y - w.c[1], z - w.c[2]); if (d < 7) r = Math.min(r, lerp(Math.min(w.a, w.b), S.room, smooth(1.2, 7, d))); } put(x, y, z, r); } } });
    for (const w of wins) for (const d of [-4, -2.8, -1.6, -0.6, 0.6, 1.6, 2.8, 4]) { const m = Math.min(w.a, w.b), e = Math.max(w.a, w.b) - m, q = 1 - 0.12 * Math.abs(d); put(...local(w, 0, 0, d), m); if (e > 0.1) for (const s of [-1, 1]) put(...(w.a > w.b ? local(w, s * e * q, 0, d) : local(w, 0, s * e * q, d)), m * 0.97); } return K; }); }); }

  // ---- middle trees and poles
  small(c, T, giantGap, midGap) { for (const t of T) { const D = (t.x - c.x) ** 2 + (t.z - c.z) ** 2, g = t.kind === 'giant' ? t.R * 1.5 + giantGap : midGap; if (D < g * g) return false; } const [d, w] = this.stream(c.x, c.z); if (d < w + 0.7) return false; for (const W of this.wins(c.k, 1)) if (W.fig && Math.hypot(W.fig.x - c.x, W.fig.z - c.z) < W.fig.R + 3) return false; const t = c.t; t.y0 = this.height(c.x, c.z); if (t.near) for (let y = 0; y < t.H; y += 1.5) { const a = t.axis(y); if (this.air.d(a[0], t.y0 + y, a[1]) < t.rad(y) + 0.3) return false; } return true; }
  big(k) { return this.get('big', k, () => { for (const [s, i] of this.slots(k)) this.gap(s, i); const G = this.lay(this.GIANT, k); for (const t of G) t.y0 = this.height(t.x, t.z); const l = [...this.hosts(k), ...G]; for (const t of l) crownOf(t); return l; }); }
  bigs(k) { return this.round('big', k); }
  tree(kind, r, x, z, R, H, p) { const t = new Tree(r, this.nz, kind, x, z, R, H, p); t.near = this.near(x, z); return t; }
  thin = (r, x, z) => this.nz.n2(x / 19 + 40, z / 19) >= r.in(-0.75, 0.25) || this.side(x, z) > REACH;
  MIDA = { name: 'm', cell: 13, chance: M => 0.75 * M.mids, make: (r, x, z, c) => { c.gap = 5.5; if (!this.thin(r, x, z)) return null; const R = r.in(0.2, 0.36); return this.tree('mid', r, x, z, R, 13 + R * 32 + r.in(-1.5, 2.5), { crown: r.in(2.6, 3.6) + R * 6.5 }); }, may: c => { const T = this.bigs(c.k); return !T.some(t => t.kind === 'giant' && Math.hypot(t.x - c.x, t.z - c.z) < t.crown0 * 0.85) && this.small(c, T, 1.7, 5.5); } };
  MIDB = { name: 'n', cell: 11, chance: M => 0.8 * M.mids, make: (r, x, z, c) => { c.gap = 3.1; if (!this.thin(r, x, z)) return null; const R = Math.pow(r(), 1.4) * 0.22 + 0.08; return this.tree('mid', r, x, z, R, 8 + R * 34 + r.in(-1.5, 2.5), { crown: r.in(1.9, 2.8) + R * 5.5 }); }, may: c => this.small(c, this.bigs(c.k), 1.7, 3.1) && this.small(c, this.round('midsA', c.k), 1.7, 3.1) };
  POLE = { name: 'p', cell: 5.6, chance: M => 0.85 * M.poles, make: (r, x, z, c) => { c.gap = 0.65; if (!this.thin(r, x, z)) return null; const R = r() < 0.55 ? r.in(0.009, 0.02) : r.in(0.018, 0.062); return this.tree('pole', r, x, z, R, 1.1 + R * 105 + r.in(-0.5, 1.2), { crown: r.in(0.6, 1.1) + R * 8, amp: r.in(0.1, 0.5), per: r.in(1.1, 2.4), lx: r.bell() * 0.16, lz: r.bell() * 0.16 }); }, may: c => this.small(c, this.bigs(c.k), 0.6, 1.3) && this.small(c, this.round('midsA', c.k), 0.6, 1.3) && this.small(c, this.round('midsB', c.k), 0.6, 1.3) };
  midsA(k) { return this.lay(this.MIDA, k); } midsB(k) { return this.lay(this.MIDB, k); }
  trees(k) { return this.get('trees', k, () => { const l = [...this.big(k), ...this.midsA(k), ...this.midsB(k), ...this.lay(this.POLE, k)]; for (const t of l) crownOf(t); return l; }); }

  // ---- where the sun shall come down: behind half the windows and here and there along the ways. Only trunks are asked whether they stand in its way
  spots(k) { return this.get('spots', k, () => { const r = rng(this.seed, 'shafts:' + k), T = this.bigs(k).concat(this.round('midsA', k)).filter(t => t.kind !== 'pole'), out = [], [sx, sy, sz] = SUN, hl = sx * sx + sz * sz, z0 = -(k + 1) * L, z1 = -k * L;
    const free = (x, y, z) => T.every(t => { const s = ((t.x - x) * sx + (t.z - z) * sz) / hl; if (s < 0 || y + s * sy > t.y0 + t.H * 0.8) return true; return Math.hypot(x + s * sx - t.x, z + s * sz - t.z) > t.rad(Math.max(0, y + s * sy - t.y0)) + 0.1; }), spot = (x, y, z, R) => { let p = [x, y, z]; for (let i = 0; i < 14; i++) { const a = r() * TAU, e = i ? 0.4 + i * 0.2 : 0; const q = [x + Math.cos(a) * e, y, z + Math.sin(a) * e]; if (free(...q)) { p = q; break; } } out.push([...p, R]); };
    for (const W of this.wins(k)) { if (W.fig ? W.end < 0 : r() < 0.5) continue; spot(...local(W, r.bell() * 0.8, 0, r.in(1.5, 5)), r.in(0.8, 1.9)); } for (const l of this.ways(k)) { const P = l.flat().filter(p => p[2] >= z0 && p[2] < z1); for (let i = 9; i < P.length; i += 40) spot(P[i][0] + r.bell() * 2, P[i][1], P[i][2] + r.bell() * 2, r.in(0.9, 2.4)); }
    const open = this.mood((z0 + z1) / 2).open; if (open > 0) { const z = r.in(z0, z1), x = this.mid(z) + r.in(-20, 20); out.push([x, this.height(x, z), z, 5 + 16 * open]); }          // a tree fell here not long ago: a clearing
    return out; }); }
}

// from window A to window B: straight through each for 4.6 m, a smooth curve between (today's line)
function bend(A, B) { const s = 4.6, a = A.n0, b = B.n0, p = [A.x + a[0] * s, A.z + a[2] * s], q = [B.x - b[0] * s, B.z - b[2] * s], out = [[A.x, A.z, A, 0], [p[0], p[1], A, s]], D = Math.hypot(q[0] - p[0], q[1] - p[1]) * 1.05, m = Math.ceil(D / 1.5);
  for (let i = 1; i < m; i++) { const t = i / m, t2 = t * t, t3 = t2 * t, h = [2 * t3 - 3 * t2 + 1, t3 - 2 * t2 + t, 3 * t2 - 2 * t3, t3 - t2]; out.push([h[0] * p[0] + h[1] * a[0] * D + h[2] * q[0] + h[3] * b[0] * D, h[0] * p[1] + h[1] * a[2] * D + h[2] * q[1] + h[3] * b[2] * D, null, t]); } out.push([q[0], q[1], B, -s]); return out; }
// what neighbours need to know of a crown, fixed before anything grows
export function crownOf(t) { if (t.cx0) return; t.top = t.H * (t.kind === 'giant' ? 0.78 : 0.88); t.cx0 = t.axis(t.top); t.crown0 = t.crown; }
function bump(g, [x, z, rad, high, x1, z1]) { const { x0, z0, n, m, h } = g, R = rad * 2.2, ex = x1 - x, ez = z1 - z, D = ex * ex + ez * ez; 
  const at = (v, o) => Math.round((v - o) / STEP); for (let k = Math.max(0, at(Math.min(z, z1) - R, z0)), ke = Math.min(m - 1, at(Math.max(z, z1) + R, z0)); k <= ke; k++) for (let i = Math.max(0, at(Math.min(x, x1) - R, x0)), ie = Math.min(n - 1, at(Math.max(x, x1) + R, x0)); i <= ie; i++) { const px = x0 + i * STEP - x, pz = z0 + k * STEP - z, t = D ? sat((px * ex + pz * ez) / D) : 0, dx = px - ex * t, dz = pz - ez * t; h[k * n + i] += high * (1 - 0.7 * t) * Math.exp(-(dx * dx + dz * dz) / (rad * rad)); } }
