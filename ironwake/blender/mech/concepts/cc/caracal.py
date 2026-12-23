"""RIG-21 CARACAL redesign: concept block model.
BIG IDEA "assault gun on legs": a low arrowhead tank hull with no head to speak of (a sensor turret buried between collar
wedges), hung between very heavy lower legs whose armour is split open to show coil-over suspension.
usage: nice python caracal.py <tag> [views,comma] [scale] [spp]"""
import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *

OUT = os.path.dirname(os.path.abspath(__file__))
PELVIS = V((0, .20, 4.98)); TORSO = V((0, .20, 5.56))
HIP = V((1.32, .18, 4.78)); KNEE = V((1.82, -1.02, 3.20)); ANKLE = V((2.18, .26, .88))
SHO = V((2.56, .05, 7.48)); ELB = V((3.02, .45, 6.05))
HEAD = V((0, -.86, 8.02)); LAUN = V((1.80, 1.32, 8.30)); HOW = V((-1.34, 1.00, 8.40))
DROOP = dict(L=48.0, R=13.0)
SEW = V((0, 0, 0))


def mir(g):
    return g.mirror('X')


def lr(r, node, fn, M=None):
    """Author for the left (+X), mirror to the right."""
    for s in 'LR':
        g = fn(s)
        if M is not None:
            g.transform(M)
        if s == 'R':
            mir(g)
        r.add(f'{node}_{s}', g)


# ============================================================================ legs
def thigh(s):
    """Limb frame: hip at 0, knee at -Z*L, -Y front."""
    L = (KNEE - HIP).length
    g = Geo()
    g.merge(drum((.04, .02, 0), .62, 1.16, bolts=10))
    g.merge(slab([(-.40, .1), (.42, .1), (.38, -L + .1), (-.34, -L + .1)], -.34, .34, mat=BLK))
    for x in (-.50, .52):
        g.merge(slab([(-.36, .2), (.30, .3), (.50, -.5), (.34, -L), (-.28, -L)], x - .07, x + .07, mat=FRM))
    # main armour: one slab-sided block, glacis front, undercut to the knee; open behind
    F, FT, FB, O, OF = (0, -1, 0), (0, -.72, .69), (0, -.80, -.60), (1, 0, 0), (.74, -.67, 0)
    a = cut((-.62, -1.06, -1.56), (.84, .22, -.02), [((0, -1.06, -.62), FT), ((0, -1.06, -1.12), FB), ((.50, -1.06, 0), OF), ((-.44, -1.06, 0), (-.7, -.7, 0)),
             ((.84, 0, -.30), (.82, 0, .57)), ((.84, 0, -1.25), (.8, 0, -.6)), ((0, .22, -1.2), (0, .6, -.8))], .035)
    g.merge(a, skin(a, F, .12, .05, cham=.10), skin(a, FT, .10, .06, cham=.10), skin(a, O, .10, .08, cham=.14), skin(a, OF, .06, .06))
    for x in (-.24, .24):
        g.merge(ram((x, .50, -.20), (x, .42, -L + .12), .13, .56))
    b = cut((-.44, .42, -1.10), (.44, .84, -.40), [((0, .84, -.62), (0, .7, .7)), ((0, .84, -.86), (0, .7, -.7))], .03)
    g.merge(b, skin(b, (0, 1, 0), .05, .06))
    g.merge(hose([(-.52, .3, .1), (-.66, .5, -.4), (-.64, .42, -1.1), (-.44, .2, -L + .1)], .05))
    # hip guard: separate slab bolted over the drum end
    q = cut((.86, -.72, -.36), (1.06, .74, .40), [((1.06, -.45, .40), (0, -.6, .8)), ((1.06, .45, .40), (0, .6, .8)), ((1.06, 0, .12), (.8, 0, .6)), ((1.06, .74, -.1), (0, .8, -.6))], .025)
    g.merge(q, skin(q, O, .05, .10, bolts=1), cyl((.6, -.3, .05), (1.0, -.3, .05), .09, STEEL), cyl((.6, .3, .05), (1.0, .3, .05), .09, STEEL))
    return g


