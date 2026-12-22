# -*- coding: utf-8 -*-
"""村の地形・道・川・線路・田畑などの形を、data/ の数字から作る。Pythonの標準機能だけで動く。

ここでの座標はすべて web版と同じ「メートル・Yが上・+Xが東・+Zが南」。UEへの変換は ue_pos() / ue_yaw() だけが行う。
"""
import math
import random
import struct
import zlib
from array import array

import basou_glb as G

HALF = 512.0
SURF = dict(grass=0, forest=1, rock=2, dirt=3, gravel=4, asphalt=5, paddy=6, field=7, yard=8, water=9, floor=10, track=11, ballast=12, concrete=13, mud=14)


# ── 座標の変換（証明は tests/test_python.py） ──
def ue_pos(x, y, z):
    """glTF/web (m, Y上, +X東, +Z南) → UE (cm, Z上, X=東, Y=南)。UEのglTF読み込みと同じ並べ替え"""
    return (x * 100.0, z * 100.0, y * 100.0)


def ue_yaw_mesh(ry):
    """glTFのY軸まわりの回転 ry(ラジアン) → 置いた静的メッシュの Yaw(度)。左手系になるので符号が逆"""
    return -math.degrees(ry)


def ue_yaw_facing(heading):
    """「heading を向く」 → 前が+X のUEアクターの Yaw(度)。heading 0 = +Z(南) = UEの +Y"""
    return 90.0 - math.degrees(heading)


def lin(h):
    """'#rrggbb'(見た目の色) → 線形の色"""
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1.0,)


def clamp(x, a, b):
    return a if x < a else b if x > b else x


def smooth(a, b, x):
    t = clamp((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


class Noise:
    """繰り返しのない、なめらかな2次元の乱数(0〜1)"""
    def __init__(self, seed):
        r = random.Random(seed)
        self.p = list(range(256))
        r.shuffle(self.p)
        self.p += self.p
        self.v = [r.random() for _ in range(256)]

    def __call__(self, x, y):
        i, j = math.floor(x), math.floor(y)
        u, v = x - i, y - j
        u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
        p, q = self.p, self.v
        a, b = p[i & 255], p[(i + 1) & 255]
        c, d = j & 255, (j + 1) & 255
        t = q[p[a + c]] * (1 - u) + q[p[b + c]] * u
        w = q[p[a + d]] * (1 - u) + q[p[b + d]] * u
        return t * (1 - v) + w * v

    def fbm(self, x, y, n=3):
        s, a, t = 0.0, 0.5, 0.0
        for _ in range(n):
            s += a * self(x, y)
            t += a
            x, y, a = x * 2.03 + 7.1, y * 2.03 + 3.7, a * 0.5
        return s / t

    def ridge(self, x, y, n=3):
        s, a, t = 0.0, 0.5, 0.0
        for _ in range(n):
            s += a * (1 - abs(self(x, y) * 2 - 1))
            t += a
            x, y, a = x * 2.03 + 5.3, y * 2.03 + 1.9, a * 0.5
        return s / t


# ── PNG（画像） ──
def write_png(path, w, h, data, ch=3):
    def chunk(t, b):
        c = t + b
        return struct.pack('>I', len(b)) + c + struct.pack('>I', zlib.crc32(c) & 0xffffffff)
    row = w * ch
    raw = b''.join(b'\0' + bytes(data[i * row:(i + 1) * row]) for i in range(h))
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, {1: 0, 3: 2, 4: 6}[ch], 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b''))


