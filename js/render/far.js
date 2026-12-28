// Canopy — js/render/far.js: the wide view above the trees, up the river only. Real trees stand as far as the forest is drawn (130 m). From there on every crown is a picture of a real one, taken once from
// 64 sides, to 520 m; under and beyond those the canopy is a rough blanket over the land, with the same crowns laid out on it, as far as ridges 5 km away. Below the crowns none of this is drawn: stage.hi
// says how much of the wide view there is (0 under the trees, 1 above them), and while it grows the mist that ends the view down there gives way.
//   const F = new Far(g, rolling); F.setAssets(A); await F.begin(R, x, z)      once a frame: F.tend(x, z, O)      F.landed(slot)      F.draw(planes, eye, O)
// Its pixels are marked in the G-buffer by a roughness below .11, which nothing else has: ten times that is how much sun gets there. light.js lights them without asking the sun map.
import { FRAME, TOOLS, FULL_VS } from './glsl.js';
import { OUT } from './forest-glsl.js';
import { hash } from '../grow/hash.js';
import { Wide } from '../grow/wide.js';
import { LONG } from './rolling.js';
import { ROW } from './pack.js';

const NEAR = [160, 8], BROAD = [320, 40];          // the land in two sheets that wrap round: points to a side, metres between them. Both sizes are whole numbers of 256 m, the step in which the origin moves
const STEPS = [4, 8, 16, 40], N = 256, Q = 32;          // the blanket: squares round the eye, each with N x N meshes so many metres wide, drawn in blocks of Q
const V = 8, SIDE = 160, KINDS = 4;          // the pictures: V x V sides of KINDS trees, SIDE pixels each
const STRIPS = 9, COMING = 1.2, MOST = 6000;          // crowns are kept for so many pieces before and behind; seconds in which a real one takes the place of a guess
const TILE = 256, TEXELS = 1024, TALL = 36.5;          // the blanket's pattern: metres after which it repeats, pixels; how high over the ground it lies: where the crowns end

