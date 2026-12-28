"""造形キット。ゲーム座標(X右=東, Y上, +Z前)で組み、書き出し時にBlender座標へ変換する。
面は1枚のトリムシート(trim)か細部アトラス(detail)へ割り付け、頂点カラーに塗色×AOを焼く。"""
import math, os, json, numpy as np, bpy, bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
import trim, detail
from common import *
PI = math.pi
TL = trim.LAY; PER = trim.PER; TW = 2048
DL, _ = detail.pack()
CELLW = [2048, detail.SIZEH]
ARCH = [False]
def use_arch():
    """建物用: 帯と細部アトラスを写真ベースの専用シートへ切り替える"""
    import arch_tex, bdet
    TL.clear(); TL.update(arch_tex.LAY); DL.clear(); DL.update(bdet.pack()[0]); CELLW[:] = [bdet.W, bdet.SIZEH]; ARCH[0] = True
    MATDEF['M_detail'] = dict(base='bdet_base.png', rough=.74); MATDEF['M_window'] = dict(base='bdet_base.png', rough=.6); MATDEF['M_glass'] = dict(color=(.72, .80, .82), rough=.06, opacity=.22)
    for k in ('arch', 'arch2'): MATDEF['M_' + k] = dict(base=k + '_base.png', normal=k + '_normal.png', orm=k + '_orm.png')
def srgb(c): return tuple((v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4) for v in c)
def hexc(h): h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
WHITE = (1, 1, 1)
def V(*a): return np.array(a if len(a) > 1 else a[0], float)
def unit(v): v = np.asarray(v, float); return v / (np.linalg.norm(v) + 1e-12)
def rotY(a): c, s = math.cos(a), math.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def rotX(a): c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def rotZ(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
def bez(p, n):
    """Catmull-Rom 補間でn点"""
    p = np.asarray(p, float); m = len(p); out = []
    for q in np.linspace(0, m - 1, n):
        i = min(int(q), m - 2); t = q - i; a = p[max(i - 1, 0)]; b = p[i]; c = p[i + 1]; d = p[min(i + 2, m - 1)]
        out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out)

class Part:
    """1ノード分の面集合"""
    def __init__(s, name, pivot=(0, 0, 0), extras=None, ao=True): s.name = name; s.pivot = V(pivot); s.faces = []; s.extras = extras or {}; s.ao = ao; s.kids = []; s.gid = 0; s.inst = {}; s.ns = None

