# -*- coding: utf-8 -*-
"""橋・石垣・坑口・石段・塀・線路・用水路・電線・堰・漁港など、置き物のモデルではない構造物の形。Pythonの標準機能だけで動く。

数字はすべて world.json から読む。寸法と色は Web版の src/world/roads.js と mason.js に合わせてある。
Works(village).all() が [(名前, 形, ぶつかるか, 影を落とすか)] を返す。uv は 1=1m。
"""
import math
import random

import basou_glb as G
from basou_geo import lin, near_line, side, top_quad, track_point, tri_like

CON, KEN, STO, SOD, PNT, DIT, SEA, WOD, RUS = ['M_Ms_' + k for k in ('con', 'kenchi', 'stone', 'sod', 'paint', 'ditch', 'sea', 'wood', 'rust')]
WHITE = (1, 1, 1, 1)
STEEL, GIRD, RAILC, POST = lin('#8fa3a0'), lin('#5f7a72'), lin('#e2e3df'), lin('#c9cbc8')


def face(s, mat, a, b, c, d, out, uv=None, col=WHITE):
    """四角を、表が out の側を向くように足す"""
    u = [b[i] - a[i] for i in range(3)]
    v = [d[i] - a[i] for i in range(3)]
    w = [c[i] - a[i] for i in range(3)]
    n = [0.0] * 3
    for p, q in ((u, w), (w, v)):
        n = [n[0] + p[1] * q[2] - p[2] * q[1], n[1] + p[2] * q[0] - p[0] * q[2], n[2] + p[0] * q[1] - p[1] * q[0]]
    if n[0] * n[0] + n[1] * n[1] + n[2] * n[2] < 1e-12:
        return
    if uv is None:
        l1, l2 = math.dist(a, b), math.dist(a, d)
        uv = ((0, 0), (l1, 0), (l1, l2), (0, l2))
    n = G.norm3(n)
    if sum(n[i] * out[i] for i in range(3)) < 0:
        s.quad(mat, a, d, c, b, uv=(uv[0], uv[3], uv[2], uv[1]), col=col, nrm=[-x for x in n])
    else:
        s.quad(mat, a, b, c, d, uv=uv, col=col, nrm=n)


def beam(s, mat, a, b, r, col=WHITE, n=6):
    """2点を結ぶ丸棒"""
    d = G.norm3([b[i] - a[i] for i in range(3)])
    u = G.norm3((d[2], 0, -d[0]) if abs(d[1]) < .9 else (1, 0, 0))
    v = (d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0])
    p, L, c16 = s.prim(mat), math.dist(a, b), G.col16(col)
    k = p.count()
    for i in range(n + 1):
        t = 2 * math.pi * i / n
        o = [u[e] * math.cos(t) + v[e] * math.sin(t) for e in range(3)]
        for q, h in ((a, 0), (b, L)):
            p.pos.extend([q[e] + o[e] * r for e in range(3)])
            p.nrm.extend(o)
            p.uv.extend((t * r, h))
            p.col.extend(c16)
    for i in range(n):
        tri_like(p, k + i * 2, k + i * 2 + 2, k + i * 2 + 1)
        tri_like(p, k + i * 2 + 1, k + i * 2 + 2, k + i * 2 + 3)
    for q, sg in ((a, -1), (b, 1)):
        k = p.count()
        for i in range(n):
            t = 2 * math.pi * i / n
            p.pos.extend([q[e] + (u[e] * math.cos(t) + v[e] * math.sin(t)) * r for e in range(3)])
            p.nrm.extend([x * sg for x in d])
            p.uv.extend((math.cos(t) * r, math.sin(t) * r))
            p.col.extend(c16)
        for i in range(1, n - 1):
            tri_like(p, k, k + i, k + i + 1)


def sheet(s, mat, fn, n, m, out, col, wide=1.0, deep=1.0):
    """fn(角度 0〜π, 0〜1) の面を張る。out(点, i, j) = 表の向きの目安。法線は面の形から作る。wide・deep = 絵を横と奥へ何枚ぶん並べるか"""
    p, k = s.prim(mat), s.prim(mat).count()
    P = [[fn(math.pi * i / n, j / float(m)) for i in range(n + 1)] for j in range(m + 1)]
    for j in range(m + 1):
        for i in range(n + 1):
            q, a, b, c, d = P[j][i], P[j][max(0, i - 1)], P[j][min(n, i + 1)], P[max(0, j - 1)][i], P[min(m, j + 1)][i]
            u, v = [b[e] - a[e] for e in range(3)], [d[e] - c[e] for e in range(3)]
            w = G.norm3((u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]))
            o = out(q, i, j)
            if not any(w):      # 奥の1点にすぼまった所
                w = G.norm3(o)
            p.pos.extend(q)
            p.nrm.extend(w if sum(w[e] * o[e] for e in range(3)) >= 0 else [-x for x in w])
            p.uv.extend((wide * i / n, deep * j / m))
            p.col.extend(col(q))
    for j in range(m):
        for i in range(n):
            a = k + j * (n + 1) + i
            tri_like(p, a, a + 1, a + n + 1)
            tri_like(p, a + 1, a + n + 2, a + n + 1)


def seg(a, b):
    """2点(x,z)の 真ん中・長さ・向き"""
    l = math.hypot(b[0] - a[0], b[1] - a[1]) or .01
    dx, dz = (b[0] - a[0]) / l, (b[1] - a[1]) / l
    return (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, l, dx, dz, math.atan2(dx, dz)


def crossing_bar():
    """遮断機の竿。根元が原点で +X へ延びる（src/world/line.js と同じ寸法・色）"""
    s = G.Shape()
    for i in range(9):
        s.box(PNT, .35 + i * .6, 0, 0, .3, .035, .035, 0, lin('#1c1c1c' if i % 2 else '#e8b81c'))
    s.box(PNT, -.35, 0, 0, .35, .09, .05, 0, lin('#3a3a3c'))
    return s


def board(s, mat, a, b, w, h, col, up=(0, 1, 0)):
    """a から b へ延びる角材。up の側が表。w=幅, h=厚み"""
    d = G.norm3([b[i] - a[i] for i in range(3)])
    x = G.norm3((up[1] * d[2] - up[2] * d[1], up[2] * d[0] - up[0] * d[2], up[0] * d[1] - up[1] * d[0]))
    y = (d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0])
    P = lambda e, i, j: [e[k] + x[k] * i * w / 2 + y[k] * j * h / 2 for k in range(3)]
    for j in (-1, 1):
        face(s, mat, P(a, -1, j), P(b, -1, j), P(b, 1, j), P(a, 1, j), [j * q for q in y], col=col)
        face(s, mat, P(a, j, -1), P(b, j, -1), P(b, j, 1), P(a, j, 1), [j * q for q in x], col=col)
        face(s, mat, P(b if j > 0 else a, -1, -1), P(b if j > 0 else a, 1, -1), P(b if j > 0 else a, 1, 1), P(b if j > 0 else a, -1, 1), [j * q for q in d], col=col)


