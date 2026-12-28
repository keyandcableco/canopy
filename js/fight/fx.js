// Canopy — js/fight/fx.js: what a fight looks like. Hears about it through event(e), moves sparks, smoke, splinters and wreckage, and hands them with a few short-lived
// lights to the renderer (js/render/sparks.js, flash.js, fence.js draw them). Works only with arrays of fixed size: nothing is made in the middle of a fight.
// What flies off depends on what was hit (face()): bark and pale splinters off wood, grey grit and dust off masonry (solids of mat 'stone'), earth off the ground; white off snow and ice in winter (J.winter).
// You are warm (amber), the rival is cold (cyan). In free flight only the fence at the edge of the area is left.
import * as THREE from 'three';
import { Solids, qrot } from '../fly/collide.js';
import { Rival, COLD, WARM, PORTS, EYE } from './rival.js';
import { BIT } from '../render/sparks.js';

// what is worth turning. Light is in the jungle's units: open shade is about 1, the sun 17. A light's number is its strength at one metre
export const LOOKS = {
  round: { long: 1.05, thick: 0.013, bright: 30, glow: 1.7 },                // a round: metres of streak, half its thickness, how bright, the shimmer round it
  muzzle: { size: 0.115, bright: 15, light: 6.5, reach: 7, fade: 0.11 },        // flash at the guns; its light fades slower than the flash, so firing glows instead of flickering
  burst: { light: 420, fire: 46, reach: 23, size: 1.0, smoke: 4.2 },          // a missile's burst: the flash, the fireball after it, how far they light the forest, size, seconds the smoke hangs
  missile: { light: 15, reach: 7.5, gap: 0.30, hang: 3.4 },                     // its motor; metres between two puffs of the trail, seconds they hang
  rival: { light: 1.5, charge: 9, reach: 6 },                                 // the glow the machine throws on leaves, at rest and as its eye swells
  smokeFrom: 65, mineFrom: 45                                                 // hull below which the rival smokes, and you
};
const HOT = [1.0, 0.33, 0.055], ICE = [0.34, 0.74, 1.0], WHITE = [1.0, 0.86, 0.68], BARK = [0.30, 0.19, 0.105], PALE = [0.46, 0.33, 0.20], EARTH = [0.075, 0.05, 0.032], LEAF = [0.040, 0.066, 0.016], SOOT = [0.075, 0.070, 0.066], GREY = [0.40, 0.40, 0.40], DUST = [0.30, 0.25, 0.18], MUD = [0.17, 0.125, 0.085], TRAIL = [0.46, 0.46, 0.46], PLATE = [0.05, 0.055, 0.06], BLAST = [0.15, 0.142, 0.135], FUME = [0.15, 0.14, 0.13];
const STONE = [0.30, 0.285, 0.26], GRIT = [0.50, 0.48, 0.44], ASH = [0.42, 0.41, 0.39], SNOW = [0.80, 0.84, 0.90], FROST = [0.62, 0.72, 0.84];      // masonry: chips, the pale inside of them, its dust; snow; splinters of ice
const PS = 26, BS = 20, R = Math.random, rr = (a, b) => a + (b - a) * Math.random(), clamp = (v, a, b) => v < a ? a : v > b ? b : v, TAU = Math.PI * 2;
const A = [0, 0, 0], B = [0, 0, 0], N = [0, 1, 0], D = [0, 0, 0], NEAR = [], M4 = new THREE.Matrix4(), Q1 = new THREE.Quaternion(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), AHEAD = new THREE.Vector3(0, 0, -1), ONE = new THREE.Vector3(1, 1, 1), NIL = new THREE.Matrix4().makeScale(0, 0, 0);

export class FightFx {
  constructor(stage, jungle) {
    this.stage = stage; this.J = jungle; this.O = [0, 0]; this.real = !!stage.sparks;      // J: the world that stands (js/game.js says; a river too). O: up the river, where places are those the stage is given, its origin: what asks the world adds it again
    this.F = null; this.t = 0; this.ft = 0; this.eye = [0, 0, 0]; this.eyeV = [0, 0, 0]; this.eye0 = null; this.few = 1;
    this.rival = new Rival(stage); this.P = new Float32Array(340 * PS); this.pn = 0; this.ord = new Uint16Array(340); this.key = new Float32Array(340); this.free = new Uint16Array(340); for (let i = 0; i < 340; i++) this.free[i] = 339 - i; this.nf = 340;      // puffs: slots, the live ones in order from far to near
    this.B = new Float32Array(620 * BS); this.bn = 0;      // bits: the live ones packed at the front
    this.lamps = Array.from({ length: 10 }, () => ({ on: false, p: [0, 0, 0], c: [0, 0, 0], i: 0, j: 0, reach: 0, wide: 0, t: 0, a: 0.05, b: 0.2 })); this.fires = Array.from({ length: 3 }, () => ({ p: [0, 0, 0], t: 0, e: 0 })); this.muz = [{ e: 0, s: [0, 0], seed: 0 }, { e: 0, s: [0, 0], seed: 0 }];
    this.shards = Array.from({ length: 16 }, (_, i) => ({ on: false, kind: i < 11 ? 0 : 1, p: [0, 0, 0], v: [0, 0, 0], q: new THREE.Quaternion(), w: new THREE.Vector3(), t: 0, s: 1, e: 0, rest: false })); this.last = [0, 0, 0]; this.carry = 0; this.mine = 0; this.shockT = 9; this.wreck = false; this.fpv = true; this.cam = [[1, 0, 0], [0, 1, 0], [0, 0, -1]]; this.warm = this.real ? 3 : 0;
  }
  begin(fight) { this.F = fight; this.ft = fight.t; this.clear(); this.rival.root.visible = true; }
  end() { this.F = null; this.clear(); this.rival.root.visible = false; this.rival.missiles.count = 0; }
  clear() { this.pn = this.bn = 0; for (let i = 0; i < 340; i++) this.free[i] = 339 - i; this.nf = 340; for (const l of this.lamps) l.on = false; for (const f of this.fires) f.t = 0; for (const s of this.shards) s.on = false; this.shockT = 9; this.wreck = false; this.muz[0].e = this.muz[1].e = 0; }

