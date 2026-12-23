"""RIG-13 "NIGHTJAR" (夜鷹) - the slender high-speed protagonist rig. ORIGINAL IRONWAKE design.

A night bird folded into a machine: near-black lacquered shells whose edges catch the light, cool grey
secondary planes, and a deep crimson inner frame showing in every gap.
  * HEAD: a hooded cowl over a recessed face with ONE vertical crimson sensor slit;
  * CHEST: an offset split keel (four swept slabs on the left, three on the right) with a furnace louvre sunk in the split;
  * SHOULDERS: three overlapping swept feather blades each on a crimson quadrant yoke, larger on the left;
  * BACK L: a folded fan of three unequal launch lances on an exposed hinge; missiles leave through cells
    in the leading edges. BACK R: a long slim folding cannon with a mid-barrel knuckle;
  * ARMS: slim rifle with an offset top magazine and a shrouded barrel / pulse-blade emitter between two
    unequal guide rails;
  * LEGS: digitigrade sprinter legs (high hock): knee fairing split by a crimson seam, calf ram, heel blade,
    two-part toe; tail-feather stabiliser vanes on the hips and lower back;
  * BACK: wing coverts over the booster pack either side of a crimson spine, split cowls over the main bells.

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
KNEE = V((1.46, -0.92, 3.33))
ANKLE = V((1.84, 0.12, 1.50))        # a high hock: the foot below it is a 1.5 m metatarsus
TOE = V((2.40, -0.66, 0.30))         # the metatarsus slants outward: a wide stance even where the leg IK sets the ankle width
FOOT_YAW = 13.0
SHOULDER = V((1.90, 0.12, 8.16))
ELBOW = V((2.52, 0.12, 6.64))
FA_PITCH = 35.0                      # forearm droop (deg): the arm weapons point down and out at rest
FA_YAW = 9.0                         # outward yaw (deg)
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
HERO = 'edge_hero'                   # light trim: only on the few edges that draw the silhouette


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

    def patch(self, u0, u1, z0, z1, th=0.06, lift=0.0, mat=BLACK, nu=5, nv=5, rim=0.020, edge=EDGE, hide=True, cuts=()):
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
        g = pyd(verts, faces, mats)
        if len(g.bm.verts) == len(verts):          # body creases stay hard on the armour face
            g.bm.verts.ensure_lookup_table()
            for i in keys:
                for j in range(nv):
                    e = g.bm.edges.get((g.bm.verts[outer[j][i]], g.bm.verts[outer[j + 1][i]]))
                    if e and e.calc_face_angle(0.0) > math.radians(9):
                        e.smooth = False
        return seams(g, cuts) if cuts else g


def _du(B, u, z, w):
    """u half-width of a w metre wide tile at (u, z)."""
    return w * 0.5 / max(0.05, (B.S(u + 0.05, z) - B.S(u - 0.05, z)).length / 0.1)


def tile(B, u, z, w, h, lift, mat=BLACK, bolts=True, th=0.018, r=0.012):
    """Small bolted access panel on a body's armour (lift = armour face height)."""
    d = _du(B, u, z, w)
    mat = {BLACK: 'panel_black', GREY: 'panel_grey'}.get(mat, mat)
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
            mat=BLACK, edge=EDGE, under=GUN, root=0.0, cuts=()):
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
    g = ringloft(rings, mat, mats=mats)
    g.bm.verts.ensure_lookup_table()
    if len(g.bm.verts) == 8 * (n + 1):             # the long crease of the blade
        for i in range(n):
            e = g.bm.edges.get((g.bm.verts[8 * i + 2], g.bm.verts[8 * i + 10]))
            if e:
                e.smooth = False
    return seams(g, [(p0 + d * L * t, d + C * slant) for t, slant in cuts]) if cuts else g


def seams(g, cuts, gap=0.016, depth=0.014, mats=(BLACK, GREY)):
    """Panel lines: V-grooves cut across the painted faces by planes [(point, normal), ...]."""
    for co, no in cuts:
        g.bm.normal_update()
        ids = {g.mats.index(m) for m in mats if m in g.mats}
        g.groove_cut([f for f in g.bm.faces if f.material_index in ids and f.calc_area() > 1e-3], co, no, gap=gap, depth=depth)
    return g


def plate(grid, th=0.07, mat=BLACK, out=(0, -1, 0), rim=0.022, edge=EDGE, cuts=(), hide=False):
    """Armour slab from an explicit grid of 3D points (rows x cols): bevelled rim, real thickness, closed back."""
    G = [[V(q) for q in r] for r in grid]
    M, N = len(G), len(G[0])
    ref = V(out)

    def nrm(j, i):
        a = G[j][min(N - 1, i + 1)] - G[j][max(0, i - 1)]
        b = G[min(M - 1, j + 1)][i] - G[max(0, j - 1)][i]
        n = a.cross(b)
        n = n.normalized() if n.length > 1e-9 else ref.normalized()
        return n if n.dot(ref) >= 0 else -n
    nn = [[nrm(j, i) for i in range(N)] for j in range(M)]
    verts, faces, mats = [], [], []

    def add(q):
        verts.append(q)
        return len(verts) - 1

    def toward(a, b, d):
        v = b - a
        return a + v * min(0.35, d / max(1e-6, v.length))
    O = [[None] * N for _ in range(M)]
    for j in range(M):
        for i in range(N):
            q = G[j][i]
            if i in (0, N - 1):
                q = q + (toward(G[j][i], G[j][1 if i == 0 else N - 2], rim) - G[j][i])
            if j in (0, M - 1):
                q = q + (toward(G[j][i], G[1 if j == 0 else M - 2][i], rim) - G[j][i])
            O[j][i] = add(q)
    I = [[add(G[j][i] - nn[j][i] * th) for i in range(N)] for j in range(M)]
    ring = [(0, i) for i in range(N - 1)] + [(j, N - 1) for j in range(M - 1)] + [(M - 1, i) for i in range(N - 1, 0, -1)] + \
           [(j, 0) for j in range(M - 1, 0, -1)]
    B = {q: add(G[q[0]][q[1]] - nn[q[0]][q[1]] * rim) for q in ring}
    for j in range(M - 1):
        for i in range(N - 1):
            faces.append((O[j][i], O[j][i + 1], O[j + 1][i + 1], O[j + 1][i]))
            mats.append(mat)
            faces.append((I[j][i], I[j + 1][i], I[j + 1][i + 1], I[j][i + 1]))
            mats.append(K.HIDDEN if hide else GUN)
    for a, b in zip(ring, ring[1:] + ring[:1]):
        faces.append((B[a], B[b], O[b[0]][b[1]], O[a[0]][a[1]]))
        mats.append(edge or mat)
        faces.append((I[a[0]][a[1]], I[b[0]][b[1]], B[b], B[a]))
        mats.append(mat)
    g = pyd(verts, faces, mats)
    return seams(g, cuts) if cuts else g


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
                        bow=0.12, bulge=0.20, rake=0.5, flip=s < 0, n=7, cuts=((0.4, 0.6),)))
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
                        bulge=0.10, rake=0.4, flip=s < 0, mat=m, cuts=((0.45, 0.5),)))
    return g


# ============================================================================ torso
TB = Body([(6.78, 0, 0.38, 0.10, 0.30, 0.40), (7.10, 0, 0.44, 0.06, 0.42, 0.52), (7.60, 0, 0.70, 0.03, 0.64, 0.68),
           (8.12, 0, 1.10, 0.03, 0.80, 0.76), (8.52, 0, 1.12, 0.06, 0.66, 0.76), (8.92, 0, 0.80, 0.14, 0.42, 0.60)], 0.70,
          (0.17, 0.60, 1.10, 1.62))
HW_SLOT = 0.19


def slot_x(z):
    """Centre line of the chest split: offset to the rig's right and raked."""
    return -0.20 - 0.13 * (z - 7.1) / 1.4


def breast(side, zb, zt, xo, yb, yt, yo, mat=BLACK, th=0.075, flare=0.07, n=8, edge=EDGE, cuts=(), pw=1.7, lip=0.10):
    """One swept breast slab. side: +1 = rig left. zb / zt: lower / upper edge heights (inner, outer); xo: outer x
    (lower, upper); yb / yt: inner depth of the lower / upper edge; yo: outer depth. The inner edge follows the
    split and turns back into it, so the slab reads as a hard keel edge beside the furnace, never as a nose."""
    rows = []
    for v, fl in ((0.0, flare), (0.16, flare * 0.55), (0.62, 0.0), (1.0, -0.02)):
        row = []
        for i in range(n + 1):
            t = i / n
            t = t * (0.55 + 0.45 * t)                 # denser columns at the keel edge
            zi, zz = zb[0] + (zt[0] - zb[0]) * v, zb[1] + (zt[1] - zb[1]) * v
            z = zi + (zz - zi) * t ** 1.15
            xi = slot_x(zi) + side * HW_SLOT
            x = xi + (side * (xo[0] + (xo[1] - xo[0]) * v) - xi) * t
            y0 = yb + (yt - yb) * v
            y = y0 + (yo - y0) * t ** pw - fl
            if i == 0:
                y += lip
            row.append((x, y, z))
        rows.append(row)
    return plate(rows, th=th, mat=mat, out=(0, -1, 0.1), edge=edge, cuts=cuts, hide=th > 0.08)


