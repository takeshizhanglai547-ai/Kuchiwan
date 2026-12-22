"""植生と岩。葉=アルファ付き葉カード(法線は樹冠球)、幹=樹皮アトラス。 LOD1は <id>_LOD1 として別モデル"""
from arch import *
import leaf, os, json as _j
BUILDERS = {}
def B(id, *tags):
    def d(f): BUILDERS[id] = (f, tags); return f
    return d
BL = _j.load(open(OUT + '/bill.json')) if os.path.exists(OUT + '/bill.json') else {}
def leafuv(cell, u, v): x, y, w, h = leaf.RECT[cell]; e = .003; return (x + e + (w - 2 * e) * u, 1 - (y + e + (h - 2 * e) * (1 - v)))
def barkuv(k, u, v): x, w = leaf.BARK[k]; return (x + .004 + (w - .008) * u, v)
def trunk(m, P, R, k='broad', n=8, c=WHITE, rep=1.0, caps=False, flare=0, g=None):
    """樹皮チューブ。v は節ごとに折り返し"""
    g = m.gid(); P = [V(p) for p in P]; prev = None; t = 0; N = len(P)
    for i, p in enumerate(P):
        d = unit(P[min(i + 1, N - 1)] - P[max(i - 1, 0)]); u = unit(V(1, 0, 0) - d * d[0]) if abs(d[0]) < .9 else unit(V(0, 0, 1) - d * d[2]); v = np.cross(u, d); r = R[i] if np.ndim(R) else R; rg = [p + (u * math.cos(q) + v * math.sin(q)) * r * (1 + (flare * (.5 + .5 * math.sin(q * 3 + 1)) if i == 0 else 0)) for q in np.arange(n) * 2 * PI / n]
        if prev is not None:
            for j in range(n):
                jj = (j + 1) % n; u0, u1 = j / n, (j + 1) / n
                if k != 'take': u0, u1 = [1 - abs(1 - 2 * z) for z in (u0, u1)]
                va, vb = (0, 1) if i % 2 else (1, 0)
                if r < 1e-4: m.face([prev[j], prev[jj], p], [barkuv(k, u0, va), barkuv(k, u1, va), barkuv(k, .5, vb)], 'M_bark', g, c)
                else: m.face([prev[j], prev[jj], rg[jj], rg[j]], [barkuv(k, u0, va), barkuv(k, u1, va), barkuv(k, u1, vb), barkuv(k, u0, vb)], 'M_bark', g, c)
        prev = rg
def card(m, cell, o, a, b, cen, c=WHITE, bend=0, up=.45, nseg=1, sq=(1, 1, 1), both=False):
    """葉カード。o=基点(下中央), a=幅ベクトル, b=高さベクトル, cen=樹冠中心(法線用)"""
    o, a, b = V(o), V(a), V(b); nf = unit(np.cross(a, b)); mid = o + b * .5; out = unit((mid - V(cen)) / V(sq)) + V(0, up, 0)
    if np.dot(nf, out) < 0: a = -a; nf = -nf
    def N(p): d = (p - V(cen)) / V(sq); l = np.linalg.norm(d); return unit((d / l if l > 1e-6 else V(0, 1, 0)) + V(0, up, 0) + nf * .25)
    pr = None
    for i in range(nseg + 1):
        t = i / nseg; q = o + b * t + nf * bend * (t - t * t) * -4 * .5 - V(0, 1, 0) * (0 if bend == 0 else abs(bend) * t * t * .6); l, r = q - a * .5, q + a * .5
        if pr:
            P = [pr[0], pr[1], r, l]; U = [leafuv(cell, 0, pr[2]), leafuv(cell, 1, pr[2]), leafuv(cell, 1, t), leafuv(cell, 0, t)]; m.face(P, U, 'M_leaf', 0, c, [N(p) for p in P])
            if both: m.face(P[::-1], U[::-1], 'M_leaf', 0, c, [N(p) for p in P[::-1]])
        pr = (l, r, t)