  // ---------------------------------------------------------------- making things
  // smoke, dust or fire. life seconds; s0, s1: radius at first and last; thick: 1 dense; heat 0..1 and the seconds it burns; colours of smoke and flame; drag 1/s; rise m/s; soft: where it meets things
  puff(x, y, z, vx, vy, vz, life, s0, s1, thick, heat, burn, c, f, drag = 1.5, rise = 0.12, soft = 0.5) {
    let s; if (this.nf > 340 - (this.real ? this.stage.sparks.maxPuffs : 0)) s = this.free[--this.nf]; else { let b = -1, q = -1; for (let i = 0; i < this.pn; i++) { const o = this.ord[i] * PS, k = this.P[o + 6] / this.P[o + 7]; if (k > b) { b = k; q = i; } } if (q < 0) return; s = this.ord[q]; for (let i = q; i < this.pn - 1; i++) this.ord[i] = this.ord[i + 1]; this.pn--; }      // full: the oldest makes room
    this.ord[this.pn++] = s; const P = this.P; let o = s * PS; P[o++] = x; P[o++] = y; P[o++] = z; P[o++] = vx; P[o++] = vy; P[o++] = vz; P[o++] = 0; P[o++] = life; P[o++] = s0; P[o++] = s1; P[o++] = thick; P[o++] = heat; P[o++] = burn; P[o++] = R() * TAU; P[o++] = rr(-0.5, 0.5); P[o++] = Math.floor(R() * 8) + (heat > 0.2 || thick > 0.8 ? 0 : 8); P[o++] = c[0]; P[o++] = c[1]; P[o++] = c[2]; P[o++] = f[0]; P[o++] = f[1]; P[o++] = f[2]; P[o++] = drag; P[o++] = rise; P[o] = soft;
  }
  // a spark, splinter or glow. bounce: how much of its speed the ground gives back (0: it stops there and dies)
  bit(kind, x, y, z, vx, vy, vz, life, size, c, bright, drag = 1.2, fall = 1, bounce = 0.35) { if (this.bn >= 620) return; const b = this.B; let o = this.bn++ * BS; b[o++] = x; b[o++] = y; b[o++] = z; b[o++] = vx; b[o++] = vy; b[o++] = vz; b[o++] = 0; b[o++] = life; b[o++] = size; b[o++] = kind; b[o++] = c[0] * bright; b[o++] = c[1] * bright; b[o++] = c[2] * bright; b[o++] = drag; b[o++] = fall; b[o++] = bounce; b[o++] = R() * TAU; b[o++] = rr(-18, 18); b[o++] = R(); b[o] = 0; }
  // sparks into the half of space round n
  spray(p, n, count, v0, v1, life, size, c, bright, base = null, wide = 1, drag = 1.6, bounce = 0.35) { for (let i = Math.round(count * this.few); i > 0; i--) { const u = rr(-1, 1), a = R() * TAU, s = Math.sqrt(1 - u * u); let x = s * Math.cos(a), y = u, z = s * Math.sin(a); const k = x * n[0] + y * n[1] + z * n[2]; if (k < 0) { x -= 2 * k * n[0]; y -= 2 * k * n[1]; z -= 2 * k * n[2]; } x = x * wide + n[0]; y = y * wide + n[1]; z = z * wide + n[2]; const l = rr(v0, v1) / (Math.hypot(x, y, z) || 1), g = rr(0.4, 1); this.bit(BIT.hot, p[0], p[1], p[2], x * l + (base ? base[0] : 0), y * l + (base ? base[1] : 0), z * l + (base ? base[2] : 0), life * g, size * rr(0.6, 1.2), c, bright, drag, 1, bounce); } }
  chips(p, n, count, v, c, size, life = 1.4, drag = 1.4, fall = 1) { for (let i = Math.round(count * this.few); i > 0; i--) { const l = v * rr(0.3, 1), k = rr(0.6, 1.3); D[0] = c[0] * k; D[1] = c[1] * k; D[2] = c[2] * k; this.bit(BIT.chip, p[0], p[1], p[2], (n[0] + rr(-0.8, 0.8)) * l, (n[1] + rr(-0.5, 0.9)) * l, (n[2] + rr(-0.8, 0.8)) * l, life * rr(0.6, 1.2), size * rr(0.5, 1.2), D, 1, drag, fall, 0.2); } }
  // a light that flares and goes out. i: the flash, j: the slower glow after it; a, b: seconds each lasts
  lamp(p, c, i, a, j, b, reach, wide) { let l = this.lamps[0], low = 1e9; for (const x of this.lamps) { const v = x.on ? x.i * Math.exp(-x.t / x.a) + x.j * Math.exp(-x.t / x.b) : -1; if (v < low) { low = v; l = x; } } l.on = true; for (let k = 0; k < 3; k++) { l.p[k] = p[k]; l.c[k] = c[k]; } l.i = i; l.a = a; l.j = j; l.b = b; l.reach = reach; l.wide = wide; l.t = 0; }
  flare(p, size, c, bright, life, v = null) { this.bit(BIT.glow, p[0], p[1], p[2], v ? v[0] : 0, v ? v[1] : 0, v ? v[2] : 0, life, size, c, bright, 0, 0, 1); }

  // which way the surface faces where something hit it: the ground's slope or the side of a limb. And what it is: 'ground', 'wood', 'leafy' (wood among leaves), 'stone' (masonry);
  // in winter the ground is 'snow', or 'ice' over the stream, which lies level
  face(p, d) {
    const J = this.J, S = J.solids, h = J.height(p[0], p[2]), w = J.winter; if (w && h < J.waterY && p[1] - J.waterY < 0.14) { N[0] = N[2] = 0; N[1] = 1; return 'ice'; } if (p[1] - h < 0.14) { const e = 0.3; N[0] = h - J.height(p[0] + e, p[2]); N[1] = e; N[2] = h - J.height(p[0], p[2] + e); const l = Math.hypot(N[0], N[1], N[2]); for (let i = 0; i < 3; i++) N[i] /= l; return w ? 'snow' : 'ground'; }
    S.near(p[0], p[1], p[2], 0.15, NEAR); let best = 0, soft = false, stone = false; for (const s of NEAR) { if (s.off) continue; if (s.mat === 'leaf') { soft = true; continue; } const k = Solids.push(s, p[0], p[1], p[2], 0.12, A); if (k > best) { best = k; stone = s.mat === 'stone'; N[0] = A[0]; N[1] = A[1]; N[2] = A[2]; } } if (!best) for (let i = 0; i < 3; i++) N[i] = -d[i]; return stone ? 'stone' : soft ? 'leafy' : 'wood';
  }
  // a knock of your own outside a fight, where the river's stone, snow or ice was touched: grit and grey dust, or white. p: where, n: away from what was hit, v: m/s. On wood and earth nothing, as ever
  knock(p, n, v, mat) { if (!this.real || v < 1.5) return; const stone = mat === 'stone'; this.few = this.stage.quality === 'low' ? 0.5 : 1; this.chips(p, n, Math.min(9, v), 2.5, stone ? GRIT : SNOW, 0.012); if (v > 3) this.puff(p[0], p[1], p[2], n[0] * 0.6, n[1] * 0.6, n[2] * 0.6, 1.4, 0.10, 0.55, 0.4, 0, 0, stone ? ASH : SNOW, HOT, 2, 0.05); }
  // is there masonry within r of p (a burst throws stone instead of splinters)
  stony(p, r) { this.J.solids.near(p[0], p[1], p[2], r, NEAR); for (const s of NEAR) if (s.mat === 'stone' && !s.off && Solids.push(s, p[0], p[1], p[2], r, A) > 0) return true; return false; }

