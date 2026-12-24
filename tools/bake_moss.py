"""Canopy bake: moss. The scan has twelve single sprigs, two centimetres tall; here they become a dense mat seen from above (to grow over rocks and logs) and tufts of a few dozen triangles for the limbs."""
import numpy as np
from bake_canopy import tinted
from bake_core import blur3, cover, frame, picture, unit
from bake_io import Mesh, agree, area, gltf, join
from bake_skin import leaf_skin, lum, pack


def sprigs(): return [m for k, m in gltf('moss_01').items() if 'tall' not in k and not k.endswith(('_i_LOD0', '_j_LOD0', '_h_LOD0'))]


def field(rng, lib, spots, k=1.6, lean=.45):
    """Sprigs standing at `spots` (x, z, size), darker towards the foot."""
    out = []
    for x, z, s in spots:
        m = lib[rng.integers(len(lib))]; a, l = rng.uniform(0, 6.28), rng.uniform(0, lean); y = unit(np.array([np.cos(a) * l, 1, np.sin(a) * l])); f = unit(np.cross(y, rng.normal(0, 1, 3))); q = m.move(np.stack([np.cross(y, f), y, f], 1), (x, 0, z), k * s); q.col[:, 0] = np.clip(40 + q.pos[:, 1] / (.045 * k / 1.6) * 215, 40, 255); out.append(q)
    return join(out)


def shots(skin, rng):
    """Pictures as float arrays (colour, cut-out, normal, ao, rough, through): a mat that repeats every `T` metres, two round patches, three rows from the side."""
    lib = sprigs(); T = .15; n = 760; p = np.c_[rng.uniform(0, T, (n, 2)), rng.uniform(.6, 1.15, n)]; al = np.concatenate([p + (dx, dz, 0) for dx in (-T, 0, T) for dz in (-T, 0, T)]); al = al[(al[:, 0] > -.04) & (al[:, 0] < T + .04) & (al[:, 1] > -.04) & (al[:, 1] < T + .04)]
    seed = int(rng.integers(1 << 30)); pick = lambda: np.random.default_rng(seed)
    m = field(pick(), lib, p); m = join([m.move(t=(dx, 0, dz)) for dx in (-T, 0, T) for dz in (-T, 0, T)]); up = frame((0, 1, 0), (0, 0, -1)); mat = np.dstack(picture(m, skin, up, (0, -T), (T, 0), 512, 512, 3)); out = {'mat': mat}
    for i, el in enumerate((1.0, .62)):
        a, r = rng.uniform(0, 6.28, 900), np.sqrt(rng.uniform(0, 1, 900)); e = .080 * (1 + .12 * np.sin(3 * a + i) + .08 * np.sin(5 * a + 2 * i)); s = np.c_[np.cos(a) * r * e, np.sin(a) * r * e * el, 1.1 - .55 * r ** 3]; q = field(rng, lib, s); R = .1; out[f'disc{i}'] = np.dstack(picture(q, skin, up, (-R, -R * el), (R, R * el), 500, int(500 * el), 3))
    for i in range(3): s = np.c_[np.linspace(-.075, .075, 26) + rng.normal(0, .003, 26), rng.uniform(-.012, .012, 26), rng.uniform(.6, 1.25, 26)]; q = field(rng, lib, s, lean=.55); out[f'row{i}'] = np.dstack(picture(q, skin, frame((0, .25, 1)), (-.09, -.004), (.09, .056), 480, 160, 3))
    return out


