#!/usr/bin/env node
// Canopy: takes real limb shapes for the gaps out of TreeGen (https://github.com/SamG-Coder/ProcThreeTree, MIT): how a bough crooks from fork to fork, and where, how steeply and how long its side branches leave it.
// It grows a few hundred trees there, takes their great limbs apart into lines, keeps the ones least like each other, and writes js/grow/limbs.js. The game needs neither TreeGen nor this file.
//   git clone https://github.com/SamG-Coder/ProcThreeTree && (cd ProcThreeTree && git checkout 478bc10 && npm ci --ignore-scripts)
//   node tools/bake-limbs.mjs path/to/ProcThreeTree [--keep 48]
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const arg = process.argv.slice(2), from = arg.find(a => !a.startsWith('--') && isNaN(a)), KEEP = arg.includes('--keep') ? +arg[arg.indexOf('--keep') + 1] : 48; if (!from) { console.error('where is ProcThreeTree?'); process.exit(2); }
const { grow } = await import(pathToFileURL(path.resolve(from, 'src/grow.js')));
// crooked broadleaves, and what each brings
const KINDS = ['Moreton Bay Fig', 'Indian Banyan', 'English Oak', 'River Red Gum', 'Snow Gum', 'Mediterranean Olive', 'Kapok', 'Guanacaste', 'Polylepis', 'Cork Oak', 'Marula', 'Sea Grape'], SEEDS = 9, N = 14, NB = 6;
const len = l => { let s = 0; for (let i = 1; i < l.length; i++) s += Math.hypot(...l[i].slice(0, 3).map((v, k) => v - l[i - 1][k])); return s; };
const even = (l, n) => { const L = len(l), out = [l[0]]; let i = 1, s = 0; for (let k = 1; k < n - 1; k++) { const want = L * k / (n - 1); for (;;) { const d = Math.hypot(...l[i].slice(0, 3).map((v, j) => v - l[i - 1][j])); if (s + d >= want || i === l.length - 1) { const t = d ? (want - s) / d : 0; out.push(l[i - 1].map((v, j) => v + (l[i][j] - v) * Math.min(1, t))); break; } s += d; i++; } } out.push(l[l.length - 1]); return out; };

const all = []; for (const species of KINDS) for (let seed = 1; seed <= SEEDS; seed++) {
  let w; try { w = grow({ species, seed: seed * 71 + 3, height: 12, density: 0, twist: 1.5, irregularity: 1, organ: 'none' }).wood; } catch (e) { console.error(species, e.message); break; }
  const P = w.attributes.position, G = w.lodGrids, K = w.rigLinks, axes = []; let v = 0;
  for (let i = 0; i < G.length; i += 3) { const rows = G[i], c = G[i + 1], extra = K[i + 2] || 0, line = []; for (let a = 0; a <= rows; a++, v += c + 1) { let m = [0, 0, 0]; for (let s = 0; s < c; s++) { m[0] += P.getX(v + s) / c; m[1] += P.getY(v + s) / c; m[2] += P.getZ(v + s) / c; } let r = 0; for (let s = 0; s < c; s++) r += Math.hypot(P.getX(v + s) - m[0], P.getY(v + s) - m[1], P.getZ(v + s) - m[2]) / c; if (a >= extra) line.push([...m, r]); } axes.push({ line, level: G[i + 2], up: K[i], t: K[i + 1] }); }
  axes.forEach((A, id) => {
    if (A.level !== 1 || A.up !== 0 || A.line.length < 5) return; const L = len(A.line); if (L < 1.6) return;
    // into its own frame: the root at 0, its end straight out along x (seen from above), as long as 1
    const a = A.line[0], e = A.line[A.line.length - 1], h = Math.hypot(e[0] - a[0], e[2] - a[2]); if (h < 0.25 * L) return; const c = (e[0] - a[0]) / h, s = (e[2] - a[2]) / h, own = q => { const x = q[0] - a[0], y = q[1] - a[1], z = q[2] - a[2]; return [(x * c + z * s) / L, y / L, (z * c - x * s) / L, q[3] / L]; };
    const line = even(A.line.map(own), N), kids = axes.filter(B => B.up === id && B.level === 2 && B.t > 0.12 && B.t < 0.97).map(B => ({ t: B.t, L: len(B.line) / L, line: even(B.line.map(own), NB) })).filter(B => B.L > 0.09).sort((p, q) => q.L - p.L).slice(0, 7).sort((p, q) => p.t - q.t);
    if (kids.length < 2) return; const turn = []; for (let i = 1; i < N - 1; i++) { const p = line[i - 1], q = line[i], r = line[i + 1], u = [0, 1, 2].map(k => q[k] - p[k]), w = [0, 1, 2].map(k => r[k] - q[k]), cr = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]].map(v => v * (N - 1) ** 2); turn.push(cr[2], cr[1]); }
    all.push({ species, line, kids, turn, crook: Math.hypot(...turn), chord: Math.hypot(...[0, 1, 2].map(k => line[N - 1][k])) }); });
}
const by = {}; for (const A of all) (by[A.species] ||= []).push(A); for (const k in by) { const c = by[k].map(a => a.crook).sort((a, b) => a - b); console.log(k.padEnd(20), by[k].length, 'limbs, crook', c[0].toFixed(2), c[c.length >> 1].toFixed(2), c[c.length - 1].toFixed(2)); }
// the crooked half, then again and again the one least like those already taken
const c = all.map(a => a.crook).sort((a, b) => a - b), mid = c[c.length >> 1]; let rest = all.filter(a => a.crook >= mid && a.chord > 0.55); const got = [rest.sort((a, b) => b.crook - a.crook)[Math.floor(rest.length * 0.2)]], far = (a, b) => Math.hypot(...a.turn.map((v, i) => v - b.turn[i])) + (a.species === b.species ? 0 : 0.25); while (got.length < KEEP && rest.length) { let b = null, bd = -1; for (const a of rest) { if (got.includes(a)) continue; const d = Math.min(...got.map(g => far(a, g))); if (d > bd) { bd = d; b = a; } } if (!b) break; got.push(b); }
const q = v => Math.round(v * 1000), pack = l => l.flatMap(p => p.map(q));
const lic = '// Limb shapes grown with TreeGen Studio / ThreeJSTreeGen (https://github.com/SamG-Coder/ProcThreeTree), MIT License, see vendor/TREEGEN-LICENSE.\n';
const out = `// Canopy — js/grow/limbs.js: made by tools/bake-limbs.mjs, not by hand. ${got.length} great limbs of real kinds of trees, each in its own frame: root at 0, its end out along x, y up, as long as 1000.\n${lic}// line: ${N} points x, y, z, radius, evenly spaced. kids: its side branches, [how far along 0..1000, ${NB} points x, y, z, radius]\nexport const N = ${N}, NB = ${NB};\nexport const LIMBS = [\n${got.map(a => `  { of: ${JSON.stringify(a.species)}, line: [${pack(a.line)}], kids: [${a.kids.map(b => `[${q(b.t)}, ${pack(b.line)}]`).join(', ')}] }`).join(',\n')}\n];\n`;
fs.writeFileSync(new URL('../js/grow/limbs.js', import.meta.url), out); const n = {}; for (const a of got) n[a.species] = (n[a.species] || 0) + 1; console.log(`${all.length} limbs, ${got.length} kept`, JSON.stringify(n), `${(out.length / 1024).toFixed(0)} KB`);
