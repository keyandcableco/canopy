// Canopy — js/fight/fight.js: the rules of a duel: you against one rival, guns that swivel a little and overheat, missiles you shake off by threading a window, what a hit
// does, who is ahead. Pure maths (no three.js, no page), so tools/test-fight.mjs plays whole fights in Node. What it looks and sounds like hears about it through on(e).
//
//   const F = new Fight(jungle, flight, { rival: 'veteran', damage: 'parts', goal: 5 }); F.on = e => ...;      flight: yours (js/fly/flight.js)
//   F.autolock (o.lock): off, and your guns shoot straight where the camera looks and your missiles fly straight on, whenever you like. The rival always locks on
//   each frame: flight.step(d); F.step(d, { guns: held, missile: pressed, auto: fires by itself, rockets: missiles too with auto-lock off, tilt: degrees });      F.threaded / F.crashed / F.returned from flight.on
import { PLAY } from '../const.js';
import { Flight } from '../fly/flight.js';
import { Solids, qrot, qirot } from '../fly/collide.js';
import { Ace } from './ace.js';
import { RIVAL } from './rival-spec.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, R2D = 180 / Math.PI, D2R = 1 / R2D, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), A = [0, 0, 0], B = [0, 0, 0], N = [0, 0, 0], U = [0, 0, 0], NEAR = [];

// everything that sets how a fight feels. Metres, seconds, degrees; hull is out of 100
export const RULES = {
  gun: { rate: 12, speed: 72, life: 0.75, hurt: 1.6, spread: 0.6, heat: 0.042, cool: 0.34, jam: 2.1, slew: 260, range: 42 },      // heat: per round (1 = too hot); cool: per second; jam: seconds shut after overheating
  swivel: { side: 7, easy: 34, level: 22, acro: 10 },      // how far the guns turn after a target: sideways, and up or down in each flight mode (in Easy the nose cannot be raised)
  missile: { stock: 1, max: 3, cone: 20, range: 65, lock: 1.1, turn: 170, r: 0.28, fuse: 0.8, blast: 2.4, hurt: 36, life: 9, arm: 0.35 },
  window: { hull: 25, again: 20 },      // what threading one is worth in a fight, and seconds until the same one gives again
  guard: 2.2,                           // seconds after coming back when nothing hurts
  credit: 4,                            // crash this soon after a hit and it counts as shot down
  start: [24, 36], back: [26, 46]       // metres between the two at the start, and when somebody comes back
};
// pace: how fast it flies beside you. aim: degrees it shoots wide. react: seconds before it answers what you do. hurt: how much of a hit's harm it does. missile: metres a second. gap: seconds between its missiles at least
export const RIVALS = [
  { id: 'rookie', name: 'Rookie', note: 'Slow to react, shoots wide', pace: 0.85, aim: 1.8, react: 0.6, hurt: 5, missile: 8.5, gap: 22, burst: 2 },
  { id: 'veteran', name: 'Veteran', note: 'Gets behind you if you let it', pace: 1.02, aim: 1.3, react: 0.4, hurt: 4.8, missile: 10, gap: 16, burst: 2.2 },
  { id: 'ace', name: 'Ace', note: 'Uses the trees better than you do', pace: 1.16, aim: 1.1, react: 0.25, hurt: 3.1, missile: 12, gap: 12, burst: 2.4 }
];
export const DAMAGE = [{ id: 'parts', name: 'Parts break', note: 'Hits chip propellers, the video, the battery and the gun' }, { id: 'bar', name: 'Health bar', note: 'Hits only cost health. It flies the same to the end' }];
export const GOALS = [3, 5, 10];

