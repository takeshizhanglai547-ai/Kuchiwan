"""python build.py <id,...|all> [--res n] [--noprev]: 服・手・靴(LOD0〜2)と頭・髪を組み立てて
TMP/web/<id>.glb（ゲーム用・頭と髪が別の絵）と TMP/raw/<id>.glb（UE用・1枚の絵）を書き、確認画像を TMP/prev/<id>.png に出す。
TMP は環境変数 CHAR_TMP。続けて node pack.mjs <TMP>/web <assets/chars> <npm> で配信用に縮める。"""
import json, os, sys, time, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import core, geo, mh, specs, headpack, layers, paint as PT
from human import BONES, Human
from prev import render, sheet, tri
from PIL import Image
OUT = geo.TMP

def thin(q, k):
    """毛束を一様に間引く（k=残す割合）。残りは少し太く見えるよう法線はそのまま"""
    n = len(q['v']); _, l = geo.components(n, np.c_[q['t'], q['t'][:, 2:]]); c = l.max() + 1; keep = np.random.default_rng(5).random(c)[l[q['t'][:, 0]]] < k; t = q['t'][keep]; u, i = np.unique(t, return_inverse=True); return {a: (i.reshape(-1, 3) if a == 't' else b[u] if isinstance(b, np.ndarray) and len(b) == n else b) for a, b in q.items()}
def fit(near, ps, hd, cap):
    """契約 §11.1 の三角形数に収める: 近景=服+頭+髪 cap、LOD1 6k、LOD2 1.2k"""
    L = {id(p): list(core.lods(p)) + [0, 0] for p in ps}; body = sum(L[id(p)][0] for p in near); he = sum(min(p.lod[0], len(p.t)) for p in hd['head']); ha = sum(len(q['t']) for q in hd['hair']); room = cap * .985 - body
    if he + ha > room:
        k = max(.55, min(1, (room - he * .88) / max(ha, 1))); print('FIT body %d head %d hair %d room %d hair x%.2f' % (body, he, ha, room, k), flush=True); hd['hair'] = [thin(q, k) for q in hd['hair']]; ha = sum(len(q['t']) for q in hd['hair']); z = min(1, (room - ha) / he)
        for p in hd['head']: p.lod = (int(min(p.lod[0], len(p.t)) * z),) + tuple(p.lod[1:])
    z = [min(1, m / max(1, sum(L[id(p)][i + 1] for p in ps))) for i, m in enumerate((5700, 1120))]
    for p in ps:
        if not p.lod0only: l = L[id(p)]; p.lod = (l[0], int(l[1] * z[0]), int(l[2] * z[1]))
    # 余りは布と頭へ回す（中景は上限 6k、遠景は 1.2k まで使い切る）
    for i, m in ((1, 5600), (2, 1050)):
        for _ in range(4):
            q = [p for p in ps if not p.lod0only and p.lod[i] > 0]; tot = sum(p.lod[i] for p in q); up = [p for p in q if p.lod[i] < (p.lod[i - 1] if i > 1 else max(p.lod[0], 1)) * (.62 if not getattr(p, 'far', False) else 2.4 if i == 1 else .6)]; s = sum(p.lod[i] for p in up)
            if not up or m - tot < 20: break
            f = 1 + (m - tot) / s
            for p in up: v = list(p.lod); v[i] = int(min(v[i] * f, max(v[i], (v[i - 1] if i > 1 else v[0]) * (.64 if not getattr(p, 'far', False) else 2.5 if i == 1 else .62)))); p.lod = tuple(v)

