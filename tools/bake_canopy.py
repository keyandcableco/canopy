"""Canopy bake: leafy branch ends and hanging vines. No scan has a big rainforest tree, so these are grown here from scanned leaves: real cut-outs, the pachira's leaflets with the bend they were scanned with,
set on shoots the way leaves really sit (a turn of 137.5 degrees each, the low ones flat, the top ones up), shoots on twigs, twigs on boughs. Everything grows along +y, towards the light."""
import numpy as np
from scipy import ndimage as nd
from bake_core import Skin, frame, picture
from bake_io import Mesh, area, gltf, join, parts, scan, tex, to_lin, unit
from bake_skin import CUTS, U8, cut, fill, hurt, layers, lum, outline, pack

A = 2048; GOLD = 2.399963
PALMS = {  # the pachira's four whole leaves: hub and leaflet tips in its 2048 picture; the last tip is the small leaflet over the stalk
    'pa': ((592, 784), [(410, 96), (928, 314), (90, 822), (934, 912), (672, 1088)], (0, 40, 1100)), 'pb': ((1510, 634), [(1242, 90), (1770, 192), (1002, 710), (1811, 768), (1498, 928)], (985, 0, 960)),
    'pc': ((586, 1680), [(390, 950), (950, 1184), (48, 1712), (950, 1798), (666, 2010)], (0, 930, 1100)), 'pd': ((1568, 1520), [(1286, 944), (1846, 1046), (1024, 1594), (1536, 1824)], (985, 930, 960)),
}


class Atlas:
    """2048 x 2048 x 8 (colour, cut-out, normal, rough, through), filled shelf by shelf."""
    def __init__(s, right=0):
        s.a = np.zeros((A, A, 8), np.float32); s.a[..., 6] = 0; s.x = s.y = s.h = 6; s.h = 0; s.w = A - right; s.at = {}

    def put(s, name, o, pad=8):
        h, w = o.shape[:2]
        if s.x + w + pad > s.w: s.x = 6; s.y += s.h + pad; s.h = 0
        assert s.y + h <= A, f'atlas full at {name}'
        s.a[s.y:s.y + h, s.x:s.x + w] = o; s.at[name] = (s.x, s.y, w, h); s.x += w + pad; s.h = max(s.h, h)

    def skin(s, name, half=2, nor=1):
        c, a, n, r = s.a[..., :3], s.a[..., 3], s.a[..., 4:6], s.a[..., 6:8]; z = np.sqrt(np.clip(1 - (n ** 2).sum(2), .05, 1)); ok = a > .45
        far = nd.distance_transform_edt(~ok); i = nd.distance_transform_edt(~nd.binary_erosion(ok, iterations=1), return_distances=False, return_indices=True); w = np.clip(far - .5, 0, 1)[..., None]; pull = lambda v: v * (1 - w) + v[tuple(i)] * w
        mean = c[ok].mean(0); k = np.clip(far / 60, 0, 1)[..., None]; c = pull(c) * (1 - k) + mean * k                          # far from any leaf: the average leaf
        return pack(name, c, a, pull(np.dstack([n, z])) * .5 + .5, np.dstack([np.ones((A, A)), pull(r)]), A, True, half, nor)


def tube(pts, rad, rect, sides=3, v0=0., vlen=1.6, sway=(0, 0)):
    """A twig: rings of `sides` corners along pts, skinned with a strip of the atlas (rect in pixels)."""
    p = np.asarray(pts, float); n = len(p); r = np.broadcast_to(np.asarray(rad, float), (n,)); t = unit(np.gradient(p, axis=0)); x = unit(np.cross(t[0], [.3, .2, .93])); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; P, N, U = [], [], []
    X, Y, W, H = rect
    for i in range(n):
        x = unit(x - t[i] * (x @ t[i])); y = np.cross(t[i], x)
        for k in range(sides + 1): a = 2 * np.pi * k / sides; d = x * np.cos(a) + y * np.sin(a); P.append(p[i] + d * r[i]); N.append(d); U.append(((X + 2 + (W - 4) * k / sides) / A, (Y + 2 + (H - 4) * min(1, v0 + L[i] / vlen)) / A))
    f = [q for i in range(n - 1) for k in range(sides) for a in [i * (sides + 1) + k] for q in ((a, a + 1, a + sides + 1), (a + 1, a + sides + 2, a + sides + 1))]
    m = Mesh(P, N, U, f); m.col[:, 1] = 0; m.col[:, 2] = 128; return m


def ribbon(a, b, w, rect, up):
    """A leaf stalk seen from the up side: two triangles."""
    d = unit(b - a); s = unit(np.cross(d, up)) * w / 2; n = unit(np.cross(s, d)); X, Y, W, H = rect; u0, u1, v0, v1 = (X + 2) / A, (X + W - 2) / A, (Y + 40) / A, (Y + 300) / A
    m = Mesh([a - s, a + s, b + s * .7, b - s * .7], [n] * 4, [(u0, v1), (u1, v1), (u1, v0), (u0, v0)], [(0, 1, 2), (0, 2, 3)]); m.col[:, 1] = [0, 0, 60, 60]; return m


