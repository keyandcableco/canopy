// Canopy — js/grow/plan.js: where everything goes, before anything grows. The forest is laid out round the flying: three closed routes (easy, middling, hard) with a window every 20 to 30 m,
// then the trees those windows need, then the giants, middle trees and saplings wherever they leave the routes free. `Keep` is the air the routes need: every limb and vine asks it for room.
// Also the shape of a trunk (Tree): its line, its thickness, the lobes and knobs of its surface, so that roots, limbs and vines can sit exactly on it.
import { rng, sat, smooth, lerp, TAU, unit } from './num.js';
import { SUN, HALF, PLAY } from '../const.js';
import { Ruins } from './ruins.js';
import { conifer } from './conifers.js';

// The start: beside the stream, looking into the light.
export const START = { x: -5, z: 50, yaw: -Math.atan2(3.5, 11.7) };
// Each route: x, z, height of the gap's middle over the ground, how it is made, and (a few) its size and which side its tree stands (1 right, -1 left of the way through).
// arch = under a stilt root; limb = two limbs of a giant crossing; fork = a trunk that parts and meets again; vine = lianas between two trees; lean = under a fallen giant; span = under one that bridges the stream; fig = through a hollow strangler
const ROUTES = [
  { level: 1, room: 1.75, at: [[-1.5, 38.3, 1.9, 'arch', { w: 3.5, h: 3.1, side: 1, n: [0.26, -0.966], fix: 1 }], [5.0, 14.4, 1.35, 'span', { w: 3.4, h: 2.4, n: [0.2, -0.98], fix: 1 }], [11.5, -10, 2.5, 'fig', { w: 2.5, h: 3.3 }], [10, -37, 6.5, 'fork'], [23, -58, 10.5, 'limb', { side: -1 }],
    [45, -63, 15, 'limb', { side: 1 }], [64, -43, 17.5, 'vine'], [72, -15, 11.5, 'limb', { side: 1 }], [64, 13, 6.5, 'fork'], [69, 38, 2.1, 'lean', { side: 1 }], [50, 58, 1.9, 'arch', { side: -1 }], [27, 65, 5, 'vine'], [7, 66, 3.6, 'limb', { side: -1 }]] },
  { level: 2, room: 1.4, at: [[-21, 30, 3.4, 'vine'], [-27, 8, 5.2, 'limb', { side: 1 }], [-38, -11, 2.0, 'fig', { w: 1.7, h: 2.5 }], [-35, -34, 9, 'limb', { side: -1 }], [-23, -53, 6, 'vine'], [-37, -70, 1.4, 'arch', { side: 1 }], [-59, -56, 1.4, 'lean', { side: -1 }],
    [-72, -34, 11.5, 'limb', { side: 1 }], [-67, -10, 14.5, 'fork'], [-74, 14, 8, 'vine'], [-62, 38, 4, 'fork'], [-44, 57, 1.35, 'arch', { side: -1 }], [-23, 63, 4.4, 'limb', { side: 1 }]] },
  { level: 3, room: 1.15, at: [[20, 41, 2.2, 'fork'], [36, 34, 1.15, 'arch', { side: 1 }], [45, 14, 4, 'vine'], [40, -8, 7, 'limb', { side: -1 }], [46, -30, 4.6, 'fork'], [28, -42, 10, 'vine'], [1, -62, 13.5, 'limb', { side: 1 }], [-14, -34, 10.5, 'vine'], [-15, -12, 7, 'limb', { side: -1 }], [-17, 13, 1.15, 'lean', { side: -1 }], [10, 27, 3.2, 'vine']] },
];
const SIZE = { 1: [2.1, 2.6], 2: [1.28, 1.5], 3: [0.88, 1.02] };          // the opening is made to these; what is left clear comes out a little larger (measured in windows.js)
export const local = (w, p, q, d = 0) => [w.c[0] + w.u[0] * p + w.v[0] * q + w.n[0] * d, w.c[1] + w.u[1] * p + w.v[1] * q + w.n[1] * d, w.c[2] + w.u[2] * p + w.v[2] * q + w.n[2] * d];

