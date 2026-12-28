// Canopy — js/journey/journey.js: the journey up the river, one battery at a time: masts to light, camps with a fresh pack, a picture that breaks up when you are low and far out, a pack that runs down, and where you come back to. Pure maths, runs in Node.
//
//   const J = new Journey(river, flight, saved); J.on = { mast, camp, pack, back, empty, end, keep }; J.begin(); then J.step(dt) after every flight.step(dt)
//   Journey.piece(saved)        the piece of the river that has to stand before one can go on from there
//
// Masts are numbered from 0, LEG pieces of river apart; every STAGE-th is a camp (js/grow/country.js plans both, piece.post says where one stands). STAGES camps on, the river's goals end and it is a cruise.
// What the display reads: db, snow, warn, making, mast { m, d, p }, up and down (kilometres to the camps; up is 0 past the last), range (kilometres in the pack), soc.
import { LEG, STAGE, L } from '../grow/country.js';
import { link, CLEAN } from './link.js';
import { river } from '../fly/bounds.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, away = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
export { LEG, STAGE, CLEAN };
export const STAGES = 3, LAST = STAGE * STAGES;
export const TUNE = {
  near: 12, hold: 2, forget: 0.5,        // a lamp lights after so many seconds within so many metres of it; away from it that fades, so fast
  pack: 5200,                            // mAh. Less than the seven-inch really carries: with this a relaxed pilot comes to the next camp with about a third left
  use: 300, over: 700, wind: 1.08,       // what a kilometre takes until it has been measured (mAh); over how many metres it is measured; metres flown for each metre of river
  low: 0.25, last: 0.1, empty: 0.012,    // parts of the pack: amber, red, and when it lets go
  snow: 16, weak: 5, gone: 1,            // decibels under which the picture begins to break up, and under which you are told; seconds without any until it is lost
  clean: 10, least: 2,                   // decibels there have to be where you are put back after that; and at least, where a crash puts you back
  mark: 3,                               // a crash costs the way since the last mark: so many pieces of river from one to the next (more than 3 would not stand any more)
  gap: [30, 14], held: 0.4,              // from so many metres before a gap to so many the snow is held back, to this much: it never hides one
  pad: [1.9, 1.9, 1.1], still: 1.6, swap: 1.2 };      // over the deck: metres along the river, across it and up; slower than so many m/s, for so many seconds: then you get a fresh pack
const fresh = () => ({ at: 0, soc: 1, lit: {}, secs: 0, crashes: 0, done: false });

export class Journey {
  static piece(s) { return (s ? s.at : 0) * LEG; }
  constructor(R, flight, saved = null) {
    this.R = R; this.f = flight; this.s = { ...fresh(), ...saved, lit: { ...(saved && saved.lit) } }; this.on = {}; this.posts = new Map(); this.changed = -1; this.db = 40; this.raw = 40; this.snow = 0; this.warn = ''; this.making = 0; this.close = null; this.over = 0; this.noLink = 0; this.swap = 0; this.served = -1;
    this.mast = { m: -1, d: 0, p: null }; this.up = this.down = this.range = 0; this.use = TUNE.use; this.mark = null; this.ahead = null; this.stranded = false; this.k = null; this.was = [0, 0, 0]; this.wasSoc = 1; this.bare = (x, z) => R.C.bare(x, z); this.stop = false;
    const B = river(R), me = this; this.air = B;      // the river's air, and on top of it: one is put back only where the picture is clean
    flight.bounds = { ...B, signal: () => me.noLink > TUNE.gone ? 1 : 0, spotOk: p => B.spotOk(p) && (me.free || me.dbAt(p) >= TUNE.clean), refuge: p => me.refuge(p) }; flight.haven = why => me.haven(why);
  }
  get last() { return LAST; }
  get stage() { return STAGE; }
  get free() { return this.s.done; }                        // all the way up: no goals any more
  get soc() { return this.f.quad.soc; }
  lit(m) { return m === 0 || m > LAST || m in this.s.lit; }
  camp(m) { return m % STAGE === 0; }
  z(m) { return -(m * LEG + 0.5) * L; }                     // about where mast m is, wherever one is

