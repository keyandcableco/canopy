// node tools/test-fight.mjs [craft | nav | fights] [--arena id] [--seeds n] [--rival id] [--player id] [--jobs n] [--log]: the dogfight without a picture.
//   craft    the rival's machine: hover, climb, speed, stopping, turning, wild sticks (js/fight/rival-spec.js)
//   nav      its map of the open air against the real solids, how long it takes to make, the search for a way round
//   fights   whole fights in the jungle of seed 7 against scripted people. They see late, their hands are slow and shaky, and they act through sticks and triggers only.
//            beginner  Easy, about 5 m/s, wanders and turns after what it sees     decent  Easy at 7 m/s, chases, runs for the window when a missile comes     good  Angle, about 11 m/s
// Prints what a fight is like and checks it. Exit code 1 if anything fails. --seeds: fights of each pairing (24; with 8 the share of fights won is mostly luck). --from: the first of them (1): others than the ones it was tuned on. --log: what happens, line by line (for one pairing)
// --arena: any name in js/grow/arenas.js (the jungle without it). The rivals were tuned in the jungle, so every other arena gets the same wider bounds (`home` below)
import fs from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { RIVAL } from '../js/fight/rival-spec.js';
import { Fight, RIVALS, RULES } from '../js/fight/fight.js';
import { Nav, Scout, Helm } from '../js/fight/nav.js';
import { Flight, thrFor } from '../js/fly/flight.js';
import { Quad, derive } from '../js/fly/physics.js';
import { Pilot } from '../js/fly/pilot.js';
import { Solids } from '../js/fly/collide.js';
import { growJungle } from '../js/grow/index.js';
import { ARENAS } from '../js/grow/arenas.js';
import { PLAY, SEED } from '../js/const.js';
const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : args[i + 1]; }, only = isMainThread && args[0] && !args[0].startsWith('-') ? args[0] : '', D2R = Math.PI / 180, R2D = 1 / D2R, F60 = 1 / 60, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
let fails = 0; const ok = (name, v, lo, hi, unit = '') => { const good = v >= lo && v <= hi; if (!good) fails++; console.log(`  ${good ? 'ok  ' : 'FAIL'} ${name.padEnd(58)} ${v.toFixed(2).padStart(8)} ${unit.padEnd(6)} (${lo} to ${hi})`); };
const grow = () => growJungle({ seed: SEED, arena: (isMainThread ? opt('arena', 'jungle') : (a => a.includes('--arena') ? a[a.indexOf('--arena') + 1] : 'jungle')(workerData.args)), meshes: JSON.parse(fs.readFileSync(new URL('../assets/assets.json', import.meta.url), 'utf8')).meshes });

