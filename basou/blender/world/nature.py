"""植生と岩。樹木=空間充填法(space colonization)で枝を伸ばし、枝先に写真由来の葉カードを付ける。法線は樹冠でなめらかに、
葉ごとの明暗は周囲のカードによる遮蔽から計算。LOD1 は同じ骨格・同じカード群から間引く(色と形が合う)。岩は rocks.py の縮約スキャン。"""
import os, math, json, numpy as np, bpy
from mathutils import Vector
import kit, leaf
from kit import MATDEF, material, bl, srgb, colmesh, PI, V, unit, bez
from common import *
MATDEF['M_leaf'] = dict(base='leaf_base.png', alpha=True, normal='leaf_n.png', rough=.75, double=True); MATDEF['M_bark'] = dict(base='bark_base.png', normal='bark_n.png', rough=.95); MATDEF['M_rock'] = dict(base='rock_base.png', normal='rock_n.png', rough=.93)
BUILDERS = {}
class Geo:
    """材質ごとの頂点列。C は sRGB の倍率"""
    def __init__(s): s.d = {}
    def add(s, mat, P, N, U, C, F):
        P = np.asarray(P, float).reshape(-1, 3); n = len(P); N = np.asarray(N, float).reshape(-1, 3); N = N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9); C = np.broadcast_to(np.asarray(C, float), (n, 3)) if np.ndim(C) < 2 or np.shape(C)[0] != n else np.asarray(C, float)
        s.d.setdefault(mat, []).append((P, N, np.asarray(U, float).reshape(-1, 2), C, np.asarray(F, int).reshape(-1, 3)))
    def grid(s, mat, P, N, U, C, wrap=False):
        """P[i,j,3] i=長さ方向 j=横方向。表= dP/dj × dP/di"""
        a, b = P.shape[:2]; I = np.arange(a * b).reshape(a, b); p, q, r_, t = I[:-1, :-1].ravel(), I[:-1, 1:].ravel(), I[1:, 1:].ravel(), I[1:, :-1].ravel(); F = np.concatenate([np.c_[p, q, r_], np.c_[p, r_, t]]); C = np.asarray(C, float); s.add(mat, P, N, U, C.reshape(-1, 3) if C.ndim == 3 else C, F)
    def tris(s): return sum(len(x[4]) for l in s.d.values() for x in l)
    def bbox(s): P = np.concatenate([x[0] for l in s.d.values() for x in l]); return P.min(0), P.max(0)
    def mesh(s, name):
        P, N, U, C, F, M = [], [], [], [], [], []; k = 0; mats = sorted(s.d)
        for mi, m in enumerate(mats):
            for p, n, u, c, f in s.d[m]: P.append(p); N.append(n); U.append(u); C.append(c); F.append(f + k); M += [mi] * len(f); k += len(p)
        P, N, U, C, F = map(np.concatenate, (P, N, U, C, F)); A = P[F]; ok = np.linalg.norm(np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]), axis=1) > 1e-10; F = F[ok]; M = np.array(M)[ok]
        me = bpy.data.meshes.new(name); me.from_pydata(np.c_[P[:, 0], -P[:, 2], P[:, 1]].tolist(), [], F.tolist()); [me.materials.append(material(m)) for m in mats]; me.polygons.foreach_set('material_index', M.astype('i4')); me.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); li = F.ravel()
        ul = me.uv_layers.new(name='UVMap'); ul.data.foreach_set('uv', U[li].astype('f4').ravel()); C = np.clip(C, 0, 1); C = np.where(C <= .04045, C / 12.92, ((C + .055) / 1.055) ** 2.4); ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); ca.data.foreach_set('color', np.c_[C[li], np.ones(len(li))].astype('f4').ravel()); me.color_attributes.active_color = ca
        NN = np.c_[N[:, 0], -N[:, 2], N[:, 1]][li]; me.normals_split_custom_set(NN.tolist()); me.update(); return me
class T:
    """1モデル"""
    def __init__(s, id): s.id = id; s.rng = np.random.default_rng(sum(map(ord, id)) * 7919); s.g = Geo(); s.l = Geo(); s.cols = []; s.tags = []
    def COLc(s, x, y, z, w, h, d, ry=0): s.cols.append([x, y, z, w / 2, h / 2, d / 2, ry])
def emit(t, colln, g, name=None, cols=True):
    id = name or t.id; root = bpy.data.objects.new(id, None); colln.objects.link(root); o = bpy.data.objects.new(f'{id}::MESH', g.mesh(id)); colln.objects.link(o); o.parent = root; o['node'] = 'MESH'; lo, hi = g.bbox()
    for i, c in enumerate(t.cols if cols else []): q = bpy.data.objects.new(f'{id}::COL_{i}', colmesh()); colln.objects.link(q); q.parent = root; q.location = bl(c[:3]); q.rotation_euler = (0, 0, c[6]); q['node'] = f'COL_{i}'; q['col'] = 1; q.scale = (c[3], c[5], c[4])
    r = lambda v: round(float(v), 3); return dict(size=[r(v) for v in hi - lo], min=[r(v) for v in lo], max=[r(v) for v in hi], cols=len(t.cols) if cols else 0, tris=g.tris(), lod1=0, tags=t.tags if cols else ['lod'], boxes=[[r(v) for v in c] for c in t.cols] if cols else [], nodes=[])
def B(id, *tags):
    def d(f): BUILDERS[id] = (f, tags); return f
    return d
# ---- 部品
def rot_basis(d):
    u = np.cross(d, [0, 0, 1.0] if abs(d[2]) < .9 else [1.0, 0, 0]); u = u / np.linalg.norm(u); return u, np.cross(d, u)