// one of the two. me: you
class Fighter {
  constructor(flight, me, r) { this.flight = flight; this.quad = flight.quad; this.me = me; this.r = r; this.score = 0; this.trail = Array.from({ length: 200 }, () => [0, 0, 0]); this.tn = 0; this.aim = [0, 0, -1]; this.gun = [0, 0, -1]; this.parts = { prop: [1, 1, 1, 1], video: 1, battery: 1, gun: 1 }; this.shots = this.hits = this.dodged = 0; this.fresh(); this.guard = 0; }
  fresh() { this.hull = 100; this.heat = this.jam = this.cool = this.charge = 0; this.lock = 0; this.locked = false; this.track = false; this.missiles = RULES.missile.stock; this.guard = RULES.guard; this.out = false; this.by = null; this.byT = -99; this.hurtT = -99; const P = this.parts; P.prop.fill(1); P.video = P.battery = P.gun = 1; this.wear(); this.tn = 0; this.dist = 0; this.sees = false; this.threat = null; this.exit = null; }
  // broken parts, felt in the air
  wear() { const q = this.quad, P = this.parts; for (let i = 0; i < 4; i++) q.wear[i] = P.prop[i] <= 0 ? 0 : 0.62 + 0.38 * P.prop[i]; q.cells = 0.8 + 0.2 * P.battery; }
  get p() { return this.quad.p; } get v() { return this.quad.v; }
  get flying() { return this.flight.state === 'fly'; }
  mark() { const p = this.p, l = this.trail, a = l[(this.tn + 199) % 200]; if (this.tn && dist(a, p) < 0.35) return; const b = l[this.tn % 200]; b[0] = p[0]; b[1] = p[1]; b[2] = p[2]; this.tn++; }
}

export class Fight {
  constructor(jungle, flight, o = {}) {
    this.J = jungle; this.S = jungle.solids; this.rival = RIVALS.find(r => r.id === o.rival) || RIVALS[1]; this.damage = o.damage || 'parts'; this.goal = o.goal || 5; this.autolock = o.lock !== false; this.seed = o.seed || 1 + Math.floor(Math.random() * 1e9); this.on = () => {};
    const foe = new Flight(jungle, { flight: 'easy', sprung: true, spec: RIVAL.spec }); this.me = new Fighter(flight, true, 0.2); this.foe = new Fighter(foe, false, RIVAL.r); this.me.other = this.foe; this.foe.other = this.me; this.all = [this.me, this.foe];
    foe.on = { hit: (v, mat, p) => this.say({ is: 'knock', who: this.foe, v, mat, p }), crash: why => this.crashed(this.foe, why), back: () => this.returned(this.foe), window: w => this.threaded(this.foe, w) };
    for (const f of this.all) f.flight.haven = () => this.haven(f); this.rounds = []; this.spare = []; this.missiles = []; this.given = new Map(); this.brain = new Ace(this, this.foe, this.rival); this.start();
  }
  rnd() { this.seed = this.seed * 16807 % 2147483647; return this.seed / 2147483647; }
  say(e) { e.t = this.t; this.on(e); }
  // done with it: your quad is whole again
  end() { this.me.fresh(); this.me.flight.haven = null; this.me.flight.lock = false; }

