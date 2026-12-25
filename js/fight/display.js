// Canopy — js/fight/display.js: what moves with the world in the goggles: in a fight where the guns point, the rival, the lock, a missile coming at you and the window that shakes
// it off, what is broken; and always the radar and the edge of the area. The figures that stand still, and the calls in the middle, are js/hud.js (root.hud), which also has the characters.
//
// Three canvases: `world` covers the picture and is only wiped where the last marks were; `low` holds the radar with your quad to its left and the missiles to its right; `rim` shows the edge.
// Sizes are in lines of a 1080 line picture (u of the canvas' own pixels each), so it looks the same on the laptop and on the television.
import { PLAY } from '../const.js';
import { EDGE } from '../fly/bounds.js';
import { RULES } from './fight.js';
import { WHITE, AMBER, CYAN, RED, TONES, DARK, edgeOf } from '../hud.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI)), PI = Math.PI;

export const RADAR = { range: 45, r: 84, windows: 36 };      // metres from the middle to the rim, its size, and how near a window must be to be on it
export const RIM = { calm: 25, near: 10 };                   // metres to the edge of the area: from here on it is shown, and from here on it calls
const SIGHT = { at: 40, open: 10, heat: 15, tick: 12 };       // metres ahead that the guns' mark is drawn for; its gap, how much heat opens it, how long its strokes are
const BOX = { least: 23, room: 1.35 };                       // the rival's brackets: half their size at least, and how much wider than the machine
// where marks for things outside the picture go: a rounded frame (middle x, y; half width; up; down, in parts of the picture; how square). The missile's is further in: it matters more
const FRAME = { x: 0.5, y: 0.47, w: 0.455, up: 0.36, dn: 0.3, n: 4 }, INNER = { x: 0.5, y: 0.47, w: 0.25, up: 0.26, dn: 0.272, n: 2.4 };
const METRES = Array.from({ length: 200 }, (_, i) => i + 'M'), TENTHS = Array.from({ length: 200 }, (_, i) => (i / 10).toFixed(1)), PIPS = ['', 'm', 'mm', 'mmm', 'mmmm', 'mmmmm'];      // made once: no new text every frame
const GOT = { missile: '+ MISSILE', hull: '+ HULL', cool: 'GUNS COOL', prop: 'PROPELLER MENDED', video: 'VIDEO MENDED', battery: 'BATTERY MENDED', gun: 'GUN MENDED' };
const DOWN = { gun: '', missile: 'BY A MISSILE', prop: 'A PROPELLER IS GONE', crash: 'IT COUNTS AS A HIT' }, WHY = { hit: ['CRASHED', ''], down: ['CRASHED', ''], water: ['IN THE WATER', ''], range: ['OUT OF RANGE', 'BACK INSIDE THE AREA'] };
const P = { x: 0, y: 0, z: 0 }, Q = { x: 0, y: 0, z: 0 }, V = [0, 0, 0], T = [0, 0, 0], S = { x: 0, y: 0, dx: 0, dy: 0 }, E = { left: 99, high: false }, FOE = 0, EXIT = 1, HIT = 2, THREAT = 3;

export class Display {
  // root: the element over the picture, with the Hud in it. stage: js/render/stage.js, for where things are in the picture
  constructor(root, stage) {
    this.root = root; this.hud = root.hud; this.stage = stage; const c = () => { const c = root.appendChild(document.createElement('canvas')), g = c.getContext('2d'); g.lineJoin = 'round'; c.style.visibility = 'hidden'; return { c, g, on: false }; };
    this.world = c(); this.low = c(); this.rim = c(); this.dial = document.createElement('canvas'); this.t = 0; this.F = null; this.boxes = new Float32Array(4 * 48); this.n = 0; this.turn = new Float32Array(4); this.seen = [false, false, false, false]; this.yaw = 0; this.had = new Float32Array(11); this.now = new Float32Array(11); this.msg = null; this.hitT = this.markT = this.flashT = 0; this.part = -1; this.lag = 100; this.shot = null; this.cover = this.faint = false; this.from = [0, 0, 0]; this.resize();
  }
  resize() {
    this.hud.resize(); const k = this.hud.k, W = this.W = this.hud.W, H = this.H = this.hud.H, u = this.u = H / 1080, put = (l, x, y, w, h) => { l.w = l.c.width = Math.round(w); l.h = l.c.height = Math.round(h); Object.assign(l.c.style, { left: Math.round(x) / k + 'px', top: Math.round(y) / k + 'px', width: l.w / k + 'px', height: l.h / k + 'px' }); l.g.lineJoin = 'round'; };
    this.n = 0; put(this.world, 0, 0, W, H); const w = 640 * u, h = (RADAR.r * 2 + 24) * u; put(this.low, (W - w) / 2, H * 0.972 - h, w, h); put(this.rim, W / 2 - 260 * u, H * 0.133, 520 * u, 153 * u); this.had.fill(NaN); this.rimKey = NaN; this.paintDial();
  }
  begin(F) { this.F = F; this.hud.duel(F); this.name = F.rival.name.toUpperCase(); this.msg = null; this.hitT = this.markT = this.flashT = 0; this.lag = 100; this.had.fill(NaN); this.seen.fill(false); }
  end() { this.F = null; this.msg = null; this.hud.duel(null); this.low.g.clearRect(0, 0, this.low.w, this.low.h); }