def shin(s):
    L = (ANKLE - KNEE).length
    g = Geo()
    g.merge(drum((0, 0, 0), .54, 1.50, bolts=10))
    g.merge(slab([(-.40, -.1), (.36, -.1), (.44, -L + .28), (-.44, -L + .28)], -.32, .32, mat=BLK))
    # knee blade: pointed dozer wedge standing off the drum on two arms
    KT, KF = (0, -.52, .85), (0, -.90, -.44)
    k = cut((-.72, -1.30, -.52), (.76, -.56, .34), [((0, -1.30, -.14), KT), ((0, -1.30, -.14), KF), ((.42, -1.3, -.1), (.74, -.67, 0)), ((-.38, -1.3, -.1), (-.74, -.67, 0))], .03)
    g.merge(k, skin(k, KT, .07, .07, cham=.10), skin(k, KF, .05, .07, cham=.08), box((-.60, -.34, -.10), (.12, .8, .30), mat=BLK), box((.62, -.34, -.10), (.12, .8, .30), mat=BLK))
    # FRONT mass: narrow under the knee, flares down and outward to a wide sill
    FF, FL, FO, FC = (0, -1, .30), (0, -.66, -.75), (1, 0, .34), (.74, -.64, .20)
    f = cut((-1.0, -1.50, -2.24), (1.22, -.16, -.62), [((0, -1.42, -1.78), FF), ((0, -1.42, -1.86), FL), ((1.18, 0, -1.80), FO), ((-.92, 0, -1.80), (-1, 0, .28)),
             ((.66, -1.44, -1.78), FC), ((-.54, -1.44, -1.78), (-.74, -.64, .2)), ((1.18, 0, -1.94), (.8, 0, -.6)), ((-.94, 0, -1.94), (-.8, 0, -.6)), ((0, -.16, -.95), (0, .7, .7))], .04)
    g.merge(f, skin(f, FF, .11, .08, cham=.14), skin(f, FC, .07, .07), skin(f, FO, .09, .08, cham=.12, bolts=1), skin(f, FL, .05, .07))
    if s == 'L':
        g.merge(stripe(f, FF, [(-.52, -.56), (.44, -.56), (.44, -.42), (-.52, -.42)], lift=.125))
    # REAR mass: calf box, thruster below
    CB, CT, CO = (0, 1, .04), (0, .62, .78), (1, 0, .22)
    c = cut((-.86, .50, -2.06), (1.08, 1.50, -.48), [((0, 1.46, -1.10), CB), ((0, 1.46, -1.02), CT), ((0, 1.46, -1.62), (0, .60, -.80)), ((1.04, 0, -1.7), CO), ((-.82, 0, -1.7), (-1, 0, .2)),
             ((.60, 1.48, 0), (.72, .7, 0)), ((-.42, 1.48, 0), (-.72, .7, 0))], .04)
    g.merge(c, skin(c, CB, .08, .07, cham=.12), skin(c, CO, .07, .08, cham=.1), louv((.09, 1.12, -.61), 1.0, .50, 4, CT))
    g.merge(bell((.09, 1.40, -2.16), (0, .62, -.78), .16, .29, .28, 18))
    for x in (-.72, .82):
        x1 = x + (.14 if x > 0 else -.08)
        g.merge(coil((x, .18, -.34), (x1, .16, -L + .28), .20, .045, 6))
        g.merge(box((x, .18, -.36), (.34, .38, .28), mat=BLK), box((x1, .16, -L + .32), (.38, .48, .26), mat=BLK))
    return g


def foot(s):
    """World-aligned at the ankle, toed out."""
    z0 = -ANKLE.z
    g = Geo()
    g.merge(drum((0, 0, .02), .38, 1.50, bolts=8))
    b = cut((-.70, -.74, z0 + .14), (.70, .80, .04), [((0, -.74, z0 + .4), (0, -.7, .7)), ((0, .80, z0 + .4), (0, .7, .7))], .03, BLK)
    g.merge(b)
    for q in (-1, 1):
        lo, hi = sorted((q * .78, q * 1.06))
        p = cut((lo, -.80, z0 + .16), (hi, .80, .36), [((0, -.80, z0 + .42), (0, -.72, .69)), ((0, .80, z0 + .42), (0, .72, .69)), ((q * 1.06, 0, z0 + .55), (q * .92, 0, .38))], .03)
        g.merge(p, cyl((lo - .03, 0, .02), (hi + .03, 0, .02), .16, STEEL, 20))
    TN, TT = (0, -.50, .87), (0, -.10, .99)
    for q in (-1, 1):
        w, x = .46, q * .52
        t = cut((x - w, -2.10, z0 + .11), (x + w, -.66, z0 + .62), [((0, -1.30, z0 + .56), TN), ((0, -1.30, z0 + .56), TT), ((x + q * w, -1.55, 0), (q * .55, -.83, 0)), ((x + q * w, 0, z0 + .34), (q * .7, 0, .7))], .03)
        g.merge(t, skin(t, TN, .06, .06, cham=.08), cyl((x - .34, -.64, z0 + .40), (x + .34, -.64, z0 + .40), .21, FRM, 18))
        for y in (-.86, -1.20, -1.54):
            g.merge(box((x, y, z0 + .065), (w * 1.9, .22, .13), .015, RUB))
        g.merge(box((x - q * .12, -1.88, z0 + .065), (w * 1.35, .22, .13), .015, RUB), ram((x, -.32, .12), (x, -1.02, z0 + .62), .08, .5))
    h = cut((-.80, .70, z0 + .11), (.80, 1.56, z0 + .56), [((0, 1.0, z0 + .56), (0, .6, .8)), ((.5, 1.56, 0), (.7, .7, 0)), ((-.5, 1.56, 0), (-.7, .7, 0))], .03)
    g.merge(h, skin(h, (0, .6, .8), .05, .06))
    for y in (-.45, -.05, .35, .75, 1.15):
        g.merge(box((0, y, z0 + .065), (1.46 if y < 1 else 1.3, .24, .13), .015, RUB))
    return g.transform(Rot(rad(9), 4, 'Z'))


# ============================================================================ pelvis + hull
def pelvis(r):
    g = Geo()
    z = PELVIS.z
    g.merge(P.banded_cylinder([(.18, .56, FRM), (.30, .64), (.66, .52), (.30, .64), (.18, .56, FRM)], 24, .03, BLK).rotate((0, 90, 0)).move(-.81, .18, 4.46))
    b = cut((-.66, -.80, z - .98), (.66, 1.05, z + .30), [((0, -.80, z - .30), (0, -.75, -.66)), ((0, 1.05, z - .30), (0, .75, -.66)), ((.66, 0, z - .45), (.8, 0, -.6))], .03, BLK, True)
    g.merge(b)
    N = (0, -.86, .50)
    f = cut((-1.02, -1.28, z - .42), (1.02, -.62, z + .30), [((0, -1.28, z - .14), N), ((0, -1.28, z - .14), (0, -.80, -.60)), ((.70, 0, z + .3), (.86, 0, .5)), ((.80, 0, z - .42), (.8, 0, -.6))], .03, sym=True)
    g.merge(f, skin(f, N, .07, .07, cham=.10))
    for x in (-.42, .42):
        g.merge(K.shackle(.09, .03, FRM, BLK).align((0, -.8, -.6), loc=(x, -1.10, z - .32)))
    R = (0, .9, .44)
    h = cut((-.95, .66, z - .56), (.95, 1.36, z + .24), [((0, 1.36, z - .16), R), ((0, 1.36, z - .16), (0, .8, -.6)), ((.66, 0, z + .24), (.86, 0, .5)), ((.70, 0, z - .56), (.8, 0, -.6))], .03, sym=True)
    g.merge(h, louv((0, 1.29, z + .02), 1.0, .30, 3, R))
    for q in (-1, 1):
        g.merge(bell((q * .42, 1.36, z - .56), (0, .6, -.8), .10, .18, .2, 16))
    g.merge(P.banded_cylinder([(.10, 1.16, FRM), (.10, 1.28, STEEL), (.14, 1.14)], 44, .02, BLK).move(0, .20, z + .28))
    g.merge(P.bolt_circle((0, .20, z + .48), (0, 0, 1), 1.21, 22, r=.03))
    r.add('pelvis', g)