def place(m, o, y, z, k=1.0):
    """Put a leaf (grows along its +y, faces +z) at o, growing along y and facing about z."""
    y = unit(np.asarray(y, float)); z = np.asarray(z, float); x = np.cross(y, z); x = unit(x) if np.linalg.norm(x) > 1e-6 else unit(np.cross(y, [1, .1, 0])); return m.move(np.stack([x, y, np.cross(x, y)], 1), o, k)


class Leaves:
    """The canopy's atlas, and leaf meshes cut to fit it."""
    def __init__(s, seed=3):
        rng = np.random.default_rng(seed); s.atlas = At = Atlas(right=132); s.edge = {}; src = {}
        P = layers('pachira_aquatica_01', 'leaves'); src['pachira_aquatica_01'] = P; tint = {'pa': (1, 1, 1), 'pb': (1.12, 1.06, .9), 'pc': (.86, .92, .95), 'pd': (1.34, 1.14, .8)}; s.palms = {}
        for k, (hub, tips, (x0, y0, side)) in PALMS.items():
            o = P[y0:y0 + side, x0:x0 + side].copy(); lab, _ = nd.label(o[..., 3] > .4); keep = lab == lab[tuple(np.clip([(tips[0][1] * .4 + hub[1] * .6) - y0, (tips[0][0] * .4 + hub[0] * .6) - x0], 0, side - 1).astype(int))]
            o[..., 3] *= nd.binary_dilation(keep, iterations=3); o[..., :3] *= np.array(tint[k], np.float32); q = side // 2; o = nd.zoom(nd.gaussian_filter(o, (.8, .8, 0)), (448 / side, 448 / side, 1), order=1)
            yy, xx = np.mgrid[0:448, 0:448] * side / 448; h = np.array(hub, float) - (x0, y0); near = np.hypot(xx - h[0], yy - h[1])
            for tip in tips:                                                                            # the leaflets' own little stalks are a pixel wide in the scan and would vanish: thicken them
                d = np.array(tip, float) - hub; ln = np.hypot(*d); d /= ln; t = (xx - h[0]) * d[0] + (yy - h[1]) * d[1]; e = np.abs((yy - h[1]) * d[0] - (xx - h[0]) * d[1]); f = np.clip((9.5 - e) / 3 + .5, 0, 1) * (t > -4) * (t < .17 * ln); f = np.maximum(f, np.clip((15 - near) / 3 + .5, 0, 1)); f = f * (o[..., 3] < .8); w = f[..., None]; v = np.array([.085, .115, .034, 1, 0, 0, .5, .12]); o = o * (1 - w) + v * w
            At.put(k, o); s.palms[k] = (hub, tips, (x0, y0, side))
        for n, (sc, b, t, hw) in CUTS.items():
            if sc not in src: src[sc] = layers(sc)
            ln = np.hypot(*(np.array(t) - b)); h = 300; w = int(np.clip(2 * hw / (ln * 1.06) * h + 8, 72, 330)); o = cut(src[sc], b, t, hw + 6, (w, h), n[0] == 'p' and n[1] in 'abc')
            if n != 'sh5': on = o[..., 3] > .5; m = o[on][:, :3].mean(0); want = np.array([.044, .083, .018]) * (lum(m) / .067) ** .35 * (1 + rng.normal(0, 1, 3) * (.10, .05, .10)); o[..., :3] *= (want / m) ** .8      # leaves of five plants on one tree: bring their greens together
            At.put(n, o)
        for n, y, holes in (('anth4', .5, 2), ('pa1', .55, 2), ('pb0', .4, 3), ('sh5', .6, 1), ('peri18', .45, 2), ('heart43', .4, 3)):
            x, yy, w, h = At.at[n]; At.put(n + 'x', hurt(At.a[yy:yy + h, x:x + w], rng, y, holes))
        bark = tex(scan_surface('japanese_camphor_bark', 'diff'), linear=True)[:, 300:812]; bark = nd.zoom(nd.gaussian_filter(bark, (0, 3, 0)), (1, 96 / 512, 1), order=1); bark = bark * np.array([.40, .42, .34]) / 1.0; g = nd.gaussian_filter(rng.standard_normal((A, 96)), (40, 8)); g = np.clip(g / g.std() * .35 + .25, 0, .8)[..., None]
        bark = bark * (1 - g) + lum(bark)[..., None] * np.array([.75, 1.15, .35]) * g; o = np.zeros((A, 96, 8), np.float32); o[..., :3] = bark; o[..., 3] = 1; gx = np.gradient(nd.gaussian_filter(lum(bark), 1)); k = lum(bark).std(); o[..., 4] = np.clip(-gx[1] / k * .5, -.6, .6); o[..., 5] = np.clip(gx[0] / k * .5, -.6, .6); o[..., 6] = .72; o[..., 7] = .02
        At.a[:, A - 124:A - 28] = o; s.bark = (A - 122, 4, 92, A - 8); st = np.zeros((A, 24, 8), np.float32); st[..., :3] = np.array([.075, .10, .025]) * (1 + .25 * nd.gaussian_filter(rng.standard_normal((A, 24)), (12, 2))[..., None] * 6); st[..., 3] = 1; st[..., 6] = .5; st[..., 7] = .18; At.a[:, A - 24:] = np.clip(st, 0, 1); s.stalk = (A - 22, 4, 20, A - 8)
        s.blades = s.scanned()

    def scanned(s):
        """The pachira's leaves off the scan: each leaflet as three bent facets lying exactly where the scan's surface is, hub at the origin, the stalk coming from -y, facing +z."""
        out = []
        for node in ('a', 'b', 'c', 'd'):
            m = gltf('pachira_aquatica_01')['pachira_aquatica_01_leaves_' + node]; t, k = parts(m); n = np.bincount(t)
            for i in np.nonzero(n > 300)[0]:
                q = m.keep(t == i); uv = q.uv * 2048; c = uv.mean(0); pn = ('pa' if c[1] < 1000 else 'pc') if c[0] < 990 else ('pb' if c[1] < 970 else 'pd'); hub, tips, (x0, y0, side) = s.palms[pn]; X, Y, W, H = s.atlas.at[pn]
                cen = uv[q.idx].mean(1); p3, n3, u3 = q.pos[q.idx], q.nor[q.idx], uv[q.idx]

                def at(pt):
                    """Where on the scan's surface this spot of the picture is (carried on straight past an edge)."""
                    j = np.argsort(((cen - pt) ** 2).sum(1))[:3]; P, N = np.zeros(3), np.zeros(3)
                    for f in j: a, b, d = u3[f]; M = np.stack([b - a, d - a], 1); w = np.linalg.solve(M, pt - a) if abs(np.linalg.det(M)) > 1e-3 else np.zeros(2); w = np.clip(w, -1.5, 2.5); P += p3[f][0] * (1 - w.sum()) + p3[f][1] * w[0] + p3[f][2] * w[1]; N += n3[f].mean(0)
                    return P / 3, unit(N)
                h3, _ = at(np.array(hub, float)); PP, NN, UU, FF, TT = [], [], [], [], []; to = lambda p: ((X + (p[0] - x0) / side * W) / A, (Y + (p[1] - y0) / side * H) / A)
                for tip in tips:
                    a, b = np.array(hub, float), np.array(tip, float); L = np.hypot(*(b - a)); ax = (b - a) / L; sd = np.array([-ax[1], ax[0]]); wd = s.leaflet_width(pn, a, ax, sd, L); o = len(PP); rows = [(-.03, None), (.40, .40), (.74, .74), (1.02, None)]
                    for r, w in rows:
                        for e in ((0,) if w is None else (-1, 1)): pt = a + ax * L * r + (sd * e * wd(w, e) if w else 0); P, N = at(pt); PP.append(P); NN.append(N); UU.append(to(pt)); TT.append(40 + 215 * max(r, 0))
                    FF += [(o, o + 1, o + 2), (o + 1, o + 4, o + 2), (o + 1, o + 3, o + 4), (o + 3, o + 5, o + 4)]
                b = Mesh(PP, NN, UU, FF); fn = np.cross(b.pos[b.idx[:, 1]] - b.pos[b.idx[:, 0]], b.pos[b.idx[:, 2]] - b.pos[b.idx[:, 0]]); flip = (fn * b.nor[b.idx].mean(1)).sum(1) < 0; b.idx[flip] = b.idx[flip][:, ::-1]
                b.col[:, 1] = np.clip(TT, 0, 255); z = unit((b.nor).sum(0)); small, _ = at(np.array(tips[-1], float)); y = -(small - h3); y = unit(y - z * (y @ z)); x = np.cross(y, z); R = np.linalg.norm(b.pos - h3, axis=1).max(); out.append((pn, b.move(np.eye(3), -h3).move(np.stack([x, y, z]), k=1 / R)))
        return out

    def leaflet_width(s, pn, a, ax, sd, L):
        X, Y, W, H = s.atlas.at[pn]; _, _, (x0, y0, side) = s.palms[pn]; al = s.atlas.a[Y:Y + H, X:X + W, 3]; k = W / side

        def wd(r, e):
            best = 0
            for q in np.linspace(r - .17, r + .17, 9):
                for d in np.arange(4, L * .3, 5):
                    p = a + ax * L * q + sd * e * d; i, j = int((p[1] - y0) * k), int((p[0] - x0) * k)
                    if not (0 <= i < H and 0 <= j < W) or al[i, j] < .35: break
                    best = max(best, d)
            return best * 1.08 + 5
        return wd

    def blade(s, name, length, droop=.7, side=0., rows=(0, .34, .70, 1), wide=1.0, mid=False, roll=0.):
        """One leaf from its cut-out: base at the origin, growing along +y, facing +z, bending down. mid: a crease along the midrib (twice the triangles)."""
        X, Y, W, H = s.atlas.at[name]; key = (name, rows)
        if key not in s.edge: s.edge[key] = outline(s.atlas.a[Y:Y + H, X:X + W], rows)
        L, R = s.edge[key]; ph, pw = length * 1.06, length * 1.06 * W / H * wide; P, N, U, T, F, prev = [], [], [], [], [], None; y = z = x0 = 0.; last = 0.; an = 0.
        for i, r in enumerate(rows):
            an2 = -droop * r ** 1.3; a = (an + an2) / 2; y += np.cos(a) * (r - last) * ph; z += np.sin(a) * (r - last) * ph; x0 = side * r * r * length; an, last = an2, r; nz, ny = np.cos(an), -np.sin(an); ends = i in (0, len(rows) - 1); xs = [(L[i] + R[i]) / 2] if ends else [L[i], .5, R[i]] if mid else [L[i], R[i]]; idx = []
            for x in xs: e = (x - .5) * 2; up = (abs(e) * .22 * pw / 2 if mid else 0); tl = np.clip(e, -1, 1) * (-.35 if mid else .25); idx.append(len(P)); P.append((x0 + (x - .5) * pw, y + up * ny * 0, z + up)); N.append(unit(np.array([tl, ny, nz]))); U.append(((X + x * W) / A, (Y + (1 - r) * H) / A)); T.append(30 + 225 * r)
            if prev: F += ([(prev[0], idx[k + 1], idx[k]) for k in range(len(idx) - 1)] if len(prev) == 1 else [(prev[k], prev[k + 1], idx[0]) for k in range(len(prev) - 1)] if len(idx) == 1 else [f for k in range(len(idx) - 1) for f in ((prev[k], prev[k + 1], idx[k + 1]), (prev[k], idx[k + 1], idx[k]))])
            prev = idx
        m = Mesh(P, N, U, F); fn = np.cross(m.pos[m.idx[:, 1]] - m.pos[m.idx[:, 0]], m.pos[m.idx[:, 2]] - m.pos[m.idx[:, 0]]); b = (fn * m.nor[m.idx].mean(1)).sum(1) < 0; m.idx[b] = m.idx[b][:, ::-1]; m.col[:, 1] = T; return m

    def card(s, name, w, h, y0=0., droop=0., cap=0.):
        """A flat picture of a whole leaf or shoot: a strip of two quads along +y facing +z; or, with cap, four triangles rising to the middle."""
        X, Y, W, H = s.atlas.at[name]; u = lambda x, y: ((X + x * W) / A, (Y + (1 - y) * H) / A)
        if cap: P = [(-w / 2, y0, 0), (w / 2, y0, 0), (w / 2, y0 + h, 0), (-w / 2, y0 + h, 0), (0, y0 + h / 2, cap)]; m = Mesh(P, [unit(np.array([p[0] / w, (p[1] - y0 - h / 2) / h, .9])) for p in P], [u(0, 0), u(1, 0), u(1, 1), u(0, 1), u(.5, .5)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)]); m.col[:, 1] = [190, 190, 190, 190, 60]; return m
        a, b = -droop * .35, -droop; y1, z1 = y0 + np.cos(a) * h / 2, np.sin(a) * h / 2; y2, z2 = y1 + np.cos(b) * h / 2, z1 + np.sin(b) * h / 2; n = [(0, -np.sin(q), np.cos(q)) for q in (0, (a + b) / 2, b)]
        m = Mesh([(-w / 2, y0, 0), (w / 2, y0, 0), (-w / 2, y1, z1), (w / 2, y1, z1), (-w / 2, y2, z2), (w / 2, y2, z2)], [n[0], n[0], n[1], n[1], n[2], n[2]], [u(0, 0), u(1, 0), u(0, .5), u(1, .5), u(0, 1), u(1, 1)], [(0, 1, 3), (0, 3, 2), (2, 3, 5), (2, 5, 4)]); m.col[:, 1] = [30, 30, 140, 140, 255, 255]; return m


