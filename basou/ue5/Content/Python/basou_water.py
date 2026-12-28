# -*- coding: utf-8 -*-
"""水面の形と、素材へ渡す数値の表。data/water.bin（川の流れの場・滝・海の波の到達時刻）から作る。Pythonの標準機能だけで動く。

・水面の形には当たり判定を付けない（水の中かどうかは C++ の BasouWater が同じ water.bin から答える）。
・細かい数値は絵(PNG)の色に詰めて渡す。素材はその絵を、ぼかさずに読む。
   T_raw_sea0  赤=沖からの波の届きやすさ 緑=浜らしさ 青=濁り
   T_raw_sea1  赤緑=水深(16桁, -30〜30m) 青=岸までの距離(-32〜32m)
   T_raw_sea2  波の到達時刻 T と、岸での到達時刻 Ts（12桁ずつ）
   T_raw_riv0  赤=横の流速 緑=下流への流速(±6m/s) 青=泡
   T_raw_riv1  赤=乱れ 緑=岸まで(50mで1) 青=支流の濃さ
   T_raw_riv2  赤=海へ混ぜる重み 緑=水深(-1〜5m) 青=何本目の川か×40
   T_raw_riv3  行ごとの表。川ごとに3列: [道のり上,下,列の数] [幅上,下,表の中の先頭の列] [下流の向きx,z]
  川の表は、4本を横に並べた1枚の絵。横=川を横切る列、縦=上流からの行。
・海は「岸ほど細かい」四角の集まり。継ぎ目は、隣の細かい頂点を自分のふちにも入れて、すき間なくつなぐ。
"""
import json
import math
import random
import struct
import sys
from array import array

import basou_glb as G
from basou_geo import HALF, clamp, smooth, tri_like

SEA_IN_RIVER = 240      # 川の面が海の波へこれ以上混ざった所(0〜255)から先だけ、海の面を張る
BIG = 16384            # 海の広がり(m)。東西 ±16km、沖へ 32km
FINE = 1               # 岸のいちばん細かい升(m)


def arr(code, buf, at, n):
    a = array(code)
    a.frombytes(buf[at:at + n * a.itemsize])
    if sys.byteorder != 'little':
        a.byteswap()
    if len(a) != n:
        raise ValueError('water.bin が短すぎます')
    return a


def wave_size(k):
    """波の大きさが k 倍(0〜1)になる「升の大きさ」。素材は升が 5m より粗いと波を弱め、14m で止める（basou_hlsl.py の SEA_WPO と対）"""
    return 14 - 9 * (.5 - math.sin(math.asin(1 - 2 * clamp(k, 0, 1)) / 3))


