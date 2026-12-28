// Canopy — js/sound.js: everything you hear, made here out of oscillators and noise (Web Audio), no files.
//
//   four motors (one oscillator each, at its real speed, with the harmonics its blades make) + the hiss of the blades ─┐
//   wind, leaves, video noise ─────────────────────────────────────────────────────────────────────────────────────────┤
//   knocks, the tick of a window ──────────────────────────────────────────────────────────────────────────────────────┼─ limiter ─ soft clip (never above 0.9) ─ volume
//   the jungle: insects round you, birds and frogs somewhere, drips, the stream where it is; with a shared forest echo ┘
//   in winter (`winter`, 0..1: 1 in the winter wood, by the place up the river, where it comes in and goes over 1.4 km) instead of most of that: wind in bare crowns with soft gusts, a rare bird far off, the stream a trickle under its ice
//   before the limiter sits the ear, which a burst close by can dull for a second; warnings and the like (`top`) go in after both, so nothing dulls them or pushes them down
//
// The insects, the stream and each bird's call are worked out once, sample by sample, when the game loads (about a tenth of a second), so they cost next to nothing in flight.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, TAU = Math.PI * 2, R = Math.random, rr = (a, b) => a + (b - a) * R(), PENTA = [0, 2, 4, 7, 9];

// ---------------------------------------------------------------- sounds worked out as samples
// adds one note that slides from f0 to f1. o: harm (strength of each harmonic), vib [Hz, how much], am [Hz, depth], a, d (seconds to rise and fade), arc (bows the slide up)
export function note(b, sr, at, len, f0, f1, amp, o = {}) {
  const n0 = Math.floor(at * sr), n = Math.floor(len * sr), h = o.harm || [1], a = o.a || 0.012, d = o.d || Math.min(0.08, len * 0.5); let ph = 0;
  for (let i = 0; i < n && n0 + i < b.length; i++) { const t = i / sr, k = t / len, f = (f0 * (f1 / f0) ** k) * (1 + (o.arc || 0) * Math.sin(Math.PI * k)) * (o.vib ? 1 + o.vib[1] * Math.sin(TAU * o.vib[0] * t) : 1); ph += f / sr; let s = 0; for (let j = 0; j < h.length; j++) s += h[j] * Math.sin(TAU * ph * (j + 1)); const e = Math.min(1, t / a) * Math.min(1, (len - t) / d); b[n0 + i] += s * amp * e * e * (3 - 2 * e) * (o.am ? 1 - o.am[1] * (0.5 + 0.5 * Math.cos(TAU * o.am[0] * t)) : 1); }
}
// a filter that lets a band round f through, in place
export function band(b, sr, f, q) { const w = TAU * f / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al, c1 = -2 * Math.cos(w) / a0, c2 = (1 - al) / a0, g = al / a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < b.length; i++) { const x = b[i], y = g * (x - x2) - c1 * y1 - c2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; b[i] = y; } return b; }
export const white = n => { const b = new Float32Array(n); for (let i = 0; i < n; i++) b[i] = R() * 2 - 1; return b; };
export function pink(n) { const b = new Float32Array(n); let p = 0, q = 0, r = 0; for (let i = 0; i < n; i++) { const w = R() * 2 - 1; p = 0.99765 * p + w * 0.099; q = 0.963 * q + w * 0.2965; r = 0.57 * r + w * 1.0527; b[i] = (p + q + r + w * 0.1848) * 0.16; } return b; }
export const level = (b, rms) => { let s = 0; for (const v of b) s += v * v; const k = rms / Math.sqrt(s / b.length + 1e-12); for (let i = 0; i < b.length; i++) b[i] *= k; return b; };
// the end folded over the beginning, so it goes round without a seam
export const loop = (b, sr, over = 0.4) => { const m = Math.floor(over * sr), n = b.length - m, o = b.slice(0, n); for (let i = 0; i < m; i++) { const k = i / m; o[i] = b[i] * Math.sqrt(k) + b[n + i] * Math.sqrt(1 - k); } return o; };

