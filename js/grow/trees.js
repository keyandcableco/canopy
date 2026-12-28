// Canopy — js/grow/trees.js: grows the trees of the plan: trunks with their buttresses, crooked limbs that seek the light, twigs, broken stubs, and the hollow strangler figs.
// A crown is grown towards points spread over an umbrella: each point joins the nearest wood already there, so every tuft of leaves sits on a twig that sits on a limb. Crowns keep a gap between them ("crown shyness").
import { rng, sat, smooth, lerp, hyp, unit, TAU } from './num.js';
import { across } from './skin.js';
import { growConifer } from './conifers.js';

export class Grove {
  // reach: trees nearer to the middle than this are grown in full (t.near), the others as scenery
  constructor(seed, land, skin, keep, trees, reach) { Object.assign(this, { seed, r: rng(seed, 'trees'), land, skin, keep, trees, reach, leaves: [], anchors: [] }); }

  // a crooked line from a to b: leaves along d0, arrives along d1 (unit vectors or null), wanders by `wild` (parts of its length), keeps out of the routes' air. null when there is no room.
  line(a, b, d0, d1, r0, r1, o = {}) {
    const r = this.r, L = hyp(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(2, Math.round(L / (o.every || 0.95))), out = [], st = unit(b[0] - a[0], b[1] - a[1], b[2] - a[2]), u = d0 || st, w = d1 || st, wild = (o.wild ?? 0.09) * L; let ox = 0, oy = 0, oz = 0;
    for (let i = 0; i <= n; i++) {
      const t = i / n, t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = (t3 - 2 * t2 + t) * L, h2 = 3 * t2 - 2 * t3, h3 = (t3 - t2) * L, k = Math.sin(Math.PI * t); if (i) { ox = ox * 0.55 + r.bell() * wild; oy = oy * 0.55 + r.bell() * wild * 0.7; oz = oz * 0.55 + r.bell() * wild; }
      const p = [h0 * a[0] + h1 * u[0] + h2 * b[0] + h3 * w[0] + ox * k, h0 * a[1] + h1 * u[1] + h2 * b[1] + h3 * w[1] + oy * k - (o.sag || 0) * 4 * t * (1 - t), h0 * a[2] + h1 * u[2] + h2 * b[2] + h3 * w[2] + oz * k, r1 + (r0 - r1) * Math.pow(1 - t, 0.8)];
      if (!o.free && i && (i === 1 ? this.keep.d(p[0], p[1], p[2]) < p[3] + 0.2 : !this.keep.out(p, p[3] + (o.gap ?? 0.3)))) return null; out.push(p);
    }
    return out;
  }
  leaf(p, d, size, t, o) {
    const room = (d, size) => this.keep.d(p[0] + d[0] * size * 0.45, p[1] + d[1] * size * 0.45, p[2] + d[2] * size * 0.45) - size * 0.36 - (o?.gap ?? 0.25), k = room(d, size), put = (d, size) => this.leaves.push({ x: p[0], y: p[1], z: p[2], d, size, t, ...o }); if (k < 0) return false;
    if (size < 3 || k > 4.4 - size * 0.36) return put(d, size);          // where one flies close by, a big tuft would show leaves a metre long: there it is four small ones
    const u = across(d), v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]; let a = this.r() * TAU; put(d, size * 0.6); for (let i = 0; i < 3; i++) { a += 2.1; const c = Math.cos(a) * 1.05, s = Math.sin(a) * 1.05, e = unit(d[0] * 0.75 + u[0] * c + v[0] * s, d[1] * 0.75 + u[1] * c + v[1] * s, d[2] * 0.75 + u[2] * c + v[2] * s); if (room(e, size * 0.58) > 0) put(e, size * 0.58); } return true;
  }

