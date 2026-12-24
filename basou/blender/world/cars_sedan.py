"""セダン・パトカー・スポーツカー"""
from cars import *
A = np.abs
def seatrow(m, y, z, w, back=.56, c=SEATG, sw='moq', tilt=.30, d=.50):
    """後席(3人掛け)"""
    pad(m, 0, y - .06, z + .04, w, .16, d, e=.3, e2=.55, n=26, k=7, c=c, sw='vinyl'); [pad(m, s * w * .25, y - .035, z + .04, w * .43, .13, d * .9, e=.4, e2=.5, n=16, k=6, c=WHITE, sw=sw, belly=-.012) for s in (1, -1)]
    with m.at(0, y - .02, z - d * .42, rx(-tilt)): pad(m, 0, back / 2, -.02, w, back, .15, e=.3, e2=.5, n=26, k=7, c=c, sw='vinyl'); [pad(m, s * w * .25, back / 2, .012, w * .43, back * .84, .11, e=.4, e2=.5, n=16, k=6, c=WHITE, sw=sw) for s in (1, -1)]
def doorcard(m, x, y0, y1, z0, z1, s, c=(.17, .172, .18)):
    m.rbox(s * x, (y0 + y1) / 2, (z0 + z1) / 2, .03, y1 - y0, z1 - z0, r=.014, c=c, sw='vinyl'); m.rbox(s * (x - .03), y0 + (y1 - y0) * .62, (z0 + z1) / 2 - .02, .06, .05, (z1 - z0) * .5, r=.02, c=tuple(v * .7 for v in c), sw='vinyl'); m.rbox(s * (x - .02), y1 - .05, z1 - .16, .02, .022, .10, r=.006, c=CHR, sw='chrome'); m.rbox(s * (x - .018), y0 + .07, (z0 + z1) / 2, .02, .10, (z1 - z0) * .7, r=.01, c=tuple(v * .8 for v in c))