const MADE = {
  // a cicada: a narrow hiss, pulsed too fast to count, that swells and sinks
  cicada(sr, f = 5300, rate = 96, secs = 13) { const b = band(band(white(secs * sr), sr, f, 7), sr, f * 1.03, 5); for (let i = 0; i < b.length; i++) { const t = i / sr, p = (t * rate) % 1, s = 0.5 - 0.5 * Math.cos(TAU * t / secs * 2 + 1.2 * Math.sin(TAU * t / secs)); b[i] *= Math.exp(-p * 3.2) * (0.25 + 0.75 * s * s); } return loop(level(b, 0.1), sr); },
  // three crickets, each with its own note and pace
  crickets(sr, secs = 11) { const b = new Float32Array(secs * sr); for (const [f, gap, n, v] of [[4150, 0.71, 4, 1], [4680, 0.93, 3, 0.6], [3870, 1.37, 5, 0.45]]) for (let t = R() * gap; t < secs - 0.3; t += gap * rr(0.94, 1.06)) for (let i = 0; i < n; i++) note(b, sr, t + i * 0.026, 0.017, f, f * 0.985, 0.3 * v * (0.6 + 0.4 * i / n), { a: 0.004, d: 0.009 }); return loop(level(b, 0.06), sr); },
  // air in the crowns, far off
  air(sr, secs = 14) { const b = band(pink(secs * sr), sr, 520, 0.45); for (let i = 0; i < b.length; i++) { const t = i / sr / secs; b[i] *= 0.65 + 0.2 * Math.sin(TAU * t * 2) + 0.15 * Math.sin(TAU * t * 5 + 1); } return loop(level(b, 0.1), sr); },
  // the stream: a soft rush and hundreds of small bubbles, each a note that rises as it dies
  stream(sr, secs = 12) { const n = secs * sr, a = level(band(pink(n), sr, 700, 0.5), 0.05), c = level(band(white(n), sr, 2600, 0.6), 0.016), b = new Float32Array(n); for (let i = 0; i < n; i++) b[i] = a[i] + c[i]; for (let i = 0; i < secs * 46; i++) { const f = 380 * 5 ** R(), l = 0.018 + 14 / f; note(b, sr, R() * (secs - 0.2), l, f, f * rr(1.05, 1.35), 0.1 * R() ** 2, { a: 0.002, d: l * 0.85 }); } return loop(level(b, 0.1), sr); },
  // rain on a roof of leaves: a wide hush, with drops in it that one can tell apart
  rain(sr, secs = 8) { const n = secs * sr, a = level(band(white(n), sr, 3300, 0.3), 0.07), c = level(band(pink(n), sr, 850, 0.5), 0.045), b = new Float32Array(n); for (let i = 0; i < n; i++) b[i] = a[i] + c[i]; for (let i = 0; i < secs * 60; i++) { const f = 700 * 5 ** R(); note(b, sr, R() * (secs - 0.1), 0.012 + 6 / f, f, f * 0.8, 0.12 * R() ** 3, { a: 0.001, d: 0.012 }); } return loop(level(b, 0.1), sr); },
  // leaves brushing past: short grains of hiss, close together
  leaves(sr, secs = 4) { const n = secs * sr, w = band(white(n), sr, 4200, 0.6), v = band(white(n), sr, 1500, 0.8), e = new Float32Array(n); for (let i = 0; i < secs * 70; i++) { const at = Math.floor(R() * n), l = Math.floor(sr * rr(0.004, 0.03)), a = R() ** 2; for (let j = 0; j < l; j++) { const k = (at + j) % n; e[k] += a * Math.exp(-5 * j / l); } } for (let i = 0; i < n; i++) w[i] = (w[i] * 1.6 + v[i] * 0.7) * (0.12 + e[i]); return level(w, 0.12); },
  // a video signal gone: hiss with crackles in it
  snow(sr, secs = 3) { const b = white(secs * sr); let e = 0; for (let i = 0; i < b.length; i++) { if (R() < 40 / sr) e = 1 + R(); e *= 0.9975; b[i] *= 0.35 + e; } return level(b, 0.12); },
  // a frame shaken by a chipped propeller: screws, plates and blade tips, clattering close together
  rattle(sr, secs = 2) { const n = Math.floor(secs * sr), b = new Float32Array(n), kit = [[1180, 0.004, 1], [2350, 0.003, 0.8], [3900, 0.002, 0.5], [640, 0.006, 0.9]]; for (let i = 0; i < secs * 62; i++) { const at = Math.floor((i + R() * 0.7) / (secs * 62) * n), [f, d, v] = kit[Math.floor(R() * 4)], w = TAU * f * rr(0.94, 1.06) / sr, a = v * (0.35 + 0.65 * R()); for (let j = 0; j < d * 6 * sr; j++) b[(at + j) % n] += a * Math.sin(w * j) * Math.exp(-j / (d * sr)); } return level(b, 0.12); },
  // slow unevenness, to move volumes with: -1..1
  wobble(sr, hz, secs = 6) { const n = Math.floor(secs * sr), m = Math.floor(secs * hz), k = Array.from({ length: m }, () => R() * 2 - 1), b = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / n * m, j = Math.floor(x), t = x - j, u = t * t * (3 - 2 * t); b[i] = k[j % m] * (1 - u) + k[(j + 1) % m] * u; } return b; }
};
// the birds and frogs of no particular country: [seconds, how often, how high in the trees, draw(b, sr)]
const CALLS = {
  whistle: [3, 3, 3, (b, s) => { const f = rr(1080, 1320); note(b, s, 0, 0.6, f, f * 1.03, 0.5, { a: 0.14, d: 0.2, harm: [1, 0.04] }); note(b, s, 0.85, 0.95, f * 1.12, f * 1.1, 0.6, { a: 0.1, d: 0.3, am: [15, 0.5], harm: [1, 0.05] }); note(b, s, 2, 0.6, f * 1.02, f * 0.94, 0.42, { a: 0.12, d: 0.35, harm: [1, 0.04] }); }],
  falling: [2.6, 3, 9, (b, s) => { let t = 0; const f = rr(2700, 3300); for (let i = 0; i < 15; i++) { note(b, s, t, 0.085, f * (1 - i * 0.026), f * (1.05 - i * 0.026), 0.5 * (0.5 + 0.5 * Math.min(1, i / 4)), { a: 0.015, d: 0.05, harm: [1, 0.06] }); t += 0.19 - i * 0.006; } }],
  coo: [2.6, 2.5, 6, (b, s) => { const f = rr(380, 470); for (let i = 0; i < 4; i++) note(b, s, i * 0.55 + (i ? 0.12 : 0), 0.32, f, f * 0.94, 0.55, { a: 0.07, d: 0.16, arc: 0.05, harm: [1, 0.12, 0.03] }); }],
  yelp: [2.9, 1.6, 16, (b, s) => { const f = rr(1250, 1500); for (let i = 0; i < 7; i++) note(b, s, i * 0.37, 0.15, f * 1.12, f * 0.74, 0.34, { a: 0.02, d: 0.09, harm: [1, 0.55, 0.3, 0.12] }); }],
  gurgle: [1.9, 1.8, 18, (b, s) => { for (let i = 0; i < 9; i++) note(b, s, i * 0.075, 0.07, 720 + i * 95, 980 + i * 190, 0.3 + i * 0.02, { a: 0.012, d: 0.03, harm: [1, 0.25] }); note(b, s, 0.72, 0.5, 2900, 1150, 0.5, { a: 0.03, d: 0.3, vib: [31, 0.07], harm: [1, 0.15] }); note(b, s, 1.28, 0.22, 640, 560, 0.4, { a: 0.03, d: 0.15, harm: [1, 0.3] }); }],
  trill: [2.4, 2, 10, (b, s) => { const f = rr(3000, 3700); for (let i = 0; i < 26; i++) note(b, s, i * 0.068, 0.036, f * 0.94, f * 1.08, 0.34 * Math.min(1, i / 8) * (i > 21 ? 0.6 : 1), { a: 0.008, d: 0.02 }); }],
  chatter: [1.6, 0.9, 22, (b, s) => { for (let i = 0; i < 9; i++) note(b, s, i * 0.12 + R() * 0.05, 0.07, rr(2000, 2500), rr(1700, 2000), 0.22, { a: 0.006, d: 0.03, am: [115, 0.75], harm: [1, 0.7, 0.5, 0.25] }); }],
  frog: [1.5, 2, 0, (b, s) => { const f = rr(520, 680), n = 2 + Math.floor(R() * 3); for (let i = 0; i < n; i++) note(b, s, i * 0.26, 0.13, f, f * 0.86, 0.5, { a: 0.01, d: 0.05, am: [68, 0.8], harm: [1, 0.6, 0.45, 0.2] }); }],
  peep: [1.2, 2, 0, (b, s) => { const f = rr(2350, 2800); for (let i = 0; i < 3; i++) note(b, s, i * 0.31, 0.06, f, f * 1.03, 0.3, { a: 0.006, d: 0.045 }); }]
};
// who is left in winter: a tit's two thin notes, the second lower; a crow, far off. [seconds, draw(b, sr)]
const COLD = {
  tit: [1.5, (b, s) => { const f = rr(3350, 3900), n = R() < 0.4 ? 2 : 1; for (let i = 0; i < n; i++) { note(b, s, i * 0.72, 0.26, f, f * 0.99, 0.4, { a: 0.03, d: 0.1, harm: [1, 0.03] }); note(b, s, i * 0.72 + 0.31, 0.3, f * 0.81, f * 0.8, 0.36, { a: 0.03, d: 0.16, harm: [1, 0.03] }); } }],
  crow: [1.6, (b, s) => { const f = rr(540, 640), n = 2 + Math.floor(R() * 2); for (let i = 0; i < n; i++) note(b, s, i * 0.44, 0.24, f * 1.08, f * 0.86, 0.45, { a: 0.02, d: 0.1, arc: 0.06, am: [rr(84, 104), 0.75], harm: [1, 0.85, 0.7, 0.55, 0.45, 0.3, 0.2] }); }]
};

