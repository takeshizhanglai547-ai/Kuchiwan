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
    T = hull(f, (0, .09, -.68), (.46, .66, .76), .0105, 3400 if mod else 3900); S = Surf(f, [(zf, rf, .160), (zr, rr, rr + .032)]); al = lambda c, n: np.ones(len(c), bool)
    for z, y, r, x0 in ((zf, rf, .158, .165), (zr, rr, rr + .030, .20)): T.region('well', np.vstack([circ(z, y, r, 22, 0)[:12], [(z - r, 0), (z + r, 0)]]), 0, lambda c, n, x0=x0, z=z: (c[:, 0] > x0) & (A(c[:, 2] - z) < .3))
    T.region('mat', rpoly([(-.2, -.055), (.2, -.055), (.2, .262), (-.2, .262)], .03, 3), 1, lambda c, n: (n[:, 1] > .5) & (c[:, 1] > .2) & (c[:, 1] < .28), only='body'); T.region('skirt', [(-.9, 0), (.9, 0), (.9, .212), (-.9, .212)], 0, al, only='body'); T.region('hatch', rpoly([(-.115, .30), (.115, .30), (.105, .455), (-.105, .455)], .02, 3), 2, lambda c, n: (n[:, 2] < -.2) & (c[:, 2] < -.5), only='body'); T.region('panelf', rpoly([(-.10, .30), (.10, .30), (.075, .52), (-.075, .52)], .025, 3), 2, lambda c, n: (n[:, 2] < -.2) & (c[:, 2] > .3), only='body')
    panel(m, T, 'body', gap=.003, depth=.012); panel(m, T, 'skirt', 'M_plastic', GR, gap=.003, depth=.02); panel(m, T, 'mat', 'M_plastic', (.6, .6, .6), gap=.004, off=.002, sw='diamond'); panel(m, T, 'hatch', gap=.004); panel(m, T, 'panelf', 'M_plastic', GR, gap=.004)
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
