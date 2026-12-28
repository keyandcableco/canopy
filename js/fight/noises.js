// Canopy — js/fight/noises.js: what a fight sounds like, and the edge of the area. Nothing is recorded: each shot, knock and burst is worked out once as samples while the
// game loads (MAKE below; plain numbers, so Node can look at them too), and only played afterwards.
//
//   your guns ─ left, right ─┐
//   the rival (howl, eye, guns) ─ how far, behind wood? ─ its place ─┤                      (echo: trunks throwing it back)
//   missiles, bursts, wood ─ how far ─ their place ─────────────────┴─ out ─ js/sound.js: the ear ─ limiter ─ soft clip
//   warnings, hits you land, count, phrases ─────────────────────────── cue ─ js/sound.js: straight to the soft clip, so nothing covers them
//
// What tells the warnings apart, eyes shut: your own lock is a low growl that turns into a steady note; the rival's lock on you is a dry radar rattle in pairs; a missile is hard hammering that speeds up;
// the edge of the area is a round wooden knock from the side where the edge is, and beyond it a falling two-note call, rising once you are on your way back.
import { note, white, loop, level } from '../sound.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, TAU = Math.PI * 2, R = Math.random, rr = (a, b) => a + (b - a) * R(), SOUND = 343;

// how loud each thing is (1: its loudest 50 ms at about a quarter of full)
export const MIX = {
  gun: 0.56, drive: 0.14, slap: 0.8,            // your guns, their motor, the trees throwing it back
  howl: 0.6, eye: 0.3, foeGun: 1.35,            // the rival's fans, its eye swelling, its guns
  boom: 2.4, best: 2.1, relief: 0.6, wood: 0.5, whizz: 0.75, roar: 0.55, launch: 0.8,
  knock: 1, slam: 1.7, ring: 0.05,              // hits on you: a round, a missile, the ringing after it
  tick: 0.52, works: 0.5, count: 0.42, phrase: 0.45,
  growl: 0.42, solid: 0.3, radar: 0.46, hammer: 0.72, edge: 0.55,
  room: 0.25,                                   // how much your own motors step back while you fight, to make room for all this
  give: { own: 0.2, locking: 0.15, locked: 0.27, missile: 0.38, edge: 0.3, phrase: 0.35 }      // how much everything else gives way to a warning: 0.3 is 3 dB
};
export const EDGE_AT = 14;                      // metres from the edge where it starts to knock
const DEEP = 0.8, BLADES = 3;                   // the rival's rotors: heard this much lower than they turn, so it is the big one of the two; blades on each (js/fight/rival-spec.js)
const DOPPLER = 1.7;                            // more of it than life, as films do: these speeds are low
const PASS = 0.09, SLOTS = 8, TUBES = 3, LEAD = 0.017;      // a round goes by this long after its sample starts; sounds with a place at once; missiles heard at once; how far ahead repeated sounds are set, so frames don't make them limp

// ---------------------------------------------------------------- the workshop: samples out of struck things, thumps and puffs of noise
const secs = (sr, t) => new Float32Array(Math.ceil(t * sr)), LOW = 0, BAND = 1, HIGH = 2;
// something struck at `at`: tones that die, each [Hz, seconds to a third, how strong]
function ring(b, sr, at, modes, v = 1, k = 1) { const n0 = Math.floor(at * sr); for (const [f, d, a] of modes) { const w = TAU * f * k / sr; if (w > 2.9) continue; const r = Math.exp(-1 / (d * sr)), c = 2 * r * Math.cos(w), q = r * r, n = Math.min(b.length - n0, Math.ceil(d * sr * 7)); let y1 = 0, y2 = 0, x = Math.sin(w) * a * v; for (let i = 0; i < n; i++) { const y = x + c * y1 - q * y2; x = 0; y2 = y1; y1 = y; b[n0 + i] += y; } } }
// a tone that drops from f0 to f1 (s: how fast) while it dies (d)
function thump(b, sr, at, f0, f1, s, d, v) { const n0 = Math.floor(at * sr), n = Math.min(b.length - n0, Math.ceil(d * sr * 7)); let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr; ph += (f1 + (f0 - f1) * Math.exp(-t / s)) / sr; b[n0 + i] += v * Math.sin(TAU * ph) * Math.exp(-t / d) * Math.min(1, t * 1600); } }
// a puff of noise through a filter sliding from f0 to f1; a: seconds to rise, d: to die. v: how loud at its top, whatever the filter lets through
function puff(b, sr, at, len, f0, f1, q, a, d, v, kind = BAND) {
  const n0 = Math.floor(at * sr), n = Math.min(Math.floor(len * sr), b.length - n0), k = 1 / q; let g = 0, a1 = 0, a2 = 0, a3 = 0, s1 = 0, s2 = 0, amp = 0;
  for (let i = 0; i < n; i++) {
    if ((i & 15) === 0) { const f = Math.min(f0 * (f1 / f0) ** (i / n), sr * 0.45); g = Math.tan(Math.PI * f / sr); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; amp = v * Math.sqrt(1.5 * sr / (kind === BAND ? f / q * 1.57 : kind === LOW ? f * 1.2 : Math.max(sr * 0.05, sr / 2 - f * 0.9))) * (kind === BAND ? k : 1); }
    const x = R() * 2 - 1, v3 = x - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; const t = i / sr; b[n0 + i] += (kind === BAND ? v1 : kind === LOW ? v2 : x - k * v1 - v2) * amp * (t < a ? t / a : Math.exp((a - t) / d)) * Math.min(1, (n - i) / 150);
  }
}
// bits falling and snapping between t0 and t1, fewer and softer as it goes on
function crumbs(b, sr, t0, t1, n, f0, f1, d, v, late = 1.6) { for (let i = 0; i < n; i++) { const k = R() ** late; ring(b, sr, t0 + (t1 - t0) * k, [[f0 * (f1 / f0) ** R(), d * rr(0.5, 1.5), 1]], v * R() ** 2 * (1 - k) ** 0.7); } }
const top = b => { let m = 1e-9; for (const v of b) m = Math.max(m, Math.abs(v)); for (let i = 0; i < b.length; i++) b[i] /= m; return b; };
// pushes the peaks down and the body up, as air, a microphone and a tired speaker do
function squash(b, k) { top(b); const g = 1 / Math.tanh(k); for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * k) * g; return b; }
// brings its loudest 50 ms to a quarter of full, counting little below 150 Hz as an ear does; the last hundredth of a second fades out
function loud(b, sr, r = 0.25) { const n = Math.floor(0.05 * sr), q = new Float32Array(b.length), a = Math.exp(-TAU * 150 / sr); let y = 0, p = 0, e = 0, m = 0; for (let i = 0; i < b.length; i++) { y = a * (y + b[i] - p); p = b[i]; q[i] = y * y; e += q[i] - (i >= n ? q[i - n] : 0); m = Math.max(m, e); } const k = r / Math.sqrt(m / n), f = Math.floor(sr * 0.01); for (let i = 0; i < b.length; i++) b[i] *= k * Math.min(1, (b.length - i) / f); return b; }
// one second that goes round without a seam: whole turns of each tone. f: base, h: strength of each harmonic, am [Hz, depth]
function wheel(sr, f, h, am, r = 0.2) { const b = new Float32Array(sr); for (let j = 0; j < h.length; j++) { if (!h[j]) continue; const w = TAU * f * (j + 1) / sr, o = j * j * 1.7, c = 2 * Math.cos(w); let y2 = Math.sin(o - 2 * w) * h[j], y1 = Math.sin(o - w) * h[j]; for (let i = 0; i < sr; i++) { const y = c * y1 - y2; y2 = y1; y1 = y; b[i] += y; } } if (am) for (let i = 0; i < sr; i++) b[i] *= 1 - am[1] * (0.5 + 0.5 * Math.cos(TAU * am[0] * i / sr)) ** (am[2] || 1); return level(b, r); }
// dark things need few samples: drawn at a quarter of the rate and stretched, for a quarter of the time
function coarse(b, sr, draw) { const k = 4, q = new Float32Array(Math.ceil(b.length / k) + 2); draw(q, sr / k); for (let i = 0; i < b.length; i++) { const j = i / k | 0, t = i / k - j; b[i] += q[j] + (q[j + 1] - q[j]) * t; } }
// a note held and let go. a: seconds to rise, d: to die to a third
function hold(b, sr, at, f, a, d, v) { const n0 = Math.floor(at * sr), w = TAU * f / sr, c = 2 * Math.cos(w), r = Math.exp(-1 / (d * sr)); let y2 = -Math.sin(w) * v, y1 = 0, e = 1; for (let i = n0; i < b.length; i++) { const y = c * y1 - y2; y2 = y1; y1 = y; const t = (i - n0) / sr / a; if (t >= 1) e *= r; b[i] += y * (t < 1 ? t * t * (3 - 2 * t) : e); } }
// a small speaker in a headset: nothing low, a bit of dirt
const headset = (b, sr, k = 1.4) => { const a = Math.exp(-TAU * 260 / sr); let y = 0, p = 0; for (let i = 0; i < b.length; i++) { y = a * (y + b[i] - p); p = b[i]; b[i] = y; } return squash(b, k); };
// a soft note on wood, as js/sound.js window() plays them
const bell = (b, sr, at, f, d, v) => { ring(b, sr, at, [[f, d, 1], [f * 2, d * 0.45, 0.3], [f * 3.01, d * 0.12, 0.1]], v); puff(b, sr, at, 0.02, 2900, 2900, 3, 0.0005, 0.002, v * 0.5); };

