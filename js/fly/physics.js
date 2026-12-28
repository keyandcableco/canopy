// Canopy — js/fly/physics.js: one quad as a rigid body with four motors, props and a battery. Pure maths (no three.js, no DOM), tools/test-fly.mjs flies it in Node.
// It is Sky Sticks' physics, which was checked against published figures (~/sky-sticks/docs/research/quad-specs.md). Added here: leaves are flown through, not
// bounced off (_touch), and `knock` remembers the hardest hit on something solid until the game has read it (`knockMat`: on what). A world may say what its
// floor is made of where one touches it (`under(x, z)`: 'snow' or 'ice' in winter, nothing where it is as ever); without that it is 'ground'.
//
// Frames: metres, kilograms, seconds, radians. World y is up. The craft's own axes: x right, y up (thrust), z back, so it looks along -z.
// Angular rates w are in the craft's own axes: +x nose up, +y turn left, +z roll left (right-hand rule).
// Motors, Betaflight order: 0 rear right, 1 front right, 2 rear left, 3 front left. dir +1 spins anticlockwise seen from above.
//
// What is modelled, in the order step() does it:
//   battery     open-circuit volts from the charge left, minus sag (current x resistance)
//   motor       V = Ke w + R I, torque Kt I, against the prop's drag, turning its own inertia (so spin-up takes real time);
//               a brushed motor can't brake (current never below 0), a brushless one can (damped light)
//   prop        thrust and torque from CT, CP with the air running through it (J = climb speed / tip advance): a prop unloads as it
//               moves with its own wind, which is what sets the top speed
//   descent     sinking into its own wash loses lift and shakes (vortex ring state, "propwash")
//   ground      extra lift within about one prop diameter of the floor
//   edgewise    the drag of air dragged sideways through props and ducts (rotor drag), acting above the middle: ducts pitch up;
//               with prop.side also the push a prop gains from that air (translational lift)
//   body        flat-plate drag per axis, spin drag, motor reaction torque (yaw), gyroscopic torque of the props
//   contact     impulses with bounce and friction at balls round the craft; an open prop that touches loses its spin
import { Solids, qrot, qirot } from './collide.js';

export const RHO = 1.2;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// Turn a spec (js/fly/craft-spec.js) into the constants the step needs. Safe to call again after a number changes.
export function derive(s) {
  const D = s.prop.D, d = {};
  d.A = Math.PI * D * D / 4;
  d.kT = s.prop.kT || s.prop.ct * RHO * D ** 4 / (TAU * TAU);              // thrust = kT w²
  d.kQ = s.prop.c ? s.prop.c * d.kT : s.prop.cp * RHO * D ** 5 / (TAU * TAU * TAU);        // torque = kQ w²
  d.Ke = 60 / (TAU * s.motor.kv);                             // V s/rad, and N m/A
  d.R = s.motor.r + (s.motor.esc || 0);
  d.I0 = s.motor.i0 || 0;
  d.Jm = s.motor.j;
  d.imax = s.motor.imax || Infinity;
  d.hoverT = s.mass * 9.81 / 4;
  d.hoverW = Math.sqrt(d.hoverT / d.kT);
  d.vh = Math.sqrt(d.hoverT / (2 * RHO * d.A));               // m/s: how fast a hovering prop sends the air down
  d.vnom = s.batt.cells * 4.0;
  d.g = 9.81;
  d.volts = w => d.Ke * w + d.R * (d.kQ * w * w / d.Ke + d.I0);          // steady volts for a spin
  // the steady spin for a duty u with the pack sagging (all four motors alike)
  d.spin = (u, voc) => {
    let lo = 0, hi = voc / d.Ke;
    for (let i = 0; i < 40; i++) {
      const w = (lo + hi) / 2, I = d.kQ * w * w / d.Ke + d.I0, vb = voc - 4 * I * u * s.batt.r;
      if (u * vb > d.Ke * w + d.R * I) lo = w; else hi = w;
    }
    return lo;
  };
  d.fullW = d.spin(1, d.vnom); d.fullT = d.kT * d.fullW ** 2; d.twr = d.fullT * 4 / (s.mass * 9.81);
  d.hoverU = (() => { let a = 0, b = 1; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (d.spin(m, d.vnom) < d.hoverW) a = m; else b = m; } return a; })();
  // motor time constant round the hover, small changes: J / (Ke²/R + 2 kQ w)
  d.tau = d.Jm / (d.Ke * d.Ke / d.R + 2 * d.kQ * d.hoverW);
  const e = 0.01, w1 = d.spin(d.hoverU + e, d.vnom), w0 = d.spin(d.hoverU - e, d.vnom);
  d.dTdu = d.kT * (w1 * w1 - w0 * w0) / (2 * e);              // N per unit of duty, one motor, at the hover
  d.dQdu = d.kQ * (w1 * w1 - w0 * w0) / (2 * e);
  d.dWdu = (w1 - w0) / (2 * e);
  d.ax = s.arms.map(a => Math.abs(a[1])).reduce((a, b) => a + b) / 4; d.az = s.arms.map(a => Math.abs(a[0])).reduce((a, b) => a + b) / 4;
  return d;
}

