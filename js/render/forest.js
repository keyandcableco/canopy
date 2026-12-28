// Canopy — js/render/forest.js: the grown jungle on the card, and what of it to draw each frame. Everything lies in cells; every frame the cells in view are walked from near
// to far, each plant picks its detail level by distance over size (with a dithered cross-fade), and all plants go out in one multi-draw. Beyond the edge of the
// grown square the jungle goes on as its own mirror image. Nothing is allocated per frame.
import { FRAME, TOOLS } from './glsl.js';
import { plantVS, plantFS, gridVS, barkFS, groundFS, solidFS, fallVS, fallFS, litterVS, litterFS, OUT } from './forest-glsl.js';
import { kind, packPlants, ROW } from './pack.js';

const LISTW = 2048, LISTH = 48, FADE = 1.12;
export const MD = '#extension GL_ANGLE_multi_draw : require';
export const MAXD = 640;

export class Forest {
  // all: defines for every program, more: { name: defines } for one of them; uDraw: the draws' block of another forest on the same card (the river's, rolling.js)
  constructor(g, half, { all = {}, more = {}, uDraw = null } = {}) {
    this.g = g; this.half = half; const gl = g.gl; const f = FRAME + TOOLS, G = f + OUT, P = (name, vs, fs, d = {}, ext = '') => g.program(name, vs, fs, { ...d, ...all, ...more[name] }, ext); this.make = P;
    this.pPlant = P('plant', FRAME + plantVS, G + plantFS, {}, MD); this.pPlantS = P('plant shadow', FRAME + plantVS, FRAME + plantFS, { SHADOW: 1 }, MD);
    this.pBark = P('bark', FRAME + gridVS, G + barkFS, {}, MD); this.pGround = P('ground', FRAME + gridVS, G + groundFS, { GROUND: 1 }, MD); this.pSolidS = P('solid shadow', FRAME + gridVS, solidFS, { SHADOW: 1 }, MD);
    this.pFall = P('falling', FRAME + fallVS, G + fallFS); this.pLitter = P('litter', FRAME + litterVS, G + litterFS); this.dBark = this.pBark; this.dGround = this.pGround; this.dPlant = this.pPlant;      // d: the ones this world is drawn with (suit)
    this.uDraw = uDraw || g.ubo('Draws', MAXD * 16); this.draws = new Uint32Array(MAXD * 4); this.empty = g.empty;
    this.counts = new Int32Array(MAXD); this.offs = new Int32Array(MAXD); this.insts = new Int32Array(MAXD); this.nDraw = 0;
    this.lists = [0, 1, 2].map(() => g.texture(LISTW, LISTH, 'r32ui')); this.li = 0; this.list = new Uint32Array(LISTW * LISTH); this.tmpB = new Uint16Array(LISTW * LISTH); this.tmpL = new Uint32Array(LISTW * LISTH); this.tris = 0; this.calls = 0; this.gl = gl;
    this.planes = new Float32Array(20); this.view = { x: .1, y: .1, z: .1, reach: .1, sx: 1, ox: .1, sz: 1, oz: .1, first: 0, bits: 0, close: false };
  }

  setAssets(A) { this.A = A; }

  // ---- once: the jungle's numbers onto the card
  // what this world needs of the shaders beyond the plain jungle. rock: its ground stands up in walls; stone: some of its bark is masonry (layers from 6); snow: winter. Each mix of them is made the first
  // time a world asks for it, so the jungle is drawn by the programs it always had and pays for none of this
  suit({ rock = false, stone = false, snow = false }) {
    const G = FRAME + TOOLS + OUT, S = snow ? { SNOW: 1 } : {}, n = snow ? ' snow' : '', V = this.suits ||= {}, W = this.want = { rock };      // (worn from setWorld on: until then the old world is still drawn)
    W.dBark = stone || snow ? V['bark' + stone + snow] ||= this.make((stone ? 'stone' : 'bark') + n, FRAME + gridVS, G + barkFS, { ...S, ...(stone ? { STONE: 1 } : {}) }, MD) : this.pBark;
    W.dGround = rock || snow ? V['ground' + rock + snow] ||= this.make('ground' + (rock ? ' rock' : '') + n, FRAME + gridVS, G + groundFS, { GROUND: 1, ...S, ...(rock ? { ROCK: 1 } : {}) }, MD) : this.pGround;
    W.dPlant = snow ? V.plant ||= this.make('plant snow', FRAME + plantVS, G + plantFS, S, MD) : this.pPlant;
  }
  setWorld(J, { density = 1 } = {}) {
    const { g, gl, A } = this; this.free(); this.J = J; this.density = density; Object.assign(this, this.want);
    this.bark = this.packBark(J.bark); this.ground = this.packGround(J.ground); this.packItems(J.items);
  }
  free() { const { gl, g } = this; if (!this.J) return; this.J = null; for (const o of [this.bark, this.ground]) { gl.deleteVertexArray(o.vao); o.bufs.forEach(b => gl.deleteBuffer(b)); } g.drop(this.items, this.ground.hT, this.ground.mT); }