const HO = /* glsl */`vec2 hoE(vec3 d) { d.y = max(d.y, .02); vec2 p = d.xz / (abs(d.x) + d.y + abs(d.z)); return vec2(p.x + p.y, p.x - p.y) * .5 + .5; }
vec2 cell(vec2 q, ivec2 v, int c) { return ((vec2(v) + clamp(q * .5 + .5, .01, .99)) / ${V}. + vec2(c & 1, c >> 1)) * .5; }
vec3 tinted(vec3 c, float t) { c *= mix(vec3(.66, .78, .78), vec3(1.10, 1.02, .70), t); return t > .965 ? mix(c, vec3(dot(c, vec3(.2126, .7152, .0722))) * vec3(1.7, 1.10, .7), .45) : c; }      // no two trees the same green; one in thirty has young red leaves
`;
const HEIGHTS = /* glsl */`uniform sampler2D tNear, tBroad, tTileB; uniform vec4 uOff;
vec4 nearAt(vec2 x) { return textureLod(tNear, ((x + uOff.xy) / ${NEAR[1]}. + .5) / ${NEAR[0]}., 0.); } float broadAt(vec2 x) { return textureLod(tBroad, ((x + uOff.zw) / ${BROAD[1]}. + .5) / ${BROAD[0]}., 0.).r; }
`;
// ---- the pictures
const shrinkFS = /* glsl */`in vec2 vUV; uniform sampler2D tA, tN; layout(location = 0) out vec4 a; layout(location = 1) out vec4 b; vec3 octD(vec2 e) { e = e * 2. - 1.; vec3 n = vec3(e, 1. - abs(e.x) - abs(e.y)); float t = max(-n.z, 0.); n.x += n.x >= 0. ? -t : t; n.y += n.y >= 0. ? -t : t; return normalize(n); }
uniform vec4 uAt; void main() { a = b = vec4(0.); for (int i = 0; i < 4; i++) { ivec2 p = (ivec2(gl_FragCoord.xy) - ivec2(uAt.xy)) * 2 + ivec2(i & 1, i >> 1); vec4 c = texelFetch(tA, p, 0); if (c.a <= 0.) continue; a += vec4(c.rgb, 1.) * .25; b += vec4(.5 + .5 * octD(texelFetch(tN, p, 0).xy), c.a) * .25; } }`;          // colour, normal and shade times how much is covered
const crownVS = FRAME + HO + /* glsl */`
layout(location = 0) in vec4 aT; layout(location = 1) in vec4 aU; uniform vec4 uShift, uKind[${KINDS}]; out vec2 vQ; out vec3 vP; flat out vec4 vF, vG; flat out vec3 vD, vX, vY; flat out vec2 vS;      // vS: how much snow the tree carries (whole trees turn white one after the other as it gets colder), and whether it is a conifer
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; int fl = int(aU.x), id = fl & 3; bool cone = (fl & 8) != 0; vec4 o = uKind[id]; float s = aT.w / o.x, R = uVolO.w;
  // a fir or a pine is no picture but a spire drawn by sums (crownFS): as wide as the tree's lowest boughs reach (a crown of the lattice beyond the river's wood was told as wide as a leaf tree's), and as tall as a fir's crown of that width is, js/grow/conifers.js: its height from its width, and 63% of that
  float cr = aT.w > 7. ? 4.4 + (aT.w - 9.5) * .27 : aT.w, ch = clamp((cr - 3.1) / .055, 20., 34.) * .315; vec3 C = vec3(aT.x + uShift.x, aT.y - (cone ? ch : o.z * s), aT.z + uShift.y), d = uCam.xyz - C; float l = length(d); d /= l;
  float age = clamp((uShift.z - abs(aU.w)) / ${COMING}, 0., 1.), k = aU.w == 0. ? 1. : aU.w > 0. ? age : 1. - age; if ((fl & 4) == 0) k *= smoothstep(R - 26., R - 4., l); k *= 1. - smoothstep(430., 520., l); if (k <= 0. || l < 30.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 X = normalize(vec3(d.z, 0., -d.x) + vec3(1e-5, 0., 0.)), Y = cross(d, X); float c = cos(aU.y), w = sin(aU.y); vD = d; vX = X; vY = Y; vQ = q; vF = vec4(hoE(vec3(c * d.x - w * d.z, d.y, w * d.x + c * d.z)) * ${V - 1}., k, aU.z); vG = vec4(c, w, id, l); vS = vec2(max(smoothstep(0., .25, chill(C.z) * 1.25 - fract(aU.z * 7.31) * .8), uFar.w < 519. ? smoothstep(-35., 35., aT.y - ${TALL} - uFar.w + (fract(aU.z * 3.77) - .5) * 80.) : 0.), cone ? 1. : 0.);      // (cold where it stands, or above the snow line, as the blanket under it)
  if (cone) { vS.y = 1. + max(d.y, 0.); /* (and how steeply one looks down on it) */ vD = normalize(vec3(d.x, 0., d.z) + vec3(0., 0., 1e-5)); vY = vec3(0., 1., 0.); vP = C + X * q.x * cr * 1.08 + vY * q.y * ch + vD * 1.5; }      // (it stands upright and turns to the eye round its stem only: seen from above a tall tree is short)
  else vP = C + (X * q.x + Y * q.y) * o.y * s + d * 3.; gl_Position = uVP * vec4(vP, 1.);
}`;
const crownFS = FRAME + TOOLS + HO + OUT + /* glsl */`
in vec2 vQ; in vec3 vP; flat in vec4 vF, vG; flat in vec3 vD, vX, vY; flat in vec2 vS; uniform sampler2D tCrownA, tCrownN, tNoise;
void main() {
  float z = ignT(gl_FragCoord.xy); if (vF.z < z) discard;
  if (vS.y > .5) {      // a fir, by sums: a dark cone with a ragged outline (tiers of boughs, each wider than the one above, the stem a little crooked). Snow lies on it in blotches, more towards the top; stripes on every tier were a zebra
    float y = vQ.y * .5 + .5, base = 1. - y, u = y * (6. + 4. * fract(vF.w * 5.3)) + vF.w * 3., s = fract(u), bend = (fract(sin(floor(u) * 12.9898 + vF.w * 78.233) * 43758.5453) - .5) * .14, w = base * .82 + .15 * (1. - s) * sqrt(base) + .015, x = (vQ.x - bend * base) / w;
    if (abs(x) > .70 + .38 * fract(z * 3.77 + .2)) discard; float round_ = sqrt(max(1. - x * x, 0.)); vec4 m = texture(tNoise, vec2(vQ.x * .14, y * .52) + vF.w * vec2(7.3, 3.1)); vec3 n = normalize(vX * x * .8 + vD * round_ * .8 + vec3((m.b - .5) * .5, .45, (m.a - .5) * .5));
    vec3 col = vec3(.020, .036, .027) * mix(.75, 1.35, fract(vF.w * 9.1)) * mix(.6, 1.15, m.b); float tr = .25, look = clamp((vS.y - 1.) * 1.6, 0., 1.), lo = mix(.57, .48, look), on = vS.x * smoothstep(lo, lo + .22, m.a * .62 + m.r * .2 + y * mix(.28, .34, look) + round_ * .08 - s * .10); col = mix(col, vec3(.76, .80, .87), on * .85); if (on > .5) tr = 0.;      // (look: from above one sees the upper side of every bough, which is where the snow lies; from the side the real ones are dark with a little white, and so is this)
    put(col, mix(.30, 1., y) * mix(.55, 1., m.b), n, .1 * mix(.16, .98, smoothstep(.0, .75, y)) * mix(.5, 1., m.b), tr); return;
  }
  vec2 j = fract(vec2(z * 7.13 + .37, z * 13.7 + .61)); ivec2 v = ivec2(clamp(floor(vF.xy + .5 + (j - .5) * .45), vec2(0.), vec2(${V - 1}.))); vec2 uv = cell(vQ, v, int(vG.z)), dx = dFdx(vQ) / ${V * 5}., dy = dFdy(vQ) / ${V * 5}.;
  vec4 a = textureGrad(tCrownA, uv, dx, dy); if (a.a < .22 + .5 * fract(z * 3.77 + .2)) discard; vec4 b = textureGrad(tCrownN, uv, dx, dy); vec3 c = a.rgb / a.a; c *= c; float k = b.w / a.a, edge = smoothstep(.12, .62, k); vec3 n = b.xyz / a.a * 2. - 1.; n = vec3(vG.x * n.x + vG.y * n.z, n.y, -vG.y * n.x + vG.x * n.z);
  float r2 = min(1., dot(vQ, vQ)); vec3 sp = normalize((vX * vQ.x + vY * vQ.y + vD * sqrt(1. - r2)) * vec3(1., 1.9, 1.)); n = normalize(n * 2. + sp * .7); float low = clamp(sp.y * 1.25 + .25, .08, 1.);
  vec3 col = tinted(c, vF.w); float tr = .67;
  if (vS.x > 0.) { float on = vS.x * smoothstep(-.25, .45, n.y + (k - .5) * .5); col = mix(col * mix(vec3(1.), vec3(.60, .68, .66), vS.x), vec3(.76, .80, .87), on * .92); if (on > .5) tr = 0.; }      // snow on what of the crown looks up; the green under it dull and cold
  put(col, low * mix(.08, 1.12, edge * k + (1. - edge) * k * .5), n, .1 * mix(.14, .98, low) * smoothstep(.1, .72, k), tr);
}`;
// ---- the blanket's pattern: some three hundred of the crowns seen from above, on a square that joins on to itself
const patchVS = HO + /* glsl */`layout(location = 0) in vec4 aT; layout(location = 1) in vec4 aU; uniform vec4 uKind[${KINDS}]; out vec2 vQ; flat out vec4 vF;
void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; int k = gl_InstanceID % 9; float s = aT.w * uKind[int(aU.x)].y / uKind[int(aU.x)].x, c = cos(aU.y), w = sin(aU.y); vec2 p = aT.xz + vec2(k % 3 - 1, k / 3 - 1) * ${TILE}. + vec2(c * q.x + w * q.y, -w * q.x + c * q.y) * s; vQ = q; vF = vec4(aU.xyz, aT.y); gl_Position = vec4(p / ${TILE / 2}. - 1., 0., 1.); }`;
const patchFS = FRAME + TOOLS + HO + /* glsl */`in vec2 vQ; flat in vec4 vF; uniform sampler2D tCrownA, tCrownN; layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
void main() {
  vec2 uv = cell(vec2(vQ.x, -vQ.y), ivec2(4, 4), int(vF.x)); vec4 a = texture(tCrownA, uv); if (a.a < .35) discard; vec4 b = texture(tCrownN, uv); vec3 c = a.rgb / a.a, n = b.xyz / a.a * 2. - 1.; float r2 = min(1., dot(vQ, vQ)), h = vF.w - 7. * (1. - sqrt(1. - r2)), g = cos(vF.y), w = sin(vF.y);
  vec2 m = vec2(g * n.x + w * n.z, -w * n.x + g * n.z) * .8 + vec2(g * vQ.x + w * vQ.y, -w * vQ.x + g * vQ.y) * .55; o0 = vec4(sqrt(tinted(c * c, vF.z)), 1.); o1 = vec4(m * .4 + .5, clamp((h + 14.) / 20., 0., 1.), b.w / a.a * mix(1.05, .45, r2 * r2)); gl_FragDepth = clamp(1. - (h + 14.) / 20., 0., 1.);
}`;
// the same square for a wood of firs and pines: some two thousand spires seen from above, each a cone with a ragged hem, tall and short ones mixed. No pictures are needed for it
const spireVS = /* glsl */`layout(location = 0) in vec4 aT; layout(location = 1) in vec4 aU; out vec2 vQ; flat out vec4 vF;
void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; int k = gl_InstanceID % 9; vQ = q; vF = vec4(aT.w, aU.y, aU.z, aT.y); gl_Position = vec4((aT.xz + vec2(k % 3 - 1, k / 3 - 1) * ${TILE}. + q * aT.w) / ${TILE / 2}. - 1., 0., 1.); }`;
const spireFS = /* glsl */`in vec2 vQ; flat in vec4 vF; layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
void main() {
  float l = length(vQ), an = atan(vQ.y, vQ.x) + vF.y, hem = 1. - .09 * (.5 + .5 * cos(an * 7.)) - .07 * cos(an * 3. + vF.z * 9.), r = l / hem; if (r > 1.) discard; float h = vF.w - vF.x * 2.6 * r, tier = fract(r * 3.3 + vF.z);      // (2.6 m down for every metre out)
  o0 = vec4(sqrt(vec3(.024, .042, .031) * mix(.75, 1.3, vF.z)), 1.); o1 = vec4(vQ / max(l, 1e-3) * mix(.3, .6, r) * .4 + .5, clamp((h + 14.) / 20., 0., 1.), mix(1., .55, r) * mix(.7, 1., smoothstep(0., .35, tier))); gl_FragDepth = clamp(1. - (h + 14.) / 20., 0., 1.);
}`;
const layFS = /* glsl */`in vec2 vUV; uniform sampler2D tA, tN; layout(location = 0) out vec4 a; layout(location = 1) out vec4 b;
void main() { vec4 c = textureLod(tA, vUV, 0.), n = textureLod(tN, vUV, 0.); float k = c.a, h = n.z * 20., m = textureLod(tN, vUV, 5.).z * 20., q = textureLod(tN, vUV, 3.).z * 20.; float ao = clamp(.62 + (h - m) * .07, .12, 1.) * clamp(.9 + (h - q) * .16, .35, 1.1); a = vec4(mix(vec3(.13, .17, .09), c.rgb, k), mix(.12, min(1., ao * mix(.5, 1.05, n.w)), k)); b = vec4(mix(vec2(.5), n.xy, k), n.z, k); }`;
// ---- the blanket itself. uL: corner and width of its meshes; uHole: the smaller square inside it, which has finer ones: middle, up to where these are left out, and up to where they duck under those
// how much of the wood at a place is firs and pines, 0..1: firs() of js/grow/climate.js once more, from the band of the snow; where they begin they come in patches
const FIRS = /* glsl */`uniform sampler2D tNoise, tConeB;
float firsAt(vec2 x) { float f = smoothstep(uSnow.x - 1440., uSnow.y, -x.y) * (1. - smoothstep(uSnow.z, uSnow.w + 1440., -x.y)); return f <= 0. ? 0. : smoothstep(0., .2, f * 1.2 - textureLod(tNoise, (x + uFar.xy) * 31. / 8192., 0.).g); }
`;
const farVS = FRAME + HEIGHTS + FIRS + /* glsl */`uniform vec4 uL, uHole; out vec3 vP; out vec4 vG;
void main() {
  vec2 x = uL.xy + vec2(gl_VertexID % ${N + 1}, gl_VertexID / ${N + 1}) * uL.z, r = abs(x - uCam.xz), g; float q = clamp((max(r.x, r.y) - 520.) / 90., 0., 1.), d = length(r), h, e = 6.; vec4 n = q < 1. ? nearAt(x) : vec4(0., 999., 1., 0.); const vec2 k = vec2(${BROAD[1]}., 0.), l = vec2(${NEAR[1]}., 0.);
  h = broadAt(x); g = vec2(broadAt(x + k.xy) - broadAt(x - k.xy), broadAt(x + k.yx) - broadAt(x - k.yx)) / ${2 * BROAD[1]}.; if (q < 1.) { h = mix(n.r, h, q); g = mix(vec2(nearAt(x + l.xy).r - nearAt(x - l.xy).r, nearAt(x + l.yx).r - nearAt(x - l.yx).r) / ${2 * NEAR[1]}., g, q); e = abs(n.g) - n.a; }
  float under = 1. - smoothstep(380., 500., d), fir = firsAt(x), lod = log2(uL.z * ${TEXELS / TILE}.), bump = textureLod(tTileB, x / ${TILE}., lod).b; if (fir > 0.) bump = mix(bump, textureLod(tConeB, x / ${TILE}., lod).b, fir); float top = h + ${TALL} - 13. * under - 10. * (1. - smoothstep(150., 240., d)) + bump * 20. - 14.;
  h = mix(-.6, mix(h, top, mix(n.b, 1., q) * mix(smoothstep(1., 9., e), 1., q)), mix(smoothstep(-1.5, 2., e), 1., q)); {      // it begins as a wall where the real trees end, so that between their trunks one looks into dark forest and not under a table
    float side = q < 1. ? abs(n.g) : 999., wall = max(smoothstep(uVolO.w - 8., uVolO.w + 12., d), smoothstep(145., 160., side)); h = mix(min(h, n.r - 3.), h, max(wall, q)); if (max(wall, q) <= 0.) h -= 9.; /* (among the real trees it lies deep: the land it knows is coarse, and 3 m under that it came up through the bed of a narrow stream, black on the ice) */ vG = vec4(g, under, wall); vec2 o = abs(x - uHole.xy); if (max(o.x, o.y) < uHole.w) h -= 9.; }
  vP = vec3(x.x, h, x.y); gl_Position = uVP * vec4(vP, 1.);
}`;
const farFS = FRAME + TOOLS + OUT + FIRS + /* glsl */`in vec3 vP; in vec4 vG; uniform sampler2D tTileA, tTileB, tConeA; uniform vec4 uHole;
void main() {
  vec2 x = vP.xz, q = abs(x - uHole.xy); if (max(q.x, q.y) < uHole.z) discard; vec2 t = x / ${TILE}., gx = dFdx(t), gy = dFdy(t); float fir = firsAt(x);
  vec4 a = texture(tTileA, t), b = texture(tTileB, t); if (fir > 0.) { a = mix(a, textureGrad(tConeA, t, gx, gy), fir); b = mix(b, textureGrad(tConeB, t, gx, gy), fir); }      // where firs stand, the square of spires
  vec3 c = a.rgb * a.rgb; vec2 w = x + uFar.xy; vec4 n1 = texture(tNoise, w * 57. / 8192.), n2 = texture(tNoise, w * 13. / 8192. + .3); c *= mix(vec3(1.), mix(vec3(.72, .84, .86), vec3(1.16, 1.06, .78), smoothstep(.25, .8, n1.g)), 1. - .6 * fir) * mix(.74, 1.2, n2.r);
  vec3 n = normalize(vec3(-vG.x, 1., -vG.y) + vec3(b.x - .5, 0., b.y - .5) * 3.); float in_ = smoothstep(.55, 1., vG.w), dark = (1. - .5 * vG.z) * mix(.35, 1., in_); c = mix(vec3(.020, .028, .014), c, smoothstep(.2, .9, vG.w));
  // winter: where it is cold the canopy is white on top, in patches at first; and long before that the ridges far off are, from their tops down to the snow line (uFar.w, metres over the water: the land under the crowns counts)
  float white = max(smoothstep(0., .25, chill(vP.z) * 1.25 - n2.g * .8), uFar.w < 519. ? smoothstep(-35., 35., vP.y - ${TALL} - uFar.w + (n1.r - .5) * 90. + (n2.b - .5) * 60.) : 0.), tr = .67;
  float lee = 1.;
  if (white > 0.) {      // snow on the tops of the crowns; between them the wood stays dark, or a white hill is a sheet. (sp: speckled as leaves are, or the hills are smooth)
    float sp = texture(tNoise, x * .137).g, on = white * smoothstep(mix(.40, .36, fir), mix(1., .88, fir), b.z * .55 + a.a * .45 + (sp - .5) * .6 * (1. - .6 * fir) + (n1.b - .5) * .2);
    if (fir > 0.) {      // firs: far off no spire is told from the next, and the ridges are pale and shaded by their own slopes; between spires one looks down on snow in their shade, which is blue; and under a low sun the side of each that looks away from it is dark
      on = mix(on, white * .5, fir * smoothstep(250., 900., distance(vP, uCam.xyz))); c = mix(c, vec3(.42, .50, .62), white * fir * (1. - b.w) * .85); lee = mix(1., smoothstep(-.5, .3, dot(b.xy - .5, normalize(uSun.xz + 1e-4)) / .24), fir * (1. - .8 * uSun.y)); }
    c = mix(c * mix(vec3(1.), vec3(.42, .54, .52), white), vec3(.70, .75, .83) * mix(.5, 1.08, a.a * a.a), on * .9); if (on > .5) tr = 0.; }
  put(c * dark, a.a * dark, n, .1 * clamp(a.a * 1.2, .05, .95) * mix(1., .6, vG.z) * in_ * lee, tr);
}`;

