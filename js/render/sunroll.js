// Canopy — js/render/sunroll.js: the river's light. The sun map and the two volumes (how open the sky is, how much sun the air gets) cover 256 m round the camera in tiles of 32 m. They wrap
// round like a cylinder: fly on, and the tile that fell out behind becomes the new one ahead. One tile a frame, and only once everything that shades it stands. The shaders look only where a
// tile holds what belongs there (uSunIn, uVolIn); further off, deep in the mist, they guess (glsl.js). Those bounds glide, so a new tile fades in instead of popping up.
import { SunMap } from './light.js';
import { FRAME, FULL_VS, TOOLS, LIGHT } from './glsl.js';
import { LONG } from './rolling.js';

const TILE = 32, N = 8, CELLS = 128, IN = CELLS / N, LAYERS = 48;      // metres; tiles to a side; cells of 2 m to a side, to a tile, upwards
const LOW = -4, TALL = 100, CROWN = 62, OVER = 22;      // the sun map's heights; how high the things that matter for shade are; how far a piece's trees lean out over its neighbours
const LEAD = 24, SLACK = 24;      // the window looks this far ahead; and moves on when its middle is this far off

// 8 x 8 tiles that wrap round: which are there, and the rectangle of them that may be looked at
class Tiles {
  constructor() { this.i = new Int32Array(N * N); this.j = new Int32Array(N * N); this.stamp = new Int32Array(N * N); this.old = new Uint8Array(N * N); this.want = new Float64Array(4); this.now = new Float64Array(4); this.i0 = this.j0 = 0; this.set = false; }
  slot(i, j) { return (j & N - 1) * N + (i & N - 1); }
  holds(i, j) { const q = this.slot(i, j); return this.stamp[q] > 0 && this.i[q] === i && this.j[q] === j; }
  covers(i, j) { return i >= this.i0 && i < this.i0 + N && j >= this.j0 && j < this.j0 + N; }
  // may this tile's place be written over: nobody looks at what is there now
  free(i, j) { const q = this.slot(i, j), A = this.now; if (!this.stamp[q] || this.i[q] === i && this.j[q] === j) return true; const x = this.i[q] * TILE, z = this.j[q] * TILE; return x + TILE <= A[0] || x >= A[2] || z + TILE <= A[1] || z >= A[3]; }
  keep(i, j, stamp) { const q = this.slot(i, j); this.i[q] = i; this.j[q] = j; this.stamp[q] = stamp; this.old[q] = 0; }
  aim(x, z) { const m = N * TILE / 2; if (!this.set || Math.abs(x - this.i0 * TILE - m) > SLACK) this.i0 = Math.round(x / TILE) - N / 2; if (!this.set || Math.abs(z - this.j0 * TILE - m) > SLACK) this.j0 = Math.round(z / TILE) - N / 2; this.set = true; }
  // the largest rectangle without a hole: take away the side with the most holes, of equals the one furthest from x, z
  fit(x, z) {
    let a = this.i0, b = a + N, c = this.j0, d = c + N;
    while (a < b && c < d) { let L = 0, R = 0, T = 0, B = 0, all = 0; for (let j = c; j < d; j++) for (let i = a; i < b; i++) if (!this.holds(i, j)) { all++; if (i === a) L++; if (i === b - 1) R++; if (j === c) T++; if (j === d - 1) B++; } if (!all) break;
      const w = b - a, h = d - c, l = L / h + (x - a * TILE) * 1e-4, r = R / h + (b * TILE - x) * 1e-4, t = T / w + (z - c * TILE) * 1e-4, e = B / w + (d * TILE - z) * 1e-4, m = Math.max(l, r, t, e); if (m === l) a++; else if (m === r) b--; else if (m === t) c++; else d--; }
    const W = this.want; if (a < b && c < d) { W[0] = a * TILE; W[1] = c * TILE; W[2] = b * TILE; W[3] = d * TILE; } else { W[0] = W[2] = x; W[1] = W[3] = z; }
  }
  // the bounds glide to where they should be, `far` metres at most: first in, then out, so they never hold a corner that isn't there. After a jump, at once
  glide(x, z, far) {
    const A = this.now, W = this.want; if (far === Infinity || x < A[0] + 4 || x > A[2] - 4 || z < A[1] + 4 || z > A[3] - 4) { A.set(W); return; }
    let more = true; for (let k = 0; k < 4; k++) { const s = k < 2 ? 1 : -1, gap = (W[k] - A[k]) * s; if (gap > 0) { A[k] += s * Math.min(gap, far); if (gap > far) more = false; } } if (more) for (let k = 0; k < 4; k++) { const s = k < 2 ? 1 : -1, gap = (A[k] - W[k]) * s; if (gap > 0) A[k] -= s * Math.min(gap, far); }
  }
  inside(x, z, m) { const A = this.now; return x > A[0] + m && x < A[2] - m && z > A[1] + m && z < A[3] - m; }
  tell(out, r, O) { out[0] = (r[0] + r[2]) / 2 - O[0]; out[1] = (r[1] + r[3]) / 2 - O[1]; out[2] = (r[2] - r[0]) / 2; out[3] = (r[3] - r[1]) / 2; }
}

