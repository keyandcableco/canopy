// Canopy — js/fly/flight.js: one flight through the jungle, without a picture: the quad and its flight controller in 1 ms steps, hanging in the air until the
// pilot is ready, hits, crashes and the safe spot you come back to, the windows you thread, the edge of the area. Pure maths, so tools/test-fly.mjs flies it in Node.
//
//   const f = new Flight(jungle, { flight: 'easy', blades: 3, sprung: false, radio: false }); f.on = { hit, crash, back, window, streak };
//   const f = upriver(river, { ... });                   the same in the cruiser, up the river (js/grow/river.js), whose windows and solids come and go on the way
//   Object.assign(f.st, sticks); f.step(seconds);        then f.pose is where to draw it, between the last two steps
import { Solids } from './collide.js';
import { Quad, derive } from './physics.js';
import { Pilot } from './pilot.js';
import { fitted } from './props.js';
import { CRAFT, CRUISER } from './craft-spec.js';
import { round, river } from './bounds.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, H = 0.001, N = [0, 0, 0], U = [0, 0, 0], PUSH = [0, 0, 0], NEAR = [];

// The three ways to fly, gentlest first. id: the flight controller's name for it (js/fly/pilot.js). osd: as goggles write it
export const FLIGHTS = [
  { id: 'easy', name: 'Easy', osd: 'EASY', note: 'Let go and it stops and hovers' },
  { id: 'level', name: 'Angle', osd: 'ANGL', note: 'Levels itself. The throttle is the real thing' },
  { id: 'acro', name: 'Manual', osd: 'ACRO', note: 'Nothing helps. For flips and rolls' }
];
export const HARD = 5;            // m/s straight into something solid that brings it down
export const TUMBLE = 0.5, SHOT = 1.6, LOST = 0.45;      // seconds falling after a hard hit, and shot down; seconds without a picture after water or the edge
const SPOTS = 8;                  // safe places kept, half a second apart

// the stick that gives g times the thrust of a hover (from Sky Sticks' trick.js)
export function thrFor(q, f, g) {
  const d = q.d, fc = q.spec.fc, idle = fc.idle, span = 1 - idle, base = k => clamp((d.volts(Math.sqrt(Math.max(0, k) * d.hoverT / d.kT)) / q.vb - idle) / span, 0, 1), b = base(g);
  if (!f.hoverMid) return b; const h = clamp((d.volts(d.hoverW) / q.vb - idle) / span, 0.05, 0.9), y = b < h ? b / h - 1 : (b - h) / (1 - h); return clamp(0.5 + y / 2, 0, 1);
}
// still air under the trees, or nearly: a slow drift of a few tenths of a metre a second
function breeze(x, y, z, t, o) { const k = 0.12 + Math.min(0.3, y * 0.012); o[0] = k * Math.sin(t * 0.31 + x * 0.05 + z * 0.02); o[1] = k * 0.35 * Math.sin(t * 0.47 + x * 0.03); o[2] = k * Math.sin(t * 0.23 + z * 0.06 + 2); }

