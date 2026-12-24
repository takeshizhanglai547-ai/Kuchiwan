"""python gen.py <group> [id,id…] : モデル生成→ 無圧縮GLB(OUT/<group>.glb) と out/<group>.json"""
import sys, time, json
from kit import *
def builders(group):
    import importlib; out = {}
    for mod in {'buildings': ['houses', 'public', 'ume', 'harbor'], 'vehicles': ['cars'], 'props': ['props'], 'nature': ['nature']}[group]:
        try: M = importlib.import_module(mod)
        except ModuleNotFoundError as e:
            if e.name != mod: raise
            continue
        out.update(M.BUILDERS)
    return out
# 村に多数置かれる小物の自動LOD1(目標三角形数)
AUTO = dict(planter=90, kakashi=130, bonsai=110, laundry=120, lpgas=70, lantern=90, jizo=110, haystack=70, bucket=50, curve_mirror=80, drum=60, post=90, tire=70, melon_box=60, crate=60, bench=60, cone=44, taiko=70, saisen=70, mujin=70, bamboo_pole=50, chochin=50, fence=40, crossing=150, guardrail=40)
if __name__ == '__main__':
    g = sys.argv[1]; ids = sys.argv[2].split(',') if len(sys.argv) > 2 else None; reset(); BS = builders(g); info = {}; t0 = time.time()
    if g == 'nature': import nature; info = nature.build([i for i in BS if not ids or i in ids], bpy.context.scene.collection); BS = {}   # 独自の頂点配列で組む
    coll = bpy.context.scene.collection
    if g == 'buildings':     # 建物は1棟ずつ OUT/b/<id>.glb(画像なし)へ。合体と画像付けは pack.mjs
        os.makedirs(os.path.join(OUT, 'b'), exist_ok=True); n = int(os.environ.get('SHARD_N', 1)); k = int(os.environ.get('SHARD', 0)); al = sorted(ids or BS)
        for i, id in enumerate(al):
            if i % n != k: continue
            f, tags = BS[id]; t = time.time(); reset(); coll = bpy.context.scene.collection; m = Model(id, tags); m.lod1(); f(m); r = emit(m, coll); r['file'] = g; print(f"{id:14s} tris {r['tris']:6d} lod {r['lod1']:5d} cols {r['cols']:3d} size {r['size']} {time.time() - t:.1f}s", flush=True)
            export(os.path.join(OUT, 'b', id + '.glb'), images=False); json.dump(r, open(os.path.join(OUT, 'b', id + '.json'), 'w'))
        sys.exit()
    for id, (f, tags) in BS.items():
        if ids and id not in ids: continue
        t = time.time(); m = Model(id, tags); m.lod1(); f(m)
        if m.lod and not m.lod.faces: m.lod = None
        if g == 'props': m.autolod = AUTO.get(id, 0)
        r = emit(m, coll); r['file'] = g; info[id] = r; print(f"{id:14s} tris {r['tris']:6d} lod {r['lod1']:5d} cols {r['cols']:3d} size {r['size']} {time.time() - t:.1f}s", flush=True)
    sfx = '_test' if ids else ''
    export(os.path.join(OUT, g + sfx + '.glb')); json.dump(info, open(os.path.join(OUT, g + sfx + '.json'), 'w')); print('total', round(time.time() - t0, 1), 's', os.path.getsize(os.path.join(OUT, g + sfx + '.glb')))
