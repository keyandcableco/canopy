#!/usr/bin/python3
"""Canopy: turns the CC0 scans (scans/) into the game's files (assets/). Run: /usr/bin/python3 tools/bake.py [--reuse | --surfaces]   (--reuse: keep the surfaces and the sky light that are already there; --surfaces: only make the surfaces that are missing, and leave everything else as it is)
What it writes is described in DEV.md. assets.json goes last and in one step, so nobody ever reads half a set; the check (bake_check.py) runs at the end."""
import json, os, sys, time
sys.dont_write_bytecode = True
import cv2
import numpy as np
from PIL import Image
import bake_canopy, bake_moss
from bake_cards import CardAtlas, shoot
from bake_core import blur3, occlusion, thin
from bake_io import ASSETS, SCANS, Mesh, area, fuse, gltf, hdr, join, parts, scan, tex, unit, weld
from bake_skin import U8, leaf_skin, lum, pack, to_srgb

T0 = time.time(); say = lambda *a: print(f'{time.time() - T0:6.1f}s', *a, flush=True); RNG = np.random.default_rng(7)
SUN = np.array([.42, 1, -.66]) / np.linalg.norm([.42, 1, -.66])                                       # js/const.js
# metres one repeat covers; how dark and how colourful next to the scan (these woods are wet and shaded, the scans are not)
SURF = {'bark_brown_02': (1.5, (.86, .84, .80), .95), 'japanese_camphor_bark': (1.3, (.42, .43, .40), .75), 'bark_willow_02': (1.6, (.52, .53, .50), .85), 'forest_leaves_02': (2.0, (.46, .44, .38), .62), 'forest_ground_04': (2.2, (.62, .56, .46), .95), 'brown_mud_leaves_01': (2.2, (.62, .66, .56), .80),
        'rock_face_03': (2.7, (.60, .64, .66), .55), 'mossy_rock': (3.0, (.66, .68, .58), .72),
        'snow_02': (2.0, (.96, .97, 1.0), .9), 'large_sandstone_blocks_01': (3.0, (.62, .62, .58), .7), 'concrete_layers_02': (2.6, (.60, .61, .60), .7)}       # winter ground; the stone of the old temple; the concrete of the works


def write(path, data):
    f = os.path.join(ASSETS, path); os.makedirs(os.path.dirname(f), exist_ok=True); t = f + '.part'
    if isinstance(data, bytes): open(t, 'wb').write(data)
    else: im, kw = data; im.save(t, **kw)
    os.replace(t, f); return os.path.getsize(f)


def jpg(a, q, full=False): return Image.fromarray(a), dict(format='JPEG', quality=q, subsampling=0 if full else 2, optimize=True)
def webp(a, q): return Image.fromarray(a), dict(format='WEBP', quality=q, method=5, exact=True, alpha_quality=95)


