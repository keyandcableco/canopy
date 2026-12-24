// Canopy — js/craft.js: what the quad looks like. A 5-inch machine built the way real ones are: carbon plates and arms with their weave, turned standoffs, motors whose
// copper windings show through the bell, smoked propellers that become a blur at speed, a strapped battery, a tilted camera, an antenna, two dim strips of light at the back.
//
// Drawn in millimetres, x right, y up, z back, then baked to metres. Parts that share a material are one mesh: about twenty draws in all, four of them the blurs.
// Materials come from stage.material(), so it sits in the jungle's light, shadow and mist. The seven-inch of the river is the same machine drawn out: longer arms, bigger motors and propellers, a
// longer, narrower middle and a pack four times as big.
import * as THREE from 'three';
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, V = (x, y, z) => new THREE.Vector3(x, y, z);
// arm: from the middle to a motor, sideways and forwards (mm). The rest beside the five-inch: motor and prop scaled evenly, middle and pack [x, y, z] about the heights they stand on. pack: what its wrap says
const FIVE = { arm: 73.5, motor: 1, prop: 1, middle: null, pack: null, shadow: 0.11, says: ['1300', 'mAh  6S  22.2 V', '6S  1300 mAh', 'LiPo'] };
const SEVEN = { arm: 116, motor: 1.2, prop: 1.5, middle: [1.08, 1.12, 1.42], pack: [1.38, 1.42, 1.8], shadow: 0.16, says: ['8400', 'mAh  6S2P  21.6 V', '6S2P  8400 mAh', 'Li-ion'] };
const rnd = (s => () => (s = s * 16807 % 2147483647) / 2147483647)(4242);

