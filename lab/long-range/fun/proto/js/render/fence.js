// Canopy — js/render/fence.js: the edge of the area made visible: a field of thin light, as a survey laser would draw it in the mist, on the round wall at PLAY and on the
// ceiling. It exists only near you: nothing from afar, a cold trace from FENCE.from metres on, then closer lines, amber, hatching, a pulse. It follows the ground, trees
// stand in front of it, and where it cuts through a trunk or a fern it draws a bright line on them, as real light would.
import { PLAY } from '../const.js';
import { FRAME, TOOLS } from './glsl.js';

export const FENCE = { from: 16, bright: 1 };      // metres from the edge where it starts to show; how strong it is

const N = 40;      // pieces of wall across
const fenceVS = FRAME + /* glsl */`
uniform vec4 uWall, uAt; out vec3 vP; out float vS;      // uWall: radius of the wall, height of the ceiling, metres left to it, 0 wall or 1 ceiling      uAt: the point of it nearest to you, time
void main() {
  vec2 k = vec2(float(gl_VertexID >> 1) / ${N}. * 2. - 1., float(gl_VertexID & 1) * 2. - 1.); vec3 p; vS = 0.;
  if (uWall.w < .5) { float a0 = atan(uAt.z, uAt.x), a = k.x * 19. / uWall.x; vS = (a0 + a) * uWall.x; p = vec3(cos(a0 + a) * uWall.x, min(uAt.y + k.y * 16., uWall.y), sin(a0 + a) * uWall.x); } else p = vec3(uAt.x + k.x * 19., uWall.y, uAt.z + k.y * 19.);
  vP = p; gl_Position = uVPn * vec4(p, 1.);
}`;
const fenceFS = FRAME + TOOLS + /* glsl */`
uniform sampler2D tDepth, tH, tNoise; uniform vec4 uWall, uAt, uGrid, uNear, uGlow; in vec3 vP; in float vS; out vec4 o;
float ground(vec2 p) { return textureLod(tH, ((p - uGrid.xy) * uGrid.z + .5) / uGrid.w, 0.).r; }
float line(float x, float every, float wide) { float d = abs(fract(x / every + .5) - .5) * every, px = fwidth(x), w = max(wide, px * .75); d /= w; return min(1., wide / w + .25) * (exp(-d * d) + .10 / (1. + d * d * .35)) * smoothstep(every * 1.2, every * .3, px); }
void main() {
  float z = texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r, far = 1. / mix(uNear.x, uNear.y, z), here = dot(vP - uCam.xyz, uRZ.xyz), left = uWall.z, t = uAt.w; bool roof = uWall.w > .5;
  float h = roof ? vP.x : vP.y - ground(vP.xz), s = roof ? vP.z : vS; vec3 e = vP - uAt.xyz; float rho = length(e), close = smoothstep(${FENCE.from.toFixed(1)}, 3., abs(left)), k = smoothstep(9., .8, left), reach = mix(5.5, 12., close), vis = close * exp(-rho * rho / (reach * reach) * 1.6);
  // cold while there is room, amber when you should turn, nearly red beyond it
  vec3 col = mix(vec3(.50, .74, 1.), vec3(1., .50, .10), smoothstep(.05, .50, k)); col = mix(col, vec3(1., .17, .035), smoothstep(.72, 1., k) * .75);
  float see = smoothstep(-.02, .05, far - here) * smoothstep(.12, .9, here), n = texture(tNoise, vec2(s, h) * .045 + vec2(t * .018, t * .05)).r, n2 = texture(tNoise, vec2(s, h) * .21 - vec2(t * .03, 0.)).b, L = 0.;
  if (!roof && h < 0.) see = 0.;
  float beam = floor(s / 2. + .5), run = .55 + .45 * sin(h * 1.1 - t * 3.2 + beam * 2.4), wave = fract(t * mix(.22, .95, k)) * reach * 1.15, ring = exp(-pow(rho - wave, 2.) * 5.) * (1. - wave / (reach * 1.15));
  L += line(s, 2., .010) * (.55 + .55 * run) + line(h, 2., .008) * .55; L += (line(s + 1., 2., .008) * run + line(h + 1., 2., .006) * .4) * smoothstep(11., 6., left) + (line(s + .5, 1., .006) + line(h + .5, 1., .005) * .5) * smoothstep(5., 2., left) * .8;
  vec2 c = (fract(vec2(s, h) / 2. + .5) - .5) * 2.; float node = exp(-dot(c, c) * 900.) * 2.2 + (exp(-c.x * c.x * 9000.) * step(abs(c.y), .09) + exp(-c.y * c.y * 9000.) * step(abs(c.x), .09)) * 1.1;
  float hatch = line((s + (roof ? h : vP.y)) * .7071 - t * .25, .42, .012) * smoothstep(5., 1., left) * exp(-pow(e.y * (roof ? 0. : 1.), 2.) * .22) * exp(-rho * rho * .035);
  L = (L + node) * (.45 + .9 * n) * (1. + ring * 2.4) + hatch * 1.1; float veil = (.02 + .10 * k) * (n * .7 + n2 * .5) * (.6 + ring * 2.5), beat = 1. - .35 * smoothstep(3., 0., left) * (.5 + .5 * sin(t * 8.5));
  float a = L * vis * see * beat, fog = veil * vis * see;
  // where the light meets something: a hard bright line on ground, bark and leaves
  vec3 q = worldAt(gl_FragCoord.xy * uRes.zw, z); float off = roof ? q.y - uWall.y : length(q.xz) - uWall.x, px = min(fwidth(off), .06) + .004, m = z < 1. ? exp(-off * off / (px * px + .0003)) * min(1., .02 / px + .3) + .10 * exp(-abs(off) * 11.) : 0.; vec3 f = q - uAt.xyz; m *= close * exp(-dot(f, f) / (reach * reach) * 1.3) * smoothstep(.1, .6, here) * (.7 + .6 * n2) * beat;
  if (roof) { a *= 2.6; fog *= 1.8; }      // up there it has the bright sky behind it
  float cover = clamp(a * .62 + m * .5 + fog * .55, 0., .85); o = vec4(col * ((a * 5.5 + m * 9. + fog * 3.) * uGlow.x) + vec3(1.) * (a * a * .8 + m * m * 2.), cover); if (o.a < .0015) discard;
}`;