class Model:
    def __init__(s, id, tags=()):
        s.id = id; s.tags = list(tags); s.root = Part('MESH'); s.parts = [s.root]; s.lod = None; s.cur = s.root; s.cols = []; s.colm = []; s.empties = []; s.M = [np.eye(4)]; s.tint = WHITE; s.rng = np.random.default_rng(sum(map(ord, id)) * 7919); s.aodist = 1.4; s.aomin = .3; s.aoground = True; s.solidbody = 'enterable' not in tags and id not in ('shed', 'garage', 'grandstand', 'ja_market')
    # -- 階層/変換
    def part(s, name, pivot=(0, 0, 0), extras=None, ao=True):
        p = Part(name, s.X(pivot), extras, ao); s.parts.append(p); return _Ctx(s, p)
    def lod1(s):
        if not s.lod: s.lod = Part('LOD1', ao=False)
        return _Ctx(s, s.lod)
    def at(s, x=0, y=0, z=0, ry=0, rx=0, rz=0, sc=1): 
        m = np.eye(4); sc = V(sc) if np.ndim(sc) else V(sc, sc, sc); m[:3, :3] = rotY(ry) @ rotX(rx) @ rotZ(rz) @ np.diag(sc); m[:3, 3] = (x, y, z); return _Mat(s, m)
    def col_(s, c): return _Tint(s, c)
    def X(s, p): m = s.M[-1]; return m[:3, :3] @ V(p) + m[:3, 3]
    # -- 低レベル
    def face(s, pts, uvs, mat, smooth=0, c=None, normals=None, raw=False):
        L = s.__dict__.get('lit')
        if L and mat == 'M_window':
            if L == 'off': mat = 'M_detail'; k = (tuple(s.tint) if c is None else c); c = tuple(v * .62 for v in k) if np.ndim(k) == 1 else [tuple(v * .62 for v in q) for q in k]
            else: normals = [unit(s.M[-1][:3, :3] @ V(*dict(warm=(0, .82, .57), white=(0, .52, .854), night=(0, -.52, .854))[L]))] * len(pts)
        P = [V(p) if raw else s.X(p) for p in pts]
        if not raw and np.linalg.det(s.M[-1][:3, :3]) < 0: P = P[::-1]; uvs = uvs[::-1]; normals = normals[::-1] if normals is not None else None
        s.cur.faces.append((P, [tuple(u) for u in uvs], mat, smooth, tuple(s.tint) if c is None else (tuple(c) if np.ndim(c) == 1 else [tuple(q) for q in c]), normals))
    def lamp(s, k):
        """この中の M_window の夜の点き方。warm=電球色で必ず点く white=蛍光灯の色で必ず点く night=夜だけ現れて光る(色は頂点色そのまま、影なし) off=点かない None=棟ごとの乱数。面の向き(法線のy)で伝え、inst.js が読む"""
        return _Lit(s, k)
    def gid(s): s.cur.gid += 1; return s.cur.gid
    def noshadow(s, on=True):
        """この中で描いた面は子ノード 'n' へ分ける(ゲーム側で影を落とさない印。下に影を落とす板があるときだけ使う)"""
        p = s.cur
        if not on or not any(p is q for q in s.parts): return _Ctx(s, p)
        if p.ns is None: p.ns = Part(p.name + '_n', p.pivot, ao=p.ao)
        p.ns.gid = max(p.ns.gid, p.gid); return _Ctx(s, p.ns)
    def stamp(s, key, draw, x=0, y=0, z=0, ry=0, rx=0, rz=0, sc=1, mat=None, ao=True):
        """draw(m) を原点で1回だけ描き、同じ key は写しを置く。明るさは置き場所の隠れ具合で3段階(LOD1の中では普通に描く)"""
        with (_Mat(s, mat) if mat is not None else s.at(x, y, z, ry, rx, rz, sc)):
            if s.cur is s.lod or np.linalg.det(s.M[-1][:3, :3]) <= 0: draw(s); return
            def cap():
                o, M_, t_ = s.cur, s.M, s.tint; s.cur = Part('c'); s.M = [np.eye(4)]; s.tint = WHITE
                try: draw(s); return s.cur.faces
                finally: s.cur, s.M, s.tint = o, M_, t_
            s.inst(('ao',) + tuple(key) if ao else key, cap, np.eye(4))
    def inst(s, key, make, mat):
        """同じ面の組を何度も置く(形は1回だけ書き出す)。make()->faces はローカル座標、mat=現在の座標系から見た4x4。AOは掛からない"""
        if key not in s.cur.inst: s.cur.inst[key] = (make(), [])
        s.cur.inst[key][1].append(s.M[-1] @ mat)
    # -- トリムシート面
    def poly(s, pts, band, u=None, c=None, s0=None, t0=None, smooth=0, mat=None, sub=None, off=None):
        """平面多角形(外から見て反時計回り)を帯へ投影。帯高/周期を超える分は分割。u=木目/横方向。band='flat' は模様なしの塗装面"""
        if band == 'flat': k = s.tint if c is None else c; s.face(pts, [(0, 0)] * len(pts), 'M_plastic', smooth, [k(s.X(p)) for p in pts] if callable(k) else k); return
        P = np.array([V(p) for p in pts]); n = np.zeros(3)
        for i in range(len(P)): n += np.cross(P[i] - P[0], P[(i + 1) % len(P)] - P[0])
        if np.linalg.norm(n) < 1e-10: return
        n = unit(n)
        if u is None:
            e = [P[(i + 1) % len(P)] - P[i] for i in range(len(P))]; u = max(e, key=np.linalg.norm)
            if abs(n[1]) < .8 and band not in ('beam', 'whitewood', 'galva', 'paint', 'rubber', 'rust'): u = np.cross([0, 1, 0], n)
        u = V(u); u = unit(u - n * np.dot(u, n)); v = np.cross(n, u); b = TL[band]; H = b['m']; mat = mat or b.get('mat', 'M_trim'); TW = b.get('W', 2048)
        O = V(0, 0, 0); S = (P - O) @ u; T = (P - O) @ v; te = T.max() - T.min()
        if off is not None: S = S + off[0]; T = T + off[1]
        elif s0 is not None: S = S - S.min() + s0
        elif band in ('beam', 'whitewood', 'galva', 'paint', 'rubber', 'rust', 'granite'): S = S - S.min() + s.rng.integers(0, 32) * PER / 32
        if off is not None: pass
        elif t0 is not None: T = T - T.min() + t0
        elif te <= H + 1e-6 and band not in ('cblock', 'shitami', 'tile', 'kawara', 'slate', 'siding'): T = T - T.min() + s.rng.integers(0, 5) / 4 * max(0, H - te)
        elif band in ('kawara',): T = T - T.min()
        pl = [(P[i], S[i], T[i]) for i in range(len(P))]
        def clip(pl, k, lo, hi):
            for sgn, lim in ((1, lo), (-1, hi)):
                o = []
                for i in range(len(pl)):
                    A, B = pl[i], pl[(i + 1) % len(pl)]; a = sgn * (A[k] - lim); d = sgn * (B[k] - lim)
                    if a >= -1e-7: o.append(A)
                    if (a > 1e-7 and d < -1e-7) or (a < -1e-7 and d > 1e-7): q = a / (a - d); o.append((A[0] + (B[0] - A[0]) * q, A[1] + (B[1] - A[1]) * q, A[2] + (B[2] - A[2]) * q))
                pl = o
                if len(pl) < 3: return []
            return pl
        eps = 1e-5
        for j in range(int(math.floor(T.min() / H + eps)), int(math.ceil(T.max() / H - eps))):
            a = clip(pl, 2, j * H, (j + 1) * H)
            if not a: continue
            sm = [q[1] for q in a]
            for i in range(int(math.floor(min(sm) / PER + eps)), int(math.ceil(max(sm) / PER - eps))):
                f = clip(a, 1, i * PER, (i + 1) * PER)
                if not f: continue
                uv = [(q[1] / PER - i, 1 - (b['y'] + b['h'] * (1 - (q[2] / H - j))) / TW) for q in f]
                cc = c
                if callable(c): cc = [c(q[0]) for q in f]
                s.face([q[0] for q in f], uv, mat, smooth, cc)
    def quad(s, a, b, c_, d, band, **k): s.poly([a, b, c_, d], band, **k)
    def cellq(s, a, b, c_, d, cell, mat='M_detail', c=None, sub=(0, 0, 1, 1), smooth=0, out=False):
        """out=True: 法線をすべて壁の外向き(+Z)にする(窓の奥の部屋とカーテン。夜の点灯は面の向きで決まるため)。アトラスのセルを四角に貼る a=左下 b=右下 c=右上 d=左上。sub=セル内(u0,v0,u1,v1;v下0)"""
        x, y, w, h = DL[cell]; u0, v0, u1, v1 = sub; X = lambda u: (x + .5 + (w - 1) * u) / CELLW[0]; Y = lambda v: 1 - (y + .5 + (h - 1) * (1 - v)) / CELLW[1]
        s.face([a, b, c_, d], [(X(u0), Y(v0)), (X(u1), Y(v0)), (X(u1), Y(v1)), (X(u0), Y(v1))], mat, smooth, c, normals=[unit(s.M[-1][:3, :3] @ V(0, 0, 1))] * 4 if out else None)
    def cellpoly(s, pts, cell, uvs, mat='M_detail', c=None, smooth=0):
        x, y, w, h = DL[cell]; s.face(pts, [((x + .5 + (w - 1) * u) / CELLW[0], 1 - (y + .5 + (h - 1) * (1 - v)) / CELLW[1]) for u, v in uvs], mat, smooth, c)
    def plain(s, pts, mat, c=None, smooth=0): s.face(pts, [(0, 0)] * len(pts), mat, smooth, c)
    # -- 立体
    def box(s, cx, cy, cz, w, h, d, band='beam', c=None, skip='', mat=None, ry=0, rx=0, rz=0, cells=None, grain=None, bev=0):
        """中心と寸法。skip: 省く面 '+x-x+y-y+z-z'。cells={'+z':cell}。mat指定時はUVなし単色材"""
        with s.at(cx, cy, cz, ry, rx, rz):
            x, y, z = w / 2, h / 2, d / 2; sk = {skip[i:i + 2] for i in range(0, len(skip), 2)}; ax = grain if grain is not None else [(1, 0, 0), (0, 1, 0), (0, 0, 1)][int(np.argmax([w, h, d]))]
            F = {'+x': [(x, -y, z), (x, -y, -z), (x, y, -z), (x, y, z)], '-x': [(-x, -y, -z), (-x, -y, z), (-x, y, z), (-x, y, -z)], '+y': [(-x, y, z), (x, y, z), (x, y, -z), (-x, y, -z)], '-y': [(-x, -y, -z), (x, -y, -z), (x, -y, z), (-x, -y, z)], '+z': [(-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)], '-z': [(x, -y, -z), (-x, -y, -z), (-x, y, -z), (x, y, -z)]}
            if bev:
                F2 = {}; b = min(bev, x * .49, y * .49, z * .49); SH = ARCH[0]; tab = {}; fs = s.cur.faces
                for k, q in F.items():
                    a = 'xyz'.index(k[1]); F2[k] = [tuple(v[i] if i == a else v[i] - math.copysign(b, v[i]) for i in range(3)) for v in q]
                for k, q in F2.items():
                    if k in sk: continue
                    i0 = len(fs); s._f(q, k, band, c, mat, cells, ax)
                    if SH and len(fs) > i0:      # 建物: 面取りの帯は両側の面の頂点(位置・UV・色・法線)を共有し、丸い角に見せる
                        nn = s.M[-1][:3, :3] @ V(*[(1 if k[0] == '+' else -1) if i == 'xyz'.index(k[1]) else 0 for i in range(3)]); nn = tuple(unit(nn)); W4 = {tuple(np.round(s.X(p), 5)): i for i, p in enumerate(q)}
                        for h in range(i0, len(fs)):
                            P, U, mt, g, cc, N = fs[h]; fs[h] = (P, U, mt, 1, cc, [nn] * len(P))
                            for j, p in enumerate(P):
                                i = W4.get(tuple(np.round(p, 5)))
                                if i is not None: tab[tuple(np.round(q[i], 6))] = (P[j], U[j], mt, cc[j] if isinstance(cc, list) else cc, nn)
                def bev_(q):
                    """共有頂点で張れるなら張る。材が混ざる時は False"""
                    t = [tab.get(tuple(np.round(p, 6))) for p in q]
                    if not SH or any(v is None for v in t) or len({v[2] for v in t}) > 1: return False
                    if np.linalg.det(s.M[-1][:3, :3]) < 0: t = t[::-1]
                    fs.append(([v[0] for v in t], [v[1] for v in t], t[0][2], 1, [v[3] for v in t], [v[4] for v in t])); return True
                ks = list(F)
                for i, k in enumerate(ks):
                    for k2 in ks[i + 1:]:
                        if k[1] == k2[1] or k in sk or k2 in sk: continue
                        a, a2 = 'xyz'.index(k[1]), 'xyz'.index(k2[1]); o = 3 - a - a2; sg = (1 if k[0] == '+' else -1); sg2 = (1 if k2[0] == '+' else -1); D = (x, y, z); lo = D[o] - b
                        def mk(first, e): p = [0, 0, 0]; p[a] = sg * (D[a] - (0 if first else b)); p[a2] = sg2 * (D[a2] - (b if first else 0)); p[o] = e; return tuple(p)
                        q = [mk(1, -lo), mk(1, lo), mk(0, lo), mk(0, -lo)]; nn = np.cross(V(q[1]) - V(q[0]), V(q[2]) - V(q[0])); w_ = V(0, 0, 0); w_[a] = sg; w_[a2] = sg2
                        if np.dot(nn, w_) < 0: q = q[::-1]
                        if not bev_(q): s._f(q, None, band, c, mat, None, ax)
                for sx in (1, -1):
                    for sy in (1, -1):
                        for sz in (1, -1):
                            if {('+' if sx > 0 else '-') + 'x', ('+' if sy > 0 else '-') + 'y', ('+' if sz > 0 else '-') + 'z'} & sk: continue
                            q = [(sx * x, sy * (y - b), sz * (z - b)), (sx * (x - b), sy * y, sz * (z - b)), (sx * (x - b), sy * (y - b), sz * z)]
                            if sx * sy * sz < 0: q = q[::-1]
                            if not bev_(q): s._f(q, None, band, c, mat, None, ax)
                return
            for k, q in F.items():
                if k not in sk: s._f(q, k, band, c, mat, cells, ax)
    def _f(s, q, k, band, c, mat, cells, ax):
        if cells and k and (k in cells or '*' in cells): s.cellq(*q, cells.get(k, cells.get('*')), c=c, mat='M_window' if ARCH[0] and mat == 'M_window' else 'M_detail')
        elif mat: s.plain(q, mat, c)
        else:
            n = np.cross(V(q[1]) - V(q[0]), V(q[2]) - V(q[0])); u = ax if abs(np.dot(unit(n), ax)) < .9 else None
            s.poly(q, band, u=u, c=c)
    def bx(s, x0, x1, y0, y1, z0, z1, band='beam', **k): s.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, band, **k)
    def ring(s, A, B, band=None, mat=None, c=None, smooth=None, closed=True, u0=0, cell=None, c2=None):
        """2つの点列の間を四角で張る(Aが下/手前, 外向き=反時計)"""
        g = s.gid() if smooth is None else smooth; n = len(A); L = [0]
        for i in range(n): L.append(L[-1] + np.linalg.norm(V(A[(i + 1) % n]) - V(A[i])))
        for i in range(n if closed else n - 1):
            j = (i + 1) % n; q = [A[i], A[j], B[j], B[i]]
            if np.linalg.norm(V(B[j]) - V(B[i])) < 1e-6: q = q[:3]
            elif np.linalg.norm(V(A[j]) - V(A[i])) < 1e-6: q = [A[i], B[j], B[i]]
            if cell: s.cellpoly(q, cell, ([(i / n, 0), ((i + 1) / n, 0), ((i + 1) / n, 1), (i / n, 1)] if len(q) == 4 else [(i / n, 0), ((i + 1) / n, 0), ((i + .5) / n, 1)]), c=c, smooth=g, mat='M_window' if ARCH[0] and mat == 'M_window' else 'M_detail')
            elif mat: s.plain(q, mat, c if c2 is None else ([c, c, c2, c2][:len(q)]), g)
            else:
                b = TL[band]; TW = b.get('W', 2048); ln = max(np.linalg.norm(V(B[i]) - V(A[i])), 1e-4); du = ln / PER; per = min(L[-1], b['m']); 
                v = lambda t: 1 - (b['y'] + b['h'] * (1 - t)) / TW
                LL = max(L[-1], 1e-6); a0, a1 = L[i] / LL * per / b['m'], L[i + 1] / LL * per / b['m']; du = min(du, .999); u0_ = (u0 % 1) * (1 - du)
                uv = [(u0_, v(a0)), (u0_, v(a1)), (u0_ + du, v(a1)), (u0_ + du, v(a0))]
                if len(q) == 3: uv = uv[:3]
                s.face(q, uv, b.get('mat', 'M_trim'), g, c)
    def cap(s, A, band=None, mat=None, c=None, cell=None, flip=False):
        A = [V(a) for a in A]; A = A[::-1] if flip else A
        if cell:
            P = np.array(A); ct = P.mean(0); n = unit(np.cross(P[1] - P[0], P[2] - P[0])); up = V(0, 1, 0) if abs(n[1]) < .9 else V(0, 0, -1); u = unit(np.cross(up, n)); v = np.cross(n, u); a = (P - ct) @ u; b = (P - ct) @ v; r = max(np.abs(a).max(), np.abs(b).max()); s.cellpoly(A, cell, [(.5 + .5 * x / r, .5 + .5 * y / r) for x, y in zip(a, b)], c=c)
        elif mat: s.plain(A, mat, c)
        else: s.poly(A, band, c=c)
    def tube(s, path, r, n=8, band='galva', mat=None, c=None, caps=True, closed=False, sq=1.0, cell=None, capc=None):
        """折れ線に沿う管。r=数値or列"""
        P = np.array([V(p) for p in path]); m = len(P); R = np.broadcast_to(np.asarray(r, float), (m,)); g = s.gid(); up = None; prev = None; first = None; u0 = s.rng.random()
        for i in range(m):
            if closed: t = unit(P[(i + 1) % m] - P[i - 1])
            else: t = unit(P[min(i + 1, m - 1)] - P[max(i - 1, 0)])
            if up is None: up = V(0, 1, 0) if abs(t[1]) < .9 else V(0, 0, 1)
            a = unit(np.cross(up, t)); b = np.cross(t, a); up = b
            rg = [P[i] + R[i] * (a * math.cos(q) + b * math.sin(q) * sq) for q in (np.arange(n) * 2 * PI / n + PI / n)]
            if prev is not None: s.ring(prev, rg, band, mat, c, g, cell=cell)
            else: first = rg
            if caps and not closed:
                if i == 0 and R[0] > .002: s.cap(rg, band, mat, c, cell=capc, flip=True)
                if i == m - 1 and R[-1] > .002: s.cap(rg, band, mat, c, cell=capc)
            prev = rg
        if closed: s.ring(prev, first, band, mat, c, g, cell=cell)
    def cyl(s, x, y, z, r, h, n=12, band='galva', axis='y', r2=None, **k):
        """中心下端から軸方向へ"""
        d = {'x': V(1, 0, 0), 'y': V(0, 1, 0), 'z': V(0, 0, 1)}[axis]; p = V(x, y, z); s.tube([p, p + d * h], [r, r if r2 is None else r2], n, band, **k)
    def lathe(s, prof, x=0, y=0, z=0, n=12, band='paint', mat=None, c=None, a0=0, cell=None, axis='y', cs=None):
        """prof=[(半径,高さ)…] 下から"""
        g = s.gid(); prev = None
        def P(r, h, q):
            if axis == 'y': return (x + r * math.sin(q), y + h, z + r * math.cos(q))
            if axis == 'x': return (x + h, y + r * math.sin(q), z - r * math.cos(q)) if False else (x + h, y + r * math.cos(q), z + r * math.sin(q))
            return (x + r * math.cos(q), y + r * math.sin(q), z + h)
        for i, (r, h) in enumerate(prof):
            rg = [P(r, h, a0 + q * 2 * PI / n) for q in range(n)]
            if prev is not None: s.ring(prev, rg, band, mat, c if cs is None else cs[i - 1], g, u0=.37 * i, cell=cell, c2=None if cs is None else cs[i])
            prev = rg
    def sphere(s, x, y, z, r, n=10, m=6, sc=(1, 1, 1), **k):
        with s.at(x, y, z, sc=sc): s.lathe([(r * math.sin(PI * i / m), -r * math.cos(PI * i / m)) for i in range(m + 1)], n=n, **k)
    def extr(s, prof, z0, z1, band='paint', mat=None, c=None, axis='z', caps=True, smooth=0, cell=None):
        """2D輪郭(反時計)を押し出す。axis=z:(x,y) axis=x:(z,y)を-X..+X"""
        ar = sum(prof[i - 1][0] * prof[i][1] - prof[i][0] * prof[i - 1][1] for i in range(len(prof)))
        if ar < 0: prof = list(prof)[::-1]
        if axis == 'z': A = [(p[0], p[1], z0) for p in prof]; B = [(p[0], p[1], z1) for p in prof]
        else: A = [(z0, p[1], -p[0]) for p in prof]; B = [(z1, p[1], -p[0]) for p in prof]; 
        n = len(prof); g = s.gid() if smooth else 0
        if axis == 'x': A = [(z0, p[1], p[0]) for p in prof][::-1]; B = [(z1, p[1], p[0]) for p in prof][::-1]
        for i in range(n):
            j = (i + 1) % n; q = [A[i], A[j], B[j], B[i]]
            if mat: s.plain(q, mat, c, g)
            else: s.poly(q, band, c=c, smooth=g)
        if caps:
            s.cap(B, band, mat, c, cell=cell); s.cap(A, band, mat, c, cell=cell, flip=True)
    # -- 衝突・空ノード
    def COL(s, x0, x1, y0, y1, z0, z1, ry=0):
        c = s.X(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); m = s.M[-1][:3, :3]; r = math.atan2(m[0, 2], m[0, 0]); sc = np.linalg.norm(m, axis=0)
        s.cols.append([*c, abs(x1 - x0) / 2 * sc[0], abs(y1 - y0) / 2 * sc[1], abs(z1 - z0) / 2 * sc[2], r + ry])
    def COLc(s, x, y, z, w, h, d, ry=0): s.COL(x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2, ry)
    def COLM(s, tris): s.colm.append([s.X(p) for p in tris])
    def EMP(s, name, x, y, z, ry=0, **ex): s.empties.append((name, s.X((x, y, z)), ry, ex))

