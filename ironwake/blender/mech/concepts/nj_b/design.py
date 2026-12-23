# joints (left = +X)
LEAN = 9.0     # the torso block is slung nose-down (baked into the rest geometry)
PELVIS = V((0, .15, 5.45)); TORSO = V((0, .15, 6.20))
UP = V((0, 0, .40))
_L = Matrix.Translation(TORSO) @ Matrix.Rotation(math.radians(LEAN), 4, 'X') @ Matrix.Translation(-TORSO)


def TL(p):
    return _L @ V(p)


HIP = V((1.34, .22, 5.35)); KNEE = V((2.02, -1.62, 4.18)); HOCK = V((2.36, 1.32, 2.66)); TOE = V((2.56, -.42, .70))
FOOT_YAW = 9.0
SHO = TL((2.44, .10, 7.92)); ELB = V((3.10, .62, 6.72)); WRI = V((3.20, -1.55, 6.12))
HEAD = TL((0, -1.0, 8.12)); EYE = TL((0, -1.72, 8.12))
MAST = TL((-1.00, 1.62, 8.72)); POD = TL((1.02, 1.55, 8.42))
MAST_TILT = 16.0       # stowed: raked back from vertical (deg)
MAST_OUT = 5.0


def mx(p):
    return V((-p[0], p[1], p[2]))


NODES = {'pelvis': ('root', PELVIS), 'torso': ('pelvis', TORSO), 'head': ('torso', HEAD),
         'shoulder_R': ('torso', MAST), 'shoulder_L': ('torso', POD)}
for s, m in (('L', lambda p: V(p)), ('R', mx)):
    NODES.update({f'thigh_{s}': ('pelvis', m(HIP)), f'shin_{s}': (f'thigh_{s}', m(KNEE)), f'foot_{s}': (f'shin_{s}', m(HOCK)),
                  f'arm_{s}': ('torso', m(SHO)), f'forearm_{s}': (f'arm_{s}', m(ELB)), f'weapon_{s}': (f'forearm_{s}', m(WRI))})
PARTS = {}


def put(name, *gs):
    PARTS.setdefault(name, Geo()).merge(*gs)


def in_(p, d):
    return P.offset_poly(ccw(p), d)


def lathe_wall(*a, **k):
    pass


# ============================================================ LEG
def leg_thigh():
    M, L = LF(HIP, KNEE)
    g = Geo()
    g.merge(slab([(-.42, -.1), (.45, -.1), (.36, L), (-.34, L)], -.42, .42, mat=GUN, dep=(0, 0), bev=.012))
    # outer actuator housing: one big plane with a stepped second layer
    outer = [(.55, -.86), (1.02, -.30), (1.02, .92), (.62, 1.72), (.10, 1.72), (-.30, 1.18), (-.86, .72), (-.86, -.30), (-.40, -.86)]
    g.merge(slab(outer, .46, .92, ins=(0, .07), dep=(0, .07), mat=BLK, bev=.014))
    up = [(.42, -.62), (.84, -.18), (.84, .78), (.40, 1.42), (.14, 1.42), (-.62, .55), (-.62, -.20), (-.30, -.62)]
    g.merge(skin(up, .92, [((0, .72), (.35, 1))], mats=(GRY, BLK), t=.06, margin=0))
    g.merge(slab([(.50, -.2), (.90, .05), (.90, .9), (.52, 1.55), (-.10, 1.5), (-.62, .7), (-.62, 0), (-.3, -.2)], -.74, -.48, ins=(.07, 0), dep=(.07, 0), mat=BLK2, bev=.014))
    # front glacis: two planes and a crimson actuator slot
    g.merge(hull([(x * k, y, z) for x in (-1, 1) for k, y, z in [(.40, .70, -.55), (.44, 1.14, -.08), (.44, 1.14, .80), (.36, .74, 1.55), (.36, .3, 1.5), (.40, .3, -.5)]], GRY, .014))
    g.merge(bx(-.22, .22, 1.10, 1.19, .02, .66, CRM, .01))
    for z in (.14, .34, .54):
        g.merge(bx(-.18, .18, 1.17, 1.215, z - .05, z + .05, DRK, .005))
    # twin drive cylinders under the boom
    for x in (-.22, .22):
        g.merge(K.ram((x, -.78, -.02), (x, -.50, L - .06), r=.18, rod=.10, frac=.62, segs=16, sleeve_mat=GUN, eye_mat=CRM, eyes=True))
    for x in (-.56, .56):
        g.merge(slab([(.42, L - .9), (.50, L), (.24, L + .46), (-.24, L + .46), (-.50, L), (-.34, L - .9)], x - .08, x + .08, mat=CRM, dep=(0, 0), bev=.012))
    g.transform(M)
    g.merge(drumx(HIP, .74, 1.60, GUN, CRM, bolts=0))
    g.merge(hubcap(HIP.x + .94, HIP.y - .02, HIP.z + .02, .42))
    g.merge(drumx(KNEE, .44, 1.60, GUN, None))
    g.merge(hubcap(KNEE.x + .78, KNEE.y, KNEE.z, .40))
    return g


