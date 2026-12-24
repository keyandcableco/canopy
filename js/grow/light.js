// Canopy — js/grow/light.js: how light gets in. Holes cut in the canopy so that shafts of sun fall where they are wanted, a map of what the sun reaches, and the grid of how much sky every point of the air can see.
import { SUN } from '../const.js';
import { sat, TAU, hyp } from './num.js';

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
  // covers nx by nz cells from (x0, z0) on the plane y = 0, where a ray through a point higher up arrives: ground at height y shows at z - y * kz. beyond: what it says outside
  constructor(x0, z0, nx, nz, beyond = 1) { this.S = 0.5; this.x0 = x0; this.z0 = z0; this.nx = nx; this.nz = nz; this.beyond = beyond; this.m = new Float32Array(nx * nz); this.kx = SUN[0] / SUN[1]; this.kz = SUN[2] / SUN[1]; }
  add(leaves, wood, r) {
    const { S, x0: X, z0: Z, nx, nz, m, kx, kz } = this;
    for (const l of leaves) {
      const y = l.y + l.d[1] * l.size * 0.42, x = (l.x + l.d[0] * l.size * 0.42 - y * kx - X) / S, z = (l.z + l.d[2] * l.size * 0.42 - y * kz - Z) / S, R = l.size * 0.62 / S;
      for (let k = Math.max(0, Math.floor(z - R)); k <= Math.min(nz - 1, z + R); k++) for (let i = Math.max(0, Math.floor(x - R)); i <= Math.min(nx - 1, x + R); i++) { const d = ((i - x) ** 2 + (k - z) ** 2) / (R * R); if (d < 1) m[k * nx + i] += SHADOW * 2.5 * (1 - d) * (0.35 + 1.3 * r()); }
    }
    for (let i = 0; i < wood.length; i += 7) { const q = wood[i + 6]; if (q < 0.03) continue; const x0 = (wood[i] - wood[i + 1] * kx - X) / S, z0 = (wood[i + 2] - wood[i + 1] * kz - Z) / S, x1 = (wood[i + 3] - wood[i + 4] * kx - X) / S, z1 = (wood[i + 5] - wood[i + 4] * kz - Z) / S, R = q / S; if (Math.max(z0, z1) + R < -1 || Math.min(z0, z1) - R > nz) continue;
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L * 1.3) + 1, w = Math.ceil(R - 0.4);
      for (let j = 0; j <= n; j++) { const x = x0 + (x1 - x0) * j / n, z = z0 + (z1 - z0) * j / n; for (let b = -w; b <= w; b++) for (let a = -w; a <= w; a++) { const i = Math.round(x + a), k = Math.round(z + b); if (i < 0 || k < 0 || i >= nx || k >= nz || a * a + b * b > (R + 0.5) ** 2) continue; m[k * nx + i] += R > 0.5 ? 9 : R * 1.2 / 1.3; } } }
    return this;
  }
  sun(x, y, z) { const i = Math.round((x - y * this.kx - this.x0) / this.S), k = Math.round((z - y * this.kz - this.z0) / this.S); return i < 0 || k < 0 || i >= this.nx || k >= this.nz ? this.beyond : Math.exp(-this.m[k * this.nx + i]); }
}

