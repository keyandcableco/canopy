"""Canopy bake: fewer triangles, small orthographic pictures of a plant, and how much light reaches its inside. The slow loops are in bake_core.c."""
import ctypes as C, os, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor
import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from bake_io import Mesh, area, to_lin, unit, weld

HERE = os.path.dirname(os.path.abspath(__file__)); SO = os.path.join(tempfile.gettempdir(), f'canopy-bake-core-{os.getuid()}.so')
if not os.path.exists(SO) or os.path.getmtime(SO) < os.path.getmtime(HERE + '/bake_core.c'): subprocess.run(['gcc', '-O3', '-march=native', '-ffast-math', '-shared', '-fPIC', '-o', SO, HERE + '/bake_core.c', '-lm'], check=True)
LIB = C.CDLL(SO); P = lambda a: a.ctypes.data_as(C.c_void_p)
POOL = ThreadPoolExecutor(6)


def thin(m, target, uv=.35, nor=.01, border=2.0, err=1e9):
    """The same mesh in about `target` triangles. uv: how much a slipped texture counts against a moved surface; nor: metres of error one unit of normal is worth."""
    if m.tris <= target: return m.copy()
    a, b, c = (m.uv[m.idx[:, k]] for k in range(3)); ua = np.abs((b - a)[:, 0] * (c - a)[:, 1] - (b - a)[:, 1] * (c - a)[:, 0]).sum() / 2; k = np.sqrt(area(m).sum() / max(ua, 1e-9)) * uv
    pos = np.ascontiguousarray(m.pos, np.float32); at = np.ascontiguousarray(np.c_[m.uv * k, m.nor * nor], np.float32); w = np.ascontiguousarray(weld(m.pos, 1e-5), np.int32); idx = np.ascontiguousarray(m.idx, np.int32).copy()
    n = LIB.simplify(len(pos), P(pos), P(at), P(w), m.tris, P(idx), int(target), C.c_double(err), C.c_double(border)); r = m.copy(); r.idx = idx[:n].copy(); return r.keep(slice(None))


def mips(a):
    """uint8 square picture -> every smaller one, box filtered."""
    out = [a]; f = a.astype(np.float32)
    while f.shape[0] > 1: f = (f[::2, ::2] + f[1::2, ::2] + f[::2, 1::2] + f[1::2, 1::2]) / 4; out.append(np.clip(f + .5, 0, 255).astype(np.uint8))
    return out


class Skin:
    """A species' pictures: diff (sRGB + cut-out), nor, arh, all square uint8."""
    def __init__(s, name, diff, nor, arh, leaf):
        s.name, s.diff, s.nor, s.arh, s.leaf = name, diff, nor, arh, leaf; s.cut = diff.shape[2] == 4; s._a = None

    @property
    def alpha(s):
        if s._a is None: s._a = np.concatenate([x.ravel() for x in mips(s.diff[..., 3])])
        return s._a

    def layers(s):
        """Linear colour x alpha, normal and arh with their mips, for making pictures from."""
        if not hasattr(s, '_l'):
            n = s.diff.shape[0]; fit = lambda a: a if a.shape[0] == n else np.asarray(Image.fromarray(a).resize((n, n), Image.BILINEAR))
            f = np.concatenate([to_lin(s.diff[..., :3].astype(np.float32) / 255), fit(s.nor)[..., :3].astype(np.float32) / 127.5 - 1, fit(s.arh).astype(np.float32) / 255], 2); s._l = [f]
            while f.shape[0] > 1: f = (f[::2, ::2] + f[1::2, ::2] + f[::2, 1::2] + f[1::2, 1::2]) / 4; s._l.append(f)
        return s._l


def frame(d, up=None):
    """Right, up, towards the eye: a view looking along -d at the thing."""
    d = unit(np.asarray(d, float)); u = np.array([0, 1, 0.]) if up is None else np.asarray(up, float)
    if abs(d @ u) > .98: u = np.array([0, 0, 1.]) if abs(d[2]) < .9 else np.array([1., 0, 0])
    r = unit(np.cross(u, d)); return np.stack([r, np.cross(d, r), d])


def cover(m, skin, fr, lo, hi, W, H, cut=128):
    """Raster in the frame fr (rows: right, up, eye) over the rectangle lo..hi (frame units). Row 0 is the top."""
    q = m.pos @ fr.T; k = np.array([W / (hi[0] - lo[0]), H / (hi[1] - lo[1])]); xyz = np.ascontiguousarray(np.c_[(q[:, 0] - lo[0]) * k[0], (hi[1] - q[:, 1]) * k[1], q[:, 2]], np.float32)
    z, t, b = np.empty((H, W), np.float32), np.empty((H, W), np.int32), np.empty((H, W, 2), np.float32); uv, idx = np.ascontiguousarray(m.uv, np.float32), np.ascontiguousarray(m.idx, np.int32); a = skin.alpha if skin and skin.cut else None
    LIB.raster(m.tris, P(idx), P(xyz), P(uv), P(a) if a is not None else None, skin.diff.shape[0] if skin else 0, cut, W, H, P(z), P(t), P(b)); return z, t, b


def tangents(m):
    """Per triangle: the directions in which u and v grow (u, and up the picture)."""
    p, w = m.pos[m.idx], m.uv[m.idx]; e1, e2, d1, d2 = p[:, 1] - p[:, 0], p[:, 2] - p[:, 0], w[:, 1] - w[:, 0], w[:, 2] - w[:, 0]; r = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; r = np.where(np.abs(r) < 1e-12, 1e-12, r)[:, None]
    return unit((e1 * d2[:, 1:] - e2 * d1[:, 1:]) / r), unit((e1 * d2[:, :1] - e2 * d1[:, :1]) / r)      # the second is dp/d(-v): v runs down the picture, green runs up


