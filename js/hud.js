// Canopy — js/hud.js: the display in the goggles: small white characters with a dark edge, as Betaflight draws them over an FPV picture. The characters are drawn once
// into a sheet (they are strokes, below, so no font is needed), then copied cell by cell, and only where one changed: a frame where nothing changed costs nothing.
import { FLIGHTS } from './fly/flight.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// strokes on a grid 4 wide and 6 high. Lower case are signs: b battery, w a window, t clock, u up arrow, d down arrow, r run (a streak), h height
const G = {
  0: 'M1 0H3L4 1V5L3 6H1L0 5V1Z', 1: 'M1 1L2 0V6M.8 6H3.2', 2: 'M0 1L1 0H3L4 1V2.2L0 6H4', 3: 'M0 0H4L2 2.4H3L4 3.4V5L3 6H1L0 5', 4: 'M3 6V0L0 4.2H4', 5: 'M4 0H.2V2.5H3L4 3.5V5L3 6H.2', 6: 'M3.6 0H2L0 2.4V5L1 6H3L4 5V3.6L3 2.6H.3', 7: 'M0 0H4L1.5 6', 8: 'M1 0H3L4 1V2L3 2.9H1L0 2V1ZM1 2.9L0 3.9V5L1 6H3L4 5V3.9L3 2.9', 9: 'M.4 6H2L4 3.6V1L3 0H1L0 1V2.4L1 3.4H3.7',
  A: 'M0 6V2L2 0L4 2V6M0 4H4', B: 'M0 0H3L4 1V2L3 2.9L4 3.9V5L3 6H0ZM0 2.9H3', C: 'M4 1L3 0H1L0 1V5L1 6H3L4 5', D: 'M0 0H2.6L4 1.4V4.6L2.6 6H0Z', E: 'M4 0H0V6H4M0 3H3', F: 'M4 0H0V6M0 3H3', G: 'M4 1L3 0H1L0 1V5L1 6H3L4 5V3.2H2.4', H: 'M0 0V6M4 0V6M0 3H4', I: 'M1 0H3M2 0V6M1 6H3', J: 'M4 0V5L3 6H1L0 5', K: 'M0 0V6M4 0L0 3.4M1.4 2.3L4 6', L: 'M0 0V6H4', M: 'M0 6V0L2 2.4L4 0V6',
  N: 'M0 6V0L4 6V0', O: 'M1 0H3L4 1V5L3 6H1L0 5V1Z', P: 'M0 6V0H3L4 1V2.4L3 3.4H0', Q: 'M1 0H3L4 1V5L3 6H1L0 5V1ZM2.6 4.4L4.2 6.4', R: 'M0 6V0H3L4 1V2.4L3 3.4H0M2 3.4L4 6', S: 'M4 1L3 0H1L0 1V2L1 2.9H3L4 3.9V5L3 6H1L0 5', T: 'M0 0H4M2 0V6', U: 'M0 0V5L1 6H3L4 5V0', V: 'M0 0L2 6L4 0', W: 'M0 0L.8 6L2 3L3.2 6L4 0', X: 'M0 0L4 6M4 0L0 6', Y: 'M0 0L2 2.6L4 0M2 2.6V6', Z: 'M0 0H4L0 6H4',
  '.': 'M2 5.9V6', ':': 'M2 1.8V1.9M2 4.4V4.5', '/': 'M3.6 0L.4 6', '-': 'M.7 3H3.3', "'": 'M2 0V1.4', b: 'M.5 .9H1.3V0H2.7V.9H3.5V6H.5ZM1.6 4.4H2.4', w: 'M-.3 .9L4.3 .3M-.1 5.5L4.2 5.8M.6 -.1L.4 6.3M3.5 -.2L3.7 6.4', t: 'M2 .8L3.6 1.7L4.1 3.4L3.6 5.1L2 6L.4 5.1L-.1 3.4L.4 1.7ZM2 3.4V1.9M2 3.4L3 4M1.2 -.2H2.8', u: 'M.2 3.8L2 1.4L3.8 3.8M2 1.6V6', d: 'M.2 2.2L2 4.6L3.8 2.2M2 4.4V0', r: 'M.4 5.6L2 3.6L3.6 5.6M.4 3.4L2 1.4L3.6 3.4', h: 'M.8 6H3.2M2 5.4V.4M.9 1.6L2 .3L3.1 1.6'
}, CODES = Object.keys(G);

