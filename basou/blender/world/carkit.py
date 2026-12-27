"""乗り物専用の造形キット。滑らかな陰関数(側面形×平面形×断面)を面にし、実物と同じように板の継ぎ目・窓・タイヤハウスを切り抜く。
座標はゲーム系(+X=左(モデルの), Y上, +Z前)。GLBは自前で書く(法線は陰関数の勾配=完全に滑らか)。"""
import os, sys, json, math, struct, numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter
from scipy.interpolate import CubicSpline, PchipInterpolator
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
SCR = os.environ.get('BASOU_CARS', '/tmp/claude-0/s/591176821164/scratchpad/A2'); OUT = os.path.join(SCR, 'out'); os.makedirs(OUT, exist_ok=True)
PI = math.pi
def V(*a): return np.array(a if len(a) > 1 else a[0], float)
def unit(v): v = np.asarray(v, float); return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
def srgb(c): c = np.asarray(c, float); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def hexc(h): h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
def sm(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def spl(keys): k = np.array(sorted(keys), float); f = PchipInterpolator(k[:, 0], k[:, 1], extrapolate=False); a, b = k[0], k[-1]; return lambda x: np.where(x <= a[0], a[1], np.where(x >= b[0], b[1], np.nan_to_num(f(np.clip(x, a[0], b[0])))))
def bez(p, n):
    p = np.asarray(p, float); m = len(p); q = np.linspace(0, m - 1, n); i = np.minimum(q.astype(int), m - 2); t = (q - i)[:, None]; a, b, c, d = p[np.maximum(i - 1, 0)], p[i], p[i + 1], p[np.minimum(i + 2, m - 1)]
    return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
def rx(a): c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def ry(a): c, s = math.cos(a), math.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def rz(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])

# ================= 陰関数 =================
def rmax(a, b, r):
    """円弧で丸めた積集合"""
    return np.minimum(np.maximum(a + r, b + r), 0) + np.sqrt(np.maximum(a + r, 0) ** 2 + np.maximum(b + r, 0) ** 2) - r
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def rpoly(pts, r=0, seg=5):
    """角を丸めた多角形。pts=[(u,v[,r])…]"""
    P = [V(*p[:2]) for p in pts]; R = [p[2] if len(p) > 2 else r for p in pts]; n = len(P); o = []
    for i in range(n):
        a, b, c = P[i - 1], P[i], P[(i + 1) % n]; d0, d1 = unit(a - b), unit(c - b); L = min(np.linalg.norm(a - b), np.linalg.norm(c - b)) * .499; an = math.acos(np.clip(d0 @ d1, -1, 1))
        if R[i] <= 0 or an > 3.1: o.append(b); continue
        t = min(L, R[i] / math.tan(an / 2)); rr = t * math.tan(an / 2); m = unit(d0 + d1); ct = b + m * rr / math.sin(an / 2); p0, p1 = b + d0 * t, b + d1 * t; a0 = math.atan2(*(p0 - ct)[::-1]); a1 = math.atan2(*(p1 - ct)[::-1]); da = (a1 - a0 + PI) % (2 * PI) - PI; k = max(2, int(round(seg * abs(da) / (PI / 2))) + 1)
        for q in np.linspace(0, 1, k): o.append(ct + rr * V(math.cos(a0 + da * q), math.sin(a0 + da * q)))
    return np.array(o)
def circ(u, v, r, n=24, a0=0, r2=None): q = np.arange(n) * 2 * PI / n + a0; return np.stack([u + r * np.cos(q), v + (r2 or r) * np.sin(q)], 1)
def psdf(pts):
    """多角形の符号付き距離(厳密)"""
    P = np.asarray(pts, float); Q = np.roll(P, -1, 0)
    def f(u, v):
        S = np.stack([u, v], -1); d = np.full(S.shape[:-1], 1e9); ins = np.zeros(S.shape[:-1], bool)
        for a, b in zip(P, Q):
            e = b - a; w = S - a; t = np.clip((w @ e) / max(e @ e, 1e-12), 0, 1); d = np.minimum(d, ((w - t[..., None] * e) ** 2).sum(-1)); c = (a[1] > S[..., 1]) != (b[1] > S[..., 1])
            with np.errstate(all='ignore'): ins ^= c & (S[..., 0] < (b[0] - a[0]) * (S[..., 1] - a[1]) / (b[1] - a[1] + (b[1] == a[1]) * 1e-12) + a[0])
        return np.sqrt(d) * np.where(ins, -1, 1)
    return f
def prof(pts, h=.01, blur=1.2, pad=.25):
    """側面形などの2D距離場(格子に焼いて3次補間、角は少し丸まる)"""
    P = np.asarray(pts, float); lo = P.min(0) - pad; hi = P.max(0) + pad; n = np.ceil((hi - lo) / h).astype(int) + 1; U, W = np.meshgrid(lo[0] + np.arange(n[0]) * h, lo[1] + np.arange(n[1]) * h, indexing='ij'); G = gaussian_filter(psdf(P)(U, W), blur, mode='nearest')
    def f(u, v): u, v = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float)); o = np.maximum(0, np.maximum(np.maximum(lo[0] - u, u - hi[0]), np.maximum(lo[1] - v, v - hi[1]))); return map_coordinates(G, [((u - lo[0]) / h).ravel(), ((v - lo[1]) / h).ravel()], order=3, mode='nearest').reshape(u.shape) + o
    return f
def curve(pts, n=60):
    """通過点を滑らかに結ぶ開いた線(弦長パラメータの3次スプライン)"""
    P = np.asarray(pts, float); t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1) ** .6)]; return CubicSpline(t, P)(np.linspace(0, t[-1], n))

