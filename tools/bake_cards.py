"""Canopy bake: the far version of a plant. Its leaves are sorted into a few flat groups that lie close to a plane; each group is photographed flat on and becomes one card standing where the leaves were.
So the plant keeps its depth, gaps and outline from any side with under 24 triangles. All cards of all plants share one atlas."""
import numpy as np
from scipy import ndimage as nd
from bake_core import bleed, cover, frame, picture, sphere
from bake_io import Mesh, area, unit
from bake_skin import pack


def flat_groups(m, k, rng, tries=6, lean=0.):
    """Triangles into k groups, whole leaves at a time, each near a plane: like k-means, but what counts is the distance from the group's plane and how squarely a leaf faces along it."""
    leaf = m.leaf[m.idx[:, 0]]; u, inv = np.unique(leaf, return_inverse=True); ar = area(m); c = m.pos[m.idx].mean(1); fn = np.cross(m.pos[m.idx[:, 1]] - m.pos[m.idx[:, 0]], m.pos[m.idx[:, 2]] - m.pos[m.idx[:, 0]]) / 2
    # a long frond or a big leaf is cut across its length so that its halves can lie in different planes
    n = len(u); A = np.bincount(inv, ar) + 1e-12; C = np.stack([np.bincount(inv, ar * c[:, i]) for i in range(3)], 1) / A[:, None]; N2 = np.zeros((n, 3, 3)); np.add.at(N2, inv, fn[:, :, None] * fn[:, None, :] / np.maximum(ar, 1e-12)[:, None, None]); S2 = np.zeros((n, 3, 3)); d = c - C[inv]; np.add.at(S2, inv, ar[:, None, None] * d[:, :, None] * d[:, None, :])
    R2 = ((C - np.average(C, 0, A)) ** 2 * A[:, None]).sum() / A.sum() + 1e-9; k = min(k, n); best = None
    for _ in range(tries):
        g = ((C[:, None] - C[rng.choice(n, k, replace=False, p=A / A.sum())][None]) ** 2).sum(2).argmin(1)
        for it in range(25):
            cost = np.full((n, k), 1e9)
            for j in range(k):
                q = g == j
                if not q.any(): q = np.zeros(n, bool); q[rng.integers(n)] = True
                w = A[q]; cc = np.average(C[q], 0, w); e = C[q] - cc; sp = (S2[q].sum(0) + (w[:, None, None] * e[:, :, None] * e[:, None, :]).sum(0)) / w.sum(); nn = N2[q].sum(0) / w.sum(); ev, V = np.linalg.eigh(nn * .30 - sp / R2 * 1.6 - np.diag([0, lean, 0])); nor = V[:, 2]
                off = (C - cc); cost[:, j] = ((off @ nor) ** 2 / R2 * 1.6 + (off ** 2).sum(1) / R2 * .30 + .30 * (1 - np.einsum('i,nij,j->n', nor, N2, nor) / A)) * A
            h = cost.argmin(1)
            if (h == g).all(): break
            g = h
        e = cost.min(1).sum()
        if best is None or e < best[0]: best = (e, g.copy())
    return best[1][inv]


def shoot(m, skin, k, px, rng, big=300, lean=0.):
    """[(corners, normal, picture)] for a mesh. lean: how much a card would rather not lie flat (leaves do, but flat cards are lines when seen from the side)."""
    g = flat_groups(m, k, rng, lean=lean); out = []; mid = (m.lo() + m.hi()) / 2
    for j in np.unique(g):
        q = m.keep(g == j); ar = area(q); fn = np.cross(q.pos[q.idx[:, 1]] - q.pos[q.idx[:, 0]], q.pos[q.idx[:, 2]] - q.pos[q.idx[:, 0]]) / 2; w = ar[:, None, None]; c = q.pos[q.idx].mean(1); cc = np.average(c, 0, ar + 1e-12); e = c - cc; sp = (w * e[:, :, None] * e[:, None, :]).sum(0) / ar.sum(); nn = (fn[:, :, None] * fn[:, None, :] / np.maximum(ar, 1e-12)[:, None, None]).sum(0) / ar.sum()
        _, V = np.linalg.eigh(nn * .30 - sp / max(np.trace(sp), 1e-12) * .8 - np.diag([0, lean, 0])); n = V[:, 2]; n = n if n @ (unit(cc - mid) * .4 + np.array([0, 1, 0])) > 0 else -n
        if lean and n[1] > .84: h = n * (1, 0, 1); out_ = (cc - mid) * (1, 0, 1); h = h if np.linalg.norm(h) > .2 else out_ + rng.normal(0, .02, 3) * (1, 0, 1); n = unit(h) * .543 + np.array([0, .84, 0])
        ev, W = np.linalg.eigh(sp); lng = W[:, 2] - n * (W[:, 2] @ n); up = unit(lng) if np.linalg.norm(lng) > .1 else None; up = -up if up is not None and up[1] < 0 else up
        fr = frame(n, up); p = q.pos @ fr.T; used = p[np.unique(q.idx)]; lo, hi = used.min(0)[:2], used.max(0)[:2]; s = hi - lo; W_, H_ = (max(4, int(np.ceil(v * px / 4)) * 4) for v in s); W_, H_ = min(W_, big), min(H_, big)
        c_, a_, n_, r_ = picture(q, skin, fr, lo, hi, W_, H_, 5); z = np.average(c @ fr[2], weights=ar + 1e-12); P = np.array([(lo[0], lo[1], z), (hi[0], lo[1], z), (hi[0], hi[1], z), (lo[0], hi[1], z)]) @ fr; out.append([P, fr[2], np.dstack([c_, a_, n_, r_])])
    return out