def leg_shin():
    M, L = LF(KNEE, HOCK)
    g = Geo()
    g.merge(slab([(-.42, 0), (.40, 0), (.34, L), (-.34, L)], -.36, .36, mat=GUN, dep=(0, 0), bev=.012))
    # side slabs: straight blade lines, cut open at the back for the rams
    outer = [(.34, -1.05), (.80, -.80), (1.02, .10), (.50, 2.62), (.26, 2.92), (-.16, 2.92), (-.30, 2.5), (-.26, 1.35), (-.84, .92), (-.90, .22), (-.36, -.32)]
    g.merge(slab(outer, .54, .96, ins=(0, .07), dep=(0, .07), mat=BLK, bev=.014))
    pan = [(.42, -.30), (.84, .22), (.50, 2.05), (.02, 2.2), (-.14, 1.95), (-.14, .95), (-.60, .60), (-.60, .30)]
    g.merge(skin([(.36, -.30), (.84, .15), (.42, 2.40), (.04, 2.40), (.02, .6)], .96, [((0, 1.12), (-.3, 1))], mats=(BLK, GRY), t=.055, margin=0))
    g.merge(slab(outer, -.90, -.54, ins=(.07, 0), dep=(.07, 0), mat=BLK, bev=.014))
    # knee ram: planar shield, chisel-pointed up and forward
    # knee ram: square-shouldered chisel in two stepped slabs
    kn = [(s * x, y, z) for s in (1, -1) for x, y, z in [(.62, .72, -1.22), (.74, 1.02, -.80), (.70, 1.16, .02), (.30, .78, 1.75), (.30, .5, 1.75), (.62, .5, -1.1), (.70, .5, 0),
                                                        (.34, 1.02, -1.05), (.32, 1.32, -.02), (.12, .92, 1.75)]]
    g.merge(hull(kn, GRY, .014))
    g.merge(hull([(s * x, y, z) for s in (1, -1) for x, y, z in [(.30, 1.10, -.92), (.27, 1.36, -.10), (.10, 1.16, .92), (.30, .9, -.92), (.27, 1.1, -.1), (.10, .9, .92)]], BLK, .012))
    g.merge(hull([(s * x, y, z) for s in (1, -1) for x, y, z in [(.30, .66, 1.86), (.26, .56, 2.70), (.30, .2, 1.86), (.26, .2, 2.7)]], BLK2, .012))
    # calf thruster block
    g.merge(hull([(x, y, z) for x in (-.48, .48) for y, z in [(-.45, -.15), (-1.12, .10), (-1.30, .85), (-.95, 1.05), (-.3, .95)]], BLK2, .014))
    g.merge(bell((0, -1.12, .92), (0, -.55, 1), .17, .32, .36))
    for x in (-.25, .25):
        g.merge(K.ram((x, -.60, 1.05), (x, -.56, L + .02), r=.19, rod=.115, frac=.50, segs=16, sleeve_mat=GUN, eye_mat=CRM, eyes=True))
    for x in (-.62, .62):
        g.merge(slab([(.40, L - 1.0), (.54, L), (.26, L + .52), (-.26, L + .52), (-.54, L), (-.26, L - 1.0)], x - .09, x + .09, mat=CRM, dep=(0, 0), bev=.012))
    g.transform(M)
    g.merge(drumx(HOCK, .52, 1.70, GUN, CRM))
    g.merge(hubcap(HOCK.x + .84, HOCK.y, HOCK.z, .47))
    return g


