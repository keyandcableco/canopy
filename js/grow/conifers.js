// Canopy — js/grow/conifers.js: firs and pines. A straight trunk that narrows to a point, no buttress, whorls of boughs a year's growth apart: a fir's hang and get shorter upwards, a cone down to
// near the ground; a pine carries a few crooked limbs high up and is bare below. Tall ones in a wood have lost their lower limbs: stubs and dead sticks are left.
// The needles are baked boughs (tools/bake_needles.py, group `needle`: +y along the bough, +z its upper side; whole young trees stand on their foot), set on real limbs and listed in grove.leaves like
// tufts of leaves (they throw shade, the sun map and the sky grid count them) with `needle` the piece, `len` its length in metres and `up`; js/grow/plants.js sets them out.
// A tree of the plan becomes one by conifer(t, r); growConifer(G, t, r) grows it for any G with { skin, keep, leaves, at(t, y) } and maybe stone(x, z): the round wood's Grove, and whatever grows the river later.
import { TAU, lerp, sat, unit } from './num.js';

const UP = [0, 1, 0];
// --- the plan: what a tree of the plan (js/grow/plan.js Tree) is like as a conifer. r: random numbers of its own
export function conifer(t, r) {
  const pine = r() < (t.kind === 'giant' ? 0.42 : t.kind === 'mid' ? 0.3 : 0.22), big = t.kind === 'giant'; t.conifer = pine ? 'pine' : 'fir';
  t.amp *= 0.12; t.lx *= 0.2; t.lz *= 0.2; t.burls = []; t.lob *= 0.5; t.taper = pine ? 0.8 : 0.9; if (big) { t.finList = []; t.H = pine ? r.in(27, 35) : r.in(22, 34); t.R = 0.2 + t.H * r.in(0.007, 0.011); }          // straight, smooth, no fins; a giant as thick as a tall conifer is
  if (t.kind === 'mid') { t.H *= r.in(1, 1.35); t.R = Math.max(t.R, t.H * 0.0105); }          // (a fir among leaf trees of its age stands taller)
  if (t.kind === 'pole') { t.H = Math.max(1.5, t.H * r.in(0.8, 1.25)); t.crown = t.H * 0.33; return; }
  t.hb = t.H * (pine ? r.in(0.55, 0.68) : big ? r.in(0.28, 0.46) : r.in(0.1, 0.3)); t.crown = pine ? (big ? r.in(4.6, 6) : 1.6 + t.H * r.in(0.07, 0.1)) : big ? 3.1 + t.H * r.in(0.045, 0.065) : 1.25 + t.H * r.in(0.07, 0.1);
}