  // ---- what happened, in a word or two. Kept until the next picture: a crash wipes the calls after it has been told (js/game.js)
  tell(s, sub = '', secs = 1.5, tone = WHITE) { this.msg = this.box ||= { s: '', sub: '', secs: 0, tone: 0 }; this.msg.s = s; this.msg.sub = sub; this.msg.secs = secs; this.msg.tone = tone; }
  event(e) {
    const F = this.F; if (!F) return; const me = e.who === F.me;
    switch (e.is) {
      case 'count': this.tell(String(e.n), e.n === 3 ? this.name + '   FIRST TO ' + F.goal : '', 1.1); break;
      case 'go': this.tell('FIGHT', '', 0.9, AMBER); break;
      case 'hurt': if (me) { this.hitT = 0.5; for (let i = 0; i < 3; i++) this.from[i] = e.by.p[i]; this.flashT = 0.6; this.part = e.part === 'prop' ? F.me.hurtProp : e.part === 'video' ? 4 : e.part === 'battery' ? 5 : e.part === 'gun' ? 6 : -1; } else this.markT = 0.14; break;
      case 'launch': if (!me) this.tell('MISSILE', (this.taught = (this.taught || 0) + 1) < 4 ? 'SHAKE IT OFF IN A WINDOW' : '', 0.9, RED); break;      // short: the way out is behind these words
      case 'shaken': if (me) this.tell('SHAKEN', '', 1.6, AMBER); else this.tell('', 'IT SHOOK YOUR MISSILE OFF', 1.5); this.shookT = F.t; break;
      case 'boom': if (e.why === 'window' || F.state === 'over') break; if (me) { if (e.why !== 'hit' && !e.m.rocket) this.tell('', e.why === 'wood' ? 'YOUR MISSILE HIT A TREE' : 'YOUR MISSILE RAN OUT', 1.3); } else if (e.why !== 'hit' && !F.me.out) this.tell('CLEAR', e.why === 'wood' ? 'IT HIT A TREE' : 'IT RAN OUT', 1.4); break;
      case 'supply': if (me && e.got.length) { const s = e.got.length > 2 ? e.got.filter(x => x !== 'cool') : e.got, sub = s.slice(0, 2).map(x => GOT[x]).join('   '); if (this.shookT === F.t) this.tell('SHAKEN', sub, 1.8, AMBER); else this.tell('', sub, 1.5); } break;
      case 'crash': if (me) { const w = WHY[e.why] || WHY.hit; this.tell(w[0], w[1], 1.8); } else this.tell('', 'IT CRASHED BY ITSELF. NO POINT', 1.6); break;
      case 'down': if (me) this.tell('SHOT DOWN', DOWN[e.how] || '', 2.2, RED); else this.tell('YOU GOT IT', e.how === 'crash' ? 'IT CRASHED UNDER YOUR FIRE' : e.how === 'prop' ? 'A PROPELLER CAME OFF' : e.how === 'missile' ? 'WITH A MISSILE' : '', 2, AMBER); break;
      case 'over': this.tell(e.who === F.me ? 'YOU WON' : 'YOU LOST', '', 9, e.who === F.me ? AMBER : CYAN); break;
    }
  }

  // ---- each picture
  // fight: null in free flight. fpv: whether the picture comes from the camera on the quad
  // J: the journey (js/journey/journey.js), or null. O: the stage's origin. X: the run before the storm (js/run/run.js), or null
  update(dt, F, f, fpv, J = null, O = null, X = null) {
    const m = this.msg, on = this.hud.on; this.t += dt; if (m) { this.msg = null; this.hud.say(m.s, m.sub, m.secs, m.tone); } if (this.hitT > 0) this.hitT -= dt; if (this.markT > 0) this.markT -= dt; if (this.flashT > 0) this.flashT -= dt;
    const e = this.stage.camera.matrixWorld.elements; if (e[5] > 0.15) this.yaw = Math.atan2(e[8], e[10]);      // the radar turns with the picture, and waits while that is upside down
    this.cover = false; this.wipe(); this.show(this.world, !!F || !!J || !!X); if (F) this.marks(dt, F, f, fpv, on); else if (J && on) this.trip(dt, J, f, O); else if (X && on) this.race(dt, X, f, O);
    this.show(this.low, on && f.state !== 'lost' && !this.hud.quiet && !J && !X); if (this.low.on) { this.radar(F, f); if (F) this.state(F); } this.edge(f); if (this.cover !== this.faint) { this.faint = this.cover; this.low.c.style.opacity = this.cover ? 0.3 : 1; }
  }
  // a mark over the instruments at the bottom: they step back so that it can be read
  over(x, y) { if (y > this.H * 0.972 - this.low.h - 20 * this.u && Math.abs(x - this.W / 2) < this.low.w / 2) this.cover = true; }
  show(l, on) { if (l.on === on) return; l.on = on; l.c.style.visibility = on ? 'inherit' : 'hidden'; }