// ---------------------------------------------------------------- pictures, painted here
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
function tex(c, { srgb = true, repeat = true, near = false } = {}) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; if (near) { t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; } return t; }
// 2x2 twill: 8 x 8 strands of 2 mm. Colour, and the way each strand is arched over its neighbours (that is what makes carbon shimmer as it turns)
function carbon() {
  const N = 256, S = N / 8, map = canvas(N, N, () => {}), nor = canvas(N, N, () => {}), a = map.getContext('2d'), b = nor.getContext('2d'), A = a.createImageData(N, N), B = b.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = Math.floor(x / S), j = Math.floor(y / S), u = x / S - i - 0.5, v = y / S - j - 0.5, warp = ((i + j) & 3) < 2, o = (y * N + x) * 4, across = warp ? u : v, along = warp ? v : u, fib = Math.sin((warp ? x : y) * 2.4 + i * 3 + j) * 0.5 + 0.5, k = (warp ? 31 : 21) + fib * 7 - across * across * 40;
    A.data[o] = k * 0.98; A.data[o + 1] = k; A.data[o + 2] = k * 1.04; A.data[o + 3] = 255; const nx = across * 0.55 + (fib - 0.5) * 0.12, ny = along * 0.3, X = warp ? nx : ny, Y = warp ? ny : nx; B.data[o] = 128 + X * 127; B.data[o + 1] = 128 - Y * 127; B.data[o + 2] = 235; B.data[o + 3] = 255;
  }
  a.putImageData(A, 0, 0); b.putImageData(B, 0, 0); return [tex(map), tex(nor, { srgb: false })];
}
// flat colours, one square each: every plain part picks its square, so all of them are one material
const PAINT = { black: '#17181a', edge: '#1d1f21', wire: '#111213', red: '#8c1a14', rubber: '#222426', board: '#10241d', chip: '#0c0d0e', tin: '#8f9496', yellow: '#c08a12', white: '#b9bab4', strap: '#1b1c1e', stitch: '#b8622a', sleeve: '#26282b', pod: '#2a2d30' };
const METAL = { bell: '#43474b', dark: '#26282b', gold: '#e07a34', copper: '#d98a52', steel: '#c4c8ca' };
const sheet = P => { const k = Object.keys(P); return { t: tex(canvas(k.length * 4, 4, g => k.forEach((n, i) => { g.fillStyle = P[n]; g.fillRect(i * 4, 0, 4, 4); })), { repeat: false, near: true }), at: n => (k.indexOf(n) + 0.5) / k.length }; };
// the battery's wrap: u along it, v round it (0.5 is the top)
function wrap([big, under, side, kind]) {
  return tex(canvas(1024, 768, (g, W, H) => {
    g.fillStyle = '#1c2024'; g.fillRect(0, 0, W, H); g.fillStyle = '#2b3136'; g.fillRect(0, H * 0.36, W, H * 0.28); g.fillStyle = '#b8622a'; g.fillRect(W * 0.925, H * 0.36, W * 0.014, H * 0.28); g.fillRect(W * 0.905, H * 0.36, W * 0.006, H * 0.28);
    const say = (s, u, v, px, bold, turn = 0) => { g.save(); g.translate(W * u, H * v); g.rotate(turn); g.font = `${bold ? 700 : 500} ${px}px "Roboto Condensed", "DejaVu Sans Condensed", sans-serif`; g.fillText(s, 0, 0); g.restore(); }; g.fillStyle = '#c9ccca'; g.textBaseline = 'middle'; g.textAlign = 'center';
    say(big, 0.2, 0.455, 84, true); say(under, 0.2, 0.56, 34); say(side, 0.2, 0.76, 38, false); say(side, 0.2, 0.24, 38, false, Math.PI); say(kind, 0.78, 0.5, 34);
    for (let i = 0; i < 70; i++) { const x = rnd() * W, y = rnd() * H, l = 10 + rnd() * 70, a = rnd() * TAU; g.strokeStyle = `rgba(190,192,186,${0.05 + rnd() * 0.2})`; g.lineWidth = 0.7 + rnd() * 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.4); g.stroke(); }
    const e = g.createLinearGradient(0, 0, W, 0); e.addColorStop(0, 'rgba(0,0,0,.6)'); e.addColorStop(0.03, 'rgba(0,0,0,0)'); e.addColorStop(0.97, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(0,0,0,.6)'); g.fillStyle = e; g.fillRect(0, 0, W, H);
  }));
}