def scan_surface(n, k):
    import os; from bake_io import SCANS
    return os.path.join(SCANS, n, k + '.jpg')


def polar(az, el): return np.array([np.cos(az) * np.cos(el), np.sin(el), np.sin(az) * np.cos(el)])
def tinted(m, v): m.col[:, 2] = int(np.clip(v, 0, 1) * 255); return m
def thinnest(m): m.col[:, 3] = 0; return m                                                            # marks twigs that the far cards leave out: at that size they only turn the leaves brown


# ---- shoots: (LOD0 mesh, LOD1 mesh) with the stem along +y from the origin
def palm_shoot(L, rng, n=6, r=.24, stem=.24):
    """A whorl of hand-shaped leaves on long stalks, like a kapok or money tree."""
    a, b, az = [], [], rng.uniform(0, 6.28); a.append(tube([(0, 0, 0), (0, stem * .6, 0), (0, stem, 0)], [.007, .006, .004], L.bark, v0=rng.uniform(0, .6)))
    for i in range(n):
        f = i / max(n - 1, 1); az += GOLD + rng.normal(0, .2); el = np.radians(rng.normal(-8 + 62 * f, 8)); o = np.array([0, stem * (.25 + .75 * f), 0]); k = r * (1.12 - .45 * f ** 2) * rng.uniform(.88, 1.12); d = polar(az, el); hub = o + d * k * rng.uniform(.62, .85) * (1.1 - .3 * f) + np.array([0, -.02 * (1 - f), 0])
        pn, bl = L.blades[rng.integers(len(L.blades))]; out = polar(az, 0); tilt = np.radians(rng.normal(34 - 14 * f, 9)); nz = out * np.sin(tilt) + np.array([0, np.cos(tilt), 0]) + rng.normal(0, .12, 3); yy = out * np.cos(tilt) - np.array([0, np.sin(tilt), 0]) + rng.normal(0, .15, 3); nz = unit(nz); yy = unit(yy - nz * (yy @ nz)); v = rng.uniform()
        a += [tinted(place(bl, hub, yy, nz, k), v), ribbon(o, hub, .006, L.stalk, np.array([0, 1., 0]))]
        hx, tips, (x0, y0, side) = L.palms[pn]; X, Y, W, H = L.atlas.at[pn]; c = unit(np.array([hx[0] - tips[-1][0], tips[-1][1] - hx[1]], float)); R = max(np.hypot(hx[0] - t[0], hx[1] - t[1]) for t in tips); al = L.atlas.a[Y:Y + H, X:X + W, 3] > .4; ys, xs = np.nonzero(al); lo, hi = np.array([xs.min(), ys.min()]) - 2, np.array([xs.max(), ys.max()]) + 3; hp = np.array([hx[0] - x0, hx[1] - y0]) * W / side
        P, U = [], []
        for q in ((lo[0], lo[1]), (hi[0], lo[1]), (hi[0], hi[1]), (lo[0], hi[1]), tuple(hp)): d2 = np.array([q[0] - hp[0], hp[1] - q[1]]) * side / W / R; e = np.array([d2[0] * c[1] - d2[1] * c[0], d2 @ c]); P.append((e[0], e[1], -.30 * (e @ e))); U.append(((X + q[0]) / A, (Y + q[1]) / A))
        cd = Mesh(P, [unit(np.array([p[0] * .5, p[1] * .5, 1])) for p in P], U, [(1, 0, 4), (2, 1, 4), (3, 2, 4), (0, 3, 4)]); cd.col[:, 1] = [200, 200, 200, 200, 60]; b.append(tinted(place(cd, hub, yy, nz, k), v))
    return join(a), join(b)


