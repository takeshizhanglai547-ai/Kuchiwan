# -*- coding: utf-8 -*-
"""人物GLB（圧縮前。blender/chars/build.py と anims.py の出力）を、UEへ渡しやすい形に整える。
使い方: python3 prep_chars.py <圧縮前GLBのフォルダ>   → ue5/Import/chars/ に書く

 ・近景用の形(LOD0)と骨だけを残す。遠景用(LOD1)とレンズの板は捨てる（遠景用はUEが作れる）
 ・絵は別ファイルに出す（服の色違いを、UE側で差し替えられるように）。主役2人は元の大きさ、ほかの人は一辺 SIDE までに縮める
   （全員を元の 2048 のまま置くと 100MB を超えるため。大きくしたいときは SIDE を 2048 にして作り直す。縮めるのに Pillow が要る）
 ・動き(anims.glb)は ume.glb の中へ入れる。形も骨組みもない「動きだけのGLB」は、
   取り込みのとき骨の動きと見なされない恐れがあるため
 ・体格と動きの数値を chars.json に書く（C++ が腰の高さと歩幅を合わせるのに使う）
"""
import io
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'Content', 'Python'))
import basou_glb as glb  # noqa: E402

OUT = os.path.join(HERE, '..', 'Import', 'chars')
# 腰の曲がりを、動きごとにどれだけ残すか（src/chars/character.js の STOOP と同じ）
STOOP = dict(walk_old=.35, walk_old2=.45, trot_old=.3, run=.55, sprint=.3, run_mad=.25, sit=.5, drive=.4, ride_scooter=.4, ride_bike=.3, ride_horse=.1, eat=.5, sleep=0, knockdown=0, getup=.2, swim=0, roll=0, jump=.3, fall=.3,
             idle2=.35, idle_back=.8, idle_fold=.6, idle_front=.8, idle_hips=.6, taiso=.15, pull=.2, cower=0, stunned=.4, crouch_idle=0, crouch_walk=0, farm=.2, handsup=.3)


HERO, SIDE = ('ume', 'kiyo'), 1024


def fit(b, cid):
    """絵を SIDE までに縮める。髪や裾の抜き（透明度）は色と別に縮め、抜けた所の色がふちへにじまないようにする"""
    from PIL import Image
    im = Image.open(io.BytesIO(b))
    if cid in HERO or max(im.size) <= SIDE:
        return b
    size = [max(1, round(v * SIDE / max(im.size))) for v in im.size]
    q = Image.merge('RGB', [c.resize(size, Image.LANCZOS) for c in im.convert('RGB').split()])
    if im.mode == 'RGBA':
        q.putalpha(im.getchannel('A').resize(size, Image.LANCZOS))
    o = io.BytesIO()
    q.save(o, 'PNG', optimize=True)
    return o.getvalue()


class Out:
    """使うデータだけを詰め直す"""
    def __init__(self, src):
        self.j = src.json
        self.views, self.acc, self.body = [], [], bytearray()

    def take(self, g, i):
        a = dict(g.json['accessors'][i])
        v = g.json['bufferViews'][a['bufferView']]
        k = glb.COMP[a['type']] * struct.calcsize(glb.FMT[a['componentType']])
        o, st = v.get('byteOffset', 0) + a.get('byteOffset', 0), v.get('byteStride') or k
        raw = b''.join(g.bin[o + q * st:o + q * st + k] for q in range(a['count'])) if st != k else g.bin[o:o + k * a['count']]
        nv = {'buffer': 0, 'byteOffset': len(self.body), 'byteLength': len(raw)}
        if v.get('target'):
            nv['target'] = v['target']
        self.views.append(nv)
        self.body += raw + b'\0' * (-len(raw) % 4)
        a.pop('byteOffset', None)
        a['bufferView'] = len(self.views) - 1
        self.acc.append(a)
        return len(self.acc) - 1

    def write(self, path, j):
        j = dict(j, accessors=self.acc, bufferViews=self.views, buffers=[{'byteLength': len(self.body)}])
        s = json.dumps(j, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        s += b' ' * (-len(s) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(s) + len(self.body)) + struct.pack('<II', len(s), 0x4E4F534A) + s + struct.pack('<II', len(self.body), 0x004E4942) + self.body)


def world(g):
    """骨の名前 → 基準姿勢での位置（回転は全部ゼロの骨組み）"""
    out = {}

    def walk(i, p):
        n = g.nodes[i]
        p = [a + b for a, b in zip(p, n.get('translation', [0, 0, 0]))]
        out[n.get('name')] = p
        for c in n.get('children', []):
            walk(c, p)
    for r in g.roots():
        walk(r, [0.0, 0.0, 0.0])
    return out


def world_y(g):
    return {k: v[1] for k, v in world(g).items()}


