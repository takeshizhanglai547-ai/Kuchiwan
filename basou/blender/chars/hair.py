"""髪: 頭皮からずらした帽子状シェル＋アルファ束カード＋団子"""
import numpy as np, geo
from core import Part
from human import BI
import paint as PT
from paint import ss
from prev import normals, tri

LINE = dict(  # θ(度) → 生え際の高さ（基準頭部 dm）
    normal=[(0, 7.93), (25, 7.93), (42, 7.80), (52, 7.55), (62, 7.42), (70, 7.10), (78, 7.10), (84, 7.42), (97, 7.40), (105, 7.12), (114, 6.88), (128, 6.66), (150, 6.50), (180, 6.42)],
    ume=[(0, 7.92), (12, 7.95), (26, 8.05), (38, 7.98), (48, 7.70), (57, 7.44), (64, 7.32), (71, 7.08), (78, 7.10), (84, 7.42), (97, 7.40), (105, 7.12), (114, 6.88), (128, 6.66), (150, 6.50), (180, 6.42)],
    male=[(0, 7.92), (22, 7.95), (38, 7.90), (47, 7.60), (56, 7.52), (66, 7.18), (76, 7.18), (83, 7.45), (97, 7.43), (105, 7.18), (114, 6.96), (128, 6.80), (150, 6.68), (180, 6.60)],
    recede=[(0, 8.12), (18, 8.12), (32, 8.22), (44, 7.85), (54, 7.55), (66, 7.2), (76, 7.18), (83, 7.45), (97, 7.43), (105, 7.16), (114, 6.94), (128, 6.76), (150, 6.62), (180, 6.54)],
    bald=[(0, 9), (55, 9), (62, 7.62), (70, 7.25), (78, 7.22), (84, 7.45), (97, 7.43), (105, 7.16), (114, 6.94), (128, 6.76), (150, 6.62), (180, 6.54)],
    low=[(0, 7.80), (25, 7.80), (42, 7.70), (52, 7.45), (62, 7.25), (70, 6.95), (78, 6.95), (84, 7.35), (97, 7.36), (105, 7.05), (114, 6.80), (128, 6.58), (150, 6.42), (180, 6.34)])

def field(kind):
    t, y = np.array(LINE[kind], float).T
    def f(b):
        th = np.degrees(np.abs(np.arctan2(b[:, 0], b[:, 2] - .45))); yl = np.interp(th, t, y); s = b[:, 1] - yl
        if kind == 'bald': s = np.minimum(s, (7.95 + .1 * ss(110, 180, th)) - b[:, 1])
        s = s + (.050 * PT.noise(b * [1, .35, 1], 4.3, 77) + .022 * PT.noise(b * [1, .35, 1], 11., 78)) * ss(.6, .2, np.abs(s))   # 生え際の自然な乱れ
        return s * ss(5.9, 6.2, b[:, 1]) - (b[:, 1] < 6.0)
    return f

def headmap(H):
    f, _ = H.island('head'); u = np.unique(f); u = u[H.Pb[u, 1] > 7.6]; A = np.c_[H.Pb[u], np.ones(len(u))]; M = np.linalg.lstsq(A, H.V[u], rcond=None)[0]; return lambda p: np.c_[np.atleast_2d(np.asarray(p, float)), np.ones(len(np.atleast_2d(p)))] @ M

def cap(H, S, thick, lod, lump=0.0, pole=(0, 8.4, -.1), curl=0, density=.55, extra=None, minfield=-.06, freq=46, taper=.22):
    """thick(b,field)→ 厚み[m]"""
    fn = S['scalp']; f, _ = H.island('head'); Pb = H.Pb; s = fn(Pb); fm = f[(s[f] > minfield).all(1) | ((s[f] > 0).any(1))]; ear = (np.abs(Pb[fm].mean(1)[:, 0]) > .80) & (Pb[fm].mean(1)[:, 1] < 7.5); fm = fm[~ear]; hm = headmap(H); c = hm([0, 7.55, .35])[0]
    fc, used, (V, W, B) = geo.compact(fm, H.V, H.W, Pb); sv = fn(B); M, hf = geo.subdiv(len(V), fc, True); hv = M @ V; hb = M @ B; hs = fn(hb); N = normals(hv, tri(hf)); T = thick(hb, hs) * ss(-.02, taper, hs) - .0028 * ss(.03, -.05, hs)
    if lump: T = T + lump * (.5 + PT.fbm(hv, 42, 2, 5)) * ss(.0, .25, hs)
    # 外向きに膨らませる方向はならした法線
    N2 = geo.smooth(N, hf, 6, .5, keep_boundary=False); N2 /= np.linalg.norm(N2, axis=1, keepdims=True); hi = hv + N2 * T[:, None]
    if extra is not None: hi = extra(hi, hb, hs, hm)
    S['hs'] = dict(c=c, pole=hm(pole)[0] - c, curl=curl, freq=freq); Wh = np.zeros_like(W); Wh[:, BI['head']] = 1; low = ss(6.95, 6.6, B[:, 1])[:, None]; Wh = W * low + Wh * (1 - low)
    p = Part('hair', V, fc, Wh, PT.hair, lod, hi=hi, attr=dict(edge=np.ones(len(V))), density=density); S['_cap'] = (hi, hf, hb, hs); return p

def bun(H, S, at, r, lod, squash=(1, 1, .75), density=.6, name='bun'):
    """お団子。at: 基準頭部 dm"""
    hm = headmap(H); c = hm(at)[0]; hc = hm([0, 7.55, .35])[0]; ax = c - hc; ax /= np.linalg.norm(ax); nu, nv = 16, 9; v = []; e1 = np.cross(ax, [1, 0, 0]); e1 /= np.linalg.norm(e1); e2 = np.cross(ax, e1)
    for j in range(nv):
        ph = np.pi * (j / (nv - 1)) * .86
        for i in range(nu):
            th = 2 * np.pi * i / nu; tw = 1 + .06 * np.sin(3 * th + ph * 3); v.append(c + r * tw * (np.sin(ph) * (np.cos(th) * e1 * squash[0] + np.sin(th) * e2 * squash[1]) + np.cos(ph) * ax * squash[2]))
    f = [[j * nu + i, j * nu + (i + 1) % nu, (j + 1) * nu + (i + 1) % nu, (j + 1) * nu + i] for j in range(nv - 1) for i in range(nu)]; f = np.array(f)[:, ::-1]; v = np.array(v); W = np.zeros((len(v), len(BI))); W[:, BI['head']] = 1
    if (normals(v, tri(f)) * (v - c)).sum() < 0: f = f[:, ::-1]
    k = np.repeat((np.arange(nv - 1) >= 0).astype(int), nu); S2 = dict(S); S2['hs'] = dict(c=c - ax * r * .3, pole=ax, curl=0, freq=16)
    def pt(x, V):
        q = dict(V); q['hs'] = S2['hs']; a, b, _ = PT._pol(x.P, S2['hs']['c'], ax); x2 = x; r_ = PT.hair(x2, q); sp = np.sin(a * 3 + b * 5); r_['h'] = r_['h'] + sp * 9e-4; r_['col'] = r_['col'] * (1 - .28 * ss(.6, 1, np.abs(np.sin((a * 3 + b * 5) / 2 + .8)))[:, None]); return r_
    return Part(name, v, f, W, pt, lod, cc=True, density=density, key=lambda V, ff, at: _wrapkey(ff, nu), uv=None)
