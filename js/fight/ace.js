// Canopy — js/fight/ace.js: the one who flies against you: a pilot, not a turret. It works the sticks of a real simulated quad (js/fight/rival-spec.js) through the same
// flight controller as yours in Easy, so it banks, slides wide and can hit a trunk. Pure maths, runs in Node (tools/test-fight.mjs).
//
// What it knows: where you were `react` seconds ago, if there was no wood between you; behind wood it guesses on from the last it saw, hears you when you are close, and
// after a few seconds finds the rough direction of your video signal. It never reads your sticks.
// What it does is its mood, one thing for a few seconds, then another:
//   stalk   gets behind you and shoots in bursts        pass    runs out and comes back head on       lead    flies ahead of you, weaving: something to chase
//   wide    round behind a trunk, and out again         climb   up, and down on you from above        dive    low over the stream        window  through a gap: it mends things
//   evade   jinks, breaks, brakes, puts wood between    run     from a missile, to a window if it can    close, show  comes back to you, into your sight
//   circle  you are down, or just back: it keeps its distance and its guns quiet                      wait    not flying
// While your missile only looks at it, it may already hide or make for a window (T.wits).
import { PLAY } from '../const.js';
import { Nav, Scout, Helm } from './nav.js';
import { RULES } from './fight.js';      // read while flying only (the two files know each other)
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI)), len = (x, y, z) => Math.sqrt(x * x + y * y + z * z), G9 = 9.81, D2R = Math.PI / 180;

const BODY = 0.47, STICK = 18, CLIMB = 7;      // how wide it takes itself for; metres a second at full stick, across and up
const SPRINT = 1.55;
const ROCKET = 15;                             // metres: nearer than this it keeps its missile, so you always have a few seconds to do something about it
const LOW = 1.6, HIGH = 12, CEIL = 20;         // over the ground at least and at most, and over the water's level
const NEAR = 45;                               // metres: further than this it is out of the fight
const FROM = [5, 16];                          // your pace, between these, is what its own is made from
// What makes the three different. moods: how often it picks each. stay: seconds with one. range: how far behind you it sits. bursts: how many before it does something else, rest: seconds between them. wary: how often it
// notices you behind it. calm: seconds after dodging in which it doesn't dodge again. moves: how it dodges. wits: how likely it takes a missile to a window; heals: goes to a window when hurt. guess: how well it reads where you will be.
// jink: how hard and how many seconds a side. weave: the same from side to side while it shoots (part of its speed). bold: shoots on its way into cover
// sloppy, off: how far its hands wander (part of its speed; degrees of heading), hand: seconds its sticks lag, yaw: degrees a second, tilt: degrees, soft: metres of air it wants round it. show: seconds you may have lost it
const STYLE = {
  rookie: { moods: { lead: 2.2, pass: 3.2, dive: 2, climb: 1.2, wide: 0.6, window: 0.6, stalk: 3.2 }, stay: [3.2, 5.5], range: 12, bursts: 2, rest: [0.8, 1.6], wary: 0.5, calm: 2.2, moves: ['jink', 'jink', 'break'], jink: [0.6, 1.1], weave: 0.32, wits: 0.35, heals: 0, guess: 0.55, sloppy: 0.16, off: 5, hand: 0.16, yaw: 150, tilt: 36, soft: 0.95, show: 4 },
  veteran: { moods: { stalk: 6, pass: 2.2, climb: 1.6, wide: 1.6, window: 1.3, dive: 1.2, lead: 0.9 }, stay: [3, 6], range: 10.5, bursts: 2, rest: [0.5, 1.1], wary: 0.9, calm: 0.9, moves: ['break', 'over', 'cover', 'jink', 'brake'], jink: [0.85, 0.8], weave: 0.5, wits: 0.8, heals: 0.5, bold: true, guess: 0.85, sloppy: 0.08, off: 2.4, hand: 0.09, yaw: 190, tilt: 44, soft: 0.8, show: 7 },
  ace: { moods: { stalk: 6, wide: 3, window: 2, climb: 2, pass: 1.6, dive: 0.8, lead: 0.6 }, stay: [2.4, 5], range: 9.5, bursts: 3, rest: [0.4, 0.9], wary: 0.95, calm: 0.7, moves: ['cover', 'over', 'break', 'cover', 'brake'], jink: [1, 0.6], weave: 0.65, wits: 0.95, heals: 1, bold: true, guess: 0.95, sloppy: 0.03, off: 1.2, hand: 0.04, yaw: 230, tilt: 50, soft: 0.65, show: 8 }
};
const RING = 160, W1 = [0, 0, 0], PT = [0, 0, 0], REST = { roll: 0, pitch: 0, yaw: 0, thr: 0.5, guns: false, missile: false };