def leaf_shoot(L, rng, names, n=9, size=.17, stem=.30, flat=False, droop=.8, old=()):
    """Plain leaves one after another up a shoot: spiralling, or in two rows (flat)."""
    a, az = [], rng.uniform(0, 6.28); bend = rng.normal(0, .06, 2); at = lambda f: np.array([bend[0] * f * f, stem * f, bend[1] * f * f]); a.append(thinnest(tube([at(0), at(.5), at(1)], [.0055, .0045, .0025], L.bark, v0=rng.uniform(0, .6))))
    for i in range(n):
        f = (i + .5) / n; az = az + GOLD + rng.normal(0, .25) if not flat else (az + np.pi + rng.normal(0, .3)); el = np.radians(rng.normal(2 + 64 * f ** 1.6, 9)); top = i == n - 1; d = polar(az, el if not top else np.radians(74)); up = np.array([0, 1., 0]) + rng.normal(0, .16, 3); nz = up - d * (up @ d); nz = -polar(az, 0) + rng.normal(0, .2, 3) if top else nz
        nm = names[rng.integers(len(names))] if rng.uniform() > .07 or not old else old[rng.integers(len(old))]; k = size * (1.08 - .5 * f ** 3) * rng.uniform(.82, 1.15); a.append(tinted(place(L.blade(nm, k, droop * rng.uniform(.6, 1.35), rng.normal(0, .08)), at(f), d, nz), rng.uniform()))
    return join(a)