class CardAtlas:
    def __init__(s, size, name): s.size, s.name, s.jobs = size, name, []
    def add(s, key, cards, src, skin): s.jobs.append((key, cards, src, skin))

    def finish(s, pad=5):
        """Pack every picture, tallest first, and hand back {key: Mesh} and the skin."""
        al = [(k, i, c) for k, cs, _, _ in s.jobs for i, c in enumerate(cs)]; al.sort(key=lambda t: (-t[2][2].shape[0], -t[2][2].shape[1])); S = s.size; a = np.zeros((S, S, 10), np.float32); x = y = pad; row = 0; at = {}
        for k, i, c in al:
            h, w = c[2].shape[:2]
            if x + w + pad > S: x, y, row = pad, y + row + pad, 0
            assert y + h + pad <= S, 'card atlas full'
            a[y:y + h, x:x + w] = c[2]; at[k, i] = (x, y, w, h); x += w + pad; row = max(row, h)
        out = {}
        for k, cs, src, skin in s.jobs:
            P, N, U, F, C_, L = [], [], [], [], [], []; top = np.linalg.norm(src.pos, axis=1).max()
            for i, (p, n, _) in enumerate(cs):
                x, y, w, h = at[k, i]; o = len(P); P += list(p); N += [n] * 4; U += [(x / S, (y + h) / S), ((x + w) / S, (y + h) / S), ((x + w) / S, y / S), (x / S, y / S)]; F += [(o, o + 1, o + 2), (o, o + 2, o + 3)]; L += [i] * 4
                for q in p: C_.append((255, 0, 128, 255))
            m = Mesh(P, N, U, F, C_, L); from scipy.spatial import cKDTree
            m.col[:, 1] = src.col[cKDTree(src.pos).query(m.pos, 3)[1], 1].mean(1); m.col[:, 2] = np.clip(128 + (np.repeat(np.arange(len(cs)), 4) * 37 % 61 - 30), 0, 255); out[k] = m
        cover_, full = a[..., 3].copy(), a
        # bleed colour, normal and arh out from each card; the cut-out is then set so that each plant covers as much of the view as its near version does
        ok = full[..., 3] > .2; i = nd.distance_transform_edt(~ok, return_distances=False, return_indices=True); filled = full[tuple(i)]; filled[..., 3] = cover_; s.at = at; s.raw = filled
        for k, cs, src, skin in s.jobs:
            grown = 1.
            for _ in range(5):                                                                          # leaves photographed at a slant cover less than they did: where the cut-out alone can't make up for it, the cards grow a little
                cut = s.match(out[k], src, skin, filled[..., 3]); have = s.last[k][1]
                if have > .97 or grown > 1.3: break
                f = min(1.15, (1 / have) ** .5); grown *= f; p = out[k].pos.reshape(-1, 4, 3); c = p.mean(1, keepdims=True); out[k].pos = (c + (p - c) * f).reshape(-1, 3).astype(np.float32)
            s.last[k] += (round(float(grown), 2),)
            for i in range(len(cs)): x, y, w, h = at[k, i]; v = filled[y:y + h, x:x + w, 3]; filled[y:y + h, x:x + w, 3] = np.clip(.5 + (v - cut) * 1.6, 0, 1) * (v > .02)
        s.cuts = {k: s.last[k] for k, *_ in s.jobs}; return out, pack(s.name, filled[..., :3], filled[..., 3], filled[..., 4:7] * .5 + .5, filled[..., 7:10], S)

    def match(s, m, src, skin, alpha):
        """The threshold at which the cards hide as much sky as the plant itself, averaged over views from all round."""
        if not hasattr(s, 'last'): s.last = {}
        s.key = next(k for k, _, q, _ in s.jobs if q is src); c = (src.lo() + src.hi()) / 2; R = np.linalg.norm(src.hi() - src.lo()) / 2 * 1.02; views = sphere(14); n = 200
        class Q: cut = True; diff = np.zeros((s.size, 1))
        Q.alpha = np.r_[(np.clip(alpha, 0, 1) * 255).astype(np.uint8).ravel(), np.zeros(s.size * s.size // 2, np.uint8)]      # only the full-size picture is looked at
        want = np.array([(cover(Mesh(src.pos - c, src.nor, src.uv, src.idx), skin, frame(d), (-R, -R), (R, R), n, n)[1] >= 0).mean() for d in views]); mm = Mesh(m.pos - c, m.nor, m.uv, m.idx); big = 700
        def have(t): return np.array([(cover(mm, Q, frame(d), (-R, -R), (R, R), big, big, max(1, int(t * 255)))[1] >= 0).mean() for d in views])
        lo, hi = .10, .75
        for _ in range(7):
            t = (lo + hi) / 2
            if have(t).mean() > want.mean(): lo = t
            else: hi = t
        h = have(t); s.last[s.key] = (round(float(t), 2), round(float(h.mean() / want.mean()), 3), round(float(np.abs(h - want).mean() / want.mean()), 2)); return t
