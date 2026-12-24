"""Canopy bake: the pictures. Greens the scans towards one rainforest, works out how much light comes through a leaf, bleeds colour under the cut-outs, and builds the atlas the canopy is made from."""
import inspect
import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from bake_core import Skin, bleed, cover, tangents, picture
from bake_io import Mesh, kept, scan, tex, to_lin, to_srgb, unit

blur = lambda x, s: cv2.GaussianBlur(np.asarray(x, np.float32), (0, 0), float(s))
U8 = lambda x: (np.clip(x, 0, 1) * 255 + .5).astype(np.uint8)
lum = lambda c: c @ np.array([.25, .65, .1], np.float32)
green = lambda c: (c[..., 1] > c[..., 0] * 1.02) & (c[..., 1] > c[..., 2] * 1.25)

# What each leaf's green should average to (linear), how thin it is (light through), how rough next to its scan. Damp mid-morning understorey: deep, never neon.
LOOK = {
    'fern_02': ((.044, .093, .020), .76, .85), 'anthurium_botany_01': ((.036, .070, .018), .50, .80), 'calathea_orbifolia_01': ((.042, .080, .029), .60, .90),
    'weed_plant_02': ((.046, .085, .019), .68, .90), 'shrub_sorrel_01': ((.050, .098, .021), .85, .90), 'periwinkle_plant': ((.040, .080, .017), .58, .70),
    'shrub_03': ((.047, .092, .021), .70, .90), 'shrub_04': ((.036, .078, .021), .52, .80), 'shrub_02': ((.050, .085, .024), .62, .85),
    'pachira_aquatica_01': ((.046, .088, .018), .72, .85), 'moss_01': ((.050, .076, .013), .50, 1.0),
}


def grade(c, mask, want, keep=.55):
    """Pull the leaves' average colour to `want` and part of the way (1-keep) their spread too; browns and stems are only darkened a little. c is linear."""
    g = green(c) & mask; w = blur(g, 3)[..., None]; m = c[g].mean(0); L = np.maximum(c, 1e-4); t = np.asarray(want, np.float32)
    q = np.minimum(L / m, (lum(L) / lum(m))[..., None] * 1.3); leaf = t * q ** (.6 + .4 * keep)          # the cap keeps pale midribs from turning blue
    k = lum(t) / lum(m); other = L * min(1, k ** .6); other = other * .6 + lum(other)[..., None] * np.array([1.25, .95, .55], np.float32) * .4      # dead leaves: brown, not orange
    # greens that lean to yellow go most of the way to green, and stay a little warmer
    hue = np.clip((c[..., 0] / np.maximum(c[..., 1], 1e-4) - m[0] / m[1]) / .5, 0, 1)[..., None]; leaf = leaf * (1 - hue * np.array([.12, 0, .1], np.float32))
    return (leaf * w + other * (1 - w)).astype(np.float32)


def through(c, a, arm, thin, stems=None, narrow=0):
    """How much light comes through: the blade most, veins and midrib less, stems and dead brown parts least."""
    l = lum(c); s = c.shape[0] / 2048; on = a > .3; lw = blur(on.astype(np.float32), 9 * s) + 1e-3; base = blur(l * on, 9 * s) / lw; lw2 = blur(on.astype(np.float32), 34 * s) + 1e-3; wide = blur(l * on, 34 * s) / lw2
    vein = np.clip(np.abs(blur(l, 1.2 * s) - base) / (wide * .35 + 1e-4), 0, 1) * .3 + np.clip((base - wide) / (wide * .45 + 1e-4), 0, 1) * .45
    dead = np.clip((c[..., 0] / np.maximum(c[..., 1], 1e-4) - 1.0) / .6, 0, 1) * .55; t = thin * (1 - np.clip(vein + dead, 0, .85))
    if narrow:                                                         # stalks: parts of the cut-out too narrow to hold a disc of this many pixels
        r = narrow * s; core = nd.distance_transform_edt(on) > r; fat = nd.distance_transform_edt(~core) <= r * 1.6; t = np.where(fat, t, t * .2)
    if stems is not None: t = t * (1 - .85 * blur(stems.astype(np.float32), 1.5 * s))
    return np.clip(t, 0, 1).astype(np.float32)


