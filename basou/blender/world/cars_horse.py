"""乗れる馬。骨と筋肉の丸テーパー円柱を滑らかにつないだ1つの場から、動く部品ごとに切り出す(静止時に継ぎ目が出ない)"""
from cars import *
def rc(P, a, b, ra, rb, sx=1.):
    a, b = V(a), V(b); Q = P.copy(); cx = (a[0] + b[0]) / 2; Q[:, 0] = (Q[:, 0] - cx) / sx + cx; ba = b - a; t = np.clip(((Q - a) @ ba) / max(ba @ ba, 1e-9), 0, 1); return (np.linalg.norm(Q - (a + t[:, None] * ba), axis=1) - (ra + (rb - ra) * t)) * min(1, sx)
BODY = [((0, 1.25, -.60), (0, 1.22, -.12), .275, .295, .86, .12), ((0, 1.19, -.12), (0, 1.17, .34), .312, .275, .80, .12), ((0, 1.45, .30), (0, 1.40, -.02), .115, .115, .55, .12), ((0, 1.42, -.05), (0, 1.43, -.45), .10, .115, .8, .12), ((0, 1.13, .44), (0, 1.05, .60), .20, .12, .95, .10)]
BODY2 = [((.115, 1.36, -.50), (.13, 1.20, -.72), .175, .165, .85, .07), ((.10, 1.36, -.42), (.17, 1.16, -.40), .12, .12, .7, .08), ((.13, 1.32, .30), (.165, 1.06, .50), .115, .105, .70, .06), ((.12, 1.28, .22), (.185, 1.02, .30), .12, .085, .6, .05), ((.085, 1.06, .56), (.06, 1.18, .60), .095, .09, 1, .05)]
# 筋肉の張り: 小さい k で重ねて溝を残す(肩甲・三頭・腰・尻の二頭・首の帯状筋・下腿)
MUS = [((.085, 1.50, .20), (.182, 1.16, .43), .058, .066, .62, .024), ((.148, 1.35, .12), (.198, 1.09, .26), .072, .076, .62, .026), ((.075, 1.19, .575), (.085, 1.03, .565), .078, .062, .95, .022), ((.095, 1.45, -.38), (.170, 1.25, -.36), .085, .070, .75, .028), ((.085, 1.43, -.62), (.150, 1.10, -.80), .100, .078, .85, .024), ((.165, 1.42, -.33), (.175, 1.37, -.40), .060, .055, .9, .07)] + [((.228, 1.29 - i * .004, .02 - i * .062), (.221, 1.09 + i * .008, -.015 - i * .062), .0125, .012, 1, .022) for i in range(5)]
MUSN = [((.068, 1.85, .89), (.112, 1.35, .50), .038, .073, .8, .022), ((.048, 1.84, .72), (.082, 1.50, .36), .043, .068, .7, .025), ((.046, 1.70, .97), (.072, 1.31, .66), .030, .053, .9, .022)]
NECK = [((0, 1.30, .46), (0, 1.60, .72), .235, .160, .60, .14), ((0, 1.60, .72), (0, 1.90, .95), .160, .108, .66, .09), ((0, 1.52, .42), (0, 1.92, .80), .085, .075, .55, .08), ((0, 1.30, .62), (0, 1.74, .90), .10, .075, .7, .07)]
HEAD = [((0, 1.93, 1.00), (0, 1.76, 1.24), .118, .076, .74, .05), ((0, 1.76, 1.24), (0, 1.60, 1.42), .073, .060, .86, .04), ((0, 1.80, 1.03), (0, 1.63, 1.33), .080, .043, .60, .04), ((0, 1.585, 1.415), (0, 1.565, 1.445), .058, .050, .98, .02), ((0, 1.535, 1.40), (0, 1.53, 1.425), .030, .028, 1.1, .015)]
HEAD2 = [((.045, 1.79, 1.06), (.040, 1.74, 1.12), .070, .060, .55, .03), ((.062, 1.905, 1.085), (.060, 1.885, 1.125), .030, .026, 1, .02), ((.045, 1.78, 1.24), (.028, 1.66, 1.38), .022, .016, 1, .03), ((.036, 1.605, 1.452), (.038, 1.60, 1.455), .022, .020, 1, .012)]
FL = [((.15, 1.12, .40), (.185, .84, .46), .130, .078, .80, .07), ((.185, .84, .46), (.176, .60, .468), .080, .052, .95, .05), ((.176, .60, .468), (.176, .52, .470), .050, .052, 1, .03), ((.165, .92, .52), (.182, .74, .50), .06, .05, .9, .05), ((.200, .88, .505), (.186, .64, .490), .044, .028, .85, .016), ((.192, .87, .42), (.180, .64, .435), .042, .026, .9, .016)]
FS = [((.176, .555, .472), (.174, .48, .468), .053, .044, 1, .03), ((.174, .46, .470), (.172, .22, .462), .036, .034, .92, .03), ((.174, .46, .440), (.172, .22, .434), .020, .020, .9, .02), ((.172, .20, .455), (.172, .17, .458), .047, .045, 1, .03), ((.172, .16, .462), (.172, .095, .500), .036, .044, 1, .02)]
HL = [((.12, 1.20, -.56), (.20, .92, -.45), .205, .115, .74, .10), ((.20, .92, -.45), (.195, .66, -.66), .108, .056, .82, .06), ((.15, 1.05, -.72), (.185, .82, -.66), .110, .055, .7, .08), ((.195, .66, -.66), (.19, .58, -.735), .050, .050, .9, .03), ((.182, 1.28, -.50), (.216, 1.00, -.52), .112, .078, .70, .028), ((.215, .92, -.50), (.198, .69, -.660), .058, .032, .8, .018)]
HS = [((.19, .62, -.765), (.19, .53, -.722), .046, .046, .85, .03), ((.19, .53, -.715), (.182, .22, -.690), .042, .035, .92, .03), ((.19, .60, -.775), (.182, .22, -.722), .020, .020, .9, .02), ((.182, .20, -.694), (.182, .17, -.690), .048, .046, 1, .03), ((.182, .16, -.684), (.182, .095, -.645), .037, .045, 1, .02)]
def union(L, P, mirror=False):
    d = None
    for pr in L:
        for s in ((1, -1) if mirror else (1,)):
            a, b, ra, rb, sx, k = pr; e = rc(P, (a[0] * s, *a[1:]), (b[0] * s, *b[1:]), ra, rb, sx); d = e if d is None else smin(d, e, k)
    return d