  grow() {
    for (const t of this.trees) t.near = Math.hypot(t.x, t.z) < this.reach; const big = this.trees.filter(t => t.kind === 'giant'), mids = this.trees.filter(t => t.kind === 'mid'); for (const t of big) t.top = t.H * 0.78; for (const t of mids) t.top = t.H * 0.88;
    const near = (l, g) => { for (const t of l) t.nb = l.filter(q => q !== t && Math.hypot(q.x - t.x, q.z - t.z) < t.crown + q.crown + g); }; near(big, 1); near(mids, 0.5); for (const t of big) { t.cx = t.axis(t.top); t.pts = []; } this.share(big, 2.7, t => t.near); this.share(big, 4.3, t => !t.near);
    for (const t of this.trees) this.tree(t);
  }
  tree(t) { if (t.conifer) return growConifer(this, t, this.r); if (t.kind === 'giant') this.giant(t); else if (t.kind === 'mid') this.middle(t); else this.pole(t); }
  // points of the sky on an uneven grid, each given to the giant nearest to it for its size. Points halfway between two giants go to neither (the gap between crowns), and those far from all stay open: a clearing.
  share(big, step, mine) { const r = this.r; for (let i = -122; i < 122; i += step) for (let k = -122; k < 122; k += step) { const x = i + r.in(0.15, 0.85) * step, z = k + r.in(0.15, 0.85) * step; let a = null, da = 9, db = 9; for (const t of big) { const d = Math.hypot(x - t.cx[0], z - t.cx[1]) / t.crown; if (d < da) { db = da; da = d; a = t; } else if (d < db) db = d; } if (a && mine(a) && da < 1.7 && (db - da) * a.crown > 0.55 + 0.5 * r()) a.pts.push([x, z, da * a.crown]); } }
  // is (x, z) in t's own part of the sky? The gap between two crowns runs along the line where both reach equally far. (cx0, crown0: on the river a crown as it was planned, because the neighbour may be grown later or somewhere else)
  own(t, x, z, gap) { const c = t.cx, d = Math.hypot(x - c[0], z - c[1]); for (const q of t.nb) { const e = q.cx0 || q.cx || q.axis(q.top), D = Math.hypot(e[0] - c[0], e[1] - c[1]) || 1; if (((x - c[0]) * (e[0] - c[0]) + (z - c[1]) * (e[1] - c[1])) / D > D * t.crown / (t.crown + (q.crown0 || q.crown)) - gap) return false; } return d; }
  at(t, y) { const a = t.axis(y); return [a[0], t.y0 + y, a[1]]; }
  onTrunk(t, y) { return { c: this.at(t, y), t: [0, 1, 0], R: (dx, dz, yy) => t.surf(Math.max(0, (yy ?? t.y0 + y) - t.y0), Math.atan2(dz, dx)) }; }

