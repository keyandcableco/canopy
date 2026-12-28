#!/usr/bin/python3
"""Canopy: checks every number in assets/assets.json against the files it points at. Run: /usr/bin/python3 tools/bake_check.py   Ends with 0 when all is well."""
import json, os, sys
import numpy as np
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'assets')
GROUPS = {'fern', 'broad', 'small', 'shrub', 'epi', 'rock', 'log', 'stick', 'canopy', 'drape', 'needle'}; LEAFY = GROUPS - {'rock', 'log', 'stick'}


def main():
    bad = []; no = lambda *a: bad.append(' '.join(map(str, a))); A = json.load(open(os.path.join(ROOT, 'assets.json'))); disk = 0; card = 0
    for where in ('surfaces', 'species'):
        for n, s in A[where].items():
            for i, k in enumerate(('diff', 'nor', 'arh')):
                f = os.path.join(ROOT, s[k])
                if not os.path.exists(f): no(n, k, 'missing', s[k]); continue
                im = Image.open(f); im.load(); disk += os.path.getsize(f); w, h = im.size; card += w * h * 4 * 4 / 3
                if w != h or w & (w - 1): no(n, k, 'size', im.size)
                if 'size' in s and where == 'species' and s['size'][i] != w: no(n, k, 'is', w, 'not', s['size'][i])
                if where == 'species' and k == 'diff' and s['leaf'] and (im.mode != 'RGBA' or not 3 < np.asarray(im)[..., 3].mean() < 252): no(n, 'has no cut-out', im.mode)
    b = os.path.join(ROOT, A['bin']); raw = np.memmap(b, np.uint8); disk += len(raw); L = {k: v[0] for k, v in A['layout'].items()}; nv, ni = A['count']['v'], A['count']['i']; want = {'pos': 12, 'nor': 4, 'uv': 8, 'col': 4}; o = 0
    for k, w in want.items():
        if L[k] != o or L[k] % 4: no('layout', k, L[k], 'expected', o)
        o += nv * w
    if L['idx'] != o or o + ni * 4 != len(raw): no('layout idx', L['idx'], o, len(raw))
    g = lambda k, t, n, c: np.frombuffer(raw, t, n * c, L[k]).reshape(-1, c); pos, nor, uv, col, idx = g('pos', '<f4', nv, 3), g('nor', np.int8, nv, 4), g('uv', '<f4', nv, 2), g('col', np.uint8, nv, 4), g('idx', '<u4', ni, 1)[:, 0]
    if not np.isfinite(pos).all() or not np.isfinite(uv).all(): no('NaN in pos or uv')
    ln = np.linalg.norm(nor[:, :3].astype(float) / 127, axis=1)
    if ln.min() < .98 or ln.max() > 1.02: no('normals not unit:', ln.min(), ln.max(), int((np.abs(ln - 1) > .02).sum()))
    if nor[:, 3].any(): no('normal w not 0')
    v0 = i0 = 0; total = {}
    for n, m in A['meshes'].items():
        if m['group'] not in GROUPS: no(n, 'group', m['group'])
        if m['species'] not in A['species']: no(n, 'species', m['species'])
        P = []; t = [q['tris'] for q in m['lods']]; d = [q['dist'] for q in m['lods']]
        if any(b >= a for a, b in zip(t, t[1:])): no(n, 'triangles do not fall', t)
        if d[0] != 0 or any(b <= a for a, b in zip(d, d[1:])): no(n, 'distances', d)
        if m['group'] in LEAFY and t[-1] >= 24: no(n, 'last LOD', t[-1])
        if t[0] > (2500 if m['group'] in LEAFY else 6000): no(n, 'first LOD', t[0])
        for q in m['lods']:
            if q.get('species', m['species']) not in A['species']: no(n, 'lod species')
            if q['v'][0] != v0 or q['i'][0] != i0 or q['i'][1] != q['tris'] * 3: no(n, 'offsets', q)
            v0 += q['v'][1]; i0 += q['i'][1]; p, u, f = pos[q['v'][0]:v0], uv[q['v'][0]:v0], idx[q['i'][0]:i0]; P.append(p)
            if len(f) and f.max() >= q['v'][1]: no(n, 'index out of range', f.max(), q['v'][1])
            if len(np.unique(f)) != q['v'][1]: no(n, 'unused vertices')
            if u.min() < -.01 or u.max() > 1.01: no(n, 'uv out of 0..1', u.min(), u.max())
            T = p[f.reshape(-1, 3)]; fn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); s = (fn * nor[q['v'][0]:v0][f.reshape(-1, 3), :3].astype(float).mean(1)).sum(1); w = np.linalg.norm(fn, axis=1)
            if w[s < 0].sum() > .13 * w.sum(): no(n, 'LOD with', q['tris'], 'triangles:', round(100 * w[s < 0].sum() / w.sum()), '% of the surface faces against its normals')
        P = np.concatenate(P)
        if np.abs(P.min(0) - m['lo']).max() > .001 or np.abs(P.max(0) - m['hi']).max() > .001: no(n, 'lo/hi')
        total.setdefault(m['group'], []).append(f"{n} {'/'.join(map(str, t))} @{'/'.join(map(str, d[1:]))}m {np.round(np.subtract(m['hi'], m['lo']), 2).tolist()}")
    if v0 != nv or i0 != ni: no('totals', v0, nv, i0, ni)
    e = A['env']; E = np.fromfile(os.path.join(ROOT, e['file']), '<f2'); disk += E.nbytes
    if len(E) != e['w'] * e['h'] * 4 or not np.isfinite(E).all() or E.min() < 0: no('env', len(E))
    for k, v in total.items(): print(k); [print('   ', x) for x in v]
    print(f'on disk {disk / 1e6:.1f} MB; on the card with mips, uncompressed {card / 1e6:.0f} MB'); print('\n'.join(['BAD'] + bad) if bad else 'all good')
    if disk > 54e6: print('over 54 MB'); return 1
    return 1 if bad else 0


if __name__ == '__main__': sys.exit(main())