def feather(L, rng, names, pairs=7, length=.42, leaf=.13):
    """A feathered leaf: pairs of leaflets along an arching stalk, growing along +y, facing +z. Used whole, and as the picture for its card."""
    a = []; dr = 1.0; pts, z, y, last = [], 0., 0., 0.
    for f in np.linspace(0, 1, 5): an = -dr * f ** 1.4; y += np.cos(an) * (f - last) * length; z += np.sin(an) * (f - last) * length; last = f; pts.append(np.array([0, y, z]))
    pts = np.array(pts); at = lambda f: np.array([np.interp(f, np.linspace(0, 1, 5), pts[:, k]) for k in range(3)]); ang = lambda f: -dr * f ** 1.4; a.append(tube(pts[::2], [.0035, .0028, .0015], L.stalk, sides=3)); a[-1].col[:, 1] = 40
    for i in range(pairs):
        f = .2 + .74 * (i + .5) / pairs; q = ang(f); t, n = np.array([0, np.cos(q), np.sin(q)]), np.array([0, -np.sin(q), np.cos(q)]); k = leaf * (.72 + 1.1 * f * (1.25 - f)) * rng.uniform(.9, 1.1)
        for s in (-1, 1): d = unit(np.array([s, 0, 0]) * 1.0 + t * (.42 + .35 * f) - n * rng.uniform(.05, .35)); a.append(tinted(place(L.blade(names[rng.integers(len(names))], k, 0, 0, rows=(0, .5, 1)), at(f), d, n + rng.normal(0, .12, 3)), .5 + rng.normal(0, .12)))
    t = np.array([0, np.cos(-dr), np.sin(-dr)]); a.append(tinted(place(L.blade(names[0], leaf * .95, .3, 0, rows=(0, .5, 1)), at(1), t, np.array([0, np.sin(dr), np.cos(dr)])), .5)); m = join(a); m.col[:, 1] = np.clip(np.linalg.norm(m.pos, axis=1) / (length + leaf) * 255, 0, 255); return m


