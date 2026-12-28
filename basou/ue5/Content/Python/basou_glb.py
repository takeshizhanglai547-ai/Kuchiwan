# -*- coding: utf-8 -*-
"""GLB(3Dモデルの入れ物)を読む・分ける・書く。Pythonの標準機能だけで動く（unreal も numpy も要らない）。

assets/world/ue/*.glb は「1ファイルに何十個ものモデル」が入っている。UEへは1モデル1ファイルで渡したほうが
名前・当たり判定・壊れる部品を確実に扱えるので、ここで分ける。
 ・場面(scene)の直下の名前 = モデルID
 ・COL_*   当たり判定の箱           → 箱の一覧（中心・半分の大きさ・向き）
 ・COLM_*  形どおりの当たり判定     → モデル本体の三角形をそのまま当たりに使う印
 ・LOD1    遠景用                   → Nanite が代わりをするので捨てる
 ・DOOR_ BRK_ WHEEL_ LEG_ STEER BLADE など動く・壊れる部品 → 別ファイル（原点は部品の根元）
 ・LIGHT_ SEAT_ SPAWN_ INT_ SIREN など形のない目印 → 位置と向きの一覧
"""
import json
import math
import re
import struct
from array import array

PART = re.compile(r'^(DOOR_|BRK_|WHEEL_|LEG_|STEER|BLADE|ROTOR|REEL|BUCKET|SIREN|LIGHT_|HEAD_|TAIL_|ARM_|BARRIER|SHIN_|(NECK|HEAD|TAIL|BAR)$)')
NEST = re.compile(r'^(SHIN_|HEAD$)')      # 部品の中でさらに曲がる部品（馬の膝下と頭）。位置はほかの部品と同じくモデルの根元から
SKIP = re.compile(r'(^|_)LOD[1-9]$')
FMT = {5120: 'b', 5121: 'B', 5122: 'h', 5123: 'H', 5125: 'I', 5126: 'f'}
NORM = {5120: 127.0, 5121: 255.0, 5122: 32767.0, 5123: 65535.0}
COMP = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
FLIP_V = False             # UE が絵の番地の縦を逆に読むと分かったとき True（basou_build.py の check_axis が決める）
NO_MAT = 'M_plain'         # 素材の指定が無い面に付ける名前


class GlbError(Exception):
    pass


class Glb:
    def __init__(self, path):
        with open(path, 'rb') as f:
            d = f.read()
        if len(d) < 20 or d[:4] != b'glTF':
            raise GlbError('GLBではありません: ' + path)
        self.path, self.bin, p = path, b'', 12
        self.json = {}
        while p + 8 <= len(d):
            n, t = struct.unpack_from('<II', d, p)
            body = d[p + 8:p + 8 + n]
            if t == 0x4E4F534A:
                self.json = json.loads(body.decode('utf-8'))
            elif t == 0x004E4942:
                self.bin = body
            p += 8 + n
        for ext in self.json.get('extensionsRequired', []):
            if ext in ('EXT_meshopt_compression', 'KHR_draco_mesh_compression'):
                raise GlbError('圧縮されたGLBはUEへ渡せません（%s）: %s' % (ext, path))
        self.cache = {}
        # 同じ名前で中身の違う素材が入っていることがある（車の新旧の部品など）。2つ目からは「名前__2」と呼び分ける
        self.mat_names, seen = [], {}
        for i, m in enumerate(self.json.get('materials', [])):
            n = m.get('name') or 'mat%d' % i
            seen[n] = seen.get(n, 0) + 1
            self.mat_names.append(n if seen[n] == 1 else '%s__%d' % (n, seen[n]))

    @property
    def nodes(self):
        return self.json.get('nodes', [])

    def roots(self):
        s = self.json.get('scenes', [{}])[self.json.get('scene', 0)]
        return s.get('nodes', [])

    def accessor(self, i):
        """数の並びを array で返す（(配列, 1要素の数)）。正規化された整数は小数へ直す"""
        if i in self.cache:
            return self.cache[i]
        a = self.json['accessors'][i]
        n, k, ct = a['count'], COMP[a['type']], a['componentType']
        out = array(FMT[ct] if ct != 5126 else 'f')
        if 'bufferView' not in a:
            out.extend([0] * (n * k))
        else:
            v = self.json['bufferViews'][a['bufferView']]
            o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
            size = out.itemsize * k
            stride = v.get('byteStride') or size
            if stride == size:
                out.frombytes(self.bin[o:o + size * n])
            else:
                for q in range(n):
                    out.frombytes(self.bin[o + q * stride:o + q * stride + size])
        if a.get('normalized') and ct in NORM:
            m = NORM[ct]
            out = array('f', [max(-1.0, x / m) for x in out])
        self.cache[i] = (out, k)
        return self.cache[i]

    def image_bytes(self, i):
        im = self.json['images'][i]
        if 'bufferView' not in im:
            raise GlbError('画像が別ファイルになっています')
        v = self.json['bufferViews'][im['bufferView']]
        o = v.get('byteOffset', 0)
        return self.bin[o:o + v['byteLength']], im.get('mimeType', ''), im.get('name') or 'image%d' % i


