// Canopy — js/grow/vines.js: the lianas that belong to no window: hanging straight down, slung from limb to limb, winding up trunks, climbing from the ground to the crowns. They leave the routes free.
import { rng, lerp, unit, TAU } from './num.js';

export function growVines(seed, { land, skin, grove, keep, trees, name = 'vines' }, density = 1) {
  const r = rng(seed, name), h = land.height, A = grove.anchors.filter(a => a[1] - h(a[0], a[2]) > 5), hang = [], n3 = land.nz.n3; if (!A.length) return hang;
  const grid = new Map(), key = (x, z) => Math.floor(x / 6) * 1e6 + Math.floor(z / 6); for (const a of A) { const k = key(a[0], a[2]); (grid.get(k) || grid.set(k, []).get(k)).push(a); }
  const vine = (M, o) => { const q = M[0][3]; for (let i = 1; i < M.length; i++) for (const t of [0.25, 0.5, 0.75]) if (keep.d(lerp(M[i - 1][0], M[i][0], t), lerp(M[i - 1][1], M[i][1], t), lerp(M[i - 1][2], M[i][2], t)) < q + 0.12) return null; return skin.tube(M, { sides: q > 0.036 ? 6 : q > 0.023 ? 5 : q > 0.016 ? 4 : 3, surf: 2, knob: q > 0.025 ? 0.12 : 0, twist: 0.8, solid: q > 0.0125 ? 'hard' : null, swayMid: 1, what: 'vines', step: () => q > 0.03 ? 0.65 : q > 0.016 ? 0.95 : 1.2, ...o }); };
  // straight down, a little wavy; stops short of a route, or ends in the air with a crook, or reaches the ground
  const hangs = Math.round(300 * density); for (let i = 0; i < hangs; i++) {
    const a = r.pick(A), g = h(a[0], a[2]), q = r.in(0.008, 0.024), M = [], f = r() * 99, full = r() < 0.45, L = full ? a[1] - g + 0.4 : (a[1] - g) * r.in(0.25, 0.85), k = r() < 0.3 ? 2 : 1;
    for (let j = 0; j < k; j++) { M.length = 0; const ox = j * r.in(-0.4, 0.4), oz = j * r.in(-0.4, 0.4); let ok = true; for (let s = 0; s <= L; s += 0.9) { const u = s / L, w = Math.sin(Math.PI * Math.min(1, u * 1.2)) * 0.5, x = a[0] + ox * u + n3(s * 0.16, f, j) * w, z = a[2] + oz * u + n3(s * 0.16, f, j + 9) * w, y = a[1] - s; if (keep.d(x, y, z) < 0.45) { ok = false; break; } M.push([x, y, z, q * (1 - 0.3 * u)]); }
      if (M.length < 4) continue; if (!ok || !full) { const e = M[M.length - 1], b = r() * TAU, c = r.in(0.1, 0.25); M.push([e[0] + Math.cos(b) * c, e[1] - 0.25, e[2] + Math.sin(b) * c, q * 0.6], [e[0] + Math.cos(b) * c * 2.2, e[1] - 0.12, e[2] + Math.sin(b) * c * 2.2, q * 0.4]); if (e[1] - h(e[0], e[2]) > 2.5) hang.push([e[0], e[1] + 0.5, e[2], 0.4]); } vine(M, { sway1: 0.55 }); if (r() < 0.3) { const m = M[M.length >> 1]; hang.push([m[0], m[1], m[2], 0.3]); } }
  }
  // slung from one limb to another
  const slung = Math.round(190 * density); for (let i = 0, done = 0; i < slung * 4 && done < slung; i++) {
    const a = r.pick(A), c = grid.get(key(a[0] + r.in(-9, 9), a[2] + r.in(-9, 9))); if (!c) continue; const b = r.pick(c), D = Math.hypot(a[0] - b[0], a[2] - b[2]); if (D < 2.5 || D > 12 || Math.abs(a[1] - b[1]) > 7) continue; const low = Math.min(a[1], b[1]) - Math.max(h(a[0], a[2]), h(b[0], b[2])), sag = Math.min(low - 1.2, D * r.in(0.15, 0.9)); if (sag < 0.3) continue;
    const q = Math.pow(r(), 2) * 0.045 + 0.011, n = Math.ceil((D + sag) / 1.0), M = [], f = r() * 99, sk = r.in(-0.25, 0.25); let ok = true; for (let j = 0; j <= n && ok; j++) { const t = j / n, s = t + sk * t * (1 - t), w = Math.sin(Math.PI * t) * 0.35, p = [lerp(a[0], b[0], t) + n3(j * 0.22, f, 0) * w, lerp(a[1], b[1], t) - sag * 4 * s * (1 - s), lerp(a[2], b[2], t) + n3(j * 0.22, f, 9) * w, q]; if (keep.d(p[0], p[1], p[2]) < q + 0.35 || p[1] < h(p[0], p[2]) + 0.4) ok = false; M.push(p); }
    if (!ok) continue; vine(M, { sway1: 0.35 }); done++; if (r() < 0.6) { const m = M[Math.floor(n * r.in(0.25, 0.75))]; hang.push([m[0], m[1], m[2], 0.7]); }
  }
  // winding up a trunk, then off to a limb or hanging free
  const T = trees.filter(t => t.near && !t.fork && !t.conifer && (t.kind === 'giant' || (t.kind === 'mid' && t.R > 0.12))); for (let i = 0, n = Math.round(95 * density); i < n; i++) {
    const t = r.pick(T); if (t.fig && r() < 0.7) continue; const q = r.in(0.012, 0.05), y0 = t.fig ? t.fig.H : (t.kind === 'giant' ? Math.max(0, ...t.finList.map(f => f.H)) * r.in(0.6, 1.05) : 0), y1 = Math.min(t.top - 1, y0 + r.in(5, 17)), M = [], turn = r.sign() * TAU / r.in(5, 22); let a = r() * TAU, ok = true;
    for (let y = y0; y <= y1; y += 0.5) { a += turn * 0.5 * (0.6 + 0.8 * Math.sin(y * 0.6 + i)); const c = t.axis(y), R = t.surf(y, a) + q * 0.5, x = c[0] + Math.cos(a) * R, z = c[1] + Math.sin(a) * R; if (keep.d(x, t.y0 + y, z) < q + 0.1) { ok = false; break; } M.push([x, t.y0 + y, z, q * lerp(1.1, 0.7, (y - y0) / (y1 - y0))]); }
    if (M.length < 6 || (!ok && M.length < 10)) continue; const s = M[0]; if (y0 > 0.5 && !t.fig) { const c = t.axis(0), d = unit(s[0] - c[0], 0, s[2] - c[1]), L = t.R * 1.6 + y0 * 0.28, x = c[0] + d[0] * L, z = c[1] + d[2] * L; if (keep.d((x + s[0]) / 2, (h(x, z) + s[1]) / 2, (z + s[2]) / 2) < 0.4 || keep.d(x, h(x, z) + 0.4, z) < 0.4) continue; M.unshift([x, h(x, z) - 0.2, z, q * 1.3], [lerp(x, s[0], 0.35) + d[0] * 0.2, lerp(h(x, z), s[1], 0.4), lerp(z, s[2], 0.35) + d[2] * 0.2, q * 1.2]); }
    vine(M, { step: () => 0.55, sway1: 0, epi: 0.5 });
  }
  // from the ground up into the crowns: the old, thick ones
  for (let i = 0, done = 0, n = Math.round(60 * density); i < n * 6 && done < n; i++) {
    const b = r.pick(A), a = r() * TAU, D = r.in(1.2, 5), x = b[0] + Math.cos(a) * D, z = b[2] + Math.sin(a) * D, g = h(x, z), H = b[1] - g; if (H < 7) continue; const q = r.in(0.022, 0.062), M = [], f = r() * 99, m = Math.ceil(H / 1.1), loop = r() < 0.35 ? r.in(0.6, 1.6) : 0; let ok = true;
    for (let j = 0; j <= m && ok; j++) { const t = j / m, w = Math.sin(Math.PI * Math.min(1, t * 1.1)), e = 1 - (1 - t) * (1 - t); const p = [lerp(x, b[0], e) + n3(j * 0.21, f, 0) * w * 1.1 + loop * Math.sin(t * 9) * w * 0.4, lerp(g - 0.25, b[1], t), lerp(z, b[2], e) + n3(j * 0.21, f, 9) * w * 1.1 + loop * Math.cos(t * 9) * w * 0.4, q * lerp(1.25, 0.8, t)]; if (keep.d(p[0], p[1], p[2]) < q + 0.35) ok = false; M.push(p); } if (!ok) continue; vine(M, { sway1: 0.05 }); done++;
  }
  return hang;
}