def build_torso():
    g = Geo()
    # ---- waist: an exposed crimson spine, three collars, four rams, hoses
    g.merge(P.banded_cylinder([(0.10, 0.30, GUN), (0.12, 0.25, CRIM), (0.05, 0.30, GUN), (0.12, 0.25, CRIM),
                               (0.05, 0.30, GUN), (0.16, 0.26, CRIM)], segs=24, step=0.0, mat=GUN).move(0, TORSO.y, 6.20))
    for sx in (1, -1):
        g.merge(K.ram((sx * 0.33, -0.12, 6.22), (sx * 0.36, -0.20, 6.92), r=0.06, frac=0.5, segs=16, up=(1, 0, 0)))
        g.merge(K.ram((sx * 0.30, 0.42, 6.22), (sx * 0.38, 0.44, 6.95), r=0.055, frac=0.5, segs=14, up=(1, 0, 0)))
        g.merge(hose([(sx * 0.12, -0.16, 6.22), (sx * 0.20, -0.32, 6.5), (sx * 0.14, -0.26, 6.92)], 0.034, CRIM))
        g.merge(hose([(sx * 0.36, 0.14, 6.2), (sx * 0.48, 0.16, 6.55), (sx * 0.40, 0.14, 7.0)], 0.04))
    g.merge(cyl(0.40, 0.10, (0, TORSO.y, 6.19), segs=24, mat=GUN))
    # ---- inner rib cage (crimson frame) + dark upper deck
    g.merge(TB.solid([6.80, 7.10, 7.60, 8.12, 8.52], 18, off=-0.03, mat=CRIM), TB.solid([8.50, 8.92], 18, off=-0.02, mat=GUN))
    # ---- furnace core: a raked louvre bank sunk 0.3 m behind the keel edges, between thick frame lips
    z0, z1 = 6.98, 8.52
    n = 9

    def core_y(z):
        return -0.46 - 0.36 * max(0.0, min(1.0, (z - 6.98) / 0.95)) ** 0.8 + 0.10 * max(0.0, (z - 8.1) / 0.42)
    rows = [(slot_x(z), core_y(z), z) for z in (z0 + (z1 - z0) * i / n for i in range(n + 1))]
    for i in range(n):
        a, b = V(rows[i]), V(rows[i + 1])
        c = (a + b) * 0.5
        w = 0.34
        tilt = math.degrees(math.atan2(b.y - a.y, b.z - a.z))
        g.merge(box((w, 0.16, 0.030), (c.x, c.y - 0.045, c.z), GUN, rot=(-32, 0, 0), bevel=0.004))
        g.merge(box((w - 0.02, 0.02, (b - a).length * 0.62), (c.x, c.y + 0.040, c.z), 'core_glow', rot=(-tilt, 0, 0), bevel=0.0))
    for s, d in ((1, 0.30), (-1, 0.20)):
        zs = [z0 + (z1 + 0.06 - z0) * i / 6 for i in range(7)]
        g.merge(plate([[(slot_x(z) + s * 0.185, core_y(z) + 0.30, z) for z in zs], [(slot_x(z) + s * 0.195, core_y(z) - d, z) for z in zs]],
                      th=0.06, mat=GUN, out=(-s, 0, 0), rim=0.014, edge=EDGE, hide=True))
    # ---- LEFT: four swept slabs, each tucked under the one above; the keel edge leads on this side only
    g.merge(breast(1, (7.02, 7.30), (7.46, 7.62), (0.50, 0.66), -0.74, -0.86, -0.26, GREY),
            breast(1, (7.30, 7.62), (7.80, 7.98), (0.78, 0.96), -0.98, -1.02, -0.30),
            breast(1, (7.60, 7.96), (8.16, 8.30), (1.04, 1.20), -1.19, -1.12, -0.32, GREY),
            breast(1, (7.96, 8.30), (8.74, 8.78), (1.32, 1.16), -1.36, -0.80, -0.30, edge=HERO, th=0.09,
                   cuts=[((0.42, 0, 8.4), (1, 0, 0.30)), ((0, 0, 8.46), (-0.10, 0, 1))]))
    # ---- RIGHT: three longer slabs on a different rake, one step shallower
    g.merge(breast(-1, (7.06, 7.44), (7.60, 7.84), (0.56, 0.86), -0.70, -0.88, -0.26),
            breast(-1, (7.44, 7.86), (8.06, 8.24), (0.98, 1.16), -0.99, -1.02, -0.30, GREY),
            breast(-1, (7.84, 8.28), (8.80, 8.72), (1.30, 1.10), -1.17, -0.74, -0.30, th=0.09,
                   cuts=[((-0.86, 0, 8.4), (1, 0, -0.35)), ((-0.6, 0, 8.36), (0.26, 0, 1))]))
    # brow blade over the left pectoral: the layer that carries the collar
    g.merge(feather((0.12, -1.02, 8.66), (1.34, -0.06, 8.86), (0.1, -0.75, 0.62), 0.30, 0.16, th=0.07, bow=0.04, bulge=0.06, rake=0.3, n=6, mat=GREY, flip=True))
    # mechanics that show in the gaps between slabs and ribs
    for s in (1, -1):
        for z, x0, x1, y in ((7.36, 0.44, 0.76, -0.40), (7.74, 0.62, 1.04, -0.44), (8.08, 0.80, 1.20, -0.44)):
            g.merge(K.ram((s * x0, y - 0.10, z - 0.10), (s * x1, y + 0.26, z + 0.10), r=0.045, frac=0.5, segs=12, up=(0, 0, 1)))
        g.merge(hose([(s * 0.46, -0.44, 7.12), (s * 0.72, -0.34, 7.42), (s * 1.02, -0.20, 7.70), (s * 1.30, -0.16, 7.86)], 0.036, CRIM))
        # flanks: two raked feathers over the ribs, open toward the front
        g.merge(TB.patch(*sorted((s * 1.02, s * 1.62)), [(0, 7.06), (1, 7.40)] if s > 0 else [(0, 7.40), (1, 7.06)], 7.86, th=0.06, lift=0.04, mat=GREY, nu=4, nv=4))
        g.merge(TB.patch(*sorted((s * 0.98, s * 1.95)), [(0, 7.66), (1, 7.90)] if s > 0 else [(0, 7.90), (1, 7.66)], 8.84, th=0.07, lift=0.12, nu=5, nv=5))
        # shoulder socket: stacked rings on a crimson stub, roofed by a root plate the feathers overlap
        g.merge(K.drum((s * 1.40, SHOULDER.y, SHOULDER.z), (1, 0, 0), 0.36, 0.50, mat=GUN, rim=CRIM, hub=False, segs=28))
        g.merge(P.bolt_circle((s * 1.655, SHOULDER.y, SHOULDER.z), (s, 0, 0), 0.25, 8, r=0.018))
        g.merge(plate([[(s * x, y, 8.62 + 0.16 * (1 - (abs(y - 0.12) / 0.62) ** 2) + dz) for y in (-0.50, -0.30, -0.05, 0.20, 0.45, 0.72)]
                       for x, dz in ((0.98, 0.12), (1.30, 0.08), (1.66 if s > 0 else 1.58, -0.04))], th=0.07, out=(0, 0, 1), mat=GREY if s < 0 else BLACK))
        g.merge(plate([[(s * x, y + (x - 1.02) ** 2 * 0.7, z + (x - 1.02) * k) for x in (1.02, 1.18, 1.36, 1.54)] for y, z, k in ((-0.36, 7.66, 0.75), (-0.52, 7.98, 0.45), (-0.52, 8.40, 0.10), (-0.36, 8.66, 0.0))],
                      th=0.06, out=(0, -1, 0), mat=BLACK, cuts=[((s * 1.3, 0, 8.1), (0.25 * s, 0, 1))]))
        g.merge(plate([[(s * x, y, z + (x - 1.02) * 0.3) for x in (0.98, 1.22, 1.50)] for y, z in ((0.60, 7.72), (0.70, 8.02), (0.70, 8.42), (0.58, 8.62))],
                      th=0.06, out=(0, 1, 0), mat=BLACK, hide=True))
        g.merge(hose([(s * 0.80, -0.26, 7.62), (s * 1.18, -0.40, 7.58), (s * 1.44, -0.12, 7.90)], 0.032))
        # brake vernier housings under the chest corners
        g.merge(box((0.28, 0.56, 0.24), (s * 0.74, -0.38, 7.30), GUN, ch=0.06, axes='Y'))
    g.merge(TB.patch(0.10, 0.62, 8.72, 8.92, th=0.06, lift=0.04, mat=GREY, nu=3, nv=1), TB.patch(-0.66, -0.16, 8.76, 8.92, th=0.05, lift=0.03, mat=GREY, nu=3, nv=1))
    # ---- collar: raised shards that frame the hood (the left one stands taller)
    g.merge(feather((0.62, -0.98, 8.60), (0.76, 0.42, 9.58), (1, 0, 0.1), 0.56, 0.30, th=0.10, bow=0.06, bulge=0.12, rake=0.35))
    g.merge(feather((-0.62, -0.92, 8.60), (-0.74, 0.30, 9.22), (-1, 0, 0.1), 0.50, 0.24, th=0.10, bow=0.05, bulge=0.10,
                    rake=0.35, flip=True))
    g.merge(cyl(0.30, 0.22, (0, -0.24, 8.86), segs=20, mat=GUN), cyl(0.24, 0.40, (0, -0.24, 8.88), segs=20, mat=CRIM))
    g.merge(box((1.2, 0.55, 0.16), (0, 0.42, 8.93), GUN, ch=0.05, axes='X'))
    # ---- spine block + side cowls: chest and booster pack are one volume in profile
    g.merge(K.shell([(6.90, -0.34, 0.34, 0.30, 1.20, 0.08), (7.30, -0.52, 0.52, 0.30, 1.30, 0.10), (8.30, -0.62, 0.62, 0.40, 1.30, 0.12),
                     (8.86, -0.50, 0.50, 0.40, 1.10, 0.12)], 'Z', bevel=0.012, mat=GUN))
    for s in (1, -1):
        # rear covert: a tall folded-wing shell from the shoulder line down round the pack, over a shorter grey one
        ys = (0.34, 0.66, 1.00, 1.34, 1.66)
        g.merge(plate([[(s * (xa + (xb - xa) * i / 4), y, z0_ + r * i / 4) for i, y in enumerate(ys)]
                       for z0_, r, xa, xb in ((7.36, 0.24, 0.88, 0.80), (7.70, 0.14, 1.00, 0.86), (8.20, 0.04, 1.10, 0.84), (8.78, -0.10, 0.92, 0.62))],
                      th=0.06, out=(s, 0, 0), mat=BLACK, hide=True, cuts=[((0, 0.98, 8), (0, 1, 0.35))]))
        g.merge(plate([[(s * (xa + (xb - xa) * i / 4), y, z0_ + r * i / 4) for i, y in enumerate(ys)]
                       for z0_, r, xa, xb in ((6.86, 0.30, 0.48, 0.50), (7.14, 0.22, 0.62, 0.62), (7.60, 0.10, 0.84, 0.74))],
                      th=0.05, out=(s, 0, 0), mat=GREY, hide=True))
    # ---- back-weapon roots
    bx, by, bz = LANCE_MOUNT
    g.merge(strut((0.60, 0.66, 8.62), (bx, by - 0.20, bz), 0.44, 0.30, GUN))
    g.merge(strut((0.52, 0.80, 8.05), (bx - 0.02, by - 0.14, bz - 0.16), 0.26, 0.18, CRIM))
    cx, cy, cz = CANNON_MOUNT
    g.merge(strut((cx + 0.30, 0.62, 8.58), (cx, cy, cz), 0.32, 0.26, GUN))
    g.merge(K.ram((cx + 0.40, 0.92, 8.32), (cx, cy + 0.02, cz - 0.12), r=0.07, frac=0.55, segs=16, up=(1, 0, 0)))
    for dx in (-0.21, 0.21):
        g.merge(cyl(0.19, 0.07, (cx + dx, cy, cz), (1, 0, 0), 18, GUN))
    return g


