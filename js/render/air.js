// Canopy — js/render/air.js: what is between the camera and the trees: the marched mist with its sun shafts, the soft darkening where things meet, and the motes that light
// up when they drift into the sun.
import { FRAME, TOOLS, AIR, LIGHT, WIDE } from './glsl.js';

// view distance at half size, for the two passes below
export const linFS = FRAME + TOOLS + /* glsl */`in vec2 vUV; uniform sampler2D tDepth; out float o; void main() { ivec2 k = ivec2(gl_FragCoord.xy) * 2; o = dot(worldAt((vec2(k) + .5) * uRes.zw, texelFetch(tDepth, k, 0).r) - uCam.xyz, uRZ.xyz); }`;

// occlusion between leaves, litter and roots that no map holds (after McGuire's Alchemy: how much of what is near rises above this surface)
export const aoFS = FRAME + TOOLS + /* glsl */`
in vec2 vUV; uniform sampler2D tLin, tNrm; out vec4 o;
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy), hi = ivec2(uRes.xy * .5) - 1; float z = texelFetch(tLin, px, 0).r; if (z > 60.) { o = vec4(1.); return; }
  vec2 s = vUV * 2. - 1.; vec3 p = (uRZ.xyz + uRX.xyz * s.x + uRY.xyz * s.y) * z, n = octD(texelFetch(tNrm, px * 2, 0).xy); float R = .55 + z * .02, rp = clamp(R * uRes.y * .25 / (uMisc.y * z), 3., 90.), a0 = ignT(gl_FragCoord.xy) * 6.283, sum = 0.;
  for (int i = 0; i < TAPS; i++) { float f = (float(i) + .5) / float(TAPS), a = a0 + f * 14.7; ivec2 q = clamp(px + ivec2(vec2(cos(a), sin(a)) * rp * f), ivec2(0), hi); float zq = texelFetch(tLin, q, 0).r; vec2 t = (vec2(q) + .5) * uRes.zw * 4. - 1.; vec3 v = (uRZ.xyz + uRX.xyz * t.x + uRY.xyz * t.y) * zq - p; float vv = dot(v, v); sum += max(0., dot(v, n) - .012 * z) / (vv + .02) * step(vv, R * R); }
  o = vec4(max(0., 1. - sum * 1.15 * R / float(TAPS)));
}`;
export const aoBlurFS = FRAME + /* glsl */`
in vec2 vUV; uniform sampler2D tLin, tAO; out vec4 o;
void main() { ivec2 px = ivec2(gl_FragCoord.xy), hi = ivec2(uRes.xy * .5) - 1; float z = texelFetch(tLin, px, 0).r, s = 0., w = 0.; for (int y = -1; y < 3; y++) for (int x = -1; x < 3; x++) { ivec2 q = clamp(px + ivec2(x, y), ivec2(0), hi); float k = 1. / (.02 + abs(texelFetch(tLin, q, 0).r - z) / z); s += texelFetch(tAO, q, 0).r * k; w += k; } o = vec4(s / w); }`;

