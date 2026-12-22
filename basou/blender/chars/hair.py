"""髪: 頭皮からずらした帽子状シェル＋アルファ束カード＋団子"""
import numpy as np, geo
from core import Part
from human import BI
import paint as PT
from paint import ss
from prev import normals, tri

LINE = dict(  # θ(度) → 生え際の高さ（基準頭部 dm）
    normal=[(0, 7.93), (25, 7.93), (42, 7.80), (52, 7.55), (62, 7.42), (70, 7.10), (78, 7.10), (84, 7.42), (105, 7.46), (118, 7.2), (135, 6.75), (155, 6.5), (180, 6.45)],
    male=[(0, 7.92), (22, 7.95), (38, 7.90), (47, 7.60), (56, 7.52), (66, 7.18), (76, 7.18), (83, 7.45), (105, 7.48), (118, 7.25), (135, 6.85), (155, 6.68), (180, 6.62)],
    recede=[(0, 8.12), (18, 8.12), (32, 8.22), (44, 7.85), (54, 7.55), (66, 7.2), (76, 7.18), (83, 7.45), (105, 7.48), (118, 7.25), (135, 6.8), (155, 6.62), (180, 6.55)],
    bald=[(0, 9), (55, 9), (62, 7.62), (70, 7.25), (78, 7.22), (84, 7.45), (105, 7.48), (118, 7.25), (135, 6.8), (155, 6.62), (180, 6.55)],
    low=[(0, 7.80), (25, 7.80), (42, 7.70), (52, 7.45), (62, 7.25), (70, 6.95), (78, 6.95), (84, 7.35), (105, 7.40), (118, 7.1), (135, 6.65), (155, 6.4), (180, 6.35)])

def field(kind):
    t, y = np.array(LINE[kind], float).T
    def f(b):
        th = np.degrees(np.abs(np.arctan2(b[:, 0], b[:, 2] - .45))); yl = np.interp(th, t, y); s = b[:, 1] - yl
        if kind == 'bald': s = np.minimum(s, (7.95 + .1 * ss(110, 180, th)) - b[:, 1])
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