def tube(g, P, R, bk='keyaki', n=6, c=1.0, rep=None, flare=0, mat='M_bark', wob=0, seed=0):
    """樹皮の管。太い幹は写真を k 回巻く(継ぎ目なし)、縦は実寸に比例して繰り返す。flare=根張り(地際 y=0 で広がり、苔と土で暗い)"""
    P = np.asarray(P, float); m = len(P); R = np.broadcast_to(np.asarray(R, float), (m,)); D = np.gradient(P, axis=0); D /= np.linalg.norm(D, axis=1, keepdims=True) + 1e-9; u, v = rot_basis(D[0]); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; x0, w = leaf.BARK[bk]; e = leaf.BPAD / leaf.BW; k = max(1, round(R[0] * 2 * PI / 1.15)) if R[0] > .12 else 1; nk = max(2, round(n / k)); n = nk * k
    q = np.arange(n) * 2 * PI / n; r = np.random.default_rng(seed); ph = r.uniform(0, 6, 4); V0 = r.random(); per = 2 * rep if rep else max(2 * PI * R.max() / k, .12); PP = np.zeros((m, n, 3)); sh = np.ones((m, n))
    for i in range(m):
        u = u - D[i] * u.dot(D[i]); u /= np.linalg.norm(u) + 1e-9; v = np.cross(D[i], u); y = max(0, P[i, 1]); fl = flare * math.exp(-y / (R[0] * 1.15 + .02)); lo = (.5 + .5 * np.cos(q * 5 + ph[0] + .5 * np.sin(q * 2 + ph[2]))) ** 1.4; rr = R[i] * (1 + fl * (.35 + .95 * lo) + (.035 * np.sin(q * 3 + ph[1] + L[i] * .8) + .025 * np.sin(q * 7 + ph[3] - L[i] * .5) if flare else 0) + wob * np.sin(q * 2 + ph[1] + L[i] * 2)); PP[i] = P[i] + (np.cos(q)[:, None] * u + np.sin(q)[:, None] * v) * rr[:, None]
        if flare: sh[i] = 1 - .45 * math.exp(-y / .16) - .22 * math.exp(-y / .5) * (1 - lo)
    dq = np.roll(PP, -1, 1) - np.roll(PP, 1, 1); NN = np.cross(dq, np.gradient(PP, axis=0)); NN /= np.linalg.norm(NN, axis=-1, keepdims=True) + 1e-9; o = PP - P[:, None]; NN *= np.where((NN * o).sum(-1, keepdims=True) < 0, -1, 1)
    C = np.asarray(c, float); C = np.ones((m, n, 3)) * (C[:, None, :] if C.ndim == 2 else C[:, None, None] if C.ndim == 1 and len(C) == m and m != 3 else C.reshape(1, 1, -1)) * sh[..., None]
    if flare: C = C * (1 - (1 - sh[..., None]) * np.array([.35, .05, .55]))
    for j in range(k): ix = np.arange(j * nk, (j + 1) * nk + 1) % n; U = np.stack(np.broadcast_arrays((x0 + e + (w - 2 * e) * np.arange(nk + 1) / nk)[None, :], (V0 + L / per)[:, None]), -1); g.grid(mat, PP[:, ix], NN[:, ix], U, C[:, ix])
def luv(cell, U):
    x, y, w, h = leaf.RECT[cell]; e = .0012; return np.stack([x + e + (w - 2 * e) * U[..., 0], 1 - (y + e + (h - 2 * e) * (1 - U[..., 1]))], -1)
def card(g, cell, o, d, n, sz, asp=1.0, fold=.18, curl=.25, c=1.0, nf=None, seg=2, crs=2, v0=0.0, flip=False, cb=None):
    """葉カード。o=付け根, d=伸びる向き, n=表。nf(P)=滑らかな法線"""
    d = unit(d); w = np.cross(d, n); w = unit(w) if np.linalg.norm(w) > 1e-6 else unit(np.cross(d, [.3, .5, .8])); n = np.cross(w, d); t = np.linspace(v0, 1, seg + 1); x = np.linspace(-.5, .5, crs + 1); H = sz; W = sz * asp; P = np.zeros((seg + 1, crs + 1, 3))
    for i, a in enumerate(t):
        for j, b in enumerate(x): P[i, j] = o + d * H * a * (1 - .18 * curl * a) + w * W * b - n * (curl * H * a * a * .5 + fold * W * abs(b) * .9)
    U = np.stack(np.broadcast_arrays((x * (-1 if flip else 1) + .5)[None, :], t[:, None]), -1); N = np.zeros_like(P) + n if nf is None else nf(P, n); C = c if np.ndim(c) else (c, c, c); g.grid('M_leaf', P, N, luv(cell, U), np.asarray(C, float) if cb is None else np.asarray(C, float)[None, None] * (cb + (1 - cb) * t[:, None, None] ** .7) * np.ones(P.shape))
# ---- 枝を伸ばす
def colonize(A, nodes, step, di, dk, it, r, up=.05, jit=.12):
    N = [np.array(p, float) for p in nodes]; par = [-1] + list(range(len(N) - 1)); A = A.copy(); nch = [0] * len(N)
    for _ in range(it):
        if not len(A): break
        Q = np.array(N); D = np.linalg.norm(A[:, None] - Q[None], axis=2); j = D.argmin(1); dm = D[np.arange(len(A)), j]; new = 0
        for k in np.unique(j[dm < di]):
            if nch[k] > 3: continue
            s = A[(j == k) & (dm < di)] - Q[k]; v = (s / np.linalg.norm(s, axis=1, keepdims=True)).mean(0) + r.normal(0, jit, 3) + [0, up, 0]; 
            if par[k] >= 0: v = v + .35 * unit(Q[k] - Q[par[k]])
            p = Q[k] + unit(v) * step
            if np.linalg.norm(Q - p, axis=1).min() < step * .35: continue
            N.append(p); par.append(int(k)); nch[k] += 1; nch.append(0); new += 1
        Q = np.array(N); A = A[np.linalg.norm(A[:, None] - Q[None], axis=2).min(1) > dk]
        if not new: break
    return np.array(N), np.array(par)
def radii(N, par, r0, rt=.007, e=2.3):
    m = len(N); s = np.zeros(m); 
    for i in range(m - 1, -1, -1):
        s[i] = max(s[i], rt ** e) if s[i] == 0 else s[i]
        if par[i] >= 0: s[par[i]] += s[i] * 1.0 + 1e-12
    R = s ** (1 / e); k = math.log(r0 / rt) / math.log(max(R[0] / rt, 1.01)); return rt * (R / rt) ** k
def strips(N, par, R):
    ch = [[] for _ in N]
    for i, p in enumerate(par): (ch[p].append(i) if p >= 0 else None)
    out = []; st = [(0, None)]
    while st:
        i, p = st.pop(); L = ([p] if p is not None else []) + [i]
        while ch[i]: c = sorted(ch[i], key=lambda q: -R[q]); [st.append((q, i)) for q in c[1:]]; i = c[0]; L.append(i)
        out.append(L)
    return out
def wood(t, N, par, R, S, bk, c=1.0, sides=(10, 6, 4, 3), cut=(.009, .03), flare=.75, cf=None):
    for si, L in enumerate(S):
        P = N[L].copy(); r = R[L].copy(); col = np.full(len(L), float(c)) if np.ndim(c) == 0 else None
        if si: r[0] = min(r[0], r[1] * 1.25)
        mx = r[min(1, len(r) - 1)]
        if len(P) > 3:   # なめらかに
            Q = P.copy(); Q[1:-1] = P[1:-1] * .5 + (P[:-2] + P[2:]) * .25; P = Q
        if mx < .035 and len(P) > 4: k = sorted(set(list(range(0, len(P), 2)) + [len(P) - 1])); P, r = P[k], r[k]; col = None if col is None else col[k]
        if not si and flare:   # 根張りの輪を足す
            q = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; z = np.unique(np.r_[q, q[0] + np.array([.13, .25, .33, .42, .56, .80])]); z = z[np.r_[True, np.diff(z) > .04]]; col = np.interp(z, q, col) if col is not None else None; P, r = np.stack([np.interp(z, q, P[:, i]) for i in range(3)], 1), np.interp(z, q, r)
        n = sides[0] if mx > .11 else sides[1] if mx > .05 else sides[2] if mx > .02 else sides[3]; cc = col if col is not None else np.array(c)
        if cf is not None: cc = np.array([cf(p) for p in P]); 
        if mx > cut[0]: tube(t.g, P, r, bk, n, 1.0 if cf else cc, flare=flare if si == 0 else 0, seed=si) if cf is None else tube_c(t.g, P, r, bk, n, cc, flare if si == 0 else 0, si)
        if mx > cut[1]:
            k = sorted(set(list(range(0, len(P), 3 if mx < .1 else 2)) + [len(P) - 1])); (tube(t.l, P[k], r[k], bk, 7 if mx > .11 else 3, 1.0, flare=flare if si == 0 else 0, seed=si) if cf is None else tube_c(t.l, P[k], r[k], bk, 7 if mx > .11 else 3, cc[k], flare if si == 0 else 0, si))
