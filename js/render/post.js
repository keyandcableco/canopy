// Canopy — js/render/post.js: from light to video. Smooth over time (TAA), smear by the camera's own movement, glow, let the exposure drift like a small camera's, then the
// lens, the film curve and the faults of an FPV camera: barrel, colour fringe, soft colour, sharpening halos, noise, and the picture breaking up in a crash.
import { FRAME, TOOLS } from './glsl.js';

export const taaFS = FRAME + TOOLS + /* glsl */`
in vec2 vUV; uniform sampler2D tCol, tDepth, tOld; uniform vec4 uJit; uniform mat4 uMove; out vec4 o;      // uJit: jitter in pixels, 1 = start afresh
vec3 Y(vec3 c) { return vec3(dot(c, vec3(.25, .5, .25)), dot(c, vec3(.5, 0., -.5)), dot(c, vec3(-.25, .5, -.25))); }
vec3 R(vec3 c) { return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
vec3 sq(vec3 c) { return c / (1. + lum(c)); } vec3 un(vec3 c) { return c / max(1. - lum(c), .004); }
vec3 old(vec2 u) {      // Catmull-Rom in five reads: keeps the past sharp however often it is moved
  vec2 T = uOld.xy / uOld.zw, x = u * uOld.zw, c = floor(x - .5) + .5, f = x - c, a = f * (-.5 + f * (1. - .5 * f)), b = 1. + f * f * (-2.5 + 1.5 * f), d = f * (.5 + f * (2. - 1.5 * f)), e = f * f * (-.5 + .5 * f), m = b + d; vec2 p0 = (c - 1.) * T, p1 = (c + d / m) * T, p2 = (c + 2.) * T;
  vec3 s = textureLod(tOld, vec2(p1.x, p0.y), 0.).rgb * m.x * a.y + textureLod(tOld, vec2(p0.x, p1.y), 0.).rgb * a.x * m.y + textureLod(tOld, p1, 0.).rgb * m.x * m.y + textureLod(tOld, vec2(p2.x, p1.y), 0.).rgb * e.x * m.y + textureLod(tOld, vec2(p1.x, p2.y), 0.).rgb * m.x * e.y; return max(s / (m.x * a.y + a.x * m.y + m.x * m.y + e.x * m.y + m.x * e.y), 0.);
}
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy), hi = ivec2(uRes.xy) - 1; vec3 s = vec3(0.), m1 = vec3(0.), m2 = vec3(0.); float w = 0., z = 1.; ivec2 zp = px; vec4 me = texelFetch(tCol, px, 0);
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { ivec2 q = clamp(px + ivec2(x, y), ivec2(0), hi); vec3 c = Y(sq(texelFetch(tCol, q, 0).rgb)); vec2 d = vec2(x, y) - uJit.xy; float k = exp(-2.1 * dot(d, d)); s += c * k; w += k; m1 += c; m2 += c * c; if ((x + y & 1) == 0) { float t = texelFetch(tDepth, q, 0).r; if (t < z) { z = t; zp = q; } } }
  s /= w; m1 /= 9.; vec3 sd = sqrt(max(m2 / 9. - m1 * m1, 0.)); vec2 u = vUV, vel = vec2(0.); vec3 p = worldAt((vec2(zp) + .5) * uRes.zw, z); float own = texelFetch(tCol, zp, 0).a; if (own > .5) { vec4 a = uVPn * vec4(p, 1.), b = uPrevVP * (own < .95 ? uMove * vec4(p, 1.) : vec4(p, 1.));      // alpha: 0 rides with the camera, 1 stands in the world, between them the rival, which moves by uMove
    vel = (a.xy / a.w - b.xy / b.w) * .5; u -= vel; }
  if (uJit.z > .5 || u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) { o = vec4(un(R(s)), me.a); return; }
  vec3 h = Y(sq(old(u))), g = sd * 1.15 + .0006, d = h - m1, k = abs(d) / g; float far = max(k.x, max(k.y, k.z)); if (far > 1.) h = m1 + d / far;
  float v = length(vel * uRes.xy), a = mix(.065, .14, min(v / 24., 1.)); a = mix(a, a * .55, min(1., sd.x / (m1.x + .02) * .6) * (1. - min(v, 1.)));      // where detail is finer than pixels, look longer
  o = vec4(un(R(mix(h, s, a))), me.a);
}`;