def picture(m, skin, fr, lo, hi, W, H, ss=4, grow=0.0):
    """What the thing looks like flat on: colour (linear, bled), alpha, normal in the frame, ao/rough/through. ss: samples per pixel each way."""
    w, h = W * ss, H * ss; z, t, b = cover(m, skin, fr, lo, hi, w, h); hit = t >= 0; f = m.idx[t[hit]]; bw = np.c_[1 - b[hit].sum(1), b[hit]]
    I = lambda a: (a[f] * bw[..., None]).sum(1)
    uv = I(m.uv); nor = unit(I(m.nor)); ao = (m.col[:, 0][f] * bw).sum(1) / 255; L = skin.layers(); S = L[0].shape[0]
    p = (m.pos @ fr.T)[m.idx]; k2 = (w / (hi[0] - lo[0])) * (h / (hi[1] - lo[1])); pa = np.abs((p[:, 1, 0] - p[:, 0, 0]) * (p[:, 2, 1] - p[:, 0, 1]) - (p[:, 2, 0] - p[:, 0, 0]) * (p[:, 1, 1] - p[:, 0, 1])) * k2; q = m.uv[m.idx]; ua = np.abs((q[:, 1, 0] - q[:, 0, 0]) * (q[:, 2, 1] - q[:, 0, 1]) - (q[:, 2, 0] - q[:, 0, 0]) * (q[:, 1, 1] - q[:, 0, 1])) * S * S
    lev = np.clip((.5 * np.log2(ua / np.maximum(pa, 1e-9) + 1e-9) + .3).astype(int), 0, 5)[t[hit]]; smp = np.empty((len(uv), 9), np.float32)
    for l in np.unique(lev):
        s = lev == l; T = L[l]; n = T.shape[0]; x = uv[s] * n - .5; i = np.floor(x).astype(int); g = (x - i).astype(np.float32); g0, g1 = g[:, :1], g[:, 1:]
        A = lambda dx, dy: T[(i[:, 1] + dy) % n, (i[:, 0] + dx) % n]
        smp[s] = (A(0, 0) * (1 - g0) + A(1, 0) * g0) * (1 - g1) + (A(0, 1) * (1 - g0) + A(1, 1) * g0) * g1
    tu, tv = tangents(m); tu, tv = tu[t[hit]], tv[t[hit]]; tn = smp[:, 3:6]; nn = unit(tu * tn[:, :1] + tv * tn[:, 1:2] + nor * np.maximum(tn[:, 2:], .05)) @ fr.T; nn *= np.where(nn[:, 2:] < 0, -1, 1)
    arh = smp[:, 6:9].copy(); arh[:, 0] *= ao
    full = np.zeros((h, w, 10), np.float32); full[hit] = np.c_[smp[:, :3], np.ones(len(uv)), nn, arh]
    r = full.reshape(H, ss, W, ss, 10).mean((1, 3)); a = r[..., 3:4]; c = r / np.maximum(a, 1e-6)
    c = bleed(np.where(a > 0, c, 0), a[..., 0] > 0); n = unit(c[..., 4:7] + np.array([0, 0, 1e-4])); return c[..., :3], a[..., 0], n, c[..., 7:10]


def blur3(x, s): return cv2.GaussianBlur(np.asarray(x, np.float32), (0, 0), float(s))


def bleed(c, ok):
    """Fill what is outside with the nearest colour inside, so that smaller mips don't fringe."""
    if ok.all() or not ok.any(): return c
    i = nd.distance_transform_edt(~ok, return_distances=False, return_indices=True); return c[tuple(i)]


def sphere(n):
    i = np.arange(n) + .5; y = 1 - 2 * i / n; r = np.sqrt(1 - y * y); a = i * np.pi * (1 + 5 ** .5); return np.c_[r * np.cos(a), y, r * np.sin(a)]


def occlusion(m, skin, n=96, res=256, below=.25, bias=None, through=.25, q=None):
    """0..1 per vertex of q (or of m itself): how open the place is inside m to light from all round, mostly from above. below: how much light comes from under it. A leaf lets some `through`."""
    at = m if q is None else q; c = (m.lo() + m.hi()) / 2; R = np.linalg.norm(m.hi() - m.lo()) / 2 * 1.01 + 1e-6; bias = R * .012 if bias is None else bias; tot, wt = np.zeros(len(at.pos)), np.zeros(len(at.pos)); mm = Mesh(m.pos - c, m.nor, m.uv, m.idx)

    def one(d):
        fr = frame(d); q = (at.pos - c) @ fr.T; z, _, _ = cover(mm, skin, fr, (-R, -R), (R, R), res, res, 110)
        x = np.clip(((q[:, 0] + R) / (2 * R) * res).astype(int), 0, res - 1); y = np.clip(((R - q[:, 1]) / (2 * R) * res).astype(int), 0, res - 1); v = (z[y, x] <= q[:, 2] + bias).astype(np.float64)
        cs = at.nor @ d; w = (.35 + .65 * np.abs(cs) if skin and skin.leaf else np.maximum(cs, 0) + .02) * (1 if d[1] > 0 else below + (1 - below) * max(0, 1 + d[1] * 2)); return (v + (1 - v) * through) * w, w
    for v, w in POOL.map(one, sphere(n)): tot += v; wt += w
    return np.clip(tot / np.maximum(wt, 1e-9), 0, 1)
