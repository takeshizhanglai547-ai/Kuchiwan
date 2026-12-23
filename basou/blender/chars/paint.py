"""手続きテクスチャ。x=core.Tex（P:位置m, a['Pb']:基準頭部座標dm, uv:布の実寸座標m, ao）→ dict(col sRGB, rough, metal, skin, h[m], alpha)"""
import numpy as np
from functools import lru_cache
from scipy.ndimage import map_coordinates

def C(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t):
    t = np.asarray(t); a = np.asarray(a); b = np.asarray(b); t = t[..., None] if t.ndim and (a.ndim == 2 or b.ndim == 2 or b.shape == (3,)) and t.ndim == 1 else t; return a * (1 - t) + b * t

@lru_cache(None)
def _lat(seed, d): return np.random.default_rng(seed).random((32,) * d).astype(np.float32)
def noise(p, f, seed=0):
    """[-1,1] 値ノイズ（2D/3D）"""
    p = np.asarray(p) * np.asarray(f) + seed * 3.17; d = p.shape[1]; i = np.floor(p); t = p - i; t = t * t * (3 - 2 * t); i = i.astype(int) & 31; L = _lat(seed, d); r = 0
    for c in range(1 << d):
        w = 1; ix = []
        for k in range(d): b = c >> k & 1; w = w * (t[:, k] if b else 1 - t[:, k]); ix.append((i[:, k] + b) & 31)
        r = r + w * L[tuple(ix)]
    return r * 2 - 1
def fbm(p, f, o=4, seed=0, g=.5):
    r, a, s = 0, 1, 0
    for k in range(o): r = r + a * noise(p, np.asarray(f) * 2 ** k, seed + k); s += a; a *= g
    return r / s
def cells(p, f, seed=0, jit=.9):
    """2D Worley: 最近距離, 2番目, セル乱数"""
    q = p * np.asarray(f); i = np.floor(q).astype(int); L, M, K = _lat(seed + 50, 2), _lat(seed + 51, 2), _lat(seed + 52, 2); b1 = np.full(len(p), 9.); b2 = b1.copy(); id_ = np.zeros(len(p))
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            c = i + [a, b]; u, v = c[:, 0] & 31, c[:, 1] & 31; d = np.hypot(c[:, 0] + .5 + (L[u, v] - .5) * jit - q[:, 0], c[:, 1] + .5 + (M[u, v] - .5) * jit - q[:, 1]); n = d < b1; b2 = np.where(n, b1, np.minimum(b2, d)); id_ = np.where(n, K[u, v], id_); b1 = np.where(n, d, b1)
    return b1, b2, id_

def curve(pts, n=20):
    p = np.array(pts, float); q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); o = []
    for i in range(1, len(q) - 2):
        for t in np.linspace(0, 1, n, endpoint=False): o.append(.5 * ((2 * q[i]) + (-q[i - 1] + q[i + 1]) * t + (2 * q[i - 1] - 5 * q[i] + 4 * q[i + 1] - q[i + 2]) * t * t + (-q[i - 1] + 3 * q[i] - 3 * q[i + 1] + q[i + 2]) * t ** 3))
    return np.array(o + [p[-1]])
def dcurve(X, pts, reach=.2):
    """曲線への符号付き距離 d（左正）と位置 t∈[0,1]。範囲外は inf"""
    c = curve(pts, 10); d = np.full(len(X), np.inf); t = np.zeros(len(X)); m = np.where(((X > c.min(0) - reach) & (X < c.max(0) + reach)).all(1))[0]
    if len(m) == 0: return d, t
    Y = X[m]; bd = np.full(len(m), np.inf); bt = np.zeros(len(m)); sg = np.ones(len(m)); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
    for i in range(len(c) - 1):
        e = c[i + 1] - c[i]; l = e @ e + 1e-12; k = np.clip((Y - c[i]) @ e / l, 0, 1); q = Y - c[i] - k[:, None] * e; r = np.hypot(q[:, 0], q[:, 1]); n = r < bd; bd[n] = r[n]; bt[n] = ((L[i] + k * np.sqrt(l)) / L[-1])[n]; sg[n] = np.sign(e[0] * q[:, 1] - e[1] * q[:, 0])[n]
    d[m] = bd * sg; t[m] = bt; return d, t