// steel and carbon, by the tones they ring with
const BOLT = [[1730, 0.0035, 0.5], [2890, 0.0025, 0.4], [4620, 0.0018, 0.3]], LATCH = [[520, 0.018, 1], [1240, 0.012, 0.8], [2310, 0.008, 0.6], [3640, 0.005, 0.4]], PLATE = [[640, 0.013, 0.8], [1130, 0.011, 1], [1720, 0.008, 0.8], [2480, 0.006, 0.6], [3650, 0.004, 0.5], [5200, 0.003, 0.3]], HULL = [[212, 0.05, 1], [483, 0.034, 0.8], [894, 0.02, 0.6], [1703, 0.012, 0.4]];

// what there is: [how many of each, draw(sr, which)]. Two channels where it gives two
export const MAKE = {
  // your gun. Four cool, four warm, four nearly too hot: rougher, higher, sizzling. The crack, the bark under it, the thump in the frame, and the works: bolt back, bolt home
  gun: [12, (sr, i) => {
    const b = secs(sr, 0.2), hot = Math.floor(i / 4) / 2, r = (1 + 0.09 * hot) * rr(0.97, 1.03);
    puff(b, sr, 0, 0.05, 2700 * r, 420 * r, 0.6, 0.0003, 0.013 + 0.005 * hot, 1.3); puff(b, sr, 0, 0.14, 1250 * r, 240 * r, 0.7, 0.0006, 0.026, 1.25, LOW); puff(b, sr, 0, 0.19, 520 * r, 190 * r, 0.6, 0.002, 0.055, 0.42, LOW); thump(b, sr, 0, 240 * r, rr(98, 112), 0.009, 0.02, 1.5); thump(b, sr, 0.0005, 660 * r, 230 * r, 0.005, 0.013, 0.9); squash(b, 2.2 + 2.2 * hot); puff(b, sr, 0, 0.01, 4800, 3000, 0.5, 0.0001, 0.0009, 0.95, HIGH);
    note(b, sr, 0.0005, 0.02, 6200 * r, 1500 * r, 0.12, { a: 0.0005, d: 0.018 }); ring(b, sr, rr(0.024, 0.028), BOLT, 0.3, r); ring(b, sr, rr(0.045, 0.05), BOLT, 0.2, 0.8 * r); if (hot) puff(b, sr, 0.004, 0.12, 5600, 2600, 0.6, 0.003, 0.03, 0.16 * hot, HIGH); return loud(b, sr);
  }],
  // the motor that feeds it: turns while you hold the trigger
  drive: [1, sr => { const b = wheel(sr, 118, [0.5, 1, 0.35, 0.6, 0.2, 0.3, 0.1, 0.25, 0, 0, 0.12, 0, 0, 0, 0, 0.3, 0.1], [59, 0.35]), w = level(loop(puffed(sr, 1.4, 2400, 1.4), sr), 0.05); for (let i = 0; i < b.length; i++) b[i] += w[i] || 0; return b; }],
  jam: [1, sr => { const b = secs(sr, 1.7); thump(b, sr, 0, 150, 72, 0.02, 0.05, 1.3); ring(b, sr, 0, LATCH, 1); ring(b, sr, 0.075, HULL, 0.8); ring(b, sr, 0.076, BOLT, 0.6); puff(b, sr, 0.09, 1.5, 6200, 2400, 0.7, 0.05, 0.36, 0.5); puff(b, sr, 0.09, 0.6, 1500, 700, 0.8, 0.03, 0.14, 0.3); for (let i = 0; i < 9; i++) ring(b, sr, 0.35 + 1.2 * R() ** 1.3, [[rr(3100, 6300), 0.007, 1]], rr(0.05, 0.16)); return loud(b, sr); }],
  ready: [1, sr => { const b = secs(sr, 0.5); note(b, sr, 0, 0.17, 210, 500, 0.3, { a: 0.02, d: 0.03, harm: [1, 0.6, 0.5, 0.3, 0.3, 0.2], am: [58, 0.4] }); ring(b, sr, 0.17, BOLT, 0.9, 0.9); ring(b, sr, 0.2, LATCH, 1.1); thump(b, sr, 0.2, 180, 95, 0.012, 0.04, 1.1); return loud(b, sr); }],
  // the rival's gun: no powder and no bolt, a coil letting go. A falling zip, a deep knock, glass ringing after it
  foeGun: [5, sr => { const b = secs(sr, 0.3), r = rr(0.96, 1.04); puff(b, sr, 0, 0.008, 6500, 4200, 0.6, 0.0001, 0.001, 0.9, HIGH); note(b, sr, 0, 0.045, 6800 * r, 420 * r, 0.7, { a: 0.0004, d: 0.04, harm: [1, 0.4], am: [1310, 0.6] }); thump(b, sr, 0, 160 * r, 62 * r, 0.016, 0.036, 1.4); thump(b, sr, 0, 520 * r, 190 * r, 0.009, 0.02, 1); puff(b, sr, 0, 0.06, 900, 350, 1.2, 0.0005, 0.014, 0.7); squash(b, 2.4); ring(b, sr, 0.002, [[1230, 0.045, 0.5], [1910, 0.038, 0.45], [2765, 0.03, 0.4], [3985, 0.02, 0.25]], 0.22, r); return loud(b, sr); }],
  // the eye before it shoots: a coil filling up. Played faster and louder as it swells
  eye: [1, sr => wheel(sr, 220, [0.5, 1, 0.6, 0, 0.5, 0, 0, 0.35, 0, 0, 0, 0, 0.2], [44, 0.45])],
  // past your head, closest at PASS seconds. The first four crack too: those are for the near ones
  whizz: [8, (sr, i) => { const b = secs(sr, 0.26), near = i < 4, w = near ? 0.007 : 0.015, f = rr(1900, 2700); const n = white(b.length); let s1 = 0, s2 = 0, ph = 0; for (let j = 0; j < b.length; j++) { const t = j / sr - PASS, c = SOUND / (SOUND + 72 * t / Math.sqrt(t * t + w * w * 1.2)), g = Math.tan(Math.PI * Math.min(0.4, f * c / sr)), k = 0.55, a1 = 1 / (1 + g * (g + k)), v3 = n[j] - s2, v1 = a1 * s1 + g * a1 * v3, v2 = s2 + g * v1; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; ph += f * 0.42 * c / sr; const e = 1 / (1 + (t / w) ** 2); b[j] = (v1 * 1.6 + 0.5 * Math.sin(TAU * ph) * (0.6 + 0.4 * Math.sin(TAU * 170 * t))) * e ** (t < 0 ? 1.1 : 0.75) * Math.min(1, j / (0.02 * sr)); } if (near) { puff(b, sr, PASS, 0.012, 5200, 2600, 0.5, 0.0001, 0.0012, 2.2, HIGH); thump(b, sr, PASS, 900, 260, 0.002, 0.005, 1.6); squash(b, 1.6); } return loud(b, sr); }],
  // rounds into wood
  wood: [5, sr => { const b = secs(sr, 0.24), r = rr(0.8, 1.2); ring(b, sr, 0, [[310, 0.013, 1], [640, 0.009, 0.9], [1190, 0.005, 0.7], [2250, 0.003, 0.4]], 1.2, r); puff(b, sr, 0, 0.05, 2400, 900, 0.7, 0.0003, 0.006, 0.8); thump(b, sr, 0, 170 * r, 85, 0.01, 0.02, 0.7); crumbs(b, sr, 0.012, 0.2, 12, 1200, 5200, 0.003, 0.4); return loud(b, sr); }],
  // rounds into masonry (and ice): a dry crack with nothing hollow under it, grit coming off; every other one whines away. And into snow: only a soft thud
  stone: [4, (sr, i) => { const b = secs(sr, 0.3), r = rr(0.8, 1.25); ring(b, sr, 0, [[640, 0.005, 0.6], [1480, 0.004, 1], [2370, 0.003, 0.9], [3910, 0.002, 0.7]], 1.2, r); puff(b, sr, 0, 0.03, 5200, 1800, 0.6, 0.0002, 0.004, 1, HIGH); thump(b, sr, 0, 210 * r, 110, 0.006, 0.012, 0.6); if (i & 1) note(b, sr, 0.004, 0.2, 3600 * r, 1700 * r, 0.16, { a: 0.002, d: 0.17, vib: [38, 0.02] }); crumbs(b, sr, 0.015, 0.26, 16, 2800, 8000, 0.0015, 0.45); return loud(b, sr); }],
  crump: [3, sr => { const b = secs(sr, 0.24), r = rr(0.85, 1.2); puff(b, sr, 0, 0.17, 900 * r, 240 * r, 0.6, 0.002, 0.03, 1, LOW); puff(b, sr, 0.002, 0.08, 3800, 2200, 0.7, 0.002, 0.012, 0.3); thump(b, sr, 0, 120 * r, 60, 0.012, 0.03, 0.5); return loud(b, sr, 0.2); }],
  // a round into your frame: carbon, felt as much as heard, with something left loose
  struck: [4, sr => { const b = secs(sr, 0.32), r = rr(0.9, 1.1); puff(b, sr, 0, 0.01, 3600, 2400, 0.6, 0.0001, 0.0012, 1.1, HIGH); thump(b, sr, 0, 230 * r, 82, 0.011, 0.025, 1.8); puff(b, sr, 0, 0.05, 1000, 380, 0.8, 0.0004, 0.012, 0.8); ring(b, sr, 0, PLATE, 1.1, r); squash(b, 2); ring(b, sr, 0.031, PLATE, 0.26, 1.15 * r); for (let i = 0; i < 6; i++) ring(b, sr, 0.05 + i * rr(0.018, 0.026), PLATE, 0.16 * (1 - i / 7), rr(0.9, 1.4)); crumbs(b, sr, 0.01, 0.25, 14, 2400, 7000, 0.002, 0.25); return loud(b, sr); }],
  // a missile's blow, over the burst itself: the frame wrung, splinters, everything that was screwed on
  slam: [1, sr => { const b = secs(sr, 1.2); thump(b, sr, 0, 190, 41, 0.03, 0.17, 2.2); puff(b, sr, 0, 0.4, 2600, 300, 0.6, 0.0005, 0.06, 1.2, LOW); ring(b, sr, 0.003, PLATE, 1, 0.7); squash(b, 2.6); puff(b, sr, 0.03, 0.35, 1900, 600, 1.4, 0.01, 0.08, 0.35); for (let i = 0; i < 12; i++) ring(b, sr, 0.06 + 0.7 * (i / 12) ** 1.3 + R() * 0.03, PLATE, 0.35 * (1 - i / 13), rr(0.6, 1.4)); crumbs(b, sr, 0.03, 0.9, 40, 1600, 6500, 0.003, 0.35); return loud(b, sr); }],
  ring: [1, sr => { const b = secs(sr, 1.9); note(b, sr, 0, 1.9, 4210, 4195, 1, { a: 0.09, d: 1.7 }); note(b, sr, 0, 1.5, 6330, 6330, 0.4, { a: 0.05, d: 1.4 }); return loud(b, sr); }],
  // your round went home: glass on steel, very short, where neither guns nor motors have much. The last one is for a missile
  tick: [4, (sr, i) => { const big = i === 3, b = secs(sr, big ? 0.32 : 0.09); ring(b, sr, 0, [[2637, 0.011, 1], [3890, 0.009, 0.9], [5710, 0.005, 0.5], [1290, 0.008, 0.5]], 1, big ? 0.75 : 1 + 0.012 * i); puff(b, sr, 0, 0.006, 5000, 5000, 1, 0.0001, 0.0006, 0.6); if (big) { ring(b, sr, 0.062, [[2637, 0.03, 1], [3951, 0.024, 0.8], [1319, 0.03, 0.8], [659, 0.04, 0.6]], 1, 0.75); thump(b, sr, 0.062, 260, 120, 0.012, 0.05, 0.9); } return loud(b, sr, big ? 0.25 : 0.16); }],
  dull: [1, sr => { const b = secs(sr, 0.12); ring(b, sr, 0, [[880, 0.01, 1], [1330, 0.006, 0.4]], 1); return loud(b, sr, 0.12); }],
  clank: [3, sr => { const b = secs(sr, 0.4), r = rr(0.9, 1.15); ring(b, sr, 0, HULL, 1.2, r); thump(b, sr, 0, 130, 70, 0.015, 0.04, 0.8); puff(b, sr, 0, 0.03, 2200, 1200, 0.8, 0.0003, 0.004, 0.7); ring(b, sr, rr(0.04, 0.07), HULL, 0.35, 1.2 * r); crumbs(b, sr, 0.02, 0.3, 10, 900, 4000, 0.004, 0.25); return loud(b, sr); }],
  // a burst: the front, the blast that rolls down in pitch, the push you feel; then lumps of it coming back from the trees, bits of wood, leaves raining
  boom: [3, sr => { const b = secs(sr, 2.7); blast(b, sr, 1); rumble(b, sr, 0.07, 2.4, 1); fall(b, sr, 0.16, 2.4, 1); return loud(b, sr); }],
  // the missile that bursts in the window behind you. In both ears, wider and deeper than the rest, the gap splintering, the push of air going past from back to front
  best: [2, sr => { const o = [0, 1].map(k => { const b = secs(sr, 3.4); blast(b, sr, 1.25); thump(b, sr, 0.004, 96, 42, 0.09, 0.3, 0.6); for (let i = 0; i < 9; i++) ring(b, sr, 0.012 + 0.28 * R() ** 1.6, [[rr(380, 900), 0.022, 1], [rr(1100, 2100), 0.012, 0.8], [rr(2600, 4400), 0.005, 0.5]], rr(0.12, 0.4)); puff(b, sr, 0.05 + 0.03 * k, 0.75, 380, 1500, 0.8, 0.2, 0.13, 0.3); rumble(b, sr, 0.06, 3.1, 1.2); fall(b, sr, 0.25, 3, 1.4); return b; }); return pair(o, sr); }],
  // the air going into it just before: backwards, so it ends in the burst. One second; played to fit
  draw: [1, sr => { const b = secs(sr, 1), n = b.length; puff(b, sr, 0, 1, 260, 2600, 0.7, 0.001, 99, 1); note(b, sr, 0, 1, 90, 310, 0.5, { a: 0.3, d: 0.002, harm: [1, 0.4, 0.2] }); for (let i = 0; i < n; i++) b[i] *= (i / n) ** 3.2; return loud(b, sr); }],
  // and after it: you breathe out, a low open chord, one voice after the other
  relief: [1, sr => { const o = [0, 1].map(k => { const b = secs(sr, 3.6); puff(b, sr, 0, 1.6, 1300, 380, 0.6, 0.28, 0.32, 0.12); coarse(b, sr, (q, r) => [[0, 98, 0.9], [0.02, 196, 1], [0.13, 293.7, 0.8], [0.27, 392, 0.7], [0.43, 493.9, 0.55], [0.6, 587.3, 0.4]].forEach(([t, f, v], i) => { const w = 0.22 * v * (i & 1 ? 0.75 + 0.5 * k : 1.25 - 0.5 * k), g = f * (k ? 1.0012 : 1); hold(q, r, t + 0.004 * k, g, 0.05, 1.05, w); hold(q, r, t, g * 2, 0.04, 0.6, w * 0.22); })); return b; }); return pair(o, sr); }],
  // a missile's motor, going round and round: a tearing rush with crackle in it and a thin whine
  roar: [1, sr => { const T = 2.4, b = secs(sr, T), c = puffed(sr, T, 700, 0.5), h = puffed(sr, T, 3400, 0.5); puff(b, sr, 0, T, 1500, 1500, 0.4, 0.001, 99, 0.7, LOW); level(c, 1); level(h, 1); for (let i = 0; i < b.length; i++) { const x = clamp(c[i], 0, 2.1); b[i] += x * x * x * 0.32 * (1 + 0.5 * h[i]) + h[i] * 0.3 + 0.12 * Math.sin(TAU * 1310 * i / sr + 2 * Math.sin(TAU * 31 * i / sr)); } return level(loop(squash(b, 1.8), sr), 0.2); }],
  // away it goes: the cough of the tube, half a breath, the motor catching
  launch: [1, sr => { const b = secs(sr, 1.5); thump(b, sr, 0, 210, 62, 0.02, 0.06, 1.7); puff(b, sr, 0, 0.12, 1500, 500, 0.7, 0.002, 0.03, 1); ring(b, sr, 0, LATCH, 0.5, 0.8); puff(b, sr, 0.1, 0.05, 3200, 1800, 0.6, 0.001, 0.01, 0.9); puff(b, sr, 0.1, 1.35, 3800, 420, 0.5, 0.05, 0.3, 1, LOW); puff(b, sr, 0.1, 1.2, 5200, 1100, 0.8, 0.04, 0.22, 0.45); crumbs(b, sr, 0.1, 0.8, 60, 700, 3600, 0.002, 0.45); return loud(b, sr); }],
  // your lock on it: a growl that climbs; and once locked, the steady note
  growl: [1, sr => { const h = []; for (let j = 1; j <= 22; j++) { const f = 96 * j; h.push(1 / (1 + ((f - 430) / 160) ** 2) + 0.9 / (1 + ((f - 1250) / 220) ** 2) + 0.05); } const b = wheel(sr, 96, h, [24, 0.88, 1.5]), w = level(loop(puffed(sr, 1.4, 900, 0.7), sr), 0.05); for (let i = 0; i < b.length; i++) b[i] += (w[i] || 0) * (0.5 + 0.5 * Math.cos(TAU * 24 * i / sr)); return b; }],
  solid: [1, sr => wheel(sr, 768, [1, 0.5, 0.5, 0.35, 0.2], [48, 0.16])],
  // its lock on you: radar as a receiver plays it, dry pulses 430 times a second. 0: a short burst, 1: locked, higher and longer
  radar: [2, (sr, i) => { const T = i ? 0.078 : 0.05, b = secs(sr, T + 0.012), n = Math.floor(sr / (i ? 545 : 430)); for (let j = 0; j < T * sr; j += n) ring(b, sr, j / sr, [[1650, 0.0007, 1], [2950, 0.0005, 0.9], [4300, 0.0003, 0.5]], 1); return loud(headset(b, sr, 1.8), sr); }],
  // a missile on its way to you: a hammer on a buzzer
  hammer: [1, sr => { const b = secs(sr, 0.085); note(b, sr, 0, 0.075, 575, 505, 1, { a: 0.001, d: 0.045, harm: [0.45, 1, 0.2, 0.8, 0.15, 0.5, 0, 0.3, 0, 0.25], am: [128, 0.55] }); thump(b, sr, 0, 420, 210, 0.006, 0.014, 1.2); ring(b, sr, 0, [[2400, 0.004, 1], [3600, 0.003, 0.7]], 1.1); return loud(headset(b, sr, 1.6), sr); }],
  // the edge. 0: a round knock on wood, 1: the same knuckle, harder; 2: outside, two notes falling; 3: outside but on the way back, two notes rising, rounder
  edge: [4, (sr, i) => {
    const b = secs(sr, i < 2 ? 0.4 : 0.36); if (i === 0) { ring(b, sr, 0, [[311, 0.075, 1], [624, 0.035, 0.4], [1240, 0.02, 0.6], [1960, 0.011, 0.35]]); puff(b, sr, 0, 0.02, 1500, 1200, 1.5, 0.0005, 0.003, 0.3); }
    if (i === 1) { ring(b, sr, 0, [[311, 0.07, 0.9], [624, 0.05, 0.8], [936, 0.035, 0.5], [1240, 0.034, 1], [1960, 0.022, 0.9], [2750, 0.012, 0.6]]); puff(b, sr, 0, 0.02, 2100, 1700, 1.2, 0.0003, 0.003, 0.7); squash(b, 1.7); }
    if (i === 2) for (const [t, f] of [[0, 698], [0.14, 466]]) note(b, sr, t, 0.15, f * 1.03, f * 0.97, 0.7, { a: 0.004, d: 0.03, harm: [1, 0.55, 0.6, 0.3, 0.35, 0.15, 0.2], am: [93, 0.35] }); if (i === 3) for (const [t, f] of [[0, 466], [0.13, 698]]) note(b, sr, t, 0.17, f, f, 0.6, { a: 0.012, d: 0.12, harm: [1, 0.22, 0.05] }); return loud(i === 2 ? headset(b, sr, 1.5) : b, sr);
  }],
  // supply. A missile slides onto its rail and locks; a repair ratchets, turns and settles; guns let off steam
  reload: [1, sr => { const b = secs(sr, 0.75); puff(b, sr, 0, 0.13, 1300, 2300, 1.3, 0.09, 0.02, 0.35); for (let i = 0; i < 5; i++) ring(b, sr, 0.015 + i * 0.024, BOLT, 0.14, 1 + i * 0.04); ring(b, sr, 0.14, LATCH, 1, 1.15); thump(b, sr, 0.14, 210, 110, 0.01, 0.03, 0.8); ring(b, sr, 0.225, LATCH, 1.3, 0.86); ring(b, sr, 0.226, BOLT, 0.7); thump(b, sr, 0.225, 160, 74, 0.014, 0.055, 1.5); note(b, sr, 0.28, 0.42, 340, 1180, 0.09, { a: 0.12, d: 0.16, harm: [1, 0.4, 0.2] }); return loud(b, sr); }],
  repair: [1, sr => { const b = secs(sr, 0.95); for (let i = 0; i < 6; i++) { ring(b, sr, i * 0.037, BOLT, 0.5, 0.62 + i * 0.03); ring(b, sr, i * 0.037, [[760, 0.006, 1]], 0.4); } note(b, sr, 0.25, 0.32, 230, 410, 0.26, { a: 0.03, d: 0.05, harm: [1, 0.5, 0.4, 0.3, 0.2, 0.15], am: [46, 0.35] }); ring(b, sr, 0.58, LATCH, 0.7, 0.75); thump(b, sr, 0.58, 150, 84, 0.012, 0.05, 1.1); note(b, sr, 0.6, 0.34, 196, 294, 0.13, { a: 0.08, d: 0.2, harm: [1, 0.35, 0.15] }); return loud(b, sr); }],
  steam: [1, sr => { const b = secs(sr, 0.6); ring(b, sr, 0, BOLT, 0.5, 1.2); puff(b, sr, 0.005, 0.55, 5200, 3000, 0.7, 0.012, 0.12, 0.7); return loud(b, sr); }],
  // you are down: the arc, the pack dying, the last turn of the motors
  dying: [1, sr => { const b = secs(sr, 1.6); thump(b, sr, 0, 160, 48, 0.03, 0.12, 1.4); for (let i = 0; i < 26; i++) puff(b, sr, 0.02 + 1.1 * (i / 26) ** 1.4 + R() * 0.02, 0.03, rr(2500, 6000), 1800, 0.8, 0.0002, rr(0.002, 0.009), rr(0.2, 0.8) * (1 - i / 30)); note(b, sr, 0.03, 1.45, 620, 46, 0.42, { a: 0.02, d: 0.7, harm: [1, 0.7, 0.45, 0.35, 0.2, 0.2, 0.1], am: [27, 0.5], vib: [7, 0.03] }); return loud(b, sr); }],
  // the rival going down: its fans run away, stagger and fall; and then the branches it takes with it
  fallen: [1, sr => { const b = secs(sr, 1.9), h = [0.5, 0.25, 0.2, 0.3, 1, 0.2, 0.15, 0.2, 0.25, 0.55, 0.1, 0.1, 0.1, 0.1, 0.3]; for (const [k, v] of [[1, 1], [1.043, 0.7]]) coarse(b, sr, (q, r) => note(q, r, 0, 1.85, 92 * k, 21 * k, v * 0.5, { a: 0.03, d: 0.6, harm: h, vib: [5.3 * k, 0.06], am: [13, 0.55], arc: 0.35 })); puff(b, sr, 0, 1.8, 1500, 260, 0.8, 0.05, 0.6, 0.35); return loud(b, sr); }],
  branches: [2, sr => { const b = secs(sr, 1.9); for (let i = 0; i < 8; i++) { const t = 1.15 * (i / 8) ** 0.8 + R() * 0.07, v = rr(0.35, 0.8), r = rr(0.6, 1.3); ring(b, sr, t, [[410, 0.02, 1], [930, 0.012, 0.9], [1850, 0.006, 0.7], [3300, 0.003, 0.5]], v, r); puff(b, sr, t, 0.05, 2600, 1100, 0.7, 0.0003, 0.008, v); puff(b, sr, t + 0.01, 0.3, 3600, 2200, 0.5, 0.03, 0.07, v * 0.45); } thump(b, sr, 1.22, 120, 47, 0.03, 0.1, 1.8); puff(b, sr, 1.22, 0.3, 600, 240, 0.6, 0.002, 0.07, 1); fall(b, sr, 1.25, 1.85, 0.6); return loud(b, sr); }],
  // back in the air: relays, then the coils taking the load. And the rival's, big and low
  wake: [1, sr => { const b = secs(sr, 0.9); ring(b, sr, 0, BOLT, 0.5, 0.9); ring(b, sr, 0.09, BOLT, 0.4, 1.1); note(b, sr, 0.1, 0.65, 130, 520, 0.3, { a: 0.2, d: 0.25, harm: [1, 0.4, 0.35, 0.2, 0.1] }); thump(b, sr, 0.1, 110, 70, 0.02, 0.08, 0.7); return loud(b, sr); }],
  rise: [1, sr => { const b = secs(sr, 1.5); for (const k of [1, 1.03]) coarse(b, sr, (q, r) => note(q, r, 0, 1.45, 16 * k, 44 * k, 0.4, { a: 0.7, d: 0.5, harm: [0.5, 0.2, 0.2, 0.3, 1, 0.2, 0.1, 0.1, 0.2, 0.5, 0.1, 0, 0, 0, 0.25] })); puff(b, sr, 0, 1.45, 300, 1500, 0.8, 0.7, 0.25, 0.3); return loud(b, sr); }],
  // three, two, one; and go
  count: [2, (sr, i) => { const b = secs(sr, i ? 1.3 : 0.6); if (i) { bell(b, sr, 0, 392, 0.26, 1); bell(b, sr, 0, 587.3, 0.24, 0.7); bell(b, sr, 0, 196, 0.3, 0.8); thump(b, sr, 0, 130, 55, 0.02, 0.12, 1.5); } else { bell(b, sr, 0, 196, 0.13, 1); thump(b, sr, 0, 120, 70, 0.015, 0.05, 0.8); } return loud(b, sr); }],
  // over: 0 won, 1 lost. The notes of the windows, slowly
  phrase: [2, (sr, i) => { const b = secs(sr, 3), P = i ? [[0, 329.6, 0.35, 0.8], [0.34, 293.7, 0.35, 0.75], [0.68, 246.9, 0.6, 0.8], [0.7, 164.8, 0.75, 0.9]] : [[0, 293.7, 0.3, 0.75], [0.2, 392, 0.3, 0.8], [0.4, 493.9, 0.35, 0.8], [0.62, 587.3, 0.7, 0.9], [0.64, 392, 0.7, 0.55], [0.64, 196, 0.75, 0.8]]; for (const [t, f, d, v] of P) bell(b, sr, t, f, d, v); return loud(b, sr); }]
};
function puffed(sr, t, f, q) { const b = secs(sr, t); puff(b, sr, 0, t, f, f, q, 0.0001, 99, 1); return b; }
function blast(b, sr, v) { thump(b, sr, 0, 1000, 180, 0.0022, 0.005, 1.4 * v); puff(b, sr, 0, 0.6, 4600, 240, 0.5, 0.0006, 0.08, 1.7 * v, LOW); puff(b, sr, 0.004, 1.3, 820, 95, 0.6, 0.004, 0.18, 1.2 * v, LOW); thump(b, sr, 0.001, 140, 41, 0.045, 0.2, 1.7 * v); squash(b, 2.7); puff(b, sr, 0, 0.03, 2600, 1300, 0.5, 0.0001, 0.0026, 1.1, HIGH); }
// the roll of it between the trees: a dozen lumps, each later one lower and softer
function rumble(b, sr, t0, len, v) { coarse(b, sr, (q, r) => { lumps(q, r, t0, len, v); puff(q, r, t0, len - t0, 1500, 300, 0.5, 0.05, 0.42, 0.075 * v); }); }
function lumps(b, sr, t0, len, v) { for (let i = 0; i < 12; i++) { const k = (i + R() * 0.8) / 12, t = t0 + (len * 0.62) * k ** 1.25; puff(b, sr, t, Math.min(0.9, len - t), 620 - 380 * k, 170 - 60 * k, 0.6, rr(0.03, 0.08), rr(0.1, 0.2), v * 0.36 * (1 - k) ** 1.2 + 0.015 * v, LOW); } }
// what comes down after it: splinters first, then leaves and drops
function fall(b, sr, t0, t1, v) { crumbs(b, sr, t0, t1, 90, 700, 4600, 0.005, 0.34 * v, 1.3); for (let i = 0; i < 34; i++) { const k = R(); puff(b, sr, t0 + (t1 - t0 - 0.06) * k, 0.05, rr(2600, 6500), 2200, 0.8, 0.003, rr(0.004, 0.014), 0.2 * v * (1 - k) * R()); } }
const pair = (o, sr) => { const m = o.map(b => loud(b.slice(), sr)), k = o.map((b, i) => { let e = 0, f = 0; for (let j = 0; j < sr * 0.3; j++) { e += b[j] * b[j]; f += m[i][j] * m[i][j]; } return Math.sqrt(f / e); }), g = Math.min(...k); for (const b of o) for (let j = 0; j < b.length; j++) b[j] *= g * Math.min(1, (b.length - j) / 500); return o; };

