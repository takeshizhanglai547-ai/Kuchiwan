"""主人公の家 house_ume: 築80年の古民家。土間・かまど・台所・居間・仏間・縁側。当たり判定と既存ノード名は第1期のまま"""
from houses import *
from bfurn import *
from bfurn import _j
from barch import _h
BUILDERS = {}
def W_(x0, x1, y0, y1, kind='alu', **k): return dict(x0=x0, x1=x1, y0=y0, y1=y1, kind=kind, **k)
def house_ume(m):
    X0, X1, Z0, Z1 = -7.28, 7.28, -4.55, 4.55; F = .38; H = 3.05; xd = 2.73; zb = -.95; zi = 3.5; hd = 2.42; m.aodist = 1.7; m.aomin = .30; m.kstep = .305; R = m.rng; TM = (.86, .78, .70); PL = (.96, .91, .80)
    kz = (6.75, -.2)      # かまどの位置。周りの壁は煤ける
    def soot(p):
        d = math.hypot(p[0] - kz[0], p[2] - kz[1]); k = max(0, 1 - d / 3.4) * min(1, max(0, (p[1] - .3) / 1.6)); up = max(0, (p[1] - 2.3) / 2.6) * .5; return tuple(V(.95, .92, .85) * (1 - min(.72, k * .62 + up)))
    kw = dict(koshi=(1.2, 'yakisugi'), inn='juraku', itint=soot, tint=PL); kr = dict(kw, itint=(.97, .94, .88)); foundation(m, X0, X1, Z0, Z1, .3, 'granite', (.92, .90, .86))
    # ---- 外壁
    wall(m, (xd, Z1), (X1, Z1), .0, H, opens=[W_(.55, 2.75, .06, hd, 'none'), W_(3.25, 4.15, 1.15, 2.15, 'wood', n=2, back=None, grid=(1, 2))], **kw)
    wall(m, (X0, Z1), (xd, Z1), hd, H, inn='juraku', itint=(.92, .90, .84), tint=PL); wall(m, (X1, Z1), (X1, Z0), 0, H, opens=[W_(1.6, 3.2, 1.1, 2.2, 'wood', back=None, grid=(1, 2)), W_(5.7, 7.7, 1.15, 2.15, 'wood', back=None, grid=(2, 1))], **kw)
    wall(m, (X1, Z0), (X0, Z0), 0, H, opens=[W_(1.3, 2.5, .06, 2.2, 'none'), W_(6.2, 8.0, 1.1, 2.2, back='win_dark', dp=.12), W_(10.4, 12.2, 1.1, 2.2, back='win_shoji')], **kw); wall(m, (X0, Z0), (X0, Z1), 0, H, opens=[W_(4.6, 6.4, 1.0, 2.2, 'wood', back=None, grid=(1, 2))], **kr)
    shinkabe(m, xd, X1, Z1, .3, H, [.06, .45, 2.85, 4.48], 1, .13, rails=(H - .1,)); shinkabe(m, X0, X1, Z0, .3, H, [.06, 2.2, 4.4, 6.5, 8.5, 10.7, 14.5], -1, .13, rails=(H - .1,))
    for sg, x in ((1, X1), (-1, X0)):      # 妻側の柱と胴差
        with m.at(x, 0, 0, sg * PI / 2): shinkabe(m, Z0, Z1, 0, .3, H, [.06, 2.3, 4.55, 6.8, 9.04], 1, .13, rails=(H - .1,))
    dodai(m, X0, X1, Z0, Z1, .3, .11); posts(m, [X0 + .065, -4.6, -.95, xd - .06], Z1 - .05, .0, H, .13, c=TM, col=True, base=True)
    m.bx(X0, xd, hd - .02, hd + .16, Z1 - .13, Z1 + .03, 'beam', c=TM, bev=.01); inubashiri(m, X0, X1, Z0, Z1, .55, (.92, .88, .82), .05)
    # ---- 床: 畳(居間・仏間)、縁側の板、土間のたたき
    tatami_room(m, X0 + .06, -2.73, zb + .02, zi - .04, F, (1, .96, .84)); tatami_room(m, -2.73, xd - .06, zb + .02, zi - .04, F, (1, .97, .86)); m.bx(-2.79, -2.67, F - .01, F + .006, zb, zi, 'whitewood', c=(.72, .60, .48), skip='-y'); m.bx(X0, xd, F - .01, F + .010, zi - .06, zi + .06, 'whitewood', c=(.72, .60, .48), skip='-y')
    m.plain([(X0, F - .05, Z1), (xd, F - .05, Z1), (xd, F - .05, zi), (X0, F - .05, zi)], 'M_plastic', (.04, .035, .03)); nb = 7
    for i in range(nb):     # 縁板(日と足で磨かれ、軒側ほど灰色)
        z0 = zi + .05 + (Z1 + .03 - zi - .05) * i / nb; z1 = zi + .05 + (Z1 + .03 - zi - .05) * (i + 1) / nb - .005; t = i / (nb - 1); c = V(1.0, .84, .70) * (1 - t) + V(.86, .82, .76) * t
        for a, b in (((X0, -3.9), (-3.897, xd)) if i % 2 else ((X0, -1.4), (-1.397, xd))): m.bx(a, b, F - .05, F - .018 + R.uniform(-.0015, .0015), z0, z1, 'wplank', c=tuple(c * R.uniform(.86, 1.08)), bev=.004, skip='-y')
    m.bx(X0, xd, F - .17, F - .05, Z1 - .04, Z1 + .02, 'beam', c=TM, bev=.006); m.bx(X0, xd, 0, F - .1, Z1 - .5, Z1 - .45, 'mortar', c=(.34, .30, .25)); [m.bx(x - .04, x + .04, 0, F - .1, Z1 - .34, Z1 - .26, 'beam', c=(.6, .55, .5)) for x in np.arange(X0 + .7, xd, 1.4)]
    wear = lambda p: 1 + .16 * max(0, 1 - abs(p[0] - 4.3) / 1.0) - .45 * max(0, 1 - math.hypot(p[0] - kz[0] + .3, p[2] - kz[1]) / 1.3) - .22 * max(0, 1 - math.hypot(p[0] - 5.2, p[2] + 3.6) / 1.2); floor(m, xd, X1, Z0, Z1, .06, 'plaster', (.66, .56, .45), .65, wear, off=(1.7, .3))
    m.bx(xd - .13, xd + .03, .0, F + .004, zb, Z1, 'beam', c=(1.0, .84, .70), skip='-x-y', bev=.012); m.bx(xd + .03, xd + .5, .17, .22, .6, 2.6, 'wplank', c=(1.1, .92, .76), bev=.008); [m.bx(xd + a, xd + a + .07, .06, .17, z, z + .07, 'beam', c=TM) for a in (.05, .40) for z in (.66, 1.56, 2.46)]; m.bx(xd + .06, xd + .44, .07, .17, .62, .65, 'beam', c=(.5, .44, .38)); m.COL(xd, xd + .5, 0, .22, .6, 2.6)
    m.COL(X0, xd, 0, F, zb, Z1); m.COL(xd, X1, -.1, .06, Z0, Z1); m.box(-1.0, .12, Z1 + .4, 1.3, .24, .5, 'granite', bev=.05); m.COLc(-1, .12, Z1 + .4, 1.3, .24, .5); m.box(4.38, .05, Z1 + .42, 2.1, .11, .62, 'granite', c=(.95, .93, .9), bev=.03)
    # ---- 天井(竿縁)と、土間の吹き抜け小屋組
    CC = (.60, .47, .37); ceiling(m, X0 + .1, -2.73, zb, zi, 2.75, CC); ceiling(m, -2.73, xd - .05, zb, zi, 2.75, CC); ceiling(m, X0 + .1, xd - .05, zi, Z1 - .1, 2.70, (.66, .53, .42), .455, 'z')
    m.poly([(xd + .02, H, Z1), (xd + .02, H, Z0), (xd + .02, H + 4.55 * .5, 0)], 'juraku', c=soot); m.poly([(xd + .02, 2.75, Z1), (xd + .02, 2.75, zb), (xd + .02, H, zb), (xd + .02, H, Z1)], 'juraku', c=soot) if False else None
    DKB = (.42, .34, .28); m.bx(xd - .02, xd + .12, H - .14, H + .12, Z0, Z1, 'beam', c=DKB, bev=.015); [m.bx(xd + .02, xd + .10, H, H + (4.55 - abs(z)) * .5, z - .06, z + .06, 'beam', c=DKB, skip='-y+y-x') for z in (-2.3, 0, 2.3)]; m.bx(xd + .02, xd + .07, H + .95, H + 1.07, -2.5, 2.5, 'beam', c=DKB, skip='-x')
    for i, z in enumerate((-2.7, -.1, 2.6)): logbeam(m, (xd + .05, 2.86, z), (X1 - .1, 2.90, z + .05), .15, .12, tuple(v * (.95 + .1 * i) for v in DKB), 10, 7, i)
    logbeam(m, (3.98, 2.92, Z0 + .1), (3.98, 2.92, Z1 - .1), .16, .36, DKB, 10, 9, 5); m.bx(xd, 4.08, 5.08, 5.24, -.07, .07, 'beam', c=DKB, skip='+y'); m.bx(3.91, 4.05, 3.35, 5.12, -.07, .07, 'beam', c=DKB, skip='-y+y')
    for z in (-2.3, 2.3): m.bx(xd, 4.75, H + .90, H + 1.02, z - .06, z + .06, 'beam', c=DKB); m.bx(3.93, 4.03, 3.2, H + .92, z - .05, z + .05, 'beam', c=DKB, skip='-y+y')
    RF = (.50, .42, .34); sy = lambda d: H + .015 + d * .5
    for x in np.arange(xd + .3, 4.12, .42):       # 垂木(吹き抜けから見える)
        for s in (1, -1): a, b = V(x, sy(0) - .045, s * 4.45), V(x, sy(4.45) - .045, 0); m.tube([a, b], .038, 5, 'beam', c=_j(m, RF), caps=False)
    for z in np.arange(-4.2, 4.21, .42): d = min(2.65, 4.55 - abs(z)); m.tube([(X1 - .08, sy(0) - .02, z), (X1 - d, sy(d) - .055, z)], .036, 5, 'beam', c=_j(m, RF), caps=False)
    for s in (1, -1): m.tube([(X1 - .12, sy(0) - .05, s * 4.40), (4.72, sy(2.5) - .12, s * 2.0)], .055, 6, 'beam', c=DKB, caps=False)
    # ---- 間仕切り
    iw = dict(ext='juraku', tint=(.94, .91, .84), inn='juraku', itint=(.97, .94, .88), th=.09, lod=False); wall(m, (X0, zb), (xd, zb), F, 2.75, opens=[W_(xd - X0 - 2.60, xd - X0 - 1.10, F + .01, F + 1.86, 'none', solid=True, dp=.09, fr=0)], **iw); wall(m, (xd, zb), (xd, Z0), 0, H, **dict(iw, tint=soot)); m.COL(X0, xd, 0, H, Z0, zb - .3)
    wall(m, (-2.73 + .045, zi), (-2.73 + .045, zb), F, 2.75, opens=[W_(1.0, 3.4, F, 2.70, 'none', fr=0)], **iw); wall(m, (xd, Z1), (xd, zb), hd, H, **dict(iw, itint=(.97, .94, .88), tint=soot))
    m.bx(xd - .12, xd + .03, hd - .02, hd + .14, zb, Z1, 'beam', c=(.78, .66, .56), bev=.01); posts(m, (xd - .05,), zi, F, H, .15, c=TM, col=True); posts(m, (xd - .05,), zb, 0, H, .16, c=TM); posts(m, (-2.73,), zi, F, 2.75, .13, c=TM, col=True); posts(m, (-2.73,), zb + .02, F, 2.75, .12, c=TM); posts(m, (X0 + .11,), zi, F, 2.75, .11, c=TM); posts(m, (X0 + .11,), zb + .03, F, 2.75, .11, c=TM)
    z_a, z_b = zi - 1.0, zi - 3.4; m.bx(-2.79, -2.67, hd - .02, hd + .07, zb, zi, 'beam', c=(.80, .68, .58), bev=.006); posts(m, (-2.73,), z_a + .05, F, 2.75, .10, c=TM); posts(m, (-2.73,), z_b - .05, F, 2.75, .10, c=TM)
    with m.at(-2.73, hd + .07, z_a, PI / 2): ranma(m, 2.4, .22, (.86, .72, .60))
    # 長押(居間・仏間)
    NG = (.84, .72, .61); [m.bx(a, b, hd - .02, hd + .07, z0, z1, 'beam', c=NG, bev=.006) for a, b, z0, z1 in ((X0 + .1, -2.73, zb, zb + .035), (-2.73, xd - .05, zb, zb + .035), (X0 + .1, -2.73, zi - .035 - .04, zi - .04), (-2.73, xd - .05, zi - .075, zi - .04))]; m.bx(X0 + .1, X0 + .145, hd - .02, hd + .07, zb, zi, 'beam', c=NG, bev=.006)
    m.bx(X0, xd, hd - .02, hd + .08, zi - .06, zi + .06, 'beam', c=NG, bev=.006); wall(m, (X0, zi + .04), (xd, zi + .04), hd + .06, 2.75, col=False, **iw)
    # ---- 障子(壊れる4枚)
    k = 0
    for a, b in ((X0 + .1, X0 + 1.12), (-3.85, -2.8), (-2.66, -1.75), (1.6, 2.62)):
        with m.part(f'BRK_shoji_{k}', ((a + b) / 2, F, zi), dict(brk='shoji')):
            c = (.96, .93, .86); y0, y1 = F + .010, hd - .015; m.cellq((a, y0, zi + .009), (b, y0, zi + .009), (b, y1, zi + .009), (a, y1, zi + .009), 'shoji', c=c); m.cellq((b, y0, zi - .009), (a, y0, zi - .009), (a, y1, zi - .009), (b, y1, zi - .009), 'shoji', c=c); WC = (.86, .68, .52)
            for p, q, r, s in ((a, a + .032, y0, y1), (b - .032, b, y0, y1), (a, b, y0, y0 + .05), (a, b, y1 - .032, y1), (a, b, y0 + .33, y0 + .36)): m.bx(p, q, r, s, zi - .016, zi + .016, 'whitewood', c=WC, bev=.003)
            for i in range(1, 4): x = a + (b - a) * i / 4; m.bx(x - .005, x + .005, y0 + .36, y1 - .03, zi - .014, zi + .014, 'whitewood', c=WC, skip='-y+y')
            for i in range(1, 7): y = y0 + .36 + (y1 - y0 - .39) * i / 7; m.bx(a + .03, b - .03, y - .005, y + .005, zi - .014, zi + .014, 'whitewood', c=WC, skip='-x+x')
        m.COL(a, b, F, hd, zi - .02, zi + .02); k += 1
    # ---- 押入れ・床の間
    with m.part('INT_fusuma', (0, 0, 0)):
        z = zb + .012; a, b = xd - 2.60, xd - 1.10; fusuma(m, a, b, z, F + .005, F + 1.85, .52); zz = zb - .09; q = [(a, F, zz - .72), (b, F, zz - .72), (b, F + 1.9, zz - .72), (a, F + 1.9, zz - .72)]; m.poly(q, 'wplank', c=(.45, .38, .32)); m.poly([(a, F, zz), (b, F, zz), (b, F, zz - .72), (a, F, zz - .72)], 'wplank', c=(.55, .46, .38)); m.poly([(b, F, zz), (b, F, zz - .72), (b, F + 1.9, zz - .72), (b, F + 1.9, zz)][::-1], 'wplank', c=(.40, .34, .28)); m.bx(a, b, F + .80, F + .84, zz - .72, zz - .02, 'wplank', c=(.7, .6, .5))
        with m.at(b - .50, F + .84, zz - .38): futon_pile(m, .92, .62)
        cardboard(m, b - .30, F, zz - .32, .44, .34, .36, .1); cardboard(m, b - .32, F + .34, zz - .34, .40, .26, .32, -.08); [m.sphere(b - .75, F + .15, zz - .3, .15, 10, 7, mat='M_plastic', c=(.25, .3, .42))]
        fusuma(m, -5.12, -3.90, z, F + .92, F + 1.85, 0, c=(.98, .96, .9)); m.bx(-5.14, -3.88, F, F + .06, zb, zb + .36, 'whitewood', c=(.80, .62, .48), bev=.006); [m.bx(p, q, y, y + .022, zb, zb + .30, 'whitewood', c=(.82, .60, .46), bev=.004) for p, q, y in ((-5.12, -4.42, F + .42), (-4.62, -3.90, F + .62))]; m.bx(-4.54, -4.50, F + .44, F + .62, zb + .02, zb + .28, 'whitewood', c=(.82, .60, .46))
        kokeshi(m, -4.95, F + .442, zb + .16, .24); kokeshi(m, -4.80, F + .442, zb + .14, .17, (.12, .28, .30)); books(m, -4.2, F + .06, zb + .18, 7, .20, .27)
        with m.at(-4.15, F + .642, zb + .15): radio(m)
        TK = (.98, .76, .58); m.bx(-7.16, -5.30, F, F + .13, zb, zb + .78, 'whitewood', c=TK, bev=.008); m.tube([(-5.27, F, zb + .72), (-5.26, 1.6, zb + .73), (-5.28, 2.75, zb + .72)], [.075, .07, .068], 12, 'beam', c=(1.15, .98, .84)); m.bx(-7.16, -5.28, 2.32, 2.40, zb + .68, zb + .76, 'beam', c=NG, bev=.006); m.bx(-7.16, -5.28, 2.40, 2.75, zb + .70, zb + .74, 'juraku', c=(.92, .86, .72)); m.bx(-5.30, -5.24, F, 2.75, zb, zb + .70, 'juraku', c=(.90, .84, .70), skip='-y+y')
        for (p, q) in (((-6.55, .80), (-5.92, 2.30)),): m.cellq((p[0], q[1] if False else p[1], zb + .022), (q[0], p[1], zb + .022), (q[0], q[1], zb + .022), (p[0], q[1], zb + .022), 'kakejiku'); m.tube([(p[0] - .03, p[1], zb + .03), (q[0] + .03, p[1], zb + .03)], .014, 8, 'whitewood', c=DK); m.tube([(p[0] + .1, q[1], zb + .02), ((p[0] + q[0]) / 2, q[1] + .10, zb + .012), (q[0] - .1, q[1], zb + .02)], .002, 3, mat='M_plastic', c=(.4, .3, .2))
        with m.at(-6.85, F + .13, zb + .36, 0, 0, 0, .72): vase(m)
        shrub(m, -6.85, F + .13 + .33, zb + .36, .12, .42, (.18, .30, .12), 16); [m.sphere(-6.85 + a, F + .13 + b, zb + .36 + c, .032, 8, 6, mat='M_plastic', c=(.72, .20, .30)) for a, b, c in ((-.05, .66, .04), (.07, .60, .02), (.01, .74, -.03))]
        with m.at(-5.75, F + .13, zb + .35): m.lathe([(.05, 0), (.10, .02), (.09, .10), (.07, .12), (.075, .14), (0, .14)], n=14, mat='M_paint', c=(.30, .42, .34)); m.lathe([(.11, -.02), (.11, 0), (0, 0)], n=14, band='beam', c=LQ)
    # ---- 居間・仏間の家具
    with m.part('INT_ima', (0, 0, 0)):
        with m.at(0, F, 1.2): kotatsu(m); mikan(m, .22, .43, -.16)
        with m.at(-.18, F + .43, 1.28, .5, 0, 0, .8): tea_set(m)
        newspaper(m, .12, F + .43, 1.52, .35); remote(m, .38, F + .43, 1.30, .5); glasses(m, .02, F + .455, 1.50, .3); tissue(m, -.36, F + .43, .95, .2)
        for x, z, r, c in ((0.02, 2.44, .1, 'fab_navy'), (-1.28, 1.22, -.08, 'fab_green'), (.05, -.05, .05, 'fab_navy')):
            with m.at(x, F, z, r): zabuton(m, c)
        with m.at(2.1, F, zb + .28): lowcab(m, .98, .38, .42, (.70, .50, .38)); doily(m, 0, .405, 0, .20)
        with m.at(2.1, F + .405, zb + .28): tv(m, .85)
        m.box(2.42, F + .13, zb + .55, .18, .10, .02, mat='M_plastic', c=(.1, .1, .1)); [m.box(1.72 + i * .035, F + .44 + .0, zb + .22, .028, .10 + .02 * (i % 3), .15, mat='M_plastic', c=_j(m, (.4, .35, .5), .5)) for i in range(0)]
        with m.at(-1.75, F, zb + .22): chadansu(m)
        with m.at(-.55, F, zb + .20): lowcab(m); doily(m, -.08, .442, 0, .15)
        with m.at(-.62, F + .447, zb + .20, .12): phone(m)
        books(m, -.35, F + .442, zb + .20, 3, .14, .20); m.cellq((-.42, 1.55, zb + .012), (-.02, 1.55, zb + .012), (-.02, 2.10, zb + .012), (-.42, 2.10, zb + .012), 'calendar'); m.tube([(-.24, 2.10, zb + .013), (-.22, 2.13, zb + .012), (-.20, 2.10, zb + .013)], .002, 3, mat='M_plastic', c=(.1, .1, .1))
        with m.at(-.75, 2.02, zb + .005): kabeclock(m)
        with m.at(-3.40, F, zb + .27): butsudan(m)
        with m.at(-3.40, F, zb + .82): zabuton(m, 'fab_futon' if False else 'cloth_red')
        m.lathe([(.05, 0), (.085, .03), (.09, .08), (.082, .08), (.06, .02), (0, .018)], -3.08, F, zb + .86, 16, mat='M_metal', c=(.72, .52, .20)); m.lathe([(.07, 0), (.075, .03), (0, .035)], -3.08, F - .0, zb + .86, 12, mat='M_plastic', c=(.55, .12, .10))
        with m.at(X0 + .34, F, 2.6, PI / 2): tansu(m); doily(m, .1, 1.125, 0, .16)
        with m.at(X0 + .36, F + 1.125, 2.45, PI / 2): m.lathe([(.05, 0), (.06, .01), (.075, .12), (.05, .19), (.055, .21), (.045, .21), (0, .16)], n=14, mat='M_paint', c=(.55, .28, .20)); kokeshi(m, -.28, 0, .02, .20)
        m.box(X0 + .30, F + 1.20, 2.92, .24, .15, .18, 'whitewood', c=(.95, .78, .6), bev=.006); m.box(X0 + .421, F + 1.21, 2.92, .001, .06, .06, mat='M_plastic', c=(.8, .1, .1), skip='-x')      # 薬箱
        with m.at(X0 + .50, F, .92, PI / 2): futon_pile(m, .98, .66, ('cloth_lace', 'fab_futon', 'cloth_flower', 'cloth_blue')); m.box(.1, .50, 0, .42, .10, .26, 'paint', bev=.04, cells={q: 'cloth_lace' for q in ('+x', '-x', '+y', '+z', '-z')})
        with m.at(-4.6, F, 1.2): chabudai(m); newspaper(m, .1, .326, .12, -.4); yunomi(m, -.15, .326, .08); dish(m, -.12, .326, -.14, .08, .02); [m.sphere(-.12 + a, .345, -.14 + b, .022, 7, 5, sc=(1, .6, 1), mat='M_plastic', c=(.55, .32, .16)) for a, b in ((-.02, .01), (.025, .0), (0, -.025))]
        for x, z, r in ((-4.62, 1.92, .2), (-5.35, 1.15, -.3)):
            with m.at(x, F, z, r): zabuton(m, 'fab_green')
        with m.at(-2.30, F, 2.95, 2.6): fan(m)
        books(m, .85, F, 2.35, 9, .22, .30); newspaper(m, 1.18, F, 2.25, .3); newspaper(m, 1.20, F + .024, 2.27, .1); bin_(m, 1.45, F, zb + .75); m.box(-1.05, F + .09, .10, .34, .18, .24, 'straw', c=(.9, .72, .5), bev=.02); [m.sphere(-1.05 + a, F + .20, .10 + b, .05, 9, 6, mat='M_plastic', c=c) for a, b, c in ((-.08, .02, (.62, .18, .22)), (.05, -.03, (.25, .38, .55)), (.08, .06, (.85, .78, .6)))]      # 編み物かご
        m.lathe([(.055, 0), (.055, .03), (.05, .04), (0, .04)], .62, F, 2.05, 10, 'straw', c=(.8, .7, .5)); m.tube([(X0 + .16, F, 3.32), (X0 + .20, F + .85, 3.30), (X0 + .26, F + .90, 3.30), (X0 + .30, F + .86, 3.30)], .011, 6, 'whitewood', c=(.8, .6, .45))
        with m.at(-.0, 0, 1.2): lamp_pendant(m, 2.74)
        with m.at(-4.9, 0, 1.4): lamp_pendant(m, 2.74)
        frame(m, .95, hd + .03, zb + .036, .44, .30, 'news', 0, .30, (.02, .04, .98, .98)); frame(m, 1.95, hd + .03, zb + .036, .40, .28, 'sg_ema', 0, .30); frame(m, -3.4, hd + .03, zb + .036, .42, .30, 'painting', 0, .30)
        hanger(m, xd - .16, 2.30, 3.05, PI / 2, 0); m.cellq((xd - .128, 1.45, 3.36), (xd - .128, 1.45, 3.64), (xd - .128, 1.85, 3.64), (xd - .128, 1.85, 3.36), 'calendar') if False else None
        # 縁側: 日なたの籠・座布団・風鈴・すだれ
        with m.at(-5.95, F - .018, 4.05, .15): zabuton(m, 'fab_navy')
        basket(m, -5.2, F - .018, 4.15, .24, .10); [m.sphere(-5.2 + .15 * math.cos(i * 2.4) * (i / 9) ** .5, F + .05, 4.15 + .15 * math.sin(i * 2.4) * (i / 9) ** .5, .030, 7, 5, sc=(1, .8, 1.5), mat='M_plastic', c=_j(m, (.22, .12, .28), .2)) for i in range(9)]; windchime(m, -1.9, 2.36, Z1 - .32); m.box(-6.75, F + .03, 4.2, .34, .09, .24, 'straw', c=(.85, .7, .5), bev=.01)
        with m.at(-2.95, F - .018, 3.72): m.box(0, .20, 0, .26, .40, .26, 'whitewood', c=(.95, .8, .62), bev=.01) if False else None
    for x, z, w, d, h in ((0, 1.2, 1.4, 1.4, .43), (2.1, zb + .33, .95, .45, 1), (-1.75, zb + .26, 1.1, .4, 1.55), (-3.4, zb + .3, .85, .5, 1.6), (-7.0, 2.6, .42, .95, 1.1), (-4.6, 1.2, .8, .8, .33), (-.55, zb + .2, .62, .34, .6), (-6.78, .92, .7, 1.0, .5)): m.COLc(x, F + h / 2, z, w, h, d)
    # ---- 土間: 台所・かまど・甕・農具
    with m.part('INT_daidoko', (0, 0, 0)):
        with m.at(3.88, .06, Z0 + .45): kitchen(m, 1.7); m.poly([(.85, 0, -.297), (-.85, 0, -.297), (-.85, 2.12, -.297), (.85, 2.12, -.297)], 'wplank', c=(.6, .5, .42))
        with m.at(3.15, .06, -2.6, PI / 2): fridge(m)
        with m.at(kz[0], .06, kz[1]): kamado(m)
        m.tube([(7.02, .62, -.2), (7.04, 1.2, -.2), (7.04, 2.40, -.2), (7.20, 2.52, -.2), (X1 + .28, 2.54, -.2)], .055, 10, 'galva', c=(.50, .44, .40)); [m.tube([(7.04, y, -.2), (7.04, y + .03, -.2)], .061, 10, 'galva', c=(.42, .36, .32)) for y in (1.0, 1.75)]
        jar(m, 6.86, .06, 1.42, .29, .62); jar(m, 6.90, .06, 2.02, .22, .46, (.24, .20, .15)); barrel(m, 6.88, .06, 2.62, .22, .44)
        with m.at(6.45, .06, Z1 - .34, PI): getabako(m, .92, .86, .34); m.lathe([(.05, 0), (.065, .02), (.05, .14), (.03, .17), (.036, .19), (0, .18)], -.28, .89, 0, 14, mat='M_paint', c=(.32, .44, .42)); shrub(m, -.28, 1.05, 0, .10, .30, (.25, .36, .14), 12); m.box(.2, .90, .02, .22, .025, .16, 'whitewood', c=(.9, .7, .5)); m.tube([(.15, .92, .02), (.20, .925, .05), (.24, .92, .0)], .004, 4, 'galva')
        straw_hat(m, 5.72, 1.92, Z1 - .15, PI, 1.4); m.tube([(3.05, .06, 4.18), (3.05, .52, 4.18)], .13, 12, 'tile', c=(.45, .36, .30)); umbrella(m, 3.02, .08, 4.16, .14, .12); umbrella(m, 3.10, .08, 4.20, -.05, -.16, (.35, .12, .12))
        geta(m, 3.42, .06, 1.25, PI / 2 + .1); geta(m, 3.46, .06, 1.75, PI / 2 - .15, (.55, .42, .34), (.15, .15, .2)); boots(m, 3.0, .06, 2.86, -.4); boots(m, 5.95, .06, 4.02, 2.9, (.12, .16, .11)) if False else None
        # 農具と野良着(仕切り壁)
        for z, k, a in ((-1.18, 'kuwa', .10), (-1.42, 'fork', .09), (-1.66, 'suki', .11)): tool(m, xd + .24, .10, z, k, 0, a + .06, PI / 2 if k == 'kuwa' else 0)
        m.bx(xd, xd + .03, 1.86, 1.93, -2.15, -1.05, 'beam', c=(.7, .6, .5)); [m.tube([(xd + .03, 1.88, z), (xd + .09, 1.89, z), (xd + .10, 1.93, z)], .006, 5, 'whitewood') for z in (-1.95, -1.55, -1.2)]; hanger(m, xd + .12, 1.86, -1.95, PI / 2, 1); straw_hat(m, xd + .06, 1.95, -1.52, PI / 2, 1.42)
        onions(m, xd + .22, 2.45, .15, 8); onions(m, xd + .20, 2.48, .42, 7); basket(m, 3.14, .06, -3.28, .20, .20); [m.sphere(3.14 + a * .7, .24, -3.28 + b * .7, .055, 9, 6, sc=(1.2, .8, 1), mat='M_plastic', c=_j(m, (.55, .42, .28), .15)) for a, b in ((-.1, .05), (.08, -.06), (0, .09), (.11, .07), (-.06, -.1), (.02, 0))]; cardboard(m, 6.78, .06, -4.17, .50, .36, .36, .05); cardboard(m, 6.74, .42, -4.18, .42, .26, .32, -.12, True)
        crate_veg(m, 'veg_tomato', 6.86, .06, 3.28, .40, .52); broomset(m, 7.02, .06, 3.72, -PI / 2)
        with m.at(6.90, .06, -2.15, -PI / 2):      # 水屋(食器棚)と上の物
            C = (.66, .52, .42); wb(m, -.62, .62, .05, .80, -.22, .20, C, 'whitewood', skip='-y'); wb(m, -.64, .64, .80, .83, -.23, .23, C, 'whitewood'); wb(m, -.60, .60, 0, .05, -.2, .16, DK)
            for s in (0, 1): a, b = (-.60, .02) if s == 0 else (-.02, .60); z = .205 + .014 * s; [m.bx(p, q, r, t, z - .006, z + .008, 'whitewood', c=C, skip='-z') for p, q, r, t in ((a, a + .04, .08, .78), (b - .04, b, .08, .78), (a, b, .08, .12), (a, b, .74, .78), (a, b, .40, .43))]; m.poly([(a + .03, .1, z - .004), (b - .03, .1, z - .004), (b - .03, .76, z - .004), (a + .03, .76, z - .004)], 'tateita', c=(.62, .52, .44))
            basket(m, -.38, .83, .0, .18, .12); [m.tube([(-.38 + a, .93, b - .1), (-.38 + a * 1.1, .95, b), (-.38 + a, .93, b + .12)], [.012, .022, .014], 6, mat='M_plastic', c=_j(m, (.12, .26, .08), .2)) for a, b in ((-.08, 0), (-.03, .02), (.03, -.01), (.08, .01))]; m.lathe([(.10, 0), (.15, .08), (.155, .08), (.145, .078), (.09, .01), (0, .01)], .0, .83, -.03, 16, mat='M_metal', c=(.76, .75, .72)); jar(m, .36, .83, -.02, .10, .20, (.42, .26, .16)); bottle(m, .20, .83, -.10, .04, .30, 0); bottle(m, .52, .83, -.10, .036, .27, 2)
        for i, z in enumerate((-3.18, -3.55)): m.sphere(6.95, .30, z, .22, 10, 7, sc=(.72, 1.30, .85), band='straw' if i else 'rubber', mat=None if i else 'M_plastic', c=(.80, .68, .48)); m.box(6.93 if i else 6.95, .60, z, .12, .10, .16, mat='M_plastic', c=(.72, .60, .42), bev=.03)
        m.cellq((3.45, .066, -3.30), (4.65, .066, -3.30), (4.65, .066, -3.74), (3.45, .066, -3.74), 'cloth_beige', c=(.7, .68, .66)); m.lathe([(.12, .30), (.135, .31), (.135, .335), (0, .335)], 6.35, .06, -1.15, 14, 'whitewood', c=(.8, .64, .48)) if False else None
        # 棚(勝手側の壁): 鍋・ざる・瓶
        for y, w in ((1.52, 1.2), (1.92, 1.2)): m.bx(xd + .0, xd + .26, y, y + .025, -4.35, -4.35 + w, 'whitewood', c=(.8, .66, .52), bev=.003); [m.bx(xd, xd + .22, y - .12, y, zz, zz + .02, 'whitewood', c=(.7, .58, .46)) for zz in (-4.2, -3.35)]
        with m.at(xd + .13, 1.545, -4.12): ricecooker(m, 0, 0, 0)
        thermos(m, xd + .13, 1.545, -3.82); [bottle(m, xd + .12, 1.545, -3.62 + i * .1, .038, .29, i, a=PI / 2) for i in range(3)]; basket(m, xd + .14, 1.945, -4.1, .13, .10); m.lathe([(.13, 0), (.14, .02), (.14, .15), (.145, .155), (0, .165), (.015, .18), (0, .185)], xd + .13, 1.945, -3.72, 16, mat='M_metal', c=(.78, .76, .72)); [bowl(m, xd + .12, 1.945 + i * .02, -3.40, .07, .055, (.55, .65, .72)) for i in range(4)]
        m.tube([(5.0, 2.95, -.1), (5.0, 2.40, -.1)], .006, 4, mat='M_plastic', c=(.1, .1, .1), caps=False); m.lathe([(.03, .12), (.05, .10), (.17, .02), (.18, 0), (.165, .005), (.04, .085)], 5.0, 2.28, -.1, 20, mat='M_paint', c=(.28, .40, .36)); m.sphere(5.0, 2.28, -.1, .035, 10, 7, mat='M_plastic', c=(1, .95, .8))
        m.box(7.12, 2.62, -2.0, .10, .36, .50, 'whitewood', c=(.8, .68, .55), bev=.005); [m.box(7.062, 2.60, -2.17 + i * .07, .014, .10, .04, mat='M_plastic', c=(.08, .08, .08)) for i in range(5)]; cable(m, (7.1, 2.80, -1.8), (5.0, 3.03, -.12), .10, .006)
    m.COLc(3.88, .45, Z0 + .45, 1.7, .9, .6); m.COLc(6.75, .35, -4.17, .55, .7, .4); m.COLc(3.15, .8, -2.6, .6, 1.6, .6); m.COLc(6.75, .3, -.2, .7, .6, 1.4); m.COLc(6.8, .35, 1.6, .6, .7, 1.0); m.COLc(6.45, .5, Z1 - .34, .92, .9, .34); m.COLc(6.95, .45, -2.15, .56, .9, 1.30); m.COLc(6.95, .35, -3.36, .5, .7, .8); m.COLc(6.88, .3, 2.62, .44, .5, .4)
    # ---- 玄関引戸(可動)と固定側・勝手口
    y0, y1 = .06, hd; xa = xd + .55; w = 1.12
    def leaf(a, z):
        with m.at(a, y0, z): opening(m, w, y1 - y0 - .02, 'door', n=1, back=None, grid=(4, 3), lintel=False, sill=False, brk=False, z=0, c=(.92, .80, .70))
    leaf(xa + 1.08, Z1 - .08); m.COL(xa + 1.1, xa + 2.2, y0, y1, Z1 - .1, Z1 - .05); m.bx(xa - .06, xa + 2.26, y1 - .03, y1 + .10, Z1 - .13, Z1 + .045, 'beam', c=TM, bev=.01); [m.bx(p, p + .09, .06, y1, Z1 - .13, Z1 + .045, 'beam', c=TM, bev=.008) for p in (xa - .09, xa + 2.20)]; m.bx(xa - .02, xa + 2.22, .055, .075, Z1 - .11, Z1 + .02, 'galva', c=(.6, .55, .5))
    with door_node(m, 'genkan', xa, y0, Z1 - .04, 0, slide=(1.06, 0, 0)): leaf(xa, Z1 - .04)
    with door_node(m, 'katte', X1 - 1.3, .06, Z0 + .06, 0, slide=(-1.16, 0, 0)):
        with m.at(X1 - 1.3, .06, Z0 + .06, PI): m.box(.6, 1.06, 0, 1.2, 2.12, .028, 'tateita', c=(.8, .74, .66), grain=(0, 1, 0)); [m.box(.6, y, .022, 1.18, .09, .02, 'beam', c=(.7, .62, .54), bev=.004) for y in (.12, 1.05, 2.0)]; m.box(1.08, 1.05, .03, .03, .14, .02, 'galva', c=IRON)
    # ---- 屋根と外回り
    tobukuro(m, X0 + .02, X0 + .97, F - .05, hd + .02, Z1 + .02, 'tateita', (.78, .70, .62)); hip_roof(m, 0, 0, X1 - X0, Z1 - Z0, H, .5, .95, gable=1.9, rafters=.455, rh=.34, c=(.98, .97, .95), wallband='juraku')
    for x, z, wz in ((X1 - .14, Z1 + .85, Z1 + .09), (X0 + .14, Z0 - .85, Z0 - .09)): downspout(m, x, z, 2.68, wz)
    m.gutc = hexc('#6b5a4c'); ac_unit(m, X0 - .36, -1.6, -PI / 2); lpg(m, X1 + .32, -3.2, PI / 2); meter(m, X1 + .02, 1.8, -.75, PI / 2); m.box(X1 + .07, 2.55, -.2, .02, .22, .22, 'galva', c=(.55, .5, .46)); m.tube([(X1 + .26, 2.54, -.2), (X1 + .33, 2.56, -.2), (X1 + .33, 2.92, -.2)], .055, 10, 'galva', c=(.50, .44, .40)); m.lathe([(.10, 0), (.05, .07), (0, .08)], X1 + .33, 2.97, -.2, 10, 'galva', c=(.45, .40, .36))
    # 継ぎはぎのトタン(西と北)
    TN = [hexc('#8f9a8c'), hexc('#a4755a'), hexc('#7d8f9c')]
    for i, (x0, x1, a, b, q) in enumerate(((-4.25, -3.3, .38, 1.36, 0), (-3.45, -2.5, .34, 1.28, 1), (1.7, 2.6, .36, 1.30, 2))):
        with m.at(X0 - .024, 0, 0, -PI / 2): m.bx(x0, x1, a, b, 0, .02, 'tin', c=dirt(m, TN[q], 0, 3), skip='-z'); [m.sphere(xx, yy, .022, .009, 5, 3, band='galva') for xx in (x0 + .08, x1 - .08) for yy in (a + .1, b - .1)]
    m.bx(xa + 2.36, xa + 2.46, 1.60, 1.86, Z1 + .036, Z1 + .056, 'whitewood', c=(.9, .8, .66), bev=.003); m.cellq((xa + 2.365, 1.61, Z1 + .0565), (xa + 2.455, 1.61, Z1 + .0565), (xa + 2.455, 1.85, Z1 + .0565), (xa + 2.365, 1.85, Z1 + .0565), 'sg_hyosatsu'); m.box(xa + 2.41, 1.30, Z1 + .08, .26, .30, .10, 'paint', c=(.62, .16, .12), bev=.012); m.box(xa + 2.41, 1.38, Z1 + .133, .18, .02, .004, mat='M_plastic', c=(.08, .05, .05))
    m.lathe([(.09, 0), (.12, .03), (.12, .06), (.09, .11), (.03, .13), (.03, .16)], xa + 1.1, 2.62, Z1 + .16, 14, mat='M_paint', c=(.90, .88, .80)); m.tube([(xa + 1.1, 2.78, Z1 + .16), (xa + 1.1, 2.83, Z1 + .10), (xa + 1.1, 2.80, Z1 + .02)], .012, 6, 'galva', c=(.4, .4, .4))
    sudare(m, X0 + 1.05, -4.72, 1.72, 2.40, Z1 + .10); onions(m, -4.3, 2.35, Z1 + .16, 9); onions(m, -4.05, 2.35, Z1 + .16, 8); onions(m, -3.82, 2.35, Z1 + .16, 9); [m.box(-4.05, 2.62, Z1 + .16, .7, .025, .025, 'whitewood')]
    # 裏: 差し掛けの下に薪と洗濯機、桶
    shed_roof(m, -3.9, .4, Z0 - .02, Z0 - 1.15, 2.42, 2.10, 'tin', TN[0], .05, side=.1); posts(m, (-3.85, -1.75, .35), Z0 - 1.02, .0, 2.12, .085, c=(.8, .74, .66)); m.bx(-3.95, .45, 2.05, 2.13, Z0 - 1.06, Z0 - .98, 'beam', c=(.7, .64, .58)); woodpile(m, -3.7, -1.9, Z0 - .46, Z0 - .08, .10, .95, .072); m.COLc(-2.8, .5, Z0 - .28, 1.9, 1.0, .42); m.COLc(-.35, .45, Z0 - .34, .8, .9, .46)
    with m.at(-.35, .05, Z0 - .34, PI): washer(m)
    barrel(m, .85, .05, Z0 - .36, .24, .5, stone=False); bucket(m, 1.35, Z0 - .4, (.30, .48, .62), .05); woodpile(m, 2.0, 3.4, Z0 - .40, Z0 - .06, .05, .5, .058)
    for i, (x, z, r) in enumerate(((5.95, .32, .15), (6.35, .30, .17), (6.78, .34, .14), (7.0, .70, .13))): pot(m, x, Z1 + z, r, r * 1.5, _j(m, (.60, .33, .23) if i % 2 == 0 else (.42, .40, .38), .1), y=.05)
    broom(m, 5.62, Z1 + .12, .05, .05, -.09); m.box(-6.4, .22, Z1 + .52, .9, .05, .30, 'whitewood', c=(.85, .78, .7), bev=.006); [m.box(x, .12, Z1 + .52, .05, .20, .26, 'whitewood', c=(.8, .72, .64)) for x in (-6.74, -6.06)]; geta(m, -1.15, .24, Z1 + .42, PI + .1); antenna(m, -3.2, 5.20, -1.2, .5, 1.7)
    if m.lod is not None:
        with m.lod1():      # 遠景: 縁側の奥と玄関
            m.lit = 'warm'; m.poly([(X0, F, Z1), (xd, F, Z1), (xd, F, zi), (X0, F, zi)], 'wplank', c=(.8, .7, .6)); [m.cellq((a, F, zi), (b, F, zi), (b, hd, zi), (a, hd, zi), 'shoji', mat='M_window', c=(1.1, 1.04, .92)) for a, b in ((X0, X0 + 1.1), (-3.85, -2.75), (-2.7, -1.75), (1.6, xd))]; m.plain([(X0, F, zi - .3), (xd, F, zi - .3), (xd, hd, zi - .3), (X0, hd, zi - .3)], 'M_plastic', (.085, .075, .06)); m.bx(X0, xd, F - .17, F, Z1 - .06, Z1 + .02, 'beam', skip='-z-y'); m.bx(X0, xd, 0, F - .17, Z1 - .5, Z1 - .45, 'mortar', c=(.2, .18, .15), skip='-z')
            m.cellq((xa, .06, Z1 + .035), (xa + 2.2, .06, Z1 + .035), (xa + 2.2, hd, Z1 + .035), (xa, hd, Z1 + .035), 'win_far', mat='M_window', c=(.9, .9, .9)); m.lit = None; [m.bx(xa + 2.2 * i / 4 - .03, xa + 2.2 * i / 4 + .03, .06, hd, Z1 + .03, Z1 + .05, 'beam', skip='-z-y+y') for i in range(5)]; m.bx(X0 + .02, X0 + .97, F - .05, hd, Z1 + .02, Z1 + .17, 'tateita', c=(.78, .70, .62), skip='-z'); m.bx(X0 + 1.05, -4.72, 1.7, 2.4, Z1 + .08, Z1 + .12, 'straw', c=(.8, .7, .48)); m.box(-1.0, .12, Z1 + .4, 1.3, .24, .5, 'granite', skip='-y')
            m.poly([(-4.0, 2.42, Z0), (.5, 2.42, Z0), (.5, 2.10, Z0 - 1.15), (-4.0, 2.10, Z0 - 1.15)][::-1], 'tin', c=TN[0]); m.bx(-3.7, -1.9, .1, 1.05, Z0 - .46, Z0, 'beam', c=(.9, .8, .7), skip='+z-y')
    m.EMP('LIGHT_ima', 0, 2.1, 1.2); m.EMP('LIGHT_butsuma', -4.9, 2.1, 1.4); m.EMP('LIGHT_doma', 5, 2.5, 0); m.EMP('SPAWN_player', .3, F, 2.6); m.EMP('SPAWN_sit', 0, F, -.1); m.EMP('SPAWN_kairanban', 2.0, F, 3.0); m.EMP('SPAWN_bed', -5.8, F, 2.0)
BUILDERS['house_ume'] = (house_ume, ('house', 'enterable'))