// the harmonics of a turning motor with n blades: the blades' own notes strong, what the shaft and the magnets add weak. broken, 0..1: a chipped blade throws it off balance, so it
// growls once a turn, far below its note
function wave(c, n, broken = 0) { const N = 40, re = new Float32Array(N), im = new Float32Array(N), put = (h, v) => { if (h < N) { const a = h * 2.4; re[h] = Math.hypot(re[h], v) * Math.cos(a); im[h] = v * Math.sin(a); } }; for (const [h, v] of [[1, 0.2 + 1.1 * broken], [2, 0.12 + 0.75 * broken], [4, 0.4 * broken], [5, 0.3 * broken], [7, 0.05 + 0.15 * broken], [14, 0.045], [21, 0.02]]) put(h, v); for (let k = 1; k * n < N; k++) put(k * n, [0, 1, 0.62, 0.4, 0.27, 0.19, 0.14, 0.1, 0.07, 0.05, 0.04, 0.03, 0.02, 0.02, 0.01][k] || 0.008); return c.createPeriodicWave(re, im, { disableNormalization: true }); }

export class Sound {
  // c: an AudioContext (or an OfflineAudioContext, to look at what comes out)
  constructor(c = new AudioContext({ latencyHint: 'interactive' })) {
    this.c = c; const G = this.G = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, F = this.F = (type, f, q, to) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; };
    this.master = G(0, c.destination); const clip = c.createWaveShaper(), n = 1025, cv = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1, a = Math.abs(x); cv[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.3 * Math.tanh((a - 0.6) / 0.3)); } clip.curve = cv; clip.connect(this.master);
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -13; lim.ratio.value = 6; lim.knee.value = 10; lim.attack.value = 0.004; lim.release.value = 0.2; lim.connect(this.under = G(1, clip)); this.ear = this.mix = F('lowpass', 20000, 0, lim); this.top = G(1, clip);      // top: above the limiter and the ear
    this.own = G(0, this.mix); this.world = G(1, this.mix); this.fx = G(1, this.mix);              // the craft, the jungle, single sounds
    // what a fight does to all this (js/fight/noises.js sets it before each frame; as it stands here it changes nothing). pace: time runs slower, so all sinks in pitch. duck: jungle and wind step back,
    // 0..1, or come forward (below 0). hold: the motors step back, 0..1. give: everything but `top` gives way, 0..1 (after the limiter, which would fill the gap again). worn: what each propeller has lost, 0..1
    this.pace = 1; this.duck = this.hold = this.give = 0; this.worn = [0, 0, 0, 0]; this.wornAs = [0, 0, 0, 0];
    this.vol = 0.7; this.ready = false; this.deep = this.loud = 1; this.wet = { x: 0, z: 0, d: 1e9, n: 0 }; this.nextCall = 2; this.nextDrip = 1; this.rain = this.night = this.winter = 0; this.t = 0; this.quiet = 1; this.lastTick = 0;
  }
  buf(b) { const a = this.c.createBuffer(1, b.length, this.c.sampleRate); a.copyToChannel(b, 0); return a; }
  run(b, to, rate = 1) { const s = this.c.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(0, R() * b.duration); return s; }
  // move a setting gently to v. A change too small to hear is skipped: that saves most of the work
  go(p, v, tc = 0.03, eps = 0.012) { const l = p._v; if (l !== undefined && Math.abs(v - l) <= eps * Math.abs(l) + 1e-5) return; p._v = v; p.setTargetAtTime(v, this.c.currentTime, tc); }

  // jungle: for where the water is. blades: for the motors
  async begin(jungle, blades = 3) {
    const c = this.c, sr = c.sampleRate, G = this.G, F = this.F, rest = () => new Promise(r => setTimeout(r));
    // ---- the craft ----
    const tone = this.tone = F('lowpass', 2200, 0.5, this.own), chop = this.chop = G(0, this.own); this.osc = []; this.amp = []; this.setBlades(blades);
    const wide = [c.createStereoPanner(), c.createStereoPanner()]; wide[0].pan.value = 0.3; wide[1].pan.value = -0.3; for (const w of wide) w.connect(tone); this.wide = wide;
    for (let i = 0; i < 4; i++) { const o = c.createOscillator(), a = G(0, wide[i < 2 ? 0 : 1]); o.setPeriodicWave(this.wave); o.frequency.value = 20; o.detune.value = [-4, 3, 5, -3][i]; o.connect(a); o.start(); this.osc.push(o); this.amp.push(a); }
    const pk = this.pink = this.buf(level(pink(5 * sr), 0.16)); await rest(); const hiss = this.hiss = F('bandpass', 1900, 0.5, chop); this.run(pk, hiss); this.osc[0].connect(this.beat = G(0, chop.gain)); this.osc[3].connect(this.beat);      // the blades' hiss comes in puffs, as fast as they pass
    // propwash: the motors hunting up and down, a few to twenty times a second
    const flut = this.flut = G(0), w1 = this.buf(MADE.wobble(sr, 17)), w2 = this.buf(MADE.wobble(sr, 11, 5)); this.shake = [G(0), G(0)]; this.run(w1, this.shake[0]); this.run(w2, this.shake[1]); this.osc.forEach((o, i) => this.shake[i & 1].connect(o.detune)); this.run(w1, flut); flut.connect(chop.gain);
    // wind in the microphone: a rush that rises with speed, and a low buffeting under it
    this.rush = F('bandpass', 600, 0.45, this.windG = G(0, this.own)); this.run(pk, this.rush, 0.93); const low = F('lowpass', 130, 0.4, this.buffet = G(0, this.own)); this.run(pk, low, 0.71); this.run(this.buf(MADE.wobble(sr, 5, 7)), this.gust = G(0, this.windG.gain)); this.gust.connect(this.buffet.gain);
    this.run(this.buf(MADE.leaves(sr)), this.leaf = G(0, this.own)); this.clatter = this.run(this.buf(MADE.rattle(sr)), this.loose = G(0, this.own)); this.run(this.noiseB = this.buf(MADE.snow(sr)), F('highpass', 900, 0.4, this.snow = G(0, this.mix))); await rest();
    // ---- the jungle ----
    const ir = c.createBuffer(2, Math.floor(1.7 * sr), sr); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let y = 0, e = 0; for (let i = 0; i < d.length; i++) { const t = i / sr, a = 0.5 * Math.exp(-t * 7); y += ((R() * 2 - 1) - y) * (0.1 + a); d[i] = y * Math.exp(-t * 3.6) * (t < 0.02 ? t / 0.02 : 1); e += d[i] * d[i]; } e = 0.9 / Math.sqrt(e); for (let i = 0; i < d.length; i++) d[i] *= e; }
    const echo = c.createConvolver(); echo.normalize = false; echo.buffer = ir; echo.connect(this.world); this.echo = echo; this.birds = G(0.3, this.world); await rest();
    const place = (b, vol, far, bearing, up, rate) => { const p = this.spot(G(1, this.world), 9), g = G(vol, p); this.run(b, g, rate); return { p, far, bearing, up, g: g.gain, vol }; }, A = this.buf(MADE.cicada(sr)); await rest(); const B = this.buf(MADE.cicada(sr, 7100, 58, 17)); await rest(); const C = this.buf(MADE.crickets(sr)); await rest();
    this.round = [place(A, 0.30, 16, 0.6, 9, 1), place(A, 0.24, 22, 3.4, 12, 0.93), place(B, 0.16, 19, 2.1, 14, 1), place(B, 0.13, 24, 5.0, 10, 0.95), place(C, 0.42, 10, 4.2, -1, 1), place(C, 0.34, 13, 1.5, -1, 0.91)];
    const air = this.airG = G(0.3, this.world), one = this.buf(MADE.air(sr)); for (const [p, r] of [[-0.7, 1], [0.7, 0.94]]) { const s = c.createStereoPanner(); s.pan.value = p; s.connect(air); this.run(one, s, r); } await rest();
    this.run(this.buf(MADE.rain(sr)), this.rainG = G(0, this.world)); await rest(); this.water = this.spot(this.world, 3.2); this.waterG = G(0, this.water); const st = this.buf(MADE.stream(sr)); this.run(st, this.waterG); this.enter(jungle); await rest();
    this.calls = Object.entries(CALLS).map(([id, [secs, often, up, draw]]) => { const v = []; for (let i = 0; i < 2; i++) { const b = new Float32Array(Math.floor(secs * sr)); draw(b, sr); v.push(this.buf(b)); } return { id, often, up, v }; }); this.often = this.calls.reduce((a, b) => a + b.often, 0);
    this.cold = Object.values(COLD).map(([secs, draw]) => { const v = []; for (let i = 0; i < 2; i++) { const b = new Float32Array(Math.floor(secs * sr)); draw(b, sr); v.push(this.buf(b)); } return { up: 14, v }; }); this.ready = true;
  }
  // something at a place in the jungle. ref: metres at which it is as loud as it is
  spot(to, ref) { const p = this.c.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = 1; if (to) p.connect(to); return p; }
  at(p, x, y, z) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; }
  // into another world, in another craft: where its water is, and how much deeper and softer its motors are than the five-inch's (js/fly/craft-spec.js)
  enter(J, craft = null) { this.J = J; this.deep = craft ? craft.deep : 1; this.loud = craft ? craft.loud : 1; this.wet.d = 1e9; if (!J.mid && this.mapOf !== J) { this.mapOf = J; this._waterMap(); } if (J.winter && !this.gale) this._gale(); }
  // the winter wind's own voice: a narrow rush that climbs as a gust comes. Made the first time a winter world is entered, or the first time it is at all cold up the river (frame), so the jungle does not carry it
  _gale() { this.galeF = this.F('bandpass', 420, 1.6, this.gale = this.G(0, this.world)); const s = this.c.createStereoPanner(); s.pan.value = -0.25; s.connect(this.galeF); this.run(this.pink, s, 0.83); }
  // the river goes on for ever, so there is no map of it: a few places round you are looked at in every frame, near ones more often, and the nearest wet one is kept until a nearer one is found. Only where the river stands: elsewhere its height takes long to work out
  _look(p) { const J = this.J, w = this.wet, dry = J.waterY - 0.03; w.d = J.ready(w.z) && J.height(w.x, w.z) < dry ? Math.hypot(w.x - p[0], w.z - p[2]) : 1e9; for (let i = 0; i < 3; i++) { const k = (w.n = (w.n + 1) % 90) / 90, r = 1 + 60 * k * Math.sqrt(k), a = w.n * 2.39996, x = p[0] + Math.cos(a) * r, z = p[2] + Math.sin(a) * r; if (r < w.d - 0.5 && J.ready(z) && J.side(x, z) < 50 && J.height(x, z) < dry) { w.x = x; w.z = z; w.d = r; } } }
  // for every 4 m of the ground: where the nearest water is
  _waterMap() { const J = this.J, S = 4, N = 60, wet = [], m = this.wmap = new Float32Array(N * N * 2).fill(1e6); this.wS = S; this.wN = N; for (let j = 0; j < N * 2; j++) for (let i = 0; i < N * 2; i++) { const x = (i + 0.5 - N) * S / 2, z = (j + 0.5 - N) * S / 2; if (J.height(x, z) < J.waterY - 0.03) wet.push(x, z); } for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i + 0.5 - N / 2) * S, z = (j + 0.5 - N / 2) * S; let b = 1e9; for (let k = 0; k < wet.length; k += 2) { const d = (wet[k] - x) ** 2 + (wet[k + 1] - z) ** 2; if (d < b) { b = d; m[(j * N + i) * 2] = wet[k]; m[(j * N + i) * 2 + 1] = wet[k + 1]; } } } }

  unlock() { if (this.c.state === 'suspended' && this.c.resume) this.c.resume(); }
  volume(v) { this.vol = v; this.go(this.master.gain, 1.05 * v ** 1.6, 0.05, 0); }
  setBlades(n) { this.blades = n; this.waves = [0, 0.3, 0.65, 1].map(k => wave(this.c, n, k)); this.wave = this.waves[0]; this.osc.forEach((o, i) => o.setPeriodicWave(this.waves[this.wornAs[i]])); }

  // every frame. f: the Flight, or null (behind the title). p, yaw: the camera. fpv: on board. noise: the video breaking up, 0..1. still: 1 plays, 0 paused
  frame(dt, f, p, yaw, fpv, noise, still) {
    if (!this.ready) return; const go = (a, b, c, d) => this.go(a, b, c, d); this.t += dt; const q = f && f.quad, on = f && still && f.state !== 'lost' ? 1 : 0, pace = this.pace, duck = this.duck;
    if (q) {
      const d = q.d, v = Math.hypot(q.v[0], q.v[1], q.v[2]), dist = fpv ? 0 : Math.hypot(q.p[0] - p[0], q.p[1] - p[1], q.p[2] - p[2]); let mid = 0, load = 0, loose = 0;
      for (let i = 0; i < 4; i++) {
        const w = q.mw[i], k = w / d.fullW, x = this.worn[i], as = x >= 1 ? 0 : Math.min(3, Math.ceil(x * 3.4 - 0.1)); mid += k / 4; load += q.u[i] / 4; if (as !== this.wornAs[i]) { this.wornAs[i] = as; this.osc[i].setPeriodicWave(this.waves[as]); }
        go(this.osc[i].frequency, Math.max(5, w / TAU * pace * (x > 0 && x < 1 ? 1 + x * rr(-0.03, 0.03) : 1)), 0.012, 0.001); go(this.amp[i].gain, 0.115 * k ** 0.95 * (0.6 + 0.55 * q.u[i]) * (x >= 1 ? 0.4 : 1 + x * rr(-0.35, 0.3)), 0.02); if (x < 1) loose = Math.max(loose, x * k); else loose = Math.max(loose, 0.25 * k);      // a motor that lost its propeller only whines
      }
      go(this.loose.gain, loose > 0 ? 1.1 * loose ** 0.8 : 0, 0.03); if (loose > 0) go(this.clatter.playbackRate, (0.6 + 1.5 * mid) * pace, 0.05, 0.03);
      const push = clamp(0.35 * mid + 0.75 * load, 0, 1), wash = clamp(q.wash * 1.4 + (q.leaf || 0) * 0.5, 0, 1); go(this.own.gain, on * (1 - this.hold) * (fpv ? 1 : 0.8 / (1 + dist * 0.35)) * this.loud, on ? 0.05 : 0.03); go(this.tone.frequency, ((fpv ? 1500 : 1900) + 6200 * push) * pace * this.deep * (1 + 0.16 * this.winter), 0.04, 0.02);      // crisper in cold, dead air
      const h = 0.7 * mid ** 1.15 * (0.4 + 0.6 * load); go(this.chop.gain, h, 0.03); go(this.beat.gain, h * 0.35, 0.05); go(this.hiss.frequency, (1100 + 2600 * push) * pace * this.deep, 0.05, 0.02); go(this.shake[0].gain, 5 + wash * 90, 0.04); go(this.shake[1].gain, 5 + wash * 75, 0.04); go(this.flut.gain, h * wash * 0.8, 0.04);
      const ear = fpv ? 1 : 0.3, r = clamp(v / 26, 0, 1.3), wg = ear * 0.34 * r ** 1.5 * (1 - 0.5 * Math.max(0, duck)); go(this.windG.gain, wg, 0.08); go(this.gust.gain, wg * 0.45, 0.1); go(this.rush.frequency, (380 + 900 * r) * pace, 0.1, 0.02); go(this.buffet.gain, ear * 0.26 * r ** 2, 0.1);
      go(this.leaf.gain, clamp((q.leaf || 0) * (0.25 + v * 0.13), 0, 1.4) * ear ** 0.4, q.leaf ? 0.012 : 0.07);
    } else go(this.own.gain, 0, 0.05);
    go(this.snow.gain, still * 0.42 * clamp(noise, 0, 1) ** 1.2, 0.012);
    go(this.under.gain, 1 - this.give, this.give ? 0.02 : 0.15);
    // the jungle, softer under the motors of a craft you sit on
    const bed = !f ? 0.8 : !still ? 0.4 : 0.5; go(this.world.gain, bed * (1 - (duck > 0 ? 0.5 : 0.9) * duck), duck ? 0.08 : 0.3); const l = this.c.listener, s = Math.sin(yaw), c = Math.cos(yaw);
    if (l.positionX) { l.positionX.value = p[0]; l.positionY.value = p[1]; l.positionZ.value = p[2]; l.forwardX.value = -s; l.forwardY.value = 0; l.forwardZ.value = -c; l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0; } else { l.setPosition(p[0], p[1], p[2]); l.setOrientation(-s, 0, -c, 0, 1, 0); }
    // the weather and the night (js/game.js sets them): cicadas by day, crickets and frogs by night, and hardly anyone in the rain. In winter no insect at all, no drip, the stream nearly
    // silent under its ice; instead the wind, which comes and goes in gusts a quarter of a minute long (gust: 0..1)
    const { rain, night, winter } = this; if (winter > 0 && !this.gale) this._gale(); const gust = winter ? 0.5 + 0.5 * Math.sin(this.t * 0.37) * Math.sin(this.t * 0.113 + 1) : 0; go(this.rainG.gain, 1.5 * rain, 0.6); for (const e of this.round) go(e.g, e.vol * (e.up < 0 ? 1 + 0.9 * night : 1 - 0.9 * night) * (1 - 0.8 * rain) * (1 - winter), 0.6);
    go(this.airG.gain, 0.3 + winter * (0.25 + 0.6 * gust), 0.7); if (this.gale) { go(this.gale.gain, winter * 0.5 * gust * gust, 0.7); go(this.galeF.frequency, 360 + 380 * gust, 0.7, 0.02); }
    for (const e of this.round) this.at(e.p, p[0] + Math.sin(e.bearing) * e.far, p[1] + e.up, p[2] + Math.cos(e.bearing) * e.far);
    let wx, wz; if (this.J.mid) { this._look(p); wx = this.wet.x; wz = this.wet.z; } else { const N = this.wN, i = clamp(Math.floor(p[0] / this.wS + N / 2), 0, N - 1), j = clamp(Math.floor(p[2] / this.wS + N / 2), 0, N - 1); wx = this.wmap[(j * N + i) * 2]; wz = this.wmap[(j * N + i) * 2 + 1]; } const wd = this.J.mid ? this.wet.d : Math.hypot(wx - p[0], wz - p[2]); if (wd < 200) { const k = Math.min(1, wd / 2.5); this.at(this.water, p[0] + (wx - p[0]) * k, this.J.waterY, p[2] + (wz - p[2]) * k); } go(this.waterG.gain, wd < 200 ? 0.85 * (1 - 0.93 * winter) : 0, 0.3); this.nearWater = wd < 22;
    if ((this.nextCall -= dt) < 0) { this.nextCall = rr(1.6, 6.5) * (f ? 1.5 : 1) * (1 + 2 * rain + 0.4 * night + 3 * winter); this._call(p); } if ((this.nextDrip -= dt) < 0) { this.nextDrip = rr(0.25, 2.2) * (1 - 0.85 * rain); if ((!f || q.agl > 0) && winter < 0.5) this._drip(p); }
  }
  // a bird or a frog, somewhere round p. In winter one of the two that stayed, further off, and the snow gives little echo. Up the river winter comes by the kilometre: so much of the calls are theirs
  _call(p) {
    const w = this.winter; let k = R() * this.often, c = this.calls[0]; for (const x of this.calls) { k -= x.often; if (k <= 0) { c = x; break; } } if (w > 0 && R() < w) c = this.cold[Math.floor(R() * this.cold.length)]; else if (c.up === 0 ? !this.nearWater && this.night < 0.5 : R() < this.night * 0.85) return; const a = R() * TAU, d = c.up === 0 ? rr(5, 14) : rr(14, 48) * (1 + 0.5 * w), s = this.c.createBufferSource(), g = this.G(rr(0.35, 0.8)), far = this.F('lowpass', 9000 - d * 120, 0.3), v = this.spot(this.birds, 7), wet = this.G((0.03 + d * 0.0022) * (1 - 0.6 * w), this.echo);
    s.buffer = c.v[Math.floor(R() * c.v.length)]; s.playbackRate.value = rr(0.93, 1.07); s.connect(far).connect(g).connect(v); g.connect(wet); this.at(v, p[0] + Math.sin(a) * d, p[1] + c.up, p[2] + Math.cos(a) * d); s.start(); s.onended = () => { v.disconnect(); wet.disconnect(); };
  }
  // a drop from a leaf onto another
  _drip(p) { const a = R() * TAU, d = rr(2, 8), v = this.spot(this.world, 2), f = rr(900, 2600); this.at(v, p[0] + Math.sin(a) * d, p[1] - 0.5, p[2] + Math.cos(a) * d); const g = this._tone(f, 0.05, 0.05 * rr(0.4, 1), { to: f * 0.72, out: v }); g.onended = () => v.disconnect(); this._noise(rr(2500, 5000), 0.02, 0.05, { q: 1.2, out: v }); }

  // ---- single sounds ----
  _env(len, v, a, at, out) { const g = this.c.createGain(), t = this.c.currentTime + at; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setTargetAtTime(0, t + a, Math.max(0.004, (len - a) / 5)); g.connect(out || this.fx); return g; }
  _tone(f, len, v, { to = f, a = 0.002, at = 0, type = 'sine', out } = {}) { const o = this.c.createOscillator(), t = this.c.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + len); o.connect(this._env(len, v, a, at, out)); o.start(t); o.stop(t + len + 0.05); return o; }
  _noise(f, len, v, { q = 1, a = 0.001, at = 0, to = f, out } = {}) { const s = this.c.createBufferSource(), b = this.F('bandpass', f, q), t = this.c.currentTime + at; s.buffer = this.noiseB; if (to !== f) { b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + len); } s.connect(b).connect(this._env(len, v, a, at, out)); s.start(t, R() * 2); s.stop(t + len + 0.05); }
  // carbon on wood: a dull thump, the plate's clack, a rattle after it. v: m/s. mat: what it touched (js/fly/physics.js BOUNCE)
  // On snow a soft crump and nothing after it. On stone a short hard knock, higher and drier than wood, and grit coming off; ice is that, and it rings
  hit(v, mat) {
    if (!this.ready || this.c.currentTime - this.lastTick < 0.03) return; this.lastTick = this.c.currentTime; const k = clamp((v - 0.3) / 7, 0.03, 1) ** 0.75, r = rr(0.9, 1.12), soft = mat === 'ground' || mat === 'soft';
    if (mat === 'snow') { this._noise(270 * r, 0.17, 1.0 * k, { q: 0.5, to: 130, a: 0.006 }); this._noise(1800 * r, 0.07, 0.2 * k, { q: 0.8, a: 0.004, at: 0.012 }); this._tone(76 * r, 0.09, 0.3 * k, { to: 48, a: 0.006 }); return; }
    if (mat === 'stone' || mat === 'ice') { const ice = mat === 'ice'; this._tone((ice ? 240 : 185) * r, 0.05, 0.5 * k, { to: 90 }); this._noise((ice ? 3100 : 2300) * r, 0.016, 1.3 * k, { q: 1.6 }); this._noise(5200 * r, 0.008, 0.7 * k, { q: 1.2 }); if (ice) { this._tone(1870 * r, 0.16, 0.07 * k); this._tone(2930 * r, 0.11, 0.045 * k); } for (let i = 0; i < (k > 0.2 ? 4 : 2); i++) this._noise(rr(3200, 7500), 0.012, 0.3 * k / (1 + i), { q: 3, at: 0.025 + 0.03 * i + R() * 0.02 }); return; }
    this._tone((soft ? 105 : 150) * r, 0.11, 0.55 * k, { to: 58 }); if (soft) { this._noise(420 * r, 0.12, 0.8 * k, { q: 0.6 }); this._noise(2600, 0.09, 0.25 * k, { q: 0.7, at: 0.01 }); return; }
    this._noise(1250 * r, 0.035, 1.1 * k, { q: 2.2 }); this._noise(3300 * r, 0.02, 0.6 * k, { q: 2.6 }); this._tone(870 * r, 0.05, 0.16 * k, { type: 'triangle' }); this._tone(2140 * r, 0.03, 0.08 * k); if (k > 0.35) for (let i = 1; i < 4; i++) this._noise(rr(1500, 3800), 0.02, 0.3 * k / i, { q: 2.5, at: 0.05 * i + R() * 0.03 });
  }
  // through a window: a small wooden tick and a soft note, one step higher for every window in the streak
  window(streak, level) { if (!this.ready) return; const n = Math.min(streak - 1, 12), f = 392 * 2 ** ((PENTA[n % 5] + 12 * Math.floor(n / 5)) / 12); this._noise(2900, 0.012, 0.22, { q: 3 }); this._tone(f, 0.34, 0.055, { a: 0.006 }); this._tone(f * 2, 0.2, 0.018, { a: 0.004 }); if (level > 1) this._tone(f * 1.5, 0.4, 0.028, { a: 0.008, at: 0.07 }); if (level > 2) this._tone(f * 2.25, 0.5, 0.022, { a: 0.008, at: 0.14 }); }
  over() { if (this.ready) this._tone(196, 0.22, 0.05, { to: 147, a: 0.01, type: 'triangle' }); }                    // the streak is broken
  // thunder: a rumble with three to five pushes in it, that comes after a while. near: 0..1
  thunder(wait, near) { if (!this.ready) return; const c = this.c, t = c.currentTime + wait, s = c.createBufferSource(), f = this.F('lowpass', 90 + 170 * near, 0.3), g = this.G(0, this.fx), n = 3 + Math.floor(R() * 3), v = 0.55 + 0.75 * near; s.buffer = this.pink; s.loop = true; s.playbackRate.value = 0.8; s.connect(f).connect(g); g.gain.setValueAtTime(0, t); let at = t; for (let i = 0; i < n; i++) { const k = v * (i ? rr(0.35, 0.9) : 1) * (1 - i / (n + 1)); g.gain.linearRampToValueAtTime(k, at + rr(0.06, 0.25) * (1.4 - near)); at += rr(0.5, 1.1); g.gain.linearRampToValueAtTime(k * 0.35, at); } g.gain.linearRampToValueAtTime(0, at + 1.6); s.start(t, R() * 4); s.stop(at + 1.8); s.onended = () => g.disconnect(); }
  splash() { if (!this.ready) return; this._noise(500, 0.4, 0.9, { to: 1500, q: 0.6, a: 0.01 }); this._tone(180, 0.16, 0.35, { to: 60 }); for (let i = 0; i < 6; i++) { const f = rr(320, 800); this._tone(f, 0.07, 0.09, { to: f * 1.8, at: 0.12 + i * 0.07, a: 0.008 }); } }
  // the journey. p: where it is. A lamp that waits ticks as it blinks; the link climbs while it is made (k: 0..1) and rings when it holds; a fresh pack snaps in; a pack that runs low calls
  beacon(p) { if (!this.ready) return; const v = this.spot(this.world, 5); this.at(v, p[0], p[1], p[2]); this._noise(3400, 0.012, 0.5, { q: 4, out: v }); this._tone(1180, 0.05, 0.11, { a: 0.003, out: v }); this._tone(1180, 0.05, 0.08, { a: 0.003, at: 0.32, out: v }).onended = () => v.disconnect(); }
  linking(k) { if (this.ready) this._tone(440 * 2 ** (k * 1.0), 0.07, 0.035, { a: 0.004, out: this.top }); }
  mast(camp) { if (!this.ready) return; for (const [f, at, v] of camp ? [[392, 0, 0.07], [587, 0.11, 0.06], [784, 0.22, 0.06], [1175, 0.36, 0.05]] : [[587, 0, 0.06], [880, 0.12, 0.055]]) { this._tone(f, 0.7, v, { a: 0.008, at }); this._tone(f * 2, 0.4, v * 0.25, { a: 0.006, at }); } }
  pack() { if (!this.ready) return; this._noise(1500, 0.03, 0.6, { q: 2 }); this._tone(210, 0.06, 0.3, { to: 120 }); this._noise(2600, 0.018, 0.6, { q: 3, at: 0.24 }); this._noise(1100, 0.03, 0.5, { q: 2, at: 0.27 }); for (const [f, at] of [[523, 0.62], [659, 0.78], [784, 0.94]]) this._tone(f, 0.12, 0.05, { a: 0.004, at, type: 'triangle' }); }
  low(last) { if (!this.ready) return; for (let i = 0; i < (last ? 3 : 2); i++) this._tone(last ? 2350 : 1960, 0.07, 0.05, { a: 0.003, at: i * 0.13, type: 'square', out: this.top }); }
  click(up) { if (this.ready) { this._noise(up ? 2600 : 2000, 0.01, 0.16, { q: 3 }); this._tone(up ? 660 : 520, 0.05, 0.03); } }
}