// --- the sky: leaves and wood as a fog of different thickness on a 2 m grid, and for every grid point how much of the sky gets through along 24 ways up.
// Worked out layer by layer from the top: the light at a point is that of the layer above, a little way along, less what stands between. So it costs one lookup per point and way.
const STEP = 2, WAYS = [[78, 4], [56, 7], [37, 8], [21, 7]];          // metres; [how high in the sky, how many ways round]
// one of the ways up: w its weight, dx, dz how many cells it goes sideways for each layer, taken in `sub` parts, each `ds` metres long
function way(el, n, d) { const e = el * Math.PI / 180, az = (d + el * 0.013) / n * TAU, k = 1 / Math.tan(e), sub = Math.max(1, Math.ceil(k / 1.1)); return { w: (0.35 + 0.65 * Math.sin(e)) * Math.cos(e) / n, dx: Math.cos(az) * k, dz: Math.sin(az) * k, sub, ds: STEP / Math.sin(e) / sub }; }
// the fog of leaves, wood and plants, added to a grid whose first corner is o
function fog(f, [X, Y, Z], [nx, ny, nz], leaves, wood, plants) {
  const vol = STEP ** 3, q = nx * ny, z0 = Z - 6, z1 = Z + nz * STEP + 6;
  const add = (x, y, z, a) => { x = (x - X) / STEP; y = (y - Y) / STEP; z = (z - Z) / STEP; const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); if (i < 0 || j < 0 || k < 0 || i >= nx - 1 || j >= ny - 1 || k >= nz - 1) return; x -= i; y -= j; z -= k; const p = (k * ny + j) * nx + i; a /= vol;
    f[p] += a * (1 - x) * (1 - y) * (1 - z); f[p + 1] += a * x * (1 - y) * (1 - z); f[p + nx] += a * (1 - x) * y * (1 - z); f[p + nx + 1] += a * x * y * (1 - z); f[p + q] += a * (1 - x) * (1 - y) * z; f[p + q + 1] += a * x * (1 - y) * z; f[p + q + nx] += a * (1 - x) * y * z; f[p + q + nx + 1] += a * x * y * z; };
  for (const l of leaves) { if (l.z < z0 || l.z > z1) continue; const a = SHADOW * l.size * l.size / 5, s = l.size * 0.28, cx = l.x + l.d[0] * l.size * 0.42, cy = l.y + l.d[1] * l.size * 0.42, cz = l.z + l.d[2] * l.size * 0.42; add(cx, cy, cz, a); add(cx + s, cy, cz + s, a); add(cx - s, cy, cz + s, a); add(cx + s, cy, cz - s, a); add(cx - s, cy, cz - s, a); }
  for (let i = 0; i < wood.length; i += 7) { const r = wood[i + 6]; if (r < 0.03) continue; const L = hyp(wood[i + 3] - wood[i], wood[i + 4] - wood[i + 1], wood[i + 5] - wood[i + 2]); add((wood[i] + wood[i + 3]) / 2, (wood[i + 1] + wood[i + 4]) / 2, (wood[i + 2] + wood[i + 5]) / 2, 1.6 * r * L); }
  for (const [x, y, z, a] of plants) add(x, y, z, a * 0.4);
}

