// Canopy — js/fly/collide.js: the solid things a craft can hit. Pure maths (no three.js), so tools/test-*.mjs run it in Node. From Sky Sticks; what
// changed here: a ray meets a capsule exactly (limbs are long and thin: the five balls of the original let height and cameras slip through), and it can pass leaves.
// Metres, y up. A solid is one of:
//   box     c (centre), h (half sizes), q (quaternion or null), its inverse worked out here
//   sphere  c, r
//   capsule a, b, r            (pipes, branches, hoops made of short pieces)
//   cyl     c (centre), r, hh  (upright cylinder, half height hh)
//   tri     a, b, c, two-sided (any mesh: kit.mesh(..., {solid:'mesh'}))
// plus one ground: a height function. Moving solids live in `movers` (few), the rest in a grid.
const CELL = 2;
const key = (i, j, k) => ((i + 2048) * 4096 + (j + 2048)) * 4096 + (k + 2048);

export function qrot(q, v, o) {                       // o = q v q*
  const x = v[0], y = v[1], z = v[2], qx = q[0], qy = q[1], qz = q[2], qw = q[3];
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  o[0] = x + qw * tx + qy * tz - qz * ty; o[1] = y + qw * ty + qz * tx - qx * tz; o[2] = z + qw * tz + qx * ty - qy * tx;
  return o;
}
export function qirot(q, v, o) {                      // o = q* v q
  const x = v[0], y = v[1], z = v[2], qx = -q[0], qy = -q[1], qz = -q[2], qw = q[3];
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  o[0] = x + qw * tx + qy * tz - qz * ty; o[1] = y + qw * ty + qz * tx - qx * tz; o[2] = z + qw * tz + qx * ty - qy * tx;
  return o;
}
const T1 = [0, 0, 0], T2 = [0, 0, 0];

export class Solids {
  constructor() {
    this.grid = new Map(); this.big = []; this.movers = []; this.n = 0; this.stamp = 0;
    this.ground = null;              // (x, z) => y, or null for a world with no floor
    this.groundMat = 'grass';
  }