export class Tree {
  constructor(r, nz, kind, x, z, R, H, p) {
    Object.assign(this, { kind, x, z, R, H, y0: 0, nz, id: r.int(0, 9999), lx: r.bell() * 0.05, lz: r.bell() * 0.05, amp: kind === 'giant' ? r.in(0.25, 0.7) : r.in(0.2, 0.6), per: kind === 'giant' ? r.in(6, 10) : r.in(2.6, 5), p1: r() * TAU, p2: r() * TAU, lob: r.in(0.6, 1.2), hb: H * r.in(0.52, 0.66), rot: r() * TAU }, p);
    this.burls = kind === 'giant' ? Array.from({ length: r.int(1, 5) }, () => [r.in(1.5, H * 0.55), r() * TAU, r.in(0.22, 0.6), r.in(0.06, 0.2)]) : []; this.sp1 = Math.sin(this.p1); this.sp2 = Math.sin(this.p2);
  }
  off(y) { const k = this.amp * Math.min(1, y / 5 + 0.15); return [this.lx * y + k * (Math.sin(y / this.per + this.p1) - this.sp1), this.lz * y + k * (Math.sin(y / this.per * 0.83 + this.p2) - this.sp2)]; }
  axis(y) { const o = this.off(y); return [this.x + o[0], this.z + o[1]]; }           // y counts from the tree's foot
  rad(y) { const t = sat(y / this.H), top = this.taper ?? (this.kind === 'giant' ? 0.56 : 0.72) /* taper: a conifer's, which narrows to a point */; return this.R * ((1 - top * Math.pow(t, 1.15)) + (y < 6 ? 0.34 * Math.exp(-Math.max(y, -0.5) / 1.1) : 0)); }
  // the surface: lobes that twist slowly upwards, swellings, knobs. Returns the radius at angle a
  surf(y, a) {
    const R = this.rad(y), s = this.lob, w = this.rot + y * 0.07, n = this.nz.n3, f = this.kind === 'giant' ? 1 : 0.7;
    const cx = Math.cos(a), cz = Math.sin(a), k = Math.max(R, 0.12), big = n(cx * 0.9 + this.id, y * 0.33, cz * 0.9), kn = n(cx * R * 3.1 + this.id * 0.7, y * 1.35, cz * R * 3.1);
    let b = 0; for (const u of this.burls) { const dy = (y - u[0]) / u[2]; if (dy > 2.2 || dy < -2.2) continue; const da = Math.sin((a - u[1]) / 2) * 2 * R / u[2]; b += u[3] * Math.exp(-dy * dy - da * da); }
    return R + b + k * s * f * (0.034 * Math.sin(2 * a + w * 1.7) + 0.030 * Math.sin(3 * a - w * 1.3 + 1) + 0.020 * Math.sin(5 * a + w) + 0.10 * big) + Math.min(0.065, 0.065 * k) * kn;
  }
}

