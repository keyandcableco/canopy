// Canopy — js/render/light.js: the sun map (drawn once, the forest stands still), the volume that says where the sun gets in, and the pass that lights every pixel once:
// bark, ground, leaves, the stream and the sky behind it all, with the mist laid over.
import { FRAME, FULL_VS, TOOLS, AIR, LIGHT, WIDE } from './glsl.js';

export class SunMap {
  constructor(g, sun, size) { this.g = g; const gl = g.gl; this.size = Math.min(size, gl.getParameter(gl.MAX_TEXTURE_SIZE)); this.kx = sun[0] / sun[1]; this.kz = sun[2] / sun[1];
    this.tex = g.texture(this.size, this.size, 'd16'); this.fb = g.target([], this.tex);
    // the same texture read two ways: compared (soft shadow edges for free) and plain (how far up is the thing in the way)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.plain = gl.createSampler(); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.samplerParameteri(this.plain, k, v);
    this.pSunny = this.sunnyProgram();
  }
  sunnyProgram() { return this.g.program('sunny', FULL_VS, FRAME + TOOLS + /* glsl */`in vec2 vUV; uniform sampler2DShadow tSun; uniform float uZ; uniform vec4 uCells; out vec4 o;
      void main() { float s = 0.; for (int i = 0; i < 40; i++) { vec3 r = fract(vec3(.8191725, .6710436, .5497005) * float(i + 1) + ign(gl_FragCoord.xy + uZ * 57.)) - .5; vec3 p = uVolO.xyz + (vec3(vUV, uZ) + r * 1.2 / uCells.xyz) / uVolS.xyz; vec3 q = vec3((p.xz - uMapY.zw * p.y) * uMap.xy + uMap.zw, 1. - (p.y - uMapY.x) * uMapY.y); s += q.z <= 0. ? 1. : texture(tSun, q); } o = vec4(s / 40.); }`); }
  drop() { const { g } = this; g.gl.deleteProgram(this.pSunny.p); g.programs = g.programs.filter(P => P !== this.pSunny); g.gl.deleteSampler(this.plain); g.drop(this.fb, this.tex, this.sky, this.sunny); }
  fit(half, y0, y1) { const { kx, kz } = this, lo = [Math.min(-kx * y0, -kx * y1) - half, Math.min(-kz * y0, -kz * y1) - half], hi = [Math.max(-kx * y0, -kx * y1) + half, Math.max(-kz * y0, -kz * y1) + half], sx = 1 / (hi[0] - lo[0]), sz = 1 / (hi[1] - lo[1]); this.map = [sx, sz, -lo[0] * sx, -lo[1] * sz]; this.mapY = [y0, 1 / (y1 - y0), kx, kz]; }
  // sky: the openness volume from the jungle, copied to the card; sunny: the same box, how much sun each part of the air gets
  volumes(S) {
    const { g } = this, gl = g.gl, [nx, ny, nz] = S.n; g.drop(this.sky, this.sunny); this.sky = g.texture(nx, ny, 'r8', { depth: nz }); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, nx, ny, nz, gl.RED, gl.UNSIGNED_BYTE, S.v); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    this.volO = S.o.map(o => o - S.step / 2); this.volS = S.n.map(n => 1 / (n * S.step)); const sc = Math.max(1, Math.round(2 / S.step)), m = [nx, ny, nz].map(n => Math.max(4, Math.ceil(n / sc))); this.m = m; this.sunny = g.texture(m[0], m[1], 'r8', { depth: m[2], levels: 4 });
  }
  drawVolume() { const { g, m } = this, gl = g.gl, fb = gl.createFramebuffer(); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); g.use(this.pSunny); g.tex('tSun', this.tex); g.f4('uCells', ...m, 1); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, m[0], m[1]); for (let z = 0; z < m[2]; z++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.sunny.id, 0, z); g.f1('uZ', (z + .5) / m[2]); g.full(); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, this.sunny.id); gl.generateMipmap(gl.TEXTURE_3D); }
  bindLight(env) { const g = this.g; g.tex('tSun', this.tex); g.tex('tSunZ', this.tex, this.plain); g.tex('tSky', this.sky); g.tex('tSunny', this.sunny); g.tex('tEnv', env); }
}