  // ---------------------------------------------------------------- what happens
  event(e) {
    const f = e.who, cold = f && !f.me; if (!this.real || !this.F) return; this.few = this.stage.quality === 'low' ? 0.5 : 1;
    switch (e.is) {
      case 'begin': this.clear(); this.ft = 0; break;
      case 'round': this.fire(f, e.b); break;
      case 'strike': this.strike(e.p, e.d, cold); break;      // e.mat says the same as face() finds, without the leaves: that one is for the sound
      case 'hurt': this.hurt(e); break;
      case 'shield': this.flare(e.p, 0.55, cold ? ICE : WHITE, 5, 0.16, f.v); this.spray(e.p, UP, 5, 2, 6, 0.2, 0.005, cold ? ICE : WHITE, 14, f.v); break;
      case 'jam': if (f.me) for (let i = 0; i < 5; i++) { this.muzzle(f, i & 1, A); this.puff(A[0], A[1], A[2], f.v[0] * 0.8 + rr(-0.2, 0.2), f.v[1] * 0.8 + 0.3, f.v[2] * 0.8 + rr(-0.2, 0.2), 0.9, 0.025, 0.16, 0.25, 0, 0, GREY, HOT, 2, 0.4); } break;
      case 'launch': this.launch(e.m, f); break;
      case 'shaken': { const m = e.m; this.spray(m.p, m.d, 8, 2, 7, 0.35, 0.006, cold ? ICE : WHITE, 16); break; }
      case 'boom': { const m = e.m; this.burst(e.p, m.d, m.by.me ? 0 : 1, e.why === 'spent' ? 0.7 : 1, e.why); break; }
      case 'knock': if (e.v > 1.5 && e.p) { const m = e.mat, white = m === 'snow' || m === 'ice'; this.face(e.p, UP); this.spray(e.p, N, Math.min(14, e.v * 1.6), 1, 3 + e.v * 0.5, 0.4, 0.006, WHITE, 14); this.chips(e.p, N, Math.min(9, e.v), 2.5, m === 'leaf' ? LEAF : m === 'stone' ? GRIT : white ? SNOW : BARK, 0.012); if (e.v > 3) this.puff(e.p[0], e.p[1], e.p[2], N[0] * 0.6, N[1] * 0.6, N[2] * 0.6, 1.4, 0.10, 0.55, 0.4, 0, 0, m === 'stone' ? ASH : white ? SNOW : DUST, HOT, 2, 0.05); } break;
      case 'crash': this.fall(f, false); break;
      case 'down': this.fall(f, true); break;
      case 'back': if (cold && this.wreck) { this.burst(this.last, UP, 0, 0.72, 'wreck'); const q = this.fires[0].t > 0 ? this.fires[1] : this.fires[0]; for (let i = 0; i < 3; i++) q.p[i] = this.last[i]; q.t = 3.2; } if (cold) { this.wreck = false; this.rival.level.fill(1); } break;
    }
  }