// The air the routes need, as a field on a 1 m grid: d(x, y, z) = metres to the nearest edge of it (negative inside).
export class Keep {
  constructor(o = [-98, -3, -98], n = [197, 40, 197]) { this.o = o; this.n = n; this.v = new Float32Array(n[0] * n[1] * n[2]).fill(5); }
  add(x, y, z, r) {
    const [ox, oy, oz] = this.o, [nx, ny, nz] = this.n, R = r + 4.6, i0 = Math.max(0, Math.ceil(x - R - ox)), i1 = Math.min(nx - 1, Math.floor(x + R - ox)), j0 = Math.max(0, Math.ceil(y - R - oy)), j1 = Math.min(ny - 1, Math.floor(y + R - oy)), k0 = Math.max(0, Math.ceil(z - R - oz)), k1 = Math.min(nz - 1, Math.floor(z + R - oz));
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) { const dz = k + oz - z, dy = j + oy - y, e = dz * dz + dy * dy; let p = (k * ny + j) * nx + i0; for (let i = i0; i <= i1; i++, p++) { const dx = i + ox - x, d2 = e + dx * dx; if (d2 < R * R) { const d = Math.sqrt(d2) - r; if (d < this.v[p]) this.v[p] = d; } } }
  }
  d(x, y, z) {
    const [nx, ny, nz] = this.n; let a = x - this.o[0], b = y - this.o[1], c = z - this.o[2]; if (a < 0 || b < 0 || c < 0 || a >= nx - 1 || b >= ny - 1 || c >= nz - 1) return 5;
    const i = a | 0, j = b | 0, k = c | 0, v = this.v, p = (k * ny + j) * nx + i, q = p + nx * ny; a -= i; b -= j; c -= k;
    const s = ((v[p] * (1 - a) + v[p + 1] * a) * (1 - b) + (v[p + nx] * (1 - a) + v[p + nx + 1] * a) * b), t = ((v[q] * (1 - a) + v[q + 1] * a) * (1 - b) + (v[q + nx] * (1 - a) + v[q + nx + 1] * a) * b); return s * (1 - c) + t * c;
  }
  // push a point out until it is `far` clear (for limbs and vines that would hang into a route)
  out(p, far) {
    for (let i = 0; i < 4; i++) { const d = this.d(p[0], p[1], p[2]); if (d >= far) return true; const e = 0.5, g = unit(this.d(p[0] + e, p[1], p[2]) - this.d(p[0] - e, p[1], p[2]), this.d(p[0], p[1] + e, p[2]) - this.d(p[0], p[1] - e, p[2]), this.d(p[0], p[1], p[2] + e) - this.d(p[0], p[1], p[2] - e)); const s = far - d + 0.05; p[0] += g[0] * s; p[1] += g[1] * s; p[2] += g[2] * s; }
    return this.d(p[0], p[1], p[2]) >= far - 0.05;
  }
}

