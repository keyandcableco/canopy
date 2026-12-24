// Canopy — js/grow/land.js: the ground. Ridges and hollows, a winding stream cut into them, swellings where the giants' roots push the earth up, and what lies on it (litter, mud, moss, wet).
// The stream is a curve x = f(z), so it runs through the whole patch from one side to the other. Its water is level (y = 0): the bed is carved to lie below it everywhere.
import { rng, noise, sat, smooth, lerp } from './num.js';

export const EDGE = 128;          // the ground goes a little past HALF, so that the last trees stand on something
const STEP = 0.5, N = EDGE * 2 / STEP + 1;
// where the stream goes, from the design in plan.js: [z, x]
const COURSE = [[-150, 8], [-122, -4], [-96, 6], [-72, -6], [-50, -13.5], [-26, -9], [-11, 1], [2, 6.5], [15, 4.6], [27, -3.5], [39, -13], [51, -13], [64, -18], [84, -10], [108, -20], [150, -12]];

export class Land {
  constructor(seed) {
    const r = rng(seed, 'land'), nz = noise(seed ^ 0x51ab); this.nz = nz; this.waterY = globalThis.PROTO?.water || 0;
    const pts = COURSE.map(([z, x], i) => [z, x + (Math.abs(z - 27) < 30 ? 0.4 : 2) * r.bell()]);
    this.sx = new Float32Array(601); this.sw = new Float32Array(601);          // the stream's middle and half width, every half metre of z from -150
    for (let i = 0, k = 0; i <= 600; i++) {
      const z = -150 + i * 0.5; while (k < pts.length - 2 && z > pts[k + 1][0]) k++;
      const a = pts[Math.max(0, k - 1)], b = pts[k], c = pts[k + 1], d = pts[Math.min(pts.length - 1, k + 2)], h = c[0] - b[0], t = (z - b[0]) / h, m0 = (c[1] - a[1]) / (c[0] - a[0]) * h, m1 = (d[1] - b[1]) / (d[0] - b[0]) * h;
      this.sx[i] = (2 * t ** 3 - 3 * t * t + 1) * b[1] + (t ** 3 - 2 * t * t + t) * m0 + (3 * t * t - 2 * t ** 3) * c[1] + (t ** 3 - t * t) * m1 + 0.5 * nz.n2(z / 7, 3.3);
      this.sw[i] = 1.75 + 0.75 * nz.n2(z / 13, 9.1) + 0.4 * nz.n2(z / 4.1, 5.2);
    }
    this.x0 = this.z0 = -EDGE; this.n = N; this.step = STEP; this.h = new Float32Array(N * N); this.mix = new Uint8Array(N * N * 4); this.bumps = [];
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
  raw(x, z) {
    const { n2 } = this.nz, r = Math.hypot(x, z);
    let t = 3.9 + 3.1 * n2(x / 62 + 3.1, z / 62) + 1.9 * n2(x / 29, z / 29 + 7.7); t = t > 1.6 ? t : 1.6 - 0.7 * (1 - Math.exp(-(1.6 - t)));          // hollows flatten out above the water
    t += 3.4 * smooth(84, 124, r);                                               // the rim rises, so the end of the patch is never on the skyline
    const fine = 0.34 * n2(x / 9.3, z / 9.3 + 2) + 0.13 * n2(x / 3.4 + 5, z / 3.4) + 0.045 * n2(x / 1.25, z / 1.25 + 9);
    const [d, w] = this.stream(x, z), reach = 13 + 5 * n2(x / 21 + 8, z / 21), q = sat((d - w) / reach), bank = q * q * (3 - 2 * q) * 0.6 + Math.sqrt(q) * 0.4;
    const bed = d < w ? -0.14 - 0.42 * (1 - (d / w) ** 2) : -0.14 + 0.30 * sat((d - w) / 0.8);
    let H = lerp(bed, t, bank) + fine * (0.25 + 0.75 * sat((d - w) / 5));
    const Q = globalThis.PROTO; if (Q?.gorge) { const e = d - w - 1.6 - 1.5 * n2(x / 11, z / 11) - 0.7 * n2(x / 4, z / 4), a = Q.gorge; H += a * (0.45 * smooth(0, 2.6, e) + 0.55 * smooth(3.4 + n2(z / 9, 3), 7.5, e)); }
    return H;
  }
  // earth pushed up: a mound (x, z, how far, how high) or, with a second end, a ridge along a root
  bump(x, z, rad, high, x1 = x, z1 = z) { this.bumps.push([x, z, rad, high, x1, z1]); }
  settle() {
    const h = this.h;
    for (const [x, z, rad, high, x1, z1] of this.bumps) {
      const R = rad * 2.2, ex = x1 - x, ez = z1 - z, L = ex * ex + ez * ez, at = v => Math.max(0, Math.min(N - 1, Math.round((v + EDGE) / STEP)));
      for (let k = at(Math.min(z, z1) - R), ke = at(Math.max(z, z1) + R); k <= ke; k++) for (let i = at(Math.min(x, x1) - R), ie = at(Math.max(x, x1) + R); i <= ie; i++) {
        const px = -EDGE + i * STEP - x, pz = -EDGE + k * STEP - z, t = L ? sat((px * ex + pz * ez) / L) : 0, dx = px - ex * t, dz = pz - ez * t; h[k * N + i] += high * (1 - 0.7 * t) * Math.exp(-(dx * dx + dz * dz) / (rad * rad));
      }
    }
  }
  // cut the ground down along a line, so that it rises no more than `rise` from one end to the other
  ease(x0, z0, x1, z1, wide, rise) {
    const ex = x1 - x0, ez = z1 - z0, L = ex * ex + ez * ez, a = this.height(x0, z0), b = Math.min(this.height(x1, z1), a + rise), n = this.nz.n2;
    for (let k = 0, o = 0; k < N; k++) for (let i = 0; i < N; i++, o++) { const px = -EDGE + i * STEP - x0, pz = -EDGE + k * STEP - z0, t = sat((px * ex + pz * ez) / L), d = Math.hypot(px - ex * t, pz - ez * t); if (d > wide) continue; const y = lerp(a, b, t) + 0.05 * n(px / 1.7, pz / 1.7); if (this.h[o] > y) this.h[o] = lerp(this.h[o], y, smooth(wide, wide * 0.35, d)); }
  }
  // what lies on the ground, once everything stands: trunks = [x, z, radius]
  cover(trunks) {
    const { n2 } = this.nz, h = this.h, m = this.mix, near = new Float32Array(N * N);
    for (const [x, z, r] of trunks) { const R = r * 2 + 2, at = v => Math.max(0, Math.min(N - 1, Math.round((v + EDGE) / STEP)));
      for (let k = at(z - R); k <= at(z + R); k++) for (let i = at(x - R); i <= at(x + R); i++) { const d = Math.hypot(-EDGE + i * STEP - x, -EDGE + k * STEP - z), v = sat(1 - (d - r) / (R - r)); if (v > near[k * N + i]) near[k * N + i] = v; } }
    for (let k = 0, o = 0; k < N; k++) for (let i = 0; i < N; i++, o++) {
      const x = -EDGE + i * STEP, z = -EDGE + k * STEP, y = h[o], i0 = i > 3 ? o - 4 : o, i1 = i < N - 4 ? o + 4 : o, k0 = k > 3 ? o - 4 * N : o, k1 = k < N - 4 ? o + 4 * N : o;
      const hollow = (h[i0] + h[i1] + h[k0] + h[k1]) / 4 - y, a = n2(x / 5.3, z / 5.3 + 4), b = n2(x / 2.1 + 6, z / 2.1), c = n2(x / 11 + 2, z / 11);
      const wet = sat(1.15 - (y - 0.02) / 0.75 + 0.25 * b) * 0.9 + sat(hollow * 2.2 + 0.35 * c - 0.1) * 0.55, mud = sat(1.25 - y / 0.6 + 0.45 * b) + sat(1.6 * a + 0.7 * b - 0.62) * 0.7 + sat(hollow * 2.5 - 0.2) * 0.5;
      const moss = sat(near[o] * 0.9 + 0.8 * c + 0.55 * b - 0.28 + sat(1 - Math.abs(y - 0.7) / 0.6) * 0.45) * sat((y - 0.12) / 0.25), M = sat(mud) * (1 - 0.75 * moss), G = moss * 0.85, L = Math.max(0, 1 - M - G);
      m[o * 4] = L * 255; m[o * 4 + 1] = M * 255; m[o * 4 + 2] = G * 255; m[o * 4 + 3] = sat(wet) * 255;
    }
  }
  slope(x, z, e = 0.6) { const h = this.height, a = (h(x - e, z) - h(x + e, z)) / (2 * e), b = (h(x, z - e) - h(x, z + e)) / (2 * e), l = Math.sqrt(a * a + 1 + b * b); return [a / l, 1 / l, b / l]; }
}