// ---------------------------------------------------------------- the machine
const S0 = { roll: 0, pitch: 0, yaw: 0, thr: 0.5 }, tilt = q => Math.acos(Math.min(1, q.up([0, 0, 0])[1])) * R2D;
function craft() {
  const spec = RIVAL.spec, d = derive(spec), C = RIVAL.check, rig = (mode, o = {}) => { const w = { solids: new Solids(), gravity: 9.81, wind: null }, q = new Quad(spec, w), f = new Pilot(q); q.place(0, 200, 0, 0); q.armed = true; f.mode = mode; f.reset(); Object.assign(f, o); q.mw.fill(q.d.hoverW); return { q, f, go: (sec, st, each) => { for (let i = 0, n = Math.round(sec * 1000); i < n; i++) { f.step(0.001, typeof st === 'function' ? { ...S0, ...st(i / 1000) } : { ...S0, ...st }); q.step(0.001, f.out); if (each) each(i / 1000); } } }; };
  console.log(`\nthe rival's machine: ${spec.mass} kg, hover ${(d.hoverW * 9.549).toFixed(0)} rpm at ${(d.hoverU * 100).toFixed(0)}%, ${(d.fullT / 9.81).toFixed(2)} kg of push a motor, motor time ${(d.tau * 1000).toFixed(0)} ms`);
  ok('thrust to weight', d.twr, ...C.twr); ok('hover stick', (d.hoverU - spec.fc.idle) / (1 - spec.fc.idle), ...C.hover);
  { const { q, go } = rig('easy'); go(3); let mx = 0; go(4, {}, () => { mx = Math.max(mx, Math.hypot(...q.w)); }); ok('hovers still: turns at', mx, 0, 0.05, 'rad/s'); }
  { const { q, go } = rig('easy', { speed: 18, tilt: 50, climb: 7 }); go(1); go(5, { pitch: 1 }); ok('level speed, asked for 18', -q.v[2], ...C.top, 'm/s'); let stop = 9, y0 = q.p[1], dy = 0; go(4, {}, t => { if (stop > 8 && Math.abs(q.v[2]) < 0.5) stop = t; dy = Math.max(dy, Math.abs(q.p[1] - y0)); }); ok('  stops in', stop, ...C.stop16, 's'); ok('  height kept', dy, 0, 0.5, 'm'); go(2, { thr: 1 }); ok('climbs at', q.v[1], 6, 9, 'm/s'); }
  { const { q, go } = rig('easy', { speed: 10, tilt: 50, yawMax: 180 }); go(4, { pitch: 1 }); const z = q.p[2]; go(3, () => { const h = q.heading(), a = -Math.PI / 2, x = -Math.sin(a), k = -Math.cos(a); return { roll: x * Math.cos(h) - k * Math.sin(h), pitch: -x * Math.sin(h) - k * Math.cos(h), yaw: clamp((h - a) * 1.2, -1, 1) }; }); ok('a right angle at 10 m/s carries it on', z - q.p[2], ...C.turn, 'm'); }
  for (const m of ['easy', 'level', 'acro']) { const { q, go } = rig(m); let s = 7, n = 0, mx = 0, st = S0; const r = () => (s = s * 16807 % 2147483647) / 1073741823.5 - 1; go(12, () => { if (n++ % 250 === 0) st = { roll: r(), pitch: r(), yaw: r(), thr: (r() + 1) / 2 }; return st; }, () => { mx = Math.max(mx, Math.hypot(...q.w)); }); ok(`wild sticks in ${m}: turns at most`, mx, 1, 16, 'rad/s'); }
  { const { q, go } = rig('easy', { speed: 14, tilt: 48 }); q.wear[3] = 0.65; go(1); let mx = 0; go(3, { pitch: 1 }, () => { mx = Math.max(mx, Math.hypot(...q.w)); }); ok('still flies on a chipped propeller: turns at most', mx, 0, 11, 'rad/s'); }
}

// ---------------------------------------------------------------- the map
function maps(J) {
  const ms = [0, 1, 2].map(() => new Nav(J).ms), N = Nav.of(J), S = J.solids, NB = [], V = [0, 0, 0]; let sd = 5; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647, exact = (x, y, z, R = 3) => { S.near(x, y, z, R, NB); let b = R; for (const s of NB) if (s.mat !== 'leaf') { const d = Solids.push(s, x, y, z, R, V); if (d > 0) b = Math.min(b, R - d); } return b; };
  console.log(`\nthe map: ${N.n} x ${N.ny} x ${N.n} cells, made in ${ms.map(v => v.toFixed(0)).join(', ')} ms`); ok('making it, the middle one of three', ms.sort((a, b) => a - b)[1], 0, 400, 'ms');
  let err = [], bad = 0; for (let i = 0; i < 20000; i++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * (PLAY - 8), x = Math.cos(a) * r, z = Math.sin(a) * r, y = N.floor(x, z) + 1 + rnd() * 12, e = exact(x, y, z), c = N.clear(x, y, z); if (e < 1.5) err.push(Math.abs(c - e)); if (e < 0.45 && c > 0.8) bad++; } err.sort((a, b) => a - b); ok('wrong by, near wood, 95 of 100 points', err[Math.floor(err.length * 0.95)], 0, 0.25, 'm'); ok('points it calls open where the machine would touch', bad, 0, 2);
  const P = new Scout(N), spot = () => { for (;;) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 78, p = [Math.cos(a) * r, 0, Math.sin(a) * r]; p[1] = N.floor(p[0], p[2]) + 1.5 + rnd() * 8; if (N.clear(...p) > 1.1) return p; } }; let n = 0, found = 0, worst = 0; while (n < 120) { const a = spot(), b = spot(); if (Math.hypot(a[0] - b[0], a[2] - b[2]) > 45) continue; n++; P.seek(a, b); while (P.state === 'busy') { const t = performance.now(); P.search(110); worst = Math.max(worst, performance.now() - t); } if (P.state === 'found') found++; } ok('ways round found, of 120', found, 118, 120); console.log(`       the longest bit of a search in one frame: ${worst.toFixed(2)} ms`);
}

