// Canopy — js/render/stage.js: the picture. Owns the frame from the first leaf to the last bit of video noise:
//   G-buffer (forest.js) > half-size distance, occlusion > marched mist > one light per pixel, water, sky > flashes (a fight) > guests (three.js) and motes > smoothing over time > motion blur
//   > sparks, smoke, the fence > glow and exposure > lens, film curve, FPV faults.
// Two worlds can stand in it, one at a time: the round jungle (setWorld: forest.js, light.js) and the endless river (setRiver: rolling.js, sunroll.js), which comes and goes in pieces.
import * as THREE from '../../vendor/three.module.min.js';
import { SUN, HALF } from '../const.js';
import { Gfx, GpuClock } from './gl.js';
import { FRAME, FRAME_VEC4, FULL_VS } from './glsl.js';
import { loadAssets } from './assets.js';
import { Forest } from './forest.js';
import { Rolling, LONG } from './rolling.js';
import { SunMap, lightFS, guestVS, guestFS } from './light.js';
import { SunRoll } from './sunroll.js';
import { Far } from './far.js';
import { linFS, aoFS, aoBlurFS, marchFS, airBlurFS, moteVS, moteFS, rainVS, rainFS, flakeVS, flakeFS } from './air.js';
import { taaFS, smearFS, blurFS, downFS, upFS, meterFS, lensFS } from './post.js';
import { Flashes, FLASH, flashFS, flashBox } from './flash.js';
import { Sparks } from './sparks.js';
import { Fence } from './fence.js';
import { band, CLIMB, THAW, RIDGE } from '../grow/climate.js';
import { smooth } from '../grow/num.js';

// everything that sets the mood, in one place. Light is in made-up units: open shade is about 1.
export const LOOK = {
  sun: [17.0, 14.8, 11.4], sunMist: 2.0,    // sunlight; how strongly it lights the mist (the shafts)
  sky: [3.1, 3.5, 3.5], leak: .30,            // the open sky; light that seeps through the canopy
  fog: .0065, fogH: 22, fogAll: .0023, haze: .00036,        // mist at the ground (per metre), height over which it thins out, mist everywhere; and in its place above the trees
  mistAll: .019, mistSky: .24, mistSun: .030, shade: 1.6,      // light of the mist everywhere, under open sky, near sunlit places; over 1 deepens the shade under the trees
  key: .41, evLo: .22, evHi: 2.6,             // exposure: brightness aimed for, limits
  contrast: 1.52, colour: 1.26,               // the film curve
  wind: 1, rain: 0, night: 0, fire: 1,        // night only tells the sound who sings; fire: how bright flashes and flames are drawn in a fight. The other lights: lights.js
  flakes: 0,                                  // how hard snow falls, 0..1. That snow lies and the stream is ice is not a light but the world: jungle.winter
};
const QUALITY = {
  high: { scale: 1, min: .6, sun: 8192, STEPS: 28, TAPS: 10, detail: 1, lod: 1, reach: 1, far: 130, density: 1, motes: 1400, rain: 5200, fall: 40, litter: 3, target: 13.2, flashes: 6, steps: 7 },
  low: { scale: .5, min: .35, sun: 2048, STEPS: 10, TAPS: 5, detail: 0, lod: .36, reach: .5, far: 75, density: .5, motes: 300, rain: 1500, fall: 12, litter: 0, target: 29, flashes: 2, steps: 0 },
};
const ramp = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, OUT_OF = [34, 48];          // metres over the water between which one comes out of the crowns, and the wide view opens (far.js)
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

export class Stage {
  constructor(canvas, { quality = 'high' } = {}) {
    this.canvas = canvas; this.quality = quality; const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' }); r.autoClear = false; r.setPixelRatio(1);
    const g = this.g = new Gfx(r.getContext()), gl = this.gl = g.gl; this.clock = new GpuClock(g);
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(77.6, 16 / 9, .05, 700); this.camera.position.set(0, 3, 0); this.look = { ...LOOK };
    this.uFrame = g.ubo('Frame', FRAME_VEC4 * 16); this.frame = new Float32Array(FRAME_VEC4 * 4); this.forest = this.round = new Forest(g, HALF); this.roll = this.river = null; this.O = [0, 0]; this.guestCam = new THREE.PerspectiveCamera(); this.guestCam.matrixAutoUpdate = false; this.guestCam.matrixWorldAutoUpdate = false;
    this.fx = { fpv: 1, blur: 1, noise: 1, static: 0, snow: 0 }; this.stats = { gpuMs: 0, cpuMs: 0, tris: 0, calls: 0, scale: 1 }; this.auto = true; this.late = 0; this.scale = 1; this.n = 0; this.world = null; this.guests = [];
    this.vp = new THREE.Matrix4(); this.vpn = new THREE.Matrix4(); this.prev = new THREE.Matrix4(); this.inv = new THREE.Matrix4(); this.proj = new THREE.Matrix4(); this.eye = [0, 0, 0]; this.eye0 = [0, 0, 0]; this.jit = [0, 0]; this.v3 = new THREE.Vector3(); this.seedN = 0;
    this.flashes = new Flashes(); this.sparks = new Sparks(g, quality); this.fence = new Fence(g); this.fire = 1; this.shock = [0, 0, 0, 0];      // what a fight adds: js/fight/fx.js fills them
    this.mover = { now: new THREE.Matrix4(), was: new THREE.Matrix4(), by: new THREE.Matrix4(), t: new THREE.Matrix4() };      // the one guest that moves by itself (material `moves`): where it is and was
    this.snow = [1e6, 2e6, 3e6, 4e6]; this.snowQ = NaN; this.bandAt = null; this.chill = 0; this.ridge = 1e4; this.frostAlways = false; this.pf = {}; this.fz = 0; this.fq = []; this.fi = this.fj = 0; this.try = null; this.cold = false;      // winter up the river: see weather() and frost()
    this.programs(); this.w = this.h = 0; this.resize(canvas.clientWidth || canvas.width, canvas.clientHeight || canvas.height); this.fresh = true;
  }
  programs() {
    const g = this.g, q = QUALITY[this.quality], P = (n, fs, d) => g.program(n, FULL_VS, fs, d); this.both = {};
    this.p = { lin: P('lin', linFS), ao: P('ao', aoFS, { TAPS: q.TAPS }), aoBlur: P('ao blur', aoBlurFS), airBlur: P('air blur', airBlurFS), taa: P('taa', taaFS), smear: P('smear', smearFS), blur: P('motion blur', blurFS), down: P('down', downFS), up: P('up', upFS), meter: P('meter', meterFS), ...this.lit() };
    this.sun ||= new (this.river ? SunRoll : SunMap)(g, SUN, q.sun); this.flashes.max = q.flashes; this.sparks.setQuality(this.quality);
  }

