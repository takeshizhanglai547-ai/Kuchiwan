"""頭(HEAD)と髪(HAIR)を服と別の絵・別メッシュにまとめる。
build.py から: hd=headpack.take(d) → headpack.shift(hd,dy) → headpack.write(name,d,H,hd,glb書き出しに必要なもの)。
服のアトラス側には far=True の簡易頭・簡易髪だけが残り、LOD1 以降で使われる。"""
import json, numpy as np
from PIL import Image
import core, geo
import paint as PT
from human import BONES, BI
from prev import tri, normals
MORPH = dict(hero=['smile', 'angry', 'surprise', 'jaw', 'blink'], crowd=['smile', 'angry', 'surprise', 'jaw', 'blink', 'id1'])

def take(d):
    """d['parts'] から頭と髪を抜き取る。残りは服・手・遠景用"""
    ps = d['parts']; hd = dict(head=[p for p in ps if (p['grp'] if isinstance(p, dict) else getattr(p, 'grp', '')) == 'head'], hair=[p for p in ps if (p['grp'] if isinstance(p, dict) else getattr(p, 'grp', '')) == 'hair']); d['parts'] = [p for p in ps if (p['grp'] if isinstance(p, dict) else getattr(p, 'grp', '')) not in ('head', 'hair')]
    for p in hd['head']:
        if 'blink' in p.mo: p.mo['blink'] = p.mo['blink'] * d.get('blink', .8) / .8 * d.get('blinkk', .8)
    return hd
def shift(hd, dy):
    for p in hd['head']: p.V = p.V + [0, dy, 0]; p.hV = p.hV + [0, dy, 0]
    for q in hd['hair']: q['v'] = q['v'] + [0, dy, 0]

AOF = .34   # 遮蔽の下限（髪の下の頭皮や口の中が真っ黒につぶれないように）
def bake(d, hd, res, ss):
    ps = hd['head']; occ = [(p.hV, p.hN, p.ht) for p in d['parts'] if not p.trans and not getattr(p, 'far', False)]; real = geo.ao
    if hd['hair']:   # 髪の遮蔽は遠景用の簡易髪の形で代用（根元側だけ暗くする）
        occ += [(p.hV, p.hN, p.ht) for p in d['parts'] if getattr(p, 'farhair', False)]
    def ao(v, n, t, *a, **k):
        V, N, T, o = [v], [n], [t], len(v)
        for a_, b_, c_ in occ: V.append(a_); N.append(b_); T.append(c_ + o); o += len(a_)
        r = real(np.concatenate(V), np.concatenate(N), np.concatenate(T), *a, **k)[:len(v)]; return AOF + (1 - AOF) * r
    core.lodgen(ps); core.layout(ps, res); geo.ao = ao
    try: return core.bake(ps, res, [d['S']], ss=ss)
    finally: geo.ao = real

def lin(c): c = np.asarray(c, float); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def looks(d):
    """変種ごとの色（線形値）: tone は基準肌色との比"""
    S = d['S']; o = []
    for v in d['variants']:
        q = {**S, **v}; o.append(dict(tone=[round(float(x), 4) for x in lin(PT.C(q['tone'])) / lin(PT.C(S['tone']))], hair=[round(float(x), 4) for x in lin(PT.C(q['hair']))], hair2=[round(float(x), 4) for x in lin(PT.C(q.get('hair2', q['hair'])))], gray=q.get('gray', 0), gloss=q.get('gloss', 1)))
    return o
def hairmesh(hd):
    if not hd['hair']: return None
    c = np.concatenate; V = c([q['v'] for q in hd['hair']]); n = len(V); o = np.cumsum([0] + [len(q['v']) for q in hd['hair']]); W = c([q['w'] for q in hd['hair']]); i = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, i, 1); w[w < .02] = 0; w /= w.sum(1, keepdims=True); i[w == 0] = 0
    return dict(v=V, n=c([q['n'] for q in hd['hair']]), uv=c([q['uv'] for q in hd['hair']]), t=c([q['t'] + k for q, k in zip(hd['hair'], o)]), tan=c([q['tan'] for q in hd['hair']]), col=c([q['col'] for q in hd['hair']]), j=i, w=w, mo={})
def addmesh(g, name, m, mat, skin):
    g.mesh(name, m, mat, skin); a = g.j['meshes'][-1]['primitives'][0]['attributes']
    if 'tan' in m: a['TANGENT'] = g.acc(np.c_[m['tan'], np.ones(len(m['v']))], 'VEC4', 5126, 34962)
    if 'col' in m: a['COLOR_0'] = g.acc(np.clip(m['col'] * 255 + .5, 0, 255), 'VEC4', 5121, 34962); g.j['accessors'][-1]['normalized'] = True