def surfaces(reuse):
    out = {}
    for n, (size, gain, sat) in SURF.items():
        f = {k: f'surf/{n}_{k}.jpg' for k in ('diff', 'nor', 'arh')}; out[n] = {'size': size, **f}
        if reuse and all(os.path.exists(os.path.join(ASSETS, x)) for x in f.values()): continue
        p = lambda k: os.path.join(SCANS, n, k + '.jpg'); c = tex(p('diff'), linear=True); l = lum(c)[..., None]; c = (l + (c - l) * sat) * np.array(gain, np.float32); a, h = tex(p('arm')), tex(p('disp')); h = h if h.ndim == 2 else h[..., 0]; lo, hi = np.percentile(h, (.5, 99.5)); arh = np.dstack([a[..., 0], a[..., 1], np.clip((h - lo) / (hi - lo), 0, 1)]); arh = arh.reshape(1024, 2, 1024, 2, 3).mean((1, 3))
        b = [write(f['diff'], jpg(U8(to_srgb(c)), 72 if 'rock' in n else 84)), write(f['nor'], jpg(np.asarray(Image.open(p('nor')).convert('RGB')), 74 if 'rock' in n else 86)), write(f['arh'], jpg(U8(arh), 86))]; say('surface', n, 'mean', c.reshape(-1, 3).mean(0).round(3), [x // 1024 for x in b], 'KB')
    return out


def env():
    """The light under a real mossy forest, turned about so that its brightest spot stands over the sun's compass point. Row 0 is straight up; u .5 looks along -z, u .75 along +x."""
    a = hdr(os.path.join(SCANS, 'mossy_forest', 'mossy_forest.hdr')); H, W = 256, 512; k = a.shape[0] // H; a = a.reshape(H, k, W, k, 3).mean((1, 3)) * np.array([1.18, 1.0, .66], np.float32); l = lum(a)          # the scan was balanced for its shade, so its sky is far too blue
    el =(0.5 - (np.arange(H) + .5) / H) * np.pi; soft = blur3(np.tile(l, (1, 3)), 4)[:, W:2 * W]; y, x = np.unravel_index(soft.argmax(), l.shape)
    want = (np.arctan2(SUN[0], -SUN[2]) / (2 * np.pi) + .5) * W; a = np.roll(a, int(round(want - x - .5)), 1); x = int(want); w = np.cos(el)[:, None]; mean = (a * w[..., None]).sum((0, 1)) / (w.sum() * W); up = np.clip(np.sin(el), 0, 1)[:, None] * w; irr = (a * up[..., None]).sum((0, 1)) / (up.sum() * W); dn = np.clip(-np.sin(el), 0, 1)[:, None] * w; irrd = (a * dn[..., None]).sum((0, 1)) / (dn.sum() * W)
    ph = (x + .5) / W * 2 * np.pi - np.pi; d = [np.sin(ph) * np.cos(el[y]), np.sin(el[y]), -np.cos(ph) * np.cos(el[y])]; f = np.dstack([a, np.ones((H, W))]).astype('<f2'); write('env.bin', f.tobytes())
    r = {'file': 'env.bin', 'w': W, 'h': H, 'mean': mean.round(4).tolist(), 'up': irr.round(4).tolist(), 'down': irrd.round(4).tolist(), 'bright': {'dir': np.round(d, 3).tolist(), 'rgb': a[y, x].round(2).tolist(), 'max': round(float(a.max()), 1)}}; say('env', r); return r


# ---- plants
def dress(m, skin, below=.1, root=(0, 0, 0), floor=True, leafy=True):
    """Give a scanned plant its vertex colours: ao, sway, a number per leaf."""
    t, k = parts(m); m.leaf[m.idx.ravel()] = np.repeat(t, 3); m.col[:, 0] = np.clip(occlusion(m, skin, below=below) * 1.12, 0, 1) * 255; d = np.linalg.norm(m.pos - np.asarray(root), axis=1); m.col[:, 1] = np.clip(d / d.max(), 0, 1) ** 1.5 * 255 if leafy else 0
    r = RNG.uniform(0, 255, k); ar = area(m); f = m.nor[m.idx].mean(1) * ar[:, None]; tube = np.array([np.linalg.norm(f[t == i].sum(0)) / max(ar[t == i].sum(), 1e-12) < .45 for i in range(k)]); r[tube] = 128; m.col[:, 2] = r[m.leaf]; return m


def leafy(name, nodes, want, group, k, uv=.35, drop=None):
    """One scan's plants: {game name: (node, target triangles per LOD)}."""
    return name, nodes, want, group, k, uv, drop


class Set:
    def __init__(s): s.skins, s.meshes, s.cards = {}, {}, CardAtlas(2048, 'cards')
    def add(s, name, group, skin, lods, cards=0, px=110, base=None, lean=0.):
        """lods: [(mesh, from this many metres)]; cards: how many cards the last LOD has, and where it starts is the last entry (None, dist)."""
        if skin.name not in s.skins: s.skins[skin.name] = skin
        e = {'group': group, 'species': skin.name, 'lods': [(m, d, skin.name) for m, d in lods if m is not None]}
        if cards: src = base or lods[0][0]; s.cards.add(name, shoot(src, skin, cards, px * 1.35, np.random.default_rng(len(s.cards.jobs)), lean=lean), src, skin); e['far'] = lods[-1][1]
        s.meshes[name] = e


def plants(S):
    def go(scan_, group, names, k, targets, dists, cards, px, size, tidy=None, narrow=0, bend=0., skin=None):
        ms = gltf(scan_); sk = skin or leaf_skin(scan_, list(ms.values()), size, narrow=narrow)
        for game, node in names.items():
            m = node if isinstance(node, Mesh) else ms[node]
            if tidy: m = tidy(m)
            m = fuse(m).move(k=k)
            if bend: r = np.hypot(m.pos[:, 0], m.pos[:, 2]); m.pos[:, 1] -= bend * r ** 2
            dress(m, sk); L = [thin(m, t) for t in targets]; f = min(1.6, max(.6, np.linalg.norm(m.hi() - m.lo()) / 1.0) ** .7); S.add(game, group, sk, [(q, round(d * f, 1) if d else 0) for q, d in zip(L, dists)] + [(None, round(dists[-1] * f, 1))], cards, px / k ** .25, base=L[0], lean={'shrub': .25, 'broad': .12, 'fern': .08}.get(group, 0))
        say(scan_, group, 'done'); return sk
    fern = go('fern_02', 'fern', {f'fern_02_{c}': f'fern_02_{c}' for c in 'abcd'}, 1.25, (2300, 700, 230), (0, 4.5, 10, 18), 11, 110, 2048)
    go('fern_02', 'epi', {'epi_fern_a': 'fern_02_a', 'epi_fern_b': 'fern_02_d'}, 1.0, (800, 260), (0, 5, 13), 9, 120, 2048, bend=1.5, skin=fern)
    nodes = [n for n in sorted(gltf('anthurium_botany_01'), key=lambda n: n[-1])]
    an = go('anthurium_botany_01', 'broad', {'anthurium_' + n[-1]: n for n in nodes}, 1.35, (2300, 520, 170), (0, 5, 11, 19), 9, 95, 2048, narrow=26)
    go('anthurium_botany_01', 'epi', {'epi_anthurium_a': nodes[3], 'epi_anthurium_b': nodes[5]}, 1.5, (1300, 300), (0, 5, 14), 8, 110, 2048, skin=an)
    go('calathea_orbifolia_01', 'broad', {f'calathea_{c}': f'calathea_orbifolia_01_{c}' for c in 'abcde'}, 1.6, (1800, 420, 150), (0, 5, 11, 19), 10, 100, 2048)
    go('weed_plant_02', 'broad', {f'weed_{c}': f'weed_plant_02_{c}_LOD0' for c in 'abcde'}, 2.4, (1700, 420, 140), (0, 5, 11, 18), 8, 110, 1024, narrow=17)
    so = gltf('shrub_sorrel_01'); bits = []
    for n, m in so.items():
        t, k = parts(m); c = np.array([m.uv[np.unique(m.idx[t == i])].mean(0) for i in range(k)]); flower = ((c[:, 0] > .43) & (c[:, 0] < .83) & (c[:, 1] > .40) & (c[:, 1] < .78)) | (c[:, 0] > .94) | ((c[:, 0] > .43) & (c[:, 0] < .54) & (c[:, 1] > .25) & (c[:, 1] < .52)); keep = ~flower[t]
        if keep.any(): bits.append(m.keep(keep))

    def patch(seed, n, r):
        g = np.random.default_rng(seed); o = []
        for i in range(n): a, q = i * 2.399963, np.sqrt((i + .3) / n) * r; m = bits[g.integers(len(bits))]; y = g.uniform(0, 6.28); c, s = np.cos(y), np.sin(y); o.append(m.move(np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]), (np.cos(a) * q + g.normal(0, .008), 0, np.sin(a) * q + g.normal(0, .008)), g.uniform(.8, 1.35)))
        return join(o)
    go('shrub_sorrel_01', 'small', {'sorrel_a': patch(1, 9, .085), 'sorrel_b': patch(2, 16, .13), 'sorrel_c': patch(3, 5, .05)}, 1.8, (1500, 420), (0, 3.5, 9), 8, 170, 1024)

    def green_only(flowers):
        def f(m):
            t, k = parts(m); c = np.array([m.uv[np.unique(m.idx[t == i])].mean(0) for i in range(k)]) * 2048; box = lambda x0, y0, x1, y1: (c[:, 0] > x0) & (c[:, 0] < x1) & (c[:, 1] > y0) & (c[:, 1] < y1); bad = box(850, 290, 1260, 480) | box(1500, 280, 2000, 540) | box(300, 880, 620, 1430) | box(620, 60, 1020, 230)
            if not flowers: bad |= box(560, 490, 1110, 1010) | box(1620, 1210, 2030, 1600)
            m = m.keep(~bad[t]); t, k = parts(m)
            for i in range(k):                                                                          # the stems' bark repeats down the picture; squeeze it to one length so that nothing needs a repeating texture
                v = np.unique(m.idx[t == i]); y = m.uv[v, 1]
                if y.min() < 0 or y.max() > 1: m.uv[v, 1] = .02 + .96 * (y - y.min()) / np.ptp(y)
            return m
        return f
    pe = go('periwinkle_plant', 'small', {'periwinkle_a': 'periwinkle_plant_03_LOD0', 'periwinkle_c': 'periwinkle_plant_05_LOD0'}, 1.9, (1500, 420), (0, 4, 10), 9, 150, 1024, tidy=green_only(False)); go('periwinkle_plant', 'small', {'periwinkle_b': 'periwinkle_plant_02_LOD0'}, 1.9, (1900, 520), (0, 4, 10), 10, 150, 1024, tidy=green_only(True), skin=pe)
    go('shrub_03', 'shrub', {f'shrub_03_{c}': f'shrub_03_{c}' for c in 'abcd'}, 2.7, (2100, 640), (0, 5, 13), 11, 130, 1024)
    m = gltf('shrub_04')['shrub_04']; t, k = parts(m); lo = np.array([m.pos[m.idx[t == i], 0].min() for i in range(k)]); hi = np.array([m.pos[m.idx[t == i], 0].max() for i in range(k)]); big = np.argsort(-np.bincount(t))[:12]; low = np.array([m.pos[m.idx[t == i], 1].min() for i in range(k)]); stems = sorted((i for i in range(k) if low[i] < .004), key=lambda i: lo[i]); foot = []
    for i in stems:
        q = m.pos[m.idx[t == i].ravel()]; b = q[q[:, 1] < q[:, 1].min() + .003].mean(0)
        if not foot or abs(b[0] - foot[-1][0]) > .04: foot.append(b)
    say('shrub_04 stands on', np.round(foot, 3).tolist()); cx = np.array([m.pos[m.idx[t == i]].reshape(-1, 3).mean(0)[0] for i in range(k)]); order = np.sort(cx); edges = [(-9)] + [split(cx, a[0], b[0]) for a, b in zip(foot, foot[1:])] + [9]; bush = {}
    for j, b in enumerate(foot): q = (cx > edges[j]) & (cx <= edges[j + 1]); bush['shrub_04_' + 'abcd'[j]] = m.keep(q[t]).move(t=-np.array([b[0], 0, b[2]]))
    go('shrub_04', 'shrub', bush, 5.5, (2450, 1050), (0, 6, 15), 11, 110, 1024)