  _add(s, lo, hi) {
    s.lo = lo; s.hi = hi; s._st = 0; s.id = this.n++;
    if (s.move) { this.movers.push(s); return s; }
    const i0 = Math.floor(lo[0] / CELL), i1 = Math.floor(hi[0] / CELL), j0 = Math.floor(lo[1] / CELL), j1 = Math.floor(hi[1] / CELL),
      k0 = Math.floor(lo[2] / CELL), k1 = Math.floor(hi[2] / CELL);
    if ((i1 - i0 + 1) * (j1 - j0 + 1) * (k1 - k0 + 1) > 6000) { this.big.push(s); return s; }
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) {
      const kk = key(i, j, k); let c = this.grid.get(kk); if (!c) this.grid.set(kk, c = []); c.push(s);
    }
    return s;
  }
  box(cx, cy, cz, hx, hy, hz, q, p) {
    const s = Object.assign({ t: 0, c: [cx, cy, cz], h: [hx, hy, hz], q: q || null }, p);
    return this._add(s, ...this._boxBounds(s));
  }
  _boxBounds(s) {
    const e = [s.h[0], s.h[1], s.h[2]];
    if (s.q) {
      const ex = [0, 0, 0], a = [0, 0, 0];
      for (let i = 0; i < 3; i++) { a[0] = a[1] = a[2] = 0; a[i] = s.h[i]; qrot(s.q, a, T1); ex[0] += Math.abs(T1[0]); ex[1] += Math.abs(T1[1]); ex[2] += Math.abs(T1[2]); }
      e[0] = ex[0]; e[1] = ex[1]; e[2] = ex[2];
    }
    return [[s.c[0] - e[0], s.c[1] - e[1], s.c[2] - e[2]], [s.c[0] + e[0], s.c[1] + e[1], s.c[2] + e[2]]];
  }
  sphere(cx, cy, cz, r, p) { return this._add(Object.assign({ t: 1, c: [cx, cy, cz], r }, p), [cx - r, cy - r, cz - r], [cx + r, cy + r, cz + r]); }
  capsule(ax, ay, az, bx, by, bz, r, p) {
    return this._add(Object.assign({ t: 2, a: [ax, ay, az], b: [bx, by, bz], r }, p),
      [Math.min(ax, bx) - r, Math.min(ay, by) - r, Math.min(az, bz) - r], [Math.max(ax, bx) + r, Math.max(ay, by) + r, Math.max(az, bz) + r]);
  }
  cyl(cx, cy, cz, r, hh, p) { return this._add(Object.assign({ t: 3, c: [cx, cy, cz], r, hh }, p), [cx - r, cy - hh, cz - r], [cx + r, cy + hh, cz + r]); }
  tri(a, b, c, p) {
    return this._add(Object.assign({ t: 4, a, b, c }, p),
      [Math.min(a[0], b[0], c[0]), Math.min(a[1], b[1], c[1]), Math.min(a[2], b[2], c[2])], [Math.max(a[0], b[0], c[0]), Math.max(a[1], b[1], c[1]), Math.max(a[2], b[2], c[2])]);
  }
  // A mover's owner calls this after changing c (and q, a, b): keeps its bounds and its velocity (for a push) right.
  moved(s, dt) {
    let lo, hi;
    if (s.t === 0) [lo, hi] = this._boxBounds(s);
    else if (s.t === 1) { lo = [s.c[0] - s.r, s.c[1] - s.r, s.c[2] - s.r]; hi = [s.c[0] + s.r, s.c[1] + s.r, s.c[2] + s.r]; }
    else if (s.t === 3) { lo = [s.c[0] - s.r, s.c[1] - s.hh, s.c[2] - s.r]; hi = [s.c[0] + s.r, s.c[1] + s.hh, s.c[2] + s.r]; }
    else { lo = [0, 1, 2].map(i => Math.min(s.a[i], s.b[i]) - s.r); hi = [0, 1, 2].map(i => Math.max(s.a[i], s.b[i]) + s.r); }
    const c = s.c || s.a;
    if (s._pc && dt > 0) s.v = [(c[0] - s._pc[0]) / dt, (c[1] - s._pc[1]) / dt, (c[2] - s._pc[2]) / dt];
    s._pc = [c[0], c[1], c[2]]; s.lo = lo; s.hi = hi;
  }

  // every solid whose bounds touch the box around (x, y, z), half size R
  near(x, y, z, R, out) {
    out = out || []; out.length = 0; const st = ++this.stamp;
    const hit = s => s.lo[0] <= x + R && s.hi[0] >= x - R && s.lo[1] <= y + R && s.hi[1] >= y - R && s.lo[2] <= z + R && s.hi[2] >= z - R;
    const i0 = Math.floor((x - R) / CELL), i1 = Math.floor((x + R) / CELL), j0 = Math.floor((y - R) / CELL), j1 = Math.floor((y + R) / CELL),
      k0 = Math.floor((z - R) / CELL), k1 = Math.floor((z + R) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) {
      const c = this.grid.get(key(i, j, k)); if (!c) continue;
      for (const s of c) if (s._st !== st) { s._st = st; if (hit(s)) out.push(s); }
    }
    for (const s of this.big) if (hit(s)) out.push(s);
    for (const s of this.movers) if (!s.off && hit(s)) out.push(s);
    return out;
  }

  // sphere (x, y, z, r) against one solid. Returns the depth (> 0 when they overlap) and writes the way out into n.
  static push(s, x, y, z, r, n) {
    if (s.t === 0) {
      let px = x - s.c[0], py = y - s.c[1], pz = z - s.c[2];
      if (s.q) { T1[0] = px; T1[1] = py; T1[2] = pz; qirot(s.q, T1, T2); px = T2[0]; py = T2[1]; pz = T2[2]; }
      const h = s.h, ax = Math.abs(px) - h[0], ay = Math.abs(py) - h[1], az = Math.abs(pz) - h[2];
      if (ax > r || ay > r || az > r) return 0;
      let d, nx = 0, ny = 0, nz = 0;
      if (ax <= 0 && ay <= 0 && az <= 0) {            // the centre is inside: out through the nearest face
        if (ax >= ay && ax >= az) { nx = px < 0 ? -1 : 1; d = r - ax; } else if (ay >= az) { ny = py < 0 ? -1 : 1; d = r - ay; } else { nz = pz < 0 ? -1 : 1; d = r - az; }
      } else {
        const qx = Math.max(ax, 0) * (px < 0 ? -1 : 1), qy = Math.max(ay, 0) * (py < 0 ? -1 : 1), qz = Math.max(az, 0) * (pz < 0 ? -1 : 1);
        const l = Math.sqrt(qx * qx + qy * qy + qz * qz); if (l >= r) return 0;
        nx = qx / l; ny = qy / l; nz = qz / l; d = r - l;
      }
      if (s.q) { T1[0] = nx; T1[1] = ny; T1[2] = nz; qrot(s.q, T1, n); } else { n[0] = nx; n[1] = ny; n[2] = nz; }
      return d;
    }
    let cx, cy, cz, R = r;
    if (s.t === 1) { cx = s.c[0]; cy = s.c[1]; cz = s.c[2]; R += s.r; }
    else if (s.t === 2) {
      const a = s.a, b = s.b, bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], L = bx * bx + by * by + bz * bz;
      const u = L > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / L)) : 0;
      cx = a[0] + bx * u; cy = a[1] + by * u; cz = a[2] + bz * u; R += s.r;
    } else if (s.t === 3) {
      const px = x - s.c[0], pz = z - s.c[2], py = y - s.c[1], rad = Math.sqrt(px * px + pz * pz), ar = rad - s.r, ah = Math.abs(py) - s.hh;
      if (ar > r || ah > r) return 0;
      const ux = rad > 1e-9 ? px / rad : 1, uz = rad > 1e-9 ? pz / rad : 0, sy = py < 0 ? -1 : 1;
      if (ar <= 0 && ah <= 0) {
        if (ar > ah) { n[0] = ux; n[1] = 0; n[2] = uz; return r - ar; }
        n[0] = 0; n[1] = sy; n[2] = 0; return r - ah;
      }
      const er = Math.max(ar, 0), eh = Math.max(ah, 0), l = Math.sqrt(er * er + eh * eh); if (l >= r) return 0;
      n[0] = ux * er / l; n[1] = sy * eh / l; n[2] = uz * er / l; return r - l;
    } else { closestTri(s.a, s.b, s.c, x, y, z, T1); cx = T1[0]; cy = T1[1]; cz = T1[2]; }
    const dx = x - cx, dy = y - cy, dz = z - cz, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= R * R) return 0;
    const d = Math.sqrt(d2);
    if (d > 1e-7) { n[0] = dx / d; n[1] = dy / d; n[2] = dz / d; } else { n[0] = 0; n[1] = 1; n[2] = 0; }
    return R - d;
  }

  groundNormal(x, z, n) {
    const e = 0.05, g = this.ground, a = g(x - e, z), b = g(x + e, z), c = g(x, z - e), d = g(x, z + e);
    const nx = (a - b) / (2 * e), nz = (c - d) / (2 * e), l = Math.sqrt(nx * nx + 1 + nz * nz);
    n[0] = nx / l; n[1] = 1 / l; n[2] = nz / l; return n;
  }

  // How far a ray goes before it hits something (max if nothing). For height over ground, the cameras and the baked shade. hardOnly: leaves don't stop it
  ray(ox, oy, oz, dx, dy, dz, max, skipMovers, hardOnly) {
    let best = max; const st = ++this.stamp;
    if (this.ground) {
      if (dy < -0.999) { const g = this.ground(ox, oz); if (oy >= g) best = Math.min(best, oy - g); }
      else {
        const step = Math.max(0.25, max / 24); let t = 0;
        while (t < best) { t += step; if (oy + dy * t < this.ground(ox + dx * t, oz + dz * t)) { best = Math.min(best, Math.max(0, t - step * 0.5)); break; } }
      }
    }
    let i = Math.floor(ox / CELL), j = Math.floor(oy / CELL), k = Math.floor(oz / CELL);
    const si = dx > 0 ? 1 : -1, sj = dy > 0 ? 1 : -1, sk = dz > 0 ? 1 : -1;
    const di = dx ? Math.abs(CELL / dx) : Infinity, dj = dy ? Math.abs(CELL / dy) : Infinity, dk = dz ? Math.abs(CELL / dz) : Infinity;
    let ti = dx ? ((i + (dx > 0 ? 1 : 0)) * CELL - ox) / dx : Infinity, tj = dy ? ((j + (dy > 0 ? 1 : 0)) * CELL - oy) / dy : Infinity, tk = dz ? ((k + (dz > 0 ? 1 : 0)) * CELL - oz) / dz : Infinity;
    let t = 0;
    while (t <= best) {
      const c = this.grid.get(key(i, j, k));
      if (c) for (const s of c) if (s._st !== st && !s.off && !(hardOnly && s.mat === 'leaf')) { s._st = st; const h = raySolid(s, ox, oy, oz, dx, dy, dz, best); if (h < best) best = h; }
      if (ti < tj && ti < tk) { t = ti; ti += di; i += si; } else if (tj < tk) { t = tj; tj += dj; j += sj; } else { t = tk; tk += dk; k += sk; }
    }
    for (const s of this.big) if (!(hardOnly && s.mat === 'leaf')) { const h = raySolid(s, ox, oy, oz, dx, dy, dz, best); if (h < best) best = h; }
    if (!skipMovers) for (const s of this.movers) if (!s.off) { const h = raySolid(s, ox, oy, oz, dx, dy, dz, best); if (h < best) best = h; }
    return best;
  }
}

