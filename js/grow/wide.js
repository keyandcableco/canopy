// Canopy — js/grow/wide.js: the land as one sees it from above the trees, much further than anything grows: how high it lies, the ridges the valley runs between, and where the big crowns will stand.
// Near the river it is the same land (country.js) without its small things; further off to the side ridges rise. All of it follows from the seed and the place alone.
//   const W = new Wide(C); W.land(x, z)      W.crowns(k): the crowns to be expected in piece k, to both sides as far as SIGHT
import { smooth } from './num.js';
import { hash } from './hash.js';
import { L, WIDE } from './country.js';

export const SIGHT = 560;          // metres to each side for which crowns are told one by one
const CELL = 15.5, GAP = 16.5;          // the lattice of the crowns beyond WIDE: metres of a square, and how near two of them may be
const BACK = { from: [70, 420], over: 850, tall: 165, last: [1500, 5200, 130] };          // ridges: they begin so many metres beyond WIDE (it varies), have risen fully after so many more, are about so high, and behind them the land goes on rising [from, to, by]

export class Wide {
  constructor(C) { this.C = C; this.moods = new Map(); }
  mood(z) { const k = Math.round(z / 4), m = this.moods; let M = m.get(k); if (!M) { if (m.size > 4000) m.clear(); z = k * 4; m.set(k, M = { ...this.C.mood(z), mid: this.C.mid(z), bow: this.C.bow(z) }); } return M; }
  // what rises far off to the side, u metres beyond WIDE, s: which side
  back(x, z, u, s) {
    if (u <= 0) return 0; const n = this.C.nz.n2, from = BACK.from[0] + BACK.from[1] * smooth(-0.55, 0.55, n(z / 760, s * 9 + 40)), up = smooth(from * 0.4, from + BACK.over, u), [a, b, c] = BACK.last; if (!up) return 0;
    const wx = x + 90 * n(x / 610 + 5, z / 610), wz = z + 90 * n(x / 610, z / 610 + 9), r = 1 - Math.abs(n(wx / 830 + 3, wz / 1150)) * 1.7, q = 1 - Math.abs(n(wx / 330, wz / 370 + 7)) * 1.8;
    return (up * (BACK.tall * r * r * (r > 0 ? 1 : 0) + 38 * q * (0.35 + 0.65 * up) + 13 * n(x / 105, z / 105 + 3)) + c * smooth(a, b, u) * (0.7 + 0.6 * n(x / 2100, z / 2100 + 2))) * (1 + 0.35 * this.C.cold(z));          // (in the cold the land has risen: the ridges stand a third higher)
  }
  land(x, z, M = this.mood(z)) { const C = this.C, d = Math.abs(x - M.mid); return C.open(x, z, d, M) + (M.gorge ? C.rock(x, z, Math.abs(x - M.bow), 1.8 * M.stream, M) : 0) + this.back(x, z, d - WIDE, x > M.mid ? 1 : 0); }

  // the crowns of piece k that are to be expected: [x, height the tree ends at, z, how wide the crown is, 1 beyond WIDE] each. Those within WIDE are the lattice of country.js, asked without the finer questions: when the piece has grown its own take their place
  crowns(k) {
    const { C } = this, out = [], z0 = -(k + 1) * L, z1 = -k * L, m = C.mid((z0 + z1) / 2), G = C.GIANT, g = G.cell;
    for (let j = Math.floor(z0 / g); j * g < z1; j++) for (let i = Math.floor((m - WIDE - 40) / g); i * g < m + WIDE + 40; i++) { const c = C.cand(G, i, j); if (c.k !== k || !c.t || !this.alone(G, c, i, j)) continue; const { x, z } = c; if (C.glade(x, z, 3) || C.camping(x, z, 2)) continue; const M = this.mood(z); if (Math.abs(x - M.bow) < 1.9 * M.stream + 3) continue; out.push(x, this.land(x, z, M) + c.t.H, z, c.t.crown, 0); }
    const S = this.C.seed + 0x5a1, at = (i, j) => { const h = hash(i, j, S); return { x: (i + h()) * CELL, z: (j + h()) * CELL, p: h(), a: h(), b: h() }; }, rows = [];          // [the squares are asked again and again by their neighbours: kept for this one piece]
    const get = (i, j) => { const r = rows[j - j0] ||= new Map(); let c = r.get(i); if (!c) r.set(i, c = at(i, j)); return c; }, j0 = Math.floor(z0 / CELL) - 2;
    for (let j = Math.floor(z0 / CELL); j * CELL < z1; j++) for (let i = Math.floor((m - SIGHT) / CELL); i * CELL < m + SIGHT; i++) {
      const c = get(i, j); if (c.z < z0 || c.z >= z1) continue; const M = this.mood(c.z), d = Math.abs(c.x - M.mid); if (d < WIDE || d > SIGHT) continue; let ok = true;
      for (let b = j - 2; ok && b <= j + 2; b++) for (let a = i - 2; a <= i + 2; a++) { if (a === i && b === j) continue; const q = get(a, b); if (q.p > c.p && (q.x - c.x) ** 2 + (q.z - c.z) ** 2 < GAP * GAP * (0.6 + 0.5 * c.a)) { ok = false; break; } } if (ok) out.push(c.x, this.land(c.x, c.z, M) + 34 + 6 * c.b * c.b, c.z, 9.5 + 5.5 * c.a, 1); }
    return out;
  }
  // one for each of crowns(k): 1 where a fir or a pine stands (the rule of country.js cone(), for the lattice beyond WIDE too)
  cones(k) { const c = this.crowns(k), o = new Uint8Array(c.length / 5); for (let i = 0; i < o.length; i++) o[i] = (c[i * 5 + 4] || !this.C.near(c[i * 5], c[i * 5 + 2])) && this.C.cone(c[i * 5], c[i * 5 + 2]) ? 1 : 0; /* (the giants by the ways stay leaf trees) */ return o; }
  alone(G, c, i, j) { const m = Math.ceil(c.gap / G.cell); for (let b = j - m; b <= j + m; b++) for (let a = i - m; a <= i + m; a++) { const q = this.C.cand(G, a, b); if (q !== c && q.t && q.pri > c.pri && (q.x - c.x) ** 2 + (q.z - c.z) ** 2 < c.gap * c.gap) return false; } return true; }
}
