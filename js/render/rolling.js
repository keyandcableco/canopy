// Canopy — js/render/rolling.js: the river on the card. Its pieces come and go in fixed slots of shared buffers, so memory stays flat however far you fly; a new one is sent over in small
// helpings and drawn only when all of it is there. Choosing and drawing are forest.js's; what differs: no mirror, places count from each piece's own corner, the ground is drawn straight from
// its height texture, and everything dissolves before the drawing distance instead of stopping there.
import { Forest, MAXD, MD } from './forest.js';
import { FRAME, TOOLS } from './glsl.js';
import { plantVS, plantFS, gridVS, barkFS, groundFS, solidFS, litterVS, litterFS, OUT } from './forest-glsl.js';
import { ROW } from './pack.js';

export const LONG = 60, SLOTS = 10;      // metres of river in a piece; how many can be on the card
const VERTS = 320000, INDEX = 1400000, PLANTS = 32 * ROW;      // room in a slot. Pieces of today: up to 191,000 corners, 816,000 numbers in the list of triangles, 9,300 plants
const ROWS = LONG * 2, WIDE = 1024, BLOCK = 24, COLS = 42, FINE = BLOCK * BLOCK * 6, COARSE = FINE / 16;      // the ground's half-metre lattice: steps along the river, points across at most; drawn in blocks of 12 m, far ones with steps of 2 m
const FADING = 60;      // cells nearer than this to the drawing distance get the shader that can dissolve; the others the quicker one

export class Rolling extends Forest {
  constructor(g, uDraw) {
    super(g, 0, { uDraw, all: { RIVER: 1, SLOTS, PLANTS, ROWS }, more: { plant: { FADE: 1 } } }); const G = FRAME + TOOLS + OUT;
    this.pBarkFar = this.make('bark far', FRAME + gridVS, G + barkFS, { FADE: 1 }, MD); this.pGroundFar = this.make('ground far', FRAME + gridVS, G + groundFS, { GROUND: 1, FADE: 1 }, MD); this.pGroundS = this.make('ground shadow', FRAME + gridVS, solidFS, { SHADOW: 1, GROUND: 1 }, MD);
    // what people built stands in the jungle too (temples, bridges): cells of masonry (layers from 6) have programs of their own, so no pixel of wood pays for stone
    this.pStone = this.make('stone', FRAME + gridVS, G + barkFS, { STONE: 1 }, MD); this.pStoneFar = this.make('stone far', FRAME + gridVS, G + barkFS, { STONE: 1, FADE: 1 }, MD); this.ends = new Int32Array(4);
    this.f = {}; this.cold = false; this.try = null; this.sky = null;      // winter (frost()): the same programs once more, with snow; whether they are worn; the one that is being tried out; the volume of open sky, which they read
    this.drawsF = new Float32Array(this.draws.buffer); this.at = new Float32Array(SLOTS * 4); this.near = new Float32Array(12); this.order = new Uint32Array(SLOTS << 12); this.key = new Float32Array(SLOTS << 12); this.D = new Float64Array(5); this.spare = new Uint32Array(1 << 18);
    this.slots = Array.from({ length: SLOTS }, (_, i) => ({ i, k: 0, piece: null, live: false, x: 0, z: 0, rx: 0, rz: 0, step: 0, done: 0, raw: null, bark: null, ground: null, plants: null })); this.wait = []; this.o = [0, 0]; this.density = 1; this.sent = 0; this.total = 0; this.landed = () => {};      // sunroll.js wants to know when a piece stands
  }

