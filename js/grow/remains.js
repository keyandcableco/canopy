// Canopy — js/grow/remains.js: what people left along the endless river, built by the Mason of js/grow/mason.js: stone gates, doors and pipes in place of a gap's wood, a bridge or an aqueduct over the stream,
// and the buildings beside the easy way of a temple or an abandoned works. One Remains is one such thing, with random numbers of its own (rng(seed, 'site:' + key)), so it is the same whoever builds it and when.
// The ground is left as it lies (the link, the far land and the pieces' borders count on it): a building stands on a plinth of its own, a wall goes down into the ground under it.
// Where it stands follows from the plan alone (country.js: stoned(), sites(k)); what it needs of the air (its free-style windows, the lines one flies through it) is asked of a `bare` one before any air is known.
//   new Remains(C, key, kind).gap(W) or .site(s), then .settle() (the trees in and on it), then .build({ skin, solids, grove })
// stoneSeen(), stoneOpen(): the two checks of tools/test-grow.mjs for a piece of the river: what one sees of stone is what one hits, and what looks open is open.
import { rng, lerp, smooth, sat } from './num.js';
import { iced } from './climate.js';
import { Solids } from '../fly/collide.js';
import { Mason, place, lot, beside, head, door } from './mason.js';

export const GROW = 0.015;          // an opening is cut so much wider to every side than its gap is planned: measured (windows.js: in steps of 7 cm from the middle, to within 3.5 cm of stone) it then comes out as planned, give or take 7 cm
const UP = [0, 1, 0];

export class Remains extends Mason {
  // C: the country. kind: 'temple' or 'works'. bare: only its outline, to plan by
  constructor(C, key, kind, bare = false) {
    const plinths = [], on = (x, z, h) => { for (const l of plinths) if (l.y > h && beside(l, x, z) < 0.01) h = l.y; return h; };
    // height: the ground by the formula, as the plan knows it (without the earth the giants push up, which keep away), so that the plan and the grower lay out the same thing; deck: what one sees lie there, quick enough for every corner of stone
    super(rng(C.seed, 'site:' + key), { arena: { ruins: kind }, nz: C.nz, waterY: 0, height: (x, z) => on(x, z, C.raw(x, z)), deck: (x, z) => on(x, z, Math.max(bare ? C.raw(x, z) : C.height(x, z), iced(-z, C.run) ? 0 : -1e9)) }, kind);
    Object.assign(this, { C, key, bare, plinths, keep: C.air, planted: [], own: null });
  }

  // Stone that would stand in the air of a way is left out: a ruin has holes. Only the wall of a gap needs to ask (a building is laid out clear of the ways); round its own opening the opening alone decides
  add(S) {
    const W = this.own; if (W && !this.bare) { const out = S.out, K = W.stone.wide ? this.C.air0 : this.keep /* (an aqueduct's own arches are no air to keep its wall out of: their outlines cut them, and the piers and the upper row stand) */, m = S.T / 2 + 0.25, a = W.a + 0.9, b = W.b + 0.9, frame = W.make === 'gate' || W.make === 'door' ? 0.95 : 0;          // (frame: so much of a gate's wall always stands to both sides of the opening, however ragged its ends are: two lines of the slab's grid, for less than a cell of it is not built at all, and then it would be no gap)
      S.out = (u, v) => { const d = out(u, v), p = S.at(u, v), x = p[0] - W.c[0], y = p[1] - W.c[1], z = p[2] - W.c[2], pu = Math.abs(x * W.u[0] + z * W.u[2]), own = Math.abs(x * W.n[0] + z * W.n[2]) < S.T + 0.5; if (frame && own && pu < a - 0.9 + frame && y < b - 0.3) return Math.min(d, -0.02); if (d >= 0 || own && pu < a && y < b) return d; const e = m - K.d(p[0], p[1], p[2]); return e > d ? e : d; }; }
    return super.add(S);
  }