# ============================================================================ head: the hood
ARCH = [(-0.80, 0.0), (-0.95, 0.14), (-1.0, 0.30), (-0.985, 0.45), (-0.92, 0.60), (-0.80, 0.735), (-0.60, 0.86), (-0.32, 0.955), (0.0, 1.0)]
ARCH = ARCH + [(-x, h) for x, h in reversed(ARCH[:-1])]


def hood_ring(y, top, bot, hw, lean, th, back=0.0):
    """One pointed-arch section of the cowl: outer arch then inner arch. lean = how far the crown leads, back = how far
    the lower edge is swept to the rear."""
    H = top - bot

    def yy(h):
        return y - lean * h + back * max(0.0, 1.0 - h / 0.55) ** 1.5
    pts = [V((x * hw, yy(h), bot + H * h)) for x, h in ARCH]
    inn = [V((x * (hw - th), yy(h) + 0.01, bot + 0.02 + (H - th * 1.3) * h)) for x, h in reversed(ARCH)]
    return pts + inn


def build_head():
    g = Geo()
    # crown leads the jaw: the brow hangs forward over the face, the lower edge is swept back like a drawn hood
    key = [(-1.00, 9.545, 8.86, 0.315, 0.36, 0.040, 0.20), (-0.93, 9.61, 8.83, 0.385, 0.35, 0.055, 0.20), (-0.72, 9.69, 8.79, 0.44, 0.26, 0.07, 0.15),
           (-0.46, 9.735, 8.78, 0.465, 0.15, 0.07, 0.08), (-0.20, 9.735, 8.80, 0.45, 0.06, 0.07, 0.03), (0.06, 9.70, 8.87, 0.40, 0.0, 0.07, 0.0),
           (0.32, 9.645, 8.99, 0.315, -0.07, 0.06, 0.0), (0.58, 9.58, 9.15, 0.20, -0.12, 0.05, 0.0), (0.84, 9.52, 9.33, 0.07, -0.16, 0.02, 0.0)]
    rings = [hood_ring(*k) for k in key]
    m = len(ARCH)
    mats = [BLACK] * (m - 1) + [GUN] * (m + 1)
    hood = ringloft(rings, BLACK, mats=mats)
    # light brim: the front lip of the hood is the rim-catching line of the face
    for f in hood.bm.faces:
        c = f.calc_center_median()
        if c.y < -0.80 and f.normal.y < -0.45:
            f.material_index = hood.mi(HERO)
    g.merge(seams(hood, [((0, 0.20, 9), (0, 1, 0.2)), ((0, 0, 9.16), (0, 0.10, 1))], 0.012, 0.010))
    # second, unequal cowl plates over the rear of the hood: the left one runs lower and further forward
    def cowl(s, y0, h0, h1, off, mat):
        rows = []
        arch = [(x, h) for x, h in ARCH if (x * s > -0.01) and h0 <= h <= 1.0]
        for k, t in enumerate((0.0, 0.25, 0.5, 0.75, 1.0)):
            y = y0 + (0.72 - y0) * t
            ks = [q for q in key]
            for a, b in zip(ks, ks[1:]):
                if a[0] <= y <= b[0]:
                    break
            f = (y - a[0]) / (b[0] - a[0])
            q = [p + (r - p) * f for p, r in zip(a, b)]
            rk = 0.22 * (1 - t)                      # raked front edge
            row = []
            for x, h in arch:
                hh = max(h, h0 + (h1 - h0) * t)
                row.append((x * (q[3] + off), q[0] - q[4] * hh + rk * (1 - h) * 1.2, q[2] + (q[1] - q[2]) * hh + off * h * 0.8))
            rows.append(row)
        return plate(rows, th=0.035, mat=mat, out=(s, 0, 0.6), rim=0.014)
    g.merge(cowl(1, -0.62, 0.14, 0.40, 0.050, BLACK), cowl(-1, -0.40, 0.30, 0.55, 0.045, GREY))
    # low ridge where the two plates meet, swept past the nape (no antenna)
    g.merge(feather((0, -0.86, 9.70), (0, 1.12, 9.62), (0, 0, 1), 0.12, 0.06, th=0.06, bow=0.10, rake=0.0, n=8, ridge=0.0, mat=GREY))
    # inner skull + recessed face wedge
    sk = Body([(8.74, 0, 0.17, -0.42, 0.26, 0.3), (8.95, 0, 0.28, -0.46, 0.44, 0.42), (9.3, 0, 0.30, -0.46, 0.50, 0.44),
               (9.6, 0, 0.18, -0.5, 0.34, 0.36)], 0.85)
    g.merge(sk.solid([8.74, 8.95, 9.12, 9.3, 9.45, 9.6], 18, mat=GUN))
    # face mask: raked plates beside the slit, a second pair of cheek blades, the sensor deep between them
    for s in (1, -1):
        g.merge(sk.patch(*sorted((s * 0.13, s * 0.80)), [(0, 8.84), (1, 8.84)], 9.50, th=0.05, lift=0.015, mat=BLACK, nu=4,
                         nv=5, rim=0.014))
        g.merge(sk.patch(*sorted((s * 0.34, s * 0.95)), [(0, 8.80), (1, 8.96)] if s > 0 else [(0, 8.96), (1, 8.80)],
                         [(0, 9.22), (1, 9.06)] if s > 0 else [(0, 9.00), (1, 9.14)], th=0.035, lift=0.07, mat=GREY, nu=3, nv=2, rim=0.012))
        g.merge(sk.patch(*sorted((s * 0.36, s * 0.80)), 9.30, 9.42, th=0.012, lift=0.066, mat='glass', nu=2, nv=1, rim=0.004, edge=GUN))
    g.merge(sk.patch(-0.13, 0.13, 8.86, 9.52, th=0.012, lift=0.006, mat='glass', nu=2, nv=4, rim=0.004, edge='glass'))
    # nape: stacked neck guards that close the back of the cowl
    for k, (y, z, w) in enumerate(((0.02, 8.93, 0.52), (0.13, 9.05, 0.46), (0.25, 9.18, 0.38), (0.38, 9.30, 0.26))):
        g.merge(box((w, 0.30, 0.10), (0, y - 0.06, z), GREY if k % 2 else GUN, rot=(28, 0, 0), ch=0.03, axes='Y'))
    # chin tine + neck hoses
    g.merge(feather((0, -0.66, 8.80), (0, -1.02, 8.98), (0, -0.4, -1), 0.26, 0.10, th=0.05, rake=0.0, n=3, ridge=0.0, mat=GREY))
    for s in (1, -1):
        g.merge(hose([(s * 0.16, -0.22, 8.74), (s * 0.26, -0.12, 8.86), (s * 0.20, -0.02, 9.02)], 0.03, CRIM, False))
        # temple pivots of the hood in a crimson notch
        g.merge(box((0.035, 0.24, 0.032), (s * 0.440, -0.68, 9.05), RED, rot=(24, 0, 0), bevel=0.003))
        g.merge(cyl(0.085, 0.07, (s * 0.460, -0.44, 9.08), (1, 0, 0), 18, GUN))
        g.merge(cyl(0.045, 0.10, (s * 0.462, -0.44, 9.08), (1, 0, 0), 12, STEEL))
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
    big = side == 'L'
    # three overlapping shards, (root, tip, out, w0, w1, bulge, material), top one longest; the roots reach in over the chest edge
    if big:
        F = [((1.36, -1.02, 8.94), (3.56, 1.72, 9.16), (0.45, -0.25, 1.0), 0.62, 0.18, 0.52, BLACK),
             ((1.76, -0.98, 8.64), (3.62, 1.36, 8.42), (0.9, -0.35, 0.62), 0.58, 0.16, 0.46, BLACK),
             ((2.02, -0.90, 8.32), (3.36, 0.98, 7.62), (1.0, -0.40, 0.22), 0.48, 0.13, 0.38, GREY)]
    else:
        F = [((1.38, -0.90, 8.88), (3.16, 1.36, 8.86), (0.50, -0.25, 1.0), 0.56, 0.16, 0.42, BLACK),
             ((1.76, -0.84, 8.56), (3.16, 1.04, 8.14), (0.95, -0.35, 0.55), 0.50, 0.14, 0.38, BLACK),
             ((1.96, -0.74, 8.24), (2.92, 0.70, 7.52), (1.0, -0.40, 0.18), 0.42, 0.11, 0.30, GREY)]
    build_arm.F = dict(getattr(build_arm, 'F', {}), **{side: F})
    seat = []
    for k, (a, b, n, w0, w1, bl, m) in enumerate(F):
        g.merge(feather(a, b, n, w0, w1, th=0.17 - 0.015 * k, bow=0.20, sweep=-0.10, bulge=bl, rake=0.45, n=9, mat=m, root=-0.3,
                        cuts=((0.30, 0.5), (0.62, 0.8)), under='panel_black', edge=HERO if k == 0 else EDGE))
        # inner rib: a crimson spar let into the underside
        d, N_ = (V(b) - V(a)).normalized(), V(n).normalized()
        L_ = (V(b) - V(a)).length
        rb = [V(a) + d * (L_ * t) + N_ * (0.20 * 4 * t * (1 - t) - 0.075) for t in (0.08, 0.22, 0.36, 0.48)]
        for p_, q_ in zip(rb, rb[1:]):
            g.merge(strut(p_, q_, 0.10, 0.09, CRIM, side=d.cross(N_), ch=0.0))
        seat.append(V(a) + d * (L_ * 0.36) + N_ * 0.06)
    # shoulder yoke: a solid crimson quadrant that carries all three blades on one common pivot
    piv = V((S.x + 0.06, S.y, S.z + 0.10))
    ring = []
    pts = [piv + V((-0.20, 0.0, 0.42))] + [q - (q - piv).normalized() * 0.06 for q in seat] + [piv + V((0.36, 0.0, -0.34))]
    for q in pts:
        r = (q - piv).normalized()
        w = V((0, 0.21, 0))
        ring.append([q - r * 0.17 - w, q + r * 0.02 - w * 0.8, q + r * 0.02 + w * 0.8, q - r * 0.17 + w])
    g.merge(ringloft(ring, CRIM, bevel=0.012))
    for q in seat:
        r = (q - piv).normalized()
        g.merge(strut(piv, q - r * 0.08, 0.30, 0.13, GUN, side=(0, 1, 0)))
        g.merge(cyl(0.085, 0.50, q - r * 0.15, (0, 1, 0), 14, GUN))
    g.merge(cyl(0.17, 0.56, piv, (0, 1, 0), 20, GUN, 0.01), cyl(0.09, 0.64, piv, (0, 1, 0), 14, STEEL))
    # upper arm: a crimson bone, rams front and back, two slim shells
    F_ = seg_frame(SHOULDER, ELBOW)
    L = L_UARM
    fr = Geo()
    B = Body([(-L, 0, 0.20, 0, 0.21, 0.21), (-1.0, 0, 0.27, 0, 0.30, 0.28), (-0.50, 0, 0.30, 0, 0.33, 0.31), (-0.2, 0, 0.24, 0, 0.26, 0.26)], 0.76, (0.3, 0.75, 1.25, 1.7))
    fr.merge(box((0.24, 0.26, L - 0.42), (0, 0, -L / 2 - 0.02), CRIM, ch=0.05, axes='Z'))
    # one wrapped main shell (front + outer) that dives to a point over the elbow, and a rear plate
    fr.merge(B.patch([(0, -0.10), (1, -0.55)], [(0, 1.00), (1, 1.42)], [(0, -1.12), (0.45, -1.40), (1, -1.16)], [(0, -0.34), (0.6, -0.22), (1, -0.30)], th=0.065, lift=0.03, nu=6, nv=5,
                     cuts=[((0, 0, -0.62), (0, 0.4, 1))]))
    fr.merge(B.patch([(0, 1.30), (1, 1.52)], [(0, 2.30), (1, 2.62)], [(0, -1.20), (1, -0.92)], [(0, -0.34), (1, -0.30)], th=0.055, lift=0.0, mat=BLACK, nu=4, nv=4))
    for yy, r in ((-0.22, 0.062), (0.22, 0.075)):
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
                     0.40, th=0.055, lift=0.02, nu=6, nv=7, cuts=[((0, 0, -0.26), (0, 0.2, 1)), ((0, 0, -1.18), (0, -0.2, 1))]))
    g.merge(FB.patch([(0, 0.98), (1, 1.12)], [(0, 1.74), (1, 1.84)], [(0, -1.50), (1, -1.24)], -0.32, th=0.05, lift=0.02, mat=BLACK, nu=2, nv=4))
    g.merge(FB.patch([(0, -1.74), (1, -1.84)], [(0, -0.98), (1, -1.12)], [(0, -1.24), (1, -1.50)], -0.32, th=0.05, lift=0.02, mat=BLACK, nu=2, nv=4))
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
BLADE_MUZZLE = V((BLADE_X, 0.0, -(L_FARM + 1.95)))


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
    g.merge(feather((0, 0.20, z - 0.62), (0, -0.13, z - 1.62), (0, 1, 0), 0.10, 0.07, th=0.05, bow=0.06, rake=0.0, n=5, ridge=0.0, mat=GREY))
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
    g.merge(box((0.05, 0.13, 1.00), (x, 0.0, z - 1.30), GUN, ch=0.02, axes='Z', bevel=0.0))
    g.merge(box((0.058, 0.045, 1.02), (x, 0.03, z - 1.42), 'blade_lens', bevel=0.0, ch=0.0))
    # guide rails: the upper one is a long sickle primary that reaches the knee line, the lower one half its length
    g.merge(feather((x + 0.02, -0.25, z + 1.66), (x, 0.02, z - 3.62), (0.22, -1, 0), 0.24, 0.10, th=0.13, bow=0.22, bulge=0.12, rake=0.16,
                    n=14, ridge=0.0, cuts=((0.22, 0.4), (0.46, 0.4), (0.70, 0.4)), edge=HERO))
    g.merge(feather((x + 0.02, 0.24, z + 1.10), (x, 0.14, z - 1.66), (0.25, 1, 0), 0.20, 0.08, th=0.085, bow=0.09, bulge=0.08, rake=0.14,
                    n=8, ridge=0.0, mat=GREY, flip=True))
    # crimson spar under the sickle's back
    for za_, zb_ in ((z + 0.9, z - 0.2), (z - 0.2, z - 1.3), (z - 1.3, z - 2.4)):
        def yr(q):
            t = (z + 1.66 - q) / 5.28
            return -0.25 + 0.27 * t - 0.22 * 4 * t * (1 - t) + 0.07
        g.merge(strut((x, yr(za_), za_), (x, yr(zb_), zb_), 0.07, 0.08, CRIM, ch=0.0))
    # outboard side plate + rail ties
    g.merge(em.patch(0.45, 1.55, z + 0.05, z + 1.05, th=0.045, lift=0.10, nu=3, nv=4))
    for zz in (z + 1.12, z - 0.10, z - 0.72):
        for y, h in ((-0.25, 0.26), (0.17, 0.12)):
            g.merge(box((0.07, h, 0.09), (x, y * (1.0 if zz > z - 0.3 else 0.8), zz), STEEL, bevel=0.0))
    g.merge(hose([(x - 0.05, 0.12, z + 1.42), (x - 0.10, 0.20, z + 1.62), (0.22, 0.20, z + 1.50)], 0.028, CRIM))
    return g