def tube_c(g, P, r, bk, n, C, fl, seed): tube(g, P, r, bk, n, np.asarray(C, float).reshape(-1, 3), flare=fl, seed=seed)
def tips(N, par, R, rl, r, spc, nmax, ymin=-9, gap=None):
    """葉を付ける点(枝の細い部分)と向き"""
    nch = np.zeros(len(N), int); [nch.__setitem__(p, nch[p] + 1) for p in par if p >= 0]; P = []; D = []
    for i, p in enumerate(par):
        if p < 0 or R[i] > rl or N[i][1] < ymin: continue
        d = unit(N[i] - N[p]); k = 3 if nch[i] == 0 else 2
        for a in np.arange(k) / k: P.append(N[p] + (N[i] - N[p]) * (1 - a)); D.append(d)
    P, D = np.array(P), np.array(D); o = r.permutation(len(P)); end = nch[[i for i, p in enumerate(par) if p >= 0]]; keep = []; K = np.zeros((nmax, 3)); m = 0
    for i in o:
        if m >= nmax: break
        if m == 0 or np.linalg.norm(K[:m] - P[i], axis=1).min() > spc: K[m] = P[i]; m += 1; keep.append(i)
    return P[keep], D[keep]
def occl(P, sz, k=.10, light=(0, 1, 0), wide=.15):
    """上と外側にあるカードによる遮蔽 0(暗)..1"""
    D = P[None] - P[:, None]; L = np.linalg.norm(D, axis=2) + 1e-6; c = np.clip((D / L[..., None]) @ np.array(light, float) + wide, 0, 1.0); w = np.exp(-(L / (sz * 2.6)) ** 2) * (L > .05); return np.exp(-k * (w * c).sum(1))
def foliage(t, P, D, cell, sz, cen, sq, droop=.25, outk=.6, seg=2, crs=2, hue=.06, warm=.05, nl=70, lk=1.32, fold=.16, curl=.3, up=.45, amb=.52, kocc=.055, jit=.45, nside=1, lod_cell=None, top=1.0):
    r = t.rng; cen = V(cen); sq = V(sq); print(t.id, 'cards', len(P)); O = occl(P, sz, kocc); dep = np.linalg.norm((P - cen) / sq, axis=1); sh = amb + (1 - amb) * O; sh = sh / np.percentile(sh, 88)
    def nf(P_, n): q = (P_ - cen) / sq; q = q / (np.linalg.norm(q, axis=-1, keepdims=True) + 1e-6) + [0, up, 0]; q /= np.linalg.norm(q, axis=-1, keepdims=True); s = 1 if np.dot(n, unit((P_.reshape(-1, 3).mean(0) - cen) / sq + V(0, .3, 0))) >= 0 else -1; return q + n * s * .20
    def one(g, i, z, sg, cr):
        p = P[i]; o = unit((p - cen) / sq); d = unit(D[i] * .8 + o * outk + V(0, -droop, 0) + r.normal(0, jit, 3) * .7); n = unit(o * .7 + V(0, .65, 0) + r.normal(0, jit, 3)); k = sh[i] * (1 + r.normal(0, hue * .6)); w = warm * (.35 * r.normal() + 1.1 * math.sin(p[0] * 1.3 + p[1] * .9 + 1) * math.sin(p[2] * 1.2 - p[1] * .7)); c = np.clip([k * (1 + w), k, k * (1 - w * .8)], 0, 1.0) * top; card(g, cell, p - d * z * .22, d, n, z, fold=r.uniform(.3, 1.3) * fold, curl=r.uniform(-.2, 1.2) * curl, c=c, nf=nf, seg=sg, crs=cr, flip=r.random() < .5)
    for i in range(len(P)): one(t.g, i, sz * r.uniform(.78, 1.2), seg, crs)
    # LOD1: 等間隔に間引いて大きく
    o = r.permutation(len(P)); K = []; sp = sz * .9
    while len(K) < nl and sp > .05:
        for i in o:
            if len(K) >= nl: break
            if not K or np.linalg.norm(P[K] - P[i], axis=1).min() > sp: K.append(i)
        sp *= .8
    st = r.bit_generator.state
    for i in K: one(t.l, i, sz * lk * r.uniform(.85, 1.15), 1, 1)
def blob(r, n, L):
    """樹冠=葉塊の集まり[(x,y,z,rx,ry,rz)]。表面寄りに誘引点"""
    W = np.array([l[3] * l[5] * l[4] for l in L]); W /= W.sum(); out = []
    for l, w in zip(L, W): m = max(6, int(n * w)); v = r.normal(0, 1, (m, 3)); v /= np.linalg.norm(v, axis=1, keepdims=True); v[:, 1] = np.where(v[:, 1] < -.45, -v[:, 1] * .5, v[:, 1]); out.append(V(l[:3]) + v * (r.uniform(.35, 1, (m, 1)) ** .45) * V(l[3:]))
    return np.concatenate(out)
def tree(t, H, trunk, L, cell, bk, r0, sz, ncard, natt=1500, step=.30, rt=.006, leafr=.024, spc=.24, bark_c=1.0, wig=.05, col=None, di=3.0, dk=.36, up=.05, e=2.3, cf=None, cut=(.0085, .035), sides=(11, 6, 4, 3), **k):
    r = t.rng; T_ = [V(p) for p in trunk]; m = max(3, int(np.linalg.norm(T_[-1] - T_[0]) / step)); T_ = bez(T_, m); T_[1:-1] += r.normal(0, wig, (m - 2, 3)) * [1, 0, 1]; A = blob(r, natt, L); N, par = colonize(A, T_, step, di, dk, 90, r, up); R = radii(N, par, r0, rt, e); S = strips(N, par, R); wood(t, N, par, R, S, bk, bark_c, sides, cut, cf=cf)
    La = np.array(L); lo, hi = (La[:, :3] - La[:, 3:]).min(0), (La[:, :3] + La[:, 3:]).max(0); cen = (lo + hi) / 2; cen[1] = lo[1] + (hi[1] - lo[1]) * .35; sq = (hi - lo) / 2; P, D = tips(N, par, R, leafr, r, spc, ncard); foliage(t, P, D, cell, sz, cen, sq, **k); t.cols.append([0, col[1] / 2, 0, col[0] / 2, col[1] / 2, col[0] / 2, 0]) if col else None; return N, par, R, P, cen
