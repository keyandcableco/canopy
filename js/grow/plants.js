// Canopy — js/grow/plants.js: everything that is set out rather than grown: leaves of the canopy, ferns, broad leaves, shrubs, seedlings, rocks, logs, sticks, what grows on limbs and what hangs from them.
// Undergrowth comes in patches of one kind, big plants in the middle and small ones at the rim, where the ground suits it: ferns and broad leaves in the damp, shrubs where light falls. Pieces are picked by group and scaled by their real size.
import { rng, sat, lerp, unit, standing, aim, TAU } from './num.js';
import { HALF, PLAY } from '../const.js';

// sizes to work with until the baked pieces are there (the real table comes from assets.json)
const M = (group, species, x, y, z, y0 = 0) => ({ group, species, lo: [-x / 2, y0, -z / 2], hi: [x / 2, y0 + y, z / 2] });
export const STAND_IN = {
  fern_a: M('fern', 'fern', 0.6, 0.28, 0.6), fern_b: M('fern', 'fern', 1.0, 0.42, 0.9), fern_c: M('fern', 'fern', 0.87, 0.34, 0.78), broad_a: M('broad', 'anthurium', 0.9, 0.5, 1.1), broad_b: M('broad', 'anthurium', 0.75, 0.46, 0.57), broad_c: M('broad', 'calathea', 0.6, 0.42, 0.53), broad_d: M('broad', 'calathea', 0.4, 0.3, 0.44),
  small_a: M('small', 'sorrel', 0.3, 0.1, 0.3), small_b: M('small', 'periwinkle', 0.25, 0.4, 0.3), small_c: M('small', 'weed', 0.3, 0.08, 0.28), shrub_a: M('shrub', 'shrub', 1.1, 1.3, 1.1), shrub_b: M('shrub', 'shrub', 0.8, 0.9, 0.8), epi_a: M('epi', 'fern', 0.6, 0.28, 0.6), epi_b: M('epi', 'anthurium', 0.4, 0.3, 0.4),
  rock_a: M('rock', 'rock', 1.3, 1.0, 1.8, -0.07), rock_b: M('rock', 'rock', 2.2, 1.4, 3.2, -0.6), rock_c: M('rock', 'rock', 1.2, 0.53, 1.0), log_a: M('log', 'log', 3.05, 0.3, 0.3), log_b: M('log', 'log', 4.05, 1.06, 1.06, -0.33), stick_a: M('stick', 'stick', 0.33, 0.34, 1.3, -0.14), stick_b: M('stick', 'stick', 0.15, 0.14, 1.0, -0.06),
  fir_a: M('needle', 'needle', 1.2, 1.76, 0.5), fir_b: M('needle', 'needle', 1.4, 2.23, 0.8), fir_c: M('needle', 'needle', 1.7, 2.74, 1.2), pine_a: M('needle', 'needle', 1.2, 1.82, 0.9), pine_b: M('needle', 'needle', 1.3, 2.47, 0.95), firlet_a: M('needle', 'needle', 2.6, 2.82, 2.5), firlet_b: M('needle', 'needle', 3.7, 5.28, 4), pinelet_a: M('needle', 'needle', 2.65, 3.27, 2.85),
  canopy_a: M('canopy', 'canopy', 2.5, 1.74, 2.9), canopy_b: M('canopy', 'canopy', 2.9, 1.45, 3.0), canopy_c: M('canopy', 'canopy', 2.2, 1.4, 2.1), drape_a: M('drape', 'drape', 0.6, 2.0, 0.6, -2.0), drape_b: M('drape', 'drape', 0.5, 1.2, 0.5, -1.2),
};
const Q = [0, 0, 0, 1];
// the scanned logs, measured from their meshes: lines = the middle of the trunk and of its side stump (x, y, z, how thick), which is what one bumps into. The bent one was scanned standing on that stump, so it is tipped until it lies on both its ends;
// low: where its underside is then
const WOOD = {
  log_a: { tip: 0, low: -0.03, lines: [[[-2.8, 0.37, 0.01, 0.07], [-2, 0.26, 0, 0.18], [-1.2, 0.19, 0, 0.2], [0, 0.13, 0.04, 0.18], [1.4, 0.16, 0.03, 0.18], [2.8, 0.21, 0.03, 0.16]]] },
  log_b: { tip: 0.165, low: 0.31, lines: [[[-2.9, 1.17, 0.4, 0.17], [-2.4, 0.96, 0.45, 0.25], [-1.8, 0.74, 0.2, 0.25], [-1.4, 0.6, -0.07, 0.3], [-0.5, 0.86, -0.27, 0.27], [0.3, 1, -0.2, 0.29], [1.5, 1.06, -0.08, 0.3], [2.4, 1.1, -0.09, 0.34], [2.95, 0.96, 0, 0.22]], [[-1.7, 0.42, -0.36, 0.14], [-2.2, 0.4, -0.04, 0.1], [-2.4, 0.03, -0.22, 0.1]]] },
};
// v turned by q
const turn = ([x, y, z, w], [a, b, c]) => { const i = 2 * (y * c - z * b), j = 2 * (z * a - x * c), k = 2 * (x * b - y * a); return [a + w * i + y * k - z * j, b + w * j + z * i - x * k, c + w * k + x * j - y * i]; };

