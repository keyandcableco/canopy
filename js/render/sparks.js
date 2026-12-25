// Canopy — js/render/sparks.js: draws what flies about in a fight. Two kinds of thing, each one draw call from a buffer of fixed size:
//   bits   sparks, rounds, flashes, splinters: a bright (or solid) stroke between two points, at full size
//   puffs  smoke, dust, fire: soft clouds at half size, laid over the picture afterwards. They were lit from six sides when the page was loaded, so sun, sky and flashes shade them from wherever they are
// Both come after the smoothing over time and the motion blur: those would eat something that crosses the picture in three frames. js/fight/fx.js moves them and fills the arrays.
import { FRAME, FULL_VS, TOOLS, AIR, LIGHT } from './glsl.js';
import { flashBox } from './flash.js';

export const BIT = { hot: 0, chip: 1, glow: 2, muzzle: 3 };      // what a bit looks like
const POOL = { high: { bits: 900, puffs: 340 }, low: { bits: 420, puffs: 130 } }, BF = 12, PF = 16;

// distance of what stands behind a pixel: 1 / view distance runs straight with the depth buffer
const BEHIND = /* glsl */`uniform sampler2D tDepth; uniform vec4 uNear; float behind() { return 1. / mix(uNear.x, uNear.y, texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r); }`;
// the light that hangs at a point of the air: from the sky and leaves, from the sun, from flashes (and where most of that comes from)
const AT = /* glsl */`
void airLight(vec3 p, out vec3 amb, out vec3 sun) { vec3 q = fold(p), s = sunUV(q); float o = skyOpen(q + vec3(0., 1., 0.)), v = s.z <= 0. ? 1. : textureLod(tSun, s, 0.), m = textureLod(tSunny, volUV(q), 1.).r; amb = uSkyE.rgb * (o * .95 + .02) + uSkyE.w * vec3(.74, .95, .60) * (.40 + 1.9 * o) + uSunE.rgb * m * .05; sun = uSunE.rgb * mix(v, m, .35); }
vec3 flashAt(vec3 p, float wide, out vec3 from) { vec3 c = vec3(0.); from = vec3(0.); for (int i = 0; i < int(uVolS.w); i++) { vec3 l = uFlash[i * 2].xyz - p; vec3 e = uFlash[i * 2 + 1].rgb * flashFall(dot(l, l), uFlash[i * 2].w, uFlash[i * 2 + 1].w + wide); c += e; from += normalize(l + 1e-4) * e.g; } from = normalize(from + vec3(0., 1e-5, 0.)); return c; }`;