export class Fence {
  constructor(g) { this.g = g; this.p = g.program('fence', fenceVS, fenceFS); this.wall = 99; this.roof = 99; this.top = 60; this.at = [0, 0, 0]; this.t = 0; }
  // you: where you are; top: height of the ceiling; t: seconds, for its movement. Nothing is drawn while both are far
  set(you, top, t) { this.wall = you ? PLAY - Math.hypot(you[0], you[2]) : 99; this.roof = you ? top - you[1] : 99; if (you) for (let i = 0; i < 3; i++) this.at[i] = you[i]; this.top = top; this.t = t % 1000; }
  get on() { return Math.abs(this.wall) < FENCE.from || Math.abs(this.roof) < FENCE.from; }
  draw(S, T, B) {
    if (!this.on) return; const { g } = this, gl = g.gl, C = S.camera, a = this.at, r = Math.hypot(a[0], a[2]) || 1; g.bind(B.blur, S.rw, S.rh); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); g.use(this.p); g.tex('tDepth', T.depth); g.tex('tH', S.forest.ground.hT); g.tex('tNoise', S.assets.noise); g.f4('uGrid', ...S.forest.ground.grid); g.f4('uNear', 1 / C.near, 1 / Math.max(C.far, 600), 0, 0); g.f4('uGlow', FENCE.bright, 0, 0, 0); gl.bindVertexArray(g.empty);
    if (Math.abs(this.wall) < FENCE.from) { g.f4('uWall', PLAY, this.top, this.wall, 0); g.f4('uAt', a[0] / r * PLAY, a[1], a[2] / r * PLAY, this.t); gl.drawArrays(gl.TRIANGLE_STRIP, 0, N * 2 + 2); }
    if (Math.abs(this.roof) < FENCE.from) { g.f4('uWall', PLAY, this.top, this.roof, 1); g.f4('uAt', a[0], this.top, a[2], this.t); gl.drawArrays(gl.TRIANGLE_STRIP, 0, N * 2 + 2); }
    gl.bindVertexArray(null); gl.disable(gl.BLEND);
  }
}
