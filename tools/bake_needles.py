#!/usr/bin/python3
"""Canopy bake: conifers. The fir and pine saplings of Poly Haven carry every needle as geometry (150,000 triangles a metre of tree): far too much to draw, but a perfect model to photograph.
Each side shoot of a sapling (its twigs, found by what touches what, and the needles nearest to them) is photographed flat on into one atlas, species `needle`. A shoot is 20 cm of thin twig: boughs
laid of shoots alone one sees through. So shoots are first laid into fronds (a fir's flat spray, a pine's branch end), those photographed again, and the boughs built of the fronds
the way fir and pine carry them: a fir's hang like the tiles of a roof, a pine's stand round upturned bare wood; and whole young trees, whorl over whorl. All in the group `needle`:
  fir_a..c, pine_a, pine_b     a bough growing along +y from its origin, its upper side facing +z (the grower turns it so)
  firlet_a, firlet_b, pinelet_a     a young tree standing on its origin
Run: /usr/bin/python3 tools/bake_needles.py     It ADDS to assets/ (meshes.bin, assets.json, plants/needle_*.webp) and leaves every mesh that is there exactly where it is, numbers and all: the
jungle is grown from those numbers and must not change. Run again it replaces its own meshes, which are always the last. bake.py calls it at its end."""
import json, os, sys
sys.dont_write_bytecode = True
import numpy as np
from scipy import ndimage as nd
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from bake_canopy import A, GOLD, Atlas, place, polar, sway, tube
from bake_core import frame, occlusion, picture
from bake_io import ASSETS, CT, NC, SCANS, Mesh, area, join, parts, scan, tex, unit
from bake_skin import arm_of, blur, green, lum, pack

GROUP = 'needle'; PX = 1000                                                                         # pixels a metre of sapling
# what the needles should average to (linear): a fir's dark blue-green, a pine's greyer, yellower green. Winter dulls them further at run time
SCAN = {'fir': ('fir_sapling', 'twigs', 'fir_sapling_a', 20, (0, 1, 6, 9, 11, 13), (.016, .038, .026)), 'pine': ('pine_sapling_small', 'twig', 'pine_sapling_small_a', 40, (0, 1, 2, 4, 5, 6), (.021, .041, .027))}


def sapling(name, tw, node):
    """The needles and twigs of one sapling (the glTF holds the stem as another material, which bake_io.gltf would hand us instead)."""
    f = os.path.join(SCANS, name, name + '.gltf'); g = json.load(open(f)); raw = open(os.path.join(SCANS, name, g['buffers'][0]['uri']), 'rb').read()

    def acc(i):
        a = g['accessors'][i]; b = g['bufferViews'][a['bufferView']]; n, c, t = a['count'], NC[a['type']], np.dtype(CT[a['componentType']]); o = b.get('byteOffset', 0) + a.get('byteOffset', 0); st = b.get('byteStride', 0) or c * t.itemsize
        return np.ndarray((n, c), t, raw, o, (st, t.itemsize)).copy()
    for n in g['nodes']:
        for p in g['meshes'][n['mesh']]['primitives']:
            if n['name'] == node and tw in g['materials'][p['material']]['name']: at = p['attributes']; return Mesh(acc(at['POSITION']), acc(at['NORMAL']), acc(at['TEXCOORD_0']), acc(p['indices']))


def graded(name, tw, want):
    """The sapling's own pictures as a skin to photograph from: needles pulled to `want`, light let through them and not through the twigs."""
    c, a, n, r = tex(scan(name, 'diff', tw), linear=True), tex(scan(name, 'alpha')), tex(scan(name, 'nor_gl', tw)), arm_of(name, tw); g = green(c) & (a > .5); w = blur(g, 2)[..., None]; m = c[g].mean(0); t = np.asarray(want, np.float32)
    leaf = t * np.minimum(np.maximum(c, 1e-4) / m, (lum(c) / lum(m))[..., None] * 1.3) ** .8; wood = c * .55; c = leaf * w + wood * (1 - w)
    return pack(name, c, a, n, np.dstack([r[..., 0], np.clip(r[..., 1] * .9, .2, 1), .42 * w[..., 0]]), 2048)