def cross(m, cell, w, h, n=3, c=WHITE, y=0, x=0, z=0, a0=0, lean=0):
    for i in range(n): a = a0 + PI * i / n; d = V(math.cos(a), 0, math.sin(a)); s = V(-d[2], 0, d[0]); card(m, cell, V(x, y, z) + s * lean * .3, d * w, V(0, h, 0) + s * lean * h, (x, y - h * .6, z), c, up=.9)
def clump_(m, cell, p, s, cen, c, sq=(1, 1, 1), k=2, bend=.18):
    """葉塊: 外向きカード＋交差カード"""
    r = m.rng; p = V(p); o = unit((p - V(cen)) / V(sq) + V(0, .001, 0)); 
    for i in range(k):
        n = unit(o + r.normal(0, .55, 3) + V(0, .25, 0)) if i == 0 else unit(np.cross(o, r.normal(0, 1, 3))); u = unit(np.cross(n, r.normal(0, 1, 3))); v = np.cross(n, u); z = s * r.uniform(.85, 1.15); card(m, cell, p - v * z * .5, u * z, v * z, cen, c, bend * z, nseg=1 if i else 2, sq=sq)
def shade(m, k=.12): v = 1 + m.rng.normal(0, k); return (min(1.15, v * 1.0), min(1.15, v), min(1.15, v * .97))
def crown(m, cell, tips, cen, sq, s, n, ymin, jitter=.5, hollow=.55, c=None):
    """枝先と樹冠殻に葉塊を撒く"""
    r = m.rng
    for i in range(n):
        if i < len(tips): p = V(tips[i]) + r.normal(0, jitter * .4, 3)
        else:
            while True:
                q = i * 2.399963 + r.uniform(-.3, .3); y = 1 - 2 * ((i - len(tips) + .5) / max(1, n - len(tips))); rr = math.sqrt(max(0, 1 - y * y)); k = r.uniform(hollow, 1) ** .6; k *= 1 + .16 * math.sin(q * 3 + y * 4); p = V(cen) + V(rr * math.cos(q) * sq[0], y * sq[1], rr * math.sin(q) * sq[2]) * k
                if p[1] > ymin: break
                p[1] = ymin + r.uniform(0, sq[1] * .5); break
        dep = np.linalg.norm((p - V(cen)) / V(sq)); hy = (p[1] - ymin) / max(.1, cen[1] + sq[1] - ymin); a = (.62 + .38 * min(1, dep)) * (.78 + .24 * hy); cc = c or (1, 1, 1); j = 1 + r.normal(0, .07); clump_(m, cell, p, s * r.uniform(.85, 1.2), cen, tuple(min(1.1, v * a * j) for v in cc), sq)
def lobes_(m, cell, L, s, n, cen, sq, c=None):
    """L=[(中心,半径xyz)…] 各葉塊の殻に葉カード。葉塊の下面と奥は暗く、葉塊の間に空がのぞく"""
    r = m.rng; W = np.array([l[1][0] * l[1][2] for l in L]); W = W / W.sum()
    for li, (q0, rd) in enumerate(L):
        k = max(5, int(round(n * W[li]))); lb = 1 + r.normal(0, .07); hy = (q0[1] - cen[1]) / sq[1]
        for i in range(k):
            y = 1 - 1.62 * (i + .5) / k; q = i * 2.399963 + li; rr = math.sqrt(max(0, 1 - y * y)); d = V(rr * math.cos(q), y, rr * math.sin(q)); p = V(q0) + d * V(rd) * r.uniform(.62, .98); a = lb * (.86 + .22 * y) * (.94 + .10 * hy) * (1 + r.normal(0, .05)); cc = c or (1, 1, 1)
            clump_(m, cell, p, s * r.uniform(.82, 1.18), V(q0) * .7 + V(cen) * .3 - V(0, .15, 0), tuple(min(1.12, v * a) for v in cc), k=2 if i % 3 else 1)