// smear along the camera's own movement. Long smears are worked out at half size (nobody can see detail in them), short ones at full size, then laid together.
const SPEED = /* glsl */`
uniform mat4 uMove;
vec2 speedAt(vec3 p, float own) { vec4 a = uVPn * vec4(p, 1.), b = uPrevVP * (own < .95 ? uMove * vec4(p, 1.) : vec4(p, 1.)); return b.w < .02 ? vec2(0.) : (a.xy / a.w - b.xy / b.w) * .5; }
vec3 along(vec2 uv, float z) { vec2 s = uv * 2. - 1.; return uCam.xyz + (uRZ.xyz + uRX.xyz * s.x + uRY.xyz * s.y) * z; }`;
export const smearFS = FRAME + TOOLS + SPEED + /* glsl */`
in vec2 vUV; uniform sampler2D tCol, tLin; uniform vec4 uShut; out vec4 o;      // uShut.x: how much of the frame the shutter is open
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy), hi = ivec2(uRes.xy * .5) - 1; float z = texelFetch(tLin, px, 0).r, j = ignT(gl_FragCoord.xy), a0 = j * 6.283, zn = z; ivec2 q = px;      // near things smear over what is behind them: look round for one
  for (int i = 0; i < 4; i++) { float a = a0 + float(i) * 1.5708; ivec2 k = clamp(px + ivec2(vec2(cos(a), sin(a)) * 7.), ivec2(0), hi); float t = texelFetch(tLin, k, 0).r; if (t < zn) { zn = t; q = k; } }
  vec2 v = speedAt(along(vUV, z), texelFetch(tCol, px * 2, 0).a); if (zn < z * .93) { vec2 w = speedAt(along((vec2(q) + .5) * uRes.zw * 2., zn), texelFetch(tCol, q * 2, 0).a); if (dot(w, w) > dot(v, v)) v = mix(v, w, .55); }
  v *= uShut.x; float l = length(v * uRes.xy); if (l < 3.) { o = vec4(textureLod(tCol, vUV * uUV.xy, 0.).rgb, l / 32.); return; }      // the colour too: this is read smoothly, and black next to a long smear leaves a dark outline
  v *= min(1., 96. / l); vec3 s = vec3(0.); float w = 0.;
  for (int i = 0; i < 9; i++) { vec2 u = vUV + v * ((float(i) + j) / 9. - .5); vec4 t = textureLod(tCol, clamp(u, uRes.zw * 2., 1. - uRes.zw * 2.) * uUV.xy, 0.); float k = step(.5, t.a) + .001; s += t.rgb * k; w += k; } o = vec4(s / w, min(l / 32., 1.));
}`;
export const blurFS = FRAME + TOOLS + SPEED + /* glsl */`
in vec2 vUV; uniform sampler2D tCol, tDepth, tSmear; uniform vec4 uShut; out vec4 o;
void main() {
  vec4 c = texelFetch(tCol, ivec2(gl_FragCoord.xy), 0); o = vec4(c.rgb, 1.); if (c.a < .5 || uShut.x <= 0.) return; vec4 h = textureLod(tSmear, vUV * uUV.xy, 0.); float l = h.a * 32.; if (l < .7) return; float k = smoothstep(5., 9., l);
  if (k < 1.) { vec2 v = speedAt(worldAt(vUV, texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r), c.a) * uShut.x; vec3 s = c.rgb; float w = 1.; for (int i = 0; i < 4; i++) { vec4 t = textureLod(tCol, clamp(vUV + v * (i < 2 ? float(i) * .25 - .5 : float(i) * .25 - .25), uRes.zw, 1. - uRes.zw) * uUV.xy, 0.); s += t.rgb * t.a; w += t.a; } c.rgb = s / w; }
  o.rgb = mix(c.rgb, h.rgb, k);
}`;

// glow: half the size again and again, then back up, each step adding its own width
export const downFS = FRAME + TOOLS + /* glsl */`
in vec2 vUV; uniform sampler2D tCol; uniform vec4 uStep; out vec4 o;      // uStep: source texel x, y; source scale of uv is 1 except on the first step
void main() { vec2 e = uStep.xy, u = vUV * (uStep.z > .5 ? uUV.xy : vec2(1.)); vec3 s = vec3(0.); float w = 0.; vec2 hi = (uStep.z > .5 ? uUV.xy : vec2(1.)) - e;
  for (int i = 0; i < 5; i++) { vec2 d = i == 0 ? vec2(0.) : vec2(i & 1, i >> 1 & 1) * 2. - 1.; vec3 c = min(textureLod(tCol, min(u + d * e, hi), 0.).rgb, vec3(120.)); float k = (i == 0 ? 1. : .75) / (uStep.z > .5 ? 1. + lum(c) * .25 : 1.); s += c * k; w += k; } o = vec4(s / w, 1.); }`;
