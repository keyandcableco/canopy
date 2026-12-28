#!/usr/bin/python3
"""Download the free scans this game is built from: Poly Haven (polyhaven.com), all CC0. Into scans/ (not in git).
Checks each file against the size and md5 Poly Haven publishes. Safe to run again: what is already there and right is skipped."""
import concurrent.futures as cf, hashlib, json, os, subprocess
ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'scans')
MODELS = 'fern_02 anthurium_botany_01 calathea_orbifolia_01 pachira_aquatica_01 periwinkle_plant shrub_02 shrub_03 shrub_04 shrub_sorrel_01 weed_plant_02 root_cluster_01 root_cluster_02 single_root dead_tree_trunk dead_tree_trunk_02 rock_moss_set_01 rock_moss_set_02 boulder_01 moss_01 dry_branches_medium_01 fir_sapling pine_sapling_small'.split()
SURFACES = 'bark_brown_02 japanese_camphor_bark bark_willow_02 forest_leaves_02 forest_ground_04 brown_mud_leaves_01 rock_face_03 mossy_rock snow_02 large_sandstone_blocks_01 concrete_layers_02'.split()
SKIES = ['mossy_forest']
RES = '2k'
ALPHA = {'Alpha': 1, 'leaves_alpha': 1, 'opacity': 1, 'twigs_alpha': 1, 'twig_alpha': 1}          # (the last two: the needles of the conifer saplings)


def curl(url, out=None):
    assert url.startswith(('https://api.polyhaven.com/', 'https://dl.polyhaven.org/')), url
    r = subprocess.run(['curl', '-sSf', '--retry', '3', '-A', 'Mozilla/5.0', url] + (['-o', out] if out else []), capture_output=True, check=True)
    return r.stdout


def jobs():
    for a in MODELS + SURFACES + SKIES:
        d = json.loads(curl('https://api.polyhaven.com/files/' + a)); base = os.path.join(ROOT, a)
        if a in MODELS:
            g = d['gltf'][RES]['gltf']; yield g, os.path.join(base, a + '.gltf')
            for rel, f in g['include'].items(): yield f, os.path.join(base, rel)
            for k, n in ALPHA.items():                       # the glTF's jpgs carry no cut-out: the leaf's outline is its own picture
                if k in d: yield d[k][RES]['png'], os.path.join(base, 'textures', 'alpha.png')
        elif a in SURFACES:
            for k, n in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('arm', 'arm'), ('Displacement', 'disp')): yield d[k][RES]['jpg'], os.path.join(base, n + '.jpg')
        else: yield d['hdri'][RES]['hdr'], os.path.join(base, a + '.hdr')


def get(j):
    f, out = j; out = os.path.normpath(out); assert out.startswith(ROOT + os.sep), out
    ok = lambda: os.path.exists(out) and os.path.getsize(out) == f['size'] and hashlib.md5(open(out, 'rb').read()).hexdigest() == f['md5']
    if not ok():
        os.makedirs(os.path.dirname(out), exist_ok=True); curl(f['url'], out)
        if not ok(): return f'BAD {out}'
    return f['size']


with cf.ThreadPoolExecutor(6) as ex: r = list(ex.map(get, jobs()))
bad = [x for x in r if isinstance(x, str)]; print(len(r), 'files', round(sum(x for x in r if not isinstance(x, str)) / 1e6, 1), 'MB', bad or 'all check out')