def shoots(m, big, tol=.004):
    """The sapling's side shoots, biggest first: twigs that touch are one shoot, and every needle (a loose scrap of eight triangles) goes with the twig nearest to it."""
    t, k = parts(m); cnt = np.bincount(t); vp = np.zeros(len(m.pos), int); vp[m.idx.ravel()] = np.repeat(t, 3); twig = cnt[vp] > big; tv = np.nonzero(twig)[0]; tree = cKDTree(m.pos[tv]); pr = tree.query_pairs(tol, output_type='ndarray')
    _, lab = connected_components(coo_matrix((np.ones(len(pr)), (vp[tv[pr[:, 0]]], vp[tv[pr[:, 1]]])), (k, k)), directed=False); _, near = tree.query(m.pos[~twig]); comp = lab[vp]; comp[~twig] = lab[vp[tv[near]]]; ct = comp[m.idx[:, 0]]
    u, sz = np.unique(ct, return_counts=True); return [m.keep(ct == j) for j in u[np.argsort(-sz, kind='stable')]]


class Sprigs:
    """The atlas, and the cut-outs in it: name > (rectangle in pixels, width and height in metres, where its foot is: across 0..1 and up 0..1)."""
    def __init__(s):
        s.atlas = Atlas(right=76); s.at = {}; s.kinds = {}
        for kind, (name, tw, node, big, picks, want) in SCAN.items():
            sk = graded(name, tw, want); L = shoots(sapling(name, tw, node), big); s.kinds[kind] = []
            for i, j in enumerate(picks):
                q = L[j]; ar = area(q); cc = q.pos[q.idx].mean(1); mid = np.average(cc, 0, ar); e = cc - mid; _, V = np.linalg.eigh((ar[:, None, None] * e[:, :, None] * e[:, None, :]).sum(0)); nrm = V[:, 0] if V[1, 0] > 0 else -V[:, 0]
                foot = q.pos[np.hypot(q.pos[:, 0], q.pos[:, 2]).argmin()]; out = unit((mid - foot) - nrm * ((mid - foot) @ nrm)); fr = frame(nrm, out); p = q.pos @ fr.T; lo, hi = p.min(0)[:2] - .004, p.max(0)[:2] + .004; W, H = (np.ceil((hi - lo) * PX).astype(int) + 3) // 4 * 4
                c, a, n, r = picture(q, sk, fr, lo, hi, int(W), int(H), 4); o = np.dstack([c, np.clip(a * 1.35, 0, 1), n[..., :2], r[..., 1], r[..., 2]]); nm = f'{kind}{i}'; s.atlas.put(nm, o); f2 = foot @ fr.T; s.at[nm] = ((hi - lo)[0], (hi - lo)[1], (f2[0] - lo[0]) / (hi[0] - lo[0]), (f2[1] - lo[1]) / (hi[1] - lo[1])); s.kinds[kind].append(nm)
        # a strip of twig bark, from the fir's own picture
        b = tex(scan('fir_sapling', 'diff', 'twigs'), linear=True)[:, 84:204] * .5; b = nd.zoom(b, (1, 60 / b.shape[1], 1), order=1); o = np.zeros((A, 60, 8), np.float32); o[..., :3] = b; o[..., 3] = 1; gx = np.gradient(nd.gaussian_filter(lum(b), 1)); k = lum(b).std() + 1e-6; o[..., 4] = np.clip(-gx[1] / k * .5, -.6, .6); o[..., 5] = np.clip(gx[0] / k * .5, -.6, .6); o[..., 6] = .8; o[..., 7] = 0
        s.atlas.a[:, A - 68:A - 8] = o; s.bark = (A - 66, 4, 56, A - 8); s.skin = None

    def card(s, name, k=1., droop=.25, rows=(0, .5, 1), curl=.0):
        """One cut-out as a bent strip: its foot at the origin, growing along +y, facing +z, hanging over by `droop` radians at its tip; curl: its sides hang too."""
        X, Y, W, H = s.atlas.at[name]; w, h, bx, by = s.at[name]; w, h = w * k, h * k; P, N, U, T, F = [], [], [], [], []; y = z = 0.; last = by; an = 0.
        for i, r in enumerate(rows):
            t = max(0, (r - by) / (1 - by)); a2 = -droop * t ** 1.4; a = (an + a2) / 2; y += np.cos(a) * (r - last) * h; z += np.sin(a) * (r - last) * h; an, last = a2, r
            for e in (0, 1): x = (e - bx) * w; P.append((x, y, z - curl * abs(x) * (.4 + .6 * t))); N.append(unit(np.array([(e - .5) * (.5 + 2 * curl), -np.sin(an), np.cos(an)]))); U.append(((X + e * W) / A, (Y + (1 - r) * H) / A)); T.append(40 + 215 * r)
            if i: o = 2 * i - 2; F += [(o, o + 1, o + 3), (o, o + 3, o + 2)]
        m = Mesh(P, N, U, F); m.col[:, 1] = T; return m

    def shot(s, name, m, d, up, px, most=(400, 440)):
        """Photograph a finished piece into the atlas (its far version is made of these)."""
        fr = frame(d, up); q = m.pos @ fr.T; lo, hi = q.min(0)[:2] - .01, q.max(0)[:2] + .01; px = min(px, most[0] / (hi[0] - lo[0]), most[1] / (hi[1] - lo[1])); W, H = (np.ceil((hi - lo) * px).astype(int) + 3) // 4 * 4; c, a, n, r = picture(m, s.skin, fr, lo, hi, int(W), int(H), 4)
        s.atlas.put(name, np.dstack([c, np.clip(a * 1.5, 0, 1), n[..., :2], r[..., 1], r[..., 2]])); return fr, lo, hi

    def flat(s, name, fr, lo, hi, z, rows=2, bend=None, nor=None):
        """A photograph stood back where it was taken: a strip of `rows` quads in the frame's plane at depth z (bend(v): depth along its height)."""
        X, Y, W, H = s.atlas.at[name]; P, N, U, F = [], [], [], []
        for i in range(rows + 1):
            v = i / rows; d = z + (bend(v) if bend else 0)
            for e in (0, 1): P.append(np.array([lo[0] + (hi[0] - lo[0]) * e, lo[1] + (hi[1] - lo[1]) * v, d]) @ fr); N.append(unit(fr[2] + (nor if nor is not None else 0))); U.append(((X + e * W) / A, (Y + (1 - v) * H) / A))
            if i: o = 2 * i - 2; F += [(o, o + 1, o + 3), (o, o + 3, o + 2)]
        return Mesh(P, N, U, F)