class Works:
    def __init__(self, v, stunts=()):
        self.v, self.w, self.out, self.jumps = v, v.w, [], stunts

    def add(self, name, s, hit=True, cast=True):
        if s.tris():
            self.out.append((name, s, hit, cast))

    def all(self):
        self.out = []
        for f in (self.bridges, self.retain, self.plaster, self.portals, self.stairs, self.weirs, self.harbor, self.track, self.cave, self.railway, self.ditches, self.wires, self.marks, self.street, self.shelters, self.signs, self.site, self.ramps):
            f()
        return self.out

    # ── 通りの細部（src/world/roads.js と同じ寸法・色） ──
    def street(self):
        S, at = self.w.get('street') or {}, self.v.at
        KB, YE, SO, KG = [lin(c) for c in ('#bdbbb1', '#a9a79d', '#c6c4ba')], lin('#c7a23c'), lin('#5d6b35'), [lin(c) for c in ('#8d8b84', '#7f8079', '#99958b')]
        s = G.Shape()
        for L in S.get('kerbs', []):      # 歩道の縁石。両端は低くして黄色に塗る
            for i in range(1, len(L)):
                x, z, l, _, _, ry = seg(L[i - 1], L[i])
                e = i in (1, len(L) - 1)
                s.box(PNT if e else CON, x, at(x, z) + (-.03 if e else .045), z, .075, .1, l / 2 - .006, ry, YE if e else KB[i * 7 % 3])
        for x, z, ry in S.get('pits', []):      # 街路樹の植えます
            c, q, y = math.cos(ry), math.sin(ry), at(x, z)
            for u, v, a, b in ((.52, 0, .05, .57), (-.52, 0, .05, .57), (0, .52, .47, .05), (0, -.52, .47, .05)):
                s.box(CON, x + u * c + v * q, y + .01, z - u * q + v * c, a, .07, b, ry, KB[1])
            s.box(SOD, x, y - .03, z, .47, .07, .47, ry, SO)
        for x0, z0, x1, z1 in S.get('alleys', []):      # 路地のどぶ板
            _, _, l, _, _, ry = seg((x0, z0), (x1, z1))
            n = max(1, round(l / .5))
            for i in range(n):
                t = (i + .5) / n
                x, z = x0 + (x1 - x0) * t + .62, z0 + (z1 - z0) * t
                s.box(CON, x, at(x, z) - .03, z, .19, .045, l / n / 2 - .012, ry, KB[i * 5 % 3])
        for x, z, r, a in S.get('stones', []):      # 庭の飛び石
            y, n, col = at(x, z), 11, KG[int(math.floor(a * 7)) % 3]

            def T(i, k, h):
                t, q = a + i / n * math.pi * 2, r * k * (.95 + .07 * math.sin(i % n * 2.1 + a * 5))
                return x + math.cos(t) * q * 1.18, y + h, z + math.sin(t) * q * .92
            p, mid = s.prim(CON), G.col16(col)
            for i in range(n):
                t = a + (i + .5) / n * math.pi * 2
                face(s, CON, T(i + 1, 1.04, -.05), T(i, 1.04, -.05), T(i, .96, .035), T(i + 1, .96, .035), (math.cos(t), .5, math.sin(t)), col=col)
            k = p.count()
            for q in [(x, y + .045, z)] + [T(i, .96, .035) for i in range(n)]:
                p.pos.extend(q)
                p.nrm.extend((0, 1, 0))
                p.uv.extend((q[0], q[2]))
                p.col.extend(mid)
            for i in range(n):
                tri_like(p, k, k + 1 + i, k + 1 + (i + 1) % n)
        self.add('StreetKerbs', s, hit=False)

    # ── 駅前の上屋（波板の片流れ屋根と柱）・縁石で囲った植え込みの島 ──
    def shelters(self):
        PO, RF, BK, KB, SO = [lin(c) for c in ('#8d9698', '#7f9aa0', '#b9b7a8', '#b4b2aa', '#5d6b35')]
        for qi, q in enumerate(self.w.get('shelters') or []):
            c, sn, y, s = math.cos(q['heading']), math.sin(q['heading']), self.v.at(q['x'], q['z']), G.Shape()
            hw, hd = q['w'] / 2, q['d'] / 2

            def T(u, h, v):
                return q['x'] + u * c + v * sn, y + h, q['z'] - u * sn + v * c

            def bx(u, h, v, hx, hy, hz, col):
                s.box(PNT, *T(u, h, v), hx, hy, hz, q['heading'], col)
            if q['kind'] == 'island':
                n = 26

                def ring(k, h):
                    e = lambda v: math.copysign(abs(v) ** .7, v)
                    return [T(e(math.cos(i / n * math.pi * 2)) * (hw - k), h, e(math.sin(i / n * math.pi * 2)) * (hd - k)) for i in range(n)]
                A, B, C, D, O = ring(0, -.1), ring(.03, .17), ring(.17, .17), ring(.17, .12), T(0, .27, 0)
                for i in range(n):
                    j = (i + 1) % n
                    m = [(A[i][e] + A[j][e]) / 2 - O[e] for e in range(3)]
                    face(s, CON, A[j], A[i], B[i], B[j], (m[0], 0, m[2]), col=KB)
                    face(s, CON, B[j], B[i], C[i], C[j], (0, 1, 0), col=KB)
                    face(s, SOD, D[j], D[i], O, O, (0, 1, 0), col=SO)
                self.add('Shelter_%d' % qi, s)
                continue
            n = max(2, round(q['w'] / 2.6) + 1)
            for i in range(n):
                u = -hw + .12 + (q['w'] - .24) * i / (n - 1)
                for v in (-hd + .12, hd - .3):
                    h = 2.12 if v < 0 else 2.42
                    bx(u, h / 2, v, .035, h / 2, .035, PO)
                beam(s, PNT, T(u, 2.1, -hd - .1), T(u, 2.5, hd + .12), .03, PO)
            m = round(q['w'] / .09)
            R1 = lambda i, v, d: T(-hw - .12 + (q['w'] + .24) * i / m, 2.17 + .4 * (v + hd) / q['d'] + (.022 if i % 2 else 0) - d, v)
            for i in range(m):      # 波板。UE は片面しか描かないので、裏も張る
                for d, up in ((0, 1), (.004, -1)):
                    face(s, PNT, R1(i, hd + .2, d), R1(i + 1, hd + .2, d), R1(i + 1, -hd - .15, d), R1(i, -hd - .15, d), (0, up, 0), col=RF)
            if q['kind'] == 'bus':
                bx(0, 1.12, -hd + .12, hw - .1, .88, .02, BK)
                for u in (-1, 1):
                    bx(u * (hw - .12), 1.12, -hd * .4, .02, .88, hd * .5, BK)
            else:
                bx(0, .42, -hd + .35, hw - .15, .025, .025, PO)
            self.add('Shelter_%d' % qi, s)

    # ── 店の看板: 同じ型の店でも屋号を1軒ずつ変える（src/world/signs.js と同じ並べ方。絵は T_signs） ──
    FACE = {'shop_a': (5.38, 3.19, 3.975, 2.85, 3.9), 'shop_b': (6.18, 3.19, 4.075, 3.1, 3.95)}      # 幅・中心の高さ・正面z・袖看板の柱(x, z)
    SIDE = (0, 1, 2, 3, 4, 5, 6, 7, 8, 15, 15, 15, 14, 9, 15, 14, 10, 1, 13, 15, 15, 15, 15, 15, 15, 15, 15, 12, 0, 11, 15, 15, 14, 15, 14, 15)

    def signs(self):
        s, HN, KEEP, e = G.Shape(), 36, 14, .0008      # KEEP=理容: 元の三色灯を残す
        shops = sorted((p for p in self.w.get('plots', []) if p['model'] in self.FACE), key=lambda p: p['x'] + p['z'] * .37)
        for i, p in enumerate(shops):
            w, fy, z, X, Z = self.FACE[p['model']]
            sn, c = math.sin(p['heading']), math.cos(p['heading'])
            y0 = p['y'] if p.get('y') is not None else self.v.at(p['x'], p['z'])

            def quad(pts, n, uv):
                q = [(p['x'] + a * c + d * sn, y0 + b, p['z'] - a * sn + d * c) for a, b, d in pts]
                face(s, 'M_Signs', *q, (n[0] * c + n[2] * sn, n[1], -n[0] * sn + n[2] * c), uv)
            no = (i * 11 + 3) % HN
            if p['model'] == 'shop_b' and no == KEEP:
                no = (no + 17) % HN
            u0, u1, v1, v0 = no % 3 * 584 / 2048 + e, (no % 3 + 1) * 584 / 2048 - e, no // 3 * 84 / 1024 + e, (no // 3 + 1) * 84 / 1024 - e      # v は下向き（glTF）
            full = lambda a, b, t, d: ((a, d), (b, d), (b, t), (a, t))      # 左下・右下・右上・左上
            edge = full(u0, u0 + .004, v1, v0)
            x, a, b, k = w / 2, fy - .42, fy + .42, z - .2
            quad(((-x, a, z), (x, a, z), (x, b, z), (-x, b, z)), (0, 0, 1), full(u0, u1, v1, v0))
            quad(((x, a, z), (x, a, k), (x, b, k), (x, b, z)), (1, 0, 0), edge)
            quad(((-x, a, k), (-x, a, z), (-x, b, z), (-x, b, k)), (-1, 0, 0), edge)
            quad(((-x, b, z), (x, b, z), (x, b, k), (-x, b, k)), (0, 1, 0), edge)
            quad(((-x, a, k), (x, a, k), (x, a, z), (-x, a, z)), (0, -1, 0), edge)
            if no == KEEP:
                continue
            # 袖看板: 軒下の柱に付く縦長の箱（道の両方向から読める）
            j = self.SIDE[no]
            U0, U1 = (1752 + j % 4 * 74) / 2048 + e, (1752 + (j % 4 + 1) * 74) / 2048 - e
            V1, V0 = j // 4 * 252 / 1024 + e, (j // 4 + 1) * 252 / 1024 - e
            uv, sd = full(U0, U1, V1, V0), full(U0, U0 + .003, V1, V0)
            h, t, A, B = .2, .16 if p['model'] == 'shop_a' else .09, .94, 2.24
            quad(((X + t, A, Z + h), (X + t, A, Z - h), (X + t, B, Z - h), (X + t, B, Z + h)), (1, 0, 0), uv)
            quad(((X - t, A, Z - h), (X - t, A, Z + h), (X - t, B, Z + h), (X - t, B, Z - h)), (-1, 0, 0), uv)
            quad(((X - t, A, Z + h), (X + t, A, Z + h), (X + t, B, Z + h), (X - t, B, Z + h)), (0, 0, 1), uv if p['model'] == 'shop_a' else sd)
            quad(((X - t, B, Z + h), (X + t, B, Z + h), (X + t, B, Z - h), (X - t, B, Z - h)), (0, 1, 0), sd)
        self.add('ShopSigns', s, hit=False)

    # ── 橋 ──
    def bridges(self):
        at = self.v.at
        for bi, b in enumerate(self.w.get('bridges', [])):
            s = G.Shape()
            pts, rail = b['pts'], b.get('rail')
            n, hw = len(pts), b['width'] / 2.0 + (.4 if rail else .75)
            for i in range(n - 1):
                a, c = pts[i], pts[i + 1]
                x, z, l, dx, dz, ry = seg((a[0], a[2]), (c[0], c[2]))
                y, nx, nz = (a[1] + c[1]) / 2, math.cos(ry), -math.sin(ry)
                s.box(CON, x, y - .36, z, hw, .33, l / 2 + .03, ry, lin('#e6e4dc'))
                if 0 < i < n - 2:      # 鉄の桁
                    for k in (-.5, .5) if rail else (-.62, 0, .62):
                        X, Z = x + nx * k * hw, z + nz * k * hw
                        s.box(PNT, X, y - 1.02, Z, .05, .36, l / 2 + .03, ry, GIRD)
                        for u in (-.7, -1.38):
                            s.box(PNT, X, y + u, Z, .17, .03, l / 2 + .03, ry, GIRD)
                if i in (1, n - 3):    # 橋台
                    by = min(at(x, z), y - 1.2) - 1.6
                    s.box(CON, x, (by + y - .68) / 2, z, hw + .25, (y - .68 - by) / 2, .55, ry)
                if not rail:
                    for k in (-1, 1):
                        X, Z = x + nx * k * (hw - .17), z + nz * k * (hw - .17)
                        s.box(CON, X, y + .1, Z, .17, .12, l / 2 + .03, ry)
                        s.box(PNT, X, y + .68, Z, .055, .46, .055, ry, STEEL)
                        for h in (.55, .85, 1.14):
                            beam(s, PNT, (X - dx * l / 2, y + h, Z - dz * l / 2), (X + dx * l / 2, y + h, Z + dz * l / 2), .045 if h > 1 else .03, STEEL)
                if (not rail and 2 < i < n - 4 and i % 6 == 4) or (rail and 1 < i < n - 3 and i % 3 == 1):
                    by = at(x, z) - 1     # 橋脚
                    if y - 1.9 > by:
                        s.box(CON, x, (by + y - 1.9) / 2, z, hw * .55, (y - 1.9 - by) / 2, .42, ry)
                        s.box(CON, x, y - 1.68, z, hw * .92, .27, .52, ry)
            self.add('Bridge_%d_%s' % (bi, b.get('road') or 'rail'), s)

    # ── 石垣・間知ブロック・護岸 ──
    PR = ((.02, -.165), (-.055, -.115), (-.055, -.060), (0, -.015), (0, .015), (-.055, .060), (-.055, .115), (.02, .165))

    def retain(self):
        for wi, R in enumerate(self.w.get('retain', [])):
            if 'cap' not in R:
                continue
            s = G.Shape()
            P, f, cap, kind = R['pts'], R['side'], R['cap'], R['kind']
            n, sea, stone = len(P), kind == 'sea', kind == 'stone'
            mat, cw = SEA if sea else STO if stone else KEN, .55 if sea else .30 if stone else .36
            cmat, ct = STO if stone else SEA if sea else CON, 0 if stone else .14
            pr = .035 if ct else 0.0
            V, arc = [], 0.0
            for i, p in enumerate(P):
                a, b = P[max(0, i - 1)], P[min(n - 1, i + 1)]

                def nn(q, r):
                    l = math.hypot(r[0] - q[0], r[1] - q[1]) or 1
                    return -(r[1] - q[1]) / l * f, (r[0] - q[0]) / l * f
                u = nn(a, p) if i else nn(p, b)
                v = nn(p, b) if i < n - 1 else u
                ox, oz = u[0] + v[0], u[1] + v[1]
                l = math.hypot(ox, oz) or 1
                ox, oz = ox / l, oz / l
                k = min(1.35, 1 / max(.5, ox * u[0] + oz * u[1]))
                if i:
                    arc += math.hypot(p[0] - a[0], p[1] - a[1])
                h = p[3] - p[2]
                le = (.02 if sea else min(.14 if stone else .20, .62 / max(h, .5))) * h
                V.append(dict(x=p[0], z=p[1], lo=p[2], hi=p[3], g=p[4] if len(p) > 4 else p[2], ox=ox * k, oz=oz * k, le=le, s=arc, w=math.sin(p[0] * 1.7 + p[1] * 2.3) * .5 + math.sin(p[0] * .6 - p[1] * .9) * .5))
            at = lambda v, o, y: (v['x'] + v['ox'] * o, y, v['z'] + v['oz'] * o)
            para = R.get('para')
            for a, b in zip(V, V[1:]):
                L = b['s'] - a['s']
                if L < .05:
                    continue
                # 壁の表は ox,oz（土の側）と反対を向く
                out, up = (-(a['ox'] + b['ox']) / 2, .15, -(a['oz'] + b['oz']) / 2), (0, 1, 0)
                back = (-out[0], .1, -out[2])

                def q(o0, y0, o1, y1, m, w, uv=None):
                    """a側の (奥行き, 高さ) 2つずつを、b側と結ぶ"""
                    A, B = [at(a, o0(a), y0(a)), at(a, o1(a), y1(a))], [at(b, o0(b), y0(b)), at(b, o1(b), y1(b))]
                    t = uv or (0, math.dist(A[0], A[1]), math.dist(B[0], B[1]))
                    face(s, m, A[0], B[0], B[1], A[1], w, ((a['s'], t[0]), (b['s'], t[0]), (b['s'], t[2]), (a['s'], t[1])))
                hi, le = (lambda v: v['hi']), (lambda v: v['le'])
                q(lambda v: 0, lambda v: v['lo'], le, lambda v: v['hi'] - ct, mat, out)
                if ct:
                    q(lambda v: v['le'] - pr, lambda v: v['hi'] - ct, lambda v: v['le'] - pr, hi, cmat, out)
                    q(lambda v: v['le'] + .02, lambda v: v['hi'] - ct, lambda v: v['le'] - pr, lambda v: v['hi'] - ct, cmat, (0, -1, 0))
                if para:
                    q(lambda v: v['le'] - pr, hi, lambda v: v['le'] - pr, lambda v: v['hi'] + para, SEA, out)
                    q(lambda v: v['le'] - pr, lambda v: v['hi'] + para, lambda v: .38, lambda v: v['hi'] + para, SEA, up)
                    q(lambda v: .38, lambda v: v['hi'] - .1, lambda v: .38, lambda v: v['hi'] + para, SEA, back)
                q(lambda v: v['le'] - pr, hi, lambda v: v['le'] + cw, lambda v: v['hi'] - .005, cmat, up)
                if sea:
                    q(lambda v: v['le'] + cw, hi, lambda v: cap + .5, lambda v: v['hi'] - .02, CON, up)
                else:
                    md, y1 = cap * .62, lambda v: v['hi'] + .05 + .05 * v['w']
                    q(lambda v: v['le'] + cw - .05, lambda v: v['hi'] - .03, lambda v: md, y1, SOD, up)
                    q(lambda v: md, y1, lambda v: cap + .55, lambda v: v['hi'] - .22, SOD, up)
            for e, d in ((0, 1), (n - 1, -1)):      # 端の面
                v, o = V[e], V[e + d]
                w = (v['x'] - o['x'], 0, v['z'] - o['z'])
                h = v['hi'] - v['lo']
                face(s, mat, at(v, 0, v['lo']), at(v, cap + .4, v['lo']), at(v, cap + .4, v['hi'] - .15), at(v, v['le'], v['hi']), w, ((0, 0), (cap, 0), (cap, h), (0, h)))
                if para:
                    face(s, SEA, at(v, 0, v['hi']), at(v, .38, v['hi']), at(v, .38, v['hi'] + para), at(v, 0, v['hi'] + para), w)
            if R.get('rail'):
                run = []
                for v in V + [None]:
                    if v is not None and v['hi'] - v['g'] > .85:
                        run.append(v)
                    else:
                        if len(run) > 2:
                            self.guard(s, run, at)
                        run = []
            self.add('Wall_%02d_%s' % (wi, kind), s)

    def guard(self, s, L, at):
        """ガードレール: 波形の板と支柱"""
        y0, o0 = .58, lambda v: v['le'] + .62
        for i, v in enumerate(L):
            beam(s, PNT, at(v, o0(v) + .09, v['hi'] - .3), at(v, o0(v) + .09, v['hi'] + y0 + .17), .057, POST, 7)
            if i in (0, len(L) - 1):
                beam(s, PNT, at(v, o0(v) - .03, v['hi'] + y0 - .165), at(v, o0(v) - .03, v['hi'] + y0 + .165), .07, RAILC, 8)
            if not i:
                continue
            u = L[i - 1]
            out = (-(u['ox'] + v['ox']), 0, -(u['oz'] + v['oz']))
            for (d0, h0), (d1, h1) in zip(self.PR, self.PR[1:]):
                q = (at(u, o0(u) + d0, u['hi'] + y0 + h0), at(v, o0(v) + d0, v['hi'] + y0 + h0), at(v, o0(v) + d1, v['hi'] + y0 + h1), at(u, o0(u) + d1, u['hi'] + y0 + h1))
                face(s, PNT, *q, out=out, col=RAILC)
                back = [tuple(p[e] + (-out[e] * .006 if e != 1 else 0) for e in range(3)) for p in q]
                face(s, PNT, *back, out=[-x for x in out], col=RAILC)

    # ── 屋敷の塀 ──
    def plaster(self):
        at, s = self.v.at, G.Shape()
        PL, TL, GP = lin('#e4dfd2'), lin('#3d4247'), lin('#a8a498')
        for w in self.w.get('walls', []):
            for a, b in zip(w['pts'], w['pts'][1:]):
                _, _, L, dx, dz, ry = seg(a, b)
                n = max(1, round(L / 2.4))
                for i in range(n):
                    t, d = (i + .5) * L / n, L / n / 2
                    x, z = a[0] + dx * t, a[1] + dz * t
                    y0, y1 = at(x - dx * d, z - dz * d), at(x + dx * d, z + dz * d)
                    lo, y, h = min(y0, y1) - .5, round((y0 + y1) * 2) / 4.0, d + .01
                    s.box(STO, x, (lo + y + .55) / 2, z, .2, (y + .55 - lo) / 2, h, ry)
                    s.box('M_Struct', x, y + (.55 + w['h']) / 2, z, .13, (w['h'] - .55) / 2, h, ry, PL)
                    s.box(PNT, x, y + w['h'] + .04, z, .31, .05, h + .02, ry, TL)
                    s.box(PNT, x, y + w['h'] + .14, z, .15, .06, h + .02, ry, TL)
            if len(w['pts']) > 2:
                a = w['pts'][0]
                y = at(a[0], a[1])
                s.box('M_Struct', a[0], y + 1.15, a[1], .36, 1.35, .36, 0, GP)
                s.box(STO, a[0], y + 2.56, a[1], .46, .07, .46, 0)
                s.box('M_Struct', a[0], y + 2.8, a[1], .17, .2, .17, 0, PL)
        self.add('PlasterWalls', s)

    # ── トンネルの口 ──
    def portals(self):
        s = G.Shape()
        for p in self.w.get('portals', []):
            h, hw = p['heading'], p['width'] / 2.0
            fx, fz, rx, rz = math.sin(h), math.cos(h), math.cos(h), -math.sin(h)
            top, y = 5.4 if p.get('kind') == 'rail' else 5.2, p['y'] - .1
            W2, HT = hw + 5, top + 3.6
            PT = lambda a, b, d=0.0: (p['x'] + rx * a + fx * d, y + b, p['z'] + rz * a + fz * d)
            arc = [(math.cos(math.pi * i / 14) * hw, top - hw * .8 + math.sin(math.pi * i / 14) * hw * .8) for i in range(15)]
            ring = [(hw, -1)] + arc + [(-hw, -1)]

            def far(q):
                if q[1] < 0:
                    return (math.copysign(W2, q[0]), -1)
                t = math.atan2(q[1], q[0])
                k = min(W2 / max(1e-3, abs(math.cos(t))), HT / max(1e-3, math.sin(t)))
                return (math.cos(t) * k, min(HT, math.sin(t) * k))
            for a, b in zip(ring, ring[1:]):
                face(s, CON, PT(*a, .6), PT(*b, .6), PT(*far(b), .6), PT(*far(a), .6), (fx, 0, fz), (a, b, far(b), far(a)))
                m = PT((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, -3)
                c = PT(0, top * .45, -3)
                face(s, CON, PT(*a, .6), PT(*b, .6), PT(*b, -7), PT(*a, -7), [c[e] - m[e] for e in range(3)], col=lin('#8a8a84'))
            s.box(CON, p['x'] + fx * .3, y + HT, p['z'] + fz * .3, W2 + .2, .25, .6, h)
            for k in (-1, 1):
                s.box(CON, p['x'] + rx * k * (W2 - .2) - fx, y + HT / 2, p['z'] + rz * k * (W2 - .2) - fz, .3, HT / 2, 1.6, h)
            s.box('M_Dark', p['x'] - fx * 6.6, y + top / 2, p['z'] - fz * 6.6, hw + .5, top / 2 + 1, .2, h, lin('#2a2a28'))
        self.add('Portals', s)

    # ── 神社の石段: 一定の勾配の線に沿って、踏み石3枚の段・斜めに通した耳石・親柱・両側の手すり ──
    def stairs(self):
        S, s = self.w.get('stairs'), G.Shape()
        GR, SR = [lin(c) for c in ('#96948b', '#8a887f', '#a19f95', '#7f7e75', '#8f9084')], lin('#5d6664')
        for S in ([S] if isinstance(S, dict) else S or []):
            _, _, L, ux, uz, ry = seg(S['a'], S['b'])
            n, hw = max(1, round(L / .42)), S['width'] / 2.0
            ya, yb = (S['ya'], S['yb']) if 'ya' in S else (self.v.at(*S['a']), self.v.at(*S['b']))
            Y = lambda t: ya + (yb - ya) * min(1.0, max(0.0, t / L))
            at = lambda t, o, y: (S['a'][0] + ux * t + uz * o, y, S['a'][1] + uz * t - ux * o)
            for i in range(n):
                y, c = Y((i + 1) * L / n) - .03, (-1, -.36 + .2 * (i % 3), .30 + .12 * (i * 5 % 4), 1)
                for k in range(3):
                    x, _, z = at((i + .62) * L / n, -(c[k] + c[k + 1]) / 2 * hw, 0)
                    s.box(STO, x, y - .17 - (i * 7 + k * 5) % 5 * .003, z, (c[k + 1] - c[k]) / 2 * hw - .006, .17, L / n * .62, ry, GR[(i * 3 + k * 2 + (i >> 2)) % 5])
            m, np = 9, 8
            for sd in (-1, 1):
                o0 = hw - .01 if sd > 0 else -hw - .36
                o1 = o0 + .37
                for i in range(m):
                    t0, t1, up, dn = i * L / m + .005, (i + 1) * L / m - .005, .30 + .006 * (i * 5 % 3), -1.5
                    col, q = GR[(i * 2 + (1 if sd > 0 else 3)) % 5], lambda t, o, e: at(t, o, Y(t) + e)
                    face(s, STO, q(t0, o0, up), q(t0, o1, up), q(t1, o1, up), q(t1, o0, up), (0, 1, 0), col=col)
                    for o, e in ((o0, -1), (o1, 1)):
                        face(s, STO, q(t0, o, dn), q(t1, o, dn), q(t1, o, up), q(t0, o, up), (uz * e, 0, -ux * e), col=col)
                    for t, e in ((t0, -1), (t1, 1)):
                        face(s, STO, q(t, o0, dn), q(t, o1, dn), q(t, o1, up), q(t, o0, up), (ux * e, 0, uz * e), col=col)
                for t in (-.16, L + .16):
                    x, y, z = at(t, sd * (hw + .175), Y(t))
                    s.box(STO, x, y + .2, z, .21, .62, .21, ry, GR[2])
                    s.box(STO, x, y + .85, z, .25, .05, .25, ry, GR[0])
                pr = None
                for i in range(np + 1):
                    t = .35 + (L - .7) * i / np
                    y = Y(t) + .28
                    a, b = at(t, sd * (hw + .17), y), at(t, sd * (hw + .17), y + .72)
                    beam(s, PNT, a, b, .022, SR)
                    if pr:
                        beam(s, PNT, pr, b, .024, SR)
                        beam(s, PNT, (pr[0], pr[1] - .36, pr[2]), (b[0], b[1] - .36, b[2]), .014, SR)
                    pr = b
        self.add('Stairs', s)

    # ── 仕上げの箱と丸棒（建設現場・塀の基礎と控え柱・質屋の石畳・ゲートボール場の枠と門） ──
    def site(self):
        Q, KIND = self.w.get('works') or {}, {'': CON, 'PAINT': PNT, 'RUST': RUS, 'WOOD': WOD}
        pal = {k: (KIND.get(m, CON), lin(c)) for k, (c, m) in (Q.get('pal') or {}).items()}
        look, solid, hide = G.Shape(), G.Shape(), G.Shape()      # 見た目だけ・当たりあり・当たりだけ（描かない）
        for x, y, z, hx, hy, hz, ry, c, k in Q.get('boxes') or []:
            m, col = pal[c]
            (hide if k == 2 else solid if k else look).box(m, x, y, z, hx, hy, hz, ry, col)
        for a, b, c, d, e, f, r, k in Q.get('beams') or []:
            beam(look, pal[k][0], (a, b, c), (d, e, f), r, pal[k][1], 10 if r > .1 else 3 if r < .012 else 6)
        self.add('SiteLook', look, False)
        self.add('SiteSolid', solid)
        self.add('HiddenSite', hide, True, False)

    # ── 跳び台（activities.json の stunts。寸法は src/mission/activities.js の ramp と同じ） ──
    def ramps(self):
        """見えるのは足場板と桁と筋交い。車が乗るのは、すき間のない1枚の坂（描かない）"""
        L, W, H, E, r = 4.6, 2.5, 1.35, 1.4, random.Random(11)
        w = W / 2
        for j in self.jumps:
            look, hide, sn, cs = G.Shape(), G.Shape(), math.sin(j['h']), math.cos(j['h'])
            y0 = self.v.at(j['x'], j['z'])
            b = self.v.at(j['x'] - sn * L, j['z'] - cs * L) - y0      # 坂の足もとの地面（台の先の地面から見た高さ）
            lo = b - .05
            rise = (H - lo) / L
            T = lambda x, y, z: (j['x'] + x * cs + z * sn, y0 + y, j['z'] - x * sn + z * cs)
            up = lambda x, y, z: (x * cs + z * sn, y, -x * sn + z * cs)
            top = lambda z: H + rise * z
            tone = lambda t: lin('#%02x%02x%02x' % tuple(int(255 * min(1, t * k)) for k in (1.12, .97, .76)))
            bar = lambda p, q, a, h, t, n=(0, 1, 0): board(look, WOD, T(*p), T(*q), a, h, tone(t), up(*n))
            tilt = lambda k: G.norm3((0, 1, -k))
            for i in range(19):
                z, e = -L + (i + .5) * L / 19, (r.random() - .5) * .07
                bar((-w + e, top(z) - .0225, z), (w + e, top(z) - .0225, z), L / 19 * .94, .045, .52 + r.random() * .34, tilt(rise))
            for i in range(11):      # 足もとの渡し板。坂の半分の傾きで、乗り上げの衝撃を減らす
                z, e = -L - E + (i + .5) * 2 * E / 11, (r.random() - .5) * .05
                y = lo + (z + L + E) * rise / 2
                bar((-w + e, y, z), (w + e, y, z), 2 * E / 11 * .94, .04, .5 + r.random() * .3, tilt(rise / 2))
            for x in (-w + .12, 0, w - .12):
                bar((x, top(-L) - .10, -L + .05), (x, top(0) - .13, -.04), .09, .15, .5)
                for z in (-.12, -L * .36, -L * .66):
                    bar((x, b * -z / L - .5, z), (x, top(z) - .12, z), .1, .1, .46, (0, 0, 1))
            for x in (-w + .05, w - .05):
                for p, q in (((b * .36 + .10, -L * .36), (H - .22, -.14)), ((.16, -.14), (top(-L * .36) - .2, -L * .36)), ((.13, -.12), (b * .66 + .13, -L * .66))):
                    bar((x,) + p, (x,) + q, .035, .09, .55)
            for y in (.22, H * .55):
                bar((-w, y, -.05), (w, y, -.05), .035, .1, .55)
            bar((-w, .24, -.02), (w, H - .24, -.02), .03, .09, .62)
            self.add('Ramp_' + j['id'], look, False)
            toe = lo + rise * E + .002
            f = lambda out, *q: face(hide, WOD, *(T(*p) for p in q), up(*out))
            f((0, 1, 0), (-w, lo, -L), (w, lo, -L), (w, H, 0), (-w, H, 0))
            f((0, 1, 0), (-w, lo, -L - E), (w, lo, -L - E), (w, toe, -L + E), (-w, toe, -L + E))
            f((0, 0, 1), (-w, -.6, 0), (w, -.6, 0), (w, H, 0), (-w, H, 0))
            for k in (-1, 1):
                f((k, 0, 0), (k * w, b - .5, -L), (k * w, -.6, 0), (k * w, H, 0), (k * w, lo, -L))
            self.add('HiddenRamp_' + j['id'], hide, True, False)

    # ── 取水堰（魚の通り道つき） ──
    def weirs(self):
        s = G.Shape()
        for R in self.w.get('rivers', []):
            for f in R.get('falls', []):
                if f.get('kind') != 'weir':
                    continue
                h, hw = f['heading'], f['width'] / 2.0 + 1.5
                sx, sz, fx, fz = math.cos(h), -math.sin(h), math.sin(h), math.cos(h)
                B = lambda a, y, d, hx, hy, hz, m=CON, c=WHITE: s.box(m, f['x'] + sx * a + fx * d, y, f['z'] + sz * a + fz * d, hx, hy, hz, h, c)
                B(0, f['top'] - 1.12, 0, hw, 1.0, .45, DIT)
                B(0, f['bottom'] - .95, 2.6, hw, .6, 2.4, DIT)
                for k in (-1, 1):
                    B(k * (hw + .2), f['top'] + .1, .8, .35, 1.7, 3.6)
                    B(k * (hw + .2), f['top'] + 2.35, -1.6, .12, .6, .12, PNT, STEEL)
                B(hw - 1.6, f['top'] - .35, -.2, .16, 1.1, 1.1)
                for k in range(5):
                    B(hw - .75, f['top'] - .5 - k * .14, .7 + k * .85, .7, .55, .12, DIT)
        self.add('Weirs', s)

    # ── 岸壁・防波堤 ──
    def harbor(self):
        S = self.w.get('sea') or {}
        s, H = G.Shape(), S.get('harbor')
        YL = lin('#c9a53a')
        if H:
            Q = H['quayY']
            for line in (H.get('quay') or [], H.get('quay2') or []):
                for i, (a, b) in enumerate(zip(line, line[1:])):
                    x, z, L, dx, dz, ry = seg(a, b)
                    s.box(SEA, x - dz * .15, Q - 3.4, z + dx * .15, 1.25, 3.43, L / 2 + .05, ry)
                    for t in (-.25, .25):      # 車止め（黄色と灰色を交互に）
                        c = (i + (t > 0)) % 2
                        s.box(PNT if c else CON, x - dz * .15 + dx * L * t - dz * .95, Q + .12, z + dx * .15 + dz * L * t + dx * .95, .11, .11, L * .21, ry, YL if c else WHITE)
        for bi, B in enumerate(S.get('breakwater') or []):
            T, sd = -.75, 1 if bi else -1
            for i, (a, b) in enumerate(zip(B, B[1:])):
                n = max(1, round(math.hypot(b[0] - a[0], b[1] - a[1]) / 6))
                at = lambda t: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
                for k in range(n):
                    x, z, L, dx, dz, ry = seg(at(k / n), at((k + 1) / n))
                    dy = ((k * 7 + i * 3) % 5) * .012
                    s.box(SEA, x, T - 4 + dy, z, 2.1, 4, L / 2 - .02, ry)
                    s.box(SEA, x + dz * sd * 1.75, T + .55 + dy, z - dx * sd * 1.75, .35, .6, L / 2 - .02, ry)
                s.box(SEA, b[0], T - 4, b[1], 2.1, 3.99, 2.1, .4)
            e = B[-1]
            beam(s, PNT, (e[0], T, e[1]), (e[0], T + 3.6, e[1]), .32, lin('#b8433a' if bi else '#e6e4dc'), 12)
            s.box(PNT, e[0], T + 3.75, e[1], .5, .12, .5, 0, STEEL)
            beam(s, PNT, (e[0], T + 3.8, e[1]), (e[0], T + 4.5, e[1]), .2, lin('#d85a40' if bi else '#5fae7a'), 10)
        self.add('Harbor', s)

    # ── 草競馬の柵 ──
    def track(self):
        T, s = self.w.get('racetrack'), G.Shape()
        if not T:
            return
        W, half = lin('#e9e8e2'), T['width'] / 2.0 + .35
        n = round((2 * math.pi * T['r'] + 4 * T['straight']) / 2.6)
        for sd in (-1, 1):
            pv = None
            for i in range(n + 1):
                x, z, _ = track_point(T, i / float(n), sd * half)
                if sd > 0 and pv and abs(z - T['finish']['z']) < 9 and x > T['cx']:
                    pv = None      # 観客席側の入口
                    continue
                s.box(PNT, x, T['y'] + .5, z, .04, .55, .04, 0, W)
                if pv:
                    beam(s, PNT, (pv[0], T['y'] + 1.05, pv[1]), (x, T['y'] + 1.05, z), .05, W)
                pv = (x, z)
        for o in (-half - .5, half + .5):
            s.box(PNT, T['finish']['x'] + o, T['y'] + 2.2, T['finish']['z'], .08, 2.2, .08, 0, lin('#d9d6cc'))
            s.box(PNT, T['finish']['x'] + o, T['y'] + 4.6, T['finish']['z'], .38, .38, .03, 0, lin('#c8392c'))
        self.add('TrackFence', s)

    # ── 洞窟 ──
    def cave(self):
        C = (self.w.get('hidden') or {}).get('cave')
        if not C:
            return
        s, nz = G.Shape(), self.v.nz
        fs, fc, L = math.sin(C['heading']), math.cos(C['heading']), 16.0      # 広さ・奥行き・でこぼこは src/world/line.js の cave と同じ式

        def put(x, y, z):
            return (C['x'] + x * fc + z * fs, C['y'] - .5 + y, C['z'] - x * fs + z * fc)

        def inner(a, t, r):
            c, q = math.cos(a), math.sin(a)
            n = 1 + (nz(c * 2.2 + 5, t * 7 + q * 1.6) - .5) * .2 + (nz(c * 6 + 9, t * 19 + q * 5) - .5) * .06
            return put(c * r * n * 1.1, q * r * n, 2.4 + (nz(c * 1.6, q * 1.6 + 7) - .5) * .7 - t * L)

        def outer(a, t, r):
            c, q = math.cos(a), math.sin(a)
            n = .94 + nz(c * 1.7 + 5, t * 4 + q * 1.3) * .13 + nz(c * 5 + 9, t * 13 + q * 4) * .035
            return put(c * r * n * 1.1, q * r * n, 1.7 + nz(c * 2, q * 2 + 7) * .5 - t * L)
        ri = lambda t: (3.3 - t * .35) * (1 - (t - .92) * 12.5 if t > .92 else 1)
        ro = lambda t: (5.2 + math.sin(t * 3.1) * 1.6) * (1 - (t - .85) * 5 if t > .85 else 1)
        lip = lambda a, t: [u + (v - u) * t for u, v in zip(inner(a, 0, 3.3), outer(a, 0, ro(0)))]
        for fn, N, M, out, shade, wd, dp in ((lambda a, t: inner(a, t, ri(t)), 26, 26, -1, .55, 3.5, 5.3), (lambda a, t: outer(a, t, ro(t)), 40, 34, 1, 1.0, 5.5, 5.3), (lip, 26, 5, 0, .8, 4.0, .7)):
            sheet(s, 'M_Rock', fn, N, M, lambda q, i, j: (fs, 0, fc) if not out else [(q[e] - put(0, 0, 2.4 - j / M * L)[e]) * out for e in range(3)],
                  lambda q: G.col16([k * shade * (.5 + .5 * nz(q[0], q[2])) for k in (.20, .19, .16)] + [1]), wd, dp)
        self.add('Cave', s)

    # ── 線路 ──
    def railway(self):
        R, s = self.w.get('railway'), G.Shape()
        if not R:
            return
        y, acc, cr = R['y'], 0.0, self.w.get('crossings') or []
        pts = [p for p in R['pts'] if abs(p[0]) <= 474]
        for a, b in zip(pts, pts[1:]):
            x, z, l, dx, dz, ry = seg(a, b)
            for k in (-1, 1):
                X, Z = x - dz * k * .535, z + dx * k * .535
                s.box(RUS, X, y + .02, Z, .034, .085, l / 2 + .01, ry)
                s.box(PNT, X, y + .107, Z, .03, .006, l / 2 + .01, ry, lin('#b8bcbd'))
            while acc < l:
                X, Z = a[0] + dx * acc, a[1] + dz * acc
                acc += .68
                if not any(math.hypot(c['x'] - X, c['z'] - Z) < 4.6 for c in cr):
                    s.box(WOD, X, y - .12, Z, 1.05, .07, .1, ry, lin('#8b7259'))
            acc -= l
        for c in cr:
            self.deck(s, R, c)
        self.add('Railway', s, False)

    def deck(self, s, R, c):
        """踏切: 線路と道の交点に、道の面とそろえた敷板とレールを通す"""
        rd, X = next((r['pts'] for r in self.w.get('roads', []) if r.get('id') == c.get('road')), None), None
        for a, b in zip(R['pts'], R['pts'][1:]) if rd else ():
            for p, q in zip(rd, rd[1:]):
                ux, uz, vx, vz = b[0] - a[0], b[1] - a[1], q[0] - p[0], q[2] - p[2]
                k = ux * vz - uz * vx
                if not k or X:
                    continue
                t, u = ((p[0] - a[0]) * vz - (p[2] - a[1]) * vx) / k, ((p[0] - a[0]) * uz - (p[2] - a[1]) * ux) / k
                if 0 <= t <= 1 and 0 <= u <= 1:
                    X = (a[0] + ux * t, a[1] + uz * t, math.atan2(ux, uz), abs(k) / math.hypot(ux, uz) / math.hypot(vx, vz))
        if not X:
            return
        x0, z0, ry, cut = X
        sn, k, half = math.sin(ry), math.cos(ry), (c['width'] / 2.0 + .75) / cut
        n = round(half / .75)
        l, A, B, RUB, RT = half / n, lin('#a9a69c'), lin('#8d8a80'), lin('#4c4b48'), lin('#b8bcbd')
        for i in range(n * 2):
            v = -half + (i + .5) * l
            top = max(self.v.at(x0 + sn * (v + p) + k * q, z0 + k * (v + p) - sn * q) for p in (-1.4, 0, 1.4) for q in (-1.6, -.8, 0, .8, 1.6))      # まわりの一番高い所に合わせる

            def at(u, h, hw, hh, hl, m, col):
                s.box(m, x0 + sn * v + k * u, top + .022 + h - hh, z0 + k * v - sn * u, hw, hh, hl, ry, col)
            for u in (-1, 1):
                at(u * .225, .082, .218, .09, l / 2 - .012, CON, B if i % 2 else A)
                at(u * .86, .078, .265, .09, l / 2 - .012, CON, A if i % 2 else B)
                at(u * .535, .062, .09, .05, l / 2, CON, RUB)
                at(u * .535, .094, .034, .05, l / 2 + .004, PNT, RT)

    # ── 用水路（地面は素材のほうで抜いてある） ──
    SEC = ((-.52, .035), (-.52, .05), (-.3, .05), (-.27, -.42), (.27, -.42), (.3, .05), (.52, .05), (.52, .035))

    def ditches(self):
        s, at = G.Shape(), self.v.at
        for L in self.w.get('ditches', []):
            pv, arc = None, 0.0
            for i, q in enumerate(L):
                n = side([(p[0], 0, p[1]) for p in L], i)
                y = at(q[0], q[1])
                if i:
                    arc += math.hypot(q[0] - L[i - 1][0], q[1] - L[i - 1][1])
                P = lambda o, h: (q[0] + n[0] * o, y + h, q[1] + n[1] * o)
                row = [P(o, h) for o, h in self.SEC]
                wat = [P(-.285, -.17), P(.285, -.17)]
                if pv:
                    cx = [(pv[0][3][e] + row[4][e]) / 2 for e in range(3)]
                    for e in range(len(row) - 1):
                        lip = self.SEC[e][1] >= 0 and self.SEC[e + 1][1] >= 0
                        A, B, C, D = pv[0][e], pv[0][e + 1], row[e + 1], row[e]
                        m = [(A[k] + C[k]) / 2 for k in range(3)]
                        o = (0, 1, 0) if lip and e in (1, 5) else (m[0] - cx[0], .1, m[2] - cx[2]) if lip else (cx[0] - m[0], .6, cx[2] - m[2])
                        d = math.dist(A, B)
                        face(s, CON if lip else DIT, A, B, C, D, o, ((0, pv[2]), (d, pv[2]), (d, arc), (0, arc)))
                    top_quad(s, 'M_Ditch', [pv[1][0], pv[1][1], wat[1], wat[0]], WHITE, [(0, pv[2]), (.57, pv[2]), (.57, arc), (0, arc)])
                pv = (row, wat, arc)
        self.add('Ditches', s, False, False)

    # ── 電線 ──
    WIRES = ((-.85, 9.4, .021), (-.3, 9.4, .022), (.85, 9.4, .020), (-.65, 8.7, .026), (.65, 8.7, .025), (0, 7.2, .033), (.05, 6.75, .036))

    def wires(self):
        s, BK = G.Shape(), lin('#15171a')

        def wire(A, B, sag, r=.011, n=10):
            pv = None
            for i in range(n + 1):
                t = i / float(n)
                q = [A[k] + (B[k] - A[k]) * t for k in range(3)]
                q[1] -= 4 * sag * t * (1 - t)
                if pv:
                    l = math.hypot(q[0] - pv[0], q[2] - pv[2]) or .01
                    # 三角の断面の細い棒。どこから見ても細い線に見える
                    nx, nz = -(q[2] - pv[2]) / l * r, (q[0] - pv[0]) / l * r
                    of = ((nx, -r * .6, nz), (0, r, 0), (-nx, -r * .6, -nz))
                    for a, b in ((0, 1), (1, 2), (2, 0)):
                        o = [of[a][k] + of[b][k] for k in range(3)]
                        face(s, 'M_Wire', [pv[k] + of[a][k] for k in range(3)], [q[k] + of[a][k] for k in range(3)], [q[k] + of[b][k] for k in range(3)], [pv[k] + of[b][k] for k in range(3)], o, col=BK)
                pv = q
        for l in self.w.get('poles', []):
            for a, b in zip(l['pts'], l['pts'][1:]):
                L = math.hypot(b[0] - a[0], b[2] - a[2])
                if L > 75:
                    continue
                q = lambda p, o, y: (p[0] + math.cos(p[3] if len(p) > 3 else 0) * o, p[1] + y, p[2] - math.sin(p[3] if len(p) > 3 else 0) * o)
                for o, y, sg in self.WIRES:
                    wire(q(a, o, y), q(b, o, y), L * sg)
        for d in self.w.get('drops', []):
            wire(d[:3], d[3:6], .45, .008, 7)
        self.add('Wires', s, False)

    # ── 路面の字と線（横断歩道・停止線） ──
    def marks(self):
        s, at = G.Shape(), self.v.at
        roads = self.w.get('roads', [])

        def bar(x, z, dx, dz, w, l):
            nx, nz = -dz, dx
            m = max(1, math.ceil(l / .7))
            for i in range(m):
                q = []
                for a, b in ((-1, i / m), (1, i / m), (1, (i + 1) / m), (-1, (i + 1) / m)):
                    X, Z = x + nx * a * w / 2 + dx * (b - .5) * l, z + nz * a * w / 2 + dz * (b - .5) * l
                    q.append((X, at(X, Z) + .072, Z))
                top_quad(s, 'M_RoadLine', q, WHITE, [(p[0] / 2.2, p[2] / 2.2) for p in q])
        for r in roads:
            if r.get('surface') != 'asphalt' or r['width'] > 5:
                continue
            for pts in (r['pts'], r['pts'][::-1]):
                maj = [q for q in roads if q is not r and q['width'] > r['width'] and near_line(q['pts'], pts[0][0], pts[0][2]) < 4]
                if not maj or len(pts) < 9:
                    continue
                i = 1
                while i < len(pts) - 6 and near_line(maj[-1]['pts'], pts[i][0], pts[i][2]) < maj[-1]['width'] / 2 + .9:
                    i += 1
                p, p2 = pts[i], pts[i + 2]
                l = math.hypot(p[0] - p2[0], p[2] - p2[2]) or 1
                dx, dz = (p[0] - p2[0]) / l, (p[2] - p2[2]) / l
                two = r.get('lanes', 1) > 1
                off = -r['width'] / 4.0 if two else 0.0
                w = r['width'] / 2.0 - .4 if two else r['width'] - .6
                bar(p[0] - dz * off, p[2] + dx * off, dz, -dx, .4, w)
        # 横断歩道: 広い舗装の道どうしが交わる所
        main = [r for r in roads if r.get('surface') == 'asphalt' and r['width'] >= 6]
        done = []
        for a in main:
            for i, q in enumerate(a['pts'][3:-3]):
                o = [b for b in main if b is not a and near_line(b['pts'][2:-2], q[0], q[2]) < 1.2]
                if not o or any(math.hypot(q[0] - d[0], q[2] - d[1]) < 25 for d in done):
                    continue
                done.append((q[0], q[2]))
                for r, wide in ((a, o[0]['width']), (o[0], a['width'])):
                    k = min(range(1, len(r['pts']) - 1), key=lambda e: math.hypot(r['pts'][e][0] - q[0], r['pts'][e][2] - q[2]))
                    A, B = r['pts'][k - 1], r['pts'][k + 1]
                    l = math.hypot(B[0] - A[0], B[2] - A[2]) or 1
                    dx, dz = (B[0] - A[0]) / l, (B[2] - A[2]) / l
                    for e in (-1, 1):
                        d = wide / 2.0 + 2.9
                        for m in range(-3, 4):
                            if abs(m * .9) < r['width'] / 2.0 - .3:
                                bar(q[0] + dx * d * e - dz * m * .9, q[2] + dz * d * e + dx * m * .9, dx, dz, .45, 2.6)
        self.add('RoadMarks', s, False, False)
