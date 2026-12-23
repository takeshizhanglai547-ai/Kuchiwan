"""RIG-13 "NIGHTJAR" (夜鷹) - the slender high-speed protagonist rig. ORIGINAL IRONWAKE design.

A night bird folded into a machine: near-black lacquered shells whose edges catch the light, cool grey
secondary planes, and a deep crimson inner frame showing in every gap.
  * HEAD: a hooded cowl over a recessed face with ONE vertical crimson sensor slit;
  * CHEST: an offset split keel (two unequal curved slabs) with a recessed furnace-core louvre in the split;
  * SHOULDERS: three overlapping swept feather blades each, larger on the left;
  * BACK L: a folded fan of three unequal launch lances on an exposed hinge; missiles leave through cells
    in the leading edges. BACK R: a long slim folding cannon with a mid-barrel knuckle;
  * ARMS: slim rifle with an offset top magazine and a shrouded barrel / pulse-blade emitter between two
    unequal guide rails;
  * LEGS: digitigrade sprinter legs (high hock): knee fairing split by a crimson seam, calf ram, heel blade,
    two-part toe; tail-feather stabiliser vanes on the hips and lower back.

    python3 blender/mech/build_nightjar.py --blockout [--poses] [--views a,b]
    python3 blender/mech/build_nightjar.py --quick
    python3 blender/mech/build_nightjar.py                 # final: 2048 sets, GLB + FBX

Blender coords: +Z up, faces -Y, the rig's RIGHT is -X (node contract: src/mech/rig.js). Limbs are authored
in a limb frame: origin at the upper joint, -Z down the limb, -Y = its front (forearms: its top).
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import mechkit as K  # noqa: E402
import rigpipe as R  # noqa: E402
from mechkit import D, Geo, P, iw  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

NAME = 'mech_nightjar'
V = Vector

# ============================================================================ skeleton (L side = +X)
PELVIS = V((0.0, 0.05, 5.35))
TORSO = V((0.0, 0.12, 6.16))
HIP = V((0.86, 0.05, 5.15))
KNEE = V((1.12, -0.92, 3.33))
ANKLE = V((1.42, 0.12, 1.50))        # a high hock: the foot below it is a 1.5 m metatarsus
TOE = V((1.56, -0.66, 0.30))
SHOULDER = V((1.90, 0.12, 8.16))
ELBOW = V((2.36, 0.12, 6.64))
FA_PITCH = 35.0                      # forearm droop (deg): the arm weapons point down and out at rest
FA_YAW = 4.0                         # outward yaw (deg)
L_FARM = 1.70
_fd = Matrix.Rotation(math.radians(FA_YAW), 3, 'Z') @ Matrix.Rotation(math.radians(FA_PITCH), 3, 'X') @ V((0, -1, 0))
WRIST = ELBOW + _fd * L_FARM
HEAD = V((0.0, -0.30, 8.80))
EYE = V((0.0, -1.02, 9.12))
LANCE_MOUNT = V((1.02, 1.36, 9.00))
CANNON_MOUNT = V((-1.34, 1.20, 9.06))
BOOSTER = V((0.0, 1.30, 7.60))
SIDEBOOST = V((1.16, 1.30, 7.62))
L_THIGH = (KNEE - HIP).length
L_SHIN = (ANKLE - KNEE).length
L_UARM = (ELBOW - SHOULDER).length

BLACK, GREY, CRIM, EDGE = 'paint_primary', 'paint_secondary', 'paint_dark', 'edge_trim'
RED, GUN, STEEL = 'paint_accent', 'steel_dark', 'steel'


def mx(p):
    return V((-p[0], p[1], p[2]))


def seg_frame(U, L):
    """Frame at joint U: local -Z runs to L, local X ~ world X, local -Y = the limb's front."""
    U, L = V(U), V(L)
    z = (U - L).normalized()
    x = V((1, 0, 0))
    x = (x - z * x.dot(z)).normalized()
    y = z.cross(x)
    return Matrix(((x.x, y.x, z.x, U.x), (x.y, y.y, z.y, U.y), (x.z, y.z, z.z, U.z), (0, 0, 0, 1)))


# ============================================================================ curved armour toolkit
def _ev(c, t):
    """Edge law: number, callable, or control points [(t, value), ...] (piecewise linear)."""
    if callable(c):
        return c(t)
    if isinstance(c, (list, tuple)):
        if t <= c[0][0]:
            return c[0][1]
        for (a, va), (b, vb) in zip(c, c[1:]):
            if t <= b:
                return va + (vb - va) * (t - a) / max(1e-9, b - a)
        return c[-1][1]
    return c


class Body:
    """A smooth superelliptic body along Z. secs: [(z, cx, hw, yc, depth front, depth back)] ascending in z.
    Surface coordinate u: 0 = front (-Y), 1 = +X side, 2 = back, negative = -X side."""

    def __init__(self, secs, k=0.8, facets=None):
        # facets: crease positions |u| (0..2). The section is then a polygon through those points: hard
        # creases around the limb, flowing curves along it (hard-surface, not organic).
        self.secs, self.k = sorted(secs), k
        self.cr = sorted({s * f for f in (facets or ()) for s in (1, -1)} | ({-2.0, 2.0} if facets else set()))

    def at(self, z):
        s = self.secs
        if z <= s[0][0]:
            return s[0][1:]
        if z >= s[-1][0]:
            return s[-1][1:]
        for i in range(len(s) - 1):
            if s[i][0] <= z <= s[i + 1][0]:
                break
        a, b = s[i], s[i + 1]
        h = b[0] - a[0]
        t = (z - a[0]) / h
        p, q = s[max(0, i - 1)], s[min(len(s) - 1, i + 2)]
        out = []
        for j in range(1, 6):
            d = (b[j] - a[j]) / h

            def slope(l, m, n):      # monotone (no overshoot) hermite slopes
                if n[0] == l[0] or m is l or m is n:
                    return d
                d0, d1 = (m[j] - l[j]) / (m[0] - l[0]), (n[j] - m[j]) / (n[0] - m[0])
                return 0.0 if d0 * d1 <= 0 else 2 * d0 * d1 / (d0 + d1)
            m0, m1 = slope(p, a, b), slope(a, b, q)
            t2, t3 = t * t, t * t * t
            out.append((2 * t3 - 3 * t2 + 1) * a[j] + (t3 - 2 * t2 + t) * h * m0 + (3 * t2 - 2 * t3) * b[j]
                       + (t3 - t2) * h * m1)
        return tuple(out)

    def _p(self, u, z):
        if self.cr:
            while u > 2:
                u -= 4
            while u < -2:
                u += 4
            for a, b in zip(self.cr, self.cr[1:]):
                if a <= u <= b:
                    return self._q(a, z).lerp(self._q(b, z), (u - a) / (b - a))
        return self._q(u, z)

    def _q(self, u, z):
        cx, hw, yc, df, db = self.at(z)
        a = u * math.pi / 2
        s, c = math.sin(a), math.cos(a)
        return V((cx + hw * math.copysign(abs(s) ** self.k, s),
                  yc - (df if c >= 0 else db) * math.copysign(abs(c) ** self.k, c), z))

    def normal(self, u, z):
        e = 0.03
        du = self._p(u + e, z) - self._p(u - e, z)
        dz = self._p(u, z + e) - self._p(u, z - e)
        n = du.cross(dz)
        return n.normalized() if n.length > 1e-9 else V((0, -1, 0))

    def S(self, u, z, off=0.0):
        return self._p(u, z) + (self.normal(u, z) * off if off else V((0, 0, 0)))

    def ux(self, x, z):
        """u of the front surface point with local x."""
        cx, hw, *_ = self.at(z)
        r = max(-1.0, min(1.0, (x - cx) / hw))
        return math.copysign(math.asin(abs(r) ** (1 / self.k)) * 2 / math.pi, r)

    def solid(self, zs, nu=14, off=0.0, mat=CRIM, bevel=0.0):
        us = self.cr[:-1] if self.cr else [-2 + 4 * i / nu for i in range(nu)]
        rings = [[self.S(u, z, off) for u in us] for z in zs]
        g = ringloft(rings, mat)
        return g.bevel(bevel, 1, min_angle=25.0) if bevel else g

    def patch(self, u0, u1, z0, z1, th=0.06, lift=0.0, mat=BLACK, nu=5, nv=5, rim=0.020, edge=EDGE, hide=True):
        """Curved armour plate on the body: u0/u1 = side edges (laws of v), z0/z1 = lower / upper edges (laws
        of t), each a number, control points or callable. The bevelled rim is a separate light material:
        the rim-catching line that keeps black armour readable."""
        # grid columns snap onto the body's creases (column chosen at mid height, so creases run straight)
        snap = {}
        a_, b_ = _ev(u0, 0.5), _ev(u1, 0.5)
        for c in self.cr + [c + 4 for c in self.cr] + [c - 4 for c in self.cr]:
            if a_ + 0.04 < c < b_ - 0.04:
                i = min(nu - 1, max(1, int(round((c - a_) / (b_ - a_) * nu))))
                snap.setdefault(i, c)
        keys = sorted(snap)

        def q(t, v, off, inset=False):
            ua, ub = _ev(u0, v), _ev(u1, v)
            if keys:
                pts = [(0.0, ua)] + [(i / nu, min(max(snap[i], ua + 0.02), ub - 0.02) if ua < ub else ua) for i in keys] + [(1.0, ub)]
                u = _ev(pts, t)
            else:
                u = ua * (1 - t) + ub * t
            za, zb = _ev(z0, t), _ev(z1, t)
            z = za * (1 - v) + zb * v
            if inset:                  # only the outermost rows / columns move in by the rim width
                eu, ez = et * (ub - ua), ev * (zb - za)
                u = min(max(u, ua + eu), ub - eu)
                z = min(max(z, za + ez), zb - ez)
            return self.S(u, z, off)
        lt = max(0.05, (q(1, .5, lift) - q(0, .5, lift)).length)
        lv = max(0.05, (q(.5, 1, lift) - q(.5, 0, lift)).length)
        et, ev = min(0.2, rim / lt), min(0.2, rim / lv)
        verts, faces, mats = [], [], []
        N, M = nu + 1, nv + 1

        def add(t, v, off, inset=False):
            verts.append(q(t, v, off, inset))
            return len(verts) - 1
        inner = [[add(i / nu, j / nv, lift) for i in range(N)] for j in range(M)]
        outer = [[add(i / nu, j / nv, lift + th, True) for i in range(N)]
                 for j in range(M)]

        def border(G):
            return [G[0][i] for i in range(nu)] + [G[j][nu] for j in range(nv)] + \
                   [G[nv][i] for i in range(nu, 0, -1)] + [G[j][0] for j in range(nv, 0, -1)]
        for j in range(nv):
            for i in range(nu):
                faces.append((outer[j][i], outer[j][i + 1], outer[j + 1][i + 1], outer[j + 1][i]))
                mats.append(mat)
                faces.append((inner[j][i], inner[j + 1][i], inner[j + 1][i + 1], inner[j][i + 1]))
                mats.append(K.HIDDEN if hide else GUN)
        bi, bo = border(inner), border(outer)
        n = len(bi)
        idx = [(i / nu, 0.0) for i in range(nu)] + [(1.0, j / nv) for j in range(nv)] + \
              [(i / nu, 1.0) for i in range(nu, 0, -1)] + [(0.0, j / nv) for j in range(nv, 0, -1)]
        br = [add(t, v, lift + max(th - rim, th * 0.3)) for t, v in idx]
        for a in range(n):
            b = (a + 1) % n
            faces.append((br[a], br[b], bo[b], bo[a]))
            mats.append(edge or mat)
            faces.append((bi[a], bi[b], br[b], br[a]))
            mats.append(mat)
        return pyd(verts, faces, mats)


