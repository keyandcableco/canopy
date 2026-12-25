// Canopy — js/fly/course.js: a robot that flies a line, for tests and for pictures. Racer is Sky Sticks' own (js/course.js there), unchanged on a closed loop; loopLine takes the
// jungle's tour, Riverline a way up the river, which has an end that moves. Pure maths, runs in Node.
import { wrap } from './pilot.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// the curve from p1 to p2, with p0 before and p3 behind them, in steps of about gap: p1 and what lies between, not p2. Centripetal-ish Catmull-Rom: no loops at close points
function bendOver(p0, p1, p2, p3, gap, pts) {
  const L = dist(p1, p2), m = Math.max(1, Math.round(L / gap)), d1 = Math.max(dist(p0, p1), 1e-3), d2 = Math.max(L, 1e-3), d3 = Math.max(dist(p2, p3), 1e-3);
  for (let j = 0; j < m; j++) { const t = j / m, t2 = t * t, t3 = t2 * t, o = [0, 0, 0]; for (let a = 0; a < 3; a++) { const v1 = ((p1[a] - p0[a]) / d1 * d2 + (p2[a] - p1[a]) / d2 * d1) / (d1 + d2) * d2, v2 = ((p2[a] - p1[a]) / d2 * d3 + (p3[a] - p2[a]) / d3 * d2) / (d2 + d3) * d2; o[a] = (2 * t3 - 3 * t2 + 1) * p1[a] + (t3 - 2 * t2 + t) * v1 + (-2 * t3 + 3 * t2) * p2[a] + (t3 - t2) * v2; } pts.push(o); }
}
// a closed loop through the points k, smoothed, in steps of about a quarter metre: { pts: [[x, y, z], ...], len }
export function loopLine(k, gap = 0.25) {
  const pts = [], N = k.length; let len = 0; for (let i = 0; i < N; i++) bendOver(k[(i - 1 + N) % N], k[i], k[(i + 1) % N], k[(i + 2) % N], gap, pts);
  // closely spaced points in: thin them out to the gap
  const out = [pts[0]]; for (const p of pts) if (dist(p, out[out.length - 1]) >= gap * 0.9) out.push(p); for (let i = 0; i < out.length; i++) len += dist(out[i], out[(i + 1) % out.length]); return { pts: out, len };
}
// one of the river's ways (R.way(s): 0 the easy one, 1 the harder) as a line with an end. more() once a frame: it goes on when new pieces stand, and what lies far behind is taken off its front.
// gone: how many points that was so far, so that a place on the line, counted from its first point ever, stays the same place (at)
export class Riverline {
  // z: about where the robot is. While pieces are being swapped one may be missing: the line then begins behind it, or waits before it, and never goes straight across
  constructor(R, s = 0, gap = 0.25, z = null) { this.R = R; this.z = z; this.s = s; this.gap = gap; this.pts = []; this.k = []; this.gone = 0; this.changed = -1; this.more(); }
  more(i = 0) {
    if (this.changed === this.R.changed) return; this.changed = this.R.changed; const W = this.R.way(this.s), k = this.k; let n = 0; if (!k.length && this.z !== null) { while (n < W.length - 1 && W[n][2] > this.z) n++; while (n > 0 && W[n - 1][2] - W[n][2] < 3) n--; }
    if (k.length) { const l = k[k.length - 1]; n = W.length; while (n > 0 && dist(W[n - 1], l) > 0.05) n--; if (n === 0) while (n < W.length && W[n][2] > l[2] - 0.5) n++; }      // where it stopped the last time
    for (; n < W.length; n++) { const p = W[n]; if (k.length && k[k.length - 1][2] - p[2] > 3) { this.changed = -1; break; } if (k.length && dist(p, k[k.length - 1]) < 0.05) continue; k.push([p[0], p[1], p[2]]); if (k.length === 1) k.push([...p]); if (k.length > 3) { bendOver(k[0], k[1], k[2], k[3], this.gap, this.pts); k.shift(); } }
    const old = i - this.gone - 240; if (old > 200) { this.pts.splice(0, old); this.gone += old; }
  }
  get end() { return this.gone + this.pts.length; }
  at(i) { const P = this.pts, j = i - this.gone; return P[j < 0 ? 0 : j < P.length ? j : P.length - 1]; }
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

// The same for the river and the seven-inch, three times as fast: it aims where the craft will be by the time it has turned, takes a bend no harder than `g` allows and brakes before it comes, and calls for new line
export class Cruiser extends Racer {
  constructor(quad, pilot, line, o = {}) { super(quad, pilot, line, { skill: 1, ...o }); this.g = o.g || 1.1; this.asked = 0; this.worst = 0; this.away = 0; this.T = [0, 0, 0]; }
  // how hard the line bends at point i for one that flies it at 1 m/s (1/m), seen over 3 m each way
  bend(i) { const L = this.line, n = 12, a = L.at(i - n), b = L.at(i), c = L.at(i + n), ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - b[0], vy = c[1] - b[1], vz = c[2] - b[2], l = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1, m = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1, x = vx / m - ux / l, y = vy / m - uy / l, z = vz / m - uz / l; return Math.sqrt(x * x + y * y + z * z) / ((l + m) / 2); }
  step(dt) {
    const L = this.line, q = this.q, f = this.f, p = q.p, st = this.st, top = this.speed, sp = Math.sqrt(q.v[0] ** 2 + q.v[2] ** 2); this.t += dt; L.more(this.i); f.speed = Math.max(6, top * 1.35); f.tilt = 66; f.climb = Math.max(4, top * 0.5); f.yawMax = 200;
    if (!this.go) { st.roll = st.pitch = st.yaw = 0; st.thr = 0.5; return st; }
    const reach = 16 + Math.ceil(sp * dt * 8); let best = 1e9, bi = this.i; for (let j = 0; j < reach; j++) { const c = L.at(this.i + j), d = (c[0] - p[0]) ** 2 + (c[1] - p[1]) ** 2 + (c[2] - p[2]) ** 2; if (d < best) { best = d; bi = this.i + j; } } if (bi === this.i) this.stuck += dt; else this.stuck = 0; this.i = bi; this.away = Math.sqrt(best);
    // the speed: what every bend within braking distance lets it have. 5 m/s2 is how it brakes
    let v = top; const far = Math.ceil((top * top / 10 + 6) / L.gap); for (let j = 0; j < far; j += 4) { const k = this.bend(bi + j); if (k > 1e-4) { const w = this.g * 9.81 / k, s = Math.max(0, j * L.gap - sp * 0.35); v = Math.min(v, Math.sqrt(w + 10 * s)); } } if (L.end - bi < far) v = Math.min(v, Math.sqrt(10 * Math.max(0, (L.end - bi) * L.gap - 4))); v = Math.max(1.5, v);
    this.asked = sp * sp * this.bend(bi) / 9.81; if (this.asked > this.worst) this.worst = this.asked;
    // the flight controller gets to a new speed in a third of a second: ask now for the way the line runs then, and pull back to the line where it is
    const n = Math.max(3, Math.round(sp * 0.36 / L.gap)), a = L.at(bi), b = L.at(bi + n - 2), c = L.at(bi + n + 2), dx = c[0] - b[0], dy = c[1] - b[1], dz = c[2] - b[2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1, pull = 1.5, cx = clamp((a[0] - p[0]) * pull, -4, 4), cy = clamp((a[1] - p[1]) * pull, -3, 3), cz = clamp((a[2] - p[2]) * pull, -4, 4);
    return this.toward(dx / l * v + cx, dy / l * v + cy, dz / l * v + cz, dx, dz);
  }
  // the sticks for a speed it wants (true directions), looking along (dx, dz)
  toward(wx, wy, wz, dx, dz) {
    const { q, f, st } = this, psi = q.heading(), sn = Math.sin(psi), cs = Math.cos(psi), e = wrap(Math.atan2(-dx, -dz) - psi); st.roll = clamp((wx * cs - wz * sn) / f.speed, -1, 1); st.pitch = clamp((-wx * sn - wz * cs) / f.speed, -1, 1); st.yaw = clamp(-e * 2, -1, 1);
    const dead = 0.12, k = wy > 0 ? wy / f.climb : wy / (f.climb * 0.7); st.thr = 0.5 + 0.5 * clamp(Math.abs(k) < 0.02 ? 0 : Math.sign(k) * (dead + (1 - dead) * Math.abs(k)), -1, 1); return st;
  }
}

// It on the journey (js/journey/journey.js): slow past a mast that is still dark, and down on the deck of a camp for a fresh pack
export class Traveller extends Cruiser {
  constructor(quad, pilot, line, o = {}) { super(quad, pilot, line, o); this.J = o.journey; this.cruise = this.speed; this.hop = false; }
  step(dt) {
    const J = this.J, p = this.q.p; let v = this.cruise, pad = null; for (const P of J.posts.values()) { if (J.free || P.m > J.last) break; const d = P.p[2] - p[2], h = Math.hypot(P.p[0] - p[0], d), dark = !J.lit(P.m), camp = P.pad && P.m > 0 && J.served !== P.m && J.soc < 0.95; if (d < 14 && h < 60 && (dark || camp)) v = Math.min(v, h < 35 ? 7.5 : 11); if (camp && (h < 9 || this.hop)) pad = P.pad; }
    this.speed = v; this.hop = !!pad; if (!pad) return super.step(dt);
    const f = this.f, c = pad.p, x = c[0] - p[0], z = c[2] - p[2], h = Math.hypot(x, z), far = Math.min(4, h * 0.9) / (h || 1), y = c[1] + (h < 0.7 ? 0.5 : 1.6) - p[1]; f.speed = 6; f.tilt = 35; f.climb = 4; f.yawMax = 200; return this.toward(x * far, clamp(y * 1.2, -1.2, 1.5), z * far, pad.f[0], pad.f[1]);
  }
}