# ============================================================================ back weapons
LANCES = [(3.0, 0.50, 3.30, 0.170), (22.0, 0.50, 2.50, 0.155), (42.0, 0.50, 1.70, 0.140)]   # fan angle, root, length, half width
LEAN = 21.0
HINGE = LANCE_MOUNT + V((0.0, 0.0, 0.05))


def lance_frame(k):
    th = math.radians(LANCES[k][0])
    return Matrix.Translation(HINGE + V((0, 0.10 * k, 0))) @ Matrix.Rotation(-math.radians(LEAN), 4, 'X') @ Matrix.Rotation(th, 4, 'Y')


def build_lances():
    """ML-3 'VESPER' launch lances: a folded wing of three unequal blades on one hinge; the missiles sit in cells
    along the leading (front) edges."""
    g = Geo()
    ax = Matrix.Rotation(-math.radians(LEAN), 3, 'X') @ V((0, 1, 0))
    # hinge: a stepped drum on the fan axis, bolted cap, sector plate with stop pins
    g.merge(K.drum(HINGE + ax * 0.06, ax, 0.34, 0.66, mat=GUN, rim=CRIM, accent=CRIM, segs=30, bolts=8))
    # crimson yoke: a sector arch over the drum that all three spars pass through
    Y = Matrix.Translation(HINGE) @ Matrix.Rotation(-math.radians(LEAN), 4, 'X')
    for y0 in (-0.24, 0.40):
        ring = []
        for d in (-14, 2, 18, 34, 50, 60):
            q = math.radians(d)
            u = V((math.sin(q), 0, math.cos(q)))
            ring.append([Y @ (u * r + V((0, y0 + e, 0))) for r, e in ((0.26, -0.04), (0.56, -0.04), (0.56, 0.04), (0.26, 0.04))])
        g.merge(ringloft(ring, CRIM, bevel=0.008))
    for k, (ang, r0, L, hw) in enumerate(LANCES):
        l = Geo()
        z1 = r0 + L
        B = Body([(r0 - 0.10, 0, hw * 0.55, 0.0, 0.14, 0.15), (r0 + 0.45, 0, hw, 0.0, 0.32, 0.34), (r0 + L * 0.60, 0, hw, 0.0, 0.33, 0.38),
                  (z1 - 0.60, 0, hw * 0.80, 0.03, 0.26, 0.33), (z1, 0, 0.03, 0.18, 0.06, 0.12)], 0.62, (0.28, 0.62, 1.38, 1.72))
        l.merge(strut((0, 0, 0.10), (0, 0, r0 + 0.4), 0.15, 0.20, CRIM))
        l.merge(B.solid([r0 - 0.1, r0 + 0.35, r0 + L * 0.55, z1 - 0.45, z1 - 0.02], 12, off=-0.035, mat=GUN))
        # two side shells leave the leading edge open; a grey spine blade closes the rear
        for s in (1, -1):
            l.merge(B.patch(*sorted((s * 0.42, s * 1.62)), [(0, r0 + 0.02), (1, r0 + 0.14)] if s > 0 else [(0, r0 + 0.14), (1, r0 + 0.02)],
                            [(0, z1 + 0.10), (1, z1 - 0.28)] if s > 0 else [(0, z1 - 0.28), (1, z1 + 0.10)], th=0.045, lift=0.0,
                            mat=BLACK, nu=3, nv=8, rim=0.024, edge=HERO if k == 0 else EDGE))
            # second tier: a raked covert over the root half of the outer face
            l.merge(B.patch(*sorted((s * 0.70, s * 1.52)), [(0, r0 + 0.10), (1, r0 + 0.10)], [(0, r0 + L * 0.40), (1, r0 + L * 0.62)] if s > 0 else [(0, r0 + L * 0.62), (1, r0 + L * 0.40)],
                            th=0.035, lift=0.045, mat=GREY if k == 1 else BLACK, nu=2, nv=5, rim=0.016))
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
            l.merge(box((hw * 2.62, 0.46, 0.07), (0, 0.12, zz), GUN, ch=0.06, axes='Z', bevel=0.0))
        g.merge(l.transform(lance_frame(k)))
    # spreader rams between the blades
    for k in range(2):
        a = lance_frame(k) @ V((0.05, 0.10, 0.78))
        b = lance_frame(k + 1) @ V((-0.05, 0.10, 0.92))
        g.merge(K.ram(a, b, r=0.04, frac=0.5, segs=12, up=(0, 1, 0)))
    g.merge(hose([HINGE + V((-0.12, 0.30, -0.12)), HINGE + V((-0.10, 0.50, 0.25)), lance_frame(0) @ V((-0.06, 0.24, 0.85))], 0.032, CRIM))
    return g


