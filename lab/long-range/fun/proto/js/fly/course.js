// Canopy — js/fly/course.js: a robot that flies a line, for tests and for pictures. Racer is Sky Sticks' own (js/course.js there), unchanged; loopLine takes the
// jungle's tour. Pure maths, runs in Node.
import { wrap } from './pilot.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// a closed loop through the points k, smoothed, in steps of about a quarter metre: { pts: [[x, y, z], ...], len }
export function loopLine(k, gap = 0.25) {
  const pts = [], N = k.length, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); let len = 0;
  for (let i = 0; i < N; i++) {                                    // centripetal-ish Catmull-Rom: no loops at close points
    const p0 = k[(i - 1 + N) % N], p1 = k[i], p2 = k[(i + 1) % N], p3 = k[(i + 2) % N], L = dist(p1, p2), m = Math.max(1, Math.round(L / gap)), d1 = Math.max(dist(p0, p1), 1e-3), d2 = Math.max(L, 1e-3), d3 = Math.max(dist(p2, p3), 1e-3);
    for (let j = 0; j < m; j++) { const t = j / m, t2 = t * t, t3 = t2 * t, o = [0, 0, 0]; for (let a = 0; a < 3; a++) { const v1 = ((p1[a] - p0[a]) / d1 * d2 + (p2[a] - p1[a]) / d2 * d1) / (d1 + d2) * d2, v2 = ((p2[a] - p1[a]) / d2 * d3 + (p3[a] - p2[a]) / d3 * d2) / (d2 + d3) * d2; o[a] = (2 * t3 - 3 * t2 + 1) * p1[a] + (t3 - 2 * t2 + t) * v1 + (-2 * t3 + 3 * t2) * p2[a] + (t3 - t2) * v2; } pts.push(o); }
  }
  // closely spaced points in: thin them out to the gap
  const out = [pts[0]]; for (const p of pts) if (dist(p, out[out.length - 1]) >= gap * 0.9) out.push(p); for (let i = 0; i < out.length; i++) len += dist(out[i], out[(i + 1) % out.length]); return { pts: out, len };
}
export const nearestOn = (line, p) => { let b = 1e9, at = 0; line.pts.forEach((q, i) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (d < b) { b = d; at = i; } }); return at; };

// The computer flying: it works the same sticks through the same flight controller in Easy mode, so it bumps and drifts like anyone.
// speed: m/s it aims for. skill 0..1: how tidy its line is.
export class Racer {
  constructor(quad, pilot, line, o = {}) { this.q = quad; this.f = pilot; this.line = line; this.speed = o.speed || 4; this.skill = o.skill === undefined ? 0.8 : o.skill; this.i = o.at || 0; this.off = [0, 0, 0]; this.seed = (o.seed || 1) * 7919 % 2147483647; this.st = { roll: 0, pitch: 0, yaw: 0, thr: 0.5 }; this.t = 0; this.stuck = 0; this.go = true; pilot.setMode('easy'); }
  rnd() { this.seed = this.seed * 16807 % 2147483647; return this.seed / 1073741823.5 - 1; }
  // call every frame; returns the sticks
  step(dt) {
    const q = this.q, f = this.f, P = this.line.pts, n = P.length, p = q.p, st = this.st; this.t += dt; const low = q.world.gravity < 5, top = this.speed * (low ? 0.62 : 1); f.speed = top * 1.25; f.tilt = low ? 24 : clamp(14 + top * 4.5, 20, 50); f.climb = Math.max(1.5, top * 0.8); f.yawMax = 200;
    if (!this.go) { st.roll = st.pitch = st.yaw = 0; st.thr = 0.5; return st; }
    // where on the line it is: look a little ahead only, so a line that crosses itself is no trouble
    let best = 1e9, bi = this.i; for (let j = 0; j < 14; j++) { const c = P[(this.i + j) % n], d = (c[0] - p[0]) ** 2 + (c[1] - p[1]) ** 2 + (c[2] - p[2]) ** 2; if (d < best) { best = d; bi = this.i + j; } } if (bi === this.i) this.stuck += dt; else this.stuck = 0; this.i = bi % n; const away = Math.sqrt(best);
    // how sharply the way ahead bends sets the speed
    const look = Math.max(2, Math.round((0.35 + top * 0.13) / 0.25)), a = P[this.i], b = P[(this.i + look) % n], c = P[(this.i + look * 2) % n], h1 = Math.atan2(b[0] - a[0], b[2] - a[2]), h2 = Math.atan2(c[0] - b[0], c[2] - b[2]), bend = Math.abs(wrap(h2 - h1)), steep = Math.abs(c[1] - a[1]) / (look * 0.5), v = top * clamp(1.08 - bend * 0.55 - steep * 0.35, 0.32, 1) * (away > 1 ? 0.6 : 1);
    if (this.t > (this.nt || 0)) { this.nt = this.t + 0.7; const w = (1 - this.skill) * 0.5; this.off = [this.rnd() * w, this.rnd() * w * 0.6, this.rnd() * w]; }
    const T = [b[0] + this.off[0], b[1] + this.off[1], b[2] + this.off[2]], dx = T[0] - p[0], dy = T[1] - p[1], dz = T[2] - p[2], L = Math.hypot(dx, dy, dz) || 1, psi = q.heading(), sn = Math.sin(psi), cs = Math.cos(psi), vx = dx / L * v, vz = dz / L * v, vmax = f.speed;
    // pull back to the line as well as along it
    const cx = clamp((a[0] - p[0]) * 1.1, -1, 1), cz = clamp((a[2] - p[2]) * 1.1, -1, 1), wx = vx + cx, wz = vz + cz;
    st.roll = clamp((wx * cs - wz * sn) / vmax, -1, 1); st.pitch = clamp((-wx * sn - wz * cs) / vmax, -1, 1); const want = Math.atan2(-(c[0] - p[0]), -(c[2] - p[2])), e = wrap(want - psi); st.yaw = clamp(-e * 0.9, -1, 1);
    const up = dy / L * v + clamp((a[1] - p[1]) * 1.4, -1, 1), dead = 0.12, k = up > 0 ? up / f.climb : up / (f.climb * 0.7); st.thr = 0.5 + 0.5 * clamp(Math.abs(k) < 0.04 ? 0 : Math.sign(k) * (dead + (1 - dead) * Math.abs(k)), -1, 1); return st;
  }
}
