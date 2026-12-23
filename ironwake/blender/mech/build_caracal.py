"""RIG-21 "CARACAL" (砂漠のヤマネコ, desert lynx) - the stocky desert line rig. ORIGINAL IRONWAKE design.

A recovery vehicle that learned to walk: sand-camouflaged armour slabs hung with visible gaps over a black
mechanical inner frame.
  * HEAD: a low armoured turret under a visor hood, a horizontal amber three-lens band in its shadow, two
    short swept sensor blades set far back like lynx ears;
  * TORSO: a stepped cab offset to the rig's left with a commander-style hatch on the right glacis, side
    stowage bins, a recovery winch at the waist, spare track links as applique armour;
  * SHOULDERS: sloped reactive-armour bricks on tube rails, a different set per side;
  * L ARM: a hexagonal-ribbed foundry gate shield made of two sliding leaves with a viewing slot; the pulse
    blade emitter is a wide gate cutter with one slanted bevel under its lower edge. R ARM: a top-grip bullpup rifle with a side
    drum, a square muzzle brake and a folded bipod;
  * BACK: six-cell drum-and-box launcher raised on a scissor arm (L), short howitzer in a recoil cradle (R),
    two sand-filter intake drums, jerry-can coolant tanks;
  * LEGS: wide two-toed snowshoe feet with folded desert skids, one-piece bent roll cages over the knees,
    exposed twin calf rams.
The camouflage is an own pattern authored in the texture (camo() below): three sand values + dark brown in
large soft patches from world-space noise, seamless across every plate.

    python3 blender/mech/build_caracal.py --blockout [--poses] [--views a,b]
    python3 blender/mech/build_caracal.py --quick
    python3 blender/mech/build_caracal.py                  # final: 2048 sets, GLB + FBX

Blender coords: +Z up, faces -Y, the rig's RIGHT is -X (node contract: src/mech/rig.js). Limbs are authored in
a limb frame: origin at the upper joint, -Z down the limb, -Y = its front (forearms: along -Y, +Z = top).
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import numpy as np  # noqa: E402
import mechkit as K  # noqa: E402
import rigpipe as R  # noqa: E402
from mechkit import D, Geo, P, iw  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

NAME = 'mech_caracal'
V = Vector
T, Rot = Matrix.Translation, Matrix.Rotation
rad = math.radians

# materials by role
SAND, BROWN, BLACK, TEAL = 'paint_primary', 'paint_secondary', 'paint_dark', 'paint_accent'
GUN, STEEL, CHROME, RUBBER, CANVAS = 'steel_dark', 'steel', 'chrome', 'rubber', 'canvas'

# ============================================================================ skeleton (L side = +X)
PELVIS = V((0.0, 0.05, 5.30))
TORSO = V((0.0, 0.10, 6.18))
HIP = V((1.30, 0.05, 5.05))
KNEE = V((1.52, -0.62, 3.40))
ANKLE = V((1.62, 0.14, 0.94))
TOE = V((1.62, -0.52, 0.22))
SHOULDER = V((2.42, 0.12, 8.10))
ELBOW = V((2.78, 0.02, 6.66))
L_FARM = 1.72
DROOP_L, DROOP_R = 50.0, 22.0        # rest droop of the forearms (deg)
READY_L = 0.47                       # rad: the blade lunge ends with the forearm level (rig.js adds iw_ready)
HEAD = V((0.0, -0.45, 8.72))
EYE = V((0.0, -1.18, 9.02))
LAUNCH_MOUNT = V((1.60, 1.46, 9.64))
LAUNCH_ELEV = -5.0
HOW_MOUNT = V((-1.72, 0.86, 9.86))
BOOSTER = V((0.0, 1.30, 7.40))
SIDEBOOST = V((1.62, 1.30, 6.86))
THIGH_S = Matrix.Diagonal((1.13, 1.10, 1.0, 1.0))      # limb girth multipliers (pivots unchanged)
SHIN_S = Matrix.Diagonal((1.10, 1.08, 1.0, 1.0))
L_THIGH = (KNEE - HIP).length
L_SHIN = (ANKLE - KNEE).length
L_UARM = (ELBOW - SHOULDER).length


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


def fa_frame(side):
    """Forearm frame at the elbow (authored for L; the R chain is mirrored afterwards)."""
    return T(ELBOW) @ Rot(rad(DROOP_L if side == 'L' else DROOP_R), 4, 'X')


def launcher_mat():
    return T(LAUNCH_MOUNT) @ Rot(rad(LAUNCH_ELEV), 4, 'X') @ T((0, 0, 0.25))


# ============================================================================ small parts
def cheek(center, axis_x, r, t, strap_to=None, strap_w=None, mat=BLACK, bolts=4, lite=False):
    """K.cheek with a strap thinner than the disc (equal thickness left coincident faces on the joint discs)."""
    g = K.cheek(center, axis_x, r, t, mat=mat, bolts=bolts, lite=lite)
    if strap_to is not None:
        from iwkit.core import look_rotation
        c = V(center)
        d = V((0, strap_to[0] - c.y, strap_to[1] - c.z))
        g.merge(P.box((strap_w or r * 1.3, t * 0.66, d.length), bevel=0.01, segs=1, mat=mat)
                .transform(T(c + d * 0.5) @ look_rotation(d, (1, 0, 0)).to_4x4()))
    return g


def rivets(p0, p1, pitch, normal, r=0.016, mat=GUN):
    p0, p1 = V(p0), V(p1)
    n = max(2, int(round((p1 - p0).length / pitch)) + 1)
    proto = P.cylinder(r, r * 0.45, 5, bevel=0.0, bsegs=1, mat=mat, z0=0.0)
    K.mark_hidden(proto, (0, 0, -1))
    Rm = P._frame(normal)
    g = Geo()
    for i in range(n):
        g.merge(proto, M=T(p0.lerp(p1, i / (n - 1))) @ Rm)
    proto.free()
    return g


def tube(points, r=0.05, segs=12, mat=GUN, bend=0.14):
    """Bent guard bar (one-piece tube with rounded bends)."""
    pts = [V(p) for p in points]
    path = [pts[0]]
    for a, b, c in zip(pts, pts[1:], pts[2:]):
        u, v = (a - b).normalized(), (c - b).normalized()
        ang = math.acos(max(-1.0, min(1.0, u.dot(v))))
        if ang > math.pi - 0.05:
            path.append(b)
            continue
        d = min(bend / math.tan(ang / 2), (a - b).length * 0.45, (c - b).length * 0.45)
        k = 4 if ang < 2.2 else 3
        path += [(1 - t) ** 2 * (b + u * d) + 2 * (1 - t) * t * b + t * t * (b + v * d) for t in [i / (k - 1) for i in range(k)]]
    path.append(pts[-1])
    return P.sweep(path, r, segs, mat=mat, smooth_path=False, caps=True)


def eye(loc, normal=(0, 0, 1), r=0.09, mat=GUN):
    """Lifting eye / tow shackle: base, lug and a D loop."""
    g = Geo()
    g.merge(bx((r * 2.6, r * 1.5, 0.03), (0, 0, 0.015), mat, bev=0.0))
    g.merge(bx((r * 1.1, 0.045, r * 1.5), (0, 0, r * 0.75), mat, bev=0.0))
    g.merge(P.torus(r * 0.8, r * 0.24, 12, 6, mat=mat).rotate((0, 90, 0)).move(0, 0, r * 1.75))
    n = V(normal).normalized()
    return g.align(n, up=(0, 0, 1) if abs(n.z) < 0.9 else (0, 1, 0), loc=loc)


def bx(size, loc=(0, 0, 0), mat=GUN, ch=0.0, axes='XYZ', bev=0.008, rot=None):
    g = P.box(size, bevel=bev, segs=1, chamfer=ch, chamfer_axes=axes, mat=mat)
    if rot:
        g.rotate(rot)
    return g.move(*loc)


def cyl(r, h, axis, loc, segs=20, mat=GUN, bev=0.008):
    """Cylinder starting at loc and running h along axis."""
    a = V(axis).normalized()
    g = P.cylinder(r, h, segs, bevel=bev, bsegs=1, mat=mat, z0=0.0)
    return g.align(a, up=(0, 0, 1) if abs(a.z) < 0.9 else (0, 1, 0), loc=loc)


def hose(points, r=0.032, fit=True):
    g = P.sweep(points, r, 8, mat=RUBBER, subdiv=3)
    if fit:
        pts = [V(q) for q in points]
        for a0, b0 in ((pts[0], pts[1]), (pts[-1], pts[-2])):
            g.merge(cyl(r * 1.45, r * 3.0, b0 - a0, a0, 12, STEEL, 0.0))
    return g


def latch(loc, normal, up=(0, 0, 1), s=1.0, mat=GUN):
    """Toggle latch: keeper, strap and lever."""
    g = Geo()
    g.merge(bx((0.13, 0.05, 0.035), (0, -0.08, 0.017), mat, bev=0.0))
    g.merge(bx((0.07, 0.2, 0.022), (0, 0.02, 0.04), STEEL, bev=0.0))
    g.merge(bx((0.15, 0.07, 0.05), (0, 0.11, 0.025), mat, bev=0.006))
    g.scale(s)
    return g.align(normal, up=up, loc=loc)


def hinge(p0, p1, r=0.035, mat=GUN):
    d = V(p1) - V(p0)
    g = Geo()
    for t0, t1, k in ((0.0, 0.3, 1.0), (0.32, 0.68, 0.92), (0.7, 1.0, 1.0)):
        g.merge(cyl(r * k, d.length * (t1 - t0), d, V(p0) + d * t0, 10, mat, 0.0))
    return g


def louvres(w, h, count=5, depth=0.06, angle=28.0, mat=GUN, side=BLACK):
    g = Geo()
    pitch = h / count
    for i in range(count):
        g.merge(P.box((w, pitch * 1.25, 0.018), bevel=0.004, segs=1, mat=mat).rotate((-angle, 0, 0))
                .move(0, -h / 2 + pitch * (i + 0.5), depth))
    for x in (-w / 2 - 0.012, w / 2 + 0.012):
        g.merge(P.box((0.02, h + 0.02, depth * 1.7), bevel=0.004, segs=1, mat=side).move(x, 0, depth * 0.85))
    return g


def lamp(loc, normal, r=0.09, mat='lamp', guard=True):
    """Driving lamp: steel bucket, lens, two-bar brush guard."""
    g = Geo()
    g.merge(P.cylinder(r * 1.25, 0.1, 18, bevel=0.01, bsegs=1, mat=GUN, z0=-0.02))
    g.merge(P.dome(r, r * 0.35, 18, 2, mat=mat).move(0, 0, 0.081))
    if guard:
        for x in (-r * 0.45, r * 0.45):
            g.merge(bx((0.016, r * 2.6, 0.016), (x, 0, 0.13), GUN, bev=0.0))
    n = V(normal).normalized()
    return g.align(n, up=(0, 0, 1) if abs(n.z) < 0.9 else (0, 1, 0), loc=loc)


def marker(loc, normal, color='amber', r=0.05):
    g = Geo()
    g.merge(P.cylinder(r * 1.5, 0.05, 14, bevel=0.0, bsegs=1, mat=GUN, z0=-0.02))
    g.merge(P.dome(r, r * 0.55, 14, 2, mat='marker_' + color).move(0, 0, 0.03))
    n = V(normal).normalized()
    return g.align(n, up=(0, 0, 1) if abs(n.z) < 0.9 else (0, 1, 0), loc=loc)


def brick(w, d, h, mat=SAND, bolts=True, ribs=True):
    """Reactive-armour brick on z = 0 (normal +Z): a pressed cassette with a sloped lid, a stiffening rib
    pair and two hold-down lugs."""
    g = P.frustum((w, d), (w - 0.09, d - 0.09), h, bevel=0.012, segs=1, chamfer=0.03, mat=mat)
    K.mark_hidden(g, (0, 0, -1))
    if not ribs:          # flat raised panel instead (carries the stencils)
        g.merge(P.frustum((w * 0.80, d * 0.72), (w * 0.76, d * 0.68), 0.03, bevel=0.0, segs=1, chamfer=0.03, mat=mat).move(0, 0, h - 0.004))
    for s in (-1, 1):
        if ribs:
            g.merge(bx((w * 0.62, 0.035, 0.022), (0, s * d * 0.2, h + 0.008), mat, bev=0.0))
        if bolts:
            g.merge(bx((0.1, 0.05, h * 0.5), (0, s * (d * 0.5 + 0.004), h * 0.3), GUN, bev=0.0))
            g.merge(P.bolt(0.02, 'hex', STEEL).move(0, s * (d * 0.5 - 0.075), h))
    return g


def surf(g, o, u, n):
    """Place a part authored on z = 0 (X = u, Z = n) at world point o."""
    u, n = V(u), V(n).normalized()
    u = (u - n * u.dot(n)).normalized()
    v = n.cross(u)
    return g.transform(Matrix(((u.x, v.x, n.x, o[0]), (u.y, v.y, n.y, o[1]), (u.z, v.z, n.z, o[2]), (0, 0, 0, 1))))


def track(n, w=0.5, pitch=0.25, mat=GUN):
    """Row of spare track links on z = 0 running along X: cast shoes, connector pins, guide horns."""
    g = Geo()
    for i in range(n):
        x = (i - (n - 1) / 2) * pitch
        g.merge(P.frustum((pitch * 0.86, w), (pitch * 0.6, w * 0.94), 0.09, bevel=0.0, segs=1, mat=mat).move(x, 0, 0))
        for s in (-1, 1):
            g.merge(bx((pitch * 1.08, 0.08, 0.075), (x, s * w * 0.36, 0.055), STEEL, bev=0.0))
        g.merge(P.frustum((pitch * 0.5, 0.12), (pitch * 0.2, 0.05), 0.13, bevel=0.0, segs=1, mat=mat).move(x, 0, 0.08))
    return g


def jerry(w=0.36, d=0.24, h=0.62, mat=BROWN, label=False):
    """Jerry-can coolant tank standing on z = 0, broad face toward -Y / +Y."""
    c = 0.05
    g = K.shell([(0.0, -w / 2 + 0.02, w / 2 - 0.02, -d / 2 + 0.02, d / 2 - 0.02, c), (0.04, -w / 2, w / 2, -d / 2, d / 2, c),
                 (h * 0.86, -w / 2, w / 2, -d / 2, d / 2, c), (h, -w / 2 + 0.05, w / 2 - 0.05, -d / 2 + 0.03, d / 2 - 0.03, c)],
                'Z', bevel=0.01, mat=mat)
    for s in (-1, 1):
        for a in (38, -38):
            g.merge(bx((0.035, 0.022, h * 0.62), (0, s * (d / 2 + 0.004), h * 0.44), mat, bev=0.0, rot=(0, a, 0)))
    if label:
        for s in (-1, 1):
            g.merge(bx((0.32, 0.03, 0.17), (0, s * (d / 2 + 0.016), h * 0.27), mat, bev=0.004))
    for x in (-0.07, 0.0, 0.07):
        g.merge(bx((0.03, d * 0.8, 0.028), (x, 0, h + 0.075), mat, bev=0.0))
        for y in (-0.34, 0.34):
            g.merge(bx((0.03, 0.028, 0.09), (x, d * y, h + 0.03), mat, bev=0.0))
    g.merge(P.cylinder(0.05, 0.08, 12, bevel=0.0, mat=GUN, z0=h - 0.03).move(w * 0.33, 0, 0))
    return g


def stow_bin(size, mat=SAND, lat=2):
    """Stowage bin centred at the origin: lid (top 30%) with a lip, ribs, latches on the -Y face."""
    w, d, h = size
    g = bx((w, d, h * 0.68), (0, 0, -h * 0.16), mat, ch=0.03, bev=0.01)
    g.merge(bx((w + 0.05, d + 0.05, h * 0.28), (0, 0, h * 0.35), mat, ch=0.035, bev=0.01))
    for i in range(lat):
        x = (i + 0.5) / lat * w - w / 2
        g.merge(latch((x, -d / 2 - 0.004, h * 0.16), (0, -1, 0), s=0.9))
    n = max(2, int(w / 0.22))
    for i in range(n):
        x = (i + 0.5) / n * w - w / 2
        if lat and n != lat:
            g.merge(bx((0.03, 0.02, h * 0.42), (x, -d / 2 - 0.006, -h * 0.24), mat, bev=0.0))
    return g


def tarp(p0, p1, r=0.15, straps=3):
    """Rolled canvas with buckled straps."""
    p0, p1 = V(p0), V(p1)
    d = p1 - p0
    L = d.length
    g = P.banded_cylinder([(0.05, r * 0.72, CANVAS), (L * 0.3 - 0.05, r * 1.02, CANVAS), (L * 0.36, r * 0.97, CANVAS),
                           (L * 0.34 - 0.05, r * 1.03, CANVAS), (0.05, r * 0.7, CANVAS)], segs=16, step=0.0, mat=CANVAS)
    for i in range(straps):
        z = L * (i + 0.5) / straps
        g.merge(P.ring(r * 1.09, r * 0.9, 0.06, 16, bevel=0.0, bsegs=1, mat=RUBBER, z0=z - 0.03))
        g.merge(bx((0.08, 0.03, 0.09), (0, r * 1.1, z), STEEL, bev=0.0))
    return g.align(d, up=(0, 0, 1) if abs(d.normalized().z) < 0.9 else (0, 1, 0), loc=p0)


def hexrib(cx, cz, r, t=0.05, w=0.05, y=0.0, mat=SAND):
    """One hexagonal casting rib on the plane y (raised toward -Y)."""
    pts = [(cx + r * math.cos(rad(60 * i)), cz + r * math.sin(rad(60 * i))) for i in range(6)]
    pin = [(cx + (r - w) * math.cos(rad(60 * i)), cz + (r - w) * math.sin(rad(60 * i))) for i in range(6)]
    pt = [(cx + (r - w * 0.28) * math.cos(rad(60 * i)), cz + (r - w * 0.28) * math.sin(rad(60 * i))) for i in range(6)]
    pti = [(cx + (r - w * 0.72) * math.cos(rad(60 * i)), cz + (r - w * 0.72) * math.sin(rad(60 * i))) for i in range(6)]
    v = [(a, y, b) for a, b in pts] + [(a, y - t, b) for a, b in pt] + [(a, y - t, b) for a, b in pti] + \
        [(a, y, b) for a, b in pin]
    f = []
    for i in range(6):
        j = (i + 1) % 6
        for k in range(3):
            f.append((k * 6 + i, k * 6 + j, (k + 1) * 6 + j, (k + 1) * 6 + i))
    g = Geo.from_pydata(v, f, mat)
    # open shell on the plate: orient the faces outward by hand (fix_normals needs closed meshes)
    g.bm.normal_update()
    for fc in g.bm.faces:
        c = fc.calc_center_median()
        o = V((c.x - cx, 0, c.z - cz))
        rr = o.length
        want = V((0, -1, 0)) if abs(c.y - (y - t)) < 1e-4 else (o.normalized() if rr > (r - w * 0.5) * 0.92 else -o.normalized())
        if fc.normal.dot(want) < 0:
            fc.normal_flip()
    g.bm.normal_update()
    return g


# ============================================================================ pelvis
def build_pelvis():
    g = Geo()
    core = K.shell([(4.72, -0.46, 0.46, -0.50, 0.46, 0.12), (5.10, -0.72, 0.72, -0.66, 0.62, 0.18),
                    (5.62, -0.80, 0.80, -0.70, 0.68, 0.2), (5.94, -0.70, 0.70, -0.56, 0.60, 0.16)], 'Z', bevel=0.016,
                   mat=BLACK)
    K.grooves(core, [(0, -1, 0), (0, 1, 0), (1, 0, 0), (-1, 0, 0)], (0, 0, 5.36), (0, 0, 1))
    g.merge(core)
    # slewing ring: a turret race with a bolt circle
    g.merge(P.banded_cylinder([(0.06, 0.74, GUN), (0.1, 0.86, BLACK), (0.05, 0.8, STEEL), (0.1, 0.88, BLACK),
                               (0.05, 0.78, GUN)], segs=44, step=0.0, mat=BLACK).move(TORSO.x, TORSO.y, 5.92))
    g.merge(P.bolt_circle((TORSO.x, TORSO.y, 6.18), (0, 0, 1), 0.83, 16, r=0.02))
    # front: a transverse tow beam with two shackles over a folded steel sheet (no crotch plate motif)
    g.merge(K.plate_world([(-0.66, -0.76, 5.76), (0.66, -0.76, 5.76), (0.5, -0.98, 5.2), (-0.5, -0.98, 5.2)], 0.09, mat=SAND,
                          normal_hint=(0, -1, 0), chamfer=0.1, bolts=1, bolt_r=0.02, bolt_spacing=0.3))
    g.merge(K.plate_world([(-0.42, -0.86, 5.18), (0.42, -0.86, 5.18), (0.26, -0.72, 4.62), (-0.26, -0.72, 4.62)], 0.08,
                          mat=BLACK, normal_hint=(0, -1, 0), chamfer=0.08))
    g.merge(bx((1.5, 0.16, 0.15), (0, -0.98, 5.2), GUN, ch=0.03, axes='X'))
    for x in (-0.55, 0.55):
        g.merge(eye((x, -1.05, 5.2), (0, -1, 0), 0.10))
    g.merge(hinge((-0.5, -0.77, 5.79), (0.5, -0.77, 5.79), 0.05))
    # rear: spare track links as armour, hung on a bar
    g.merge(K.plate_world([(-0.62, 0.70, 5.80), (0.62, 0.70, 5.80), (0.48, 0.90, 4.96), (-0.48, 0.90, 4.96)], 0.06, mat=SAND,
                          normal_hint=(0, 1, 0), chamfer=0.1))
    g.merge(surf(track(4, 0.5, 0.25), (0, 0.88, 5.36), (1, 0, 0), (0, 0.97, 0.23)))
    g.merge(tube([(-0.62, 0.74, 5.66), (-0.62, 0.92, 5.7), (0.62, 0.92, 5.7), (0.62, 0.74, 5.66)], 0.035, 10, GUN, 0.05))
    for s in (1, -1):
        g.merge(K.drum((s * 0.66, HIP.y, HIP.z), (1, 0, 0), 0.40, 0.24, profile='ring', hub=False, mat=BLACK))
        # hinged hip skirts: two overlapping slabs on a bar, standing 12 cm off the frame
        g.merge(tube([(s * 0.74, -0.42, 5.74), (s * 1.92, -0.42, 5.72), (s * 1.92, 0.5, 5.72), (s * 0.74, 0.5, 5.74)], 0.045,
                     12, GUN, 0.1))
        g.merge(K.plate_world([(s * 0.80, -0.60, 5.84), (s * 1.94, -0.56, 5.76), (s * 1.94, 0.02, 5.76),
                               (s * 0.80, 0.02, 5.84)], 0.09, mat=SAND, normal_hint=(0, 0, 1), chamfer=0.1, bolts=1,
                              bolt_r=0.02, bolt_spacing=0.3))
        g.merge(K.plate_world([(s * 0.80, 0.08, 5.84), (s * 1.94, 0.08, 5.76), (s * 1.94, 0.62, 5.72),
                               (s * 0.80, 0.62, 5.80)], 0.07, mat=BROWN if s > 0 else SAND, normal_hint=(0, 0, 1), chamfer=0.1))
        g.merge(K.plate_world([(s * 0.86, -0.66, 5.80), (s * 1.92, -0.62, 5.72), (s * 1.90, -1.06, 5.00),
                               (s * 0.92, -1.08, 5.04)], 0.07, mat=SAND, normal_hint=(0, -1, 0), chamfer=0.08, bolts=1,
                              bolt_r=0.018, bolt_spacing=0.3))
        # side skirt slabs hanging off the bar, splayed outward over the thighs
        g.merge(K.plate_world([(s * 2.02, -0.44, 5.74), (s * 2.02, 0.10, 5.74), (s * 2.46, 0.10, 4.74), (s * 2.46, -0.42, 4.74)], 0.10,
                              mat=SAND if s > 0 else BROWN, normal_hint=(s, 0, 0.2), chamfer=0.1, bolts=1, bolt_r=0.02, bolt_spacing=0.3))
        g.merge(K.plate_world([(s * 2.02, 0.16, 5.74), (s * 2.02, 0.60, 5.74), (s * 2.40, 0.60, 4.88), (s * 2.40, 0.16, 4.88)], 0.08,
                              mat=SAND, normal_hint=(s, 0, 0.2), chamfer=0.09))
        # rear hip skirts: a sand slab with a teal hem mark seen from the chase camera
        g.merge(K.plate_world([(s * 0.78, 0.72, 5.80), (s * 1.94, 0.70, 5.74), (s * 1.90, 1.10, 4.86), (s * 0.90, 1.10, 4.92)], 0.09,
                              mat=SAND, normal_hint=(0, 1, 0.2), chamfer=0.1, bolts=1, bolt_r=0.02, bolt_spacing=0.3))
        for x in (1.04, 1.68):              # hinge arms: the rear slab hangs on the bar
            g.merge(bx((0.12, 0.34, 0.07), (s * x, 0.64, 5.69), GUN, bev=0.0))
            g.merge(cyl(0.045, 0.2, (1, 0, 0), (s * x - 0.1, 0.76, 5.69), 10, STEEL, 0.0))
            g.merge(bx((0.10, 0.10, 0.26), (s * x, -0.60, 5.60), GUN, bev=0.0))
        g.merge(marker((s * 1.74, -0.85, 5.55), (0, -1, 0.4), 'amber', 0.045))
    return g


# ============================================================================ torso
HULL = [(6.96, -1.36, 1.36, -0.86, 0.92, 0.22), (7.34, -1.74, 1.74, -1.06, 1.02, 0.24),
        (7.96, -1.84, 1.84, -1.12, 1.06, 0.26), (8.40, -1.78, 1.78, -0.92, 1.04, 0.26), (8.72, -1.46, 1.46, -0.44, 0.96, 0.2)]
# cab side profile (y, z): bumper step, near-vertical nose, sloped glacis, roof step
CAB = [(-0.90, 7.22), (-1.46, 7.26), (-1.66, 7.46), (-1.70, 7.92), (-1.22, 8.40), (-0.98, 8.44), (-0.72, 8.70), (-0.60, 8.70),
       (-0.60, 7.22)]
CAB_X = (-0.36, 1.50)
HATCH_C, HATCH_N = V((-1.02, -1.02, 8.14)), V((0, -0.80, 0.60)).normalized()


def glacis(x, t, lift=0.0):
    """Point on the cab glacis (t = 0 at the nose crease .. 1 at the roof step) + normal."""
    a, b = V((x, CAB[3][0], CAB[3][1])), V((x, CAB[4][0], CAB[4][1]))
    d = b - a
    n = V((0, -d.z, d.y)).normalized()
    return a + d * t + n * lift, n


def build_torso():
    g = Geo()
    # --- black waist block: the frame shows between the hips and the hull
    waist = K.shell([(6.24, -0.92, 0.92, -0.66, 0.74, 0.18), (6.62, -1.02, 1.02, -0.74, 0.80, 0.2),
                     (7.04, -1.20, 1.20, -0.80, 0.86, 0.2)], 'Z', bevel=0.016, mat=BLACK)
    K.grooves(waist, [(1, 0, 0), (-1, 0, 0), (0, 1, 0)], (0, 0, 6.62), (0, 0, 1), gap=0.02, depth=0.016)
    g.merge(waist)
    for s in (1, -1):
        g.merge(K.ram((s * 0.86, -0.62, 6.3), (s * 1.24, -0.78, 7.02), r=0.085, frac=0.5, segs=20, eyes=True, up=(1, 0, 0)))
        g.merge(K.ram((s * 1.0, 0.3, 6.28), (s * 1.36, 0.36, 7.04), r=0.08, frac=0.5, segs=18, up=(0, 1, 0)))
        g.merge(hose([(s * 0.7, 0.82, 6.3), (s * 0.98, 0.98, 6.6), (s * 1.02, 0.9, 7.0)], 0.045))
    # --- hull
    hull = K.shell(HULL, 'Z', bevel=0.022, mat=SAND)
    for sx in (-0.98, 0.98):
        K.grooves(hull, [(0, 1, 0), (0, 0, 1)], (sx, 0, 0), (1, 0, 0), gap=0.022, depth=0.02)
    K.grooves(hull, [(1, 0, 0), (-1, 0, 0), (0, 1, 0)], (0, 0, 7.96), (0, 0, 1), gap=0.022, depth=0.02)
    g.merge(hull)
    # --- offset stepped cab (rig left)
    x0, x1 = CAB_X
    cen = (-1.1, 7.9)
    cab = K.loft_pts([(K.scale2(CAB, (0.86, 0.90), cen), x0), (CAB, x0 + 0.1), (CAB, x1 - 0.14),
                      (K.scale2(CAB, (0.80, 0.86), cen), x1)], axis='X', bevel=0.02, mat=SAND)
    K.grooves(cab, [(0, -1, 0), (0, -0.7, 0.7), (0, 0, 1)], (0.98, 0, 0), (1, 0, 0), gap=0.022, depth=0.02)
    g.merge(cab)
    cx = 0.5 * (x0 + x1)
    # armoured windscreen shutters on the glacis: a wide hinged flap with one vision slot + a small side flap
    p, n = glacis(0.34, 0.5, 0.0)
    fl = P.plate([(-0.48, -0.25), (0.48, -0.25), (0.48, 0.2), (0.40, 0.27), (-0.40, 0.27), (-0.48, 0.2)], 0.09, bevel=0.01,
                 segs=1, mat=SAND)
    fl.boolean(bx((0.62, 0.055, 0.14), (0, 0.03, 0.09), 'glass', bev=0.0))
    g.merge(surf(fl, p, (1, 0, 0), n))
    g.merge(surf(bx((0.7, 0.03, 0.05), (0, 0.085, 0.1), GUN, bev=0.0), p, (1, 0, 0), n))
    a, _ = glacis(-0.1, 0.96, 0.05)
    b, _ = glacis(0.78, 0.96, 0.05)
    g.merge(hinge(a, b, 0.045))
    p, n = glacis(1.18, 0.5, 0.0)
    g.merge(surf(P.plate([(-0.16, -0.23), (0.16, -0.23), (0.16, 0.24), (-0.16, 0.24)], 0.07, bevel=0.01, segs=1, mat=BROWN),
                 p, (1, 0, 0), n))
    # nose: applique plate with a teal unit stripe, lamps behind a one-piece brush guard
    ny = CAB[3][0]
    g.merge(K.plate_world([(x0 + 0.16, -1.695, 7.50), (0.86, -1.695, 7.50), (0.86, -1.72, 7.88), (x0 + 0.16, -1.72, 7.88)], 0.07,
                          mat=SAND, normal_hint=(0, -1, 0), chamfer=0.05, bolts=1, bolt_r=0.022, bolt_spacing=0.24))
    g.merge(K.strip((0.66, -1.775, 7.53), (0.66, -1.795, 7.85), 0.13, 0.014, (0, -1, 0.05), mat=TEAL))
    g.merge(lamp((1.06, -1.70, 7.72), (0, -1, 0), 0.085, guard=False))
    g.merge(lamp((1.28, -1.66, 7.72), (0, -1, 0), 0.06, mat='glass', guard=False))
    g.merge(tube([(0.92, -1.62, 7.36), (0.92, -1.92, 7.42), (0.92, -1.92, 7.92), (1.44, -1.86, 7.92), (1.44, -1.86, 7.42),
                  (1.44, -1.52, 7.36)], 0.032, 10, GUN, 0.08))
    g.merge(tube([(0.92, -1.92, 7.62), (1.44, -1.86, 7.62)], 0.024, 8, GUN, 0.02))
    # bumper tube under the nose, over the winch
    g.merge(tube([(-0.5, -0.95, 7.12), (-0.5, -1.62, 7.14), (1.56, -1.62, 7.14), (1.56, -0.95, 7.12)], 0.06, 14, GUN, 0.2))
    for x in (-0.1, 0.55, 1.2):
        g.merge(bx((0.07, 0.4, 0.12), (x, -1.42, 7.2), GUN, bev=0.0))
    # --- commander-style hatch on the right glacis: ring, lid on a side hinge, periscope blocks
    ct = Geo()
    ct.merge(P.banded_cylinder([(0.24, 0.56), (0.05, 0.6, GUN), (0.07, 0.55)], segs=32, step=0.0, mat=SAND).move(0, 0, -0.16))
    lid = P.banded_cylinder([(0.05, 0.42, GUN), (0.09, 0.45), (0.05, 0.33)], segs=28, step=0.012, mat=BROWN)
    ct.merge(lid.move(0.04, -0.04, 0.2))
    ct.merge(hinge((-0.5, -0.17, 0.27), (-0.5, 0.17, 0.27), 0.05))
    ct.merge(bx((0.2, 0.24, 0.05), (-0.38, 0, 0.3), GUN, bev=0.0))
    ct.merge(tube([(0.0, -0.13, 0.36), (0.0, -0.13, 0.47), (0.0, 0.13, 0.47), (0.0, 0.13, 0.36)], 0.022, 8, STEEL, 0.04))
    for a_ in (20, 58, 96, 134):
        q = Rot(rad(a_), 4, 'Z')
        ct.merge(bx((0.15, 0.2, 0.14), (0.51, 0, 0.2), GUN, bev=0.008).transform(q))
        ct.merge(bx((0.02, 0.13, 0.06), (0.59, 0, 0.22), 'glass', bev=0.0).transform(q))
    g.merge(surf(ct, HATCH_C, (1, 0, 0), HATCH_N))
    # spare track links under the hatch, clamped by a bar
    g.merge(surf(track(5, 0.42, 0.24), (-1.12, -1.10, 7.56), (1, 0, 0), (0, -1, -0.05)))
    g.merge(tube([(-1.76, -0.96, 7.58), (-1.76, -1.24, 7.58), (-0.46, -1.24, 7.58), (-0.46, -1.0, 7.58)], 0.028, 8, GUN, 0.05))
    # --- recovery winch at the waist
    w = Geo()
    for x in (-0.46, 0.46):
        w.merge(P.prism([(-0.62, 6.32), (-1.10, 6.30), (-1.26, 6.52), (-1.18, 6.82), (-0.62, 6.94)], 0.09, bevel=0.012, segs=1,
                        mat=SAND, axis='X').move(x, 0, 0))
        w.merge(cyl(0.13, 0.06, (1 if x > 0 else -1, 0, 0), (x + (0.045 if x > 0 else -0.045), -0.98, 6.58), 16, STEEL))
    bands = []
    for i in range(7):
        bands += [(0.055, 0.205, STEEL), (0.055, 0.185, GUN)]
    w.merge(P.banded_cylinder(bands, segs=20, step=0.0, mat=STEEL).rotate((0, 90, 0)).move(-0.385, -0.98, 6.58))
    w.merge(bx((0.5, 0.1, 0.16), (0.0, -1.24, 6.42), GUN, ch=0.03, axes='X'))
    w.merge(cyl(0.028, 0.34, (0, -0.25, -1), (0.08, -1.27, 6.4), 8, STEEL, 0.0))
    w.merge(bx((0.12, 0.1, 0.14), (0.08, -1.355, 6.04), 'hazard', ch=0.03, axes='X'))
    w.merge(P.torus(0.085, 0.026, 14, 6, mat=STEEL, arc=math.tau * 0.72).rotate((90, 60, 0)).move(0.08, -1.37, 5.9))
    w.merge(cyl(0.12, 0.26, (1, 0, 0), (0.5, -0.86, 6.44), 16, BLACK))
    g.merge(w)
    # --- flank stowage bins under the arms, rear corner bins
    for s in (1, -1):
        b = stow_bin((1.05, 0.34, 0.46), SAND if s > 0 else BROWN, 2)
        g.merge(b.rotate((0, 0, 90 * s)).move(s * 1.56, -0.04, 7.02) if s > 0 else b.rotate((0, 0, -90)).move(-1.56, -0.04, 7.02))
        g.merge(P.ring(0.60, 0.36, 0.12, 32, bevel=0.01, bsegs=1, mat=GUN, z0=0.0)
                .align((s, 0, 0), loc=(s * 1.82, SHOULDER.y, SHOULDER.z)))
        g.merge(P.bolt_circle((s * 1.94, SHOULDER.y, SHOULDER.z), (s, 0, 0), 0.48, 10, r=0.02))
        g.merge(eye((s * 1.22, -0.12, 8.71), r=0.10))
        # grab rail along the roof edge
        g.merge(tube([(s * 1.62, -0.52, 8.48), (s * 1.70, -0.52, 8.62), (s * 1.70, 0.62, 8.68), (s * 1.62, 0.62, 8.54)], 0.026, 8,
                     GUN, 0.05))
    # --- neck race
    g.merge(P.banded_cylinder([(0.1, 0.62, BLACK), (0.06, 0.56, GUN)], segs=32, step=0.0, mat=BLACK).move(0, HEAD.y, 8.58))
    # collar step behind the head (splinter shield)
    g.merge(P.prism([(0.22, 8.66), (0.34, 9.06), (0.56, 9.06), (0.72, 8.66)], 1.7, bevel=0.016, segs=1, mat=SAND, axis='X'))
    g.merge(rivets((-0.74, 0.275, 8.86), (0.74, 0.275, 8.86), 0.21, (0, -0.95, 0.28)))
    # --- launcher base: folded scissor lift (static, on the torso); the weapon pitches on its trunnion
    from iwkit.core import look_rotation
    lx, ly, lz = LAUNCH_MOUNT
    z0, z1, ya0, ya1 = 8.86, lz - 0.44, ly - 0.46, ly + 0.46
    g.merge(bx((0.98, 1.10, 0.12), (lx, ly - 0.02, 8.76), GUN, ch=0.03))
    for x in (lx - 0.36, lx + 0.30):       # brackets down to the hull's rear edge
        g.merge(P.prism([(0.92, 8.72), (1.90, 8.72), (1.04, 8.16), (0.92, 8.16)], 0.07, bevel=0.0, segs=1, mat=BLACK, axis='X').move(x, 0, 0))
    for sx in (-0.42, 0.42):
        for (ya, yb), off in (((ya0, ya1), 0.0), ((ya1, ya0), 0.07)):
            pa, pb = V((lx + sx + off, ya, z0)), V((lx + sx + off, yb, z1))
            d = pb - pa
            lk = bx((0.055, 0.11, d.length + 0.12), (0, 0, d.length / 2), SAND if off == 0.0 else BLACK, ch=0.03, axes='X')
            g.merge(lk.transform(T(pa) @ look_rotation(d, (1, 0, 0)).to_4x4() @ Rot(rad(90), 4, 'Z')))
        g.merge(cyl(0.07, 0.2, (1, 0, 0), (lx + sx - 0.06, ly, 0.5 * (z0 + z1)), 14, STEEL))
    for y, z in ((ya0, z0), (ya1, z0), (ya0, z1), (ya1, z1)):
        g.merge(cyl(0.045, 1.0, (1, 0, 0), (lx - 0.47, y, z), 12, STEEL))
    g.merge(K.ram((lx, ya1 - 0.05, z0), (lx, ya0 + 0.1, z1), r=0.08, frac=0.55, segs=18, up=(1, 0, 0)))
    g.merge(bx((0.98, 0.52, 0.07), (lx, ly + 0.20, z1 + 0.06), GUN, ch=0.02))
    g.merge(bx((1.26, 0.24, 0.07), (lx, ly, z1 + 0.06), GUN, bev=0.0))
    for sx in (-0.605, 0.605):
        g.merge(cheek((lx + sx, ly, lz), 1 if sx > 0 else -1, 0.17, 0.07, strap_to=(ly, z1 + 0.04), strap_w=0.24, bolts=0, lite=True))
        g.merge(cyl(0.08, 0.06, (1 if sx > 0 else -1, 0, 0), (lx + sx * 1.05, ly, lz), 14, STEEL))
    # --- howitzer pedestal
    hx, hy, hz = HOW_MOUNT
    ped = K.shell([(8.56, hx - 0.38, hx + 0.38, 0.62, 1.42, 0.1), (9.0, hx - 0.28, hx + 0.28, 0.68, 1.24, 0.08),
                   (hz - 0.34, hx - 0.24, hx + 0.24, 0.72, 1.14, 0.07)], 'Z', bevel=0.014,
                  mat=BLACK)
    g.merge(ped)
    for sx in (-0.37, 0.37):
        g.merge(cheek((hx + sx, hy, hz), 1 if sx > 0 else -1, 0.2, 0.08, strap_to=(hy + 0.04, hz - 0.46), strap_w=0.36, bolts=4,
                        lite=True))
    g.merge(bx((0.86, 0.4, 0.1), (hx, hy + 0.02, hz - 0.40), GUN))
    for sx in (-1, 1):                     # struts from the cradle fork down to the hull
        g.merge(tube([(hx + sx * 0.36, hy + 0.10, hz - 0.44), (hx + sx * 0.36, 1.10, 8.62)], 0.045, 10, GUN, 0.02))
    return g


# ============================================================================ head: low armoured turret
def head_plan(z, s=1.0, yf=-1.10, yb=0.36, hw=0.68):
    """Turret plan outline (x, y), 8 points: narrow front, wide cheeks, tapered bustle."""
    cy = -0.45
    pts = [(-0.44, yf), (0.44, yf), (hw, yf + 0.36), (hw, yb - 0.42), (0.42, yb), (-0.42, yb), (-hw, yb - 0.42), (-hw, yf + 0.36)]
    return [(x * s, cy + (y - cy) * s) for x, y in pts], z


BAND_Z, BAND_Y = 9.03, -1.115
LENSES = ((-0.31, 0.058), (0.0, 0.080), (0.31, 0.058))


def build_head():
    g = Geo()
    # lower race skirt (black), turret body, sloped roof
    g.merge(K.loft_pts([head_plan(8.70, 0.84), head_plan(8.84, 0.93)], bevel=0.012, mat=BLACK, axis='Z'))
    body = K.loft_pts([head_plan(8.84, 0.97), head_plan(9.0, 1.0), head_plan(9.18, 0.97), head_plan(9.36, 0.70)], axis='Z',
                      bevel=0.016, mat=SAND)
    g.merge(body)
    # sensor face: a black mantlet block standing proud of the front, with the three-lens band sunk into it
    man = bx((1.06, 0.30, 0.35), (0, -1.05, BAND_Z), BLACK, ch=0.05, axes='Y', bev=0.012)
    man.boolean(bx((0.95, 0.2, 0.22), (0, -1.20, BAND_Z), 'glass', bev=0.0))
    g.merge(man)
    for x, q in LENSES:
        g.merge(P.ring(q * 1.42, q * 1.26, 0.06, 22, bevel=0.0, bsegs=1, mat=GUN, z0=0.0).align((0, -1, 0), loc=(x, BAND_Y + 0.02, BAND_Z)))
        g.merge(P.ring(q * 1.27, q * 0.98, 0.026, 22, bevel=0.0, bsegs=1, mat='amber_wash', z0=0.0).align((0, -1, 0), loc=(x, BAND_Y + 0.018, BAND_Z)))
        g.merge(cyl(q * 1.04, 0.02, (0, -1, 0), (x, BAND_Y + 0.02, BAND_Z), 20, 'glass', 0.0))
    # visor hood: thick plate over the band, dropping at the sides like a cap's brim
    hood = P.prism([(-1.66, 9.15), (-1.64, 9.24), (-0.86, 9.43), (-0.10, 9.45), (-0.06, 9.36), (-0.9, 9.31)], 1.22, bevel=0.012,
                   segs=1, mat=BROWN, axis='X')
    g.merge(hood)
    for s in (1, -1):
        ck = P.prism([(-1.63, 9.22), (-1.46, 8.96), (-1.02, 8.84), (-0.66, 8.90), (-0.60, 9.34), (-0.90, 9.40)], 0.09, bevel=0.012,
                     segs=1, mat=SAND, axis='X')
        g.merge(ck.move(s * 0.585, 0, 0))
        g.merge(P.bolt_row((s * 0.632, -1.22, 9.12), (s * 0.632, -0.76, 9.12), 3, (s, 0, 0), r=0.018))
        # cheek slabs on the turret sides + smoke-pot style sensor barrels
        g.merge(K.plate_world([(s * 0.70, -0.70, 8.90), (s * 0.70, -0.10, 8.90), (s * 0.68, -0.10, 9.16), (s * 0.68, -0.62, 9.16)],
                              0.05, mat=BROWN if s < 0 else SAND, normal_hint=(s, 0, 0), chamfer=0.05))
        # ---- lynx ears: short swept sensor blades set far back
        ear = ear_blade()
        ear.transform(T((0.50, 0.12, 9.26)) @ Rot(rad(15), 4, 'Y') @ Rot(rad(-28), 4, 'X') @ Rot(rad(20), 4, 'Z') @ Matrix.Scale(1.30, 4))
        if s < 0:
            ear.mirror('X')
        g.merge(ear)
        g.merge(bx((0.22, 0.26, 0.12), (s * 0.50, 0.12, 9.26), GUN, ch=0.03, axes='Z'))
    # rear bustle bin + roof details
    g.merge(bx((0.66, 0.24, 0.30), (0, 0.42, 9.06), SAND, ch=0.04))
    # rear hood step between the ears
    g.merge(P.prism([(-0.10, 9.34), (-0.02, 9.56), (0.30, 9.50), (0.40, 9.22), (0.30, 9.10)], 0.62, bevel=0.012, segs=1, mat=SAND, axis='X'))
    for x in (-0.17, 0.17):
        g.merge(latch((x, 0.545, 9.04), (0, 1, 0), s=0.8))
    g.merge(P.banded_cylinder([(0.05, 0.13, GUN), (0.05, 0.1)], segs=18, step=0.0, mat=BLACK).move(-0.26, -0.42, 9.43))
    g.merge(P.dome(0.075, 0.05, 16, 2, mat='glass').move(-0.26, -0.42, 9.53))
    g.merge(K.strip((0.30, -1.30, 9.315), (0.30, -0.90, 9.42), 0.12, 0.012, (0, -0.25, 1), mat=TEAL))
    return g


def ear_blade():
    """Blade authored upright at the origin (X = width, -Y = its open face): thick shell, dark scoop, black tuft."""
    out = [(-0.20, 0.0), (0.20, 0.0), (0.23, 0.22), (0.09, 0.64), (-0.03, 0.70), (-0.19, 0.34)]
    g = P.prism(out, 0.13, bevel=0.012, segs=1, mat=SAND, axis='Y')
    sc = K.scale2(out, (0.62, 0.66), (0.0, 0.18))
    g.merge(P.prism(sc, 0.05, bevel=0.006, segs=1, mat=BLACK, axis='Y').move(0, -0.055, 0.02))
    g.merge(P.prism([(-0.075, 0.62), (0.075, 0.62), (0.012, 0.92), (-0.012, 0.92)], 0.075, bevel=0.008, segs=1, mat=BLACK, axis='Y'))
    for z in (0.14, 0.26, 0.38):
        g.merge(bx((0.2 - z * 0.25, 0.03, 0.022), (0, -0.09, z), STEEL, bev=0.0))
    return g


def build_eye():
    g = Geo()
    for x, r in LENSES:
        g.merge(cyl(r, 0.008, (0, -1, 0), (x, BAND_Y - 0.004, BAND_Z), 24, 'lens', 0.0))
    return g


def build_eye_slit():
    g = Geo()
    for x0, x1 in ((-0.45, -0.405), (-0.215, -0.125), (0.125, 0.215), (0.405, 0.45)):
        g.merge(bx((x1 - x0, 0.014, 0.026), ((x0 + x1) / 2, BAND_Y + 0.004, BAND_Z), 'lens_slit', bev=0.0))
    return g


# ============================================================================ arms
def slope_pts(x0, z0, x1, z1):
    a, b = V((x0, 0, z0)), V((x1, 0, z1))
    d = b - a
    return a, d, V((-d.z, 0, d.x)).normalized() * (1 if d.x > 0 else -1)


def build_arm(side):
    """Reactive-brick pauldron on tube rails + open upper-arm frame (authored on +X, mirrored for R)."""
    g = Geo()
    big = side == 'L'
    g.merge(K.drum((2.30, SHOULDER.y, SHOULDER.z), (1, 0, 0), 0.52, 0.56, mat=BLACK, segs=32))
    # carrier: a black folded box section; the bricks hang on tube rails above it
    xo, zo, zb = (3.50, 8.30, 7.36) if big else (3.30, 8.42, 7.74)
    y0, y1 = -0.84, 1.06
    prof = [(2.14, 8.96), (xo - 0.02, zo + 0.10), (xo + 0.03, zb + 0.10), (xo - 0.16, zb + 0.10), (xo - 0.30, zo - 0.24), (2.80, 8.44),
            (2.14, 8.50)]
    g.merge(P.prism(prof, y1 - y0 - 0.12, bevel=0.014, segs=1, mat=BLACK, axis='Y').move(0, 0.5 * (y0 + y1), 0))
    # sand end cheeks front and rear with a bolted edge
    for y, k in ((y0, 1.0), (y1, 1.0)):
        ck = [(2.20, 8.90), (xo - 0.06, zo + 0.06), (xo + 0.00, zb + 0.16), (xo - 0.26, zb + 0.16), (xo - 0.40, zo - 0.30), (2.86, 8.36),
              (2.20, 8.46)]
        g.merge(P.prism(ck, 0.11, bevel=0.016, segs=1, mat=SAND, axis='Y').move(0, y + (0.02 if y < 0 else -0.02), 0))
        ny = -1 if y < 0 else 1
        g.merge(rivets((2.32, y + ny * 0.036, 8.76), (xo - 0.18, y + ny * 0.036, zo + 0.0), 0.2, (0, ny, 0), 0.02, STEEL))
    a, d, n = slope_pts(2.08, 9.00, xo + 0.02, zo + 0.14)
    for t in (0.06, 0.52, 0.97):
        q = a + d * t + n * 0.02
        g.merge(cyl(0.04, y1 - y0 + 0.12, (0, 1, 0), (q.x, y0 - 0.06, q.z), 10, STEEL, 0.0))
    L = d.length
    if big:
        rows, cols, gap, hh = 2, 3, 0.05, (0.26, 0.32)
        kinds = [[SAND, SAND, BROWN], [SAND, BROWN, SAND]]
    else:
        rows, cols, gap, hh = 1, 2, 0.06, (0.34,)
        kinds = [[SAND, SAND]]
    bw = (L - 0.02) / rows - gap
    bd = (y1 - y0) / cols - gap
    for r in range(rows):
        for c in range(cols):
            q = a + d * ((r + 0.5) / rows) + n * 0.055
            y = y0 + (c + 0.5) * (y1 - y0) / cols
            g.merge(surf(brick(bw, bd, hh[r], kinds[r][c]), (q.x, y, q.z), (d.x, 0, d.z), n))
    for c in range(cols):                  # seat rails: the bricks sit on them, no daylight under the cassettes
        q = a + d * 0.5
        for o in (-0.27, 0.27):
            g.merge(surf(bx((L * 0.97, 0.10, 0.20), (0, 0, -0.03), BLACK, bev=0.0), (q.x, y0 + (c + 0.5 + o) * (y1 - y0) / cols, q.z), (d.x, 0, d.z), n))
    # hanging outer row
    zt = zo + 0.02
    oc = 3 if big else 2
    od = (y1 - y0) / oc - gap
    okinds = [BROWN, SAND, SAND] if big else [SAND, BROWN]
    for c in range(oc):
        y = y0 + (c + 0.5) * (y1 - y0) / oc
        g.merge(surf(brick(zt - zb, od, 0.27, okinds[c], ribs=False), (xo + 0.06, y, 0.5 * (zt + zb)), (0, 0, -1), (1, 0, 0.10)))
    if big:
        g.merge(K.strip((xo + 0.40, y0 + 0.95, zt - 0.10), (xo + 0.33, y0 + 0.95, zb + 0.10), 0.13, 0.03, (1, 0, 0.10), mat=TEAL))
    g.merge(tube([(xo - 0.06, y0 - 0.02, zb + 0.24), (xo + 0.02, y0 - 0.12, zb - 0.02), (xo + 0.02, y1 + 0.12, zb - 0.02),
                  (xo - 0.06, y1 + 0.02, zb + 0.24)], 0.04, 10, GUN, 0.1))
    if not big:                       # four discharger tubes on the short pauldron's front corner
        for i in range(4):
            q = (2.50 + i * 0.19, -0.92, 8.62 - i * 0.085)
            nn = V((0.22, -0.8, 0.55)).normalized()
            g.merge(cyl(0.075, 0.32, nn, q, 12, GUN, 0.0))
            g.merge(cyl(0.054, 0.02, nn, V(q) + nn * 0.32, 12, BROWN, 0.0))
        g.merge(bx((0.78, 0.12, 0.13), (2.79, -0.90, 8.48), GUN, bev=0.0, rot=(0, 24, 0)))
    # --- open upper-arm frame
    fr = Geo()
    L = L_UARM
    fr.merge(K.shell([(-0.34, -0.26, 0.26, -0.26, 0.26, 0.08), (-(L - 0.38), -0.22, 0.22, -0.24, 0.24, 0.07)], 'Z', bevel=0.012,
                     mat=BLACK))
    fr.merge(K.plate_world([(0.30, -0.34, -0.46), (0.30, 0.34, -0.46), (0.30, 0.28, -1.06), (0.30, -0.28, -1.06)], 0.08, mat=SAND,
                           normal_hint=(1, 0, 0), chamfer=0.08, bolts=1, bolt_r=0.017, bolt_spacing=0.24))
    fr.merge(K.plate_world([(-0.22, -0.34, -0.5), (0.22, -0.34, -0.5), (0.2, -0.32, -1.0), (-0.2, -0.32, -1.0)], 0.07, mat=SAND,
                           normal_hint=(0, -1, 0), chamfer=0.06))
    fr.merge(K.plate_world([(-0.24, 0.47, -0.42), (0.24, 0.47, -0.42), (0.22, 0.45, -1.0), (-0.22, 0.45, -1.0)], 0.07, mat=SAND,
                           normal_hint=(0, 1, 0), chamfer=0.07, bolts=1, bolt_r=0.017, bolt_spacing=0.24))
    for yy in (-0.44, 0.42):
        fr.merge(K.ram((0.04, yy * 0.8, -0.26), (0.04, yy * 0.8, -(L - 0.08)), r=0.085, frac=0.52, segs=20, up=(1, 0, 0), eyes=True))
    for x, sg in ((-0.38, -1), (0.38, 1)):
        fr.merge(cheek((x, 0.0, -L), sg, 0.38, 0.09, strap_to=(0.0, -(L - 0.5)), strap_w=0.44, bolts=4, lite=True))
    fr.merge(hose([(-0.26, 0.2, -0.3), (-0.42, 0.34, -0.75), (-0.36, 0.26, -1.2)], 0.036))
    g.merge(fr.transform(seg_frame(SHOULDER, ELBOW)))
    if side == 'R':
        g.mirror('X')
    return g


def build_forearm(side):
    g = Geo()
    g.merge(K.drum((0, 0, 0), (1, 0, 0), 0.38, 0.66, mat=BLACK, hub=False, segs=28))
    c = (0.12, 0.12, 0.2, 0.2)
    g.merge(K.shell([(-0.28, -0.32, 0.32, -0.32, 0.32, 0.08), (-1.66, -0.30, 0.30, -0.30, 0.30, 0.08)], 'Y', bevel=0.012, mat=BLACK))
    xi = 0.42 if side == 'L' else 0.54      # slim inner face on the shield arm: clears the torso in the lunge
    fa = K.shell([(-0.36, -min(xi, 0.46), 0.46, -0.36, 0.44, c), (-0.72, -xi, 0.54, -0.42, 0.52, c),
                  (-1.20, -min(xi, 0.52), 0.52, -0.42, 0.50, c)], 'Y', bevel=0.018, mat=SAND)
    K.grooves(fa, [(1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 0, -1)], (0, -0.62, 0), (0, 1, 0), gap=0.02, depth=0.018)
    g.merge(fa)
    cf = K.shell([(-1.28, -min(xi, 0.48), 0.48, -0.40, 0.46, 0.14), (-1.60, -0.42, 0.42, -0.36, 0.40, 0.12)], 'Y', bevel=0.014, mat=SAND)
    g.merge(cf)
    g.merge(K.plate_world([(-0.32, -0.5, 0.505), (0.32, -0.5, 0.505), (0.30, -1.16, 0.495), (-0.30, -1.16, 0.495)], 0.06,
                          mat=BROWN if side == 'R' else SAND, normal_hint=(0, 0, 1), chamfer=0.07, bolts=1, bolt_r=0.017,
                          bolt_spacing=0.3))
    g.merge(hose([(-0.40, 0.0, -0.18), (-xi - 0.06, -0.5, -0.2), (-xi - 0.06, -1.2, -0.2), (-0.36, -1.7, -0.14)], 0.036))
    if side == 'L':
        # shield carrier: two clamp arms with a slide block (the shield itself hangs on weapon_L)
        for y in (-0.62, -1.36):
            g.merge(bx((0.34, 0.2, 0.3), (0.62, y, 0.02), GUN, ch=0.05, axes='Y'))
            g.merge(cyl(0.09, 0.26, (0, 0, 1), (0.74, y, -0.11), 14, STEEL))
    else:
        g.merge(tube([(0.50, -0.42, 0.16), (0.70, -0.5, 0.16), (0.70, -1.46, 0.14), (0.44, -1.56, 0.14)], 0.034, 10, GUN, 0.08))
        g.merge(K.plate_world([(0.56, -0.48, -0.26), (0.56, -0.48, 0.3), (0.54, -1.14, 0.28), (0.54, -1.14, -0.26)], 0.06, mat=SAND,
                              normal_hint=(1, 0, 0), chamfer=0.07, bolts=1, bolt_r=0.017, bolt_spacing=0.24))
    return g


def build_hand():
    """Mitten-like armoured fist: knuckle shield, four square fingers, thumb (forearm-local)."""
    g = Geo()
    wy = -L_FARM
    g.merge(cyl(0.2, 0.52, (1, 0, 0), (-0.26, wy, 0), 20, STEEL))
    g.merge(bx((0.46, 0.46, 0.5), (0, wy - 0.28, -0.04), BLACK, ch=0.07, axes='X', bev=0.014))
    g.merge(K.plate_world([(-0.24, wy - 0.1, 0.22), (0.24, wy - 0.1, 0.22), (0.24, wy - 0.58, 0.17), (-0.24, wy - 0.58, 0.17)], 0.07,
                          mat=SAND, normal_hint=(0, 0, 1), chamfer=0.06, bolts=1, bolt_r=0.016, bolt_spacing=0.2))
    for i in range(4):
        x = -0.18 + i * 0.12
        g.merge(bx((0.105, 0.22, 0.15), (x, wy - 0.6, 0.02), GUN, ch=0.025, axes='X', bev=0.0))
        g.merge(bx((0.105, 0.14, 0.24), (x, wy - 0.72, -0.14), SAND, ch=0.025, axes='X', bev=0.0, rot=(-8, 0, 0)))
        g.merge(bx((0.1, 0.2, 0.11), (x, wy - 0.62, -0.30), GUN, ch=0.022, axes='X', bev=0.0, rot=(14, 0, 0)))
    g.merge(bx((0.15, 0.3, 0.14), (-0.27, wy - 0.42, -0.16), GUN, ch=0.03, axes='Y', bev=0.0, rot=(0, 0, 22)))
    return g


# ============================================================================ shield + pulse-blade tooth (L)
SH_YAW, SH_TILT = 40.0, -20.0
SH_C = V((3.66, -1.44, 5.70))
SHW, SHZ0, SHZ1 = 1.0, -1.72, 1.90       # half width, bottom and top (shield-local)


def shield_matrix():
    return T(SH_C) @ Rot(rad(SH_TILT), 4, 'X') @ Rot(rad(SH_YAW), 4, 'Z')


def build_shield():
    """GP-3 'GATEKEEPER': two sliding cast leaves (the lower one runs behind the upper) between two channel
    rails, hexagonal casting ribs, a viewing slot, and the PB-7 emitter as a slanted gate cutter under the edge.
    Authored: X = width, Z = long axis, front = -Y."""
    g = Geo()
    # lower leaf (behind), upper leaf (in front): chamfered octagons, uneven shoulders
    lo = [(-0.66, SHZ0), (0.66, SHZ0), (0.96, SHZ0 + 0.52), (0.96, 0.30), (-0.96, 0.30), (-0.96, SHZ0 + 0.52)]
    up = [(-SHW, -0.20), (-SHW + 0.16, -0.38), (SHW - 0.16, -0.38), (SHW, -0.20), (SHW, 1.24), (0.52, SHZ1), (-0.36, SHZ1),
          (-SHW, 1.54)]
    g.merge(P.prism(lo, 0.11, bevel=0.014, segs=1, mat=SAND, axis='Y').move(0, 0.10, 0))
    ul = P.prism(up, 0.12, bevel=0.016, segs=1, mat=SAND, axis='Y')
    ul.boolean(bx((0.86, 0.4, 0.13), (-0.06, 0, 1.02), GUN, bev=0.0))
    g.merge(ul.move(0, -0.06, 0))
    # viewing slot: frame + armoured glass block
    for z in (0.93, 1.11):
        g.merge(bx((1.02, 0.07, 0.05), (-0.06, -0.14, z), GUN, bev=0.006))
    for x in (-0.56, 0.44):
        g.merge(bx((0.05, 0.07, 0.23), (x, -0.14, 1.02), GUN, bev=0.0))
    g.merge(bx((0.9, 0.05, 0.16), (-0.06, 0.0, 1.02), 'glass', bev=0.0))
    # hexagonal casting ribs: a honeycomb on each leaf, broken where plates cover it
    r = 0.225
    dz, dx = r * math.sqrt(3), r * 1.5
    for leaf, yy, zlo, zhi, inset in ((lo, 0.045, SHZ0 + 0.02, -0.40, 0.03), (up, -0.12, -0.36, 0.84, 0.03)):
        poly = P.offset_poly(leaf, inset) if P.poly_area(leaf) > 0 else P.offset_poly(list(reversed(leaf)), inset)
        for i in range(-4, 5):
            for j in range(-10, 10):
                x, z = i * dx, j * dz + (dz / 2 if i % 2 else 0) - 0.02
                if z - r * 0.87 < zlo or z + r * 0.87 > zhi:
                    continue
                hx_ = [(x + r * math.cos(rad(60 * k)), z + r * math.sin(rad(60 * k))) for k in range(6)]
                if all(K._pip(q, poly) for q in hx_):
                    g.merge(hexrib(x, z, r + 0.022, 0.05, 0.055, yy, SAND))
    # rails (channels) at both sides carrying the leaves, with stop blocks and cam latches
    for s in (1, -1):
        g.merge(bx((0.13, 0.28, 2.7), (s * 1.02, 0.06, -0.28), GUN, ch=0.03, axes='Z'))
        for z in (-1.4, -0.52, 0.34, 0.90):
            g.merge(bx((0.17, 0.3, 0.13), (s * 1.02, 0.05, z), BLACK, ch=0.025, axes='Z'))
            g.merge(P.bolt(0.03, 'hex', STEEL).rotate((90, 0, 0)).move(s * 1.02, -0.1, z))
    # brown repair plate and brow bar on the upper leaf; teal unit stripe
    g.merge(K.plate_world([(-0.84, -0.12, 1.24), (0.80, -0.12, 1.24), (0.46, -0.12, 1.80), (-0.32, -0.12, 1.80), (-0.84, -0.12, 1.54)],
                          0.05, mat=BROWN, normal_hint=(0, -1, 0), chamfer=0.03, bolts=1, bolt_r=0.022, bolt_spacing=0.24))
    g.merge(K.strip((0.76, -0.175, -0.24), (0.76, -0.175, 0.84), 0.12, 0.012, (0, -1, 0), mat=TEAL))
    # back: spine beam, cross ribs, a ram that slides the leaves, clamp plate toward the forearm
    g.merge(bx((0.34, 0.2, 2.6), (-0.05, 0.24, -0.1), BLACK, ch=0.05, axes='Z'))
    for z in (-1.2, -0.55, 0.45, 1.3):
        g.merge(bx((1.84, 0.1, 0.2), (0, 0.21, z), SAND, ch=0.03, axes='X'))
    g.merge(K.ram((0.36, 0.28, -1.1), (0.36, 0.28, 0.42), r=0.07, frac=0.55, segs=16, eyes=True, up=(1, 0, 0)))
    g.merge(hose([(-0.3, 0.26, 0.9), (-0.42, 0.34, 0.2), (-0.4, 0.3, -0.8), (-0.14, 0.24, -1.4)], 0.034))
    # ---- gate cutter: a slab nearly as wide as the lower leaf with ONE slanted single-bevel edge in bright steel,
    # the PB-7 pulse line runs along it; black guide channels carry it up over the leaf
    zt = SHZ0 - 0.10
    g.merge(bx((1.36, 0.38, 0.24), (0, 0.10, SHZ0 + 0.0), BLACK, ch=0.06, axes='X', bev=0.012))
    e0, e1 = V((CUT[0][0], 0, CUT[0][1])), V((CUT[1][0], 0, CUT[1][1]))     # cutting edge, long end first (leading side)
    up_ = 0.27                                                             # bevel height
    g.merge(P.prism([(-0.60, zt), (0.60, zt), (e1.x, e1.z + up_), (e0.x, e0.z + up_)], 0.19, bevel=0.012, segs=1, mat=GUN,
                    axis='Y').move(0, 0.08, 0))
    yf, yb = -0.013, 0.173
    v = [(e0.x, yf, e0.z + up_), (e1.x, yf, e1.z + up_), (e1.x, yb, e1.z + up_), (e0.x, yb, e0.z + up_),
         (e0.x + 0.02, yb - 0.035, e0.z), (e1.x - 0.02, yb - 0.035, e1.z), (e1.x - 0.02, yb, e1.z), (e0.x + 0.02, yb, e0.z)]
    g.merge(Geo.from_pydata(v, [(0, 1, 5, 4), (4, 5, 6, 7), (7, 6, 2, 3), (0, 4, 7, 3), (1, 2, 6, 5), (0, 3, 2, 1)], 'edge_steel').fix_normals())
    ed = e1 - e0
    ang = math.degrees(math.atan2(ed.z, ed.x))
    mid = (e0 + e1) * 0.5
    for y in (-0.022, 0.182):
        g.merge(bx((ed.length - 0.10, 0.03, 0.055), (0, 0, 0), 'blade_lens', bev=0.0, rot=(0, -ang, 0)).move(mid.x, y, mid.z + up_ + 0.07))
    for x in (-0.36, 0.30):                 # lightening slots + shear bolts in the slab
        g.merge(bx((0.30, 0.02, 0.09), (x, -0.018, zt - 0.17), BLACK, bev=0.0))
    for x in (-0.50, 0.50):                 # guide channels over the lower leaf
        g.merge(bx((0.15, 0.13, 0.80), (x, 0.0, SHZ0 + 0.40), BLACK, ch=0.03, axes='Z'))
        g.merge(bx((0.06, 0.03, 0.66), (x, -0.07, SHZ0 + 0.40), STEEL, bev=0.0))
    g.merge(bx((0.74, 0.04, 0.10), (0, -0.095, SHZ0 + 0.0), 'hazard', bev=0.0))
    return g


CUT = ((-0.60, SHZ0 - 1.30), (0.60, SHZ0 - 0.70))        # (x, z) ends of the cutting edge
BLADE_TIP = V((-0.12, 0.08, SHZ0 - 1.08))


# ============================================================================ rifle (R; authored on +X, mirrored)
GRIP = V((0.02, -L_FARM - 0.52, -0.06))
BORE_Z = -0.66
RIFLE_TIP = -3.16


def build_rifle():
    """RF-21 'DUNEHAMMER' bullpup: hung from a top grip, body and side drum behind the hand under the
    forearm, slab hand guard, square muzzle brake, folded bipod. Origin = fist centre, bore along -Y."""
    g = Geo()
    c = (0.10, 0.10, 0.12, 0.12)
    rec = K.shell([(1.62, -0.22, 0.26, -1.02, -0.50, c), (1.30, -0.27, 0.33, -1.14, -0.48, c), (0.10, -0.27, 0.33, -1.14, -0.46, c),
                   (-0.34, -0.27, 0.33, -1.02, -0.36, c), (-0.86, -0.29, 0.29, -0.96, -0.36, c)], 'Y', bevel=0.016, mat=SAND)
    K.grooves(rec, [(1, 0, 0), (-1, 0, 0)], (0, 0.16, 0), (0, 1, 0), gap=0.02, depth=0.016)
    g.merge(rec)
    g.merge(bx((0.56, 0.14, 0.66), (0, 1.67, -0.78), RUBBER, ch=0.05, axes='Y'))
    # black under-chassis with a trigger-less service hatch
    g.merge(bx((0.46, 1.5, 0.16), (0, 0.42, -1.17), BLACK, ch=0.04, axes='Y'))
    # top grip bridge around the fist
    for y in (0.26, -0.40):
        g.merge(bx((0.24, 0.16, 0.52), (0, y, -0.22), BLACK, ch=0.03, axes='Z'))
    g.merge(bx((0.16, 0.72, 0.13), (0, -0.07, -0.06), GUN, ch=0.03, axes='Y'))
    # side drum flat on the outer flank: thick two-shell can, open window with amber-tipped rounds, belt chute
    DC = V((0.34, 0.72, -1.02))
    dr = P.banded_cylinder([(0.06, 0.53, GUN), (0.13, 0.60), (0.06, 0.565, GUN), (0.15, 0.60), (0.05, 0.53, GUN)], segs=40, step=0.0,
                           mat=BROWN)
    g.merge(dr.align((1, 0, 0), loc=DC))
    xf = DC.x + 0.45
    arc = [rad(t) for t in range(-150, -29, 20)]     # lower front sector (Y, Z)
    wy = lambda t, q: (DC.y + q * math.cos(t), DC.z + q * math.sin(t))
    for a0, a1 in ((rad(25), rad(155)), (rad(205), rad(335))):
        ts = [a0 + (a1 - a0) * k / 8 for k in range(9)]
        g.merge(P.prism([wy(t, 0.48) for t in ts] + [wy(t, 0.24) for t in reversed(ts)], 0.03, bevel=0.0, segs=1, mat=RUBBER, axis='X').move(xf + 0.004, 0, 0))
        for k in range(5):
            y, z = wy(a0 + (a1 - a0) * (k + 0.5) / 5, 0.36)
            g.merge(cyl(0.070, 0.045, (1, 0, 0), (xf, y, z), 12, STEEL, 0.0))
            g.merge(P.cone(0.052, 0.018, 0.06, 12, bevel=0.0, bsegs=1, mat='amber_paint').align((1, 0, 0), loc=(xf + 0.045, y, z)))
    g.merge(P.banded_cylinder([(0.05, 0.20, GUN), (0.05, 0.14, STEEL)], segs=20, step=0.0, mat=GUN).align((1, 0, 0), loc=(xf, DC.y, DC.z)))
    g.merge(bx((0.06, 0.34, 0.07), (xf + 0.12, DC.y, DC.z), GUN, bev=0.0))
    for a_ in range(6):
        g.merge(bx((0.42, 0.06, 0.035), (0, 0, 0), GUN, bev=0.0).transform(T((DC.x + 0.23, DC.y, DC.z)) @ Rot(rad(a_ * 60 + 30), 4, 'X') @ T((0, 0, 0.60))))
    # belt chute: linked rounds bend from the drum's front into the receiver
    ch = [V((0.62, 0.20, -0.86)), V((0.62, 0.02, -0.72)), V((0.56, -0.12, -0.64)), V((0.44, -0.22, -0.62)), V((0.33, -0.28, -0.62))]
    g.merge(P.sweep([V((0.60, 0.30, -1.0))] + ch, 0.115, 8, mat=RUBBER, subdiv=2))
    for k, q in enumerate(ch):
        dd = (ch[min(k + 1, 4)] - ch[max(k - 1, 0)]).normalized()
        g.merge(P.ring(0.145, 0.10, 0.06, 12, bevel=0.0, bsegs=1, mat=STEEL if k % 2 else GUN, z0=-0.03).align(dd, up=(0, 0, 1), loc=q))
    # cheek plates, ejection port, charging rail
    g.merge(K.plate_world([(-0.275, 1.2, -1.06), (-0.275, 1.2, -0.58), (-0.275, 0.2, -0.56), (-0.275, 0.2, -1.04)], 0.06, mat=BROWN,
                          normal_hint=(-1, 0, 0), chamfer=0.07, bolts=1, bolt_r=0.018, bolt_spacing=0.24))
    g.merge(bx((0.05, 0.42, 0.16), (-0.265, -0.24, -0.62), GUN, bev=0.006))
    # slab hand guard with cooling slots over the barrel, black belly
    g.merge(bx((0.56, 1.02, 0.44), (0, -1.36, BORE_Z + 0.05), SAND, ch=0.10, axes='Y', bev=0.014))
    g.merge(bx((0.46, 1.06, 0.26), (0, -1.36, BORE_Z - 0.22), BLACK, ch=0.07, axes='Y', bev=0.01))
    for i in range(4):
        y = -1.02 - i * 0.23
        for s in (-1, 1):
            g.merge(bx((0.03, 0.13, 0.15), (s * 0.276, y, BORE_Z + 0.04), GUN, bev=0.0))
    g.merge(K.strip((0.0, -0.94, BORE_Z + 0.27), (0.0, -1.84, BORE_Z + 0.27), 0.18, 0.05, (0, 0, 1), mat=GUN))
    g.merge(bx((0.62, 0.12, 0.62), (0, -1.90, BORE_Z - 0.02), GUN, ch=0.12, axes='Y'))
    g.merge(bx((0.585, 0.09, 0.465), (0, -1.72, BORE_Z + 0.05), TEAL, ch=0.105, axes='Y', bev=0.0))
    # vented black barrel shroud, steel recoil sleeve
    g.merge(cyl(0.12, 1.0, (0, -1, 0), (0, -1.9, BORE_Z), 24, GUN))
    g.merge(P.banded_cylinder([(0.10, 0.225, GUN), (0.42, 0.20, BLACK), (0.09, 0.225, GUN)], segs=24, step=0.0, mat=BLACK)
            .align((0, -1, 0), loc=(0, -1.92, BORE_Z)))
    for a_ in range(6):
        for y in (-2.12, -2.32):
            g.merge(bx((0.07, 0.13, 0.02), (0, 0, 0), STEEL, bev=0.0).transform(T((0, y, BORE_Z)) @ Rot(rad(a_ * 60), 4, 'Y') @ T((0, 0, 0.198))))
    g.merge(P.ring(0.165, 0.11, 0.13, 24, bevel=0.0, bsegs=1, mat=STEEL, z0=0.0).align((0, -1, 0), loc=(0, -2.53, BORE_Z)))
    # square muzzle brake
    mb = bx((0.54, 0.52, 0.50), (0, -2.90, BORE_Z), GUN, ch=0.05, axes='Y', bev=0.014)
    for k in range(3):
        mb.boolean(bx((0.8, 0.075, 0.27), (0, -2.76 - k * 0.145, BORE_Z), GUN, bev=0.0))
    mb.boolean(P.cylinder(0.10, 0.7, 20, bevel=0.0, mat=GUN).align((0, -1, 0), loc=(0, -2.98, BORE_Z)))
    g.merge(mb)
    # folded bipod under the guard
    g.merge(bx((0.34, 0.12, 0.1), (0, -1.98, BORE_Z - 0.36), GUN, bev=0.0))
    for s in (-1, 1):
        g.merge(cyl(0.035, 0.62, (0, 1, 0.02), (s * 0.16, -1.98, BORE_Z - 0.40), 10, STEEL, 0.0))
        g.merge(cyl(0.048, 0.5, (0, 1, 0.02), (s * 0.16, -1.42, BORE_Z - 0.39), 10, GUN, 0.0))
        g.merge(bx((0.14, 0.05, 0.12), (s * 0.16, -0.9, BORE_Z - 0.38), GUN, bev=0.0))
    # sensor block ahead of the hand
    g.merge(bx((0.26, 0.46, 0.2), (0, -0.78, -0.24), BLACK, ch=0.05, axes='Y'))
    g.merge(cyl(0.065, 0.03, (0, -1, 0), (0.0, -1.0, -0.23), 16, 'glass', 0.0))
    g.merge(tube([(-0.17, -0.52, -0.36), (-0.17, -0.52, -0.1), (-0.17, -1.04, -0.1), (-0.17, -1.04, -0.42)], 0.02, 8, GUN, 0.04))
    return g


# ============================================================================ launcher (back L)
def build_launcher():
    """DR-6 'CISTERN': six cells in a cast drum, half sunk into a box breech with a counterweight."""
    loc = Geo()
    c = (0.07, 0.07, 0.10, 0.10)
    loc.merge(K.shell([(-0.34, -0.53, 0.53, -0.44, 0.44, c), (-0.24, -0.555, 0.555, -0.46, 0.46, c), (1.00, -0.555, 0.555, -0.46, 0.46, c),
                       (1.20, -0.46, 0.46, -0.36, 0.38, c)], 'Y', bevel=0.016, mat=SAND))
    # short length of the drum between the box and the shutter frame, with its index pawls
    dr = P.banded_cylinder([(0.10, 0.44, GUN), (0.18, 0.475), (0.05, 0.44, GUN), (0.13, 0.475)], segs=36, step=0.0, mat=BROWN)
    loc.merge(dr.align((0, -1, 0), loc=(0, -0.30, 0.0)))
    # square blast-shutter frame + half-open lid: breaks the round face into a weapon box
    yf = -0.90
    fr = P.prism([(-0.56, -0.40), (-0.50, -0.46), (0.50, -0.46), (0.56, -0.40), (0.56, 0.40), (0.50, 0.46), (-0.50, 0.46), (-0.56, 0.40)], 0.20,
                 bevel=0.014, segs=1, mat=SAND, axis='Y').move(0, -0.84, 0)
    fr.boolean(P.cylinder(0.425, 0.6, 32, bevel=0.0, mat=GUN).align((0, -1, 0), loc=(0, -0.84, 0)))
    loc.merge(fr)
    loc.merge(cyl(0.43, 0.10, (0, -1, 0), (0, -0.76, 0), 32, GUN, 0.0))
    lid = P.prism([(-0.52, 0.0), (0.52, 0.0), (0.52, 0.30), (0.40, 0.42), (-0.40, 0.42), (-0.52, 0.30)], 0.06, bevel=0.010, segs=1, mat=BROWN, axis='Y')
    for x in (-0.3, 0.3):
        lid.merge(bx((0.07, 0.05, 0.36), (x, -0.04, 0.18), GUN, bev=0.0))
    loc.merge(lid.transform(T((0, -0.94, 0.49)) @ Rot(rad(68), 4, 'X')))
    loc.merge(hinge((-0.44, -0.94, 0.485), (0.44, -0.94, 0.485), 0.04))
    for x in (-0.40, 0.40):
        loc.merge(cyl(0.022, 0.30, (0, -0.55, 0.60), (x, -0.80, 0.46), 8, STEEL, 0.0))
        loc.merge(latch((x * 0.9, -0.945, -0.425), (0, -1, 0), s=0.8))
    yc = -0.86
    loc.merge(cyl(0.10, 0.06, (0, -1, 0), (0, yc, 0), 16, STEEL))
    for i in range(6):
        a_ = rad(60 * i + 30)
        x, z = 0.285 * math.cos(a_), 0.285 * math.sin(a_)
        loc.merge(P.ring(0.137, 0.108, 0.07, 16, bevel=0.0, bsegs=1, mat=STEEL, z0=0.0).align((0, -1, 0), loc=(x, yc, z)))
        loc.merge(cyl(0.110, 0.012, (0, -1, 0), (x, yc, z), 16, BLACK, 0.0))
        loc.merge(P.cone(0.092, 0.025, 0.07, 12, bevel=0.0, bsegs=1, mat='amber_paint').align((0, -1, 0), loc=(x, yc - 0.012, z)))
    # tie bars from the box to the frame at the four corners, side plate, ribs, roof plate
    for x in (-0.50, 0.50):
        for z in (-0.38, 0.38):
            loc.merge(cyl(0.035, 0.46, (0, -1, 0), (x, -0.30, z), 10, GUN, 0.0))
    for s_ in (1, -1):
        loc.merge(K.plate_world([(s_ * 0.56, 0.26, -0.30), (s_ * 0.56, 0.90, -0.30), (s_ * 0.56, 0.90, 0.30), (s_ * 0.56, 0.26, 0.30)], 0.05, mat=BROWN,
                                normal_hint=(s_, 0, 0), chamfer=0.07, bolts=1, bolt_r=0.02, bolt_spacing=0.26))
        for y in (-0.10, 1.00):
            loc.merge(bx((0.05, 0.08, 0.80), (s_ * 0.57, y, 0), SAND, bev=0.0))
    loc.merge(K.plate_world([(-0.40, 0.0, 0.46), (0.40, 0.0, 0.46), (0.40, 0.90, 0.46), (-0.40, 0.90, 0.46)], 0.045, mat=SAND, normal_hint=(0, 0, 1), chamfer=0.08))
    loc.merge(K.strip((-0.22, 0.04, 0.505), (-0.22, 0.86, 0.505), 0.14, 0.012, (0, 0, 1), mat=TEAL))
    gr = P.grille(0.62, 0.42, bars=4, bar_r=0.02, frame=0.05, depth=0.05, mat=BLACK, horizontal=True)
    loc.merge(gr.rotate((-90, 0, 0)).move(0, 1.215, 0.05))
    loc.merge(K.strip((-0.38, 1.208, -0.26), (0.38, 1.208, -0.26), 0.10, 0.02, (0, 1, 0), mat=TEAL))
    loc.merge(cyl(0.09, 1.16, (1, 0, 0), (-0.58, 0, -0.25), 16, STEEL))
    return loc.transform(launcher_mat())


def launcher_pt(p):
    return launcher_mat() @ V(p)


# ============================================================================ howitzer (back R)
HOW_ELEV = -4.0      # + = nose down


def how_pt(p):
    return T(HOW_MOUNT) @ Rot(rad(HOW_ELEV), 4, 'X') @ V(p)


def build_howitzer():
    """HZ-105 'STUMP': short fat barrel on a recoil cradle with two recuperators above and a sliding breech."""
    g = Geo()
    zb = 0.24
    # cradle trough + slides
    g.merge(K.shell([(1.0, -0.30, 0.30, -0.14, 0.10, 0.06), (-1.14, -0.27, 0.27, -0.10, 0.08, 0.06)], 'Y', bevel=0.012, mat=BLACK))
    for s in (-1, 1):
        g.merge(bx((0.09, 2.12, 0.12), (s * 0.31, -0.05, 0.08), GUN, bev=0.008))
        g.merge(cyl(0.085, 1.1, (0, -1, 0), (s * 0.2, 0.30, zb + 0.40), 16, SAND))
        g.merge(cyl(0.05, 0.62, (0, -1, 0), (s * 0.2, -0.72, zb + 0.40), 12, CHROME, 0.0))
    g.merge(bx((0.62, 0.12, 0.24), (0, -1.30, zb + 0.34), GUN, ch=0.05, axes='Y'))
    g.merge(bx((0.6, 0.12, 0.22), (0, 0.30, zb + 0.36), GUN, ch=0.05, axes='Y'))
    g.merge(cyl(0.12, 0.72, (1, 0, 0), (-0.36, 0, 0), 18, STEEL))
    # breech block + counterweight
    g.merge(K.shell([(0.24, -0.34, 0.34, -0.06, 0.58, 0.1), (0.86, -0.36, 0.36, -0.08, 0.60, 0.12), (1.20, -0.26, 0.26, 0.0, 0.50, 0.1)],
                    'Y', bevel=0.016, mat=SAND))
    g.merge(bx((0.5, 0.16, 0.36), (0, 1.24, zb), GUN, ch=0.05, axes='Y'))
    g.merge(cyl(0.05, 0.5, (0.3, 0.2, 1), (-0.28, 0.98, zb + 0.18), 10, STEEL))
    g.merge(K.plate_world([(-0.355, 0.34, 0.02), (-0.355, 0.34, 0.5), (-0.365, 0.82, 0.52), (-0.365, 0.82, 0.0)], 0.05, mat=BROWN,
                          normal_hint=(-1, 0, 0), chamfer=0.07, bolts=1, bolt_r=0.02, bolt_spacing=0.24))
    # barrel: thick stepped tube, thermal sleeve, slab muzzle collar
    br = P.banded_cylinder([(0.30, 0.30, GUN), (0.70, 0.27), (0.08, 0.30, GUN), (0.44, 0.255), (0.30, 0.225, GUN)], segs=32, step=0.0,
                           mat=SAND)
    g.merge(br.align((0, -1, 0), loc=(0, 0.26, zb)))
    mz = P.banded_cylinder([(0.10, 0.31, GUN), (0.22, 0.36), (0.07, 0.31, GUN)], segs=28, step=0.0, mat=BLACK)
    mz.align((0, -1, 0), loc=(0, -1.54, zb))
    mz.boolean(P.cylinder(0.185, 0.8, 24, bevel=0.0, mat=GUN).align((0, -1, 0), loc=(0, -1.92, zb)))
    g.merge(mz)
    g.merge(P.ring(0.262, 0.2, 0.07, 28, bevel=0.0, bsegs=1, mat=TEAL, z0=0.0).align((0, -1, 0), loc=(0, -1.16, zb)))
    # elevation ram
    g.merge(K.ram((0, 0.42, -0.30), (0, -0.62, -0.14), r=0.075, frac=0.55, segs=16, up=(1, 0, 0)))
    g.transform(T(HOW_MOUNT) @ Rot(rad(HOW_ELEV), 4, 'X'))
    return g


HOW_TIP = V((0, -1.96, 0.24))


# ============================================================================ back pack
def filter_drum(r=0.36, h=1.05):
    """Sand-filter intake: perforated basket between end rings, clamp straps, rain cap on three posts."""
    bands = [(0.07, r, GUN)]
    n = 5
    for i in range(n):
        bands += [((h - 0.14) / n * 0.55, r * 0.93, SAND), ((h - 0.14) / n * 0.45, r * 0.82, BLACK)]
    bands += [(0.07, r, GUN)]
    g = P.banded_cylinder(bands, segs=26, step=0.0, mat=SAND)
    for i in range(6):
        g.merge(bx((0.05, 0.035, h - 0.1), (0, 0, 0), GUN, bev=0.0).transform(Rot(rad(60 * i), 4, 'Z') @ T((r * 0.95, 0, h / 2))))
    g.merge(P.banded_cylinder([(0.09, r * 0.62, BLACK), (0.05, r * 1.06), (0.07, r * 0.8)], segs=26, step=0.012, mat=SAND).move(0, 0, h))
    g.merge(P.bolt_circle((0, 0, h + 0.21), (0, 0, 1), r * 0.55, 6, r=0.02))
    return g


def build_backpack():
    g = Geo()
    c = (0.16, 0.16, 0.24, 0.24)
    pk = K.shell([(6.42, -0.92, 0.92, 0.86, 1.84, c), (6.80, -1.12, 1.12, 0.90, 2.02, c), (7.42, -1.12, 1.12, 0.94, 1.96, c),
                  (7.72, -0.96, 0.96, 0.94, 1.70, c)], 'Z', bevel=0.02, mat=SAND)
    K.grooves(pk, [(0, 1, 0), (1, 0, 0), (-1, 0, 0)], (0, 0, 7.14), (0, 0, 1), gap=0.022, depth=0.02)
    g.merge(pk)
    # exhaust block with fins between the main bells
    g.merge(K.shell([(6.26, -0.30, 0.30, 1.7, 2.24, 0.06), (7.02, -0.34, 0.34, 1.8, 2.22, 0.06)], 'Z', bevel=0.012, mat=BLACK))
    for i in range(6):
        g.merge(bx((0.03, 0.16, 0.66), (-0.2 + i * 0.08, 2.26, 6.62), STEEL, bev=0.0))
    # filter drums on their manifold
    g.merge(bx((1.5, 0.62, 0.2), (0, 1.46, 7.80), BLACK, ch=0.06, axes='Z'))
    for x, h in ((0.43, 1.08), (-0.43, 0.90)):
        g.merge(filter_drum(0.41, h).move(x, 1.50, 7.88))
        g.merge(P.ring(0.445, 0.36, 0.10, 30, bevel=0.0, bsegs=1, mat=TEAL if x > 0 else SAND, z0=0.0).move(x, 1.50, 7.88 + h * 0.46))
        g.merge(tube([(x * 0.98, 1.2, 8.2), (x * 0.98, 0.94, 8.26)], 0.12, 14, GUN, 0.05))
    g.merge(tube([(-0.84, 1.16, 7.9), (-0.84, 1.98, 7.96), (0.84, 1.98, 7.96), (0.84, 1.16, 7.9)], 0.04, 10, GUN, 0.12))
    # jerry-can racks (two cans left, one can + rolled tarp right)
    for x, m in ((0.96, SAND), (1.28, BROWN)):
        g.merge(jerry(0.42, 0.28, 0.66, m, x > 1.1).rotate((0, 0, 90)).move(x + 0.02, 1.36, 7.62))
    g.merge(jerry(0.42, 0.28, 0.66, BROWN, True).rotate((0, 0, 90)).move(-1.00, 1.36, 7.62))
    g.merge(tarp((-1.38, 0.98, 7.86), (-1.38, 1.74, 7.86), 0.17, 2))
    for s in (1, -1):
        g.merge(bx((0.84, 0.62, 0.07), (s * 1.14, 1.36, 7.58), GUN, bev=0.0))
        g.merge(tube([(s * 0.78, 1.66, 7.60), (s * 0.78, 1.66, 7.98), (s * 1.52, 1.66, 7.98), (s * 1.52, 1.10, 7.98), (s * 1.52, 1.10, 7.60)],
                     0.026, 8, GUN, 0.05))
        # track links on the pack flanks, tool rack
        g.merge(surf(track(3, 0.44, 0.24), (s * 1.13, 1.44, 7.14), (0, 1, 0), (s, 0, 0)))
        g.merge(marker((s * 1.00, 1.97, 7.40), (0, 1, 0.2), 'amber', 0.05))
    # one large pale plate between the filter drums and the bells: the unit numeral for the chase camera
    g.merge(K.plate_world([(-0.80, 2.10, 7.04), (0.80, 2.10, 7.04), (0.86, 2.00, 7.80), (-0.86, 2.00, 7.80)], 0.09, mat=SAND, normal_hint=(0, 1, 0),
                          chamfer=0.12, bolts=1, bolt_r=0.024, bolt_spacing=0.36))
    for x in (-0.6, 0.6):
        g.merge(bx((0.14, 0.36, 0.10), (x, 1.90, 7.64), GUN, bev=0.0))
        g.merge(bx((0.14, 0.20, 0.10), (x, 2.02, 7.16), GUN, bev=0.0))
    g.merge(K.strip((0.60, 2.185, 7.16), (0.64, 2.108, 7.70), 0.12, 0.014, (0, 1, 0.13), mat=TEAL))
    return g


def build_sidepod(s):
    x = s * SIDEBOOST.x
    g = K.shell([(6.52, x - 0.24, x + 0.24, 0.98, 1.60, 0.07), (7.14, x - 0.28, x + 0.28, 0.94, 1.68, 0.09)], 'Z', bevel=0.014, mat=SAND)
    g.merge(bx((0.3, 0.4, 0.2), (s * (SIDEBOOST.x - 0.36), 1.26, 6.86), GUN))
    g.merge(bx((0.05, 0.5, 0.3), (x + s * 0.27, 1.3, 6.98), BLACK, bev=0.006))
    return g


# ============================================================================ legs
def build_thigh(side):
    """Strong thigh: black frame, thick front slab in two stacked plates, outer kit (L: bin, R: track links)."""
    g = Geo()
    L = L_THIGH
    g.merge(K.drum((0, 0, 0), (1, 0, 0), 0.48, 0.98, mat=BLACK, hub=False, segs=32))
    g.merge(bx((0.66, 0.52, L - 0.56), (0, 0.10, -L / 2), BLACK, ch=0.08, axes='Z', bev=0.014))
    # heavy wedge: bulges outward (+X) and forward, tapers into the black knee
    sec = [(-(L - 0.36), -0.46, 0.50, -0.50, 0.22, 0.13), (-(L - 0.66), -0.60, 0.74, -0.74, 0.38, 0.18),
           (-0.62, -0.66, 0.87, -0.88, 0.48, 0.22), (-0.22, -0.54, 0.76, -0.64, 0.38, 0.18)]
    h = K.shell(sec, 'Z', bevel=0.02, mat=SAND)
    K.grooves(h, [(0, -1, 0), (1, 0, 0), (-1, 0, 0), (1, -1, 0), (-1, -1, 0)], (0, 0, -0.90), (0, 0, 1), gap=0.03, depth=0.026)
    g.merge(h)
    # applique slab, stepped knee guard
    g.merge(K.plate_world([(-0.40, -0.81, -0.36), (0.52, -0.81, -0.36), (0.56, -0.875, -0.84), (-0.44, -0.875, -0.84)], 0.09, mat=SAND,
                          normal_hint=(0, -1, 0), chamfer=0.09, bolts=1, bolt_r=0.022, bolt_spacing=0.28))
    g.merge(K.plate_world([(-0.38, -0.80, -0.97), (0.48, -0.80, -0.97), (0.38, -0.655, -1.28), (-0.34, -0.655, -1.28)], 0.06,
                          mat=BROWN if side == 'L' else SAND, normal_hint=(0, -1, 0), chamfer=0.07))
    # outer kit
    if side == 'L':
        b = stow_bin((0.60, 0.17, 0.58), SAND, 2)
        g.merge(b.rotate((0, 0, 90)).move(0.945, 0.08, -0.68))
        g.merge(K.strip((1.036, -0.14, -0.62), (1.036, 0.30, -0.62), 0.09, 0.012, (1, 0, 0), mat=TEAL))
    else:
        g.merge(surf(track(3, 0.62, 0.25), (0.855, -0.06, -0.72), (0, 0, 1), (1, 0, 0)))
        g.merge(tube([(0.78, -0.40, -0.38), (0.98, -0.40, -0.38), (0.98, 0.3, -0.38), (0.78, 0.3, -0.38)], 0.028, 8, GUN, 0.05))
    # hamstring: open rear bay with a pair of rams and a hinged guard
    for sx in (-0.30, 0.30):
        g.merge(K.ram((sx, 0.44, -0.22), (sx * 0.9, 0.36, -(L - 0.10)), r=0.09, frac=0.52, segs=18, eyes=True, up=(1, 0, 0)))
    g.merge(K.plate_world([(-0.46, 0.62, -0.36), (0.58, 0.62, -0.36), (0.50, 0.60, -0.88), (-0.42, 0.60, -0.88)], 0.06, mat=SAND,
                          normal_hint=(0, 1, 0), chamfer=0.08, bolts=1, bolt_r=0.018, bolt_spacing=0.26))
    for x, sg in ((-0.53, -1), (0.53, 1)):
        g.merge(cheek((x, 0.0, -L), sg, 0.44, 0.1, strap_to=(0.06, -(L - 0.52)), strap_w=0.52, bolts=0, lite=True))
    g.merge(K.drum((0, 0, -L), (1, 0, 0), 0.42, 0.96, mat=BLACK, hub=False, segs=30))
    g.merge(hose([(-0.52, 0.3, -0.36), (-0.70, 0.42, -0.9), (-0.62, 0.36, -(L - 0.3))], 0.036))
    return g


CALF_NOZZLE = (V((0.0, 0.50, -1.62)), V((0.0, 0.55, -1.0)))


def build_shin():
    """Shin: black frame, stacked greave slabs widening to the foot, one bent roll cage over the knee, twin
    calf rams fully exposed at the back."""
    g = Geo()
    L = L_SHIN
    g.merge(bx((0.62, 0.40, L - 0.50), (0, 0.02, -L / 2), BLACK, ch=0.07, axes='Z', bev=0.014))
    for x, sg in ((-0.66, -1), (0.66, 1)):
        g.merge(cheek((x, 0.0, 0.0), sg, 0.46, 0.11, strap_to=(-0.10, -0.66), strap_w=0.5, bolts=4, lite=True))
        g.merge(cyl(0.20, 0.07, (sg, 0, 0), (x + sg * 0.05, 0, 0), 20, SAND))
    # upper and lower greave slabs: a black gap between them
    ug = K.shell([(-1.14, -0.52, 0.58, -0.64, 0.14, 0.15), (-0.80, -0.55, 0.60, -0.66, 0.16, 0.16), (-0.46, -0.44, 0.46, -0.52, 0.08, 0.13)],
                 'Z', bevel=0.02, mat=SAND)
    g.merge(ug)
    lg = K.shell([(-2.26, -0.60, 0.70, -0.78, 0.12, 0.2), (-1.84, -0.63, 0.88, -0.78, 0.26, 0.2), (-1.36, -0.50, 0.66, -0.58, 0.16, 0.14)],
                 'Z', bevel=0.02, mat=SAND)
    g.merge(lg)
    g.merge(K.plate_world([(-0.42, -0.665, -0.56), (0.42, -0.665, -0.56), (0.42, -0.665, -1.06), (-0.42, -0.665, -1.06)], 0.08, mat=SAND,
                          normal_hint=(0, -1, 0), chamfer=0.09, bolts=1, bolt_r=0.022, bolt_spacing=0.28))
    g.merge(K.plate_world([(-0.36, -0.625, -1.45), (0.46, -0.625, -1.45), (0.54, -0.785, -1.86), (-0.42, -0.785, -1.86)], 0.06, mat=BROWN,
                          normal_hint=(0, -1, 0), chamfer=0.08, bolts=1, bolt_r=0.02, bolt_spacing=0.28))
    # the open band between the greaves: black frame, a diagonal damper and two toggle latches bridging it
    g.merge(bx((0.86, 0.50, 0.40), (0.03, -0.16, -1.25), BLACK, ch=0.08, axes='Z', bev=0.01))
    g.merge(K.ram((-0.36, -0.47, -1.17), (0.40, -0.47, -1.33), r=0.05, frac=0.5, segs=12, up=(0, 0, 1)))
    for x in (-0.44, 0.50):
        g.merge(latch((x, -0.605, -1.25), (0, -1, 0), s=1.35))
    # knee cap: a small sloped slab behind the cage
    g.merge(P.prism([(-0.40, -0.40), (-0.60, -0.44), (-0.70, -0.12), (-0.62, 0.20), (-0.46, 0.26), (-0.40, 0.0)], 0.78, bevel=0.016, segs=1,
                    mat=SAND, axis='X'))
    g.merge(K.strip((-0.10, -0.712, -0.10), (0.10, -0.712, -0.10), 0.2, 0.012, (0, -1, 0.12), mat=TEAL))
    # roll cage: one bent tube from the outer shin over the knee to the inner shin + a rung
    g.merge(tube([(0.74, -0.10, -0.92), (0.80, -0.46, -0.50), (0.76, -0.86, -0.06), (0.56, -0.94, 0.20), (-0.56, -0.94, 0.20),
                  (-0.76, -0.86, -0.06), (-0.80, -0.46, -0.50), (-0.74, -0.10, -0.92)], 0.056, 14, GUN, 0.14))
    g.merge(tube([(0.79, -0.70, -0.24), (0.66, -0.96, -0.26), (-0.66, -0.96, -0.26), (-0.79, -0.70, -0.24)], 0.044, 12, GUN, 0.1))
    for x in (-0.24, 0.24):
        g.merge(tube([(x, -0.94, 0.20), (x, -0.96, -0.26), (x, -0.70, -0.56)], 0.034, 10, GUN, 0.05))
    for s in (1, -1):
        g.merge(bx((0.26, 0.2, 0.24), (s * 0.64, -0.10, -0.96), GUN, ch=0.03, axes='X'))
        # brackets of the side slab
        for z, x in ((-1.40, 0.66 if s > 0 else 0.55), (-1.78, 0.78 if s > 0 else 0.66)):
            g.merge(bx((0.22, 0.20, 0.10), (s * x, -0.04, z), GUN, bev=0.0))
        # side slab stood off the frame; the outer one flares with the calf
        xt, xb = (0.74, 0.96) if s > 0 else (-0.62, -0.72)
        g.merge(K.plate_world([(xt, -0.36, -1.20), (xt, 0.34, -1.20), (xb, 0.32, -1.94), (xb, -0.46, -1.94)], 0.07,
                              mat=SAND, normal_hint=(s, 0, 0), chamfer=0.09, bolts=1, bolt_r=0.02, bolt_spacing=0.28))
        # twin calf rams
        g.merge(K.ram((s * 0.31, 0.40, -0.34), (s * 0.28, 0.30, -(L - 0.10)), r=0.135, rod=0.07, frac=0.5, segs=24, eyes=True,
                      up=(1, 0, 0), sleeve_mat=SAND))
        g.merge(P.ring(0.155, 0.12, 0.08, 20, bevel=0.0, bsegs=1, mat=GUN, z0=0.0).move(s * 0.305, 0.39, -0.86))
        g.merge(hose([(s * 0.46, 0.30, -0.5), (s * 0.56, 0.44, -0.9), (s * 0.48, 0.34, -1.5)], 0.032))
    g.merge(bx((0.92, 0.24, 0.2), (0, 0.32, -0.36), GUN, ch=0.05, axes='X'))
    g.merge(K.plate_world([(-0.44, 0.60, -0.40), (0.44, 0.60, -0.40), (0.38, 0.58, -0.80), (-0.38, 0.58, -0.80)], 0.07, mat=SAND,
                          normal_hint=(0, 1, 0), chamfer=0.09, bolts=1, bolt_r=0.018, bolt_spacing=0.28))
    g.merge(bx((0.34, 0.3, 0.42), (0, 0.32, -1.32), BLACK, ch=0.05))
    for x, sg in ((-0.46, -1), (0.46, 1)):
        g.merge(cheek((x, 0.0, -L), sg, 0.36, 0.1, strap_to=(0.0, -(L - 0.46)), strap_w=0.46, bolts=0, lite=True))
    return g


def skid(L=1.50, h=0.44):
    """Folded desert skid: a ribbed ladder slat standing on its hinge (X = thickness, Y = length, Z up)."""
    g = P.prism(P.fillet([(-L / 2, 0), (L / 2, 0), (L / 2 - 0.05, h), (-L / 2 + 0.16, h)], 0.09, 2), 0.05, bevel=0.008, segs=1, mat=BROWN,
                axis='X')
    for i in range(5):
        y = -L / 2 + 0.24 + i * (L - 0.44) / 4
        g.merge(bx((0.09, 0.07, h * 0.72), (0, y, h * 0.5), GUN, bev=0.0))
    g.merge(hinge((0, -L / 2 + 0.05, 0.0), (0, L / 2 - 0.05, 0.0), 0.045))
    return g


def build_foot():
    """Snowshoe foot (world coordinates, L side): broad deck, ankle block, heel pad, folded skids."""
    g = Geo()
    ax, ay, az = ANKLE
    g.merge(K.drum(ANKLE, (1, 0, 0), 0.34, 0.86, mat=BLACK, hub=False, segs=28))
    for x, sg in ((ax - 0.65, -1), (ax + 0.65, 1)):
        g.merge(cheek((x, ay, az), sg, 0.37, 0.1, strap_to=(ay + 0.04, 0.5), strap_w=0.54, bolts=4, lite=True))
    g.merge(K.shell([(ay - 0.62, ax - 0.50, ax + 0.50, 0.12, 0.44, 0.08), (ay - 0.10, ax - 0.56, ax + 0.56, 0.12, 0.66, 0.12),
                     (ay + 0.52, ax - 0.52, ax + 0.52, 0.12, 0.58, 0.12), (ay + 0.86, ax - 0.44, ax + 0.44, 0.12, 0.40, 0.08)], 'Y',
                    bevel=0.016, mat=BLACK))
    # deck: a wide rounded plate with ladder ribs
    ol = P.fillet([(ax - 0.74, ay - 0.62), (ax + 0.80, ay - 0.62), (ax + 0.94, ay + 0.1), (ax + 0.88, ay + 0.92), (ax + 0.48, ay + 1.20),
                   (ax - 0.44, ay + 1.20), (ax - 0.80, ay + 0.92), (ax - 0.86, ay + 0.1)], 0.12, 1)
    g.merge(P.prism(ol, 0.14, bevel=0.016, segs=1, mat=SAND, axis='Z').move(0, 0, 0.13))
    for i in range(4):
        g.merge(bx((1.50, 0.2, 0.07), (ax + 0.03, ay - 0.42 + i * 0.44, 0.035), RUBBER, bev=0.0))
    # instep slab + heel block
    g.merge(K.plate_world([(ax - 0.44, ay - 0.62, 0.45), (ax + 0.44, ay - 0.62, 0.45), (ax + 0.48, ay - 0.16, 0.66),
                           (ax - 0.48, ay - 0.16, 0.66)], 0.08, mat=SAND, normal_hint=(0, -0.4, 1), chamfer=0.09, bolts=1, bolt_r=0.02,
                          bolt_spacing=0.28))
    g.merge(K.shell([(ay + 0.62, ax - 0.42, ax + 0.42, 0.2, 0.54, 0.09), (ay + 1.12, ax - 0.34, ax + 0.34, 0.2, 0.38, 0.08)], 'Y', bevel=0.014,
                    mat=SAND))
    g.merge(marker((ax, ay + 1.13, 0.3), (0, 1, 0.2), 'amber', 0.045))
    # folded skids, leaning on the foot
    for sg in (1, -1):
        sk = skid(1.46, 0.42)
        g.merge(sk.rotate((0, -sg * 14, 0)).move(ax + (0.98 if sg > 0 else -0.90), ay + 0.16, 0.20))
        for y in (-0.36, 0.62):
            g.merge(bx((0.44, 0.08, 0.07), (ax + sg * (0.80 if sg > 0 else 0.72), ay + 0.16 + y, 0.44), GUN, bev=0.0))
    # toe hinge knuckles
    for dx in (-0.62, 0.0, 0.66):
        g.merge(cyl(0.10, 0.16, (1, 0, 0), (ax + dx - 0.08, TOE.y, TOE.z), 16, GUN))
        g.merge(bx((0.16, 0.24, 0.16), (ax + dx, TOE.y + 0.12, TOE.z), GUN, bev=0.0))
    return g


def build_toe():
    """Two broad splayed toes (one pivot): blunt pads with a sand cap, rubber tread and a steel ice cleat."""
    g = Geo()
    tx, ty, tz = TOE
    g.merge(cyl(0.06, 1.60, (1, 0, 0), (tx - 0.78, ty, tz), 12, STEEL, 0.0))
    for sg in (1, -1):
        t = Geo()
        t.merge(K.shell([(0.0, -0.33, 0.33, 0.08, 0.38, 0.07), (-0.42, -0.39, 0.39, 0.07, 0.42, 0.1), (-0.86, -0.40, 0.40, 0.06, 0.31, 0.1),
                         (-1.02, -0.33, 0.33, 0.08, 0.20, 0.05)], 'Y', bevel=0.016, mat=SAND))
        t.merge(K.plate_world([(-0.27, -0.12, 0.405), (0.27, -0.12, 0.405), (0.30, -0.72, 0.355), (-0.30, -0.72, 0.355)], 0.05, mat=SAND,
                              normal_hint=(0, -0.1, 1), chamfer=0.06, bolts=1, bolt_r=0.018, bolt_spacing=0.24))
        for i in range(3):
            t.merge(bx((0.70, 0.18, 0.09), (0, -0.16 - i * 0.28, 0.045), RUBBER, bev=0.0))
        t.merge(bx((0.46, 0.14, 0.16), (0, -1.02, 0.13), GUN, ch=0.04, axes='X'))
        t.merge(cyl(0.085, 0.3, (1, 0, 0), (-0.15, 0.0, tz), 14, GUN, 0.0))
        g.merge(t.transform(T((tx + 0.02 + sg * 0.45, ty - 0.02, 0)) @ Rot(rad(sg * 11), 4, 'Z')))
    return g


# ============================================================================ assembly
def build(a):
    a.pivot('pelvis', PELVIS)
    a.pivot('torso', TORSO, parent='pelvis')
    a.pivot('head', HEAD, parent='torso')
    a.pivot('eye', EYE, parent='head', iw_eye_color='#FF8E1A', iw_eye_strength=15.0, iw_eye_slit=0.40)
    fa = {'L': fa_frame('L'), 'R': fa_frame('R')}
    sh = shield_matrix()
    rm = fa['R'] @ T(GRIP)
    for S, m in (('L', lambda p: V(p)), ('R', mx)):
        a.pivot('thigh_' + S, m(HIP), parent='pelvis')
        a.pivot('shin_' + S, m(KNEE), parent='thigh_' + S)
        a.pivot('foot_' + S, m(ANKLE), parent='shin_' + S)
        a.pivot('toe_' + S, m(TOE), parent='foot_' + S)
        a.pivot('arm_' + S, m(SHOULDER), parent='torso', iw_ready=READY_L if S == 'L' else round(rad(DROOP_R), 3))
        a.pivot('forearm_' + S, m(ELBOW), parent='arm_' + S)
        a.pivot('hand_' + S, m(fa[S] @ V((0, -L_FARM, 0))), parent='forearm_' + S)
        a.pivot('booster_' + S, m(SIDEBOOST), parent='torso')
    a.pivot('shoulder_L', LAUNCH_MOUNT, parent='torso')
    a.pivot('shoulder_R', HOW_MOUNT, parent='torso')
    a.pivot('weapon_R', mx(rm @ V((0, 0, 0))), parent='hand_R')
    a.pivot('weapon_L', fa['L'] @ V((0.62, -L_FARM + 0.4, 0)), parent='hand_L')
    a.pivot('booster_back', BOOSTER, parent='torso')
    a.muzzle('muzzle_R', mx(rm @ V((0, RIFLE_TIP, BORE_Z))), fire=tuple(rm.to_3x3() @ V((0, -1, 0))), parent='weapon_R')
    a.muzzle('muzzle_L', sh @ BLADE_TIP, fire=tuple(fa['L'].to_3x3() @ V((0, -1, 0))), parent='weapon_L')
    a.muzzle('muzzle_LB', launcher_pt((0, -1.0, 0.0)), fire=(0, -1, 0), parent='shoulder_L')
    a.muzzle('muzzle_RB', how_pt(HOW_TIP), fire=tuple(Rot(rad(HOW_ELEV), 3, 'X') @ V((0, -1, 0))), parent='shoulder_R')

    tris = {}
    a.mirror_pairs = [('foot_L_geo', 'foot_R_geo'), ('toe_L_geo', 'toe_R_geo')]

    def put(name, g, parent, sharp=28.0):
        g.cull_inside()
        K.drop_hidden(g)
        ob = a.part(name, g, parent=parent, sharp_angle=sharp)
        tris[name] = iw.tri_count([ob])
        return ob

    with iw.timed('model'):
        put('pelvis_geo', build_pelvis(), 'pelvis')
        put('torso_geo', build_torso(), 'torso', sharp=18.0)
        put('head_geo', build_head(), 'head')
        put('eye_geo', build_eye(), 'eye', sharp=60.0)
        put('eye_slit_geo', build_eye_slit(), 'eye', sharp=60.0)
        put('booster_back_geo', build_backpack(), 'booster_back')
        rifle = build_rifle().transform(rm)
        rifle.mirror('X')
        put('weapon_R_geo', rifle, 'weapon_R')
        put('weapon_L_geo', build_shield().transform(sh), 'weapon_L')
        put('shoulder_L_geo', build_launcher(), 'shoulder_L')
        put('shoulder_R_geo', build_howitzer(), 'shoulder_R')
        for s, S in ((1, 'L'), (-1, 'R')):
            put(f'booster_{S}_geo', build_sidepod(s), f'booster_{S}')
            parts = {'thigh': build_thigh(S).transform(seg_frame(HIP, KNEE) @ THIGH_S), 'shin': build_shin().transform(seg_frame(KNEE, ANKLE) @ SHIN_S),
                     'foot': build_foot(), 'toe': build_toe(), 'forearm': build_forearm(S).transform(fa[S]),
                     'hand': build_hand().transform(fa[S])}
            for k, g in parts.items():
                if S == 'R':
                    g.mirror('X')
                put(f'{k}_{S}_geo', g, f'{k}_{S}')
            put(f'arm_{S}_geo', build_arm(S), f'arm_{S}')
            NZ = K.nozzle_part
            NZ(a, f'nozzle_back_{0 if s > 0 else 1}', (s * 0.66, 2.30, 6.54), (s * 0.28, 1, -0.42), 'booster_back', 0.24, 0.43, 0.52,
               segs=34, ribs=2, collar=2)
            NZ(a, f'nozzle_back_{2 if s > 0 else 3}', (s * 1.06, 2.02, 6.98), (s * 0.5, 1, 0.1), 'booster_back', 0.11, 0.19, 0.24, segs=24,
               ribs=0, bolts=0)
            NZ(a, f'nozzle_{S}_0', (s * (SIDEBOOST.x + 0.35), 1.34, 6.72), (s, 0.25, -0.2), f'booster_{S}', 0.14, 0.24, 0.26, segs=28,
               ribs=0, bolts=0)
            NZ(a, f'nozzle_sh_{S}', (s * 2.72, 1.33, 8.63), (s * 0.5, 1.0, 0.1), f'arm_{S}', 0.10, 0.17, 0.2, segs=22, ribs=0, bolts=0,
               collar=False)
            NZ(a, f'nozzle_front_{S}', (s * 1.28, -1.08, 6.93), (0, -1, -0.5), 'torso', 0.075, 0.13, 0.2, segs=20, ribs=0, bolts=0,
               collar=False)
            F = seg_frame(KNEE if s > 0 else mx(KNEE), ANKLE if s > 0 else mx(ANKLE)) @ SHIN_S
            NZ(a, f'nozzle_leg_{S}', tuple(F @ CALF_NOZZLE[0]), tuple(F.to_3x3() @ CALF_NOZZLE[1]), f'shin_{S}', 0.11, 0.17, 0.22, segs=24,
               ribs=0, bolts=0)
    return tris


# ============================================================================ camouflage (texture pass)
# linear-light targets come from these sRGB values; the bake keeps its weathering, only the hue is replaced
CAMO = ('#C4A878', '#9E8257', '#775C3C', '#4A3726')      # light sand, sand, tan, dark brown


def _hex(h):
    return R._s2l(np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255.0)


def _vnoise(p, seed):
    """Smooth 3D value noise on an (H, W, 3) array, 0..1."""
    rng = np.random.default_rng(seed)
    N = 32
    lat = rng.random((N, N, N)).astype(np.float32)
    i = np.floor(p).astype(np.int32)
    f = p - i
    f = f * f * f * (f * (f * 6 - 15) + 10)
    out = np.zeros(p.shape[:2], np.float32)
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1]) * (f[..., 2] if dz else 1 - f[..., 2])
                out += w * lat[(i[..., 0] + dx) % N, (i[..., 1] + dy) % N, (i[..., 2] + dz) % N]
    return out


def camo_field(wp):
    """Index field 0..3 (soft): large lazy patches, stretched along a rising diagonal like wind-blown dune shadow."""
    q = np.empty_like(wp)
    q[..., 0] = wp[..., 0] * 0.62 + wp[..., 2] * 0.22 + 3.1
    q[..., 1] = wp[..., 1] * 0.62 + 7.7
    q[..., 2] = wp[..., 2] * 0.98 - wp[..., 0] * 0.26 + 1.3
    warp = np.stack([_vnoise(q * 1.7 + 11.0, 5), _vnoise(q * 1.7 + 23.0, 6), _vnoise(q * 1.7 + 37.0, 7)], -1) - 0.5
    q = q + warp * 0.55
    # the chase camera looks at the shaded back: the light sand gathers there, on the launcher and on the shoulder tops
    sm = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1)
    lift = np.maximum(1.75 * sm(0.3, 1.0, wp[..., 1]), 0.9 * sm(9.4, 9.8, wp[..., 2]))
    lift = np.maximum(lift, 0.9 * sm(8.3, 8.8, wp[..., 2]))
    lift = np.maximum(lift, 0.8 * sm(2.95, 3.3, wp[..., 0]))
    return (_vnoise(q * 1.05, 21) + 0.13 * lift, _vnoise(q * 1.15 + 5.0, 22) - 0.05 * lift, _vnoise(q * 1.35 + 9.0, 23) - 0.09 * lift)


def camo(a):
    """Recolour the composited paint_primary texels (weathering kept as a ratio to the flat paint)."""
    from iwkit import texcomp as TC
    pal = {m.name: i for i, m in enumerate(a.palette)}
    raw = a.raw
    mid = np.rint(raw['matid'][::-1][..., 0] * 255.0).astype(np.int32)
    m = (mid == pal[SAND]) & (raw['albedo'][::-1][..., 3] > 0.5)
    lo, hi = a._camo_box
    wp = np.array(lo, np.float32) + raw['wpos'][::-1][..., :3].astype(np.float32) * (np.array(hi, np.float32) - np.array(lo, np.float32))
    n1, n2, n3 = camo_field(wp)
    s = TC.smoothstep
    e = 0.012
    c = [_hex(h) for h in CAMO]
    col = np.broadcast_to(c[1], wp.shape).copy()
    col = TC.lerp(col, c[0], s(0.545 - e, 0.545 + e, n1))
    col = TC.lerp(col, c[2], s(0.565 - e, 0.565 + e, n2))
    col = TC.lerp(col, c[3], s(0.655 - e, 0.655 + e, n3))
    base = R._s2l(a.maps['basecolor'].astype(np.float32) / 255.0)
    flat = _hex(COLORS[SAND]['color'])
    k = np.clip(base / flat, 0, 1.6) ** 0.7               # softened: post_weather adds its own AO grime
    out = np.where(m[..., None], col * k, base)
    # dust gradient up the legs: a pale film that fades out at knee height, broken by noise
    dirt = (1.0 - s(0.15, 3.0, wp[..., 2])) * (0.50 + 0.75 * _vnoise(wp * 2.6, 31))
    solid = np.isin(mid, [pal[x] for x in (SAND, BROWN, BLACK, GUN, STEEL, RUBBER, TEAL) if x in pal])
    out = np.where(solid[..., None], TC.lerp(out, _hex('#7B654A'), np.clip(dirt * 0.64, 0, 0.60)), out)
    # vertical run marks under seams and bolts, sun-bleached patches on the flat sand plates
    st = _vnoise(np.stack([wp[..., 0] * 9.0, wp[..., 1] * 9.0, wp[..., 2] * 0.8], -1) + 3.0, 41)
    st *= _vnoise(np.stack([wp[..., 0] * 1.3, wp[..., 1] * 1.3, wp[..., 2] * 1.9], -1) + 8.0, 42)
    paint = np.isin(mid, [pal[x] for x in (SAND, BROWN) if x in pal])
    out = np.where(paint[..., None], out * (1.0 - 0.42 * s(0.30, 0.52, st))[..., None], out)
    fade = s(0.5, 0.85, _vnoise(wp * 3.4 + 5.0, 43))
    out = np.where(paint[..., None], out * (1.0 + 0.10 * fade)[..., None], out)
    a.maps['basecolor'] = (np.clip(TC.lin_to_srgb(out), 0, 1) * 255 + 0.5).astype(np.uint8)


_post0 = R.post_weather


def _post(a, tag, objs, lo, hi, Pm=None):
    a._camo_box = (lo, hi)
    camo(a)
    _post0(a, tag, objs, lo, hi, Pm)


R.post_weather = _post


# ============================================================================ decals
INK, BONE = (30, 25, 20), D.BONE


def lynx_mark(px=512, col=INK, worn=0.3, seed=9):
    """Unit mark: frontal lynx head, one silhouette (tufted ears, cheek ruff) with cut-out eyes, nose and whiskers - own drawing."""
    from PIL import Image, ImageDraw
    im = Image.new('RGBA', (px, px), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    def q(m, *pts):
        return [((0.5 + m * x) * px, y * px) for x, y in pts]
    half = [(0.0, 0.33), (0.13, 0.30), (0.20, 0.17), (0.37, 0.02), (0.36, 0.13), (0.39, 0.38), (0.37, 0.50), (0.48, 0.66), (0.36, 0.67),
            (0.38, 0.80), (0.25, 0.77), (0.15, 0.93), (0.0, 0.97)]              # tufted ear, cheek ruff, chin
    for m in (1, -1):
        d.polygon(q(m, *half), fill=(*col, 255))
    for m in (1, -1):
        cut = (0, 0, 0, 0)
        d.polygon(q(m, (0.225, 0.24), (0.31, 0.15), (0.31, 0.35), (0.25, 0.36)), fill=cut)      # inner ear
        d.polygon(q(m, (0.085, 0.545), (0.27, 0.455), (0.255, 0.53), (0.17, 0.585)), fill=cut)   # slanted eye
        d.polygon(q(m, (0.0, 0.73), (0.075, 0.70), (0.045, 0.765), (0.012, 0.785), (0.012, 0.835), (0.11, 0.875), (0.10, 0.895), (0.0, 0.855)), fill=cut)
        for k in range(2):                                                                      # whisker cuts
            d.line(q(m, (0.15, 0.735 + k * 0.05), (0.29, 0.70 + k * 0.065)), fill=cut, width=max(3, px // 60))
    return D.weather(im, worn, seed, scratches=8)


def add_decals(a):
    def at(p, n, up, img, w, parent, **kw):
        R.card(a, img, V(p), V(n), up=V(up), size=(w, None), parent=parent, **kw)

    def txt(t, col=INK, px=200, seed=1, worn=0.3):
        return D.text_decal(t, px=px, color=col, worn=worn, seed=seed)
    Z, X, Y = V((0, 0, 1)), V((1, 0, 0)), V((0, 1, 0))
    # torso
    at((0.16, -1.80, 7.70), -Y, Z, txt('21', px=300, seed=11), 0.21, 'torso')
    at(HATCH_C + HATCH_N * 0.36 + X * 0.04 + V((0, 0.174, 0.232)), HATCH_N, Z, txt(['搭乗口', 'HATCH'], BONE, 160, 12), 0.17, 'torso')
    p, n = glacis(1.18, 0.5, 0.09)
    at(p, n, Z, D.serial_plate(('RIG-21 CARACAL', 'HALVARD PIER 7'), w=640, seed=13), 0.27, 'torso')
    at((1.76, -0.04, 6.92), X, Z, txt(['TOOLS', '工具'], px=150, seed=14), 0.26, 'torso')
    at((-1.76, -0.04, 6.92), -X, Z, txt(['RATIONS', '糧食'], BONE, 150, 15), 0.28, 'torso')
    at((0.0, 0.30, 8.95), V((0, -0.95, 0.28)), Z, txt('KEEP CLEAR  旋回注意', px=130, seed=16), 0.7, 'torso', density=420)
    # head
    at((-0.76, -0.40, 9.03), -X, Z, txt('21', BONE, 260, 17), 0.17, 'head')
    # pauldrons: unit mark (L), numeral (R)
    at((3.92, 0.745, 7.88), V((1, 0, 0.10)), Z, lynx_mark(seed=20), 0.46, 'arm_L', density=460)
    at((-3.70, -0.365, 8.09), V((-1, 0, 0.10)), Z, txt('21', px=300, seed=21), 0.52, 'arm_R')
    at((-3.70, 0.585, 8.09), V((-1, 0, 0.10)), Z, txt(['反応装甲', 'NO HEAT'], BONE, 170, 22), 0.42, 'arm_R')
    at((3.92, -0.52, 7.88), V((1, 0, 0.10)), Z, txt(['反応装甲', 'NO HEAT'], BONE, 170, 23), 0.36, 'arm_L')
    # shield: numeral on the repair plate, maker's plate over the slot
    sh = shield_matrix()
    s3 = sh.to_3x3()
    at(sh @ V((0.02, -0.18, 1.50)), s3 @ -Y, s3 @ Z, txt('21', BONE, 340, 25), 0.52, 'weapon_L')
    at(sh @ V((-0.80, -0.13, 1.02)), s3 @ -Y, s3 @ Z, txt('GP-3', px=150, seed=26), 0.22, 'weapon_L')
    # pelvis skirts
    at((1.35, -0.28, 5.90), Z, Y, txt(['NO STEP', '踏むな'], px=170, seed=27), 0.34, 'pelvis')
    at((-1.35, -0.28, 5.90), Z, Y, txt(['NO STEP', '踏むな'], px=170, seed=28), 0.34, 'pelvis')
    at((0.0, -0.92, 5.52), V((0, -1, -0.38)), Z, D.hazard_decal(640, 96, seed=29), 0.62, 'pelvis', density=360)
    # legs
    for s, S in ((1, 'L'), (-1, 'R')):
        f = (lambda q: V(q)) if s > 0 else mx
        TM, SM = seg_frame(HIP, KNEE) @ THIGH_S, seg_frame(KNEE, ANKLE) @ SHIN_S
        nt, ns = TM.to_3x3() @ -Y, SM.to_3x3() @ -Y
        if s < 0:
            at(f(TM @ V((0.06, -0.97, -0.67))), f(nt), Z, txt('21', px=300, seed=31), 0.36, 'thigh_R')
            at(f(TM @ V((0.03, -0.80, -1.12))), f(nt), Z, txt(['CAUTION', '挟まれ注意'], BONE, 170, 32), 0.32, 'thigh_R')
        else:
            at(f(TM @ V((0.06, -0.97, -0.67))), f(nt), Z, D.serial_plate(('LEG L  RIG-21', 'HYD 38MPa  LOT 2103'), w=640, seed=33), 0.36, 'thigh_L')
            at(f(TM @ V((0.03, -0.80, -1.12))), f(nt), Z, txt(['CAUTION', '挟まれ注意'], BONE, 170, 34), 0.32, 'thigh_L')
        at(f(SM @ V((0.05, -0.79, -1.67))), f(ns), Z, txt('21-' + S, BONE, 240, 35 + s), 0.42, 'shin_' + S)
        at(f(SM @ V((0, -0.76, -0.82))), f(ns), Z, txt(['砂漠用', 'DESERT KIT'], px=160, seed=37 + s), 0.32, 'shin_' + S)
    # launcher / howitzer
    lm = launcher_mat()
    l3 = lm.to_3x3()
    at(lm @ V((0.625, 0.58, 0.0)), X, l3 @ Z, txt(['DR-6', 'CISTERN'], BONE, 200, 41), 0.40, 'shoulder_L')
    at(lm @ V((-0.625, 0.58, 0.0)), -X, l3 @ Z, D.warning_label('CAUTION', '注意', ('BACKBLAST', '後方噴射'), w=640, seed=42), 0.44, 'shoulder_L')
    h3 = Rot(rad(HOW_ELEV), 3, 'X')
    at(how_pt((-0.41, 0.58, 0.26)), -X, h3 @ Z, txt(['HZ-105', 'STUMP'], BONE, 200, 43), 0.34, 'shoulder_R')
    # pack
    at((0.05, 2.148, 7.42), V((0, 1, 0.13)), Z, txt('21', px=340, seed=45), 0.60, 'booster_back')
    at((-0.55, 2.148, 7.42), V((0, 1, 0.13)), Z, txt(['RECOVERY', '牽引'], px=160, seed=46), 0.30, 'booster_back')
    for x, sg, c in ((1.473, 1, BONE), (-1.173, -1, BONE)):
        at((x, 1.36, 7.80), (sg, 0, 0), Z, txt('冷却水', c, 150, 47 + sg), 0.24, 'booster_back')
    # wear tuning + soot sources of the composite post pass
    a.post = dict(chip_grow=1.8, chip_lo=0.60, chip_hi=0.72, bare=((0.15, 0.15, 0.148), (0.24, 0.236, 0.23)), mottle_lo=0.86,
                  ao_grime=0.5, grime_bottom=0.92, low_z=1.8, low_mul=0.85, soot_r=0.36, soot_amt=0.55)
    rm = fa_frame('R') @ T(GRIP)
    a.soot_points = [(tuple(how_pt(HOW_TIP)), 0.35), (tuple(mx(rm @ V((0, RIFLE_TIP, BORE_Z)))), 0.12)]


# ============================================================================ main
_L = dict(metal=0.0, rough=0.06, wear=0.0, grime=0.0, rust=0.0, dust=0.0, var=0.0, decals=False)
COLORS = {
    SAND: {'color': '#8A6E48', 'rough': 0.66, 'metal': 0.0, 'var': 0.03, 'dust': 0.8},
    BROWN: {'color': '#574029', 'rough': 0.72, 'metal': 0.0},
    BLACK: {'color': '#26282A', 'rough': 0.52, 'metal': 0.25},
    TEAL: {'color': '#1F8C86', 'rough': 0.5, 'dust': 0.4},
    GUN: {'color': '#2B2C2D'},
    STEEL: {'color': '#66635E', 'rough': 0.44},
    CHROME: {'color': '#7B7974', 'rough': 0.28},
    CANVAS: dict(color='#574A33', metal=0.0, rough=0.92, wear=0.0, grime=1.2, rust=0.3, dust=1.0, var=0.12, decals=False),
    'marker_amber': dict(_L, color='#1A1208', rough=0.25, emit='#FFB347', emit_strength=1.1),
    'lamp': dict(_L, color='#2A2620', rough=0.12, emit='#FFE2B0', emit_strength=0.12),
    'amber_wash': dict(_L, color='#3A1C06', rough=0.4, emit='#FF7A12', emit_strength=1.6),
    'amber_paint': dict(_L, color='#C8741A', rough=0.45),
    'edge_steel': dict(color='#9A9894', metal=1.0, rough=0.30, wear=0.0, grime=0.25, rust=0.1, dust=0.0, var=0.05, decals=False),
    'bell_heat': dict(color='#33291F', metal=0.85, rough=0.38, wear=0.0, grime=0.5, rust=0.0, dust=0.0, var=0.06, pattern='heat',
                      decals=False),
    'glass': dict(_L, color='#0A0D10', rough=0.05),
    'glow_rim': dict(_L, color='#1A1410', rough=0.4, emit='#7A2A10', emit_strength=6.0),
    'lens': dict(_L, color='#05080A', emit='#FFFFFF', emit_strength=5.0),
    'lens_slit': dict(_L, color='#05080A', emit='#FFFFFF', emit_strength=1.6),
    'blade_lens': dict(_L, color='#081014', rough=0.1, emit='#7FD8FF', emit_strength=1.4),
    'nozzle_inner': dict(color='#2A2420', metal=0.6, rough=0.8, wear=0.0, grime=0.4, rust=0.0, dust=0.0, var=0.06, pattern='heat',
                         decals=False),
}
OBJ_WEIGHT = {'head_geo': 1.8, 'torso_geo': 1.35, 'weapon_L_geo': 1.25, 'arm_L_geo': 1.2, 'arm_R_geo': 1.2, 'hand_L_geo': 0.75,
              'hand_R_geo': 0.75, 'shin_L_geo': 1.1, 'shin_R_geo': 1.1, 'pelvis_geo': 0.85}
SET_B = ('pelvis', 'thigh', 'shin', 'foot', 'toe', 'booster', 'nozzle')


def set_of(name):
    return 'B' if name.split('_')[0] in SET_B else 'A'


VIEWS = {
    'hero': dict(azimuth=-36, elevation=6, lens=45, distance=27, target=(0, -0.5, 5.2)),
    'back': dict(azimuth=150, elevation=14, lens=50, distance=27, target=(0, 0.5, 5.3)),
    'front': dict(azimuth=0, elevation=6, lens=50, distance=26, target=(0, 0, 5.3)),
    'close': dict(azimuth=-28, elevation=8, lens=70, distance=13, target=(0.3, -0.7, 8.4)),
}
CLAY = {
    'front': dict(azimuth=0, elevation=4, lens=50, distance=27, target=(0, 0, 5.3)),
    'hero': dict(azimuth=-36, elevation=6, lens=45, distance=27, target=(0, -0.5, 5.3)),
    'heroR': dict(azimuth=36, elevation=6, lens=45, distance=27, target=(0, -0.5, 5.3)),
    'side': dict(azimuth=-90, elevation=4, lens=50, distance=28, target=(0, -0.6, 5.3)),
    'sideR': dict(azimuth=90, elevation=4, lens=50, distance=28, target=(0, -0.6, 5.3)),
    'back': dict(azimuth=165, elevation=12, lens=50, distance=27, target=(0, 0.5, 5.4)),
    'close': dict(azimuth=-24, elevation=8, lens=70, distance=13, target=(0.1, -0.7, 8.4)),
    'headf': dict(azimuth=-14, elevation=2, lens=70, distance=8, target=(0.0, -0.6, 9.0)),
    'legs': dict(azimuth=-34, elevation=6, lens=50, distance=12, target=(0.0, -0.3, 2.7)),
    'legs_back': dict(azimuth=150, elevation=12, lens=50, distance=12, target=(0.0, 0.3, 2.7)),
    'shield': dict(azimuth=-50, elevation=8, lens=60, distance=11, target=(3.3, -1.0, 5.6)),
    'rifle': dict(azimuth=110, elevation=6, lens=55, distance=12, target=(-2.8, -1.8, 5.4)),
    'backc': dict(azimuth=158, elevation=20, lens=60, distance=14, target=(0.0, 1.2, 8.2)),
}
PV = dict(azimuth=-58, elevation=10, lens=45, distance=28, target=(0, -0.3, 5.1))
POSES = {k: PV for k in ('crouch', 'walk', 'boost', 'aim_up', 'aim_down', 'twist', 'lunge', 'ab', 'recoil')}

WEATHER = iw.Weathering(edge_wear=1.75, grime=1.0, streaks=1.2, rust=0.35, dust=0.35, chip_threshold=0.6, flat_chips=0.05, macro=0.08,
                        ground_dirt=0.0, ao_in_albedo=0.0, rough_breakup=0.3, edge_lo=0.1, edge_hi=0.4, edge_polish=0.05,
                        thin_suppress=0.5, bare_dark=(0.16, 0.155, 0.15), bare_light=(0.25, 0.245, 0.235))
TEX_SIZES = {t: {'basecolor': 2048, 'orm': 1536, 'normal': 2048 if t == 'A' else 1536, 'emissive': 1024} for t in 'AB'}
TEX_QUALITY = {'basecolor': 80, 'orm': 66, 'normal': 75, 'emissive': 86, 'decals': 82}


def main():
    R.run(NAME, build, add_decals, set_of, scheme='player', colors=COLORS, seed=21, obj_weight=OBJ_WEIGHT, weathering=WEATHER,
          views=VIEWS, clay=CLAY, tex_sizes=TEX_SIZES, poses=POSES, bake_kw={'edge': 0.035}, tex_quality=TEX_QUALITY)


if __name__ == '__main__':
    main()
    sys.stdout.flush()
    sys.stderr.flush()
    os._exit(0)
