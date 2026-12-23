"""python build.py <archetype,...|all> [--res n] [--prev]: 非圧縮GLBを TMP/raw/<id>.glb に書き、確認画像を TMP/prev/<id>.png に出す。"""
import json, os, sys, time, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import core, geo, mh, specs, paint as PT
from human import BONES, Human
from prev import render, sheet, tri
from PIL import Image
OUT = geo.TMP; os.makedirs(OUT + '/raw', exist_ok=True); os.makedirs(OUT + '/prev', exist_ok=True)
MORPHS = dict(hero=['smile', 'angry', 'surprise', 'jaw', 'blink'], crowd=['smile', 'angry', 'jaw', 'blink', 'id1'])

def build(name, res=None, prev=True, save=True, q=None):
    t0 = time.time(); H_alt = None; d = specs.ALL[name](); H, S, ps = d['H'], d['S'], d['parts']; hero = d.get('hero', False); res = res or (1024 if hero else 640); names = MORPHS['hero' if hero else 'crowd']
    if d.get('alt'):
        v = np.zeros_like(H.V); w = mh.morph(d['alt'], np.zeros_like(H.V)); dl = w * H.k; ps_h = [p for p in ps if p.name in ('head', 'mouth')]
        for p in ps_h: # 変種顔: 頭部のみ。位置で対応を取る
            from scipy.spatial import cKDTree
            u = np.where(np.linalg.norm(dl, axis=1) > 0)[0]; key = p.at['Pb']; i = cKDTree(H.Pb).query(key)[1]; p.mo['id1'] = dl[i]
    for p in ps:
        if 'blink' in p.mo: p.mo['blink'] = p.mo['blink'] * d.get('blink', .8)
    tp = [p for p in ps if p.name in ('top', 'apron', 'vest')]
    for p in ps:   # 下に隠れる服は少し引っ込める（遠景LODの突き抜け防止）
        if p.name in ('pants', 'inner') and tp: hem = min(q.V[q.at['sa'] < -.5, 1].min() for q in tp); sk = hem < H.J['thigh_l'][1] - .12; p.full = sk; p.inset = (.05 if sk else .022) * PT.ss(hem + .0, hem + .06, p.V[:, 1]) * (.6 if p.name == 'inner' else 1)
        if p.name == 'top' and len(tp) > 1: q = [z for z in tp if z is not p][0]; m = PT.ss(q.at['sa'].max() + .02, q.at['sa'].max() - .06, p.at['sa']); lo, hi = q.V[:, 1].min(), q.V[q.at['sa'] < -.5, 1].max(); p.full = True; p.inset = .014 * m * np.where(p.at['sa'] > -.3, 1, .5) * PT.ss(lo, lo + .05, p.V[:, 1]) * np.maximum(PT.ss(hi, hi - .08, p.V[:, 1]), p.at['sa'] > -.3)
    def drop(p, hide):   # 完全に隠れる面を消す（突き抜け・無駄ポリゴン・無駄テクセルの防止）
        t = p.t[~hide[p.t].all(1)]; u = np.zeros(len(p.V)); u[t.ravel()] = 1; hu = p.M2 @ u > .999; p.t = t; p.ht = p.ht[hu[p.ht].all(1)]; p.used = u > 0
    for p in ps:
        if p.name == 'pants' and tp: hem = min(q.V[q.at['sa'] < -.5, 1].min() for q in tp); drop(p, p.V[:, 1] > hem + (.09 if hem < H.J['thigh_l'][1] - .12 else .035))
        if p.name == 'top' and len(tp) > 1: q = [z for z in tp if z is not p][0]; lo = q.V[:, 1].min(); drop(p, (p.at['sa'] < -.3) & (p.V[:, 1] > lo + .06) & (p.V[:, 1] < H.J['upperarm_l'][1] - .13 * H.height))
    sl = [p for p in ps if p.name == 'top']
    for p in ps:   # 袖の中の手首は細く
        if p.name == 'hands' and sl:
            for s in 'lr':
                w, e = H.J['hand_' + s], H.J['lowerarm_' + s]; ax = (e - w) / np.linalg.norm(e - w); t = (p.V - w) @ ax; m = (p.V[:, 0] > 0) == (s == 'l'); k = PT.ss(-.004, .022, t) * m; c = w + np.outer(t, ax); p.V = p.V + (c - p.V) * (.38 * k)[:, None]; t = (p.hV - w) @ ax; k = PT.ss(-.02, .012, t) * ((p.hV[:, 0] > 0) == (s == 'l')); c = w + np.outer(t, ax); p.hV = p.hV + (c - p.hV) * (.5 * k)[:, None]
    sh = [p for p in ps if p.name in ('shoes', 'boots')]; dy = -min(p.V[p.t].min(axis=(0, 1))[1] for p in sh) if sh else 0; print(name, 'sole dy %.3f' % dy, 'hem %.3f' % (min([p.V[p.t][..., 1].min() for p in ps if p.name == 'pants'] or [9]) + dy))
    for p in ps:
        p.V = p.V + [0, dy, 0]
        if p.name == 'pants': y = p.V[:, 1]; p.V[:, 1] = np.where(y < .045, .014 + .031 * np.exp((y - .045) / .031), y)   # 裾は床に潜らせない
    for b in BONES:
        if b != 'Root': H.J[b] = H.J[b] + np.array([0, dy, 0])
    if d.get('lens'): d['lens'] = (d['lens'][0] + np.array([0, dy, 0]), d['lens'][1])
    core.lodgen(ps); core.layout(ps, res); vs = [{**(dict() if hero else dict(browb=.8, brown=.4)), **S, **v} for v in d['variants']]
    o = core.bake(ps, res, vs, ss=2); t1 = time.time(); m0, m1 = core.mesh(ps, 0, names), core.mesh([p for p in ps], 1, []); print(name, 'tris', len(m0['t']), len(m1['t']), 'verts', len(m0['v']), 'bake %.0fs' % (t1 - t0), {p.name: len(p.lt[0]) for p in ps}, flush=True)
    if save:
        g = core.Glb(); g.j['samplers'] = [dict(magFilter=9729, minFilter=9987)]; nd = g.skeleton(H.J); sk = g.skin(nd, H.J); np.savez(OUT + f'/raw/{name}.npz', **{f'c{i}': c for i, c in enumerate(o['col'])}, nrm=o['nrm'], orm=o['orm'])
        al = [c[..., 3].min() < 250 for c in o['col']]; ti = [g.image(c if a else c[..., :3], f'c{i}', 'PNG') for i, (c, a) in enumerate(zip(o['col'], al))]; tn = g.image(o['nrm'], 'n', 'PNG'); to = g.image(o['orm'], 'orm', 'PNG')
        for i, t in enumerate(ti): g.add('materials', dict(name=f'v{i}', alphaMode='MASK', alphaCutoff=.5, doubleSided=True, normalTexture=dict(index=tn), pbrMetallicRoughness=dict(baseColorTexture=dict(index=t), metallicRoughnessTexture=dict(index=to), metallicFactor=1, roughnessFactor=1)))
        g.mesh('LOD0', m0, 0, sk); g.mesh('LOD1', m1, 0, sk)
        if d.get('lens'):
            lv, lt = d['lens']; n = len(lv); W = np.zeros((n, 4)); W[:, 0] = 1; J = np.zeros((n, 4), int); J[:, 0] = BONES.index('head'); from prev import normals; lm = g.add('materials', dict(name='lens', alphaMode='BLEND', doubleSided=True, pbrMetallicRoughness=dict(baseColorFactor=[.75, .82, .85, .10], metallicFactor=0, roughnessFactor=.04))); g.mesh('LENS', dict(v=lv, n=np.tile([0, 0, 1.], (n, 1)), uv=np.zeros((n, 2)), j=J, w=W, t=lt, mo={}), lm, sk)
        J = H.J; ex = dict(id=name, height=H.height, variants=len(vs), stoop=d.get('stoop', 0), leg=float(J['thigh_l'][1] - J['foot_l'][1]), thigh=float(J['thigh_l'][1]), pelvis=float(J['pelvis'][1]), hero=hero, tris=[len(m0['t']), len(m1['t'])]); g.j['scenes'][0]['extras'] = ex; g.save(OUT + f'/raw/{name}.glb'); json.dump({**ex, 'J': {b: J[b].tolist() for b in BONES}}, open(OUT + f'/raw/{name}.json', 'w'))
    if prev:
        ims = []; h = H.height; c = H.J['head'][1] + .055
        for i, col in enumerate(o['col']): ims.append(render([dict(v=m0['v'], t=m0['t'], uv=m0['uv'], n=m0['n'], tex=col, nrm=o['nrm'], orm=o['orm'])], (.0 + 1.2 * (i == 1), .95, 3.9 - .5 * (i == 1)), (0, h * .49, 0), 25, 460, 680))
        P = [dict(v=m0['v'], t=m0['t'], uv=m0['uv'], n=m0['n'], tex=o['col'][0], nrm=o['nrm'], orm=o['orm'])]; ims.append(render(P, (-2.1, 1.1, -3.1), (0, h * .49, 0), 25, 460, 680)); ims.append(render(P, (.28, c + .02, .9), (0, c - .01, 0), 19, 460, 680)); ims.append(render([dict(v=m1['v'], t=m1['t'], uv=m1['uv'], n=m1['n'], tex=o['col'][0], nrm=o['nrm'], orm=o['orm'])], (0, .95, 3.9), (0, h * .49, 0), 25, 460, 680)); sheet(ims, len(ims), OUT + f'/prev/{name}.png'); im = Image.new('RGB', (1200, 600)); im.paste(Image.fromarray(o['col'][0][..., :3]).resize((600, 600)), (0, 0)); im.paste(Image.fromarray(o['nrm']).resize((600, 600)), (600, 0)); im.save(OUT + f'/prev/{name}_t.png')
    print(name, 'done %.0fs' % (time.time() - t0), flush=True); return d, o, m0

if __name__ == '__main__':
    a = sys.argv[1:]; res = int(a[a.index('--res') + 1]) if '--res' in a else None
    for n in (list(specs.ALL) if a[0] == 'all' else a[0].split(',')):
        try: build(n, res)
        except Exception as e:
            import traceback; traceback.print_exc(); print('FAILED', n)
