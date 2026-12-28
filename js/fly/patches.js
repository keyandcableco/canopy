// Canopy — js/fly/patches.js: the solid things of the river, which come and go piece by piece. Answers near(), ray() and the rest as Solids does (js/fly/collide.js), but reads the numbers of a piece as the worker sent them
// (js/grow/piece.js, packSolids): nothing is built when a piece arrives, and nothing is made when it is asked. Places are true metres. Moving things (movers) work as in Solids. Pure maths, runs in Node.
//   const S = new Patches(height); S.add(k, o, solids); S.drop(k);
// What it gives out is what Solids gives: t 0 box (c, h, q), 1 ball, 2 capsule, 3 upright cylinder (c, r, hh), 4 triangle; mat 'leaf', 'stone' or 'hard'.
// near() lends out objects of its own, one set for every list it is given to fill: they hold until the same list is filled again, and are not to be kept.
import { Solids, raySolid, qrot } from './collide.js';

const CELL = 2;
class Lent { constructor() { this.t = 0; this.a = [0, 0, 0]; this.b = [0, 0, 0]; this.c = [0, 0, 0]; this.r = 0; this.h = [0, 0, 0]; this.q = null; this.turn = [0, 0, 0, 0]; this.hh = 0; this.mat = 'hard'; this.off = false; this.lo = [0, 0, 0]; this.hi = [0, 0, 0]; this.id = 0; } }          // q: a box's turn (its own `turn`), or null when it stands straight
const AX = [0, 0, 0], TURNED = [0, 0, 0], BOX = { t: 0, c: [0, 0, 0], h: [0, 0, 0], q: null }, QUAT = [0, 0, 0, 0], CYL = { t: 3, c: [0, 0, 0], r: 0, hh: 0 };          // to work with: nothing is made for a question

export class Patches extends Solids {
  constructor(ground) { super(); this.ground = ground; this.groundMat = 'earth'; this.list = []; this.sets = new WeakMap(); this.way = []; }
  add(k, o, s) {
    this.drop(k); const n = s.kind.length, i0 = s.lo[0] + o[0] / CELL, k0 = s.lo[2] + o[1] / CELL; this.n += n;
    this.list.push({ k, n, X: o[0], Z: o[1], kind: s.kind, at: s.at, data: s.data, start: s.start, refs: s.refs, i0, j0: s.lo[1], k0, ni: s.d[0], nj: s.d[1], nk: s.d[2], z0: k0 * CELL, z1: (k0 + s.d[2]) * CELL, seen: new Uint32Array(n) });
  }
  drop(k) { const i = this.list.findIndex(p => p.k === k); if (i >= 0) { this.n -= this.list[i].n; this.list.splice(i, 1); this.way.length = 0; } }