function closestTri(a, b, c, px, py, pz, o) {         // Ericson, Real-Time Collision Detection 5.1.5
  const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2], acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
  const apx = px - a[0], apy = py - a[1], apz = pz - a[2];
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  const set = (x, y, z) => { o[0] = x; o[1] = y; o[2] = z; };
  if (d1 <= 0 && d2 <= 0) return set(a[0], a[1], a[2]);
  const bpx = px - b[0], bpy = py - b[1], bpz = pz - b[2], d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return set(b[0], b[1], b[2]);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return set(a[0] + abx * v, a[1] + aby * v, a[2] + abz * v); }
  const cpx = px - c[0], cpy = py - c[1], cpz = pz - c[2], d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return set(c[0], c[1], c[2]);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return set(a[0] + acx * w, a[1] + acy * w, a[2] + acz * w); }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); return set(b[0] + (c[0] - b[0]) * w, b[1] + (c[1] - b[1]) * w, b[2] + (c[2] - b[2]) * w); }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
  set(a[0] + abx * v + acx * w, a[1] + aby * v + acy * w, a[2] + abz * v + acz * w);
}

// the box round a solid, [lo, hi], by the very sums the grid files it with: js/grow/piece.js packs a river piece's boxes and cylinders by it, so that js/fly/patches.js finds them in the same cells
export function bounds(s) {
  if (s.t === 0) return Solids.prototype._boxBounds(s); if (s.t === 1) return [s.c.map(v => v - s.r), s.c.map(v => v + s.r)]; if (s.t === 3) return [[s.c[0] - s.r, s.c[1] - s.hh, s.c[2] - s.r], [s.c[0] + s.r, s.c[1] + s.hh, s.c[2] + s.r]];
  const r = s.t === 2 ? s.r : 0, l = s.t === 2 ? [s.a, s.b] : [s.a, s.b, s.c]; return [[0, 1, 2].map(i => Math.min(...l.map(p => p[i])) - r), [0, 1, 2].map(i => Math.max(...l.map(p => p[i])) + r)];
}
// a ray against one solid (patches.js sends its boxes and cylinders through here: one sum for both)
export function raySolid(s, ox, oy, oz, dx, dy, dz, max) {
  if (s.t === 0) {
    let px = ox - s.c[0], py = oy - s.c[1], pz = oz - s.c[2];
    if (s.q) { T1[0] = px; T1[1] = py; T1[2] = pz; qirot(s.q, T1, T2); px = T2[0]; py = T2[1]; pz = T2[2]; T1[0] = dx; T1[1] = dy; T1[2] = dz; qirot(s.q, T1, T2); dx = T2[0]; dy = T2[1]; dz = T2[2]; }
    let t0 = -Infinity, t1 = Infinity; const h = s.h;
    if (Math.abs(dx) < 1e-9) { if (Math.abs(px) > h[0]) return max; } else { const a = (-h[0] - px) / dx, b = (h[0] - px) / dx; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
    if (Math.abs(dy) < 1e-9) { if (Math.abs(py) > h[1]) return max; } else { const a = (-h[1] - py) / dy, b = (h[1] - py) / dy; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
    if (Math.abs(dz) < 1e-9) { if (Math.abs(pz) > h[2]) return max; } else { const a = (-h[2] - pz) / dz, b = (h[2] - pz) / dz; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
    if (t1 < t0 || t1 < 0) return max; return t0 > 0 ? t0 : 0;
  }
  if (s.t === 1) return raySphere(s.c[0], s.c[1], s.c[2], s.r, ox, oy, oz, dx, dy, dz, max);
  if (s.t === 2) {                                    // a capsule: the tube between its ends, then the two balls that close it
    const a = s.a, b = s.b, bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = ox - a[0], py = oy - a[1], pz = oz - a[2], bb = bx * bx + by * by + bz * bz, bd = bx * dx + by * dy + bz * dz, bo = bx * px + by * py + bz * pz;
    const A = bb - bd * bd; let y = bd > 0 ? -1 : bb + 1;          // straight along it: only the near end can be met
    if (A > 1e-9 * bb) {
      const B = bb * (px * dx + py * dy + pz * dz) - bo * bd, C = bb * (px * px + py * py + pz * pz - s.r * s.r) - bo * bo;
      if (C <= 0 && bo >= 0 && bo <= bb) return 0; const h = B * B - A * C; if (h < 0) return max; const t = (-B - Math.sqrt(h)) / A; y = bo + t * bd; if (y > 0 && y < bb) { if (t > 0) return Math.min(t, max); y = bo; }
    }
    const e = y <= 0 ? a : b; return raySphere(e[0], e[1], e[2], s.r, ox, oy, oz, dx, dy, dz, max);
  }
  if (s.t === 3) {
    const px = ox - s.c[0], pz = oz - s.c[2], py = oy - s.c[1], a = dx * dx + dz * dz, b = px * dx + pz * dz, c = px * px + pz * pz - s.r * s.r;
    let t0 = -Infinity, t1 = Infinity;
    if (a < 1e-12) { if (c > 0) return max; } else { const d = b * b - a * c; if (d < 0) return max; const q = Math.sqrt(d); t0 = (-b - q) / a; t1 = (-b + q) / a; }
    if (Math.abs(dy) < 1e-9) { if (Math.abs(py) > s.hh) return max; } else { const u = (-s.hh - py) / dy, v = (s.hh - py) / dy; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); }
    if (t1 < t0 || t1 < 0) return max; return t0 > 0 ? t0 : 0;
  }
  const a = s.a, b = s.b, c = s.c, e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2], e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
  const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-12) return max;
  const inv = 1 / det, tx = ox - a[0], ty = oy - a[1], tz = oz - a[2], u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) return max;
  const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) return max;
  const t = (e2x * qx + e2y * qy + e2z * qz) * inv; return t > 1e-6 ? Math.min(t, max) : max;
}
function raySphere(cx, cy, cz, r, ox, oy, oz, dx, dy, dz, max) {
  const px = ox - cx, py = oy - cy, pz = oz - cz, b = px * dx + py * dy + pz * dz, c = px * px + py * py + pz * pz - r * r;
  if (c <= 0) return 0; if (b > 0) return max; const d = b * b - c; if (d < 0) return max; return Math.min(max, -b - Math.sqrt(d));
}
export const RAYS = [Solids, raySolid, raySphere, closestTri, qrot, qirot].join('\n');      // for the light's fingerprint (js/lightcache.js)
