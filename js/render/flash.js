// Canopy — js/render/flash.js: short-lived lights on the forest: a muzzle flash, a burst, a missile's motor. Each is laid over the lit picture by itself, only on the part of
// the screen it can reach, from the same colours and normals the sun used. No light, no cost; and the program is made while loading, so the first burst doesn't stall.
import { FRAME, TOOLS, AIR, LIGHT, FLASHES } from './glsl.js';

export const FLASH = { mist: 3.2, bounce: .10 };      // how strongly a flash lights the mist round it; how much of it reaches surfaces that look away, off everything near by

// STEPS: how many places between a surface and the light are looked at for something in the way (0 on the weak card)
export const flashFS = FRAME + TOOLS + AIR + LIGHT + /* glsl */`
in vec2 vUV; uniform sampler2D tAlb, tNrm, tDepth, tAO, tLin, tNoise; uniform vec4 uL, uC, uK; out vec4 o;      // uL: place, reach      uC: light at one metre, width of the source      uK: mist, bounce, 1 = throws shadows
float open_(vec3 p, vec3 n) {      // is the light in sight of p, as far as this picture knows? Walks towards it and asks whether something stands just in front of the way
#if STEPS > 0
  if (uK.z < .5) return 1.; vec3 a = p + n * .03, d = uL.xyz - a; float j = ignT(gl_FragCoord.xy), l = length(d), dark = 0.; d *= min(1., 5. / l); ivec2 hi = ivec2(uRes.xy * .5) - 1;
  for (int i = 0; i < STEPS; i++) { float f = (float(i) + j) / float(STEPS); vec3 q = a + d * f * f * .96; vec4 h = uVPn * vec4(q, 1.); if (h.w < .1) break; vec2 u = h.xy / h.w * .5 + .5; if (u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) break; float gap = h.w - texelFetch(tLin, min(ivec2(u * uRes.xy * .5), hi), 0).r; dark += step(.03 + h.w * .012, gap) * step(gap, 1.1); }
  return max(0., 1. - dark * .55);
#else
  return 1.;
#endif
}
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy); float z = texelFetch(tDepth, px, 0).r; vec3 eye = uCam.xyz, p = worldAt(vUV, z), r = p - eye, c = vec3(0.); float len = length(r), R2 = uL.w * uL.w; vec3 d = r / len, e = uL.xyz - eye;
  if (z < 1.) {
    vec3 l = uL.xyz - p; float d2 = dot(l, l);
    if (d2 < R2) {
      vec4 a = texelFetch(tAlb, px, 0), m = texelFetch(tNrm, px, 0); vec3 n = octD(m.xy), alb = a.rgb * a.rgb; float ao = a.a * textureLod(tAO, vUV * uUV.xy, 0.).r;
      vec3 s = flashOn(p, n, -d, alb, m.z, m.a, 0., uL, uC); if (dot(s, vec3(1.)) > .002) s *= open_(p, n); s = s * mix(1., ao, .6) + alb * uC.rgb * flashFall(d2, uL.w, uC.w) * uK.y * ao;
      if (p.y < uUV.z && eye.y > uUV.z) {      // under water: dimmer and browner; and the light itself, mirrored in the stream
        vec3 w = mix(eye, p, (eye.y - uUV.z) / (eye.y - p.y)); s *= exp(-distance(w, p) * vec3(1.5, 1.9, 3.2)); vec2 q = texture(tNoise, w.xz * per(.47) + uCam.w * .05).rg + texture(tNoise, w.xz * per(1.6) - uCam.w * .07).gb * .5 - .75; vec3 n2 = normalize(vec3(q.x, 5., q.y)), k = normalize(uL.xyz - w), h = normalize(k - d);
        float F = .02 + .98 * pow(1. - max(dot(n2, -d), 0.), 5.); vec3 b = uL.xyz - w; s += uC.rgb * flashFall(dot(b, b), uL.w, uC.w) * F * min(ggx(max(dot(n2, h), 0.), .02) * .25, 60.); p = w; len = distance(w, eye);
      }
      c = s * through_(p);
    }
  }
  // the mist between the eye and what is seen, lit from inside: what an inverse-square light gives along a straight line has a closed form
  float b = dot(e, d), h2 = max(0., dot(e, e) - b * b); if (h2 < R2) { float h = sqrt(h2 + uC.w * uC.w * .3 + .02), k = sqrt(R2 - h2), t0 = max(b - k, 0.), t1 = min(b + k, len); if (t1 > t0) { vec3 q = eye + d * clamp(b, t0, t1); c += uC.rgb * max(0., (atan((t1 - b) / h) - atan((t0 - b) / h)) / h - (t1 - t0) / R2) * airDensity(q.y) * .0796 * uK.x * through_(q); } }
  o = vec4(min(c, vec3(120.)), 0.);
}`;

