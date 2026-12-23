"""NIGHTJAR redesign concept C - "BLACK KNIGHT ENGINE". Concept block model (no bakes). ORIGINAL IRONWAKE design.

One idea: a lamellar fortress. Every module (shoulder block, hip skirt, shin tower) is a stack of heavy slabs that
steps outward toward its lower edge, with the crimson inner frame and thrusters glowing in the gaps.

  bl/bin/python build_nj_c.py --out r1 --res 700 --spp 24 --views hero,front,left,rear,sil_front,sil_left,action
Blender coords: +Z up, faces -Y, the rig's RIGHT is -X. Joint pivots: node contract of src/mech/rig.js.
"""
import argparse
import math
import os
import sys
sys.path.insert(0, '/home/user/Kuchiwan/ironwake/blender/mech')
sys.dont_write_bytecode = True
import bmesh  # noqa: E402
import bpy  # noqa: E402
import mechkit as K  # noqa: E402
from mechkit import Geo, P  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
FONT = '/home/user/Kuchiwan/ironwake/blender/iwkit/fonts/BigShoulders-Bold.ttf'
V = Vector
BLACK, GREY, CRIM, RED, GUN, STEEL, GLOW, EMBER, BONE, DARK, EDGE, EYE = (
    'paint_primary', 'paint_secondary', 'paint_dark', 'paint_accent', 'steel_dark', 'steel', 'glow', 'glow_rim',
    'bone', 'void', 'edge_trim', 'eye')

# ===================================================================== skeleton (L side = +X), world rest pose
LEAN = 7.0                           # built-in forward lean of the torso (deg)
PELVIS = V((0, 0.10, 5.25))
TORSO = V((0, 0.15, 5.90))
HIP = V((1.36, 0.10, 5.00))
KNEE = V((2.02, -0.74, 3.44))
ANKLE = V((2.52, 0.26, 1.02))
FOOT_YAW = 13.0
UP = 0.15                            # torso parts are authored 0.15 lower than they sit
TT = Matrix.Translation(TORSO) @ Matrix.Rotation(math.radians(LEAN), 4, 'X') @ Matrix.Translation(-TORSO + V((0, 0, UP)))
SHOULDER = TT @ V((2.42, 0.10, 7.72))
ELBOW = SHOULDER + V((0.72, 0.36, -1.46))
_f = Matrix.Rotation(math.radians(9), 3, 'Z') @ Matrix.Rotation(math.radians(33), 3, 'X') @ V((0, -1, 0))
WRIST = ELBOW + _f * 1.75
HEAD = TT @ V((0, -0.35, 8.30))
LANCE = TT @ V((1.22, 2.00, 8.15))
CANNON = TT @ V((-1.30, 1.75, 8.55))


def mx(p):
    return V((-p[0], p[1], p[2]))


def frame(U, L, hint=(1, 0, 0)):
    z = (V(U) - V(L)).normalized()
    x = V(hint)
    x = (x - z * x.dot(z)).normalized()
    y = z.cross(x)
    return Matrix(((x.x, y.x, z.x, U[0]), (x.y, y.y, z.y, U[1]), (x.z, y.z, z.z, U[2]), (0, 0, 0, 1)))


# ===================================================================== small modelling vocabulary
def sh(secs, mat=BLACK, bev=0.028, axis='Z'):
    """Chamfered block lofted through (t, a0, a1, b0, b1, c) sections; c = one or (00, 10, 11, 01) corner cuts."""
    return K.shell(sorted(secs, key=lambda s: s[0]), axis=axis, bevel=bev, mat=mat)


def blk(secs, mat=BLACK, bev=0.028):
    """Raked block: (z, x0, x1, y front, y back, dx, dy[, back cut]) sections; the front corners are cut by long
    raked planes (dx across, dy deep) so the block reads as a wedge, not as a rounded box."""
    o = []
    for q in sorted(secs, key=lambda q: q[0]):
        z, x0, x1, yf, yb, dx, dy = q[:7]
        c = q[7] if len(q) > 7 else 0.16
        o.append(([(x0 + dx, yf), (x1 - dx, yf), (x1, yf + dy), (x1, yb - c), (x1 - c, yb), (x0 + c, yb), (x0, yb - c), (x0, yf + dy)], z))
    return K.loft_pts(o, axis='Z', bevel=bev, mat=mat)


def pr(yz, x0, x1, mat=BLACK, bev=0.028, taper=0.0):
    """Side-profile slab: outline in (y, z) extruded from x0 to x1 (the far face shrinks by taper)."""
    g = P.prism(yz, x1 - x0, bevel=0, segs=1, mat=mat, axis='X', taper=taper, centered=False).move(x0, 0, 0)
    return g.bevel(bev, 1, min_angle=10)


def pz(xy, z0, z1, mat=BLACK, bev=0.028, taper=0.0):
    g = P.prism(xy, z1 - z0, bevel=0, segs=1, mat=mat, axis='Z', taper=taper, centered=False).move(0, 0, z0)
    return g.bevel(bev, 1, min_angle=10)