def _du(B, u, z, w):
    """u half-width of a w metre wide tile at (u, z)."""
    return w * 0.5 / max(0.05, (B.S(u + 0.05, z) - B.S(u - 0.05, z)).length / 0.1)


def tile(B, u, z, w, h, lift, mat=BLACK, bolts=True, th=0.018, r=0.012):
    """Small bolted access panel on a body's armour (lift = armour face height)."""
    d = _du(B, u, z, w)
    g = B.patch(u - d, u + d, z - h / 2, z + h / 2, th=th, lift=lift, mat=mat, nu=1, nv=1, rim=0.012, edge=GUN)
    if bolts:
        for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            q = (u + su * d * 0.78, z + sv * h * 0.38)
            g.merge(K._bolt_at(B.S(q[0], q[1], lift + th), B.normal(*q), r, GUN))
    return g


def gill(B, u, z, w, h, lift, n=4, mat=GUN):
    """Vent: a black well with n raked slats, framed by a thin rim."""
    d = _du(B, u, z, w)
    g = B.patch(u - d, u + d, z - h / 2, z + h / 2, th=0.012, lift=lift, mat='bore', nu=1, nv=1, rim=0.012, edge=EDGE)
    p = h * 0.86 / n
    for i in range(n):
        zc = z - h * 0.43 + p * (i + 0.5)
        g.merge(B.patch(u - d * 0.86, u + d * 0.86, zc - p * 0.30, zc + p * 0.30, th=0.03, lift=lift + 0.008, mat=mat, nu=1, nv=1, rim=0.02, edge=mat))
    return g


def pyd(verts, faces, mats):
    g = Geo.from_pydata([tuple(v) for v in verts], faces, mats[0])
    g.bm.faces.ensure_lookup_table()
    for f, m in zip(g.bm.faces, mats):
        f.material_index = g.mi(m)
    g.fix_normals()
    return g


def ringloft(rings, mat=BLACK, bevel=0.0, mats=None):
    """Closed loft through rings of 3D points (equal counts), capped."""
    n = len(rings[0])
    verts = [p for r in rings for p in r]
    faces, fm = [], []
    for k in range(len(rings) - 1):
        for i in range(n):
            j = (i + 1) % n
            faces.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
            fm.append(mats[i] if mats else mat)
    faces.append(tuple(reversed(range(n))))
    fm.append(mat)
    faces.append(tuple(range((len(rings) - 1) * n, len(rings) * n)))
    fm.append(mat)
    g = pyd(verts, faces, fm)
    return g.bevel(bevel, 1, min_angle=25.0) if bevel else g


def feather(p0, p1, out, w0, w1, th=0.075, bow=0.0, sweep=0.0, bulge=0.0, rake=0.35, n=6, ridge=-0.12, flip=False,
            mat=BLACK, edge=EDGE, under=GUN, root=0.0):
    """Swept feather blade p0 -> p1: a cambered lens section with a long crease, a light leading / trailing bevel
    and a raked tip. out = the face that shows; bow lifts the middle along it; sweep curves the tip along the
    chord; rake cuts the tip back on the trailing side; root rakes the root the same way."""
    p0, p1 = V(p0), V(p1)
    d = p1 - p0
    L = d.length
    d = d / L
    N = V(out)
    N = (N - d * N.dot(d)).normalized()
    C = d.cross(N).normalized() * (-1.0 if flip else 1.0)
    e = min(0.09, 0.016 / max(w0, w1, 0.1) + 0.012)
    sec = [(-0.5, 0.0), (-0.5 + e, 0.62), (ridge, 1.0), (0.24, 0.86), (0.5 - e, 0.5), (0.5, 0.0), (0.2, -0.32),
           (-0.25, -0.32)]
    mats = [edge or mat, mat, mat, mat, edge or mat, under, under, under]
    rings = []
    for i in range(n + 1):
        t = i / n
        w = w0 + (w0 * 0.5 + w1 * 0.5 + bulge - w0) * t / 0.4 if t < 0.4 else (w0 * 0.5 + w1 * 0.5 + bulge) * (1 - (t - 0.4) / 0.6) + w1 * (t - 0.4) / 0.6
        c0 = p0 + N * (bow * 4 * t * (1 - t)) + C * (sweep * t * t)
        k = th * (0.45 + 0.55 * (1 - t)) * min(1.0, 0.30 + 5.0 * t)
        w *= min(1.0, 0.62 + 3.0 * t)
        ring = []
        for c, h in sec:
            s = t * L * (1 - rake * (c + 0.5) * t) + root * (c + 0.5) * (1 - t) * w0
            ring.append(c0 + d * s + C * (c * w) + N * (h * k - w * 0.10 * (2 * c) ** 2 * 0.5))
        rings.append(ring)
    return ringloft(rings, mat, mats=mats)


# --------------------------------------------------------------------------- small parts
def louvres_lite(w, h, count=5, depth=0.06, angle=28.0, thickness=0.018, mat=GUN, side_mat=BLACK):
    g = Geo()
    pitch = h / count
    for i in range(count):
        g.merge(P.box((w, pitch * 1.25, thickness), bevel=0.004, segs=1, mat=mat).rotate((-angle, 0, 0))
                .move(0, -h / 2 + pitch * (i + 0.5), depth))
    for x in (-w / 2 - 0.012, w / 2 + 0.012):
        g.merge(P.box((0.02, h + 0.02, depth * 1.7), bevel=0.004, segs=1, mat=side_mat).move(x, 0, depth * 0.85))
    return g


def hose(points, r=0.03, mat='rubber', fittings=True, segs=8):
    g = P.sweep(points, r, segs, mat=mat, subdiv=3)
    if fittings:
        pts = [V(q) for q in points]
        for a0, b0 in ((pts[0], pts[1]), (pts[-1], pts[-2])):
            g.merge(P.cylinder(r * 1.45, r * 3.0, 10, bevel=0.0, bsegs=1, mat=STEEL, z0=0.0)
                    .align((b0 - a0).normalized(), loc=a0))
    return g


def box(size, loc, mat=GUN, rot=None, ch=0.0, axes='XYZ', bevel=0.008):
    g = P.box(size, bevel=bevel, segs=1, chamfer=ch, chamfer_axes=axes, mat=mat)
    if rot:
        g.rotate(rot)
    return g.move(*loc)


def cyl(r, h, loc, axis=(0, 0, 1), segs=16, mat=GUN, bevel=0.0):
    """Cylinder centred on loc along axis."""
    a = V(axis).normalized()
    return P.cylinder(r, h, segs, bevel=bevel, bsegs=1, mat=mat).align(
        a, up=(0, 0, 1) if abs(a.z) < 0.9 else (0, 1, 0), loc=loc)


def strut(p0, p1, w, t, mat=CRIM, side=(1, 0, 0), ch=0.02):
    """Rectangular frame member p0 -> p1 (w along `side`)."""
    M, L = K.frame_along(p0, p1, side)
    return P.box((w, t, L), bevel=0.006, segs=1, chamfer=ch, chamfer_axes='Z', mat=mat).move(0, 0, L / 2).transform(M)


# ============================================================================ pelvis + tail
def build_pelvis():
    g = Geo()
    core = Body([(4.82, 0, 0.20, 0.0, 0.26, 0.24), (5.1, 0, 0.42, 0.02, 0.40, 0.36), (5.55, 0, 0.50, 0.04, 0.42, 0.42),
                 (5.95, 0, 0.36, 0.08, 0.34, 0.36)], 0.7, (0.28, 0.8, 1.3, 1.75))
    g.merge(core.solid([4.82, 5.1, 5.55, 5.95], 12, mat=CRIM, bevel=0.012))
    g.merge(P.banded_cylinder([(0.05, 0.36, GUN), (0.10, 0.44, CRIM), (0.04, 0.40, STEEL), (0.07, 0.43, GUN)], segs=30,
                              step=0.0).move(TORSO.x, TORSO.y, 5.90))
    g.merge(P.bolt_circle((TORSO.x, TORSO.y, 6.16), (0, 0, 1), 0.385, 12, r=0.016))
    # split front keel: two unequal shards over the crimson frame
    g.merge(core.patch([(0, -0.02), (1, 0.03)], [(0, 0.10), (0.5, 0.55), (1, 0.50)], [(0, 4.56), (1, 4.86)], 5.92, th=0.07,
                       lift=0.07, nu=3, nv=5))
    g.merge(core.patch([(0, -0.2), (0.5, -0.60), (1, -0.50)], [(0, -0.09), (1, -0.05)], [(0, 5.02), (1, 4.80)], 5.84,
                       th=0.06, lift=0.05, mat=GREY, nu=3, nv=5))
    g.merge(core.patch(1.45, 2.55, 4.98, 5.84, th=0.06, lift=0.05, mat=GREY, nu=4, nv=3))
    for s in (1, -1):
        g.merge(K.drum((s * 0.52, HIP.y, HIP.z), (1, 0, 0), 0.30, 0.24, mat=GUN, rim=CRIM, profile='ring', hub=False, segs=28))
        # hip yoke + stub that carries the skirt blades
        g.merge(strut((s * 0.38, 0.05, 5.62), (s * 1.02, 0.12, 5.76), 0.3, 0.16, CRIM, side=(0, 1, 0)))
        g.merge(cyl(0.075, 0.44, (s * 1.02, 0.12, 5.76), (0, 1, 0), 14, STEEL))
        # hip vanes: a black blade over a grey one, swept back (nightjar flank feathers), unequal L / R
        k = 1.0 if s > 0 else 0.84
        g.merge(feather((s * 0.70, -0.62, 5.86), (s * (0.95 + 0.62 * k), 1.75 * k, 5.52), (s * 0.55, 0, 1), 0.36, 0.20, th=0.08,
                        bow=0.12, bulge=0.20, rake=0.5, flip=s < 0, n=7))
        g.merge(feather((s * 0.98, -0.30, 5.66), (s * (1.10 + 0.42 * k), 1.25 * k, 5.24), (s, 0, 0.45), 0.30, 0.16, th=0.06,
                        bow=0.08, bulge=0.12, rake=0.5, flip=s < 0, mat=GREY))
        for y in (-0.12, 0.30):
            g.merge(box((0.12, 0.10, 0.10), (s * 1.04, y, 5.76)))
        g.merge(K.ram((s * 0.42, 0.40, 5.66), (s * 0.98, 0.62, 5.70), r=0.05, frac=0.55, segs=14, up=(0, 0, 1)))
        g.merge(hose([(s * 0.36, -0.30, 5.88), (s * 0.60, -0.42, 5.72), (s * 0.60, -0.28, 5.44)], 0.028))
    # tail: a carrier block + four unequal stabiliser vanes fanned behind the pelvis
    g.merge(box((0.62, 0.36, 0.24), (0, 0.56, 5.72), CRIM, ch=0.05))
    g.merge(cyl(0.085, 0.74, (0, 0.70, 5.76), (1, 0, 0), 16, STEEL))
    for x0, x1, L, dz, m, w in ((0.13, 0.26, 2.25, -0.40, BLACK, 0.24), (-0.13, -0.24, 1.85, -0.30, BLACK, 0.24),
                                (0.32, 0.78, 1.55, -0.16, GREY, 0.20), (-0.32, -0.72, 1.30, -0.10, GREY, 0.20)):
        s = 1 if x0 > 0 else -1
        g.merge(feather((x0, 0.66, 5.80), (x1, 0.66 + L, 5.80 + dz), (s * 0.18, 0.1, 1), w, w * 0.75, th=0.055, bow=0.10,
                        bulge=0.10, rake=0.4, flip=s < 0, mat=m))
    return g


