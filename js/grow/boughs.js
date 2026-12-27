// Canopy — js/grow/boughs.js: what makes a gap look grown and not drawn. Real limbs (limbs.js, taken from TreeGen's trees) set down whole beside an opening, lines that crook the way those limbs do, and a way to choose:
// several formations are tried in numbers only, and the one that frames its opening best, and least like the others, is grown.
// Everything here is in a window's own frame: p from the far side towards the tree it hangs on, q up, d along the way through; a line is points [p, q, d, radius].
import { sat, lerp, hyp, resample, TAU } from './num.js';
import { LIMBS, N, NB } from './limbs.js';

const point = (a, i, o = 0) => [a[o + i * 4] / 1000, a[o + i * 4 + 1] / 1000, a[o + i * 4 + 2] / 1000, a[o + i * 4 + 3] / 1000];
// how each limb leaves the smooth curve nearest to it (a parabola through its ends): its crooks alone, for lines that have to go somewhere of their own
const CROOKS = LIMBS.map(L => {
  const P = Array.from({ length: N }, (_, i) => point(L.line, i)), a = P[0], b = P[N - 1], out = [[], [], []];
  for (let k = 0; k < 3; k++) { let s = 0, w = 0; const y = P.map((p, i) => p[k] - lerp(a[k], b[k], i / (N - 1))); y.forEach((v, i) => { const t = i / (N - 1), h = 4 * t * (1 - t); s += v * h; w += h * h; }); y.forEach((v, i) => { const t = i / (N - 1); out[k].push(v - s / w * 4 * t * (1 - t)); }); }
  return out;
});
const read = (l, t) => { const x = sat(t) * (N - 1), i = Math.min(N - 2, x | 0); return lerp(l[i], l[i + 1], x - i); };

// the same corners with straight runs between them: wood that thick grows straight on until something turns it
export const stiff = (pts, k = 0.24) => pts.flatMap((p, i) => { const q = pts[i + 1]; return q ? [p, p.map((v, j) => lerp(v, q[j], k)), p.map((v, j) => lerp(v, q[j], 1 - k))] : [p]; });

// a line through pts, with the crooks of one real limb laid over it. gain: 1 as in life
export function crooked(r, pts, gain = 1, step = 0.3) {
  const M = resample(pts.map(p => p.slice()), () => step), n = M.length, C = CROOKS[r.int(0, CROOKS.length - 1)], s1 = r.sign() * gain, s2 = r.sign() * gain, back = r() < 0.5; let L = 0; for (let i = 1; i < n; i++) L += hyp(M[i][0] - M[i - 1][0], M[i][1] - M[i - 1][1], M[i][2] - M[i - 1][2]); L = Math.min(L, 7);
  return M.map((q, i) => { const a = M[Math.max(0, i - 2)], b = M[Math.min(n - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = (b[0] - a[0]) / l, y = (b[1] - a[1]) / l, t = i / (n - 1), u = back ? 1 - t : t, g = L * Math.min(1, i / 2, (n - 1 - i) / 2), e = (read(C[1], u) + 0.6 * read(C[0], u)) * s1 * g, f = read(C[2], u) * s2 * g; return [q[0] - y * e, q[1] + x * e, q[2] + f, q[3]]; });
}

// how hard a line turns at its worst: its thickness over the radius of the bend. From 1 on the wood is bent tighter than it is thick, and its bark folds into itself
export function hard(M) {
  let w = 0; for (let i = 1; i < M.length - 1; i++) { const a = M[i - 1], b = M[i], c = M[i + 1], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - b[0], c[1] - b[1], c[2] - b[2]], l = hyp(...u), m = hyp(...v); if (l * m < 1e-6) continue; w = Math.max(w, b[3] * 2 * Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (l * m)))) / (l + m)); } return w;
}

// Keep a line out of the opening without wrapping it round the rim: where it is in the way it is moved aside with a good stretch of itself to both sides, so it stays as straight or as crooked as it was. first: so many points at its root stay
export function aside(W, M, pad = 0.07, first = 1, last = 0) {
  const n = M.length, at = [0]; for (let i = 1; i < n; i++) at.push(at[i - 1] + hyp(M[i][0] - M[i - 1][0], M[i][1] - M[i - 1][1], M[i][2] - M[i - 1][2])); let moved = 0;
  const lack = q => { const A = W.a + q[3] * 1.12 + pad, B = W.b + q[3] * 1.12 + pad, e = Math.hypot(q[0] / A, q[1] / B); return e >= 1 || Math.abs(q[2]) > 4.3 ? null : [q[0] * (1 / Math.max(e, 0.05) - 1), q[1] * (1 / Math.max(e, 0.05) - 1)]; };
  for (let k = 0; k < 16; k++) { let w = null, wi = 0, wd = 0.004; for (let i = first; i < n - last; i++) { const v = lack(M[i]); if (v) { const d = Math.hypot(v[0], v[1]); if (d > wd) { wd = d; w = v; wi = i; } } } if (!w) break; moved += wd; const wide = 0.45 + 0.9 * wd; for (let i = first; i < n - last; i++) { const g = Math.exp(-(((at[i] - at[wi]) / wide) ** 2)); M[i][0] += w[0] * g * 1.02; M[i][1] += w[1] * g * 1.02; } }
  for (let i = first; i < n - last; i++) { const v = lack(M[i]); if (v) { M[i][0] += v[0]; M[i][1] += v[1]; } } return moved;
}