// ---------------------------------------------------------------- playing them
export class Noises {
  constructor(sound) {
    const s = this.s = sound, c = this.c = s.c, sr = c.sampleRate, G = s.G, F = s.F; this.b = {}; for (const id in MAKE) { const [n, f] = MAKE[id]; this.b[id] = Array.from({ length: n }, (_, i) => { const x = f(sr, i); if (!Array.isArray(x)) return s.buf(x); const a = c.createBuffer(2, x[0].length, sr); x.forEach((d, k) => a.copyToChannel(d, k)); return a; }); }
    this.out = G(0, s.mix); this.cue = G(0, s.top); this.open = false;
    // the trees throwing a shot back: a few clear ones, then a dark blur. Heard only in a fight
    const T = 1.3, ir = c.createBuffer(2, Math.ceil(T * sr), sr), hits = [[[0.047, 0.5], [0.121, 1], [0.196, 0.55], [0.322, 0.42], [0.47, 0.22]], [[0.063, 0.42], [0.143, 0.6], [0.171, 0.95], [0.268, 0.5], [0.395, 0.3]]]; for (let k = 0; k < 2; k++) { const b = new Float32Array(ir.length); for (const [t, v] of hits[k]) puff(b, sr, t, 0.05, 2600 - 3400 * t, 900 - 900 * t, 0.5, 0.0015, 0.005, v, LOW); puff(b, sr, 0.03, T - 0.03, 1700, 320, 0.5, 0.06, 0.24, 0.13); let e = 0; for (const v of b) e += v * v; e = 1 / Math.sqrt(e); for (let i = 0; i < b.length; i++) b[i] *= e; ir.copyToChannel(b, k); }
    const echo = c.createConvolver(); echo.normalize = false; echo.buffer = ir; echo.connect(this.back = G(0, this.out)); this.echo = G(MIX.slap, echo); this.far = G(0.42, echo);
    // strips that are always there. A sound without a place goes straight into one of them: a single node a shot
    this.guns = G(MIX.gun, this.out); this.guns.connect(this.echo); this.side = [-0.2, 0.2].map(v => { const p = c.createStereoPanner(); p.pan.value = v; p.connect(this.guns); return p; });
    this.edgeP = c.createStereoPanner(); this.edgeP.connect(this.cue); this.edgeG = G(0, this.edgeP); this.radarG = G(0, this.cue); this.hammerG = G(0, this.cue);
    // the rival: everything it makes comes from one place, through one filter
    this.foeP = s.spot(this.out, 5); this.foeF = F('lowpass', 8000, 0.3, this.foeP); this.foeW = G(0, this.echo); this.foeF.connect(this.foeW); this.foeGunG = G(0, this.foeF); this.howlG = G(0, this.foeF); this.rushG = G(0, this.foeF); this.rushF = F('bandpass', 700, 0.7, this.rushG); this.turn = { eye: { g: G(0, this.foeF), src: null }, drive: { g: G(0, this.guns), src: null }, growl: { g: G(0, this.cue), src: null }, solid: { g: G(0, this.cue), src: null } };
    const N = 24, re = new Float32Array(N), im = new Float32Array(N); for (let h = 1; h < N; h++) { const m = h / BLADES, v = Number.isInteger(m) ? 1 / m ** 1.35 : h < 3 ? 0.3 : 0.07; re[h] = v * Math.cos(h * 2.1); im[h] = v * Math.sin(h * 2.1); } this.wave = c.createPeriodicWave(re, im, { disableNormalization: true }); this.fanG = [0, 1, 2, 3].map(() => G(0, this.howlG));
    // places for the rest: bursts, wood, knocks. Level falls with the root of the distance here and a little more than that before it, so the echo of a far one stays and the thing itself goes
    this.slots = Array.from({ length: SLOTS }, () => { const p = s.spot(this.out, 5); p.distanceModel = 'exponential'; p.rolloffFactor = 0.5; const g = G(0, p), f = F('lowpass', 9000, 0.3, g), o = { p, g, f, src: null, r: 1, pri: 0, end: 0, who: null, off: null }; g.connect(this.far); o.off = e => { if (e.target === o.src) o.src = null; }; return o; });
    this.tubes = Array.from({ length: TUBES }, () => { const p = s.spot(this.out, 5); const g = G(0, p), f = F('lowpass', 5000, 0.3, g); return { p, g, f, src: null, m: null, d: 0, v: 0 }; });
    this.live = new Array(40).fill(null); this.li = 0; this.loops = []; this.eyeAt = [0, 0, 0]; this.at3 = [0, 0, 0]; this.F = null; this.slow = 1; this._zero();
  }
  _zero() { this.fire = this.deaf = this.hold = this.hush = this.calm = this.edgeV = this.hid = this.foeV = 0; this.foeD = -1; this.edgeL = 99; this.edgeT = this.radarT = this.hammerT = 0; this.odd = 0; this.heldFor = this.lockFor = 0; this.beat = [{ t: -1, e: -1, gap: 0.0714 }, { t: -1, e: -1, gap: 0.107 }]; this.last = -1; this.frozen = false; this.overT = -1; this.overFor = 0; this.after = this.woodT = 0; }

