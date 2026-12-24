// Canopy — js/fight/rival.js: what the rival's machine looks like, and the missiles and wreckage of a fight. A quadcopter with a hint of saucer: a low shell of dark ceramic
// plates cut away round four ducts, a cold plasma ring inside each, one eye in the nose, two guns under it, a missile on the belly, two canted fins at the back so you can tell which way it goes.
//
// Built here from numbers, in millimetres (x right, y up, z back), then baked to metres. The whole machine is one mesh: every corner carries its colour, roughness, metal, which
// light it belongs to and what stuff it is, and a few lines of shader (SKIN) do weave, wear, soot and the eye. Two draws: the machine, and the four blurred propellers.
import * as THREE from 'three';
import { RIVAL } from './rival-spec.js';
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, ARM = RIVAL.arms[0][0] * 1000, PROP = RIVAL.propD * 500, PY = RIVAL.armH * 1000;      // rotor places, propeller radius, height of the discs
export const COLD = [0.10, 0.62, 1.0], WARM = [1.0, 0.42, 0.08];      // the colour of its light, and of yours
export const PORTS = [[0.060, -0.030, -0.362], [-0.060, -0.030, -0.362]], EYE = [0, -0.004, -0.334], BELLY = [0, -0.066, 0.02];      // muzzles, the eye, where the missile hangs (metres)
const CERAMIC = 0, WEAVE = 1, METAL = 2, WORN = 3, LENS = 4;      // what stuff a face is
const GLOW = { ring: 1, eye: 5, seam: 6, gun: 7, tail: 8 };      // which light a face belongs to: rings 1 to 4

// ---------------------------------------------------------------- building
class Build {
  constructor() { this.P = []; this.N = []; this.C = []; this.A = []; this.R = []; this.m = null; this.set({}); this.seed = 77; }
  rnd() { this.seed = this.seed * 16807 % 2147483647; return this.seed / 2147483647; }
  // the look of what comes next
  set({ c = [0.060, 0.066, 0.074], rough = 0.42, metal = 0, glow = 0, stuff = CERAMIC, rotor = 0 }) { this.c = c; this.a = [rough, metal, glow, stuff]; this.r = rotor; return this; }
  at(m) { this.m = m; this.nm = m ? new THREE.Matrix3().getNormalMatrix(m) : null; return this; }
  // three corners and the way each looks; turned round if they run the wrong way
  tri(a, b, c, na, nb = na, nc = na) {
    let p = [a, b, c].map(v => new THREE.Vector3(...v)), n = [na, nb, nc].map(v => new THREE.Vector3(...v)); if (this.m) { p.forEach(v => v.applyMatrix4(this.m)); n.forEach(v => v.applyMatrix3(this.nm)); } n.forEach(v => v.normalize());
    const g = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])); if (g.lengthSq() < 1e-6) return; if (g.dot(n[0]) + g.dot(n[1]) + g.dot(n[2]) < 0) { p = [p[0], p[2], p[1]]; n = [n[0], n[2], n[1]]; }
    for (let i = 0; i < 3; i++) { this.P.push(p[i].x / 1000, p[i].y / 1000, p[i].z / 1000); this.N.push(n[i].x, n[i].y, n[i].z); this.C.push(...this.c); this.A.push(...this.a); this.R.push(this.r); }
  }
  quad(a, b, c, d, n) { n = n || normal([a, b, c, d]); this.tri(a, b, c, n); this.tri(a, c, d, n); }
  // round something: points [radius, height] anticlockwise as seen with the axis at the left (outside going up), smooth where the bend is slight. paint(i, k): set the look of piece i, part k of the turn
  lathe(pts, seg = 24, paint = null, from = 0, to = TAU) {
    const n = pts.length - 1, N = []; for (let i = 0; i < n; i++) { const dr = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], l = Math.hypot(dr, dy) || 1; N.push([dy / l, -dr / l]); }
    const mix = (i, j) => { if (j < 0 || j >= n) return N[i]; const a = N[i], b = N[j]; return a[0] * b[0] + a[1] * b[1] > 0.72 ? [a[0] + b[0], a[1] + b[1]] : a; };
    for (let i = 0; i < n; i++) { if (paint && paint(i) === false) continue; const lo = mix(i, i - 1), hi = mix(i, i + 1); for (let k = 0; k < seg; k++) { const a = from + (to - from) * k / seg, b = from + (to - from) * (k + 1) / seg, f = (q, t) => [q[0] * Math.cos(t), q[1], q[0] * Math.sin(t)], p = pts[i], q = pts[i + 1]; this.tri(f(p, a), f(p, b), f(q, b), f(lo, a), f(lo, b), f(hi, b)); this.tri(f(p, a), f(q, b), f(q, a), f(lo, a), f(hi, b), f(hi, a)); } }
  }
  // a block with its edges taken off: they are what catches the light
  block(w, h, d, e = 1.2) {
    const x = w / 2, y = h / 2, z = d / 2, s = [x, y, z]; for (let k = 0; k < 3; k++) { const u = (k + 1) % 3, v = (k + 2) % 3; for (const o of [-1, 1]) { const f = (a, b, c) => { const p = [0, 0, 0]; p[k] = c; p[u] = a; p[v] = b; return p; }, U = s[u] - e, V = s[v] - e, K = s[k] * o, n = [0, 0, 0]; n[k] = o; this.quad(f(-U, -V, K), f(U, -V, K), f(U, V, K), f(-U, V, K), n); for (const q of [-1, 1]) { const m = [0, 0, 0]; m[k] = o; m[u] = q; this.quad(f(U * q, -V, K), f(U * q, V, K), f(s[u] * q, V, K - e * o), f(s[u] * q, -V, K - e * o), m); } } }
    for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) this.tri([(x - e) * a, (y - e) * b, z * c], [(x - e) * a, y * b, (z - e) * c], [x * a, (y - e) * b, (z - e) * c], [a, b, c]);
  }
  // outlines of equally many corners, one behind the other, joined by flat faces; the ends are closed
  loft(L) { const n = L[0].length, mid = P => P.reduce((a, p) => a.map((v, i) => v + p[i] / P.length), [0, 0, 0]); for (let i = 0; i + 1 < L.length; i++) { const m = mid([...L[i], ...L[i + 1]]); for (let k = 0; k < n; k++) { const q = [L[i][k], L[i][(k + 1) % n], L[i + 1][(k + 1) % n], L[i + 1][k]], w = normal(q), c = mid(q); this.quad(...q, dot(w, sub(c, m)) < 0 ? w.map(v => -v) : w); } } for (const [P, Q] of [[L[0], L[1]], [L[L.length - 1], L[L.length - 2]]]) { const a = mid(P), b = mid(Q), w = sub(a, b); for (let k = 0; k < n; k++) this.tri(a, P[k], P[(k + 1) % n], w); } }
  done() { const g = new THREE.BufferGeometry(), F = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), k)); F('position', this.P, 3); F('normal', this.N, 3); F('color', this.C, 3); F('aPart', this.A, 4); F('aRotor', this.R, 1); F('uv', new Float32Array(this.P.length / 3 * 2), 2); g.computeBoundingSphere(); return g; }
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
function normal(q) { const n = [0, 0, 0]; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); } return unit(n); }
const place = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s));

