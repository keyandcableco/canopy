// Canopy — js/grow/river.js: the endless river as the page sees it: the pieces that stand round you, grown by a worker (river-worker.js) while you fly. To the flight and the picture it is a jungle like the one growJungle() returns.
//   const R = new River({ seed, meshes, surfaces, worker }); R.on = { add(piece), drop(k) }; await R.begin(k, onProgress); then R.follow(p, v) once a frame; R.end()          (more in DEV.md; worker: false grows in this thread)
//   run: true is the river of the run before the storm (js/run/run.js): R.rewind() goes back to its start at once
//   R.spawn { p, yaw }, R.height(x, z), R.waterY, R.top, R.solids, R.windows and R.ways (refilled in place, R.changed counts up), R.way(s), R.mid(z), R.side(x, z), R.pieces: k > piece, R.ready(z), R.cold(z), R.under(x, z)
import { SEED } from '../const.js';
import { Country, L, REACH, over, pieceOf } from './country.js';
import { STEP } from './land.js';
import { iced } from './climate.js';
import { Patches } from '../fly/patches.js';

const AHEAD = 4, BEHIND = 3;                 // pieces that stand before and behind the one you are in
const FIRST = [-1, 0, 1, 2, 3, 4];                 // those that have to stand before you may fly, in an order that grows quickly
const TURN = 15;                             // metres back the way you came until that counts as the way you fly
const MEMORY = 3;                            // the worker remembers the plan of so many pieces to each side of the last one
const REST = 90;                            // frames from one piece until the next is asked for, unless it is needed soon: one right after the other they make the picture stumble. At 25 m/s you use one up in 144
const PATIENCE = 20000;                      // milliseconds without an answer until the worker counts as dead
const TOP = 118, LOW = 56;                  // the ceiling: high over the crowns, for the wide view; in the run before the storm only a few metres over the highest of them by the river
export { L, REACH };

export class River {
  constructor({ seed = SEED, meshes = null, surfaces = null, run = false, worker = typeof Worker !== 'undefined' } = {}) {
    this.seed = seed; this.C = new Country(seed, { run }); this.first = run ? new Map() : null; this.pieces = new Map(); this.on = {}; this.waterY = 0; this.top = run ? LOW : TOP; this.windows = []; this.ways = [[], []]; this.changed = 0; this.solids = new Patches(run ? this.height : (x, z) => { const h = this.height(x, z); return h < 0 && iced(-z) ? 0 : h; }) /* (where the water is ice one can land on it) */; this.spawn = { p: [0, 0, 0], yaw: 0 };
    this.ks = []; this.k = 0; this.dir = 1; this.best = 0; this.asked = this.came = this.wait = null; this.bad = new Set(); this.busy = true; this.hk = null; this.hg = null; this.start = { seed, meshes, surfaces, run }; this.tries = 0; this.rest = REST; this.idle = 0;
    if (worker) this.hire();
  }
  // a worker, in place of the one there was
  hire() { this.worker?.terminate(); const w = this.worker = new Worker(new URL('./river-worker.js', import.meta.url), { type: 'module' }); w.onmessage = e => this.arrive(e.data); w.onerror = e => this.arrive({ k: this.asked, error: e.message || 'the river worker did not start' }); w.postMessage({ start: this.start }); }
  mid(z) { return this.C.mid(z); }
  side(x, z) { return this.C.side(x, z); }
  ready(z) { return this.pieces.has(pieceOf(z)); }
  way(s) { return this.ways[s]; }
  cold(z) { return this.C.cold(z); }          // 0 jungle .. 1 winter (climate.js); never cold in the run before the storm
  // what the ground is where it is frozen: 'ice' over the water, 'snow' on land; undefined where it is as ever. No crash into water on ice: one can land on it
  // This and the ground of the solids (constructor) change together, by iced() of climate.js alone. R.height stays the bed (DEV.md)
  under(x, z) { return iced(-z, this.C.run) ? (this.height(x, z) < this.waterY ? 'ice' : 'snow') : undefined; }

  // from the grid of the piece that stands there; elsewhere the same points worked out one by one, so there is no step between the two (that is slow: a piece's giants have to be planned first)
  height = (x, z) => {
    const k = pieceOf(z); if (k !== this.hk) { this.hk = k; this.hg = this.pieces.get(k)?.g || null; } const g = this.hg; if (g && x >= g.x0 && x <= g.x1) return over(g, x, z);
    const i = Math.floor(x / STEP), j = Math.floor(z / STEP), a = x / STEP - i, b = z / STEP - j, C = this.C; return (C.lone(i, j) * (1 - a) + C.lone(i + 1, j) * a) * (1 - b) + (C.lone(i, j + 1) * (1 - a) + C.lone(i + 1, j + 1) * a) * b;
  };