  begin(fight) {
    this.F = fight; this._zero(); const c = this.c, now = c.currentTime, s = this.s;
    this.fans = this.fanG.map((g, i) => { const o = c.createOscillator(); o.setPeriodicWave(this.wave); o.frequency.value = 20; o.detune.value = [-7, 5, 9, -4][i]; o.connect(g); o.start(); this.loops.push(o); return o; }); this.loops.push(s.run(s.pink, this.rushF));
    this.back.gain.cancelScheduledValues(now); this.back.gain.setTargetAtTime(1, now + 1.4, 0.05);      // what still rings of the last fight dies unheard during the count
  }
  end() { const now = this.c.currentTime; this._cut(); for (const x of this.loops) x.stop(now + 0.05); this.loops.length = 0; this.back.gain.cancelScheduledValues(now); this.back.gain.setTargetAtTime(0, now, 0.008); this.F = null; this._zero(); this._rest(); const s = this.s; s.pace = this.slow = 1; s.duck = s.hold = s.give = 0; s.worn.fill(0); }
  // everything that goes on by itself, down to nothing
  _rest() { const go = (g, v, t) => this.s.go(g.gain, v, t || 0.02); for (const g of this.fanG) go(g, 0); go(this.howlG, 0); go(this.rushG, 0); go(this.foeGunG, 0); for (const id in this.turn) this._loop(id, 0, 1); for (const t of this.tubes) this._free(t); }
  // something that goes round and round (eye, drive, growl, solid): there only while it is heard
  _loop(id, v, rate, tc = 0.02) { const o = this.turn[id]; if (v > 0) { if (!o.src) { o.src = this.s.run(this.b[id][0], o.g, rate); o.src.playbackRate._v = rate; } else this.s.go(o.src.playbackRate, rate, 0.02, 0.005); } else if (o.src) { o.src.stop(this.c.currentTime + tc * 8); o.src = null; } this.s.go(o.g.gain, v, tc); }
  // silence, now: what is playing is over, not held back
  _cut() { const now = this.c.currentTime; if (this.open) { this.open = false; for (const g of [this.out, this.cue]) { g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(0, now, 0.008); } } for (let i = 0; i < 40; i++) if (this.live[i]) { this.live[i].stop(now + 0.05); this.live[i] = null; } for (const o of this.slots) if (o.src) { o.src.stop(now + 0.05); o.src = null; o.end = 0; } }
  _open() { if (this.open) return; this.open = true; const now = this.c.currentTime; for (const g of [this.out, this.cue]) g.gain.setTargetAtTime(1, now + 0.055, 0.008); }