def tint(m, rng, by=1.): m.col[:, 2] = int(np.clip(128 + rng.normal(0, 45) * by, 0, 255)); return m
def wood(m): m.col[:, 1] = 0; m.col[:, 2] = 128; return m


def frond(S, rng, kind, L=.9):
    """What a conifer's bough is made of, to be photographed: for a fir a flat spray, shoots close together to both sides of a thin twig and shortest at its tip; for a pine a branch end, its tufts fanned out.
    The scanned shoots alone are too thin for a wood: one sees through a bough built of them."""
    names = S.kinds[kind]; pine = kind == 'pine'; out = [wood(tube([(0, 0, 0), (0, L * .5, 0), (0, L * .9, 0)], [.007, .005, .002], S.bark, sides=3, vlen=2.))]; s = .04 if not pine else .2; side = rng.choice([-1, 1]); Z = np.array([0, 0, 1.])
    while s < L * (.86 if not pine else .8):
        f = s / L; k = (1.55 * (1 - .5 * f) if not pine else 1.45) * rng.uniform(.85, 1.15); ang = np.radians(rng.normal(56 - 16 * f, 5) if not pine else rng.normal(48, 10))
        out.append(place(S.card(names[rng.integers(len(names))], k, 0, rows=(0, 1)), np.array([0, s, rng.uniform(-.01, .01)]), np.array([side * np.sin(ang), np.cos(ang), 0]), Z)); s += (.03 * (1 + .4 * f) if not pine else .13) * rng.uniform(.8, 1.2); side = -side
    for a in ((0,) if not pine else (-.5, 0, .5)): out.append(place(S.card(names[0], 1.3 if not pine else 1.5, 0, rows=(0, 1)), np.array([0, L * (.74 if not pine else .66), 0]), np.array([np.sin(a), np.cos(a), 0]), Z))
    return join(out)


