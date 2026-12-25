// Canopy — js/fight/nav.js: the open air between the trees, as the rival's pilot knows it. Pure maths, runs in Node.
//   Nav    how far the nearest wood is from any point of the area (a grid of 0.6 m cells, made once per jungle from js/fly/collide.js), the floor under it, the stream,
//          and places low over the water. Leaves are not in it: they give way
//   Scout  searches for a way round when the straight one is blocked
//   Helm   looks a second and a half ahead: flies a few dozen turns in its head, as the quad would really fly them, and takes the one nearest to what is wanted that hits nothing
import { PLAY } from '../const.js';
import { Solids } from '../fly/collide.js';
const CELL = 0.6, UNIT = 0.02, TOP = 26, REACH = PLAY + 3, SAMPLE = 0.34;      // metres. UNIT: what one step of the stored byte is worth, so it knows distances up to 5.1 m. SAMPLE: how close the points on a triangle are
const NODE = 2, ROOM = 0.95;                 // the search walks every second cell, where a ball of ROOM metres fits
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, NN = [0, 0, 0], known = new WeakMap();

export class Nav {
  // the map of a jungle: made the first time, kept after that
  static of(J) { let n = known.get(J); if (!n) known.set(J, n = new Nav(J)); return n; }
  constructor(J) {
    const t0 = performance.now(), S = J.solids; this.J = J; this.n = Math.ceil(2 * REACH / CELL); this.o = -REACH; const n = this.n; let lo = 1e9;
    this.land = new Float32Array(n * n); for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) { const y = Math.max(J.waterY, J.height(this.o + (i + 0.5) * CELL, this.o + (k + 0.5) * CELL)); this.land[k * n + i] = y; if (y < lo) lo = y; }
    this.y0 = lo - 0.3; this.top = TOP + (J.lift || 0); this.ny = Math.ceil((this.top - this.y0) / CELL); this.d = new Uint8Array(n * n * this.ny).fill(255); this._stamp(S); this._spread(); this._stream();
    this.ms = performance.now() - t0;
  }

  // the wood into the cells round it: exactly for limbs and vines (capsules), by points spread over them for the triangles of trunks and roots
  _stamp(S) {
    const { n, ny, d, o, y0 } = this, st = ++S.stamp, inv = 1 / CELL, put = (i, j, k, m) => { const u = m <= 0 ? 0 : m >= 5.1 ? 255 : m / UNIT | 0, at = (k * n + i) * ny + j; if (u < d[at]) d[at] = u; };
    const one = s => {
      if (s._st === st) return; s._st = st; if (s.mat === 'leaf' || s.off || s.lo[1] > this.top + 1) return;
      if (s.t === 4) {
        const a = s.a, b = s.b, c = s.c, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], e = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz)), m = Math.max(1, Math.ceil(e / SAMPLE));
        for (let p = 0; p <= m; p++) for (let q = 0; q <= m - p; q++) {
          const x = (a[0] + (ux * p + vx * q) / m - o) * inv - 0.5, y = (a[1] + (uy * p + vy * q) / m - y0) * inv - 0.5, z = (a[2] + (uz * p + vz * q) / m - o) * inv - 0.5, i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); if (i < 0 || k < 0 || i >= n - 1 || k >= n - 1 || j < -1 || j >= ny) continue;
          const fx = x - i, fy = y - j, fz = z - k; for (let w = 0; w < 8; w++) { const dj = w >> 1 & 1, jj = j + dj; if (jj < 0 || jj >= ny) continue; const X = fx - (w & 1), Y = fy - dj, Z = fz - (w >> 2), u = Math.sqrt(X * X + Y * Y + Z * Z) * (CELL / UNIT) | 0, at = ((k + (w >> 2)) * n + i + (w & 1)) * ny + jj; if (u < d[at]) d[at] = u; }
        } return;
      }
      const g = CELL, i0 = Math.max(0, Math.floor((s.lo[0] - g - o) * inv)), i1 = Math.min(n - 1, Math.floor((s.hi[0] + g - o) * inv)), j0 = Math.max(0, Math.floor((s.lo[1] - g - y0) * inv)), j1 = Math.min(ny - 1, Math.floor((s.hi[1] + g - y0) * inv)), k0 = Math.max(0, Math.floor((s.lo[2] - g - o) * inv)), k1 = Math.min(n - 1, Math.floor((s.hi[2] + g - o) * inv));
      const cap = s.t === 2, a = cap ? s.a : null, bx = cap ? s.b[0] - a[0] : 0, by = cap ? s.b[1] - a[1] : 0, bz = cap ? s.b[2] - a[2] : 0, L = bx * bx + by * by + bz * bz || 1e-9;
      for (let k = k0; k <= k1; k++) { const z = o + (k + 0.5) * CELL; for (let i = i0; i <= i1; i++) { const x = o + (i + 0.5) * CELL; for (let j = j0; j <= j1; j++) { const y = y0 + (j + 0.5) * CELL; if (cap) { const px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp((px * bx + py * by + pz * bz) / L, 0, 1), X = px - bx * t, Y = py - by * t, Z = pz - bz * t; put(i, j, k, Math.sqrt(X * X + Y * Y + Z * Z) - s.r); } else if (s.t === 1) put(i, j, k, Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) - s.r); else { const u = Solids.push(s, x, y, z, 1.2, NN); if (u > 0) put(i, j, k, 1.2 - u); } } } }
    };
    for (const c of S.grid.values()) for (let i = 0; i < c.length; i++) one(c[i]); for (const s of S.big) one(s);
  }
  // from cell to cell, there and back, the shortest way over neighbours (a chamfer: at most a tenth too long)
  _spread() {
    const { n, ny, d, land, y0 } = this, A = CELL / UNIT | 0, B = CELL * Math.SQRT2 / UNIT | 0, C = CELL * Math.sqrt(3) / UNIT | 0, X = ny, Z = n * ny, low = new Int16Array(n * n); for (let i = 0; i < n * n; i++) low[i] = clamp(Math.floor((land[i] - y0) / CELL) - 1, 1, ny - 2);
    for (let s = 1; s >= -1; s -= 2) { const a0 = s > 0 ? 1 : n - 2, a1 = s > 0 ? n - 1 : 0; for (let k = a0; k !== a1; k += s) for (let i = a0; i !== a1; i += s) {
      const c = (k * n + i) * ny, f = low[k * n + i], x = -s * X, z = -s * Z, y = -s, j0 = s > 0 ? f : ny - 2, j1 = s > 0 ? ny - 1 : f - 1; for (let j = j0; j !== j1; j += s) {
        const e = c + j; let m = d[e]; if (m <= A >> 1) continue; let v = d[e + y] + A; if (v < m) m = v; v = d[e + x] + A; if (v < m) m = v; v = d[e + z] + A; if (v < m) m = v;
        v = d[e + x + 1] + B; if (v < m) m = v; v = d[e + x - 1] + B; if (v < m) m = v; v = d[e + z + 1] + B; if (v < m) m = v; v = d[e + z - 1] + B; if (v < m) m = v; v = d[e + z + X] + B; if (v < m) m = v; v = d[e + z - X] + B; if (v < m) m = v;
        v = d[e + z + X + 1] + C; if (v < m) m = v; v = d[e + z + X - 1] + C; if (v < m) m = v; v = d[e + z - X + 1] + C; if (v < m) m = v; v = d[e + z - X - 1] + C; if (v < m) m = v; d[e] = m;
      } } }
  }
  // places low over the water with room round them: [x, y, z]
  _stream() { this.stream = []; const J = this.J; for (let x = -PLAY + 14; x < PLAY - 14; x += 2.5) for (let z = -PLAY + 14; z < PLAY - 14; z += 2.5) if (x * x + z * z < (PLAY - 14) ** 2 && J.height(x, z) < J.waterY - 0.05 && this.clear(x, J.waterY + 1.8, z) > 1.3) this.stream.push([x, J.waterY + 1.8, z]); }

  // metres to the nearest wood, between the cells. Nothing is known outside: 0
  clear(x, y, z) {
    const n = this.n, ny = this.ny, d = this.d, X = (x - this.o) / CELL - 0.5, Z = (z - this.o) / CELL - 0.5; let Y = (y - this.y0) / CELL - 0.5; if (!(X >= 0 && Z >= 0 && X < n - 1 && Z < n - 1)) return 0; if (Y < 0) Y = 0; else if (Y > ny - 1.001) Y = ny - 1.001;
    const i = X | 0, j = Y | 0, k = Z | 0, u = X - i, v = Y - j, w = Z - k, a = (k * n + i) * ny + j, b = a + ny, c = a + n * ny, e = c + ny;
    return (((d[a] * (1 - v) + d[a + 1] * v) * (1 - u) + (d[b] * (1 - v) + d[b + 1] * v) * u) * (1 - w) + ((d[c] * (1 - v) + d[c + 1] * v) * (1 - u) + (d[e] * (1 - v) + d[e + 1] * v) * u) * w) * UNIT;
  }
  // the ground or the water under it
  floor(x, z) { const n = this.n, X = clamp((x - this.o) / CELL - 0.5, 0, n - 1.001), Z = clamp((z - this.o) / CELL - 0.5, 0, n - 1.001), i = X | 0, k = Z | 0, u = X - i, w = Z - k, l = this.land, a = k * n + i; return (l[a] * (1 - u) + l[a + 1] * u) * (1 - w) + (l[a + n] * (1 - u) + l[a + n + 1] * u) * w; }
  // how far a ball of radius r gets from a towards b (all the way: the whole distance)
  go(a, b, r) { const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], L = Math.sqrt(x * x + y * y + z * z); if (L < 1e-3) return 0; let t = 0; while (t < L) { const k = t / L, c = this.clear(a[0] + x * k, a[1] + y * k, a[2] + z * k) - r; if (c <= 0.02) return t; t += Math.max(0.2, c * 0.9); } return L; }
  open(a, b, r) { return this.go(a, b, r) >= Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) - 0.05; }
  // moves a point to where a ball of r fits, if there is such a place close by, and off the floor
  ease(p, r) { for (let it = 0; it < 6; it++) { const f = this.floor(p[0], p[2]) + 1.5; if (p[1] < f) p[1] = f; const c = this.clear(p[0], p[1], p[2]); if (c >= r) return true; const e = 0.5, gx = this.clear(p[0] + e, p[1], p[2]) - this.clear(p[0] - e, p[1], p[2]), gy = this.clear(p[0], p[1] + e, p[2]) - this.clear(p[0], p[1] - e, p[2]), gz = this.clear(p[0], p[1], p[2] + e) - this.clear(p[0], p[1], p[2] - e), l = Math.hypot(gx, gy, gz); if (l < 0.05) return false; const s = (r - c + 0.25) / l; p[0] += gx * s; p[1] += gy * s; p[2] += gz * s; } return this.clear(p[0], p[1], p[2]) >= r; }
}

