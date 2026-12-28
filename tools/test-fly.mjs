// node tools/test-fly.mjs [physics | game] [--arena id] [--plain]: flies the quad without a screen.
//   physics  the craft with two, three and four blades against what a quad of this size does (the checks of Sky Sticks' tools/test-physics.mjs), and the seven-inch of the river
//   game      js/fly/flight.js in the real jungle (js/grow; the grey stand-in with --plain): a robot threads the windows, crashes, leaves the area, falls in the water,
//             the chase camera stays out of the trunks, and ten minutes of random sticks leave no bad number
//             --arena id: in another arena of js/grow/arenas.js. In a winter one the stream is ice: no water to fall into, so it lands there instead, and that has to hold
// Exit code 1 if anything fails.
import fs from 'node:fs';
import { CRAFT, CRUISER } from '../js/fly/craft-spec.js';
import { fitted } from '../js/fly/props.js';
import { Quad, derive } from '../js/fly/physics.js';
import { Pilot, MODES } from '../js/fly/pilot.js';
import { Solids } from '../js/fly/collide.js';
import { Flight } from '../js/fly/flight.js';
import { Eye } from '../js/fly/eye.js';
import { Racer, loopLine, nearestOn } from '../js/fly/course.js';
import { PLAY, SEED } from '../js/const.js';
const NB = [], NV = [0, 0, 0], clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;

const DT = 1 / 1000, D = 180 / Math.PI, args = process.argv.slice(2), arena = args.includes('--arena') ? args[args.indexOf('--arena') + 1] : 'jungle', only = args.find((a, i) => !a.startsWith('-') && args[i - 1] !== '--arena'); let fails = 0;
const S0 = { roll: 0, pitch: 0, yaw: 0, thr: 0.5 };
const ok = (name, v, lo, hi, unit = '') => { const good = v >= lo && v <= hi; if (!good) fails++; console.log(`  ${good ? 'ok  ' : 'FAIL'} ${name.padEnd(46)} ${v.toFixed(3).padStart(9)} ${unit.padEnd(6)} (${lo} to ${hi})`); };
const yes = (name, v, x = '') => { if (!v) fails++; console.log(`  ${v ? 'ok  ' : 'FAIL'} ${name}${x !== '' ? ': ' + x : ''}`); };
const tilt = q => Math.acos(Math.min(1, q.up([0, 0, 0])[1])) * D;

