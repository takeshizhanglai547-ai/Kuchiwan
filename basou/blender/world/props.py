"""小物。原点=接地中心、+Z正面。手持ち物は握り位置を原点にし長軸を+Yへ(杖/傘/鍬/大根)、銃は+Z向き・原点=グリップ"""
from furniture import *
BUILDERS = {}
def B(id, *tags):
    def d(f): BUILDERS[id] = (f, tags); return f
    return d
def L(m, *boxes):
    """LOD1: (cx,cy,cz,w,h,d,band,c)"""
    with m.lod1(): [m.box(*b[:6], b[6], c=b[7] if len(b) > 7 else None, skip='-y') for b in boxes]
CON = (1, .99, .96)
@B('denchu', 'pole')
def denchu(m):
    H = 9.6; m.lathe([(.17, 0), (.165, 1), (.12, H), (0, H)], n=10, band='concrete', c=CON); m.lathe([(.172, .5), (.172, 1.9)], n=10, band='rubber', c=(4.6, 3.8, .7)); [m.lathe([(.174, .5 + i * .28), (.174, .64 + i * .28)], n=10, band='rubber') for i in range(5)]
    for y, w in ((9.2, 1.9), (8.5, 1.5)):
        m.box(0, y, .15, w, .08, .08, 'galva'); [m.tube([(w * .3 * s, y - .02, .15), (0, y - .55, .13)], .016, 4, 'galva', caps=False) for s in (1, -1)]
        for x in ((-.85, -.3, .85) if y > 9 else (-.65, .65)): m.lathe([(.03, 0), (.055, .03), (.035, .07), (.055, .1), (.03, .15), (0, .16)], x, y + .04, .15, 7, 'tile')
    m.lathe([(.22, 0), (.25, .05), (.25, .62), (.2, .7), (0, .74)], 0, 7.0, .42, 12, 'paint', c=(.72, .74, .73)); [m.box(.26 * math.cos(q), 7.3, .42 + .26 * math.sin(q), .03, .4, .05, 'paint', c=(.7, .72, .71), ry=-q) for q in np.arange(8) * PI / 4]; [m.lathe([(.03, 0), (.045, .05), (.03, .1), (.02, .16), (0, .17)], x, 7.72, .42, 6, 'tile', c=(.8, .75, .7)) for x in (-.1, .1)]; [m.box(0, y, .2, .12, .06, .3, 'galva') for y in (7.05, 7.6)]
    m.box(0, 6.2, .2, .28, .4, .18, 'paint', c=(.6, .62, .6)); m.tube([(.1, 7.0, .3), (.14, 6.4, .2), (.13, 2.2, .13)], .018, 4, 'rubber', caps=False)
    for i in range(9): m.tube([((.15 if i % 2 else -.15), 2.4 + i * .42, 0), ((.34 if i % 2 else -.34), 2.4 + i * .42, 0)], .011, 4, 'galva')
    m.tube([(0, 5.6, .12), (0, 5.95, .5), (0, 5.95, 1.1)], .025, 6, 'galva'); m.box(0, 5.92, 1.2, .2, .1, .5, 'paint', c=(.85, .85, .83), bev=.02); m.cellq((-.07, 5.865, 1.0), (.07, 5.865, 1.0), (.07, 5.865, 1.4), (-.07, 5.865, 1.4), 'white', mat='M_window'); m.EMP('LIGHT_street', 0, 5.8, 1.2); m.EMP('WIRE_0', -.85, 9.4, .15); m.EMP('WIRE_1', -.3, 9.4, .15); m.EMP('WIRE_2', .85, 9.4, .15); m.EMP('WIRE_3', 0, 7.2, -.13); m.COLc(0, 4.8, 0, .3, 9.6, .3)
    with m.lod1(): m.tube([(0, 0, 0), (0, H, 0)], [.17, .12], 5, 'concrete', caps=False); m.box(0, 9.2, .15, 1.9, .08, .08, 'galva'); m.box(0, 8.5, .15, 1.5, .08, .08, 'galva'); m.box(0, 7.35, .42, .46, .7, .46, 'paint', c=(.72, .74, .73)); m.box(0, 5.93, .7, .1, .06, 1.2, 'galva')
@B('curve_mirror', 'pole')
def curve_mirror(m):
    O = (.92, .42, .08); m.tube([(0, 0, 0), (0, 2.75, 0)], .038, 8, 'paint', c=O)
    for s in (1,):
        with m.at(0, 2.45, .1, 0, .12): m.lathe([(.38, 0), (.40, .02), (.40, .05), (.375, .055)], n=20, band='paint', c=O, axis='z'); m.lathe([(.375, .045), (.27, .075), (.14, .095), (0, .10)], n=20, mat='M_metal', c=(.78, .86, .92), axis='z'); m.cap([(.38 * math.cos(q), .38 * math.sin(q), 0) for q in np.arange(20) * PI / 10], 'paint', c=O, flip=True); m.extr([(.42 * math.cos(q), .42 * math.sin(q)) for q in np.linspace(.35, PI - .35, 9)] + [(.40 * math.cos(q), .40 * math.sin(q)) for q in np.linspace(PI - .35, .35, 9)], 0, .2, 'paint', c=O)
    m.box(0, 1.75, .05, .3, .34, .02, 'paint', c=(.95, .9, .8), cells={'+z': 'hazard_red'}); m.COLc(0, 1.4, 0, .1, 2.8, .1)
@B('jihanki', 'machine')
def jihanki(m):
    m.box(0, .97, 0, 1.0, 1.82, .7, 'paint', c=(.85, .2, .15), bev=.03); m.cellq((-.48, .1, .355), (.48, .1, .355), (.48, 1.84, .355), (-.48, 1.84, .355), 'jihanki', mat='M_window'); m.box(0, .03, 0, .9, .06, .6, 'rubber'); [m.bx(s * .5 - .01, s * .5 + .015, .08, 1.86, .33, .375, 'galva') for s in (1, -1)]; m.box(0, 1.87, .02, 1.02, .04, .72, 'paint', c=(.9, .9, .88)); m.box(0, .27, .37, .78, .02, .05, 'galva'); m.COLc(0, .95, 0, 1.0, 1.9, .72); m.EMP('LIGHT_front', 0, 1.2, .8); L(m, (0, .95, 0, 1, 1.9, .7, 'paint', (.85, .2, .15)))
    with m.lod1(): m.cellq((-.48, .1, .36), (.48, .1, .36), (.48, 1.84, .36), (-.48, 1.84, .36), 'jihanki', mat='M_window')
@B('post', 'street')
def post(m):
    R = (.78, .10, .07); m.lathe([(.27, 0), (.27, .1), (.23, .12), (.215, .2), (.215, 1.02), (.25, 1.06), (.25, 1.10), (.215, 1.14), (.20, 1.2), (.12, 1.28), (0, 1.31)], n=18, band='paint', c=R); m.box(0, .95, .205, .24, .04, .05, 'rubber'); m.box(0, .985, .225, .27, .03, .05, 'paint', c=R); N = 5
    for i in range(N): a, b = -.5 + i / N, -.5 + (i + 1) / N; p = lambda q, y: (.219 * math.sin(q), y, .219 * math.cos(q)); m.cellq(p(a, .48), p(b, .48), p(b, .88), p(a, .88), 'post_face', sub=(i / N, 0, (i + 1) / N, .72))
    m.COLc(0, .65, 0, .5, 1.3, .5)
