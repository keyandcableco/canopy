// Canopy — js/render/assets.js: brings assets/ (or the stand-in) onto the graphics card. All surfaces go into one pair of texture arrays and all plants into another, so
// the whole jungle draws with four textures:  [colour, height or cut-out]  and  [normal x y, light coming through, roughness or occlusion]. The packing is done on the card.
import { FULL_VS } from './glsl.js';
import { half2float } from './gl.js';

export const SURFACES = ['bark_brown_02', 'japanese_camphor_bark', 'bark_willow_02', 'forest_leaves_02', 'forest_ground_04', 'brown_mud_leaves_01', 'rock_face_03', 'mossy_rock', 'snow_02', 'large_sandstone_blocks_01', 'concrete_layers_02'];          // 0 to 2 bark, 3 litter, 4 mud, 5 earth, 6 and 7 the walls of a gorge, 8 snow, 9 and 10 what people built: old stone, concrete

const PACK = /* glsl */`
in vec2 vUV; uniform sampler2D tD, tN, tA; uniform int uKind; out vec4 o;
void main() {
  vec4 d = texture(tD, vUV), n = texture(tN, vUV), a = texture(tA, vUV);
  o = uKind == 0 ? vec4(d.rgb, a.b) : uKind == 1 ? vec4(n.xy, a.r, a.g)      // surface: colour + height | normal, occlusion, roughness
    : uKind == 2 ? vec4(d.rgb * mix(1., a.r, .7), d.a) : vec4(n.xy, a.b, a.g);      // plant: colour (its own occlusion worked in) + cut-out | normal, light coming through, roughness
}`;

const picture = async url => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); };

export async function loadAssets(g, url, onProgress = () => {}, json = null) {
  const gl = g.gl, A = json || await (await fetch(url('assets.json'))).json(); let done = 0;
  const species = Object.keys(A.species), jobs = [...SURFACES.map(n => A.surfaces[n]), ...species.map(n => A.species[n])], total = jobs.length + 2, tick = () => onProgress(++done / total);
  const pack = g.program('pack', FULL_VS, PACK); await g.ready();
  // pictures of any size go in; a layer is as big as the largest of its kind, within reason
  const small = gl.getParameter(gl.MAX_TEXTURE_SIZE) < 16384 || A.small, pics = jobs.map(async s => { const p = await Promise.all([picture(url(s.diff)), picture(url(s.nor)), picture(url(s.arh))]); tick(); return p; });
  const bin = A.binData ? Promise.resolve(A.binData) : fetch(url(A.bin)).then(r => r.arrayBuffer()).then(b => { tick(); return b; }), env = A.env ? fetch(url(A.env.file)).then(r => r.arrayBuffer()).then(b => { tick(); return b; }) : null;
  pics.forEach(p => p.catch(() => {}));
  // plants keep their colour and cut-out at full size, their normals at half: the eye follows the outline
  const sS = small ? 1024 : 2048, pS = sS, nS = pS / 2;
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  g.fmt.srgb8a8 = [gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE];
  const lv = s => Math.round(Math.log2(s)) + 1, mk = (s, kind, n, wrap) => g.texture(s, s, kind, { levels: lv(s), layers: n, wrap, aniso: A.small ? 2 : 6 });
  const out = { json: A, species, surf: mk(sS, 'srgb8a8', SURFACES.length, gl.REPEAT), surfN: mk(sS, 'rgba8', SURFACES.length, gl.REPEAT), plant: mk(pS, 'srgb8a8', species.length, gl.REPEAT), plantN: mk(nS, 'rgba8', species.length, gl.REPEAT), tile: SURFACES.map(n => A.surfaces[n].size) };
  const fb = gl.createFramebuffer(); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.CULL_FACE); gl.colorMask(true, true, true, true);
  for (let i = 0; i < jobs.length; i++) {
    const p = await pics[i], surf = i < SURFACES.length, layer = surf ? i : i - SURFACES.length, tmp = p.map((b, k) => {
      const t = g.texture(b.width, b.height, k ? 'rgba8' : 'srgb8a8', { levels: Math.floor(Math.log2(Math.max(b.width, b.height))) + 1, wrap: gl.CLAMP_TO_EDGE }); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, b); gl.generateMipmap(gl.TEXTURE_2D); b.close(); return t; });
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); g.use(pack); g.tex('tD', tmp[0]); g.tex('tN', tmp[1]); g.tex('tA', tmp[2]);
    (surf ? [out.surf, out.surfN] : [out.plant, out.plantN]).forEach((t, k) => { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t.id, 0, layer); gl.viewport(0, 0, t.w, t.h); g.i1('uKind', (surf ? 0 : 2) + k); g.full(); }); g.drop(...tmp); if (i % 3 === 2) { gl.finish(); await new Promise(r => setTimeout(r, 0)); }      // finish: so the driver takes the loose pictures back before the next ones arrive
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.activeTexture(gl.TEXTURE0); for (const t of [out.surf, out.surfN, out.plant, out.plantN]) { gl.bindTexture(t.target, t.id); gl.generateMipmap(t.target); }

  // meshes: one vertex buffer, one index buffer; indices are moved to count from the start of the file so that one multi-draw can use them all
  const buf = await bin, L = A.layout, at = k => Array.isArray(L[k]) ? L[k][0] : L[k], idx = new Uint32Array(buf, at('idx'), (L.idx[1] || buf.byteLength - at('idx')) >> 2).slice(); out.meshes = A.meshes;
  for (const m of Object.values(A.meshes)) for (const l of m.lods) for (let i = l.i[0], e = i + l.i[1], b = l.v[0]; i < e; i++) idx[i] += b;
  const vb = gl.createBuffer(), ib = gl.createBuffer(); out.vao = gl.createVertexArray(); gl.bindVertexArray(out.vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(buf, 0, at('idx')), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, at('pos')); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, true, 0, at('nor')); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, at('uv')); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 0, at('col'));
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); gl.bindVertexArray(null);
  Object.assign(out, sky(g, A, env ? await env : null)); out.noise = noise(g); out.moss = moss(g); return out;
}