def chart(b): return np.stack([.9 * np.arctan2(b[:, 0], b[:, 2] - .55), b[:, 1]], 1)   # 顔の展開座標（目尻 x≈.52, 目 y=7.29, 口 y=6.6）
G = lambda X, c, s: np.exp(-(((X - c) / s) ** 2).sum(1))

WR = [  # (左半分の曲線, 幅dm, 深さmm, 必要年齢)
    ([(0, 7.60), (.22, 7.63), (.46, 7.60)], .018, .7, .55), ([(0, 7.70), (.25, 7.735), (.5, 7.70)], .018, .8, .5), ([(0, 7.80), (.25, 7.83), (.46, 7.80)], .017, .6, .7),
    ([(.055, 7.40), (.07, 7.5), (.06, 7.58)], .014, .8, .5), ([(.0, 7.33), (.07, 7.345)], .014, .6, .6),
    ([(.53, 7.29), (.62, 7.36), (.70, 7.45)], .011, .55, .45), ([(.54, 7.26), (.64, 7.28), (.74, 7.31)], .011, .65, .4), ([(.53, 7.22), (.62, 7.18), (.70, 7.14)], .011, .6, .45), ([(.5, 7.17), (.58, 7.08), (.62, 7.0)], .012, .45, .7), ([(.55, 7.32), (.62, 7.42), (.66, 7.52)], .010, .4, .8),
    ([(.19, 7.17), (.32, 7.115), (.47, 7.15)], .012, .6, .4), ([(.17, 7.10), (.31, 7.03), (.48, 7.07)], .014, .5, .65), ([(.24, 7.2), (.34, 7.175), (.46, 7.19)], .009, .4, .7),
    ([(.17, 6.96), (.25, 6.84), (.335, 6.70), (.36, 6.55)], .024, 1.3, .3), ([(.29, 6.58), (.335, 6.46), (.31, 6.32)], .018, 1.0, .55), ([(.41, 6.8), (.45, 6.62), (.42, 6.42)], .018, .55, .8), ([(.50, 6.95), (.56, 6.72), (.53, 6.5)], .016, .45, .85),
    ([(0, 6.415), (.13, 6.40), (.2, 6.36)], .02, .7, .4), ([(.62, 6.95), (.66, 6.75), (.62, 6.55)], .015, .4, .9),
] + [([(x, 6.66 + .004 * i), (x * 1.06, 6.74), (x * 1.1, 6.80)], .008, .5, .75) for i, x in enumerate((.03, .075, .12, .165, .21, .25))] + [([(x, 6.52), (x * 1.1, 6.45)], .009, .35, .85) for x in (.05, .11, .17)]
NECK = [([(0, y), (.5, y + .03), (1.0, y + .12)], .025, 1.0, a) for y, a in ((6.06, .45), (5.92, .3), (5.78, .5), (5.66, .65))]

