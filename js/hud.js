// Canopy — js/hud.js: the display in the goggles: small white characters with a dark edge, as Betaflight draws them over an FPV picture. The characters are drawn once
// into a sheet (they are strokes, below, so no font is needed), then copied cell by cell, and only where one changed: a frame where nothing changed costs nothing.
// Here are the figures that stand still: battery, speed, height, mode, video signal, the clock, the score, and the calls in the middle. What moves with the world
// (the rival, the way out, the radar, the edge) is js/fight/display.js, which writes with the same characters (Type).
import { FLIGHTS } from './fly/flight.js';
import { EDGE } from './fly/bounds.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// the four colours, and what they mean: white says how things are; amber is you, your target and what you should do; cyan is the rival; red is danger to you, nothing else
export const WHITE = 0, AMBER = 1, CYAN = 2, RED = 3, TONES = ['#ffffff', '#f0a35e', '#40e0ff', '#ff4530'], DARK = 'rgba(0,0,0,.72)';
// strokes on a grid 4 wide and 6 high. Lower case are signs: b battery, w a window, t clock, u up arrow, d down arrow, r run (a streak), h height, m a missile, a the aerial,
// i j k and x y z v: the five bars of the signal in two cells (i j k: how many of the first two stand; x: of the last three none, y z v: one, two, three)
const G = {
  0: 'M1 0H3L4 1V5L3 6H1L0 5V1Z', 1: 'M1 1L2 0V6M.8 6H3.2', 2: 'M0 1L1 0H3L4 1V2.2L0 6H4', 3: 'M0 0H4L2 2.4H3L4 3.4V5L3 6H1L0 5', 4: 'M3 6V0L0 4.2H4', 5: 'M4 0H.2V2.5H3L4 3.5V5L3 6H.2', 6: 'M3.6 0H2L0 2.4V5L1 6H3L4 5V3.6L3 2.6H.3', 7: 'M0 0H4L1.5 6', 8: 'M1 0H3L4 1V2L3 2.9H1L0 2V1ZM1 2.9L0 3.9V5L1 6H3L4 5V3.9L3 2.9', 9: 'M.4 6H2L4 3.6V1L3 0H1L0 1V2.4L1 3.4H3.7',
  A: 'M0 6V2L2 0L4 2V6M0 4H4', B: 'M0 0H3L4 1V2L3 2.9L4 3.9V5L3 6H0ZM0 2.9H3', C: 'M4 1L3 0H1L0 1V5L1 6H3L4 5', D: 'M0 0H2.6L4 1.4V4.6L2.6 6H0Z', E: 'M4 0H0V6H4M0 3H3', F: 'M4 0H0V6M0 3H3', G: 'M4 1L3 0H1L0 1V5L1 6H3L4 5V3.2H2.4', H: 'M0 0V6M4 0V6M0 3H4', I: 'M1 0H3M2 0V6M1 6H3', J: 'M4 0V5L3 6H1L0 5', K: 'M0 0V6M4 0L0 3.4M1.4 2.3L4 6', L: 'M0 0V6H4', M: 'M0 6V0L2 2.4L4 0V6',
  N: 'M0 6V0L4 6V0', O: 'M1 0H3L4 1V5L3 6H1L0 5V1Z', P: 'M0 6V0H3L4 1V2.4L3 3.4H0', Q: 'M1 0H3L4 1V5L3 6H1L0 5V1ZM2.6 4.4L4.2 6.4', R: 'M0 6V0H3L4 1V2.4L3 3.4H0M2 3.4L4 6', S: 'M4 1L3 0H1L0 1V2L1 2.9H3L4 3.9V5L3 6H1L0 5', T: 'M0 0H4M2 0V6', U: 'M0 0V5L1 6H3L4 5V0', V: 'M0 0L2 6L4 0', W: 'M0 0L.8 6L2 3L3.2 6L4 0', X: 'M0 0L4 6M4 0L0 6', Y: 'M0 0L2 2.6L4 0M2 2.6V6', Z: 'M0 0H4L0 6H4',
  '.': 'M2 5.9V6', ',': 'M2 5.6L1.5 6.8', ':': 'M2 1.8V1.9M2 4.4V4.5', '/': 'M3.6 0L.4 6', '-': 'M.7 3H3.3', '+': 'M2 1.3V4.7M.3 3H3.7', '%': 'M3.8 0L.2 6M.3 .3H1.3V1.5H.3ZM2.7 4.5H3.7V5.7H2.7Z', "'": 'M2 0V1.4', b: 'M.5 .9H1.3V0H2.7V.9H3.5V6H.5ZM1.6 4.4H2.4', w: 'M-.3 .9L4.3 .3M-.1 5.5L4.2 5.8M.6 -.1L.4 6.3M3.5 -.2L3.7 6.4', t: 'M2 .8L3.6 1.7L4.1 3.4L3.6 5.1L2 6L.4 5.1L-.1 3.4L.4 1.7ZM2 3.4V1.9M2 3.4L3 4M1.2 -.2H2.8', u: 'M.2 3.8L2 1.4L3.8 3.8M2 1.6V6', d: 'M.2 2.2L2 4.6L3.8 2.2M2 4.4V0', r: 'M.4 5.6L2 3.6L3.6 5.6M.4 3.4L2 1.4L3.6 3.4', h: 'M.8 6H3.2M2 5.4V.4M.9 1.6L2 .3L3.1 1.6',
  m: 'M2 -.2L3 1.4V4.4L4.1 6H-.1L1 4.4V1.4Z', a: 'M2.6 6V2.4M.4 0L2.6 2.6L4.8 0M2.6 0V2.4', i: 'M1 6V5.9M3 6V5.9', j: 'M1 6V4.9M3 6V5.9', k: 'M1 6V4.9M3 6V3.7', x: 'M.3 6V5.9M2.3 6V5.9M4.3 6V5.9', y: 'M.3 6V2.5M2.3 6V5.9M4.3 6V5.9', z: 'M.3 6V2.5M2.3 6V1.2M4.3 6V5.9', v: 'M.3 6V2.5M2.3 6V1.2M4.3 6V0'
}, CODES = Object.keys(G), AT = new Int16Array(128).fill(-1); CODES.forEach((c, i) => { AT[c.charCodeAt(0)] = i; });

