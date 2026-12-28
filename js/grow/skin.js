// Canopy — js/grow/skin.js: bark. Turns lines with a thickness into skinned meshes (trunks with buttress roots, limbs, vines), cut into cells for culling, with the solids that match them.
// Everything goes through sheet(): a grid of points wrapped round a stem. Bark uv keeps its proportions everywhere: once round is a whole number of texture repeats (so no seam shows), and the way along is scaled to match,
// which makes the bark of a thin limb finer than that of the trunk, as it is in life.
import { SUN } from '../const.js';
import { sat, smooth, lerp, hyp, unit, resample, TAU } from './num.js';

const ROOM = 40000, V1 = new Float32Array(ROOM), O1 = new Float32Array(ROOM), N3 = new Float32Array(3 * ROOM), P3 = new Float32Array(3 * ROOM); let D3 = null;          // working room for one sheet, the same for every skin (D3: in full numbers, made when the river asks for it)
const CELL = 24, SHADE = (l => [-SUN[0] / l, -SUN[2] / l])(Math.hypot(SUN[0], SUN[2]));          // the side of a trunk that never dries
class Buf {
  constructor() { this.pos = new Float32Array(6144); this.nor = new Float32Array(6144); this.uv = new Float32Array(4096); this.col = new Uint8Array(8192); this.idx = new Uint32Array(12288); this.nv = 0; this.ni = 0; }
  room(v, i) {
    const up = (a, n) => { let m = a.length; while (m < n) m *= 2; const b = new a.constructor(m); b.set(a); return b; };
    if ((this.nv + v) * 3 > this.pos.length) { const n = this.nv + v; this.pos = up(this.pos, n * 3); this.nor = up(this.nor, n * 3); this.uv = up(this.uv, n * 2); this.col = up(this.col, n * 4); }
    if (this.ni + i > this.idx.length) this.idx = up(this.idx, this.ni + i);
  }
}

export class Skin {
  // sizes: metres one repeat of each bark picture covers. inside(x, z): is anything solid needed there? o: [x, z] taken off every corner that is handed out, for places far from the middle of the world,
  // where the card's numbers are too coarse for a thin vine (steps of 2 mm at 16 km); the bark is then worked out in full numbers
  constructor(land, solids, nz, sizes, inside, o = null) { this.land = land; this.solids = solids; this.nz = nz; this.sizes = sizes; this.inside = inside; this.ox = o ? o[0] : 0; this.oz = o ? o[1] : 0; this.cells = new Map(); this.perch = []; this.hang = []; this.wood = []; this.tris = 0; this.kinds = {}; this.joints = []; this.P = o ? D3 ||= new Float64Array(3 * ROOM) : P3; this.N = N3; this.V = V1; this.O = O1; }
  cell(surf, x, z) { const c = Math.floor(x / CELL + 0.5) + 512 + 1024 * Math.floor(z / CELL + 0.5), k = surf < 3 ? surf + 3 * c : -1 - surf - 16 * c;      // three barks share the old numbers; stone (layers 6 and up) has its own
    let b = this.cells.get(k); if (!b) { this.cells.set(k, b = new Buf()); b.surf = surf; b.at = new Map(); } return b; }