// ---------------------------------------------------------------- the people
// react: seconds until the eyes reach the hands. off: degrees the nose wanders. yaw: how much of full rudder they dare. speed: m/s. fear: how often a missile makes them run for the window, hears: or already the lock before it. keep: metres they hang back
// eyes: seconds on the rival, then on the trees they are flying through
// late: seconds before they turn after a rival they lost. turnBack: turn on the rival when shot at. slew: how fast the sticks move (full travel a second)
const PEOPLE = {
  beginner: { flight: 'easy', react: 0.35, off: 7, yaw: 0.62, speed: 5, fear: 0.35, hears: 0, keep: 7, late: 1.4, eyes: [2.6, 1.8], turnBack: false, slew: 4, jitter: 0.16, soft: 0.45, lockWait: 0.8 },
  decent: { flight: 'easy', react: 0.25, off: 3.5, yaw: 0.9, speed: 7, fear: 0.9, hears: 0.6, keep: 8, late: 0.5, eyes: [3.5, 0.9], turnBack: true, slew: 7, jitter: 0.07, soft: 0.5, lockWait: 0.4 },
  good: { flight: 'level', react: 0.21, off: 2.2, yaw: 0.8, speed: 10, fear: 0.95, hears: 0.7, keep: 9, late: 0.3, eyes: [4.5, 0.6], turnBack: true, slew: 9, jitter: 0.05, soft: 0.55, lockWait: 0.3 }
};
class Person {
  constructor(F, flight, who, seed) { this.F = F; this.f = flight; this.o = PEOPLE[who]; this.nav = Nav.of(F.J); this.helm = new Helm(this.nav, 0.22, { soft: this.o.soft, edge: PLAY - 3, low: 0.9 }); this.scout = new Scout(this.nav); this.sd = seed * 7919 % 2147483646 + 1; this.ring = Array.from({ length: 64 }, () => ({ p: [0, 0, 0], v: [0, 0, 0], sees: false, track: false, lock: false, held: false, threat: null, hurt: -99 })); this.n = 0; this.w = [0, 0, 0]; this.u = [0, 0, 0]; this.e = [0, 0, 0, 0]; this.last = [0, 0, 0]; this.lost = 9; this.t = 0; this.hands = { guns: false, missile: false, auto: false, tilt: 15 }; this.way = null; this.tick = 0; this.head = flight.quad.heading(); this.run = null; this.wayI = -1; this.stuck = 0; this.eyes = 2; this.ey = 1; }
  rnd() { return (this.sd = this.sd * 16807 % 2147483647) / 2147483647; }
  step(dt) {
    const F = this.F, me = F.me, foe = F.foe, o = this.o, q = this.f.quad, st = this.f.st, H = this.hands; this.t += dt; const a = this.ring[this.n++ % 64]; for (let i = 0; i < 3; i++) { a.p[i] = foe.p[i]; a.v[i] = foe.v[i]; } a.sees = me.sees && foe.flying; a.track = me.track; a.lock = me.locked; a.held = foe.locked; a.threat = me.threat; a.hurt = me.hurtT; const b = this.ring[Math.max(0, this.n - 1 - Math.round(o.react * 60)) % 64];
    const psi = q.heading(), p = q.p, v = q.v; if (this.f.state !== 'fly') { this.wayI = -1; this.run = null; this.head = psi; st.roll = st.pitch = st.yaw = 0; st.thr = 0.5; H.guns = H.missile = false; this.helm.reset(); return H; }
    let dx = b.p[0] - p[0], dz = b.p[2] - p[2]; const dir = Math.atan2(-dx, -dz), off = Math.abs(wrap(dir - psi)), inView = b.sees && off < 0.95 && this.eyes > 0; if ((this.eyes -= dt) < -o.eyes[1] * this.ey) { this.ey = 0.6 + 0.8 * this.rnd(); this.eyes = o.eyes[0] * (0.6 + 0.8 * this.rnd()); } if (inView) { this.lost = 0; for (let i = 0; i < 3; i++) this.last[i] = b.p[i]; } else this.lost += dt; const L = this.last, w = this.w;
    const k = Math.min(1, dt * 1.7), n = Math.sqrt(k) * 1.9; for (let i = 0; i < 4; i++) this.e[i] += (this.rnd() + this.rnd() - 1) * n - this.e[i] * k;
    // where to
    let V = o.speed, want = psi, tx = 0, ty = 0, tz = 0; dx = L[0] - p[0]; const dy = L[1] - p[1]; dz = L[2] - p[2]; const d = Math.hypot(dx, dy, dz) || 1;
    if (b.threat && b.threat !== this.dared) { this.dared = b.threat; this.run = this.rnd() < o.fear && me.exit ? me.exit : null; this.side = 0; } if (b.held && !this.was) { if (this.rnd() < o.hears && me.exit && !this.run) { this.run = me.exit; this.side = 0; this.mending = this.t + 4; } } this.was = b.held; if (this.run && !b.threat && !this.mending) this.run = null;
    if (!this.run && !b.threat && me.hull < 55 && me.exit && o.turnBack && this.t > (this.mend || 0)) { this.mend = this.t + 14; this.run = me.exit; this.mending = this.t + 6; } if (this.run && this.mending && this.t > this.mending) { this.mending = 0; this.run = null; }
    if (this.run) {      // the window: line up in front of it, then through
      const W = this.run, s0 = (p[0] - W.c[0]) * W.n[0] + (p[1] - W.c[1]) * W.n[1] + (p[2] - W.c[2]) * W.n[2]; if (!this.side) this.side = s0 > 0 ? 1 : -1; const s = s0 * this.side, lx = p[0] - W.c[0] - W.n[0] * s0, ly = p[1] - W.c[1] - W.n[1] * s0, lz = p[2] - W.c[2] - W.n[2] * s0, l = Math.hypot(lx, ly, lz), at = (l < 0.7 + s * 0.4 ? s - 2.4 : 3) * this.side; if (s < -1.5) { this.run = null; this.dared = b.threat; }
      tx = W.c[0] + W.n[0] * at - p[0]; ty = W.c[1] + W.n[1] * at - p[1]; tz = W.c[2] + W.n[2] * at - p[2]; const m = Math.hypot(tx, ty, tz) || 1; tx *= V / m; ty *= V / m; tz *= V / m; want = Math.atan2(-tx, -tz); this.helm.soft = 0.15;
    } else {
      this.helm.soft = o.soft; if (this.lost < 1.2 && this.eyes > 0) { const kd = clamp((d - o.keep) * 0.7, -0.6, 1); tx = dx / d * V * kd; ty = dy / d * V * 0.8 + clamp(dy, -1, 1); tz = dz / d * V * kd; want = Math.atan2(-dx, -dz); }      // after it, nose on it
      else if (this.lost > o.late + 1.2 || o.turnBack && b.hurt > F.t - 1.5) { const a = Math.atan2(-(b.p[0] - p[0]), -(b.p[2] - p[2])); want = a; const c = Math.cos(wrap(a - psi)); tx = -Math.sin(psi) * V * (c > 0.3 ? 1 : 0.5); tz = -Math.cos(psi) * V * (c > 0.3 ? 1 : 0.5); if (c > 0.6) { tx = -Math.sin(a) * V; tz = -Math.cos(a) * V; ty = clamp(b.p[1] - p[1], -1.5, 1.5); } }      // the arrow at the edge of the picture says where it is
      else { tx = -Math.sin(this.head) * V; tz = -Math.cos(this.head) * V; want = this.head; } if (this.lost < 0.1) this.head = psi; const r = Math.hypot(p[0], p[2]); if (r > PLAY - 8) { tx -= p[0] / r * V; tz -= p[2] / r * V; if (this.lost > 1) want = Math.atan2(p[0], p[2]); }
    }
    if (p[1] > this.nav.floor(p[0], p[2]) + 13) ty = Math.min(ty, -1);
    // hands: a new decision ten times a second, on a stick that takes its time
    if ((this.tick -= dt) <= 0) { this.tick = 0.1; w[0] = tx + this.e[0] * o.jitter * V; w[1] = ty + this.e[1] * o.jitter * V * 0.5; w[2] = tz + this.e[2] * o.jitter * V; const u = this.helm.steer(p, v, w, 6.5); for (let i = 0; i < 3; i++) this.u[i] = u[i]; if (this.helm.blocked && !this.run) this.stuck += 0.1; else this.stuck = Math.max(0, this.stuck - 0.05); if (this.stuck > 0.9) { this.stuck = 0; this.head = psi + (this.rnd() < 0.5 ? 1 : -1) * 1.4; this.lost = Math.max(this.lost, 1.3 - o.late); } }
    const u = this.u, sn = Math.sin(psi), cs = Math.cos(psi), R = u[0] * cs - u[2] * sn, P = -u[0] * sn - u[2] * cs, m = o.slew * dt, go = (k, x) => { st[k] += clamp(x - st[k], -m, m); }; const e = wrap(want + this.e[3] * o.off * D2R - psi), y = clamp(-e * 2.2, -o.yaw, o.yaw);
    if (o.flight === 'easy') { const S = q.spec.fc.easySpeed, C = q.spec.fc.easyClimb, c = clamp(u[1] / (u[1] > 0 ? C : C * 0.7), -1, 1); go('roll', clamp(R / S, -1, 1)); go('pitch', clamp(P / S, -1, 1)); go('yaw', y); go('thr', 0.5 + 0.5 * (Math.abs(c) < 0.05 ? 0 : Math.sign(c) * (0.12 + 0.88 * Math.abs(c)))); }
    else {      // Angle: the sticks lean it, the throttle is the pilot's own
      const vr = v[0] * cs - v[2] * sn, vf = -v[0] * sn - v[2] * cs, lim = q.spec.fc.tilt * D2R, A = this.lost < 0.5 ? 5.5 : 9, ar = clamp((R - vr) * 1.7 + R * 0.28, -9, 9), af = clamp((P - vf) * 1.5 + P * 0.28, -A, A); go('roll', clamp(Math.atan(ar / 9.81) / lim, -1, 1)); go('pitch', clamp(Math.atan(af / 9.81) / lim, -1, 1)); go('yaw', clamp(-e * 0.9, -0.62, 0.62)); const up = q.up([0, 0, 0])[1]; go('thr', thrFor(q, this.f.pilot, clamp((1 + clamp((u[1] - v[1]) * 2.6, -7, 7) / 9.81) / clamp(up, 0.5, 1), 0.1, 4)));
    }
    H.guns = b.track && this.eyes > 0 && me.jam <= 0 && me.heat < 0.9; H.missile = false; if (b.lock) { this.lockT = (this.lockT || 0) + dt; if (this.lockT > o.lockWait) { H.missile = true; this.lockT = -1; } } else this.lockT = 0; return H;
  }
}