def saloon(m, pol=False):
    L, w = 4.45, .85; z1, z0 = L / 2, -L / 2; r = .315; zf, zr = 1.32, -1.28; W = WHITE; ra = .365
    lo = prof(rpoly([(2.04, .205, .06), (2.175, .275, .07), (2.225, .46, .06), (2.200, .575, .05), (2.165, .715, .07), (2.02, .785, .14), (1.55, .872, .8), (1.02, .945, .5), (.2, .962, .5), (-1.40, .992, .5), (-1.95, .978, .2), (-2.125, .950, .05), (-2.185, .80, .12), (-2.225, .52, .07), (-2.19, .30, .07), (-2.06, .215, .06)], seg=6), .008, .8)
    gh = prof(rpoly([(1.22, .84), (.315, 1.378, .30), (.02, 1.432, .5), (-.45, 1.432, .5), (-.88, 1.372, .28), (-1.72, .86), (-1.72, .70), (1.22, .70)], seg=8), .008, .8)
    sec = spl([(.20, .775), (.30, .822), (.45, .842), (.62, .851), (.735, .848), (.760, .838), (.90, .812), (1.0, .775)]); pl = spl([(-2.23, .865), (-1.95, .945), (-1.5, .988), (-.8, 1), (.5, 1), (1.35, .985), (1.8, .945), (2.05, .89), (2.23, .83)]); hg = spl([(.70, .80), (.92, .778), (1.0, .752), (1.36, .592), (1.46, .545)])
    def f(P):
        x, y, z = A(P[:, 0]), P[:, 1], P[:, 2]; q = np.minimum(x / w, 1.1); ze = z + sm(.9, 1.9, z) * (.115 * q ** 2 + .10 * q ** 6) - sm(-.9, -1.9, z) * (.075 * q ** 2 + .08 * q ** 6); ye = y + .030 * q ** 2 * sm(.55, .9, y)
        fl = .013 * (np.exp(-((np.hypot(z - zf, y - r) - ra) / .045) ** 2) + np.exp(-((np.hypot(z - zr, y - r) - ra) / .045) ** 2)) * sm(.20, .30, y) * sm(.80, .70, y)
        d = rmax(lo(ze, ye), x - sec(y) * pl(z) - fl, .055); zg = z + sm(.0, .5, z) * .13 * (x / .7) ** 2 - sm(-.6, -1.1, z) * .10 * (x / .7) ** 2; g = rmax(gh(zg, y + .030 * (x / .6) ** 2 * sm(1.1, 1.4, y)), x - hg(y), .075); return smin(d, g, .022)
    T = hull(f, (0, .17, -2.30), (.92, 1.48, 2.30), .0165, 9000); S = Surf(f, [(z, r, ra - .004) for z in (zf, zr)])
    if pol: T.cut([(-3, .802), (3, .776)], 0, ANY, closed=False)
    BK, WT = (.045, .046, .052), (.90, .905, .91); two = (lambda P: np.where((np.asarray(P)[:, 1] > .789 - np.asarray(P)[:, 2] * .00433)[:, None], WT, BK)) if pol else W; bk = BK if pol else W; wt = WT if pol else W; PM = 'M_enamel' if pol else 'M_paint'
    fw = lambda c, n: (c[:, 0] > .4) & (c[:, 1] < .75) & (n[:, 0] > .1)
    for z in (zf, zr): T.region('well', circ(z, r, ra, 34), 0, fw)
    T.region('under', [(-9, 0), (9, 0), (9, .235), (-9, .235)], 0, lambda c, n: (c[:, 1] < .26) & (n[:, 1] < .2), only='body')
    gf = rpoly([(.835, .985), (.255, 1.338), (-.085, 1.368), (-.105, .992)], .03, 3); gr = rpoly([(-.195, .994), (-.175, 1.369), (-.60, 1.352), (-1.055, 1.075), (-1.065, 1.006)], .03, 3); ws = rpoly([(-.660, .992), (.660, .992), (.548, 1.352), (-.548, 1.352)], .05, 4); rs = rpoly([(-.600, 1.035), (.600, 1.035), (.515, 1.345), (-.515, 1.345)], .05, 4); wsw = lambda c, n: (n[:, 2] > .25) & (c[:, 1] > .95) & (c[:, 2] > .1); rsw = lambda c, n: (n[:, 2] < -.22) & (c[:, 1] > 1.0) & (c[:, 2] < -.6)
    T.region('doorF', rpoly([(-.145, .285), (.925, .285), (.950, .50), (.985, .72), (.958, .945), (.885, .990), (.275, 1.383), (-.125, 1.408)], .025, 3), 0, SIDE, only='body'); T.region('doorR', rpoly([(-.155, .285), (-.135, 1.408), (-.615, 1.392), (-1.095, 1.085), (-1.115, .99), (-1.090, .74), (-1.035, .61), (-.935, .47), (-.885, .285)][::-1], .025, 3), 0, SIDE, only='body')
    T.region('gF', gf, 0, SIDE, only='doorF'); T.region('gR', gr, 0, SIDE, only='doorR'); T.region('ws', ws, 2, wsw, only='body'); T.region('rs', rs, 2, rsw, only='body')
    T.region('cowl', [(-.665, .90), (.665, .90), (.690, 1.115), (0, 1.165), (-.690, 1.115)], 1, lambda c, n: (n[:, 1] > .4) & (c[:, 1] < .992) & (c[:, 2] > .9), only='body'); T.region('hood', rpoly([(-.692, 1.12), (0, 1.170), (.692, 1.12), (.722, 1.55), (.700, 1.90), (.560, 2.055), (0, 2.125), (-.560, 2.055), (-.700, 1.90), (-.722, 1.55)], .03, 3), 1, lambda c, n: (n[:, 1] > .45) & (c[:, 1] < 1.0) & (c[:, 2] > 1.0), only='body')
    tb = lambda c, n: (n[:, 2] < -.25) & (c[:, 2] < -1.9); T.region('trunk', rpoly([(-.655, -1.56), (.655, -1.56), (.675, -1.95), (.66, -2.32), (-.66, -2.32), (-.675, -1.95)], .03, 3), 1, lambda c, n: (n[:, 1] > .42) & (c[:, 1] < 1.02) & (c[:, 2] < -1.45), only='body'); T.region('trunk', [(-.445, .640), (.445, .640), (.445, .88), (.62, .90), (.62, 1.02), (-.62, 1.02), (-.62, .90), (-.445, .88)], 2, tb, only='body')
    T.region('tail', rpoly([(.462, .655), (.90, .655), (.90, .838), (.462, .846)], .02, 3), 2, tb, only='body'); T.region('tail', [(-2.4, .655), (-2.035, .655), (-2.015, .838), (-2.4, .840)], 0, lambda c, n: (n[:, 2] >= -.30) & (n[:, 0] > .3) & (c[:, 2] < -1.9), only='body')
    T.region('tailw', [(.462, .60), (.552, .60), (.552, .90), (.462, .90)], 2, tb, only='tail'); T.region('taila', [(.552, .746), (.95, .746), (.95, .90), (.552, .90)], 2, tb, only='tail'); T.region('taila', [(-2.4, .746), (-1.9, .746), (-1.9, .90), (-2.4, .90)], 0, lambda c, n: (n[:, 2] >= -.30) & (n[:, 0] > .3) & (c[:, 2] < -1.9), only='tail')
    fr = lambda c, n: (n[:, 2] > .28) & (c[:, 2] > 1.8); LP = rpoly([(.395, .598), (.790, .604), (.800, .700), (.420, .712)], .025, 3); T.region('lamp', LP, 2, fr, only='body'); T.region('turn', [(1.80, .606), (2.3, .604), (2.3, .702), (1.85, .698)], 0, lambda c, n: (n[:, 2] <= .60) & (n[:, 0] > .4) & (c[:, 2] > 1.75) & (c[:, 0] > .70), only='body')
    T.region('grille', rpoly([(-.355, .604), (.355, .604), (.372, .708), (-.372, .708)], .02, 3), 2, fr, only='body'); T.region('intake', rpoly([(-.50, .292), (.50, .292), (.465, .392), (-.465, .392)], .02, 3), 2, fr, only='body'); T.region('fog', circ(.625, .345, .048, 20), 2, fr, only='body')
    T.region('fb', [(1.60, 0), (3, 0), (3, .548), (2.0, .552), (1.55, .548)], 0, lambda c, n: c[:, 2] > 1.5, only='body'); T.region('rb', [(-3, 0), (-1.50, 0), (-1.50, .558), (-3, .562)], 0, lambda c, n: c[:, 2] < -1.45, only='body')
    T.thin(); panel(m, T, 'body', PM, two, gap=.004); [panel(m, T, k, PM, two, gap=.0055, depth=.028) for k in ('doorF', 'doorR')]; panel(m, T, 'hood', PM, wt, gap=.006, depth=.02); panel(m, T, 'trunk', PM, wt, gap=.006, depth=.02); [panel(m, T, k, PM, bk, gap=.005, depth=.02) for k in ('fb', 'rb')]; panel(m, T, 'under', 'M_plastic', (.045, .045, .046), sw='rubber', fl=False); panel(m, T, 'cowl', 'M_plastic', (.045, .046, .048), gap=.004, off=-.006, sw='plastic')
    gs = dict(seal=.011, seal_h=.003); [glass(m, T, k, **gs) for k in ('gF', 'gR')]; glass(m, T, 'ws', seal=.018); glass(m, T, 'rs', seal=.018); lenspanel(m, T, 'tail', 'lensr'); lenspanel(m, T, 'taila', 'lensa'); lenspanel(m, T, 'tailw', 'lensw'); lenspanel(m, T, 'turn', 'lensa', off=.002)
    zl = float(S.front(.60, .65)[0][2]); lampbay(m, T, 'lamp', .055, [(.495, .652, float(S.front(.495, .65)[0][2]) - .035, .046), (.640, .650, float(S.front(.64, .65)[0][2]) - .035, .044)]); lampbay(m, T, 'fog', .035, [], sealc=(.05, .05, .052)); panel(m, T, 'grille', 'M_plastic', (.018, .018, .019), gap=.004, off=-.020, depth=.03); panel(m, T, 'intake', 'M_plastic', (.018, .018, .019), gap=.003, off=-.025, depth=.03)
    liner(m, T, [('w', ws, 2, wsw), ('r', rs, 2, rsw), ('a', gf, 0, SIDE), ('b', gr, 0, SIDE), ('l', LP, 2, fr), ('g', rpoly([(-.40, .58), (.40, .58), (.40, .73), (-.40, .73)]), 2, fr), ('i', rpoly([(-.52, .27), (.52, .27), (.52, .41), (-.52, .41)]), 2, fr), ('f', circ(.625, .345, .06, 12), 2, fr), ('w1', circ(zf, r, .40, 20), 0, fw), ('w2', circ(zr, r, .40, 20), 0, fw)], off=.030, tris=1300, col=(.50, .49, .47) if not pol else (.42, .42, .43))
    for z in (zf, zr): arch(m, .52, .820, r, z, ra + .004, 14)
    # 顔: 格子の桟・紋・モール
    for i in range(4): y = .622 + i * .0225; mould(m, [(p - n * .006, n) for p, n in (S.front(x, y) for x in np.linspace(-.345 - i * .004, .345 + i * .004, 9))], .007, .008, c=(.62, .63, .65), sw='chrome')
    p, n = S.front(0, .656); 
    with m.at(**on(p + n * .004, n)): m.lathe([(.038, -.012), (.038, .002), (.030, .006), (0, .006)], n=20, ax='z', c=CHR, sw='chrome'); m.plate((-.025, -.025, .0068), (.025, -.025, .0068), (.025, .025, .0068), (-.025, .025, .0068), 'emblem')
    for y in (.315, .342, .369): mould(m, [(p - n * .012, n) for p, n in (S.front(x, y) for x in np.linspace(-.47, .47, 7))], .008, .008, c=(.05, .05, .052), sw='plastic')
    PL = 2 if pol else 1; p, n = S.front(0, .440); nplate(m, p + V(0, 0, .012), (0, .05, 1), PL); p, n = S.back(0, .748); nplate(m, p - V(0, 0, .010), (0, .16, -1), PL); m.rbox(0, .845, p[2] + .012, .50, .032, .035, r=.010, mat='M_plastic', c=CHR, sw='chrome')
    BL = (.040, .040, .042); mould(m, girth(S, .488, 1.2, -1.22, 1.22, 34), .044, .013, BL); mould(m, [(p, n) for p, n in girth(S, .492, -1.15, PI - 1.22, PI + 1.22, 34)], .044, .013, BL)
    for s in (1, -1):
        mould(m, [S.side(z, .497, s) for z in np.linspace(-.80, -.17, 6)][::s], .044, .012, BL); mould(m, [S.side(z, .497, s) for z in np.linspace(-.125, .905, 8)][::s], .044, .012, BL)
        mould(m, [S.side(z, y, s) for z, y in ((.90, .972), (.55, .975), (.1, .980), (-.5, .985), (-1.09, .994))][::s], .014, .006, c=(.60, .61, .63) if not pol else BL, sw='chrome' if not pol else 'rubber'); mould(m, [S.side(z, y, s) for z, y in ((.925, .985), (.60, 1.196), (.30, 1.388), (.0, 1.420), (-.40, 1.418), (-.64, 1.402), (-.95, 1.205), (-1.125, 1.070))][::s], .012, .006, c=BL, smooth=0) if False else None
        q = [S.side(z, y, s) for z, y in ((-.905, 1.00), (-.895, 1.18))]; m.sweep([q[0][0], q[1][0]], [(-.012, -.004), (.012, -.004), (.012, .003), (-.012, .003)], up=q[0][1], c=BL, sw='rubber')
        mirror(m, V(s * .945, 1.035, .715), V(s * .775, .985, .775), .175, .115, c=wt if pol else W, mat=PM, sg=s, arm=.018, d=.085, sw='gloss')
        [box_lamp(m, *S.side(1.02 + .62, .650, s), .06, .028, 'lensa', .012)] if False else None; m.rbox(s * .60, .27, -1.62, .02, .05, .02, c=BLK) if False else None; mudflap(m, s * .735, .28, zr - ra + .015, .17, .12) if not pol else None
    handle(m, S, -.035, .845, L=.15, h=.026, c=W if not pol else WT, mat=PM, sw='gloss'); handle(m, S, -.985, .858, L=.15, h=.026, c=W if not pol else WT, mat=PM, sw='gloss', key=False); shut(m, S, rpoly([(-1.72, .70), (-1.56, .70), (-1.56, .85), (-1.72, .85)], .03, 3), 1)
    for a, b in ((-.44, -.10), (.13, .49)): wiper(m, S, (a, .968), (b, 1.07), .50)
    [m.rbox(x, .957, 1.075, .20, .008, .03, r=.002, c=(.012, .012, .012), sw='mesh') for x in (-.42, -.18, .18, .42)]
    # 車内
    m.bx(-.70, .70, .235, .275, -1.25, 1.02, r=.01, c=(.10, .10, .105), sw='moq'); m.bx(-.12, .12, .27, .37, -.55, .92, r=.03, c=(.10, .10, .105), sw='moq'); [seat(m, x, .515, -.04, w=.50, back=.58, d=.48, tilt=.28) for x in (-.36, .36)]; seatrow(m, .505, -.86, 1.28); [m.bx(s * .36 - .20, s * .36 + .20, .27, .43, -.24, .18, r=.02, c=BLK) for s in (1, -1)]; [belt(m, s * .665, .55, -.17, 1.24) for s in (1, -1)]
    dash(m, [(.66, .58), (.625, .78), (.70, .885), (1.0, .945), (1.10, .915), (1.06, .50), (.80, .50)], -.735, .735, 7, bow=.04); cluster(m, -.36, .885, .675, .26, .105); steering(m, -.36, .90, .48); m.rbox(0, .745, .625, .21, .25, .03, r=.010, c=(.045, .045, .048)); [m.plate((.09, y - h, .609), (-.09, y - h, .609), (-.09, y + h, .609), (.09, y + h, .609), cl) for y, h, cl in ((.815, .032, 'radio'), (.74, .026, 'btn'), (.68, .02, 'btn'))]; m.rbox(.37, .70, .628, .38, .14, .03, r=.014, c=(.095, .097, .102), sw='vinyl')
    m.rbox(0, .43, .22, .18, .13, .58, r=.025, c=(.09, .092, .097), sw='vinyl'); shifter(m, 0, .48, .36, .15, (0, -.02), boot=.035); lever(m, (0, .50, .02), (0, .56, .20), .012, .014); pedals(m, -.36, .34, .98, 2); rmirror(m, 0, 1.305, .345); [doorcard(m, .745, .40, .955, -.10, .90, s) or doorcard(m, .745, .42, .965, -.98, -.19, s) for s in (1, -1)]; m.bx(-.60, .60, .955, .975, -1.50, -1.16, r=.006, c=(.13, .13, .135), sw='moq'); p, n = S.front(0, 1.30)
    with m.at(**on(p - n * .012, -n)): face_cell(m, 'cert', .06, .06)
    [m.rbox(s * .30, 1.285 + .0, .36, .32, .012, .12, r=.005, rot=rx(-.5), c=(.42, .42, .40), sw='vinyl') for s in (1, -1)]
    # 下まわり
    m.bx(-.68, .68, .185, .235, z0 + .30, z1 - .30, r=.02, c=(.05, .05, .05), sw='rubber'); m.lathe([(0, -.24), (.075, -.23), (.085, -.19), (.085, .19), (.075, .23), (0, .24)], .40, .245, z0 + .42, n=14, ax='z', c=(.32, .30, .28), sw='rust'); pipe(m, [(.40, .245, z0 + .25), (.42, .235, z0 + .10), (.43, .225, z0 - .012)], .026, (.55, .55, .56), 'metal'); [m.tube([(-.70, r, z), (.70, r, z)], .03, 7, c=GRY, sw='rust') for z in (zf, zr)]
    if pol: livery(m, S)
    else: decal(m, S, 't_van', *qback(-.62, -.36, .862, .905), 3, 1, col=(.75, .76, .78)) if False else None; m.tube([(.52, 1.405, -.98), (.525, 1.52, -1.10), (.53, 1.75, -1.30)], [.004, .003, .002], 5, c=(.06, .06, .06))
    grime(m, S, [(zf, r), (zr, r)], -2.10, 2.08, .235, .32, 11 if pol else 5, rust=0 if pol else 1, low=.13, op=.55 if pol else .85); decal(m, S, 'mudlow', *qback(-.72, .72, .25, .42), 10, 3, op=.6, fade=(.1, 0, .1, 0), sub=(.05, 0, .95, 1)); decal(m, S, 'wiper', *qfront(-.62, .62, 1.0, 1.34), 8, 5, off=.001, op=.55, fade=(.05,) * 4)
    wheels4(m, [(x, r, z, r, .195) for z in (zf, zr) for x in (.725, -.725)], lambda m, r, w_, nm: (tyre(m, r, w_, .195, 28), (rim_steel(m, .195, w_, c=(.55, .56, .57), sw='metal', cap=(.70, .71, .73), nut=5, n=26) if pol else rim_cap(m, .195, w_))))
    SEAT(m, 0, -.36, .50, -.02); SEAT(m, 1, .36, .50, -.02); SEAT(m, 2, .36, .5, -.85); SEAT(m, 3, -.36, .5, -.85); lamps(m, .56, .65, z1, .60, .75, z0); m.COL(-w, w, .19, .92, z0, z1); m.COL(-w * .85, w * .85, .92, 1.43, -1.1, .7)
    with m.lod1():
        lodhull(m, f, (-.93, .17, -2.30), (.93, 1.48, 2.30), 900, carlod([(ws, 2, 1), (rs, 2, -1), (gf, 0, 0), (gr, 0, 0)], low=.25, sidec=(lambda c, n: ('M_enamel', WT if c[1] > .79 - c[2] * .0043 or (n[1] > .5 and c[1] > .65) else BK)) if pol else None), .07); [lodlamp(m, s * .60, .652, zl + .012, .36, .09, 1, 'lens') or lodlamp(m, s * .62, .75, z0 + .055, .30, .16, -1, 'lensr') for s in (1, -1)]; lodlamp(m, 0, .655, z1 - .03, .70, .09, 1, 'mesh') if False else m.plate((-.36, .60, z1 - .035), (.36, .60, z1 - .035), (.36, .70, z1 - .045), (-.36, .70, z1 - .045), c=(.03, .03, .03)); [lodwheel(m, x, r, z, r, .195, 12) for x in (.725, -.725) for z in (zf, zr)]
        if pol: m.rbox(0, 1.53, -.1, 1.10, .12, .26, r=.03, mat='M_lamp', sw='lensr')
