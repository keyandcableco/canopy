// Canopy — js/render/forest-glsl.js: shaders that draw the jungle's plants, bark and ground into the G-buffer (colour, normal, how light passes through) and into the
// sun map. No lighting here: that happens once per pixel later (light.js), so hidden leaves cost little.
//   out 0: sqrt(albedo), occlusion      out 1: normal (octahedral), roughness, how much light comes through (4 steps: 0 bark .. 3 thin leaf)
// With RIVER defined (rolling.js) places count from the piece they belong to: what is missing to the render origin comes with each draw, for plants with their slot.
const DRAW = /* glsl */`
layout(std140) uniform Draws { uvec4 uDraw[640]; };      // plants: start in the list, texture layer, -, -      bark and ground: layer, mirror bits, -, -      on the river: layer (ground: slot, points across << 8), -, place of the piece x, z
#ifdef RIVER
uniform int uFirst; uniform vec4 uSpot;      // the first entry of this helping; where the tile of the sun map being drawn goes
#define ENTRY uDraw[gl_DrawID + uFirst]
#define SUNSPOT uSpot.xy
#else
#define ENTRY uDraw[gl_DrawID]
#define SUNSPOT uMap.zw
#endif
`;
// how often a pattern repeats per metre of the world: on the river a whole number of times in 256 m (see per() in glsl.js), here worked out by the compiler
const PER = /* glsl */`
#ifdef RIVER
#define PER(k) (floor((k) * 256. + .5) / 256.)
#else
#define PER(k) (k)
#endif
#ifdef FADE
void fade(vec3 p) { if (smoothstep(uVolO.w - 17., uVolO.w - 2., distance(p, uCam.xyz)) > ignT(gl_FragCoord.xy)) discard; }      // dissolve before the drawing distance: against a bright hole in the crowns a hard end is seen even in the mist
#else
#define fade(p)
#endif
`;
const OUT = /* glsl */`
layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
void put(vec3 alb, float ao, vec3 n, float rough, float trans) { o0 = vec4(sqrt(alb), ao); o1 = vec4(octE(n), rough, trans); }
mat3 frameOf(vec3 n, vec3 p, vec2 uv) {      // tangent frame from how position and uv change across the pixel: no tangents stored
  vec3 a = dFdx(p), b = dFdy(p); vec2 c = dFdx(uv), d = dFdy(uv); vec3 u = cross(b, n), v = cross(n, a), t = u * c.x + v * d.x, w = u * c.y + v * d.y; float m = inversesqrt(max(max(dot(t, t), dot(w, w)), 1e-12)); return mat3(t * m, w * m, n);
}
vec3 bump(vec2 xy, float k) { vec2 s = (xy * 2. - 1.) * vec2(k, -k); return vec3(s, sqrt(max(0., 1. - dot(s, s)))); }
#ifdef SNOW
// winter (the programs of a snowed-in world only). Snow lies where it could fall: not under a roof or in a room, which the jungle's volume of open sky knows (0 there, well above it under any tree); through a door it drifts in a metre or two
uniform sampler3D tSky;
#ifdef RIVER
// (the river's volume wraps round and holds only what is near, uVolIn: beyond that, far off in the mist, snow lies wherever it is cold)
float fell(vec3 p) { vec2 d = uVolIn.zw - abs(p.xz - uVolIn.xy); float w = clamp(min(d.x, d.y) * .1, 0., 1.); return w > 0. ? mix(1., smoothstep(.03, .08, textureLod(tSky, (p + vec3(0., .7, 0.) - uVolO.xyz) * uVolS.xyz, 0.).r), w) : 1.; }
#else
float fell(vec3 p) { return smoothstep(.03, .08, textureLod(tSky, (fold(p) + vec3(0., .7, 0.) - uVolO.xyz) * uVolS.xyz, 0.).r); }
#endif
float lump(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1., 0.), vec2(127.1, 311.7)), dot(i + vec2(0., 1.), vec2(127.1, 311.7)), dot(i + 1., vec2(127.1, 311.7)))) * 43758.5453); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
#else
#define fell(p) 1.
#define lump(p) .5
#endif
`;