# hull facets (outward normals)
GL, CH, SD, TOP = (0, -.56, .83), (.74, -.50, .45), (.88, 0, .475), (0, 0, 1)


def torso(r):
    g = Geo()
    m = lambda n: (-n[0], n[1], n[2])
    g.merge(P.banded_cylinder([(.14, 1.02), (.10, 1.08, FRM), (.18, .98)], 40, .02, BLK).move(0, .20, TORSO.z - .06))
    # black machine core: undercut, visible all round below the wedge
    core_ = cut((-1.42, -1.95, 5.66), (1.42, 1.25, 7.2), [((0, -1.95, 6.55), (0, -.62, -.78)), ((1.0, -1.9, 0), (.74, -.67, 0)), ((1.42, 0, 6.3), (.86, 0, -.5))], .03, BLK, True)
    g.merge(core_)
    # UPPER WEDGE: one big arrowhead shell overhanging everything
    up = cut((-2.02, -2.98, 6.66), (2.02, 1.10, 8.04), [((0, -2.96, 6.86), GL), ((.40, -2.96, 6.80), CH), ((2.02, 0, 6.98), SD), ((1.9, 1.1, 0), (.7, .7, 0)), ((0, -2.96, 6.80), (0, -.80, -.60)), ((.44, -2.94, 6.80), (.62, -.42, -.66)), ((2.02, 0, 6.88), (.7, 0, -.7))], .04, sym=True)
    g.merge(up)
    g.merge(skin(up, CH, .12, .08, cham=.14), skin(up, m(CH), .12, .08, cham=.14), skin(up, SD, .08, .09, cham=.14), skin(up, m(SD), .08, .09, cham=.14))
    for q in (-1, 1):
        line(up, [(q * SD[0], 0, SD[2])], (0, .15, 0), (0, 1, 0))
    # commander hatch, handles and bow lights on the cheeks
    c1 = up.largest_face(m(CH), 8).calc_center_median(); n1 = V(m(CH)).normalized()
    g.merge(P.banded_cylinder([(.10, .40, BLK), (.08, .36), (.05, .27)], 20, 0, SAND).align(n1, loc=c1 + n1 * .10 + V((0, .30, .02))), handle(c1 + n1 * .32 + V((0, .30, .02)), .24, n1, (0, 1, 0)))
    c2 = up.largest_face(CH, 8).calc_center_median(); n2 = V(CH).normalized()
    t2 = V((0, 0, 1)).cross(n2).normalized()
    for i in range(3):      # smoke dischargers low on the left cheek
        p = c2 + n2 * .16 + t2 * (.62 + i * .23) + V((0, 0, -.02 + .0 * i))
        g.merge(cyl(p, p + (n2 + V((0, 0, .5))).normalized() * .30, .095, FRM, 12, 0), cyl(p + (n2 + V((0, 0, .5))).normalized() * .27, p + (n2 + V((0, 0, .5))).normalized() * .305, .07, RUB, 10, 0))
    f = up.largest_face(GL, 8)
    if f:
        o, u, v, n_, pts = up.face_frame(f, (1, 0, 0))
        xs = [p_[0] for p_ in pts]; ys = [p_[1] for p_ in pts]; print('glacis', [(round(a_, 2), round(b_, 2)) for a_, b_ in pts])
    g.merge(skin(up, GL, .09, .09, cham=.10))
    vn = V((0, -.78, .62)).normalized()   # along the undercut
    for x in (-1.12, -.70, .70, 1.12):
        g.merge(box((x, -1.60, 6.16), (.10, .16, 1.05), .012, FRM, (38.5, 0, 0)))
    g.merge(box((0, -1.93, 6.60), (2.5, .20, .16), .02, FRM), box((0, -1.40, 5.80), (2.1, .16, .14), .02, FRM))
    for x in (-.91, .91):
        g.merge(P.ring(.17, .12, .10, 16, bevel=0, bsegs=1, mat=STEEL).align((0, -.78, -.62), loc=(x, -1.72, 6.26)), P.cylinder(.12, .06, 12, bevel=0, bsegs=1, mat=RUB).align((0, -.78, -.62), loc=(x, -1.72, 6.26)))
        g.merge(box((x, -1.50, 5.98), (.26, .10, .20), .01, STEEL, (38.5, 0, 0)))
    # ventral machinery: winch drum, rams, hoses
    g.merge(drum((0, -1.62, 6.18), .24, .92, segs=22, bolts=6), box((-.54, -1.55, 6.24), (.10, .5, .5), mat=FRM), box((.54, -1.55, 6.24), (.10, .5, .5), mat=FRM))
    for q in (-1, 1):
        g.merge(ram((q * .80, -.70, 5.52), (q * 1.05, -1.62, 6.60), .12, .5), hose([(q * .4, -1.2, 5.72), (q * .55, -1.55, 5.95), (q * .75, -1.75, 6.35), (q * .8, -1.7, 6.7)], .05))
        # lower side skirts: separate sloped slabs hung on the core with a black gap above
        lo, hi = sorted((q * 1.36, q * 1.92))
        SK = (q * .88, 0, -.475)
        k = cut((lo, -1.10, 5.72), (hi, 1.00, 6.56), [((q * 1.92, 0, 6.40), SK), ((q * 1.92, -.55, 0), (q * .70, -.71, 0)), ((0, -1.1, 6.2), (0, -.75, -.66)), ((0, 1.0, 6.2), (0, .75, -.66))], .035)
        g.merge(k, skin(k, SK, .08, .08, cham=.14))
        for i in range(3):   # spare track links hung above the skirt
            g.merge(box((q * 1.93, -.62 + i * .36, 6.60), (.12, .32, .22), .015, FRM), box((q * 2.0, -.62 + i * .36, 6.60), (.06, .12, .14), .01, BLK))
        g.merge(P.banded_cylinder([(.20, .62), (.12, .68, FRM), (.44, .56)], 28, .02, BLK).rotate((0, 90 * q, 0)).move(q * 1.45, SHO.y, SHO.z))
        g.merge(louv((q * 1.93, .55, 7.24), .62, .46, 4, (q * .88, 0, .475)))
    r.add('torso', g)
    collar(r)
    rear(r)