def bx(x0, x1, y0, y1, z0, z1, mat=GUN, bev=0.02):
    return P.box((x1 - x0, y1 - y0, z1 - z0), bevel=bev, segs=1, mat=mat).move((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)


def slab(corners, t, mat=BLACK, bev=0.022, hint=None, ch=0.0, ins=None, ridge=0.0, axis='X'):
    return K.plate_world(corners, t, mat=mat, bevel=bev, chamfer=ch, normal_hint=hint, inset=ins, ridge=ridge, ridge_axis=axis)


def on(corners, lift, t, shrink=0.12, mat=GREY, hint=None, ch=0.0, about=None):
    """A smaller slab floating over a slab given by the same corners."""
    C = [V(c) for c in corners]
    o = V(about) if about else sum(C, V()) / len(C)
    n = (C[1] - C[0]).cross(C[-1] - C[0]).normalized()
    if hint and n.dot(V(hint)) < 0:
        n = -n
    return slab([o + (c - o) * (1 - shrink) + n * lift for c in C], t, mat, hint=n, ch=ch)


def tube(a, b, r, mat=GUN, n=12):
    a, b = V(a), V(b)
    return P.cylinder(r, (b - a).length, n, bevel=0.0, bsegs=1, mat=mat, z0=0.0).align(b - a, loc=a)


def beam(a, b, w, d, mat=CRIM, side=(1, 0, 0), bev=0.018):
    a, b = V(a), V(b)
    g = P.box((w, d, (b - a).length), bevel=bev, segs=1, mat=mat)
    x = V(side)
    z = (b - a).normalized()
    x = (x - z * x.dot(z)).normalized()
    y = z.cross(x)
    m = (a + b) / 2
    return g.transform(Matrix(((x.x, y.x, z.x, m.x), (x.y, y.y, z.y, m.y), (x.z, y.z, z.z, m.z), (0, 0, 0, 1))))


def cable(pts, r=0.04, mat='rubber'):
    return P.sweep([V(p) for p in pts], r, 8, mat=mat, subdiv=4)


def vent(c, n, up, w, h, slats=5, mat=BLACK, back=DARK, rim=0.05, tilt=35, deep=0.10, glow=None):
    """Framed louvre bank: dark throat, tilted slats, a raised rim. c = centre on the surface, n = outward normal."""
    g = Geo()
    g.merge(bx(-w / 2, w / 2, -h / 2, h / 2, -0.01, 0.01, glow or back, 0))
    for sx in (-1, 1):
        g.merge(bx(sx * w / 2 - rim / 2, sx * w / 2 + rim / 2, -h / 2 - rim / 2, h / 2 + rim / 2, -0.02, deep, mat, 0.012))
        g.merge(bx(-w / 2, w / 2, sx * h / 2 - rim / 2, sx * h / 2 + rim / 2, -0.02, deep, mat, 0.012))
    for i in range(slats):
        y = -h / 2 + h * (i + 0.5) / slats
        g.merge(bx(-w / 2, w / 2, -h / slats * 0.42, h / slats * 0.42, -0.012, 0.012, GUN, 0).rotate((tilt, 0, 0)).move(0, y, deep * 0.5))
    n = V(n).normalized()
    return g.align(n, up=up, loc=c)


def bellp(c, d, rt, re, L, mount=0.12):
    """Thruster bell with its exit at c, exhausting along d."""
    g = K.bell(rt, re, L, segs=24, bolts=0, ribs=1, mount=mount, throat_set=-0.02 if L < 0.3 else 0.06)
    fl = P.lathe([(0, 0.02), (re * 0.80, 0.02), (re * 0.74, -re * 1.6), (re * 0.42, -re * 4.2), (0, -re * 7.0)], 16, 'flame').move(0, 0, -L)
    fl.merge(P.lathe([(0, 0.02), (re * 0.45, 0.02), (re * 0.38, -re * 1.2), (0, -re * 3.6)], 12, 'flame_core').move(0, 0, -L))
    g.merge(fl)
    d = V(d).normalized()
    return g.align(-d, up=(0, 0, 1) if abs(d.z) < 0.9 else (0, 1, 0), loc=V(c) - d * L)


def ramp(a, b, r=0.09, up=(1, 0, 0), frac=0.55, mat=GUN):
    return K.ram(a, b, r=r, frac=frac, up=up, segs=14, eyes=True, boot=False, sleeve_mat=mat, eye_mat=CRIM)


def bolts(pts, n, r=0.035):
    g = Geo()
    for p in pts:
        g.merge(P.bolt(r, 'hex', STEEL).align(n, loc=p))
    return g


def text(s, size, c, n, up, mat=BONE, extrude=0.004):
    cu = bpy.data.curves.new('t', 'FONT')
    cu.body, cu.size, cu.extrude, cu.align_x, cu.align_y = s, size, extrude, 'CENTER', 'CENTER'
    cu.font = bpy.data.fonts.load(FONT, check_existing=True)
    cu.resolution_u = 3
    o = bpy.data.objects.new('t', cu)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    g = Geo([mat])
    g.bm.from_mesh(me)
    for f in g.bm.faces:
        f.material_index = 0
    return g.align(n, up=up, loc=c)


# ===================================================================== rig assembly
PARENT = {'pelvis': None, 'torso': 'pelvis', 'head': 'torso', 'arm_L': 'torso', 'arm_R': 'torso', 'forearm_L': 'arm_L',
          'forearm_R': 'arm_R', 'hand_L': 'forearm_L', 'hand_R': 'forearm_R', 'shoulder_L': 'torso', 'shoulder_R': 'torso',
          'booster_back': 'torso', 'thigh_L': 'pelvis', 'thigh_R': 'pelvis', 'shin_L': 'thigh_L', 'shin_R': 'thigh_R',
          'foot_L': 'shin_L', 'foot_R': 'shin_R', 'skirt_FL': 'pelvis', 'skirt_FR': 'pelvis', 'skirt_L': 'pelvis',
          'skirt_R': 'pelvis', 'skirt_BL': 'pelvis', 'skirt_BR': 'pelvis', 'weapon_R': 'hand_R', 'weapon_L': 'forearm_L'}
SK_F, SK_S, SK_B = V((0.95, -0.98, 5.42)), V((1.86, 0.10, 5.55)), V((0.95, 1.15, 5.42))
PIVOT = {'pelvis': PELVIS, 'torso': TORSO, 'head': HEAD, 'arm_L': SHOULDER, 'arm_R': mx(SHOULDER), 'forearm_L': ELBOW,
         'forearm_R': mx(ELBOW), 'hand_L': WRIST, 'hand_R': mx(WRIST), 'shoulder_L': LANCE, 'shoulder_R': CANNON,
         'booster_back': TT @ V((0, 1.3, 7.2)), 'thigh_L': HIP, 'thigh_R': mx(HIP), 'shin_L': KNEE, 'shin_R': mx(KNEE),
         'foot_L': ANKLE, 'foot_R': mx(ANKLE), 'skirt_FL': SK_F, 'skirt_FR': mx(SK_F), 'skirt_L': SK_S, 'skirt_R': mx(SK_S),
         'skirt_BL': SK_B, 'skirt_BR': mx(SK_B), 'weapon_R': mx(WRIST), 'weapon_L': ELBOW}
PARTS = []                                   # (node, Geo)


def put(node, *geos, M=None, mirror=False):
    g = Geo()
    g.merge(*geos)
    if M is not None:
        g.transform(M)
    if mirror:
        g.mirror('X')
    PARTS.append((node, g))


def both(base, *geos, M=None):
    g = Geo()
    g.merge(*geos)
    if M is not None:
        g.transform(M)
    PARTS.append((base + 'L', g))
    PARTS.append((base + 'R', g.copy().mirror('X')))


# ===================================================================== LEGS
def leg():
    L1, L2 = (KNEE - HIP).length, (ANKLE - KNEE).length
    # thigh: a square strongback with a front slab and an outer slab; rams behind
    g = [sh([(-L1 + 0.1, -0.38, 0.38, -0.42, 0.42, 0.08), (0.0, -0.44, 0.44, -0.44, 0.44, 0.08)], CRIM),
         K.drum((0, 0, 0), (1, 0, 0), 0.54, 1.10, mat=GUN, rim=CRIM, segs=28),
         blk([(-1.38, -0.62, 0.72, -0.96, 0.50, 0.20, 0.40), (-0.95, -0.68, 0.80, -1.02, 0.58, 0.22, 0.42), (0.10, -0.58, 0.66, -0.66, 0.52, 0.18, 0.3)], GREY),
         pr([(-0.94, -0.30), (-1.16, -0.98), (-0.98, -1.50), (-0.70, -1.50), (-0.70, -0.25)], -0.34, 0.46, BLACK),
         pr([(-0.80, -0.10), (0.40, -0.10), (0.60, -0.80), (0.30, -1.42), (-0.50, -1.42)], 0.76, 0.94, BLACK, taper=0.06),
         ramp((-0.26, 0.56, -0.30), (-0.26, 0.42, -L1 - 0.2), 0.13), ramp((0.26, 0.56, -0.30), (0.26, 0.42, -L1 - 0.2), 0.13)]
    both('thigh_', *g, M=frame(HIP, KNEE))
    # shin: a raked tower that steps out into a wide lower block
    g = [sh([(-L2 + 0.06, -0.48, 0.48, -0.55, 0.50, 0.08), (0.05, -0.38, 0.38, -0.42, 0.42, 0.08)], CRIM),
         K.drum((0, 0, 0), (1, 0, 0), 0.52, 1.44, mat=GUN, rim=CRIM, segs=28),
         # knee wedge
         pr([(-0.45, 0.92), (-0.98, 0.66), (-1.46, -0.10), (-1.24, -0.56), (-0.50, -0.46)], -0.42, 0.42, BLACK),
         pr([(-0.45, 0.50), (-0.90, 0.28), (-1.12, -0.10), (-1.0, -0.56), (-0.50, -0.50)], -0.68, 0.72, GUN),
         # upper tower: one raked trapezoid from the knee down
         blk([(-1.56, -1.06, 1.12, -1.34, 0.72, 0.44, 0.80), (-0.40, -0.76, 0.84, -0.92, 0.56, 0.32, 0.56)], BLACK),
         slab([(-0.34, -0.96, -0.62), (0.42, -0.96, -0.62), (0.56, -1.32, -1.36), (0.40, -1.36, -1.50), (-0.34, -1.36, -1.50), (-0.50, -1.32, -1.36)], 0.09, BLACK, hint=(0, -1, 0)),
         blk([(-1.80, -1.00, 1.06, -1.22, 0.70, 0.42, 0.75), (-1.50, -1.00, 1.06, -1.22, 0.70, 0.42, 0.75)], CRIM),
         # lower block: the anchor flare
         blk([(-2.52, -1.30, 1.46, -1.84, 1.14, 0.56, 1.10, 0.3), (-2.30, -1.32, 1.48, -1.86, 1.16, 0.56, 1.10, 0.3),
              (-1.70, -1.14, 1.22, -1.46, 0.90, 0.48, 0.86, 0.26)], BLACK),
         # outer slab: a clean swept panel, grey lap plate under it
         slab([(1.00, -0.62, -0.44), (0.96, 0.44, -0.34), (1.30, 0.94, -1.46), (1.34, 0.62, -1.64), (1.34, -0.40, -1.64), (1.24, -0.56, -1.3)], 0.18, GREY, hint=(1, 0, 0)),
         bx(0.6, 1.0, -0.35, 0.4, -1.5, -0.5, GUN),
         vent((1.375, 0.10, -2.02), (1, 0, 0.42), (0, 0, 1), 0.80, 0.34, 4),
         # calf booster
         blk([(-1.70, -0.56, 0.60, 0.5, 1.42, 0.05, 0.05, 0.2), (-0.9, -0.52, 0.56, 0.4, 1.24, 0.05, 0.05, 0.2), (-0.22, -0.32, 0.36, 0.4, 0.62, 0.05, 0.05, 0.1)], BLACK),
         slab([(-0.30, 1.25, -0.94), (0.34, 1.25, -0.94), (0.38, 1.41, -1.60), (-0.34, 1.41, -1.60)], 0.09, GREY, hint=(0, 1, 0)),
         bellp((0.02, 1.50, -2.10), (0, 0.50, -1), 0.24, 0.42, 0.48),
         ramp((-0.36, -0.60, -1.5), (-0.36, -0.62, -2.75), 0.11), ramp((0.36, -0.60, -1.5), (0.36, -0.62, -2.75), 0.11)]
    both('shin_', *g, M=frame(KNEE, ANKLE))
    # foot: two wedge toes, flanks, an anchor heel
    z0 = -ANKLE.z
    F = Matrix.Translation(ANKLE) @ Matrix.Rotation(math.radians(FOOT_YAW), 4, 'Z')
    g = [K.drum((0, 0, -0.02), (1, 0, 0), 0.36, 1.20, mat=GUN, rim=CRIM, segs=24),
         sh([(z0 + 0.08, -0.76, 0.86, -0.80, 0.90, 0.12), (-0.42, -0.70, 0.80, -0.75, 0.80, 0.14), (-0.05, -0.44, 0.44, -0.44, 0.47, 0.1)], CRIM),
         pr([(-2.62, z0), (-2.66, z0 + 0.16), (-1.50, z0 + 0.62), (-0.66, z0 + 0.84), (-0.66, z0)], 0.09, 1.00, BLACK),
         pr([(-2.30, z0), (-2.34, z0 + 0.16), (-1.36, z0 + 0.60), (-0.66, z0 + 0.82), (-0.66, z0)], -0.88, -0.05, BLACK),
         slab([(0.22, -2.10, z0 + 0.38), (0.88, -2.10, z0 + 0.38), (0.88, -0.78, z0 + 0.81), (0.22, -0.78, z0 + 0.81)], 0.08, BLACK, hint=(0, -1, 2)),
         slab([(-0.75, -1.86, z0 + 0.38), (-0.18, -1.86, z0 + 0.38), (-0.18, -0.78, z0 + 0.80), (-0.75, -0.78, z0 + 0.80)], 0.08, BLACK, hint=(0, -1, 2)),
         bx(-0.07, 0.11, -1.9, -0.6, z0 + 0.02, z0 + 0.46, GUN),
         pr([(-1.35, z0 + 0.02), (-0.80, z0 + 0.60), (0.30, z0 + 0.74), (1.05, z0 + 0.46), (1.25, z0 + 0.02)], 0.94, 1.16, BLACK, taper=0.06),
         pr([(-1.15, z0 + 0.02), (-0.70, z0 + 0.54), (0.30, z0 + 0.66), (1.0, z0 + 0.44), (1.2, z0 + 0.02)], -1.02, -0.84, BLACK),
         pr([(0.72, z0 + 0.74), (1.20, z0 + 0.62), (1.82, z0 + 0.02), (0.72, z0 + 0.02)], -0.56, 0.66, BLACK),
         bx(-0.84, 0.94, -2.2, 1.5, z0, z0 + 0.10, GUN),
         ramp((0.26, 1.02, z0 + 0.66), (0.28, 0.56, 0.42), 0.08), ramp((-0.26, 1.02, z0 + 0.66), (-0.26, 0.56, 0.42), 0.08)]
    both('foot_', *g, M=F @ Matrix.Diagonal((1.24, 1.0, 1.0, 1.0)))


# ===================================================================== PELVIS + SKIRT
def pelvis():
    put('pelvis', sh([(4.55, -0.55, 0.55, -0.60, 0.80, 0.2), (4.95, -0.74, 0.74, -0.85, 1.0, 0.2), (5.60, -0.95, 0.95, -0.95, 1.08, 0.2)], GUN),
        sh([(5.36, -1.82, 1.82, -0.46, 0.66, 0.12), (5.72, -1.74, 1.74, -0.40, 0.60, 0.12)], CRIM),
        sh([(5.28, -1.36, 1.36, -1.02, 1.18, 0.2), (5.58, -1.36, 1.36, -1.02, 1.18, 0.2)], CRIM),
        K.drum((0, 0.12, 5.78), (0, 0, 1), 1.30, 0.34, mat=GUN, rim=CRIM, segs=36, hub=False),
        pr([(-0.96, 5.62), (-1.50, 5.50), (-1.62, 5.02), (-1.20, 4.46), (-0.80, 4.46)], -0.27, 0.27, BLACK),
        pr([(-1.50, 5.36), (-1.58, 5.30), (-1.68, 5.00), (-1.60, 4.86), (-1.50, 4.86)], -0.12, 0.12, CRIM),
        tube((-1.3, -1.04, 5.42), (1.3, -1.04, 5.42), 0.10, STEEL), tube((-1.3, 1.20, 5.42), (1.3, 1.20, 5.42), 0.10, STEEL))
    # front skirt: hinged slabs whose lower edge dives outward
    base = [(0.34, -1.18, 5.66), (1.80, -1.06, 5.66), (2.34, -1.66, 4.34), (2.04, -2.14, 3.26), (0.52, -2.00, 4.14)]
    up = [(0.42, -1.36, 5.60), (1.76, -1.24, 5.60), (2.08, -1.64, 4.74), (0.54, -1.76, 5.02)]
    g = [slab(base, 0.20, BLACK, hint=(0, -1, 0)), slab(up, 0.13, GREY, hint=(0, -1, 0.2)),
         tube((0.45, -1.06, 5.42), (1.55, -1.02, 5.42), 0.17, CRIM),
         pr([(-0.95, 5.2), (-1.24, 5.1), (-1.66, 4.0), (-1.45, 3.9), (-0.95, 4.6)], 0.75, 1.55, GUN)]
    both('skirt_F', *g)
    # side skirt: two lapped slabs swept back, thrusters under them
    low = [(2.20, -1.02, 5.00), (2.20, 1.20, 5.00), (3.28, 2.06, 3.44), (3.46, 1.30, 2.66), (3.26, -0.95, 3.40), (2.80, -1.55, 4.24)]
    upp = [(1.90, -1.00, 5.98), (1.90, 1.10, 5.98), (2.80, 1.66, 4.74), (2.92, 0.86, 4.20), (2.76, -1.40, 4.66)]
    g = [slab(low, 0.18, BLACK, hint=(1, 0, 0)), slab(upp, 0.20, GREY, hint=(1, 0, 0.3)),
         tube((1.86, -0.80, 5.55), (1.86, 0.95, 5.55), 0.19, CRIM), sh([(3.80, 2.2, 2.80, -0.80, 1.05, 0.1), (5.3, 1.74, 2.15, -0.65, 0.90, 0.1)], GUN),
         bellp((2.66, -0.32, 3.20), (0.20, 0.12, -1), 0.20, 0.36, 0.48), bellp((2.70, 0.64, 3.14), (0.20, 0.28, -1), 0.20, 0.36, 0.48)]
    both('skirt_', *g)
    rear = [(0.26, 1.32, 5.66), (1.80, 1.24, 5.66), (2.40, 2.04, 4.26), (2.10, 2.56, 3.16), (0.50, 2.34, 4.02)]
    ru = [(0.34, 1.50, 5.60), (1.76, 1.42, 5.60), (2.12, 2.06, 4.66), (0.52, 2.12, 4.92)]
    g = [slab(rear, 0.20, BLACK, hint=(0, 1, 0)), slab(ru, 0.11, GREY, hint=(0, 1, 0)),
         tube((0.40, 1.22, 5.42), (1.55, 1.18, 5.42), 0.17, CRIM), pr([(1.05, 5.2), (1.38, 5.1), (1.9, 4.1), (1.5, 4.0), (1.05, 4.6)], 0.62, 1.55, GUN),
         bellp((1.08, 1.72, 3.42), (0, 0.50, -1), 0.26, 0.45, 0.58)]
    both('skirt_B', *g)


# ===================================================================== TORSO
def torso():
    g = [sh([(5.62, -1.12, 1.12, -0.80, 0.95, 0.25), (6.2, -1.22, 1.22, -0.90, 1.0, 0.25)], GUN), K.drum((0, 0.12, 6.10), (1, 0, 0), 0.42, 3.10, mat=GUN, rim=CRIM, segs=24),
         blk([(5.84, -1.18, 1.18, -1.14, 0.55, 0.42, 0.6), (6.38, -1.40, 1.40, -1.42, 0.6, 0.48, 0.7)], BLACK),
         blk([(6.36, -1.28, 1.28, -1.24, 1.0, 0.45, 0.6), (6.54, -1.28, 1.28, -1.24, 1.0, 0.45, 0.6)], CRIM),
         # engine block, wider than tall
         blk([(6.50, -1.54, 1.54, -1.40, 1.05, 0.48, 0.6), (6.92, -1.74, 1.74, -1.72, 1.15, 0.55, 0.75), (7.34, -1.76, 1.76, -1.74, 1.15, 0.55, 0.75),
              (8.12, -1.50, 1.50, -0.95, 1.1, 0.4, 0.5)], GUN),
         # cockpit prow
         pr([(-1.25, 6.10), (-1.78, 6.42), (-2.44, 7.02), (-2.38, 7.26), (-1.30, 8.16), (-0.8, 8.16), (-0.8, 6.10)], -0.40, 0.40, GREY),
         pr([(-1.75, 6.56), (-2.55, 7.08), (-2.48, 7.34), (-1.55, 8.08), (-1.2, 7.9), (-1.2, 6.56)], -0.16, 0.16, BLACK),
         K.drum((0, 0.10, 7.72), (1, 0, 0), 0.52, 4.3, mat=CRIM, rim=GUN, segs=28)]
    for s in (-1, 1):
        g += [  # hood: one big clean plane each side, overhanging the intake
              slab([(s * 0.45, -1.08, 8.10), (s * 1.42, -0.98, 8.04), (s * 1.86, -0.62, 7.60), (s * 1.92, -1.40, 7.30), (s * 1.42, -2.06, 7.24), (s * 0.45, -2.16, 7.26)], 0.17, BLACK, hint=(0, -1, 1)),
              vent((s * 0.90, -1.76, 6.98), (0, -1, 0), (1, 0, 0), 0.44, 0.86, 7, back=EMBER, tilt=50, deep=0.16),
              slab([(s * 0.45, -1.80, 6.76), (s * 1.42, -1.72, 6.76), (s * 1.22, -1.32, 6.38), (s * 0.45, -1.40, 6.32)], 0.14, BLACK, hint=(0, -1, -0.4)),
              slab([(s * 1.46, -1.62, 7.18), (s * 1.84, -1.00, 7.18), (s * 1.80, -0.70, 6.62), (s * 1.30, -1.25, 6.55)], 0.10, BLACK, hint=(s, -1, 0)),
              ramp((s * 0.66, -0.66, 5.55), (s * 0.84, -0.96, 6.45), 0.11),
              cable([(s * 0.95, 0.6, 5.5), (s * 1.3, 0.7, 5.9), (s * 1.1, 0.8, 6.5)], 0.08)]
        h = 0.26 if s > 0 else 0.0            # the collar stands taller on the blade side
        g += [pr([(-1.10, 8.02), (-1.48, 8.46 + h), (0.30, 9.02 + h), (0.78, 8.82 + h), (0.78, 8.02)], *sorted((s * 0.56, s * 0.78)), BLACK),
              pr([(-0.95, 8.02), (-1.20, 8.30), (0.10, 8.70), (0.62, 8.02)], *sorted((s * 0.78, s * 0.96)), GREY)]
    g += [pr([(0.35, 8.0), (0.42, 8.86), (0.90, 8.90), (1.12, 8.0)], -0.60, 0.60, BLACK), bx(-0.55, 0.55, -0.9, 0.5, 8.0, 8.2, CRIM)]
    put('torso', *g, M=TT)
    # head: a wedge split down the middle by the sensor
    g = [pr([(-1.52, 8.36), (-1.56, 8.52), (-1.02, 8.88), (-0.60, 8.92), (-0.60, 8.30), (-1.2, 8.26)], -0.05, 0.05, EYE, bev=0.004),
         pr([(-1.00, 8.84), (-0.80, 9.02), (0.20, 9.04), (0.30, 8.30), (-0.62, 8.30)], -0.17, 0.17, BLACK),
         pr([(-1.30, 8.30), (-1.0, 8.16), (0.1, 8.16), (0.1, 8.34), (-1.30, 8.38)], -0.26, 0.26, CRIM)]
    for s in (-1, 1):
        p = [(-1.50, 8.32), (-1.62, 8.48), (-1.00, 8.94), (-0.05, 8.92), (0.18, 8.66), (0.10, 8.28)]
        h = pr(p, 0.06, 0.36, BLACK, taper=0.22)
        h.merge(pr([(-1.02, 8.44), (-0.70, 8.74), (-0.10, 8.72), (-0.05, 8.40)], 0.30, 0.42, GREY))
        g.append(h if s > 0 else h.mirror('X'))
    put('head', *g, M=TT)


def backpack():
    g = [sh([(6.15, -1.10, 1.10, 1.0, 1.95, (0.1, 0.1, 0.3, 0.3)), (6.75, -1.30, 1.30, 1.0, 2.35, (0.1, 0.1, 0.35, 0.35)),
             (7.95, -1.22, 1.22, 1.0, 2.15, (0.1, 0.1, 0.35, 0.35)), (8.45, -1.0, 1.0, 1.0, 1.6, (0.1, 0.1, 0.25, 0.25))], BLACK),
         pr([(2.10, 8.10), (2.50, 7.80), (2.62, 6.75), (2.20, 6.45), (2.0, 6.5)], -0.20, 0.20, CRIM),
         ]
    for s in (-1, 1):
        g += [bellp((s * 0.66, 2.55, 5.72), (0, 0.62, -0.78), 0.30, 0.54, 0.66),
              sh([(6.05, *sorted((s * 0.20, s * 1.14)), 1.55, 2.48, 0.16), (6.75, *sorted((s * 0.26, s * 1.18)), 1.4, 2.55, 0.18)], GUN),
              slab([(s * 0.28, 2.35, 7.92), (s * 1.02, 2.30, 7.92), (s * 1.12, 2.48, 6.90), (s * 0.28, 2.48, 6.80)], 0.10, GREY, hint=(0, 1, 0)),
              # side booster pods
              sh([(6.55, *sorted((s * 1.30, s * 1.98)), 0.95, 1.75, 0.16), (7.40, *sorted((s * 1.30, s * 2.05)), 0.85, 1.85, 0.18)], BLACK),
              bellp((s * 2.24, 1.36, 6.62), (s * 0.9, 0.35, -0.5), 0.15, 0.27, 0.34)]
    put('booster_back', *g, M=TT)


# ===================================================================== ARMS
def arm(side):
    s_l = side == 'L'
    # shoulder: laminated block. Parallel slabs with gaps between them, canted out
    M = TT @ Matrix.Translation((2.42, 0.10, 7.72)) @ Matrix.Rotation(math.radians(8), 4, 'Y')
    q = Matrix.Identity(4) if s_l else Matrix.Diagonal((1, 0.86, 0.84, 1))
    g = [sh([(-0.48, -0.10, 1.06, -0.62, 0.62, 0.1), (0.80, -0.10, 1.06, -0.62, 0.62, 0.1)], CRIM),
         blk([(-0.20, -0.26, 0.60, -0.98, 0.84, 0.12, 0.2), (0.84, -0.26, 0.60, -0.84, 0.80, 0.12, 0.2)], BLACK),
         pr([(-1.02, 0.46), (-0.78, 1.02), (0.86, 1.02), (1.12, 0.60), (0.86, -0.62), (-0.70, -0.62)], 0.70, 0.88, GREY),
         pr([(-1.42, 0.30), (-1.02, 1.26), (0.72, 1.26), (1.30, 0.78), (1.02, -0.90), (0.10, -1.22), (-0.98, -0.72)], 0.98, 1.22, BLACK).transform(q),
         pr([(-1.26, 0.22), (-0.96, 0.98), (0.10, 0.98), (-0.40, -0.72), (-0.94, -0.60)], 1.22, 1.29, BLACK).transform(q),
         slab([(-0.30, -0.80, 0.86), (0.62, -0.80, 0.86), (0.62, 0.78, 0.86), (-0.30, 0.78, 0.86)], 0.14, GREY, hint=(0, 0, 1)),
         # vernier slots in the front of the inner block
         bx(-0.16, 0.50, -1.10, -0.90, 0.06, 0.60, GUN),
         vent((0.17, -1.10, 0.34), (0, -1, 0), (0, 0, 1), 0.56, 0.40, 3, deep=0.12),
         vent((0.17, 0.845, 0.34), (0, 1, 0), (0, 0, 1), 0.60, 0.56, 4)]
    put('arm_' + side, *g, M=M, mirror=not s_l)
    F = frame(SHOULDER, ELBOW)
    L = (ELBOW - SHOULDER).length
    put('arm_' + side, sh([(-L, -0.28, 0.28, -0.32, 0.32, 0.06), (0, -0.32, 0.32, -0.36, 0.36, 0.06)], CRIM),
        sh([(-1.24, -0.40, 0.42, -0.46, 0.44, 0.10), (-0.45, -0.44, 0.46, -0.48, 0.46, 0.10)], GREY),
        ramp((0.1, 0.46, -0.4), (0.1, 0.44, -L - 0.1), 0.10), M=F, mirror=not s_l)
    put('forearm_' + side, K.drum(ELBOW, (1, 0, 0.1), 0.44, 1.02, mat=GUN, rim=CRIM, segs=24), mirror=not s_l)
    # forearm: -Z to the wrist, -Y = top
    F = frame(ELBOW, WRIST)
    g = [sh([(-1.8, -0.32, 0.32, -0.34, 0.34, 0.08), (0.1, -0.30, 0.30, -0.34, 0.34, 0.08)], CRIM),
         blk([(-1.70, -0.50, 0.50, -0.56, 0.50, 0.14, 0.24, 0.12), (-0.70, -0.60, 0.60, -0.76, 0.58, 0.16, 0.3, 0.14), (0.30, -0.54, 0.54, -0.70, 0.30, 0.16, 0.3, 0.12)], BLACK),
         slab([(-0.36, -0.74, 0.10), (0.36, -0.74, 0.10), (0.36, -0.78, -0.72), (0.26, -0.62, -1.50), (-0.26, -0.62, -1.50), (-0.36, -0.78, -0.72)], 0.09, BLACK, hint=(0, -1, 0)),
         sh([(-1.95, -0.38, 0.38, -0.38, 0.38, 0.1), (-1.74, -0.38, 0.38, -0.38, 0.38, 0.1)], GUN)]
    put('forearm_' + side, *g, M=F, mirror=not s_l)
    W = F @ Matrix.Translation((0, 0, -(WRIST - ELBOW).length))
    g = [sh([(-0.62, -0.28, 0.28, -0.26, 0.24, 0.06), (0, -0.26, 0.26, -0.24, 0.24, 0.06)], GUN)]
    for i in range(3):
        x = -0.20 + 0.20 * i
        g.append(bx(x - 0.085, x + 0.085, -0.38, -0.24, -0.70, -0.28, GUN, 0.02))
        g.append(bx(x - 0.085, x + 0.085, -0.38, 0.12, -0.82, -0.66, GUN, 0.02))
    put('hand_' + side, *g, M=W, mirror=not s_l)


def weapons():
    A = Matrix.Rotation(math.radians(9), 4, 'Z') @ Matrix.Rotation(math.radians(27), 4, 'X')
    # RIFLE (right hand), built on +X and mirrored; muzzle along -Y
    M = Matrix.Translation(WRIST + V((0.10, -0.32, -0.20))) @ A
    g = [pr([(1.55, 0.36), (1.45, -0.26), (0.95, -0.16), (0.20, -0.30), (-1.55, -0.30), (-1.95, 0.02), (-1.80, 0.40), (0.7, 0.50)], -0.22, 0.22, BLACK),
         pr([(0.5, 0.48), (-1.6, 0.40), (-1.35, 0.66), (0.2, 0.70)], -0.13, 0.13, GREY),
         pr([(0.30, -0.25), (0.05, -0.85), (-0.28, -0.85), (-0.12, -0.25)], -0.09, 0.09, GUN),
         pr([(-1.7, -0.22), (-3.75, -0.10), (-3.95, 0.06), (-3.75, 0.24), (-1.7, 0.36)], -0.16, 0.16, BLACK),
         pr([(-1.6, 0.30), (-3.2, 0.22), (-3.3, 0.32), (-1.8, 0.46)], -0.08, 0.08, GREY),
         tube((0, -3.6, 0.07), (0, -4.75, 0.07), 0.085, GUN), pr([(-4.50, -0.10), (-5.05, -0.10), (-5.15, 0.24), (-4.50, 0.24)], -0.14, 0.14, GUN),
         bx(-0.18, 0.18, -3.4, -2.1, 0.02, 0.08, CRIM, 0.0),
         pr([(-0.75, -0.28), (-0.95, -1.05), (-1.50, -1.12), (-1.42, -0.28)], -0.14, 0.14, CRIM),
         sh([(-0.10, 0.20, 0.46, -1.1, 0.4, 0.06), (0.34, 0.20, 0.46, -1.0, 0.3, 0.06)], GUN)]
    put('weapon_R', *g, M=M @ Matrix.Diagonal((1.35, 1.06, 1.22, 1)), mirror=True)
    # PULSE BLADE (left forearm): a slab blade carried on the outside, a thin lit edge
    M = Matrix.Translation(ELBOW + V((0.70, 0, 0.02))) @ Matrix.Rotation(math.radians(9), 4, 'Z') @ Matrix.Rotation(math.radians(33), 4, 'X')
    g = [pr([(1.50, 0.40), (1.10, -0.36), (-1.1, -0.66), (-2.8, -0.52), (-5.0, 0.26), (-1.2, 0.62), (0.4, 0.62)], 0.12, 0.38, BLACK, taper=0.03),
         pr([(0.9, 0.34), (0.75, -0.16), (-1.0, -0.36), (-2.5, -0.26), (-3.0, 0.16), (-1.2, 0.40), (0.3, 0.42)], 0.37, 0.47, GREY),
         pr([(-1.0, -0.60), (-2.8, -0.46), (-5.0, 0.26), (-2.8, -0.60), (-1.2, -0.74)], 0.20, 0.28, EYE, bev=0.004),
         sh([(-0.55, -0.16, 0.16, -1.30, 0.25, 0.05), (0.40, -0.16, 0.16, -1.30, 0.25, 0.05)], CRIM),
         K.drum((0.24, -0.35, 0.02), (1, 0, 0), 0.32, 0.52, mat=GUN, rim=CRIM, segs=24)]
    put('weapon_L', *g, M=M)
    # LANCE RACK (back left): three slab lances side by side, stepped heights, two clamps
    M = Matrix.Translation(LANCE) @ Matrix.Rotation(math.radians(8), 4, 'Y') @ Matrix.Rotation(math.radians(-13), 4, 'X')
    g = [K.drum((0.10, 0, 0), (1, 0, 0), 0.48, 1.70, mat=CRIM, rim=GUN, segs=28), sh([(-0.5, -0.62, 0.80, -0.34, 0.34, 0.08), (0.9, -0.72, 0.92, -0.42, 0.42, 0.08)], GUN)]
    for i, (x, w, d, h) in enumerate(((-0.50, 0.32, 0.46, 5.20), (0.16, 0.25, 0.37, 4.05), (0.68, 0.20, 0.30, 2.95))):
        g += [pr([(-d, 0.55), (-d, h - 1.05), (d * 0.55, h), (d, h - 0.35), (d, 0.55)], x - w, x + w, BLACK),
              pr([(d - 0.05, 0.9), (d - 0.05, h - 0.6), (d + 0.08, h - 0.8), (d + 0.08, 1.1)], x - w * 0.6, x + w * 0.6, GREY)]
        for j in range(4 - i):
            z = 1.50 + j * 0.64
            g += [bx(x - w * 0.72, x + w * 0.72, -d - 0.05, -d + 0.02, z - 0.26, z + 0.26, GREY, 0.02), bx(x - w * 0.4, x + w * 0.4, -d - 0.062, -d - 0.04, z - 0.02, z + 0.02, RED, 0)]
    for z, x1 in ((1.02, 0.96), (2.50, 0.96)):
        g += [bx(-0.90, x1, -0.53, 0.56, z - 0.10, z + 0.10, CRIM)]
    put('shoulder_L', *g, M=M)
    # CANNON (back right): long twin-rail gun lying over the shoulder
    M = Matrix.Translation(CANNON) @ Matrix.Rotation(math.radians(3), 4, 'X')
    g = [K.drum((0, 0, 0), (1, 0, 0), 0.38, 0.84, mat=CRIM, rim=GUN, segs=24), beam((0, 0, -0.6), (0, 0, 0.3), 0.5, 0.5, GUN),
         pr([(1.05, 0.10), (1.20, 0.62), (0.55, 0.86), (-0.95, 0.80), (-1.45, 0.52), (-0.9, 0.12), (0.4, 0.0)], -0.32, 0.32, BLACK),
         pr([(0.50, 0.84), (-0.90, 0.78), (-1.10, 0.90), (0.35, 0.98)], -0.18, 0.18, GREY),
         pr([(-1.2, 0.56), (-4.05, 0.62), (-4.30, 0.76), (-1.0, 0.80)], -0.17, 0.17, BLACK), pr([(-1.2, 0.18), (-3.85, 0.34), (-4.10, 0.44), (-1.2, 0.44)], -0.17, 0.17, BLACK),
         tube((0, -1.0, 0.50), (0, -3.7, 0.53), 0.09, CRIM), bx(-0.21, 0.21, -2.2, -1.95, 0.22, 0.82, GUN), bx(-0.21, 0.21, -3.2, -2.95, 0.28, 0.84, GUN)]
    put('shoulder_R', *g, M=M)


def marks():
    # shoulder numeral on the clean rear half of the outer slab (both sides read left to right)
    for side in 'LR':
        M = TT @ Matrix.Translation((2.42, 0.10, 7.72)) @ Matrix.Rotation(math.radians(8), 4, 'Y')
        if side == 'R':
            M = Matrix.Diagonal((-1, 1, 1, 1)) @ M
        c = M @ V((1.235, 0.46, 0.16))
        n = M.to_3x3() @ V((1, 0, 0))
        put('arm_' + side, text('13', 1.05, c, n, M.to_3x3() @ V((0, 0, 1))))


# ===================================================================== scene
def materials():
    spec = {  # base (linear), metallic, roughness, coat, emission
        BLACK: ((0.009, 0.010, 0.013), 0.0, 0.38, 0.5, None), GREY: ((0.050, 0.058, 0.072), 0.1, 0.45, 0.15, None),
        CRIM: ((0.105, 0.005, 0.009), 0.3, 0.42, 0.3, None), RED: ((0.55, 0.012, 0.012), 0.0, 0.4, 0.3, None),
        GUN: ((0.055, 0.057, 0.062), 0.9, 0.42, 0, None), STEEL: ((0.42, 0.43, 0.45), 1.0, 0.32, 0, None),
        'chrome': ((0.62, 0.63, 0.66), 1.0, 0.16, 0, None), 'rubber': ((0.012, 0.012, 0.013), 0, 0.7, 0, None),
        DARK: ((0.003, 0.003, 0.004), 0, 0.9, 0, None), 'nozzle_inner': ((0.10, 0.045, 0.03), 0.8, 0.5, 0, None),
        BONE: ((0.62, 0.60, 0.55), 0, 0.5, 0, None), EDGE: ((0.25, 0.26, 0.28), 0.5, 0.3, 0, None),
        EYE: ((0.02, 0, 0), 0, 0.5, 0, ((1.0, 0.015, 0.015), 7.0)), GLOW: ((0.02, 0, 0), 0, 0.5, 0, ((1.0, 0.08, 0.02), 1.0)), EMBER: ((0.05, 0.005, 0), 0, 0.5, 0, ((1.0, 0.04, 0.02), 0.5)),
        'human': ((0.75, 0.45, 0.12), 0, 0.6, 0, None), 'floor': ((0.30, 0.305, 0.315), 0, 0.75, 0, None),
        'flame': ((0, 0, 0), 0, 0.5, 0, ((1.0, 0.16, 0.05), 9.0)), 'sil': ((0, 0, 0), 0, 1, 0, None)}
    out = {}
    for n, (c, m, r, coat, em) in spec.items():
        t = bpy.data.materials.new(n)
        t.use_nodes = True
        b = t.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*c, 1)
        b.inputs['Metallic'].default_value = m
        b.inputs['Roughness'].default_value = r
        b.inputs['Coat Weight'].default_value = coat
        b.inputs['Coat Roughness'].default_value = 0.12
        if em:
            b.inputs['Emission Color'].default_value = (*em[0], 1)
            b.inputs['Emission Strength'].default_value = em[1]
        out[n] = t
    b = out['sil'].node_tree.nodes['Principled BSDF']
    b.inputs['Specular IOR Level'].default_value = 0
    for n, col, st in (('flame', (1.0, 0.10, 0.03), 5.0), ('flame_core', (1.0, 0.45, 0.2), 14.0)):   # soft-edged additive plume
        t = bpy.data.materials.new(n + '_v')
        t.use_nodes = True
        nt = t.node_tree
        for q in list(nt.nodes):
            nt.nodes.remove(q)
        o, mix, e, tr, lw, mth = (nt.nodes.new('ShaderNode' + k) for k in ('OutputMaterial', 'MixShader', 'Emission', 'BsdfTransparent', 'LayerWeight', 'Math'))
        e.inputs[0].default_value, e.inputs[1].default_value = (*col, 1), st
        lw.inputs[0].default_value = 0.5
        mth.operation = 'SUBTRACT'
        mth.inputs[0].default_value = 0.75
        nt.links.new(lw.outputs['Facing'], mth.inputs[1])
        mth.use_clamp = True
        nt.links.new(mth.outputs[0], mix.inputs[0]); nt.links.new(tr.outputs[0], mix.inputs[1]); nt.links.new(e.outputs[0], mix.inputs[2]); nt.links.new(mix.outputs[0], o.inputs[0])
        out[n] = t
    return out