// ---------------------------------------------------------------- shapes
const chord = r => { const k = clamp((r - 5) / 58.5, 0, 1); return (9 + 8.2 * Math.sin(Math.PI * Math.min(1, k * 1.15) ** 0.75) * (1 - k * 0.35)) * Math.sqrt(clamp((1.004 - k) * 14, 0, 1)); };      // how wide a blade is at r mm
class Parts {      // gathers geometry by material and bakes it into one mesh each
  constructor() { this.m = {}; }
  // g: a geometry in mm. at: a matrix, or [x, y, z]. uv: a number puts every corner on that square of the paint sheet
  add(key, g, at, uv) { g = g.index ? g.toNonIndexed() : g; if (at) g.applyMatrix4(Array.isArray(at) ? new THREE.Matrix4().makeTranslation(...at) : at); if (uv !== undefined) { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, uv, 0.5); } (this.m[key] || (this.m[key] = [])).push(g); return this; }
  // the flat faces of an extruded plate show the weave, its cut edges don't
  plate(shape, thick, at, weave, edge) { const g = new THREE.ExtrudeGeometry(shape, { depth: thick - 0.8, bevelThickness: 0.4, bevelSize: 0.4, bevelOffset: -0.4, bevelSegments: 1, curveSegments: 10 }), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv; g.translate(0, 0, 0.4); const pick = f => { const p = [], n = [], u = []; for (let i = 0; i < P.count; i += 3) { if (Math.abs(N.getZ(i)) > 0.9 !== f) continue; for (let j = i; j < i + 3; j++) { p.push(P.getX(j), P.getY(j), P.getZ(j)); n.push(N.getX(j), N.getY(j), N.getZ(j)); u.push(f ? P.getX(j) / 16 : U.getX(j), f ? P.getY(j) / 16 : 0); } } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); return o; }; this.add(weave, pick(true), at); this.add('paint', pick(false), at, edge); return this; }
  // what f adds, stretched by s about (x, y, z). s: null for as it is
  through(s, x, y, z, f) { if (!s) { f(this); return this; } const Q = new Parts(), M = new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeScale(...s)).multiply(new THREE.Matrix4().makeTranslation(-x, -y, -z)); f(Q); for (const k in Q.m) for (const g of Q.m[k]) this.add(k, g, M); return this; }
  bake(key) { const L = this.m[key]; let n = 0; for (const g of L) n += g.attributes.position.count; const p = new Float32Array(n * 3), m = new Float32Array(n * 3), u = new Float32Array(n * 2); let o = 0; for (const g of L) { p.set(g.attributes.position.array, o * 3); m.set(g.attributes.normal.array, o * 3); u.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; g.dispose(); } for (let i = 0; i < p.length; i++) p[i] *= 0.001; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m, 3)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.computeBoundingSphere(); return g; }
}
const flat = (x, y, z, ry = 0) => new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(ry)).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2));      // a shape drawn in x, y laid down flat: its y points forward (-z)
const place = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(1, 1, 1));
const poly = P => { const s = new THREE.Shape(); P.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath(); return s; }, both = P => [...P, ...P.slice().reverse().map(([x, y]) => [-x, y])];
const hole = (s, P) => { const h = new THREE.Path(); P.forEach(([x, y], i) => i ? h.lineTo(x, y) : h.moveTo(x, y)); h.closePath(); s.holes.push(h); return s; }, slot = (x, y, w, h, c = 1.2) => [[x - w / 2 + c, y - h / 2], [x + w / 2 - c, y - h / 2], [x + w / 2, y - h / 2 + c], [x + w / 2, y + h / 2 - c], [x + w / 2 - c, y + h / 2], [x - w / 2 + c, y + h / 2], [x - w / 2, y + h / 2 - c], [x - w / 2, y - h / 2 + c]];
const round = (w, h, r) => { const s = new THREE.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); return s; };
const lathe = (pts, n = 20) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n), tube = (pts, r, n = 24, k = 7) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p))), n, r, k), box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