// ---------------------------------------------------------------- bits
const bitVS = FRAME + TOOLS + AIR + LIGHT + AT + /* glsl */`
uniform float uFire;
layout(location = 0) in vec4 aHead; layout(location = 1) in vec4 aTail; layout(location = 2) in vec4 aCol;      // place, radius | place, kind (and a random part) | colour, cover
flat out vec4 vEnds, vCol; flat out vec4 vR; flat out vec2 vI; out vec2 vP;
void main() {
  vec4 a = uVPn * vec4(aHead.xyz, 1.), b = uVPn * vec4(aTail.xyz, 1.); const float N = .07; gl_Position = vec4(2., 2., 2., 1.); vP = vec2(0.); vEnds = vCol = vR = vec4(0.); vI = vec2(0.); if (a.w < N && b.w < N) return;
  if (a.w < N) a = mix(a, b, (N - a.w) / (b.w - a.w)); if (b.w < N) b = mix(b, a, (N - b.w) / (a.w - b.w));
  float kind = floor(aTail.w), px = uRes.y * .5 / uMisc.y; vec2 H = uRes.xy * .5, pa = a.xy / a.w * H, pb = b.xy / b.w * H; float low = kind < .5 ? .85 : kind < 1.5 ? .6 : 1.2, ra = aHead.w * px / a.w, rb = aHead.w * px / b.w, ma = max(ra, low), mb = max(rb, low);
  float fade = kind < .5 ? max(ra / ma, .30) : min(1., ra * ra / (ma * ma)), grow = kind < .5 ? 5. : kind < 1.5 ? 1.7 : 1.; vec2 d = pb - pa; float l = length(d); vec2 u = l > .01 ? d / l : vec2(1., 0.), v = vec2(-u.y, u.x), k = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  if (kind > 2.5) { pb = pa; grow = 1.; } float R = k.x < 0. ? ma : mb; vP = (k.x < 0. ? pa - u * ma * grow : pb + u * mb * grow) + v * k.y * max(ma, mb) * grow; if (max(ma, mb) * grow > 2. * uRes.y) return;
  gl_Position = vec4(vP / H, 0., 1.); vEnds = vec4(pa, pb); vR = vec4(ma, mb, aTail.w, atan(u.y, u.x)); vI = 1. / vec2(a.w, b.w); vec3 c = aCol.rgb * (kind > .5 && kind < 1.5 ? 1. : uFire);
  if (kind > .5 && kind < 1.5) { vec3 amb, sun, from; airLight(aHead.xyz, amb, sun); c *= amb + sun * .45 + flashAt(aHead.xyz, .1, from) * .6; }
  float T = through_(aHead.xyz); vCol = vec4(c * fade * (kind < .5 || kind > 1.5 ? mix(1., T, .7) : T), aCol.a * fade);
}`;
const bitFS = FRAME + BEHIND + /* glsl */`
uniform sampler2D tNoise; flat in vec4 vEnds, vCol; flat in vec4 vR; flat in vec2 vI; in vec2 vP; out vec4 o;
void main() {
  vec2 d = vEnds.zw - vEnds.xy, q = vP - vEnds.xy; float t = clamp(dot(q, d) / max(dot(d, d), 1e-4), 0., 1.), kind = floor(vR.z), r = mix(vR.x, vR.y, t), x = length(q - d * t) / r, z = 1. / mix(vI.x, vI.y, t), gap = behind() - z;
  if (kind < .5) {      // hot metal or a round: white in the middle, colour round it, thinning out towards the tail
    float w = max(0., 1. - x * x / 25.), run = pow(1. - t, 1.15) + .04, core = exp(-x * x * 1.5), see = smoothstep(-.10, .02, gap); if (see <= 0. || w <= 0.) discard; vec3 c = vCol.rgb * (core + .05 * w * w / (.4 + x * x)) * run; float l = max(c.r, max(c.g, c.b)); o = vec4((c + core * core * l * run * vec3(.55, .5, .45)) * see, 0.);
  } else if (kind < 1.5) { x /= .25 + .75 * sqrt(sin(3.1416 * clamp(t, .03, .97))); float a = smoothstep(1.25, .55, x) * vCol.a * step(-.04, gap); if (a < .01) discard; o = vec4(vCol.rgb * a, a); }
  else if (kind < 2.5) { if (x > 1. || gap < -.05) discard; float e = 1. - x * x; o = vec4(vCol.rgb * (e * e * e * .35 + exp(-x * x * 14.) * e) * smoothstep(-.05, .25 + z * .01, gap), 0.); }
  else {      // a muzzle flash: a tongue along the barrel and ragged leaves of fire round it, another shape every time
    if (x > 1. || gap < -.06) discard; float sd = fract(vR.z), ca = cos(vR.w), sa = sin(vR.w); vec2 p = vec2(-(q.x * ca + q.y * sa), -q.x * sa + q.y * ca) / r; float an = atan(p.y, p.x), n = textureLod(tNoise, vec2(an * .159155 + sd * 7.3, sd * 3.1 + x * .06), 0.).r, n2 = texture(tNoise, p * .22 + sd * 5.).b;
    float leaf = min(pow(n, 2.6) * 1.4, .92), f = exp(-x * x * 26.) * 2.4 + max(0., leaf - x) * 1.6 * n2 + step(0., p.x) * exp(-pow(p.y / (.05 + p.x * .13), 2.)) * smoothstep(.95, .1, p.x + n2 * .35) * 1.1; f *= smoothstep(1., .5, x); o = vec4((vCol.rgb * f + max(vCol.r, vCol.b) * f * f * vec3(.35, .30, .26)) * smoothstep(-.06, .05, gap), 0.);
  }
}`;

