// Canopy — js/fly/bounds.js: where you may fly, as an object the flight asks (Flight.bounds). The round jungle has an edge where the video fades and is lost; the river has none:
// there the air turns you back. Places are true metres. Pure maths, runs in Node.
//
//   left(p)          metres to the edge, negative beyond it (99: there is none to warn of); `high` afterwards says whether that edge is the ceiling
//   signal(p)        how much of the video is gone, 0..1; at 1 the flight is over ('range')
//   spotOk(p)        may a crash put you back here
//   push(p, v, out)  the air pushing at a craft with velocity v: m/s2 into out. False: none, and out is left alone
//   home(p)          which way to face for one that is put back after it went out
//   refuge(p)        where to put one back who has no safe spot yet, or null: at the start
//   top              the ceiling
import { PLAY } from '../const.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const EDGE = 12;           // metres past PLAY where the video is gone

export function round(J) {
  const top = J.top || (J.sky ? J.sky.o[1] + J.sky.step * J.sky.n[1] + 4 : 45);      // the video goes above the treetops too
  return {
    top, high: false,
    left(p) { const r = Math.hypot(p[0], p[2]), over = top - p[1]; this.high = over < PLAY - r; return Math.min(PLAY - r, over); },
    signal: p => clamp(Math.max(Math.hypot(p[0], p[2]) - PLAY, p[1] - top) / EDGE, 0, 1),
    spotOk: p => Math.hypot(p[0], p[2]) < PLAY - 3,
    push: () => false,
    home: p => Math.atan2(p[0], p[2]),
    refuge: () => null
  };
}

// the river: metres from its middle line where the air begins to push, and where it is strong. The same distance below and above the ceiling
export const BANK = { from: 38, to: 50, roof: 6 };
// how hard: metres a second and second, by how far in it you are (0 where it begins, 1 where it is strong). A nudge at first; past 1 more than any motor here can fly against.
// drift: on top of that it brakes what is still going outwards faster than it should there
const press = k => 3 * k + 15 * k * k * k + (k > 1 ? 60 * (k - 1) : 0), drift = (k, out) => Math.max(0, out - 14 * Math.max(0, 1 - k)) * Math.min(2.5, 7 * k);

export function river(R) {
  const top = R.top || 45;
  return {
    top, high: false,
    left: () => 99,
    signal: () => 0,
    spotOk: p => R.side(p[0], p[2]) < BANK.from - 2 && p[1] < top - BANK.roof && (!R.ready || R.ready(p[2])),
    push(p, v, out) {
      const d = p[0] - R.mid(p[2]), k = (Math.abs(d) - BANK.from) / (BANK.to - BANK.from), h = (p[1] - top + BANK.roof) / BANK.roof; if (k <= 0 && h <= 0) return false; out[0] = out[1] = out[2] = 0;
      if (k > 0) { const s = (R.mid(p[2] - 2) - R.mid(p[2] + 2)) / 4, l = Math.sign(d) / Math.sqrt(1 + s * s), nx = l, nz = s * l, a = press(k) + drift(k, v[0] * nx + v[2] * nz); out[0] -= nx * a; out[2] -= nz * a; }      // away from the middle line, square to it
      if (h > 0) out[1] -= press(h) + drift(h, v[1]);
      return true;
    },
    home(p) { const z = p[2]; return Math.atan2(R.mid(z + 5) - R.mid(z - 5), 10); },      // up the river
    // on the easy way, which is clear all along: its point nearest to p
    refuge(p) { let b = null, d = 1e18; for (const q of R.way(0)) { const e = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2; if (e < d) { d = e; b = q; } } return b && { p: b, yaw: this.home(b), t: -1 }; }
  };
}