// ---------------------------------------------------------------- one fight
// clock: a list that gets the milliseconds of every frame
function play(J, rival, who, seed, log, clock) {
  const o = PEOPLE[who], fl = new Flight(J, { flight: o.flight, sprung: true }), F = new Fight(J, fl, { rival, goal: 5, damage: 'parts', seed: seed * 104729 + 17 }), P = new Person(F, fl, who, seed), me = F.me, foe = F.foe, say = (...a) => { if (log) console.log(`  ${F.time.toFixed(1).padStart(6)}`, ...a); };
  const R = { rival, who, seed, time: 0, me: 0, foe: 0, nose: 0, near: 0, live: 0, out: 0, crash: 0, crashHit: 0, meCrash: 0, meCrashHit: 0, launched: 0, shaken: 0, struck: 0, wood: 0, sent: 0, sentHit: 0, sentShaken: 0, sentWood: 0, hitMe: 0, hitFoe: 0, shotMe: 0, shotFoe: 0, bad: 0, low: 0, far: 0, high: 0, ms: 0, frames: 0, moods: {}, kill: [], tail: 0, speed: 0, top: 0, windows: 0, by: {}, gaps: [], fair: 0, held: 0, itFair: 0, itHeld: 0 }; let gone = 0, lastPoint = 0, on = 0, fired = 0;
  F.on = e => {
    const w = e.who === me ? 'you' : 'it'; if (e.is === 'crash') { if (e.who === foe) { if (e.why === 'hit' || e.why === 'down') R.crash++; say('it crashes:', e.why, foe.p.map(v => v.toFixed(1)).join(' '), 'mood', F.brain.crashMood || F.brain.mood); } else { R.meCrash++; say('you crash:', e.why); } }
    if (e.is === 'down') { const k = w + ' ' + e.how; R.by[k] = (R.by[k] || 0) + 1; R.gaps.push(F.time - lastPoint); lastPoint = F.time; if (e.how === 'crash') e.who === foe ? R.crashHit++ : R.meCrashHit++; if (e.who === foe && e.how !== 'crash') R.kill.push([on, fired, e.how]); if (e.who === foe) on = fired = 0; say(w, 'down by', e.how, `${me.score}:${foe.score}`); }
    if (e.is === 'launch') { e.who === foe ? R.launched++ : R.sent++; say(w, e.who === me ? 'send a missile' : 'sends a missile', F.brain.mood); } if (e.is === 'shaken') { e.who === me ? R.shaken++ : R.sentShaken++; say(w, 'shake it off'); } if (e.is === 'boom') { if (e.who === foe) { if (e.why === 'hit') R.struck++; else if (e.why === 'wood') R.wood++; } else if (e.why === 'hit') R.sentHit++; else if (e.why === 'wood') R.sentWood++; say('missile of', w, e.why); } if (e.is === 'supply' && e.who === foe) { R.windows++; say('it threads a window:', e.got.join(' ')); }
  };
  fl.on = { crash: w => F.crashed(me, w), back: () => F.returned(me), window: w => F.threaded(me, w) };
  // the clock on its brain and its physics
  const b0 = F.brain.step, f0 = foe.flight.step, timed = (g, me, d) => { const t = performance.now(), r = g.call(me, d); ms += performance.now() - t; return r; }; let ms = 0; F.brain.step = function (d) { return timed(b0, this, d); }; foe.flight.step = function (d) { return timed(f0, this, d); };
  let mood = ''; for (let i = 0; i < 60 * 720 && F.state !== 'over'; i++) {
    const H = P.step(F60); fl.step(F60); ms = 0; F.step(F60, H); const p = foe.p, v = foe.v; if (F.brain.mood !== mood) { mood = F.brain.mood; if (log && mood !== 'wait') say('   ', mood, F.brain.move && mood === 'evade' ? F.brain.move : '', `d ${me.dist.toFixed(0)} hull ${foe.hull.toFixed(0)}/${me.hull.toFixed(0)}`); }
    if (clock) clock.push(ms); if (i > 240) { R.ms += ms; R.frames++; } if (!Number.isFinite(p[0] + p[1] + p[2] + v[0] + v[1] + v[2] + foe.quad.w[0] + foe.flight.pose.q[3]) || foe.flight.healed) R.bad++; if (p[1] < Math.max(J.height(p[0], p[2]), foe.flying ? J.waterY : -9) - 0.05) R.low++; const r = Math.hypot(p[0], p[2]); R.far = Math.max(R.far, r); R.high = Math.max(R.high, p[1] - Math.max(J.waterY, J.height(p[0], p[2])));
    if (F.state !== 'live') continue; if (me.flying && foe.flying) {
      R.live++; const h = me.quad.heading(), c = (-(p[0] - me.p[0]) * Math.sin(h) - (p[2] - me.p[2]) * Math.cos(h)) / Math.hypot(p[0] - me.p[0], p[2] - me.p[2]); if (me.sees && c > 0.707) R.nose++; if (me.dist < 35) R.near++; if (c < -0.3 && me.dist < 25) R.tail++; if (me.sees && me.dist < 45) gone = 0; else { gone += F60; R.out = Math.max(R.out, gone); if (log && Math.floor(gone) !== Math.floor(gone - F60)) say(`      no contact for ${Math.floor(gone)} s: ${mood}, d ${me.dist.toFixed(0)}, it at ${p.map(v => v.toFixed(0)).join(' ')} going ${v.map(v => v.toFixed(0)).join(' ')}, you at ${me.p.map(v => v.toFixed(0)).join(' ')}`); } R.moods[mood] = (R.moods[mood] || 0) + 1; const s = Math.hypot(...v); R.speed += s; R.top = Math.max(R.top, s); if (me.sees && me.dist < RULES.gun.range && F.fair(foe)) { R.fair++; if (me.track) R.held++; } if (me.sees && me.dist < RULES.gun.range && F.fair(me)) { R.itFair++; if (foe.firing) R.itHeld++; } if (me.track) on += F60; if (me.firing && me.track) fired += F60;
    } else gone = 0;
  }
  Object.assign(R, { time: F.time, me: me.score, foe: foe.score, hitMe: me.hits, hitFoe: foe.hits, shotMe: me.shots, shotFoe: foe.shots }); return R;
}

