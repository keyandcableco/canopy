// Canopy — js/grow/places.js: which kind of place lies where along the river. Between two masts (720 m) there are two of them, 210 to 320 m long, and quiet water before, between and after: that is what
// the river was before there were places. Nothing here knows how a place is made: it only gives numbers, which country.js and piece.js read from mood(z).
// As everywhere in the river, all of it follows from the seed and the place alone: stretch(seed, s) may be asked in any order.
import { rng, smooth, lerp } from './num.js';
import { iced } from './climate.js';

const LEG = 720, MAST = 30, REST = [48, 74], BETWEEN = [30, 58];          // metres: from mast to mast (LEG pieces of country.js), where in its piece a mast stands, the quiet water to each side of it and between two places

// What a place changes. The usual numbers of the land (MOOD in country.js) it sets itself, and some of its own, which are 0 (tall: 1) everywhere else:
//   flood  the land is let down below the water     gorge  metres of rock wall to both sides     clear  an open middle without trees     figs, fallen, hall, thick  what they say
//   tall   how much of the usual climbs up into the crowns is left     ease: metres over which it begins and ends
export const PLACES = {
  flooded: { ease: 60, flood: 1, wall: 9, wallAt: 52, relief: 1.05, giants: 0.95, big: 1.2, mids: 0.55, poles: 0.4, under: 1.1, vines: 1.5, stream: 1.5, open: -1, tall: 0.35 },
  gorge: { ease: 48, gorge: 17, wall: 12, wallAt: 60, relief: 0.7, giants: 0.95, big: 1, mids: 1, poles: 0.9, under: 1.25, vines: 1.7, stream: 1.15, open: -1, tall: 0.55 },
  hall: { ease: 50, hall: 1, wall: 8, wallAt: 62, relief: 0.45, giants: 1, big: 2.05, mids: 0.07, poles: 0.08, under: 0.5, vines: 0.5, stream: 0.9, open: -1, tall: 0.5 },
  thicket: { ease: 40, thick: 1, wall: 10, relief: 0.9, giants: 0.7, big: 0.85, mids: 1.3, poles: 1.2, under: 1.3, vines: 2.1, stream: 0.7, open: -1, tall: 0.6 },
  clearing: { ease: 45, clear: 1, wall: 7, wallAt: 60, relief: 0.35, giants: 0.8, big: 1.05, mids: 0.6, poles: 0.6, under: 1.7, vines: 1, stream: 1.5, open: -1, tall: 0.1 },
  fallen: { ease: 62, fallen: 1, wall: 8, wallAt: 58, relief: 0.5, giants: 0.75, big: 1.15, mids: 0.7, poles: 0.6, under: 1.2, vines: 0.9, stream: 1, open: 0.2, tall: 0 },
  figs: { ease: 62, figs: 1, wall: 8, wallAt: 60, relief: 0.4, giants: 1.1, big: 0.8, mids: 0.25, poles: 0.3, under: 0.9, vines: 1.6, stream: 0.8, open: -1, tall: 0 },
  // people were here: old stone the forest has taken back (gates on both ways, two buildings beside the easy one), and in the snow country what is left of a works. They are no hands of the deal below: built() lays them over it
  temple: { ease: 55, temple: 1, wall: 8, wallAt: 60, relief: 0.4, giants: 0.8, big: 1.15, mids: 0.45, poles: 0.4, under: 1, vines: 1.8, stream: 0.9, open: -1, tall: 0.3 },
  works: { ease: 55, works: 1, wall: 7, wallAt: 60, relief: 0.35, giants: 0.6, big: 1, mids: 0.6, poles: 0.7, under: 0.5, vines: 0.6, stream: 0.8, open: 0.2, tall: 0.3 }
};
export const NAMES = Object.keys(PLACES), OWN = { flood: 0, gorge: 0, hall: 0, thick: 0, clear: 0, fallen: 0, figs: 0, temple: 0, works: 0, tall: 1 };
const FIRST = ['hall', 'fallen', 'flooded', 'gorge', 'thicket', 'clearing', 'figs'];          // the first seven, so that a new river opens well; after that each seven are shuffled

const memo = new Map();          // the plan of one river, leg by leg
const deal = (seed, b) => { if (!b) return FIRST; const r = rng(seed, 'places:' + b), l = FIRST.slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = l[i]; l[i] = l[j]; l[j] = t; } return l; };
// number i of the river. Never the same one twice running: a hand that begins as the last one ended has its first two swapped
function nameOf(seed, i) { const b = Math.floor(i / 7), l = deal(seed, b), n = i % 7; if (n > 1 || !b || deal(seed, b - 1)[6] !== l[0]) return l[n]; return l[1 - n]; }
// what people made of place i, whose middle is `mid` metres up: from the second seven on one of each seven is a temple, whatever it was (never its first or last, so the seven before and after still differ from their neighbours);
// and where the water is ice, what would be figs or a flooded wood is an abandoned works. Their own random numbers: the deal is as it was. The river of the run before the storm has neither (its rivers stay the land they were)
const RUNS = new Set();
export const storm = (seed, run) => { if (run) RUNS.add(seed); else RUNS.delete(seed); };          // country.js says which kind of river a seed is, so that whoever asks by the seed alone (the air: js/render/lights.js) is told of the same places
function built(seed, i, mid) { const b = Math.floor(i / 7), n = nameOf(seed, i); if (b && i === b * 7 + 1 + Math.floor(rng(seed, 'temple:' + b)() * 5)) return 'temple'; return (n === 'figs' || n === 'flooded') && iced(mid) ? 'works' : n; }
function leg(seed, m, run) {
  const key = run ? 'run' + seed : seed; let R = memo.get(key); if (!R) { if (memo.size > 8) memo.clear(); memo.set(key, R = new Map()); } let l = R.get(m); if (l) return l; const r = rng(seed, 'leg:' + m), a = m * LEG + MAST + r.in(...REST), e = (m + 1) * LEG + MAST - r.in(...REST), gap = r.in(...BETWEEN), c = a + (e - a - gap) * r.in(0.42, 0.58);
  l = [{ i: m * 2, from: a, to: c }, { i: m * 2 + 1, from: c + gap, to: e }].map(p => { const mid = (p.from + p.to) / 2; return { ...p, name: run ? nameOf(seed, p.i) : built(seed, p.i, mid), mid }; }); R.set(m, l); return l;
}
// the place at s metres up the river (s = -z), or null for quiet water. run: it is the river of the run before the storm (left out: as country.js last said of this seed)
export function stretch(seed, s, run = RUNS.has(seed)) { if (s < MAST) return null; for (const p of leg(seed, Math.floor((s - MAST) / LEG), run)) if (s > p.from && s < p.to) return p; return null; }
// how much of it there is at s: 0 at its ends, 1 inside
export const share = (p, s) => { const e = PLACES[p.name].ease; return smooth(p.from, p.from + e, s) * (1 - smooth(p.to - e, p.to, s)); };
// the land's numbers at s: M as they would be without places, changed in place and returned, with `place` and `much` beside them
export function settle(seed, s, M, run) { for (const w in OWN) M[w] = OWN[w]; const p = stretch(seed, s, run); M.place = p; M.much = 0; if (!p) return M; const q = M.much = share(p, s), P = PLACES[p.name]; for (const w in P) if (w !== 'ease') M[w] = lerp(M[w], P[w], q); return M; }