export class Ace {
  constructor(fight, me, level) {
    this.F = fight; this.me = me; this.level = level; this.T = STYLE[level.id] || STYLE.veteran; this.nav = Nav.of(fight.J); this.scout = new Scout(this.nav); this.helm = new Helm(this.nav, BODY, { soft: this.T.soft, edge: PLAY - 9, low: LOW - 0.3 });
    this.out = { roll: 0, pitch: 0, yaw: 0, thr: 0.5, guns: false, missile: false }; this.seed = (fight.seed || 1) % 2147483646 + 1; for (let i = 0; i < 4; i++) this.rnd();
    // what it has seen of you: a ring of moments, and what it makes of them
    this.ring = Array.from({ length: RING }, () => ({ t: -9, sees: false, p: [0, 0, 0], v: [0, 0, 0], h: 0 })); this.rn = 0; this.rr = 0; this.K = { p: [0, 0, 0], v: [0, 0, 0], h: 0, t: -9, sees: false };
    this.w = [0, 0, 0]; this.u = [0, 0, 0]; this.G = [0, 0, 0]; this.spot = [0, 0, 0]; this.back = [0, 0, 0]; this.err = [0, 0, 0, 0]; this.mood = 'wait'; this.last = ''; this.t = 0; this.top = 6; this.sp = 0; this.reset();
  }
  rnd() { this.seed = this.seed * 16807 % 2147483647; return this.seed / 2147483647; }
  in(r) { return r[0] + (r[1] - r[0]) * this.rnd(); }

  // it has just been put somewhere, or a new fight
  reset() {
    const you = this.me.other, K = this.K; for (let i = 0; i < 3; i++) { K.p[i] = you.p[i]; K.v[i] = 0; } K.h = you.quad.heading(); K.sees = false; K.t = this.t; for (const r of this.ring) r.t = -9; this.helm.reset(); this.u.fill(0); this.err.fill(0); this.tick = 0; this.routeT = 0; this.wayI = -1; this.stuckT = 0; this.scout.state = 'idle';
    this.blind = this.gone = this.unseen = 0; this.pull = this.rest = 0; this.aimT = this.offT = this.lockT = 0; this.shotN = 0; this.calm = 0; this.chased = 0; this.sprint = 0; this.hurtT = this.me.hurtT; this.m = this.rocket = null; this.warnT = this.viewT = this.stillT = this.squeeze = this.tries = 0; this.view = this.heard = false; this.wasUp = true; this.weaveT = 0; this.weaveS = 1; this.weaveY = 0; this.grace = 1; this.fixT = 0; this.set('pass', 5); this.step2 = 1;
  }

  step(dt) {
    const o = this.out, me = this.me; o.guns = o.missile = false; if (!me.flying) { this.mood = 'wait'; Object.assign(o, REST); return o; } if (this.mood === 'wait') this.set('pass', 5);
    this.t += dt; this.left -= dt; this.since += dt; this._look(dt); this._mind(dt); this.fire = false; this.face = false; this.slim = false; this.fast = 1; this[this.mood](dt); if (this.fire && this.K.sees && this.nose > 0.85 && this.mood !== 'evade') this._weave(dt); this._bound(); this._helm(dt); this._sticks(dt); this._guns(dt); return o;
  }

  // ---------------------------------------------------------------- what it knows of you
  _look(dt) {
    const you = this.me.other, me = this.me, K = this.K, F = this.F, r = this.ring[this.rn % RING]; r.t = this.t; r.sees = me.sees && you.flying; r.h = you.quad.heading(); for (let i = 0; i < 3; i++) { r.p[i] = you.p[i]; r.v[i] = you.v[i]; } this.rn++;
    const react = this.level.react, then = this.t - react; let s = null; while (this.rr < this.rn - 1 && this.ring[this.rr % RING].t < then) this.rr++; if (this.rn - this.rr > RING) this.rr = this.rn - RING; s = this.ring[this.rr % RING]; if (s.t < 0) s = null;
    if (s && s.sees) { const k = react * this.T.guess; for (let i = 0; i < 3; i++) { K.p[i] = s.p[i] + s.v[i] * k; K.v[i] = s.v[i]; } K.h = s.h; K.t = this.t; K.sees = true; this.blind = 0; this.fixT = 1; }
    else {
      K.sees = false; this.blind += dt; if (this.blind < 1.2) for (let i = 0; i < 3; i++) K.p[i] += K.v[i] * dt; else for (let i = 0; i < 3; i++) K.v[i] *= 1 - Math.min(1, dt * 1.5);
      // the noise of four propellers close by, or the direction of your video signal: only roughly, now and then
      if ((this.fixT -= dt) < 0) { const d = len(you.p[0] - me.p[0], you.p[1] - me.p[1], you.p[2] - me.p[2]), ear = d < 18, e = ear ? 2.5 : 5; if (ear || this.blind > 3.5 || this.heard) for (let i = 0; i < 3; i++) K.p[i] = you.p[i] + (this.rnd() - 0.5) * 2 * (i === 1 ? 1 : e); this.fixT = ear ? 0.9 : 1.8; this.heard = false; }
    }
    // your pace: the most you have been flying lately
    const v = K.sees ? len(K.v[0], K.v[1], K.v[2]) : this.sp; this.sp += (v - this.sp) * Math.min(1, dt / 0.7); this.top = Math.max(this.sp, this.top - dt * 0.12); this.sprint -= dt;
    this.dx = K.p[0] - me.p[0]; this.dy = K.p[1] - me.p[1]; this.dz = K.p[2] - me.p[2]; this.dist = len(this.dx, this.dy, this.dz) || 0.1;
    // can you see it? nose: the cosine between where you point and where it is
    this.nose = (Math.sin(K.h) * this.dx + Math.cos(K.h) * this.dz) / this.dist; const sees = K.sees && this.dist < NEAR; if (sees) this.gone = 0; else this.gone += dt; if (sees && this.nose > 0.6) this.unseen = 0; else this.unseen += dt; if (!you.flying || you.guard > 0) this.grace = 1.4; else this.grace -= dt;
  }
  get pace() { const v = clamp(this.top, FROM[0], FROM[1]) * this.level.pace * (this.sprint > 0 ? SPRINT : 1) * this.fast; return this.dist > 24 && this.mood !== 'pass' ? v * 1.25 : v; }