CANNON_ELEV = -2.0
CZ = 0.92                    # bore height over the trunnion
CANNON_TIP = -5.40


def cannon_m():
    return Matrix.Translation(CANNON_MOUNT) @ Matrix.Rotation(-math.radians(CANNON_ELEV), 4, 'X')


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
    b.merge(B.patch(-0.62, 0.62, -1.42, [(0, 1.05), (0.5, 1.62), (1, 1.05)], th=0.05, lift=0.02, nu=5, nv=7, cuts=[((0, 0, 0.62), (0, 0, 1)), ((0, 0, -0.72), (0, 0, 1))]))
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
    l.merge(feather((0, ky - 0.10, CZ + 0.15), (0, CANNON_TIP + 0.05, CZ + 0.12), (0, 0, 1), 0.20, 0.11, th=0.09, bow=0.05, rake=0.0, n=7, ridge=0.0, cuts=((0.33, 0), (0.68, 0))))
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
PB = Body([(6.72, 0, 0.40, 1.30, 0.30, 0.36), (7.10, 0, 0.66, 1.30, 0.50, 0.58), (7.75, 0, 0.80, 1.30, 0.55, 0.66), (8.35, 0, 0.72, 1.28, 0.50, 0.55),
           (8.90, 0, 0.40, 1.14, 0.34, 0.34)], 0.70, (0.4, 0.9, 1.35, 1.76))