// --- growing
export function growConifer(G, t, r) {
  const near = t.near, big = t.kind === 'giant', pine = t.conifer === 'pine', H = t.H, tint = 0.45 + (t.id % 6) * 0.08, surf = t.surfNo = pine ? 0 : 2, at = y => G.at(t, y);
  let count = 0;          // boughs so far
  // a bough: piece `name`, from p along d, `len` long. false where it would hang in a route's air or in stonework
  const bough = (name, p, d, len, o = {}) => {
    const k = G.keep, w = len * (o.wide ?? 0.3), m = [p[0] + d[0] * len * 0.55, p[1] + d[1] * len * 0.55, p[2] + d[2] * len * 0.55], e = [p[0] + d[0] * len, p[1] + d[1] * len, p[2] + d[2] * len]; if (k.d(m[0], m[1], m[2]) < w + 0.25 || k.d(e[0], e[1], e[2]) < 0.4 || G.stone?.(e[0], e[2]) || G.stone?.(m[0], m[2])) return false;
    G.leaves.push({ x: p[0], y: p[1], z: p[2], d, up: o.up || UP, size: len * (o.shade ?? 0.8), len, needle: name, t, tint: Math.min(1, tint + r.in(-0.12, 0.12)), occ: o.occ ?? 1, soft: len > 1.5 }); count++; return true;
  };
  const out = (a, el) => [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)], turned = (d, a, lift = 0) => { const c = Math.cos(a), s = Math.sin(a); return unit(d[0] * c - d[2] * s, d[1] + lift, d[2] * c + d[0] * s); };
  // a young one is one piece, and its stem is all one hits
  if (t.kind === 'pole' && H < 6.6) {
    let h = H; for (let i = 0; i < 3 && G.keep.d(t.x, t.y0 + h * 0.4, t.z) < h * 0.32 + 0.3; i++) h *= 0.7; t.top = h; if (G.keep.d(t.x, t.y0 + h * 0.4, t.z) < h * 0.32 + 0.3 || G.stone?.(t.x, t.z)) return;
    const a = r() * TAU, lean = unit(t.lx * 2, 1, t.lz * 2); G.leaves.push({ x: t.x, y: t.y0 - 0.04, z: t.z, d: lean, up: [Math.cos(a), 0, Math.sin(a)], size: h * 0.55, len: h, needle: pine ? 'pinelet_a' : h < 3.3 ? 'firlet_a' : 'firlet_b', t, tint: Math.min(1, tint + r.in(-0.1, 0.2)), occ: r.in(0.75, 1), low: 1 });
    G.skin.what = 'pole'; G.skin.capsule([t.x, t.y0, t.z, 0.02 + h * 0.008], [t.x + lean[0] * h * 0.8, t.y0 + h * 0.8, t.z + lean[2] * h * 0.8, 0.015], 'hard'); return;
  }
  // the trunk, to where the top piece takes over: the last metres are a young tree of their own
  // (a fir of the river, t.most, has a taller top: the young tree is the one piece that is a full cone whatever the number of boughs under it)
  const tall = t.most && !pine ? 1.4 : 1, sp = Math.min(H * 0.3, pine ? (big ? r.in(3.2, 4.4) : r.in(2.2, 3.2)) : big ? r.in(4.6, 6) : r.in(2.6, 4.2)) * tall; t.top = H - sp * 0.8; const sides = near ? (t.R > 0.3 ? 14 : t.R > 0.15 ? 10 : 7) : 5;
  G.skin.trunk(t, { surf, top: t.top, sides, step: near ? 1.1 : 3.2, close: true }); { const a = r() * TAU; bough(pine ? 'pinelet_a' : sp > 3.4 ? 'firlet_b' : 'firlet_a', at(H - sp), UP, sp, { up: [Math.cos(a), 0, Math.sin(a)], wide: 0.12, shade: 0.6 }); }
  const limb = (y, M, q, hard) => G.skin.tube(M, { sides: !near ? 3 : q > 0.05 ? 6 : 4, surf, solid: hard && near ? 'hard' : null, end: 'open', knob: 0.06, step: () => near ? 1.1 : 2.4, sway1: 0.18, what: 'limbs' });          // (open: its end is inside the bough it carries)
  const span = t.top - t.hb + sp * 0.2; let az = r() * TAU;
  // t.most (the river: a piece has room for 16,384 plants, and a wood of firs is many trees): about so many boughs at most. Then the whorls stand further apart, each has fewer limbs, and the boughs are longer. Without it nothing here is changed
  const lean = est => t.most ? Math.max(1, est / t.most) : 1, full = () => t.most && count >= t.most * 1.15;
  if (!pine) {
    // --- a fir: whorls, the lowest hanging and a little thinned, the upper ones reaching up; long ones are real limbs with boughs at their end and to both sides
    const gap0 = (big ? 0.8 : 0.58) * (near ? 1 : 1.45), n0 = big ? 6.6 : 5.4, thin = lean(span / gap0 * (n0 - 0.75) * (near ? 2.2 : 1.5)), fewer = Math.min(Math.sqrt(thin), n0 / 3.4), gap = gap0 * thin / fewer, far = (near ? 1 : 1.3) * Math.min(1.45, Math.pow(thin, 0.3)), droop = t.most ? 0.16 : 0; let w = 0;          // (the river's: the whorls run out at the foot of the top piece, not in a point under it, and the boughs hang: each hides more of the stem, and no ladder is left)
    for (let y = t.hb; y < t.top - 0.2; y += gap * r.in(0.8, 1.2)) {
      const f = sat((y - t.hb) / span), reach = (t.most ? lerp(t.crown, Math.min(t.crown, sp * 0.4), Math.pow(f, 0.9)) : t.crown * Math.pow(1 - f * 0.9, 0.85)) * (0.62 + 0.38 * sat(f * 6)), n = Math.max(3, Math.round((n0 - 1.5 * f + r.in(-0.6, 0.6)) / fewer)); az += r.in(0.5, 1.4);
      for (let j = 0; j < n; j++) {
        if (full()) break;
        const a = az + j * TAU / n + r.bell() * 0.16, el = lerp(-0.5 - droop, 0.2 - droop, Math.pow(f, 0.8)) + r.bell() * 0.08, L = reach * r.in(0.82, 1.1), c = at(y + r.bell() * 0.12), d = out(a, el), R = t.rad(y), p = [c[0] + d[0] * R * 0.7, c[1], c[2] + d[2] * R * 0.7], occ = lerp(0.72, 1, sat(f * 1.6)), roll = (w++ % 2 ? 1 : -1) * (near ? r.in(0, 0.3) : r.in(0.3, 0.75)), up = [-Math.sin(a) * roll, 1, Math.cos(a) * roll];          // (a little turned about itself, and far off more: a wood seen from the side is not a ladder of lines)
        if (L < 3.1) { bough(L < 1.5 ? 'fir_a' : L < 2.2 ? 'fir_b' : 'fir_c', p, d, Math.max(0.9, L) * far, { occ, up }); continue; }
        const l = L - r.in(1.7, 2.1), q = Math.min(0.075, 0.018 + R * 0.22), M = [[p[0], p[1], p[2], q], [p[0] + d[0] * l * 0.5, p[1] + d[1] * l * 0.5, p[2] + d[2] * l * 0.5, q * 0.78], [p[0] + d[0] * l, p[1] + d[1] * l, p[2] + d[2] * l, q * 0.45]], e = M[2];          // (straight: what one hits is then exactly what one sees; the bough at its end does the turning up)
        if (G.keep.d(e[0], e[1], e[2]) < 0.5 || G.keep.d(M[1][0], M[1][1], M[1][2]) < 0.5 || G.stone?.(e[0], e[2])) { bough('fir_c', p, d, 2.6, { occ, up }); continue; }
        limb(y, M, q, true); const de = unit(d[0], d[1] * 0.5 + 0.12, d[2]); bough('fir_c', e, de, r.in(2.3, 2.9) * far, { occ, up });
        for (const [u, s] of near && thin < 2 ? [[0.42, 1], [0.78, -1], [0.1, -1]] : [[0.5, r.sign()]]) { const g = u < 0.5 ? [lerp(M[0][0], M[1][0], u * 2), lerp(M[0][1], M[1][1], u * 2), lerp(M[0][2], M[1][2], u * 2)] : [lerp(M[1][0], M[2][0], u * 2 - 1), lerp(M[1][1], M[2][1], u * 2 - 1), lerp(M[1][2], M[2][2], u * 2 - 1)]; bough(u > 0.6 ? 'fir_c' : 'fir_b', g, turned(d, s * r.in(0.7, 1.0), -0.1), (u > 0.6 ? r.in(2, 2.5) : r.in(1.6, 2.2)) * far, { occ: occ * 0.92, up }); }
      }
    }
  } else {
    // --- a pine: a few crooked limbs that rise, tufts round their outer half; the crown is round and one sees through it
    const gap0 = (big ? 1.3 : 1.0) * (near ? 1 : 1.25), thin = lean(span / gap0 * (big ? 4 : 3.5) * 5.5), gap = gap0 * Math.pow(thin, 0.6), far = (near ? 1 : 1.12) * Math.min(1.3, Math.pow(thin, 0.2)), tufts = thin < 1.6 ? [[0.5, 1], [0.62, -1], [0.82, 1], [0.9, -1]] : thin < 3.2 ? [[0.5, 1], [0.82, -1]] : [[0.62, r.sign()]];
    for (let y = t.hb; y < t.top - 0.3; y += gap * r.in(0.75, 1.25)) {
      const f = sat((y - t.hb) / span), reach = t.crown * Math.sqrt(1 - Math.pow(f * 0.88, 2)) * (0.7 + 0.3 * sat(f * 4)), n = r.int(3, big ? 5 : 4); az += r.in(0.7, 1.7);
      for (let j = 0; j < n; j++) {
        if (full()) break;
        const a = az + j * TAU / n + r.bell() * 0.3, el = lerp(-0.05, 0.75, f) + r.bell() * 0.12, L = reach * r.in(0.7, 1.1), c = at(y + r.bell() * 0.2), d = out(a, el), R = t.rad(y), occ = lerp(0.8, 1, f);
        if (L < 1.7) { bough(L < 1.2 ? 'pine_a' : 'pine_b', [c[0] + d[0] * R * 0.7, c[1], c[2] + d[2] * R * 0.7], unit(d[0], d[1] + 0.25, d[2]), Math.max(1.3, L * 1.25) * far, { occ, wide: 0.25 }); continue; }
        const l = L - 0.9, q = Math.min(0.11, 0.02 + R * 0.3), b = a + r.bell() * 0.35, d2 = out(b, el + r.in(0.25, 0.6)), m = [c[0] + d[0] * l * 0.55, c[1] + d[1] * l * 0.55 - 0.03 * l, c[2] + d[2] * l * 0.55], e = [m[0] + d2[0] * l * 0.5, m[1] + d2[1] * l * 0.5, m[2] + d2[2] * l * 0.5];
        if (G.keep.d(e[0], e[1], e[2]) < 0.6 || G.keep.d(m[0], m[1], m[2]) < 0.6 || G.stone?.(e[0], e[2])) continue; limb(y, [[c[0] + d[0] * R * 0.75, c[1], c[2] + d[2] * R * 0.75, q], [m[0], m[1], m[2], q * 0.7], [e[0], e[1], e[2], q * 0.35]], q, true);
        const s = (big ? 1.15 : 0.95) * far; bough('pine_b', e, d2, r.in(1.9, 2.5) * s, { occ, wide: 0.25 }); for (const k of [-1, 1]) bough(r() < 0.5 ? 'pine_a' : 'pine_b', e, turned(d2, k * r.in(0.6, 1), 0.15), r.in(1.5, 2.1) * s, { occ, wide: 0.25 });
        for (const [u, k] of tufts) { const g = [lerp(m[0], e[0], u * 2 - 1), lerp(m[1], e[1], u * 2 - 1), lerp(m[2], e[2], u * 2 - 1)]; bough('pine_a', u > 0.5 ? g : m, turned(d2, k * r.in(0.8, 1.3), r.in(0.1, 0.5)), r.in(1.3, 1.9) * s, { occ: occ * 0.9, wide: 0.25 }); }
      }
    }
  }
  if (!near || t.hb < 4) return;
  // --- below the crown of a tall one: stubs where limbs broke off, and dead sticks that hang on
  for (let i = r.int(2, big ? 6 : 3); i > 0; i--) { const y = r.in(2.2, t.hb), a = r() * TAU, q = r.in(0.018, 0.042), L = r.in(0.2, 0.6) + t.rad(y), c = at(y), b = [c[0] + Math.cos(a) * L, c[1] + L * r.in(0.1, 0.6), c[2] + Math.sin(a) * L]; c[0] += Math.cos(a) * t.rad(y) * 0.75; c[2] += Math.sin(a) * t.rad(y) * 0.75; if (G.keep.d(b[0], b[1], b[2]) < 0.6) continue; G.skin.tube([[c[0], c[1], c[2], q], [(c[0] + b[0]) / 2, (c[1] + b[1]) / 2, (c[2] + b[2]) / 2, q * 0.9], [b[0], b[1], b[2], q * 0.75]], { sides: 5, surf, end: 'stub', solid: 'hard', knob: 0.12, step: () => 0.5, what: 'stubs' }); }
  for (let i = r.int(3, big ? 9 : 5); i > 0; i--) { const y = lerp(t.hb, 3, Math.pow(r(), 1.6)), a = r() * TAU, q = r.in(0.016, 0.034), L = r.in(0.9, big ? 2.8 : 1.8), c = at(y), d = out(a, r.in(-0.5, -0.1)); c[0] += Math.cos(a) * t.rad(y) * 0.75; c[2] += Math.sin(a) * t.rad(y) * 0.75; const m = [c[0] + d[0] * L * 0.5, c[1] + d[1] * L * 0.5, c[2] + d[2] * L * 0.5], b = [c[0] + d[0] * L, c[1] + d[1] * L, c[2] + d[2] * L]; if (G.keep.d(b[0], b[1], b[2]) < 0.7 || G.keep.d(m[0], m[1], m[2]) < 0.7 || G.stone?.(b[0], b[2])) continue;
    G.skin.tube([[c[0], c[1], c[2], q], [m[0], m[1], m[2], q * 0.75], [b[0], b[1], b[2], q * 0.4]], { sides: 4, surf, solid: 'hard', end: 'open', knob: 0.1, step: () => 0.7, what: 'stubs' }); }
}