def collar(r):
    g = Geo()
    CF, CT = (.25, -.80, .55), (.18, -.10, .98)
    for q in (-1, 1):
        lo, hi = sorted((q * .46, q * 1.28))
        w = cut((lo, -1.60, 7.40), (hi, .55, 8.20), [((q * .5, -1.42, 7.66), (q * .25, -.80, .55)), ((q * .46, -.6, 8.16), (q * .18, -.10, .98)), ((q * 1.24, 0, 7.8), (q * .8, 0, .6))], .035)
        g.merge(w, skin(w, (q * .25, -.80, .55), .06, .06), skin(w, (q * .18, -.10, .98), .05, .06))
    g.merge(cut((-.50, -.16, 7.6), (.50, .55, 8.22), [((0, -.16, 7.95), (0, -.7, .7))], .03, BLK))
    # two short antenna fins at the rear of the right collar wedge
    for x, h in ((-1.02, .62), (-.84, .42)):
        g.merge(slab([(.30, 8.10), (.48, 8.10), (.50, 8.12 + h), (.43, 8.12 + h)], x - .018, x + .018, .004, FRM), box((x, .39, 8.12), (.10, .26, .10), .01, BLK))
    r.add('torso', g.move(0, -.04, .28))


def rear(r):
    g = Geo()
    ER, ET = (0, .97, .24), (0, .62, .785)
    e = cut((-1.42, .70, 5.95), (1.42, 1.92, 8.10), [((0, 1.90, 7.0), ER), ((0, 1.72, 7.62), ET), ((1.42, 0, 7.1), (.92, 0, .38)), ((1.05, 1.9, 0), (.72, .7, 0)), ((0, 1.9, 6.7), (0, .74, -.67))], .04, sym=True)
    g.merge(e, louv((0, 1.56, 7.80), 1.7, .50, 5, ET))
    c = cut((-.52, 1.6, 6.9), (.52, 1.98, 7.62), [((0, 1.98, 7.0), ER)], .03)
    g.merge(c, skin(c, ER, .05, .05, cham=.08))
    for q in (-1, 1):
        lo, hi = sorted((q * .10, q * 1.24))
        h = cut((lo, 1.2, 5.78), (hi, 2.16, 6.92), [((0, 2.16, 6.66), (0, .7, .7)), ((0, 2.16, 6.0), (0, .7, -.7)), ((q * .98, 2.16, 0), (q * .7, .7, 0)), ((0, 2.02, 6.3), (0, .95, -.31))], .035)
        g.merge(h, skin(h, (0, .7, .7), .05, .06), bell((q * .67, 2.52, 6.14), (0, .95, -.31), .30, .50, .44, 30))
        # flank canisters (coolant) in a black cradle, side vernier
        g.merge(cyl((q * 1.60, 1.30, 6.05), (q * 1.60, 1.30, 7.10), .26, SAND, 20, .05), box((q * 1.52, 1.18, 6.30), (.50, .52, .12), .02, FRM), box((q * 1.52, 1.18, 6.85), (.50, .52, .12), .02, FRM))
        g.merge(bell((q * 2.02, 1.10, 5.98), (q * .8, .5, -.35), .11, .20, .2, 16))
        g.merge(hose([(q * 1.30, 1.5, 7.3), (q * 1.62, 1.75, 7.2), (q * 1.55, 1.9, 6.7), (q * 1.1, 1.95, 6.6)], .06))
    r.add('torso', g.move(0, 0, .28))


def head(r):
    g = Geo()
    x, y, z = HEAD
    g.merge(P.cylinder(.28, .30, 20, bevel=.02, bsegs=1, mat=BLK, z0=z - .22).move(0, y + .05, 0))
    t = cut((-.36, y - .46, z - .02), (.36, y + .40, z + .36), [((0, y - .46, z + .22), (0, -.45, .89)), ((.2, y - .46, 0), (.75, -.66, 0)), ((.36, 0, z + .16), (.85, 0, .52))], .02, sym=True)
    g.merge(t, box((0, y - .43, z + .10), (.40, .14, .13), .01, RUB), box((.20, y + .16, z + .38), (.16, .24, .10), .015, BLK))
    r.add('head', g)
    r.add('eye', box((0, y - .502, z + .10), (.27, .02, .036), .003, AMB))