@B('broadleaf_a', 'tree')
def broadleaf_a(t):
    """コナラ風: 丸い樹冠"""
    tree(t, 9.2, [(0, -.25, 0), (.05, 1.2, .03), (-.05, 2.4, -.05), (.10, 3.6, .05), (0, 5.2, 0), (.1, 6.6, -.1)], [(.1, 7.3, -.1, 1.9, 1.7, 1.8), (-1.9, 6.0, .6, 1.7, 1.4, 1.5), (1.9, 6.1, -.8, 1.7, 1.4, 1.6), (.5, 5.6, 2.0, 1.6, 1.3, 1.4), (-.5, 5.5, -2.1, 1.6, 1.3, 1.4), (2.5, 4.4, 1.1, 1.2, .9, 1.1), (-2.6, 4.3, -.9, 1.2, .9, 1.1), (-1.0, 4.1, 2.2, 1.1, .8, 1.0)], 'broad_a', 'kaki', .23, 1.12, 780, spc=.22, col=(.46, 3.2), nl=300)
@B('broadleaf_b', 'tree')
def broadleaf_b(t):
    """カシ・シイ風の照葉樹。株元から2幹"""
    tree(t, 7.2, [(0, -.25, 0), (.06, .7, .02), (.22, 1.6, .08), (.40, 2.6, .10), (.45, 3.8, .05), (.4, 5.0, 0)], [(.5, 5.7, 0, 1.5, 1.35, 1.4), (-1.0, 4.7, .6, 1.4, 1.2, 1.3), (1.8, 4.6, -.5, 1.3, 1.1, 1.3), (.3, 4.4, -1.5, 1.3, 1.0, 1.2), (.5, 4.0, 1.6, 1.3, 1.0, 1.2), (-1.6, 3.3, -.6, 1.1, .8, 1.0), (1.9, 3.1, .9, 1.0, .7, .9)], 'broad_b', 'keyaki', .17, 1.04, 700, natt=1500, spc=.21, col=(.36, 2.2), nl=280, kocc=.07, leafr=.026)
@B('keyaki', 'tree')
def keyaki(t):
    """ケヤキ: 逆ほうき形"""
    r = t.rng; L = [(0, 8.6, 0, 2.2, 1.5, 2.1)] + [(2.7 * math.cos(a), 7.6 + .5 * math.sin(a * 3), 2.6 * math.sin(a), 1.6, 1.4, 1.6) for a in np.arange(6) * PI / 3] + [(3.3 * math.cos(a), 5.7, 3.2 * math.sin(a), 1.2, .9, 1.2) for a in np.arange(5) * PI * .4 + .4]
    tree(t, 10, [(0, -.3, 0), (.04, 1.2, 0), (-.03, 2.6, .05), (.05, 3.6, 0)], L, 'broad_a', 'keyaki', .30, 1.16, 860, natt=1800, step=.34, spc=.25, col=(.6, 3.0), nl=330, di=5, leafr=.022, warm=.09, e=2.5, droop=.35)
@B('momiji', 'tree')
def momiji(t):
    tree(t, 5.6, [(0, -.2, 0), (.10, .6, .03), (.02, 1.3, .12), (.25, 2.0, .1), (.2, 3.0, 0)], [(.2, 4.6, 0, 1.4, .75, 1.3), (-1.3, 3.9, .5, 1.3, .6, 1.2), (1.6, 3.8, -.4, 1.35, .6, 1.2), (.2, 3.5, 1.6, 1.2, .5, 1.1), (.1, 3.6, -1.6, 1.2, .55, 1.1), (2.2, 2.9, .9, .95, .4, .9), (-2.1, 2.9, -.7, .95, .4, .9)], 'momiji', 'keyaki', .13, .92, 620, natt=1200, step=.26, spc=.175, col=(.28, 1.7), nl=230, up=.02, outk=.8, droop=.12, warm=.12, jit=.35)
@B('sakura', 'tree')
def sakura(t):
    tree(t, 6.3, [(0, -.25, 0), (.10, .7, -.05), (.30, 1.4, -.12), (.32, 2.1, -.2), (.35, 3.2, -.1)], [(.4, 5.1, .1, 1.7, .95, 1.6), (-2.0, 4.6, .4, 1.6, .85, 1.5), (2.4, 4.5, -.5, 1.6, .85, 1.4), (.4, 4.2, 2.1, 1.6, .75, 1.4), (-.4, 4.3, -2.2, 1.5, .8, 1.35), (3.3, 3.5, .9, 1.15, .6, 1.05), (-3.2, 3.4, -.9, 1.15, .6, 1.0), (-1.6, 3.4, 2.3, 1.1, .55, 1.0)], 'sakura', 'sakura', .26, 1.0, 820, natt=1600, spc=.205, col=(.55, 2.0), nl=300, kocc=.035, amb=.7, warm=.01, hue=.03, droop=.2)
@B('persimmon', 'tree')
def persimmon(t):
    N, par, R, P, cen = tree(t, 5.0, [(0, -.2, 0), (.03, .7, 0), (.15, 1.4, .1), (.2, 2.4, .1), (.2, 3.3, .1)], [(.3, 4.5, .1, .85, .55, .8), (-1.35, 3.7, .5, .85, .42, .75), (1.55, 3.55, -.5, .85, .42, .75), (.3, 3.0, 1.6, .8, .38, .75), (-.3, 3.1, -1.65, .8, .38, .75), (-1.5, 2.5, -.7, .6, .3, .6), (1.7, 2.4, .8, .6, .3, .6)], 'kaki', 'kaki', .15, .74, 300, natt=800, step=.26, spc=.20, amb=.62, kocc=.035, warm=.10, col=(.3, 1.6), nl=190, droop=.4, leafr=.03)
    r = t.rng
    for i in range(26):
        p = P[int(r.integers(len(P)))] + r.normal(0, .12, 3) + V(0, -.22, 0); s = r.uniform(.040, .050)
        for g, n, m in ((t.g, 9, 6), (t.l, 4, 2)):
            q = np.arange(n + 1) * 2 * PI / n; h = np.linspace(-1, 1, m + 1); f = np.sqrt(np.clip(1 - np.abs(h) ** 2.6, 0, 1)); X = np.stack([f[:, None] * np.cos(q) * s, h[:, None] * s * .78 * np.ones(n + 1), f[:, None] * np.sin(q) * s], -1); X = X[:, ::-1]; v = r.uniform(.9, 1.05); g.grid('M_plastic', X + p, X * [1, 1.5, 1], np.zeros((m + 1, n + 1, 2)), np.array([.86 * v, .40 * v, .09]))
        for a in range(4): q = a * PI / 2 + i; d = V(math.cos(q), .12, math.sin(q)); w = V(-d[2], 0, d[0]) * s * .42; o = p + V(0, s * .80, 0); Q = [o - w * .8, o + d * s * .95 - V(0, s * .2, 0), o + w * .8]; [t.g.add('M_plastic', Q, [[0, u, 0]] * 3, np.zeros((3, 2)), (.36, .38, .20), [f]) for u, f in ((1, (0, 2, 1)), (-1, (0, 1, 2)))]
        tube(t.g, [p + V(0, s * .75, 0), p + V(.01, .16, 0)], .005, 'kaki', 3)