def tuft(at, rng, disc, w, d, h, rings, seg, rows, S=1024, row_w=.10):
    """A cushion with a picture of moss from above on it, and rows of sprigs standing on that to break its edge and top."""
    X, Y, W, H = at[disc]; P, N, U, F = [(0, h, 0)], [(0, 1, 0)], [((X + W / 2) / S, (Y + H / 2) / S)], []; ph = rng.uniform(0, 6.28, 4)
    top = lambda x, z: h * (1 - min(1.2, (2 * x / w) ** 2 + (2 * z / d) ** 2)) * (1 + .18 * np.sin(x * 60 + ph[0]) * np.sin(z * 55 + ph[1]))
    for r in rings:
        for k in range(seg):
            a = 2 * np.pi * (k + .5 * (len(P) // seg % 2)) / seg; x, z = np.cos(a) * r * w / 2, np.sin(a) * r * d / 2; y = top(x, z) if r < 1 else -.012; P.append((x, y, z)); N.append(unit(np.array([x / w * 1.6, .62, z / d * 1.6]))); U.append(((X + W * (.5 + np.cos(a) * r * .5)) / S, (Y + H * (.5 + np.sin(a) * r * .5)) / S))
    F = [(0, 1 + (k + 1) % seg, 1 + k) for k in range(seg)]
    for i in range(len(rings) - 1):
        for k in range(seg): a, b, c, e = 1 + i * seg + k, 1 + i * seg + (k + 1) % seg, 1 + (i + 1) * seg + k, 1 + (i + 1) * seg + (k + 1) % seg; F += [(a, b, c), (b, e, c)]
    m = Mesh(P, N, U, F); m.col[:, 1] = 0; m.col[:, 2] = 128; r = np.r_[0, np.repeat(rings, seg)]; m.col[:, 0] = 255 - 70 * r ** 3; out = [m]
    for i in range(rows):
        a, q = i * 2.399963 + rng.normal(0, .3), np.sqrt((i + .4) / rows) * .84; x, z = np.cos(a) * q * w / 2, np.sin(a) * q * d / 2; y = top(x, z) - .006; n = unit(np.array([x / w * 2.4, .75, z / d * 2.4])); t = unit(np.cross(n, polar(a + rng.normal(0, .5)))); X, Y, W, H = at[f'row{rng.integers(3)}']; ww, hh = row_w * rng.uniform(.8, 1.2), row_w * .33 * rng.uniform(.85, 1.25); c = np.array([x, y, z]); fl = int(rng.integers(2))
        c4 = [c - t * ww / 2, c + t * ww / 2, c + t * ww / 2 + n * hh, c - t * ww / 2 + n * hh]; u = [(X, Y + H), (X + W, Y + H), (X + W, Y), (X, Y)]; u = [u[1], u[0], u[3], u[2]] if fl else u; s = Mesh(c4, [unit(n + np.array([0, .5, 0]))] * 4, np.array(u) / S, [(0, 1, 2), (0, 2, 3)]); s.col[:, 0] = [150, 150, 255, 255]; s.col[:, 1] = [0, 0, 60, 60]; out.append(tinted(s, rng.uniform()))
    return agree(join(out))


def polar(a): return np.array([np.cos(a), 0, np.sin(a)])


def build(seed=5):
    """The moss skin, {name: [LOD0, LOD1, LOD2]} and the repeating mat for rocks."""
    rng = np.random.default_rng(seed); skin = leaf_skin('moss_01', None, 2048); s = shots(skin, rng); S = 1024; a = np.zeros((S, S, 10), np.float32); at = {}
    for k, x, y in (('disc0', 6, 6), ('disc1', 516, 6), ('row0', 516, 330), ('row1', 6, 516), ('row2', 500, 516)): o = s[k]; h, w = o.shape[:2]; a[y:y + h, x:x + w] = o; at[k] = (x, y, w, h)
    from scipy import ndimage as nd
    ok = a[..., 3] > .35; i = nd.distance_transform_edt(~ok, return_distances=False, return_indices=True); f = a[tuple(i)]; f[..., 3] = np.clip(a[..., 3] * 1.35, 0, 1); out = {}
    for n, disc, w, d, h in (('moss_a', 'disc0', .20, .19, .045), ('moss_b', 'disc1', .32, .19, .05), ('moss_c', 'disc0', .26, .24, .08)):
        r = lambda: np.random.default_rng(len(n) + ord(n[-1])); out[n] = [tuft(at, r(), disc, w, d, h, (.42, .78, 1.05), 11, 38, row_w=.075), tuft(at, r(), disc, w, d, h, (.62, 1.05), 8, 12, row_w=.09), tuft(at, r(), disc, w, d, h, (1.03,), 8, 5, row_w=.10)]
    return pack('moss', f[..., :3], f[..., 3], f[..., 4:7] * .5 + .5, f[..., 7:10], S), out, s['mat']


def cushions(rng, N=512):
    """A tiling height map of moss cushions in three sizes, 0..1."""
    h = np.zeros((N, N), np.float32); y, x = np.mgrid[0:N, 0:N]
    for n, R, base, amp in ((60, 52, 0, 1), (420, 20, .45, .55), (2600, 8, .75, .28)):
        low = h.copy()
        for cx, cy, r in zip(rng.uniform(0, N, n), rng.uniform(0, N, n), R * rng.uniform(.6, 1.3, n)):
            k = int(r) + 1; j, i = np.arange(int(cy) - k, int(cy) + k + 1), np.arange(int(cx) - k, int(cx) + k + 1); d = ((j[:, None] - cy) ** 2 + (i[None] - cx) ** 2) / r ** 2; g = np.ix_(j % N, i % N); h[g] = np.maximum(h[g], np.where(d < 1, low[int(cy) % N, int(cx) % N] * base + amp * np.sqrt(np.clip(1 - d, 0, 1)), 0))
    return h / h.max()


def overgrow(skin_name, c, n, r, meshes, mat, tile=.42, much=.5, seed=1):
    """Moss over the tops of a rock or log, painted into its own pictures (linear floats, any size) where the skin looks up, thickest in the hollows. meshes: those sharing the pictures, in game position.
    The sprigs' own picture is blurred to what the skin's pixels can hold (more would only be speckle); cushions a hand wide give it its shape."""
    import cv2
    from scipy import ndimage as nd
    rng = np.random.default_rng(seed); size = S = c.shape[0]; nw = np.zeros((size, size, 3), np.float32); at = np.zeros((size, size, 3), np.float32); seen = np.zeros((size, size), bool); aw = au = 0.
    for m in meshes:
        q = Mesh(np.c_[m.uv[:, 0], 1 - m.uv[:, 1], m.uv[:, 0] * 0], m.nor, m.uv, m.idx); _, t, b = cover(q, None, np.eye(3), (0, 0), (1, 1), size, size); hit = t >= 0; f = m.idx[t[hit]]; w = np.c_[1 - b[hit].sum(1), b[hit]]; I = lambda a: (a[f] * w[..., None]).sum(1); aw += area(m).sum(); au += hit.sum() / size ** 2
        nw[hit] = unit(I(m.nor)); at[hit] = I(m.pos); seen |= hit
    i = nd.distance_transform_edt(~seen, return_distances=False, return_indices=True); nw, at = nw[tuple(i)], at[tuple(i)]; up = nw[..., 1]; dot = np.sqrt(aw / max(au, 1e-6)) / S      # metres one pixel of the skin covers
    side = np.abs(nw * np.array([1, 1.3, 1], np.float32)) ** 6; side /= side.sum(2, keepdims=True) + 1e-9

    def look(a, t):
        """A tiling picture laid on from three sides by where the point is on the rock, never by where it is in the skin: that is cut into scraps, and every cut would show."""
        N = a.shape[0]; p = (np.floor(at / t * N) % N).astype(np.int32); wt = side if a.ndim == 2 else side[..., None, :]; return sum(a[p[..., v], p[..., u]] * wt[..., k] for k, (u, v) in enumerate(((2, 1), (0, 2), (0, 1))))
    sg = max(.6, dot / (tile / mat.shape[0]) * .6); mb = blur3(np.tile(mat[..., :3], (3, 3, 1)), sg)[mat.shape[0]:2 * mat.shape[0], mat.shape[0]:2 * mat.shape[0]]; mo = look(mb, tile); cu = look(cushions(rng), 1.5); mean = mat[..., :3].mean((0, 1))
    noise = lambda s: (lambda q: q / q.std())(nd.gaussian_filter(rng.standard_normal((512, 512)).astype(np.float32), s, mode='wrap')); no = look(noise(35) * .6 + noise(12) * .4, 4.); old = np.clip(look(noise(50), 4.) * .5 + .3, 0, 1)[..., None]
    col = mean * (mo / mean) ** .8 * (.50 + .75 * cu[..., None]) * (1 + old * np.array([.14, -.03, -.08], np.float32))                                     # light on the cushions, dark between, browner where it is dry
    l = lum(c); dark = np.clip(1 - l / (blur3(l, 24) + 1e-4), -.5, .5); w = np.clip((up - (.86 - much * .8) + no * .20 + dark * .35 + (cu - .6) * .45) / .30, 0, 1); w = (w * w * (3 - 2 * w))[..., None]
    H = blur3(cu * w[..., 0], 1.2); g = np.dstack([-cv2.Sobel(H, cv2.CV_32F, 1, 0) / 8, cv2.Sobel(H, cv2.CV_32F, 0, 1) / 8]) * .055 / dot; g = np.clip(g, -.7, .7); nm = unit(np.dstack([g, np.ones((S, S))])) * .5 + .5      # cushions stand 5 cm high
    edge = 1 - .4 * (w * (1 - w) * 4); on = np.clip(w * 1.15, 0, 1); c = c * (1 - w) * edge + col * w; nn = n * (1 - on) + nm * on; rr = r.copy()                # the rock is damp and dark round the moss
    for j, v in ((0, .45 + .55 * cu), (1, .93), (2, .12)): rr[..., j] = r[..., j] * (1 - w[..., 0]) + v * w[..., 0]
    return c.astype(np.float32), nn.astype(np.float32), rr.astype(np.float32)
