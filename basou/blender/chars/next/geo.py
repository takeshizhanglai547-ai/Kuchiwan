"""形状処理: 細分割・平滑化・LSCM展開・UV詰め・布シム・簡略化。面はすべて四角形配列（三角は末尾重複）。"""
import json, os, subprocess, tempfile, numpy as np, scipy.sparse as sp, scipy.sparse.linalg as sla
from scipy.spatial import cKDTree
from prev import L, ptr, tri, normals
TMP = os.environ.get('CHAR_TMP', '/tmp/claude-0/s/591176821164/scratchpad/H2')

def edges(f):
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 3]], f[:, [3, 0]]]); e = e[e[:, 0] != e[:, 1]]
    return np.unique(np.sort(e, 1), axis=0)

def compact(f, *attrs):
    u, inv = np.unique(f, return_inverse=True); return inv.reshape(f.shape), u, [a[u] for a in attrs]

def lap(n, f):
    e = edges(f); A = sp.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr()
    d = np.asarray(A.sum(1)).ravel(); d[d == 0] = 1; return sp.diags(1 / d) @ A

def boundary(f):
    """境界頂点と境界辺（向きつき）"""
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 3]], f[:, [3, 0]]]); e = e[e[:, 0] != e[:, 1]]
    n = f.max() + 1; k = np.sort(e, 1); key = k[:, 0] * n + k[:, 1]; u, i, c = np.unique(key, return_index=True, return_counts=True); return e[i[c == 1]]

def loops(f):
    be = boundary(f); nx = {}; [nx.setdefault(int(a), []).append(int(b)) for a, b in be]; out = []
    while nx:
        s = next(iter(nx)); l = [s]; c = nx[s].pop();
        if not nx[s]: del nx[s]
        while c != s and c in nx:
            l.append(c); q = nx[c].pop()
            if not nx[c]: del nx[c]
            c = q
        out.append(l)
    return sorted(out, key=len, reverse=True)

def smooth(v, f, it=1, lam=.5, mask=None, keep_boundary=True):
    A = lap(len(v), f); m = np.ones(len(v)) if mask is None else np.asarray(mask, float).copy(); v = v.copy()
    if keep_boundary:
        b = np.unique(boundary(f)); m[b] = 0
    for _ in range(it): v += (A @ v - v) * lam * m[:, None] if v.ndim > 1 else (A @ v - v) * lam * m
    return v

def subdiv(n, f, cc=False):
    """線形（または Catmull-Clark）細分割。(M, f2) : 新頂点 = M @ 旧頂点。旧頂点が先頭 n 個"""
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 3]], f[:, [3, 0]]]); s = np.sort(e, 1); key = s[:, 0].astype(np.int64) * n + s[:, 1]
    u, idx, inv, cnt = np.unique(key, return_index=True, return_inverse=True, return_counts=True); E = s[idx]; ne = len(E); nf = len(f); deg = E[:, 0] == E[:, 1]
    eid = inv.reshape(4, nf).T; isT = f[:, 2] == f[:, 3]
    r = np.arange(nf); Fm = sp.coo_matrix((np.where(np.tile(isT, 4), np.repeat([1 / 3, 1 / 3, 1 / 6, 1 / 6], nf), .25), (np.tile(r, 4), f.T.ravel())), (nf, n)).tocsr()
    r = np.arange(ne); Em = sp.coo_matrix((np.full(ne * 2, .5), (np.r_[r, r], np.r_[E[:, 0], E[:, 1]])), (ne, n)).tocsr(); Vm = sp.identity(n, format='csr')
    if cc:
        EF = sp.coo_matrix((np.ones(nf * 4), (eid.T.ravel(), np.tile(np.arange(nf), 4))), (ne, nf)).tocsr(); EF.data[:] = np.minimum(EF.data, 1); c = np.asarray(EF.sum(1)).ravel(); inner = c == 2
        Em = sp.diags(np.where(inner, .5, 1.)) @ Em + sp.diags(np.where(inner, .25, 0.)) @ EF @ Fm
        VE = sp.coo_matrix((np.ones(ne * 2), (np.r_[E[:, 0], E[:, 1]], np.r_[np.arange(ne), np.arange(ne)])), (n, ne)).tocsr(); VE = VE @ sp.diags((~deg).astype(float)); k = np.asarray(VE.sum(1)).ravel(); k[k == 0] = 1
        VF = (VE @ EF); VF.data[:] = 1; kf = np.asarray(VF.sum(1)).ravel(); kf[kf == 0] = 1; mid = sp.coo_matrix((np.full(ne * 2, .5), (np.r_[np.arange(ne)] * 2 if False else np.r_[np.arange(ne), np.arange(ne)], np.r_[E[:, 0], E[:, 1]])), (ne, n)).tocsr()
        bnd = np.zeros(n, bool); bnd[E[(~inner) & ~deg].ravel()] = True
        In = sp.diags(1 / k) @ (sp.diags(1 / kf) @ VF @ Fm + 2 * sp.diags(1 / k) @ VE @ mid) + sp.diags((k - 3) / k)
        Vm = sp.diags((~bnd).astype(float)) @ In + sp.diags(bnd.astype(float))
    M = sp.vstack([Vm, Em, Fm]).tocsr(); c = n + ne + np.arange(nf); q = []
    for i in range(4): q.append(np.stack([f[:, i], n + eid[:, i], c, n + eid[:, i - 1]], 1))
    return M, np.concatenate(q)