def split(x, a, b):
    """The widest gap between a and b."""
    s = np.sort(x[(x > a) & (x < b)]); s = np.r_[a, s, b]; i = np.diff(s).argmax(); return (s[i] + s[i + 1]) / 2


def hard(S, mat):
    """Rocks, logs and sticks: thinned with their seams, moss painted over the tops."""
    def pics(n, gain, sat, part=''):
        c, no = tex(scan(n, 'diff', part), linear=True), tex(scan(n, 'nor_gl', part)); from bake_skin import arm_of
        r = arm_of(n, part).copy(); l = lum(c)[..., None]; c = (l + (c - l) * sat) * np.array(gain, np.float32); r[..., 1] = np.clip(r[..., 1] * .92, .15, 1); r[..., 2] = 0; return c, no, r

    def go(n, picks, group, k, targets, dists, gain, sat, size, much, sink=.12, nor=1):
        ms = gltf(n); got = {}
        for game, node in picks.items():
            m = fuse(ms[node]).move(k=k); lo, hi = m.lo(), m.hi(); c = (lo + hi) / 2; m = m.move(t=(-c[0], -lo[1] - sink * (hi[1] - lo[1]), -c[2])); got[game] = m
        c, no, r = pics(n, gain, sat)
        if 'set' in n: c, no, r = quarters(list(got.values()), c, no, r)
        if much: c, no, r = bake_moss.overgrow(n, c, no, r, list(got.values()), mat, much=much)
        sk = pack(n, c, None, no, r, size, leaf=False, nor=nor)
        for game, m in got.items(): m.col[:, 0] = np.clip(occlusion(m, sk, below=.15, through=0) * 1.15, 0, 1) * 255; m.col[:, 1] = 0; m.col[:, 2] = RNG.integers(60, 200); L = [(lower(m, t, k), d) for t, d in zip(targets, dists)]; S.add(game, group, sk, [l for i, l in enumerate(L) if not i or l[0].tris < .8 * L[i - 1][0].tris])
        say(n, group, 'done')

    def quarters(ms, *pics):
        """The rock sets keep each rock in one ninth of the picture. We use at most four of them: give each a quarter, so that the moss has half as many pixels again to live in."""
        S = pics[0].shape[0]; out = [np.zeros_like(p) for p in pics]; h = S // 2
        for i, m in enumerate(ms):
            cell = np.floor(m.uv.mean(0) * 3) / 3; at = np.array([i % 2, i // 2]) / 2; x, y = (np.clip((np.arange(h) + .5) / 1.5 - .5 + cell[j] * S, 0, S - 1).astype(np.float32) for j in (0, 1)); gx, gy = np.meshgrid(x, y)
            for p, o in zip(pics, out): o[int(at[1] * S):int(at[1] * S) + h, int(at[0] * S):int(at[0] * S) + h] = cv2.remap(p, gx, gy, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).clip(0, 1)
            m.uv = (np.clip((m.uv - cell) * 1.5, .001, .499) + at).astype(np.float32)
        return out

    def lower(m, t, k):
        """Thinned, but not so far that it loses its outline: a scan whose picture is in many scraps runs out of edges it may collapse and starts eating its corners."""
        full = np.ptp(m.pos, 0); most = min(900, 2.2 * t)
        while True:
            q = thin(m, t, uv=.5, nor=.02 * k)
            if t > most or np.abs(np.ptp(q.pos, 0) / full - 1).max() < .05: break
            t = int(t * 1.4)
        w = weld(q.pos, 1e-5); fn = np.cross(q.pos[q.idx[:, 1]] - q.pos[q.idx[:, 0]], q.pos[q.idx[:, 2]] - q.pos[q.idx[:, 0]])
        if ((fn * q.nor[q.idx].mean(1)).sum(1) < 0).mean() > .05: n = np.zeros_like(q.pos, float); np.add.at(n, w[q.idx].ravel(), np.repeat(fn, 3, 0)); q.nor = unit(n[w]).astype(np.float32)      # so thin that the scan's normals no longer fit: take the faces' own
        return q

    go('rock_moss_set_01', {'rock_a': 'rock_moss_set_01_rock01', 'rock_b': 'rock_moss_set_01_rock02', 'rock_c': 'rock_moss_set_01_rock04', 'rock_d': 'rock_moss_set_01_rock05'}, 'rock', 1.0, (4500, 1000, 260), (0, 9, 26), (.55, .56, .52), .8, 2048, .50)
    go('rock_moss_set_02', {'rock_e': 'rock_moss_set_02_rock07', 'rock_f': 'rock_moss_set_02_rock11', 'rock_g': 'rock_moss_set_02_rock12'}, 'rock', 1.0, (4000, 900, 240), (0, 8, 24), (.60, .62, .58), .8, 2048, .46)
    go('boulder_01', {'rock_h': 'boulder_01'}, 'rock', 1.0, (6000, 1300, 300), (0, 8, 24), (.50, .52, .50), .6, 2048, .50, nor=2)
    go('dead_tree_trunk', {'log_a': 'dead_tree_trunk'}, 'log', 1.9, (5000, 1000, 220), (0, 8, 24), (.95, .92, .85), .9, 2048, .60, sink=.10)
    go('dead_tree_trunk_02', {'log_b': 'dead_tree_trunk_02'}, 'log', 1.5, (6000, 1200, 260), (0, 8, 24), (.55, .52, .47), .8, 2048, .55, sink=.06)
    go('dry_branches_medium_01', {f'stick_{c}': f'dry_branches_medium_01_{c}' for c in 'abc'}, 'stick', 1.6, (1100, 260, 60), (0, 4, 12), (.42, .42, .38), .8, 1024, .35, sink=.05)


def grown(S):
    """Moss tufts, branch ends, vines."""
    sk, tufts, mat = bake_moss.build()
    for n, L in tufts.items(): S.add(n, 'epi', sk, list(zip(L, (0, 3.5, 9))))
    say('moss done'); can, ck = bake_canopy.build(); say('canopy grown')
    for n, (a, b) in can.items():
        g = 'canopy' if n.startswith('canopy') else 'drape'; reach = np.linalg.norm(a.pos, axis=1).max(); a.col[:, 0] = np.clip(occlusion(a, ck, below=.45) * 1.08, 0, 1) * 255; b.col[:, 0] = np.clip(occlusion(a, ck, below=.45, q=b, bias=.05) * 1.08, 0, 1) * 255
        for m in (a, b): bake_canopy.sway(m, reach=reach)
        far = a.keep(a.col[a.idx[:, 0], 3] > 0); a.col[:, 3] = b.col[:, 3] = 255
        S.add(n, g, ck, [(a, 0), (b, 8.5 if g == 'canopy' else 6), (None, 22 if g == 'canopy' else 16)], 11, 95 if g == 'canopy' else 78, base=far, lean=.2 if g == 'canopy' else 0)
    fk = S.skins['fern_02']; m = hanging_fern(); reach = np.linalg.norm(m.pos, axis=1).max(); m.col[:, 0] = np.clip(occlusion(m, fk, below=.45) * 1.08, 0, 1) * 255; S.add('drape_d', 'drape', fk, [(thin(m, 1300), 0), (thin(m, 360), 6), (None, 15)], 9, 90, base=m); say('hanging fern done'); return mat


def hanging_fern():
    """Fronds that spring from a limb and hang over it, a metre and more."""
    m = gltf('fern_02')['fern_02_b']; t, k = parts(m); g = np.random.default_rng(4); out = []
    for i in range(k):
        f = m.keep(t == i); d = np.linalg.norm(f.pos * (1, 0, 1), axis=1); root = f.pos[d.argmin()]; v = f.uv[:, 1]; s = (v.max() - v) / (v.max() - v.min() + 1e-6)
        if np.linalg.norm(root) > .12 or len(out) == 13: continue
        L = np.ptp(np.linalg.norm(f.pos - root, axis=1)); mid = np.array([np.average(f.pos, 0, np.exp(-((s - q) / .06) ** 2) + 1e-9) for q in np.linspace(0, 1, 9)]); cen = np.stack([np.interp(s, np.linspace(0, 1, 9), mid[:, j]) for j in range(3)], 1); ax = unit(np.stack([np.interp(s, np.linspace(0, 1, 9), np.gradient(mid, axis=0)[:, j]) for j in range(3)], 1)); off = f.pos - cen; off -= ax * (off * ax).sum(1)[:, None]; n0 = np.cross(ax, [0, 1, 0]); side = unit(n0); x = (off * side).sum(1); z = (off * np.cross(side, ax)).sum(1)
        a = len(out) * 2.399963 + g.normal(0, .2); ln = g.uniform(.75, 1.25); q = s[:, None]; ang = 1.0 - 2.55 * np.clip(q * 1.25, 0, 1) ** .75; steps = np.linspace(0, 1, 40); an = 1.0 - 2.55 * np.clip(steps * 1.25, 0, 1) ** .75; rr = np.cumsum(np.cos(an)) / 40 * ln; yy = np.cumsum(np.sin(an)) / 40 * ln; r = np.interp(s, steps, rr); y = np.interp(s, steps, yy); o, u = np.array([np.cos(a), 0, np.sin(a)]), np.array([-np.sin(a), 0, np.cos(a)]); A = ang[:, 0]; nrm = -np.sin(A)[:, None] * o + np.cos(A)[:, None] * np.array([0, 1, 0]); k_ = ln / max(L, .2)
        q = f.copy(); q.pos = (o * r[:, None] + np.array([0, 1, 0]) * y[:, None] + u * (x * k_)[:, None] + nrm * (z * k_)[:, None]).astype(np.float32); q.nor = unit(nrm + u * (x / (np.abs(x).max() + 1e-6) * .3)[:, None]).astype(np.float32); fn = np.cross(q.pos[q.idx[:, 1]] - q.pos[q.idx[:, 0]], q.pos[q.idx[:, 2]] - q.pos[q.idx[:, 0]])
        if (fn * q.nor[q.idx].mean(1)).sum() < 0: q.idx = q.idx[:, ::-1].copy()
        q.col[:, 1] = np.clip(s ** 1.4 * 255, 0, 255); q.col[:, 2] = g.integers(0, 255); out.append(q)
    return join(out)


def save(S, surf, sky):
    cards, ck = S.cards.finish(); S.skins['cards'] = ck; say('cards: cut, cover next to the plant, spread, grown', S.cards.cuts)
    thin_ = {k: v[1] for k, v in S.cards.cuts.items() if not .9 < v[1] < 1.1}; assert not thin_, f'far cards that cover less or more than their plant: {thin_}'
    for n, m in cards.items(): S.meshes[n]['lods'].append((m, S.meshes[n]['far'], 'cards'))
    A = {'surfaces': surf, 'species': {}, 'meshes': {}}; kb = 0
    for n, s in S.skins.items():
        f = {k: f'plants/{n}_{k}.webp' for k in ('diff', 'nor', 'arh')}; b = [write(f['diff'], webp(s.diff, 88)), write(f['nor'], webp(s.nor, 88)), write(f['arh'], webp(s.arh, 84))]; kb += sum(b) // 1024; A['species'][n] = {**f, 'leaf': bool(s.leaf), 'size': [s.diff.shape[0], s.nor.shape[0], s.arh.shape[0]]}; say(n, s.diff.shape, s.nor.shape[0], s.arh.shape[0], [x // 1024 for x in b], 'KB')
    P, N, U, C, I, nv, ni = [], [], [], [], [], 0, 0
    for n, e in S.meshes.items():
        L = []; al = np.concatenate([m.pos for m, _, _ in e['lods']])
        for m, d, sp in e['lods']:
            q = {'tris': m.tris, 'dist': d, 'v': [nv, len(m.pos)], 'i': [ni, m.tris * 3]}; q.update({'species': sp} if sp != e['species'] else {}); L.append(q); P.append(m.pos.astype('<f4')); nn = unit(m.nor); nn = np.where(np.isfinite(nn).all(1)[:, None] & (np.linalg.norm(nn, axis=1) > .5)[:, None], nn, (0, 1, 0)); N.append(np.c_[np.round(nn * 127), np.zeros(len(nn))].astype(np.int8)); U.append(m.uv.astype('<f4')); C.append(m.col.astype(np.uint8)); I.append(m.idx.astype('<u4').ravel()); nv += len(m.pos); ni += m.tris * 3
        A['meshes'][n] = {'species': e['species'], 'group': e['group'], 'lo': al.min(0).round(4).tolist(), 'hi': al.max(0).round(4).tolist(), 'lods': L}
    blob, lay = b'', {}
    for k, v in (('pos', P), ('nor', N), ('uv', U), ('col', C), ('idx', I)): lay[k] = [len(blob)]; blob += np.concatenate(v).tobytes()
    old = os.path.join(ASSETS, 'assets.json'); A.update(bin='meshes.bin', layout=lay, env=sky, count={'v': nv, 'i': ni}); write('meshes.bin', blob); write('assets.json', json.dumps(A, separators=(',', ':')).encode()); say('meshes.bin', len(blob) // 1024, 'KB;', nv, 'vertices', ni // 3, 'triangles;', len(A['meshes']), 'meshes; plant pictures', kb, 'KB')


if __name__ == '__main__':
    if '--surfaces' in sys.argv: f = os.path.join(ASSETS, 'assets.json'); A = json.load(open(f)); A['surfaces'] = surfaces(True); write('assets.json', json.dumps(A, separators=(',', ':')).encode()); import bake_check; sys.exit(bake_check.main())
    reuse = '--reuse' in sys.argv; old = os.path.join(ASSETS, 'assets.json'); surf = surfaces(reuse); sky = json.load(open(old))['env'] if reuse and os.path.exists(old) and os.path.exists(os.path.join(ASSETS, 'env.bin')) else env()
    S = Set(); plants(S); mat = grown(S); hard(S, mat); save(S, surf, sky); import bake_needles; bake_needles.main()      # (the conifers add themselves behind everything else: bake_needles.py)
    import bake_check; sys.exit(bake_check.main())
