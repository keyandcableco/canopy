// Canopy — js/render/pack.js: sorts plants for drawing: into cells of 10 m (12 m high), in each cell by mesh, 12 numbers a plant as the shader reads them. Pure numbers, no three.js and
// no page: the round jungle packs its one square with it while loading, the river's worker packs every piece before sending it.
export const CELL = 10, LAYER = 12, ROW = 512;      // metres; plants in one row of the texture

// what drawing needs to know of a mesh. r: how far it reaches from where it stands; end: how far off it is still drawn at scale 1
export function kind(m) {
  const r = Math.hypot(Math.max(Math.abs(m.lo[0]), Math.abs(m.hi[0])), Math.max(Math.abs(m.lo[1]), Math.abs(m.hi[1])), Math.max(Math.abs(m.lo[2]), Math.abs(m.hi[2])));
  const solid = m.group === 'log' || m.group === 'rock' || m.group === 'stick', high = m.group === 'canopy' || m.group === 'drape' || m.group === 'needle', size = Math.hypot(m.hi[0] - m.lo[0], m.hi[1] - m.lo[1], m.hi[2] - m.lo[2]);
  return { r, solid, high, h: m.hi[1], end: high ? 175 : Math.min(130, Math.max(24, size * 75)) };
}

// items: name > 10 numbers a plant (DEV.md), true places. o: [x, z], taken off every place. names: which mesh has which number; left alone it is the order of `meshes`, the same for every
// piece, whatever grows there. keep below 1 leaves out that part of the small plants.
//   n        plants
//   data     12 numbers each: x, y, z, scale | quaternion | tint, occlusion, height, a random number. Padded to whole rows of ROW plants
//   box, end  per cell: 6 numbers, lowest and highest corner; from how far off nothing in it is drawn
//   cell     per cell: its first run, and one more at the end: cell c has the runs cell[c] .. cell[c + 1]
//   runM, runI, runN     per run (plants of one mesh in one cell): number of the mesh, first plant, how many
export function packPlants(items, meshes, o = [0, 0], { names = Object.keys(meshes), keep = 1 } = {}) {
  const K = names.map(name => items[name]?.length ? { ...kind(meshes[name]), a: items[name] } : null); let total = 0; for (const k of K) if (k) total += k.a.length / 10;
  const mi = new Uint16Array(total), at = new Uint32Array(total), key = new Float64Array(total); let n = 0;
  K.forEach((k, i) => { if (!k) return; const { a } = k, thin = k.solid || k.high ? 1 : keep;
    for (let q = 0, m = a.length / 10; q < m; q++) { if (thin < 1 && ((q * 7919 + 13) % 1000) / 1000 > thin) continue; const p = q * 10, cx = Math.floor((a[p] - o[0]) / CELL) + 512, cz = Math.floor((a[p + 2] - o[1]) / CELL) + 512, cy = Math.max(0, Math.min(7, Math.floor((a[p + 1] + 6) / LAYER))); mi[n] = i; at[n] = p; key[n++] = ((cz * 1024 + cx) * 8 + cy) * 4096 + i; } });
  const ord = new Uint32Array(n); for (let i = 0; i < n; i++) ord[i] = i; ord.sort((a, b) => key[a] - key[b] || a - b);
  const data = new Float32Array(Math.max(1, Math.ceil(n / ROW)) * ROW * 12), box = [], end = [], cell = [], runM = [], runI = [], runN = []; let last = -1, c = -1, r = -1;
  for (let i = 0; i < n; i++) {
    const s = ord[i], m = mi[s], k = K[m], { a } = k, p = at[s], q = i * 12, sc = a[p + 7], R = k.r * sc, ck = Math.floor(key[s] / 4096), x = a[p] - o[0], y = a[p + 1], z = a[p + 2] - o[1];
    data[q] = x; data[q + 1] = y; data[q + 2] = z; data[q + 3] = sc; data[q + 4] = a[p + 3]; data[q + 5] = a[p + 4]; data[q + 6] = a[p + 5]; data[q + 7] = a[p + 6]; data[q + 8] = a[p + 8]; data[q + 9] = a[p + 9]; data[q + 10] = k.h * sc; data[q + 11] = (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1;
    if (ck !== last) { last = ck; c++; cell.push(runM.length); end.push(0); box.push(1e9, 1e9, 1e9, -1e9, -1e9, -1e9); }
    if (cell[c] === runM.length || runM[r] !== m) { runM.push(m); runI.push(i); runN.push(0); r++; } runN[r]++; end[c] = Math.max(end[c], k.end * Math.max(1, sc));
    const b = c * 6; box[b] = Math.min(box[b], x - R); box[b + 1] = Math.min(box[b + 1], y - R); box[b + 2] = Math.min(box[b + 2], z - R); box[b + 3] = Math.max(box[b + 3], x + R); box[b + 4] = Math.max(box[b + 4], y + R); box[b + 5] = Math.max(box[b + 5], z + R);
  }
  cell.push(runM.length); return { n, data, box: Float32Array.from(box), end: Float32Array.from(end), cell: Uint32Array.from(cell), runM: Uint16Array.from(runM), runI: Uint32Array.from(runI), runN: Uint32Array.from(runN) };
}
// its big arrays, to hand over with postMessage instead of copying them
export const handOver = p => [p.data, p.box, p.end, p.cell, p.runM, p.runI, p.runN].map(a => a.buffer);