// mist: walk from the eye to the first thing hit and ask at each step whether the sun gets there. Kept as the average light of the mist (not yet multiplied by how much
// mist there is), so it can be laid over the full-size picture without bleeding at edges. a: the distance walked.
export const marchFS = FRAME + TOOLS + AIR + LIGHT + WIDE + /* glsl */`
in vec2 vUV; uniform sampler2D tLin, tNoise; out vec4 o;
float hg(float c, float g) { return (1. - g * g) / (4. * PI * pow(1. + g * g - 2. * g * c, 1.5)); }
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy); float z = texelFetch(tLin, px * 2, 0).r; vec2 s = vUV * 2. - 1.; vec3 r = uRZ.xyz + uRX.xyz * s.x + uRY.xyz * s.y; float k = length(r), len = z * k, D = min(len, uEdge.w); vec3 d = r / k, eye = uCam.xyz;
  float c = dot(d, uSun.xyz), ph = hg(c, .72) * .62 + hg(c, .2) * .42 + .012, j = ignT(gl_FragCoord.xy), T = 1., t0 = 0., k1 = per(.021), k2 = per(.067); vec3 L = vec3(0.);
  // away from the sun mist takes the blue-green of the forest, towards it the warmth of the light
  vec3 cool = mix(mix(vec3(.60, .84, .66), vec3(.90, .93, .78), smoothstep(-.4, 1., c)), vec3(.98, 1., 1.02), smoothstep(uFog.z + 26., uFog.z + 44., eye.y + d.y * min(len, 60.)));
  cool = mix(cool, mix(vec3(.80, .90, 1.07), vec3(1.), smoothstep(-.4, 1., c)), WINTER);      // over snow there is no green in it: blue away from the sun, white towards it
  for (int i = 0; i < STEPS; i++) {
    float f = (float(i) + 1.) / float(STEPS), t1 = D * pow(f, 1.55), dt = t1 - t0, t = t0 + dt * j; t0 = t1; vec3 p = eye + d * t, q = fold(p);
    float n = texture(tNoise, vec2(q.x + q.y * .6 + uCam.w * .16, q.z - q.y * .4) * k1).r + texture(tNoise, vec2(q.x - q.y * .5, q.z + q.y * .7 + uCam.w * .22) * k2).g * .5; float den = airDensity(p.y) * mix(.45, 1.4, n * .72);
    float lit = sunRay(q), op = skyOpen(q), sn = sunny(q, 2.);
    vec3 S = uSunE.rgb * uSunE.w * (lit * ph + sn * uAir.z) + uSkyE.rgb * cool * (mistLight(op) + .075 * smoothstep(20., 85., t)); float a = 1. - exp(-den * dt); L += T * a * S; T *= 1. - a;
  }
  if (len > D) { vec3 p = eye + d * min(D * 1.4, len);
#ifdef HIGH
    float e = min(len, mix(300., 900. / max(d.y, .01), uFar.z)), a = 1. - exp(-airDepth(eye + d * D, eye + d * e)), op = max(skyOpen(p), smoothstep(.0, .5, d.y)); L += T * a * mix(uSkyE.rgb * cool * (mistLight(op) + .11) + uSunE.rgb * uSunE.w * ph * .22, horizon(d), smoothstep(90., 420., e) * uFar.z); T *= 1. - a; }
  o = vec4(L / max(1. - T, 1e-4), min(len, 8000.));
#else
    float a = 1. - exp(-airDepth(eye + d * D, eye + d * min(len, 300.))), op = max(skyOpen(fold(p)), smoothstep(.0, .5, d.y)); L += T * a * (uSkyE.rgb * cool * (mistLight(op) + .11) + uSunE.rgb * uSunE.w * ph * .22); T *= 1. - a; }
  o = vec4(L / max(1. - T, 1e-4), min(len, 400.));
#endif
}`;
// steady it: two gentle blurs that respect depth, mixed with where the same mist was a frame ago
export const airBlurFS = FRAME + TOOLS + /* glsl */`
in vec2 vUV; uniform sampler2D tAir, tOld; uniform vec2 uDir; uniform float uKeep; out vec4 o;
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy), hi = ivec2(uRes.xy * .25) - 1; vec4 m = texelFetch(tAir, px, 0); vec3 s = m.rgb, lo = m.rgb, up = m.rgb; float w = 1.;
  for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec4 a = texelFetch(tAir, clamp(px + ivec2(uDir) * i, ivec2(0), hi), 0); float k = exp(-float(i * i) * .16) / (1. + 9. * abs(a.a - m.a) / (m.a + 1.)); s += a.rgb * k; w += k; lo = min(lo, a.rgb); up = max(up, a.rgb); }
  s /= w;
  if (uKeep > 0.) { vec2 e = vUV * 2. - 1.; vec3 r = uRZ.xyz + uRX.xyz * e.x + uRY.xyz * e.y; vec3 p = uCam.xyz + normalize(r) * min(m.a, 22.); vec4 h = uPrevVP * vec4(p, 1.); vec2 u = h.xy / h.w * .5 + .5; if (h.w > 0. && u.x > 0. && u.y > 0. && u.x < 1. && u.y < 1.) { vec4 b = textureLod(tOld, u * uOld.xy, 0.); float k = uKeep / (1. + 3. * abs(b.a - m.a) / (m.a + 2.)); s = mix(s, clamp(b.rgb, lo * .8, up * 1.25), k); } }
  o = vec4(s, m.a);
}`;