@B('gomi_net', 'street')
def gomi_net(m):
    W, D = 2.6, 1.1; m.box(0, .05, 0, W + .3, .1, D + .2, 'concrete'); m.box(0, .55, -D / 2 - .02, W + .3, .9, .12, 'cblock'); [m.box(s * (W / 2 + .09), .55, 0, .12, .9, D, 'cblock') for s in (1, -1)]; sign(m, 'sg_gomi', 0, 1.45, -D / 2 - .02, .9, .62, back=True); [m.box(s * .3, 1.1, -D / 2 - .05, .05, .8, .03, 'galva') for s in (1, -1)]
    r = m.rng; 
    for i in range(5): bag(m, -1.0 + (i % 4) * .62 + (.3 if i > 3 else 0), .1 + (.28 if i > 3 else 0), r.uniform(-.2, .2), r.uniform(.24, .3), [(.88, .9, .9), (.88, .9, .9), (.75, .86, .78)][i % 3], r.uniform(0, 6), n=7)
    N, K = 8, 5; g = m.gid(); h = lambda i, k: .13 + .92 * math.sin(PI * min(1, max(0, i / (N - 1)))) ** .5 * (1 - (k / (K - 1)) ** 3 * .95) * (.9 + .14 * math.sin(i * 2.1 + k)); P = [[(-W / 2 + W * i / (N - 1), h(i, k), -D / 2 + .06 + (D - .04) * k / (K - 1)) for i in range(N)] for k in range(K)]    # 青ネット(細線)
    for k in range(K): m.tube([V(p) + V(0, .02, 0) for p in P[k]], .006, 3, 'paint', c=(.12, .3, .62), caps=False)
    for i in range(N): m.tube([V(P[k][i]) + V(0, .02, 0) for k in range(K)], .006, 3, 'paint', c=(.12, .3, .62), caps=False)
    m.COLc(0, .5, -D / 2 - .02, W + .3, 1, .12); m.COLc(0, .3, 0, W, .5, D - .2); [m.COLc(s * (W / 2 + .09), .5, 0, .12, 1, D) for s in (1, -1)]; L(m, (0, .55, -D / 2, W + .3, .9, .12, 'cblock'), (0, .3, 0, W, .5, D - .1, 'paint', (.5, .6, .75)))
def bag(m, x, y, z, r, c, a=0, n=9):
    with m.at(x, y, z, a): m.lathe([(r * .55, 0), (r * .98, r * .3), (r, r * .75), (r * .72, r * 1.2), (r * .22, r * 1.42), (r * .10, r * 1.52), (r * .26, r * 1.78), (r * .1, r * 1.72)], n=n, band='paint', c=c, a0=.3); m.lathe([(r * .15, 0), (r * .15, r * .1)], 0, r * 1.46, 0, 6, 'paint', c=(.8, .3, .2)) if False else None
@B('gomi_bag', 'throw')
def gomi_bag(m): bag(m, 0, 0, 0, .27, (.88, .9, .9)); m.COLc(0, .2, 0, .5, .42, .5)
@B('jizo', 'stone')
def jizo(m):
    G = (1.05, 1.05, 1.02); m.box(0, .09, 0, .5, .18, .42, 'granite', bev=.02); m.lathe([(.2, 0), (.21, .04), (.16, .06), (.15, .09)], 0, .18, 0, 12, 'granite'); m.lathe([(.145, 0), (.15, .1), (.14, .3), (.12, .42), (.055, .47)], 0, .26, 0, 12, 'granite', c=G); m.sphere(0, .82, 0, .105, 12, 8, sc=(1, 1.12, 1), band='granite', c=G); [m.sphere(s * .1, .8, 0, .025, 5, 4, sc=(.5, 1.6, 1), band='granite', c=G) for s in (1, -1)]; m.box(0, .47, .155, .05, .09, .04, 'granite', c=G, bev=.012)
    g = m.gid(); n = 9; T = np.linspace(-1.35, 1.35, n + 1); a = [(.13 * math.sin(q), .72, .12 * math.cos(q)) for q in T]; b = [(.19 * math.sin(q), .48 + .06 * abs(q), .19 * math.cos(q)) for q in T]; m.ring(b, a, 'paint', c=(.82, .1, .08), smooth=g, closed=False); m.tube([(.115 * math.sin(q), .73, .115 * math.cos(q)) for q in np.arange(10) * PI / 5], .014, 5, 'paint', c=(.8, .1, .08), closed=True); m.lathe([(.108, 0), (.112, .03), (.09, .08), (.04, .11), (0, .115)], 0, .865, -.012, 10, 'paint', c=(.8, .1, .08)); [m.box(s * .04, .825, .1, .03, .006, .006, 'rubber') for s in (1, -1)]; [m.lathe([(.025, 0), (.03, .06), (0, .06)], s * .19, .18, .15, 6, 'tile') or [m.sphere(s * .19 + a, .3 + b, .15, .025, 5, 3, mat='M_plastic', c=cc) for a, b, cc in ((0, 0, (.9, .8, .2)), (.03, .02, (.85, .3, .4)), (-.02, .04, (.95, .95, .9)))] for s in (1, -1)]; m.COLc(0, .45, 0, .42, .9, .4)