// one instance: position, scale | quaternion | tint, occlusion, height of its clump, a random number
export const plantVS = /* glsl */`
layout(location = 0) in vec3 aPos; layout(location = 1) in vec4 aNor; layout(location = 2) in vec2 aUV; layout(location = 3) in vec4 aCol;
${DRAW}
uniform sampler2D tItem; uniform usampler2D tList;
#ifdef RIVER
uniform vec4 uSlot[SLOTS]; const vec2 GUST = vec2(12., 2.) * 6.2831853 / 256.;      // where each slot's piece lies; the wind's waves, whole in 256 m
#else
const vec2 GUST = vec2(.3, .06);
#endif
#ifdef SHADOW
flat out float vLayer; out vec2 vUV;
#else
flat out vec4 vFlat;      // layer, tint, fade (0 whole, + coming, - going), random
out vec4 vP; out vec3 vN; out vec2 vUV; out vec4 vC;
#endif
vec3 turn(vec4 q, vec3 v) { vec3 t = 2. * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
void main() {
  uvec4 D = ENTRY; int k = int(D.x) + gl_InstanceID; uint L = texelFetch(tList, ivec2(k & 2047, k >> 11), 0).r; int i = int(L & 0x3fffffu) * 3; ivec2 at = ivec2(i % 1536, i / 1536);
  vec4 A = texelFetch(tItem, at, 0), Q = texelFetch(tItem, at + ivec2(1, 0), 0), B = texelFetch(tItem, at + ivec2(2, 0), 0);
#ifdef RIVER
  A.xz += uSlot[i / (3 * PLANTS)].xy;
#endif
  vec3 r = turn(Q, aPos) * A.w, p = A.xyz + r;
#ifndef SHADOW
  float s = aCol.g * aCol.g * uMisc.z, ph = B.w * 6.28 + aCol.b * 5., t = uCam.w;      // wind: slow lean of the whole plant, quicker flutter of each leaf
  p += s * (vec3(.030, -.012, .022) * sin(t * .9 + ph + A.x * GUST.x) + vec3(.012, .016, -.012) * sin(t * 2.7 + ph * 3.1)) * (.6 + .5 * A.w) * (.7 + .5 * sin(t * .23 + (A.x + A.z) * GUST.y));
  if (uShock.w > 0.) { vec3 e = p - uShock.xyz; if ((L & 0x400000u) == 0u && (L & 0x800000u) == 0u) { float l = length(e) + .01, u = (uShock.w - l) / 30.; if (u > 0. && l < 14.) p += e / l * aCol.g * .55 * exp(-l * .22 - u * 4.5) * sin(u * 15.); } }      // a burst goes through the leaves: pushed away, then swinging back
  vec3 n = turn(Q, aNor.xyz); float leaf = float(D.z) / 255.;
  n = normalize(mix(n, normalize(r - vec3(0., .25 * B.z, 0.) + n * .05), .35 * leaf));      // leaves borrow a little of the clump's round shape: softer, fuller shading
  if ((L & 0x400000u) != 0u) { p.x = 2. * uEdge.x * uEdge.y - p.x; n.x = -n.x; } if ((L & 0x800000u) != 0u) { p.z = 2. * uEdge.x * uEdge.z - p.z; n.z = -n.z; }
  float f = float(L >> 24) / 127.; vFlat = vec4(float(D.y), B.x, f <= 1. ? f : -(f - 1.), B.w); vP = vec4(p, 0.); vN = n; vUV = aUV; vC = vec4(aCol.r, B.y, aCol.b, aCol.g); gl_Position = uVP * vec4(p, 1.);
#else
  vLayer = float(D.y); vUV = aUV; vec2 q = (p.xz - uMapY.zw * p.y) * uMap.xy + SUNSPOT; gl_Position = vec4(q * 2. - 1., (1. - (p.y - uMapY.x) * uMapY.y) * 2. - 1., 1.);
#endif
}`;

export const plantFS = /* glsl */`
uniform sampler2DArray tPlant, tPlantN;
#ifdef SHADOW
flat in float vLayer; in vec2 vUV; void main() { if (texture(tPlant, vec3(vUV, vLayer)).a < .45) discard; }
#else
flat in vec4 vFlat; in vec4 vP; in vec3 vN; in vec2 vUV; in vec4 vC;
${PER}
#ifdef SNOWLINE
uniform sampler2D tNoise;
#endif
void main() {
  fade(vP.xyz);
#ifdef SNOWLINE
  FROST(vP, texture(tNoise, vP.xz * PATCH).r)
#endif
  float dz = ignT(gl_FragCoord.xy); if (vFlat.z > 0. ? dz > vFlat.z : vFlat.z < 0. ? dz < -vFlat.z : false) discard;      // cross-fade between detail levels
  vec3 at = vec3(vUV, vFlat.x); vec4 d = texture(tPlant, at);
  // far leaves keep their cover: smaller mips blur the cut-out, so lift it, then sharpen it to one pixel and let the jitter smooth it
  vec2 q = vUV * float(textureSize(tPlant, 0).x), dx = dFdx(q), dy = dFdy(q); float mip = max(0., .5 * log2(max(dot(dx, dx), dot(dy, dy)))); float a = d.a * (1. + mip * .22);
  a = (a - .45) / max(fwidth(a) * 1.2, .06) + .5; if (a < .08 + .84 * fract(dz * 7.13 + .37)) discard;
  vec4 m = texture(tPlantN, at); vec3 n = normalize(vN), v = uCam.xyz - vP.xyz; vec3 g = cross(dFdx(vP.xyz), dFdy(vP.xyz)); if (dot(g, v) < 0.) g = -g;
  if (dot(n, g) < 0.) n = -n;      // leaves are thin: the side we see is the side we light
  if (mip < 3.5) n = normalize(frameOf(n, vP.xyz, vUV) * bump(m.xy, 1.));
  float trans = m.b, rnd = vC.z + vFlat.w; vec3 c = d.rgb;
  // no two leaves the same green: dry ones browner and yellower, lush ones deeper; plus a small step per leaf
  float leaf = step(.02, trans), dry = clamp(-vFlat.y * .8 + (fract(rnd * 7.7) - .5) * .7, -1., 1.); vec3 gray = vec3(lum(c));
  c = mix(c, mix(mix(gray, c, .85) * vec3(.80, .93, .82), mix(gray, c, .75) * vec3(1.38, 1.10, .62), dry * .5 + .5), leaf * .8); c *= mix(1., .72 + .56 * fract(rnd * 3.3), leaf * .8);
  // rain got here a few hours ago: some leaves still wet
  float wet = smoothstep(.25, .8, fract(rnd * 5.1)); float rough = mix(m.a, m.a * .55, wet * leaf * .8), occ = vC.x * vC.y;
  if (WINTER > 0.) {
    // snow lies on the side of a leaf that looks up (g: the side we see), not quite to its edge; on rocks and logs it caps what faces up. The green that is left is dull and cold, and a leaf that
    // carries snow lets little light through: from below the crowns are dark
    // (in lumps: a leaf that lies level is white all over, one that hangs keeps a few and shows its green)
    float top = normalize(g).y, lumps = lump(vUV * 26. + rnd * 31.) * .65 + lump(vUV * 61. + rnd * 7.) * .35, open = fell(vP.xyz);
    float lie = leaf > 0. ? top * 1.25 - .2 + (lumps - .5) * .9 + (fract(rnd * 9.1) - .5) * .35 - (1. - d.a) * 1.3 : n.y * .85 + top * .4 - .12 + (lumps - .5) * .3, s = smoothstep(.30, .50, lie) * WINTER * open;
    c = mix(c, mix(vec3(lum(c)), c, .55) * vec3(.58, .70, .66), leaf * WINTER); trans *= 1. - .8 * WINTER * leaf * smoothstep(.15, .6, abs(top)) * open;
    c = mix(c, vec3(.80, .84, .90) * (.80 + .28 * lumps), s); rough = mix(rough, .8, s); n = normalize(mix(n, normalize(normalize(g) + vec3(0., .5, 0.)), s * .6)); trans = mix(trans, .34, s); occ = mix(occ, 1., s * .5);
  }
  put(c, occ, n, clamp(rough, .16, 1.), trans);
}
#endif`;

