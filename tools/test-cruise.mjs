// node tools/test-cruise.mjs [--long] [--km 3] [--from 0] [--seed 7] [--speed 14] [--no-trip] [--river js/grow/river.js]: flies the river without a screen. from: the piece it begins in (60 m each: 262 is just before the snow line, 290 deep in the snow).
// Two kilometres at both speeds and the rest take three minutes, too long for this laptop in one go: --speed 14 is only the robot at that speed, --no-trip only what the river alone has
// A robot takes the seven-inch up the easy way at 14 and at 20 m/s, 2 km (--long: 10 km), through the real river growing in this thread: crashes, touches, how far off its line it gets, the hardest bend
// it asks for, how long taking a piece and dropping one keep the frame up (growing it is the worker's job in the game, so that is left out), and the memory after every kilometre (needs node --expose-gc). Then the things only the river has: the air that turns you back at the sides and under the ceiling,
// coming back after a crash, water, windows that come and go but keep their numbers. Exit code 1 if anything fails.
import fs from 'node:fs';
import { upriver } from '../js/fly/flight.js';
import { BANK } from '../js/fly/bounds.js';
import { Solids } from '../js/fly/collide.js';
import { Riverline, Cruiser } from '../js/fly/course.js';
import { Eye } from '../js/fly/eye.js';
import { CRUISER } from '../js/fly/craft-spec.js';
import { SEED } from '../js/const.js';
import { PerformanceObserver } from 'node:perf_hooks';
const root = new URL('..', import.meta.url).pathname, args = process.argv.slice(2), arg = (n, d) => { const i = args.indexOf(n); return i < 0 ? d : args[i + 1]; }, KM = +arg('--km', args.includes('--long') ? 10 : 2), FROM = +arg('--from', 0), seed = +arg('--seed', SEED), F = 1 / 60, S0 = { roll: 0, pitch: 0, yaw: 0, thr: 0.5 }, NB = [], NV = [0, 0, 0]; let fails = 0;
const ok = (name, v, lo, hi, unit = '') => { const good = v >= lo && v <= hi; if (!good) fails++; console.log(`  ${good ? 'ok  ' : 'FAIL'} ${name.padEnd(52)} ${v.toFixed(2).padStart(9)} ${unit.padEnd(5)} (${lo} to ${hi})`); };
const yes = (name, v, x = '') => { if (!v) fails++; console.log(`  ${v ? 'ok  ' : 'FAIL'} ${name}${x !== '' ? ': ' + x : ''}`); };
const file = arg('--river', 'js/grow/river.js'), { River } = await import(file.startsWith('/') ? file : root + file), A = JSON.parse(fs.readFileSync(root + 'assets/assets.json', 'utf8'));
const heap = () => { globalThis.gc?.(); return process.memoryUsage().heapUsed / 1e6; };
const river = async k => { const t = performance.now(), R = new River({ seed, meshes: A.meshes, surfaces: A.surfaces, worker: false }); await R.begin(k); console.log(`\nthe river from kilometre ${(k * 0.06).toFixed(1)}: begun in ${((performance.now() - t) / 1000).toFixed(1)} s, ${R.pieces.size} pieces, ${R.windows.length} windows`); return R; };
const hit = (R, p, r) => { R.solids.near(p[0], p[1], p[2], r, NB); return NB.some(s => s.mat !== 'leaf' && !s.off && Solids.push(s, p[0], p[1], p[2], r, NV) > 0); };

// here the river grows in the same thread as the flight (in the game a worker does it), and the garbage it leaves stops everything now and then: what was measured across such a stop says nothing about the game
const stops = []; new PerformanceObserver(l => { for (const e of l.getEntries()) stops.push([e.startTime, e.startTime + e.duration]); }).observe({ entryTypes: ['gc'] });
const slowest = list => { const clean = list.filter(([t, ms]) => !stops.some(([a, b]) => a < t + ms && b > t)), most = l => l.reduce((m, [, ms]) => Math.max(m, ms), 0); return [most(clean), list.length - clean.length, most(list)]; };