export class Quad {
  constructor(spec, world) {
    this.spec = spec; this.d = derive(spec); this.world = world;       // world: { solids, gravity, wind(x, y, z, t, out), under(x, z), killY }
    this.p = [0, 0, 0]; this.v = [0, 0, 0]; this.q = [0, 0, 0, 1]; this.w = [0, 0, 0];
    this.mw = [0, 0, 0, 0]; this.u = [0, 0, 0, 0]; this.cur = [0, 0, 0, 0]; this.thrust = [0, 0, 0, 0];
    this.soc = 1; this.vb = spec.batt.cells * 4.1; this.amps = 0; this.endless = true;
    this.t = 0; this.armed = false; this.crashed = false; this.hits = []; this.contact = 0; this.sinceHit = 9; this.leaf = 0; this.knock = 0; this.knockAt = [0, 0, 0]; this.knockMat = 'hard';
    this.wash = 0; this._n = [0, 0, 0, 0]; this._near = []; this._nearT = -1; this.agl = 0; this.air = [0, 0, 0]; this.acc = [0, 0, 0];
    this.gust = [0, 0, 0]; this._seed = 12345; this.wear = [1, 1, 1, 1]; this.cells = 1;      // damage: what is left of each prop's push, and of the battery's volts (js/fight/fight.js)
    this.balls = hitBalls(spec); this.R = Math.max(...this.balls.map(b => Math.hypot(b[0], b[1], b[2]) + b[3]));
    this.restH = Math.max(...this.balls.map(b => b[3] - b[1]));      // how high its middle sits when parked
  }
  rnd() { this._seed = (this._seed * 1103515245 + 12345) & 0x7fffffff; return this._seed / 0x3fffffff - 1; }

  place(x, y, z, yaw) {
    this.p[0] = x; this.p[1] = y; this.p[2] = z; this.v.fill(0); this.w.fill(0); this.mw.fill(0); this.u.fill(0); this.cur.fill(0); this.thrust.fill(0);
    this.q[0] = 0; this.q[1] = Math.sin(yaw / 2); this.q[2] = 0; this.q[3] = Math.cos(yaw / 2);
    this.crashed = false; this.wash = 0; this._nearT = -1; this.sinceHit = 9; this.hits.length = 0; this.acc.fill(0); this.leaf = this.knock = 0;
  }
  up(o) { const q = this.q; o[0] = 2 * (q[0] * q[1] - q[3] * q[2]); o[1] = 1 - 2 * (q[0] * q[0] + q[2] * q[2]); o[2] = 2 * (q[1] * q[2] + q[3] * q[0]); return o; }
  fwd(o) { const q = this.q; o[0] = -2 * (q[0] * q[2] + q[3] * q[1]); o[1] = -2 * (q[1] * q[2] - q[3] * q[0]); o[2] = -(1 - 2 * (q[0] * q[0] + q[1] * q[1])); return o; }
  heading() { const f = this.fwd(HF); if (Math.abs(f[1]) > 0.97) { const u = this.up(HU), s = f[1] > 0 ? -1 : 1; return Math.atan2(-u[0] * s, -u[2] * s); } return Math.atan2(-f[0], -f[2]); }

  voc() {                                                     // open-circuit volts: a LiPo's knee at both ends (or the pack's own curve, batt.ocv), by charge left
    const s = this.soc, T = this.spec.batt.ocv || OCV; let i = 1; while (i < T.length - 1 && T[i][0] < s) i++; const a = T[i - 1], b = T[i];
    return (a[1] + (b[1] - a[1]) * clamp((s - a[0]) / (b[0] - a[0]), 0, 1)) * this.spec.batt.cells * this.cells;
  }

