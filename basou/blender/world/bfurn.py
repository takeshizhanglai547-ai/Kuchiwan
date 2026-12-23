"""建物の室内の家具・商品・道具(第2期)。furniture.py の同名の物を、厚みと面取りのある写真ベースの板・布で作り直す"""
from furniture import *
from barch import *
WD = (.95, .82, .70); DK = (.62, .52, .45); LQ = (.40, .26, .20); IRON = (.55, .55, .56); PAPER = (.93, .90, .82)
def _j(m, c, k=.12): t = 1 + m.rng.uniform(-k, k); return tuple(v * t for v in c)
def wb(m, x0, x1, y0, y1, z0, z1, c=WD, band='beam', bev=.006, skip='', **k): m.bx(x0, x1, y0, y1, z0, z1, band, c=c, bev=bev, skip=skip, **k)
# ---------------------------------------------------------------- 小物
def dish(m, x, y, z, r=.09, h=.025, c=(.96, .97, 1), n=12): m.lathe([(r * .5, 0), (r * .55, .006), (r, h), (r * .95, h), (r * .5, .010), (0, .009)], x, y, z, n, 'tile', mat='M_paint', c=c)
def bowl(m, x, y, z, r=.06, h=.055, c=(.92, .94, .98), n=10, c2=None): m.lathe([(r * .45, 0), (r * .47, .008), (r * .85, h * .5), (r, h), (r * .94, h), (r * .7, h * .4), (0, .012)], x, y, z, n, mat='M_paint', cs=[c, c, c2 or c, c2 or c, c, c, c])
def yunomi(m, x, y, z, c=(.55, .62, .60)): m.lathe([(.026, 0), (.034, .012), (.036, .078), (.031, .078), (.028, .03), (0, .028)], x, y, z, 10, mat='M_paint', c=c)
def can(m, x, y, z, r=.036, h=.10, i=0, n=9, a=0):
    g = m.gid(); P = [(x + r * math.sin(a + 2 * PI * j / n), z + r * math.cos(a + 2 * PI * j / n)) for j in range(n)]
    for j in range(n): p, q = P[j], P[(j + 1) % n]; m.cellq((p[0], y, p[1]), (q[0], y, q[1]), (q[0], y + h, q[1]), (p[0], y + h, p[1]), f'lab_can{i % 6}', sub=(j / n, 0, (j + 1) / n, 1), smooth=g)
    m.poly([(p[0], y + h, p[1]) for p in P], 'galva', c=(1.1, 1.1, 1.1))
GL = [(.10, .06, .04), (.16, .30, .16), (.10, .16, .12), (.34, .20, .08), (.55, .60, .58), (.20, .08, .06)]
def bottle(m, x, y, z, r=.04, h=.30, i=0, c=None, n=8, a=0):
    c = c or GL[i % 6]; m.lathe([(r * .94, 0), (r, .01), (r, h * .60), (r * .82, h * .70), (r * .36, h * .82), (r * .34, h * .93)], x, y, z, n, mat='M_paint', c=c, a0=a); m.lathe([(r * .42, h * .92), (r * .42, h), (0, h)], x, y, z, 6, mat='M_paint', c=[(.8, .1, .08), (.9, .85, .7), (.85, .7, .2)][i % 3]); R = r * 1.02; g = m.gid(); s = 4
    for j in range(s): p, q = a - 1.1 + 2.2 * j / s, a - 1.1 + 2.2 * (j + 1) / s; f = lambda t, hh: (x + R * math.sin(t), y + hh, z + R * math.cos(t)); m.cellq(f(p, h * .16), f(q, h * .16), f(q, h * .54), f(p, h * .54), f'lab_bot{i % 6}', sub=(j / s * .5, 0, (j + 1) / s * .5, 1), smooth=g)
def bag(m, x, y, z, w=.17, h=.23, d=.07, i=0, ry=0, rx=-.12):
    """袋菓子: 中央がふくらみ上下が潰れる"""
    with m.at(x, y, z, ry, rx):
        g = m.gid(); cel = f'lab_bag{i % 6}'; f = lambda u, v: d * .5 * (1 - (2 * u - 1) ** 2) ** .5 * (math.sin(PI * min(1, max(0, v))) ** .6 if 0 < v < 1 else 0)
        U = (0, .18, .5, .82, 1); T = (0, .2, .55, .85, 1)
        for u0, u1 in zip(U[:-1], U[1:]):
            for v0, v1 in zip(T[:-1], T[1:]): P = lambda u, v: ((u - .5) * w, v * h, f(u, v)); m.cellq(P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1), cel, sub=(u0, v0, u1, v1), smooth=g)
        P = lambda u, v: ((u - .5) * w, v * h, -f(u, v) * .7); m.cellq(P(1, 0), P(0, 0), P(0, 1), P(1, 1), cel, c=(.6, .6, .6))
def carton(m, x, y, z, w=.12, h=.16, d=.07, i=0, ry=0, cell=None, c=(.92, .9, .84)): m.box(x, y + h / 2, z, w, h, d, 'paint', c=c, ry=ry, cells={'+z': cell or f'lab_box{i % 6}', '-z': cell or f'lab_box{i % 6}'})
def cardboard(m, x, y, z, w=.42, h=.30, d=.32, ry=0, open_=False, c=(.80, .62, .42)):
    with m.at(x, y, z, ry):
        m.box(0, h / 2, 0, w, h, d, 'rubber', mat='M_plastic', c=_j(m, c, .1), skip='-y' + ('+y' if open_ else ''), bev=.004 if not open_ else 0); m.box(0, h * .5, d / 2 + .001, w * .5, h * .4, .001, cells={'+z': f'lab_box{int(m.rng.integers(0, 6))}'}, skip='-z+x-x+y-y')
        if open_: m.plain([(-w / 2, h * .7, d / 2), (w / 2, h * .7, d / 2), (w / 2, h * .7, -d / 2), (-w / 2, h * .7, -d / 2)], 'M_plastic', (.22, .17, .12)); [m.box(s * (w / 2 + .05), h + .02, 0, .14, .006, d, mat='M_plastic', c=_j(m, c), rz=s * -.6) for s in (1, -1)]; [m.box(0, h + .02, s * (d / 2 + .05), w, .006, .14, mat='M_plastic', c=_j(m, c), rx=s * .5) for s in (1, -1)]
        else: m.box(0, h + .001, 0, .05, .001, d, mat='M_plastic', c=(.66, .50, .32), skip='-y')
def books(m, x, y, z, n=6, w=.18, d=.25, flat=True, seed=0):
    yy = y
    for i in range(n): t = m.rng.uniform(.008, .025); c = [(.75, .70, .60), (.55, .22, .18), (.25, .35, .45), (.82, .78, .66), (.35, .42, .30)][int(m.rng.integers(0, 5))]; m.box(x + m.rng.uniform(-.012, .012), yy + t / 2, z + m.rng.uniform(-.012, .012), w, t, d, mat='M_plastic', c=c, ry=m.rng.uniform(-.15, .15)); yy += t
    return yy
def newspaper(m, x, y, z, ry=0):
    m.box(x, y + .012, z, .28, .024, .20, mat='M_plastic', c=(.78, .76, .70), ry=ry, cells={'+y': 'news'}, skip='-y')