@B('bench', 'street')
def bench(m): [m.box(0, .42, z, 1.6, .035, .09, 'whitewood', c=(.75, .55, .4)) for z in (-.16, -.05, .06, .17)]; [m.box(0, y, -.23 - (y - .5) * .2, 1.6, .09, .03, 'whitewood', c=(.75, .55, .4), rx=-.2) for y in (.58, .72, .84)]; [m.tube([(x, 0, .18), (x, .4, .18), (x, .4, -.2), (x, .86, -.3)], .02, 5, 'galva', c=(.4, .45, .42)) or m.tube([(x, 0, -.24), (x, .4, -.18)], .02, 5, 'galva', c=(.4, .45, .42)) for x in (-.62, .62)]; m.COLc(0, .22, 0, 1.6, .44, .42); m.COLc(0, .65, -.27, 1.6, .45, .1)
@B('busstop', 'street')
def busstop(m): m.lathe([(.24, 0), (.24, .08), (.2, .12), (.03, .13)], n=12, band='concrete'); m.tube([(0, .1, -.045), (0, 2.3, -.045)], .025, 6, 'galva'); m.lathe([(.27, -.015), (.27, .015)], 0, 2.05, .0, 18, 'galva', axis='z'); [m.cellpoly([(s * .26 * math.cos(q), 2.05 + .26 * math.sin(q), s * .018) for q in np.arange(18) * PI / 9], 'sg_busstop', [(.5 + .49 * math.cos(q), .5 + .49 * math.sin(q)) for q in np.arange(18) * PI / 9]) for s in (1, -1)]; m.box(0, 1.35, .0, .36, .56, .03, 'galva', cells={'+z': 'sg_table', '-z': 'sg_table'}); m.COLc(0, 1.1, 0, .3, 2.3, .2)
@B('signboard', 'street')
def signboard(m): [m.box(x, 1.2, 0, .14, 2.4, .14, 'beam') for x in (-1.5, 1.5)]; m.box(0, 1.75, .03, 3.4, 1.7, .08, 'whitewood', cells={'+z': 'sg_welcome', '-z': 'poster_bon'} if False else {'+z': 'sg_welcome'}); q = [(-1.9, 2.62, .5), (1.9, 2.62, .5), (1.9, 2.9, 0), (-1.9, 2.9, 0)]; m.poly(q, 'kawara', u=(1, 0, 0)); m.poly([(1.9, 2.62, -.5), (-1.9, 2.62, -.5), (-1.9, 2.9, 0), (1.9, 2.9, 0)], 'kawara', u=(-1, 0, 0)); m.poly([(-1.9, 2.60, -.5), (1.9, 2.60, -.5), (1.9, 2.6, .5), (-1.9, 2.6, .5)], 'beam'); m.box(0, 2.92, 0, 3.9, .1, .16, 'kawara'); m.COLc(0, 1.4, 0, 3.3, 2.8, .2)
@B('guardrail', 'street')
def guardrail(m):
    p = [(0, .0), (.045, .03), (.045, .09), (0, .13), (0, .19), (.045, .23), (.045, .29), (0, .32)]; g = m.gid()
    for (za, ya), (zb, yb) in zip(p[:-1], p[1:]): m.quad((-2, .43 + ya, .06 + za), (2, .43 + ya, .06 + za), (2, .43 + yb, .06 + zb), (-2, .43 + yb, .06 + zb), 'paint', u=(1, 0, 0), smooth=g); m.quad((2, .43 + ya, .055 + za), (-2, .43 + ya, .055 + za), (-2, .43 + yb, .055 + zb), (2, .43 + yb, .055 + zb), 'galva', u=(1, 0, 0))
    [m.tube([(x, 0, 0), (x, .78, 0)], .055, 8, 'paint') or m.box(x, .59, .04, .1, .2, .05, 'galva') for x in (-1, 1)]; m.box(1, .8, .02, .06, .08, .02, 'paint', c=(.95, .5, .1)); m.COLc(0, .4, .04, 4, .8, .16)
@B('fence', 'street')
def fence(m): [m.box(x, .62, 0, .07, 1.24, .07, 'beam', c=(1.5, 1.35, 1.2), skip='-y') for x in (-.96, .96)]; [m.box(0, y, -.02, 2, .06, .035, 'beam', c=(1.5, 1.35, 1.2)) for y in (.35, 1.0)]; [m.box(-.88 + i * .195, .62, .015, .13, 1.0 + .03 * math.sin(i * 2.7), .018, 'whitewood', c=tuple((.62 + .12 * math.sin(i * 1.9)) * v for v in (1, .93, .85)), skip='-y') for i in range(10)]; m.COLc(0, .6, 0, 2, 1.2, .08)
@B('blockwall', 'street')
def blockwall(m): m.box(0, .8, 0, 2, 1.6, .12, 'cblock', skip='-y'); m.box(0, 1.63, 0, 2, .07, .16, 'concrete'); m.box(0, .05, 0, 2, .1, .2, 'concrete', skip='-y'); [m.cellq((x - .17, 1.02, s * .0615), (x + .17, 1.02, s * .0615), (x + .17, 1.18, s * .0615), (x - .17, 1.18, s * .0615), 'mesh') if s > 0 else m.cellq((x + .17, 1.02, s * .0615), (x - .17, 1.02, s * .0615), (x - .17, 1.18, s * .0615), (x + .17, 1.18, s * .0615), 'mesh') for x in (-.2, .6) for s in (1, -1)]; m.COLc(0, .83, 0, 2, 1.66, .14); L(m, (0, .83, 0, 2, 1.66, .13, 'cblock'))
def dryer(m):
    for x in (-1.3, 1.3): m.lathe([(.2, 0), (.2, .1), (.03, .12)], x, 0, 0, 8, 'concrete'); m.tube([(x, .1, 0), (x, 1.9, 0)], .022, 6, 'galva'); [m.tube([(x, y, -.2), (x, y, .2)], .014, 4, 'galva') for y in (1.82, 1.45)]
    [m.tube([(-1.6, y + .02, z), (1.6, y + .02, z)], .016, 6, 'whitewood', c=(.8, .95, .6)) for y, z in ((1.82, .16), (1.82, -.16))]
@B('bamboo_pole', 'yard')
def bamboo_pole(m): dryer(m); m.COLc(-1.3, .95, 0, .15, 1.9, .3); m.COLc(1.3, .95, 0, .15, 1.9, .3)
@B('laundry', 'yard')
def laundry(m):
    dryer(m); m.COLc(-1.3, .95, 0, .15, 1.9, .3); m.COLc(1.3, .95, 0, .15, 1.9, .3)
    def cloth(x0, x1, y1, h, z, cell, sway=.05, sub=1):
        g = m.gid(); N = 6; f = lambda i, j: (x0 + (x1 - x0) * i / N, y1 - h * j / 2, z + sway * (j / 2) * math.sin(i * 1.7 + x0 * 5))
        for i in range(N):
            for j in range(2): q = [f(i, j + 1), f(i + 1, j + 1), f(i + 1, j), f(i, j)]; s = (i / N * sub, 1 - (j + 1) / 2, (i + 1) / N * sub, 1 - j / 2); m.cellq(*q, cell, sub=s, smooth=g); m.cellq(q[1], q[0], q[3], q[2], cell, sub=(s[2], s[1], s[0], s[3]), smooth=g + 5000)
    cloth(-1.1, -.5, 1.85, .75, .165, 'fab_towel'); cloth(-.35, .35, 1.85, .95, .165, 'fab_flower'); cloth(.55, 1.1, 1.85, .7, .165, 'fab_stripe'); cloth(-1.05, .1, 1.85, 1.15, -.165, 'fab_white')
    for x in (.45, .85): # もんぺ
        for s in (-.075, .075): m.tube([(x + s * .5, 1.8, -.165), (x + s, 1.4, -.165), (x + s * 1.1, 1.0, -.16)], [.09, .08, .05], 6, cell='fab_navy', sq=.35)