export const SKY = /* glsl */`
vec3 skyColour(vec3 d) {      // a bright hazy morning: white towards the sun, soft blue away from it, thin torn cloud
  float up = max(d.y, 0.), s = max(dot(d, uSun.xyz), 0.); vec3 c = mix(vec3(1.02, 1.0, .94), vec3(.62, .76, .92), pow(up, .7)) * 3.2; vec2 q = d.xz / (up + .22); float cl = texture(tNoise, q * .045 + uCam.w * .0004).r * .65 + texture(tNoise, q * .13 + .3).g * .35;
  c = mix(c, vec3(1.02, 1., .96) * 4.2, smoothstep(.42, .75, cl) * .8); c += vec3(1., .86, .62) * (pow(s, 6.) * 1.1 + pow(s, 48.) * 3. + pow(s, 900.) * 60.);
  // winter: more and whiter cloud with a clear cold blue in its holes, a pale sun. (By the sky's brightness only: its light is blue then, the clouds are not)
  if (WINTER > 0.) { vec3 w = mix(vec3(1., 1.01, 1.03) * 3.3, vec3(.40, .60, 1.) * 2.5, pow(up, .6)); w = mix(w, vec3(1., 1., 1.01) * 4.4, smoothstep(.30, .62, cl) * .92) + vec3(1., .95, .86) * (pow(s, 6.) * 1.3 + pow(s, 48.) * 3. + pow(s, 900.) * 50.); return mix(c * uSkyE.rgb, w * uSkyE.g, WINTER); }
  return c * uSkyE.rgb;
}
#ifdef HIGH
float cl(vec2 q) { return texture(tNoise, q).r * .46 + texture(tNoise, q * 2. + .17).g * .26 + texture(tNoise, q * 5. + .4).b * .17 + texture(tNoise, q * 11.).a * .11; }
float cloudShade(vec2 x) { return mix(mix(.16, 1., smoothstep(.40, .56, cl((x + uFar.xy) * 3. / 8192. + vec2(.02, .33)))), .6, uWeather.y); }
// the open sky: clouds with a lit and a shaded side, at night the stars
vec3 wideSky(vec3 d) {
  float up = max(d.y, 0.), s = max(dot(d, uSun.xyz), 0.), dry = 1. - uWeather.y; vec3 low = horizon(d) / uSkyE.rgb, w = mix(vec3(1.), sunTint(), .7), c = mix(low, mix(vec3(.42, .66, 1.05), vec3(.62, .68, .74), uWeather.y), pow(up, .55) * .95);
  vec2 q = d.xz / (up + .10) * .055 + uCam.w * .0002; float a = cl(q), b = cl(q + uSun.xz * .012), k = smoothstep(mix(.47, .22, uWeather.y), mix(.66, .5, uWeather.y), a); vec3 cloud = mix(mix(vec3(1.02, 1.08, 1.16), vec3(.50, .54, .58), uWeather.y), mix(vec3(1.95, 1.90, 1.78) * w, vec3(.86, .90, .94), uWeather.y), clamp(.55 + (a - b) * 5., 0., 1.));
  float night = uWeather.x; cloud *= mix(1., .5, night); if (night > .01) { vec3 g = d * 210., i = floor(g), f = g - i - .5; float h = fract(sin(dot(i, vec3(12.99, 78.23, 37.72))) * 43758.55); c += night * step(.992, h) * smoothstep(.30, .05, length(f)) * (4. + 30. * fract(h * 917.)) * vec3(.9, .95, 1.1) * smoothstep(.02, .3, up); }
  c = mix(c, cloud, k * mix(.85, .97, uWeather.y) * smoothstep(.015, .14, up)); c += w * dry * (1. - .7 * k) * (pow(s, 6.) * .7 + pow(s, 48.) * 2.) * mix(1., .25, night); c += w * dry * smoothstep(.99988, .99994, s) * mix(60., 46., night) * (1. - .8 * k); return c * uSkyE.rgb;
}
#endif`;