def skin(x, S):
    """S: tone, age, red, spots, brow(色), browk(太さ), stubble, lip, scalp(関数 Pb→0..1), hair(色), makeup"""
    b = x.a['Pb']; X = chart(b); A = S.get('age', .5); P = x.P; sd = S.get('seed', 1); side = ss(.12, -.12, X[:, 0]); wob = np.stack([noise(b, 6, sd), noise(b, 6, sd + 9)], 1) * .018; Y = X + wob; Y[:, 0] = np.abs(Y[:, 0]) + side * .012; Y[:, 1] += side * .015 + .012 * noise(b, 2.3, sd + 31)
    head = ss(5.3, 5.5, b[:, 1]); face = head * ss(.55, .8, b[:, 2]); hand = 1 - head
    h = np.zeros(x.n); crease = np.zeros(x.n)
    for L, k in ((WR, 1), (NECK, 1)):
        for pts, w, dep, age in L:
            a = ss(age - .18, age + .22, A)
            if a <= 0: continue
            d, t = dcurve(Y, pts, w * 5); m = np.isfinite(d); q = d[m] / w; e = ss(0, .14, t[m] if pts[0][0] > .02 else 1) * ss(1, .72, t[m]); e = np.where(pts[0][0] <= .02, ss(1, .72, t[m]), e) * a * (.75 + .5 * noise(b[m], 9, sd + 3)); g = np.exp(-q * q); h[m] += dep * 1e-3 * e * (-g + .4 * np.exp(-((np.abs(q) - 2) / 1.1) ** 2)); crease[m] = np.maximum(crease[m], g * e * dep)
    fine = fbm(P, 210, 3, sd); aniso = noise(P * [1, 2.6, 1], 170, sd + 5); h += fine * 1.0e-4 * (1 + A) + aniso * A * 1.1e-4 + hand * A * 2.0e-4 * noise(P * [1, 1, 3], 130, sd + 7)
    big = fbm(P, 22, 3, sd + 2); med = fbm(P, 70, 3, sd + 4); tone = C(S['tone']); c = np.tile(tone, (x.n, 1)); c = c * (1 + .05 * big[:, None] + .035 * med[:, None]) + np.stack([.012 * med, -.012 * med, -.02 * big], 1)
    red = np.array([.05, -.055, -.05]) * S.get('red', 1); r = np.zeros(x.n)
    for (cx, cy), sx, k in (((0, 6.92), (.16, .13), .9), ((.42, 6.98), (.2, .17), .8), ((.0, 6.3), (.2, .12), .35), ((.34, 7.4), (.16, .06), .45)): r += k * G(np.abs(X * [1, 0]) + X * [0, 1], (cx, cy), sx)
    ear = ss(.78, .86, np.abs(b[:, 0])) * ss(6.5, 6.8, b[:, 1]) * ss(5.8, 6.0, b[:, 1]); r += .7 * ear; c += red * (r * (.8 + .4 * med))[:, None] * np.where(head > .5, 1, 0)[:, None]
    eye = G(np.abs(X * [1, 0]) + X * [0, 1], (.33, 7.24), (.24, .13)); c *= 1 - (.10 + .1 * A) * eye[:, None] * [.7, 1, 1.0]
    c = mix(c, c * [.93, .97, 1.0], .5 * face * ss(7.5, 7.7, b[:, 1]))
    # 関節・手の甲
    if hand.max() > .5: kn = x.a['kn'] * hand if 'kn' in x.a else 0 * hand; c += red * (.6 * kn)[:, None]; h -= 1.5e-4 * kn * A * (1 + np.sin(P[:, 1] * 2500)) * 0
    # しみ
    if S.get('spots', 0) > 0:
        for f, th, k in ((7, .20, .34), (13, .17, .28), (26, .16, .16)):
            q = np.where(head > .5, 0, 1); U = np.stack([X[:, 0] + P[:, 0] * q * 9, X[:, 1] + P[:, 2] * q * 9 + P[:, 1] * q * 9], 1) + .03 * np.stack([noise(b, 25, sd + 8), noise(b, 25, sd + 6)], 1); d, _, i = cells(U, f * .55, int(f) + sd); where = np.where(head > .5, .25 + ss(.3, .6, np.abs(X[:, 0])), .9); s = ss(th * 1.2, th * .5, d / (.4 + i)) * (i > 1 - S['spots'] * .5) * where * (.7 + .5 * med); c = mix(c, c * [.72, .60, .50], np.clip(s * k * 1.5, 0, .8))
    c *= (1 - np.clip(crease * .20, 0, .35))[:, None] * [1, .98, .96] + np.clip(crease * .2, 0, .35)[:, None] * [.25, .1, .08]
    # 唇
    lip = ss(.35, .75, x.a['lips']) if 'lips' in x.a else np.zeros(x.n); L = C(S.get('lip', '#a8695c')); lc = L * (1 + .08 * noise(b * [3, 1, 1], 14, sd))[:, None]; c = mix(c, lc, lip * S.get('lipk', .75)); h += lip * -2e-4 * (.5 + .5 * noise(b * [1, .15, .2], 60, sd + 1)) * (1 + A)
    seam = np.exp(-((X[:, 1] - 6.6) / .012) ** 2) * (np.abs(X[:, 0]) < .3) * face; c *= (1 - .3 * seam * lip)[:, None]
    # 眉
    bp = curve([(.13, 7.445), (.3, 7.525), (.45, 7.52), (.6, 7.445)], 10); d, t = dcurve(np.stack([np.abs(X[:, 0]), X[:, 1]], 1), [(.13, 7.445), (.3, 7.525), (.45, 7.52), (.6, 7.445)], .12); w = S.get('browk', 1) * (.05 * ss(-.05, .2, t) * (1 - .75 * ss(.45, 1, t)) + .008); m = np.isfinite(d); bk = np.zeros(x.n); tl = t[m] * .55; U = np.stack([(tl * .5 - d[m] * .87) * 85, (tl * .87 + d[m] * .5) * 14], 1); st = noise(U, 1, sd + 11); bk[m] = ss(1.15, .35, np.abs(d[m]) / w[m]) * np.clip(S.get('browb', .62) + .75 * S.get('brown', 1) * st, 0, 1) * ss(0, .06, t[m]) * ss(1.0, .9, t[m]); c = mix(c, C(S.get('brow', '#2a2320')), np.clip(bk * S.get('browa', .9), 0, .95)); h += bk * 1.6e-4 * 1.0
    # まつ毛の際（上まぶた）
    if 'lid' in x.a: lid = x.a['lid']; c = mix(c, C(S.get('lash', '#2b1d18')), np.clip(lid * S.get('lashk', .75), 0, 1))
    # ひげ剃り跡
    if S.get('stubble', 0) > 0:
        be = np.clip(G(np.abs(X * [1, 0]) + X * [0, 1], (.0, 6.55), (.42, .30)) + .9 * G(np.abs(X * [1, 0]) + X * [0, 1], (.55, 6.6), (.3, .3)), 0, 1) * ss(6.88, 6.78, X[:, 1]) * ss(6.05, 6.2, X[:, 1]) * (1 - lip) * face; g = np.clip(be * S['stubble'] * (.65 + .5 * noise(P, 700, sd)), 0, .8); c = mix(c, c * .55 + C(S.get('beard', '#3a3a3e')) * .35, g)
    c = mix(c, np.tile(c @ [.35, .5, .15], (3, 1)).T, .2)
    if S.get('mustache'):
        k = ss(1.1, .5, np.hypot((np.abs(X[:, 0]) - .12) / .17, (X[:, 1] - 6.735 + np.abs(X[:, 0]) * .25) / .05)) * face * (.6 + .6 * noise(np.stack([X[:, 0] * 70, X[:, 1] * 12], 1), 1, 4)); c = mix(c, C(S['mustache']), np.clip(k, 0, .95)); h += k * 4e-4
    # 生え際の毛根
    al = None
    if S.get('scalp') is not None:
        s = S['scalp'](b); th = np.arctan2(b[:, 0], b[:, 2] - .45); st = noise(np.stack([th * 95 + b[:, 1] * 6 + 4 * noise(b, 3, 5), b[:, 1] * 5], 1), 1, sd + 21); k = np.clip(ss(-.10, .10, s + .07 * st) * (.72 + .28 * st) + ss(.05, .2, s), 0, 1); c = mix(c, C(S['hair']) * (.85 + .15 * st)[:, None], k * S.get('scalpk', .93) * head)
    if 'mouth' in x.a: k = ss(.3, .7, x.a['mouth']); c = mix(c, C('#3a1210'), k); 
    if 'nail' in x.a: k = ss(.3, .6, x.a['nail']); c = mix(c, C('#d9a898') * (1 - .1 * A), k * .8)
    ao = np.clip(x.ao, 0, 1); o = ao ** .7; c = c * (o[:, None] ** np.array([.62, 1.0, 1.12])) ** .85
    ro = .56 + .05 * med - .10 * face * G(np.abs(X * [1, 0]) + X * [0, 1], (0, 7.3), (.22, .8)) + .05 * A - .12 * lip + .05 * hand; ro = np.where(bk > .3, .7, ro)
    return dict(col=c, rough=ro, skin=np.ones(x.n) * (1 - .9 * np.clip(bk, 0, 1)) * (1 if S.get('scalp') is None else 1 - .95 * k_scalp(S, b)), h=h)
