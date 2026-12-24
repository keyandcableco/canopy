// The long-range craft beside today's five inch, flown by the game's physics. node craft.mjs
import { LR, LR2P, CRAFT, RIVAL, LongQuad, Quad, Pilot, Solids, derive, LIION } from './spec-lr.mjs';
const DT = 1 / 1000, D = 180 / Math.PI, S0 = { roll: 0, pitch: 0, yaw: 0, thr: 0.5 }, tilt = q => Math.acos(Math.min(1, q.up([0, 0, 0])[1])) * D, rpm = w => w * 60 / 2 / Math.PI;
const f1 = (v, n = 1) => v.toFixed(n).padStart(6);
function rig(spec, mode, o = {}) { const w = { solids: new Solids(), gravity: 9.81, wind: o.wind || null }, q = new LongQuad(spec, w, { tl: o.tl || 0 }).begin(), f = new Pilot(q); q.endless = false; q.soc = o.soc || 0.6; q.vb = q.voc(); q.place(0, 200, 0, 0); q.armed = true; f.mode = mode; f.reset(); q.mw.fill(q.d.hoverW); const hold = q.soc;
  const go = (sec, st, each) => { const n = Math.round(sec / DT); for (let i = 0; i < n; i++) { const s = typeof st === 'function' ? st(i * DT) : { ...S0, ...st }; f.step(DT, s); q.step(DT, f.out); if (!o.drain) q.soc = hold; if (each) each(i * DT); if (q.bad) { console.log('BAD NUMBERS'); return; } } }; return { q, f, go }; }

// 1. the motor and prop against the bench table they were taken from
{ const s = LR, d = derive(s); console.log('motor and prop against T-Motor 2807 KV1250 + 7.5x4.6x3 (model / table)');
  for (const [u, V, I, n, T, P] of [[0.3, 22.22, 2.64, 6628, 353, 39], [0.4, 22.17, 5.46, 8556, 604, 83], [0.5, 22.09, 9.69, 10340, 887, 147], [0.7, 21.89, 20.96, 13186, 1463, 310], [1, 21.46, 44.32, 15966, 2178, 551]]) {
    const w = n * 2 * Math.PI / 60, Tm = d.kT * w * w * 1000 / 9.81, Q = d.kQ * w * w, Im = Q / d.Ke + d.I0, Pm = d.Ke * w * Im + d.R * Im * Im;      // electrical power into the motor at that speed
    console.log(`  ${n} rpm: thrust ${Tm.toFixed(0)} / ${T} g   volts x amps ${Pm.toFixed(0)} / ${(V * I).toFixed(0)} W   g per W ${(Tm / Pm).toFixed(1)} / ${(T / (V * I)).toFixed(1)}`); } }

// 2. on paper
for (const [name, s] of [['5 inch', CRAFT.spec], ['7 inch 6S1P', LR], ['7 inch 6S2P', LR2P], ['rival 9 inch', RIVAL.spec]]) { const d = derive(s), I = 4 * (d.kQ * d.hoverW ** 2 / d.Ke + d.I0) * d.hoverU + (s.batt.aux || 0); console.log(`${name.padEnd(13)} ${(s.mass * 1000).toFixed(0)} g  thrust/weight ${d.twr.toFixed(2)}  hover ${(d.hoverU * 100).toFixed(0)}% duty, ${rpm(d.hoverW).toFixed(0)} rpm (blades ${(d.hoverW / 2 / Math.PI * s.prop.n).toFixed(0)} Hz), full ${rpm(d.fullW).toFixed(0)} rpm, ${I.toFixed(1)} A hovering, motor time ${(d.tau * 1000).toFixed(0)} ms, disc load ${(s.mass * 9.81 / 4 / d.A).toFixed(0)} N/m2`); }

// 3. level flight at a steady speed: lean, amps, mAh a minute and a km
function cruise(spec, V, tl) { const { q, f, go } = rig(spec, 'easy', { tl }); f.speed = Math.max(V, 0.01); f.tilt = 70; go(14, { pitch: V > 0 ? 1 : 0 }); let a = 0, n = 0, l = 0, v = 0, vb = 0; go(4, { pitch: V > 0 ? 1 : 0 }, () => { a += q.amps; l += tilt(q); v += Math.hypot(q.v[0], q.v[2]); vb += q.vb; n++; }); return { a: a / n, l: l / n, v: v / n, vb: vb / n, y: q.p[1] - 200, thr: Math.max(...q.u) }; }
for (const [name, s, tl] of [['5 inch, today', CRAFT.spec, 0], ['7 inch 6S1P, physics as it is', LR, 0], ['7 inch 6S1P, with translational lift 0.45', LR, 0.45], ['7 inch 6S2P, physics as it is', LR2P, 0], ['7 inch 6S2P, with translational lift 0.45', LR2P, 0.45]]) {
  const use = s.batt.mah * (s.batt.chem ? 0.85 : 0.8); console.log(`\n${name}: usable ${use.toFixed(0)} mAh\n   km/h   m/s  lean   amps  watts  mAh/km  minutes   km    max duty`); let best = null;
  for (const V of [0, 5, 8, 10, 12, 15, 18, 20, 22, 25, 30, 35]) { const c = cruise(s, V, tl); if (V && Math.abs(c.v - V) > 1.5) { console.log(`   ${V} m/s: not reached (${c.v.toFixed(1)})`); break; } const pk = c.v > 0.5 ? c.a / 3.6 * 1000 / c.v : NaN, min = use / 1000 / c.a * 60, km = c.v * min * 60 / 1000; if (c.v > 0.5 && (!best || km > best.km)) best = { v: c.v, km, min }; console.log(` ${f1(c.v * 3.6, 0)} ${f1(c.v)} ${f1(c.l, 0)} ${f1(c.a)} ${f1(c.a * c.vb, 0)} ${f1(pk, 0)}  ${f1(min)}  ${f1(km)}   ${f1(c.thr, 2)}`); }
  console.log(`   farthest: ${best.km.toFixed(1)} km at ${(best.v * 3.6).toFixed(0)} km/h, ${best.min.toFixed(0)} min`);
}