export const lightFS = FRAME + TOOLS + AIR + LIGHT + WIDE + /* glsl */`
in vec2 vUV; uniform sampler2D tAlb, tNrm, tDepth, tAO, tAir, tPrev, tNoise; out vec4 o;
${SKY}
#ifdef HIGH
// a crown far off (far.js): the terms of lit(), but how much sun and sky it gets is handed in
vec3 farLit(vec3 p, vec3 n, vec3 v, vec3 alb, float ao, float vis, float d, float tr) {      // (tr: leaves let light through, a crown under snow does not)
  vis *= mix(1., cloudShade(p.xz), smoothstep(160., 700., d)); float nl = dot(n, uSun.xyz); vec3 thru = pow(alb, vec3(.72)) * mix(vec3(1.05, 1., .32), vec3(.90, .97, 1.04), WINTER) * (tr > .5 ? .67 : tr); Sky s; s.open = mix(.35, 1., ao); s.dir = vec3(0., 1., 0.); s.bounce = uSunE.rgb * mix(vec3(.105, .088, .034), vec3(.25, .28, .33), WINTER) * vis;
  return uSunE.rgb * vis * (alb * max(nl, 0.) * .77 + thru * (max(-nl, 0.) * .9 + .10)) + ambient(s, n, ao) * alb * .8 + ambient(s, -n, ao) * thru * .55 + uSkyE.rgb * .018 * ao;
}
#endif
vec3 air(vec2 uv, float z) {      // the marched mist, read with regard to depth
  vec2 s = uRes.xy * .25, f = uv * s - .5, b = floor(f); f -= b; vec4 c = vec4(0.); float w = 0.;
  for (int i = 0; i < 4; i++) { ivec2 k = ivec2(i & 1, i >> 1); vec4 a = texelFetch(tAir, clamp(ivec2(b) + k, ivec2(0), ivec2(s) - 1), 0); float q = (k.x == 1 ? f.x : 1. - f.x) * (k.y == 1 ? f.y : 1. - f.y) / (.02 + abs(a.a - z) / (z + 1.)); c += a * q; w += q; } return c.rgb / w;
}
vec3 surface(ivec2 px, vec3 p, vec2 uv, float jit) {
  vec4 a = texelFetch(tAlb, px, 0), m = texelFetch(tNrm, px, 0); vec3 v = uCam.xyz - p; float d = length(v);
#ifdef HIGH
  if (m.z < .11) return farLit(p, octD(m.xy), v / d, a.rgb * a.rgb, a.a, m.z * 10., d, m.a);
#endif
  int taps = uMisc.w < .5 ? 3 : d < 14. ? 9 : d < 40. ? 6 : 3;
  float ao = a.a * textureLod(tAO, uv * uUV.xy, 0.).r; return lit(p, octD(m.xy), v / d, a.rgb * a.rgb, ao, m.z, m.a, 0., jit, taps);
}
vec3 ripple(vec2 x, float t) {
  vec2 a = texture(tNoise, x * per(.21) + vec2(.03, .05) * t).rg + texture(tNoise, x * per(.47) - vec2(.06, .02) * t).gb * .6 + texture(tNoise, x * per(1.3) + vec2(.05, -.09) * t).ba * .3 + texture(tNoise, x * per(4.1) + vec2(-.13, .11) * t).rb * .14 - 1.02; return normalize(vec3(a.x, 7., a.y));
}
// the trunks and leaves above, mirrored from what the last frame saw. a: how much of it was found
vec4 mirror(vec3 w, vec3 r, float jit) {
  float t = .3 + jit * .4, hit = 0.; vec3 seen = vec3(0.);
  for (int i = 0; i < 18; i++) { vec3 s = w + r * t; vec4 h = uVPn * vec4(s, 1.); if (h.w < .1) break; vec2 u = h.xy / h.w * .5 + .5; if (u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) break; vec3 g = worldAt(u, textureLod(tDepth, u * uUV.xy, 0.).r); float dg = distance(g, uCam.xyz), ds = distance(s, uCam.xyz); if (ds > dg && ds - dg < .5 + t * .35 && g.y > w.y) { vec4 b = uPrevVP * vec4(g, 1.); vec2 ub = b.xy / b.w * .5 + .5; seen = textureLod(tPrev, clamp(ub, .002, .998) * uOld.xy, 0.).rgb; vec2 e = smoothstep(vec2(0.), vec2(.08), u) * smoothstep(vec2(0.), vec2(.08), 1. - u); hit = e.x * e.y; break; } t *= 1.27; t += .1; }
  return vec4(min(seen, vec3(30.)), hit);
}
// winter: the stream is ice. Dark and clear where the wind keeps it swept, the bed dimly through it and white cracks in it; frosted and snowed over in long patches and all along the banks
vec3 ice(vec3 w, vec3 p, vec2 uv, float jit) {
  vec3 v = normalize(uCam.xyz - w), q = fold(w); float deep = w.y - p.y, dist = distance(w, uCam.xyz); vec2 x = w.xz; float px = log2(dist * uMisc.y * uRes.w * 512. / max(v.y, .12));      // (the noise's level by hand, here and below: a look that leaves the level to the card is worked out for every pixel of the picture, ice or not)
  // The noise is a tile of few cells that comes round again: laid fine over flat ice and seen low, its lattice was corduroy across the river. So every look fades to grey before a pixel is as wide as its cells,
  // the grain is two looks of unlike size, and where the wind swept is said by two slow ones, so that no patch has a twin 23 m on
  vec4 a = mix(vec4(.5), textureLod(tNoise, x * per(.043), px - 4.5), smoothstep(4.5, 2.5, px - 4.5)), b = mix(vec4(.5), textureLod(tNoise, x * per(.31) + .37, px - 1.7), smoothstep(4., 2., px - 1.7));
  vec4 e = .5 + (textureLod(tNoise, x * per(2.3), px + 1.2) + textureLod(tNoise, x.yx * per(1.37) + .21, px + .45) - 1.) * .7 * smoothstep(3.6, 1.6, px + 1.2); float slow = textureLod(tNoise, x.yx * per(.0117) + .61, max(px - 6.4, 0.)).g;
  // snow lies on nearly all of it; a few patches are swept, with soft edges, and a dusting stays on those too
  float frost = mix(.05, 1., smoothstep(.36, .56, a.r * .46 + slow * .30 + b.g * .16 + e.b * .08 + smoothstep(.50, .0, deep) * .55 + smoothstep(.16, .05, deep))), thin = smoothstep(34., 5., dist) * (1. - frost);
  // cracks run straight a long way, bend a little and stop: lines across the stream in two directions, each drawn only where a slow noise lets it
  float k1 = abs(fract(dot(x, vec2(.83, .56)) * .23 + a.b * 1.1) - .5), k2 = abs(fract(dot(x, vec2(-.42, .91)) * .31 + a.a * .9) - .5), wide = .0010 + exp2(px) * .0005;
  float crack = (smoothstep(wide, 0., k1) * smoothstep(.44, .52, b.b) + .7 * smoothstep(wide, 0., k2) * smoothstep(.50, .58, b.a)) * thin, bub = smoothstep(.72, .9, e.g * .6 + b.b * .5) * thin * .35;
  vec3 n = normalize(vec3((b.r - .5) * .05 + (e.r - .5) * mix(.035, .22, frost), 1., (b.g - .5) * .05 + (e.a - .5) * mix(.035, .22, frost))), under = surface(ivec2(gl_FragCoord.xy), p, uv, jit), tint = exp(-deep / max(v.y, .3) * vec3(2.6, 1.5, 1.2));
  vec3 alb = mix(vec3(.016, .026, .030) + vec3(.55, .62, .66) * min(1., crack + bub), vec3(.84, .87, .91) * (.96 + .14 * (e.g - .5) + .08 * (b.b - .5)), frost); float rough = mix(.13 + .5 * min(1., crack + bub), .82, frost);
  vec3 c = lit(w, n, v, alb, 1., rough, frost * .34, 0., jit, dist < 14. ? 9 : 6) + under * tint * (1. - frost) * .6; float F = .03 + .97 * pow(1. - max(dot(n, v), 0.), 5.);
  if (frost < .9) { vec3 r = reflect(-v, n); r.y = abs(r.y) + .01; vec4 m = mirror(w, r, jit); c = mix(c, m.rgb, m.a * F * (1. - frost) * .8); }
  return mix(under, c, smoothstep(0., .10, deep + (b.a - .5) * .08));      // the bank's snow runs out onto it
}
vec3 water(vec3 w, vec3 p, vec2 uv, float jit) {
  vec3 v = normalize(uCam.xyz - w), n = ripple(w.xz, uCam.w); float deep = w.y - p.y, dist = distance(w, uCam.xyz); n = normalize(mix(vec3(0., 1., 0.), n, 1. / (1. + dist * .04)));
  vec2 off = n.xz * min(deep, .5) * .35 / (dist * .5 + .5), u2 = clamp(uv + off, .002, .998); ivec2 px = ivec2(u2 * uRes.xy); vec3 p2 = worldAt(u2, texelFetch(tDepth, px, 0).r); if (p2.y > w.y) { p2 = p; px = ivec2(gl_FragCoord.xy); u2 = uv; }
  float len = distance(w, p2); vec3 under = surface(px, p2, u2, jit), tint = exp(-len * vec3(1.5, 1.9, 3.2)); vec3 c = under * tint + vec3(.030, .032, .014) * uSkyE.g * skyOpen(fold(w) + vec3(0., 1.5, 0.)) * (1. - tint);
  vec3 r = reflect(-v, n); r.y = abs(r.y) + .01; vec3 q = fold(w); float open = skyOpen(q + r * 4.); vec3 ref = envAt(r, .12) * uSkyE.rgb * (open * .9 + .05);
  vec4 m = mirror(w, r, jit); ref = mix(ref, m.rgb, m.a);
  float F = .02 + .98 * pow(1. - max(dot(n, v), 0.), 5.); float edge = smoothstep(0., .16, deep + (texture(tNoise, w.xz * per(.9)).r - .55) * .16);      // no straight shoreline where the ground's triangles dip under
  c = mix(c, ref, F * edge); vec3 h = normalize(uSun.xyz + v); float nh = max(dot(n, h), 0.); c += uSunE.rgb * sunAt(q + vec3(0., .05, 0.), vec3(0., 1., 0.), jit, 4) * min(ggx(nh, .014), 300.) * .02 * (F * 5. + .06) * edge; return c;
}
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy); float z = texelFetch(tDepth, px, 0).r, jit = ignT(gl_FragCoord.xy); vec3 p = worldAt(vUV, z), eye = uCam.xyz, c;
#ifdef SNOWLINE
  gCold = gFrost = uWeather.z; if (z < 1.) { FROST(p, textureLod(tNoise, p.xz * PATCH, 1.).r) }      // the sky is as cold as the eye, the land as cold as it is where it lies
#define ICY gCold
#else
#define ICY WINTER
#endif
#ifdef HIGH
  if (z >= 1.) {      // the sky; and below the horizon, where between two crowns nothing was drawn: the dim floor of the forest
    vec3 d = normalize(p - eye); if (d.y < 0. && eye.y > 24.) { vec3 q = eye + d * min(6000., eye.y / max(-d.y, .001)); float T = exp(-airDepth(eye, q)) * uFar.z; o = vec4(min(mix(air(vUV, 8000.), uSkyE.rgb * vec3(.030, .040, .022), T), vec3(200.)), 1.); return; }
    float T = exp(-airDepth(eye, eye + d * mix(400., min(8000., 900. / max(d.y, .01)), uFar.z))) * mix(smoothstep(-.02, .06, d.y), 1., uFar.z); c = mix(skyColour(d), wideSky(d), uFar.z);      // at uFar.z 0 to the last digit what it is without HIGH
    o = vec4(min(c * T + air(vUV, 8000.) * (1. - T), vec3(200.)), 1.); return; }
#endif
  if (z >= 1.) { vec3 d = normalize(p - eye); float T = exp(-airDepth(eye, eye + d * 400.)); vec3 a = air(vUV, 400.); c = skyColour(d) * T * smoothstep(-.02, .06, d.y) + a * (1. - T * smoothstep(-.02, .06, d.y)); o = vec4(c, 1.); return; }
  if (p.y < uUV.z && eye.y > uUV.z) { vec3 w = mix(eye, p, (eye.y - uUV.z) / (eye.y - p.y)); if (ICY > .5) c = ice(w, p, vUV, jit); else { c = water(w, p, vUV, jit);
#ifdef SNOWLINE
      // just before the river freezes over, ice grows out from its banks: over the shallows first, with a ragged edge
      if (gCold > .35) { float rim = smoothstep(.35, .5, gCold), on = smoothstep(.04, -.04, w.y - p.y + (textureLod(tNoise, w.xz * per(.23), 0.).g - .5) * .3 - rim * rim * 2.6); if (on > 0.) c = mix(c, ice(w, p, vUV, jit), on); }
#endif
    } p = w; } else c = surface(px, p, vUV, jit);
  c = mist(c, p, air(vUV, distance(p, eye)));
#ifdef HIGH
  if (uFar.z < .3 && texelFetch(tNrm, px, 0).z < .11) { vec3 d = normalize(p - eye); float T = exp(-airDepth(eye, eye + d * 400.)) * smoothstep(-.02, .06, d.y); c = mix(skyColour(d) * T + air(vUV, 8000.) * (1. - T), c, uFar.z / .3); }      // the far forest comes out of the mist that was there
#endif
  o = vec4(min(c, vec3(200.)), 1.);
}`;