export function skyGrid(leaves, wood, plants, floor, top) {
  const step = STEP, X0 = -128, nx = 129, nz = 129, oy = Math.floor(floor) - 1, ny = Math.ceil((top + 2 - oy) / step) + 1, f = new Float32Array(nx * ny * nz); fog(f, [X0, oy, X0], [nx, ny, nz], leaves, wood, plants);
  const sum = new Float32Array(nx * ny * nz), T = new Float32Array(nx * nz), U = new Float32Array(nx * nz); let W = 0;
  for (const [el, n] of WAYS) for (let d = 0; d < n; d++) {
    const { w, dx, dz, sub, ds } = way(el, n, d); W += w; T.fill(0);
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

// The same for one piece of the river, which has to be quick: the ways' inner loops look nothing up twice, and exp() comes from a table (so it is right to about 1 of 255, where skyGrid is exact).
// o: the first corner, n: [columns, layers, rows]. margin: so many cells more on every side are worked out and thrown away again, so that light from beside the piece comes in. woods: [{ leaves, wood }, ...], shades: [[[x, y, z, area], ...], ...]
const EXP = Float32Array.from({ length: 1024 }, (_, i) => Math.exp(-(i + 0.5) / 128)); let F = new Float32Array(0), SUM = F, T1 = F, U1 = F;
export function skyStrip(o, n, margin, woods, shades) {
  const m = margin, nx = n[0] + 2 * m, ny = n[1], nz = n[2] + 2 * m, q = nx * ny, len = q * nz, O = [o[0] - m * STEP, o[1], o[2] - m * STEP]; if (F.length < len) { F = new Float32Array(len); SUM = new Float32Array(len); T1 = new Float32Array(nx * nz); U1 = new Float32Array(nx * nz); } const f = F, sum = SUM; let T = T1, U = U1, W = 0; f.fill(0); sum.fill(0);
  for (const w of woods) fog(f, O, [nx, ny, nz], w.leaves, w.wood, []); for (const s of shades) fog(f, O, [nx, ny, nz], [], [], s);
  let top = ny - 1; for (; top > 1; top--) { let any = false; for (let c = 0; c < nz && !any; c++) { const p = (c * ny + top) * nx; for (let i = 0; i < nx; i++) if (f[p + i] > 0) { any = true; break; } } if (any) break; } top = Math.min(ny - 1, top + 1);          // the highest layer that holds anything
  const i0s = new Int32Array(nx), i1s = new Int32Array(nx);
  for (const [el, n] of WAYS) for (let d = 0; d < n; d++) {
    const { w, dx, dz, sub, ds } = way(el, n, d); W += w; T.fill(0);
    const fx = dx / sub, fz = dz / sub, ix = Math.floor(fx), iz = Math.floor(fz), ax = fx - ix, az = fz - iz, w00 = (1 - ax) * (1 - az), w10 = ax * (1 - az), w01 = (1 - ax) * az, w11 = ax * az, ia = Math.max(0, -ix), ib = Math.min(nx, nx - 1 - ix); for (let i = 0; i < nx; i++) { i0s[i] = Math.max(0, Math.min(nx - 1, i + ix)); i1s[i] = Math.max(0, Math.min(nx - 1, i + ix + 1)); }          // between ia and ib no index needs a limit
    for (let j = top; j >= 0; j--) { const base = j * nx;
      if (j < ny - 1) for (let s = 0; s < sub; s++) { const up = (sub - s - 0.5) / sub, lo = (1 - up) * ds, hi = up * ds;
        for (let c = 0; c < nz; c++) { let c0 = c + iz, c1 = c0 + 1; c0 = c0 < 0 ? 0 : c0 >= nz ? nz - 1 : c0; c1 = c1 < 0 ? 0 : c1 >= nz ? nz - 1 : c1; const p = c0 * nx, r = c1 * nx, o = c * nx, h = c * q + base; for (let i = 0; i < ia; i++) U[o + i] = T[p + i0s[i]] * w00 + T[p + i1s[i]] * w10 + T[r + i0s[i]] * w01 + T[r + i1s[i]] * w11 + f[h + i] * lo + f[h + nx + i] * hi; for (let i = ib; i < nx; i++) U[o + i] = T[p + i0s[i]] * w00 + T[p + i1s[i]] * w10 + T[r + i0s[i]] * w01 + T[r + i1s[i]] * w11 + f[h + i] * lo + f[h + nx + i] * hi;
          const p0 = p + ix, r0 = r + ix; for (let i = ia; i < ib; i++) U[o + i] = T[p0 + i] * w00 + T[p0 + i + 1] * w10 + T[r0 + i] * w01 + T[r0 + i + 1] * w11 + f[h + i] * lo + f[h + nx + i] * hi; } const t = T; T = U; U = t; }
      for (let c = m; c < nz - m; c++) { const o = c * nx, h = c * q + base; for (let i = m; i < nx - m; i++) { const t = T[o + i] * 128; sum[h + i] += w * (t < 1023 ? EXP[t | 0] : 0); } } } }
  const v = new Uint8Array(n[0] * ny * n[2]); for (let c = 0, p = 0; c < n[2]; c++) for (let j = 0; j < ny; j++) for (let i = 0, s = ((c + m) * ny + j) * nx + m; i < n[0]; i++, p++, s++) v[p] = j > top ? 255 : Math.round(255 * sat(sum[s] / W)); return { o, step: STEP, n, v };
}