def claw(yaw, root, l, w, h, tw=.62):
    """Claw PLATE: a broad planar slab, crimson knuckle, chiselled steel tooth."""
    g = Geo()
    m = l * .60
    g.merge(hull([(s * w * k, y, z) for s in (-.5, .5) for k, y, z in [(1, .15, .07), (1, .15, h * .62), (.62, 0, h), (.56, -m, h * .56), (.92, -m, h * .32), (.92, -m, .07)]], BLK, .014))
    g.merge(bx(-w * .40, w * .40, -m - .07, -m + .02, .04, h * .42, CRM, .008))
    g.merge(hull([(s * w * k, y, z) for s in (-.5, .5) for k, y, z in [(.98, -m - .07, 0), (.98, -m - .07, h * .34), (.60, -m - .07, h * .58), (tw * .7, -l * .97, h * .17), (tw, -l, .0)]], GRY, .012))
    g.merge(hull([(s * w * k, y, z) for s in (-.5, .5) for k, y, z in [(tw * .84, -l * .94, .02), (tw * .70, -l * .94, h * .22), (tw * .62, -l - .13, .05), (tw * .62, -l - .13, 0)]], STL, .006))
    return g.transform(Matrix.Translation(root) @ Matrix.Rotation(math.radians(yaw), 4, 'Z'))


def leg_foot():
    M, L = LF(HOCK, TOE)
    g = Geo()
    g.merge(slab([(-.36, 0), (.36, 0), (.42, L), (-.42, L)], -.40, .40, mat=GUN, dep=(0, 0), bev=.012))
    side = [(.34, -.70), (.62, -.40), (.66, .40), (.94, 1.55), (.90, 2.10), (.20, 2.42), (-.62, 2.05), (-.70, 1.5), (-.46, .45), (-.50, -.40), (-.26, -.70)]
    g.merge(slab(side, .42, .82, ins=(0, .07), dep=(0, .07), mat=BLK, bev=.014))
    g.merge(skin(in_(side, .16), .82, [((0, .75), (-.25, 1))], mats=(BLK, GRY), t=.05, margin=0))
    g.merge(slab(side, -.78, -.42, ins=(.07, 0), dep=(.07, 0), mat=BLK, bev=.014))
    g.merge(hull([(x * k, y, z) for x in (-1, 1) for k, y, z in [(.38, .50, -.40), (.38, .78, .1), (.40, 1.12, 1.45), (.40, 1.08, 1.95), (.36, .4, 2.1), (.36, .3, -.3)]], GRY, .014))
    g.transform(M)
    f = Geo()
    f.merge(hull([(x, y, z) for x, y in [(-.86, -.50), (.86, -.50), (1.02, .05), (.70, .95), (-.70, .95), (-1.02, .05)] for z in (.05, .40)] +
                 [(x, y, .80) for x, y in [(-.52, -.25), (.52, -.25), (.50, .66), (-.50, .66)]], BLK2, .014))
    for s in (1, -1):
        f.merge(claw(s * 8, V((s * .47, -.42, 0)), 2.05, .86, .62, .55))          # twin shovel plates
        f.merge(claw(s * 64, V((s * .70, .02, 0)), 1.12, .74, .46, .7))           # outriggers
        f.merge(K.ram((s * .36, -.10, .78), (s * .62, -1.15, .40), r=.085, frac=.55, segs=12, eyes=True, eye_mat=CRM))
    f.merge(claw(180, V((0, .80, 0)), 1.15, .92, .56, .7))
    f.transform(Matrix.Translation(V((TOE.x, TOE.y, 0))) @ Matrix.Rotation(math.radians(FOOT_YAW), 4, 'Z'))
    return g.merge(f)


# ============================================================ PELVIS
def pelvis():
    g = Geo()
    g.merge(bx(-.86, .86, -.45, .80, 4.50, 5.36, GUN, .015, .12))
    g.merge(drumx((0, .20, 4.95), .52, 2.2, CRM, None, bolts=0))
    g.merge(hull(sym([(.50, -.45, 5.45), (.62, -1.08, 5.22), (.50, -1.26, 4.80), (.22, -.80, 4.00), (.42, -.35, 4.25), (.6, -.3, 5.4)]), BLK, .014))
    g.merge(bx(-.16, .16, -1.30, -1.0, 4.66, 5.06, CRM, .012, .04))
    g.merge(hull(sym([(.60, .7, 5.45), (.64, 1.45, 5.35), (.54, 1.62, 4.95), (.30, 1.15, 4.20), (.5, .65, 4.4)]), BLK, .014))
    for s in (1, -1):
        w = bx(.70, 1.10, -.30, .60, 5.18, 5.52, CRM, .012, .05)
        g.merge(w if s > 0 else flipx(w))
    g.merge(K.drum((0, .15, 5.60), (0, 0, 1), 1.02, .56, mat=CRM, rim=GUN, accent=GUN, segs=36, bolts=0, step=.02))
    return g