def phone(m):
    """黒い回転ダイヤル電話(独自の形)"""
    B = (.035, .035, .038); a = [(-.115, 0, .105), (.115, 0, .105), (.115, 0, -.10), (-.115, 0, -.10)]; b = [(-.112, .035, .100), (.112, .035, .100), (.112, .055, -.095), (-.112, .055, -.095)]; d = [(-.078, .062, .070), (.078, .062, .070), (.070, .118, -.050), (-.070, .118, -.050)]; e = [(-.066, .122, -.056), (.066, .122, -.056), (.066, .115, -.082), (-.066, .115, -.082)]
    for A, B_ in ((a, b), (b, d)): [m.plain([A[i], A[(i + 1) % 4], B_[(i + 1) % 4], B_[i]], 'M_paint', B, m.gid()) for i in range(4)]
    m.plain(d, 'M_paint', B); m.box(0, .10, -.07, .15, .05, .045, mat='M_paint', c=B, bev=.01); t = math.atan2(.056, .12)
    with m.at(0, .092, .008, 0, t): m.lathe([(.064, .0), (.064, .010), (.058, .013), (0, .013)], 0, 0, 0, 20, mat='M_paint', c=(.06, .06, .06)); q = [(.056 * math.sin(k), .0136, .056 * math.cos(k)) for k in np.arange(20) * PI / 10]; m.cellpoly(q, 'dial', [(.5 + .49 * p[0] / .056, .5 - .49 * p[2] / .056) for p in q])
    m.tube([(-.115, .158, -.066), (-.10, .176, -.066), (-.05, .184, -.066), (.05, .184, -.066), (.10, .176, -.066), (.115, .158, -.066)], [.017, .017, .014, .014, .017, .017], 10, mat='M_paint', c=B); [m.lathe([(.030, 0), (.033, .014), (.026, .034), (.014, .04)], s * .108, .132, -.066, 12, mat='M_paint', c=B) for s in (1, -1)]; [m.box(s * .052, .150, -.066, .016, .03, .03, mat='M_paint', c=B) for s in (1, -1)]
    m.tube([(-.11, .14, -.07)] + [(-.13 - .010 * math.sin(k * 1.9), .14 - k * .0105, -.08 + .010 * math.cos(k * 1.9)) for k in range(12)] + [(-.10, .01, -.11), (.0, .01, -.12)], .0035, 4, mat='M_plastic', c=B, caps=False)
def fan(m, c=(.55, .68, .70)):
    """扇風機"""
    m.lathe([(.15, 0), (.155, .02), (.12, .045), (.03, .055)], 0, 0, 0, 18, mat='M_plastic', c=c); [m.box(-.05 + i * .035, .05, .09, .022, .012, .022, mat='M_plastic', c=(.9, .88, .8)) for i in range(4)]; m.tube([(0, .04, 0), (0, .52, 0)], .016, 8, 'galva')
    with m.at(0, .66, .02, .35, -.08):
        m.tube([(0, 0, -.16), (0, 0, -.13), (0, 0, -.02)], [.05, .065, .06], 12, mat='M_plastic', c=c); m.tube([(0, 0, .03), (0, 0, .055)], .035, 12, mat='M_plastic', c=c); m.box(0, -.09, -.08, .04, .12, .05, mat='M_plastic', c=c)
        for i in range(4):
            with m.at(0, 0, .02, 0, 0, i * PI / 2): q = [(.03, -.02, .0), (.10, -.07, .015), (.155, -.02, .02), (.13, .05, .0), (.04, .03, -.01)]; m.plain(q, 'M_plastic', (.45, .62, .68)); m.plain(q[::-1], 'M_plastic', (.45, .62, .68))
        for r, z in ((.185, .0), (.180, .035), (.14, .062), (.09, .072), (.05, .076)): m.tube([(r * math.cos(t), r * math.sin(t), z) for t in np.arange(20) * PI / 10], .0022 if r < .18 else .005, 3, 'galva', closed=True)
        for i in range(20): t = i * PI / 10; m.tube([(.05 * math.cos(t), .05 * math.sin(t), .076), (.14 * math.cos(t), .14 * math.sin(t), .062), (.185 * math.cos(t), .185 * math.sin(t), .015), (.14 * math.cos(t), .14 * math.sin(t), -.03)], .0014, 3, 'galva', caps=False)
def kabeclock(m):
    """柱時計。原点=背面中央"""
    wb(m, -.15, .15, -.30, .10, 0, .10, LQ); m.lathe([(.17, 0), (.175, .03), (.165, .10), (.145, .105), (.14, .09)], 0, .08, 0, 16, 'beam', c=LQ, axis='z'); q = [(.14 * math.cos(k), .08 + .14 * math.sin(k), .092) for k in np.arange(20) * PI / 10]; m.cellpoly(q, 'clock', [(.5 + .46 * math.cos(k), .5 + .46 * math.sin(k)) for k in np.arange(20) * PI / 10]); m.plain([(-.10, -.27, .101), (.10, -.27, .101), (.10, -.12, .101), (-.10, -.12, .101)], 'M_plastic', (.05, .04, .035)); m.tube([(0, -.10, .103), (.02, -.21, .103)], .004, 4, 'galva', c=(1, .8, .4)); m.lathe([(.028, 0), (.024, .008), (0, .01)], .02, -.22, .101, 10, mat='M_metal', c=(.9, .65, .25), axis='z')
def basket(m, x, y, z, r=.17, h=.12, c=(.95, .82, .6)): m.lathe([(r * .72, 0), (r, h), (r * 1.05, h), (r * 1.02, h - .012), (r * .72, .015), (0, .015)], x, y, z, 14, 'straw', c=c)
def onions(m, x, y, z, n=9):
    for i in range(n): a = i * 2.4; yy = y - .05 * i; m.sphere(x + .05 * math.cos(a), yy, z + .05 * math.sin(a), .036, 8, 5, mat='M_plastic', c=_j(m, (.72, .42, .18)))
    m.tube([(x, y + .5, z), (x, y - .05 * n, z)], .012, 5, 'straw')
def geta(m, x, y, z, ry=0, c=WD, strap=(.6, .12, .1)):
    with m.at(x, y, z, ry):
        for s in (1, -1):
            with m.at(s * .065, 0, m.rng.uniform(-.03, .03), m.rng.uniform(-.15, .15)): m.box(0, .045, 0, .095, .018, .22, 'whitewood', c=c, bev=.006); [m.box(0, .02, q, .09, .04, .02, 'whitewood', c=c) for q in (.045, -.055)]; m.tube([(-.04, .054, -.02), (-.02, .085, .035), (0, .06, .075), (.02, .085, .035), (.04, .054, -.02)], .007, 5, mat='M_plastic', c=strap)
def boots(m, x, y, z, ry=0, c=(.07, .08, .075)):
    with m.at(x, y, z, ry):
        for s in (1, -1): m.tube([(s * .07, .03, -.03), (s * .07, .16, -.035), (s * .072, .30, -.035)], [.045, .043, .055], 9, mat='M_plastic', c=c); m.tube([(s * .07, .035, -.06), (s * .07, .035, .04), (s * .072, .03, .13), (s * .072, .025, .155)], [.038, .044, .04, .02], 8, mat='M_plastic', c=c)
def umbrella(m, x, y, z, rx=.12, rz=.1, c=(.15, .2, .35)):
    with m.at(x, y, z, 0, rx, rz): m.lathe([(.005, 0), (.02, .1), (.038, .45), (.03, .62), (.012, .66)], 0, 0, 0, 8, mat='M_plastic', c=c); m.tube([(0, .66, 0), (0, .84, 0), (.02, .87, 0), (.05, .86, 0), (.06, .83, 0)], .009, 6, 'whitewood', c=DK)
def tool(m, x, y, z, kind='kuwa', rx=0, rz=0, ry=0):
    with m.at(x, y, z, ry, rx, rz):
        m.tube([(0, 0, 0), (0, 1.25, 0)], .015, 7, 'whitewood', c=(1.0, .88, .7))
        if kind == 'kuwa': m.box(0, .02, .10, .14, .012, .24, 'galva', c=(.55, .50, .46), rx=.5, bev=.003); m.box(0, .03, .0, .05, .06, .05, 'galva', c=(.4, .38, .36))
        elif kind == 'fork': [m.tube([(q, .03, 0), (q * 1.1, -.02, .12), (q * 1.1, -.05, .22)], .006, 4, 'galva', c=(.5, .48, .46)) for q in (-.075, -.025, .025, .075)]; m.box(0, .03, 0, .17, .02, .02, 'galva', c=(.5, .48, .46))
        else: m.box(0, -.06, .0, .20, .28, .012, 'galva', c=(.6, .56, .5), bev=.02)