def bough(S, rng, kind, L, bend=.5, small=False):
    """A bough: a twig along +y with its upper side to +z, and fronds on it.
    A fir's hangs (bend: by so much at its tip): fronds to both sides like the tiles of a roof whose ridge is the twig, some lying on the ridge and some hanging under it, so that it is thick seen from the side.
    A pine's turns up at its end and carries its branch ends all round its outer half. small: one of a young tree's, plainer."""
    pine = kind == 'pine'; a, b = [], []; N = 13; t = np.linspace(0, 1, N); an = (bend * t ** 2 - .12) if pine else -bend * t ** 1.5; ax = np.c_[np.cumsum(rng.normal(0, .03 if pine else .012, N)) * L * t, np.r_[0, np.cumsum(np.cos(an[1:]) * L / (N - 1))], np.r_[0, np.cumsum(np.sin(an[1:]) * L / (N - 1))]]
    at = lambda f: np.array([np.interp(f, t, ax[:, k]) for k in range(3)]); T_ = lambda f: unit(at(min(1, f + .04)) - at(max(0, f - .04))); r0 = (.012 + .008 * L) if pine else (.007 + .006 * L); ix = [0, 6, 12] if small else [0, 3, 6, 9, 12]
    a.append(wood(tube(ax[ix], np.linspace(r0, r0 * .3, len(ix)), S.bark, sides=3 if small else 5 if pine else 4, v0=rng.uniform(0, .3), vlen=2.)))
    if not small: b.append(wood(tube(ax[[0, 4, 8, 12]], [r0, r0 * .8, r0 * .5, r0 * .3], S.bark, sides=3, vlen=2.)))
    names = S.fronds[kind]; pick = lambda: names[rng.integers(len(names))]; rows = (0, 1) if small else (0, .5, 1); s = (.3 if pine else .1) * L; side = rng.choice([-1, 1]); i = 0; az = rng.uniform(0, 6.28)
    k0 = ((.42 + .12 * L) if pine else (.3 + .15 * L)) / S.at[names[0]][1]              # a frond's size (k0 = 1: as photographed): longer boughs carry longer ones
    while s < L * .93:
        f = s / L; Tn = T_(f); Sd = unit(np.cross(Tn, [0, 0, 1.])); Nn = np.cross(Sd, Tn); o = at(f)
        if pine:
            az += GOLD + rng.normal(0, .4); ph = np.sin(az) * 1.7; ang = np.radians(rng.normal(48 - 10 * f, 8)); d = unit(Tn * np.cos(ang) + (Nn * np.cos(ph) + Sd * np.sin(ph)) * np.sin(ang) + Nn * .25); k = k0 * rng.uniform(.8, 1.15) * (.8 + .3 * f); up = np.array([0, .25, 1.]); z = unit(up - d * (up @ d) + rng.normal(0, .25, 3)); nm = pick()
            a.append(tint(place(S.card(nm, k, -.2, rows=rows, curl=.08), o, d, z), rng))
            if not small or i % 2 == 0: a.append(tint(place(S.card(pick(), k * .9, -.1, rows=(0, 1)), o, d, np.cross(d, z)), rng))      # as deep as it is wide: a second one across
            if i % 2 == 0: b.append(tint(place(S.card(nm, k * (1.5 if small else 1.3), -.1, rows=(0, 1)), o, d, z), rng, .6))
            s += ((.17 + .06 * L) if small else (.08 + .04 * L)) * rng.uniform(.7, 1.3)
        else:
            k = k0 * (.62 + .5 * np.sin(np.pi * min(1, f * 1.5 + .12)) - .42 * f * f) * rng.uniform(.88, 1.12); ang = np.radians(rng.normal(62 - 26 * f, 6)); d = unit(Tn * np.cos(ang) + Sd * side * np.sin(ang) - Nn * rng.uniform(.15, .4)); z = unit(Nn + Sd * side * rng.uniform(.1, .4) + rng.normal(0, .08, 3)); nm = pick()
            a.append(tint(place(S.card(nm, k, rng.uniform(.3, .65), rows=rows, curl=.14), o - Nn * .01, d, z), rng))
            if i % 2 == 0 or f > .85: b.append(tint(place(S.card(nm, k * (1.6 if small else 1.4), .45, rows=(0, 1), curl=.1), o, d, z), rng, .6))
            if i % 4 == 1 and not small: a.append(tint(place(S.card(pick(), k * .8, .5, rows=(0, 1)), o + Nn * .015, unit(Tn + Nn * rng.uniform(.15, .35) + Sd * rng.normal(0, .2)), Nn + rng.normal(0, .1, 3)), rng))      # on the ridge
            if i % 3 == 2 and not small: a.append(tint(place(S.card(pick(), k * .85, .5, rows=(0, 1), curl=.1), o - Nn * .03, unit(Tn * np.cos(ang * .7) + Sd * side * np.sin(ang * .7) - Nn * rng.uniform(.7, 1.1)), z), rng))      # under it
            s += ((.075 + .045 * L) if small else (.04 + .018 * L)) * rng.uniform(.75, 1.25); side = -side
        i += 1
    Tn = T_(1); Sd = unit(np.cross(Tn, [0, 0, 1.]))
    for j in ((-1, 0, 1) if pine else (0,)):
        d = unit(Tn + Sd * j * .6 + np.array([0, 0, .25 * pine])); z = unit(np.array([0, .2, 1.]) - d * d[2])
        for q, k in ((a, 1.), (b, 1.3)):
            if q is a or j != 0 or not pine: q.append(tint(place(S.card(pick(), k0 * (1.05 if pine else .8) * k, .3 * (not pine), rows=rows if q is a else (0, 1)), at(1) - Tn * .08, d, z), rng))
    return join(a), join(b)