# ================= 三角形メッシュ =================
class Tri:
    """作業用メッシュ。V, F, f(陰関数)。lock=切断線上の点"""
    def __init__(s, V_, F, f, mirror=True): s.V = np.asarray(V_, float); s.F = np.asarray(F, int); s.f = f; s.lab = np.zeros(len(s.F), int); s.lock = np.zeros(len(s.V), bool); s.names = ['body']; s.mirror = mirror
    def grad(s, P, e=6e-4):
        g = np.stack([s.f(P + d) - s.f(P - d) for d in np.eye(3) * e], -1); return unit(g)
    def fn(s):
        """面の法線。針のように細い三角形は計算が狂うので、場の勾配で代える(窓を横切る黒い筋の原因だった)"""
        a, b, c = (s.V[s.F[:, i]] for i in range(3)); k = np.cross(b - a, c - a); L = np.linalg.norm(k, axis=1); m = np.maximum(np.maximum(np.linalg.norm(b - a, axis=1), np.linalg.norm(c - b, axis=1)), np.linalg.norm(a - c, axis=1)); n = unit(k); t = L < m * 1e-3
        if t.any(): n[t] = s.grad((a[t] + b[t] + c[t]) / 3)
        return n
    def split(s, ek, pts):
        """辺(ek: (a,b) a<b の配列)を pts で割り、隣の三角形も割り直す"""
        n0 = len(s.V); K = len(s.V) + len(pts) + 1; key = ek[:, 0] * K + ek[:, 1]; o = np.argsort(key); key = key[o]; s.V = np.vstack([s.V, pts]); s.lock = np.r_[s.lock, np.ones(len(pts), bool)]; idx = n0 + np.arange(len(pts))[o]
        F = s.F; E = np.stack([F, np.roll(F, -1, 1)], -1); Ek = E.min(-1) * K + E.max(-1); j = np.clip(np.searchsorted(key, Ek), 0, len(key) - 1); hit = key[j] == Ek; m = np.where(hit, idx[j], -1); cnt = hit.sum(1); keep = cnt == 0; nf = [F[keep]]; nl = [s.lab[keep]]
        for t in np.nonzero(~keep)[0]:
            a, b, c = F[t]; x, y, z = m[t]; L = s.lab[t]; T = []
            while (x < 0) if cnt[t] == 1 else (x < 0 or y < 0) if cnt[t] == 2 else False: a, b, c = b, c, a; x, y, z = y, z, x
            if cnt[t] == 1: T = [(a, x, c), (x, b, c)]
            elif cnt[t] == 2:   # x=ab, y=bc
                T = [(x, b, y)] + ([(a, x, y), (a, y, c)] if np.sum((s.V[a] - s.V[y]) ** 2) < np.sum((s.V[x] - s.V[c]) ** 2) else [(a, x, c), (x, y, c)])
            else: T = [(a, x, z), (x, b, y), (z, y, c), (x, y, z)]
            nf.append(np.array(T)); nl.append(np.full(len(T), L))
        s.F = np.vstack(nf); s.lab = np.concatenate(nl)
    def solve(s, P, ax, it=6):
        """投影座標を保ったまま面上へ戻す"""
        P = P.copy(); d = np.zeros(3); d[ax] = 1
        for _ in range(it):
            v = s.f(P); g = (s.f(P + d * 5e-4) - s.f(P - d * 5e-4)) / 1e-3; st = np.where(np.abs(g) > .12, v / np.where(np.abs(g) > .12, g, 1), 0); P[:, ax] -= np.clip(st, -.03, .03)
        return P
    def cut(s, poly, ax, where, closed=True):
        """2D折れ線(投影軸 ax=0:(z,y) 1:(x,z) 2:(x,y))に沿って切る。where(重心,法線)->bool"""
        A = {0: (2, 1), 1: (0, 2), 2: (0, 1)}[ax]; P = np.asarray(poly, float); n = len(P)
        for i in range(n if closed else n - 1):
            a, b = P[i], P[(i + 1) % n]; L = np.linalg.norm(b - a)
            if L < 1e-5: continue
            d = (b - a) / L; nn = V(-d[1], d[0]); Q = s.V[:, A] - a; sd = Q @ nn; sp = Q @ d; near = np.abs(sd) < 4e-4; near_sp = near & (sp > -4e-4) & (sp < L + 4e-4); s.lock |= near_sp; sd = np.where(near, 0, sd)
            S = sd[s.F]; cr = (S.max(1) > 0) & (S.min(1) < 0); T = np.nonzero(cr)[0]
            if not len(T): continue
            ct = s.V[s.F[T]].mean(1); T = T[where(ct, s.fn()[T])]
            if not len(T): continue
            F = s.F[T]; E = np.stack([F, np.roll(F, -1, 1)], -1); sa, sb = sd[E[..., 0]], sd[E[..., 1]]; x = (sa * sb) < 0; t = np.where(x, sa / np.where(x, sa - sb, 1), 0); q = sp[E[..., 0]] + (sp[E[..., 1]] - sp[E[..., 0]]) * t; onv = sd[F] == 0; lo = np.minimum(np.where(x, q, 1e9).min(1), np.where(onv, sp[F], 1e9).min(1)); hi = np.maximum(np.where(x, q, -1e9).max(1), np.where(onv, sp[F], -1e9).max(1)); ok = (hi > -1e-4) & (lo < L + 1e-4)
            E = E[ok][x[ok]]
            if not len(E): continue
            ek = np.unique(np.sort(E, 1), axis=0); a_, b_ = s.V[ek[:, 0]], s.V[ek[:, 1]]; ta = sd[ek[:, 0]]; tb = sd[ek[:, 1]]; p = a_ + (b_ - a_) * (ta / (ta - tb))[:, None]; s.split(ek, s.solve(p, ax))
    def region(s, name, poly, ax, where, only=None):
        """切って、内側の面に名札を付ける"""
        poly = np.asarray(poly, float); s.cut(poly, ax, where); A = {0: (2, 1), 1: (0, 2), 2: (0, 1)}[ax]; ct = s.V[s.F].mean(1); i = (psdf(poly)(ct[:, A[0]], ct[:, A[1]]) < 0) & where(ct, s.fn())
        if only is not None: i &= np.isin(s.lab, [s.names.index(o) for o in np.atleast_1d(only)])
        if name not in s.names: s.names.append(name)
        s.lab[i] = s.names.index(name); return s
    def by(s, name, cond):
        if name not in s.names: s.names.append(name)
        s.lab[cond(s.V[s.F].mean(1), s.fn(), s.lab)] = s.names.index(name)
    def sub(s, names):
        i = np.isin(s.lab, [s.names.index(n) for n in np.atleast_1d(names) if n in s.names]); F = weld(s.V, s.F[i]); u, inv = np.unique(F, return_inverse=True); s.sublock = s.lock[u] | ((np.abs(s.V[u][:, 0]) < 1e-4) & s.mirror); return s.V[u].copy(), inv.reshape(-1, 3)
    def thin(s, err=.0005, w=.010):
        """板ごとに間引く(切断線の余分な点と、平らな所の三角形を減らす)。頂点は動かさず減らすだけ"""
        N = s.grad(s.V); J = []; L = [l for l in np.unique(s.lab)]
        tn = np.zeros(len(s.F), int) if getattr(s, 'tone', None) is None else np.unique(np.asarray(s.tone(s.V[s.F].mean(1)), float), axis=0, return_inverse=True)[1].ravel(); K = []     # 塗り分けの境もくずさない
        for l in L:
            for t in np.unique(tn[s.lab == l]): u, inv = np.unique(s.F[(s.lab == l) & (tn == t)], return_inverse=True); J.append((s.V[u], N[u], inv.reshape(-1, 3), u)); K.append(l)
        R = mopt([(a, b, f, err, w) for a, b, f, u in J]); s.F = np.vstack([u[r] for r, (a, b, f, u) in zip(R, J)]); s.lab = np.concatenate([np.full(len(r), l) for r, l in zip(R, K)]); return s
def mopt(jobs):
    """meshoptimizer(node) で間引く。jobs=[(位置,法線,三角形,許す誤差m,法線の重み)]"""
    import subprocess
    h = json.dumps([dict(nv=len(P), nf=len(F), err=e, w=w) for P, N, F, e, w in jobs]).encode(); h += b' ' * (-len(h) % 4); d = struct.pack('<I', len(h)) + h + b''.join(np.asarray(P, np.float32).tobytes() + np.asarray(N, np.float32).tobytes() + np.asarray(F, np.uint32).tobytes() for P, N, F, e, w in jobs)
    r = np.frombuffer(subprocess.run(['node', os.path.join(HERE, 'simp.mjs')], input=d, stdout=subprocess.PIPE, check=True).stdout, np.uint32); n = r[:len(jobs)]; o = np.cumsum(np.r_[len(jobs), n * 3]); return [r[o[i]:o[i + 1]].reshape(-1, 3).astype(int) for i in range(len(jobs))]
