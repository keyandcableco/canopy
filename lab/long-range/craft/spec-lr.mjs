// Long-range craft for the study: numbers only, flown by the game's own derive(), Quad and Pilot. Nothing here is copied from the engine; two things are added in subclasses.
//
// Where the numbers come from
//   motor and prop: T-Motor's bench table for its 2807 KV1250 with a 7.5 x 4.6 x 3 propeller (https://uav-en.tmotor.com/2026/Motor_0126/1333.html): 66.2 milliohm, 1.15 A idle, and thrust, torque, amps by rpm
//   frame: iFlight Chimera7 ECO, 327 mm across the motors, 660 g without battery (https://shop.iflight.com/Chimera7-ECO-6S-Pro2066); CineLR 7 with a 6S 8000 pack 1628 g
//   pack: Molicel P42A cells, 6 in a row about 450 g, 12 about 900 g (IntoFPV thread 28288). 16 milliohm a cell and the curve of resting volts: typical figures from memory, NOT checked against a data sheet
//   guesses: inertia (scaled by weight and size), drag areas, sideways prop drag
import { Quad, derive, RHO } from '/home/gregory/canopy/js/fly/physics.js';
export { Quad, derive };
export const { CRAFT } = await import('/home/gregory/canopy/js/fly/craft-spec.js');
export const { RIVAL } = await import('/home/gregory/canopy/js/fight/rival-spec.js');
export const { Pilot } = await import('/home/gregory/canopy/js/fly/pilot.js');
export const { Solids, qrot, qirot } = await import('/home/gregory/canopy/js/fly/collide.js');

const A = 0.116, arms = [[A, A], [A, -A], [-A, A], [-A, -A]];      // 327 mm across the motors
const rates = (max, yaw) => ({ roll: { center: 70, max, expo: 0 }, pitch: { center: 70, max, expo: 0 }, yaw: { center: 60, max: yaw, expo: 0 } });
const frame = { arms, dirs: [-1, 1, 1, -1], armH: 0.015, duct: 0, leg: 0.03, body: [0.045, 0.015, 0.075], cda: [0.026, 0.045, 0.020, 0.05], spinDrag: 6e-5,
  motor: { kv: 1250, r: 0.0662, i0: 1.15, j: 1.9e-5, imax: 55, brushed: false, fric: 0 }, prop: { n: 3, D: 0.1905, kT: 7.5e-6, c: 0.0158, j0: 0.70, lin: 0.2, lift: 0.01 } };
const fc = { easyTilt: 35, easySpeed: 12, easyClimb: 4, easyYaw: 110, tilt: 45, levelRate: 360, idle: 0.055, thrMid: 0.5, thrExpo: 0, rates: rates(480, 360) };
export const LR = { ...frame, mass: 1.16, inertia: [6.3e-3, 1.02e-2, 5.4e-3], batt: { cells: 6, mah: 4200, r: 0.106, aux: 0.9, chem: 'liion' }, fc };
export const LR2P = { ...frame, mass: 1.63, inertia: [7.9e-3, 1.2e-2, 6.4e-3], batt: { cells: 6, mah: 8400, r: 0.058, aux: 0.9, chem: 'liion' }, fc };

// a lithium-ion cell at rest, by charge left (from memory of NCA cells: slopes all the way, where a LiPo stays flat)
export const LIION = [[0, 2.5], [0.02, 2.85], [0.05, 3.05], [0.1, 3.22], [0.2, 3.4], [0.3, 3.5], [0.4, 3.57], [0.5, 3.64], [0.6, 3.74], [0.7, 3.84], [0.8, 3.94], [0.9, 4.06], [1, 4.18]];
// addition 1: the pack's own curve. addition 2 (lift > 0): what a prop gains from air coming in from the side (translational lift), which the game's physics leaves out
export class LongQuad extends Quad {
  constructor(s, w, o = {}) { super(s, w); this.tl = o.tl || 0; }
  voc() { if (this.spec.batt.chem !== 'liion') return super.voc(); const s = this.soc, T = LIION; let i = 1; while (i < T.length - 1 && T[i][0] < s) i++; const a = T[i - 1], b = T[i]; return (a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (s - a[0]) / (b[0] - a[0])))) * this.spec.batt.cells * this.cells; }
  step(dt, u) {
    if (this.tl) { const B = this.air, side = Math.hypot(B[0], B[2]), T = this.spec.mass * 9.81 / 4, vh = Math.sqrt(T / (2 * RHO * this.d.A)), m = side / vh, g = gain(m, this.tl); this.wear[0] = this.wear[1] = this.wear[2] = this.wear[3] = 1; this.d.kT = this.kT0 * g; this.d.kQ = this.kQ0; }
    super.step(dt, u);
  }
  begin() { this.kT0 = this.d.kT; this.kQ0 = this.d.kQ; return this; }
}
// thrust gained at the same speed of turning. Momentum theory: the air pushed down slower means a better angle on the blade; about 25 % at twice the hover's own downwash, then flat. k scales it
const gain = (m, k) => 1 + k * (1 - 1 / Math.sqrt(1 + (m * 0.6) ** 2));