export class Garden {
  // plan: { keep, wins, figs }. inside(x, z): there one can bump into things. name: of their random numbers
  constructor(seed, meshes, plan, land, solids, inside, name = 'plants') {
    Object.assign(this, { r: rng(seed, name), seed, plan, land, solids, inside, low: plan.wins.filter(W => W.up < 4.5), out: {}, shade: [], n: {} }); this.g = {};
    for (const [name, m] of Object.entries(meshes)) { const w = m.hi[0] - m.lo[0], d = m.hi[2] - m.lo[2], h = m.hi[1] - m.lo[1]; (this.g[m.group] ||= []).push({ name, group: m.group, sp: m.species, w: (w + d) / 2, wx: w, wz: d, h, top: m.hi[1], lo: m.lo, hi: m.hi }); }
    // a kind whose biggest piece is knee-high at most is ground cover, whatever it was filed under
    const big = {}; for (const m of [...(this.g.broad || []), ...(this.g.fern || [])]) big[m.sp] = Math.max(big[m.sp] || 0, m.top); const low = (this.g.broad || []).filter(m => big[m.sp] < 0.25); if (low.length && low.length < this.g.broad.length) { this.g.broad = this.g.broad.filter(m => !low.includes(m)); (this.g.small ||= []).push(...low.map(m => ({ ...m, group: 'small' }))); }
    for (const l of Object.values(this.g)) l.sort((a, b) => a.name < b.name ? -1 : 1);
  }
  add(m, x, y, z, q, s, tint, occ) { (this.out[m.name] ||= []).push(x, y, z, q[0], q[1], q[2], q[3], s, Math.max(-1, Math.min(1, tint)), sat(occ)); this.n[m.group] = (this.n[m.group] || 0) + 1; }
  // is a plant `top` high and `foot` wide in the way here? Low ones may stand under a route, tall ones only beside it; nothing in a window
  free(x, y, z, top, foot) {
    const d = this.plan.keep.d(x, y + top, z); if (d < (top < 0.6 ? -0.85 : top < 1 ? -0.35 : foot * 0.35)) return false;
    for (const W of this.low) { const a = x - W.c[0], b = z - W.c[2]; if (a * a + b * b > 36) continue; const e = a * W.n[0] + b * W.n[2]; if (Math.abs(e) > 4) continue; const p = a * W.u[0] + b * W.u[2], q = y + top - W.c[1]; if (Math.hypot(Math.max(0, Math.abs(p) - foot * 0.35) / W.a, Math.min(0, q) / W.b) < 0.86) return false; } return true;
  }