# ---- 針葉樹
def conifer(t, H, base, prof, nb, cell, bk, r0, sz, el=(-.30, .55), dens=.62, lean=(0, 0), nl=265, kocc=.075, amb=.42, side=.55, hang=.35, stub=12, clump=0, ncap=640, lk=1.24, up=.25, warm=.05):
    """輪生でなく螺旋の枝。el=(下枝,上枝)の仰角"""
    r = t.rng; y = np.r_[-.25, .0, .12, .30, .60, 1.1, np.linspace(1.9, H * .985, 9)]; m = len(y); ax = lambda h: V(lean[0] * (max(h, 0) / H) ** 1.6 + .05 * math.sin(h * .7), h, lean[1] * (max(h, 0) / H) ** 1.6 + .05 * math.cos(h * .55)); T_ = np.array([ax(h) for h in y]); R = r0 * np.clip(1 - np.clip(y / H, 0, 1), 0, 1) ** .82 + .012; tube(t.g, T_, R, bk, 14, 1.0, flare=.70); k = [0, 1, 3, 5, 7, 9, 11, 13, 14]; tube(t.l, T_[k], R[k], bk, 6, flare=.70); P, D, SZ, NR = [], [], [], []
    for i in range(nb):
        f = (i + .5) / nb; f = f ** .88; h = base + (H - base) * f; a = i * 2.39996 + r.normal(0, .22); cl = 1 + clump * math.sin(a * 2 + h * 1.4) + clump * .7 * math.sin(a * 3 - h * 2.3 + 1); L = max(.22, prof(f) * r.uniform(.78, 1.12) * cl); e = el[0] + (el[1] - el[0]) * f ** 1.2 + r.normal(0, .08); o = ax(h); d0 = V(math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)); d1 = unit(d0 + V(0, .42 - .3 * f, 0)); B_ = bez([o, o + d0 * L * .55 + V(0, -.05 * L, 0), o + d0 * L * .72 + d1 * L * .28], 4); rb = .012 + .016 * L
        tube(t.g, B_, np.linspace(rb, rb * .35, 4), bk, 3); n = max(1, int(round(L / dens)))
        for j in range(n): q = 1 - j / n * .82; b = q * 3; z = min(int(b), 2); p = B_[z] + (B_[z + 1] - B_[z]) * (b - z); d = unit(B_[z + 1] - B_[z]); s = V(-math.sin(a), 0, math.cos(a)); [(P.append(p), D.append(unit(d + s * sg * side * (1 if j else .35) + V(0, -hang * r.uniform(.2, 1.2), 0) + r.normal(0, .12, 3))), SZ.append(sz * (.40 + .60 * min(1, L / 1.6)) * r.uniform(.8, 1.15))) for sg in ((1, -1) if j or L > .9 else (0,))]
    for i in range(int(nb * .9)): f = r.random() ** .8; h = base + (H - base) * f * .93; a = r.uniform(0, 6.283); e = el[0] + (el[1] - el[0]) * f + .25; P.append(ax(h) + V(math.cos(a), 0, math.sin(a)) * .10); D.append(unit(V(math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)))); SZ.append(sz * (.42 + .42 * (1 - f)) * r.uniform(.8, 1.1))
    top = 26
    for i in range(top): f = i / (top - 1); h = H * (.905 + .095 * f); a = i * 2.4; e = .75 + .75 * f; P.append(ax(h) + V(math.cos(a), 0, math.sin(a)) * .03); D.append(V(math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e))); SZ.append(sz * (.46 - .12 * f))
    P, D, SZ = np.array(P), np.array(D), np.array(SZ)
    if len(P) > ncap: k = r.permutation(len(P) - top)[:ncap - top]; k = np.r_[k, np.arange(len(P) - top, len(P))]; P, D, SZ = P[k], D[k], SZ[k]
    O = occl(P + D * sz * .3, sz * .9, kocc); rad = np.hypot(P[:, 0] - lean[0] * (P[:, 1] / H) ** 1.6, P[:, 2] - lean[1] * (P[:, 1] / H) ** 1.6); sh = amb + (1 - amb) * O; sh /= np.percentile(sh, 88)
    def nf(P_, n): c = np.stack([P_[..., 0], np.zeros(P_.shape[:-1]), P_[..., 2]], -1); c = c / (np.linalg.norm(c, axis=-1, keepdims=True) + .25) + [0, up + .25, 0]; s = 1 if np.dot(n, c.reshape(-1, 3).mean(0)) >= 0 else -1; return c + n * s * .26
    def one(g, i, z, sg, cr, roll): p, d = P[i], D[i]; o = unit(V(p[0], 0, p[2]) + 1e-3); n = unit(np.cross(np.cross(d, V(0, 1, 0)), d) * math.cos(roll) + unit(np.cross(d, V(0, 1, 0))) * math.sin(roll)); v = sh[i] * (1 + r.normal(0, .035)); w = r.normal(0, warm * .8); card(g, cell, p - d * z * .30, d, n, z, fold=.22, curl=r.uniform(.05, .45), c=np.clip([v * (1 + w), v, v * (1 - w)], 0, 1), nf=nf, seg=sg, crs=cr, flip=r.random() < .5)
    for i in range(len(P)): one(t.g, i, SZ[i], 2, 2, r.choice([-1, 1]) * r.uniform(.1, 1.0))
    K = r.permutation(len(P) - top)[:nl]; K = np.r_[K, np.arange(len(P) - top, len(P), 3), len(P) - 1]; [one(t.l, i, SZ[i] * lk, 1, 1, r.choice([-1, 1]) * r.uniform(.3, 1.1)) for i in K]
    for i in range(stub): a = i * 2.1 + r.random(); h = base * r.uniform(.3, 1.02); o = ax(h); d = V(math.cos(a), r.uniform(-.3, .1), math.sin(a)); rr = r0 * (1 - h / H); tube(t.g, [o + d * rr * .8, o + d * (rr + r.uniform(.15, .7))], [.016, .006], 'dead', 3, .8)