def nets(f, lo, hi, h):
    """Surface nets。一様格子から滑らかな閉曲面を張る"""
    lo, hi = V(lo), V(hi); n = np.ceil((hi - lo) / h).astype(int) + 1; ax = [lo[i] + np.arange(n[i]) * h for i in range(3)]; D = np.empty(n)
    Y, Z = np.meshgrid(ax[1], ax[2], indexing='ij'); 
    for i in range(0, n[0], 16): X = ax[0][i:i + 16]; P = np.empty((len(X), n[1], n[2], 3)); P[..., 0] = X[:, None, None]; P[..., 1] = Y; P[..., 2] = Z; D[i:i + 16] = f(P.reshape(-1, 3)).reshape(P.shape[:3])
    sgn = D < 0; c = sum(sgn[a:n[0] - 1 + a, b:n[1] - 1 + b, e:n[2] - 1 + e].astype(int) for a in (0, 1) for b in (0, 1) for e in (0, 1)); act = (c > 0) & (c < 8); id = -np.ones(act.shape, int); I = np.argwhere(act); id[act] = np.arange(len(I)); acc = np.zeros((len(I), 3)); w = np.zeros(len(I)); C = np.array([(a, b, e) for a in (0, 1) for b in (0, 1) for e in (0, 1)])
    for i in range(8):
        for j in range(i + 1, 8):
            if np.abs(C[i] - C[j]).sum() != 1: continue
            a = D[tuple((I + C[i]).T)]; b = D[tuple((I + C[j]).T)]; x = (a < 0) != (b < 0); t = np.where(x, a / np.where(x, a - b, 1), 0); acc += np.where(x[:, None], C[i] + (C[j] - C[i]) * t[:, None], 0); w += x
    P = lo + (I + acc / w[:, None]) * h; F = []
    for d in range(3):
        u, v = (d + 1) % 3, (d + 2) % 3; sl = [slice(None)] * 3; s2 = [slice(None)] * 3; sl[d] = slice(0, -1); s2[d] = slice(1, None); a = sgn[tuple(sl)]; b = sgn[tuple(s2)]; X = np.argwhere(a != b); X = X[(X[:, u] > 0) & (X[:, v] > 0) & (X[:, u] < n[u] - 1) & (X[:, v] < n[v] - 1)]; eu = np.eye(3, dtype=int)[u]; ev = np.eye(3, dtype=int)[v]
        q = np.stack([id[tuple((X - eu - ev).T)], id[tuple((X - ev).T)], id[tuple(X.T)], id[tuple((X - eu).T)]], 1); fl = ~a[tuple(X.T)]; q[fl] = q[fl][:, ::-1]; F += [q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
    return P, np.vstack(F)
def decimate(P, F, tris, sym=False):
    import bpy
    me = bpy.data.meshes.new('_d'); me.from_pydata(P.tolist(), [], F.tolist()); o = bpy.data.objects.new('_d', me); bpy.context.scene.collection.objects.link(o); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, tris / len(F)); d.use_collapse_triangulate = True; dg = bpy.context.evaluated_depsgraph_get(); m2 = o.evaluated_get(dg).to_mesh(); m2.calc_loop_triangles(); v = np.empty(len(m2.vertices) * 3); m2.vertices.foreach_get('co', v); t = np.empty(len(m2.loop_triangles) * 3, int); m2.loop_triangles.foreach_get('vertices', t); bpy.data.objects.remove(o); bpy.data.meshes.remove(me); return v.reshape(-1, 3), t.reshape(-1, 3)
def hull(f, lo, hi, h=.016, tris=3000, half=True, relax=2):
    """陰関数→三角形。half: x>=0 側だけ作る(あとで鏡映)"""
    lo = list(lo); g = f
    if half: lo[0] = -h * 1.5
    P, F = nets(f, lo, hi, h); T = Tri(P, F, f, half)
    if half:   # x=0 で切って片側だけ残す
        T.cut([(0, -99), (0, 99)], 2, lambda c, n: np.ones(len(c), bool), closed=False); k = T.V[T.F].mean(1)[:, 0] > 0; T.F = T.F[k]; u, inv = np.unique(T.F, return_inverse=True); T.V = T.V[u]; T.F = inv.reshape(-1, 3)
    P, F = T.V, T.F
    if len(F) > tris: P, F = decimate(P, F, tris)
    edge = np.abs(P[:, 0]) < h * .3 if half else np.zeros(len(P), bool)
    for _ in range(5):
        if half: P[edge, 0] = 0
        g = np.stack([f(P + d) - f(P - d) for d in np.eye(3) * 6e-4], -1) / 1.2e-3; g[edge, 0] = 0; P -= g * (np.clip(f(P), -.02, .02) / np.maximum((g ** 2).sum(-1), .05))[:, None]
    T = Tri(P, F, f, half); T.lock = np.zeros(len(P), bool); return T
def weld(V, F, tol=2e-4):
    """ほぼ同じ場所に重なった頂点を1つに(切断の誤差でできた見えない裂け目に、縁の部品が走るのを防ぐ)"""
    from scipy.spatial import cKDTree
    if not len(F): return F
    u = np.unique(F); q = cKDTree(V[u]).query_pairs(tol, output_type='ndarray'); m = np.arange(len(V))
    for a, b in q[np.argsort(q[:, 0], kind='stable')] if len(q) else (): m[u[b]] = m[u[a]]
    G = m[F]; return G[(G[:, 0] != G[:, 1]) & (G[:, 1] != G[:, 2]) & (G[:, 2] != G[:, 0])]
def loops(F):
    """境界のループ(頂点番号列)。面の向きに沿う"""
    E = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); K = int(E.max()) + 1; k = E[:, 0] * K + E[:, 1]; r = E[:, 1] * K + E[:, 0]; B = E[~np.isin(k, r)]; nx = {}
    for a, b in B: nx.setdefault(int(a), []).append(int(b))
    out = []
    while nx:
        a = next(iter(nx)); L = [a]; c = a
        while c in nx:
            q = nx[c]; d = q.pop()
            if not q: del nx[c]
            if d == a: break
            L.append(d); c = d
        else: out.append((L, False)); continue
        out.append((L, True))
    return out

# ================= モデル =================
WHITE = (1, 1, 1); BLK = (.075, .077, .08); GRY = (.40, .41, .43); CHR = (.80, .81, .82); DGR = (.16, .165, .17)
import car_atlas as AT
class Part:
    def __init__(s, name, pivot=(0, 0, 0), extras=None, ao=True, parent=None): s.name = name; s.pivot = V(pivot); s.g = []; s.extras = extras or {}; s.ao = ao; s.parent = parent