def tree_(m, H, trunk_h, cell, bark_, s, n, L, lean=(0, 0), r0=.24, wig=.25, c=None):
    """L=葉塊[(x,y,z,rx,ry,rz)]。幹→各葉塊へ枝"""
    r = m.rng; m.aodist = .5; m.aomin = .72; T = [V(0, -.15, 0), V(.02, .25, 0)]; k = 5
    for i in range(1, k + 1): t = i / k; T.append(V(lean[0] * t + r.normal(0, wig * .3) * t, .25 + (trunk_h - .25) * t, lean[1] * t + r.normal(0, wig * .3) * t))
    top = T[-1]; T.append(V(top[0] * 1.1, H * .72, top[2] * 1.1)); trunk(m, T, [r0 * 1.7, r0 * 1.15] + list(np.linspace(r0, r0 * .62, k)) + [r0 * .22], bark_, 8, flare=.25); LB = []; tips = []
    for x, y, z, rx, ry, rz in L:
        e = V(x, y, z); f = min(1.0, .62 + .38 * (y - trunk_h) / max(.1, H - trunk_h) + r.uniform(-.08, .08)); b = np.interp(f * trunk_h, [p[1] for p in T], range(len(T))); j = int(b); p0 = T[j] + (T[min(j + 1, len(T) - 1)] - T[j]) * (b - j); e1 = e - V(0, ry * .35, 0); rr = r0 * (.30 + .12 * rx); P = bez([p0, (p0 + e1) * .5 + V(0, .1, 0) + r.normal(0, wig, 3) * .6, e1], 4); trunk(m, P, np.linspace(rr, rr * .25, 4), bark_, 5); LB.append((e, (rx, ry, rz))); tips.append(e)
        for q in range(2): h = P[2]; e2 = e + r.normal(0, 1, 3) * V(rx, ry * .5, rz) * .5; trunk(m, [h, e2], [rr * .4, rr * .08], bark_, 3)
    A = np.array(L); cen = V(A[:, 0].mean(), A[:, 1].mean() - .3, A[:, 2].mean()); lobes_(m, cell, LB, s, n, cen, (3, 2.5, 3), c); return cen, tips
@B('broadleaf_a', 'tree')
def broadleaf_a(m):
    tree_(m, 9.0, 3.3, 'broad_a', 'broad', 1.35, 168, [(.2, 7.7, -.2, 1.55, 1.15, 1.5), (-1.7, 6.5, .5, 1.45, 1.0, 1.35), (1.75, 6.2, -.9, 1.4, .95, 1.3), (.5, 5.9, 1.8, 1.45, .95, 1.3), (-.6, 5.6, -1.9, 1.3, .9, 1.25), (2.3, 4.6, .9, 1.15, .7, 1.05), (-2.35, 4.7, -.8, 1.1, .7, 1.0), (-1.0, 4.3, 1.9, 1.0, .65, .95)], r0=.27); m.COLc(0, 1.5, 0, .5, 3.2, .5)
@B('broadleaf_b', 'tree')
def broadleaf_b(m):
    tree_(m, 6.8, 2.0, 'broad_b', 'broad', 1.15, 140, [(.5, 5.75, .1, 1.15, .95, 1.1), (-.9, 4.85, .6, 1.15, .85, 1.0), (1.5, 4.5, -.6, 1.1, .8, 1.0), (.2, 4.2, -1.45, 1.0, .75, .95), (.5, 3.9, 1.5, 1.05, .7, .95), (-1.5, 3.5, -.6, .9, .6, .85), (1.7, 3.2, .8, .8, .5, .75)], lean=(.3, .1), r0=.17); m.COLc(0, 1.1, 0, .36, 2.2, .36)
@B('sakura', 'tree')
def sakura(m):
    tree_(m, 6.2, 1.8, 'sakura', 'sakura', 1.3, 165, [(.4, 5.2, .1, 1.5, .8, 1.4), (-2.0, 4.6, .4, 1.4, .7, 1.3), (2.3, 4.4, -.5, 1.4, .7, 1.25), (.4, 4.3, 2.1, 1.4, .65, 1.2), (-.4, 4.4, -2.1, 1.35, .65, 1.2), (3.2, 3.4, .9, 1.0, .5, .95), (-3.1, 3.5, -.9, 1.0, .5, .9), (-1.6, 3.4, 2.2, .95, .45, .9)], lean=(.35, -.2), r0=.27, wig=.4); m.COLc(0, 1.0, 0, .55, 2.0, .55)