def picked(L, name, m, d, up=None, px=330, pad=.004):
    """Photograph a shoot into the atlas; back come the picture's frame and rectangle."""
    fr = frame(d, up); q = m.pos @ fr.T; lo, hi = q.min(0)[:2] - pad, q.max(0)[:2] + pad; W, H = (np.ceil((hi - lo) * px).astype(int) + 3) // 4 * 4; W, H = int(min(W, 400)), int(min(H, 480)); c, a, n, r = picture(m, L.skin, fr, lo, hi, W, H, 4); o = np.dstack([c, a, n[..., :2], r[..., 1] , r[..., 2]]); o[..., 3] = np.clip(a * 1.25, 0, 1); L.atlas.put(name, o); return fr, lo, hi


def shoot_cards(L, name, m, cap=True):
    """The far version of a leaf shoot: one picture from above, folded down at the corners, and one from the side."""
    fr, lo, hi = picked(L, name + 't', m, (0, 1, 0), (0, 0, -1)); w, h = hi - lo; X, Y, W, H = L.atlas.at[name + 't']; q = m.pos @ fr.T; c = (lo + hi) / 2; r = np.hypot((q[:, 0] - c[0]) / (w / 2), (q[:, 1] - c[1]) / (h / 2)); top, low = np.mean(q[r < .55, 2]), np.mean(q[(r > .6), 2]); drop = max(.12 * w, (top - low) * 1.7)
    P = np.array([(lo[0], lo[1], top - drop), (hi[0], lo[1], top - drop), (hi[0], hi[1], top - drop), (lo[0], hi[1], top - drop), (c[0], c[1], top + drop * .15)]) @ fr; u = lambda x, y: ((X + x * W) / A, (Y + (1 - y) * H) / A)
    t = Mesh(P, [unit(np.array([x, 1.3, z])) for x, z in ((-1, 1), (1, 1), (1, -1), (-1, -1), (0, 0))], [u(0, 0), u(1, 0), u(1, 1), u(0, 1), u(.5, .5)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)]); t.col[:, 1] = [200, 200, 200, 200, 90]
    fr, lo, hi = picked(L, name + 's', m, (.55, .25, 1)); X, Y, W, H = L.atlas.at[name + 's']; z = np.average((m.pos @ fr.T)[:, 2]); P = np.array([(lo[0], lo[1], z), (hi[0], lo[1], z), (hi[0], hi[1], z), (lo[0], hi[1], z)]) @ fr; s = Mesh(P, [unit(fr[2] * .5 + np.array([0, .8, 0]))] * 4, [u(0, 0), u(1, 0), u(1, 1), u(0, 1)], [(0, 1, 2), (0, 2, 3)]); s.col[:, 1] = [60, 60, 230, 230]
    return join([t, s])


# ---- whole pieces
def spread(rng, n, R, H, lobes=3, hole=.0, low=.25, tiers=0):
    """Where the shoots end: an uneven dome with gaps, a few lower ones inside; tiers: gathered in flat layers."""
    ph = rng.uniform(0, 6.28, 3); out = []; edge = lambda a: R * (.80 + .16 * np.sin(lobes * a + ph[0]) + .10 * np.sin(2 * a + ph[1])); gap = R * 1.55 / np.sqrt(n); tries = 0; hx = rng.uniform(-.6, .6, (3, 2)) * R
    while len(out) < n:
        tries += 1; gap *= .9985; a, r = rng.uniform(0, 6.28), np.sqrt(rng.uniform()); e = edge(a); x, z = np.cos(a) * r * e, np.sin(a) * r * e
        if hole and any(np.hypot(x - q[0], z - q[1]) < hole * R for q in hx) and rng.uniform() < .92: continue
        y = H * (.30 + .70 * np.sqrt(max(0, 1 - r ** 2.2))) * rng.uniform(.88, 1.06); lowq = rng.uniform() < low; y = y * rng.uniform(.35, .7) if lowq else y
        if tiers: s = H / tiers; y = (np.floor(y / s) + .62) * s + rng.normal(0, .05 * s) - .12 * H * r * r
        p = np.array([x, y, z])
        if all(np.linalg.norm((p - q) * (1, .8, 1)) > gap for q in out): out.append(p)
        if tries > 60000: break
    return np.array(out)


def groups(rng, P, k, it=12):
    c = P[rng.choice(len(P), k, replace=False)]
    for _ in range(it): l = ((P[:, None] - c[None]) ** 2).sum(2).argmin(1); c = np.stack([P[l == i].mean(0) if (l == i).any() else c[i] for i in range(k)])
    return l


