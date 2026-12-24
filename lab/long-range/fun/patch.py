# Variants of land and planting in a private copy of Canopy's js (never in the project): water level, a gorge, a step in the land, fewer and bigger trees.
P = '/tmp/claude-1000/s/775015368456/scratchpad/lr/fun/proto/'
G = 'globalThis.PROTO'
def sub(f, a, b):
    s = open(P + f).read(); assert s.count(a) >= 1, (f, a); open(P + f, 'w').write(s.replace(a, b, 1))
sub('js/grow/land.js', 'this.nz = nz; this.waterY = 0;', f'this.nz = nz; this.waterY = {G}?.water || 0;')
sub('js/grow/land.js', "return lerp(bed, t, bank) + fine * (0.25 + 0.75 * sat((d - w) / 5));", f"""let H = lerp(bed, t, bank) + fine * (0.25 + 0.75 * sat((d - w) / 5));
    const Q = {G}; if (Q?.gorge) {{ const e = d - w - 1.6 - 1.5 * n2(x / 11, z / 11) - 0.7 * n2(x / 4, z / 4), a = Q.gorge; H += a * (0.45 * smooth(0, 2.6, e) + 0.55 * smooth(3.4 + n2(z / 9, 3), 7.5, e)); }}
    return H;""")
sub('js/grow/plan.js', 'const giant = (x, z, R, p) => {', f'const giant = (x, z, R, p) => {{ if ({G}?.hall) R *= {G}.hall;')
sub('js/grow/plan.js', "r.in(30, 34) + R * 5.5", f"(r.in(30, 34) + R * 5.5) * ({G}?.tall || 1)")
sub('js/grow/plan.js', 'const place = (count, tries, make, gapTall, gapSelf, all) => {', f'const place = (count, tries, make, gapTall, gapSelf, all) => {{ count = Math.round(count * ({G}?.few ?? 1));')
print('patched')