  // ---- one sound
  // straight into a strip. wait: seconds. sag: its pitch follows slow motion
  _go(b, to, rate = 1, wait = 0, sag = true) { const x = this.c.createBufferSource(); x.buffer = b; x._r = sag ? rate : 0; x.playbackRate.value = sag ? rate * this.slow : rate; x.connect(to); x.start(this.c.currentTime + wait); this.live[this.li] = x; this.li = (this.li + 1) % 40; return x; }
  _any(id, n = this.b[id].length, from = 0) { return this.b[id][from + Math.floor(R() * n)]; }
  // at a place: farther is later, softer and duller; behind wood duller still. near: metres to which it stays as loud. pri: a higher one may push out a lower one. who: goes along with that fighter
  _at(b, x, y, z, vol, near, rate = 1, pri = 1, who = null, wait = 0, skip = 0) {
    const c = this.c, now = c.currentTime, e = this.eyeAt, d = Math.hypot(x - e[0], y - e[1], z - e[2]), L = this.slots; let o = null; for (const a of L) if (!a.src) { o = a; break; } if (!o) for (const a of L) if (a.pri < pri && (!o || a.end < o.end)) o = a; if (!o) return; if (o.src) o.src.stop(now);
    let hid = 1; if (pri > 0 && d > 3 && this.F) { const p = this.at3; p[0] = x; p[1] = y; p[2] = z; if (!this.F.clear(e, p)) hid = 0.4; } o.f.frequency.setValueAtTime(clamp(19000 * hid / (1 + d / 9), 300, 19000), now); o.g.gain.setValueAtTime(vol * Math.min(1, near / Math.max(d, 0.1)) ** 0.65 * (hid < 1 ? 0.8 : 1), now); o.p.refDistance = near; this.s.at(o.p, x, y, z);
    const s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = rate * this.slow; s.connect(o.f); s.onended = o.off; const at = now + wait + d / SOUND; s.start(at, skip); o.src = s; o.r = rate; o.pri = pri; o.end = at + b.duration / rate; o.who = who;
  }
  // rounds come with the pictures; an ear hears a sixtieth of a second. So each is set to where the last one and the pace of the gun say it should be, at most a frame later
  _pace(k, gap0) { const B = this.beat[k], now = this.c.currentTime, g = now - B.e; let at = now; if (g < 0.2) { B.gap += (g - B.gap) * 0.25; at = clamp(B.t + B.gap, now, now + 0.02); } else B.gap = gap0; B.e = now; B.t = at; return at - now; }
  // a sound that repeats: seconds until its next stroke if that falls in this picture, else -1
  _due(id, gap) { const now = this.c.currentTime; let t = this[id]; if (t < now - 0.1) t = now; if (t > now + gap) t = now + gap; this[id] = t; if (t > now + LEAD) return -1; const at = Math.max(t, now); this[id] = at + gap; return at - now; }
  _tube(m) { let o = null; for (const t of this.tubes) { if (t.m === m) return t; if (!t.m && !t.src) o = o || t; } if (!o) return null; o.m = m; o.src = this.s.run(this.b.roar[0], o.f); o.d = 0; o.v = 0; return o; }
  _free(t) { t.m = null; if (t.src) { t.src.stop(this.c.currentTime + 0.12); t.src = null; } this.s.go(t.g.gain, 0, 0.025); }