def hanger(m, x, y, z, ry=0, kind=0):
    """吊るした割烹着・野良着"""
    c = [(.92, .92, .88), (.30, .38, .52), (.62, .50, .42)][kind % 3]; cell = ['cloth_lace', 'fab_navy', 'cloth_flower'][kind % 3]
    with m.at(x, y, z, ry):
        m.tube([(0, .05, 0), (0, 0, 0), (-.20, -.07, 0), (.20, -.07, 0), (0, 0, 0)], .004, 4, 'galva'); X = np.linspace(-.24, .24, 9); g = m.gid(); r = m.rng
        for s in (1, -1):
            T = [(v, -.02 - abs(v) * .32, s * (.02 + .012 * math.sin(i * 2.2))) for i, v in enumerate(X)]; M_ = [(v * .92, -.42, s * (.045 + .02 * math.sin(i * 2.2 + 1))) for i, v in enumerate(X)]; B = [(v * 1.12, -.86 + r.uniform(-.01, .01), s * (.05 + .035 * math.sin(i * 2.6 + 2))) for i, v in enumerate(X)]
            for A, C_, v0, v1 in ((M_, T, .5, 1), (B, M_, 0, .5)):
                for i in range(8): q = (A[i], A[i + 1], C_[i + 1], C_[i]); q = q if s > 0 else (A[i + 1], A[i], C_[i], C_[i + 1]); m.cellq(*q, cell, sub=(i / 8, v0, (i + 1) / 8, v1), smooth=g + (0 if s > 0 else 1000), c=(.95, .95, .95))
        for s in (1, -1): m.tube([(s * .22, -.09, 0), (s * .31, -.30, .01), (s * .33, -.48, .02)], [.05, .055, .05], 7, mat='M_plastic', c=c)
def futon_pile(m, w=1.0, d=.75, cells=('fab_futon', 'cloth_flower', 'cloth_lace', 'fab_navy')):
    y = 0
    for i, c in enumerate(cells):
        h = .13 - .01 * i; n = 7; g = m.gid(); pf = [(-w / 2, .02), (-w / 2 - .02, h * .5), (-w / 2 + .02, h * .92), (0, h * (1.03 + .03 * (i % 2))), (w / 2 - .02, h * .92), (w / 2 + .02, h * .5), (w / 2, .02)]; ox = m.rng.uniform(-.02, .02)
        for (xa, ya), (xb, yb) in zip(pf[:-1], pf[1:]): m.cellq((xa + ox, y + ya, d / 2), (xa + ox, y + ya, -d / 2), (xb + ox, y + yb, -d / 2), (xb + ox, y + yb, d / 2), c, sub=(0, .1, 1, .9), smooth=g) if False else m.cellq((xb + ox, y + yb, -d / 2), (xa + ox, y + ya, -d / 2), (xa + ox, y + ya, d / 2), (xb + ox, y + yb, d / 2), c, sub=(.05, .1, .95, .9), smooth=g)
        for s in (1, -1): q = [(a + ox, y + b, s * d / 2) for a, b in pf]; q = q if s < 0 else q[::-1]; m.cellpoly(q, c, [(.5 + (p[0] - ox) / w * .8, (p[1] - y) / h * .3) for p in q], c=(.85, .85, .85))
        y += h * .98
    return y
# ---------------------------------------------------------------- 家具
def tv(m, sc=1):
    w, h = .92 * sc, .54 * sc; m.box(0, h / 2 + .03, 0, w, h, .045, mat='M_plastic', c=(.045, .045, .05), bev=.008); m.box(0, h / 2 + .03, -.03, w * .6, h * .6, .04, mat='M_plastic', c=(.05, .05, .055), bev=.01); m.cellq((-w / 2 + .02, .055, .0232), (w / 2 - .02, .055, .0232), (w / 2 - .02, h + .01, .0232), (-w / 2 + .02, h + .01, .0232), 'tv', mat='M_window'); m.box(0, .006, .0, w * .45, .012, .2, mat='M_plastic', c=(.05, .05, .055), bev=.004); m.box(0, .03, -.01, .06, .05, .04, mat='M_plastic', c=(.05, .05, .055), skip='+y-y')
def zabuton(m, cell='fab_navy', c=None):
    """中央が沈み、角に房のある座布団"""
    n = 6; g = m.gid(); s = .28; H = lambda u, v: .012 + .062 * ((1 - abs(u) ** 5) * (1 - abs(v) ** 5)) ** .6 - .018 * math.exp(-(u * u + v * v) * 12); G = np.linspace(-1, 1, n + 1); P = lambda u, v: (u * s * (1 - .03 * v * v), H(u, v), v * s * (1 - .03 * u * u))
    for i in range(n):
        for j in range(n): m.cellq(P(G[i], G[j + 1]), P(G[i + 1], G[j + 1]), P(G[i + 1], G[j]), P(G[i], G[j]), cell, sub=(i / n, 1 - (j + 1) / n, (i + 1) / n, 1 - j / n), smooth=g)
    for a in range(4):
        with m.at(0, 0, 0, a * PI / 2): [m.cellq((G[i] * s, .0, s * .97), (G[i + 1] * s, .0, s * .97), P(G[i + 1], 1), P(G[i], 1), cell, sub=(i / n, 0, (i + 1) / n, .06)) for i in range(n)]
    m.tube([(0, .055, 0), (0, .066, 0), (.02, .070, .01)], .006, 5, mat='M_plastic', c=(.9, .85, .7))
def kotatsu(m, cell='fab_futon'):
    n = 14; r = np.random.default_rng(7); W_, T_ = .98, .56
    for k in range(4):
        with m.at(0, 0, 0, k * PI / 2):
            L = [(.0, 1.0), (.22, .82), (.55, .40), (.85, .10), (1.0, 0)]; R = []; ph = r.uniform(0, 6)
            for t, s in L: R.append([((-1 + 2 * j / n) * (T_ + (W_ - T_) * s), .012 + .37 * t, T_ + (W_ - T_) * s + (math.sin(j * 1.9 + ph) * .030 * s + math.sin(j * .9 + ph) * .02 * s) * (0 if j in (0, n) else 1)) for j in range(n + 1)])
            g = m.gid()
            for q in range(4):
                for j in range(n): m.cellq(R[q][j], R[q][j + 1], R[q + 1][j + 1], R[q + 1][j], cell, sub=(j / n, q / 4, (j + 1) / n, (q + 1) / 4), smooth=g)
    m.cellq((-.57, .385, .57), (.57, .385, .57), (.57, .385, -.57), (-.57, .385, -.57), cell); m.box(0, .412, 0, 1.06, .036, 1.06, 'whitewood', c=(.86, .62, .44), bev=.012)
def mikan(m, x, y, z):
    basket(m, x, y, z, .13, .06)
    for i, (a, b, h) in enumerate([(-.055, .02, .05), (.05, .035, .05), (.0, -.055, .05), (-.0, .06, .05), (.0, .0, .10), (.055, -.03, .055)]): o = (x + a, y + h, z + b); m.sphere(*o, .036, 10, 7, sc=(1, .86, 1), mat='M_plastic', c=_j(m, (.90, .42, .06), .08)); m.sphere(o[0] / 1, (o[1] + .030), o[2], .005, 5, 3, mat='M_plastic', c=(.2, .3, .1))
