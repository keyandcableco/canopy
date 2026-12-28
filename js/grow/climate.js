// Canopy — js/grow/climate.js: how cold it is so many metres up the river (s = -z). The river itself stays level (water is 0 everywhere: picture, ceiling, far view and link count on it), so "the land rises into snow"
// is told by the climate alone: the far ridges whiten from the top down, firs mix into the wood, then snow lies and the water freezes; later it thaws, and a year on it all comes again.
// One year is as long as the journey (36 masts of 720 m), so the snow always falls in the same lights: late gold, the moon, then daybreak. Pure sums, the same for grower, flight and picture; the shader has cold() once more (chill, js/render/glsl.js).
// run: the river of the run before the storm, which is never cold: a golden jungle evening, and its pieces have no room for more.
import { smooth, lerp } from './num.js';

export const YEAR = 25920, CLIMB = [15840, 17280], THAW = [26400, 27840], FIRS = 14400, RIDGE = 9000;          // metres: from snow to snow; over which the snow comes (full at the second camp) and goes again; where the first firs stand and where the first ridge is white, both before the snow
const TAIL = 1440, TURN = 4320;          // firs and white ridges outlast the thaw by so much; and so far into a year the band that counts is still last year's (its tail has ended, the next ridge is not white yet: nothing is to be seen of the change)

// [from, full, thawFrom, thawTo] of the snow that matters at s
export function band(s) { const n = Math.max(0, Math.floor((s - TURN) / YEAR)) * YEAR; return [CLIMB[0] + n, CLIMB[1] + n, THAW[0] + n, THAW[1] + n]; }
// 0 jungle .. 1 winter
export function cold(s, run = false) { if (run) return 0; const b = band(s); return smooth(b[0], b[1], s) * (1 - smooth(b[2], b[3], s)); }
export const iced = (s, run = false) => cold(s, run) > 0.5;          // the water is ice and the ground is snow: the ONE line flight, grower and shader share
// how many of the trees are conifers, 0..1: they come before the snow and stay after it
export function firs(s, run = false) { if (run) return 0; const b = band(s); return smooth(b[0] - TAIL, b[1], s) * (1 - smooth(b[2], b[3] + TAIL, s)); }
// metres over the water above which the far ridges are white
export function snowline(s, run = false) { if (run) return 1e4; const b = band(s); return lerp(lerp(520, 0, smooth(b[0] - CLIMB[0] + RIDGE, b[0], s)), 520, smooth(b[3], b[3] + TAIL, s)); }