def fill(c, a, over=.45):
    """Colour under and round the cut-out from the leaf itself: smooth close in, plain leaf far out."""
    ok = a > over
    if not ok.any(): return c
    core = nd.binary_erosion(ok, iterations=2); core = core if core.any() else ok; f = bleed(c, core); far = nd.distance_transform_edt(~core)[..., None]; m = c[core].mean(0); w = np.clip((far - 1.5) / 3, 0, 1); far = np.clip(far / (c.shape[0] * .05), 0, 1) ** .5
    soft = blur(f, 3).reshape(f.shape); return (c * (1 - w) + (soft * (1 - far) + m * far) * w).astype(np.float32)


def stem_mask(meshes, size):
    """Where in the picture the tubes (stalks) are: parts whose skin faces every way, so their normals add up to nothing."""
    from bake_io import area, parts
    out = np.zeros((size, size), bool)
    for m in meshes:
        t, k = parts(m); ar = area(m)
        for i in range(k):
            f = t == i; n = (m.nor[m.idx[f]].mean(1) * ar[f, None]).sum(0) / max(ar[f].sum(), 1e-12)
            if np.linalg.norm(n) > .45: continue
            uv = m.uv[m.idx[f]].reshape(-1, 2); q = Mesh(np.c_[uv[:, 0], 1 - uv[:, 1], uv[:, 0] * 0], np.zeros((len(uv), 3)), uv, np.arange(len(uv))); _, tri, _ = cover(q, None, np.eye(3), (0, 0), (1, 1), size, size); out |= tri >= 0
    return nd.binary_dilation(out, iterations=2)


def arm_of(name, part=''):
    try: return tex(scan(name, 'arm', part))
    except IndexError: r = tex(scan(name, 'rough', part)); r = r[..., :1] if r.ndim == 3 else r[..., None]; return np.concatenate([np.ones_like(r), r, r * 0], 2)


def code(*f): return [inspect.getsource(x) for x in f]


def leaf_skin(name, meshes, size, part='', narrow=0):
    """One leafy scan's three pictures, graded."""
    return kept(lambda: _leaf_skin(name, meshes, size, part, narrow), name, size, part, narrow, bool(meshes), LOOK[name], code(_leaf_skin, grade, through, fill, stem_mask, pack))


def _leaf_skin(name, meshes, size, part, narrow):
    c, a, n, r = tex(scan(name, 'diff', part), linear=True), tex(scan(name, 'alpha')), tex(scan(name, 'nor_gl', part)), arm_of(name, part)
    want, thin, rough = LOOK[name]; st = stem_mask(meshes, 1024).repeat(2, 0).repeat(2, 1) if meshes else None
    c = grade(c, a > .5, want); t = through(c, a, r, thin, st, narrow)
    ao = r[..., :1] if r[..., 0][a > .5].mean() > .5 else np.ones_like(r[..., :1]); r = np.concatenate([ao, np.clip(r[..., 1:2] * rough, .12, 1), t[..., None]], 2)
    c, n, r = fill(c, a), fill(n, a), fill(r, a)
    return pack(name, c, a, n, r, size)


def shrink(a, size):
    if a.shape[0] == size: return a
    f = a.shape[0] // size; return a.reshape(size, f, size, f, -1).mean((1, 3)).reshape(size, size, *a.shape[2:])