# ── 行列（列優先の16個。glTFと同じ） ──
IDENT = (1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1.)


def mat_mul(a, b):
    return tuple(sum(a[k * 4 + r] * b[c * 4 + k] for k in range(4)) for c in range(4) for r in range(4))


def mat_node(n):
    if 'matrix' in n:
        return tuple(float(x) for x in n['matrix'])
    x, y, z, w = n.get('rotation', (0., 0., 0., 1.))
    sx, sy, sz = n.get('scale', (1., 1., 1.))
    t = n.get('translation', (0., 0., 0.))
    return ((1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0.,
            2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0.,
            2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0.,
            t[0], t[1], t[2], 1.)


def mat_point(m, p):
    x, y, z = p
    return (m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14])


def mat_no_move(m):
    return m[:12] + (0., 0., 0., 1.)


def det3(m):
    return m[0] * (m[5] * m[10] - m[9] * m[6]) - m[4] * (m[1] * m[10] - m[9] * m[2]) + m[8] * (m[1] * m[6] - m[5] * m[2])


# ── 1つの形（素材ごとの三角形の束） ──
class Prim:
    __slots__ = ('mat', 'pos', 'nrm', 'uv', 'col', 'idx')

    def __init__(self, mat):
        self.mat = mat
        self.pos, self.nrm, self.uv = array('f'), array('f'), array('f')
        self.col, self.idx = array('H'), array('I')   # 色は線形の値を16ビットで持つ（暗い色が段々にならないように）

    def count(self):
        return len(self.pos) // 3


class Shape:
    """素材名 → Prim。作るときは v()/tri()/quad() を使う"""
    def __init__(self):
        self.prims = {}

    def prim(self, mat):
        if mat not in self.prims:
            self.prims[mat] = Prim(mat)
        return self.prims[mat]

    def tris(self):
        return sum(len(p.idx) // 3 for p in self.prims.values())

    def bounds(self):
        lo, hi = [1e30] * 3, [-1e30] * 3
        for p in self.prims.values():
            for a in range(3):
                s = p.pos[a::3]
                if s:
                    lo[a], hi[a] = min(lo[a], min(s)), max(hi[a], max(s))
        return lo, hi

    def quad(self, mat, a, b, c, d, uv=((0, 0), (1, 0), (1, 1), (0, 1)), col=(1.0, 1.0, 1.0, 1.0), nrm=None):
        """表から見て左回りの四角"""
        p = self.prim(mat)
        if nrm is None:
            u = [b[i] - a[i] for i in range(3)]
            v = [d[i] - a[i] for i in range(3)]
            nrm = norm3((u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]))
        k = p.count()
        col = col16(col)
        for q, t in zip((a, b, c, d), uv):
            p.pos.extend(q)
            p.nrm.extend(nrm)
            p.uv.extend(t)
            p.col.extend(col)
        p.idx.extend((k, k + 1, k + 2, k, k + 2, k + 3))

    def box(self, mat, cx, cy, cz, hx, hy, hz, ry=0.0, col=(1.0, 1.0, 1.0, 1.0)):
        c, s = math.cos(ry), math.sin(ry)

        def P(x, y, z):
            x, z = x * hx, z * hz
            return (cx + x * c + z * s, cy + y * hy, cz - x * s + z * c)
        F = (((-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)), ((1, -1, -1), (-1, -1, -1), (-1, 1, -1), (1, 1, -1)),
             ((1, -1, 1), (1, -1, -1), (1, 1, -1), (1, 1, 1)), ((-1, -1, -1), (-1, -1, 1), (-1, 1, 1), (-1, 1, -1)),
             ((-1, 1, 1), (1, 1, 1), (1, 1, -1), (-1, 1, -1)), ((-1, -1, -1), (1, -1, -1), (1, -1, 1), (-1, -1, 1)))
        for i, f in enumerate(F):
            w, h = ((hx, hy), (hx, hy), (hz, hy), (hz, hy), (hx, hz), (hx, hz))[i]
            self.quad(mat, *(P(*q) for q in f), uv=((0, 0), (w * 2, 0), (w * 2, h * 2), (0, h * 2)), col=col)