  // ---------------------------------------------------------------- which mood
  set(mood, secs) { if (this.mood !== mood) this.last = this.mood; this.mood = mood; this.left = secs; this.since = 0; this.step2 = 0; this.side = this.rnd() < 0.5 ? -1 : 1; this.wayI = -1; this.win = null; this.shotN = 0; }
  _mind(dt) {
    const T = this.T, me = this.me, you = me.other, F = this.F, m = me.threat; this.calm -= dt;
    // a missile after it: noticed a little late
    if (m && m.age > this.level.react + 0.25) { if (this.m !== m) { this.m = m; this.set('run', 9); this.sprint = 4; if (this.rnd() < T.wits) this._pickWindow(true); } return; } if (this.mood === 'run') { this.m = null; this._next(); return; }
    // your missile's eye on it, before you send one: out of your sight, or towards a window near by
    if (you.lock > 0.5 && you.missiles > 0) this.warnT += dt; else if (you.lock < 0.1) this.warnT = 0;
    if (this.warnT > this.level.react && this.warnT < 9 && this.grace <= 0) { this.warnT = 9; if (this.rnd() < T.wary * T.wits) { this.set('window', 5); this.sprint = 2.5; if (this._pickWindow(true, 17)) return; this.set('evade', 3); this.move = 'cover'; if (this._hide(4, 15)) return; this.move = 'break'; this.left = 1.4; return; } }
    // one that flies straight on, fired by eye (auto-lock off): step out of its way
    for (let i = 0; i < F.missiles.length; i++) { const k = F.missiles[i]; if (!k.rocket || k.at !== me || k === this.rocket || k.age < this.level.react) continue; this.rocket = k; if (this.rnd() < T.wary) { this.set('evade', 1.2); this.move = 'break'; this.sprint = 1.5; } return; }
    // you are down, or just back: guns quiet (_guns), but if you came back far off it is on its way already: your video signal is on the air again
    if (you.flying && !this.wasUp) this.fixT = 0, this.heard = true; this.wasUp = you.flying;
    if (this.grace > 0) { const far = you.flying && this.dist > 26; if (far && this.mood !== 'close') { this.set('close', 9); this.sprint = 5; } else if (!far && this.mood !== 'circle') this.set('circle', 9); return; } if (this.mood === 'circle') { this._next(); return; }
    // hit, or you have been behind it for a moment: dodge, unless it just did
    const hit = me.hurtT > this.hurtT && F.t - me.hurtT > this.level.react * 0.6, aimed = this.K.sees && this.nose > 0.97 && this.dist < 32; this.chased = aimed ? this.chased + dt : Math.max(0, this.chased - dt * 2); if (hit) this.hurtT = me.hurtT;
    if (this.calm <= 0 && this.mood !== 'evade' && (hit || this.chased > 0.35 + this.level.react) && !(this.mood === 'window' && this.slim)) { this.chased = 0; if (this.rnd() < (hit ? 0.4 + 0.6 * T.wary : T.wary)) { this.set('evade', 1.4 + this.rnd() * 1.3); this.move = T.moves[Math.floor(this.rnd() * T.moves.length)]; if (this.move === 'cover' && !this._hide(5, 17)) this.move = 'over'; if (this.move === 'brake' && (this.dist > 14 || this.facing() > -0.3)) this.move = 'break'; if (this.move === 'over' && this.dist > 17) this.move = 'break'; if (this.move === 'cover') this.left += 1.5; this.sprint = 1.6; return; } this.calm = 1; }
    if (this.mood === 'evade') { if (this.left < 0) { this.calm = T.calm * (0.7 + 0.6 * this.rnd()); if (T.heals && me.hull < 60 && this.rnd() < T.heals && this._pickWindow(false)) this.mood = 'window', this.left = 7, this.since = 0; else this._next(); } return; }
    // the fight must not fall apart
    if (this.unseen > T.show && this.mood !== 'show' && this.mood !== 'close') this.set('show', 5); if (this.unseen > T.show + 6 && this.mood === 'show') { this.set('close', 8); this.unseen = 0; }      // you face a rock, and what is in front of you is behind it: come round, and start anew
    if ((this.gone > 2.4 || this.dist > 36) && this.mood !== 'close' && this.mood !== 'show') this.set('close', 8);
    if (this.mood === 'close' && this.K.sees && this.dist < 24 || this.mood === 'show' && this.unseen <= 0 && this.since > 1) { this._next(); return; }
    if (this.left < 0 || this.mood === 'stalk' && this.shotN >= T.bursts && this.pull <= 0) this._next();
  }
  // -1 you are right behind it, 1 right ahead
  facing() { const v = this.me.v, s = len(v[0], v[1], v[2]); return s < 1 ? 0 : (v[0] * this.dx + v[1] * this.dy + v[2] * this.dz) / s / this.dist; }
  _next() {
    const M = this.T.moods, was = this.mood; let sum = 0, pick = 'stalk'; const wt = k => { let w = M[k]; if (k === was || k === this.last && k !== 'stalk') w *= 0.15; if (k === 'pass' && this.dist > 18) w *= 1.8; if ((k === 'lead' || k === 'pass') && this.unseen > 2.5) w *= 2.5; if (k === 'window') w *= this.me.hull < 70 ? 1 + 2.5 * this.T.heals : 1; if (k === 'wide' && this.unseen > 3) w *= 0.3; return w; };
    for (const k in M) sum += wt(k); let r = this.rnd() * sum; for (const k in M) { r -= wt(k); if (r <= 0) { pick = k; break; } } const secs = this.in(this.T.stay);
    if (pick === 'wide') { this.set('wide', secs + 1); if (this._hide(7, 18)) return; pick = 'climb'; } if (pick === 'window') { this.set('window', 7); if (this._pickWindow(false)) return; pick = 'pass'; } if (pick === 'dive') { this.set('dive', secs + 1); if (this._water()) return; pick = 'climb'; }
    this.set(pick, pick === 'pass' ? 7 : pick === 'stalk' ? secs * 1.5 : secs); if (this.rnd() < 0.35) this.sprint = 1.2 + this.rnd();
  }