def muscle(d, P):
    for pr in MUS + MUSN:
        for s_ in (1, -1): a, b, ra, rb, sx, k = pr; d = smin(d, rc(P, (a[0] * s_, *a[1:]), (b[0] * s_, *b[1:]), ra, rb, sx), k)
    return d
def base(P): return muscle(smin(smin(union(BODY, P), union(BODY2, P, True), .06), union(NECK, P), .12), P)
def F_(P):
    """全身の場"""
    d = smin(base(P), smin(union(HEAD, P), union(HEAD2, P, True), .02), .05); L = None
    for Q, k in ((FL, .07), (HL, .09), (FS, 0), (HS, 0)):
        e = union(Q, P, True); L = e if L is None else np.minimum(L, e) if not k else smin(L, e, .02)
        d = smin(d, e, k or .025)
    return d
def rot2(a): return rx(a)
@B('horse', 'animal')
def horse(m):
    m.tintc = '#6b3f22'; m.aodist = .5; m.aomin = .42; MT = 'M_coat'; HD = np.array([.16, .13, .115])
    def nz(p, f): return np.sin(p[:, 0] * f * 1.7 + 1.3) * np.sin(p[:, 1] * f * 2.1 + .7) * np.sin(p[:, 2] * f * 1.3 + 2.1)
    def col(p, n):
        """毛色の濃淡(色そのものは tint): 下肢・鼻先は暗く、腹は淡く"""
        g = 1 - .88 * sm(.78, .50, p[:, 1]); g = g * (1 + .10 * nz(p, 8) + .05 * nz(p, 23)); g = g * (1 + .16 * sm(-.2, -.9, n[:, 1]) * sm(.8, .95, p[:, 1])); hd = sm(1.46, 1.54, p[:, 1]) * sm(1.0, 1.06, p[:, 2]); g = g * (1 - .62 * hd * sm(1.33, 1.44, p[:, 2])); C = np.stack([g, g * (1 - .05 * hd), g * (1 - .06 * hd)], 1)
        if len(p):
            for h_, k_ in ((.020, .7), (.042, .5)): cv = (sum(F_(p + d) + F_(p - d) for d in np.eye(3) * h_) - 6 * F_(p)) / h_ * .5; cv = cv - np.median(cv); C = C * np.clip(1 + k_ * np.where(cv < 0, cv * 1.5, cv * .7), .42, 1.30)[:, None]
        w = 0 * p[:, 1];     # 足の白は tint を掛けると橙になるので付けない
        C = C * (1 - w[:, None]) + np.array([1.9, 2.3, 2.8]) * w[:, None]; bz = hd * sm(.020, .010, np.abs(p[:, 0]) + .004 * nz(p, 60)) * sm(1.62, 1.66, p[:, 1]) * (n[:, 1] > .0) * sm(1.93, 1.88, p[:, 1]); return C * (1 - bz[:, None]) + np.array([1.9, 2.3, 2.8]) * bz[:, None]
    def flesh(own, lo, hi, h, tris, half, mg=.07, r=.03, clip=None, mir=False):
        """全身の場を、自分の骨から mg 以内だけ切り出す"""
        def f(P): o = union(own, P, mir) - mg; o = o if clip is None else np.maximum(o, clip(P)); return rmax(F_(P), o, r)
        T = hull(f, lo, hi, h, tris, half=half, relax=3); g = np.stack([f(T.V + d) - f(T.V - d) for d in np.eye(3) * 8e-4], -1); G_ = np.stack([F_(T.V + d) - F_(T.V - d) for d in np.eye(3) * 8e-4], -1); k_ = sm(-.014, -.003, F_(T.V))[:, None]; N = unit(unit(g) * (1 - k_) + unit(G_) * k_); N[np.abs(T.V[:, 0]) < 1e-5, 0] *= 0 if half else 1; C = col(T.V, N)
        for s in ((1, -1) if half else (1,)):
            with m.at(sc=(s, 1, 1)): m.add(T.V, T.F, MT, C, N=N, sw='rubber')
        return T
    flesh(BODY + BODY2 + MUS, (0, .82, -1.02), (.46, 1.66, .82), .0140, 2700, True, mg=.055, mir=True)
    def lock(p0, p1, p2, p3, w, n=7, th=.35, c=HD, tw=0., tip=.12):
        """毛束1本(先細りの平たい房)"""
        P = bez([p0, p1, p2, p3], n); t = np.linspace(0, 1, n); a = np.array([(-.5, 0), (0, th * .55), (.5, 0)]) * w; m.sweep(P, [tuple(q) for q in a], up=(math.cos(tw), .15, math.sin(tw)), scale=(.75 + .6 * np.sin(t * PI * .8)) * (1 - t ** 3) + tip * t ** 3, caps=True, mat=MT, c=tuple(c), sw='rubber')
    g = np.random.default_rng(12)
    with m.part('NECK', (0, 1.38, .62), dict(limb='neck')):
        flesh(NECK + MUSN, (0, 1.02, .16), (.30, 2.10, 1.16), .0135, 1200, True, mg=.045, mir=True)
        crest = bez([(0, 1.56, .335), (0, 1.76, .52), (0, 1.97, .735), (0, 2.045, .90), (0, 2.03, .985)], 30)
        NS = Surf(lambda P: base(P)); K = []      # 下地: 首に沿う薄い毛の面(すき間から地肌を見せない)
        for i in range(24):
            c0 = bez([(0, 1.56, .335), (0, 1.76, .52), (0, 1.97, .735), (0, 2.045, .90), (0, 2.03, .985)], 24)[i]; L = .20 + .05 * math.sin(i * 2.4) + .07 * math.sin(PI * i / 23); r_ = []
            for u in np.linspace(0, 1, 5): q_ = c0 + V(.0, .004 - L * u, -.03 * u); h_, n_ = NS.hit(q_ + V(.4, 0, 0), V(-1, 0, 0), .5, .008); r_.append((h_ + n_ * (.005 + .006 * math.sin(PI * u))) if h_ is not None and u > 0 else q_ + V(.014, 0, 0))
            K.append(r_)
        m.grid(np.array(K), mat=MT, c=tuple(HD * .8), flip=False); m.grid(np.array(K) - [.0015, 0, 0], mat=MT, c=tuple(HD * .6), flip=True)
        for i in range(30):     # たてがみ: 根元は峰、左(+X)へ流れて垂れる
            for q in range(2):
                p = crest[i] + V(g.normal(0, .006), g.normal(-.015, .006), g.normal(0, .010)); s = 1 if g.random() < .93 else -1; L = g.uniform(.17, .30) * (.75 + .5 * math.sin(PI * (i + 3) / 36)); d = V(s * .5, -1, -.12); lock(p, p + V(s * .055, .030, .0), p + V(s * (.100 + .009 * q), -L * .45, -.03 + g.normal(0, .02)), p + V(s * (.085 + g.uniform(0, .035)), -L, -.05 + g.normal(0, .03)), g.uniform(.022, .036), 4, c=HD * g.uniform(.6, 1.6), tw=g.normal(0, .3))
    with m.part('HEAD', (0, 1.90, 1.08), dict(limb='head'), parent='NECK'):
        flesh(HEAD + HEAD2, (0, 1.46, .84), (.20, 2.08, 1.53), .0085, 1950, True, mg=.03, r=.02, mir=True)
        for s in (1, -1):
            # 耳: 巻いた葉の形(内側は暗い)
            with m.at(s * .052, 2.005, .985, rz(-s * .16) @ rx(-.10) @ ry(s * .35)):
                t = np.linspace(0, 1, 8); W = .036 * np.sin(PI * np.minimum(1, .22 + t * .80)) ** .8 * (1 - t ** 5); a = np.linspace(-2.35, 2.35, 11); G = np.array([[(w * math.sin(u), h * .155, -w * math.cos(u) * .8) for u in a] for h, w in zip(t, W)]); m.grid(G, mat=MT, c=(.86, .86, .86), flip=False); m.grid(G * [.93, 1, .93], mat=MT, c=(.20, .17, .16), flip=True)
            e = V(s * .079, 1.893, 1.108); m.ball(*e, .0215, 14, 9, c=(.018, .010, .007), sw='gloss'); m.tube(e + np.stack([s * np.where(1, .010, 0) * np.ones(16) - s * .006 * np.abs(np.cos(np.arange(16) * PI / 8)), .0205 * np.sin(np.arange(16) * PI / 8), .026 * np.cos(np.arange(16) * PI / 8)], 1), .0055, 5, closed=True, mat=MT, c=(.32, .28, .26))
            with m.at(s * .040, 1.607, 1.466, ry(s * .7) @ rx(.3) @ rz(-s * .5)): m.lathe([(.014, .004), (.011, .0), (.0, -.004)], n=10, ax='z', c=(.02, .014, .012), sw='rubber')
        m.tube([(-.046, 1.548, 1.452), (-.02, 1.546, 1.476), (0, 1.546, 1.480), (.02, 1.546, 1.476), (.046, 1.548, 1.452), (.052, 1.565, 1.41)], .0035, 4, c=(.03, .02, .02), sw='rubber')
        for i in range(14): x = (i - 6.5) * .0066; lock((x, 2.03, .985), (x * 1.6, 2.05, 1.07), (x * 1.8 + g.normal(0, .008), 1.96, 1.135), (x * 1.4 + g.normal(0, .015), 1.865 - g.uniform(0, .05), 1.185), .018, 4, c=HD * g.uniform(.7, 1.3), tw=1.57)
        # 頭絡: 顔に沿う革帯と金具
        S = Surf(F_); LE = (.115, .050, .024)
        def strap(P, w=.020, h=.004):
            q = []
            for p in P: p = V(p); c = V(0, p[1], p[2]) * 1.; d = unit(V(p[0], 0, 0) + V(0, 0, 1e-9)) if abs(p[0]) > .03 else unit(V(p[0] * 4, .72, .69) if p[2] > 1.2 or p[1] > 1.9 else V(p[0] * 4, -.75, -.4)); a, n = S.hit(p + d * .25, -d, .5, .008); q.append((a, n)) if a is not None else None
            mould(m, q, w, h, LE, 'vinyl') if len(q) > 2 else None
        nb = [(.075, 1.715, 1.31), (.085, 1.69, 1.27), (.075, 1.655, 1.24)]; q = []
        for a in np.arange(26) * PI / 13: d = V(math.sin(a), math.cos(a) * .72, math.cos(a) * .69); h, n = S.hit(V(0, 1.700, 1.275) + d * .3, -d, .3, .006); q.append((h, n)) if h is not None else None
        if len(q) > 8: P = np.array([a + n * .003 for a, n in q]); m.sweep(P, [(-.011, 0), (.011, 0), (.009, .005), (-.009, .005)], close=True, up=(0, 0, 1), c=LE, sw='vinyl') if False else m.tube(P, .0075, 6, closed=True, sq=.5, c=LE, sw='vinyl')
        for s in (1, -1):
            pts = [S.side(z, y, s) for z, y in ((1.375, 1.605), (1.30, 1.70), (1.20, 1.80), (1.085, 1.945), (1.03, 1.985))]; pts = [p for p in pts if p[0] is not None]; m.tube([p + n * .003 for p, n in pts], .0085, 6, sq=.45, c=LE, sw='vinyl', smooth_path=12) if len(pts) > 2 else None; h, n = S.side(1.385, 1.585, s)
            if h is not None: q = np.arange(16) * PI / 8; m.tube(h + n * .010 + np.stack([0 * q, .028 * np.sin(q), .028 * np.cos(q)], 1), .0042, 5, closed=True, c=CHR, sw='chrome')
    for nm, X, fr in (('LEG_FL', 1, 1), ('LEG_FR', -1, 1), ('LEG_RL', 1, 0), ('LEG_RR', -1, 0)):
        z = .45 if fr else -.52; sx = .17 if fr else .175
        with m.part(nm, (X * sx, 1.12, z), dict(limb=nm)):
            with m.at(sc=(X, 1, 1)): flesh(FL if fr else HL, (.0, .46, .18) if fr else (-.02, .50, -1.02), (.38, 1.34, .72) if fr else (.42, 1.46, -.18), .0145, 880, False, mg=.030, r=.02, clip=lambda P: np.maximum(.555 - P[:, 1] if fr else .575 - P[:, 1], .03 - P[:, 0]))
        kn = (X * .176, .57, .47) if fr else (X * .19, .60, -.735)
        with m.part(nm.replace('LEG', 'SHIN'), kn, dict(limb=nm.replace('LEG', 'SHIN')), parent=nm):
            with m.at(sc=(X, 1, 1)):
                flesh(FS if fr else HS, (.09, .03, .36) if fr else (.09, .03, -.86), (.26, .68, .62) if fr else (.29, .74, -.52), .0095, 820, False, mg=.018, r=.015, clip=lambda P: P[:, 1] - (.62 if fr else .665)); zf, x = (.525, .172) if fr else (-.622, .182)
                O = lambda r, h, dz: [(x + r * .92 * math.sin(a), h, zf + dz + r * math.cos(a) * (1.08 if math.cos(a) > 0 else .86)) for a in np.arange(18) * PI / 9]; H = np.array([O(.067, .0, .012), O(.066, .008, .012), O(.056, .055, -.004), O(.049, .092, -.016), O(.044, .099, -.018)]); m.grid(H, close_u=True, c=(.085, .070, .060), sw='rubber', flip=bool(orient_(H, x, zf))); m.poly([(p[0], p[2]) for p in O(.066, 0, .012)], .0, .004, ax=1, r=.001, c=(.05, .045, .04), sw='rubber')
                for i in range(7): a = 2.2 + i * .30; p = V(x + .040 * math.sin(a), .165, zf - .045 + .036 * math.cos(a)); lock(p, p + V(.012 * math.sin(a), -.02, .012 * math.cos(a)), p + V(.016 * math.sin(a), -.06, .018 * math.cos(a)), p + V(.008 * math.sin(a), -.095, .022 * math.cos(a)), .020, 4, c=HD * 1.1, tw=a)
    with m.part('TAIL', (0, 1.36, -.86), dict(limb='tail')):
        m.tube([(0, 1.405, -.80), (0, 1.40, -.90), (0, 1.32, -.955), (0, 1.14, -.98)], [.045, .043, .034, .018], 9, mat=MT, c=(.45, .42, .40), smooth_path=9)
        for i in range(50):
            t = g.uniform(0, .85); a = g.uniform(0, 2 * PI); p = V(0, 1.40 - .20 * t, -.90 - .08 * t) + V(math.cos(a), 0, math.sin(a)) * .030; R = g.uniform(.03, .085); L = g.uniform(.55, .82) - .25 * t; lock(p, p + V(math.cos(a) * R * .7, .0, -.05 + math.sin(a) * R * .4), p + V(math.cos(a) * R * 1.2, -L * .5, -.07 + math.sin(a) * R * .8), p + V(math.cos(a) * R * .7 + g.normal(0, .02), -L, -.03 + math.sin(a) * R * .6 + g.normal(0, .03)), g.uniform(.020, .032), 5, c=HD * g.uniform(.6, 1.5), tw=a)
    # 鞍・ゼッケン・腹帯・鐙・手綱
    S = Surf(base); LE = (.155, .062, .030)
    def drape(z0, z1, a1, off, c, sw, nz_=8, na=15, r=0, bulge=None, cell=None):
        """背に沿って掛けた布・革。a=背骨からの角度"""
        G, N = [], []
        for z in np.linspace(z0, z1, nz_):
            q = []
            for a in np.linspace(-a1, a1, na): d = V(math.sin(a), math.cos(a), 0); h, n = S.hit(V(0, 1.22, z) + d * .6, -d, .6, .01); h = h if h is not None else V(0, 1.22, z) + d * .3; o = off + (bulge(a, z) if bulge else 0); q.append(h + n * o); N.append(n)
            G.append(q)
        G = np.array(G); f = bool((vnorm(G.reshape(-1, 3), __import__('carkit')._gridf(nz_, na, False)) * np.array(N)).sum() < 0); m.grid(G, c=c, sw=sw, flip=f); E = np.vstack([G[0], G[1:, -1], G[-1, ::-1][1:], G[1:-1, 0][::-1]]); m.tube(E, .006, 5, closed=True, c=tuple(v * .8 for v in c), sw=sw)
        if bulge:     # 鞍壺の縁の裏をふさぐ(後ろから覗いても抜けない)
            NN = np.array(N).reshape(G.shape); EN = np.vstack([NN[0], NN[1:, -1], NN[-1, ::-1][1:], NN[1:-1, 0][::-1]]); E2 = np.vstack([E, E[:1]]); N2 = np.vstack([EN, EN[:1]]); K = np.array([E2, E2 - N2 * .10])
            for fl in (False, True): m.grid(K, c=tuple(v * .7 for v in c), sw=sw, flip=fl)
        return G
    drape(-.36, .25, 1.42, .012, (.78, .79, .80), 'weave'); drape(-.33, .21, .95, .030, (.12, .13, .16), 'moq')
    seatb = lambda a, z: .022 * math.exp(-(a / .5) ** 2) + .060 * sm(-.16, -.27, z) * math.exp(-(a / .55) ** 2) + .050 * sm(.10, .20, z) * math.exp(-(a / .35) ** 2)
    drape(-.29, .20, .62, .040, LE, 'vinyl', 14, 15, bulge=seatb)
    for s in (1, -1):
        P = [];
        for z, a in ((.11, .55), (.13, .95), (.14, 1.30), (.03, 1.42), (-.10, 1.28), (-.13, .90), (-.10, .55)): d = V(s * math.sin(a), math.cos(a), 0); h, n = S.hit(V(0, 1.22, z) + d * .6, -d, .6, .01); P.append(h + n * .040)
        P = np.array(P); c = P.mean(0) + V(s * .012, 0, 0); K = np.vstack([P, [c]]); T = [(i, (i + 1) % 7, 7) for i in range(7)]; m.add(K, T, c=LE, N=np.tile([s, .2, 0], (8, 1)), sw='vinyl'); m.tube(P, .007, 5, closed=True, c=(.10, .04, .02), sw='vinyl', smooth_path=20)
        d = V(s * math.sin(1.0), math.cos(1.0), 0); h, n = S.hit(V(0, 1.22, .06) + d * .6, -d, .6, .01); a = h + n * .05; b = V(s * .345, .93, .10); m.sweep([a, (a + b) / 2 + V(s * .012, 0, 0), b], [(-.014, -.002), (.014, -.002), (.014, .002), (-.014, .002)], up=(1, 0, 0), c=(.09, .036, .018), sw='vinyl'); q = np.linspace(-.35, PI + .35, 13); m.tube([b + V(0, -.062 + .062 * math.sin(t), .055 * math.cos(t)) for t in q], .006, 6, closed=True, c=CHR, sw='chrome'); m.rbox(b[0], b[1] - .085, b[2], .035, .008, .10, r=.003, c=(.6, .6, .6), sw='metal')
        m.tube([(s * .058, 1.585, 1.395), (s * .115, 1.60, 1.15), (s * .125, 1.62, .80), (s * .085, 1.66, .45), (s * .05, 1.655, .27)], .0075, 5, sq=.5, c=LE, sw='vinyl', smooth_path=14)
    q = []
    for a in np.linspace(1.30, 2 * PI - 1.30, 27): d = V(math.sin(a), math.cos(a), 0); h, n = S.hit(V(0, 1.22, .10) + d * .7, -d, .7, .01); q.append(h + n * .013) if h is not None else None
    m.sweep(q, [(-.004, -.042), (.004, -.042), (.004, .042), (-.004, .042)], up=(0, 0, 1), c=(.62, .60, .55), sw='weave') if len(q) > 4 else None
    SEAT(m, 0, 0, 1.60, -.02); m.COL(-.3, .3, .85, 1.6, -.95, .85); m.COL(-.12, .12, 1.4, 2.0, .8, 1.5)
    with m.lod1():
        P, F = nets(F_, (-.45, .03, -1.05), (.45, 2.14, 1.55), .05); P, F = decimate(P, F, 1300); gg = np.stack([F_(P + d) - F_(P - d) for d in np.eye(3) * 2e-3], -1); P = P - unit(gg) * np.clip(F_(P), -.05, .05)[:, None]; N = unit(gg); m.add(P, F, MT, col(P, N), N=N, sw='rubber')
        with m.at(0, 0, 0): m.tube([(0, 1.40, -.84), (0, 1.36, -.98), (0, 1.0, -1.04), (0, .60, -1.0)], [.04, .07, .085, .02], 7, mat=MT, c=tuple(HD), smooth_path=6); m.sweep([(.03, 1.62, .33), (.04, 1.84, .55), (.04, 2.0, .80), (.02, 2.04, .97)], [(-.03, -.14), (.03, -.14), (.02, .05), (-.02, .05)], hard=True, mat=MT, c=tuple(HD)); m.rbox(0, 1.565, -.05, .34, .07, .46, r=.03, c=LE, sw='vinyl')
def orient_(H, x, z):
    n = vnorm(H.reshape(-1, 3), __import__('carkit')._gridf(*H.shape[:2], True)); return (n * (H.reshape(-1, 3) - V(x, .05, z))).sum() < 0