  // ---- what the rules tell (js/fight/fight.js)
  event(e) {
    const F = this.F; if (!F) return; const me = F.me, foe = F.foe, mine = e.who === me, b = this.b, P = foe.quad.p, E = this.eyeAt;
    switch (e.is) {
      case 'round': if (mine) { this.fire = 1; const h = me.heat, k = h < 0.4 ? 0 : h < 0.75 ? 4 : 8; let i; do i = Math.floor(R() * 4); while (i === this.last); this.last = i; this.odd ^= 1; this._go(b.gun[k + i], this.side[this.odd], (1 + 0.1 * h * h) * rr(0.98, 1.02) * (this.odd ? 1.012 : 0.988), this._pace(0, 0.0714)); } else this._go(this._any('foeGun'), this.foeGunG, rr(0.98, 1.02), this._pace(1, 0.107) + foe.dist / SOUND); break;
      case 'strike': { const d = Math.hypot(e.p[0] - E[0], e.p[1] - E[1], e.p[2] - E[2]); if (d < 45 && this.c.currentTime > this.woodT + 0.06) { this.woodT = this.c.currentTime; this._at(this._any(e.mat === 'stone' || e.mat === 'ice' ? 'stone' : e.mat === 'snow' ? 'crump' : 'wood'), e.p[0], e.p[1], e.p[2], MIX.wood, 5, rr(0.85, 1.15), 0); } break; }
      case 'knock': if (e.v > 0.8) this._at(this._any('clank'), P[0], P[1], P[2], clamp(e.v / 6, 0.15, 1), 5, rr(0.9, 1.1), 0); break;
      case 'hurt':
        if (mine) { if (e.how === 'missile') { this._one(b.slam[0], MIX.slam); this._deafen(1); } else { this._one(this._any('struck'), MIX.knock, rr(0.94, 1.06)); this.deaf = Math.max(this.deaf, 0.16); } }
        else if (e.how === 'missile') this._cue(b.tick[3], MIX.tick * 1.25); else { this._cue(b.tick[Math.floor(R() * 3)], MIX.tick, 0.94 + 0.24 * (1 - foe.hull / 100)); this._go(this._any('clank'), this.foeGunG, rr(1.1, 1.4), foe.dist / SOUND); } break;
      case 'shield': if (mine) this._one(b.dull[0], 0.8, 0.7); else this._cue(b.dull[0], MIX.tick); break;
      case 'jam': if (mine) this._go(b.jam[0], this.guns, 1); else this._go(b.jam[0], this.foeGunG, 0.8, foe.dist / SOUND); break;
      case 'cool': if (mine) this._go(b.ready[0], this.guns, 1); break;
      case 'locking': if (!mine) this.radarT = 0; break;
      case 'locked': if (!mine) this.radarT = 0; break;
      case 'launch': if (mine) this._one(b.launch[0], MIX.launch); else { this.hammerT = 0; this._at(b.launch[0], P[0], P[1], P[2], MIX.launch * 1.3, 8, 0.86, 2, foe); } break;
      // you made it through and it has nowhere to go but the gap: hold your breath until it gets there
      case 'shaken': if (mine) { const m = e.m, w = e.w.c, t = clamp((Math.hypot(m.p[0] - w[0], m.p[1] - w[1], m.p[2] - w[2]) - 0.7) / Math.max(m.v, 3), 0.12, 1.4); this.hold = t + 0.25; this.after = this.c.currentTime + t; this._one(b.draw[0], 0.75, 1 / t); } break;
      case 'boom': this._boom(e, e.m.at === me, me, foe); break;
      case 'supply': if (mine) this._supply(e.got); break;
      case 'count': this._cue(b.count[0], MIX.count, 1, this.open ? 0 : 0.07); break;      // the first one waits until the strips are open
      case 'go': this._cue(b.count[1], MIX.count * 1.15); break;
      case 'crash': if (!mine) this._at(this._any('branches'), P[0], P[1], P[2], 1, 6, rr(0.95, 1.1), 1, foe); break;
      case 'down': if (mine) this._one(b.dying[0], 1, 1, 0.05); else { this._at(this._any('boom'), P[0], P[1], P[2], MIX.boom * 0.8, 6, 1.22, 2, null, e.how === 'missile' ? 0.16 : 0); this._at(b.fallen[0], P[0], P[1], P[2], 1.5, 8, 1, 2, foe, 0.05); this._at(this._any('branches'), P[0], P[1], P[2], 1.2, 7, 1, 2, foe, 0.45); } break;
      case 'back': if (mine) this._one(b.wake[0], 0.5); else { this.foeD = -1; this._at(b.rise[0], P[0], P[1], P[2], 1, 9, 1, 1, foe); } break;
      case 'over': this._cue(b.phrase[mine ? 0 : 1], MIX.phrase, 1, 1.7); break;
    }
  }
  // one with a loudness of its own: yours, on board; or a cue, over everything and not slowed
  _one(b, v, rate = 1, wait = 0, to = this.out) { const g = this.s.G(v, to); this._go(b, g, rate, wait, to === this.out).onended = () => g.disconnect(); }
  _cue(b, v, rate = 1, wait = 0) { this._one(b, v, rate, wait, this.cue); }
  // a burst close by: the ear shuts, and rings
  _deafen(k) { this.deaf = Math.max(this.deaf, k); if (k > 0.5) this._cue(this.b.ring[0], MIX.ring * k, 1, 0.03); }
  _boom(e, atMe, me, foe) {
    const p = e.p, E = this.eyeAt, d = Math.hypot(p[0] - E[0], p[1] - E[1], p[2] - E[2]), b = this.b;
    if (e.why === 'window' && atMe) { this._one(this._any('best'), MIX.best * clamp(1.25 - d / 40, 0.5, 1.15), rr(0.97, 1.03)); this._cue(b.relief[0], MIX.relief, 1, 0.42); this.hold = Math.min(this.hold, 0.12); this.calm = 3.2; this.deaf = Math.max(this.deaf, 0.22); return; }
    const spent = e.why === 'spent'; this._at(this._any('boom'), p[0], p[1], p[2], MIX.boom * (spent ? 0.5 : 1), 6, (spent ? 1.35 : 1) * rr(0.94, 1.06), 3); if (d < 8) this._deafen(clamp(1.15 - d / 8, 0, 1));
  }
  // what a window gave, one after the other; after the burst if a missile is about to go off in it
  _supply(got) { const now = this.c.currentTime; let t = Math.max(0.1, this.after > now ? this.after - now + 0.75 : 0); const b = this.b, v = MIX.works; if (got.includes('cool')) { this._cue(b.steam[0], v * 0.6, 1, t); t += 0.16; } if (got.includes('missile')) { this._cue(b.reload[0], v, 1, t); t += 0.42; } if (got.length > (got.includes('cool') ? 1 : 0) + (got.includes('missile') ? 1 : 0)) this._cue(b.repair[0], v * 0.85, 1, t); }