export class SunRoll extends SunMap {
  constructor(g, sun, size) {
    super(g, sun, size); const gl = g.gl, wrap = gl.REPEAT; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex.id); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) { gl.texParameteri(gl.TEXTURE_2D, k, wrap); gl.samplerParameteri(this.plain, k, wrap); }
    const W = N * TILE; this.map = [1 / W, 1 / W, 0, 0]; this.mapY = [LOW, 1 / TALL, this.kx, this.kz]; this.volS = [1 / W, 1 / (LAYERS * 2), 1 / W]; this.volO = [-1, -3, -1];
    this.sky = g.texture(CELLS, LAYERS, 'r8', { depth: CELLS }); this.round(this.sky); this.sunny = g.texture(CELLS, LAYERS, 'r8', { depth: CELLS, levels: 4 }); this.round(this.sunny); this.vfb = gl.createFramebuffer();
    this.A = new Tiles(); this.B = new Tiles(); this.count = 0; this.sunIn = new Float32Array(4); this.volIn = new Float32Array(4); this.needIn = new Float32Array(4); this.need = new Float64Array(4); this.hold = new Float64Array(4); this.at = new Float64Array(2); this.lead = new Float64Array(2); this.O = [0, 0]; this.box = new Uint8Array(IN * LAYERS * IN); this.lacks = false; this.full = new Uint8Array(N); this.jobs = 0;
  }
  round(t) { const gl = this.g.gl; gl.bindTexture(gl.TEXTURE_3D, t.id); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.REPEAT); }
  drop() { this.g.gl.deleteFramebuffer(this.vfb); super.drop(); }
  // like the round jungle's, for one tile. uIn: where the sun map ends, uHold: x0, z0, x1, z1 of its tiles that were waited for; the next one may still hold something else
  sunnyProgram() { return this.g.program('sunny', FULL_VS, FRAME + TOOLS + LIGHT + /* glsl */`in vec2 vUV; uniform float uZ; uniform vec4 uCells, uBox, uIn, uHold; out vec4 o;
      void main() { float s = 0.; for (int i = 0; i < 40; i++) { vec3 r = fract(vec3(.8191725, .6710436, .5497005) * float(i + 1) + ign(gl_FragCoord.xy + uBox.z * 57.)) - .5; vec3 p = uVolO.xyz + (vec3(uBox.x + vUV.x * uBox.y, vUV.y, uZ) + r * 1.2 / uCells.xyz) / uVolS.xyz; vec2 m = p.xz - uMapY.zw * p.y; float d = 1. - (p.y - uMapY.x) * uMapY.y;
        s += mix(guess(p.y), d <= 0. ? 1. : textureLod(tSun, vec3(clamp(m, uHold.xy, uHold.zw) * uMap.xy, d), 0.), within(m, uIn)); } o = vec4(s / 40.); }`); }

  // before a frame's numbers are written: where the windows are. eye: from the origin O, dir: which way it looks; dt 0: a cut, everything at once
  plan(eye, dx, dz, O, dt) {
    const { A, B, at, lead: L, O: o } = this, x = eye[0] + O[0], z = eye[2] + O[1], v = dt > 0 ? Math.hypot(x - at[0], z - at[1]) / dt : 0, l = Math.hypot(dx, dz) || 1, k = dt > 0 ? 1 - Math.exp(-dt / 1.5) : 1; at[0] = x; at[1] = z; o[0] = O[0]; o[1] = O[1]; L[0] += (dx / l * LEAD - L[0]) * k; L[1] += (dz / l * LEAD - L[1]) * k;
    const mx = x - this.kx * 10, mz = z - this.kz * 10, far = dt > 0 ? dt * Math.max(80, 3 * v) : Infinity; A.aim(mx + L[0], mz + L[1]); B.aim(x + L[0], z + L[1]); A.fit(mx, mz); B.fit(x, z); A.glide(mx, mz, far); B.glide(x, z, far); A.tell(this.sunIn, A.now, O); B.tell(this.volIn, B.now, O);
  }
  get bare() { const { A, B, at } = this; return !A.inside(at[0] - this.kx * 10, at[1] - this.kz * 10, 12) || !B.inside(at[0], at[1], 12); }      // the eye itself is in a place without light

  // a new piece stands: what it shades is out of date
  landed(F, S) { const { A, O } = this; for (let q = 0; q < N * N; q++) if (A.stamp[q] && !A.old[q]) { const x = A.i[q] * TILE - O[0], z = A.j[q] * TILE - O[1]; if (F.touches(S, x, z, x + TILE, z + TILE, this.kx, this.kz)) A.old[q] = 1; } }
  // do all pieces stand that can throw shade into row j? Those that were left behind don't count
  shaded(F, j, first) { const a = j * TILE + Math.min(0, this.kz * CROWN) - OVER, b = (j + 1) * TILE + Math.max(0, this.kz * CROWN) + OVER; for (let k = Math.floor(-b / LONG), e = Math.floor(-a / LONG); k <= e; k++) if (k >= first && !F.stands(k)) return false; return first < 1e9; }
  // the tiles of the sun map that a tile of the volumes needs: the newest one's stamp, or -1 when one is still to come. Those outside the window will not come: then it `lacks` them, and `need` (x0, z0, x1, z1) ends there. `hold`: the needed ones that are there
  makings(F, i, j) {
    for (let k = Math.floor(-((j + 1) * TILE - 2) / LONG), e = Math.floor(-j * TILE / LONG); k <= e; k++) if (!F.stands(k)) return -1;
    const { A, kx, kz } = this, i0 = Math.floor(i + Math.min(0, -kx * CROWN) / TILE), i1 = Math.ceil(i + 1 + Math.max(0, -kx * CROWN) / TILE), j0 = Math.floor(j + Math.min(0, -kz * CROWN) / TILE), j1 = Math.ceil(j + 1 + Math.max(0, -kz * CROWN) / TILE); let n = 0, a0 = i0, a1 = i1, b0 = j0, b1 = j1;
    for (let b = j0; b < j1; b++) for (let a = i0; a < i1; a++) if (A.holds(a, b)) n = Math.max(n, A.stamp[A.slot(a, b)]); else if (A.covers(a, b)) return -1; else { if (a < A.i0) a0 = Math.max(a0, a + 1); else if (a >= A.i0 + N) a1 = Math.min(a1, a); if (b < A.j0) b0 = Math.max(b0, b + 1); else if (b >= A.j0 + N) b1 = Math.min(b1, b); }
    this.lacks = a0 > i0 || a1 < i1 || b0 > j0 || b1 < j1; const R = this.need, H = this.hold, far = 32; H[0] = a0 * TILE + .1; H[1] = b0 * TILE + .1; H[2] = a1 * TILE - .1; H[3] = b1 * TILE - .1; R[0] = a0 * TILE - (a0 > i0 ? 0 : far); R[1] = b0 * TILE - (b0 > j0 ? 0 : far); R[2] = a1 * TILE + (a1 < i1 ? 0 : far); R[3] = b1 * TILE + (b1 < j1 ? 0 : far); return n;
  }
  // the nearest tile that is missing or out of date and can be made now. level: how coarse the plants' shadows are. False: nothing to do
  work(F, level) {
    const { A, B, at, full } = this; let first = 1e9, best = 1e9, vol = false, bi = 0, bj = 0; for (const S of F.slots) if (S.live && S.k < first) first = S.k;
    for (let r = 0; r < N; r++) full[r] = this.shaded(F, A.j0 + r, first) ? 1 : 0;
    for (let j = A.j0; j < A.j0 + N; j++) if (full[j - A.j0]) for (let i = A.i0; i < A.i0 + N; i++) { if (A.holds(i, j) && !A.old[A.slot(i, j)] || !A.free(i, j)) continue; const d = Math.hypot((i + .5) * TILE + this.kx * 10 - at[0], (j + .5) * TILE + this.kz * 10 - at[1]); if (d < best) { best = d; bi = i; bj = j; } }
    for (let j = B.j0; j < B.j0 + N; j++) for (let i = B.i0; i < B.i0 + N; i++) { const d = Math.hypot((i + .5) * TILE - at[0], (j + .5) * TILE - at[1]) + 8; if (d >= best || !B.free(i, j)) continue; const n = this.makings(F, i, j), q = B.slot(i, j); if (n < 0 || B.holds(i, j) && (this.lacks ? !B.old[q] || B.stamp[q] >= n : B.stamp[q] >= n && !B.old[q])) continue; best = d; bi = i; bj = j; vol = true; }      // (a whole one is never made again with less)
    if (best === 1e9) return false; this.jobs++; if (vol) { this.makings(F, bi, bj); const lacks = this.lacks; this.air(F, bi, bj); B.keep(bi, bj, ++this.count); if (lacks) B.old[B.slot(bi, bj)] = 1; } else { this.tile(F, bi, bj, level); A.keep(bi, bj, ++this.count); } return true;
  }
  tile(F, i, j, level) {
    const { g, size, O, kx, kz } = this, gl = g.gl, p = size / N, u = i & N - 1, v = j & N - 1, x = i * TILE - O[0], z = j * TILE - O[1]; g.bind(this.fb, size, size); gl.enable(gl.SCISSOR_TEST); gl.scissor(u * p, v * p, p, p); gl.clearDepth(1); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
    F.shade(x, z, x + TILE, z + TILE, kx, kz, u / N - x / (N * TILE), v / N - z / (N * TILE), level); gl.disable(gl.SCISSOR_TEST);
  }
  // one tile of both volumes: the openness from the pieces' own grids, the sun from the map
  air(F, i, j) {
    const { g, box, O, B } = this, gl = g.gl, u = (i & N - 1) * IN, v = (j & N - 1) * IN; let p = 0;
    for (let c = 0; c < IN; c++) { const z = j * TILE + c * 2, { sky } = F.find(Math.floor(-z / LONG)).piece, [nx, ny] = sky.n, row = (z - sky.o[2]) / 2 * ny, x0 = i * IN - sky.o[0] / 2, y0 = (this.volO[1] + 1 - sky.o[1]) / 2; for (let b = 0; b < LAYERS; b++) { const y = b + y0, s = (row + Math.max(0, y)) * nx; for (let a = 0; a < IN; a++) box[p++] = y >= ny ? 255 : sky.v[s + Math.max(0, Math.min(nx - 1, x0 + a))]; } }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, this.sky.id); gl.texSubImage3D(gl.TEXTURE_3D, 0, u, 0, v, IN, LAYERS, IN, gl.RED, gl.UNSIGNED_BYTE, box);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); g.use(this.pSunny); g.tex('tSun', this.tex); B.tell(this.needIn, this.need, O); g.f4('uIn', ...this.needIn); const H = this.hold; g.f4('uHold', H[0] - O[0], H[1] - O[1], H[2] - O[0], H[3] - O[1]); const x = i / N - O[0] / (N * TILE), z = j / N - O[1] / (N * TILE); gl.bindFramebuffer(gl.FRAMEBUFFER, this.vfb);
    for (let l = 0; l < 4; l++) { const n = IN >> l, w = CELLS >> l, h = LAYERS >> l; gl.viewport(u >> l, 0, n, h); g.f4('uCells', w, h, w, 1); for (let c = 0; c < n; c++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.sunny.id, l, (v >> l) + c); g.f4('uBox', x, 1 / N, ((v >> l) + c + .5) / w, 0); g.f1('uZ', (c + .5) / w + z); g.full(); } }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
}