def pcone(R, lo=.45, p=1.25): return lambda f: R * (lo + (1 - lo) * min(1, f * 6)) * (1 - f ** p) ** .8 + .16
@B('sugi', 'tree')
def sugi(t): conifer(t, 17.0, 5.2, pcone(2.15), 128, 'sugi', 'sugi', .30, 1.65, clump=.13); t.COLc(0, 2, 0, .56, 4.2, .56)
@B('sugi_b', 'tree')
def sugi_b(t): conifer(t, 12.0, 2.3, pcone(1.75, .6), 112, 'sugi', 'sugi', .19, 1.45, el=(-.2, .65), clump=.10, lean=(.35, .1), stub=8); t.COLc(0, 2, 0, .4, 4, .4)
@B('hinoki', 'tree')
def hinoki(t): conifer(t, 15.0, 4.6, pcone(2.35, .55, 1.5), 112, 'hinoki', 'hinoki', .27, 1.6, el=(-.15, .45), side=.7, hang=.55, clump=.16, stub=8, warm=.06); t.COLc(0, 2, 0, .52, 4, .52)
def pine(t, H, trunk, pads, r0, bk, orange=False, sz=.92, ncard=600, nl=270, col=.5):
    r = t.rng; A = []; W = np.array([p[3] ** 2 for p in pads]); W /= W.sum()
    for p, w in zip(pads, W): m = max(10, int(900 * w)); q = r.uniform(0, 6.283, m); rr = p[3] * np.sqrt(r.random(m)); A.append(np.c_[p[0] + rr * np.cos(q), p[1] + r.uniform(-.10, .16, m) + (1 - (rr / p[3]) ** 2) * .22 * p[3], p[2] + rr * np.sin(q)])
    m = max(5, int(H * .8 / .34)); T_ = bez([V(p) for p in trunk], m); N, par = colonize(np.concatenate(A), T_, .28, 4.5, .27, 90, r, .03, .22); R = radii(N, par, r0, .010, 2.25); S = strips(N, par, R); cf = (lambda p: np.array([1.0, .90, .82]) * (1 if p[1] < H * .35 else 1) if p[1] < H * .4 else np.array([1.0, .66, .44])) if orange else (lambda p: np.array([.92, .90, .88])); wood(t, N, par, R, S, bk, 1, (12, 7, 4, 3), (.010, .04), .75, cf)
    P, D = tips(N, par, R, .026, r, .22, ncard); C = np.array(pads)[:, :3]; k = np.linalg.norm(P[:, None] - C[None], axis=2).argmin(1); O = occl(P, sz, .06); sh = .5 + .5 * O; sh /= np.percentile(sh, 85)
    def one(g, i, z, sg, cr):
        c0 = C[k[i]] - V(0, pads[k[i]][3] * .75, 0); o = unit(P[i] - c0); d = unit(D[i] * .55 + o * .7 + V(0, .30, 0) + r.normal(0, .34, 3)); n = unit(V(0, .8, 0) + o * .4 + r.normal(0, .6, 3)); v = sh[i] * (1 + r.normal(0, .04)); nf = lambda Q, n_: (lambda q: q / (np.linalg.norm(q, axis=-1, keepdims=True) + 1e-6) + [0, .75, 0])((Q - c0)) + n_ * (.20 if n_[1] > 0 else -.20); card(g, 'matsu', P[i] - d * z * .28, d, n, z, fold=.2, curl=-.12, c=np.clip([v, v, v * .97], 0, 1), nf=nf, seg=sg, crs=cr, flip=r.random() < .5)
    for i in range(len(P)): one(t.g, i, sz * r.uniform(.8, 1.2), 2, 2)
    for i in r.permutation(len(P))[:nl]: one(t.l, i, sz * 1.8 * r.uniform(.85, 1.1), 1, 1)
    t.COLc(trunk[1][0], 1.3, trunk[1][2], col, 2.8, col)