  giant(t) {
    const r = this.r, near = t.near, surf = t.surfNo = t.fig ? 2 : (t.id % 3 === 0 ? 1 : 0); if (t.fig) this.fig(t);
    this.skin.trunk(t, { surf, top: t.top, from: t.fig ? t.fig.H - 0.5 : 0, close: true }); this.surfaceRoots(t, surf, near);
    // the great limbs
    const nodes = [], n = r.int(5, 7), wide = Math.max(4, ...t.pts.map(p => p[2])), out = a => { let m = 0; const c = Math.cos(a), s = Math.sin(a); for (const p of t.pts) if (p[2] > m && (p[0] - t.cx[0]) * c + (p[1] - t.cx[1]) * s > 0.8 * p[2]) m = p[2]; return m || wide * 0.4; }; let az = r() * TAU; for (let y = t.hb; y < t.top; y += 1.2) { const p = this.at(t, y); nodes.push([...p, t.rad(y), 0, 1, 0, t]); }
    for (let i = 0; i < n; i++) {
      az += 2.4 + r.bell() * 0.5; const y = lerp(t.hb, t.top - 0.5, Math.pow(i / (n - 1), 0.8)), R = t.rad(y), reach = out(az) * r.in(0.52, 0.76), b = [t.cx[0] + Math.cos(az) * reach, t.y0 + lerp(t.hb + (t.H - t.hb) * 0.45, t.H - 1.8, 0.35 + 0.5 * (i / n)) + r.in(-1, 1), t.cx[1] + Math.sin(az) * reach];
      const a = this.at(t, y), up = r.in(0.35, 0.8), M = this.line(a, b, unit(Math.cos(az), up, Math.sin(az)), unit(Math.cos(az), r.in(0.15, 0.7), Math.sin(az)), R * r.in(0.42, 0.62), 0.045, { wild: 0.075, every: near ? 1.3 : 2.2 }); if (!M) continue;
      this.put(M, { sides: near ? 7 : 4, surf, join: near ? this.onTrunk(t, y) : null, solid: 'hard', epi: near ? 1 : 0, knob: 0.11, step: q => Math.max(0.62, Math.min(1.5, q * 3.6)), what: 'limbs' }, nodes, t, 0.28);
    }
    { const y = t.top - 0.9, R = t.rad(y), a = this.at(t, y), q = r() * TAU, M = this.line(a, [a[0] + Math.cos(q) * 1.4, t.y0 + t.H - 1.6, a[2] + Math.sin(q) * 1.4], [0, 1, 0], unit(Math.cos(q), 1.5, Math.sin(q)), R * 0.92, 0.05, { wild: 0.07, every: 1.2 }); if (M) this.put(M, { sides: near ? 9 : 5, surf, solid: 'hard', epi: 0, knob: 0.1, what: 'limbs' }, nodes, t, 0.3); }          // the leader: the trunk's own last stretch
    this.crown(t, nodes, t.pts.map(([x, z, d], i) => { const q = d / wide; return [x, t.y0 + t.H - (t.H - t.hb) * 0.62 * Math.pow(q, 2.3) - (i % 4 === 3 ? r.in(1.5, 4) : r.in(0, 1.3)) - 1.4, z, q]; }), near ? [4.0, 5.8] : [5.6, 7.8], surf, near);
    if (!near) return;
    // lower down: a few long limbs with leaves of their own, and stubs where others broke off
    for (let i = r.int(1, 3); i > 0; i--) { const y = r.in(8, t.hb - 1), a2 = r() * TAU, L = r.in(3.5, 7.5), R = t.rad(y), a = this.at(t, y), b = [a[0] + Math.cos(a2) * L, a[1] + r.in(-0.4, 2.6), a[2] + Math.sin(a2) * L], M = this.line(a, b, unit(Math.cos(a2), r.in(0.1, 0.7), Math.sin(a2)), unit(Math.cos(a2 + r.bell()), r.in(0.2, 0.9), Math.sin(a2)), Math.min(0.2, R * r.in(0.16, 0.3)), 0.03, { wild: 0.1, sag: 0.3 }); if (!M) continue;
      const own = []; this.put(M, { sides: 8, surf, join: this.onTrunk(t, y), solid: 'hard', epi: 1.6, knob: 0.12, what: 'limbs' }, own, t, 0.3); this.sprays(own, r.int(3, 6), [1.5, 2.6], surf, t); }
    for (let i = r.int(2, 5); i > 0; i--) { const y = r.in(4.5, t.hb), a2 = r() * TAU, q = r.in(0.05, 0.16), L = r.in(0.35, 1.6) + t.rad(y), a = this.at(t, y), b = [a[0] + Math.cos(a2) * L, a[1] + r.in(-0.1, 0.9), a[2] + Math.sin(a2) * L]; if (this.keep.d(...b) < 0.6) continue; const M = this.line(a, b, null, null, q, q * 0.7, { wild: 0.05, every: 0.5, gap: 0.4 }); if (M) this.skin.tube(M, { sides: 7, surf, join: this.onTrunk(t, y), end: 'stub', solid: 'hard', knob: 0.14, what: 'stubs' }); }
  }
  // skin a limb and remember its nodes as places for twigs: [x, y, z, r, dir, tree]
  put(M, o, nodes, t, from) { const S = this.skin.tube(M, o), n = S.length; for (let i = Math.floor(n * from); i < n; i++) { const d = this.skin.dir(S, i); nodes.push([S[i][0], S[i][1], S[i][2], S[i][3], d[0], d[1], d[2], t]); } if (o.solid && t.nb) for (let i = 2; i < n; i += 2) if (S[i][3] > 0.03) this.anchors.push(S[i]); return S; }
  // points for the leaves of a small tree: a spiral over a dome
  dome(t, count, high) { const r = this.r, pts = [], Rc = t.crown, g0 = r() * TAU; for (let i = 0; i < count; i++) { const q = Math.sqrt((i + 0.5) / count) * 1.03, a = g0 + i * 2.39996 + r.bell() * 0.35, x = t.cx[0] + Math.cos(a) * q * Rc, z = t.cx[1] + Math.sin(a) * q * Rc; if (this.own(t, x, z, 0.75) === false) continue; pts.push([x, high(q) - (i % 4 === 3 ? r.in(1.5, 4) : r.in(0, 1.3)) - 1.4, z, q]); } return pts; }
  // grow twigs from the wood in `nodes` to these points [x, y, z, how far out], leaves at their ends
  crown(t, nodes, pts, size, surf, near) {
    const r = this.r, count = pts.length; let tries = 0;
    pts.sort((a, b) => a[3] - b[3]);
    for (const p of pts) {
      let best = null, bc = 1e9; for (const n of nodes) { const dx = p[0] - n[0], dy = p[1] - n[1], dz = p[2] - n[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d > 9 || d < 0.7) continue; const c = d * (1.3 - 0.3 * (dx * n[4] + dy * n[5] + dz * n[6]) / d) + Math.max(0, 0.15 * d - dy) * 2.2 - Math.min(0.4, n[3]) * 0.6; if (c < bc) { bc = c; best = n; } }
      if (!best || tries > count) continue; const n = best, L = hyp(p[0] - n[0], p[1] - n[1], p[2] - n[2]), d = unit(p[0] - n[0], p[1] - n[1], p[2] - n[2]), d0 = unit(d[0] * 0.8 + n[4] * 0.5, d[1] * 0.8 + n[5] * 0.5, d[2] * 0.8 + n[6] * 0.5), r0 = Math.min(n[3] * 0.72, 0.022 + 0.014 * L), M = this.line([n[0], n[1], n[2]], p, d0, unit(d[0], d[1] + 0.9, d[2]), r0, 0.014, { wild: 0.08, every: near ? 1.1 : 2.2 }); if (!M) { tries++; continue; }
      this.put(M, { sides: !near ? 3 : r0 > 0.05 ? 5 : r0 > 0.03 ? 4 : 3, surf, join: near && r0 > 0.07 ? { c: [n[0], n[1], n[2]], t: [n[4], n[5], n[6]], R: n[3] } : null, solid: near ? 'hard' : null, epi: near && t.kind === 'giant' ? 0.4 : 0, knob: 0.05, step: near ? (() => 1.6) : (() => 2.8), sway1: 0.25, what: 'twigs' }, nodes, t, 0.35);
      const s = r.in(size[0], size[1]), e = M[M.length - 1], up = r.in(0.35, 1); this.leaf(e, unit(d[0], d[1] * 0.6 + up, d[2]), s, t); if (near && r() < 0.33 && M.length > 2) { const m = M[M.length >> 1], a = r() * TAU; this.leaf(m, unit(Math.cos(a), 0.6, Math.sin(a)), s * 0.75, t); }
    }
  }
  // short leafy shoots along a limb
  sprays(nodes, n, size, surf, t) { const r = this.r; for (let i = 0; i < n && nodes.length; i++) { const q = i === 0 ? nodes[nodes.length - 1] : r.pick(nodes), a = r() * TAU, L = r.in(0.5, 1.5), d = unit(q[4] * 0.6 + Math.cos(a) * 0.7, 0.55 + q[5] * 0.4, q[6] * 0.6 + Math.sin(a) * 0.7), b = [q[0] + d[0] * L, q[1] + d[1] * L, q[2] + d[2] * L], s = r.in(...size); if (this.keep.d(b[0] + d[0] * s * 0.45, b[1] + d[1] * s * 0.45, b[2] + d[2] * s * 0.45) < s * 0.36 + 0.25) continue; const M = this.line([q[0], q[1], q[2]], b, null, null, Math.min(0.035, q[3] * 0.7), 0.012, { every: 0.6 }); if (!M) continue; this.skin.tube(M, { sides: 4, surf, knob: 0, step: () => 0.6, solid: q[3] > 0.02 && this.keep.d(b[0], b[1], b[2]) < 3 ? 'hard' : null, sway1: 0.3, what: 'twigs' }); this.leaf(b, d, s, t); } }