# ============================================================================ torso
TB = Body([(6.78, 0, 0.44, 0.10, 0.36, 0.40), (7.10, 0, 0.62, 0.06, 0.54, 0.52), (7.60, 0, 1.04, 0.03, 0.90, 0.68),
           (8.12, 0, 1.38, 0.03, 1.04, 0.76), (8.52, 0, 1.30, 0.06, 0.92, 0.76), (8.92, 0, 0.86, 0.14, 0.50, 0.60)], 0.70,
          (0.17, 0.60, 1.10, 1.62))


def slot_x(z):
    """Centre line of the chest split: offset to the rig's right and raked."""
    return -0.20 - 0.13 * (z - 7.1) / 1.4


def build_torso():
    g = Geo()
    # ---- waist: an exposed crimson spine, three collars, four rams, hoses
    g.merge(P.banded_cylinder([(0.10, 0.30, GUN), (0.12, 0.25, CRIM), (0.05, 0.30, GUN), (0.12, 0.25, CRIM),
                               (0.05, 0.30, GUN), (0.16, 0.26, CRIM)], segs=24, step=0.0, mat=GUN).move(0, TORSO.y, 6.20))
    for sx in (1, -1):
        g.merge(K.ram((sx * 0.33, -0.12, 6.22), (sx * 0.42, -0.24, 6.92), r=0.06, frac=0.5, segs=16, up=(1, 0, 0)))
        g.merge(K.ram((sx * 0.30, 0.42, 6.22), (sx * 0.40, 0.44, 6.95), r=0.055, frac=0.5, segs=14, up=(1, 0, 0)))
        g.merge(hose([(sx * 0.12, -0.16, 6.22), (sx * 0.20, -0.36, 6.5), (sx * 0.14, -0.30, 6.92)], 0.034, CRIM))
        g.merge(hose([(sx * 0.36, 0.14, 6.2), (sx * 0.52, 0.16, 6.55), (sx * 0.46, 0.14, 7.0)], 0.04))
    # ---- inner rib cage (crimson frame) + dark upper deck
    g.merge(TB.solid([6.80, 7.10, 7.60, 8.12, 8.52], 18, off=-0.13, mat=CRIM), TB.solid([8.50, 8.92], 18, off=-0.10, mat=GUN))
    # ---- furnace core: a raked, recessed louvre bank in the split
    z0, z1 = 7.06, 8.56
    n = 9
    rows = []
    for i in range(n + 1):
        z = z0 + (z1 - z0) * i / n
        x = slot_x(z)
        y = TB.S(TB.ux(x, z), z, -0.10).y
        rows.append((x, y, z))
    for i in range(n):
        a, b = V(rows[i]), V(rows[i + 1])
        c = (a + b) * 0.5
        w = 0.27
        tilt = math.degrees(math.atan2(b.y - a.y, b.z - a.z))
        g.merge(box((w, 0.13, 0.028), (c.x, c.y - 0.035, c.z), GUN, rot=(-32, 0, 0), bevel=0.004))
        g.merge(box((w - 0.03, 0.02, (b - a).length * 0.62), (c.x, c.y + 0.035, c.z), 'core_glow', rot=(-tilt, 0, 0), bevel=0.0))
    # ---- the two keel slabs (unequal) and their second tiers
    hw = 0.175

    def sl(z, side):
        x = slot_x(z) + side * hw
        return TB.ux(x, z)

    def law(za, zb, side):
        return lambda v: sl(za + (zb - za) * v, side)
    # left slab: one tall sweep from the belly to the collar
    g.merge(TB.patch(law(6.98, 7.74, 1), [(0, 0.50), (1, 0.90)], [(0, 6.94), (0.5, 7.06), (1, 7.36)], [(0, 7.78), (0.5, 7.86), (1, 7.98)], th=0.07,
                     lift=0.02, nu=6, nv=4))
    g.merge(TB.patch(law(7.70, 8.62, 1), [(0, 0.94), (0.5, 0.92), (1, 0.80)], [(0, 7.62), (0.45, 7.70), (1, 7.92)],
                     [(0, 8.62), (0.55, 8.66), (1, 8.50)], th=0.10, lift=0.08, nu=6, nv=5))
    g.merge(TB.patch(lambda v: 0.26 - 0.05 * v, [(0, 0.62), (1, 0.74)], [(0, 7.90), (1, 8.06)], [(0, 8.44), (1, 8.36)], th=0.05,
                     lift=0.18, mat=GREY, nu=4, nv=3))
    # right slab: two shorter shards, the lower one tucked under the upper
    g.merge(TB.patch([(0, -0.60), (1, -0.86)], law(7.10, 7.86, -1), [(0, 7.42), (1, 7.06)], [(0, 7.92), (1, 7.80)], th=0.07,
                     lift=0.03, mat=GREY, nu=5, nv=4))
    g.merge(TB.patch([(0, -0.88), (1, -0.80)], law(7.80, 8.74, -1), [(0, 7.86), (0.6, 7.74), (1, 7.62)],
                     [(0, 8.48), (0.5, 8.66), (1, 8.78)], th=0.10, lift=0.06, nu=6, nv=5))
    # surface breakup: access tiles, gills, belly seam, upper-deck cover plates
    g.merge(tile(TB, 0.34, 7.44, 0.34, 0.24, 0.09), tile(TB, 0.40, 8.22, 0.30, 0.14, 0.23, GREY), gill(TB, 0.78, 8.20, 0.20, 0.36, 0.18, 5),
            tile(TB, -0.42, 8.14, 0.42, 0.22, 0.16), gill(TB, -0.70, 8.30, 0.20, 0.34, 0.16, 4), tile(TB, -0.34, 7.54, 0.24, 0.20, 0.10, BLACK))
    g.merge(TB.patch(0.10, 0.62, 8.70, 8.92, th=0.06, lift=0.02, mat=GREY, nu=3, nv=1), TB.patch(-0.66, -0.16, 8.74, 8.92, th=0.05, lift=0.0, mat=GREY, nu=3, nv=1))
    # flank plates, rear deck
    for s in (1, -1):
        g.merge(TB.patch(*sorted((s * 0.93, s * 1.50)), 7.24, 7.80, th=0.05, lift=0.02, mat=GREY, nu=4, nv=3))
        g.merge(TB.patch(*sorted((s * 1.18, s * 1.95)), 7.70, 8.84, th=0.06, lift=0.02, nu=4, nv=5))
        v = louvres_lite(0.40, 0.42, 5, depth=0.03, angle=30, side_mat=GREY)
        v.align((s, 0.1, -0.25), up=(0, 0, 1), loc=TB.S(s * 1.08, 7.22, 0.0) + V((0, 0, -0.18)))
        g.merge(v)
        # shoulder socket: stacked rings on a crimson stub
        g.merge(K.drum((s * 1.44, SHOULDER.y, SHOULDER.z), (1, 0, 0), 0.36, 0.42, mat=CRIM, rim=GUN, hub=False, segs=28))
        g.merge(P.bolt_circle((s * 1.655, SHOULDER.y, SHOULDER.z), (s, 0, 0), 0.25, 8, r=0.018))
        g.merge(hose([(s * 1.10, -0.55, 7.62), (s * 1.44, -0.52, 7.70), (s * 1.62, -0.24, 7.90)], 0.034))
        g.merge(hose([(s * 1.06, -0.42, 7.56), (s * 1.42, -0.38, 7.58), (s * 1.62, -0.10, 7.80)], 0.028, CRIM))
        # brake vernier housings under the chest corners
        g.merge(box((0.24, 0.30, 0.20), (s * 0.86, -0.66, 7.36), GUN, ch=0.05, axes='Y'))
    # ---- collar: raised shards that frame the hood (the left one stands taller)
    g.merge(feather((0.66, -0.98, 8.52), (0.74, 0.30, 9.56), (1, 0, 0.1), 0.52, 0.30, th=0.10, bow=0.05, bulge=0.10, rake=0.35))
    g.merge(feather((-0.66, -0.96, 8.50), (-0.72, 0.22, 9.20), (-1, 0, 0.1), 0.46, 0.24, th=0.10, bow=0.05, bulge=0.08,
                    rake=0.35, flip=True))
    g.merge(cyl(0.30, 0.22, (0, -0.24, 8.86), segs=20, mat=GUN), cyl(0.24, 0.40, (0, -0.24, 8.88), segs=20, mat=CRIM))
    g.merge(box((1.2, 0.55, 0.16), (0, 0.42, 8.93), GUN, ch=0.05, axes='X'))
    # ---- back-weapon roots
    bx, by, bz = LANCE_MOUNT
    g.merge(strut((0.60, 0.66, 8.62), (bx, by - 0.20, bz), 0.40, 0.26, GUN))
    g.merge(strut((0.52, 0.80, 8.05), (bx - 0.02, by - 0.14, bz - 0.16), 0.22, 0.14, GUN))
    cx, cy, cz = CANNON_MOUNT
    g.merge(strut((cx + 0.30, 0.62, 8.58), (cx, cy, cz), 0.32, 0.26, GUN))
    g.merge(K.ram((cx + 0.40, 0.92, 8.32), (cx, cy + 0.02, cz - 0.12), r=0.07, frac=0.55, segs=16, up=(1, 0, 0)))
    for dx in (-0.21, 0.21):
        g.merge(cyl(0.19, 0.07, (cx + dx, cy, cz), (1, 0, 0), 18, GUN))
    for z in (7.15, 8.2):
        g.merge(box((1.0, 0.30, 0.14), (0, 0.80, z), GUN))
    return g


# ============================================================================ head: the hood
def hood_ring(y, top, bot, hw, lean, th):
    """One pointed-arch section of the cowl: outer arch then inner arch. lean = how far the crown leads."""
    outer = [(-0.80, 0.0), (-1.0, 0.30), (-0.93, 0.58), (-0.60, 0.84), (0.0, 1.0), (0.60, 0.84), (0.93, 0.58), (1.0, 0.30),
             (0.80, 0.0)]
    H = top - bot
    pts = [V((x * hw, y - lean * h, bot + H * h)) for x, h in outer]
    inn = [V((x * (hw - th), y - lean * h + 0.01, bot + 0.02 + (H - th * 1.3) * h)) for x, h in reversed(outer)]
    return pts + inn


