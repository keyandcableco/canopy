// Canopy — js/grow/light.js: how light gets in. Holes cut in the canopy so that shafts of sun fall where they are wanted, a map of what the sun reaches, and the grid of how much sky every point of the air can see.
import { SUN } from '../const.js';
import { rng, sat, TAU, hyp } from './num.js';

// The shadow a tuft throws, in parts of its size squared (size = the mean of its width and its height). Measured on the baked branch ends: 0.37 to 0.56, seen from the sun.
export const SHADOW = 0.44;

// --- holes: targets [x, y, z, radius]; every tuft of leaves in the way of the light goes
export function cutShafts(leaves, targets) {
  const [sx, sy, sz] = SUN; let cut = 0;
  const keep = leaves.filter(l => { const cx = l.x + l.d[0] * l.size * 0.42, cy = l.y + l.d[1] * l.size * 0.42, cz = l.z + l.d[2] * l.size * 0.42;
    for (const [x, y, z, R] of targets) { const dx = cx - x, dy = cy - y, dz = cz - z, t = dx * sx + dy * sy + dz * sz; if (t < 0) continue; const d2 = dx * dx + dy * dy + dz * dz - t * t, g = R + l.size * 0.3; if (d2 < g * g) { cut++; return false; } } return true; });
  return { keep, cut };
}

// --- the sun's own view: how thick the leaves and wood are along each of its rays, on a half-metre grid. sun(x, y, z) = 0..1 (only right for points under the trees)
export class SunMap {
  constructor(leaves, wood, seed) {
    const S = this.S = 0.5, E = this.E = 165, N = this.N = E * 2 / S, m = this.m = new Float32Array(N * N), kx = SUN[0] / SUN[1], kz = SUN[2] / SUN[1], r = rng(seed, 'sunmap');
    for (const l of leaves) {
      const y = l.y + l.d[1] * l.size * 0.42, x = (l.x + l.d[0] * l.size * 0.42 - y * kx + E) / S, z = (l.z + l.d[2] * l.size * 0.42 - y * kz + E) / S, R = l.size * 0.62 / S;
      for (let k = Math.max(0, Math.floor(z - R)); k <= Math.min(N - 1, z + R); k++) for (let i = Math.max(0, Math.floor(x - R)); i <= Math.min(N - 1, x + R); i++) { const d = ((i - x) ** 2 + (k - z) ** 2) / (R * R); if (d < 1) m[k * N + i] += SHADOW * 2.5 * (1 - d) * (0.35 + 1.3 * r()); }
    }
    for (let i = 0; i < wood.length; i += 7) { const q = wood[i + 6]; if (q < 0.03) continue; const x0 = (wood[i] - wood[i + 1] * kx + E) / S, z0 = (wood[i + 2] - wood[i + 1] * kz + E) / S, x1 = (wood[i + 3] - wood[i + 4] * kx + E) / S, z1 = (wood[i + 5] - wood[i + 4] * kz + E) / S, L = Math.hypot(x1 - x0, z1 - z0), R = q / S, n = Math.ceil(L * 1.3) + 1;
      for (let j = 0; j <= n; j++) { const x = x0 + (x1 - x0) * j / n, z = z0 + (z1 - z0) * j / n, w = Math.ceil(R - 0.4); for (let b = -w; b <= w; b++) for (let a = -w; a <= w; a++) { const X = Math.round(x + a), Z = Math.round(z + b); if (X < 0 || Z < 0 || X >= N || Z >= N || a * a + b * b > (R + 0.5) ** 2) continue; m[Z * N + X] += R > 0.5 ? 9 : R * 1.2 / 1.3; } } }
    this.kx = kx; this.kz = kz;
  }
  sun(x, y, z) { const i = Math.round((x - y * this.kx + this.E) / this.S), k = Math.round((z - y * this.kz + this.E) / this.S); return i < 0 || k < 0 || i >= this.N || k >= this.N ? 1 : Math.exp(-this.m[k * this.N + i]); }
}

