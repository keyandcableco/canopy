// Canopy — js/grow/ruins.js: stonework that the forest has taken back. Walls with doors and windows on the routes, a bridge over the stream, and a few buildings off the routes to fly in and out of
// (a roofless hall, a tower, a colonnade, a terrace with its gateway; in the winter wood the concrete shell of a works, pipes, a broken wall). Nothing here is after a real place.
// Everything flat is a SLAB: a frame (o, U along, V up, N through), a length, a height, a thickness, and a function f(u, v) that is negative where there is stone: its outline, ragged where it broke, less its openings.
// Marching squares over a grid of some 0.4 m turn that into two faces and the reveals between them, so an arch comes out round and a broken edge crooked. What one hits is what one sees:
// grid cells wholly of stone are boxes right through, cells the outline cuts are the triangles that are drawn. Blocks (boxes) and drums (columns, pipes) are the other two shapes.
// The jungle never comes here: makePlan only makes a Ruins where the arena has `ruins`, and all its random numbers are its own.
import { SUN } from '../const.js';
import { qrot } from '../fly/collide.js';
import { rng, sat, smooth, lerp, hyp, unit, standing, TAU } from './num.js';
import { EDGE, STEP } from './land.js';
import { across } from './skin.js';
import { hard } from './boughs.js';

const GRID = 0.43, FINE = 0.34,          // metres between the lines of a slab's grid; finer where a small opening has to come out round
   STONE = { mat: 'stone', what: 'ruins' }, UP = [0, 1, 0], SHADE = (l => [-SUN[0] / l, -SUN[2] / l])(Math.hypot(SUN[0], SUN[2]));
