// Canopy — js/fly/stand-in.js: a plain grey forest and a plain picture of it, with the same faces as js/grow/index.js and js/render/stage.js. For working on the
// flight without the jungle: index.html?plain and tools/test-fly.mjs --plain. The game itself never uses it.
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
    async setWorld(J) {
      const n = 120, g = new THREE.PlaneGeometry(240, 240, n, n).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, J.height(p.getX(i), p.getZ(i))); g.computeVertexNormals(); const m = c => this.material({ color: c, roughness: 0.9 }), ground = new THREE.Mesh(g, m('#6d6a5c')); ground.receiveShadow = true;
      const water = new THREE.Mesh(new THREE.PlaneGeometry(240, 240).rotateX(-Math.PI / 2), this.material({ color: '#20302c', roughness: 0.1 })); water.position.y = J.waterY; this.scene.add(ground, water); const Q = new THREE.Quaternion(), U = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(), B = new THREE.Vector3(), M = new THREE.Matrix4();
      for (const [mat, c] of [['hard', '#7d7466'], ['leaf', '#6f8a5c']]) { const L = J.rods.filter(r => r[3] === mat), im = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 12, 1), m(c), L.length); L.forEach(([a, b, r], i) => { A.set(...a); B.set(...b).sub(A); const l = B.length(); im.setMatrixAt(i, M.compose(A.addScaledVector(B, 0.5), Q.setFromUnitVectors(U, B.normalize()), new THREE.Vector3(r, l + r, r))); }); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; this.scene.add(im); }
    }
    material({ attached, ...o }) { return new THREE.MeshStandardMaterial(o); }
    lens(o) { const u = this.snow.material.uniforms; u.k.value = o.static || 0; this.snow.visible = u.k.value > 0.005; }
    render(dt, t) { const s = this.sun, c = this.camera.position; this.snow.material.uniforms.t.value = t % 10; s.target.position.set(Math.round(c.x), Math.round(c.y), Math.round(c.z)); s.position.copy(s.target.position).add({ x: SUN[0] * 40, y: SUN[1] * 40, z: SUN[2] * 40 }); this.r.render(this.scene, this.camera); this.stats.calls = this.r.info.render.calls; this.stats.tris = this.r.info.render.triangles; }
    resize(w, h) { this.r.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
    setQuality() {}
  };
}