function body(P, paint, metal, K) {
  const ink = n => paint.at(n), met = n => metal.at(n), ARM = K.arm, M = K.motor === 1 ? null : [K.motor, K.motor, K.motor];
  // arms: one shape, four times; a motor mount at the end, a slot down the middle
  for (let i = 0; i < 4; i++) {
    const sx = i < 2 ? 1 : -1, sz = i % 2 ? -1 : 1, L = ARM * Math.SQRT2, s = new THREE.Shape(), ang = Math.atan2(-sz, sx); s.moveTo(6, -9.5); s.lineTo(24, -8.6); s.lineTo(38, -6); s.lineTo(L - 17, -5.6); s.quadraticCurveTo(L - 11, -6, L - 8.3, -8.6); s.absarc(L, 0, 12, -2.34, 2.34, false); s.quadraticCurveTo(L - 11, 6, L - 17, 5.6); s.lineTo(38, 6); s.lineTo(24, 8.6); s.lineTo(6, 9.5); s.closePath(); hole(s, slot(58, 0, 34, 3.6, 1.7)); P.plate(s, 5, flat(0, -13, 0, ang), 'carbon', ink('edge'));
    const on = (u, v, y) => { const c = Math.cos(ang), n = Math.sin(ang); return [u * c + v * n, y, -u * n + v * c]; };
    for (const v of [-2.1, 0, 2.1]) P.add('paint', tube([on(22, v * 1.6, -6.6), on(34, v, -7.1), on(70, v, -7.1), on(L - 12, v, -7), on(L - 8, v * 0.8, -5.4)], 0.95, 10, 5), null, ink('wire')); for (const u of [40, 76]) P.add('paint', box(2.4, 2.4, 13.4), place(...on(u, 0, -8), 0, ang), ink('black'));      // the motor's three wires, held by two ties
    P.add('paint', lathe([[0, -1.6], [9, -1.6], [11, -0.6], [11.6, 0], [0, 0]], 18), [ARM * sx, -13, ARM * sz], ink('rubber'));                      // a soft foot
    P.through(M, ARM * sx, -8, ARM * sz, P => motor(P, met, ARM * sx, ARM * sz)); if (sz > 0) { const A = place(...on(L - 41, sx * 7.0, -10.4), 0, ang); P.add('paint', box(33, 3.6, 2.2), A, ink('sleeve')); P.add('led', box(31, 2, 2.6), A); }      // the two strips of light, on the back edge of the rear arms
  }
  P.through(K.middle, 0, -13, 0, P => middle(P, ink, met)); P.through(K.pack, 0, K.pack ? 27 : 0, 0, P => pack(P, ink));
}
// the plates, what is between them, the antenna
function middle(P, ink, met) {
  const low = both([[9, 63], [16.5, 52], [19, 26], [19, -26], [16.5, -48], [10, -60]]), bottom = poly(low); hole(bottom, slot(0, 30, 12, 12)); hole(bottom, slot(0, -31, 12, 14)); P.plate(bottom, 2.5, flat(0, -15.5, 0), 'carbon', ink('edge')); P.plate(poly(low.map(([x, y]) => [x * 0.96, y * 0.96])), 2, flat(0, -8, 0), 'carbon', ink('edge'));
  const top = poly(both([[7, 61], [14.5, 56], [15.5, 30], [13, 18], [13, -18], [15.5, -30], [14.5, -50], [8, -58]])); for (const y of [47, -44]) hole(top, slot(0, y, 13, 11, 3)); hole(top, slot(0, 24, 18, 3)); hole(top, slot(0, -24, 18, 3)); P.plate(top, 2.4, flat(0, 19.6, 0), 'carbon', ink('edge'));
  for (const [x, z] of [[11.5, -53], [-11.5, -53], [13.5, -27], [-13.5, -27], [13.5, 27], [-13.5, 27], [11.5, 49], [-11.5, 49]]) { P.add('metal', lathe([[2.9, -6], [2.9, -3.7], [2.45, -3.2], [2.45, 16.4], [2.9, 16.9], [2.9, 19.6]], 14), [x, 0, z], met('gold')); for (const [y, r] of [[22, 0], [-15.5, Math.PI]]) screw(P, met, place(x, y, z, r)); }
  // what is between the plates: two boards with their chips, a capacitor, side panels cut at an angle
  for (const [y, w] of [[-2, 33], [6, 31]]) { P.add('paint', box(w, 1.5, w), [0, y, 0], ink('board')); for (let i = 0; i < 15; i++) P.add('paint', box(2 + rnd() * 6, 1.4 + rnd(), 2 + rnd() * 5), [(rnd() - 0.5) * (w - 7), y + 1.4, (rnd() - 0.5) * (w - 7)], ink(['chip', 'chip', 'tin', 'black'][i & 3])); for (const s of [-1, 1]) P.add('paint', box(3.4, 3.6, 8), [s * (w / 2 - 1.5), y + 1.8, 4], ink('white')); }
  P.add('paint', new THREE.CylinderGeometry(4.8, 4.8, 17, 16), place(0, 1, 38, 0, 0, Math.PI / 2), ink('sleeve')); P.add('metal', new THREE.CylinderGeometry(4.4, 4.4, 17.3, 16), place(0, 1, 38, 0, 0, Math.PI / 2), met('steel'));
  for (const s of [-1, 1]) { const g = new THREE.ExtrudeGeometry(poly([[-36, -5.5], [-24, 17.5], [16, 17.5], [36, 3], [36, -5.5]]), { depth: 1.2, bevelThickness: 0.5, bevelSize: 0.5, bevelSegments: 2 }); g.rotateY(-Math.PI / 2); P.add('paint', g, place(s * 17.2 + 0.6, 0, 0, 0, 0, s * -0.045), ink('pod')); for (let k = 0; k < 4; k++) P.add('paint', box(1.2, 7, 1.7), place(s * 17.6 + s * 1.1, 6, -14 + k * 6, -0.5), ink('chip')); P.plate(poly([[-61, -5], [-66, 4], [-61, 20], [-40, 20], [-36, 8], [-38, -5]]), 1.8, new THREE.Matrix4().makeTranslation(s * 12.6 + 0.9, 0, 0).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2)), 'carbon', ink('edge')); }
  // antenna at the back, two thin receiver aerials
  P.add('paint', box(19, 9, 9), place(0, 25.6, 53, 0.25), ink('rubber')); P.add('paint', tube([[0, 24, 54], [0, 38, 61], [0, 53, 71], [0, 62, 77]], 1.5, 14), null, ink('wire')); const cap = place(0, 60, 75.6, 0.58); P.add('paint', lathe([[0, 0], [6.4, 0.4], [7.4, 1.8], [7.4, 8.6], [6.4, 10.4], [3, 11.3], [0, 11.4]], 22), cap, ink('black')); P.add('paint', lathe([[7.5, 3.4], [7.52, 3.5], [7.52, 5.1], [7.5, 5.2]], 22), cap, ink('stitch'));
  for (const s of [-1, 1]) P.add('paint', tube([[s * 9, 21, 52], [s * 20, 30, 58], [s * 34, 43, 65]], 1, 10, 6), null, ink('black'));
}
// battery, strap, its wires and plug
function pack(P, ink) {
  const B = new THREE.ExtrudeGeometry(round(31, 28, 6), { depth: 70, bevelThickness: 3, bevelSize: 3, bevelSegments: 4, curveSegments: 6 }); B.translate(0, 40, -34); { const p = B.attributes.position, u = B.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, (39 - p.getZ(i)) / 76, 0.5 - Math.atan2(p.getX(i), p.getY(i) - 40) / TAU); fixSeam(u); } P.add('wrap', B); P.add('paint', round2(33, 30.4, 2.6), [0, 24.4, 3], ink('rubber'));
  const S = round(39.6, 39.4, 7); hole(S, round(37.4, 37.2, 6).getPoints(5).map(p => [p.x, p.y])); const st = new THREE.ExtrudeGeometry(S, { depth: 18, bevelEnabled: false, curveSegments: 6 }); P.add('paint', st, [0, 38.2, -8], ink('strap')); for (const z of [-5.8, 8]) P.add('paint', box(30, 0.3, 0.8), [0, 58, z], ink('stitch')); P.add('paint', box(17, 1.3, 19), place(-6, 58.4, 1.2, 0, 0, 0.02), ink('strap'));
  P.add('paint', tube([[4.5, 47, 38], [5, 47, 47], [4, 36, 57], [3.6, 22, 60], [3.4, 13, 56]], 2, 22), null, ink('red')); P.add('paint', tube([[-4.5, 45, 38], [-5, 45, 46], [-4.4, 34, 55], [-3.6, 21, 58], [-3.4, 13, 55]], 2, 22), null, ink('wire')); P.add('paint', box(15.6, 8, 15), [0, 9.4, 53], ink('yellow')); P.add('paint', box(17, 7, 5), [0, 9.4, 45], ink('chip')); P.add('paint', tube([[9, 49, 38], [12, 50, 44], [14, 43, 46], [15.4, 36, 38], [15.6, 34, 22]], 1.5, 18, 6), null, ink('white'));
}
const round2 = (w, l, h) => { const g = new THREE.ExtrudeGeometry(round(w, l * 2, 4), { depth: h, bevelEnabled: false, curveSegments: 3 }); g.rotateX(-Math.PI / 2); g.translate(0, -h / 2 - 1.6, 0); return g; };
function fixSeam(u) { for (let i = 0; i < u.count; i += 3) { const v = [0, 1, 2].map(j => u.getY(i + j)); if (Math.max(...v) - Math.min(...v) > 0.5) for (let j = 0; j < 3; j++) if (v[j] < 0.5) u.setY(i + j, v[j] + 1); } }
function screw(P, met, at) { P.add('metal', lathe([[2.7, 0], [2.6, 0.7], [1.9, 1.4], [1.3, 1.5], [1.3, 0.6], [0, 0.6]], 12), at, met('steel')); }
// what stands still in a motor: the base, the core, twelve coils of copper
function motor(P, met, x, z) {
  P.add('metal', lathe([[0, -8], [10.8, -8], [11.2, -7.6], [11.2, -7], [9.4, -6.2], [6, -6], [6, -4.6], [0, -4.6]], 24), [x, 0, z], met('dark')); P.add('metal', new THREE.CylinderGeometry(5.6, 5.6, 8.4, 14), [x, -0.6, z], met('dark'));
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, c = Math.cos(a), s = Math.sin(a); P.add('metal', new THREE.CylinderGeometry(1.95, 1.95, 7.6, 7), place(x + c * 9.5, -1.6, z + s * 9.5, 0, -a), met('copper')); P.add('metal', box(1.6, 5, 3.7), place(x + c * 11.6, -0.7, z + s * 11.6, 0, -a), met('steel')); }
}
// what turns: the bell with its spokes and magnets, the propeller's hub, the nut
function rotor(P, met, ink) {
  P.add('paint', lathe([[0, 7.6], [5.8, 7.6], [6.4, 8.4], [6.4, 13], [5.6, 14], [0, 14]], 20), null, ink('sleeve'));
  P.add('metal', lathe([[13.1, -3.7], [14, -3.7], [14.15, -3.2], [14.15, 3.4], [13.4, 5.4], [12.2, 6.2], [11.2, 6.2], [11.2, 4.8], [13.1, 3.2], [13.1, -3.7]], 36), null, met('bell')); P.add('metal', lathe([[14.18, 3.2], [13.95, 4.1], [13.42, 5.42]], 36), null, met('steel')); P.add('metal', lathe([[14.16, 1.5], [14.3, 1.6], [14.3, 2.7], [14.16, 2.8]], 36), null, met('gold')); P.add('metal', lathe([[0, 3.6], [4.6, 3.6], [4.8, 6.6], [4.2, 7.6], [0, 7.6]], 18), null, met('bell'));
  for (let i = 0; i < 6; i++) P.add('metal', box(8.2, 1.7, 2.7), place(Math.cos(i / 6 * TAU) * 8, 5.4, -Math.sin(i / 6 * TAU) * 8, 0.35, i / 6 * TAU), met('bell')); P.add('metal', new THREE.CylinderGeometry(4.2, 4.2, 4.6, 6), [0, 16.3, 0], met('gold')); P.add('metal', lathe([[4, 18.6], [3.2, 19.6], [2.4, 20.2], [2.4, 21], [0, 21]], 12), null, met('steel'));
}
// one propeller, turning anticlockwise from above when dir is 1. Blades with the twist a pitch of 4.3 inches asks for
function blades(n, dir) {
  const S = 14, C = 6, p = [], u = [], idx = []; for (let b = 0; b < n; b++) {
    const a0 = b / n * TAU, base = p.length / 3; for (let i = 0; i <= S; i++) { const r = 4.5 + (63.5 - 4.5) * i / S, k = i / S, c = Math.max(1.4, chord(r)), th = Math.min(0.68, Math.atan(109 / (TAU * r))) * (0.6 + 0.4 * Math.min(1, k * 5)), sweep = -2.2 * Math.sin(k * Math.PI) + 3.4 * k * k; for (let j = 0; j <= C; j++) { const s = 0.5 - j / C, y = 11 + s * c * Math.sin(th) + (0.25 - s * s) * c * 0.2 + k * k * 1.2, z = -(s * c * Math.cos(th) + sweep) * dir, cs = Math.cos(a0), sn = Math.sin(a0); p.push(r * cs + z * sn, y, -r * sn + z * cs); u.push(r / 63.5, j / C); } }
    for (let i = 0; i < S; i++) for (let j = 0; j < C; j++) { const a = base + i * (C + 1) + j, d = a + C + 1; dir > 0 ? idx.push(a, d, a + 1, a + 1, d, d + 1) : idx.push(a, a + 1, d, a + 1, d + 1, d); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// the blur: as much smoke at each radius as the blades cover there, a little uneven round, and the tips drawing a fine line
function blur(n) {
  const N = 256, c = canvas(N, N, g => { const im = g.createImageData(N, N), d = im.data; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const X = (x + 0.5) / N * 2 - 1, Y = (y + 0.5) / N * 2 - 1, r = Math.hypot(X, Y) * 65, o = (y * N + x) * 4, a = Math.atan2(Y, X); if (r < 5 || r > 64.4) { d[o] = d[o + 1] = d[o + 2] = 90; continue; } const cover = n * chord(r) / (TAU * r), wave = 1 + 0.5 * Math.cos(a * n) + 0.16 * Math.cos(a * n * 2 + 1), tip = Math.exp(-(((r - 62.2) / 1.1) ** 2)); d[o] = 40 + tip * 90; d[o + 1] = 42 + tip * 70; d[o + 2] = 45 + tip * 52; d[o + 3] = 255 * clamp(cover * 1.45 * wave + tip * 0.09, 0, 0.7) * Math.min(1, (64.4 - r) / 0.8); } g.putImageData(im, 0, 0); });
  return tex(c, { repeat: false });
}

// ---------------------------------------------------------------- the machine
export class Craft {
  // stage: js/render/stage.js. Without its material() a plain standard one stands in
  // seven: the seven-inch
  constructor(stage, n = 3, seven = false) {
    const K = this.K = seven ? SEVEN : FIVE, ARM = K.arm, mat = this.mat = o => stage.material ? stage.material({ ...o, attached: true }) : new THREE.MeshStandardMaterial(o), root = this.body = new THREE.Group(), [cm, cn] = carbon(), paint = sheet(PAINT), metal = sheet(METAL), P = new Parts(), R = new Parts(); this.stage = stage; this.angle = [0, 1, 2, 3]; this.own = [];
    this.M = { carbon: mat({ color: 0xffffff, map: cm, normalMap: cn, metalness: 0.15, roughness: 0.38 }), paint: mat({ color: 0xffffff, map: paint.t, metalness: 0, roughness: 0.62 }), metal: mat({ color: 0xffffff, map: metal.t, metalness: 0.95, roughness: 0.24 }), wrap: mat({ color: 0xffffff, map: wrap(K.says), metalness: 0.05, roughness: 0.42 }), led: mat({ color: 0x201008, emissive: 0xff5a1e, emissiveIntensity: 1.6, metalness: 0, roughness: 0.4 }), glass: mat({ color: 0x0a0d12, metalness: 0.1, roughness: 0.06 }), blade: mat({ color: 0x33373b, metalness: 0, roughness: 0.24, transparent: true, opacity: 0.72, side: THREE.DoubleSide }) };
    this.root = new THREE.Group(); this.root.add(root); this.root.userData.shadow = K.shadow;      // the renderer draws a soft shadow of this size, also when the body is hidden (from the quad's own camera)
    body(P, paint, metal, K); for (const k in P.m) this._mesh(P.bake(k), this.M[k], root);
    // the camera: a small block between the front plates that tilts
    const cam = this.cam = new THREE.Group(), C = new Parts(); cam.position.set(0, 0.0085, -0.052); if (K.middle) { cam.position.set(0, 0.0115, -0.074); cam.scale.setScalar(1.12); } C.add('paint', box(19, 18, 13), [0, 0, 1], paint.at('chip')); C.add('paint', box(21, 3, 9), [0, -8, 1], paint.at('rubber')); const ahead = place(0, 0, -5.4, -Math.PI / 2); C.add('metal', lathe([[7.6, 0], [7.6, 3], [6.8, 3.6], [6.8, 8], [7.4, 8.4], [7.4, 10.4], [6.5, 10.8], [5.4, 9.4]], 24), ahead, metal.at('dark')); C.add('glass', new THREE.SphereGeometry(7, 20, 8, 0, TAU, 0, 0.9), place(0, 0, -9.6, -Math.PI / 2)); for (const k in C.m) this._mesh(C.bake(k), this.M[k], cam); root.add(cam);
    rotor(R, k => metal.at(k), k => paint.at(k)); const rg = R.bake('metal'), rh = R.bake('paint'); this.rotors = [0, 1, 2, 3].map(i => { const g = new THREE.Group(); g.position.set((i < 2 ? 1 : -1) * ARM / 1000, 0, (i % 2 ? -1 : 1) * ARM / 1000); if (K.motor !== 1) { g.scale.setScalar(K.motor); g.position.y = 0.008 * (K.motor - 1); } this._mesh(rg, this.M.metal, g); this._mesh(rh, this.M.paint, g); root.add(g); return g; }); this.setBlades(n);
  }
  _mesh(g, m, to) { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; to.add(o); return o; }
  setBlades(n) {
    if (n === this.n) return; this.n = n; for (const o of this.own) { o.parent.remove(o); o.geometry.dispose(); } if (this.disc) { this.smoke.dispose(); this.disc.dispose(); } this.own = []; const two = [1, -1].map(d => { const P = new Parts(); P.add('b', blades(n, d)); return P.bake('b'); });
    this.disc = this.mat({ color: 0xffffff, map: this.smoke = blur(n), metalness: 0, roughness: 0.45, transparent: true, opacity: 1, depthWrite: false, side: THREE.DoubleSide }); const dg = new THREE.PlaneGeometry(0.13, 0.13).rotateX(-Math.PI / 2).translate(0, 0.0115, 0); this.blade = []; this.discs = [];
    this.rotors.forEach((r, i) => { const b = this._mesh(two[i === 1 || i === 2 ? 0 : 1], this.M.blade, r), d = this._mesh(dg, this.disc, r); d.castShadow = false; b.scale.x = b.scale.z = d.scale.x = d.scale.z = this.K.prop / this.K.motor; d.renderOrder = 5; b.renderOrder = 4; this.blade.push(b); this.discs.push(d); this.own.push(b, d); }); this.dirs = [-1, 1, 1, -1];
  }
  set seen(v) { this.body.visible = v; }
  setTilt(deg) {this.cam.rotation.x = deg * Math.PI / 180; }
  // pose: Flight.pose; mw: the four motors' speeds, rad/s; O: the stage's origin (js/render/stage.js follow)
  update(dt, pose, mw, O) {
    this.root.position.set(pose.p[0] - O[0], pose.p[1], pose.p[2] - O[1]); this.root.quaternion.set(pose.q[0], pose.q[1], pose.q[2], pose.q[3]);
    for (let i = 0; i < 4; i++) { const w = mw[i]; this.angle[i] = (this.angle[i] + w * dt * this.dirs[i]) % TAU; this.rotors[i].rotation.y = this.angle[i]; const fast = w > 190; this.blade[i].visible = !fast; this.discs[i].visible = fast; }
  }
}