def chabudai(m):
    m.lathe([(0, .285), (.42, .285), (.45, .30), (.452, .318), (.445, .326), (0, .326)], n=32, band='whitewood', c=(.72, .46, .32)); m.tube([(.3 * math.cos(a), .262, .3 * math.sin(a)) for a in np.arange(12) * PI / 6], .02, 4, 'beam', c=WD, closed=True)
    for a in np.arange(4) * PI / 2 + PI / 4: m.tube([(.27 * math.cos(a), .28, .27 * math.sin(a)), (.30 * math.cos(a), .02, .30 * math.sin(a)), (.30 * math.cos(a), 0, .30 * math.sin(a))], [.026, .02, .018], 7, 'beam', c=WD)
def _hikite(m, x, y, z): m.box(x, y, z, .11, .035, .004, 'galva', c=IRON, bev=.002); m.tube([(x - .035, y, z + .004), (x - .033, y - .03, z + .014), (x + .033, y - .03, z + .014), (x + .035, y, z + .004)], .0045, 5, 'galva', c=IRON)
def tansu(m, w=.95, h=1.1, d=.42, rows=4):
    wb(m, -w / 2, w / 2, 0, .05, -d / 2 + .01, d / 2 - .01, DK); wb(m, -w / 2, w / 2, .05, h, -d / 2, d / 2 - .012, (.90, .66, .50), 'whitewood', skip='-y'); m.box(0, h + .008, 0, w + .02, .022, d + .02, 'whitewood', c=(.92, .68, .52), bev=.005)
    for i in range(rows):
        y0 = .065 + (h - .08) * i / rows; y1 = .065 + (h - .08) * (i + 1) / rows - .012; sp = 2 if i == rows - 1 else 1
        for k in range(sp):
            a = -w / 2 + .022 + (w - .044) * k / sp + (.004 if k else 0); b = -w / 2 + .022 + (w - .044) * (k + 1) / sp - (.004 if k < sp - 1 else 0); o = .012 * m.rng.random() if i != 1 else .03; m.bx(a, b, y0, y1, d / 2 - .02, d / 2 + .004 + o, 'whitewood', c=_j(m, (.92, .68, .50), .06), bev=.005, skip='-z')
            for u in ((.25, .75) if sp == 1 else (.5,)): _hikite(m, a + (b - a) * u, (y0 + y1) / 2 + .01, d / 2 + .007 + o)
            for u in (a + .025, b - .025): [m.box(u, q, d / 2 + .005 + o, .045, .045, .004, 'galva', c=IRON) for q in (y0 + .025, y1 - .025)]
def chadansu(m):
    C = (.62, .42, .32); wb(m, -.55, .55, .04, .72, -.2, .19, C, 'whitewood', skip='-y'); wb(m, -.54, .54, 0, .05, -.19, .18, DK)
    for s in (0, 1):     # 下の引き違い戸
        a, b = (-.53, .015) if s == 0 else (-.015, .53); z = .195 + .012 * s; wb(m, a, b, .30, .69, z - .01, z + .008, C, 'whitewood', skip='-z'); m.bx(a + .05, b - .05, .35, .64, z + .008, z + .009, 'whitewood', c=(.5, .34, .26), skip='-z'); m.lathe([(.018, 0), (.02, .002), (.012, -.002), (0, -.002)], (b - .06) if s == 0 else (a + .06), .5, z + .009, 10, 'galva', c=IRON, axis='z')
    for k in range(3): a = -.53 + k * .355; wb(m, a, a + .345, .07, .28, .185, .20 + .006 * k, _j(m, C, .08), 'whitewood', skip='-z'); m.sphere(a + .17, .175, .212 + .006 * k, .013, 7, 5, mat='M_metal', c=(.45, .38, .3))
    m.box(0, 1.53, -.03, 1.12, .035, .36, 'whitewood', c=C, bev=.005); [wb(m, x - .02, x + .02, .72, 1.52, -.19, .14, C, 'whitewood', skip='+y-y') for x in (-.53, .53)]; m.bx(-.52, .52, .72, 1.52, -.195, -.18, 'whitewood', c=(.4, .28, .22), skip='-z'); [m.box(0, y, -.04, 1.02, .018, .27, 'whitewood', c=C) for y in (.98, 1.24)]
    r = m.rng
    for y in (.722, .99, 1.25):
        x = -.46
        while x < .45:
            t = r.integers(0, 6); z = r.uniform(-.09, -.02)
            if t == 0: [dish(m, x, y + i * .012, z, .075, .02, _j(m, (.9, .93, .98))) for i in range(4)]
            elif t == 1: [bowl(m, x, y + i * .022, z, .055, .05, (.40, .08, .06)) for i in range(3)]
            elif t == 2: [yunomi(m, x + q * .08, y, z + .03 * q, _j(m, [(.55, .62, .6), (.8, .78, .7), (.35, .4, .55)][q % 3])) for q in range(2)]; x += .05
            elif t == 3: m.lathe([(.04, 0), (.045, .01), (.045, .13), (.036, .145), (.036, .16), (0, .165)], x, y, z, 10, 'galva', mat='M_paint', c=_j(m, (.25, .42, .30)))
            elif t == 4: can(m, x, y, z, .04, .11, int(r.integers(0, 6)))
            else: bowl(m, x, y, z, .06, .06, (.85, .88, .95), c2=(.25, .35, .65))
            x += .15
    for s in (0, 1): a, b = (-.51, .01) if s == 0 else (-.01, .51); z = .10 + .014 * s; [m.bx(p, q, y0, y1, z - .008, z + .008, 'whitewood', c=C) for p, q, y0, y1 in ((a, a + .028, .735, 1.505), (b - .028, b, .735, 1.505), (a, b, .735, .765), (a, b, 1.48, 1.505))]; m.plain([(a + .02, .76, z), (b - .02, .76, z), (b - .02, 1.485, z), (a + .02, 1.485, z)], 'M_glass')