  // ---- in place of a gap's wood. W: the gap of the plan with W.stone = { h: metres of wall to its left and right, ret, dir: side walls and which way they go, T: thickness, wide: an aqueduct, breach: where a bay of it has fallen [metres beside the gap, height, half width] }
  gap(W) {
    const St = W.stone, a = W.a + GROW, b = W.b + GROW, g = Math.max(this.land.height(W.x, W.z), iced(-W.z, this.C.run) ? 0 : -1e9);
    const V = { ...W, a, b, make: W.c[1] - b - g > 0.05 ? 'gate' : 'door' }; this.own = W;          // (to the Mason a `door` goes down to the ground and a `gate` has a sill: the opening is as high as it was planned, so where the way passes high over the ground there is a sill under it)
    if (W.make === 'pipe') this.culvert(V); else if (W.make !== 'bridge') this.gate(V); else if (St.wide) this.aqueduct(V); else if (this.C.run) this.weir(V); else this.bridge(V);
    this.own = null; return this;
  }
  // In the run before the storm a gap over the water has to be as tight as any other there, and an arch down to the water is not (it is as high as the water lies below): so there the bridge stands on a weir, and its arch is as it was planned
  weir(W) {
    const { r, land } = this, { h, T } = W.stone, U = W.u, N = W.n, a = W.a, b = W.b, deck = W.c[1] + b + 0.8, reach = s => { for (let p = a + 1; p < h[s]; p += 0.25) { const e = s ? p : -p; if (land.height(W.x + U[0] * e, W.z + U[2] * e) > deck - 0.3) return [Math.min(h[s], p + 1.5), 0]; } return [h[s], 1]; }, [h0, b0] = reach(0), [h1, b1] = reach(1), L = h0 + h1, cu = h0;
    let g0 = 0; for (let u = -h0; u <= h1; u += 0.5) g0 = Math.min(g0, land.height(W.x + U[0] * u, W.z + U[2] * u)); const y0 = g0 - 0.8, cv = W.c[1] - y0, H = deck - y0 + 0.3, E0 = this.rag(1.2), E1 = this.rag(1.2), R = this.rag(3), low = W.c[1] - b + 0.25 - y0, F = this.rag(2.2);          // (low: beside the arch the weir is broken down to about the arch's foot, further off the deck still stands)
    const S = this.add({ o: [W.c[0] - U[0] * cu, y0, W.c[2] - U[2] * cu], U, V: UP, N, L, H: H + 0.05, T, surf: this.look.bridge, strips: 1, grid: 0.5, out: (u, v) => Math.max(b0 ? 0.4 + 1.5 * E0(v) - u : -u, b1 ? u - L + 0.4 + 1.5 * E1(v) : u - L, v - lerp(H - 0.12 * R(u), Math.max(low, 0.6) + 0.5 * F(u), smooth(a + 1.6, a + 3.4, Math.abs(u - cu)) * (0.55 + 0.45 * F(u + 7)))) });
    const O = head(cu, cv, a, b, Math.max(a * 1.08, a * a / (1.5 * b) + 0.375 * b)); O.W = W; S.opens.push(O);
    for (const s of [-1, 1]) this.heaps.push([W.c[0] + N[0] * s * (T / 2 + 1.6) + U[0] * r.bell() * 2, 0, W.c[2] + N[2] * s * (T / 2 + 1.6) + U[2] * r.bell() * 2, 2, r.int(2, 4), 0.35, 1]);
  }
  // a concrete pipe along the way, on blocks where the ground falls away under it
  culvert(W) {
    const { r, land } = this, n = W.n, ri = W.a, ro = ri + 0.18, len = 6, c = W.c, M = place(c[0], c[2], Math.atan2(n[2], n[0]), 0), e = [n[0] * len / 2, n[2] * len / 2];
    this.drums.push([[c[0] - e[0], c[1], c[2] - e[1]], [c[0] + e[0], c[1], c[2] + e[1]], ro, { ri, surf: this.look.wall, solid: 'tri', sides: 22 }]);
    for (const d of [-1.9, 1.9]) { const p = M.p(d, 0, 0), g = land.height(p[0], p[2]) - 0.4, top = c[1] - ro * 0.86; if (top - g > 0.25) this.box(M, d, (top + g) / 2, 0, 0.3, (top - g) / 2, ro * 0.8); }
    this.heaps.push([...M.p(r.in(-2, 2), 0, r.sign() * (ro + 1.2)), 1.5, r.int(2, 4), 0.3]);
  }
  // Across the whole valley floor: a wall on arches, a smaller row over them. The way flies under the one over the stream; the arches beside it that came out whole count as gaps of their own; where the other way crosses, a bay has fallen
  aqueduct(W) {
    const { r, land } = this, { h, T, breach } = W.stone, U = W.u, N = W.n, a = W.a, b = W.b, a2 = 1.5 + GROW, pier = 1.5, P = 2 * a2 + pier, top1 = W.c[1] + b, H2 = 2.5, band = 0.8, crest = top1 + band + H2 + 0.7;
    const end = s => { for (let p = a + 1; p < h[s]; p += 0.5) { const e = s ? p : -p; if (land.height(W.x + U[0] * e, W.z + U[2] * e) > crest - 1.2) return [Math.min(h[s], p + 1), 0]; } return [h[s], 1]; }, [h0, b0] = end(0), [h1, b1] = end(1), L = h0 + h1, cu = h0;
    let g0 = 0; for (let u = -h0; u <= h1; u += 1) g0 = Math.min(g0, land.height(W.x + U[0] * u, W.z + U[2] * u)); const y0 = g0 - 0.8, cv = W.c[1] - y0, H = crest - y0, E0 = this.rag(1.6), E1 = this.rag(1.6), R = this.rag(4), F = this.rag(9), f0 = r() * 40, lost = 0.25 + 0.5 * r();
    // its top: whole here, down to the lower row there (the upper one fell), and at each broken end it steps down. The band over the arches stays (0.5 m of it at least): less than a cell of the grid over an arch's head is not built, and then the arch is two piers
    const top = u => H - 0.25 * R(u) - (H2 + 0.75) * smooth(lost, lost + 0.16, F(u + f0)) - (b0 ? 2.6 * (1 - smooth(0, 5, u)) : 0) - (b1 ? 2.6 * (1 - smooth(0, 5, L - u)) : 0);
    const fell = breach ? (u, v) => { const e = Math.abs(u - cu - breach[0]) - breach[2] - 1.1 - 0.9 * E0(v * 0.7 + 3); return Math.max(e, breach[1] - y0 - breach[2] - 1.6 - v); } : null;          // (negative where the bay is gone: from under the other way up to the sky)
    const S = this.add({ o: [W.c[0] - U[0] * cu, y0, W.c[2] - U[2] * cu], U, V: UP, N, L, H: H + 0.05, T, surf: this.look.bridge, strips: 2, grid: 0.5, out: (u, v) => { const d = Math.max(b0 ? 0.4 + 1.8 * E0(v) - u : -u, b1 ? u - L + 0.4 + 1.8 * E1(v) : u - L, v - top(u)); return fell ? Math.max(d, -fell(u, v)) : d; } });
    const O = door(head(cu, cv, a, b, Math.max(a * 1.08, a * a / (1.5 * b) + 0.375 * b))); O.W = W; S.opens.push(O);
    const off = a + pier + a2, ups = [cu], whole = c => !(breach && Math.abs(c - cu - breach[0]) < breach[2] + 2.4);
    for (const s of [-1, 1]) for (let k = 1; ; k++) { const c = cu + s * (off + (k - 1) * P); if (c - a2 < 1.2 || c + a2 > L - 1.2) break; ups.push(c, c - s * P / 2); if (!whole(c)) continue;
      const Q = door(head(c, top1 - 1.3 - y0, a2, 1.3 + GROW, a2 * 1.08)); S.opens.push(Q); const w = this.arch(W, c - cu, top1 - 1.3, k); if (w) Q.W = w; }
    for (const c of ups) if (c > 1.3 && c < L - 1.3 && whole(c)) { const O = head(c, top1 + band + H2 / 2 - y0, 0.8, H2 / 2, 0.86); if ([-0.8, 0, 0.8].some(e => top(c + e) < top1 + band + H2 + 0.3 - y0)) O.rough = 1; S.opens.push(O); }          // the upper row: one over each arch below and one over each pier (rough: the broken top runs through this one, so it is a notch between two stumps and no opening to be held free)
    // a string course under the upper row, wherever that still stands over it: two tiers, where there would be one wall with holes
    { const M = place(S.o[0], S.o[2], Math.atan2(U[2], U[0]), y0), v = top1 + 0.27 - y0; for (let u = 0.9; u < L - 0.8; u += 1.5) if ([-0.75, 0, 0.75].every(e => S.f(u + e, v) < -0.1 && top(u + e) > v + 1.5)) this.box(M, u, v, 0, 0.75, 0.14, T / 2 + 0.13, { surf: this.look.bridge }); }
    for (let i = 0; i < 5; i++) this.roots.push({ S, u: r.in(1, L - 1), side: r.sign(), q: r.in(0.04, 0.08) });
    if (this.look.lush === 1) for (let i = 0; i < 2; i++) this.trees.push({ S, u: cu + r.sign() * r.in(a + 2, Math.max(a + 3, Math.min(h0, h1) - 2)), R: r.in(0.17, 0.24), H: r.in(11, 14), n: r.int(4, 6) });
    for (const s of [-1, 1]) this.heaps.push([W.c[0] + N[0] * s * (T / 2 + 2.2) + U[0] * r.bell() * 3, 0, W.c[2] + N[2] * s * (T / 2 + 2.2) + U[2] * r.bell() * 3, 2.6, r.int(4, 7), 0.4, 1]);
    if (breach) this.heaps.push([W.c[0] + U[0] * breach[0], 0, W.c[2] + U[2] * breach[0], 2.8, r.int(6, 9), 0.45, 1]);
  }
  // an arch of the lower row, p metres beside the gap, its middle at height y: a gap of its own if the ground leaves it open (the two nearest to each side at most)
  arch(W, p, y, k) { if (k > 2) return null; const x = W.c[0] + W.u[0] * p, z = W.c[2] + W.u[2] * p; if (this.land.height(x, z) > y - 1.3 - 0.05) return null; return this.pass([x, y, z], W.n, W.u, UP, 1.5, 1.3, 1, 'arch'); }