// across a gorge: lianas from wall to wall, some with a thinner one beside them, and tufts that hang over the edges. C: the country, k: the piece. Returns where more may hang: [x, y, z, how likely]
export function growSlings(seed, { skin, keep, C, k, L }) {
  const r = rng(seed, 'slings:' + k), h = C.height, hang = [], wall = (z, y, s) => { const m = C.at(z)[0]; for (let d = 3; d < 24; d += 0.25) if (h(m + s * d, z) > y) return m + s * d; return null; };
  for (let i = 0; i < 11; i++) {
    const z = -(k + r()) * L, G = C.mood(z).gorge; if (G < 9) continue; const y0 = r.in(4.5, G * 0.93), y1 = Math.min(G * 0.95, Math.max(4, y0 + r.in(-4, 4))), za = z + r.in(-3, 3), zb = z + r.in(-3, 3), a = wall(za, y0, -1), b = wall(zb, y1, 1); if (a === null || b === null) continue; const D = b - a, sag = D * r.in(0.04, 0.24);
    for (let two = r() < 0.45 ? 2 : 1; two > 0; two--) { const q = (0.014 + 0.05 * r() * r()) * (two > 1 ? 0.5 : 1), f = r() * 99, n = Math.ceil(D / 0.9), M = [], low = sag * (two > 1 ? r.in(1.1, 1.5) : 1); let ok = true; for (let j = 0; j <= n && ok; j++) { const t = j / n, w = Math.sin(Math.PI * t) * 0.4, p = [lerp(a - 0.35, b + 0.35, t), lerp(y0, y1, t) - low * 4 * t * (1 - t) + skin.nz.n3(j * 0.22, f, 0) * w * 0.5, lerp(za, zb, t) + skin.nz.n3(j * 0.22, f, 9) * w, q]; if (keep.d(p[0], p[1], p[2]) < q + 0.35) ok = false; M.push(p); }
      if (!ok) continue; skin.tube(M, { sides: q > 0.036 ? 6 : 5, surf: 2, knob: 0.12, twist: 0.8, solid: q > 0.0125 ? 'hard' : null, swayMid: 1, sway1: 0.3, epi: 1.5, what: 'vines', step: () => 0.8 }); for (let j = 2; j < n - 1; j++) if (r() < 0.35) hang.push([M[j][0], M[j][1], M[j][2], 0.8]); }
  }
  for (let i = 0; i < 90; i++) { const z = -(k + r()) * L, G = C.mood(z).gorge; if (G < 5) continue; const s = r.sign(), y = r.in(0.3, 0.98) * G, x = wall(z, y, s); if (x !== null) hang.push([x - s * 0.3, y, z, 1]); }
  return hang;
}