# ============================================================================ arms
def pauldron(s):
    g = Geo()
    z = SHO.z
    g.merge(drum((2.26, .05, z), .54, .60, bolts=10))
    g.merge(slab([(-.36, z + .3), (.48, z + .3), (.64, 6.05), (.18, 6.05)], 2.66, 3.10, mat=BLK))
    g.merge(ram((2.88, -.42, z - .45), (2.94, .14, 6.20), .12, .5), hose([(2.64, .5, z), (2.54, .85, 6.9), (2.74, .75, 6.3)], .06))
    g.merge(box((2.92, .05, z + .05), (.70, 1.5, .30), .03, BLK))
    # upper shell: a forward-pointing cowl, planar, longest at mid height
    PT, PO, PF, PB = (.36, -.10, .93), (.95, 0, .31), (0, -.62, .785), (0, .86, .51)
    a = cut((2.24, -1.62, z - .32), (3.98, 1.36, z + 1.02), [((2.24, 0, z + 1.0), PT), ((3.96, 0, z - .08), PO), ((0, -1.60, z + .02), PF), ((0, -1.60, z - .02), (0, -.72, -.69)), ((0, 1.36, z + .3), PB),
             ((3.98, 0, z - .12), (.62, 0, -.785)), ((3.30, -1.58, z), (.80, -.58, .14)), ((3.56, 1.36, z), (.7, .7, .1))], .04)
    g.merge(a, skin(a, PT, .10, .09, cham=.14), skin(a, PF, .09, .08, cham=.12), skin(a, PB, .06, .09, cham=.1))
    if s == 'R':
        g.merge(stripe(a, PT, [(-.62, -1.12), (-.40, -1.12), (-.40, 1.02), (-.62, 1.02)], lift=.115))
    # lower skirt: second layer, set in, black gap between
    LO = (.97, 0, -.24)
    k = cut((3.02, -1.02, z - 1.02), (3.80, 1.10, z - .42), [((3.78, 0, z - .46), LO), ((3.78, -.72, 0), (.75, -.66, 0)), ((3.78, .80, 0), (.75, .66, 0)), ((0, -1.02, z - .74), (0, -.6, -.8)), ((0, 1.1, z - .74), (0, .6, -.8))], .03)
    g.merge(k, box((3.3, .05, z - .5), (.5, 1.2, .5), .02, BLK))
    if s == 'L':
        g.merge(skin(a, PO, .12, .08, cham=.16))
    else:   # right: three applique bricks on rails
        n = V(PO).normalized()
        f = a.largest_face(PO, 6); c = f.calc_center_median() if f else V((3.8, 0, z + .3))
        up = V((0, 1, 0)).cross(n) * -1
        for y in (-.62, .02, .66):
            q = P.box((.56, .60, .22), bevel=.012, segs=1, mat=SAND, chamfer=.05)
            g.merge(q.transform(Matrix(((0, up.x, n.x, c.x + n.x * .1), (1, up.y, n.y, c.y + y), (0, up.z, n.z, c.z + n.z * .1), (0, 0, 0, 1)))))
        for d_ in (-.2, .2):
            g.merge(cyl(c + up * d_ + V((0, -1.0, 0)) + n * .02, c + up * d_ + V((0, 1.0, 0)) + n * .02, .05, FRM, 10))
    return g


def forearm(s):
    """Forearm frame: elbow at 0, runs along -Y, +Z = top."""
    g = Geo()
    g.merge(drum((0, 0, 0), .40, .92, bolts=8))
    g.merge(slab([(.1, -.26), (.1, .26), (-1.55, .24), (-1.55, -.24)], -.24, .24, mat=BLK))
    a = hull([(-.44, .12, .36), (.46, .12, .36), (-.42, -.30, .60), (.44, -.30, .60), (-.36, -1.30, .46), (.38, -1.30, .46), (-.50, .05, -.20), (.54, .05, -.20),
              (-.44, -1.34, -.18), (.48, -1.34, -.18), (-.52, -.5, -.34), (.56, -.5, -.34)], .035)
    g.merge(a, skin(a, (0, -.1, 1), .06, .07, angle=18), skin(a, (1, 0, .2), .07, .08, angle=22))
    g.merge(ram((-.2, .1, -.42), (-.1, -1.2, -.36), .08, .5))
    # fist: block hand with three square fingers
    g.merge(box((0, -1.72, 0), (.44, .40, .44), .03, BLK), P.cylinder(.22, .3, 18, bevel=.02, bsegs=1, mat=FRM).rotate((90, 0, 0)).move(0, -1.50, 0))
    return g