  // every solid whose bounds touch the box around (x, y, z), half size R
  near(x, y, z, R, out = []) {
    let set = this.sets.get(out), n = 0; if (!set) this.sets.set(out, set = []); const st = ++this.stamp, x0 = x - R, x1 = x + R, y0 = y - R, y1 = y + R, z0 = z - R, z1 = z + R;
    const a0 = Math.floor(x0 / CELL), a1 = Math.floor(x1 / CELL), b0 = Math.floor(y0 / CELL), b1 = Math.floor(y1 / CELL), c0 = Math.floor(z0 / CELL), c1 = Math.floor(z1 / CELL);
    for (let g = 0; g < this.list.length; g++) {
      const P = this.list[g]; if (z1 < P.z0 || z0 > P.z1) continue; const { X, Z, data: d, refs, seen } = P;
      for (let i = Math.max(0, a0 - P.i0), ie = Math.min(P.ni - 1, a1 - P.i0); i <= ie; i++) for (let j = Math.max(0, b0 - P.j0), je = Math.min(P.nj - 1, b1 - P.j0); j <= je; j++) for (let k = Math.max(0, c0 - P.k0), ke = Math.min(P.nk - 1, c1 - P.k0); k <= ke; k++) {
        const c = (k * P.nj + j) * P.ni + i;
        for (let u = P.start[c], ue = P.start[c + 1]; u < ue; u++) {
          const s = refs[u]; if (seen[s] === st) continue; seen[s] = st; const t = P.kind[s] & 7, p = P.at[s]; let o = set[n]; if (!o) o = set[n] = new Lent(); const { lo, hi } = o;          // written into the next one to lend; kept only if it touches
          if (t === 1) { const r = o.r = d[p + 3]; for (let q = 0; q < 3; q++) { const v = o.c[q] = d[p + q] + (q === 0 ? X : q === 2 ? Z : 0); lo[q] = v - r; hi[q] = v + r; } }
          else if (t === 2) { const r = o.r = d[p + 6]; for (let q = 0; q < 3; q++) { const w = q === 0 ? X : q === 2 ? Z : 0, v = o.a[q] = d[p + q] + w, e = o.b[q] = d[p + 3 + q] + w; lo[q] = (v < e ? v : e) - r; hi[q] = (v < e ? e : v) + r; } }
          else if (t === 4) for (let q = 0; q < 3; q++) { const w = q === 0 ? X : q === 2 ? Z : 0, v = o.a[q] = d[p + q] + w, e = o.b[q] = d[p + 3 + q] + w, f = o.c[q] = d[p + 6 + q] + w; lo[q] = Math.min(v, e, f); hi[q] = Math.max(v, e, f); }
          else if (t === 3) { const r = o.r = d[p + 3], hh = o.hh = d[p + 4]; for (let q = 0; q < 3; q++) { const v = o.c[q] = d[p + q] + (q === 0 ? X : q === 2 ? Z : 0), e = q === 1 ? hh : r; lo[q] = v - e; hi[q] = v + e; } }
          else {          // a box: its bounds by the sums of Solids._boxBounds, so that both give it out for the same questions
            const { c, h, turn: Q } = o; for (let q = 0; q < 3; q++) { c[q] = d[p + q] + (q === 0 ? X : q === 2 ? Z : 0); h[q] = d[p + 3 + q]; } for (let q = 0; q < 4; q++) Q[q] = d[p + 6 + q]; o.q = Q[0] || Q[1] || Q[2] || Q[3] ? Q : null; let ex = h[0], ey = h[1], ez = h[2];
            if (o.q) { ex = ey = ez = 0; for (let q = 0; q < 3; q++) { AX[0] = AX[1] = AX[2] = 0; AX[q] = h[q]; qrot(Q, AX, TURNED); ex += Math.abs(TURNED[0]); ey += Math.abs(TURNED[1]); ez += Math.abs(TURNED[2]); } }
            lo[0] = c[0] - ex; lo[1] = c[1] - ey; lo[2] = c[2] - ez; hi[0] = c[0] + ex; hi[1] = c[1] + ey; hi[2] = c[2] + ez; }
          if (lo[0] > x1 || hi[0] < x0 || lo[1] > y1 || hi[1] < y0 || lo[2] > z1 || hi[2] < z0) continue; const kind = P.kind[s]; o.t = t; o.mat = kind & 8 ? 'leaf' : kind & 16 ? 'stone' : 'hard'; o.id = s; out[n++] = o;
        } }
    }
    for (let i = 0; i < this.movers.length; i++) { const s = this.movers[i]; if (!s.off && s.lo[0] <= x1 && s.hi[0] >= x0 && s.lo[1] <= y1 && s.hi[1] >= y0 && s.lo[2] <= z1 && s.hi[2] >= z0) out[n++] = s; }
    out.length = n; return out;
  }

  // how far a ray goes before it hits something: the walk of Solids.ray, with the cells looked up in every piece the ray comes past
  ray(ox, oy, oz, dx, dy, dz, max, skipMovers, hardOnly) {
    let best = max; const st = ++this.stamp, g = this.ground;
    if (dy < -0.999) { const y = g(ox, oz); if (oy >= y) best = Math.min(best, oy - y); }
    else { const step = Math.max(0.25, max / 24); let t = 0; while (t < best) { t += step; if (oy + dy * t < g(ox + dx * t, oz + dz * t)) { best = Math.min(best, Math.max(0, t - step * 0.5)); break; } } }
    const way = this.way, za = Math.min(oz, oz + dz * best) - CELL, zb = Math.max(oz, oz + dz * best) + CELL; let m = 0; for (let q = 0; q < this.list.length; q++) { const P = this.list[q]; if (zb >= P.z0 && za <= P.z1) way[m++] = P; }
    let i = Math.floor(ox / CELL), j = Math.floor(oy / CELL), k = Math.floor(oz / CELL); const si = dx > 0 ? 1 : -1, sj = dy > 0 ? 1 : -1, sk = dz > 0 ? 1 : -1, di = dx ? Math.abs(CELL / dx) : Infinity, dj = dy ? Math.abs(CELL / dy) : Infinity, dk = dz ? Math.abs(CELL / dz) : Infinity;
    let ti = dx ? ((i + (dx > 0 ? 1 : 0)) * CELL - ox) / dx : Infinity, tj = dy ? ((j + (dy > 0 ? 1 : 0)) * CELL - oy) / dy : Infinity, tk = dz ? ((k + (dz > 0 ? 1 : 0)) * CELL - oz) / dz : Infinity, t = 0;
    while (t <= best) {
      for (let q = 0; q < m; q++) {
        const P = way[q], a = i - P.i0, b = j - P.j0, c = k - P.k0; if (a < 0 || b < 0 || c < 0 || a >= P.ni || b >= P.nj || c >= P.nk) continue; const { X, Z, data: d, seen } = P, e = (c * P.nj + b) * P.ni + a;
        for (let u = P.start[e], ue = P.start[e + 1]; u < ue; u++) {
          const s = P.refs[u], kind = P.kind[s]; if (seen[s] === st || (hardOnly && kind & 8)) continue; seen[s] = st; const p = P.at[s], f = kind & 7;
          const h = f === 1 ? ball(d[p] + X, d[p + 1], d[p + 2] + Z, d[p + 3], ox, oy, oz, dx, dy, dz, best) : f === 2 ? rod(d[p] + X, d[p + 1], d[p + 2] + Z, d[p + 3] + X, d[p + 4], d[p + 5] + Z, d[p + 6], ox, oy, oz, dx, dy, dz, best) : f === 4 ? sheet(d[p] + X, d[p + 1], d[p + 2] + Z, d[p + 3] + X, d[p + 4], d[p + 5] + Z, d[p + 6] + X, d[p + 7], d[p + 8] + Z, ox, oy, oz, dx, dy, dz, best) : block(f, d, p, X, Z, ox, oy, oz, dx, dy, dz, best); if (h < best) best = h;
        }
      }
      if (ti < tj && ti < tk) { t = ti; ti += di; i += si; } else if (tj < tk) { t = tj; tj += dj; j += sj; } else { t = tk; tk += dk; k += sk; }
    }
    if (!skipMovers && this.movers.length) { this.ground = null; best = super.ray(ox, oy, oz, dx, dy, dz, best); this.ground = g; }          // there it finds nothing but the moving ones
    return best;
  }
}

