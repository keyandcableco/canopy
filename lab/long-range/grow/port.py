#!/usr/bin/python3
# Copies today's growers into the scratch folder and changes the few lines that tie them to the 240 m square. Everything else stays as it is, so the quality is today's.
import os, shutil
SRC = '/home/gregory/canopy/js/'; OUT = '/tmp/claude-1000/s/775015368456/scratchpad/lr/grow/js/'
os.makedirs(OUT + 'grow', exist_ok=True); os.makedirs(OUT + 'fly', exist_ok=True)
count = 0
def port(name, edits):
    global count
    s = open(SRC + name).read()
    for a, b, n in edits:
        assert s.count(a) == n, (name, a[:80], s.count(a)); s = s.replace(a, b); count += n
    open(OUT + name, 'w').write(s)
for f in ['const.js', 'grow/num.js', 'fly/collide.js']: shutil.copy(SRC + f, OUT + f)

port('grow/plan.js', [
    ('class Keep {', 'export class Keep {', 1),
    ('function fins(r, t, road, wins) {', 'export function fins(r, t, road, wins) {', 1),
    ('Math.abs((x - W.x) * W.n[0] + (z - W.z) * W.n[2]) < 6.5 && Math.abs((x - W.x) * W.u[0] + (z - W.z) * W.u[2])', 'Math.abs((x - W.x) * W.n0[0] + (z - W.z) * W.n0[2]) < 6.5 && Math.abs((x - W.x) * W.u0[0] + (z - W.z) * W.u0[2])', 1),
])
port('grow/skin.js', [
    ('const near = Math.hypot(t.x, t.z) < this.reach, F', 'const near = t.near, F', 1),
    ('if (Math.hypot(a[0], a[2]) > this.reach && Math.hypot(b[0], b[2]) > this.reach) return;', 'if (!this.reach(a[0], a[2]) && !this.reach(b[0], b[2])) return;', 1),
    ('const k = surf + 3 * (Math.floor(x / CELL + 0.5) + 8 + 32 * (Math.floor(z / CELL + 0.5) + 8));', 'const k = surf + 3 * (Math.floor(x / CELL + 0.5) + 512 + 1024 * (Math.floor(z / CELL + 0.5) + 100000));', 1),
    ('this.P = new Float32Array(3 * 40000); this.N = new Float32Array(3 * 40000); this.V = new Float32Array(40000); this.O = new Float32Array(40000);', 'this.P = SP; this.N = SN; this.V = SV; this.O = SO;', 1),
    ('class Buf {', 'const SP = new Float32Array(3 * 40000), SN = new Float32Array(3 * 40000), SV = new Float32Array(40000), SO = new Float32Array(40000);          // working room, shared by all pieces\nclass Buf {', 1),
])
port('grow/trees.js', [
    ('near = Math.hypot(t.x, t.z) < this.reach', 'near = t.near', 3),
    ('Object.assign(this, { r: rng(seed, \'trees\'), land, skin, keep, trees, reach, leaves: [], anchors: [] });', 'Object.assign(this, { seed, r: null, land, skin, keep, trees, reach, leaves: [], anchors: [] });', 1),
    ('const e = q.cx || q.axis(q.top), D', 'const e = q.cx0, D', 1),
    ('> D * t.crown / (t.crown + q.crown) - gap', '> D * t.crown / (t.crown + q.crown0) - gap', 1),
])
# the two methods that looked at the whole square
s = open(OUT + 'grow/trees.js').read(); a = s.index('  grow() {'); b = s.index("  // is (x, z) in t's own part of the sky?")
s = s[:a] + '''  // mine: the trees of this piece; all: those of the pieces beside it too. Each tree has its own random numbers, so it grows the same whoever grows it.
  grow(mine, all) {
    const big = all.filter(t => t.kind === 'giant'), mids = all.filter(t => t.kind === 'mid');
    for (const t of mine) { this.r = rng(this.seed, 'grow:' + t.key); const l = t.kind === 'giant' ? big : t.kind === 'mid' ? mids : null, g = t.kind === 'giant' ? 1 : 0.5; if (l) t.nb = l.filter(q => q !== t && Math.hypot(q.x - t.x, q.z - t.z) < t.crown0 + q.crown0 + g);
      if (t.kind === 'giant') { t.cx = t.cx0; this.share(t, big); this.giant(t); } else if (t.kind === 'mid') this.middle(t); else this.pole(t); }
  }
  // points of the sky on an uneven grid, each given to the giant nearest to it for its size (the same rule as today, asked from the tree's side)
  share(t, big) {
    const step = t.near ? 2.7 : 4.3, c = t.cx0, R = 1.7 * t.crown0, l = big.filter(q => q !== t && Math.hypot(q.cx0[0] - c[0], q.cx0[1] - c[1]) < R + 1.8 * q.crown0); t.pts = [];
    for (let i = Math.floor((c[0] - R) / step); i * step < c[0] + R; i++) for (let k = Math.floor((c[1] - R) / step); k * step < c[1] + R; k++) { const h = hash(i, k, this.seed), x = (i + 0.15 + 0.7 * h()) * step, z = (k + 0.15 + 0.7 * h()) * step, da = Math.hypot(x - c[0], z - c[1]) / t.crown0; if (da > 1.7) continue;
      let ok = true, db = 9; for (const q of l) { const d = Math.hypot(x - q.cx0[0], z - q.cx0[1]) / q.crown0; if (d < da) { ok = false; break; } if (d < db) db = d; } if (ok && (db - da) * t.crown0 > 0.55 + 0.5 * h()) t.pts.push([x, z, da * t.crown0]); }
  }
''' + s[b:]
s = s.replace("import { rng, sat,", "import { hash } from './hash.js';\nimport { rng, sat,", 1); open(OUT + 'grow/trees.js', 'w').write(s)
port('grow/windows.js', [
    ("Object.assign(this, { r: rng(seed, 'windows'), land, skin, grove, keep, logs: [] });", 'Object.assign(this, { seed, r: null, land, skin, grove, keep, logs: [] });', 1),
    ('grow(wins) { const r = this.r; for (const W of wins) { if', "grow(wins) { for (const W of wins) { const r = this.r = this.grove.r = rng(this.seed, 'glaze:' + W.key); if", 1),
])
port('grow/vines.js', [
    ("near = t => Math.hypot(t.x, t.z) < reach", 'near = t => t.near', 1),
    ('(Math.floor(x / 6) + 40) * 100 + Math.floor(z / 6) + 40', 'Math.floor(x / 6) * 1e6 + Math.floor(z / 6)', 1),
    ("export function growVines(seed, {", "export function growVines(seed, name, {", 1), ("rng(seed, 'vines')", 'rng(seed, name)', 1),
])
port('grow/plants.js', [])
port('grow/light.js', [])
print(count, 'places changed')
