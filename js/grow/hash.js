// Canopy — js/grow/hash.js: a short stream of random numbers for one square of a lattice, the same for everyone who asks about that square (rng() in num.js costs too much for so few numbers).
export function hash(i, j, seed) {
  let a = (Math.imul(i, 0x9e3779b1) ^ Math.imul(j, 0x85ebca77) ^ Math.imul(seed + 1, 0xc2b2ae3d)) | 0; a = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d); a ^= a >>> 12;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
