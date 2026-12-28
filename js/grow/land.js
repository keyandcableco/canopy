// Canopy — js/grow/land.js: the ground. Ridges and hollows, a winding stream cut into them, swellings where the giants' roots push the earth up, and what lies on it (litter, mud, moss, wet).
// The stream is a curve x = f(z), so it runs through the whole patch from one side to the other. Its water is level (y = 0): the bed is carved to lie below it everywhere.
import { rng, noise, sat, smooth, lerp } from './num.js';

export const EDGE = 128;          // the ground goes a little past HALF, so that the last trees stand on something
export const STEP = 0.5;          // metres from one point of the ground to the next

// ---- what the round jungle and the river (country.js) share. A patch of ground is g = { x0, z0: its corner, n, m: points along x and z, h: their heights }
// rolling ground, `relief` times as high as usual
export function hills(n2, x, z, relief = 1) { const t = 3.9 + relief * 3.1 * n2(x / 62 + 3.1, z / 62) + relief * 1.9 * n2(x / 29, z / 29 + 7.7); return t > 1.6 ? t : 1.6 - 0.7 * (1 - Math.exp(-(1.6 - t))); }          // hollows flatten out above the water
// ground of height t with a stream cut into it whose middle is d metres away and which is w wide to each side; far: too far off for anyone to see the small bumps
export function carve(n2, x, z, t, d, w, far = false) {
  const fine = far ? 0.34 * n2(x / 9.3, z / 9.3 + 2) : 0.34 * n2(x / 9.3, z / 9.3 + 2) + 0.13 * n2(x / 3.4 + 5, z / 3.4) + 0.045 * n2(x / 1.25, z / 1.25 + 9);
  const reach = 13 + 5 * n2(x / 21 + 8, z / 21), q = sat((d - w) / reach), bank = q * q * (3 - 2 * q) * 0.6 + Math.sqrt(q) * 0.4;
  const bed = d < w ? -0.14 - 0.42 * (1 - (d / w) ** 2) : -0.14 + 0.30 * sat((d - w) / 0.8);
  return lerp(bed, t, bank) + fine * (0.25 + 0.75 * sat((d - w) / 5));
}
// earth pushed up, [x, z, how far, how high, x1, z1]: a mound, or a ridge from one end to the other. rise: how much at (px, pz) from its first end
export function rise([x, z, rad, high, x1, z1], px, pz) { const ex = x1 - x, ez = z1 - z, L = ex * ex + ez * ez, t = L ? sat((px * ex + pz * ez) / L) : 0, dx = px - ex * t, dz = pz - ez * t; return high * (1 - 0.7 * t) * Math.exp(-(dx * dx + dz * dz) / (rad * rad)); }
export const SPREAD = 2.2;          // so many times `how far` it is felt
export function heap(g, b) {
  const { x0, z0, n, m, h } = g, [x, z, rad, , x1, z1] = b, R = rad * SPREAD, at = (v, o) => Math.round((v - o) / STEP);
  for (let k = Math.max(0, at(Math.min(z, z1) - R, z0)), ke = Math.min(m - 1, at(Math.max(z, z1) + R, z0)); k <= ke; k++) for (let i = Math.max(0, at(Math.min(x, x1) - R, x0)), ie = Math.min(n - 1, at(Math.max(x, x1) + R, x0)); i <= ie; i++) h[k * n + i] += rise(b, x0 + i * STEP - x, z0 + k * STEP - z);
}
// what lies on a patch, four parts of 255 for each point: litter, mud, moss, wet. trunks = [x, z, radius]. beyond(i, k): the height of a point past its rim (left out: as high as the one that asks)
export function litter(g, trunks, n2, beyond = null) {
  const { x0, z0, n, m, h } = g, mix = new Uint8Array(n * m * 4), near = new Float32Array(n * m), at = (v, o) => Math.round((v - o) / STEP);
  for (const [x, z, r] of trunks) { const R = r * 2 + 2; for (let k = Math.max(0, at(z - R, z0)), ke = Math.min(m - 1, at(z + R, z0)); k <= ke; k++) for (let i = Math.max(0, at(x - R, x0)), ie = Math.min(n - 1, at(x + R, x0)); i <= ie; i++) { const d = Math.hypot(x0 + i * STEP - x, z0 + k * STEP - z), v = sat(1 - (d - r) / (R - r)); if (v > near[k * n + i]) near[k * n + i] = v; } }
  for (let k = 0, o = 0; k < m; k++) for (let i = 0; i < n; i++, o++) {
    const x = x0 + i * STEP, z = z0 + k * STEP, y = h[o], off = (i, k) => beyond ? beyond(i, k) : y;
    const hollow = ((i > 3 ? h[o - 4] : off(i - 4, k)) + (i < n - 4 ? h[o + 4] : off(i + 4, k)) + (k > 3 ? h[o - 4 * n] : off(i, k - 4)) + (k < m - 4 ? h[o + 4 * n] : off(i, k + 4))) / 4 - y, a = n2(x / 5.3, z / 5.3 + 4), b = n2(x / 2.1 + 6, z / 2.1), c = n2(x / 11 + 2, z / 11);
    const wet = sat(1.15 - (y - 0.02) / 0.75 + 0.25 * b) * 0.9 + sat(hollow * 2.2 + 0.35 * c - 0.1) * 0.55, mud = sat(1.25 - y / 0.6 + 0.45 * b) + sat(1.6 * a + 0.7 * b - 0.62) * 0.7 + sat(hollow * 2.5 - 0.2) * 0.5;
    const moss = sat(near[o] * 0.9 + 0.8 * c + 0.55 * b - 0.28 + sat(1 - Math.abs(y - 0.7) / 0.6) * 0.45) * sat((y - 0.12) / 0.25), M = sat(mud) * (1 - 0.75 * moss), G = moss * 0.85, L = Math.max(0, 1 - M - G);
    mix[o * 4] = L * 255; mix[o * 4 + 1] = M * 255; mix[o * 4 + 2] = G * 255; mix[o * 4 + 3] = sat(wet) * 255;
  }
  return mix;
}