def build(name, res=None, prev=True, save=True, fast=False, geom=False):
    t0 = time.time(); [os.makedirs(OUT + '/' + k, exist_ok=True) for k in ('raw', 'web', 'prev')]; d = specs.ALL[name](); H, S = d['H'], d['S']; hero = d.get('hero', False); res = res or ((2048 if hero else 1024) // (2 if fast else 1)); hd = headpack.take(d); ps = d['parts']   # 頭と髪は別の絵へ
    # 服に隠れる肌と布の裏側を消し、縁を少し沈める
    for p in ps + hd['head']:
        if p.name in ('head', 'farhead'): p.cull = lambda p: p.at['Pb'][:, 1] < 5.8; p.sink = .004
        if p.name in ('head', 'farhead') and name == 'riot': p.hide = p.at['Pb'][:, 1] < 5.55   # 高い襟の下は見えない
    far = [p for p in ps if getattr(p, 'far', False)]; near = [p for p in ps if not getattr(p, 'far', False)]; core.cull(near + hd['head']); core.cull(near + far, only=far)
    sh = [p for p in ps if p.name in ('shoes', 'boots')]; dy = -min(p.hV[p.ht].min(axis=(0, 1))[1] for p in sh) if sh else 0   # 靴底を y=0 へ
    headpack.shift(hd, dy)
    for p in ps: p.V = p.V + [0, dy, 0]; p.hV = p.hV + [0, dy, 0]
    for b in BONES:
        if b != 'Root': H.J[b] = H.J[b] + np.array([0, dy, 0])
    if d.get('lens'): d['lens'] = (d['lens'][0] + np.array([0, dy, 0]), d['lens'][1])
    layers.settle(near, H, d.get('stoop', 0)); layers.undercollar(near); layers.underskin(near, hd['head'] + far)
    if geom: src = layers.geosrc(near, H, d.get('stoop', 0)); r = layers.measure(name, ('walk', 'walk_old', 'walk_old2', 'trot_old', 'run', 'sprint'), 12, src); print(name, 'GEO %.0fs' % (time.time() - t0), ' | '.join(f'{k} {a:.1f}cm2 {e:.0f}mm {c}@{f}' for k, (a, e, c, f) in r.items() if a > .05), flush=True); layers.shot(src, OUT + f'/g/geo_{name}.png'); return
    fit(near, ps, hd, 40000 if hero else 25000); core.lodgen(ps); core.layout(ps, res); vs = [{**(dict() if hero else dict(browb=.8, brown=.4)), **S, **v} for v in d['variants']]; t1 = time.time()
    o = core.bake(ps, res, vs, ss=2); lods = [core.mesh(near, 0, []), core.mesh(ps, 1, []), core.mesh(ps, 2, [])]; print(name, 'sole dy %.3f' % dy, 'tris', [len(m['t']) for m in lods], 'cloth %.0fs bake %.0fs' % (t1 - t0, time.time() - t1), {p.name: len(p.lt[0]) for p in near}, flush=True)
    if save:
        J = H.J; ex = dict(id=name, height=H.height, variants=len(vs), stoop=d.get('stoop', 0), leg=float(J['thigh_l'][1] - J['foot_l'][1]), thigh=float(J['thigh_l'][1]), pelvis=float(J['pelvis'][1]), hero=hero, pn=[p.name for p in near]); headpack.write(name, d, H, hd, o, lods, ex, OUT, **(dict(headres=512, headss=1) if fast else {}))
    if prev: preview(name, H, o, lods)
    print(name, 'done %.0fs' % (time.time() - t0), flush=True); return d, o, lods, hd

def preview(name, H, o, lods):
    """服だけの確認画像（頭と髪はゲーム側の質感で見る）"""
    h = H.height; P = lambda m, c: [dict(v=m['v'], t=m['t'], uv=m['uv'], n=m['n'], tex=c, nrm=o['nrm'], orm=o['orm'])]; ims = [render(P(lods[1 if i else 0], c), (1.1 * (i % 2), .95, 3.6), (0, h * .47, 0), 25, 460, 680) for i, c in enumerate(o['col'])]
    ims += [render(P(lods[0], o['col'][0]), (-2.1, 1.1, -3.1), (0, h * .47, 0), 25, 460, 680), render(P(lods[2], o['col'][0]), (0, .95, 3.9), (0, h * .47, 0), 25, 460, 680)]; sheet(ims, len(ims), OUT + f'/prev/{name}.png'); im = Image.new('RGB', (1400, 700)); im.paste(Image.fromarray(o['col'][0][..., :3]).resize((700, 700)), (0, 0)); im.paste(Image.fromarray(o['nrm']).resize((700, 700)), (700, 0)); im.save(OUT + f'/prev/{name}_t.png')

if __name__ == '__main__':
    a = sys.argv[1:]; res = int(a[a.index('--res') + 1]) if '--res' in a else None
    for n in (list(specs.ALL) if a[0] == 'all' else a[0].split(',')):
        try: build(n, res, '--noprev' not in a, fast='--fast' in a, geom='--geom' in a)
        except Exception as e:
            import traceback; traceback.print_exc(); print('FAILED', n)
