"""MPFB2 の CC0 データ（base.obj / targets / rig / weights）を読む自作ローダ。
座標は元データのまま Y上・+Z前。単位は dm → m に変換して返す。"""
import gzip, json, os
from functools import lru_cache
import numpy as np

DATA = os.environ.get('MPFB_DATA', '/home/user/makehumancommunity/mpfb2/src/mpfb/data')


@lru_cache(None)
def base():
    v, vt, faces, fuv, grp = [], [], [], [], []
    names, cur = [], None
    for l in open(DATA + '/3dobjs/base.obj'):
        if l.startswith('v '):
            v.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('vt '):
            vt.append([float(x) for x in l.split()[1:3]])
        elif l.startswith('g '):
            n = l.split()[1]
            if n not in names: names.append(n)
            cur = names.index(n)
        elif l.startswith('f '):
            a, b = [], []
            for t in l.split()[1:]:
                p = t.split('/')
                a.append(int(p[0]) - 1); b.append(int(p[1]) - 1 if len(p) > 1 and p[1] else 0)
            if len(a) == 3: a.append(a[2]); b.append(b[2])
            faces.append(a); fuv.append(b); grp.append(cur)
    return dict(v=np.array(v), vt=np.array(vt), f=np.array(faces), fuv=np.array(fuv), g=np.array(grp), names=names)


@lru_cache(None)
def target(path):
    idx, d = [], []
    with gzip.open(f'{DATA}/targets/{path}.target.gz', 'rt') as fh:
        for l in fh:
            if l[0] == '#' or not l.strip(): continue
            p = l.split(); idx.append(int(p[0])); d.append([float(x) for x in p[1:4]])
    return np.array(idx, int), np.array(d).reshape(-1, 3)


def _lerp3(x, lo, mid, hi):
    return {lo: max(0, 1 - 2 * x), mid: 1 - abs(2 * x - 1), hi: max(0, 2 * x - 1)}


def macro(gender=0.0, age=0.5, muscle=.5, weight=.5, height=.5, race=None, cup=.5, firm=.5, prop=.5):
    """gender 0=女 1=男。age 0.5=25歳 1=90歳。重み付きターゲットの一覧を返す"""
    race = race or {'asian': 1.0}
    G = {'female': 1 - gender, 'male': gender}
    A = {'young': 1 - (age - .5) * 2, 'old': (age - .5) * 2}
    M = _lerp3(muscle, 'minmuscle', 'averagemuscle', 'maxmuscle')
    W = _lerp3(weight, 'minweight', 'averageweight', 'maxweight')
    out = []
    H = {'minheight': max(0, 1 - 2 * height), 'maxheight': max(0, 2 * height - 1)}
    C = _lerp3(cup, 'mincup', 'averagecup', 'maxcup'); F = _lerp3(firm, 'minfirmness', 'averagefirmness', 'maxfirmness')
    for g, wg in G.items():
        for a, wa in A.items():
            if wg * wa <= 0: continue
            for r, wr in race.items(): out.append((f'macrodetails/{r}-{g}-{a}', wg * wa * wr))
            for m, wm in M.items():
                for w, ww in W.items():
                    k = wg * wa * wm * ww
                    if k <= 1e-4: continue
                    out.append((f'macrodetails/universal-{g}-{a}-{m}-{w}', k))
                    for h, wh in H.items():
                        if wh > 0: out.append((f'macrodetails/height/{g}-{a}-{m}-{w}-{h}', k * wh))
                    if g == 'female':
                        for c, wc in C.items():
                            for f, wf in F.items():
                                if wc * wf > 1e-4 and not (c == 'averagecup' and f == 'averagefirmness'):
                                    out.append((f'breast/{g}-{a}-{m}-{w}-{c}-{f}', k * wc * wf))
    return out


def morph(targets, verts=None):
    v = (base()['v'] if verts is None else verts).copy()
    for path, w in targets:
        if '{lr}' in path:
            morph_in(v, path.replace('{lr}', 'l'), w); morph_in(v, path.replace('{lr}', 'r'), w)
        elif '{side}' in path:
            morph_in(v, path.replace('{side}', 'left'), w); morph_in(v, path.replace('{side}', 'right'), w)
        else: morph_in(v, path, w)
    return v


def morph_in(v, path, w):
    if os.path.exists(f'{DATA}/targets/{path}.target.gz'):
        i, d = target(path); v[i] += d * w
    else: print('missing target', path)


@lru_cache(None)
def rig():
    d = json.load(open(DATA + '/rigs/standard/rig.game_engine.json'))
    order = []
    def add(n):
        if n in order: return
        if d[n]['parent']: add(d[n]['parent'])
        order.append(n)
    for n in d: add(n)
    return d, order


def joints(v):
    """骨名 -> (head, tail)"""
    b = base(); d, order = rig(); out = {}
    def loc(s):
        if s['strategy'] == 'CUBE':
            f = b['f'][b['g'] == b['names'].index(s['cube_name'])]
            return v[np.unique(f)].mean(0)
        if s['strategy'] == 'MEAN': return v[s['vertex_indices']].mean(0)
        if s['strategy'] == 'VERTEX': return v[s['vertex_index']].copy()
        raise ValueError(s['strategy'])
    for n in order: out[n] = (loc(d[n]['head']), loc(d[n]['tail']))
    return out


@lru_cache(None)
def weights():
    """(頂点数, 骨数) の密行列"""
    w = json.load(open(DATA + '/rigs/standard/weights.game_engine.json'))['weights']
    _, order = rig(); W = np.zeros((len(base()['v']), len(order)))
    for n, l in w.items():
        for i, x in l: W[i, order.index(n)] = x
    s = W.sum(1, keepdims=True); s[s == 0] = 1
    return W / s


@lru_cache(None)
def region(name):
    """uv_layers を顔の領域マスク（面番号の集合）として使う"""
    d = json.load(gzip.open(f'{DATA}/uv_layers/{name}.json.gz')); return np.array(sorted(int(k) for k in d))