  // near(l): does one get to this tuft? most: so many of those are soft things to fly into
  canopy(leaves, near = l => l.y < 24 && Math.hypot(l.x, l.z) < PLAY, most = 300) {
    const r = this.r, G = this.g.canopy || [], N = Object.fromEntries((this.g.needle || []).map(m => [m.name, m])); if (!G.length) return; let soft = 0;
    for (const l of leaves) {
      if (l.needle) {                                  // a conifer's bough (js/grow/conifers.js): along its limb, upper side up, as long as it was grown; its middle is soft
        const m = N[l.needle]; if (!m) continue; this.add(m, l.x, l.y, l.z, aim(l.d, l.up, Q), l.len / m.hi[1], l.tint, l.occ); const R = l.len * 0.2;
        if (soft < most && l.soft && near(l)) { const c = [l.x + l.d[0] * l.len * 0.5, l.y + l.d[1] * l.len * 0.5, l.z + l.d[2] * l.len * 0.5], d = this.plan.keep.d(...c); if (d > R + 0.75 && d < 4.4) { this.solids.sphere(c[0], c[1], c[2], R, { mat: 'leaf' }); soft++; } } continue; }
      const id = l.t?.id ?? 0, m = G[(id + (r() < 0.22 ? 1 + id % 3 : 0)) % G.length], s = Math.max(0.35, Math.min(3.2, l.size / ((m.w + m.h) / 2))), low = l.t ? (l.y - l.t.y0) / l.t.H : 0.8; this.add(m, l.x, l.y, l.z, standing(l.d, r() * TAU, Q), s, l.low ? r.in(0, 0.7) : ((l.t?.id ?? 0) % 7) / 5 - 0.7 + r.in(-0.25, 0.25), l.low ? r.in(0.8, 1) : lerp(0.7, 1, sat((low - 0.6) / 0.35)));
      // the heart of a big tuft slows a quad down; only near the routes, where one may get to
      if (soft < most && l.size > 1.9 && near(l)) { const c = [l.x + l.d[0] * l.size * 0.45, l.y + l.d[1] * l.size * 0.45, l.z + l.d[2] * l.size * 0.45], d = this.plan.keep.d(...c); if (d > l.size * 0.3 + 0.75 && d < 4.4) { this.solids.sphere(c[0], c[1], c[2], l.size * 0.3, { mat: 'leaf' }); soft++; } } }
    this.soft = soft;
  }

  // ferns and small leaves along limbs, vines hanging from them. count(total): how many of each, from how much limb there is
  epiphytes(perch, hang, count) {
    const r = this.r, keep = this.plan.keep, E = this.g.epi || this.g.fern || [], D = this.g.drape || [], pick = perch.filter(p => this.inside(p[0], p[2])), total = pick.reduce((a, p) => a + p[7], 0), [sit, dangle] = count(total), k = sit / Math.max(1, total);
    for (const p of pick) { const [x, y, z, q, ax, ay, az, w] = p; let n = w * k; for (; n > 0; n--) { if (n < 1 && r() > n) break; if (!E.length) break;
      const t = r(), px = lerp(x, ax, t), py = lerp(y, ay, t), pz = lerp(z, az, t), a = r.bell() * 0.7, d = unit(x - ax, y - ay, z - az), side = unit(-d[2], 0, d[0]), up = unit(side[0] * Math.sin(a) - d[0] * d[1] * 0.5, Math.cos(a), side[2] * Math.sin(a) - d[2] * d[1] * 0.5), m = r.pick(E), moss = m.sp === 'moss', size = moss ? r.in(0.16, 0.34) : Math.min(1.15, r.in(0.28, 0.62) + q * 1.6) * (r() < 0.12 ? 1.4 : 1), s = Math.min(2.8, size / m.w), on = moss ? q * 0.95 - m.top * s * 0.4 : q * 0.9, X = px + up[0] * on, Y = py + up[1] * on, Z = pz + up[2] * on;          // cushions of moss stay small and sit into the bark
      if (!this.clearOf(X + up[0] * m.h * s * 0.7, Y + up[1] * m.h * s * 0.7, Z + up[2] * m.h * s * 0.7, m.w * s * 0.3)) continue; this.add(m, X, Y, Z, standing(up, r() * TAU, Q), s, r.in(-0.1, 0.9), 0.95); } }
    if (!D.length) return; const drop = (x, y, z, len) => { const m = r.pick(D), L = -m.lo[1] || m.h, s = Math.max(0.5, Math.min(1.8, len / L)); for (const v of [0.1, 0.5, 1]) if (keep.d(x, y - L * s * v, z) < 0.3) return; if (y - L * s < this.land.height(x, z) + 0.2) return; this.add(m, x, y, z, standing([0, 1, 0], r() * TAU, Q), s, r.in(-0.4, 0.8), 0.95); };
    const all = pick.filter(p => p[1] - this.land.height(p[0], p[2]) > 2.5); for (let i = 0, n = Math.min(all.length, dangle); i < n; i++) { const p = r.pick(all); drop(p[0], p[1] - p[3] * 0.7, p[2], r.in(0.7, 2.6)); } for (const h of hang) if (r() < h[3]) drop(h[0], h[1], h[2], r.in(0.5, 1.7));
  }
  clearOf(x, y, z, R) { if (this.plan.keep.d(x, y, z) < R * 0.5 - 0.12) { for (const W of this.plan.wins) { const a = [x - W.c[0], y - W.c[1], z - W.c[2]], e = a[0] * W.n[0] + a[1] * W.n[1] + a[2] * W.n[2]; if (Math.abs(e) < 3 && Math.hypot((a[0] * W.u[0] + a[1] * W.u[1] + a[2] * W.u[2]) / W.a, (a[0] * W.v[0] + a[1] * W.v[1] + a[2] * W.v[2]) / W.b) > 0.9) return Math.hypot(...a) < 5; } return false; } return true; }