def livery(m, S):
    """架空の警察の文字と赤色灯"""
    for s in (1, -1): decal(m, S, 't_policew', *qside(-.82, .70, .575, .735, s), 14, 3, off=.003)
    decal(m, S, 't_police', *qback(-.42, .42, .885, .945), 6, 1, off=.003); y = 1.452
    for s in (1, -1): m.rbox(s * .46, y - .012, -.10, .07, .055, .16, r=.010, c=(.05, .05, .052)); m.tube([(s * .52, y - .03, -.10), (s * .575, 1.405, -.10)], .008, 5, c=GRY, sw='metal')
    m.rbox(0, y + .025, -.10, 1.14, .035, .25, r=.012, c=(.04, .04, .043)); 
    with m.part('SIREN', (0, y + .09, -.10), dict(siren=1), ao=False):
        for s in (1, -1):
            pad(m, s * .37, y + .100, -.10, .40, .125, .25, e=.35, e2=.5, n=22, k=8, mat='M_lamp', c=WHITE, sw='lensr'); m.rbox(s * .37, y + .100, -.10, .405, .010, .255, r=.004, c=(.35, .02, .02))
        m.rbox(0, y + .090, -.10, .325, .095, .22, r=.022, c=(.80, .81, .82), sw='gloss'); [m.rbox(0, y + .062 + i * .020, .012, .26, .008, .010, r=.002, c=(.05, .05, .05)) for i in range(4)]
    m.tube([(.42, 1.425, -.62), (.42, 1.70, -.72), (.42, 1.98, -.84)], [.006, .004, .0025], 5, c=BLK); m.lathe([(.022, -.01), (.018, .02), (.006, .03)], .42, 1.425, -.62, n=9, c=BLK); [box_lamp(m, (s * .20, .660, 2.222), (0, 0, 1), .10, .035, 'lensr', .02) for s in (1, -1)]; m.rbox(.30, .985, .82, .16, .05, .09, r=.01, c=(.05, .05, .052)); m.rbox(-.02, .955, .80, .12, .075, .035, r=.008, c=(.04, .04, .042))
@B('sedan', 'car')
def sedan(m): m.tintc = '#c9ccce'; saloon(m)
@B('patrol', 'car', 'police')
def patrol(m): saloon(m, True)