  // nr rows of nc points in this.P (row by row; column nc-1 lies on column 0 for a closed stem). U = u per column (or per point when uu), V per point or row, O per point: closeness to other wood, 1 open.
  // o: { surf, prev, next: neighbours for the normals across doubled columns, moss, wet, sway0, sway1, join: [normals of the first row, weights per row], open: rows to leave alone }
  sheet(nr, nc, U, uu, o) {
    const { P, N, V, O, ox, oz } = this, n3 = this.nz.n3, prev = o.prev, next = o.next, out = o.flip ? -1 : 1;
    for (let j = 0, k = 0; j < nr; j++) { const j0 = (j ? j - 1 : j) * nc, j1 = (j < nr - 1 ? j + 1 : j) * nc;
      for (let i = 0; i < nc; i++, k++) {
        const a = (j * nc + (next ? next[i] : i === nc - 1 ? 1 : i + 1)) * 3, b = (j * nc + (prev ? prev[i] : i === 0 ? nc - 2 : i - 1)) * 3, c = (j1 + i) * 3, d = (j0 + i) * 3;
        const ax = P[a] - P[b], ay = P[a + 1] - P[b + 1], az = P[a + 2] - P[b + 2], bx = P[c] - P[d], by = P[c + 1] - P[d + 1], bz = P[c + 2] - P[d + 2];
        let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.sqrt(x * x + y * y + z * z) * out; if (l < 1e-9 && l > -1e-9) { x = 0; y = 1; z = 0; l = 1; }
        N[k * 3] = x / l; N[k * 3 + 1] = y / l; N[k * 3 + 2] = z / l;
      } }
    if (o.join) { const [J, w] = o.join; for (let j = 0, k = 0; j < w.length; j++) for (let i = 0; i < nc; i++, k++) { const t = w[j]; let x = lerp(N[k * 3], J[i * 3], t), y = lerp(N[k * 3 + 1], J[i * 3 + 1], t), z = lerp(N[k * 3 + 2], J[i * 3 + 2], t); const l = hyp(x, y, z) || 1; N[k * 3] = x / l; N[k * 3 + 1] = y / l; N[k * 3 + 2] = z / l; } }
    // colours, then the rows into the cells they lie in
    const moss = o.moss ?? 1, wet = o.wet ?? 1, height = this.land.height, s0 = o.sway0 || 0, s1 = o.sway1 || 0; let last = null, base = 0;
    const put = (b, j) => {
      b.room(nc, 0); let v = b.nv; const m = Math.min(nc - 1, nc >> 1) * 3 + j * nc * 3, r0 = j * nc * 3, gx = (P[r0] + P[m]) / 2, gz = (P[r0 + 2] + P[m + 2]) / 2, g = o.flat ? height(gx, gz) : 0, sway = (o.swayMid ? Math.sin(Math.PI * j / (nr - 1)) * s1 : s0 + (s1 - s0) * j / (nr - 1)) * 255;
      const g0 = o.flat ? g : height(gx, gz);
      for (let i = 0; i < nc; i++, v++) {
        const k = j * nc + i, x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2], nx = N[k * 3], ny = N[k * 3 + 1], nz = N[k * 3 + 2], h = y - (o.flat ? height(x, z) : g0), q = n3(x * 0.8, y * 0.55, z * 0.8), q2 = o.fine ? n3(x * 2.9, y * 2.1, z * 2.9) : q * 0.4, low = h < 0 ? 1 : Math.exp(-h / 2.6);
        b.pos[v * 3] = x - ox; b.pos[v * 3 + 1] = y; b.pos[v * 3 + 2] = z - oz; b.nor[v * 3] = nx; b.nor[v * 3 + 1] = ny; b.nor[v * 3 + 2] = nz; b.uv[v * 2] = uu ? U[k] : U[i]; b.uv[v * 2 + 1] = V[k];
        const side = nx * SHADE[0] + nz * SHADE[1], close = O[k] * (1 - 0.6 * Math.exp(-Math.max(0, h) / 0.28)) * (ny < 0 ? 1 + 0.25 * ny : 1);
        b.col[v * 4] = 255 * sat(close); b.col[v * 4 + 1] = 255 * moss * sat(0.95 * Math.max(0, ny) + 0.3 * side + 0.62 * low + 0.75 * q + 0.35 * q2 - 0.34 + 0.25 * (1 - O[k]));
        b.col[v * 4 + 2] = 255 * wet * sat((h < 0 ? 0.8 : 0.8 * Math.exp(-h / 0.9)) + 0.22 * Math.exp(-h / 7) + 0.3 * Math.max(0, -ny) + 0.42 * n3(x * 1.7, y * 0.22, z * 1.7) + 0.35 * (1 - O[k])); b.col[v * 4 + 3] = sway;
      }
      const at = b.nv; b.nv += nc; return at;
    };
    for (let j = 0; j < nr - 1; j++) {
      const a = j * nc * 3, m = (j * nc + (nc >> 1)) * 3, e = a + nc * 3, f = m + nc * 3, b = this.cell(o.surf, (P[a] + P[m] + P[e] + P[f]) / 4, (P[a + 2] + P[m + 2] + P[e + 2] + P[f + 2]) / 4);
      if (b !== last) { base = put(b, j); last = b; } const up = put(b, j + 1); b.room(0, (nc - 1) * 6); let n = b.ni; const I = b.idx;
      for (let i = 0; i < nc - 1; i++) { if (prev && next[i] === next[i + 1] && prev[i] === prev[i + 1]) continue; const p = base + i, q = up + i; if (o.point && j === nr - 2) { I[n++] = p; I[n++] = p + 1; I[n++] = q; continue; } if (out > 0) { I[n++] = p; I[n++] = p + 1; I[n++] = q; I[n++] = p + 1; I[n++] = q + 1; I[n++] = q; } else { I[n++] = p; I[n++] = q; I[n++] = p + 1; I[n++] = p + 1; I[n++] = q; I[n++] = q + 1; } }
      this.tris += (n - b.ni) / 3; this.kinds[o.what || 'other'] = (this.kinds[o.what || 'other'] || 0) + (n - b.ni) / 3; b.ni = n; base = up;
    }
  }

  // A stem along nodes [x, y, z, r]. o: sides, step(r), surf, twist, knob (how uneven, in parts of r), join: the stem it grows out of { c: point on its middle, t: its direction, R: its radius or (point) => radius },
  // end: 'tip' | 'stub' | 'open', solid: 'hard' or null, epi: may carry plants, sway0, sway1, what (for the counts)
  tube(nodes, o) {
    let M = resample(nodes, o.step || (r => Math.max(0.5, Math.min(1.25, r * 3.2)))); const sides = o.sides, nc = sides + 1, P = this.P, V = this.V, O = this.O, n3 = this.nz.n3, kn = o.knob ?? 0.09, tw = o.twist || 0, S = this.sizes[o.surf];
    const J = o.join; const [T0, K] = J ? leaves(M, typeof J.R === 'function' ? J.R(M[1][0] - M[0][0], M[1][2] - M[0][2], M[0][1]) : J.R, M[0][3]) : [this.dir(M, 0), null]; let T = T0, rows = 0, v = 0; const B = o.basis || across(T); let nx = B[0], ny = B[1], nz = B[2], joinN = null, wJ = null; const r0 = M[0][3], reps = Math.max(1, Math.round(TAU * r0 / S)), dv = r => Math.min(3, reps * S / (TAU * Math.max(r, 1e-3)));
    const U = this.U || (this.U = new Float32Array(64)); for (let i = 0; i < nc; i++) U[i] = i / sides * reps * S;
    let s0 = 0;
    if (J) {                                           // the collar: its first row lies on the parent's skin, and the next ones draw in to the limb's own thickness
      const c = J.c, t = J.t, bx = T[1] * nz - T[2] * ny, by = T[2] * nx - T[0] * nz, bz = T[0] * ny - T[1] * nx, R0 = typeof J.R === 'function' ? J.R(T[0], T[2], c[1]) : J.R, wide = Math.min(1.75, 0.92 * R0 / r0), ex = new Float32Array(nc); joinN = this.JN || (this.JN = new Float32Array(200)); let far = 0;
      const rows3 = [[wide, 0], [lerp(1, wide, 0.42), 0.55], [lerp(1, wide, 0.13), 1.15]];
      for (let q = 0; q < 3; q++) for (let i = 0; i < nc; i++) {
        const a = (i % sides) / sides * TAU, co = Math.cos(a), si = Math.sin(a), k = rows * nc + i, w = rows3[q][0]; let ox = (nx * co + bx * si) * r0 * w, oy = (ny * co + by * si) * r0 * w, oz = (nz * co + bz * si) * r0 * w; const al = ox * t[0] + oy * t[1] + oz * t[2], st = 0.28 * (w - 1); ox += t[0] * al * st; oy += t[1] * al * st; oz += t[2] * al * st;
        if (q === 0) {                                 // where the line from this point along the limb leaves the parent (a cylinder of its thickness there)
          ox += K[0]; oy += K[1]; oz += K[2]; const da = T[0] * t[0] + T[1] * t[1] + T[2] * t[2], oa = ox * t[0] + oy * t[1] + oz * t[2], dx = T[0] - t[0] * da, dy = T[1] - t[1] * da, dz = T[2] - t[2] * da, px = ox - t[0] * oa, py = oy - t[1] * oa, pz = oz - t[2] * oa, A = dx * dx + dy * dy + dz * dz, Bq = px * dx + py * dy + pz * dz; let R = R0, C = px * px + py * py + pz * pz - R * R, D = Bq * Bq - A * C, h = A > 1e-6 ? (-Bq + Math.sqrt(Math.max(0, D))) / A : 0;
          if (typeof J.R === 'function') { R = J.R(px + dx * h, pz + dz * h, c[1] + oy + T[1] * h); C = px * px + py * py + pz * pz - R * R; D = Bq * Bq - A * C; h = A > 1e-6 ? (-Bq + Math.sqrt(Math.max(0, D))) / A : 0; }
          h = Math.max(-0.6 * R, Math.min(h, R * 3)); ex[i] = h; const qx = px + dx * h, qy = py + dy * h, qz = pz + dz * h, l = hyp(qx, qy, qz) || 1, sink = Math.max(0, l - R) + 0.03 * R + 0.006;          // (a line that misses the parent is drawn in to its skin)
          joinN[i * 3] = qx / l; joinN[i * 3 + 1] = qy / l; joinN[i * 3 + 2] = qz / l; far = Math.max(far, h);
          P[k * 3] = c[0] + ox + T[0] * h - qx / l * sink; P[k * 3 + 1] = c[1] + oy + T[1] * h - qy / l * sink; P[k * 3 + 2] = c[2] + oz + T[2] * h - qz / l * sink; O[k] = 0.94;
        } else { const h = lerp(ex[i], far, q === 1 ? 0.45 : 0.85) + r0 * rows3[q][1]; P[k * 3] = c[0] + K[0] + ox + T[0] * h; P[k * 3 + 1] = c[1] + K[1] + oy + T[1] * h; P[k * 3 + 2] = c[2] + K[2] + oz + T[2] * h; O[k] = q === 1 ? 0.66 : 0.87; V[k] = (h - far) * dv(r0); }
        if (i === nc - 1) rows++;
      }
      this.joints.push([...c, ...T, r0, R0, o.what]); s0 = far + r0 * 1.9; v = r0 * 1.9 * dv(r0); for (let i = 0; i < nc; i++) V[i] = (ex[i] - far) * dv(r0); wJ = [1, 0.55, 0.15];
      // drop the nodes inside the collar and start the stem right after it
      const C = [c[0] + K[0], c[1] + K[1], c[2] + K[2]], along = p => (p[0] - C[0]) * T[0] + (p[1] - C[1]) * T[1] + (p[2] - C[2]) * T[2]; let k = 0; while (k < M.length - 2 && along(M[k + 1]) < s0) k++;
      const a = M[k], b = M[k + 1], u = Math.min(0.9, Math.max(0, (s0 - along(a)) / (along(b) - along(a) || 1))); M = [[lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u), lerp(a[3], b[3], u)], ...M.slice(k + 1)];
      // the collar stood straight along T; ease the first nodes onto its line so that nothing kinks
      const e = [C[0] + T[0] * s0 - M[0][0], C[1] + T[1] * s0 - M[0][1], C[2] + T[2] * s0 - M[0][2]]; for (let i = 0; i < M.length && i < 5; i++) { const w = [1, 0.75, 0.42, 0.18, 0.05][i]; M[i][0] += e[0] * w; M[i][1] += e[1] * w; M[i][2] += e[2] * w; }
    }
    const n = M.length, first = rows; let px = M[0][0], py = M[0][1], pz = M[0][2], ang = 0;
    for (let j = 0; j < n; j++, rows++) {
      const m = M[j], d = this.dir(M, j), t = nx * d[0] + ny * d[1] + nz * d[2]; nx -= d[0] * t; ny -= d[1] * t; nz -= d[2] * t; const l = hyp(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;          // the frame follows the bend without spinning
      const bx = d[1] * nz - d[2] * ny, by = d[2] * nx - d[0] * nz, bz = d[0] * ny - d[1] * nx, r = m[3], ds = hyp(m[0] - px, m[1] - py, m[2] - pz); v += ds * dv(r); px = m[0]; py = m[1]; pz = m[2]; ang += tw * ds;
      const fq = 0.9 / Math.max(r, 0.05), jag = o.end === 'stub' && j === n - 1;
      for (let i = 0; i < nc; i++) {
        const a = (i % sides) / sides * TAU + ang, co = Math.cos(a), si = Math.sin(a), k = rows * nc + i; let q = r;
        if (kn) { const ox = m[0] + nx * co * r, oy = m[1] + ny * co * r, oz = m[2] + nz * co * r; q += r * kn * (Math.sin(2 * a + v * 0.7) * 0.45 + n3((ox + bx * si * r) * fq * 0.5, (oy + by * si * r) * fq * 0.5, (oz + bz * si * r) * fq * 0.5) * 1.1); }
        const e = jag ? r * (0.9 * n3(co * 2.3 + m[0], si * 2.3 + m[2], m[1]) + 0.5) : 0;
        P[k * 3] = m[0] + (nx * co + bx * si) * q + d[0] * e; P[k * 3 + 1] = m[1] + (ny * co + by * si) * q + d[1] * e; P[k * 3 + 2] = m[2] + (nz * co + bz * si) * q + d[2] * e; V[k] = v; O[k] = m[4] ?? 1;
      }
    }
    if (o.end === 'stub') { const m = M[n - 1], d = this.dir(M, n - 1); for (const [q, e, oc] of [[0.55, 0.05, 0.6], [0.0, -0.35, 0.35]]) { for (let i = 0; i < nc; i++) { const k = rows * nc + i, p = k - nc; P[k * 3] = lerp(m[0] + d[0] * m[3] * e, P[p * 3], q); P[k * 3 + 1] = lerp(m[1] + d[1] * m[3] * e, P[p * 3 + 1], q); P[k * 3 + 2] = lerp(m[2] + d[2] * m[3] * e, P[p * 3 + 2], q); V[k] = v + m[3] * 0.4 * dv(m[3]); O[k] = oc; } rows++; } }
    else if (o.end !== 'open') { const m = M[n - 1], d = this.dir(M, n - 1); for (let i = 0; i < nc; i++) { const k = rows * nc + i; P[k * 3] = m[0] + d[0] * m[3]; P[k * 3 + 1] = m[1] + d[1] * m[3]; P[k * 3 + 2] = m[2] + d[2] * m[3]; V[k] = v + m[3]; O[k] = 1; } rows++; }
    this.sheet(rows, nc, U, false, { ...o, point: o.end !== 'open', join: joinN && [joinN, wJ], fine: r0 > 0.12 });
    // what it carries, what light it stops, what you hit
    for (let j = 1; j < n; j++) { const a = M[j - 1], b = M[j], L = hyp(b[0] - a[0], b[1] - a[1], b[2] - a[2]); this.wood.push(a[0], a[1], a[2], b[0], b[1], b[2], (a[3] + b[3]) / 2); if (o.epi && b[3] > 0.045) { const up = Math.abs(b[1] - a[1]) / (L || 1); if (up < 0.75) this.perch.push([b[0], b[1], b[2], b[3], a[0], a[1], a[2], o.epi]); } }
    if (o.solid) { this.what = o.what; if (J) { const c = [J.c[0] + K[0], J.c[1] + K[1], J.c[2] + K[2]], k = s0 * 0.86, R = Math.min(r0 * 1.3, 0.6); this.capsule([c[0], c[1], c[2], R], [c[0] + T[0] * k, c[1] + T[1] * k, c[2] + T[2] * k, r0 * 1.08], o.solid); } this.capsules(M, o.solid); }
    return M;
  }
  dir(M, j) { const a = M[j ? j - 1 : 0], b = M[j < M.length - 1 ? j + 1 : j], x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], l = hyp(x, y, z) || 1; return [x / l, y / l, z / l]; }
  capsule(a, b, mat) { if (!this.inside(a[0], a[2]) && !this.inside(b[0], b[2])) return; this.solids.capsule(a[0], a[1], a[2], b[0], b[1], b[2], (a[3] + b[3]) / 2, { mat, what: this.what }); }
  // as few capsules as keep within about 2 cm of the line and its thickness
  capsules(M, mat) {
    for (let i = 0; i < M.length - 1;) { let j = i + 1; for (; j + 1 < M.length; j++) { const a = M[i], b = M[j + 1], L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 + (b[2] - a[2]) ** 2; if (L2 > 9 || Math.abs(a[3] - b[3]) > 0.035) break; let ok = true;
      for (let k = i + 1; k <= j && ok; k++) { const c = M[k], t = ((c[0] - a[0]) * (b[0] - a[0]) + (c[1] - a[1]) * (b[1] - a[1]) + (c[2] - a[2]) * (b[2] - a[2])) / L2; ok = hyp(c[0] - lerp(a[0], b[0], t), c[1] - lerp(a[1], b[1], t), c[2] - lerp(a[2], b[2], t)) < 0.018 + a[3] * 0.04; } if (!ok) break; }
      this.capsule(M[i], M[j], mat); i = j; }
  }

  // A giant's foot and trunk in one skin. Every row is an outline of the tree at one height: circle above, and lower down drawn out into the fins of the buttress roots.
  trunk(t, o) {
    const near = t.near, F = t.finList || [], K = near ? 6 : 4, P = this.P, V = this.V, O = this.O, h = this.land.height, surf = o.surf, S = this.sizes[surf], y0 = t.y0, gt = t.kind === 'giant'; let top = 0;
    const from = o.from || 0, sides = o.sides || (near ? 26 : 12), reps = Math.max(1, Math.round(TAU * t.rad(3) / S)), uOf = a => a / TAU * reps * S;
    if (F.length) {
      const nf = F.length, H = Math.max(...F.map(f => f.H)); top = H + 0.4; const ys = near ? [-1.0, -0.35, 0, 0.14] : [-1.2, 0]; for (let k = 1, m = near ? 11 : 5; k <= m; k++) ys.push(0.14 + (top - 0.14) * Math.pow(k / m, 1.5));
      const cols = [], prev = [], next = []; for (let f = 0; f < nf; f++) { const A = F[f], B = F[(f + 1) % nf], Z = F[(f + nf - 1) % nf], la = (((A.a - Z.a) % TAU) + TAU) % TAU / 2, ra = (((B.a - A.a) % TAU) + TAU) % TAU / 2; for (let j = 0; j < K; j++) cols.push([A, -1, la, j / (K - 1), A.a - la]); for (let j = K - 1; j > 0; j--) cols.push([A, 1, ra, j / (K - 1), A.a + ra]); }
      cols.push([F[0], -1, (((F[0].a - F[nf - 1].a) % TAU) + TAU) % TAU / 2, 0, F[0].a - (((F[0].a - F[nf - 1].a) % TAU) + TAU) % TAU / 2 + TAU]);
      const nc = cols.length, U = this.UU && this.UU.length >= nc * ys.length ? this.UU : (this.UU = new Float32Array(nc * ys.length + 2000)); for (let i = 0; i < nc; i++) { const crest = cols[i][3] === 1; prev.push(i === 0 ? nc - 2 : crest && cols[i][1] === 1 ? i - 2 : i - 1); next.push(i === nc - 1 ? 1 : crest && cols[i][1] === -1 ? i + 2 : i + 1); }
      ys.forEach((y, j) => { const ax = t.axis(Math.max(0, y)), low = 1 - smooth(0.4, H * 0.8, y); let arc = 0;
        for (let i = 0; i < nc; i++) {
          const [f, sg, half, q0, av] = cols[i], q = near ? [0, 0.055, 0.16, 0.4, 0.74, 1][Math.round(q0 * 5)] : q0, k = j * nc + i, ang = f.a + sg * half * (1 - q), R = t.surf(Math.max(0, y), ang), Rm = t.rad(Math.max(0, y)), c = Math.cos(f.a), s = Math.sin(f.a), D = y <= 0 ? f.L - y * 0.4 : y >= f.H ? 0 : Rm + (f.L - Rm) * Math.pow(1 - y / f.H, f.g), b = D > Rm ? smooth(0, 0.7 * Rm, D - Rm) : 0;
          let al = R * Math.cos(half * (1 - q)), la = sg * R * Math.sin(half * (1 - q));
          if (b > 0) { const vx = R * Math.cos(half), vy = R * Math.sin(half), th = q === 1 ? 0 : f.t * (1 + 0.5 * Math.exp(-Math.max(y, 0) / 0.35)) * (1 - 0.35 * q), pw = 2.2 + 4.2 * b, a2 = lerp(vx, D, Math.pow(q, 0.92)), l2 = sg * (th + Math.max(0, vy - th) * Math.pow(1 - q, pw)), e = Math.max(0, a2 - Rm), bend = f.bow * 0.10 * e * e / (1 + 0.25 * e) + 0.09 * Math.sin(e * 1.9 + f.w + y * 0.25) * Math.min(1, e); al = lerp(al, a2, b); la = lerp(la, l2 + bend, b); }
          const x = ax[0] + c * al - s * la, z = ax[1] + s * al + c * la, wob = b > 0 ? 0.05 * b * this.nz.n3(x * 1.4, y * 1.1, z * 1.4) : 0; P[k * 3] = x - s * wob; P[k * 3 + 1] = y0 + y + (h(x, z) - y0) * low; P[k * 3 + 2] = z + c * wob;
          // u runs from each hollow between two fins outwards on both sides, so the bark is never pulled long; the two sides meet at the crest
          if (q0 === 0) { arc = 0; } else if (sg === -1 && i > 0) arc += Math.hypot(P[k * 3] - P[k * 3 - 3], P[k * 3 + 2] - P[k * 3 - 1]); U[k] = uOf(av) + (sg < 0 ? arc * reps * S / (TAU * t.rad(3)) : 0); V[k] = y; O[k] = 1 - b * 0.55 * Math.pow(1 - q, 1.4) * Math.min(1, (D - Rm) / 1.2);
        }
        for (let i = nc - 2, a = 0; i > 0; i--) { const e = cols[i]; if (e[1] === 1) { const k = j * nc + i, n = k + 1; a = cols[i + 1][3] === 0 ? 0 : a; a += Math.hypot(P[k * 3] - P[n * 3], P[k * 3 + 2] - P[n * 3 + 2]); U[k] = uOf(e[4]) - a * reps * S / (TAU * t.rad(3)); } else a = 0; }
      });
      this.sheet(ys.length, nc, U, true, { surf, prev, next, moss: 1, flat: true, fine: true, flip: true, what: 'roots' });
      if (near) { const at = (j, i) => { const k = (j * nc + i) * 3; return [P[k], P[k + 1], P[k + 2]]; }; let lo = null; for (let j = 1; j < ys.length; j++) { const row = []; for (let i = 0; i < nc; i++) row.push(at(j, i)); if (lo) for (let i = 0; i < nc - 1; i++) { if (cols[i][3] === 1 && cols[i + 1][3] === 1) continue; this.solids.tri(lo[i], lo[i + 1], row[i], { mat: 'hard', what: 'fins' }); this.solids.tri(lo[i + 1], row[i + 1], row[i], { mat: 'hard', what: 'fins' }); } lo = row; }
        for (let y = 0; y < top; y += 1.5) { const a = t.axis(y), b = t.axis(y + 1.5), r = Math.max(0.1, t.rad(y + 1.5) * 0.8); this.solids.capsule(a[0], y0 + y, a[1], b[0], y0 + y + 1.5, b[1], r, { mat: 'hard', what: 'trunks' }); } }
      for (let y = 0; y < top; y += 1) { const a = t.axis(y), b = t.axis(y + 1); this.wood.push(a[0], y0 + y, a[1], b[0], y0 + y + 1, b[1], t.rad(y) * 1.3); }
    }
    const a0 = F.length ? top - 0.25 : from ? from : -0.8, end = o.top, step = o.step || (near ? 0.75 : 2.2), m = Math.max(2, Math.ceil((end - a0) / step)), nc = sides + 1, U = this.UT || (this.UT = new Float32Array(64)); for (let i = 0; i < nc; i++) U[i] = uOf(i / sides * TAU);
    let v = a0, line = [], py = a0;
    for (let j = 0; j <= m; j++) {
      const y = lerp(a0, end, j / m), ax = t.axis(Math.max(0, y)), Rm = t.rad(y); v += (y - py) * Math.min(2.2, t.rad(3) / Rm); py = y; let mr = 0, mx = 0, mz = 0;
      for (let i = 0; i < nc; i++) { const a = (i % sides) / sides * TAU, k = j * nc + i, close = j === m && o.close ? 0.25 : 1, R = t.surf(Math.max(0, y), a) * close; P[k * 3] = ax[0] + Math.cos(a) * R; P[k * 3 + 1] = y0 + y; P[k * 3 + 2] = ax[1] + Math.sin(a) * R; V[k] = v; O[k] = 1; if (i < sides) { mr += R / sides; mx += Math.cos(a) * R * 2 / sides; mz += Math.sin(a) * R * 2 / sides; } }
      line.push([ax[0] + mx * 0.5, y0 + y, ax[1] + mz * 0.5, mr]);
    }
    this.sheet(m + 1, nc, U, false, { surf, moss: 0.9, fine: gt, what: gt ? 'trunks' : t.kind, flip: true, sway1: o.sway1 });
    for (let j = 1; j < line.length; j++) { const a = line[j - 1], b = line[j]; this.wood.push(a[0], a[1], a[2], b[0], b[1], b[2], (a[3] + b[3]) / 2); }
    this.what = 'trunks'; if (!near) return line;
    // where a route runs close by, what you hit is the skin itself, knobs and all; elsewhere a string of capsules
    const at = (j, i) => { const k = (j * nc + i) * 3; return [P[k], P[k + 1], P[k + 2]]; }; let run = [];
    for (let j = 0; j < m; j++) { const a = line[j], c = gt && this.keep ? Math.min(this.keep.d(a[0], a[1], a[2]), this.keep.d(line[j + 1][0], line[j + 1][1], line[j + 1][2])) : 9; run.push(a); if (c > a[3] + 1.6) continue; if (run.length > 1) this.capsules(run, 'hard'); run = []; this.capsule([a[0], a[1], a[2], a[3] * 0.82], [line[j + 1][0], line[j + 1][1], line[j + 1][2], line[j + 1][3] * 0.82], 'hard'); for (let i = 0; i < nc - 1; i++) { const p = at(j, i), q = at(j, i + 1), s = at(j + 1, i), u = at(j + 1, i + 1); this.solids.tri(p, q, s, { mat: 'hard', what: 'trunks' }); this.solids.tri(q, u, s, { mat: 'hard', what: 'trunks' }); } }
    run.push(line[m]); if (run.length > 1) this.capsules(run, 'hard'); return line;
  }

  done() {
    const out = []; for (const b of this.cells.values()) { if (!b.ni) continue; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < b.nv * 3; i += 3) for (let k = 0; k < 3; k++) { const v = b.pos[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
      out.push({ pos: b.pos.slice(0, b.nv * 3), nor: b.nor.slice(0, b.nv * 3), uv: b.uv.slice(0, b.nv * 2), col: b.col.slice(0, b.nv * 4), idx: b.idx.slice(0, b.ni), surf: b.surf, lo, hi }); }
    return out;
  }
}
// how a limb leaves its parent (thickness R; the limb's first point lies on its middle): the direction where it comes out, and how far beside the parent's middle that line passes
function leaves(M, R, r) {
  const c = M[0], n = M.length; let i = 1; while (i < n - 2 && hyp(M[i][0] - c[0], M[i][1] - c[1], M[i][2] - c[2]) < R + 0.6 * r) i++;
  const p = [M[i][0] - c[0], M[i][1] - c[1], M[i][2] - c[2]], a = M[i - 1], b = M[Math.min(n - 1, i + 1)], u = unit(p[0], p[1], p[2]), v = unit(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  for (const w of [1, 0.75, 0.5, 0.25]) { const T = unit(lerp(u[0], v[0], w), lerp(u[1], v[1], w), lerp(u[2], v[2], w)), s = p[0] * T[0] + p[1] * T[1] + p[2] * T[2], K = [p[0] - T[0] * s, p[1] - T[1] * s, p[2] - T[2] * s]; if (hyp(...K) < 0.45 * R && s > 0.5 * R) return [T, K]; }
  return [u, [0, 0, 0]];
}
export function across(t) { const a = Math.abs(t[1]) < 0.9 ? [-t[2], 0, t[0]] : [t[1], -t[0], 0], l = hyp(...a); return [a[0] / l, a[1] / l, a[2] / l]; }