// ---------------------------------------------------------------- the craft on its own
function rig(spec, mode, y = 20, ground = false) {
  const s = new Solids(); if (ground) s.ground = () => 0; const w = { solids: s, gravity: 9.81, wind: null }, q = new Quad(spec, w), f = new Pilot(q); q.place(0, y, 0, 0); q.armed = true; f.mode = mode; f.reset(); q.mw.fill(q.d.hoverW);
  const go = (sec, st, each) => { const n = Math.round(sec / DT); for (let i = 0; i < n; i++) { const s = typeof st === 'function' ? st(i * DT) : { ...S0, ...st }; f.step(DT, s); q.step(DT, f.out); if (each) each(i * DT); if (q.bad) { yes('numbers in ' + mode, false); return; } } }; return { q, f, go };
}
function physics(blades) {
  const spec = fitted(CRAFT.spec, blades), own = spec === CRAFT.spec, t = own ? CRAFT.check : {}, d = derive(spec), rpm = w => Math.round(w * 60 / 2 / Math.PI), fc = spec.fc;
  console.log(`\n${blades} blades: ${(spec.mass * 1000).toFixed(0)} g, thrust/weight ${d.twr.toFixed(2)}, hover ${(d.hoverU * 100).toFixed(0)}% at ${rpm(d.hoverW)} rpm, full ${rpm(d.fullW)} rpm, ${(d.fullT * 1000 / 9.81).toFixed(0)} g a motor, motor time ${(d.tau * 1000).toFixed(0)} ms`);
  if (own) { ok('thrust to weight', d.twr, ...t.twr); ok('hover stick', (d.hoverU - fc.idle) / (1 - fc.idle), ...t.hover); }
  { const { q, go } = rig(spec, 'easy'); go(4); let mx = 0; go(4, {}, () => { mx = Math.max(mx, Math.hypot(q.p[0], q.p[2]), Math.abs(q.p[1] - 20)); }); ok('easy: hands-off drift, 4 to 8 s', mx, 0, 0.25, 'm'); ok('easy: tilt while hovering', tilt(q), 0, 2, 'deg'); }
  { const { q, go } = rig(spec, 'easy'); go(2); let lean = 0; go(4, { pitch: 1 }, () => { lean = Math.max(lean, tilt(q)); }); const v = Math.hypot(q.v[0], q.v[2]); ok('easy: full-stick speed', v / fc.easySpeed, 0.85, 1.12, 'x'); ok('easy: leans no further than', lean, 20, fc.easyTilt + 4, 'deg');
    let ts = 0, stop = -1, back = 0; go(5, {}, () => { ts += DT; if (stop < 0 && Math.hypot(q.v[0], q.v[2]) < 0.15) stop = ts; back = Math.max(back, q.v[2]); }); ok('easy: time to stop', stop, 0.1, 3, 's'); ok('easy: rolls back at', back, 0, 0.6, 'm/s'); ok('easy: height kept', Math.abs(q.p[1] - 20), 0, 0.35, 'm'); }
  { const { q, go } = rig(spec, 'level'); go(1, { thr: 0.4 }); let mx = 0; go(1.2, { roll: 1, thr: 0.4 }, () => { mx = Math.max(mx, tilt(q)); }); ok('angle: full-stick tilt / limit', tilt(q) / fc.tilt, 0.85, 1.08, 'x'); ok('angle: overshoot', mx - fc.tilt, -9, 7, 'deg'); go(1.2, { thr: 0.4 }); ok('angle: back to flat', tilt(q), 0, 4, 'deg'); }
  { const { q, go } = rig(spec, 'acro', 60), u = 0.5; go(0.6, { thr: u }); let a = 0, done = -1, mx = 0, t90 = -1; const R = fc.rates.roll.max; go(1.5, { roll: 1, thr: u }, tt => { a += -q.w[2] * DT * D; mx = Math.max(mx, -q.w[2] * D); if (t90 < 0 && -q.w[2] * D > R * 0.9) t90 = tt; if (done < 0 && a >= 360) done = tt; });
    ok('manual: top roll rate / asked', mx / R, 0.93, 1.2, 'x'); ok('manual: to 90% of it', t90 * 1000, 8, 170, 'ms'); ok('manual: one roll', done, 0.3, 2, 's'); go(0.5, { thr: u }); ok('manual: stops turning', Math.hypot(...q.w) * D, 0, 14, 'deg/s'); }
  { const { q, go } = rig(spec, 'acro', 60); go(0.5); let mx = 0; go(1, { yaw: 1 }, () => { mx = Math.max(mx, -q.w[1] * D); }); ok('manual: yaw rate / asked', mx / fc.rates.yaw.max, 0.6, 1.25, 'x'); }
  { const { q, go } = rig(spec, 'level', 5); go(5, { thr: 1 }); console.log(`       climbs at ${q.v[1].toFixed(1)} m/s`); if (own) ok('top climb', q.v[1], ...t.vup, 'm/s'); }
  if (own) { const { q, go } = rig(spec, 'level', 5); go(0.5, { thr: (d.hoverU - fc.idle) / (1 - fc.idle) }); const y = q.p[1]; let at = 9; go(4, { thr: 1 }, tt => { if (at > 8 && q.p[1] - y > 10) at = tt; }); ok('punch: 10 m up', at, ...t.climb10, 's'); }
  { let best = 0, at = 0; for (let a = 45; a <= 87; a += 3) { const { q, f, go } = rig(spec, 'level', 200); f.tilt = a; go(9, { pitch: 1, thr: 1 }); const v = Math.hypot(q.v[0], q.v[2]); if (q.v[1] > -0.6 && v > best) { best = v; at = a; } } console.log(`       top level speed ${best.toFixed(1)} m/s (${(best * 3.6).toFixed(0)} km/h) at ${at} deg`); if (own) ok('top speed', best, ...t.top, 'm/s'); }
  if (own) { const { q, go } = rig(spec, 'level', 2000); q.armed = false; go(12, {}, () => { q.w.fill(0); }); ok('falling flat', -q.v[1], ...t.fall, 'm/s'); }
  for (const m of MODES) { const { q, go } = rig(spec, m, 3, true); let s = 7; const r = () => (s = s * 16807 % 2147483647) / 1073741823.5 - 1; let st = { ...S0 }, n = 0, mx = 0; go(12, () => { if (n++ % 250 === 0) st = { roll: r(), pitch: r(), yaw: r(), thr: (r() + 1) / 2 }; return st; }, () => { mx = Math.max(mx, Math.hypot(...q.w)); }); if (q.p[1] < -0.05 || !(mx < 60)) yes(`wild sticks in ${m}`, false, `y ${q.p[1].toFixed(2)}, turn ${mx.toFixed(0)} rad/s`); }
  { const { q, go } = rig(spec, 'easy', 0.3, true); go(3, { thr: 0 }); let a = 180, b = 0; go(1, { thr: 0 }, () => { const l = tilt(q); a = Math.min(a, l); b = Math.max(b, l); }); const y0 = q.p[1]; ok('sits still on the floor: rocks', b - a, 0, 0.3, 'deg'); go(2, { thr: 1 }); ok('lifts off', q.p[1] - y0, 0.8, 9, 'm'); ok('  straight up', Math.hypot(q.p[0], q.p[2]), 0, 0.4, 'm'); }
}