  // ---- drawing: every stroke has a dark edge, so it can be read before mist and before bark
  wipe() { const g = this.world.g, b = this.boxes; for (let i = 0; i < this.n; i++) g.clearRect(b[i * 4], b[i * 4 + 1], b[i * 4 + 2], b[i * 4 + 3]); this.n = 0; }
  // this part of the world canvas is about to be drawn on
  box(x0, y0, x1, y1) { const b = this.boxes; if (x1 < 0 || y1 < 0 || x0 > this.W || y0 > this.H) return; const i = Math.min(this.n++, 47) * 4; if (this.n > 48) { this.n = 48; x0 = y0 = 0; x1 = this.W; y1 = this.H; } x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); b[i] = x0; b[i + 1] = y0; b[i + 2] = Math.min(this.W, Math.ceil(x1)) - x0; b[i + 3] = Math.min(this.H, Math.ceil(y1)) - y0; }
  ink(g, tone, w, a = 1) { const l = Math.max(1.5, w * this.u); g.globalAlpha = a; g.lineWidth = l + Math.max(2.2, 3 * this.u); g.strokeStyle = DARK; g.stroke(); g.lineWidth = l; g.strokeStyle = TONES[tone]; g.stroke(); g.globalAlpha = 1; }
  fill(g, tone, a = 1) { g.globalAlpha = a; g.lineWidth = Math.max(2.4, 4 * this.u); g.strokeStyle = DARK; g.stroke(); g.fillStyle = TONES[tone]; g.fill(); g.globalAlpha = 1; }
  text(type, s, x, y, tone, align = 1, a = 1) { const w = s.length * type.w, l = align === 2 ? x - w : align === 1 ? x - w / 2 : x, g = this.world.g; this.box(l - 1, y - type.h / 2 - 1, l + w + 1, y + type.h / 2 + 1); g.globalAlpha = a; type.write(g, s, x, y, tone, align); g.globalAlpha = 1; }

  // where a point of the world is in the picture, in the canvas' pixels
  at(p, o) { this.stage.project(p, o); o.x *= this.W; o.y *= this.H; return o; }
  inside(i, o) { const m = this.seen[i] ? 0.02 : 0.05; return this.seen[i] = o.z > 0.3 && o.x > this.W * m && o.x < this.W * (1 - m) && o.y > this.H * m && o.y < this.H * (1 - m); }
  // a point as the camera has it: right, up, back
  eye(p) { const e = this.stage.camera.matrixWorldInverse.elements; V[0] = e[0] * p[0] + e[4] * p[1] + e[8] * p[2] + e[12]; V[1] = e[1] * p[0] + e[5] * p[1] + e[9] * p[2] + e[13]; V[2] = e[2] * p[0] + e[6] * p[1] + e[10] * p[2] + e[14]; return V; }
  // which way to turn for something that is out of the picture, as an angle on it (0 up, clockwise): beside you is the side, behind you is down, as on the radar. It glides, so it never flickers
  bearing(i, p, dt, flat = false) { this.eye(p); const a = flat ? Math.atan2(V[0], -V[2]) : Math.atan2(V[0], V[1] - Math.max(0, V[2])), was = this.turn[i]; return this.turn[i] = this.seen[i] ? a : was + wrap(a - was) * (1 - Math.exp(-dt * 16)); }
  // the point of a frame in that direction, into S: x, y and the way out dx, dy
  on(R, a) { const dx = S.dx = Math.sin(a), dy = S.dy = -Math.cos(a), h = dy < 0 ? R.up : R.dn, k = 1 / Math.pow(Math.pow(Math.abs(dx) / (R.w * this.W), R.n) + Math.pow(Math.abs(dy) / (h * this.H), R.n), 1 / R.n); S.x = R.x * this.W + dx * k; S.y = R.y * this.H + dy * k; return S; }
  // an arrowhead at S pointing out, s half its size
  head(s, tone, a = 1) { const g = this.world.g, { x, y, dx, dy } = S; s *= this.u; g.beginPath(); g.moveTo(x + dx * s, y + dy * s); g.lineTo(x - dx * s * 0.7 - dy * s * 0.86, y - dy * s * 0.7 + dx * s * 0.86); g.lineTo(x - dx * s * 0.25, y - dy * s * 0.25); g.lineTo(x - dx * s * 0.7 + dy * s * 0.86, y - dy * s * 0.7 - dx * s * 0.86); g.closePath(); this.box(x - s * 1.5, y - s * 1.5, x + s * 1.5, y + s * 1.5); this.fill(g, tone, a); }
  // text beside such an arrowhead, on its inner side
  beside(type, s, off, tone, a = 1) { const w = s.length * type.w / 2, d = off * this.u + Math.abs(S.dx) * w + Math.abs(S.dy) * type.z * 0.55; this.text(type, s, S.x - S.dx * d, S.y - S.dy * d, tone, 1, a); }
  // a piece of a frame, half radians to either side of the direction a
  bow(R, a, half, tone, w, al) { const g = this.world.g; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; g.beginPath(); for (let i = 0; i <= 18; i++) { this.on(R, a + (i / 9 - 1) * half); if (i) g.lineTo(S.x, S.y); else g.moveTo(S.x, S.y); x0 = Math.min(x0, S.x); y0 = Math.min(y0, S.y); x1 = Math.max(x1, S.x); y1 = Math.max(y1, S.y); } const m = (w + 6) * this.u; this.box(x0 - m, y0 - m, x1 + m, y1 + m); g.lineCap = 'butt'; this.ink(g, tone, w, al); }

  // ---- the marks of the journey: the lamp that waits, with a ring that closes while the link is made; over a camp's deck the same while the pack is changed
  trip(dt, J, f, O) {
    const g = this.world.g, u = this.u, H = this.hud, p = f.pose.p; if (J.free || f.state !== 'fly' && f.state !== 'hang') { this.seen[FOE] = false; return; } let c = null, k = 0, say = '', r = 24 * u, near = 60; const deck = J.wants();
    if (deck) { c = deck.pad.p; k = J.swap / J.tune.swap; say = J.pad ? '' : 'LAND FOR A FRESH PACK'; near = 40; } else if (J.mast.p) { c = J.mast.p; k = J.making; } if (!c) { this.seen[FOE] = false; return; } const d = Math.hypot(c[0] - p[0], c[1] - p[1], c[2] - p[2]); if (d > 150) { this.seen[FOE] = false; return; }
    T[0] = c[0] - O[0]; T[1] = c[1]; T[2] = c[2] - O[1]; this.at(T, P); const s = METRES[clamp(Math.round(d), 0, 199)]; if (!this.inside(FOE, P)) { const b = this.bearing(FOE, T, dt); if (d > near) return; this.on(FRAME, b); this.head(24, AMBER); this.beside(H.mid, k > 0 ? deck ? 'PACK' : 'LINK' : s, 27, AMBER); return; } this.bearing(FOE, T, dt);
    r = clamp(this.H * 0.32 / Math.max(1, P.z), 17 * u, 70 * u); const x = P.x, y = P.y, a = clamp((150 - d) / 40, 0, 1); this.box(x - r - 8 * u, y - r - 8 * u, x + r + 8 * u, y + r + 8 * u); g.lineCap = 'butt'; g.beginPath(); for (let i = 0; i < 4; i++) { const q = PI / 4 + i * PI / 2; g.moveTo(x + Math.cos(q - 0.35) * r, y + Math.sin(q - 0.35) * r); g.arc(x, y, r, q - 0.35, q + 0.35); } this.ink(g, k > 0 ? AMBER : WHITE, 2, a * (k > 0 ? 0.6 : 0.85));
    if (k > 0) { g.beginPath(); g.arc(x, y, r, -PI / 2, -PI / 2 + 2 * PI * Math.min(1, k)); this.ink(g, AMBER, 5); } this.text(H.small, k > 0 ? deck ? 'PACK' : 'LINK' : s, x, y + r + 16 * u, k > 0 ? AMBER : WHITE, 1, a); if (say) this.text(H.small, say, x, y - r - 16 * u, AMBER);
  }

  // ---- the marks of the run: the gap that is due and, faint, the one after it; and under the distance how much air there is between you and the storm
  race(dt, X, f, O) {
    const g = this.world.g, u = this.u, H = this.hud, p = f.pose.p, up = f.state === 'fly' || f.state === 'hang'; if (up && !X.over) for (const w of [X.after, X.next]) { if (!w) continue; const c = w.c, d = Math.hypot(c[0] - p[0], c[1] - p[1], c[2] - p[2]), now = w === X.next; if (d > 75) continue;
      T[0] = c[0] - O[0]; T[1] = c[1]; T[2] = c[2] - O[1]; this.at(T, P); if (now) { const b = this.bearing(EXIT, T, dt); if (!this.inside(EXIT, P)) { if (d > 2.5) { this.on(FRAME, b); this.head(26, AMBER); } continue; } } else if (P.z < 1) continue;
      if (this.hoop(w, O)) { g.lineCap = 'butt'; this.ink(g, now ? AMBER : WHITE, now ? 3 : 1.5, (now ? 0.9 : 0.35) * clamp((75 - d) / 25, 0, 1) * clamp((d - 1) / 4, 0.25, 1)); } }
    const w = 150 * u, x = this.W / 2, y = H.my + H.large.h + 9 * u, h = 5 * u, k = clamp(X.lead / X.tune.most, 0, 1), near = X.lead < X.tune.near, tone = near ? RED : X.lead < 32 ? AMBER : WHITE, dim = near && this.t % 0.4 < 0.14 ? 0.45 : 1; this.box(x - w - 6 * u, y - h, x + w + 6 * u, y + h); g.lineCap = 'butt'; g.globalAlpha = 0.75; g.beginPath(); g.moveTo(x - w - 2 * u, y); g.lineTo(x + w + 2 * u, y); g.strokeStyle = DARK; g.lineWidth = h + 3 * u; g.stroke(); g.globalAlpha = dim; g.beginPath(); g.moveTo(x - w * k, y); g.lineTo(x + w * k, y); g.strokeStyle = TONES[tone]; g.lineWidth = h; g.stroke(); g.globalAlpha = 1;
    this.text(H.mid, 'STORM ' + METRES[clamp(Math.round(X.lead), 0, 199)] + ' BEHIND', x, y + h + H.mid.h * 0.62, tone, 1, dim);
  }

  // the opening of a gap as it stands there, as a path to be drawn. False: it is not before you
  hoop(w, O) {
    const g = this.world.g, c = w.c; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, pen = false, any = false; g.beginPath(); for (let i = 0; i <= 44; i++) { const a = i / 44 * 2 * PI, i1 = Math.cos(a) * w.hw, i2 = Math.sin(a) * w.hh; for (let k = 0; k < 3; k++) T[k] = c[k] + w.r[k] * i1 + w.u[k] * i2; if (O) { T[0] -= O[0]; T[2] -= O[1]; } this.at(T, Q); if (Q.z < 0.25) { pen = false; continue; } if (pen) g.lineTo(Q.x, Q.y); else g.moveTo(Q.x, Q.y); pen = any = true; x0 = Math.min(x0, Q.x); y0 = Math.min(y0, Q.y); x1 = Math.max(x1, Q.x); y1 = Math.max(y1, Q.y); }
    if (!any) return false; const e = 8 * this.u; this.box(x0 - e, y0 - e, x1 + e, y1 + e); this.brow = y0; return true;
  }

  // ---- the marks of a fight, the least important first
  marks(dt, F, f, fpv, on) {
    const me = F.me, foe = F.foe, m = me.threat, up = f.state === 'fly' || f.state === 'hang', live = up && !me.out && F.state !== 'over'; if (!live) { this.seen.fill(false); return; }
    if (m) { this.at(m.p, P); this.inside(THREAT, P); this.bearing(THREAT, m.p, m === this.shot ? dt : 9); } else this.seen[THREAT] = false; this.shot = m;      // a new one: its arrow does not glide in from the last one's place
    if (me.exit && (on || m)) this.exit(dt, me, m); if (on) { this.rival(dt, F, me, foe, fpv); this.sight(F, me); } if (this.hitT > 0) this.bow(INNER, this.bearing(HIT, this.from, 1, true), 0.5, RED, 9, clamp(this.hitT * 3, 0, 1)); if (m) this.threat(m);
  }

  // where the guns point: three strokes round a point, further apart as they heat up. On target it closes to a ring and turns amber. Shut: crossed out, and the arc under it runs down
  sight(F, me) {
    const g = this.world.g, u = this.u, p = me.flight.pose.p; for (let i = 0; i < 3; i++) T[i] = p[i] + me.gun[i] * SIGHT.at; this.at(T, P); if (P.z < 1 || P.x < 0 || P.x > this.W || P.y < 0 || P.y > this.H) return;
    const x = P.x, y = P.y, jam = me.jam > 0, on = me.track && !jam, tone = on || jam ? AMBER : WHITE, r = (SIGHT.open + SIGHT.heat * me.heat) * u, t = SIGHT.tick * u, b = 54 * u; this.box(x - b, y - b, x + b, y + b); this.over(x, y); g.lineCap = 'butt'; g.beginPath();
    if (jam) { const s = 9 * u; g.moveTo(x - s, y - s); g.lineTo(x + s, y + s); g.moveTo(x + s, y - s); g.lineTo(x - s, y + s); this.ink(g, AMBER, 3.4); }
    else { g.moveTo(x - r - t, y); g.lineTo(x - r, y); g.moveTo(x + r, y); g.lineTo(x + r + t, y); g.moveTo(x, y + r); g.lineTo(x, y + r + t); if (on) { g.moveTo(x + r, y); g.arc(x, y, r, 0, 2 * PI); } g.moveTo(x - 1.6 * u, y); g.lineTo(x + 1.6 * u, y); this.ink(g, tone, on ? 3.2 : 2.8); }
    if (me.heat > 0.06) { const a = r + t + 7 * u, full = 0.85; g.beginPath(); g.arc(x, y, a, PI / 2 - full, PI / 2 + full); this.ink(g, WHITE, 1.4, 0.4); g.beginPath(); g.arc(x, y, a, PI / 2 + full, PI / 2 + full - 2 * full * me.heat, true); this.ink(g, AMBER, me.heat > 0.7 ? 5 : 3.4); if (jam) this.text(this.hud.small, 'HOT', x, y + a + 17 * u, AMBER); }
    // you aim yourself: put the sight on this mark, where the rival will be when a round gets there
    if (!F.autolock && me.sees && me.lead && me.dist < RULES.gun.range + 8 && me.dist > 3 && !F.foe.out) { for (let i = 0; i < 3; i++) T[i] = p[i] + me.lead[i] * me.dist; this.at(T, Q); if (Q.z > 1) { const s = 8 * u; g.beginPath(); g.moveTo(Q.x, Q.y - s); g.lineTo(Q.x + s, Q.y); g.lineTo(Q.x, Q.y + s); g.lineTo(Q.x - s, Q.y); g.closePath(); this.box(Q.x - s * 2, Q.y - s * 2, Q.x + s * 2, Q.y + s * 2); this.ink(g, on ? AMBER : CYAN, 2.2); } }
  }

  // the rival: corners round it, under them its hull and how far it is; or an arrow at the edge of the picture. Behind wood it is dim. Red while it has you locked
  rival(dt, F, me, foe, fpv) {
    const st = foe.flight.state; if (foe.out || st === 'lost' || st === 'tumble') { this.seen[FOE] = false; this.lag = 100; return; } const g = this.world.g, u = this.u, p = foe.flight.pose.p, H = this.hud, C = this.stage.camera; this.at(p, P); const d = METRES[clamp(Math.round(me.dist), 0, 199)], a = me.sees ? 1 : 0.5, bad = foe.locked && this.t % 0.3 < 0.17, tone = bad ? RED : CYAN;
    if (!this.inside(FOE, P)) {      // no arrow where the missile's is already
      const b = this.bearing(FOE, p, dt); if (foe.lock > 0.05 && !me.threat) this.bow(INNER, b, 0.12 + 0.3 * foe.lock, RED, foe.locked ? 6 : 3, foe.locked && !bad ? 0.35 : 1); this.on(FRAME, b); if (me.threat && !this.seen[THREAT] && Math.abs(wrap(b - this.turn[THREAT])) < 0.7) return; this.head(21, tone, Math.max(a, 0.7)); this.beside(H.mid, d, 24, CYAN, Math.max(a, 0.75)); return; } this.bearing(FOE, p, dt);
    const x = P.x, y = P.y, s = Math.max(BOX.least * u, foe.r * BOX.room * this.H / 2 / Math.tan(C.fov * PI / 360) / P.z * (fpv ? 1.2 : 1.07)), c = Math.min(s * 0.5, 26 * u), hit = this.markT > 0, hold = foe.guard > 0;
    // the corners
    this.over(x, y + s); g.beginPath(); for (let i = -1; i < 2; i += 2) for (let j = -1; j < 2; j += 2) { g.moveTo(x + i * s, y + j * (s - c)); g.lineTo(x + i * s, y + j * s); g.lineTo(x + i * (s - c), y + j * s); } const m = s + 6 * u; this.box(x - m, y - m, x + m, y + m); g.lineCap = 'butt'; this.ink(g, hit ? WHITE : tone, hit ? 4.5 : me.sees ? 2.8 : 2, a);
    // its hull, with what the last hits took off still pale for a moment
    const w = Math.max(s, 34 * u), by = y + s + 11 * u, hull = clamp(foe.hull, 0, 100); this.lag = this.lag < hull ? hull : Math.max(hull, this.lag - dt * 45); if (me.sees) { const h = 5 * u; this.box(x - w - 4, by - h, x + w + 4, by + h); g.lineCap = 'butt'; g.beginPath(); g.moveTo(x - w, by); g.lineTo(x + w, by); g.strokeStyle = DARK; g.lineWidth = h + 2.6 * u; g.stroke(); if (this.lag > hull) { g.beginPath(); g.moveTo(x - w + 2 * w * hull / 100, by); g.lineTo(x - w + 2 * w * this.lag / 100, by); g.strokeStyle = TONES[WHITE]; g.lineWidth = h; g.stroke(); } if (hull > 0) { g.beginPath(); g.moveTo(x - w, by); g.lineTo(x - w + 2 * w * hull / 100, by); g.strokeStyle = TONES[CYAN]; g.lineWidth = h; g.stroke(); } }
    const ring = me.lock > 0.02 ? Math.hypot(w, s + 14 * u) + 5 * u : 0; this.text(H.small, hold && F.state === 'live' ? 'SAFE' : d, x, ring ? y + ring + 16 * u : by + (me.sees ? 18 : 8) * u, CYAN, 1, a); if (F.state === 'count') this.text(H.small, this.name, x, y - s - 18 * u, CYAN);
    // the lock: a ring that closes from the top down both sides
    if (ring) { const r = ring, k = me.lock * PI, on = me.locked; this.box(x - r - 8 * u, y - r - 8 * u, x + r + 8 * u, y + r + 8 * u); if (!on) { g.beginPath(); g.arc(x, y, r, 0, 2 * PI); this.ink(g, WHITE, 1.2, 0.3); } g.beginPath(); g.arc(x, y, r, -PI / 2 - k, -PI / 2 + k); this.ink(g, AMBER, on ? 5 : 2.8, me.threat ? 0.6 : 1); if (me.threat) return; if (on) this.text(H.small, 'LOCK', x, y - r - 17 * u, AMBER); this.text(H.small, PIPS[clamp(me.missiles, 0, 5)], x + r + 12 * u, y, AMBER, 0); }
  }

  // the window to run for, as it really stands there: a faint hint, until a missile is after you. Then it is the answer: "there"
  exit(dt, me, m) {
    const w = me.exit, c = w.c, g = this.world.g, u = this.u, p = me.flight.pose.p, d = Math.hypot(c[0] - p[0], c[1] - p[1], c[2] - p[2]); this.at(c, P); const x = P.x, y = P.y, z = P.z, H = this.hud, s = METRES[Math.min(199, Math.round(d))]; if (!m && d > 30) { this.seen[EXIT] = false; return; }
    if (!this.inside(EXIT, P) && d > 1.6) { const b = this.bearing(EXIT, c, dt); if (!m) return; this.on(FRAME, b); this.head(34, AMBER); this.beside(H.large, s, 38, AMBER); return; } this.bearing(EXIT, c, dt);
    if (!this.hoop(w, null)) return; g.lineCap = 'butt'; if (!m) { this.ink(g, WHITE, 1.6, 0.4 * clamp((30 - d) / 8, 0, 1)); return; } this.ink(g, AMBER, 5); if (d > 3 && z > 1) this.text(H.large, s, x, Math.max(this.brow - 26 * u, this.H * 0.2), AMBER);
  }

  // a missile coming at you: where from and how long, in red, blinking faster the nearer it is. Nothing else on the screen is as large
  threat(m) {
    const u = this.u, g = this.world.g, H = this.hud, eta = clamp(m.eta, 0, 19.9), on = this.t % 1 * (eta < 1.2 ? 8 : eta < 2.5 ? 5 : 3) % 1 < 0.62, s = TENTHS[Math.floor(eta * 10)]; this.at(m.p, P);
    if (this.seen[THREAT]) { const r = Math.max(30 * u, 150 * u / Math.max(0.5, P.z)), x = P.x, y = P.y; g.beginPath(); for (let i = 0; i < 4; i++) { const a = i * PI / 2, c = Math.cos(a), n = Math.sin(a); g.moveTo(x + (c - n * 0.45) * r * 0.72, y + (n + c * 0.45) * r * 0.72); g.lineTo(x + c * r * 1.18, y + n * r * 1.18); g.lineTo(x + (c + n * 0.45) * r * 0.72, y + (n - c * 0.45) * r * 0.72); } const b = r * 1.3 + 8 * u; this.box(x - b, y - b, x + b, y + b); g.lineCap = 'butt'; this.ink(g, RED, 5, on ? 1 : 0.45); this.text(H.large, s, x, y - r * 1.2 - 26 * u, RED); return; }
    const a = this.turn[THREAT]; this.bow(INNER, a, 0.52, RED, 9, on ? 1 : 0.4); this.on(INNER, a); S.x += S.dx * 30 * u; S.y += S.dy * 30 * u; this.head(30, RED, on ? 1 : 0.55); S.x -= S.dx * 30 * u; S.y -= S.dy * 30 * u; this.beside(H.large, s, 20, RED);
  }

  // ---- the radar: round, the way you look is up
  paintDial() {
    const s = this.low.h, c = this.dial, g = c.getContext('2d'), u = this.u, m = s / 2, r = RADAR.r * u; c.width = c.height = s; g.lineCap = 'butt'; g.lineJoin = 'round'; g.beginPath(); g.arc(m, m, r, 0, 2 * PI); g.fillStyle = 'rgba(4,8,6,.2)'; g.fill(); this.ink(g, WHITE, 1.7, 0.85); g.beginPath(); g.arc(m, m, r / 2, 0, 2 * PI); g.globalAlpha = 0.34; g.strokeStyle = TONES[WHITE]; g.lineWidth = Math.max(1, 1.1 * u); g.stroke();
    // what the picture shows of it, and you
    g.beginPath(); for (let i = -1; i < 2; i += 2) { g.moveTo(m + i * 0.82 * r * 0.16, m - 0.57 * r * 0.16); g.lineTo(m + i * 0.82 * r, m - 0.57 * r); } g.stroke(); g.globalAlpha = 1; const a = 8.5 * u; g.beginPath(); g.moveTo(m, m - a); g.lineTo(m + a * 0.72, m + a * 0.8); g.lineTo(m, m + a * 0.35); g.lineTo(m - a * 0.72, m + a * 0.8); g.closePath(); this.fill(g, AMBER);
  }
  radar(F, f) {
    const L = this.low, g = L.g, s = L.h, x0 = Math.round((L.w - s) / 2), cx = x0 + s / 2, cy = s / 2, u = this.u, R = RADAR.r * u, k = R / RADAR.range, p = f.pose.p, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw), me = F && F.me, exit = me && me.threat ? me.exit : null; g.clearRect(x0, 0, s, s); g.drawImage(this.dial, x0, 0); g.lineCap = 'butt';
    // the windows: two short strokes and the gap between them, as from above. Those you have found (in free flight) are dim
    for (let pass = 0; pass < 2; pass++) { let any = false; g.beginPath(); for (const w of f.windows) { const dx = w.c[0] - p[0], dz = w.c[2] - p[2]; if (dx * dx + dz * dz > RADAR.windows * RADAR.windows || (w.found && !F ? 1 : 0) !== pass || w === exit) continue; any = true; this.gap(g, w, cx + (dx * cs - dz * sn) * k, cy + (dx * sn + dz * cs) * k, sn, cs, 4, 5.5); } if (any) this.ink(g, WHITE, 2, pass ? 0.4 : 0.85); }
    if (exit) { const dx = exit.c[0] - p[0], dz = exit.c[2] - p[2]; if (Math.hypot(dx, dz) < RADAR.range - 4) { g.beginPath(); this.gap(g, exit, cx + (dx * cs - dz * sn) * k, cy + (dx * sn + dz * cs) * k, sn, cs, 4.5, 8); this.ink(g, AMBER, 3.4); } }
    // the edge of the area, as far as it is in range
    const d = Math.hypot(p[0], p[2]); if (d + RADAR.range > PLAY && d > 1) { const c = (PLAY * PLAY + d * d - RADAR.range * RADAR.range) / (2 * PLAY * d), h = Math.acos(clamp(c, -1, 1)), a = Math.atan2(p[0] * sn + p[2] * cs, p[0] * cs - p[2] * sn), left = PLAY - d; if (c < 1) { g.beginPath(); g.arc(cx - Math.cos(a) * d * k, cy - Math.sin(a) * d * k, PLAY * k, a - h, a + h); this.ink(g, left < 0 ? RED : left < RIM.near ? AMBER : WHITE, left < RIM.near ? 4 : 2.8); } }
    if (!F) return;
    // the rival, with where it is heading (at the rim: which way it is); a stroke over or under it: higher or lower than you
    const foe = F.foe, q = foe.flight.pose.p; if (!foe.out && foe.flight.state !== 'lost') { const far = this.spot(q, p, sn, cs, k, R - 2 * u), x = cx + S.x, y = cy + S.y; let ax, ay; if (far) { const l = Math.hypot(S.x, S.y); ax = S.x / l; ay = S.y / l; } else { const h = foe.quad.heading() - this.yaw; ax = -Math.sin(h); ay = -Math.cos(h); } const a = (far ? 7.5 : 9.5) * u;
    g.beginPath(); g.moveTo(x + ax * a, y + ay * a); g.lineTo(x - ax * a * 0.8 - ay * a * 0.75, y - ay * a * 0.8 + ax * a * 0.75); g.lineTo(x - ax * a * 0.35, y - ay * a * 0.35); g.lineTo(x - ax * a * 0.8 + ay * a * 0.75, y - ay * a * 0.8 - ax * a * 0.75); g.closePath(); this.fill(g, CYAN); const v = q[1] - p[1]; if (Math.abs(v) > 2.5 && !far) { const o = v > 0 ? -1 : 1, b = y + o * 14 * u, h = 5 * u; g.beginPath(); g.moveTo(x - h, b); g.lineTo(x, b + o * h * 0.8); g.lineTo(x + h, b); this.ink(g, CYAN, 2.2); } }
    for (const m of F.missiles) if (!m.dead && !m.snag) { this.spot(m.p, p, sn, cs, k, R - 4 * u); g.beginPath(); g.arc(cx + S.x, cy + S.y, (m.by.me ? 3 : 4.6) * u, 0, 2 * PI); this.fill(g, m.by.me ? AMBER : RED); }
  }
  // a point of the world on the map, from its middle, into S; held at the rim: then true
  spot(q, p, sn, cs, k, R) { const dx = (q[0] - p[0]) * k, dz = (q[2] - p[2]) * k; let x = dx * cs - dz * sn, y = dx * sn + dz * cs; const l = Math.hypot(x, y), far = l > R; if (far) { x *= R / l; y *= R / l; } S.x = x; S.y = y; return far; }
  gap(g, w, x, y, sn, cs, a, b) { const ux = w.r[0] * cs - w.r[2] * sn, uy = w.r[0] * sn + w.r[2] * cs, u = this.u; a *= u; b = a + b * u; g.moveTo(x - ux * b, y - uy * b); g.lineTo(x - ux * a, y - uy * a); g.moveTo(x + ux * a, y + uy * a); g.lineTo(x + ux * b, y + uy * b); }

  // ---- your machine from above, left of the radar, and your missiles, right of it. Drawn again only when something in it changed
  state(F) {
    const me = F.me, A = me.parts, n = this.now, bar = F.damage === 'bar', blink = this.flashT > 0 && this.flashT % 0.2 > 0.1; for (let i = 0; i < 4; i++) n[i] = Math.round(A.prop[i] * 20); n[4] = Math.round(A.video * 20); n[5] = Math.round(A.battery * 20); n[6] = Math.round(A.gun * 20); n[7] = Math.ceil(clamp(me.hull, 0, 100)); n[8] = me.missiles; n[9] = bar ? 1 : 0; n[10] = blink ? this.part + 2 : 0;
    let same = true; for (let i = 0; i < 11; i++) if (n[i] !== this.had[i]) { same = false; this.had[i] = n[i]; } if (same) return; const L = this.low, g = L.g, u = this.u, w = (L.w - L.h) / 2 - 1; g.clearRect(0, 0, w, L.h); g.clearRect(L.w - w, 0, w, L.h);
    // the missiles: as many as there can be, the missing ones only outlined
    for (let i = 0; i < RULES.missile.max; i++) { const x = L.w - w + (44 + i * 27) * u, y = L.h - 42 * u, h = 21 * u, b = 4 * u; g.beginPath(); g.moveTo(x, y - h); g.lineTo(x + b, y - h * 0.55); g.lineTo(x + b, y + h * 0.5); g.lineTo(x + b * 2.1, y + h * 0.85); g.lineTo(x + b * 2.1, y + h); g.lineTo(x - b * 2.1, y + h); g.lineTo(x - b * 2.1, y + h * 0.85); g.lineTo(x - b, y + h * 0.5); g.lineTo(x - b, y - h * 0.55); g.closePath(); if (i < me.missiles) this.fill(g, AMBER); else this.ink(g, WHITE, 1.4, 0.45); }
    // the hull: a bar, white, amber when half is gone, red when little is left
    const hull = n[7], tone = hull > 50 ? WHITE : hull > 25 ? AMBER : RED, W = 118 * u, x1 = w - 44 * u, x0 = x1 - W, y = L.h - 24 * u, h = (bar ? 11 : 5) * u; g.lineCap = 'butt'; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.strokeStyle = DARK; g.lineWidth = h + 4 * u; g.stroke(); g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = h; g.stroke(); if (hull > 0) { g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + W * hull / 100, y); g.strokeStyle = TONES[blink ? RED : tone]; g.stroke(); }
    if (bar) { this.hud.large.write(g, String(hull), x1, y - 36 * u, blink ? RED : tone, 2); return; }
    const c = (x0 + x1) / 2, m = L.h - 98 * u, hurt = (i, v) => blink && this.part === i ? RED : v >= 20 ? WHITE : v > 9 ? AMBER : RED, dx = 34 * u, dz = 30 * u, r = 20 * u;
    // arms, then the four propellers: rear right, front right, rear left, front left. As much of the ring stands as is left of the propeller; none: a cross
    g.beginPath(); g.moveTo(c - dx, m - dz); g.lineTo(c + dx, m + dz); g.moveTo(c + dx, m - dz); g.lineTo(c - dx, m + dz); this.ink(g, WHITE, 2, 0.7);
    for (let i = 0; i < 4; i++) { const v = n[i], x = c + (i < 2 ? dx : -dx), y = m + (i & 1 ? -dz : dz), t = hurt(i, v); g.beginPath(); if (v <= 0) { const s = r * 0.62; g.moveTo(x - s, y - s); g.lineTo(x + s, y + s); g.moveTo(x + s, y - s); g.lineTo(x - s, y + s); this.ink(g, RED, 4.4); continue; } if (v < 20) { g.arc(x, y, r, 0, 2 * PI); this.ink(g, WHITE, 1.2, 0.35); g.beginPath(); } g.arc(x, y, r, -PI / 2, -PI / 2 + 2 * PI * v / 20); this.ink(g, t, t === WHITE ? 2.2 : 4.2, t === WHITE ? 0.9 : 1); }
    // the battery in the middle, the guns beside the nose, the camera at it
    const bx = 8 * u, bz = 15 * u, tb = hurt(5, n[5]), tv = hurt(4, n[4]), tg = hurt(6, n[6]); g.beginPath(); g.rect(c - bx, m - bz + 4 * u, bx * 2, bz * 2); g.fillStyle = 'rgba(8,12,10,.8)'; g.fill(); this.ink(g, tb, 2.2); const fl = (bz * 2 - 5 * u) * n[5] / 20; g.fillStyle = TONES[tb]; g.fillRect(c - bx + 2.5 * u, m + bz + 1.5 * u - fl, bx * 2 - 5 * u, fl);
    g.beginPath(); for (let i = -1; i < 2; i += 2) { g.moveTo(c + i * 13 * u, m - 8 * u); g.lineTo(c + i * 13 * u, m - 30 * u); } this.ink(g, tg, tg === WHITE ? 2.4 : 4.4); g.beginPath(); g.moveTo(c - 4 * u, m - bz - 4 * u); g.lineTo(c - 7.5 * u, m - bz - 17 * u); g.lineTo(c + 7.5 * u, m - bz - 17 * u); g.lineTo(c + 4 * u, m - bz - 4 * u); g.closePath(); if (tv === WHITE) this.ink(g, WHITE, 2.2); else this.fill(g, tv);
  }

  // ---- the edge of the area: how far, and an arrow back to the middle that lies flat in the world, so it turns as you turn. Calm, then calling, then in red how far until the video is gone
  edge(f) {
    const L = this.rim, e = edgeOf(f, E), left = e.left, on = left < RIM.calm && (f.state === 'fly' || f.state === 'hang') && (this.hud.on || left < RIM.near); this.show(L, on); if (!on) { this.rimKey = NaN; return; }
    const lv = left < 0 ? 2 : left < RIM.near ? 1 : 0, p = f.pose.p, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw), rx = -p[0] * cs + p[2] * sn, ry = p[0] * sn + p[2] * cs, turn = e.high ? 0 : Math.round(Math.atan2(rx, ry) * 60), n = Math.max(0, lv === 2 ? Math.ceil(left + EDGE) : Math.round(left)), key = ((lv * 100 + n) * 1000 + turn + 400) * 2 + (e.high ? 1 : 0); if (key === this.rimKey) return; this.rimKey = key;
    const g = L.g, u = this.u, H = this.hud, tone = [WHITE, AMBER, RED][lv], c = L.w / 2, a = turn / 60, s = [28, 36, 40][lv] * u, y = [28, 34, 38][lv] * u, ty = y + s * 0.8 + [15, 21, 24][lv] * u; g.clearRect(0, 0, L.w, L.h); g.lineCap = 'butt';
    if (e.high) { const h = s * 0.62; g.beginPath(); g.moveTo(c - s, y - h); g.lineTo(c + s, y - h); this.ink(g, tone, lv ? 4 : 2.6); g.beginPath(); g.moveTo(c, y + h * 1.2); g.lineTo(c - h, y + h * 0.15); g.lineTo(c - h * 0.32, y + h * 0.15); g.lineTo(c - h * 0.32, y - h * 0.55); g.lineTo(c + h * 0.32, y - h * 0.55); g.lineTo(c + h * 0.32, y + h * 0.15); g.lineTo(c + h, y + h * 0.15); g.closePath(); this.fill(g, tone); }
    else { const q = (X, Y, first) => { const x = X * Math.cos(a) + Y * Math.sin(a), z = Y * Math.cos(a) - X * Math.sin(a), k = 1 / (1 + z * 0.2); if (first) g.moveTo(c + x * s * k, y - z * s * 0.64 * k); else g.lineTo(c + x * s * k, y - z * s * 0.64 * k); }; g.beginPath(); g.ellipse(c, y, s * 1.32, s * 0.82, 0, 0, 2 * PI); this.ink(g, tone, 1.5, 0.6); g.beginPath(); q(0, 1.12, true); q(0.72, 0.1); q(0.24, 0.1); q(0.24, -1); q(-0.24, -1); q(-0.24, 0.1); q(-0.72, 0.1); g.closePath(); this.fill(g, tone); }
    if (lv === 2) { H.large.write(g, e.high ? 'GO DOWN' : 'TURN BACK', c, ty, RED, 1); H.mid.write(g, 'VIDEO LOST IN ' + n + 'M', c, ty + 42 * u, RED, 1); } else if (lv === 1) H.large.write(g, (e.high ? 'CEILING ' : 'EDGE ') + n + 'M', c, ty, AMBER, 1); else H.mid.write(g, (e.high ? 'CEILING ' : 'EDGE ') + n + 'M', c, ty, WHITE, 1);
  }
}
