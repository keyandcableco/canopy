// Canopy — js/render/lights.js: the lights: morning, mist, storm, gold and moon, and winter for the snow. The sun never moves (the light holes in the crowns were grown for where it stands): a light is only other numbers in stage.look.
// Up the river they come one after the other, a day long as the whole journey, each sliding slowly into the next; an arena of the round jungle has one of its own.
//
//   shine(stage.look, 'moon')              one light                    shine(stage.look, 'storm', 'gold', .3)      part of the way from one to the next
//   shine(stage.look, ...hour(metres))     as it is that far up the river            breathe(stage.look, seed, metres)      and then the air of the place it is in      air(stage.look, 'gorge')      or of a place by name
import { LOOK } from './stage.js';
import { stretch, share } from '../grow/places.js';

// what each light changes in LOOK (stage.js). rain: 0..1, night: 0..1 (for the sound: who sings), flakes: 0..1 (how hard snow falls; that it lies is the world's matter: jungle.winter)
export const LIGHTS = {
  morning: {},
  mist: { sun: [6.5, 6.1, 5.3], sunMist: 1.5, sky: [3.4, 3.65, 3.75], fog: .040, fogH: 8, fogAll: .0042, haze: .0011, mistSky: .27, contrast: 1.42, colour: 1.12, wind: .5 },
  storm: { sun: [.55, .60, .66], sunMist: .6, sky: [1.55, 1.80, 2.0], leak: .50, fog: .012, fogH: 30, fogAll: .0056, haze: .0010, mistAll: .034, mistSky: .27, key: .40, evHi: 3.2, contrast: 1.50, colour: 1.08, wind: 3.2, rain: 1, fire: .6 },
  gold: { sun: [25, 13.2, 5.9], sunMist: 2.3, sky: [2.1, 2.0, 2.35], leak: .25, fogAll: .0025, haze: .00045, contrast: 1.52, colour: 1.18, wind: .8 },
  moon: { sun: [.62, .95, 1.45], sunMist: 2.6, sky: [.045, .075, .135], leak: .05, fogAll: .0027, haze: .00030, mistAll: .045, key: .25, evHi: 4.2, contrast: 1.36, colour: .95, wind: .7, night: 1, fire: .22 },
  // a winter morning, the low sun breaking through thin cloud while it still snows a little: cold white sun, a strong blue sky (the shadows on the snow are its colour), nothing sifted green. Exposed for the snow:
  // bright, but with its drifts and tracks in it; the trunks go dark against it, as a camera has them. Not one of the river's lights
  winter: { sun: [11.8, 11.0, 10.0], sunMist: 1.5, sky: [2.5, 3.2, 4.5], leak: .02, fog: .0085, fogH: 16, fogAll: .0034, mistAll: .030, mistSky: .30, mistSun: .034, shade: 1.25, key: .50, evLo: .12, evHi: 1.5, contrast: 1.40, colour: 1.02, wind: .55, flakes: .5 }
};
export const DAY = ['morning', 'mist', 'storm', 'gold', 'moon'], HOUR = 5184, SLIDE = .4;      // the river's day. Metres of river to one light (five of them are the way from the first camp to the last), and how much of that slides into the next

const AS = ['rain', 'night', 'flakes'], FULL = Object.fromEntries(Object.keys(LIGHTS).map(n => [n, { ...LOOK, ...LIGHTS[n] }]));
// between two lights every number goes by its ratio, so that a bright one does not drown the way to a dark one; rain and night may be 0 and go straight
const mid = (a, b, k) => a === b ? a : a * (b / a) ** k;
export function shine(look, a, b = a, k = 0) { const A = FULL[a], B = FULL[b]; for (const n in A) { const u = A[n], v = B[n]; if (typeof u === 'number') look[n] = AS.includes(n) ? u + (v - u) * k : mid(u, v, k); else { if (look[n] === LOOK[n]) look[n] = [...u]; for (let i = 0; i < 3; i++) look[n][i] = mid(u[i], v[i], k); } } return look; }
// winter up the river is the world, not an hour (js/grow/climate.js), but it changes whatever light it is: c (0..1, how cold it is where one flies) takes every number and colour 45% of the way to the light `winter`,
// by ratio, and lets snow fall. After shine(), before breathe(). c = 0 touches nothing
export function chill(look, c) { if (!(c > 0)) return look; const W = FULL.winter, k = .45 * c; for (const n in W) { const v = W[n], u = look[n]; if (AS.includes(n) || n === 'fire') continue; if (typeof v === 'number') look[n] = mid(u, v, k); else for (let i = 0; i < 3; i++) u[i] = mid(u[i], v[i], k); } look.flakes = .5 * c; return look; }
// which light it is so far up the river: [one, the next, how far towards it]
export function hour(m) { const t = Math.max(0, m) / HOUR, i = Math.floor(t), k = Math.max(0, (t - i - 1 + SLIDE) / SLIDE), n = DAY.length; return [DAY[i % n], DAY[(i + 1) % n], k * k * (3 - 2 * k)]; }