// one size of the characters, in the four colours. z: how high a capital is, in the canvas' pixels
export class Type {
  constructor(z) {
    const w = this.w = Math.round(z), h = this.h = Math.round(z * 1.7), c = this.c = document.createElement('canvas'); this.z = z; c.width = w * CODES.length; c.height = h * TONES.length; const g = c.getContext('2d'), q = z / 6; g.lineCap = g.lineJoin = 'round';
    CODES.forEach((ch, i) => { const p = new Path2D(G[ch]); for (let t = 0; t < TONES.length; t++) { g.setTransform(q, 0, 0, q, i * w + (w - 4 * q) / 2, t * h + (h - z) / 2); g.strokeStyle = DARK; g.lineWidth = Math.max(3.8, z * 0.25) / q; g.stroke(p); g.strokeStyle = TONES[t]; g.lineWidth = Math.max(1.5, z * 0.125) / q; g.stroke(p); } });
  }
  // one character into its cell
  cell(g, ch, x, y, tone) { const i = AT[ch]; if (i >= 0) g.drawImage(this.c, i * this.w, tone * this.h, this.w, this.h, x, y, this.w, this.h); }
  // a line of them. x: its left end, or its middle (align 1), or its right end (2); y: its middle. Gives its width
  write(g, s, x, y, tone = WHITE, align = 0) { const n = s.length, w = n * this.w; x = Math.round(x - (align === 2 ? w : align === 1 ? w / 2 : 0)); y = Math.round(y - this.h / 2); for (let i = 0; i < n; i++) this.cell(g, s.charCodeAt(i), x + i * this.w, y, tone); return w; }
}

// how far it is to the edge of the area, from where the quad is now (Flight.left stands still while it hangs or falls). high: the edge is the ceiling
export function edgeOf(f, o) { const B = f.bounds; o.left = B.left(f.pose.p); o.high = B.high; return o; }