@B('kakashi', 'field')
def kakashi(m):
    m.tube([(0, 0, 0), (0, 1.75, 0)], .025, 5, 'whitewood'); m.tube([(-.72, 1.28, 0), (.72, 1.28, 0)], .02, 5, 'whitewood'); m.sphere(0, 1.55, 0, .135, 12, 8, sc=(1, 1.15, .95), band='paint', c=(.92, .86, .72)); p = lambda a, b: (.142 * math.sin(a) * math.cos(b), 1.55 + .162 * math.sin(b), .137 * math.cos(a) * math.cos(b)); T = np.linspace(-.8, .8, 5); U = np.linspace(-.75, .75, 5)
    for i in range(4):
        for j in range(4): m.cellq(p(T[i], U[j]), p(T[i + 1], U[j]), p(T[i + 1], U[j + 1]), p(T[i], U[j + 1]), 'henohe', sub=(i / 4, j / 4, (i + 1) / 4, (j + 1) / 4))
    m.lathe([(.36, 0), (.18, .1), (.04, .19), (0, .2)], 0, 1.63, 0, 14, 'straw'); m.lathe([(0, .1), (.355, 0)], 0, 1.625, 0, 14, 'straw', c=(.6, .55, .45)); m.lathe([(.27, 0), (.21, .3), (.19, .5), (.05, .62)], 0, .78, 0, 10, cell='fab_navy'); [m.tube([(s * .08, 1.32, 0), (s * .4, 1.29, 0), (s * .66, 1.22, 0)], [.1, .085, .1], 8, cell='fab_navy') for s in (1, -1)]; [m.tube([(s * .66, 1.24, .02), (s * .78, 1.2 + k * .03, k * .03)], [.03, .005], 4, 'straw') for s in (1, -1) for k in (-2, 0, 2)]; m.tube([(.12 * math.cos(q), 1.40, .12 * math.sin(q)) for q in np.arange(9) * 2 * PI / 9], .03, 5, 'paint', c=(.85, .2, .15), closed=True); [m.tube([(.05 * i, .8, 0), (.09 * i, .55, .05 * (i % 2))], [.03, .008], 4, 'straw') for i in (-2, -1, 0, 1, 2)]; m.COLc(0, .9, 0, .3, 1.8, .3)
@B('mujin', 'shop')
def mujin(m):
    [m.box(x, .75 + (0 if z > 0 else .1), z, .06, 1.5 + (0 if z > 0 else .2), .06, 'whitewood', c=(.7, .62, .52)) for x in (-.72, .72) for z in (-.32, .32)]; [m.box(0, y, 0, 1.5, .03, .68, 'whitewood', c=(.8, .7, .58)) for y in (.45, .92)]; q = [(-.9, 1.5, .62), (.9, 1.5, .62), (.9, 1.78, -.5), (-.9, 1.78, -.5)]; m.poly(q, 'tin', u=(1, 0, 0), c=(.75, .62, .55)); m.poly([(a, b - .02, c) for a, b, c in q][::-1], 'tin', u=(1, 0, 0), c=(.5, .45, .4)); [crate_veg(m, v, x, .94, .04, .42, .5, .13) for x, v in ((-.47, 'veg_tomato'), (0, 'veg_kyuri'), (.47, 'veg_nasu'))]; [crate_veg(m, v, x, .47, .04, .6, .5, .15) for x, v in ((-.35, 'veg_imo'), (.35, 'veg_negi'))]; m.box(0, 1.38, .42, 1.0, .3, .025, 'whitewood', cells={'+z': 'sg_mujin'}, rx=.1); m.box(.62, 1.05, .3, .14, .16, .12, 'galva', c=(.9, .3, .25)); m.box(.62, 1.132, .3, .07, .004, .012, 'rubber'); m.poly([(.72, .45, -.33), (-.72, .45, -.33), (-.72, 1.7, -.33), (.72, 1.7, -.33)], 'whitewood', c=(.6, .52, .45)); m.COLc(0, .8, 0, 1.55, 1.6, .7)
def ball(m, x, y, z, r, c=(.2, .36, .13), sq=.75, n=8): m.sphere(x, y, z, r, n, 5, sc=(1, sq, 1), band='straw', c=tuple(v * 1.5 for v in c))
@B('bonsai', 'yard')
def bonsai(m): m.box(0, .06, 0, .42, .1, .28, 'tile', c=(.42, .3, .26), bev=.015); m.box(0, .11, 0, .37, .02, .23, 'straw', c=(.35, .32, .2)); m.tube(bez([(0, .1, 0), (.07, .2, .01), (-.05, .3, .0), (.05, .42, -.01), (.02, .52, 0)], 9), np.linspace(.035, .012, 9), 6, 'beam'); m.tube([(-.02, .28, 0), (-.14, .33, .02)], .01, 4, 'beam'); m.tube([(.05, .22, 0), (.17, .26, -.02)], .01, 4, 'beam'); [ball(m, x, y, z, r, (.15, .30 + i * .012, .12), .45) for i, (x, y, z, r) in enumerate(((.02, .56, 0, .12), (-.17, .36, .02, .1), (.19, .29, -.02, .095), (.12, .45, .05, .08), (-.08, .47, -.05, .08)))]; m.COLc(0, .25, 0, .42, .5, .28)
@B('planter', 'yard')
def planter(m):
    m.box(0, .11, 0, .75, .2, .24, 'paint', c=(.62, .32, .22), bev=.012); m.box(0, .21, 0, .7, .015, .2, 'straw', c=(.35, .28, .2)); r = m.rng
    for i in range(7): x = -.29 + i * .097; z = r.uniform(-.05, .05); m.tube([(x, .2, z), (x + .01, .34 + .05 * (i % 2), z)], .006, 3, 'paint', c=(.25, .4, .15), caps=False); ball(m, x, .29, z, .05, (.18, .36, .12), .6, 6); ball(m, x + .01, .37 + .05 * (i % 2), z, .035, [(.85, .15, .12), (.92, .75, .15), (.9, .45, .6)][i % 3], .7, 6)
    m.COLc(0, .15, 0, .75, .3, .24)