  // from the last mast one was at, with what was in the pack there
  begin() {
    const { R, f, s } = this; this.look(); const P = this.posts.get(s.at), a = P && P.pad ? this.over_(P) : R.stand(P ? P.p[2] : -(s.at * LEG) * L - 9); f.home = { ...a, t: 0 }; f.start(); this.fill(s.soc); f.quad.endless = this.free; this.mark = { ...a, soc: s.soc, k: Math.floor(-a.p[2] / L) }; this.served = P && P.pad && s.soc > 0.97 ? s.at : -1;
    this.noLink = this.swap = this.making = 0; this.pad = null; this.stranded = false; this.db = this.raw = this.free ? 40 : this.dbAt(a.p); this.stop = false; for (let i = 0; i < 3; i++) this.was[i] = a.p[i]; this.tell(); return this;
  }
  over_(P) { const { p, f } = P.pad; return { p: [p[0], p[1] + 1.4, p[2]], yaw: Math.atan2(-f[0], -f[1]) }; }      // hanging over a camp's deck, looking up the river
  fill(soc) { const q = this.f.quad; q.soc = soc; q.vb = q.voc(); this.wasSoc = soc; }
  // A lit mast that stands is where its aerial is now, not where it was saved: the land may have been grown differently since (snow and ruins, 2026-12-28), and the link is asked of that place
  look() { this.changed = this.R.changed; this.posts.clear(); const l = this.s.lit; for (const P of this.R.pieces.values()) if (P.post) { this.posts.set(P.post.m, P.post); if (P.post.m in l) l[P.post.m] = P.post.top.map(v => +v.toFixed(1)); } if (this.posts.has(0) && !this.s.lit[0]) this.s.lit[0] = this.posts.get(0).top.map(v => +v.toFixed(1)); }

  // the link from p to the two lit masts nearest to it, the better one
  dbAt(p) { let a = null, b = null, da = 1e9, db = 1e9; const l = this.s.lit; for (const m in l) { const d = Math.abs(l[m][2] - p[2]); if (d < da) { b = a; db = da; a = l[m]; da = d; } else if (d < db) { b = l[m]; db = d; } } return Math.max(a ? link(p, a, this.bare) : 0, b && db < 1500 ? link(p, b, this.bare) : -99); }

  step(dt) {
    const { f, R, s } = this, q = f.quad, p = q.p; if (R.changed !== this.changed) this.look(); if (this.stop) return; const fly = f.state === 'fly';
    if (!this.free && (fly || f.state === 'hang')) { this.raw = this.dbAt(p); this.db += (this.raw - this.db) * (1 - Math.exp(-dt / 0.3)); }
    if (fly) {
      s.secs += dt; const d = away(p, this.was); for (let i = 0; i < 3; i++) this.was[i] = p[i]; const e = this.wasSoc - q.soc; this.wasSoc = q.soc;
      if (!this.free) {
        if (d < 5) this.use = Math.max(150, this.use + (e * TUNE.pack * 1000 - this.use * d) / TUNE.over);      // mAh a kilometre, over the last few hundred metres. Hanging about counts too
        this.noLink = this.db < 0 ? this.noLink + dt : 0; this.masts(dt); this.deck(dt, p, q); this.marks(p, q); if (q.soc < TUNE.empty) { this.stop = true; f.crash('empty'); f.stay = true; this.on.empty?.(); return; }
      }
    } else { for (let i = 0; i < 3; i++) this.was[i] = p[i]; this.wasSoc = q.soc; this.making = this.swap = 0; this.pad = null; }
    this.tell();
  }
  // near a lamp
  masts(dt) {
    const p = this.f.quad.p, s = this.s; let near = null; for (const P of this.posts.values()) if (P.m <= LAST && away(p, P.p) < TUNE.near) near = P;
    if (near && this.lit(near.m)) { this.making = 0; if (this.close !== near.m) { this.close = near.m; this.stay_(near); } return; } this.close = null;
    if (!near) { this.making = Math.max(0, this.making - dt * TUNE.forget / TUNE.hold); return; }
    this.making += dt / TUNE.hold; if (this.making < 1) return; this.light(near);
  }
  light(near) {
    const s = this.s; this.making = 0; this.close = near.m; s.lit[near.m] = near.top.map(v => +v.toFixed(1)); this.noLink = 0; this.stay_(near); this.on.mast?.(near.m, near); if (near.camp) this.on.camp?.(near.m, near); if (near.m === LAST) this.finish();
  }
  // this is where one goes on from the next time
  stay_(P) { const s = this.s; s.at = P.m; s.soc = +this.soc.toFixed(4); this.on.keep?.(); }
  finish() { this.s.done = true; this.f.quad.endless = true; this.on.end?.(); this.on.keep?.(); }
  // down on a camp's deck, or just over it
  deck(dt, p, q) {
    let on = null; for (const P of this.posts.values()) if (P.pad) { const { p: c, f: [a, b] } = P.pad, x = p[0] - c[0], z = p[2] - c[2]; if (this.served === P.m && Math.hypot(x, z) > 6) this.served = -1; if (Math.abs(x * a + z * b) < TUNE.pad[0] && Math.abs(-x * b + z * a) < TUNE.pad[1] && p[1] - c[1] < TUNE.pad[2] && p[1] > c[1] - 0.2) on = P; }
    this.pad = on && this.served !== on.m ? on : null; if (!this.pad || Math.hypot(...q.v) > TUNE.still) { this.swap = 0; return; } if ((this.swap += dt) < TUNE.swap) return;
    this.swap = 0; if (!this.lit(on.m)) this.light(on); this.served = on.m; const a = this.over_(on); this.f.float(a.p, a.yaw); this.fill(1); this.s.at = on.m; this.s.soc = 1; this.mark = { ...a, soc: 1, k: Math.floor(-a.p[2] / L) }; this.pad = null; this.on.pack?.(on.m, on); this.on.keep?.();
  }
  // the camp whose deck is worth coming down on: its lamp is lit, it is near, and the pack is not full
  wants() { const p = this.f.quad.p; if (this.soc > 0.95) return null; for (const P of this.posts.values()) if (P.pad && this.lit(P.m) && this.served !== P.m && away(p, P.pad.p) < 45) return P; return null; }
  get tune() { return TUNE; }
  // where a crash puts you back: a clear spot of the easy way, once you are past it
  marks(p, q) { const k = Math.floor(-p[2] / L); if (k !== this.k) { this.k = k; this.ahead = (k % LEG) % TUNE.mark || !this.R.ready(p[2]) || this.mark && this.mark.k === k ? null : { ...this.R.stand(-k * L - 3), k }; } const a = this.ahead; if (a && p[2] <= a.p[2]) { this.ahead = null; if (this.free || this.dbAt(a.p) > TUNE.least) { a.soc = q.soc; this.mark = a; } } }
  haven(why) {
    this.k = null; this.noLink = 0; if (why !== 'range') this.s.crashes++; const m = this.mark; let to = null;
    if (why !== 'range' && !this.free && m && this.R.ready(m.p[2]) && this.dbAt(m.p) > TUNE.least) { this.fill(m.soc); to = m; } this.on.back?.(why, to); return to;      // null: the flight's own way, to a safe spot not far off
  }
  // nowhere safe is remembered: the point of the easy way with the best picture. If none has any, far beyond the last lit mast, one goes back to the mast (stranded: js/game.js does it)
  refuge(p) { if (this.free) return this.air.refuge(p); let b = null, d = -99; const W = this.R.way(0); for (let i = 0; i < W.length; i += 4) { const e = this.dbAt(W[i]); if (e > d) { d = e; b = W[i]; } } this.stranded = d <= TUNE.least; return b && { p: b, yaw: this.air.home(b), t: -1 }; }
  // empty: from the last camp, with a fresh pack. What is lit stays lit
  toCamp() { const s = this.s; s.at = this.campOf(this.f.quad.p[2]); s.soc = 1; this.on.keep?.(); return s; }
  get back() { const z = this.f.quad.p[2]; return Math.max(0, this.z(this.campOf(z)) - z) * TUNE.wind / 1000; }          // kilometres to that camp
  campOf(z) { let m = Math.max(0, Math.floor((-z / L + 0.5) / LEG)); m -= m % STAGE; while (m > 0 && !this.lit(m)) m -= STAGE; return m; }