  // the passes that know in which world they are, for the one that stands now. A world in winter has its own set (SNOW), which the others never run: see WINTER in glsl.js
  lit(snow = !this.river && !!this.world?.winter) { const { g } = this, q = QUALITY[this.quality], w = this.river ? 'RIVER' : 'ROUND', d = { [w]: 1, ...(snow ? { SNOW: 1 } : {}) }; return this.both[w + snow] ||= { lens: g.program('lens', FULL_VS, lensFS, { ...(q.detail ? {} : { LITE: 1 }), ...(snow ? { SNOW: 1 } : {}) }), march: g.program('march', FULL_VS, marchFS, { STEPS: q.STEPS, ...d }), light: g.program('light', FULL_VS, lightFS, d), flash: g.program('flash', FULL_VS, flashFS, { STEPS: q.steps, ...d }), mote: g.program('motes', moteVS, FRAME + moteFS, d), rain: g.program('rain', rainVS, rainFS, d), flake: g.program('flakes', flakeVS, flakeFS, d), ...(this.river ? { marchHigh: g.program('march high', FULL_VS, marchFS, { STEPS: q.STEPS, ...d, HIGH: 1 }), lightHigh: g.program('light high', FULL_VS, lightFS, { ...d, HIGH: 1 }) } : {}) }; }

  // ---- winter up the river. It comes and goes with the climate (js/grow/climate.js): `snow` is the band that counts where the eye is, as metres up the river [it comes from, is full at, thaws from, is gone at];
  // the shaders have the same sum (chill, glsl.js). bandAt (metres): a made-up band that begins there, for looking (view.html &band=). The run before the storm and the round worlds have none
  weather() {
    const R = this.river && this.world, B = this.snow, s = -(this.eye[2] + this.O[1]), a = this.bandAt; if (!R || R.start?.run && a === null) { B[0] = 1e6; B[1] = 2e6; B[2] = 3e6; B[3] = 4e6; this.snowQ = NaN; this.ridge = 1e4; return this.chill = !R && this.world?.winter ? 1 : 0; }
    if (a !== null) { B[0] = a; B[1] = a + CLIMB[1] - CLIMB[0]; B[2] = a + THAW[0] - CLIMB[0]; B[3] = a + THAW[1] - CLIMB[0]; this.snowQ = NaN; } else { const q = Math.floor(s / 64); if (q !== this.snowQ) { this.snowQ = q; const b = band(s); for (let i = 0; i < 4; i++) B[i] = b[i]; } }
    const up = smooth(B[0] - CLIMB[0] + RIDGE, B[0], s), down = smooth(B[3], B[3] + 1440, s); this.ridge = (520 - 520 * up) * (1 - down) + 520 * down; return this.chill = this.coldAt(-s);      // (ridge: snowline() of climate.js, from the band that is kept here)
  }
  coldAt(z) { const B = this.snow; return smooth(B[0], B[1], -z) * (1 - smooth(B[2], B[3], -z)); }      // 0 jungle .. 1 winter at true z, by the band that counts where the eye is
  firsAt(z) { const B = this.snow; return smooth(B[0] - 1440, B[1], -z) * (1 - smooth(B[2], B[3] + 1440, -z)); }      // and the share of conifers (firs() of climate.js), for the crowns far off
  // the programs with snow in them (SNOWLINE, glsl.js): those of rolling.js and the passes that look at the whole picture. frostList: what is still to make, as [name, make]
  frostList() {
    const { g, pf: f } = this, q = QUALITY[this.quality], d = { RIVER: 1, SNOW: 1 }, one = (k, make) => [k, () => f[k] = make()];
    return [...this.river.frost(), ...[one('light', () => g.program('light frost', FULL_VS, lightFS, { ...d, SNOWLINE: 1 })), one('march', () => g.program('march frost', FULL_VS, marchFS, { STEPS: q.STEPS, ...d })), one('lens', () => g.program('lens frost', FULL_VS, lensFS, { ...(q.detail ? {} : { LITE: 1 }), SNOW: 1 })),
      one('lightHigh', () => g.program('light high frost', FULL_VS, lightFS, { ...d, SNOWLINE: 1, HIGH: 1 })), one('marchHigh', () => g.program('march high frost', FULL_VS, marchFS, { STEPS: q.STEPS, ...d, HIGH: 1 }))].filter(([k]) => !f[k]), ['flake', () => this.p.flake]];
  }
  // is snow so near (metres) that they must be there
  frostNear(far) { const B = this.snow, s = -(this.eye[2] + this.O[1]); return this.frostAlways || s > B[0] - far && s < B[3] + 300; }
  // all of them at once, behind a loading page or before a still
  // (where it is cold already they are worn at once, and the first picture waits for the driver; else each still gets its trial frame, in the first frames of the flight, or the first cold piece would cost a quarter of a second)
  async frostNow() { const Q = this.fq; if (this.fz === 2) return; if (!this.fz) { Q.length = 0; Q.push(...this.frostList()); this.fi = this.fj = 0; this.fz = 1; } for (; this.fi < Q.length; this.fi++) { const q = Q[this.fi]; q[2] = q[1](); } await this.g.ready(); this.try = this.river.try = null; if (this.coldNear()) this.fz = 2; }
  coldNear() { const F = this.river; if (this.frostAlways) return true; for (let i = 0; i < F.slots.length; i++) { const S = F.slots[i]; if (S.live && (this.coldAt(-S.k * LONG) > 0 || this.coldAt(-(S.k + 1) * LONG) > 0)) return true; } return false; }      // is a piece that stands cold anywhere
  // or one step a frame, in flight: make one; wait until the driver has them all, without stopping for it; then draw with each once, in a frame of its own (where it is not cold they draw what the plain ones
  // draw, so the trial shows nothing, and the first use of each costs one frame a little and none a lot). Only then are they worn
  frostStep() {
    const { g, river: F } = this, Q = this.fq; if (!this.fz) { Q.length = 0; Q.push(...this.frostList()); this.fi = this.fj = 0; this.fz = 1; } F.try = this.try = null;
    if (this.fi < Q.length) { const q = Q[this.fi++]; q[2] = q[1](); return; } for (let i = 0; i < Q.length; i++) if (!Q[i][2].ok) { g.done(Q[i][2]); return; }
    if (this.fj < Q.length) F.try = this.try = Q[this.fj++][0]; else this.fz = 2;
  }
  prog(k) { return (this.cold || this.try === k) && this.pf[k] || this.p[k]; }      // the pass to draw with now