# ============================================================ TORSO (authored level, then leaned)
def torso():
    g = Geo()
    spine = [(-1.45, 6.20), (-1.95, 6.75), (-1.55, 7.20), (-.6, 7.45), (.9, 8.15), (1.35, 7.95), (1.50, 6.45), (.9, 5.92), (-.7, 5.92)]
    g.merge(slab(spine, -.84, .84, mat=GUN, dep=(0, 0), bev=.012))
    # prow: long chisel nose with a hard shoulder line
    g.merge(hull(sym([(.26, -3.05, 6.86), (.30, -2.98, 6.62), (.98, -1.62, 7.22), (1.08, -1.40, 6.60), (.84, -.9, 5.98), (.36, -2.05, 6.06), (.8, -.8, 7.35), (.30, -1.75, 7.40)]), BLK, .016))
    g.merge(hull(sym([(.14, -3.10, 6.80), (.14, -3.04, 6.58), (.20, -1.9, 7.42), (.20, -2.0, 6.5)]), GRY, .012))
    side = [(-1.75, 6.50), (-1.62, 7.40), (-.7, 8.12), (.95, 8.30), (1.55, 7.7), (1.50, 6.45), (.7, 6.05), (-1.0, 6.15)]
    for s in (1, -1):
        b = slab(side, .88, 1.52, ins=(0, .08), dep=(0, .08), mat=BLK, bev=.014)
        b.merge(vent((1.19, -1.70, 6.98), (0, -1, .14), .50, .78, 5, frame=GRY, glow='ember'))
        b.merge(hull([(x, y, z) for x in (.92, 1.46) for y, z in [(-1.70, 7.46), (-1.95, 7.40), (-.72, 8.22), (-.6, 8.08)]], GRY, .012))
        g.merge(b if s > 0 else flipx(b))
    # brow deck: overhangs the sensor slot
    g.merge(hull(sym([(.16, -2.30, 7.90), (.86, -1.60, 8.06), (.90, .2, 8.50), (.74, 1.0, 8.46), (.14, -2.22, 8.02), (.62, -1.35, 8.34), (.55, .1, 8.72), (.45, .9, 8.66)]), BLK, .014))
    g.merge(hull(sym([(.24, -1.30, 8.38), (.30, .2, 8.80), (.24, .8, 8.78), (.24, -.9, 8.3), (.24, .8, 8.5)]), GRY, .012))
    # engine pack with shrouded twin mains
    g.merge(hull(sym([(1.05, 1.3, 8.25), (.98, 2.05, 8.0), (1.05, 2.25, 7.3), (.95, 1.95, 6.3), (.95, 1.3, 6.1)]), BLK2, .014))
    for s in (1, -1):
        g.merge(bell((s * .56, 2.22, 6.88), (0, 1, -.42), .32, .50, .55))
        h = hull([(x, y, z) for x in (.06, 1.10) for y, z in [(1.9, 7.62), (2.75, 7.42), (2.80, 7.28), (1.95, 7.36)]], BLK, .012)
        h.merge(slab([(1.6, 7.6), (2.75, 7.38), (2.66, 6.9), (2.2, 6.3), (1.6, 6.3)], 1.08, 1.22, ins=(0, .05), dep=(0, .05), mat=GRY, bev=.012))
        g.merge(h if s > 0 else flipx(h))
    return g