  chargeAt(v) { const T = this.spec.batt.ocv || OCV; let i = 1; while (i < T.length - 1 && T[i][1] < v) i++; const a = T[i - 1], b = T[i]; return clamp(a[0] + (b[0] - a[0]) * (v - a[1]) / (b[1] - a[1]), 0, 1); }      // the charge at which a cell rests at v volts

  // one step (dt about 1/1000 s). u: four duties 0..1 (from js/pilot.js)
  step(dt, u) {
    const s = this.spec, d = this.d, p = this.p, v = this.v, q = this.q, w = this.w, W = this.world, m = s.mass;
    this.t += dt; this.sinceHit += dt;

    // what is close enough to touch, looked up a few hundred times a second at most
    const speed = Math.hypot(v[0], v[1], v[2]);
    if (this.t - this._nearT > 0.004) {
      const reach = this.R + speed * 0.012 + 0.1; W.solids.near(p[0], p[1], p[2], reach, this._near); this._nearT = this.t;
      this.agl = W.solids.ray(p[0], p[1], p[2], 0, -1, 0, 30, false, true);
    }

    // the air going past, in the craft's axes
    if (W.wind) W.wind(p[0], p[1], p[2], this.t, this.gust); const g = this.gust;
    A1[0] = v[0] - g[0]; A1[1] = v[1] - g[1]; A1[2] = v[2] - g[2]; qirot(q, A1, B1); this.air[0] = B1[0]; this.air[1] = B1[1]; this.air[2] = B1[2];

    // battery
    const voc = this.voc(); let amps = s.batt.aux || 0; const vb = this.vb;
    let fx = 0, fy = 0, fz = 0, tx = 0, ty = 0, tz = 0, spin = 0, washSum = 0;
    const armH = s.armH || 0, upY = 1 - 2 * (q[0] * q[0] + q[2] * q[2]);

    for (let i = 0; i < 4; i++) {
      const a = s.arms[i], ax = a[0], az = a[1], dir = s.dirs[i];
      this.u[i] = this.crashed || !this.armed ? 0 : clamp(u[i], 0, 1);
      // motor
      const om = this.mw[i]; let I = (this.u[i] * vb - d.Ke * om) / d.R;
      if (s.motor.brushed || !this.armed) { if (I < 0) I = 0; } else if (I < 0) I = Math.max(I * 0.6, -d.imax * 0.5);
      if (I > d.imax) I = d.imax;
      this.cur[i] = I; amps += Math.max(0, I * this.u[i]);
      // air through this prop: climb (vax) and sideways (vx, vz), with the craft's own turning
      const vx = B1[0] + w[1] * az - w[2] * armH, vax = B1[1] + w[2] * ax - w[0] * az, vz = B1[2] + w[0] * armH - w[1] * ax;
      const n = om / TAU, D = s.prop.D, J = n > 1 ? clamp(vax / (n * D), -1.2, 2) : 0, j = J / s.prop.j0;
      let T = d.kT * om * om * (j > 0 ? clamp(1 - 0.4 * j - 0.6 * j * j, -0.3, 1) : Math.min(1.25, 1 - 0.4 * j));
      const Q = d.kQ * om * om * (j > 0 ? clamp(1 - 0.15 * j - 0.65 * j * j, 0.05, 1) : Math.min(1.2, 1 - 0.15 * j));
      // sinking into its own wash
      const T0 = Math.max(T, 1e-4), vh = Math.sqrt(T0 / (2 * RHO * d.A)), side = Math.sqrt(vx * vx + vz * vz), lam = -vax / (vh + 0.2);
      const ring = lam > 0.3 && lam < 2 ? Math.sin(Math.PI * (lam < 1.2 ? (lam - 0.3) / 1.8 : 0.5 + (lam - 1.2) / 1.6)) * Math.exp(-((side / (vh + 0.2)) ** 2)) : 0;
      this._n[i] += (this.rnd() - this._n[i]) * dt * 90;      // shaking, mostly below about 15 Hz
      const shake = this._n[i] * 5.5;
      T *= 1 - ring * 0.2 + ring * shake * (s.shake === undefined ? 0.14 : s.shake); washSum += ring;
      if (s.prop.side) T *= 1 + s.prop.side * (1 - 1 / Math.sqrt(1 + (0.6 * side / d.vh) ** 2));      // it works on more air when that comes from the side
      // near the floor (Cheeseman-Bennett, capped), fading when tilted
      const h = Math.max(this.agl, D * 0.3); if (h < D * 3 && upY > 0.3) { const k = D / (8 * Math.max(h, D / 4)); T *= Math.min(1.35, 1 / (1 - Math.min(0.5, k * k * 1.7))); }
      if (this.wear[i] < 1) T *= this.wear[i] * (1 + shake * (1 - this.wear[i]) * 0.6);      // a chipped blade: less push, and it shakes
      this.thrust[i] = T;
      // rotor drag: the air this prop moves has to be brought up to the craft's speed sideways. lin: 1/s at the hover, for the whole craft
      const kh = s.prop.lin * m / 4 * om / d.hoverW, hx = -kh * vx, hz = -kh * vz, hy = armH + (s.prop.lift || 0);
      fx += hx; fz += hz; fy += T;
      tx += -az * T + hy * hz; tz += ax * T - hy * hx; ty += az * hx - ax * hz;
      // the motor's push on the prop pushes back on the craft
      const Tm = d.Ke * (I - (om > 1 ? d.I0 : 0)); ty -= dir * Tm;
      const dw = (Tm - Q - (om > 0 ? s.motor.fric || 0 : 0)) / d.Jm; this.mw[i] = Math.max(0, om + dw * dt); spin += dir * om * d.Jm;
    }
    this.wash += (washSum / 4 - this.wash) * Math.min(1, dt * 20);
    this.amps += (amps - this.amps) * Math.min(1, dt * 60);
    this.vb += (Math.max(voc * 0.55, voc - amps * s.batt.r) - this.vb) * Math.min(1, dt * 400);
    if (!this.endless) this.soc = Math.max(0, this.soc - amps * dt / (s.batt.mah * 3.6)); else this.soc = 0.9;

    // body drag, per axis
    const c = s.cda, sp = Math.sqrt(B1[0] * B1[0] + B1[1] * B1[1] + B1[2] * B1[2]), k = 0.5 * RHO * sp;
    fx -= k * c[0] * B1[0]; fy -= k * (B1[1] < 0 && c[3] ? c[3] : c[1]) * B1[1]; fz -= k * c[2] * B1[2];
    // spin drag, and the props as gyroscopes: torque = -w x h, h along +y
    const I = s.inertia, sd = s.spinDrag || 0;
    tx -= sd * w[0] * (0.2 + Math.abs(w[0])) + (-w[2]) * spin; ty -= sd * w[1] * (0.2 + Math.abs(w[1])); tz -= sd * w[2] * (0.2 + Math.abs(w[2])) + w[0] * spin;

    // forward
    A1[0] = fx; A1[1] = fy; A1[2] = fz; qrot(q, A1, B2);
    const gr = W.gravity === undefined ? 9.81 : W.gravity;
    this.acc[0] = B2[0] / m; this.acc[1] = B2[1] / m; this.acc[2] = B2[2] / m;
    v[0] += B2[0] / m * dt; v[1] += (B2[1] / m - gr) * dt; v[2] += B2[2] / m * dt;
    w[0] += (tx - (I[2] - I[1]) * w[1] * w[2]) / I[0] * dt; w[1] += (ty - (I[0] - I[2]) * w[2] * w[0]) / I[1] * dt; w[2] += (tz - (I[1] - I[0]) * w[0] * w[1]) / I[2] * dt;
    for (let i = 0; i < 3; i++) w[i] = clamp(w[i], -60, 60);
    p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt;
    const hx = w[0] * dt / 2, hy = w[1] * dt / 2, hz = w[2] * dt / 2, a = q[0], b = q[1], cc = q[2], e = q[3];
    q[0] = a + e * hx + b * hz - cc * hy; q[1] = b + e * hy + cc * hx - a * hz; q[2] = cc + e * hz + a * hy - b * hx; q[3] = e - a * hx - b * hy - cc * hz;
    const l = 1 / Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]); q[0] *= l; q[1] *= l; q[2] *= l; q[3] *= l;

    this._touch(dt);
    if (!(p[0] === p[0] && v[0] === v[0] && w[0] === w[0])) { this.bad = true; this.place(0, 3, 0, 0); }       // a number went wrong: never freeze the game
  }

  _touch(dt) {
    const p = this.p, near = this._near, S = this.world.solids, ground = S.ground; this.leaf = 0;
    if (!near.length && !(ground && this.agl < this.R + 0.3)) { this.contact = Math.max(0, this.contact - dt * 8); return; }
    // leaves give way: they drag, they slow the props a little and they jostle
    let leaf = 0; for (let i = 0; i < near.length; i++) { const s = near[i]; if (s.mat !== 'leaf' || s.off) continue; const d = Solids.push(s, p[0], p[1], p[2], this.R * 0.8, NN); if (d > 0) leaf = Math.max(leaf, Math.min(1, d / (this.R * 1.3))); }
    if (leaf > 0) { const v = this.v, w = this.w, sp = Math.hypot(v[0], v[1], v[2]), k = 1 - Math.min(0.5, leaf * (1.1 + sp * 0.09) * dt), j = leaf * Math.min(sp, 12) * 9 * dt; this.leaf = leaf; for (let i = 0; i < 3; i++) { v[i] *= k; w[i] += this.rnd() * j; } for (let i = 0; i < 4; i++) this.mw[i] *= 1 - leaf * 1.2 * dt; }
    let any = false;
    for (let bi = 0; bi < this.balls.length; bi++) {
      const b = this.balls[bi]; A1[0] = b[0]; A1[1] = b[1]; A1[2] = b[2]; qrot(this.q, A1, RB);
      const x = p[0] + RB[0], y = p[1] + RB[1], z = p[2] + RB[2];
      if (ground) { const gy = ground(x, z); if (y - b[3] < gy) { S.groundNormal(x, z, NN); this._hit(b, (gy - y + b[3]) * NN[1], NN, null, dt); any = true; } }
      for (let i = 0; i < near.length; i++) { const s = near[i]; if (s.off || s.ghost || s.mat === 'leaf') continue; const dep = Solids.push(s, x, y, z, b[3], NN); if (dep > 0) { this._hit(b, dep, NN, s, dt); any = true; } }
    }
    if (any) { const w = this.w, l = Math.hypot(w[0], w[1], w[2]); if (l > 40) { const k = 40 / l; w[0] *= k; w[1] *= k; w[2] *= k; }
      if (l < 0.6 && Math.hypot(this.v[0], this.v[1], this.v[2]) < 0.15) { const k = 1 - dt * 12; for (let i = 0; i < 3; i++) { w[i] *= k; this.v[i] *= k; } } }      // settles instead of shivering; a glancing knock can't turn it into a drill
    this.contact = any ? 1 : Math.max(0, this.contact - dt * 8);
  }
  // one ball of the craft inside something by `dep`, the way out being n (world)
  _hit(b, dep, n, s, dt) {
    const m = this.spec.mass, I = this.spec.inertia, v = this.v, w = this.w, r = b[3];
    A1[0] = b[0]; A1[1] = b[1]; A1[2] = b[2]; qrot(this.q, A1, RB);
    const rx = RB[0] - n[0] * r, ry = RB[1] - n[1] * r, rz = RB[2] - n[2] * r;
    qrot(this.q, w, WW);
    let vx = v[0] + WW[1] * rz - WW[2] * ry, vy = v[1] + WW[2] * rx - WW[0] * rz, vz = v[2] + WW[0] * ry - WW[1] * rx;
    if (s && s.v) { vx -= s.v[0]; vy -= s.v[1]; vz -= s.v[2]; }
    const vn = vx * n[0] + vy * n[1] + vz * n[2];
    const pushOut = Math.min(dep, 0.02) * 0.5; this.p[0] += n[0] * pushOut; this.p[1] += n[1] * pushOut; this.p[2] += n[2] * pushOut;
    if (vn >= 0) return;
    const inv = (ax, ay, az) => {                              // r x a, through the inverse inertia, back out: how easily this point gives way along a
      A2[0] = ry * az - rz * ay; A2[1] = rz * ax - rx * az; A2[2] = rx * ay - ry * ax; qirot(this.q, A2, B3);
      return 1 / m + B3[0] * B3[0] / I[0] + B3[1] * B3[1] / I[1] + B3[2] * B3[2] / I[2];
    };
    const U = this.world.under, mat = s ? s.mat || 'hard' : U && U(this.p[0] + rx, this.p[2] + rz) || 'ground', B = BOUNCE[mat] || BOUNCE.hard, e = vn < -0.35 ? Math.min(0.9, B[0] * (this.spec.bounce || 1)) : 0, mu = B[1];
    const jn = -(1 + e) * vn / inv(n[0], n[1], n[2]);
    this._kick(n[0] * jn, n[1] * jn, n[2] * jn, rx, ry, rz);
    let tx = vx - vn * n[0], ty = vy - vn * n[1], tz = vz - vn * n[2]; const vt = Math.sqrt(tx * tx + ty * ty + tz * tz);
    if (vt > 1e-4) { tx /= vt; ty /= vt; tz /= vt; const jt = Math.min(mu * jn, vt / inv(tx, ty, tz)); this._kick(-tx * jt, -ty * jt, -tz * jt, rx, ry, rz); }
    if (b[4] >= 0 && this.mw[b[4]] > 50) this.mw[b[4]] *= Math.max(0, 1 - dt * 60);      // an open prop loses its spin on what it touches
    if (-vn > this.knock) { this.knock = -vn; this.knockMat = mat; this.knockAt[0] = this.p[0] + rx; this.knockAt[1] = this.p[1] + ry; this.knockAt[2] = this.p[2] + rz; }
    if (-vn > 0.4 && this.sinceHit > 0.06) { this.hits.push({ v: -vn, mat, prop: b[4], n: [n[0], n[1], n[2]], p: [this.p[0] + rx, this.p[1] + ry, this.p[2] + rz], tag: s && s.tag }); if (this.hits.length > 8) this.hits.shift(); this.sinceHit = 0; }
  }
  _kick(jx, jy, jz, rx, ry, rz) {
    const m = this.spec.mass, I = this.spec.inertia; this.v[0] += jx / m; this.v[1] += jy / m; this.v[2] += jz / m;
    A2[0] = ry * jz - rz * jy; A2[1] = rz * jx - rx * jz; A2[2] = rx * jy - ry * jx; qirot(this.q, A2, B3);
    this.w[0] += B3[0] / I[0]; this.w[1] += B3[1] / I[1]; this.w[2] += B3[2] / I[2];
  }
}
const OCV = [[0, 0.6], [0.01, 3], [0.03, 3.36], [0.05, 3.5], [0.1, 3.65], [0.2, 3.72], [0.4, 3.79], [0.6, 3.85], [0.8, 3.97], [1, 4.2]];      // volts a cell at rest, by charge left
const A1 = [0, 0, 0], A2 = [0, 0, 0], B1 = [0, 0, 0], B2 = [0, 0, 0], B3 = [0, 0, 0], RB = [0, 0, 0], NN = [0, 0, 0], WW = [0, 0, 0], HF = [0, 0, 0], HU = [0, 0, 0];