@B('bucket', 'throw')
def bucket(m): m.lathe([(0, .012), (.105, .012), (.105, 0), (.115, 0), (.145, .25), (.155, .255), (.155, .27), (.138, .27), (.108, .02), (0, .02)], n=14, band='paint', c=(.30, .48, .72)); m.tube([(.15 * math.cos(q), .26 + .06 * math.sin(q) * 0 + .015, .15 * math.sin(q) + .02) for q in np.linspace(0, PI, 9)], .005, 4, 'galva'); m.COLc(0, .135, 0, .3, .27, .3)
@B('crate', 'throw', 'breakable')
def crate(m): W, H, D = .56, .3, .36; [m.box(s * (W / 2 - .01), H / 2, 0, .02, H, D, 'whitewood', cells={('+x' if s > 0 else '-x'): 'crate_lab'}) for s in (1, -1)]; [m.box(0, .045 + i * .095, s * (D / 2 + .005), W, .078, .012, 'whitewood', c=(.95, .9, .82)) for i in range(3) for s in (1, -1)]; [m.box(0, .008, -.13 + i * .087, W - .03, .012, .075, 'whitewood', c=(.8, .74, .66)) for i in range(4)]; [m.box(a * (W / 2 - .03), H / 2, b * (D / 2 - .012), .025, H, .025, 'whitewood') for a in (1, -1) for b in (1, -1)]; [m.lathe([(.02, 0), (.045, .06), (.045, .3), (.02, .42), (0, .43)], -.2 + i * .1, .07, .0 + .06 * (i % 2), 7, 'paint', axis='z' if False else 'y') for i in range(0)]; m.COLc(0, H / 2, 0, W, H, D)
@B('melon_box', 'throw', 'item')
def melon_box(m): m.box(0, .13, 0, .42, .26, .3, 'whitewood', cells={k: 'melon' for k in ('+z', '-z')}, c=(.95, .85, .7)); [m.sphere(x, .27, 0, .09, 10, 6, cell='melon_net') or m.tube([(x, .35, 0), (x, .385, 0), (x + .03, .39, 0)], .006, 4, 'paint', c=(.3, .4, .2)) for x in (-.1, .1)]; m.COLc(0, .16, 0, .42, .34, .3)
@B('tire', 'street')
def tire(m): m.lathe([(.18, .02), (.27, .0), (.315, .035), (.32, .1), (.315, .165), (.27, .2), (.18, .18), (.17, .1), (.18, .02)], n=18, mat='M_tire', c=(.09, .09, .095)); m.COLc(0, .1, 0, .6, .2, .6)
@B('cone', 'street', 'throw')
def cone(m): O = (.92, .28, .06); m.box(0, .02, 0, .38, .04, .38, 'paint', c=O, bev=.01); m.lathe([(.14, .04), (.105, .22)], n=12, band='paint', c=O); m.lathe([(.105, .22), (.075, .38)], n=12, band='paint'); m.lathe([(.075, .38), (.05, .52)], n=12, band='paint', c=O); m.lathe([(.05, .52), (.038, .58), (.025, .7), (.02, .7), (0, .69)], n=12, band='paint', c=O); m.COLc(0, .33, 0, .26, .7, .26)
@B('barricade', 'street')
def barricade(m): [m.box(0, y, .02, 1.2, .16, .025, 'paint', cells={'+z': 'hazard', '-z': 'hazard'}) for y in (.72, .45)]; [m.tube([(x, 0, z), (x, .84, 0)], .018, 5, 'paint', c=(.95, .75, .1)) for x in (-.5, .5) for z in (-.28, .28)]; [m.box(x, .87, 0, .09, .1, .09, mat='M_lamp', cells={k: 'lamp_amber' for k in ('+x', '-x', '+z', '-z', '+y')}) for x in (-.5, .5)]; m.COLc(0, .45, 0, 1.2, .9, .3)
@B('drum', 'explosive')
def drum(m): R = (.74, .14, .08); m.lathe([(0, .02), (.28, .02), (.295, 0), (.295, .28), (.305, .295), (.295, .31), (.295, .57), (.305, .585), (.295, .6), (.295, .87), (.285, .885), (.275, .87), (0, .865)], n=16, band='paint', c=R); m.cyl(.15, .865, .08, .03, .02, 8); [m.cellq(*[(.300 * math.sin(q), y, .300 * math.cos(q)) for q, y in ((a, .40), (a + .3, .40), (a + .3, .49), (a, .49))], 'hazard', sub=(i / 4, 0, (i + 1) / 4, 1)) for i, a in enumerate((-.6, -.3, 0, .3))]; m.COLc(0, .44, 0, .56, .88, .56)
@B('lpgas', 'explosive')
def lpgas(m): lpg(m, 0, 0, 0, 2); m.cols.clear(); m.COLc(0, .62, 0, .8, 1.24, .38)
@B('lantern', 'stone')
def lantern(m):
    H6 = lambda r, y: [(r * math.sin(q), y, r * math.cos(q)) for q in np.arange(6) * PI / 3]
    def st(l):
        for (r0, y0), (r1, y1) in zip(l[:-1], l[1:]): [m.poly([H6(r0, y0)[i], H6(r0, y0)[(i + 1) % 6], H6(r1, y1)[(i + 1) % 6], H6(r1, y1)[i]], 'granite') for i in range(6)]
    st([(.34, 0), (.34, .14), (.24, .2)]); m.lathe([(.13, .2), (.115, .4), (.14, .56), (.14, .6), (.115, .64), (.13, .95)], n=12, band='granite'); st([(.13, .95), (.27, 1.05), (.27, 1.15), (.02, 1.15)]); st([(.17, 1.15), (.17, 1.42)]); st([(.02, 1.42), (.38, 1.42), (.40, 1.5), (.22, 1.60), (.09, 1.67), (.02, 1.67)]); m.lathe([(.07, 1.66), (.1, 1.7), (.05, 1.74), (.085, 1.8), (.06, 1.88), (0, 1.93)], n=10, band='granite')
    for a in range(3):
        with m.at(0, 0, 0, PI / 6 + a * PI * 2 / 3): m.cellq((-.06, 1.2, .149), (.06, 1.2, .149), (.06, 1.37, .149), (-.06, 1.37, .149), 'win_lace', mat='M_window', c=(1, .85, .6))
    m.EMP('LIGHT_fire', 0, 1.29, 0); m.COLc(0, .95, 0, .5, 1.9, .5)
@B('saisen', 'shrine')
def saisen(m): m.box(0, .33, 0, 1.1, .56, .56, 'beam', c=(1.35, 1.15, 1), skip='+y'); m.box(0, .03, 0, 1.2, .06, .64, 'beam'); [m.box(0, .6, z, 1.16, .05, .05, 'beam') for z in (-.27, .27)]; [m.box(x, .6, 0, .05, .05, .54, 'beam') for x in (-.55, .55)]; [m.box(-.45 + i * .1, .585, 0, .035, .04, .5, 'beam', c=(1.3, 1.1, 1), rz=PI / 4) for i in range(10)]; m.poly([(-.53, .5, .26), (.53, .5, .26), (.53, .5, -.26), (-.53, .5, -.26)], 'rubber'); m.COLc(0, .32, 0, 1.1, .64, .56)
@B('bell', 'shrine')
def bell(m):
    for x in (-1.0, 1.0):
        for z in (-1.0, 1.0): m.tube([(x * 1.12, 0, z * 1.12), (x, 2.7, z)], .09, 8, 'beam', c=(1.2, 1, .9)); m.box(x * 1.12, .05, z * 1.12, .32, .1, .32, 'granite'); m.COLc(x * 1.06, 1.35, z * 1.06, .22, 2.7, .22)
    [m.box(0, 2.6, z, 2.3, .16, .12, 'beam') for z in (-1, 1)]; [m.box(x, 2.6, 0, .12, .16, 2.3, 'beam') for x in (-1, 0, 1)]; hip_roof(m, 0, 0, 2.3, 2.3, 2.75, .55, .55, rafters=0, gutter=False, rh=.16, gable=.5); m.colm.clear(); BR = (.55, .72, .6); m.lathe([(.0, .1), (.33, .1), (.36, 0), (.38, .02), (.36, .12), (.33, .3), (.31, .75), (.26, .95), (.12, 1.04), (0, 1.05)], 0, 1.15, 0, 16, 'galva', c=BR); [m.lathe([(.342 - i * .012, 0), (.35 - i * .012, .015), (.342 - i * .012, .03)], 0, 1.38 + i * .28, 0, 16, 'galva', c=BR) for i in range(3)]; m.tube([(0, 2.18, 0), (.06, 2.3, 0), (0, 2.4, 0), (-.06, 2.3, 0), (0, 2.18, 0)], .025, 5, 'galva', c=BR); m.tube([(0, 2.4, 0), (0, 2.55, 0)], .02, 5, 'galva')
    with m.part('SWING', (0, 2.5, .95), dict(swing=1)): m.tube([(0, 1.45, .5), (0, 1.45, 1.5)], .07, 9, 'whitewood'); [m.tube([(0, 2.55, .95), (0, 1.5, z)], .01, 4, 'straw', caps=False) for z in (.7, 1.3)]
    m.COLc(0, 1.65, 0, .7, 1.0, .7); L(m, (0, 1.7, 0, .7, 1, .7, 'galva', BR), (0, 2.95, 0, 3.0, .4, 3.0, 'kawara'), *[(x, 1.35, z, .16, 2.7, .16, 'beam') for x in (-1.06, 1.06) for z in (-1.06, 1.06)])