export class Flight {
  // In winter (jungle.winter) the floor is snow, and ice over the stream: `height` is still the stream's bed, so that tells the two apart (`under`, for how it bounces and sounds).
  // The river is cold by the place: it has an `under(x, z)` of its own, 'ice', 'snow' or nothing, and where that says something there is no water to fall into.
  // spec: the craft's numbers. bounds: where it may fly (js/fly/bounds.js). endless: a pack that never runs down, real: one that can run out. room, brisk: a safe spot is clear by so many metres, and is not taken at more than so many m/s
  constructor(jungle, o = {}) {
    this.spec = o.spec || CRAFT.spec; this.haven = null; this.lock = false; this.stay = false;      // haven: where a fight puts you back; lock: hangs until it says go; stay: lost the fight, so no coming back
    this.bounds = o.bounds || (jungle.mid ? river(jungle) : round(jungle)); this.top = this.bounds.top; this.room = o.room || 0.5; this.brisk = o.brisk || 16; this.left = 99; this.high = false; this.fall = TUMBLE;
    this.J = jungle; this.flight = o.flight || 'easy'; this.blades = o.blades || 3; this.real = !!o.real; this.sprung = !!o.sprung; this.radio = !!o.radio; this.on = {}; this.st = { roll: 0, pitch: 0, yaw: 0, thr: 0.5 };
    this.quad = new Quad(fitted(this.spec, this.blades), { solids: jungle.solids, gravity: 9.81, wind: breeze, under: jungle.winter ? (x, z) => jungle.height(x, z) < jungle.waterY ? 'ice' : 'snow' : jungle.under ? (x, z) => jungle.under(x, z) : null }); this.quad.endless = !!o.endless; this.pilot = new Pilot(this.quad); this.revs = this.quad.d.fullW / derive(this.spec).fullW;
    this.pose = { p: [0, 0, 0], q: [0, 0, 0, 1] }; this._was = new Float64Array(7); this._last = [0, 0, 0]; this._jam = [0, 0, 0]; this.spots = Array.from({ length: SPOTS }, () => ({ p: [0, 0, 0], yaw: 0, t: -1 })); this.home = { p: [...jungle.spawn.p], yaw: jungle.spawn.yaw, t: 0 };
    this.moving = jungle.changed !== undefined; this.seen = new Set(); this._list();      // moving: a river. seen: the windows found, by id
    this.apply(); this.start();
  }
  // the windows, made ready for the crossing test. On a river it is done again whenever a piece of it came or went: a window that stood before keeps its object and its number (id)
  _list() {
    const L = this.J.windows, was = this.windows || [], out = []; this.changed = this.J.changed;
    for (let i = 0; i < L.length; i++) {
      const w = L[i], id = w.id === undefined ? i : w.id; let o = this.moving ? was.find(x => x.id === id) : null;
      if (!o) { const l = Math.hypot(...w.n) || 1, n = w.n.map(v => v / l), h = Math.hypot(n[0], n[2]), r = h > 0.05 ? [-n[2] / h, 0, n[0] / h] : w.right || [1, 0, 0],      /* a hole in a roof says itself how it is turned */ u = [r[1] * n[2] - r[2] * n[1], r[2] * n[0] - r[0] * n[2], r[0] * n[1] - r[1] * n[0]]; o = { i, id, c: w.c, n, r, u, hw: w.w / 2 * 1.08, hh: w.h / 2 * 1.08, level: w.level, kind: w.kind, route: w.route, found: this.seen.has(id) }; } o.i = out.length; out.push(o);
    }
    this.windows = out;
  }
  // the settings, into the flight controller
  apply() { const f = this.pilot; f.setMode(this.flight); f.speed = f.tilt = null; f.yawMax = f.climb = 0; f.hoverMid = this.sprung; }
  setFlight(id) {
    if (id === this.flight) return; const l = this.pilot.landed, was = this.manualThr; this.flight = id;
    if (this.state === 'fly' && !this.sprung && was !== this.manualThr) this.float([...this.quad.p], this.quad.heading());      // the throttle means something else now: wait until the stick is right
    this.apply(); this.pilot.reset(); this.pilot.landed = l;
  }
  setHands(sprung, radio) { if (sprung === this.sprung && radio === this.radio) return; this.sprung = sprung; this.radio = radio; this.apply(); }
  // other propellers, on the bench or in the air: they go on turning at the speed that lifts the same
  setBlades(n) { if (n === this.blades) return; this.blades = n; const q = this.quad, k = q.d.kT; q.spec = fitted(this.spec, n); q.d = derive(q.spec); this.pilot.tune(); for (let i = 0; i < 4; i++) q.mw[i] *= Math.sqrt(k / q.d.kT); this.revs = q.d.fullW / derive(this.spec).fullW; }
  get manualThr() { return this.flight !== 'easy'; }
  hoverStick() { return thrFor(this.quad, this.pilot, 1); }

