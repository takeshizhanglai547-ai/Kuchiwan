"""RIG-13 NIGHTJAR, concept A "INTERCEPTOR" block model (own design). Usage: python nightjar_a.py <round> [view,view..] [scale] [samples]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
from kit import *

TILT = 9.0                                   # resting nose-down pitch of the fuselage
PELVIS = V((0, .3, 5.35)); WAIST = V((0, .15, 5.85)); UP = .5; UPP = .65
HIP = V((1.42, .35, 5.35)); KNEE = V((1.84, -1.3, 4.0)); ANKLE = V((2.24, .5, .85))
SHO = V((2.12, .1, 7.55)); ELB = V((3.0, .95, 6.78)); WRI = V((3.16, -1.0, 6.36))


def oct6(a, w, b, zt, zc, zb):
    """Chined fuselage section."""
    return [(-b, zb), (b, zb), (w, zc), (a, zt), (-a, zt), (-w, zc)]


def shin():
    """Built around x = 0, flared and sheared onto the knee-ankle line. A delta: apex at the knee, swept booster fairing."""
    g = Geo()
    g.merge(slab([(-1.6, 3.95), (-.95, 4.1), (.3, 2.9), (1.05, .8), (.15, .62), (-.6, 1.9)], -.4, .4, .05, mat='crm'))
    g.merge(slab([(-.95, 3.72), (.3, 3.72), (1.3, .72), (.5, .66), (-.5, 2.6)], -.72, .72, .03, mat='crm'))                # crimson frame in the split
    g.merge(slab([(.1, 3.45), (.9, 3.4), (2.1, 2.75), (2.05, 1.5), (1.6, 1.0), (.8, .8), (.2, 1.9)], -.6, .6, .06, mat='frm'))
    for i in range(4):                                                                                                    # frame ribs across the split
        z = 1.2 + i * .62; g.merge(box(0, .88 - (z - .6) * .33, z, 1.52, .5, .09, 'frm', .012, rot=(18, 0, 0)))
    # prow: V-ridged shin blade, knee spike on top
    g.merge(hull([(0, -2.3, 4.85), (.16, -2.05, 4.86), (-.16, -2.05, 4.86),
                  (0, -2.1, 3.5), (.5, -1.6, 3.6), (-.5, -1.6, 3.6), (.5, -1.2, 3.55), (-.5, -1.2, 3.55),
                  (0, -.86, .92), (.42, -.5, .84), (-.42, -.5, .84), (.42, .0, .84), (-.42, .0, .84)], 'blk', .03))
    for s in (-1, 1):   # knee guard halves + lower shin step
        g.merge(hull([(s * .05, -2.37, 4.7), (s * .16, -2.14, 4.72), (s * .05, -2.2, 3.5), (s * .44, -1.8, 3.66), (s * .05, -1.92, 2.9), (s * .3, -1.66, 3.0),
                      (s * .05, -2.2, 4.7), (s * .16, -2.0, 4.7), (s * .05, -1.9, 3.5), (s * .4, -1.5, 3.66), (s * .05, -1.7, 2.9), (s * .28, -1.56, 3.0)], 'gry', .016))
        g.merge(hull([(s * .07, -1.44, 2.05), (s * .36, -1.14, 2.05), (s * .07, -1.0, 1.0), (s * .36, -.7, 1.0), (s * .07, -1.2, 2.05), (s * .36, -1.0, 2.05), (s * .07, -.8, 1.0), (s * .36, -.55, 1.0)], 'blk', .016))
    for z in (3.05, 2.25):
        pass
    for s in (-1, 1):   # Achilles rams + ankle front rams
        g.merge(mk.ram((s * .3, 1.12, 1.5), (s * .3, 1.32, .5), .1, segs=12, frac=.5), mk.ram((s * .3, -.42, 1.35), (s * .3, -.55, .8), .075, segs=10, frac=.45))
        g.merge(P.hose([(s * .5, -.9, 3.95), (s * .78, -.55, 3.98), (s * .7, -.05, 3.7), (s * .5, .2, 3.35)], .045, 8, fittings=False))
    # side booster pods: front half carries a raked intake beside the knee, rear half is the swept fairing
    A = [(-1.62, 3.72), (-1.0, 3.95), (-.28, 3.62), (.56, 1.0), (-.1, .86), (-1.02, 2.15)]
    B = [(.12, 3.72), (1.0, 3.76), (3.05, 3.1), (2.5, 2.2), (2.2, 1.25), (1.0, .95)]
    fn = V((0, -.934, -.357))
    for s, d in ((1, 1.02), (-1, .92)):
        g.merge(slab(A, s * .5, s * d, .07, 0, 'blk', .028))
        c = (s * (.5 + d) / 2, -1.32, 2.95)
        g.merge(louv(c, fn, (0, -.357, .934), d - .66, 1.12, 5, 'frm', 'crm'))
        g.merge(slab([(-.86, 2.3), (.06, 2.3), (.44, 1.08), (-.08, .98)], s * (d - .05), s * (d + .07), .05, 0, 'gry', .018), louv((s * (d + .0), -.72, 2.85), (s, 0, 0), (0, -.36, .93), .28, .62, 5, 'frm'))
        fb = slab(B, s * .62, s * (d + .06), .09, 0, 'blk', .03)
        seam(fb, (s, 0, 0), (0, 2.42, 2.1), (0, .8, -.6), gap=.028, depth=.03)
        g.merge(fb)
        g.merge(P.bolt_row((s * (d + .06), .36, 3.3), (s * (d + .06), 1.02, 1.3), 6, (s, 0, 0), r=.034), P.bolt_row((s * d, -.42, 3.2), (s * d, .3, 1.28), 6, (s, 0, 0), r=.034))
        g.merge(slab([(.42, 3.55), (1.0, 3.58), (2.72, 3.03), (2.24, 2.34), (.82, 2.34)], s * d, s * (d + .14), .05, 0, 'gry', .018))
        g.merge(slab([(.98, 2.0), (2.18, 2.0), (1.96, 1.34), (1.16, 1.14)], s * d, s * (d + .11), .04, 0, 'blk', .016))
        g.merge(box(s * (d + .1), 1.55, 2.17, .05, .95, .07, 'crm', 0) if s > 0 else None)
    # booster bank on the raked rear
    for s in (-1, 1):
        g.merge(bell((s * .37, 2.78, 1.68), (0, .96, -.28), .22, .35, .5, segs=26))
    g.merge(box(0, 2.1, 1.88, 1.3, .3, .95, 'steel_dark', ch=.06, rot=(-12, 0, 0)))
    g.merge(louv((0, 1.5, 3.2), (0, .5, .86), (0, -.86, .5), .92, 1.0, 6, 'frm'))
    for v in g.bm.verts:
        v.co.x *= .92 + .16 * max(0, min(1, (v.co.z - .6) / 2)); v.co.z = .55 + (v.co.z - .55) * (KNEE.z - .55) / 3.25
    g.merge(mk.drum((0, KNEE.y, KNEE.z), (1, 0, 0), .52, 1.42, mat='frm', rim='steel_dark', accent='crm', segs=28))
    return g.transform(shear_x(.85, ANKLE.x, KNEE.z, KNEE.x))


def foot():
    g = Geo(); x = ANKLE.x
    g.merge(mk.drum((x, ANKLE.y, .72), (1, 0, 0), .36, 1.2, mat='frm', accent='crm', segs=24))
    g.merge(slab([(-1.1, .02), (-1.15, .3), (-.35, .72), (.8, .8), (1.3, .5), (1.4, .02)], x - .66, x + .66, .1, mat='frm'))
    g.merge(hull([(x + a * .5, -.45, .92) for a in (-1, 1)] + [(x + a * .84, -.95, .26) for a in (-1, 1)] + [(x + a * .55, -1.2, .5) for a in (-1, 1)] +
                 [(x + a * .5, -.1, .92) for a in (-1, 1)] + [(x + a * .84, .5, .26) for a in (-1, 1)] + [(x + a * .84, .3, .5) for a in (-1, 1)], 'blk', .025))
    g.merge(cyl((x - .72, -1.12, .27), (x + .72, -1.12, .27), .21, 'crm', 16))
    for s in (-1, 1):
        x0, x1 = x + s * .08, x + s * .94
        g.merge(hull([(x0, -1.22, .52), (x1 - s * .14, -1.22, .5), (x0, -1.22, .02), (x1, -1.22, .02), (x1, -1.22, .28),
                      (x0, -2.75, .02), (x1 - s * .3, -2.4, .02), (x0, -2.78, .12), (x1 - s * .32, -2.4, .16)], 'blk', .025))
        g.merge(hull([(x0 + s * .07, -1.32, .57), (x1 - s * .24, -1.32, .55), (x0 + s * .07, -1.32, .4), (x1 - s * .24, -1.32, .4),
                      (x0 + s * .07, -2.35, .3), (x1 - s * .42, -2.1, .3), (x0 + s * .07, -2.35, .2), (x1 - s * .42, -2.1, .2)], 'gry', .015))
        g.merge(hull([(x + s * .1, 1.15, .52), (x + s * .66, 1.15, .52), (x + s * .1, 1.15, .02), (x + s * .74, 1.15, .02),
                      (x + s * .16, 2.05, .02), (x + s * .6, 1.85, .02), (x + s * .16, 2.05, .12), (x + s * .6, 1.85, .14)], 'blk', .02))
    return g


def thigh():
    g = Geo()
    g.merge(slab([(-.35, 5.35), (.85, 5.35), (1.05, 4.75), (-.1, 3.75), (-1.2, 3.35), (-1.5, 3.5), (-1.3, 4.4)], -.42, .42, .06, mat='crm'))
    g.merge(hull([(a * .5, -.75, 5.32) for a in (-1, 1)] + [(a * .34, -1.35, 5.0) for a in (-1, 1)] + [(a * .56, -1.85, 4.55) for a in (-1, 1)] +
                 [(a * .5, -.3, 5.4) for a in (-1, 1)] + [(a * .58, -.7, 4.2) for a in (-1, 1)] + [(a * .52, -1.55, 4.25) for a in (-1, 1)], 'blk', .03))
    OL = [(-.3, 5.45), (.75, 5.4), (1.1, 4.85), (.35, 4.0), (-.75, 3.75), (-.62, 4.45)]
    for s in (-1, 1):
        g.merge(slab(OL, s * .4, s * .64, .07, 0, 'blk', .028))
        g.merge(slab([(-.48, 4.4), (.62, 4.5), (.22, 4.02), (-.6, 3.82)], s * .58, s * .7, .04, 0, 'gry', .016))
        g.merge(P.bolt_row((s * .64, -.2, 5.2), (s * .64, .62, 5.2), 4, (s, 0, 0), r=.035), P.hose([(s * .3, 1.0, 5.2), (s * .5, 1.15, 4.7), (s * .4, .5, 4.1), (s * .5, -.3, 3.75)], .05, 8, fittings=False))
        g.merge(mk.ram((s * .22, 1.1, 5.05), (s * .22, -.45, 3.7), .13, segs=14))
    for v in g.bm.verts: v.co.x *= 1.0 + .32 * max(0, min(1, (4.95 - v.co.z) / .45))
    for v in g.bm.verts: v.co.z = KNEE.z + (v.co.z - 3.8) * (HIP.z - KNEE.z) / 1.2
    return g.transform(shear_x(KNEE.z, KNEE.x, HIP.z, HIP.x))


def pelvis():
    g = Geo()
    g.merge(slab([(-.95, 5.0), (.95, 5.05), (1.15, 4.6), (.7, 4.05), (-.4, 3.95), (-1.0, 4.4)], -.68, .68, .12, mat='frm'))
    g.merge(cyl((-1.85, .25, 4.7), (1.85, .25, 4.7), .42, 'crm', 24))
    # front wedge skid
    g.merge(hull([(a * .55, -.75, 5.12) for a in (-1, 1)] + [(a * .3, -1.5, 4.72) for a in (-1, 1)] + [(a * .22, -1.2, 3.9) for a in (-1, 1)] +
                 [(a * .62, -.5, 4.5) for a in (-1, 1)] + [(a * .3, -.5, 3.8) for a in (-1, 1)] + [(a * .6, -.3, 5.12) for a in (-1, 1)], 'blk', .03))
    # tail block with a small bell pair
    g.merge(hull([(a * .6, .9, 5.15) for a in (-1, 1)] + [(a * .55, 1.75, 4.95) for a in (-1, 1)] + [(a * .5, 1.55, 4.45) for a in (-1, 1)] + [(a * .6, .8, 4.3) for a in (-1, 1)], 'blk', .03))
    g.merge(mk.drum((0, .15, 5.25), (0, 0, 1), 1.3, .44, mat='frm', rim='steel_dark', accent='crm', segs=40, hub=False, profile='ring'))
    # hip nacelles
    n = Geo(); cx = 2.3
    def oct_(hx, zc, hz, c): return mk.crect(cx - hx, cx + hx, zc - hz, zc + hz, c)
    body = P.loft([(oct_(.4, 4.98, .42, .16), -1.25), (oct_(.46, 5.0, .5, .17), -.3), (oct_(.44, 5.0, .47, .17), .8), (oct_(.36, 4.98, .37, .15), 1.65)], bevel=0, segs=1, mat='blk')
    body.bevel(.022, 1, min_angle=8)
    # raked lip + dark intake
    n.merge(body)
    n.merge(hull([(cx - .4, -1.2, 5.4), (cx + .4, -1.2, 5.4), (cx - .34, -1.85, 5.3), (cx + .34, -1.85, 5.3), (cx - .4, -1.2, 5.27), (cx + .4, -1.2, 5.27), (cx - .34, -1.8, 5.24), (cx + .34, -1.8, 5.24)], 'blk', .015))
    n.merge(box(cx, -1.27, 4.93, .6, .06, .52, 'dark'))
    for i in range(3): n.merge(box(cx, -1.32, 4.76 + i * .17, .6, .1, .05, 'steel_dark', .01))
    for s in (-1, 1): n.merge(hull([(cx + s * .4, -1.2, 5.3), (cx + s * .4, -1.2, 4.6), (cx + s * .34, -1.75, 5.26), (cx + s * .37, -1.35, 4.6), (cx + s * .3, -1.2, 5.3), (cx + s * .3, -1.2, 4.6), (cx + s * .28, -1.7, 5.26), (cx + s * .3, -1.35, 4.6)], 'blk', .012))
    n.merge(bell((cx, 2.02, 4.94), (0, 1, -.12), .2, .32, .4))
    n.merge(slab([(-.75, 5.42), (.95, 5.4), (1.1, 5.1), (.75, 4.62), (-.45, 4.62), (-.85, 5.0)], cx + .4, cx + .56, .06, 0, 'gry'))
    seam(n, (1, 0, 0), (0, .2, 0), (0, 1, .25)); n.transform(rot_about((cx, .25, 5.0), 'X', 7) @ Matrix.Translation((cx, .25, 4.72)) @ Matrix.Diagonal((1.16, 1.12, 1.16, 1)) @ Matrix.Translation((-cx, -.25, -4.72)))
    n2 = n.copy().mirror('X'); g.merge(n, n2)
    return g.move(0, .05, UPP)


def torso(T):
    g = Geo()
    g.merge(mk.drum((0, .15, 5.62), (0, 0, 1), 1.14, .4, mat='steel_dark', rim='frm', accent='crm', segs=40, hub=False))
    f = Geo()
    fus = P.loft([(oct6(.2, .36, .2, 6.74, 6.6, 6.46), -3.15), (oct6(.34, .68, .36, 7.14, 6.72, 6.16), -2.15), (oct6(.46, .9, .52, 7.68, 6.95, 5.84), -1.0),
                  (oct6(.62, .92, .62, 8.02, 7.1, 5.8), .2), (oct6(.62, .92, .62, 7.9, 7.1, 5.86), 1.5)], bevel=0, segs=1, mat='blk')
    fus.bevel(.03, 1, min_angle=8)
    for y in (-1.75, -.35): seam(fus, (1, 0, .4), (0, y, 0), (0, 1, .3), ang=50); seam(fus, (-1, 0, .4), (0, y, 0), (0, 1, .3), ang=50)
    f.merge(edgeify(fus, 'blk', .03))
    # nose deck: grey cockpit hatch halves, crimson spine, chin bay
    for s in (-1, 1):
        f.merge(hull([(s * .05, -2.75, 6.98), (s * .22, -2.7, 6.93), (s * .05, -1.4, 7.6), (s * .38, -1.4, 7.55),
                      (s * .05, -2.75, 6.75), (s * .24, -2.7, 6.72), (s * .05, -1.4, 7.2), (s * .46, -1.4, 7.2)], 'gry', .016))
        f.merge(hull([(s * .42, -2.55, 6.78), (s * .56, -2.1, 6.98), (s * .76, -1.2, 7.3), (s * .97, -1.1, 6.92), (s * .74, -2.05, 6.72), (s * .5, -2.6, 6.62),
                      (s * .3, -2.4, 6.7), (s * .6, -1.1, 7.0)], 'blk', .018))
    f.merge(box(0, -2.05, 7.2, .06, 1.5, .24, 'crm', .01, rot=(24.5, 0, 0)))
    f.merge(hull([(a * .24, -2.5, 6.3) for a in (-1, 1)] + [(a * .46, -1.2, 5.86) for a in (-1, 1)] + [(a * .2, -2.0, 5.84) for a in (-1, 1)] + [(a * .42, -1.1, 5.5) for a in (-1, 1)] + [(a * .5, -.6, 5.7) for a in (-1, 1)], 'gry', .02))
    # --- intakes (left built, mirrored)
    k = Geo()
    out = hull([(.98, -2.2, 7.62), (1.75, -1.95, 7.5), (2.02, -1.7, 7.15), (2.02, -1.0, 6.1), (1.8, -.95, 5.9), (.98, -1.15, 5.86),
                (.98, 1.3, 7.8), (1.55, 1.3, 7.76), (1.72, 1.3, 7.4), (1.62, 1.2, 6.3), (1.45, 1.2, 6.0), (.98, 1.2, 6.0), (1.72, -.2, 7.86), (.98, -.2, 7.96)], 'blk', .0)
    cav = hull([(1.06, -2.9, 7.6), (1.9, -2.9, 7.42), (1.92, -2.9, 6.1), (1.06, -2.9, 5.98), (1.06, -.5, 7.5), (1.74, -.5, 7.35), (1.74, -.5, 6.3), (1.06, -.5, 6.2)], 'dark', 0)
    out.boolean(cav); out.bevel(.025, 1, min_angle=12); k.merge(edgeify(out, 'blk', .025))
    # outer cheek plates of the intake (stepped, raked with the lip)
    k.merge(hull([(2.04, -1.45, 7.05), (2.0, -.1, 7.35), (1.93, .75, 7.3), (1.9, .5, 6.5), (2.04, -.9, 6.35), (1.9, -1.4, 7.05), (1.8, .75, 7.3), (1.75, .5, 6.5), (1.9, -.9, 6.35), (1.85, -.1, 7.35)], 'gry', .018))
    for i in range(4):
        k.merge(box(1.44, -.9, 6.3 + i * .3, .8, .34, .05, 'crm', .01, rot=(-14, 0, 0)))
    k.merge(box(1.44, -.85, 6.8, .06, .3, 1.2, 'crm', .01))
    k.merge(P.bolt_row((2.04, -1.28, 7.18), (1.98, -.1, 7.46), 5, (1, 0, .2), r=.034), P.bolt_row((2.0, -.75, 6.28), (1.9, .45, 6.42), 5, (1, 0, -.1), r=.034))
    k.merge(slab([(.55, 7.2), (1.2, 7.2), (1.2, 6.5), (.7, 6.5)], 1.6, 1.86, .05, 0, 'frm'), louv((1.86, .93, 6.86), (1, 0, 0), (0, 0, 1), .36, .5, 4, 'frm'))
    # splitter frame
    k.merge(slab([(-1.5, 7.3), (1.0, 7.6), (1.0, 6.2), (-1.0, 6.2)], .78, 1.02, .02, mat='crm'))
    # intake top deck vents
    k.merge(louv((1.35, .72, 7.78), (0, .02, 1), (0, -1, 0), .62, .8, 5, 'frm'))
    k2 = k.copy().mirror('X'); f.merge(k, k2)
    # --- shoulder yokes
    f.merge(cyl((-2.15, .1, 7.0), (2.15, .1, 7.0), .4, 'crm', 24))
    # collar: slabs that bury the head
    for s in (-1, 1):
        f.merge(hull([(s * .5, -1.0, 7.6), (s * .86, -.75, 7.6), (s * .5, -.75, 8.2), (s * .8, -.55, 8.12), (s * .52, .55, 8.4), (s * .95, .6, 8.25), (s * .5, .6, 7.7), (s * 1.05, .6, 7.7)], 'blk', .025))
    f.merge(box(0, .72, 8.05, 1.3, .5, .5, 'frm', ch=.08))
    f.transform(T)
    g.merge(f)
    for sx in (-1, 1):
        for q in (0, 1): g.merge(P.hose([T @ V((sx * (.95 + q * .16), .5 + q * .25, 6.1)), V((sx * (1.3 + q * .12), .75 + q * .3, 5.7)), V((sx * (1.05 + q * .1), .7 + q * .25, 5.15))], .06, 8, fittings=False))
        g.merge(mk.ram((sx * .72, -.72, 5.45), T @ V((sx * .5, -1.05, 5.95)), .1, segs=12), mk.ram((sx * .75, .95, 5.45), T @ V((sx * .7, 1.35, 6.1)), .1, segs=12))
    return g.move(0, 0, UP)


def backpack(T):
    f = Geo()
    f.merge(hull([(a * 1.15, 1.35, 7.75) for a in (-1, 1)] + [(a * .95, 2.15, 7.35) for a in (-1, 1)] + [(a * .95, 2.0, 6.0) for a in (-1, 1)] + [(a * 1.1, 1.3, 5.85) for a in (-1, 1)], 'blk', .035))
    for s in (-1, 1):
        f.merge(bell((s * .52, 2.75, 6.42), (0, .95, -.3), .3, .46, .62, segs=32))
        f.merge(hull([(s * .08, 2.0, 7.2), (s * 1.0, 2.0, 7.2), (s * .12, 2.62, 6.98), (s * .95, 2.62, 6.98), (s * .08, 2.0, 7.0), (s * 1.0, 2.0, 7.0), (s * .12, 2.6, 6.9), (s * .95, 2.6, 6.9)], 'gry', .015))
    f.merge(louv((0, 1.86, 7.62), (0, .45, .9), (0, -.9, .45), 1.2, .5, 4, 'frm'))
    for s in (-1, 1): f.merge(louv((s * 1.04, 1.72, 6.75), (s, .22, 0), (0, 0, 1), .42, .8, 5, 'frm'), P.hose([(s * .85, 1.6, 7.7), (s * 1.0, 1.75, 8.1), (s * 1.0, 1.45, 8.35)], .055, 8, fittings=False))
    # weapon yoke
    f.merge(cyl((-1.35, 1.25, 7.95), (1.35, 1.25, 7.95), .22, 'crm', 18))
    return f.transform(T).move(0, 0, UP)


def head(T):
    f = Geo()
    f.merge(hull([(a * .22, -1.4, 8.02) for a in (-1, 1)] + [(a * .34, -1.2, 7.66) for a in (-1, 1)] + [(a * .38, -.5, 8.36) for a in (-1, 1)] + [(a * .4, .6, 8.42) for a in (-1, 1)] + [(a * .48, .6, 7.7) for a in (-1, 1)] + [(a * .48, -.6, 7.7) for a in (-1, 1)], 'blk', .02))
    f.merge(hull([(a * .2, -1.62, 8.06) for a in (-1, 1)] + [(a * .24, -1.4, 7.99) for a in (-1, 1)] + [(a * .36, -.4, 8.48) for a in (-1, 1)] + [(a * .36, -.4, 8.33) for a in (-1, 1)], 'gry', .015))
    f.merge(box(0, -1.27, 7.86, .52, .12, .26, 'dark', .01))
    f.merge(hull([(-.44, -.1, 8.3), (-.4, -.1, 8.3), (-.44, .6, 8.3), (-.4, .6, 8.3), (-.44, .75, 9.05), (-.4, .75, 9.05), (-.44, .5, 8.95), (-.4, .5, 8.95)], 'blk', .01))
    e = Geo()
    e.merge(cyl((.0, -1.26, 7.87), (.0, -1.4, 7.86), .12, 'steel_dark', 20), cyl((.0, -1.3, 7.87), (.0, -1.425, 7.86), .085, 'eye', 20))
    e.merge(box(0, -1.335, 7.865, .46, .02, .03, 'eye', 0))
    return f.transform(T).move(0, 0, UP), e.transform(T).move(0, 0, UP)


def arm():
    g = Geo()
    g.merge(mk.drum((2.12, .1, 7.05), (1, 0, 0), .52, .5, mat='frm', accent='crm', segs=28))
    # shoulder pod: swept two-storey wedge, crimson gap, rear verniers
    g.merge(slab([(-1.0, 7.25), (-.4, 7.75), (1.15, 7.7), (1.35, 7.2), (.8, 6.7), (-.4, 6.6)], 2.34, 2.92, .04, mat='crm'))
    g.merge(hull([(2.34, -2.0, 7.3), (2.62, -1.95, 7.28), (3.12, -1.25, 7.22), (2.34, -1.9, 7.2), (2.34, -.1, 8.18), (2.72, -.05, 8.12), (2.34, 1.1, 8.12), (2.7, 1.1, 8.04),
                  (2.34, 2.15, 7.9), (2.7, 2.1, 7.84), (3.24, 1.75, 7.45), (2.34, 1.5, 7.34), (3.2, 1.3, 7.3), (3.24, -.75, 7.3)], 'blk', .03))
    g.merge(hull([(2.6, -1.3, 7.14), (3.16, -.95, 7.17), (3.18, .9, 7.17), (2.6, 1.0, 7.17), (2.6, -.8, 6.72), (3.02, -.65, 6.72), (3.02, .2, 6.76), (2.6, .3, 6.76)], 'gry', .022))
    g.merge(hull([(2.4, -1.35, 7.72), (2.66, -1.28, 7.68), (2.4, -.12, 8.24), (2.68, -.08, 8.18), (2.4, .75, 8.2), (2.66, .75, 8.13), (2.4, -1.3, 7.5), (2.66, -1.2, 7.5), (2.4, .75, 7.9), (2.66, .75, 7.9)], 'gry', .016))
    for dx in (2.55, 2.84): g.merge(bell((dx, 1.62, 6.98), (0, .95, -.3), .07, .125, .2, segs=16))
    g.merge(box(2.7, 1.2, 7.05, .62, .35, .34, 'frm', ch=.05))
    # upper arm
    g.merge(mk.limb((2.6, .2, 6.7), ELB - V((0, 0, UP)), [(0, -.24, .24, -.26, .26, .06), (1, -.2, .2, -.22, .22, .06)], mat='crm'))
    g.merge(hull([(2.42, -.12, 6.62), (2.9, -.12, 6.62), (2.42, .6, 6.7), (2.9, .6, 6.7), (2.66, .45, 6.12), (3.12, .45, 6.12), (2.68, .95, 6.4), (3.14, .95, 6.4)], 'blk', .025))
    return g.move(0, 0, UP)


def forearm_common():
    """Local frame: forearm runs along -Y from the elbow at the origin; +Z up; +X outboard."""
    g = Geo()
    g.merge(mk.drum((0, 0, 0), (1, 0, 0), .32, .72, mat='frm', accent='crm', segs=22))
    g.merge(slab([(.1, .2), (.1, -.22), (-1.75, -.18), (-1.75, .16)], -.2, .2, .04, mat='crm'))
    g.merge(hull([(a * .26, .42, .36) for a in (-1, 1)] + [(a * .3, .3, -.05) for a in (-1, 1)] + [(a * .3, -.3, .46) for a in (-1, 1)] + [(a * .24, -1.55, .3) for a in (-1, 1)] + [(a * .3, -1.45, .02) for a in (-1, 1)] + [(a * .34, -.3, .05) for a in (-1, 1)], 'blk', .025))
    g.merge(hull([(a * .27, -.35, -.12) for a in (-1, 1)] + [(a * .24, -1.4, -.1) for a in (-1, 1)] + [(a * .2, -.55, -.42) for a in (-1, 1)] + [(a * .18, -1.2, -.34) for a in (-1, 1)], 'gry', .02))
    return g


def fist():
    g = Geo()
    g.merge(box(0, -.1, 0, .34, .3, .36, 'frm', ch=.05))
    for i in range(3): g.merge(box(-.02, -.32, .12 - i * .13, .3, .24, .11, 'steel_dark', .015))
    return g


def rifle():
    """4.9 m boxy long rifle, hand at the origin, fires along -Y."""
    g = Geo()
    g.merge(slab([(1.0, .42), (.95, .02), (.35, -.12), (-1.35, -.12), (-1.5, .1), (-1.5, .46), (-.9, .62), (.5, .62)], -.2, .2, .06, mat='blk'))
    g.merge(slab([(.5, .7), (-1.3, .7), (-1.9, .5), (-1.9, .4), (.55, .5)], -.13, .13, .03, mat='gry'))
    for s in (-1, 1):
        g.merge(slab([(-1.35, .5), (-3.2, .42), (-3.35, .3), (-3.2, .24), (-1.35, .1)], s * .1, s * .21, .03, mat='blk'))
    g.merge(cyl((0, -1.3, .3), (0, -4.1, .3), .085, 'steel_dark', 16))
    for i in range(6): g.merge(box(0, -1.6 - i * .27, .3, .24, .09, .24, 'crm', .01))
    g.merge(slab([(-3.75, .46), (-4.35, .42), (-4.42, .3), (-4.35, .18), (-3.75, .14)], -.17, .17, .05, mat='frm'))
    g.merge(box(0, -4.12, .3, .37, .1, .16, 'dark', 0), box(0, -3.95, .3, .37, .08, .16, 'dark', 0))
    g.merge(hull([(a * .13, -.45, -.1) for a in (-1, 1)] + [(a * .13, -.95, -.1) for a in (-1, 1)] + [(a * .11, -.62, -.72) for a in (-1, 1)] + [(a * .11, -1.08, -.66) for a in (-1, 1)], 'gry', .02))
    g.merge(slab([(1.0, .44), (1.7, .4), (1.75, .1), (1.45, -.05), (.95, .1)], -.12, .12, .04, mat='frm'))
    return g


def blade():
    """Pulse blade: forearm housing plus a long hard-edged blade, along -Y; outboard +X."""
    g = Geo()
    g.merge(slab([(.75, .2), (.55, .46), (-1.2, .4), (-1.75, .12), (-1.6, -.42), (.45, -.38)], .3, .56, .07, mat='blk'))
    g.merge(slab([(.35, .3), (-1.0, .28), (-1.3, .08), (-1.2, -.24), (.3, -.22)], .5, .64, .05, mat='gry'))
    g.merge(slab([(-1.2, .28), (-3.4, .16), (-5.0, -.36), (-3.2, -.2), (-1.2, -.12)], .38, .48, .035, mat='blk', bevel=.012))
    g.merge(slab([(-1.2, -.16), (-3.2, -.25), (-4.75, -.38), (-3.2, -.32), (-1.2, -.28)], .41, .45, 0.012, mat='blade', bevel=0))
    g.merge(slab([(-1.2, -.3), (-2.8, -.38), (-3.1, -.44), (-1.6, -.46), (-1.2, -.4)], .36, .5, .03, mat='frm', bevel=.01))
    return g


def missiles():
    """Tall raked launcher monolith; local: base pivot at the origin, stack along +Z, cells face -Y."""
    g = Geo()
    ol = [(-.42, .1), (.42, -.1), (.62, .7), (.5, 3.3), (.18, 4.05), (-.3, 3.35), (-.48, 1.0)]
    for s in (-1, 1):
        g.merge(slab(ol, s * .36, s * .54, .06, 0, 'blk'))
    g.merge(slab([(-.36, .35), (.34, .15), (.48, .8), (.36, 3.2), (.1, 3.75), (-.24, 3.2), (-.4, 1.0)], -.38, .38, .02, mat='frm'))
    for i in range(6):
        z = .72 + i * .44; y = -.44 + max(0, (z - 1.0)) * .075
        for s in (-1, 1):
            g.merge(box(s * .185, y, z, .32, .16, .38, 'gry', .015, ch=.05, rot=(-4, 0, 0)))
            g.merge(box(s * .185, y - .08, z + .1, .18, .03, .045, 'crm', 0))
    g.merge(slab([(.4, .8), (.72, 1.1), (.6, 2.8), (.35, 3.3)], -.14, .14, .04, mat='crm'))
    for i in range(5): g.merge(box(0, .5 - i * .03, .75 + i * .55, .74, .22, .12, 'frm', .02, ch=.03))
    for s in (-1, 1):
        g.merge(mk.ram((s * .22, .72, -.35), (s * .22, .66, 1.05), .1, segs=12))
        g.merge(slab([(-.3, .55), (.38, .4), (.46, .85), (-.36, 1.05)], s * .52, s * .6, .03, 0, 'gry', .014), slab([(-.2, 3.2), (.4, 3.05), (.33, 3.35), (.17, 3.78)], s * .52, s * .59, .03, 0, 'gry', .014))
        g.merge(P.bolt_row((s * .54, -.33, 1.2), (s * .54, -.24, 3.0), 6, (s, 0, 0), r=.03))
    g.merge(mk.drum((0, 0, 0), (1, 0, 0), .3, 1.0, mat='frm', accent='crm', segs=20))
    return g


def cannon():
    """Long twin-rail cannon, trunnion at the origin, fires along -Y."""
    g = Geo()
    g.merge(mk.drum((0, 0, .1), (1, 0, 0), .34, .86, mat='frm', accent='crm', segs=22))
    g.merge(slab([(1.75, .5), (1.6, .82), (-.6, .86), (-1.3, .62), (-1.3, .22), (-.5, .0), (1.2, .02), (1.7, .2)], -.32, .32, .09, mat='blk'))
    g.merge(skin(slab([(1.4, .3), (1.3, .7), (-.5, .74), (-1.0, .5), (-.4, .14), (1.1, .14)], .28, .42, .05, 0, 'gry'), (1, 0, 0), .4))
    g.merge(slab([(1.4, .3), (1.3, .7), (-.5, .74), (-1.0, .5), (-.4, .14), (1.1, .14)], -.28, -.42, .05, 0, 'gry'))
    for z0, z1 in ((.52, .74), (.1, .32)):
        m = (z0 + z1) / 2
        g.merge(slab([(-1.1, z1), (-4.2, m + .09), (-4.5, m), (-4.2, m - .09), (-1.1, z0)], -.14, .14, .04, mat='blk'))
    g.merge(cyl((0, -1.2, .42), (0, -3.9, .42), .07, 'chrome', 12))
    for i in range(5): g.merge(box(0, -1.55 - i * .52, .42, .36, .12, .56 - i * .03, 'crm' if i % 2 == 0 else 'frm', .015, ch=.03))
    g.merge(bell((0, 1.95, .45), (0, 1, 0), .13, .2, .22, segs=20))
    return g


def build():
    r = Rig()
    T = rot_about((0, .15, 5.35), 'X', TILT)
    m = lambda p, s: V((p.x * s, p.y, p.z))
    r.pivot('root', (0, 0, 0)); r.pivot('pelvis', PELVIS, 'root'); r.pivot('torso', WAIST, 'pelvis')
    r.pivot('head', T @ V((0, .1, 7.9 + UP)), 'torso'); r.pivot('eye', T @ V((0, -1.3, 7.86 + UP)), 'head'); r.pivot('booster_back', T @ V((0, 1.5, 6.8 + UP)), 'torso')
    CAN = T @ V((-1.02, 1.25, 8.2 + UP)); MIS = T @ V((1.02, 1.3, 8.15 + UP))
    r.pivot('shoulder_R', CAN, 'torso'); r.pivot('shoulder_L', MIS, 'torso')
    for s, S in ((1, 'L'), (-1, 'R')):
        r.pivot('thigh_' + S, m(HIP, s), 'pelvis'); r.pivot('shin_' + S, m(KNEE, s), 'thigh_' + S); r.pivot('foot_' + S, m(ANKLE, s), 'shin_' + S)
        r.pivot('arm_' + S, m(SHO, s), 'torso'); r.pivot('forearm_' + S, m(ELB, s), 'arm_' + S); r.pivot('hand_' + S, m(WRI, s), 'forearm_' + S); r.pivot('weapon_' + S, m(WRI, s), 'hand_' + S)
    r.both('shin', shin()); r.both('foot', foot()); r.both('thigh', thigh()); r.add('pelvis', pelvis())
    r.add('torso', torso(T)); r.add('booster_back', backpack(T))
    h, e = head(T); r.add('head', h); r.add('eye', e)
    r.both('arm', arm())
    # forearm frame: -Y axis along elbow -> wrist
    pitch = math.degrees(math.atan2(ELB.z - WRI.z, ELB.y - WRI.y))
    yaw = math.degrees(math.atan2(WRI.x - ELB.x, ELB.y - WRI.y))
    S = Matrix.Diagonal((1.22, 1.06, 1.22, 1))
    F = Matrix.Translation(ELB) @ Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Rotation(math.radians(pitch), 4, 'X') @ S
    H = Matrix.Translation(WRI) @ Matrix.Rotation(math.radians(pitch), 4, 'X') @ Matrix.Diagonal((1.12, 1.08, 1.12, 1))
    r.both('forearm', forearm_common().transform(F)); r.both('hand', fist().transform(H))
    mx = Matrix.Diagonal((-1, 1, 1, 1))
    r.add('weapon_R', rifle().transform(mx @ H)); r.add('weapon_L', blade().transform(F))
    r.add('shoulder_L', missiles().transform(Matrix.Translation(MIS) @ Matrix.Rotation(math.radians(7), 4, 'Y') @ Matrix.Rotation(math.radians(-24), 4, 'X')))
    r.add('shoulder_R', cannon().transform(Matrix.Translation(CAN) @ Matrix.Rotation(math.radians(-2), 4, 'X')))
    MM = Matrix.Translation(MIS) @ Matrix.Rotation(math.radians(7), 4, 'Y') @ Matrix.Rotation(math.radians(-24), 4, 'X')
    r.mark('shoulder_L', '13', MM @ V((.546, .1, 2.1)), MM.to_3x3() @ V((1, 0, 0)), MM.to_3x3() @ V((0, 0, 1)), 1.2)
    for s, S in ((1, 'L'), (-1, 'R')):
        z = 3.18; xc = ANKLE.x + (z - ANKLE.z) * (KNEE.x - ANKLE.x) / (KNEE.z - ANKLE.z)
        r.mark('shin_' + S, '13', (s * (xc + 1.165 * 1.08), 1.2, z), (s, 0, .127), (0, 0, 1), .62)
    r.finish()
    return r


VIEWS = {  # az, el, target, ortho/None, res(w,h), sil
    'hero': (34, -1, (-.25, -.3, 5.55), None, (1200, 1400), False),
    'front': (0, 3, (0, 0, 6.0), 13.2, (1000, 1100), False),
    'left': (90, 3, (0, -.9, 6.0), 13.2, (1000, 1100), False),
    'rear': (154, 12, (0, .2, 5.7), None, (1000, 1200), False),
    'sil_front': (0, 0, (0, 0, 6.1), 13, (700, 770), True),
    'sil_side': (90, 0, (0, -.9, 6.1), 13, (700, 770), True),
    'action': (52, 1, (0, .6, 5.0), None, (1400, 1200), False),
}


def staged(r, kind):
    """hero = weight shift, one foot forward; boost = ground-boost lean. Legs by two-bone IK on the real pivots."""
    if kind == 'hero':
        pz, pp, L, R = -.22, 3, (-.15, .85, 0), (1.0, .85, 0)
        up = {'torso': (1, 0, 9), 'head': (0, 0, 10), 'arm_L': (-4, 0, 0), 'arm_R': (3, 0, 0)}
    else:
        pz, pp, L, R = -.95, 16, (3.5, 2.0, 42), (-.95, 1.0, -3)
        up = {'torso': (6, 0, 9), 'head': (-20, 0, 6), 'arm_L': (8, 0, 0), 'forearm_L': (-24, 0, 4), 'arm_R': (-12, 0, 0), 'forearm_R': (-12, 0, 0),
              'shoulder_R': (-26, 0, 0), 'shoulder_L': (-8, 0, 0)}
    d = {'pelvis': (pp, 0, 0), **up}
    p = math.radians(pp); o = HIP - PELVIS
    hy = PELVIS.y + o.y * math.cos(p) - o.z * math.sin(p); hz = PELVIS.z + pz + o.y * math.sin(p) + o.z * math.cos(p)
    for S, (y, z, f) in (('L', L), ('R', R)):
        t, k, a = leg_ik(HIP, KNEE, ANKLE, (y - hy, z - hz), pp, f)
        d['thigh_' + S], d['shin_' + S], d['foot_' + S] = (t, 0, 0), (k, 0, 0), (a, 0, 0)
    print(kind, {k: tuple(round(q) for q in v) for k, v in d.items() if k[:4] in ('thig', 'shin', 'foot')})
    r.pose(d, (0, 0, pz + (.35 if kind == 'boost' else 0)))


def flames(r):
    """Simple emissive jets for the action view only."""
    T = rot_about((0, .15, 5.35), 'X', TILT); obs = []
    def jet(node, p, d, rad, L):
        for k, (m, q, l) in enumerate((('flame', .8, 1.), ('flame2', .45, .55))):
            g = P.lathe([(0, 0), (rad * q, 0), (rad * q * .92, L * l * .3), (rad * q * .5, L * l * .7), (0.0, L * l)], 16, m)
            g.align(V(d).normalized(), loc=V(p) - V(d).normalized() * .12)
            ob = g.to_object('jet', [r.mats[m]], col=r.col); ob.parent = r.E[node]; ob.location = -r.piv[node]; obs.append(ob)
    for s, S in ((1, 'L'), (-1, 'R')):
        p = T @ V((s * .52, 2.75, 6.42)) + V((0, 0, UP)); jet('booster_back', p, T.to_3x3() @ V((0, .95, -.3)), .42, 3.6)
        z = .55 + (1.68 - .55) * (KNEE.z - .55) / 3.25; xc = ANKLE.x + (z - ANKLE.z) * (KNEE.x - ANKLE.x) / (KNEE.z - ANKLE.z)
        for q in (-1, 1): jet('shin_' + S, (s * xc + q * .37, 2.78, z), (0, .96, -.28), .32, 2.6)
        jet('pelvis', (s * 2.3, 2.3, 5.55), (0, 1, -.24), .28, 1.6)
    return obs


if __name__ == '__main__':
    rd = sys.argv[1]; vs = sys.argv[2].split(',') if len(sys.argv) > 2 and sys.argv[2] != 'all' else list(VIEWS)
    sc = float(sys.argv[3]) if len(sys.argv) > 3 else .5; smp = int(sys.argv[4]) if len(sys.argv) > 4 else 12
    from iwkit.core import reset_scene
    reset_scene(); r = build(); L = studio(); hu = human(-3.6, -3.4)
    if '--blend' in sys.argv: bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'nj_a.blend'), compress=True)
    out = os.path.join(HERE, 'r' + rd); os.makedirs(out, exist_ok=True)
    for v in sorted(vs, key=lambda q: q == 'action'):
        az, el, t, o, res, sil = VIEWS[v]
        hu.hide_render = v != 'hero'
        if v == 'action': staged(r, 'boost'); flames(r)
        elif v == 'hero': staged(r, 'hero')
        else: r.pose({})
        shoot(os.path.join(out, v + '.png'), L, az, el, t, o, dist=30, res=(int(res[0] * sc), int(res[1] * sc)), samples=smp, sil=sil)
        print('done', v, flush=True)