// ---------------------------------------------------------------- the shell
const DUCT = PROP + 27, BITE = DUCT + 4, FAR = Math.hypot(ARM, ARM), TAN = Math.asin(BITE / FAR);      // outer radius of a duct, how far the shell keeps from its middle, the angle under which it is seen from the centre
// how far the shell reaches at angle t (0 is the nose, a quarter turn the right side)
function rim(t) {
  t = Math.abs(((t + Math.PI) % TAU + TAU) % TAU - Math.PI); const q = t > Math.PI / 2 ? Math.PI - t : t, d = Math.abs(q - Math.PI / 4), edge = Math.sqrt(FAR * FAR - BITE * BITE); if (d < TAN) { const c = Math.cos(d); return FAR * c - Math.sqrt(Math.max(0, BITE * BITE - FAR * FAR * (1 - c * c))); }
  const k = (d - TAN) / (Math.PI / 4 - TAN), end = q > Math.PI / 4 ? 292 : t > Math.PI / 2 ? 330 : 336; return edge + (end - edge) * Math.sin(k * Math.PI / 2);
}
const TOP = r => 8 + 52 * Math.max(0, 1 - (r / 338) ** 2) ** 0.95, LOW = r => -8 - 36 * Math.max(0, 1 - (r / 338) ** 2) ** 1.1;
const TILES = [[0.026, 0.029, 0.034], [0.034, 0.038, 0.044], [0.019, 0.022, 0.027], [0.042, 0.046, 0.051]];

