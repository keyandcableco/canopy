// Canopy — js/grow/ruins.js: stonework that the forest has taken back. Walls with doors and windows on the routes, a bridge over the stream, and a few buildings off the routes to fly in and out of
// (a roofless hall, a tower, a colonnade, a terrace with its gateway; in the winter wood the concrete shell of a works, pipes, a broken wall). Nothing here is after a real place.
// What is built and how: js/grow/mason.js. Here is only what a round arena needs before that: which windows of its routes become stone, the ground for its buildings, made level, and the laying out of it all once the windows have their heights.
// The jungle never comes here: makePlan only makes a Ruins where the arena has `ruins`, and all its random numbers are its own.
import { rng, smooth, lerp, hyp } from './num.js';
import { EDGE, STEP } from './land.js';
import { Mason, SITES, lot, beside, place } from './mason.js';

// which windows of the routes (their number in plan.wins) are stone here: about two in five, on all three routes, low and high. The first window and the figs stay as they are
const MAKES = { 1: 'bridge', 4: 'gate', 9: 'gate', 10: 'door', 13: 'gate', 14: 'gate', 19: 'gate', 21: 'door', 24: 'gate', 26: 'door', 29: 'door', 30: 'gate', 32: 'gate', 36: 'gate', 37: 'door' };

export class Ruins extends Mason {
  constructor(seed, land) { super(rng(seed, 'ruins'), land, land.arena.ruins); }

  // ================================================================ the plan (called by makePlan, in this order: claim, level, lay)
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
}