// ---- guests: what the fly part adds to stage.scene. The same light and mist, drawn forward by three.js.
// `o.glsl` of stage.material() goes in at the marks: more attributes, how they bend the shape and what to hand on (vertex), and a last word on colour, roughness, metal, normal and glow (fragment).
export const guestVS = FRAME + /* glsl */`
out vec3 vP, vN; out vec2 vUV2; out vec3 vCol;
//@head
void main() {
  vec4 p = vec4(position, 1.); vec3 n = normal; vCol = vec3(1.);
  #ifdef USE_INSTANCING
    p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
  #endif
  #ifdef USE_INSTANCING_COLOR
    vCol *= instanceColor;
  #endif
  #ifdef USE_COLOR
    vCol *= color.rgb;
  #endif
  //@shape
  p = modelMatrix * p; vP = p.xyz; vN = normalize(transpose(inverse(mat3(modelMatrix))) * n); vUV2 = uv;
  //@body
  gl_Position = uVP * p;
}`;
export const guestFS = `precision highp sampler3D; precision highp sampler2DShadow;\n` + FRAME + TOOLS + AIR + LIGHT + /* glsl */`
in vec3 vP, vN; in vec2 vUV2; in vec3 vCol; uniform vec3 uColour, uGlow; uniform vec4 uPBR; uniform sampler2D tMap, tNormal, tRough, tGlow, tAir; layout(location = 0) out vec4 o;
//@head
void main() {
  vec4 a = vec4(uColour * vCol, uPBR.z); float r = uPBR.x, m = uPBR.y; vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.), v = uCam.xyz - vP; float d = length(v); vec3 g = uGlow;
  #ifdef HAS_MAP
    vec4 t = texture(tMap, vUV2); a *= t;
  #endif
  #ifdef CUT
    if (a.a < CUT) discard;
  #endif
  #ifdef HAS_ROUGH
    vec4 q = texture(tRough, vUV2); r *= q.g; m *= q.b;
  #endif
  #ifdef HAS_NORMAL
    vec3 dp = dFdx(vP), dq = dFdy(vP); vec2 du = dFdx(vUV2), dv = dFdy(vUV2); vec3 u = cross(dq, n), w = cross(n, dp), T = u * du.x + w * dv.x, B = u * du.y + w * dv.y; float k = inversesqrt(max(dot(T, T), dot(B, B))); vec3 b = texture(tNormal, vUV2).xyz * 2. - 1.; n = normalize(mat3(T * k, B * k, n) * b);
  #endif
  #ifdef HAS_GLOW
    g *= texture(tGlow, vUV2).rgb;
  #endif
  //@body
  r = clamp(r, .05, 1.); vec3 c = lit(vP, n, v / d, a.rgb, 1., r, 0., m, ignT(gl_FragCoord.xy), 4) + g; if (uVolS.w > .5) c += flashes(vP, n, v / d, a.rgb, r, m); vec2 uv = gl_FragCoord.xy * uRes.zw;
  float T0 = through_(vP); vec3 src = textureLod(tAir, uv * uUV.xy, 0.).rgb;
  #ifdef SEE_THROUGH
    o = vec4(mix(src, c, T0), a.a);
  #else
    o = vec4(mix(src, c, T0), STILL);
  #endif
}`;