def build_head():
    g = Geo()
    # crown leads the jaw: the opening rakes back toward the chin like a drawn hood
    rings = [hood_ring(-0.98, 9.60, 8.86, 0.33, 0.24, 0.045), hood_ring(-0.90, 9.66, 8.82, 0.40, 0.24, 0.06),
             hood_ring(-0.50, 9.77, 8.76, 0.465, 0.12, 0.07), hood_ring(-0.02, 9.72, 8.84, 0.41, 0.0, 0.07),
             hood_ring(0.44, 9.60, 9.06, 0.26, -0.10, 0.06), hood_ring(0.86, 9.50, 9.30, 0.07, -0.16, 0.02)]
    mats = [BLACK] * 8 + [GUN] + [GUN] * 8 + [GUN]
    hood = ringloft(rings, BLACK, mats=mats)
    # light brim: the front lip of the hood is the rim-catching line of the face
    for f in hood.bm.faces:
        c = f.calc_center_median()
        if c.y < -0.90 and f.normal.y < -0.30:
            f.material_index = hood.mi(EDGE)
    g.merge(hood)
    # crest spine: a low keel along the crown, swept past the nape (no antenna)
    g.merge(feather((0, -1.02, 9.70), (0, 1.12, 9.62), (0, 0, 1), 0.13, 0.07, th=0.07, bow=0.10, rake=0.0, n=8, ridge=0.0,
                    mat=GREY))
    # inner skull + recessed face wedge
    sk = Body([(8.74, 0, 0.17, -0.42, 0.26, 0.3), (8.95, 0, 0.28, -0.46, 0.44, 0.42), (9.3, 0, 0.30, -0.46, 0.50, 0.44),
               (9.6, 0, 0.18, -0.5, 0.34, 0.36)], 0.85)
    g.merge(sk.solid([8.74, 8.95, 9.3, 9.6], 14, mat=GUN))
    # face mask: two raked plates that meet beside the slit; the sensor sits deep between them
    for s in (1, -1):
        g.merge(sk.patch(*sorted((s * 0.13, s * 0.80)), [(0, 8.84), (1, 8.84)], 9.50, th=0.05, lift=0.015, mat=BLACK, nu=3,
                         nv=4, rim=0.018))
    g.merge(sk.patch(-0.13, 0.13, 8.86, 9.52, th=0.012, lift=0.006, mat='glass', nu=2, nv=4, rim=0.004, edge='glass'))
    # chin tines + neck hoses
    g.merge(feather((0, -0.70, 8.80), (0, -1.06, 9.0), (0, -0.4, -1), 0.26, 0.10, th=0.05, rake=0.0, n=3, ridge=0.0, mat=GREY))
    for s in (1, -1):
        g.merge(hose([(s * 0.16, -0.22, 8.74), (s * 0.26, -0.12, 8.86), (s * 0.20, -0.02, 9.02)], 0.03, CRIM, False))
        # temple pivots of the hood
        g.merge(cyl(0.085, 0.06, (s * 0.455, -0.42, 9.10), (1, 0, 0), 18, GUN))
        g.merge(cyl(0.045, 0.09, (s * 0.455, -0.42, 9.10), (1, 0, 0), 12, STEEL))
    build_head.sk = sk
    return g


def build_eye():
    """The one vertical sensor slit (flat emissive: rig.js drives everything under the eye node)."""
    build_eye.sk = sk = build_head.sk
    return sk.patch([(0, -0.012), (0.3, -0.034), (0.75, -0.034), (1, -0.012)], [(0, 0.012), (0.3, 0.034), (0.75, 0.034), (1, 0.012)],
                    8.95, 9.44, th=0.016, lift=0.016, mat='lens', nu=1, nv=5, rim=0.004, edge='lens')


# ============================================================================ arms
def build_arm(side):
    """Feather shoulder + open upper arm (authored for +X; the right one is smaller and mirrored)."""
    g = Geo()
    S = SHOULDER
    g.merge(K.drum((S.x - 0.03, S.y, S.z), (1, 0, 0), 0.34, 0.36, mat=GUN, rim=CRIM, segs=28))
    # blade carrier: a crimson root block and three hinge pins
    g.merge(strut((S.x - 0.05, S.y + 0.02, S.z + 0.10), (S.x + 0.16, S.y - 0.02, S.z + 0.62), 0.34, 0.30, CRIM, side=(0, 1, 0)))
    big = side == 'L'
    # three overlapping shards, (root, tip, out, w0, w1, bulge, material), top one longest
    if big:
        F = [((1.70, -0.92, 8.84), (3.50, 1.72, 9.16), (0.55, -0.25, 1.0), 0.52, 0.20, 0.46, BLACK),
             ((1.98, -0.96, 8.64), (3.58, 1.36, 8.46), (0.9, -0.35, 0.62), 0.50, 0.18, 0.40, BLACK),
             ((2.14, -0.90, 8.36), (3.34, 0.98, 7.70), (1.0, -0.40, 0.22), 0.42, 0.14, 0.32, GREY)]
    else:
        F = [((1.70, -0.80, 8.76), (3.10, 1.36, 8.86), (0.60, -0.25, 1.0), 0.46, 0.18, 0.36, BLACK),
             ((1.96, -0.82, 8.54), (3.12, 1.04, 8.20), (0.95, -0.35, 0.55), 0.42, 0.16, 0.32, BLACK),
             ((2.06, -0.74, 8.26), (2.90, 0.70, 7.60), (1.0, -0.40, 0.18), 0.34, 0.12, 0.24, GREY)]
    for k, (a, b, n, w0, w1, bl, m) in enumerate(F):
        g.merge(feather(a, b, n, w0, w1, th=0.11 - 0.015 * k, bow=0.20, sweep=-0.10, bulge=bl, rake=0.45, n=8, mat=m, root=-0.3))
        # hinge pin + standoff from the carrier to the blade
        q = V(a).lerp(V(b), 0.30) + V(n).normalized() * 0.08
        g.merge(strut((S.x + 0.10, S.y - 0.10, S.z + 0.52 - 0.16 * k), q, 0.13, 0.11, GUN, side=(0, 1, 0)))
    # upper arm: a crimson bone, rams front and back, two slim shells
    F_ = seg_frame(SHOULDER, ELBOW)
    L = L_UARM
    fr = Geo()
    B = Body([(-L, 0, 0.17, 0, 0.18, 0.18), (-1.0, 0, 0.21, 0, 0.24, 0.22), (-0.45, 0, 0.23, 0, 0.26, 0.24), (-0.2, 0, 0.18, 0, 0.2, 0.2)], 0.76, (0.3, 0.75, 1.25, 1.7))
    fr.merge(box((0.24, 0.26, L - 0.42), (0, 0, -L / 2 - 0.02), CRIM, ch=0.05, axes='Z'))
    fr.merge(B.patch(0.30, 1.75, [(0, -1.02), (0.5, -1.22), (1, -1.05)], [(0, -0.42), (1, -0.36)], th=0.05, lift=0.05, nu=5, nv=3))
    fr.merge(B.patch(-1.5, -0.35, -1.10, -0.55, th=0.045, lift=0.05, mat=GREY, nu=4, nv=3))
    for yy, r in ((-0.25, 0.062), (0.27, 0.07)):
        fr.merge(K.ram((0.0, yy, -0.30), (0.0, yy * 0.85, -(L - 0.12)), r=r, frac=0.52, segs=16, up=(1, 0, 0), eyes=True))
    fr.merge(hose([(-0.16, 0.18, -0.28), (-0.27, 0.22, -0.75), (-0.22, 0.12, -1.28)], 0.028))
    for cx, sg in ((-0.27, -1), (0.27, 1)):
        fr.merge(K.cheek((cx, 0.0, -L), sg, 0.25, 0.06, strap_to=(0.0, -(L - 0.42)), strap_w=0.26, bolts=3, lite=True))
    g.merge(fr.transform(F_))
    if side == 'R':
        g.mirror('X')
    return g


FB = Body([(-1.72, 0, 0.19, 0, 0.20, 0.19), (-1.25, 0, 0.25, 0, 0.26, 0.25), (-0.65, 0, 0.31, 0, 0.32, 0.31), (-0.15, 0, 0.25, 0, 0.26, 0.25),
           (0.22, 0, 0.14, -0.04, 0.16, 0.14)], 0.72, (0.30, 0.78, 1.25, 1.7))


def build_forearm_local(blade):
    g = Geo()
    g.merge(K.drum((0, 0, 0), (1, 0, 0), 0.23, 0.44, mat=GUN, rim=CRIM, segs=24))
    g.merge(FB.solid([-1.70, -1.25, -0.65, -0.2], 12, off=-0.07, mat=CRIM))
    # upper shell runs past the elbow into a point (elbow spur), lower shell stops short: rams show between
    g.merge(FB.patch([(0, -0.62), (0.6, -0.80), (1, -0.10)], [(0, 0.62), (0.6, 0.80), (1, 0.10)], [(0, -1.52), (0.5, -1.66), (1, -1.52)],
                     0.40, th=0.055, lift=0.02, nu=6, nv=7))
    g.merge(FB.patch([(0, 1.12), (1, 1.20)], [(0, 1.62), (1, 1.70)], -1.36, -0.36, th=0.045, lift=0.02, mat=GREY, nu=2, nv=4))
    g.merge(FB.patch([(0, -1.62), (1, -1.70)], [(0, -1.12), (1, -1.20)], -1.36, -0.36, th=0.045, lift=0.02, mat=GREY, nu=2, nv=4))
    g.merge(tile(FB, 0.0, -0.52, 0.22, 0.34, 0.075, GREY), gill(FB, 0.52, -0.92, 0.15, 0.40, 0.075, 5), tile(FB, -0.52, -0.80, 0.14, 0.30, 0.075))
    g.merge(K.ram((0, 0.27, -0.16), (0, 0.24, -1.56), r=0.062, frac=0.55, segs=16, up=(1, 0, 0), eyes=True))
    for s in (1, -1):
        g.merge(hose([(s * 0.24, 0.05, -0.05), (s * 0.31, 0.04, -0.6), (s * 0.25, 0.05, -1.3), (s * 0.15, 0.06, -1.68)], 0.024,
                     CRIM if s > 0 else 'rubber', False))
    g.merge(P.banded_cylinder([(0.05, 0.19, GUN), (0.08, 0.16, STEEL), (0.05, 0.19, GUN)], segs=20, step=0.0, mat=GUN).move(0, 0, -1.82))
    return g


def build_hand_local(right):
    """Slim four-taloned hand closed around a grip that runs along local Y at z = -(L_FARM + 0.36)."""
    g = Geo()
    zw = -L_FARM
    g.merge(box((0.26, 0.30, 0.34), (0, 0.02, zw - 0.22), GUN, ch=0.05, axes='Z'))
    g.merge(box((0.07, 0.30, 0.30), (0.165, 0.02, zw - 0.24), BLACK, ch=0.04, axes='X'))
    for i in range(4):
        y = -0.10 + i * 0.085
        g.merge(cyl(0.040, 0.075, (0.14, y, zw - 0.40), (0, 1, 0), 10, STEEL))
        g.merge(box((0.060, 0.070, 0.17), (0.15, y, zw - 0.49), GREY, ch=0.014, axes='Z', bevel=0.0))
        g.merge(box((0.16, 0.066, 0.060), (0.07, y, zw - 0.58), BLACK, ch=0.014, axes='X', bevel=0.0))
        g.merge(box((0.055, 0.062, 0.14), (-0.04, y, zw - 0.52), GUN, ch=0.014, axes='Z', bevel=0.0))
    g.merge(box((0.07, 0.10, 0.22), (-0.15, -0.06, zw - 0.38), GREY, rot=(0, -14, 0), ch=0.016, axes='Z', bevel=0.0))
    if not right:
        g.merge(cyl(0.055, 0.44, (0.03, 0.02, zw - 0.46), (0, 1, 0), 12, 'rubber'))
    return g


# ============================================================================ arm weapons (forearm-local)
GUN_Y = -0.27                       # rifle bore line above the grip
RIFLE_MUZZLE = V((0.0, GUN_Y, -(L_FARM + 3.86)))
BLADE_X = 0.46
BLADE_MUZZLE = V((BLADE_X, 0.0, -(L_FARM + 1.40)))


