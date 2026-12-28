// Canopy — js/grow/index.js: grows the jungle from a seed. Pure numbers: no three.js, no browser, the same jungle every time. The shape of what it returns is in DEV.md.
//   growJungle({ seed, meshes: assets.meshes, density = 1, surfaces: assets.surfaces })          surfaces is optional: with it the bark's seams close exactly
// More than the contract asks: `shafts` [[x, y, z, radius], ...] where the canopy was opened for the sun, `stats` counts and times, `routes` the three ways through (closed lines), windows carry `route`, `ring` (how much of the way round is framed) and `R` (the widest ball that passes).
// Items' occlusion and bark col.R hold only what is close by (joints, hollows, plants among plants); the light under the canopy is all in `sky`, so multiply the two.
import { SEED, SUN, PLAY } from '../const.js';
import { Solids } from '../fly/collide.js';
import { rng, hyp } from './num.js';
import { Land } from './land.js';
import { ARENAS } from './arenas.js';
import { makePlan, local } from './plan.js';
import { Skin } from './skin.js';
import { Grove } from './trees.js';
import { Glazier, measure, clear } from './windows.js';
import { growVines } from './vines.js';
import { Garden, STAND_IN } from './plants.js';
import { cutShafts, SunMap, skyGrid } from './light.js';

const REACH = PLAY + 8, near = (x, z) => Math.hypot(x, z) <= REACH;           // nothing you can bump into is needed beyond this
const BARKS = ['bark_brown_02', 'japanese_camphor_bark', 'bark_willow_02'], STONES = { 6: 'rock_face_03', 7: 'mossy_rock', 9: 'large_sandstone_blocks_01', 10: 'concrete_layers_02' };      // a skin's surf is the layer the card draws it with (js/render/assets.js SURFACES)

export function growJungle({ seed = SEED, meshes = null, density = 1, surfaces = null, arena = 'jungle', debug = false } = {}) {
  const other = arena !== 'jungle' && ARENAS[arena] || null, { vines = 1, under = 1 } = other || {};
  const times = {}; let t0 = now(); const lap = k => { const t = now(); times[k] = Math.round(t - t0); t0 = t; };
  if (!meshes || !Object.keys(meshes).length) meshes = STAND_IN;
  const land = new Land(seed, other), plan = makePlan(seed, land); lap('plan');
  const solids = new Solids(); solids.ground = other?.winter ? (x, z) => land.deck(x, z) : land.height /* in winter the stream is ice: one can land on it */; solids.groundMat = 'earth'; const sizes = BARKS.map(n => surfaces?.[n]?.size || 1); for (const k in STONES) sizes[k] = surfaces?.[STONES[k]]?.size || 3;
  const skin = Object.assign(new Skin(land, solids, land.nz, sizes, near), { keep: plan.keep }), grove = new Grove(seed, land, skin, plan.keep, plan.trees, REACH); if (plan.ruins) grove.stone = (x, z) => plan.ruins.built(x, z, 0.5); grove.grow(); lap('trees');
  const glaze = new Glazier(seed, land, skin, grove, plan.keep); glaze.grow(plan.wins); lap('windows');
  if (plan.ruins) { plan.ruins.build({ skin, solids, grove }); lap('ruins'); }
  const hang = growVines(seed, { land, skin, grove, keep: plan.keep, trees: plan.trees }, density * vines); if (plan.ruins) { hang.push(...plan.ruins.hang); skin.perch.push(...plan.ruins.perch); } lap('vines');
  if (other?.leafy < 1) { const r = rng(seed, 'leafy'); grove.leaves = grove.leaves.filter(l => l.needle || r() < other.leafy); }          // a winter wood has lost most of its leaves: before the light is worked out

  // light: open the canopy where the sun should come down, then see what it reaches
  const shafts = sunSpots(seed, plan, land, solids), { keep: leaves, cut } = cutShafts(grove.leaves, shafts), sun = new SunMap(-165, -165, 660, 660).add(leaves, skin.wood, rng(seed, 'sunmap')); lap('sun');
  land.cover(plan.trees.filter(t => t.kind !== 'pole').map(t => [t.x, t.z, t.R]).concat(plan.ruins?.feet || []));
  const garden = new Garden(seed, meshes, plan, land, solids, near); garden.canopy(leaves); garden.epiphytes(skin.perch, hang, () => [1500 * density, 520 * density]); garden.start(); garden.undergrowth(density * under, sun, plan.trees, glaze.logs); lap('plants');
  let lo = 1e9, hi = -1e9; for (const y of land.h) { if (y < lo) lo = y; if (y > hi) hi = y; } let top = 0; for (const l of leaves) if (l.y > top) top = l.y; const sky = skyGrid(leaves, skin.wood, garden.shade, lo, top + 2); lap('sky');

  // the windows as they really came out
  const windows = [], lost = []; for (const W of plan.wins) { const m = measure(solids, W), R = plan.routes[W.route]?.path || [], s = m.c.map((v, k) => v - W.c[k]); for (const p of R) { const d = hyp(p[0] - W.c[0], p[1] - W.c[1], p[2] - W.c[2]), f = d < 4.7 ? 1 : d < 10 ? 1 - (d - 4.7) / 5.3 : 0; if (f) for (let k = 0; k < 3; k++) p[k] += s[k] * f; } const w = { c: m.c, n: W.n, w: m.w, h: m.h, kind: W.kind, level: W.level, route: W.route, make: W.make, ring: m.ring, R: m.R, ...(Math.abs(W.n[1]) > 0.9 ? { right: W.u } : {}) }; (Math.min(m.w, m.h) >= 0.9 && m.ring > 0.4 ? windows : lost).push(w); } lap('measure');
  const tour = makeTour(plan.routes[0].path, solids); lap('tour'); const bark = skin.done(); lap('pack');
  const S = plan.start, sp = [S.x, land.deck(S.x, S.z) + 1.2, S.z]; let ground = 0, lit = 0, n = 0; for (let x = -PLAY; x <= PLAY; x += 1.5) for (let z = -PLAY; z <= PLAY; z += 1.5) if (x * x + z * z < PLAY * PLAY) { const v = sun.sun(x, land.height(x, z), z); ground += v; if (v > 0.5) lit++; n++; }
  const stats = { times, tris: Math.round(skin.tris), trisBy: Object.fromEntries(Object.entries(skin.kinds).map(([k, v]) => [k, Math.round(v)])), cells: bark.length, verts: bark.reduce((a, b) => a + b.pos.length / 3, 0), solids: solids.n, soft: garden.soft, items: garden.n, leavesCut: cut, relief: [lo, hi], sunlit: ground / n, bright: lit / n, trees: count(plan.trees.map(t => t.kind)), lost, ...(plan.ruins ? { stone: plan.ruins.stats } : {}) };
  return { ground: { x0: land.x0, z0: land.z0, n: land.n, step: land.step, h: land.h, mix: land.mix }, height: land.height, waterY: land.waterY, arena, lift: other?.gorge || 0, winter: other?.winter || 0, bark, items: garden.items(), sky: { o: sky.o, step: sky.step, n: sky.n, v: sky.v }, solids, windows, spawn: { p: sp, yaw: S.yaw }, tour, shafts, routes: plan.routes.map(R => R.path), stats, ...(debug ? { debug: { plan, skin, grove, sun, glaze } } : {}) };
}
const now = () => globalThis.performance ? performance.now() : Date.now();
const count = l => l.reduce((o, k) => (o[k] = (o[k] || 0) + 1, o), {});