def col16(c):
    return [min(65535, max(0, int(x * 65535 + 0.5))) for x in c]


def norm3(v):
    l = math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) or 1.0
    return (v[0] / l, v[1] / l, v[2] / l)


def add_mesh(shape, glb, mesh_i, m):
    """glTFのメッシュを行列 m で動かしながら shape へ足す"""
    flip = det3(m) < 0
    same = all(abs(m[i] - IDENT[i]) < 1e-6 for i in range(16))
    for pr in glb.json['meshes'][mesh_i]['primitives']:
        if pr.get('mode', 4) != 4 or 'POSITION' not in pr['attributes']:
            continue
        p = shape.prim(glb.mat_names[pr['material']] if 'material' in pr else NO_MAT)
        at = pr['attributes']
        pos, _ = glb.accessor(at['POSITION'])
        n = len(pos) // 3
        base = p.count()
        nrm = glb.accessor(at['NORMAL'])[0] if 'NORMAL' in at else None
        if same:
            p.pos.extend(array('f', pos))
            p.nrm.extend(array('f', nrm) if nrm is not None else array('f', (0., 1., 0.) * n))
        else:
            a, b, c, d, e, f, g, h, i = m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]
            tx, ty, tz = m[12], m[13], m[14]
            q = p.pos
            for k in range(0, n * 3, 3):
                x, y, z = pos[k], pos[k + 1], pos[k + 2]
                q.append(a * x + b * y + c * z + tx)
                q.append(d * x + e * y + f * z + ty)
                q.append(g * x + h * y + i * z + tz)
            # 法線は逆転置行列（余因子）で回す
            A, B, C = e * i - f * h, f * g - d * i, d * h - e * g
            D, E, F = c * h - b * i, a * i - c * g, b * g - a * h
            G, H, I = b * f - c * e, c * d - a * f, a * e - b * d
            sg = -1.0 if flip else 1.0
            q = p.nrm
            for k in range(0, n * 3, 3):
                x, y, z = (nrm[k], nrm[k + 1], nrm[k + 2]) if nrm is not None else (0., 1., 0.)
                u, v, w = A * x + B * y + C * z, D * x + E * y + F * z, G * x + H * y + I * z
                l = sg / (math.sqrt(u * u + v * v + w * w) or 1.0)
                q.append(u * l)
                q.append(v * l)
                q.append(w * l)
        if 'TEXCOORD_0' in at:
            p.uv.extend(array('f', glb.accessor(at['TEXCOORD_0'])[0]))
        else:
            p.uv.extend(array('f', bytes(8 * n)))
        if 'COLOR_0' in at:
            c0, k0 = glb.accessor(at['COLOR_0'])
            c16 = array('H', [min(65535, max(0, int(x * 65535 + 0.5))) for x in c0])
            if k0 == 4:
                p.col.extend(c16)
            else:
                four = array('H', b'\xff' * (8 * n))
                for ch in range(3):
                    four[ch::4] = c16[ch::3]
                p.col.extend(four)
        else:
            p.col.extend(array('H', b'\xff' * (8 * n)))
        idx = glb.accessor(pr['indices'])[0] if 'indices' in pr else range(n)
        if flip:
            for k in range(0, len(idx) - 2, 3):
                p.idx.extend((base + idx[k], base + idx[k + 2], base + idx[k + 1]))
        else:
            p.idx.extend(array('I', [base + x for x in idx]))


def yaw_of(m):
    """行列の「前(+Z)」が向いている heading（ラジアン）"""
    return math.atan2(m[8], m[10])


