// Canopy — js/grow/num.js: the small maths the jungle is grown with: seeded random numbers, smooth noise, splines. Pure, no state shared between callers.
export const TAU = Math.PI * 2;
export const sat = x => x < 0 ? 0 : x > 1 ? 1 : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const hyp = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
export const unit = (x, y, z) => { const l = hyp(x, y, z) || 1; return [x / l, y / l, z / l]; };

// A stream of random numbers for (seed, name): each job has its own, so changing one part of the jungle leaves the others as they were.
export function rng(seed, name = '') {
  let h = (seed | 0) ^ 0x9e3779b9; for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 0x5bd1e995) ^ (h >>> 13);
  let a = h >>> 0;
  const r = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let i = 0; i < 4; i++) r();
  r.in = (lo, hi) => lo + (hi - lo) * r();
  r.int = (lo, hi) => lo + Math.floor((hi - lo + 1) * r());
  r.pick = l => l[Math.floor(r() * l.length)];
  r.sign = () => r() < 0.5 ? -1 : 1;
  r.bell = () => (r() + r() + r()) * 2 / 3 - 1;          // about -1..1, mostly near 0
  return r;
}

// Gradient noise in two and three dimensions, about -1..1, zero on average.
export function noise(seed) {
  const r = rng(seed, 'noise'), P = new Uint8Array(512); for (let i = 0; i < 256; i++) P[i] = i;
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = P[i]; P[i] = P[j]; P[j] = t; } for (let i = 0; i < 256; i++) P[i + 256] = P[i];
  const f = t => t * t * t * (t * (t * 6 - 15) + 10);
  const g3 = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); };
  const g2 = (h, x, y) => { h &= 7; const u = h < 4 ? x : y, v = h < 4 ? y : x; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v) * 0.6; };
  const n3 = (x, y, z) => {
    const X0 = Math.floor(x), Y0 = Math.floor(y), Z0 = Math.floor(z), X = X0 & 255, Y = Y0 & 255, Z = Z0 & 255; x -= X0; y -= Y0; z -= Z0;
    const u = f(x), v = f(y), w = f(z), A = P[X] + Y, AA = P[A] + Z, AB = P[A + 1] + Z, B = P[X + 1] + Y, BA = P[B] + Z, BB = P[B + 1] + Z;
    const a = g3(P[AA], x, y, z), b = g3(P[BA], x - 1, y, z), c = g3(P[AB], x, y - 1, z), d = g3(P[BB], x - 1, y - 1, z);
    const e = g3(P[AA + 1], x, y, z - 1), g = g3(P[BA + 1], x - 1, y, z - 1), h = g3(P[AB + 1], x, y - 1, z - 1), i = g3(P[BB + 1], x - 1, y - 1, z - 1);
    const p = a + (b - a) * u, q = c + (d - c) * u, s = e + (g - e) * u, t = h + (i - h) * u, m = p + (q - p) * v; return m + (s + (t - s) * v - m) * w;
  };
  const n2 = (x, y) => {
    const X0 = Math.floor(x), Y0 = Math.floor(y), X = X0 & 255, Y = Y0 & 255; x -= X0; y -= Y0; const u = f(x), v = f(y), A = P[X] + Y, B = P[X + 1] + Y;
    const p = g2(P[A], x, y), q = g2(P[B], x - 1, y), s = g2(P[A + 1], x, y - 1), t = g2(P[B + 1], x - 1, y - 1), m = p + (q - p) * u; return m + (s + (t - s) * u - m) * v;
  };
  return { n2, n3 };
}

// Catmull-Rom through nodes [x, y, z, r, ...] (any number of parts), resampled so that pieces are about step(r) long. Returns new nodes; the first and last stay.
export function resample(nodes, step) {
  const n = nodes.length, k = nodes[0].length, out = []; if (n < 2) return nodes.slice();
  for (let i = 0; i < n - 1; i++) {
    const a = nodes[Math.max(0, i - 1)], b = nodes[i], c = nodes[i + 1], d = nodes[Math.min(n - 1, i + 2)];
    const L = hyp(c[0] - b[0], c[1] - b[1], c[2] - b[2]), m = Math.max(1, Math.round(L / step((b[3] + c[3]) / 2)));
    for (let j = 0; j < m; j++) { const t = j / m, t2 = t * t, t3 = t2 * t, o = new Array(k);
      for (let q = 0; q < k; q++) o[q] = q === 3 ? b[3] + (c[3] - b[3]) * t : 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3);
      out.push(o); }
  }
  out.push(nodes[n - 1].slice()); return out;
}

// the rotation that lays +y along d with +z as near to `up` as that allows (a bough: along its limb, its upper side up)
export function aim(d, up, o) {
  const k = up[0] * d[0] + up[1] * d[1] + up[2] * d[2]; let zx = up[0] - d[0] * k, zy = up[1] - d[1] * k, zz = up[2] - d[2] * k, l = Math.sqrt(zx * zx + zy * zy + zz * zz); if (l < 1e-4) { zx = -d[2]; zy = 0; zz = d[0]; l = Math.sqrt(zx * zx + zz * zz) || (zx = 1); } zx /= l; zy /= l; zz /= l;
  const xx = d[1] * zz - d[2] * zy, xy = d[2] * zx - d[0] * zz, xz = d[0] * zy - d[1] * zx, tr = xx + d[1] + zz; let x, y, z, w;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; w = s / 4; x = (d[2] - zy) / s; y = (zx - xz) / s; z = (xy - d[0]) / s; }
  else if (xx > d[1] && xx > zz) { const s = Math.sqrt(1 + xx - d[1] - zz) * 2; w = (d[2] - zy) / s; x = s / 4; y = (xy + d[0]) / s; z = (xz + zx) / s; }
  else if (d[1] > zz) { const s = Math.sqrt(1 + d[1] - xx - zz) * 2; w = (zx - xz) / s; x = (xy + d[0]) / s; y = s / 4; z = (d[2] + zy) / s; }
  else { const s = Math.sqrt(1 + zz - xx - d[1]) * 2; w = (xy - d[0]) / s; x = (xz + zx) / s; y = (d[2] + zy) / s; z = s / 4; }
  o[0] = x; o[1] = y; o[2] = z; o[3] = w; return o;
}
// the rotation that stands +y up along d and then turns by yaw about it
export function standing(d, yaw, o) {
  const x = d[0], y = d[1], z = d[2]; let a, b, c, w;
  if (y < -0.9999) { a = 1; b = 0; c = 0; w = 0; } else { a = z; b = 0; c = -x; w = 1 + y; const l = Math.sqrt(a * a + c * c + w * w); a /= l; c /= l; w /= l; }
  const s = Math.sin(yaw / 2), t = Math.cos(yaw / 2);
  o[0] = a * t - c * s; o[1] = w * s; o[2] = c * t + a * s; o[3] = w * t; return o;
}