  // ---- the pieces
  async begin(k = 0, onProgress = null) {
    this.busy = true; for (const j of this.ks.slice()) this.remove(j); this.k = k; this.dir = 1; this.best = k * L; this.came = null; this.bad.clear();
    for (let i = 0; i < FIRST.length; i++) { onProgress?.(i / FIRST.length); const j = k + FIRST[i]; let P = this.first?.get(j); if (!P) { P = await this.grow(j); this.first?.set(j, P); } this.take(P); }
    this.place(k); onProgress?.(1); this.busy = false; return this;
  }
  // back to where a run starts: its first pieces were kept. True if they had to be laid down again
  get fresh() { return FIRST.every(j => this.pieces.has(j)); }
  async rewind() { if (this.fresh) { this.k = this.best = 0; this.dir = 1; return false; } await this.begin(0); return true; }
  end() { this.busy = true; clearTimeout(this.timer); this.worker?.terminate(); this.worker = this.grower = null; this.wait = this.came = null; }

  // once a frame. p: where you are, v: how fast you fly (left out: only where you are counts)
  follow(p, v) {
    if (this.busy) return; const k = pieceOf(p[2]), s = -p[2] * this.dir; if (k !== this.k) { this.k = k; this.C.forget(k - 7, k + 7); }
    if (s > this.best) this.best = s; else if (this.best - s > TURN || (v && this.best - s > 3 && v[2] * this.dir > 5)) { this.dir = -this.dir; this.best = -s; }
    if (this.came) { const c = this.came; this.came = null; if (this.wanted(c.k) && !this.pieces.has(c.k)) this.take(c); }
    for (let i = 0; i < this.ks.length; i++) if (!this.wanted(this.ks[i])) { this.remove(this.ks[i]); break; }          // one a frame is quick enough
    this.idle++; if (this.asked === null && !this.came) { const j = this.next(), d = j === null ? 0 : (j - this.k) * this.dir; if (j !== null && (d >= 0 && d < AHEAD - 1 || this.idle > this.rest)) this.ask(j); }
  }
  wanted(j) { const d = (j - this.k) * this.dir; return d <= AHEAD && d >= -BEHIND; }
  next() { for (let d = 0; d <= AHEAD; d++) { const j = this.k + d * this.dir; if (!this.pieces.has(j) && !this.bad.has(j)) return j; } for (let d = 1; d <= BEHIND; d++) { const j = this.k - d * this.dir; if (!this.pieces.has(j) && !this.bad.has(j)) return j; } return null; }
  ask(j) {
    this.asked = j; const from = j - MEMORY, to = j + MEMORY; if (this.worker) { clearTimeout(this.timer); this.timer = setTimeout(() => this.arrive({ k: j, error: 'no answer' }), PATIENCE); this.worker.postMessage({ k: j, from, to }); return; }
    if (!this.grower) { import('./piece.js').then(({ Grower }) => { this.grower = new Grower(this.start); this.ask(j); }, e => this.arrive({ k: j, error: String(e) })); return; } const { piece } = this.grower.grow(j); this.grower.forget(from, to); this.arrive({ piece });
  }
  grow(j) { return new Promise((ok, no) => { this.wait = { j, ok, no }; this.ask(j); }); }
  // a piece came, or did not: then it is tried once more with a fresh worker. After that it is bad: the river ends there (js/game.js)
  arrive({ piece, k, error }) {
    clearTimeout(this.timer); const j = piece ? piece.k : k, w = this.wait; if (j === this.asked) this.asked = null; if (error) console.error('river, piece ' + j + ': ' + error); if (!error) this.tries = 0; else if (this.worker && j !== null && ++this.tries < 2) { this.hire(); this.ask(j); return; } else this.tries = 0;
    if (w && (w.j === j || error)) { this.wait = null; if (error) w.no(new Error(error)); else w.ok(piece); } else if (error) this.bad.add(j); else { this.came = piece; this.idle = 0; }
  }
  take(P) {
    const { o, ground: G } = P; P.g = { x0: o[0], z0: o[1], x1: o[0] + (G.n - 1) * STEP, n: G.n, m: G.m, h: G.h }; this.pieces.set(P.k, P); this.solids.add(P.k, o, P.solids); this.gather(); this.on.add?.(P);
  }
  remove(j) { this.pieces.delete(j); this.solids.drop(j); this.gather(); this.on.drop?.(j); }
  // gaps and ways of what stands now, in flying order
  gather() { this.hk = null; this.changed++; const { windows: W, ways } = this; W.length = 0; for (const w of ways) w.length = 0; this.ks = [...this.pieces.keys()].sort((a, b) => a - b); for (const j of this.ks) { const P = this.pieces.get(j); W.push(...P.windows); P.ways.forEach((w, s) => ways[s].push(...w)); } }
  // the start: on the easy way, facing up the river, with room before the next gap
  place(k) { this.spawn = this.stand(this.pieces.get(k).ways[0][6][2]); }
  // the first such place from z on, on what stands
  stand(z) { const P = this.ways[0], near = this.windows.filter(w => w.route === 0); let i = 1; while (i < P.length - 8 && (P[i][2] > z || near.some(w => { const d = P[i][2] - w.c[2]; return d > -6 && d < 24; }))) i++; const a = P[i - 1], b = P[i + 1]; return { p: P[i].slice(), yaw: -Math.atan2(b[0] - a[0], a[2] - b[2]) }; }
}
