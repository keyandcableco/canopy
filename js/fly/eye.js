// Canopy — js/fly/eye.js: where the camera is: on the quad (FPV), behind it (chase), or going slowly round the tour behind the title. Pure maths, so tools/test-fly.mjs
// can check that the chase camera stays out of the trunks. js/game.js copies p, q and fov to the stage's camera.
import { Solids, qrot } from './collide.js';
import { CRAFT } from './craft-spec.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI)), A = [0, 0, 0], N = [0, 0, 0], NEAR = [];
export const VIEWS = [{ id: 'fpv', name: 'FPV' }, { id: 'chase', name: 'Chase' }];
const SIZE = 0.16;            // room the chase camera wants round it: wider than what its near plane cuts off

export class Eye {
  // craft: whose camera it is (js/fly/craft-spec.js), and how big a thing it follows. Game code sets it anew for another craft
  constructor(craft = CRAFT) { this.craft = craft; this.p = [0, 0, 0]; this.q = [0, 0, 0, 1]; this.fov = 70; this.fresh = true; this.yaw = 0; this.aim = 0; this.lift = 0; this.len = 1; this.wide = 80; this.s = 0; this.roll = 0; }
  // hfov: degrees from side to side, as FPV cameras are sold
  _lens(h, aspect) { this.fov = 2 * Math.atan(Math.tan(h * Math.PI / 360) / Math.max(aspect, 1.2)) * 180 / Math.PI; }
  // look along yaw (0 is -z), pitch up, roll right
  _turn(yaw, pitch, roll) { const a = Math.sin(yaw / 2), b = Math.cos(yaw / 2), c = Math.sin(pitch / 2), d = Math.cos(pitch / 2), e = -Math.sin(roll / 2), f = Math.cos(roll / 2), x = b * c, y = a * d, z = -a * c, w = b * d, q = this.q; q[0] = x * f + y * e; q[1] = y * f - x * e; q[2] = z * f + w * e; q[3] = w * f - z * e; }

  // on the quad, tilted up. pose: Flight.pose
  fpv(pose, tilt, aspect) {
    const C = this.craft.cam; this._lens(C.fov, aspect); this.fresh = true; this.yaw = Math.atan2(2 * (pose.q[0] * pose.q[2] + pose.q[3] * pose.q[1]), 1 - 2 * (pose.q[0] * pose.q[0] + pose.q[1] * pose.q[1])); qrot(pose.q, C.p, A); for (let i = 0; i < 3; i++) this.p[i] = pose.p[i] + A[i];
    const s = Math.sin(tilt * Math.PI / 360), c = Math.cos(tilt * Math.PI / 360), a = pose.q, q = this.q; q[0] = a[0] * c + a[3] * s; q[1] = a[1] * c + a[2] * s; q[2] = a[2] * c - a[1] * s; q[3] = a[3] * c - a[0] * s;
  }

  // behind and above, turning after the craft, never rolling with it. It comes closer rather than go through something hard
  chase(dt, pose, quad, solids, aspect) {
    const p = pose.p, v = quad.v, sp = Math.hypot(v[0], v[1], v[2]), upY = 1 - 2 * (pose.q[0] ** 2 + pose.q[2] ** 2), f = this.fresh; this.fresh = false;
    if (upY > 0.2 || f) this.aim = quad.heading();            // over the top of a loop the nose points backwards for a moment: the camera waits
    this.yaw = f ? this.aim : wrap(this.yaw + wrap(this.aim - this.yaw) * (1 - Math.exp(-dt * 4.5))); this.wide += (80 + 14 * Math.min(1, sp / 18) - this.wide) * (f ? 1 : 1 - Math.exp(-dt * 3)); this._lens(this.wide, aspect);
    this.lift += (clamp(-v[1] * 0.05, -0.18, 0.3) - this.lift) * (f ? 1 : 1 - Math.exp(-dt * 2.5));      // diving: look down on it a little more
    const D = (0.86 + 0.16 * Math.min(1, sp / 14)) * this.craft.size, pitch = 0.27 + this.lift, x = Math.sin(this.yaw) * Math.cos(pitch), y = Math.sin(pitch), z = Math.cos(this.yaw) * Math.cos(pitch), free = this._free(solids, p, x, y, z, D);
    this.len = f || free < this.len ? free : this.len + (free - this.len) * (1 - Math.exp(-dt * 2.2)); const L = this.len; this.p[0] = p[0] + x * L; this.p[1] = p[1] + y * L; this.p[2] = p[2] + z * L;
    this._turn(this.yaw, -pitch + 0.17, 0);                    // a little over the craft, so it sits in the lower part of the picture and the way ahead is clear
  }
  // how far a ball the size of the camera gets from p along (x, y, z), up to L
  _free(S, p, x, y, z, L) { const l0 = 0.22 * this.craft.size;
    S.near(p[0] + x * L / 2, p[1] + y * L / 2, p[2] + z * L / 2, L / 2 + SIZE, NEAR); const step = 0.05; let l = l0;
    for (; l < L; l += step) { const a = p[0] + x * l, b = p[1] + y * l, c = p[2] + z * l; if (S.ground && b - SIZE < S.ground(a, c)) break; let hit = false; for (let i = 0; i < NEAR.length && !hit; i++) { const s = NEAR[i]; if (s.mat !== 'leaf' && !s.off && Solids.push(s, a, b, c, SIZE, N) > 0) hit = true; } if (hit) break; }
    return Math.max(l0, Math.min(L, l - step));
  }

  // along the tour at `speed` m/s, looking where it goes and leaning into the bends like something that flies. line: loopLine(jungle.tour)
  tour(dt, line, speed, aspect) {
    const P = line.pts, n = P.length, g = line.len / n; this.s = (this.s + speed * dt / g) % n; const at = (s, k) => { const i = Math.floor(s), t = s - i, a = P[i % n][k], b = P[(i + 1) % n][k]; return a + (b - a) * t; }, f = this.fresh; this.fresh = false; this._lens(96, aspect);
    const ahead = 3.2 / g, far = 7 / g, e = 1 - Math.exp(-dt * 1.8); let dx = 0, dy = 0, dz = 0; for (let k = 0; k < 3; k++) { this.p[k] = 0; for (let j = -2; j <= 2; j++) this.p[k] += at(this.s + n + j * 0.35 / g, k) / 5; }      // the line's small corners smoothed out
    dx = at(this.s + ahead, 0) * 0.6 + at(this.s + far, 0) * 0.4 - this.p[0]; dy = at(this.s + ahead, 1) - this.p[1]; dz = at(this.s + ahead, 2) * 0.6 + at(this.s + far, 2) * 0.4 - this.p[2]; const yaw = Math.atan2(-dx, -dz), pitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.5, 0.5) * 0.6 + 0.1;
    if (f) { this.yaw = yaw; this.lift = pitch; this.roll = 0; } const turn = wrap(yaw - this.yaw); this.yaw = wrap(this.yaw + turn * e); this.lift += (pitch - this.lift) * e; this.roll += (clamp(-turn * 0.45, -0.22, 0.22) - this.roll) * e; this._turn(this.yaw, this.lift, this.roll);
  }
}