  start() {
    this.t = this.time = 0; this.left = 3.4; this.state = 'count'; this.said = 4; this.winner = null; this.rate = 1; this.overT = 0; this.rounds.length = this.missiles.length = 0; this.given.clear(); this.seeT = 0; this.gapT = 6; for (const f of this.all) { f.score = f.shots = f.hits = f.dodged = 0; f.fresh(); f.guard = 0; }
    const f = this.me.flight, s = this.J.spawn, h = this.opposite(s.p, s.yaw); f.start(); f.lock = this.foe.flight.lock = true; this.foe.flight.start(); this.foe.flight.float(h, Math.atan2(h[0] - s.p[0], h[2] - s.p[2])); this.brain.reset(); this.say({ is: 'begin' });
  }
  // where the rival waits at the start: ahead of you, in sight
  opposite(p, yaw) { let b = null, bs = -9; for (const R of this.J.routes) for (const q of R) { const d = dist(p, q); if (d < RULES.start[0] || d > RULES.start[1] || Math.hypot(q[0], q[2]) > PLAY - 12) continue; const c = (-(q[0] - p[0]) * Math.sin(yaw) - (q[2] - p[2]) * Math.cos(yaw)) / d, s = c + (this.clear(p, q) ? 1 : 0); if (s > bs && this.room(q, 0.8)) { bs = s; b = q; } } return b ? [...b] : [p[0] - Math.sin(yaw) * 25, p[1] + 3, p[2] - Math.cos(yaw) * 25]; }
  // where somebody comes back: on one of the ways through, not too near the other, facing them
  haven(f) { const o = f.other.p, L = this.J.routes, [lo, hi] = RULES.back; let b = null, bs = 1e9; for (let i = 0; i < 60; i++) { const R = L[Math.floor(this.rnd() * L.length)], q = R[Math.floor(this.rnd() * R.length)], d = dist(q, o), r = Math.hypot(q[0], q[2]); if (r > PLAY - 14 || !this.room(q, 0.8)) continue; const s = Math.max(0, lo - d, d - hi) + (this.clear(q, o) ? 4 : 0) + this.rnd(); if (s < bs) { bs = s; b = q; } } return b ? { p: [...b], yaw: Math.atan2(b[0] - o[0], b[2] - o[2]) } : null; }
  room(p, r) { const S = this.S; if (p[1] - r < Math.max(this.J.height(p[0], p[2]), this.J.waterY)) return false; S.near(p[0], p[1], p[2], r, NEAR); for (const s of NEAR) if (s.mat !== 'leaf' && !s.off && Solids.push(s, p[0], p[1], p[2], r, N) > 0) return false; return true; }
  // can a see b past the wood (leaves don't count)
  clear(a, b) { const d = dist(a, b); return d < 0.2 || this.S.ray(a[0], a[1], a[2], (b[0] - a[0]) / d, (b[1] - a[1]) / d, (b[2] - a[2]) / d, d, true, true) >= d - 0.2; }
  get live() { return this.state === 'live'; }
  // may f be shot at: in the air, not just back
  fair(f) { return this.live && !f.out && f.flying && f.guard <= 0; }

  // d: seconds. hands: { guns, missile, auto, tilt } for you
  step(d, hands) {
    if (d <= 0) return; this.t += d; const me = this.me, foe = this.foe, f = foe.flight;
    if (this.state === 'count') { this.left -= d; const n = Math.ceil(this.left - 0.4); if (n < this.said && n >= 0) { this.said = n; this.say(n ? { is: 'count', n } : { is: 'go' }); } if (this.said === 0) { this.state = 'live'; me.flight.lock = f.lock = false; } }
    else if (this.state === 'live') this.time += d; else this.overT += d;
    const s = this.brain.step(d); f.st.roll = s.roll; f.st.pitch = s.pitch; f.st.yaw = s.yaw; f.st.thr = s.thr; f.step(d); this.brain.guns = !!s.guns; this.brain.missile = !!s.missile;
    for (const x of this.all) { if (x.flying) { x.guard = Math.max(0, x.guard - d); x.mark(); } }
    if ((this.seeT -= d) <= 0) { this.seeT = 0.1; const c = this.clear(me.p, foe.p); me.sees = c; foe.sees = c; me.exit = this.exit(me); }
    this.sight(me, hands.tilt || 0, d); this.sight(foe, 0, d); this.shoot(me, d, hands.guns || hands.auto && me.track, hands.missile || hands.auto && me.locked && me.lockT > 0.5 || hands.rockets && !this.autolock && me.track && me.dist < 25 && !(this.t - me.sentT < 3)); this.shoot(foe, d, this.brain.guns, this.brain.missile && this.t - this.gapT > this.rival.gap);
    this.flyRounds(d); this.flyMissiles(d);
  }