def butsudan(m):
    """仏壇: 開いた扉・金の内陣・三具足。文字や特定宗派の意匠は入れない"""
    B = (.30, .20, .17); G = (.95, .68, .26); w, h, d = .78, 1.62, .48; wb(m, -w / 2, w / 2, 0, .52, -d / 2, d / 2, B); [wb(m, a, a + .36, .06, .46, d / 2 - .01, d / 2 + .006, (.34, .23, .19), skip='-z') for a in (-.37, .01)]; [m.sphere(s * .03, .27, d / 2 + .012, .01, 6, 4, mat='M_metal', c=G) for s in (1, -1)]
    for a, b in ((-w / 2, -w / 2 + .04), (w / 2 - .04, w / 2)): wb(m, a, b, .52, h, -d / 2, d / 2, B)
    wb(m, -w / 2 - .05, w / 2 + .05, h, h + .07, -d / 2 - .02, d / 2 + .05, B, bev=.02); wb(m, -w / 2 - .02, w / 2 + .02, .50, .54, -d / 2, d / 2 + .05, B); m.bx(-w / 2 + .04, w / 2 - .04, .54, h, -d / 2, -d / 2 + .01, 'paint', c=(.75, .52, .2)); x = w / 2 - .04
    for s in (1, -1): q = [(s * x, .54, d / 2), (s * x, .54, -d / 2), (s * x, h, -d / 2), (s * x, h, d / 2)]; m.plain(q if s < 0 else q[::-1], 'M_metal', (.62, .42, .14))
    m.plain([(-x, h - .002, d / 2), (-x, h - .002, -d / 2), (x, h - .002, -d / 2), (x, h - .002, d / 2)], 'M_plastic', (.12, .08, .06))
    for i, (y, z, hw) in enumerate(((.66, .06, .30), (.80, -.04, .27), (.94, -.12, .22))): wb(m, -x, x, .54, y, -d / 2, z, (.36, .22, .17), bev=.004, skip='-y'); m.bx(-x, x, y - .012, y, z, z + .004, mat='M_metal', c=G, skip='-z')
    m.cellq((-.13, .96, -.20), (.13, .96, -.20), (.13, 1.36, -.20), (-.13, 1.36, -.20), 'butsudan', c=(1, .95, .8)); [m.lathe([(.022, 0), (.026, .02), (.014, .05), (.014, .40), (.024, .43), (0, .44)], s * .17, .94, -.14, 8, mat='M_metal', c=G) for s in (1, -1)]; q = [(-.24, 1.42), (-.14, 1.47), (0, 1.56), (.14, 1.47), (.24, 1.42), (.20, 1.36), (0, 1.44), (-.20, 1.36)]; m.extr(q, -.18, -.04, mat='M_metal', c=G)
    for s in (1, -1): m.lathe([(.035, 0), (.02, .02), (.012, .05), (.03, .07), (.012, .09), (.006, .11)], s * .15, .80, -.08, 8, mat='M_metal', c=G); m.tube([(s * .15, .90, -.08), (s * .15, .97, -.08)], .006, 6, mat='M_plastic', c=(.95, .92, .85)); m.lathe([(.02, 0), (.034, .03), (.03, .06), (.018, .085), (.026, .10)], s * .26, .66, .0, 10, mat='M_paint', c=(.85, .88, .95)); shrub(m, s * .26, .75, .0, .05, .16, (.2, .34, .12), 9)
    m.lathe([(.03, 0), (.045, .02), (.045, .04), (.036, .05), (.034, .045), (0, .04)], 0, .66, .0, 12, mat='M_paint', c=(.35, .48, .42)); [m.tube([(q, .70, 0), (q * 1.5, .80, 0)], .0015, 3, mat='M_plastic', c=(.25, .35, .2)) for q in (-.008, .006)]; m.lathe([(.025, 0), (.045, .02), (.05, .05), (.046, .05), (.03, .02), (0, .015)], -.14, .545, .2, 12, mat='M_metal', c=(.75, .55, .2)); dish(m, .12, .54, .19, .06, .02); [m.sphere(.12 + a, .57 + b, .19 + c_, .024, 8, 5, mat='M_plastic', c=(.9, .42, .06)) for a, b, c_ in ((-.02, 0, .01), (.025, 0, 0), (0, .035, 0))]
    for s in (1, -1):
        for a, b in ((0, .19), (.195, .38)):
            with m.at(s * (w / 2 - .005), 0, d / 2 + .005, s * (-1.35 if a == 0 else -1.15)): wb(m, min(s * a, s * b), max(s * a, s * b), .56, h - .02, -.012, .012, B); m.plain([(p[0], p[1], .0125 if False else -.0125) for p in ([(s * b - s * .02, .62), (s * a + s * .02, .62), (s * a + s * .02, h - .08), (s * b - s * .02, h - .08)] if s > 0 else [(s * a + s * .02, .62), (s * b - s * .02, .62), (s * b - s * .02, h - .08), (s * a + s * .02, h - .08)])], 'M_metal', (.60, .42, .16)) if False else None
def tea_set(m):
    m.lathe([(0, 0), (.2, 0), (.22, .025), (.205, .025), (.19, .012), (0, .012)], n=20, band='beam', c=LQ); m.lathe([(.04, 0), (.075, .035), (.077, .065), (.05, .095), (.045, .097), (.012, .11), (.015, .125), (0, .13)], -.06, .012, -.03, 14, mat='M_paint', c=(.38, .24, .17)); m.tube([(-.0, .06, -.02), (.05, .075, -.01), (.065, .1, -.008)], [.014, .01, .007], 7, mat='M_paint', c=(.38, .24, .17)); m.tube([(-.1, .1, -.05), (-.1, .15, -.05), (-.02, .15, -.02), (-.02, .1, -.02)], .006, 5, 'straw'); [yunomi(m, x, .012, z, (.72, .78, .74)) for x, z in ((.1, .06), (.02, .11), (.12, -.06))]
def goods(m, x0, x1, y, z0, z1, hh, kind=None, dens=.92):
    """棚1段に商品を立体で並べる(正面=+Z側 z1)。隙間・傾き・売れた跡あり"""
    r = m.rng; x = x0 + .01; kinds = ['bag', 'can', 'bot', 'box']
    while x < x1 - .05:
        k = kind if kind and r.random() < .8 else kinds[int(r.integers(0, 4))]; i = int(r.integers(0, 6)); n = int(r.integers(2, 5)); k = 'can' if hh < .24 and k in ('bot', 'bag') else k
        for _ in range(n):
            w = {'bag': .165, 'can': .078, 'bot': .088, 'box': .125}[k]
            if x + w > x1: x = x1; break
            if r.random() < dens:
                z = z1 - r.uniform(.01, .035); a = r.uniform(-.12, .12)
                if k == 'bag': bag(m, x + w / 2, y, z - .06, .16, min(.23, hh * .85), .07, i, a)
                elif k == 'can':
                    for t in range(int(min(3, max(1, (hh - .02) / .105)) if r.random() < .8 else 1)): can(m, x + w / 2 + r.uniform(-.003, .003), y + t * .101, z - .04, .036, .10, i, 9, r.uniform(-.5, .5))
                elif k == 'bot': bottle(m, x + w / 2, y, z - .045, .038, min(.30, hh * .88), i, a=a)
                else: carton(m, x + w / 2, y, z - .04, .115, min(.17, hh * .8), .06, i, a)
            x += w + .006
        x += .015
def shelf(m, w=1.8, h=1.5, d=.45, kinds=(0, 1, 2, 3), back=True, two=True):
    """商店のスチール棚。支柱・棚板・値札レール・立体の商品"""
    n = len(kinds); C = (.90, .88, .82); m.box(0, .06, 0, w, .12, d, 'paint', c=(.5, .48, .44), skip='-y')
    for s in (-1, 1):
        for q in (-1, 1): m.box(s * (w / 2 - .015), h / 2 + .03, q * (d / 2 - .015), .03, h + .06, .03, 'paint', c=C, skip='-y')
        m.box(s * (w / 2 - .006), h / 2, 0, .006, h, d - .04, 'paint', c=C, skip='-y')
    if two: m.box(0, h / 2, 0, w - .03, h - .02, .012, 'paint', c=(.8, .78, .72))
    else: m.box(0, h / 2, -d / 2 + .01, w - .03, h - .02, .012, 'paint', c=(.8, .78, .72))
    for i, k in enumerate(kinds):
        y = .12 + (h - .16) * i / n; hh = (h - .16) / n
        if i: m.box(0, y - .008, 0, w - .04, .016, d, 'paint', c=C, skip='+x-x')
        for s in ((1, -1) if two else (1,)):
            with m.at(0, 0, 0, 0 if s > 0 else PI):
                m.box(0, y - .005, d / 2 + .004, w - .04, .032, .006, 'paint', c=(.94, .93, .88), skip='-z'); [m.box(-w / 2 + .1 + j * .19 + m.rng.uniform(-.03, .03), y - .005, d / 2 + .008, .06, .026, .001, mat='M_plastic', c=[(.98, .95, .82), (.98, .80, .3)][int(m.rng.random() < .25)], skip='-z+x-x+y-y') for j in range(int((w - .1) / .19))]
                goods(m, -w / 2 + .03, w / 2 - .03, y + .002, .02 if two else -d / 2 + .02, d / 2, hh, ['bag', 'can', 'bot', 'box'][k % 4])
    for s in (-1, 1): m.box(s * (w / 2 + .0), h + .06, 0, .02, .02, d, 'paint', c=C)