// ---------------------------------------------------------------- a way round: A* over the coarse cells, a bit of it each frame. One for each pilot
export class Scout {
  constructor(nav) { this.nav = nav; const m = this.m = Math.floor(nav.n / NODE), my = this.my = Math.floor(nav.ny / NODE), N = m * m * my; this.g = new Float32Array(N); this.f = new Float32Array(N); this.from = new Int32Array(N); this.mark = new Int32Array(N); this.run = 0; this.heap = new Int32Array(1 << 16); this.way = Array.from({ length: 200 }, () => [0, 0, 0]); this.wayN = 0; this.goal = [0, 0, 0]; this.state = 'idle'; this.open_ = 0; }
  _node(p) { const m = this.m, my = this.my, o = this.nav.o, y0 = this.nav.y0, s = CELL * NODE, i = clamp(Math.round((p[0] - o - CELL / 2) / s), 1, m - 2), k = clamp(Math.round((p[2] - o - CELL / 2) / s), 1, m - 2), j = clamp(Math.round((p[1] - y0 - CELL / 2) / s), 1, my - 2); let b = -1, bd = 1e9; for (let c = -1; c <= 1; c++) for (let a = -1; a <= 1; a++) for (let e = -1; e <= 1; e++) { const at = ((k + c) * m + i + a) * my + j + e; if (this._room(i + a, j + e, k + c) < ROOM / UNIT) continue; const q = a * a + c * c + e * e; if (q < bd) { bd = q; b = at; } } return b; }
  _room(i, j, k) { const N = this.nav, y = N.y0 + (j * NODE + 0.5) * CELL, c = k * NODE * N.n + i * NODE; return y < N.land[c] + 1.2 ? 0 : N.d[c * N.ny + j * NODE]; }
  // look for a way from a to b. Then search() each frame until state is 'found' (way, wayN: points from a to b) or 'none'
  seek(a, b) {
    this.run++; this.open_ = 0; this.wayN = 0; for (let i = 0; i < 3; i++) this.goal[i] = b[i]; const s = this._node(a), e = this._node(b); this.end = e; this.looked = 0; if (s < 0 || e < 0) { this.state = 'none'; return; }
    const m = this.m, my = this.my, c = e / my | 0; this.ej = e % my; this.ei = c % m; this.ek = c / m | 0; this.g[s] = 0; this.from[s] = -1; this.mark[s] = this.run; this.f[s] = 0; this._push(s); this.state = 'busy';
  }
  _push(v) { const h = this.heap, f = this.f; if (this.open_ >= h.length - 1) return; let i = this.open_++; while (i > 0) { const p = (i - 1) >> 1; if (f[h[p]] <= f[v]) break; h[i] = h[p]; i = p; } h[i] = v; }
  _pop() { const h = this.heap, f = this.f, r = h[0], v = h[--this.open_], n = this.open_; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && f[h[c + 1]] < f[h[c]]) c++; if (f[h[c]] >= f[v]) break; h[i] = h[c]; i = c; } h[i] = v; return r; }
  search(most = 220) {
    if (this.state !== 'busy') return; const { m, my, g, f, from, mark, run } = this, { d, n, ny } = this.nav, need = ROOM / UNIT, s = CELL * NODE;
    for (let q = 0; q < most; q++) {
      if (!this.open_ || this.looked++ > 9000) { this.state = 'none'; return; } const v = this._pop(); if (f[v] < 0) continue; if (v === this.end) { this._trace(v); return; } f[v] = -1; const c = v / my | 0, j = v % my, i = c % m, k = c / m | 0, gv = g[v]; if (i < 1 || k < 1 || j < 1 || i >= m - 1 || k >= m - 1 || j >= my - 1) continue;
      for (let c = -1; c <= 1; c++) for (let a = -1; a <= 1; a++) for (let e = -1; e <= 1; e++) {
        const q = a * a + c * c + e * e; if (!q) continue; const w = v + (c * m + a) * my + e, been = mark[w] === run; if (been && f[w] < 0) continue; const r = this._room(i + a, j + e, k + c); if (r < need) continue;
        if (d[((k * NODE + c) * n + i * NODE + a) * ny + j * NODE + e] < need) continue;      // the cell half way
        const t = gv + s * Math.sqrt(q) * (1 + Math.max(0, 100 - r) * 0.006 + Math.abs(e) * 0.25); if (been && t >= g[w]) continue; g[w] = t; from[w] = v; mark[w] = run; f[w] = t + 1.15 * s * Math.hypot(i + a - this.ei, j + e - this.ej, k + c - this.ek); this._push(w);
      }
    }
  }
  _trace(v) { const { m, my, from } = this, { o, y0 } = this.nav, s = CELL * NODE; let k = 0, w = v; while (w >= 0) { k++; w = from[w]; } this.wayN = Math.min(k, this.way.length); w = v; while (w >= 0) { k--; if (k < this.wayN) { const c = w / my | 0, p = this.way[k]; p[0] = o + CELL / 2 + (c % m) * s; p[1] = y0 + CELL / 2 + (w % my) * s; p[2] = o + CELL / 2 + (c / m | 0) * s; } w = from[w]; } this.state = 'found'; }
}