class Model:
    def __init__(s, id, tags=()): s.id = id; s.tags = list(tags); s.root = Part('MESH'); s.parts = [s.root]; s.lod = Part('LOD1', extras={'lod': 1}, ao=False); s.cur = s.root; s.M = [np.eye(4)]; s.cols = []; s.empties = []; s.tintc = None; s.rng = np.random.default_rng(sum(map(ord, id)) * 7919); s.aodist = .9; s.aomin = .28; s.surf = []; s.dust = .5; s.stat = {} if os.environ.get('CARSTAT') else None
    # -- 変換
    def at(s, x=0, y=0, z=0, r=None, sc=1):
        m = np.eye(4); m[:3, :3] = (np.eye(3) if r is None else r) @ np.diag(np.broadcast_to(sc, 3)); m[:3, 3] = (x, y, z); return _C(s.M, s.M[-1] @ m)
    def part(s, name, pivot=(0, 0, 0), extras=None, ao=True, parent=None): p = Part(name, s.X(pivot), extras, ao, parent); s.parts.append(p); return _P(s, p)
    def lod1(s): return _P(s, s.lod)
    def X(s, p): m = s.M[-1]; return np.asarray(p, float) @ m[:3, :3].T + m[:3, 3]
    # -- 登録。F=三角形。N=頂点法線(無ければ面法線で平ら)。sw=模様(アトラスの面) / uv / tile(塗装面: メートル座標)
    def add(s, P, F, mat='M_plastic', c=WHITE, N=None, sw='plastic', uv=None):
        P = np.asarray(P, float).reshape(-1, 3); F = np.asarray(F, int).reshape(-1, 3); m = s.M[-1]; fl = np.linalg.det(m[:3, :3]) < 0; c = np.asarray(c, float)
        assert uv is None or len(uv) == len(P), ('uvの数', len(uv), len(P))
        if N is None: P = P[F].reshape(-1, 3); c = c[F].reshape(-1, 3) if c.ndim == 2 else c; uv = np.asarray(uv, float)[F].reshape(len(F) * 3, -1) if uv is not None else None; F = np.arange(len(P)).reshape(-1, 3); a, b, d = P[::3], P[1::3], P[2::3]; N = np.repeat(unit(np.cross(b - a, d - a)), 3, 0)
        if s.stat is not None:
            fr = sys._getframe(1)
            while fr.f_back and not os.path.basename(fr.f_code.co_filename).startswith(('cars_', 'boats')): fr = fr.f_back
            k = f'{fr.f_code.co_name}:{fr.f_lineno}'; s.stat[k] = s.stat.get(k, 0) + len(F)
        P = s.X(P); N = unit(np.asarray(N, float) @ np.linalg.inv(m[:3, :3])); fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); bad = np.einsum('ij,ij->i', fn, N[F].sum(1)) < 0; F = np.where(bad[:, None], F[:, ::-1], F); c = np.broadcast_to(c, (len(P), 3)).copy(); s.cur.g.append([P, F, N, c, mat, sw, None if uv is None else np.asarray(uv, float)])
    def grid(s, G, close_u=False, close_v=False, flip=False, smooth=True, N=None, uvg=None, **k):
        """点格子 [v][u] を面にする"""
        G = np.asarray(G, float); nv, nu = G.shape[:2]; i = np.arange(nv * nu).reshape(nv, nu); a = i if not close_u else np.hstack([i, i[:, :1]]); a = a if not close_v else np.vstack([a, a[:1]]); q = np.stack([a[:-1, :-1], a[:-1, 1:], a[1:, 1:], a[1:, :-1]], -1).reshape(-1, 4); F = np.vstack([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); F = F[:, ::-1] if flip else F; P = G.reshape(-1, 3); a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]; ar = np.linalg.norm(np.cross(b - a, c - a), axis=1); F = F[ar > 1e-10]
        s.add(P, F, N=(vnorm(P, F) if N is None else N) if smooth else None, uv=None if uvg is None else np.asarray(uvg).reshape(-1, 2), **k)
    # -- 立体
    def rbox(s, cx, cy, cz, w, h, d, r=.008, rot=None, skip='', top=None, **k):
        """角丸の箱。法線は面に寄せて丸みに見せる。top=(sx,sz) 上面の縮み"""
        H = V(w, h, d) / 2; r = min(r, *(H * .98)); I = H - r; P, N, F = [], [], []; sk = {skip[i:i + 2] for i in range(0, len(skip), 2)}
        id = {}
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    for a in range(3): q = V(sx, sy, sz) * I; q[a] += (sx, sy, sz)[a] * r; n = np.zeros(3); n[a] = (sx, sy, sz)[a]; id[sx, sy, sz, a] = len(P); P.append(q); N.append(n)
        def face(ids, out):
            p = [P[i] for i in ids]; n = np.cross(p[1] - p[0], p[2] - p[0]); ids = ids if n @ out > 0 else ids[::-1]; [F.append((ids[0], ids[i], ids[i + 1])) for i in range(1, len(ids) - 1)]
        for a in range(3):
            b, c = (a + 1) % 3, (a + 2) % 3
            for sg in (-1, 1):
                if ('+' if sg > 0 else '-') + 'xyz'[a] in sk: continue
                q = []
                for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1)): t = [0, 0, 0]; t[a] = sg; t[b] = u; t[c] = v; q.append(id[(*t, a)])
                o = np.zeros(3); o[a] = sg; face(q, o)
        for a in range(3):   # a方向の稜
            b, c = (a + 1) % 3, (a + 2) % 3
            for u in (-1, 1):
                for v in (-1, 1):
                    if ('+' if u > 0 else '-') + 'xyz'[b] in sk and ('+' if v > 0 else '-') + 'xyz'[c] in sk: continue
                    t = lambda e: tuple({a: e, b: u, c: v}[i] for i in range(3)); o = np.zeros(3); o[b] = u; o[c] = v; face([id[(*t(-1), b)], id[(*t(1), b)], id[(*t(1), c)], id[(*t(-1), c)]], o)
        for t in [(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]: face([id[(*t, 0)], id[(*t, 1)], id[(*t, 2)]], V(t))
        P = np.array(P)
        if top: k_ = P[:, 1] / (2 * H[1]) + .5; P[:, 0] *= 1 + (top[0] - 1) * k_; P[:, 2] *= 1 + (top[1] - 1) * k_
        with s.at(cx, cy, cz, rot): s.add(P, F, N=np.array(N), **k)
    def bx(s, x0, x1, y0, y1, z0, z1, **k): s.rbox((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, **k)
    def plate(s, a, b, c_, d, cell=None, sub=(0, 0, 1, 1), **k):
        """四角い板1枚 a左下 b右下 c右上 d左上。cell=アトラスの絵"""
        uv = None
        if cell: uv = [AT.uv(cell, u, v) for u, v in ((sub[0], sub[1]), (sub[2], sub[1]), (sub[2], sub[3]), (sub[0], sub[3]))]
        s.add([a, b, c_, d], [(0, 1, 2), (0, 2, 3)], uv=uv, **k)
    def poly(s, pts, y, th, ax=1, r=.003, **k):
        """厚みのある平板(2D輪郭の押し出し+面取り)。ax: 押し出し軸"""
        P = np.asarray(pts, float); ar = np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]); P = P if ar > 0 else P[::-1]; n = len(P); d = unit(np.roll(P, -1, 0) - P); nn = np.stack([d[:, 1], -d[:, 0]], 1); vn = unit(nn + np.roll(nn, 1, 0)); In = P - vn * r
        mp = {0: lambda p, h: np.stack([np.full(len(p), h), p[:, 1], p[:, 0]], 1), 1: lambda p, h: np.stack([p[:, 0], np.full(len(p), h), p[:, 1]], 1), 2: lambda p, h: np.stack([p[:, 0], p[:, 1], np.full(len(p), h)], 1)}[ax]; T = tess(P); e = np.zeros(3); e[ax] = 1; fl = ax != 2
        for h, sg in ((y, -1), (y + th, 1)): F = T if (sg > 0) != fl else T[:, ::-1]; s.add(mp(In, h), F, N=np.tile(e * sg, (n, 1)), **k)
        R = [mp(In, y), mp(P, y + r), mp(P, y + th - r), mp(In, y + th)]; N3 = mp(vn, 0); N3[:, ax] = 0; Ns = [np.tile(-e, (n, 1)), N3, N3, np.tile(e, (n, 1))]; s.grid(R, close_u=True, flip=fl, N=np.vstack(Ns), **k)
    def tube(s, path, r, n=8, caps=True, closed=False, sq=1., smooth_path=0, **k):
        P = np.asarray(path, float); R = np.asarray(r, float)
        if smooth_path: m = len(P); R = np.interp(np.linspace(0, 1, smooth_path), np.linspace(0, 1, m), np.broadcast_to(R, (m,))); P = bez(P, smooth_path)
        m = len(P); R = np.broadcast_to(R, (m,)); G, Nn = [], []; up = None
        for i in range(m):
            t = unit(P[(i + 1) % m] - P[i - 1]) if closed else unit(P[min(i + 1, m - 1)] - P[max(i - 1, 0)])
            if up is None: up = V(0, 1, 0) if abs(t[1]) < .9 else V(0, 0, 1)
            a = unit(np.cross(up, t)); b = np.cross(t, a); up = b; q = np.arange(n) * 2 * PI / n + PI / n; d = a * np.cos(q)[:, None] + b * (np.sin(q) * sq)[:, None]; G.append(P[i] + d * R[i]); Nn.append(unit(a * np.cos(q)[:, None] + b * (np.sin(q) / sq)[:, None]))
        s.grid(G, close_u=True, close_v=closed, N=np.vstack(Nn), **k)
        if caps and not closed:
            for i, sg in ((0, -1), (m - 1, 1)):
                if R[i] > .0015: g = np.array(G[i]); T = tess_fan(n); s.add(g, T if sg > 0 else T[:, ::-1], **k)
    def lathe(s, pr, x=0, y=0, z=0, n=16, ax='y', hard=(), a0=0, arc=2 * PI, uvf=None, flip=False, **k):
        """回転体 pr=[(半径,高さ)…]。hard=折り目にする番号"""
        pr = [tuple(p) for p in pr]; segs = []; cur = [0]
        for i in range(1, len(pr)):
            cur.append(i)
            if hard == 'all' or i in hard: segs.append(cur); cur = [i]
        if len(cur) > 1: segs.append(cur)
        full = abs(arc - 2 * PI) < 1e-6; q = a0 + np.arange(n if full else n + 1) * arc / n; C, S = np.cos(q), np.sin(q)
        def P(r, h): return {'y': np.stack([x + r * S, np.full(len(q), y + h), z + r * C], 1), 'x': np.stack([np.full(len(q), x + h), y + r * C, z + r * S], 1), 'z': np.stack([x + r * C, y + r * S, np.full(len(q), z + h)], 1)}[ax]
        for sg in segs:
            p = np.array([pr[i] for i in sg], float); d = unit(np.diff(p, axis=0)); nn = np.stack([d[:, 1], -d[:, 0]], 1); vn = unit(np.vstack([nn[:1], nn[:-1] + nn[1:], nn[-1:]])); G = [P(r, h) for r, h in p]; o = P(0, 0); N = np.vstack([unit(P(a, b) - o * 1.0) if False else (P(a, b) - o) for a, b in vn]); fl = {'y': False, 'x': False, 'z': False}[ax]
            s.grid(G, close_u=full, flip=flip, N=-N if flip else N, uvg=None if uvf is None else [[uvf(i, j / n) for j in range(len(q))] for i in sg], **k)
    def ball(s, x, y, z, r, n=10, m=6, sc=(1, 1, 1), rot=None, **k):
        with s.at(x, y, z, rot, sc): s.lathe([(r * math.sin(PI * i / m), -r * math.cos(PI * i / m)) for i in range(m + 1)], n=n, **k)
    def sweep(s, path, sect, close=True, up=(0, 1, 0), smooth_path=0, caps=False, scale=None, hard=False, **k):
        """断面 sect=[(a,b)…] を道に沿って掃く。a=横(up×進行), b=up側"""
        P = np.asarray(path, float); P = bez(P, smooth_path) if smooth_path else P; m = len(P); S = np.asarray(sect, float); G = []; sc = np.ones(m) if scale is None else np.interp(np.linspace(0, 1, m), np.linspace(0, 1, len(scale)), scale)
        for i in range(m): t = unit(P[min(i + 1, m - 1)] - P[max(i - 1, 0)]); a = unit(np.cross(up, t)); b = np.cross(t, a); G.append(P[i] + (a * S[:, :1] + b * S[:, 1:]) * sc[i])
        s.grid(G, close_u=close, smooth=not hard, **k)
        if caps: T = tess(S); s.add(G[-1], T, **k); s.add(G[0], T[:, ::-1], **k)
    # -- 衝突・空ノード
    def COL(s, x0, x1, y0, y1, z0, z1, ry=0): s.cols.append([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, abs(x1 - x0) / 2, abs(y1 - y0) / 2, abs(z1 - z0) / 2, ry])
    def EMP(s, name, x, y, z, ry=0, **ex): s.empties.append((name, V(x, y, z), ry, ex))