// what people built is bark too: with STONE the layers from 6 on are masonry and rock; without, the bark shader is the one the jungle always had
// bark and ground share a layout: position, normal, uv (or nothing), four bytes
export const gridVS = /* glsl */`
layout(location = 0) in vec3 aPos; layout(location = 1) in vec4 aNor; layout(location = 2) in vec2 aUV; layout(location = 3) in vec4 aCol;
${DRAW}
flat out float vLayer; out vec3 vP, vN; out vec2 vUV; out vec4 vC;
#if defined(RIVER) && defined(GROUND)
// a piece's ground has no corners of its own: the number of the corner says where it lies on the half-metre lattice, the height comes from the texture. The slope across the piece's border
// can only be taken from this side, so it is taken twice as carefully: both sides then find nearly the same, and the light runs through
uniform sampler2DArray tH; uniform sampler2DArray tMix; int wide_, slot_;
float at_(int x, int z) { return texelFetch(tH, ivec3(clamp(x, 0, wide_ - 1), z, slot_), 0).r; }
#endif
void main() {
#if defined(RIVER) && defined(GROUND)
  uvec4 D = ENTRY; slot_ = int(D.x & 255u); wide_ = int(D.x >> 8); int x = min(gl_VertexID & 1023, wide_ - 1), z = gl_VertexID >> 10; float h = at_(x, z); vLayer = 0.; vUV = vec2(0.); vC = texelFetch(tMix, ivec3(x, z, slot_), 0);
  float sx = at_(x + 1, z) - at_(x - 1, z), sz = z == 0 ? 4. * at_(x, 1) - 3. * h - at_(x, 2) : z == ROWS ? 3. * h - 4. * at_(x, ROWS - 1) + at_(x, ROWS - 2) : at_(x, z + 1) - at_(x, z - 1); vec3 p = vec3(float(x) * .5, h, float(z) * .5), n = normalize(vec3(-sx, 1., -sz));
#else
  uvec4 D = ENTRY; vec3 p = aPos, n = aNor.xyz; vLayer = float(D.x); vUV = aUV; vC = aCol;
#endif
#ifdef RIVER
  p.xz += uintBitsToFloat(D.zw);
#endif
#ifdef SHADOW
  vP = p; vN = n; vec2 q = (p.xz - uMapY.zw * p.y) * uMap.xy + SUNSPOT; gl_Position = vec4(q * 2. - 1., (1. - (p.y - uMapY.x) * uMapY.y) * 2. - 1., 1.);
#else
#ifndef GROUND
  float s = aCol.a * uMisc.z; p += s * vec3(.05, 0., .04) * sin(uCam.w * .7 + aPos.x * .5 + aPos.y * .35);      // hanging vines
#endif
#ifndef RIVER
  if ((D.y & 1u) != 0u) { p.x = 2. * uEdge.x * uEdge.y - p.x; n.x = -n.x; } if ((D.y & 2u) != 0u) { p.z = 2. * uEdge.x * uEdge.z - p.z; n.z = -n.z; }
#endif
  vP = p; vN = n; gl_Position = uVP * vec4(p, 1.);
#endif
}`;
export const solidFS = /* glsl */`void main() {}`;

