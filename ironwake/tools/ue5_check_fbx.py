"""tools/ue5_check_fbx.py - re-import the Unreal hand-off FBX files and compare them with what the game ships.

    <python with bpy 4.2, numpy, pillow> tools/ue5_check_fbx.py [--dir assets/ue5 | --dir ue5/assets] [--json out.json] [--write]

--write also writes ue5/data/models.json: size, triangle count and joint positions of every model in UNREAL axes
and centimetres. ue5/import_overhaul.py compares the imported meshes with it.

For every rig / enemy FBX, against the game's own GLB (assets/mech, assets/enemies):
  scale        bounding box in metres, feet on the ground, root scale
  axis         world position of every named node equals the GLB's (glTF x,y,z = Blender x,-z,y)
  nodes        no joint / muzzle / nozzle name of the GLB is missing
  triangles    FBX vs GLB count
  materials    slot names, UV layer on every mesh
  textures     size and channels; the base colour is compared with the map inside the GLB (catches a stale export)
For the arena: kit pieces at their own origin, piece / structure / material lists, and the marker and FX tables
against the table in arena.glb. This proves the FILES; it says nothing about Unreal's importer.
Exit code 1 when a check fails.
"""
import io
import json
import os
import struct
import sys

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
ARGS = sys.argv[1:]


def arg(name, default):
    return ARGS[ARGS.index(name) + 1] if name in ARGS else default


DIR = os.path.join(ROOT, arg('--dir', 'assets/ue5'))
RIGS = {
    'mech_player': 'assets/mech/mech_player.glb', 'mech_boss': 'assets/mech/mech_boss.glb',
    'enemy_heavy': 'assets/enemies/enemy_heavy.glb', 'enemy_mt': 'assets/enemies/enemy_mt.glb',
    'enemy_drone': 'assets/enemies/enemy_drone.glb', 'enemy_relay': 'assets/enemies/enemy_relay.glb',
}
FOLDER = {'mech_player': 'Player', 'mech_boss': 'Rival'}
fails = []


def check(ok, what):
    if not ok:
        fails.append(what)
        print('   FAIL', what)
    return ok


def find(name, folder):
    for p in (os.path.join(DIR, name), os.path.join(DIR, folder, name)):
        if os.path.exists(p):
            return p
    return None


def read_glb(path):
    b = open(path, 'rb').read()
    n = struct.unpack_from('<I', b, 12)[0]
    j = json.loads(b[20:20 + n])
    return j, b[20 + n + 8:]


def glb_world(j):
    """{name: world position in Blender axes (m)} of every named node."""
    out = {}

    def walk(i, M):
        nd = j['nodes'][i]
        if 'matrix' in nd:
            m = nd['matrix']
            L = Matrix([[m[c * 4 + r] for c in range(4)] for r in range(4)])
        else:
            t, q, s = nd.get('translation', [0, 0, 0]), nd.get('rotation', [0, 0, 0, 1]), nd.get('scale', [1, 1, 1])
            L = Matrix.LocRotScale(Vector(t), Quaternion((q[3], q[0], q[1], q[2])), Vector(s))
        W = M @ L
        if nd.get('name'):
            p = W.translation
            out[nd['name']] = Vector((p.x, -p.z, p.y))
        for c in nd.get('children', []):
            walk(c, W)
    for r in j['scenes'][j.get('scene', 0)]['nodes']:
        walk(r, Matrix.Identity(4))
    return out


def unreal_cm(p):
    """Blender metres -> Unreal centimetres."""
    return [round(p[0] * 100, 2), round(-p[1] * 100, 2), round(p[2] * 100, 2)]


def box_cm(lo, hi):
    a, b = unreal_cm(lo), unreal_cm(hi)
    return {'min_cm': [a[0], b[1], a[2]], 'max_cm': [b[0], a[1], b[2]]}