# -- 軽い画質用(BASOU_LITE=1): 基本の立体を粗くし、画面で点になる部品は描かない。高・中の版には影響しない
def _rdp(P, tol):
    """折れ線の間引き(端は残す)"""
    P = [np.asarray(p, float) for p in P]
    if len(P) < 3: return list(range(len(P)))
    a, b = P[0], P[-1]; d = b - a; L = np.linalg.norm(d); D = [np.linalg.norm(p - a - d * (np.clip(np.dot(p - a, d) / L ** 2, 0, 1) if L > 1e-9 else 0)) for p in P]; i = int(np.argmax(D))
    if D[i] <= tol: return [0, len(P) - 1]
    return _rdp(P[:i + 1], tol)[:-1] + [i + k for k in _rdp(P[i:], tol)]
if os.environ.get('BASOU_LITE'):
    _box, _tube, _lathe = Model.box, Model.tube, Model.lathe
    def _lbox(s, cx, cy, cz, w, h, d, band='beam', c=None, skip='', bev=0, **k):
        q = sorted((w, h, d)); lit = k.get('mat') == 'M_window'
        if s.cur is not s.lod and not lit and (q[2] < .075 or (q[1] < .022 and q[2] < .6) or (q[1] < .04 and q[2] < .2)): return
        if q[2] < .7 and '-y' not in skip and not k.get('rx') and not k.get('rz'): skip += '-y'
        if q[1] < .07 and q[2] > .3: a = 'xyz'[int(np.argmax((w, h, d)))]; skip += '+' + a + '-' + a     # 細い棒の小口は描かない
        if q[1] < .06 and q[0] < .04 and '-z' in skip and d == q[0]: skip += '+x-x+y-y'
        _box(s, cx, cy, cz, w, h, d, band, c, skip, **k)
    def _ltube(s, path, r, n=8, band='galva', mat=None, c=None, caps=True, closed=False, **k):
        R = np.asarray(r, float); rm = float(R.max()); P = np.array([V(p) for p in path]); ln = float(np.linalg.norm(np.diff(P, axis=0), axis=1).sum())
        if ln < .15 or rm * ln < .006: return
        if not closed and len(P) > 2: i = _rdp(P, max(.02, rm * .7)); P = P[i]; r = R[i] if R.ndim else r
        if closed and len(P) > 8 and not R.ndim: P = P[::2]
        _tube(s, P, r, min(n, 3 if rm < .035 else 4 if rm < .07 else 6 if rm < .2 else 9), band, mat, c, caps and rm > .05, closed, **k)
    def _llathe(s, prof, x=0, y=0, z=0, n=12, band='paint', mat=None, c=None, a0=0, cell=None, axis='y', cs=None):
        rm = max(p[0] for p in prof); hs = [p[1] for p in prof]; e = max(rm * 2, max(hs) - min(hs))
        if e < .08 and mat != 'M_window': return
        i = _rdp([(p[0], p[1], 0) for p in prof], max(.008, min(.05, e * .09)))
        if len(i) == 2 and len(prof) > 2: j = max(range(len(prof)), key=lambda q: prof[q][0]); i = sorted({0, j, len(prof) - 1})
        if cs is not None: cs = [cs[min(q, len(cs) - 1)] for q in i]
        _lathe(s, [prof[q] for q in i], x, y, z, min(n, 4 if e < .14 else 5 if e < .3 else 6 if e < .7 else 9), band, mat, c, a0, cell, axis, cs)
    Model.box, Model.tube, Model.lathe = _lbox, _ltube, _llathe
    Model.sphere = lambda s, x, y, z, r, n=10, m=6, sc=(1, 1, 1), **k: None if r < .02 else _sph(s, x, y, z, r, sc, k) if r < .08 else Model.lathe(s, [(0, -r * sc[1]), (r * .86, -r * .5 * sc[1]), (r * .86, r * .5 * sc[1]), (0, r * sc[1])], x, y, z, 5, **k) if max(sc) == min(sc) else _sph(s, x, y, z, r, sc, k)
    def _sph(s, x, y, z, r, sc, k):
        if r * max(sc) < .08: return _lathe(s, [(0, -r * sc[1]), (r * max(sc[0], sc[2]) * 1.05, 0), (0, r * sc[1])], x, y, z, 4, **k)
        with s.at(x, y, z, sc=sc): _lathe(s, [(0, -r), (r * .86, -r * .5), (r * .86, r * .5), (0, r)], n=6, **k)