def build_rifle_local():
    """RF-31 'QUILL': a long slim rifle. Curved receiver shell, magazine lying on top and canted outboard, slotted
    barrel shroud, thin muzzle tine."""
    g = Geo()
    z = -L_FARM
    rb = Body([(z - 1.70, 0, 0.115, GUN_Y, 0.13, 0.14), (z - 1.2, 0, 0.15, GUN_Y, 0.17, 0.19), (z - 0.5, 0, 0.16, GUN_Y, 0.18, 0.16),
               (z + 0.1, 0, 0.12, GUN_Y - 0.04, 0.13, 0.11), (z + 0.62, 0, 0.07, GUN_Y - 0.10, 0.08, 0.07)], 0.72, (0.34, 0.8, 1.3, 1.7))
    g.merge(rb.solid([z - 1.70, z - 1.2, z - 0.5, z + 0.1, z + 0.62], 12, mat=GUN))
    for s in (1, -1):
        g.merge(rb.patch(*sorted((s * 0.35, s * 1.55)), [(0, z - 1.62), (1, z - 1.45)], [(0, z + 0.30), (1, z + 0.05)], th=0.035,
                         lift=0.012, mat=BLACK, nu=3, nv=6, rim=0.018))
    # grip + rubber bands, trigger-hand guard rail under the receiver
    g.merge(box((0.12, 0.44, 0.17), (0.03, 0.04, z - 0.47), GUN, ch=0.03, axes='Y'))
    g.merge(feather((0, 0.20, z - 0.62), (0, -0.02, z - 1.62), (0, 1, 0), 0.10, 0.07, th=0.05, bow=0.06, rake=0.0, n=5, ridge=0.0, mat=GREY))
    # offset top magazine: a slim curved box canted outboard over the receiver
    mag = Geo()
    mag.merge(K.shell([(-0.42, -0.085, 0.085, -0.17, 0.0, 0.03), (0.0, -0.10, 0.10, -0.20, 0.0, 0.03), (0.46, -0.08, 0.08, -0.16, 0.02, 0.03)],
                      'Z', bevel=0.010, mat=GREY))
    for dz in (-0.28, -0.12, 0.04, 0.2):
        mag.merge(box((0.215, 0.03, 0.05), (0, -0.192, dz), GUN, bevel=0.0))
    mag.merge(box((0.12, 0.05, 0.10), (0, -0.09, 0.50), RED, bevel=0.006))
    g.merge(mag.rotate((0, 0, 30)).move(0.12, GUN_Y - 0.15, z - 0.86))
    g.merge(box((0.12, 0.16, 0.26), (0.08, GUN_Y - 0.12, z - 1.02), GUN, rot=(0, 0, 30)))
    # shrouded barrel: bore, long slotted shroud shell (4 cooling windows per side), lower rail
    g.merge(cyl(0.052, 2.10, (0, GUN_Y, z - 2.70), segs=20, mat=GUN))
    sh = K.shell([(z - 3.24, -0.085, 0.085, GUN_Y - 0.115, GUN_Y + 0.085, 0.035), (z - 2.4, -0.10, 0.10, GUN_Y - 0.135, GUN_Y + 0.10, 0.04),
                  (z - 1.62, -0.115, 0.115, GUN_Y - 0.15, GUN_Y + 0.12, 0.045)], 'Z', bevel=0.010, mat=BLACK)
    for k in range(5):
        sh.boolean(P.box((0.5, 0.085, 0.17), bevel=0.0, segs=1, mat=CRIM).rotate((18, 0, 0)).move(0, GUN_Y - 0.01, z - 1.86 - 0.29 * k))
    g.merge(sh)
    g.merge(feather((0, GUN_Y - 0.13, z - 1.5), (0, GUN_Y - 0.10, z - 3.42), (0, -1, 0), 0.09, 0.05, th=0.05, bow=0.03, rake=0.0, n=4,
                    ridge=0.0, mat=GREY))
    # muzzle: ported sleeve with one long under-tine
    g.merge(P.banded_cylinder([(0.06, 0.07, STEEL), (0.10, 0.085, GUN), (0.03, 0.066, STEEL), (0.10, 0.085, GUN), (0.03, 0.066, STEEL),
                               (0.12, 0.082, GUN)], segs=20, step=0.0, mat=GUN).move(0, GUN_Y, z - 3.86))
    g.merge(cyl(0.045, 0.02, (0, GUN_Y, z - 3.862), segs=16, mat='bore'))
    g.merge(feather((0, GUN_Y + 0.12, z - 3.0), (0, GUN_Y + 0.10, z - 4.02), (0, 1, 0), 0.10, 0.03, th=0.05, rake=0.0, n=4, ridge=0.0, mat=BLACK))
    # sensor block, low and outboard
    g.merge(box((0.10, 0.12, 0.30), (-0.14, GUN_Y - 0.14, z - 1.30), GUN, ch=0.02, axes='Z'))
    g.merge(cyl(0.035, 0.02, (-0.14, GUN_Y - 0.14, z - 1.455), segs=14, mat='glass'))
    # recoil link to the forearm
    g.merge(K.ram((0, GUN_Y - 0.10, z + 0.55), (0, -0.33, z + 1.15), r=0.045, frac=0.5, segs=14, up=(1, 0, 0), eyes=True))
    g.merge(box((0.16, 0.10, 0.18), (0, -0.33, z + 1.15), GUN))
    return g


def build_blade_local():
    """PB-9 'SHRIKE' pulse-blade emitter: a cold slab emitter held between a long upper and a short lower guide rail."""
    g = Geo()
    z, x = -L_FARM, BLADE_X
    # carriage on the forearm's outer face
    for dz in (0.55, 1.25):
        g.merge(box((0.24, 0.22, 0.16), (x - 0.18, 0, z + dz), CRIM, ch=0.03, axes='X'))
    em = Body([(z - 0.95, x, 0.055, 0, 0.10, 0.10), (z - 0.4, x, 0.085, 0, 0.14, 0.14), (z + 0.5, x, 0.12, 0, 0.17, 0.17), (z + 1.45, x, 0.075, 0, 0.12, 0.12)], 0.7)
    g.merge(em.solid([z - 0.95, z - 0.4, z + 0.5, z + 1.45], 10, mat=GUN, bevel=0.01))
    for k in range(7):
        g.merge(box((0.27, 0.36 - 0.012 * k, 0.03), (x, 0, z + 0.90 - k * 0.13), STEEL if k % 2 else GUN, bevel=0.0))
    g.merge(box((0.05, 0.13, 0.64), (x, 0, z - 0.98), 'blade_lens', bevel=0.0, ch=0.02, axes='Z'))
    # guide rails: curved blades above and below the emitter, unequal
    g.merge(feather((x + 0.02, -0.235, z + 1.62), (x, -0.13, z - 1.95), (0.25, -1, 0), 0.20, 0.09, th=0.085, bow=0.08, bulge=0.07, rake=0.10,
                    n=9, ridge=0.0))
    g.merge(feather((x + 0.02, 0.235, z + 1.10), (x, 0.13, z - 1.22), (0.25, 1, 0), 0.18, 0.08, th=0.075, bow=0.06, bulge=0.06, rake=0.10,
                    n=7, ridge=0.0, mat=GREY, flip=True))
    # outboard side plate + rail ties
    g.merge(em.patch(0.45, 1.55, z + 0.05, z + 1.05, th=0.045, lift=0.10, nu=3, nv=4))
    for zz in (z + 1.12, z - 0.10, z - 0.62):
        for y, h in ((-0.17, 0.12), (0.17, 0.12)):
            g.merge(box((0.07, h, 0.09), (x, y * (1.0 if zz > z - 0.3 else 0.8), zz), STEEL, bevel=0.0))
    g.merge(hose([(x - 0.05, 0.12, z + 1.42), (x - 0.10, 0.20, z + 1.62), (0.22, 0.20, z + 1.50)], 0.028, CRIM))
    return g


# ============================================================================ back weapons
LANCES = [(4.0, 0.42, 3.35, 0.125), (20.0, 0.42, 2.60, 0.115), (36.0, 0.42, 1.80, 0.105)]   # fan angle, root, length, half width
LEAN = 21.0
HINGE = LANCE_MOUNT + V((0.0, 0.0, 0.05))


def lance_frame(k):
    th = math.radians(LANCES[k][0])
    return Matrix.Translation(HINGE + V((0, 0.045 * k, 0))) @ Matrix.Rotation(-math.radians(LEAN), 4, 'X') @ Matrix.Rotation(th, 4, 'Y')


def build_lances():
    """ML-3 'VESPER' launch lances: a folded wing of three unequal blades on one hinge; the missiles sit in cells
    along the leading (front) edges."""
    g = Geo()
    ax = Matrix.Rotation(-math.radians(LEAN), 3, 'X') @ V((0, 1, 0))
    # hinge: a stepped drum on the fan axis, bolted cap, sector plate with stop pins
    g.merge(K.drum(HINGE, ax, 0.30, 0.52, mat=GUN, rim=STEEL, accent=CRIM, segs=30, bolts=8))
    for k, (ang, r0, L, hw) in enumerate(LANCES):
        l = Geo()
        z1 = r0 + L
        B = Body([(r0 - 0.10, 0, hw * 0.7, 0.0, 0.13, 0.13), (r0 + 0.35, 0, hw, 0.0, 0.25, 0.26), (r0 + L * 0.60, 0, hw, 0.0, 0.25, 0.28),
                  (z1 - 0.55, 0, hw * 0.85, 0.02, 0.21, 0.24), (z1, 0, 0.03, 0.12, 0.06, 0.10)], 0.62, (0.28, 0.62, 1.38, 1.72))
        l.merge(strut((0, 0, 0.10), (0, 0, r0 + 0.4), 0.15, 0.20, CRIM))
        l.merge(B.solid([r0 - 0.1, r0 + 0.35, r0 + L * 0.55, z1 - 0.45, z1 - 0.02], 12, off=-0.035, mat=GUN))
        # two side shells leave the leading edge open; a grey spine blade closes the rear
        for s in (1, -1):
            l.merge(B.patch(*sorted((s * 0.42, s * 1.62)), [(0, r0 + 0.02), (1, r0 + 0.14)] if s > 0 else [(0, r0 + 0.14), (1, r0 + 0.02)],
                            [(0, z1 + 0.10), (1, z1 - 0.28)] if s > 0 else [(0, z1 - 0.28), (1, z1 + 0.10)], th=0.045, lift=0.0,
                            mat=BLACK, nu=3, nv=8, rim=0.024))
        l.merge(B.patch(1.72, 2.28, r0 + 0.3, z1 - 0.5, th=0.05, lift=0.02, mat=GREY, nu=2, nv=6))
        n = 4 if k < 2 else 3
        pitch = (L - 0.85) / n
        for i in range(n):
            zc = r0 + 0.42 + pitch * (i + 0.5)
            y = B.S(0, zc, 0).y
            # cell: a proud grey frame, a black well, a split hatch with one crimson safety tick
            l.merge(box((hw * 1.25, 0.10, pitch * 0.86), (0, y + 0.03, zc), GREY, ch=0.025, axes='Y', bevel=0.0))
            l.merge(box((hw * 0.92, 0.04, pitch * 0.70), (0, y - 0.005, zc), 'bore', bevel=0.0))
            l.merge(box((hw * 0.70, 0.03, pitch * 0.27), (0, y - 0.022, zc + pitch * 0.17), GUN, ch=0.012, axes='Y', bevel=0.0))
            l.merge(box((hw * 0.70, 0.03, pitch * 0.27), (0, y - 0.022, zc - pitch * 0.17), GUN, ch=0.012, axes='Y', bevel=0.0))
            l.merge(box((hw * 0.70, 0.012, 0.022), (0, y - 0.040, zc - pitch * 0.09), RED, bevel=0.0))
        # clamp collars tie the shells together
        for zz in (r0 + 0.30, r0 + L * 0.52):
            l.merge(box((hw * 2.35, 0.40, 0.07), (0, 0.09, zz), GUN, ch=0.05, axes='Z', bevel=0.0))
        g.merge(l.transform(lance_frame(k)))
    # spreader rams between the blades
    for k in range(2):
        a = lance_frame(k) @ V((0.05, 0.10, 0.78))
        b = lance_frame(k + 1) @ V((-0.05, 0.10, 0.92))
        g.merge(K.ram(a, b, r=0.04, frac=0.5, segs=12, up=(0, 1, 0)))
    g.merge(hose([HINGE + V((-0.12, 0.30, -0.12)), HINGE + V((-0.10, 0.50, 0.25)), lance_frame(0) @ V((-0.06, 0.24, 0.85))], 0.032, CRIM))
    return g