def split_model(glb, root):
    """1モデルを、本体・部品・箱・目印に分ける。座標はモデルの根元を原点とするメートル（glTF軸）"""
    out = {'body': Shape(), 'parts': [], 'boxes': [], 'points': [], 'mesh_collision': False}
    nodes = glb.nodes

    def mesh_box(mi, m):
        lo, hi = [1e30] * 3, [-1e30] * 3
        for pr in glb.json['meshes'][mi]['primitives']:
            pos, _ = glb.accessor(pr['attributes']['POSITION'])
            for a in range(3):
                s = pos[a::3]
                lo[a], hi[a] = min(lo[a], min(s)), max(hi[a], max(s))
        c = mat_point(m, [(lo[a] + hi[a]) / 2 for a in range(3)])
        half = [math.sqrt(m[a * 4] ** 2 + m[a * 4 + 1] ** 2 + m[a * 4 + 2] ** 2) * (hi[a] - lo[a]) / 2 for a in range(3)]
        out['boxes'].append([round(v, 4) for v in list(c) + half] + [round(yaw_of(m), 5)])

    def walk(i, m, part):
        n = nodes[i]
        name = n.get('name', '')
        w = mat_mul(m, mat_node(n))
        if SKIP.search(name):
            return
        if name.startswith('COLM_'):
            out['mesh_collision'] = True
            return
        if name.startswith('COL_'):
            if 'mesh' in n:
                mesh_box(n['mesh'], w)
            return
        target, tm = part, w
        if i != root and (part is None and PART.match(name) or part is not None and NEST.match(name)) and has_mesh(i):
            part = {'name': name, 'pos': [round(w[12], 5), round(w[13], 5), round(w[14], 5)], 'shape': Shape(), 'extras': n.get('extras', {})}
            out['parts'].append(part)
        if part is not None:
            px, py, pz = part['pos']
            tm = w[:12] + (w[12] - px, w[13] - py, w[14] - pz, 1.)
        elif i != root and 'mesh' not in n and not n.get('children'):
            pt = {'name': name, 'pos': [round(w[12], 4), round(w[13], 4), round(w[14], 4)], 'heading': round(yaw_of(w), 4)}
            if n.get('extras'):
                pt['extras'] = n['extras']
            out['points'].append(pt)
        if 'mesh' in n and 'skin' in n:
            add_mesh(out['body'], glb, n['mesh'], IDENT)   # 骨つきの形は「基本の姿勢」で固めた形も作っておく（動きが使えないときの代役）
        elif 'mesh' in n:
            add_mesh(part['shape'] if part else out['body'], glb, n['mesh'], tm)
        for c in n.get('children', []):
            walk(c, w, part)

    def has_mesh(i):
        return 'mesh' in nodes[i] or any(has_mesh(c) for c in nodes[i].get('children', []))

    # 根元自身の移動・回転は「並べてあるだけ」なので無視する
    nr = nodes[root]
    if 'mesh' in nr:
        add_mesh(out['body'], glb, nr['mesh'], IDENT if 'matrix' in nr or 'skin' in nr else mat_no_move(mat_node(dict(nr, rotation=(0, 0, 0, 1)))))
    for c in nr.get('children', []):
        walk(c, IDENT, None)
    return out


LIT_WHITE, LIT_WARM = 0.0, 1.0      # 頂点の透明度に入れる特別な印。ふつうの窓は .1〜.9 を使う


def bake_windows(shape, info=None, marked=False):
    """窓の面の頂点の透明度へ、夜の点き方を入れる（Web版 inst.js の vWh と同じ分け方。読むのは basou_mats.WINDOW）。
     ふつうの窓 … 「階と向き」で決まる数。同じ壁・同じ階の窓が一緒に灯る
     marked=True（建物の群）… わざと傾けた法線で書いてある印も読む: 上向き .7〜.95=電球の色で必ず点く、.35〜.7=白い明かりで必ず点く、
       下向き .35〜.7=夜だけ現れる板（UE では本物の灯りを置くので取り除く）。印の付いた面の法線は、形から作り直す"""
    for k, p in shape.prims.items():
        if 'window' not in k.lower() or (info or {}).get(k, {}).get('kind') in ('see', 'cut'):
            continue
        fix, keep = {}, array('I')
        for t in range(0, len(p.idx), 3):
            tri = p.idx[t:t + 3]
            y = p.nrm[tri[0] * 3 + 1] if marked else 0.0
            if -.7 < y < -.35:
                continue
            keep.extend(tri)
            if .35 < y < .95:
                a, b, c = [p.pos[i * 3:i * 3 + 3] for i in tri]
                u, v = [b[e] - a[e] for e in range(3)], [c[e] - a[e] for e in range(3)]
                n = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
                for i in tri:      # 丸い灯りは頂点を隣の面と共有するので、面の向きを（広さの重みで）足し合わせる
                    o = fix.get(i, (0, (0.0, 0.0, 0.0)))[1]
                    fix[i] = (LIT_WHITE if y < .7 else LIT_WARM, [o[e] + n[e] for e in range(3)])
        p.idx = keep
        for i in range(p.count()):
            if i in fix:
                h, n = fix[i]
                p.nrm[i * 3:i * 3 + 3] = array('f', norm3(n) if any(n) else (0.0, 0.0, 1.0))
            else:
                q = (1.0 if p.pos[i * 3 + 1] >= 3.2 else 0.0, math.floor(p.nrm[i * 3] * 1.4 + .5), math.floor(p.nrm[i * 3 + 2] * 1.4 + .5))
                h = .1 + .8 * (0.0 if abs(p.nrm[i * 3 + 1]) > .7 else (math.sin(q[0] * 12.9898 + q[1] * 78.233 + q[2] * 37.719) * 4375.8545) % 1.0)
            p.col[i * 4 + 3] = int(h * 65535)