  // the first view, set by hand like a photograph: ferns dark against the light in both lower corners, a stone by the water, the middle left open
  start() {
    const { r, land, plan } = this, S = plan.start;
    for (const [g, p, d, size, turn] of [['fern', -1.75, 1.75, 1.25], ['fern', -2.7, 2.9, 1.9], ['broad', -3.4, 4.4, 1.5], ['fern', -4.3, 5.2, 2.1], ['fern', 2.0, 2.0, 1.4], ['broad', 2.9, 2.7, 1.5], ['fern', 3.6, 4.0, 2.2], ['fern', 5.0, 5.2, 1.8], ['broad', 2.6, 8.6, 1.1], ['fern', -2.6, 9.6, 1.3], ['fern', 2.3, 10.6, 1.5], ['fern', -2.2, 11.6, 1.2], ['small', -1.2, 3.6, 0.5], ['small', 1.1, 4.4, 0.45], ['small', 1.6, 6.4, 0.5], ['small', -1.5, 7.2, 0.5], ['shrub', -5.6, 6.6, 2.2], ['shrub', 6.2, 7.6, 2.0]]) {
      const G = this.g[g]; if (!G) continue; const [x, z] = S.fromStart(p, d), y = land.height(x, z), m = r.pick(G), s = Math.max(0.45, Math.min(3.2, size / (g === 'shrub' ? m.top : m.w))); if (y < land.waterY) continue; this.add(m, x, y - 0.02, z, standing(unit(r.bell() * 0.15, 1, r.bell() * 0.15), turn ?? r() * TAU, Q), s, r.in(-0.2, 0.7), 0.95); this.shade.push([x, y + 0.4, z, size * size * 0.7]); }
  }
  // the forest floor of the round jungle. soft: how full it is, apart from everything one can bump into
  undergrowth(density, sun, trees, logs, soft = 1.8) {
    const { r, land, plan } = this, S = land.step, disc = R => { const a = r() * TAU, e = Math.sqrt(r()) * R; return [Math.cos(a) * e, Math.sin(a) * e]; };
    const spot = i => { if (i % 5 === 0) { const a = r() * TAU, e = r.in(PLAY - 6, HALF + 18); return [Math.cos(a) * e, Math.sin(a) * e]; } if (i % 5 < 3) return this.beside(r.pick(r.pick(plan.routes).path)); const e = Math.sqrt(r()) * (PLAY + 6), a = r() * TAU; return [Math.cos(a) * e, Math.sin(a) * e]; };
    this.floor({ density: density * soft, each: density, sun, spot, trees, logs, steep: !!land.arena?.gorge, room: (x, z) => Math.abs(x) < HALF && Math.abs(z) < HALF && !plan.ruins?.stone(x, z), edge: (x, z) => sat((Math.hypot(x, z) - PLAY + 4) / 8), mix: (x, z, k) => land.mix[(Math.round((z - land.z0) / S) * land.n + Math.round((x - land.x0) / S)) * 4 + k] / 255,
      stream: z => { const i = Math.round((z + 150) * 2); return [land.sx[i], land.sw[i]]; }, banks: [-118, 118], bed: [-116, 116], stones: 70 * density, stoneAt: () => disc(HALF), stoneRoom: (x, z) => Math.hypot(x, z) <= HALF && !land.cliff(x, z) && !plan.ruins?.built(x, z, 0.7), wood: 34 * density, tries: 400, woodAt: () => { let p = disc(PLAY + 12); while (land.cliff(...p) || plan.ruins?.built(p[0], p[1], 3)) p = disc(PLAY + 12); return p; }, sticks: 850 * density });
  }
  beside(p) { const r = this.r, a = r() * TAU, e = 1.6 + r() * r() * 11; return [p[0] + Math.cos(a) * e, p[2] + Math.sin(a) * e]; }          // somewhere near a point of a route