CANNON_ELEV = 6.0
CZ = 0.92                    # bore height over the trunnion
CANNON_TIP = -5.40


def cannon_m():
    return Matrix.Translation(CANNON_MOUNT) @ Matrix.Rotation(math.radians(CANNON_ELEV), 4, 'X')


def cannon_pt(p):
    return tuple(cannon_m() @ V(p))


def build_cannon():
    """HC-41 'LONGNIGHT' folding cannon: slim breech on the trunnion, a mid-barrel knuckle where it folds, and a
    long twin-railed fore-barrel."""
    l = Geo()
    l.merge(K.drum((0, 0, 0), (1, 0, 0), 0.19, 0.32, mat=GUN, rim=STEEL, segs=24))
    l.merge(strut((0, 0.0, 0.05), (0, -0.05, CZ - 0.1), 0.18, 0.30, GUN))
    # breech: a slim boat-tailed body (authored along Z then laid down: local +Z = rear)
    Bm = Matrix.Translation((0, 0, CZ)) @ Matrix.Rotation(math.radians(-90), 4, 'X')   # local z -> +Y, local -Y -> +Z (up)
    B = Body([(-1.50, 0, 0.13, 0, 0.14, 0.15), (-1.0, 0, 0.17, 0, 0.19, 0.20), (0.0, 0, 0.21, 0, 0.24, 0.27), (0.8, 0, 0.18, 0, 0.21, 0.20),
              (1.45, 0, 0.08, -0.03, 0.10, 0.09)], 0.72, (0.3, 0.75, 1.3, 1.72))
    b = Geo()
    b.merge(B.solid([-1.50, -1.0, 0.0, 0.8, 1.45], 12, mat=GUN))
    b.merge(B.patch(-0.62, 0.62, -1.42, [(0, 1.05), (0.5, 1.62), (1, 1.05)], th=0.05, lift=0.02, nu=5, nv=7))
    for s in (1, -1):
        b.merge(B.patch(*sorted((s * 0.80, s * 1.45)), [(0, -1.05), (1, -1.25)] if s > 0 else [(0, -1.25), (1, -1.05)], 0.55, th=0.045, lift=0.02,
                        mat=GREY, nu=2, nv=5))
        b.merge(hose([(s * 0.12, 0.20, 0.55), (s * 0.20, 0.28, 0.0), (s * 0.14, 0.18, -0.9)], 0.026, CRIM, False))
    l.merge(b.transform(Bm))
    # fold knuckle: transverse pin between cheeks + locking ram + link arm
    ky = -1.62
    for s in (1, -1):
        l.merge(cyl(0.20, 0.06, (s * 0.17, ky, CZ), (1, 0, 0), 20, GUN))
        l.merge(box((0.05, 0.42, 0.18), (s * 0.17, ky + 0.24, CZ), GUN))
        l.merge(box((0.05, 0.42, 0.15), (s * 0.115, ky - 0.24, CZ), CRIM))
    l.merge(cyl(0.085, 0.46, (0, ky, CZ), (1, 0, 0), 16, STEEL))
    l.merge(cyl(0.16, 0.22, (0, ky, CZ), (1, 0, 0), 20, CRIM))
    l.merge(K.ram((0, ky + 0.70, CZ - 0.27), (0, ky - 0.62, CZ - 0.20), r=0.055, frac=0.55, segs=16, up=(1, 0, 0), eyes=True))
    # fore-barrel: bore tube, upper rail blade, shorter lower rail, three clamps
    l.merge(P.banded_cylinder([(0.55, 0.115, GUN), (0.04, 0.13, STEEL), (2.50, 0.085, GUN)], segs=24, step=0.0, mat=GUN)
            .align((0, -1, 0), loc=(0, ky - 0.12, CZ)))
    l.merge(feather((0, ky - 0.10, CZ + 0.15), (0, CANNON_TIP + 0.05, CZ + 0.12), (0, 0, 1), 0.20, 0.11, th=0.09, bow=0.05, rake=0.0, n=7, ridge=0.0))
    l.merge(feather((0, ky - 0.45, CZ - 0.14), (0, CANNON_TIP + 0.95, CZ - 0.11), (0, 0, -1), 0.16, 0.08, th=0.07, bow=0.05, rake=0.0, n=6,
                    ridge=0.0, mat=GREY))
    for y in (-2.45, -3.25, -4.05):
        l.merge(box((0.24, 0.10, 0.36), (0, y, CZ + 0.01), GUN, ch=0.05, axes='Y'))
    # muzzle: a raked fork brake
    mb = K.shell([(CANNON_TIP, -0.09, 0.09, CZ - 0.13, CZ + 0.15, 0.03), (CANNON_TIP + 0.30, -0.125, 0.125, CZ - 0.17, CZ + 0.18, 0.04),
                  (CANNON_TIP + 0.62, -0.10, 0.10, CZ - 0.13, CZ + 0.14, 0.03)], 'Y', bevel=0.010, mat=GUN)
    for k in range(2):
        mb.boolean(P.box((0.6, 0.10, 0.16), bevel=0.0, segs=1, mat=CRIM).rotate((-22, 0, 0)).move(0, CANNON_TIP + 0.20 + 0.20 * k, CZ))
    l.merge(mb)
    l.merge(cyl(0.062, 0.02, (0, CANNON_TIP - 0.002, CZ), (0, 1, 0), 18, 'bore'))
    return l.transform(cannon_m())


# ============================================================================ boosters
PB = Body([(6.72, 0, 0.36, 1.35, 0.30, 0.34), (7.10, 0, 0.62, 1.35, 0.50, 0.56), (7.75, 0, 0.74, 1.35, 0.55, 0.66), (8.35, 0, 0.62, 1.32, 0.50, 0.55),
           (8.80, 0, 0.30, 1.22, 0.34, 0.34)], 0.70, (0.4, 0.9, 1.35, 1.76))


def build_backpack():
    g = Geo()
    g.merge(PB.solid([6.72, 7.10, 7.75, 8.35, 8.80], 16, off=-0.07, mat=GUN))
    # split shell: two unequal rear halves over a louvred spine, side cheeks
    g.merge(PB.patch(2.12, [(0, 2.62), (0.5, 2.95), (1, 2.70)], [(0, 7.46), (1, 7.34)], [(0, 8.72), (1, 8.40)], th=0.07, lift=0.02, nu=4, nv=6))
    g.merge(PB.patch([(0, 1.44), (0.5, 1.12), (1, 1.36)], 1.86, [(0, 7.42), (1, 7.60)], [(0, 8.24), (1, 8.56)], th=0.07, lift=0.02, nu=4, nv=6))
    for s in (1, -1):
        g.merge(PB.patch(*sorted((s * 0.55, s * 1.30)), 6.98, 7.28, th=0.05, lift=0.02, mat=GREY, nu=3, nv=2))
        g.merge(PB.patch(*sorted((s * 1.42, s * 1.90)), 6.80, 7.26, th=0.05, lift=0.0, mat=GREY, nu=2, nv=2))
    lv = louvres_lite(0.24, 1.0, 9, depth=0.02, angle=32)
    g.merge(lv.align((0, 1, 0), up=(0, 0, 1), loc=(-0.01, PB.S(2, 7.9).y - 0.03, 7.92)))
    g.merge(gill(PB, 2.40, 8.05, 0.26, 0.50, 0.09, 6), tile(PB, 1.62, 8.10, 0.24, 0.30, 0.09, GREY), tile(PB, 2.42, 7.62, 0.24, 0.14, 0.09))
    # dorsal vanes: two unequal stabilisers standing off the lower pack
    for s, L in ((1, 1.55), (-1, 1.20)):
        g.merge(feather((s * 0.30, 1.95, 7.36), (s * 0.62, 1.95 + L, 7.86), (s, 0, 0.55), 0.34, 0.16, th=0.055, bow=0.05, bulge=0.06, rake=0.45,
                        flip=s > 0, mat=GREY if s < 0 else BLACK))
    return g


def build_sidepod(s):
    """Side booster: a slim teardrop nacelle on the shoulder-blade line."""
    x, y, z = s * SIDEBOOST.x, SIDEBOOST.y, SIDEBOOST.z
    B = Body([(-0.62, 0, 0.06, 0.10, 0.10, 0.10), (-0.30, 0, 0.19, 0, 0.26, 0.26), (0.15, 0, 0.21, 0, 0.30, 0.30), (0.62, 0, 0.07, 0.04, 0.14, 0.14)], 0.85, (0.0, 0.7, 1.2))
    g = Geo()
    g.merge(B.solid([-0.62, -0.30, 0.15, 0.62], 12, off=-0.03, mat=GUN))
    g.merge(B.patch(0.30, 1.75, -0.50, 0.62, th=0.045, lift=0.0, nu=4, nv=5))
    g.merge(B.patch(-1.75, -0.30, -0.42, 0.42, th=0.045, lift=0.0, mat=GREY, nu=3, nv=3))
    g.merge(strut((-0.16, -0.05, 0.05), (-0.62, -0.10, 0.05), 0.22, 0.16, CRIM, side=(0, 0, 1)))
    if s < 0:
        g.mirror('X')
    return g.move(x, y, z)


# ============================================================================ legs (limb-local, L side)
TH = Body([(-L_THIGH, 0, 0.22, 0, 0.22, 0.22), (-1.55, 0, 0.27, -0.02, 0.30, 0.26), (-0.95, 0, 0.36, -0.04, 0.44, 0.34), (-0.42, 0, 0.40, -0.02, 0.48, 0.38),
           (0.10, 0, 0.28, 0.0, 0.32, 0.30)], 0.76, (0.0, 0.42, 0.95, 1.40))