def build_backpack():
    """Booster pack: layered wing coverts fall away from a crimson spine; the main bells sit under split cowls."""
    g = Geo()
    g.merge(PB.solid([6.72, 7.10, 7.75, 8.35, 8.90], 16, off=-0.07, mat=GUN))
    # coverts: (side, outer u, z at the spine (lower, upper), drop toward the flank, lift, material); unequal left / right
    for s, uo, zb, zt, dr, lift, m in ((1, 0.98, 7.18, 7.62, 0.16, 0.01, GREY), (1, 0.94, 7.42, 8.06, 0.20, 0.09, BLACK), (1, 0.84, 7.84, 8.80, 0.22, 0.17, BLACK),
                                       (-1, 0.98, 7.18, 7.74, 0.16, 0.01, BLACK), (-1, 0.90, 7.56, 8.70, 0.26, 0.10, GREY)):
        # rig left (+X) is u < 2, rig right is u > 2; the lower edge falls outward and ends in a point
        a, b = (2 - uo, 2 - 0.10) if s > 0 else (2 + 0.10, 2 + uo)
        lo = [(0, zb - dr), (0.35, zb - dr * 0.9), (1, zb + 0.10)] if s > 0 else [(0, zb + 0.10), (0.65, zb - dr * 0.9), (1, zb - dr)]
        up = [(0, zt - 0.20), (1, zt)] if s > 0 else [(0, zt), (1, zt - 0.20)]
        g.merge(PB.patch(a, b, lo, up, th=0.07, lift=lift, mat=m, nu=5, nv=5, edge=HERO if lift > 0.12 else EDGE,
                         cuts=[((0, 0, (zb + zt) / 2), (s * 0.35, 0, 1))] if lift > 0.05 else ()))
    # spine: a raised crimson keel between the coverts, ribbed, with a dark housing either side
    zs = [7.30, 7.62, 7.96, 8.30, 8.62, 8.88]
    yb = [PB.S(2, z).y for z in zs]
    g.merge(ringloft([[V((x * w, y + d, z)) for x, d in ((-0.13, 0.0), (-0.10, 0.20), (0.10, 0.20), (0.13, 0.0))] for z, y, w in zip(zs, yb, (0.6, 0.9, 1, 1, 0.95, 0.7))], GUN))
    g.merge(ringloft([[V((x * w, y + d, z)) for x, d in ((-0.062, 0.18), (-0.030, 0.265), (0.030, 0.265), (0.062, 0.18))] for z, y, w in zip(zs, yb, (0.5, 1, 1.1, 1.1, 1, 0.4))], RED))
    for z, y in zip((7.50, 7.79, 8.13, 8.46), [PB.S(2, q).y for q in (7.50, 7.79, 8.13, 8.46)]):
        g.merge(box((0.25, 0.12, 0.07), (0, y + 0.215, z), GUN, ch=0.03, axes='Z', bevel=0.0))
    g.merge(tile(PB, 1.50, 8.20, 0.24, 0.26, 0.245, GREY), gill(PB, 2.52, 8.02, 0.24, 0.42, 0.175, 5))
    for s, L in ((1, 1.0), (-1, 1.0)):
        g.merge(PB.patch(*sorted((s * 0.55, s * 1.30)), 6.98, 7.28, th=0.05, lift=0.02, mat=GREY, nu=3, nv=2))
        # split cowl over each main bell: a top shard and an outer shard, the bell mouth shows between them
        k = 1.0 if s > 0 else 0.9
        g.merge(feather((s * 0.34, 1.56, 7.40), (s * 0.52, 2.86 * (0.96 + 0.04 * k), 7.04), (s * 0.12, 0.15, 1), 0.54, 0.26, th=0.09, bow=0.06, bulge=0.10, rake=0.35,
                        n=6, flip=s < 0, cuts=((0.45, 0.4),)))
        g.merge(feather((s * 0.72, 1.44, 7.10), (s * 0.90, 2.70 * (0.96 + 0.04 * k), 6.66), (s, 0.0, 0.62), 0.50, 0.22, th=0.10, bow=0.07, bulge=0.10, rake=0.40,
                        n=6, flip=s < 0, mat=GREY))
        g.merge(strut((s * 0.42, 1.60, 7.00), (s * 0.44, 1.76, 6.94), 0.42, 0.36, GUN))
        g.merge(strut((s * 0.50, 1.80, 6.98), (s * 0.80, 1.86, 6.98), 0.26, 0.14, GUN, side=(0, 1, 0)))
    # dorsal vanes: two unequal stabilisers standing off the lower pack
    for s, L in ((1, 1.35), (-1, 1.05)):
        g.merge(feather((s * 0.42, 1.86, 7.52), (s * 0.80, 1.95 + L, 7.98), (s, 0, 0.55), 0.36, 0.16, th=0.07, bow=0.05, bulge=0.08, rake=0.45,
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
TH = Body([(-L_THIGH, 0, 0.25, 0, 0.27, 0.25), (-1.62, 0, 0.36, -0.02, 0.42, 0.36), (-1.05, 0, 0.45, -0.04, 0.55, 0.46), (-0.45, 0, 0.49, -0.02, 0.58, 0.48),
           (0.10, 0, 0.34, 0.0, 0.38, 0.35)], 0.76, (0.0, 0.42, 0.95, 1.40))


def build_thigh_local():
    """Tapered closed thigh: a front shard that dives to the knee disc, a swept outer shell, a rear hamstring shell; the
    crimson bone and rams show on the inner side and in the knee gap."""
    g = Geo()
    L = L_THIGH
    g.merge(K.drum((0, 0, 0), (1, 0, 0), 0.33, 0.60, mat=GUN, rim=CRIM, segs=28))
    for sx in (-0.15, 0.15):
        g.merge(strut((sx, 0.04, -0.22), (sx * 1.05, 0.02, -(L - 0.12)), 0.15, 0.28, CRIM))
    for z in (-0.62, -1.12, -1.60):
        g.merge(box((0.36, 0.20, 0.10), (0, 0.04, z), GUN))
    # front shell + grey inset tier
    g.merge(seams(TH.patch([(0, -0.34), (0.40, -0.74), (1, -0.90)], [(0, 0.34), (0.40, 0.74), (1, 0.90)], [(0, -1.58), (0.5, -1.94), (1, -1.58)],
                           [(0, -0.16), (0.5, 0.04), (1, -0.16)], th=0.08, lift=0.03, nu=8, nv=8), [((0, 0, -1.22), (0, 0, 1))]))
    g.merge(TH.patch([(0, -0.05), (1, -0.46)], [(0, 0.05), (1, 0.46)], [(0, -1.10), (1, -1.10)], [(0, -0.36), (0.5, -0.24), (1, -0.36)], th=0.055, lift=0.115,
                     mat=GREY, nu=4, nv=3))
    # outer shell: one large dark sweep from the hip to just above the knee
    g.merge(TH.patch([(0, 1.18), (0.5, 0.86), (1, 0.98)], [(0, 1.42), (0.5, 1.90), (1, 1.84)], [(0, -1.80), (1, -1.60)], [(0, -0.16), (1, -0.26)], th=0.07,
                     lift=0.07, nu=5, nv=7, cuts=[((0, 0, -1.0), (0, 0.5, 1))]))
    g.merge(TH.patch([(0, -1.60), (1, -1.72)], [(0, -1.05), (1, -0.98)], [(0, -1.40), (1, -1.62)], -0.40, th=0.055, lift=0.03, mat=GREY, nu=3, nv=5))
    # hamstring shell: closes the back of the thigh, cut short so the knee can fold
    g.merge(TH.patch([(0, 1.96), (1, 1.80)], [(0, 2.20), (0.5, 2.36), (1, 2.44)], [(0, -1.40), (1, -1.24)], [(0, 0.02), (1, 0.02)], th=0.06, lift=0.02, nu=4, nv=6,
                     cuts=[((0, 0, -0.66), (0.3, 0, 1))]))
    g.merge(tile(TH, 1.30, -0.62, 0.26, 0.30, 0.13, GREY), gill(TH, 0.66, -0.70, 0.16, 0.40, 0.11, 5))
    g.merge(K.ram((0.0, 0.34, -0.60), (0.0, 0.24, -(L - 0.10)), r=0.115, rod=0.062, frac=0.55, segs=20, eyes=True, up=(1, 0, 0), sleeve_mat=GUN))
    for k, x in enumerate((-0.19, 0.19)):
        g.merge(hose([(x, 0.22, -0.40), (x * 1.2, 0.30, -1.05), (x, 0.24, -1.70)], 0.032, CRIM if k else 'rubber'))
    g.merge(K.drum((0, 0, -L), (1, 0, 0), 0.26, 0.42, mat=GUN, rim=STEEL, segs=24, hub=False))
    return g


SB = Body([(-L_SHIN, 0, 0.16, 0.02, 0.18, 0.18), (-1.60, 0, 0.23, 0.02, 0.30, 0.28), (-1.00, 0, 0.33, 0.02, 0.42, 0.44), (-0.45, 0, 0.39, 0.0, 0.49, 0.48),
           (0.0, 0, 0.35, -0.02, 0.48, 0.32), (0.60, 0, 0.13, -0.16, 0.42, 0.2)], 0.80, (0.0, 0.40, 0.82, 1.36))


def build_shin_local():
    """Shin feather: one long C-section fairing from above the knee almost to the hock, split by a crimson seam, with a
    second feather lapped over the outer calf; the calf ram runs out below the calf cap."""
    g = Geo()
    L = L_SHIN
    for sg in (1, -1):
        g.merge(K.cheek((sg * 0.265, 0.0, 0.0), sg, 0.25, 0.07, strap_to=(0.02, -0.52), strap_w=0.28, bolts=5, lite=True))
        g.merge(strut((sg * 0.17, 0.02, -0.34), (sg * 0.11, 0.0, -(L - 0.10)), 0.12, 0.24, CRIM))
    for z in (-0.62, -1.10, -1.62):
        g.merge(box((0.30, 0.16, 0.09), (0, 0.02, z), GUN))
    KB = SB
    zt = 0.66
    g.merge(KB.patch(-0.05, 0.05, -1.66, zt - 0.14, th=0.03, lift=0.025, mat=RED, nu=2, nv=8, edge=RED, rim=0.01))
    # outer (+X) half: the long blade; inner half shorter
    g.merge(KB.patch([(0, 0.05), (1, 0.05)], [(0, 0.09), (0.22, 0.60), (0.50, 0.98), (0.76, 0.90), (1, 0.12)], [(0, -1.96), (1, -1.74)], [(0, zt), (1, zt - 0.10)],
                     th=0.08, lift=0.05, nu=4, nv=11, edge=HERO, cuts=[((0, 0, -0.16), (0.4, 0, 1)), ((0, 0, -1.10), (0.4, 0, 1))]))
    g.merge(KB.patch([(0, -0.09), (0.25, -0.56), (0.52, -0.94), (0.78, -0.84), (1, -0.12)], [(0, -0.05), (1, -0.05)], [(0, -1.56), (1, -1.74)], [(0, zt - 0.28), (1, zt - 0.16)],
                     th=0.08, lift=0.05, nu=4, nv=10, cuts=[((0, 0, -0.30), (-0.4, 0, 1)), ((0, 0, -1.00), (-0.4, 0, 1))]))
    # calf feathers: outer one laps over the fairing and runs to a point behind the hock line, inner one shorter
    g.merge(KB.patch([(0, 1.36), (0.35, 0.98), (0.8, 0.86), (1, 1.02)], [(0, 1.48), (0.35, 1.72), (0.8, 1.78), (1, 1.60)], [(0, -1.78), (1, -1.72)], -0.16, th=0.065, lift=0.12, mat=BLACK,
                     nu=4, nv=8, cuts=[((0, 0, -0.86), (0, -0.5, 1))]))
    g.merge(KB.patch([(0, -1.44), (0.35, -1.66), (1, -1.60)], [(0, -1.34), (0.35, -1.02), (1, -1.02)], [(0, -1.38), (1, -1.46)], -0.30, th=0.055, lift=0.03, mat=BLACK, nu=3, nv=6))
    g.merge(gill(KB, 0.46, -0.66, 0.14, 0.44, 0.13, 5))
    # calf cap with the vernier; below it the ram is exposed
    g.merge(KB.patch([(0, 1.86), (0.4, 1.50), (1, 1.56)], [(0, 2.14), (0.4, 2.50), (1, 2.44)], [(0, -1.20), (0.5, -1.42), (1, -1.20)], [(0, -0.30), (0.5, -0.14), (1, -0.30)], th=0.07,
                     lift=0.05, nu=5, nv=6))
    g.merge(K.ram((0, 0.34, -0.66), (0, 0.25, -(L - 0.03)), r=0.125, rod=0.068, frac=0.58, segs=20, eyes=True, up=(1, 0, 0), sleeve_mat=GUN))
    for sx in (-0.15, 0.15):
        g.merge(hose([(sx, 0.16, -0.30), (sx * 1.4, 0.24, -0.9), (sx, 0.18, -1.55), (sx * 0.9, 0.12, -1.92)], 0.026, CRIM if sx > 0 else 'rubber', False))
    for sg in (1, -1):
        g.merge(K.cheek((sg * 0.205, 0.0, -L), sg, 0.20, 0.06, strap_to=(0.0, -(L - 0.42)), strap_w=0.22, bolts=3, lite=True))
    return g


def build_foot():
    """Metatarsus keel + heel blade (L side, world coordinates): a tapered wedge with a sharp leading edge."""
    g = Geo()
    A = ANKLE
    g.merge(K.drum(A, (1, 0, 0), 0.22, 0.34, mat=GUN, rim=STEEL, hub=False, segs=24))
    ball = V((TOE.x, TOE.y + 0.04, TOE.z + 0.02))
    F = seg_frame(A, ball) @ Matrix.Rotation(math.radians(FOOT_YAW), 4, 'Z')
    L = (ball - A).length
    # crease at u = 0: the section comes to an edge in front, full behind
    B = Body([(-L, 0, 0.17, 0.0, 0.20, 0.15), (-L * 0.62, 0, 0.18, 0.0, 0.30, 0.20), (-0.36, 0, 0.21, 0.0, 0.37, 0.27), (0.10, 0, 0.15, 0.02, 0.26, 0.24)], 0.95, (0.0, 0.62, 1.2, 1.7))
    f = Geo()
    f.merge(B.solid([-L, -L * 0.62, -0.36, -0.02], 12, off=-0.05, mat=CRIM))
    f.merge(B.patch([(0, -0.52), (0.5, -0.98), (0.8, -0.86), (1, -0.10)], [(0, 0.52), (0.5, 0.98), (0.8, 0.86), (1, 0.10)], [(0, -L + 0.12), (0.5, -L - 0.02), (1, -L + 0.12)], [(0, 0.02), (0.5, 0.20), (1, 0.02)],
                    th=0.065, lift=0.03, nu=6, nv=7, cuts=[((0, 0, -L * 0.60), (0, 0.5, 1))]))
    for s in (1, -1):
        f.merge(B.patch(*sorted((s * 1.08, s * 1.66)), [(0, -L + 0.30), (1, -L + 0.12)] if s > 0 else [(0, -L + 0.12), (1, -L + 0.30)], -0.24, th=0.05, lift=0.02, mat=GREY, nu=2, nv=4))
        f.merge(B.patch(*sorted((s * 0.99, s * 1.07)), -L + 0.26, -0.30, th=0.02, lift=0.015, mat=RED, edge=RED, nu=1, nv=3, rim=0.006))
    f.merge(K.ram((0, 0.20, -0.18), (0, 0.17, -L + 0.12), r=0.07, frac=0.5, segs=16, up=(1, 0, 0)))
    g.merge(f.transform(F))
    # heel blade: a sickle spur that curls clear of the ground (tip 0.36 m up)
    ox = (TOE.x - A.x)
    g.merge(feather((A.x, A.y + 0.12, A.z + 0.14), (A.x + ox * 0.30, A.y + 0.40, 0.36), (0, 1, 0.20), 0.27, 0.07, th=0.14, bow=0.20, bulge=0.06, rake=0.0, n=8, ridge=0.0, cuts=((0.4, 0.0),)))
    g.merge(strut((A.x + ox * 0.30, A.y - 0.20, A.z - 0.42), (A.x + ox * 0.20, A.y + 0.46, 0.86), 0.13, 0.15, CRIM))
    # ball: hinge drum + short sole pad
    t = Geo()
    t.merge(cyl(0.14, 0.60, (0, 0, TOE.z), (1, 0, 0), 20, GUN, 0.01))
    t.merge(K.shell([(-0.06, -0.24, 0.24, 0.0, 0.24, 0.03), (0.46, -0.13, 0.13, 0.0, 0.20, 0.03)], 'Y', bevel=0.01, mat=GUN))
    g.merge(t.rotate((0, 0, FOOT_YAW)).move(TOE.x, TOE.y, 0.0))
    return g


def build_toe():
    """Two-part toe (own pivot): a long outer and a shorter inner talon, split by a wide gap."""
    g = Geo()
    T = TOE
    yw = math.radians(FOOT_YAW)
    for x, L, yaw, w in ((0.165, 1.36, 10.0, 0.29), (-0.165, 1.00, -13.0, 0.24)):
        t = Geo()
        t.merge(K.shell([(0.04, -w / 2, w / 2, 0.0, 0.34, (0.02, 0.02, 0.08, 0.08)), (-0.46, -w * 0.47, w * 0.47, 0.0, 0.27, (0.02, 0.02, 0.07, 0.07)),
                         (-L, -0.035, 0.035, 0.0, 0.05, 0.01)], 'Y', bevel=0.012, mat=GUN))
        t.merge(feather((0, 0.12, 0.39), (0, -L * 0.96, 0.075), (0, -0.2, 1), w * 1.04, 0.06, th=0.09, bow=0.075, rake=0.0, n=6, ridge=0.0, cuts=((0.42, 0.0),)))
        t.merge(cyl(0.10, w * 0.9, (0, 0, 0.29), (1, 0, 0), 16, STEEL))
        g.merge(t.rotate((0, 0, yaw + FOOT_YAW)).move(T.x + x * math.cos(yw), T.y + x * math.sin(yw), 0.0))
    return g


# ============================================================================ assembly
CALF_NOZZLE = (V((0.0, 0.67, -0.94)), V((0.0, 0.75, -0.8)))


def build(a):
    a.pivot('pelvis', PELVIS, iw_crouch=0.36, iw_prowl=0.07)
    a.pivot('torso', TORSO, parent='pelvis')
    a.pivot('head', HEAD, parent='torso')
    a.pivot('eye', EYE, parent='head', iw_eye_color='#FF1E2C', iw_eye_strength=9.0)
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
    a.muzzle('muzzle_LB', lance_frame(1) @ V((0, -0.46, 1.75)), fire=(0, -1, 0), parent='shoulder_L')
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
            K.nozzle_part(a, f'nozzle_front_{S}', (s * 0.75, -0.80, 7.26), (0, -1, -0.45), 'torso', 0.075, 0.13, 0.20, segs=20, ribs=0, bolts=0, collar=False)
            M = seg_frame(HIP if False else (KNEE if s > 0 else mx(KNEE)), ANKLE if s > 0 else mx(ANKLE))
            K.nozzle_part(a, f'nozzle_leg_{S}', tuple(M @ CALF_NOZZLE[0]), tuple(M.to_3x3() @ CALF_NOZZLE[1]), f'shin_{S}', 0.075, 0.13, 0.20, segs=20,
                          ribs=0, bolts=0, collar=False)
    return tris


def ticks(n=4, w=512, h=96, color=D.BONE, seed=1, worn=0.25):
    """Small raked hazard ticks (the rig's own marking: bone-white, never a full chevron band)."""
    from PIL import Image, ImageDraw
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    p = w / (n + 0.6)
    for i in range(n):
        x = p * i + p * 0.62
        bw = p * (0.42 if i % 2 == 0 else 0.22)
        d.polygon([(x, 0), (x + bw, 0), (x + bw - p * 0.5, h), (x - p * 0.5, h)], fill=tuple(color[:3]) + (255,))
    return D.weather(im, worn, seed)


def wing_mark(px=512, color=D.BONE, seed=3):
    """NIGHTJAR unit mark: three swept shards over a crescent (original)."""
    from PIL import Image, ImageDraw
    im = Image.new('RGBA', (px, int(px * 0.72)), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c = tuple(color[:3]) + (255,)

    def P2(*q):
        return [(x * px, y * px) for x, y in q]
    d.polygon(P2((0.03, 0.30), (0.34, 0.10), (0.97, 0.02), (0.46, 0.25)), fill=c)
    d.polygon(P2((0.09, 0.42), (0.40, 0.28), (0.86, 0.22), (0.46, 0.41)), fill=c)
    d.polygon(P2((0.17, 0.53), (0.42, 0.44), (0.70, 0.41), (0.43, 0.56)), fill=c)
    d.polygon(P2((0.30, 0.66), (0.46, 0.595), (0.56, 0.59), (0.42, 0.70)), fill=tuple(int(x) for x in (176, 24, 34)) + (255,))
    return D.weather(im, 0.2, seed)


def add_decals(a):
    B, KK = D.BONE, D.BLACK
    I4 = Matrix.Identity(4)

    def on(body, u, z, img, w, parent, M=I4, lift=0.1, mirror=False, up=(0, 0, 1), **kw):
        p, n, q = M @ body.S(u, z, lift), M.to_3x3() @ body.normal(u, z), M.to_3x3() @ V(up)
        if mirror:
            p, n, q = mx(p), mx(n), mx(q)
        R.card(a, img, p, n, up=q, size=(w, None), parent=parent, **kw)

    bvh = R._world_bvh(a.bake_objects())

    def at(p, n, up, img, w, parent, seat=0.0, **kw):
        if seat:                       # curved slabs: seat the card on the real surface and turn it to the surface normal
            p, n = V(p), V(n).normalized()
            hit, hn, _, _ = bvh.ray_cast(p + n * seat, -n, seat * 2)
            if hit is None:
                iw.log('decal without a surface at', tuple(p))
            else:
                p, n = hit, (hn if hn.dot(n) > 0 else -hn)
        R.card(a, img, V(p), V(n), up=up, size=(w, None), parent=parent, **kw)
    # chest: 13 on the left pectoral slab, stencils on the right slabs, ticks along the second tier
    at((0.64, -1.10, 8.49), (0.22, -1, 0.42), (0, 0, 1), D.text_decal('13', px=300, color=B, worn=0.2, seed=11), 0.40, 'torso', seat=0.5)
    at((-0.84, -0.95, 8.44), (-0.30, -1, 0.42), (0, 0, 1), D.text_decal('RIG-13', px=260, color=B, worn=0.1, seed=12), 0.40, 'torso', seat=0.5)
    at((0.66, -1.20, 8.08), (0.3, -1, 0.1), (-0.25, 0, 1), ticks(5, seed=13), 0.30, 'torso', density=400, seat=0.5)
    at((-0.70, -0.95, 7.96), (-0.3, -1, 0.1), (0.25, 0, 1), D.text_decal(['CORE', '炉心'], px=150, color=B, worn=0.2, seed=14), 0.17, 'torso', seat=0.5)
    at((0.36, -1.05, 7.62), (0.2, -1, 0.0), (-0.2, 0, 1), D.text_decal(['CAUTION', '高温注意'], px=180, color=B, worn=0.15, seed=15), 0.24, 'torso', seat=0.5)
    # shoulders: wing mark (L), numeral (R): on the flat inboard third of the top blades
    for S, m, img, w in (('L', V, wing_mark(seed=20), 0.62), ('R', mx, D.text_decal('13', px=300, color=B, worn=0.2, seed=21), 0.32)):
        F = build_arm.F[S]
        for k, t, dc, im, ww in ((0, 0.44, 0.06, img, w), (1, 0.30, 0.02, ticks(4, seed=22), 0.26)):
            a_, b_, n = (V(q) for q in F[k][:3])
            d = (b_ - a_).normalized()
            n = (n - d * n.dot(d)).normalized()
            c = d.cross(n)
            p = a_.lerp(b_, t) + n * 0.36 + c * dc
            at(m(p), m(n), m(-c), im, ww, 'arm_' + S, seat=0.5)
    # legs
    TM, SM = seg_frame(HIP, KNEE), seg_frame(KNEE, ANKLE)
    for s, S in ((1, 'L'), (-1, 'R')):
        k = dict(mirror=s < 0)
        on(TH, 1.30, -0.62, D.text_decal(S, px=240, color=B, worn=0.3, seed=30 + s), 0.13, 'thigh_' + S, TM, 0.13, **k)
        on(TH, 1.42, -1.08, D.text_decal([f'LEG-{S}', '油圧 42MPa'], px=200, color=B, worn=0.15, seed=32 + s), 0.28, 'thigh_' + S, TM, 0.12, **k)
        on(TH, 0.20, -0.72, D.text_decal('13', px=260, color=B, worn=0.3, seed=34 + s), 0.24, 'thigh_' + S, TM, 0.17, **k)
        on(SB, 1.24, -0.62, D.text_decal(['CAUTION', '挟まれ注意'], px=220, color=B, worn=0.25, seed=36 + s), 0.24, 'shin_' + S, SM, 0.20, **k)
        on(SB, 0.46, -0.26, ticks(4, seed=38 + s), 0.18, 'shin_' + S, SM, 0.15, density=420, **k)
        on(SB, 2.0, -0.50, D.text_decal('13', px=240, color=B, worn=0.2, seed=40 + s), 0.22, 'shin_' + S, SM, 0.13, **k)
        q = V((TOE.x + 0.28, TOE.y - 0.26, 0.44))
        at(q if s > 0 else mx(q), (0, -0.36, 1), (0, 1, 0.36), ticks(3, seed=42 + s), 0.16, 'toe_' + S, density=420)
    # back
    on(PB, 2.50, 8.40, D.text_decal('13', px=300, color=B, worn=0.15, seed=50), 0.40, 'booster_back', lift=0.18)
    on(PB, 1.52, 8.48, D.text_decal('夜鷹', px=240, color=B, worn=0.2, seed=54), 0.36, 'booster_back', lift=0.25)
    on(PB, 1.50, 8.20, D.text_decal(['NO STEP', '踏むな'], px=170, color=B, worn=0.2, seed=51), 0.20, 'booster_back', lift=0.28)
    on(PB, 2.40, 7.66, D.text_decal(['HOT', '高温注意'], px=170, color=B, worn=0.2, seed=52), 0.20, 'booster_back', lift=0.18)
    on(PB, 1.54, 7.96, D.text_decal('NIGHTJAR', px=200, color=B, worn=0.1, seed=53), 0.34, 'booster_back', lift=0.25)
    # weapons
    fa = seg_frame(ELBOW, WRIST)
    fr = fa.to_3x3()
    z = -L_FARM

    def gun(p, n, up, img, w, S, **kw):
        m = mx if S == 'R' else V
        at(m(fa @ V(p)), m(fr @ V(n)), m(fr @ V(up)), img, w, 'weapon_' + S, **kw)
    # text runs along the barrel: card up = local -Y (the rifle's top)
    gun((0.21, GUN_Y, z - 0.30), (1, 0, 0), (0, -1, 0), D.text_decal(['RF-31', 'QUILL'], px=170, color=B, worn=0.3, seed=60), 0.24, 'R')
    gun((0.14, GUN_Y - 0.02, z - 3.10), (1, 0, 0), (0, -1, 0), ticks(3, seed=61), 0.13, 'R', density=420)
    gun((BLADE_X + 0.24, 0.0, z + 0.55), (1, 0, 0), (0, -1, 0), D.text_decal(['PB-9', 'SHRIKE'], px=170, color=B, worn=0.3, seed=62), 0.30, 'L')
    cr = cannon_m().to_3x3()
    at(cannon_pt((-0.27, -0.15, CZ + 0.02)), cr @ V((-1, 0, 0)), cr @ V((0, 0, 1)), D.text_decal('HC-41 LONGNIGHT', px=170, color=B, worn=0.3, seed=63), 0.95, 'shoulder_R')
    at(cannon_pt((-0.15, CANNON_TIP + 0.52, CZ)), cr @ V((-1, 0, 0)), cr @ V((0, 0, 1)), ticks(3, seed=64), 0.16, 'shoulder_R', density=420)
    for k, t in ((0, ['ML-3', 'VESPER']), (1, 'II'), (2, 'III')):
        M = lance_frame(k)
        _, r0, L, hw = LANCES[k]
        for sg in ((1,) if k == 2 else (-1,) if k == 0 else ()):
            at(M @ V((sg * (hw + 0.12), 0.05, r0 + L * 0.32)), M.to_3x3() @ V((sg, 0, 0)), M.to_3x3() @ V((0, 0, 1)),
               D.text_decal(t, px=190, color=B, worn=0.3, seed=65 + k), 0.30 if k == 0 else 0.20, 'shoulder_L')
            at(M @ V((sg * (hw + 0.12), 0.05, r0 + L * 0.70)), M.to_3x3() @ V((sg, 0, 0)), M.to_3x3() @ V((0, 0, 1)), ticks(4, seed=68 + k), 0.24,
               'shoulder_L', density=400)
    on(FB, 0.0, -0.52, D.text_decal('L', px=200, color=B, worn=0.3, seed=70), 0.10, 'forearm_L', fa, 0.12)
    on(FB, 0.0, -0.52, D.text_decal('R', px=200, color=B, worn=0.3, seed=71), 0.10, 'forearm_R', fa, 0.12, mirror=True)
    # soot (baked) around the bells and muzzles; no rust: this rig is kept lacquered
    for i, s in enumerate((1, -1)):
        a.decal(K.soot(256, 80 + i, elong=1.3), PB.S(s * 1.75, 6.95), (0, 1, 0), size=(0.9, 0.9), depth=0.4, opacity=0.7)
    a.post = dict(chip_grow=1.0, chip_lo=0.86, chip_hi=0.95, bare=((0.10, 0.105, 0.115), (0.17, 0.175, 0.185)), mottle_lo=0.84, low_z=1.8, low_mul=0.72,
                  bone_grime=0.12, bone_cav=0.3, soot_r=0.32, soot_amt=0.5, rough_mottle=(0.26, 0.42), paint_rough_min=0.25, ao_grime=0.6)
    a.post_tint = {'bell_heat': (0.45, 0.52, 0.66), 'nozzle_inner': (0.6, 0.65, 0.75), GREY: (1.45, 1.47, 1.5), 'panel_grey': (1.3, 1.3, 1.3)}
    a.soot_points = [(cannon_pt((0, CANNON_TIP, CZ)), 0.16), (tuple(mx(fa @ RIFLE_MUZZLE)), 0.08)]


# ============================================================================ look
COLORS = {
    BLACK: {'color': '#1D2025', 'rough': 0.30, 'metal': 0.45},
    GREY: {'color': '#353B43', 'rough': 0.6, 'metal': 0.15, 'grime': 0.8, 'dust': 0.4},
    CRIM: {'color': '#66131C', 'rough': 0.46, 'metal': 0.35},
    RED: {'color': '#9C111B', 'rough': 0.42},
    HERO: dict(color='#59626C', metal=0.6, rough=0.42, wear=0.0, grime=0.4, rust=0.0, dust=0.0, var=0.04, decals=False),
    EDGE: dict(color='#2C3238', metal=0.5, rough=0.46, wear=0.0, grime=0.5, rust=0.0, dust=0.0, var=0.05, decals=False),
    GUN: {'color': '#2E3136', 'rough': 0.58}, STEEL: {'color': '#565B61', 'rough': 0.5}, 'chrome': {'color': '#5C6167', 'rough': 0.42},
    'panel_black': dict(color='#1C1F23', metal=0.25, rough=0.5, wear=0.0, grime=0.5, rust=0.0, dust=0.2, var=0.05, decals=False),
    'panel_grey': dict(color='#434A52', metal=0.2, rough=0.55, wear=0.0, grime=0.6, rust=0.0, dust=0.2, var=0.05, decals=False),
    'bore': dict(color='#060607', metal=0.0, rough=0.9, wear=0.0, grime=0.0, rust=0.0, dust=0.0, var=0.0, decals=False),
    'glass': dict(color='#08090B', metal=0.0, rough=0.30, wear=0.0, grime=0.0, rust=0.0, dust=0.0, var=0.0, decals=False),
    'bell_heat': dict(color='#1B1C1E', metal=0.85, rough=0.38, wear=0.0, grime=0.5, rust=0.0, dust=0.0, var=0.06, pattern='heat', decals=False),
    'glow_rim': dict(color='#1A1410', metal=0.0, rough=0.4, wear=0.0, grime=0.0, rust=0.0, dust=0.0, var=0.0, emit='#7A2A10', emit_strength=6.0,
                     decals=False),
    'lens': dict(color='#120304', metal=0.0, rough=0.06, wear=0.0, grime=0.0, rust=0.0, dust=0.0, var=0.0, emit='#FF1E2C', emit_strength=5.0,
                 decals=False),
    'blade_lens': dict(color='#1A0506', metal=0.0, rough=0.1, wear=0.0, grime=0.0, rust=0.0, dust=0.0, var=0.0, emit='#FF4A3A', emit_strength=0.8,
                       decals=False),
    'core_glow': dict(color='#1A0705', metal=0.0, rough=0.4, wear=0.0, grime=0.0, rust=0.0, dust=0.0, var=0.0, emit='#FF3A14', emit_strength=1.3,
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
WEATHER = iw.Weathering(edge_wear=0.4, grime=0.9, streaks=1.1, rust=0.15, dust=0.25, chip_threshold=0.62, flat_chips=0.04, macro=0.10, ground_dirt=0.0,
                        ao_in_albedo=0.0, rough_breakup=0.28, edge_lo=0.1, edge_hi=0.4, edge_polish=0.35, thin_suppress=0.4,
                        bare_dark=(0.20, 0.205, 0.215), bare_light=(0.32, 0.325, 0.34))
BAKE_KW = {'edge': 0.035}
TEX_SIZES = {'A': {'basecolor': 2048, 'orm': 1536, 'normal': 2048, 'emissive': 1024},
             'B': {'basecolor': 2048, 'orm': 1536, 'normal': 1536, 'emissive': 1024}}
TEX_QUALITY = {'basecolor': 87, 'orm': 76, 'normal': 82, 'emissive': 88, 'decals': 84}


def lacquer(post):
    """Two clear finishes on top of the shared post pass: gloss-black lacquer against matte graphite."""
    def run(a, tag, objs, lo, hi, P=None):
        import numpy as np
        post(a, tag, objs, lo, hi, P)
        pal = {m.name: i for i, m in enumerate(a.palette)}
        mid = np.rint(a.raw['matid'][::-1][..., 0] * 255.0).astype(np.int32)
        r = a.maps['orm'][..., 1].astype(np.float32) / 255.0
        for nm, r0, r1 in ((BLACK, 0.25, 0.36), ('panel_black', 0.34, 0.44), (GREY, 0.54, 0.66), ('panel_grey', 0.54, 0.66)):
            m = mid == pal.get(nm, -1)
            if m.any():
                v = r[m]
                lo_, hi_ = np.percentile(v, (5, 95))
                r[m] = r0 + (r1 - r0) * np.clip((v - lo_) / max(1e-3, hi_ - lo_), 0, 1.4)
        a.maps['orm'][..., 1] = (np.clip(r, 0, 1) * 255 + 0.5).astype(np.uint8)
    return run


def tight_unwrap(orig):
    """Free island rotation packs the many curved shards much tighter than axis-aligned rotation."""
    def run(*args, **kw):
        kw.setdefault('rotate_method', 'ANY')
        return orig(*args, **kw)
    return run


def main():
    R.post_weather = lacquer(R.post_weather)
    K._unwrap_weighted = tight_unwrap(K._unwrap_weighted)
    R.run(NAME, build, add_decals, set_of, scheme='player', colors=COLORS, seed=13, obj_weight=OBJ_WEIGHT, weathering=WEATHER, views=VIEWS,
          clay=CLAY, tex_sizes=TEX_SIZES, poses=POSES, bake_kw=BAKE_KW, tex_quality=TEX_QUALITY)


if __name__ == '__main__':
    main()
    sys.stdout.flush()
    sys.stderr.flush()
    os._exit(0)