const SURF = /* glsl */`
uniform sampler2DArray tSurf, tSurfN; uniform sampler2D tNoise, tMoss; uniform vec4 uTile[3];      // metres one repeat covers, per layer
float tileOf(int l) { return l < 4 ? uTile[0][l] : l < 8 ? uTile[1][l - 4] : uTile[2][l - 8]; }
struct Mat { vec3 c; float h; vec2 n; float r, ao; };
`;
export const barkFS = /* glsl */`
flat in float vLayer; in vec3 vP, vN; in vec2 vUV; in vec4 vC;
${SURF}${PER}
void main() {
  fade(vP);
#ifdef SNOWLINE
  FROST(vP, texture(tNoise, vP.xz * PATCH).r)
#endif
  int l = int(vLayer + .5); vec2 uv = vUV / tileOf(l), dx = dFdx(uv), dy = dFdy(uv); vec4 d, m; vec3 c, n; float wet, e, up;
  vec4 no = texture(tNoise, vUV * vec2(.21, .13) + vLayer * .37), nf = texture(tNoise, vUV * 1.7), n3 = texture(tNoise, vP.xz * PER(.043) + vP.y * .031);
  vec3 N = normalize(vN), v = uCam.xyz - vP; if (dot(N, v) < 0. && !gl_FrontFacing) N = -N; mat3 F = frameOf(N, vP, vUV); up = N.y * .5 + .5;
  float pick = texture(tNoise, vUV * vec2(.17, .23) + vLayer * .19).b, tile = tileOf(l);      // (every look that leaves its level to the card stands out here: inside a branch the card would work out the whole branch for every pixel)
#ifdef STONE
  if (l < 6) {
#endif
    // two copies of the scan, shifted, swapped in ragged patches along the relief: no two metres of trunk alike
    vec3 at = vec3(uv, vLayer), at2 = vec3(uv + vec2(.37, .61), vLayer); vec4 d2 = textureGrad(tSurf, at2, dx, dy); d = textureGrad(tSurf, at, dx, dy); float sw = smoothstep(-.08, .08, (pick - .5) * 1.4 + (d2.a - d.a) * .5); d = mix(d, d2, sw);
    m = mix(textureGrad(tSurfN, at, dx, dy), textureGrad(tSurfN, at2, dx, dy), sw);
    // the same bark again, larger and turned a little, only for its light and dark: hides the repeat
    float big = lum(textureLod(tSurf, vec3(uv.yx * vec2(.31, -.27) + .4, vLayer), 4.).rgb) / .16; c = d.rgb * mix(1., clamp(big, .5, 1.8), .4) * mix(.62, 1.25, no.g);
    c = mix(vec3(lum(c)), c, .62); c *= mix(vec3(1.04, .97, .88), vec3(.88, .98, .92), n3.b);
    wet = clamp(vC.b * 1.1 + (no.r - .55) * .8 - d.a * .25, 0., 1.); n = bump(m.xy, 1.35);
    // moss: sits on top of things and in the cracks, grows in patches, and thins out in a ragged edge that follows the bark's relief
    float mo = vC.g * 1.55 + (no.a - .5) * .9 + (up - .5) * .55 + (nf.g - .5) * .5 - .12; e = smoothstep(.42, .60, mo - (d.a - .5) * .38);
#ifdef STONE
  } else {
    // what people built, and rock: one copy only, or the courses would tear; what hides the repeat is weather, in large soft patches. Near by the joints lie deeper than the faces (parallax)
    bool poured = l == 10; float far = length(v); vec3 at = vec3(uv, vLayer);
    if (far < 16.) { vec3 t = v / far; vec2 s = vec2(dot(t, F[0]), dot(t, F[1])) / max(dot(t, N), .32) * (poured ? .010 : .040) / tile * smoothstep(16., 9., far); for (int j = 0; j < 2; j++) at.xy = uv + s * (textureGrad(tSurf, at, dx, dy).a - .62); }
    d = textureGrad(tSurf, at, dx, dy); m = textureGrad(tSurfN, at, dx, dy); n = bump(m.xy, poured ? 1.1 : 1.8);
    // old stone is not one colour: paler where it dries, darker and greener where water stays; grey and ochre crusts come on top (below)
    c = d.rgb * mix(.70, 1.22, smoothstep(.2, .8, n3.g * .6 + no.g * .4)) * mix(vec3(1.05, .98, .90), vec3(.90, .98, .93), n3.b) * (poured ? 1.2 : .92);
    // water runs down from sills and ledges (the blue byte) in streaks, and stands in the joints: dark, and it shines
    float run = textureGrad(tNoise, vec2(vUV.x * .61 + no.r * .08, vUV.y * .045), dx * tile * vec2(.61, .045), dy * tile * vec2(.61, .045)).a; wet = clamp(vC.b * (.55 + 1.3 * run) + (no.r - .62) * .6 - (d.a - .5) * (poured ? .2 : .7) + (poured ? 0. : .06), 0., 1.);
    // moss comes in the joints first, then over what faces up: tops, sills, ledges
    float mo = vC.g * 1.6 + (no.a - .5) * .8 + (up - .5) * 1.25 + (nf.g - .5) * .45 - .14; e = smoothstep(.42, .60, mo - (d.a - .5) * (poured ? .5 : 1.3));
  }
#endif
  if (WINTER > 0.) e *= 1. - .35 * WINTER;      // moss in winter: thinner, and dull (below)
  float lichen = smoothstep(.62, .74, n3.r * .6 + nf.r * .45) * (1. - e) * (1. - wet) * .55;
#ifdef STONE
  if (l >= 6) lichen = smoothstep(.56, .76, n3.r * .7 + no.b * .4 + (d.a - .5) * .25) * (1. - e) * (1. - wet) * .38;      // on stone: crusts in broad pale blotches on the faces, not the bark's small scales
#endif
  c = mix(c, vec3(.30, .33, .25) * (.6 + .7 * nf.a), lichen);
  float r = mix(m.a, .34, wet * .75); c *= mix(1., .42, wet);
  // the moss itself: small cushions of fine fronds, dark between them, a few going brown
  vec4 k1 = texture(tMoss, vUV * 2.3), k2 = texture(tMoss, vUV.yx * .83 + .3); float mh = k1.b * (.55 + .45 * k2.b); vec3 mc = mix(vec3(.018, .026, .006), vec3(.092, .128, .026), mh * mh * 1.5) * mix(.6, 1.35, no.b) * mix(.75, 1.2, k1.a); mc = mix(mc, mc * vec3(1.45, 1.05, .8), smoothstep(.5, .85, n3.a) * .7);
  vec2 mg = (k1.xy - .5) * 2. + (k2.yx - .5) * 1.4; vec3 mn = normalize(vec3(mg + n.xy * .3, 1.));
#ifdef STONE
  if (l >= 6) mc *= vec3(.74, .80, .74);
#endif
  if (WINTER > 0.) mc *= mix(vec3(1.), vec3(.62, .66, .60), WINTER);
  c = mix(c, mc, e); n = normalize(mix(n, mn, e)); r = mix(r, .93, e); float ao = mix(m.b, mix(.35, 1., mh), e) * vC.r, tr = e * .34; vec3 nw = normalize(F * n);
  if (WINTER > 0.) {
    // snow lies on what faces up, deepest in the furrows and on moss, which holds it: a white back on every limb, root and ledge. A trunk stays dark; only its weather side keeps some, driven into the bark
    vec4 g = textureGrad(tSurfN, vec3(vUV * .9, 8.), dx * tile * .9, dy * tile * .9); float lie = N.y * .85 + nw.y * .3 + (no.a - .5) * .14 + (nf.g - .5) * .12 + vC.g * .15 - (d.a - .5) * .35, stick = (dot(N.xz, vec2(-.62, -.78)) * .5 + .5) * .55 + (.5 - d.a) * (l < 6 ? 1.1 : .5) + (no.b - .5) * .5 + (nf.a - .5) * .2;
    lie -= smoothstep(9., 30., length(fwidth(N)) / max(length(fwidth(vP)), 1e-5)) * .32;      // (how fast the normal turns is one over the radius: a thin liana holds a thread of snow, not a white pipe)
    float s = max(smoothstep(.30, .52, lie), smoothstep(.74, .90, stick) * .9 * smoothstep(-.25, .1, N.y)) * WINTER * fell(vP); c *= mix(1., l < 6 ? .74 : .9, WINTER) * (1. - .5 * smoothstep(0., .5, s) * (1. - s));      // (the bark is wet and dark, and darker under the snow's edge: it has some thickness)
    c = mix(c, vec3(.80, .84, .90) * (.86 + .18 * g.b), s); r = mix(r, .8, s); ao = mix(ao, 1., s * .7); tr = mix(tr, .34, s); nw = normalize(mix(nw, normalize(N + vec3(0., .45, 0.) + F * vec3((g.xy - .5) * .7, 0.)), s));
  }
  put(c, ao, nw, clamp(r, .2, 1.), tr);
}`;