def fridge_case(m, w=1.3, h=1.95, d=.65):
    m.box(0, h / 2, -d / 2 + .02, w, h, .04, 'paint', c=(.9, .92, .92), skip='-y'); [m.box(s * (w / 2 - .02), h / 2, 0, .04, h, d, 'paint', c=(.9, .92, .92), skip='-y', bev=.006) for s in (1, -1)]; m.box(0, h - .11, .01, w, .22, d + .02, 'paint', c=(.26, .46, .72), bev=.012); m.cellq((-w * .4, h - .20, d / 2 + .021), (w * .4, h - .20, d / 2 + .021), (w * .4, h - .03, d / 2 + .021), (-w * .4, h - .03, d / 2 + .021), 'lab_bot3', sub=(0, .8, .5, 1), c=(1, 1, 1)); m.box(0, .10, 0, w, .20, d, 'paint', c=(.55, .56, .55), skip='-y', bev=.006); [m.box(0, .05 + i * .035, d / 2 + .002, w * .8, .012, .004, mat='M_plastic', c=(.1, .1, .1), skip='-z') for i in range(4)]
    m.plain([(-w / 2 + .04, .2, -d / 2 + .045), (w / 2 - .04, .2, -d / 2 + .045), (w / 2 - .04, h - .22, -d / 2 + .045), (-w / 2 + .04, h - .22, -d / 2 + .045)], 'M_window' if False else 'M_plastic', (.86, .90, .92))
    for i in range(5):
        y = .22 + i * .30; m.box(0, y - .006, -.04, w - .08, .010, d - .16, 'galva'); x = -w / 2 + .09
        while x < w / 2 - .06:
            k = int(m.rng.integers(0, 6)); 
            for _ in range(3):
                if x < w / 2 - .06 and m.rng.random() < .93: bottle(m, x, y, .14, .033, .235, k, GL[k] if k % 2 else (.65, .30, .10) if k == 2 else (.80, .84, .82), 7, m.rng.uniform(-.2, .2)) if i > 1 else can(m, x, y, .14, .033, .12, k, 9)
                x += .078
    for s in (0, 1): a, b = (-w / 2 + .03, .01) if s == 0 else (-.01, w / 2 - .03); z = d / 2 - .01 + s * .018; [m.bx(p, q, y0, y1, z - .008, z + .008, 'galva', c=(1.1, 1.1, 1.1)) for p, q, y0, y1 in ((a, a + .03, .2, h - .22), (b - .03, b, .2, h - .22), (a, b, .2, .24), (a, b, h - .26, h - .22))]; m.plain([(a + .02, .22, z), (b - .02, .22, z), (b - .02, h - .24, z), (a + .02, h - .24, z)], 'M_glass')
def fridge(m):
    c = (.82, .86, .80); m.box(0, .56, -.02, .58, 1.04, .56, mat='M_paint', c=c, bev=.025); m.box(0, .56, .27, .575, 1.02, .05, mat='M_paint', c=c, bev=.02); m.box(0, 1.33, -.02, .58, .46, .56, mat='M_paint', c=c, bev=.025); m.box(0, 1.33, .27, .575, .45, .05, mat='M_paint', c=c, bev=.02); [m.box(x, .03, z, .05, .06, .05, mat='M_plastic', c=(.1, .1, .1)) for x in (-.24, .24) for z in (-.22, .2)]
    [m.box(-.23, y, .315, .022, .20, .02, 'galva', bev=.005) for y in (.92, 1.25)]; m.cellq((.03, .72, .2965), (.21, .72, .2965), (.21, .98, .2965), (.03, .98, .2965), 'calendar'); m.box(-.05, 1.36, .297, .08, .08, .002, mat='M_plastic', c=(.95, .85, .4), rz=.1, skip='-z'); m.box(.12, 1.30, .297, .10, .07, .002, cells={'+z': 'news'}, mat='M_plastic', c=PAPER, rz=-.08, skip='-z'); cardboard(m, .05, 1.56, -.02, .36, .20, .28, .1); basket(m, -.17, 1.56, .1, .10, .08)
def kitchen(m, w=2.6):
    """タイル壁・人研ぎ風流し・ガス台・吊戸棚・干した食器"""
    C = (.60, .66, .60); wb(m, -w / 2, w / 2, .08, .80, -.28, .27, C, 'paint', skip='-y'); m.bx(-w / 2, w / 2, 0, .09, -.28, .20, 'rubber', c=(.5, .5, .5), skip='-y')
    k = 5
    for i in range(k): x = -w / 2 + (i + .5) * w / k; wb(m, x - w / k / 2 + .008, x + w / k / 2 - .008, .12, .76, .265, .285, _j(m, (.72, .77, .70), .06), 'paint', skip='-z'); m.box(x + (.17 if i % 2 == 0 else -.17), .66, .295, .10, .016, .016, 'galva', bev=.004)
    sx = -w * .2; X = [-w / 2, sx - .33, sx + .33, w / 2]; T = .845; m.bx(X[0], X[1], .80, T, -.29, .31, 'galva', c=(1.05, 1.05, 1.05), bev=.006); m.bx(X[2], X[3], .80, T, -.29, .31, 'galva', c=(1.05, 1.05, 1.05), bev=.006); m.bx(X[1], X[2], .80, T, .20, .31, 'galva', c=(1.05, 1.05, 1.05)); m.bx(X[1], X[2], .80, T, -.29, -.20, 'galva', c=(1.05, 1.05, 1.05))
    for q in ([(X[1], .64, .20), (X[2], .64, .20), (X[2], .64, -.20), (X[1], .64, -.20)], [(X[1], .64, -.2), (X[2], .64, -.2), (X[2], T, -.2), (X[1], T, -.2)], [(X[2], .64, .2), (X[1], .64, .2), (X[1], T, .2), (X[2], T, .2)], [(X[1], .64, .2), (X[1], .64, -.2), (X[1], T, -.2), (X[1], T, .2)], [(X[2], .64, -.2), (X[2], .64, .2), (X[2], T, .2), (X[2], T, -.2)]): m.poly(q, 'galva', c=(.9, .9, .9))
    m.bx(-w / 2, w / 2, T, 1.55, -.295, -.28, 'tile', c=(.92, .97, .98), skip='-z'); m.tube([(sx, 1.05, -.28), (sx, 1.05, -.22), (sx, 1.10, -.18), (sx, 1.10, -.06), (sx, 1.05, -.04)], .013, 8, 'galva'); m.lathe([(.03, 0), (.034, .015), (.012, .03), (0, .03)], sx, 1.11, -.2, 6, 'galva')
    [dish(m, sx - .1 + .03 * i, .665 + .012 * i, .02, .09, .02) for i in range(3)]; bowl(m, sx + .15, .645, -.05, .07, .06, (.4, .08, .06)); basket(m, sx - .55, T, .0, .19, .10, (.8, .82, .85)); [m.lathe([(.08, 0), (.085, .004), (0, .012)], sx - .60 + i * .045, T + .10, .0, 14, mat='M_paint', c=(.95, .96, .98), axis='x') for i in range(4)]
    gx = w * .3; m.box(gx, T + .05, .0, .60, .08, .44, mat='M_paint', c=(.80, .83, .80), bev=.01); m.box(gx, T + .092, 0, .58, .006, .42, 'galva', c=(.75, .72, .66))
    for x in (-.14, .14): m.lathe([(.05, 0), (.055, .02), (.02, .03), (0, .03)], gx + x, T + .092, .0, 12, 'galva', c=(.4, .36, .34)); [m.box(gx + x + .06 * math.cos(a), T + .118, .06 * math.sin(a), .12, .008, .008, 'galva', c=(.3, .3, .3), ry=-a) for a in np.arange(4) * PI / 2 + .4]; m.lathe([(.022, 0), (.022, .02), (0, .02)], gx + x, T + .05, .222, 10, mat='M_plastic', c=(.1, .1, .1), axis='z')
    m.lathe([(.10, 0), (.115, .01), (.12, .09), (.09, .15), (.05, .165), (.05, .175), (.012, .185), (.016, .20), (0, .205)], gx - .14, T + .122, .0, 16, mat='M_metal', c=(.82, .62, .28)); m.tube([(gx - .24, T + .2, 0), (gx - .30, T + .27, 0), (gx - .32, T + .285, 0)], [.018, .012, .01], 8, mat='M_metal', c=(.82, .62, .28)); m.tube([(gx - .22, T + .26, 0), (gx - .20, T + .38, 0), (gx - .08, T + .38, 0), (gx - .06, T + .26, 0)], .007, 6, mat='M_plastic', c=(.1, .1, .1))
    m.lathe([(.12, 0), (.125, .01), (.125, .09), (.13, .092), (.124, .092), (.12, .015), (0, .015)], gx + .14, T + .122, 0, 16, 'galva', c=(1.1, 1.1, 1.05)); m.tube([(gx + .26, T + .19, .0), (gx + .40, T + .20, .02)], .010, 6, 'whitewood', c=DK); m.tube([(gx, T + .04, -.24), (gx + .1, T + .1, -.27), (gx + .4, T + .1, -.27), (gx + .45, .3, -.27)], .010, 5, mat='M_plastic', c=(.75, .35, .15), caps=False)
    wb(m, -w / 2, w / 2, 1.58, 2.12, -.29, .06, C, 'paint')
    for i in range(k): x = -w / 2 + (i + .5) * w / k; wb(m, x - w / k / 2 + .006, x + w / k / 2 - .006, 1.60, 2.10, .055, .075, _j(m, (.72, .77, .70), .06), 'paint', skip='-z'); m.box(x + (.19 if i % 2 == 0 else -.19), 1.66, .082, .014, .06, .014, 'galva')
    m.tube([(-w / 2 + .1, 1.50, -.26), (w / 2 - .1, 1.50, -.26)], .006, 5, 'galva')
    for i in range(7): x = -.35 + i * .11; m.tube([(x, 1.50, -.255), (x, 1.24, -.255)], .006, 5, 'galva' if i % 3 else 'whitewood'); m.lathe([(.035, 0), (.03, .012), (0, .016)], x, 1.22, -.262, 10, 'galva', axis='z') if i % 2 else m.box(x, 1.21, -.255, .055, .08, .006, 'galva', bev=.002)
    for i, x in enumerate((-w / 2 + .1, -w / 2 + .19, -w / 2 + .28)): bottle(m, x, T, -.2, .036, .28, i)
    m.box(-w / 2 + .32, T + .012, .1, .34, .022, .20, 'whitewood', c=(1, .9, .72), bev=.004); m.box(-w / 2 + .30, T + .028, .12, .24, .004, .04, 'galva', ry=.2); [m.lathe([(.016, 0), (.018, .02), (.012, .16), (0, .17)], -w / 2 + .28 + q * .035, T + .04, .06, 7, mat='M_plastic', c=(.93, .92, .86), axis='x') for q in range(1)]