// a square of the land round the eye, held in a texture that wraps round: fly on, and the row that fell out behind becomes the new one ahead
class Sheet {
  constructor(g, [n, step]) { const { gl } = g; this.g = g; this.n = n; this.step = step; this.tex = g.texture(n, n, 'rgba16f', { wrap: gl.REPEAT }); this.row = new Float32Array(n * 4); this.i0 = this.j0 = 0; this.set = false; }
  place(W, i, j, o) { const { row, step } = this, x = i * step, z = j * step, M = W.mood(z); row[o] = W.land(x, z, M); row[o + 1] = Math.max(-999, Math.min(999, x - M.bow)); row[o + 2] = W.C.glade(x, z, 4) ? 0 : 1; row[o + 3] = 1.75 * M.stream; }
  line(W, i, j, down) { const { n, row, g: { gl }, tex } = this, m = n - 1, w = v => (v % n + n) % n; for (let c = 0; c < n; c++) { const o = w((down ? j : i) + c) * 4; down ? this.place(W, i, j + c, o) : this.place(W, i + c, j, o); } gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex.id); down ? gl.texSubImage2D(gl.TEXTURE_2D, 0, w(i), 0, 1, n, gl.RGBA, gl.FLOAT, row) : gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, w(j), n, 1, gl.RGBA, gl.FLOAT, row); }
  aim(x, z) { return [Math.round(x / this.step) - this.n / 2, Math.round(z / this.step) - this.n / 2]; }
  *fill(W, x, z) { [this.i0, this.j0] = this.aim(x, z); this.set = true; for (let j = 0; j < this.n; j++) { this.line(W, this.i0, this.j0 + j, false); yield; } }
  // one row nearer to where it should be; false: it is there
  tend(W, x, z) { const [i, j] = this.aim(x, z), { n } = this; if (Math.abs(j - this.j0) > 1) { const s = Math.sign(j - this.j0); this.j0 += s; this.line(W, this.i0, s > 0 ? this.j0 + n - 1 : this.j0, false); return true; } if (Math.abs(i - this.i0) > 1) { const s = Math.sign(i - this.i0); this.i0 += s; this.line(W, s > 0 ? this.i0 + n - 1 : this.i0, this.j0, true); return true; } return false; }
}