  // ---- every picture, also in free flight (fight null) for the edge of the area, and behind the title (flight null). still: 1 plays, 0 paused
  frame(dt, fight, flight, eye, yaw, fpv, still) {
    const s = this.s, F = this.F, E = this.eyeAt; E[0] = eye[0]; E[1] = eye[1]; E[2] = eye[2]; if (!still || !flight) { this._cut(); if (F) this._rest(); s.duck = s.hold = s.give = 0; s.go(s.ear.frequency, 20000, 0.02, 0.02); this.deaf = 0; this.edgeT = 0; this.edgeL = 99; return; } this._open(); this.give = 0;
    if (!this.frozen) this._edge(dt, flight, eye, yaw); this.deaf = Math.max(0, this.deaf - dt / 1.25); s.go(s.ear.frequency, 20000 * 0.016 ** Math.min(1, this.deaf * 1.15), this.deaf > 0.9 ? 0.006 : 0.03, 0.02); if (!F || F !== fight) { s.give = this.give; return; }
    const me = F.me, foe = F.foe, over = F.state === 'over'; if (over && F.overT === this.overT) this.frozen = true; this.overT = over ? F.overT : -1; if (over && (this.overFor += dt) > 1.3) this.give = MIX.give.phrase; if (this.frozen) { this._rest(); s.hold = Math.min(1, s.hold + dt * 2.5); s.duck = s.give = 0; return; }      // the page after a fight: the world stands still, so its motors must not drone on
    // slow motion: everything in the air sinks in pitch with it, also what is already playing
    const w = F.rate < 1 ? F.rate ** 0.6 : 1; if (Math.abs(w - this.slow) > 0.002) { this.slow += (w - this.slow) * Math.min(1, dt * 8); if (Math.abs(w - this.slow) < 0.004) this.slow = w; for (const x of this.live) if (x && x._r) s.go(x.playbackRate, x._r * this.slow, 0.02, 0.004); for (const o of this.slots) if (o.src) s.go(o.src.playbackRate, o.r * this.slow, 0.02, 0.004); } s.pace = this.slow;
    this.fire = Math.max(0, this.fire - dt * 3.2); this.hold = Math.max(0, this.hold - dt); this.calm = Math.max(0, this.calm - dt); this.hush = this.hold > 0 ? Math.min(1, this.hush + dt * 12) : Math.max(0, this.hush - dt / 1.9); s.hold = MIX.room + (0.75 - MIX.room) * this.hush; s.duck = this.hold > 0 ? 0.8 : this.fire > 0.05 ? 0.75 * Math.min(1, this.fire * 1.6) : this.calm > 0 ? -0.7 * Math.min(1, this.calm / 1.5) : 0; for (let i = 0; i < 4; i++) s.worn[i] = 1 - me.parts.prop[i];
    this._foe(dt, F, eye, yaw); this._missiles(dt, F, eye); this._locks(dt, me, foe); s.give = this.give; this._passing(F, eye); this._loop('drive', me.firing ? MIX.drive * (1 + 1.6 * me.heat) : 0, (0.8 + 0.55 * me.heat) * this.slow, me.firing ? 0.03 : 0.08); for (const o of this.slots) if (o.src && o.who) s.at(o.p, o.who.p[0], o.who.p[1], o.who.p[2]);
  }
  // the rival's machine: four rotors, each at its own real speed, so they beat against each other
  _foe(dt, F, eye, yaw) {
    const s = this.s, f = F.foe, q = f.quad, p = f.flight.pose.p, x = p[0] - eye[0], y = p[1] - eye[1], z = p[2] - eye[2], d = Math.hypot(x, y, z), go = (a, v, t, e) => s.go(a, v, t, e), on = f.flight.state === 'lost' ? 0 : 1; if (this.foeD >= 0) this.foeV += (clamp((d - this.foeD) / Math.max(dt, 0.004), -45, 45) - this.foeV) * Math.min(1, dt * 9); else this.foeV = 0; this.foeD = d; s.at(this.foeP, p[0], p[1], p[2]);
    this.hid += ((F.me.sees ? 0 : 1) - this.hid) * Math.min(1, dt * 7); const back = clamp((x * Math.sin(yaw) + z * Math.cos(yaw)) / Math.max(d, 0.5), 0, 1); go(this.foeF.frequency, 9500 / (1 + d / 22) * 0.11 ** this.hid * (1 - 0.6 * back), 0.04, 0.03); go(this.foeW.gain, 0.3 * Math.min(1, 6 / d), 0.08, 0.05); const k = SOUND / (SOUND + this.foeV * DOPPLER) * this.slow, v = q.v, sp = Math.hypot(v[0], v[1], v[2]); let all = 0;
    for (let i = 0; i < 4; i++) { const w = q.mw[i] / q.d.fullW; all += w / 4; go(this.fans[i].frequency, Math.max(2, q.mw[i] / TAU * DEEP * k), 0.02, 0.002); go(this.fanG[i].gain, 0.2 * w ** 0.8 * (0.55 + 0.6 * q.u[i]), 0.03); }
    const low = on * MIX.howl * (1 - 0.7 * this.hush); go(this.howlG.gain, low * (1 + 0.02 * sp) * (1 - 0.25 * this.hid) * (1 + 0.3 * back), 0.05); go(this.rushG.gain, low * 1.7 * all ** 1.3 * (0.6 + 0.045 * sp), 0.05); go(this.rushF.frequency, (420 + 1500 * all + 22 * sp) * k, 0.05, 0.02);
    // the eye and the guns carry farther than the fans: you must hear them coming
    const far = (Math.max(d, 5) / 5) ** 0.35, c = f.charge; this._loop('eye', c > 0 ? on * MIX.eye * far * (f.firing ? 0.35 : c) : 0, (0.75 + 1.9 * c * c) * k); go(this.foeGunG.gain, MIX.foeGun * far, 0.05);
  }
  _missiles(dt, F, eye) {
    const s = this.s, L = F.missiles; for (const t of this.tubes) if (t.m && (t.m.dead || !L.includes(t.m))) this._free(t);
    for (const m of L) { const t = this._tube(m); if (!t) continue; const d = Math.hypot(m.p[0] - eye[0], m.p[1] - eye[1], m.p[2] - eye[2]), at = m.at.me; if (t.d) t.v += (clamp((d - t.d) / Math.max(dt, 0.004), -45, 45) - t.v) * Math.min(1, dt * 10); t.d = d; s.at(t.p, m.p[0], m.p[1], m.p[2]); s.go(t.g.gain, MIX.roar * (at ? 1.7 : 1) * Math.min(1, m.age * 6), 0.02); s.go(t.f.frequency, 9000 / (1 + d / 12), 0.04, 0.03); s.go(t.src.playbackRate, (at ? 0.92 : 1.06) * (0.8 + 0.02 * m.v) * SOUND / (SOUND + t.v * DOPPLER) * this.slow, 0.03, 0.004); }
  }
  // who has whom. One warning at a time: a missile in the air says more than a lock
  _locks(dt, me, foe) {
    const s = this.s, b = this.b, m = me.threat, l = me.lock, z = me.locked, Y = MIX.give, give = v => { if (v > this.give) this.give = v; }; if (z) give(Y.own); this.heldFor = z ? this.heldFor + dt : 0; this._loop('growl', l > 0.02 && !z ? MIX.growl * (0.35 + 0.65 * l) * (m ? 0.6 : 1) : 0, 0.8 + 0.75 * l); this._loop('solid', z ? MIX.solid * (this.heldFor > 1.5 ? 0.6 : 1) * (m ? 0.5 : 1) : 0, 1, 0.012);
    if (m && !me.out) { const e = clamp(m.eta, 0, 4), at = this._due('hammerT', clamp(0.075 + e * 0.125, 0.08, 0.5)); s.go(this.hammerG.gain, MIX.hammer * (1.2 - 0.1 * e), 0.02); give(Y.missile); if (at >= 0) this._go(b.hammer[0], this.hammerG, 1.28 - 0.09 * e, at, false); return; }
    const k = foe.lock; this.lockFor = foe.locked ? this.lockFor + dt : 0; if (k > 0.02 && !me.out && me.flying) { give(foe.locked ? Y.locked : Y.locking); s.go(this.radarG.gain, MIX.radar * (foe.locked ? this.lockFor > 1.6 ? 0.55 : 1.05 : 0.5 + 0.5 * k), 0.02); if (foe.locked) { const at = this._due('radarT', 0.088); if (at >= 0) this._go(b.radar[1], this.radarG, (this.trill = !this.trill) ? 1 : 0.8, at, false); } else { const at = this._due('radarT', 0.42 - 0.24 * k); if (at >= 0) { this._go(b.radar[0], this.radarG, 0.95 + 0.15 * k, at, false); this._go(b.radar[0], this.radarG, 1.08 + 0.15 * k, at + 0.075, false); } } }
  }
  // the rival's rounds that go by within two metres, each once: set so that the sample's middle falls when the round is closest
  _passing(F, eye) { for (const r of F.rounds) { if (r.by.me || r.ear === r.id) continue; const p = r.p, v = r.v, sp = Math.hypot(v[0], v[1], v[2]), x = eye[0] - p[0], y = eye[1] - p[1], z = eye[2] - p[2], k = (x * v[0] + y * v[1] + z * v[2]) / sp; if (k > sp * 0.05) continue; r.ear = r.id; if (k < -4) continue; const a = p[0] + v[0] / sp * k - eye[0], b = p[1] + v[1] / sp * k - eye[1], c = p[2] + v[2] / sp * k - eye[2], m = Math.hypot(a, b, c); if (m > 2) continue; const t = k / sp, f = 1 / Math.max(m, 0.3); this._at(this._any('whizz', 4, m < 0.8 ? 0 : 4), eye[0] + a * f, eye[1] + b * f, eye[2] + c * f, MIX.whizz * (m < 0.8 ? 1.5 : 1.05 - 0.3 * m), 3, rr(0.92, 1.08), 1, null, Math.max(0, t - PASS), Math.max(0, PASS - t)); } }
  // the edge of the area: knocks from the side where it is, quicker and harder the nearer; beyond it a call that falls, and rises as soon as you are coming back
  _edge(dt, flight, eye, yaw) {
    const L = flight.left; if (flight.state !== 'fly' || L >= EDGE_AT) { this.edgeT = 0; this.edgeL = 99; this.edgeV = 0; return; } if (this.edgeL < 90 && dt > 0) this.edgeV += (clamp((L - this.edgeL) / dt, -30, 30) - this.edgeV) * Math.min(1, dt * 5); this.edgeL = L; const home = this.edgeV > 0.5, k = clamp(1 - L / EDGE_AT, 0, 1), r = Math.hypot(eye[0], eye[2]) || 1; this.edgeP.pan.value = flight.high ? 0 : clamp((eye[0] * Math.cos(yaw) - eye[2] * Math.sin(yaw)) / r, -1, 1) * 0.75;
    const out = L < 0, at = this._due('edgeT', out ? home ? 0.62 : clamp(0.46 + L * 0.02, 0.3, 0.46) : (1.05 - 0.72 * k) * (home ? 1.6 : 1)), b = this.b.edge; this.s.go(this.edgeG.gain, MIX.edge * (out ? home ? 0.7 : 0.9 : (0.5 + 0.5 * k) * (home ? 0.55 : 1)) * (this.F ? out ? 1.7 : 2.6 : 1), 0.02); if (!home && (out || this.F && k > 0.3)) this.give = MIX.give.edge; if (at < 0) return; if (out) this._go(b[home ? 3 : 2], this.edgeG, 1, at, false); else this._go(b[!home && k > 0.6 ? 1 : 0], this.edgeG, flight.high ? 0.84 : 0.94 + 0.2 * k, at, false);
  }
}