def build():
    leg(); pelvis(); torso(); backpack(); arm('L'); arm('R'); weapons(); marks()
    mats = materials()
    col = bpy.context.scene.collection
    root = bpy.data.objects.new('root', None)
    col.objects.link(root)
    N = {}
    for n, par in PARENT.items():
        e = bpy.data.objects.new(n, None)
        col.objects.link(e)
        e.parent = N[par] if par else root
        e.location = PIVOT[n] - (PIVOT[par] if par else V())
        N[n] = e
    tris = 0
    for i, (node, g) in enumerate(PARTS):
        g.move(-PIVOT[node])
        fm = [f for f in g.bm.faces if g.mats[f.material_index].startswith('flame')]
        if fm:                                       # plumes live in their own objects (boost pose only)
            fg = g.copy()
            bmesh.ops.delete(g.bm, geom=fm, context='FACES')
            bmesh.ops.delete(fg.bm, geom=[f for f in fg.bm.faces if not fg.mats[f.material_index].startswith('flame')], context='FACES')
            fme = bpy.data.meshes.new('flame%d' % i)
            fg.bm.to_mesh(fme)
            for m in fg.mats:
                fme.materials.append(mats.get(m) or mats[GUN])
            fme.shade_smooth()
            fo = bpy.data.objects.new(fme.name, fme)
            col.objects.link(fo)
            fo.parent = N[node]
        tris += g.tris()
        me = bpy.data.meshes.new(node + '_m%d' % i)
        g.bm.to_mesh(me)
        for m in g.mats:
            me.materials.append(mats.get(m) or mats[GUN])
        me.shade_smooth()
        me.set_sharp_from_angle(angle=math.radians(32))
        o = bpy.data.objects.new(me.name, me)
        col.objects.link(o)
        o.parent = N[node]
        w = o.modifiers.new('wn', 'WEIGHTED_NORMAL')
        w.keep_sharp = True
    print('TRIS', tris)
    return root, N, mats