export class Far {
  constructor(g, forest) {
    const { gl } = g; this.g = g; this.gl = gl; this.F = forest; const P = (n, vs, fs) => g.program(n, vs, fs); this.p = { shrink: P('crown shrink', FULL_VS, shrinkFS), crown: P('crown', crownVS, crownFS), patch: P('far patch', patchVS, patchFS), spire: P('far spires', spireVS, spireFS), lay: P('far pattern', FULL_VS, layFS), far: P('far', farVS, farFS) };
    this.kind = new Float32Array(KINDS * 4); this.near = new Sheet(g, NEAR); this.broad = new Sheet(g, BROAD); this.strips = new Map(); this.data = new Float32Array(MOST * 8); this.n = 0; this.base = [0, 0]; this.stale = false; this.t0 = performance.now(); this.baked = false; this.busy = null; this.tris = 0;
    const idx = new Uint32Array(N * N * 6); let k = 0; for (let b = 0; b < N / Q; b++) for (let a = 0; a < N / Q; a++) for (let z = b * Q; z < b * Q + Q; z++) for (let x = a * Q; x < a * Q + Q; x++) { const p = z * (N + 1) + x, r = p + N + 1; idx[k++] = p; idx[k++] = r; idx[k++] = p + 1; idx[k++] = p + 1; idx[k++] = r; idx[k++] = r + 1; }
    this.vao = gl.createVertexArray(); this.ib = gl.createBuffer(); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); this.counts = new Int32Array(64).fill(Q * Q * 6); this.offs = new Int32Array(64);
    this.vb = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW); this.trees = this.pairs(this.vb, 1);
  }
  pairs(vb, div) { const { gl } = this, v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, vb); for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(i, div); } gl.bindVertexArray(null); return v; }
  get now() { return (performance.now() - this.t0) / 1000 + 10; }

  // ---- another river, or another place on it. Everything round (x, z), before the first picture
  async begin(R, x, z, onProgress = () => {}) {
    const rest = () => new Promise(r => setTimeout(r, 0)); this.W = new Wide(R.C); this.strips.clear(); const k = Math.floor(-z / LONG); let t = performance.now(), n = 0; const breathe = async () => { n++; if (performance.now() - t > 12) { onProgress(Math.min(1, n / (NEAR[0] + BROAD[0] + 19))); await rest(); t = performance.now(); } };
    for (const s of [this.near, this.broad]) for (const _ of s.fill(this.W, x, z)) await breathe(); for (let j = k - STRIPS; j <= k + STRIPS; j++) { this.strip(j); await breathe(); } for (const S of this.F.slots) if (S.live) this.real(S, 0); this.stale = true;
  }
  strip(k) { const guess = this.W.crowns(k); this.strips.set(k, { k, guess, looks: this.looks(guess, 5), real: null, its: null, t: 0 }); this.stale = true; }
  // which of the pictures, how it is turned and its tint: once for every crown, from its place
  // (and 8 more for a fir or a pine: the grower's own word, `cones` of a piece that stands; for a guess what js/grow/wide.js cones(k) says, asked here crown by crown, as that works all the crowns out once more)
  looks(l, step, cones = null) {
    const C = this.W.C, o = new Float32Array(l.length / step * 3);
    for (let i = 0, j = 0; i < l.length; i += step, j += 3) { const h = hash(Math.round(l[i] * 4), Math.round(l[i + 2] * 4), C.seed), cone = cones ? cones[i / step] : step === 5 && (l[i + 4] & 1 || !C.near(l[i], l[i + 2])) && C.cone(l[i], l[i + 2]); o[j] = Math.floor(h() * KINDS) + (cone ? 8 : 0); o[j + 1] = h() * 6.283; o[j + 2] = h(); } return o;
  }
  // the piece in this slot stands: its own giants take the place of those that were guessed
  real(S, now = this.now) { const q = this.strips.get(S.k); if (!q || q.real || !S.piece?.crowns) return; q.real = S.piece.crowns; q.its = this.looks(q.real, 4, S.piece.cones || null); q.t = now; this.stale = true; }

  // once a frame: x, z where the eye really is. At most one row of land, or one strip of crowns
  tend(x, z, O) {
    const { W, strips } = this, now = this.now, k = Math.floor(-z / LONG); if (!W) return;
    for (const j of strips.keys()) if (Math.abs(j - k) > STRIPS + 1) { strips.delete(j); this.stale = true; }
    if (!this.near.tend(W, x, z) && !this.broad.tend(W, x, z)) for (let d = 0; d <= STRIPS; d++) { const j = strips.has(k + d) ? strips.has(k - d) ? null : k - d : k + d; if (j !== null) { this.strip(j); const S = this.F.find(j); if (S && S.live) this.real(S); break; } }
    for (const q of strips.values()) if (q.t && now - q.t > COMING + .3) { q.t = 0; this.stale = true; } if (this.stale) this.gather(O, now);
  }
  gather(O) {
    const { data: D, strips, base } = this; base[0] = O[0]; base[1] = O[1]; let n = 0; this.stale = false;
    const put = (l, i, looks, j, free, t) => { if (n >= MOST) return; const o = n++ * 8; D[o] = l[i] - base[0]; D[o + 1] = l[i + 1]; D[o + 2] = l[i + 2] - base[1]; D[o + 3] = l[i + 3]; D[o + 4] = looks[j] + (free ? 4 : 0); D[o + 5] = looks[j + 1]; D[o + 6] = looks[j + 2]; D[o + 7] = t; };
    for (const { guess: G, looks, real: R, its, t } of strips.values()) { for (let i = 0, j = 0; i < G.length; i += 5, j += 3) if (G[i + 4] & 1 || !R || t) put(G, i, looks, j, true, G[i + 4] & 1 ? 0 : -t); if (R) for (let i = 0, j = 0; i < R.length; i += 4, j += 3) put(R, i, its, j, false, t); }
    this.n = n; const { gl } = this; gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, D, 0, n * 8);
  }

  // ---- once: pictures of four trees that stand, taken from 64 sides with the plants' own shader, and the pattern made of them. frame, uFrame: the block of the frame's numbers, borrowed
  bake(frame, uFrame) {
    const { g, gl, F, p, kind } = this, A = F.A, live = F.slots.filter(S => S.live && S.piece.crowns).sort((a, b) => a.k - b.k), crowns = live.flatMap(S => { const c = S.piece.crowns, l = []; for (let i = 0; i < c.length; i += 4) l.push({ x: c[i] - F.o[0], top: c[i + 1], z: c[i + 2] - F.o[1], r: c[i + 3], k: S.k, ids: [], lo: 1e9, hi: -1e9 }); return l; }); if (!crowns.length) return false;
    // whose leaves are whose: every tuft belongs to the crown it is deepest in
    for (const S of live) { const { data, runM, runI, runN } = S.piece.plants, near = crowns.filter(c => Math.abs(c.k - S.k) < 2); for (let r = 0; r < runM.length; r++) { if (F.M[runM[r]].m.group !== 'canopy') continue; for (let i = runI[r], e = i + runN[r]; i < e; i++) { const o = i * 12, x = data[o] + S.rx, y = data[o + 1], z = data[o + 2] + S.rz; let b = null, bd = 1.5; for (const c of near) { const d = Math.hypot(x - c.x, z - c.z) - c.r; if (d < bd) { bd = d; b = c; } } if (!b || y < b.top - 19 || Math.hypot(x - b.x, z - b.z) > b.r * 1.12) continue; b.ids.push(runM[r], S.i * ROW * 32 + i); if (y < b.lo) b.lo = y; if (y > b.hi) b.hi = y; } } }
    // (in a winter wood most giants are conifers, which have no such tufts: then fewer leafy crowns have to do, and one may be taken twice)
    let full = crowns.filter(c => c.ids.length > 40 && c.k > live[0].k && c.k < live.at(-1).k); if (full.length < 7) full = crowns.filter(c => c.ids.length > 24); if (!full.length) return false;
    full.sort((a, b) => b.ids.length / b.r ** 2 - a.ids.length / a.r ** 2); const pick = [0, 1, 2, 3].map(i => full[Math.floor(i * full.length / 7)]);
    const B = V * SIDE * 2, tA = g.texture(B, B, 'rgba8', { near: true }), tN = g.texture(B, B, 'rgb10a2', { near: true }), tD = g.texture(B, B, 'd24', { near: true }), big = g.target([tA, tN], tD), S = V * SIDE * 2; this.crownA = g.texture(S, S, 'rgba8', { levels: 5 }); this.crownN = g.texture(S, S, 'rgba8', { levels: 5 }); const small = g.target([this.crownA, this.crownN]);
    const f = frame.slice(); f[71] = 0; f[95] = 1e5; f[118] = 0; f[243] = 0; const tell = () => { gl.bindBuffer(gl.UNIFORM_BUFFER, uFrame.id); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, f); };          // nothing dissolves, no wind, no burst; and the grain of frame 0, however many were drawn before (in the snow the trial frames of stage.catchUp are), so the pictures are the same every time
    pick.forEach((c, q) => {
      const R = c.r * 1.12 + 1.5, C = [c.x, (Math.max(c.lo, c.hi - 11) + c.hi) / 2, c.z], runs = []; kind.set([c.r, R, c.top - C[1], 0], q * 4); let at = 0; const ids = []; for (let i = 0; i < c.ids.length; i += 2) ids.push([c.ids[i], c.ids[i + 1]]); ids.sort((a, b) => a[0] - b[0]); for (const [m, i] of ids) { if (!runs.length || runs.at(-1)[0] !== m) runs.push([m, at, 0]); runs.at(-1)[2]++; F.list[at++] = i; }
      runs.forEach(([m, a, n], k) => { const o = F.M[m], l = Math.min(1, o.nl - 1), L = o.m.lods[l]; F.draws[k * 4] = a; F.draws[k * 4 + 1] = o.layers[l]; F.draws[k * 4 + 2] = 255; F.counts[k] = L.i[1]; F.offs[k] = L.i[0] * 4; F.insts[k] = n; }); F.nDraw = runs.length;
      g.bind(big, B, B); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.colorMask(true, true, true, true); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); F.sendDraws(); F.plants(F.pPlant, F.sendList(at));
      for (let v = 0; v < V * V; v++) {
        const a = v % V / (V - 1) * 2 - 1, b = Math.floor(v / V) / (V - 1) * 2 - 1, px = (a + b) / 2, pz = (a - b) / 2, unit = w => { const l = Math.hypot(...w); return l > 1e-4 ? w.map(x => x / l) : [1, 0, 0]; }, d = unit([px, Math.max(.02, 1 - Math.abs(px) - Math.abs(pz)), pz]), X = unit([d[2], 0, -d[0]]), Y = [d[1] * X[2] - d[2] * X[1], d[2] * X[0] - d[0] * X[2], d[0] * X[1] - d[1] * X[0]], dot = w => w[0] * C[0] + w[1] * C[1] + w[2] * C[2], m = f;
        for (let e = 0; e < 3; e++) { m[e * 4] = X[e] / R; m[e * 4 + 1] = Y[e] / R; m[e * 4 + 2] = -d[e] / R * .7; m[e * 4 + 3] = 0; m[64 + e] = C[e] + d[e] * 900; } m[12] = -dot(X) / R; m[13] = -dot(Y) / R; m[14] = dot(d) / R * .7; m[15] = 1; tell(); gl.viewport(v % V * SIDE * 2, Math.floor(v / V) * SIDE * 2, SIDE * 2, SIDE * 2); F.multiI(F.nDraw);
      }
      gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, small.id); gl.viewport((q & 1) * V * SIDE, (q >> 1) * V * SIDE, V * SIDE, V * SIDE); g.use(p.shrink); g.tex('tA', tA); g.tex('tN', tN); g.f4('uAt', (q & 1) * V * SIDE, (q >> 1) * V * SIDE, 0, 0); g.full();
    });
    this.mips(this.crownA, this.crownN); g.drop(big, tA, tN, tD, small); this.pattern(); this.baked = true; return true;
  }
  mips(...l) { const { gl } = this; gl.activeTexture(gl.TEXTURE0); for (const t of l) { gl.bindTexture(gl.TEXTURE_2D, t.id); gl.generateMipmap(gl.TEXTURE_2D); } }
  pattern() { const { p } = this; [this.tileA, this.tileB] = this.tile(p.patch, 21, 77, (u, a, b) => [u * u * 6 - 1, 6.6 + 3.8 * a, Math.floor(b * KINDS)]); [this.coneA, this.coneB] = this.tile(p.spire, 44, 78, (u, a) => [u * 8 - 2, 2.5 + 2.3 * a * a, 0]); }
  // one such square: n x n trees drawn from above by `prog`, each [how high its top is, how wide it is, which picture] from three numbers 0..1; then shaded by its own heights (layFS)
  tile(prog, n, seed, of) {
    const { g, gl, p } = this, wrap = gl.REPEAT, levels = Math.log2(TEXELS) + 1, one = (o = {}) => g.texture(TEXELS, TEXELS, 'rgba8', { levels, wrap, ...o }), a = one(), b = one(), z = g.texture(TEXELS, TEXELS, 'd24'), first = g.target([a, b], z), w = TILE / n, D = new Float32Array(n * n * 8);
    for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++, o += 8) { const h = hash(i, j, seed), u = h(), x = h(), y = h(), [top, r, kind] = of(u, h(), h()); D.set([(i + .15 + .7 * x) * w, top, (j + .15 + .7 * y) * w, r, kind, h() * 6.283, h(), 0], o); }
    const vb = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, D, gl.STATIC_DRAW); const vao = this.pairs(vb, 9); g.bind(first, TEXELS, TEXELS); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    g.use(prog); if (prog === p.patch) { g.tex('tCrownA', this.crownA); g.tex('tCrownN', this.crownN); gl.uniform4fv(prog.u.uKind, this.kind); } gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n * n * 9); gl.disable(gl.DEPTH_TEST); this.mips(a, b);
    const A = one({ aniso: 8 }), B = one({ aniso: 8 }), last = g.target([A, B]); g.bind(last, TEXELS, TEXELS); g.use(p.lay); g.tex('tA', a); g.tex('tN', b); g.full(); this.mips(A, B); gl.bindVertexArray(null); gl.deleteVertexArray(vao); g.drop(first, last, a, b, z, { id: vb }); return [A, B];
  }

  // ---- every frame above the trees, into the G-buffer, after the forest. P: the planes of the view
  draw(P, eye, O, noise, clock) {
    const { g, gl, p, near, broad, counts, offs } = this; if (!this.baked || !near.set) return; const w = (v, m) => (v % m + m) % m, a = near.n * near.step, b = broad.n * broad.step, blocks = N / Q; clock.mark('crowns'); this.tris = 0;
    g.use(p.crown); g.tex('tCrownA', this.crownA); g.tex('tCrownN', this.crownN); g.tex('tNoise', noise); g.f4('uShift', this.base[0] - O[0], this.base[1] - O[1], this.now, 0); gl.uniform4fv(p.crown.u.uKind, this.kind); gl.bindVertexArray(this.trees); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n);
    clock.mark('far'); g.use(p.far); g.tex('tNear', near.tex); g.tex('tBroad', broad.tex); g.tex('tTileA', this.tileA); g.tex('tTileB', this.tileB); g.tex('tConeA', this.coneA); g.tex('tConeB', this.coneB); g.tex('tNoise', noise); g.f4('uOff', w(O[0], a), w(O[1], a), w(O[0], b), w(O[1], b)); gl.bindVertexArray(this.vao); let hx = 0, hz = 0, hole = 0;
    for (const s of STEPS) {
      const W = s * N, snap = s * Q, on = i => Math.round((eye[i] + O[i >> 1]) / snap) * snap - O[i >> 1] - W / 2, ox = on(0), oz = on(2), cut = hole ? hole - s * 2.5 : 0; g.f4('uL', ox, oz, s, 0); g.f4('uHole', hx, hz, cut, hole ? hole - s * .5 : 0); let n = 0;
      for (let j = 0; j < blocks; j++) for (let i = 0; i < blocks; i++) { const x0 = ox + i * snap, x1 = x0 + snap, z0 = oz + j * snap, z1 = z0 + snap; if (hole && x0 >= hx - cut && x1 <= hx + cut && z0 >= hz - cut && z1 <= hz + cut) continue; const fx = Math.max(Math.abs(x0 - eye[0]), Math.abs(x1 - eye[0])), fz = Math.max(Math.abs(z0 - eye[2]), Math.abs(z1 - eye[2])); if (fx * fx + fz * fz < 6400) continue;
        let out = false; for (let q = 0; q < 20; q += 4) if (P[q] * (P[q] > 0 ? x1 : x0) + P[q + 1] * (P[q + 1] > 0 ? 420 : -10) + P[q + 2] * (P[q + 2] > 0 ? z1 : z0) + P[q + 3] < 0) { out = true; break; } if (!out) offs[n++] = (j * blocks + i) * Q * Q * 24; }
      if (n) g.multi.multiDrawElementsWEBGL(gl.TRIANGLES, counts, 0, gl.UNSIGNED_INT, offs, 0, n); this.tris += n * Q * Q * 2; hx = ox + W / 2; hz = oz + W / 2; hole = W / 2;
    } gl.bindVertexArray(null);
  }
  drop() { const { g, gl } = this; for (const P of Object.values(this.p)) gl.deleteProgram(P.p); g.programs = g.programs.filter(P => !Object.values(this.p).includes(P)); gl.deleteVertexArray(this.vao); gl.deleteVertexArray(this.trees); g.drop({ id: this.ib }, { id: this.vb }, this.near.tex, this.broad.tex, this.crownA, this.crownN, this.tileA, this.tileB, this.coneA, this.coneB); }
}
