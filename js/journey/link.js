// Canopy — js/journey/link.js: the video link from the quad to the aerial of a mast, in decibels. Pure maths, a few microseconds a question.
//
//   db = BUDGET - 20 log10(distance) - LEAVES x what the leaves in between take - HILLS x what a hill in between takes.      0: the picture is gone, 20 and more: it is clean
//
// The numbers are those of a 5.8 GHz link (the budget, 2.5 dB more than DJI's 15 km in the open come to, the leaves by Weissberger's formula, a hill as one knife edge, ITU-R P.526), but a real one would be gone after 300 m under these trees.
// So leaves and hills count for a part of life only: with these two numbers the picture gets from one mast to a little past the next. Measured: lab/long-range/studies.md, "Craft and link", and tools/test-journey.mjs.
export const BUDGET = 86, LEAVES = 0.27, HILLS = 0.15, CLEAN = 20;
const WAVE = 0.0517, TOP = 30, CROWN = 14, UNDER = 0.35, N = 14, GHZ = 5.8 ** 0.284;      // TOP: metres over the ground where the crowns end; CROWN: where they begin; UNDER: how much of a crown's leaves there are below it
const leaves = s => s <= 0 ? 0 : s < 14 ? 0.45 * GHZ * s : 1.33 * GHZ * s ** 0.588;

// from p to the aerial a, over the bare ground H(x, z). Looked at closer together near the quad, where the line is still low
export function link(p, a, H) {
  const dx = a[0] - p[0], dy = a[1] - p[1], dz = a[2] - p[2], d = Math.max(1, Math.sqrt(dx * dx + dy * dy + dz * dz)); let s = 0, edge = -9, was = 0;
  for (let i = 1; i <= N; i++) {
    const t = (i / N) ** 2, u = (t + was) / 2, L = (t - was) * d, h = p[1] + dy * u - H(p[0] + dx * u, p[2] + dz * u), d1 = u * d; was = t; s += h > TOP ? 0 : h > CROWN ? L : L * UNDER;
    const v = -h * Math.sqrt(2 * d / (WAVE * d1 * (d - d1))); if (v > edge) edge = v;
  }
  const hill = edge < -0.78 ? 0 : 6.9 + 20 * Math.log10(Math.sqrt((edge - 0.1) ** 2 + 1) + edge - 0.1); return BUDGET - 20 * Math.log10(d) - LEAVES * leaves(s) - HILLS * Math.max(0, hill);
}