def _wrapkey(f, nu): k = np.zeros(f.shape, int); m = f % nu; w = np.ptp(m, axis=1) > nu // 2; k[w] = (m[w] < nu // 2); return k

def cards(H, S, pts, dirs, nrms, L, Wd, lod, seg=3, curlk=.0, density=.12, seed=1, lift=.4, droop=.3, wbone='head'):
    """根元 pts から dirs へ伸びる束"""
    r = np.random.default_rng(seed); v, f, uv = [], [], []
    L = np.broadcast_to(L, (len(pts),))
    for p, d, n, L_ in zip(pts, dirs, nrms, L):
        l = L_ * r.uniform(.7, 1.25); w = Wd * r.uniform(.8, 1.2); s = np.cross(d, n); s /= np.linalg.norm(s) + 1e-9; b = len(v); o = p - n * .002; dd = d / np.linalg.norm(d) + n * lift * r.uniform(.5, 1.3) + s * r.uniform(-.35, .35)
        for k in range(seg + 1):
            t = k / seg; ww = w * (1 - .55 * t * t); v += [o - s * ww / 2, o + s * ww / 2]; uv += [(0, t), (1, t)]; dd = dd / np.linalg.norm(dd); o = o + dd * l / seg; dd = dd + np.array([0, -1, 0]) * droop / seg - n * lift * 1.1 / seg + s * curlk * r.uniform(-1, 1)
        for k in range(seg): f.append([b + 2 * k, b + 2 * k + 1, b + 2 * k + 3, b + 2 * k + 2])
    v = np.array(v); W = np.zeros((len(v), len(BI))); W[:, BI[wbone]] = 1; f = np.array(f)
    p = Part('cards', v, f, W, PT.cards, (len(f) * 2, 0), uv=np.array(uv, float), sub=False, density=density, trans=True); p.lab[:] = 0
    # 両面: 裏面も出すため法線は外向きに統一（材質は doubleSided）
    n = np.repeat(np.asarray(nrms), 2 * (seg + 1), 0)[p.src] if len(p.src) == len(v) else None
    if n is not None: p.N = n * .8 + p.N * .2; p.N /= np.linalg.norm(p.N, axis=1, keepdims=True); p.hN = p.N[p.mp] if len(p.mp) != len(p.N) else p.N
    p.fixed = True; return p

def scatter(S, cond, n, seed=3):
    """cap 表面から条件に合う点を選ぶ → 位置, 法線, 基準座標"""
    hi, hf, hb, hs = S['_cap']; N = normals(hi, tri(hf)); m = np.where(cond(hb, hs))[0]; r = np.random.default_rng(seed); o = []; pool = r.permutation(m); md = 0
    if len(pool) == 0: return np.zeros((0, 3)), np.zeros((0, 3)), np.zeros((0, 3))
    sel = [pool[0]]; d = np.linalg.norm(hi[pool] - hi[pool[0]], axis=1)
    while len(sel) < min(n, len(pool)): i = np.argmax(d * r.uniform(.8, 1, len(d))); sel.append(pool[i]); d = np.minimum(d, np.linalg.norm(hi[pool] - hi[pool[i]], axis=1))
    return hi[sel], N[sel], hb[sel]
def flow(S, p, n, sign=1):
    """極へ向かう/離れる接線方向"""
    a = S['hs']['pole'] / np.linalg.norm(S['hs']['pole']); d = np.tile(a, (len(p), 1)) * -sign; d -= n * (d * n).sum(1, keepdims=True); return d / (np.linalg.norm(d, axis=1, keepdims=True) + 1e-9)