const N = EDGE * 2 / STEP + 1;
// where the stream goes, from the design in plan.js: [z, x]
const COURSE = [[-150, 8], [-122, -4], [-96, 6], [-72, -6], [-50, -13.5], [-26, -9], [-11, 1], [2, 6.5], [15, 4.6], [27, -3.5], [39, -13], [51, -13], [64, -18], [84, -10], [108, -20], [150, -12]];

export class Land {
  // arena: what is different there (arenas.js), or null for the jungle as it always was
  constructor(seed, arena = null) {
    this.arena = arena;
    const r = rng(seed, 'land'), nz = noise(seed ^ 0x51ab); this.nz = nz; this.waterY = 0;
    const pts = COURSE.map(([z, x], i) => [z, x + (Math.abs(z - 27) < 30 ? 0.4 : 2) * r.bell()]);
    this.sx = new Float32Array(601); this.sw = new Float32Array(601);          // the stream's middle and half width, every half metre of z from -150
    for (let i = 0, k = 0; i <= 600; i++) {
      const z = -150 + i * 0.5; while (k < pts.length - 2 && z > pts[k + 1][0]) k++;
      const a = pts[Math.max(0, k - 1)], b = pts[k], c = pts[k + 1], d = pts[Math.min(pts.length - 1, k + 2)], h = c[0] - b[0], t = (z - b[0]) / h, m0 = (c[1] - a[1]) / (c[0] - a[0]) * h, m1 = (d[1] - b[1]) / (d[0] - b[0]) * h;
      this.sx[i] = (2 * t ** 3 - 3 * t * t + 1) * b[1] + (t ** 3 - 2 * t * t + t) * m0 + (3 * t * t - 2 * t ** 3) * c[1] + (t ** 3 - t * t) * m1 + 0.5 * nz.n2(z / 7, 3.3);
      this.sw[i] = 1.75 + 0.75 * nz.n2(z / 13, 9.1) + 0.4 * nz.n2(z / 4.1, 5.2);
    }
    this.x0 = this.z0 = -EDGE; this.n = this.m = N; this.step = STEP; this.h = new Float32Array(N * N); this.mix = new Uint8Array(N * N * 4); this.bumps = [];
    for (let k = 0, o = 0; k < N; k++) for (let i = 0; i < N; i++, o++) this.h[o] = this.raw(-EDGE + i * STEP, -EDGE + k * STEP);
    this.height = (x, z) => {
      let u = (x + EDGE) / STEP, v = (z + EDGE) / STEP; u = u < 0 ? 0 : u > N - 1.001 ? N - 1.001 : u; v = v < 0 ? 0 : v > N - 1.001 ? N - 1.001 : v;
      const i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * N + i, h = this.h; return (h[o] * (1 - a) + h[o + 1] * a) * (1 - b) + (h[o + N] * (1 - a) + h[o + N + 1] * a) * b;
    };
  }
  // how far the stream's middle is, and its half width there
  stream(x, z) {
    const near = Math.round((z + 150) * 2); let best = 1e9, bi = 0; if (Math.abs(x - this.sx[near < 0 ? 0 : near > 600 ? 600 : near]) > 55) return [60, 1.8];
    for (let i = Math.max(0, near - 40), e = Math.min(600, near + 40); i <= e; i += 2) { const dx = x - this.sx[i], dz = z + 150 - i * 0.5, d = dx * dx + dz * dz; if (d < best) { best = d; bi = i; } }
    return [Math.sqrt(best), this.sw[bi]];
  }
  raw(x, z) { const { n2 } = this.nz, [d, w] = this.stream(x, z), A = this.arena; if (A) return this.other(x, z, d, w, A); return carve(n2, x, z, hills(n2, x, z) + 3.4 * smooth(84, 124, Math.hypot(x, z)), d, w); }          // the rim rises, so the end of the patch is never on the skyline
  other(x, z, d, w, A) { let h = hills(this.nz.n2, x, z, A.relief); if (A.flood) h = h * 0.62 - 3.5; h = carve(this.nz.n2, x, z, h + 3.4 * smooth(84, 124, Math.hypot(x, z)), d, w); if (A.winter) h += smooth(0.15, 1.3, h) * (0.24 * this.nz.n2(x / 6.5 + 11, z / 9) + 0.1 * this.nz.n2(x / 2.4, z / 2.4 + 5) + 0.12); return h; }          // (winter: drifts, not on the ice)
  // rock, `high` metres of it, wherever there is no stream and no way: a net of canyons. ways: the routes that run along their bottoms, each a closed line of points [x, z]
  rock(high, ways) {
    const { n2 } = this.nz, C = 8, G = new Map(), key = (a, b) => a * 4096 + b, cell = v => Math.floor((v + EDGE) / C) + 4; for (const W of ways) W.forEach((p, i) => { const q = W[(i + 1) % W.length], k = key(cell(p[0]), cell(p[1])); (G.get(k) || G.set(k, []).get(k)).push([p[0], p[1], q[0] - p[0], q[1] - p[1]]); });
    for (let k = 0, o = 0; k < N; k++) for (let i = 0; i < N; i++, o++) {
      const x = -EDGE + i * STEP, z = -EDGE + k * STEP, [d, w] = this.stream(x, z), wob = 1.8 * n2(x / 27, z / 27 + 4) + 1.1 * n2(x / 9.5 + 3, z / 9.5) + 0.55 * n2(x / 3.9, z / 3.9 + 6); let q = d - (w + 5.4 + wob); if (q <= 0) continue;
      let e = 256; const a = cell(x), b = cell(z); for (let u = a - 2; u <= a + 2; u++) for (let v = b - 2; v <= b + 2; v++) for (const p of G.get(key(u, v)) || []) { const X = x - p[0], Z = z - p[1], t = sat((X * p[2] + Z * p[3]) / (p[2] * p[2] + p[3] * p[3] || 1)), D = (X - p[2] * t) ** 2 + (Z - p[3] * t) ** 2; if (D < e) e = D; } q = Math.min(q, Math.sqrt(e) - Math.max(5.2, 6.4 + 0.8 * wob)); if (q <= 0) continue;
      const step = 0.5 + 0.12 * n2(x / 40, z / 40 + 11), ledge = 1.6 + 2.6 * sat(0.5 + 0.9 * n2(z / 17, 5)), y = high * (1 + 0.13 * n2(x / 33 + 9, z / 33)) * (step * smooth(0, 2.7, q) + (1 - step) * smooth(2.4 + ledge, 5.6 + ledge, q));          // as in country.js: a first cliff, a ledge, a second one
      this.h[o] += y + 0.3 * sat(y / 3) * (1 - smooth(5 + ledge, 8 + ledge, q)) * Math.sin(y * 2.7 + 3 * n2(x / 15, z / 15 + 2));
    }
  }
  // too steep for a tree
  cliff(x, z) { return !!this.arena?.gorge && this.slope(x, z, 0.8)[1] < 0.62; }
  // the ground, or the water over it
  deck(x, z) { const h = this.height(x, z); return this.arena && h < this.waterY ? this.waterY : h; }
  // earth pushed up: a mound (x, z, how far, how high) or, with a second end, a ridge along a root
  bump(x, z, rad, high, x1 = x, z1 = z) { this.bumps.push([x, z, rad, high, x1, z1]); }
  settle() { for (const b of this.bumps) heap(this, b); }
  // cut the ground down along a line, so that it rises no more than `rise` from one end to the other
  ease(x0, z0, x1, z1, wide, rise) {
    const ex = x1 - x0, ez = z1 - z0, L = ex * ex + ez * ez, a = this.height(x0, z0), b = Math.min(this.height(x1, z1), a + rise), n = this.nz.n2;
    for (let k = 0, o = 0; k < N; k++) for (let i = 0; i < N; i++, o++) { const px = -EDGE + i * STEP - x0, pz = -EDGE + k * STEP - z0, t = sat((px * ex + pz * ez) / L), d = Math.hypot(px - ex * t, pz - ez * t); if (d > wide) continue; const y = lerp(a, b, t) + 0.05 * n(px / 1.7, pz / 1.7); if (this.h[o] > y) this.h[o] = lerp(this.h[o], y, smooth(wide, wide * 0.35, d)); }
  }
  // what lies on the ground, once everything stands: trunks = [x, z, radius]
  cover(trunks) { this.mix = litter(this, trunks, this.nz.n2); }
  slope(x, z, e = 0.6) { const h = this.height, a = (h(x - e, z) - h(x + e, z)) / (2 * e), b = (h(x, z - e) - h(x, z + e)) / (2 * e), l = Math.sqrt(a * a + 1 + b * b); return [a / l, 1 / l, b / l]; }
}