export function makePlan(seed, land) {
  const r = rng(seed, 'plan'), nz = land.nz, wins = [], trees = [], logs = [], figs = [], keep = land.arena ? new Keep([-98, -6, -98], [197, 46 + Math.ceil(1.3 * (land.arena.gorge || 0)), 197]) : new Keep();
  // --- windows: place, way through, size
  const routes = ROUTES.map((R, ri) => {
    const at = R.at.map(([x, z, up, make, o = {}]) => ({ x: x + (o.fix ? 0 : 1.6 * r.bell()), z: z + (o.fix ? 0 : 1.6 * r.bell()), up: up * (o.fix || up < 2.6 ? 1 : r.in(0.92, 1.08)), make, o }));
    const list = [];
    at.forEach((a, i) => {
      const b = at[(i + at.length - 1) % at.length], c = at[(i + 1) % at.length], t1 = unit(a.x - b.x, 0, a.z - b.z), t2 = unit(c.x - a.x, 0, c.z - a.z), k = r.bell() * 0.16; let n = a.o.n ? [a.o.n[0], 0, a.o.n[1]] : unit(t1[0] + t2[0] + k * t1[2], 0, t1[2] + t2[2] - k * t1[0]);
      const [lo, hi] = SIZE[R.level], w = a.o.w || r.in(lo, hi) * r.in(1, 1.18), h = a.o.h || r.in(lo, hi) * (a.make === 'fork' ? 1.25 : r.in(1, 1.15));
      const u = unit(-n[2], 0, n[0]), W = { x: a.x, z: a.z, up: a.up, n, u, n0: n, u0: u /* before the window is tilted */, v: [0, 1, 0], a: w / 2, b: h / 2, make: a.make, level: R.level, side: a.o.side || r.sign(), route: ri, kind: { arch: 'root', fig: 'root', limb: 'limb', fork: 'fork', vine: 'vine', lean: 'log', span: 'log' }[a.make] };
      if (a.make === 'fig') { const F = { x: a.x, z: a.z, R: R.level === 1 ? 2.55 : 1.95, H: r.in(11, 13), n, wins: [] }; for (const s of [-1, 1]) { const V = { ...W, x: a.x + n[0] * F.R * s, z: a.z + n[2] * F.R * s, fig: F, end: s }; F.wins.push(V); list.push(V); } figs.push(F); } else list.push(W);
    });
    wins.push(...list); return { ...R, list };
  });
  // --- the ways between them, seen from above first
  const way = R => { const out = []; const L = R.list, m = L.length; for (let i = 0; i < m; i++) { const A = L[i], B = L[(i + 1) % m]; out.push(...bend(A, B, R.level === 1 && i === m - 1)); } return out; };
  const S = START, fwd = [-Math.sin(S.yaw), 0, -Math.cos(S.yaw)], right = [-fwd[2], 0, fwd[0]], fromStart = (p, d) => [S.x + right[0] * p + fwd[0] * d, S.z + right[2] * p + fwd[2] * d];
  function bend(A, B, home) {                          // from window A to window B: straight through each for 4.6 m, a smooth curve between. home: by way of the start
    if (A.fig && A.fig === B.fig) return [[A.x, A.z, A, 0], [B.x, B.z, B, 0]];
    const s = 4.6, p = [A.x + A.n[0] * s, A.z + A.n[2] * s], q = [B.x - B.n[0] * s, B.z - B.n[2] * s], out = [[A.x, A.z, A, 0], [p[0], p[1], A, s]];
    const leg = (p, a, q, b, k0, k1) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]) * 1.05, m = Math.ceil(L / 1.5); for (let i = 1; i < m; i++) { const t = i / m, t2 = t * t, t3 = t2 * t, h = [2 * t3 - 3 * t2 + 1, t3 - 2 * t2 + t, 3 * t2 - 2 * t3, t3 - t2]; out.push([h[0] * p[0] + h[1] * a[0] * L + h[2] * q[0] + h[3] * b[0] * L, h[0] * p[1] + h[1] * a[2] * L + h[2] * q[1] + h[3] * b[2] * L, null, k0 + (k1 - k0) * t]); } };
    if (home) { leg(p, A.n, [S.x - fwd[0] * 1.5, S.z - fwd[2] * 1.5], fwd, 0, 0.62); out.push([S.x, S.z, 'start', 0.68]); leg([S.x, S.z], fwd, q, B.n, 0.7, 1); } else leg(p, A.n, q, B.n, 0, 1);
    out.push([q[0], q[1], B, -s]); return out;
  }
  for (const R of routes) R.flat = way(R);
  if (land.arena?.gorge) land.rock(land.arena.gorge, routes.filter(R => R.level < 3).map(R => R.flat));
  const flat = routes.flatMap(R => R.flat), road = (x, z) => { let b = 1e9; for (const p of flat) { const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < b) b = d; } return Math.sqrt(b); };
  const ruins = land.arena?.ruins ? new Ruins(seed, land).claim(routes, wins, road) : null;          // stone instead of wood round some of them, and buildings between the ways (js/grow/ruins.js)
  // --- the trees the windows hang on
  const giant = (x, z, R, p) => { const t = new Tree(r, nz, 'giant', x, z, R, r.in(30, 34) + R * 5.5, { crown: 10.6 + R * 3.4 + r.in(0, 2.4), ...p }); trees.push(t); return t; }, { big: stout = 1, gap = 13, few = 1 } = land.arena || {};
  const mid = (x, z, R, H, p) => { const t = new Tree(r, nz, 'mid', x, z, R, H, { crown: r.in(2.6, 3.4) + R * 4.5, ...p }); trees.push(t); return t; };
  const beside = (W, p, y, make) => { const t = make(0, 0), o = t.off(y); t.x = W.x + W.u[0] * p - o[0]; t.z = W.z + W.u[2] * p - o[1]; t.of = W; t.at = [p, y]; return t; };
  const [lx, lz] = fromStart(-5.6, 9.2), [rx, rz] = fromStart(7.6, 4.4); giant(lx, lz, 1.08 * stout, { of: 'start' }); giant(rx, rz, 0.92 * stout, { of: 'start' });
  for (const W of wins) {
    const s = W.side, first = W === wins[0];
    if (W.make === 'arch') { const R = (first ? 1.18 : r.in(0.75, 1.1)) * stout; W.host = beside(W, s * (W.a + R * 1.35 + 0.35), W.up, (x, z) => giant(x, z, R)); }
    else if (W.make === 'limb') { const R = r.in(0.6, 0.95) * stout; W.host = beside(W, 0, W.up, (x, z) => giant(x, z, R)); const p = s * (W.a + W.host.rad(W.up) * 1.08 + r.in(0.1, 0.35)); W.host.x += W.u[0] * p; W.host.z += W.u[2] * p; W.host.at[0] = p; }
    else if (W.make === 'fork') { const R = r.in(0.27, 0.36) + W.up * 0.012 + W.a * 0.05; W.host = beside(W, s * W.a * 0.26, W.up - W.b, (x, z) => mid(x, z, R, W.up + r.in(9, 12), { fork: W, amp: 0.25 })); }
    else if (W.make === 'vine') { const big = r() < 0.5; W.posts = [-1, 1].map(k => { const R = (k === W.side) === big ? r.in(0.55, 0.8) * stout : r.in(0.2, 0.3), t = beside(W, 0, W.up, (x, z) => R > 0.5 ? giant(x, z, R) : mid(x, z, R, Math.max(W.up + 7, r.in(15, 21)))), p = k * (W.a + t.rad(W.up) + r.in(0.35, 0.95)); t.x += W.u[0] * p; t.z += W.u[2] * p; t.at[0] = p; return t; }); }
    else if (W.make === 'lean') { const R = r.in(0.5, 0.75) * stout; W.host = beside(W, s * (W.a + R * 1.25 + 0.25), W.up + 2, (x, z) => giant(x, z, R, { fins: 5, low: 0.55 })); }
  }
  for (const F of figs) { const t = new Tree(r, nz, 'giant', F.x, F.z, 1.0, 34, { crown: 10.5, fig: F, amp: 0.2, lx: 0, lz: 0 }); F.tree = t; trees.push(t); }
  // --- the other giants
  const far = (x, z, gap, list = trees) => list.every(t => Math.hypot(t.x - x, t.z - z) > gap), wet = (x, z) => land.stream(x, z);
  let n = trees.filter(t => t.kind === 'giant').length;
  for (let i = 0; i < 9000 && n < 74; i++) {          // first where you fly, then round the edge: fewer there, with wider crowns
    const inner = i < 3000, x = r.in(-HALF + 2, HALF - 2), z = r.in(-HALF + 2, HALF - 2), out = Math.hypot(x, z) > PLAY - 2; if (inner === out || (inner && n > 41)) continue; const R = (Math.pow(r(), 1.5) * 0.62 + (out ? 0.7 : 0.52)) * stout;
    if (land.cliff(x, z) || ruins?.built(x, z, R * 1.5 + 2.6) || !far(x, z, out ? 18 : gap, trees.filter(t => t.kind === 'giant')) || !far(x, z, 5)) continue; const [d, w] = wet(x, z); if (d < w + R + 1.2) continue;
    if (road(x, z) < R * 1.3 + 2.3 || Math.hypot(x - S.x, z - S.z) < 9) continue; giant(x, z, R, out ? { crown: r.in(14, 17) } : {}); n++;
  }
  // --- earth: mounds at the giants' feet (their roots add ridges when they grow)
  const quiet = (x, z) => wins.some(W => W.up < 3.5 && Math.hypot(W.x - x, W.z - z) < 3.4);
  for (const t of trees) if (t.kind === 'giant') { t.finList = fins(r, t, road, wins); land.bump(t.x, t.z, t.R * 1.7 + 0.5, 0.35 + 0.25 * t.R); for (const f of t.finList) { const c = Math.cos(f.a), s = Math.sin(f.a), x1 = t.x + c * f.L * 1.25, z1 = t.z + s * f.L * 1.25; if (!quiet(x1, z1)) land.bump(t.x + c * t.R, t.z + s * t.R, 0.75, 0.24 + 0.03 * f.L, x1, z1); } }
  land.settle(); { const e = fromStart(0, 11); land.ease(S.x, S.z, e[0], e[1], 5, 0.3); } ruins?.level();
  for (const t of trees) t.y0 = land.height(t.x, t.z);
  // --- now the heights: the windows, then the ways between them
  for (const R of routes) R.list.forEach((W, i) => {
    const g = (p, d) => land.deck(W.x + W.u[0] * p + W.n[0] * d, W.z + W.u[2] * p + W.n[2] * d), low = W.up < 3.4, m = Math.min(W.a, W.b);
    if (W.make === 'span' || W.make === 'bridge') W.y = land.waterY + W.b + 0.22; else W.y = land.deck(W.x, W.z) + W.up;
    if (W.fig) W.y = land.deck(W.fig.x, W.fig.z) + W.up;
    if (low && !W.fig) { const e = sat((g(0, 5) - g(0, -5)) / 10 / 0.24 * 0.5 + 0.5) * 0.48 - 0.24; W.n = unit(W.n[0], W.make === 'span' || W.kind === 'stone' ? 0 : e, W.n[2]); }          // (stone stands upright)
    if (low) for (let d = -4.5; d <= 4.5; d += 0.5) for (const p of [-0.35, 0, 0.35]) W.y = Math.max(W.y, g(p * W.a, d) + 0.8 * m + 0.14 - W.n[1] / Math.hypot(W.n[0], W.n[2]) * d);
    if (W.make === 'arch' || W.make === 'lean' || W.make === 'door') W.y = Math.max(W.y, g(0, 0) + W.b + 0.08);
    if (land.arena?.gorge && W.make !== 'arch' && W.make !== 'lean' && W.make !== 'span') for (let d = -7; d <= 7; d += 0.5) for (const p of [-0.35, 0, 0.35]) W.y = Math.max(W.y, g(p * W.a, d) + 0.8 * m + 0.4);          // beside a wall: high enough to come away over it
  });
  for (const F of figs) { const y = Math.max(...F.wins.map(w => w.y)); for (const w of F.wins) w.y = y; }
  for (const R of routes) R.list.forEach((W, i) => { const L = R.list, A = L[(i + L.length - 1) % L.length], B = L[(i + 1) % L.length]; if (W.up >= 3.4 && !W.fig && W.kind !== 'stone') { const s = (B.y - A.y) / (Math.hypot(B.x - W.x, B.z - W.z) + Math.hypot(W.x - A.x, W.z - A.z)); W.n = unit(W.n[0], Math.max(-0.2, Math.min(0.2, s * 0.9)), W.n[2]); }
    const n = W.n; W.c = [W.x, W.y, W.z]; W.u = unit(-n[2], 0, n[0]); W.v = [W.u[1] * n[2] - W.u[2] * n[1], W.u[2] * n[0] - W.u[0] * n[2], W.u[0] * n[1] - W.u[1] * n[0]]; });
  // hosts stand where the window's true height wants them
  for (const W of wins) for (const t of W.posts || (W.host ? [W.host] : [])) { const o = t.off(W.make === 'fork' ? W.c[1] - W.b - t.y0 : W.c[1] - t.y0); t.x = W.x + W.u[0] * t.at[0] - o[0]; t.z = W.z + W.u[2] * t.at[0] - o[1]; t.y0 = land.height(t.x, t.z); if (t.H < W.c[1] - t.y0 + 8) t.H = W.c[1] - t.y0 + 9; if (t.kind === 'mid') t.hb = Math.max(t.hb, W.c[1] - t.y0 + W.b + 2.2); }
  for (const R of routes) { const f = R.flat, L = R.list; let i = 0; R.path = [];
    // (beside a wall the way has to rise before it is there: the highest ground within four points, then evened out over as many)
    let floor = f.map(p => land.deck(p[0], p[1])); if (land.arena?.gorge) { floor = f.map(p => Math.max(...[[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].map(o => land.deck(p[0] + o[0], p[1] + o[1])))); const m = f.length, D = [-4, -3, -2, -1, 0, 1, 2, 3, 4]; floor = floor.map((_, k) => Math.max(...D.map(d => floor[(k + d + m) % m]))); floor = floor.map((_, k) => D.reduce((s, d) => s + floor[(k + d + m) % m], 0) / 9); }
    const ys = f.map(p => p[2] && p[2] !== 'start' ? p[2].c[1] + p[2].n[1] / Math.hypot(p[2].n[0], p[2].n[2]) * p[3] : p[2] === 'start' ? land.deck(S.x, S.z) + 1.25 : null);
    // between windows the height follows a curve with the windows' own slopes at its ends, and never comes nearer the ground than 1.1 m
    for (let a = 0; a < f.length; a++) if (ys[a] === null) { let b = a; while (b < f.length && ys[b] === null) b++; const y0 = ys[a - 1], y1 = ys[b % f.length], len = []; let s = 0; for (let k = a - 1; k < b; k++) { len.push(s); const q = f[(k + 1) % f.length]; s += Math.hypot(q[0] - f[k][0], q[1] - f[k][1]); }
      const sl = W => W && W !== 'start' ? W.n[1] / Math.hypot(W.n[0], W.n[2]) : 0, m0 = sl(f[a - 1][2]) * s, m1 = sl(f[b % f.length][2]) * s; for (let k = a; k < b; k++) { const t = len[k - a + 1] / s, t2 = t * t, t3 = t2 * t; ys[k] = Math.max((2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * m1, floor[k] + 1.15); } a = b; }
    f.forEach((p, k) => R.path.push([p[0], ys[k], p[1]])); }
  // --- the routes' air
  for (const R of routes) { const P = R.path; for (let k = 0; k < P.length; k++) { const a = P[k], b = P[(k + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), m = Math.ceil(L / 0.7); for (let j = 0; j < m; j++) { const t = j / m, x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), z = lerp(a[2], b[2], t); let q = R.room; for (const W of R.list) { const d = Math.hypot(x - W.c[0], y - W.c[1], z - W.c[2]); if (d < 7) q = Math.min(q, lerp(Math.min(W.a, W.b), R.room, smooth(1.2, 7, d))); } keep.add(x, y, z, q); } }
    if (R.level === 1) R.list.forEach((W, i) => { const V = R.list[(i + 1) % R.list.length], a = local(W, 0, 0, 4), b = local(V, 0, 0, -4), L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (W.fig !== V.fig || !W.fig) for (let s = 0; s < L; s++) keep.add(lerp(a[0], b[0], s / L), lerp(a[1], b[1], s / L), lerp(a[2], b[2], s / L), 0.4); }); }
  for (const W of wins) for (const d of [-4, -2.8, -1.6, -0.6, 0.6, 1.6, 2.8, 4]) { const m = Math.min(W.a, W.b), e = Math.max(W.a, W.b) - m, k = 1 - 0.12 * Math.abs(d); keep.add(...local(W, 0, 0, d), m); if (e > 0.1) for (const s of [-1, 1]) keep.add(...(W.a > W.b ? local(W, s * e * k, 0, d) : local(W, 0, s * e * k, d)), m * 0.97); }
  keep.add(S.x, land.deck(S.x, S.z) + 1.3, S.z, 2.2);
  ruins?.lay(wins, keep, (x, z, R, H, y) => { const t = mid(x, z, R, H); t.y0 = y ?? land.height(x, z); return t; });
  const own = trees.length;                            // (from here on: trees nothing else hangs on)
  // --- middle trees and poles where there is room, thicker at the edge
  const room = t => { for (let y = 0; y < t.H; y += 1.5) { const a = t.axis(y); if (keep.d(a[0], t.y0 + y, a[1]) < t.rad(y) + 0.3) return false; } return true; };
  const place = (count, tries, make, gapTall, gapSelf, all) => { let k = 0, rim = 0; const most = few < 1 ? [count * few * 0.6, count * 0.35] : null; for (let i = 0; i < tries && k < count; i++) { if (most && (i % 3 ? k - rim >= most[0] : rim >= most[1])) continue;          // (fewer inside; the edge stays closed)
    const e = i % 3 === 0 ? r.in(PLAY - 8, HALF + 14) : 0, a = r() * TAU, x = e ? Math.cos(a) * e : r.in(-HALF + 2, HALF - 2), z = e ? Math.sin(a) * e : r.in(-HALF + 2, HALF - 2); if (Math.abs(x) > HALF - 1.5 || Math.abs(z) > HALF - 1.5) continue; if (all && trees.some(t => t.kind === 'giant' && Math.hypot(t.x - x, t.z - z) < t.crown * 0.85)) continue;
    if (nz.n2(x / 19 + 40, z / 19) < r.in(-0.75, 0.25) && !e) continue; const [d, w] = wet(x, z); if (d < w + 0.7 || land.cliff(x, z) || ruins?.built(x, z, 1.1)) continue; if (Math.hypot(x - S.x, z - S.z) < 5 || figs.some(F => Math.hypot(F.x - x, F.z - z) < F.R + 3)) continue;
    let ok = true; for (const t of trees) { const D = (t.x - x) ** 2 + (t.z - z) ** 2, g = t.kind === 'giant' ? t.R * 1.5 + gapTall : t.kind === 'mid' ? gapSelf : gapSelf * 0.5; if (D < g * g) { ok = false; break; } } if (!ok) continue;
    const t = make(x, z); t.y0 = land.height(x, z); if (!room(t)) continue; trees.push(t); k++; if (e) rim++; } return k; };
  const mids = trees.filter(t => t.kind === 'mid').length;
  const gaps = place(60, 6000, (x, z) => { const R = r.in(0.2, 0.36); return new Tree(r, nz, 'mid', x, z, R, 13 + R * 32 + r.in(-1.5, 2.5), { crown: r.in(2.6, 3.6) + R * 6.5 }); }, 1.7, 5.5, true);
  place(250 - mids - gaps, 9000, (x, z) => { const R = Math.pow(r(), 1.4) * 0.22 + 0.08; return new Tree(r, nz, 'mid', x, z, R, 8 + R * 34 + r.in(-1.5, 2.5), { crown: r.in(1.9, 2.8) + R * 5.5 }); }, 1.7, 3.1);
  place(1000, 22000, (x, z) => { const R = r() < 0.55 ? r.in(0.009, 0.02) : r.in(0.018, 0.062); return new Tree(r, nz, 'pole', x, z, R, 1.1 + R * 105 + r.in(-0.5, 1.2), { crown: r.in(0.6, 1.1) + R * 8, amp: r.in(0.1, 0.5), per: r.in(1.1, 2.4), lx: r.bell() * 0.16, lz: r.bell() * 0.16 }); }, 0.6, 1.3);
  // --- a winter wood: most of what no window hangs on is a fir or a pine. Their own random numbers, so that the plan above stays as it is; one that would stand in a route's air once it is straight stays what it was
  if (land.arena?.conifers) { const q = rng(seed, 'conifers'), k = land.arena.conifers; trees.forEach((t, i) => { if (t.of || t.fig || t.fork || (i < own && t.kind !== 'giant') || q() > (t.kind === 'giant' ? k * 0.95 : k * 1.25)) return; const was = { ...t }; conifer(t, q); if (!room(t)) { for (const e in t) if (!(e in was)) delete t[e]; Object.assign(t, was); } }); }
  return { routes, wins, trees, figs, keep, ruins, start: { x: S.x, z: S.z, yaw: S.yaw, fwd, right, fromStart }, road };
}

// Buttress roots: thin curving fins. Their directions, lengths and heights, kept out of the routes' way. road(x, z): metres to the nearest route, from above
export function fins(r, t, road, wins) {
  if (t.fig) return []; const n = t.fins || r.int(5, 8), out = [], big = t.R * r.in(2.3, 3.4) + r.in(0.4, 1.3); const gaps = Array.from({ length: n }, () => r.in(0.7, 1.3)), all = gaps.reduce((p, q) => p + q, 0); let sum = r() * all;
  for (let i = 0; i < n; i++) {
    sum += gaps[i]; const a = sum / all * TAU % TAU; let L = t.R * 1.35 + big * (i % 3 === 0 ? r.in(0.8, 1.1) : r.in(0.3, 0.75)); const c = Math.cos(a), s = Math.sin(a);
    for (; L > t.R * 1.5; L -= 0.4) { let ok = true; for (let d = t.R * 1.2; d <= L + 0.3 && ok; d += 0.5) { const x = t.x + c * d, z = t.z + s * d; for (const W of wins) if (W.up < 6 && Math.abs((x - W.x) * W.n0[0] + (z - W.z) * W.n0[2]) < 6.5 && Math.abs((x - W.x) * W.u0[0] + (z - W.z) * W.u0[2]) < W.a + 0.3) { ok = false; break; } if (ok && road(x, z) < 1.7) ok = false; } if (ok) break; }
    out.push({ a, L: Math.min(L, 6.4), H: Math.min(7.5, L * r.in(0.9, 1.5) * (t.low || 1) + t.R * 0.5), t: r.in(0.05, 0.095) + t.R * 0.03, bow: r.bell() * 0.9, w: r() * TAU, g: r.in(1.6, 2.5) });
  }
  return out.sort((p, q) => p.a - q.a);
}