def young(S, rng, kind, H, R, gap, n=5):
    """A whole young tree: a straight stem, a whorl of small boughs every year's growth, the lowest the longest and hanging, the top ones reaching up, a leader."""
    a, b = [], []; names = S.kinds[kind]; pine = kind == 'pine'; lean = rng.normal(0, .02, 2); at = lambda y: np.array([lean[0] * y * y / H, y, lean[1] * y * y / H]); ys = np.linspace(0, H, 7); r0 = .012 + .011 * H
    a.append(wood(tube([at(y) for y in ys], r0 * (1 - .88 * ys / H), S.bark, sides=5, vlen=2.))); b.append(wood(tube([at(y) for y in ys[::3]], r0 * (1 - .88 * ys[::3] / H), S.bark, sides=3, vlen=2.)))
    y = (.3 if pine else .16) * H ** .5; az = rng.uniform(0, 6.28)
    while y < H - gap * .8:
        f = y / H; reach = R * (1 - f) ** (.75 if not pine else .6) + .12; m = max(3, int(round(n * (1 - .35 * f) + rng.uniform(-.5, .5)))); az += rng.uniform(.5, 1.2); el = np.radians((-20 + 62 * f if not pine else 5 + 45 * f) + rng.normal(0, 5))
        for j in range(m):
            q = az + j * 6.283 / m + rng.normal(0, .14); out = polar(q, 0); d = unit(out * np.cos(el) + np.array([0, np.sin(el), 0])); z = unit(np.array([0, 1., 0]) - d * d[1] + rng.normal(0, .1, 3)); rr = reach * rng.uniform(.8, 1.12); o = at(y + rng.normal(0, .02))
            d = unit(d + np.array([0, max(0, -(y - .12) / rr - d[1]), 0])); p, q2 = bough(S, rng, kind, rr, .5 if pine else min(.25 + .45 * (1 - f), max(0, (y - .1) / rr)), True); a.append(place(p, o, d, z)); b.append(place(q2, o, d, z))      # (nothing hangs into the ground)
        y += gap * rng.uniform(.8, 1.2) * (1 - .25 * f)
    top = at(H - .22 * min(1, H / 3)); up = np.array([0, 1., 0])
    for j in range(3): q = j * 2.09 + az; z = polar(q, 0); nm = S.fronds[kind][j % 2]; k = .42 * min(1.3, H / 2.6) / S.at[nm][1]; a.append(tint(place(S.card(nm, k, 0), top, up, z), rng)); (b.append(tint(place(S.card(nm, k * 1.1, 0, rows=(0, 1)), top, up, z), rng, .6)) if j < 2 else None)
    return join(a), join(b)


