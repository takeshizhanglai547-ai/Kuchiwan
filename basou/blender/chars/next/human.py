"""人体: マクロ/ディテールの合成 → 身長合わせ → 共通レスト姿勢へ再ポーズ。部位の切り出しと表情モーフ。"""
import numpy as np
from functools import lru_cache
from PIL import Image
import mh, geo

BONES = mh.rig()[1]; PAR = [BONES.index(mh.rig()[0][b]['parent']) if mh.rig()[0][b]['parent'] else -1 for b in BONES]
BI = {b: i for i, b in enumerate(BONES)}
ALIGN = {}   # 子の頭へ向ける骨
for s in 'lr':
    ALIGN.update({f'upperarm_{s}': f'lowerarm_{s}', f'lowerarm_{s}': f'hand_{s}', f'thigh_{s}': f'calf_{s}', f'calf_{s}': f'foot_{s}'})
    for f in ('index', 'middle', 'ring', 'pinky', 'thumb'): ALIGN[f'{f}_01_{s}'] = f'{f}_02_{s}'; ALIGN[f'{f}_02_{s}'] = f'{f}_03_{s}'

def rot_between(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); c = a @ b; w = np.cross(a, b); K = np.array([[0, -w[2], w[1]], [w[2], 0, -w[0]], [-w[1], w[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)

@lru_cache(None)
def canon():
    v = mh.morph(mh.macro(.5, .6, .5, .5, .5)) / 10; j = mh.joints(v); D = {}
    for b, c in ALIGN.items(): D[b] = j[c][0] - j[b][0]
    for b in list(D):   # 左右対称化
        if b.endswith('_l'): m = D[b[:-1] + 'r'] * [-1, 1, 1]; a = D[b] / np.linalg.norm(D[b]) + m / np.linalg.norm(m); D[b] = a; D[b[:-1] + 'r'] = a * [-1, 1, 1]
    return D

EXPR = {
    'smile': [('mouth-corner-puller', 1.0), ('eye-{side}-slit', .45), ('mouth-upward-retraction', .15)],
    'angry': [('eyebrows-{side}-down', 1.0), ('nose-compression', .7), ('mouth-depression-retraction', .55), ('eye-{side}-slit', .3)],
    'surprise': [('eyebrows-{side}-up', 1.0), ('eyebrows-{side}-inner-up', .6), ('eye-{side}-opened-up', 1.0), ('mouth-open', .55)],
    'jaw': [('mouth-open', .75)],
    'blink': [('eye-{side}-closure', 1.0)],
}
TX = mh.DATA + '/textures/mpfb_%s.jpg'

@lru_cache(None)
def masktex(n): return np.asarray(Image.open(TX % n).convert('L').resize((1024, 1024), Image.LANCZOS), float) / 255

@lru_cache(None)
def body_islands():
    b = mh.base(); m = b['g'] == 0; f, u = b['f'][m], b['fuv'][m]; nc, lab = geo.components(len(b['vt']), u); fl = lab[u[:, 0]]; c = b['vt'][u].mean(1); res = {}
    pts = dict(head=(.84, .48), mouth=(.84, .075), torso=(.38, .5), handR=(.45, .1), handL=(.65, .1), footR=(.1, .07), footL=(.28, .07))
    for k, p in pts.items(): res[k] = np.where(fl == fl[np.argmin(((c - p) ** 2).sum(1))])[0]
    return f, u, res

class Human:
    def __init__(s, macro, targets=(), height=1.6, lift=0.0):
        s.b = mh.base(); s.Pb = s.b['v']; T = list(mh.macro(**macro)) + list(targets); v = mh.morph(T); y0 = v[:13380, 1].min(); v = v - [0, y0, 0]; s.k = height / v[:13380, 1].max(); v = v * s.k
        s.W = mh.weights(); J = mh.joints(v); H = {b: J[b][0] for b in BONES}; tails = {b: J[b][1] for b in BONES}; D = canon()
        G = {b: np.eye(3) for b in BONES}; N = {}
        for i, b in enumerate(BONES):
            p = BONES[PAR[i]] if PAR[i] >= 0 else None
            if b in ALIGN: G[b] = rot_between(H[ALIGN[b]] - H[b], D[b])
            elif p and b.split('_')[0] in ('hand', 'index', 'middle', 'ring', 'pinky', 'thumb') or (p and b.startswith(('index', 'middle', 'ring', 'pinky', 'thumb'))): G[b] = G[p]
            if b.startswith('hand'): G[b] = np.eye(3)
            N[b] = H[b] if p is None else N[p] + G[p] @ (H[b] - H[p])
        out = np.zeros_like(v)
        for i, b in enumerate(BONES): out += s.W[:, i:i + 1] * ((v - H[b]) @ G[b].T + N[b])
        out[s.W.sum(1) == 0] = v[s.W.sum(1) == 0]
        dy = out[:13380, 1].min() - lift; out[:, 1] -= dy; s.V = out; s.J = {b: N[b] - [0, dy, 0] for b in BONES}; s.J['Root'] = np.zeros(3); s.tail = {b: s.J[b] + G[b] @ (tails[b] - H[b]) for b in BONES}
        s.G = G; s.morphs = {}
        for n, l in EXPR.items():
            d = np.zeros_like(v)
            for t, w in l: mh.morph_in(d, 'expression/units/asian/' + t, w) if '{' not in t else [mh.morph_in(d, 'expression/units/asian/' + t.replace('{side}', q), w) for q in ('left', 'right')]
            s.morphs[n] = d * s.k
        s.height = height
    def group(s, name): b = s.b; return b['f'][b['g'] == b['names'].index(name)]
    def island(s, *names):
        f, u, r = body_islands(); i = np.concatenate([r[n] for n in names]); return f[i], u[i]
    def mask(s, tex, verts_uv):
        t = masktex(tex); x = np.clip((verts_uv * 1024).astype(int), 0, 1023); return t[1023 - x[:, 1], x[:, 0]]