# ==== 髪束カード（頭皮の上を流れに沿って伸ばす帯の重なり）================================
TILE = dict(slab=(.004, .216), mid=(.236, .406), thin=(.426, .556), wisp=(.576, .656), fly=(.676, .716), curl=(.736, .846), dense=(.866, .996))
from functools import lru_cache
@lru_cache(None)
def hairtex(R=1024):
    """全員共通の髪の絵。R=明るさ, G=毛ごとの乱数, B=濃さ(根元と毛先で薄れる), A=覆い。上=根元 下=毛先"""
    from scipy.ndimage import gaussian_filter1d as g1
    ss_ = 2; W = R * ss_; r = np.random.default_rng(7); L = np.zeros((R, W), np.float32); I = np.full((R, W), .5, np.float32); A = np.zeros((R, W), np.float32); Q = np.ones((R, W), np.float32); v = np.linspace(0, 1, R)
    def sway(k, a): q = g1(r.standard_normal((R + 400)), 90 / k)[200:-200]; return q / (np.abs(q).max() + 1e-9) * a
    def tile(u0, u1, n, wd, tip, clump, sw, root=.0, dense=False, tube=0.):
        x0, x1 = u0 * W, u1 * W; w = x1 - x0; nc = max(2, int(n / 9)); cc = np.sort(r.uniform(.12, .88, nc)); csw = [sway(1, sw) for _ in range(nc)]; cl = r.uniform(.74, 1.16, nc)
        for i in range(n):
            u = r.uniform(.03, .97) if dense or n > 200 else .03 + .94 * r.beta(1.7, 1.7); c = np.argmin(np.abs(cc - u) + r.uniform(0, .06, nc)); end = 1.02 if dense else np.clip(1 - tip * r.power(1.6) * (1 + 1.0 * abs(u - .5)), .25, .985); st = root * r.uniform(0, 1); k = clump * r.uniform(.3, 1); uu = u + (cc[c] - u) * k * v ** 1.8 + csw[c] * v + sway(2.2, .018) * v ** .5; X = x0 + np.clip(uu, .015, .985) * w; hw = wd * ss_ * r.uniform(.6, 1.25) * np.clip((end - v) / (.30 if not dense else 1e-3), 0, 1) ** .6 * (1 if dense else np.clip((v - st) / .10, 0, 1) ** .7); z = i / n; lum = (.42 + .48 * z) * r.uniform(.70, 1.24) * cl[c]; lum = lum if not tube else (.70 + .14 * z) * r.uniform(.84, 1.12) * (1 - tube * (2 * uu - 1) ** 2); idr = np.clip(r.beta(1.3, 1.3), 0, 1); band = 1 + .05 * sway(5, 1)
            m = (v < end) & (v >= st); so = np.ones(R) if dense else np.clip((v - st) / .15, .12, 1) * np.clip((end - v) / .26, .30, 1)
            for dx in range(-int(wd * ss_ * 1.4) - 1, int(wd * ss_ * 1.4) + 2):
                xi = np.floor(X).astype(int) + dx; q = (xi + .5 - X) / np.maximum(hw, 1e-3); ok = m & (np.abs(q) < 1) & (xi >= x0) & (xi < x1); y = np.nonzero(ok)[0]; xx = xi[ok]; L[y, xx] = (lum * band * (1 - .38 * q * q))[ok]; I[y, xx] = idr; A[y, xx] = 1; Q[y, xx] = so[y]
    tile(*TILE['slab'], 270, 1.45, .34, .45, .05, .20); tile(*TILE['mid'], 135, 1.4, .5, .55, .07, .26); tile(*TILE['thin'], 56, 1.3, .6, .6, .10, .34); tile(*TILE['wisp'], 16, 1.2, .6, .55, .16, .30); tile(*TILE['fly'], 3, 1.15, .4, .2, .25); tile(*TILE['curl'], 150, 1.05, .42, .55, .09, .20, tube=.55); tile(*TILE['dense'], 300, 1.7, 0, .25, .02, dense=True)
    # パーマの下地用: 縮れ毛を真上から見た絵（v .50〜1）
    x0, x1 = int(TILE['dense'][0] * W), int(TILE['dense'][1] * W); w_, h_ = x1 - x0, R // 2; cl, ci = np.full((h_, w_), .16, np.float32), np.full((h_, w_), .5, np.float32); nb = 420
    for i in range(nb):
        cx, cy, rad = r.uniform(0, w_), r.uniform(0, h_), r.uniform(9, 21); a0, sp, ph = r.uniform(0, 6.28), r.uniform(3.2, 6.0), r.uniform(.5, 1.0); asp = r.uniform(.55, 1.); z = i / nb; tw = r.uniform(0, 3.14)
        for j in range(9):
            t = np.linspace(0, 1, 70); q = rad * (1 - .055 * j) * (1.05 - .45 * t); th = a0 + sp * t; X = np.cos(th) * q; Y = np.sin(th) * q * asp; X, Y = X * np.cos(tw) - Y * np.sin(tw), X * np.sin(tw) + Y * np.cos(tw); px = np.floor(cx + X * ss_).astype(int) % w_; py = np.floor(cy + Y).astype(int) % h_; lu = (.30 + .62 * z) * ph * r.uniform(.72, 1.22) * (.62 + .38 * np.cos(th - 1.2)); cl[py, px] = lu; cl[py, (px + 1) % w_] = lu; ci[py, px] = ci[py, (px + 1) % w_] = r.beta(1.3, 1.3)
    L[R - h_:, x0:x1], I[R - h_:, x0:x1], A[R - h_:, x0:x1], Q[R - h_:, x0:x1] = cl, ci, 1, 1
    a = A.reshape(R, R, ss_).mean(2); d = np.maximum(A.reshape(R, R, ss_).sum(2), 1e-3); l = (L * A).reshape(R, R, ss_).sum(2) / d; i = (I * A).reshape(R, R, ss_).sum(2) / d; so = (Q * A).reshape(R, R, ss_).sum(2) / d
    from scipy.ndimage import distance_transform_edt as edt
    ix = edt(a <= 0, return_distances=False, return_indices=True); l, i, so = l[ix[0], ix[1]], i[ix[0], ix[1]], so[ix[0], ix[1]]; return (np.dstack([l, i, so, a]).clip(0, 1) * 255 + .5).astype(np.uint8)

@lru_cache(None)
def earverts():
    """耳の頂点（耳を開くターゲットと耳たぶのターゲットで動く点）"""
    import mh; o = []
    for s in 'lr': i, d = mh.target(f'ears/{s}-ear-wing-incr'); m = np.linalg.norm(d, axis=1); o += [i[m > .04 * m.max()], mh.target(f'ears/{s}-ear-lobe-incr')[0]]
    return np.unique(np.concatenate(o))

