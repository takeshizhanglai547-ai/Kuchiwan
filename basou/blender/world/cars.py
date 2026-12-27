"""乗り物(16車種)。 python cars.py [id,id…] → OUT/v/<id>.glb と .json。前=+Z、原点=接地中心、運転席は右ハンドル(=モデルの-X側)。
車体は carkit の陰関数の殻から板を切り出す。carparts=共通部品。車種は cars_*.py に分ける。"""
import sys, time, importlib
from carparts import *
BUILDERS = {}
def B(id, *tags):
    def d(f): BUILDERS[id] = (f, tags); return f
    return d
def main(ids=None, mods=('cars_small', 'cars_kei', 'cars_sedan', 'cars_big', 'cars_farm', 'cars_horse')):
    """1車種ずつ OUT/v/<id>.glb(材質は名前だけ) と .json へ。合体・間引き・絵付けは carpack.mjs"""
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True); sys.modules.setdefault('cars', sys.modules[__name__]); D = os.path.join(OUT, 'v'); os.makedirs(D, exist_ok=True); json.dump(MATS, open(os.path.join(D, '_mats.json'), 'w'))
    for q in mods:
        if os.path.exists(os.path.join(HERE, q + '.py')): importlib.import_module(q)
    R = sys.modules['cars'].BUILDERS
    T0 = time.time(); lim = float(os.environ.get('BASOU_SEC', 0)); done = os.path.join(D, '_done.txt')     # BASOU_SEC: その秒数を超えたら次の車種へ進まず終わる(続きは _done.txt を見て別の回に)
    for id in ids or list(R):
        if lim and time.time() - T0 > lim: break
        if lim and os.path.exists(done) and id in open(done).read().split(): continue
        if lim: open(done, 'a').write(id + ' ')
        f, tags = R[id]; t = time.time(); m = Model(id, tags)
        try: f(m)
        except Exception:
            import traceback; print('!!', id, traceback.format_exc()[-900:], flush=True); continue
        G = Glb(); r = dict(emit(m, G), file='vehicles'); G.save(os.path.join(D, id + '.glb')); json.dump(r, open(os.path.join(D, id + '.json'), 'w')); print(f'   {time.time() - t:.1f}s', r['size'], flush=True)
if __name__ == '__main__':
    sys.modules['cars'] = sys.modules['__main__']; main(sys.argv[1].split(',') if len(sys.argv) > 1 else None)