def split_red(shape, src, dst, lo, hi):
    """素材 src のうち、箱 lo〜hi の中にある赤い三角形を、素材 dst へ移す（駐在所の赤い門灯を夜に光らせる）。→ 移した部分の真ん中か None"""
    p = shape.prims.get(src)
    if p is None:
        return None
    red = lambda i: p.col[i * 4] > 6000 and p.col[i * 4 + 1] < p.col[i * 4] * .2 and p.col[i * 4 + 2] < p.col[i * 4] * .2 and all(lo[e] <= p.pos[i * 3 + e] <= hi[e] for e in range(3))
    keep, to, q, use = array('I'), {}, None, []
    for t in range(0, len(p.idx), 3):
        tri = p.idx[t:t + 3]
        if not all(red(i) for i in tri):
            keep.extend(tri)
            continue
        q = q or shape.prim(dst)
        for i in tri:
            if i not in to:
                to[i] = q.count()
                q.pos.extend(p.pos[i * 3:i * 3 + 3])
                q.nrm.extend(p.nrm[i * 3:i * 3 + 3])
                q.uv.extend(p.uv[i * 2:i * 2 + 2])
                q.col.extend(p.col[i * 4:i * 4 + 4])
                use.append(i)
            q.idx.append(to[i])
    p.idx = keep
    return [(min(p.pos[i * 3 + e] for i in use) + max(p.pos[i * 3 + e] for i in use)) / 2 for e in range(3)] if use else None


def tint(shape, c):
    """頂点の色に c を掛ける"""
    for p in shape.prims.values():
        for a in range(3):
            p.col[a::4] = array('H', [min(65535, int(v * c[a] + .5)) for v in p.col[a::4]])