@B('goal_gate', 'sport')
def goal_gate(m): m.tube([(-.11, 0, 0), (-.11, .19, 0), (.11, .19, 0), (.11, 0, 0)], .009, 6, 'paint', c=(.95, .95, .92)); m.box(.0, .26, 0, .1, .12, .008, 'paint', c=(.85, .15, .1)); m.tube([(0, .19, 0), (0, .22, 0)], .005, 4, 'paint')
@B('rail', 'track')
def rail_(m):
    """線路4m。X方向に走る(線路の向き=X軸)"""
    m.poly([(-2, .0, 1.35), (2, 0, 1.35), (2, .16, .95), (-2, .16, .95)], 'granite', c=(.75, .68, .6)); m.poly([(2, 0, -1.35), (-2, 0, -1.35), (-2, .16, -.95), (2, .16, -.95)], 'granite', c=(.75, .68, .6)); m.poly([(-2, .16, .95), (2, .16, .95), (2, .16, -.95), (-2, .16, -.95)], 'granite', c=(.78, .72, .64)); [m.box(-1.67 + i * .667, .18, 0, .2, .1, 2.0, 'beam', c=(1.0, .95, .9), skip='-y') for i in range(6)]
    for s in (1, -1):
        z = s * .5335 + s * .03; p = [(-.055, 0), (.055, 0), (.055, .015), (.01, .03), (.01, .1), (.032, .11), (.032, .14), (-.032, .14), (-.032, .11), (-.01, .1), (-.01, .03), (-.055, .015)]
        for i in range(1, 11): (za, ya), (zb, yb) = p[i], p[(i + 1) % 12]; q = [(-2, .23 + ya, z + za), (2, .23 + ya, z + za), (2, .23 + yb, z + zb), (-2, .23 + yb, z + zb)]; m.poly(q[::1], 'galva' if i == 6 else 'rust', u=(1, 0, 0), c=(1.15, 1.15, 1.15) if i == 6 else None)
    m.COLc(0, .1, 0, 4, .2, 2); m.COLc(0, .3, .56, 4, .14, .07); m.COLc(0, .3, -.56, 4, .14, .07); L(m, (0, .08, 0, 4, .16, 2.2, 'granite', (.75, .68, .6)), (0, .3, .56, 4, .14, .06, 'rust'), (0, .3, -.56, 4, .14, .06, 'rust'))
@B('crossing', 'track')
def crossing(m):
    m.box(0, .06, 0, .4, .12, .4, 'concrete'); 
    for i in range(12): m.tube([(0, .1 + i * .24, 0), (0, .34 + i * .24, 0)], .055, 8, 'paint' if i % 2 else 'rubber', c=(.96, .78, .12) if i % 2 else (1.2, 1.2, 1.2), caps=False)
    for a in (.78, -.78): m.box(0, 2.72, .08, 1.0, .15, .02, 'paint', rz=a, cells={'+z': 'hazard', '-z': 'hazard'})
    for i, y in enumerate((2.15,)):
        m.box(0, y, .05, .95, .12, .06, 'rubber')
        for s in (1, -1): m.lathe([(.17, 0), (.17, .02)], s * .34, y, .09, 16, 'rubber', axis='z'); m.cap([(s * .34 + .17 * math.cos(q), y + .17 * math.sin(q), .11) for q in np.arange(16) * PI / 8], 'rubber'); m.lathe([(.09, 0), (.1, .16)], s * .34, y, .11, 10, 'rubber', axis='z'); m.cellpoly([(s * .34 + .085 * math.cos(q), y + .085 * math.sin(q), .125) for q in np.arange(12) * PI / 6], 'siren', [(.5 + .48 * math.cos(q), .5 + .48 * math.sin(q)) for q in np.arange(12) * PI / 6], mat='M_lamp'); m.EMP(f'LIGHT_blink_{0 if s > 0 else 1}', s * .34, y, .3)
    m.box(.0, 1.0, .28, .34, .62, .3, 'paint', c=(.7, .71, .7), bev=.02); m.lathe([(.12, 0), (.1, .12), (.04, .16), (0, .16)], 0, 2.98, 0, 10, 'paint', c=(.9, .88, .8))
    with m.part('BAR', (.2, 1.0, .28), dict(bar=1)):
        for i in range(12): m.tube([(.2 + i * .33, 1.0, .28), (.2 + (i + 1) * .33, 1.0, .28)], .026, 6, 'paint' if i % 2 else 'rubber', c=(.96, .78, .12) if i % 2 else (1, 1, 1), caps=i in (0, 11))
        m.box(-.25, 1.0, .28, .3, .16, .06, 'rubber')
    m.COLc(0, 1.4, 0, .3, 2.8, .3); m.COLc(0, .8, .28, .34, 1, .3)
@B('bridge_rail', 'street')
def bridge_rail(m): m.box(0, .14, 0, 4, .28, .34, 'concrete', skip='-y'); [m.box(x, .68, 0, .22, .8, .24, 'concrete', skip='-y') for x in (-1.89, 0)]; [m.box(0, y, 0, 4, .1, .1, 'paint', c=(.62, .74, .66)) for y in (.55, .8)]; m.box(0, 1.08, 0, 4, .1, .22, 'concrete'); m.COLc(0, .56, 0, 4, 1.13, .3)
@B('haystack', 'field')
def haystack(m): m.lathe([(.62, 0), (.74, .25), (.70, .8), (.52, 1.3), (.24, 1.62), (.1, 1.75), (.14, 1.95), (.02, 2.0)], n=14, band='straw'); m.lathe([(.76, 0), (.78, .03), (.75, .06)], 0, .5, 0, 14, 'straw', c=(.6, .5, .4)); r = m.rng; [m.tube([(.6 * math.cos(q), .1 + h, .6 * math.sin(q)), (.92 * math.cos(q), h - .02, .92 * math.sin(q))], [.03, .006], 3, 'straw', caps=False) for q, h in zip(r.uniform(0, 6.28, 26), r.uniform(0, 1.0, 26))]; m.COLc(0, .8, 0, 1.2, 1.6, 1.2)
@B('scarecrow_net', 'field')
def scarecrow_net(m):
    """防鳥テープ杭2m"""
    [m.tube([(x, 0, 0), (x, 1.35, 0)], .016, 5, 'whitewood', c=(.8, .95, .6)) for x in (-1, 1)]
    for y in (1.25, .95): P = [(-1 + i * .125, y - .06 * math.sin(PI * i / 16), 0) for i in range(17)]; [m.poly([V(P[i]) + V(0, -.012, .008 * (-1) ** i), V(P[i + 1]) + V(0, -.012, -.008 * (-1) ** i), V(P[i + 1]) + V(0, .012, .008 * (-1) ** i), V(P[i]) + V(0, .012, -.008 * (-1) ** i)][::k], 'galva', c=(.95, .3, .25) if i % 2 else (1.2, 1.2, 1.25)) for i in range(16) for k in (1, -1)]
