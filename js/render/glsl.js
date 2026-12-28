// Canopy — js/render/glsl.js: the shader text every pass shares: the frame's numbers, small tools, the mist, and one light for everything (bark, ground, leaves, water
// and the guests that the fly part adds), so nothing looks pasted in.
export const FLASHES = 6;
export const FRAME_VEC4 = 4 * 4 + 16 + 3 + 9 + 4 + FLASHES * 2 + 1 + 2 + 2 + 1;      // size of the block below, in vec4
export const FRAME = /* glsl */`
layout(std140) uniform Frame {
  mat4 uVP, uVPn, uPrevVP, uInvVP;      // with TAA jitter, without, last frame's without, inverse of the first
  vec4 uCam;       // eye, time
  vec4 uCam0;      // last frame's eye, frame number 0..63
  vec4 uSun;       // towards the sun, sun map texel (uv)
  vec4 uSunE;      // sunlight rgb, how strongly it lights the mist
  vec4 uSkyE;      // light of the open sky rgb, light that seeps through the canopy
  vec4 uMap;       // sun map: uv per metre x, z, offset x, z
  vec4 uMapY;      // sun map: lowest y, 1 / its height, sun x/y, sun z/y
  vec4 uVolO, uVolS;      // sky volume: origin, 1 / extent; uVolO.w: how far the forest is drawn; uVolS.w: how many flashes there are now
  vec4 uRes;       // drawn size in pixels, 1 / that
  vec4 uUV;        // drawn part of the textures x, y; water level; seconds since the last frame
  vec4 uEdge;      // half size of the grown square (0: the river, which has no square and no mirror), side of the camera x, z; how far mist is marched
  vec4 uFog;       // density at the ground, 1 / its fall-off height, ground level, density everywhere
  vec4 uMisc;      // tan of the half view across, up, wind, detail (1 high, 0 low)
  vec4 uAir;       // light of the mist: everywhere, under open sky, from sun near by; curve of the sky volume (over 1 deepens the shade)
  vec4 uOld;       // last frame: drawn part of the textures x, y; drawn size in pixels
  vec4 uRX, uRY, uRZ;      // the view in world space: right and up at the edge of the picture, straight ahead
  vec4 uSH[9];     // the forest photo's light as spherical harmonics, average 1
  vec4 uBlob[4];   // soft shadows of guests: centre, radius
  vec4 uFlash[12]; // short-lived lights (a fight): place, how far they reach | light at one metre rgb, how wide the source is
  vec4 uShock;     // a burst that shakes the leaves: centre, how far its front has got (0 = none)
  vec4 uSunIn, uVolIn;      // river only: where the sun map and the sky volume hold what belongs there: middle x, z, half size x, z (the sun map's measured where the rays meet y = 0)
  vec4 uFar;       // river only: the render origin's true place x, z, less whole 8192 m; how much of the wide view above the trees there is (far.js); -
  vec4 uWeather;   // night, rain, winter (snow lies, the stream is ice; up the river: how cold it is where the eye is, 0..1), how hard snow falls
  vec4 uSnow;      // river only: where up the river snow lies (the band of js/grow/climate.js): it comes from, is full at, thaws from, is gone at; metres towards -z from the render origin
};
#define PI 3.14159265
// how cold it is at z, 0 jungle .. 1 winter: cold() of js/grow/climate.js once more, so that the picture has snow and ice exactly where the flight has them
float chill(float z) { return smoothstep(uSnow.x, uSnow.y, -z) * (1. - smoothstep(uSnow.z, uSnow.w, -z)); }
// winter, 0..1. Only the programs compiled for a snowed-in world (SNOW) and the guests ask the frame; for all others it is nothing, and the compiler takes every line of it out again: the jungle pays nothing for the snow.
// Up the river winter comes and goes along the way (SNOWLINE): every pixel works out its own first thing, FROST(place, a slow noise 0..1): gCold is the climate there, gFrost what lies, which comes in patches
#if defined(SNOWLINE)
float gCold, gFrost;
#define WINTER gFrost
#define FROST(p, n) gCold = chill((p).z); gFrost = smoothstep(0., .25, gCold * 1.25 - (n));      // nothing at 0 and all of it at 1 whatever the noise; between, the patches grow until they meet
#define PATCH (6. / 256.)
#elif defined(SNOW) || defined(GUEST)
#define WINTER uWeather.z
#else
#define WINTER 0.
#endif
// which world is this? The big passes are compiled for one of them (ROUND or RIVER), so neither pays for the other; whoever has no such define (guests, sparks) asks the frame
#if defined(ROUND)
#define UPRIVER false
#elif defined(RIVER)
#define UPRIVER true
#else
#define UPRIVER (uEdge.x <= 0.)
#endif
`;