def shoulder_module():
    g = Geo()
    core = [(-1.20, 7.55), (-1.10, 8.85), (.90, 9.15), (1.15, 8.75), (1.05, 7.65), (.55, 7.40), (-1.0, 7.40)]
    g.merge(slab(core, 1.62, 2.98, ins=(.05, .05), dep=(.05, .05), mat=GUN, bev=.012))
    g.merge(bx(1.30, 1.66, -.45, .75, 7.75, 8.65, CRM, .015, .1, 'X'))
    # outer shield: larger than the block, floating on a crimson spacer
    sh = [(-1.62, 7.62), (-1.62, 8.62), (-1.12, 9.12), (1.10, 9.46), (1.50, 9.05), (1.28, 7.90), (.62, 7.10), (-1.20, 7.02)]
    g.merge(slab(in_(sh, .35), 2.96, 3.08, mat=CRM, dep=(0, 0), bev=.01))
    g.merge(slab(sh, 3.06, 3.30, ins=(0, .09), dep=(0, .09), mat=BLK, bev=.014))
    g.merge(skin(in_(sh, .22), 3.30, [((0, 7.95), (.16, 1)), ((.62, 0), (1, .25))], mats=(BLK, BLK, GRY, BLK), t=.05, margin=0))
    # roof and front glacis plates
    g.merge(hull([(x, y, z) for x in (1.50, 3.00) for y, z in [(-1.36, 8.92), (-1.30, 9.06), (1.12, 9.42), (1.30, 9.22), (1.1, 9.12)]], BLK, .014))
    g.merge(hull([(x, y, z) for x in (1.56, 3.00) for y, z in [(-1.18, 8.95), (-1.42, 8.85), (-1.50, 8.42), (-1.20, 8.30)]], GRY, .014))
    g.merge(vent((2.30, -1.27, 7.90), (0, -1, -.05), 1.10, .62, 4, frame=GUN))
    g.merge(vent((2.30, 1.18, 8.25), (0, 1, .12), 1.0, .74, 4, frame=GUN, glow='ember'))
    c = V((1.45, 0, 8.2))
    return g.transform(Matrix.Translation(c + V((0, -.12, 0))) @ Matrix.Rotation(math.radians(-7), 4, 'Y') @ Matrix.Diagonal((.96, .94, .92, 1)) @ Matrix.Translation(-c))


# ============================================================ HEAD
def head():
    g = Geo()
    g.merge(hull(sym([(.34, -1.86, 7.80), (.26, -2.02, 7.56), (.60, -1.1, 7.95), (.62, -1.1, 7.42), (.26, -1.75, 7.40), (.4, -.6, 7.9), (.4, -.6, 7.4)]), GUN, .012))
    g.merge(bx(-.52, .52, -1.99, -1.80, 7.60, 7.82, DRK, .006))
    g.merge(hull([(x, y, z) for x, y, z in [(-.44, -2.0, 7.69), (-.44, -2.0, 7.73), (.40, -2.0, 7.695), (.40, -2.0, 7.725), (-.44, -1.9, 7.71), (.4, -1.9, 7.71)]], RED, .002))
    g.merge(P.cylinder(.085, .10, 6, bevel=0, bsegs=1, mat=RED, z0=0).align((0, -1, 0), loc=(-.20, -1.95, 7.71)))
    return g


# ============================================================ ARMS + WEAPONS
def upper_arm():
    M, L = LF(SHO, ELB)
    g = Geo()
    g.merge(slab([(-.38, -.1), (.38, -.1), (.34, L), (-.34, L)], -.36, .36, mat=GUN, dep=(0, 0), bev=.012))
    pr = [(.46, .0), (.62, .45), (.52, 1.05), (-.52, 1.05), (-.62, .45), (-.46, .0)]
    g.merge(slab(pr, .34, .58, ins=(0, .06), dep=(0, .06), mat=GRY, bev=.012))
    g.merge(slab(pr, -.52, -.34, ins=(.06, 0), dep=(.06, 0), mat=BLK2, bev=.012))
    g.transform(M)
    g.merge(drumx(SHO, .58, 1.2, GUN, CRM), drumx(ELB, .48, 1.30, GUN, CRM))
    g.merge(hubcap(ELB.x + .64, ELB.y, ELB.z, .40))
    return g