def k_scalp(S, b): return ss(0, .15, S['scalp'](b)) if S.get('scalp') is not None else 0

def eye(x, S):
    """uv: 眼球正面の平面座標（虹彩半径=1）"""
    u = x.uv; r = np.hypot(u[:, 0], u[:, 1]); th = np.arctan2(u[:, 1], u[:, 0]); A = S.get('age', .5); sc = C('#e6ddd2') * (1 - .05 * A) - np.array([0, .03, .055]) * A; v = np.abs(noise(np.stack([th * 9 + noise(u, 2, 3), r * 1.3], 1), 1, 8)); c = np.tile(sc, (x.n, 1)); c = mix(c, C('#c07466'), ss(.10, .0, v) * ss(1.2, 2.4, r) * .45); c *= (1 - .35 * ss(1.6, 2.6, r))[:, None]
    ir = C(S.get('iris', '#3b2317')); f = noise(np.stack([th * 14, r * 1.2], 1), 1, 6); ic = ir * (1 + .5 * f * ss(.35, .7, r))[:, None] + np.outer(ss(.4, .65, r) * ss(1, .7, r), C('#4a2d1a') * .55); ic = mix(ic, C('#120b08'), ss(.78, 1, r) * .85); ic = mix(ic, C('#050404'), ss(.46, .38, r))
    if A > .8: ic = mix(ic, C('#8f8a86'), .4 * np.exp(-((r - .97) / .07) ** 2))
    c = mix(c, ic, ss(1.06, .96, r)); c *= (1 - .55 * ss(.35, 1.4, u[:, 1]))[:, None]; hl = ss(.17, .10, np.hypot(u[:, 0] - .28, u[:, 1] - .32)); c = mix(c, [1, 1, 1], hl * .85)
    return dict(col=c, rough=.12 + .1 * ss(1, 1.2, r), skin=0)
