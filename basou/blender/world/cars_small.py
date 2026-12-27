"""シニアカー・改造シニアカー・自転車・原付"""
from cars import *
A = np.abs
def senior(m, mod=False):
    m.tintc = '#c0151b' if mod else '#8f1d22'; m.aodist = .35; GR = (.17, .172, .18); LG = (.44, .45, .47)
    rf, rr, zf, zr = .13, (.21 if mod else .16), .45, -.40; xr = .315 if mod else .262
    cw = prof(rpoly([(.31, .165, .02), (.655, .165, .03), (.705, .235, .05), (.695, .35, .08), (.63, .475, .08), (.555, .575, .03), (.49, .60, .03), (.435, .575, .03), (.395, .46, .06), (.355, .30, .06), (.32, .235, .03)], seg=5), .006, .8); ra = prof(rpoly([(-.09, .165, .02), (-.10, .30, .05), (-.15, .425, .05), (-.24, .475, .05), (-.50, .47, .05), (-.60, .415, .06), (-.632, .31, .06), (-.62, .205, .04), (-.57, .165, .03)], seg=5), .006, .8)
    hc = spl([(.15, .185), (.30, .192), (.42, .165), (.52, .125), (.60, .10)]); hr = spl([(.15, .245), (.30, .262), (.42, .245), (.48, .215)])
    def f(P):
        x, y, z = A(P[:, 0]), P[:, 1], P[:, 2]; a = rmax(cw(z, y), x - hc(y) + .55 * np.maximum(0, z - .56) ** 1.5, .045); b = rmax(ra(z, y), x - hr(y), .04); fl = rmax(rmax(A(y - .197) - .03, A(z - .13) - .32, .012), x - .235, .03)
        pf = rmax(np.hypot(z - zf, y - rf) - (.186 - .10 * np.maximum(0, x - .27)), A(x - .235) - .066, .022); pf = np.maximum(pf, .115 - y); d = smin(smin(a, fl, .025), pf, .035); R = rr + .052
        pr = rmax(np.hypot((z - zr) * .97, y - rr) - R, A(x - (xr - .02)) - (.115 if mod else .062), .024); pr = np.maximum(pr, .13 - y); return smin(smin(d, b, .02), pr, .045)
    T = hull(f, (0, .09, -.68), (.46, .66, .76), .0105, 9000); S = Surf(f, [(zf, rf, .160), (zr, rr, rr + .032)]); al = lambda c, n: np.ones(len(c), bool)
    for z, y, r, x0 in ((zf, rf, .158, .165), (zr, rr, rr + .030, .20)): T.region('well', np.vstack([circ(z, y, r, 22, 0)[:12], [(z - r, 0), (z + r, 0)]]), 0, lambda c, n, x0=x0, z=z: (c[:, 0] > x0) & (A(c[:, 2] - z) < .3))
    T.region('mat', rpoly([(-.2, -.055), (.2, -.055), (.2, .262), (-.2, .262)], .03, 3), 1, lambda c, n: (n[:, 1] > .5) & (c[:, 1] > .2) & (c[:, 1] < .28), only='body'); T.region('skirt', [(-.9, 0), (.9, 0), (.9, .212), (-.9, .212)], 0, al, only='body'); T.region('hatch', rpoly([(-.115, .30), (.115, .30), (.105, .455), (-.105, .455)], .02, 3), 2, lambda c, n: (n[:, 2] < -.2) & (c[:, 2] < -.5), only='body'); T.region('panelf', rpoly([(-.10, .30), (.10, .30), (.075, .52), (-.075, .52)], .025, 3), 2, lambda c, n: (n[:, 2] < -.2) & (c[:, 2] > .3), only='body')
    T.thin(.0004); panel(m, T, 'body', gap=.003, depth=.012); panel(m, T, 'skirt', 'M_plastic', GR, gap=.003, depth=.02); panel(m, T, 'mat', 'M_plastic', (.6, .6, .6), gap=.004, off=.002, sw='diamond'); panel(m, T, 'hatch', gap=.004); panel(m, T, 'panelf', 'M_plastic', GR, gap=.004)
    m.tintcol = WHITE; arch(m, .17, .305, rf, zf, .158); arch(m, .19, xr + (.10 if mod else .045), rr, zr, rr + .03); m.bx(-.18, .18, .10, .17, -.52, .56, r=.01, c=(.06, .06, .062)); m.tube([(-.24, rf, zf), (.24, rf, zf)], .014, 6, c=GRY, sw='rust'); m.tube([(-.26, rr, zr), (.26, rr, zr)], .02, 6, c=GRY, sw='rust')
    # 飾り線・反射板・文字・汚れ
    for s in (1, -1):
        d = (-s, 0, 0); q = lambda z0, z1, y0, y1: ((s * .2, y0, z0 if s < 0 else z1), (s * .2, y0, z1 if s < 0 else z0), (s * .2, y1, z1 if s < 0 else z0), (s * .2, y1, z0 if s < 0 else z1))
        if mod: decal(m, S, 'flame', *q(-.56, -.10, .285, .455), d, 9, 4, flip=s < 0); decal(m, S, 't_mod', *q(.40, .62, .36, .43), d, 6, 3)
        else: decal(m, S, 't_senior', *q(.41, .60, .37, .415), d, 6, 3)
        decal(m, S, 'mudlow', *q(-.62, -.12, .165, .27), d, 8, 3, sub=(.0, 0, .3, 1)); decal(m, S, 'mudlow', *q(.38, .69, .165, .27), d, 8, 3, sub=(.4, 0, .6, 1)); decal(m, S, 'scratch', *q(-.58, -.30, .22, .34), d, 6, 3)
        p, n = S.side(-.565, .335, s); box_lamp(m, p, n, .055, .028, 'lensa', .008)
    decal(m, S, 'dust', (-.2, .30, .5), (.2, .30, .5), (.2, .55, .6), (-.2, .55, .6), (0, -.3, -1), 6, 5, col=(1, 1, 1))
    # 前照灯・ウインカー・尾灯
    p, n = S.front(0, .385); round_lamp(m, p + n * .036, unit(n + V(0, -.25, 0)), .050, .045, shell=(.06, WHITE, 'M_paint'))
    for s in (1, -1):
        p, n = S.front(s * .125, .345); box_lamp(m, p + n * .002, n, .048, .034, 'lensa', .018, r=.012); p, n = S.back(s * .175, .365); box_lamp(m, p + n * .002, n, .075, .052, 'lensr', .02, r=.012, div=[(.62, 'lensr'), (.38, 'lensa')] if s < 0 else [(.38, 'lensa'), (.62, 'lensr')])
    p, n = S.back(0, .245); 
    with m.at(**on(p, n)): m.rbox(0, 0, .003, .12, .05, .008, r=.003, c=(.03, .03, .03)); m.rbox(0, 0, .008, .10, .034, .006, r=.002, mat='M_lamp', sw='lensr')
    m.bx(-.19, .19, .188, .226, .698, .722, r=.010, c=GR); [m.tube([(s * .13, .20, -.56), (s * .13, .12, -.70)], .010, 6, c=GRY, sw='metal') or m.lathe([(.024, -.010), (.026, 0), (.024, .010)], s * .13, .115, -.705, n=10, ax='x', c=RUBB, sw='rubber') for s in (1, -1)]; [disc(m, .024, h, 10, GRY, 'metal') for h in ()]
    # 座席
    SC = (.10, .10, .115); m.lathe([(.055, .46), (.052, .52), (.034, .53), (.034, .60)], z=-.33, n=14, hard=(2,), c=GRY, sw='metal'); m.rbox(0, .608, -.31, .36, .022, .36, r=.006, c=(.05, .05, .05), sw='metal'); pad(m, 0, .652, -.29, .50, .095, .46, e=.40, e2=.6, n=28, k=10, c=SC, sw='vinyl', belly=-.012); m.tube([(x, .652 + .001, z) for x, z in zip(.252 * se(np.cos(np.arange(24) * PI / 12), .40), -.29 + .232 * se(np.sin(np.arange(24) * PI / 12), .40))], .0045, 5, closed=True, c=(.35, .35, .38), sw='vinyl')
    R = rx(-.14)
    with m.at(0, .66, -.485, R):
        pad(m, 0, .27, -.02, .47, .50, .095, e=.42, e2=.5, n=28, k=12, c=SC, sw='vinyl'); pad(m, 0, .27, -.062, .43, .46, .03, e=.35, e2=.4, n=22, k=6, c=(.12, .12, .125), sw='plastic'); [m.tube([(s * .15, -.06, -.05), (s * .15, .10, -.075), (s * .15, .30, -.082)], .011, 7, c=GRY, sw='metal', smooth_path=6) for s in (1, -1)]
        pad(m, 0, .265, .042, .36, .36, .055, e=.5, e2=.62, n=22, k=10, c=WHITE, sw='zab')
    pad(m, 0, .712, -.27, .42, .058, .40, e=.45, e2=.75, n=24, k=8, c=WHITE, sw='zab', belly=.006); [m.tube([(s * .19, .715, -.46), (s * .22, .68, -.49), (s * .20, .63, -.52)], .004, 4, c=(.75, .62, .3), sw='weave') for s in (1, -1)]
    for s in (1, -1): m.tube([(s * .20, .60, -.36), (s * .268, .605, -.38), (s * .285, .68, -.42), (s * .287, .80, -.44), (s * .287, .825, -.42)], .012, 8, c=GRY, sw='metal', smooth_path=12); pad(m, s * .287, .838, -.31, .062, .045, .31, e=.55, e2=.6, n=16, k=6, c=(.045, .045, .05), sw='vinyl')
    # 杖と杖立て・買い物袋かけ
    cx = -.245; m.lathe([(.022, .0), (.026, .06), (.022, .06), (.02, .01)], cx, .30, -.655, n=10, hard=(1, 2), c=(.05, .05, .05)); m.tube([(cx, .29, -.655), (cx, 1.06, -.655), (cx, 1.135, -.635), (cx, 1.155, -.595), (cx, 1.13, -.555), (cx, 1.105, -.55)], [.009, .011, .012, .013, .013, .011], 9, c=(.62, .52, .45), sw='wood', smooth_path=18); m.lathe([(.013, 0), (.012, .035), (0, .035)], cx, .275, -.655, n=9, c=RUBB, sw='rubber'); m.rbox(cx, .80, -.63, .05, .03, .05, r=.008, c=BLK)
    if not mod: m.tube([(.30, .30, -.60), (.302, .8, -.63), (.305, 1.28, -.66)], .0035, 5, c=(.8, .8, .8), sw='plastic'); g = np.array([[(.305 + .012 * math.sin(u * 5 + v), 1.27 - v * .13 * (1 - u * .1), -.66 - u * .19) for u in np.linspace(0, 1, 7)] for v in np.linspace(0, 1, 4)]); m.grid(g, c=(.95, .36, .06), sw='weave'); m.grid(g, flip=True, c=(.95, .36, .06), sw='weave')
    # ハンドル
    with m.part('STEER', (0, .55, .47), dict(steer=1, tilt=-.35)):
        m.tube([(0, .53, .478), (0, .72, .405), (0, .90, .335)], [.040, .032, .036], 12, c=GR, sw='plastic', smooth_path=8); m.lathe([(.055, 0), (.052, .025), (.040, .04)], 0, .555, .47, n=14, c=GR, sw='plastic')
        with m.at(0, .945, .315, rx(.52)):
            pad(m, 0, .0, 0, .27, .062, .165, e=.45, e2=.6, n=26, k=8, c=(.055, .056, .06), sw='plastic'); 
            with m.at(0, .0325, -.006, rx(-PI / 2) @ rz(PI)): face_cell(m, 'gauge2', .172, .086)
            m.lathe([(.017, .022), (.0165, .036), (.012, .039), (0, .039)], -.107, 0, -.03, n=14, hard=(1,), c=(.75, .1, .06), sw='gloss'); m.lathe([(.012, .022), (.012, .034), (0, .035)], .108, 0, -.03, n=12, c=(.86, .72, .12), sw='gloss'); m.rbox(.108, .032, .022, .014, .012, .030, r=.003, c=CHR, sw='metal')
        m.tube([(-.305, .935, .155), (-.300, .945, .20), (-.262, .955, .262), (-.13, .945, .318), (.13, .945, .318), (.262, .955, .262), (.300, .945, .20), (.305, .935, .155)], .0115, 9, c=LG, sw='metal', smooth_path=34)
        for s in (1, -1):
            m.tube([(s * .306, .9335, .148), (s * .3015, .943, .195), (s * .284, .9515, .232)], .0185, 10, c=(.05, .05, .053), sw='rubber', smooth_path=7); [m.lathe([(.0205, 0), (.0205, .004)], s * (.305 - .001 * k), .936 + .002 * k, .16 + k * .012, n=9, ax='z', c=(.05, .05, .053), sw='rubber') for k in range(4)]; m.tube([(s * .262, .94, .268), (s * .30, .925, .225), (s * .325, .918, .165)], [.007, .006, .008], 6, c=(.7, .7, .72), sw='metal', smooth_path=7)
            mirror(m, V(s * .345, 1.155, .335), V(s * .215, .955, .29), .125, .088, sg=s, arm=.0055, d=.030)
        # 前かご(網)
        w0, w1, y0, y1, z0, z1, e = .155, .195, .61, .835, .535, .765, .032; wire = (.62, .63, .64); q = lambda t: [(-(w0 + (w1 - w0) * t), y0 + (y1 - y0) * t, z0 - .008 * t), (w0 + (w1 - w0) * t, y0 + (y1 - y0) * t, z0 - .008 * t), (w0 + (w1 - w0) * t, y0 + (y1 - y0) * t, z1 + e * t), (-(w0 + (w1 - w0) * t), y0 + (y1 - y0) * t, z1 + e * t)]
        for k in range(6): c4 = q(k / 5); R4 = rpoly([(p[0], p[2]) for p in c4], .02, 2); m.tube(np.stack([R4[:, 0], np.full(len(R4), c4[0][1]), R4[:, 1]], 1), .0022 if k < 5 else .006, 4 if k < 5 else 7, closed=True, c=wire, sw='metal')
        a, b = q(0), q(1)
        for i in range(4):
            j = (i + 1) % 4; n = 8 if i % 2 == 0 else 6
            for t in (np.arange(n) + .5) / n: m.tube([V(a[i]) * (1 - t) + V(a[j]) * t, V(b[i]) * (1 - t) + V(b[j]) * t], .0018, 4, caps=False, c=wire, sw='metal')
        for t in (np.arange(8) + .5) / 8: m.tube([V(a[0]) * (1 - t) + V(a[1]) * t, V(a[3]) * (1 - t) + V(a[2]) * t], .0018, 4, caps=False, c=wire, sw='metal')
        [m.tube([(s * .05, .80, .375), (s * .07, .70, .47), (s * .07, .615, .54)], .008, 6, c=GRY, sw='metal', smooth_path=6) for s in (1, -1)]
    W = [(.243, rf, zf, rf, .085), (-.243, rf, zf, rf, .085), (xr, rr, zr, rr, .165 if mod else .088), (-xr, rr, zr, rr, .165 if mod else .088)]
    def wh(m, r, w, nm):
        if mod: 
            if nm[0] == 'R': tyre(m, r - .012, w, r * .60, 22, 'tread2', 4, grooves=()); lugs(m, r, w, 13, .016, chev=.5)
            else: tyre(m, r, w, r * .60, 20, 'tread2', 5, grooves=(-.12, .12), gd=.006)
            rim_spoke(m, r * .60, w, 5, twin=.16, n=20, c=(.80, .64, .22) if nm[0] == 'R' else (.62, .63, .65), disk=False)
        else: tyre(m, r, w, r * .60, 22, 'tread2', 5, grooves=(-.14, .14), gd=.007); rim_cap5(m, r * .60, w)
    wheels4(m, W, wh)
    if mod:
        YL = (.96, .60, .05); ST = (.66, .67, .69)
        for s in (1, -1):    # 打上げ花火の親玉ふう推進器
            X = s * .395; Y = .565; m.lathe([(0, .17), (.030, .165), (.062, .13), (.080, .06), (.084, -.02), (.084, -.30), (.076, -.34), (.052, -.375), (.050, -.395), (.066, -.44), (.080, -.50), (.076, -.50), (.060, -.44), (.040, -.39), (0, -.385)][::-1], X, Y, -.33, n=22, ax='z', hard=(3, 4, 9, 10), c=ST, sw='metal')
            for z in (-.33 - .04, -.33 - .24): m.lathe([(.0845, z - .014), (.090, z - .012), (.090, z + .012), (.0845, z + .014)], X, Y, 0, n=22, ax='z', hard=(1, 2), c=YL, sw='rustpaint'); m.rbox(X, Y - .092, z, .03, .018, .03, r=.003, c=GRY, sw='metal')
            disc_z(m, X, Y, -.33 - .44, .058, (.05, .025, .015)); m.tube([(X, Y + .083, -.42), (X - s * .03, Y + .12, -.36), (s * .27, Y + .02, -.25), (s * .23, .47, -.20)], .008, 7, c=(.65, .12, .08), sw='rubber', smooth_path=12); m.tube([(X - s * .08, Y - .02, -.37), (s * .26, .50, -.37)], .013, 7, c=GRY, sw='metal'); m.tube([(X - s * .08, Y - .02, -.57), (s * .22, .46, -.55)], .013, 7, c=GRY, sw='metal'); decal_ring(m, X, Y, -.47, .0852, s); m.EMP('LIGHT_BOOST_' + ('L' if s > 0 else 'R'), X, Y, -.84, PI)
            pipe(m, [(s * .10, .20, -.55), (s * .11, .20, -.66), (s * .12, .235, -.76)], .020, (.7, .7, .72), 'metal'); m.tube([(s * .19, .16, .66), (s * .235, .20, .755), (s * .235, .44, .775), (s * .16, .475, .775), (0, .48, .778)], .0165, 10, c=CHR, sw='chrome', smooth_path=22); m.tube([(s * .19, 1.0, -.625), (s * .20, 1.30, -.735)], .010, 7, c=GRY, sw='metal'); m.tube([(s * .19, .62, -.55), (s * .19, 1.0, -.64)], .010, 7, c=GRY, sw='metal')
        m.tube([(-.235, .30, .765), (.235, .30, .765)], .012, 9, c=CHR, sw='chrome')
        af = np.array([(-.11, 0), (-.105, .012), (-.05, .022), (.03, .020), (.10, .004), (.11, -.002), (.04, .002), (-.05, -.002)]); G = [[(x, 1.325 + v * math.cos(.16) + u * math.sin(.16) * -1 + .02 * (1 - (x / .43) ** 2), -.745 - u * math.cos(.16)) for u, v in af] for x in np.linspace(-.43, .43, 13)]; g = np.array(G); q = g.reshape(-1, 3); fl = (vnorm(q, _grc(g)) * (g - g.mean(1, keepdims=True)).reshape(-1, 3)).sum() < 0; m.grid(g, close_u=True, flip=bool(fl), mat='M_enamel', c=YL); [m.poly(rpoly([(-.87, 1.24), (-.63, 1.26), (-.61, 1.36), (-.84, 1.42)], .02, 3), s * .436 - .006, .012, ax=0, mat='M_paint', c=WHITE) for s in (1, -1)]
        with m.at(0, 1.349, -.745, rx(-PI / 2 + .16) @ rz(PI)): m.add([(-.13, -.045, .003), (.13, -.045, .003), (.13, .045, .003), (-.13, .045, .003)], [(0, 1, 2), (0, 2, 3)], 'M_detail', (.75, .1, .1), uv=[AT.uv('t_mod', u, v, True) for u, v in ((0, 0), (1, 0), (1, 1), (0, 1))])
    SEAT(m, 0, 0, .68, -.28); m.EMP('CARGO', 0, .62, .65); lamps(m, .01, .385, .70, .175, .365, -.64); m.COL(-.3, .3, .1, .6, -.62, .70); m.COL(-.25, .25, .6, 1.1, -.62, -.45)
    with m.lod1():
        lodhull(m, f, (-.46, .1, -.68), (.46, .66, .76), 420, lambda c, n: ('M_plastic', GR) if c[1] < .212 else ('M_paint', WHITE), .04); pad(m, 0, .67, -.29, .50, .13, .46, n=10, k=4, c=(.12, .09, .16), sw='zab'); pad(m, 0, .93, -.53, .47, .50, .10, rot=rx(-.14), n=10, k=4, c=(.12, .09, .16), sw='zab'); m.rbox(0, .72, .65, .35, .23, .24, r=.01, c=(.3, .3, .31), sw='metal'); m.tube([(0, .53, .478), (0, .90, .335)], .036, 6, c=GR); m.tube([(-.305, .94, .16), (-.13, .945, .318), (.13, .945, .318), (.305, .94, .16)], .016, 5, c=BLK); [m.tube([(s * .287, .60, -.40), (s * .287, .83, -.44), (s * .287, .838, -.17)], .02, 4, c=BLK) for s in (1, -1)]; [lodwheel(m, x, y, z, r, w) for x, y, z, r, w in W]
        if mod: [m.tube([(s * .395, .565, -.18), (s * .395, .565, -.8)], .08, 8, c=ST, sw='metal') for s in (1, -1)]; m.rbox(0, 1.335, -.745, .86, .025, .2, mat='M_enamel', c=YL)