  // ---------------------------------------------------------------- the moods: each sets w, the velocity it wants
  stalk() {
    const K = this.K, T = this.T, v = K.v, s = len(v[0], 0, v[2]), h = K.h, fx = s > 1.5 ? v[0] / s : -Math.sin(h), fz = s > 1.5 ? v[2] / s : -Math.cos(h), ahead = -(this.dx * fx + this.dz * fz) / this.dist, G = this.G, R = T.range; this.fire = true;
    if (ahead > -0.25) { const c = fx * this.dz - fz * this.dx; if (this.since < 0.1 || Math.abs(c) > 2) this.side = c > 0 ? -1 : 1; this.fast = 1.15; G[0] = K.p[0] - fz * 7.5 * this.side - fx * 5; G[2] = K.p[2] + fx * 7.5 * this.side - fz * 5; G[1] = K.p[1] + 1.5; this._go(G); }      // round you, not through you
    else { G[0] = K.p[0] - fx * R; G[2] = K.p[2] - fz * R; G[1] = K.p[1] + 1.2 + Math.sin(this.t * 0.7) * 1.2; this._keep(G, 0.9); }
    this.face = this.dist < 34;
  }
  // it has a missile to send and may: then it stands off, moving across, until its eye has you
  _rocket() { return this.me.missiles > 0 && this.F.t - this.F.gapT > this.level.gap; }
  pass() {
    const K = this.K, G = this.G, me = this.me, d = Math.hypot(this.dx, this.dz) || 1; if (!this.step2 && (this.dist > 24 || this.since > 3.2 || this.gone > 1.5 || this.since < 0.1 && this.dist > 13)) { this.step2 = 1; this.since = 0; }
    if (!this.step2) { if (this.since < 0.1) this._away(20); G[0] = this.spot[0]; G[1] = this.spot[1]; G[2] = this.spot[2]; this.fast = 1.2; this._go(G); return; }
    const k = this.side * clamp(this.dist * 0.2, 1.8, 3.5); G[0] = K.p[0] - this.dz / d * k; G[2] = K.p[2] + this.dx / d * k; G[1] = K.p[1] + 1.2; this.fire = this.face = true; if (this._rocket() && this.since < 3.4 && this.dist > ROCKET && K.sees) { this.fast = 0.6; G[0] = me.p[0] - this.dz / d * this.side * 6; G[2] = me.p[2] + this.dx / d * this.side * 6; G[1] = me.p[1]; } this._go(G); if (this.dist < 5 || this.since > 1 && this.facing() < -0.2) this.left = 0;
  }
  lead() {
    const K = this.K, G = this.G, D = 12.5, h = K.h + Math.sin(this.t * 1.1 + this.side) * 0.32; G[0] = K.p[0] - Math.sin(h) * D; G[2] = K.p[2] - Math.cos(h) * D; G[1] = K.p[1] + 0.8 + Math.sin(this.t * 0.8) * 1.3; this._keep(G, 0.8); if (this.nose < 0.2) { this.fast = 1.15; this._go(G); }
  }
  wide() {      // round behind something, then out again on your flank
    if (!this.step2) { this.fast = 1.15; this._go(this.spot); if (Math.hypot(this.spot[0] - this.me.p[0], this.spot[2] - this.me.p[2]) < 2 || this.since > 0.8 && !this.me.sees) { this.step2 = 1; this.since = 0; } return; }
    if (this.since > 0.7) { this.set('stalk', this.in(this.T.stay)); this.sprint = 1.5; } this._go(this.spot);
  }
  climb() { const K = this.K, G = this.G, me = this.me; G[0] = K.p[0] + Math.sin(K.h) * 7; G[2] = K.p[2] + Math.cos(K.h) * 7; G[1] = K.p[1] + (this.step2 ? 3.5 : 7.5); if (!this.step2 && (me.p[1] > K.p[1] + 4.5 || this.since > 2.5)) this.step2 = 1; this._keep(G, 0.9); this.fire = this.face = this.dist < 32; }
  dive() { if (Math.hypot(this.spot[0] - this.me.p[0], this.spot[2] - this.me.p[2]) < 3.5 && !this._water()) this.left = 0; this.fast = 1.2; this._go(this.spot); this.fire = this.face = this.since > 1.2 && this.dist < 28; }
  window() { if (!this.win) { this.left = 0; this._go(this.K.p); return; } this._thread(); }
  // near you with wood between: not after you round the trunk, but to where it would see you
  close(dt) { const K = this.K; this.viewT -= dt; if (this.view && len(this.spot[0] - this.me.p[0], this.spot[1] - this.me.p[1], this.spot[2] - this.me.p[2]) < 1.5) this.viewT = Math.min(this.viewT, 0); if (!K.sees && this.dist < 20 && this.viewT <= 0) { this.view = this._view(3, 14); this.viewT = this.view ? 2.6 : 0.6; } if (K.sees || this.dist > 24) { this.view = false; this.viewT = 0; } this._go(this.view ? this.spot : K.p); this.fire = this.face = K.sees && this.dist < 30; }
  show() { const K = this.K, G = this.G; G[0] = K.p[0] - Math.sin(K.h) * 14; G[2] = K.p[2] - Math.cos(K.h) * 14; G[1] = K.p[1] + 1.2; this.fast = 1.2; this._go(G); this.fire = this.face = K.sees && this.dist < 30 && this.since > 0.8; }
  circle() { const K = this.K, G = this.G, a = Math.atan2(-this.dx, -this.dz) + 0.5 * this.side, R = 20; if (this.since < 0.05) this.side = Math.sin(wrap(K.h + Math.PI - Math.atan2(-this.dx, -this.dz))) > 0 ? 1 : -1; G[0] = K.p[0] + Math.sin(a) * R; G[2] = K.p[2] + Math.cos(a) * R; G[1] = K.p[1] + 2; this.fast = 0.85; this._go(G); }
  evade(dt) {
    const me = this.me, w = this.w, V = this.pace, [amp, per] = this.T.jink, h = Math.hypot(this.dx, this.dz) || 1, x = this.dx / h, z = this.dz / h;      // x, z: towards you; aside is what your nose has to follow
    if (this.since < 0.02) { this.jinkT = per * 0.7; this.up = this.rnd() - 0.5; const p = me.p, v = me.v, c = -v[0] * z + v[2] * x, free = s => { PT[0] = p[0] - z * s * 9; PT[1] = p[1] + 0.5; PT[2] = p[2] + x * s * 9; return this.nav.go(p, PT, 0.7); }; this.side = free(1) + c * 0.7 > free(-1) - c * 0.7 ? 1 : -1; } const s = this.side;
    if (this.move === 'jink') { this.fire = this.face = true; if ((this.jinkT -= dt) < 0) { this.jinkT = per * (0.7 + 0.6 * this.rnd()); this.side = -s; this.up = this.rnd() - 0.5; } w[0] = (-z * s * amp - x * 0.25) * V; w[2] = (x * s * amp - z * 0.25) * V; w[1] = this.up * V * amp; }
    else if (this.move === 'break') { const c = this.dist > 8 ? 0.3 : -0.25; w[0] = (-z * s + x * c) * V; w[2] = (x * s + z * c) * V; w[1] = V * 0.7 * this.up; this.fire = this.face = this.since > 0.6; }
    else if (this.move === 'over') { const G = this.G; G[0] = this.K.p[0] + x * 9 - z * s * 3; G[2] = this.K.p[2] + z * 9 + x * s * 3; G[1] = this.K.p[1] + 6; this._go(G); if (h < 7) w[1] = Math.max(w[1], V * 0.3); this.fire = this.face = me.v[0] * x + me.v[2] * z < 0; if (this.since > 0.5 && me.v[0] * x + me.v[2] * z < 0 && h > 4) this.left = Math.min(this.left, 0.2); else if (this.left < 0.1 && this.since < 3) this.left = 0.1; }
    else if (this.move === 'brake') { w[0] = -z * s * V * 0.4; w[2] = x * s * V * 0.4; w[1] = V * 0.5; if (this.facing() > 0.2 || this.since > 1.3) { this.set('stalk', 4); this.calm = this.T.calm; } }
    else { this._go(this.spot); this.fire = this.face = this.K.sees && this.T.bold; if (this.since > 0.6 && !me.sees) this.left = Math.min(this.left, 0.4); }
  }
  run() {
    if (this.win) { this._thread(); if (!this.win && this.me.threat) this.since = 0; return; } const m = this.m, me = this.me, w = this.w, V = this.pace, d = m.d, s = this.side, h = Math.hypot(d[0], d[2]) || 1, c = m.eta < 1 ? 1 : 0.35;      // no window in reach: away from it, and hard aside at the last moment
    w[0] = (d[0] / h * (1 - c * 0.7) - d[2] / h * s * c) * V; w[2] = (d[2] / h * (1 - c * 0.7) + d[0] / h * s * c) * V; w[1] = V * (m.eta < 1 ? -0.5 : 0.1);
  }