class Scalp:
    """髪を生やす面。耳を除いた頭＋首"""
    def __init__(s, H, S):
        from scipy.spatial import cKDTree
        f, _ = H.island('head'); e0 = np.zeros(len(H.V)); e0[earverts()] = 1; fc, used, (V, B, W, E) = geo.compact(f, H.V, H.Pb, H.W, e0); A = geo.lap(len(V), fc); E = np.clip(np.maximum(E, (A @ E) * 1.5), 0, 1); m = E > .2; V0 = V.copy(); V, B = V.copy(), B.copy()
        for _ in range(500): V[m] = (A @ V)[m]; B[m] = (A @ B)[m]
        out = np.linalg.norm(V0 - V, axis=1) * E; q = cKDTree(V); dd, ii = q.query(V0[m], k=6); lift = np.zeros(len(V)); np.maximum.at(lift, ii.ravel(), np.repeat(((V0[m] - V[ii[:, 0]]) * np.sign(V[m, :1]) * [1, 0, 0]).sum(1).clip(0), 6))
        for _ in range(4): lift = np.maximum(lift, (A @ lift) * .98)
        for _ in range(6): lift = lift + ((A @ lift) - lift) * .5
        M, hf = geo.subdiv(len(V), fc, True); V, B, E, lift = M @ V, M @ B, M @ E, M @ lift; M2, _ = geo.subdiv(len(W), fc, False); W = M2 @ W; g = hf; N = geo.smooth(normals(V, tri(hf)), hf, 5, .5, keep_boundary=False); N /= np.linalg.norm(N, axis=1, keepdims=True); u = np.unique(g); s.V, s.N, s.B, s.W, s.E, s.lift = V[u], N[u], B[u], W[u], E[u], lift[u]; s.T = cKDTree(s.V); s.f = S['scalp']; s.S = S; s.s = s.f(s.B); s.H = H; s.hm = headmap(H); s.R = np.random.default_rng(S.get('seed', 1) + 100)
        t = tri(g); m = np.full(len(V), -1); m[u] = np.arange(len(u)); s.t = m[t]; s.te = s.E[s.t].max(1); s.tb = s.B[s.t].mean(1); s.ts = s.f(s.tb); s.ta = np.linalg.norm(np.cross(s.V[s.t[:, 1]] - s.V[s.t[:, 0]], s.V[s.t[:, 2]] - s.V[s.t[:, 0]]), axis=1); s.hat = S.get('hat')
    def foot(s, p):
        sh = p.shape[:-1]; q = p.reshape(-1, 3); d, i = s.T.query(q, k=5); w = 1 / (d ** 2 + 4e-7); w /= w.sum(1, keepdims=True); k = lambda A: (A[i] * w[..., None]).sum(1); n = k(s.N); n /= np.linalg.norm(n, axis=1, keepdims=True); o = k(s.V); h = ((q - o) * n).sum(1); s.fe = (s.E[i] * w).sum(1).reshape(sh); s.fl = (s.lift[i] * w).sum(1).reshape(sh); return n.reshape(*sh, 3), h.reshape(sh), k(s.B).reshape(*sh, 3), k(s.W).reshape(*sh, -1)
    def roots(s, n, cond, dens=None):
        """条件に合う面から、ほぼ等間隔に n 点"""
        m = np.where(cond(s.tb, s.ts) & (s.te < .45))[0]
        if len(m) == 0 or n <= 0: return np.zeros((0, 3))
        w = s.ta[m] * (1 if dens is None else dens(s.tb[m], s.ts[m])); r = s.R; k = r.choice(m, min(n * 7, 9000), p=w / w.sum()); a, b = r.random((2, len(k))); q = a + b > 1; a[q], b[q] = 1 - a[q], 1 - b[q]; T = s.V[s.t[k]]; p = T[:, 0] + (T[:, 1] - T[:, 0]) * a[:, None] + (T[:, 2] - T[:, 0]) * b[:, None]; sc = 1 / np.sqrt(np.ones(len(k)) if dens is None else np.clip(dens(s.tb[k], s.ts[k]), .05, None)); d = np.full(len(p), 9.); o = [0]
        for _ in range(n - 1): d = np.minimum(d, np.linalg.norm(p - p[o[-1]], axis=1)); o.append(int(np.argmax(d / sc)))
        return p[o]
    def grow(s, p, L, seg, dirf, height, stiff=.35, hug=.9, d0=None, stop=None, free=0., grav=0., ear=.9, over=0.):
        """根元 p から長さ L。dirf(p,n,b,t)=進みたい向き, height(t,b)=頭皮からの高さ。free>0 で頭から離れて垂れる"""
        n, h, b, _ = s.foot(p); L = np.broadcast_to(L, (len(p),)).astype(float); d = dirf(p, n, b, 0.) if d0 is None else d0; d = d / (np.linalg.norm(d, axis=1, keepdims=True) + 1e-9); P = [p - n * .0008]; q = p.copy(); al = np.ones(len(p))
        for k in range(seg):
            t = (k + 1) / seg; w = dirf(q, n, b, t); w = w + np.array([0, 1., 0]) * (ear * ss(.05, .6, s.fe) * ss(6.75, 7.1, b[:, 1]))[:, None] * np.linalg.norm(w, axis=1, keepdims=True); w = w / (np.linalg.norm(w, axis=1, keepdims=True) + 1e-9); d = d * stiff + w * (1 - stiff); d[:, 1] -= grav * t; d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9; step = L / seg * al; q = q + d * step[:, None]; n, h, b, _ = s.foot(q); ht = height(t, b) + over * s.fl; lo = h < ht; k_ = np.where(lo, 1., hug * (1 - free * PT.ss(.0, .025, h - ht) * PT.ss(7.35, 6.9, b[:, 1]))); q = q + n * ((ht - h) * k_)[:, None]
            if stop is not None: al = al * stop(q)
            P.append(q.copy())
        return np.stack(P, 1)
    def cards(s, P, width, tile, layer=1., root=.55, jit=.12, roll=.25, round_=.45, taper=.35, nmix=.8, own=None, vr=(0, 1), alpha=0., shade=None, bone=None, skin=None):
        """P (m,k,3) の中心線 → 帯。layer: 層の明るさ, root: 根元の暗さ"""
        m, k = P.shape[:2]
        if m == 0: return None
        r = s.R; n, h, b, W = s.foot(P); T = np.gradient(P, axis=1); T /= np.linalg.norm(T, axis=2, keepdims=True) + 1e-9; sd = np.cross(T, n); sd /= np.linalg.norm(sd, axis=2, keepdims=True) + 1e-9; a = r.normal(0, roll, m)[:, None, None]; nn = np.cross(sd, T); sdr = sd * np.cos(a) + nn * np.sin(a); t = np.linspace(0, 1, k); w = np.broadcast_to(width, (m,))[:, None] * r.uniform(.8, 1.2, m)[:, None] * (1 - taper * t ** 2)[None]; E = sdr * (w / 2)[..., None]; v = np.stack([P - E, P + E], 2).reshape(-1, 3); nb = n * nmix + nn * np.sign((nn * n).sum(2, keepdims=True)) * (1 - nmix); N = np.stack([nb - sd * round_, nb + sd * round_], 2).reshape(-1, 3); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
        tl = [tile] if isinstance(tile, str) else list(tile); ti = r.integers(0, len(tl), m); u0 = np.array([TILE[tl[i]][0] for i in ti]); u1 = np.array([TILE[tl[i]][1] for i in ti]); fl = r.random(m) < .5; u0, u1 = np.where(fl, u1, u0), np.where(fl, u0, u1); vv = vr[0] + (vr[1] - vr[0]) * t; uv = np.stack([np.stack([np.repeat(u0[:, None], k, 1), np.tile(vv, (m, 1))], 2), np.stack([np.repeat(u1[:, None], k, 1), np.tile(vv, (m, 1))], 2)], 2).reshape(-1, 2)
        ao = (root + (1 - root) * PT.ss(0, .45, t))[None] * layer * r.uniform(1 - jit, 1 + jit, m)[:, None]
        if shade is not None: ao = ao * shade(b, h)
        ao = np.repeat(np.clip(ao, 0, 1).reshape(-1), 2); c = np.stack([ao, ao, ao, np.full(len(ao), alpha)], 1)
        if own is not None: c[:, :3] = PT.C(own)[None] * ao[:, None]
        if skin: lum = PT.C(s.S.get('hair2', s.S['hair'])).mean(); lum = float(ss(.25, .8, lum)); q = np.tile(np.repeat(1 - ss(.0, skin * (.30 + .70 * lum), t), 2), m) * (.42 + .50 * lum); c[:, :3] = c[:, :3] * (1 - q[:, None]) + PT.C(s.S['tone'])[None] * .93 * q[:, None]; c[:, 3] = np.maximum(c[:, 3], q)
        i = np.arange(m)[:, None] * 2 * k + np.arange(k - 1)[None] * 2; i = i.ravel(); tr = np.concatenate([np.stack([i, i + 1, i + 3], 1), np.stack([i, i + 3, i + 2], 1)]); Wh = np.repeat(W.reshape(m * k, -1), 2, 0); hd = np.zeros_like(Wh); hd[:, BI['head']] = 1; g = np.repeat(PT.ss(6.95, 6.5, b[..., 1]).ravel(), 2)[:, None] * .7; Wh = hd * (1 - g) + Wh * g; return dict(v=v, n=N, uv=uv, t=tr, tan=np.repeat(T.reshape(-1, 3), 2, 0), col=c, w=Wh)
    def shell(s, thick, tri_target, cond=lambda b, q: q > .0, layer=.42, tw=9., pole=(0, 8.6, 0), curly=False, fade=None):
        """密な下地（隙間から頭皮が透けないように）。髪の色の暗い殻"""
        m = cond(s.B, s.s)[s.t].all(1); t = s.t[m]; u, inv = np.unique(t, return_inverse=True); t = inv.reshape(-1, 3); q = s.s[u]; V = s.V[u] + s.N[u] * (thick(s.B[u], q))[:, None]; o = geo.simplify([dict(v=V, t=t, attr=s.N[u], aw=[.3] * 3, lock=np.zeros(len(u)), targets=(tri_target,))])[0][0]; k, inv = np.unique(o, return_inverse=True); t = inv.reshape(-1, 3); V, N, B, W = V[k], s.N[u][k], s.B[u][k], s.W[u][k]; c = s.hm([0, 7.6, .3])[0]; a = s.hm(pole)[0] - c; a /= np.linalg.norm(a); d = V - c; d /= np.linalg.norm(d, axis=1, keepdims=True); T = -a + d * (d @ a)[:, None]; T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9; an = np.arctan2(d[:, 0], d[:, 2]); u0, u1 = TILE['dense']; x = np.abs((an / np.pi * tw / 2) % 2 - 1); uv = np.stack([u0 + (u1 - u0) * (.02 + .96 * x), .02 + .44 * np.arccos(np.clip(d @ a, -1, 1)) / np.pi], 1);
        if curly: m_ = lambda q, o, p: o + p * np.abs(np.mod(q, 2) - 1); uv = np.stack([m_(np.arctan2(d[:, 0], np.abs(d[:, 1]) + np.abs(d[:, 2])) * 7, u0 + .004, u1 - u0 - .008), m_(np.where(d[:, 1] > .2, d[:, 2] * 2.2, 1.9 - d[:, 1] * 2.0) * .9, .51, .48)], 1)
        cc = np.tile([layer, layer, layer, 0.], (len(V), 1)); Wh = np.zeros_like(W); Wh[:, BI['head']] = 1
        if fade is not None: q = (1 - ss(*fade, s.f(B)))[:, None]; cc[:, :3] = cc[:, :3] * (1 - q) + PT.C(s.S['tone'])[None] * .72 * q; cc[:, 3] = q[:, 0] * .85   # 刈り際は肌の色へ溶かす（殻の三角の縁が見えないように）
        return dict(v=V, n=N, uv=uv, t=t, tan=T, col=cc, w=Wh)