def _grc(G):
    from carkit import _gridf
    return _gridf(G.shape[0], G.shape[1], True)
def disc_z(m, x, y, z, r, c, sw='rubber'): m.lathe([(0, 0), (r, 0)], x, y, z, n=14, ax='z', c=c, sw=sw)
def decal_ring(m, x, y, z, r, s):
    """推進器の胴に文字"""
    n = 8; a = [(-.5 + i / n) * 1.7 + (0 if s > 0 else PI) for i in range(n + 1)]; P = []; U = []; N = []
    for j, v in enumerate((0, 1)):
        for i, t in enumerate(a): P.append((x + r * math.cos(t), y + r * math.sin(t), z + (.5 - i / n) * 0 + (v - .5) * .06)); N.append((math.cos(t), math.sin(t), 0)); U.append(AT.uv('t_mod', 1 - i / n if s > 0 else i / n, v, True))
    F = [(i, i + 1, n + 2 + i) for i in range(n)] + [(i, n + 2 + i, n + 1 + i) for i in range(n)]; m.add(P, F, 'M_detail', (.8, .12, .1), N=N, uv=U)
def lugs(m, r, w, n, h, chev=.6, t=.030, c=(.05, .05, .052), mat='M_tire', skew=0):
    """農機・悪路用の山(ハの字)"""
    for i in range(n):
        for s in (1, -1):
            a0 = 2 * PI * (i + (.5 if s > 0 else 0)) / n; k = 4; G = []
            for q in np.linspace(0, 1, k): x = s * w * (.02 + .47 * q); a = a0 + s * 0 + chev * q * 2 * PI / n * 1.2; hh = h * (1 - .25 * q); tt = t * (.8 + .4 * q); u = V(0, math.cos(a), math.sin(a)); d = V(0, -math.sin(a), math.cos(a)); b = V(x, 0, 0); R = r - .16 * h * q; G.append([b + u * (R - h) - d * tt * .62, b + u * R - d * tt * .42, b + u * R + d * tt * .42, b + u * (R - h) + d * tt * .62])
            G = np.array(G); uv = [[AT.uv('rubber', .1 + .25 * j, .1 + .25 * i2) for j in range(4)] for i2 in range(k)]; P = G.reshape(-1, 3); q = np.array([(0, 1), (1, 2), (2, 3)])
            for j in range(3): g = G[:, [j, j + 1]]; o = g.mean((0, 1)) - G.mean((0, 1)); fl = (vnorm(g.reshape(-1, 3), _gg(g)) @ o).sum() < 0; m.grid(g, flip=bool(fl), smooth=False, mat=mat, c=c, uvg=np.array(uv)[:, [j, j + 1]])
            e = G[-1]; m.add(e, [(0, 1, 2), (0, 2, 3)] if np.dot(np.cross(e[1] - e[0], e[2] - e[0]), V(s, 0, 0)) > 0 else [(0, 2, 1), (0, 3, 2)], mat, c, uv=[AT.uv('rubber', .1 + .2 * j, .5) for j in range(4)])