  // ---- one of the buildings beside the way. s: a site of the plan { what, x, z, yaw, y: its floor, lo: how far down its plinth goes, hx, hz }
  site(s) {
    const M = place(s.x, s.z, s.yaw, s.y), e = 0.6, nx = Math.ceil((s.hx + e) / 2.6), nz = Math.ceil((s.hz + e) / 2.6), wx = (s.hx + e) / nx, wz = (s.hz + e) / nz, hy = (s.y - s.lo) / 2;
    this.plinths.push(lot({ x: s.x, z: s.z, u: [Math.cos(s.yaw), Math.sin(s.yaw)], n: [-Math.sin(s.yaw), Math.cos(s.yaw)], a0: s.hx + e, a1: s.hx + e, b0: s.hz + e, b1: s.hz + e, y: s.y - 0.03 }));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) this.box(M, (2 * i + 1 - nx) * wx, -0.03 - hy, (2 * j + 1 - nz) * wz, wx, hy, wz, { surf: this.look.rubble, occ: 0.95 });          // the plinth: blocks no wider than the grid of solids takes
    this[s.what](M); return this;
  }

  // the trees that stand in and on it, and the fig roots that come down from them. After everything is laid out; the same for whoever asks, so that the plan (which plants the trees: country.js rooted()) and the grower (which lays the roots) agree
  settle() {
    const { r, land, keep } = this;
    for (const t of this.trees) { let x = t.x, z = t.z, y = null; if (t.S) { const v = this.topAt(t.S, t.u); if (v === null) continue; [x, y, z] = t.S.at(t.u, v - 0.3, 0); } const y0 = y ?? land.height(x, z); let ok = !this.C.run; for (let e = 1; e < t.H * 0.8 && ok; e += 1.5) if (keep.d(x, y0 + e, z) < t.R + 0.3) ok = false; if (!ok) continue;
      this.planted.push({ x, z, R: t.R, H: t.H, y: y0 }); if (t.S) for (let k = 0; k < t.n; k++) this.roots.push({ S: t.S, u: t.u + (k - (t.n - 1) / 2) * t.R * 0.9 + r.bell() * 0.1, side: k % 2 ? 1 : -1, q: t.R * r.in(0.34, 0.5) }); }
    return this;
  }
}