// each place up the river has an air of its own, whatever the light: so many times what the light says (rain and night are left alone). The hall is clear, so that one sees how big it is; mist lies on the flooded wood
const AIR = {
  flooded: { fog: 2.4, fogH: .32, fogAll: .85, sky: [.92, 1.02, 1.08], colour: .94 }, gorge: { fog: .8, fogAll: .8, sunMist: 1.35, sky: [.92, 1, 1.12], leak: 1.2 }, hall: { fog: .35, fogAll: .42, sunMist: 1.7, sky: [1.05, 1, .95] },
  court: { fog: .7, fogAll: 2.1, sunMist: .62, sun: [.9, .92, .96], sky: [1.05, 1, .95] },          // the hall as an arena: hazy enough that one never sees its edge
  thicket: { fogAll: 1.15, leak: 2.1, mistAll: 1.5, sun: [.86, .95, .70], sky: [.90, 1.04, .84], colour: 1.08 }, clearing: { fog: .40, fogAll: .38, sun: [1.12, 1.12, 1.08], sky: [1.12, 1.18, 1.28], mistSky: .55, colour: 1.08 },
  fallen: { fog: .7, fogAll: .75, sun: [1.08, 1.02, .92] }, figs: { fog: 1.25, fogAll: 1.5, sun: [1.05, 1, .85], sky: [1.04, 1, .92], sunMist: 1.25 },
  temple: { fog: .7, fogAll: 2.1, sunMist: .62, sun: [.9, .92, .96], sky: [1.05, 1, .95] },          // a temple by the river has the court's haze: old stone a little way off is a shape in the mist
  works: { fog: .6, fogAll: .8, sunMist: 1.2, sky: [.96, 1, 1.07], colour: .94 }          // the abandoned works lie in the snow: clear cold air, the concrete grey in it
};
export function breathe(look, seed, m) { const p = stretch(seed, m), q = p ? share(p, m) : 0; return q ? air(look, p.name, q) : look; }
// so much (0..1) of a place's air
export function air(look, name, q = 1) { const A = AIR[name]; for (const n in A) { const v = A[n]; if (typeof v === 'number') look[n] *= v ** q; else for (let i = 0; i < 3; i++) look[n][i] *= v[i] ** q; } return look; }

// lightning far off, only while it rains hard: a flash or two over the crowns, and thunder(seconds until one hears it, how near 0..1) for whoever makes the sound
export class Lightning {
  constructor() { this.wait = 6; this.t = 9; this.near = 0; this.twice = 0; this.sure = false; }
  // one right here and now, whatever the weather
  strike() { this.t = 0; this.near = 1; this.twice = .16; this.sure = true; }
  step(dt, look, thunder) {
    if (look.rain < .5 && !this.sure) { this.t = 9; return; } this.t += dt; if (this.t > 1.2) this.sure = false; if (look.rain >= .5 && (this.wait -= dt) < 0) { this.wait = 14 + Math.random() * 22; this.t = 0; this.near = Math.random(); this.twice = .13 + Math.random() * .12; thunder?.(.7 + (1 - this.near) * 3, this.near); }
    const t = this.t, on = t < 1.2 ? Math.exp(-t * 9) + (t > this.twice ? .7 * Math.exp(-(t - this.twice) * 6) : 0) : 0; if (on < .01) return; const f = 1 + on * (1.2 + 2.2 * this.near) * (this.sure ? 1 : (look.rain - .5) * 2); look.sky[0] *= f; look.sky[1] *= f * 1.02; look.sky[2] *= f * 1.08;
  }
}
