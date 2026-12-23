"""乗り物(16車種)。 python cars.py [id,id…] → out/vehicles[_test].glb と .json。前=+Z、原点=接地中心、運転席は右ハンドル(=モデルの-X側)。
車体は carkit の陰関数の殻から板を切り出す。carparts=共通部品。車種は cars_*.py に分ける。"""
import sys, time, importlib
from carparts import *
BUILDERS = {}
def B(id, *tags):
    def d(f): BUILDERS[id] = (f, tags); return f
    return d
ORDER = 'seniorcar seniorcar_mod bicycle scooter keitora keivan sedan patrol sports garbage bus train tractor combine bulldozer horse'.split()
def main(ids=None, out='vehicles', mods=('cars_small', 'cars_kei', 'cars_sedan', 'cars_big', 'cars_farm', 'cars_horse')):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True); sys.modules.setdefault('cars', sys.modules[__name__])
    for q in mods:
        if os.path.exists(os.path.join(HERE, q + '.py')): importlib.import_module(q)
    G = Glb(); info = {}; t0 = time.time(); R = sys.modules['cars'].BUILDERS
    for id in ids or [i for i in ORDER if i in R] + [i for i in R if i not in ORDER]:
        f, tags = R[id]; t = time.time(); m = Model(id, tags); f(m); info[id] = dict(emit(m, G), file=out); print(f'   {time.time() - t:.1f}s', info[id]['size'], flush=True)
    sfx = '_test' if ids else ''; p = os.path.join(OUT, out + sfx); G.save(p + '.glb'); json.dump(info, open(p + '.json', 'w')); print('total', round(time.time() - t0, 1), os.path.getsize(p + '.glb'))
if __name__ == '__main__':
    sys.modules['cars'] = sys.modules['__main__']; main(sys.argv[1].split(',') if len(sys.argv) > 1 else None)