@B('kairanban', 'item')
def kairanban(m): m.box(0, 0, 0, .23, .31, .012, 'paint', c=(.3, .5, .4), cells={'+z': 'kairanban'}); m.box(0, .135, .01, .08, .035, .014, 'galva')
@B('cane', 'weapon')
def cane(m):
    with m.at(0, .76, 0):
        m.tube([(0, -.72, 0), (0, .1, 0), (0, .16, .008), (0, .195, .045), (0, .19, .095), (0, .165, .115)], [.011, .013, .0135, .0135, .013, .012], 8, 'beam', c=(1.7, 1.4, 1.1)); m.tube([(0, -.76, 0), (0, -.715, 0)], .015, 8, 'rubber'); m.tube([(0, .02, 0), (0, .035, 0)], .0145, 8, 'galva', c=(1.1, .9, .5))
def umbrella2(m):
    with m.at(0, 0, 0, 0, PI):
        m.tube([(0, .115, .065), (0, .15, .065), (0, .175, .04), (0, .16, .01), (0, .12, 0), (0, 0, 0)], .011, 7, 'beam', c=(1.4, 1, .8)); prof = [(.022, -.02), (.034, -.08), (.036, -.22), (.028, -.45), (.012, -.62)]; g = m.gid(); prev = None; n = 14
        for r, y in prof[::-1]:
            rg = [((r * (1.12 if i % 2 else .82)) * math.sin(i * 2 * PI / n + y * 2.2), y, (r * (1.12 if i % 2 else .82)) * math.cos(i * 2 * PI / n + y * 2.2)) for i in range(n)]
            if prev: m.ring(prev, rg, 'paint', c=(.42, .10, .16), smooth=g)
            prev = rg
        m.tube([(0, -.74, 0), (0, -.6, 0)], .006, 6, 'galva'); m.lathe([(.037, 0), (.037, .02)], 0, -.2, 0, 10, 'paint', c=(.42, .1, .16))
BUILDERS['umbrella'] = (umbrella2, ('weapon',))
@B('daikon', 'weapon')
def daikon(m):
    with m.at(0, 0, 0, 0, PI):
        m.lathe([(0, 0), (.004, .02), (.018, .07), (.036, .16), (.046, .27), (.047, .36), (.040, .40), (.02, .415)], 0, -.33, 0, 12, 'paint', cs=[(.96, .96, .92)] * 5 + [(.86, .93, .72), (.55, .75, .35), (.5, .7, .3)]); r = m.rng
        for i in range(9):
            a = i * 2.4; l = r.uniform(.2, .32); d = V(math.cos(a), 0, math.sin(a)); s = V(-d[2], 0, d[0]); p = V(0, .075, 0); t = .55 + .3 * (i % 3); q = [p + d * .008, p + d * l * .35 + V(0, l * .8, 0), p + d * l * t + V(0, l * 1.15, 0)]; m.tube(q, .005, 3, 'paint', c=(.75, .88, .55), caps=False)
            for k in range(1, 3): w = .035 - .008 * k; a_, b_ = q[k - 1] * .4 + q[k] * .6, q[k] + (q[k] - q[k - 1]) * .25; mid = (a_ + b_) / 2; f = [a_, mid + s * w, b_, mid - s * w]; m.plain(f, 'M_plastic', (.22, .45, .12)); m.plain(f[::-1], 'M_plastic', (.24, .48, .14))
@B('kuwa', 'weapon')
def kuwa(m):
    with m.at(0, .45, 0): m.tube([(0, -.45, 0), (0, .85, 0)], .016, 8, 'whitewood', c=(.9, .78, .62)); m.tube([(0, .80, 0), (0, .9, 0)], .024, 8, 'rust'); m.poly([(-.06, .87, .02), (.06, .87, .02), (.07, .70, .34), (-.07, .70, .34)], 'rust', c=(.8, .8, .85)); m.poly([(.06, .858, .018), (-.06, .858, .018), (-.07, .688, .338), (.07, .688, .338)], 'rust', c=(.7, .7, .75)); m.poly([(-.07, .70, .34), (.07, .70, .34), (.075, .665, .40), (-.075, .665, .40)], 'galva'); m.poly([(.07, .69, .338), (-.07, .69, .338), (-.075, .663, .40), (.075, .663, .40)], 'galva')
@B('dentures', 'weapon')
def dentures(m):
    PK = (.86, .42, .42); IV = (.96, .94, .86)
    for y, s in ((0, 1), (.03, -1)):
        U = [(.027 * math.cos(q), y, .034 * math.sin(q)) for q in np.linspace(-.25, PI + .25, 11)]; m.tube(U, .0065, 6, mat='M_paint', c=PK, sq=1.4)
        for i in range(10): q = -.1 + (PI + .2) * (i + .5) / 10; m.box(.0275 * math.cos(q), y + s * .0095, .0345 * math.sin(q), .0088, .011, .0055, mat='M_paint', c=IV, ry=-q + PI / 2, bev=.0015)