@B('persimmon', 'tree')
def persimmon(m):
    cen, tips = tree_(m, 4.8, 1.4, 'kaki', 'broad', 1.0, 88, [(.3, 4.0, .1, 1.0, .75, .95), (-1.0, 3.3, .4, .95, .65, .9), (1.2, 3.2, -.4, .95, .65, .85), (.2, 2.9, 1.15, .85, .55, .8), (-.2, 3.0, -1.2, .9, .55, .8)], lean=(.2, .2), r0=.14, wig=.35); r = m.rng
    for i in range(20): p = V(tips[i % len(tips)]) + r.normal(0, .5, 3) * V(1, .3, 1) + V(0, -.5, 0); m.sphere(*p, .06, 6, 4, sc=(1, .82, 1), mat='M_plastic', c=(.88, .40, .08))
    m.COLc(0, .8, 0, .3, 1.6, .3)
@B('matsu', 'tree')
def matsu(m):
    r = m.rng; m.aodist = .5; m.aomin = .72; T = [V(0, -.15, 0), V(.05, .3, 0), V(.35, 1.4, .1), V(.2, 2.6, -.15), V(-.3, 3.7, -.1), V(-.15, 4.8, .15), V(.15, 5.7, .1), V(.1, 6.3, .05)]; trunk(m, T, [.42, .29, .25, .22, .18, .14, .09, .03], 'broad', 9, c=(1.05, .88, .78), flare=.25)
    pads = [(1.9, 2.7, .4, 1.15), (-1.9, 3.1, -.5, 1.2), (.3, 3.4, -1.9, 1.1), (-.6, 3.9, 1.7, 1.15), (1.5, 4.5, -.6, 1.05), (-1.5, 4.9, .3, 1.0), (.6, 5.4, 1.0, .9), (.1, 6.2, 0, 1.0)]
    for x, y, z, s in pads:
        b = np.interp(y - .55, [p[1] for p in T], range(len(T))); j = int(b); p0 = T[j] + (T[min(j + 1, 7)] - T[j]) * (b - j); e = V(x, y - .12, z); P = bez([p0, (p0 + e) / 2 + V(0, .28, 0), e], 5); trunk(m, P, np.linspace(.09, .03, 5), 'broad', 5, c=(1.05, .88, .78)); cen = V(x, y - .5, z)
        for i in range(11): q = i * 2.4; rr = s * math.sqrt((i + .3) / 11); p = V(x + rr * math.cos(q), y + .12 + r.uniform(-.1, .12) + (1 - (rr / s) ** 2) * .28, z + rr * math.sin(q)); a = r.uniform(.85, 1.1); u = unit(V(math.cos(q + 1.3), r.normal(0, .15), math.sin(q + 1.3))); v = unit(np.cross(u, V(0, 1, 0)) + V(0, r.uniform(.25, .7), 0)); w = 1.15 * r.uniform(.9, 1.15); card(m, 'matsu', p - v * w * .5, u * w, v * w, cen, (a, a, a), .12, up=.8); u2 = unit(r.normal(0, 1, 3) * V(1, .1, 1)); card(m, 'matsu', p - V(0, w * .38, 0), u2 * w, V(0, w * .75, 0), cen, (a * .85,) * 3, up=.8)
    m.COLc(.1, 1.3, 0, .55, 2.8, .5)