// ---------------------------------------------------------------- turns to try: degrees sideways and up from the way it wants to go, and how fast
const TRY = []; for (const k of [1, 0.55]) for (const [el, list] of [[0, [0, 13, -13, 27, -27, 44, -44, 66, -66, 92, -92, 130, -130, 180]], [20, [0, 20, -20, 45, -45, 80, -80]], [-20, [0, 20, -20, 45, -45, 80, -80]], [48, [0, 60, -60]], [-42, [0, 60, -60]]]) for (const az of list) TRY.push([Math.cos(az * Math.PI / 180), Math.sin(az * Math.PI / 180), Math.sin(el * Math.PI / 180), Math.cos(el * Math.PI / 180), k]); TRY.push([0, 0, 0, 0, 0]);
const STEP = 0.11, LAG = 0.12;      // seconds: of one step in its head, and until the quad has leaned over

export class Helm {
  // r: how wide it is; soft: metres of air it likes to have round that; steps: how far it looks ahead (0.11 s each)
  constructor(nav, r, o = {}) { this.nav = nav; this.r = r; this.soft = o.soft === undefined ? 0.7 : o.soft; this.steps = o.steps || 14; this.edge = o.edge || PLAY - 8; this.low = o.low || 1.3; this.u = [0, 0, 0]; this.cost = 0; this.blocked = false; }
  reset() { this.u.fill(0); this.blocked = false; }
  // p, v: where it is and how it moves; w: the velocity it wants; a: how hard it can pull sideways (m/s²). Returns the velocity to ask for (its own array)
  steer(p, v, w, a) {
    const W = Math.hypot(w[0], w[1], w[2]), h = Math.hypot(w[0], w[2]), dx = h > 0.05 ? w[0] / h : 0, dz = h > 0.05 ? w[2] / h : 0, el = Math.atan2(w[1], h), se = Math.sin(el), ce = Math.cos(el), u = this.u, wx = u[0], wy = u[1], wz = u[2]; let best = 1e9, bx = 0, by = 0, bz = 0;
    for (let i = 0; i < TRY.length; i++) {
      const T = TRY[i], c = T[4]; let x, y, z; if (!i || W < 0.3) { x = w[0]; y = w[1]; z = w[2]; if (i) { if (i > 40) break; const s = 1.6; x = T[0] * T[3] * s; z = T[1] * T[3] * s; y = T[2] * s; } }      // nearly still: any way out will do
      else { const e2 = se * T[3] + ce * T[2], c2 = Math.max(0, ce * T[3] - se * T[2]), X = dx * T[0] - dz * T[1], Z = dx * T[1] + dz * T[0]; x = X * c2 * W * c; y = clamp(e2, -0.9, 0.9) * W * c; z = Z * c2 * W * c; }
      const dev = Math.hypot(x - w[0], y - w[1], z - w[2]) / (W + 1), turn = Math.hypot(x - wx, y - wy, z - wz) / (W + 1) * 0.22; if (dev + turn >= best) continue; const t = dev + turn + this._risk(p, v, x, y, z, a, best - dev - turn); if (t < best) { best = t; bx = x; by = y; bz = z; } if (!i) { this.blocked = t - dev - turn > 1.2; if (t - turn < 0.12) break; }
    }
    this.cost = best; u[0] = bx; u[1] = by; u[2] = bz; return u;
  }
  // what flying at (x, y, z) from here would cost: wood, the floor, the edge. Stops counting beyond `most`
  _risk(p, v, x, y, z, a, most) {
    const N = this.nav, R = this.r, soft = this.soft, need = R + soft, n = this.steps; let px = p[0] + v[0] * LAG, py = p[1] + v[1] * LAG, pz = p[2] + v[2] * LAG, vx = v[0], vy = v[1], vz = v[2], cost = 0, near = 9, safe = 0;
    for (let i = 0; i < n; i++) {
      let ax = (x - vx) * 2.6, az = (z - vz) * 2.6; const m = Math.sqrt(ax * ax + az * az); if (m > a) { ax *= a / m; az *= a / m; } vx += ax * STEP; vz += az * STEP; vy += clamp((y - vy) * 4.5, -8, 8) * STEP; const X = vx * STEP, Y = vy * STEP, Z = vz * STEP; px += X; py += Y; pz += Z; safe -= Math.sqrt(X * X + Y * Y + Z * Z);
      const up = py - N.floor(px, pz); if (up < this.low) { cost += (this.low - up) * 0.5; if (up < 0.55) return cost + 3 + 5 * (1 - i / n); } const r2 = px * px + pz * pz; if (r2 > this.edge * this.edge) cost += (Math.sqrt(r2) - this.edge) * 0.35;
      if (safe <= 0) { const c = N.clear(px, py, pz); if (c < R) return cost + 3 + 5 * (1 - i / n) + (R - c); safe = c - need; if (c < near) near = c; } if (cost > most) return cost;
    }
    return near < need ? cost + 1.1 * ((need - near) / soft) ** 2 : cost;
  }
}
