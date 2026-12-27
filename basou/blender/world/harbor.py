"""漁港と岬の建物: banya(番屋) / fish_market(荷さばき所) / lighthouse(灯台)。大きさは tools/world/coastal.mjs の NEW_SIZE に合わせる"""
from bfurn import *
from bfurn import _j
from barch import _h
BUILDERS = {}
def B(id, *tags):
    def d(f): BUILDERS[id] = (f, tags); return f
    return d
def W_(x0, x1, y0, y1, kind='alu', **k): return dict(x0=x0, x1=x1, y0=y0, y1=y1, kind=kind, **k)
SEA = (.80, .81, .80)     # 潮風で銀灰に枯れた板
def battens(m, x0, x1, y0, y1, z, step=.303, c=(.74, .74, .72), skip=()):
    """押縁(縦桟)。skip=[(x0,x1,y0,y1)] は開口"""
    n = max(1, int(round((x1 - x0) / step)))
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n; seg = [(y0, y1)]
        for a, b, p, q in skip:
            if a - .03 < x < b + .03: seg = [s for u, v in seg for s in ((u, min(v, p)), (max(u, q), v)) if s[1] - s[0] > .05]
        for u, v in seg: m.bx(x - .02, x + .02, u, v, z, z + .018, 'beam', c=_j(m, c, .16), skip='-z-y+y')
def gable_tri(m, x, z0, z1, y, H, band, c):
    """妻の三角壁(±X向き)"""
    s = 1 if x > 0 else -1; q = [(x, y, s * z1), (x, y, s * z0), (x, y + H, 0)]; [m.poly(q, band, c=c, off=(.4, 0))]
