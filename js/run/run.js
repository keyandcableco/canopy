// Canopy — js/run/run.js: the run before the storm: how far can you get before it has you. One way through the jungle, in the five-inch; the gaps on it get tighter the further you come (js/grow/country.js, tight),
// and the storm behind you faster. Every gap you thread holds it back, every one you miss lets it jump closer, further each time in a row. A crash ends the run too. Pure maths, runs in Node.
//
//   const f = runner(R), J = new Run(R, f, best); J.on = { gap, brush, miss, near, past, over }; J.begin(); then J.step(dt) after every flight.step(dt), J.threaded(w) when the flight tells of a window, J.brushed(w) when it tells of one with a touch
//   best: { dist, secs, path } of the best run on this river, or null. Its path is flown again beside you: J.ghost(o) says where it is now
//
// What the display reads: dist (metres, the furthest you came), lead (metres to the storm), next (the gap that is due), row (gaps in a row), ahead (metres the ghost is ahead, or null), snow, t.
import { Flight } from '../fly/flight.js';
import { CRAFT } from '../fly/craft-spec.js';
import { tight } from '../grow/country.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export { tight };
export const STORMS = [5, 12, 23];          // the runs there are, by the seed of their river: a robot flew each of them (tools/test-run.mjs --long)
export const WORLD = 2;                     // counts up whenever these rivers grow differently (2: stone gates, 2026-12-28): a saved run's path is only flown as a ghost on the rivers it was flown on
export const TUNE = {
  lead: 55, most: 75, wait: 2,             // metres the storm is behind you at the start, and at most; seconds until it comes
  speed: 8, more: 2.5,                     // metres a second it comes at first, and how many more for every kilometre you are out
  hold: 8, jump: 10,  worst: 30,           // metres a threaded gap holds it back; one you miss lets it jump, so many more each time in a row, and at most
  near: 18, tear: 14,                      // metres: from here on you are told; from here on the picture goes
  tick: 0.1 };                             // seconds between two points of the path that is kept for the ghost

// the five-inch for it: in Easy it goes twelve metres a second instead of seven, and nobody puts it back
export const runner = (R, o = {}) => new Flight(R, { spec: { ...CRAFT.spec, fc: { ...CRAFT.spec.fc, easySpeed: 12, easyClimb: 5, easyTilt: 44, easyYaw: 170 } }, endless: true, ...o });

export class Run {
  constructor(R, flight, best = null) { this.R = R; this.f = flight; this.best = best; this.on = {}; this.path = []; this.clear(); }
  clear() { this.dist = this.t = this.passed = this.touched = this.missed = this.row = this.wrong = 0; this.lead = TUNE.lead; this.front = -TUNE.lead; this.next = this.after = null; this.ahead = null; this.snow = 0; this.over = null; this.warned = this.beaten = false; this.path.length = 0; this.had = new Set(); this.changed = -1; this.tick = 0; }
  begin() { const { R, f } = this, a = R.stand(-9); f.home = { ...a, t: 0 }; f.start(); this.clear(); this.z0 = a.p[2]; this.look(); return this; }
  get tune() { return TUNE; }
  at(p) { return this.z0 - p[2]; }                          // metres out
  // the gaps that stand now, nearest first, as the flight measures them: with their frame, for the hoop on the display
  // A free-style opening (route -1: beside the way, in a ruin) is never due, so it can never be missed; threaded, it counts like any other
  look() { const { R, f } = this; this.changed = R.changed; if (f.changed !== R.changed) f._list(); this.gaps = f.windows.filter(w => !(w.route < 0) && !this.had.has(w.id)); this.aim(); }
  aim() { this.next = this.gaps[0] || null; this.after = this.gaps[1] || null; }
  done(w) { this.had.add(w.id); const i = this.gaps.findIndex(g => g.id === w.id); if (i >= 0) this.gaps.splice(i, 1); this.aim(); }