// ---------------------------------------------------------------- puffs
// once: a lump of fractal cloud, then four looks at it, each with how much light reaches what one sees from right, left, above, below, the viewer and behind
const lumpFS = /* glsl */`
in vec2 vUV; uniform vec4 uZ; out vec4 o;      // uZ: slice, seed, billows
float h3(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); const vec2 e = vec2(0., 1.); return mix(mix(mix(h3(i), h3(i + e.yxx), f.x), mix(h3(i + e.xyx), h3(i + e.yyx), f.x), f.y), mix(mix(h3(i + e.xxy), h3(i + e.yxy), f.x), mix(h3(i + e.xyy), h3(i + e.yyy), f.x), f.y), f.z); }
void main() { vec3 p = vec3(vUV, uZ.x) * 2. - 1., q = p * 1.9 + uZ.y * vec3(17.1, 9.7, 23.3); float a = .5, n = 0., b = 0.; for (int i = 0; i < 5; i++) { float v = vn(q); n += a * v; b += a * (1. - abs(v * 2. - 1.)); q = q.zxy * 2.04 + 7.1; a *= .54; } float f = mix(n, b * .92, uZ.z), r = length(p * vec3(1., 1.08, 1.)); o = vec4(smoothstep(0., .34, .56 - r + (f - .5) * 1.25) * (.35 + 1.1 * n) * smoothstep(1., .80, r)); }`;
const lookFS = /* glsl */`
in vec2 vUV; uniform sampler3D tLump; uniform vec4 uTurn; layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
float den(vec3 p) { return textureLod(tLump, vec3(p.x * uTurn.x + p.z * uTurn.y, p.y * uTurn.z, p.z * uTurn.x - p.x * uTurn.y) * .5 + .5, 0.).r; }
void main() {
  vec2 s = vUV * 2.06 - 1.03; float T = 1., core = 0.; vec3 P = vec3(0.), N = vec3(0.); const float dt = 2. / 26., K = 6.5, st = .12;
  for (int i = 0; i < 26; i++) { vec3 p = vec3(s, 1. - (float(i) + .5) * dt); float d = den(p); if (d < .01) continue; float w = T * (1. - exp(-d * K * dt)); T -= w; vec3 a = vec3(0.), b = vec3(0.);
    for (int j = 0; j < 6; j++) { float t = (float(j) + .5) * st; a += vec3(den(p + vec3(t, 0., 0.)), den(p + vec3(0., t, 0.)), den(p + vec3(0., 0., t))); b += vec3(den(p - vec3(t, 0., 0.)), den(p - vec3(0., t, 0.)), den(p - vec3(0., 0., t))); }
    P += w * (.72 * exp(-a * st * K * .75) + .28 * exp(-a * st * K * .16)); N += w * (.72 * exp(-b * st * K * .75) + .28 * exp(-b * st * K * .16)); core += w * exp(-dot(p, p) * 2.4) * (.4 + d); }
  float A = 1. - T; if (A < .004) { o0 = vec4(1.); o1 = vec4(1., 1., 0., 0.); return; } P /= A; N /= A; o0 = vec4(P.x, N.x, P.y, N.y); o1 = vec4(P.z, N.z, A, core / A);
}`;
const puffVS = FRAME + TOOLS + AIR + LIGHT + AT + /* glsl */`
uniform float uFire;
layout(location = 0) in vec4 aPos; layout(location = 1) in vec4 aTurn; layout(location = 2) in vec4 aTint; layout(location = 3) in vec4 aFire; uniform sampler2D tAir;      // place, radius | turn, tile, thickness, heat | colour, softness where it meets things | colour of the flame, spare
flat out vec3 vAmb, vSun, vSunD, vFl, vFlD, vMist, vFire; flat out vec4 vK; out vec3 vUV2;
void main() {
  vec3 e = aPos.xyz - uCam.xyz; float d = length(e), w = dot(e, uRZ.xyz); vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vAmb = vSun = vSunD = vFl = vFlD = vMist = vFire = vec3(0.); vK = vec4(0.); vUV2 = vec3(0.); gl_Position = vec4(2., 2., 2., 1.); if (w < .06) return;
  vec3 f = e / d, X = normalize(cross(f, uRY.xyz)), Y = cross(X, f); float c = cos(aTurn.x), s = sin(aTurn.x); vec3 R = X * c + Y * s, U = Y * c - X * s, p = aPos.xyz + (R * k.x + U * k.y) * aPos.w; vec4 h = uVPn * vec4(p, 1.); gl_Position = vec4(h.xy, 0., h.w);
  float tile = floor(aTurn.y); vUV2 = vec3((vec2(mod(tile, 4.), floor(tile / 4.)) + (k * .5 + .5) * .97 + .015) * .25, w);
  vec3 amb, sun, from; airLight(aPos.xyz, amb, sun); vFl = flashAt(aPos.xyz, max(.24, aPos.w * .45), from) * aTint.rgb * .30; vFlD = vec3(dot(from, R), dot(from, U), -dot(from, f)); vSunD = vec3(dot(uSun.xyz, R), dot(uSun.xyz, U), -dot(uSun.xyz, f)); vAmb = amb * aTint.rgb * .62; vSun = sun * aTint.rgb * (.20 + .42 * pow(max(0., dot(uSun.xyz, f)), 3.));
  float T = through_(aPos.xyz); vec4 m = uVPn * vec4(aPos.xyz, 1.); vMist = textureLod(tAir, clamp(m.xy / m.w * .5 + .5, .02, .98) * uUV.xy, 0.).rgb * (1. - T); vFire = aFire.rgb * mix(1., T, .6) * uFire; vK = vec4(aTurn.z * smoothstep(.12, .12 + min(1.4, aPos.w * 2.2), d), aTurn.w, max(.05, aPos.w * aTint.w), T);
}`;
const puffFS = FRAME + /* glsl */`
uniform sampler2D tA, tB, tLin; flat in vec3 vAmb, vSun, vSunD, vFl, vFlD, vMist, vFire; flat in vec4 vK; in vec3 vUV2; out vec4 o;
void main() {
  vec4 b = texture(tB, vUV2.xy); if (b.z < .006) discard; float z = texelFetch(tLin, ivec2(gl_FragCoord.xy), 0).r, near = clamp((z - vUV2.z) / vK.z + .35, 0., 1.); if (near <= 0.) discard; vec4 a = texture(tA, vUV2.xy); vec3 P = vec3(a.x, a.z, b.x), N = vec3(a.y, a.w, b.y);
  float al = (1. - pow(1. - min(b.z, .996), vK.x)) * near; vec3 up = vec3(.30, .40, .30);      // thinner smoke lets the same share through at every depth: so it dissolves, instead of fading like a picture
  #define SIX(l) dot(l * l, mix(N, P, step(0., l)))
  vec3 c = vAmb * (dot(P + N, up * .24) + .72 * P.y * P.y + .06) + vSun * SIX(vSunD) + vFl * (SIX(vFlD) + .12); c = c * vK.w + vMist;
  float h = vK.y * (.12 + 1.30 * b.w) * smoothstep(.0, .55, b.z + b.w * .5), h2 = h * h; vec3 fire = vFire * h2 * h * near + vec3(1., .85, .7) * max(vFire.r, vFire.b) * h2 * h2 * h2 * .5 * near;
  o = vec4(c * al + fire * vK.w, al);
}`;
const layFS = FRAME + BEHIND + /* glsl */`
uniform sampler2D tSmoke, tLin; out vec4 o;      // half size to full, without smoke creeping over the edges of what stands in front of it
void main() { float z = behind(), w = 0.; vec2 f = gl_FragCoord.xy * .5 - .5; ivec2 b = ivec2(floor(f)), hi = ivec2(uRes.xy * .5) - 1; f = fract(f); vec4 s = vec4(0.); for (int i = 0; i < 4; i++) { ivec2 k = ivec2(i & 1, i >> 1), q = clamp(b + k, ivec2(0), hi); float e = (k.x == 1 ? f.x : 1. - f.x) * (k.y == 1 ? f.y : 1. - f.y) / (.03 + abs(texelFetch(tLin, q, 0).r - z) / z); s += texelFetch(tSmoke, q, 0) * e; w += e; } o = s / max(w, 1e-5); if (o.a < .002 && o.r + o.b < .004) discard; }`;