def forearm(kind):
    M, L = LF(ELB, WRI)
    g = Geo()
    g.merge(slab([(-.40, -.35), (.40, -.35), (.40, L), (-.40, L)], -.40, .40, mat=GUN, dep=(0, 0), bev=.012))
    pr = [(.40, -.80), (.80, -.35), (.80, 1.15), (.50, 2.05), (-.34, 2.05), (-.66, 1.45), (-.66, .1), (-.30, -.80)]
    g.merge(slab(pr, .38, .70, ins=(0, .07), dep=(0, .07), mat=BLK, bev=.014))
    g.merge(skin(in_(pr, .17), .70, [((0, 1.0), (.3, 1))], mats=(BLK, GRY), t=.05, margin=0))
    g.merge(slab(pr, -.66, -.38, ins=(.07, 0), dep=(.07, 0), mat=BLK, bev=.014))
    g.merge(hull([(x * k, y, z) for x in (-1, 1) for k, y, z in [(.32, .72, -.6), (.38, .98, -.1), (.38, .96, 1.0), (.28, .62, 1.95), (.32, .3, -.5), (.28, .3, 1.95)]], GRY, .014))
    return g.transform(M)


def rifle():
    M, L = LF(ELB, WRI)
    M = M.copy(); M.translation = WRI
    g = Geo()
    rec = [(.52, -.35), (.56, 1.0), (.36, 1.95), (-.30, 1.95), (-.54, 1.2), (-.60, -.1), (-.3, -.35)]
    g.merge(slab(rec, -.36, .36, ins=(.06, .06), dep=(.06, .06), mat=BLK, bev=.014))
    g.merge(skin(in_(rec, .14), .36, [((0, .9), (.3, 1))], mats=(BLK2, GRY), t=.04, margin=0))
    g.merge(slab([(.40, 1.8), (.34, 3.3), (.10, 3.5), (-.22, 3.3), (-.26, 1.8)], -.22, .22, ins=(.05, .05), dep=(.05, .05), mat=GRY, bev=.01))
    g.merge(P.cylinder(.12, 1.8, 14, bevel=.01, bsegs=1, mat=STL, z0=3.0).move(0, .06, 0))
    g.merge(bx(-.20, .20, -.17, .29, 4.35, 5.0, DRK, .012, .05))
    g.merge(bx(-.26, .26, -1.15, -.45, .20, .85, CRM, .015, .06))
    g.merge(bx(-.12, .12, .56, .76, .0, 1.3, GRY, .012, .03))
    return g.transform(M)


def blade():
    M, L = LF(ELB, WRI)
    M = M.copy(); M.translation = WRI
    g = Geo()
    g.merge(slab([(.80, -1.5), (1.05, -.6), (.92, .75), (-.50, .75), (-.72, -.2), (-.5, -1.5)], .72, .96, ins=(0, .07), dep=(0, .07), mat=BLK, bev=.014))
    g.merge(slab([(1.00, -.4), (.94, 2.9), (.40, 4.20), (.30, 2.7), (.26, -.2)], .56, .76, ins=(.06, .06), dep=(.06, .06), mat=GRY, bev=.008))
    g.merge(slab([(-.12, -.2), (-.12, 2.0), (-.42, 2.9), (-.60, 1.9), (-.60, -.2)], .56, .76, ins=(.06, .06), dep=(.06, .06), mat=GRY, bev=.008))
    g.merge(bx(.62, .70, .20, .26, .4, 3.2, RED, .004))
    g.merge(bx(-.30, .30, -.28, .28, -.1, .55, GUN, .015, .06), bx(.30, .60, -.3, .5, -.1, .6, CRM, .015, .05))
    return g.transform(M)


# ============================================================ BACK WEAPONS
def gun_mast():
    """Authored level (barrel along -Y) at the origin, then stowed upright."""
    g = Geo()
    rec = [(2.05, -.34), (1.85, .50), (.3, .66), (-1.0, .50), (-1.45, .16), (-1.4, -.40), (-.2, -.56), (1.5, -.58)]
    g.merge(slab(rec, -.42, .42, ins=(.07, .07), dep=(.07, .07), mat=BLK, bev=.014))
    for s in (1, -1):
        g.merge(skin(in_(rec, .16), s * .42, [((.2, 0), (1, .3))], mats=(BLK, GRY), t=.05, side=s, margin=0))
    g.merge(bx(-.30, .30, -2.5, -1.3, -.30, .30, CRM, .015, .08, 'Y'))
    # long unequal rail shrouds
    g.merge(slab([(-1.3, .50), (-1.3, .22), (-4.9, .22), (-4.5, .40), (-3.0, .50)], -.22, .22, ins=(.05, .05), dep=(.05, .05), mat=BLK, bev=.01))
    g.merge(slab([(-1.3, -.46), (-1.3, -.22), (-4.1, -.22), (-3.7, -.40)], -.22, .22, ins=(.05, .05), dep=(.05, .05), mat=GRY, bev=.01))
    g.merge(P.cylinder(.15, 3.8, 16, bevel=.01, bsegs=1, mat=GUN, z0=0).align((0, -1, 0), loc=(0, -1.6, 0)))
    g.merge(bx(-.28, .28, -6.0, -5.1, -.26, .26, BLK, .012, .08))
    for y in (-5.75, -5.5, -5.25):
        g.merge(bx(-.30, .30, y - .05, y + .05, -.15, .15, DRK, .004))
    R = Matrix.Rotation(math.radians(-(90 + MAST_TILT)), 4, 'X')
    pv = MAST
    g.transform(Matrix.Translation(pv) @ Matrix.Rotation(math.radians(-MAST_OUT), 4, 'Y') @ R)
    g.merge(drumx(pv, .48, 1.16, GUN, CRM), hubcap(pv.x + .56, pv.y, pv.z, .36), hubcap(pv.x - .56, pv.y, pv.z, .36, -1))
    return g