export const groundFS = /* glsl */`
flat in float vLayer; in vec3 vP, vN; in vec2 vUV; in vec4 vC;
${SURF}${PER}
#ifdef RIVER
#define REPEATS(l)
#define SPAN(m) PER(1. / m)
#define LEAVES x * PER(1. / tileOf(3))
#define MUD x * PER(1.13 / tileOf(4)) + .18
#define EARTH x * PER(.91 / tileOf(5)) + .36
#define DRIFT x * PER(1.07 / tileOf(8)) + .52
#else
#define DRIFT x * 1.07 + 5.
#define REPEATS(l) x /= tileOf(l);
#define SPAN(m) 1.
#define LEAVES x
#define MUD x * 1.13 + 7.
#define EARTH x * .91 + 3.
#endif
// one layer without a visible repeat: two shifted copies, chosen by slow noise, blended along the relief
vec2 slide;      // how far a pit of full depth moves sideways as seen from here (parallax), 0 far away
Mat lay(int l, vec2 x, float k) {
  REPEATS(l) float f = fract(k * 9.), i = floor(k * 9.); vec2 a = fract(sin(vec2(3., 7.) * i) * 43.17), b = fract(sin(vec2(3., 7.) * (i + 1.)) * 43.17), dx = dFdx(x), dy = dFdy(x); float L = float(l);
  if (slide.x != 0.) { vec2 s = slide / tileOf(l), o = f < .5 ? a : b, p = x; for (int j = 0; j < 3; j++) p = mix(p, x + s * (textureGrad(tSurf, vec3(p + o, L), dx, dy).a - .55), .75); x = p; }
  if (f < .3 || f > .7) { vec3 at = vec3(x + (f < .5 ? a : b), L); vec4 d = textureGrad(tSurf, at, dx, dy), m = textureGrad(tSurfN, at, dx, dy); return Mat(d.rgb, d.a, m.xy * 2. - 1., m.a, m.b); }
  vec4 A = textureGrad(tSurf, vec3(x + a, L), dx, dy), B = textureGrad(tSurf, vec3(x + b, L), dx, dy); f = (f - .3) * 2.5; float w = smoothstep(0., 1., f + (B.a - A.a) * 1.6 * f * (1. - f) * 2.);
  vec4 C = textureGrad(tSurfN, vec3(x + a, L), dx, dy), E = textureGrad(tSurfN, vec3(x + b, L), dx, dy); vec4 d = mix(A, B, w), m = mix(C, E, w); return Mat(d.rgb, d.a, m.xy * 2. - 1., m.a, m.b);
}
#if defined(RIVER) || defined(ROCK)
// rock, laid on from the side (s: how much of it from the east, how much from the south), so that it isn't drawn out down a wall. dn: what its relief does to the normal
Mat wall(int l, vec2 s, vec3 N, float k, out vec3 dn) {
  float e = SPAN(2.8); Mat a, b; a = b = Mat(vec3(0.), 0., vec2(0.), 0., 0.); if (l == 7) e = SPAN(3.1); if (s.x > .04) a = lay(l, vec2(vP.z, -vP.y) * e, k); if (s.y > .04) b = lay(l, vec2(vP.x, -vP.y) * e + .43, k); s = step(.04, s) * s; s /= s.x + s.y;
  dn = (vec3(0., 0., 1.) - N * N.z) * a.n.x * s.x + (vec3(1., 0., 0.) - N * N.x) * b.n.x * s.y + (vec3(0., 1., 0.) - N * N.y) * (a.n.y * s.x + b.n.y * s.y); return Mat(a.c * s.x + b.c * s.y, a.h * s.x + b.h * s.y, vec2(0.), a.r * s.x + b.r * s.y, a.ao * s.x + b.ao * s.y);
}
#endif
void main() {
  fade(vP);
#ifdef SNOWLINE
  FROST(vP, texture(tNoise, vP.xz * PATCH).r)
#endif
  vec2 x = vP.xz; vec3 N = normalize(vN), v = uCam.xyz - vP; float far = length(v), steep = 0.;
  vec4 n0 = texture(tNoise, x * PER(.017)), n1 = texture(tNoise, x * PER(.11) + .3), n2 = texture(tNoise, x * PER(.73));
  vec4 w = vC; w += (n1 - .5) * .45 + (n2 - .5) * .25; w = clamp(w, 0., 1.); w.a = clamp(vC.a + (n1.a - .5) * .3, 0., 1.);
  float k = texture(tNoise, x * PER(.031)).g, near = smoothstep(9., 3., far); slide = near > 0. ? -v.xz / far / max(v.y / far, .28) * .055 * near : vec2(0.);
  // litter lies on mud, moss and seedlings grow through both: whichever is higher wins. A layer that can't win here isn't read at all.
  vec3 base = vec3(w.r * 1.1, w.g * .95 + .12, w.b * 1.15 - .12), rise = vec3(.55, .35, .5); float floor_ = max(base.x, max(base.y, base.z)) - .16; Mat a, b, c; a = b = c = Mat(vec3(0.), 0., vec2(0.), 1., 1.);
#if defined(RIVER) || defined(ROCK)
  steep = smoothstep(.80, .60, N.y + (n1.g - .5) * .26 + (n2.r - .5) * .1); if (steep > .99) base = vec3(-9., -9., 0.), floor_ = 1.;
#endif
  // winter. How much snow lies here: all over, but none on what is steep, little at the feet of the big trees (the moss byte: there the crowns catch it) and thin at the water's edge; under the ice it ends.
  // Over 1: so deep that nothing shows through, and what is beneath is not read at all
  float snow = 0., tr = 0.; vec2 gx = dFdx(x) * PER(.11), gy = dFdy(x) * PER(.11);
  if (WINTER > 0.) { float dy = vP.y - uUV.z; snow = (1.5 - smoothstep(.50, .95, w.b) * .95 - smoothstep(.45, .02, dy) * .5 + (n0.r - .5) * .3 + (n1.a - .5) * .2) * smoothstep(.52, .76, N.y + (n1.g - .5) * .2) * smoothstep(-.05, .0, dy) * (1. - steep) * WINTER * fell(vP); if (snow > 1.2) base = vec3(-9., -9., 0.), floor_ = 1.; }
  if (base.x + rise.x > floor_) a = lay(3, LEAVES, k); if (base.y + rise.y > floor_) b = lay(4, MUD, k); if (base.z + rise.z > floor_) c = lay(5, EARTH, k);
  float ha = base.x + a.h * rise.x, hb = base.y + b.h * rise.y, hc = base.z + c.h * rise.z, top = max(ha, max(hb, hc)) - .16; vec3 g = max(vec3(ha, hb, hc) - top, 0.); g /= g.x + g.y + g.z;
  // the scans were made in dry daylight; a rainforest floor is darker, browner and wet
  vec3 ca = mix(vec3(lum(a.c)), a.c, .52) * vec3(.375, .325, .255), cb = mix(vec3(lum(b.c)), b.c, .7) * vec3(.36, .31, .24), cc = mix(vec3(lum(c.c)), c.c, .62) * vec3(.36, .45, .29);
  // litter lies in drifts and rots in patches: strong light and dark from a hand's width to a few metres, which is what the eye still sees from the air
  float drift = texture(tNoise, x * PER(.37) + .6).b, crumb = texture(tNoise, x * PER(3.1)).g; ca *= mix(.5, 1.45, smoothstep(.25, .75, n1.g)) * mix(.45, 1.45, crumb) * mix(.6, 1.35, smoothstep(.3, .7, drift)); cb *= mix(.6, 1.3, drift); vec3 col = ca * g.x + cb * g.y + cc * g.z; col *= mix(.68, 1.22, n0.g) * mix(vec3(1.08, .98, .86), vec3(.92, 1., .96), n0.b);
  vec2 nn = a.n * g.x * 1.25 + b.n * g.y + c.n * g.z * 1.1; float ao = dot(g, vec3(a.ao, b.ao, c.ao)), r = dot(g, vec3(a.r, b.r, c.r)), h = dot(g, vec3(a.h, b.h, c.h));
  vec3 dn = vec3(0.);
#if defined(RIVER) || defined(ROCK)
  if (steep > 0.) {
    slide = vec2(0.); vec2 s = pow(abs(N.xz), vec2(6.)); s /= s.x + s.y; float side = dot(vP.xz, vec2(.71, .71)), kk = texture(tNoise, vec2(side * PER(.021), vP.y * .035)).g, big = texture(tNoise, vec2(side * PER(.04) + .3, vP.y * .06)).r, stain = texture(tNoise, vec2(side * PER(.11) + (big - .5) * .22, vP.y * .03 + big * .1)).b, streak = texture(tNoise, vec2(side * PER(.47) + (big - .5) * .5, vP.y * .07)).a;          // (big bends them, so that they don't stand in rows)
    // bare stone where it stands steep and dry, the overgrown kind low down, on the ledges and in patches
    float old = smoothstep(.42, .60, big + (4. - vP.y) * .022 + (N.y - .3) * .55 + (stain - .5) * .35); vec3 da = vec3(0.), db = vec3(0.); Mat p, q; p = q = Mat(vec3(0.), 0., vec2(0.), 0., 0.); if (old < .98) p = wall(6, s, N, kk, da); if (old > .02) q = wall(7, s, N, kk, db); old = clamp(old + (q.h - p.h) * 1.4 * old * (1. - old) * 2., 0., 1.);
    vec3 rock = mix(p.c, q.c, old) * mix(.72, 1.25, big) * mix(.55, 1.1, smoothstep(.28, .62, stain)) * mix(.84, 1.08, streak); float rh = mix(p.h, q.h, old), on = clamp(steep * 1.7 - .35 + (rh - h) * .5, 0., 1.);
    col = mix(col, rock, on); r = mix(r, mix(mix(p.r, q.r, old), .34, smoothstep(.45, .25, stain) * .8), on); ao = mix(ao, mix(p.ao, q.ao, old), on); h = mix(h, rh, on); nn *= 1. - on; dn = mix(da, db, old) * on * 1.25; w.a *= 1. - .75 * on;
  }
#endif
  float wet = clamp(w.a * 1.25 - .15 + (.5 - h) * .5, 0., 1.); col *= mix(1., .45, wet); r = mix(r, mix(.42, .16, smoothstep(.6, 1., wet)), wet * .9); nn *= 1. - .55 * smoothstep(.7, 1., wet);
  if (snow > 0.) {
    // it fills the hollows of what it lies on first. Its own grain from the scan; its drifts are only shading (two more looks at the slow noise say which way they lean), and near by a crystal here and there mirrors the sun
    Mat s = lay(8, DRIFT, k); float on = smoothstep(0., 1., (snow - .5) * 2. + (.5 - h) * .8), e = .7; vec2 lean = vec2(textureGrad(tNoise, (x + vec2(e, 0.)) * PER(.11) + .3, gx, gy).g, textureGrad(tNoise, (x + vec2(0., e)) * PER(.11) + .3, gx, gy).g) - n1.g;
    vec3 sc = min(s.c * 2.2, vec3(.93)) * vec3(.97, .99, 1.03) * mix(vec3(.60, .56, .50), vec3(1.), smoothstep(.35, .95, on) * smoothstep(-.02, .30, vP.y - uUV.z + (n2.g - .5) * .2));      // thin snow and the water's edge are dirty
    col = mix(col, sc, on); r = mix(r, mix(s.r, .78, .5), on); ao = mix(ao, mix(s.ao, 1., .6), on); nn = mix(nn, s.n * 1.5, on); dn = dn * (1. - on) - vec3(lean.x, 0., lean.y) * 1.7 * on; tr = on * .34;
    float glint = step(.993, fract(sin(dot(floor(x * 160.), vec2(12.9898, 78.233))) * 43758.5453)) * smoothstep(7., 2.5, far) * step(.9, on); if (glint > 0.) { r = mix(r, .13, glint); dn += (vec3(n2.r, .5, n2.a) - .5) * 1.1 * glint; }
  }
  float under =clamp((uUV.z - vP.y) * 3., 0., 1.); col *= mix(vec3(1.), vec3(.55, .50, .38), under); r = mix(r, .9, under);
  // world-aligned uv: the tangent frame is simply east and south
  vec3 T = normalize(vec3(1., 0., 0.) - N * N.x), B = normalize(vec3(0., 0., 1.) - N * N.z); vec3 n = normalize(N + (T * nn.x - B * nn.y) * mix(1.15, .5, smoothstep(20., 60., far)) + dn);
  put(col, mix(ao, 1., .15), n, clamp(r, .12, 1.), tr);
}`;