  // where the guns point: ahead (in Easy by the heading, else where the camera looks), turned a little to where the other will be when a round gets there
  sight(f, tilt, d) {
    const q = f.quad, mode = f.flight.flight, o = f.other, G = RULES.gun; f.dist = dist(f.p, o.p); const free = f.me && !this.autolock; if (mode === 'easy' && !free) { const h = q.heading(); f.aim[0] = -Math.sin(h); f.aim[1] = 0; f.aim[2] = -Math.cos(h); } else { const a = tilt * D2R; A[0] = 0; A[1] = Math.sin(a); A[2] = -Math.cos(a); qrot(q.q, A, f.aim); }
    let t = f.dist / G.speed; for (let k = 0; k < 2; k++) { for (let i = 0; i < 3; i++) B[i] = o.p[i] + o.v[i] * t - f.p[i]; t = Math.hypot(B[0], B[1], B[2]) / G.speed; } const l = Math.hypot(B[0], B[1], B[2]) || 1; for (let i = 0; i < 3; i++) B[i] /= l;
    f.lead = f.lead || [0, 0, 0]; for (let i = 0; i < 3; i++) f.lead[i] = B[i];
    // how far off the target is, sideways and up, seen from where it points
    const hx = Math.atan2(-f.aim[0], -f.aim[2]), side = Math.abs(turn(Math.atan2(-B[0], -B[2]) - hx)) * R2D * Math.sqrt(Math.max(0.02, 1 - B[1] * B[1])), up = Math.abs(Math.asin(clamp(B[1], -1, 1)) - Math.asin(clamp(f.aim[1], -1, 1))) * R2D, off = Math.acos(clamp(B[0] * f.aim[0] + B[1] * f.aim[1] + B[2] * f.aim[2], -1, 1)) * R2D, W = RULES.swivel;
    const reach = free ? off < Math.atan((o.r + 0.12) / Math.max(1, f.dist)) * R2D + 0.4 : mode === 'acro' ? off < W.acro : side < W.side && up < W[mode]; f.off = off; f.track = reach && f.sees && f.dist < G.range && this.fair(o); const w = f.track && !free ? B : f.aim, c = clamp(f.gun[0] * w[0] + f.gun[1] * w[1] + f.gun[2] * w[2], -1, 1), ang = Math.acos(c) * R2D, k = ang < 0.01 || ang > 100 ? 1 : Math.min(1, G.slew * d / ang); for (let i = 0; i < 3; i++) f.gun[i] += (w[i] - f.gun[i]) * k; const g = Math.hypot(f.gun[0], f.gun[1], f.gun[2]) || 1; for (let i = 0; i < 3; i++) f.gun[i] /= g;
    // the missile's eye: wider, but it takes a moment
    const M = RULES.missile, see = !free && side < M.cone && up < (mode === 'easy' ? 40 : 28) && f.sees && f.dist < M.range && f.dist > 4 && f.flying && this.fair(o) && f.missiles > 0, was = f.locked, had = f.lock; f.lock = clamp(f.lock + (see ? d / (M.lock * (f.me ? 1 : 1 + this.rival.react)) : -d * 1.6), 0, 1); f.locked = f.lock >= 1; f.lockT = f.locked ? (f.lockT || 0) + d : 0;
    if (f.locked !== was) this.say({ is: f.locked ? 'locked' : 'unlocked', who: f }); else if (had === 0 && f.lock > 0) this.say({ is: 'locking', who: f });
  }

  shoot(f, d, guns, missile) {
    const G = RULES.gun, L = this.rival, worn = 1 + (1 - f.parts.gun) * 0.8; f.cool -= d; f.firing = false; if (f.jam > 0) { f.jam -= d; f.heat = clamp(f.jam / G.jam, 0, 1); if (f.jam <= 0) { f.heat = 0; this.say({ is: 'cool', who: f }); } } else f.heat = Math.max(0, f.heat - d * G.cool / worn * (f.cool > -0.12 ? 0.35 : 1));
    const can = this.live && f.flying && !f.out; if (!can) { f.charge = 0; return; }
    if (!f.me) { f.charge = clamp(f.charge + (guns && f.jam <= 0 ? d / 0.42 : -d * 3), 0, 1); if (f.charge < 1) guns = false; }      // its eye swells before it shoots, so you can see it coming
    if (guns && f.jam <= 0) {
      f.firing = true; if (f.cool <= 0) {
        f.cool = Math.max(f.cool, -d) + 1 / G.rate * (f.me ? 1 : 1.5); f.shots++; f.heat += G.heat * worn; const b = this.spare.pop() || { p: [0, 0, 0], v: [0, 0, 0], o: [0, 0, 0] }, s = (f.me ? G.spread : L.aim) * D2R; b.by = f; b.age = 0; b.id = this.shotN = (this.shotN || 0) + 1; f.side = -(f.side || 1); qrot(f.quad.q, [f.side * f.r * 0.45, -0.04, -0.08], A);
        let l = 0; for (let i = 0; i < 3; i++) { b.o[i] = b.p[i] = f.p[i] + A[i]; b.v[i] = f.p[i] + f.gun[i] * Math.max(8, f.dist) - b.p[i]; l += b.v[i] ** 2; } l = Math.sqrt(l); for (let i = 0; i < 3; i++) b.v[i] = (b.v[i] / l + (this.rnd() + this.rnd() - 1) * s * 1.4) * G.speed; this.rounds.push(b); this.say({ is: 'round', who: f, b });
        if (f.heat >= 1) { f.heat = 1; f.jam = G.jam; this.say({ is: 'jam', who: f }); }
      }
    }
    const rocket = f.me && !this.autolock; if (missile && (f.locked || rocket && f.cool < 0.5 && !(this.t - f.sentT < 0.6)) && f.missiles > 0) { f.sentT = this.t; f.missiles--; f.lock = 0; f.locked = false; f.lockT = 0; if (!f.me) this.gapT = this.t; const m = { by: f, at: f.other, p: [f.p[0], f.p[1] - 0.12, f.p[2]], d: [...f.gun], v: 6, top: f.me ? 17 : L.missile, age: 0, i: -1, rocket, snag: null, dead: false, eta: 9 }; this.missiles.push(m); this.say({ is: 'launch', who: f, m }); }
  }