function shell(B) {
  // angles closer together where the edge curves round a duct
  const q = [0, 0.5, 1].map(k => k * (Math.PI / 4 - TAN)), arc = [0.12, 0.3, 0.5, 0.7, 0.88].map(k => Math.PI / 4 - TAN + k * 2 * TAN), end = [1, 0.5].map(k => Math.PI / 2 - k * (Math.PI / 4 - TAN)), Q = [...q, ...arc, ...end], T = [0, 1, 2, 3].flatMap(i => Q.map(a => a + i * Math.PI / 2)), n = T.length, F = [0.27, 0.52, 0.79, 1];
  const gapAt = i => { const k = i % Q.length; return k === 2 || k === 8; };      // the long joints run where the arms of the shell begin
  for (const up of [true, false]) for (let ring = 0; ring < 3; ring++) for (let i = 0; i < n; i++) {
    const t0 = T[i], t1 = i + 1 < n ? T[i + 1] : TAU, P = (f, t) => { const r = f * rim(t); return [r * Math.sin(t), up ? TOP(r) : LOW(r), -r * Math.cos(t)]; }, c = [P(F[ring], t0), P(F[ring], t1), P(F[ring + 1], t1), P(F[ring + 1], t0)], k = i % Q.length, arm = k < 2 || k > 7, cut = [ring === 0 || ring === 1 && !arm || ring === 2 && arm, gapAt(i + 1) || ring === 2 && k === 4, ring === 2 || ring === 0 && !arm || ring === 1 && arm, gapAt(i) || ring === 2 && k === 5];
    const id = (arm ? 0 : 1) + ring * 2 + Math.floor((i + 2) / 5) * 3, tile = TILES[(id * 7 + (up ? 0 : 2)) % 4]; plate(B, c, cut, up ? 1 : -1, tile, up && ring === 1 && arm && cut[2] ? 2 : up && ring === 2 && !arm ? 2 : -1);
  }
  // the edge: a band of carbon, a thin line of light let into it along nose, sides and tail
  for (let i = 0; i < n; i++) { const t0 = T[i], t1 = i + 1 < n ? T[i + 1] : TAU, k = i % Q.length, arm = k < 2 || k > 7, r0 = rim(t0) + 1.5, r1 = rim(t1) + 1.5, at = (r, t, y) => [r * Math.sin(t), y, -r * Math.cos(t)], w = (a, b) => { const m = (t0 + t1) / 2; B.quad(at(r0, t0, a[0]), at(r1, t1, a[1]), at(r1, t1, b[1]), at(r0, t0, b[0]), [Math.sin(m), 0, -Math.cos(m)]); }, H = r => TOP(r) - 2.5, L = r => LOW(r) + 2.5; B.set({ c: [0.022, 0.023, 0.025], rough: 0.34, stuff: WEAVE }); if (!arm) { w([H(r0), H(r1)], [L(r0), L(r1)]); continue; } const nose = i < 2 || i > n - 3, s = nose ? 0 : 1.3; w([H(r0), H(r1)], [s, s]); w([-s, -s], [L(r0), L(r1)]); if (s) { B.set({ c: [0.02, 0.03, 0.04], glow: GLOW.seam }); w([s, s], [-s, -s]); } }
  // the middle: a low cowl with slats behind it, and a smooth belly plate
  const hex = (sx, sz, y, dz = 0) => [[0.45, -1], [1, -0.42], [1, 0.5], [0.55, 1], [-0.55, 1], [-1, 0.5], [-1, -0.42], [-0.45, -1]].map(([x, z]) => [x * sx, y, z * sz + dz]);
  B.set({ c: TILES[1], rough: 0.36 }); B.loft([hex(80, 104, 46), hex(76, 100, 60), hex(58, 78, 70, -4), hex(44, 58, 72, -6)]); B.set({ c: TILES[2], rough: 0.5 }); B.loft([hex(74, 92, -34), hex(70, 88, -45), hex(50, 66, -52)]);
  B.set({ c: [0.012, 0.012, 0.013], rough: 0.7 }); B.at(place(0, 66, 62, 0.16)); B.block(76, 8, 40, 1); for (let i = 0; i < 5; i++) { B.set({ c: [0.10, 0.105, 0.11], rough: 0.35, metal: 0.8, stuff: WORN }); B.at(place(0, 70.5 - i * 1.3, 47 + i * 7.6, 0.75)); B.block(70, 1.6, 8, 0.5); }
  B.at(null); B.set({ c: [0.02, 0.03, 0.04], glow: GLOW.seam }); for (const s of [-1, 1]) B.quad([s * 30, 72.4, -56], [s * 32.4, 72.4, -56], [s * 40.4, 72.4, -22], [s * 38, 72.4, -22], [0, 1, 0]);
}
// one facet of the shell, c: corners (inner a, inner b, outer b, outer a). cut: which of its edges are joints between plates; light: the joint that glows
function plate(B, c, cut, up, tile, light) {
  const n = normal(c), N = n[1] * up < 0 ? n.map(v => -v) : n, W = 2.6, G = 1.0, D = 4.5, inner = w => c.map((p, i) => { const b = c[(i + 1) % 4], a = c[(i + 3) % 4]; let o = p; if (cut[(i + 3) % 4]) o = add(o, unit(sub(b, p)), w); if (cut[i]) o = add(o, unit(sub(a, p)), w); return o; }), T = inner(W), E = inner(G).map(p => add(p, N, -1.5)), F = inner(G).map(p => add(p, N, -D));
  B.set({ c: tile, rough: 0.40 }); B.quad(...T, N); for (let i = 0; i < 4; i++) { if (!cut[i]) continue; const j = (i + 1) % 4, m = unit(add([(c[i][0] + c[j][0]) / 2 - (c[(i + 2) % 4][0] + c[(i + 3) % 4][0]) / 2, 0, (c[i][2] + c[j][2]) / 2 - (c[(i + 2) % 4][2] + c[(i + 3) % 4][2]) / 2], [0, 0, 0], 0)); B.set({ c: tile.map(v => v * 1.5), rough: 0.34, stuff: WORN }); B.quad(T[i], T[j], E[j], E[i], add(N, m, 0.8)); B.set({ c: [0.01, 0.01, 0.011], rough: 0.8 }); B.quad(E[i], E[j], F[j], F[i], m); const lit = i === light; B.set(lit ? { c: [0.02, 0.03, 0.04], glow: GLOW.seam } : { c: [0.008, 0.008, 0.009], rough: 0.9 }); B.quad(F[i], F[j], add(c[j], N, -D), add(c[i], N, -D), N); }
}