def rifle():
    """Weapon frame: hand at 0, fires along -Y."""
    g = Geo()
    # receiver: long chamfered block, wedge nose
    b = hull([(-.30, 1.15, .02), (.30, 1.15, .02), (-.30, 1.15, .52), (.30, 1.15, .52), (-.34, .6, -.12), (.34, .6, -.12), (-.34, -1.45, -.06), (.34, -1.45, -.06),
              (-.26, .7, .78), (.26, .7, .78), (-.26, -1.10, .78), (.26, -1.10, .78), (-.30, -1.62, .42), (.30, -1.62, .42)], .035)
    g.merge(b, skin(b, (-1, 0, .1), .06, .08, angle=20), skin(b, (1, 0, .1), .06, .08, angle=20))
    # drum
    g.merge(P.banded_cylinder([(.08, .58, FRM), (.12, .68), (.26, .64, SAND), (.12, .68), (.08, .58, FRM)], 32, .02, BLK).rotate((0, 90, 0)).move(-.33, -.62, -.58))
    for x in (-.36, .36):
        for i in range(7):
            a = math.tau * i / 7
            g.merge(cyl((x - .02, -.62 + .42 * math.cos(a), -.58 + .42 * math.sin(a)), (x + .02, -.62 + .42 * math.cos(a), -.58 + .42 * math.sin(a)), .10, STEEL, 12, .008))
    # barrel shroud, barrel, brake
    g.merge(hull([(x, y, z) for y, w, h in ((-1.4, .22, .24), (-2.75, .17, .19)) for x, z in ((-w, .33 - h * .5), (w, .33 - h * .5), (-w * .5, .33 + h), (w * .5, .33 + h), (-w * .5, .33 - h), (w * .5, .33 - h), (-w, .33 + h * .5), (w, .33 + h * .5))], .02, BLK))
    for y in (-1.75, -2.05, -2.35):
        g.merge(box((0, y, .33), (.48, .10, .20), .01, FRM))
    g.merge(cyl((0, -2.6, .33), (0, -3.5, .33), .115, FRM, 20))
    m = hull([(-.24, -3.35, .14), (.24, -3.35, .14), (-.24, -3.35, .52), (.24, -3.35, .52), (-.20, -3.95, .17), (.20, -3.95, .17), (-.20, -3.95, .49), (.20, -3.95, .49)], .03, BLK)
    g.merge(m)
    for y in (-3.50, -3.68, -3.84):
        g.merge(box((0, y, .33), (.52, .07, .20), .006, STEEL))
    # top rail + sight, grip, stock pad
    g.merge(box((0, -.35, .86), (.16, 1.5, .10), .015, FRM), box((0, -.55, .99), (.24, .52, .20), .03, BLK), box((0, 0, -.05), (.20, .26, .4), .02, BLK), box((0, 1.22, .26), (.50, .16, .60), .03, RUB))
    return g


def shield_frame():
    n = V((.38, -.92, .08)).normalized(); y = V((.05, -.12, 1)); y = (y - n * y.dot(n)).normalized(); x = y.cross(n)
    o = V((3.72, -1.45, 5.15))
    return Matrix(((x.x, y.x, n.x, o.x), (x.y, y.y, n.y, o.y), (x.z, y.z, n.z, o.z), (0, 0, 0, 1)))


def shield():
    """Local: X across, -X = leading (inner) edge, Y up, +Z outward."""
    g = Geo()
    pl = lambda ol, z, t, mat=SAND, **k: P.plate(ol, t, bevel=.016, segs=1, mat=mat, inset=t * .6, **k).move(0, 0, z)
    # black carrier with ribs behind
    g.merge(pl([(-1.02, -1.55), (.98, -1.55), (1.22, .6), (1.0, 1.7), (-.72, 2.0), (-1.18, .9)], -.12, .18, BLK))
    for y in (-1.1, -.2, .8):
        g.merge(box((0, y, -.18), (1.9, .16, .16), .02, FRM))
    # layer 1: lower leaf; layer 2: upper leaf overlapping; layer 3: split applique with a clean black gap
    g.merge(pl([(-1.10, -1.42), (1.06, -1.42), (1.26, .15), (-1.26, .15)], .08, .13))
    g.merge(pl([(-1.32, -.25), (1.32, -.25), (1.36, .72), (1.04, 1.80), (-.58, 2.16), (-1.30, 1.02)], .24, .16))
    g.merge(pl([(-1.02, -.02), (-.10, -.02), (-.10, 1.72), (-.50, 1.82), (-1.02, .98)], .42, .10), pl([(.10, -.02), (1.06, -.02), (1.10, .66), (.86, 1.50), (.10, 1.66)], .42, .10))
    g.merge(pl([(-.80, -1.20), (.80, -1.20), (.92, -.40), (-.92, -.40)], .23, .10))
    g.merge(box((0, .86, .43), (.10, 1.5, .06), .01, RUB))
    g.merge(box((.58, 1.02, .54), (.56, .12, .05), .01, RUB))
    g.merge(cyl((-1.16, -1.2, -.02), (-1.30, .8, -.02), .075, FRM), cyl((1.12, -1.2, -.02), (1.34, .55, -.02), .075, FRM))
    # chisel in a black clamp driven by two rams
    g.merge(box((-.02, -1.64, .12), (2.16, .50, .54), .03, BLK, cham=.10))
    for x in (-.8, -.27, .27, .8):
        g.merge(cyl((x, -1.64, .3), (x, -1.64, .43), .09, STEEL, 6, .012))
    B0, B1 = (-.98, -3.42), (.94, -2.86)     # cutting edge ends
    def off(d):
        return (B0[0], B0[1] + d), (B1[0], B1[1] + d)
    h0, h1 = off(.42)
    g.merge(hull([(x, y, z_) for (x, y) in ((-.98, -1.8), (.94, -1.8), h0, h1) for z_ in (-.02, .24)], .012, BLADE))
    e0, e1 = off(.05)
    g.merge(hull([(h0[0], h0[1], -.02), (h1[0], h1[1], -.02), (h0[0], h0[1], .24), (h1[0], h1[1], .24), (e0[0], e0[1], -.02), (e1[0], e1[1], -.02), (e0[0], e0[1], .02), (e1[0], e1[1], .02)], 0, EDGE))
    g.merge(hull([(e0[0], e0[1], -.02), (e1[0], e1[1], -.02), (e0[0], e0[1], .025), (e1[0], e1[1], .025), (B0[0], B0[1], -.02), (B1[0], B1[1], -.02)], 0, 'edgeglow'))
    g.merge(box((-.02, -2.05, .235), (1.5, .10, .03), .005, BLK), hull([(-.70, -2.3, .25), (.0, -2.3, .25), (-.70, -2.62, .25), (.0, -2.44, .25), (-.70, -2.3, .235), (.0, -2.3, .235), (-.70, -2.62, .235), (.0, -2.44, .235)], 0, BLK))
    for x in (-1.0, 1.0):
        g.merge(ram((x * 1.05, -.42, .40), (x * .96, -1.62, .46), .10, .55))
    return g