// the forest photo: its mips serve the wet shine, its spherical harmonics the shape of the shade. Both scaled so that the photo's average light is 1.
function sky(g, A, buf) {
  const gl = g.gl, w = A.env?.w || 64, h = A.env?.h || 32, src = new Float32Array(w * h * 4);
  if (buf) { const u = new Uint16Array(buf); for (let i = 0; i < src.length; i++) src[i] = half2float(u[i]); }
  else for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const up = Math.cos((y + .5) / h * Math.PI), b = up > .1 ? .4 + 2.6 * Math.max(0, Math.sin(x * 1.7 + y * 2.3) * up) : .16; src.set([b * .9, b, b * .82, 1], (y * w + x) * 4); }
  const sh = Array.from({ length: 9 }, () => [0, 0, 0]); let W = 0; const mean = [0, 0, 0];
  for (let y = 0; y < h; y++) { const th = (y + .5) / h * Math.PI, sy = Math.cos(th), r = Math.sin(th); for (let x = 0; x < w; x++) {
    const ph = (x + .5) / w * 2 * Math.PI, sx = -Math.sin(ph), sz = Math.cos(ph), i = (y * w + x) * 4, b = [1, sy, sz, sx, sx * sy, sy * sz, 3 * sz * sz - 1, sx * sz, sx * sx - sy * sy]; W += r;      // u .5 is -z, u .75 is +x
    for (let c = 0; c < 3; c++) { const v = Math.min(src[i + c], 60) * r; mean[c] += v; for (let k = 0; k < 9; k++) sh[k][c] += v * b[k]; } } }
  const avg = (mean[0] * .21 + mean[1] * .72 + mean[2] * .07) / W, K = [1, 2, 2, 2, 15 / 4, 15 / 4, 5 / 16, 15 / 4, 15 / 16];      // cosine-convolved, per average radiance
  const SH = sh.map((v, k) => v.map(x => x / W / avg * K[k])); const t = g.texture(w, h, 'rgba16f', { levels: Math.floor(Math.log2(w)) + 1, wrap: gl.REPEAT }); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  for (let i = 0; i < src.length; i++) if ((i & 3) !== 3) src[i] = Math.min(src[i] / avg, 14); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.FLOAT, src); gl.generateMipmap(gl.TEXTURE_2D); return { env: t, SH };
}