  // through a gap (js/fly/flight.js tells). Only the first time counts
  threaded(w) { if (this.over || this.had.has(w.id)) return false; this.done(w); this.passed++; this.row++; this.wrong = 0; this.front -= TUNE.hold; this.on.gap?.(w, this.row); return true; }
  // through it, but not cleanly: nothing gained and nothing lost
  brushed(w) { if (this.over || this.had.has(w.id)) return false; this.done(w); this.touched++; this.row = this.wrong = 0; this.on.brush?.(w); return true; }
  step(dt) {
    const { f, R } = this, p = f.quad.p; if (this.over) return; if (R.changed !== this.changed) this.look(); if (f.state === 'tumble' || f.state === 'lost') { this.finish(f.why); return; } if (f.state !== 'fly') return;
    this.t += dt; const m = this.at(p); if (m > this.dist) this.dist = m; if ((this.tick -= dt) <= 0) { this.tick += TUNE.tick; this.path.push(Math.round(p[0] * 100), Math.round(p[1] * 100), Math.round(p[2] * 100)); }
    // a gap left behind without going through
    while (this.next && p[2] < this.next.c[2] - 1.5) { const w = this.next; this.done(w); this.missed++; this.row = 0; const j = Math.min(TUNE.worst, TUNE.jump * ++this.wrong); this.front += j; this.on.miss?.(w, j); }
    if (this.t > TUNE.wait) this.front += (TUNE.speed + TUNE.more * this.dist / 1000) * dt; this.front = Math.max(this.front, m - TUNE.most); this.lead = m - this.front; this.snow = clamp(1 - this.lead / TUNE.tear, 0, 1) * 0.8;
    if (this.lead < TUNE.near) { if (!this.warned) { this.warned = true; this.on.near?.(); } } else if (this.lead > TUNE.near + 12) this.warned = false;
    const b = this.best; if (b) { const o = this.ghost(G); this.ahead = o ? this.at(G) - m : null; if (!this.beaten && this.dist > b.dist) { this.beaten = true; this.on.past?.(); } }
    if (this.lead <= 0) this.finish('storm');
  }
  finish(why) { const best = !this.best || this.dist > this.best.dist; this.over = { why, dist: this.dist, secs: this.t, passed: this.passed, touched: this.touched, missed: this.missed, best, was: this.best ? this.best.dist : 0 }; this.f.stay = true; if (why === 'storm') { this.snow = 1; this.f.crash('range'); this.f.stay = true; } this.on.over?.(this.over); }
  // what is kept of a run, small enough for the browser's drawer: the path as steps in centimetres. v: which rivers it was flown on (WORLD)
  keep() { const P = this.path, o = []; for (let i = 0; i < P.length; i++) o.push(i < 3 ? P[i] : P[i] - P[i - 3]); return { v: WORLD, dist: +this.dist.toFixed(1), secs: +this.t.toFixed(1), path: o }; }
  // where the best run was at this moment, into o. False once it had ended; and for a best of rivers that are no more: its distance still stands, its path would go through stone
  ghost(o, t = this.t) { const b = this.best; if (!b || b.v !== WORLD) return false; let P = LINES.get(b); if (!P) LINES.set(b, P = unroll(b.path)); const i = t / TUNE.tick, j = Math.floor(i), k = i - j; if (j < 0 || (j + 1) * 3 + 2 >= P.length) return false; for (let a = 0; a < 3; a++) o[a] = P[j * 3 + a] + (P[j * 3 + 3 + a] - P[j * 3 + a]) * k; return true; }
}
const LINES = new WeakMap();          // the paths unrolled. Beside the saved run, not in it: what hangs on it is written to the browser's drawer with it
const G = [0, 0, 0], unroll = l => { const P = new Float32Array(l.length), s = [0, 0, 0]; for (let i = 0; i < l.length; i++) P[i] = (s[i % 3] += l[i]) / 100; return P; };