def teeth(x, S): v = noise(np.stack([x.P[:, 0] * 520, x.P[:, 1] * 30], 1), 1, 2); c = C('#d8cdb4') * (1 + .06 * v)[:, None] * (np.clip(x.ao, 0, 1)[:, None] * .1 + .85); return dict(col=c, rough=.42)

def _pol(P, c, ax):
    """極 ax まわりの方位角αと極角β"""
    ax = np.asarray(ax, float); ax = ax / np.linalg.norm(ax); d = P - c; r = np.linalg.norm(d, axis=1) + 1e-9; e1 = np.cross(ax, [0, 0, 1.] if abs(ax[2]) < .9 else [1., 0, 0]); e1 /= np.linalg.norm(e1); e2 = np.cross(ax, e1); return np.arctan2(d @ e2, d @ e1), np.arccos(np.clip(d @ ax / r, -1, 1)), r

def hair(x, S):
    """S['hs']: c(中心), pole(極), curl, gray(白髪混じり), hair(色), hair2(ハイライト)"""
    h = S['hs']; P = x.P; a, b, r = _pol(P, h['c'], h['pole']); cu = h.get('curl', 0); w = noise(P, 26, 3) * (.05 + cu * .5); a2 = a + w; f = h.get('freq', 46); s1 = noise(np.stack([a2 * f, b * 3.0], 1), 1, 2); s2 = noise(np.stack([a2 * f * 2.7, b * 5], 1), 1, 5); clump = noise(np.stack([a2 * f * .28, b * 2.2], 1), 1, 7); st = .42 * s1 + .42 * s2 + .28 * clump
    if cu:
        U = x.uv + .004 * np.stack([noise(P, 90, 9), noise(P, 90, 10)], 1); d, d2, i = cells(U, 1 / .017, 4); lump = ss(0, .35, d2 - d) * 1.3 - .75; st = st * (1 - cu) + cu * (.5 * np.cos((d + .12 * noise(P, 160, 4)) * 22 + i * 6) + .75 * lump + .3 * noise(P, 420, 8))
    c0, c1 = C(S['hair']), C(S.get('hair2', S['hair'])); c = mix(np.tile(c0 * .55, (x.n, 1)), c0, ss(-.7, .1, st)); c = mix(c, c1, ss(.1, .8, st)); g = S.get('gray', 0)
    if g: c = mix(c, C('#b9b4ac') * (.8 + .3 * s2)[:, None], ss(1 - g * 1.6, 1.3 - g * 1.6, s2 * .7 + .5 + .4 * noise(P, 18, 6)))
    tw = x.a.get('bun')
    if tw is not None: pass
    c = c * (np.clip(x.ao, .2, 1) ** .8)[:, None]; al = np.ones(x.n)
    if 'edge' in x.a: al = np.where(x.a['edge'] + .3 * s1 + .25 * s2 < .12, 0, 1.)
    return dict(col=c, rough=.52 - .06 * st, h=st * (4.5e-4 + cu * 1.2e-3), skin=0, alpha=al)