  // ---- winter. Up the river snow comes and goes with the climate (SNOWLINE in glsl.js): a second set of the programs, in which every pixel asks how cold it is where it lies. The plain set is drawn while no piece
  // that stands is cold, so the jungle costs what it always did; where it is not cold the frosty one draws the same picture, so nobody sees the change. The stage makes them when snow comes near, one a frame:
  // frost() lists those still to make as [name, make]
  frost() {
    const G = FRAME + TOOLS + OUT, V = FRAME + gridVS, W = { SNOW: 1, SNOWLINE: 1 }, one = (k, name, vs, fs, d, ext = MD) => [k, () => this.f[k] = this.make(name, vs, fs, { ...d, ...W }, ext)];
    return [one('pGround', 'ground frost', V, G + groundFS, { GROUND: 1 }), one('pBark', 'bark frost', V, G + barkFS, {}), one('pPlant', 'plant frost', FRAME + plantVS, G + plantFS, { FADE: 1 }), one('pGroundFar', 'ground far frost', V, G + groundFS, { GROUND: 1, FADE: 1 }), one('pBarkFar', 'bark far frost', V, G + barkFS, { FADE: 1 }),
      one('pStone', 'stone frost', V, G + barkFS, { STONE: 1 }), one('pStoneFar', 'stone far frost', V, G + barkFS, { STONE: 1, FADE: 1 }), one('pLitter', 'litter frost', FRAME + litterVS, G + litterFS, {}, '')].filter(([k]) => !this.f[k]);
  }
  prog(k) { return (this.cold || this.try === k) && this.f[k] || this[k]; }      // the program to draw with now