export const upFS = /* glsl */`
in vec2 vUV; uniform sampler2D tCol; uniform vec4 uStep; out vec4 o;
void main() { vec2 e = uStep.xy; vec3 s = vec3(0.); for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) s += textureLod(tCol, vUV + vec2(x, y) * e, 0.).rgb * float((2 - abs(x)) * (2 - abs(y))); o = vec4(s / 16. * uStep.z, 1.); }`;
export const meterFS = FRAME + TOOLS + /* glsl */`
uniform sampler2D tCol, tOld; uniform vec4 uAdapt; out vec4 o;      // uAdapt.x: how far to move this frame, y: key, z: lowest, w: highest exposure
void main() { float s = 0., w = 0.; for (int y = 0; y < 9; y++) for (int x = 0; x < 14; x++) { vec2 u = (vec2(x, y) + .5) / vec2(14., 9.), d = u - vec2(.5, .47); float k = exp(-dot(d, d) * 5.); s += log2(max(lum(textureLod(tCol, u, 0.).rgb), 1e-4)) * k; w += k; }
  float a = exp2(s / w), want = clamp(uAdapt.y * pow(a, -.72), uAdapt.z, uAdapt.w), was = texelFetch(tOld, ivec2(0), 0).r; o = vec4(was <= 0. || uAdapt.x >= 1. ? want : was * pow(want / was, uAdapt.x * (want < was ? 1.6 : 1.)), a, 0., 1.); }`;