// ---------------------------------------------------------------- a duct with its motor and propeller. i: 0 rear right, 1 front right, 2 rear left, 3 front left
function duct(B, i) {
  const [ax, az] = RIVAL.arms[i], x = ax * 1000, z = az * 1000, sx = Math.sign(x), sz = Math.sign(z), R = PROP + 4, O = DUCT, y = PY - 9, M = place(x, y, z), out = Math.atan2(z, x); B.at(M);
  const pts = [[R + 6, -24], [O - 4, -21], [O, -12], [O, 9], [O - 3, 19], [O - 9, 24.5], [R + 6, 23], [R + 1, 17], [R, 13], [R + 3.5, 11.5], [R + 3.5, 1.5], [R, 0], [R, -16], [R + 6, -24]], K = [0, 0, 1, 0, 2, 2, 2, 0, 3, 4, 3, 0, 0];
  B.lathe(pts, 60, k => { const s = K[k]; B.set(s === 1 ? { c: [0.024, 0.025, 0.028], rough: 0.33, stuff: WEAVE } : s === 2 ? { c: [0.070, 0.076, 0.084], rough: 0.34, stuff: WORN } : s === 3 ? { c: [0.09, 0.09, 0.09], rough: 0.4, metal: 0.8 } : s === 4 ? { c: [0.02, 0.03, 0.04], rough: 0.3, glow: GLOW.ring + i } : { c: [0.040, 0.043, 0.048], rough: 0.45 }); });
  // ribs and clamps round the outside, bolts on the lip, a cable
  for (let k = 0; k < 16; k++) { const a = k / 16 * TAU + 0.1, c = Math.cos(a), s = Math.sin(a), near = Math.cos(a - out) < -0.45; if (near) continue; B.set({ c: [0.05, 0.054, 0.06], rough: 0.4, stuff: WORN }); B.at(place(x + c * (O + 0.6), y - 1.5, z + s * (O + 0.6), 0, -a)); B.block(4, 20, k % 4 === 0 ? 16 : 5, 1.1); if (k % 4 === 0) { B.set({ c: [0.35, 0.36, 0.37], rough: 0.3, metal: 0.9, stuff: METAL }); for (const q of [-5, 5]) { B.at(place(x + c * (O + 2.6) - s * q, y - 1.5, z + s * (O + 2.6) + c * q, 0, -a, -Math.PI / 2)); B.lathe([[2.1, 0], [2.1, 0.9], [1.5, 1.5], [0, 1.5]], 8); } } }
  B.set({ c: [0.32, 0.33, 0.34], rough: 0.32, metal: 0.9, stuff: METAL }); for (let k = 0; k < 12; k++) { const a = (k + 0.5) / 12 * TAU; B.at(place(x + Math.cos(a) * (R + 10.5), y + 23.6, z + Math.sin(a) * (R + 10.5))); B.lathe([[1.7, 0], [1.6, 1], [0, 1.2]], 6); }
  // brackets that carry it, and an actuator beside them
  for (const t of [-0.36, 0.36]) { const a = out + Math.PI + t; B.set({ c: [0.075, 0.08, 0.086], rough: 0.36, metal: 0.4, stuff: WORN }); B.at(place(x + Math.cos(a) * (O + 6), y - 3, z + Math.sin(a) * (O + 6), 0, -a)); B.block(26, 17, 13, 2); } { const a = out + Math.PI; B.set({ c: [0.4, 0.41, 0.42], rough: 0.25, metal: 0.95, stuff: METAL }); B.at(place(x + Math.cos(a) * (O + 5), y + 1, z + Math.sin(a) * (O + 5), 0, -a, Math.PI / 2)); B.lathe([[3, -13], [3, 13]], 8); }
  // three vanes hold the motor
  for (let k = 0; k < 3; k++) { const a = out + (k + 0.5) / 3 * TAU, L = R - 14; B.at(place(x + Math.cos(a) * (14 + L / 2), y - 7.5, z + Math.sin(a) * (14 + L / 2), 0, -a, 0)); B.set({ c: [0.026, 0.027, 0.030], rough: 0.36, stuff: WEAVE }); const f = (u, w) => [[u, 7.5, 0], [u, 3, w], [u, -5, w * 0.8], [u, -9, 0], [u, -5, -w * 0.8], [u, 3, -w]]; B.loft([f(-L / 2, 3.4), f(L / 2 + 1, 2.2)]); }
  const hub = place(x, 0, z); B.at(hub); const Y = PY; B.set({ c: [0.05, 0.052, 0.056], rough: 0.35, metal: 0.8, stuff: METAL }); B.lathe([[0, Y - 58], [5, Y - 56], [8, Y - 46], [15.5, Y - 32], [17.5, Y - 27], [17.5, Y - 24]], 20); B.set({ c: [0.55, 0.28, 0.13], rough: 0.35, metal: 0.9, stuff: METAL }); B.lathe([[15, Y - 24], [15, Y - 19]], 20);
  B.set({ c: [0.085, 0.088, 0.094], rough: 0.26, metal: 0.9, stuff: WORN }); B.lathe([[17.8, Y - 19], [18.4, Y - 18], [18.4, Y - 7], [16.5, Y - 4], [11, Y - 3]], 24);
  // what turns: spinner and blades (the shader swings them round)
  B.set({ c: [0.20, 0.21, 0.22], rough: 0.25, metal: 0.9, stuff: METAL, rotor: i + 1 }); B.lathe([[11, Y - 3], [11, Y + 4], [9, Y + 9], [5, Y + 13], [0, Y + 14.5]], 14); B.set({ c: [0.035, 0.037, 0.041], rough: 0.3, stuff: WEAVE, rotor: i + 1 }); const dir = RIVAL.spec.dirs[i];
  for (let b = 0; b < 3; b++) { const a0 = b / 3 * TAU, S = 9, sect = k => { const r = 9 + (PROP - 9) * k, ch = (15 + 15 * Math.sin(Math.PI * Math.min(1, k * 1.1) ** 0.8)) * Math.sqrt(clamp((1.01 - k) * 9, 0.02, 1)), th = Math.min(0.75, Math.atan(150 / (TAU * r))), sw = 10 * k * k; return [0.5, 0.15, -0.5].map((s, j) => { const h = s * ch * Math.sin(th) + [0, 1.6, 0][j] * (1 - k * 0.5), w = -(s * ch * Math.cos(th) - sw * -1) * dir; return [r * Math.cos(a0) + w * Math.sin(a0), Y + h, -r * Math.sin(a0) + w * Math.cos(a0)]; }); }; for (let k = 0; k < S; k++) { const p = sect(k / S), q = sect((k + 1) / S); for (let j = 0; j < 2; j++) for (const s of [1, -1]) { const w = normal([p[j], p[j + 1], q[j + 1], q[j]]), u = w[1] * s < 0 ? w.map(v => -v) : w; B.quad(p[j], p[j + 1], q[j + 1], q[j], u); } } }
  // a short leg under the motor
  B.set({ c: [0.03, 0.031, 0.033], rough: 0.6 }); B.at(place(x, -45, z)); B.lathe([[0, -4], [4.5, -3], [5.5, 0], [4.5, 10], [0, 11]], 10);
}