// what each kind is built of: the layers of its walls, its rubble and its bridge (js/render/assets.js SURFACES), and how thick a wall is
const LOOK = { temple: { wall: 9, rubble: 7, bridge: 9, T: 0.95, lush: 1 }, works: { wall: 10, rubble: 10, bridge: 6, T: 0.38, lush: 0.45 } };
// which windows of the routes (their number in plan.wins) are stone here: about two in five, on all three routes, low and high. The first window and the figs stay as they are
const MAKES = { 1: 'bridge', 4: 'gate', 9: 'gate', 10: 'door', 13: 'gate', 14: 'gate', 19: 'gate', 21: 'door', 24: 'gate', 26: 'door', 29: 'door', 30: 'gate', 32: 'gate', 36: 'gate', 37: 'door' };
// the buildings off the routes: name, half length, half width of the ground each needs
const SITES = { temple: [['hall', 6, 4], ['colonnade', 8.2, 3.7], ['terrace', 4.5, 3.5], ['tower', 2.8, 2.8]], works: [['shell', 7, 4.5], ['pipes', 4.4, 5.6], ['ruin', 5.6, 2.9]] };

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], neg = a => [-a[0], -a[1], -a[2]];
// the turn that takes x, y, z of a box to these three directions (they must be a right hand)
function quat(x, y, z) {
  const t = x[0] + y[1] + z[2]; if (t > 0) { const s = Math.sqrt(t + 1) * 2; return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
  if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
}
// a place and a turn on the ground: p(x, h, z) a point of it in the world, d(x, z) a direction
const place = (cx, cz, yaw, y) => { const c = Math.cos(yaw), s = Math.sin(yaw), M = { x: cx, z: cz, y, p: (x, h, z) => [cx + x * c - z * s, y + h, cz + x * s + z * c], d: (x, z) => [x * c - z * s, 0, x * s + z * c] }; M.q = quat(M.d(1, 0), UP, M.d(0, 1)); return M; };
// how far (x, z) is outside a lot: a rectangle on the ground, from -a0 to a1 along u and from -b0 to b1 along n (99: more than 12 m)
const lot = l => { l.far = (Math.hypot(Math.max(l.a0, l.a1), Math.max(l.b0, l.b1)) + 12) ** 2; return l; };
const beside = (l, x, z) => { const dx = x - l.x, dz = z - l.z; if (dx * dx + dz * dz > l.far) return 99; const p = dx * l.u[0] + dz * l.u[1], q = dx * l.n[0] + dz * l.n[1]; return Math.hypot(Math.max(-l.a0 - p, p - l.a1, 0), Math.max(-l.b0 - q, q - l.b1, 0)); };

// ---- openings, in a slab's own (u, v). f < 0 inside; us, vs: lines the grid should have, so that square corners come out square; cu, cv, a, b: the middle and half sizes of the rectangle one flies through
const rect = (cu, cv, a, b) => ({ cu, cv, a, b, us: [cu - a, cu + a], vs: [cv - b, cv + b], f: (u, v) => Math.max(Math.abs(u - cu) - a, Math.abs(v - cv) - b) });
// the same with an arched head of radius R (R = a: a round arch; more: a flatter one)
const head = (cu, cv, a, b, R) => ({ cu, cv, a, b, us: [cu - a, cu + a], vs: [cv - b], f: (u, v) => Math.max(Math.abs(u - cu) - a, cv - b - v, v > cv + b - R ? Math.hypot(u - cu, v - (cv + b - R)) - R : -9) });
// an opening that goes on down to the ground
const door = O => ({ ...O, vs: O.vs.filter(v => v > O.cv), f: (u, v) => v < O.cv ? Math.abs(u - O.cu) - O.a : O.f(u, v) });
// where a piece fell out: a ragged hole
const bite = (n2, cu, cv, R, s) => ({ cu, cv, a: R * 0.6, b: R * 0.6, rough: 1, us: [], vs: [], f: (u, v) => { const x = u - cu, y = v - cv, l = Math.hypot(x, y) || 1; return l - R * (1 + 0.3 * n2(x / l * 1.6 + s, y / l * 1.6) + 0.14 * n2(x / l * 4.3, y / l * 4.3 + s)); } });
// the grid's lines from 0 to n, about g apart, with the wished ones among them
function lines(n, g, extra) {
  const m = Math.max(1, Math.ceil(n / g)), l = Array.from({ length: m + 1 }, (_, i) => [n * i / m, 0]);
  for (const e of extra) { if (e < 0.03 || e > n - 0.03 || l.some(x => Math.abs(x[0] - e) < 1e-6)) continue; let b = -1, bd = g * 0.3; l.forEach((x, i) => { const d = Math.abs(x[0] - e); if (!x[1] && x[0] > 0 && x[0] < n && d < bd) { bd = d; b = i; } }); if (b >= 0) l[b] = [e, 1]; else l.push([e, 1]); }
  return l.map(x => x[0]).sort((a, b) => a - b);
}

// corners and triangles of one thing, before they go into the bark's cells
class Mesh {
  constructor() { this.p = []; this.n = []; this.t = []; this.c = []; this.i = []; this.h = []; }
  v(p, n, u, v, c) { const k = this.p.length / 3; this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.t.push(u, v); this.c.push(c[0], c[1], c[2], 0); return k; }
  at(k) { return [this.p[k * 3], this.p[k * 3 + 1], this.p[k * 3 + 2]]; }
  // a triangle that looks along w (its corners are turned if need be); none if it has no area. hard: one hits it
  tri(a, b, c, w, hard = false) {
    const P = this.p, ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    if (x * x + y * y + z * z < 1e-10) return false; if (hard) this.h.push(this.i.length); if (x * w[0] + y * w[1] + z * w[2] < 0) this.i.push(a, c, b); else this.i.push(a, b, c); return true;
  }
  // into the cells, each triangle where its middle lies (so no cell grows wider than it should)
  flush(skin, surf, solids) {
    const { p, n, t, c, i } = this, G = new Map();
    for (let k = 0; k < i.length; k += 3) { const b = skin.cell(surf, (p[i[k] * 3] + p[i[k + 1] * 3] + p[i[k + 2] * 3]) / 3, (p[i[k] * 3 + 2] + p[i[k + 1] * 3 + 2] + p[i[k + 2] * 3 + 2]) / 3); let g = G.get(b); if (!g) G.set(b, g = { m: new Map(), l: [] }); for (let e = 0; e < 3; e++) { const v = i[k + e]; if (!g.m.has(v)) g.m.set(v, g.m.size); g.l.push(v); } }
    for (const [b, g] of G) { b.room(g.m.size, g.l.length); const at = b.nv; for (const [v, k] of g.m) { const o = at + k; b.pos[o * 3] = p[v * 3] - skin.ox; b.pos[o * 3 + 1] = p[v * 3 + 1]; b.pos[o * 3 + 2] = p[v * 3 + 2] - skin.oz; for (let e = 0; e < 3; e++) b.nor[o * 3 + e] = n[v * 3 + e]; b.uv[o * 2] = t[v * 2]; b.uv[o * 2 + 1] = t[v * 2 + 1]; for (let e = 0; e < 4; e++) b.col[o * 4 + e] = c[v * 4 + e]; } for (const v of g.l) b.idx[b.ni++] = at + g.m.get(v); b.nv += g.m.size; }
    skin.tris += i.length / 3; skin.kinds.ruins = (skin.kinds.ruins || 0) + i.length / 3;
    if (solids) for (const k of this.h) solids.tri(this.at(i[k]), this.at(i[k + 1]), this.at(i[k + 2]), STONE);
    return i.length / 3;
  }
}

export class Ruins {
  constructor(seed, land) { Object.assign(this, { r: rng(seed, 'ruins'), land, kind: land.arena.ruins, look: LOOK[land.arena.ruins], n2: land.nz.n2, n3: land.nz.n3, lots: [], sites: [], slabs: [], blocks: [], drums: [], free: [], airs: [], trees: [], roots: [], heaps: [], pads: [], perch: [], hang: [], feet: [], stats: { tris: 0, boxes: 0, hard: 0, roots: 0, blocks: 0, opens: [] } }); }

  // ================================================================ the plan (called by makePlan, in this order: claim, level, lay)
  // may a tree stand here? Not within `pad` of anything of stone
  built(x, z, pad) { for (const l of this.lots) if (beside(l, x, z) < pad) return true; return false; }
  // is this spot of the ground under a wall or a platform? (nothing is planted there)
  stone(x, z) { for (const l of this.pads) if (beside(l, x, z) < 0.12) return true; return false; }

  // which windows of the routes become stone, and how wide their walls may be: a wall must leave every way free but its own. Then the ground for the buildings. flat: the ways from above, road(x, z): metres to the nearest
  claim(routes, wins, road) {
    const r = this.r, land = this.land, flat = routes.flatMap(R => R.flat.map(p => [p[0], p[1], p[2], R.room + 0.9])); for (const W of wins) flat.push([W.x, W.z, W, 3.4]);
    wins.forEach((W, i) => {
      const make = MAKES[i]; if (!make || W.fig) return; const span = make === 'bridge', a = W.a + 0.125, T = span ? 2.3 : this.look.T * (W.up > 5 ? 1.3 : 1), tall = make === 'gate' && W.up > 2.8; let h = [span ? 11 : r.in(3.2, 5), span ? 11 : r.in(3.2, 5)], ret = tall ? r.in(2.8, 3.8) : 0; const dir = r.sign(), least = a + (span ? 1.6 : 1.1);
      const fits = () => { for (const p of flat) { const dx = p[0] - W.x, dz = p[1] - W.z, pu = dx * W.u[0] + dz * W.u[2], pn = dx * W.n[0] + dz * W.n[2], m = p[3]; if (p[2] === W || Math.abs(pu) < a + 0.4 && Math.abs(pn) < 7) continue;
        if (pn < Math.min(0, dir * ret) - T / 2 - m || pn > Math.max(0, dir * ret) + T / 2 + m || pu < -h[0] - m || pu > h[1] + m) continue; if (ret && Math.abs(pn) > T / 2 + m) { ret = 0; return fits(); }          // only its side walls are in the way: it does without
        h[pu < 0 ? 0 : 1] = Math.abs(pu) - m; if (Math.abs(pu) - m < least) return false; } return true; };
      if (!fits()) return;
      if (!span) for (const s of [0, 1]) for (let p = a; p < h[s]; p += 0.5) { const e = s ? p : -p, [d, w] = land.stream(W.x + W.u[0] * e, W.z + W.u[2] * e); if (d < w + 0.8) { h[s] = p - 0.4; break; } } if (Math.min(h[0], h[1]) < least) return;
      if (ret && Math.min(h[0], h[1]) < a + 1.9) ret = 0;
      W.make = make; W.kind = 'stone'; W.a += 0.125; W.b += 0.125; W.stone = { h, ret, dir, T }; this.lots.push(lot({ x: W.x, z: W.z, u: [W.u[0], W.u[2]], n: [W.n[0], W.n[2]], a0: h[0], a1: h[1], b0: T / 2 - Math.min(0, dir * ret), b1: T / 2 + Math.max(0, dir * ret) }));
    });
    // the buildings: the best ground for each in turn. Clear of the ways by 3 m and their room, of the stream, the start and each other, level, and not too far out
    const S = [-5, 50];
    for (const [what, hx, hz] of SITES[this.kind]) { let best = null; const far = Math.hypot(hx, hz), at = (x, z, k) => lot({ x, z, u: [Math.cos(k * Math.PI / 8), Math.sin(k * Math.PI / 8)], n: [-Math.sin(k * Math.PI / 8), Math.cos(k * Math.PI / 8)], a0: hx, a1: hx, b0: hz, b1: hz });
      for (let x = -69; x <= 69; x += 3) for (let z = -69; z <= 69; z += 3) { if (Math.hypot(x, z) + far > 74 || Math.hypot(x - S[0], z - S[1]) < 25 + far) continue; const rd = road(x, z); if (rd < Math.min(hx, hz) + 4.6) continue; const [sd, sw] = land.stream(x, z); if (sd < sw + 6 + Math.min(hx, hz)) continue; const by = rd < far + 5.6 ? flat.filter(p => (p[0] - x) ** 2 + (p[1] - z) ** 2 < (far + 5.6) ** 2) : [];
        for (let k = 0; k < 8; k++) { const l = at(x, z, k), P = [-1, 0, 1].flatMap(p => [-1, 0, 1].map(q => [x + l.u[0] * p * hx + l.n[0] * q * hz, z + l.u[1] * p * hx + l.n[1] * q * hz]));
          if (by.some(p => beside(l, p[0], p[1]) < p[3] + 1.9)) continue; if (this.lots.some(o => P.some(p => beside(o, p[0], p[1]) < 8) || beside(l, o.x, o.z) < 8)) continue; if (P.some(p => { const [d, w] = land.stream(p[0], p[1]); return d < w + 6; })) continue;
          const ys = P.map(p => land.height(p[0], p[1])), score = -0.035 * Math.hypot(x, z) - 0.9 * (Math.max(...ys) - Math.min(...ys)) - 0.05 * rd + 0.4 * this.n2(x * 0.37 + k, z * 0.37); if (!best || score > best.score) best = { score, l, k }; } }
      if (best) { this.lots.push(best.l); this.sites.push({ what, x: best.l.x, z: best.l.z, yaw: best.k * Math.PI / 8, lot: best.l }); } }
    return this;
  }
  // level ground under each building and a little way round it, so that its doors open onto something
  level() {
    const land = this.land, h = land.h, N = land.n;
    for (const s of this.sites) { const l = s.lot, ys = []; for (let p = -1; p <= 1; p += 0.5) for (let q = -1; q <= 1; q += 0.5) ys.push(land.height(l.x + l.u[0] * p * l.a0 + l.n[0] * q * l.b0, l.z + l.u[1] * p * l.a0 + l.n[1] * q * l.b0)); ys.sort((a, b) => a - b); s.y = ys[ys.length >> 1];
      const R = Math.hypot(l.a0, l.b0) + 10, at = v => Math.round((v + EDGE) / STEP); for (let k = Math.max(0, at(l.z - R)); k <= Math.min(N - 1, at(l.z + R)); k++) for (let i = Math.max(0, at(l.x - R)); i <= Math.min(N - 1, at(l.x + R)); i++) { const x = -EDGE + i * STEP, z = -EDGE + k * STEP, w = 1 - smooth(3.5, 9.5, beside(l, x, z)); if (w > 0) h[k * N + i] = lerp(h[k * N + i], s.y + 0.05 * this.n2(x / 2.3, z / 2.3 + 5), w); } }
  }
  // everything in full, once the windows have their heights: the walls round the routes' stone windows, the buildings, the openings of those that count as windows (appended to wins), the air all of it needs, the trees that stand in and on it.
  // tree(x, z, R, H, y): plants one (y: the height of its foot, or null for the ground)
  lay(wins, keep, tree) {
    const { r, land } = this; this.keep = keep;
    for (const W of wins.slice()) if (W.stone) this[W.make === 'bridge' ? 'bridge' : 'gate'](W);
    for (const s of this.sites) this[s.what](place(s.x, s.z, s.yaw, s.y));
    const ball = (W, p, q, d, m) => keep.add(W.c[0] + W.u[0] * p + W.v[0] * q + W.n[0] * d, W.c[1] + W.u[1] * p + W.v[1] * q + W.n[1] * d, W.c[2] + W.u[2] * p + W.v[2] * q + W.n[2] * d, m);
    for (const W of this.free) { W.up = W.c[1] - land.deck(W.x, W.z); wins.push(W); const m = Math.min(W.a, W.b), e = Math.max(W.a, W.b) - m; for (const d of [-4, -2.8, -1.6, -0.6, 0.6, 1.6, 2.8, 4]) { ball(W, 0, 0, d, m); if (e > 0.1) for (const s of [-1, 1]) W.a > W.b ? ball(W, s * e, 0, d, m * 0.97) : ball(W, 0, s * e, d, m * 0.97); } }
    for (const W of wins) if (W.kind === 'stone' && W.n[1] === 0) for (const d of [-1.2, 0, 1.2]) for (const s of [-1, 1]) for (const t of [-1, 1]) ball(W, s * W.a * 0.56, t * W.b * 0.56, d, Math.min(W.a, W.b) * 0.42);          // the corners of a square opening too: stone leaves no air to spare
    for (const [a, b, m] of this.airs) { const L = hyp(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.ceil(L / 0.7); for (let i = 0; i <= n; i++) keep.add(lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n), lerp(a[2], b[2], i / n), m); }
    for (const t of this.trees) { let x = t.x, z = t.z, y = null; if (t.S) { const v = this.topAt(t.S, t.u); if (v === null) continue; [x, y, z] = t.S.at(t.u, v - 0.3, 0); } const y0 = y ?? land.height(x, z); let ok = true; for (let e = 1; e < t.H * 0.8; e += 1.5) if (keep.d(x, y0 + e, z) < t.R + 0.3) ok = false; if (!ok) continue;
      tree(x, z, t.R, t.H, y); if (t.S) for (let k = 0; k < t.n; k++) this.roots.push({ S: t.S, u: t.u + (k - (t.n - 1) / 2) * t.R * 0.9 + r.bell() * 0.1, side: k % 2 ? 1 : -1, q: t.R * r.in(0.34, 0.5) }); }
  }

  // ---- the parts a building is put together from
  rag(len) { const s = this.r() * 90, n2 = this.n2; return t => sat(0.5 + 0.85 * n2(t / len + s, s * 1.3 + 2) + 0.3 * n2(t / (len * 0.31) + 7, s)) ** 1.5; }          // 0..1 along a broken edge
  add(S) {
    const { o, U, V, N } = S; S.opens ||= []; S.tops = []; S.surf ??= this.look.wall; S.occ ||= [1, 1, 0.7]; S.tu = this.r() * 20; S.tv = this.r() * 20;
    S.at = (u, v, d = 0) => [o[0] + U[0] * u + V[0] * v + N[0] * d, o[1] + U[1] * u + V[1] * v + N[1] * d, o[2] + U[2] * u + V[2] * v + N[2] * d];
    S.f = (u, v) => { let d = S.out(u, v); for (const O of S.opens) { const e = -O.f(u, v); if (e > d) d = e; } return d; };
    S.mid = S.at(S.L / 2, S.H / 2); S.far = Math.hypot(S.L, S.H) / 2 + S.T; this.slabs.push(S);
    if (V[1] > 0.7 || o[1] - S.T / 2 < this.land.height(S.mid[0], S.mid[2]) + 0.9) this.pads.push(lot({ x: o[0], z: o[2], u: [U[0], U[2]], n: V[1] > 0.7 ? [N[0], N[2]] : [V[0], V[2]], a0: 0, a1: S.L, b0: V[1] > 0.7 ? S.T / 2 : 0, b1: V[1] > 0.7 ? S.T / 2 : S.H }));
    return S;
  }
  // a wall from (x0, z0) to (x1, z1) of a building, its foot at height yb, H high at most, T thick. o: top(u): how high it still stands, e0(v), e1(v): how much is gone at its two ends. Its N looks to the right of the way it runs
  wall(M, x0, z0, x1, z1, yb, H, T, o = {}) {
    const L = Math.hypot(x1 - x0, z1 - z0), U = M.d((x1 - x0) / L, (z1 - z0) / L), top = o.top || (() => H), e0 = o.e0 || (() => 0), e1 = o.e1 || (() => 0);
    return this.add({ o: M.p(x0, yb, z0), U, V: UP, N: [U[2], 0, -U[0]], L, H, T, out: (u, v) => Math.max(e0(v) - u, u - L + e1(v), v - top(u)), ...o });
  }
  // a floor, a roof or a step: lying flat, its middle at height y. rag: how much its four edges are broken (u = 0, u = L, v = 0, v = H)
  floor(M, x0, z0, x1, z1, y, T, o = {}) {
    const L = x1 - x0, H = z1 - z0, g = (o.rag || [0, 0, 0, 0]).map(a => { const R = this.rag(1.9), b = a > 2 ? a * 0.6 : 0; return t => a ? b + (a - b) * R(t) : 0; });
    return this.add({ o: M.p(x0, y, z0), U: M.d(1, 0), V: M.d(0, 1), N: UP, L, H, T, shut: true, occ: [1, 0.55, 0.7], out: (u, v) => Math.max(g[0](v) - u, u - L + g[1](v), g[2](u) - v, v - H + g[3](u)), ...o });
  }
  box(M, x, y, z, hx, hy, hz, o = {}) { this.blocks.push([M.p(x, y, z), [hx, hy, hz], M.q, o.surf ?? this.look.wall, o]); }
  // an opening that counts as a window: of a slab, or any (c, n, u, v, half sizes)
  win(S, O, level, make) { O.W = this.pass(S.at(O.cu, O.cv), S.N, S.U, S.V, O.a, O.b, level, make); }
  pass(c, n, u, v, a, b, level, make) { const W = { x: c[0], z: c[2], y: c[1], c, n, u, v, n0: n, u0: u, a, b, make, kind: 'stone', level, side: 1, route: -1 }; this.free.push(W); return W; }
  // how high a wall still stands at u (in its own v), or null where it is gone
  topAt(S, u) { for (let v = S.H; v > 0; v -= 0.06) if (S.f(u, v) < 0) return v; return null; }
  // is wood of radius q at p in an opening (of any slab but `not`)? Exactly, as Glazier.blocks does it for a gap: the kept air is too coarse for this
  inOpen(p, q, not = null) {
    for (const S of this.slabs) { if (S === not || !S.opens.length) continue; const x = p[0] - S.o[0], y = p[1] - S.o[1], z = p[2] - S.o[2], d = x * S.N[0] + y * S.N[1] + z * S.N[2]; if (Math.abs(d) > S.T / 2 + 4.3 + q) continue; const u = x * S.U[0] + y * S.U[1] + z * S.U[2], v = x * S.V[0] + y * S.V[1] + z * S.V[2];
      for (const O of S.opens) if (Math.abs(d) < S.T / 2 + q + (O.W ? 4.3 : 0.5) && O.f(u, v) < q + 0.07) return true; } return false;
  }

  // ---- on the routes
  // a wall with one opening, round a window of a route: a door down to the ground, or a window higher up; a tall one has side walls, so it is the corner of something that still stands
  gate(W) {
    const { r, land, look } = this, { h, ret, dir, T } = W.stone, U = W.u, N = W.n, L = h[0] + h[1], cu = h[0], a = W.a, b = W.b; let g0 = 1e9; for (let u = -h[0]; u <= h[1]; u += 0.5) for (const d of ret ? [0, dir * ret] : [0]) g0 = Math.min(g0, land.height(W.x + U[0] * u + N[0] * d, W.z + U[2] * u + N[2] * d));
    const y0 = g0 - 0.7, cv = W.c[1] - y0, over = r.in(1.3, 2.2) * (W.up > 5 ? 1.25 : 1), top = cv + b + over, R = this.rag(2.4), E0 = this.rag(1.7), E1 = this.rag(1.7), fall = ret ? 0 : r.in(0.6, 2.6), am = Math.min(1.5, over * 0.8), ea = [r.in(0.5, 1.5), r.in(0.5, 1.5)];
    const S = this.add({ o: [W.c[0] - U[0] * cu, y0, W.c[2] - U[2] * cu], U, V: UP, N, L, H: top + 0.1, T, out: (u, v) => { const t = Math.max(top - am * R(u) - fall * Math.abs(u - cu) / Math.max(h[0], h[1]), Math.abs(u - cu) < a + 0.8 ? cv + b + 0.6 : 0); return Math.max(ret ? -u : ea[0] * E0(v) - u, ret ? u - L : u - L + ea[1] * E1(v), v - t); } });
    let O = this.kind === 'temple' ? head(cu, cv, a, b, Math.max(a * 1.08, a * a / (1.5 * b) + 0.375 * b)) : rect(cu, cv, a, b); if (W.make === 'door') O = door(O); O.W = W; S.opens.push(O);
    if (ret) for (const e of [0, 1]) { const len = ret * r.in(0.8, 1.1), G = this.rag(1.6), F = this.rag(1.9), drop = r.in(0.25, 0.6) * top, D = dir > 0 ? N : neg(N); this.add({ o: S.at(e ? L - T / 2 : T / 2, 0, dir * (T / 2 - 0.05)), U: D, V: UP, N: [D[2], 0, -D[0]], L: len, H: top + 0.1, T, out: (u, v) => Math.max(-u, u - len + 1.3 * F(v), v - (top - am * G(u) - drop * smooth(0.4, len, u))) }); }
    if (look.lush === 1 && r() < (ret ? 0.75 : 0.45)) this.trees.push({ S, u: cu + r.sign() * r.in(a + 0.7, Math.max(a + 0.8, Math.min(h[0], h[1]) - 0.6)), R: r.in(0.17, 0.24), H: r.in(11, 14), n: r.int(4, 6) });
    for (let i = r.int(1, 3); i > 0; i--) this.roots.push({ S, u: r.in(0.5, L - 0.5), side: r.sign(), q: r.in(0.035, 0.075) * (0.6 + 0.4 * look.lush) });
    if (!ret) for (const e of [0, 1]) this.heaps.push([...S.at(e ? L + 0.3 : -0.3, 0, r.bell()), 1.9, r.int(3, 6), 0.34]);
  }
  // across the stream: an arch one flies under, a smaller one beside it where there is room, the deck broken off where it does not reach the bank
  bridge(W) {
    const { r, land } = this, { h, T } = W.stone, U = W.u, N = W.n, a = W.a, b = W.b, deck = W.c[1] + b + 0.8, reach = s => { for (let p = a + 1; p < h[s]; p += 0.25) { const e = s ? p : -p; if (land.height(W.x + U[0] * e, W.z + U[2] * e) > deck - 0.3) return [Math.min(h[s], p + 1.5), 0]; } return [h[s], 1]; }, [h0, b0] = reach(0), [h1, b1] = reach(1), L = h0 + h1, cu = h0;
    let g0 = 0; for (let u = -h0; u <= h1; u += 0.5) g0 = Math.min(g0, land.height(W.x + U[0] * u, W.z + U[2] * u)); const y0 = g0 - 0.8, cv = W.c[1] - y0, H = deck - y0 + 0.3, E0 = this.rag(1.2), E1 = this.rag(1.2), R = this.rag(3);
    const S = this.add({ o: [W.c[0] - U[0] * cu, y0, W.c[2] - U[2] * cu], U, V: UP, N, L, H: H + 0.05, T, surf: this.look.bridge, strips: 4, out: (u, v) => Math.max(b0 ? 0.4 + 1.5 * E0(v) - u : -u, b1 ? u - L + 0.4 + 1.5 * E1(v) : u - L, v - (H - 0.3 * ((u - cu) / Math.max(h0, h1)) ** 2 - 0.12 * R(u))) });
    const O = door(head(cu, cv, a, b, Math.max(a * 1.08, a * a / (1.5 * b) + 0.375 * b))); O.W = W; S.opens.push(O);
    for (const s of [-1, 1]) { const a2 = 1.1, c2 = cu + s * (a + 1.05 + a2); if (c2 - a2 > 1.6 && c2 + a2 < L - 1.6) S.opens.push(door(head(c2, cv - 0.2, a2, b * 0.9, a2 * 1.15))); }
    for (let i = 0; i < 3; i++) this.roots.push({ S, u: r.in(1, L - 1), side: r.sign(), q: r.in(0.04, 0.08) });
    for (const s of [-1, 1]) this.heaps.push([W.c[0] + N[0] * s * (T / 2 + 2.2) + U[0] * r.bell() * 2, 0, W.c[2] + N[2] * s * (T / 2 + 2.2) + U[2] * r.bell() * 2, 2.6, r.int(4, 7), 0.4, 1]);
  }

  // ---- off the routes: the temple
  // a hall that has lost its roof: gables at both ends with a door in each, windows along the sides that face each other, one corner fallen in, a tree standing where the roof was
  hall(M) {
    const { r } = this, T = this.look.T, f0 = 0.6, Hs = f0 + r.in(5.3, 6.1), Hg = Hs + 1.9, zi = 4 - T + 0.05, R = [0, 1, 2, 3, 4, 5].map(() => this.rag(2.4)), gable = k => u => Hs - 0.25 + (Hg - Hs) * (1 - Math.abs(u - zi) / zi) - 0.8 * R[k](u);
    const A = this.wall(M, -6, -4 + T / 2, 6, -4 + T / 2, -f0, Hs + 0.1, T, { top: u => Hs - 0.9 * R[0](u) - (Hs - f0 - 0.4) * smooth(7.1, 10.3, u), e1: v => 1.3 * R[1](v), occ: [1, 0.82, 0.7] }), B = this.wall(M, -6, 4 - T / 2, 6, 4 - T / 2, -f0, Hs + 0.1, T, { top: u => Hs - 0.9 * R[2](u), occ: [0.82, 1, 0.7] });
    const C = this.wall(M, -6 + T / 2, -zi, -6 + T / 2, zi, -f0, Hg + 0.1, T, { top: gable(3), occ: [0.82, 1, 0.7] }), D = this.wall(M, 6 - T / 2, -zi, 6 - T / 2, zi, -f0, Hg + 0.1, T, { top: u => gable(4)(u) - 2.4 * (1 - smooth(0, 1.5, u)), e0: v => 0.8 * R[5](v), occ: [1, 0.82, 0.7] });
    [-3.2, 0, 3.2].forEach((x, k) => { const cv = f0 + 2.55; if (k < 2) for (const S of [A, B]) { const O = head(6 + x, cv, 0.75, 1.05, 0.82); S.opens.push(O); this.win(S, O, 2, 'gate'); } else B.opens.push(head(6 + x, cv, 0.7, 1.05, 0.7)); });
    for (const S of [C, D]) { const O = door(head(zi, f0 + 1.65, 1.3, 1.65, 1.42)); S.opens.push(O); this.win(S, O, 1, 'door'); }
    this.airs.push([M.p(-10.5, 1.65, 0), M.p(10.5, 1.65, 0), 1.3], [M.p(-3.2, 2.55, -8.5), M.p(-3.2, 2.55, 8.5), 0.75], [M.p(0, 2.55, -8.5), M.p(0, 2.55, 8.5), 0.75]);
    const t = M.p(4.1, 0, -2.3); this.trees.push({ x: t[0], z: t[2], R: 0.3, H: r.in(20, 23) }, { S: B, u: 4.4, R: 0.22, H: 13, n: 6 });
    this.roots.push({ S: C, u: r.in(0.5, 1.3), side: -1, q: 0.06 }, { S: B, u: r.in(8.6, 11), side: -1, q: 0.07 }, { S: A, u: r.in(0.6, 2), side: 1, q: 0.05 });
    this.heaps.push([...M.p(5.2, 0, -3.5), 3.2, 11, 0.42], [...M.p(3.5, 0, -5), 2, 4, 0.36]);
  }
  // a tower, hollow, open at the top to dive into: a door and a breach to fly through at its foot, windows that face each other higher up, one corner of its top gone
  tower(M) {
    const { r, n2 } = this, T = this.look.T, f0 = 0.6, h = 2.8, zi = h - T + 0.05, H = f0 + r.in(11.4, 12.1), R = [0, 1, 2, 3].map(() => this.rag(1.7));
    const Wt = this.wall(M, -h + T / 2, -h, -h + T / 2, h, -f0, H + 0.1, T, { top: u => H - 0.9 * R[0](u), occ: [0.75, 1, 0.7] }), Et = this.wall(M, h - T / 2, -h, h - T / 2, h, -f0, H + 0.1, T, { top: u => H - 0.9 * R[1](u) - 2.6 * smooth(3.7, 5.6, u), occ: [1, 0.75, 0.7] });
    const St = this.wall(M, -zi, -h + T / 2, zi, -h + T / 2, -f0, H + 0.1, T, { top: u => H - 0.9 * R[2](u), occ: [1, 0.75, 0.7] }), Nt = this.wall(M, -zi, h - T / 2, zi, h - T / 2, -f0, H + 0.1, T, { top: u => H - 0.9 * R[3](u) - 2.6 * smooth(2 * zi - 1.9, 2 * zi, u), occ: [0.75, 1, 0.7] });
    for (const S of [Wt, Et]) { const O = door(head(h, f0 + 1.5, 1.2, 1.5, 1.34)), Q = head(h, f0 + 9.3, 0.72, 0.95, 0.78); S.opens.push(O, Q); this.win(S, O, 1, 'door'); this.win(S, Q, 2, 'gate'); } Wt.opens.push(bite(n2, h + 0.4, f0 + 1.2, 1.75, r() * 50));
    for (const S of [St, Nt]) { const O = head(zi, f0 + 5.6, 0.75, 1.0, 0.82); S.opens.push(O); this.win(S, O, 2, 'gate'); }
    this.pass(M.p(0, H - f0 - 1.4, 0), [0, -1, 0], M.d(1, 0), M.d(0, 1), 1.75, 1.75, 3, 'dive');
    this.airs.push([M.p(0, 0.9, 0), M.p(0, H + 4.5, 0), 1.6], [M.p(-7.3, 1.5, 0), M.p(7.3, 1.5, 0), 1.2], [M.p(-7.3, 9.3, 0), M.p(7.3, 9.3, 0), 0.72], [M.p(0, 5.6, -7.3), M.p(0, 5.6, 7.3), 0.75]);
    this.trees.push({ S: Wt, u: 0.9, R: 0.2, H: 12, n: 6 }); this.roots.push({ S: St, u: r.in(0.6, 3.2), side: 1, q: 0.06 }, { S: Et, u: r.in(0.6, 2), side: 1, q: 0.05 }, { S: Nt, u: r.in(0.5, 1.6), side: -1, q: 0.05 });
    this.heaps.push([...M.p(-4.4, 0, 1.6), 2.2, 8, 0.4], [...M.p(4, 0, 4), 2.2, 6, 0.4]);
  }
  // two rows of columns on a platform, a lintel left on some: one flies between the rows, or across under a lintel
  colonnade(M) {
    const { r } = this, surf = this.look.wall, top = 0.35, Hc = r.in(4.1, 4.5), xs = [-6.8, -3.4, 0, 3.4, 6.8], full = { '-1': [1, 1, 1, 0.42, 1], 1: [0.3, 1, 1, 1, 0.6] }, yt = top + 0.3 + Hc + 0.32;
    this.floor(M, -8.2, -3.7, 8.2, 3.7, top - 0.25, 0.5, { rag: [0.5, 0.5, 0.4, 0.4] });
    for (const s of [-1, 1]) { const z = s * 2.2; xs.forEach((x, k) => { const f = full[s][k]; this.box(M, x, top + 0.15, z, 0.62, 0.15, 0.62); this.drums.push([M.p(x, top + 0.3, z), M.p(x, top + 0.3 + Hc * f, z), 0.44, { surf, solid: 'cyl' }]); if (f === 1) this.box(M, x, top + 0.3 + Hc + 0.16, z, 0.6, 0.16, 0.6); });
      for (let k = 0; k < 4; k++) if (full[s][k] === 1 && full[s][k + 1] === 1) { this.box(M, xs[k] + 1.7, yt + 0.3, z, 1.7, 0.3, 0.5, { perch: 3 }); if (k === 1 || s < 0 && k === 0) this.pass(M.p(xs[k] + 1.7, yt - 1.75, z), M.d(0, 1), M.d(1, 0), UP, 1.2, 1.75, 1, 'bay'); } }
    this.drums.push([M.p(4.5, top + 0.43, -0.5), M.p(6.5, top + 0.43, 0.4), 0.44, { surf, solid: 'tri' }], [M.p(-7.6, 0.36, 4.7), M.p(-9.0, 0.36, 5.5), 0.44, { surf, solid: 'tri' }]);
    this.heaps.push([...M.p(2, 0, 4.9), 2.4, 5, 0.36], [...M.p(-6.8, 0, 3.4), 1.6, 3, 0.4]);
  }
  // three broad steps, and on them a gateway that leads nowhere any more
  terrace(M) {
    const { r } = this, T = this.look.T, f0 = 0.3, Hh = f0 + r.in(4.6, 5.2), R = this.rag(1.5), E = this.rag(1.4); [[4.5, 3.5], [3.4, 2.5], [2.4, 1.6]].forEach(([hx, hz], k) => this.floor(M, -hx, -hz, hx, hz, 0.45 * k + 0.2, 0.5, { rag: [0.45, 0.45, 0.4, 0.4] }));
    const S = this.wall(M, -2.4, 0, 2.4, 0, 1.35 - f0, Hh + 0.1, T, { top: u => Hh - 0.7 * R(u) - 1.2 * smooth(3.5, 4.8, u), e1: v => 0.45 * E(v) }); S.floorV = f0; const O = door(head(2.4, f0 + 1.6, 1.25, 1.6, 1.36)); S.opens.push(O); this.win(S, O, 1, 'door');
    this.trees.push({ S, u: 0.65, R: 0.2, H: 12, n: 5 }); this.heaps.push([...M.p(3.7, 0, 2.6), 2, 6, 0.4]);
  }

  // ---- off the routes: the works in the winter wood
  // what is left of a building of two floors: columns, a floor with a stair hole and a bay fallen through, walls with rows of windows, half the roof, and in it a hole to dive through to the ground
  shell(M) {
    const { r, n2 } = this, T = this.look.T, f0 = 0.5, H = f0 + 8.1, zi = 4.5 - T + 0.04, R = [0, 1, 2, 3, 4, 5].map(() => this.rag(2.2)), win = (cu, y) => rect(cu, f0 + y, 0.7, 0.75);
    const F = this.wall(M, -7, -4.5 + T / 2, 7, -4.5 + T / 2, -f0, H + 0.1, T, { top: u => H - 0.5 * R[0](u) - 3.6 * smooth(12.4, 13.9, u), e1: v => 1.2 * R[1](v), occ: [1, 0.8, 0.7] }), K = this.wall(M, -7, 4.5 - T / 2, 7, 4.5 - T / 2, -f0, H + 0.1, T, { top: u => H - 0.5 * R[2](u) - 2.4 * smooth(12.6, 13.9, u), e1: v => 0.9 * R[3](v), occ: [0.8, 1, 0.7] });
    const E = this.wall(M, -7 + T / 2, -zi, -7 + T / 2, zi, -f0, H + 0.1, T, { top: u => H - 0.4 * R[4](u), occ: [0.8, 1, 0.7] }); this.wall(M, 7 - T / 2, -zi, 7 - T / 2, zi, -f0, f0 + 0.6, T, { top: u => f0 - 0.2 + 0.7 * R[5](u) });
    for (const S of [F, K]) { const O = door(rect(7, f0 + 1.4, 1.3, 1.4)); S.opens.push(O); this.win(S, O, 1, 'door'); for (const x of [-4.4, 4.4]) { const Q = win(7 + x, 5.55); S.opens.push(Q); this.win(S, Q, 2, 'gate'); } }
    F.opens.push(win(2.6, 1.65), win(11.4, 1.65), win(7, 5.55)); K.opens.push(win(2.6, 1.65), door(rect(11.4, f0 + 1.6, 2.0, 1.7)), bite(n2, 7, f0 + 5.7, 1.5, r() * 50)); for (const z of [-2, 2]) for (const y of [1.65, 5.55]) E.opens.push(win(zi + z, y));
    const e = 0.07, FL = this.floor(M, -7 + e, -4.5 + e, 7 - e, 4.5 - e, 3.75, 0.3, { rag: [0, 1.5, 0, 0] }); FL.opens.push(rect(2.2 - e, 7.3 - e, 1.5, 0.7), rect(11.4 - e, 2.55 - e, 1.25, 1.25), bite(n2, 11.4, 2.55, 1.7, r() * 50));          // (e: its edges stay inside the walls, not in their faces)
    const RF = this.floor(M, -7 + e, -4.5 + e, 7 - e, 4.5 - e, 7.65, 0.3, { rag: [5.5, 0.8, 0, 0] }), O = rect(11.4 - e, 2.55 - e, 1.2, 1.2); RF.opens.push(O); this.win(RF, O, 2, 'dive');
    for (const x of [-6.6, -2.2, 2.2, 6.6]) for (const z of [-3.9, 0, 3.9]) { const t = x < 6 || z < 0 ? 7.5 : z > 0 ? 3.6 : 5.6; this.box(M, x, (t - 0.4) / 2, z, 0.23, (t + 0.4) / 2, 0.23); }
    this.airs.push([M.p(0, 1.4, -9), M.p(0, 1.4, 9), 1.3], [M.p(-4.4, 5.55, -9), M.p(-4.4, 5.55, 9), 0.7], [M.p(4.4, 5.55, -9), M.p(4.4, 5.55, 9), 0.7], [M.p(4.4, 0.9, -1.95), M.p(4.4, 12.2, -1.95), 1.15]);
    const t = M.p(8.8, 0, 1.6); this.trees.push({ x: t[0], z: t[2], R: 0.26, H: 18 }); this.roots.push({ S: E, u: r.in(0.8, 2.4), side: -1, q: 0.05 }, { S: E, u: r.in(5.4, 7.4), side: -1, q: 0.04 }, { S: F, u: r.in(3.6, 5.4), side: 1, q: 0.045 }, { S: K, u: r.in(3.8, 5.6), side: -1, q: 0.05 });
    this.heaps.push([...M.p(7.8, 0, -1.2), 3, 12, 0.36], [...M.p(-1, 0, 6.2), 2, 4, 0.3]);
  }
  // concrete pipes, each wide enough to fly through: three stacked as they were delivered, a fourth where it was dropped
  pipes(M) {
    const { r } = this, ro = 1.28, ri = 1.1, surf = this.look.wall, lay = (x, y, z, len, yaw) => { const c = Math.cos(yaw) * len / 2, s = Math.sin(yaw) * len / 2, a = M.p(x - c, y, z - s), b = M.p(x + c, y, z + s); this.drums.push([a, b, ro, { ri, surf, solid: 'tri', sides: 22 }]); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; };
    for (const [x, y, z] of [[r.in(-0.5, 0.5), ro - 0.06, 0.2], [r.in(-0.5, 0.5), ro - 0.06, 0.24 + 2 * ro], [r.in(-0.4, 0.4), ro - 0.06 + 2.2, 0.22 + ro]]) this.pass(lay(x, y, z, 6, 0), M.d(1, 0), M.d(0, 1), UP, ri, ri, 2, 'pipe');
    lay(0.5, ro - 0.4, -3.7, 4.2, 0.45); for (const z of [-1.0, 3.9]) this.box(M, r.in(-2, 2), 0.1, z, 0.5, 0.16, 0.2);
    const a = M.p(-3.6, 0, -1.4); this.pads.push(lot({ x: a[0], z: a[2], u: [M.d(1, 0)[0], M.d(1, 0)[2]], n: [M.d(0, 1)[0], M.d(0, 1)[2]], a0: 0, a1: 7.2, b0: 0, b1: 5.4 })); this.heaps.push([...M.p(3.6, 0, -4.6), 1.8, 4, 0.3]);
  }
  // a wall that stands alone, a door and windows in it, and the stump of the wall that met it
  ruin(M) {
    const { r } = this, T = this.look.T, f0 = 0.5, H = f0 + r.in(4.3, 4.8), R = [0, 1, 2, 3].map(() => this.rag(2));
    const S = this.wall(M, -5.5, 0, 5.5, 0, -f0, H + 0.1, T, { top: u => H - 1.0 * R[0](u) - 1.7 * smooth(8.9, 11, u), e0: v => 0.8 * R[1](v), e1: v => 1.2 * R[2](v) }), O = door(rect(3.0, f0 + 1.35, 1.25, 1.35)), Q = rect(6.3, f0 + 1.85, 0.75, 0.8);
    S.opens.push(O, Q, rect(8.7, f0 + 1.85, 0.75, 0.8)); this.win(S, O, 1, 'door'); this.win(S, Q, 2, 'gate'); this.wall(M, -0.6, T / 2 - 0.05, -0.6, 2.7, -f0, f0 + 3.2, T, { top: u => f0 + 3.1 - 0.5 * R[3](u) - 2.2 * smooth(0.5, 2.6, u), e1: v => 0.5 * R[3](v + 9) });
    this.roots.push({ S, u: r.in(4.6, 5.3), side: r.sign(), q: 0.05 }, { S, u: r.in(9.6, 10.4), side: r.sign(), q: 0.04 }); this.heaps.push([...M.p(5.4, 0, 0.8), 2.4, 8, 0.34], [...M.p(-5.6, 0, -0.6), 1.6, 4, 0.3]);
  }

  // ================================================================ the building of it (called by growJungle once the trees stand)
  build({ skin, solids, grove }) {
    Object.assign(this, { skin, solids, grove }); const { r, land, keep, look } = this;
    for (const S of this.slabs) this.slab(S); for (const b of this.blocks) this.block(...b); for (const d of this.drums) this.drum(...d);
    for (const o of this.roots) this.root(o.S, o.u, o.side, o.q, 2);
    // fallen blocks: tipped, half in the ground, never in the air of a way or in an opening. [x, y, z, how far round, how many, how big, in the water too]
    for (const [x, , z, R, n, size, wet] of this.heaps) for (let i = 0; i < n; i++) { const a = r() * TAU, e = Math.sqrt(r()) * R, px = x + Math.cos(a) * e, pz = z + Math.sin(a) * e, s = size * r.in(0.55, 1.35), h = [s * r.in(0.8, 1.5), s * r.in(0.5, 0.85), s * r.in(0.6, 1.1)], g = land.height(px, pz), q = standing(unit(r.bell() * 0.4, 1, r.bell() * 0.4), r() * TAU, []), c = [px, g + h[1] * r.in(0.1, 0.7), pz], big = Math.max(...h);
      if (g < land.waterY - 0.1 && !wet || keep.d(c[0], c[1] + big * 0.5, c[2]) < big + 0.3 || this.inOpen(c, big + 0.15)) continue; this.block(c, h, q, look.rubble, { occ: 0.9 }); }
    // what grows on it: ferns and moss on the tops and sills, drapes over the edges and in the openings one does not count, lianas from what stands high, moss at its feet
    for (const S of this.slabs) { const h2 = S.T / 2, wall = S.V[1] > 0.7; let run = 0, high = 0;
      for (const [u, v, len, ny] of S.tops) { const p = S.at(u, v), up = p[1] - land.deck(p[0], p[2]), O = S.opens.find(O => O.W && O.f(u, v) < 0.3); if (up < 0.25) continue;
        if (ny > 0) { run += len; if (run > 0.7 && !O && keep.d(p[0], p[1] + 0.35, p[2]) > 0.1) { run = 0; this.perch.push([...S.at(u + 0.3, v), 0.05, ...S.at(u - 0.3, v), (wall ? 1.5 : 0.5) * look.lush]); if (wall && up > 2.5) for (const s of [-1, 1]) this.hang.push([...S.at(u, v - 0.1, s * (h2 + 0.14)), 0.3 * look.lush]); }
          if (wall && up > 5 && (high += len) > 1.6) { high = 0; const s = r.sign(); grove.anchors.push([...S.at(u, v, s * (h2 + 0.35)), 0.06]); } }
        else if (wall && !O && up > 1.8 && r() < 0.5 * look.lush) this.hang.push([...S.at(u, v - 0.05), 0.7]); }
      if (wall) for (let u = 0.5; u < S.L; u += 1) { const p = S.at(u, 0); this.feet.push([p[0], p[2], h2 + 0.25]); } }
    for (const [c, h, , , o] of this.blocks) if (o.perch) { const M = [1, 0, 0].map((_, k) => qrot(this.blocks.find(b => b[0] === c)[2], [k === 0 ? h[0] : 0, 0, 0], [])), e = M[0]; this.perch.push([c[0] + e[0], c[1] + h[1], c[2] + e[2], 0.05, c[0] - e[0], c[1] + h[1], c[2] - e[2], o.perch * look.lush]); }
    // for tools/test-grow.mjs: points that must be free in every opening, 0.15 m in from its rim, and on the way through those that count
    for (const S of this.slabs) for (const O of S.opens) { const pts = [], h2 = S.T / 2; if (O.rough || O.f(O.cu, O.cv) > -0.2) continue; for (let k = 0; k < 12; k++) { const c = Math.cos(k * TAU / 12), s = Math.sin(k * TAU / 12); let e = 0; while (e < 6 && O.f(O.cu + c * (e + 0.05), O.cv + s * (e + 0.05)) < -0.15) e += 0.05; if (O.cv + s * e > (S.floorV ?? -9) + 0.2) for (const d of [-h2, 0, h2]) pts.push(S.at(O.cu + c * e, O.cv + s * e, d)); } for (const d of O.W ? [-1.5, -h2, 0, h2, 1.5] : [0]) pts.push(S.at(O.cu, O.cv, d)); this.stats.opens.push({ pts, reg: !!O.W }); }
    for (const W of this.free) if (!this.slabs.some(S => S.opens.some(O => O.W === W))) { const at = (p, q, d) => [W.c[0] + W.u[0] * p + W.v[0] * q + W.n[0] * d, W.c[1] + W.u[1] * p + W.v[1] * q + W.n[1] * d, W.c[2] + W.u[2] * p + W.v[2] * q + W.n[2] * d]; this.stats.opens.push({ reg: true, pts: [at(0, 0, -1.5), at(0, 0, 0), at(0, 0, 1.5), at(W.a - 0.2, 0, 0), at(0.2 - W.a, 0, 0), at(0, W.b - 0.2, 0), at(0, 0.2 - W.b, 0)] }); }
  }

  // what lies on stone at p, facing n: [occlusion, moss, damp]. occ: how open it is, drip: metres of wall up to the edge the rain runs off, (su, sv): where on the wall, for the streaks
  tint(p, n, occ, drip = 9, su = 0, sv = 0) {
    const n3 = this.n3, x = p[0], y = p[1], z = p[2], h = Math.max(0, y - this.land.deck(x, z)), q = n3(x * 0.45, y * 0.4, z * 0.45), q2 = n3(x * 2.1, y * 1.7, z * 2.1), side = n[0] * SHADE[0] + n[2] * SHADE[1], up = n[1];
    return [255 * sat(occ * (1 - 0.5 * Math.exp(-h / 0.32)) * (up < 0 ? 1 + 0.35 * up : 1)), 255 * sat(0.85 * Math.max(0, up) + 0.25 * side + 0.6 * Math.exp(-h / 1.5) + 0.55 * Math.exp(-drip / 0.45) + 0.8 * q + 0.3 * q2 - 0.36 + 0.2 * (1 - occ)),
      255 * sat(0.7 * Math.exp(-drip / 1.4) * (0.35 + 1.1 * sat(0.5 + n3(su * 2.3, sv * 0.12, 7.7))) + 0.55 * Math.exp(-h / 0.6) + 0.3 * Math.max(0, -up) + 0.25 * n3(x * 1.7, y * 0.22, z * 1.7) + 0.3 * (1 - occ))];
  }

  // one slab into bark and solids. Also what the light needs of it (skin.wood: rows of thick segments the sun does not pass) and S.tops: its edges that look up or down [u, v, length, +1 or -1]
  slab(S) {
    const { U, V, N, L, H, T, f } = S, { skin, solids } = this, g = S.opens.some(O => O.a < 1 && !O.rough) ? FINE : GRID, h2 = T / 2, wall = V[1] > 0.7, us = lines(L, g, S.opens.flatMap(O => O.us)), vs = lines(H, g, S.opens.flatMap(O => O.vs)), nu = us.length - 1, nv = vs.length - 1, w = nu + 1, NN = w * (nv + 1), F = new Float32Array(NN), drip = new Float32Array(NN).fill(9), M = new Mesh(), back = neg(N), strips = S.strips || 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { let d = f(us[i], vs[j]); if (d > -1e-5 || i === 0 || i === nu || j === nv || S.shut && j === 0) d = Math.max(d, 1e-5); F[j * w + i] = d; }          // its rim is always an edge; its foot is in the ground
    if (wall) for (let i = 0; i <= nu; i++) { let last = 1e9; for (let j = nv; j >= 0; j--) { if (F[j * w + i] >= 0) last = vs[j]; drip[j * w + i] = Math.min(9, last - vs[j]); } }
    const seen = [new Map(), new Map()], corner = (s, key, u, v, dr) => { let k = seen[s].get(key); if (k === undefined) { const p = S.at(u, v, s ? -h2 : h2), n = s ? back : N; seen[s].set(key, k = M.v(p, n, S.tu + u, S.tv + v, this.tint(p, n, S.occ[s], dr, u, v))); } return k; };
    const full = new Uint8Array(nu * nv), some = new Uint8Array(nu * nv), edges = [];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const k = j * w + i, id = [k, k + 1, k + w + 1, k + w], cu = [us[i], us[i + 1], us[i + 1], us[i]], cv = [vs[j], vs[j], vs[j + 1], vs[j + 1]], ek = [NN + k, 2 * NN + k + 1, NN + k + w, 2 * NN + k], poly = []; let n = 0;
      for (let c = 0; c < 4; c++) { const d = (c + 1) % 4, a = F[id[c]], b = F[id[d]]; if (a < 0) { n++; poly.push([id[c], cu[c], cv[c], drip[id[c]], 0]); } if (a < 0 !== b < 0) { const t = a / (a - b); poly.push([ek[c], lerp(cu[c], cu[d], t), lerp(cv[c], cv[d], t), drip[id[a < 0 ? c : d]], a < 0 ? 1 : 2]); } }
      if (!n) continue; some[j * nu + i] = 1; if (n === 4) full[j * nu + i] = 1;
      for (const s of [0, 1]) { const q = poly.map(p => corner(s, p[0], p[1], p[2], p[3])); for (let m = 1; m < q.length - 1; m++) M.tri(q[0], q[m], q[m + 1], s ? back : N, n < 4); }
      poly.forEach((p, m) => { if (p[4] === 1) edges.push([p, poly[(m + 1) % poly.length]]); });
    }
    // the reveals: through the thickness along every edge. Round a curve their normals follow it, at a corner each side keeps its own
    const rev = new Map(), grad = (u, v) => { const e = 0.05, x = f(u + e, v) - f(u - e, v), y = f(u, v + e) - f(u, v - e), l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    for (const [a, b] of edges) {
      const du = b[1] - a[1], dv = b[2] - a[2], len = Math.hypot(du, dv); if (len < 1e-5) continue; const n2 = [dv / len, -du / len], nw = [0, 1, 2].map(k => U[k] * n2[0] + V[k] * n2[1]), occ = S.occ[2];
      const end = e => { const gr = grad(e[1], e[2]), own = gr[0] * n2[0] + gr[1] * n2[1] < 0.82, key = own ? null : e[0]; let q = key !== null && rev.get(key); if (q) return q; const m = own ? n2 : gr, n = [0, 1, 2].map(k => U[k] * m[0] + V[k] * m[1]); q = []; for (let s = 0; s <= strips; s++) { const d = T * s / strips, p = S.at(e[1], e[2], h2 - d); q.push(M.v(p, n, S.tu + e[1] - d * m[0], S.tv + e[2] - d * m[1], this.tint(p, n, occ, n[1] > 0.5 ? 0 : 9, e[1], e[2]))); } if (key !== null) rev.set(key, q); return q; };
      const A = end(a), B = end(b); for (let s = 0; s < strips; s++) { M.tri(A[s], B[s], B[s + 1], nw, true); M.tri(A[s], B[s + 1], A[s + 1], nw, true); }
      if (Math.abs(nw[1]) > 0.6) S.tops.push([(a[1] + b[1]) / 2, (a[2] + b[2]) / 2, len, nw[1] > 0 ? 1 : -1]);
    }
    if (wall) S.tops.sort((p, q) => p[0] - q[0]);
    // what one hits: boxes through the whole thickness wherever a cell is all stone, as few as will do and none longer than 6 m (the cut cells' own triangles went with the mesh)
    const Z = cross(U, V), q = quat(U, V, dot(Z, N) > 0 ? N : back), used = new Uint8Array(nu * nv);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (!full[j * nu + i] || used[j * nu + i]) continue; let i1 = i, j1 = j; while (i1 + 1 < nu && full[j * nu + i1 + 1] && !used[j * nu + i1 + 1] && us[i1 + 2] - us[i] <= 6) i1++;
      for (; j1 + 1 < nv && vs[j1 + 2] - vs[j] <= 6; j1++) { let ok = true; for (let e = i; e <= i1 && ok; e++) ok = full[(j1 + 1) * nu + e] && !used[(j1 + 1) * nu + e]; if (!ok) break; } for (let b = j; b <= j1; b++) used.fill(1, b * nu + i, b * nu + i1 + 1);
      const c = S.at((us[i] + us[i1 + 1]) / 2, (vs[j] + vs[j1 + 1]) / 2); solids.box(c[0], c[1], c[2], (us[i1 + 1] - us[i]) / 2, (vs[j1 + 1] - vs[j]) / 2, h2, q, STONE); this.stats.boxes++; }
    // what the light sees: rows a metre apart of segments at most 2 m long, wherever there is stone
    for (let y = 0.5; y < H; y += 1) { let j = 0; while (j < nv - 1 && vs[j + 1] <= y) j++; for (let i = 0; i < nu; i++) { if (!some[j * nu + i]) continue; let e = i; while (e + 1 < nu && some[j * nu + e + 1] && us[e + 2] - us[i] <= 2) e++; skin.wood.push(...S.at(us[i], y), ...S.at(us[e + 1], y), Math.max(0.56, h2)); i = e; } }
    this.stats.hard += M.h.length; this.stats.tris += M.flush(skin, S.surf, solids);
  }

  // a block: drawn as it is hit
  block(c, h, q, surf, o = {}) {
    const A = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(v => q ? qrot(q, v, []) : v), M = new Mesh(), tu = this.r() * 9, tv = this.r() * 9;
    for (let k = 0; k < 3; k++) for (const s of [-1, 1]) { let a = (k + 1) % 3, b = (k + 2) % 3; if (Math.abs(A[a][1]) > Math.abs(A[b][1])) [a, b] = [b, a]; const n = A[k].map(v => v * s), na = Math.max(1, Math.ceil(2 * h[a] / 0.6)), nb = Math.max(1, Math.ceil(2 * h[b] / 0.6)), id = [];
      for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) { const x = h[a] * (2 * i / na - 1), y = h[b] * (2 * j / nb - 1), p = [0, 1, 2].map(m => c[m] + n[m] * h[k] + A[a][m] * x + A[b][m] * y); id.push(M.v(p, n, tu + x + k * 3.1, tv + y, this.tint(p, n, o.occ ?? 1))); }
      for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) { const e = j * (na + 1) + i; M.tri(id[e], id[e + 1], id[e + na + 2], n); M.tri(id[e], id[e + na + 2], id[e + na + 1], n); } }
    this.stats.tris += M.flush(this.skin, surf); this.solids.box(c[0], c[1], c[2], h[0], h[1], h[2], q, STONE); this.stats.blocks++;
  }
  // a drum from a to b, R thick: a column (solid: 'cyl', which must stand upright) or, with ri, a pipe one can fly through ('tri': one hits its skin)
  drum(a, b, R, { ri = 0, sides = 16, surf, solid }) {
    const M = new Mesh(), L = hyp(b[0] - a[0], b[1] - a[1], b[2] - a[2]), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L, (b[2] - a[2]) / L], e1 = across(d), e2 = cross(d, e1), nr = Math.max(1, Math.ceil(L / 0.55)), tu = this.r() * 9, hit = solid === 'tri';
    const ring = (rad, s, n0) => Array.from({ length: sides + 1 }, (_, i) => { const t = i / sides * TAU, c = Math.cos(t), k = Math.sin(t), m = [0, 1, 2].map(j => e1[j] * c + e2[j] * k), p = [0, 1, 2].map(j => a[j] + d[j] * s + m[j] * rad), n = n0 === 1 ? m : n0 === -1 ? neg(m) : n0; return M.v(p, n, tu + (n0 === 1 || n0 === -1 ? t * R : m[0] * rad + 3), n0 === 1 || n0 === -1 ? s : m[2] * rad, this.tint(p, n, n0 === -1 ? 0.7 : 1)); });
    const band = (A, B) => { for (let i = 0; i < sides; i++) { const w = [0, 1, 2].map(j => M.n[A[i] * 3 + j] + M.n[A[i + 1] * 3 + j]); M.tri(A[i], A[i + 1], B[i + 1], w, hit); M.tri(A[i], B[i + 1], B[i], w, hit); } };
    for (const [rad, n0] of ri ? [[R, 1], [ri, -1]] : [[R, 1]]) { let last = null; for (let j = 0; j <= nr; j++) { const row = ring(rad, L * j / nr, n0); if (last) band(last, row); last = row; } }
    for (const [s, n] of [[0, neg(d)], [L, d]]) { const A = ring(R, s, n); if (ri) band(A, ring(ri, s, n)); else { const c = [0, 1, 2].map(j => a[j] + d[j] * s), k = M.v(c, n, tu + 3, 0, this.tint(c, n, 1)); for (let i = 0; i < sides; i++) M.tri(k, A[i], A[i + 1], n, hit); } }
    this.stats.hard += M.h.length; this.stats.tris += M.flush(this.skin, surf, this.solids); if (!hit) this.solids.cyl((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, R, L / 2, STONE);
  }

  // a root of the fig kind: over the top of a wall at u and down its face (side: +1 the one N looks out of), thick above and thinner down to the ground, where it goes in. It finds its way over the stone that is there:
  // round every opening, never out over a broken edge, never into the air of a way. more: how often it may still part
  root(S, u, side, q0, more, from = null) {
    const { r, keep, land } = this, h2 = S.T / 2, vt = from ? from[1] : this.topAt(S, u); if (vt === null || S.V[1] < 0.7) return; const floor = x => { const p = S.at(x, 0); return Math.max(S.floorV ?? -9, land.deck(p[0], p[2]) - S.o[1]); }, tall = vt - floor(u); if (tall < 1.3) return;
    const M = from ? [[...S.at(from[0], from[1], side * (h2 + q0 * 0.3)), q0]] : [[...S.at(u, vt - 0.12, -side * h2 * 0.5), q0 * 1.1], [...S.at(u, vt + q0 * 0.4, side * h2 * 0.35), q0 * 1.2], [...S.at(u, vt - 0.1, side * (h2 + q0 * 0.5)), q0 * 1.2]];
    let cu = from ? from[0] : u, cv = from ? from[1] : vt - 0.3, a = from ? from[2] : r.bell() * 0.4, q = q0, down = false; const turn = r.sign(), kids = [];
    for (let i = 0; i < 90; i++) { a = a * 0.8 + r.bell() * 0.32; let ok = false;
      for (const e of [0, 0.5, -0.5, 1, -1, 1.45, -1.45]) { const c = a + e * turn, x = cu + Math.sin(c) * 0.28, y = cv - Math.cos(c) * 0.28; if (S.f(x, y) > -(q + 0.06)) continue; const p = S.at(x, y, side * (h2 + q * 0.55)); if (keep.d(p[0], p[1], p[2]) < q + 0.1 || this.inOpen(p, q, S)) continue; cu = x; cv = y; a = c; M.push([...p, q]); ok = true; break; }
      if (!ok) break; q = q0 * lerp(1.1, 0.5, sat((vt - cv) / tall)); const g = floor(cu); if (cv < g + 0.12) { M.push([...S.at(cu, g - 0.04, side * (h2 + 0.3 + q)), q * 0.95], [...S.at(cu + r.bell() * 0.3, g - 0.3, side * (h2 + 0.75)), q * 0.8]); down = true; break; }
      if (more && q > 0.03 && i > 2 && r() < 0.09) kids.push([cu, cv, a + r.sign() * r.in(0.6, 1.1), q * r.in(0.5, 0.7)]);
    }
    if (M.length < 5 || hard(M) > 0.9) return; this.skin.tube(M, { sides: q0 > 0.075 ? 7 : q0 > 0.04 ? 5 : 4, surf: 2, solid: 'hard', knob: 0.14, epi: 0.5, end: down ? 'stub' : 'tip', step: () => 0.3, moss: 1.15, what: 'roots' }); this.stats.roots++;
    for (const k of kids) this.root(S, u, side, k[3], more - 1, k);
  }
}
