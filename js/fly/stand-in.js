// Canopy — js/fly/stand-in.js: a plain grey forest and a plain picture of it, with the same faces as js/grow/index.js and js/render/stage.js. For working on the
// flight without the jungle: index.html?plain and tools/test-fly.mjs --plain. River is a plain one too, for Cruise, with the face of js/grow/river.js. The game itself never uses it.
import { SUN, PLAY } from '../const.js';
import { Solids } from './collide.js';

export function growJungle({ seed = 7 } = {}) {
  let s = seed * 7919 + 1; const R = () => (s = s * 16807 % 2147483647) / 2147483647, bed = (x, z) => Math.abs(x - 14 * Math.sin(z * 0.04) - 26), h = (x, z) => 0.7 * Math.sin(x * 0.07) * Math.cos(z * 0.06) + 0.25 * Math.sin(x * 0.21 + z * 0.17) - 1.9 * Math.exp(-((bed(x, z) / 3.2) ** 2)), waterY = -1.1;
  const solids = new Solids(), rods = [], rod = (a, b, r, mat = 'hard') => { solids.capsule(...a, ...b, r, { mat }); rods.push([a, b, r, mat]); }; solids.ground = h; solids.groundMat = 'leaf';
  // a loop of windows about 15 m apart, each a crooked frame of four limbs
  const N = 20, key = Array.from({ length: N }, (_, i) => { const a = i / N * 2 * Math.PI, r = 46 + 14 * Math.sin(a * 3) + 6 * Math.sin(a * 5 + 1), x = Math.sin(a) * r, z = Math.cos(a) * r; return [x, h(x, z) + 2.4 + 1.4 * Math.sin(i * 1.9), z]; }), windows = [], tour = [];
  for (let i = 0; i < N; i++) for (let k = 0; k < 24; k++) { const p = [-1, 0, 1, 2].map(j => key[(i + j + N) % N]), t = k / 24, f = c => 0.5 * (2 * p[1][c] + (p[2][c] - p[0][c]) * t + (2 * p[0][c] - 5 * p[1][c] + 4 * p[2][c] - p[3][c]) * t * t + (3 * p[1][c] - p[0][c] - 3 * p[2][c] + p[3][c]) * t * t * t); tour.push([f(0), Math.max(f(1), h(f(0), f(2)) + 1.2), f(2)]); }
  key.forEach((c, i) => {
    const a = tour[(i * 24 - 1 + tour.length) % tour.length], b = tour[i * 24 + 1], n = [b[0] - a[0], 0, b[2] - a[2]], l = Math.hypot(...n); n[0] /= l; n[2] /= l; const level = 1 + i % 3, w = 2.6 - level * 0.5, H = 2.3 - level * 0.4, r = [-n[2], 0, n[0]], P = (x, y) => [c[0] + r[0] * x, c[1] + y, c[2] + r[2] * x], q = 0.07 + 0.05 * R();
    const m = [w / 2 + q, H / 2 + q]; rod(P(-m[0] - 1.4, m[1] + 0.35), P(m[0] + 1.2, m[1]), q); rod(P(-m[0] - 1, -m[1]), P(m[0] + 1.6, -m[1] - 0.4), q); rod(P(-m[0], -3.2 - H), P(-m[0], 9), q * 2); rod(P(m[0], -m[1] - 1), P(m[0] + 0.4, m[1] + 1.5), q); windows.push({ c, n, w, h: H, kind: 'limb', level });
  });
  for (let i = 0; i < 420; i++) { const x = (R() * 2 - 1) * (PLAY + 15), z = (R() * 2 - 1) * (PLAY + 15), r = 0.12 + 0.5 * R() ** 3; if (tour.some(p => Math.hypot(p[0] - x, p[2] - z) < r + 1.8)) continue; const y = h(x, z); rod([x, y - 0.5, z], [x + R() * 2 - 1, y + 14 + 12 * R(), z + R() * 2 - 1], r); }
  for (let i = 0; i < 260; i++) { const x = (R() * 2 - 1) * PLAY, z = (R() * 2 - 1) * PLAY, r = 0.25 + 0.4 * R(); if (tour.some(p => Math.hypot(p[0] - x, p[2] - z) < r + 0.8)) continue; const y = h(x, z) + r * 0.6; rod([x, y, z], [x + 0.2, y + 0.3, z], r, 'leaf'); }
  const a = tour[tour.length - 40], b = tour[tour.length - 34]; return { ground: null, height: h, waterY, bark: [], items: {}, sky: null, top: 30, solids, windows, spawn: { p: a, yaw: Math.atan2(a[0] - b[0], a[2] - b[2]) }, tour, rods };
}