class _Ctx:
    def __init__(s, m, p): s.m = m; s.p = p
    def __enter__(s): s.o = s.m.cur; s.m.cur = s.p; return s.p
    def __exit__(s, *a): s.m.cur = s.o
class _Lit:
    def __init__(s, m, k): s.m = m; s.k = k; s.n = m.noshadow() if k == 'night' else None
    def __enter__(s): s.o = s.m.__dict__.get('lit'); s.m.lit = s.k if s.k else s.o; s.n and s.n.__enter__(); return s.m
    def __exit__(s, *a): s.n and s.n.__exit__(*a); s.m.lit = s.o
class _Mat:
    def __init__(s, m, x): s.m = m; s.x = x
    def __enter__(s): s.m.M.append(s.m.M[-1] @ s.x); return s.m
    def __exit__(s, *a): s.m.M.pop()
class _Tint:
    def __init__(s, m, c): s.m = m; s.c = hexc(c) if isinstance(c, str) else c
    def __enter__(s): s.o = s.m.tint; s.m.tint = s.c
    def __exit__(s, *a): s.m.tint = s.o

# ---------- Blenderへ
def bl(p): return Vector((p[0], -p[2], p[1]))
MATS = {}
def material(name):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Metallic'].default_value = 0
    def tex(f, cs='sRGB'):
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(os.path.join(OUT, f), check_existing=True); n.image.colorspace_settings.name = cs; return n
    spec = MATDEF[name]; ca = nt.nodes.new('ShaderNodeVertexColor'); ca.layer_name = 'Col'
    if spec.get('base'):
        t = tex(spec['base']); mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; nt.links.new(t.outputs[0], mx.inputs[6]); nt.links.new(ca.outputs[0], mx.inputs[7]); nt.links.new(mx.outputs[2], b.inputs['Base Color'])
        if spec.get('alpha'): nt.links.new(t.outputs[1], b.inputs['Alpha']); m.blend_method = 'CLIP'
    else:
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; mx.inputs[6].default_value = (*spec.get('color', (1, 1, 1)), 1); nt.links.new(ca.outputs[0], mx.inputs[7]); nt.links.new(mx.outputs[2], b.inputs['Base Color'])
    if spec.get('normal'): t = tex(spec['normal'], 'Non-Color'); nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t.outputs[0], nm.inputs[1]); nt.links.new(nm.outputs[0], b.inputs['Normal'])
    if spec.get('orm'): t = tex(spec['orm'], 'Non-Color'); sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(t.outputs[0], sp.inputs[0]); nt.links.new(sp.outputs[1], b.inputs['Roughness']); nt.links.new(sp.outputs[2], b.inputs['Metallic'])
    else: b.inputs['Roughness'].default_value = spec.get('rough', .7); b.inputs['Metallic'].default_value = spec.get('metal', 0)
    if spec.get('opacity') is not None: b.inputs['Alpha'].default_value = spec['opacity']
    m.use_backface_culling = not spec.get('double', False); MATS[name] = m; return m