  // while it comes at you: from side to side, so your rounds have to guess
  _weave(dt) { const w = this.w, h = Math.hypot(this.dx, this.dz) || 1, a = this.T.weave * this.pace; if ((this.weaveT -= dt) < 0) { this.weaveT = this.T.jink[1] * (0.7 + 0.7 * this.rnd()); this.weaveS = this.weaveS > 0 ? -1 : 1; this.weaveY = this.rnd() - 0.5; } w[0] -= this.dz / h * a * this.weaveS; w[2] += this.dx / h * a * this.weaveS; w[1] += this.weaveY * a; }

  // ---------------------------------------------------------------- places to go
  // a place r0 to r1 metres from here that you can't see into
  _hide(r0, r1) { const me = this.me, K = this.K, a0 = this.rnd() * 6.283; let b = 1e9; for (let i = 0; i < 22; i++) { const a = a0 + i * 2.4, r = r0 + (r1 - r0) * ((i * 0.37) % 1), p = PT; p[0] = me.p[0] + Math.sin(a) * r; p[2] = me.p[2] + Math.cos(a) * r; p[1] = me.p[1] - 0.5; this._bounded(p); if (this.nav.clear(p[0], p[1], p[2]) < 1.1) continue; const d = len(p[0] - K.p[0], p[1] - K.p[1], p[2] - K.p[2]); if (d < 6 || d > 26 || !this.nav.open(me.p, p, 0.6) || this.F.clear(K.p, p)) continue; const s = Math.abs(d - 13) + r * 0.3; if (s < b) { b = s; this.spot[0] = p[0]; this.spot[1] = p[1]; this.spot[2] = p[2]; } } return b < 1e9; }
  // a place r0 to r1 metres from here with a clear line to where it takes you to be
  _view(r0, r1) { const me = this.me, K = this.K, a0 = this.rnd() * 6.283; let b = 1e9; for (let i = 0; i < 18; i++) { const a = a0 + i * 2.4, r = r0 + (r1 - r0) * ((i * 0.37) % 1), p = PT; p[0] = me.p[0] + Math.sin(a) * r; p[2] = me.p[2] + Math.cos(a) * r; p[1] = Math.max(me.p[1], K.p[1]) + (i % 3) * 2; this._bounded(p); if (this.nav.clear(p[0], p[1], p[2]) < 1.1) continue; const d = len(p[0] - K.p[0], p[1] - K.p[1], p[2] - K.p[2]); if (d < 5 || d > 20 || !this.nav.open(me.p, p, 0.6) || !this.F.clear(K.p, p)) continue; const s = r + Math.abs(d - 10) * 0.4; if (s < b) { b = s; this.spot[0] = p[0]; this.spot[1] = p[1]; this.spot[2] = p[2]; } } return b < 1e9; }
  // somewhere r metres off with a clear run, away from you
  _away(r) { const me = this.me, a0 = Math.atan2(-this.dx, -this.dz); let b = -1e9; for (let i = 0; i < 9; i++) { const a = a0 + (i + 1 >> 1) * (i & 1 ? 1 : -1) * 0.36, p = PT; p[0] = me.p[0] + Math.sin(a) * r; p[2] = me.p[2] + Math.cos(a) * r; p[1] = me.p[1] + 1; this._bounded(p); const s = this.nav.go(me.p, p, 0.7) - i * 0.8 - Math.max(0, Math.hypot(p[0], p[2]) - PLAY + 22); if (s > b) { b = s; this.spot[0] = p[0]; this.spot[1] = p[1]; this.spot[2] = p[2]; } } }
  // the next place low over the stream, ahead of it and not far from you
  _water() { const me = this.me, v = me.v, s = len(v[0], 0, v[2]) || 1, L = this.nav.stream; let b = 1e9; for (let i = 0; i < L.length; i++) { const p = L[i], x = p[0] - me.p[0], z = p[2] - me.p[2], d = Math.hypot(x, z); if (d < 6 || d > 30 || Math.hypot(p[0] - this.K.p[0], p[2] - this.K.p[2]) > 27) continue; const c = d - 9 * (x * v[0] + z * v[2]) / d / s + Math.abs(me.p[1] - p[1]) * 0.5; if (c < b) { b = c; this.spot[0] = p[0]; this.spot[1] = p[1]; this.spot[2] = p[2]; } } return b < 1e9; }
  // a window it fits through. R: the widest ball that passes. In a hurry: the soonest reached, else one not far from you
  _pickWindow(hurry, most = 34) {
    const me = this.me, L = this.me.flight.windows, J = this.F.J.windows, least = hurry || this.T.heals > 0.9 ? 0.8 : 1.1; let b = hurry ? most : 30, at = null; const v = me.v, s = len(v[0], v[1], v[2]) || 1;
    for (let i = 0; i < L.length; i++) { const w = L[i], R = J[i].R === undefined ? Math.min(w.hw, w.hh) : J[i].R; if (R < least || w.level > 2 || Math.abs(w.n[1]) > 0.7 || Math.hypot(w.c[0], w.c[2]) > PLAY - 12 || w.c[1] - this.nav.floor(w.c[0], w.c[2]) > HIGH + 0.5) continue; const x = w.c[0] - me.p[0], y = w.c[1] - me.p[1], z = w.c[2] - me.p[2], d = len(x, y, z); if (d > 36 || d < 3) continue; const c = (x * v[0] + y * v[1] + z * v[2]) / d / s, k = d * (1.45 - 0.45 * c) + Math.abs(y) + (hurry ? 0 : 0.5 * len(w.c[0] - this.K.p[0], w.c[1] - this.K.p[1], w.c[2] - this.K.p[2])) + (R < 1.1 ? 5 : 0); if (k < b) { b = k; at = w; } }
    this.win = at; if (at) { this.from = (me.p[0] - at.c[0]) * at.n[0] + (me.p[1] - at.c[1]) * at.n[1] + (me.p[2] - at.c[2]) * at.n[2] > 0 ? 1 : -1; this.lined = false; } return !!at;
  }
  // through the window: first to a place in front of it, then along its middle line
  _thread() {
    const w = this.win, me = this.me, p = me.p, f = this.from, n = w.n, c = w.c, G = this.G, s = ((p[0] - c[0]) * n[0] + (p[1] - c[1]) * n[1] + (p[2] - c[2]) * n[2]) * f, x = p[0] - c[0] - n[0] * s * f, y = p[1] - c[1] - n[1] * s * f, z = p[2] - c[2] - n[2] * s * f, side = len(x, y, z);      // s: metres still in front of it
    if (s < -1.6) { this.win = null; this.left = Math.min(this.left, 0.5); return; } if (!this.lined && (s < 5.5 && side < 0.9 + s * 0.35 && s > 0.6 || s > 0.5 && s < 12 && side < s * 0.3)) this.lined = true; if (this.lined && s > 0 && side > 1.4 + s * 0.6) this.lined = false;
    if (!this.lined) { const a = 4.2; for (let i = 0; i < 3; i++) G[i] = c[i] + n[i] * a * f; this._go(G); if (this.since > 9) this.win = null; return; }
    const at = s - Math.max(1.6, Math.min(3.4, s * 0.6 + 1)); for (let i = 0; i < 3; i++) G[i] = c[i] + n[i] * at * f; const X = G[0] - p[0], Y = G[1] - p[1], Z = G[2] - p[2], l = len(X, Y, Z) || 1, V = Math.min(this.pace, side > 0.5 ? 5 : this.mood === 'run' ? 10 : 8); this.w[0] = X / l * V; this.w[1] = Y / l * V; this.w[2] = Z / l * V; this.slim = s < 4.5;
  }
  _bounded(p) { const r = Math.hypot(p[0], p[2]), R = PLAY - 11; if (r > R) { p[0] *= R / r; p[2] *= R / r; } const f = this.nav.floor(p[0], p[2]); p[1] = clamp(p[1], f + LOW, Math.max(f + LOW, Math.min(f + HIGH, CEIL))); return p; }
  _bound() { const w = this.w, p = this.me.p, f = this.nav.floor(p[0], p[2]), t = Math.min(f + HIGH, CEIL); if (p[1] > t) w[1] = Math.min(w[1], (t - p[1]) * 1.5); else if (p[1] < f + LOW) w[1] = Math.max(w[1], (f + LOW - p[1]) * 2); }

