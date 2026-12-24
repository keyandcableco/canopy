// Canopy — js/fly/pilot.js (from Sky Sticks; added here: fc.easyLead): the flight controller. Sticks in, four motor duties out, 1000 times a second. Pure maths, runs in Node.
// Built the way Betaflight is (~/sky-sticks/docs/research/betaflight-maths.md): sticks -> rates -> PID on the gyro -> quad X mixer with airmode.
// The gains are worked out from each craft's own motors, arms and weight (tune()), so one tuning suits a 25 g whoop and a 5 inch.
//
// Flight modes, gentlest first:
//   easy     like DJI's Normal mode: the sticks ask for a speed, let go and it stops and hovers; middle throttle holds the height
//   helper   self-levelling, and middle throttle holds the height; it drifts, so stopping is the pilot's job
//   level    Betaflight Angle: self-levelling, the throttle is really the throttle
//   horizon  levels when the stick is let go, flips at full stick
//   acro     Manual: the sticks set how fast it turns, nothing levels it
// auto: { roll, pitch, yaw, thr } true = the computer flies that one (the lessons hand the sticks over one at a time).
import { qrot, qirot } from './collide.js';
const D2R = Math.PI / 180, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const MODES = ['easy', 'helper', 'level', 'horizon', 'acro'];

// Betaflight's "Actual" rates: centre sensitivity, top rate (deg/s), expo 0..1
export function actualRate(x, r) { const a = Math.abs(x), e = a * (Math.pow(x, 5) * r.expo + x * (1 - r.expo)); return x * r.center + Math.max(0, r.max - r.center) * e; }

export class Pilot {
  constructor(quad) {
    this.quad = quad; this.out = [0, 0, 0, 0]; this.mode = 'easy'; this.auto = { roll: false, pitch: false, yaw: false, thr: false };
    this.tgt = { x: 0, y: 1.5, z: 0, yaw: 0 }; this.sp = [0, 0, 0]; this.it = [0, 0, 0]; this.dg = [0, 0, 0]; this.pg = [0, 0, 0]; this.psp = [0, 0, 0]; this.ff = [0, 0, 0];
    this.rc = [0, 0, 0, 0]; this.vi = [0, 0, 0]; this.holdY = null; this.holdP = null; this.holdYaw = null; this.sat = 0; this.thrCap = 1; this.tilt = null; this.speed = null; this.rateScale = 1; this.airmode = true;
    this.hoverMid = false;      // manual throttle with the hover at the middle of the stick (springy sticks, small children); off: straight, as a real quad
    this.brake = 0;             // helper mode: 0..1 of a hand on the brake when the stick is let go
    this.vcap = 0;              // helper mode: a gentle top speed (m/s), 0 none
    this.thrHelp = 0;           // manual throttle: 0..1 of the height-keeping kind mixed in
    this.thrGain = 1;           // hoverMid: how much of the throttle's reach round the hover
    this.tune();
  }
  tune() {
    const s = this.quad.spec, d = this.quad.d, I = s.inertia, t = d.tau, z = 0.74;
    const B = [4 * d.ax * d.dTdu / I[0], 0, 4 * d.az * d.dTdu / I[2]];
    const wn = Math.min(s.fc && s.fc.wn || 70, 1.6 / t), kd = Math.max(0, 2 * z * wn * t - 1);
    this.g = [0, 1, 2].map(i => i === 1 ? null : { p: wn * wn * t / B[i], d: kd / B[i], i: wn * wn * t / B[i] * wn / 4.5, f: 0.95 / B[i] });
    // yaw: the kick of the motors' own torque comes at once (hf), the props' drag follows (ss)
    const hf = 4 * d.Ke * d.vnom / d.R / I[1], ss = 4 * d.dQdu / I[1], By = 0.45 * hf + 0.55 * ss, wy = Math.min(24, 0.9 / t + 6);
    this.g[1] = { p: wy / By, d: 0, i: wy / By * wy / 5, f: 0.35 / By };
    this.wn = wn; this.kAng = Math.min(9, wn / 4.2);
  }
  reset() {
    const q = this.quad; this.it.fill(0); this.dg.fill(0); this.ff.fill(0); this.vi.fill(0); this.sp.fill(0); this.psp.fill(0); this.rc.fill(0); this.pg = [...q.w];
    this.landed = false; this.downT = 0; this.holdY = null; this.holdP = null; this.holdYaw = null; this.tgt = { x: q.p[0], y: q.p[1], z: q.p[2], yaw: q.heading() };
  }
  setMode(m) { if (m === this.mode) return; this.mode = m; this.holdY = this.holdP = this.holdYaw = null; this.vi.fill(0); }

