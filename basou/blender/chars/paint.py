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
    p = (np.asarray(p) * np.asarray(f) + seed * 3.17).astype(np.float32); d = p.shape[1]; i = np.floor(p); t = p - i; t = t * t * (3 - 2 * t); q = np.mod(i, 32) + t; return map_coordinates(_lat(seed, d), q.T, order=1, mode='grid-wrap', output=np.float32) * 2 - 1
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

PHOTO = dict(of='sys/skins/old_caucasian_female/old_lightskinned_female_diffuse.png', oe='skins01/skins/onlytheghosts_old_eurasian_female/old_eurasian_female_diffuse.png', oa='sys/skins/old_asian_female/old_lightskinned_female_diffuse2.png',
             me='skins01/skins/onlytheghosts_middle_aged_eurasian_female/middleage_eurasian_female_diffuse.png', ma='sys/skins/middleage_asian_female/middleage_lightskinned_female_diffuse2.png', ya='sys/skins/young_asian_female/young_lightskinned_female_diffuse3.png',
             ye='skins01/skins/onlytheghosts_young_eurasian_female/young_eurasian_female_diffuse.png', ym='sys/skins/young_asian_male/young_lightskinned_male_diffuse3.png', mm='sys/skins/middleage_asian_male/middleage_lightskinned_male_diffuse2.png', om='sys/skins/old_asian_male/old_lightskinned_male_diffuse2.png', ox='skins02/skins/onlytheghosts_old_eurasian_male/old_eurasian_male_diffuse.png')