// ---------------------------------------------------------------- nose, guns, bay, fins, aerials, small things
function fittings(B) {
  const [ex, ey, ez] = EYE.map(v => v * 1000), ahead = place(ex, ey, ez, -Math.PI / 2); B.at(ahead);      // its axis points forward
  B.set({ c: [0.03, 0.032, 0.036], rough: 0.4, stuff: WORN }); B.lathe([[41, -34], [41, -10], [38, -4], [34, -1.5]], 28); B.set({ c: [0.30, 0.31, 0.33], rough: 0.24, metal: 0.95, stuff: METAL }); B.lathe([[34, -1.5], [32.5, 1.5], [30, 2]], 28); B.set({ c: [0.012, 0.012, 0.014], rough: 0.7 }); B.lathe([[30, 2], [28.5, -4]], 28); for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * TAU; B.set({ c: [0.4, 0.41, 0.42], rough: 0.3, metal: 0.9, stuff: METAL }); B.at(ahead.clone().multiply(place(Math.cos(a) * 37, -3.2, Math.sin(a) * 37))); B.lathe([[1.8, 0], [1.6, 1.4], [0, 1.6]], 6); }
  B.at(ahead); B.set({ c: [0.01, 0.012, 0.016], rough: 0.05, glow: GLOW.eye, stuff: LENS }); const cap = []; for (let k = 0; k <= 9; k++) { const a = k / 9 * 1.2; cap.push([28.5 * Math.sin(1.2 - a) / Math.sin(1.2), -4 + 21 * (Math.cos(1.2 - a) - Math.cos(1.2)) / (1 - Math.cos(1.2))]); } B.lathe(cap, 32);
  for (const s of [-1, 1]) {      // a gun on each side of the chin
    const gx = PORTS[0][0] * 1000 * s, gy = PORTS[0][1] * 1000, sec = (z, w, h, d) => [[-w, h * 0.4], [-w * 0.55, h], [w * 0.55, h], [w, h * 0.4], [w, -h * 0.5], [w * 0.5, -h], [-w * 0.5, -h], [-w, -h * 0.5]].map(([a, b]) => [gx + a, gy + d + b, z]); B.at(null); B.set({ c: TILES[0], rough: 0.38 }); B.loft([sec(-290, 13, 12, 0), sec(-268, 19, 17, 1), sec(-170, 21, 19, 2), sec(-90, 12, 9, 4)]); B.set({ c: [0.11, 0.115, 0.12], rough: 0.36, metal: 0.5, stuff: WORN }); B.at(place(gx, gy + 17.5, -225)); B.block(16, 5, 64, 1); B.at(place(gx + s * 20.5, gy, -215)); B.block(3, 12, 40, 1);
    const g = place(gx, gy, -286, -Math.PI / 2); B.at(g); B.set({ c: [0.13, 0.13, 0.135], rough: 0.28, metal: 0.95, stuff: METAL }); B.lathe([[11, -2], [11, 6], [8.2, 8], [8.2, 44], [11.5, 47], [11.5, 52], [9, 53], [9, 57], [11.5, 58], [11.5, 63], [9, 64], [9, 68], [11.5, 69], [11.5, 75], [10, 76.5], [6.5, 76.5]], 18); B.set({ c: [0.02, 0.02, 0.02], rough: 0.6, glow: GLOW.gun }); B.lathe([[6.5, 76.5], [6, 66], [0, 66]], 14);
    // the fins, leaning out; a light at the foot of each, and a whip aerial
    const f = place(s * 66, 26, 214, 0, 0, -s * 0.42); B.at(f); const sh = (k, w) => { const h = 104 * k, z0 = -46 + 70 * k, z1 = 52 + 36 * k; return [[w, h, z0 + 10], [w, h, z1 - 12], [0, h, z1], [-w, h, z1 - 12], [-w, h, z0 + 10], [0, h, z0]]; }; B.set({ c: [0.026, 0.027, 0.030], rough: 0.32, stuff: WEAVE }); B.loft([sh(0, 4), sh(0.86, 2)]); B.set({ c: [0.09, 0.095, 0.1], rough: 0.36, stuff: WORN }); B.loft([sh(0.86, 2.6), sh(1, 1.6)]);
    B.at(place(s * 92, 6, 270, 0.9, 0, -s * 0.25)); B.set({ c: [0.02, 0.02, 0.02], rough: 0.6 }); B.lathe([[2.6, 0], [2.6, 14], [0.9, 18], [0.7, 150], [1.6, 151], [1.6, 157], [0, 158]], 6);
    B.at(place(s * 44, 0, rim(Math.PI - 0.13) - 6, 0, -s * 0.13)); B.set({ c: [0.012, 0.012, 0.013], rough: 0.6 }); B.block(48, 11, 16, 1.5); B.set({ c: [0.03, 0.03, 0.04], glow: GLOW.tail }); B.at(place(s * 44, 0, rim(Math.PI - 0.13) + 2.4, 0, -s * 0.13)); B.block(40, 4.6, 2, 0.6);
  }
  // the bay under the belly: two rails and their clamps; the missile hangs between them while there is one
  B.set({ c: [0.012, 0.012, 0.013], rough: 0.8 }); B.at(place(0, -47, 20)); B.block(58, 10, 236, 2); for (const s of [-1, 1]) { B.set({ c: [0.10, 0.105, 0.11], rough: 0.34, metal: 0.7, stuff: WORN }); B.at(place(s * 27, -53, 20)); B.block(5, 12, 230, 1.2); for (const z of [-62, 92]) { B.at(place(s * 21, -57, z, 0, 0, s * 0.5)); B.block(4, 13, 14, 1); } }
  // an air-data probe and a row of small ports on the back, inspection hatches with their screws
  B.at(place(0, 14, -322, -Math.PI / 2 + 0.05)); B.set({ c: [0.3, 0.31, 0.32], rough: 0.3, metal: 0.9, stuff: METAL }); for (const s of [-1, 1]) { B.at(place(s * 72, -2, -296, -Math.PI / 2, 0, 0)); B.lathe([[2.4, 0], [2.2, 10], [1.1, 12], [1, 46], [0, 47]], 8); }
  const hatch = (x, z, w, d, a) => { const r = Math.hypot(x, z), y = TOP(r), e = 4, g = r > 1 ? (TOP(r + e) - TOP(r - e)) / (2 * e) : 0, m = new THREE.Matrix4().makeBasis(...[new THREE.Vector3(z, 0, -x), new THREE.Vector3(-g * x / r, 1, -g * z / r)].map(v => v.normalize()).reduce((_, v, i, L) => [L[0].clone(), L[1].clone(), L[0].clone().cross(L[1])], [])).setPosition(x, y - 0.6, z); B.at(m.multiply(place(0, 0, 0, 0, a))); B.set({ c: [0.09, 0.095, 0.10], rough: 0.36, stuff: WORN }); B.block(w, 3.4, d, 0.9); B.set({ c: [0.4, 0.41, 0.42], rough: 0.3, metal: 0.9, stuff: METAL }); const b = B.m.clone(); for (const p of [-1, 1]) for (const q of [-1, 1]) { B.at(b.clone().multiply(place(p * (w / 2 - 4), 1.7, q * (d / 2 - 4)))); B.lathe([[1.5, 0], [1.4, 0.7], [0, 0.8]], 6); } };
  hatch(0, -190, 60, 34, 0); hatch(168, 8, 38, 54, 0); hatch(-168, 8, 38, 54, 0); hatch(0, 178, 66, 30, 0); hatch(110, 74, 22, 30, 0.2); hatch(-110, -74, 22, 30, 0.2);
  B.at(place(0, -50, -118)); B.set({ c: [0.02, 0.021, 0.024], rough: 0.12 }); B.lathe([[17, 6], [17, 0], [15, -7], [10, -12], [0, -14]].reverse(), 20);
}