class Village:
    def __init__(self, world, height_bytes, surface_bytes):
        self.w = world
        hm = world.get('heightmap') or {}
        self.n = int(hm.get('size', 513))
        self.cell = float(hm.get('cell', 2))
        raw = array('H')
        raw.frombytes(height_bytes)
        if struct.pack('=H', 1) != struct.pack('<H', 1):
            raw.byteswap()
        if len(raw) != self.n * self.n:
            raise ValueError('heightmap.bin の大きさが合いません: %d 個（正しくは %d 個）' % (len(raw), self.n * self.n))
        lo, hi = float(hm['min']), float(hm['max'])
        k = (hi - lo) / 65535.0
        self.h = array('f', [lo + v * k for v in raw])
        self.surf = bytes(surface_bytes)
        self.sn = int(math.sqrt(len(self.surf)))
        if self.sn * self.sn != len(self.surf) or not self.sn:
            raise ValueError('surface.bin の大きさが正方形ではありません')
        self.nz = Noise(11)
        self.wire_points = []      # 電柱モデルの、電線を結ぶ点（あれば使う）

    def at(self, x, z):
        n = self.n
        u = clamp((x + HALF) / self.cell, 0.0, n - 1.001)
        v = clamp((z + HALF) / self.cell, 0.0, n - 1.001)
        i, j = int(u), int(v)
        u, v = u - i, v - j
        k = j * n + i
        h = self.h
        return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + n] * (1 - u) + h[k + n + 1] * u) * v

    def normal(self, x, z, e=2.0):
        return G.norm3((self.at(x - e, z) - self.at(x + e, z), 2 * e, self.at(x, z - e) - self.at(x, z + e)))

    def cls(self, x, z):
        i, j = int((x + HALF) * self.sn / 1024.0), int((z + HALF) * self.sn / 1024.0)
        if i < 0 or j < 0 or i >= self.sn or j >= self.sn:
            return SURF['forest']
        return self.surf[j * self.sn + i]

    # ── 地面 ──
    TINT = {8: (1.05, 1.0, .92), 13: (1.62, 1.58, 1.47), 10: (1.62, 1.58, 1.47), 11: (1.18, 1.1, .98), 3: (.95, .92, .86), 14: (.7, .66, .6), 12: (.8, .78, .75)}

    def ground_color(self, x, z):
        """地面の色むら。素材の色に掛ける（0.5 = そのまま）。乾き・湿り・草の濃さをゆるやかに変える"""
        a, b = self.nz.fbm(x / 61.0, z / 61.0, 2), self.nz(x / 337.0 + 3, z / 337.0)
        c = self.cls(x, z)
        t = self.TINT.get(c)
        k = (.72 + .5 * a) * (.86 + .28 * b)
        if t is None:
            t = (1.0, 1.0, 1.0)
            if c == 0:
                d = smooth(.42, .72, b * .55 + a * .45)
                t = (.80 + .36 * d, .95 + .12 * d, .56 + .12 * d)
            elif c == 1:
                t = (.78, .84, .68)
        else:
            k = .85 + .25 * a
        return (clamp(t[0] * k * .5, 0, 1), clamp(t[1] * k * .5, 0, 1), clamp(t[2] * k * .5, 0, 1), 1.0)

    def terrain_tile(self, tx, tz, cells=64):
        """地面を64マスごとに切り出した板。原点は板の北西の角。戻り値 (形, 置く場所x, z)"""
        s = G.Shape()
        p = s.prim('M_Terrain')
        n, c = self.n, self.cell
        x0, z0 = -HALF + tx * cells * c, -HALF + tz * cells * c
        h = self.h
        w = cells + 1
        for j in range(w):
            for i in range(w):
                gi, gj = tx * cells + i, tz * cells + j
                k = gj * n + gi
                x, z = x0 + i * c, z0 + j * c
                p.pos.extend((i * c, h[k], j * c))
                l, r = h[k - 1] if gi else h[k], h[k + 1] if gi < n - 1 else h[k]
                u, d = h[k - n] if gj else h[k], h[k + n] if gj < n - 1 else h[k]
                p.nrm.extend(G.norm3((l - r, 2 * c, u - d)))
                p.uv.extend((x / 2.7, z / 2.7))
                p.col.extend(G.col16(self.ground_color(x, z)))
        for j in range(cells):
            for i in range(cells):
                a = j * w + i
                p.idx.extend((a, a + w, a + 1, a + 1, a + w, a + w + 1))
        return s, x0, z0

    CH = {1: (0, 0), 2: (0, 1), 3: (0, 2), 8: (0, 2), 14: (0, 2), 11: (0, 2), 4: (1, 0), 12: (1, 0), 9: (1, 0), 5: (1, 1), 13: (1, 1), 10: (1, 1), 7: (1, 2), 6: (1, 2)}

    def splat(self):
        """地面の素材の混ぜ具合の絵2枚。0枚目=林床/岩/土、1枚目=砂利/舗装/畑。どれでもない所が草"""
        n = self.sn
        out = (bytearray(n * n * 3), bytearray(n * n * 3))
        sf = self.surf
        tab = [self.CH.get(c) for c in range(256)]
        for j in range(n):
            up, dn = max(0, j - 1) * n, min(n - 1, j + 1) * n
            r = j * n
            for i in range(n):
                c = sf[r + i]
                l, q = max(0, i - 1), min(n - 1, i + 1)
                e, f, g, h = sf[up + i], sf[dn + i], sf[r + l], sf[r + q]
                k = (r + i) * 3
                if c == e == f == g == h:
                    t = tab[c]
                    if t:
                        out[t[0]][k + t[1]] = 255
                else:
                    for v, wt in ((c, 95), (e, 40), (f, 40), (g, 40), (h, 40)):
                        t = tab[v]
                        if t:
                            out[t[0]][k + t[1]] += wt
        return n, out

    def outer(self):
        """村の外の山なみ（歩けない）"""
        nz = Noise(77)
        S = [1, 1.02, 1.05, 1.09, 1.14, 1.2, 1.28, 1.38, 1.5, 1.65, 1.85, 2.1, 2.4, 2.8, 3.3, 3.9, 4.7, 5.6, 6.6]
        M = 128
        ring = []
        for s in range(4):
            for i in range(M):
                t = -HALF + 1024.0 * i / M
                ring.append(((t, -HALF), (HALF, t), (-t, HALF), (-HALF, -t))[s])

        def Y(x, z):
            d = max(abs(x), abs(z)) - HALF
            b = self.at(clamp(x, -HALF, HALF), clamp(z, -HALF, HALF))
            if d <= 0:
                return b
            m = 46 + 150 * nz.ridge(x / 760, z / 760) * smooth(0, 700, d) + 250 * smooth(500, 2300, d) * (.35 + .65 * nz.ridge(x / 1500 + 4, z / 1500, 2)) + 9 * nz(x / 60, z / 60)
            return b + (m - b) * smooth(0, 170, d)
        s = G.Shape()
        p = s.prim('M_Outer')
        for k in S:
            for q in ring:
                x, z = q[0] * k, q[1] * k
                y = self.at(*q) - .3 if k == 1 else Y(x, z)
                e = max(4.0, 9.0 * (k - 1) * 10)
                if k == 1:
                    nr = self.normal(*q)
                else:
                    nr = G.norm3((Y(x - e, z) - Y(x + e, z), 2 * e, Y(x, z - e) - Y(x, z + e)))
                p.pos.extend((x, y, z))
                p.nrm.extend(nr)
                p.uv.extend((x / 9.0, z / 9.0))
                v = .6 + .5 * nz(x / 90, z / 90) + .3 * (nz(x / 23, z / 23) - .5)
                p.col.extend(G.col16((.034 * v, .062 * v, .024 * v, 1)))
        n = len(ring)
        for k in range(len(S) - 1):
            for i in range(n):
                a, b = k * n + i, k * n + (i + 1) % n
                p.idx.extend((a, b, a + n, b, b + n, a + n))
        fix_up(p)
        return s

    # ── 道 ──
    def roads(self):
        """道ごとに1つの帯。白線は少し上に重ねた細い帯（描画の設定に頼らない）"""
        out = []
        bridge = set()
        for b in self.w.get('bridges', []):
            for q in b['pts']:
                bridge.add((b.get('road'), round(q[0], 2), round(q[2], 2)))
        roads = sorted(self.w.get('roads', []), key=lambda r: r['width'])
        for oi, r in enumerate(roads):
            pts = r['pts']
            if len(pts) < 2:
                continue
            hw = r['width'] / 2.0
            lift = .03 + oi * .0015
            s = G.Shape()
            mat = 'M_Road_' + r.get('surface', 'asphalt')
            cols = [(-hw - .3, -.02), (-hw, .012), (-hw * .5, .02), (0, .024), (hw * .5, .02), (hw, .012), (hw + .3, -.02)]
            deck = [(r['id'], round(q[0], 2), round(q[2], 2)) in bridge for q in pts]
            N = [side(pts, i) for i in range(len(pts))]

            def Y(i, o, extra):
                q = pts[i]
                if deck[i]:
                    return q[1] + .02 + extra
                x, z = q[0] + N[i][0] * o, q[2] + N[i][1] * o
                return self.at(x, z) + lift + extra

            def ribbon(mat, cs, dash=None, col=(1, 1, 1, 1), skip=None):
                p = s.prim(mat)
                prev, d = -1, 0.0
                c16 = G.col16(col)
                for i, q in enumerate(pts):
                    if i:
                        d += math.hypot(q[0] - pts[i - 1][0], q[2] - pts[i - 1][2])
                    on = (dash is None or int(d / dash) % 2 == 0) and not (skip and skip(i))
                    k = p.count()
                    for o, e in cs:
                        x, z = q[0] + N[i][0] * o, q[2] + N[i][1] * o
                        p.pos.extend((x, Y(i, o, e), z))
                        p.nrm.extend((0, 1, 0) if deck[i] else self.normal(x, z))
                        p.uv.extend((x / 2.2, z / 2.2))
                        p.col.extend(c16)
                    if prev >= 0 and on:
                        for c in range(len(cs) - 1):
                            a, b, e2, f = prev + c, prev + c + 1, k + c, k + c + 1
                            p.idx.extend((a, b, e2, b, f, e2))
                    prev = k
                fix_up(p)

            tint = 1.0 if r.get('surface') != 'concrete' else 1.0
            ribbon(mat, cols, col=(tint, tint, tint, 1))
            if r.get('surface') == 'asphalt' and r.get('lanes', 1) >= 2:
                # 交差点の中では白線を引かない
                others = [q for q in roads if q is not r]
                cross = [any(near_line(q['pts'], a[0], a[2]) < q['width'] / 2 + .8 for q in others) for a in pts]
                f = lambda i: cross[i]
                ribbon('M_RoadLine', [(-hw + .30, .03), (-hw + .45, .03)], skip=f)
                ribbon('M_RoadLine', [(hw - .45, .03), (hw - .30, .03)], skip=f)
                ribbon('M_RoadLine', [(-.075, .036), (.075, .036)], dash=5.0, skip=f)
            out.append((r['id'], s))
        return out

    # ── 川・水 ──
    def river(self):
        R = self.w.get('river')
        s = G.Shape()
        if not R or len(R.get('pts', [])) < 2:
            return s
        self._ribbon2(s, 'M_River', R['pts'], R['width'] / 2.0 + 5.0, lambda x, z: R['level'], 6.0)
        return s

    def _ribbon2(self, s, mat, pts, hw, y, uvs, col=(1, 1, 1, 1)):
        p = s.prim(mat)
        prev, d = -1, 0.0
        for i, q in enumerate(pts):
            n = side([(a[0], 0, a[1]) for a in (pts[max(0, i - 1)], q, pts[min(len(pts) - 1, i + 1)])], 1)
            if i:
                d += math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1])
            k = p.count()
            for o in (-hw, 0, hw):
                x, z = q[0] + n[0] * o, q[1] + n[1] * o
                p.pos.extend((x, y(x, z), z))
                p.nrm.extend((0, 1, 0))
                p.uv.extend((o / uvs, d / uvs))
                p.col.extend(G.col16(col))
            if prev >= 0:
                for c in range(2):
                    a, b, e, f = prev + c, prev + c + 1, k + c, k + c + 1
                    p.idx.extend((a, b, e, b, f, e))
            prev = k
        fix_up(p)

    def fields(self):
        """田の水面、畑のうね、茶の列、あぜ"""
        s = G.Shape()
        soil, tea, ridge = (.30, .22, .15, 1), (.045, .10, .022, 1), (.26, .21, .13, 1)
        for f in self.w.get('fields', []):
            q = f['poly']
            if len(q) != 4:
                continue
            a, b, c, d = [(v[0], v[1]) for v in q]
            y = f.get('level', 0)
            U, V = math.hypot(b[0] - a[0], b[1] - a[1]), math.hypot(d[0] - a[0], d[1] - a[1])

            def P(u, v, h=0.0):
                x = a[0] + (b[0] - a[0]) * u / U + (d[0] - a[0]) * v / V
                z = a[1] + (b[1] - a[1]) * u / U + (d[1] - a[1]) * v / V
                return (x, h, z)
            if f['type'] == 'paddy':
                w = [P(.25, .25, y + .06), P(U - .25, .25, y + .06), P(U - .25, V - .25, y + .06), P(.25, V - .25, y + .06)]
                top_quad(s, 'M_Paddy', w, (1, 1, 1, 1), [(p_[0] / 3.0, p_[2] / 3.0) for p_ in w])
                for m0, m1 in ((P(0, 0), P(U, 0)), (P(U, 0), P(U, V)), (P(U, V), P(0, V)), (P(0, V), P(0, 0))):
                    self._bank(s, m0, m1, y, ridge)
                continue
            if f['type'] != 'field':
                continue
            sp = 1.85 if f.get('crop') == 'tea' else 1.0
            n = int((U - 1.0) / sp)
            for r in range(n):
                u = .5 + (r + .5) * sp + (U - 1.0 - n * sp) / 2
                if f.get('crop') == 'tea':
                    self._row(s, 'M_Hedge', P, u, V, .62, .78, tea, y, True)
                else:
                    self._row(s, 'M_Soil', P, u, V, .38, .17, soil, y, False)
        return s

    def _bank(self, s, a, b, y, col):
        L = math.hypot(b[0] - a[0], b[2] - a[2])
        if L < .5:
            return
        dx, dz = (b[0] - a[0]) / L, (b[2] - a[2]) / L
        s.box('M_Soil', (a[0] + b[0]) / 2, y + .05, (a[2] + b[2]) / 2, .22, .14, L / 2 + .2, math.atan2(dx, dz), col)

    def _row(self, s, mat, P, u, V, hw, h, col, y0, rounded):
        """うね・茶の列。かまぼこ形を、地面に沿わせて伸ばす"""
        sec = [(-1, 0), (-.92, .62), (-.55, .96), (0, 1.04), (.55, .96), (.92, .62), (1, 0)] if rounded else [(-1, 0), (-.6, 1), (.6, 1), (1, 0)]
        p = s.prim(mat)
        m = max(1, int((V - 1.4) / 2.4))
        prev = -1
        for i in range(m + 1):
            v = .7 + (V - 1.4) * i / m
            e = .78 if rounded and i in (0, m) else 1.0
            jit = 1 + .10 * (self.nz(u * 3.1 + v, v * 2.3) - .5) if rounded else 1.0
            k = p.count()
            for j, (sx, sy) in enumerate(sec):
                x, _, z = P(u + sx * hw * e * jit, v)
                yy = self.at(x, z) if abs(sx) == 1 else max(self.at(x, z), y0)
                q = sec[min(len(sec) - 1, j + 1)]
                r = sec[max(0, j - 1)]
                t = P(u + 1, v)
                o = P(u, v)
                nx, nz = t[0] - o[0], t[2] - o[2]
                a, b = -(q[1] - r[1]) * h, (q[0] - r[0]) * hw
                l = math.hypot(a, b) or 1
                p.pos.extend((x, yy - (.05 if sy == 0 else 0) + sy * h * e * jit, z))
                p.nrm.extend((nx * a / l, b / l, nz * a / l))
                p.uv.extend((j * .3, v / 1.2))
                c = .8 + .45 * self.nz(x * 1.7, z * 1.7)
                p.col.extend(G.col16((col[0] * c, col[1] * c, col[2] * c, 1)))
            if prev >= 0:
                for j in range(len(sec) - 1):
                    p.idx.extend((prev + j, k + j, prev + j + 1, prev + j + 1, k + j, k + j + 1))
            prev = k
        fix_out(p, k0=0)

    def crop_instances(self):
        """作物の並び。{モデルID: [[x,y,z,ry,scale],…]}"""
        rng = random.Random(5)
        out = {}
        for f in self.w.get('fields', []):
            q = f['poly']
            if len(q) != 4:
                continue
            a, b, d = q[0], q[1], q[3]
            U, V = math.hypot(b[0] - a[0], b[1] - a[1]), math.hypot(d[0] - a[0], d[1] - a[1])
            y, crop = f.get('level', 0), f.get('crop')

            def P(u, v):
                return (a[0] + (b[0] - a[0]) * u / U + (d[0] - a[0]) * v / V, a[1] + (b[1] - a[1]) * u / U + (d[1] - a[1]) * v / V)
            ry = math.atan2(b[0] - a[0], b[1] - a[1]) - math.pi / 2
            if f['type'] == 'paddy':
                nu, nv = int((U - .9) / 2.0), int((V - .9) / 2.0)
                for i in range(nu):
                    for j in range(nv):
                        su, sv = (U - .9) / nu, (V - .9) / nv
                        x, z = P(.45 + (i + .5) * su, .45 + (j + .5) * sv)
                        out.setdefault('rice_patch', []).append([x, y + .04, z, ry + (math.pi if rng.random() < .5 else 0), .97 + rng.random() * .1])
            elif crop in ('cabbage', 'daikon', 'negi'):
                m, sp = {'cabbage': ('cabbage', .6), 'daikon': ('daikon_plant', .45), 'negi': ('negi', .24)}[crop]
                n = int(U - 1.0)
                for r in range(n):
                    u = .5 + (r + .5) + (U - 1.0 - n) / 2
                    for i in range(int((V - 1.6) / sp)):
                        x, z = P(u + (rng.random() - .5) * .06, .8 + (i + .5) * sp)
                        out.setdefault(m, []).append([x, max(self.at(x, z), y) + .15, z, rng.random() * 6.28, .85 + rng.random() * .3])
        return out

    def grass_instances(self, step=3.2):
        """草むら。草地の升目だけに置く。{(区画x,区画z): [[x,y,z,ry,scale],…]}"""
        rng = random.Random(9)
        out = {}
        n = int(1000 / step)
        for j in range(n):
            for i in range(n):
                x, z = -500 + (i + rng.random()) * step, -500 + (j + rng.random()) * step
                if self.cls(x, z) != 0 or any(self.cls(x + a, z + b) not in (0, 1) for a, b in ((-1.5, 0), (1.5, 0), (0, -1.5), (0, 1.5))):
                    continue
                if self.normal(x, z)[1] < .82 or self.nz(x / 17, z / 17) < .22:
                    continue
                out.setdefault((int((x + HALF) // 128), int((z + HALF) // 128)), []).append([x, self.at(x, z) - .03, z, rng.random() * 6.28, .75 + rng.random() * .6])
        return out

    # ── 橋・線路・石段・坑口・電線・柵・滝 ──
    def structures(self):
        """歩いてぶつかれる構造物（当たり判定あり）"""
        s = G.Shape()
        C1, C2, ST, DK, GR = lin('#a9a69c'), lin('#8d8a80'), lin('#8fa3a0'), lin('#2a2a28'), lin('#8f8d84')
        B = lambda *a, **k: s.box('M_Struct', *a, **k)
        for b in self.w.get('bridges', []):
            pts, hw = b['pts'], b['width'] / 2.0 + (.4 if b.get('rail') else .75)
            for i in range(len(pts) - 1):
                a, c = pts[i], pts[i + 1]
                l = math.hypot(c[0] - a[0], c[2] - a[2]) or .01
                ry = math.atan2(c[0] - a[0], c[2] - a[2])
                x, y, z = (a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2
                nx, nz = math.cos(ry), -math.sin(ry)
                B(x, y - .36, z, hw, .36, l / 2 + .03, ry, col=C2)
                if not b.get('rail'):
                    for k in (-1, 1):
                        X, Z = x + nx * k * (hw - .17), z + nz * k * (hw - .17)
                        B(X, y + .1, Z, .17, .12, l / 2 + .03, ry, col=C1)
                        B(X, y + .68, Z, .055, .46, .055, ry, col=ST)
                        for h in (.55, .85, 1.14):
                            B(X, y + h, Z, .04, .035, l / 2 + .02, ry, col=ST)
                if 1 < i < len(pts) - 3 and i % 5 == 3:
                    g = self.at(x, z)
                    if y - .7 > g:
                        B(x, (g + y - .7) / 2, z, hw * .8, (y - .7 - g) / 2 + .3, .5, ry, col=C2)
        S = self.w.get('stairs')
        for S in ([S] if isinstance(S, dict) else S or []):
            ax, az, bx, bz = S['a'][0], S['a'][1], S['b'][0], S['b'][1]
            L = math.hypot(bx - ax, bz - az)
            ux, uz = (bx - ax) / L, (bz - az) / L
            ry, n = math.atan2(ux, uz), max(1, round(L / .42))
            for i in range(n):
                t = (i + .5) * L / n
                x, z = ax + ux * t, az + uz * t
                g = .82 + .3 * ((i * 37 % 11) / 11.0)
                B(x, self.at(x + ux * .1, z + uz * .1) - .15, z, S['width'] / 2, .22, L / n * .56, ry, col=(GR[0] * g, GR[1] * g, GR[2] * g, 1))
            for sd in (-1, 1):
                for i in range(int(L) + 1):
                    x, z = ax + ux * (i + .5) + uz * sd * (S['width'] / 2 + .2), az + uz * (i + .5) - ux * sd * (S['width'] / 2 + .2)
                    B(x, self.at(x, z), z, .18, .3, .55, ry, col=C2)
        for p in self.w.get('portals', []):
            h, hw = p['heading'], p['width'] / 2.0
            top, y = (5.4 if p.get('kind') == 'rail' else 5.2), p['y'] - .1
            fx, fz, rx, rz = math.sin(h), math.cos(h), math.cos(h), -math.sin(h)
            for k in (-1, 1):
                B(p['x'] + rx * k * (hw + 2.5) - fx * 3, y + 4.2, p['z'] + rz * k * (hw + 2.5) - fz * 3, 2.5, 5.2, 3.6, h, col=C1)
            B(p['x'] - fx * 3, y + top + 1.9, p['z'] - fz * 3, hw + .1, 1.9, 3.6, h, col=C1)
            B(p['x'] + fx * .3, y + top + 3.6, p['z'] + fz * .3, hw + 5.2, .25, .9, h, col=C2)
            s.box('M_Dark', p['x'] - fx * 6, y + top / 2, p['z'] - fz * 6, hw + .5, top / 2 + .5, .2, h, col=DK)
        T = self.w.get('racetrack')
        if T:
            W = lin('#e9e8e2')
            per = 2 * math.pi * T['r'] + 4 * T['straight']
            half = T['width'] / 2.0 + .35
            for sd in (-1, 1):
                n = round(per / 2.6)
                pv = None
                for i in range(n + 1):
                    x, z, _ = track_point(T, i / float(n), sd * half)
                    if sd > 0 and pv and abs(z - T['finish']['z']) < 9 and x > T['cx']:
                        pv = None      # 観客席側の入口
                        continue
                    B(x, T['y'] + .5, z, .04, .55, .04, 0, col=W)
                    if pv:
                        l = math.hypot(x - pv[0], z - pv[1])
                        B((x + pv[0]) / 2, T['y'] + 1.05, (z + pv[1]) / 2, .045, .05, l / 2 + .02, math.atan2(x - pv[0], z - pv[1]), col=W)
                    pv = (x, z)
            for o in (-half - .5, half + .5):
                B(T['finish']['x'] + o, T['y'] + 2.2, T['finish']['z'], .08, 2.2, .08, 0, col=lin('#d9d6cc'))
                B(T['finish']['x'] + o, T['y'] + 4.6, T['finish']['z'], .38, .38, .03, 0, col=lin('#c8392c'))
        cave = (self.w.get('hidden') or {}).get('cave')
        if cave:
            self._cave(s, cave)
        return s

    def _cave(self, s, C):
        fs, fc, L = math.sin(C['heading']), math.cos(C['heading']), 15.0
        nz = Noise(31)

        def at(a, t, r):
            n = 1 + (nz(a * 1.7 + r, t * 5 + r * 3) - .5) * .5
            x, y, z = math.cos(a) * r * n * 1.05, math.sin(a) * r * n, 1.5 - t * L
            return (C['x'] + x * fc + z * fs, C['y'] - .4 + y, C['z'] - x * fs + z * fc)
        N, M = 14, 12
        p = s.prim('M_Rock')
        for inside in (True, False):
            k0 = p.count()
            for j in range(M + 1):
                t = j / float(M)
                r = (2.9 - t * 1.2) * (1 - (t - .93) * 13 if t > .93 else 1) if inside else (4.7 + math.sin(t * 3.1) * 1.8) * (1 - (t - .85) * 5 if t > .85 else 1)
                for i in range(N + 1):
                    a = i / float(N) * math.pi
                    q = at(a, t, r)
                    c = at(a, t, 0.0)
                    d = G.norm3([(q[e] - c[e]) * (-1 if inside else 1) for e in range(3)])
                    p.pos.extend(q)
                    p.nrm.extend(d)
                    p.uv.extend((a * r / 3.0, t * L / 3.0))
                    v = .5 + .5 * nz(q[0], q[2])
                    p.col.extend(G.col16((.20 * v, .19 * v, .16 * v, 1)))
            for j in range(M):
                for i in range(N):
                    a, b, c, d = k0 + j * (N + 1) + i, k0 + j * (N + 1) + i + 1, k0 + (j + 1) * (N + 1) + i, k0 + (j + 1) * (N + 1) + i + 1
                    tri_like(p, a, b, c)
                    tri_like(p, b, d, c)

    def decor(self):
        """ぶつからない飾り（線路・電線・用水路・滝・苔石のふち）"""
        s = G.Shape()
        RU, SH, WD, C1, BK = lin('#6d4a35'), lin('#b8bcbd'), lin('#5b4a3c'), lin('#a9a69c'), lin('#15171a')
        B = lambda *a, **k: s.box('M_Struct', *a, **k)
        R = self.w.get('railway')
        cr = self.w.get('crossings') or []
        if R:
            y, acc = R['y'], 0.0
            pts = [p for p in R['pts'] if abs(p[0]) <= 474]
            for a, b in zip(pts, pts[1:]):
                l = math.hypot(b[0] - a[0], b[1] - a[1]) or .01
                dx, dz = (b[0] - a[0]) / l, (b[1] - a[1]) / l
                ry, x, z = math.atan2(dx, dz), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
                for k in (-1, 1):
                    B(x - dz * k * .535, y + .02, z + dx * k * .535, .034, .085, l / 2 + .01, ry, col=RU)
                    B(x - dz * k * .535, y + .107, z + dx * k * .535, .03, .006, l / 2 + .01, ry, col=SH)
                while acc < l:
                    X, Z = a[0] + dx * acc, a[1] + dz * acc
                    acc += .68
                    if not any(math.hypot(c['x'] - X, c['z'] - Z) < 4.6 for c in cr):
                        B(X, y - .12, Z, 1.05, .07, .1, ry, col=WD)
                acc -= l
            for c in cr:
                for o in (-1.25, 0, 1.25):
                    B(c['x'], y + .02, c['z'] + o * .73, c['width'] / 2 + .6, .075, .31, 0, col=C1)
        PH = (self.w.get('sizes') or {}).get('denchu', [2, 10, .4])[1]
        top = PH - .55

        def wire(A, Bp, sag, seg=8):
            pv = None
            for i in range(seg + 1):
                t = i / float(seg)
                q = [A[k] + (Bp[k] - A[k]) * t for k in range(3)]
                q[1] -= 4 * sag * t * (1 - t)
                if pv:
                    d = [q[k] - pv[k] for k in range(3)]
                    l = math.hypot(d[0], d[2]) or .01
                    nx, nz = -d[2] / l * .011, d[0] / l * .011
                    for off in ((nx, 0, nz), (0, .011, 0)):
                        s.quad('M_Wire', [pv[k] - off[k] for k in range(3)], [q[k] - off[k] for k in range(3)], [q[k] + off[k] for k in range(3)], [pv[k] + off[k] for k in range(3)], col=BK)
                pv = q
        for l in self.w.get('poles', []):
            for a, b in zip(l['pts'], l['pts'][1:]):
                L = math.hypot(b[0] - a[0], b[2] - a[2])
                if L > 75:
                    continue
                ha, hb = (a[3] if len(a) > 3 else 0), (b[3] if len(b) > 3 else 0)
                for o, y, e in (self.wire_points or ((-.62, top, 0), (0, top + .12, 0), (.62, top, 0), (.1, top - 1.9, 0))):
                    wire((a[0] + math.cos(ha) * o + math.sin(ha) * e, a[1] + y, a[2] - math.sin(ha) * o + math.cos(ha) * e), (b[0] + math.cos(hb) * o + math.sin(hb) * e, b[1] + y, b[2] - math.sin(hb) * o + math.cos(hb) * e), L * .022)
        for d in self.w.get('drops', []):
            wire((d[0], d[1] + PH - 10, d[2]), (d[3], d[4], d[5]), .45, 6)
        for L in self.w.get('ditches', []):
            for a, b in zip(L, L[1:]):
                l = math.hypot(b[0] - a[0], b[1] - a[1])
                if l < .05:
                    continue
                dx, dz = (b[0] - a[0]) / l, (b[1] - a[1]) / l
                ry, x, z = math.atan2(dx, dz), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
                y = self.at(x, z)
                for k in (-1, 1):
                    B(x - dz * k * .4, y + .02, z + dx * k * .4, .1, .07, l / 2 + .04, ry, col=C1)
                w = []
                for q in (a, b):
                    for k in (-1, 1):
                        w.append((q[0] - dz * k * .31, self.at(q[0], q[1]) + .035, q[1] + dx * k * .31))
                top_quad(s, 'M_River', [w[0], w[1], w[3], w[2]], (1, 1, 1, 1), [(0, 0), (.3, 0), (.3, l / 3), (0, l / 3)])
        F = (self.w.get('hidden') or {}).get('waterfall')
        if F:
            fs, fc = math.sin(F['heading']), math.cos(F['heading'])

            def W(x, y, z):
                return (F['x'] + x * fc + z * fs, y, F['z'] - x * fs + z * fc)
            y0 = F['y'] - .25
            pr = s.prim('M_River')
            k0 = pr.count()
            for i in range(25):
                a = i / 24.0 * 2 * math.pi
                r = 0 if i == 24 else 3.6
                q = W(math.cos(a) * r * 1.25, y0, 3 + math.sin(a) * r)
                pr.pos.extend(q)
                pr.nrm.extend((0, 1, 0))
                pr.uv.extend((q[0] / 3, q[2] / 3))
                pr.col.extend(G.col16((1, 1, 1, 1)))
            for i in range(24):
                tri_like(pr, k0 + 24, k0 + i, k0 + (i + 1) % 24)
            htop = max(self.at(*(W(0, 0, -z)[::2])) for z in (2, 4, 6, 8))
            if htop > y0 + 1.5:
                for z in (.0, .18):
                    a, b, c, d = W(-1.1, y0, z), W(1.1, y0, z), W(.8, htop + .1, -1.6 + z), W(-.8, htop + .1, -1.6 + z)
                    s.quad('M_Falls', a, b, c, d, uv=((0, 0), (1, 0), (1, 3), (0, 3)))
        return s

    # ── 地図の絵 ──
    MAP = {0: '#7d9a52', 1: '#46693a', 2: '#8b8778', 3: '#b39a6e', 4: '#b8b2a2', 5: '#6f7276', 6: '#8fb35a', 7: '#a98b5c', 8: '#c0ad84', 9: '#4f86a8', 10: '#9c9486', 11: '#c79f69', 12: '#8a8178', 13: '#aeaba2', 14: '#86704e'}

    def minimap(self, n=1024):
        im = bytearray(n * n * 3)
        pal = [tuple(int(self.MAP.get(c, '#7d9a52')[i:i + 2], 16) for i in (1, 3, 5)) for c in range(256)]
        st = 1024.0 / n
        N, h = self.n, self.h
        for j in range(n):
            z = -HALF + (j + .5) * st
            gj = min(N - 2, int((z + HALF) / self.cell)) * N
            sj = min(self.sn - 1, int((z + HALF) * self.sn / 1024.0)) * self.sn
            for i in range(n):
                x = (i + .5) * st
                k = gj + min(N - 2, int(x / self.cell))
                sh = 1 + clamp((h[k + 1] - h[k]) * .09 + (h[k + N] - h[k]) * .09, -.32, .28)
                c = pal[self.surf[sj + min(self.sn - 1, int(x * self.sn / 1024.0))]]
                q = (j * n + i) * 3
                im[q], im[q + 1], im[q + 2] = min(255, int(c[0] * sh)), min(255, int(c[1] * sh)), min(255, int(c[2] * sh))

        def disc(x, z, r, c):
            for jj in range(max(0, int((z - r + HALF) / st)), min(n, int((z + r + HALF) / st) + 1)):
                for ii in range(max(0, int((x - r + HALF) / st)), min(n, int((x + r + HALF) / st) + 1)):
                    if ((ii + .5) * st - HALF - x) ** 2 + ((jj + .5) * st - HALF - z) ** 2 <= r * r:
                        q = (jj * n + ii) * 3
                        im[q:q + 3] = bytes(c)
        for p in (self.w.get('river') or {}).get('pts', []):
            disc(p[0], p[1], self.w['river']['width'] / 2, (79, 134, 168))
        for edge, up in ((1.1, (74, 74, 70)), (0, (236, 230, 214))):
            for r in sorted(self.w.get('roads', []), key=lambda r: r['width']):
                for p in r['pts']:
                    disc(p[0], p[2], max(1.3, r['width'] / 2 + .2) + edge, up)
        for p in self.w.get('railway', {}).get('pts', []):
            disc(p[0], p[1], 1.2, (60, 58, 62))
        for p in self.w.get('plots', []):
            sz = (self.w.get('sizes') or {}).get(p.get('model'), [8, 5, 8])
            c, s = math.cos(p['heading']), math.sin(p['heading'])
            for j in range(int(sz[2] / st) * 2 + 1):
                for i in range(int(sz[0] / st) * 2 + 1):
                    a, b = -sz[0] / 2 + i * st / 2, -sz[2] / 2 + j * st / 2
                    X, Z = int((p['x'] + a * c + b * s + HALF) / st), int((p['z'] - a * s + b * c + HALF) / st)
                    if 0 <= X < n and 0 <= Z < n:
                        q = (Z * n + X) * 3
                        im[q:q + 3] = bytes((112, 74, 62))
        return n, im


# ── 小さな部品 ──
def side(pts, i):
    """道の進行方向に対する真横の向き（x,z）"""
    a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
    l = math.hypot(b[0] - a[0], b[2] - a[2]) or 1.0
    return (-(b[2] - a[2]) / l, (b[0] - a[0]) / l)


def near_line(pts, x, z):
    best = 1e18
    for a, b in zip(pts, pts[1:]):
        dx, dz = b[0] - a[0], b[2] - a[2]
        l = dx * dx + dz * dz or 1e-9
        t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / l, 0, 1)
        d = (a[0] + dx * t - x) ** 2 + (a[2] + dz * t - z) ** 2
        if d < best:
            best = d
    return math.sqrt(best)


def track_point(T, s, lane=0.0):
    r, hs = T['r'] + lane, T['straight']
    d = (s % 1) * (4 * hs + 2 * math.pi * T['r'])
    if d < 2 * hs:
        return T['cx'] + r, T['cz'] + hs - d, math.pi
    d -= 2 * hs
    arc = math.pi * T['r']
    if d < arc:
        a = d / T['r']
        return T['cx'] + math.cos(a) * r, T['cz'] - hs - math.sin(a) * r, math.pi + a
    d -= arc
    if d < 2 * hs:
        return T['cx'] - r, T['cz'] - hs + d, 0.0
    a = (d - 2 * hs) / T['r']
    return T['cx'] - math.cos(a) * r, T['cz'] + hs + math.sin(a) * r, a


def _cross(p, a, b, c):
    q = p.pos
    a, b, c = a * 3, b * 3, c * 3
    u = (q[b] - q[a], q[b + 1] - q[a + 1], q[b + 2] - q[a + 2])
    v = (q[c] - q[a], q[c + 1] - q[a + 1], q[c + 2] - q[a + 2])
    return (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])


def fix_up(p):
    """三角形の表をすべて上に向ける"""
    ix = p.idx
    for i in range(0, len(ix), 3):
        if _cross(p, ix[i], ix[i + 1], ix[i + 2])[1] < 0:
            ix[i + 1], ix[i + 2] = ix[i + 2], ix[i + 1]


def tri_like(p, a, b, c):
    """三角形の表を、頂点の法線と同じ側に向けて足す"""
    n = _cross(p, a, b, c)
    m = p.nrm
    d = sum(n[e] * (m[a * 3 + e] + m[b * 3 + e] + m[c * 3 + e]) for e in range(3))
    p.idx.extend((a, b, c) if d >= 0 else (a, c, b))


def fix_out(p, k0=0):
    ix = p.idx
    # 直前に足した分だけ直せばよいが、同じ形を2度直しても結果は変わらない。長い形では末尾から遡って正しい所で止める
    i = len(ix) - 3
    m = p.nrm
    while i >= k0:
        a, b, c = ix[i], ix[i + 1], ix[i + 2]
        n = _cross(p, a, b, c)
        if sum(n[e] * (m[a * 3 + e] + m[b * 3 + e] + m[c * 3 + e]) for e in range(3)) < 0:
            ix[i + 1], ix[i + 2] = c, b
            i -= 3
        else:
            break


def top_quad(s, mat, q, col, uv):
    p = s.prim(mat)
    k = p.count()
    for v, t in zip(q, uv):
        p.pos.extend(v)
        p.nrm.extend((0, 1, 0))
        p.uv.extend(t)
        p.col.extend(G.col16(col))
    tri_like(p, k, k + 1, k + 2)
    tri_like(p, k, k + 2, k + 3)


def blades(mat, size, clumps, per, h, w, base, tip, seed, jitter=.12):
    """草・稲のかたまり。size m四方に clumps×clumps 株、1株 per 枚の葉"""
    s = G.Shape()
    p = s.prim(mat)
    r = random.Random(seed)
    for i in range(clumps):
        for j in range(clumps):
            cx, cz = (i + .5) / clumps * size - size / 2 + (r.random() - .5) * jitter, (j + .5) / clumps * size - size / 2 + (r.random() - .5) * jitter
            for k in range(per):
                a, hh, lean = r.random() * 6.283, h * (.7 + r.random() * .5), .12 + r.random() * .3
                dx, dz = math.cos(a), math.sin(a)
                k0 = p.count()
                ox, oz = cx + (r.random() - .5) * .08, cz + (r.random() - .5) * .08
                for t, ww in ((0, w), (.55, w * .8), (1, 0)):
                    b = lean * hh * t * t
                    v = .8 + r.random() * .1
                    col = G.col16([(base[e] + (tip[e] - base[e]) * t) * v for e in range(3)] + [1])
                    for sd in ((-1, 1) if ww else (0,)):
                        p.pos.extend((ox + dx * b - dz * ww * sd, hh * t, oz + dz * b + dx * ww * sd))
                        p.nrm.extend(G.norm3((dx * .35, 1, dz * .35)))
                        p.uv.extend((sd * .5 + .5, t))
                        p.col.extend(col)
                p.idx.extend((k0, k0 + 1, k0 + 2, k0 + 1, k0 + 3, k0 + 2, k0 + 2, k0 + 3, k0 + 4))
    return s


TREES = ('sugi', 'matsu', 'broadleaf_a', 'broadleaf_b', 'sakura', 'take', 'persimmon')


def placeholder(mid, size):
    """まだ届いていないモデルの代わり。大きさだけ本物に合わせる"""
    s = G.Shape()
    w, h, d = [max(.05, float(v)) for v in (size or [1, 1, 1])]
    if mid in TREES:
        s.box('M_Struct', 0, h * .25, 0, max(.06, w * .03), h * .25, max(.06, w * .03), 0, lin('#5b4636'))
        c = lin('#d9a4b0' if mid == 'sakura' else '#3f5f2c' if mid != 'take' else '#6c8a3c')
        n = 8
        for k in range(3):
            y0, y1, r = h * (.22 + k * .22), h * min(1, .62 + k * .19), w * .5 * (1 - k * .24)
            for i in range(n):
                a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
                s.quad('M_Struct', (math.cos(b) * r, y0, math.sin(b) * r), (math.cos(a) * r, y0, math.sin(a) * r), (math.cos(a) * r * .1, y1, math.sin(a) * r * .1), (math.cos(b) * r * .1, y1, math.sin(b) * r * .1), col=c)
    else:
        s.box('M_Struct', 0, h / 2, 0, w / 2, h / 2, d / 2, 0, lin('#a89f8c'))
    return s


def probe():
    """軸と単位の確かめ用。x方向1m・y方向2m・z方向3m の箱（glTF軸）"""
    s = G.Shape()
    s.box('M_Struct', .5, 1.0, 1.5, .5, 1.0, 1.5)
    return s