def kamado(m, L=1.4, d=.70, h=.60):
    """二つ口のかまど。Z方向に長さL、焚き口は -X 側。煤と灰"""
    g = m.gid(); C = (.80, .74, .64); so = lambda p: tuple(V(C) * (1 - .72 * max(0, 1 - math.hypot((m_z(p) - (-L / 4 if m_z(p) < 0 else L / 4)), (p[1] - .33) * .8) / .42)))
    base = m.X((0, 0, 0)); m_z = lambda p: p[2] - base[2]; pf = [(-L / 2 + .0, d), (L / 2, d)]; nz = 14
    def ring_(y, e): return [(-d / 2 - e, y, -L / 2 + .06), (-d / 2 + .06, y, -L / 2 - e), (d / 2, y, -L / 2 - e), (d / 2, y, L / 2 + e), (-d / 2 + .06, y, L / 2 + e), (-d / 2 - e, y, L / 2 - .06)]
    A = [ring_(0, .03), ring_(.10, .02), ring_(h - .05, 0), ring_(h, -.035)]; hz = .15; hy0, hy1 = .10, .40
    for a, b in zip(A[:-1], A[1:]):
        for i in range(5):
            p, q = a[i], a[(i + 1) % 6]; r_, s_ = b[(i + 1) % 6], b[i]; m.poly([q, p, s_, r_], 'juraku', c=so, off=(.3, .1)) if np.dot(np.cross(V(p) - V(q), V(s_) - V(q)), V((p[0] + q[0]) / 2, 0, (p[2] + q[2]) / 2)) > 0 else m.poly([p, q, r_, s_], 'juraku', c=so, off=(.3, .1))
    e = lambda y: -.0 if y > .5 else .02 * (1 - (y - .1) / (h - .15))     # 前面(-X)は焚き口を開ける
    Z = [L / 2 - .06, L / 4 + hz, L / 4 - hz, -L / 4 + hz, -L / 4 - hz, -L / 2 + .06]; F = lambda y, z, k=0: (-d / 2 - (.03 if y < .05 else e(y)) + k, y, z)
    for z0, z1 in zip(Z[:-1], Z[1:]):
        hole = abs(abs((z0 + z1) / 2) - L / 4) < .01; Y = [0, hy0, hy1, h - .05]
        for y0, y1 in zip(Y[:-1], Y[1:]):
            if hole and y0 == hy0:
                k = .34; b_ = (.05, .04, .035); m.plain([F(y0, z1, k), F(y0, z0, k), F(y1, z0, k), F(y1, z1, k)], 'M_plastic', b_)
                for q in ([F(y0, z1), F(y0, z1, k), F(y1, z1, k), F(y1, z1)], [F(y0, z0, k), F(y0, z0), F(y1, z0), F(y1, z0, k)], [F(y1, z0), F(y1, z1), F(y1, z1, k), F(y1, z0, k)], [F(y0, z1), F(y0, z0), F(y0, z0, k), F(y0, z1, k)]): q = q if np.dot(np.cross(V(q[1]) - V(q[0]), V(q[2]) - V(q[0])), V(-d / 2 + k / 2, (y0 + y1) / 2, (z0 + z1) / 2) - V(q[0])) > 0 else q[::-1]; m.plain(q, 'M_plastic', (.12, .10, .09))
                [m.tube([(-d / 2 + .04 + .02 * t, hy0 + .03 + .03 * (t % 2), (z0 + z1) / 2 - .09 + t * .045), (-d / 2 - .14 + .05 * t % .1, hy0 + .03, (z0 + z1) / 2 - .07 + t * .04)], .017, 6, 'beam', c=_j(m, (1.1, 1, .9)), capc='woodend') for t in range(4)]; continue
            m.poly([F(y0, z1), F(y0, z0), F(y1, z0), F(y1, z1)][::-1] if False else [F(y0, z1), F(y0, z0), F(y1, z0), F(y1, z1)], 'juraku', c=so, off=(.3, .1))
    m.poly([(-d / 2, h - .05, L / 2 - .06), (-d / 2, h - .05, -L / 2 + .06), (-d / 2 + .035, h, -L / 2 + .06), (-d / 2 + .035, h, L / 2 - .06)][::-1] if False else [(-d / 2, h - .05, -L / 2 + .06), (-d / 2, h - .05, L / 2 - .06), (-d / 2 + .035, h, L / 2 - .06), (-d / 2 + .035, h, -L / 2 + .06)], 'juraku', c=C); m.poly([(p[0], h, p[2]) for p in A[3]][::-1], 'tile', c=(.35, .38, .36))
    for z, r in ((-L / 4, .22), (L / 4, .19)):     # 羽釜と鍋
        I = (.16, .16, .17); m.lathe([(r * .9, h - .01), (r * 1.16, h + .012), (r * 1.16, h + .022), (r * .96, h + .024), (r * .98, h + .10), (r * .92, h + .11), (r * .9, h + .09)], 0, 0, z, 20, 'galva', c=I); m.lathe([(r * .96, h + .10), (r * .97, h + .13), (0, h + .13)], 0, 0, z, 20, 'whitewood', c=(.85, .72, .55)); [m.box(q, h + .15, z, .035, .04, r * 1.5, 'whitewood', c=(.8, .68, .52), bev=.005) for q in (-r * .4, r * .4)]