const WARN = ['', 'THROTTLE UP PAST THE MIDDLE', 'THROTTLE ALL THE WAY DOWN', 'NO SIGNAL', '', 'u THROTTLE UP TO THE HOVER', 'd THROTTLE DOWN TO THE HOVER', 'LOCKING ON YOU', 'LOCKED ON YOU', 'WEAK SIGNAL  u CLIMB', 'b PACK LOW', 'b PACK NEARLY EMPTY'], WARNT = [WHITE, AMBER, AMBER, RED, RED, AMBER, AMBER, RED, RED, AMBER, AMBER, RED], TRIP = { link: 9, pack: 10, last: 11 };
const BARS = ['ix', 'jx', 'kx', 'ky', 'kz', 'kv'], NEEDS = [-EDGE + 3, 0, 9, 22, 42];      // metres to the edge that each bar needs: the first goes just before the video does
const DASH = [-58, -42, -26, 14, 30, 46];      // where the six pieces of the horizon begin, in hundredths of its canvas
const KEEP = ['say', 'sub', 'warn', 'call', 'tail'], E = { left: 99, high: false };
const REST = 6, FADE = 1.2;      // on the river: seconds the figures stay after they were called, and how long they take to go (style.css: #osd.rest)

export class Hud {
  // root: an element over the picture. js/fight/display.js finds this Hud there (root.hud)
  constructor(root) {
    const c = () => root.appendChild(document.createElement('canvas')); this.root = root; root.hud = this; this.c = c(); this.g = this.c.getContext('2d'); this.h = c(); this.hg = this.h.getContext('2d'); this.h.className = 'horizon'; this.on = true; this.shown = false; this.note = 0; this.key = {}; this.f = {}; this.horizon = NaN; this.tick = 0; this.fight = null; this.lost = ''; this.trip = this.race = null; this.quiet = this.asleep = false; this.rest = 0; this.resize();
  }
  resize() {
    const k = Math.min(devicePixelRatio || 1, 1.5), W = this.W = Math.round(innerWidth * k), H = this.H = Math.round(innerHeight * k), z = Math.max(11, Math.round(H * 0.021)); if (this.k === k && this.c.width === W && this.c.height === H && this.mid) return; this.k = k; this.c.width = W; this.c.height = H;
    // four sizes: small beside marks, the figures, large for what counts, huge for calls
    this.small = new Type(Math.max(10, Math.round(H * 0.0162))); this.mid = new Type(z); this.large = new Type(Math.round(H * 0.033)); this.huge = new Type(Math.round(H * 0.05));
    // where each line sits: x, y in the canvas' pixels, and which way it grows
    const was = this.f, ch = this.mid.h, mx = Math.round(W * 0.045), my = Math.round(H * 0.055), R = ch * 1.12, F = (id, x, y, align, T = this.mid) => { this.f[id] = { T, x: Math.round(x), y: Math.round(y), align, was: '', x0: 0, tone: WHITE }; this.key[id] = NaN; }; this.f = {};
    F('win', mx, my, 0); F('run', mx, my + R, 0); F('sig', W - mx, my, 2); F('time', W - mx, my + R, 2); F('volt', mx, H - my - ch - R, 0); F('speed', mx, H - my - ch, 0); F('high', W - mx, H - my - ch, 2); F('mode', W - mx, H - my - ch - R, 2);
    F('far', W / 2, my, 1, this.large); F('say', W / 2, my, 1); F('sub', W / 2, my + R, 1); F('call', W / 2, H * 0.262, 1, this.huge); F('tail', W / 2, H * 0.262 + this.huge.h * 0.92, 1); F('warn', W / 2, H * 0.385, 1); this.key.score = NaN; this.my = my; if (this.note > 0) for (const id of KEEP) if (was[id]) this.put(id, was[id].was, was[id].tone);
    const hw = Math.round(H * 0.5), hh = Math.round(H * 0.34); this.h.width = hw; this.h.height = hh; this.h.style.width = hw / k + 'px'; this.h.style.height = hh / k + 'px'; this.horizon = NaN;
  }
  // a line of characters: only cells that differ from what is there are drawn again
  put(id, s, tone = WHITE) {
    const f = this.f[id], was = f.was; if (s === was && (tone === f.tone || !s)) return; const g = this.g, T = f.T, w = T.w, h = T.h, x0 = Math.round(f.x - (f.align === 2 ? s.length * w : f.align === 1 ? s.length * w / 2 : 0));
    const move = x0 !== f.x0 || tone !== f.tone; if (move && was) g.clearRect(f.x0, f.y, was.length * w, h); const n = Math.max(s.length, move ? 0 : was.length); for (let i = 0; i < n; i++) { const c = s[i]; if (!move && c === was[i]) continue; if (!move) g.clearRect(x0 + i * w, f.y, w, h); if (c !== undefined) T.cell(g, s.charCodeAt(i), x0 + i * w, f.y, tone); }
    f.was = s; f.x0 = x0; f.tone = tone;
  }
  // a line that shows a number: the text is only made when the number changed
  num(id, v) { if (this.key[id] === v) return false; this.key[id] = v; return true; }
  // a call: at the top in free flight; large, in the middle, in a fight
  say(s, sub = '', secs = 1.6, tone = WHITE) { const big = !!this.fight || !!this.race; this.note = secs; this.put(big ? 'call' : 'say', s.toUpperCase(), tone); this.put(big ? 'tail' : 'sub', sub.toUpperCase()); }
  hush() { this.note = 0; for (const id of KEEP) if (id !== 'warn') this.put(id, ''); }
  // into a fight, or (null) out of it: the figures that belong only to free flight go
  duel(F) { this.hush(); this.fight = F; for (const id of ['win', 'run', 'time']) this.put(id, ''); for (const id in this.key) this.key[id] = NaN; this.score(null); }
  set visible(v) { if (v === this.shown) return; this.shown = v; this.root.style.visibility = v ? 'visible' : 'hidden'; }
  toggle() { this.on = !this.on; if (this.on) this.horizon = NaN; else { this._blank(); this.score(null); } for (const id in this.key) this.key[id] = NaN; if (this.quiet) this.wake(); return this.on; }
  _blank() { for (const id in this.f) if (!KEEP.includes(id)) this.put(id, ''); this.hg.clearRect(0, 0, this.h.width, this.h.height); }
  // up the river (on) the figures leave the picture to itself after a few seconds; notes and warnings still come. Back in the round jungle they stay
  // J: on the journey (js/journey/journey.js) they stay as well: the pack and the link are what it is about
  // X: on the run before the storm (js/run/run.js) too
  river(on, J = null, X = null) { this.trip = J; this.race = X; if (J || X) on = false; this.hush(); this._blank(); for (const id in this.key) this.key[id] = NaN; this.quiet = on; this.wake(); }
  wake() { if (this.asleep) { this.asleep = false; this.horizon = NaN; for (const id in this.key) if (id !== 'warn') this.key[id] = NaN; } this.rest = REST; this.tick = 0; this.root.classList.remove('rest'); }
  get resting() { return this.quiet && this.rest <= 0; }
  _rest(dt) { const was = this.rest; this.rest -= dt; if (this.rest > 0) return; if (was > 0) this.root.classList.add('rest'); if (this.rest <= -FADE || this.note > 0) { this.asleep = true; this._blank(); this.root.classList.remove('rest'); } }      // faded: they are wiped, and the sheet is there again for a note