  // a self-levelling stick: how far to lean (as a sideways pull), with the two learner's aids
  hand(stick, vel, lim) {
    let t = Math.tan(stick * lim); if (this.brake > 0) t -= clamp(vel * this.brake * 0.24, -0.35, 0.35) * Math.max(0, 1 - Math.abs(stick) * 8);
    if (this.vcap && Math.abs(vel) > this.vcap) t -= clamp((Math.abs(vel) - this.vcap) * 0.5, 0, 0.5) * Math.sign(vel); return t;
  }
  // st: { roll, pitch, yaw: -1..1 (right, forward, right), thr: 0..1 }
  step(dt, st) {
    const Q = this.quad, s = Q.spec, d = Q.d, fc = s.fc, w = Q.w, v = Q.v, q = Q.q, au = this.auto, mode = this.mode, G = Q.world.gravity === undefined ? 9.81 : Q.world.gravity;
    // the sticks come 60 times a second: smooth the stairs out
    const k = Math.min(1, dt / 0.012), rc = this.rc;
    rc[0] += (st.roll - rc[0]) * k; rc[1] += (st.pitch - rc[1]) * k; rc[2] += (st.yaw - rc[2]) * k; rc[3] += (st.thr - rc[3]) * k;
    const roll = rc[0], pitch = rc[1], yaw = rc[2], thr = rc[3];
    const easy = mode === 'easy', height = easy || mode === 'helper', rates = mode === 'acro' || mode === 'horizon';
    const psi = Q.heading(), sn = Math.sin(psi), cs = Math.cos(psi);        // right = (cs, 0, -sn), forward = (-sn, 0, -cs)
    const upY = 1 - 2 * (q[0] * q[0] + q[2] * q[2]);
    const lean = this.tilt || (easy ? fc.easyTilt || 22 : fc.tilt || 50), lim = (easy && G < 5 ? Math.max(lean, Math.min(45, lean * 1.9)) : lean) * D2R, sp = this.sp;

    // ---- attitude ----
    const autoXY = au.roll || au.pitch;
    let level = mode === 'acro' ? 0 : 1;
    if (mode === 'horizon') level = clamp(1 - (Math.max(Math.abs(roll), Math.abs(pitch)) - 0.25) / 0.6, 0, 1);
    if (autoXY) level = 1;
    let yawRate;                                                             // about the world's up, + = left
    if (au.yaw) yawRate = clamp(wrap(this.tgt.yaw - psi) * 3, -2.5, 2.5);
    else {
      const yr = easy || height ? -yaw * Math.abs(yaw) ** 0.4 * (this.yawMax || fc.easyYaw || 110) * (G < 5 ? 0.45 : 1) : -actualRate(yaw, fc.rates.yaw) * this.rateScale;
      yawRate = yr * D2R;
      if (height) { if (Math.abs(yaw) > 0.03 || upY < 0.3) this.holdYaw = null; else { if (this.holdYaw === null && Math.abs(w[1]) < 0.6) this.holdYaw = psi; if (this.holdYaw !== null) yawRate += clamp(wrap(this.holdYaw - psi) * 3, -1.5, 1.5); } }
    }
    if (level > 0) {
      let tr = 0, tf = 0;                                                    // tilt asked for, as sideways pull (tan of the angle): right, forward
      const vr = v[0] * cs - v[2] * sn, vf = -v[0] * sn - v[2] * cs;
      const ex = this.tgt.x - Q.p[0], ez = this.tgt.z - Q.p[2], er = ex * cs - ez * sn, ef = -ex * sn - ez * cs;
      const vmax = this.speed || fc.easySpeed || 4, aMax = Math.tan(lim) * G;
      const want = (stick, e, vel, isAuto, idx) => {
        let vd = 0;
        if (isAuto) vd = clamp(e * 1.3, -vmax * 0.6, vmax * 0.6); else vd = stick * vmax;
        const err = vd - vel; let a = 2.6 * err + this.vi[idx]; if (fc.easyLead) a += fc.easyLead * vel;      // leaning into the drag of the speed it has
        if (Math.abs(a) < aMax) this.vi[idx] = clamp(this.vi[idx] + err * dt * 0.9, -2.5, 2.5); else this.vi[idx] *= 1 - dt;
        return clamp(a, -aMax, aMax) / G;
      };
      if (easy || autoXY) {
        const still = easy && !autoXY && Math.abs(roll) < 0.04 && Math.abs(pitch) < 0.04;      // hands off: stop, then hold this spot
        if (!still) this.holdP = null; else if (!this.holdP && Math.hypot(vr, vf) < 0.35) this.holdP = [Q.p[0], Q.p[2]];
        let hr = er, hf = ef; const hold = still && this.holdP;
        if (hold) { const hx = this.holdP[0] - Q.p[0], hz = this.holdP[1] - Q.p[2]; hr = hx * cs - hz * sn; hf = -hx * sn - hz * cs; }
        tr = easy || au.roll ? want(roll, hr, vr, au.roll || hold, 0) : this.hand(roll, vr, lim);
        tf = easy || au.pitch ? want(pitch, hf, vf, au.pitch || hold, 1) : this.hand(pitch, vf, lim);
      } else {
        tr = this.hand(roll, vr, lim); tf = this.hand(pitch, vf, lim);
      }
      const m = Math.hypot(tr, tf), mm = Math.tan(lim); if (m > mm) { tr *= mm / m; tf *= mm / m; }
      const l = 1 / Math.sqrt(1 + tr * tr + tf * tf);
      A[0] = (tr * cs - tf * sn) * l; A[1] = l; A[2] = (-tr * sn - tf * cs) * l; qirot(q, A, B);      // where "up" should point, in the craft's axes
      const sl = Math.hypot(B[0], B[2]), ang = Math.atan2(sl, B[1]); let ux = 1, uz = 0; if (sl > 1e-6) { ux = B[2] / sl; uz = -B[0] / sl; }
      const lo = Math.sqrt(Math.min(1, G / 9.81)), rmax = (fc.levelRate || 400) * D2R * lo, r = clamp(this.kAng * lo * ang, 0, rmax);      // little gravity, little thrust to turn with: lean over more slowly
      C[0] = 0; C[1] = yawRate; C[2] = 0; qirot(q, C, A);
      sp[0] = ux * r + A[0]; sp[1] = A[1]; sp[2] = uz * r + A[2];
    }
    if (rates && !autoXY) {
      const rs = this.rateScale * D2R, rx = -actualRate(pitch, fc.rates.pitch) * rs, rz = -actualRate(roll, fc.rates.roll) * rs, ry = au.yaw ? yawRate : -actualRate(yaw, fc.rates.yaw) * rs;
      sp[0] = sp[0] * level + rx * (1 - level * 0.7); sp[1] = level > 0 ? sp[1] : ry; sp[2] = sp[2] * level + rz * (1 - level * 0.7);
      if (level === 0) { sp[0] = rx; sp[1] = ry; sp[2] = rz; }
    }

    // ---- throttle ----
    let base; const rateThr = height || au.thr;
    if (rateThr || this.thrHelp > 0) {
      let vyd; const up = this.climb || fc.easyClimb || 2, st2 = (thr - 0.5) * 2, dead = 0.12;
      if (au.thr) { this.holdY = this.tgt.y; vyd = clamp((this.holdY - Q.p[1]) * 1.8, -up * 0.8, up); }
      else if (Math.abs(st2) < dead) { if (this.holdY === null) { if (Math.abs(v[1]) < 0.5) this.holdY = Q.p[1]; vyd = 0; } if (this.holdY !== null) vyd = clamp((this.holdY - Q.p[1]) * 1.8, -1, 1); }
      else { this.holdY = null; vyd = (Math.abs(st2) - dead) / (1 - dead) * (st2 > 0 ? up : -up * 0.7); }
      const e = vyd - v[1]; this.vi[2] = clamp(this.vi[2] + e * dt * 2.5, -4, 4);
      // put down: rest with the motors idling until a climb is asked for
      if (this.landed ? vyd > 0.08 || Q.agl > Q.restH * 1.6 + 0.05 : false) { this.landed = false; this.vi.fill(0); this.it.fill(0); }
      if (!this.landed) { if (Q.contact > 0.05 && vyd < 0.03 && upY > 0.7 && Q.agl < Q.restH * 1.35 + 0.02 && Math.abs(v[1]) < 0.7) { this.downT += dt; if (this.downT > 0.12) this.landed = true; } else this.downT = Math.max(0, this.downT - dt * 0.5); }
      const T = s.mass * Math.max(0.05 * G, G + 4.5 * e + this.vi[2]) / clamp(upY, 0.45, 1) / 4, ww = Math.sqrt(T / d.kT);
      base = clamp(d.volts(ww) / Q.vb, 0, 0.95);
      if (upY < 0) base = 0.1; if (this.landed) base = 0;
    }
    if (!rateThr) {
      const span = 1 - (fc.idle === undefined ? 0.055 : fc.idle), hb = clamp((d.volts(d.hoverW) / Q.vb - (1 - span)) / span, 0.05, 0.9), kept = base; this.landed = false;
      if (this.hoverMid) { const y = (thr - 0.5) * 2 * this.thrGain; base = (y < 0 ? hb * (1 + y) : hb + y * (1 - hb)) * (y > 0 ? 1 - (1 - this.thrCap) * y : 1); if (this.thrHelp > 0) base = base * (1 - this.thrHelp) + kept * this.thrHelp; }
      else {
      const mid = fc.thrMid === undefined ? 0.5 : fc.thrMid, ex = fc.thrExpo || 0, y = thr - mid, m = y > 0 ? 1 - mid : mid;      // Betaflight's throttle curve
      base = (mid + y * (1 - ex + ex * (y * y) / (m * m))) * this.thrCap;
      }
    }

    // ---- rates: PID in duty, scaled for how hard the props are working ----
    const avg = (Q.mw[0] + Q.mw[1] + Q.mw[2] + Q.mw[3]) / 4, tpa = clamp(d.hoverW / Math.max(avg, 1), 0.5, 1.5), o = O;
    for (let i = 0; i < 3; i++) {
      const g = this.g[i], e = sp[i] - w[i];
      const dsp = clamp((sp[i] - this.psp[i]) / dt, -900, 900); this.psp[i] = sp[i]; this.ff[i] += (dsp - this.ff[i]) * Math.min(1, dt / 0.008);
      const dw = (w[i] - this.pg[i]) / dt; this.pg[i] = w[i]; this.dg[i] += (dw - this.dg[i]) * Math.min(1, dt * 2 * Math.PI * 100);
      const relax = 1 / (1 + Math.abs(this.ff[i]) / 25);                      // I-term relax: don't wind up while the stick is moving fast
      if (Q.armed && base > 0.03 && !this.sat) { const m = rateThr ? Math.min(0.25, base * 0.6) : 0.25; this.it[i] = clamp(this.it[i] + g.i * e * relax * dt, -m, m); } else this.it[i] *= 1 - dt * 2;
      o[i] = (g.p * e - g.d * this.dg[i] + g.f * this.ff[i]) * tpa + this.it[i];
      o[i] = clamp(o[i], i === 1 ? -0.4 : -0.5, i === 1 ? 0.4 : 0.5);
    }
    if (this.landed || Q.contact > 0.5 && base < 0.08) { this.it.fill(0); o[0] = o[1] = o[2] = 0; }      // on the ground with the throttle down: rest, don't hop about on airmode

    // ---- quad X mixer, Betaflight's way: shrink the mix if it doesn't fit, then slide the throttle so it does ----
    // holding height for you with little throttle in hand (the Moon): turn gently, or the mixer lifts it to make room for the turn
    if (rateThr && !this.landed) { const y = base * 0.85 + 0.01, r = base * 0.9 + 0.03; o[1] = clamp(o[1], -y, y); o[0] = clamp(o[0], -r, r); o[2] = clamp(o[2], -r, r); }
    const idle = fc.idle === undefined ? 0.055 : fc.idle; let mn = 9, mx = -9; const mix = X;
    for (let i = 0; i < 4; i++) { const a = s.arms[i]; mix[i] = o[0] * (a[1] < 0 ? 1 : -1) + o[2] * (a[0] > 0 ? 1 : -1) - o[1] * s.dirs[i]; mn = Math.min(mn, mix[i]); mx = Math.max(mx, mix[i]); }
    const span = 1 - idle, range = mx - mn; this.sat = 0; if (range > span) { const f = span / range; for (let i = 0; i < 4; i++) mix[i] *= f; mn *= f; mx *= f; this.sat = 1; }
    let t = idle + base * span; if (!this.landed && (this.airmode || base > 0.04)) t = clamp(t, idle - mn, 1 - mx);
    for (let i = 0; i < 4; i++) this.out[i] = clamp(t + mix[i], idle, 1);
    if (!Q.armed) this.out.fill(0);
    return this.out;
  }
}
const A = [0, 0, 0], B = [0, 0, 0], C = [0, 0, 0], O = [0, 0, 0], X = [0, 0, 0, 0];
export const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