  // what a round went into at p, for its dust and its sound: 'ground' (in winter 'snow', or 'ice' over the stream), 'stone' (masonry) or 'wood' (all else)
  struck(p) { const J = this.J, h = J.height(p[0], p[2]); if (p[1] - (J.winter ? Math.max(h, J.waterY) : h) < 0.14) return !J.winter ? 'ground' : h < J.waterY ? 'ice' : 'snow'; this.S.near(p[0], p[1], p[2], 0.15, NEAR); for (const s of NEAR) if (s.mat === 'stone' && !s.off && Solids.push(s, p[0], p[1], p[2], 0.12, N) > 0) return 'stone'; return 'wood'; }
  flyRounds(d) {
    const L = this.rounds, G = RULES.gun; for (let i = L.length - 1; i >= 0; i--) {
      const b = L[i], v = b.v, sp = Math.hypot(v[0], v[1], v[2]), len = sp * d, u = U; u[0] = v[0] / sp; u[1] = v[1] / sp; u[2] = v[2] / sp; const wall = this.S.ray(b.p[0], b.p[1], b.p[2], u[0], u[1], u[2], len, true, true), go = Math.min(len, wall), o = b.by.other; b.age += d; let gone = b.age > G.life;
      if (!o.out && o.flight.state !== 'hang') { let k = 0; for (let j = 0; j < 3; j++) k += (o.p[j] - b.p[j]) * u[j]; k = clamp(k, 0, go); const x = b.p[0] + u[0] * k - o.p[0], y = b.p[1] + u[1] * k - o.p[1], z = b.p[2] + u[2] * k - o.p[2], r = o.r + (b.by.me ? 0.1 : 0.04); if (x * x + y * y + z * z < r * r) { b.by.hits++; this.hurt(o, G.hurt * (b.by.me ? 1 : this.rival.hurt), [o.p[0] + x, o.p[1] + y, o.p[2] + z], b.by, 'gun'); gone = true; } }
      for (let j = 0; j < 3; j++) b.p[j] += u[j] * go; if (!gone && wall < len) { gone = true; this.say({ is: 'strike', p: [...b.p], d: [...u], who: b.by, mat: this.struck(b.p) }); } if (gone) { L.splice(i, 1); this.spare.push(b); }
    }
  }