// pollen, spores and small insects: a box of points that wraps round the camera. In the shade you never see them.
export const moteVS = FRAME + TOOLS + AIR + LIGHT + /* glsl */`
out vec4 vC; float h1(float n) { return fract(sin(n * 78.233) * 43758.5453); }
void main() {
  float i = float(gl_VertexID), t = uCam.w, B = gl_VertexID % 3 == 0 ? (UPRIVER ? 5.12 : 5.) : UPRIVER ? 256. / 18. : 14., r = h1(i + 5.); vec3 p = vec3(h1(i + 1.), h1(i + 2.), h1(i + 3.)) * B; p += vec3(sin(t * .31 + r * 50.), sin(t * .23 + r * 90.) * .7 - t * .05, cos(t * .27 + r * 70.)) * (.25 + .5 * r) + vec3(.12, 0., .05) * t; p = uCam.xyz + mod(p - uCam.xyz, B) - B * .5;
  vec3 d = p - uCam.xyz; float l = length(d); gl_Position = uVP * vec4(p, 1.); float c = dot(d / l, uSun.xyz), size = mix(.0018, .0042, r * r) * uRes.y * .5 / (uMisc.y * l), px = max(size, 1.35); vec3 q = sunUV(fold(p)); float s = q.z <= 0. ? 1. : textureLod(tSun, q, 0.);
  float a = s * min(1., size * size / (px * px)) * smoothstep(B * .5, B * .3, l) * smoothstep(.15, .5, l); vC = vec4(uSunE.rgb * (.10 + 1.5 * pow(max(c * .5 + .5, 0.), 8.)), a); gl_PointSize = px * 1.6; if (a < .004) gl_Position = vec4(2., 2., 2., 1.);
}`;
// rain: streaks in a box that wraps round the camera, as long as a drop falls while the shutter is open, seen from a camera that moves too. Thick where the sky is open, single drops off the leaves elsewhere
export const rainVS = FRAME + TOOLS + AIR + LIGHT + /* glsl */`
uniform vec4 uRain; out vec4 vC; float h1(float n) { return fract(sin(n * 91.345) * 47453.5453); }
void main() {
  int k = gl_VertexID >> 1; float i = float(k), near = float(k % 3 == 0), B = mix(256. / 12., 256. / 32., near), r = h1(i + 7.), t = uCam.w; vec3 v = vec3(1.3 + r, -8.2 - 1.6 * r, .5), p = vec3(h1(i + 1.), h1(i + 2.), h1(i + 3.)) * B + v * t; p = uCam.xyz + mod(p - uCam.xyz, B) - B * .5;
  vec3 c = clamp((uCam.xyz - uCam0.xyz) / max(uUV.w, .004), -45., 45.); float l = distance(p, uCam.xyz), o = skyOpen(fold(p)); vec3 q = p; if ((gl_VertexID & 1) == 1) p -= (v - c) * .0125;
  gl_Position = uVP * vec4(p, 1.); float px = .0030 * uRes.y * .5 / (uMisc.y * l), a = smoothstep(.08, .45, o + r * .16) * min(1., px) * smoothstep(B * .5, B * .3, l) * smoothstep(.3, .9, l); vC = vec4(uSkyE.rgb * (.55 + 1.1 * o) * uRain.x, a); if (a < .01) gl_Position = vec4(2., 2., 2., 1.);
}`;
export const rainFS = /* glsl */`uniform sampler2D tDepth; in vec4 vC; out vec4 o; void main() { if (gl_FragCoord.z > texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r) discard; o = vec4(vC.rgb * vC.a, 0.); }`;
// snow: flakes in the same two boxes, falling a good metre a second and wandering as they do. Each is a soft dot drawn out along the way it went while the shutter was open, which at speed is mostly the
// camera's way. Under dense crowns fewer get through; one that falls through a sun shaft lights up
export const flakeVS = FRAME + TOOLS + AIR + LIGHT + /* glsl */`
out vec4 vC; flat out vec4 vS; flat out float vPx; float h1(float n) { return fract(sin(n * 91.345) * 47453.5453); }
void main() {
  int k = gl_VertexID; float i = float(k), near = float(k % 3 != 0), B = mix(256. / 12., 256. / 32., near), r = h1(i + 7.), t = uCam.w; vec3 v = vec3(.45 + .3 * r, -1.0 - .55 * r, .22), p = vec3(h1(i + 1.), h1(i + 2.), h1(i + 3.)) * B + v * t;
  float a1 = t * (.7 + r) + r * 40., a2 = t * (.6 + .8 * r) + r * 70., sw = .14 + .22 * r; p.xz += vec2(sin(a1), cos(a2)) * sw; v.xz += vec2(cos(a1) * (.7 + r), -sin(a2) * (.6 + .8 * r)) * sw; p = uCam.xyz + mod(p - uCam.xyz, B) - B * .5;
  vec3 c = clamp((uCam.xyz - uCam0.xyz) / max(uUV.w, .004), -45., 45.), q = fold(p); float l = distance(p, uCam.xyz), o = skyOpen(q); vec4 a = uVP * vec4(p, 1.), b = uVP * vec4(p - (v - c) * .0125, 1.); if (a.w < .06 || b.w < .06) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 d = (a.xy / a.w - b.xy / b.w) * .5 * uRes.xy; float len = min(length(d), 48.), size = mix(.005, .013, r * r) * uRes.y * .5 / (uMisc.y * l), rad = clamp(size, 1.05, 14.); vec3 s = sunUV(q); float sun = s.z <= 0. ? 1. : textureLod(tSun, s, 0.);
  float al = min(1., size * size / (rad * rad)) * rad / (rad + len * .45) * mix(.22, 1., smoothstep(.04, .5, o + r * .12)) * smoothstep(.012, .05, o) * smoothstep(B * .5, B * .3, l) * smoothstep(.25, .8, l) * .85;
  gl_Position = vec4(mix(a.xy / a.w, b.xy / b.w, .5), a.z / a.w, 1.); vPx = 2.4 * rad + len + 1.; gl_PointSize = vPx; vS = vec4(len > .01 ? d / length(d) : vec2(1., 0.), len * .5, rad); vC = vec4(uSkyE.rgb * (.22 + .85 * o) + uSunE.rgb * sun * .42, al); if (al < .012) gl_Position = vec4(2., 2., 2., 1.);
}`;
export const flakeFS = /* glsl */`uniform sampler2D tDepth; in vec4 vC; flat in vec4 vS; flat in float vPx; out vec4 o;
void main() { if (gl_FragCoord.z > texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r) discard; vec2 q = (gl_PointCoord - .5) * vec2(1., -1.) * vPx; float d = length(q - vS.xy * clamp(dot(q, vS.xy), -vS.z, vS.z)) / vS.w, a = vC.a * exp(-d * d * 2.4); o = vec4(vC.rgb * a, a); }`;
export const moteFS =/* glsl */`in vec4 vC; out vec4 o; void main() { vec2 q = gl_PointCoord * 2. - 1.; float a = max(0., 1. - dot(q, q)); o = vec4(vC.rgb * a * a * vC.a, 0.); }`;