// where shafts of sun should land: by the start, on the stream, behind about half the windows (so that you fly into them), and here and there along the routes
function sunSpots(seed, plan, land, solids) {
  const r = rng(seed, 'shafts'), out = [], S = plan.start, spot = (x, y, z, R) => {          // if a trunk stands in the way, look for a gap close by
    let best = null; for (let i = 0; i < 14; i++) { const a = r() * 6.283, e = i ? 0.4 + i * 0.2 : 0, p = [x + Math.cos(a) * e, y, z + Math.sin(a) * e], free = solids.ray(p[0], p[1], p[2], SUN[0], SUN[1], SUN[2], 48, true); if (!best || free > best.free) best = { p, free }; if (free >= 47.9) break; } out.push([...best.p, R]); };
  const at = (p, d, up, R) => { const [x, z] = S.fromStart(p, d); spot(x, land.height(x, z) + up, z, R); }; at(0.9, 7.6, 0.3, 1.5); at(-2.6, 16.5, 0.2, 1.9); at(2.4, 22, 0.5, 1.6); at(-5.5, 25, 0, 1.4);
  plan.wins.forEach((W, i) => { if (i % 2 && !W.fig) return; const d = r.in(1.5, 5), p = local(W, r.bell() * 0.8, 0, d); spot(p[0], p[1], p[2], r.in(0.8, 1.9)); });
  for (const R of plan.routes) for (let k = 9; k < R.path.length; k += Math.round(R.path.length / 6)) { const p = R.path[k]; spot(p[0] + r.bell() * 2, p[1], p[2] + r.bell() * 2, r.in(0.9, 2.4)); }
  return out;
}

// the demo's flight: the easy route, evenly spaced, eased away from anything nearer than it should be
function makeTour(path, solids) {
  const n = path.length, at = [0]; for (let i = 0; i < n; i++) { const a = path[i], b = path[(i + 1) % n]; at.push(at[i] + hyp(b[0] - a[0], b[1] - a[1], b[2] - a[2])); } const L = at[n], m = Math.round(Math.max(400, Math.min(600, L / 0.85))); let P = []; for (let i = 0, k = 0; i < m; i++) { const s = i / m * L; while (at[k + 1] < s) k++; const t = (s - at[k]) / (at[k + 1] - at[k]), a = path[k], b = path[(k + 1) % n]; P.push([0, 1, 2].map(j => a[j] + (b[j] - a[j]) * t)); }
  const g = [0, 0, 0]; for (let it = 0; it < 26; it++) {
    P = P.map((p, i) => { const a = P[(i + m - 1) % m], b = P[(i + 1) % m]; return p.map((v, j) => v * 0.5 + (a[j] + b[j]) * 0.25); });
    let bad = 0; for (const p of P) { const c = clear(solids, p[0], p[1], p[2], 1.0, true); if (c > 0.82) continue; bad++; const e = 0.12; for (let j = 0; j < 3; j++) { const q = p.slice(); q[j] += e; const u = clear(solids, q[0], q[1], q[2], 1.4, true); q[j] -= 2 * e; g[j] = u - clear(solids, q[0], q[1], q[2], 1.4, true); } const l = hyp(g[0], g[1], g[2]) || 1, s = Math.min(0.25, 0.9 - c); p[0] += g[0] / l * s; p[1] += g[1] / l * s; p[2] += g[2] / l * s; } if (!bad && it > 3) break;
  }
  // begin at the point nearest the start
  let b = 0, bd = 1e9; P.forEach((p, i) => { const d = hyp(p[0] + 5, 0, p[2] - 50); if (d < bd) { bd = d; b = i; } }); return [...P.slice(b), ...P.slice(0, b)];
}