// how each stuff bounces and grips: [bounce, friction]. stone: masonry (js/grow/ruins.js); snow swallows a landing, ice gives it back and lets one slide
export const BOUNCE = { hard: [0.32, 0.4], stone: [0.3, 0.5], ground: [0.22, 0.7], snow: [0.06, 0.8], ice: [0.3, 0.05], soft: [0.08, 0.8], bouncy: [0.85, 0.4], leaf: [0.05, 0.5], metal: [0.38, 0.3], glass: [0.4, 0.2], candy: [0.5, 0.4], cloud: [0.6, 0.5], water: [0.02, 0.6] };

// Balls round the craft that touch things: [x, y, z, radius, motor index of an open prop or -1]
function hitBalls(s) {
  if (s.balls) return s.balls.map(b => b.length > 4 ? b : [...b, -1]);
  const o = [], r = s.prop.D / 2, h = s.armH || 0;
  s.arms.forEach((a, i) => {
    if (s.duct) {                                              // a ducted prop: a ring of guard, smooth all round
      const rr = r * 1.1, br = Math.max(0.006, s.duct / 2); for (let k = 0; k < 6; k++) { const t = k / 6 * TAU; o.push([a[0] + Math.cos(t) * (rr - br), h, a[1] + Math.sin(t) * (rr - br), br, -1]); }
    } else {
      const out = Math.atan2(a[1], a[0]); for (let k = -1; k <= 1; k++) o.push([a[0] + Math.cos(out + k * 1.1) * r, h, a[1] + Math.sin(out + k * 1.1) * r, 0.006, i]);
      o.push([a[0], h - (s.leg || 0.02), a[1], 0.008, -1]);
    }
  });
  const b = s.body; o.push([0, b[1], 0, b[0], -1]); if (b[2]) { o.push([0, b[1], -b[2], b[0] * 0.8, -1], [0, b[1], b[2], b[0] * 0.8, -1]); }
  if (s.leg && s.duct) for (const a of s.arms) o.push([a[0] * 0.8, -s.leg, a[1] * 0.8, 0.005, -1]);
  return o;
}