// ---------------------------------------------------------------- the robot, all the way
async function trip(speed) {
  const R = await river(FROM), f = upriver(R, { flight: 'easy', sprung: true }), line = new Riverline(R, 0), eye = new Eye(CRUISER), z0 = R.spawn.p[2], log = [], w = { took: [], after: [], fly: 0, frames: 0, off: 0, inWood: 0 }; let touches = 0, hardest = 0, seen = R.changed, sum = 0, n = 0; const mem = [];
  let made = 0; for (const n of ['take', 'remove']) { const own = R[n]; R[n] = x => { const t = performance.now(); own.call(R, x); made += performance.now() - t; }; }
  let at = line.gone, b = 1e9; line.pts.forEach((p, i) => { const d = Math.hypot(p[0] - f.home.p[0], p[1] - f.home.p[1], p[2] - f.home.p[2]); if (d < b) { b = d; at = line.gone + i; } }); const r = new Cruiser(f.quad, f.pilot, line, { speed, at });
  f.on = { hit: (v, mat) => { if (mat !== 'leaf') { touches++; hardest = Math.max(hardest, v); } }, crash: (why, v) => log.push(`${why} ${v ? v.toFixed(1) + ' m/s ' : ''}at ${f.quad.p.map(v => v.toFixed(1)).join(', ')}`), back: () => { let e = 1e9; for (let i = 0; i < line.pts.length; i++) { const p = line.pts[i], q = f.quad.p, d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (d < e) { e = d; r.i = line.gone + i; } } } };
  const least = KM * 1000 / speed * 3; while (z0 - f.quad.p[2] < KM * 1000 && f.t < least) {
    made = 0; const when = performance.now(); R.follow(f.quad.p, f.quad.v); const came = R.changed !== seen; if (came) { seen = R.changed; w.took.push([when, made]); }
    if (f.state === 'fly') Object.assign(f.st, r.step(F)); else Object.assign(f.st, S0); const t1 = performance.now(); f.step(F); eye.chase(F, f.pose, f.quad, R.solids, 16 / 9); const ms = performance.now() - t1; w.fly += ms; if (came) w.after.push([t1, ms]); w.frames++; if (hit(R, eye.p, 0.05)) w.inWood++; if (f.state === 'fly' && f.time > 3) { w.off = Math.max(w.off, r.away); sum += Math.hypot(...f.quad.v); n++; }
    if (z0 - f.quad.p[2] > (mem.length + 1) * 1000) mem.push(heap()); if (w.frames % 6000 === 0) process.stdout.write('.');
  }
  await new Promise(r => setTimeout(r, 20)); const km = (z0 - f.quad.p[2]) / 1000, took = slowest(w.took), after = slowest(w.after), all = w.took.map(e => e[1]).sort((a, b) => a - b); console.log(`the robot at ${speed} m/s: ${km.toFixed(2)} km in ${(f.time / 60).toFixed(1)} min, ${(sum / n).toFixed(1)} m/s on average, ${f.found} different windows, ${touches} touches${touches ? ` (hardest ${hardest.toFixed(1)} m/s)` : ''}, ${log.length} crashes ${log.slice(0, 6).join('; ')}`);
  ok('it got there, km', km, KM - 0.01, 1e9); ok('crashes', log.length, 0, 0); ok('touches', touches, 0, 0); ok('hardest bend it asked for', r.worst, 0.2, 2.2, 'g'); ok('furthest from its line', w.off, 0, 1.2, 'm'); ok('windows in a row', f.best, 10, 1e9);
  ok('the chase camera inside something hard, frames', w.inWood, 0, 0); ok('sums of flight and camera, a frame', w.fly / w.frames, 0, 1.2, 'ms'); ok('taking or dropping a piece, the slowest', took[0], 0, 4, 'ms'); ok('  the flight in that frame, the slowest', after[0], 0, 4, 'ms'); console.log(`       ${all.length} times a piece came or went, middle ${all[all.length >> 1].toFixed(2)} ms; left out ${took[1]} and ${after[1]} across a stop of the garbage collector (slowest ${took[2].toFixed(1)} and ${after[2].toFixed(1)} ms)`);
  console.log(`       memory after every kilometre: ${mem.map(v => v.toFixed(0)).join(' ')} MB${globalThis.gc ? '' : ' (node --expose-gc tells it better)'}`); if (globalThis.gc && mem.length > 1) ok('  grown since the first', mem.at(-1) - mem[0], -1e9, 25, 'MB'); R.end();
}