// A real limb with its side branches, set down at `at` and growing towards -p (or +p: dir 1). size: its length in metres, q: its thickness at the root, yaw: how far it turns along the way through, pitch: how far it is tipped up
export function limb(r, at, { size, q, yaw = 0, pitch = 0, dir = -1, pick = r.int(0, LIMBS.length - 1) }) {
  const L = LIMBS[pick], z = r.sign(), cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), thick = point(L.line, 1)[3], own = (v, w) => { const x = v[0] * cp - v[1] * sp, y = v[0] * sp + v[1] * cp, s = v[2] * z; return [at[0] + dir * size * (x * cy - s * sy), at[1] + size * y, at[2] + size * (x * sy + s * cy), w]; };
  const line = Array.from({ length: N }, (_, i) => { const v = point(L.line, i); return own(v, q * Math.max(0.24, Math.min(1.05, (v[3] / thick) ** 0.7))); });
  const kids = L.kids.map(k => { const root = line[Math.round(k[0] / 1000 * (N - 1))][3], q0 = Math.min(root * 0.74, Math.max(0.018, q * k[4 + 0] / 1000 / thick * 1.15)); return { t: k[0] / 1000, line: Array.from({ length: NB }, (_, i) => { const v = point(k, i, 1); return own(v, q0 * (1 - 0.72 * i / (NB - 1))); }) }; });
  return { line, kids };
}
// the same limb after its main line was moved aside: finer, its side branches carried along, and each of these cut short where it would reach into the opening (broken: it ends in a stub)
export function settle(W, B, free, pad = 0.07, first = 2) {
  const M = resample(B.line, () => 0.3), was = M.map(q => q.slice()), n = M.length, moved = aside(W, M, pad, first), kids = [];
  for (const k of B.kids) {
    let i = 0, bd = 1e9; const e = k.line[0]; was.forEach((q, j) => { const d = hyp(q[0] - e[0], q[1] - e[1], q[2] - e[2]); if (d < bd) { bd = d; i = j; } }); if (i < 2 || i > n - 2) continue; const s = [0, 1, 2].map(j => M[i][j] - e[j]), K = resample(k.line.map(q => [q[0] + s[0], q[1] + s[1], q[2] + s[2], q[3]]), () => 0.25); K[0] = [M[i][0], M[i][1], M[i][2], K[0][3]];
    let m = 1; for (; m < K.length; m++) { const q = K[m], A = W.a + q[3] + pad, C = W.b + q[3] + pad; if (Math.hypot(q[0] / A, q[1] / C) < 1 && Math.abs(q[2]) < 4.3 || m > 1 && !free(q)) break; } if (m < 3) continue; kids.push({ i, line: K.slice(0, m), broken: m < K.length });
  }
  return { line: M, kids, moved };
}

const RAYS = 24;
// how an opening looks from the front: for each of 24 directions how far it is to the nearest wood, 9 where there is none
export function outline(lines, posts = []) {
  const o = new Array(RAYS).fill(9), dot = (p, q, w) => { const l = Math.hypot(p, q), e = l - w; if (e <= 0.02) { o.fill(0.02); return; } const a = Math.atan2(q, p) / TAU * RAYS, h = Math.asin(Math.min(1, w / l)) / TAU * RAYS + 0.35; for (let i = Math.ceil(a - h); i <= a + h; i++) { const k = ((i % RAYS) + RAYS) % RAYS; if (e < o[k]) o[k] = e; } };
  for (const l of lines) for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i]; if (b[3] < 0.015) continue;          // (a thread is no frame)
    for (let t = 0; t < 1; t += 0.34) { const d = lerp(a[2], b[2], t); if (Math.abs(d) < 1) dot(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[3], b[3], t)); } }
  for (const [p, w] of posts) for (let q = -4; q <= 4; q += 0.12) dot(p, q, w); return o;
}
// how good that is: framed most of the way round, close by, uneven, and unlike the ones in `seen`
export function rate(W, o, seen) {
  const far = Math.max(W.a, W.b) * 1.5 + 0.7; let ring = 0, sum = 0, s2 = 0; const e = o.map((v, i) => { const a = i / RAYS * TAU, l = 1 / Math.hypot(Math.cos(a) / W.a, Math.sin(a) / W.b); if (v < far) ring++; const g = Math.min(v, far) / l; sum += g; s2 += g * g; return Math.min(v, far) / Math.max(W.a, W.b); }); const m = sum / RAYS, un = Math.sqrt(Math.max(0, s2 / RAYS - m * m)); ring /= RAYS;
  let like = 1; for (const s of seen) { let d = 0, f = 0; for (let i = 0; i < RAYS; i++) { d += (s[i] - e[i]) ** 2; f += (s[(RAYS * 1.5 - i) % RAYS] - e[i]) ** 2; } like = Math.min(like, Math.sqrt(Math.min(d, f) / RAYS)); }          // (its mirror picture counts as the same)
  const q = RAYS / 4, spare = Math.min(o[0] + o[2 * q], o[q] + o[3 * q], 9) - 2 * Math.min(W.a, W.b);          // how many metres wider it is than planned, across its narrower way
  return { score: 5 * Math.min(ring, 0.9) + 1.5 * Math.min(un, 0.42) + 1.6 * Math.min(like, 0.5) - 0.9 * Math.max(0, m - 1.45), ring, e, spare };
}