export const lensFS = FRAME + TOOLS + /* glsl */`
in vec2 vUV; uniform sampler2D tCol, tGlow, tWide, tEV, tNoise; uniform vec4 uLens, uLook, uOut; out vec4 o;      // uLens: barrel, how much wider the picture was drawn, noise, static      uLook: fpv, seed, contrast, saturation      uOut: canvas size, height / width, snow: an analogue link running out, 0 clean .. 1 gone
vec3 agx(vec3 c) {      // Troy Sobotka's AgX, in Benjamin Wrensch's small fit: bright colours wash out to white the way film and good cameras do
  c = mat3(.842479062253094, .0423282422610123, .0423756549057051, .0784335999999992, .878468636469772, .0784336, .0792237451477643, .0791661274605434, .879142973793104) * c; c = clamp((log2(max(c, 1e-8)) + 12.47393) / 16.5, 0., 1.);
  vec3 a = c * c, b = a * a; return 15.5 * b * a - 40.14 * b * c + 31.96 * b - 6.868 * a * c + .4298 * a + .1191 * c - .00232;
}
vec3 look(vec3 c) {
  c = max(mat3(1.19687900512017, -.0528968517574562, -.0529716355144438, -.0980208811401368, 1.15190312990417, -.0980434501171241, -.0990297440797205, -.0989611768448433, 1.15107367264116) * c, 0.); float l = lum(c);
  c = pow(c, vec3(uLook.z)) * 1.06; c = mix(vec3(lum(c)), c, uLook.w);
  float g = max(0., c.g - max(c.r, c.b)); c.g -= g * .30; c.r += g * .04 * (1. - WINTER); c.b += g * .05 * WINTER;      // rainforest green is olive: pull pure green back (towards a colder green in winter)
  return c + mix(mix(vec3(-.004, .006, .010), vec3(.012, .004, -.012), smoothstep(.1, .8, l)), mix(vec3(-.008, .000, .014), vec3(.004, .002, -.003), smoothstep(.1, .8, l)), WINTER) * smoothstep(0., .15, l);      // cool shadows, warm lights; over snow blue shadows and lights that stay white
}
vec2 src(vec2 q, float k) { float r = dot(q, q); return q * vec2(1., 1. / uOut.z) * (1. + uLens.x * r) / (1. + uLens.x) / uLens.y * (1. + k * r) * .5 + .5; }
float h2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 uv = vUV; float st = uLens.w, seed = uLook.y, dead = 0.;
  if (st > .001) {      // the video link breaking up: lines torn sideways, blocks held over, the picture rolling
    float row = floor(uv.y * 90.), b = floor(seed * 24.); uv.y = fract(uv.y + st * st * smoothstep(.6, 1., h2(vec2(b * .13, 3.))) * .35); uv.x += (h2(vec2(row, b)) - .5) * .28 * st * step(1. - st * .55, h2(vec2(floor(row / 5.), b + 1.)));
    vec2 k = floor(uv * vec2(32., 18.)); if (h2(k + b * 1.7) < st * st * .5) { uv = (k + .5) / vec2(32., 18.) + (fract(uv * vec2(32., 18.)) - .5) * .012; } dead = step(1. - st * st * .5, h2(vec2(floor(uv.y * 45.), b + 9.))); uv = clamp(uv, 0., 1.);
  }
  float sn = uOut.w; if (sn > .001) {      // the link running out: lines slip sideways, at the end the picture bends and rolls
    float row = floor(uv.y * 480.), T = floor(seed * 60.), slip = smoothstep(.62, 1., sn), wob = (h2(vec2(floor(row / 7.), T)) - .5) * .5 + (h2(vec2(row, T + 3.)) - .5) * .5; uv.x += wob * slip * slip * .045 + slip * .03 * exp((uv.y - 1.) * 9.) * sin(seed * 9.);
    uv.y = fract(uv.y + step(.93, sn) * step(.55, h2(vec2(floor(seed * 3.), 5.))) * fract(seed * 1.7) * .6); uv.x = clamp(uv.x, 0., 1.);
  }
  vec2 q = (uv * 2. - 1.) * vec2(1., uOut.z), S = uUV.xy, e = vec2(1., uOut.z) / uOut.x * 2.; float r2 = dot(q, q), fr = uLook.x * .0016;
  #define AT(p, k) textureLod(tCol, clamp(src(p, k), uRes.zw, 1. - uRes.zw) * S, 0.).rgb
  vec3 c = AT(q, 0.);
  #ifndef LITE
  c.r = AT(q, fr).r; c.b = AT(q, -fr).b;
  #endif
  
  #ifdef LITE
  vec2 u = src(q, 0.); vec3 half_ = textureLod(tGlow, u, 0.).rgb; c = max(c + clamp(c - half_, -.1 * c, .15 * c), 0.);
  #else
  vec2 ex = vec2(e.x, 0.) * 1.1, ey = vec2(0., e.x) * 1.1; vec3 n = (AT(q + ex, 0.) + AT(q - ex, 0.) + AT(q + ey, 0.) + AT(q - ey, 0.)) * .25;
  float lc = lum(c), ln = lum(n), sh = clamp((lc - ln) * mix(.45, .75, uLook.x), -.35 * ln, .5 * ln); vec2 u = src(q, 0.); vec3 half_ = textureLod(tGlow, u, 0.).rgb;
  c = max(c + sh, 0.); vec3 soft = n / max(ln, 1e-4) * lum(c); c = mix(c, soft, .55 * uLook.x);      // colour is recorded coarser than brightness
  #endif
  vec3 wide = textureLod(tWide, u, 0.).rgb; c = mix(c, half_, .035 + .02 * uLook.x) + wide * .028; float hot = max(0., lum(wide) - 2.2); c += vec3(1., .32, .10) * hot * .016;      // glow, and a breath of red round blown highlights
  c *= texelFetch(tEV, ivec2(0), 0).r * mix(1., 1. / (1. + r2 * .34) / (1. + r2 * .10), uLook.x * .9 + .1); c = look(agx(c));
  float l = lum(c), t = floor(seed * 60.); vec2 g = gl_FragCoord.xy; float a = h2(g + t * 3.17) + h2(g + t * 5.31 + 7.) - 1., b2 = h2(floor(g * .5) + t * 1.7) - .5, b3 = h2(floor(g * .5) + t * 2.9 + 3.) - .5;
  c += uLens.z * (a * .040 * (1.15 - l) + vec3(b2, -.4 * b2 - .3 * b3, b3) * .034 * (1. - l)) + (h2(g + .5) - .5) / 255.;
  if (sn > .001) {      // sparks along the lines, then the colour goes, then grey snow over all
    float X = g.x / uOut.x * 720., row = floor(uv.y * 480.), n0 = 0., dens = pow(sn, 3.) * .25 * (1. - .34 * smoothstep(.3, .5, sn) * smoothstep(.95, .75, sn));
    for (int k = 0; k < 3; k++) { float K = float(k), len = mix(9., 34., h2(vec2(K, 2.))), a0 = (X + h2(vec2(row, t + K)) * 97.) / len, x = floor(a0); n0 += step(1. - dens, h2(vec2(x + K * 31., row * 1.3 + t * 2.1 + K))) * (1. - fract(a0)) * (h2(vec2(x, row + K)) > .42 ? 1. : -.8); }
    float grain = h2(vec2(floor(X), row) + t * 3.3) - .5, grey = smoothstep(.45, .8, sn); vec3 hue = vec3(h2(vec2(floor(row / 3.), t)) - .5, 0., h2(vec2(floor(row / 3.), t + 8.)) - .5);
    c = mix(c, vec3(lum(c)), grey); c += hue * .16 * smoothstep(.3, .55, sn) * (1. - grey); c = mix(c, vec3(.42), smoothstep(.75, 1.05, sn) * .45); c = clamp(c + grain * (.05 * sn + .5 * pow(sn, 4.)) + n0 * .75, 0., 1.);
  }
  if (st > .001) { float rn = h2(floor(g / vec2(3., 2.)) + t * 7.7); c = mix(c, vec3(lum(c)), st * .7); c = mix(c, vec3(rn * .8), clamp(st * st * .55 + dead * st, 0., .92)); c *= 1. - .25 * st * step(.5, fract(uv.y * uOut.y * .25)); }
  o = vec4(c, 1.);
}`;