// the missile: slim, a glass seeker, small wings in front, larger behind, a nozzle. About 34 cm
export function missileShape() {
  const B = new Build(), M = place(0, 0, 0, -Math.PI / 2); B.at(M); B.set({ c: [0.02, 0.022, 0.026], rough: 0.08 }); B.lathe([[13.5, 146], [11, 156], [6, 164], [0, 167]], 16); B.set({ c: [0.3, 0.31, 0.32], rough: 0.3, metal: 0.9, stuff: METAL }); B.lathe([[16, 138], [13.5, 146]], 16); B.set({ c: [0.17, 0.175, 0.18], rough: 0.42, stuff: WORN }); B.lathe([[17, 60], [17, 138], [16, 138]], 16); B.set({ c: [0.02, 0.02, 0.02], rough: 0.4, glow: 1 }); B.lathe([[17.3, 50], [17.3, 57]], 16); B.set({ c: [0.055, 0.058, 0.064], rough: 0.36, stuff: WORN }); B.lathe([[17, -150], [17, 50]], 16); B.set({ c: [0.25, 0.2, 0.16], rough: 0.35, metal: 0.9, stuff: METAL }); B.lathe([[12, -156], [13.5, -166], [15.5, -164], [17, -150]], 16); B.set({ c: [0.05, 0.04, 0.03], rough: 0.5, glow: 2 }); B.lathe([[0, -152], [11.5, -152], [13.5, -166]], 16);
  for (let k = 0; k < 4; k++) { const a = (k + 0.5) / 4 * TAU; for (const [y0, y1, w, r] of [[-148, -92, 26, 17], [84, 108, 13, 17]]) { const s = (u, t) => [[r + u * w, y0 + u * 8, 0], [r + u * w, y0 + u * 8 + 6, t], [r + u * w, y1 - u * 26, t], [r + u * w, y1 - u * 22, 0], [r + u * w, y1 - u * 26, -t], [r + u * w, y0 + u * 8 + 6, -t]]; B.at(M.clone().multiply(place(0, 0, 0, 0, a))); B.set({ c: [0.045, 0.047, 0.052], rough: 0.36, stuff: WORN }); B.loft([s(-0.15, 1.4), s(1, 0.7)]); } }
  return B.done();
}
// what it breaks into: a bent piece of shell, and a piece of a ring
export function shardShapes() {
  const A = new Build(); A.set({ c: TILES[1], rough: 0.4, stuff: WORN }); const o = (y, k) => [[-46, -30], [-8, -44], [40, -22], [52, 14], [10, 38], [-38, 26]].map(([x, z]) => [x * k, y - (x * x + z * z) * 0.004, z * k]); A.loft([o(0, 0.96), o(2, 1), o(6, 0.94)]); A.set({ c: [0.02, 0.021, 0.022], rough: 0.7, stuff: WEAVE }); A.at(place(8, -6, 2, 0, 0.5)); A.block(50, 5, 14, 1.5);
  const D = new Build(), R = PROP + 4, pts = [[R + 6, -24], [DUCT, -12], [DUCT, 9], [DUCT - 9, 24.5], [R + 1, 17], [R, -16], [R + 6, -24]]; D.at(place(-DUCT + 8, 0, 0)); D.lathe(pts, 9, k => { D.set(k === 1 ? { c: [0.024, 0.025, 0.028], rough: 0.34, stuff: WEAVE } : { c: [0.06, 0.065, 0.07], rough: 0.4, stuff: WORN }); }, -0.62, 0.55); return [A.done(), D.done()];
}