// the seven-inch, against the figures of the craft study (lab/long-range/studies.md), with half the pack used up (full, it does 123 km/h)
function cruiser() {
  const spec = CRUISER.spec, t = CRUISER.check, d = derive(spec), rpm = w => Math.round(w * 60 / 2 / Math.PI), fc = spec.fc, HALF = 0.5;
  const at = (mode, y = 200) => { const r = rig(spec, mode, y), { q } = r; q.endless = false; q.soc = HALF; q.vb = q.voc(); const go = (sec, st, each) => r.go(sec, st, x => { q.soc = HALF; if (each) each(x); }); return { ...r, go }; }, mean = (r, sec, st) => { let a = 0, v = 0, n = 0; r.go(sec, st, () => { a += r.q.amps; v += Math.hypot(r.q.v[0], r.q.v[2]); n++; }); return [a / n, v / n]; };
  console.log(`\nthe seven-inch: ${(spec.mass * 1000).toFixed(0)} g, hover ${(d.hoverU * 100).toFixed(0)}% at ${rpm(d.hoverW)} rpm, full ${rpm(d.fullW)} rpm, ${(d.fullT * 1000 / 9.81).toFixed(0)} g a motor, reach ${at('easy').q.R.toFixed(3)} m`);
  ok('thrust to weight', d.twr, ...t.twr); { const r = at('easy'); r.go(4); ok('hovering draws', mean(r, 4)[0], ...t.amps, 'A'); }
  { const r = at('easy'); r.f.speed = 60 / 3.6 * 1.003; r.f.tilt = 60; r.go(14, { pitch: 1 }); const [a, v] = mean(r, 4, { pitch: 1 }); ok('60 km/h takes, a kilometre', a / 3.6 / v * 1000, ...t.use, 'mAh'); ok('  at', v * 3.6, 58, 62, 'km/h'); }
  { let best = 0; for (let a = 48; a <= 78; a += 3) { const { q, f, go } = at('level'); f.tilt = a; go(9, { pitch: 1, thr: 1 }); const v = Math.hypot(q.v[0], q.v[2]); if (q.v[1] > -0.6 && v > best) best = v; } ok('top level speed', best * 3.6, ...t.top, 'km/h'); }
  { const r = at('easy'); r.go(2); let lean = 0, up = 0; r.go(12, { pitch: 1 }, () => { lean = Math.max(lean, tilt(r.q)); up = Math.max(up, Math.abs(r.q.p[1] - 200)); }); const v = Math.hypot(r.q.v[0], r.q.v[2]); ok('easy: holds', v, ...t.easy, 'm/s'); ok('easy: leans no further than', lean, 20, fc.easyTilt + 4, 'deg'); let ts = 0, stop = -1, back = 0; const z = r.q.p[2]; r.go(6, {}, () => { ts += DT; if (stop < 0 && Math.hypot(r.q.v[0], r.q.v[2]) < 0.15) stop = ts; back = Math.max(back, r.q.v[2]); }); ok('easy: time to stop', stop, 0.5, 4, 's'); ok('  in', z - r.q.p[2], 5, 25, 'm'); ok('easy: rolls back at', back, 0, 0.6, 'm/s'); ok('easy: height kept', Math.max(up, Math.abs(r.q.p[1] - 200)), 0, 0.35, 'm'); }
  { const r = at('level'); r.go(1, { thr: 0.35 }); let mx = 0; r.go(1.5, { roll: 1, thr: 0.35 }, () => { mx = Math.max(mx, tilt(r.q)); }); ok('angle: full-stick tilt / limit', tilt(r.q) / fc.tilt, 0.85, 1.08, 'x'); ok('angle: overshoot', mx - fc.tilt, -9, 7, 'deg'); r.go(1.2, { thr: 0.35 }); ok('angle: back to flat', tilt(r.q), 0, 4, 'deg'); }
  { const { q, go } = at('acro'); go(0.6); let mx = 0; const R = fc.rates.roll.max; go(1.2, { roll: 1 }, () => { mx = Math.max(mx, -q.w[2] * D); }); ok('manual: top roll rate / asked', mx / R, 0.93, 1.2, 'x'); go(0.6); ok('manual: stops turning', Math.hypot(...q.w) * D, 0, 14, 'deg/s'); }
  for (const m of ['easy', 'level', 'acro']) { const { q, go } = rig(spec, m, 3, true); let s = 7; const r = () => (s = s * 16807 % 2147483647) / 1073741823.5 - 1; let st = { ...S0 }, n = 0, mx = 0; go(12, () => { if (n++ % 250 === 0) st = { roll: r(), pitch: r(), yaw: r(), thr: (r() + 1) / 2 }; return st; }, () => { mx = Math.max(mx, Math.hypot(...q.w)); }); yes(`wild sticks in ${m}`, q.p[1] >= -0.05 && mx < 60, `turns at most ${mx.toFixed(0)} rad/s`); }
}