def build_thigh_local():
    g = Geo()
    L = L_THIGH
    g.merge(K.drum((0, 0, 0), (1, 0, 0), 0.33, 0.60, mat=GUN, rim=CRIM, segs=28))
    # open crimson bone: twin spars + cross ties
    for sx in (-0.15, 0.15):
        g.merge(strut((sx, 0.04, -0.22), (sx * 1.05, 0.02, -(L - 0.12)), 0.13, 0.24, CRIM))
    for z in (-0.62, -1.12, -1.60):
        g.merge(box((0.34, 0.14, 0.09), (0, 0.04, z), GUN))
    # front shell: a long shard that dives toward the knee; grey inset tier
    g.merge(TH.patch([(0, -0.22), (0.35, -0.66), (1, -0.88)], [(0, 0.22), (0.35, 0.66), (1, 0.88)], [(0, -1.42), (0.5, -1.72), (1, -1.42)],
                     [(0, -0.16), (0.5, 0.02), (1, -0.16)], th=0.075, lift=0.03, nu=6, nv=7))
    g.merge(TH.patch([(0, -0.05), (1, -0.42)], [(0, 0.05), (1, 0.42)], [(0, -1.02), (1, -1.02)], [(0, -0.40), (0.5, -0.30), (1, -0.40)], th=0.05, lift=0.105,
                     mat=GREY, nu=4, nv=3))
    # outer shell sweeping back past the hamstring; short inner plate
    g.merge(TH.patch([(0, 1.30), (0.5, 0.98), (1, 1.02)], [(0, 1.42), (0.5, 1.82), (1, 1.72)], [(0, -1.36), (1, -1.30)], [(0, -0.22), (1, -0.36)], th=0.06,
                     lift=0.05, nu=4, nv=6))
    g.merge(TH.patch(-1.62, -1.05, -1.16, -0.46, th=0.05, lift=0.03, mat=GREY, nu=3, nv=3))
    g.merge(tile(TH, 1.30, -0.62, 0.26, 0.30, 0.11, GREY), gill(TH, 0.66, -0.66, 0.16, 0.40, 0.105, 5), tile(TH, -0.62, -0.72, 0.18, 0.34, 0.105),
            )
    # hamstring rams + hoses in the open rear bay
    g.merge(K.ram((0.0, 0.36, -0.24), (0.0, 0.26, -(L - 0.10)), r=0.085, frac=0.5, segs=20, eyes=True, up=(1, 0, 0), sleeve_mat=GUN))
    for k, x in enumerate((-0.17, 0.17)):
        g.merge(hose([(x, 0.22, -0.30), (x * 1.3, 0.36, -0.85), (x, 0.26, -1.55)], 0.026, CRIM if k else 'rubber'))
    g.merge(K.drum((0, 0, -L), (1, 0, 0), 0.24, 0.40, mat=GUN, rim=STEEL, segs=24, hub=False))
    return g


SB = Body([(-L_SHIN, 0, 0.15, 0.02, 0.17, 0.17), (-1.55, 0, 0.19, 0.02, 0.24, 0.24), (-0.95, 0, 0.27, 0.02, 0.33, 0.40), (-0.45, 0, 0.32, 0.0, 0.40, 0.42),
           (0.0, 0, 0.31, -0.02, 0.42, 0.30), (0.48, 0, 0.17, -0.12, 0.42, 0.2)], 0.80, (0.0, 0.40, 0.82, 1.36))


def build_shin_local():
    g = Geo()
    L = L_SHIN
    # knee cheeks and crimson bone (two spars that converge on the hock)
    for sg in (1, -1):
        g.merge(K.cheek((sg * 0.255, 0.0, 0.0), sg, 0.25, 0.07, strap_to=(0.02, -0.52), strap_w=0.28, bolts=5, lite=True))
        g.merge(strut((sg * 0.17, 0.02, -0.34), (sg * 0.11, 0.0, -(L - 0.10)), 0.11, 0.20, CRIM))
    for z in (-0.62, -1.10, -1.62):
        g.merge(box((0.28, 0.12, 0.08), (0, 0.02, z), GUN))
    # split knee fairing: two unequal blades that rise over the knee, a crimson seam between them
    KB = SB
    z_top = 0.56
    g.merge(KB.patch(-0.05, 0.05, -1.52, z_top - 0.10, th=0.03, lift=0.02, mat=RED, nu=2, nv=7, edge=RED, rim=0.01))
    g.merge(KB.patch([(0, 0.055), (1, 0.05)], [(0, 0.10), (0.35, 0.52), (0.72, 0.78), (1, 0.14)], [(0, -1.62), (1, -1.50)], [(0, z_top + 0.06), (1, z_top - 0.10)],
                     th=0.075, lift=0.05, nu=3, nv=9))
    g.merge(KB.patch([(0, -0.10), (0.35, -0.52), (0.72, -0.78), (1, -0.14)], [(0, -0.055), (1, -0.05)], [(0, -1.30), (1, -1.40)], [(0, z_top - 0.24), (1, z_top - 0.12)],
                     th=0.075, lift=0.05, nu=3, nv=9))
    # grey side blades standing off the bone
    for sg, zb in ((1, -1.42), (-1, -1.20)):
        g.merge(KB.patch(*sorted((sg * 0.74, sg * 1.30)), [(0, zb), (1, zb + 0.12)] if sg > 0 else [(0, zb + 0.12), (1, zb)], -0.36, th=0.05, lift=0.03, mat=GREY, nu=3, nv=5))
    g.merge(gill(KB, 0.42, -0.72, 0.13, 0.46, 0.125, 6), tile(KB, -0.42, -0.62, 0.15, 0.26, 0.125), tile(KB, 0.40, 0.02, 0.15, 0.20, 0.125, GREY),
            tile(KB, 1.0, -0.62, 0.16, 0.22, 0.08), tile(KB, -1.0, -0.62, 0.16, 0.22, 0.08))
    # calf shell: a high, short cap; below it the calf ram is fully exposed
    g.merge(KB.patch([(0, 1.80), (0.4, 1.42), (1, 1.52)], [(0, 2.20), (0.4, 2.58), (1, 2.48)], [(0, -0.98), (0.5, -1.16), (1, -0.98)], [(0, -0.30), (0.5, -0.14), (1, -0.30)], th=0.065,
                     lift=0.03, nu=5, nv=5))
    g.merge(K.ram((0, 0.34, -0.62), (0, 0.27, -(L - 0.03)), r=0.082, rod=0.044, frac=0.46, segs=20, eyes=True, up=(1, 0, 0), sleeve_mat=GUN))
    g.merge(box((0.24, 0.16, 0.14), (0, 0.27, -0.66), GUN))
    for sx in (-0.13, 0.13):
        g.merge(hose([(sx, 0.16, -0.30), (sx * 1.5, 0.26, -0.9), (sx, 0.18, -1.55), (sx * 0.9, 0.12, -1.92)], 0.022, CRIM if sx > 0 else 'rubber', False))
    # hock cheeks
    for sg in (1, -1):
        g.merge(K.cheek((sg * 0.20, 0.0, -L), sg, 0.19, 0.06, strap_to=(0.0, -(L - 0.42)), strap_w=0.20, bolts=3, lite=True))
    return g


def build_foot():
    """Metatarsus + heel blade (L side, world coordinates)."""
    g = Geo()
    A = ANKLE
    g.merge(K.drum(A, (1, 0, 0), 0.21, 0.32, mat=GUN, rim=STEEL, hub=False, segs=24))
    ball = V((TOE.x, TOE.y + 0.04, TOE.z + 0.02))
    F = seg_frame(A, ball)
    L = (ball - A).length
    B = Body([(-L, 0, 0.23, 0.0, 0.15, 0.17), (-0.95, 0, 0.21, 0.0, 0.20, 0.20), (-0.40, 0, 0.20, 0.0, 0.25, 0.24), (0.06, 0, 0.15, 0.0, 0.24, 0.22)], 0.8, (0.26, 0.76, 1.3, 1.7))
    f = Geo()
    f.merge(B.solid([-L, -0.95, -0.40, -0.05], 12, off=-0.05, mat=CRIM))
    f.merge(B.patch([(0, -0.72), (0.6, -0.72), (1, -0.30)], [(0, 0.72), (0.6, 0.72), (1, 0.30)], [(0, -L + 0.04), (1, -L + 0.04)], [(0, 0.06), (0.5, 0.26), (1, 0.06)], th=0.06,
                    lift=0.03, nu=5, nv=6))
    f.merge(B.patch(-0.05, 0.05, -L + 0.22, -0.10, th=0.012, lift=0.088, mat=RED, edge=RED, nu=1, nv=4, rim=0.006))
    for s in (1, -1):
        f.merge(B.patch(*sorted((s * 0.92, s * 1.45)), -L + 0.16, -0.32, th=0.045, lift=0.02, mat=GREY, nu=2, nv=4))
        f.merge(K.ram((s * 0.20, 0.10, -0.24), (s * 0.19, 0.15, -L + 0.14), r=0.045, frac=0.5, segs=14, up=(1, 0, 0)))
    g.merge(f.transform(F))
    # heel blade: root on the hock, a long curved spur down to the ground behind the foot
    g.merge(feather((A.x, A.y + 0.16, A.z + 0.10), (A.x, A.y + 0.62, 0.02), (0, 1, 0.25), 0.26, 0.10, th=0.13, bow=0.16, bulge=0.05, rake=0.0, n=8, ridge=0.0))
    g.merge(strut((A.x, A.y + 0.02, A.z - 0.34), (A.x, A.y + 0.46, 0.66), 0.12, 0.12, CRIM))
    g.merge(K.ram((A.x, A.y - 0.24, 0.70), (A.x, A.y + 0.44, 0.44), r=0.05, frac=0.5, segs=14, up=(1, 0, 0), eyes=True))
    # ball: hinge drum + short sole pad
    g.merge(cyl(0.13, 0.56, (TOE.x, TOE.y, TOE.z), (1, 0, 0), 20, GUN, 0.01))
    g.merge(K.shell([(TOE.y - 0.06, TOE.x - 0.23, TOE.x + 0.23, 0.02, 0.24, 0.03), (TOE.y + 0.42, TOE.x - 0.17, TOE.x + 0.17, 0.02, 0.22, 0.03)], 'Y', bevel=0.01, mat=GUN))
    return g


def build_toe():
    """Two-part toe (own pivot): a long outer and a shorter inner talon, split by a gap."""
    g = Geo()
    T = TOE
    for x, L, yaw, w in ((0.155, 0.98, 6.0, 0.27), (-0.155, 0.80, -7.0, 0.23)):
        t = Geo()
        t.merge(K.shell([(0.04, -w / 2, w / 2, 0.0, 0.34, (0.02, 0.02, 0.08, 0.08)), (-0.38, -w * 0.47, w * 0.47, 0.0, 0.27, (0.02, 0.02, 0.07, 0.07)),
                         (-L, -0.035, 0.035, 0.0, 0.05, 0.01)], 'Y', bevel=0.012, mat=GUN))
        t.merge(feather((0, 0.10, 0.375), (0, -L * 0.93, 0.075), (0, -0.2, 1), w * 1.02, 0.07, th=0.075, bow=0.05, rake=0.0, n=5, ridge=0.0))
        t.merge(cyl(0.10, w * 0.9, (0, 0, 0.29), (1, 0, 0), 16, STEEL))
        g.merge(t.rotate((0, 0, yaw)).move(T.x + x, T.y, 0.015))
    return g


# ============================================================================ assembly
CALF_NOZZLE = (V((0.0, 0.62, -0.92)), V((0.0, 0.75, -0.8)))