  // a fresh run from the start: full pack, clock, windows and streak at nothing
  start() { const s = this.home; this.t = this.time = 0; this.found = this.streak = this.best = 0; this.lastWin = -1; this.lastWinT = -9; this.seen.clear(); for (const w of this.windows) w.found = false; for (const s of this.spots) s.t = -1; this.quad.soc = 1; this.quad.vb = this.quad.voc(); this.float(s.p, s.yaw); }
  // in the air, held still by nobody in particular until the pilot is ready: with a real throttle, until the stick is at the hover
  float(p, yaw) {
    const q = this.quad; this.stay = false; this.state = 'hang'; this.why = ''; this.stateT = 0; this.signal = 0; this.acc = 0; this.hang = this.hang || { p: [0, 0, 0], yaw: 0, need: -1, e: 0, tol: 0 }; const h = this.hang; for (let i = 0; i < 3; i++) h.p[i] = p[i]; h.yaw = yaw; h.need = -1; h.e = 0;
    this.down = this.jam = this.safeT = this.calm = 0; this.bump = 9; q.armed = true; q.crashed = false; this.pilot.reset(); this.pilot.landed = false; this._pin(); for (let i = 0; i < 3; i++) this._last[i] = this._jam[i] = q.p[i];
  }
  _pin() { const q = this.quad, h = this.hang, t = this.stateT, k = 0.015 * Math.min(1, t); q.place(h.p[0], h.p[1] + Math.sin(t * 2.1) * k, h.p[2], h.yaw); q.mw.fill(q.d.hoverW); this._save(); this._mix(1); }
  _save() { const w = this._was, q = this.quad; w[0] = q.p[0]; w[1] = q.p[1]; w[2] = q.p[2]; w[3] = q.q[0]; w[4] = q.q[1]; w[5] = q.q[2]; w[6] = q.q[3]; }
  // where to draw it: a part k of the way from the step before to the last one
  _mix(k) { const w = this._was, q = this.quad, P = this.pose; for (let i = 0; i < 3; i++) P.p[i] = w[i] + (q.p[i] - w[i]) * k; let l = 0; for (let i = 0; i < 4; i++) { P.q[i] = w[3 + i] + (q.q[i] - w[3 + i]) * k; l += P.q[i] * P.q[i]; } l = 1 / Math.sqrt(l); for (let i = 0; i < 4; i++) P.q[i] *= l; }

  // dt: seconds of flying since the last frame
  step(dt) {
    const q = this.quad, f = this.pilot, s = this.st; this.t += dt; this.stateT += dt; if (this.moving && this.J.changed !== this.changed) this._list();
    if (this.state === 'hang') {
      const h = this.hang; this._pin(); h.need = this.manualThr && !this.sprung ? this.hoverStick() : this.radio ? 0.5 : -1; const was = h.e, e = h.e = h.need < 0 ? 0 : s.thr - h.need;
      h.tol = Math.min(0.09, h.need * 0.15); if (!this.lock && this.stateT > 0.6 && (Math.abs(e) < h.tol || h.need < 0 || was * e < 0)) { this.state = 'fly'; this.stateT = 0; f.reset(); f.landed = false; } else return;      // yours as the stick reaches the hover or passes it
    }
    if (this.state === 'lost') { if (this.stateT > LOST && !this.stay) this.back(); return; }
    if (this.state === 'fly') this.time += dt;
    const push = this.bounds.push(q.p, q.v, PUSH); this.acc += dt; let n = Math.floor(this.acc / H); this.acc -= n * H; for (; n > 0; n--) { if (n === 1) this._save(); f.step(H, s); q.step(H, f.out); if (push) for (let i = 0; i < 3; i++) q.v[i] += PUSH[i] * H; } this._mix(clamp(this.acc / H, 0, 1));
    if (q.soc < 0.3 && !this.real) q.soc = 0.3;            // the pack runs down as a real one does, but never out: nothing here makes you land (but on the journey: js/journey/journey.js)
    if (q.bad || !Number.isFinite(q.p[0] + q.p[1] + q.p[2] + q.q[0] + q.q[3] + q.v[0] + q.v[1] + q.v[2] + q.w[0] + q.w[1] + q.w[2] + q.mw[0] + q.mw[1] + q.mw[2] + q.mw[3] + q.vb)) { this._heal(); return; }
    this._bumps(dt); if (this.state === 'tumble') { if (this.stateT > this.fall && !this.stay) this.back(); return; }
    this._windows(); this._trouble(dt); for (let i = 0; i < 3; i++) this._last[i] = q.p[i];
  }
  // the sums went wrong (never seen in flight): put it back in the air, whole
  _heal() { const q = this.quad; console.warn('flight numbers went wrong: starting again'); q.bad = false; for (const a of [q.u, q.cur, q.thrust, q.gust, q._n]) a.fill(0); q.vb = q.voc(); q.amps = q.wash = 0; this.healed = (this.healed || 0) + 1; this.back(); }