def joints(objs):
    """Every named point of the model. Joints have no rest rotation, so a part mesh (imported with its
    vertices in model space, Unreal's default) hangs under its joint at -pos_cm."""
    out = {}
    for o in objs:
        if o.type != 'EMPTY':
            continue
        p = o.parent
        pos, par = o.matrix_world.translation, p.matrix_world.translation if p else Vector((0, 0, 0))
        e = {'parent': p.name if p else None, 'pos_cm': unreal_cm(pos), 'from_parent_cm': unreal_cm(pos - par),
             'meshes': [c.name for c in o.children if c.type == 'MESH']}
        if o.matrix_world.to_quaternion().angle > 0.01 and not (o.matrix_world.to_quaternion().angle > 6.27):
            d = o.matrix_world.to_3x3() @ Vector((0, -1, 0))      # the game's local +Z
            e['points_to'] = [round(d.x, 4), round(-d.y, 4), round(d.z, 4)]
        out[o.name] = e
    return out


models = {}


def import_fbx(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=path)
    bpy.context.view_layer.update()
    return list(bpy.context.scene.objects)


def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def bounds(objs):
    lo, hi = np.full(3, 1e9), np.full(3, -1e9)
    for o in objs:
        co = np.empty(len(o.data.vertices) * 3, np.float32)
        o.data.vertices.foreach_get('co', co)
        if not len(co):
            continue
        M = np.array(o.matrix_world)
        w = co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
        lo, hi = np.minimum(lo, w.min(0)), np.maximum(hi, w.max(0))
    return lo, hi


def bc_difference(name, j, binc):
    """Mean absolute 8-bit difference between each T_*_BC and the base colour inside the GLB."""
    out = {}
    for mat in j['materials']:
        tex = mat.get('pbrMetallicRoughness', {}).get('baseColorTexture')
        if tex is None or 'decal' in mat['name']:
            continue
        t = j['textures'][tex['index']]
        img = j['images'][t.get('source', t.get('extensions', {}).get('EXT_texture_webp', {}).get('source'))]
        bv = j['bufferViews'][img['bufferView']]
        a = Image.open(io.BytesIO(binc[bv.get('byteOffset', 0):][:bv['byteLength']])).convert('RGB').resize((256, 256), Image.BOX)
        s = '_A' if '_A' in mat['name'] else '_B' if '_B' in mat['name'] else ''
        for ext in ('.png', '.jpg'):
            f = find(f'T_{name}{s}_BC{ext}', FOLDER.get(name, 'Enemies'))
            if f:
                b = Image.open(f).convert('RGB').resize((256, 256), Image.BOX)
                out[s or 'base'] = round(float(np.abs(np.asarray(a, np.float32) - np.asarray(b, np.float32)).mean()), 2)
    return out