  // the journey: what the pack still gives and how far the camps are, ahead (u) and behind (d); the link, and the next mast
  _trip(J, lost) {
    const km = v => (v < 9.95 ? v.toFixed(1) : String(Math.round(v))) + ' KM', pc = Math.round(J.soc * 100), r = Math.round(J.range * 10), tone = J.soc < 0.1 ? RED : J.soc < 0.25 ? AMBER : WHITE; if (J.free) this.put('volt', ''); else if (this.num('volt', pc * 1000 + r)) this.put('volt', 'b ' + pc + '%  ' + km(J.range), tone);
    const up = J.up ? Math.round(J.up * 10) : -1, dn = Math.round(J.down * 10), m = J.mast.m; if (J.free) { if (this.num('win', dn)) this.put('win', km(-J.f.quad.p[2] / 1000)); if (this.num('sig', 0)) this.put('sig', 'akv'); if (this.num('time', 0)) { this.put('time', ''); this.put('run', ''); } return; }
    if (this.num('win', up)) this.put('win', J.up ? 'u CAMP ' + km(J.up) : '', J.range < J.up ? AMBER : WHITE); if (this.num('run', dn)) this.put('run', 'd CAMP ' + km(J.down)); let n = 0; const db = lost ? -99 : J.db; for (const v of [1, 4, 8, 13, 18]) if (db > v) n++; const d = Math.max(0, Math.round(lost ? 0 : J.db)); if (this.num('sig', n * 100 + d)) this.put('sig', d + ' DB a' + BARS[n], n < 2 ? RED : n < 3 ? AMBER : WHITE);
    const far = Math.round(J.mast.d / 10); if (this.num('time', m * 1000 + far)) this.put('time', m < 0 ? '' : (J.camp(m) ? 'CAMP ' + m / J.stage : 'MAST ' + m) + '  ' + far * 10 + 'M'); }

