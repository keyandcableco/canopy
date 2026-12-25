// Canopy — js/run/ghost.js: your best run, flown again beside you as a small light with a tail (js/run/run.js says where it was at this moment). Drawn with the sparks of js/render/sparks.js, once a picture, after js/fight/fx.js has cleared them.
import { BIT } from '../render/sparks.js';
const COLD = [0.42, 0.86, 1], A = [0, 0, 0], B = [0, 0, 0], clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const TAIL = 14, STEP = 0.07, SEEN = 150;      // pieces of its tail, seconds each; metres from which it is drawn. Right before the lens it fades, or it would blind

// S: the stage, J: the Run, eye: the camera's place (true metres), O: the stage's origin
export function ghostly(S, J, eye, O) {
  const K = S.sparks; if (!K || J.over || !J.ghost(A)) return; const d = Math.hypot(A[0] - eye[0], A[1] - eye[1], A[2] - eye[2]), k = clamp((d - 0.6) / 2.6, 0, 1) * clamp((SEEN - d) / 40, 0, 1); if (k <= 0) return; const [r, g, b] = COLD;
  const x = A[0] - O[0], z = A[2] - O[1], w = 1 + Math.min(2, d / 40); K.bit(x, A[1], z, 0.26 * w, x, A[1], z, BIT.glow, r * 3.4 * k, g * 3.4 * k, b * 3.4 * k, 1);
  for (let i = 0; i < TAIL; i++) { if (!J.ghost(B, J.t - (i + 1) * STEP)) break; const e = k * 9 * (1 - i / TAIL) ** 1.6; K.bit(A[0] - O[0], A[1], A[2] - O[1], 0.012, B[0] - O[0], B[1], B[2] - O[1], BIT.hot, r * e, g * e, b * e, 0); for (let a = 0; a < 3; a++) A[a] = B[a]; }
}