  // where a gun's mouth is to be seen. In the FPV picture your own guns would be under its lower edge: they are shown just inside it, left and right
  muzzle(f, right, o) {
    const s = right ? 1 : -1; if (f.me && this.fpv) { const C = this.cam, E = this.eye; for (let i = 0; i < 3; i++) o[i] = E[i] + C[0][i] * s * 0.245 - C[1][i] * 0.205 + C[2][i] * 0.31; return o; }
    const P = f.flight.pose; if (f.me) { B[0] = s * 0.045; B[1] = -0.03; B[2] = -0.10; } else { const g = PORTS[right ? 0 : 1]; B[0] = g[0]; B[1] = g[1]; B[2] = g[2]; } qrot(P.q, B, o); for (let i = 0; i < 3; i++) o[i] += P.p[i]; return o;
  }
  fire(f, b) {
    const m = this.muz[f.me ? 0 : 1], right = f.side > 0 ? 1 : 0; m.e = 1; m.s[right] = 1; m.seed = R(); this.muzzle(f, right, A); const o = b.off || (b.off = [0, 0, 0]); for (let i = 0; i < 3; i++) o[i] = A[i] - b.o[i];      // the round leaves the mouth that is seen and joins its true path a few metres on
    if (!f.me || !this.fpv) this.spray(A, f.gun, 2, 3, 9, 0.12, 0.004, f.me ? WHITE : ICE, 14, f.v, 0.35, 3); if ((!f.me || !this.fpv) && R() < 0.35) this.puff(A[0], A[1], A[2], f.v[0] * 0.75 + f.gun[0], f.v[1] * 0.75 + f.gun[1], f.v[2] * 0.75 + f.gun[2], 0.5, 0.03, 0.17, 0.12, 0, 0, GREY, HOT, 3, 0.3);
  }
  strike(p, d, cold) {
    const on = this.face(p, d), n = N, c = cold ? ICE : HOT, near = (p[0] - this.eye[0]) ** 2 + (p[1] - this.eye[1]) ** 2 + (p[2] - this.eye[2]) ** 2 < 900; for (let i = 0; i < 3; i++) B[i] = p[i] + n[i] * 0.02; this.flare(B, 0.16, cold ? ICE : WHITE, 9, 0.07); this.spray(B, n, 6, 2, 9, 0.3, 0.005, cold ? ICE : WHITE, 20, null, 0.9, 2.5);
    this.bit(BIT.hot, B[0], B[1], B[2], 0, 0, 0, rr(1.4, 2.6), 0.011, c, 16, 0, 0, 1); if (!near) return;      // the hole glows on a while
    const k = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; D[0] = d[0] - 1.7 * k * n[0]; D[1] = d[1] - 1.7 * k * n[1]; D[2] = d[2] - 1.7 * k * n[2]; for (let i = 0; i < 3; i++) A[i] = n[i] * 0.7 + D[i] * 0.3; if (on === 'ground') this.chips(B, A, 7, 3.6, EARTH, 0.010, 1.0); else if (on === 'snow') this.chips(B, A, 9, 3.2, SNOW, 0.012, 0.9, 2.2);
    else if (on === 'ice') { this.chips(B, A, 7, 5, FROST, 0.008, 1.2); this.chips(B, A, 4, 3, SNOW, 0.010, 0.9, 2.2); } else if (on === 'stone') { this.chips(B, A, 6, 5, GRIT, 0.007, 1.2); this.chips(B, A, 4, 3.4, STONE, 0.012, 1.4); }      // stone: sharp pale grit and a few heavier chips, no splinters
    else { this.chips(B, A, 5, 4.2, PALE, 0.007, 1.2); this.chips(B, A, 4, 3, BARK, 0.011, 1.3); if (on === 'leafy') this.chips(B, A, 5, 1.6, LEAF, 0.014, 2.4, 3.2, 0.22); }
    const q = on === 'ground' || on === 'snow' ? 0.42 : on === 'stone' ? 0.40 : 0.34; this.puff(B[0], B[1], B[2], n[0] * 1.5, n[1] * 1.5 + 0.1, n[2] * 1.5, rr(0.8, 1.3) * (on === 'stone' ? 1.3 : 1), 0.035, q, on === 'snow' ? 0.55 : 0.42, 0, 0, on === 'ground' ? MUD : on === 'snow' || on === 'ice' ? SNOW : on === 'stone' ? ASH : DUST, HOT, 3.5, 0.06, 0.8); if (R() < 0.5) this.lamp(B, cold ? COLD : WARM, 3.2, 0.05, 0, 1, 3.5, 0.05);
  }
  hurt(e) {
    const f = e.who, p = e.p, v = f.v, me = f.me, l = Math.hypot(p[0] - f.p[0], p[1] - f.p[1], p[2] - f.p[2]) || 1; for (let i = 0; i < 3; i++) A[i] = (p[i] - f.p[i]) / l; if (e.how === 'missile') { this.spray(p, UP, 14, 4, 14, 0.7, 0.007, WHITE, 24, v); if (!me) this.rival.hot = 1; return; }
    if (me) { this.spray(p, A, 9, 2, 7, 0.4, 0.004, ICE, 16, v, 1, 1.5); this.spray(p, A, 6, 1, 5, 0.6, 0.004, HOT, 14, v, 1, 1.2); this.flare(p, 0.35, ICE, 7, 0.08, v); this.lamp(p, COLD, 3, 0.07, 0, 1, 4, 0.05); return; }
    this.rival.hit(); this.spray(p, A, 13, 3, 12, 0.5, 0.0065, WHITE, 26, v, 0.9, 1.8); this.spray(p, A, 4, 2, 6, 0.3, 0.008, ICE, 14, v); this.flare(p, 0.36, WHITE, 16, 0.09, v); this.lamp(p, WARM, 9, 0.06, 0, 1, 5, 0.06); this.chips(p, A, 3, 5, PLATE, 0.010, 1.5); this.puff(p[0], p[1], p[2], v[0] * 0.5 + A[0], v[1] * 0.5 + 0.3, v[2] * 0.5 + A[2], 1.1, 0.05, 0.34, 0.5, 0.35, 0.12, SOOT, HOT, 2.5, 0.25);
  }
  launch(m, f) {
    m.from = [...m.p]; m.run = 0; const v = f.v, d = m.d, c = f.me ? WHITE : ICE; if (f.me && this.fpv) { const C = this.cam; for (let i = 0; i < 3; i++) m.from[i] = this.eye[i] - C[1][i] * 0.20 + C[2][i] * 0.35; } for (let i = 0; i < 5; i++) this.puff(m.p[0], m.p[1], m.p[2], v[0] * 0.6 - d[0] * rr(0.4, 2) + rr(-1, 1), v[1] * 0.6 - d[1] + rr(-0.7, 0.4), v[2] * 0.6 - d[2] * rr(0.4, 2) + rr(-1, 1), rr(0.8, 1.5), 0.05, 0.34, f.me && this.fpv ? 0.16 : 0.45, 0.5, 0.10, GREY, f.me ? HOT : ICE, 3, 0.15);
    this.spray(m.p, [-d[0], -d[1], -d[2]], 10, 3, 9, 0.35, 0.005, c, 18, v, 0.6); if (!f.me || !this.fpv) this.lamp(m.p, f.me ? WARM : COLD, 40, 0.06, 0, 1, 11, 0.1);
  }
  // something blows up. cold: 1 for its missiles. n: which way it was going. In winter the floor is snow or ice, never open water: a low burst throws white. Against masonry: grit and grey dust
  burst(p, n, cold, size, why) {
    const L = LOOKS.burst, k = size * L.size, fire = cold ? ICE : HOT, q = this.few, J = this.J, w = J.winter, h = p[1] - (w ? Math.max(J.height(p[0], p[2]), J.waterY) : J.height(p[0], p[2])), wet = !w && p[1] < J.waterY + 0.3, stone = (why === 'wood' || why === 'wreck') && this.stony(p, 0.9); this.lamp(p, cold ? [0.45, 0.80, 1] : [1, 0.70, 0.40], L.light * size, 0.045, L.fire * size, cold ? 0.13 : 0.20, L.reach, 0.25);
    this.flare(p, 2.5 * k, cold ? ICE : WHITE, 22, 0.10); this.flare(p, 0.9 * k, WHITE, 60, 0.07);
    for (let i = Math.round(13 * q); i > 0; i--) { const u = rr(-1, 1), a = R() * TAU, s = Math.sqrt(1 - u * u), v = (i < 4 ? 0.6 : rr(1.6, 6.5)) * k; this.puff(p[0] + s * Math.cos(a) * 0.15, p[1] + u * 0.12, p[2] + s * Math.sin(a) * 0.15, s * Math.cos(a) * v + n[0] * 1.5, u * v + n[1], s * Math.sin(a) * v + n[2] * 1.5, L.smoke * (i & 1 ? rr(0.7, 1.15) : rr(0.12, 0.4)), (i < 4 ? 0.52 : 0.34) * k, rr(0.9, 1.7) * k, rr(0.6, 1.0), rr(0.80, 1.05), i < 4 ? rr(0.20, 0.34) : rr(0.08, 0.24), BLAST, fire, 6.5, 0.32); }      // the fireball: it burns a tenth of a second or two, then is smoke
    for (let i = Math.round(5 * q); i > 0; i--) { const a = R() * TAU, v = rr(0.8, 2.6) * k; this.puff(p[0], p[1], p[2], Math.cos(a) * v, rr(0, 1.2), Math.sin(a) * v, L.smoke * rr(0.9, 1.4), 0.35 * k, rr(1.2, 1.9) * k, 0.30, 0, 0, cold ? [0.34, 0.36, 0.38] : [0.22, 0.21, 0.20], fire, 2.2, 0.22); }
    const c = cold ? ICE : WHITE; this.spray(p, ALL, 48, 5, 26, 0.95, 0.0075, c, 34, null, 1.6, 2.0, 0.4); this.spray(p, ALL, 16, 2, 8, 1.6, 0.006, HOT, 20, null, 1.8, 1.0, 0.4); if (why === 'window') this.spray(p, n, 22, 8, 22, 0.7, 0.007, c, 30, null, 0.5, 2.2);      // in a gap it comes out at the front, like out of a barrel
    this.chips(p, UP, 12, 9, [0.06, 0.06, 0.065], 0.012, 1.6, 1); if (h < 2.2 && !wet) for (let i = Math.round(9 * q); i > 0; i--) { const a = i / 9 * TAU + R(), v = rr(2, 5); this.puff(p[0] + Math.cos(a) * 0.4, p[1] - h + 0.12, p[2] + Math.sin(a) * 0.4, Math.cos(a) * v, rr(0.2, 1.1), Math.sin(a) * v, rr(1.6, 3), 0.16, rr(0.6, 1.1), 0.45, 0, 0, w ? SNOW : [0.20, 0.155, 0.105], fire, 3.4, 0.05, 0.8); }
    if (h < 2.2) this.chips([p[0], p[1] - h + 0.05, p[2]], UP, 14, 5, wet ? [0.5, 0.52, 0.55] : w ? SNOW : EARTH, 0.014, 1.3); if (why !== 'wreck') this.chips(p, UP, 12, 3.4, w ? SNOW : LEAF, 0.015, 3, 2.6, 0.16);      // what rains down after it: leaves, or in winter the snow off the boughs
    this.chips(p, UP, 9, 6, stone ? GRIT : PALE, 0.010, 1.4, 1.2); if (stone) { this.chips(p, UP, 8, 5, STONE, 0.014, 1.6, 1.1); for (let i = Math.round(4 * q); i > 0; i--) { const a = R() * TAU, v = rr(0.8, 2.2); this.puff(p[0], p[1], p[2], Math.cos(a) * v, rr(0.1, 0.9), Math.sin(a) * v, rr(2, 3.4), 0.2, rr(0.7, 1.2), 0.4, 0, 0, ASH, fire, 2.6, 0.08); } } const S = this.stage.shock; S[0] = p[0]; S[1] = p[1]; S[2] = p[2]; this.shockT = 0;
  }
  // the rival or you, brought down (or flown into something)
  fall(f, shot) {
    const p = f.p, v = f.v; if (f.me) { for (let i = 0; i < 3; i++) B[i] = p[i] - this.cam[1][i] * 0.10 + this.cam[2][i] * 0.10; this.spray(B, UP, 22, 1, 8, 0.8, 0.005, HOT, 20, v, 1.5); this.flare(B, 0.5, HOT, 9, 0.14, v); if (shot) this.lamp(B, WARM, 50, 0.05, this.fpv ? 5 : 14, 0.4, 12, 0.15); return; }
    if (!shot) { this.spray(p, UP, 18, 2, 9, 0.6, 0.006, ICE, 20, v); this.lamp(p, COLD, 40, 0.06, 0, 1, 9, 0.1); this.puff(p[0], p[1], p[2], v[0] * 0.3, 0.5, v[2] * 0.3, 2, 0.2, 0.9, 0.7, 0.4, 0.15, SOOT, ICE, 3); return; }
    this.burst(p, unitOf(v), 0, 0.9, 'wreck'); this.spray(p, ALL, 26, 4, 16, 0.6, 0.008, ICE, 30, v, 1.5); this.flare(p, 1.6, ICE, 20, 0.16, v); this.wreck = true; this.rival.hot = 1; for (let i = 0; i < 3; i++) this.last[i] = p[i];
    for (const s of this.shards) { s.on = this.few === 1 || R() < 0.6; s.rest = false; s.t = 0; s.e = 0; s.s = s.kind ? 1 : rr(0.55, 1.25); const a = R() * TAU, u = rr(2, 7); for (let i = 0; i < 3; i++) s.p[i] = p[i] + rr(-0.15, 0.15); s.v[0] = v[0] * 0.8 + Math.cos(a) * u; s.v[1] = v[1] * 0.6 + rr(0, 5.5); s.v[2] = v[2] * 0.8 + Math.sin(a) * u; s.q.set(rr(-1, 1), rr(-1, 1), rr(-1, 1), rr(-1, 1)).normalize(); s.w.set(rr(-16, 16), rr(-16, 16), rr(-16, 16)); }
  }