# ============================================================================ back weapons
def launcher(r):
    g = Geo()
    o = LAUN
    g.merge(cut((1.0, .95, 7.7), (2.7, 1.75, 8.16), [((2.5, 0, 8.16), (.7, 0, .7))], .03, BLK))
    b = Geo()
    # tall narrow 2 x 4 cell pack on a trunnion, every cell under a sloped cover: reads as a magazine, never as a head
    b.merge(cut((-.52, -.95, -.80), (.52, 1.10, .80), [((0, 1.10, .20), (0, .62, .78)), ((0, 1.10, -.3), (0, .7, -.7)), ((.40, 0, .80), (.7, 0, .7)), ((.40, 0, -.80), (.7, 0, -.7))], .035, sym=True))
    f, cs = K.cell_panel(.92, 1.48, 2, 4, .07, .07, .30, t=.34, mat=BLK, floor_mat=RUB)
    f.align((0, -1, 0), loc=(0, -1.06, 0)); b.merge(f)
    for k, (cx, cy, _) in enumerate(cs):
        if k in (3, 6):
            b.merge(P.cone(.12, .03, .3, 14, bevel=.01, bsegs=1, mat=STEEL).align((0, -1, 0), loc=(-cx, -1.0, cy)))
        else:
            b.merge(hull([(-cx + a * .165, -1.08 + d, cy + c * .135) for a in (-1, 1) for c, d in ((1, .10), (1, .05), (-1, .10), (-1, -.06))], .012, SAND))
    for q in (-1, 1):
        b.merge(cut((q * .60 - .07, -.70, -.62), (q * .60 + .07, .72, .62), [((0, -.70, .3), (0, -.7, .7)), ((0, .72, .2), (0, .6, .8)), ((0, .72, -.2), (0, .7, -.7))], .02))
        b.merge(cyl((q * .5, .2, -.1), (q * .74, .2, -.1), .20, STEEL, 18))
    b.transform(T((2.00, .98, 9.02)) @ Rot(rad(-16), 4, 'X'))
    g.merge(b)
    for x in (1.28, 2.72):
        g.merge(slab([(1.05, 8.05), (1.52, 8.05), (1.32, 9.05), (.95, 9.05)], x - .06, x + .06, mat=FRM))
    g.merge(ram((2.0, 1.80, 8.0), (2.0, 1.85, 8.75), .09, .5))
    r.add('shoulder_L', g)


def howitzer(r):
    g = Geo()
    x, y, z = HOW
    g.merge(cut((x - .46, .55, 7.7), (x + .46, 1.6, 8.2), [], .03, BLK), drum((x, y, z + .1), .34, .92, bolts=8))
    for q in (-.44, .44):
        g.merge(slab([(.62, 8.08), (1.42, 8.08), (1.25, 8.90), (.80, 8.90)], x + q - .06, x + q + .06, mat=FRM))
    b = Geo()
    H = cut((-.40, -1.15, .02), (.40, 1.50, .92), [((0, -1.15, .45), (0, -.6, .8)), ((0, -.4, .02), (0, -.35, -.94)), ((.26, 0, .92), (.75, 0, .66)), ((0, 1.5, .55), (0, .7, .7))], .035, sym=True)
    b.merge(H, skin(H, (1, 0, 0), .06, .08), skin(H, (-1, 0, 0), .06, .08), skin(H, (0, 0, 1), .05, .06))
    b.merge(box((0, 1.60, .42), (.58, .36, .56), .04, BLK, cham=.08), cyl((0, 1.7, .42), (0, 1.88, .42), .18, STEEL, 18))
    b.merge(cyl((0, -.9, .42), (0, -2.1, .42), .29, BLK, 24, .02), cyl((0, -1.9, .42), (0, -3.6, .42), .21, BLK, 24), cyl((0, -1.52, .42), (0, -1.60, .42), .295, TEAL, 24, 0))
    b.merge(box((0, -3.72, .42), (.66, .66, .50), .03, BLK, cham=.12))
    for yy in (-3.88, -3.62):
        b.merge(box((0, yy, .42), (.72, .12, .28), .01, FRM))
    for q in (-1, 1):
        b.merge(cyl((q * .29, -.6, .70), (q * .29, -1.72, .70), .09, STEEL, 14))
    b.merge(box((0, -1.68, .54), (.80, .18, .56), .03, BLK, cham=.05))
    g.merge(b.transform(T(HOW) @ T((0, 0, .02)) @ Rot(rad(-6), 4, 'X')))
    r.add('shoulder_R', g)


