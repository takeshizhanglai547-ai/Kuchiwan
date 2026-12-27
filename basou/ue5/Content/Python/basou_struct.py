# -*- coding: utf-8 -*-
"""橋・石垣・坑口・石段・塀・線路・用水路・電線・堰・漁港など、置き物のモデルではない構造物の形。Pythonの標準機能だけで動く。

数字はすべて world.json から読む。寸法と色は Web版の src/world/roads.js と mason.js に合わせてある。
Works(village).all() が [(名前, 形, ぶつかるか, 影を落とすか)] を返す。uv は 1=1m。
"""
import math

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


def seg(a, b):
    """2点(x,z)の 真ん中・長さ・向き"""
    l = math.hypot(b[0] - a[0], b[1] - a[1]) or .01
    dx, dz = (b[0] - a[0]) / l, (b[1] - a[1]) / l
    return (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, l, dx, dz, math.atan2(dx, dz)


class Works:
    def __init__(self, v):
        self.v, self.w, self.out = v, v.w, []

    def add(self, name, s, hit=True, cast=True):
        if s.tris():
            self.out.append((name, s, hit, cast))

    def all(self):
        self.out = []
        for f in (self.bridges, self.retain, self.plaster, self.portals, self.stairs, self.weirs, self.harbor, self.track, self.cave, self.railway, self.ditches, self.wires, self.marks):
            f()
        return self.out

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

    # ── 石段 ──
    def stairs(self):
        S, at, s = self.w.get('stairs'), self.v.at, G.Shape()
        for S in ([S] if isinstance(S, dict) else S or []):
            _, _, L, ux, uz, ry = seg(S['a'], S['b'])
            n = max(1, round(L / .42))
            for i in range(n):
                t = (i + .5) * L / n
                x, z = S['a'][0] + ux * t, S['a'][1] + uz * t
                s.box(STO, x, at(x + ux * .1, z + uz * .1) - .15, z, S['width'] / 2, .22, L / n * .56, ry)
            for sd in (-1, 1):
                for i in range(int(L) + 1):
                    o = S['width'] / 2 + .2
                    x, z = S['a'][0] + ux * (i + .5) + uz * sd * o, S['a'][1] + uz * (i + .5) - ux * sd * o
                    s.box(CON, x, at(x, z), z, .18, .3, .55, ry)
            pr = None
            for i in range(8):
                x, z = S['a'][0] + ux * L * i / 7, S['a'][1] + uz * L * i / 7
                y = at(x, z)
                beam(s, PNT, (x, y - .1, z), (x, y + .86, z), .024, STEEL)
                if pr:
                    beam(s, PNT, pr, (x, y + .86, z), .024, STEEL)
                pr = (x, y + .86, z)
        self.add('Stairs', s)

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
        fs, fc, L = math.sin(C['heading']), math.cos(C['heading']), 15.0

        def at(a, t, r):
            n = 1 + (nz(a * 1.7 + r, t * 5 + r * 3) - .5) * .5
            x, y, z = math.cos(a) * r * n * 1.05, math.sin(a) * r * n, 1.5 - t * L
            return (C['x'] + x * fc + z * fs, C['y'] - .4 + y, C['z'] - x * fs + z * fc)
        N, M = 22, 22
        p = s.prim('M_Rock')
        for inside in (True, False):
            k0 = p.count()
            for j in range(M + 1):
                t = j / float(M)
                r = (2.9 - t * 1.2) * (1 - (t - .93) * 13 if t > .93 else 1) if inside else (4.7 + math.sin(t * 3.1) * 1.8) * (1 - (t - .85) * 5 if t > .85 else 1)
                for i in range(N + 1):
                    a = i / float(N) * math.pi
                    q, c = at(a, t, r), at(a, t, 0.0)
                    p.pos.extend(q)
                    p.nrm.extend(G.norm3([(q[e] - c[e]) * (-1 if inside else 1) for e in range(3)]))
                    p.uv.extend((a * r / 3.0, t * L / 3.0))
                    v = .5 + .5 * nz(q[0], q[2])
                    p.col.extend(G.col16((.20 * v, .19 * v, .16 * v, 1)))
            for j in range(M):
                for i in range(N):
                    a = k0 + j * (N + 1) + i
                    tri_like(p, a, a + 1, a + N + 1)
                    tri_like(p, a + 1, a + N + 2, a + N + 1)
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
            for o in (-1.25, 0, 1.25):
                s.box(CON, c['x'], y + .02, c['z'] + o * .73, c['width'] / 2 + .6, .075, .31, 0)
        self.add('Railway', s, False)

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