def missile_pod():
    g = Geo()
    pr = [(-1.25, -.34), (-1.05, .62), (-.7, .80), (1.0, .72), (1.25, .4), (1.2, -.35), (.6, -.55), (-.9, -.55)]
    g.merge(slab(pr, -.52, .52, ins=(.07, .07), dep=(.07, .07), mat=BLK, bev=.014))
    g.merge(skin(in_(pr, .15), .52, [((.2, 0), (1, .2))], mats=(GRY, BLK), t=.05, margin=0))
    f = bx(-.44, .44, -.06, .02, -.46, .46, GUN, .01)
    for i in range(2):
        for j in range(3):
            f.merge(P.cylinder(.145, .05, 6, bevel=.01, bsegs=1, mat=CRM, z0=0).align((0, -1, 0), loc=(-.21 + .42 * i, -.05, -.30 + .30 * j)))
    g.merge(f.transform(Matrix.Translation((0, -1.17, .13)) @ Matrix.Rotation(math.radians(-11.5), 4, 'X')))
    g.transform(Matrix.Translation(POD + V((.0, .30, .62))) @ Matrix.Rotation(math.radians(-24), 4, 'X'))
    g.merge(bx(.70, 1.34, POD.y - .25, POD.y + .6, POD.z - .3, POD.z + .4, CRM, .015, .1))
    return g


def build():
    up = Matrix.Translation(UP)
    put('pelvis', pelvis().transform(up))
    s = shoulder_module()
    t = merged(torso(), s, flipx(s))
    put('torso', t.transform(_L @ up))
    put('head', head().transform(_L @ up))
    for nm, fn in (('thigh', leg_thigh), ('shin', leg_shin), ('foot', leg_foot), ('arm', upper_arm)):
        a = fn()
        put(nm + '_L', a)
        put(nm + '_R', flipx(a))
    put('forearm_L', forearm('L')); put('forearm_R', flipx(forearm('R')))
    put('weapon_L', blade()); put('weapon_R', flipx(rifle()))
    put('shoulder_R', gun_mast()); put('shoulder_L', missile_pod())


STAND = {}
BOOST = {'_root': (0, 0, .35), 'pelvis': (16, 0, -6), 'torso': (9, 0, 10), 'head': (-14, 0, 0),
         'thigh_L': (-34, 0, 0), 'shin_L': (10, 0, 0), 'foot_L': (4, 0, 0), 'thigh_R': (34, 0, 0), 'shin_R': (-6, 0, 0), 'foot_R': (-12, 0, 0),
         'arm_R': (-4, 0, 0), 'forearm_R': (-26, 0, 0), 'arm_L': (22, 0, 14), 'forearm_L': (-10, 0, 10), 'shoulder_R': (79, 0, 0), 'shoulder_L': (10, 0, 0)}
CAMY = {'left': -.8, 'sil_left': -.8, 'hero': -.6, 'sil_hero': -.6}
VIEWS.update(hero=(33, -2, 31, 6.35, 72, (1.05, 1)), front=(0, 3, 38, 6.75, 80, (.9, 1)), left=(90, 3, 38, 6.75, 80, (1, 1)), rear=(205, 12, 34, 6.5, 72, (1, 1)),
             sil_front=(0, 3, 38, 6.75, 80, (.9, 1)), sil_left=(90, 3, 38, 6.75, 80, (1, 1)))