def build(a):
    a.pivot('pelvis', PELVIS)
    a.pivot('torso', TORSO, parent='pelvis')
    a.pivot('head', HEAD, parent='torso')
    a.pivot('eye', EYE, parent='head', iw_eye_color='#FF1E2C', iw_eye_strength=15.0)
    fa = seg_frame(ELBOW, WRIST)
    for S, m in (('L', lambda p: V(p)), ('R', mx)):
        a.pivot('thigh_' + S, m(HIP), parent='pelvis')
        a.pivot('shin_' + S, m(KNEE), parent='thigh_' + S)
        a.pivot('foot_' + S, m(ANKLE), parent='shin_' + S)
        a.pivot('toe_' + S, m(TOE), parent='foot_' + S)
        a.pivot('arm_' + S, m(SHOULDER), parent='torso', iw_ready=round(math.radians(FA_PITCH), 3))
        a.pivot('forearm_' + S, m(ELBOW), parent='arm_' + S)
        a.pivot('hand_' + S, m(WRIST), parent='forearm_' + S)
        a.pivot('booster_' + S, m(SIDEBOOST), parent='torso')
    a.pivot('shoulder_L', LANCE_MOUNT, parent='torso')
    a.pivot('shoulder_R', CANNON_MOUNT, parent='torso')
    a.pivot('weapon_R', mx(fa @ V((0, 0, -L_FARM - 0.4))), parent='hand_R')
    a.pivot('weapon_L', fa @ V((BLADE_X, 0, -L_FARM)), parent='hand_L')
    a.pivot('booster_back', BOOSTER, parent='torso')
    a.muzzle('muzzle_R', mx(fa @ RIFLE_MUZZLE), fire=tuple(mx(_fd)), parent='weapon_R')
    a.muzzle('muzzle_L', fa @ BLADE_MUZZLE, fire=tuple(_fd), parent='weapon_L')
    a.muzzle('muzzle_LB', lance_frame(1) @ V((0, -0.38, 1.70)), fire=(0, -1, 0), parent='shoulder_L')
    a.muzzle('muzzle_RB', cannon_pt((0, CANNON_TIP - 0.06, CZ)), fire=tuple(cannon_m().to_3x3() @ V((0, -1, 0))), parent='shoulder_R')
    tris = {}
    a.mirror_pairs = [(f'{n}_L_geo', f'{n}_R_geo') for n in ('thigh', 'shin', 'foot', 'toe')]

    def put(name, g, parent, sharp=32.0):
        g.cull_inside()
        K.drop_hidden(g)
        ob = a.part(name, g, parent=parent, sharp_angle=sharp)
        tris[name] = iw.tri_count([ob])
        return ob

    with iw.timed('model'):
        put('pelvis_geo', build_pelvis(), 'pelvis')
        put('torso_geo', build_torso(), 'torso')
        put('head_geo', build_head(), 'head')
        put('eye_geo', build_eye(), 'eye', sharp=60.0)
        put('booster_back_geo', build_backpack(), 'booster_back')
        put('shoulder_L_geo', build_lances(), 'shoulder_L')
        put('shoulder_R_geo', build_cannon(), 'shoulder_R')
        put('weapon_R_geo', build_rifle_local().transform(fa).mirror('X'), 'weapon_R')
        put('weapon_L_geo', build_blade_local().transform(fa), 'weapon_L')
        legs = {'thigh': build_thigh_local().transform(seg_frame(HIP, KNEE)), 'shin': build_shin_local().transform(seg_frame(KNEE, ANKLE)),
                'foot': build_foot(), 'toe': build_toe()}
        for s, S in ((1, 'L'), (-1, 'R')):
            put(f'booster_{S}_geo', build_sidepod(s), f'booster_{S}')
            for n, proto in legs.items():
                q = proto.copy()
                if s < 0:
                    q.mirror('X')
                put(f'{n}_{S}_geo', q, f'{n}_{S}')
            put(f'arm_{S}_geo', build_arm(S), f'arm_{S}')
            f, h = build_forearm_local(s > 0).transform(fa), build_hand_local(s < 0).transform(fa)
            if s < 0:
                f.mirror('X')
                h.mirror('X')
            put(f'forearm_{S}_geo', f, f'forearm_{S}')
            put(f'hand_{S}_geo', h, f'hand_{S}')
            i = 0 if s > 0 else 1
            K.nozzle_part(a, f'nozzle_back_{i}', (s * 0.40, 2.02, 6.86), (s * 0.20, 1, -0.42), 'booster_back', 0.20, 0.35, 0.50, segs=30, ribs=1,
                          collar=2, bolts=0)
            K.nozzle_part(a, f'nozzle_back_{i + 2}', (s * 0.70, 1.86, 7.52), (s * 0.60, 1, -0.10), 'booster_back', 0.10, 0.17, 0.26, segs=24, ribs=0, bolts=0)
            K.nozzle_part(a, f'nozzle_{S}_0', (s * (SIDEBOOST.x + 0.22), 1.52, 7.34), (s, 0.45, -0.25), f'booster_{S}', 0.12, 0.21, 0.26, segs=24,
                          ribs=0, bolts=0)
            K.nozzle_part(a, f'nozzle_front_{S}', (s * 0.86, -0.92, 7.26), (0, -1, -0.45), 'torso', 0.075, 0.13, 0.20, segs=20, ribs=0, bolts=0, collar=False)
            M = seg_frame(HIP if False else (KNEE if s > 0 else mx(KNEE)), ANKLE if s > 0 else mx(ANKLE))
            K.nozzle_part(a, f'nozzle_leg_{S}', tuple(M @ CALF_NOZZLE[0]), tuple(M.to_3x3() @ CALF_NOZZLE[1]), f'shin_{S}', 0.075, 0.13, 0.20, segs=20,
                          ribs=0, bolts=0, collar=False)
    return tris


def add_decals(a):
    pass


# ============================================================================ look
COLORS = {
    BLACK: {'color': '#24272C', 'rough': 0.42, 'metal': 0.25},
    GREY: {'color': '#5C646D', 'rough': 0.5, 'metal': 0.2, 'grime': 0.8, 'dust': 0.4},
    CRIM: {'color': '#4C0F15', 'rough': 0.46, 'metal': 0.35},
    RED: {'color': '#B0141F', 'rough': 0.42},
    EDGE: dict(color='#7C858F', metal=0.55, rough=0.42, wear=0.0, grime=0.5, rust=0.0, dust=0.0, var=0.05, decals=False),
    GUN: {'color': '#3E4247'}, STEEL: {'color': '#777C82', 'rough': 0.4}, 'chrome': {'color': '#8A8F94', 'rough': 0.28},
    'bore': dict(color='#060607', metal=0.0, rough=0.9, wear=0.0, grime=0.0, rust=0.0, dust=0.0, var=0.0, decals=False),
    'glass': dict(color='#08090B', metal=0.0, rough=0.08, wear=0.0, grime=0.0, rust=0.0, dust=0.0, var=0.0, decals=False),
    'bell_heat': dict(color='#3A302A', metal=0.85, rough=0.38, wear=0.0, grime=0.5, rust=0.0, dust=0.0, var=0.06, pattern='heat', decals=False),
    'glow_rim': dict(color='#1A1410', metal=0.0, rough=0.4, wear=0.0, grime=0.0, rust=0.0, dust=0.0, var=0.0, emit='#7A2A10', emit_strength=6.0,
                     decals=False),
    'lens': dict(color='#120304', metal=0.0, rough=0.06, wear=0.0, grime=0.0, rust=0.0, dust=0.0, var=0.0, emit='#FF1E2C', emit_strength=5.0,
                 decals=False),
    'blade_lens': dict(color='#1A0506', metal=0.0, rough=0.1, wear=0.0, grime=0.0, rust=0.0, dust=0.0, var=0.0, emit='#FF4A3A', emit_strength=0.8,
                       decals=False),
    'core_glow': dict(color='#1A0705', metal=0.0, rough=0.4, wear=0.0, grime=0.0, rust=0.0, dust=0.0, var=0.0, emit='#FF3A14', emit_strength=0.7,
                      decals=False),
    'nozzle_inner': dict(color='#2A2420', metal=0.6, rough=0.8, wear=0.0, grime=0.4, rust=0.0, dust=0.0, var=0.06, pattern='heat', decals=False),
}
OBJ_WEIGHT = {'head_geo': 1.8, 'torso_geo': 1.35, 'arm_L_geo': 1.2, 'arm_R_geo': 1.2, 'shin_L_geo': 1.2, 'hand_L_geo': 0.7, 'hand_R_geo': 0.7}
SET_B = ('pelvis', 'thigh', 'shin', 'foot', 'toe', 'booster', 'nozzle')


def set_of(name):
    return 'B' if name.split('_')[0] in SET_B else 'A'


C0 = (0, 0.0, 5.9)
CLAY = {
    'front': dict(azimuth=0, elevation=4, lens=50, distance=33, target=C0),
    'hero': dict(azimuth=-36, elevation=3, lens=50, distance=33, target=C0),
    'side': dict(azimuth=-90, elevation=3, lens=50, distance=33, target=C0),
    'back': dict(azimuth=180, elevation=8, lens=50, distance=33, target=C0),
    'back34': dict(azimuth=140, elevation=16, lens=50, distance=33, target=C0),
    'hero2': dict(azimuth=38, elevation=0, lens=50, distance=33, target=C0),
    'head': dict(azimuth=-24, elevation=6, lens=70, distance=8.5, target=(0.0, -0.7, 9.0)),
    'chest': dict(azimuth=-28, elevation=6, lens=60, distance=12, target=(0.0, -0.6, 8.2)),
    'legs': dict(azimuth=-40, elevation=5, lens=50, distance=12, target=(0.0, -0.3, 2.9)),
    'legs_back': dict(azimuth=145, elevation=12, lens=50, distance=12, target=(0.0, 0.3, 2.9)),
    'rifle': dict(azimuth=-115, elevation=8, lens=55, distance=11, target=(-2.4, -2.4, 5.2)),
    'blade': dict(azimuth=70, elevation=8, lens=55, distance=11, target=(2.4, -1.8, 5.6)),
    'lances': dict(azimuth=30, elevation=4, lens=55, distance=12, target=(1.5, 1.2, 10.3)),
    'pack': dict(azimuth=160, elevation=14, lens=55, distance=12, target=(0.0, 1.2, 7.2)),
}
VIEWS = CLAY
POSE_VIEW = dict(azimuth=-52, elevation=8, lens=50, distance=33, target=C0)
POSES = {k: POSE_VIEW for k in ('crouch', 'walk', 'boost', 'aim_up', 'twist', 'lunge')}
WEATHER = iw.Weathering(edge_wear=1.2, grime=0.9, streaks=1.1, rust=0.15, dust=0.25, chip_threshold=0.62, flat_chips=0.04, macro=0.10, ground_dirt=0.0,
                        ao_in_albedo=0.0, rough_breakup=0.28, edge_lo=0.1, edge_hi=0.4, edge_polish=0.35, thin_suppress=0.4,
                        bare_dark=(0.20, 0.205, 0.215), bare_light=(0.32, 0.325, 0.34))
BAKE_KW = {'edge': 0.035}
TEX_SIZES = {'A': {'basecolor': 2048, 'orm': 1536, 'normal': 2048, 'emissive': 1024},
             'B': {'basecolor': 2048, 'orm': 1536, 'normal': 1536, 'emissive': 1024}}
TEX_QUALITY = {'basecolor': 87, 'orm': 76, 'normal': 82, 'emissive': 88, 'decals': 84}


def main():
    R.run(NAME, build, add_decals, set_of, scheme='player', colors=COLORS, seed=13, obj_weight=OBJ_WEIGHT, weathering=WEATHER, views=VIEWS,
          clay=CLAY, tex_sizes=TEX_SIZES, poses=POSES, bake_kw=BAKE_KW, tex_quality=TEX_QUALITY)


if __name__ == '__main__':
    main()
    sys.stdout.flush()
    sys.stderr.flush()
    os._exit(0)