// which part of the picture a ball of light covers: [x, y, w, h] in pixels, or null. S: the stage (its view and the size it draws at)
const box = [0, 0, 0, 0];
export function flashBox(S, x, y, z, r) {
  const e = S.camera.matrixWorldInverse.elements, vx = e[0] * x + e[4] * y + e[8] * z + e[12], vy = e[1] * x + e[5] * y + e[9] * z + e[13], vz = -(e[2] * x + e[6] * y + e[10] * z + e[14]), W = S.rw, H = S.rh; if (vz < -r) return null;
  const side = (a, t, n, k) => { const d = Math.hypot(a, vz); if (d <= r * 1.01) { box[k] = 0; box[k + 2] = n; return; } const m = Math.atan2(a, vz), w = Math.asin(r / d), lo = m - w < -1.5 ? -1 : m - w > 1.5 ? 1 : Math.tan(m - w) / t, hi = m + w > 1.5 ? 1 : m + w < -1.5 ? -1 : Math.tan(m + w) / t, p = Math.floor((Math.max(-1, Math.min(1, lo)) * 0.5 + 0.5) * n) - 2, q = Math.ceil((Math.max(-1, Math.min(1, hi)) * 0.5 + 0.5) * n) + 2; box[k] = Math.max(0, p); box[k + 2] = Math.min(n, q) - box[k]; };
  side(vx, S.tx, W, 0); side(vy, S.ty, H, 1); return box[2] > 4 && box[3] > 4 ? box : null;
}

// the lights of this moment. fx.js clears and fills them every picture; the strongest win when there are more than there is room for
export class Flashes {
  constructor() { this.max = FLASHES; this.data = new Float32Array(FLASHES * 8); this.rank = new Float32Array(FLASHES); this.n = 0; this.shadow = new Uint8Array(FLASHES); this.mist = new Float32Array(FLASHES); }
  clear() { this.n = 0; }
  // gain: how bright a fight's fire is just now (stage.fire): by night the eye is wide open, and the same flash would blind it
  gain = 1;
  // at p, reaching `reach` metres, i times the colour at one metre, from a source `wide` across. eye: a light far off counts less. mist: how much of it the air shows (less of a light right before the lens, or it would veil the picture)
  add(x, y, z, reach, r, g, b, i, wide, eye, shadow = false, mist = 1) {
    i *= this.gain; if (i <= 0.004) return; const d2 = (x - eye[0]) ** 2 + (y - eye[1]) ** 2 + (z - eye[2]) ** 2, k = i * reach / (30 + d2); let at = this.n; if (at < this.max) this.n++; else { at = 0; for (let q = 1; q < this.max; q++) if (this.rank[q] < this.rank[at]) at = q; if (this.rank[at] >= k) return; }
    const D = this.data, o = at * 8; D[o] = x; D[o + 1] = y; D[o + 2] = z; D[o + 3] = reach; D[o + 4] = r * i; D[o + 5] = g * i; D[o + 6] = b * i; D[o + 7] = wide; this.rank[at] = k; this.shadow[at] = shadow ? 1 : 0; this.mist[at] = mist * Math.min(1, 0.08 + d2 / 14);
  }
}