def _gg(G):
    from carkit import _gridf
    return _gridf(G.shape[0], G.shape[1], False)
def rim_cap5(m, ri, w, c=(.66, .67, .69)):
    """シニアカーの樹脂ホイール(5つ穴)"""
    hw = w / 2; m.lathe([(ri * 1.03, hw * .80), (ri * 1.04, hw * .93), (ri * .98, hw * .97), (ri * .93, hw * .90), (ri * .90, hw * .55)], n=22, ax='x', hard=(3,), c=c, sw='gloss'); disc(m, ri * .92, hw * .45, 18, (.035, .035, .037)); disc(m, ri * .95, -hw * .6, 14, (.10, .10, .10))
    for i in range(5):
        a = i * 2 * PI / 5; G = np.array([[V(hw * (h - .3 if e else h), ri * R * math.cos(a + t), ri * R * math.sin(a + t)) for t, e in ((-d * 1.15, 1), (-d, 0), (d, 0), (d * 1.15, 1))] for R, d, h in ((.28, .55, .92), (.55, .32, .86), (.93, .30, .80))]); m.grid(G, flip=bool((vnorm(G.reshape(-1, 3), _gg(G))[:, 0]).sum() < 0), c=c, sw='gloss')
    m.lathe([(ri * .36, hw * .7), (ri * .34, hw * 1.0), (ri * .26, hw * 1.08), (0, hw * 1.1)], n=14, ax='x', hard=(1,), c=c, sw='gloss'); m.lathe([(ri * .12, hw * 1.08), (ri * .11, hw * 1.2), (0, hw * 1.22)], n=6, ax='x', hard='all', c=CHR, sw='metal')