def unweld(f, key):
    """key: 面×4 の整数。(頂点,key) ごとに頂点を分ける → (f2, src)"""
    k = np.asarray(key); K = f.astype(np.int64) * (int(k.max()) + 1) + k; u, i, inv = np.unique(K, return_index=True, return_inverse=True); return inv.reshape(f.shape), f.ravel()[i]

def components(n, f):
    e = edges(f); A = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)); return sp.csgraph.connected_components(A, directed=False)

def lscm(v, f, up=None):
    """連結成分ごとに LSCM。戻り uv（メートル尺, v上向き）, 成分番号"""
    nc, lab = components(len(v), f); uv = np.zeros((len(v), 2)); t = tri(f)
    for c in range(nc):
        vi = np.where(lab == c)[0]; tt = t[lab[t[:, 0]] == c]
        if len(tt) == 0: continue
        m = np.full(len(v), -1); m[vi] = np.arange(len(vi)); tt = m[tt]; p = v[vi]; n = len(vi)
        a, b, d = p[tt[:, 0]], p[tt[:, 1]], p[tt[:, 2]]; x1 = np.linalg.norm(b - a, axis=1) + 1e-12; ex = (b - a) / x1[:, None]; nn = np.cross(ex, d - a); hh = np.linalg.norm(nn, axis=1) + 1e-14; ar = hh * x1; ey = np.cross(nn / hh[:, None], ex)
        x2 = ((d - a) * ex).sum(1); y2 = ((d - a) * ey).sum(1); w = 1 / np.sqrt(ar)
        W = np.stack([(x2 - x1) + 1j * y2, -x2 - 1j * y2, x1 + 0j], 1) * w[:, None]   # 各頂点の複素係数
        r = np.repeat(np.arange(len(tt)), 3); M = sp.coo_matrix((W.ravel(), (r, tt.ravel())), (len(tt), n)).tocsc()
        i = np.argmax(np.linalg.norm(p - p.mean(0), axis=1)); j = np.argmax(np.linalg.norm(p - p[i], axis=1)); pin = np.array([i, j]); free = np.setdiff1d(np.arange(n), pin)
        z = np.zeros(n, complex); z[j] = np.linalg.norm(p[j] - p[i]); rhs = -M[:, pin] @ z[pin]; A = M[:, free]; AH = A.conj().T
        z[free] = sla.spsolve((AH @ A + sp.identity(len(free)) * 1e-12).tocsc(), AH @ rhs); q = np.stack([z.real, z.imag], 1)
        # 尺を実寸へ、vを上方向へ
        g1, g2 = q[tt[:, 1]] - q[tt[:, 0]], q[tt[:, 2]] - q[tt[:, 0]]; a2 = np.abs(g1[:, 0] * g2[:, 1] - g1[:, 1] * g2[:, 0]).sum(); q *= np.sqrt(ar.sum() / (a2 + 1e-20))
        U = (p @ np.asarray([0, 1, 0.])) if up is None else up[vi]; g = np.linalg.lstsq(np.c_[q, np.ones(n)], U, rcond=None)[0][:2]; an = np.arctan2(g[0], g[1]); R = np.array([[np.cos(an), -np.sin(an)], [np.sin(an), np.cos(an)]]); q = q @ R.T
        uv[vi] = q - q.min(0)
    return uv, lab