@B('airgun', 'weapon')
def airgun(m): W = (1.25, .85, .6); m.extr([(-.30, -.115), (-.29, .015), (-.08, .012), (-.02, -.005), (.02, .0), (.32, -.002), (.34, -.03), (.1, -.045), (.03, -.045), (-.005, -.06), (-.035, -.11), (-.075, -.10), (-.06, -.045), (-.12, -.055)], -.019, .019, 'beam', c=W, axis='x', smooth=0); m.box(0, .02, .08, .032, .036, .34, 'rubber', bev=.008); m.tube([(0, .028, .2), (0, .028, .74)], .009, 8, 'galva', c=(.45, .45, .48)); m.tube([(0, .008, .2), (0, .008, .56)], .012, 8, 'galva', c=(.45, .45, .48)); m.tube([(0, .078, -.05), (0, .078, .0), (0, .078, .16), (0, .078, .21)], [.019, .014, .014, .021], 10, 'rubber'); [m.box(0, .052, z, .02, .03, .02, 'rubber') for z in (.02, .13)]; m.tube([(0, -.04, .045), (0, -.055, .02), (0, -.045, -.01)], .003, 4, 'rubber'); m.tube([(.02, .025, .0), (.045, .02, -.01)], .005, 5, 'galva'); m.EMP('MUZZLE', 0, .028, .75)
@B('shotgun', 'weapon')
def shotgun(m): W = (1.05, .66, .45); m.extr([(-.36, -.13), (-.35, -.0), (-.1, .012), (-.02, .005), (.03, -.005), (.03, -.035), (-.01, -.05), (-.045, -.1), (-.08, -.09), (-.075, -.045), (-.14, -.06)], -.021, .021, 'beam', c=W, axis='x'); m.box(0, .01, .05, .046, .058, .15, 'galva', c=(.6, .58, .55), bev=.01); [m.tube([(x, .022, .11), (x, .022, .74)], .0115, 8, 'galva', c=(.32, .33, .36), capc='black') for x in (-.0125, .0125)]; m.extr([(.12, .005), (.36, .008), (.38, -.015), (.3, -.035), (.12, -.035)], -.023, .023, 'beam', c=W, axis='x'); m.box(0, .036, .42, .006, .004, .6, 'rubber'); m.sphere(0, .04, .725, .004, 5, 3, band='galva', c=(1.2, 1, .5)); m.tube([(0, -.02, .07), (0, -.055, .045), (0, -.045, -.0)], .003, 4, 'rubber'); m.EMP('MUZZLE', 0, .022, .75)
@B('rocket', 'weapon')
def rocket(m): m.tube([(0, 0, -.55), (0, 0, .1)], .006, 5, 'whitewood', c=(.8, .7, .5)); m.tube([(.0, .022, -.12), (0, .022, .12)], .022, 10, cell='rocket_lab'); m.tube([(0, .022, .12), (0, .022, .19)], [.026, .002], 10, 'paint', c=(.95, .75, .15)); m.tube([(0, .022, -.12), (.01, .03, -.17), (0, .02, -.2)], .003, 3, 'straw'); m.EMP('MUZZLE', 0, .022, -.13, PI)
@B('geta', 'weapon')
def geta(m): m.box(0, .045, 0, .095, .016, .235, 'whitewood', c=(.9, .78, .62), bev=.006); [m.box(0, .02, z, .09, .04, .022, 'whitewood', c=(.85, .72, .56)) for z in (.045, -.06)]; [m.tube([(0, .055, .07), (s * .025, .085, .03), (s * .042, .055, -.035)], .008, 6, 'paint', c=(.75, .1, .12)) for s in (1, -1)]
@B('soup', 'weapon')
def soup(m): m.lathe([(0, .012), (.03, .012), (.034, 0), (.034, .012), (.052, .028), (.062, .055), (.064, .075), (.058, .073), (.055, .06)], n=16, mat='M_paint', cs=[(.05, .03, .03)] * 4 + [(.07, .03, .03)] * 3 + [(.5, .06, .04)] * 2); m.cellpoly([(.056 * math.cos(q), .064, -.056 * math.sin(q)) for q in np.arange(16) * PI / 8], 'soup', [(.5 + .49 * math.cos(q), .5 + .49 * math.sin(q)) for q in np.arange(16) * PI / 8])
def simple(id, f, col=None, *tags, **k):
    def g(m): f(m, **k); (m.COLc(0, col[1] / 2, 0, *col) if col else None)
    BUILDERS[id] = (g, tags)
simple('tv', tv, (.92, .56, .2), 'loot'); simple('zabuton', zabuton, None, 'interior'); simple('chabudai', chabudai, (.8, .33, .8), 'interior'); simple('tansu', tansu, (.95, 1.1, .42), 'interior'); simple('butsudan', butsudan, (.85, 1.66, .55), 'interior'); simple('vase', vase, (.3, .5, .3), 'loot'); simple('painting', painting, None, 'loot'); simple('goldbar', goldbar, (.25, .045, .09), 'loot'); simple('safe', safe, (.6, .7, .55), 'loot'); simple('tea_set', tea_set, (.44, .13, .44), 'loot'); simple('taiko', taiko, (.86, 1.05, .9), 'festival')
@B('kotatsu', 'interior')
def _(m): kotatsu(m); mikan(m, .1, .435, -.1); m.COLc(0, .21, 0, 1.3, .43, 1.3)
@B('chochin', 'festival')
def chochin(m): m.lathe([(.05, 0), (.13, .03), (.165, .10), (.175, .19), (.165, .28), (.13, .35), (.05, .38)], 0, -.42, 0, 14, 'paint', cell='chochin_a'); [m.lathe([(0, y - .0), (.06, y), (.06, y + .03), (0, y + .03)], 0, 0, 0, 10, 'rubber') for y in (-.44, -.05)]; m.tube([(0, -.02, 0), (0, .0, 0)], .008, 4, 'rubber'); m.EMP('LIGHT_glow', 0, -.23, 0)
# ---- 第2期の新ID(1周目の寸法確保。後で差し替え)
def _bx(id, w, h, d, band, c=None, y=0, tags=('harbor',)): 
    def f(m): m.box(0, y + h / 2, 0, w, h, d, band, c=c, bev=.04); m.COLc(0, y + h / 2, 0, w, h, d)
    BUILDERS[id] = (f, tags)
_bx('boat_small', 1.5, .7, 5.6, 'whitewood', y=-.2); _bx('tetrapod', 2.4, 2.2, 2.4, 'concrete'); _bx('buoy', .9, 2.4, .9, 'paint', (.9, .5, .1), y=-.6); _bx('net_pile', 2.2, .7, 1.8, 'paint', (.15, .35, .3)); _bx('fish_rack', 2.4, 1.5, 1.0, 'whitewood'); _bx('ice_box', 1.1, .75, .7, 'paint', (.3, .5, .75)); _bx('bollard', .5, .45, .4, 'rust'); _bx('lifebuoy', .8, 1.5, .25, 'paint', (.9, .3, .1)); _bx('driftwood', 2.6, .45, .7, 'whitewood'); _bx('seaweed_rack', 4, 1.6, 1.0, 'whitewood'); _bx('weir_block', 2.0, .9, 1.2, 'concrete')
@B('boat_fishing', 'harbor')
def boat_fishing(m):
    """漁船 全長9.5m。原点=喫水線"""
    m.box(0, .3, 0, 2.6, 1.7, 9.5, 'paint', bev=.2); m.box(0, 1.9, -1.2, 1.7, 1.9, 2.2, 'paint', bev=.08); m.tube([(0, 1.1, -3), (0, 4.0, -3)], .05); m.COLc(0, .3, 0, 2.6, 1.7, 9.2); m.COLc(0, 1.9, -1.2, 1.7, 1.9, 2.2)
@B('pier', 'harbor')
def pier(m):
    """桟橋4m(X方向)。原点=水面、床の上面 y=+1.0"""
    m.box(0, .93, 0, 4, .14, 2.2, 'whitewood'); [m.tube([(x, -3.5, z), (x, 1.0, z)], .11, 8, 'beam') for x in (-1.4, 1.4) for z in (-.9, .9)]; m.COLc(0, .9, 0, 4, .2, 2.2)