// ---------------------------------------------------------------- the skin: weave, wear, soot, the lights
const SKIN = {
  vhead: 'in vec4 aPart; in float aRotor; uniform float uSpin[4]; out vec3 vOb, vOn; flat out vec4 vPart;\n#ifdef MANY\n in vec4 aOwn; flat out vec4 vOwn;\n#endif',
  vshape: `#ifdef SPINS\n if (aRotor > .5) { int i = int(aRotor) - 1; vec2 c = vec2(i < 2 ? ${(ARM / 1000).toFixed(4)} : ${(-ARM / 1000).toFixed(4)}, (i & 1) == 0 ? ${(ARM / 1000).toFixed(4)} : ${(-ARM / 1000).toFixed(4)}); float a = uSpin[i], s = sin(a), k = cos(a); if (a < -50.) p.xyz = vec3(c.x, 0., c.y); else { vec2 q = p.xz - c; p.xz = c + vec2(q.x * k + q.y * s, q.y * k - q.x * s); n.xz = vec2(n.x * k + n.z * s, n.z * k - n.x * s); } }\n#endif`,
  vbody: 'vOb = position; vOn = normal; vPart = aPart;\n#ifdef MANY\n vOwn = aOwn;\n#endif',
  head: `in vec3 vOb, vOn; flat in vec4 vPart; uniform sampler2D tNoise; uniform vec4 uLit[9], uHurt;      // uLit: colour of each light, w: how far the eye has swollen      uHurt: soot, glowing cracks, time
#ifdef MANY
 flat in vec4 vOwn;      // a missile or a piece: which side's light, how hard the motor burns, soot
#endif
  float fbm(vec3 p) { vec3 w = abs(vOn); return texture(tNoise, p.xz * 1.3 + p.y * .7).r * w.y + texture(tNoise, p.xy * 1.3 + p.z * .5).r * w.z + texture(tNoise, p.zy * 1.3 + p.x * .5).r * w.x; }`,
  body: `
  r = vPart.x; m = vPart.y; float stuff = vPart.w, L = vPart.z, soot = uHurt.x, near = smoothstep(9., 2., d); vec3 ob = vOb; g = vec3(0.);
  #ifdef MANY
    soot = vOwn.z; ob += vOwn.w;
  #endif
  float n1 = fbm(ob * 2.3), n2 = fbm(ob * 11. + 3.), n3 = fbm(ob * vec3(3., 60., 3.) + 1.);
  if (stuff < .5 || stuff > 2.5 && stuff < 3.5) {      // ceramic: slightly mottled, streaked by rain, its edges rubbed down to bright metal
    a.rgb *= .72 + .55 * n1; r = clamp(r + (n2 - .5) * .22 + (n1 - .5) * .16, .16, .9); float dirt = smoothstep(.55, .95, n1 * .6 + n3 * .5) * (1. - .4 * n.y); a.rgb = mix(a.rgb, vec3(.040, .036, .026), dirt * .55); r = mix(r, .8, dirt * .5);
    if (stuff > 2.5) { float bare = smoothstep(.50, .66, n2 * .75 + n1 * .35); a.rgb = mix(a.rgb, vec3(.34, .35, .36), bare * .8); m = mix(m, .85, bare); r = mix(r, .32, bare); }
    n = normalize(n + (vec3(n2, fract(n1 * 7.), n1) - .5) * .05 * near);
  } else if (stuff < 1.5) {      // carbon: a twill of 3 mm strands, each leaning its own way, so it shimmers as it turns
    vec3 w = abs(vOn); vec2 q = (w.y > w.x && w.y > w.z ? ob.xz : w.x > w.z ? ob.zy : ob.xy) / .0032; vec2 i = floor(q), u = fract(q) - .5; bool warp = mod(i.x + i.y, 4.) < 2.; float e = smoothstep(1.1, .35, max(fwidth(q.x), fwidth(q.y))); a.rgb *= mix(1., warp ? 1.35 : .7, e); vec3 tx = normalize(cross(n, abs(n.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.))), ty = cross(n, tx); n = normalize(n + (tx * (warp ? u.x : .1) + ty * (warp ? .1 : u.y)) * .55 * e); r = mix(r, .24, .5 * e);
  } else if (stuff < 2.5) { r = clamp(r + (n2 - .5) * .25, .12, .8); a.rgb *= .75 + .5 * n1; }
  // soot, thickest where it was hit, and cracks that still glow
  if (soot > .01) { float s = smoothstep(1.05 - soot, 1.35 - soot, n1 * .8 + n2 * .35 + .12); a.rgb = mix(a.rgb, vec3(.012, .011, .010), s * .92); r = mix(r, .92, s); m *= 1. - s; float crack = smoothstep(.035, .0, abs(n1 - .5)) * s * step(.3, n2); g += vec3(1., .22, .03) * crack * uHurt.y * 9.; }
  if (L > .5) {
  #ifdef MANY
    vec3 own = mix(vec3(1., .42, .08), vec3(.10, .62, 1.), vOwn.x); g += L < 1.5 ? own * 5. : (own * 22. + 20.) * vOwn.y;
  #else
    vec4 l = uLit[int(L + .5)];
    if (stuff > 3.5) {      // the eye: a slit iris behind glass that opens as it charges
      vec2 q = (vOb.xy - vec2(${EYE[0].toFixed(4)}, ${EYE[1].toFixed(4)})) / .0285; float R = length(q), an = atan(q.y, q.x), c = l.w, rays = .75 + .25 * sin(an * 24. + n2 * 6.); g += l.rgb * (smoothstep(.34 + .5 * c, .08 + .42 * c, R) * (2.2 + 9. * c) + exp(-pow((R - .62) / .10, 2.)) * .55 * rays + exp(-pow((R - .86) / .03, 2.)) * .8 * step(.3, fract(an * 1.9099 + .15)) + .05); }
    else if (L < 4.5) { float an = atan(vOb.z - sign(vOb.z) * ${(ARM / 1000).toFixed(4)}, vOb.x - sign(vOb.x) * ${(ARM / 1000).toFixed(4)}), run = texture(tNoise, vec2(an * .32 + uHurt.z * 1.7 * sign(vOb.x * vOb.z), uHurt.z * .23)).r; g += l.rgb * (.45 + 1.1 * run * run) * (.55 + .45 * smoothstep(.0055, .001, abs(vOb.y - ${((PY - 9 + 6.5) / 1000).toFixed(4)}))); }      // plasma: it runs round the channel
    else g += l.rgb * (.8 + .4 * n1);
  #endif
  }`
};
const DISC = { vhead: 'in float aRotor; flat out float vK; uniform vec4 uFast;', vbody: 'vK = uFast[int(aRotor) - 1];', head: 'flat in float vK;',
  body: 'vec2 q = vUV2 * 2. - 1.; float R = length(q); if (R > 1. || vK < .01) discard; float an = atan(q.y, q.x); a = vec4(vec3(.05, .055, .062), (mix(.34, .15, smoothstep(.1, .9, R)) * (1. + .30 * cos(an * 3.)) + .22 * exp(-pow((R - .965) / .018, 2.))) * smoothstep(1., .985, R) * smoothstep(.08, .12, R) * vK);' };