  // the run: how far you are, the best so far, and how far ahead of you or behind it the ghost flies. The storm itself is drawn by js/fight/display.js
  _race(X, f) {
    const m = Math.floor(X.dist), b = X.best ? Math.floor(X.best.dist) : 0, a = X.ahead === null ? 9999 : Math.round(X.ahead), t = Math.floor(X.t); if (this.num('far', m)) this.put('far', m + ' M', X.beaten ? AMBER : WHITE); if (this.num('win', b)) this.put('win', b ? 'BEST ' + b + ' M' : '');
    if (this.num('run', a)) this.put('run', a === 9999 ? '' : a === 0 ? 'GHOST LEVEL' : `GHOST ${Math.abs(a)} M ${a > 0 ? 'AHEAD' : 'BEHIND'}`, a > 0 && a < 9999 ? CYAN : WHITE); if (this.num('sig', t)) this.put('sig', 't ' + Math.floor(t / 60) + ':' + (t % 60 < 10 ? '0' : '') + t % 60); if (this.num('time', X.row)) this.put('time', X.row > 1 ? 'r ' + X.row : '');
  }

  // the score, at the top: yours amber, its cyan, and beside each as many marks as it takes to win
  score(F) {
    const g = this.g, T = this.mid, y = this.my + T.h / 2, c = this.W / 2, a = T.z * 0.6, w = T.w * 3.4 + a * 11, h = T.h / 2; g.clearRect(c - w, y - h, w * 2, h * 2); if (!F) return;
    T.write(g, ':', c, y, WHITE, 1); T.write(g, String(F.me.score), c - T.w * 0.75, y, AMBER, 2); T.write(g, String(F.foe.score), c + T.w * 0.75, y, CYAN);
    for (let s = -1; s < 2; s += 2) for (let pass = 0; pass < 3; pass++) {      // the marks: a dark edge under all, then the ones still open, then the ones won
      const n = s < 0 ? F.me.score : F.foe.score, from = T.w * (n > 9 ? 3.4 : 2.4); g.beginPath(); for (let i = pass === 2 ? 0 : pass === 1 ? n : 0; i < (pass === 2 ? Math.min(n, F.goal) : F.goal); i++) { const x = c + s * (from + i * a); g.moveTo(x, y - T.z * 0.32); g.lineTo(x, y + T.z * 0.32); }
      g.lineCap = 'butt'; g.lineWidth = Math.max(1.5, T.z * [0.32, 0.09, 0.2][pass]); g.strokeStyle = pass === 0 ? 'rgba(0,0,0,.5)' : pass === 1 ? 'rgba(255,255,255,.8)' : TONES[s < 0 ? AMBER : CYAN]; g.stroke();
    }
  }