class _C:
    def __init__(s, st, m): s.st = st; s.m = m
    def __enter__(s): s.st.append(s.m)
    def __exit__(s, *a): s.st.pop()
class _P:
    def __init__(s, m, p): s.m = m; s.p = p
    def __enter__(s): s.o = s.m.cur; s.m.cur = s.p; return s.p
    def __exit__(s, *a): s.m.cur = s.o
def vnorm(P, F):
    """位置が同じ点は法線も共有(閉じた格子の継ぎ目対策)。角度重み"""
    a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]; n = np.cross(b - a, c - a); _, inv = np.unique(np.round(P, 5), axis=0, return_inverse=True); inv = inv.ravel(); N = np.zeros((inv.max() + 1, 3))
    for i in range(3): np.add.at(N, inv[F[:, i]], n)
    return unit(N[inv])
def _gridf(nv, nu, cu):
    i = np.arange(nv * nu).reshape(nv, nu); a = np.hstack([i, i[:, :1]]) if cu else i; q = np.stack([a[:-1, :-1], a[:-1, 1:], a[1:, 1:], a[1:, :-1]], -1).reshape(-1, 4); return np.vstack([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
def tess_fan(n): return np.array([(0, i, i + 1) for i in range(1, n - 1)])
def tess(P):
    """2D多角形の三角形分割(耳切り)。反時計回り前提"""
    P = np.asarray(P, float); n = len(P); idx = list(range(n)); out = []; g = 0
    ar = np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]); idx = idx if ar > 0 else idx[::-1]
    cr = lambda a, b, c: (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0])
    while len(idx) > 3 and g < 9999:
        g += 1; best = None; m = len(idx)
        for i in range(m):
            a, b, c = idx[i - 1], idx[i], idx[(i + 1) % m]; k = cr(a, b, c)
            if k <= 1e-12: continue
            if any(cr(a, b, q) >= -1e-12 and cr(b, c, q) >= -1e-12 and cr(c, a, q) >= -1e-12 for q in idx if q not in (a, b, c)): continue
            e = [np.linalg.norm(P[a] - P[b]), np.linalg.norm(P[b] - P[c]), np.linalg.norm(P[c] - P[a])]; q = k / max(e) ** 2
            if best is None or q > best[0]: best = (q, i, (a, b, c))
        if best is None: idx.pop(0); continue
        out.append(best[2]); idx.pop(best[1])
    out.append(tuple(idx)); o = np.array(out); return o if ar > 0 else o[:, ::-1]

# ================= 車体(陰関数の殻)を板金にする =================
def _mir(m, mirror, fn):
    fn(1)
    if mirror:
        with m.at(sc=(-1, 1, 1)): fn(-1)
def ring_frame(T, L, P, F):
    """境界ループの各点の (位置, 面法線, 面内の内向き)"""
    i = np.array(L); p = P[i]; n = T.grad(p); a = np.roll(p, 1, 0) - p; b = np.roll(p, -1, 0) - p; t = unit(unit(b) - unit(a)); return p, n, unit(np.cross(n, t))
def panel(m, T, names, mat='M_paint', c=WHITE, gap=.0045, bev=.0026, depth=.014, off=0., only=None, fl=True, flc=None, bright=1, sides=(1, -1), sw='plastic', skip_center=True):
    """名札 names の面を、縁を折り返した1枚の板として登録。off=面からの浮き(+)沈み(-)"""
    P, F = T.sub(names)
    if not len(F): print('  no faces', m.id, names); return
    N = T.grad(P); LS = [q for q in loops(F) if T.sublock[q[0]].mean() > .8]; Pn = P.copy(); st = []
    for L, closed in LS:
        p, n, w = ring_frame(T, L, P, F); L = np.array(L); mid = (np.abs(p[:, 0]) < 1e-4) if T.mirror and skip_center else np.zeros(len(L), bool)
        if mid.any(): w[mid, 0] = 0; w = unit(w)
        # 角が鋭い所の伸び
        a = unit(np.roll(p, 1, 0) - p); b = unit(np.roll(p, -1, 0) - p); co = np.clip(np.einsum('ij,ij->i', a, b), -1, 1); k = 1 / np.maximum(np.sqrt((1 - co) / 2), .45)
        Pn[L] = p + w * ((gap / 2 + bev) * k)[:, None]
        if mid.any(): Pn[L[mid], 0] = 0
        if fl: st.append((p + w * ((gap / 2) * k)[:, None], n, w, mid, closed, L))
    def go(sg):
        if sg not in sides: return
        if callable(c):     # 塗り分け: 面の中心で色を決め、色ごとに分けて登録
            cf = c((Pn + N * off)[F].mean(1)); u, iv = np.unique(cf, axis=0, return_inverse=True); iv = iv.ravel()
            for t in range(len(u)): vs, fi = np.unique(F[iv == t], return_inverse=True); m.add((Pn + N * off)[vs], fi.reshape(-1, 3), mat, u[t], N=N[vs], sw=sw)
        else: m.add(Pn + N * off, F, mat, c, N=N, sw=sw)
        for q, n, w, mid, closed, L in st:
            k = len(q); R = np.stack([Pn[L] + n * off, q + n * (off - bev), q + n * (off - depth)]); Nr = np.stack([n, -w, -w]); i = np.arange(k); j = (i + 1) % k; ok = ~(mid[i] & mid[j]) & (closed | (j > i)); i, j = i[ok], j[ok]; Q = []
            if not len(i): continue
            for r in (0, 1): a, b = r * k, (r + 1) * k; Q += [np.stack([a + i, b + i, b + j], 1), np.stack([a + i, b + j, a + j], 1)]
            f = np.vstack(Q); pp = R.reshape(-1, 3); t = f[0]; fnn = np.cross(pp[f[:, 1]] - pp[f[:, 0]], pp[f[:, 2]] - pp[f[:, 0]]); 
            if np.sum(fnn * Nr.reshape(-1, 3)[f[:, 0]]) < 0: f = f[:, ::-1]
            m.add(pp, f, mat, (np.tile(c(q), (3, 1)) if callable(c) else c) if flc is None else flc, N=Nr.reshape(-1, 3), sw=sw)
    _mir(m, T.mirror, go)