// ---------------------------------------------------------------- what only the river has
async function edges() {
  const R = await river(FROM), z = R.spawn.p[2] - 30, fly = (f, sec, each) => { for (let i = 0, n = Math.round(sec / F); i < n; i++) { if (each && each(i * F) === false) return; R.follow(f.quad.p, 0); f.step(F); } }, high = R.top - 8, air = Object.assign(Object.create(R), { solids: new Solids() });      // air: the same river without its trees
  // 1. full stick at the side: it is turned round, never lost
  for (const side of [-1, 1]) for (const v of [17, 30]) {
    const f = upriver(air, { flight: 'easy', sprung: true }), yaw = -side * Math.PI / 2; f.home = { p: [R.mid(z) + side * 20, high, z], yaw, t: 0 }; f.start(); let out = 0, lost = null; f.on = { crash: w => { if (w === 'range') lost = w; } };
    fly(f, 12, () => { f.pilot.speed = v; f.pilot.tilt = 60; f.st.pitch = f.state === 'fly' ? 1 : 0; const d = R.side(f.quad.p[0], f.quad.p[2]); out = Math.max(out, d); }); ok(`full stick ${side < 0 ? 'left' : 'right'} at ${v} m/s: furthest from the middle`, out, BANK.from, BANK.to + 1.5, 'm'); yes('  and the video stays', !lost && f.signal === 0);
  }
  { const f = upriver(air, { flight: 'level', sprung: true }); f.home = { p: [R.mid(z), high, z], yaw: 0, t: 0 }; f.start(); let top = 0; fly(f, 8, () => { f.st.thr = f.state === 'fly' ? 1 : 0.5; top = Math.max(top, f.quad.p[1]); }); ok('full throttle upwards: highest, over the ceiling', top - R.top, -BANK.roof, 4, 'm'); }
  { const o = [7, 7, 7], B = upriver(R).bounds; yes('no push in the middle', B.push([R.mid(z), 5, z], [20, 0, 0], o) === false && o[0] === 7); const a = []; for (let d = 33; d <= 54; d += 3) a.push(B.push([R.mid(z) + d, 5, z], [0, 0, 0], o) ? Math.hypot(...o) : 0); yes('it grows evenly on the way out', a.every((v, i) => !i || v >= a[i - 1]), a.map(v => v.toFixed(1)).join(', ') + ' m/s2'); }
  // 2. full forward without looking: a crash, and back at a clear spot, in the river
  { let tries = 0, good = 0; const P = R.way(0); for (let i = 0; i < 8; i++) { const f = upriver(R, { flight: 'easy', sprung: true }), a = P[Math.floor((i + 1.5) / 11 * P.length)]; let got = null, back = null; f.home = { p: [...a], yaw: i * 0.9, t: 0 }; f.start(); f.on = { crash: w => { got = w; }, back: () => { back = [...f.quad.p]; } }; fly(f, 20, t => { f.st.pitch = f.state === 'fly' ? 1 : 0; return !back && (got || t < 14); }); if (got) { tries++; if (back && f.state === 'hang' && !hit(R, back, 0.3) && R.side(back[0], back[2]) < BANK.from) good++; else console.log('       ', got, back); } } ok('crashes that end hanging at a clear spot, of those tried', good / Math.max(1, tries), 1, 1); ok('  tried', tries, 2, 8); }
  // 3. water, and the pack
  { let w = null; for (let d = 0; d < 170 && !w; d += 2) for (let x = -20; x <= 20 && !w; x++) { const c = [R.mid(z - d) + x, 0.8, z - d]; if (R.height(c[0], c[2]) < -0.15 && !hit(R, c, 0.5)) w = c; } if (!w) yes('there is water to fall into', false); else { const f = upriver(R, { flight: 'easy', sprung: true }), iced = R.under(w[0], w[2]), on = new Set(); let out = null; f.home = { p: w, yaw: 0, t: 0 }; f.start(); f.on = { crash: c => { out = c; }, hit: (v, mat) => on.add(mat) }; fly(f, 6, () => { f.st.thr = f.state === 'fly' ? 0 : 0.5; return !out; });
    // in snow country (--from 290) the water is ice: one comes down on it and stays there, at the water's level, and no video is lost
    if (iced) yes('the river is frozen here: one lands on the ice', iced === 'ice' && !out && f.state === 'fly' && Math.abs(f.quad.p[1] - R.waterY - 0.1) < 0.2 && [...on].every(m => m === 'ice'), `${out || 'no crash'}, ${(f.quad.p[1] - R.waterY).toFixed(2)} m over the water's level, touched ${[...on].join() || 'nothing'}`); else yes('water loses the video', out === 'water', out); } }
  // 4. windows come and go but keep their numbers and what was flown through them
  { const f = upriver(R, { flight: 'easy', sprung: true }), a = new Map(f.windows.map(w => [w.id, w])), first = f.windows[f.windows.length - 3]; first.found = true; f.seen.add(first.id); yes('every window has a number of its own', a.size === f.windows.length && !a.has(undefined)); let p; R.rest = 0; for (let k = Math.max(...R.pieces.keys()) - 1.5, n = 0; n < 4; n++, k++) { const on = -k * 60; p = [R.mid(on), high, on]; for (let j = 0; j < 40; j++) R.follow(p, 20); await new Promise(r => setTimeout(r, 0)); if ([...a.keys()].some(id => !R.windows.some(w => w.id === id))) break; }      // on until a piece that had gaps is gone: the last one behind may have none (a mast's, a camp's)
    f.float(p, 0); f.step(F); const same = f.windows.filter(w => a.has(w.id)); yes('some pieces on: the old ones are the same objects, there are new ones, and what was found stays found', same.length > 0 && same.length < a.size && same.every(w => a.get(w.id) === w) && f.windows.length > same.length && f.windows.find(w => w.id === first.id)?.found, `${same.length} of ${a.size} stayed, ${f.windows.length - same.length} new`); }
  R.end();
}
const SPEED = +arg('--speed', 0); if (!args.includes('--no-trip')) for (const v of SPEED ? [SPEED] : [14, 20]) await trip(v);
if (!SPEED) await edges();
console.log(fails ? `\n${fails} FAILED` : '\nall ok'); process.exitCode = fails ? 1 : 0;