  // to a place at its pace, round what is in the way
  _go(P) {
    const me = this.me, p = me.p, w = this.w, G = PT; G[0] = P[0]; G[1] = P[1]; G[2] = P[2]; this._bounded(G); let x = G[0] - p[0], y = G[1] - p[1], z = G[2] - p[2], d = len(x, y, z) || 1e-3; const V = this.pace; let arrive = d < 3 ? Math.max(0.35, d / 3) : 1;
    if (this.wayI >= 0) { const S = this.scout, L = S.way; while (this.wayI < S.wayN - 1 && (this.nav.open(p, L[this.wayI + 1], BODY + 0.15) || len(L[this.wayI][0] - p[0], L[this.wayI][1] - p[1], L[this.wayI][2] - p[2]) < 1)) this.wayI++; const q = L[this.wayI]; x = q[0] - p[0]; y = q[1] - p[1]; z = q[2] - p[2]; d = len(x, y, z) || 1e-3; arrive = 1; if (this.wayI >= S.wayN - 1 && d < 2.5 || len(S.goal[0] - G[0], S.goal[1] - G[1], S.goal[2] - G[2]) > 9 || (this.routeT > 1 && this.nav.open(p, G, BODY + 0.3))) this.wayI = -1; }
    this.want = true; this.gx = G[0]; this.gy = G[1]; this.gz = G[2]; const k = V * arrive / d; w[0] = x * k; w[1] = y * k; w[2] = z * k;
  }
  // stays at a place that moves with you
  _keep(P, k) { const K = this.K, w = this.w, G = PT, p = this.me.p; G[0] = P[0]; G[1] = P[1]; G[2] = P[2]; this._bounded(G); const x = G[0] - p[0], y = G[1] - p[1], z = G[2] - p[2], d = len(x, y, z); if (d > 14 || this.wayI >= 0) { this._go(P); return; } w[0] = K.v[0] * 0.9 + x * k; w[1] = K.v[1] * 0.9 + y * k * 1.3; w[2] = K.v[2] * 0.9 + z * k; const s = len(w[0], w[1], w[2]), V = this.pace * 1.1; if (s > V) { w[0] *= V / s; w[1] *= V / s; w[2] *= V / s; } this.want = true; this.gx = G[0]; this.gy = G[1]; this.gz = G[2]; }