export const FULL_VS = /* glsl */`out vec2 vUV; void main() { vUV = vec2(gl_VertexID == 1 ? 2. : 0., gl_VertexID == 2 ? 2. : 0.); gl_Position = vec4(vUV * 2. - 1., 0., 1.); }`;

export const TOOLS = /* glsl */`
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float ignT(vec2 p) { return fract(ign(p) + uCam0.w * .61803399); }      // changes every frame, averages out under TAA
vec2 octE(vec3 n) { n /= abs(n.x) + abs(n.y) + abs(n.z); vec2 o = n.z >= 0. ? n.xy : (1. - abs(n.yx)) * vec2(n.x >= 0. ? 1. : -1., n.y >= 0. ? 1. : -1.); return o * .5 + .5; }
vec3 octD(vec2 e) { e = e * 2. - 1.; vec3 n = vec3(e, 1. - abs(e.x) - abs(e.y)); float t = max(-n.z, 0.); n.x += n.x >= 0. ? -t : t; n.y += n.y >= 0. ? -t : t; return normalize(n); }
float lum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
// the grown square goes on as its own mirror image beyond its edges, so there is never an end to see
vec3 fold(vec3 p) { if (UPRIVER) return p; vec2 a = abs(p.xz); p.xz = sign(p.xz) * (uEdge.x - abs(uEdge.x - a)); return p; }
// on the river the origin of all places moves by 256 m now and then. Patterns laid over the world therefore repeat a whole number of times in 256 m there, so nothing jumps
float per(float k) { return UPRIVER ? floor(k * 256. + .5) / 256. : k; }
vec3 worldAt(vec2 uv, float z) { vec4 h = uInvVP * vec4(uv * 2. - 1., z * 2. - 1., 1.); return h.xyz / h.w; }
`;

export const AIR = /* glsl */`
float airDensity(float y) { return uFog.x * exp(-max(y - uFog.z, -3.) * uFog.y) + uFog.w; }
float airDepth(vec3 a, vec3 b) {      // how much mist lies between two points
  float d = distance(a, b), k = uFog.y, y0 = max(a.y - uFog.z, -3.), y1 = max(b.y - uFog.z, -3.), dy = (y1 - y0) * k;
  float m = abs(dy) < .01 ? exp(-.5 * (y0 + y1) * k) : (exp(-y0 * k) - exp(-y1 * k)) / dy; return (uFog.x * m + uFog.w) * d;
}
float through_(vec3 p) { return exp(-airDepth(uCam.xyz, p)) * (1. - (1. - uFar.z) * smoothstep(.6, .97, distance(uCam.xyz, p) / uVolO.w)); }      // how much of p gets through; nothing by the drawing distance, unless one is above the trees
vec3 mist(vec3 col, vec3 p, vec3 src) { float t = through_(p); return col * t + src * (1. - t); }
// light of the mist from the sky: a trace under the trees, nearly as bright as the sky itself above them
float mistLight(float op) { return uAir.x + uAir.y * op + .85 * op * op * op * op; }
`;