def glass(m, T, name, off=-.005, mat='M_carglass', c=WHITE, seal=.013, sealc=(.028, .028, .03), sides=(1, -1), seal_h=.0035, sealsw='rubber'):
    """窓ガラス+ゴムモール"""
    P, F = T.sub(name)
    if not len(F): print('  no glass', m.id, name); return
    N = T.grad(P)
    nl = [len(q[0]) for q in loops(F)]; print('  窓', m.id, name, '縁の数', len(nl), nl) if len(nl) > (2 if T.mirror and (np.abs(P[:, 0]) < 1e-4).any() else 1) else None
    def go(sg):
        if sg not in sides: return
        m.add(P + N * off, F, mat, c, N=N)
        if not seal: return
        for L, closed in [q for q in loops(F) if T.sublock[q[0]].mean() > .8]:
            p, n, w = ring_frame(T, L, P, F); mid = np.abs(p[:, 0]) < 1e-4 if T.mirror else np.zeros(len(p), bool); w[mid, 0] = 0; w = unit(w); S = [(-.35, .0, (-.8, .6)), (-.22, 1., (0, 1)), (.55, 1., (0, 1)), (1., -.6, (.8, .6)), (1.05, -2.6, (1, 0))]
            G = np.stack([p + w * seal * a + n * seal_h * h for a, h, _ in S]); Nn = np.stack([unit(w * q[0] + n * q[1]) for _, _, q in S]); k = len(p); i = np.arange(k); j = (i + 1) % k; ok = ~(mid[i] & mid[j]) & (closed | (j > i)); i, j = i[ok], j[ok]; f = []
            for r in range(len(S) - 1): a, b = r * k, (r + 1) * k; f += [np.stack([a + i, b + i, b + j], 1), np.stack([a + i, b + j, a + j], 1)]
            f = np.vstack(f); pp = G.reshape(-1, 3); nn = Nn.reshape(-1, 3); q = np.cross(pp[f[:, 1]] - pp[f[:, 0]], pp[f[:, 2]] - pp[f[:, 0]])
            if np.sum(q * nn[f[:, 0]]) < 0: f = f[:, ::-1]
            m.add(pp, f, 'M_plastic', sealc, N=nn, sw=sealsw)
    _mir(m, T.mirror, go)
def liner(m, T0, cuts, off=.02, tris=900, col=(.42, .42, .40), out=(.02, .02, .022), sills=None):
    """内張り: 車体の内側にもう1枚。外から継ぎ目を覗くと黒、中から見ると内装色。cuts=[(名,多角形,軸,where)]"""
    f = T0.f; P, F = T0.V.copy(), T0.F.copy()
    if len(F) > tris: P, F = decimate(P, F, tris)
    if T0.mirror: P[np.abs(P[:, 0]) < .004, 0] = 0
    T = Tri(P, F, f, T0.mirror)
    for nm, pl, ax, wh in cuts: T.region('_hole', pl, ax, wh)
    keep = [n for n in T.names if n != '_hole']; P, F = T.sub(keep); N = T.grad(P); Q = P - N * off
    for _ in range(10):     # へこんだ折れ目で外板の外へ出ないよう、三角形の中ほどまで内側に入るまで沈める
        A3 = Q[F]; push = np.zeros(len(Q))
        for w in ((1 / 3,) * 3, (.5, .5, 0), (0, .5, .5), (.5, 0, .5)):
            v = f(A3[:, 0] * w[0] + A3[:, 1] * w[1] + A3[:, 2] * w[2]) + off * .5; b = v > 0
            if b.any(): [np.maximum.at(push, F[b, k], v[b] * .7 + .001) for k in range(3)]
        if not push.any(): break
        Q -= N * push[:, None]
    if T.mirror: Q[np.abs(P[:, 0]) < 1e-5, 0] = 0
    F2 = mopt([(Q, N, F, .0016, .004), (Q, N, F, .006, .0005)]); W3 = ((1 / 3,) * 3, (.5, .5, 0), (0, .5, .5), (.5, 0, .5))
    for i in (0, 1):     # 外板から飛び出す面・窓を横切る面は捨てる
        A3 = Q[F2[i]]; bad = np.zeros(len(A3), bool)
        for w in W3:
            q = A3[:, 0] * w[0] + A3[:, 1] * w[1] + A3[:, 2] * w[2]; bad |= f(q) > -.004
            for nm, pl, ax, wh in cuts: k = {0: (2, 1), 1: (0, 2), 2: (0, 1)}[ax]; g = T.grad(q); bad |= (psdf(np.asarray(pl, float))(q[:, k[0]], q[:, k[1]]) < -.006) & wh(q, g)
        F2[i] = F2[i][~bad]
    def go(sg): m.add(Q, F2[0][:, ::-1], 'M_plastic', col, N=-N, sw='plastic'); m.add(Q + N * .002, F2[1], 'M_plastic', out, N=N, sw='rubber')
    _mir(m, T.mirror, go)
class Surf:
    """投影(デカール・部品の据え付け)用"""
    def __init__(s, f, wells=()): s.f = f; s.wells = list(wells)   # wells=[(z,y,r)] 車輪の穴(デカールを貼らない)
    def hit(s, p, d, L=6., st=.02):
        """点 p から方向 d へ進めて最初の表面"""
        p, d = V(p), unit(V(d)); t = np.arange(0, L, st); v = s.f(p + t[:, None] * d); i = np.nonzero((v[:-1] > 0) & (v[1:] <= 0))[0]
        if not len(i): return None, None
        a, b = t[i[0]], t[i[0] + 1]
        for _ in range(18):
            c = (a + b) / 2
            if s.f((p + c * d)[None])[0] > 0: a = c
            else: b = c
        q = p + a * d; return q, unit(np.array([s.f((q + e)[None])[0] - s.f((q - e)[None])[0] for e in np.eye(3) * 6e-4]))
    def hits(s, P, d, L=1.6, st=.012):
        """hit をまとめて: P=(n,3) → 当たったか, 位置, 法線"""
        P = np.asarray(P, float); d = unit(V(d)); n = len(P); t = np.arange(0, L, st); v = s.f((P[:, None] + t[None, :, None] * d).reshape(-1, 3)).reshape(n, -1); c = (v[:, :-1] > 0) & (v[:, 1:] <= 0); ok = c.any(1); i = np.argmax(c, 1); a = t[i]; b = t[np.minimum(i + 1, len(t) - 1)]
        for _ in range(16): m = (a + b) / 2; g = s.f(P + m[:, None] * d) > 0; a = np.where(g, m, a); b = np.where(g, b, m)
        Q = P + a[:, None] * d; return ok, Q, unit(np.stack([s.f(Q + e) - s.f(Q - e) for e in np.eye(3) * 6e-4], 1))
    def side(s, z, y, sg=1): return s.hit((sg * 3, y, z), (-sg, 0, 0))
    def front(s, x, y): return s.hit((x, y, 9), (0, 0, -1), 18)
    def back(s, x, y): return s.hit((x, y, -9), (0, 0, 1), 18)
    def topd(s, x, z): return s.hit((x, 4, z), (0, -1, 0))
def frame(n, up=(0, 1, 0)):
    """面法線を +Z、上を +Y にした回転"""
    n = unit(V(n)); u = unit(np.cross(up, n)); return np.stack([u, np.cross(n, u), n], 1)