def tang(d, n): d = d - n * (d * n).sum(-1, keepdims=True); return d / (np.linalg.norm(d, axis=-1, keepdims=True) + 1e-9)
def _far(H, S, thick, n, pole=(0, 8.4, -.1), curl=0, lump=0, **k):
    p = cap(H, S, thick, (n, n), pole=pole, curl=curl, lump=lump, density=S.get('fardens', .26) * .8, **k); p.far = True; p.farhair = True; p.lod = (n, n, max(40, n // 4))
    if lump:   # 巻き毛: 房の谷を暗く・山を明るく。遠目でも帽子ではなく毛のかたまりに見えるように
        def curls(x, V):
            o = PT.hair(x, V); f = PT.fbm(x.P, 58, 2, 11); lo, hi = np.percentile(f, 12), np.percentile(f, 88); g = np.clip((f - lo) / (hi - lo + 1e-9), 0, 1); h = PT.fbm(x.P, 150, 2, 3); lo, hi = np.percentile(h, 12), np.percentile(h, 88); g = .7 * g + .3 * np.clip((h - lo) / (hi - lo + 1e-9), 0, 1); o['col'] = np.clip(o['col'] * (.36 + 1.0 * ss(.1, .95, g))[:, None], 0, 1); o['h'] = o.get('h', 0) + 3e-3 * g; return o
        p.paint = curls
    return p
def ok(*a): return [q for q in a if q is not None]

def updo(H, S, at, rb, hero, squash=1., nbun=34, wisps=70, loose=14, side=0):
    """ひっつめて結う: 生え際から結び目へ流す"""
    s = Scalp(H, S); r = s.R; B = s.hm(at)[0]; n0, _, _, _ = s.foot(B[None]); n0 = n0[0]; k = 1. if hero else .55; dirf = lambda p, n, b, t: tang(B - p, n) + tang(np.tile([0, .16, 0], (len(p), 1)), n) * (np.abs(p[:, :1] - B[0]) > .03); stop = lambda q: (np.linalg.norm(q - B, axis=1) > rb * .55) * 1.; dist = lambda p: np.linalg.norm(p - B, axis=1) * 1.32; out = []
    def lay(n, c, h0, h1, w, tile, layer, root=.6, seg=8, skin=None):
        p = s.roots(int(n * k), c)
        P = s.grow(p, dist(p), seg, dirf, lambda t, b: h0 + (h1 - h0) * np.minimum(1, t * 2.2) + r.uniform(-.0006, .0006, len(p)), stiff=.3, hug=1., stop=stop); D = np.linalg.norm(P - B, axis=2); q = s.cards(P, w, tile, layer, root, taper=0., roll=.10, skin=skin); f = np.clip((D / D[:, :1]) ** .8, .38, 1); Pm = np.repeat(P.reshape(-1, 3), 2, 0); q['v'] = Pm + (q['v'] - Pm) * np.repeat(f.ravel(), 2)[:, None]; return q
    out.append(lay(150, lambda b, q: (q > .13) & (b[:, 1] > 6.35), .0010, .0030, .017, 'slab', .84, .70)); out.append(lay(140, lambda b, q: (q > .085) & (q < .30) & (b[:, 1] > 6.35), .0008, .0046, .012, ('mid', 'thin', 'mid'), .95, .82, skin=.20)); out.append(lay(80, lambda b, q: (q > .14) & (b[:, 1] > 6.6), .0026, .0068, .012, ('mid', 'thin'), 1.0, .9))
    # 生え際: 肌から1本ずつ立ち上がって後ろへ寝る毛。まばら→密
    def hem(n, q0, q1, L, w, ti, h1, ly, sk=.45): p = s.roots(int(n * k), lambda b, q: (q > q0) & (q < q1) & (b[:, 1] > 6.35)); j = r.normal(0, .10, p.shape); P = s.grow(p, r.uniform(*L, len(p)), 5, lambda p, n, b, t: dirf(p, n, b, t) + j * np.linalg.norm(dirf(p, n, b, t), axis=1, keepdims=True), lambda t, b: .0003 + (h1 - .0003) * t, stiff=.3, hug=1., stop=stop); out.append(s.cards(P, w, ti, ly, .92, taper=.1, roll=.12, jit=.16, skin=sk))
    hem(140, .035, .13, (.050, .080), .0105, ('mid', 'thin'), .0046, 1.0, .34); hem(170, -.005, .07, (.040, .070), .0085, ('thin', 'thin', 'wisp'), .0034, 1.0, .46); hem(wisps * 1.7, -.055, .015, (.022, .050), .0056, ('wisp', 'wisp', 'thin'), .0018, .95, .62)
    p = s.roots(int(loose * k * 2), lambda b, q: (q > -.03) & (q < .25) & (b[:, 1] > 6.35)); jl = r.normal(0, .55, p.shape); P = s.grow(p, r.uniform(.035, .085, len(p)), 7, lambda p, n, b, t: dirf(p, n, b, t) + jl * np.sin(3.2 * t + jl[:, :1] * 3) + n * (.55 - 1.0 * t), lambda t, b: .003 + .007 * t, stiff=.6, hug=.12); out.append(s.cards(P, .0032, ('fly', 'wisp', 'fly'), 1., 1., roll=1.))
    if side:   # 顔の横に垂らした細い束
        p = s.roots(side, lambda b, q: (q > -.02) & (q < .06) & (np.abs(b[:, 0]) > .55) & (b[:, 1] > 6.95) & (b[:, 2] > .5)); P = s.grow(p, r.uniform(.06, .11, len(p)), 7, lambda p, n, b, t: np.stack([np.sign(b[:, 0]) * .25 * np.sin(5 * t), -1. + 0 * b[:, 0], .25 - .5 * t + 0 * b[:, 0]], 1), lambda t, b: .004 + .003 * t, stiff=.5, hug=.5, free=1.); out.append(s.cards(P, .0055, ('wisp', 'thin'), .95, .9, roll=.4))
    # 結び目: 芯＋巻きつく束
    ax = n0 / np.linalg.norm(n0); C_ = B + ax * rb * .62 * squash; e1 = np.cross(ax, [1, 0, 0]); e1 /= np.linalg.norm(e1); e2 = np.cross(ax, e1); P = []; nb = int(nbun * (1.6 if hero else 1)); seg = 9 if hero else 7
    for j in range(nb):
        l = j % 3; t = np.linspace(0, 1, seg + 1); a0 = j * 2.399; turn = r.uniform(1.0, 1.6) * np.pi; al = np.radians(108 - 88 * t ** 1.1 * r.uniform(.75, 1)); R_ = rb * (.90 + .055 * l + .05 * np.sin(np.pi * t)); th = a0 + turn * t; P.append(C_ + (R_ * np.sin(al))[:, None] * (np.cos(th)[:, None] * e1 + np.sin(th)[:, None] * e2) + (R_ * squash * np.cos(al))[:, None] * ax)
    P = np.array(P); q = s.cards(P, rb * .52, ('slab', 'mid'), 1., .7, taper=.45, roll=.12, jit=.18); d = np.repeat(P.reshape(-1, 3), 2, 0) - C_; d /= np.linalg.norm(d, axis=1, keepdims=True); T = q['tan']; sd = np.cross(T, d); sd /= np.linalg.norm(sd, axis=1, keepdims=True) + 1e-9; w = np.repeat((1 - .45 * np.linspace(0, 1, seg + 1) ** 2), 2); w = np.tile(w, nb) * rb * .52 / 2; sg = np.tile([-1., 1.], nb * (seg + 1)); q['v'] = np.repeat(P.reshape(-1, 3), 2, 0) + sd * (sg * w)[:, None] - d * (.06 * rb * np.abs(sg))[:, None]; q['n'] = d + sd * (sg * .4)[:, None]; q['n'] /= np.linalg.norm(q['n'], axis=1, keepdims=True); q['w'][:] = 0; q['w'][:, BI['head']] = 1; out.append(q)
    nu, nv = 14, 8; v = np.array([C_ + rb * .90 * (np.sin(a) * (np.cos(b) * e1 + np.sin(b) * e2) + squash * np.cos(a) * ax) for a in np.linspace(.05, np.pi, nv) for b in np.linspace(0, 2 * np.pi, nu)]); f = np.array([[i * nu + j, i * nu + j + 1, (i + 1) * nu + j + 1, (i + 1) * nu + j] for i in range(nv - 1) for j in range(nu - 1)]); t = tri(f); nn = v - C_; nn /= np.linalg.norm(nn, axis=1, keepdims=True); g = np.cross(v[t[0, 1]] - v[t[0, 0]], v[t[0, 2]] - v[t[0, 0]]) @ nn[t[0, 0]]; t = t if g > 0 else t[:, ::-1]; u0, u1 = TILE['dense']; uv = np.array([[u0 + (u1 - u0) * i / nv, .48 * j / nu] for i in range(nv) for j in range(nu)]); W = np.zeros((len(v), len(BI))); W[:, BI['head']] = 1; tn = np.cross(np.tile(ax, (len(v), 1)), nn); tn /= np.linalg.norm(tn, axis=1, keepdims=True) + 1e-6; out.append(dict(v=v, n=nn, uv=uv, t=t, tan=tn, col=np.tile([.5, .5, .5, 0.], (len(v), 1)), w=W))
    far = [_far(H, S, lambda b, q: .006 + .003 * ss(.2, .8, q), 110 if hero else 80, pole=at, freq=70), bun(H, S, at, rb * 1.02, (44, 44), squash=(1, 1, squash), density=.2)]
    for p in far: p.far = True; p.farhair = True; p.lod = (p.lod[0], p.lod[0], 30)
    return ok(*out), far, (B, ax, C_)

def perm(H, S, thick, hero, n=520, rho=.0066, top=0., part=None, w=.0086):
    """婆さんパーマ: ロッドで巻いた小さな渦(らせん)を大小取りまぜて重ね、細い縮れ毛で崩す"""
    s = Scalp(H, S); r = s.R; k = 1. if hero else .50; f = lambda b, q: thick * (.34 + .66 * ss(0, .42, q)) * (1 + top * ss(7.8, 8.4, b[:, 1])); out = [s.shell(lambda b, q: f(b, q) * .66 * ss(-.0, .16, q) + .0008, 340 if hero else 230, lambda b, q: q > .03, .40 + .26 * float(ss(.3, .6, PT.C(S['hair']).mean())), curly=True)]
    def curls(n, lv, rh, w, tile, layer, cond, turn=(1.4, 2.35), seg=9, pit=.55, tilt=1.15, rt=.60):
        p = s.roots(int(n * k), cond)
        if len(p) == 0: return None
        nn, _, b, _ = s.foot(p); q = s.f(b); dn = tang(np.tile([0, -1., 0], (len(p), 1)) + (b[:, 2:3] - .35) * [0, 0, .45] + np.sign(b[:, :1]) * [.25, 0, 0] * (b[:, 1:2] > 7.9), nn); a = r.normal(0, tilt, len(p))[:, None]; sd = np.cross(dn, nn); d = dn * np.cos(a) + sd * np.sin(a); sd = np.cross(d, nn); ed = ss(.0, .22, q)[:, None]; R_ = (rh * r.uniform(.62, 1.35, len(p)))[:, None] * (.62 + .38 * ed); lean = r.normal(0, .38, len(p))[:, None]; ax = sd + nn * lean; ax /= np.linalg.norm(ax, axis=1, keepdims=True); up = np.cross(ax, d); up *= np.sign((up * nn).sum(1, keepdims=True)); c = p + nn * (f(b, q) * lv * r.uniform(.86, 1.12, len(p)))[:, None] - nn * R_ * .3; tt = np.linspace(0, 1, seg + 1); A = r.uniform(*turn, len(p)) * np.pi; sg_ = np.sign(r.random(len(p)) - .5)[:, None]; P = []
        for t in tt: th = -np.pi * .60 + A * t; rr = R_ * (1.10 - .50 * t); P.append(c + d * (np.sin(th)[:, None] * rr) * 1.12 + up * (np.cos(th)[:, None] * rr) + ax * ((t - .5) * w * pit * (A / np.pi)[:, None] * sg_))
        P = np.stack(P, 1); q_ = s.cards(P, w, tile, layer, rt, taper=.30, roll=.1, jit=.20); rp = lambda x: np.repeat(np.repeat(x[:, None], seg + 1, 1).reshape(-1, x.shape[1]), 2, 0); C_ = rp(c); PP = np.repeat(P.reshape(-1, 3), 2, 0); T = q_['tan']; S_ = rp(ax); S_ = S_ - T * (S_ * T).sum(1, keepdims=True); S_ /= np.linalg.norm(S_, axis=1, keepdims=True) + 1e-9; rad = PP - C_; rad = rad - rp(ax) * (rad * rp(ax)).sum(1, keepdims=True); N_ = np.cross(S_, T); N_ /= np.linalg.norm(N_, axis=1, keepdims=True) + 1e-9; N_ *= np.sign((N_ * rad).sum(1, keepdims=True)); g = rp(nn); w_ = np.repeat(np.repeat(w * r.uniform(.70, 1.35, len(p)), seg + 1) * np.tile(.42 + .58 * np.sin(np.pi * np.clip(tt * 1.15 + .12, 0, 1.15)).clip(0, 1) ** .8, len(p)), 2); sg = np.tile([-1., 1.], len(P) * (seg + 1)); q_['v'] = PP + S_ * (sg * w_ / 2)[:, None]; q_['n'] = N_ * .50 + g * .72 + S_ * (sg * .62)[:, None]; q_['n'] /= np.linalg.norm(q_['n'], axis=1, keepdims=True); dp = ((PP - C_) * g).sum(1) / np.repeat(np.repeat(R_[:, 0], seg + 1), 2); q_['col'][:, :3] *= (.40 + .60 * ss(-1., .8, dp))[:, None]; q_['w'][:] = 0; q_['w'][:, BI['head']] = 1; return q_
    all_ = lambda b, q: (q > .02) & (b[:, 1] > 6.3); out += [curls(n * .32, .52, rho * 1.1, w * 1.4, ('slab', 'mid'), .66, all_, (1.2, 1.7), 5), curls(n * .60, .90, rho, w * 1.1, ('curl', 'curl', 'mid'), 1., all_), curls(n * .34, 1.04, rho * .72, w * .72, ('curl', 'thin'), 1.05, all_, (1.6, 2.7), 8), curls(n * .27, .50, rho * .70, w * .72, ('curl', 'thin'), 1., lambda b, q: (q > .004) & (q < .10) & (b[:, 1] > 6.3), (1.1, 2.0), 6)]
    p = s.roots(int(n * .20 * k), lambda b, q: (q > .01) & (b[:, 1] > 6.3)); nn, _, b, _ = s.foot(p); th = f(b, s.f(b)); d = r.normal(0, 1, p.shape); P = s.grow(p + nn * (th * .7)[:, None], r.uniform(.018, .036, len(p)), 5, lambda p, n, b, t: tang(d, n) * (1 - t * .4) + n * (.55 - 1.3 * t) + r.normal(0, .8, p.shape), lambda t, b: .002, stiff=.55, hug=0.); out.append(s.cards(P, .005, ('wisp', 'fly'), 1., .9, roll=1.))
    far = _far(H, S, lambda b, q: thick * (.55 + .60 * ss(0, .4, q)), 520 if hero else 340, pole=(0, 8.5, .1), curl=.8, lump=.026, taper=.12); return ok(*out), [far]

def crop(H, S, hero=False, n=560, L=(.020, .032), lift=.18, whorl=(.10, 8.5, -.30), fwd=.0, w=.013, back=0., stand=0., h=(.0016, .0050), fringe_=0, messy=.13, sideL=None, part=None, far=.006, tiles=('mid', 'slab', 'thin'), under=.78, side=0.):
    """短髪: つむじから外へ流れる束を、根元を次の束で隠すように重ねる。stand: 頭頂を立てる(角刈り), back: 後ろへ流す, part: 分け目のx(基準dm), side: 横を後ろへ流す"""
    s = Scalp(H, S); r = s.R; W0 = s.hm(whorl)[0]; hat = S.get('hat'); vis = lambda b, q: (b[:, 1] > 6.2) & (True if hat is None else b[:, 1] < hat - .10)
    def dirf(p, n, b, t):
        top = ss(7.70, 8.15, b[:, 1])[:, None]; d = tang(p - W0, n) * (1 - back); d = d + np.array([0, -1.15, -.35 - side]) * (1 - top) + np.array([0, .1, 1.]) * fwd * top + np.array([0, -.15, -1.]) * back * 1.4
        if part is not None: d = d + np.stack([np.sign(b[:, 0] - part) * 1.2, 0 * b[:, 0], -.25 + 0 * b[:, 0]], 1) * top
        d = tang(d, n); up = lift * (.35 + .65 * top) * (1 - .8 * t); return d * (1 - np.minimum(stand * top, .92)) + n * (up + stand * top * 1.6)
    out = []; hs = lambda k: (lambda t, b: (h[0] + (h[1] - h[0]) * min(1, t * 1.6)) * k * (.45 + .55 * ss(7.2, 8.1, b[:, 1])))
    seg = 5 if L[1] > .045 else 4 if L[1] > .03 else 3 if L[1] > .021 else 2; ln = lambda b, m: (r.uniform(*L, m) if sideL is None else np.where(b[:, 1] > 7.72, r.uniform(*L, m), r.uniform(*sideL, m))) * (.55 + .45 * ss(0, .14, s.f(b)))
    for frac, ly, k, ti, ms, wk in (((.42, under, .45, 'slab', .5, 1.2), (.36, .92, .85, tiles[:2], 1., 1.), (.22, 1., 1.2, tiles[1:], 1.8, .8)) if L[1] > .021 else ((.40, under, .5, ('mid', 'thin'), .8, 1.1), (.60, 1., 1., ('thin', 'wisp', 'thin'), 1.6, .95))):
        p = s.roots(int(n * frac), lambda b, q: vis(b, q) & (q > .015)); _, _, b, _ = s.foot(p); a = r.normal(0, messy * ms, len(p))[:, None]
        def df(p_, n_, b_, t): d = dirf(p_, n_, b_, t); return d * np.cos(a) + np.cross(n_, d) * np.sin(a)
        P = s.grow(p, ln(b, len(p)), seg, df, hs(k), stiff=.4, hug=.9 if stand == 0 else .0, grav=.0 if stand else .12); out.append(s.cards(P, w * wk, ti, ly, .80, roll=.14, jit=.09, taper=.25))
    sh = L[1] <= .021
    if sh: out.insert(0, s.shell(lambda b, q: h[1] * .45 * ss(.04, .32, q) * (1 + stand * 1.6 * ss(7.7, 8.15, b[:, 1])) + .0004, 260, lambda b, q: (q > .06) & (True if hat is None else b[:, 1] < hat), .62, fade=(.05, .15)))
    p = s.roots(int(n * (.40 if sh else .30)), lambda b, q: vis(b, q) & (q > (.05 if sh else -.045)) & (q < (.16 if sh else .06))); _, _, b, _ = s.foot(p); jh = r.normal(0, .22, p.shape); P = s.grow(p, ln(b, len(p)) * 1.2, 3, lambda p, n, b, t: dirf(p, n, b, t) + tang(jh, n), lambda t, b: .0003 + .0016 * t, stiff=.4, hug=.9); out.append(s.cards(P, w * (.62 if sh else .55), ('wisp', 'thin', 'wisp'), .95, .9, roll=.2, skin=.45 if sh else .6))
    if fringe_:   # 前髪
        p = s.roots(fringe_, lambda b, q: (q > .0) & (q < .30) & (b[:, 2] > .75) & (b[:, 1] > 7.6)); jd = r.normal(0, .3, p.shape); P = s.grow(p, r.uniform(.045, .068, len(p)), 6, lambda p, n, b, t: np.stack([.35 * np.sign(b[:, 0] - .2) * .8, -.55 - 1.0 * t + 0 * b[:, 0], 1.0 - .9 * t + 0 * b[:, 0]], 1) + jd, lambda t, b: .007 - .003 * t, stiff=.5, hug=.55); out.append(s.cards(P, .0125, ('mid', 'thin', 'thin'), 1., .75, roll=.2))
    return ok(*out), [_far(H, S, lambda b, q: far * (.6 + .4 * ss(0, .4, q)) + (.010 * ss(7.7, 8.3, b[:, 1]) if stand or fringe_ else 0), 70, pole=whorl, freq=60, taper=.2)]

def longbob(H, S, n=330, L=.27, part=.12, bangs=90):
    """肩にかかる長さ。分け目から左右に落とす"""
    s = Scalp(H, S); r = s.R; out = []
    def clear(P): b = s.foot(P)[2]; return P[~((np.abs(b[..., 0]) < .66) & (b[..., 1] < 7.44) & (b[..., 1] > 6.3) & (b[..., 2] > .72)).any(1)]   # 目と頬の前へ落ちる束は外す
    def dirf(p, n, b, t):
        top = ss(7.55, 8.2, b[:, 1])[:, None]; return tang(np.stack([np.sign(b[:, 0] - part * (b[:, 2] > -.2)) * 1.1, -.35 + 0 * b[:, 0], -.10 + 0 * b[:, 0]], 1), n) * top + np.array([0, -1., -.02]) * (1 - top) + np.stack([-np.sign(b[:, 0]) * .22 * ss(.55, 1, t), 0 * b[:, 0], .10 * ss(.6, 1, t) + 0 * b[:, 0]], 1)
    for fr, ly, h0, w, ti in ((.40, .62, .0035, .023, 'slab'), (.38, .86, .0085, .019, ('slab', 'mid')), (.22, 1., .012, .013, ('mid', 'thin'))):
        p = s.roots(int(n * fr), lambda b, q: (q > .02) & (b[:, 1] > 6.75)); _, _, b, _ = s.foot(p); down = (b[:, 1] - 5.75) * .1 * H.k * 10 / 10 * 1.0; l = np.clip((b[:, 1] - 5.7) * H.k * 1.12 + .035 * ss(7.6, 8.3, b[:, 1]), .05, .34) * r.uniform(.90, 1.04, len(p)); j = r.normal(0, .08, p.shape); P = s.grow(p, l, 8, lambda p, n, b, t: dirf(p, n, b, t) + j, lambda t, b: h0 * (.45 + .55 * min(1, t * 3)) + .004 * ss(7.2, 6.8, b[:, 1]), stiff=.45, hug=.55, free=1., grav=.10); P = clear(P); out.append(s.cards(P, w, ti, ly, .72, taper=.25, roll=.12, shade=lambda b, h: 1 - .22 * ss(7.2, 6.4, b[..., 1])))
    p = s.roots(bangs, lambda b, q: (q > .0) & (q < .22) & (b[:, 2] > .8) & (b[:, 1] > 7.6)); jb = r.normal(0, .16, p.shape); P = s.grow(p, r.uniform(.050, .066, len(p)) * (1 + .35 * np.abs(s.foot(p)[2][:, 0])), 6, lambda p, n, b, t: np.stack([np.sign(b[:, 0] - part) * (.18 + .75 * np.abs(b[:, 0] - part)), -.5 - t + 0 * b[:, 0], .8 - .8 * t + 0 * b[:, 0]], 1) + jb, lambda t, b: .0060 - .002 * t, stiff=.5, hug=.75); P = clear(P); out.append(s.cards(P, .0115, ('slab', 'mid', 'mid', 'thin'), 1., .8, roll=.10))
    p = s.roots(40, lambda b, q: (q > -.04) & (q < .06) & (b[:, 1] > 6.6)); P = s.grow(p, r.uniform(.03, .12, len(p)), 6, dirf, lambda t, b: .004 + .005 * t, stiff=.5, hug=.6, free=1.); out.append(s.cards(P, .004, ('wisp', 'fly'), 1., .95, roll=.6))
    def ex(hi, hb, hs, hm): k = ss(7.5, 6.5, hb[:, 1]) * (hb[:, 2] < .95); d = hi.copy(); d[:, 1] -= k * .135; d[:, 0] += np.sign(hi[:, 0]) * k * .024; d[:, 2] -= k * .010 * (hb[:, 2] < 0); return d
    return ok(*out), [_far(H, S, lambda b, q: .010 + .006 * ss(.1, .6, q) + .012 * ss(7.4, 6.6, b[:, 1]), 110, pole=(.05, 8.5, .15), extra=ex, taper=.14, freq=70, minfield=-.02)]
def tuft(H, S, n=46, col=None, L=(.010, .016)):
    """口ひげ"""
    s = Scalp(H, S); r = s.R; p = s.roots(n, lambda b, q: (np.abs(b[:, 0]) < .26) & (b[:, 1] > 6.70 - .12 * np.abs(b[:, 0]) * 3) & (b[:, 1] < 6.82 - .25 * np.abs(b[:, 0])) & (b[:, 2] > 1.1)); P = s.grow(p, r.uniform(*L, len(p)), 3, lambda p, n, b, t: np.stack([np.sign(b[:, 0]) * (.35 + 1.4 * np.abs(b[:, 0])), -1 + 0 * b[:, 0], .1 + 0 * b[:, 0]], 1) + n * .35 * (1 - t), lambda t, b: .0006 + .0016 * t, stiff=.3, hug=.7); return ok(s.cards(P, .0055, ('mid', 'thin'), 1., .75, roll=.2, own=col, alpha=1.))