@B('matsu', 'tree')
def matsu(t): pine(t, 9.0, [(0, -.3, 0), (.06, 1.5, 0), (.35, 3.2, .1), (.25, 5.0, -.1), (-.1, 6.6, 0), (0, 7.6, .1)], [(0, 8.6, .1, 1.3), (1.4, 7.7, -.5, 1.25), (-1.4, 7.4, .5, 1.3), (.3, 7.0, 1.6, 1.2), (-.3, 6.7, -1.7, 1.25), (2.0, 6.0, .5, 1.2), (-2.0, 5.7, -.4, 1.2), (.7, 5.2, -1.6, 1.0), (-.6, 4.9, 1.6, .95)], .20, 'matsu', True, col=.45)
@B('kuromatsu', 'tree')
def kuromatsu(t): pine(t, 7.4, [(0, -.3, 0), (.15, .8, .04), (.65, 1.9, .1), (.75, 3.0, -.1), (1.3, 4.1, -.1), (1.8, 5.2, .1)], [(2.0, 6.5, .1, 1.35), (3.4, 5.5, -.3, 1.3), (.6, 5.6, .7, 1.25), (1.9, 5.1, 1.9, 1.25), (1.6, 5.2, -1.8, 1.25), (-.8, 4.5, -.4, 1.25), (3.2, 4.2, 1.1, 1.05), (.1, 3.8, 1.7, 1.05), (.2, 3.5, -1.6, 1.0)], .215, 'matsu', col=.5)
@B('take', 'tree', 'cuttable')
def take(t):
    r = t.rng
    for i, (x, z, H, a) in enumerate(((0, 0, 11.0, .4), (.62, .35, 9.6, 2.2), (-.45, .55, 10.4, 4.0), (.1, -.62, 8.9, 5.4))):
        d = V(math.cos(a), 0, math.sin(a)); f = lambda q: V(x, 0, z) + V(0, H * (q - .10 * q ** 5), 0) + d * 1.9 * q ** 3; k = r.uniform(.9, 1.1); col = V(k, k, k * .95) * (V(1.12, 1.0, .75) if i == 3 else 1); q = np.linspace(-.02, 1, 14); T_ = np.array([f(max(0, v)) + V(0, min(0, v) * H, 0) for v in q]); rr = .052 * np.clip(1 - q, 0, 1) ** .55 + .004; tube(t.g, T_, rr, 'take', 7, col, rep=.55); k3 = [0, 3, 6, 9, 11, 13]; tube(t.l, T_[k3], rr[k3] * 1.2, 'take', 3, col, rep=.55); P, D = [], []
        for j in range(24):
            v = .34 + .65 * (j / 23) ** .9; a2 = j * PI + (j // 2) * 1.1 + r.normal(0, .3); o = f(v); dd = unit(V(math.cos(a2), .75 - .5 * v, math.sin(a2))); L = (1.25 - .85 * abs(v - .45)) * r.uniform(.75, 1.1); B_ = bez([o, o + dd * L * .55, o + dd * L * .85 + V(0, -.16 * L, 0)], 4); tube(t.g, B_, [.010, .008, .005, .003], 'take', 3, col, rep=.4)
            for w in (.45, .8, 1.0): b = w * 3; m = min(int(b), 2); P.append(B_[m] + (B_[m + 1] - B_[m]) * (b - m)); D.append(unit(dd * .8 + V(0, -.55, 0) + r.normal(0, .35, 3)))
        P, D = np.array(P), np.array(D); O = .62 + .38 * occl(P, 1.1, .11); O /= O.max()
        def one(g, i, z, sg, cr): c0 = V(P[i][0] * .5 + x * .5, P[i][1] - .8, P[i][2] * .5 + z * .5); n = unit(unit(P[i] - c0) + r.normal(0, .5, 3)); v = O[i] * r.uniform(.88, 1.08); w = r.normal(0, .05); card(g, 'take', P[i] - D[i] * z * .25, D[i], n, z, fold=.15, curl=.35, c=np.clip([v * (1 + w), v, v * (1 - w)], 0, 1), nf=lambda Q, n_: (lambda q: q / np.linalg.norm(q, axis=-1, keepdims=True) + [0, .5, 0])(Q - c0) + n_ * (.2 if n_[1] > -.1 else -.2), seg=sg, crs=cr, flip=r.random() < .5)
        [one(t.g, i_, 1.15 * r.uniform(.8, 1.15), 2, 1) for i_ in range(len(P))]; [one(t.l, i_, 1.42, 1, 1) for i_ in r.permutation(len(P))[:50]]; t.COLc(x, 1.5, z, .12, 3, .12)
# ---- 低木・生垣
def bushy(t, cell, w, h, d, n, sz, nl=46, k=.10, stems=7, bk='keyaki'):
    r = t.rng; P = []; D = []
    for i in range(n): y = ((i + .5) / n) ** .8; q = i * 2.39996; e = math.sqrt(max(0, 1 - (y * .96) ** 2)); s = r.uniform(.62, .98); o = V(math.cos(q) * e, y, math.sin(q) * e); P.append(o * V(w / 2, h * .86, d / 2) * s); D.append(unit(o * V(1, .8, 1) + V(0, .55, 0)))
    P, D = np.array(P), np.array(D); foliage(t, P, D, cell, sz, (0, h * .15, 0), (w / 2, h, d / 2), droop=-.1, nl=nl, lk=1.35, kocc=k, up=.35, amb=.4, jit=.4)
    for i in range(stems): a = i * 2.4; e = V(math.cos(a) * w * .3, h * .6, math.sin(a) * d * .3); tube(t.g, bez([V(math.cos(a) * .05, -.08, math.sin(a) * .05), e * .5 + V(0, .1, 0), e], 4), [.016, .012, .009, .005], bk, 4)
@B('bush', 'shrub')
def bush(t): bushy(t, 'shrub', 1.7, 1.2, 1.6, 150, .58)
@B('shrub_a', 'shrub')
def shrub_a(t): bushy(t, 'broad_b', 1.9, 1.6, 1.8, 135, .74)
@B('shrub_b', 'shrub')
def shrub_b(t): bushy(t, 'shrub', 1.3, .85, 1.25, 105, .50)
@B('hedge', 'shrub')
def hedge(t):
    """刈り込んだ生垣2m。芯の面+外に向いた葉カードの層"""
    r = t.rng; W, H, D = 2.0, 1.36, .60; vv = lambda y: .02 + .95 * (y if y <= 1 else 2 - y)
    def shell(g, seg, ny, grow, k):
        X = np.linspace(-W / 2 - .05, W / 2 + .05, seg + 1); ph = r.uniform(0, 6, 4); wv = lambda x, y: .035 * np.sin(x * 5 + ph[0] + y * 3) + .02 * np.sin(x * 11 + ph[1] - y * 7) 
        for f in (1, -1):
            Y = np.array([0, .5, 1.0, H - .05] if ny > 2 else [0, 1.0, H - .05]); ny = len(Y) - 1; P = np.zeros((ny + 1, seg + 1, 3)); N = P.copy(); U = np.zeros((ny + 1, seg + 1, 2)); C = P.copy()
            for i, y in enumerate(Y):
                for j, x in enumerate(X): zz = D / 2 + grow + (wv(x, y) if 0 < j < seg else 0) - (.05 if i == ny else 0); P[i, j] = (x * f, y, zz * f); N[i, j] = (0, .25 + .45 * y / H, f); U[i, j] = (abs(x) / 1.05 * .97 + .015, vv(y) if f > 0 else 1 - vv(y)); C[i, j] = k * (.50 + .50 * (y / H) ** .8)
            g.grid('M_leaf', P, N, luv('hedge', U), C)
        P = np.zeros((3, seg + 1, 3)); U = np.zeros((3, seg + 1, 2))
        for i, zf in enumerate((1, 0, -1)):
            for j, x in enumerate(X): P[i, j] = (x, H + grow - (.05 if zf else 0) + (0 if j in (0, seg) else wv(x, zf)), zf * (D / 2 - .05 + grow)); U[i, j] = (abs(x) / 1.05 * .97 + .015, .5 + zf * .27)
        g.grid('M_leaf', P, np.zeros_like(P) + [0, 1, 0], luv('hedge', U), np.full(3, k))
        for f in (1, -1): Y = np.array([0, 1.0, H - .03]); P = np.array([[(f * (W / 2 + .05), y, -f * z * (D / 2)) for z in (-1, 1)] for y in Y]); U = np.array([[(.35 + .27 * z, vv(y)) for z in (-1, 1)] for y in Y]); g.grid('M_leaf', P, np.zeros_like(P) + [f, .4, 0], luv('hedge', U), np.array([[(k * (.5 + .5 * y / H),) * 3] * 2 for y in Y]))
    shell(t.g, 4, 3, -.05, .55); shell(t.g, 8, 3, .0, .95); shell(t.l, 2, 1, .02, .9)
    for i in range(190):
        y = H * ((i * .618) % 1) ** .85; f = 1 if i % 2 else -1; x = r.uniform(-1, 1); top = i % 5 == 0; p = V(x, H - .03, r.uniform(-.26, .26)) if top else V(x, y, f * (D / 2 - .02)); o = V(0, 1, 0) if top else V(0, .25, f); d = unit(V(r.normal(0, .7), .5 + r.random(), f * .45 if not top else r.normal(0, .6))); z = r.uniform(.20, .32); v = (.55 + .45 * p[1] / H) * r.uniform(.85, 1.1); card(t.g, 'shrub', p - d * z * .4, d, unit(o + r.normal(0, .35, 3)), z, c=np.clip([v * .92, v * .95, v * .8], 0, 1), nf=lambda Q, n: np.zeros_like(Q) + o + [0, .35, 0] + n * .3 * np.sign(np.dot(n, o) + 1e-6), seg=1, crs=1, v0=0)
    t.COLc(0, H / 2, 0, W, H, D * .8)
# ---- 草花・作物
def tuft(id, cell, w, h, n, tags=('grass',), lean=.12, c=1.0, spread=.05, ln=2, seg=2, cb=.6, crs=1, up=1.0):
    def f(t):
        r = t.rng; asp = w / h
        def put(g, m, sg):
            for i in range(m): a = PI * i / m + r.uniform(-.2, .2); d = V(math.cos(a), 0, math.sin(a)); s = V(-d[2], 0, d[0]) * (1 if i % 2 else -1); v = c * r.uniform(.9, 1.06); card(g, cell, s * spread * (1 if m > 2 else 0) + V(0, -.03, 0), V(0, 1, 0) + s * lean * r.uniform(.4, 1.3), s, h * (1 - .13 * r.random() * (m > 2)), asp, 0, -.1, np.clip([v, v, v], 0, 1), nf=lambda Q, n: np.zeros_like(Q) + [0, up, 0] + Q * [1, 0, 1] / max(w, .1) * .8, seg=sg, crs=crs, cb=cb, flip=i % 3 == 0)
        put(t.g, n, seg); put(t.l, ln, 1)
    BUILDERS[id] = (f, tags)
tuft('grass_tuft', 'grass_a', .62, .62, 5); tuft('rice', 'rice', .45, .82, 5, lean=.05); tuft('susuki', 'susuki', 1.05, 2.1, 7, lean=.10, spread=.10, seg=3); tuft('flower_a', 'cosmos', .52, 1.04, 6, ('flower',), spread=.12); tuft('flower_b', 'higan', .26, .52, 5, ('flower',), spread=.09, lean=.2); tuft('reed', 'reed', 1.2, 2.4, 6, spread=.22, seg=3); tuft('wild_a', 'wild_a', .34, .34, 3, ('flower',), spread=.02); tuft('wild_b', 'wild_b', .62, .62, 5, ('flower',), spread=.09)
def rosette(id, cell, rings, asp, tags, extra=None, sub=(0, 0, 1, 1), ln=5):
    """放射状の葉。rings=[(枚数,長さ,仰角,丸まり)]"""
    def f(t):
        r = t.rng
        for g, seg, k_ in ((t.g, 4, 1), (t.l, 2, .5)):
            for ri, (k, l, e, cu) in enumerate(rings):
                k = max(3, int(k * k_))
                for i in range(k): a = i * 2 * PI / k + ri * .7 + r.normal(0, .1); d = V(math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)); n = unit(V(0, 1, 0) * math.cos(e) - V(math.cos(a), 0, math.sin(a)) * math.sin(e) + r.normal(0, .08, 3)); L = l * r.uniform(.85, 1.12); v = r.uniform(.86, 1.05); card(g, cell, V(0, .01, 0) + d * .015, d, n, L, asp, r.uniform(-.35, -.1) if extra else .12, cu * r.uniform(.7, 1.3), np.array([v, v, v]), nf=lambda Q, n_: np.zeros_like(Q) + n_ * (.8 if n_[1] > 0 else -.8) + [0, .7, 0], seg=seg if k_ == 1 else 2, crs=2 if k_ == 1 else 1, cb=.7)
        if extra: extra(t)
    BUILDERS[id] = (f, tags)