@B('sugi', 'tree')
def sugi(m):
    r = m.rng; m.aodist = .6; m.aomin = .7; H = 15.5; T = [V(0, -.2, 0), V(0, .5, 0)] + [V(r.normal(0, .02), .5 + (H - .9) * t, r.normal(0, .02)) for t in (.15, .4, .7, 1)]; trunk(m, T, [.5, .33, .29, .22, .12, .02], 'sugi', 8, flare=.3); n = 92; ph = r.uniform(0, 6.28, 3)
    for i in range(n):
        t = (i / n) ** .9; y = 4.3 + (H - 4.7) * t; a = i * 2.399963 + r.uniform(-.25, .25); prof = 1.95 * (1 - t ** 1.75) ** .85 * min(1, .62 + 2.6 * t) + .3 * (1 - t ** 4) + .06; L = prof * (1 + .16 * math.sin(a * 2 + y * 1.3 + ph[0]) + .10 * math.sin(a * 3 - y * 2.1 + ph[1])) * r.uniform(.85, 1.12); d = V(math.cos(a), 0, math.sin(a)); s = V(-d[2], 0, d[0]); k = r.uniform(.84, 1.10) * (.76 + .28 * t); c = (k, k, k); w = L * .85 + .10 + .45 * (1 - t ** 3); hh = 1.55 * (1 - t * .5); cen = V(0, y - 1.0, 0); sg = 1 if i % 2 else -1
        o = d * L * .80 + V(0, y - L * .16 + .22, 0); card(m, 'sugi', o + V(0, -hh, 0) + d * .16, s * w, V(0, hh, 0) - d * .55, cen, c, .20, up=.35, nseg=2)
        card(m, 'sugi', d * L * .62 + V(0, y - hh * .80 - L * .08, 0) + s * sg * .12, d * L * 1.0 + s * sg * .5, V(0, hh * .95, 0), cen + s * .8 * sg, tuple(v * .9 for v in c), up=.35)
        if i % 3 == 0: card(m, 'sugi', d * L * .25 + V(0, y - .35, 0), s * w, d * L * .72 + V(0, .25, 0), cen, tuple(v * .95 for v in c), up=.7)
    for q in (0, PI / 2): card(m, 'sugi', V(0, H - 1.35, 0), V(math.cos(q), 0, math.sin(q)) * .5, V(0, 1.5, 0), (0, H - 1.9, 0), up=.2)
    for i in range(9): a = i * 2.1; y = 2.0 + i * .3; d = V(math.cos(a), -.15, math.sin(a)); trunk(m, [V(0, y, 0) + d * .22, V(0, y, 0) + d * r.uniform(.4, .8)], [.02, .008], 'sugi', 3)
    m.COLc(0, 2, 0, .56, 4.2, .56)
@B('take', 'tree', 'cuttable')
def take(m):
    """竹3本立ち"""
    r = m.rng; m.aodist = .4; m.aomin = .75
    for i, (x, z, H, a) in enumerate(((0, 0, 9.6, .4), (.55, .3, 8.5, 2.2), (-.4, .5, 9.0, 4.0))):
        d = V(math.cos(a), 0, math.sin(a)); N = 9; T = [V(x, 0, z) + V(0, H * t, 0) + d * 1.5 * t ** 3.2 - V(0, .7 * t ** 5, 0) for t in np.linspace(0, 1, N + 1)]; k = r.uniform(.85, 1.1); trunk(m, T, [.05 * (1 - t) ** .6 + .006 for t in np.linspace(0, 1, N + 1)], 'take', 6, c=(k, k, k * .95)); r0 = .05
        for j in range(26): t = .42 + .58 * (j / 26); q = j * 2.4 + i; b = t * N; e = int(min(N - 1, b)); p = T[e] + (T[e + 1] - T[e]) * (b - e); o = V(math.cos(q), .15, math.sin(q)); s = V(-o[2], 0, o[0]); w = 1.35 * (1.15 - t * .45) * r.uniform(.85, 1.15); c = (r.uniform(.8, 1.08) * (.75 + .3 * t),) * 3; card(m, 'take', p + V(0, -w * .72, 0) + o * w * .42, o * w, V(0, w, 0), p - V(0, .9, 0) + s * .4 * (1 if j % 2 else -1), c, up=.5); card(m, 'take', p + o * w * .45 + V(0, -w * .7, 0) + o * .15, s * w, V(0, w, 0) - o * .35, p - V(0, .9, 0), c, .15, up=.5)
        m.COLc(x, 1.5, z, .12, 3, .12)