  // ---- once: room for all of it
  begin() {
    const { g, gl } = this; if (this.vb) return; this.kinds(Object.keys(this.A.meshes)); this.setDetail(1, 1);
    const make = (as, bytes) => { const b = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(as, b); gl.bufferData(as, bytes, gl.STATIC_DRAW); return b; }; this.vb = make(gl.ARRAY_BUFFER, SLOTS * VERTS * 28); this.ib = make(gl.ELEMENT_ARRAY_BUFFER, SLOTS * INDEX * 4); this.barkVao = this.vao(this.vb, 28, 16, 24, this.ib);
    this.items = g.texture(ROW * 3, SLOTS * PLANTS / ROW, 'rgba32f', { near: true }); this.P = new Float32Array(SLOTS * PLANTS * 4); this.hT = g.texture(WIDE, 128, 'r32f', { layers: SLOTS }); this.mT = g.texture(WIDE, 128, 'rgba8', { layers: SLOTS });
    // one list of corners serves the ground of every piece: a corner's number is its place on the lattice
    const idx = new Uint32Array(ROWS / BLOCK * COLS * (FINE + COARSE)); let n = 0; for (let b = 0; b < ROWS / BLOCK; b++) for (let a = 0; a < COLS; a++) for (const s of [1, 4]) for (let z = b * BLOCK; z < (b + 1) * BLOCK; z += s) for (let x = a * BLOCK; x < (a + 1) * BLOCK; x += s) { const p = z * WIDE + x, r = p + s * WIDE; idx[n++] = p; idx[n++] = r; idx[n++] = p + s; idx[n++] = p + s; idx[n++] = r; idx[n++] = r + s; }
    this.gb = gl.createBuffer(); this.groundVao = gl.createVertexArray(); gl.bindVertexArray(this.groundVao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.gb); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); gl.bindVertexArray(null);
    while (this.lists.length < 5) this.lists.push(g.texture(this.lists[0].w, this.lists[0].h, 'r32ui'));      // a tile of the sun map takes one more a frame
    this.bytes = SLOTS * (VERTS * 28 + INDEX * 4 + PLANTS * 48 + WIDE * 128 * 8) + idx.byteLength;
  }
  close() {
    const { g, gl } = this; if (!this.vb) return; for (const S of this.slots) this.clear(S); this.wait.length = 0; gl.deleteVertexArray(this.barkVao); gl.deleteVertexArray(this.groundVao); for (const b of [this.vb, this.ib, this.gb]) gl.deleteBuffer(b); g.drop(this.items, this.hT, this.mT, ...this.lists.splice(3)); this.vb = this.P = null; this.bytes = 0; this.cold = false; this.try = null;      // (no piece stands, so none is cold)
  }

  // ---- pieces come and go
  add(piece) {
    const S = this.slots.find(s => !s.piece); if (!S) { this.wait.push(piece); return; } const { bark, ground: G, plants, o } = piece;
    Object.assign(S, { k: piece.k, piece, live: false, step: 0, done: 0, x: o[0], z: o[1], raw: new Uint8Array(bark.buf) }); this.place(S);
    let cells = bark.cells; if (bark.buf.byteLength > VERTS * 28 || bark.idx.length > INDEX) { console.warn(`piece ${piece.k} is too big for its slot: ${bark.buf.byteLength / 28} corners, ${bark.idx.length / 3} triangles`); cells = cells.filter(c => c.at + c.count <= INDEX && c.v0 + c.nv <= VERTS); }
    const set = n => ({ n, box: new Float32Array(n * 6), tag: new Uint32Array(n), off: new Uint32Array(n), count: new Uint32Array(n), off2: new Uint32Array(n), count2: new Uint32Array(n) }), B = S.bark = set(cells.length);
    cells.forEach((c, i) => { B.box.set(c.lo, i * 6); B.box.set(c.hi, i * 6 + 3); B.tag[i] = c.surf; B.off[i] = B.off2[i] = (S.i * INDEX + c.at) * 4; B.count[i] = B.count2[i] = c.count; });
    const { n, h } = G, across = Math.min(COLS, Math.ceil((n - 1) / BLOCK)), Q = S.ground = set(across * ROWS / BLOCK);
    for (let i = 0; i < Q.n; i++) { const b = Math.floor(i / across), a = i % across, x1 = Math.min(n - 1, (a + 1) * BLOCK); let lo = 1e9, hi = -1e9; for (let z = b * BLOCK; z <= (b + 1) * BLOCK; z++) for (let x = a * BLOCK; x <= x1; x++) { const y = h[z * n + x]; if (y < lo) lo = y; if (y > hi) hi = y; }
      const q = i * 6; Q.box[q] = a * BLOCK / 2; Q.box[q + 1] = lo; Q.box[q + 2] = b * BLOCK / 2; Q.box[q + 3] = x1 / 2; Q.box[q + 4] = hi; Q.box[q + 5] = (b + 1) * BLOCK / 2; Q.tag[i] = S.i | n << 8; Q.off[i] = (b * COLS + a) * (FINE + COARSE) * 4; Q.count[i] = FINE; Q.off2[i] = Q.off[i] + FINE * 4; Q.count2[i] = COARSE; }
    S.plants = { n: plants.end.length, box: plants.box, end: plants.end, cell: plants.cell, runM: plants.runM, runI: plants.runI, runN: plants.runN }; if (plants.n > PLANTS) console.warn(`piece ${piece.k}: ${plants.n} plants are too many`); this.thin(S);
  }
  // where a plant stands and how big it is, for choosing. On the weak card the small ones are thinned out: size 0 is never drawn
  thin(S) { const { data, runM, runI, runN } = S.piece.plants, { P, M, density } = this, a = S.i * PLANTS; for (let r = 0; r < runM.length; r++) { const m = M[runM[r]], all = density >= 1 || m.solid || m.high; for (let i = runI[r], e = Math.min(PLANTS, i + runN[r]); i < e; i++) { const p = (a + i) * 4, q = i * 12; P[p] = data[q]; P[p + 1] = data[q + 1]; P[p + 2] = data[q + 2]; P[p + 3] = all || data[q + 11] < density ? data[q + 3] : 0; } } }
  thinAll(density) { this.density = density; for (const S of this.slots) if (S.piece) this.thin(S); }
  clear(S) { S.piece = S.raw = S.bark = S.ground = S.plants = null; S.live = false; }
  drop(k) { const w = this.wait.findIndex(p => p.k === k); if (w >= 0) { this.wait.splice(w, 1); return; } const S = this.find(k); if (!S) return; this.clear(S); if (this.wait.length) this.add(this.wait.shift()); }
  place(S) { S.rx = S.x - this.o[0]; S.rz = S.z - this.o[1]; }
  move(o) { this.o[0] = o[0]; this.o[1] = o[1]; for (const S of this.slots) this.place(S); }      // the render origin is there now
  find(k) { for (let i = 0; i < SLOTS; i++) { const S = this.slots[i]; if (S.piece && S.k === k) return S; } return null; }
  stands(k) { const S = this.find(k); return !!S && S.live; }
  ready(z) { return this.stands(Math.floor(-z / LONG)); }      // is all of the piece round z (true metres) on the card
  get loading() { for (let i = 0; i < SLOTS; i++) if (this.slots[i].piece && !this.slots[i].live) return true; return false; }

  // send the next bytes of the piece nearest to z (from the render origin), at most about `room`. Returns how many went
  feed(room, z) {
    let S = null, best = 1e9; for (let i = 0; i < SLOTS; i++) { const s = this.slots[i], d = Math.abs(s.rz + LONG / 2 - z); if (s.piece && !s.live && d < best) { best = d; S = s; } } if (!S) return 0;
    const { gl, spare } = this, { bark, ground: G, plants } = S.piece, into = b => { gl.bindVertexArray(null); gl.bindBuffer(gl.COPY_WRITE_BUFFER, b); }, base = S.i * VERTS; let left = room;
    while (!S.live && left >= 4096) {
      const a = S.done; let n = 0, all = 0, size = 1;      // from, how many now, how many there are, bytes of each
      if (S.step === 0) { all = Math.min(S.raw.length, VERTS * 28); n = Math.min(left & ~3, all - a); into(this.vb); if (n) gl.bufferSubData(gl.COPY_WRITE_BUFFER, base * 28 + a, S.raw, a, n); }
      else if (S.step === 1) { size = 4; all = Math.min(bark.idx.length, INDEX); n = Math.min(left >> 2, spare.length, all - a); const { idx } = bark; for (let i = 0; i < n; i++) spare[i] = idx[a + i] + base; into(this.ib); if (n) gl.bufferSubData(gl.COPY_WRITE_BUFFER, (S.i * INDEX + a) * 4, spare, 0, n); }
      else {
        const w = G.n; gl.activeTexture(gl.TEXTURE0); size = S.step === 2 ? ROW * 48 : w * 4; all = S.step === 2 ? Math.min(PLANTS / ROW, plants.data.length / (ROW * 12)) : ROWS + 1; n = Math.min(Math.max(1, Math.floor(left / size)), all - a);
        if (S.step === 2) { gl.bindTexture(gl.TEXTURE_2D, this.items.id); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, S.i * PLANTS / ROW + a, ROW * 3, n, gl.RGBA, gl.FLOAT, plants.data, a * ROW * 12); }
        else if (S.step === 3) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.hT.id); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, a, S.i, w, n, 1, gl.RED, gl.FLOAT, G.h, a * w); }
        else { gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.mT.id); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, a, S.i, w, n, 1, gl.RGBA, gl.UNSIGNED_BYTE, G.mix, a * w * 4); }
      }
      left -= n * size; S.done = a + n; if (S.done >= all) { S.step++; S.done = 0; if (S.step === 5) { S.live = true; S.raw = null; this.landed(S); } }
    }
    gl.bindBuffer(gl.COPY_WRITE_BUFFER, null); this.sent = room - left; this.total += this.sent; return this.sent;
  }

  // ---- every frame: which cells of the pieces that stand can be seen, near to far. what: 'bark', 'ground' or 'plants'. Fills order (slot << 12 | cell) and key (distance squared)
  look(what, eye, reach) {
    const { planes: P, D, order, key, slots } = this, ey = eye[1]; let n = 0;
    for (let s = 0; s < SLOTS; s++) {
      const S = slots[s]; if (!S.live) continue; const set = S[what], B = set.box, ends = what === 'plants' ? set.end : null, ex = eye[0] - S.rx, ez = eye[2] - S.rz; for (let p = 0; p < 5; p++) D[p] = P[p * 4 + 3] + P[p * 4] * S.rx + P[p * 4 + 2] * S.rz;      // the eye and the planes of the view, from the piece's corner
      for (let i = 0; i < set.n; i++) {
        const o = i * 6, x0 = B[o], y0 = B[o + 1], z0 = B[o + 2], x1 = B[o + 3], y1 = B[o + 4], z1 = B[o + 5], dx = ex < x0 ? x0 - ex : ex > x1 ? ex - x1 : 0, dy = ey < y0 ? y0 - ey : ey > y1 ? ey - y1 : 0, dz = ez < z0 ? z0 - ez : ez > z1 ? ez - z1 : 0, d2 = dx * dx + dy * dy + dz * dz, far = ends && ends[i] < reach ? ends[i] : reach; if (d2 > far * far) continue;
        let out = false; for (let p = 0, q = 0; p < 5; p++, q += 4) if (P[q] * (P[q] > 0 ? x1 : x0) + P[q + 1] * (P[q + 1] > 0 ? y1 : y0) + P[q + 2] * (P[q + 2] > 0 ? z1 : z0) + D[p] < 0) { out = true; break; } if (out) continue;
        order[n] = s << 12 | i; key[n++] = d2;
      } }
    this.nearFirst(order, key, n); return n;
  }
  chooseHere(eye, reach) {
    const n = this.look('plants', eye, reach), { view: w, order, key, slots } = this; this.nPlants = 0; this.bucketN.fill(0); w.y = eye[1]; w.reach = reach; w.sx = w.sz = 1; w.bits = 0;
    for (let q = 0; q < n; q++) { const v = order[q], S = slots[v >> 12], c = v & 4095, set = S.plants; w.x = eye[0] - S.rx; w.z = eye[2] - S.rz; w.ox = S.rx; w.oz = S.rz; w.first = S.i * PLANTS; w.close = key[q] < 900; this.pick(set, set.cell[c], set.cell[c + 1], w); }
    this.deal();
  }
  entry(k, S, set, c, coarse) { const { draws, drawsF, counts, offs } = this, q = k * 4; counts[k] = coarse ? set.count2[c] : set.count[c]; offs[k] = coarse ? set.off2[c] : set.off[c]; draws[q] = set.tag[c]; draws[q + 1] = 0; drawsF[q + 2] = S.rx; drawsF[q + 3] = S.rz; this.tris += counts[k] / 3; }
  // bark or ground: the cells found, in four helpings, each near to far: near ones, near ones of stone (bark only: nearS, farS), then the far ones of both, with the shaders that can dissolve
  walls(what, eye, reach, coarse2, vao, near, far, nearS = null, farS = null) {
    const n = Math.min(this.look(what, eye, reach), MAXD), { gl, g, order, key, slots, ends } = this, e = reach - FADING, e2 = e * e, sky = this.sky; let k = 0;
    for (let h = 0; h < 4; h++) { if (nearS || !(h & 1)) for (let i = 0; i < n; i++) { const S = slots[order[i] >> 12], c = order[i] & 4095, set = S[what]; if ((key[i] < e2 ? 0 : 2) + (nearS && set.tag[c] >= 6 ? 1 : 0) === h) this.entry(k++, S, set, c, key[i] > coarse2); } ends[h] = k; }
    this.nDraw = n; this.sendDraws(); gl.bindVertexArray(vao); for (let h = 0, a = 0; h < 4; a = ends[h++]) if (ends[h] > a) { g.use(h === 0 ? near : h === 1 ? nearS : h === 2 ? far : farS); this.surfaces(); if (sky) g.tex('tSky', sky); this.some(a, ends[h]); }
  }
  some(a, b) { const { g, gl } = this; g.i1('uFirst', a); g.tex('tH', this.hT); g.tex('tMix', this.mT); g.multi.multiDrawElementsWEBGL(gl.TRIANGLES, this.counts, a, gl.UNSIGNED_INT, this.offs, a, b - a); }
  plants(prog, list) { const { g, gl, at } = this; for (let i = 0; i < SLOTS; i++) { at[i * 4] = this.slots[i].rx; at[i * 4 + 1] = this.slots[i].rz; } g.use(prog); g.i1('uFirst', 0); gl.uniform4fv(g.P.u.uSlot, at); g.tex('tItem', this.items); g.tex('tList', list); g.tex('tPlant', this.A.plant); g.tex('tPlantN', this.A.plantN); g.tex('tNoise', this.A.noise); if (this.sky) g.tex('tSky', this.sky); gl.bindVertexArray(this.A.vao); }

  draw(eye, vp, reach, clock) {
    const { g, gl, A } = this; this.tris = this.calls = 0; this.frustum(vp); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    clock.mark('bark'); this.walls('bark', eye, reach, 1e9, this.barkVao, this.prog('pBark'), this.prog('pBarkFar'), this.prog('pStone'), this.prog('pStoneFar'));
    clock.mark('plants'); this.chooseHere(eye, reach); this.sendDraws(); this.plants(this.prog('pPlant'), this.sendList(this.nPlants)); this.multiI(this.nDraw);
    if (this.litter) { clock.mark('litter'); const N = this.near, k = Math.floor(-(eye[2] + this.o[1]) / LONG); for (let i = 0; i < 3; i++) { const S = this.find(k + i - 1), on = S && S.live; N[i * 4] = on ? S.rx : 0; N[i * 4 + 1] = -(k + i) * LONG - this.o[1]; N[i * 4 + 2] = on ? S.i : -1; N[i * 4 + 3] = on ? S.piece.ground.n : 1; }
      g.use(this.prog('pLitter')); gl.uniform4fv(g.P.u.uNear, N); g.tex('tH', this.hT); g.tex('tMix', this.mT); g.tex('tNoise', A.noise); gl.bindVertexArray(this.empty); gl.drawArraysInstanced(gl.TRIANGLES, 0, 12, 84 * 84 * this.litter); }
    clock.mark('ground'); this.walls('ground', eye, Math.min(reach, 140), 55 * 55, this.groundVao, this.prog('pGround'), this.prog('pGroundFar'));
    if (this.fall) { g.use(this.pFall); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, this.fall * 6); }
    gl.bindVertexArray(null);
  }

  // ---- everything that throws shade into one tile of the sun map (bound and cut out by sunroll.js). The tile is x0, z0, x1, z1 where the sun's rays meet y = 0, from the render origin;
  // kx, kz: how far a ray moves sideways for each metre up; ux, uz: where the tile goes in the map
  shade(x0, z0, x1, z1, kx, kz, ux, uz, level) {
    const { g, gl, slots, P, M, mR, mBase, lodN, bucketN, tmpB, tmpL } = this, cap = tmpL.length - 1, tris = this.tris; gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    const meets = (S, B, i) => { const o = i * 6, a = kx * B[o + 1], b = kx * B[o + 4], c = kz * B[o + 1], d = kz * B[o + 4]; return B[o] + S.rx - (a > b ? a : b) < x1 && B[o + 3] + S.rx - (a < b ? a : b) > x0 && B[o + 2] + S.rz - (c > d ? c : d) < z1 && B[o + 5] + S.rz - (c < d ? c : d) > z0; };
    for (const what of ['bark', 'ground']) { let k = 0; for (let s = 0; s < SLOTS; s++) { const S = slots[s]; if (S.live) for (let i = 0; i < S[what].n && k < MAXD; i++) if (meets(S, S[what].box, i)) this.entry(k++, S, S[what], i, false); } if (!k) continue; this.nDraw = k; this.sendDraws(); g.use(what === 'bark' ? this.pSolidS : this.pGroundS); g.f4('uSpot', ux, uz, 0, 0); gl.bindVertexArray(what === 'bark' ? this.barkVao : this.groundVao); this.some(0, k); }
    gl.disable(gl.POLYGON_OFFSET_FILL); let c = 0; bucketN.fill(0);
    for (let s = 0; s < SLOTS; s++) { const S = slots[s]; if (!S.live) continue; const T = S.plants, a = S.i * PLANTS; for (let q = 0; q < T.n; q++) if (meets(S, T.box, q)) for (let r = T.cell[q]; r < T.cell[q + 1]; r++) { const m = T.runM[r], b = mBase[m] + Math.min(lodN[m] - 1, level);
      for (let i = a + T.runI[r], e = i + T.runN[r]; i < e; i++) { const p = i * 4, R = mR[m] * P[p + 3], x = P[p] + S.rx - kx * P[p + 1], z = P[p + 2] + S.rz - kz * P[p + 1]; if (!R || x + 1.7 * R < x0 || x - 1.7 * R > x1 || z + 1.7 * R < z0 || z - 1.7 * R > z1 || c >= cap) continue; tmpB[c] = b; tmpL[c++] = i; bucketN[b]++; } } }
    this.nPlants = c; this.deal(); if (c) { this.sendDraws(); this.plants(this.pPlantS, this.sendList(c)); g.f4('uSpot', ux, uz, 0, 0); this.multiI(this.nDraw); } gl.bindVertexArray(null); this.tris = tris;
  }
  // does anything of the piece in slot S throw shade into that tile
  touches(S, x0, z0, x1, z1, kx, kz) { for (const B of [S.bark.box, S.plants.box, S.ground.box]) for (let o = 0; o < B.length; o += 6) { const a = kx * B[o + 1], b = kx * B[o + 4], c = kz * B[o + 1], d = kz * B[o + 4]; if (B[o] + S.rx - Math.max(a, b) < x1 && B[o + 3] + S.rx - Math.min(a, b) > x0 && B[o + 2] + S.rz - Math.max(c, d) < z1 && B[o + 5] + S.rz - Math.min(c, d) > z0) return true; } return false; }
}