  async load(url, onProgress = () => {}, json = null) { this.assets = await loadAssets(this.g, url, onProgress, json); this.meshes = this.assets.meshes; this.forest.setAssets(this.assets); await this.g.ready(); this.sparks.bake(this.quality === 'low'); }

  async setWorld(jungle, onProgress = () => {}) {
    if (this.river) { this.world.on = {}; this.river.close(); this.far?.drop(); this.far = null; this.river = null; this.forest = this.round; this.O[0] = this.O[1] = 0; this.sun.drop(); this.sun = new SunMap(this.g, SUN, QUALITY[this.quality].sun); Object.assign(this.p, this.lit()); this.cold = false; this.try = null; }      // (the river's winter stays there: only frosty() takes it off, and that runs on the river alone; worn on, prog() would draw the arena with the river's programs)
    const q = QUALITY[this.quality], { g, gl, forest: F, sun: S } = this, G = jungle.ground, set = this.lit(!!jungle.winter); F.suit({ rock: !!jungle.lift, stone: jungle.bark.some(b => b.surf >= 6), snow: !!jungle.winter }); await g.ready(); Object.assign(this.p, set); this.world = jungle; onProgress(.05); F.setWorld(jungle, { density: q.density }); onProgress(.5); await new Promise(r => setTimeout(r, 0));
    let y0 = 1e9, y1 = -1e9; for (const h of G.h) if (h < y0) y0 = h; for (const set of [F.bark, F.cell]) for (let i = 0; i < set.n; i++) y1 = Math.max(y1, set.box[i * 6 + 4]); this.low = y0; this.top = y1; S.fit(HALF, y0 - 1, y1 + 1); S.volumes(jungle.sky); F.sky = jungle.winter ? S.sky : null;
    F.setDetail(q.lod, q.reach); this.writeFrame(0, 0); g.bind(S.fb, S.size, S.size); gl.clearDepth(1); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); F.drawShadow(this.quality === 'high' ? 1 : 2); onProgress(.85); await new Promise(r => setTimeout(r, 0));
    S.drawVolume(); this.fresh = true; const snow = !!jungle.winter; F.fall = snow ? 0 : q.fall; F.litter = snow ? 0 : q.litter; onProgress(1);      // under snow no brown leaves lie about or come down
    const u = this.guestU; if (u) this.shareTextures();
  }

  // ---- the river. R: js/grow/river.js. Loads the pieces that stand, then takes them as they come. stage.river (rolling.js) tells what is on the card: river.ready(z)
  async setRiver(R, onProgress = () => {}) {
    const q = QUALITY[this.quality], { g } = this, was = this.busy, first = this.world !== R; this.busy = true;
    try {
      const F = this.roll ||= new Rolling(g, this.round.uDraw); F.setAssets(this.assets); if (!this.river) { this.round.free(); this.sun.drop(); this.river = F; this.sun = new SunRoll(g, SUN, q.sun); } else if (first) { this.world.on = {}; F.close(); this.sun.drop(); this.sun = new SunRoll(g, SUN, q.sun); this.far?.drop(); this.far = null; /* another river: its far crowns are pictured anew (taken in the snow they are thin, and summer would wear them) */ }
      this.forest = F; this.world = R; Object.assign(this.p, this.lit()); await g.ready(); const S = this.sun; F.sky = S.sky; this.snowQ = NaN; const W = this.far ||= new Far(g, F); await g.ready(); F.landed = s => { S.landed(F, s); W.real(s); }; F.begin(); F.setDetail(q.lod, q.reach); F.thinAll(q.density); F.fall = q.fall; F.litter = q.litter; onProgress(.05);
      if (first) { const { p, yaw } = R.spawn, O = this.follow(p[0], p[2]), C = this.camera; F.move(O); C.position.set(p[0] - O[0], p[1], p[2] - O[1]); C.rotation.set(0, yaw, 0); for (const k of [...R.pieces.keys()].sort((a, b) => a - b)) F.add(R.pieces.get(k)); R.on = { add: piece => F.add(piece), drop: k => F.drop(k) }; }
      await this.catchUp(x => onProgress(.05 + .8 * x)); if (first || !W.set) { const e = this.eye; await W.begin(R, e[0] + this.O[0], e[2] + this.O[1], x => onProgress(.85 + .15 * x)); W.set = true; W.gather(this.O); if (!W.baked) W.bake(this.frame, this.uFrame); this.fresh = true; } if (this.guestU) this.shareTextures(); onProgress(1);
    } finally { this.busy = was; }
  }
  // the river's places are true metres, however far out; the card counts from O, which moves along in steps of 256 m. Once a frame, before the camera is placed: O = follow(x, z), and everything
  // the stage is handed (camera, guests, flashes) is the true place less O. What the last frame left behind moves along, so nothing shows
  follow(x, z) {
    const { O } = this; if (!this.river || Math.abs(x - O[0]) <= 160 && Math.abs(z - O[1]) <= 160) return O; const dx = Math.round(x / 256) * 256 - O[0], dz = Math.round(z / 256) * 256 - O[1], { eye, mover: m } = this; O[0] += dx; O[1] += dz;
    this.vpn.multiply(m.t.makeTranslation(dx, 0, dz)); eye[0] -= dx; eye[2] -= dz; for (const M of [m.now, m.was]) { M.elements[12] -= dx; M.elements[14] -= dz; } this.river.move(O); return O;
  }
  // a little each frame: the next bytes of a new piece, and one tile of light. (A tile costs the card about a millisecond, so there are fewer bytes beside it; and where the eye stands without light, after a jump, it hurries)
  // which programs are worn: the frosty ones as soon as one piece that stands is cold anywhere. They are made when snow comes within 2 km (80 s at 25 m/s). And what lies about and comes down: no brown leaves in the snow
  frosty() {
    const F = this.river, q = QUALITY[this.quality], c = this.coldNear();
    if (this.fz !== 2 && (this.fz === 1 || c || this.frostNear(2000))) this.frostStep(); F.cold = this.cold = c && this.fz === 2; F.fall = this.chill > .5 ? 0 : q.fall; F.litter = this.chill >= 1 ? 0 : q.litter;
  }
  tend() { const { river: F, sun: S, clock } = this, l = this.quality === 'high' ? 1 : 2; clock.mark('light tiles'); const did = S.work(F, l); if (did && S.bare) for (let i = 0; i < 3; i++) S.work(F, l); clock.mark('new pieces'); F.feed(did ? 1 << 18 : 1 << 19, this.eye[2]); if (!did) this.far?.tend(this.eye[0] + this.O[0], this.eye[2] + this.O[1], this.O); }
  // all of that at once: before the first picture, and for a still after a jump
  async catchUp(onProgress = () => {}) {
    const { river: F, sun: S } = this, rest = () => new Promise(r => setTimeout(r, 0)); if (!F) return; this.fresh = true; this.writeFrame(0, 0); if (this.frostNear(3000)) await this.frostNow(); let n = 0;
    while (F.feed(4 << 20, this.eye[2])) { onProgress(.6 * (1 - Math.exp(-(++n) / 12))); await rest(); } n = 0; while (S.work(F, this.quality === 'high' ? 1 : 2)) { if (++n % 6 === 0) { onProgress(.6 + .4 * Math.min(1, n / 128)); await rest(); } if (n % 32 === 0) this.writeFrame(0, 0); }
    // a river begun in the snow: frostNow() came before any piece stood, so none was cold yet and the programs were still to have their trial frames, in summer's picture, for the first quarter of a second one sees. They have them here instead, behind the loading page
    if (this.fz === 1 && this.coldNear()) { const b = this.busy, was = this.n; this.busy = false; for (let i = 0; this.fz === 1 && i < 40; i++) this.render(0, 0); this.busy = b; this.n = was; /* (they do not count: a still's grain is what it was) */ } this.fresh = true;
  }

  resize(w, h) {
    w = Math.max(64, w | 0); h = Math.max(64, h | 0); if (w === this.w && h === this.h) return; this.w = w; this.h = h; const { g, gl, quality } = this, q = QUALITY[quality]; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    const W = this.W = Math.ceil(w * q.scale / 8) * 8, H = this.H = Math.ceil(h * q.scale / 8) * 8, T = this.t || {}; g.drop(...Object.values(T).flat(), ...Object.values(this.f || {}).flat()); this.base = q.scale;
    const t = this.t = {
      alb: g.texture(W, H, 'rgba8', { near: true }), nrm: g.texture(W, H, 'rgb10a2', { near: true }), depth: g.texture(W, H, 'd24', { near: true }), lin: g.texture(W / 2, H / 2, 'r32f', { near: true }), ao: g.texture(W / 2, H / 2, 'r8'), ao2: g.texture(W / 2, H / 2, 'r8'),
      air: [0, 1, 2, 3].map(() => g.texture(W / 4, H / 4, 'rgba16f')), hdr: g.texture(W, H, 'rgba16f'), hist: [0, 1].map(() => g.texture(W, H, 'rgba16f')), blur: g.texture(W, H, 'r11g11b10f'), smear: g.texture(W / 2, H / 2, 'rgba16f'), ev: [0, 1].map(() => g.texture(1, 1, 'rgba16f', { near: true })), glow: [], glowUp: [] };
    for (let i = 1, a = W >> 1, b = H >> 1; i <= 6; i++, a = Math.max(2, a >> 1), b = Math.max(2, b >> 1)) { t.glow.push(g.texture(a, b, 'r11g11b10f')); if (i < 6) t.glowUp.push(g.texture(a, b, 'r11g11b10f')); }
    this.f = { gbuf: g.target([t.alb, t.nrm], t.depth), lin: g.target([t.lin]), ao: g.target([t.ao]), ao2: g.target([t.ao2]), air: t.air.map(x => g.target([x])), hdr: g.target([t.hdr]), hdrz: g.target([t.hdr], t.depth), hist: t.hist.map(x => g.target([x])), blur: g.target([t.blur]), smear: g.target([t.smear]), ev: t.ev.map(x => g.target([x])), glow: t.glow.map(x => g.target([x])), glowUp: t.glowUp.map(x => g.target([x])) };
    for (const f of [...this.f.ev, ...this.f.hist]) { gl.bindFramebuffer(gl.FRAMEBUFFER, f.id); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    this.rt = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false }); this.renderer.setRenderTargetFramebuffer(this.rt, this.f.hdrz.id); this.setScale(1); this.fresh = true; if (this.guestU) this.shareTextures();
  }
  setScale(s) { const q = QUALITY[this.quality]; this.scale = Math.max(q.min / q.scale, Math.min(1, s)); this.rw = Math.max(8, Math.floor(this.W * this.scale / 8) * 8); this.rh = Math.max(8, Math.floor(this.H * this.scale / 8) * 8); this.stats.scale = +(this.scale * q.scale).toFixed(3); }
  // one change at a time: asked again meanwhile, the last wish counts. Nothing is drawn until the new one stands
  async setQuality(q) { if (!QUALITY[q] || !this.turning && q === this.quality) return; this.wish = q; return this.turning ||= (async () => { try { while (this.wish !== this.quality) await this.change(this.wish); } finally { this.turning = null; } })(); }
  async change(q) { this.busy = true; try { await this.rebuild(q); } finally { this.busy = false; } }
  async rebuild(q) { this.quality = q; const old = [this.p, this.pf, ...Object.values(this.both)].flatMap(o => Object.values(o)); this.pf = {}; this.fz = 0; this.cold = false; this.try = null; if (this.roll) this.roll.cold = false; this.g.programs = this.g.programs.filter(P => !old.includes(P)); for (const P of new Set(old)) this.gl.deleteProgram(P.p); const { g } = this; if (this.sun.size !== QUALITY[q].sun) { this.sun.drop(); this.sun = null; } this.programs(); const { w, h } = this; this.w = 0; this.resize(w, h); await g.ready(); if (this.river) await this.setRiver(this.world); else if (this.world) await this.setWorld(this.world); }
  lens(o) { Object.assign(this.fx, o); }
  snap() { this.fresh = true; }      // after a jump cut: forget the last frames, meter at once

  // where a world point ends up on the screen, lens included: { x, y } in 0..1 from the top left, z < 0 when behind. For marks the HUD puts on things.
  project(p, out = {}) {
    const v = this.v3.set(p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]).applyMatrix4(this.camera.matrixWorldInverse), tx = Math.tan(this.camera.fov * Math.PI / 360) * this.w / this.h, k = this.barrel(); let x = v.x / Math.abs(v.z) / tx, y = v.y / Math.abs(v.z) / tx; const R = Math.hypot(x, y); let r = R; for (let i = 0; i < 6; i++) r = R * (1 + k) / (1 + k * r * r); const s = R > 1e-6 ? r / R : 1;
    out.x = .5 + .5 * x * s; out.y = .5 - .5 * y * s * this.w / this.h; out.z = -v.z; return out;
  }
  barrel() { return .24 * this.fx.fpv; }

  writeFrame(dt, t) {
    const { frame: F, camera: C, look: L, sun: S, fx, W, H } = this, gl = this.gl, k = this.barrel(), asp = this.h / this.w, over = (1 + k * (1 + asp * asp)) / (1 + k); this.over = over; C.updateMatrixWorld();
    const ty = this.ty = Math.tan(C.fov * Math.PI / 360) * over, tx = this.tx = ty / asp, n = this.n, e = C.matrixWorld.elements, near = C.near, far = this.river ? 9000 : Math.max(C.far, 600), M = this.proj.elements;
    const eye = this.eye; if (Math.hypot(eye[0] - e[12], eye[1] - e[13], eye[2] - e[14]) > 6) this.fresh = true; this.eye0[0] = eye[0]; this.eye0[1] = eye[1]; this.eye0[2] = eye[2]; eye[0] = e[12]; eye[1] = e[13]; eye[2] = e[14]; this.weather();
    this.prev.copy(this.vpn); const o = this.old ||= [1, 1, 1, 1]; o[0] = this.uvx || 1; o[1] = this.uvy || 1; o[2] = this.lw || this.rw; o[3] = this.lh || this.rh; this.uvx = this.rw / W; this.uvy = this.rh / H; this.lw = this.rw; this.lh = this.rh;
    M.fill(0); M[0] = 1 / tx; M[5] = 1 / ty; M[10] = -(far + near) / (far - near); M[11] = -1; M[14] = -2 * far * near / (far - near); this.vpn.multiplyMatrices(this.proj, C.matrixWorldInverse);
    const j = n % 16 + 1; this.jit[0] = halton(j, 2) - .5; this.jit[1] = halton(j, 3) - .5; M[8] = -2 * this.jit[0] / this.rw; M[9] = -2 * this.jit[1] / this.rh; this.vp.multiplyMatrices(this.proj, C.matrixWorldInverse); this.inv.copy(this.vp).invert(); if (this.fresh) { this.prev.copy(this.vpn); this.eye0[0] = eye[0]; this.eye0[1] = eye[1]; this.eye0[2] = eye[2]; }
    F.set(this.vp.elements, 0); F.set(this.vpn.elements, 16); F.set(this.prev.elements, 32); F.set(this.inv.elements, 48); let i = 64; const put = (a, b, c, d) => { F[i++] = a; F[i++] = b; F[i++] = c; F[i++] = d; };
    put(eye[0], eye[1], eye[2], t % 3600); put(this.eye0[0], this.eye0[1], this.eye0[2], n % 64); put(SUN[0], SUN[1], SUN[2], 1 / S.size); put(L.sun[0], L.sun[1], L.sun[2], L.sunMist); put(L.sky[0], L.sky[1], L.sky[2], L.leak);
    if (this.river) S.plan(eye, -e[8], -e[10], this.O, this.fresh ? 0 : dt);
    const m = S.map || [1, 1, 0, 0], my = S.mapY || [0, 1, 0, 0], vo = S.volO || [0, 0, 0], vs = S.volS || [1, 1, 1]; put(m[0], m[1], m[2], m[3]); put(my[0], my[1], my[2], my[3]); const wide = this.hi = this.far?.baked ? ramp(...OUT_OF, eye[1]) : 0, near_ = QUALITY[this.quality].far; this.reach = Math.min(near_ + Math.max(0, eye[1] - 24) * 3, 175); this.reach += (near_ - this.reach) * wide; put(vo[0], vo[1], vo[2], this.reach); put(vs[0], vs[1], vs[2], this.flashes.n);
    put(this.rw, this.rh, 1 / this.rw, 1 / this.rh); put(this.uvx, this.uvy, this.world ? this.world.waterY : -1e3, dt); put(this.river ? 0 : HALF, eye[0] < 0 ? -1 : 1, eye[2] < 0 ? -1 : 1, 85); put(L.fog, 1 / L.fogH, this.world ? this.world.waterY : 0, L.fogAll + (L.haze - L.fogAll) * wide); put(tx, ty, L.wind, QUALITY[this.quality].detail);
    put(L.mistAll, L.mistSky, L.mistSun, L.shade); put(...o); put(e[0] * tx, e[1] * tx, e[2] * tx, 0); put(e[4] * ty, e[5] * ty, e[6] * ty, 0); put(-e[8], -e[9], -e[10], 0);
    const sh = this.assets?.SH; for (let q = 0; q < 9; q++) sh ? put(sh[q][0], sh[q][1], sh[q][2], 0) : put(q ? 0 : 1, q ? 0 : 1, q ? 0 : 1, 0);
    let b = 0; for (const c of this.scene.children) { const r = c.userData.shadow; if (r && c.visible && b < 4) { const p = c.matrixWorld.elements; put(c.position.x, c.position.y, c.position.z, r); b++; } } for (; b < 4; b++) put(0, 0, 0, 0);
    const fl = this.flashes.data; for (let q = 0; q < fl.length; q++) F[i++] = fl[q]; const k0 = this.shock; put(k0[0], k0[1], k0[2], k0[3]); const a = S.sunIn, c = S.volIn; if (a) { put(a[0], a[1], a[2], a[3]); put(c[0], c[1], c[2], c[3]); } else { put(0, 0, 0, 0); put(0, 0, 0, 0); } const O = this.O; put((O[0] % 8192 + 8192) % 8192, (O[1] % 8192 + 8192) % 8192, wide, this.ridge); put(L.night, L.rain, this.chill, L.flakes); const sb = this.snow; put(sb[0] + O[1], sb[1] + O[1], sb[2] + O[1], sb[3] + O[1]);
    const mv = this.mover, mn = mv.now.elements, mw = mv.was.elements; if (this.fresh || Math.abs(mn[12] - mw[12]) + Math.abs(mn[13] - mw[13]) + Math.abs(mn[14] - mw[14]) > 4) mv.was.copy(mv.now); mv.by.multiplyMatrices(mv.was, mv.t.copy(mv.now).invert()); mv.was.copy(mv.now);
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.uFrame.id); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, F);
  }

  render(dt = 0, t = 0) {
    const t0 = performance.now(), { g, gl, t: T, f: B, p, clock, sun: S, assets: A, fx, look: L } = this; if (!this.world || this.busy) return; clock.poll(); if (clock.ms) this.stats.gpuMs = +clock.ms.toFixed(2); this.govern(dt); const fresh = this.fresh, q = QUALITY[this.quality]; this.writeFrame(dt, t); const w = this.rw, h = this.rh, n = this.n;
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.colorMask(true, true, true, true); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.STENCIL_TEST); gl.disable(gl.POLYGON_OFFSET_FILL); gl.disable(gl.CULL_FACE); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    if (!clock.each) clock.start('shapes'); if (this.river) { this.frosty(); this.tend(); }
    g.bind(B.gbuf, w, h); gl.depthMask(true); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); this.forest.draw(this.eye, this.vpn.elements, this.reach, clock); const wide = this.hi > 0; if (wide) this.far.draw(this.forest.planes, this.eye, this.O, A.noise, clock);
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.BLEND);
    clock.half(); clock.mark('ao'); g.bind(B.lin, w / 2, h / 2); g.use(p.lin); g.tex('tDepth', T.depth); g.full(); g.bind(B.ao, w / 2, h / 2); g.use(p.ao); g.tex('tLin', T.lin); g.tex('tNrm', T.nrm); g.full(); g.bind(B.ao2, w / 2, h / 2); g.use(p.aoBlur); g.tex('tLin', T.lin); g.tex('tAO', T.ao); g.full();
    clock.mark('mist'); const c = n & 1; g.bind(B.air[2], w / 4, h / 4); g.use(this.prog(wide ? 'marchHigh' : 'march')); g.tex('tLin', T.lin); g.tex('tNoise', A.noise); S.bindLight(A.env); g.full();
    g.use(p.airBlur); g.bind(B.air[3], w / 4, h / 4); g.tex('tAir', T.air[2]); g.tex('tOld', T.air[1 - c]); g.f2('uDir', 1, 0); g.f1('uKeep', 0); g.full(); g.bind(B.air[c], w / 4, h / 4); g.tex('tAir', T.air[3]); g.f2('uDir', 0, 1); g.f1('uKeep', fresh ? 0 : .86); g.full(); const air = T.air[c];
    clock.mark('light'); g.bind(B.hdr, w, h); g.use(this.prog(wide ? 'lightHigh' : 'light')); g.tex('tAlb', T.alb); g.tex('tNrm', T.nrm); g.tex('tDepth', T.depth); g.tex('tAO', T.ao2); g.tex('tAir', air); g.tex('tPrev', T.hist[1 - c]); g.tex('tNoise', A.noise); S.bindLight(A.env); g.full();
    if (this.flashes.n) { clock.mark('flashes'); this.drawFlashes(); }
    clock.mark('guests'); if (this.scene.children.length) this.drawGuests(air);
    if (q.motes) { g.bind(B.hdrz, w, h); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE); g.use(p.mote); S.bindLight(A.env); gl.bindVertexArray(g.empty); gl.drawArrays(gl.POINTS, 0, this.chill > .5 ? q.motes >> 2 : q.motes); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); }      // (in winter a few are left: ice dust that glitters in the sun)
    clock.mark('taa'); g.bind(B.hist[c], w, h); g.use(p.taa); this.moveBy(); g.tex('tCol', T.hdr); g.tex('tDepth', T.depth); g.tex('tOld', T.hist[1 - c]); g.f4('uJit', this.jit[0], this.jit[1], fresh ? 1 : 0, 0); g.full();
    clock.mark('motion blur'); const shut = fresh || dt <= 0 ? 0 : .5 * fx.blur * Math.min(1.5, 1 / 60 / dt); if (shut) { g.bind(B.smear, w / 2, h / 2); g.use(p.smear); this.moveBy(); g.tex('tCol', T.hist[c]); g.tex('tLin', T.lin); g.f4('uShut', shut, 0, 0, 0); g.full(); }
    g.bind(B.blur, w, h); g.use(p.blur); this.moveBy(); g.tex('tCol', T.hist[c]); g.tex('tDepth', T.depth); g.tex('tSmear', T.smear); g.f4('uShut', shut, 0, 0, 0); g.full();
    // rain: after the smoothing, which would wipe out anything that is somewhere else in every frame
    if (L.rain > .02) { clock.mark('rain'); g.bind(B.blur, w, h); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE); g.use(p.rain); g.tex('tSky', S.sky); g.tex('tDepth', T.depth); g.f4('uRain', L.rain, 0, 0, 0); gl.bindVertexArray(g.empty); gl.drawArrays(gl.LINES, 0, 2 * Math.round(q.rain * L.rain)); gl.disable(gl.BLEND); }
    // falling snow, for the same reason. Laid over what is behind it (a flake hides what it covers), so it shows before a dark trunk and is lost before the snow, as it is
    if (L.flakes > .02 || this.try === 'flake') { clock.mark('snow'); g.bind(B.blur, w, h); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); g.use(p.flake); g.tex('tDepth', T.depth); S.bindLight(A.env); gl.bindVertexArray(g.empty); gl.drawArrays(gl.POINTS, 0, Math.max(1, Math.round(q.rain * 2.4 * L.flakes))); gl.disable(gl.BLEND); }
    const fence = this.fence.on && !this.river; if (fence || this.sparks.nBits || this.sparks.nPuffs) { clock.mark('fight'); if (fence) this.fence.draw(this, T, B); this.sparks.draw(this, T, B, air); }
    clock.mark('glow'); g.use(p.down); let src = T.blur; T.glow.forEach((x, i) => { g.bind(B.glow[i], x.w, x.h); g.tex('tCol', src); g.f4('uStep', 1 / src.w, 1 / src.h, i ? 0 : 1, 0); g.full(); src = x; });
    g.use(p.up); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ZERO); src = T.glow[5]; for (let i = 4; i >= 0; i--) { const x = T.glowUp[i]; g.bind(B.glowUp[i], x.w, x.h); gl.disable(gl.BLEND); g.tex('tCol', T.glow[i]); g.f4('uStep', 0, 0, .45, 0); g.full(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); g.tex('tCol', src); g.f4('uStep', 1 / src.w, 1 / src.h, .75, 0); g.full(); src = x; } gl.disable(gl.BLEND);
    g.bind(B.ev[c], 1, 1); g.use(p.meter); g.tex('tCol', T.glow[3]); g.tex('tOld', T.ev[1 - c]); g.f4('uAdapt', fresh ? 1 : 1 - Math.exp(-dt * 1.1), L.key, L.evLo, L.evHi); g.full();
    clock.mark('lens'); g.bind(null, this.w, this.h); g.use(this.prog('lens')); g.tex('tCol', T.blur); g.tex('tGlow', T.glowUp[0]); g.tex('tWide', T.glowUp[3]); g.tex('tEV', T.ev[c]); g.tex('tNoise', A.noise); g.f4('uLens', this.barrel(), this.over, fx.noise, fx.static); g.f4('uLook', fx.fpv, t % 97 + .017, L.contrast, L.colour); g.f4('uOut', this.w, this.h, this.h / this.w, fx.snow); g.full();
    clock.stop(); this.n++; this.fresh = false; const st = this.stats, F = this.forest; st.tris = Math.round(F.tris); st.calls = F.calls; st.cpuMs = st.cpuMs ? st.cpuMs + (performance.now() - t0 - st.cpuMs) * .1 : performance.now() - t0;
  }
  // safety net: if the card can't keep up draw fewer pixels, slowly and never in steps you'd see. The shapes are not much over 0.7 of the pixels' time; what is read beyond that is the card waiting for
  // the processor, which fewer pixels do not mend. So the whole reading is only believed while frames really come late (late: how many did in the last 20 seconds or so)
  govern(dt) { const c = this.clock, q = QUALITY[this.quality]; this.late = Math.min(1, this.late * Math.exp(-dt / 20) + (dt > .025 ? .34 : 0)); if (!this.auto || c.each || !c.ms || ++this.seedN % 12) return; const ms = this.late > .5 ? c.ms : Math.min(c.ms, c.px * 1.8); if (ms > q.target * 1.07) this.setScale(this.scale * .97); else if (ms < q.target * .86 && this.scale < 1) this.setScale(this.scale * 1.02); }

  moveBy() { this.gl.uniformMatrix4fv(this.g.P.u.uMove, false, this.mover.by.elements); }
  drawFlashes() {
    const { g, gl, t: T, f: B, p, flashes: F } = this; g.bind(B.hdr, this.rw, this.rh); g.use(p.flash); g.tex('tAlb', T.alb); g.tex('tNrm', T.nrm); g.tex('tDepth', T.depth); g.tex('tAO', T.ao2); g.tex('tLin', T.lin); g.tex('tNoise', this.assets.noise); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE); gl.colorMask(true, true, true, false); gl.enable(gl.SCISSOR_TEST);
    for (let i = 0; i < F.n; i++) { const D = F.data, o = i * 8, b = flashBox(this, D[o], D[o + 1], D[o + 2], D[o + 3]); if (!b) continue; gl.scissor(b[0], b[1], b[2], b[3]); g.f4('uL', D[o], D[o + 1], D[o + 2], D[o + 3]); g.f4('uC', D[o + 4], D[o + 5], D[o + 6], D[o + 7]); g.f4('uK', FLASH.mist * F.mist[i], FLASH.bounce, F.shadow[i], 0); g.full(); }
    gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.colorMask(true, true, true, true);
  }

  // ---- guests
  drawGuests(air) {
    const { renderer: r, guestCam: G, camera: C, gl, g } = this; for (let i = 0; i < 16; i++) gl.bindSampler(i, null); if (this.guestU) { this.fake.tAir.tex = air; this.props(this.fake.tAir).__webglTexture = air.id; this.guestU.tAir.value = this.fake.tAir; }
    G.matrixWorld.copy(C.matrixWorld); G.matrixWorldInverse.copy(C.matrixWorldInverse); G.projectionMatrix.copy(this.proj); G.projectionMatrixInverse.copy(this.proj).invert(); G.layers.mask = C.layers.mask;
    r.resetState(); this.rt.viewport.set(0, 0, this.rw, this.rh); this.rt.scissorTest = false; r.setRenderTarget(this.rt); r.render(this.scene, G); r.setRenderTarget(null); gl.bindBufferBase(gl.UNIFORM_BUFFER, this.uFrame.b, this.uFrame.id); gl.bindBufferBase(gl.UNIFORM_BUFFER, this.forest.uDraw.b, this.forest.uDraw.id); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.colorMask(true, true, true, true); gl.disable(gl.POLYGON_OFFSET_FILL);
  }
  props(t) { return this.renderer.properties.get(t); }
  shareTextures() { const S = this.sun; if (!S.sky || !this.assets) return; const set = (k, t, C = THREE.Texture) => { const f = this.fake[k] ||= new C(); this.props(f).__webglTexture = t.id; this.props(f).__webglInit = true; this.guestU[k].value = f; }; set('tSun', S.tex); set('tSky', S.sky, THREE.Data3DTexture); set('tSunny', S.sunny, THREE.Data3DTexture); set('tEnv', this.assets.env); set('tNoise', this.assets.noise); set('tAir', this.t.air[0]); for (const f of Object.values(this.fake)) f.version = 0; }
  // a material for things that must sit in the jungle's light, shadow and mist. Takes: color, map, normalMap, roughnessMap (G rough, B metal), emissiveMap, emissive, emissiveIntensity, roughness, metalness, opacity,
  // transparent, alphaTest, side, vertexColors, depthWrite, blending; attached: true for the quad you fly (it moves with the camera, so it gets no motion blur); moves: true for the one guest whose place is in
  // stage.mover.now. glsl: { vhead, vshape, vbody, head, body }, uniforms: { name: { value } }: a few lines of its own (see the marks in light.js).
  material(o = {}) {
    if (!this.guestU) { this.guestU = {}; this.fake = {}; for (const k of ['tSun', 'tSky', 'tSunny', 'tEnv', 'tAir', 'tNoise']) this.guestU[k] = { value: null }; if (this.assets && this.sun.sky) this.shareTextures(); }
    const col = new THREE.Color(o.color ?? 0xffffff), glow = new THREE.Color(o.emissive ?? 0).multiplyScalar(o.emissiveIntensity ?? 1), defines = { GUEST: 1, STILL: o.attached ? '0.' : o.moves ? '.75' : '1.' }, X = o.glsl || {}, fill = (s, a, b, c) => s.replace('//@head', () => a || '').replace('//@body', () => b || '').replace('//@shape', () => c || '');
    if (o.map) defines.HAS_MAP = 1; if (o.normalMap) defines.HAS_NORMAL = 1; if (o.roughnessMap) defines.HAS_ROUGH = 1; if (o.emissiveMap) defines.HAS_GLOW = 1; if (o.alphaTest) defines.CUT = o.alphaTest.toFixed(3); if (o.transparent) defines.SEE_THROUGH = 1;
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: fill(guestVS, X.vhead, X.vbody, X.vshape), fragmentShader: fill(guestFS, X.head, X.body), defines, uniforms: { ...o.uniforms, ...this.guestU, uColour: { value: col }, uGlow: { value: glow }, uPBR: { value: new THREE.Vector4(o.roughness ?? .6, o.metalness ?? 0, o.opacity ?? 1, 0) }, tMap: { value: o.map || null }, tNormal: { value: o.normalMap || null }, tRough: { value: o.roughnessMap || null }, tGlow: { value: o.emissiveMap || null } },
      transparent: !!o.transparent, side: o.side ?? THREE.FrontSide, vertexColors: !!o.vertexColors, depthWrite: o.depthWrite ?? !o.transparent, blending: o.blending ?? THREE.NormalBlending }); m.color = col; m.emissive = glow; return m;
  }
  async profile(n = 40, each = () => {}) { const c = this.clock; c.each = true; c.sum = {}; const auto = this.auto; this.auto = false; for (let i = 0; i < n; i++) { each(i); this.render(1 / 60, 5 + i / 60); await new Promise(r => requestAnimationFrame(r)); } for (let i = 0; i < 20 && c.open.length; i++) { await new Promise(r => setTimeout(r, 20)); c.poll(); } c.each = false; this.auto = auto; return Object.fromEntries(Object.entries(c.sum).map(([k, v]) => [k, +(v[0] / v[1]).toFixed(2)])); }
}