def decal(m, S, cell, a, b, c, d, dirn, nx=6, ny=4, off=.0025, mat='M_detail', col=WHITE, flip=False, sub=(0, 0, 1, 1), fade=(0, 0, 0, 0), op=1.):
    """車体へ絵を貼る。a左下 b右下 c右上 d左上(外から見て)。dirn=投影の進む向き。fade=(左,下,右,上)の縁をぼかす幅(0..1)。車輪の穴にかかる所は縁に沿わせる"""
    a, b, c, d = map(V, (a, b, c, d)); dirn = unit(V(dirn)); eu, ev = b - a, d - a
    at = lambda u, v: (a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v
    vv, uu = np.meshgrid(np.arange(ny + 1) / ny, np.arange(nx + 1) / nx, indexing='ij'); u, v = uu.ravel().copy(), vv.ravel().copy(); AT_ = lambda u, v: np.array([at(x, y) for x, y in zip(u, v)]); bk, LL = (1.7, 2.3) if abs(dirn[0]) > .5 else (4., 4.9) if abs(dirn[2]) > .5 else (1., 1.6); ok, h, n = S.hits(AT_(u, v) - dirn * bk, dirn, LL); ins = np.zeros(len(u), bool)
    if abs(dirn[0]) > .5:
        for z, y, r in S.wells:
            q = np.stack([h[:, 2] - z, h[:, 1] - y], 1); L_ = np.linalg.norm(q, axis=1); k = np.nonzero(ok & (L_ < r) & ~ins)[0]
            if not len(k): continue
            ins[k] = True; q = q[k] / np.maximum(L_[k], 1e-6)[:, None] * r * 1.003; p = np.stack([h[k, 0], y + q[:, 1], z + q[:, 0]], 1) - a; u[k], v[k] = np.clip(p @ eu / (eu @ eu), 0, 1), np.clip(p @ ev / (ev @ ev), 0, 1); o2, h2, n2 = S.hits(AT_(u[k], v[k]) - dirn * bk, dirn, LL); ok[k] = o2; h[k] = h2; n[k] = n2
    sh = (ny + 1, nx + 1); P = (h + n * off).reshape(*sh, 3); N = n.reshape(*sh, 3); ok = ok.reshape(sh); ins = ins.reshape(sh); fv = lambda t, w: np.ones_like(t) if w <= 0 else np.clip(t / w, 0, 1)
    uv = np.zeros((len(u), 3)); uv[:, :2] = [AT.uv(cell, sub[0] + (sub[2] - sub[0]) * ((1 - x) if flip else x), sub[1] + (sub[3] - sub[1]) * y, alpha=mat == 'M_detail') for x, y in zip(u, v)]; uv[:, 2] = op * fv(u, fade[0]) * fv(v, fade[1]) * fv(1 - u, fade[2]) * fv(1 - v, fade[3]); uv = uv.reshape(*sh, 3)
    F = []; I = lambda j, i: j * (nx + 1) + i
    for j in range(ny):
        for i in range(nx):
            q = [(j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i)]
            if not all(ok[t] for t in q) or all(ins[t] for t in q): continue
            z = np.array([P[t] for t in q]); e = np.linalg.norm(np.roll(z, -1, 0) - z, axis=1); w = max(np.linalg.norm(b - a) / nx, np.linalg.norm(d - a) / ny)
            if e.max() > w * 2.6: continue
            F += [(I(*q[0]), I(*q[1]), I(*q[2])), (I(*q[0]), I(*q[2]), I(*q[3]))]
    if not F: print('  decal miss', m.id, cell); return
    k, F = np.unique(np.array(F), return_inverse=True); m.add(P.reshape(-1, 3)[k], F.reshape(-1, 3), mat, col, N=N.reshape(-1, 3)[k], uv=uv.reshape(-1, 3)[k])

# ================= 書き出し =================
TILED = ('M_paint', 'M_enamel', 'M_coat')
MATS = {   # base/orm/normal は out/ の絵。name→glTF material
    'M_paint': dict(tile=1, rough=.55, coat=(1., .10), nscale=.35), 'M_enamel': dict(tile=1, rough=.6, coat=(.4, .15), nscale=.35),
    'M_plastic': dict(atlas=1), 'M_tire': dict(atlas=1), 'M_lamp': dict(atlas=1, rough=.35, ior=1.7), 'M_detail': dict(decal=1, rough=.85),
    'M_carglass': dict(color=(.018, .026, .026), rough=.13, opacity=.42, ior=2.1), 'M_glass': dict(color=(.75, .8, .82), rough=.13, opacity=.20, ior=1.9), 'M_coat': dict(fur=1, rough=.62)}
def uv_tile(P, a, per=1.6):
    u = np.where(a == 0, P[:, 2], P[:, 0]); v = np.where(a == 1, P[:, 2], P[:, 1]); return np.stack([u, v], 1) / per
def uv_sw(P, a, F, sw, rng):
    """模様の枠に収まるよう、つながった塊ごとに平面投影"""
    P = P - P.mean(0); u = np.where(a == 0, P[:, 2], P[:, 0]); v = np.where(a == 1, P[:, 2], P[:, 1]); U = np.stack([u, v], 1); sc = AT.SW[sw]; lo = U.min(0); sz = U.max(0) - lo; k = 1 / np.maximum(sz.max(), sc); o = rng.random(2) * np.maximum(0, 1 - sz * k) if sz.max() < sc else np.zeros(2); U = (U - lo) * k + o
    x0, y0, w, h = AT.cell(sw); return np.stack([(x0 + 3 + U[:, 0] * (w - 6)) / AT.W, 1 - (y0 + 3 + (1 - U[:, 1]) * (h - 6)) / AT.H], 1)
def bake_ao(m):
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    vs, fs = [], []; k = 0
    for p in m.parts:
        if not p.ao: continue
        for P, F, N, c, mat, sw, uv in p.g:
            if mat in ('M_carglass', 'M_glass', 'M_detail'): continue
            vs += P.tolist(); fs += (F + k).tolist(); k += len(P)
    vs += [*[(a, getattr(m, 'ground', -.002), b) for a, b in ((-60, 60), (60, 60), (60, -60), (-60, -60))]]; fs += [(k, k + 1, k + 2), (k, k + 2, k + 3)]; T = BVHTree.FromPolygons(vs, fs); R = []; nr = 24; cache = {}
    for i in range(nr): z = math.sqrt(1 - (i + .5) / nr); q = i * 2.399963; r = math.sqrt(1 - z * z); R.append((r * math.cos(q), r * math.sin(q), z))
    D = m.aodist
    def ao(p, n, lift=.006):
        key = (round(p[0], 3), round(p[1], 3), round(p[2], 3), round(n[0], 1), round(n[1], 1), round(n[2], 1), lift); 
        if key in cache: return cache[key]
        n = Vector(n); a = n.orthogonal().normalized(); b = n.cross(a); o = Vector(p) + n * lift; s = 0
        for x, y, z in R:
            h = T.ray_cast(o, a * x + b * y + n * z, D)
            if h[0] is not None: s += 1 - h[3] / D * .85
        cache[key] = v = 1 - s / nr; return v
    for p in m.parts:
        if not p.ao: continue
        for g in p.g:
            if g[4] in ('M_carglass', 'M_glass'): continue
            if g[4] == 'M_lamp': continue
            pt = g[4] in ('M_paint', 'M_enamel', 'M_detail'); f = np.array([ao(P, N, .022 if pt else getattr(m, 'aolift', .006)) for P, N in zip(g[0].tolist(), g[2].tolist())])
            if pt and len(g[1]):     # 面に沿ってならす(三角形の大きさに引きずられた影のとげを消す)
                E = np.vstack([g[1][:, [0, 1]], g[1][:, [1, 2]], g[1][:, [2, 0]]]); E = np.vstack([E, E[:, ::-1]]); w = np.bincount(E[:, 0], minlength=len(f)) + 1e-9
                for _ in range(3): f = f * .4 + .6 * np.where(w > .5, np.bincount(E[:, 0], f[E[:, 1]], minlength=len(f)) / w, f)
            g[3] = np.concatenate([g[3], f[:, None]], 1)
def face_axis(P, F, N, C):
    """投影軸を面ごとに決め、軸が変わる境で頂点を分ける(UVのつぶれ=黒い点を防ぐ)"""
    fn = np.abs(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])); n = np.abs(N[F].sum(1)); a0 = np.argmax(n, 1); ax = np.where(np.take_along_axis(fn, a0[:, None], 1)[:, 0] > .4 * np.linalg.norm(fn, axis=1), a0, np.argmax(fn, 1)); K = F * 3 + ax[:, None]; u, inv = np.unique(K, return_inverse=True); return P[u // 3], inv.reshape(-1, 3), N[u // 3], C[u // 3], u % 3
def finish(m, p):
    """部品→材質ごとの配列"""
    rng = np.random.default_rng(5 + len(m.id)); by = {}
    for g in p.g:
        P, F, N, c, mat, sw, uv = g
        if not len(F): continue
        if mat == 'M_tire': mat = 'M_plastic'     # 同じ絵なので1つの描画にまとめる
        a = np.ones(len(P)) if c.shape[1] == 3 else m.aomin + (1 - m.aomin) * c[:, 3] ** 1.1; C = srgb(c[:, :3]) * a[:, None]
        if uv is None and mat not in ('M_carglass', 'M_glass'): P, F, N, C, ax_ = face_axis(P, F, N, C)
        if uv is None: uv = uv_tile(P, ax_) if mat in ('M_paint', 'M_enamel', 'M_coat') else np.zeros((len(P), 2)) if mat in ('M_carglass', 'M_glass') else uv_sw(P, ax_, F, sw, rng)
        al = uv[:, 2] if uv.shape[1] == 3 else np.ones(len(P)); uv = np.column_stack([uv[:, :2], al])
        b = by.setdefault(mat, [[], [], [], [], [], 0]); b[0].append(P - p.pivot); b[1].append(N); b[2].append(C); b[3].append(uv); b[4].append(F + b[5]); b[5] += len(P)
    out = {}
    for k, b in by.items():
        A = np.hstack([np.vstack(b[0]), np.vstack(b[1]), np.vstack(b[2]), np.vstack(b[3])]); F = np.vstack(b[4]); Q = np.round(A * [1e4] * 1 if False else A * np.r_[np.full(3, 2e4), np.full(3, 200), np.full(3, 255), np.full(2, 8192), 255]).astype(np.int64); _, i, inv = np.unique(Q, axis=0, return_index=True, return_inverse=True); A[:, :3] = np.round(A[:, :3], 5); F = inv.ravel()[F]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; out[k] = (A[i], F)
    return out
class Glb:
    def __init__(s): s.b = bytearray(); s.j = dict(asset=dict(version='2.0', generator='basou carkit'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[], materials=[]); s.mi = {}
    def view(s, d, tgt=None):
        while len(s.b) % 4: s.b.append(0)
        v = dict(buffer=0, byteOffset=len(s.b), byteLength=len(d)); s.b += d
        if tgt: v['target'] = tgt
        s.j['bufferViews'].append(v); return len(s.j['bufferViews']) - 1
    def acc(s, A, ct, ty, tgt, mm=False):
        a = dict(bufferView=s.view(A.tobytes(), tgt), componentType=ct, count=len(A), type=ty)
        if mm: a['min'] = [float(x) for x in A.min(0)]; a['max'] = [float(x) for x in A.max(0)]
        s.j['accessors'].append(a); return len(s.j['accessors']) - 1
    def mat(s, n):
        """材質は名前だけ。絵と塗りの設定(MATS)は carpack.mjs が付ける"""
        if n not in s.mi: s.j['materials'].append(dict(name=n)); s.mi[n] = len(s.j['materials']) - 1
        return s.mi[n]
    def mesh(s, d):
        pr = []
        for k in sorted(d):
            A, F = d[k]
            if not len(F): continue
            C = np.hstack([A[:, 6:9], A[:, 11:12]]); C = np.round(np.clip(C, 0, 1) * 65535).astype(np.uint16); uv = A[:, 9:11].copy(); uv[:, 1] = 1 - uv[:, 1]
            if k in TILED: uv -= np.floor(uv.min(0)); uv /= 16
            at = dict(POSITION=s.acc(A[:, :3].astype(np.float32), 5126, 'VEC3', 34962, True), NORMAL=s.acc(A[:, 3:6].astype(np.float32), 5126, 'VEC3', 34962), COLOR_0=s.acc(C, 5123, 'VEC4', 34962)); s.j['accessors'][at['COLOR_0']]['normalized'] = True
            if k not in ('M_carglass', 'M_glass'): at['TEXCOORD_0'] = s.acc(uv.astype(np.float32), 5126, 'VEC2', 34962)
            pr.append(dict(attributes=at, indices=s.acc(F.astype(np.uint32).ravel()[:, None], 5125, 'SCALAR', 34963), material=s.mat(k)))
        if not pr: return None
        s.j['meshes'].append(dict(primitives=pr)); return len(s.j['meshes']) - 1
    def node(s, name, parent=None, mesh=None, t=None, ry=0, ex=None, sc=None):
        n = dict(name=name); 
        if mesh is not None: n['mesh'] = mesh
        if t is not None and np.any(np.abs(t) > 1e-9): n['translation'] = [float(x) for x in t]
        if ry: n['rotation'] = [0, math.sin(ry / 2), 0, math.cos(ry / 2)]
        if sc is not None: n['scale'] = [float(x) for x in sc]
        if ex: n['extras'] = ex
        s.j['nodes'].append(n); i = len(s.j['nodes']) - 1
        if parent is None: s.j['scenes'][0]['nodes'].append(i)
        else: s.j['nodes'][parent].setdefault('children', []).append(i)
        return i
    def save(s, path):
        s.j['buffers'] = [dict(byteLength=len(s.b))]; J = json.dumps({k: v for k, v in s.j.items() if v or k in ('asset', 'scene')}).encode(); J += b' ' * (-len(J) % 4); B = bytes(s.b) + b'\0' * (-len(s.b) % 4)
        with open(path, 'wb') as f: f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(J) + 8 + len(B)) + struct.pack('<II', len(J), 0x4E4F534A) + J + struct.pack('<II', len(B), 0x004E4942) + B)
