"""服の仕立て。全身タイツのヘルパ形状を型紙線で切り、ゆとりを足し、体を「腕を下ろした立ち姿」まで動かしながら
布シムで垂らし、最後にスキニングの逆変換で基準姿勢へ戻す（立ち姿で一番きれいに見える）。
衿・帯・ポケット・ボタンは垂れた布の表面に沿わせて形で作る。Y上・+Z前・m。"""
import numpy as np, geo, scipy.sparse as sp
from scipy.spatial import cKDTree
from human import BI, BONES, PAR
from core import Part
from paint import ss
from prev import normals, tri

nz = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
ARM = [i for b, i in BI.items() if b.split('_')[0] in ('upperarm', 'lowerarm', 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb')]

# ---------- 骨の姿勢
class Pose:
    """局所回転 L(骨→3x3) を体 H に当てる。tau で基準姿勢からの途中も出せる"""
    def __init__(s, H, L): s.J = H.J; s.L = {b: _log(L[b]) for b in BONES}
    def mats(s, tau=1.):
        R, X = {}, {}
        for i, b in enumerate(BONES):
            r = _exp(s.L[b] * tau); p = BONES[PAR[i]] if PAR[i] >= 0 else None; R[b] = r if p is None else R[p] @ r; X[b] = s.J[b] if p is None else X[p] + R[p] @ (s.J[b] - s.J[p])
        return np.stack([R[b] for b in BONES]), np.stack([X[b] - R[b] @ s.J[b] for b in BONES])
def _log(R):
    a = np.arccos(np.clip((np.trace(R) - 1) / 2, -1, 1)); w = np.array([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]]); n = np.linalg.norm(w); return w / n * a if n > 1e-9 else np.zeros(3)
def _exp(w):
    a = np.linalg.norm(w)
    if a < 1e-9: return np.eye(3)
    v = w / a; K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K
def lbs(V, W, M): R, T = M; A = np.einsum('ni,ijk->njk', W, R); return np.einsum('njk,nk->nj', A, V) + W @ T
def unlbs(X, W, M): R, T = M; A = np.einsum('ni,ijk->njk', W, R); return np.linalg.solve(A, (X - W @ T)[..., None])[..., 0]

# ---------- 切る
def snap(f, F, A, keep=True, lim=.5):
    """場 F=0 の線へ頂点を寄せ、線をまたぐ四角形は三角に割る。A: 頂点属性の列。keep=True なら F<=0 側だけ残す"""
    F = np.asarray(F, float).copy(); e = geo.edges(f); a, b = e[:, 0], e[:, 1]; m = F[a] * F[b] < 0; a, b = a[m], b[m]; t = F[a] / (F[a] - F[b]); sw = t > .5; a, b = np.where(sw, b, a), np.where(sw, a, b); t = np.where(sw, 1 - t, t); o = np.argsort(t); done = np.zeros(len(F), bool); src, dst, tt = [], [], []
    for i in o:
        if t[i] > lim: break
        if done[a[i]] or F[a[i]] == 0 or F[b[i]] == 0 or done[b[i]]: continue
        done[a[i]] = True; src.append(a[i]); dst.append(b[i]); tt.append(t[i])
    src, dst, tt = np.array(src, int), np.array(dst, int), np.array(tt); O = [x.copy() for x in A]
    for x, y in zip(O, A): k = tt if x.ndim == 1 else tt[:, None]; x[src] = y[src] * (1 - k) + y[dst] * k
    F[src] = 0
    # 残った交差（両端とも動かせなかった辺）は近い側を0扱い
    for _ in range(4):
        m = F[e[:, 0]] * F[e[:, 1]] < -1e-15
        if not m.any(): break
        q = e[m]; j = np.where(np.abs(F[q[:, 0]]) < np.abs(F[q[:, 1]]), q[:, 0], q[:, 1]); F[j] = 0
    out, sd = [], []; g = F[f]; mx, mn = (g > 1e-12).any(1), (g < -1e-12).any(1); mix_ = mx & mn; out.append(f[~mix_]); sd.append(np.where(mx[~mix_], 1, -1))
    for q, h in zip(f[mix_], g[mix_]):
        z = [i for i in range(4) if abs(h[i]) <= 1e-12]
        if q[2] == q[3] or len(z) < 2: out.append(q[None]); sd.append([1 if h.sum() > 0 else -1]); continue
        i, j = z[0], z[1]
        if j - i != 2: out.append(q[None]); sd.append([1 if h.sum() > 0 else -1]); continue
        p1 = [q[i], q[(i + 1) % 4], q[j], q[j]]; p2 = [q[j], q[(j + 1) % 4], q[i], q[i]]; out.append(np.array([p1, p2])); sd.append([1 if h[(i + 1) % 4] > 0 else -1, 1 if h[(j + 1) % 4] > 0 else -1])
    f = np.concatenate(out); sd = np.concatenate(sd)
    if keep: f = f[sd < 0]
    return f, F, O, sd

class Suit:
    """体・関節・衝突体。cut() で布の元を切り出す"""
    def __init__(s, H, L=None):
        s.H = H; f = H.group('helper-tights'); f0, s.u, (V, W, b) = geo.compact(f, H.V, H.W, H.Pb); J = H.J; h = H.height
        s.V, s.f, s.W, s.b, s.t = V, f0, W, b, tri(f0); M, f1 = geo.subdiv(len(V), f0, True); s.f1, s.V1, s.W1, s.b1 = f1, M @ V, M @ W, M @ b; M2, f2 = geo.subdiv(len(s.V1), f1, True); s.cV, s.cW, s.cb, s.ct = M2 @ s.V1, M2 @ s.W1, M2 @ s.b1, tri(f2)
        s.N1 = normals(s.V1, tri(f1)); s.waist = J['spine_01'][1] + .02 * h; s.crotch = J['thigh_l'][1] - .055 * h; s.hip = J['thigh_l'][1]; s.h = h
        s.sa1, s.an1, s.ah1 = s.armp(s.V1, s.W1); s.sa = s.armp(V, W)[0]
        if L is None: import anims; L = anims.solve(anims.DRAPE)[2]
        s.pose = Pose(H, L); s.M = s.pose.mats(1.); s.layers = [(s.cV, s.cW, s.ct)]; s.cB = cKDTree(s.cV); s.cN = normals(s.cV, s.ct)
    def armp(s, V, W):
        """腕パラメータ(0肩 1肘 2手首, 胴=-1), 腕まわりの角(cos,sin: 0=上 ±π=下), 袖ぐり線の場(正=袖)"""
        J = s.H.J; sa = np.full(len(V), -1.); an = np.zeros((len(V), 2)); an[:, 0] = 1; aw = W[:, ARM].sum(1); fd = np.zeros(len(V))
        for sd, sg in (('l', 1), ('r', -1)):
            a, e, w = J['upperarm_' + sd], J['lowerarm_' + sd], J['hand_' + sd]; m = V[:, 0] * sg > 0; p = V[m]; l1, l2 = e - a, w - e; t1 = (p - a) @ l1 / (l1 @ l1); t2 = (p - e) @ l2 / (l2 @ l2); be = nz(nz(l1) + nz(l2)); up = (p - e) @ be > 0; q = np.where(up, 1 + np.maximum(t2, 0), np.minimum(t1, 1))
            ax = nz(w - a); dn = np.array([0, -1, 0]) - ax * -ax[1]; dn = nz(dn); fw = np.cross(ax, dn) * sg; c = p - np.where(up[:, None], e + np.outer(t2, l2), a + np.outer(t1, l1)); an[m] = nz(np.stack([-c @ dn, c @ fw], 1))
            n = np.array([sg * .95, -.31, 0]); d = (p - a) @ n - .004 * s.h; fd[m] = np.minimum(d, (aw[m] - .06) * .15); sa[m] = np.where(aw[m] > .06, q, -1)
        return sa, an, fd
    def add_layer(s, V, W, f): s.layers.append((V, W, tri(f)))
    def body(s, M):
        V, T, o = [], [], 0
        for v, w, t in s.layers: V.append(lbs(v, w, M)); T.append(t + o); o += len(v)
        s.barm = np.concatenate([w[:, ARM].sum(1) for _, w, _ in s.layers]); return np.concatenate(V), np.concatenate(T)
    def limit(s, sd): J = s.H.J; return J['upperarm_' + sd], J['lowerarm_' + sd], J['hand_' + sd]
    def cut(s, F, extra=()):
        """F(頂点の場) <= 0 を残し、extra の線でも頂点を揃える（柄合わせの縫い目用）"""
        A = [s.V1, s.W1, s.b1, s.an1]; f, F_, A, _ = snap(s.f1, F, A); f, u, A = geo.compact(f, *A)
        A = A + [np.zeros(len(A[0]))]
        for g in extra:
            fd = g(A[0], A[1], A[2]); f, z, A, _ = snap(f, fd, A, keep=False, lim=.5); A[4] = np.where(z == 0, 1., 0.); f, _, A = geo.compact(f, *A)
        V, W, b, an, cutl = A; sa, an, ah = s.armp(V, W); W = W / W.sum(1, keepdims=True); return dict(f=f, V=V, W=W, b=b, an=an, sa=sa, ah=ah, cutl=cutl, N=None)

def comp_clean(f):
    """一番大きい塊だけ残す"""
    n = f.max() + 1; nc, l = geo.components(n, f); k = l[f[:, 0]]; c = np.bincount(k); return f[c[k] > .05 * c.max()]

def side_z(S, V):
    J = S.H.J; ys = [J['foot_l'][1], J['calf_l'][1], J['thigh_l'][1], J['spine_02'][1], J['upperarm_l'][1]]; zs = [J['foot_l'][2], J['calf_l'][2] - .004, J['thigh_l'][2] - .004, J['spine_02'][2] - .002, J['upperarm_l'][2] - .004]; return np.interp(V[:, 1], ys, zs)

# ---------- 垂らす
def weld_w(V, f, W, it): W = geo.smooth(W, f, it, .5, keep_boundary=False); return W / W.sum(1, keepdims=True)

def drape(S, V0, f, W, *a, **k):
    """_drape の控えつき版。入力が同じなら前の結果を使う"""
    import hashlib, pickle, os
    h = hashlib.md5()
    for q in (V0, f, W, *a, *[v for _, v in sorted(k.items())], *[z for l in S.layers for z in l], *S.M): h.update(np.asarray(q).tobytes() if q is not None else b'-')
    d = geo.TMP + '/cloth'; os.makedirs(d, exist_ok=True); fn = f'{d}/{h.hexdigest()}.npz'; M, hf = geo.subdiv(len(V0), f)
    if os.path.exists(fn): z = np.load(fn); return z['R'], M, hf, z['X'], z['Wl']
    r = _drape(S, V0, f, W, *a, **k); np.savez(fn, R=r[0], X=r[3], Wl=r[4]); return r

def _drape(S, V0, f, W, pin=None, ptgt=None, grow=1., thick=.004, g=1.6, hold=.006, bend=.10, shear=.3, steps=(60, 70), iters=(18, 22), damp=.96, layers=True, noise=1.0, stretch=1., seed=1, fine=True, armless=False):
    """V0: 基準姿勢の型紙(粗い網)。戻り: (粗+細分割の基準姿勢位置, 細分割行列, 細分割面, 立ち姿の位置)"""
    n = len(V0); lv = [(sp.identity(n, format='csr'), f)]; M, hf = geo.subdiv(n, f)
    if fine: lv.append((M, hf))
    pin = np.zeros(n) if pin is None else np.asarray(pin, float); pt = V0 if ptgt is None else ptgt; gr = np.broadcast_to(np.asarray(grow, float), (n,)); th = np.broadcast_to(np.asarray(thick, float), (n,)); X = None; bd = np.broadcast_to(np.asarray(bend, float), (n,))
    for li, (P, ff) in enumerate(lv):
        v0, w, pn, tg, G, T_, Bn = P @ V0, P @ W, P @ pin, P @ pt, P @ gr, P @ th, P @ bd; w = w / w.sum(1, keepdims=True); N = len(v0); e1 = geo.edges(ff); dg = np.concatenate([ff[:, [0, 2]], ff[:, [1, 3]]]); dg = dg[dg[:, 0] != dg[:, 1]]; key = np.sort(dg, 1); ek = e1[:, 0].astype(np.int64) * N + e1[:, 1]; dg = dg[~np.isin(key[:, 0].astype(np.int64) * N + key[:, 1], ek)]
        A = sp.coo_matrix((np.ones(len(e1) * 2), (np.r_[e1[:, 0], e1[:, 1]], np.r_[e1[:, 1], e1[:, 0]])), (N, N)).tocsr(); B = (A @ A).tocoo(); m = (B.row < B.col) & (B.data == 1); bd_ = np.stack([B.row[m], B.col[m]], 1); bk = bd_[:, 0].astype(np.int64) * N + bd_[:, 1]; bd_ = bd_[~np.isin(bk, ek)]
        ln = lambda e: np.linalg.norm(v0[e[:, 0]] - v0[e[:, 1]], axis=1); ge = lambda e: (G[e[:, 0]] + G[e[:, 1]]) / 2; E = np.concatenate([e1, dg, bd_]); R = np.concatenate([ln(e1) * ge(e1), ln(dg) * ge(dg), ln(bd_) * ge(bd_)]); K = np.concatenate([np.full(len(e1), stretch), np.full(len(dg), shear), (Bn[bd_[:, 0]] + Bn[bd_[:, 1]]) / 2 * (1 if li == 0 else .55)])
        md = np.median(R[:len(e1)]); nb = len(e1) + len(dg); K[nb:] *= np.clip(R[nb:] / (md * 1.6), 0, 1) ** 2; K[:nb] *= np.clip(R[:nb] / (md * .5), .15, 1)   # 切断線の細かい辺は弱く（裏返って固まるのを防ぐ）
        rg = np.random.default_rng(seed + li); o = rg.permutation(len(E)); k = np.ascontiguousarray; E, R, K = k(E[o], np.int32), k(R[o], np.float32), k(K[o], np.float32); iw = np.where(pn > .98, 0, 1).astype(np.float32); th_ = k(T_, np.float32); kt = k(np.where(pn > .98, 0, np.maximum(pn, P @ np.broadcast_to(np.asarray(hold, float), (n,)))), np.float32)
        import ctypes as C; fl = C.c_float; nst = steps[li]; every = 3; taus = np.clip(np.linspace(0, 1.35, nst // every + 1), 0, 1) if li == 0 else np.ones(nst // every + 1); M0 = S.pose.mats(taus[0])
        if li == 0: x = lbs(v0, w, M0) + rg.normal(0, 4e-4 * noise, v0.shape)
        else: x = P @ X; x = x + rg.normal(0, 2e-4 * noise, x.shape)
        x = k(x, np.float32); p = x.copy(); prev = lbs(v0, w, M0); bv = None
        for i, tau in enumerate(taus):
            if bv is None or tau != tl: Mt = S.pose.mats(tau); bv, bt = S.body(Mt); bn = normals(bv, bt); bn = nz(bn[cKDTree(bv).query(bv, k=14)[1]].mean(1)) if armless > 1 else bn; ba = S.barm; ca = w[:, ARM].sum(1); cls = [(ca < .25, np.where(ba < .55)[0]), (ca > .75, np.where(ba > .30)[0]), ((ca >= .25) & (ca <= .75), np.arange(len(ba)))]; cls = [(np.ones(len(ca), bool), np.where(ba < .30)[0])] if armless else cls; cls = [(np.where(m)[0], q, cKDTree(bv[q])) for m, q in cls if m.any()]; cur = lbs(v0, w, Mt); d = (cur - prev).astype(np.float32); x += d; p += d; prev = cur; tl = tau; tgt = k(lbs(tg, w, Mt), np.float32); x[iw == 0] = tgt[iw == 0]; p[iw == 0] = tgt[iw == 0]
            d = np.zeros((N, 4)); j = np.zeros((N, 4), int)
            for m_, q_, T__ in cls: d[m_], jj = T__.query(x[m_], k=4); j[m_] = q_[jj]
            wi = 1 / (d + 2e-4) ** 2; wi /= wi.sum(1, keepdims=True); cn = nz((bn[j] * wi[..., None]).sum(1)); cp = (bv[j] * wi[..., None]).sum(1); far = d[:, 0] > .08; cp[far] -= cn[far]; cp, cn = k(cp, np.float32), k(cn, np.float32)
            geo.L.pbd(N, geo.ptr(x), geo.ptr(p), geo.ptr(iw), len(E), geo.ptr(E), geo.ptr(R), geo.ptr(K), geo.ptr(cp), geo.ptr(cn), geo.ptr(th_), geo.ptr(tgt), geo.ptr(kt), every, iters[li], fl(g), fl(damp))
        X = x.astype(float); Wl = w
    for q_ in range(4):   # 下の層への食い込みを最後に直す
        for m_, i_, T__ in cls:
            d, j = T__.query(X[m_], k=6); j = i_[j]; wi = 1 / (d + 2e-4) ** 2; wi /= wi.sum(1, keepdims=True); cn = nz((bn[j] * wi[..., None]).sum(1)); dd = ((X[m_][:, None] - bv[j]) * bn[j]).sum(2); dd = np.where(d < .03, dd, 9).min(1); X[m_] += cn * np.clip(T_[m_] * .8 - dd, 0, .02)[:, None]
        if q_ < 3: X = X + (geo.smooth(X, hf, 1, .5) - X) * .35
    X = geo.smooth(X, hf, 2, .35); pf = M @ pin
    for l in geo.loops(hf):   # 縁のほつれをならす（留めた所は動かさない）
        l = np.array(l)
        if len(l) < 24: continue
        Y = X[l].copy(); k = (.5 * (pf[l] < .3))[:, None]
        for _ in range(14 if armless else 6): Y += ((np.roll(Y, 1, 0) + np.roll(Y, -1, 0)) / 2 - Y) * k
        d = Y - X[l]; X[l] = Y; t_, j_ = cKDTree(X[l]).query(X, k=1); w_ = ss(.022, .0, t_); inn = np.ones(len(X), bool); inn[l] = False; X[inn] += (d[j_] * w_[:, None])[inn]
    return unlbs(X, Wl, S.M), M, hf, X, Wl

class Cloth:
    """垂れた布1枚。rest/posed の高密度頂点と、表面に物を付けるための検索"""
    def __init__(s, S, name, G, V0, f, W, res): s.S, s.name, s.G, s.V0, s.f, s.W = S, name, G, V0, f, W; s.R, s.M, s.hf, s.X, s.hW = res; s.t = s._tall = tri(s.hf); s.isarm = np.zeros(len(V0)); s.N = normals(s.X, s.t); s.n = len(V0); s.hb = s.M @ G['b']; s.Ns = nz(geo.smooth(s.N, s.hf, 12, .5, keep_boundary=False)); s._t = None
    def only(s, torso=True):
        """以後の proj を胴(True)/全体(None)に限る"""
        s.t = s._tall[~(np.asarray(s.M @ s.isarm)[s._tall] > .5).any(1)] if torso else s._tall; s._t = None; return s
    def flatten(s, keyf):
        """型紙に開く。uv は型紙の実寸[m]"""
        if hasattr(s, 'uv'): return
        K = keyf(s.V0, s.f); K = K if K.ndim == 2 else np.repeat(K[:, None], 4, 1); s.f2, s.src = geo.unweld(s.f, K); q, s.lab = geo.lscm(s.V0[s.src], s.f2); s.uv = geo.arap(s.V0[s.src], s.f2, q); M2, h2 = geo.subdiv(len(s.src), s.f2); R = np.random.default_rng(0).random((s.n, 3)); _, s.mp = cKDTree(s.M @ R).query(M2 @ R[s.src]); s.huv = M2 @ s.uv; s.hlab = np.rint(M2 @ s.lab).astype(int); s.ht2 = tri(h2); s._u = {}
    def uvof(s, bp, side='f'):
        """体座標 b の点 → (型紙番号, uv)"""
        bp = np.asarray(bp, float); hb = s.hb[s.mp]; m = (hb[:, 2] > .2) if side == 'f' else (hb[:, 2] < .1); m &= np.asarray(s.M @ s.isarm)[s.mp] < .3; i = np.where(m)[0]; d, j = cKDTree(hb[i][:, :2]).query(bp, k=5); L = s.hlab[i[j]]; l = np.bincount(L).argmax(); j = i[j[L == l]]; e = np.linalg.norm(hb[j][:, :2] - bp, axis=1); w = 1 / (e + .02); return l, (s.huv[j] * w[:, None]).sum(0) / w.sum()
    def lift(s, l, Q):
        """型紙上の点 → 立ち姿の表面(点, 法線, 重み, 型紙からのはみ出し)"""
        if l not in s._u: t = s.ht2[(s.hlab[s.ht2] == l).all(1)]; s._u[l] = (t, cKDTree(s.huv[t].mean(1)))
        t, T = s._u[l]; _, c = T.query(Q, k=12); Z = np.c_[s.huv, 0 * s.huv[:, 0]]; Q3 = np.c_[Q, 0 * Q[:, 0]]; best = np.full(len(Q), 1e9); B = np.zeros((len(Q), 3)); Ti = np.zeros(len(Q), int)
        for j in range(12): ti = c[:, j]; q, b = closest(Q3, Z[t[ti, 0]], Z[t[ti, 1]], Z[t[ti, 2]]); d = ((q - Q3) ** 2).sum(1); m = d < best - 1e-14; best[m] = d[m]; B[m] = b[m]; Ti[m] = ti[m]
        v = s.mp[t[Ti]]; I = lambda a: (a[v] * B[:, :, None]).sum(1); w = I(s.hW); return I(s.X), nz(I(s.N) * .5 + I(s.Ns) * .5), w / w.sum(1, keepdims=True), np.sqrt(best)
    def proj(s, P, k=10):
        """最も近い表面の点・法線（なめらか）・重み・b座標"""
        P = np.asarray(P, float); t = s.t; X = s.X
        if s._t is None: s._t = cKDTree(X[t].mean(1))
        _, c = s._t.query(P, k=k); best = np.full(len(P), 1e9); Q = np.zeros_like(P); Bc = np.zeros((len(P), 3)); T = np.zeros(len(P), int)
        for j in range(k):
            ti = c[:, j]; q, b = closest(P, X[t[ti, 0]], X[t[ti, 1]], X[t[ti, 2]]); d = ((q - P) ** 2).sum(1); m = d < best; best[m] = d[m]; Q[m] = q[m]; Bc[m] = b[m]; T[m] = ti[m]
        I = lambda a: (a[t[T]] * Bc[:, :, None]).sum(1); w = I(s.hW); return Q, nz(I(s.Ns)), w / w.sum(1, keepdims=True), I(s.hb)
    def at(s, bp, side=None):
        """体の共通座標 b[dm] → 立ち姿の表面位置"""
        bp = np.atleast_2d(np.asarray(bp, float)); m = np.ones(len(s.hb), bool) if side is None else (s.hb[:, 2] > .2 if side == 'f' else s.hb[:, 2] < .2); i0 = np.where(m)[0]
        if bp.shape[1] == 2: T = cKDTree(s.hb[i0][:, :2]); d, i = T.query(bp, k=6)
        else: T = cKDTree(s.hb[i0]); d, i = T.query(bp, k=6)
        w = 1 / (d + 1e-3) ** 2; w /= w.sum(1, keepdims=True); return (s.X[i0[i]] * w[..., None]).sum(1)
    def loops(s): return geo.loops(s.hf)
    def neckloop(s): h = s.S.h; L = [l for l in s.loops() if s.hb[l, 1].mean() > 4.2 and np.abs(s.hb[l, 0]).max() < 1.9 and abs(s.hb[l, 0].mean()) < .3]; return np.array(max(L, key=len))
def closest(p, a, b, c):
    """三角形上の最近点と重心座標（内側でなければ辺へ丸める）"""
    ab, ac, ap = b - a, c - a, p - a; d00 = (ab * ab).sum(1); d01 = (ab * ac).sum(1); d11 = (ac * ac).sum(1); d20 = (ap * ab).sum(1); d21 = (ap * ac).sum(1); de = d00 * d11 - d01 * d01 + 1e-20; v = (d11 * d20 - d01 * d21) / de; w = (d00 * d21 - d01 * d20) / de; u = 1 - v - w; B = np.stack([u, v, w], 1); inn = (B >= 0).all(1); bq = np.einsum('nk,nkj->nj', B, np.stack([a, b, c], 1)); bd = np.where(inn, ((bq - p) ** 2).sum(1), 1e9)
    for (P0, P1, i, j) in ((a, b, 0, 1), (b, c, 1, 2), (c, a, 2, 0)):
        e = P1 - P0; t = np.clip(((p - P0) * e).sum(1) / ((e * e).sum(1) + 1e-20), 0, 1); q = P0 + e * t[:, None]; d = ((q - p) ** 2).sum(1); m = ~inn & (d < bd); bd[m] = d[m]; bq[m] = q[m]; Bb = np.zeros((len(p), 3)); Bb[:, i] = 1 - t; Bb[:, j] = t; B[m] = Bb[m]
    return bq, B

# ---------- 裾の折り返し(厚み)
def lip(C, loops_, w=.012, th=.0022, cond=None):
    """縁を内側へ折り返して布の厚みを見せる。戻り: 粗い面に足す (V, f, W, 属性元の頂点)"""
    out = []
    for l in loops_:
        l = np.array(l)
        if cond is not None and not cond(l): continue
        out.append(l)
    return out

def to_part(C, name, paint, lod, density=1., key=None, attrs=None, lipw=.011, lipth=.0020, nolip=None, fab=0, wnrm=1.0, imp=None):
    """布 → Part。縁に折り返しの帯を足し、縫い目で切り分ける"""
    S, G, n = C.S, C.G, C.n; f, V = C.f, C.R[:n]; W = C.W; X0 = V; N = normals(C.R, tri(C.hf))[:n]; hN = normals(C.R, tri(C.hf)); src = np.arange(n); add_f, add_V, add_s = [], [], []; o = n; A = geo.lap(n, f); cen = A @ V
    for l in geo.loops(f):
        l = np.array(l)
        if len(l) < 6 or (nolip is not None and nolip(G, l)): continue
        t = nz(np.roll(V[l], -1, 0) - np.roll(V[l], 1, 0)); q = np.cross(N[l], t); q = nz(q); s_ = np.sign(((cen[l] - V[l]) * q).sum()); q = q * s_   # 布の内側へ向かう向き
        for _ in range(3): q = nz(np.roll(q, 1, 0) + 2 * q + np.roll(q, -1, 0))
        r1 = V[l] - N[l] * lipth - q * .0006; r2 = V[l] - N[l] * (lipth + .001) + q * lipw; m = len(l); a, b = l, np.roll(l, -1); i1 = o + np.arange(m); i2 = i1 + m; add_V += [r1, r2]; add_s += [l, l]; add_f += [np.stack([b, a, i1, np.roll(i1, -1)], 1), np.stack([np.roll(i1, -1), i1, i2, np.roll(i2, -1)], 1)]; o += 2 * m
    isl = np.zeros(o); isl[n:] = 1
    if add_f: V2 = np.concatenate([V] + add_V); s2 = np.concatenate([src] + add_s); f2 = np.concatenate([f] + add_f)
    else: V2, s2, f2 = V, src, f
    # 面の向きを元の布に合わせる
    if add_f:
        fn = lambda F: np.cross(V2[F[:, 2]] - V2[F[:, 0]], V2[F[:, 3]] - V2[F[:, 1]]); k = len(f)
        # 折り返し1段目は外向き(縁の外)、2段目は内向き=Nの逆
        j = k
        for q in add_f:
            m = fn(q); ref = -N[s2[q[:, 0]]]
            if (m * ref).sum() < 0: f2[j:j + len(q)] = q[:, ::-1]
            j += len(q)
    Mx, hf2 = geo.subdiv(len(V2), f2); hi = Mx @ V2; R_ = np.random.default_rng(3).random((len(V2), 3)); q0 = C.M @ R_[:n]; d, i = cKDTree(q0).query(Mx @ R_); m = d < 1e-9; hi[m] = C.R[i[m]]
    # 縁の中点も折り返しへ追従（1段目/2段目の辺中点は線形のままで十分）
    V0x = np.concatenate([C.V0, C.V0[s2[n:]] + (V2[n:] - V[s2[n:]])]) if add_f else C.V0
    nm = len(f)
    def uvf(f_, src_, V_, A_):
        """折り返しは表と同じ絵を裏返しに使う（縁の線で折った位置）"""
        fm = f_[:nm]; u = np.unique(fm); mp = np.full(len(src_), -1); mp[u] = np.arange(len(u)); g = mp[fm]; q, lb = geo.lscm(V0x[src_[u]], g); q = geo.arap(V0x[src_[u]], g, q); L = geo.lap(len(u), g); iw = geo.smooth(q, g, 3, .6, keep_boundary=False) - q; be = geo.boundary(g); dd = np.zeros_like(q); e = q[be[:, 1]] - q[be[:, 0]]; nn = nz(np.stack([-e[:, 1], e[:, 0]], 1)); nn = nn * np.sign((nn * (iw[be[:, 0]] + iw[be[:, 1]])).sum(1, keepdims=True)); np.add.at(dd, be[:, 0], nn); np.add.at(dd, be[:, 1], nn); dd = nz(dd)
        U = np.zeros((len(src_), 2)); lab = np.zeros(len(src_), int); U[u] = q; lab[u] = lb; o_ = nm
        for r_ in add_f:   # 段ごと: 直前の段の角→次の段の角
            fr = f_[o_:o_ + len(r_)]; o_ += len(r_)
        done = np.zeros(len(src_), bool); done[u] = True; own = np.full(len(src_), -1); own[u] = u
        for _ in range(3):
            for r_ in f_[nm:]:
                kn = [v for v in r_ if done[v]]
                if len(kn) == 4 or not kn: continue
                for v in r_:
                    if done[v]: continue
                    c = [w for w in kn if s2[src_[w]] == s2[src_[v]]] or kn; h_ = own[c[0]]; own[v] = h_; U[v] = q[mp[h_]] + dd[mp[h_]] * (.0008 if src_[v] in row1 else lipw); lab[v] = lb[mp[h_]]; done[v] = True
        return U, lab
    row1 = set(); o2 = n
    for l_ in add_s[::2]: row1.update(range(o2, o2 + len(l_))); o2 += 2 * len(l_)
    at = dict(b=G['b'][s2], sa=G['sa'][s2], ang=np.arctan2(G['an'][:, 1], G['an'][:, 0])[s2], y=V2[:, 1], lip=isl); at.update({k: np.asarray(a)[s2] for k, a in (attrs or {}).items()})
    kk = None
    if key is not None: K = key(V, f); K = K if K.ndim == 2 else np.repeat(K[:, None], 4, 1); kk = np.concatenate([K] + [np.full((len(q), 4), 0) + _lipkey(K, f, q, s2, n) for q in add_f]) if add_f else K
    p = Part(name, V2, f2, W[s2], paint, lod, key=kk, hi=hi, uv=uvf, attr=at, density=density, wnrm=wnrm, imp=None if imp is None else np.asarray(imp)[s2]); p.G = G; p.C = C; p.htb = ~(p.hat['lip'][p.ht] > .02).any(1); p.lipv = p.at['lip'] > .5; p.fab = fab; fin(p, S); return p
def _lipkey(K, f, q, s2, n):
    """折り返しの面は、縁の頂点に付いている面の番号を引き継ぐ"""
    v2k = {}; [v2k.setdefault(int(v), int(k)) for fv, kv in zip(f, K) for v, k in zip(fv, kv)]; out = np.zeros(q.shape, int)
    for i, r in enumerate(q): c = [v2k[int(s2[v])] for v in r]; out[i] = max(set(c), key=c.count)
    return out

def fin(p, S):
    J = S.H.J; p.meta = dict(cz=J['spine_03'][2], h=S.h, ax=J['upperarm_l'][0] + .005, ay=J['upperarm_l'][1] - .05, wy=S.waist, cy=S.crotch + .02); hv, hf = p.hiw, p.hfw; m = np.ones(len(p.V), bool); f0 = hf[(p.M[:, :] @ np.zeros(p.M.shape[1]) == 0)[hf[:, 0]]] if False else hf
    C = getattr(p, 'C', None)
    if C is not None: b = np.unique(geo.boundary(C.hf)); p.hat['bd'] = np.where(p.hat['lip'] > .02, 0, cKDTree(C.R[b]).query(p.hV)[0]) if len(b) else np.ones(len(p.hV))
    # 凹凸（布のこすれと溝の汚れ用）: ならした面との差
    a = geo.smooth(hv, hf, 6, .5); p.hat['cv'] = ((hv - a) * p.hnw).sum(1)[p.mp]

def _onto(S, p, C, X):
    """部品 p の頂点(立ち姿 X) → 外の布 C の最も近い点。胴は胴、腕は腕どうしで探す。戻り: 距離, 重み, 縁までの距離, 内側か, 法線の向き"""
    n = len(X); D = np.full(n, 9.); W = np.zeros((n, p.W.shape[1])); B = np.zeros(n); I = np.zeros(n); A = np.zeros(n); arm = (p.at['sa'] > .02) if 'sa' in p.at else np.zeros(n, bool); hs = np.asarray(C.M @ C.isarm) > .5; be = np.unique(geo.boundary(C.hf)); bt = cKDTree(C.X[be]); keep = C.t; Ni = nz((p.N[:, None] * 0 + p.N[:, None])[:, 0]); R = np.einsum('ni,ijk->njk', p.W, S.M[0]); Np = nz(np.einsum('njk,nk->nj', R, p.N))
    for g in (False, True):
        m = arm == g
        if not m.any(): continue
        if g and not hs.any(): continue
        C.t = C._tall[(hs[C._tall].any(1)) == g] if hs.any() else C._tall; C._t = None; P = X[m]; Q, N, w, _ = C.proj(P, 8); d = np.linalg.norm(Q - P, axis=1); D[m] = d; W[m] = w; B[m] = bt.query(Q)[0]; I[m] = ((Q - P) * N).sum(1); A[m] = (N * Np[m]).sum(1)
    C.t = keep; C._t = None; return D, W, B, I, A
def under(S, p, *Cs, margin=.045, far=.075):
    """外の布 C にいつも隠れる頂点の印（縁から margin より奥）。core.cull が消す。続けて縁の近くの重みを C に合わせる"""
    X = lbs(p.V, p.W, S.M); hd = np.zeros(len(p.V), bool)
    for C in Cs: D, W, B, I, A = _onto(S, p, C, X); hd |= (D < far) & (B > margin) & (I > -.004) & (A > -.2)
    p.hide = hd if not hasattr(p, 'hide') else p.hide | hd; return follow(S, p, Cs[-1])
def follow(S, p, C, r0=.026, r1=.05):
    """内側の部品 p の重みを、すぐ外にある布 C に合わせる（動いたとき突き出さない）"""
    X = lbs(p.V, p.W, S.M); D, W2, B, I, A = _onto(S, p, C, X); k = ss(r1, r0, D) * ss(.0, .4, A) * (I > -.004); f = p.f; g = np.unique(p.src, return_inverse=True)[1]; n = g.max() + 1; c = np.maximum(np.bincount(g, minlength=n), 1); avg = lambda a: (np.stack([np.bincount(g, a[:, j], minlength=n) for j in range(a.shape[1])], 1) / c[:, None])[g]; k = avg(geo.smooth(avg(k[:, None]), f, 4, .5, keep_boundary=False)); W2 = avg(W2)
    Wn = p.W * (1 - k) + W2 * k; Wn /= Wn.sum(1, keepdims=True); V = unlbs(X, Wn, S.M); W0 = p.M2 @ p.W; W1 = p.M2 @ Wn; Xh = lbs(p.hV, W0 / W0.sum(1, keepdims=True), S.M); p.hV = unlbs(Xh, W1 / W1.sum(1, keepdims=True), S.M); p.V = V; p.W = Wn; return p

# ---------- 上着
NECK = dict(crew=(.70, .80, .64), wide=(.86, .92, .70), high=(.52, .56, .50), boat=(1.10, .86, .72), shirt=(.62, .70, .60))
NBK = dict(boat=5.45, wide=5.5)
def neckfield(b, kind, drop=0., vy=None, vw=1.75, sq=None):
    """襟ぐりの場（正=切り取る）。b[dm]。vy: V の底, sq: 四角あき(半幅, 底)"""
    rx, fz, bz = NECK[kind]; z = b[:, 2] - .15; r = np.hypot(b[:, 0] / rx, z / np.where(z > 0, fz, bz)); o = (1 - r) * .7 + drop; o = np.where(b[:, 1] < 4.6, -1 + 0 * o, o); fr = b[:, 2] > .15
    if vy is not None: k = np.minimum((b[:, 1] - vy) / vw - np.abs(b[:, 0]), 1) * .8; o = np.maximum(o, np.where(fr, k, -1))
    if sq is not None: w, y = sq; k = np.minimum((b[:, 1] - y), (w - np.abs(b[:, 0]))); o = np.maximum(o, np.where(fr, k, -1))
    o = np.where(b[:, 2] < .1, np.minimum(o, (b[:, 1] - NBK.get(kind, 5.62)) * .6), o); return np.where(np.abs(b[:, 0]) > 1.7, -1, o)

def top(S, hem, neck='crew', sleeve=1.95, ease=.012, sl_ease=.012, name='top', drop=0., vy=None, vw=1.75, sq=None, slit=None, bslit=None, belly=0., flare=0., grow=1.02, sl_grow=1.03, cuff=None, waistin=None, only=None, keepf=None, **kw):
    """hem: 裾の高さ[m]（股下より低ければ筒に広げて足す）。sleeve: 袖の長さ(0..2)。cuff: 袖口の締め代[m]。slit/bslit: 前/後ろあきの半幅[dm] 関数(y)"""
    h = S.h; b = S.b1; V = S.V1; low = hem < S.crotch + .02 * h; cut = max(hem, S.crotch + .02 * h); F = neckfield(b, neck, drop, vy, vw, sq) * .1; arm = S.ah1 > 0; F = np.maximum(F, np.where(arm, -1, cut - V[:, 1])); F = np.where(arm, np.maximum((S.sa1 - sleeve) * .26, F), F)
    if sleeve <= 0:   # 袖なし: 袖ぐりの線をならし、わきより下では裾の場をじゃましない
        ay = S.H.J['upperarm_l'][1]; A = geo.smooth(S.ah1[:, None], S.f1, 8, .5, keep_boundary=False)[:, 0] + sleeve * .1; F = np.maximum(F, A - .1 * ss(ay - .15, ay - .26, V[:, 1]))
    if slit is not None: F = np.maximum(F, np.where((b[:, 2] > .2) & ~arm, (slit(b[:, 1]) - np.abs(b[:, 0])) * .1, -1))
    if bslit is not None: F = np.maximum(F, np.where((b[:, 2] < .1) & ~arm, (bslit(b[:, 1]) - np.abs(b[:, 0])) * .1, -1))
    if only is not None: F = np.maximum(F, only(b))
    ex = [lambda V, W, b: np.where((S.armp(V, W)[2] < .03) | (V[:, 1] < S.hip), S.armp(V, W)[2], 1.), lambda V, W, b: np.where(S.armp(V, W)[2] < .0, V[:, 2] - side_z(S, V), 1)] if sleeve > .3 else [lambda V, W, b: V[:, 2] - side_z(S, V)]
    if sleeve > .3: ex.append(lambda V, W, b: _under(S, V, W))
    G = S.cut(F, ex); f = G['f']; V = G['V']; isarm = ss(-.03, .06, G['ah']) if sleeve > .1 else np.zeros(len(V)); n = len(V)
    N = normals(V, tri(f)); N = nz(geo.smooth(N, f, 8, .5, keep_boundary=False)); y = V[:, 1]; fr = ss(-.02, .06, V[:, 2]); E = (ease(G) if callable(ease) else np.full(n, float(ease))) + belly * ss(S.waist + .16 * h, S.waist, y) * fr; SE = sl_ease(G) if callable(sl_ease) else np.full(n, float(sl_ease)); shld = ss(5.2, 5.75, G['b'][:, 1]) * (1 - isarm); E = E * (1 - .65 * shld); V0 = V + N * (E * (1 - isarm) + SE * isarm)[:, None]
    V0 = geo.smooth(V0, f, 14, .5, mask=(1 - isarm) * (1 - .8 * shld)); V0 = geo.smooth(V0, f, 6, .5, mask=isarm); V0 = geo.push_out(V0, S.V1, tri(S.f1), .003)
    if sleeve <= 0: Vs = geo.smooth(V0, f, 40, .5); Vs = V0 * .1 + Vs * .9; V0 = geo.push_out(Vs, S.V1, tri(S.f1), .006)   # 素体の背骨や肋の凹凸を拾わない
    if flare: k = ss(S.waist + .05, cut, y) * (1 - isarm); c = np.array([0, 0, S.H.J['pelvis'][2] + .01]); d = nz((V0 - c) * [1, 0, 1]); V0 = V0 + d * (k * (0 if low else flare))[:, None]
    W = geo.smooth(G['W'], f, 5, .5, keep_boundary=False)
    if low: V0, f, W, G, isarm = skirt(S, V0, f, W, G, isarm, cut, hem, flare)
    n = len(V0); W = W / W.sum(1, keepdims=True); W = nohand(W); gr = np.full(n, float(grow)) if not callable(grow) else grow(G, V0); gr = gr * (1 - isarm) + (sl_grow(G) if callable(sl_grow) else sl_grow) * isarm; pin = np.zeros(n); tg = V0.copy()
    for l in geo.loops(f):
        l = np.array(l); up = G['b'][l, 1] > 4.4; nk = up & (np.abs(G['b'][l, 0]) < 1.75) & (G['ah'][l] < 0)
        if sleeve > 0: pin[l[nk]] = np.maximum(pin[l[nk]], .35)
        if sleeve > 1.3 and G['sa'][l].mean() > 1 and cuff is not None:
            sd = 'l' if V0[l, 0].mean() > 0 else 'r'; a, e, w = S.limit(sd); ax = nz(w - e); m = (G['sa'] > 1.2) & (np.sign(V0[:, 0]) == (1 if sd == 'l' else -1)); T = cuffs(S, V0, m, sd, sleeve, cuff); d = (V0[m] - V0[l].mean(0)) @ -ax; k = ss(.040, .018, d); tg[m] = V0[m] * (1 - k[:, None]) + T * k[:, None]; V0[m] = tg[m]; pin[m] = np.maximum(pin[m], np.where(k > .55, 1, k * .2))
    if waistin is not None: m = (np.abs(V0[:, 1] - S.waist - waistin[2]) < waistin[1]) & (isarm < .1); k = np.exp(-((V0[:, 1] - S.waist - waistin[2]) / waistin[1]) ** 2) * (isarm < .1); d, i = cKDTree(S.V1).query(V0); T = S.V1[i] + S.N1[i] * waistin[0]; T[:, 1] = V0[:, 1]; T = geo.smooth(T, f, 4, .5); V0 = V0 * (1 - k[:, None]) + T * k[:, None]; pin = np.maximum(pin, np.where(k > .85, .5, 0)); tg = np.where(k[:, None] > .85, V0, tg)
    if sleeve <= 0: kw['armless'] = kw.pop('al', 2)
    hd = kw.pop('hold', .006); hd = hd + .06 * ss(5.0, 5.6, G['b'][:, 1]) * (G['ah'] < .03) if sleeve > -.5 else hd; ff = kw.pop('flatf', None); res = drape(S, V0, f, W, pin, tg, grow=gr, hold=hd, **kw); res = flatfront(S, res, *ff) if ff else res; C = Cloth(S, name, G, V0, f, W, res); C.kind = 'top'; C.isarm = isarm; C.sleeve = sleeve; C.hem = hem; S.add_layer(res[0], res[4], res[2]); return C
def flatfront(S, res, lo, hi, w=.13, it=90, k=1.):
    """下腹の前: 体や下の服の細かい凸を拾ったふくらみを、布がまたぐ形にならす"""
    R, M, hf, X, hW = res; m = ss(w, w * .55, np.abs(R[:, 0])) * ss(lo - .03, lo, R[:, 1]) * ss(hi + .07, hi, R[:, 1]) * ss(.0, .04, R[:, 2] - S.H.J['pelvis'][2]) * k; o = []
    for V in (R, X): Q = geo.smooth(V, hf, it, .5); o.append(V + (Q - V) * m[:, None])
    return (o[0], M, hf, o[1], hW)
def _under(S, V, W):
    """袖下の縫い線の場: 腕の下側だけで符号が変わる"""
    sa, an, ah = S.armp(V, W); return np.where((ah > -.001) & (an[:, 0] < -.2), an[:, 1] * .05, 1.)
def nohand(W):
    W = W.copy()
    for sd in 'lr': ix = [b for n, b in BI.items() if n == 'hand_' + sd or n.split('_')[0] in ('index', 'middle', 'ring', 'pinky', 'thumb') and n.endswith('_' + sd)]; W[:, BI['lowerarm_' + sd]] += W[:, ix].sum(1); W[:, ix] = 0
    return W
def cuffs(S, V, m, sd, send, r0):
    """袖口を手首の断面に沿った筒へ"""
    a, e, w = S.limit(sd); l2 = w - e; L = np.linalg.norm(l2); ax = l2 / L; u = nz(np.cross(ax, [0, 0, 1.])); v = np.cross(ax, u); t = (V[m] - e) @ ax; q = V[m] - e - np.outer(t, ax); th = np.arctan2(q @ v, q @ u); b = S.V1 - e; bt = b @ ax; k = (S.V1[:, 0] * (1 if sd == 'l' else -1) > 0) & (np.abs(bt - (min(send, 2.) - 1) * L + .012) < .014) & (np.linalg.norm(b - np.outer(bt, ax), axis=1) < .06); bq = b[k] - np.outer(bt[k], ax); br = np.linalg.norm(bq, axis=1); bth = np.arctan2(bq @ v, bq @ u); wg = np.exp(-((np.angle(np.exp(1j * (th[:, None] - bth[None])))) / .5) ** 2); R = (wg * br).sum(1) / (wg.sum(1) + 1e-9) + r0
    return e + np.outer(t, ax) + (np.cos(th)[:, None] * u + np.sin(th)[:, None] * v) * R[:, None]

def skirt(S, V0, f, W, G, isarm, cuty, hem, flare):
    """裾を股より下へ伸ばす。両脚を包む筒"""
    lp = [np.array(l) for l in geo.loops(f) if (np.abs(V0[l, 1] - cuty) < .03).mean() > .5]; seg = .013; rows = max(2, int((cuty - hem) / seg)); n0 = len(V0); addV, addF, addS = [], [], []; o = n0
    be = geo.boundary(f); on = np.abs(G['V'][:, 1] - cuty) < 1e-6; be = be[on[be].all(1)]; vs = np.unique(be); ix = np.full(n0, -1); ix[vs] = np.arange(len(vs)); P = V0[vs]; c = np.array([0, 0, P[:, 2].min() * .5 + P[:, 2].max() * .5]); q = (P - c) * [1, 0, 1]; rad = np.linalg.norm(q, axis=1, keepdims=True); d = q / rad; prev = vs
    # 楕円へならす（股の谷を埋める）
    th = np.arctan2(d[:, 0], d[:, 2]); T = np.linspace(-np.pi, np.pi, 73)[:-1]; hull = np.array([max(((P - c) @ np.array([np.sin(a), 0, np.cos(a)])).max(), 0) for a in T]); rx = hull.max(); 
    def sup(a): u = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); return u
    H2 = np.interp((th + np.pi) % (2 * np.pi), T + np.pi, hull, period=2 * np.pi); tgt = np.minimum(np.maximum(rad[:, 0], H2 * .92), H2)
    for r in range(1, rows + 1):
        t = r / rows; k = ss(0, .35, t); R_ = rad[:, 0] * (1 - k) + tgt * k + (flare(t, d) if callable(flare) else flare * t); p = c + d * R_[:, None]; p[:, 1] = P[:, 1] + (hem - cuty) * t; addV.append(p); idx = o + (r - 1) * len(vs) + np.arange(len(vs)); a, b = prev[ix[be[:, 0]]] if r > 1 else be[:, 0], prev[ix[be[:, 1]]] if r > 1 else be[:, 1]; addF.append(np.stack([b, a, idx[ix[be[:, 0]]], idx[ix[be[:, 1]]]], 1)); addS.append(vs); prev = idx
    V1 = np.concatenate([V0] + addV); f1 = np.concatenate([f] + addF); s_ = np.concatenate([np.arange(n0)] + addS); m = len(V1) - n0; dd, i = S.cB.query(V1[n0:] * [1, 1, 1], k=24); wt = np.exp(-(dd - dd[:, :1]) / .03); wt /= wt.sum(1, keepdims=True); Wn = (S.cW[i] * wt[..., None]).sum(1)
    for sd in 'lr': cw = Wn[:, [BI['calf_' + sd], BI['foot_' + sd], BI['ball_' + sd]]].sum(1); Wn[:, BI['calf_' + sd]] = cw * .5; Wn[:, BI['thigh_' + sd]] += cw * .5; Wn[:, [BI['foot_' + sd], BI['ball_' + sd]]] = 0
    # 中央は両脚と腰の中間
    x = V1[n0:, 0]; mid = np.exp(-(x / .03) ** 2); av = (Wn[:, [BI['thigh_l'], BI['calf_l']]] + Wn[:, [BI['thigh_r'], BI['calf_r']]]) / 2; Wn[:, [BI['thigh_l'], BI['calf_l']]] = Wn[:, [BI['thigh_l'], BI['calf_l']]] * (1 - mid[:, None]) + av * mid[:, None]; Wn[:, [BI['thigh_r'], BI['calf_r']]] = Wn[:, [BI['thigh_r'], BI['calf_r']]] * (1 - mid[:, None]) + av * mid[:, None]
    W1 = np.concatenate([W, Wn]); W1 /= W1.sum(1, keepdims=True); mk = ss(cuty + .06, cuty - .01, V1[:, 1]) * (1 - np.concatenate([isarm, np.zeros(m)])); W1 = geo.smooth(W1, f1, 14, .5, mask=mk, keep_boundary=False); b1 = np.concatenate([G['b'], V1[n0:] / S.H.k]); b1[n0:, 1] = G['b'][vs, 1].mean() + (V1[n0:, 1] - cuty) / S.H.k
    G = dict(G, f=f1, W=W1, b=b1, sa=G['sa'][s_], an=G['an'][s_], ah=np.where(np.arange(len(s_)) < n0, G['ah'][s_], -.1), cutl=np.where(np.arange(len(s_)) < n0, G['cutl'][s_], 0), V=np.concatenate([G['V'], V1[n0:]])); G['sa'][n0:] = -1; return V1, f1, W1, G, np.concatenate([isarm, np.zeros(m)])

def key_top(S, C):
    """型紙: 前身頃/後身頃/袖(袖下で切る)"""
    G = C.G
    def key(V, f):
        c = G['V'][f].mean(1); W = G['W']; ah = G['ah'][f]; arm = ah.mean(1) > 1e-5; arm = arm & (C.sleeve > .3); sz = side_z(S, G['V']); fr = (G['V'][:, 2] - sz)[f].mean(1) > 0; k = np.where(arm, np.where(c[:, 0] > 0, 2, 4), np.where(fr, 0, 1)); k = tidy(k, f); K = np.repeat(k[:, None], 4, 1); an = G['an']
        for g in (2, 4):
            if (k == g).any(): K = K + slitcut(V, f, k == g, an)
        return K
    return key

def slitcut(V, f, m, an):
    """筒（袖）を下側の線で切り開く。最短経路で必ずつながった切れ目にする。戻り: 面×4 の 0/1"""
    from scipy.sparse.csgraph import dijkstra
    g = f[m]; o = np.zeros(f.shape, int); lp = sorted([np.array(l) for l in geo.loops(g)], key=len, reverse=True)
    if len(lp) < 2: return o
    e = geo.edges(g); th = np.arctan2(an[:, 1], -an[:, 0]); L = np.linalg.norm(V[e[:, 0]] - V[e[:, 1]], axis=1) * (1 + 14 * (np.abs(th[e[:, 0]]) + np.abs(th[e[:, 1]])) / 2); n = len(V); A = sp.coo_matrix((np.r_[L, L], (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr(); a = lp[0][np.argmin(np.abs(th[lp[0]]))]; D, P = dijkstra(A, indices=a, return_predecessors=True); b = lp[1][np.argmin(D[lp[1]])]; path = [b]; on0 = set(lp[0].tolist())
    while path[-1] != a and path[-1] not in on0: path.append(P[path[-1]])
    pe = {(min(x, y), max(x, y)) for x, y in zip(path[:-1], path[1:])}; ps = np.zeros(n, bool); ps[path] = True; fi = np.where(ps[g].any(1))[0]; own = {}
    for i in fi:
        q = g[i]
        for j in range(4): x, y = int(q[j]), int(q[(j + 1) % 4]); own.setdefault((min(x, y), max(x, y)), []).append(i)
    side = {}; seed = [own[k] for k in pe if len(own.get(k, [])) == 2]; 
    x, y = path[0], path[1]; q0, q1 = own[(min(x, y), max(x, y))][:2]; st = [(q0, 0), (q1, 1)]; ed = {i: [(min(int(g[i][j]), int(g[i][(j + 1) % 4])), max(int(g[i][j]), int(g[i][(j + 1) % 4]))) for j in range(4)] for i in fi}
    while st:
        i, z = st.pop()
        if i in side: continue
        side[i] = z
        for k in ed[i]:
            for j in own[k]:
                if j not in side and j != i: st.append((j, 1 - z if k in pe else z))
    idx = np.where(m)[0]
    for i, z in side.items():
        if z: o[idx[i]] = ps[g[i]]
    return o
def tidy(k, ff, amin=.04):
    """面ごとの切り分けの飛び地をなくす"""
    from scipy.sparse.csgraph import connected_components as cc
    n = len(ff); a = ff; b = np.roll(ff, -1, 1); lo, hi = np.minimum(a, b).ravel(), np.maximum(a, b).ravel(); fi = np.repeat(np.arange(n), 4); m = lo != hi; key = lo[m].astype(np.int64) * (ff.max() + 1) + hi[m]; fi = fi[m]; o = np.argsort(key, kind='stable'); key, fi = key[o], fi[o]; e = np.where(key[1:] == key[:-1])[0]; p, q = fi[e], fi[e + 1]; k = np.asarray(k).astype(int).copy()
    for _ in range(12):
        s = k[p] == k[q]; c, l = cc(sp.coo_matrix((np.ones(s.sum()), (p[s], q[s])), (n, n)), directed=False); z = np.bincount(l); big = np.array([z[np.unique(l[k == g])].max() if (k == g).any() else 0 for g in range(k.max() + 1)]); bad = z[l] < amin * big[k]
        if not bad.any(): break
        for u, v in ((p, q), (q, p)): w = bad[u] & ~bad[v]; k[u[w]] = k[v[w]]
    return k

# ---------- ズボン
def pants(S, waist=None, end=None, ease=.010, grow=1.02, cuff=None, balloon=None, name='pants', wease=.004, rise=0., **kw):
    """end: 裾の高さ。cuff: 裾を締める(ゴム/長靴に入れる)余裕。balloon(t): 腰0→裾1 のふくらみ"""
    h = S.h; J = S.H.J; waist = S.waist + .02 * h if waist is None else waist; end = J['foot_l'][1] - .055 if end is None else end; y = S.V1[:, 1]; e1 = max(end, J['foot_l'][1] - .01); F = np.maximum(y - waist, e1 - y); F = np.where(S.ah1 > 0, 1, F)
    ex = [lambda V, W, b: V[:, 2] - side_z(S, V), lambda V, W, b: np.where(V[:, 1] > S.crotch - .02, V[:, 0], 1)]; G = S.cut(F, ex); f = comp_clean(G['f']); G['f'] = f; V = G['V']; n = len(V); N = normals(V, tri(f)); N = nz(geo.smooth(N, f, 8, .5, keep_boundary=False)); t = np.clip((S.crotch - V[:, 1]) / (S.crotch - end), 0, 1); E = ease(t, G) if callable(ease) else np.full(n, float(ease)); E = E + (balloon(t) if balloon else 0); inner = np.clip(-np.sign(V[:, 0]) * N[:, 0], 0, 1) * ss(0, .25, t); E = E * (1 - .45 * inner); E = np.where(V[:, 1] > S.crotch + .05, np.minimum(E, .008 + wease), E); V0 = V + N * E[:, None]; mid = np.abs(V[:, 0]) < 1e-6; V0[mid, 0] = 0; V0 = geo.smooth(V0, f, 10, .5); V0 = geo.push_out(V0, S.V1, tri(S.f1), .003); V0[mid, 0] = 0
    if end < e1 - .001: V0, f, G, t = extend(S, V0, f, G, t, e1, end)
    n = len(V0); W = weld_w(V0, f, G['W'], 6); W = nofoot(W); G['t'] = t; pin = np.zeros(n); tg = V0.copy(); T = cKDTree(S.V1)
    for l in geo.loops(f):
        l = np.array(l)
        if V0[l, 1].mean() > S.crotch: _, i = T.query(V0[l]); tg[l] = S.V1[i] + S.N1[i] * wease; tg[l, 1] = waist; pin[l] = 1
        elif cuff is not None:
            c = V0[l].mean(0); _, i = T.query(V0[l]); q = S.V1[i] + S.N1[i] * cuff; q[:, 1] = V0[l, 1]; rr = np.linalg.norm((q - q.mean(0))[:, [0, 2]], axis=1).mean(); d = nz((V0[l] - c) * [1, 0, 1]); tg[l] = q.mean(0) + d * rr; tg[l, 1] = V0[l, 1]; pin[l] = 1
    V0 = np.where(pin[:, None] >= 1, tg, V0); res = drape(S, V0, f, W, pin, tg, grow=grow(t) if callable(grow) else grow, **kw); C = Cloth(S, name, G, V0, f, W, res); C.kind = 'pants'; S.add_layer(res[0], res[4], res[2]); return C
def nofoot(W):
    W = W.copy()
    for sd in 'lr': ix = [BI['foot_' + sd], BI['ball_' + sd]]; W[:, BI['calf_' + sd]] += W[:, ix].sum(1); W[:, ix] = 0
    return W
def extend(S, V0, f, G, t, e1, end):
    """裾を足首より下へ伸ばす（足の形に沿わず筒のまま落とす）"""
    be = geo.boundary(f); on = np.abs(G['V'][:, 1] - e1) < 1e-6; be = be[on[be].all(1)]; vs = np.unique(be); ix = np.full(len(V0), -1); ix[vs] = np.arange(len(vs)); rows = max(1, int(round((e1 - end) / .013))); n0 = len(V0); prev = vs; aV, aF = [], []; P = V0[vs]
    for r in range(1, rows + 1): p = P.copy(); p[:, 1] = P[:, 1] + (end - e1) * r / rows; idx = n0 + (r - 1) * len(vs) + np.arange(len(vs)); aV.append(p); a, b = prev[ix[be[:, 0]]] if r > 1 else be[:, 0], prev[ix[be[:, 1]]] if r > 1 else be[:, 1]; aF.append(np.stack([b, a, idx[ix[be[:, 0]]], idx[ix[be[:, 1]]]], 1)); prev = idx
    s_ = np.concatenate([np.arange(n0)] + [vs] * rows); V1 = np.concatenate([V0] + aV); f1 = np.concatenate([f] + aF); G = dict(G, f=f1, V=np.concatenate([G['V'], np.concatenate(aV) * [1, 1, 1]]), **{k: G[k][s_] for k in ('W', 'b', 'an', 'sa', 'ah')}); G['side'] = None; G['src'] = s_; return V1, f1, G, np.clip((S.crotch - V1[:, 1]) / (S.crotch - end), 0, 1)
def key_pants(S, C):
    G = C.G; s_ = G.get('src', np.arange(len(G['V'])))
    def key(V, f): P = G['V'][s_]; c = P[f].mean(1); return tidy(np.where(c[:, 0] > 0, 0, 2) + ((P[:, 2] - side_z(S, P))[f].mean(1) > 0), f)
    return key

# ---------- 表面に付ける形
def attach(C, name, X, f, W, paint, lod, uv=None, density=1., attr=None, sub=True, cc=True, key=None, fab=0, flat=False):
    """立ち姿の座標で作った形 → 基準姿勢の Part"""
    R = unlbs(X, W, C.S.M); p = Part(name, R, f, W, paint, lod, uv=uv, key=key, attr=attr or {}, density=density, sub=sub, cc=cc and sub, flat=flat); p.fab = fab; p.host = C; return p

def resample(P, step=None, n=None, closed=False):
    P = np.asarray(P, float); Q = np.concatenate([P, P[:1]]) if closed else P; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]; n = n or max(3, int(round(s[-1] / step)) + (0 if closed else 1)); t = np.linspace(0, s[-1], n, endpoint=not closed); return np.stack([np.interp(t, s, Q[:, i]) for i in range(3)], 1), t
def csmooth(P, it, closed):
    P = P.copy()
    for _ in range(it):
        if closed: P = P + ((np.roll(P, 1, 0) + np.roll(P, -1, 0)) / 2 - P) * .5
        else: P[1:-1] = P[1:-1] + ((P[:-2] + P[2:]) / 2 - P[1:-1]) * .5
    return P

def ribbon(C, path, w, th=.002, step=.012, nw=2, closed=False, paint=None, name='rib', lod=(200, 30), density=1., smooth=6, off=0., shift=0., fab=0, gather=0., wfn=None, taper=False, conform=True, hold=1.):
    """布の表面に沿う帯。path: 立ち姿の点列。w: 幅。断面は 縁→面→縁 の箱形。uv=実寸(長さ,幅)"""
    P, s = resample(path, step, closed=closed); P = csmooth(P, smooth, closed); Q, N, W, B = C.proj(P); P = Q if conform else P; T = np.roll(P, -1, 0) - np.roll(P, 1, 0)
    if not closed: T[0] = P[1] - P[0]; T[-1] = P[-1] - P[-2]
    T = nz(T); N = nz(csmooth(N, 4, closed)); Bn = nz(np.cross(N, T)); m = len(P); ww = np.full(m, w) if wfn is None else w * wfn(s / s[-1]); cs = [(-.5, 0)] + [(k / nw - .5, 1) for k in range(nw + 1)] + [(.5, 0)]; X, Ws, U, at = [], [], [], []
    for j, (u, z) in enumerate(cs):
        q = P + Bn * (ww * u + shift)[:, None] if conform else P + Bn * (ww * u + shift)[:, None]; e, Ne, We, _ = C.proj(q); Ne = nz(Ne * .6 + N * .4); base = e if conform else q; o = off + (th if z else -.0015); gz = gather * np.sin(s / .0085 + 1.3 * np.sin(s * 47)) * (1 if z else 0); X.append(base + Ne * (o + gz)[:, None] if gather else base + Ne * o); Ws.append(We); U.append(np.stack([s, np.full(m, u * w + (z - 1) * .003 * np.sign(u))], 1)); at.append(np.full(m, u))
    X, Ws, U, at = np.concatenate(X), np.concatenate(Ws), np.concatenate(U), np.concatenate(at); K = len(cs); f = []
    I = np.arange(m if closed else m - 1); I2 = (I + 1) % m
    for j in range(K - 1): f.append(np.stack([j * m + I, j * m + I2, (j + 1) * m + I2, (j + 1) * m + I], 1))
    f = np.concatenate(f); fn = np.cross(X[f[:, 2]] - X[f[:, 0]], X[f[:, 3]] - X[f[:, 1]]); mid = (f // m == nw // 2 + 1).any(1)
    if (fn[mid] * N[f[mid][:, 0] % m]).sum() < 0: f = f[:, ::-1]
    key = None
    if closed: k = np.zeros(f.shape, int); g = f % m; wr = np.ptp(g, axis=1) > m // 2; k[wr] = (g[wr] < m // 2); L = s[-1] + (s[1] - s[0]); uvf = lambda f2, src, V, A: (U[src] + np.stack([L * _k(f2, k, len(src)), 0 * src], 1), np.zeros(len(src), int)); key = k
    else: uvf = lambda f2, src, V, A: (U[src], np.zeros(len(src), int))
    if not closed:   # 端をふさぐ
        e0 = [j * m for j in range(K)]; e1 = [j * m + m - 1 for j in range(K)]; ca = [[e0[0], e0[1], e0[-2], e0[-1]], [e1[-1], e1[-2], e1[1], e1[0]]]; f = np.concatenate([f, ca])
    p = attach(C, name, X, f, Ws, paint, lod, uv=uvf, density=density, attr=dict(s=np.tile(s, K), v=at, ep=np.tile(np.minimum(s, s[-1] - s) if not closed else s * 0 + 1, K)), key=key, fab=fab, sub=True, cc=False); return p
def _k(f2, k, n): o = np.zeros(n); o[f2.ravel()] = k.ravel(); return o

def girdle(C, y, w, th=.0025, paint=None, name='belt', lod=(320, 40), density=1., n=72, a0=0., a1=360., off=.001, tilt=None, bones=None, fab=0, wave=0., slack=.5, clear=None, nw=2, ends=True):
    """胴を回る帯・ベルト。a0→a1: 前中心から左回りの角度[度]。y: 高さ（立ち姿）、tilt(th)→高さの足し"""
    full = a1 - a0 > 359; a = np.radians(np.linspace(a0, a1, n, endpoint=not full)); T = ~(np.asarray(C.M @ C.isarm) > .4); X = C.X[T]; W_ = C.hW[T]; c = np.array([0, y, 0.]); k = np.abs(X[:, 1] - y) < w * .6 + .01; c[[0, 2]] = (X[k].min(0) + X[k].max(0))[[0, 2]] / 2; ys = y + (tilt(a) if tilt else 0 * a); rad = np.zeros((nw + 1, n)); pa = np.arctan2(X[:, 0] - c[0], X[:, 2] - c[2]); pr = np.hypot(X[:, 0] - c[0], X[:, 2] - c[2])
    for j in range(nw + 1):
        yy = ys + (j / nw - .5) * w
        for i in range(n): m = (np.abs(np.angle(np.exp(1j * (pa - a[i])))) < .11) & (np.abs(X[:, 1] - yy[i]) < .008); rad[j, i] = pr[m].max() if m.any() else np.nan
        q = rad[j]; g = np.isnan(q); q[g] = np.interp(np.flatnonzero(g), np.flatnonzero(~g), q[~g])
    R0 = rad.copy()
    for _ in range(3): rad = (np.roll(rad, 1, 1) + rad * 2 + np.roll(rad, -1, 1)) / 4 if full else np.concatenate([rad[:, :1], (rad[:, :-2] + 2 * rad[:, 1:-1] + rad[:, 2:]) / 4, rad[:, -1:]], 1)
    rad = np.maximum(rad, R0 * slack + rad * (1 - slack)); s_ = np.r_[0, np.cumsum(np.hypot(np.diff(rad[nw // 2] * np.sin(a)), np.diff(rad[nw // 2] * np.cos(a))))]; L = s_[-1] + (s_[1] if full else 0); cs = [(0, -.004)] + [(j, th) for j in range(nw + 1)] + [(nw, -.004)]; P, U, vt = [], [], []
    for z, (j, t) in enumerate(cs): r = rad[j] + off + t + wave * np.sin(s_ / .011) * (t > 0) * (1 if j in (0, nw) else .3); P.append(np.stack([c[0] + np.sin(a) * r, ys + (j / nw - .5) * w, c[2] + np.cos(a) * r], 1)); U.append(np.stack([s_, np.full(n, (j / nw - .5) * w + (0 if t > 0 else (-.004 if z == 0 else .004)))], 1)); vt.append(np.full(n, j / nw - .5))
    P, U, vt = map(np.concatenate, (P, U, vt)); K = len(cs); I = np.arange(n if full else n - 1); f = np.concatenate([np.stack([j * n + I, j * n + (I + 1) % n, (j + 1) * n + (I + 1) % n, (j + 1) * n + I], 1) for j in range(K - 1)]); fn = np.cross(P[f[:, 2]] - P[f[:, 0]], P[f[:, 3]] - P[f[:, 1]]); o = P[f].mean(1) - c; o[:, 1] = 0
    if (fn * o).sum() < 0: f = f[:, ::-1]
    d, i = cKDTree(X).query(P, k=12); wt = np.exp(-d / .02); wt /= wt.sum(1, keepdims=True); W = (W_[i] * wt[..., None]).sum(1); W /= W.sum(1, keepdims=True); key = np.zeros(f.shape, int)
    if full: g = f % n; wr = np.ptp(g, 1) > n // 2; key[wr] = g[wr] < n // 2
    p = attach(C, name, P, f, W, paint, lod, uv=lambda f2, src, V_, A: (U[src] + np.stack([L * _k(f2, key, len(src)), 0 * src], 1), np.zeros(len(src), int)), key=key, density=density, attr=dict(s=np.tile(s_, K), v=vt, th=np.tile(a, K)), fab=fab, cc=False); p.edge = False; p.ring = lambda t, dy=0., out=0.: np.array([c[0] + np.sin(t) * (np.interp(t % (2 * np.pi), a, rad[nw // 2], period=2 * np.pi) + out), y + dy + (tilt(np.array([t]))[0] if tilt else 0), c[2] + np.cos(t) * (np.interp(t % (2 * np.pi), a, rad[nw // 2], period=2 * np.pi) + out)]); return p

def patch(C, c, w, h, th=.0022, puff=.003, rot=0., nx=6, ny=6, paint=None, name='pocket', lod=(90, 12), density=1., shape=None, off=0., side=None, open_=True, fab=0, gape=.004, up=None):
    """貼り付けポケット・当て布。c: b座標(2D) または立ち姿の点。shape(u,v)->(du,dv) 角の落とし"""
    P0 = C.at([c], side)[0] if len(c) == 2 else np.asarray(c, float); Q, N, _, _ = C.proj(P0[None] + 0); q, Nn, _, _ = C.proj(P0 + np.random.default_rng(1).normal(0, .02, (24, 3))); n = nz(Nn.mean(0)); u = np.array([0, 1., 0]) if up is None else np.asarray(up, float); u = nz(u - n * (u @ n)); r = np.cross(u, n); cr, sr = np.cos(np.radians(rot)), np.sin(np.radians(rot)); r, u = r * cr + u * sr, u * cr - r * sr; gu, gv = np.meshgrid(np.linspace(-1, 1, nx), np.linspace(-1, 1, ny)); a = np.stack([gu.ravel(), gv.ravel()], 1)
    if shape is not None: a = shape(a)
    P = Q[0] + np.outer(a[:, 0] * w / 2, r) + np.outer(a[:, 1] * h / 2, u) + n * .02; X, Ne, W, _ = C.proj(P); Ne = nz(Ne + n); g0 = np.stack([gu.ravel(), gv.ravel()], 1); body = (1 - g0[:, 0] ** 2) * (1 - g0[:, 1] ** 2); topg = ss(.55, 1., g0[:, 1]) * (1 - g0[:, 0] ** 2) * gape * open_; X1 = X + Ne * (off + th + puff * body + topg)[:, None]; X1 = X1 * .7 + geo.smooth(X1, _grid(nx, ny), 2, .5) * .3
    rim = [i for i in range(nx)] + [j * nx + nx - 1 for j in range(1, ny)] + [(ny - 1) * nx + i for i in range(nx - 2, -1, -1)] + [j * nx for j in range(ny - 2, 0, -1)]; rim = np.array(rim); X0 = X[rim] - Ne[rim] * .0015; m = len(rim); f = _grid(nx, ny); s = np.arange(m); f2 = np.stack([rim, nx * ny + s, nx * ny + (s + 1) % m, np.roll(rim, -1)], 1); V = np.concatenate([X1, X0]); Wt = np.concatenate([W, W[rim]]); fn = np.cross(V[f[0, 2]] - V[f[0, 0]], V[f[0, 3]] - V[f[0, 1]])
    if fn @ n < 0: f = f[:, ::-1]
    q = f2[0]; out = V[f2].mean(1) - Q[0]; fn = np.cross(V[f2[:, 2]] - V[f2[:, 0]], V[f2[:, 3]] - V[f2[:, 1]])
    if (fn * out).sum() < 0: f2 = f2[:, ::-1]
    U = np.concatenate([a, a[rim] * 1.05]) * [w / 2, h / 2]; ga = np.concatenate([g0, g0[rim]]); return attach(C, name, V, np.concatenate([f, f2]), Wt, paint, lod, uv=lambda f_, src, V_, A: (U[src], np.zeros(len(src), int)), density=density, attr=dict(pu=ga[:, 0], pv=ga[:, 1], rim=np.r_[np.zeros(nx * ny), np.ones(m)], px=U[:, 0], py=U[:, 1]), fab=fab, cc=False)
def upatch(C, bp, w, h, th=.0022, puff=.003, rot=0., nx=8, ny=8, paint=None, name='pocket', lod=(140, 16), density=1., shape=None, off=0., side='f', open_=True, fab=0, gape=.004, key=None, ruv=None):
    """型紙に縫い付けた当て布（しわに沿う）。bp: 体座標, w,h: 実寸, rot: 度"""
    C.flatten(key or (key_top(C.S, C) if C.kind == 'top' else key_pants(C.S, C))); l, c0 = C.uvof(bp, side) if ruv is None else ruv; gu, gv = np.meshgrid(np.linspace(-1, 1, nx), np.linspace(-1, 1, ny)); g0 = np.stack([gu.ravel(), gv.ravel()], 1); a = shape(g0) if shape is not None else g0; r = np.radians(rot); q = a * [w / 2, h / 2]; q = np.stack([q[:, 0] * np.cos(r) - q[:, 1] * np.sin(r), q[:, 0] * np.sin(r) + q[:, 1] * np.cos(r)], 1); X, N, W, _ = C.lift(l, c0 + q); body = (1 - g0[:, 0] ** 2) * (1 - g0[:, 1] ** 2); topg = ss(.55, 1., g0[:, 1]) * (1 - g0[:, 0] ** 2) * gape * open_; X1 = X + N * (off + th + puff * body + topg)[:, None]
    rim = np.array([i for i in range(nx)] + [j * nx + nx - 1 for j in range(1, ny)] + [(ny - 1) * nx + i for i in range(nx - 2, -1, -1)] + [j * nx for j in range(ny - 2, 0, -1)]); X0 = X[rim] + N[rim] * (off - .001); m = len(rim); f = _grid(nx, ny); s_ = np.arange(m); f2 = np.stack([rim, nx * ny + s_, nx * ny + (s_ + 1) % m, np.roll(rim, -1)], 1); V = np.concatenate([X1, X0]); fn = np.cross(V[f[:, 2]] - V[f[:, 0]], V[f[:, 3]] - V[f[:, 1]])
    if (fn * N[f[:, 0]]).sum() < 0: f = f[:, ::-1]
    out = V[f2].mean(1) - X.mean(0); fn = np.cross(V[f2[:, 2]] - V[f2[:, 0]], V[f2[:, 3]] - V[f2[:, 1]])
    if (fn * out).sum() < 0: f2 = f2[:, ::-1]
    U = np.concatenate([a, a[rim] * 1.05]) * [w / 2, h / 2]; ga = np.concatenate([g0, g0[rim]]); p = attach(C, name, V, np.concatenate([f, f2]), np.concatenate([W, W[rim]]), paint, lod, uv=lambda f_, src, V_, A: (U[src], np.zeros(len(src), int)), density=density, attr=dict(pu=ga[:, 0], pv=ga[:, 1], rim=np.r_[np.zeros(nx * ny), np.ones(m)], px=U[:, 0], py=U[:, 1]), fab=fab, cc=False); p.edge = True; return p
def _grid(nx, ny): j, i = np.meshgrid(np.arange(ny - 1), np.arange(nx - 1), indexing='ij'); a = (j * nx + i).ravel(); return np.stack([a, a + 1, a + nx + 1, a + nx], 1)

def buttons(C, pts, r=.0058, th=.0028, paint=None, name='btn', seg=8, lod=None, density=1.2, off=.001):
    """ボタン。小さな皿形。pts: 立ち姿の点"""
    P, N, W, _ = C.proj(np.asarray(pts, float)); V, F, Ws, U, o = [], [], [], [], 0; a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    for p, n, w in zip(P, N, W):
        x = nz(np.cross([0, 1., 0], n)); y = np.cross(n, x); ring = lambda q, z: p + (np.cos(a)[:, None] * x + np.sin(a)[:, None] * y) * r * q + n * (off + z); v = np.concatenate([ring(1.0, 0), ring(1.0, th * .75), ring(.80, th), ring(.55, th * .7), [p + n * (off + th * .65)]]); k = np.arange(seg); k2 = (k + 1) % seg; f = np.concatenate([np.stack([j * seg + k, j * seg + k2, (j + 1) * seg + k2, (j + 1) * seg + k], 1) for j in range(3)] + [np.stack([3 * seg + k, 3 * seg + k2, np.full(seg, 4 * seg), np.full(seg, 4 * seg)], 1)]); V.append(v); F.append(f + o); Ws.append(np.tile(w, (len(v), 1))); uu = np.concatenate([np.stack([np.cos(a), np.sin(a)], 1) * q for q in (1.25, 1.0, .8, .55)] + [[[0, 0]]]) * r; U.append(uu); o += len(v)
    V, F, Ws, U = map(np.concatenate, (V, F, Ws, U)); lab = np.repeat(np.arange(len(P)), 4 * seg + 1); F = _out(V, F, np.repeat(P - N * .01, 4 * seg, 0)); return attach(C, name, V, F, Ws, paint, lod or (len(P) * seg * 7, 0), uv=lambda f_, src, V_, A: (U[src], lab[src] * 0 + 0), density=density, attr=dict(bu=U[:, 0] / r, bv=U[:, 1] / r), sub=False)
def _out(V, F, c):
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); m = (fn * (V[F].mean(1) - c[:len(F)])).sum(1) < 0; F = F.copy(); F[m] = F[m][:, [1, 0, 3, 2]] if False else F[m][:, ::-1]; t = F[:, 0] == F[:, 1]; F[t] = F[t][:, [2, 3, 0, 1]]; F[t] = F[t]; return F

def collar(C, stand=.026, fall=.042, point=.030, gap=.010, open_=.0, spread=.35, paint=None, name='collar', lod=(420, 50), density=1., nseg=40, lean=.10, fab=0, roll=.006, back=1., over=()):
    """台衿つきシャツカラー。首ぐりの縁から立ち上がって外へ折れる。front が開く。閉じた断面で厚みを出す"""
    l = C.neckloop(); P = C.X[l]; W = C.hW[l]; i0 = np.argmax(P[:, 2] - np.abs(P[:, 0]) * 1.5); P = np.roll(P, -i0, 0); W = np.roll(W, -i0, 0); 
    if P[len(P) // 4, 0] < 0: P = P[::-1]; W = W[::-1]; P = np.roll(P, 1, 0); W = np.roll(W, 1, 0)
    Q = np.concatenate([P, P[:1]]); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]; L = s[-1]; t = np.linspace(gap / 2 / L + open_, 1 - gap / 2 / L - open_, nseg); q = np.stack([np.interp(t * L, s, Q[:, i]) for i in range(3)], 1); q = csmooth(q, 6, False); Wq = np.stack([np.interp(t * L, s, np.r_[W[:, i], W[:1, i]]) for i in range(W.shape[1])], 1); Wq = csmooth(Wq, 8, False); Wq /= Wq.sum(1, keepdims=True)
    J = C.S.pose.mats(1.); nk = lbs(C.S.H.J['neck_01'][None], np.eye(len(BONES))[[BI['neck_01']]], J)[0]; hd = lbs(C.S.H.J['head'][None], np.eye(len(BONES))[[BI['head']]], J)[0]; ax = nz(hd - nk); up = nz(ax + np.array([0, .6, 0])); o = q - nk; o = o - np.outer(o @ up, up); o = nz(csmooth(nz(o), 6, False)); fr = ss(.16, .02, np.minimum(t, 1 - t)); T = nz(np.gradient(q, axis=0)); sgn = np.where(t < .5, 1, -1); bk = ss(.25, .5, np.minimum(t, 1 - t)) * back
    st = stand * (1 + .25 * bk - .30 * fr); fl = fall * (1 + .10 * bk) + point * fr; top_ = q + np.outer(st, up) - o * (lean * st)[:, None]; dn = nz(-np.outer(np.ones(nseg), up) * (1 - spread * .4) + o * spread + T * (sgn * fr * -.10)[:, None]); tip = top_ + o * roll * 1.6 + dn * fl[:, None]
    # 外襟は身頃の外側に乗せる
    tp, tn, _, _ = C.proj(tip); d = ((tip - tp) * tn).sum(1); tip = np.where((d < .004)[:, None], tp + tn * .004, tip); md = (top_ + o * roll * 1.7) * .5 + tip * .5 + o * .003; mp, mn, _, _ = C.proj(md); d = ((md - mp) * mn).sum(1); near = np.linalg.norm(md - mp, axis=1) < .03; md = np.where(((d < .005) & near)[:, None], mp + mn * .005, md)
    for D in over:   # ベストなど、襟の下に来る布より外へ
        for a in (tip, md): bp, bn, _, _ = D.proj(a); d = ((a - bp) * bn).sum(1); k = (np.linalg.norm(a - bp, axis=1) < .035) & (d < .0075); a[k] = (bp + bn * .0075)[k]
        md = np.where((np.linalg.norm(md - tip, axis=1) < .004)[:, None], (tip + top_) / 2 + o * .004, md); tip = csmooth(tip, 2, False)
    rows = [q + o * .0012 - up * .004, q + np.outer(st * .55, up) - o * (lean * st * .5)[:, None], top_ - o * .0005, top_ + up * .0028 + o * roll * .8, top_ + o * roll * 1.8 - up * .0015, md, tip, tip - o * .0018 - tn_(tip, C) * .0, md - o * .0024, top_ + o * roll * 1.0 - up * .006]
    X = np.concatenate(rows); K = len(rows); m = nseg; f = np.concatenate([np.stack([j * m + np.arange(m - 1), j * m + np.arange(1, m), (j + 1) * m + np.arange(1, m), (j + 1) * m + np.arange(m - 1)], 1) for j in range(K - 1)]); capf = []
    for e in (0, m - 1): r = [j * m + e for j in range(K)]; capf += [[r[2], r[3], r[4], r[9]], [r[4], r[5], r[8], r[9]], [r[5], r[6], r[7], r[8]]]
    f = np.concatenate([f, capf]); fn = np.cross(X[f[:, 2]] - X[f[:, 0]], X[f[:, 3]] - X[f[:, 1]]); g = (f // m).min(1); mk = np.isin(g, (4, 5)) & (np.arange(len(f)) < (K - 1) * (m - 1))
    if (fn[mk] * o[f[mk][:, 0] % m]).sum() < 0: f = f[:, ::-1]
    vv = np.r_[0, np.cumsum([np.linalg.norm(rows[j + 1] - rows[j], axis=1).mean() for j in range(K - 1)])]; U = np.stack([np.tile(t * L, K), np.repeat(vv, m)], 1); row = np.repeat(np.arange(K), m).astype(float); return attach(C, name, X, f, np.tile(Wq, (K, 1)), paint, lod, uv=lambda f_, src, V_, A: (U[src], np.zeros(len(src), int)), density=density, attr=dict(row=row, s=np.tile(np.minimum(t, 1 - t) * L, K), e=np.concatenate([np.full(m, 9.)] * 4 + [fl, fl * .5, 0 * fl, 0 * fl, fl * .5, fl])), fab=fab, cc=False)
def tn_(p, C): return C.proj(p)[1]

def tube_collar(C, h=.02, r=.004, paint=None, name='rib', lod=(260, 30), density=1., nseg=44, lean=0., fab=0, out=0., rows=4, path=None, puff=None):
    """首ぐりのリブ・立ち襟・タートル・タオルなど、輪の帯。断面は膨らんだ二重"""
    l = C.neckloop(); P = C.X[l]; W = C.hW[l]; q, s = resample(P, n=nseg, closed=True); q = csmooth(q, 5, True); d, i = cKDTree(P).query(q, k=4); w = 1 / (d + 1e-3); w /= w.sum(1, keepdims=True); Wq = (W[i] * w[..., None]).sum(1); J = C.S.pose.mats(1.); nk = lbs(C.S.H.J['neck_01'][None], np.eye(len(BONES))[[BI['neck_01']]], J)[0]; hd = lbs(C.S.H.J['head'][None], np.eye(len(BONES))[[BI['head']]], J)[0]; up = nz(nz(hd - nk) + np.array([0, .5, 0])); o = q - nk; o = o - np.outer(o @ up, up); o = nz(csmooth(nz(o), 5, True)); a = np.linspace(0, 1, rows + 1); pf = puff or (lambda th: np.ones(nseg)); th = np.arctan2(o[:, 0], o[:, 2]); k = pf(th); R = []
    for x in a: R.append(q + up * (h * x * k)[:, None] + o * (out * x + r * np.sin(np.pi * min(1, x * .9 + .1)) - lean * h * x + .001))
    for x in a[::-1][:-1]: R.append(q + up * (h * x * k - .002)[:, None] + o * (out * x - r * .5 * np.sin(np.pi * x) - lean * h * x - .002))
    X = np.concatenate(R); K = len(R); m = nseg; I = np.arange(m); f = np.concatenate([np.stack([j * m + I, j * m + (I + 1) % m, (j + 1) * m + (I + 1) % m, (j + 1) * m + I], 1) for j in range(K - 1)]); fn = np.cross(X[f[:, 2]] - X[f[:, 0]], X[f[:, 3]] - X[f[:, 1]]); mk = f[:, 0] < rows * m
    if (fn[mk] * o[f[mk][:, 0] % m]).sum() < 0: f = f[:, ::-1]
    ds = s[1] - s[0]; Ln = s[-1] + ds; vv = np.r_[0, np.cumsum([np.linalg.norm(R[j + 1] - R[j], axis=1).mean() for j in range(K - 1)])]; U = np.stack([np.tile(s, K), np.repeat(vv, m)], 1); key = np.zeros(f.shape, int); g = f % m; wr = np.ptp(g, axis=1) > m // 2; key[wr] = g[wr] < m // 2
    return attach(C, name, X, f, np.tile(Wq, (K, 1)), paint, lod, uv=lambda f2, src, V_, A: (U[src] + np.stack([Ln * _k(f2, key, len(src)), 0 * src], 1), np.zeros(len(src), int)), key=key, density=density, attr=dict(t=np.repeat(np.arange(K) / (K - 1), m), s=np.tile(s, K), th=np.tile(th, K)), fab=fab, cc=True)

def cuffring(C, sd, w=.035, th=.003, paint=None, name='cuff', lod=(150, 16), density=1., flare=0., fab=0, r=0., ruffle=0.):
    """袖口の帯（カフス・ゴム・リブ）"""
    L = [np.array(l) for l in C.loops() if C.G is not None and (C.M @ np.maximum(C.G['sa'], 0))[l].mean() > .3 and C.X[l, 0].mean() * (1 if sd == 'l' else -1) > 0]; l = max(L, key=len); P, s = resample(C.X[l], n=22, closed=True); c = P.mean(0); a, e, wr = [lbs(p[None], np.eye(len(BONES))[[BI[b + sd]]], C.S.M)[0] for p, b in zip(C.S.limit(sd), ('upperarm_', 'lowerarm_', 'hand_'))]; ax = nz(wr - e); P = P - np.outer((P - c) @ ax, ax); P = csmooth(P, 6, True); o = nz(P - c); r0 = np.linalg.norm(P - c, axis=1); W0 = C.hW[l].mean(0); W0 /= W0.sum(); prof = [(-.0, -.002), (.0, th), (w * .5, th * 1.25 + flare * .5), (w, th + flare), (w + .0015, flare * 1.0), (w * .55, -.0015 + flare * .5)]; X = []
    for z, d in prof: rf = ruffle * np.sin(s / .006) * (z >= w * .9); X.append(c + ax * (z - w * .45) + o * (r0 + r + d + rf)[:, None])
    X = np.concatenate(X); m = len(P); K = len(prof); I = np.arange(m); f = np.concatenate([np.stack([j * m + I, j * m + (I + 1) % m, (j + 1) * m + (I + 1) % m, (j + 1) * m + I], 1) for j in range(K - 1)]); fn = np.cross(X[f[:, 2]] - X[f[:, 0]], X[f[:, 3]] - X[f[:, 1]]); mk = (f[:, 0] >= m) & (f[:, 0] < 3 * m)
    if (fn[mk] * o[f[mk][:, 0] % m]).sum() < 0: f = f[:, ::-1]
    Ln = s[-1] + s[1] - s[0]; vv = np.r_[0, np.cumsum([np.hypot(prof[j + 1][0] - prof[j][0], prof[j + 1][1] - prof[j][1]) for j in range(K - 1)])]; U = np.stack([np.tile(s, K), np.repeat(vv, m)], 1); key = np.zeros(f.shape, int); g = f % m; wr_ = np.ptp(g, axis=1) > m // 2; key[wr_] = g[wr_] < m // 2
    q = attach(C, name, X, f, np.tile(W0, (len(X), 1)), paint, lod, uv=lambda f2, src, V_, A: (U[src] + np.stack([Ln * _k(f2, key, len(src)), 0 * src], 1), np.zeros(len(src), int)), key=key, density=density, attr=dict(z=np.repeat([p[0] / w for p in prof], m), s=np.tile(s, K)), fab=fab, cc=False); u = nz(np.cross(ax, [0, 0, 1.])); v = np.cross(ax, u); th_ = np.arctan2(o @ v, o @ u); i_ = np.argsort(th_); q.ringinfo = (c, ax, u, v, th_[i_], r0[i_] + r, w, sd); return q
def tuck(S, p, rings, gap=.0035):
    """袖の端を袖口の帯の内側へ収める（帯の上下から布がはみ出さない）"""
    def go(V, W, sa):
        X = lbs(V, W, S.M); ch = np.zeros(len(X), bool)
        for q in rings:
            c, ax, u, v, th, r0, w, sd = q.ringinfo; m = ((V[:, 0] > 0) == (sd == 'l')) & (sa > .3); d = X[m] - c; t = d @ ax; rad = d - np.outer(t, ax); th_ = np.arctan2(rad @ v, rad @ u); r = np.linalg.norm(rad, axis=1); lim = np.interp(th_, th, r0, period=2 * np.pi) - gap; k = ss(-w * .42, -w * .30, t); r2 = np.where(r > lim, r * (1 - k) + lim * k, r); t2 = np.minimum(t, w * .34); X[m] = c + np.outer(t2, ax) + rad * (r2 / (r + 1e-9))[:, None]; ch[np.where(m)[0][k > 0]] = True
        V = V.copy(); V[ch] = unlbs(X[ch], W[ch], S.M); return V
    W = p.M2 @ p.W; W /= W.sum(1, keepdims=True); p.hV = go(p.hV, W, p.M2 @ p.at['sa']); p.V = go(p.V, p.W, p.at['sa']); return p