// an endless valley with a stream down its middle, a grey trunk here and there and a frame of four limbs every 24 m. Each piece comes out of its number alone
const L = 60, pieceOf = z => Math.floor(-z / L);
export class River {
  constructor({ seed = 7 } = {}) { this.seed = seed; this.pieces = new Map(); this.windows = []; this.changed = 0; this.on = {}; this.waterY = 0; this.top = 40; this.wy = [[], []]; const one = new Solids(), T = []; one.ground = (x, z) => this.height(x, z); this.list = []; const S = this.list; this.solids = { ground: one.ground, groundMat: 'leaf', groundNormal: (x, z, o) => one.groundNormal(x, z, o), near(x, y, z, r, out = []) { out.length = 0; for (const s of S) { s.near(x, y, z, r, T); for (const t of T) out.push(t); } return out; }, ray(a, b, c, d, e, f, max, still, hard) { for (const s of S) max = s.ray(a, b, c, d, e, f, max, still, hard); return one.ray(a, b, c, d, e, f, max, still, hard); } }; }
  mid(z) { return 16 * Math.sin(z * 0.011) + 7 * Math.sin(z * 0.027 + 1); }
  side(x, z) { const s = (this.mid(z - 1) - this.mid(z + 1)) / 2; return Math.abs(x - this.mid(z)) / Math.sqrt(1 + s * s); }
  height(x, z) { const d = Math.abs(x - this.mid(z)); return -1 + 0.03 * d ** 1.6 + 0.4 * Math.sin(x * 0.11) * Math.sin(z * 0.09); }
  ready(z) { return this.pieces.has(pieceOf(z)); }
  way(s) { return this.wy[s]; }
  get ways() { return this.wy; }
  spot(i, s) { const z = -(i + 0.5) * 6, x = this.mid(z) + (s ? 16 : 0); return [x, Math.max(this.height(x, z), 0) + 2.6 + 1.2 * Math.sin(i * 0.4 + s), z]; }
  make(k) {
    let n = (this.seed * 7919 + (k + 9999) * 104729) % 2147483646 + 1; const r = () => (n = n * 16807 % 2147483647) / 2147483647, S = new Solids(), rods = [], windows = [], ways = [[], []], rod = (a, b, q, mat = 'hard') => { S.capsule(...a, ...b, q, { mat }); rods.push([a, b, q, mat]); };
    for (let s = 0; s < 2; s++) for (let i = k * 10; i < k * 10 + 10; i++) { const c = this.spot(i, s); ways[s].push(c); if (i % 4) continue; const b = this.spot(i + 1, s), l = Math.hypot(b[0] - c[0], b[2] - c[2]), v = [(b[0] - c[0]) / l, 0, (b[2] - c[2]) / l], u = [-v[2], 0, v[0]], w = 3.2 - s, h = 2.8 - s * 0.6, P = (x, y) => [c[0] + u[0] * x, c[1] + y, c[2] + u[2] * x], m = w / 2 + 0.1, H = h / 2 + 0.1; rod(P(-m - 1, H), P(m + 1, H), 0.1); rod(P(-m - 1, -H), P(m + 1, -H), 0.1); rod(P(-m, -6), P(-m, 9), 0.2); rod(P(m, -6), P(m, 8), 0.14); windows.push({ id: i * 2 + s, c, n: v, w, h, kind: 'limb', level: 1 + s }); }
    for (let i = 0; i < 50; i++) { const z = -(k + r()) * L, d = (r() * 2 - 1) * 50, x = this.mid(z) + d; if (Math.abs(d) < 3 || Math.abs(d - 16) < 3) continue; const y = this.height(x, z); rod([x, y - 0.5, z], [x + r() * 2 - 1, y + 16 + 12 * r(), z + r() * 2 - 1], 0.15 + 0.5 * r() ** 3); }
    return { k, S, rods, windows, ways };
  }
  _list() { const a = [...this.pieces.values()].sort((a, b) => a.k - b.k); this.list.length = this.windows.length = 0; this.wy = [[], []]; for (const p of a) { this.list.push(p.S); this.windows.push(...p.windows); for (let s = 0; s < 2; s++) this.wy[s].push(...p.ways[s]); } this.changed++; }
  async begin(k = 0, progress) { for (let j = k - 1; j <= k + 4; j++) this.pieces.set(j, this.make(j)); this._list(); const p = this.spot(k * 10 + 2, 0), q = this.spot(k * 10 + 3, 0); this.spawn = { p, yaw: Math.atan2(p[0] - q[0], p[2] - q[2]) }; progress?.(1); return this; }
  follow(p) { const k = pieceOf(p[2]); for (const j of this.pieces.keys()) if (j < k - 3 || j > k + 5) { this.pieces.delete(j); this._list(); this.on.drop?.(j); return; } for (let j = k; j <= k + 4; j++) if (!this.pieces.has(j)) { const P = this.make(j); this.pieces.set(j, P); this._list(); this.on.add?.(P); return; } }
  end() { this.pieces.clear(); this._list(); this.on = {}; }
}