MATDEF = {
    'M_trim': dict(base='trim_base.png', normal='trim_normal.png', orm='trim_orm.png'),
    'M_detail': dict(base='detail_base.png', rough=.72), 'M_window': dict(base='detail_base.png', rough=.6),
    'M_glass': dict(color=(.62, .70, .72), rough=.06, opacity=.32),
    'M_carglass': dict(color=(.055, .075, .08), rough=.05, opacity=.62), 'M_paint': dict(rough=.32), 'M_enamel': dict(rough=.34), 'M_plastic': dict(rough=.62), 'M_metal': dict(rough=.34, metal=.9), 'M_lamp': dict(base='detail_base.png', rough=.25),
    'M_tire': dict(rough=.88), 'M_leaf': dict(base='leaf.png', alpha=True, rough=.75, double=True), 'M_bark': dict(base='bark.png', rough=.95), 'M_bill': dict(base='bill.png', alpha=True, rough=.9, double=True), 'M_coat': dict(rough=.5),
}
RAYS = None
def _rays(n=28):
    global RAYS
    if RAYS is None:
        r = []
        for i in range(n): z = math.sqrt(1 - (i + .5) / n); q = i * 2.399963; s = math.sqrt(1 - z * z); r.append((s * math.cos(q), s * math.sin(q), z))
        RAYS = r
    return RAYS