def write_glb(path, shape, name="mesh"):
    """Shape を1ノードのGLBに書く。素材は名前だけ（見た目はUE側で作る）"""
    bufs, views, acc, prims, mats = [], [], [], [], []
    off = [0]

    def put(arr, target):
        b = arr.tobytes()
        pad = b'\0' * (-len(b) % 4)
        views.append({'buffer': 0, 'byteOffset': off[0], 'byteLength': len(b), 'target': target})
        bufs.append(b + pad)
        off[0] += len(b) + len(pad)
        return len(views) - 1
    for p in shape.prims.values():
        n = p.count()
        if not n or not p.idx:
            continue
        lo = [min(p.pos[a::3]) for a in range(3)]
        hi = [max(p.pos[a::3]) for a in range(3)]
        a0 = len(acc)
        acc.append({'bufferView': put(p.pos, 34962), 'componentType': 5126, 'count': n, 'type': 'VEC3', 'min': lo, 'max': hi})
        acc.append({'bufferView': put(p.nrm, 34962), 'componentType': 5126, 'count': n, 'type': 'VEC3'})
        uv = p.uv
        if FLIP_V:
            uv = array('f', uv)
            for q in range(1, len(uv), 2):
                uv[q] = 1.0 - uv[q]
        acc.append({'bufferView': put(uv, 34962), 'componentType': 5126, 'count': n, 'type': 'VEC2'})
        acc.append({'bufferView': put(p.col, 34962), 'componentType': 5123, 'normalized': True, 'count': n, 'type': 'VEC4'})
        acc.append({'bufferView': put(p.idx, 34963), 'componentType': 5125, 'count': len(p.idx), 'type': 'SCALAR'})
        prims.append({'attributes': {'POSITION': a0, 'NORMAL': a0 + 1, 'TEXCOORD_0': a0 + 2, 'COLOR_0': a0 + 3}, 'indices': a0 + 4, 'material': len(mats), 'mode': 4})
        mats.append({'name': p.mat, 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1]}})
    if not prims:
        raise GlbError('三角形が1つもありません: ' + name)
    j = {'asset': {'version': '2.0', 'generator': 'basou_glb.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}],
         'nodes': [{'name': name, 'mesh': 0}], 'meshes': [{'name': name, 'primitives': prims}], 'materials': mats,
         'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': off[0]}]}
    js = json.dumps(j, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    js += b' ' * (-len(js) % 4)
    body = b''.join(bufs)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(body)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
        f.write(struct.pack('<II', len(body), 0x004E4942) + body)
    return [p.mat for p in shape.prims.values() if p.count() and p.idx]


def has_alpha(data, mime):
    """画像に「透け具合」が入っているか。PNG だけを見る（JPEG には無い）"""
    if mime != 'image/png' or len(data) < 33 or data[:8] != b'\x89PNG\r\n\x1a\n':
        return False
    return data[25] in (4, 6) or b'tRNS' in data[33:4096]


def materials_of(glb):
    """素材の設定を、UE側で作り直しやすい形で返す。{呼び分けた名前: 設定}

    名前は見ない（知らない名前の素材が来ても、書いてある数字と絵だけで作れるように）。
     kind … solid=ふつう / cut=葉や印刷のように絵の形で切り抜く / see=ガラスのように透ける
    「半透明」と書いてあっても、絵の側に透け具合が入っていれば切り抜きにする（影・Nanite・重なり順のため）。
    """
    out = {}
    tex = glb.json.get('textures', [])
    alpha = {}

    def img(t):
        if not t:
            return None
        s = tex[t['index']]
        return s.get('source', s.get('extensions', {}).get('EXT_texture_webp', {}).get('source'))

    def uv(t):
        q = ((t or {}).get('extensions') or {}).get('KHR_texture_transform') or {}
        return list(q.get('scale', [1, 1])) + list(q.get('offset', [0, 0]))

    def clear(i):
        if i is None:
            return False
        if i not in alpha:
            b, mime, _ = glb.image_bytes(i)
            alpha[i] = has_alpha(b, mime)
        return alpha[i]
    src = list(zip(glb.mat_names, glb.json.get('materials', [])))
    if any('material' not in pr for me in glb.json.get('meshes', []) for pr in me['primitives']):
        src.append((NO_MAT, {}))
    for name, m in src:
        p, ex = m.get('pbrMetallicRoughness', {}), m.get('extensions', {})
        bt, nt, coat = p.get('baseColorTexture'), m.get('normalTexture'), ex.get('KHR_materials_clearcoat', {})
        base, mode = img(bt), m.get('alphaMode', 'OPAQUE')
        kind = 'cut' if mode == 'MASK' or (mode == 'BLEND' and clear(base)) else 'see' if mode == 'BLEND' else 'solid'
        ior = ex.get('KHR_materials_ior', {}).get('ior', 1.5)
        out[name] = {
            'kind': kind, 'color': p.get('baseColorFactor', [1, 1, 1, 1]), 'rough': p.get('roughnessFactor', 1.0), 'metal': p.get('metallicFactor', 1.0 if p else 0.0),
            'base': base, 'orm': img(p.get('metallicRoughnessTexture')), 'normal': img(nt), 'uv': uv(bt or nt), 'bump': (nt or {}).get('scale', 1.0),
            'emissive': m.get('emissiveFactor', [0, 0, 0]), 'emissive_strength': ex.get('KHR_materials_emissive_strength', {}).get('emissiveStrength', 1.0),
            'emissive_tex': img(m.get('emissiveTexture')), 'cutoff': m.get('alphaCutoff', 0.5) if mode == 'MASK' else 0.4, 'two_sided': bool(m.get('doubleSided')),
            'coat': coat.get('clearcoatFactor', 0.0), 'coat_rough': coat.get('clearcoatRoughnessFactor', 0.0),
            'spec': min(1.0, ((ior - 1.0) / (ior + 1.0)) ** 2 / 0.08)}      # UE の Specular は 0.5 が屈折率 1.5
    return out