def cards(x, S):
    """髪束カード: uv.x∈[0,1] 幅, uv.y∈[0,1] 根元→先"""
    u, v = x.uv[:, 0] / S.get('cw', 1), x.uv[:, 1]; w = .035 * noise(np.stack([v * 3, u * 0], 1), 1, 3); st = noise(np.stack([(u + w) * 30, v * 1.3], 1), 1, 11); s2 = noise(np.stack([(u + w) * 64, v * 2], 1), 1, 13); tip = .35 + .65 * _lat(77, 1)[(np.clip(u, 0, .999) * 14).astype(int)]; e = np.abs(u - .5) * 2; sa_ = noise(np.stack([(u + w) * 30, u * 0], 1), 1, 11); sb_ = noise(np.stack([(u + w) * 64, u * 0], 1), 1, 13); al = (sa_ * .7 + sb_ * .4 + .75 - 1.25 * ss(.25, 1.05, v / tip) - .9 * ss(.75, 1, e)) > .05
    c0, c1 = C(S['hair']), C(S.get('hair2', S['hair'])); c = mix(np.tile(c0 * .85, (x.n, 1)), c0, ss(-.6, .1, st)); c = mix(c, c1, ss(.1, .8, s2)); g = S.get('gray', 0)
    if g: c = mix(c, C('#b9b4ac'), ss(1 - g * 1.6, 1.3 - g * 1.6, s2 * .7 + .5))
    return dict(col=c, rough=.55, skin=0, alpha=al.astype(float), h=st * 2e-4)

# ---- 布
def fold_shade(x, k=1.): return (np.clip(x.ao, np.where(x.a['t'] > .8, .62, .15) if x.part.name == 'pants' else .15, 1) ** (.75 * k))[:, None]
def stitch(x, d=.008, w=.0012, pitch=.004):
    e = getattr(x, 'ed', np.full(x.n, 1.)); return np.exp(-((e - d) / w) ** 2)
def weave(x, s=1.): return (noise(x.uv, (900, 160), 1) + noise(x.uv, (160, 900), 2)) * .5 * s
def base_cloth(x, c, rough=.85, wear=.06, tex=.03, seed=0, hem=True, fuzz=0., stain=.0):
    """c: (n,3) か 色。陰影・退色・縫い目を足す"""
    c = np.tile(C(c), (x.n, 1)) if isinstance(c, str) else c; b = fbm(x.P, 14, 3, seed + 3); c = c * (1 + wear * b + tex * weave(x) * 2)[:, None]; e = getattr(x, 'ed', None); h = weave(x) * 5e-5
    if 'bd' in x.a and hem: e = x.a['bd'];  s = np.exp(-((e - .010) / .0014) ** 2); c = c * (1 - .22 * s)[:, None]; h = h - 4e-4 * s + 3.5e-4 * ss(.011, .008, e); c = c * (1 - .16 * ss(.003, 0, e))[:, None]
    if stain: k = ss(.25, .7, fbm(x.P, 9, 4, seed + 8)) * stain; c = mix(c, c * [.72, .62, .48], k)
    h = h + fuzz * noise(x.P, 350, seed); return dict(col=np.clip(c * fold_shade(x) , 0, 1), rough=np.clip(rough + .04 * b, .2, 1), skin=0, h=h)
def ridge(p, f, seed, pw=2.): n = noise(p, f, seed) * .7 + noise(p, np.asarray(f) * 1.9, seed + 4) * .3; return (1 - np.abs(n)) ** pw
def folds(x, amp=1., seed=0):
    """服の皺の高さ[m]。上着(sa,ang) / ズボン(t,ang) を自動判別"""
    P = x.P; g = lambda v, c, s: np.exp(-((v - c) / s) ** 2); wrp = noise(P, 11, seed) * .9
    if 'sa' in x.a:
        sa, an = x.a['sa'], x.a['ang']; arm = ss(-.05, .15, sa); L = sa * .25; k = .28 + 1.0 * g(sa, 1.02, .26) + .8 * g(sa, 1.85, .22) + .55 * g(sa, .12, .2); h1 = ridge(np.stack([L * 1. + .018 * wrp + .012 * np.sin(an + P[:, 0] * 0), np.cos(an) * .05], 1), (34, 9), seed + 1) * k
        J = x.part.meta; th = np.arctan2(P[:, 0], P[:, 2] - J['cz']); y = P[:, 1]; hh = J['h']
        d = np.stack([np.abs(P[:, 0]) - J['ax'], y - J['ay']], 1); r = np.hypot(d[:, 0], d[:, 1]); a = np.arctan2(d[:, 1], d[:, 0]); h2 = ridge(np.stack([a + wrp * .12 + np.sign(P[:, 0]) * 3 + (P[:, 2] > J['cz']) * 7, r * 2.2], 1), (3.6, 2.4), seed + 2) * np.exp(-r / .11) * .9
        h3 = ridge(np.stack([th * .5, y + .014 * wrp], 1), (4.5, 30), seed + 3) * g(y, J['wy'], .075) * .55; h4 = ridge(np.stack([th + wrp * .06, y * .35], 1), (5.5, 2.5), seed + 5, 1.4) * (.30 + .7 * ss(J['wy'] + .02, J['wy'] - .25, y)) * .8
        h = h1 * arm + (h2 + h3 + h4) * (1 - arm)
    else:
        t, an = x.a['t'], x.a['ang']; y = P[:, 1]; bk = .5 - .5 * np.sin(an); h = ridge(np.stack([y + .016 * wrp + .010 * np.cos(an), np.sin(an) * .05], 1), (27, 8), seed + 1) * (.18 + .9 * g(t, .46, .13) * (.45 + .75 * bk) + 1.0 * g(t, .98, .16) + .35 * g(t, .1, .15)); d = np.hypot(P[:, 0], y - x.part.meta['cy']); a = np.arctan2(y - x.part.meta['cy'], np.abs(P[:, 0])); h += ridge(np.stack([a + wrp * .1, d * 2], 1), (3.4, 2), seed + 2) * np.exp(-d / .13) * .9
    return h * amp * 2.6e-3