export async function plainStage() {
  const THREE = await import('three');
  return class Stage {
    constructor(canvas) {
      const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true }); r.shadowMap.enabled = true; r.toneMapping = THREE.ACESFilmicToneMapping; this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#aab4ae'); this.scene.fog = new THREE.Fog('#aab4ae', 6, 95); this.camera = new THREE.PerspectiveCamera(75, 1.6, 0.03, 300); this.scene.add(this.camera);
      const sun = this.sun = new THREE.DirectionalLight('#fff0d8', 3.2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 90 }); this.scene.add(sun, sun.target, new THREE.HemisphereLight('#c4d2d0', '#3a4236', 1.5)); this.stats = { gpuMs: 0, cpuMs: 0, tris: 0, calls: 0, scale: 1 };
      this.snow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { k: { value: 0 }, t: { value: 0 } }, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform float k,t;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+t)*43758.5453);}void main(){float n=h(floor(gl_FragCoord.xy/3.)),l=step(1.-k,h(vec2(floor(gl_FragCoord.y/9.),1.)));gl_FragColor=vec4(vec3(n*.8),max(k*k,l*k));}' })); this.snow.frustumCulled = false; this.snow.renderOrder = 99; this.camera.add(this.snow); this.resize(innerWidth, innerHeight);
      const sky = new THREE.Scene(); sky.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;void main(){vec3 n=normalize(d);float h=.5+.5*sin(n.x*9.)*sin(n.z*7.+1.);vec3 c=mix(vec3(.05,.06,.035),vec3(.5,.6,.55)*(.35+.9*h),smoothstep(-.15,.5,n.y));c+=vec3(9.,7.6,5.6)*smoothstep(.985,.995,dot(n,vec3(${SUN.join(',')})));gl_FragColor=vec4(c,1.);}` }))); this.scene.environment = new THREE.PMREMGenerator(r).fromScene(sky, 0.02).texture;
    }
    async load(url, progress) { this.meshes = {}; progress && progress(1); }
    _rods(L, to, o = [0, 0]) { const Q = new THREE.Quaternion(), U = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(), B = new THREE.Vector3(), M = new THREE.Matrix4(); for (const [mat, c] of [['hard', '#7d7466'], ['leaf', '#6f8a5c']]) { const l = L.filter(r => r[3] === mat), im = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 12, 1), this.material({ color: c, roughness: 0.9 }), l.length); l.forEach(([a, b, r], i) => { A.set(a[0] - o[0], a[1], a[2] - o[1]); B.set(b[0] - o[0], b[1], b[2] - o[1]).sub(A); const n = B.length(); im.setMatrixAt(i, M.compose(A.addScaledVector(B, 0.5), Q.setFromUnitVectors(U, B.normalize()), new THREE.Vector3(r, n + r, r))); }); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; to.add(im); } }
    // the ground of a square, or of one piece of the river, and the water in it. o: what is taken off its places
    _land(J, x0, z0, w, h, to, o = [0, 0]) { const g = new THREE.PlaneGeometry(w, h, w / 2, h / 2).rotateX(-Math.PI / 2).translate(x0 - o[0], 0, z0 - o[1]), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, J.height(p.getX(i) + o[0], p.getZ(i) + o[1])); g.computeVertexNormals(); const ground = new THREE.Mesh(g, this.material({ color: '#6d6a5c', roughness: 0.9 })), water = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), this.material({ color: '#20302c', roughness: 0.1 })); ground.receiveShadow = true; water.position.set(x0 - o[0], J.waterY, z0 - o[1]); to.add(ground, water); }
    _clear() { if (this.land) { this.scene.remove(this.land); this.land.traverse(m => { if (m.geometry) { m.geometry.dispose(); m.material.dispose(); } }); } this.land = new THREE.Group(); this.scene.add(this.land); }
    async setWorld(J) { this._clear(); this.river = null; this._land(J, 0, 0, 240, 240, this.land); this._rods(J.rods, this.land); }
    async setRiver(R) {
      this._clear(); const P = new Map(), add = p => { const o = [R.mid(-(p.k + 0.5) * 60), -(p.k + 0.5) * 60], g = new THREE.Group(); g.at = o; this._land(R, o[0], o[1], 160, 60, g, o); this._rods(p.rods, g, o); P.set(p.k, g); this.land.add(g); this._shift(); }; this.river = { P, ready: z => P.has(Math.floor(-z / 60)) }; this.O = [0, 0]; for (const p of R.pieces.values()) add(p); R.on = { add, drop: k => { const g = P.get(k); P.delete(k); this.land.remove(g); g.traverse(m => { if (m.geometry) { m.geometry.dispose(); m.material.dispose(); } }); } };
    }
    _shift() { for (const g of this.river.P.values()) g.position.set(g.at[0] - this.O[0], 0, g.at[1] - this.O[1]); }
    follow(x, z) { const O = this.O || (this.O = [0, 0]), a = Math.round(x / 256) * 256, b = Math.round(z / 256) * 256; if (this.river && (Math.abs(x - O[0]) > 200 || Math.abs(z - O[1]) > 200)) { O[0] = a; O[1] = b; this._shift(); } return O; }
    material({ attached, ...o }) { return new THREE.MeshStandardMaterial(o); }
    lens(o) { const u = this.snow.material.uniforms; u.k.value = o.static || 0; this.snow.visible = u.k.value > 0.005; }
    render(dt, t) { const s = this.sun, c = this.camera.position; this.snow.material.uniforms.t.value = t % 10; s.target.position.set(Math.round(c.x), Math.round(c.y), Math.round(c.z)); s.position.copy(s.target.position).add({ x: SUN[0] * 40, y: SUN[1] * 40, z: SUN[2] * 40 }); this.r.render(this.scene, this.camera); this.stats.calls = this.r.info.render.calls; this.stats.tris = this.r.info.render.triangles; }
    resize(w, h) { this.r.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
    setQuality() {}
  };
}