rosette('fern', 'fern', [(9, .85, .75, .9), (6, .6, 1.1, .6)], .5, ('grass',)); rosette('daikon_plant', 'daikon', [(8, .40, .55, .55), (6, .36, .95, .35), (3, .26, 1.3, .2)], .5, ('crop',))
def head(t):    # 結球: 重なる葉で巻いた球
    r = t.rng
    for g, n, m, L in ((t.g, 9, 6, 7), (t.l, 5, 3, 1)):
        for k in range(L):
            a0 = k * 2.4; s = .115 + .004 * k; q = np.linspace(-1.15, 1.15, n + 1) if L > 1 else np.linspace(0, 2 * PI, n + 1); h = np.linspace(-.3, 1.42, m + 1); tl = .25 * math.sin(k * 1.7); X = np.array([[(math.cos(e) * math.sin(b + a0 + (e * .35)), math.sin(e) * .92, math.cos(e) * math.cos(b + a0 + e * .35)) for b in q] for e in h]); U = np.stack(np.broadcast_arrays((np.linspace(.08, .92, n + 1))[None], np.linspace(.12, .97, m + 1)[:, None]), -1); v = r.uniform(.94, 1.04); g.grid('M_leaf', X * s + [0, .125, 0], X, luv('cabbage', U), np.clip([v * 1.0, v, v * .93], 0, 1))
rosette('cabbage', 'cabbage', [(7, .30, .22, .10), (6, .26, .65, -.35), (5, .21, 1.0, -.7)], .62, ('crop',), head)
@B('negi', 'crop')
def negi(t):
    r = t.rng
    def bld(g, n, k, sides):
        for i in range(n):
            x = (-.12 + i * .24 / max(1, n - 1)); z = r.uniform(-.03, .03); tube_p(g, [(x, -.02, z), (x, .10, z), (x, .17, z)], [.012, .012, .0125], sides, [(.93, .94, .88), (.90, .93, .82), (.62, .76, .50)])
            for j in range(k): a = r.uniform(0, 6.28); s = r.uniform(.03, .11); h = r.uniform(.50, .68); tube_p(g, [(x, .15, z), (x + s * .3 * math.cos(a), .30, z + s * .3 * math.sin(a)), (x + s * math.cos(a), h * .85, z + s * math.sin(a)), (x + s * 1.5 * math.cos(a), h, z + s * 1.5 * math.sin(a))], [.007, .0105, .0085, .0015], sides, [(.50, .66, .40), (.30, .47, .30), (.27, .44, .28), (.38, .50, .26)])
    bld(t.g, 6, 3, 4); bld(t.l, 3, 1, 3)
def tube_p(g, P, R, n, C): a = Geo(); tube(a, P, R, 'take', n); p, nn, u, c, f = a.d['M_bark'][0]; g.add('M_plastic', p, nn, u * 0, np.repeat(np.array(C, float), n + 1, 0), f)
# ---- 岩・倒木(スキャン)
RK = OUT + '/rocks.npz'; RI = dict(rock_a=(1.15, .75, .9), rock_b=(2.3, 1.7, 1.8), boulder_a=.8, boulder_b=.8, boulder_c=.8, cliff_a=.86, cliff_b=.86, sea_stack=.8, rock_flat=.86, moss_rock=.8, pebbles=None, deadwood=.7, stump=.7)
def _rock(id):
    def f(t):
        Z = np.load(RK)
        for g, s in ((t.g, ''), (t.l, '_l')): g.add('M_rock', Z[id + s + '_P'], Z[id + s + '_N'], Z[id + s + '_U'], Z[id + s + '_C'], Z[id + s + '_F'])
        for b in Z[id + '_B']: t.cols.append([*b, 0])
    BUILDERS[id] = (f, ('rock',) if id not in ('deadwood', 'stump') else ('wood',))
if os.path.exists(RK): [_rock(i) for i in RI]
IDS_LOD = list(BUILDERS)
def build(ids, coll):
    info = {}
    for id in ids:
        t = T(id); f, tags = BUILDERS[id]; t.tags = list(tags); f(t); a = emit(t, coll, t.g); a['lod1'] = t.l.tris(); info[id] = a
        if t.l.d: info[id + '_LOD1'] = emit(t, coll, t.l, id + '_LOD1', False)
        print(f"{id:14s} tris {a['tris']:6d} lod {a['lod1']:5d} cols {a['cols']} size {a['size']}", flush=True)
    return info