  // everything that lies and stands on the ground. What differs between the round jungle and a piece of the river:
  //   density: undergrowth for the area, each: what is counted by the place (at a tree's foot, along the stream), sun: a SunMap, spot(i): where to look for a place, steep: there are walls, on which little grows, room(x, z): may plants be there at all, edge(x, z): 0..1 out where the scenery begins,
  //   mix(x, z, k): what lies on the ground, trees, logs, stream(z): [x of its middle, half width], banks, bed: from which z to which, stones, stoneAt(), stoneRoom(x, z), wood, woodSize (how big), tries, woodAt(), sticks: how many, and where
  floor(o) {
    const { r, land, plan } = this, { density, each, room, spot, edge, mix, trees, sun } = o, h = land.height, n2 = land.nz.n2, g = this.g;
    const light = (x, z) => { let s = 0; for (const [a, b] of [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]]) s += sun.sun(x + a, h(x + a, z + b), z + b); return s / 5; };
    const cells = new Map(), key = (i, j) => i * 1e6 + j; for (const t of trees) { const k = key(Math.floor(t.x / 8), Math.floor(t.z / 8)); (cells.get(k) || cells.set(k, []).get(k)).push([t.x, t.z, t.kind === 'giant' ? t.R * 1.3 : t.R * 1.3 + 0.1]); }
    const trunk = (x, z, gap) => { const i = Math.floor(x / 8), j = Math.floor(z / 8); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const s of cells.get(key(i + a, j + b)) || []) if ((s[0] - x) ** 2 + (s[1] - z) ** 2 < (s[2] + gap) ** 2) return true; return plan.figs.some(F => Math.hypot(F.x - x, F.z - z) < F.R + 0.5); };
    // one plant; bush: how far it leans with the ground
    const plant = (m, x, z, s, tint, occ, tilt = 0.6) => { if (!room(x, z)) return false; const y = h(x, z), foot = m.w * s, top = m.top * s; if (y < land.waterY + 0.03 || trunk(x, z, foot * 0.12) || !this.free(x, y, z, top, foot)) return false; const u = land.slope(x, z); if (o.steep && u[1] < 0.55 && (s > 1.7 || r() > 0.4)) return false; const d = unit(u[0] * tilt + r.bell() * 0.12, 1, u[2] * tilt + r.bell() * 0.12); this.add(m, x, y - 0.015 * s, z, standing(d, r() * TAU, Q), s, tint, occ); this.shade.push([x, y + top * 0.6, z, foot * foot * 0.7]); return true; };
    const patches = (group, count, want, per, spread, size, by, tint, fall = 0.45) => {
      const G = g[group]; if (!G) return; const kinds = [...new Set(G.map(m => m.sp))]; let made = 0; count = Math.round(count * density);
      for (let i = 0; i < count * 14 && made < count; i++) {
        const [x, z] = spot(i); if (!room(x, z) || h(x, z) < land.waterY + 0.05 || want(x, z) < r()) continue; const sp = r.pick(kinds), K = G.filter(m => m.sp === sp), n = r.int(per[0], per[1]), R = spread * r.in(0.6, 1.4) * Math.sqrt(n / per[1]), k0 = r.in(size[0], size[1]), stretch = r.in(1, 2.2), a0 = r() * TAU, T = tint(x, z);
        for (let j = 0; j < n; j++) { const e = Math.sqrt((j + 0.3) / n), a = r() * TAU, u = Math.cos(a) * e * R * stretch, v = Math.sin(a) * e * R / stretch, px = x + u * Math.cos(a0) - v * Math.sin(a0), pz = z + u * Math.sin(a0) + v * Math.cos(a0), m = r.pick(K), real = by === 'h' ? m.top : m.w, s = Math.max(0.45, Math.min(3.4, k0 * (1 - fall * e) * r.in(0.75, 1.2) / real)); plant(m, px, pz, s, T + r.bell() * 0.35, lerp(0.72, 1, e)); } made++;
      }
    };
    const damp = (x, z) => sat(mix(x, z, 3) * 0.9 + mix(x, z, 2) * 0.5 + 0.42 * n2(x / 17 + 3, z / 17) + 0.34), lush = (x, z) => damp(x, z) * 1.3 - 0.45;
    patches('shrub', 560, (x, z) => sat(light(x, z) * 1.6 + 0.12 + 0.4 * n2(x / 13, z / 13 + 8)) + edge(x, z) * 0.7, [2, 6], 2.0, [1.2, 3.0], 'h', lush);
    patches('fern', 500, (x, z) => damp(x, z) * 0.95 + 0.05 + edge(x, z) * 0.3, [4, 13], 2.5, [1.4, 3.1], 'w', lush);
    patches('broad', 430, (x, z) => sat(damp(x, z) * 1.2 - 0.12), [3, 11], 1.8, [1.1, 2.4], 'w', lush);
    patches('small', 420, (x, z) => 0.35 + 0.5 * mix(x, z, 0) + light(x, z) * 0.5, [5, 14], 2.0, [0.34, 0.95], 'w', (x, z) => lush(x, z) + 0.1, 0.3);
    // ferns where they love to stand: at the feet of the giants, along the stream, beside fallen wood
    const F = g.fern || [], B = g.broad || F, near = (x, z, n, R, k) => { if (F.length) for (let i = 0; i < n * each; i++) { const a = r() * TAU, e = R * (0.6 + 0.5 * r()), m = r.pick(r() < 0.72 ? F : B); plant(m, x + Math.cos(a) * e, z + Math.sin(a) * e, Math.max(0.5, Math.min(2.8, r.in(0.8, 2.1) * k / m.w)), r.in(0, 0.8), 0.85); } };
    for (const t of o.feet || trees) if (t.kind === 'giant' && t.near) near(t.x, t.z, r.int(5, 12), t.R * 1.5 + 1.0, 1); for (let z = o.banks[0]; z < o.banks[1]; z += 1.1) { const [x, w] = o.stream(z); for (const s of [-1, 1]) if (r() < 0.55 + 0.5 * n2(z / 6, s * 9)) near(x + s * (w + 0.9), z, r.int(1, 3), 0.7, 0.9); }
    for (const { S: L } of o.logs) for (let i = 1; i < L.length; i += 2) if (L[i][1] - h(L[i][0], L[i][2]) < 1.6) near(L[i][0], L[i][2], 2, L[i][3] + 0.55, 0.9);
    this.stones(o); this.wood(o);
    // sticks and twigs in the litter
    const K = g.stick || []; for (let i = 0, n = K.length ? o.sticks : 0; i < n; i++) { const [x, z] = spot(i); if (!room(x, z) || h(x, z) < 0.02) continue; const m = r.pick(K), s = r.in(0.7, 1.9), u = land.slope(x, z); this.add(m, x, h(x, z) + 0.03 * s, z, standing(unit(u[0] + r.bell() * 0.12, u[1], u[2] + r.bell() * 0.12), r() * TAU, Q), s, r.in(-1, 0.2), 0.9); }
  }

  // stones: in the stream and on its banks, a few big ones elsewhere. Solid as a string of balls along their longest side.
  stones(o) {
    const { r, land } = this, G = this.g.rock || [], h = land.height; if (!G.length) return;
    const put = (x, z, size) => { const m = r.pick(G), s = Math.max(0.12, Math.min(2.2, size / Math.max(m.wx, m.wz))), y = h(x, z), ht = m.hi[1] * s; if (this.plan.keep.d(x, y + ht, z) < 0.25 + size * 0.25 || !o.stoneRoom(x, z)) return; const u = land.slope(x, z), yaw = r() * TAU, q = standing(unit(u[0] * 0.7 + r.bell() * 0.1, 1, u[2] * 0.7 + r.bell() * 0.1), yaw, Q), sink = (Math.max(0, -m.lo[1]) * 0.2 + r.in(0.04, 0.2) * m.hi[1]) * s; this.add(m, x, y - sink, z, q, s, r.in(-0.6, 0.6), 1); if (size < 0.35 || !this.inside(x, z)) return;
      const a = m.wx * s / 2, b = m.wz * s / 2, ay = (m.hi[1] - Math.max(m.lo[1], -0.1)) * s / 2, long = a > b, R = Math.min(ay * 1.05, Math.min(a, b) * 0.95), L = Math.max(0, Math.max(a, b) - R) * 0.9, c = Math.cos(yaw), k = Math.sin(yaw), dx = long ? c : k, dz = long ? -k : c, Y = y - sink + m.hi[1] * s - R; for (const t of L > R * 0.4 ? [-1, -0.33, 0.33, 1] : [0]) this.solids.sphere(x + dx * L * t, Y - Math.abs(t) * R * 0.25, z + dz * L * t, R, { mat: 'hard', what: 'stone' }); };
    for (let z = o.bed[0]; z < o.bed[1]; z += 1.25) { const [x, w] = o.stream(z), n = land.nz.n2(z / 9, 2.2); for (let k = 0; k < 3 * o.each; k++) if (r() < 0.42 + n * 0.8) { const s = r.sign(); put(x + s * w * r.in(0.35, 1.5), z + r.bell(), Math.pow(r(), 2.2) * 1.5 + 0.16); } }
    for (let i = 0; i < o.stones; i++) { const [x, z] = o.stoneAt(), big = Math.pow(r(), 2) * 2.2 + 0.4; put(x, z, big); for (let k = r.int(1, 4); k > 0; k--) put(x + r.bell() * (big + 0.6), z + r.bell() * (big + 0.6), big * r.in(0.15, 0.5)); }
  }
  // scanned dead trunks lying about. Each is turned until the ground carries it all along, or it is left out: a log that hangs in the air looks wrong. Solid along its own middle line, so one can fly wherever one sees through
  wood(o) {
    const { r, land } = this, G = (this.g.log || []).filter(m => WOOD[m.name]), h = land.height; if (!G.length) return;
    for (let i = 0, n = 0; i < o.tries && n < o.wood; i++) {
      const [x, z] = o.woodAt(), m = r.pick(G), { tip, low, lines } = WOOD[m.name], s = r.in(0.8, 1.5) * (o.woodSize || 1), L = m.wx * s * 0.46; if (o.trees.some(t => Math.hypot(t.x - x, t.z - z) < t.R + 1.7)) continue;
      let yaw, dx, dz, y0, y1, hump, lies = false; for (let k = 0; k < 6 && !lies; k++) { yaw = r() * TAU; dx = Math.cos(yaw); dz = -Math.sin(yaw); y0 = h(x - dx * L, z - dz * L); y1 = h(x + dx * L, z + dz * L); const d = [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75].map(t => h(x + dx * L * t, z + dz * L * t) - lerp(y0, y1, t / 2 + 0.5)); hump = Math.max(0, ...d); lies = hump - Math.min(0, ...d) < 0.25 + 0.1 * s; }
      const y = (y0 + y1) / 2 + hump * 0.7; if (!lies || y < 0.1) continue; const up = unit(-dx * (y1 - y0) / (2 * L), 1, -dz * (y1 - y0) / (2 * L)), [a, b, c, w] = standing(up, yaw, Q), e = -Math.sin(tip / 2), f = Math.cos(tip / 2), q = [a * f + b * e, b * f - a * e, c * f + w * e, w * f - c * e], sink = (low + 0.05) * s, at = [x - up[0] * sink, y - up[1] * sink, z - up[2] * sink];          // q: tipped first, then stood on the slope
      const W = lines.map(l => l.map(p => { const v = turn(q, p); return [at[0] + v[0] * s, at[1] + v[1] * s, at[2] + v[2] * s, p[3] * s]; })); if (W.some(l => l.some((p, j) => this.plan.keep.d(p[0], p[1], p[2]) < p[3] + 0.3 || (j && this.plan.keep.d((p[0] + l[j - 1][0]) / 2, (p[1] + l[j - 1][1]) / 2, (p[2] + l[j - 1][2]) / 2) < p[3] + 0.3)))) continue;
      this.add(m, ...at, q, s, r.in(-0.6, 0.5), 1); if (this.inside(x, z)) for (const l of W) for (let j = 1; j < l.length; j++) { const p = l[j - 1], t = l[j]; this.solids.capsule(p[0], p[1], p[2], t[0], t[1], t[2], (p[3] + t[3]) / 2, { mat: 'hard', what: 'dead wood' }); } n++;
      const F = this.g.fern || []; for (let j = 0; j < 6 && F.length; j++) { const t = r.in(-1, 1), sd = r.sign() * (0.3 * s + r.in(0.25, 0.6)), f = r.pick(F), px = x + dx * L * t - dz * sd, pz = z + dz * L * t + dx * sd; this.add(f, px, h(px, pz), pz, standing(unit(r.bell() * 0.2, 1, r.bell() * 0.2), r() * TAU, Q), Math.min(2, r.in(0.5, 1.1) / f.w), r.in(0, 0.8), 0.8); }
    }
  }
  items() { const o = {}; for (const [k, v] of Object.entries(this.out)) o[k] = Float32Array.from(v); return o; }
}