def _res(im, n): return np.asarray(Image.fromarray(im).resize((n, n), Image.LANCZOS)) if im.shape[0] != n else im
def haircolor(tex, L):
    """髪の絵(明るさ,乱数)→ その人の髪色の絵（UE用）"""
    a = np.array(L['hair']); b = np.array(L['hair2']); t = tex.astype(float) / 255; k = PT.ss(.25, .95, t[..., 1])[..., None]; c = (a * (1 - k) + b * k) * t[..., :1] * 1.25 * .85; c = np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-6, 1) ** (1 / 2.4) - .055); return np.dstack([np.clip(c, 0, 1) * 255, tex[..., 3]]).astype(np.uint8)
def lidnormals(m):
    """折り込まれたまぶたの面は、閉じた時の向きの法線にしておく（開いている間は見えない。モーフに法線を持たせずに済む）"""
    D = m['mo'].get('blink')
    if D is None: return
    d = np.linalg.norm(D, axis=1); P = m['v'] + D; _, w = np.unique(np.round(m['v'], 5), axis=0, return_inverse=True); w = w.ravel(); t = m['t']; f = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]]); N = np.zeros((w.max() + 1, 3)); [np.add.at(N, w[t[:, k]], f) for k in range(3)]; N = N[w]; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    k = (PT.ss(.0012, .0030, d) * PT.ss(.1, -.4, m['n'][:, 1]))[:, None]; n = m['n'] * (1 - k) + N * k; m['n'] = n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)