  middle(t) {
    const r = this.r, near = t.near, surf = t.surfNo = t.id % 4 === 0 ? 2 : t.id % 4 === 1 ? 0 : 1; t.cx = t.axis(t.top); const nodes = [], k = Math.round((near ? 0.46 : 0.32) * t.crown * t.crown) + 3;
    if (t.fork) return;                                // windows.js grows the forked ones from the fork up
    this.skin.trunk(t, { surf, top: t.top, sides: near ? (t.R > 0.2 ? 14 : 9) : 6, step: near ? 0.9 : 2.6, close: true });
    for (let y = t.hb; y < t.top; y += 0.8) { const p = this.at(t, y); nodes.push([...p, t.rad(y), 0, 1, 0, t]); }
    if (near && t.R > 0.14) for (let i = r.int(2, 4), az = r() * TAU; i > 0; i--) { az += 2.1 + r.bell(); const y = r.in(t.hb - 1.5, t.top - 1), a = this.at(t, y), L = t.crown * r.in(0.5, 0.85), b = [a[0] + Math.cos(az) * L, a[1] + L * r.in(0.35, 0.9), a[2] + Math.sin(az) * L], M = this.line(a, b, null, unit(Math.cos(az), 1, Math.sin(az)), t.rad(y) * r.in(0.4, 0.6), 0.025, { wild: 0.1 }); if (M) this.put(M, { sides: 6, surf, join: this.onTrunk(t, y), solid: 'hard', epi: 0.7, knob: 0.08, what: 'limbs' }, nodes, t, 0.3); }
    this.crown(t, nodes, this.dome(t, k, q => t.y0 + t.H - (t.H - t.hb) * 0.75 * q * q), near ? [2.7, 4.3] : [3.8, 5.6], surf, near);
  }
  pole(t) {
    const r = this.r, near = t.near; t.top = t.H * 0.93; this.skin.trunk(t, { surf: t.id % 2 ? 1 : 2, top: t.top, sides: near ? 6 : 4, step: near ? 0.9 : 2, close: true, sway1: 0.12 });
    const n = t.leafy ? r.int(4, 7) : t.H < 4 ? 1 : r.int(2, near ? 4 : 2); let az = r() * TAU;
    for (let i = 0; i < n; i++) { az += 2.4; const y = i === 0 ? t.top : lerp(t.top, t.H * (t.leafy ? 0.2 : 0.5), i / n + r.in(-0.1, 0.1)), a = this.at(t, y), d = unit(Math.cos(az) * (i ? 1 : 0.3), i ? 0.75 : 1, Math.sin(az) * (i ? 1 : 0.3)), s = (i ? r.in(0.9, 1.6) : r.in(1.1, 1.9)) * (0.6 + t.H * 0.07) * (near ? 1 : 1.4); if (i) { const L = r.in(0.3, 0.8), b = [a[0] + d[0] * L, a[1] + d[1] * L, a[2] + d[2] * L]; if (this.keep.d(...b) < 0.4 || !this.leaf(b, d, s, t, { low: 1 })) continue; this.skin.tube([[...a, t.rad(y) * 0.5], [...b, 0.008]], { sides: 4, surf: 1, knob: 0, step: () => 0.5, sway1: 0.2, what: 'twigs' }); } else this.leaf(a, d, s, t, { low: 1 }); }
  }