def crown(L, rng, ends, shoots, near=(.85, 1.2), up=.62, boughs=4, wood=.0032):
    """Shoots at `ends`, joined back to the origin by boughs and twigs. shoots: [(near mesh, far mesh)]. Gives LOD0 and LOD1."""
    a, b, R = [], [], np.linalg.norm(ends, axis=1).max(); g = groups(rng, ends, boughs); axes = []
    for p in ends: d = unit(unit(p + np.array([0, .25 * R, 0])) * (1 - up) + np.array([0, up, 0]) + rng.normal(0, .17, 3)); axes.append(d)
    def curve(p, q, d0, d1, n): L_ = np.linalg.norm(q - p); t = np.linspace(0, 1, n)[:, None]; return p * (2 * t ** 3 - 3 * t ** 2 + 1) + d0 * L_ * (t ** 3 - 2 * t ** 2 + t) + q * (-2 * t ** 3 + 3 * t ** 2) + d1 * L_ * (t ** 3 - t ** 2) + rng.normal(0, .02 * L_, 3) * np.sin(np.pi * t)
    for i in range(boughs):
        idx = np.nonzero(g == i)[0]
        if not len(idx): continue
        c = ends[idx].mean(0); node = c * np.array([.62, .55, .62]); d = unit(node + np.array([0, .3 * R, 0])); r = wood * len(idx) ** .5; far = unit(node); bough = curve(np.zeros(3), node, unit(np.array([0, 1, 0]) + .5 * far), unit(far + np.array([0, .3, 0])), 4); a.append(tube(bough, np.linspace(r * 1.25, r * .85, 4), L.bark, sides=4, v0=rng.uniform(0, .3))); b.append(tube(bough[[0, 2, 3]], [r * 1.25, r, r * .85], L.bark, sides=3))
        k = max(1, int(round(len(idx) / 3.4))); sub = groups(rng, ends[idx], k) if k > 1 else np.zeros(len(idx), int)
        for j in range(k):
            q = idx[sub == j]
            if not len(q): continue
            nn = node * .38 + (ends[q] - np.array([axes[t] * .16 for t in q])).mean(0) * .62 - np.array([0, .03, 0]); rr = wood * len(q) ** .5; w = curve(node, nn, d, unit(nn - node + np.array([0, .1, 0])), 3); a.append(tube(w, [rr * 1.15, rr, rr * .8], L.bark, v0=rng.uniform(0, .5))); b.append(tube(w[[0, 2]], [rr * 1.2, rr], L.bark))
            for t in q:
                n_, f_ = shoots[rng.integers(len(shoots))]; k_ = rng.uniform(*near); y = axes[t]; o = ends[t] - y * .12; x = unit(np.cross(y, rng.normal(0, 1, 3))); M = np.stack([x, y, np.cross(x, y)], 1); a.append(thinnest(tube(curve(nn, o, unit(o - nn), y, 2), [wood, wood * .8], L.bark, v0=rng.uniform(0, .6))))
                v = int(rng.integers(-60, 60))
                for s, m in ((a, n_), (b, f_)): m = m.move(M, o, k_); m.col[:, 2] = np.clip(m.col[:, 2].astype(int) + v, 0, 255); s.append(m)
    return join(a), join(b)


def sway(m, root=(0, 0, 0), reach=None):
    """Turn the leaf-local 0..255 in G into the whole piece's: little at the branch, all of it at the outermost tips."""
    d = np.linalg.norm(m.pos - np.asarray(root), axis=1); reach = reach or d.max(); m.col[:, 1] = np.clip((np.clip(d / reach, 0, 1) ** 1.3 * .62 + m.col[:, 1] / 255 * .38) * 255, 0, 255) * (d > 1e-4); return m