@lru_cache(3)
def _photo(k):
    """CC0 の肌写真 → (細部の比率, ゆるい色むらの比率, 起伏)。焼き込まれた明暗は弱める"""
    import os; from PIL import Image; from scipy.ndimage import gaussian_filter as gf
    a = np.asarray(Image.open(os.path.join(os.environ.get('MH_CC0', '/tmp/basou_work/cc0/mh'), PHOTO[k])).convert('RGB'), np.float32) / 255; bl = lambda i, s: np.stack([gf(i[..., c], s) for c in range(3)], 2)
    cf = os.path.join(os.environ.get('CHAR_CACHE', '/tmp/basou_work/H1/cache'), k + '.npz')
    if os.path.exists(cf): z = np.load(cf); return tuple(z[q].astype(np.float32) for q in 'abcd')
    from PIL import Image as I_; N = a.shape[0]; dn = lambda i, n: np.stack([np.asarray(I_.fromarray(i[..., c]).resize((n, n), I_.BOX)) for c in range(3)], 2); upz = lambda i: np.stack([np.asarray(I_.fromarray(i[..., c]).resize((N, N), I_.BICUBIC)) for c in range(3)], 2)
    lo = upz(bl(dn(a, N // 8), 26 / 8)); vl = upz(bl(dn(a, N // 32), 150 / 32)); L = a.mean(2); h = gf(L, .7) - gf(L, 6); h2 = gf(L, 1.6) - gf(L, 14); o = [q.astype(np.float16) for q in (np.clip(a / lo, .45, 1.35), np.clip(lo / vl, .6, 1.4), np.clip(h, -.09, .05), np.clip(h2, -.12, .06))]; os.makedirs(os.path.dirname(cf), exist_ok=True); np.savez(cf, **dict(zip('abcd', o))); return tuple(q.astype(np.float32) for q in o)
def photo(x, S):
    """写真を混ぜて引く → 細部(n,3), 色むら(n,3), 起伏, 起伏(大)"""
    u, v = x.a['mhu'], x.a['mhv']; c = [(1 - v) * 2048 - .5, u * 2048 - .5]; o = [0, 0, 0, 0]
    for k, w in S['photo'].items():
        for i, m in enumerate(_photo(k)): o[i] = o[i] + w * (np.stack([map_coordinates(m[..., j], c, order=1, mode='nearest') for j in range(3)], 1) if m.ndim == 3 else map_coordinates(m, c, order=2, mode='nearest'))
    return o
def curve3(pts, n=4):
    p = np.array(pts, float); q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); o = []
    for i in range(1, len(q) - 2):
        for t in np.linspace(0, 1, n, endpoint=False): o.append(.5 * ((2 * q[i]) + (-q[i - 1] + q[i + 1]) * t + (2 * q[i - 1] - 5 * q[i] + 4 * q[i + 1] - q[i + 2]) * t * t + (-q[i - 1] + 3 * q[i] - 3 * q[i + 1] + q[i + 2]) * t ** 3))
    return np.array(o + [p[-1]])

def skin(x, S):
    """写真ベースの肌。S: photo, tone, age, wr(皺), red, spots, browf(眉の絵), brow(色), stubble, lip, lipk, makeup, scalp(関数 Pb→符号つき), hair(色)"""
    b = x.a['Pb']; X = chart(b); A = S.get('age', .5); P = x.P; sd = S.get('seed', 1); wr = S.get('wr', A); isface = 'lips' in x.a; ax = np.abs(X[:, 0]); XX = np.stack([ax, X[:, 1]], 1); n = x.n
    head = ss(5.3, 5.5, b[:, 1]) if isface else np.zeros(n); face = head * ss(.55, .8, b[:, 2]); hand = 0. if isface else 1.
    lid = x.a.get('lid', np.zeros(n)); lip = ss(.35, .75, x.a['lips']) if isface else np.zeros(n)
    tone = C(S['tone']); has = 'mhu' in x.a and S.get('photo')
    big = fbm(P, 22, 3, sd + 2); med = fbm(P, 70, 3, sd + 4); fine = fbm(P, 260, 3, sd)
    if has:
        D, lo, h1, h2 = photo(x, S); q = np.clip(ss(.008, .035, lid) + (0 if not isface else 0), 0, 1)
        if isface:   # 写真側の頭髪・目・歯の写り込みを消す
            from hair import field; ph = ss(-.34, -.10, field('male')(b)) * head; q = np.maximum(q, ph); D = np.where(lip[:, None] > .02, mix(D, np.clip(D, .82, 1.0) , lip), D); h1 = h1 * (1 - .8 * lip); eyeb = G(XX, (.33, 7.27), (.20, .055)); q = np.maximum(q, ss(.45, .8, eyeb) * (lid > .01)); lo = mix(lo, np.ones(3), np.maximum(.35, np.maximum(q, .75 * ss(.3, .9, G(XX, (.33, 7.27), (.25, .10))))))
        else: lo = mix(lo, np.ones(3), .3)
        if isface: lo = mix(lo, np.ones(3), ss(-.52, -.24, field('male')(b)) * head)   # 写真の刈り上げの境目を消す
        if isface: q = np.maximum(q, .7 * ss(.45, .1, b[:, 2]) * head)   # 後ろ首の写真むらは弱める
        D = mix(D, np.ones(3), q); h1 = h1 * (1 - q); h2 = h2 * (1 - q)
    else: D = np.ones((n, 3)); lo = D; h1 = h2 = np.zeros(n)
    kd = .75 + .35 * wr; c = tone * np.clip(1 + (D - 1) * kd, .4, 1.3) * np.clip(lo, .82, 1.16) ** .55 * (1 + .035 * big + .03 * med + .025 * fine)[:, None] + np.stack([.010 * med, -.008 * med, -.014 * big], 1)
    h = (h1 * 5.6e-3 + h2 * 1.9e-3) * (.35 + .95 * wr) * (1 if not isface else 1 - .8 * ss(.55, .25, b[:, 2]) * head)
    # 毛穴・肌理
    if isface:
        d, d2, _ = cells(X + .003 * np.stack([noise(b, 40, 3), noise(b, 40, 4)], 1), 78, 3); por = np.exp(-(d / .27) ** 2) * (.25 + .75 * np.clip(G(XX, (0, 6.98), (.22, .2)) + .8 * G(XX, (.36, 6.92), (.22, .2)) + .5 * G(XX, (0, 7.6), (.4, .15)), 0, 1)) * face * (1 - lip); d, d2, _ = cells(X * [1, 1.25], 120, 5); kir = ss(0, .30, d2 - d) - .7
        h = h - 5.5e-5 * por * (.6 + .5 * A) + 2.2e-5 * kir * (1 - lip) * (.7 + .5 * A); c = c * (1 - .07 * por)[:, None] * [1.0, .985, .98]
    else: d, d2, _ = cells(np.stack([x.uv[:, 0], x.uv[:, 1]], 1), 1 / .0011, 5); kir = ss(0, .30, d2 - d) - .7; h = h + 3.5e-5 * kir * (.5 + A)
    h = h + fine * 3e-5 * (1 + A)
    # 深い皺（写真の皺に重ねて効かせる）
    crease = np.zeros(n)
    if isface and wr > .12:
        side = ss(.12, -.12, X[:, 0]); wob = np.stack([noise(b, 6, sd), noise(b, 6, sd + 9)], 1) * .022; Y = X + wob; Y[:, 0] = np.abs(Y[:, 0]) + side * .014; Y[:, 1] += side * .016 + .014 * noise(b, 2.3, sd + 31)
        for j, (pts, w, dep, age) in enumerate(WR + NECK):
            a = ss(age - .22, age + .3, A) * wr
            if a <= 0: continue
            d, t = dcurve(Y, pts, w * 5); m = np.isfinite(d); q = d[m] / w / (.8 + .35 * noise(b[m], 11, sd + j)); e = (ss(0, .18, t[m]) if pts[0][0] > .02 else 1) * ss(1, .6, t[m]) * a * np.clip(.62 + .8 * noise(b[m], 7, sd + 3 + j), 0, 1.3); g = np.exp(-np.abs(q) ** 1.5); h[m] += dep * S.get('crk', .62) * 1e-3 * e * (-g + .42 * np.exp(-((np.abs(q) - 2) / 1.2) ** 2)); crease[m] = np.maximum(crease[m], g * e * dep)
    c = c * (1 - np.clip(crease * .15 * S.get('crk', .62) / .62, 0, .36))[:, None] * mix(np.ones(3), np.array([1.03, .95, .90]), np.clip(crease, 0, 1))
    # 血色: 鼻・頬・あご・耳・まぶた・指の関節
    red = np.array([.055, -.05, -.045]) * S.get('red', 1); r = np.zeros(n)
    if isface:
        for (cx, cy), sx, k in (((0, 6.92), (.15, .13), .8), ((.42, 6.95), (.2, .17), .75), ((.0, 6.3), (.2, .12), .3), ((.33, 7.27), (.20, .10), .55)): r += k * G(XX, (cx, cy), sx)
        ear = ss(.76, .84, np.abs(b[:, 0])) * ss(6.5, 6.8, b[:, 1]); r += .75 * ear; r *= head; c = c * (1 - .10 * A * G(XX, (.33, 7.2), (.2, .11)))[:, None] * mix(np.ones(3), np.array([.96, .97, 1.03]), .5 * G(XX, (.33, 7.17), (.17, .06)) * (.4 + A))
        rr = ss(.30, .75, fbm(np.stack([X[:, 0] * 5.5 + big, X[:, 1] * 3.5], 1), 2.2, 4, sd + 77) * .5 + .5) * (G(XX, (.42, 6.95), (.2, .18)) + G(XX, (0, 6.95), (.1, .1))); r += .55 * rr * A * face   # 毛細血管のむら
    elif 'kn' in x.a: r += .75 * x.a['kn']; h = h - 3.2e-4 * x.a['kn'] * A * np.clip(noise(P * [1, 1, 1], 520, 5) * .6 + .5, 0, 1) * 0
    c = c + red * (r * (.85 + .4 * med))[:, None]
    # 静脈
    ve = np.zeros(n)
    if isface: ve = ss(.86, .97, 1 - np.abs(noise(np.stack([X[:, 0], X[:, 1]], 1), 4.2, sd + 5) + .5 * noise(X, 9, sd + 6))) * G(XX, (.72, 7.5), (.12, .2)) * .6 * A
    elif 'kn' in x.a and A > .3: ve = ss(.80, .98, 1 - np.abs(noise(P * [1.4, 1, .6], 48, sd + 5) + .35 * noise(P, 90, sd + 6))) * A * ss(.05, .3, x.a.get('back', np.ones(n))); h = h + 5.5e-4 * ve * (A > .7)
    c = mix(c, c * [.80, .93, 1.02], .5 * ve)
    # しみ・そばかす・ほくろ
    if S.get('spots', 0) > 0:
        base = X if isface else x.uv * 10
        for f, th, k, e in ((6, .22, .20, 1), (13, .17, .20, .5), (30, .13, .13, .35)):
            U = base + .035 * np.stack([noise(base, 14, sd + 8), noise(base, 14, sd + 6)], 1) + .012 * np.stack([noise(base, 45, sd + 1), noise(base, 45, sd + 2)], 1); d, _, i = cells(U, f * .55, int(f) + sd); wh = (.22 + ss(.3, .62, ax) + .4 * ss(7.5, 7.8, X[:, 1])) * (1 - .8 * ss(.45, .1, b[:, 2])) if isface else .8; s = ss(th * 1.7, th * .3, d / (.4 + i)) * (i > 1 - S['spots'] * .5 * e) * np.clip(wh, 0, 1.2) * np.clip(.75 + .7 * med, 0, 1.2) * (1 - lip); c = mix(c, c * [.66, .54, .44], np.clip(s * k * 1.9, 0, .72))
    if isface and S.get('lentigo'):
        for i, (mx, my, mr) in enumerate(S['lentigo']):
            U = X + mr * .55 * np.stack([noise(X, 1.6 / mr, sd + i), noise(X, 1.6 / mr, sd + i + 40)], 1) + mr * .18 * np.stack([noise(X, 5 / mr, sd + i), noise(X, 5 / mr, sd + i + 40)], 1); q = np.hypot(U[:, 0] - mx, (U[:, 1] - my) * 1.15) / mr; k = ss(1.25, .60, q) * (.78 + .22 * ss(.45, .95, q)) * np.clip(.8 + .5 * med, .4, 1.1) * face * (1 - lip); c = mix(c, c * [.70, .58, .47], S.get('lentk', .48) * k); h = h + 4e-5 * k
    if isface and S.get('mole'):
        for mx, my, mr in S['mole']: q = ss(1.15, .7, np.hypot(X[:, 0] - mx, X[:, 1] - my) / mr) * face; c = mix(c, C('#4a2f22'), q * .85); h = h + q * 5e-4
    ro = .50 + .05 * med + .05 * A - .07 * h1 / .05
    if isface:
        ro = ro - .10 * G(XX, (0, 7.3), (.16, .9)) * face - .05 * G(XX, (0, 6.95), (.14, .14)) + .03 * ss(.5, .7, ax)
        # 唇: 写真の凹凸＋縦じわ、湿り
        lc = C(S.get('lip', '#a8695c')) * np.clip(1 + (D @ [.4, .4, .2] - 1)[:, None] * .9 + .07 * noise(b * [3, 1, 1], 14, sd)[:, None], .75, 1.15); edge = np.clip(x.a['lips'], 0, 1); lk = ss(.12, .85, edge + .10 * noise(b, 26, sd + 2)); c = mix(c, lc, lk * S.get('lipk', .75)); gv = noise(np.stack([X[:, 0] * 34 + .8 * noise(b, 14, 2), X[:, 1] * 3], 1), 1, sd + 1); h = h - lip * 1.7e-4 * (1 - np.abs(gv)) ** 3 * (.6 + A); ro = ro - .17 * lip * (.6 + .4 * noise(b, 20, 6)) - .06 * S.get('makeup', 0) * lip
        seam = np.exp(-((X[:, 1] - 6.6) / .014) ** 2) * (ax < .3) * face * lip; c = c * (1 - .25 * seam)[:, None]
        # 化粧
        mk = S.get('makeup', 0)
        if mk: c = mix(c, c * [1.02, .84, .86], .55 * mk * G(XX, (.46, 6.93), (.16, .13))); c = mix(c, C('#7d5a78') if mk > .8 else C('#8a6250'), .38 * mk * G(XX, (.35, 7.37), (.17, .05)))
        # まぶたの縁: 粘膜の湿り→まつげの際
        we = ss(.80, 1., lid); c = mix(c, C('#b5685a'), .55 * ss(.12, .30, lid) * (1 - we) ); c = mix(c, C(S.get('lash', '#2b1d18')), np.clip(we * S.get('lashk', .6) * .95, 0, 1)); ro = np.where(lid > .12, .22, ro)
        # 眉
        if S.get('browf') is not None:
            bk = np.clip(S['browf'](b) * S.get('browk', 1) * 1.35, 0, 1) * S.get('browa', .9); c = mix(c, C(S.get('brow', '#2a2320')) * (1 + .25 * noise(P, 900, 2))[:, None], bk); h = h + bk * 3.2e-4; ro = mix(ro[:, None], np.array([.62]), bk)[:, 0]
        else: bp = [(.13, 7.445), (.3, 7.525), (.45, 7.52), (.6, 7.445)]; d, t = dcurve(XX, bp, .12); m = np.isfinite(d); bk = np.zeros(n); w = S.get('browk', 1) * (.045 * ss(-.05, .2, t[m]) * (1 - .75 * ss(.45, 1, t[m])) + .008); bk[m] = ss(1.15, .35, np.abs(d[m]) / w) * .75 * S.get('browa', .9); c = mix(c, C(S.get('brow', '#2a2320')), bk)
        # 無精ひげ: 毛根の点＋青み
        if S.get('stubble', 0) > 0:
            be = np.clip(G(XX, (.0, 6.52), (.40, .30)) + .95 * G(XX, (.55, 6.62), (.26, .32)) + .5 * G(XX, (.70, 6.95), (.10, .3)), 0, 1) * ss(6.90, 6.78, X[:, 1] - .25 * ss(.45, .7, ax)) * ss(5.95, 6.2, X[:, 1]) * (1 - lip) * face; d, _, i = cells(X * [1, .62] + .004 * np.stack([noise(b, 50, 7), noise(b, 50, 8)], 1), 62, 9); dot = ss(.36, .14, d) * (i > .15); d, _, i = cells(X * [1, .55], 95, 12); dot = np.maximum(dot, .7 * ss(.34, .14, d) * (i > .3)) * .62; bc = C(S.get('beard', '#3a3a3e')); lt = bc.mean() > .4; c = mix(c, c * [.74, .82, .90] if not lt else c * [.96, .98, 1.0], .85 * be * S['stubble']); c = mix(c, bc, np.clip(dot * be * S['stubble'] * 1.05, 0, .9)); h = h + dot * be * 7e-5
        if S.get('mustache'): k = ss(1.15, .4, np.hypot((ax - .12) / .19, (X[:, 1] - 6.735 + ax * .25) / .055)) * face; c = mix(c, C(S['mustache']) * .7, k * .55)
        # 生え際から頭皮の毛根
        if S.get('scalp') is not None:
            s = S['scalp'](b); th = np.arctan2(b[:, 0], b[:, 2] - .45); st = noise(np.stack([th * 120 + b[:, 1] * 6 + 4 * noise(b, 3, 5), b[:, 1] * 6], 1), 1, sd + 21); st2 = noise(np.stack([th * 260 + 6 * noise(b, 5, 6), b[:, 1] * 9], 1), 1, sd + 22); hm_ = S.get('hem', (-.10, .22)); hw = (hm_[1] - hm_[0]) / .32; k = np.clip(ss(*hm_, s + hw * (.10 * st + .05 * st2 + .05 * noise(b, 5, sd + 23))) * (.62 + .30 * st + .15 * st2 + .35 * ss(.02, .2, s)), 0, 1); c = mix(c, C(S.get('scalpcol', S['hair'])) * S.get('scalpc', .75) * (.85 + .2 * st)[:, None], k * S.get('scalpk', .9) * head); ro = np.where(k > .4, .7, ro)
    if 'nail' in x.a: k = ss(.3, .6, x.a['nail']); c = mix(c, C('#cf9f8c') * (1 - .1 * A) * (1 + .05 * noise(P * [1, .2, 1], 600, 2))[:, None], k * .85); ro = ro - .18 * k; h = h * (1 - .8 * k)
    ao = np.clip(x.ao, 0, 1)
    if isface: ao = np.maximum(ao, .80 * ss(.0, .05, lid))   # 開いた目では隠れるまぶたの面。閉じたとき黒くならないように
    if isface: ao = 1 - (1 - ao) * (1 - .72 * ss(6.45, 6.05, b[:, 1] - .30 * ss(.2, .8, b[:, 2])))   # 首・胸元: 影は実時間の光が付けるので、絵には焼き込みすぎない（顔と別人の色になるのを防ぐ）
    o = ao ** .7; hk = (k_scalp(S, b) if isface else 0) * np.ones(n); c = c * mix((o[:, None] ** np.array([.66, 1.0, 1.09])) ** .85, np.tile((.45 + .55 * o)[:, None], (1, 3)), hk)
    sk = np.ones(n); oc = (1 - ao) if isface and getattr(x.part, 'grp', '') == 'head' else 0.
    if isface: sk = 1 - .85 * np.clip(bk, 0, 1); sk = sk * (1 - .9 * k_scalp(S, b)); sk = np.where(lid > .6, .4, sk); sk = sk * (.80 + .20 * np.clip(ss(.78, .85, np.abs(b[:, 0])) * ss(6.45, 6.75, b[:, 1]) * ss(7.75, 7.6, b[:, 1]), 0, 1))   # .8=ふつうの肌, 1=光が透ける薄い所(耳)
    return dict(col=np.clip(c, 0, 1), rough=np.clip(ro, .2, .9), skin=sk, h=h, metal=oc)
def k_scalp(S, b): return ss(0, .15, S['scalp'](b)) if S.get('scalp') is not None else 0

def eye(x, S):
    """uv: 眼球の正面からの角度座標（虹彩半径=.5）。白目の血管・黄ばみ、虹彩の放射模様と縁、瞳孔"""
    u = x.uv * 2; r = np.hypot(u[:, 0], u[:, 1]); th = np.arctan2(u[:, 1], u[:, 0]); A = S.get('age', .5); n = x.n; mb = lambda t, k: np.stack([np.cos(th) * k + t, np.sin(th) * k], 1)
    sc = np.array([.86, .815, .765]) * (1 - .06 * A) - np.array([0, .03, .075]) * A; c = np.tile(sc, (n, 1)) * (1 + .03 * noise(u, 3, 2))[:, None]; w = np.stack([th * 5 + 1.1 * noise(u, 1.6, 3), r * .9], 1); v = np.minimum(np.abs(noise(w, 1.7, 8)), np.abs(noise(w * 2.3, 1.7, 9)) * 1.6); c = mix(c, C('#b4574a'), ss(.075, .0, v) * ss(1.25, 2.4, r) * (.28 + .30 * A)); c = mix(c, C('#c98b78'), .55 * ss(1.7, 2.9, r))
    ir = C(S.get('iris', '#3b2317')); f1 = noise(np.concatenate([mb(0, 9), r[:, None] * .7], 1), 1, 6); f2 = noise(np.concatenate([mb(3, 22), r[:, None] * 1.4], 1), 1, 7); ic = ir * (1.25 + .55 * f1 + .40 * f2)[:, None] + np.outer(ss(.38, .5, r) * ss(.95, .55, r), C('#5a3a20') * .55); ic = ic * (1 - .25 * ss(.35, -.6, u[:, 1] * 1.))[:, None]; ic = mix(ic, C('#0d0806'), ss(.80, 1.0, r + .03 * f1) * .9); ic = mix(ic, C('#030202'), ss(.41, .36, r + .01 * f1))
    if A > .7: ic = mix(ic, C('#9a958f'), .42 * np.exp(-((r - .95) / .075) ** 2) * (A - .5) * 2)   # 老人環
    c = mix(c, ic, ss(1.05, .95, r)); c = c * (1 - .50 * ss(.25, 1.5, u[:, 1]) * ss(3.2, 1.5, r) - .12 * ss(1.4, 2.4, r))[:, None]; c = c * (np.clip(x.ao, .35, 1) ** .5)[:, None]
    return dict(col=c, rough=np.where(r < 1.1, .06, .16), skin=0)
def _mhimg(p, uv):
    from skinparts import look; return look(p, uv)[:, :3]
def teeth(x, S):
    """歯と歯ぐき。写真素材の色を日本の高齢者らしく黄ばませる"""
    c = _mhimg('sys/teeth/teeth_base/teeth.png', x.uv).astype(float); g = ss(.10, .28, c[:, 0] - c[:, 1]); A = S.get('age', .5); L = c.mean(1); y = x.P[:, 1]; t = np.array([.83, .775, .675]) * (1 - .08 * A) - np.array([0, .025, .065]) * A; tc = t * np.clip(.55 + .75 * L, .35, 1.12)[:, None] * (1 + .05 * noise(np.stack([x.P[:, 0] * 700, y * 60], 1), 1, 2))[:, None]; c = mix(tc, np.array([.60, .27, .25]) * np.clip(.45 + 1.4 * L, .4, 1.2)[:, None], g); dz = x.part.V[:, 2].max() - x.P[:, 2]; bk = ss(.005, .026, dz); c = c * (1 - .62 * bk)[:, None]; return dict(col=c, rough=.24 + .12 * g + .3 * bk, skin=.35 * g, metal=.12 + .7 * bk)
def tongue(x, S): c = _mhimg('sys/tongue/tongue01/tongue01_diffuse.png', x.uv).astype(float); L = c.mean(1); c = np.array([.62, .30, .28]) * np.clip(L / .62, .5, 1.25)[:, None]; dz = x.part.V[:, 2].max() - x.P[:, 2]; return dict(col=c * (1 - .7 * ss(.008, .035, dz))[:, None], rough=.36, skin=.5, h=noise(x.P, 1100, 3) * 6e-5, metal=.25 + .6 * ss(.008, .035, dz))
def oral(x, S): b = x.a['Pb']; k = ss(1.35, .75, b[:, 2]); c = mix(np.tile(C('#7c3a34'), (x.n, 1)), C('#1c0807'), k); return dict(col=c, rough=.62, skin=.3, metal=.45 + .5 * k)
def lash(x, S): return dict(col=np.tile(C(S.get('lashc', '#1d1512' if S.get('age', 0) < .8 or S.get('makeup') else '#4a413b')), (x.n, 1)), rough=.6, skin=0)
def browhair(x, S):
    """眉の毛1本ずつ。uv.x=毛の番号(乱数) uv.y=根元→毛先"""
    i = np.floor(x.uv[:, 0] * 1000 + .01) / 40; i = np.clip(i, 0, 1); c = C(S.get('brow', '#2a2320')); w = C(S.get('brow2', S.get('brow', '#2a2320'))); g = ss(.35, .8, i); return dict(col=(c * (1 - g[:, None]) + w * g[:, None]) * (.72 + .5 * np.mod(i * 7.31, 1))[:, None], rough=.6, skin=0, metal=.2)
def frame(x, S): f = fbm(x.P, 160, 3, 4); return dict(col=np.tile(C(S.get('frame', '#2b1c14')), (x.n, 1)) * (1 + .35 * f)[:, None], rough=.24, skin=0, metal=S.get('framem', 0.))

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