def write(name, d, H, hd, body, lods, ex, out, Q=1024, headres=None, headss=None):
    """body=core.bake の結果, lods=[LOD0,LOD1,(LOD2)] の core.mesh 結果（far 部品は LOD0 に入れない）, ex=scene.extras。
    out/web/<id>.glb（ゲーム用・頭と髪が別）と out/raw/<id>.glb（UE用・1枚の絵にまとめた従来形式）を書く"""
    import hair as HR, os
    hero = d.get('hero', False); names = MORPH['hero' if hero else 'crowd']; os.makedirs(out + '/web', exist_ok=True); os.makedirs(out + '/raw', exist_ok=True); hp = bake(d, hd, headres or (2048 if hero else 1024), headss or 1); ps = hd['head']; names = [n for n in names if any(n in p.mo for p in ps)]; mh_ = core.mesh(ps, 0, names); lidnormals(mh_); hm = hairmesh(hd); lk = looks(d); ex = {**ex, 'look': lk, 'tris': [len(lods[0]['t']) + len(mh_['t']) + (len(hm['t']) if hm else 0)] + [len(m['t']) for m in lods[1:]]}; lens = d.get('lens'); samp = [dict(magFilter=9729, minFilter=9987)]
    def lensmesh(g, sk):
        if not lens: return
        lv, lt = lens; n = len(lv); W = np.zeros((n, 4)); W[:, 0] = 1; J = np.zeros((n, 4), int); J[:, 0] = BONES.index('head'); m = g.add('materials', dict(name='lens', alphaMode='BLEND', doubleSided=True, pbrMetallicRoughness=dict(baseColorFactor=[.75, .82, .85, .10], metallicFactor=0, roughnessFactor=.04))); g.mesh('LENS', dict(v=lv, n=normals(lv, lt), uv=np.zeros((n, 2)), j=J, w=W, t=lt, mo={}), m, sk)
    # ゲーム用
    g = core.Glb(); g.j['samplers'] = samp; nd = g.skeleton(H.J); sk = g.skin(nd, H.J); pbr = lambda c, o: dict(baseColorTexture=dict(index=c), metallicRoughnessTexture=dict(index=o), metallicFactor=1, roughnessFactor=1)
    al = [c[..., 3].min() < 250 for c in body['col']]; ti = [g.image(c if a else c[..., :3], f'c{i}', 'PNG') for i, (c, a) in enumerate(zip(body['col'], al))]; tn = g.image(body['nrm'], 'n', 'PNG'); to = g.image(body['orm'], 'orm', 'PNG')
    for i, t in enumerate(ti): g.add('materials', dict(name=f'v{i}', alphaMode='MASK', alphaCutoff=.5, doubleSided=True, normalTexture=dict(index=tn), pbrMetallicRoughness=pbr(t, to)))
    hc = g.image(hp['col'][0][..., :3], 'head_c', 'PNG'); hn = g.image(hp['nrm'], 'head_n', 'PNG'); ho = g.image(_res(hp['orm'], hp['orm'].shape[0] // 2), 'head_orm', 'PNG'); mhead = g.add('materials', dict(name='head', normalTexture=dict(index=hn), pbrMetallicRoughness=pbr(hc, ho)))
    g.mesh('LOD0', lods[0], 0, sk); addmesh(g, 'HEAD', mh_, mhead, sk)
    if hm: tx = g.image(HR.hairtex(), 'hair', 'PNG'); addmesh(g, 'HAIR', hm, g.add('materials', dict(name='hair', alphaMode='MASK', alphaCutoff=.5, doubleSided=True, pbrMetallicRoughness=dict(baseColorTexture=dict(index=tx), metallicFactor=0, roughnessFactor=.55))), sk)
    for i, m in enumerate(lods[1:]): g.mesh(f'LOD{i + 1}', m, 0, sk)
    lensmesh(g, sk); g.j['scenes'][0]['extras'] = {k: v for k, v in ex.items() if k != 'pn'}; g.save(out + f'/web/{name}.glb')
    # UE 用: 4分割の1枚絵（左上=服, 右上=頭, 左下=髪）
    def comp(b, h, t, fill): o = np.zeros((2 * Q, 2 * Q, b.shape[2]), np.uint8); o[:] = fill; o[:Q, :Q] = _res(b, Q); o[:Q, Q:] = _res(h, Q); o[Q:, :Q] = t if np.ndim(t) == 1 else _res(t, Q); return o
    def sub(m, x, y): m = dict(m); m['uv'] = m['uv'] * .5 + [x, y]; m['mo'] = {n: m['mo'].get(n, np.zeros((len(m['v']), 3))) for n in names}; return m
    parts = [sub(lods[0], 0, 0), sub(mh_, .5, 0)] + ([sub(hm, 0, .5)] if hm else []); off = np.cumsum([0] + [len(m['v']) for m in parts]); mg = {k: np.concatenate([m[k] for m in parts]) for k in ('v', 'n', 'uv', 'j', 'w')}; mg['t'] = np.concatenate([m['t'] + o for m, o in zip(parts, off)]); mg['mo'] = {n: np.concatenate([m['mo'][n] for m in parts]) for n in names}
    g = core.Glb(); g.j['samplers'] = samp; nd = g.skeleton(H.J); sk = g.skin(nd, H.J); ti = []; big = {}
    for i, c in enumerate(body['col']): h = hp['col'][0].astype(float); h[..., :3] = np.clip(h[..., :3] * np.array(lk[i]['tone']) ** (1 / 2.2), 0, 255); q = comp(np.dstack([c[..., :3], c[..., 3]]), h.astype(np.uint8), haircolor(HR.hairtex(), lk[i]), [128, 128, 128, 255]); big[f'c{i}'] = q; ti.append(g.image(q, f'c{i}', 'PNG'))
    big['nrm'] = comp(body['nrm'], hp['nrm'], np.array([128, 128, 255]), [128, 128, 255]); big['orm'] = comp(body['orm'], hp['orm'], np.array([0, 140, 0]), [0, 200, 0]); tn = g.image(big['nrm'], 'n', 'PNG'); to = g.image(big['orm'], 'orm', 'PNG'); np.savez(out + f'/raw/{name}.npz', pi=lods[0]['pi'], pn=np.array(ex.pop('pn', [])), **big)
    for i, t in enumerate(ti): g.add('materials', dict(name=f'v{i}', alphaMode='MASK', alphaCutoff=.5, doubleSided=True, normalTexture=dict(index=tn), pbrMetallicRoughness=pbr(t, to)))
    g.mesh('LOD0', mg, 0, sk); g.mesh('LOD1', sub(lods[1], 0, 0) | dict(mo={}) if len(lods) > 1 else mg, 0, sk); lensmesh(g, sk); g.j['scenes'][0]['extras'] = {k: v for k, v in ex.items() if k != 'pn'}; g.save(out + f'/raw/{name}.glb'); json.dump({**ex, 'J': {b: H.J[b].tolist() for b in BONES}}, open(out + f'/raw/{name}.json', 'w')); print(name, 'HEAD', len(mh_['t']), 'HAIR', len(hm['t']) if hm else 0, 'LOD0', len(lods[0]['t']), flush=True); return ex