  // ---------------------------------------------------------------- every picture
  // fight: null in free flight. flight: yours, null on the title. eye: the camera's place
  update(dt, fight, flight, eye) {
    if (!this.real) { if (fight) this.rival.update(dt, fight.foe, 10); return; } const S = this.stage, K = S.sparks, G = S.flashes; K.clear(); G.clear(); this.few = S.quality === 'low' ? 0.5 : 1; this.t += dt; S.fence.set(flight ? flight.pose.p : null, flight ? flight.top : 99, this.t); if (this.warm) { this.warmUp(eye); return; }
    S.shock[3] = 0; if (!fight && !this.pn && !this.bn) { this.idle(); return; }
    // time runs with the fight, slow motion too; on the page after it the smoke drifts on
    let d = dt; if (fight && dt > 0) { const k = fight.t - this.ft; this.ft = fight.t; if (k > 0) d = Math.min(k, 0.1); } this.view(eye, d, flight); this.shockT += d; if (this.shockT < 1.2) S.shock[3] = this.shockT * 30;
    if (fight) { const foe = fight.foe, p = foe.flight.pose.p; this.rival.update(d, foe, Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2])); this.wounds(d, fight); this.rounds(fight); this.missiles(d, fight); this.guns(d, fight); this.glow(foe); } this.pieces(d);
    for (const f of this.fires) if (f.t > 0) { f.t -= d; f.e += d * 14 * this.few; const k = Math.min(1, f.t); while (f.e > 1) { f.e--; const x = f.p[0] + rr(-0.25, 0.25), z = f.p[2] + rr(-0.25, 0.25); this.puff(x, f.p[1] - 0.05, z, 0, rr(0.4, 1.1), 0, rr(0.35, 0.7), 0.10, 0.26, 0.7, 0.75 * k, 0.5, SOOT, HOT, 1, 0.9); if (R() < 0.4) this.puff(x, f.p[1] + 0.3, z, 0, 0.7, 0, 3, 0.15, 0.8, 0.4 * k, 0, 0, SOOT, HOT, 1, 0.5); if (R() < 0.12) this.spray(f.p, UP, 3, 1, 4, 0.7, 0.004, HOT, 14); } G.add(f.p[0], f.p[1] + 0.3, f.p[2], 8, 1, 0.45, 0.12, k * (6 + 3 * Math.sin(this.t * 23) * Math.sin(this.t * 37)), 0.2, eye); }
    this.moveBits(d); this.movePuffs(d, eye); for (const l of this.lamps) if (l.on) { const v = l.i * Math.exp(-l.t / l.a) + l.j * Math.exp(-l.t / l.b) * (0.8 + 0.2 * Math.sin(this.t * 71)); if (v < 0.05) l.on = false; else G.add(l.p[0], l.p[1], l.p[2], l.reach, l.c[0], l.c[1], l.c[2], v, l.wide, eye, l.reach > 10); l.t += d; }
  }
  idle() { const V = this.rival; V.missiles.count = V.shards[0].count = V.shards[1].count = 0; V.missiles.visible = V.shards[0].visible = V.shards[1].visible = false; }
  // one of everything, drawn while the page is still loading: the card builds its last pieces at the first draw, and that must not be in the first fight
  warmUp(eye) {
    const V = this.rival, K = this.stage.sparks, x = eye[0], y = eye[1], z = eye[2]; if (--this.warm === 0) { V.root.visible = !!this.F; V.root.scale.setScalar(1); this.idle(); return; }
    V.root.visible = true; V.root.position.set(x, y - 30, z); V.root.updateMatrixWorld(); for (const m of [V.missiles, ...V.shards]) { m.count = 1; m.visible = true; m.setMatrixAt(0, M4.makeTranslation(x, y - 30, z)); m.instanceMatrix.needsUpdate = true; }
    for (const k of [0, 1, 2, 3]) K.bit(x, y - 3, z, 0.01, x, y - 3, z + 0.1, k, 0.001, 0.001, 0.001, 0.01); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) K.puff(x + i * 4, y, z + j * 4, 0.3, 0, 0, 0.002, 0, 0, 0, 0, 0.5, 0, 0, 0); this.stage.flashes.add(x, y, z, 5, 1, 1, 1, 0.01, 0.1, eye, true); this.stage.fence.set([88, y, 0], 99, 0);
  }
  view(eye, d, flight) {
    const e = this.stage.camera.matrixWorld.elements, C = this.cam, E = this.eye; for (let i = 0; i < 3; i++) { C[0][i] = e[i]; C[1][i] = e[4 + i]; C[2][i] = -e[8 + i]; const v = d > 0 ? (eye[i] - E[i]) / d : 0; this.eyeV[i] = Math.abs(v) < 45 ? v : 0; E[i] = eye[i]; } if (flight) { const p = flight.pose.p; this.fpv = Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]) < 0.16; }
  }

  rounds(F) {
    const K = this.stage.sparks, L = LOOKS.round; for (const b of F.rounds) {
      const v = b.v, s = Math.hypot(v[0], v[1], v[2]) || 1, run = b.age * s, len = Math.min(run, L.long), c = b.by.me ? WARM : COLD, o = b.off, h = Math.max(0, 1 - run / 11), t = Math.max(0, 1 - (run - len) / 11), hk = o ? h * h : 0, tk = o ? t * t : 0, p = b.p; if (run < 0.05) continue;
      const x = p[0] + (o ? o[0] * hk : 0), y = p[1] + (o ? o[1] * hk : 0), z = p[2] + (o ? o[2] * hk : 0), q = -len / s; K.bit(x, y, z, L.thick, p[0] + v[0] * q + (o ? o[0] * tk : 0), p[1] + v[1] * q + (o ? o[1] * tk : 0), p[2] + v[2] * q + (o ? o[2] * tk : 0), BIT.hot, c[0] * L.bright, c[1] * L.bright, c[2] * L.bright, 0.7);
      const g = (b.by.me ? 0.6 : 1.2) * L.glow; K.bit(x, y, z, b.by.me ? 0.10 : 0.17, x, y, z, BIT.glow, c[0] * g, c[1] * g, c[2] * g, 0);
    }
  }
  guns(d, F) {
    const K = this.stage.sparks, G = this.stage.flashes, L = LOOKS.muzzle; for (let w = 0; w < 2; w++) {
      const f = w ? F.foe : F.me, m = this.muz[w], c = w ? COLD : WARM; if (m.e < 0.01) continue; for (let s = 0; s < 2; s++) { const k = m.s[s]; m.s[s] = Math.max(0, k - d / 0.045); if (k < 0.05) continue; this.muzzle(f, s, A); const big = w ? 2.1 : this.fpv ? 0.95 : 0.6, g = f.gun, i = L.bright * k * k; K.bit(A[0], A[1], A[2], L.size * big * (0.7 + 0.3 * k), A[0] - g[0] * 0.2, A[1] - g[1] * 0.2, A[2] - g[2] * 0.2, BIT.muzzle + (m.seed * 0.97 + s * 0.013) % 0.98, c[0] * i, c[1] * i, c[2] * i, 0); }
      const p = f.flight.pose.p, g = f.gun; const q = w ? 0.45 : 0.9; G.add(p[0] + g[0] * q, p[1] + g[1] * q - 0.05, p[2] + g[2] * q, L.reach, c[0], c[1], c[2], L.light * (w ? 1.4 : 1) * m.e, 0.12, this.eye, false, w ? 1 : 0.22); m.e *= Math.exp(-d / L.fade);
    }
  }
  missiles(d, F) {
    const V = this.rival.missiles, K = this.stage.sparks, G = this.stage.flashes, L = LOOKS.missile; let n = 0; for (const m of F.missiles) {
      if (n >= 8) break; const me = m.by.me, c = me ? WARM : COLD, dir = m.d; if (!m.from) { m.from = [...m.p]; m.run = 0; } const was = m.seen || (m.seen = [...m.from]), k = clamp(1 - m.age / 0.5, 0, 1), x = m.p[0] + (m.from[0] - m.p[0]) * k * k * 0.6, y = m.p[1] + (m.from[1] - m.p[1]) * k * k * 0.6, z = m.p[2] + (m.from[2] - m.p[2]) * k * k * 0.6, wob = m.snag ? 0.12 * Math.sin(m.age * 40) : 0;
      V1.set(dir[0] + wob * dir[2], dir[1] + wob, dir[2] - wob * dir[0]).normalize(); Q1.setFromUnitVectors(AHEAD, V1); V2.set(x, y, z); V.setMatrixAt(n, M4.compose(V2, Q1, ONE)); const fl = (0.8 + 0.2 * R()), o = n * 4, ez = Math.hypot(x - this.eye[0], y - this.eye[1], z - this.eye[2]), near = me && this.fpv ? clamp((ez - 0.3) / 5, 0.04, 1) : 1; V.own[o] = me ? 0 : 1; V.own[o + 1] = fl; V.own[o + 2] = 0; V.own[o + 3] = 0; n++;
      const tx = x - V1.x * 0.17, ty = y - V1.y * 0.17, tz = z - V1.z * 0.17, fire = 0.42 * fl; K.bit(tx, ty, tz, 0.026, tx - V1.x * fire, ty - V1.y * fire, tz - V1.z * fire, BIT.hot, (c[0] + 0.25) * 42, (c[1] + 0.2) * 42, (c[2] + 0.15) * 42, 0.8); K.bit(tx - V1.x * 0.05, ty - V1.y * 0.05, tz - V1.z * 0.05, 0.12 + 0.30 * near, tx, ty, tz, BIT.glow, c[0] * 7 * fl, c[1] * 7 * fl, c[2] * 7 * fl, 0); G.add(tx - V1.x * 0.15, ty - V1.y * 0.15, tz - V1.z * 0.15, L.reach, c[0], c[1], c[2], L.light * fl * (0.35 + 0.65 * near), 0.08, this.eye, false, near);
      // the trail: laid by distance, so it is as dense at any speed
      if (d > 0) { const dx = tx - was[0], dy = ty - was[1], dz = tz - was[2], l = Math.hypot(dx, dy, dz), gap = L.gap / this.few; let at = gap - m.run; while (at <= l) { const q = at / l; this.puff(was[0] + dx * q, was[1] + dy * q, was[2] + dz * q, -V1.x * 1.4 + rr(-0.15, 0.15), -V1.y * 1.4 + rr(-0.1, 0.1), -V1.z * 1.4 + rr(-0.15, 0.15), L.hang * rr(0.7, 1.1), 0.055, rr(0.26, 0.42), rr(0.42, 0.60), 0.55, 0.06, TRAIL, me ? HOT : ICE, 3, 0.06); at += gap; } m.run = gap - (at - l); if (m.run < 0 || m.run > gap) m.run = 0; was[0] = tx; was[1] = ty; was[2] = tz; A[0] = tx; A[1] = ty; A[2] = tz; D[0] = -V1.x; D[1] = -V1.y; D[2] = -V1.z; if (R() < d * 22) this.spray(A, D, 1, 1, 4, 0.5, 0.0045, me ? WHITE : ICE, 16, null, 0.7); }
    }
    V.count = n; V.visible = n > 0; if (n) { V.instanceMatrix.needsUpdate = true; V.ownA.needsUpdate = true; }
  }
  // the light the machine throws round itself, and the shimmer of its eye and rings in the mist
  glow(f) {
    if (!this.rival.root.visible) return; const K = this.stage.sparks, P = f.flight.pose, E = this.eye, L = LOOKS.rival, p = P.p, ex = E[0] - p[0], ey = E[1] - p[1], ez = E[2] - p[2], dist = Math.hypot(ex, ey, ez) || 1, q = f.out ? 0 : f.charge, s = this.rival.shine; B[0] = 0; B[1] = 0; B[2] = -1; qrot(P.q, B, D); const front = (D[0] * ex + D[1] * ey + D[2] * ez) / dist, far = clamp((dist - 5) / 20, 0, 1);
    B[0] = EYE[0]; B[1] = EYE[1]; B[2] = EYE[2] - 0.022; qrot(P.q, B, A); const k = clamp(front * 1.8 + 0.25, 0, 1) * (f.out ? 0.1 : 1); if (k > 0.02) { const i = (1.3 + 5 * far + (4 + 8 * far) * q) * k, w = q * q * (1.4 + 4 * far) * k + far * 1.2 * k; K.bit(p[0] + A[0], p[1] + A[1], p[2] + A[2], 0.018 + 0.028 * far, p[0] + A[0], p[1] + A[1], p[2] + A[2], BIT.hot, 14 * far * k, 26 * far * k, 34 * far * k, 0); K.bit(p[0] + A[0], p[1] + A[1], p[2] + A[2], 0.12 + 0.10 * far + (0.10 + 0.18 * far) * q, p[0] + A[0], p[1] + A[1], p[2] + A[2], BIT.glow, COLD[0] * i + w, COLD[1] * i + w, COLD[2] * i + w, 0); }
    for (let i = 0; i < 4; i++) { const v = this.rival.level[i] * (0.28 + 1.5 * far) * (f.out ? 0.2 : 1); if (v < 0.05) continue; B[0] = i < 2 ? 0.235 : -0.235; B[1] = 0.012; B[2] = i & 1 ? -0.235 : 0.235; qrot(P.q, B, A); const x = p[0] + A[0], y = p[1] + A[1], z = p[2] + A[2]; K.bit(x, y, z, 0.21, x, y, z, BIT.glow, COLD[0] * v, COLD[1] * v, COLD[2] * v, 0); }
    if (!f.out) this.stage.flashes.add(p[0] + D[0] * 0.3 * q, p[1] - 0.05, p[2] + D[2] * 0.3 * q, L.reach, COLD[0], COLD[1], COLD[2], L.light * s + L.charge * q * q, 0.3, E);
  }
  // smoke from what is hurt; fire from the wreck, all along the way it falls
  wounds(d, F) {
    const f = F.foe, p = f.p, v = f.v; if (d <= 0) return; if (this.wreck) {
      const st = f.flight.state; if (st === 'tumble') { const L = this.last, dx = p[0] - L[0], dy = p[1] - L[1], dz = p[2] - L[2], l = Math.hypot(dx, dy, dz); this.carry += l / 0.16 + d * 18; if (l < 5) { let n = Math.min(8, Math.floor(this.carry * this.few)); this.carry -= n / this.few; for (let i = 0; i < n; i++) { const k = (i + R()) / n, x = L[0] + dx * k + rr(-0.12, 0.12), y = L[1] + dy * k + 0.03, z = L[2] + dz * k + rr(-0.12, 0.12); this.puff(x, y, z, v[0] * 0.45 + rr(-0.4, 0.4), v[1] * 0.45 + rr(0.2, 0.9), v[2] * 0.45 + rr(-0.4, 0.4), rr(0.35, 0.6), 0.12, 0.30, 0.8, rr(0.7, 1), rr(0.25, 0.45), SOOT, HOT, 2.5, 0.9); if (R() < 0.6) this.puff(x, y + 0.10, z, v[0] * 0.25, v[1] * 0.25 + 0.5, v[2] * 0.25, rr(2.4, 4.4), 0.17, rr(0.6, 1.1), 0.7, 0.3, 0.12, SOOT, HOT, 2, 0.45); } }
        if (R() < d * 9) { this.spray(p, UP, 8, 2, 8, 0.6, 0.006, R() < 0.4 ? ICE : HOT, 22, v, 1.6); this.flare(p, 0.5, R() < 0.4 ? ICE : HOT, 10, 0.08, v); } for (let i = 0; i < 3; i++) L[i] = p[i]; this.stage.flashes.add(p[0], p[1] + 0.1, p[2], 10, 1, 0.45, 0.12, 12 + 5 * Math.sin(this.t * 31) * Math.sin(this.t * 47), 0.25, this.eye); }
    } else if (f.flying && f.hull < LOOKS.smokeFrom) { const k = 1 - f.hull / LOOKS.smokeFrom; this.carry += d * (6 + 22 * k) * this.few; while (this.carry > 1) { this.carry--; B[0] = rr(-0.2, 0.2); B[1] = 0.04; B[2] = rr(-0.05, 0.25); qrot(f.flight.pose.q, B, A); const s = R(); this.puff(p[0] + A[0] - v[0] * d * s, p[1] + A[1] - v[1] * d * s, p[2] + A[2] - v[2] * d * s, v[0] * 0.35 + rr(-0.2, 0.2), v[1] * 0.35 + 0.2, v[2] * 0.35 + rr(-0.2, 0.2), rr(0.9, 1.6) + k, 0.05, rr(0.25, 0.40) + 0.3 * k, 0.14 + 0.5 * k * k, k > 0.6 && R() < 0.4 ? 0.7 : 0, 0.16, SOOT, HOT, 2.2, 0.3); } }
    if (!this.wreck && !f.out) for (let i = 0; i < 4; i++) if (f.parts.prop[i] < 0.6 && R() < d * (3 + 8 * (1 - f.parts.prop[i]))) { B[0] = i < 2 ? 0.235 : -0.235; B[1] = 0.03; B[2] = i & 1 ? -0.235 : 0.235; qrot(f.flight.pose.q, B, A); for (let k = 0; k < 3; k++) A[k] += p[k]; this.spray(A, UP, 5, 1, 5, 0.35, 0.0045, ICE, 18, v, 1.6); }
    const m = F.me, st = m.flight.state; if (st !== 'fly' && st !== 'tumble') return; const down = m.out || st === 'tumble', k = down ? 1 : clamp(1 - m.hull / LOOKS.mineFrom, 0, 1); if (k <= 0) return; this.mine += d * (this.fpv ? 12 + 26 * k : 5 + 16 * k) * this.few; while (this.mine > 1) {      // yours: in the FPV picture it comes up from the lower edge and streams past
      this.mine--; const q = m.p, w = m.v, C = this.cam, E = this.eye, s = rr(-0.28, 0.28); if (this.fpv) for (let i = 0; i < 3; i++) A[i] = E[i] + C[0][i] * s - C[1][i] * rr(0.19, 0.27) + C[2][i] * rr(0.30, 0.42); else { A[0] = q[0] + rr(-0.06, 0.06); A[1] = q[1]; A[2] = q[2] + rr(-0.06, 0.06); } this.puff(A[0], A[1], A[2], w[0] * 0.72 + rr(-0.15, 0.15), w[1] * 0.72 + 0.35, w[2] * 0.72 + rr(-0.15, 0.15), rr(0.6, 1.2), this.fpv ? 0.08 : 0.035, this.fpv ? rr(0.3, 0.55) : rr(0.18, 0.32), (0.22 + 0.45 * k) * (this.fpv ? 0.5 : 1), down && !this.fpv && R() < 0.4 ? 0.8 : 0, 0.2, FUME, HOT, 2, 0.35); if (R() < 0.06 + (down ? 0.2 : 0)) this.spray(A, UP, 3, 0.5, 3, 0.4, 0.003, HOT, 14, w); }
  }
  pieces(d) {
    const V = this.rival.shards; let a = 0, b = 0; for (const s of this.shards) {
      if (!s.on) continue; s.t += d; if (s.t > 7) { s.on = false; continue; } const p = s.p, v = s.v; if (!s.rest && d > 0) { const k = Math.exp(-d * 0.5); v[1] -= 9.81 * d; for (let i = 0; i < 3; i++) { v[i] *= k; p[i] += v[i] * d; } const h = Math.max(this.J.height(p[0], p[2]), this.J.waterY - (this.J.winter ? 0 : 0.1)) + 0.03; if (p[1] < h) { p[1] = h; const f = -v[1]; v[1] = f * 0.32; v[0] *= 0.6; v[2] *= 0.6; s.w.multiplyScalar(0.5); if (f > 2.5) { B[0] = p[0]; B[1] = p[1]; B[2] = p[2]; this.chips(B, UP, 3, 2, this.J.winter ? SNOW : EARTH, 0.01, 0.8); this.spray(B, UP, 3, 1, 4, 0.3, 0.004, HOT, 14); } if (f < 0.7) s.rest = true; }
        const w = s.w, l = w.length() * d; if (l > 1e-5) { V1.copy(w).normalize(); Q1.setFromAxisAngle(V1, l); s.q.premultiply(Q1); } s.e += d * 34 * this.few * Math.max(0, 1 - s.t / 0.9); while (s.e > 1) { s.e--; this.puff(p[0], p[1], p[2], v[0] * 0.3, v[1] * 0.3 + 0.2, v[2] * 0.3, rr(0.5, 1.1), 0.04, rr(0.14, 0.28), 0.20, 0, 0, FUME, HOT, 2, 0.3); } if (s.t < 1.4) { const g = 18 * (1 - s.t / 1.4), k = s.rest ? 0 : -1 / 50; this.stage.sparks.bit(p[0], p[1], p[2], 0.013, p[0] + v[0] * k, p[1] + v[1] * k, p[2] + v[2] * k, BIT.hot, HOT[0] * g, HOT[1] * g, HOT[2] * g, 0); } }
      const kind = s.kind, m = V[kind], i = kind ? b++ : a++, o = i * 4; if (i >= 12) continue; V2.set(p[0], p[1], p[2]); m.setMatrixAt(i, M4.compose(V2, s.q, V1.setScalar(s.s * clamp((7 - s.t) * 2, 0.001, 1)))); m.own[o] = 1; m.own[o + 1] = 0; m.own[o + 2] = 0.75; m.own[o + 3] = i * 0.37;
    }
    V[0].count = a; V[1].count = b; for (let i = 0; i < 2; i++) { const m = V[i]; m.visible = m.count > 0; if (m.visible) { m.instanceMatrix.needsUpdate = true; m.ownA.needsUpdate = true; } }
  }

  moveBits(d) {
    const b = this.B, K = this.stage.sparks, J = this.J, E = this.eyeV, shut = 1 / 60; for (let i = this.bn - 1; i >= 0; i--) {
      const o = i * BS; let age = b[o + 6] += d; const life = b[o + 7]; if (age >= life) { const l = --this.bn * BS; if (l !== o) b.copyWithin(o, l, l + BS); continue; }
      const kind = b[o + 9], k = Math.exp(-b[o + 13] * d), t = age / life; if (d > 0) { b[o + 3] *= k; b[o + 4] = b[o + 4] * k - 9.81 * b[o + 14] * d; b[o + 5] *= k; b[o] += b[o + 3] * d; b[o + 1] += b[o + 4] * d; b[o + 2] += b[o + 5] * d; if (b[o + 14] > 0 && b[o + 4] < 0) { const h = Math.max(J.height(b[o] + this.O[0], b[o + 2] + this.O[1]), J.waterY) + 0.01; if (b[o + 1] < h) { b[o + 1] = h; b[o + 4] *= -b[o + 15]; b[o + 3] *= 0.6; b[o + 5] *= 0.6; if (kind === BIT.chip && Math.abs(b[o + 4]) < 0.4) { b[o + 3] = b[o + 4] = b[o + 5] = b[o + 14] = b[o + 17] = 0; } } } b[o + 16] += b[o + 17] * d; }
      const x = b[o], y = b[o + 1], z = b[o + 2], s = b[o + 8]; if (kind === BIT.glow) { const f = (1 - t) * (1 - t); K.bit(x, y, z, s * (0.7 + 0.3 * t), x, y, z, BIT.glow, b[o + 10] * f, b[o + 11] * f, b[o + 12] * f, 0); continue; }
      if (kind === BIT.chip) { const a = b[o + 16], q = b[o + 18] * 6, l = s * 1.6, c = Math.cos(a), f = Math.min(1, (1 - t) * 4) * 0.95, g = 0.65 + 0.35 * Math.abs(Math.sin(a * 0.7 + q)); K.bit(x, y, z, s * 0.42 * g, x + Math.sin(a) * Math.cos(q) * l, y + c * l * 0.6, z + Math.sin(a) * Math.sin(q) * l, BIT.chip, b[o + 10] * g, b[o + 11] * g, b[o + 12] * g, f); continue; }
      // hot: cools from its colour towards red; drawn as long as the camera's shutter would see it
      const f = Math.pow(1 - t, 1.4), v = Math.hypot(b[o + 3], b[o + 4], b[o + 5]), still = v < 0.01, g = f * (still ? 1 : 0.8 + 0.2 * Math.sin(age * 90 + b[o + 18] * 50)); K.bit(x, y, z, s, still ? x : x - (b[o + 3] - E[0]) * shut, still ? y : y - (b[o + 4] - E[1]) * shut, still ? z : z - (b[o + 5] - E[2]) * shut, BIT.hot, b[o + 10] * g, b[o + 11] * g * (1 - 0.5 * t), b[o + 12] * g * (1 - 0.3 * t), 0);
    }
  }
  movePuffs(d, eye) {
    const P = this.P, K = this.stage.sparks, ord = this.ord, key = this.key; let n = 0; for (let i = 0; i < this.pn; i++) {
      const s = ord[i], o = s * PS; if ((P[o + 6] += d) >= P[o + 7]) { this.free[this.nf++] = s; continue; } if (d > 0) { const k = Math.exp(-P[o + 22] * d), r = 1 - k; P[o + 3] = P[o + 3] * k + 0.10 * r; P[o + 4] = P[o + 4] * k + P[o + 23] * r; P[o + 5] = P[o + 5] * k + 0.05 * r; P[o] += P[o + 3] * d; P[o + 1] += P[o + 4] * d; P[o + 2] += P[o + 5] * d; P[o + 13] += P[o + 14] * d; }
      const D2 = (P[o] - eye[0]) ** 2 + (P[o + 1] - eye[1]) ** 2 + (P[o + 2] - eye[2]) ** 2; let j = n++; while (j > 0 && key[j - 1] < D2) { key[j] = key[j - 1]; ord[j] = ord[j - 1]; j--; } key[j] = D2; ord[j] = s;      // far to near; from one picture to the next hardly any change places
    }
    this.pn = n; for (let i = 0; i < n; i++) { const o = ord[i] * PS, a = P[o + 6], t = a / P[o + 7], e = 1 - t, s = P[o + 8] + (P[o + 9] - P[o + 8]) * (1 - e * e * e), h = P[o + 12] > 0 ? P[o + 11] * Math.exp(-a / P[o + 12]) : 0; K.puff(P[o], P[o + 1], P[o + 2], s, P[o + 13], P[o + 15], P[o + 10] * e * Math.sqrt(e) * Math.min(1, a * 25 + 0.25), h < 0.05 ? 0 : h, P[o + 16], P[o + 17], P[o + 18], P[o + 24], P[o + 19] * 42, P[o + 20] * 42, P[o + 21] * 42); }
  }
}
const UP = [0, 1, 0], ALL = [0, 0, 0], unitOf = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