class Net:
    """川の面を上から見て、ある点の上にある面の高さを答える"""
    def __init__(self, water, rivers):
        self.w, self.bins = water, {}
        for r in rivers:
            nn = r['nn']
            for i in range(r['ns'] - 1):
                if i in r['gap']:
                    continue
                for j in range(nn - 1):
                    q = (i * nn + j, i * nn + j + 1, (i + 1) * nn + j, (i + 1) * nn + j + 1)
                    X, Z = [r['x'][k] for k in q], [r['z'][k] for k in q]
                    for a in range(int(min(X) // 4), int(max(X) // 4) + 1):
                        for b in range(int(min(Z) // 4), int(max(Z) // 4) + 1):
                            self.bins.setdefault((a, b), []).append((r, q))

    def at(self, x, z):
        """→ (水面の高さ, 水深, 海へ混ざる重み0〜255)。川の面の外なら None。重なる所は高いほう"""
        best = None
        for r, q in self.bins.get((int(x // 4), int(z // 4)), ()):
            for t in ((q[0], q[1], q[2]), (q[1], q[3], q[2])):
                (ax, az), (bx, bz), (cx, cz) = [(r['x'][k], r['z'][k]) for k in t]
                d = (bx - ax) * (cz - az) - (cx - ax) * (bz - az)
                if abs(d) < 1e-9:
                    continue
                u, v = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / d, ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / d
                if min(u, v, 1 - u - v) < -1e-6:
                    continue
                mix = lambda a: a[t[0]] * (1 - u - v) + a[t[1]] * u + a[t[2]] * v
                y = mix(r['y'])
                if best is None or y > best[0]:
                    best = (y, y - self.w.land(x, z), mix(r['bK']))
        return best


class Water:
    def __init__(self, village, buf):
        self.v = village
        L = struct.unpack_from('<I', buf, 0)[0]
        self.head = json.loads(buf[4:4 + L].decode('utf-8'))
        base = 4 + L
        self.sea = self.head.get('sea')
        self.rivers = []
        for r in self.head.get('rivers', []):
            n, q = r['ns'] * r['nn'], dict(r)
            q['s'] = arr('f', buf, base + r['S'], r['ns'])
            for k in 'XZY':
                q['_' + k] = arr('H', buf, base + r[k], n)
            q['x'] = [v / 65535.0 * 1200 - 600 for v in q['_X']]
            q['z'] = [v / 65535.0 * 1200 - 600 for v in q['_Z']]
            q['y'] = [r['y0'] + v / 65535.0 * (r['y1'] - r['y0']) for v in q['_Y']]
            for k in 'UVFQBAK':
                q['b' + k] = buf[base + r[k]:base + r[k] + n]
            q['gap'] = {f['row'] for f in r['falls']}
            q['pts'] = [arr('f', buf, base + f['off'], f['m'] * f['n'] * 4) for f in r['falls']]
            self.rivers.append(q)
        self.main = Net(self, [q for q in self.rivers if q['mouth']])
        for q in self.rivers:
            if not q['mouth']:
                self.join(q)
        x = 0
        for q in self.rivers:            # 表の中での置き場所（隣の川の色がにじまないよう1列あける）
            q['x0'] = x
            x += q['nn'] + 1
        self.atlas = (max(1, x), max([q['ns'] for q in self.rivers] or [1]))
        if self.sea:
            m = self.sea
            n = m['nx'] * m['nz']
            self.T, self.TS, self.D = [arr('H', buf, base + m[k], n) for k in ('T', 'TS', 'D')]
            self.A, self.B, self.P, self.W = [buf[base + m[k]:base + m[k] + n] for k in ('A', 'B', 'P', 'W')]
            lv, x0, z0, c = m['level'], m['x0'], m['z0'], m['cell']
            self.dep = array('f')
            for j in range(m['nz']):
                z = z0 + j * c
                for i in range(m['nx']):
                    self.dep.append(clamp(lv - self.ground(x0 + i * c, z), -30, 30))

    def land(self, x, z):
        """地面の高さ。村の外は外の山の高さ"""
        return self.v.at(x, z) if max(abs(x), abs(z)) <= HALF else self.v.outer_at(x, z)

    UNDER = .04            # 支流の面は、本流の水面よりこれだけ下へもぐらせる(m)

    def join(self, r):
        """支流の終わりを本流の水面の高さへなじませる。water.bin のままだと、合流の手前で水面が急に跳ねて、端が本流の上に浮く"""
        nn, ns, end = r['nn'], r['ns'], r['s'][-1]
        lv = None
        for i in range(ns - 1, -1, -1):             # 本流の水面: 終わりに近い所から探す。届いていなければ、少し先まで見る
            if end - r['s'][i] > 8:
                break
            got = [m[0] for m in (self.main.at(r['x'][k], r['z'][k]) for k in range(i * nn, i * nn + nn)) if m and m[1] > .1]
            if got:
                lv = sorted(got)[len(got) // 2]
                break
        if lv is None:
            for d in (1, 2, 3, 4, 6):
                m = self.main.at(*self.ahead(r, nn // 2, d, True))
                if m and m[1] > .1:
                    lv = m[0]
                    break
        if lv is None:
            return
        r['meet'] = lv
        for i in range(ns):
            w = smooth(8.0, 2.0, end - r['s'][i])
            if w <= 0:
                continue
            for k in range(i * nn, i * nn + nn):
                m = self.met(r, r['x'][k], r['z'][k])
                to = (lv if m is None else m) - self.UNDER
                r['y'][k] += (to - r['y'][k]) * w

    def met(self, r, x, z):
        """そこに見えている本流の水面の高さ。本流の面は岸の外で地面の下へ深くもぐるので、もぐりかけた所は数えない"""
        m = self.main.at(x, z)
        return m[0] if m and m[1] > .02 and m[0] > r['meet'] - .12 else None

    def ahead(self, r, j, d, down):
        """川の端の j 列目から、流れの向き(down)か上流の向きへ d m 進んだ所"""
        nn, ns = r['nn'], r['ns']
        c = nn // 2
        a, b = ((ns - 4) * nn + c, (ns - 1) * nn + c) if down else (3 * nn + c, c)
        dx, dz = r['x'][b] - r['x'][a], r['z'][b] - r['z'][a]
        l = math.hypot(dx, dz) or 1.0
        k = (ns - 1) * nn + j if down else j
        return r['x'][k] + dx / l * d, r['z'][k] + dz / l * d

    def tail(self, r, down):
        """川の端に足す面の列。切り口が見えないよう、上流は地面の下へ、支流の先は本流の水面の下へもぐらせる。→ [[(x, y, z)]]"""
        nn, out = r['nn'], []
        base = (r['ns'] - 1) * nn if down else 0
        for d in (1.0, 2.0, 3.0, 4.5, 6.0):
            t, line = smooth(0.0, 6.0, d), []
            for j in range(nn):
                x, z = self.ahead(r, j, d, down)
                y, g = r['y'][base + j], self.land(x, z)
                m = self.met(r, x, z) if down and 'meet' in r else None
                if m is not None:
                    y = min(y, m - self.UNDER - .3 * t)
                else:
                    y += (min(y, g) - .2 - y) * t
                    if j in (0, nn - 1):
                        y = min(y, g - .1)
                line.append((x, y, z))
            out.append(line)
        return out

    def info(self):
        """素材づくりに渡す説明"""
        big = max((f for r in self.rivers for f in r['falls'] if f['top'] - f['bottom'] > self.BIG), key=lambda f: f['top'] - f['bottom'], default=None)
        # 滝つぼ: 落ち口の1m先の位置・水面の高さ・滝の幅
        pool = [big['x'] + big['dx'], big['z'] + big['dz'], big['bottom'], big['width']] if big else [0, 0, -999, 1]
        return {'sea': self.sea, 'atlas': self.atlas, 'pool': pool}

    BIG = 3.0              # これより高い滝は、水の筋を束ねた形にする(m)

    def rapid_foam(self, r):
        """急な区間の泡を組み直す: 周りより急な落ち込みとその直後、岩の肩と下流の影だけを白くし、残りは底が透ける量まで下げる
        （src/world/aqua.js の rapidFoam と同じ式）。→ 0〜1 の並び"""
        nn, ns, S, y, near = r['nn'], r['ns'], r['s'], r['y'], 6
        n = nn * ns
        sl, jp, out = array('f', bytes(4 * n)), array('f', bytes(4 * n)), array('f', bytes(4 * n))
        for i in range(ns):
            a, b = max(0, i - 1), min(ns - 1, i + 1)
            d = max(.05, S[b] - S[a])
            for j in range(nn):
                sl[i * nn + j] = clamp((y[a * nn + j] - y[b * nn + j]) / d, 0, 3)
        for j in range(nn):
            keep = 0.0
            for i in range(ns):
                q = [sl[e * nn + j] for e in range(max(0, i - near), min(ns - 1, i + near) + 1)]
                k = i * nn + j
                v = clamp(sl[k] / (sum(q) / len(q) + .03) - 1.05, 0, 1) * smooth(.10, .35, sl[k])
                keep = max(v, keep * math.exp(-(S[i] - S[i - 1] if i else 0) / 1.1))
                jp[k] = keep
        G4 = {}
        for w in self.v.w.get('waterRocks') or []:
            for a in (-1, 0, 1):
                for b in (-1, 0, 1):
                    G4.setdefault((math.floor(w[0] / 4) + a, math.floor(w[2] / 4) + b), []).append(w)
        for k in range(n):
            base = r['bF'][k] / 255.0
            st = smooth(.55, .9, r['bQ'][k] / 255.0) * smooth(.40, .60, base)
            if st < .01:
                out[k] = base
                continue
            rk, x, z = 0.0, r['x'][k], r['z'][k]
            u, v = (r['bU'][k] - 128) / 127.0 * 6, (r['bV'][k] - 128) / 127.0 * 6
            l = math.hypot(u, v) or 1.0
            u, v = u / l, v / l
            for w in G4.get((math.floor(x / 4), math.floor(z / 4)), ()):
                R = w[3]
                if abs(y[k] - w[1]) > R * 1.3:
                    continue
                dx, dz = x - w[0], z - w[2]
                a, c = dx * u + dz * v, abs(dx * v - dz * u)
                rk = max(rk, math.exp(-max(0, math.hypot(dx, dz) - R * .9) / .35) * .95, math.exp(-a / (R * 2.4 + .4)) * math.exp(-(c / (R * .9)) ** 2) * .9 if a > 0 else 0)
            out[k] = base + (clamp(.16 + .20 * smooth(.62, 1, base) + .72 * max(jp[k], rk) + .15 * jp[k] * rk, 0, 1) - base) * st
        return out

    def ground(self, x, z):
        h = self.v.at(clamp(x, -HALF + .1, HALF - .1), min(z, HALF - .1))
        return h - (z - 511) * .05 if z > 511 else h

    # ── 表 ──
    def tables(self):
        """→ {名前: (横, 縦, 赤緑青の並び)}"""
        out = {}
        b2 = lambda v: (v >> 8, v & 255)
        if self.sea:
            n = self.sea['nx'] * self.sea['nz']
            a, b, c = bytearray(n * 3), bytearray(n * 3), bytearray(n * 3)
            a[0::3], a[1::3], a[2::3] = self.A, self.B, self.P
            for i in range(n):
                b[i * 3], b[i * 3 + 1] = b2(int((self.dep[i] + 30) / 60 * 65535 + .5))
                b[i * 3 + 2] = int(clamp((self.D[i] / 100.0 - 300 + 32) / 64, 0, 1) * 255 + .5)
                t, s = (self.T[i] * 4095 + 32767) // 65535, (self.TS[i] * 4095 + 32767) // 65535
                c[i * 3], c[i * 3 + 1], c[i * 3 + 2] = t >> 4, (t & 15) << 4 | s >> 8, s & 255
            for k, q in enumerate((a, b, c)):
                out['T_raw_sea%d' % k] = (self.sea['nx'], self.sea['nz'], q)
        W, H = self.atlas
        R = [bytearray(W * H * 3) for _ in range(3)]
        row = bytearray(len(self.rivers) * 3 * H * 3)
        for ri, r in enumerate(self.rivers):
            nn, foam = r['nn'], self.rapid_foam(r)
            for i in range(r['ns']):
                b, e = i * nn, i * nn + nn - 1
                w = math.hypot(r['x'][e] - r['x'][b], r['z'][e] - r['z'][b]) or 1e-3
                ax, az = (r['x'][e] - r['x'][b]) / w, (r['z'][e] - r['z'][b]) / w
                tx, tz = az, -ax
                at = (i * len(self.rivers) * 3 + ri * 3) * 3
                row[at:at + 9] = bytes((*b2(int(clamp(r['s'][i] / 2048.0, 0, 1) * 65535 + .5)), nn, *b2(int(clamp(w / 64.0, 0, 1) * 65535 + .5)), r['x0'], int((tx * .5 + .5) * 255 + .5), int((tz * .5 + .5) * 255 + .5), 0))
                for j in range(nn):
                    k, o = b + j, (i * W + r['x0'] + j) * 3
                    u, v = (r['bU'][k] - 128) / 127.0 * 6, (r['bV'][k] - 128) / 127.0 * 6
                    # 横の向きは下流の左手側 (-tz, tx)。横の位置の増える向きと一致する
                    cr, dn = u * -tz + v * tx, u * tx + v * tz
                    R[0][o:o + 3] = bytes((int(clamp(cr / 6 * 127 + 128.5, 0, 255)), int(clamp(dn / 6 * 127 + 128.5, 0, 255)), int(clamp(foam[k], 0, 1) * 255 + .5)))
                    R[1][o:o + 3] = bytes((r['bQ'][k], r['bB'][k], r['bA'][k]))
                    d = r['y'][k] - self.v.at(r['x'][k], r['z'][k])
                    R[2][o:o + 3] = bytes((r['bK'][k], int(clamp((d + 1) / 6, 0, 1) * 255 + .5), ri * 40))
            # 下の余りの行は最後の行と同じにしておく（ふちの読み取りで黒が混ざらないように）
            for i in range(r['ns'], H):
                o, q = (i * W + r['x0']) * 3, ((r['ns'] - 1) * W + r['x0']) * 3
                for t in R:
                    t[o:o + nn * 3] = t[q:q + nn * 3]
        for k, q in enumerate(R):
            out['T_raw_riv%d' % k] = (W, H, q)
        out['T_raw_riv3'] = (len(self.rivers) * 3 or 1, H, row)
        return out

    # ── 川 ──
    def river_shapes(self, chunk=130.0):
        """[(名前, 形)]。130m ほどごとに分ける。落ち込みの所と、陸へ深く入った所は面を張らない"""
        out = []
        white = G.col16((1, 1, 1, 1))
        for r in self.rivers:
            nn, ns, x, y, z = r['nn'], r['ns'], r['x'], r['y'], r['z']
            dep = [y[k] - self.v.at(x[k], z[k]) for k in range(ns * nn)]
            N = array('f')
            for i in range(ns):
                # 落ち込みの前後では、傾きを段差をまたいで測らない
                a = i if i == 0 or (i - 1) in r['gap'] else i - 1
                b = i if i == ns - 1 or i in r['gap'] else i + 1
                for j in range(nn):
                    k, l, m = i * nn + j, i * nn + max(0, j - 1), i * nn + min(nn - 1, j + 1)
                    p, q = a * nn + j, b * nn + j
                    u, v = (x[m] - x[l], y[m] - y[l], z[m] - z[l]), (x[q] - x[p], y[q] - y[p], z[q] - z[p])
                    n = G.norm3((u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]))
                    N.extend(n if n[1] > 0 else (-n[0], -n[1], -n[2]) if n[1] < 0 else (0, 1, 0))
            i0 = 0
            while i0 < ns - 1:
                i1 = i0 + 1
                while i1 < ns - 1 and r['s'][i1] - r['s'][i0] < chunk:
                    i1 += 1
                s = G.Shape()
                p, ids = s.prim('M_River'), {}

                def v(k):
                    if k not in ids:
                        ids[k] = p.count()
                        p.pos.extend((x[k], y[k], z[k]))
                        p.nrm.extend(N[k * 3:k * 3 + 3])
                        p.uv.extend((r['x0'] + k % nn, k // nn))
                        p.col.extend(white)
                    return ids[k]

                def quad(a, b, c, d):
                    for t in ((a, b, c), (b, d, c)):
                        e = [p.pos[g * 3 + h] for g in t for h in (0, 2)]
                        up = (e[3] - e[1]) * (e[4] - e[0]) - (e[2] - e[0]) * (e[5] - e[1])
                        if abs(up) > 1e-9:
                            p.idx.extend(t if up > 0 else (t[0], t[2], t[1]))
                for down in ([False] if i0 == 0 else []) + ([True] if i1 == ns - 1 and not r['mouth'] else []):
                    row = ns - 1 if down else 0
                    last = [v(row * nn + j) for j in range(nn)]
                    for line in self.tail(r, down):
                        now = []
                        for j, q in enumerate(line):
                            now.append(p.count())
                            p.pos.extend(q)
                            p.nrm.extend((0, 1, 0))
                            p.uv.extend((r['x0'] + j, row))
                            p.col.extend(white)
                        for j in range(nn - 1):
                            quad(last[j], last[j + 1], now[j], now[j + 1])
                        last = now
                for i in range(i0, i1):
                    if i in r['gap']:
                        continue
                    for j in range(nn - 1):
                        q = (i * nn + j, i * nn + j + 1, (i + 1) * nn + j, (i + 1) * nn + j + 1)
                        if max(dep[k] for k in q) < -.35 or min(r['bK'][k] for k in q) >= 250 or max(r['bA'][k] for k in q) < 6:
                            continue      # 土の中／もう海になっている所／本流に溶けた支流の先
                        quad(*[v(k) for k in q])
                if s.tris():
                    out.append(('River_%s_%02d' % (r['id'], len(out)), s))
                i0 = i1
        return out

    # ── 滝・段差 ──
    def strands(self, p, f, d, tk, wq, hq):
        """大きな滝の筋: 岩肌から離れ方の違う丸い断面の帯を17本束ね、下ほど広げる（src/world/aqua.js の strands と同じ形）。
        頂点色の緑 = .2 + 筋の真ん中ほど大きい値×.8、青 = 筋ごとの番号"""
        rg, w, m, n, NS, C = random.Random(29), f['width'], f['m'], f['n'], 17, 5
        nx, nz = f['dx'], f['dz']
        tx, tz = -nz, nx

        def at(k, u, c):
            j = clamp((u / w + .5) * (m - 1), 0, m - 1.001)
            a, t = int(j), j - int(j)
            return d[(k * m + a) * 4 + c] * (1 - t) + d[(k * m + a + 1) * 4 + c] * t
        rows = [-2, -1] + sorted(set(range(0, n, 2)) | {n - 1})      # 先頭の2行は落ち口の上流。川面から切れ目なく折れて落ちる
        for s in range(NS):
            lay = s % 3
            u0, wd = ((s + .5 + rg.uniform(-.45, .45)) / NS - .5) * w * .92, rg.uniform(.45, 1.05) * (1 if lay else 1.35)
            dep, ph, no = (.10, .34, .62)[lay] + rg.uniform(0, .18), rg.uniform(0, 6.28), rg.uniform(.02, .98)
            for ri, kk in enumerate(rows):
                k, lip = max(0, kk), {-2: 1.5, -1: .45}.get(kk, 0)
                t = k / (n - 1.0)
                u, W = u0 * (1 + .34 * t * t) + math.sin(t * 5 + ph) * .16 * t, wd * (.75 + .9 * t)
                of = dep * min(1, t * 3.2) + .55 * t * t * (lay / 2.0)
                X, Y, Z = at(k, u, 0) - nx * lip, at(k, u, 1) + (.05 if lip else .03 * (1 - min(1, t * 8))), at(k, u, 2) - nz * lip
                b = p.count()
                for c in range(C):
                    e = c / (C - 1.0) * 2 - 1
                    sn, cs = math.sin(e * 1.25), math.cos(e * 1.25)
                    ou = 0 if lip else of + (cs - .3) * W * .26
                    p.pos.extend((X + tx * sn * W * .52 + nx * ou, Y + ((cs - .3) * .05 if lip else 0), Z + tz * sn * W * .52 + nz * ou))
                    q = .3 if lip else 1
                    p.nrm.extend(G.norm3((tx * sn + nx * cs * q, 1 if lip else .12, tz * sn + nz * cs * q)))
                    p.uv.extend((clamp(u0 + e * W * .5, -w / 2.0, w / 2.0) + 32 + 64 * 2 * wq, min(t * tk, 7.9) + 8 * hq))
                    p.col.extend(G.col16((clamp(at(k, u, 3), 0, 1), .2 + .8 * (0 if kk == -2 else 1 - abs(e)), no, 1)))
                    if ri and c:
                        q = b + c
                        tri_like(p, q - C - 1, q - 1, q)
                        tri_like(p, q - C - 1, q, q - C)

    def fall_shapes(self):
        """落ちる水の膜。2枚重ね。uv には 横の位置・何枚目か・幅・落ちた時間・落差 を詰める（basou_hlsl.py の FALL_PIX と対）。
        高い滝は、膜を1枚にして、その前に丸い断面の水の筋を束ねる"""
        out = []
        for r in self.rivers:
            for fi, (f, d) in enumerate(zip(r['falls'], r['pts'])):
                s = G.Shape()
                p = s.prim('M_Falls')
                m, n, w = f['m'], f['n'], f['width']
                h = f['top'] - f['bottom']
                tk = math.sqrt(2 * max(h, 0) / 9.81 + .1)
                wq, hq = max(1, round(w * 4)), max(1, round(h * 8))
                if h > self.BIG:
                    self.strands(p, f, d, tk, wq, hq)
                for ly in range(1 if h > self.BIG else 2):
                    k0 = p.count()
                    for k in range(n):
                        for j in range(m):
                            o = (k * m + j) * 4
                            at = lambda a, c: (clamp(a, 0, n - 1) * m + clamp(c, 0, m - 1)) * 4
                            e, g, a, b = at(k, j + 1), at(k, j - 1), at(k + 1, j), at(k - 1, j)
                            u, v = [d[e + q] - d[g + q] for q in range(3)], [d[a + q] - d[b + q] for q in range(3)]
                            nr = G.norm3((u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]))
                            if nr[0] * f['dx'] + nr[2] * f['dz'] < 0:
                                nr = [-q for q in nr]
                            t = k / (n - 1.0)
                            off = ly * (.05 + .16 * t)
                            p.pos.extend((d[o] + nr[0] * off, d[o + 1] + nr[1] * off * .3, d[o + 2] + nr[2] * off))
                            p.nrm.extend(nr)
                            p.uv.extend(((j / (m - 1.0) - .5) * w + 32 + 64 * (ly + 2 * wq), min(t * tk, 7.9) + 8 * hq))
                            p.col.extend(G.col16((clamp(d[o + 3], 0, 1), 0, 0, 1)))
                    nn = p.nrm
                    for k in range(1, n):
                        for j in range(1, m):
                            c = k0 + k * m + j
                            for a, b, e in ((c - m - 1, c - 1, c), (c - m - 1, c, c - m)):
                                q = p.pos
                                u, v = [q[b * 3 + g] - q[a * 3 + g] for g in range(3)], [q[e * 3 + g] - q[a * 3 + g] for g in range(3)]
                                x = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
                                p.idx.extend((a, b, e) if sum(x[g] * nn[a * 3 + g] for g in range(3)) >= 0 else (a, e, b))
                out.append(('Falls_%s_%d' % (r['id'], fi), s))
        return out

    # ── 海 ──
    def shore(self, x, z):
        """岸までの距離(m)。沖の外は遠いことにする"""
        m = self.sea
        i, j = (x - m['x0']) / m['cell'], (z - m['z0']) / m['cell']
        if j < 0:
            return None
        if not (0 <= i <= m['nx'] - 1 and j <= m['nz'] - 1):
            return 200.0 + max(-i, i - m['nx'], j - m['nz'], 0) * m['cell']
        return self.D[int(j) * m['nx'] + int(i)] / 100.0 - 300

    def is_sea(self, x, z):
        m = self.sea
        i, j = (x - m['x0']) / m['cell'], (z - m['z0']) / m['cell']
        if z >= 590 or abs(x) >= 540:
            return z > 520 or j >= 0 and (not (0 <= i <= m['nx'] - 1) or self.W[int(j) * m['nx'] + int(i)] > 60)
        if j < 0:
            return False
        i, j = int(clamp(i, 0, m['nx'] - 1.001)), int(clamp(j, 0, m['nz'] - 1.001))
        return max(self.W[(j + b) * m['nx'] + i + a] for a in (0, 1) for b in (0, 1)) > 60

    def leaf(self, x, z, s):
        """この四角をこのままの大きさで使ってよいか"""
        m = self.sea
        if s <= FINE:
            return True
        if z + s <= m['z0']:
            return True
        # 四角に含まれるいちばん岸に近い所の距離で決める
        near = 1e9
        x1, z1 = m['x0'] + (m['nx'] - 1) * m['cell'], m['z0'] + (m['nz'] - 1) * m['cell']
        if x < x1 and x + s > m['x0'] and z < z1:
            if s > 64:
                return False
            n = max(1, int(s // m['cell']))
            for b in range(n + 1):
                for a in range(n + 1):
                    d = self.shore(x + s * a / n, z + s * b / n)
                    if d is not None:
                        near = min(near, abs(d) if d > -30 else 60)
        else:
            dx, dz = max(m['x0'] - (x + s), x - x1, 0), max(z - z1, 0)
            near = 200 + math.hypot(dx, dz)
        want = 1 if near < 8 else 2 if near < 40 else 4 if near < 150 else max(4, near / 8)
        return s <= want

    def river_owns(self, x, z, s):
        """この四角は川の面が受け持つか。川口で、海の波の山が川の水面の上へ出ないようにする"""
        wet = False
        for a in range(s + 1):
            for b in range(s + 1):
                m = self.main.at(x + a, z + b)
                if m is None or m[1] < -.05:
                    if self.ground(x + a, z + b) < self.sea['level'] + .3:
                        return False          # 川の外の海
                elif m[2] >= SEA_IN_RIVER:
                    return False
                else:
                    wet = True
        return wet

    def sea_shapes(self):
        """[(名前, 形)]。uv = (この頂点のまわりの升の大きさ, 地面の高さ−海面)。高さは素材が波の式で動かす"""
        if not self.sea:
            return []
        m, leaves = self.sea, {}
        todo = [(-BIG, 0, BIG), (0, 0, BIG), (-BIG, BIG, BIG), (0, BIG, BIG)]
        while todo:
            x, z, s = todo.pop()
            if self.leaf(x, z, s):
                leaves[x, z] = s
            else:
                h = s // 2
                todo += [(x, z, h), (x + h, z, h), (x, z + h, h), (x + h, z + h, h)]
        lv, keep = m['level'], []
        for (x, z), s in leaves.items():
            if z + s <= m['z0'] + 1:
                continue
            c = (x + s / 2.0, z + s / 2.0)
            if not self.is_sea(*c):
                continue
            if max(abs(c[0]), c[1]) < HALF and s <= 4:
                # 地面がずっと上にある所は描かない（波の上がる高さ＋うねりの分は残す）
                if min(self.ground(x + a * s, z + b * s) for a in (0, 1) for b in (0, 1)) > lv + 1.6:
                    continue
                if self.river_owns(x, z, s):
                    continue
            keep.append((x, z, s))
        # ふちに乗る頂点: 隣の細かい四角の角を拾う
        rows, cols = {}, {}
        for x, z, s in keep:
            for a in (0, s):
                for b in (0, s):
                    rows.setdefault(z + b, set()).add(x + a)
                    cols.setdefault(x + a, set()).add(z + b)
        big = {}
        for x, z, s in keep:
            for a in (0, s):
                for b in (0, s):
                    big[x + a, z + b] = max(big.get((x + a, z + b), 0), s)
        rows, cols = {k: sorted(v) for k, v in rows.items()}, {k: sorted(v) for k, v in cols.items()}
        from bisect import bisect_left, bisect_right
        parts, white = {}, G.col16((1, 1, 1, 1))
        for x, z, s in sorted(keep):
            if max(abs(x), abs(z)) < 700:
                key = 'n%d_%d' % (x // 256, z // 256)
            else:
                key = 'far%d' % (0 if s <= 256 else 1)
            if key not in parts:
                parts[key] = (G.Shape(), {})
            sh, ids = parts[key]
            p = sh.prim('M_Sea')

            def v(X, Z, size):
                k = (X, Z)
                if k not in ids:
                    ids[k] = p.count()
                    y = lv
                    r = self.main.at(X, Z) if size <= 4 else None
                    if r and r[1] > -.05:      # 川の面と重なる頂点。高さも波の大きさも川の面に合わせ、すぐ下へもぐらせる
                        y, size = r[0] + (lv - r[0]) * r[2] / 255 - .02, max(size, wave_size(r[2] / 255))
                    p.pos.extend((X, y, Z))
                    p.nrm.extend((0, 1, 0))
                    g = self.ground(X, Z) - lv if abs(X) < 600 and Z < 600 else -20
                    p.uv.extend((float(size), clamp(g, -30, 30)))
                    p.col.extend(white)
                return ids[k]
            rng = lambda L, a, b: L[bisect_left(L, a):bisect_right(L, b)]
            top, bot = [(X, z) for X in rng(rows[z], x, x + s)], [(X, z + s) for X in rng(rows[z + s], x, x + s)]
            lef, rig = [(x, Z) for Z in rng(cols[x], z, z + s)], [(x + s, Z) for Z in rng(cols[x + s], z, z + s)]
            loop = lef + bot[1:] + rig[::-1][1:] + top[::-1][1:-1]       # 上から見て反時計回り（表が上）
            size = lambda q: big.get(q, s)
            if len(loop) == 4:
                # 地面と同じ向きの斜めで割る
                a, c, d, b = [v(*q, size(q)) for q in loop]
                p.idx.extend((a, c, b, b, c, d))
            else:
                k = v(x + s / 2.0, z + s / 2.0, s)
                L = [v(*q, size(q)) for q in loop]
                for a, b in zip(L, L[1:] + L[:1]):
                    p.idx.extend((k, a, b))
        return [('Sea_' + k, s) for k, (s, _) in sorted(parts.items())]