  _bumps(dt) {
    const q = this.quad; this.bump += dt; for (const h of q.hits) if (h.v > 0.5 && !(q.armed && this.pilot.landed)) { this.bump = 0; if (this.on.hit) this.on.hit(h.v, h.mat, h.p, h.n); } q.hits.length = 0;
    const k = q.knock; q.knock = 0; if (this.state !== 'fly') return; if (k > 0.6) { this.bump = 0; if (this.streak) { if (this.on.streak) this.on.streak(this.streak); this.streak = 0; } } if (k > HARD) this.crash('hit', k);
  }
  // hit: something hard, down: on its back or wedged, water, range: out of the area, empty: the pack has run out, shot: in a fight (running: with a prop gone the other motors go on)
  crash(why, v = 0, running = false) { if (this.state !== 'fly') return; const fall = why === 'hit' || why === 'down' || why === 'shot' || why === 'empty'; this.fall = why === 'shot' || why === 'empty' ? SHOT : TUMBLE; this.state = fall ? 'tumble' : 'lost'; this.why = why; this.stateT = 0; this.streak = 0; if (fall && !running) this.quad.crashed = true; if (this.on.crash) this.on.crash(why, v); }
  // back at a safe spot: the newest that is a second old and a few metres from where it went wrong (and still stands: a river is taken away behind you)
  back() {
    const p = this.quad.p, why = this.why, h = this.haven && this.haven(why); if (h) { for (const s of this.spots) s.t = -1; this.float(h.p, h.yaw); if (this.on.back) this.on.back(why); return; } let b = null; for (const s of this.spots) if (s.t >= 0 && this.t - s.t > 1.2 && Math.hypot(s.p[0] - p[0], s.p[1] - p[1], s.p[2] - p[2]) > 2.5 && this.bounds.spotOk(s.p) && (!b || s.t > b.t)) b = s;
    if (!b) for (const s of this.spots) if (s.t >= 0 && (!b || s.t < b.t)) b = s; b = b && this.bounds.spotOk(b.p) ? b : this.bounds.refuge(p) || b || this.home; const t = b.t; for (const s of this.spots) if (s.t > t) s.t = -1;      // what came after it led to the crash
    this.float(b.p, why === 'range' ? this.bounds.home(b.p) : b.yaw); if (this.on.back) this.on.back(why);
  }