def grip(w):
    """右手の握り。glTFで +Y=棒の先, +Z=銃口 の道具を手に合わせる位置と向きを、UEの座標（cm・四元数）で返す"""
    def sub(a, b):
        return [x - y for x, y in zip(a, b)]

    def unit(a):
        n = sum(x * x for x in a) ** .5
        return [x / n for x in a]

    def cross(a, b):
        return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
    f = unit(sub(w['middle_01_r'], w['hand_r']))
    a = sub(w['index_01_r'], w['pinky_01_r'])
    d = sum(x * y for x, y in zip(a, f))
    a = unit([x - y * d for x, y in zip(a, f)])
    n = unit(cross(a, f))
    palm = unit(cross(a, f))
    if palm[0] < 0:
        palm = [-x for x in palm]
    pos = [x * .82 + y * .032 for x, y in zip(sub(w['middle_01_r'], w['hand_r']), palm)]
    m = [[n[r], a[r], f[r]] for r in range(3)]      # 列 = 道具の X, Y, Z 軸
    t = m[0][0] + m[1][1] + m[2][2]
    if t > 0:
        s = (t + 1) ** .5 * 2
        q = [(m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s, s / 4]
    else:
        i = max(range(3), key=lambda k: m[k][k])
        j, k = (i + 1) % 3, (i + 2) % 3
        s = (1 + m[i][i] - m[j][j] - m[k][k]) ** .5 * 2
        q = [0, 0, 0, (m[k][j] - m[j][k]) / s]
        q[i], q[j], q[k] = s / 4, (m[j][i] + m[i][j]) / s, (m[k][i] + m[i][k]) / s
    return {'pos': [round(pos[0] * 100, 3), round(pos[2] * 100, 3), round(pos[1] * 100, 3)], 'quat': [round(v, 5) for v in (-q[0], -q[2], -q[1], q[3])]}


def main(raw):
    os.makedirs(os.path.join(OUT, 'tex'), exist_ok=True)
    made = set()
    an = glb.Glb(os.path.join(raw, 'anims.glb'))
    ex = an.json['scenes'][0]['extras']
    y = world_y(an)
    leg = y['thigh_l'] - y['foot_l']
    meta = {'anim': {'pelvis': next(n['translation'] for n in an.nodes if n['name'] == 'pelvis'), 'leg': leg, 'up': y['pelvis'] - y['thigh_l'], 'seat': ex.get('seat', .47),
                     'clips': {k: dict(dur=c['dur'], loop=bool(c.get('loop')), abs=bool(c.get('abs')), speed=c.get('speed', 0), stoop=STOOP.get(k, 1)) for k, c in ex['clips'].items()}}, 'chars': {}}
    names = [a['name'] for a in an.json['animations']]
    if set(names) != set(ex['clips']):
        raise SystemExit('動きの名前と表が合いません: %s' % (set(names) ^ set(ex['clips'])))
    for f in sorted(os.listdir(raw)):
        cid = f[:-4]
        if not f.endswith('.glb') or cid == 'anims':
            continue
        g = glb.Glb(os.path.join(raw, f))
        o, e = Out(g), g.json['scenes'][0]['extras']
        lod = next(n for n in g.nodes if n.get('name') == 'LOD0')
        joints = [i for i, n in enumerate(g.nodes) if 'mesh' not in n]
        if joints != list(range(len(joints))):
            raise SystemExit(cid + ': 骨の並びが想定と違います')
        nodes = [g.nodes[i] for i in joints] + [{'name': cid, 'mesh': 0, 'skin': 0}]
        m = json.loads(json.dumps(g.json['meshes'][lod['mesh']]))
        m['name'] = cid
        for p in m['primitives']:
            p['attributes'] = {k: o.take(g, v) for k, v in p['attributes'].items()}
            p['indices'] = o.take(g, p['indices'])
            p['material'] = 0
            for t in p.get('targets', []):
                for k in t:
                    t[k] = o.take(g, t[k])
        sk = dict(g.json['skins'][lod['skin']])
        sk['inverseBindMatrices'] = o.take(g, sk['inverseBindMatrices'])
        j = {'asset': {'version': '2.0', 'generator': 'prep_chars.py'}, 'scene': 0, 'scenes': [{'nodes': [g.roots()[0], len(joints)]}], 'nodes': nodes, 'meshes': [m], 'skins': [sk],
             'materials': [{'name': 'MI_' + cid, 'pbrMetallicRoughness': {}}]}
        if cid == 'ume':
            idx = {n['name']: i for i, n in enumerate(nodes)}
            keep = {}

            def take(i):
                if i not in keep:
                    keep[i] = o.take(an, i)
                return keep[i]
            j['animations'] = []
            for a in an.json['animations']:
                j['animations'].append({'name': a['name'], 'samplers': [dict(s, input=take(s['input']), output=take(s['output'])) for s in a['samplers']],
                                        'channels': [{'sampler': c['sampler'], 'target': {'path': c['target']['path'], 'node': idx[an.nodes[c['target']['node']]['name']]}} for c in a['channels']]})
        o.write(os.path.join(OUT, cid + '.glb'), j)
        for i, im in enumerate(g.json['images']):
            b, mime, n = g.image_bytes(i)
            if mime != 'image/png':
                raise SystemExit(cid + ': PNGではない絵があります')
            made.add('%s_%s.png' % (cid, n))
            with open(os.path.join(OUT, 'tex', '%s_%s.png' % (cid, n)), 'wb') as h:
                h.write(fit(b, cid))
        full = world(g)
        w = {k: v[1] for k, v in full.items()}
        l = w['thigh_l'] - w['foot_l']
        meta['chars'][cid] = {'variants': e.get('variants', 1), 'height': e.get('height', 1.6), 'stoop': e.get('stoop', 0), 'hero': bool(e.get('hero')), 'k': l / leg, 'grip': grip(full)}
        print(cid, 'LOD0', sum(g.json['accessors'][p['indices']]['count'] // 3 for p in g.json['meshes'][lod['mesh']]['primitives']), 'k %.3f' % (l / leg))
    with open(os.path.join(OUT, 'chars.json'), 'w', encoding='utf-8') as h:
        json.dump(meta, h, ensure_ascii=False, indent=1)
    for f in sorted(set(os.listdir(os.path.join(OUT, 'tex'))) - made):      # 前の版の余り（無くなった色違いなど）
        print('もう使わない絵:', f)
    print(len(names), '種類の動き')


if __name__ == '__main__':
    main(sys.argv[1])