// ---- for the tests (tools/test-river.mjs). piece: as Grower.grow() gives it; S: solids that hold it (River.solids, or a Patches with the piece added)
const near = [], nn = [0, 0, 0], stone = (S, x, y, z, max) => { let c = max; S.near(x, y, z, max, near); for (const s of near) if (s.mat === 'stone') c = Math.min(c, max - Solids.push(s, x, y, z, max, nn)); return c; };
// n points on the stone that is drawn: `off` of them are further than 3 cm from a stone solid
export function stoneSeen(piece, S, n = 2000) {
  const F = new Float32Array(piece.bark.buf), I = piece.bark.idx, T = [], [ox, oz] = piece.o; for (const c of piece.bark.cells) if (c.surf >= 6) for (let i = c.at; i < c.at + c.count; i += 3) T.push(i);
  let sd = 11 + piece.k, off = 0, worst = 0, at = null, m = 0; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647; if (!T.length) return { tris: 0, n: 0, off: 0, worst: 0, at: null };
  for (let k = 0; k < n; k++) { const i = T[Math.floor(rnd() * T.length)]; let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const P = [0, 1, 2].map(e => { const p = F[I[i] * 7 + e], q = F[I[i + 1] * 7 + e], w = F[I[i + 2] * 7 + e]; return p + (q - p) * u + (w - p) * v + (e === 0 ? ox : e === 2 ? oz : 0); });
    if (P[1] < S.ground(P[0], P[2]) + 0.03) continue; m++; const c = stone(S, P[0], P[1], P[2], 0.5); if (c > worst) { worst = c; at = P; } if (c > 0.03) off++; }
  return { tris: T.length, n: m, off, worst, at };
}
// the points 0.15 m inside the rim of every opening, and on the way through those that count as gaps: `shut` are in stone, `way` have something else within 0.3 m
export function stoneOpen(piece, S) {
  const opens = piece.stats.stone?.opens || [], first = []; let n = 0, shut = 0, way = 0;
  const gap = (x, y, z, max) => { let c = Math.min(max, (y - S.ground(x, z)) * 0.97), by = 'ground'; S.near(x, y, z, max, near); for (const s of near) { if (s.mat === 'leaf') continue; const d = max - Solids.push(s, x, y, z, max, nn); if (d < c) { c = d; by = s.mat; } } return [c, by]; };
  for (const O of opens) for (const [k, p] of O.pts.entries()) { if (p[1] < S.ground(p[0], p[2]) + 0.25) continue; n++; if (stone(S, p[0], p[1], p[2], 0.5) < 0.1) { shut++; if (first.length < 5) first.push('stone in an opening at ' + p.map(v => v.toFixed(2)).join(', ')); }
    if (O.reg && k >= O.pts.length - 5 && O.pts.length > 8) { const g = gap(p[0], p[1], p[2], 0.6); if (g[0] < 0.3) { way++; if (first.length < 5) first.push(`in the way through an opening at ${p.map(v => v.toFixed(2)).join(', ')}: ${g[1]}`); } } }
  return { opens: opens.length, n, shut, way, first };
}
void lerp; void sat;