def cl(x, c, rough=.85, f=1., **k): o = base_cloth(x, c, rough, **k); h = folds(x, f, k.get('seed', 0)); o['h'] = o['h'] + h; q = np.clip(h / 2.6e-3 / max(f, .01), 0, 1.3); o['col'] = o['col'] * (.86 + .17 * q ** .8)[:, None]; return o
def seams(x, o, k=1.):
    """袖ぐり・脇の縫い線（滑らかな解析線）"""
    if 'sa' in x.a: l = np.exp(-((x.a['sa'] + .02) / .012) ** 2) * k
    else: l = np.exp(-(x.a['ang'] / .035) ** 2) * k
    o['col'] = o['col'] * (1 - .25 * l)[:, None]; o['h'] = o['h'] - 6e-4 * l; return o
def kasuri(uv, c0, c1, p=.055, seed=0):
    """絣: かすれた十字と井桁"""
    q = uv / p; i = np.floor(q); f = q - i - .5; odd = (i.sum(1) % 2) > 0; j = noise(uv, (420, 60), seed) * .035; j2 = noise(uv, (60, 420), seed + 1) * .035; a, b = np.abs(f[:, 0] + j), np.abs(f[:, 1] + j2); cr = ss(.075, .045, np.minimum(np.where(b < .24, a, 9), np.where(a < .24, b, 9))); sq = ss(.05, .03, np.abs(np.maximum(a, b) - .2)); k = np.where(odd, cr, sq * .85) * np.clip(.75 + .5 * noise(uv, 300, seed + 2), 0, 1); return mix(np.tile(C(c0), (len(uv), 1)) * (1 + .12 * noise(uv, (30, 700), 4))[:, None], C(c1), k)
def floral(uv, bg, cols, p=.045, seed=0, leaf='#4e6a45', size=1.):
    c = np.tile(C(bg), (len(uv), 1)); u2 = uv + .004 * np.stack([noise(uv, 60, 1), noise(uv, 60, 2)], 1)
    for k in range(3):
        o = np.array([.37 * k, .61 * k]); q = u2 / p + o; i = np.floor(q).astype(int) & 31; r1, r2, r3 = _lat(60 + k + seed, 2)[i[:, 0], i[:, 1]], _lat(70 + k + seed, 2)[i[:, 0], i[:, 1]], _lat(80 + k + seed, 2)[i[:, 0], i[:, 1]]; d = q - np.floor(q) - .5 - np.stack([r1 - .5, r2 - .5], 1) * .4; r = np.hypot(d[:, 0], d[:, 1]) / size; a = np.arctan2(d[:, 1], d[:, 0]) + r3 * 6; pet = .20 + .06 * np.cos(a * 5); m = (r3 > .25)
        lf = (np.abs(np.sin(a * 1.5 + 1)) > .93) & (r < .36) & m; c = mix(c, C(leaf), lf * .8); pal = np.array([C(z) for z in cols])[(r3 * 7.9).astype(int) % len(cols)]; c = mix(c, pal * (1 - .25 * ss(.05, .2, r))[:, None], ss(.02, -.01, r - pet) * m); c = mix(c, C('#e8c860'), ss(.055, .04, r) * m)
    return c