// --- the sky: leaves and wood as a fog of different thickness on a 2 m grid, and for every grid point how much of the sky gets through along 24 ways up.
// Worked out layer by layer from the top: the light at a point is that of the layer above, a little way along, less what stands between. So it costs one lookup per point and way.
export function skyGrid(leaves, wood, plants, floor, top) {
  const step = 2, X0 = -128, nx = 129, nz = 129, oy = Math.floor(floor) - 1, ny = Math.ceil((top + 2 - oy) / step) + 1, f = new Float32Array(nx * ny * nz), vol = step ** 3;
  const add = (x, y, z, a) => { x = (x - X0) / step; y = (y - oy) / step; z = (z - X0) / step; const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); if (i < 0 || j < 0 || k < 0 || i >= nx - 1 || j >= ny - 1 || k >= nz - 1) return; x -= i; y -= j; z -= k; const p = (k * ny + j) * nx + i, q = nx * ny; a /= vol;
    f[p] += a * (1 - x) * (1 - y) * (1 - z); f[p + 1] += a * x * (1 - y) * (1 - z); f[p + nx] += a * (1 - x) * y * (1 - z); f[p + nx + 1] += a * x * y * (1 - z); f[p + q] += a * (1 - x) * (1 - y) * z; f[p + q + 1] += a * x * (1 - y) * z; f[p + q + nx] += a * (1 - x) * y * z; f[p + q + nx + 1] += a * x * y * z; };
  for (const l of leaves) { const a = SHADOW * l.size * l.size / 5, s = l.size * 0.28, cx = l.x + l.d[0] * l.size * 0.42, cy = l.y + l.d[1] * l.size * 0.42, cz = l.z + l.d[2] * l.size * 0.42; add(cx, cy, cz, a); add(cx + s, cy, cz + s, a); add(cx - s, cy, cz + s, a); add(cx + s, cy, cz - s, a); add(cx - s, cy, cz - s, a); }
  for (let i = 0; i < wood.length; i += 7) { const q = wood[i + 6]; if (q < 0.03) continue; const L = hyp(wood[i + 3] - wood[i], wood[i + 4] - wood[i + 1], wood[i + 5] - wood[i + 2]); add((wood[i] + wood[i + 3]) / 2, (wood[i + 1] + wood[i + 4]) / 2, (wood[i + 2] + wood[i + 5]) / 2, 1.6 * q * L); }
  for (const [x, y, z, a] of plants) add(x, y, z, a * 0.4);
  const sum = new Float32Array(nx * ny * nz), T = new Float32Array(nx * nz), U = new Float32Array(nx * nz); let W = 0;
  for (const [el, n] of [[78, 4], [56, 7], [37, 8], [21, 7]]) for (let d = 0; d < n; d++) {
    const e = el * Math.PI / 180, az = (d + el * 0.013) / n * TAU, w = (0.35 + 0.65 * Math.sin(e)) * Math.cos(e) / n, k = 1 / Math.tan(e), dx = Math.cos(az) * k, dz = Math.sin(az) * k, sub = Math.max(1, Math.ceil(k / 1.1)), ds = step / Math.sin(e) / sub; W += w; T.fill(0);
    for (let j = ny - 1; j >= 0; j--) {
      const base = j * nx, q = nx * ny;
      if (j < ny - 1) for (let s = 0; s < sub; s++) {                          // step down to this layer in `sub` parts, each looking up along the ray
        const fx = dx / sub, fz = dz / sub, ix = Math.floor(fx), iz = Math.floor(fz), ax = fx - ix, az2 = fz - iz, up = (sub - s - 0.5) / sub;
        for (let c = 0; c < nz; c++) { let c0 = c + iz, c1 = c0 + 1; c0 = c0 < 0 ? 0 : c0 >= nz ? nz - 1 : c0; c1 = c1 < 0 ? 0 : c1 >= nz ? nz - 1 : c1; for (let i = 0; i < nx; i++) { let i0 = i + ix, i1 = i0 + 1; i0 = i0 < 0 ? 0 : i0 >= nx ? nx - 1 : i0; i1 = i1 < 0 ? 0 : i1 >= nx ? nx - 1 : i1;
          const g = c * q + base + i, d0 = f[g] * (1 - up) + f[g + nx] * up; U[c * nx + i] = (T[c0 * nx + i0] * (1 - ax) + T[c0 * nx + i1] * ax) * (1 - az2) + (T[c1 * nx + i0] * (1 - ax) + T[c1 * nx + i1] * ax) * az2 + d0 * ds; } }
        T.set(U);
      }
      for (let c = 0; c < nz; c++) for (let i = 0; i < nx; i++) sum[c * q + base + i] += w * Math.exp(-T[c * nx + i]);
    }
  }
  const v = new Uint8Array(nx * ny * nz); for (let i = 0; i < v.length; i++) v[i] = Math.round(255 * sat(sum[i] / W));
  const at = (x, y, z) => { const i = Math.max(0, Math.min(nx - 1, Math.round((x - X0) / step))), j = Math.max(0, Math.min(ny - 1, Math.round((y - oy) / step))), k = Math.max(0, Math.min(nz - 1, Math.round((z - X0) / step))); return v[(k * ny + j) * nx + i] / 255; };
  return { o: [X0, oy, X0], step, n: [nx, ny, nz], v, at };
}