@B('banya', 'harbor')
def banya(m):
    W, D, h = 8.2, 4.7, 3.35; x0, x1 = -W / 2, W / 2; z0, z1 = -3.0, 1.7; f = .22; GR = (.92, .90, .86); RS = hexc('#9a7a62'); m.gutc = (.62, .62, .58); m.clean = 0; m.eavec = (.78, .76, .72); r = m.rng; m.solidbody = True
    foundation(m, x0, x1, z0, z1, f, 'concrete', (.86, .84, .80)); floor(m, x0 - .35, x1 + .35, z1, 3.45, .10, 'concrete', (.80, .78, .73), .9); m.bx(x0 - .35, x1 + .35, -.2, .10, z1, 3.45, 'concrete', c=(.7, .68, .64), skip='+y-y-z'); m.COL(x0 - .35, x1 + .35, -.3, .10, z1, 3.45)
    a0, a1 = -1.55, 1.75      # 開け放した大戸の口(奥は作業場)
    k = dict(ext='tateita', tint=SEA, th=.10)
    wall(m, (x0, z1), (x1, z1), f, h, opens=[W_(.55, 2.05, 1.0, 1.95, 'wood', grid=(1, 2), back='win_curtain2', c=(.85, .84, .80), rm=1), W_(a0 - x0, a1 - x0, f, 2.50, 'none', solid=False), W_(6.35, 7.65, 1.05, 1.95, 'wood', grid=(1, 1), back='win_shoji', c=(.85, .84, .80))], **k)
    wall(m, (x1, z1), (x1, z0), f, h, opens=[W_(1.5, 2.9, 1.1, 1.95, 'wood', grid=(1, 1), back='win_lace', c=(.85, .84, .80))], **k); wall(m, (x1, z0), (x0, z0), f, h, opens=[W_(1.2, 2.6, 1.2, 2.0, 'wood', grid=(1, 1), back='win_dark', c=(.85, .84, .80)), W_(5.6, 6.45, f, 2.1, 'steel', c=(.60, .66, .66))], **k); wall(m, (x0, z0), (x0, z1), f, h, opens=[W_(1.7, 3.1, 1.1, 1.95, 'wood', grid=(1, 1), back='win_curtain', c=(.85, .84, .80))], **k)
    battens(m, x0, x1, f, h, z1, skip=[(x0 + .5, x0 + 2.1, .94, 2.02), (a0 - .05, a1 + .05, f, 2.55), (x0 + 6.3, x0 + 7.7, .99, 2.02)])
    with m.at(0, 0, z0, PI): battens(m, x0, x1, f, h, 0, skip=[(-x1 + 1.15 + 0, -x1 + 2.65, 1.14, 2.07), (-x1 + 5.55, -x1 + 6.5, f, 2.15)])
    for sg, x in ((1, x1), (-1, x0)):
        with m.at(x, 0, 0, sg * PI / 2): battens(m, -z1 if sg > 0 else z0, -z0 if sg > 0 else z1, f, h, 0, skip=[(-z1 + 1.45, -z1 + 2.95, 1.04, 2.02)] if sg > 0 else [(z0 + 1.65, z0 + 3.15, 1.04, 2.02)])
    corners(m, x0, x1, z0, z1, f, h, .12, c=(.72, .70, .66)); dodai(m, x0, x1, z0, z1, f, .10, (.66, .64, .60))
    # 腰まわりのトタン継ぎ当て(向き・色・錆がばらばら)
    TN = [hexc('#7f9298'), hexc('#a77a58'), hexc('#8d9a8a'), hexc('#6f86a0')]
    for (p, q, y, c) in ((x0 + .02, x0 + .50, 1.35, 0), (x0 + 2.12, a0 - .05, 1.15, 1), (a1 + .05, a1 + .85, 1.28, 2), (a1 + .75, x1 - 1.72, 1.10, 3)): m.bx(p, q, f - .04, y, z1 + .016, z1 + .030, 'tin', c=dirt(m, TN[c], 0, 3), skip='-z'); [m.sphere(xx, yy, z1 + .034, .009, 5, 3, band='galva') for xx in (p + .05, q - .05) for yy in (f + .15, y - .08)]
    with m.at(x1, 0, 0, PI / 2): [m.bx(p, q, f - .04, y, .016, .030, 'tin', c=dirt(m, TN[c], 0, 3), skip='-z') for p, q, y, c in ((-1.72, -.72, 1.30, 1), (-.80, .22, 1.02, 0), (1.5, 2.4, 1.42, 2), (2.3, 3.0, 1.2, 1))]
    # 屋根(錆びた波トタン)と重しの石・タイヤ
    yr = gable_roof(m, 0, (z0 + z1) / 2, W, D, h, .46, .42, .36, 'tin', RS, 'tateita', SEA, rafters=.6, gutter=False, oni=False, th=.09); zc = (z0 + z1) / 2
    for sg in (1, -1):
        for i in range(4): x = x0 + .9 + i * 2.1 + r.uniform(-.3, .3); t = .35 if i % 2 else .62; yy = h + .13 + (D / 2) * .46 * (1 - t); m.sphere(x, yy + .06, zc + sg * D / 2 * t, .12, 8, 5, sc=(1.2, .7, 1), band='granite', c=(.80, .80, .78))
    for q in (-1.35, 1.35): m.bx(x0 - .30, x1 + .30, 0, .04, -.045, .045, 'whitewood', c=(.7, .68, .64)) if False else None
    m.tube([(x1 - 1.1, 2.75, z0 - .02), (x1 - 1.1, 2.80, z0 - .30), (x1 - 1.1, 5.25, z0 - .30)], .060, 10, 'galva', c=(.55, .50, .46)); m.lathe([(.12, 0), (.02, .11)], x1 - 1.1, 5.30, z0 - .30, 10, 'galva', c=(.5, .44, .4)); [m.box(x1 - 1.1, y, z0 - .16, .04, .03, .30, 'galva', c=(.5, .46, .42)) for y in (3.0, 3.5)]
    # 庇(作業場の屋根)
    P0, P1 = x0 - .15, x1 + .15; shed_roof(m, P0, P1, z1, 3.55, 2.98, 2.42, 'tin', hexc('#8c9490'), .06, side=.10); xs = [P0 + .15, -1.75, 1.95, P1 - .15]; posts(m, xs, 3.35, .10, 2.40, .11, c=(.76, .74, .70), col=True, base=True); m.bx(P0, P1, 2.34, 2.46, 3.29, 3.41, 'beam', c=(.72, .70, .66), bev=.01); [m.bx(x - .04, x + .04, 2.38, 2.48, z1, 3.4, 'beam', c=(.70, .68, .64), skip='+y') for x in xs]
    [m.box(x + s * .22, 2.18, 3.35, .06, .50, .05, 'beam', c=(.7, .68, .64), rz=s * -.8) for x in xs[1:3] for s in (1, -1)]
    # 作業場の中(見えるだけ。入口で止まる)
    Zb = z1 - 3.0; m.poly([(a0 - .9, f, z1), (a1 + .9, f, z1), (a1 + .9, f, Zb), (a0 - .9, f, Zb)], 'concrete', c=(.62, .58, .52)); m.poly([(a0 - .9, f, Zb), (a1 + .9, f, Zb), (a1 + .9, 2.7, Zb), (a0 - .9, 2.7, Zb)], 'tateita', c=(.62, .56, .48)); m.poly([(a0 - .9, f, z1 - .1), (a0 - .9, f, Zb), (a0 - .9, 2.7, Zb), (a0 - .9, 2.7, z1 - .1)], 'tateita', c=(.58, .52, .45)); m.poly([(a1 + .9, f, Zb), (a1 + .9, f, z1 - .1), (a1 + .9, 2.7, z1 - .1), (a1 + .9, 2.7, Zb)], 'tateita', c=(.58, .52, .45)); m.poly([(a0 - .9, 2.7, Zb), (a1 + .9, 2.7, Zb), (a1 + .9, 2.7, z1 - .1), (a0 - .9, 2.7, z1 - .1)], 'beam', u=(0, 0, 1), c=(.45, .40, .34)); [m.poly([(p, f, z1 - .1), (q, f, z1 - .1), (q, 2.7, z1 - .1), (p, 2.7, z1 - .1)][::-1], 'tateita', c=(.45, .42, .38)) for p, q in ((a0 - .9, a0), (a1, a1 + .9))]
    m.COL(x0, a0, 0, h, z0, z1); m.COL(a1, x1, 0, h, z0, z1); m.COL(a0, a1, 0, h, z0, z1 - .35)
    with m.part('INT_banya', (0, 0, 0)):
        with m.at(-.95, f, Zb + .55): drumstove(m, 0, 0, 0); m.tube([(0, .78, -.08), (0, 1.9, -.08), (.0, 2.02, -.2), (0, 2.05, -.5)], .055, 9, 'galva', c=(.42, .38, .35)); m.lathe([(.09, 0), (.11, .01), (.12, .08), (.09, .14), (.05, .155), (.012, .17), (0, .19)], .05, .80, .06, 14, mat='M_metal', c=(.74, .56, .26))
        wb(m, .35, 2.3, f, f + .40, Zb + .02, Zb + .95, (.72, .62, .52), 'whitewood'); m.poly([(.38, f + .404, Zb + .93), (2.28, f + .404, Zb + .93), (2.28, f + .404, Zb + .04), (.38, f + .404, Zb + .04)], 'tatami', c=(.95, .86, .66))
        with m.at(.95, f + .405, Zb + .45, .3): zabuton(m, 'fab_navy')
        m.box(1.65, f + .50, Zb + .42, .55, .19, .40, 'whitewood', c=(.72, .52, .38), bev=.006); [bottle(m, 1.5 + i * .11, f + .595, Zb + .36, .04, .32, 3, (.16, .30, .16)) for i in range(2)]; yunomi(m, 1.80, f + .595, Zb + .50); dish(m, 1.62, f + .595, Zb + .50, .07, .02)
        m.bx(-2.35, .2, 1.72, 1.745, Zb, Zb + .32, 'whitewood', c=(.7, .6, .5)); m.bx(-2.35, .2, 2.15, 2.175, Zb, Zb + .32, 'whitewood', c=(.7, .6, .5)); [coil(m, -2.05 + i * .52, 1.75, Zb + .17, .15, 4, [(.80, .72, .52), (.25, .42, .58), (.75, .40, .2)][i % 3], .013) for i in range(4)]; [uki(m, -2.1 + i * .30, 2.29, Zb + .17, .11, [(.85, .30, .05), (.92, .72, .12), (.14, .35, .60)][i % 3], False) for i in range(7)]
        netheap(m, -1.65, f, z1 - 1.0, 1.0, .8, .55, (.14, .34, .34), 2); torobako(m, 1.95, f, z1 - .55, (.10, .28, .55), .1); torobako(m, 1.96, f + .17, z1 - .56, (.78, .60, .12), .04); torobako(m, 1.94, f + .34, z1 - .55, (.10, .28, .55), .12)
        for i, (x, c, cell) in enumerate(((-.35, (.95, .55, .10), 'cloth_lace'), (.05, (.20, .32, .55), 'cloth_lace'))): hanger(m, x, 1.66, Zb + .10, .0, (cell, c))
        m.cellq((1.05, 1.35, Zb + .012), (1.42, 1.35, Zb + .012), (1.42, 1.88, Zb + .012), (1.05, 1.88, Zb + .012), 'calendar'); m.box(1.95, 1.75, Zb + .03, .32, .32, .05, 'beam', cells={'+z': 'clock'}); m.cellq((1.60, 1.95, Zb + .012), (2.4, 1.95, Zb + .012), (2.4, 2.35, Zb + .012), (1.6, 2.35, Zb + .012), 'sg_nofish') if False else None
        m.tube([(.1, 2.68, z1 - 1.4), (.1, 2.25, z1 - 1.4)], .005, 4, mat='M_plastic', c=(.1, .1, .1), caps=False); m.sphere(.1, 2.20, z1 - 1.4, .05, 10, 7, mat='M_plastic', c=(1, .94, .74)); m.lathe([(.03, .09), (.18, .0), (.17, .0), (.03, .08)], .1, 2.19, z1 - 1.4, 16, mat='M_paint', c=(.30, .42, .38))
    # 大戸(吊り戸)を両脇へ引いた状態
    m.bx(a0 - 1.75, a1 + 1.75, 2.52, 2.62, z1 + .04, z1 + .12, 'galva', c=(.55, .48, .42))
    for s, xa, xb in ((-1, a0 - 1.55, a0 + .12), (1, a1 - .10, a1 + 1.55)):
        m.bx(xa, xb, f + .02, 2.50, z1 + .055, z1 + .085, 'tateita', c=(.90, .88, .84)); [m.bx(xa, xb, y - .05, y + .05, z1 + .085, z1 + .105, 'beam', c=(.70, .68, .64), skip='-z') for y in (f + .12, 1.35, 2.38)]; L = math.hypot(xb - xa, 1.1); m.box((xa + xb) / 2, .85, z1 + .094, L * .94, .08, .016, 'beam', c=(.68, .66, .62), rz=s * math.atan2(1.05, xb - xa)); [m.box(xx, 2.55, z1 + .10, .05, .16, .03, 'galva', c=(.5, .44, .4)) for xx in (xa + .25, xb - .25)]
    # 看板・道具
    sign(m, 'sg_banya', .1, 2.82, z1 + .06, 2.5, .50, d=.05, frame=(.5, .46, .42)); m.box(-.2, 2.35, 3.44, .001, .001, .001) if False else None
    netdrape(m, P0 + .35, -2.0, .75, 2.05, 3.22, (.15, .37, .36), 12, 6, .16, 1); m.tube([(P0 + .1, 2.08, 3.22), (-1.7, 2.08, 3.22)], .035, 8, 'whitewood', c=(1, .93, .7))
    for i in range(3):       # 蛸壺の段
        for j in range(6 - i): tsubo(m, 2.55 + (j + i * .5) * .235, .10 + i * .195, z1 + .30, .108, .24, True, r.uniform(-.1, .1)) if i else tsubo(m, 2.55 + j * .235, .10, z1 + .30, .108, .24, True, r.uniform(-.1, .1))
    m.COLc(3.15, .4, z1 + .32, 1.5, .7, .4); [uki(m, x1 + .28, .90 + i * .30, .9 - (i % 2) * .22, .14, [(.86, .30, .05), (.92, .74, .14), (.14, .36, .62)][i % 3]) for i in range(4)]; m.tube([(x1 + .05, 2.25, .8), (x1 + .28, 2.10, .85), (x1 + .28, .8, .82)], .012, 5, 'straw', c=(.8, .74, .55))
    for i, x in enumerate((-3.9, -3.55)): m.tube([(x, .10, z1 + .20 + i * .06), (x + .2, 2.75, z1 + .06)], .018, 6, 'whitewood', c=(1.05, .96, .72)); m.tube([(x + .2, 2.75, z1 + .06), (x + .22, 2.86, z1 + .10), (x + .17, 2.90, z1 + .14), (x + .13, 2.82, z1 + .13)], .010, 5, 'galva', c=(.5, .46, .42))
    # 作業台(網の繕い)と椅子がわりの箱、ドラム缶
    wb(m, -.9, .95, .80, .85, 2.45, 3.05, (.82, .78, .70), 'wplank'); [m.box(x, .45, z, .07, .70, .07, 'beam', c=(.74, .70, .64)) for x in (-.8, .85) for z in (2.52, 2.98)]; netheap(m, -.15, .85, 2.75, .95, .46, .16, (.15, .36, .36), 5); m.box(.70, .90, 2.70, .10, .10, .16, mat='M_plastic', c=(.95, .60, .14), bev=.01); coil(m, .62, .85, 2.90, .09, 3, (.86, .82, .68), .007); m.COLc(.02, .45, 2.75, 1.85, .8, .6)
    styro(m, -3.55, .10, 2.35, .06); styro(m, -3.54, .33, 2.36, -.04); styro(m, -2.92, .10, 2.30, .1, False); torobako(m, -3.55, .10, 2.86, (.14, .42, .30), .02) ; fishbox(m, -3.55, .27, 2.86, (.10, .28, .55), .05, 6); m.COLc(-3.4, .35, 2.55, 1.3, .6, .95); pot(m, x1 + .35, 1.45, .16, .22, (.5, .5, .48), y=.0); m.lathe([(.28, 0), (.285, .02), (.28, .28), (.29, .30), (.28, .32), (.28, .58), (.29, .60), (.28, .62), (.28, .86), (.285, .88), (.26, .88), (.26, .86), (0, .86)], x0 - .42, 0, .6, 18, mat='M_paint', c=(.16, .30, .44)); m.COLc(x0 - .42, .45, .6, .55, .9, .55); boots(m, a1 + .30, .10, z1 + .22, .2, (.90, .90, .86)); boots(m, a1 + .62, .10, z1 + .24, -.15)
    hose(m, [(x0 + 2.4, .75, z1 + .06), (x0 + 2.4, .60, z1 + .14), (x0 + 2.42, .14, z1 + .22), (x0 + 2.2, .115, z1 + .6), (x0 + 1.7, .115, z1 + .75), (x0 + 1.5, .115, z1 + 1.15), (x0 + 1.9, .115, z1 + 1.35)]); m.tube([(x0 + 2.4, .75, z1 + .02), (x0 + 2.4, .75, z1 + .10), (x0 + 2.4, .70, z1 + .12)], .016, 6, 'galva', c=(.9, .7, .35)); meter(m, x0 + 2.28, 1.85, z1 + .02); lpg(m, x1 - 2.6, z0 - .30, PI)
    # 大漁旗ふうの幟と軒先の干物
    m.tube([(P1 + .05, .1, 3.45), (P1 + .05, 3.9, 3.45)], .022, 7, 'whitewood', c=(1, .95, .75)); m.tube([(P1 + .05, 3.75, 3.45), (P1 + .60, 3.75, 3.45)], .012, 5, 'whitewood'); g = m.gid(); nn = 6
    for i in range(nn): ya, yb = 3.72 - 2.1 * i / nn, 3.72 - 2.1 * (i + 1) / nn; zf = lambda t: 3.45 + .06 * math.sin(t * 7); [m.cellq(*(q if s > 0 else (q[1], q[0], q[3], q[2])), 'sg_kawari', sub=(0, 1 - (i + 1) / nn, 1, 1 - i / nn), smooth=g + (s > 0)) for s in (1, -1) for q in [((P1 + .08, yb, zf((i + 1) / nn)), (P1 + .60, yb, zf((i + 1) / nn) + .03), (P1 + .60, ya, zf(i / nn) + .03), (P1 + .08, ya, zf(i / nn)))]]
    m.tube([(1.98, 2.12, 3.52), (P1 - .15, 2.12, 3.52)], .008, 5, 'straw', c=(.8, .74, .55)); 
    for i in range(7):      # 開いた干物
        x = 2.25 + i * .27 + m.rng.uniform(-.02, .02); c = _j(m, (.66, .50, .32), .14); pf = [(.0, 2.085), (.035, 2.06), (.066, 2.02), (.088, 1.965), (.092, 1.90), (.078, 1.84), (.050, 1.785), (.018, 1.745)]; dk = tuple(v * .50 for v in c); bn = (.80, .70, .54); zf = lambda a: 3.525 + .012 * abs(a) / .09
        for sg in (1, -1):
            for (a, ya), (b, yb) in zip(pf[:-1], pf[1:]):
                P_ = lambda k, w, yy: (x + sg * k * w, yy, zf(k * w)); g1 = [P_(0, a, ya), P_(.62, a, ya), P_(.62, b, yb), P_(0, b, yb)]; g2 = [P_(.62, a, ya), P_(1, a, ya), P_(1, b, yb), P_(.62, b, yb)]; o1 = [bn, c, c, bn]; o2 = [c, dk, dk, c]
                for g_, o_ in ((g1, o1), (g2, o2)): m.plain(g_[::-1] if sg > 0 else g_, 'M_paint', o_[::-1] if sg > 0 else o_); m.plain(g_ if sg > 0 else g_[::-1], 'M_paint', (.30, .32, .33)); t = [(x, 1.75, 3.525), (x + .05, 1.68, 3.525), (x, 1.70, 3.525), (x - .05, 1.68, 3.525)]; m.plain(t, 'M_paint', tuple(v * .5 for v in c)); m.plain(t[::-1], 'M_paint', tuple(v * .5 for v in c))
    if m.lod is not None:
        with m.lod1(): m.bx(P0, P1, .1, .12, z1, 3.45, 'concrete', skip='-y-z'); m.plain([(a0, f, z1 - .06), (a1, f, z1 - .06), (a1, 2.5, z1 - .06), (a0, 2.5, z1 - .06)], 'M_plastic', (.07, .06, .055)); [m.bx(xa, xb, f, 2.5, z1 + .05, z1 + .08, 'tateita', c=(.85, .83, .79), skip='-z') for xa, xb in ((a0 - 1.55, a0), (a1, a1 + 1.55))]; m.box(x0 - .42, .44, .6, .5, .88, .5, mat='M_paint', c=(.16, .30, .44)); m.box(-2.0 - .8, 1.4, 3.22, 1.7, 1.3, .12, 'straw', c=(.15, .33, .32))
    m.EMP('LIGHT_front', .1, 2.2, 2.6); m.EMP('SPAWN_work', .0, .10, 3.9, PI)