  // roots that leave the fins and snake off over the ground, half sunk
  surfaceRoots(t, surf, near) {
    if (!near) return; const r = this.r, h = this.land.height;
    for (const f of t.finList || []) for (let two = r() < 0.4, k = two ? 2 : 1; k > 0; k--) {
      const turn = r.bell() * 0.3; let a = f.a + (two ? (k * 2 - 3) * (0.35 + Math.abs(turn)) : turn), d = f.L * r.in(0.72, 0.9), x = t.x + Math.cos(f.a) * d - Math.sin(f.a) * f.bow * 0.10 * d, z = t.z + Math.sin(f.a) * d + Math.cos(f.a) * f.bow * 0.10 * d; const n = r.int(5, 11), M = []; let q = r.in(0.07, 0.13) + f.L * 0.008; const xb = x - Math.cos(a) * 0.5, zb = z - Math.sin(a) * 0.5; M.push([xb, h(xb, zb) - q * 1.3, zb, q * 0.8]);
      for (let i = 0; i < n; i++) { M.push([x, h(x, z) + q * (i === n - 1 ? -1.2 : 0.35 * Math.sin(i * 1.3 + f.w)), z, q]); a += r.bell() * 0.55; x += Math.cos(a) * 0.55; z += Math.sin(a) * 0.55; q *= 0.84; }
      this.skin.tube(M, { sides: 6, surf, solid: 'hard', flat: true, knob: 0.12, end: 'tip', what: 'roots' });
    }
  }