def bushy(m, cell, w, h, d, n, s, c=None):
    r = m.rng; cen = V(0, h * .35, 0)
    for i in range(n): y = .08 + .92 * ((i + .5) / n); q = i * 2.399963; k = math.sqrt(1 - (y * .95) ** 2) * r.uniform(.6, .9); p = V(math.cos(q) * w * .5 * k, h * y * .82, math.sin(q) * d * .5 * k); a = (.6 + .45 * y) * (1 + r.normal(0, .07)); clump_(m, cell, p, s * r.uniform(.85, 1.15), cen, tuple(v * a for v in (c or (1, 1, 1))), (w / 2, h, d / 2), bend=.1)
@B('bush', 'shrub')
def bush(m): m.aomin = 1; bushy(m, 'hedge', 1.7, 1.15, 1.6, 34, .85)
def hwall(m, W, H, D, seg, k=1.0):
    """刈り込んだ生垣の殻(両端とも閉じる)。上ほど明るい"""
    r = np.random.default_rng(5); X = np.linspace(-W / 2, W / 2, seg + 1); Y = (.02, H * .5, H - .06); wob = lambda i, j: 0 if i in (0, seg) else r.uniform(-.045, .035); g = lambda y: k * (.60 + .36 * y / H); O = [[wob(i, j) for i in range(seg + 1)] for j in range(3)]; O2 = [[wob(i, j) for i in range(seg + 1)] for j in range(3)]; tp = [H + (0 if i in (0, seg) else r.uniform(-.03, .03)) for i in range(seg + 1)]
    for f, Q in ((1, O), (-1, O2)):
        for j in range(2):
            for i in range(seg): q = [(X[i + a], Y[j + b], f * (D / 2 + Q[j + b][i + a] - (.05 if j + b == 2 else 0))) for a, b in ((0, 0), (1, 0), (1, 1), (0, 1))]; uv = [leafuv('wall', (p[0] / W + .5) * .96 + .02, p[1] / H * .68 + .02 + (.28 if f < 0 else 0)) for p in q]; N = [unit(V(0, .35 + .5 * p[1] / H, f)) for p in q]; cs = [(g(p[1]),) * 3 for p in q]; o = 1 if f > 0 else -1; m.face(q[::o], uv[::o], 'M_leaf', 0, cs[::o], N[::o])
    for i in range(seg): q = [(X[i], Y[2], D / 2 - .05), (X[i + 1], Y[2], D / 2 - .05), (X[i + 1], tp[i + 1], 0), (X[i], tp[i], 0)]; q2 = [(X[i], tp[i], 0), (X[i + 1], tp[i + 1], 0), (X[i + 1], Y[2], -D / 2 + .05), (X[i], Y[2], -D / 2 + .05)]; [m.face(z, [leafuv('wall', (p[0] / W + .5) * .96 + .02, .5 + p[2] * .33) for p in z], 'M_leaf', 0, (k,) * 3, [V(0, 1, 0)] * 4) for z in (q, q2)]
    for f in (1, -1): q = [(f * W / 2, y, f * -z) for y, z in ((.02, -D / 2), (.02, D / 2), (H - .02, D / 2 - .05), (H - .02, -D / 2 + .05))]; m.face(q, [leafuv('wall', .1 + abs(p[2] + D / 2) * .5, p[1] / H * .7) for p in q], 'M_leaf', 0, [(g(p[1]),) * 3 for p in q], [unit(V(f, .4, 0))] * 4)