# ============================================================================ assembly
def build():
    r = Rig()
    pv = r.pivot
    pv('root', (0, 0, 0)); pv('pelvis', PELVIS, 'root'); pv('torso', TORSO, 'pelvis'); pv('head', HEAD, 'torso'); pv('eye', HEAD + V((0, -.43, .15)), 'head')
    pv('shoulder_L', LAUN, 'torso'); pv('shoulder_R', HOW, 'torso')
    m = lambda p, s: V((p.x if s == 'L' else -p.x, p.y, p.z))
    for s in 'LR':
        FA = T(ELB) @ Rot(rad(DROOP[s]), 4, 'X')
        hand = FA @ V((0, -1.72, 0))
        for n, p, par in (('thigh', HIP, 'pelvis'), ('shin', KNEE, 'thigh_' + s), ('foot', ANKLE, 'shin_' + s), ('arm', SHO, 'torso'), ('forearm', ELB, 'arm_' + s), ('hand', hand, 'forearm_' + s), ('weapon', hand, 'hand_' + s)):
            pv(f'{n}_{s}', m(p, s), par)
        g = forearm(s).transform(FA); r.add('forearm_' + s, g if s == 'L' else mir(g))
    lr(r, 'thigh', thigh, limb_frame(HIP, KNEE)); lr(r, 'shin', shin, limb_frame(KNEE, ANKLE)); lr(r, 'foot', foot, T(ANKLE)); lr(r, 'arm', pauldron)
    pelvis(r); torso(r); head(r); launcher(r); howitzer(r)
    hr = r.pivots['weapon_R'].matrix_world.translation if False else m((T(ELB) @ Rot(rad(DROOP['R']), 4, 'X')) @ V((0, -1.72, 0)), 'R')
    r.add('weapon_R', rifle(), M=T(hr) @ Rot(rad(DROOP['R'] - 4), 4, 'X') @ T((0, 0, .14)) @ Matrix.Diagonal((1.22, 1.16, 1.18, 1)))
    r.add('weapon_L', shield(), M=shield_frame())
    # shield carrier arm
    r.add('forearm_L', cyl((3.08, -.45, 5.35), (3.55, -1.35, 5.20), .19, FRM), cyl((3.08, -.15, 5.75), (3.55, -1.25, 5.95), .12, STEEL))
    marks(r)
    n = r.finish()
    print('TRIS', n, flush=True)
    return r


def marks(r):
    """Two big numerals (shield, engine plate); the rest is on the parts."""
    M = shield_frame()
    r.add('weapon_L', text('21', .92, (.60, .52, .527), (0, 0, 1), (0, 1, 0)), P.plate([(-.98, .20), (-.14, .20), (-.14, .38), (-.98, .38)], .008, bevel=0, segs=1, mat=TEAL, inset=0).move(0, 0, .52), M=M)
    r.add('torso', text('21', .62, V((0, 2.045, 7.52)), (0, .97, .24)))


BOOST = {'pelvis': (.30, 0, 0), 'torso': (-.02, -.12, 0), 'thigh_L': (-.78, 0, .10), 'shin_L': (.62, 0, 0), 'foot_L': (-.12, 0, 0),
         'thigh_R': (.10, 0, .12), 'shin_R': (.82, 0, 0), 'foot_R': (-.30, 0, 0), 'arm_R': (-.55, .10, 0), 'forearm_R': (.05, 0, 0),
         'arm_L': (-.25, 0, -.14), 'forearm_L': (.10, 0, 0), 'head': (-.25, 0, 0), 'shoulder_L': (-.2, 0, 0), 'shoulder_R': (-.2, 0, 0)}

VIEWS = {  # az, el, dist, target, lens, res
    'hero': (-34, -2.5, 25, (0, -.3, 4.95), 78, (1100, 1400)),
    'front': (0, 3, 30, (0, 0, 5.1), 88, (1100, 1200)),
    'left': (90, 3, 30, (0, -.3, 5.1), 88, (1100, 1200)),
    'right': (-90, 3, 30, (0, -.3, 5.1), 88, (1100, 1200)),
    'rear': (153, 12, 25, (0, 0, 5.0), 76, (1100, 1300)),
    'pose': (-38, 1, 24, (0, -.6, 4.5), 74, (1200, 1300)),
}


def main():
    tag = sys.argv[1]; views = (sys.argv[2] if len(sys.argv) > 2 else 'hero,right,pose,rear,sf,ss').split(',')
    sc_ = float(sys.argv[3]) if len(sys.argv) > 3 else .5; spp = int(sys.argv[4]) if len(sys.argv) > 4 else 14
    t0 = time.time(); r = build(); st = studio(); hm = human((-4.6, -1.6, 0)); print('built', time.time() - t0, flush=True)
    for v in views:
        sil = v in ('sf', 'ss')
        az, el, d, tg, lens, res = VIEWS[{'sf': 'front', 'ss': 'left'}.get(v, v)]
        hm.hide_render = v != 'hero'
        if v == 'pose':
            K.set_pose(r, BOOST)
            bpy.context.view_layer.update()
            lo = min((o.matrix_world @ c.co).z for o in r.parts for c in o.data.vertices)
            r.pivots['root'].location.z = -lo + .02
        shot(st, f'{OUT}/{tag}_{v}.png', az, el, d, tg, lens, (int(res[0] * sc_ * (1 if v in ('hero', 'pose') else .8)), int(res[1] * sc_ * (1 if v in ('hero', 'pose') else .8))), spp, sil)
        if v == 'pose':
            K.set_pose(r, {}); r.pivots['root'].location.z = 0
    print('done', time.time() - t0, flush=True)
    if len(views) > 1:
        from PIL import Image
        ims = [Image.open(f'{OUT}/{tag}_{v}.png').convert('RGB') for v in views]
        h = 700; ims = [i.resize((int(i.width * h / i.height), h)) for i in ims]
        k = (len(ims) + 1) // 2; rows = [ims[:k], ims[k:]]
        W = max(sum(i.width for i in q) for q in rows); o = Image.new('RGB', (W, h * 2), (60, 60, 60))
        for j, q in enumerate(rows):
            x = 0
            for i in q:
                o.paste(i, (x, j * h)); x += i.width
        o.save(f'{OUT}/{tag}_sheet.png')


main()