  vao(vb, stride, uvAt, colAt, ib) {
    const gl = this.gl, v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, true, stride, 12);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, stride, colAt); if (uvAt) { gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, uvAt); } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bindVertexArray(null); return v;
  }
  packBark(list) {
    const gl = this.gl; let nv = 0, ni = 0; for (const b of list) { nv += b.pos.length / 3; ni += b.idx.length; }
    const buf = new ArrayBuffer(nv * 28), F = new Float32Array(buf), I = new Int8Array(buf), U = new Uint8Array(buf), idx = new Uint32Array(ni), cells = []; let v = 0, i = 0;
    for (const b of list) {
      const n = b.pos.length / 3, v0 = v, i0 = i;
      for (let k = 0; k < n; k++, v++) { const o = v * 7; F[o] = b.pos[k * 3]; F[o + 1] = b.pos[k * 3 + 1]; F[o + 2] = b.pos[k * 3 + 2]; const q = v * 28; I[q + 12] = b.nor[k * 3] * 127; I[q + 13] = b.nor[k * 3 + 1] * 127; I[q + 14] = b.nor[k * 3 + 2] * 127; F[o + 4] = b.uv[k * 2]; F[o + 5] = b.uv[k * 2 + 1]; U[q + 24] = b.col[k * 4]; U[q + 25] = b.col[k * 4 + 1]; U[q + 26] = b.col[k * 4 + 2]; U[q + 27] = b.col[k * 4 + 3]; }
      for (let k = 0; k < b.idx.length; k++) idx[i++] = b.idx[k] + v0; cells.push({ lo: b.lo, hi: b.hi, layer: b.surf, off: i0 * 4, count: b.idx.length, off2: i0 * 4, count2: b.idx.length });
    }
    const vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    return { ...this.boxes(cells), vao: this.vao(vb, 28, 16, 24, ib), bufs: [vb, ib], verts: nv, tris: ni / 3 };
  }
  packGround(G) {
    const gl = this.gl, n = G.n, buf = new ArrayBuffer(n * n * 20), F = new Float32Array(buf), I = new Int8Array(buf), U = new Uint8Array(buf), h = G.h, S = G.step;
    for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) { const i = z * n + x, o = i * 5, q = i * 20; F[o] = G.x0 + x * S; F[o + 1] = h[i]; F[o + 2] = G.z0 + z * S;
      const dx = (h[z * n + Math.min(n - 1, x + 1)] - h[z * n + Math.max(0, x - 1)]) / (2 * S), dz = (h[Math.min(n - 1, z + 1) * n + x] - h[Math.max(0, z - 1) * n + x]) / (2 * S), l = 127 / Math.hypot(dx, 1, dz); I[q + 12] = -dx * l; I[q + 13] = l; I[q + 14] = -dz * l; U[q + 16] = G.mix[i * 4]; U[q + 17] = G.mix[i * 4 + 1]; U[q + 18] = G.mix[i * 4 + 2]; U[q + 19] = G.mix[i * 4 + 3]; }
    const C = Math.max(8, Math.round(12 / S)), idx = [], cells = [];          // (on a wall each square is folded along its face, or it would show as ribs)
    const quads = (x0, z0, x1, z1, s) => { const a = idx.length; for (let z = z0; z < z1; z += s) for (let x = x0; x < x1; x += s) { const X = Math.min(x + s, n - 1), Z = Math.min(z + s, n - 1), p = z * n + x, q = z * n + X, r = Z * n + x, t = Z * n + X; if (this.rock && Math.abs(h[p] - h[t]) < Math.abs(h[q] - h[r])) idx.push(p, r, t, p, t, q); else idx.push(p, r, q, q, r, t); } return [a * 4, idx.length - a]; };
    for (let z = 0; z < n - 1; z += C) for (let x = 0; x < n - 1; x += C) { const x1 = Math.min(n - 1, x + C), z1 = Math.min(n - 1, z + C); let lo = 1e9, hi = -1e9; for (let b = z; b <= z1; b++) for (let a = x; a <= x1; a++) { const y = h[b * n + a]; if (y < lo) lo = y; if (y > hi) hi = y; }
      const [off, count] = quads(x, z, x1, z1, 1), [off2, count2] = quads(x, z, x1, z1, 4); cells.push({ lo: [G.x0 + x * S, lo, G.z0 + z * S], hi: [G.x0 + x1 * S, hi, G.z0 + z1 * S], layer: 0, off, count, off2, count2 }); }
    const vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW);
    const hT = this.g.texture(n, n, 'r32f'); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, n, gl.RED, gl.FLOAT, h); const mT = this.g.texture(n, n, 'rgba8'); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, G.mix);
    return { ...this.boxes(cells), vao: this.vao(vb, 20, 0, 16, ib), bufs: [vb, ib], hT, mT, grid: [G.x0, G.z0, 1 / S, n] };
  }
  boxes(cells) { const n = cells.length, box = new Float32Array(n * 6); cells.forEach((c, i) => { box.set(c.lo, i * 6); box.set(c.hi, i * 6 + 3); }); return { n, box, cells, order: new Uint16Array(n * 4), key: new Float32Array(n * 4) }; }

  packItems(items) {
    const { gl, A, g } = this, names = Object.keys(items).filter(n => A.meshes[n] && items[n].length); this.kinds(names); const p = packPlants(items, A.meshes, [0, 0], { names, keep: this.density }), { n } = p, rows = p.data.length / ROW / 12;
    this.nItems = n; this.P = new Float32Array(n * 4); for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) this.P[i * 4 + c] = p.data[i * 12 + c];
    this.items = g.texture(ROW * 3, rows, 'rgba32f', { near: true }); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ROW * 3, rows, gl.RGBA, gl.FLOAT, p.data);
    this.runM = p.runM; this.runI = p.runI; this.runN = p.runN; const nc = p.end.length; this.cell = { n: nc, box: p.box, order: new Uint16Array(nc * 4), key: new Float32Array(nc * 4) }; this.cR0 = p.cell.subarray(0, nc); this.cR1 = p.cell.subarray(1); this.cEnd = p.end; this.setDetail(1, 1);
  }
  // the meshes that can be drawn, by number: their detail levels, and how far off each of them is used
  kinds(names) {
    const { A } = this, M = this.M = []; let base = 0; for (const name of names) { const m = A.meshes[name]; M.push({ name, m, ...kind(m), layers: m.lods.map(l => A.species.indexOf(l.species || m.species)), base, nl: m.lods.length }); base += m.lods.length; }
    this.nBuckets = base; this.bucketN = new Int32Array(base); this.bucketAt = new Int32Array(base); this.bM = new Uint16Array(base); this.bL = new Uint8Array(base);
    // squared distances (at scale 1) where each level starts, and where its fade-in ends
    this.lodN = new Uint8Array(M.length); this.lodD = new Float32Array(M.length * 8); this.lodE = new Float32Array(M.length * 8); this.end = new Float32Array(M.length); this.endE = new Float32Array(M.length); this.mBase = new Int32Array(M.length); this.mR = new Float32Array(M.length); this.mHigh = new Uint8Array(M.length);
    M.forEach((o, i) => { this.lodN[i] = o.nl; this.mBase[i] = o.base; this.mR[i] = o.r; this.mHigh[i] = o.high ? 1 : 0; for (let k = 0; k < o.nl; k++) { this.bM[o.base + k] = i; this.bL[o.base + k] = k; } });
  }
  // lod > 1 keeps finer plants farther out; reach > 1 draws small plants farther
  setDetail(lod, reach) {
    this.reach = reach; this.M.forEach((o, i) => { for (let k = 0; k < o.nl; k++) { const d = k ? o.m.lods[k].dist * lod : 0; this.lodD[i * 8 + k] = d * d; this.lodE[i * 8 + k] = d * d * FADE * FADE; } const e = o.end * (o.high ? 1 : reach); this.end[i] = e * e; this.endE[i] = e * e * .78; });
  }

  // ---- every frame: which cells can be seen. Fills set.order (cell * 4 + mirror bits) near to far, returns how many
  see(set, eye, sx, sz, reach) {
    const P = this.planes, B = set.box, H2 = 2 * this.half, order = set.order, key = set.key, mirrors = (this.half - Math.abs(eye[0]) < reach ? 1 : 0) | (this.half - Math.abs(eye[2]) < reach ? 2 : 0), ends = set === this.cell ? this.cEnd : null; let n = 0;
    for (let m = 0; m < 4; m++) { if (m & ~mirrors) continue;
      for (let i = 0; i < set.n; i++) {
        const o = i * 6; let x0 = B[o], x1 = B[o + 3], z0 = B[o + 2], z1 = B[o + 5]; const y0 = B[o + 1], y1 = B[o + 4]; if (m & 1) { const t = H2 * sx - x0; x0 = H2 * sx - x1; x1 = t; } if (m & 2) { const t = H2 * sz - z0; z0 = H2 * sz - z1; z1 = t; }
        const dx = eye[0] < x0 ? x0 - eye[0] : eye[0] > x1 ? eye[0] - x1 : 0, dy = eye[1] < y0 ? y0 - eye[1] : eye[1] > y1 ? eye[1] - y1 : 0, dz = eye[2] < z0 ? z0 - eye[2] : eye[2] > z1 ? eye[2] - z1 : 0, d2 = dx * dx + dy * dy + dz * dz, far = ends ? Math.min(reach, ends[i]) : reach; if (d2 > far * far) continue;
        let out = false; for (let p = 0; p < 20; p += 4) if (P[p] * (P[p] > 0 ? x1 : x0) + P[p + 1] * (P[p + 1] > 0 ? y1 : y0) + P[p + 2] * (P[p + 2] > 0 ? z1 : z0) + P[p + 3] < 0) { out = true; break; } if (out) continue;
        order[n] = i * 4 + m; key[n++] = d2;
      } }
    this.nearFirst(order, key, n); return n;
  }
  nearFirst(order, key, n) {      // insertion by Shell sort: a few hundred entries, no garbage
    for (let gap = n >> 1; gap > 0; gap >>= 1) for (let i = gap; i < n; i++) { const k = key[i], v = order[i]; let j = i; while (j >= gap && key[j - gap] > k) { key[j] = key[j - gap]; order[j] = order[j - gap]; j -= gap; } key[j] = k; order[j] = v; }
  }
  frustum(vp) {      // planes from the view-projection: left, right, bottom, top, near
    const P = this.planes, m = vp; for (let k = 0; k < 5; k++) { const r = k >> 1, s = k & 1 ? -1 : 1; let l = 0; for (let c = 0; c < 4; c++) { const v = P[k * 4 + c] = m[c * 4 + 3] + s * m[c * 4 + r]; if (c < 3) l += v * v; } l = 1 / Math.sqrt(l); for (let c = 0; c < 4; c++) P[k * 4 + c] *= l; }
  }

  pushSolid(set, n, near2) { const { draws, counts, offs } = this; let k = 0, t = 0; n = Math.min(n, MAXD); for (let i = 0; i < n; i++) { const v = set.order[i], c = set.cells[v >> 2], far = set.key[i] > near2; counts[k] = far ? c.count2 : c.count; offs[k] = far ? c.off2 : c.off; draws[k * 4] = c.layer; draws[k * 4 + 1] = v & 3; t += counts[k++]; } this.tris += t / 3; this.nDraw = k; }
  sendDraws() { const gl = this.gl; gl.bindBuffer(gl.UNIFORM_BUFFER, this.uDraw.id); gl.bufferData(gl.UNIFORM_BUFFER, MAXD * 16, gl.DYNAMIC_DRAW); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, this.draws, 0, this.nDraw * 4); this.calls += this.nDraw; }

  // choose plants: walks visible cells near to far, writes one list entry per plant and level
  choose(eye, sx, sz, reach) {
    const n = this.see(this.cell, eye, sx, sz, reach), { cR0, cR1, view: w } = this, H2 = 2 * this.half; this.nPlants = 0; this.bucketN.fill(0); w.y = eye[1]; w.reach = reach;
    for (let q = 0; q < n; q++) {
      const v = this.cell.order[q], m = v & 3; w.bits = m << 22; w.x = m & 1 ? H2 * sx - eye[0] : eye[0]; w.z = m & 2 ? H2 * sz - eye[2] : eye[2]; w.sx = m & 1 ? -1 : 1; w.ox = m & 1 ? H2 * sx : 0; w.sz = m & 2 ? -1 : 1; w.oz = m & 2 ? H2 * sz : 0; w.close = this.cell.key[q] < 900;      // mirror the eye instead of the plants
      this.pick(this, cR0[v >> 2], cR1[v >> 2], w);
    }
    this.deal();
  }
  // the plants of the runs r .. r1 of one cell. w: the eye as this cell sees it (x, y, z), the way from its places to the world (sx, ox, sz, oz), number of its first plant, bits for the shader
  pick({ runM, runI, runN }, r, r1, w) {
    const { P, lodN, lodD, lodE, end, endE, tmpB, tmpL, bucketN, mBase, mR, planes: F } = this, cap = tmpL.length - 2, R2 = w.reach * w.reach, ex = w.x, ey = w.y, ez = w.z, { sx, ox, sz, oz, close, first, bits: mb } = w; let c = this.nPlants;
    for (; r < r1; r++) {
      const M = runM[r], b = mBase[M], nl = lodN[M], o = M * 8, E = end[M], Ee = endE[M], rad = mR[M];
      for (let i = first + runI[r], e = i + runN[r]; i < e; i++) {
        const k = i * 4, X = P[k], Y = P[k + 1], Z = P[k + 2], s = P[k + 3], dx = X - ex, dy = Y - ey, dz = Z - ez, d = (dx * dx + dy * dy + dz * dz), d2 = d / (s * s); if (d2 > E || d > R2) continue;
        if (close) { const x = X * sx + ox, z = Z * sz + oz, R = -rad * s; if (F[0] * x + F[1] * Y + F[2] * z + F[3] < R || F[4] * x + F[5] * Y + F[6] * z + F[7] < R || F[8] * x + F[9] * Y + F[10] * z + F[11] < R || F[12] * x + F[13] * Y + F[14] * z + F[15] < R || F[16] * x + F[17] * Y + F[18] * z + F[19] < R) continue; }
        let l = nl - 1; while (l > 0 && d2 < lodD[o + l]) l--; if (c >= cap) continue;
        if (l > 0 && d2 < lodE[o + l]) { let f = ((Math.sqrt(d2) - Math.sqrt(lodD[o + l])) / (Math.sqrt(lodE[o + l]) - Math.sqrt(lodD[o + l])) * 126 | 0) + 1; tmpB[c] = b + l; tmpL[c++] = (i | mb | f << 24) >>> 0; bucketN[b + l]++; tmpB[c] = b + l - 1; tmpL[c++] = (i | mb | f + 127 << 24) >>> 0; bucketN[b + l - 1]++; }
        else { const f = d2 > Ee ? Math.max(1, ((E - d2) / (E - Ee) * 126 | 0)) : 0; tmpB[c] = b + l; tmpL[c++] = (i | mb | f << 24) >>> 0; bucketN[b + l]++; }
      } }
    this.nPlants = c;
  }
  // what was picked, one draw for each level of each mesh
  deal() {
    const { list, draws, counts, offs, insts, M, bM, bL, bucketN, bucketAt, tmpB, tmpL, nPlants: c } = this; let at = 0, k = 0;
    // finest levels first: they are the nearest, and hide the rest
    for (let lev = 0; lev < 8; lev++) for (let b = 0; b < this.nBuckets; b++) { if (bL[b] !== lev || !bucketN[b]) continue; const o = M[bM[b]], L = o.m.lods[lev]; bucketAt[b] = at; if (k < MAXD) { draws[k * 4] = at; draws[k * 4 + 1] = o.layers[lev]; draws[k * 4 + 2] = o.solid ? 0 : 255; counts[k] = L.i[1]; offs[k] = L.i[0] * 4; insts[k] = bucketN[b]; this.tris += L.i[1] / 3 * bucketN[b]; k++; } at += bucketN[b]; }
    for (let i = 0; i < c; i++) list[bucketAt[tmpB[i]]++] = tmpL[i]; this.nDraw = k;
  }
  sendList(n) { const gl = this.gl, t = this.lists[this.li = (this.li + 1) % this.lists.length], full = n >> 11, rest = n & 2047; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.id); if (full) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, LISTW, full, gl.RED_INTEGER, gl.UNSIGNED_INT, this.list, 0); if (rest) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, full, rest, 1, gl.RED_INTEGER, gl.UNSIGNED_INT, this.list, full * LISTW); return t; }
  multi(n) { this.g.multi.multiDrawElementsWEBGL(this.gl.TRIANGLES, this.counts, 0, this.gl.UNSIGNED_INT, this.offs, 0, n); }
  multiI(n) { this.g.multi.multiDrawElementsInstancedWEBGL(this.gl.TRIANGLES, this.counts, 0, this.gl.UNSIGNED_INT, this.offs, 0, this.insts, 0, n); }

  // the G-buffer pass. eye: [x,y,z], vp: the drawn view-projection, reach: how far anything is drawn
  // (this.sky: the volume of open sky, which only the winter programs read, to know where no snow fell. The stage hands it over)
  draw(eye, vp, reach, clock) {
    const { g, gl, A } = this, sx = eye[0] < 0 ? -1 : 1, sz = eye[2] < 0 ? -1 : 1; this.tris = 0; this.calls = 0; this.frustum(vp);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    clock.mark('bark'); this.pushSolid(this.bark, this.see(this.bark, eye, sx, sz, reach), 1e9); this.sendDraws(); g.use(this.dBark); this.surfaces(); const sky = this.sky; if (sky) g.tex('tSky', sky); gl.bindVertexArray(this.bark.vao); this.multi(this.nDraw);
    clock.mark('plants'); this.choose(eye, sx, sz, reach); this.sendDraws(); const list = this.sendList(this.nPlants); g.use(this.dPlant); g.tex('tItem', this.items); g.tex('tList', list); g.tex('tPlant', A.plant); g.tex('tPlantN', A.plantN); if (sky) g.tex('tSky', sky); gl.bindVertexArray(A.vao); this.multiI(this.nDraw);
    if (this.litter) { clock.mark('litter'); const G = this.ground; g.use(this.pLitter); g.tex('tH', G.hT); g.tex('tMix', G.mT); g.tex('tNoise', A.noise); g.f4('uGrid', ...G.grid); gl.bindVertexArray(this.empty); gl.drawArraysInstanced(gl.TRIANGLES, 0, 12, 84 * 84 * this.litter); }
    clock.mark('ground'); this.pushSolid(this.ground, this.see(this.ground, eye, sx, sz, Math.min(reach, 140)), 55 * 55); this.sendDraws(); g.use(this.dGround); this.surfaces(); if (sky) g.tex('tSky', sky); gl.bindVertexArray(this.ground.vao); this.multi(this.nDraw);
    if (this.fall) { g.use(this.pFall); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, this.fall * 6); }
    gl.bindVertexArray(null);
  }
  surfaces() { const { g, A } = this; g.tex('tSurf', A.surf); g.tex('tSurfN', A.surfN); g.tex('tNoise', A.noise); g.tex('tMoss', A.moss); const t = A.tile, u = this.g.P.u.uTile; if (u) this.gl.uniform4fv(u, this.tiles ||= new Float32Array([...t, 1, 1, 1, 1].slice(0, 12))); }

  // once: everything into the sun map (already bound by the caller)
  drawShadow(level) {
    const { g, gl, A, M } = this; gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    for (const set of [this.bark, this.ground]) for (let i = 0; i < set.n; i += MAXD) { const n = Math.min(MAXD, set.n - i); for (let k = 0; k < n; k++) { const c = set.cells[i + k]; this.counts[k] = c.count; this.offs[k] = c.off; this.draws[k * 4] = c.layer; this.draws[k * 4 + 1] = 0; } this.nDraw = n; this.sendDraws(); g.use(this.pSolidS); gl.bindVertexArray(set.vao); this.multi(n); }
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindVertexArray(A.vao);
    // group by mesh, then send in list-sized helpings
    const per = M.map(() => []); for (let r = 0; r < this.runM.length; r++) for (let i = this.runI[r], e = i + this.runN[r]; i < e; i++) per[this.runM[r]].push(i);
    const cap = this.list.length; let at = 0, k = 0; const flush = () => { if (!k) return; this.nDraw = k; this.sendDraws(); const list = this.sendList(at); g.use(this.pPlantS); g.tex('tItem', this.items); g.tex('tPlant', A.plant); g.tex('tList', list); this.multiI(k); gl.flush(); at = k = 0; };
    per.forEach((ids, i) => { const o = M[i], lev = Math.min(o.nl - 1, level), L = o.m.lods[lev]; for (let s = 0; s < ids.length;) { const n = Math.min(ids.length - s, cap - at, 20000); this.list.set(ids.slice(s, s + n), at); this.draws[k * 4] = at; this.draws[k * 4 + 1] = o.layers[lev]; this.counts[k] = L.i[1]; this.offs[k] = L.i[0] * 4; this.insts[k] = n; k++; at += n; s += n; if (at >= cap || k >= MAXD) flush(); } }); flush(); gl.bindVertexArray(null);
  }
}