@B('hedge', 'shrub')
def hedge(m):
    """生垣2m"""
    r = m.rng; m.aomin = 1; W, H, D = 2.0, 1.36, .60; hwall(m, W + .12, H, D, 4)
    for f in (1, -1):
        for i in range(12): y = .12 + 1.16 * ((i * .618) % 1); a = r.uniform(.9, 1.08) * (.52 + .32 * y / H); p = V(-1 + 2 * (i + .5) / 12, y, f * (D / 2 + .01)); q = r.uniform(0, 6.28); u = V(math.cos(q), math.sin(q), r.normal(0, .28)); v = V(-math.sin(q), math.cos(q), r.normal(0, .28)); z = r.uniform(.38, .58); card(m, 'hedge', p - v * z * .5, u * z, v * z, (p[0], p[1] - .1, 0), (a, a * .98, a * .95), up=.45)
    for i in range(9): a = r.uniform(.82, .98); p = V(-.92 + i * .23, H - .02, r.uniform(-.2, .2)); q = r.uniform(-.5, .5) + (PI if i % 2 else 0); u, v = V(math.cos(q), r.normal(0, .1), math.sin(q)), unit(V(r.normal(0, .3), 1, r.normal(0, .6))); z = r.uniform(.28, .42); card(m, 'hedge', p - v * z * .55, u * z * 1.3, v * z, (p[0], .7, 0), (a, a, a), up=1)
    m.COLc(0, H / 2, 0, W, H, D * .8)
def tuft(id, cell, w, h, n, tag='grass', lean=.12, c=WHITE):
    def f(m):
        m.aomin = 1
        for i in range(n): a = PI * i / n + .3; d = V(math.cos(a), 0, math.sin(a)); s = V(-d[2], 0, d[0]) * (1 if i % 2 else -1); card(m, cell, s * .04, d * w * (1 - .08 * i), V(0, h * (1 - .06 * i), 0) + s * lean * h, (0, -h * .5, 0), c, up=1.0, nseg=2, bend=-.02)
    BUILDERS[id] = (f, (tag,)); BUILDERS[id + '_LOD1'] = (lambda m: (setattr(m, 'aomin', 1), cross(m, cell, w, h, 2, c, a0=.4))[0], (tag, 'lod'))
tuft('grass_tuft', 'grass', .8, .55, 4); tuft('rice', 'rice', .5, .78, 3, lean=.08); tuft('susuki', 'susuki', 1.7, 2.0, 5); tuft('flower_a', 'cosmos', .95, .95, 4, 'flower'); tuft('flower_b', 'higan', .7, .55, 3, 'flower'); tuft('daikon_plant', 'daikon', .62, .42, 4, 'crop', .3)
@B('negi', 'crop')
def negi(m):
    r = m.rng; m.aomin = 1
    for i in range(6):
        x = -.12 + i * .048; z = r.uniform(-.03, .03); m.tube([(x, 0, z), (x, .16, z)], .012, 5, 'paint' if False else None, mat='M_plastic', c=(.90, .92, .82), caps=False)
        for k in range(2): a = r.uniform(0, 6.28); m.tube([(x, .15, z), (x + .04 * math.cos(a), .38, z + .04 * math.sin(a)), (x + .13 * math.cos(a), .58 + .05 * k, z + .1 * math.sin(a))], [.011, .010, .002], 5, mat='M_plastic', c=(.27, .45, .24), caps=False)
BUILDERS['negi_LOD1'] = (lambda m: [m.tube([(x, 0, 0), (x + .05 * s, .6, .06 * s)], [.02, .004], 3, mat='M_plastic', c=(.34, .5, .3), caps=False) for x, s in ((-.1, -1), (0, 1), (.1, 1))], ('crop', 'lod'))
@B('cabbage', 'crop')
def cabbage(m):
    m.aomin = 1; m.sphere(0, .15, 0, .115, 10, 6, mat='M_plastic', c=(.66, .78, .50)); r = m.rng
    for ring_, (k, l, e) in enumerate(((6, .3, .28), (5, .25, .75))):
        for i in range(k): a = i * 2 * PI / k + ring_ * .5; d = V(math.cos(a), 0, math.sin(a)); s = V(-d[2], 0, d[0]); b = d * l * math.cos(e) + V(0, l * math.sin(e), 0); q = r.uniform(.85, 1.1); card(m, 'cabbage', d * .05 + V(0, .03, 0), s * l * .95, b, (0, -.2, 0), (q, q, q), -.05, up=1, nseg=2)