  // A strangler fig whose host has rotted away: a cage of roots, winding both ways and grown together, that parts round its openings.
  fig(t) {
    const r = this.r, F = t.fig, sk = this.skin, H = F.H, top = t.rad(H) * 0.96, wide = y => lerp(F.R * (1 + 0.34 * Math.exp(-y / 0.95)), top, Math.pow(smooth(H * 0.42, H * 0.98, y), 1.15)), wins = F.wins.map(W => ({ a: Math.atan2(W.c[2] - F.z, W.c[0] - F.x), y: W.c[1] - t.y0, W })), h = this.land.height, NA = 96, skinAt = new Map(), key = (y, a) => Math.round(y / 0.42) * 1000 + ((Math.round(a / TAU * NA) % NA) + NA) % NA;
    const strand = (a, twist, q, out, thin) => {
      const M = []; let w = twist, y = H + 0.6; const lo = thin ? -0.25 : 0.18; const ph = r() * TAU;
      let low = 9;          // how far its end still is above the ground where it comes down
      for (; y > lo || (low > (thin ? -0.3 : 0.2) && y > -4); y -= 0.42) {
        a += w * 0.42 + 0.03 * Math.sin(y * 1.7 + ph) + r.bell() * 0.02; const R = wide(Math.max(0, y)), rr = q * (1 + 0.45 * Math.exp(-Math.max(0, y) / 0.6) + 0.45 * smooth(H * 0.5, H, y)) * (1 + 0.12 * Math.sin(y * 2.3 + ph)) * (thin ? sat((y - lo) / 1.6 + 0.45) : 1);
        for (const v of wins) { let d = ((a - v.a + Math.PI) % TAU + TAU) % TAU - Math.PI; const B = (v.W.b + rr + 0.06) * 1.22, k = (y - v.y) / B; if (Math.abs(k) < 1) { const lim = Math.asin(Math.min(0.97, (v.W.a + rr + 0.07) * 1.1 * Math.sqrt(1 - k * k) / R)); if (Math.abs(d) < lim) { d = d < 0 ? -lim : lim; a = v.a + d; } } }
        const c = t.axis(Math.max(H, y)), s = smooth(0, H, y); let D = R + out * rr; if (thin) { let m = 0; for (const e of [-1, 0, 1]) m = Math.max(m, skinAt.get(key(y, a + e / NA * TAU)) || 0); if (m) D = Math.max(D, m + rr * 0.45); } else for (let e = -8; e <= 8; e++) { const w = Math.sin(e / NA * TAU) * R / rr; if (Math.abs(w) < 1) { const k = key(y, a + e / NA * TAU); skinAt.set(k, Math.max(skinAt.get(k) || 0, D + rr * Math.sqrt(1 - w * w))); } } M.push([lerp(F.x, c[0], s) + Math.cos(a) * D, t.y0 + y, lerp(F.z, c[1], s) + Math.sin(a) * D, rr]); const e = M[M.length - 1]; low = e[1] - h(e[0], e[2]);
      }
      let N = M; for (let k = 0; k < 2; k++) N = N.map((m, i) => i && i < N.length - 1 ? [0, 1, 2, 3].map(k => k === 1 ? m[1] : (N[i - 1][k] + 2 * m[k] + N[i + 1][k]) / 4) : m);          // smooth the corners the openings made
      if (!thin) { const e = N[N.length - 1]; let x = e[0], z = e[2], b = a + r.bell() * 0.5, rr = e[3] * 0.92; const door = wins.some(v => Math.abs(((a - v.a + Math.PI) % TAU + TAU) % TAU - Math.PI) < 0.75); if (door) N.push([x + Math.cos(a) * 0.08, h(x, z) - 0.15, z + Math.sin(a) * 0.08, rr * 1.2], [x + Math.cos(a) * 0.14, h(x, z) - 0.6, z + Math.sin(a) * 0.14, rr * 1.35]); else for (let i = 0, n = r.int(4, 8); i < n; i++) { x += Math.cos(b) * 0.5; z += Math.sin(b) * 0.5; b += r.bell() * 0.5; rr *= 0.8; N.push([x, h(x, z) + (i === n - 1 ? -rr * 1.5 : -0.15 * rr), z, rr]); } }
      sk.tube(N, { sides: F.plain ? (thin ? 4 : 7) : thin ? 6 : 11, surf: 2, solid: 'hard', flat: true, knob: 0.1, step: () => F.plain ? 0.62 : thin ? 0.42 : 0.24, epi: 0.15, what: 'fig' });
    };
    const n = F.plain ? 14 : 19; let a0 = r() * TAU; for (let i = 0; i < n; i++) strand(a0 + i / n * TAU + r.bell() * 0.1, (i % 2 ? 1 : -1) * r.in(0.02, 0.17), r.in(0.105, 0.21), i % 3 === 0 ? 0.35 : 0, false);
    for (let i = 0; i < (F.plain ? 7 : 18); i++) strand(a0 + r() * TAU, (i % 2 ? 1 : -1) * r.in(0.22, 0.55), r.in(0.035, 0.085), r.in(0.4, 1.2), true);
  }
}