def far_bough(S, name, m):
    """The last level of a bough: its photograph from above, bent as it hangs, and one from the side so that it does not vanish seen edge on. Six triangles."""
    L = m.pos[:, 1].max(); fr, lo, hi = S.shot(name + 't', m, (0, 0, 1), (0, 1, 0), 170); y = m.pos[:, 1]; zs = [np.median(m.pos[np.abs(y - v) < .18 * L, 2]) for v in (lo[1] + .1 * L, (lo[1] + hi[1]) / 2, hi[1] - .1 * L)]; t = S.flat(name + 't', fr, lo, hi, 0, 2, bend=lambda v: np.interp(v, [0, .5, 1], zs), nor=np.array([0, .25, 0])); t.col[:, 1] = [20, 20, 150, 150, 255, 255]
    fr, lo, hi = S.shot(name + 's', m, (1, 0, .12), (0, 1, 0), 170); s = S.flat(name + 's', fr, lo, hi, float(np.median(m.pos @ fr[2])), 1, nor=np.array([0, 0, .8])); s.col[:, 1] = [20, 20, 255, 255]; return join([t, s])


def far_tree(S, name, m):
    """The last level of a young tree: two photographs from the side, crossed, and one from above at the height where it is widest. Six triangles."""
    out = []
    for i, d in enumerate(((0, .08, 1), (1, .08, 0))): fr, lo, hi = S.shot(f'{name}{i}', m, d, (0, 1, 0), 110, (200, 330)); q = S.flat(f'{name}{i}', fr, lo, hi, float(np.zeros(3) @ fr[2]), 1, nor=np.array([0, .5, 0])); q.col[:, 1] = [0, 0, 200, 200]; out.append(q)
    H = m.pos[:, 1].max(); fr, lo, hi = S.shot(name + 't', m, (0, 1, 0), (0, 0, -1), 100, (190, 190)); q = S.flat(name + 't', fr, lo, hi, H * .3, 1); q.col[:, 1] = 120; out.append(q); return join(out)


def build(seed=21):
    """{name: [(mesh, from this many metres on)]} and the skin they wear."""
    S = Sprigs(); S.skin = S.atlas.skin(GROUP); rng = np.random.default_rng(seed); near = {}; S.fronds = {'fir': [], 'pine': []}
    for kind in S.fronds:
        for i in range(2): nm = f'{kind}frond{i}'; fr, lo, hi = S.shot(nm, frond(S, rng, kind), (0, 0, 1), (0, 1, 0), 440, (250, 400)); f0 = np.zeros(3) @ fr.T; S.at[nm] = (hi[0] - lo[0], hi[1] - lo[1], (f0[0] - lo[0]) / (hi[0] - lo[0]), (f0[1] - lo[1]) / (hi[1] - lo[1])); S.fronds[kind].append(nm)
    S.skin = S.atlas.skin(GROUP)
    for n, L, dr in (('fir_a', 1.35, .42), ('fir_b', 1.9, .55), ('fir_c', 2.5, .7)): near[n] = bough(S, rng, 'fir', L, dr)
    for n, L, ri in (('pine_a', 1.3, .5), ('pine_b', 1.9, .4)): near[n] = bough(S, rng, 'pine', L, ri)
    near['firlet_a'] = young(S, rng, 'fir', 2.4, .95, .27, 5); near['firlet_b'] = young(S, rng, 'fir', 4.6, 1.75, .46, 6); near['pinelet_a'] = young(S, rng, 'pine', 2.8, 1.0, .42, 5)
    out = {}
    for n, (a, b) in near.items():
        tree = 'let' in n; c = (far_tree if tree else far_bough)(S, n, a); out[n] = [a, b, c]
    S.skin = S.atlas.skin(GROUP)
    for n, (a, b, c) in out.items():
        tree = 'let' in n; reach = np.linalg.norm(a.pos, axis=1).max(); a.col[:, 0] = np.clip(occlusion(a, S.skin, below=.45) * 1.1, 0, 1) * 255; b.col[:, 0] = np.clip(occlusion(a, S.skin, below=.45, q=b, bias=.05) * 1.1, 0, 1) * 255; c.col[:, 0] = 215; c.col[:, 2] = 128
        for m in (a, b): sway(m, reach=reach)
        if tree: c.col[:, 1] = np.clip(c.pos[:, 1] / reach, 0, 1) ** 1.3 * 160
        f = max(.8, reach / 1.9) ** .6; out[n] = [(a, 0), (b, round((9 if tree else 10) * f, 1)), (c, round((24 if tree else 27) * f, 1))]
    return out, S.skin