  // through the gap of a window: the path since the last frame crosses its opening, either way, with nothing touched just before
  _windows() {
    const a = this._last, b = this.quad.p, W = this.windows;
    for (let i = 0; i < W.length; i++) {
      const w = W[i], c = w.c, n = w.n, x = b[0] - c[0], y = b[1] - c[1], z = b[2] - c[2]; if (x * x + y * y + z * z > 16 + w.hw * w.hw) continue;
      const s0 = (a[0] - c[0]) * n[0] + (a[1] - c[1]) * n[1] + (a[2] - c[2]) * n[2], s1 = x * n[0] + y * n[1] + z * n[2]; if (s0 > 0 === s1 > 0) continue;
      const t = s0 / (s0 - s1), px = a[0] + (b[0] - a[0]) * t - c[0], py = a[1] + (b[1] - a[1]) * t - c[1], pz = a[2] + (b[2] - a[2]) * t - c[2]; if (Math.abs(px * w.r[0] + py * w.r[1] + pz * w.r[2]) > w.hw || Math.abs(px * w.u[0] + py * w.u[1] + pz * w.u[2]) > w.hh) continue;
      if (this.bump < 0.25) { if (this.on.brush) this.on.brush(w); continue; } const again = this.lastWin === w.id; if (again && this.t - this.lastWinT < 1.5) continue; const fresh = !w.found; if (fresh) { w.found = true; this.seen.add(w.id); this.found++; } if (!again || !this.streak) this.streak++; this.best = Math.max(this.best, this.streak); this.lastWin = w.id; this.lastWinT = this.t; if (this.on.window) this.on.window(w, fresh);
    }
  }
  clear(x, y, z, r) { this.J.solids.near(x, y, z, r, NEAR); for (const s of NEAR) if (s.mat !== 'leaf' && !s.off && Solids.push(s, x, y, z, r, N) > 0) return false; return true; }

  // water (not in winter, nor where the river is frozen: the stream is ice, and the grower made it the floor), the edge of the area, lying on its back, wedged; and good places to come back to
  _trouble(dt) {
    const q = this.quad, p = q.p, J = this.J, gy = J.height(p[0], p[2]); if (this.state !== 'fly') return;
    if (!J.winter && p[1] - 0.03 < J.waterY && gy < J.waterY && !(J.under && J.under(p[0], p[2]))) { this.crash('water'); return; }
    const B = this.bounds; this.left = B.left(p); this.high = B.high;      // metres to the edge of the area, and whether that is the ceiling
    this.signal = B.signal(p); if (this.signal >= 1) { this.crash('range'); return; }
    const up = q.up(U)[1], sp = Math.hypot(q.v[0], q.v[1], q.v[2]); if (q.contact > 0.3 && up < 0.35 && sp < 1.2) this.down += dt; else this.down = Math.max(0, this.down - dt * 2);
    const j = this._jam; if (q.contact > 0.05 && this.st.thr > 0.12 + (this.manualThr ? this.hoverStick() : 0.5)) { if (Math.hypot(p[0] - j[0], p[1] - j[1], p[2] - j[2]) > 0.4) { for (let i = 0; i < 3; i++) j[i] = p[i]; this.jam = 0; } else this.jam += dt; } else { this.jam = Math.max(0, this.jam - dt * 0.2); if (!this.jam) for (let i = 0; i < 3; i++) j[i] = p[i]; }
    if (this.down > 0.8 || this.jam > 1.6) { this.crash('down'); return; }
    if (up > 0.6 && this.bump > 0.7 && q.leaf === 0 && sp < this.brisk) this.calm += dt; else this.calm = 0; this.safeT += dt;
    if (this.safeT > 0.5 && this.calm > 0.4 && this.signal === 0 && B.spotOk(p) && p[1] > Math.max(gy, J.waterY) + 0.7 && this.clear(p[0], p[1], p[2], this.room)) { this.safeT = 0; let o = this.spots[0]; for (const s of this.spots) if (s.t < o.t) o = s; for (let i = 0; i < 3; i++) o.p[i] = p[i]; o.yaw = q.heading(); o.t = this.t; }
  }
}

// a flight up the river: the seven-inch, air that turns you back instead of an edge, a pack that never empties
export const upriver = (R, o = {}) => new Flight(R, { spec: CRUISER.spec, endless: true, room: 0.65, brisk: 28, ...o });
// and one with a pack that runs out, of so many mAh: the journey
export const upstream = (R, mah, o = {}) => new Flight(R, { spec: { ...CRUISER.spec, batt: { ...CRUISER.spec.batt, mah } }, real: true, room: 0.65, brisk: 28, ...o });