export class Rival {
  constructor(stage) {
    const own = stage.material && stage.sparks, B = new Build(); shell(B); for (let i = 0; i < 4; i++) duct(B, i); fittings(B); const g = B.done(); this.tris = B.P.length / 9; this.root = new THREE.Group(); this.root.visible = false; this.root.userData.shadow = 0.34; this.stage = stage;
    this.U = { uSpin: { value: [0, 0, 0, 0] }, uLit: { value: Array.from({ length: 9 }, () => new THREE.Vector4()) }, uHurt: { value: new THREE.Vector4() } }; this.F = { uFast: { value: new THREE.Vector4() } }; this.angle = [0, 1, 2, 3]; this.level = [1, 1, 1, 1]; this.flick = [0, 0, 0, 0]; this.t = 0; this.soot = 0; this.hot = 0; this.guns = 0;
    const skin = (many, o) => own ? stage.material({ vertexColors: true, ...o, glsl: { ...SKIN, vhead: (many ? '#define MANY\n' : '#define SPINS\n') + SKIN.vhead, head: (many ? '#define MANY\n' : '') + SKIN.head }, uniforms: this.U }) : (stage.material ? stage.material({ color: 0x30343a }) : new THREE.MeshBasicMaterial({ color: 0x30343a }));
    const add = (geo, mat, to) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.castShadow = true; to.add(m); return m; }; this.skin = skin(false, { moves: true }); add(g, this.skin, this.root);
    const d = new THREE.BufferGeometry(), p = [], u = [], r = [], S = PROP / 1000, y = PY / 1000; for (let i = 0; i < 4; i++) for (const [a, b] of [[-1, -1], [1, 1], [1, -1], [-1, -1], [-1, 1], [1, 1]]) { p.push(RIVAL.arms[i][0] + a * S, y, RIVAL.arms[i][1] + b * S); u.push(a * 0.5 + 0.5, b * 0.5 + 0.5); r.push(i + 1); } const n = []; for (let i = 0; i < 24; i++) n.push(0, 1, 0); d.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); d.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); d.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); d.setAttribute('aRotor', new THREE.Float32BufferAttribute(r, 1));
    if (own) { const m = add(d, stage.material({ transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.35, moves: true, glsl: DISC, uniforms: this.F }), this.root); m.renderOrder = 6; }
    // missiles in the air and pieces of wreckage: a few of each at most, one draw for each kind
    const many = (geo, k) => { const own4 = new THREE.InstancedBufferAttribute(new Float32Array(k * 4), 4); own4.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aOwn', own4); const m = new THREE.InstancedMesh(geo, this.many, k); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.own = own4.array; m.ownA = own4; stage.scene.add(m); return m; }; this.many = skin(true, {}); this.missiles = many(missileShape(), 8); this.shards = shardShapes().map(s => many(s, 12)); stage.scene.add(this.root);
    this.hung = add(missileShape(), null, this.root); const o1 = new THREE.InstancedBufferAttribute(new Float32Array([1, 0, 0, 0]), 4); this.hung.geometry.setAttribute('aOwn', o1); this.hung.material = skin(true, { moves: true }); this.hung.position.set(...BELLY);
  }
  // f: its fighter; dt: seconds of the fight; dist: metres from the eye
  update(dt, f, dist) {
    const P = f.flight.pose, R = this.root, w = f.quad.mw, U = this.U, L = U.uLit.value, full = f.quad.d.hoverW, dead = f.out; this.t += dt; R.position.set(P.p[0], P.p[1], P.p[2]); R.quaternion.set(P.q[0], P.q[1], P.q[2], P.q[3]); R.updateMatrixWorld(); if (this.stage.mover) this.stage.mover.now.copy(R.matrixWorld);
    this.soot += (clamp(1 - f.hull / 100, 0, 1) * 0.85 - this.soot) * (f.hull > 99 ? 1 : 1 - Math.exp(-dt * 6)); this.hot = Math.max(0, this.hot - dt * 0.7); U.uHurt.value.set(this.soot, Math.min(1, this.hot + (dead ? 0.8 : 0)), this.t % 100, 0); this.guns = f.firing ? 1 : Math.max(0, this.guns - dt * 1.6);
    const far = 1 + 1.5 * clamp((dist - 6) / 24, 0, 1), set = (i, k, q) => L[i].set(COLD[0] * k + q, COLD[1] * k + q, COLD[2] * k + q, L[i].w);      // farther off the mist and the few pixels eat its lights: they are turned up a little
    for (let i = 0; i < 4; i++) {
      const v = w[i], h = f.parts.prop[i], fast = clamp((v - 90) / 120, 0, 1); this.angle[i] = (this.angle[i] + v * dt * RIVAL.spec.dirs[i]) % TAU; U.uSpin.value[i] = fast > 0.6 ? -99 : this.angle[i]; this.F.uFast.value.setComponent(i, fast * (h > 0 ? 1 : 0.35));
      // a chipped propeller: its ring stutters, a broken one: a last flicker, then dark
      if ((this.flick[i] -= dt) <= 0) { this.flick[i] = 0.03 + Math.random() * (h > 0.7 ? 0.5 : 0.14); this.level[i] = h > 0.95 ? 1 : h > 0 ? (Math.random() < 0.25 + 0.6 * h ? 0.55 + 0.45 * h : 0.08) : Math.random() < 0.10 ? 0.5 : 0; } const k = (dead ? this.level[i] * 0.3 : this.level[i]) * clamp(v / full, 0, 1.9); set(i + 1, 3.6 * k * far, 0.5 * k);
    }
    const c = dead ? 0 : f.charge, blink = dead ? (Math.random() < 0.3 ? 0.5 : 0.05) : 1; L[5].w = c; set(5, (3.4 + 5 * c) * blink * far, (0.35 + 5 * c * c) * blink); const s = f.guard > 0 && !dead ? 1.8 + 1.2 * Math.sin(this.t * 14) : dead ? 0.15 : 1; set(6, 2.1 * s * far, 0.12 * s); L[7].set(3 * this.guns, 1.1 * this.guns, 0.5 * this.guns, 0); set(8, (dead ? 0.1 : 2.6) * far, 0.2); this.hung.visible = f.missiles > 0 && !dead;
    this.shine = (this.level[0] + this.level[1] + this.level[2] + this.level[3]) * 0.25 * (dead ? 0.2 : 1);
  }
  hit() { this.hot = Math.min(1, this.hot + 0.35); }
}