  // f: js/fly/flight.js Flight. gate: what a radio still has to do before it flies ('ready', 'wake', 'low'). fpv: whether the horizon belongs in this picture
  // F: js/fight/fight.js Fight, or null
  update(dt, f, gate, fpv, F = null) {
    if (F !== this.fight) this.duel(F); if (this.note > 0 && (this.note -= dt) <= 0) this.hush(); const q = f.quad, h = f.hang, hold = f.state === 'hang' && h.need >= 0 && f.stateT > 0.4 ? (h.e < -h.tol ? 1 : h.e > h.tol ? 2 : 0) : 0;
    const foe = F && F.live && !F.me.out && !F.me.threat && f.state === 'fly' ? F.foe : null, warn = gate === 'wake' ? 1 : gate === 'low' ? 2 : f.state === 'lost' ? 3 : hold ? 4 + hold : foe && foe.locked ? 8 : foe && foe.lock > 0.25 ? 7 : this.trip && f.state === 'fly' ? TRIP[this.trip.warn] || 0 : 0; if (this.num('warn', warn)) this.put('warn', WARN[warn], WARNT[warn]);
    // put back after the video was lost: say why
    if (f.state === 'lost') this.lost = f.why; else if (this.lost) { if (this.lost === 'range') { if (this.trip) this.say('PICTURE LOST', 'BACK TO WHERE IT WAS CLEAN', 2.4, RED); else this.say('OUT OF RANGE', 'BACK INSIDE THE AREA', 2.4, RED); } this.lost = ''; }
    if (this.quiet && !this.asleep) this._rest(dt); if (!this.on || this.asleep) return; const lost = f.state === 'lost', v = q.v, P = f.pose.p;
    this.tick -= dt; if (this.tick <= 0) {                     // the numbers move ten times a second, as in real goggles
      this.tick = 0.1; const V = Math.round(q.vb * 10), s = Math.round(Math.hypot(v[0], v[1], v[2]) * 3.6), up = P[1] - Math.max(f.J.height(P[0], P[2]), f.J.waterY), a = Math.round(Math.max(0, up) * 10);
      if (this.race) this._race(this.race, f); if (this.trip) this._trip(this.trip, lost); else if (this.num('volt', V)) this.put('volt', 'b ' + (V / 10).toFixed(1) + 'V'); if (this.num('speed', s)) this.put('speed', s + ' KM/H'); if (this.num('high', a)) this.put('high', 'h ' + (a / 10).toFixed(1) + 'M');
      const m = FLIGHTS.findIndex(x => x.id === f.flight), t = Math.floor(f.time); if (this.num('mode', m)) this.put('mode', FLIGHTS[m].osd); if (!F && !this.trip && !this.race && this.num('time', t)) this.put('time', 't ' + (t < 600 ? '0' : '') + Math.floor(t / 60) + ':' + (t % 60 < 10 ? '0' : '') + t % 60);
      if (this.quiet) { const k = Math.max(0, Math.floor(-P[2] / 100)); if (this.num('sig', k)) this.put('sig', (k / 10).toFixed(1) + ' KM'); }      // how far up the river: there is no signal to lose
      else if (!this.trip && !this.race) { let n = 0; const left = lost ? -99 : edgeOf(f, E).left; for (const m of NEEDS) if (left > m) n++; if (this.num('sig', n)) this.put('sig', 'a' + BARS[n], n < 2 ? RED : n < 3 ? AMBER : WHITE); }
      if (F) { if (this.num('score', F.me.score * 1e4 + F.foe.score * 100 + F.goal)) this.score(F); }
      else if (!this.quiet && !this.trip && !this.race) { const n = f.windows.length; if (this.num('win', f.found * 1000 + n)) this.put('win', 'w ' + f.found + '/' + n); if (this.num('run', f.streak)) this.put('run', f.streak > 1 ? 'r ' + f.streak : ''); }
    }
    // the horizon: thin, broken in the middle, moving with the nose and turning with the craft
    const g = this.hg, W = this.h.width, H = this.h.height; if (!fpv || lost) { if (this.horizon !== -1) { this.horizon = -1; g.clearRect(0, 0, W, H); } return; }
    const o = f.pose.q, fy = -2 * (o[1] * o[2] - o[3] * o[0]), uy = 1 - 2 * (o[0] * o[0] + o[2] * o[2]), ry = 2 * (o[0] * o[1] + o[3] * o[2]), pitch = Math.asin(clamp(fy, -1, 1)), roll = Math.atan2(ry, uy), a = Math.round(roll * 160), b = Math.round(clamp(pitch * 0.85, -0.42, 0.42) * H * 1.0), key = a * 5000 + b; if (key === this.horizon) return; this.horizon = key;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); const u = H / 100, c = W / 2, m = H / 2; g.lineCap = 'butt'; g.beginPath(); g.moveTo(c - 3 * u, m); g.lineTo(c - 1.1 * u, m); g.moveTo(c + 1.1 * u, m); g.lineTo(c + 3 * u, m); g.moveTo(c - 0.35 * u, m); g.lineTo(c + 0.35 * u, m);
    const cs = Math.cos(a / 160), sn = Math.sin(a / 160); for (let i = 0; i < 6; i++) { const x = DASH[i] * u, X = x + 12 * u; g.moveTo(c + x * cs - b * sn, m + x * sn + b * cs); g.lineTo(c + X * cs - b * sn, m + X * sn + b * cs); }
    g.strokeStyle = 'rgba(0,0,0,.62)'; g.lineWidth = Math.max(3.6, u * 1.6); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.6, u * 0.68); g.stroke();
  }
}