// a ray against a box (f 0) or an upright cylinder (f 3): stone is rare beside wood, so these go through raySolid() itself, by way of one solid kept for the purpose
function block(f, d, p, X, Z, ox, oy, oz, dx, dy, dz, max) {
  const s = f ? CYL : BOX, c = s.c; c[0] = d[p] + X; c[1] = d[p + 1]; c[2] = d[p + 2] + Z; if (f) { s.r = d[p + 3]; s.hh = d[p + 4]; return raySolid(s, ox, oy, oz, dx, dy, dz, max); }
  const h = s.h, Q = QUAT; h[0] = d[p + 3]; h[1] = d[p + 4]; h[2] = d[p + 5]; Q[0] = d[p + 6]; Q[1] = d[p + 7]; Q[2] = d[p + 8]; Q[3] = d[p + 9]; s.q = Q[0] || Q[1] || Q[2] || Q[3] ? Q : null; return raySolid(s, ox, oy, oz, dx, dy, dz, max);
}
// a ray against one ball, one capsule and one triangle: the same sums as raySolid() in js/fly/collide.js, on plain numbers (tools/test-river.mjs compares the two)
function ball(cx, cy, cz, r, ox, oy, oz, dx, dy, dz, max) {
  const px = ox - cx, py = oy - cy, pz = oz - cz, b = px * dx + py * dy + pz * dz, c = px * px + py * py + pz * pz - r * r;
  if (c <= 0) return 0; if (b > 0) return max; const d = b * b - c; if (d < 0) return max; return Math.min(max, -b - Math.sqrt(d));
}
function rod(ax, ay, az, ex, ey, ez, r, ox, oy, oz, dx, dy, dz, max) {
  const bx = ex - ax, by = ey - ay, bz = ez - az, px = ox - ax, py = oy - ay, pz = oz - az, bb = bx * bx + by * by + bz * bz, bd = bx * dx + by * dy + bz * dz, bo = bx * px + by * py + bz * pz, A = bb - bd * bd; let y = bd > 0 ? -1 : bb + 1;          // straight along it: only the near end can be met
  if (A > 1e-9 * bb) {
    const B = bb * (px * dx + py * dy + pz * dz) - bo * bd, C = bb * (px * px + py * py + pz * pz - r * r) - bo * bo;
    if (C <= 0 && bo >= 0 && bo <= bb) return 0; const h = B * B - A * C; if (h < 0) return max; const t = (-B - Math.sqrt(h)) / A; y = bo + t * bd; if (y > 0 && y < bb) { if (t > 0) return Math.min(t, max); y = bo; }
  }
  return y <= 0 ? ball(ax, ay, az, r, ox, oy, oz, dx, dy, dz, max) : ball(ex, ey, ez, r, ox, oy, oz, dx, dy, dz, max);
}
function sheet(ax, ay, az, bx, by, bz, cx, cy, cz, ox, oy, oz, dx, dy, dz, max) {
  const e1x = bx - ax, e1y = by - ay, e1z = bz - az, e2x = cx - ax, e2y = cy - ay, e2z = cz - az, px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) return max;
  const inv = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) return max;
  const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) return max;
  const t = (e2x * qx + e2y * qy + e2z * qz) * inv; return t > 1e-6 ? Math.min(t, max) : max;
}