// 4. how it handles beside the five inch
console.log('\nhandling');
for (const [name, s] of [['5 inch', CRAFT.spec], ['7 inch 6S1P', LR], ['7 inch 6S2P', LR2P], ['rival 9 inch', RIVAL.spec]]) {
  const o = []; const soc = 0.8;
  { let best = 0, at = 0; for (let a = 45; a <= 81; a += 6) { const { q, f, go } = rig(s, 'level', { soc }); f.tilt = a; go(9, { pitch: 1, thr: 1 }); const v = Math.hypot(q.v[0], q.v[2]); if (q.v[1] > -0.6 && v > best) { best = v; at = a; } } o.push(`top level ${(best * 3.6).toFixed(0)} km/h`); }
  { const { q, go } = rig(s, 'level', { soc }); go(5, { thr: 1 }); o.push(`climb ${q.v[1].toFixed(0)} m/s`); }
  { const { q, go } = rig(s, 'acro', { soc }); go(0.5, { thr: 0.4 }); let a = 0, t45 = -1, t90 = -1; go(1, { roll: 1, thr: 0.4 }, t => { a += -q.w[2] * DT * D; if (t45 < 0 && a > 45) t45 = t; if (t90 < 0 && a > 90) t90 = t; }); o.push(`full stick to 45 deg ${(t45 * 1000).toFixed(0)} ms, 90 deg ${(t90 * 1000).toFixed(0)} ms`); }
  { const { q, go } = rig(s, 'level', { soc }); go(1, { thr: 0.4 }); let t = -1, lim = s.fc.tilt; go(1.5, { roll: 1, thr: 0.4 }, x => { if (t < 0 && tilt(q) > lim * 0.9) t = x; }); o.push(`Angle: leans to ${lim} in ${(t * 1000).toFixed(0)} ms`); }
  for (const V of [10, 15, 20]) { const { q, f, go } = rig(s, 'easy', { soc }); f.speed = V; f.tilt = 60; go(10, { pitch: 1 }); const v0 = Math.hypot(q.v[0], q.v[2]); f.tilt = s.fc.tilt; const p = [...q.p], y = q.p[1]; let stop = -1, dst = 0, hi = 0; f.speed = 1; go(8, { pitch: 0 }, t => { hi = Math.max(hi, q.p[1] - y); if (stop < 0 && Math.hypot(q.v[0], q.v[2]) < 0.5) { stop = t; dst = Math.hypot(q.p[0] - p[0], q.p[2] - p[2]); } }); o.push(`stop from ${v0.toFixed(0)} m/s: ${stop.toFixed(1)} s, ${dst.toFixed(0)} m`); }
  { const { q, f, go } = rig(s, 'easy', { soc }); f.speed = 15; f.tilt = 60; f.yawMax = 60; go(10, { pitch: 1 }); let yaw0 = q.heading(), x0 = 1e9, x1 = -1e9, lean = 0; go(6, { pitch: 1, yaw: 1 }, () => { x0 = Math.min(x0, q.p[0]); x1 = Math.max(x1, q.p[0]); lean = Math.max(lean, tilt(q)); }); o.push(`turning 60 deg/s at 15 m/s: circle ${(x1 - x0).toFixed(0)} m across, lean ${lean.toFixed(0)}`); }
  console.log('  ' + name + '\n     ' + o.join('\n     '));
}

// 5. a whole pack at a steady cruise, really flown, to 3.0 V a cell under load
for (const [name, s, V, tl] of [['7 inch 6S1P', LR, 15, 0], ['7 inch 6S2P', LR2P, 16, 0]]) { const { q, f } = rig(s, 'easy', { soc: 1, drain: true, tl }); f.speed = V; f.tilt = 60; let t = 0, km = 0; const st = { ...S0, pitch: 1 }, log = []; while (q.vb / 6 > 3.0 && t < 4200) { f.step(DT, st); q.step(DT, f.out); t += DT; km += Math.hypot(q.v[0], q.v[2]) * DT / 1000; if (Math.abs(t / 300 - Math.round(t / 300)) < DT / 600) log.push(`${Math.round(t / 60)} min ${q.vb.toFixed(1)} V ${((1 - q.soc) * s.batt.mah).toFixed(0)} mAh`); } console.log(`\n${name} at ${V} m/s from full to 3.0 V a cell: ${(t / 60).toFixed(1)} min, ${km.toFixed(1)} km, ${((1 - q.soc) * s.batt.mah).toFixed(0)} mAh, ${((1 - q.soc) * s.batt.mah / km).toFixed(0)} mAh/km\n   ${log.join('; ')}`); }