// ---------------------------------------------------------------- all of them
const sum = (L, k) => L.reduce((a, r) => a + r[k], 0), mid = L => { const s = [...L].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
function tell(L) {
  const live = sum(L, 'live'), min = live / 3600, wins = L.filter(r => r.me > r.foe).length, all = L.flatMap(r => r.kill), guns = all.filter(k => k[2] !== 'missile'), by = {}, moods = {}; for (const r of L) { for (const k in r.by) by[k] = (by[k] || 0) + r.by[k]; for (const k in r.moods) moods[k] = (moods[k] || 0) + r.moods[k]; }
  const o = { wins, n: L.length, share: wins / L.length, points: sum(L, 'me') / (sum(L, 'me') + sum(L, 'foe')), time: sum(L, 'time') / L.length / 60, gap: mid(L.flatMap(r => r.gaps)), nose: sum(L, 'nose') / live, near: sum(L, 'near') / live, crash: sum(L, 'crash') / min, out: Math.max(...L.map(r => r.out)), kill: mid(guns.map(k => k[1])), aim: mid(guns.map(k => k[0])), ms: sum(L, 'ms') / sum(L, 'frames'), bad: sum(L, 'bad'), low: sum(L, 'low'), far: Math.max(...L.map(r => r.far)), high: Math.max(...L.map(r => r.high)) };
  console.log(`\n${L[0].rival} against a ${L[0].who}: ${L.map(r => r.me + ':' + r.foe).join('  ')}   (${wins} of ${L.length} won)`);
  console.log(`  ${o.time.toFixed(1)} min to five (${Math.min(...L.map(r => r.time / 60)).toFixed(1)} to ${Math.max(...L.map(r => r.time / 60)).toFixed(1)}), a point every ${o.gap.toFixed(0)} s. In front of you and in sight ${(o.nose * 100).toFixed(0)}% of the time, behind you ${(sum(L, 'tail') / live * 100).toFixed(0)}%, within 35 m ${(o.near * 100).toFixed(0)}%, longest without contact ${o.out.toFixed(1)} s`);
  console.log(`  downs: ${Object.entries(by).map(([k, v]) => k + ' ' + v).join(', ')}. Its own crashes ${sum(L, 'crash')} (${o.crash.toFixed(2)} a minute), yours ${sum(L, 'meCrash')}. Seconds of hits that bring it down ${o.kill.toFixed(1)}, on target ${o.aim.toFixed(1)}`);
  console.log(`  your guns bear ${(sum(L, 'held') / sum(L, 'fair') * 100).toFixed(0)}% of the time they could, it shoots ${(sum(L, 'itHeld') / sum(L, 'itFair') * 100).toFixed(0)}% of the time it could`);
  console.log(`  rounds: you ${sum(L, 'hitMe')} of ${sum(L, 'shotMe')}, it ${sum(L, 'hitFoe')} of ${sum(L, 'shotFoe')}. Its missiles ${sum(L, 'launched')}: hit ${sum(L, 'struck')}, wood ${sum(L, 'wood')}, shaken ${sum(L, 'shaken')}. Yours ${sum(L, 'sent')}: hit ${sum(L, 'sentHit')}, wood ${sum(L, 'sentWood')}, shaken ${sum(L, 'sentShaken')}. Windows it threads ${sum(L, 'windows')}`);
  console.log(`  it flies at ${(sum(L, 'speed') / live).toFixed(1)} m/s, top ${Math.max(...L.map(r => r.top)).toFixed(1)}; ${o.ms.toFixed(2)} ms a frame; moods ${Object.entries(moods).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + (v / live * 100).toFixed(0)).join(', ')}`); return o;
}
async function fights(J) {
  const n = +opt('seeds', 24), from = +opt('from', 1), rivals = RIVALS.map(r => r.id).filter(r => r === opt('rival', r)), people = Object.keys(PEOPLE).filter(p => p === opt('player', p)), list = []; for (const r of rivals) for (const p of people) for (let s = from; s < from + n; s++) list.push([r, p, s]); const out = [], jobs = Math.min(+opt('jobs', 2), list.length);
  if (args.includes('--log')) { for (const [r, p, s] of list) { console.log(`\n${r} against a ${p}, seed ${s}`); out.push(play(J, r, p, s, true)); } } else await Promise.all(Array.from({ length: jobs }, () => new Promise((done, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { args } }), next = () => { const l = list.shift(); if (l) w.postMessage(l); else { w.terminate(); done(); } }; w.on('message', m => { if (m !== 'ready') { out.push(m); process.stderr.write('.'); } next(); }); w.on('error', no); })));
  const G = {}; for (const r of rivals) for (const p of people) { const L = out.filter(x => x.rival === r && x.who === p).sort((a, b) => a.seed - b.seed); if (L.length) G[r + ' ' + p] = tell(L); }
  const home = opt('arena', 'jungle') === 'jungle', share = (a, b) => home ? [a, b] : [Math.max(0.05, a - 0.2), Math.min(0.95, b + 0.25)];      // the rivals were tuned in the jungle; elsewhere a fight may lean a little further to one side
  console.log('\nchecks'); const all = Object.values(G), has = k => G[k]; if (has('rookie beginner')) ok('rookie against a beginner: fights won', G['rookie beginner'].share, ...share(0.3, 0.75)); if (has('veteran decent')) ok('veteran against a decent pilot: fights won', G['veteran decent'].share, ...share(0.3, 0.7)); if (has('ace decent')) { ok('ace against a decent pilot: fights won', G['ace decent'].share, ...share(0.05, 0.45)); ok('  points won', G['ace decent'].points, 0.22, home ? 0.5 : 0.6); }
  for (const k of ['rookie beginner', 'veteran decent', 'ace decent']) if (has(k)) { ok(`${k}: minutes to five`, G[k].time, 3, home ? 6 : 7.5, 'min'); ok(`${k}: seconds of hits that bring it down`, G[k].kill, 1.5, 4, 's'); } for (const k in G) { ok(`${k}: in front of you and in sight`, G[k].nose, 0.3, 1); ok(`${k}: within 35 m`, G[k].near, 0.8, 1); ok(`${k}: its own crashes a minute`, G[k].crash, 0, 0.5); ok(`${k}: longest without contact`, G[k].out, 0, home ? 8 : 12, 's'); }
  const of = k => Math.max(...all.map(o => o[k])); ok('bad numbers', of('bad'), 0, 0); ok('frames under the ground', of('low'), 0, 0); ok('furthest from the middle', of('far'), 0, PLAY, 'm'); ok('highest over the ground', of('high'), 0, 17 + (J.lift || 0) * 0.25, 'm'); // a fight is the same every time, so fly one three times and keep the quickest of each frame: what is left is its own doing, not another program's
  const T = [[], [], []]; for (const c of T) play(J, 'ace', 'good', 2, false, c); const M = T[0].map((v, i) => Math.min(v, T[1][i], T[2][i])).slice(240); ok('its brain and physics, a frame', M.reduce((a, b) => a + b) / M.length, 0, 0.6, 'ms'); ok('  the worst frame', Math.max(...M), 0, 4, 'ms'); console.log(`       over 1 ms: ${M.filter(v => v > 1).length} of ${M.length} frames`);
}

if (isMainThread) {
  if (!ARENAS[opt('arena', 'jungle')]) { console.error(`no arena "${opt('arena')}": there are ${Object.keys(ARENAS).join(', ')}`); process.exit(1); }
  if (!only || only === 'craft') craft(); if (only !== 'craft') { const J = await grow(); if (!only || only === 'nav') maps(J); if (!only || only === 'fights') await fights(J); }
  console.log(fails ? `\n${fails} FAILED` : '\nall ok'); process.exitCode = fails ? 1 : 0;
} else { const J = await grow(); Nav.of(J); parentPort.on('message', ([r, p, s]) => parentPort.postMessage(play(J, r, p, s))); parentPort.postMessage('ready'); }