@B('seniorcar', 'mobility')
def seniorcar(m): senior(m)
@B('seniorcar_mod', 'mobility')
def seniorcar_mod(m): senior(m, True)
# ================= 自転車・原付 =================
def bwheel(m, name, z, r, w=.036, spokes=28, hub=.020, rimc=CHR, tread=True, drum=0, cast=False):
    """スポーク車輪: タイヤ・リム・ハブ・交差したスポーク・空気口"""
    with m.part(name, (0, r, z), dict(wheel=1, radius=round(r, 3)), ao=False):
        with m.at(0, r, z):
            h = w / 2; R = r - h; sec = [(R + h * .98 * math.cos(a), h * math.sin(a)) for a in np.linspace(-2.45, 2.45, 13)]; m.lathe(sec[::-1] if False else sec, n=44, ax='x', mat='M_tire', c=(.055, .054, .052), sw='rubber')
            for e in (-1, 1): m.lathe([(r - .0025, e * h * .30 - .0014), (r + .0004, e * h * .30), (r - .0025, e * h * .30 + .0014)], n=44, ax='x', mat='M_tire', c=(.04, .04, .04), sw='rubber')
            if tread: [m.sweep([(-h * .62, 0, 0), (0, .0012, 0), (h * .62, 0, 0)], [(-.0025, -.001), (.0025, -.001), (.0025, .0012), (-.0025, .0012)], up=(0, 1, 0), mat='M_tire', c=(.05, .05, .05), sw='rubber') if False else None for a in ()]
            q = R - h * .72; m.lathe([(q + .010, -h * .78), (q + .002, -h * .80), (q - .006, -h * .50), (q - .009, 0), (q - .006, h * .50), (q + .002, h * .80), (q + .010, h * .78)], n=44, ax='x', c=rimc, sw='chrome'); hw = .036 if not drum else .05
            m.lathe([(0, -hw - .016), (.007, -hw - .016), (.007, -hw - .004), (hub * 1.25, -hw), (hub * 1.25, -hw + .004), (hub * .62, -hw + .010), (hub * .62, hw - .010), (hub * 1.25, hw - .004), (hub * 1.25, hw), (.007, hw + .004), (.007, hw + .016), (0, hw + .016)], n=16, ax='x', hard=(3, 4, 7, 8), c=(.62, .63, .64), sw='metal')
            if drum: m.lathe([(drum, -.018), (drum, .030), (drum * .86, .042), (drum * .3, .048), (0, .048)], n=22, ax='x', hard=(1,), c=(.42, .43, .44), sw='metal'); m.lathe([(0, -.022), (drum, -.020)], n=22, ax='x', c=(.3, .3, .3), sw='rust')
            for i in range(spokes): s = 1 if i % 2 else -1; k = 1 if (i // 2) % 2 else -1; a = 2 * PI * i / spokes; b = a + k * .62; rh = drum * .9 if drum else hub * 1.12; m.tube([(s * (hw - .003 if not drum else .016), rh * math.cos(b), rh * math.sin(b)), (s * .003, (q - .008) * math.cos(a), (q - .008) * math.sin(a))], .0011 if not drum else .0017, 3, c=(.78, .79, .80), sw='metal', caps=False)
            m.tube([(0, q - .008, .012), (0, q - .034, .012)], .0032, 5, c=BLK)
def bfender(m, z, y, r, a0, a1, w=.052, c=CHR, mat='M_plastic', sw='chrome', n=17):
    """丸みのある泥よけ(厚みあり)"""
    P = np.array([(0, y + r * math.cos(q), z + r * math.sin(q)) for q in np.linspace(a0, a1, n)]); se_ = [(math.cos(t) * .30 * w - .30 * w, math.sin(t) * w / 2) for t in np.linspace(-1.45, 1.45, 7)]; se_ += [(a - .0022, b * .93) for a, b in se_[::-1]]; o = [(P[i][1] - y) for i in ()]
    G = []
    for i, p in enumerate(P): u = unit(p - V(0, y, z)); G.append([p + u * a + V(b, 0, 0) for a, b in se_])
    G = np.array(G); N = vnorm(G.reshape(-1, 3), __import__('carkit')._gridf(*G.shape[:2], True)).reshape(G.shape); f = (N[:, 3] * (G[:, 3] - V(0, y, z))).sum() < 0; m.grid(G, close_u=True, flip=bool(f), c=c, mat=mat, sw=sw)
def cable(m, P, r=.0028, c=(.05, .05, .052)): m.tube(P, r, 4, c=c, sw='rubber', smooth_path=9, caps=False)
def wbasket(m, x0, x1, y0, y1, za, zb, ex=.05, ez=.06, n=5, c=(.70, .71, .72)):
    """針金の前かご(上が開く)"""
    L = lambda t: [(x0 - ex * t, y0 + (y1 - y0) * t, za - ez * .3 * t), (x1 + ex * t, y0 + (y1 - y0) * t, za - ez * .3 * t), (x1 + ex * t, y0 + (y1 - y0) * t, zb + ez * t), (x0 - ex * t, y0 + (y1 - y0) * t, zb + ez * t)]
    for i in range(n + 1): t = i / n; q = rpoly([(p[0], p[2]) for p in L(t)], .03, 3); m.tube([(a, y0 + (y1 - y0) * t, b) for a, b in q], .0048 if i == n else .0022, 6 if i == n else 3, closed=True, c=c, sw='metal')
    A, B_ = L(0), L(1)
    for k in range(4):
        a, b, e, f = V(A[k]), V(A[(k + 1) % 4]), V(B_[k]), V(B_[(k + 1) % 4])
        for u in np.linspace(.06, .94, 9): m.tube([a + (b - a) * u, e + (f - e) * u], .0018, 3, c=c, sw='metal', caps=False)
    [m.tube([(x0 + (x1 - x0) * u, y0, za), (x0 + (x1 - x0) * u, y0, zb)], .0018, 3, c=c, sw='metal', caps=False) for u in np.linspace(.08, .92, 8)]; [m.tube([(x0, y0, za + (zb - za) * u), (x1, y0, za + (zb - za) * u)], .0018, 3, c=c, sw='metal', caps=False) for u in np.linspace(.15, .85, 4)]
@B('bicycle', 'bike')
def bicycle(m):
    """婦人用の実用車(ままちゃり)"""
    m.tintc = '#6a7f95'; m.aodist = .25; m.aomin = .5; r = .33; zf, zr = .56, -.52; Q = 'M_paint'; BB = V(0, .28, -.08); t = lambda p, rr=.014, c=WHITE, mat=Q, n=10, sw='gloss', k=0: m.tube(p, rr, n, mat=mat, c=c, sw=sw, smooth_path=k); ST = V(0, .62, -.225); Hh, Hl = V(0, .775, .345), V(0, .60, .405)
    t([BB, ST], .0155); t([ST, (0, .845, -.302)], .0125, CHR, 'M_plastic', sw='chrome'); m.lathe([(.020, 0), (.020, .028)], 0, .605, -.22, n=12, c=(.3, .3, .3), sw='metal'); t(bez([Hl + (0, .02, -.01), (0, .43, .235), (0, .31, .08), BB], 12), .0185); t(bez([Hl + (0, .10, -.035), (0, .50, .20), (0, .40, .06), (0, .43, -.145)], 12), .0125); m.tube([Hh, Hl], .021, 12, mat=Q); [m.lathe([(.024, -.008), (.025, .0), (.022, .010)], *p, n=12, c=CHR, sw='chrome') for p in (Hh, Hl)]
    m.lathe([(.024, -.036), (.026, -.030), (.026, .030), (.024, .036)], *BB, n=14, ax='x', mat=Q, c=WHITE)
    for s in (1, -1): t([(s * .016, .605, -.22), (s * .045, .50, -.33), (s * .058, r, zr)], .0075, k=7); t([(s * .024, .28, -.10), (s * .040, .295, -.24), (s * .058, r, zr)], .0088, k=7); m.rbox(s * .060, r, zr, .006, .040, .045, r=.003, c=(.5, .5, .5), sw='metal'); m.lathe([(.009, 0), (.009, .010), (0, .012)] if s > 0 else [(0, -.012), (.009, -.010), (.009, 0)], s * .064, r, zr, n=6, ax='x', c=CHR, sw='metal')
    bwheel(m, 'WHEEL_R', zr, r, hub=.026); bfender(m, zr, r, r + .024, -2.15, .62); [m.tube([(s * .055, r, zr), (s * .030, r - .16, zr - .31)], .0022, 4, c=CHR, sw='metal') for s in (1, -1)]
    # サドル: 形のある座面+ばね
    f = lambda P: np.maximum(np.sqrt((P[:, 0] / (.018 + .078 * sm(-.16, -.36, P[:, 2]) + .008)) ** 2 + ((P[:, 1] - .868 - .016 * sm(-.30, -.44, P[:, 2]) + .10 * P[:, 0] ** 2 * 8) / .030) ** 2 + (np.maximum(np.abs(P[:, 2] + .325) - .095, 0) / .040) ** 2) - 1, -1) * .020
    TS = hull(f, (0, .80, -.50), (.13, .93, -.16), .0065, 900); m.add(TS.V, TS.F, c=(.13, .095, .075), N=TS.grad(TS.V), sw='vinyl')
    with m.at(sc=(-1, 1, 1)): m.add(TS.V, TS.F, c=(.13, .095, .075), N=TS.grad(TS.V), sw='vinyl')
    for s in (1, -1): a = np.linspace(0, 8 * PI, 41); m.tube(np.stack([s * .045 + .017 * np.cos(a), .805 + .045 * a / a[-1], -.395 + .017 * np.sin(a)], 1), .0028, 4, c=CHR, sw='metal'); m.tube([(s * .045, .802, -.40), (s * .018, .806, -.30), (0, .838, -.20)], .004, 5, c=CHR, sw='metal')
    # 荷台・両立スタンド・錠・反射板
    for x in (-.065, 0, .065): m.tube([(x, .70, -.31), (x, .705, -.50), (x, .705, -.78)], .0055, 6, c=CHR, sw='chrome')
    m.tube([(-.065, .705, -.78), (-.03, .705, -.80), (.03, .705, -.80), (.065, .705, -.78)], .0055, 6, c=CHR, sw='chrome', smooth_path=8); [m.tube([(-.065, .705, z), (.065, .705, z)], .0045, 5, c=CHR, sw='chrome') for z in (-.36, -.50, -.64)]; m.tube([(-.05, .714, -.76), (-.05, .722, -.50), (.05, .722, -.50), (.05, .714, -.76)], .0035, 5, c=CHR, sw='metal', smooth_path=12)
    for s in (1, -1): [m.tube([(s * .065, .70, z), (s * .066, r + .015, zr)], .0042, 5, c=CHR, sw='chrome') for z in (-.42, -.70)]; m.tube([(s * .066, r - .005, zr), (s * .085, .16, zr - .035), (s * .115, .012, zr - .055)], .008, 7, c=(.5, .5, .51), sw='metal')
    m.tube([(-.115, .012, zr - .055), (.115, .012, zr - .055)], .008, 7, c=(.5, .5, .51), sw='metal'); m.lathe([(.032, -.004), (.034, .004), (0, .006)], 0, .60, zr - r - .042 + .06, n=16, ax='z', flip=True, mat='M_lamp', sw='lensr'); m.rbox(0, .60, -.836 + .035, .078, .078, .012, r=.012, c=(.05, .05, .052)); m.rbox(-.035, r + .24, zr + .14, .035, .055, .030, r=.008, c=(.10, .10, .105))
    # チェーンケース・ペダル
    cs = [(-.02, .355), (-.13, .362), (-.52, .368), (-.565, .33), (-.52, .292), (-.13, .195), (-.02, .200), (.012, .28)]; m.poly(rpoly(cs, .04, 4), -.066, .022, ax=0, r=.007, mat=Q, c=(.95, .95, .95)); m.poly(rpoly([(a * .9 - .02, .28 + (b - .28) * .55) for a, b in cs[:-1]], .03, 3), -.0675, .003, ax=0, r=.001, c=CHR, sw='chrome')
    with m.part('PEDAL', tuple(BB), dict(pedal=1), ao=False):
        m.tube([BB - (.078, 0, 0), BB + (.062, 0, 0)], .010, 8, c=CHR, sw='metal')
        for s in (1, -1): X = .074 if s > 0 else -.084; a = V(X, .28, -.08); b = V(X * 1.10, .28 - s * .165, -.08); m.sweep([a, b], [(-.010, -.005), (.010, -.005), (.008, .005), (-.008, .005)], up=(1, 0, 0), scale=[1.25, .85], caps=True, c=CHR, sw='chrome'); m.tube([b, b + (s * .098, 0, 0)], .006, 6, c=GRY, sw='metal'); [m.rbox(b[0] + s * .056, b[1], b[2] + d, .086, .024, .026, r=.006, c=(.05, .05, .052), sw='rubber') for d in (-.024, .024)]; [m.rbox(b[0] + s * .056, b[1], b[2] + d, .040, .014, .004, r=.0015, mat='M_lamp', sw='lensa') for d in (-.0385, .0385)]
    with m.part('STEER', (0, .70, .37), dict(steer=1, tilt=-.35)):
        m.tube([Hl, Hh, (0, .905, .298)], .0125, 10, c=CHR, sw='chrome'); m.rbox(0, .912, .300, .040, .040, .052, r=.012, c=CHR, sw='chrome')
        for s in (1, -1): m.tube([(s * .012, .585, .410), (s * .045, .572, .420), (s * .050, .50, .448), (s * .053, r, zf)], [.012, .013, .011, .008], 9, mat=Q, smooth_path=12); m.rbox(s * .055, r, zf, .006, .034, .034, r=.003, c=(.5, .5, .5), sw='metal'); m.tube([(s * .055, r, zf), (s * .028, r - .06, zf + .345)], .0022, 4, c=CHR, sw='metal')
        m.tube([(-.262, .978, .015), (-.268, .985, .095), (-.215, .985, .200), (-.10, .930, .285), (0, .915, .300), (.10, .930, .285), (.215, .985, .200), (.268, .985, .095), (.262, .978, .015)], .0108, 9, c=CHR, sw='chrome', smooth_path=34)
        for s in (1, -1): m.tube([(s * .2675, .985, .115), (s * .266, .982, .06), (s * .2615, .978, .008)], [.0165, .0175, .0165], 10, c=(.06, .045, .035), sw='rubber'); m.tube([(s * .245, .978, .160), (s * .238, .955, .125), (s * .236, .945, .05)], .0045, 6, c=CHR, sw='metal'); m.rbox(s * .243, .982, .165, .026, .022, .028, r=.007, c=(.4, .4, .42), sw='metal'); cable(m, [(s * .24, .985, .18), (s * .16, 1.0, .33), (s * .04, .90, .40), (s * .02, .68, .44)])
        m.lathe([(.022, 0), (.026, .008), (.022, .020), (.0, .026)], .165, .972, .232, n=14, c=CHR, sw='chrome'); m.lathe([(.012, 0), (.012, .012)], .165, .960, .232, n=8, c=BLK)
        wbasket(m, -.150, .150, .665, .905, .425, .690, .035, .05); [m.tube([(s * .05, .668, .55), (s * .055, r + .01, zf)], .0040, 5, c=CHR, sw='metal') for s in (1, -1)]; bfender(m, zf, r, r + .024, -1.05, .95)
        round_lamp(m, (0, .515, .515 + .02), (0, -.05, 1), .034, .035, shell=(.055, CHR, 'M_plastic')); m.tube([(0, .52, .44), (0, .52, .49)], .008, 6, c=GRY, sw='metal')
    bwheel(m, 'WHEEL_F', zf, r); SEAT(m, 0, 0, .90, -.33); SEAT(m, 1, 0, .73, -.55); m.EMP('CARGO', 0, .72, .58); m.EMP('LIGHT_HEAD_L', 0, .515, .56); m.EMP('LIGHT_TAIL_L', 0, .6, -.85, PI); m.COL(-.2, .2, .1, .95, -.85, .85)
    with m.lod1():
        for z in (zf, zr): m.lathe([(r - .04, -.016), (r, 0), (r - .04, .016)], 0, r, z, n=18, ax='x', c=(.05, .05, .05), sw='rubber'); [m.tube([(0, r + (r - .03) * math.cos(a), z + (r - .03) * math.sin(a)), (0, r - (r - .03) * math.cos(a), z - (r - .03) * math.sin(a))], .003, 3, c=CHR, caps=False) for a in np.arange(4) * PI / 4 + .2]
        [m.tube(p, .016, 5, mat=Q) for p in ([Hh, Hl, (0, .40, .20), BB, ST], [ST, (0, r, zr), BB])]; m.tube([Hl, (0, r, zf)], .015, 5, mat=Q); m.tube([ST, (0, .86, -.30)], .012, 4, c=CHR); m.rbox(0, .87, -.34, .15, .05, .22, r=.02, c=(.12, .09, .07)); m.tube([(-.265, .98, .02), (-.2, .985, .2), (0, .915, .30), (.2, .985, .2), (.265, .98, .02)], .013, 4, c=CHR); [m.plate(a, b, c_, d, 'mesh', c=(.6, .6, .6)) for a, b, c_, d in (((-.15, .67, .69), (.15, .67, .69), (.18, .9, .74), (-.18, .9, .74)), ((.15, .67, .69), (.15, .67, .42), (.18, .9, .41), (.18, .9, .74)), ((-.15, .67, .42), (-.15, .67, .69), (-.18, .9, .74), (-.18, .9, .41)))]; m.rbox(0, .705, -.55, .14, .012, .48, r=.004, c=CHR)
@B('scooter', 'bike')
def scooter(m):
    """架空の実用原付(前かごと後ろの木箱)"""
    m.tintc = '#7fb2c9'; m.aodist = .3; r = .27; zf, zr = .60, -.60; Q = 'M_paint'; IV = (.80, .77, .66); E = 'M_enamel'
    # 車体: 前の首から床下を通って尻まで一続き
    def f(P):
        x, y, z = A(P[:, 0]), P[:, 1], P[:, 2]; bd = rmax(prof_b(z, y), x - hb(z) + .10 * np.maximum(0, y - .64), .035); nk = rmax(rmax(A((z - .36) + (y - .62) * .30) - .040, A(y - .60) - .24, .03), x - .052, .025); fl = rmax(rmax(A(y - .285) - .030, A(z - .13) - .20, .02), x - .115, .02); return smin(smin(bd, fl, .05), nk, .06)
    prof_b = prof(rpoly([(-.02, .27, .06), (-.02, .56, .10), (-.12, .695, .06), (-.62, .700, .06), (-.90, .665, .06), (-.965, .595, .05), (-.90, .50, .08), (-.62, .44, .12), (-.36, .36, .10), (-.22, .25, .05)], seg=6), .006, .8); hb = spl([(-.97, .045), (-.85, .095), (-.60, .125), (-.35, .130), (-.15, .110), (.0, .085)])
    T = hull(f, (0, .20, -1.0), (.17, .88, .50), .0085, 5200); S = Surf(f); ax_ = lambda c, n: np.ones(len(c), bool); T.region('cov', rpoly([(-.50, .42), (-.12, .34), (-.10, .58), (-.50, .62)], .04, 4), 0, SIDE); T.region('tail', rpoly([(-.040, .575), (.040, .575), (.040, .655), (-.040, .655)], .012, 3), 2, lambda c, n: (n[:, 2] < -.3) & (c[:, 2] < -.5), only='body'); T.thin(.0004); panel(m, T, 'body', gap=.004, depth=.012); panel(m, T, 'cov', gap=.004, depth=.012); lenspanel(m, T, 'tail', 'lensr')
    # 足よけ(白い樹脂の大きな板)
    v = np.linspace(0, 1, 11); u = np.linspace(-1, 1, 15); G = np.array([[(a * np.interp(t, [0, .25, .6, 1], [.195, .275, .255, .165]), .80 - .555 * t, np.interp(t, [0, .3, .65, 1], [.385, .455, .400, .185]) - .105 * a * a - .03 * abs(a) ** 6) for a in u] for t in v]); G[:, A(u) < .16, 2] += .0; m.grid(G, mat=E, c=IV, flip=bool((vnorm(G.reshape(-1, 3), _gg(G)) @ V(0, 0, 1)).sum() < 0)); m.grid(G - V(0, 0, .007), mat=E, c=tuple(q * .8 for q in IV), flip=not bool((vnorm(G.reshape(-1, 3), _gg(G)) @ V(0, 0, 1)).sum() < 0)); Ed = np.vstack([G[0], G[1:, -1], G[-1, ::-1][1:], G[1:-1, 0][::-1]]); m.tube(Ed - V(0, 0, .0035), .0065, 6, closed=True, mat=E, c=IV)
    # 機関
    m.rbox(0, .285, .00, .17, .17, .21, r=.045, c=(.52, .53, .54), sw='metal'); [m.lathe([(.070, 0), (.074, .012), (.062, .030), (.02, .036), (0, .036)] if s > 0 else [(0, -.036), (.02, -.036), (.062, -.030), (.074, -.012), (.070, 0)], s * .085, .285, -.03, n=20, ax='x', c=(.56, .57, .58), sw='metal') for s in (1, -1)]; [m.rbox(0, .285, .115 + i * .0155, .155 - .004 * abs(i - 4), .150, .0045, r=.002, c=(.50, .50, .50), sw='metal') for i in range(9)]; m.lathe([(.045, .10), (.045, .255), (.052, .258), (.050, .285), (0, .290)], 0, .285, 0, n=16, ax='z', c=(.45, .45, .45), sw='metal'); m.rbox(0, .40, .03, .07, .10, .09, r=.02, c=(.14, .14, .145), sw='metal')
    pipe(m, [(-.03, .23, .20), (-.05, .14, .16), (-.115, .13, -.06), (-.135, .20, -.32)], .0135, (.72, .70, .66), 'chrome'); m.lathe([(.013, -.36), (.040, -.32), (.043, .22), (.030, .27), (.012, .28)][::1], -.145, .245, -.62, n=16, ax='z', c=(.72, .72, .73), sw='chrome'); m.lathe([(.010, -.40), (.010, -.36)], -.145, .245, -.62, n=8, ax='z', c=BLK); m.rbox(-.182, .255, -.56, .006, .040, .24, r=.003, c=CHR, sw='chrome')
    # 後ろ足回り・スタンド・足置き
    for s in (1, -1): m.sweep([(s * .082, .30, -.12), (s * .086, .29, -.36), (s * .082, r, zr)], [(-.010, -.022), (.010, -.022), (.010, .022), (-.010, .022)], smooth_path=6, caps=True, mat=Q, c=(.95, .95, .95)); m.tube([(s * .092, r + .01, zr), (s * .098, .56, -.545)], .0165, 10, c=CHR, sw='chrome'); a = np.linspace(0, 12 * PI, 61); m.tube(np.stack([s * .095 + .024 * np.cos(a), .32 + .20 * a / a[-1], zr + .055 * a / a[-1] + .024 * np.sin(a)], 1), .0042, 4, c=(.75, .75, .76), sw='metal'); m.tube([(s * .06, .225, .02), (s * .235, .222, .02)], .009, 8, c=GRY, sw='metal'); m.lathe([(.017, 0), (.019, .05), (.017, .085), (0, .087)] if s > 0 else [(0, -.087), (.017, -.085), (.019, -.05), (.017, 0)], s * .165, .222, .02, n=10, ax='x', c=RUBB, sw='rubber')
    m.rbox(-.098, .315, -.36, .022, .105, .50, r=.010, mat=Q, c=(.95, .95, .95)); m.tube([(.05, .22, -.18), (.12, .10, -.17), (.175, .012, -.12)], .008, 7, c=GRY, sw='metal'); [m.tube([(s * .05, .22, -.20), (s * .085, .14, -.38)], .009, 7, c=IRON_, sw='rust') for s in (1, -1)]; m.tube([(.085, .20, .12), (.12, .19, .22), (.155, .195, .25)], .006, 6, c=CHR, sw='metal'); m.lathe([(.011, 0), (.011, .045)], .155, .195, .25, n=8, ax='x', c=RUBB, sw='rubber')
    bfender(m, zr, r, r + .040, -1.95, .55, .125, WHITE, Q, 'gloss'); m.rbox(0, .455, -.893, .10, .012, .07, r=.004, c=BLK); nplate(m, (0, .47, -.945), (0, .18, -1), 1, .19, .115); [round_lamp(m, (s * .125, .575, -.90), (0, 0, -1), .027, .02, sw='gloss', rimc=BLK, lens='M_lamp', bulb=False) for s in ()]
    for s in (1, -1): m.tube([(s * .05, .60, -.90), (s * .115, .60, -.905)], .007, 6, c=BLK); m.lathe([(.028, -.03), (.030, 0), (.026, .012), (0, .016)], s * .135, .60, -.905, n=14, ax='z', flip=True, mat='M_lamp', sw='lensa')
    # 座席・荷台・木箱
    pad(m, 0, .745, -.33, .255, .085, .56, e=.45, e2=.55, n=30, k=10, c=(.050, .044, .040), sw='vinyl', belly=-.008); m.tube([(x, .728, z) for x, z in zip(.129 * se(np.cos(np.arange(28) * PI / 14), .45), -.33 + .282 * se(np.sin(np.arange(28) * PI / 14), .45))], .0042, 5, closed=True, c=CHR, sw='chrome'); m.tube([(-.125, .735, -.40), (0, .795, -.40), (.125, .735, -.40)], .008, 6, sq=.4, c=(.04, .035, .03), sw='vinyl', smooth_path=10)
    for x in (-.11, -.04, .04, .11): m.tube([(x, .722, -.62), (x, .728, -.97)], .006, 6, c=CHR, sw='chrome')
    m.tube([(-.11, .728, -.97), (.11, .728, -.97)], .006, 6, c=CHR, sw='chrome'); X, Z0, Z1, Y0, Y1 = .178, -.975, -.640, .738, 1.045
    for k in range(3): y = Y0 + .052 + k * .102; [m.rbox(s * X, y, (Z0 + Z1) / 2, .012, .092, Z1 - Z0, r=.003, c=(.86, .72, .52), sw='wood') or m.rbox(0, y, z, 2 * X + .012, .092, .012, r=.003, c=(.90, .76, .55), sw='wood') for s, z in ((1, Z0), (-1, Z1))]
    [m.rbox(s * (X - .016), (Y0 + Y1) / 2, z + d, .022, Y1 - Y0, .022, r=.003, c=(.75, .62, .45), sw='wood') for s in (1, -1) for z, d in ((Z0, .016), (Z1, -.016))]; m.rbox(0, Y0 + .008, (Z0 + Z1) / 2, 2 * X, .012, Z1 - Z0, r=.003, c=(.7, .58, .42), sw='wood'); m.add([(.14, .84, Z0 - .0075), (-.14, .84, Z0 - .0075), (-.14, .92, Z0 - .0075), (.14, .92, Z0 - .0075)], [(0, 1, 2), (0, 2, 3)], 'M_detail', (.10, .16, .36), N=np.tile([0, 0, -1.], (4, 1)), uv=[(*AT.uv('t_van', a, b, True), 1) for a, b in ((0, 0), (1, 0), (1, 1), (0, 1))]); cable(m, [(X + .012, .74, -.80), (X + .012, 1.05, -.80), (0, 1.056, -.80), (-X - .012, 1.05, -.80), (-X - .012, .74, -.80)], .0045, (.10, .10, .11))
    with m.part('STEER', (0, .72, .42), dict(steer=1, tilt=-.38)):
        fh = lambda P: smin(smin(rcz(P, (0, .975, .285), (0, .915, .375), .062, .076, 1.25), rcz(P, (0, .90, .36), (0, .66, .455), .058, .040, 1.05), .05), rcz(P, (-.17, .995, .262), (.17, .995, .262), .026, .026), .05); TH = hull(fh, (0, .60, .18), (.24, 1.08, .52), .0085, 1500)
        for s in (1, -1):
            with m.at(sc=(s, 1, 1)): m.add(TH.V, TH.F, Q, WHITE, N=TH.grad(TH.V))
        round_lamp(m, (0, .925, .452), (0, .04, 1), .066, .055, bulge=.22); m.rbox(0, .925, .425, .02, .02, .03, r=.005, c=BLK)
        with m.at(0, 1.047, .285, rx(-.62) @ rx(0)): m.lathe([(.046, 0), (.046, .006), (.041, .007)], n=22, c=CHR, sw='chrome'); q = np.arange(20) * PI / 10; m.add(np.stack([.041 * np.sin(q), np.full(20, .0065), .041 * np.cos(q)], 1), tess_fan(20), uv=[AT.uv('gauge', .27 + .20 * math.sin(a) * -1, .5 + .42 * math.cos(a)) for a in q], N=np.tile([0, 1, 0], (20, 1)))
        for s in (1, -1):
            m.tube([(s * .16, .997, .262), (s * .235, .995, .245), (s * .325, .972, .175)], .011, 9, c=CHR, sw='chrome', smooth_path=8); m.tube([(s * .245, .993, .238), (s * .325, .972, .175)], [.0175, .0165], 11, c=(.05, .05, .052), sw='rubber'); m.lathe([(.021, 0), (.019, .006), (0, .007)] if s > 0 else [(0, -.007), (.019, -.006), (.021, 0)], s * .326, .972, .174, n=10, ax='x', c=BLK); m.rbox(s * .205, .998, .255, .05, .036, .042, r=.012, c=(.06, .06, .062)); m.tube([(s * .205, .990, .275), (s * .25, .982, .285), (s * .315, .965, .225)], .0055, 6, c=CHR, sw='metal', smooth_path=7)
            m.tube([(s * .195, 1.01, .262), (s * .215, 1.08, .275), (s * .265, 1.165, .268)], .0055, 6, c=CHR, sw='chrome', smooth_path=8); m.lathe([(.0, -.018), (.035, -.014), (.050, 0), (.050, .006), (.046, .008)][::1], s * .275, 1.195, .262, n=20, ax='z', flip=True, c=CHR, sw='chrome'); q = np.arange(18) * PI / 9; m.add(np.stack([s * .275 + .047 * np.sin(q), 1.195 + .047 * np.cos(q), np.full(18, .2535)], 1), tess_fan(18), c=(.86, .90, .93), N=np.tile([0, 0, -1.], (18, 1)), sw='chrome'); m.lathe([(.046, .0), (0, .0)], s * .275, 1.195, .2545, n=18, ax='z', flip=True, c=(.86, .90, .93), sw='chrome') if False else None
            m.tube([(s * .06, .90, .40), (s * .115, .90, .405)], .007, 6, c=BLK); m.lathe([(.026, -.03), (.028, 0), (.024, .012), (0, .016)], s * .135, .90, .415, n=14, ax='z', mat='M_lamp', sw='lensa'); m.tube([(s * .072, .665, .435), (s * .074, .45, .52), (s * .074, r + .02, zf - .035)], [.024, .023, .020], 11, mat=Q, smooth_path=8); m.sweep([(s * .074, r + .035, zf - .055), (s * .074, r, zf)], [(-.008, -.016), (.008, -.016), (.008, .016), (-.008, .016)], hard=True, caps=True, mat=Q); m.lathe([(.013, -.012), (.013, .012), (0, .014)], s * .082, r, zf, n=8, ax='x', c=CHR, sw='metal'); cable(m, [(s * .20, .985, .29), (s * .12, .93, .42), (s * .05, .76, .47), (s * .04, .55, .43)])
        m.sweep([(-.075, .655, .44), (.075, .655, .44)], [(-.03, -.018), (.03, -.018), (.03, .018), (-.03, .018)], hard=True, caps=True, mat=Q); bfender(m, zf, r, r + .038, -1.25, 1.05, .125, WHITE, Q, 'gloss'); wbasket(m, -.145, .145, .745, .925, .50, .74, .03, .04, 4)
    bwheel(m, 'WHEEL_F', zf, r, .062, 24, .024, drum=.055); bwheel(m, 'WHEEL_R', zr, r, .066, 24, .024, drum=.060)
    for s in (1, -1): decal(m, S, 'mudlow', *qside(-.86, -.20, .42, .52, s), 8, 2, op=.8, flip=s < 0); decal(m, S, 'scratch', *qside(-.5, -.2, .48, .58, s), 4, 2); decal(m, S, 'rustspot', *qside(-.82, -.74, .56, .62, s), 3, 2)
    SEAT(m, 0, 0, .79, -.28); SEAT(m, 1, 0, .79, -.55); m.EMP('LIGHT_HEAD_L', 0, .925, .48); m.EMP('LIGHT_TAIL_L', 0, .615, -.97, PI); m.COL(-.22, .22, .12, 1.0, -.95, .85)
    with m.lod1():
        lodhull(m, f, (-.17, .20, -1.0), (.17, .88, .50), 420, None, .045) if False else m.bx(-.11, .11, .42, .69, -.93, -.05, r=.05, mat=Q); m.bx(-.07, .07, .24, .36, -.2, .35, mat=Q); m.grid(G[::5, ::7], mat=E, c=IV); m.grid(G[::5, ::7], mat=E, c=IV, flip=True); m.bx(-.08, .08, .2, .37, -.10, .22, c=(.4, .4, .4), sw='metal'); m.bx(-.125, .125, .705, .785, -.61, -.05, r=.03, c=(.05, .045, .04)); m.bx(-.18, .18, .738, 1.045, -.98, -.635, c=(.86, .72, .52), sw='wood'); m.sweep([(0, .98, .29), (0, .90, .38), (0, .62, .47)], [(-.06, -.05), (.06, -.05), (.06, .05), (-.06, .05)], mat=Q, caps=True); m.tube([(-.32, .972, .18), (-.17, 1, .26), (.17, 1, .26), (.32, .972, .18)], .015, 4, c=CHR); lodlamp(m, 0, .925, .47, .12, .12, 1, 'lens'); lodlamp(m, 0, .615, -.97, .08, .08, -1, 'lensr')
        for z in (zf, zr): m.lathe([(0, -.012), (r - .05, -.02), (r - .05, -.03), (r, 0), (r - .05, .03), (r - .05, .02), (0, .012)], 0, r, z, n=16, ax='x', c=(.07, .07, .072), sw='rubber'); bfender(m, z, r, r + .04, -1.2, .9, .12, WHITE, Q, 'gloss', 6)
IRON_ = (.095, .09, .085)
def rcz(P, a, b, ra, rb, sx=1.):
    a, b = V(a), V(b); q = P.copy(); q[:, 0] = q[:, 0] / sx; a = a / [sx, 1, 1]; b = b / [sx, 1, 1]; ba = b - a; t = np.clip(((q - a) @ ba) / max(ba @ ba, 1e-9), 0, 1); return np.linalg.norm(q - (a + t[:, None] * ba), axis=1) - (ra + (rb - ra) * t)