def arap(X, f, uv, it=14):
    """実寸（縦横の伸び）を保つ平面化。X: 元の形, uv: 初期値"""
    import scipy.sparse.linalg as sl
    t = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]]); a, b, c = X[t[:, 0]], X[t[:, 1]], X[t[:, 2]]; ar = np.linalg.norm(np.cross(b - a, c - a), axis=1); k = (ar > 1e-10) & (t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2]); t, a, b, c = t[k], a[k], b[k], c[k]
    e = b - a; l = np.linalg.norm(e, axis=1); x = ((c - a) * e).sum(1) / l; y = np.linalg.norm(c - a - e * (x / l)[:, None], axis=1); P = np.stack([np.zeros((len(t), 2)), np.stack([l, 0 * l], 1), np.stack([x, y], 1)], 1)
    cot = []
    for i in range(3): u, v = P[:, (i + 1) % 3] - P[:, i], P[:, (i + 2) % 3] - P[:, i]; cot.append((u * v).sum(1) / (np.abs(u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]) + 1e-14))
    n = len(uv); I, J, Wt, D = [], [], [], []
    for i in range(3): j, h = (i + 1) % 3, (i + 2) % 3; I.append(t[:, i]); J.append(t[:, j]); Wt.append(np.clip(cot[h], .05, 8)); D.append(P[:, i] - P[:, j])
    sg = np.sign((uv[t[:, 1], 0] - uv[t[:, 0], 0]) * (uv[t[:, 2], 1] - uv[t[:, 0], 1]) - (uv[t[:, 2], 0] - uv[t[:, 0], 0]) * (uv[t[:, 1], 1] - uv[t[:, 0], 1])); s0 = 1 if sg.sum() > 0 else -1; D = [d * [1, s0] for d in D]
    ii, jj, ww = map(np.concatenate, (I, J, Wt)); L = sp.coo_matrix((np.r_[-ww, -ww, ww, ww], (np.r_[ii, jj, ii, jj], np.r_[jj, ii, ii, jj])), (n, n)).tocsc(); dg = L.diagonal(); lu = sl.splu(L + sp.diags(1e-6 * dg.mean() + (dg == 0) * 1.)); q = uv.copy()
    for _ in range(it):
        S = sum((w[:, None, None] * d[:, :, None] * (q[i] - q[j])[:, None, :]) for i, j, w, d in zip(I, J, Wt, D)); th = np.arctan2(S[:, 0, 1] - S[:, 1, 0], S[:, 0, 0] + S[:, 1, 1]); cs, sn = np.cos(th), np.sin(th); B = np.zeros((n, 2))
        for i, j, w, d in zip(I, J, Wt, D): r = np.stack([d[:, 0] * cs - d[:, 1] * sn, d[:, 0] * sn + d[:, 1] * cs], 1) * w[:, None]; np.add.at(B, i, r); np.add.at(B, j, -r)
        q = lu.solve(B + 1e-6 * dg.mean() * q)
    return q