// a few leaves always on their way down: small quads from nothing but their number
export const fallVS = /* glsl */`
out vec2 vQ; out vec3 vN, vP; flat out float vR;
#ifdef RIVER
const float B = 25.6;      // ten boxes to 256 m
#else
const float B = 26.;
#endif
float h1(float n) { return fract(sin(n * 91.345) * 47453.545); }
void main() {
  int id = gl_VertexID / 6, c = gl_VertexID % 6; float i = float(id), t = uCam.w, r = h1(i + 1.); vec2 q = vec2(c == 1 || c == 2 || c == 4 ? 1. : -1., c == 2 || c == 4 || c == 5 ? 1. : -1.);
  vec3 p = vec3(h1(i + 11.), h1(i + 23.), h1(i + 37.)) * B; p.y -= t * (.55 + .5 * r); p.xz += vec2(sin(t * 1.1 + r * 40.), cos(t * .9 + r * 70.)) * .35; p = uCam.xyz + mod(p - uCam.xyz, B) - B * .5;
  float a = t * (1.2 + 2. * r) + r * 30., b = t * (.8 + r) + r * 9.; vec3 x = vec3(cos(a), .35 * sin(b), sin(a)), y = normalize(vec3(-sin(a) * .7, .7 * cos(b), cos(a) * .7)); x = normalize(x); float s = .028 + .03 * h1(i + 51.);
  vQ = q; vN = normalize(cross(x, y)); vR = r; p += (x * q.x * .55 + y * q.y) * s; vP = p; gl_Position = uVP * vec4(p, 1.);
}`;
export const fallFS = /* glsl */`
in vec2 vQ; in vec3 vN, vP; flat in float vR;
void main() { float w = (1. - vQ.y * vQ.y) * (.75 - .25 * vQ.y); if (abs(vQ.x) > w) discard; vec3 n = dot(vN, uCam.xyz - vP) < 0. ? -vN : vN; put(mix(vec3(.16, .085, .03), vec3(.22, .19, .05), vR) * (.75 + .25 * step(.06, abs(vQ.x))), 1., n, .55, .67); }`;