// ---------------------------------------------------------------- the flight in the jungle
async function jungle() {
  const root = new URL('..', import.meta.url).pathname; if (args.includes('--plain') || !fs.existsSync(root + 'js/grow/index.js')) { console.log('\nin the grey stand-in forest'); return (await import('../js/fly/stand-in.js')).growJungle({ seed: SEED }); }
  const file = root + 'assets/assets.json', meshes = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).meshes : {}, t = performance.now(), A = (await import('../js/grow/arenas.js')).ARENAS[arena]; if (!A) throw new Error(`no arena "${arena}": js/grow/arenas.js has the names`);
  const J = await (await import('../js/grow/index.js')).growJungle({ seed: SEED, meshes, arena }); console.log(`\nin ${arena === 'jungle' ? 'the jungle' : `the arena "${A.name}"`}: seed ${SEED}, grown in ${((performance.now() - t) / 1000).toFixed(1)} s, ${J.solids.n} solids, ${J.windows.length} windows`); return J;
}
const F = 1 / 60, rest = o => Object.assign(o.st, S0), fly = (f, sec, each) => { const n = Math.round(sec / F); for (let i = 0; i < n; i++) { if (each && each(i * F) === false) return; f.step(F); } };
// a robot on the tour's line in Easy, from point `at` of it
function robot(f, line, at, speed) { const a = line.pts[at], b = line.pts[(at + 12) % line.pts.length]; f.setFlight('easy'); rest(f); f.float(a, Math.atan2(a[0] - b[0], a[2] - b[2])); const r = new Racer(f.quad, f.pilot, line, { speed, skill: 1, at }); return () => { if (f.state === 'fly') Object.assign(f.st, r.step(F)); }; }
async function game() {
  const J = await jungle(), line = loopLine(J.tour), pathIn = (p, r) => { J.solids.near(...p, r, NB); return NB.some(s => s.mat !== 'leaf' && !s.off && Solids.push(s, ...p, r, NV) > 0); };
  console.log(`  tour ${line.len.toFixed(0)} m, windows by level: ${[1, 2, 3].map(l => J.windows.filter(w => w.level === l).length).join(' / ')}`);
  yes('the start is clear of everything by 0.5 m', !pathIn(J.spawn.p, 0.5)); yes('the start is over dry ground', J.height(J.spawn.p[0], J.spawn.p[2]) < J.spawn.p[1] - 0.5 && J.spawn.p[1] > J.waterY);

  // 1. the robot threads the windows, all the way round
  for (const speed of [4.5, 6]) {
    const f = new Flight(J, { flight: 'easy', sprung: true }); let hits = 0, worst = 0, crashes = [], eye = new Eye(), in_ = 0, frames = 0, near = 9; f.on = { hit: (v, mat) => { if (mat !== 'leaf') { hits++; worst = Math.max(worst, v); } }, crash: w => crashes.push(w + ' at ' + f.quad.p.map(v => v.toFixed(1)).join(', ')) }; const go = robot(f, line, nearestOn(line, J.spawn.p), speed); let top = 0;
    fly(f, line.len / speed * 2.2, () => { go(); top = Math.max(top, Math.hypot(...f.quad.v)); eye.chase(F, f.pose, f.quad, J.solids, 16 / 9); frames++; if (pathIn(eye.p, 0.05)) in_++; near = Math.min(near, eye.len); return f.found < J.windows.length || f.time < line.len / speed * 1.2; });
    console.log(`  robot at ${speed} m/s: ${f.time.toFixed(0)} s, top ${top.toFixed(1)} m/s, ${f.found} different windows, best streak ${f.best}, ${hits} touches (hardest ${worst.toFixed(1)} m/s), ${crashes.length} crashes ${crashes.slice(0, 4).join('; ')}`);
    ok(`robot at ${speed} m/s: windows in a row`, f.best, 8, 1e9); if (speed < 5) yes('  no hard hit', crashes.length === 0, crashes[0] || ''); yes('  the chase camera is never inside something hard', in_ === 0, `${in_} of ${frames} frames, nearest ${near.toFixed(2)} m`);
  }
  // 2. full forward from the start until something hard: tumble, then back at a safe spot, hanging, alive
  { let done = 0, tries = 0; for (let k = 0; k < 8; k++) { const f = new Flight(J, { flight: 'easy', sprung: true }), log = []; f.home = { p: [...line.pts[Math.floor(k / 8 * line.pts.length)]], yaw: k * 0.8, t: 0 }; f.start(); f.on = { crash: (w, v) => log.push([w, v, f.t]), back: w => log.push(['back', w, f.t, [...f.quad.p]]) }; fly(f, 14, () => { if (f.state === 'fly') { f.st.pitch = 1; f.pilot.speed = 14; } else rest(f); return log.length < 2; }); if (log.length >= 2) { tries++; const [c, b] = log, gap = b[2] - c[2]; if (b[0] === 'back' && gap > 0.4 && gap < 0.65 && f.state === 'hang' && !pathIn(f.quad.p, 0.3)) done++; } } ok('crashes that end hanging at a clear spot, of those tried', done / Math.max(1, tries), 1, 1); ok('  tried', tries, 3, 8); }
  // the same gap again after a crash: it counts as the first in a row, never as none (the chime has no note for that)
  { const f = new Flight(J, { flight: 'easy', sprung: true }), w = J.windows[0], at = s => w.c.map((v, i) => v + w.n[i] * s); let n = -1; f.on = { window: () => { n = f.streak; } }; f.t = 20; f.lastWin = w.id; f.lastWinT = 5; f.streak = 0; f.bump = 9; f._last = at(-0.3); f.quad.p = at(0.3); f._windows(); ok('the same gap after a crash is one in a row', n, 1, 1); }
  // 3. out of the area: the video fades, then it is lost and you are put back inside
  { const f = new Flight(J, { flight: 'easy', sprung: true }); f.home = { p: [0, f.top - 6, PLAY - 12], yaw: Math.PI, t: 0 }; f.start(); let mid = 0, out = null; f.on = { crash: w => { out = w; } }; fly(f, 12, () => { if (f.state === 'fly') f.st.pitch = 1; if (f.signal > 0.3 && f.signal < 0.7) mid++; return f.state === 'fly' || f.state === 'hang' && !out || f.state === 'lost'; }); yes('leaving the area loses the video', out === 'range', out); yes('  and fades it first', mid > 10, mid + ' frames'); ok('  put back inside', Math.hypot(f.quad.p[0], f.quad.p[2]), 0, PLAY, 'm'); }
  // 4. water
  { let w = null; for (let x = -PLAY * 0.8; x < PLAY * 0.8 && !w; x += 1.5) for (let z = -PLAY * 0.8; z < PLAY * 0.8; z += 1.5) if (J.height(x, z) < J.waterY - 0.12 && !pathIn([x, J.waterY + 0.7, z], 0.5)) { w = [x, J.waterY + 0.7, z]; break; }
    if (J.winter) {      // ice: let it sink onto the stream with the stick down, then drop it from 0.9 m with the motors idling. It must lie on the ice, whole, and no water may be told
      console.log('  winter: "there is water to fall into" is left out, the stream is ice'); if (!w) yes('there is ice to land on', false); else for (const [drop, name] of [[0, 'a landing on the ice holds'], [1, 'a drop onto the ice from 0.9 m holds']]) {
        const f = new Flight(J, { flight: drop ? 'acro' : 'easy', sprung: true }), mats = {}; f.home = { p: drop ? [w[0], J.waterY + 0.9 + 0.1, w[2]] : w, yaw: 0, t: 0 }; f.start(); let out = null, low = 9; f.on = { crash: c => { out = out || c; }, hit: (v, mat) => { mats[mat] = (mats[mat] || 0) + 1; } }; fly(f, 6, () => { f.st.thr = 0; low = Math.min(low, f.quad.p[1] - J.waterY); return !out; });
        yes(name, !out && f.state === 'fly' && low > -0.02 && f.quad.p[1] - J.waterY < 0.2 && f.quad.contact > 0, `${out ? 'ended by ' + out : 'no crash'}, lowest ${low.toFixed(3)} m over the ice, lies ${(f.quad.p[1] - J.waterY).toFixed(3)} m over it, touched ${JSON.stringify(mats)}`); if (drop) yes('  and it is heard as ice', mats.ice > 0 && !mats.ground, JSON.stringify(mats));
      }
    } else if (!w) yes('there is water to fall into', false); else { const f = new Flight(J, { flight: 'easy', sprung: true }); f.home = { p: w, yaw: 0, t: 0 }; f.start(); let out = null; f.on = { crash: c => { out = c; } }; fly(f, 6, () => { f.st.thr = 0; return !out; }); yes('water loses the video', out === 'water', out); } }
  // 5. a real throttle: it hangs until the stick is at the hover
  { const f = new Flight(J, { flight: 'level', radio: true }); f.st.thr = 0; fly(f, 2); yes('Angle on a radio waits for the throttle', f.state === 'hang'); const h = f.hoverStick(); f.st.thr = h + 0.03; fly(f, 0.1); yes('  and lets go at the hover', f.state === 'fly', 'stick ' + h.toFixed(2)); const y = f.quad.p[1]; fly(f, 1, () => { f.st.thr = f.hoverStick(); }); ok('  without a drop', Math.abs(f.quad.p[1] - y), 0, 0.4, 'm'); }
  // 6. ten minutes of random sticks in every mode and with every propeller
  { let s = 99; const r = () => (s = s * 16807 % 2147483647) / 1073741823.5 - 1, f = new Flight(J, { flight: 'easy', sprung: true }), n = {}, t0 = performance.now(); let bad = 0, at = 0, win = 0, far = 0; f.on = { crash: w => { n[w] = (n[w] || 0) + 1; }, window: () => win++ };
    fly(f, 600, t => { if (t >= at) { at = t + 0.3 + Math.abs(r()); f.st.roll = r(); f.st.pitch = 0.4 + r() * 0.6; f.st.yaw = r() * 0.6; f.st.thr = clamp01(0.5 + r() * 0.5); if (Math.abs(r()) < 0.05) { f.setFlight(['easy', 'level', 'acro'][Math.floor((r() + 1) * 1.4999)]); f.setBlades(2 + Math.floor((r() + 1) * 1.4999)); } } const p = f.pose; if (!Number.isFinite(p.p[0] + p.p[1] + p.p[2] + p.q[0] + p.q[1] + p.q[2] + p.q[3])) bad++; if (J.height(p.p[0], p.p[2]) - p.p[1] > 0.1) far++; });
    const ms = performance.now() - t0; yes('10 minutes of random sticks: no bad numbers', !bad && !f.healed, `${bad} bad frames, ${f.healed || 0} healed; crashes ${JSON.stringify(n)}, ${win} windows by luck`); ok('  frames under the ground', far, 0, 0); ok('  the sums take, a frame', ms / 36000, 0, 1.5, 'ms'); }
}

if (!only || only === 'physics') { for (const n of [3, 2, 4]) physics(n); cruiser(); }
if (!only || only === 'game') await game();
console.log(fails ? `\n${fails} FAILED` : '\nall ok'); process.exitCode = fails ? 1 : 0;