// needs: sampler2DShadow tSun, sampler2D tSunZ (the same map, plain), sampler3D tSky, sampler3D tSunny, sampler2D tEnv
export const LIGHT = /* glsl */`
uniform sampler2DShadow tSun; uniform sampler3D tSky, tSunny;
#ifndef GUEST
uniform sampler2D tSunZ;
#endif
 uniform sampler2D tEnv;
vec3 volUV(vec3 p) { return (p - uVolO.xyz) * uVolS.xyz; }
vec3 sunUV(vec3 p) { return vec3((p.xz - uMapY.zw * p.y) * uMap.xy + uMap.zw, 1. - (p.y - uMapY.x) * uMapY.y); }
// the river's light covers 256 m round the eye and wraps round. Beyond what is ready, far off in the mist, a guess by height takes over: 1 inside, 0 outside
float within(vec2 p, vec4 r) { if (!UPRIVER) return 1.; vec2 d = r.zw - abs(p - r.xy); return clamp(min(d.x, d.y) * .1, 0., 1.); }
float guess(float y) { return mix(.12, 1., smoothstep(14., 46., y)); }
float skyOpen(vec3 p) { float e = clamp((p.y - uVolO.y) * uVolS.y - .92, 0., .08) / .08, o = mix(pow(textureLod(tSky, volUV(p), 0.).r, uAir.w), 1., e), w = within(p.xz, uVolIn); return w < 1. ? mix(guess(p.y), o, w) : o; }
float sunny(vec3 p, float lod) { float s = textureLod(tSunny, volUV(p), lod).r, w = within(p.xz, uVolIn); return w < 1. ? mix(guess(p.y), s, w) : s; }      // how much sun the air round p gets
float blobs(vec3 p) {      // soft shadow of the quad and the like: distance from its middle to the line towards the sun
  float s = 1.; for (int i = 0; i < 4; i++) { vec4 b = uBlob[i]; if (b.w <= 0.) break; vec3 d = b.xyz - p; float t = dot(d, uSun.xyz); if (t < .02) continue; float r = length(d - uSun.xyz * t), w = b.w * .55 + t * .012; s *= 1. - .85 * exp(-r * r / (w * w)) * min(1., b.w / w * 1.4); } return s;
}
float sunMap(vec3 p, vec3 n, float jit, int taps) {
  float b = blobs(p); vec3 q = sunUV(p); if (q.z <= 0.) return b; q.z -= .02 * uMapY.y;
  if (taps <= 1) return b * texture(tSun, q);
  float a = jit * 6.2831853, near = 0., cnt = 0.; vec2 R = vec2(cos(a), sin(a));
#ifdef GUEST
  float gap = 12.;
#else
  // how far away is what blocks the sun: that sets how soft the edge is (the sun is half a degree wide)
  for (int i = 0; i < 5; i++) { float r = sqrt((float(i) + .5) / 5.) * .30, t = float(i) * 2.399963; vec2 o = r * vec2(cos(t) * R.x - sin(t) * R.y, sin(t) * R.x + cos(t) * R.y); float z = textureLod(tSunZ, q.xy + o * uMap.xy, 0.).r; if (z < q.z - .0004) { near += z; cnt++; } }
  if (cnt < .5) return b * texture(tSun, q);
  float gap = (q.z - near / cnt) / uMapY.y;
#endif
  float rad = clamp(gap * .0065, .022, .28), s = 0.;
  for (int i = 0; i < taps; i++) { float r = sqrt((float(i) + .5) / float(taps)) * rad, t = float(i) * 2.399963; vec2 o = r * vec2(cos(t) * R.x - sin(t) * R.y, sin(t) * R.x + cos(t) * R.y); s += texture(tSun, vec3(q.xy + o * uMap.xy, q.z)); }
  return b * s / float(taps);
}
float sunAt(vec3 p, vec3 n, float jit, int taps) { float s = sunMap(p, n, jit, taps), w = within(p.xz - uMapY.zw * p.y, uSunIn); return w < 1. ? mix(guess(p.y), s, w) : s; }
float sunRay(vec3 p) { vec3 u = sunUV(p); float s = u.z <= 0. ? 1. : texture(tSun, u), w = within(p.xz - uMapY.zw * p.y, uSunIn); return w < 1. ? mix(guess(p.y), s, w) : s; }      // the sun in the air: one look
vec3 shLight(vec3 n) { return max(vec3(0.), uSH[0].rgb + uSH[1].rgb * n.y + uSH[2].rgb * n.z + uSH[3].rgb * n.x + uSH[4].rgb * n.x * n.y + uSH[5].rgb * n.y * n.z + uSH[6].rgb * (3. * n.z * n.z - 1.) + uSH[7].rgb * n.x * n.z + uSH[8].rgb * (n.x * n.x - n.y * n.y)); }
vec3 envAt(vec3 d, float rough) { vec2 uv = vec2(atan(d.x, -d.z) / 6.2831853 + .5, acos(clamp(d.y, -1., 1.)) / PI); return textureLod(tEnv, uv, 1. + rough * 5.5).rgb; }
struct Sky { float open; vec3 dir, bounce; };
Sky skyFrom(vec3 p) {      // how open the sky is here, from where the light comes, and the sun's light coming back off what it hits nearby
  Sky s; const vec2 k = vec2(1., -1.); float e = 2.2; vec3 q = p + vec3(0., .8, 0.);
  float a = skyOpen(q + e * k.xyy), b = skyOpen(q + e * k.yyx), c = skyOpen(q + e * k.yxy), d = skyOpen(q + e * k.xxx);
  s.open = .25 * (a + b + c + d); s.dir = normalize(vec3(0., .10 + .25 * s.open, 0.) + a * k.xyy + b * k.yyx + c * k.yxy + d * k.xxx);
  float g = sunny(p - vec3(0., .8, 0.), 1.4), h = sunny(p, 2.6); s.bounce = uSunE.rgb * mix(vec3(.105, .088, .034), vec3(.25, .28, .33), WINTER) * (g + h); return s;      // (snow sends most of the sun back up, a little blue)
}
vec3 ambient(Sky s, vec3 n, float ao) {
  float w = .5 + .5 * dot(n, s.dir); vec3 sh = shLight(n);
  vec3 sky = uSkyE.rgb * s.open * mix(.18, 1.25, w * w) * mix(vec3(1.), sh, .55);
  vec3 leak = uSkyE.w * mix(vec3(.74, .95, .52), vec3(.82, .90, 1.), WINTER) * (.62 + .38 * n.y) * (.35 + .65 * w) * (.45 + 2.2 * s.open);      // light sifted green through the leaves above
  if (WINTER > 0.) sky += uSkyE.rgb * vec3(.80, .86, .95) * WINTER * (.05 + .30 * s.open) * (.5 - .5 * n.y);      // the sky's light too comes back off the snow: what faces down is not dark in winter
  return (sky + leak + s.bounce * (.62 - .38 * n.y)) * ao;
}
float ggx(float nh, float a) { float a2 = a * a, d = nh * nh * (a2 - 1.) + 1.; return a2 / (PI * d * d); }
// a short-lived light on a surface: inverse square, brought down to nothing where its reach ends, so it can be cut off there
float flashFall(float d2, float reach, float wide) { return max(0., 1. / (d2 + wide * wide) - 1. / (reach * reach + wide * wide)); }
vec3 flashOn(vec3 p, vec3 n, vec3 v, vec3 alb, float rough, float trans, float metal, vec4 L, vec4 C) {
  vec3 l = L.xyz - p; float d2 = dot(l, l); if (d2 > L.w * L.w) return vec3(0.); float d = sqrt(d2 + 1e-5); l /= d; float nl = dot(n, l), nv = max(dot(n, v), .05), up = max(0., (nl + .12) / 1.12), a = min(1., max(rough * rough, .02) + C.w * .4 / (d + .2));
  vec3 h = normalize(l + v), f0 = mix(vec3(.04), alb, metal), F = f0 + (1. - f0) * pow(1. - max(dot(l, h), 0.), 5.); float k = (rough + 1.) * (rough + 1.) / 8.;
  vec3 c = alb * (1. - metal) * up * (1. - .35 * trans) + pow(alb, vec3(.72)) * vec3(1.05, 1., .32) * trans * max(-nl, 0.) * .9; if (nl > 0.) c += F * min(ggx(max(dot(n, h), 0.), a) * .25 / ((nl * (1. - k) + k) * (nv * (1. - k) + k)), 12.) * nl;
  return c * C.rgb * flashFall(d2, L.w, C.w);
}
vec3 flashes(vec3 p, vec3 n, vec3 v, vec3 alb, float rough, float metal) { vec3 c = vec3(0.); for (int i = 0; i < int(uVolS.w); i++) c += flashOn(p, n, v, alb, rough, 0., metal, uFlash[i * 2], uFlash[i * 2 + 1]); return c; }
// one surface, lit. trans: how much light comes through (thin leaves), metal: only guests use it
vec3 lit(vec3 p, vec3 n, vec3 v, vec3 alb, float ao, float rough, float trans, float metal, float jit, int taps) {
  vec3 L = uSun.xyz, q = fold(p); float nl = dot(n, L), nv = max(dot(n, v), .02), a = max(rough * rough, .012);
  Sky s = skyFrom(q); float vis = 0.;
  if (trans > .01 || nl > 0.) vis = sunAt(q + n * (nl > 0. ? .035 : -.02) + L * (trans > .01 ? .07 : .03), n, jit, taps);
  vec3 f0 = mix(vec3(.04), alb, metal), dif = alb * (1. - metal), h = normalize(L + v); float nh = max(dot(n, h), 0.), lh = max(dot(L, h), 0.);
  // light through a leaf is yellower and more saturated than light off it
  vec3 thru = pow(alb, vec3(.72)) * mix(vec3(1.05, 1.0, .32), vec3(.90, .97, 1.04), WINTER) * trans;      // (through snow: white, a breath of blue)
  float micro = mix(1., ao, .5);      // small crevices see little of the sun either
  vec3 c = uSunE.rgb * vis * micro * (dif * max(nl, 0.) * (1. - .35 * trans) + thru * (max(-nl, 0.) * .9 + .10));
  c += ambient(s, n, ao) * dif * (1. - .3 * trans) + ambient(s, -n, ao) * thru * .55;
  if (nl > 0.) { vec3 F = f0 + (1. - f0) * pow(1. - lh, 5.); float k = (rough + 1.) * (rough + 1.) / 8., g = 1. / ((nl * (1. - k) + k) * (nv * (1. - k) + k)); c += uSunE.rgb * vis * F * min(ggx(nh, a) * g * .25, 24.) * nl * micro; }
  // the wet shine: the bright gaps overhead, mirrored
  vec3 r = reflect(-v, n); float so = skyOpen(q + r * 3.5); so = mix(so, s.open, rough) * smoothstep(-.35, .35, r.y + .25); vec3 F = f0 + (max(vec3(1. - rough), f0) - f0) * pow(1. - nv, 5.);
  c += envAt(r, rough) * uSkyE.rgb * F * (so * 1.15 + .03) * clamp(pow(nv + ao, 1. + rough) - 1. + ao, 0., 1.);
  return c;
}
`;

// above the trees (HIGH): the light of the haze where land and sky meet, and how much of the sun the clouds let through. The sun lends the horizon below it its colour
export const WIDE = /* glsl */`
#ifdef HIGH
vec3 sunTint() { return uSunE.rgb / max(lum(uSunE.rgb), 1e-4); }
vec3 horizon(vec3 d) { float s = max(dot(normalize(vec3(d.x, .12, d.z)), uSun.xyz), 0.); vec3 w = mix(vec3(1.), sunTint(), .75); return (mix(mix(vec3(1.06, 1.22, 1.36), vec3(.95, 1.02, 1.08), uWeather.y), vec3(1.62, 1.56, 1.46) * w, pow(s, 2.5) * (1. - .8 * uWeather.y)) + vec3(.6, .5, .36) * w * pow(s, 14.) * (1. - uWeather.y)) * uSkyE.rgb; }
#endif
`;