@B('fish_market', 'harbor')
def fish_market(m):
    W, D, h = 17.0, 9.0, 4.15; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; P = .36; ST = hexc('#8fb0ac'); ZN = (.86, .88, .87); r = m.rng; f = .12; m.solidbody = False; m.gutc = (.70, .72, .70); m.aodist = 2.0
    # 床: 濡れた洗い出しコンクリ、排水溝
    wet = lambda p: .62 + .38 * min(1, abs(vn(p[0] * .5, 3, p[2] * .5) - .35) * 3.2); zg = 2.2
    floor(m, x0 - .4, x1 + .4, z0 - .4, zg - .13, f, 'concrete', (.80, .80, .78), 1.0, wet); floor(m, x0 - .4, x1 + .4, zg + .13, z1 + .4, f, 'concrete', (.80, .80, .78), 1.0, wet); m.poly([(x0 - .4, f - .10, zg + .13), (x1 + .4, f - .10, zg + .13), (x1 + .4, f - .10, zg - .13), (x0 - .4, f - .10, zg - .13)], 'concrete', c=(.28, .28, .27)); n = 44
    for i in range(n): x = lerp(x0 - .38, x1 + .38, (i + .5) / n); m.bx(x - .13, x + .13, f - .018, f - .002, zg - .12, zg + .12, 'galva', c=(.42, .42, .41), skip='-y-x+x-z+z') if i % 2 == 0 or LITE else [m.bx(x - .13 + j * .052, x - .13 + j * .052 + .022, f - .02, f - .003, zg - .12, zg + .12, 'galva', c=(.55, .54, .52), skip='-y-z+z') for j in range(5)]
    m.bx(x0 - .4, x1 + .4, -.5, f, z0 - .4, z1 + .4, 'concrete', c=(.72, .71, .68), skip='+y-y'); m.COL(x0 - .4, x1 + .4, -.6, f, z0 - .4, z1 + .4)
    # 鉄骨: H形の柱・梁・筋交い(塗装の剥げと錆は根元ほど濃い)
    def rust(c): 
        def g(p): t = max(0, 1 - (p[1] - f) / .9) * (.4 + .8 * vn(p[0] * 5, p[1] * 7, p[2] * 5)); t = min(.85, t + max(0, vn(p[0] * 3, p[1] * 3, p[2] * 3) - .62) * 1.6); return tuple(V(c) * (1 - t) + V(.42, .24, .15) * t)
        return g
    SC = rust(ST)
    def hbeam(L, H=.20, W2=.12, t=.012):      # +X方向、原点=中央下端
        k = 1 if LITE else max(1, int(L / 1.6))
        for i in range(k): a, b = -L / 2 + L * i / k, -L / 2 + L * (i + 1) / k; [m.bx(a, b, y0, y1, -W2 / 2, W2 / 2, 'paint', c=SC, skip='-x+x') for y0, y1 in ((0, t), (H - t, H))]; m.bx(a, b, t, H - t, -.005, .005, 'paint', c=SC, skip='-x+x-y+y')
    PX = [x0 + .25 + (W - .5) * i / 4 for i in range(5)]; zc = z1 - .30; ye = h
    for x in PX:
        for s in (1, -1):
            m.box(x, f + .11, s * zc, .42, .22, .42, 'concrete', c=(.84, .83, .80), bev=.03, skip='-y'); m.box(x, f + .228, s * zc, .30, .016, .30, 'galva', c=(.5, .42, .36))
            with m.at(x, f + .235, s * zc, PI / 2, 0, PI / 2): hbeam(ye - f - .235, .20, .14) if False else None
            for a, b, c_, d in ((-.07, .07, -.10, -.088), (-.07, .07, .088, .10), (-.005, .005, -.088, .088)):
                k = 1 if LITE else 4
                for i in range(k): ya, yb = f + .235 + (ye - f - .235) * i / k, f + .235 + (ye - f - .235) * (i + 1) / k; m.bx(x + a, x + b, ya, yb, s * zc + c_, s * zc + d, 'paint', c=SC, skip='-y+y')
            m.COL(x - .16, x + .16, 0, ye, s * zc - .16, s * zc + .16)
        # 合掌梁と陸梁
        for s in (1, -1):
            L = zc * math.hypot(1, P)
            with m.at(x, ye - .02 + zc * P / 2, s * zc / 2, PI / 2, 0, s * math.atan(P)): hbeam(L + .1, .18, .11)
        with m.at(x, ye - .10, 0, PI / 2): hbeam(2 * zc - .15, .16, .10)
        [m.tube([(x, ye + .02, z), (x, ye - .02 + (zc - abs(z)) * P + .02, z)], .022, 6, 'paint', c=ST) for z in (-2.2, 0, 2.2)]; [m.tube([(x, ye + .02, s * 2.2), (x, ye + zc * P - .02, 0)], .018, 6, 'paint', c=ST) for s in (1, -1)]; [m.box(x, ye - .20, s * (zc - .22), .012, .34, .34, 'paint', c=ST, rx=PI / 4) for s in (1, -1)]
    for s in (1, -1):
        for i in range(4):
            with m.at((PX[i] + PX[i + 1]) / 2, ye - .12, s * zc): hbeam(PX[1] - PX[0] - .02, .16, .10)
    for s in (1, -1):
        for a, b in ((0, 1), (3, 4)):
            if s < 0: [m.tube([(PX[p], f + .5, -zc), (PX[q], ye - .2, -zc)], .012, 5, 'galva', c=(.6, .55, .5)) for p, q in ((a, b), (b, a))]
    # 母屋と屋根。灰色の波板に、飴色に焼けた明かり取り
    R_ = D / 2 + .50; cs = 1 / math.hypot(1, P); L = R_ / cs; y_e = ye + .17 - (R_ - zc) * P; hw = W / 2 + .5
    for s in (1, -1):
        for j in range(6): z = .25 + j * .88; m.bx(x0 - .1, x1 + .1, y_e + (R_ - z) * P - .10, y_e + (R_ - z) * P - .02, s * z - .03, s * z + .03, 'galva', c=(.66, .60, .54), skip='-x+x')
        slope(m, (0, y_e + .03, s * R_), (s, 0, 0), (0, P, -s), L, pw((0, -hw), (L, -hw)), pw((0, hw), (L, hw)), 'tin', ZN, .3, rafters=0, gutter=True, th=.02, soffit=False, lod=True); q = [(-hw, y_e + .012, s * R_), (hw, y_e + .012, s * R_), (hw, y_e + .012 + R_ * P, 0), (-hw, y_e + .012 + R_ * P, 0)]; m.poly(q if s < 0 else q[::-1], 'tin', u=(1, 0, 0), c=(.62, .63, .62))
        for x in (-6.3, -2.1, 2.1, 6.3):        # 明かり取り(上から薄く、下からは光る)
            a, b = x - .33, x + .33; z_, zt = R_ - .9, 1.1; q = [(a, y_e + .075 + (R_ - z_) * P, s * z_), (b, y_e + .075 + (R_ - z_) * P, s * z_), (b, y_e + .075 + (R_ - zt) * P, s * zt), (a, y_e + .075 + (R_ - zt) * P, s * zt)]; m.poly(q if s > 0 else q[::-1], 'tin', u=(1, 0, 0), c=(1.35, 1.22, .86)); q = [(p[0], p[1] - .07, p[2]) for p in q]; m.plain(q if s < 0 else q[::-1], 'M_plastic', (1.0, .93, .70))
    yr = y_e + .03 + R_ * P
    for lod in (0, 1):
        with (m.lod1() if lod else m.at()): q = [(.24, -.24 * P + .05), (.05, .06), (-.05, .06), (-.24, -.24 * P + .05)]; [m.poly([(-hw - .03, yr + b0, a0_), (hw + .03, yr + b0, a0_), (hw + .03, yr + b1, a1_), (-hw - .03, yr + b1, a1_)], 'metal', c=(.80, .82, .80)) for (a0_, b0), (a1_, b1) in zip(q[:-1], q[1:])]
    for sx in (1, -1):       # 妻は上半分だけ波板でふさぐ
        q = [(sx * (x1 - .02), ye - .15, sx * (zc + .1)), (sx * (x1 - .02), ye - .15, -sx * (zc + .1)), (sx * (x1 - .02), yr - .12, 0)]
        for lod in (0, 1):
            with (m.lod1() if lod else m.at()): m.poly(q, 'tin', u=(0, 0, -sx), c=dirt(m, (.78, .82, .82), 0, 7)); m.poly([(p[0] - sx * .02, p[1], p[2]) for p in q][::-1], 'tin', c=(.55, .57, .57))
        for s in (1, -1): q2 = [(sx * hw, y_e - .06, s * R_), (sx * hw, yr - .09, 0), (sx * hw, yr + .03, 0), (sx * hw, y_e + .05, s * R_)]; m.poly(q2 if sx * s < 0 else q2[::-1], 'metal', c=(.66, .70, .70))
    # 北の壁: ブロック腰壁+波板
    zb = -z1 + .12; bk = [(x0 + .1, x1 - .1)]
    wall(m, (x1 - .1, zb - .12), (x0 + .1, zb - .12), f, ye - .1, 'tin', inn='tin', itint=(.62, .66, .66), th=.10, tint=hexc('#8fa6a8'), koshi=(1.25, 'cblock'), kcolor=(.92, .92, .90), opens=[W_(2.4, 5.4, 1.9, 3.0, 'alu', n=4, back=None, c=SILVER, brk=False), W_(8.6, 9.8, f, 2.2, 'steel', c=(.62, .70, .70)), W_(12.0, 14.4, 1.9, 3.0, 'alu', n=4, back='win_dark', c=SILVER, brk=False)])
    # 事務所の小屋(西端)
    ox0, ox1, oz0, oz1 = x0 + .5, x0 + 4.1, -z1 + .15, -.55; ok = dict(ext='siding', tint=(.92, .93, .90), th=.09); wall(m, (ox0, oz1), (ox1, oz1), f, 2.75, opens=[W_(.45, 1.35, f, 2.2, 'steel', c=(.62, .74, .78)), W_(1.75, 3.25, 1.05, 2.1, 'alu', c=SILVER, back='win_lace', brk=False, rm=2)], **ok); wall(m, (ox1, oz1), (ox1, oz0), f, 2.75, opens=[W_(.7, 2.4, 1.05, 2.1, 'alu', c=SILVER, back='win_curtain', brk=False)], **ok); m.bx(ox0 - .05, ox1 + .08, 2.75, 2.85, oz0, oz1 + .08, 'galva', c=(.72, .74, .72)); m.poly([(ox0, f, oz0), (ox0, f, oz1), (ox0, 2.8, oz1), (ox0, 2.8, oz0)], 'siding', c=(.92, .93, .90)); m.COL(ox0, ox1, 0, 2.85, oz0, oz1); [m.box(x, 2.93, z, .5, .16, .4, mat='M_plastic', c=_j(m, (.80, .62, .42)), ry=a) for x, z, a in ((ox0 + .8, -2.0, .1), (ox0 + 1.5, -2.6, -.2))]; ac_unit(m, ox1 + .22, -3.1, PI / 2, f, False)
    m.cellq((ox0 + 1.72, 2.22, oz1 + .012), (ox0 + 3.28, 2.22, oz1 + .012), (ox0 + 3.28, 2.52, oz1 + .012), (ox0 + 1.72, 2.52, oz1 + .012), 'sg_ja_note') if 'sg_ja_note' in DL else None
    # 正面看板と注意札
    [m.box(x_, y_e + .02 + dy_, R_ + .0, .05, .05, .34, 'galva', c=(.6, .6, .58)) for x_ in (-2.6, 0, 2.6) for dy_ in (.10, .62)]; sign(m, 'sg_fish', 0, y_e + .36, R_ + .16, 6.4, .92, d=.06, frame=(.8, .82, .82)); sign(m, 'sg_nofish', PX[4], 1.75, zc + .12, .60, .40, d=.02); sign(m, 'sg_nofish', PX[1], 1.75, zc + .12, .60, .40, d=.02)
    # 競りの台(ステンレス)と魚
    def table(x, z, L=2.4, w=.95, y=.78):
        m.box(x, y + f, z, L, .035, w, 'galva', c=(1.15, 1.17, 1.18), bev=.006); [m.box(x, y + f + .035, z + s * (w / 2 - .008), L, .05, .014, 'galva', c=(1.1, 1.1, 1.1)) for s in (1, -1)]; [m.tube([(x + a * (L / 2 - .1), f, z + b * (w / 2 - .1)), (x + a * (L / 2 - .1), y + f, z + b * (w / 2 - .1))], .02, 6, 'galva') for a in (1, -1) for b in (1, -1)]; [m.tube([(x - L / 2 + .1, f + .2, z + b * (w / 2 - .1)), (x + L / 2 - .1, f + .2, z + b * (w / 2 - .1))], .014, 5, 'galva') for b in (1, -1)]; m.COLc(x, f + y / 2, z, L, y, w)
    BL, YL, GN, OR = (.08, .25, .52), (.82, .64, .10), (.10, .40, .28), (.85, .34, .06)
    with m.part('INT_market', (0, 0, 0)):
        for x in (-1.6, 1.5): table(x, .55)
        for x, n_, fc, L_ in ((-2.45, 7, (.36, .46, .55), .34), (-1.75, 8, (.62, .34, .26), .28), (-1.05, 6, (.42, .50, .56), .38)): fishbox(m, x, f + .80, .52, [BL, YL, BL][n_ % 3], r.uniform(-.06, .06), n_, fc, L_)
        for i in range(9): fish1(m, .75 + i * .18, f + .80, .55 + r.uniform(-.06, .06), .62 if i < 3 else .46, PI / 2 + r.uniform(-.08, .08), _j(m, (.30, .38, .46) if i < 3 else (.66, .30, .24), .1))
        for x, z, n_, c in ((3.6, .1, 5, BL), (4.3, .1, 6, BL), (3.6, -.36, 4, YL), (4.3, -.38, 5, GN), (5.0, .08, 3, BL), (-.6, -3.2, 6, YL), (.1, -3.22, 7, YL), (.8, -3.2, 5, BL)):
            for k in range(n_): torobako(m, x + r.uniform(-.012, .012), f + .02 + k * .155, z + r.uniform(-.012, .012), _j(m, c, .06), r.uniform(-.03, .03), k == n_ - 1)
        for i, (x, z) in enumerate(((5.05, -.40), (2.55, -3.25), (3.2, -3.22))): [styro(m, x + r.uniform(-.02, .02), f + k * .226, z, r.uniform(-.05, .05)) for k in range(3 + i)]
        fishbox(m, 4.98, f + .02 + 3 * .155, .08, BL, .02, 7, (.38, .47, .55), .33)
        # 活魚水槽2基(FRP)と曝気の管
        for x in (6.55,):
            w_, d_, h_ = 2.6, 1.3, .92; TC = (.12, .38, .56); z = -1.5
            for q0, q1, q2, q3 in ((x - w_ / 2, x + w_ / 2, z + d_ / 2 - .05, z + d_ / 2), (x - w_ / 2, x + w_ / 2, z - d_ / 2, z - d_ / 2 + .05), (x - w_ / 2, x - w_ / 2 + .05, z - d_ / 2 + .05, z + d_ / 2 - .05), (x + w_ / 2 - .05, x + w_ / 2, z - d_ / 2 + .05, z + d_ / 2 - .05)): m.bx(q0, q1, f + .12, f + h_, q2, q3, mat='M_paint', c=TC)
            m.bx(x - w_ / 2 - .03, x + w_ / 2 + .03, f + h_ - .04, f + h_ + .01, z + d_ / 2 - .06, z + d_ / 2 + .03, mat='M_paint', c=(.16, .46, .64), bev=.01); m.bx(x - w_ / 2 - .03, x + w_ / 2 + .03, f + h_ - .04, f + h_ + .01, z - d_ / 2 - .03, z - d_ / 2 + .06, mat='M_paint', c=(.16, .46, .64), bev=.01); m.plain([(x - w_ / 2 + .05, f + .14, z + d_ / 2 - .05), (x + w_ / 2 - .05, f + .14, z + d_ / 2 - .05), (x + w_ / 2 - .05, f + .14, z - d_ / 2 + .05), (x - w_ / 2 + .05, f + .14, z - d_ / 2 + .05)], 'M_paint', (.10, .30, .42)); [m.box(x + a, f + .06, z, .10, .12, d_ - .1, 'whitewood', c=(.6, .56, .5)) for a in (-1.0, 0, 1.0)]; [m.bx(x - w_ / 2 + .4 + i * .6, x - w_ / 2 + .46 + i * .6, f + .14, f + h_ - .05, z + d_ / 2, z + d_ / 2 + .03, mat='M_paint', c=TC, skip='-z') for i in range(4)]
            m.plain([(x - w_ / 2 + .05, f + h_ - .16, z + d_ / 2 - .05), (x + w_ / 2 - .05, f + h_ - .16, z + d_ / 2 - .05), (x + w_ / 2 - .05, f + h_ - .16, z - d_ / 2 + .05), (x - w_ / 2 + .05, f + h_ - .16, z - d_ / 2 + .05)], 'M_glass', (.55, .85, .9)); [fish1(m, x - .9 + i * .33, f + .42, z + .25 * math.sin(i * 2.1), .40, i * 1.1, (.22, .30, .36)) for i in range(6)]; m.tube([(x - 1.0, f + .3, z - .5), (x - 1.0, f + 1.5, z - .55), (x - 1.0, 3.4, z - .9), (x - 1.0, 3.6, -zc)], .022, 7, mat='M_plastic', c=(.62, .64, .62)); m.COLc(x, f + .46, z, w_, .92, d_)
        # 氷の山とスコップ、台秤、パレット、ホース
        g = m.gid(); nx, ny = 16, 10; H = lambda u, v: max(0, 1 - (abs(u) ** 2.4 + abs(v) ** 2.4)) ** .75 * .50 * (.72 + .50 * vn(u * 2.2 + 3, 1.5, v * 1.6)) + .05 * _h(round(u * 40), round(v * 40)) * (abs(u) < .97) * (abs(v) < .97); Q = lambda a, b: (3.15 + (2 * a / nx - 1) * .93, f + .20 + H(2 * a / nx - 1, 2 * b / ny - 1), 3.25 + (2 * b / ny - 1) * .48); K_ = lambda a, b: (lambda t: (.70 * t, .78 * t, .83 * t))(.84 + .30 * _h(a, b, 4))
        wb(m, 2.2, 4.1, f, f + .38, 2.75, 3.75, (.70, .74, .72), 'paint', skip='+y')
        for i in range(nx):
            for j in range(ny): ab = ((i, j + 1), (i + 1, j + 1), (i + 1, j), (i, j)); m.plain([Q(*q) for q in ab], 'M_paint', [K_(*q) for q in ab], g)
        with m.at(3.6, f + .55, 3.35, .8, -.7, .3): tool(m, 0, 0, 0, 'suki')
        m.COLc(3.15, f + .35, 3.25, 1.95, .7, 1.05); pallet(m, -3.35, f, -3.1, .05, 4); m.COLc(-3.35, f + .28, -3.1, 1.1, .54, 1.1)
        m.box(-3.9, f + .06, 1.9, .62, .12, .78, mat='M_paint', c=(.40, .50, .46), bev=.012); m.box(-3.9, f + .125, 1.9, .56, .012, .70, 'galva'); m.tube([(-3.9, f + .1, 1.58), (-3.9, f + 1.08, 1.56)], .028, 8, mat='M_paint', c=(.40, .50, .46)); m.lathe([(.17, -.05), (.18, -.04), (.18, .04), (.165, .05), (0, .05)], -3.9, f + 1.22, 1.58, 20, mat='M_paint', c=(.40, .50, .46), axis='z'); q = [(-3.9 + .155 * math.cos(a), f + 1.22 + .155 * math.sin(a), 1.634) for a in np.arange(20) * PI / 10]; m.cellpoly(q, 'clock', [(.5 + .46 * math.cos(a), .5 + .46 * math.sin(a)) for a in np.arange(20) * PI / 10]); m.COLc(-3.9, f + .5, 1.85, .62, 1.0, .8)
        hose(m, [(-5.2, 1.0, zb + .25), (-5.2, .4, zb + .4), (-5.0, f + .02, zb + .8), (-4.2, f + .015, -2.3), (-3.6, f + .015, -1.2), (-4.4, f + .015, -.2), (-3.2, f + .015, .4), (-2.8, f + .015, 1.6), (-1.6, f + .015, 1.9), (-.6, f + .015, 1.5)], (.14, .42, .30), .013) if False else hose(m, [(1.9, 1.0, zb + .10), (1.9, .5, zb + .25), (1.8, f + .02, zb + .7), (1.2, f + .015, -2.1), (.0, f + .015, -1.6), (-1.2, f + .015, -1.9), (-2.0, f + .015, -1.0), (-1.1, f + .015, -.5), (.1, f + .015, -.7)], (.14, .42, .30), .013); m.tube([(1.9, .55, zb + .02), (1.9, 1.02, zb + .02), (1.9, 1.02, zb + .10), (1.9, .98, zb + .13)], .013, 6, 'galva', c=(.9, .75, .45))
        [bucket(m, x, z, c, f) for x, z, c in ((-2.9, -1.0, (.10, .30, .58)), (2.75, .0, (.80, .62, .10)), (-.2, 2.9, (.10, .30, .58)))]; m.tube([(7.6, f, 2.6), (7.75, f + 1.35, 2.95)], .013, 6, 'whitewood', c=(.95, .9, .7)); m.box(7.6, f + .02, 2.58, .34, .05, .07, 'whitewood', c=(.6, .55, .45))
        # 黒板(今日の相場)・時計・浮き・ロープ
        m.box(3.4, 1.95, zb + .04, 1.9, 1.05, .03, 'beam', c=(.8, .7, .6)); m.cellq((2.5, 1.47, zb + .057), (4.3, 1.47, zb + .057), (4.3, 2.43, zb + .057), (2.5, 2.43, zb + .057), 'kokuban' if 'kokuban' in DL else 'sg_table'); m.box(3.4, 1.42, zb + .08, 1.8, .03, .08, 'whitewood', c=(.8, .7, .6)); m.lathe([(.24, 0), (.24, .05), (.215, .055), (.21, .04)], .2, 3.0, zb + .02, 20, mat='M_paint', c=(.85, .86, .84), axis='z'); q = [(.2 + .212 * math.cos(a), 3.0 + .212 * math.sin(a), zb + .062) for a in np.arange(20) * PI / 10]; m.cellpoly(q, 'clock', [(.5 + .46 * math.cos(a), .5 + .46 * math.sin(a)) for a in np.arange(20) * PI / 10])
        [uki(m, 5.6 + i * .34, 3.05 + (i % 2) * .14, zb + .22, .15, [OR, YL, (.12, .34, .60)][i % 3]) for i in range(6)]; m.tube([(5.4, 3.32, zb + .2), (7.7, 3.32, zb + .2)], .014, 5, 'straw', c=(.8, .75, .6)); coil(m, 7.4, f, 1.2, .26, 6, (.78, .72, .56), .018); coil(m, 7.35, f, .4, .24, 5, (.22, .42, .58), .016)
        for x in (-4.1, 0, 4.1): [fluoro(m, x, ye - .55, z, 1.4) for z in (-1.6, 1.4)]
    for x, z, w_, d_, hh in ((4.0, -.13, 1.4, 1.0, .95), (5.05, -.13, .65, 1.0, .7), (.1, -3.2, 2.1, .45, 1.1), (2.9, -3.24, 1.3, .42, 1.0)): m.COLc(x, f + hh / 2, z, w_, hh, d_)
    for x in (x0 + .3, x1 - .3): downspout(m, x, R_ + .06, y_e - .06, zc + .14)
    if m.lod is not None:
        with m.lod1():
            m.bx(x0 - .4, x1 + .4, -.4, f, z0 - .4, z1 + .4, 'concrete', c=(.68, .68, .66), skip='-y')
            for x in PX: [m.bx(x - .07, x + .07, f, ye, s * zc - .1, s * zc + .1, 'paint', c=ST, skip='-y+y') for s in (1, -1)]; m.bx(x - .05, x + .05, ye - .1, ye + .06, -zc, zc, 'paint', c=ST, skip='-z+z')
            for s in (1, -1): m.bx(x0, x1, ye - .12, ye + .04, s * zc - .05, s * zc + .05, 'paint', c=ST); q = [(-hw, y_e, s * R_), (hw, y_e, s * R_), (hw, y_e + R_ * P, 0), (-hw, y_e + R_ * P, 0)]; m.poly(q if s < 0 else q[::-1], 'tin', u=(1, 0, 0), c=(.46, .47, .47))
            m.box(ox0 + 1.8, 1.4, (oz0 + oz1) / 2, 3.6, 2.7, oz1 - oz0, 'siding', c=(.86, .87, .84), skip='-y'); m.cellq((ox0 + 1.75, 1.1, oz1 + .01), (ox0 + 3.25, 1.1, oz1 + .01), (ox0 + 3.25, 2.1, oz1 + .01), (ox0 + 1.75, 2.1, oz1 + .01), 'win_far', mat='M_window')
            for x, z, w_, d_, hh, c in ((4.0, -.13, 1.4, .9, .9, BL), (-1.6, .55, 2.4, .95, .95, (.55, .60, .64)), (1.5, .55, 2.4, .95, .85, (.55, .58, .60)), (.1, -3.2, 2.1, .4, 1.0, YL), (6.55, -1.5, 2.6, 1.3, .92, (.12, .38, .56)), (3.15, 3.25, 1.8, .95, .6, (.80, .86, .90))): m.box(x, f + hh / 2, z, w_, hh, d_, mat='M_paint', c=c, skip='-y')
    m.EMP('LIGHT_a', -4.1, 3.4, .4); m.EMP('LIGHT_b', 4.1, 3.4, .4); m.EMP('SPAWN_auction', 0, f, 1.6, 0); m.EMP('SPAWN_clerk', 0, f, -.6, 0)