def shippo_lamp(m): pass
def lamp_pendant(m, y):
    """丸い笠の和室ペンダント灯"""
    m.tube([(0, y, 0), (0, y - .42, 0)], .005, 4, mat='M_plastic', c=(.2, .17, .14), caps=False); m.lathe([(.05, .02), (.05, 0), (0, 0)], 0, y - .02, 0, 10, 'whitewood', c=DK); m.lathe([(.04, .10), (.12, .085), (.24, .02), (.26, -.02), (.25, -.02), (.23, .01), (.11, .07), (0, .08)], 0, y - .52, 0, 24, mat='M_paint', c=(.86, .88, .84)); m.tube([(.15 * math.cos(a), y - .535, .15 * math.sin(a)) for a in np.arange(16) * PI / 8], .014, 6, 'washi' if False else 'paint', mat='M_plastic', c=(1, .98, .9), closed=True); m.tube([(.0, y - .5, 0), (0, y - .85, 0)], .002, 3, mat='M_plastic', c=(.9, .9, .85)); m.lathe([(.006, 0), (.008, .02), (0, .03)], 0, y - .88, 0, 6, mat='M_plastic', c=(.9, .85, .6))
def sofa(m, w=2.1, c=(.78, .74, .68)):
    k = dict(cell_='cloth_beige')
    def cush(x0, x1, y0, y1, z0, z1, r=.05, cell='cloth_beige', cc=(.85, .82, .78)):
        with m.at((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2): W2, H2, D2 = x1 - x0, y1 - y0, z1 - z0; m.box(0, 0, 0, W2, H2, D2, bev=r, cells={q: cell for q in ('+x', '-x', '+y', '-y', '+z', '-z')}, band='paint', c=cc)
    cush(-w / 2, w / 2, .10, .34, -.42, .40); cush(-w / 2 + .18, w / 2 - .18, .34, .86, -.44, -.22, .07); [cush(min(s * w / 2, s * (w / 2 - .2)), max(s * w / 2, s * (w / 2 - .2)), .12, .62, -.42, .42, .07) for s in (1, -1)]; W3 = (w - .42) / 2
    for i in (0, 1): a = -w / 2 + .21 + i * W3; cush(a + .008, a + W3 - .008, .34, .50, -.22, .43, .05); cush(a + .02, a + W3 - .02, .50, .88, -.24, -.06, .07)
    [m.box(s * (w / 2 - .12), .05, z, .05, .1, .05, 'beam', c=DK) for s in (1, -1) for z in (-.34, .34)]
    with m.at(-w / 2 + .42, .66, .04, .2, -.35, .2): m.box(0, 0, 0, .40, .40, .13, bev=.055, cells={'+z': 'cloth_red', '-z': 'cloth_red'}, band='paint', c=(.55, .14, .11))
def desk(m, w=1.1, d=.6, c=(.7, .72, .72)):
    m.box(0, .715, 0, w, .03, d, 'paint', c=tuple(v * .8 for v in c), bev=.006); m.box(0, .45, -d / 2 + .02, w - .06, .45, .015, 'paint', c=c)
    for s in (1, -1):
        x = s * (w / 2 - .2); m.box(x, .37, 0, .38, .66, d - .05, 'paint', c=c, bev=.006); [(m.box(x, .15 + i * .19 + .05, d / 2 - .015, .35, .17, .015, 'paint', c=c, bev=.004), m.box(x, .15 + i * .19 + .10, d / 2 - .002, .12, .015, .012, 'galva')) for i in range(3)]
def chair(m, c=(.35, .4, .45)):
    m.box(0, .45, 0, .44, .06, .42, mat='M_plastic', c=c, bev=.02); m.box(0, .75, -.21, .42, .30, .045, mat='M_plastic', c=c, bev=.018, rx=-.1); [m.tube([(x, 0, .19), (x, .42, .17)], .011, 6, 'galva') for x in (-.18, .18)]; [m.tube([(x, 0, -.21), (x, .42, -.17), (x, .62, -.21), (x, .85, -.23)], .011, 6, 'galva') for x in (-.18, .18)]
def crate_veg(m, cell, x, y, z, w=.55, d=.38, h=.2, tilt=.0, c=(1, 1, 1), stand=0):
    """木箱: 板と隙間。中身は種類ごとに立体で盛る"""
    r = m.rng
    with m.at(x, y, z, 0, tilt):
        for k in range(3): yy = .012 + k * (h - .01) / 3; hh = h / 3 - .016; [m.box(0, yy + hh / 2, s * (d / 2 - .005), w, hh, .010, 'whitewood', c=_j(m, c)) for s in (1, -1)]; [m.box(s * (w / 2 - .006), yy + hh / 2, 0, .012, hh, d - .02, 'whitewood', c=_j(m, c)) for s in (1, -1)]
        [m.box(a * (w / 2 - .02), h / 2, b * (d / 2 - .02), .025, h, .025, 'whitewood', c=c, skip='-y') for a in (1, -1) for b in (1, -1)]; m.cellq((-w / 2 + .01, h * .62, d / 2 - .01), (w / 2 - .01, h * .62, d / 2 - .01), (w / 2 - .01, h * .62, -d / 2 + .01), (-w / 2 + .01, h * .62, -d / 2 + .01), cell, c=(.6, .6, .6)); K_ = cell.split('_')[-1]
        if K_ in ('tomato', 'imo', 'potato'):
            col_ = (.80, .12, .06) if K_ == 'tomato' else (.62, .46, .28); a = .034 if K_ == 'tomato' else .04
            for i in range(int(w / a / 2.15)):
                for j in range(int(d / a / 2.15)): m.sphere(-w / 2 + .05 + i * a * 2.1 + r.uniform(-.008, .008), h * .66 + r.uniform(0, .03), -d / 2 + .05 + j * a * 2.1, a * r.uniform(.88, 1.08), 8, 5, sc=(1, .85, 1) if K_ == 'tomato' else (1.2, .75, .9), mat='M_plastic', c=_j(m, col_, .15))
        else:
            C = dict(kyuri=(.12, .28, .08), nasu=(.10, .05, .16), negi=(.80, .86, .70), daikon=(.93, .93, .86)).get(K_, (.2, .4, .12)); n = int(w / (.045 if K_ != 'daikon' else .075))
            for i in range(n):
                for t in (0, 1): xx = -w / 2 + .04 + (w - .08) * i / (n - 1) + r.uniform(-.006, .006); rr = dict(kyuri=.016, nasu=.024, negi=.011, daikon=.034).get(K_, .016); L_ = d * (.42 if K_ in ('kyuri', 'nasu') else .47); b = r.uniform(-.012, .012); m.tube([(xx, h * .70 + t * .03, -L_), (xx + b, h * .72 + t * .03, 0), (xx, h * .70 + t * .03, L_)], [rr * .6, rr, rr * .8], 6, mat='M_plastic', c=_j(m, C, .2))
def register(m):
    """古いレジ"""
    m.box(0, .06, 0, .40, .12, .40, mat='M_plastic', c=(.70, .68, .60), bev=.01); m.box(0, .20, -.05, .38, .18, .28, mat='M_plastic', c=(.78, .76, .68), bev=.02); m.box(0, .36, -.12, .26, .12, .06, mat='M_plastic', c=(.78, .76, .68), bev=.01); m.box(0, .37, -.088, .20, .06, .003, mat='M_plastic', c=(.05, .20, .12), skip='-z')
    with m.at(0, .295, .02, 0, .25): [m.box(-.12 + i * .045, .0, -.08 + j * .042, .034, .018, .030, mat='M_plastic', c=(.92, .9, .84) if i < 4 else (.7, .3, .25), bev=.004) for i in range(6) for j in range(4)]
    m.box(0, .06, .204, .30, .06, .006, mat='M_plastic', c=(.55, .53, .47))