def _cl(m): m.aomin = 1; m.sphere(0, .13, 0, .13, 6, 4, mat='M_plastic', c=(.6, .72, .46)); card(m, 'cabbage', (0, .06, -.27), (.54, 0, 0), (0, .01, .54), (0, -1, 0), up=1)
BUILDERS['cabbage_LOD1'] = (_cl, ('crop', 'lod'))
def rock(m, w, h, d, seed, nu=12, nv=7):
    g = m.gid(); r = np.random.default_rng(seed); F = [(unit(r.normal(0, 1, 3) + V(0, .3, 0)), r.uniform(.62, .95)) for _ in range(9)]; ph = r.uniform(0, 6, 6)
    def P(i, j):
        q = 2 * PI * (i % nu) / nu; t = PI * (.02 + .62 * j / nv); n = V(math.sin(t) * math.cos(q), math.cos(t), math.sin(t) * math.sin(q)); k = 1 + .09 * math.sin(3 * n[0] + ph[0]) + .07 * math.sin(5 * n[2] + ph[1]) + .06 * math.sin(6 * n[1] + 4 * n[0] + ph[2])
        for f, o in F: dp = float(np.dot(n, f)); k = min(k, o / dp) if dp > .2 else k
        return V(n[0] * w / 2 * k, max(-.12, (n[1] * .78 + .22) * h * k), n[2] * d / 2 * k)
    m.sharp = 28
    for j in range(nv):
        for i in range(nu): u0, u1 = [1 - abs(1 - 2 * z) for z in (i / nu, (i + 1) / nu)]; v0, v1 = 1 - j / nv, 1 - (j + 1) / nv; k = 1.1 - .35 * j / nv; m.face([P(i + 1, j), P(i, j), P(i, j + 1), P(i + 1, j + 1)][::-1], [barkuv('rock', *q) for q in ((u1, v0), (u0, v0), (u0, v1), (u1, v1))][::-1], 'M_bark', g, (k, k, k))
@B('rock_a', 'rock')
def rock_a(m): m.aomin = .6; rock(m, 1.5, .85, 1.2, 4); m.COLc(0, .35, 0, 1.15, .75, .9)
@B('rock_b', 'rock')
def rock_b(m): m.aomin = .6; rock(m, 3.0, 2.0, 2.4, 11, 14, 8); m.COLc(0, .8, 0, 2.3, 1.7, 1.8)
BUILDERS['rock_a_LOD1'] = (lambda m: rock(m, 1.5, .85, 1.2, 4, 6, 3), ('rock', 'lod')); BUILDERS['rock_b_LOD1'] = (lambda m: rock(m, 3.0, 2.0, 2.4, 11, 7, 4), ('rock', 'lod'))
# 樹木LOD1: ビルボード十字(bill.py が焼いた画像)
BILL = ['sugi', 'take', 'matsu', 'broadleaf_a', 'broadleaf_b', 'sakura', 'persimmon', 'bush']
def billboard(id):
    def f(m):
        m.aomin = 1; b = BL[id]; x, y, w, h = b['rect']; W, H, y0 = b['w'], b['h'], b['y0']; uv = lambda u, v: (x + w * u, 1 - (y + h * (1 - v))); cen = V(0, y0 + H * .5, 0)
        for i in range(2):
            a = PI / 2 * i; d = V(math.cos(a), 0, math.sin(a)) * W / 2
            for s in (1, -1): P = [V(0, y0, 0) - d * s, V(0, y0, 0) + d * s, V(0, y0 + H, 0) + d * s, V(0, y0 + H, 0) - d * s]; N = [unit((p - cen) / V(W / 2, H / 2, W / 2) * .8 + unit(np.cross(P[1] - P[0], P[2] - P[0])) * .7 + V(0, .35, 0)) for p in P]; U = [uv(0, 0), uv(1, 0), uv(1, 1), uv(0, 1)]; m.face(P, U if s > 0 or i == 0 else U, 'M_bill', 0, WHITE, N)
    return f
if BL:
    for i in BILL: BUILDERS[i + '_LOD1'] = (billboard(i), ('lod',))

def _hl(m): m.aomin = 1; hwall(m, 2.12, 1.40, .62, 1)
BUILDERS['hedge_LOD1'] = (_hl, ('lod',))
