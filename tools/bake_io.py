"""Canopy bake: reading the scans (glTF, textures, HDR) and small mesh helpers. Used by bake.py; pure numpy and PIL."""
import glob, hashlib, json, os, pickle
import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCANS, ASSETS = os.path.join(ROOT, 'scans'), os.path.join(ROOT, 'assets')
CT = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


class Mesh:
    """Triangles with a normal, uv and colour per corner-vertex. `leaf`: which leaf or part each vertex belongs to."""
    def __init__(s, pos, nor, uv, idx, col=None, leaf=None):
        n = len(pos)
        s.pos, s.nor, s.uv = np.asarray(pos, np.float32).reshape(-1, 3), np.asarray(nor, np.float32).reshape(-1, 3), np.asarray(uv, np.float32).reshape(-1, 2)
        s.idx = np.asarray(idx, np.int32).reshape(-1, 3)
        s.col = np.full((n, 4), 255, np.uint8) if col is None else np.asarray(col, np.uint8).reshape(-1, 4)
        s.leaf = np.zeros(n, np.int32) if leaf is None else np.asarray(leaf, np.int32)

    @property
    def tris(s): return len(s.idx)

    def copy(s): return Mesh(s.pos.copy(), s.nor.copy(), s.uv.copy(), s.idx.copy(), s.col.copy(), s.leaf.copy())

    def keep(s, tri):
        """Only these triangles (a mask or a list), with the vertices nobody uses taken out."""
        f = s.idx[tri]; used, inv = np.unique(f, return_inverse=True)
        return Mesh(s.pos[used], s.nor[used], s.uv[used], inv.reshape(-1, 3), s.col[used], s.leaf[used])

    def move(s, m=None, t=(0, 0, 0), k=1.0):
        """Turned by the 3x3 m, scaled by k, then moved by t."""
        r = s.copy(); m = np.eye(3) if m is None else np.asarray(m)
        r.pos = (r.pos @ m.T * k + np.asarray(t)).astype(np.float32); r.nor = (r.nor @ m.T).astype(np.float32); return r

    def lo(s): return s.pos.min(0)
    def hi(s): return s.pos.max(0)


def join(ms):
    ms = [m for m in ms if m is not None and m.tris]; o, idx, lf, L = 0, [], [], 0
    for m in ms: idx.append(m.idx + o); o += len(m.pos); lf.append(m.leaf + L); L += int(m.leaf.max()) + 1
    return Mesh(np.concatenate([m.pos for m in ms]), np.concatenate([m.nor for m in ms]), np.concatenate([m.uv for m in ms]), np.concatenate(idx), np.concatenate([m.col for m in ms]), np.concatenate(lf))


def kept(make, *key):
    """make(), or what it gave last time for the same key (its source code included): the leaf pictures take ten seconds each and rarely change."""
    d = os.path.join(os.path.expanduser('~/.cache'), 'canopy-bake'); os.makedirs(d, mode=0o700, exist_ok=True); f = os.path.join(d, hashlib.md5(repr(key).encode()).hexdigest() + '.pkl')
    if os.path.exists(f) and os.stat(f).st_uid == os.getuid(): return pickle.load(open(f, 'rb'))
    r = make(); pickle.dump(r, open(f + '.part', 'wb'), 4); os.replace(f + '.part', f); return r


def unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def quat(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def gltf(name):
    """{node name: Mesh}, each with its own turn and size applied but not its place (the scans set plants out side by side)."""
    f = glob.glob(os.path.join(SCANS, name, '*.gltf'))[0]; g = json.load(open(f)); raw = open(os.path.join(os.path.dirname(f), g['buffers'][0]['uri']), 'rb').read()

    def acc(i):
        a = g['accessors'][i]; b = g['bufferViews'][a['bufferView']]; n, c, t = a['count'], NC[a['type']], np.dtype(CT[a['componentType']]); o = b.get('byteOffset', 0) + a.get('byteOffset', 0); st = b.get('byteStride', 0) or c * t.itemsize
        return np.ndarray((n, c), t, raw, o, (st, t.itemsize)).copy()
    out = {}
    for n in g['nodes']:
        if 'mesh' not in n: continue
        for p in g['meshes'][n['mesh']]['primitives']:
            at = p['attributes']; m = Mesh(acc(at['POSITION']), acc(at['NORMAL']), acc(at['TEXCOORD_0']), acc(p['indices']))
            out[n['name']] = m.move(quat(n.get('rotation', [0, 0, 0, 1])), k=n.get('scale', [1])[0])
    return out


def weld(pos, eps=1e-6):
    """For each vertex the first one standing in the same place (scans split vertices along uv seams)."""
    _, first, inv = np.unique(np.round(pos / eps).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    return first[inv.ravel()]


def fuse(m):
    """One vertex where the scan has several with the same place and uv but split normals: every split edge is one the thinning has to work round."""
    _, first, inv = np.unique(np.round(np.c_[m.pos * 1e5, m.uv * 2e4]).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); n = np.zeros((len(first), 3)); np.add.at(n, inv, m.nor); f = inv[m.idx]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    return Mesh(m.pos[first], np.where(np.linalg.norm(n, axis=1)[:, None] > .2, unit(n), m.nor[first]), m.uv[first], f, m.col[first], m.leaf[first]).keep(slice(None))


def agree(m):
    """Every triangle wound so that its front is the side its normals point to."""
    fn = np.cross(m.pos[m.idx[:, 1]] - m.pos[m.idx[:, 0]], m.pos[m.idx[:, 2]] - m.pos[m.idx[:, 0]]); b = (fn * m.nor[m.idx].mean(1)).sum(1) < 0; m.idx[b] = m.idx[b][:, ::-1]; return m


def parts(m):
    """Connected pieces (joined across uv seams): an id per triangle, and how many."""
    w = weld(m.pos, 1e-5); f = w[m.idx]; n = len(m.pos)
    k, lab = connected_components(coo_matrix((np.ones(len(f) * 2), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), (n, n)), directed=False)
    t = lab[f[:, 0]]; u, inv = np.unique(t, return_inverse=True); return inv, len(u)


def area(m): a, b, c = (m.pos[m.idx[:, k]] for k in range(3)); return np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2


# pictures: float arrays 0..1, h x w x channels
def tex(path, size=None, linear=False):
    im = Image.open(path)
    if im.mode.startswith('I'): q = np.asarray(im).astype(np.float64); im = Image.fromarray((q / max(q.max(), 1) * 255 + .5).astype(np.uint8))
    if size and im.size != (size, size): im = im.resize((size, size), Image.LANCZOS)
    a = np.asarray(im.convert('L') if im.mode == 'L' else im.convert('RGB')).astype(np.float32) / 255
    return to_lin(a) if linear else a


def to_lin(c): return np.where(c <= .04045, c / 12.92, ((np.maximum(c, 0) + .055) / 1.055) ** 2.4).astype(np.float32)
def to_srgb(c): c = np.clip(c, 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055).astype(np.float32)


def scan(name, sort, part=''):
    """The path of one of a model's textures: sort is diff, nor_gl, arm, rough or alpha."""
    if sort == 'alpha': return os.path.join(SCANS, name, 'textures', 'alpha.png')
    return [f for f in sorted(glob.glob(os.path.join(SCANS, name, 'textures', f'*{sort}_2k.jpg'))) if part in f][0]


def hdr(path):
    """A Radiance .hdr (new run-length rows) as linear floats."""
    b = open(path, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i); d = b[i:j].split(); h, w = int(d[1]), int(d[3]); p = j + 1; d = np.frombuffer(b, np.uint8); out = np.zeros((h, 4, w), np.uint8)
    for y in range(h):
        assert d[p] == 2 and d[p + 1] == 2 and (int(d[p + 2]) << 8 | int(d[p + 3])) == w, 'old hdr rows'; p += 4
        for c in range(4):
            x = 0; row = out[y, c]
            while x < w:
                n = int(d[p]); p += 1
                if n > 128: n -= 128; row[x:x + n] = d[p]; p += 1
                else: row[x:x + n] = d[p:p + n]; p += n
                x += n
    e = np.ldexp(1.0, out[:, 3].astype(int) - 136); return (np.where(out[:, 3] > 0, e, 0)[:, None] * out[:, :3]).transpose(0, 2, 1).astype(np.float32)