def check_rig(name, glb):
    folder = FOLDER.get(name, 'Enemies')
    path = find(f'SM_{name}.fbx', folder)
    if path is None:
        print(f'-- {name}: no FBX in {DIR}')
        return None
    j, binc = read_glb(os.path.join(ROOT, glb))
    gw = glb_world(j)
    objs = import_fbx(path)
    meshes = [o for o in objs if o.type == 'MESH']
    lo, hi = bounds(meshes)
    n = sum(tris(o) for o in meshes)
    mt = [sum(j['accessors'][p['indices']]['count'] // 3 for p in m['primitives']) for m in j['meshes']]
    g = sum(mt[nd['mesh']] for nd in j['nodes'] if 'mesh' in nd)      # mirrored parts share one mesh in the GLB
    pos = {o.name: o.matrix_world.translation for o in objs}
    names = [k for k in gw if not k.endswith('_geo') and not k.startswith('SM_')]
    missing = [k for k in names if k not in pos]
    d = {k: (pos[k] - gw[k]).length for k in names if k in pos}
    worst = max(d, key=d.get) if d else None
    debris = find(f'SM_{name}_Debris.fbx', folder)
    r = {'fbx': os.path.relpath(path, ROOT), 'mb': round(os.path.getsize(path) / 1e6, 2), 'objects': len(objs), 'meshes': len(meshes),
         'tris': n, 'glb_tris': g, 'min_m': [round(float(x), 2) for x in lo], 'max_m': [round(float(x), 2) for x in hi],
         'height_m': round(float(hi[2] - lo[2]), 2), 'nodes_compared': len(d), 'missing_nodes': missing,
         'worst_node_offset_m': [worst, round(d[worst], 4)] if worst else None,
         'materials': sorted({s.material.name for o in meshes for s in o.material_slots if s.material}),
         'no_uv': [o.name for o in meshes if not o.data.uv_layers],
         'root_scale': [round(x, 4) for o in objs if o.parent is None for x in o.scale][:3],
         'bc_diff_vs_glb': bc_difference(name, j, binc)}
    check(not missing, f'{name}: nodes missing in the FBX: {missing[:6]}')
    check(d and d[worst] < 0.02, f'{name}: node {worst} is {d.get(worst, 9):.3f} m away from the GLB')
    models[name] = {'fbx': f'{folder}/SM_{name}.fbx', 'tris': n, **box_cm(lo, hi), 'materials': r['materials'], 'joints': joints(objs)}
    if debris:
        models[name]['debris_fbx'] = f'{folder}/SM_{name}_Debris.fbx'
        wreck = [o for o in import_fbx(debris) if o.type == 'MESH']
        r['debris'] = {'meshes': len(wreck), 'tris': sum(map(tris, wreck)), 'names': sorted(o.name for o in wreck)}
        n += r['debris']['tris']
        check(all(w.startswith('debris_') for w in r['debris']['names']), f'{name}: body parts in the debris file')
    check(abs(n - g) <= 0.01 * g, f'{name}: {n} triangles in the FBX (with debris), {g} in the GLB')
    check(not r['no_uv'], f'{name}: meshes without UVs {r["no_uv"][:4]}')
    check(all(v < 6 for v in r['bc_diff_vs_glb'].values()) and r['bc_diff_vs_glb'], f'{name}: base colour differs from the GLB (stale export?) {r["bc_diff_vs_glb"]}')
    tex = {}
    td = os.path.dirname(path)
    for f in sorted(os.listdir(td)):
        if f.startswith(f'T_{name}_') and f.endswith(('.png', '.jpg')):
            im = Image.open(os.path.join(td, f))
            tex[f] = [im.size[0], im.size[1], im.mode]
    check({'BC', 'N', 'ORM', 'E'} <= {os.path.splitext(f)[0].split('_')[-1] for f in tex}, f'{name}: a texture map is missing')
    r['textures'] = tex
    print(f'-- {name}: {json.dumps(r)}')
    return r


def check_arena():
    d = os.path.dirname(find('arena_layout.json', 'arena') or find('arena_layout.json', 'Arena') or '')
    if not d:
        print('-- arena: no export')
        return None
    L = json.load(open(os.path.join(d, 'arena_layout.json')))
    r = {}
    objs = [o for o in import_fbx(os.path.join(d, L['kit_fbx'])) if o.type == 'MESH']
    got = {o.name: o for o in objs}
    off = [o.name for o in objs if o.matrix_world.translation.length > 1e-3]
    bad = [p for p, v in L['pieces'].items() if v['mesh'] not in got or tris(got[v['mesh']]) != v['tris']]
    r['kit'] = {'meshes': len(objs), 'tris': sum(map(tris, objs)), 'missing_or_changed': bad, 'not_at_origin': off,
                'vertex_colours': sum(bool(o.data.color_attributes) for o in objs), 'without_uv': sum(not o.data.uv_layers for o in objs)}
    check(not bad and not off and len(objs) == len(L['pieces']), f'arena kit: {bad[:4]} {off[:4]}')
    models['arena_kit'] = {v['mesh']: {'tris': v['tris'], **box_cm(*bounds([got[v['mesh']]]))} for v in L['pieces'].values()}
    # rebuild the level the way the import script does and measure it (Unreal axes, cm)
    corners = {}
    for p, v in L['pieces'].items():
        c = np.array(got[v['mesh']].bound_box) @ np.array(got[v['mesh']].matrix_world)[:3, :3].T
        corners[p] = c * [100, -100, 100]
    lo, hi = np.full(3, 1e12), np.full(3, -1e12)
    for i in L['instances']:
        q = i['quat']
        R = np.array(Quaternion((q[3], q[0], q[1], q[2])).to_matrix())
        w = (corners[i['piece']] * i['scale']) @ R.T + i['loc']
        lo, hi = np.minimum(lo, w.min(0)), np.maximum(hi, w.max(0))
    r['kit_level_bounds_m'] = [[round(float(x) / 100, 1) for x in lo], [round(float(x) / 100, 1) for x in hi]]
    objs = [o for o in import_fbx(os.path.join(d, L['unique_fbx'])) if o.type == 'MESH']
    got = {o.name: o for o in objs}
    bad = [u for u, v in L['uniques'].items() if u not in got or tris(got[u]) != v['tris']]
    r['uniques'] = {'meshes': len(objs), 'tris': sum(map(tris, objs)), 'missing_or_changed': bad}
    check(not bad and len(objs) == len(L['uniques']), f'arena structures: {bad[:4]}')
    models['arena_structures'] = {u: {'tris': v['tris'], **box_cm(*bounds([got[u]]))} for u, v in L['uniques'].items() if u in got}
    # the marker table inside the shipped GLB
    j, _ = read_glb(os.path.join(ROOT, 'assets/arena/arena.glb'))
    T = j['scenes'][0]['extras']['iw']
    mark = {m['name']: m['loc'] for m in L['markers']}
    fx = {m['name']: m['loc'] for m in L['fx']}

    def worst(table, mine):
        gone, e = [], 0.0
        for row in table:
            if row[0] not in mine:
                gone.append(row[0])
                continue
            x, y, z = row[1:4]
            e = max(e, float(np.abs(np.array(mine[row[0]]) / 100 - [x, z, y]).max()))
        return gone, round(e, 4)
    r['markers'] = {'layout': len(mark), 'glb': len(T['mark']), 'missing, worst offset m': worst(T['mark'], mark)}
    r['fx'] = {'layout': len(fx), 'glb': len(T['fx']), 'missing, worst offset m': worst(T['fx'], fx)}
    r['colliders'] = {'layout': len(L['colliders']), 'glb': len(T['col'])}
    r['fx_kinds'] = {k: sum(f.startswith('FX_' + k) for f in fx) for k in ('pour', 'melt', 'glare', 'light', 'smoke', 'shore')}
    for k in ('markers', 'fx'):
        g, e = r[k]['missing, worst offset m']
        check(not g and e < 0.02 and r[k]['layout'] == r[k]['glb'], f'arena {k}: missing {g[:4]}, worst offset {e} m')
    check(r['colliders']['layout'] == r['colliders']['glb'], 'arena: collider count differs from the GLB')
    print('-- arena:', json.dumps(r))
    return r


def main():
    out = {n: check_rig(n, g) for n, g in RIGS.items()}
    out['arena'] = check_arena()
    if '--json' in ARGS:
        json.dump(out, open(arg('--json', ''), 'w'), indent=1)
    if '--write' in ARGS and not fails:
        note = ('Made by tools/ue5_check_fbx.py --write from the packaged FBX files. Unreal axes, centimetres, model origin on the ground. '
                'The models face +Y. joints: pos_cm = position in the model, from_parent_cm = relative to the parent joint; joints have no rest '
                'rotation; a part mesh hangs under its joint at minus pos_cm. points_to = direction of a tilted muzzle (missing: +Y); a nozzle flame goes the OPPOSITE way.')
        with open(os.path.join(ROOT, 'ue5', 'data', 'models.json'), 'w') as f:
            json.dump({'_note': note, **models}, f, indent=None, separators=(',', ':'))
            f.write('\n')
    print('UE5 FBX CHECK', 'FAILED: ' + '; '.join(fails) if fails else 'PASSED')
    sys.stdout.flush()
    os._exit(1 if fails else 0)


main()