def pack(name, c, a, n, r, size, leaf=True, half=2, nor=1):
    """Linear floats in, uint8 pictures out. The arh is 1/half the size, the normal 1/nor. An alpha of None: solid."""
    c, n, r = shrink(c, size), shrink(n, size // nor), shrink(r, size // half); d = U8(to_srgb(c)); nn = unit(n * 2 - 1)
    if a is not None: d = np.dstack([d, U8(shrink(a, size))])
    return Skin(name, d, U8(nn * .5 + .5), U8(r), leaf)


# ---- cutting single leaves out of the scans and laying them out for the canopy
CUTS = {  # name: (scan, base, tip, half width) in 2048 pixels
    'anth0': ('anthurium_botany_01', (985, 334), (2022, 326), 270), 'anth1': ('anthurium_botany_01', (72, 158), (926, 340), 210), 'anth4': ('anthurium_botany_01', (1874, 1952), (1728, 856), 245), 'anth5': ('anthurium_botany_01', (1406, 1116), (34, 1296), 255), 'anth6': ('anthurium_botany_01', (96, 1834), (1466, 1808), 262),
    'peri17': ('periwinkle_plant', (1240, 1982), (1782, 1692), 155), 'peri18': ('periwinkle_plant', (656, 1980), (1246, 1710), 160),
    'sh1': ('shrub_04', (1152, 700), (1118, 158), 112), 'sh2': ('shrub_04', (278, 654), (438, 206), 84), 'sh5': ('shrub_04', (1042, 1286), (978, 824), 110), 'sh7': ('shrub_04', (612, 1874), (582, 1314), 98), 'sh9': ('shrub_04', (926, 1896), (862, 1434), 110),
    'lan4': ('shrub_02', (1168, 1720), (1152, 652), 112), 'lan5': ('shrub_02', (1892, 1672), (1686, 742), 118), 'lan6': ('shrub_02', (1586, 1682), (1404, 840), 118),
    'heart15': ('shrub_03', (378, 1240), (342, 638), 290), 'heart43': ('shrub_03', (1274, 1800), (1200, 1242), 285), 'heart2': ('shrub_03', (866, 676), (776, 248), 205),
    'pa0': ('pachira_aquatica_01', (592, 784), (410, 96), 150), 'pa1': ('pachira_aquatica_01', (592, 784), (928, 314), 185), 'pa2': ('pachira_aquatica_01', (592, 784), (90, 822), 130), 'pb0': ('pachira_aquatica_01', (1510, 634), (1242, 90), 125), 'pb1': ('pachira_aquatica_01', (1510, 634), (1770, 192), 120), 'pc0': ('pachira_aquatica_01', (586, 1680), (390, 950), 150), 'pc1': ('pachira_aquatica_01', (586, 1680), (950, 1184), 185),
}


def layers(name, part=''):
    """All a leaf scan has, as one 8-deep linear picture: colour, cut-out, normal x and y (-1..1), rough, through."""
    return kept(lambda: _layers(name, part), 'layers', name, part, LOOK[name], code(_layers, grade, through)).astype(np.float32)


def _layers(name, part):
    c, a, n, r = tex(scan(name, 'diff', part), linear=True), tex(scan(name, 'alpha')), tex(scan(name, 'nor_gl', part)), arm_of(name, part); w, thin, rough = LOOK[name]
    c = grade(c, a > .5, w); return np.dstack([c, a, n[..., :2] * 2 - 1, np.clip(r[..., 1] * rough, .12, 1), through(c, a, r, thin)]).astype(np.float16)


def cut(L, base, tip, half, size, wedge=False):
    """A leaf stood upright: base at the bottom middle, tip at the top. size: (width, height) in pixels of the new picture. wedge: it is one finger of a hand-shaped leaf, so keep clear of its neighbours."""
    b, t = np.asarray(base, float), np.asarray(tip, float); ax = t - b; ln = np.hypot(*ax); ax /= ln; sd = np.array([-ax[1], ax[0]]); w, h = size; ext = ln * 1.06; px = ext / h; half = min(half, w * px / 2)
    y, x = np.mgrid[0:h, 0:w]; along = (h - .5 - y) * px - ln * .03; across = (x + .5 - w / 2) * px; X, Y = b[0] + ax[0] * along + sd[0] * across, b[1] + ax[1] * along + sd[1] * across
    x0, y0 = max(0, int(X.min()) - 8), max(0, int(Y.min()) - 8); q = L[y0:int(Y.max()) + 10, x0:int(X.max()) + 10]; q = blur(q, px * .45) if px > 1.2 else q; o = np.stack([nd.map_coordinates(q[..., k], [Y - .5 - y0, X - .5 - x0], order=1, mode='nearest') for k in range(L.shape[2])], 2)
    o[..., 3] *= (np.abs(across) < half) & (np.abs(across) < (.55 * np.maximum(along, 0) + 9 if wedge else 9e9)) & (along > -ln * .03); lab, k = nd.label(o[..., 3] > .4)
    if k > 1: big = np.bincount(lab.ravel(), minlength=k + 1); big[0] = 0; o[..., 3] *= nd.binary_dilation(lab == big.argmax(), iterations=2)
    nx, ny = o[..., 4].copy(), o[..., 5].copy()                         # turn the normals with the leaf. sd is the new +x; the picture's y runs down but the normal's runs up
    o[..., 4], o[..., 5] = nx * sd[0] - ny * sd[1], nx * ax[0] - ny * ax[1]; return o


def hurt(o, rng, yellow=.5, holes=3):
    """An older leaf: yellowing from the edge in, brown spots, and holes with a brown rim where something has been eating."""
    h, w = o.shape[:2]; o = o.copy(); a = o[..., 3]; edge = nd.distance_transform_edt(a > .5); edge = np.clip(1 - edge / (w * .22), 0, 1); n = sum(blur(rng.standard_normal((h, w)), s) * s for s in (3, 8, 18)); n /= n.std()
    y = np.clip(edge * .8 + n * .22 + yellow - .45, 0, 1)[..., None] * yellow; o[..., :3] = o[..., :3] * (1 - y) + lum(o[..., :3])[..., None] * np.array([1.75, 1.35, .22]) * y
    sp = np.clip((n - 1.5) * 1.6, 0, 1)[..., None] * .8; o[..., :3] = o[..., :3] * (1 - sp) + np.array([.055, .03, .012]) * sp; yy, xx = np.mgrid[0:h, 0:w]
    for _ in range(holes):
        cy, cx, r = rng.uniform(.2, .8) * h, w / 2 + rng.choice([-1, 1]) * rng.uniform(.12, .38) * w, rng.uniform(.035, .085) * w; d = np.hypot((yy - cy) / rng.uniform(1, 1.9), xx - cx) + n * r * .18; rim = np.clip(1 - np.abs(d - r) / (r * .55), 0, 1)[..., None] * .85
        o[..., :3] = o[..., :3] * (1 - rim) + np.array([.05, .028, .012]) * rim; o[..., 3] *= np.clip((d - r) / 1.2 + .5, 0, 1)
    return o


def outline(o, rows):
    """Left and right edge of a leaf (as fractions of its picture) at each height in `rows`, wide enough that straight sides between them hold the leaf."""
    a = o[..., 3] > .35; h, w = a.shape; ys = [(1 - r) * h for r in rows]; L, R = [], []
    any_ = a.any(1); left = np.where(any_, a.argmax(1), w / 2); right = np.where(any_, w - a[:, ::-1].argmax(1), w / 2)
    if len(rows) == 2: return np.full(2, left.min() / w), np.full(2, right.max() / w)              # a plain rectangle
    for i, y in enumerate(ys):
        g = .15 * abs((ys[min(i + 1, len(ys) - 1)] - ys[max(i - 1, 0)]) / 2); s = slice(int(max(0, y - g)), int(min(h, y + g)) + 1); L.append((left[s].min() - 1) / w); R.append((right[s].max() + 1) / w)
    L, R = np.array(L), np.array(R); t = np.arange(h)[::-1] / h; x = (np.arange(w) + .5) / w; c = (L + R) / 2; L[[0, -1]] = R[[0, -1]] = c[[0, -1]]
    for k in np.arange(1, 1.9, .04):                                                                # pointed ends cut the shoulders off a round leaf: widen the middle until 99 in 100 of it is inside, but never into the next picture
        l, r = np.maximum(c + (L - c) * k, 0), np.minimum(c + (R - c) * k, 1); inside = (x[None] >= np.interp(t, rows, l)[:, None]) & (x[None] <= np.interp(t, rows, r)[:, None])
        if (a & inside).sum() > .99 * a.sum(): break
    return l, r