export class Sparks {
  constructor(g, quality) {
    this.g = g; const gl = this.gl = g.gl, f = FULL_VS; this.p = { bit: g.program('bits', bitVS, bitFS), puff: g.program('puffs', puffVS, puffFS), lay: g.program('lay smoke', f, layFS), lump: g.program('smoke lump', f, lumpFS), look: g.program('smoke looks', f, lookFS) };
    const M = POOL.high; this.bits = new Float32Array(M.bits * BF); this.puffs = new Float32Array(M.puffs * PF); this.nBits = this.nPuffs = 0; this.drawn = 0; this.setQuality(quality);
    const make = (bytes, stride, n) => { const b = gl.createBuffer(), v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.DYNAMIC_DRAW); for (let i = 0; i < n; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, stride, i * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); return { b, v, bytes }; };
    this.bv = make(this.bits.byteLength, BF * 4, 3); this.pv = make(this.puffs.byteLength, PF * 4, 4);
  }
  setQuality(q) { this.maxBits = POOL[q].bits; this.maxPuffs = POOL[q].puffs; }

  // once, while loading: sixteen looks at four lumps of smoke
  bake(small) {
    const { g, gl, p } = this, N = small ? 40 : 64, S = small ? 64 : 128, lump = g.texture(N, N, 'r8', { depth: N }), fb = gl.createFramebuffer(); this.A = g.texture(S * 4, S * 4, 'rgba8', { levels: 5 }); this.B = g.texture(S * 4, S * 4, 'rgba8', { levels: 5 }); const to = g.target([this.A, this.B]); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); gl.colorMask(true, true, true, true);
    for (let k = 0; k < 4; k++) {
      g.use(p.lump); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, N, N); for (let z = 0; z < N; z++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, lump.id, 0, z); g.f4('uZ', (z + 0.5) / N, k + 1, [1, 0.75, 0.25, 0][k], 0); g.full(); }
      g.use(p.look); g.tex('tLump', lump); gl.bindFramebuffer(gl.FRAMEBUFFER, to.id); for (let v = 0; v < 4; v++) { gl.viewport(v * S, k * S, S, S); const a = v * Math.PI / 2 + 0.4; g.f4('uTurn', Math.cos(a), Math.sin(a), v & 1 ? -1 : 1, 0); g.full(); gl.flush(); }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); g.drop(to, lump); for (const t of [this.A, this.B]) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.id); gl.generateMipmap(gl.TEXTURE_2D); }
  }

  // ---- filled anew every picture by js/fight/fx.js
  clear() { this.nBits = this.nPuffs = 0; }
  bit(hx, hy, hz, r, tx, ty, tz, kind, cr, cg, cb, a) { if (this.nBits >= this.maxBits) return; const D = this.bits; let o = this.nBits++ * BF; D[o++] = hx; D[o++] = hy; D[o++] = hz; D[o++] = r; D[o++] = tx; D[o++] = ty; D[o++] = tz; D[o++] = kind; D[o++] = cr; D[o++] = cg; D[o++] = cb; D[o] = a; }
  // give them from far to near: they are laid over each other in the order they come. thick: 1 is as baked, less is thinner. heat 0..1: how much of it is flame
  puff(x, y, z, r, turn, tile, thick, heat, cr, cg, cb, soft, fr, fg, fb) { if (this.nPuffs >= this.maxPuffs) return; const D = this.puffs; let o = this.nPuffs++ * PF; D[o++] = x; D[o++] = y; D[o++] = z; D[o++] = r; D[o++] = turn; D[o++] = tile; D[o++] = thick; D[o++] = heat; D[o++] = cr; D[o++] = cg; D[o++] = cb; D[o++] = soft; D[o++] = fr; D[o++] = fg; D[o++] = fb; D[o] = 0; }

  // S: the stage, right after its motion blur. air: this frame's mist
  draw(S, T, B, air) {
    const { g, gl, p } = this, w = S.rw, h = S.rh, C = S.camera, a = 1 / C.near, b = 1 / Math.max(C.far, 600); this.drawn = 0; if (!this.nBits && !this.nPuffs) return; gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (this.nPuffs) {
      const D = this.puffs; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (let i = 0; i < this.nPuffs; i++) { const o = i * PF, r = flashBox(S, D[o], D[o + 1], D[o + 2], D[o + 3] * 1.42); if (!r) continue; if (r[0] < x0) x0 = r[0]; if (r[1] < y0) y0 = r[1]; if (r[0] + r[2] > x1) x1 = r[0] + r[2]; if (r[1] + r[3] > y1) y1 = r[1] + r[3]; }
      if (x1 > x0 && y1 > y0) {
        x0 >>= 1; y0 >>= 1; x1 = x1 + 1 >> 1; y1 = y1 + 1 >> 1; g.bind(B.smear, w / 2, h / 2); gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.max(0, x0 - 1), Math.max(0, y0 - 1), x1 - x0 + 2, y1 - y0 + 2); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.scissor(x0, y0, x1 - x0, y1 - y0);      // one more all round: the way up to full size looks at neighbours
       
        g.use(p.puff); g.f1('uFire', S.fire); S.sun.bindLight(S.assets.env); g.tex('tAir', air); g.tex('tA', this.A); g.tex('tB', this.B); g.tex('tLin', T.lin); this.send(this.pv, D, this.nPuffs * PF); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.nPuffs);
        g.bind(B.blur, w, h); gl.scissor(x0 * 2, y0 * 2, (x1 - x0) * 2, (y1 - y0) * 2); g.use(p.lay); g.f4('uNear', a, b, 0, 0); g.tex('tDepth', T.depth); g.tex('tLin', T.lin); g.tex('tSmoke', T.smear); g.full(); gl.disable(gl.SCISSOR_TEST);
      }
    }
    if (this.nBits) { g.bind(B.blur, w, h); g.use(p.bit); g.f1('uFire', S.fire); S.sun.bindLight(S.assets.env); g.f4('uNear', a, b, 0, 0); g.tex('tDepth', T.depth); g.tex('tNoise', S.assets.noise); this.send(this.bv, this.bits, this.nBits * BF); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.nBits); }
    gl.bindVertexArray(null); gl.disable(gl.BLEND);
  }
  send(v, data, n) { const gl = this.gl; gl.bindVertexArray(v.v); gl.bindBuffer(gl.ARRAY_BUFFER, v.b); gl.bufferData(gl.ARRAY_BUFFER, v.bytes, gl.DYNAMIC_DRAW); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n); }
}