@B('lighthouse', 'harbor')
def lighthouse(m):
    """白い小さな灯台(高さ15.5m)。八角の基壇・先細りの塔・回廊・ガラスの灯室・円蓋"""
    m.solidbody = True; WH = (1.06, 1.05, 1.00); n = 32; r = m.rng; YG = 11.3
    def paint(p):       # 潮焼けと継ぎ目の汚れ、金具からの錆だれ、裾の苔
        a = math.atan2(p[0], p[2]); y = p[1]; q = vn(a * 5 + 9, y * .35, 2.2); s = vn(a * 16, y * .16 + 5, 7.7); c = V(WH) * (.86 + .12 * q + .06 * s); j = abs(((y - .6) / 1.25) % 1 - .02); c = c * (1 - .10 * max(0, 1 - j / .05)); g = max(0, 1 - (y - .55) / 2.2) * (.35 + .75 * vn(a * 4, y * 1.2, 3)); c = c * (1 - .55 * g) + c * V(.62, .70, .52) * .55 * g; k = 0
        for aa, yy, w in ((.0, YG - .3, .10), (.8, YG - .3, .13), (1.57, YG - .3, .09), (2.4, YG - .3, .12), (3.14, YG - .3, .16), (-.8, YG - .3, .12), (-1.57, YG - .3, .10), (-2.4, YG - .3, .12), (.0, 7.35, .20), (.0, 4.35, .20), (PI - .16, 9.0, .06), (PI + .16 - 2 * PI, 6.0, .06)): d = abs((a - aa + PI) % (2 * PI) - PI); k = max(k, max(0, 1 - d / w) * (max(0, 1 - (yy - y) / 3.4) if y < yy else 0))
        k *= .30 + .55 * s; return tuple(c * (1 - k) + V(.62, .38, .22) * k)
    # 基壇: 八角の2段と踏み段
    oc = lambda R, y, a0=PI / 8: [(R * math.sin(a0 + i * PI / 4), y, R * math.cos(a0 + i * PI / 4)) for i in range(8)]; cc = lambda p: tuple(V(.92, .91, .87) * (.78 + .34 * vn(p[0] * 1.3, p[1] * 2, p[2] * 1.3)))
    for R0, R1, y0, y1 in ((2.60, 2.58, -.4, .30), (2.20, 2.18, .30, .62)):
        A, B_ = oc(R0, y0), oc(R1, y1 - .03); C_ = oc(R1 - .03, y1)
        for i in range(8): j = (i + 1) % 8; m.poly([A[i], A[j], B_[j], B_[i]], 'concrete', c=cc, off=(i * 1.7, 0)); m.poly([B_[i], B_[j], C_[j], C_[i]], 'concrete', c=cc, off=(i * 1.7, .3)); m.poly([C_[i], C_[j], (0, y1, 0)], 'concrete', u=(1, 0, 0), c=cc, off=(0, 0))
    m.bx(-.75, .75, -.2, .16, 2.35, 3.0, 'concrete', c=cc, bev=.02, skip='-y'); m.bx(-.65, .65, .30, .46, 2.0, 2.42, 'concrete', c=cc, bev=.02, skip='-y')
    # 塔
    yj = [.62, .95, 1.30] + [1.85 + 1.25 * i for i in range(7)] + [10.4, YG - .35, YG]; R_ = lambda y: 1.98 if y < .7 else 1.72 if y < 1.0 else 1.62 - (y - 1.3) * (1.62 - 1.12) / (YG - .35 - 1.3) if y < YG - .2 else 1.30
    pr = [(1.98, .62), (1.95, .84), (1.72, 1.0)] + [(R_(y), y) for y in np.arange(1.3, 10.9, 1.25 / 2)] + [(R_(YG - .36), YG - .36), (1.22, YG - .22), (1.36, YG)]; revolve(m, pr, n, 'plaster', paint)
    for y in np.arange(1.85, 10.4, 1.25): q = R_(y) + .004; m.tube([(q * math.sin(a), y, q * math.cos(a)) for a in np.arange(n) * 2 * PI / n], .009, 4, 'plaster', c=(.72, .70, .66), closed=True)
    # 回廊: 持ち送り、床、手すり
    for i in range(12):
        a = i * PI / 6; 
        with m.at(0, 0, 0, a): m.poly([(.06, YG - .02, 1.22), (.06, YG - .62, 1.12), (.06, YG - .02, 1.80)][::-1], 'plaster', c=WH); m.poly([(-.06, YG - .02, 1.22), (-.06, YG - .62, 1.12), (-.06, YG - .02, 1.80)], 'plaster', c=WH); m.poly([(-.06, YG - .62, 1.12), (.06, YG - .62, 1.12), (.06, YG - .02, 1.80), (-.06, YG - .02, 1.80)], 'plaster', c=(.92, .90, .86))
    revolve(m, [(1.18, YG), (1.86, YG), (1.92, YG + .04), (1.92, YG + .15), (1.88, YG + .19), (.9, YG + .20)], n, 'plaster', lambda p: tuple(V(WH) * (.80 + .20 * vn(p[0] * 2, p[1] * 3, p[2] * 2))))
    RR = 1.80; yy = YG + .19
    for i in range(16): a = i * PI / 8; x, z = RR * math.sin(a), RR * math.cos(a); m.tube([(x, yy, z), (x, yy + 1.08, z)], .020, 6, 'paint', c=(1, 1, .97)); m.lathe([(.05, 0), (.05, .015), (.022, .03)], x, yy, z, 7, 'galva', c=(.62, .50, .40))
    for h, q in ((1.08, .026), (.74, .015), (.40, .015)): m.tube([(RR * math.sin(a), yy + h, RR * math.cos(a)) for a in np.arange(n) * 2 * PI / n], q, 6, 'paint', c=(1, 1, .97), closed=True)
    # 灯室
    yl = yy; revolve(m, [(.98, yl), (.98, yl + .82), (1.04, yl + .84), (1.04, yl + .92), (.92, yl + .94)], 24, 'metal', lambda p: tuple(V(WH) * (.84 + .16 * vn(p[0] * 4, p[1] * 3, p[2] * 4)))); y0, y1 = yl + .94, yl + 2.25; N = 10
    for i in range(N):
        a, b = 2 * PI * i / N, 2 * PI * (i + 1) / N; P = lambda t, y, R=.90: (R * math.sin(t), y, R * math.cos(t)); q = [P(a, y0), P(b, y0), P(b, y1), P(a, y1)]; m.plain(q, 'M_glass', (.88, .97, 1)); m.tube([P(a, y0, .91), P(a, y1, .91)], .022, 6, 'paint', c=(.98, .98, .95)); [m.tube([P(a, y, .905), P(b, y, .905)], .014, 5, 'paint', c=(.98, .98, .95)) for y in (y0 + .02, (y0 + y1) / 2, y1 - .02)]
    m.lathe([(.0, 0), (.80, 0)][::-1], 0, y0 - .01, 0, 16, 'metal', c=(.6, .6, .58)); m.lathe([(.18, 0), (.20, .03), (.13, .08), (.13, .34), (.24, .38), (.26, .42)], 0, y0, 0, 14, mat='M_metal', c=(.62, .46, .20))
    for i in range(9): t = i / 8; q = .20 + .10 * math.sin(PI * t); m.lathe([(q, 0), (q + .028, .030), (q, .060)], 0, y0 + .42 + i * .066, 0, 18, mat='M_glass', c=(.92, 1, .97))      # 多段レンズ
    m.lathe([(.02, 0), (.09, .06), (.11, .22), (.07, .40), (0, .46)], 0, y0 + .48, 0, 12, mat='M_window', c=(1.3, 1.25, 1.0)) if False else None; g = m.gid(); [m.cellq((.10 * math.sin(a), y0 + .48, .10 * math.cos(a)), (.10 * math.sin(b), y0 + .48, .10 * math.cos(b)), (.10 * math.sin(b), y0 + .94, .10 * math.cos(b)), (.10 * math.sin(a), y0 + .94, .10 * math.cos(a)), 'white', mat='M_window', smooth=g) for a, b in [(i * PI / 4, (i + 1) * PI / 4) for i in range(8)]]; [m.tube([(.24 * math.sin(a), y0 + .40, .24 * math.cos(a)), (.24 * math.sin(a), y0 + 1.05, .24 * math.cos(a))], .010, 5, mat='M_metal', c=(.62, .46, .20)) for a in np.arange(4) * PI / 2 + .4]; m.lathe([(.26, 0), (.24, .03), (.10, .10), (.04, .22), (0, .24)], 0, y0 + 1.02, 0, 14, mat='M_metal', c=(.62, .46, .20))
    dm = lambda p: tuple(V(.62, .78, .70) * (.74 + .40 * vn(p[0] * 3, p[1] * 2, p[2] * 3))); revolve(m, [(.88, y1 - .02), (1.06, y1), (1.08, y1 + .06), (1.00, y1 + .10), (.92, y1 + .28), (.74, y1 + .52), (.48, y1 + .70), (.20, y1 + .79), (.13, y1 + .82), (.13, y1 + .96), (.20, y1 + .98), (.23, y1 + 1.07), (.18, y1 + 1.17), (.06, y1 + 1.23)], 24, 'metal', dm); [m.tube([(q * math.sin(a), y1 + h, q * math.cos(a)) for q, h in ((1.02, .11), (.935, .29), (.75, .535), (.49, .715), (.20, .805))], .012, 4, 'metal', c=(.52, .66, .60), caps=False) for a in np.arange(12) * PI / 6]; m.tube([(0, y1 + 1.2, 0), (0, 15.5, 0)], .012, 5, 'galva'); m.poly([(.5, y1 + .02, 0), (0, y1 + .02, .5), (-.5, y1 + .02, 0), (0, y1 + .02, -.5)][::-1], 'metal', c=(.6, .62, .6))
    # 入口: 張り出した庇付きの鉄扉と銘板
    zf = 1.78; m.bx(-.62, .62, .62, 2.72, 1.2, zf, 'plaster', c=lambda p: tuple(v * .97 for v in paint(p)), bev=.02, skip='-z-y'); m.bx(-.72, .72, 2.72, 2.84, 1.2, zf + .16, 'plaster', c=(.98, .97, .92), bev=.02); m.cellq((-.40, .66, zf + .006), (.40, .66, zf + .006), (.40, 2.42, zf + .006), (-.40, 2.42, zf + .006), 'door_steel', c=(.70, .86, .92)); [m.bx(p, q, .62, 2.48, zf, zf + .03, 'galva', c=(.75, .72, .66), skip='-z') for p, q in ((-.46, -.40), (.40, .46))]; m.bx(-.48, .48, 2.48, 2.54, zf, zf + .04, 'galva', c=(.75, .72, .66), skip='-z'); m.tube([(.30, 1.5, zf), (.30, 1.5, zf + .05), (.22, 1.5, zf + .05)], .012, 6, 'galva'); m.box(0, 2.60, zf + .012, .78, .17, .02, 'galva', c=(.5, .48, .42)); m.cellq((-.37, 2.525, zf + .024), (.37, 2.525, zf + .024), (.37, 2.675, zf + .024), (-.37, 2.675, zf + .024), 'sg_light'); m.box(.80, 1.75, 1.42, .22, .34, .12, 'paint', c=(.80, .82, .80), bev=.01, ry=.5); m.lathe([(.05, 0), (.07, .02), (.07, .12), (.03, .16)], 0, 2.90, zf + .08, 10, mat='M_glass', c=(1, .96, .8))
    # 小窓(正面2・裏1)
    for a, y in ((0, 4.6), (0, 7.6), (1.9, 6.1)):
        with m.at(0, 0, 0, a): z = R_(y) - .02; w, hh = .26, .46; m.plain([(-w, y - hh, z + .012), (w, y - hh, z + .012), (w, y + hh, z + .012), (-w, y + hh, z + .012)], 'M_plastic', (.06, .07, .08)); [m.bx(p, q, u, v, z, z + .09, 'plaster', c=(.98, .97, .92), bev=.012, skip='-z') for p, q, u, v in ((-w - .08, -w, y - hh, y + hh), (w, w + .08, y - hh, y + hh), (-w - .10, w + .10, y + hh, y + hh + .09), (-w - .12, w + .12, y - hh - .10, y - hh))]; [m.bx(p, q, u, v, z + .015, z + .035, 'paint', c=(.92, .92, .88), skip='-z') for p, q, u, v in ((-.018, .018, y - hh, y + hh), (-w, w, y - .015, y + .015), (-w, -w + .03, y - hh, y + hh), (w - .03, w, y - hh, y + hh))]; pane(m, -w, w, y - hh, y + hh, z + .02)
    # 裏の点検はしごと背かご
    with m.at(0, 0, 0, PI):
        zz = lambda y: R_(max(1.3, min(y, YG - .4))) + .20; ys = np.arange(1.0, YG + 1.0, .30); 
        for s in (1, -1): m.tube([(s * .20, y, zz(y)) for y in np.linspace(.9, YG + 1.15, 9)], .018, 6, 'galva', c=(.72, .66, .58))
        for y in ys: m.tube([(-.20, y, zz(y)), (.20, y, zz(y))], .011, 5, 'galva', c=(.70, .62, .54), caps=False)
        for y in np.arange(1.4, YG - .3, 1.5): [m.box(s * .20, y, zz(y) - .10, .03, .03, .20, 'galva', c=(.55, .42, .34)) for s in (1, -1)]
        for y in np.arange(3.0, YG + .8, .95): m.tube([(.36 * math.sin(a), y, zz(y) + .02 + .34 * (1 - math.cos(a)) * .95) for a in np.linspace(-2.2, 2.2, 9)][::-1] if False else [(.34 * math.sin(a) if abs(a) < 2.0 else .20 * np.sign(a), y, zz(y) + .32 + .32 * math.cos(a)) for a in np.linspace(-2.6, 2.6, 9)], .012, 5, 'galva', c=(.72, .66, .58), caps=False)
        for a in (-1.1, 0, 1.1): m.tube([(.34 * math.sin(a), y, zz(y) + .32 + .32 * math.cos(a)) for y in np.linspace(3.0, YG + .6, 8)], .010, 4, 'galva', c=(.72, .66, .58), caps=False)
    m.box(1.55, .62 + .45, -1.25, .62, .90, .42, 'paint', c=(.72, .76, .74), bev=.015, ry=2.2); m.tube([(1.35, 1.1, -1.05), (1.18, 1.2, -.95), (1.02, YG, -.80)], .022, 6, 'galva', c=(.8, .78, .74))
    if m.lod is not None:
        with m.lod1():
            for R0, R1, y0_, y1_ in ((2.58, 2.58, 0, .30), (2.2, 2.2, .30, .62)):
                A, B_ = oc(R0, y0_), oc(R1, y1_); [m.poly([A[i], A[(i + 1) % 8], B_[(i + 1) % 8], B_[i]], 'concrete', c=(.72, .71, .68)) for i in range(8)]; m.poly(B_, 'concrete', c=(.76, .75, .72))
            revolve(m, [(1.95, .62), (1.62, 1.1), (1.42, 5.8), (1.14, YG - .3), (1.85, YG), (1.9, YG + .18), (.98, YG + .2), (.98, y0)], 12, 'plaster', paint); revolve(m, [(.90, y0), (.90, y1)], 10, 'metal', (.34, .42, .44)); revolve(m, [(1.06, y1), (.92, y1 + .28), (.48, y1 + .70), (.14, y1 + .9), (.2, y1 + 1.05), (0, y1 + 1.2)], 12, 'metal', dm); m.tube([(RR * math.sin(a), yy + 1.08, RR * math.cos(a)) for a in np.arange(12) * PI / 6], .03, 3, 'paint', c=(1, 1, .97), closed=True); [m.tube([(RR * math.sin(a), yy, RR * math.cos(a)), (RR * math.sin(a), yy + 1.08, RR * math.cos(a))], .025, 3, 'paint', c=(1, 1, .97), caps=False) for a in np.arange(12) * PI / 6]; m.bx(-.62, .62, .62, 2.78, 1.2, zf, 'plaster', c=(.95, .94, .9), skip='-z-y'); m.cellq((-.42, .64, zf + .02), (.42, .64, zf + .02), (.42, 2.42, zf + .02), (-.42, 2.42, zf + .02), 'door_steel', c=(.70, .86, .92)); [m.plain([(-.26, y - .46, R_(y) + .03), (.26, y - .46, R_(y) + .03), (.26, y + .46, R_(y) + .03), (-.26, y + .46, R_(y) + .03)], 'M_plastic', (.10, .11, .12)) for y in (4.6, 7.6)]
    for a in (0, PI / 4): m.COLc(0, .1, 0, 4.8, 1.04, 2.0, a); m.COLc(0, .1, 0, 2.0, 1.04, 4.8, a)
    m.COLc(0, 5.8, 0, 2.9, 11.0, 2.9); m.COLc(0, 5.8, 0, 2.9, 11.0, 2.9, PI / 4); m.COLc(0, YG + .1, 0, 3.7, .3, 3.7); m.COLc(0, y0 + .5, 0, 1.6, 2.6, 1.6); m.COLc(0, 0, 2.65, 1.5, .32, .7)
    m.EMP('LIGHT_beacon', 0, y0 + .75, 0); m.EMP('LIGHT_front', 0, 2.9, zf + .4)