def unfold(uv, f, it=300, fix=None):
    """裏返った三角形の周囲だけUVを緩めて折れを消す"""
    t = tri(f); n = len(uv); A = lap(n, f); uv = uv.copy(); m0 = np.zeros(n, bool)
    for k in range(it):
        a, b = uv[t[:, 1]] - uv[t[:, 0]], uv[t[:, 2]] - uv[t[:, 0]]; d = a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]; bad = d < 1e-9 if np.median(d) > 0 else d > -1e-9
        if not bad.any(): break
        m = np.zeros(n); m[t[bad].ravel()] = 1; m = (A @ m > 0) | (m > 0); m0 |= m
        if fix is not None: m0 &= ~fix
        uv[m0] += ((A @ uv - uv) * .8)[m0]
    return uv, int(bad.sum())

def pack(isl, W=1.0, pad=.006):
    """isl: [(w,h)] を正方 W に詰める（スカイライン, 90度回転可）。戻り scale, [(x,y,rot)]"""
    def attempt(s):
        sky = [(0., 0., W)]; out = [None] * len(isl)
        for i in sorted(range(len(isl)), key=lambda i: -max(isl[i])):
            best = None
            for rot in (0, 1):
                w, h = isl[i][::-1] if rot else isl[i]; w = w * s + pad; h = h * s + pad
                if w > W: continue
                for x0, _, _ in sky:
                    for x in (x0,):
                        if x + w > W + 1e-9: continue
                        y = max(b for a, b, c in sky if a < x + w - 1e-9 and a + c > x + 1e-9)
                        if y + h <= W + 1e-9 and (best is None or (y + h, x) < best[0]): best = ((y + h, x), x, y, w, h, rot)
            if best is None: return None
            _, x, y, w, h, rot = best; out[i] = (x + pad / 2, y + pad / 2, rot); ns = []
            for a, b, c in sky:
                if a + c <= x + 1e-9 or a >= x + w - 1e-9: ns.append((a, b, c)); continue
                if a < x: ns.append((a, b, x - a))
                if a + c > x + w: ns.append((x + w, b, a + c - x - w))
            ns.append((x, y + h, w)); sky = sorted(ns)
        return out
    lo, hi = 0, 10.; best = None
    for _ in range(26):
        m = (lo + hi) / 2; r = attempt(m)
        if r: lo, best = m, r
        else: hi = m
    return lo, attempt(lo) or best

def ao(v, n, t, nd=96, sm=700, bias=.004):
    i = np.arange(nd) + .5; ph = np.arccos(1 - 2 * i / nd); th = np.pi * (1 + 5 ** .5) * i; D = np.stack([np.cos(th) * np.sin(ph), np.cos(ph), np.sin(th) * np.sin(ph)], 1)
    k = np.ascontiguousarray; V, N, I, DD = k(v, np.float32), k(n, np.float32), k(t, np.int32), k(D, np.float32); o = np.zeros(len(v), np.float32)
    import ctypes as C; L.aomap(len(V), ptr(V), ptr(N), len(I), ptr(I), nd, ptr(DD), sm, C.c_float(bias), ptr(o)); return o