  // a missile goes straight for its target when the way is clear, else along the path the target flew: so a tree does not save you, but a window does
  flyMissiles(d) {
    const M = RULES.missile, L = this.missiles; for (const f of this.all) f.threat = null;
    for (let i = L.length - 1; i >= 0; i--) {
      const m = L[i], o = m.at, T = o.trail, last = o.tn - 1; m.age += d; m.v += (m.top - m.v) * Math.min(1, d * 2.2); let to = o.p, D = dist(m.p, o.p); m.eta = D / Math.max(1, m.v);
      if (m.rocket) ; else if (m.snag) to = m.snag.c; else if (o.out || o.flight.state === 'hang' || o.flight.state === 'lost') m.blind = true; else if (!m.blind) {
        if ((m.look = (m.look || 0) - d) <= 0) { m.look = 0.08; m.direct = this.wide(m.p, o.p, M.r + 0.12); } if (!m.direct && last > 2) { let b = 1e9, at = Math.max(m.i, last - 190, 0); for (let k = at; k <= last; k++) { const e = dist(T[k % 200], m.p); if (e < b) { b = e; at = k; } } m.i = at; to = T[Math.min(last, at + 5) % 200]; } else m.i = -1;
      }
      if (!m.blind && !m.rocket && m.age > M.arm) { let l = 0; for (let k = 0; k < 3; k++) { A[k] = to[k] + (to === o.p ? o.v[k] * Math.min(0.35, m.eta * 0.5) : 0) - m.p[k]; l += A[k] * A[k]; } l = Math.sqrt(l) || 1; const c = clamp((A[0] * m.d[0] + A[1] * m.d[1] + A[2] * m.d[2]) / l, -1, 1), a = Math.acos(c) * R2D, k = a < 0.05 ? 1 : Math.min(1, M.turn * d / a); let g = 0; for (let j = 0; j < 3; j++) { m.d[j] += (A[j] / l - m.d[j]) * k; g += m.d[j] ** 2; } g = Math.sqrt(g) || 1; for (let j = 0; j < 3; j++) m.d[j] /= g; }
      const len = m.v * d, wall = this.S.ray(m.p[0], m.p[1], m.p[2], m.d[0], m.d[1], m.d[2], len + M.r, true, true); for (let j = 0; j < 3; j++) m.p[j] += m.d[j] * Math.min(len, Math.max(0, wall - M.r * 0.5)); D = dist(m.p, o.p);
      if (m.snag && (dist(m.p, m.snag.c) < 0.7 || m.age > m.snag.t + 3)) { this.boom(m, 'window'); L.splice(i, 1); continue; }
      if (!m.snag && !m.blind && D < M.fuse + o.r) { this.boom(m, 'hit'); L.splice(i, 1); continue; }
      if (wall < len + M.r) { this.boom(m, 'wood'); L.splice(i, 1); continue; } if (m.age > M.life) { this.boom(m, 'spent'); L.splice(i, 1); continue; }
      if (!m.snag && !m.blind && !m.rocket && (!o.threat || m.eta < o.threat.eta)) o.threat = m;
    }
  }
  // is there room for a ball of radius r all the way from a to b
  wide(a, b, r) { const d = dist(a, b); if (!this.clear(a, b)) return false; const n = Math.min(24, Math.ceil(d / 0.7)); for (let i = 1; i < n; i++) { const k = i / n, x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k, z = a[2] + (b[2] - a[2]) * k; if (y - r < this.J.height(x, z)) return false; this.S.near(x, y, z, r, NEAR); for (const s of NEAR) if (s.mat !== 'leaf' && !s.off && Solids.push(s, x, y, z, r, N) > 0) return false; } return true; }
  boom(m, why) { const M = RULES.missile; m.dead = true; this.say({ is: 'boom', who: m.by, m, why, p: [...m.p] }); const o = m.at, d = dist(m.p, o.p) - o.r; if (why !== 'window' && d < M.blast) this.hurt(o, M.hurt * clamp(1.25 - d / M.blast, 0, 1) * (m.by.me ? 1 : 1.5), m.p, m.by, 'missile'); if (why !== 'hit' && !m.rocket) o.dodged++; }