def human(mats):
    g = Geo()
    g.merge(bx(-0.16, -0.02, -0.08, 0.08, 0, 0.85, 'human'), bx(0.02, 0.16, -0.08, 0.08, 0, 0.85, 'human'), bx(-0.21, 0.21, -0.11, 0.11, 0.85, 1.48, 'human', 0.05),
            bx(-0.29, -0.22, -0.06, 0.06, 0.8, 1.45, 'human'), bx(0.22, 0.29, -0.06, 0.06, 0.8, 1.45, 'human'), bx(-0.09, 0.09, -0.1, 0.1, 1.54, 1.80, 'human', 0.05))
    me = bpy.data.meshes.new('human')
    g.bm.to_mesh(me)
    me.materials.append(mats['human'])
    o = bpy.data.objects.new('human', me)
    bpy.context.scene.collection.objects.link(o)
    return o


# poses: node -> (rx, ry, rz) deg; signs: + pitch = forward lean / thigh back / knee bend
POSES = {
    'rest': {},
    'ready': {'pelvis': (3, 0, -10), 'torso': (3, 0, 4), 'thigh_L': (-14, 0, 8), 'shin_L': (12, 0, 0), 'foot_L': (-1, 0, 0),
              'thigh_R': (10, 0, 2), 'shin_R': (7, 0, 0), 'foot_R': (-20, 0, 0), 'head': (-4, 0, 8), 'skirt_FL': (-6, 0, 0), 'skirt_BR': (4, 0, 0),
              'arm_L': (10, -6, 0), 'arm_R': (-6, 6, 0), 'forearm_R': (-4, 0, 0)},
    'boost': {'pelvis': (20, 0, 0), 'torso': (6, 0, -12), 'thigh_L': (-52, -8, 0), 'shin_L': (44, 0, 0), 'foot_L': (-6, 0, 0),
              'thigh_R': (18, 8, 0), 'shin_R': (34, 0, 0), 'foot_R': (4, 0, 0), 'head': (-20, 0, 8), 'skirt_FL': (-44, 0, 0), 'skirt_FR': (-4, 0, 0),
              'skirt_L': (0, -14, 0), 'skirt_R': (0, 14, 0), 'skirt_BL': (14, 0, 0), 'skirt_BR': (22, 0, 0),
              'arm_L': (34, -16, 0), 'forearm_L': (-6, 0, 0), 'arm_R': (-34, 8, 0), 'forearm_R': (0, 0, 0), 'shoulder_L': (-14, 0, 0), 'shoulder_R': (-30, 0, 0)},
}


