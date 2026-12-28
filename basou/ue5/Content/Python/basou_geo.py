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
SURF = dict(grass=0, forest=1, rock=2, dirt=3, gravel=4, asphalt=5, paddy=6, field=7, yard=8, water=9, floor=10, track=11, ballast=12, concrete=13, mud=14, sand=15, wetrock=16, pebble=17)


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
    def __init__(self, world, height_bytes, surface_bytes, outer_bytes=None):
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
        self._walls = None
        self.wire_points = []      # 電柱モデルの、電線を結ぶ点（あれば使う）
        # 村の外の地形: 頭の4つ = 1辺の点の数・点の間隔(m)・-最低×16・(最高-最低)×16、続けて高さ
        self.o = None
        if outer_bytes:
            o = array('H')
            o.frombytes(outer_bytes)
            if struct.pack('=H', 1) != struct.pack('<H', 1):
                o.byteswap()
            if len(o) != 4 + o[0] * o[0]:
                raise ValueError('outer.bin の大きさが合いません')
            self.o = o

    def at(self, x, z):
        n = self.n
        u = clamp((x + HALF) / self.cell, 0.0, n - 1.001)
        v = clamp((z + HALF) / self.cell, 0.0, n - 1.001)
        i, j = int(u), int(v)
        u, v = u - i, v - j
        k = j * n + i
        h = self.h
        # 地面の升目は u+v=1 の斜めで2枚の三角に割ってある（Web版・C++・見えている地面とも同じ）
        a, b, c, d = h[k], h[k + 1], h[k + n], h[k + n + 1]
        return a + (b - a) * u + (c - a) * v if u + v <= 1 else d + (c - d) * (1 - u) + (b - d) * (1 - v)

    def normal(self, x, z, e=2.0):
        return G.norm3((self.at(x - e, z) - self.at(x + e, z), 2 * e, self.at(x, z - e) - self.at(x, z + e)))

    def cls(self, x, z):
        i, j = int((x + HALF) * self.sn / 1024.0), int((z + HALF) * self.sn / 1024.0)
        if i < 0 or j < 0 or i >= self.sn or j >= self.sn:
            return SURF['forest']
        return self.surf[j * self.sn + i]

    # ── 地面 ──
    CELLS = 128

    def terrain_tile(self, tx, tz, cells=CELLS):
        """地面を cells 升ごとに切り出した板。原点は板の北西の角。戻り値 (形, 置く場所x, z)
        色や種類は素材が世界の位置から決めるので、形は高さと向きだけを持つ。向きは板をまたいで計算するので継ぎ目が出ない。
        用水路の通る升だけは、底を見せるために抜ける素材(M_TerrainCut)にする"""
        s = G.Shape()
        p, q = s.prim('M_Terrain'), s.prim('M_TerrainCut')
        n, c, h = self.n, self.cell, self.h
        gi0, gj0 = tx * cells, tz * cells
        x0, z0 = -HALF + gi0 * c, -HALF + gj0 * c
        w = cells + 1
        used, at = array('i', [-1]) * (w * w), []
        white = G.col16((1, 1, 1, 1))

        def add(pr, i, j):
            gi, gj = gi0 + i, gj0 + j
            k = gj * n + gi
            pr.pos.extend((i * c, h[k], j * c))
            l, r = h[k - 1] if gi else h[k], h[k + 1] if gi < n - 1 else h[k]
            u, d = h[k - n] if gj else h[k], h[k + n] if gj < n - 1 else h[k]
            pr.nrm.extend(G.norm3(((l - r) / (1 if 0 < gi < n - 1 else .5), 2 * c, (u - d) / (1 if 0 < gj < n - 1 else .5))))
            pr.uv.extend(((x0 + i * c + HALF) / 1024.0, (z0 + j * c + HALF) / 1024.0))
            pr.col.extend(white)
            return pr.count() - 1
        for j in range(w):
            for i in range(w):
                add(p, i, j)
        cut = self.ditch_cells()
        for j in range(cells):
            for i in range(cells):
                if (gi0 + i, gj0 + j) in cut:
                    ids = []
                    for a, b in ((0, 0), (1, 0), (0, 1), (1, 1)):
                        k = (j + b) * w + i + a
                        if used[k] < 0:
                            used[k] = add(q, i + a, j + b)
                        ids.append(used[k])
                    a, b, d, e = ids
                    q.idx.extend((a, d, b, b, d, e))
                else:
                    a = j * w + i
                    p.idx.extend((a, a + w, a + 1, a + 1, a + w, a + w + 1))
        return s, x0, z0

    def ditch_near(self, reach):
        """用水路の中心線からの距離 {(升x,升z): m}（1m升の真ん中で測る。reach m まで）。端の外は少し遠く数える"""
        out = {}
        for L in self.w.get('ditches', []):
            for i in range(len(L) - 1):
                a, b = L[i], L[i + 1]
                dx, dz = b[0] - a[0], b[1] - a[1]
                l2 = dx * dx + dz * dz or 1e-9
                for z in range(math.floor(min(a[1], b[1]) - reach), math.floor(max(a[1], b[1]) + reach) + 1):
                    for x in range(math.floor(min(a[0], b[0]) - reach), math.floor(max(a[0], b[0]) + reach) + 1):
                        px, pz = x + .5 - a[0], z + .5 - a[1]
                        t0 = (px * dx + pz * dz) / l2
                        t = clamp(t0, 0, 1)
                        d = math.hypot(px - dx * t, pz - dz * t) + (.4 if (i == 0 and t0 < 0) or (i == len(L) - 2 and t0 > 1) else 0)
                        k = (x + int(HALF), z + int(HALF))
                        if d < reach and d < out.get(k, 1e9):
                            out[k] = d
        return out

    def ditch_cells(self):
        if not hasattr(self, '_cut'):
            c = self.cell
            self._cut = {(int((i + .5) / c), int((j + .5) / c)) for i, j in self.ditch_near(1.9)}
        return self._cut

    # 地表の種類 → 重みの図の (何枚目, 何色目)。並びは basou_hlsl.py の a0 a1 a2（Web版 terrain.js の CH と同じ）
    CH = {1: 0, 2: 1, 3: 2, 8: 2, 14: 2, 11: 3, 4: 4, 12: 4, 5: 5, 7: 6, 13: 7, 10: 7, 15: 8, 16: 9, 9: 10, 17: 10, 6: 11}

    def splat(self):
        """地面の種類の重みの図3枚(赤緑青と透明度で4種ずつ)。どれでもない所が草。
        透明度が0の点は読み込みで色を塗り替えられることがあるので、最低1にする"""
        n, sf = self.sn, self.surf
        out = [bytearray(n * n * 4) for _ in range(3)]
        for o in out:
            o[3::4] = b'\1' * (n * n)
        tab = [self.CH.get(c, -1) for c in range(256)]
        K, OF = (1, 2, 1, 2, 4, 2, 1, 2, 1), (-n - 1, -n, -n + 1, -1, 0, 1, n - 1, n, n + 1)
        for j in range(n):
            for i in range(n):
                k = j * n + i
                c = sf[k]
                edge = i == 0 or j == 0 or i == n - 1 or j == n - 1
                if edge or c == sf[k - n - 1] == sf[k + n + 1] == sf[k - n + 1] == sf[k + n - 1]:
                    q = tab[c]
                    if q >= 0:
                        out[q >> 2][k * 4 + (q & 3)] = 255
                    continue
                for m in range(9):
                    q = tab[sf[k + OF[m]]]
                    if q >= 0:
                        a, e = out[q >> 2], k * 4 + (q & 3)
                        a[e] = min(255, int(a[e] + K[m] * 15.94))
        return n, out

    def land_map(self):
        """地面の補助の図: 赤=用水路の中心までの距離(3mで1) 緑=水際の濡れ 青=谷や崖下の陰り"""
        n, h, N = self.sn, self.h, self.n
        im = bytearray(n * n * 3)
        im[0::3] = b'\xff' * (n * n)
        for (i, j), d in self.ditch_near(3.0).items():
            if 0 <= i < n and 0 <= j < n:
                im[(j * n + i) * 3] = int(d / 3 * 255)

        def wet(x, z, y, m):
            i, j = math.floor(x + HALF), math.floor(z + HALF)
            if 0 <= i < n and 0 <= j < n:
                k = (j * n + i) * 3 + 1
                v = int(255 * (1 - smooth(m * .25, m, self.at(i - HALF + .5, j - HALF + .5) - y)))
                if v > im[k]:
                    im[k] = v
        for R in self.w.get('rivers', []):
            for a, b in zip(R['pts'], R['pts'][1:]):
                l = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
                nx, nz, w = -(b[1] - a[1]) / l, (b[0] - a[0]) / l, a[3] + 4
                for ti in range(int(l / .8) + 1):
                    t = ti * .8 / l
                    for oi in range(int(2 * w / .8) + 1):
                        o = oi * .8 - w
                        wet(a[0] + nx * o + (b[0] - a[0]) * t, a[1] + nz * o + (b[1] - a[1]) * t, a[2], .42)
        S = self.w.get('sea')
        if S:
            top = S['level'] + 1.6
            for j in range(int(n * .74), n):
                for i in range(n):
                    c = self.surf[j * n + i]
                    if c != SURF['concrete'] and h[min(N - 1, int((j + .5) / self.cell)) * N + min(N - 1, int((i + .5) / self.cell))] < top + .5:
                        wet(i - HALF + .5, j - HALF + .5, S['level'], .85 if c in (SURF['sand'], SURF['water']) else 1.5)
        ao = self.shade()
        for j in range(n):
            gj = min(N - 1, int(j / self.cell)) * N
            for i in range(n):
                im[(j * n + i) * 3 + 2] = ao[gj + min(N - 1, int(i / self.cell))]
        return n, im

    def shade(self):
        """まわりの平均の高さより低い所ほど暗い。半径3mと14mの2段"""
        n, h = self.n, self.h
        acc = array('f', bytes(4 * n * n))
        for rm, k in ((3, .16), (14, .035)):
            r = max(1, round(rm / self.cell))
            w = 1.0 / (2 * r + 1)
            t = array('f')
            for j in range(n):
                row = h[j * n:(j + 1) * n]
                e = [row[0]] * (r + 1) + list(row) + [row[-1]] * (r + 1)
                a = sum(e[1:2 * r + 2])
                o = [a]
                for i in range(1, n):
                    a += e[i + 2 * r + 1] - e[i]
                    o.append(a)
                t.extend(o)
            lines = [t[j * n:(j + 1) * n] for j in range(n)]
            a = [x * (r + 1) for x in lines[0]]
            for j in range(1, r + 1):
                a = [x + y for x, y in zip(a, lines[min(n - 1, j)])]
            for j in range(n):
                o = j * n
                for i in range(n):
                    d = a[i] * w * w - h[o + i]
                    if d > 0:
                        acc[o + i] += d * k
                a = [x + y - z for x, y, z in zip(a, lines[min(n - 1, j + r + 1)], lines[max(0, j - r)])]
        return bytes(int(255 * max(.35, 1 - v)) for v in acc)

    # ── 村の外 ──
    def outer_raw(self, x, z):
        o = self.o
        n, c = o[0], float(o[1])
        half = (n - 1) * c / 2
        a, b = clamp((x + half) / c, 0, n - 1.001), clamp((z + half) / c, 0, n - 1.001)
        i, j = int(a), int(b)
        u, v = a - i, b - j
        k = 4 + j * n + i
        q = (o[k] * (1 - u) + o[k + 1] * u) * (1 - v) + (o[k + n] * (1 - u) + o[k + n + 1] * u) * v
        return -o[2] / 16.0 + q * (o[3] / 16.0 / 65535.0)

    def outer_at(self, x, z):
        """村の外の高さ。縁では村の高さにぴったり合わせ、70mかけて外の地形へ移る。海の下はゆるく深くする"""
        d = max(abs(x), abs(z)) - HALF
        if d <= 0 or self.o is None:
            return self.at(x, z)
        cx, cz = clamp(x, -HALF, HALF), clamp(z, -HALF, HALF)
        y = self.outer_raw(x, z)
        k = 1 - smooth(0, 70, d)
        r = y + (self.at(cx, cz) - self.outer_raw(cx, cz)) * k
        # 海の下はゆるく深くする。村のふちが岬のように高い所では、切り立った壁にせず、同じ70mで海へ下ろす
        return r + (min(r, -3.3 - .05 * d) - r) * (1 - k) if y < -3.2 else r

    def outer(self):
        """村の外の山と海底（歩けない）。近くは細かく遠くは粗い2つの環。継ぎ目は下向きの板で隠す"""
        s = G.Shape()
        p = s.prim('M_Outer')
        white = G.col16((1, 1, 1, 1))
        H = self.outer_at
        R = (self.o[0] - 1) * self.o[1] / 2.0 if self.o is not None else 2048.0
        sea = (self.w.get('sea') or {}).get('level', -3.0) - 6

        def ring(r0, r1, cell):
            n = int(round(r1 * 2 / cell))
            ids = {}

            def put(x, y, z):
                e = 14.0
                p.pos.extend((x, y, z))
                p.nrm.extend(G.norm3((H(x - e, z) - H(x + e, z), 2 * e, H(x, z - e) - H(x, z + e))))
                p.uv.extend((x / 1024.0, z / 1024.0))
                p.col.extend(white)
                return p.count() - 1

            def v(i, j):
                if (i, j) not in ids:
                    x, z = -r1 + i * cell, -r1 + j * cell
                    ids[i, j] = put(x, H(x, z), z)
                return ids[i, j]
            hole = lambda i, j: max(abs(-r1 + (i + .5) * cell), abs(-r1 + (j + .5) * cell)) < r0
            Y = lambda k: p.pos[k * 3 + 1]
            for j in range(n):
                for i in range(n):
                    if hole(i, j):
                        continue
                    a, b, c, d = v(i, j), v(i + 1, j), v(i, j + 1), v(i + 1, j + 1)
                    if r0 > 600 and max(Y(a), Y(b), Y(c), Y(d)) < sea:
                        continue
                    p.idx.extend((a, c, b, b, c, d))
                    for on, e, f in ((j == 0 or hole(i, j - 1), b, a), (j == n - 1 or hole(i, j + 1), c, d), (i == 0 or hole(i - 1, j), a, c), (i == n - 1 or hole(i + 1, j), d, b)):
                        if on:
                            k = [put(p.pos[q * 3], Y(q) - cell * .9, p.pos[q * 3 + 2]) for q in (e, f)]
                            p.idx.extend((e, k[0], f, f, k[0], k[1]))
        ring(HALF, 1024.0, 16.0)
        ring(1024.0, R, 32.0)
        return s

    # ── 道 ──
    def roads(self):
        """道ごとに1つの帯。1m刻みで地面に沿わせる。白線は少し上に重ねた細い帯（描画の設定に頼らない）。
        素材へ渡す値は uv に詰める: 横 = 中心からの距離m + 16×(道の半分の幅×4)、縦 = 道のり m"""
        out = []
        bridge = set()
        for b in self.w.get('bridges', []):
            for q in b['pts']:
                bridge.add((b.get('road'), round(q[0], 2), round(q[2], 2)))
        roads = sorted(self.w.get('roads', []), key=lambda r: r['width'])
        for oi, r in enumerate(roads):
            if len(r['pts']) < 2:
                continue
            pts, deck, arc = [], [], []
            d = 0.0
            on = [(r['id'], round(q[0], 2), round(q[2], 2)) in bridge for q in r['pts']]
            for i, q in enumerate(r['pts']):
                if i:
                    a = r['pts'][i - 1]
                    l = math.hypot(q[0] - a[0], q[2] - a[2])
                    m = max(1, math.ceil(l / 1.05))
                    for k in range(1, m):
                        t = k / float(m)
                        pts.append([a[e] + (q[e] - a[e]) * t for e in range(3)])
                        deck.append(on[i] and on[i - 1])
                        arc.append(d + l * t)
                    d += l
                pts.append(list(q[:3]))
                deck.append(on[i])
                arc.append(d)
            hw = r['width'] / 2.0
            lift = .03 + oi * .0015
            s = G.Shape()
            nc = max(2, math.ceil(hw * 2 / 1.1))
            cols = [(-hw - .3, -.02)] + [(-hw + 2 * hw * k / nc, .012 + .012 * (1 - abs(2.0 * k / nc - 1))) for k in range(nc + 1)] + [(hw + .3, -.02)]
            N = [side(pts, i) for i in range(len(pts))]
            others = [q for q in roads if q is not r]
            cross = [any(near_line(q['pts'], a[0], a[2]) < q['width'] / 2 + .8 for q in others) for a in pts]
            pack = 16.0 * round(hw * 4)

            def Y(i, o, extra):
                q = pts[i]
                x, z = q[0] + N[i][0] * o, q[2] + N[i][1] * o
                y = self.at(x, z) + lift + extra
                return max(y, q[1] + .02 + extra - abs(o) * .012) if deck[i] else y

            def ribbon(mat, cs, dash=None, skip=None):
                p = s.prim(mat)
                line = mat == 'M_RoadLine'
                prev = -1
                for i, q in enumerate(pts):
                    run = (dash is None or int(arc[i] / dash) % 2 == 0) and not (skip and skip(i))
                    k = p.count()
                    c16 = G.col16((1, 1 if cross[i] else 0, 1, 1) if not line else (1, 1, 1, 1))
                    for o, e in cs:
                        x, z = q[0] + N[i][0] * o, q[2] + N[i][1] * o
                        p.pos.extend((x, Y(i, o, e), z))
                        p.nrm.extend((0, 1, 0) if deck[i] else self.normal(x, z))
                        p.uv.extend((x / 2.2, z / 2.2) if line else (o + pack, arc[i]))
                        p.col.extend(c16)
                    if prev >= 0 and run:
                        for c in range(len(cs) - 1):
                            a, b, e2, f = prev + c, prev + c + 1, k + c, k + c + 1
                            p.idx.extend((a, b, e2, b, f, e2))
                    prev = k
                fix_up(p)
            ribbon('M_Road_' + r.get('surface', 'asphalt'), cols)
            if r.get('surface') == 'asphalt' and r.get('lanes', 1) >= 2:
                f = lambda i: cross[i]      # 交差点の中では白線を引かない
                ribbon('M_RoadLine', [(-hw + .30, .03), (-hw + .45, .03)], skip=f)
                ribbon('M_RoadLine', [(hw - .45, .03), (hw - .30, .03)], skip=f)
                ribbon('M_RoadLine', [(-.075, .036), (.075, .036)], dash=5.0, skip=f)
            out.append((r['id'], s))
        return out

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
                self._pond(s, P, U, V, y)
                self._inside = ((q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2)
                for m0, m1 in ((P(0, 0), P(U, 0)), (P(U, 0), P(U, V)), (P(U, V), P(0, V)), (P(0, V), P(0, 0))):
                    self._bank(s, m0, m1, y, ridge)
                continue
            if f['type'] != 'field' or f.get('wild') or f.get('crop') == 'fallow':
                continue          # 荒れた畑は地面のまま（草は草むらの並びが生やす）
            sp = 1.85 if f.get('crop') == 'tea' else 1.0
            n = int((U - 1.0) / sp)
            for r in range(n):
                u = .5 + (r + .5) * sp + (U - 1.0 - n * sp) / 2
                if f.get('crop') == 'tea':
                    self._row(s, 'M_Hedge', P, u, V, .62, .78, tea, y, True)
                else:
                    self._row(s, 'M_Soil', P, u, V, .38, .17, soil, y, False)
        return s

    BURIED = .03          # 地面が水面よりこれだけ高い所は「水の無い所」とみなす(m)

    def _pond(self, s, P, U, V, y):
        """田の水面。地面が水面より高く盛り上がっている所は、水を張らない"""
        nu, nv = max(1, round(U)), max(1, round(V))
        at = lambda i, j: P(clamp(U * i / nu, .05, U - .05), clamp(V * j / nv, .05, V - .05), y)
        dry = [[self.at(*at(i, j)[::2]) > y + self.BURIED for i in range(nu + 1)] for j in range(nv + 1)]

        def quad(i0, j0, i1, j1):
            w = [at(i0, j0), at(i1, j0), at(i1, j1), at(i0, j1)]
            top_quad(s, 'M_Paddy', w, (1, 1, 1, 1), [(p_[0] / 3.0, p_[2] / 3.0) for p_ in w])
        if not any(map(any, dry)):
            quad(0, 0, nu, nv)
            return
        for j in range(nv):
            i = 0
            while i < nu:
                k = i
                while k < nu and not (dry[j][k] and dry[j][k + 1] and dry[j + 1][k] and dry[j + 1][k + 1]):
                    k += 1
                if k > i:
                    quad(i, j, k, j + 1)
                i = k + 1

    BANK = ((-.26, -.16), (-.02, .13), (.30, .17), (.72, -.45))      # 畦の断面（内側→外側, 水面からの高さ）

    HEM = -.30      # 石垣で受けている所の、すその高さ（水面から）

    def walled(self, x, z):
        """田の段差を受ける石垣のそば（1.3m 以内）なら、いちばん近い所の石垣の上端の高さ。無ければ None。
        そこでは畦のすそを下の地面まで垂らさない（石垣が隠れる）。src/world/water.js の walled と同じ範囲"""
        if self._walls is None:
            self._walls = {}
            for r in self.w.get('retain', []):
                for p in r['pts'] if r['kind'] == 'stone' else ():
                    self._walls.setdefault((math.floor(p[0] / 2), math.floor(p[1] / 2)), []).append(p)
        i, j = math.floor(x / 2), math.floor(z / 2)
        got = [((p[0] - x) ** 2 + (p[1] - z) ** 2, p[3]) for a in (-1, 0, 1) for b in (-1, 0, 1) for p in self._walls.get((i + a, j + b), ()) if abs(p[0] - x) < 1.3 and abs(p[1] - z) < 1.3]
        return min(got)[1] if got else None

    def _bank(self, s, a, b, y, col):
        """畦。内側は水へ、外側はすそを隣の地面の下まで引く（隣が低くても、すそが宙に浮かない）"""
        L = math.hypot(b[0] - a[0], b[2] - a[2])
        if L < .5:
            return
        dx, dz = (b[0] - a[0]) / L, (b[2] - a[2]) / L
        p = s.prim('M_Ms_sod')
        m = max(1, math.ceil(L + .4))
        nx, nz = dz, -dx           # 田の外向き（角は時計回りに並ぶ。逆なら下で返す）
        if self._inside:
            cx, cz = self._inside
            if (a[0] + b[0]) / 2 * nx + (a[2] + b[2]) / 2 * nz < cx * nx + cz * nz:
                nx, nz = -nx, -nz
        prev = -1
        for i in range(m + 1):
            t = -.2 + (L + .4) * i / m
            x, z = a[0] + dx * t, a[2] + dz * t
            w = (self.nz(x * .9, z * .9) - .5) * .12
            k = p.count()
            o = self.BANK[3][0] + w
            low = min(self.at(x + dx * g + nx * o, z + dz * g + nz * o) for g in (-.5, 0, .5)) - .15 - y
            # 前後の1歩まで石垣が続く所だけ。石垣の切れ目では地面まで下ろし、上端が低くなる所ではそこまで下げて、すき間を見せない
            top = [self.walled(x + dx * g + nx * o, z + dz * g + nz * o) for g in (-.7, -.35, 0, .35, .7)] if low < -.6 else [None]
            top = None if None in top else min(top)
            hem = min(self.BANK[3][1], low) if top is None else max(low, min(self.HEM, top - .05 - y))
            B = self.BANK[:3] + ((self.BANK[3][0], hem),)
            for e, (o, h) in enumerate(B):
                q, r = B[min(3, e + 1)], B[max(0, e - 1)]
                vx, vy = -(q[1] - r[1]), q[0] - r[0]
                l = math.hypot(vx, vy)
                X, Z = x + nx * (o + w), z + nz * (o + w)
                p.pos.extend((X, y + h + (w * .3 if 0 < e < 3 else 0), Z))
                p.nrm.extend((nx * vx / l, vy / l, nz * vx / l))
                p.uv.extend((t, o))
                p.col.extend(G.col16((1, 1, 1, 1)))
            if prev >= 0:
                for e in range(3):
                    tri_like(p, prev + e, k + e, prev + e + 1)
                    tri_like(p, prev + e + 1, k + e, k + e + 1)
            prev = k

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
                yy = self.at(x, z)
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

    # 洞の口に積む岩: 種類・口から見た位置(m)・高さ(None=地面に少し埋める)・向き・大きさ。src/world/line.js と同じ
    CAVE_ROCKS = (('boulder_a', -5.3, None, 2.3, .4, 1.55), ('boulder_b', 5.2, None, 2.5, 2.1, 1.7), ('boulder_c', -7.0, None, -.6, 1.2, 1.8), ('boulder_a', 7.0, None, -.4, 3.4, 1.75),
                  ('boulder_c', -4.0, 1.5, .5, 5.0, 1.45), ('boulder_b', -1.6, 2.9, .1, .9, 1.35), ('boulder_c', 4.5, 1.0, .5, 2.6, 1.45), ('boulder_a', -2.8, 3.1, -3.0, 2.2, 1.7),
                  ('boulder_b', 2.6, 3.2, -3.2, 5.5, 1.75), ('boulder_c', .2, 3.9, -5.8, .2, 1.8))

    def cave_rocks(self):
        """→ [(モデルID, [x,y,z,ry,大きさ], ぶつかるか)]"""
        C, out = (self.w.get('hidden') or {}).get('cave'), []
        if not C:
            return out
        s, c = math.sin(C['heading']), math.cos(C['heading'])
        for k, x, y, z, ry, sc in self.CAVE_ROCKS:
            X, Z = C['x'] + x * c + z * s, C['z'] - x * s + z * c
            out.append((k, [X, self.at(X, Z) - .35 if y is None else C['y'] - .5 + y, Z, ry, sc], y is None))
        return out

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
                        q = [x, y - .04, z, ry + (math.pi if rng.random() < .5 else 0), .97 + rng.random() * .1]
                        if self.at(x, z) < y + .1:       # 地面が盛り上がって水の無い所には植えない
                            out.setdefault('rice_patch', []).append(q)
            elif crop in ('cabbage', 'daikon', 'negi') and not f.get('wild'):
                m, sp = {'cabbage': ('cabbage', .6), 'daikon': ('daikon_plant', .45), 'negi': ('negi', .24)}[crop]
                n = int(U - 1.0)
                for r in range(n):
                    u = .5 + (r + .5) + (U - 1.0 - n) / 2
                    for i in range(int((V - 1.6) / sp)):
                        x, z = P(u + (rng.random() - .5) * .06, .8 + (i + .5) * sp)
                        out.setdefault(m, []).append([x, self.at(x, z) + .15, z, rng.random() * 6.28, .85 + rng.random() * .3])
        return out

    def grass_instances(self, step=2.3):
        """草むら。草地の升目だけに置く。{(区画x,区画z): [[x,y,z,ry,scale],…]}"""
        rng = random.Random(9)
        out, tidy = {}, (self.w.get('street') or {}).get('tidy') or []
        n = int(1000 / step)
        for j in range(n):
            for i in range(n):
                x, z = -500 + (i + rng.random()) * step, -500 + (j + rng.random()) * step
                if self.cls(x, z) != 0 or any(self.cls(x + a, z + b) not in (0, 1) for a, b in ((-1.5, 0), (1.5, 0), (0, -1.5), (0, 1.5))):
                    continue
                if self.normal(x, z)[1] < .82 or self.nz(x / 17, z / 17) < .22 or any(a - .5 <= x <= c + .5 and b - .5 <= z <= d + .5 for a, b, c, d in tidy):      # 手入れされた庭には生やさない
                    continue
                out.setdefault((int((x + HALF) // 128), int((z + HALF) // 128)), []).append([x, self.at(x, z) - .03, z, rng.random() * 6.28, .75 + rng.random() * .6])
        return out

    def far_trees(self, step=10.5, reach=800.0):
        """村の外の斜面の木（ぶつからない遠景）。[(x, z, y, モデル, 大きさ)]。村から見える、村の側へ下る斜面だけ"""
        rng, out = random.Random(23), []
        lim = HALF + reach
        n = int(lim * 2 / step)
        for j in range(n):
            for i in range(n):
                x, z = -lim + (i + rng.random()) * step, -lim + (j + rng.random()) * step
                d = max(abs(x), abs(z))
                r = rng.random()
                if d < HALF - 6 or d > HALF + 260 and r > .62:
                    continue
                y = self.outer_at(x, z)
                if y < 2:
                    continue
                if d > HALF + 60:      # 村と反対へ下る斜面は見えないので省く
                    l = math.hypot(x, z)
                    if self.outer_at(x + x / l * 14, z + z / l * 14) < y - 2.5:
                        continue
                b = self.nz(x / 90, z / 90)
                k = 'sugi' if b > .52 else 'matsu' if b < .30 and y < 60 else 'broadleaf_a' if r < .3 else 'broadleaf_b'
                out.append((x, z, y, k, (1.05 if k == 'sugi' else 1.2) * (.78 + .45 * rng.random()) * step / 7.2))
        return out

    # ── 地図の絵 ──
    MAP = {0: '#7d9a52', 1: '#46693a', 2: '#8b8778', 3: '#b39a6e', 4: '#b8b2a2', 5: '#6f7276', 6: '#8fb35a', 7: '#a98b5c', 8: '#c0ad84', 9: '#4f86a8', 10: '#9c9486', 11: '#c79f69', 12: '#8a8178', 13: '#aeaba2', 14: '#86704e', 15: '#dccfa6', 16: '#77736a', 17: '#a9a598'}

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
        for r in self.w.get('rivers', []):
            for p in r['pts']:
                disc(p[0], p[1], max(1.0, p[3] / 2), (79, 134, 168))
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


TREES = ('sugi', 'sugi_b', 'hinoki', 'matsu', 'kuromatsu', 'broadleaf_a', 'broadleaf_b', 'keyaki', 'momiji', 'sakura', 'take', 'persimmon')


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
    # 絵の番地も確かめる: 横は 40〜40.1、縦は 0〜0.1 だけを使う（縦が上下逆に読まれると 0.9〜1 になる）
    p = s.prims['M_Struct']
    for i in range(0, len(p.uv), 2):
        p.uv[i], p.uv[i + 1] = 40.0 + p.uv[i] * .03, p.uv[i + 1] * .03
    return s