def emit(m, G):
    ex = {'tint': m.tintc} if m.tintc else {}; root = G.node(m.id, ex=ex); bake_ao(m); tris = ltris = 0; ids = {}; lo = np.full(3, 1e9); hi = -lo; mc = {}
    for p in m.parts:
        d = finish(m, p); me = G.mesh(d)
        if me is None and not p.extras.get('empty'): continue
        pa = ids.get(p.parent); ids[p.name] = (G.node(p.name, pa[0] if pa else root, me, p.pivot - (pa[1] if pa else 0), ex=p.extras), p.pivot)
        for k, (A, F) in d.items(): tris += len(F); mc[k] = mc.get(k, 0) + len(F); q = A[:, :3] + p.pivot; lo = np.minimum(lo, q.min(0)); hi = np.maximum(hi, q.max(0))
    if m.lod.g: d = finish(m, m.lod); G.node('LOD1', root, G.mesh(d), ex=m.lod.extras); ltris = sum(len(F) for A, F in d.values())
    if m.cols and not hasattr(G, 'cb'): P = np.array([(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], np.float32); F = np.array([(0, 1, 3), (0, 3, 2), (4, 6, 7), (4, 7, 5), (0, 4, 5), (0, 5, 1), (2, 3, 7), (2, 7, 6), (0, 2, 6), (0, 6, 4), (1, 5, 7), (1, 7, 3)], np.uint32); G.j['meshes'].append(dict(primitives=[dict(attributes=dict(POSITION=G.acc(P, 5126, 'VEC3', 34962, True)), indices=G.acc(F.ravel()[:, None], 5125, 'SCALAR', 34963))])); G.cb = len(G.j['meshes']) - 1
    for i, c in enumerate(m.cols): G.node(f'COL_{i}', root, G.cb, c[:3], c[6], {'col': 1}, c[3:6])
    for n, p, r, e in m.empties: G.node(n, root, None, p, r, e)
    if m.stat: print('  内訳', sorted(m.stat.items(), key=lambda t: -t[1])[:28], flush=True)
    r = lambda v: round(float(v), 3); print(f'{m.id:14s} tris {tris:6d} lod {ltris:5d}', {k[2:]: v for k, v in mc.items()}, flush=True)
    return dict(**ex, size=[r(v) for v in hi - lo], min=[r(v) for v in lo], max=[r(v) for v in hi], cols=len(m.cols), tris=tris, lod1=ltris, tags=m.tags, boxes=[[r(v) for v in c] for c in m.cols], nodes=[p.name for p in m.parts if p.name != 'MESH' and (p.g or p.extras.get('empty'))] + [e[0] for e in m.empties])