def pose(root, N, name, ground=True):
    for n, e in N.items():
        r = POSES[name].get(n, (0, 0, 0))
        e.rotation_euler = [math.radians(a) for a in r]
    root.location = (0, 0, 0)
    bpy.context.view_layer.update()
    if ground:
        z = min((o.matrix_world @ v.co).z for o in bpy.context.scene.objects if o.type == 'MESH' and o.parent and o.parent.name.startswith('foot') for v in o.data.vertices)
        root.location.z = -z
        bpy.context.view_layer.update()


def area(name, loc, target, size, power, color=(1, 1, 1)):
    l = bpy.data.lights.new(name, 'AREA')
    l.shape, l.size, l.size_y, l.energy, l.color = 'RECTANGLE', size[0], size[1], power, color
    o = bpy.data.objects.new(name, l)
    o.location = loc
    o.rotation_euler = (V(target) - V(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)
    return o


VIEWS = {  # azimuth from the front (deg, + = seen from the rig's right), elevation, target, ortho height or fov
    'hero': (32, -4, (0.1, 0, 6.6), 34, 'ready', (1080, 1400)), 'front': (0, 2, (0, 0, 6.7), 24, 'rest', (1000, 1300)),
    'left': (-90, 2, (0, 0, 6.7), 24, 'rest', (1000, 1300)), 'rear': (180 - 26, 12, (0, 0, 6.6), 27, 'rest', (1000, 1300)),
    'chase': (180, 12, (0, 0, 6.6), 27, 'rest', (1000, 1300)),
    'sil_front': (0, 0, (0, 0, 6.7), 24, 'rest', (1000, 1300)), 'sil_left': (-90, 0, (0, 0, 6.7), 24, 'rest', (1000, 1300)),
    'action': (-42, -3, (0, 0.4, 6.0), 38, 'boost', (1300, 1300)), 'hero2': (-35, -2, (0.1, 0, 6.6), 34, 'ready', (1080, 1400))}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='r1')
    ap.add_argument('--res', type=float, default=0.5)
    ap.add_argument('--spp', type=int, default=24)
    ap.add_argument('--views', default='hero,front,left,rear,sil_front,sil_left,action')
    ap.add_argument('--h', type=float, default=15.0)
    ap.add_argument('--dy', type=float, default=0)
    a = ap.parse_args()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    root, N, mats = build()
    hum = human(mats)
    # studio: floor + cyclorama
    me = bpy.data.meshes.new('floor')
    prof = [(-60, 0), (26, 0), (30, 0.6), (33, 2.2), (34.5, 5), (35, 60)]
    me.from_pydata([(x, y, z) for x in (-80, 80) for y, z in prof], [], [(i, i + 6, i + 7, i + 1) for i in range(5)])
    me.materials.append(mats['floor'])
    me.shade_smooth()
    fl = bpy.data.objects.new('floor', me)
    sc.collection.objects.link(fl)
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = a.spp
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 5
    sc.render.threads_mode, sc.render.threads = 'FIXED', 2
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    lights = []
    os.makedirs(os.path.join(HERE, a.out), exist_ok=True)
    for v in a.views.split(','):
        az, el, tgt, fov, ps, res = VIEWS[v]
        sil = v.startswith('sil')
        pose(root, N, ps, ground=ps != 'boost')
        if ps == 'boost':
            root.location.z = 0.2 + a.dy
        hum.hide_render = not v.startswith('hero')
        for o in sc.objects:
            if o.name.startswith('flame'):
                o.hide_render = ps != 'boost'
        mats[GLOW].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 12 if ps == 'boost' else 0.8
        a_ = math.radians(az)
        e_ = math.radians(el)
        d = V((-math.sin(a_) * math.cos(e_), -math.cos(a_) * math.cos(e_), math.sin(e_)))
        t = V(tgt)
        h = 15.0
        dist = h / 2 / math.tan(math.radians(fov) / 2)
        cam.location = t + d * dist
        cam.location.z = max(cam.location.z, 0.5)
        cam.rotation_euler = (t - cam.location).to_track_quat('-Z', 'Y').to_euler()
        cam.data.angle = math.radians(fov)
        sc.render.resolution_x, sc.render.resolution_y = int(res[0] * a.res), int(res[1] * a.res)
        # lights follow the camera azimuth: key front-left of the camera, big strip rim from behind
        for o in lights:
            bpy.data.objects.remove(o)
        R = Matrix.Rotation(-a_, 3, 'Z')
        lights = []
        if not sil:
            lights = [area('key', R @ V((-9, -13, 15)), (0, 0, 5), (7, 7), 4200, (1, 0.97, 0.93)),
                      area('fill', R @ V((14, -10, 5)), (0, 0, 5), (5, 12), 1500, (0.85, 0.92, 1)),
                      area('rimL', R @ V((-11, 11, 11)), (0, 0, 6), (3, 12), 1300, (0.86, 0.93, 1)),
                      area('rimR', R @ V((11, 12, 12)), (0, 0, 6), (3, 12), 1700, (0.9, 0.95, 1))]
        # floor cyc turned to face the camera
        fl.rotation_euler = (0, 0, -a_)
        fl.hide_render = sil
        bg.inputs[0].default_value = (1, 1, 1, 1) if sil else (0.55, 0.6, 0.68, 1)
        bg.inputs[1].default_value = 1.0 if sil else 0.55
        sc.view_layers[0].material_override = mats['sil'] if sil else None
        sc.cycles.samples = 4 if sil else a.spp
        sc.view_settings.view_transform = 'Standard' if sil else 'AgX'
        sc.view_settings.look = 'None' if sil else 'AgX - Medium High Contrast'
        sc.render.filepath = os.path.join(HERE, a.out, v + '.png')
        bpy.ops.render.render(write_still=True)


main()