def build(seed=11):
    """{name: (LOD0, LOD1)} for the eight branch ends and three of the drapes, and the skin they wear."""
    L = Leaves(); L.skin = L.atlas.skin('canopy'); rng = np.random.default_rng(seed); out = {}
    palm = [palm_shoot(L, rng, n, r) for n, r in ((7, .25), (6, .27), (5, .22), (6, .24), (8, .23))]
    kinds = {'fig': (['anth0', 'anth1', 'anth5', 'anth6'], ['anth4x'], dict(n=9, size=.19, stem=.26, droop=.7)), 'mango': (['pa0', 'pa1', 'pa2', 'pc0', 'pc1', 'pb0'], ['pa1x', 'pb0x'], dict(n=11, size=.20, stem=.30, droop=1.0)), 'laurel': (['sh1', 'sh2', 'sh7', 'sh9', 'peri17', 'peri18'], ['sh5x', 'peri18x'], dict(n=10, size=.135, stem=.28, droop=.5))}
    sh = {}
    for k, (nm, old, kw) in kinds.items(): sh[k] = [(m, shoot_cards(L, f'{k}{i}', m)) for i in range(3) for m in [leaf_shoot(L, rng, nm, old=old, flat=k == 'laurel' and i == 2, **kw)]]
    fe = []
    for i, (nm, kw) in enumerate(((['pb0', 'pb1', 'pa1'], dict(pairs=7, length=.44, leaf=.135)), (['sh1', 'sh7', 'sh2'], dict(pairs=9, length=.42, leaf=.095)))):
        m = feather(L, rng, nm, **kw); flat = m; fr, lo, hi = picked(L, f'feather{i}', flat, (0, .35, 1), (0, 1, 0), px=460); fe.append((m, L.card(f'feather{i}', hi[0] - lo[0], (hi[1] - lo[1]) * 1.12, lo[1], 1.05)))

    def feather_shoot(i, n):
        a, b, az = [tube([(0, 0, 0), (0, .12, 0), (0, .2, 0)], [.006, .005, .004], L.bark)], [], rng.uniform(0, 6)
        for j in range(n):
            f = j / (n - 1); az += GOLD; el = np.radians(18 + 48 * f + rng.normal(0, 6)); d = polar(az, el); nz = np.array([0, 1, 0]) - d * d[1]; k = rng.uniform(.85, 1.15); v = rng.uniform()
            for s, m in ((a, fe[i][0]), (b, fe[i][1])): m = place(m, np.array([0, .06 + .14 * f, 0]), d, nz, k); m.col[:, 2] = np.clip(m.col[:, 2] * .3 + v * 178, 0, 255); s.append(m)
        return join(a), join(b)
    fsh = [[feather_shoot(i, n) for n in ns] for i, ns in enumerate(((4, 5, 3), (5, 4, 4)))]
    plan = {'canopy_a': (palm, 15, 1.15, .95, dict(lobes=3)), 'canopy_b': (palm, 15, 1.40, .62, dict(lobes=2, tiers=2)), 'canopy_c': (palm, 11, .85, .85, dict(lobes=3)),
            'canopy_d': (sh['fig'], 41, 1.10, .95, dict(hole=.16)), 'canopy_e': (sh['mango'], 36, 1.35, .95, dict(tiers=3, hole=.2)), 'canopy_f': (sh['laurel'], 38, .88, .95, dict(lobes=3, hole=.12)),
            'canopy_g': (fsh[0], 13, 1.20, .80, dict(lobes=3)), 'canopy_h': (fsh[1], 10, .95, .85, dict(tiers=2))}
    for k, (s, n, R, H, kw) in plan.items(): e = spread(rng, n, R, H, **kw) + np.array([0, .28, 0]); out[k] = crown(L, rng, e, s, boughs=4 if n > 12 else 3)
    out['drape_a'] = vine(L, rng, [(1.9, .02, 0), (1.35, .13, 1.1), (.9, .10, 2.4), (1.6, .09, 3.7), (.7, .15, 4.9), (1.15, .05, 5.6)], ['heart15', 'heart2', 'heart15', 'heart43', 'heart43x'], .125, .095, stalk=.07, heart=True)
    out['drape_b'] = vine(L, rng, [(2.7, .02, 0), (2.1, .12, .8), (1.5, .13, 2.2), (2.4, .07, 4.), (.9, .05, 5.), (1.8, .16, 3.1), (1.2, .18, 5.7), (2.2, .11, 1.6)], ['peri17', 'peri18', 'sh9', 'peri18x'], .088, .062, stalk=.012, thick=.0035)
    out['drape_c'] = vine(L, rng, [(1.5, .02, 0), (1.2, .1, 1.), (1.0, .1, 2.4), (.7, .13, 3.9), (1.3, .06, 5.1), (.9, .16, .4), (1.1, .15, 3.2)], ['lan4', 'lan5', 'pb0', 'pa2', 'lan6'], .19, .085, stalk=.01, thick=.004, hang=.9)
    L.skin = L.atlas.skin('canopy'); return out, L.skin


def vine(L, rng, strands, names, size, step, stalk=.05, thick=.0045, hang=.75, heart=False):
    """Hanging stems with leaves to both sides, tips down, swinging out a little. strands: (length, how far out, angle). heart: the leaves are widest at the stalk. LOD1 keeps every leaf as two triangles."""
    a, b, full, few = [], [], (0, .07, .40, .74, 1) if heart else (0, .34, .70, 1), (0, .28, 1) if heart else (0, .5, 1)
    for ln, off, an in strands:
        n = max(4, int(ln / .28)); t = np.linspace(0, 1, n); wob = np.cumsum(rng.normal(0, .035, (n, 2)), 0) * np.linspace(0, 1, n)[:, None]; dirv = np.array([np.cos(an), 0, np.sin(an)]); p = np.zeros((n, 3)); p[:, 1] = -ln * t; p += dirv * (abs(off) * 1.6 * (1 - np.exp(-4 * t)))[:, None]; p[:, 0] += wob[:, 0]; p[:, 2] += wob[:, 1]
        a.append(tube(p, np.linspace(thick * 1.3, thick * .5, n), L.bark, v0=rng.uniform(0, .2), vlen=3.4)); b.append(tube(p[::3] if n > 6 else p[::2], np.linspace(thick * 1.4, thick * .7, len(p[::3] if n > 6 else p[::2])), L.bark, vlen=3.4)); s = .04; az = rng.uniform(0, 6.28)
        while s < ln:
            f = s / ln; o = np.array([np.interp(f, t, p[:, k]) for k in range(3)]); az += np.pi * .82 + rng.normal(0, .45); out = polar(az, 0); k = size * (1.12 - .55 * f ** 2) * rng.uniform(.75, 1.2); hb = o + out * stalk * rng.uniform(.6, 1.2) + np.array([0, .012, 0]); d = unit(np.array([0, -hang, 0]) + out * rng.uniform(.35, .8)); nz = unit(out + np.array([0, .55, 0]) + rng.normal(0, .18, 3)); nm = names[rng.integers(len(names))] if rng.uniform() > .1 else names[-1]; v = rng.uniform()
            if stalk > .03: a.append(ribbon(o, hb, .004, L.stalk, np.array([0, 1., 0])))
            dr = rng.uniform(.15, .6); a.append(tinted(place(L.blade(nm, k, dr, rows=full), hb, d, nz), v)); b.append(tinted(place(L.blade(nm, k, dr, rows=few), hb, d, nz), v)); s += step * rng.uniform(.7, 1.3) * (.75 + .5 * f)
    return join(a), join(b)