  // ---------------------------------------------------------------- from what it wants to the sticks
  _helm(dt) {
    const T = this.T, me = this.me, w = this.w, H = this.helm, E = this.err, V = this.pace, f = me.flight.pilot; f.speed = STICK; f.climb = CLIMB; f.yawMax = T.yaw; f.tilt = this.mood === 'evade' || this.mood === 'run' ? Math.min(52, T.tilt + 6) : T.tilt;
    // hands that wander: slowly, and less in a window
    const q = Math.min(1, dt * 1.6), n = Math.sqrt(q) * 1.9; for (let i = 0; i < 4; i++) E[i] += (this.rnd() + this.rnd() - 1) * n - E[i] * q; const e = this.slim ? 0 : T.sloppy * V;
    // held up against wood, or hanging in a pocket where every quick way ends in it: back off into the open air next to it, then feel its way on slowly. No luck: another way back
    const W = len(w[0], w[1], w[2]), B = this.back, p = me.p; if (W > 2 && len(me.v[0], me.v[1], me.v[2]) < 0.7) this.stillT += dt; else this.stillT = 0; if ((this.squeeze -= dt) < 0) this.tries = 0;
    if (this.stillT > 0.6) { this.stillT = 0; this.squeeze = 1.8; const k = 1.5 * this.tries++; for (let i = 0; i < 3; i++) B[i] = p[i] + (this.rnd() - 0.5) * k; this.nav.ease(B, 0.9); this.wayI = -1; } const slow = this.squeeze > 0;
    if (slow && this.nav.clear(p[0], p[1], p[2]) < 0.7) { const x = B[0] - p[0], y = B[1] - p[1], z = B[2] - p[2], l = len(x, y, z) || 1; this.u[0] = x / l * 2.2; this.u[1] = y / l * 2.2; this.u[2] = z / l * 2.2; }
    else if ((this.tick -= dt) <= 0) {
      this.tick = 0.045; W1[0] = w[0] + E[0] * e; W1[1] = w[1] + E[1] * e * 0.5; W1[2] = w[2] + E[2] * e; if (slow && W > 2.5) for (let i = 0; i < 3; i++) W1[i] *= 2.5 / W; H.soft = this.slim || slow ? 0.12 : T.soft; H.r = this.slim || slow ? 0.4 : BODY; const u = H.steer(me.p, me.v, W1, Math.tan(f.tilt * D2R) * G9 * 0.95); for (let i = 0; i < 3; i++) this.u[i] = u[i];
      // no way straight on for a while: look for one round
      if (this.want && H.blocked) this.stuckT += 0.045; else this.stuckT = Math.max(0, this.stuckT - 0.03);
    }
    const S = this.scout; this.routeT += dt; if (S.state === 'busy') { S.search(110); if (S.state === 'found') { this.wayI = 0; S.state = 'idle'; } }
    else if (this.want && this.wayI < 0 && this.stuckT > 0.35 && this.routeT > 0.8) { W1[0] = this.gx; W1[1] = this.gy; W1[2] = this.gz; this.nav.ease(W1, 1); S.seek(me.p, W1); this.routeT = 0; this.stuckT = 0; } this.want = false;
  }
  _sticks(dt) {
    const o = this.out, me = this.me, T = this.T, u = this.u, K = this.K, psi = me.quad.heading(), sn = Math.sin(psi), cs = Math.cos(psi), k = Math.min(1, dt / T.hand), dead = 0.12;
    o.roll += (clamp((u[0] * cs - u[2] * sn) / STICK, -1, 1) - o.roll) * k; o.pitch += (clamp((-u[0] * sn - u[2] * cs) / STICK, -1, 1) - o.pitch) * k; const c = u[1] / (u[1] > 0 ? CLIMB : CLIMB * 0.7); o.thr += (0.5 + 0.5 * clamp(Math.abs(c) < 0.02 ? 0 : Math.sign(c) * (dead + (1 - dead) * Math.abs(c)), -1, 1) - o.thr) * Math.min(1, k * 1.5);
    // the nose: along its way, or at you when it means to shoot
    let h = psi, lead = 0; if (this.face && (K.sees || this.blind < 0.6)) { const t = this.dist / RULES.gun.speed; h = Math.atan2(-(this.dx + K.v[0] * t), -(this.dz + K.v[2] * t)) + this.err[3] * T.off * D2R; const q = this.dx * this.dx + this.dz * this.dz; if (q > 4) lead = clamp((this.dz * (K.v[0] - me.v[0]) - this.dx * (K.v[2] - me.v[2])) / q, -2.5, 2.5) * T.guess; } else { const v = me.v, x = u[0] + v[0], z = u[2] + v[2]; if (x * x + z * z > 4) h = Math.atan2(-x, -z); }
    const r = clamp((wrap(h - psi) * 5.5 + lead) / (T.yaw * D2R), -1, 1); o.yaw += (-Math.sign(r) * Math.abs(r) ** 0.714 - o.yaw) * k;      // lead: how fast you move across its view
  }

  // ---------------------------------------------------------------- the trigger
  _guns(dt) {
    const o = this.out, me = this.me, T = this.T, L = this.level; this.rest -= dt; const on = me.track && this.K.sees && this.grace <= 0; if (on) { this.aimT += dt; this.offT = 0; } else { this.offT += dt; if (this.offT > 0.2) this.aimT = 0; }
    if (this.pull > 0) { this.pull -= dt; o.guns = true; if (this.offT > 0.25 || this.pull <= 0) { o.guns = false; this.pull = 0; this.rest = this.in(T.rest); this.shotN++; } } else if (this.fire && on && this.rest <= 0 && this.aimT > L.react * 0.5) { this.pull = L.burst + 0.42; }
    if (me.locked && this.grace <= 0 && this.fire && this.dist > ROCKET) { this.lockT += dt; o.missile = this.lockT > 0.25 + L.react; } else this.lockT = 0;
  }
}