  // a hit: at is where, in the world
  hurt(f, n, at, by, how) {
    if (!this.fair(f)) { this.say({ is: 'shield', who: f, p: [...at] }); return; } f.hull -= n; f.by = by; f.byT = f.hurtT = this.t; let part = ''; for (let i = 0; i < 3; i++) A[i] = at[i] - f.p[i]; qirot(f.quad.q, A, B); const q = f.quad, k = how === 'gun' ? 1 : 3;
    if (this.damage === 'parts') {
      const P = f.parts, r = this.rnd(); if (r < 0.5) { const i = (B[0] > 0 ? 0 : 2) + (B[2] > 0 ? 0 : 1); part = 'prop'; P.prop[i] = Math.max(0, P.prop[i] - 0.2 * k * n / 4 / (how === 'gun' ? 1 : 10)); f.hurtProp = i; } else { part = r < 0.68 ? 'video' : r < 0.84 ? 'battery' : 'gun'; P[part] = Math.max(0, P[part] - 0.24 * (how === 'gun' ? n / 4 : 1.6)); } f.wear();
    }
    for (let i = 0; i < 3; i++) q.w[i] += (this.rnd() - 0.5) * (how === 'gun' ? 2.2 : 14); if (how === 'missile') { const l = Math.hypot(A[0], A[1], A[2]) || 1; for (let i = 0; i < 3; i++) q.v[i] -= A[i] / l * 3.5; }
    this.say({ is: 'hurt', who: f, by, p: [...at], n, part, how }); const lost = this.damage === 'parts' && f.parts.prop.some(v => v <= 0); if (f.hull <= 0 || lost) this.down(f, by, lost && f.hull > 0 ? 'prop' : how);
  }
  down(f, by, how) { if (f.out || !this.live) return; f.out = true; f.hull = 0; by.score++; if (how !== 'crash') f.flight.crash('shot', 0, how === 'prop'); this.say({ is: 'down', who: f, by, how }); if (by.score >= this.goal) { f.flight.stay = true; this.state = 'over'; this.winner = by; this.overT = 0; this.rate = 0.3; this.say({ is: 'over', who: by }); } }

  // ---- what the two flights tell
  threaded(f, w) {
    for (const m of this.missiles) if (m.at === f && !m.snag && !m.blind && !m.rocket) { m.snag = { c: w.c, t: m.age }; f.shaken = (f.shaken || 0) + 1; this.say({ is: 'shaken', who: f, m, w }); }
    if (!this.live || f.out) return; const k = (f.me ? 'm' : 'f') + w.i, was = this.given.get(k); if (was !== undefined && this.t - was < RULES.window.again) return; this.given.set(k, this.t); const P = f.parts, got = []; if (f.heat > 0.05 || f.jam > 0) got.push('cool'); f.heat = f.jam = 0; if (f.missiles < RULES.missile.max) { f.missiles++; got.push('missile'); }
    if (f.hull < 100) { f.hull = Math.min(100, f.hull + RULES.window.hull); got.push('hull'); } let b = 1, at = -1; P.prop.forEach((v, i) => { if (v < b) { b = v; at = i; } }); let part = at < 0 ? null : 'prop'; for (const x of ['video', 'battery', 'gun']) if (P[x] < b) { b = P[x]; part = x; } if (part) { if (part === 'prop') P.prop[at] = 1; else P[part] = 1; f.wear(); got.push(part); } this.say({ is: 'supply', who: f, w, got });
  }
  // flew into something, or out of the area. Soon after a hit it was the other's doing
  crashed(f, why) { if (why === 'shot' || !this.live) return; if (f.by && this.t - f.byT < RULES.credit && !f.out) this.down(f, f.by, 'crash'); else this.say({ is: 'crash', who: f, why }); }
  returned(f) { if (f.out) f.fresh(); else { f.guard = RULES.guard; f.lock = 0; f.tn = 0; } if (f === this.foe) this.brain.reset(); this.say({ is: 'back', who: f }); }
  // the window to run for: near, and not behind you
  exit(f) { const v = f.v, s = Math.hypot(v[0], v[1], v[2]), h = f.quad.heading(), dx = s > 2 ? v[0] / s : -Math.sin(h), dy = s > 2 ? v[1] / s : 0, dz = s > 2 ? v[2] / s : -Math.cos(h); let b = null, bs = 48; for (const w of f.flight.windows) { const x = w.c[0] - f.p[0], y = w.c[1] - f.p[1], z = w.c[2] - f.p[2], d = Math.hypot(x, y, z); if (d < 1.2 || d > 40) continue; const c = (x * dx + y * dy + z * dz) / d, k = d * (1.7 - 0.8 * c) + (w.level - 1) * 3 + Math.abs(y) * 0.8 - (w === f.exit ? 3 : 0); if (k < bs) { bs = k; b = w; } } return b; }
}
const turn = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