def build_ao(M):
    vs = []; fs = []
    for p in M.parts:
        if not p.ao: continue
        for f in p.faces:
            if f[2] in ('M_glass', 'M_carglass'): continue
            k = len(vs); vs += [Vector(q) for q in f[0]]; fs.append(tuple(range(k, k + len(f[0]))))
    if M.aoground: k = len(vs); vs += [Vector(q) for q in ((-60, -.002, 60), (60, -.002, 60), (60, -.002, -60), (-60, -.002, -60))]; fs.append((k, k + 1, k + 2, k + 3))
    return BVHTree.FromPolygons(vs, fs) if fs else None
def ao_at(t, p, n, dist, cache):
    k = (round(p[0], 3), round(p[1], 3), round(p[2], 3), round(n[0], 1), round(n[1], 1), round(n[2], 1))
    if k in cache: return cache[k]
    n = Vector(n); a = n.orthogonal().normalized(); b = n.cross(a); o = Vector(p) + n * .012; occ = 0; R = _rays()
    for x, y, z in R:
        h = t.ray_cast(o, a * x + b * y + n * z, dist)
        if h[0] is not None: occ += 1 - h[3] / dist * .8
    v = 1 - occ / len(R); cache[k] = v; return v
def mesh_from(M, p, name, tree, aomin):
    verts = []; idx = {}; faces = []; uvs = []; cols = []; mats = []; sm = []; nrm = []; hasn = False; cache = {}
    for P, U, mat, g, c, N in p.faces:
        noao = mat[-1] == '!'; mat = mat.rstrip('!')
        P = [q for q in P]; n = np.zeros(3)
        for i in range(1, len(P) - 1): n += np.cross(P[i] - P[0], P[i + 1] - P[0])
        ln = np.linalg.norm(n)
        if ln < 1e-9: continue
        n /= ln; ids = []
        ct = sum(P) / len(P)
        for i, q in enumerate(P):
            k = (round(q[0], 4), round(q[1], 4), round(q[2], 4), g) if g else (round(q[0], 4), round(q[1], 4), round(q[2], 4), round(n[0], 2), round(n[1], 2), round(n[2], 2), 'f')
            if N is not None: k = (*k, tuple(np.round(N[i], 2)))
            if k not in idx: idx[k] = len(verts); verts.append(bl(q - p.pivot))
            ids.append(idx[k])
        if len(set(ids)) < 3: continue
        if len(set(ids)) != len(ids):
            ks = [i for i in range(len(ids)) if ids[i] != ids[i - 1]]; ids = [ids[i] for i in ks]; P = [P[i] for i in ks]; U = [U[i] for i in ks]; c = [c[i] for i in ks] if isinstance(c, list) else c; N = [N[i] for i in ks] if N is not None else None
            if len(ids) < 3 or len(set(ids)) != len(ids): continue
        faces.append(ids); mats.append(mat); sm.append(bool(g)); uvs += [(min(1, max(0, u)), min(1, max(0, v))) for u, v in U]
        for i, q in enumerate(P):
            cc = c[i] if isinstance(c, list) else c; a = 1
            if tree is not None and not noao and mat not in ('M_glass', 'M_carglass'): a = aomin + (1 - aomin) * (ao_at(tree, q * .985 + ct * .015, n, M.aodist, cache) if N is None else ao_at(tree, q, N[i], M.aodist, cache)) ** 1.15; a = round(a * (32 if ARCH[0] else 22)) / (32 if ARCH[0] else 22)
            cols.append((*(v * a for v in srgb(cc)), 1))
        if N is not None: hasn = True; nrm += [bl(q) for q in N]
        else: nrm += [Vector((0, 0, 0))] * len(P)
    if not faces: return None
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); ml = sorted(set(mats)); 
    for m in ml: me.materials.append(material(m))
    if len(me.polygons) != len(faces): print('WARN face mismatch', M.id, name)
    me.polygons.foreach_set('material_index', [ml.index(m) for m in mats]); me.polygons.foreach_set('use_smooth', sm)
    ul = me.uv_layers.new(name='UVMap'); ul.data.foreach_set('uv', [v for u in uvs for v in u]); ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); ca.data.foreach_set('color', [v for c in cols for v in c]); me.color_attributes.active_color = ca
    me.set_sharp_from_angle(angle=math.radians(M.__dict__.get('sharp', 42)))
    if hasn: me.normals_split_custom_set(nrm)
    me.validate(clean_customdata=False); me.update(); return me