// moss: cushions of three sizes heaped on each other, with the fuzz of the fronds. Normal x y, height, a tint per cushion. Tiles.
function moss(g) {
  const gl = g.gl, N = 512, h = new Float32Array(N * N), id = new Uint8Array(N * N), out = new Uint8Array(N * N * 4); let s = 777; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (const [n, R, base, up] of [[150, 34, 0, 1], [1100, 13, .25, .62], [6500, 5, .3, .42]]) for (let i = 0; i < n; i++) {
    const x = rnd() * N, y = rnd() * N, r = R * (.6 + .8 * rnd()), t = rnd() * 255, a = rnd() * 6.28, q = .6 + rnd() * .4, c = Math.cos(a), d = Math.sin(a), low = h[(y | 0) * N + (x | 0)] * base; for (let v = Math.ceil(y - r); v < y + r; v++) for (let u = Math.ceil(x - r); u < x + r; u++) { const X = u - x, Y = v - y, e = ((X * c + Y * d) ** 2 + ((Y * c - X * d) / q) ** 2) / (r * r); if (e >= 1) continue; const k = (v & 511) * N + (u & 511), H = low * 1.6 + up * Math.sqrt(1 - e) * (.8 + .2 * rnd()); if (H > h[k]) { h[k] = H; id[k] = t; } } }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, dx = h[y * N + (x + 1 & 511)] - h[y * N + (x + 511 & 511)], dy = h[(y + 1 & 511) * N + x] - h[(y + 511 & 511) * N + x], l = 1 / Math.hypot(dx * 3, dy * 3, 1); out[i * 4] = 127.5 - dx * 3 * l * 127; out[i * 4 + 1] = 127.5 - dy * 3 * l * 127; out[i * 4 + 2] = Math.min(255, h[i] * 190); out[i * 4 + 3] = id[i]; }
  const t = g.texture(N, N, 'rgba8', { levels: 10, wrap: gl.REPEAT, aniso: 4 }); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, N, gl.RGBA, gl.UNSIGNED_BYTE, out); gl.generateMipmap(gl.TEXTURE_2D); return t;
}

// four channels of soft tiling noise, used everywhere to break things up
function noise(g) {
  const gl = g.gl, N = 256, out = new Uint8Array(N * N * 4); let s = 12345; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let c = 0; c < 4; c++) { const a = new Float32Array(N * N); let amp = 1;
    for (let f = c < 2 ? 4 : 8; f <= 128; f *= 2, amp *= .56) { const t = Float32Array.from({ length: f * f }, rnd); for (let y = 0; y < N; y++) { const v = y * f / N, j = v | 0, b = v - j, wb = b * b * (3 - 2 * b), j0 = j * f, j1 = (j + 1) % f * f; for (let x = 0; x < N; x++) { const u = x * f / N, i = u | 0, q = u - i, wq = q * q * (3 - 2 * q), i1 = (i + 1) % f; a[y * N + x] += amp * ((t[j0 + i] * (1 - wq) + t[j0 + i1] * wq) * (1 - wb) + (t[j1 + i] * (1 - wq) + t[j1 + i1] * wq) * wb); } } }
    const q = a.slice().sort(), lo = q[N * N * .01 | 0], hi = q[N * N * .99 | 0]; for (let i = 0; i < N * N; i++) out[i * 4 + c] = Math.max(0, Math.min(255, (a[i] - lo) / (hi - lo) * 255)); }
  const t = g.texture(N, N, 'rgba8', { levels: 9, wrap: gl.REPEAT }); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, N, gl.RGBA, gl.UNSIGNED_BYTE, out); gl.generateMipmap(gl.TEXTURE_2D); return t;
}