// real leaves on the ground near the camera, curled and tilted, so that the forest floor has an edge and a shadow and isn't a printed carpet. Where they lie comes from
// their place in the world, never from the camera: they are always the same leaves.
export const litterVS = /* glsl */`
out vec2 vQ; out vec3 vN, vP; flat out vec4 vR; const int W = 84;
#ifdef SNOWLINE
uniform sampler2D tNoise;
#endif
#ifdef RIVER
uniform sampler2DArray tH; uniform sampler2DArray tMix; uniform vec4 uNear[3]; const float C = 256. / 1347.;      // the piece round the camera and its neighbours, the one with the largest z first: place x, z, slot (below 0: not there), points across
vec4 piece(vec2 x) { return uNear[clamp(1 - int(floor((x.y - uNear[1].y) * 2. / float(ROWS))), 0, 2)]; }
vec3 lattice(vec2 x, vec4 P) { return vec3((clamp((x - P.xy) * 2., vec2(0.), vec2(P.w - 1., float(ROWS))) + .5) / vec2(1024., 128.), P.z); }
float hAt(vec2 x) { return textureLod(tH, lattice(x, piece(x)), 0.).r; }
#define MIX textureLod(tMix, lattice(x, piece(x)), 0.)
#define LEAF (c - 1347 * ivec2(floor(vec2(c) / 1347.)))
#else
uniform sampler2D tH, tMix; uniform vec4 uGrid; const float C = .19;      // x0, z0, 1 / step, points a side
float hAt(vec2 x) { return textureLod(tH, ((x - uGrid.xy) * uGrid.z + .5) / uGrid.w, 0.).r; }
#define MIX textureLod(tMix, ((x - uGrid.xy) * uGrid.z + .5) / uGrid.w, 0.)
#define LEAF c
#endif
vec4 h4(ivec2 c, int k) { uvec4 v = uvec4(uint(c.x) * 73856093u ^ uint(c.y) * 19349663u, uint(k) * 83492791u, uint(c.x + 7919), uint(c.y + 104729)); v = v * 1664525u + 1013904223u; v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z; v ^= v >> 16u; v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z; return vec4(v & 0xffffu) / 65535.; }
void main() {
  int id = gl_InstanceID % (W * W), layer = gl_InstanceID / (W * W); vec2 f = normalize(uRZ.xz + 1e-4); ivec2 c = ivec2(floor((uCam.xz + f * 6.2) / C)) - W / 2 + ivec2(id % W, id / W); vec4 a = h4(LEAF, layer), b = h4(LEAF, layer + 31); vec2 x = (vec2(c) + a.xy) * C;
#ifdef RIVER
  if (piece(x).z < 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
#endif
  float d = distance(x, uCam.xz), y = hAt(x);
  vec4 m = MIX; float s = mix(.020, .062, b.x * b.x) * smoothstep(13.5, 9., length(vec3(d, uCam.y - y, 0.)));
#ifdef SNOWLINE
  FROST(vec3(x.x, y, x.y), textureLod(tNoise, x * PATCH, 0.).r) s *= step(gFrost, .12);      // no brown leaves on the snow: they end where its first patches begin
#endif
  if (a.z > .10 + m.r * 1.15 || s <= 0. || y < uUV.z + .01) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 N = normalize(vec3(y - hAt(x + vec2(.25, 0.)), .25, y - hAt(x + vec2(0., .25)))); float w = a.w * 6.2832; vec3 t = normalize(vec3(cos(w), 0., sin(w)) - N * dot(N, vec3(cos(w), 0., sin(w)))), u = cross(N, t), n = normalize(N + (t * (b.y - .5) + u * (b.z - .5)) * 1.1); t = normalize(t - n * dot(n, t)); u = cross(n, t);
  // two halves folded along the middle rib, bent along the length
  int q = gl_VertexID % 6, side = gl_VertexID / 6; vec2 e = vec2(q == 1 || q == 2 || q == 4 ? 1. : 0., q == 2 || q == 4 || q == 5 ? 1. : -1.); e.x *= side == 0 ? 1. : -1.; float fold = .15 + .55 * b.w, curl = (b.y - .35) * .6; vec3 p = t * e.y + u * e.x * .62 + n * (abs(e.x) * fold * .5 + e.y * e.y * curl);
  vP = vec3(x.x, y + .004 + s * .22, x.y) + p * s; vN = normalize(n - u * sign(e.x) * fold * .8 - t * e.y * curl); if (abs(e.x) < .5) vN = n; vQ = e; vR = vec4(b.x, a.z, b.w, m.a); gl_Position = uVP * vec4(vP, 1.);
}`;
export const litterFS = /* glsl */`
uniform sampler2D tNoise; in vec2 vQ; in vec3 vN, vP; flat in vec4 vR;
void main() {
  float w = (1. - pow(abs(vQ.y), 2.2)) * (.92 - .28 * vQ.y); if (abs(vQ.x) > w * mix(.42, 1., fract(vR.z * 7.3))) discard; vec3 n = normalize(vN); if (dot(n, uCam.xyz - vP) < 0.) n = -n; float k = fract(vR.y * 57.3 + vR.z * 13.7);
  vec3 c = k < .42 ? vec3(.066, .044, .027) : k < .68 ? vec3(.098, .066, .036) : k < .84 ? vec3(.038, .028, .020) : k < .96 ? vec3(.128, .096, .056) : vec3(.066, .078, .024); c *= .6 + .8 * fract(vR.z * 31.); c *= .75 + .4 * texture(tNoise, vQ * .06 + vR.yz).g; float rib = smoothstep(.09, .03, abs(vQ.x)) + .35 * smoothstep(.4, .5, abs(fract((vQ.y + abs(vQ.x) * .7) * 4.) - .5)); c *= 1. + .28 * rib;
  put(c * mix(.8, .5, vR.w), .55 + .45 * abs(vQ.x), n, mix(.85, .58, clamp(vR.w + step(.85, vR.x) * .4, 0., 1.)), 0.);
}`;

export { OUT, DRAW };