def auto_lod(M, name, tree, target):
    """LOD1を持たない小物: 全部品を合体→近接頂点を結合→縮約"""
    p = Part('LOD1', ao=True); p.pivot = V(0, 0, 0); p.faces = [(P, U, m, g, c, N) for q in M.parts for (P, U, m, g, c, N) in q.faces if m not in ('M_glass', 'M_carglass')]
    if not p.faces: return None
    me = mesh_from(M, p, name, tree, M.aomin); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=.012); bmesh.ops.triangulate(bm, faces=bm.faces[:]); n = len(bm.faces); bm.to_mesh(me); bm.free()
    if n <= target * 1.3: return me
    o = bpy.data.objects.new('_t', me); bpy.context.scene.collection.objects.link(o); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = target / n; d.use_collapse_triangulate = True; dg = bpy.context.evaluated_depsgraph_get(); me2 = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg); bpy.data.objects.remove(o); me2.name = name; me2.set_sharp_from_angle(angle=math.radians(50)); return me2
_colmesh = None
def colmesh():
    global _colmesh
    if _colmesh is None:
        me = bpy.data.meshes.new('COLBOX'); v = [(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]; me.from_pydata(v, [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]); _colmesh = me
    return _colmesh
_C = np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1.0]])
def emit(M, colln):
    """モデル→Blenderオブジェクト。名前は '<id>::<node>'、書き出し後に戻す"""
    tree = build_ao(M); root = bpy.data.objects.new(M.id, None); colln.objects.link(root); tris = 0; ltris = 0
    def add(name, data, loc=(0, 0, 0), parent=root, ry=0, ex=None):
        o = bpy.data.objects.new(f'{M.id}::{name}', data); colln.objects.link(o); o.parent = parent; o.location = bl(loc); o.rotation_euler = (0, 0, ry); o['node'] = name
        for k, v in (ex or {}).items(): o[k] = v
        return o
    if getattr(M, 'tintc', None): root['tint'] = M.tintc
    objs = {}; lo = V(1e9, 1e9, 1e9); hi = -lo
    for p in M.parts:
        me = mesh_from(M, p, f'{M.id}_{p.name}', tree if p.ao else None, M.aomin)
        if me is None: 
            if p.extras.get('empty'): add(p.name, None, p.pivot, ex=p.extras)
            continue
        n = p.name; pa = objs.get(p.extras.get('parent')); ob = add(n, me, (p.pivot - pa[1]) if pa else p.pivot, parent=pa[0] if pa else root, ex=p.extras); objs[n] = (ob, p.pivot); tris += sum(len(q.vertices) - 2 for q in me.polygons)
        gr = []; NS = p.ns
        if NS is not None and NS.faces: ie = mesh_from(M, NS, f'{M.id}_{n}_n', tree if p.ao else None, M.aomin); add('n', ie, parent=ob); tris += sum(len(q.vertices) - 2 for q in ie.polygons)
        for ky, (F_, Ms), nn in [(*q, 'k') for q in p.inst.items()] + ([(*q, 'n') for q in NS.inst.items()] if NS is not None else []):
            if ky[0] != 'ao' or tree is None or not p.ao: gr.append((F_, Ms, nn)); continue
            lv_ = {}; hh = np.mean([q[1] for f in F_ for q in f[0]])
            for w_ in Ms: o_ = w_[:3, 3] + w_[:3, 1] * hh * 1.6; a_ = np.mean([ao_at(tree, o_, V(*n_), M.aodist, {}) for n_ in ((0, 1, 0), (.7, .7, 0), (-.7, .7, 0), (0, .7, .7), (0, .7, -.7))]); lv_.setdefault(round(min(1, a_) * 3) / 3, []).append(w_)
            for l_, W_ in lv_.items(): k_ = M.aomin + (1 - M.aomin) * l_; gr.append(([(P_, U_, m_, g_, [tuple(v * k_ ** .45 for v in q) for q in c_] if isinstance(c_, list) else tuple(v * k_ ** .45 for v in c_), N_) for P_, U_, m_, g_, c_, N_ in F_], W_, nn))
        for j, (F_, Ms, nn) in enumerate(gr):
            t_ = Part('i'); t_.faces = F_; ie = mesh_from(M, t_, f'{M.id}_{n}_i{j}', None, 1)
            for w_ in Ms: w_ = w_.copy(); w_[:3, 3] -= p.pivot; o = add(nn, ie, parent=ob); o.matrix_local = Matrix((_C @ w_ @ _C.T).tolist()); tris += sum(len(q.vertices) - 2 for q in ie.polygons)
        for f in p.faces + (NS.faces if NS is not None else []):
            for q in f[0]: lo = np.minimum(lo, q); hi = np.maximum(hi, q)
    if M.lod:
        me = mesh_from(M, M.lod, f'{M.id}_LOD1', tree, M.aomin); add('LOD1', me, ex={'lod': 1}); ltris = sum(len(q.vertices) - 2 for q in me.polygons)
    elif getattr(M, 'autolod', 0) and tris > M.autolod * 1.5:
        me = auto_lod(M, f'{M.id}_LOD1', tree, M.autolod)
        if me: add('LOD1', me, ex={'lod': 1}); ltris = sum(len(q.vertices) - 2 for q in me.polygons)
    for i, c in enumerate(M.cols): o = add(f'COL_{i}', colmesh(), c[:3], ry=c[6], ex={'col': 1}); o.scale = (c[3], c[5], c[4])
    for i, t in enumerate(M.colm):
        me = bpy.data.meshes.new(f'{M.id}_COLM{i}'); vs = [bl(p) for p in t]; me.from_pydata(vs, [], [(k, k + 1, k + 2) for k in range(0, len(vs), 3)]); add(f'COLM_{i}', me, ex={'col': 2})
    for n, p, ry, ex in M.empties: add(n, None, p, ry=ry, ex=ex)
    r = lambda v: round(float(v), 3)
    return dict(**({'tint': M.tintc} if getattr(M, 'tintc', None) else {}), size=[r(v) for v in hi - lo], min=[r(v) for v in lo], max=[r(v) for v in hi], cols=len(M.cols) + len(M.colm), tris=tris, lod1=ltris, tags=M.tags, boxes=[[r(v) for v in c] for c in M.cols], nodes=[p.name for p in M.parts if p.name != 'MESH' and (p.faces or p.extras.get('empty'))] + [e[0] for e in M.empties])
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS.clear(); global _colmesh; _colmesh = None
def export(path, images=True):
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_extras=True, export_apply=False, export_animations=False, export_image_format='AUTO' if images else 'NONE', export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='EXPORT', export_cameras=False, export_lights=False, export_normals=True, export_tangents=False)