def cloth(v, f, bv, bt, thick=.004, pin=None, grow=1.0, stretch=1.0, shear=.35, bend=.12, steps=90, iters=14, g=5.0, damp=.985, target=0.0, rest=None, seed=1):
    """v,f をPBDで垂らす。bv,bt=衝突体。grow=余り布の割合（>1でしわが寄る）。pin=固定頂点(bool) or 引き係数"""
    n = len(v); e1 = edges(f); dg = np.concatenate([f[:, [0, 2]], f[:, [1, 3]]]); dg = dg[dg[:, 0] != dg[:, 1]]
    A = sp.coo_matrix((np.ones(len(e1) * 2), (np.r_[e1[:, 0], e1[:, 1]], np.r_[e1[:, 1], e1[:, 0]])), (n, n)).tocsr(); bd = []
    # 曲げ: 面を2つ挟んだ対向頂点
    B = (A @ A).tocoo(); m = (B.row < B.col) & (B.data == 1); bd = np.stack([B.row[m], B.col[m]], 1)
    r0 = v if rest is None else rest; ln = lambda e: np.linalg.norm(r0[e[:, 0]] - r0[e[:, 1]], axis=1); gr = np.broadcast_to(grow, (n,)); ge = lambda e: (gr[e[:, 0]] + gr[e[:, 1]]) / 2
    E = np.concatenate([e1, dg, bd]); R = np.concatenate([ln(e1) * ge(e1), ln(dg) * ge(dg), ln(bd) * ge(bd) * .995]); K = np.concatenate([np.full(len(e1), stretch), np.full(len(dg), shear), np.full(len(bd), bend)])
    # 拘束の順序を混ぜて偏りを減らす
    o = np.random.default_rng(seed).permutation(len(E)); E, R, K = E[o], R[o], K[o]; k = np.ascontiguousarray; x = k(v, np.float32).copy(); p = x.copy()
    x += np.random.default_rng(seed).normal(0, 1, x.shape).astype(np.float32) * 4e-4
    w = np.ones(n, np.float32); kt = np.full(n, target, np.float32)
    if pin is not None: w[np.asarray(pin) >= 1] = 0
    if pin is not None and np.asarray(pin).dtype != bool: kt = np.maximum(kt, np.where(pin < 1, pin, 0)).astype(np.float32)
    tg = k(v, np.float32).copy(); bn = normals(bv, bt); T = cKDTree(bv); th = k(np.broadcast_to(thick, (n,)), np.float32); E = k(E, np.int32); R = k(R, np.float32); K = k(K, np.float32)
    import ctypes as C; fl = C.c_float; every = 3
    for s in range(0, steps, every):
        d, i = T.query(x, k=3); wi = 1 / (d + 1e-4); wi /= wi.sum(1, keepdims=True); cn = (bn[i] * wi[..., None]).sum(1); cn /= np.linalg.norm(cn, axis=1, keepdims=True) + 1e-12; cp = (bv[i] * wi[..., None]).sum(1)
        far = d[:, 0] > .12; cp[far] -= cn[far] * 1.0
        cp, cn = k(cp, np.float32), k(cn, np.float32)
        L.pbd(n, ptr(x), ptr(p), ptr(w), len(E), ptr(E), ptr(R), ptr(K), ptr(cp), ptr(cn), ptr(th), ptr(tg), ptr(kt), every, iters, fl(g), fl(damp))
    return x.astype(float)

def push_out(v, bv, bt, d, it=3):
    bn = normals(bv, bt); T = cKDTree(bv); v = v.copy()
    for _ in range(it):
        _, i = T.query(v); h = ((v - bv[i]) * bn[i]).sum(1); m = h < d; v[m] += (bn[i] * (np.broadcast_to(d, h.shape) - h)[:, None])[m]
    return v

def simplify(meshes):
    """meshes: [dict(v,t,attr(n×k),aw[k],lock,targets)] → [[idx,...],...]"""
    j = []; d = tempfile.mkdtemp(dir=TMP)
    for i, m in enumerate(meshes):
        p = f'{d}/{i}_'; at = np.asarray(m['attr'], np.float32); np.asarray(m['v'], np.float32).tofile(p + 'v'); np.asarray(m['t'], np.uint32).tofile(p + 'i'); at.tofile(p + 'a'); np.asarray(m['lock'], np.uint8).tofile(p + 'l')
        j.append(dict(pos=p + 'v', idx=p + 'i', attr=p + 'a', lock=p + 'l', stride=at.shape[1], weights=[float(x) for x in m['aw']], targets=[int(x) for x in m['targets']]))
    json.dump(j, open(d + '/j.json', 'w')); subprocess.check_call(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'simp.mjs'), d + '/j.json']); o = json.load(open(d + '/j.json.out'))
    subprocess.call(['rm', '-rf', d]); return [[np.array(r['idx'], int).reshape(-1, 3) for r in m] for m in o]