export class Hud {
  // root: an element over the picture
  constructor(root) {
    const c = () => root.appendChild(document.createElement('canvas')); this.root = root; this.c = c(); this.g = this.c.getContext('2d'); this.h = c(); this.hg = this.h.getContext('2d'); this.h.className = 'horizon'; this.on = true; this.shown = false; this.note = 0; this.key = {}; this.f = {}; this.horizon = NaN; this.tick = 0; this.resize();
  }
  resize() {
    const k = Math.min(devicePixelRatio || 1, 1.5), W = Math.round(innerWidth * k), H = Math.round(innerHeight * k), z = this.z = Math.max(11, Math.round(H * 0.021)); this.c.width = W; this.c.height = H; this.cw = Math.round(z * 1.0); this.ch = Math.round(z * 1.7);
    // the sheet: every character once, a dark stroke under a white one
    const s = this.sheet = document.createElement('canvas'); s.width = this.cw * CODES.length; s.height = this.ch; const g = s.getContext('2d'); g.lineCap = g.lineJoin = 'round'; this.at = {};
    CODES.forEach((ch, i) => { this.at[ch] = i; const p = new Path2D(G[ch]), q = z / 6; g.setTransform(q, 0, 0, q, i * this.cw + (this.cw - 4 * q) / 2, (this.ch - z) / 2); g.strokeStyle = 'rgba(0,0,0,.78)'; g.lineWidth = Math.max(3.8, z * 0.25) / q; g.stroke(p); g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.5, z * 0.125) / q; g.stroke(p); });
    // where each line sits: x, y in cells' pixels, and which way it grows
    const mx = Math.round(W * 0.045), my = Math.round(H * 0.055), R = this.ch * 1.12, F = (id, x, y, align) => { this.f[id] = { x: Math.round(x), y: Math.round(y), align, was: '', x0: 0 }; this.key[id] = NaN; };
    F('win', mx, my, 0); F('run', mx, my + R, 0); F('time', W - mx, my, 2); F('volt', mx, H - my - this.ch - R, 0); F('speed', mx, H - my - this.ch, 0); F('high', W - mx, H - my - this.ch, 2); F('mode', W - mx, H - my - this.ch - R, 2); F('say', W / 2, my, 1); F('sub', W / 2, my + R, 1); F('warn', W / 2, H * 0.3, 1);
    const hw = Math.round(H * 0.5), hh = Math.round(H * 0.34); this.h.width = hw; this.h.height = hh; this.h.style.width = hw / k + 'px'; this.h.style.height = hh / k + 'px'; this.k = k; this.horizon = NaN;
  }
  // a line of characters: only cells that differ from what is there are drawn again
  put(id, s) {
    const f = this.f[id], was = f.was; if (s === was) return; const g = this.g, w = this.cw, h = this.ch, x0 = Math.round(f.x - (f.align === 2 ? s.length * w : f.align === 1 ? s.length * w / 2 : 0));
    const move = x0 !== f.x0; if (move && was) g.clearRect(f.x0, f.y, was.length * w, h); const n = Math.max(s.length, move ? 0 : was.length); for (let i = 0; i < n; i++) { const c = s[i]; if (!move && c === was[i]) continue; if (!move) g.clearRect(x0 + i * w, f.y, w, h); if (c !== undefined && c !== ' ' && this.at[c] !== undefined) g.drawImage(this.sheet, this.at[c] * w, 0, w, h, x0 + i * w, f.y, w, h); }
    f.was = s; f.x0 = x0;
  }
  // a line that shows a number: the text is only made when the number changed
  num(id, v) { if (this.key[id] === v) return false; this.key[id] = v; return true; }
  say(s, sub = '', secs = 1.6) { this.note = secs; this.put('say', s.toUpperCase()); this.put('sub', sub.toUpperCase()); }
  hush() { this.note = 0; this.put('say', ''); this.put('sub', ''); }
  set visible(v) { if (v === this.shown) return; this.shown = v; this.root.style.visibility = v ? 'visible' : 'hidden'; }
  toggle() { this.on = !this.on; if (this.on) this.horizon = NaN; else { for (const id in this.f) if (id !== 'say' && id !== 'sub' && id !== 'warn') this.put(id, ''); this.hg.clearRect(0, 0, this.h.width, this.h.height); } for (const id in this.key) this.key[id] = NaN; return this.on; }

  // f: js/fly/flight.js Flight. gate: what a radio still has to do before it flies ('ready', 'wake', 'low'). fpv: whether the horizon belongs in this picture
  // fight: js/fight/fight.js Fight, or null
  update(dt, f, gate, fpv, fight = null) {
    if (this.note > 0 && (this.note -= dt) <= 0) this.hush(); const q = f.quad, h = f.hang, hold = f.state === 'hang' && h.need >= 0 && f.stateT > 0.4 ? (h.e < -h.tol ? 1 : h.e > h.tol ? 2 : 0) : 0;
    const warn = gate === 'wake' ? 1 : gate === 'low' ? 2 : f.state === 'lost' ? 3 : f.signal > 0.02 ? 4 : hold ? 4 + hold : 0; if (this.num('warn', warn)) this.put('warn', ['', 'THROTTLE UP PAST THE MIDDLE', 'THROTTLE ALL THE WAY DOWN', 'NO SIGNAL', 'SIGNAL LOW   TURN BACK', 'u THROTTLE UP TO THE HOVER', 'd THROTTLE DOWN TO THE HOVER'][warn]);
    if (!this.on) return; const lost = f.state === 'lost', v = q.v, P = f.pose.p;
    this.tick -= dt; if (this.tick <= 0) {                     // the numbers move ten times a second, as in real goggles
      this.tick = 0.1; const V = Math.round(q.vb * 10), s = Math.round(Math.hypot(v[0], v[1], v[2]) * 3.6), up = P[1] - Math.max(f.J.height(P[0], P[2]), f.J.waterY), a = Math.round(Math.max(0, up) * 10), t = Math.floor(f.time), n = f.windows.length;
      if (this.num('volt', V)) this.put('volt', 'b ' + (V / 10).toFixed(1) + 'V'); if (this.num('speed', s)) this.put('speed', s + ' KM/H'); if (this.num('high', a)) this.put('high', 'h ' + (a / 10).toFixed(1) + 'M'); if (this.num('time', t)) this.put('time', 't ' + (t < 600 ? '0' : '') + Math.floor(t / 60) + ':' + (t % 60 < 10 ? '0' : '') + t % 60);
      if (this.num('win', f.found * 1000 + n)) this.put('win', 'w ' + f.found + '/' + n); if (this.num('run', f.streak)) this.put('run', f.streak > 1 ? 'r ' + f.streak : '');
      const m = FLIGHTS.findIndex(x => x.id === f.flight); if (this.num('mode', m)) this.put('mode', FLIGHTS[m].osd);
    }
    // the horizon: thin, broken in the middle, moving with the nose and turning with the craft
    const g = this.hg, W = this.h.width, H = this.h.height; if (!fpv || lost) { if (this.horizon !== -1) { this.horizon = -1; g.clearRect(0, 0, W, H); } return; }
    const o = f.pose.q, fy = -2 * (o[1] * o[2] - o[3] * o[0]), uy = 1 - 2 * (o[0] * o[0] + o[2] * o[2]), ry = 2 * (o[0] * o[1] + o[3] * o[2]), pitch = Math.asin(clamp(fy, -1, 1)), roll = Math.atan2(ry, uy), a = Math.round(roll * 160), b = Math.round(clamp(pitch * 0.85, -0.42, 0.42) * H * 1.0), key = a * 5000 + b; if (key === this.horizon) return; this.horizon = key;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); const u = H / 100, c = W / 2, m = H / 2; g.lineCap = 'butt'; g.beginPath(); g.moveTo(c - 3 * u, m); g.lineTo(c - 1.1 * u, m); g.moveTo(c + 1.1 * u, m); g.lineTo(c + 3 * u, m); g.moveTo(c - 0.35 * u, m); g.lineTo(c + 0.35 * u, m);
    const cs = Math.cos(a / 160), sn = Math.sin(a / 160); for (let i = 0; i < 6; i++) { const x = [-58, -42, -26, 14, 30, 46][i] * u, X = x + 12 * u; g.moveTo(c + x * cs - b * sn, m + x * sn + b * cs); g.lineTo(c + X * cs - b * sn, m + X * sn + b * cs); }
    g.strokeStyle = 'rgba(0,0,0,.62)'; g.lineWidth = Math.max(3.6, u * 1.6); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.6, u * 0.68); g.stroke();
  }
}