def leopard(uv, bg='#c08a4e', p=.034):
    w = uv + .006 * np.stack([noise(uv, 38, 1), noise(uv, 38, 2)], 1); d, d2, i = cells(w * [1, .8], 1 / p, 5); r = .38 + .1 * i; a = noise(w, 75, 7); ring_ = (np.abs(d - r * .82) < .12 + .05 * a) & (a > -.45); c = np.tile(C(bg), (len(uv), 1)) * (1 + .1 * noise(uv, 40, 3))[:, None]; c = mix(c, C('#7d4f28'), ss(r * .82, r * .6, d) * .75); return mix(c, C('#1c130f'), ring_ * .95)
def stripes(uv, cols, w, ax=0, wob=.0006): t = (uv[:, ax] + wob * noise(uv, 50, 4)) / sum(w); t = (t - np.floor(t)) * sum(w); o = np.zeros((len(uv), 3)); a = 0; [o.__setitem__((t >= sum(w[:i])) & (t < sum(w[:i + 1])), C(c)) for i, c in enumerate(cols)]; return o
def check(uv, bg, lines, p=.06):
    c = np.tile(C(bg), (len(uv), 1))
    for col, off, w, al in lines:
        for ax in (0, 1): t = uv[:, ax] / p + off; t = np.abs(t - np.floor(t) - .5) * p; c = mix(c, C(col), ss(w, w * .7, t) * al)
    return c
def denim(uv, P, c='#33435c', fade=.5): n = noise(uv, (1200, 120), 1) * .5 + noise(uv, (120, 900), 2) * .4; c = np.tile(C(c), (len(uv), 1)); return c * (1 + .16 * n + .12 * fbm(P, 20, 3, 4))[:, None]
def disk(p, c, r): return ss(r, r * .8, np.hypot(p[:, 0] - c[0], p[:, 1] - c[1]))
def buttons(x, r, ys, cx=0., col='#e8e2d4', holes=True):
    """前中心のボタン。b座標(dm)。戻り: 適用関数"""
    b = x.a['b']; fr = b[:, 2] > .25; k = np.zeros(x.n)
    for y in ys: k = np.maximum(k, disk(b, (cx, y), r) * fr)
    def ap(o): o['col'] = mix(o['col'], C(col), k); o['h'] = o['h'] + 1.1e-3 * k; o['rough'] = np.where(k > .5, .35, o['rough']); return o
    return ap
def rect(b, x0, x1, y0, y1): return np.maximum(np.maximum(x0 - b[:, 0], b[:, 0] - x1), np.maximum(y0 - b[:, 1], b[:, 1] - y1))   # 外側正
def pocket(x, o, x0, x1, y0, y1, front=True, flap=0, open_=True):
    b = x.a['b']; m = (b[:, 2] > .25) if front else (b[:, 2] <= .2); d = rect(b, x0, x1, y0, y1); k = m & (d < 0); e = np.exp(-(d / .025) ** 2) * m; o['col'] = o['col'] * (1 - .28 * e)[:, None]; o['h'] = o['h'] + 7e-4 * ss(.0, -.03, d) * m
    if open_: t = np.exp(-((b[:, 1] - y1) / .02) ** 2) * k; o['col'] = o['col'] * (1 - .35 * t)[:, None]
    if flap: d2 = rect(b, x0 - .04, x1 + .04, y1 - flap, y1 + .05); o['h'] = o['h'] + 8e-4 * ss(0, -.03, d2) * m; o['col'] = o['col'] * (1 - .3 * np.exp(-(d2 / .022) ** 2) * m)[:, None]
    return o
def rubber(x, S):
    c = np.tile(C(S.get('shoe', '#23262c')), (x.n, 1)) * (1 + .08 * fbm(x.P, 30, 3, 2))[:, None]; y = x.P[:, 1]; so = ss(.028, .024, y); c = mix(c, C(S.get('sole', '#8a7a5c')), so); mud = ss(.10, .0, y + .04 * fbm(x.P, 30, 3, 5)) * S.get('mud', .5); c = mix(c, C('#7c6a50'), mud * .7); top_ = S.get('trim'); ro = .38 + .4 * mud + .05 * noise(x.P, 90, 1)
    if top_: k = ss(top_[0] - .035, top_[0] - .033, y); c = mix(c, C(top_[1]), k)
    return dict(col=c * fold_shade(x), rough=ro, skin=0, h=-1.2e-3 * np.exp(-((y - .029) / .003) ** 2))