def main():
    """Take our own meshes off the end of what is there, and put the new ones on."""
    from bake import say, webp, write
    f = os.path.join(ASSETS, 'assets.json'); J = json.load(open(f)); raw = open(os.path.join(ASSETS, J['bin']), 'rb').read(); nv, ni = J['count']['v'], J['count']['i']; L = {k: v[0] for k, v in J['layout'].items()}; W = (('pos', 12), ('nor', 4), ('uv', 8), ('col', 4)); sec = {k: raw[L[k]:L[k] + nv * w] for k, w in W}; sec['idx'] = raw[L['idx']:L['idx'] + ni * 4]
    mine = [n for n, m in J['meshes'].items() if m['group'] == GROUP]
    if mine:
        v0 = min(q['v'][0] for n in mine for q in J['meshes'][n]['lods']); i0 = min(q['i'][0] for n in mine for q in J['meshes'][n]['lods']); assert all(q['v'][0] < v0 for n, m in J['meshes'].items() if n not in mine for q in m['lods']), 'needle meshes are not the last'
        for n in mine: del J['meshes'][n]
        for k, w in W: sec[k] = sec[k][:v0 * w]
        sec['idx'] = sec['idx'][:i0 * 4]; nv, ni = v0, i0
    out, sk = build(); say('needles grown'); fs = {k: f'plants/{GROUP}_{k}.webp' for k in ('diff', 'nor', 'arh')}; b = [write(fs['diff'], webp(sk.diff, 88)), write(fs['nor'], webp(sk.nor, 88)), write(fs['arh'], webp(sk.arh, 84))]; J['species'].pop(GROUP, None); J['species'][GROUP] = {**fs, 'leaf': True, 'size': [sk.diff.shape[0], sk.nor.shape[0], sk.arh.shape[0]]}
    for n, lods in out.items():
        E = []; al = np.concatenate([m.pos for m, _ in lods])
        for m, d in lods:
            m = m.keep(slice(None)); nn = unit(m.nor); nn = np.where(np.isfinite(nn).all(1)[:, None] & (np.linalg.norm(nn, axis=1) > .5)[:, None], nn, (0, 1, 0)); E.append({'tris': m.tris, 'dist': d, 'v': [nv, len(m.pos)], 'i': [ni, m.tris * 3]})
            sec['pos'] += m.pos.astype('<f4').tobytes(); sec['nor'] += np.c_[np.round(nn * 127), np.zeros(len(nn))].astype(np.int8).tobytes(); sec['uv'] += m.uv.astype('<f4').tobytes(); sec['col'] += m.col.astype(np.uint8).tobytes(); sec['idx'] += m.idx.astype('<u4').tobytes(); nv += len(m.pos); ni += m.tris * 3
        J['meshes'][n] = {'species': GROUP, 'group': GROUP, 'lo': al.min(0).round(4).tolist(), 'hi': al.max(0).round(4).tolist(), 'lods': E}; say(n, [e['tris'] for e in E], [e['dist'] for e in E], np.round(al.max(0) - al.min(0), 2).tolist())
    blob, lay = b'', {}
    for k in ('pos', 'nor', 'uv', 'col', 'idx'): lay[k] = [len(blob)]; blob += sec[k]
    J.update(layout=lay, count={'v': nv, 'i': ni}); write('meshes.bin', blob); write('assets.json', json.dumps(J, separators=(',', ':')).encode()); say('needles: pictures', [x // 1024 for x in b], 'KB; meshes.bin', len(blob) // 1024, 'KB')


if __name__ == '__main__': main(); import bake_check; sys.exit(bake_check.main())