  // the figures
  tell() {
    const { f, R } = this, p = f.quad.p, D = LEG * STAGE * L, along = -p[2] - L / 2, c = Math.max(0, Math.floor(along / D)); this.down = Math.max(0, along - c * D) * TUNE.wind / 1000; this.up = c < STAGES ? ((c + 1) * D - along) * TUNE.wind / 1000 : 0; this.range = this.soc * TUNE.pack / this.use;
    const M = this.mast; let m = Math.max(1, Math.ceil((-p[2] - 40) / L / LEG - 0.5)); while (m <= LAST && this.lit(m)) m++; if (!this.lit(LAST)) m = Math.min(m, LAST); if (m > LAST || this.free) { M.m = -1; M.p = null; M.d = 0; } else { const P = this.posts.get(m); M.m = m; M.p = P ? P.p : null; M.d = P ? away(p, P.p) : Math.abs(p[2] - this.z(m)) * TUNE.wind; }
    let s = this.free ? 0 : clamp((TUNE.snow - this.db) / TUNE.snow, 0, 1); if (s > TUNE.held) { let d = 99; for (const w of f.windows) { const e = away(p, w.c); if (e < d) d = e; } const [far, near] = TUNE.gap, k = clamp((far - d) / (far - near), 0, 1); if (k > 0) s = Math.min(s, 1 + (TUNE.held - 1) * k); } this.snow = s;
    this.warn = this.free || f.state === 'lost' || f.state === 'tumble' ? '' : this.db < TUNE.weak ? 'link' : this.soc < TUNE.last ? 'last' : this.soc < TUNE.low && this.range < Math.min(this.up || 99, this.down) * 1.15 ? 'pack' : '';
  }
}
