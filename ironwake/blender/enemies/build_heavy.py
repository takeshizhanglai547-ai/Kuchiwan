"""HV-9 "BULWARK" - Grauwerk Consolidated Security siege walker (owner: enemy modeler, heavy lane).

A 16 m mobile blast-furnace: a slab-sided casemate on four telescoping pillar legs, each standing
on a clawed crawler foot (claws down = walk, claws up = the tracks drive the ram charge). A split
dozer mantlet closes the front like a pair of furnace doors, a twin 380 mm siege mortar sits on
the roof, two rotary guns ride the shoulders, a slewing sensor head carries the red bar and the
searchlight cluster. The cooling plant does not fit under armour: the radiator bank hangs
exposed on the BACK.

    python blender/enemies/build_heavy.py --blockout [--views a,b]    clay renders only
    python blender/enemies/build_heavy.py [--quick]                    bake + GLB (+ FBX)

Node contract (src/enemies/heavyanim.js):
    root > hull > body > { body_geo, vents,
        head (yaw) > {head_geo, eye, lamps},  mortar (yaw) > {mortar_geo, tubes (pitch) > muzzle_M0/M1},
        gun_L/R (yaw + pitch) > spin_L/R (roll about the barrel axis) > muzzle_GL/GR,
        shield_L/R (yaw about the outer hinge), radiator > radcore, muzzle_SL/SR, beacon,
        leg_FL/FR/RL/RR (aim) > strut_* (slides along the leg) > foot_* (stays level) }
    debris_0..5 (hidden shards, launched on death)
Blender coords: +Z up, the unit faces -Y, its RIGHT is -X. Feet on z = 0.

Legs, guns and shields are modelled and baked ONCE (left side) and instanced mirrored after the
bake (post_bake): same mesh data, so they cost neither atlas space nor file size.
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import ekit as K  # noqa: E402
from ekit import D, Geo, P, iw  # noqa: E402
import build_mt as MT  # noqa: E402  (pad, torn plates, rust streaks: same manufacturing logic)
import bpy  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

NAME = 'enemy_heavy'
K.BOLT_SPACING = 1.0

# ============================================================================ skeleton
BODY = (0.0, 0.0, 6.2)
HIP = (5.35, -3.3, 6.35)              # front-left; the others mirror in x / y
ANKLE = (6.15, -4.5, 1.2)
HEAD = (0.0, -3.7, 10.02)
MORTAR = (0.0, 1.5, 10.02)
TUBES = (0.0, 2.35, 11.75)
TUBE_ELEV = math.radians(56)          # rest elevation of the siege tubes (heavyanim.js HEAVY_RIG.tubeElev)
TUBE_X, TUBE_L = 0.98, 5.0
GUN = (6.0, -2.5, 9.25)
GUN_L = 4.3                           # trunnion -> muzzle
HINGE = (6.0, -6.25, 5.4)
RAD = (0.0, 4.7, 7.35)
HW = 4.7                              # casemate half width
HULL = [(-5.7, -3.7, 3.7, 5.3, 8.9, (0.3, 0.3, 0.35, 0.35)),
        (-4.3, -HW, HW, 4.7, 10.0, (0.5, 0.5, 0.9, 0.9)),
        (2.9, -HW, HW, 4.7, 10.0, (0.5, 0.5, 0.9, 0.9)),
        (4.4, -4.1, 4.1, 5.1, 9.5, (0.4, 0.4, 0.7, 0.7))]


def mx(p):
    return (-p[0], p[1], p[2])


def tile(c, thick=0.14, mat='paint_primary', hint=None, bolts=4, seam=0, hatch=None, ridge=0.0, chamfer=0.16, axis='Y'):
    """Bolted armour slab (build_mt.pad at siege-walker scale)."""
    g = MT.pad(c, thick, mat=mat, normal_hint=hint, chamfer=chamfer, inset=0.055, seam=seam, bolts=bolts,
               bolt_r=0.05, bolt_in=0.12, ridge=ridge, ridge_axis=axis, hatch=hatch, edge2=0.03)
    if mat == 'paint_primary' and not hatch and bolts:     # secondary frequency on the big oxide slabs
        o = Vector(c[0])
        g.merge(panels(g, int(abs(o.x * 71 + o.y * 37 + o.z * 13)) + 1, 1.0))
    return g


def panels(g, seed, min_area=1.6, max_side=1.5):
    """Inspection covers / seam plates on the big planar faces (ekit.panelize at walker scale)."""
    return K.panelize(g, seed, min_area=min_area, frac=0.58, max_side=max_side, min_side=0.34, weights=(0.45, 0.3, 0.25), bolt_r=0.03,
                      gap=0.025, raise_h=0.03, recess=0.045, groove=0.022)


def box(sx, sy, sz, x, y, z, mat='steel_dark', bevel=0.03, chamfer=0.0, axes='Z'):
    return P.box((sx, sy, sz), bevel=bevel, segs=1, chamfer=chamfer, chamfer_axes=axes, mat=mat).move(x, y, z)


def cyl(r, h, axis, loc, segs=24, mat='steel_dark', bevel=0.02):
    """Cylinder starting at loc and running h along axis."""
    a = Vector(axis).normalized()
    up = (0, 0, 1) if abs(a.z) < 0.9 else (0, 1, 0)
    return P.cylinder(r, h, segs, bevel=bevel, bsegs=1, mat=mat, z0=0.0).align(a, up=up, loc=loc)


def ringa(ro, ri, h, axis, loc, segs=24, mat='steel_dark', bevel=0.012):
    a = Vector(axis).normalized()
    up = (0, 0, 1) if abs(a.z) < 0.9 else (0, 1, 0)
    return P.ring(ro, ri, h, segs, bevel=bevel, bsegs=1, mat=mat, z0=0.0).align(a, up=up, loc=loc)


def rail(points, h=1.05, every=1.5, mat='hazard'):
    """Personnel handrail (human scale cue): 6-sided tubes."""
    g = Geo()
    pts = [Vector(p) for p in points]
    for a, b in zip(pts, pts[1:]):
        d = b - a
        for f, r in ((1.0, 0.035), (0.52, 0.026)):
            g.merge(cyl(r, d.length, d, a + Vector((0, 0, h * f)), segs=6, mat=mat, bevel=0.0))
        n = max(1, int(round(d.length / every)))
        for k in range(n + 1):
            g.merge(cyl(0.032, h, (0, 0, 1), a + d * (k / n), segs=6, mat='steel', bevel=0.0))
    return g


def ladder(p0, height, normal, w=0.5):
    """Climb irons: two rails and rungs standing off a wall."""
    n = Vector(normal).normalized()
    s = n.cross(Vector((0, 0, 1))).normalized()
    p = Vector(p0) + n * 0.16
    g = Geo()
    for k in (-1, 1):
        g.merge(cyl(0.03, height, (0, 0, 1), p + s * (k * w * 0.5), segs=6, mat='steel', bevel=0.0))
        for z in (0.1, height - 0.1):
            g.merge(cyl(0.03, 0.18, -n, p + s * (k * w * 0.5) + Vector((0, 0, z)), segs=6, mat='steel', bevel=0.0))
    m = int(height / 0.36)
    for i in range(m):
        g.merge(cyl(0.022, w, s, p - s * (w * 0.5) + Vector((0, 0, 0.2 + i * 0.36)), segs=6, mat='steel', bevel=0.0))
    return g


# ============================================================================ casemate
def build_body():
    B = K.Budget('body')
    g = Geo()
    hull = K.shell(HULL, 'Y', bevel=0.05, mat='paint_primary')
    hull.bm.normal_update()
    cream = hull.mi('paint_secondary')
    for f in hull.bm.faces:        # dirty-cream roof: the long-range value read
        if f.normal.z > 0.5:
            f.material_index = cream
    for y in (-2.0, 0.9):
        K.grooves(hull, [(1, 0, 0), (-1, 0, 0), (0, 0, 1)], (0, y, 0), (0, 1, 0), gap=0.05, depth=0.05, angle=20)
    K.grooves(hull, [(1, 0, 0), (-1, 0, 0)], (0, 0, 7.55), (0, 0, 1), gap=0.05, depth=0.05, angle=20)
    # furnace-door bay in the front face (the glow slits live in `vents`)
    K.hatch_at(hull, (0, -5.7, 7.1), (0, -1, 0), (4.6, 2.5), u_axis=(1, 0, 0), gap=0.06, recess=0.35, mat='steel_dark')
    g.merge(B.add('covers', panels(hull, 5)))
    g.merge(B.add('shell', hull))
    # ---- furnace door: a riveted two-leaf slab with pour lugs, behind the mantlet
    for s in (1, -1):
        g.merge(B.add('door', tile([(s * 0.16, -5.4, 6.05), (s * 1.95, -5.4, 6.05), (s * 1.95, -5.4, 6.85),
                                    (s * 0.16, -5.4, 6.85)][::s], 0.2, 'paint_dark', (0, -1, 0))))
        g.merge(B.add('door', tile([(s * 0.16, -5.4, 7.25), (s * 1.95, -5.4, 7.25), (s * 1.95, -5.4, 8.1),
                                    (s * 0.16, -5.4, 8.1)][::s], 0.2, 'paint_dark', (0, -1, 0))))
        for z in (6.4, 7.7):
            g.merge(B.add('door', K.drum((s * 2.12, -5.6, z), (0, 0, 1), 0.16, 0.6, hub=False, segs=12, profile='ring')))
        # sloped cheeks either side of the door
        g.merge(B.add('cheek', tile([(s * 2.55, -5.72, 5.5), (s * 3.65, -5.72, 5.5), (s * 3.65, -5.72, 8.6),
                                     (s * 2.55, -5.72, 8.6)][::s], 0.16, 'paint_primary', (0, -1, 0), seam=0.5)))
        g.merge(B.add('cheek', tile([(s * 3.86, -5.5, 5.5), (s * 4.72, -4.42, 5.3), (s * 4.72, -4.42, 8.9),
                                     (s * 3.86, -5.5, 8.4)][::s], 0.14, 'paint_primary', (s, -0.8, 0), seam=0)))
    # glacis: slabs up to the roof edge
    for x0, x1, m in ((-3.3, -1.75, 'paint_primary'), (-1.6, 1.6, 'paint_secondary'), (1.75, 3.3, 'paint_primary')):
        g.merge(B.add('glacis', tile([(x0, -5.62, 9.02), (x1, -5.62, 9.02), (x1, -4.45, 9.94), (x0, -4.45, 9.94)],
                                     0.16, m, (0, -1, 1), chamfer=0.12)))
    # ---- side armour: thick appliqué slabs in two rows, stand-off gap to the next
    for s in (1, -1):
        X = s * (HW + 0.01)
        for (y0, y1, z0, z1, m, sm, ht) in ((-4.1, -2.12, 7.7, 9.0, 'paint_primary', 0, None),
                                           (-1.85, 0.75, 7.7, 9.0, 'paint_secondary', 0.0, None),
                                           (1.05, 2.8, 7.7, 9.0, 'paint_primary', 0.5, None),
                                           (-1.85, 0.75, 5.35, 7.4, 'paint_primary', 0, (0.7, 0.9))):
            g.merge(B.add('side', tile([(X, y0, z0), (X, y1, z0), (X, y1, z1), (X, y0, z1)][::s], 0.17, m, (s, 0, 0),
                                       seam=sm, hatch=ht)))
        # yellow ID band + shoulder chamfer plates
        g.merge(B.add('stripe', K.strip((s * (HW + 0.18), 1.0, 7.56), (s * (HW + 0.18), 2.85, 7.56), 0.16, 0.03,
                                        (s, 0, 0), mat='paint_accent')))
        for y0, y1 in ((-4.0, -3.5), (-1.4, 0.7)):
            g.merge(B.add('side', tile([(s * 4.62, y0, 9.16), (s * 4.62, y1, 9.16), (s * 3.9, y1, 9.92),
                                        (s * 3.9, y0, 9.92)][::s], 0.1, 'paint_secondary', (s, 0, 1), bolts=0, chamfer=0.1)))
        # hip housings: cast sockets bolted to the flanks
        for fy in (HIP[1], -HIP[1]):
            g.merge(B.add('hips', K.drum((s * 4.55, fy, HIP[2]), (1, 0, 0), 1.42, 0.5, mat='paint_dark', hub=False, segs=28,
                                         profile='ring', accent='paint_dark')))
            g.merge(B.add('hips', P.bolt_circle((s * 4.8, fy, HIP[2]), (s, 0, 0), 1.24, 12, r=0.07)))
            # shock struts from the belly keel up to the socket
            g.merge(B.add('hips', K.ram((s * 2.2, fy * 0.62, 4.15), (s * 4.3, fy * 0.95, 5.35), r=0.2, segs=12, frac=0.6)))
        # conduits along the lower flank with saddle clamps
        for k, (dz, r) in enumerate(((0.0, 0.09), (0.24, 0.07))):
            g.merge(B.add('pipes', K.tube([(s * 3.7, -5.0, 4.95 + dz), (s * 4.86, -1.9, 4.95 + dz), (s * 4.86, 1.0, 4.95 + dz),
                                           (s * 3.6, 4.3, 5.4 + dz)], r, 8, mat='steel', collar_mat='steel_dark', subdiv=3)))
        for y in (-1.5, -0.4, 0.7):
            g.merge(B.add('pipes', box(0.2, 0.16, 0.56, s * 4.84, y, 5.06, bevel=0.02)))
        # gun sponson: bracketed shelf at the shoulder
        g.merge(B.add('sponson', P.prism([(-3.5, 8.55), (-1.5, 8.55), (-1.8, 7.75), (-3.2, 7.75)], 1.2, bevel=0.03, segs=1,
                                         mat='paint_dark', axis='X').move(s * 5.2, 0, 0)))
        g.merge(B.add('sponson', K.drum((s * 5.45, GUN[1], GUN[2]), (1, 0, 0), 0.52, 0.5, mat='paint_dark', hub=False,
                                        segs=20, profile='ring', accent='paint_accent')))
        g.merge(B.add('sponson', box(0.6, 1.4, 1.3, s * 4.95, GUN[1], GUN[2] - 0.2, 'paint_primary', 0.04, 0.12, 'X')))
        # smoke dischargers
        for i in range(4):
            g.merge(B.add('smoke', cyl(0.12, 0.42, (s * 0.35, -0.6, 0.72), (s * (2.1 + i * 0.32), -5.02, 9.62), segs=10,
                                       mat='steel_dark', bevel=0.0)))
        # missile boxes on the roof flanks (phase 2): 2 x 3 cells under a hinged frame
        pan, cells = K.cell_panel(1.75, 2.3, 2, 3, 0.12, 0.1, 0.22, t=0.2, mat='paint_dark', floor_mat='nozzle_inner')
        pan.rotate((22, 0, 0)).move(s * 3.35, 2.5, 11.26)
        g.merge(B.add('missiles', pan))
        g.merge(B.add('missiles', P.prism([(1.45, 10.0), (3.7, 10.0), (3.7, 11.38), (3.55, 11.42), (1.5, 10.55)], 1.78, bevel=0.03,
                                          segs=1, mat='paint_primary', axis='X').move(s * 3.35, 0, 0)))
        g.merge(B.add('missiles', K.strip((s * 4.25, 1.75, 10.32), (s * 4.25, 3.5, 10.32), 0.18, 0.02, (s, 0, 0), mat='paint_accent')))
    # ---- belly keel: a girder chassis between the legs
    keel = K.shell([(-4.6, -2.4, 2.4, 3.9, 4.9, 0.25), (3.9, -2.4, 2.4, 3.9, 4.9, 0.25)], 'Y', bevel=0.04, mat='steel_dark')
    g.merge(B.add('keel', keel))
    for y in (-3.9, -1.3, 1.3, 3.4):
        g.merge(B.add('keel', box(6.6, 0.36, 0.6, 0, y, 4.5, 'paint_dark', 0.03)))
    g.merge(B.add('keel', cyl(0.95, 0.55, (0, 0, -1), (0, 0, 3.95), 28, 'paint_dark')))
    g.merge(B.add('keel', P.bolt_circle((0, 0, 3.4), (0, 0, -1), 0.74, 8, r=0.06)))
    # ---- roof: slewing rings, hatches, walkway rail, lifting eyes
    g.merge(B.add('roof', P.banded_cylinder([(0.12, 1.75, 'steel_dark'), (0.1, 1.62, 'paint_dark')], segs=32, step=0.0)
                  .move(HEAD[0], HEAD[1] + 0.2, 9.9)))
    g.merge(B.add('roof', P.banded_cylinder([(0.14, 2.05, 'steel_dark'), (0.08, 1.9, 'paint_dark')], segs=36, step=0.0)
                  .move(MORTAR[0], MORTAR[1], 9.92)))
    g.merge(B.add('roof', P.bolt_circle((MORTAR[0], MORTAR[1], 10.06), (0, 0, 1), 1.97, 16, r=0.05)))
    for x in (-2.6, 2.6):
        g.merge(B.add('roof', tile([(x - 0.6, -2.6, 10.0), (x + 0.6, -2.6, 10.0), (x + 0.6, -1.3, 10.0), (x - 0.6, -1.3, 10.0)],
                                   0.12, 'paint_primary', (0, 0, 1), seam=0.5)))
        g.merge(B.add('roof', K.rung((x - 0.25, -1.55, 10.14), (x + 0.25, -1.55, 10.14), 0.12, (0, 0, 1), r=0.025)))
        g.merge(B.add('roof', K.lug(0.2, 0.1).move(x * 1.35, -3.3, 9.93)))
    g.merge(B.add('rail', rail([(3.7, -3.0, 9.98), (3.7, 0.9, 9.98)])))
    g.merge(B.add('rail', rail([(-3.7, -3.0, 9.98), (-3.7, 0.9, 9.98)])))
    g.merge(B.add('rail', ladder((HW + 0.18, -0.55, 5.4), 4.5, (1, 0, 0))))
    # ---- rear: engine deck, twin stacks per side, plant pipework around the radiator opening
    g.merge(B.add('rear', box(7.4, 0.5, 0.5, 0, 4.5, 9.3, 'paint_dark', 0.04, 0.1, 'X')))
    for s in (1, -1):
        for k, x in enumerate((1.55, 2.2)):
            st = P.banded_cylinder([(0.3, 0.36, 'steel_dark'), (2.0 - k * 0.35, 0.27), (0.14, 0.33, 'steel_dark'), (0.5, 0.27)],
                                   segs=16, step=0.0, mat='steel')
            g.merge(B.add('stacks', st.move(s * x, 4.35, 9.5)))
            cap = box(0.68, 0.56, 0.06, 0, 0, 0, bevel=0.01).rotate((-30, 0, 0)).move(s * x, 4.5, 12.62 - k * 0.35)
            g.merge(B.add('stacks', cap))
        g.merge(B.add('stacks', box(1.5, 0.8, 0.2, s * 1.88, 4.35, 10.5, 'paint_dark', 0.03)))
        g.merge(B.add('pipes', P.pipe_run([(s * 3.3, 4.6, 5.7), (s * 3.95, 5.1, 5.7), (s * 3.95, 5.1, 8.9), (s * 3.2, 4.5, 9.2)], 0.17,
                                          bend=0.35, segs=12, mat='steel', flanges=False)))
        g.merge(B.add('rear', K.lug(0.26, 0.14).rotate((90, 0, 0)).move(s * 3.2, 4.45, 5.4)))
    # aerial mast (beacon on top) on the rear-left corner + whip
    g.merge(B.add('mast', P.truss(3.2, 0.42, 0.42, 5, chord=0.06, member=0.035, mat='steel', axis='Z').move(-3.4, 3.4, 9.6)
                  if False else cyl(0.09, 3.7, (0, 0, 1), (-3.55, 4.0, 9.4), 10, 'steel', 0.0)))
    for z in (10.6, 11.6, 12.5):
        g.merge(B.add('mast', box(0.5, 0.05, 0.05, -3.55, 4.0, z, 'steel', 0.0)))
    g.merge(B.add('mast', cyl(0.2, 0.12, (0, 0, 1), (-3.55, 4.0, 13.05), 12, 'steel_dark')))
    g.merge(B.add('mast', K.whip(3.4, r=0.022, base_r=0.09).move(3.55, 4.0, 9.45)))
    B.report()
    return g


def build_vents():
    """Furnace glow: the pour slits of the front door + flank louvre slots (heavyanim.js drives the
    level: ember at rest, white-hot while the doors are open and in phase 2)."""
    g = Geo()
    g.merge(box(3.9, 0.05, 0.26, 0, -5.42, 7.05, 'glow', 0.0))
    g.merge(box(0.18, 0.05, 2.05, 0, -5.42, 7.08, 'glow', 0.0))
    for s in (1, -1):
        for k in range(4):
            g.merge(box(0.05, 0.9, 0.12, s * (HW + 0.03), 1.93, 5.75 + k * 0.36, 'glow', 0.0))
    return g


def build_louvres():
    """Flank louvre banks over the glow slots (merged with the body)."""
    g = Geo()
    for s in (1, -1):
        g.merge(box(0.1, 1.35, 1.75, s * (HW + 0.02), 1.93, 6.3, 'steel_dark', 0.02))
        for k in range(5):
            b = box(0.05, 1.2, 0.34, 0, 0, 0, 'paint_dark', 0.0).rotate((0, s * 35, 0))
            g.merge(b.move(s * (HW + 0.2), 1.93, 5.58 + k * 0.36))
        for y in (1.27, 2.59):
            g.merge(box(0.34, 0.1, 1.85, s * (HW + 0.15), y, 6.3, 'paint_primary', 0.02))
    return g


# ============================================================================ sensor head
def build_head():
    B = K.Budget('head')
    g = Geo()
    x, y, z = HEAD
    hs = K.shell([(y - 1.75, -1.5, 1.5, z + 0.2, z + 0.98, (0.12, 0.12, 0.2, 0.2)),
                  (y - 1.0, -1.85, 1.85, z + 0.12, z + 1.4, (0.2, 0.2, 0.4, 0.4)),
                  (y + 1.1, -1.7, 1.7, z + 0.12, z + 1.3, (0.2, 0.2, 0.4, 0.4)),
                  (y + 1.55, -1.3, 1.3, z + 0.2, z + 1.0, (0.2, 0.2, 0.3, 0.3))], 'Y', bevel=0.035, mat='paint_secondary')
    K.hatch_at(hs, (0, y - 1.75, z + 0.6), (0, -1, 0), (2.7, 0.46), u_axis=(1, 0, 0), gap=0.03, recess=0.22, mat='steel_dark')
    K.grooves(hs, [(1, 0, 0), (-1, 0, 0), (0, 0, 1)], (0, y + 0.3, 0), (0, 1, 0), gap=0.035, depth=0.035, angle=20)
    g.merge(B.add('covers', panels(hs, 9, 0.5, 0.8)))
    g.merge(B.add('shell', hs))
    # brow visor: heavy overhang above the slit, yellow lip
    g.merge(B.add('brow', P.prism([(y - 2.12, z + 0.88), (y - 1.6, z + 0.86), (y - 0.95, z + 1.42), (y - 1.3, z + 1.5),
                                   (y - 2.08, z + 1.02)], 3.0, bevel=0.025, segs=1, mat='paint_primary', axis='X')))
    g.merge(B.add('brow', box(3.02, 0.05, 0.09, 0, y - 2.13, z + 0.94, 'paint_accent', 0.0)))
    for s in (1, -1):
        g.merge(B.add('brow', P.prism([(y - 2.0, z + 0.2), (y - 1.4, z + 0.1), (y - 1.3, z + 0.9), (y - 2.0, z + 0.9)], 0.16,
                                      bevel=0.02, segs=1, mat='paint_dark', axis='X').move(s * 1.52, 0, 0)))
        # searchlight yokes at both ears: 1 large + 2 small lamps each (lenses in `lamps`)
        for (dx, dz, r) in LAMPS:
            g.merge(B.add('lamps', cyl(r * 1.02, r * 1.3, (0, 1, 0), (s * dx, y - 1.05, z + dz), 18, 'paint_dark')))
            g.merge(B.add('lamps', ringa(r * 1.14, r * 0.9, 0.12, (0, -1, 0), (s * dx, y - 1.02, z + dz), 18, 'steel')))
        g.merge(B.add('lamps', box(0.34, 0.3, 1.1, s * 2.0, y - 0.6, z + 0.75, 'steel_dark')))
        g.merge(B.add('lamps', box(0.9, 0.2, 0.14, s * 2.3, y - 0.45, z + 0.78, 'steel_dark')))
    g.merge(B.add('roof', tile([(-0.95, y - 0.7, z + 1.36), (0.95, y - 0.7, z + 1.36), (0.95, y + 0.2, z + 1.33),
                                (-0.95, y + 0.2, z + 1.33)], 0.07, 'paint_primary', (0, 0, 1), chamfer=0.1)))
    # rangefinder ears
    g.merge(B.add('roof', box(3.0, 0.3, 0.26, 0, y + 0.62, z + 1.44, 'steel_dark', 0.03)))
    for s in (1, -1):
        g.merge(B.add('roof', box(0.36, 0.42, 0.42, s * 1.5, y + 0.6, z + 1.46, 'paint_dark', 0.03)))
    B.report()
    return g


LAMPS = ((2.34, 1.14, 0.34), (2.18, 0.42, 0.2), (2.62, 0.42, 0.2))   # (x, z above HEAD, r)


def build_eye():
    """Red sensor bar: a 2.4 m slit, three lenses inside it (brightest point of the silhouette)."""
    g = Geo()
    y, z = HEAD[1] - 1.75, HEAD[2]
    g.merge(box(2.44, 0.05, 0.13, 0, y + 0.12, z + 0.68, 'lens', 0.0))
    for x, r in ((-0.85, 0.12), (0.0, 0.15), (0.85, 0.12)):
        c = Geo()
        c.merge(P.ring(r * 1.3, r * 0.98, r * 0.6, 14, bevel=0.0, bsegs=1, mat='steel', z0=0.0))
        c.merge(K.lens_dome(r, r * 0.5, iris=0.45, ring=0.0, core=0.0, segs=14, fr=[1.0, 0.7, 0.45, 0.2]))
        g.merge(c.rotate((90, 0, 0)).move(x, y + 0.1, z + 0.48))
    return g


def build_lamps():
    g = Geo()
    for s in (1, -1):
        for (dx, dz, r) in LAMPS:
            g.merge(cyl(r * 0.88, 0.03, (0, -1, 0), (s * dx, HEAD[1] - 1.06, HEAD[2] + dz), 18, 'lens', 0.0))
    return g


# ============================================================================ siege mortar
def tube_frame():
    d = Vector((0, -math.cos(TUBE_ELEV), math.sin(TUBE_ELEV)))
    return d, Vector((0, math.sin(TUBE_ELEV), math.cos(TUBE_ELEV)))     # (bore axis, up of the cradle)


def build_mortar():
    B = K.Budget('mortar')
    g = Geo()
    x, y, z = MORTAR
    ty, tz = TUBES[1], TUBES[2]
    g.merge(B.add('base', P.banded_cylinder([(0.22, 1.82, 'paint_dark'), (0.2, 1.7, 'paint_primary')], segs=32, step=0.0)
                  .move(x, y, z + 0.06)))
    for s in (1, -1):       # trunnion cheeks
        ck = P.prism([(y - 1.3, z + 0.42), (y + 1.55, z + 0.42), (ty + 0.62, tz + 0.35), (ty + 0.2, tz + 0.6), (ty - 0.45, tz + 0.5),
                      (y - 0.9, z + 0.95)], 0.36, bevel=0.035, segs=1, mat='paint_primary', axis='X')
        g.merge(B.add('cheek', ck.move(s * 2.0, 0, 0)))
        g.merge(B.add('cheek', K.drum((s * 2.24, ty, tz), (1, 0, 0), 0.44, 0.2, mat='paint_dark', hub=False, segs=20, profile='ring',
                                      accent='paint_accent')))
        g.merge(B.add('cheek', P.bolt_circle((s * 2.34, ty, tz), (s, 0, 0), 0.26, 6, r=0.045)))
        g.merge(B.add('cheek', tile([(s * 2.19, y - 0.75, z + 0.55), (s * 2.19, y + 1.2, z + 0.55), (s * 2.19, y + 1.2, z + 1.1),
                                     (s * 2.19, y - 0.55, z + 1.0)][::s], 0.07, 'paint_secondary', (s, 0, 0), chamfer=0.08)))
        d, _u = tube_frame()   # elevation rams: bed -> cradle
        g.merge(B.add('rams', K.ram((s * 1.55, y - 1.15, z + 0.5), tuple(Vector((s * 1.55, ty, tz)) + d * 1.35 - _u * 0.55), r=0.15,
                                    frac=0.55, segs=14)))
    g.merge(B.add('base', box(3.4, 0.7, 0.5, 0, y + 1.2, z + 0.62, 'steel_dark', 0.04)))
    B.report()
    return g


def build_tubes():
    B = K.Budget('tubes')
    g = Geo()
    # authored level (bore along -Y at the origin), then elevated
    for s in (1, -1):
        x = s * TUBE_X
        g.merge(B.add('tube', cyl(0.78, 1.5, (0, -1, 0), (x, 0.75, 0), 28, 'paint_primary', 0.05)))       # breech
        g.merge(B.add('tube', ringa(0.86, 0.6, 0.24, (0, -1, 0), (x, 0.45, 0), 28, 'steel_dark')))
        g.merge(B.add('tube', cyl(0.6, 1.5, (0, -1, 0), (x, -0.7, 0), 28, 'steel_dark', 0.03)))
        g.merge(B.add('tube', cyl(0.53, 1.9, (0, -1, 0), (x, -2.1, 0), 28, 'steel_dark', 0.0)))
        for k in range(3):
            g.merge(B.add('tube', ringa(0.64, 0.5, 0.12, (0, -1, 0), (x, -2.35 - k * 0.42, 0), 24, 'steel')))
        g.merge(B.add('tube', ringa(0.66, 0.5, 0.42, (0, -1, 0), (x, -1.75, 0), 28, 'hazard')))
        # flared muzzle collar with a real bore
        g.merge(B.add('tube', P.lathe([(0.55, 0.0), (0.72, 0.12), (0.74, 0.95), (0.68, 1.02), (0.46, 1.02), (0.44, 0.9), (0.42, -0.6),
                                       (0.0, -0.6)], 28, 'steel_dark').align((0, -1, 0), loc=(x, -(TUBE_L - 1.02), 0))))
        for k in range(4):     # vents round the muzzle collar
            a = math.radians(45 + 90 * k)
            g.merge(B.add('tube', box(0.2, 0.5, 0.2, x + math.cos(a) * 0.7, -(TUBE_L - 0.55), math.sin(a) * 0.7, 'steel', 0.02)))
        g.merge(B.add('tube', P.bolt_circle((x, 0.75, 0), (0, 1, 0), 0.6, 8, r=0.06)))
        # recuperator cylinder above each tube
        g.merge(B.add('recup', cyl(0.2, 2.6, (0, -1, 0), (x, 0.1, 0.86), 14, 'paint_dark')))
        g.merge(B.add('recup', cyl(0.1, 0.9, (0, -1, 0), (x, -2.4, 0.86), 12, 'chrome', 0.0)))
        g.merge(B.add('recup', box(0.34, 0.3, 0.6, x, -3.2, 0.68, 'steel_dark')))
    g.merge(B.add('cradle', box(3.3, 1.5, 0.5, 0, -0.35, -0.78, 'paint_dark', 0.05, 0.12, 'X')))
    g.merge(B.add('cradle', box(0.5, 2.2, 1.0, 0, -0.5, 0, 'paint_primary', 0.05, 0.1, 'Y')))
    g.merge(B.add('cradle', box(2.7, 0.34, 0.5, 0, -2.95, -0.2, 'steel_dark', 0.04)))
    g.merge(B.add('cradle', cyl(0.3, 4.0, (1, 0, 0), (-2.0, 0, 0), 18, 'steel')))
    g.merge(B.add('cradle', tile([(-0.6, -1.4, 0.62), (0.6, -1.4, 0.62), (0.6, 0.3, 0.62), (-0.6, 0.3, 0.62)], 0.1, 'paint_secondary',
                                 (0, 0, 1), chamfer=0.1)))
    # `-Y level` -> elevation: rotate about +X by -elev (nose up)
    g.rotate((-math.degrees(TUBE_ELEV), 0, 0)).move(*TUBES)
    B.report()
    return g


# ============================================================================ rotary gun (left)
def build_gun():
    B = K.Budget('gun')
    g = Geo()
    x, y, z = GUN
    rec = K.shell([(y - 1.2, x - 0.5, x + 0.5, z - 0.46, z + 0.5, 0.14), (y + 0.7, x - 0.62, x + 0.62, z - 0.56, z + 0.62, 0.16),
                   (y + 1.5, x - 0.46, x + 0.46, z - 0.4, z + 0.44, 0.14)], 'Y', bevel=0.03, mat='paint_primary')
    K.grooves(rec, [(1, 0, 0), (-1, 0, 0), (0, 0, 1)], (0, y + 0.1, 0), (0, 1, 0), gap=0.03, depth=0.03, angle=20)
    g.merge(B.add('rec', rec))
    g.merge(B.add('rec', tile([(x + 0.57, y - 0.75, z - 0.3), (x + 0.6, y + 0.5, z - 0.34), (x + 0.6, y + 0.5, z + 0.38),
                               (x + 0.57, y - 0.75, z + 0.32)], 0.07, 'paint_secondary', (1, 0, 0), chamfer=0.08)))
    g.merge(B.add('rec', cyl(0.62, 1.1, (0, 0, -1), (x - 0.05, y + 0.95, z + 0.05), 20, 'paint_dark')))      # ammo drum
    g.merge(B.add('rec', ringa(0.66, 0.5, 0.1, (0, 0, -1), (x - 0.05, y + 0.95, z - 0.45), 20, 'paint_accent')))
    g.merge(B.add('rec', ringa(0.52, 0.36, 0.3, (0, -1, 0), (x, y - 1.15, z), 20, 'steel_dark')))
    g.merge(B.add('chute', K.tube([(x - 0.35, y + 0.55, z - 0.5), (x - 0.6, y + 0.5, z - 0.95), (x - 1.0, y + 0.9, z - 1.0)], 0.17, 8,
                                  mat='rubber', rib_amp=0.02, rib_freq=8.0, subdiv=3)))
    g.merge(B.add('fins', box(0.6, 0.9, 0.12, x, y - 0.3, z + 0.62, 'steel_dark', 0.02)))
    for k in range(5):
        g.merge(B.add('fins', box(0.5, 0.05, 0.14, x, y - 0.68 + k * 0.18, z + 0.72, 'steel', 0.0)))
    B.report()
    return g


def build_spin():
    g = Geo()
    x, y, z = GUN
    L = GUN_L - 1.3
    y0 = y - 1.3
    for k in range(6):
        a = math.tau * k / 6
        g.merge(cyl(0.085, L, (0, -1, 0), (x + math.cos(a) * 0.25, y0, z + math.sin(a) * 0.25), 10, 'steel_dark', 0.0))
    for t, h, r in ((0.02, 0.2, 0.42), (0.42, 0.12, 0.39), (0.8, 0.12, 0.39), (0.94, 0.1, 0.37)):
        g.merge(cyl(r, h, (0, -1, 0), (x, y0 - L * t, z), 18, 'steel', 0.015))
    g.merge(cyl(0.12, L * 0.9, (0, -1, 0), (x, y0, z), 8, 'steel_dark', 0.0))
    return g


# ============================================================================ split mantlet (left half)
# The slab is authored in its own plane: u = x (outboard), v = height, then raked back and yawed into
# the V prow. shield_pt(u, v, w) = world point, w metres in FRONT of the slab's front face.
SH_YAW, SH_RAKE = math.radians(12), math.radians(8)
SH_OUT = [(0.08, 0.55), (3.95, 0.55), (4.55, 2.35), (6.35, 2.55), (6.85, 3.2), (6.85, 6.5), (5.5, 7.95), (1.75, 9.35), (1.2, 8.55),
          (0.08, 8.55)]


def shield_mat():
    n = Vector((math.sin(SH_YAW) * math.cos(SH_RAKE), -math.cos(SH_YAW) * math.cos(SH_RAKE), math.sin(SH_RAKE)))
    u = Vector((math.cos(SH_YAW), math.sin(SH_YAW), 0.0))
    v = n.cross(u).normalized()
    if v.z < 0:
        v = -v
    o = Vector((0.0, -9.65, 0.0))
    return Matrix(((u.x, v.x, n.x, o.x), (u.y, v.y, n.y, o.y), (u.z, v.z, n.z, o.z), (0, 0, 0, 1)))


def shield_pt(u, v, w=0.0):
    return shield_mat() @ Vector((u, v, w))


def build_shield():
    B = K.Budget('shield')
    g = Geo()
    slab = P.plate(P.fillet(SH_OUT, 0.18, 1), 0.34, bevel=0.0, segs=1, mat='steel_dark', inset=0.05).move(0, 0, -0.34)
    g.merge(B.add('slab', slab))

    def T(pts, mat='paint_primary', th=0.2, **kw):
        c = [(p[0], p[1], 0.0) for p in pts]
        return tile(c, th, mat, (0, 0, 1), **kw)
    # furnace-door construction: a riveted beam grid (one post, two transoms) with slabs set between
    def beam(u0, v0, u1, v1, w=0.36, h=0.42, mat='paint_dark', bolts=0):
        d = Vector((u1 - u0, v1 - v0, 0))
        b = P.box((d.length, w, h), bevel=0.0, segs=1, chamfer=0.09, chamfer_axes='X', mat=mat)
        b.rotate((0, 0, math.degrees(math.atan2(d.y, d.x)))).move((u0 + u1) * 0.5, (v0 + v1) * 0.5, h * 0.5 - 0.03)
        g.merge(B.add('beams', b))
        for k in range(bolts):
            f = (k + 0.5) / bolts
            g.merge(B.add('beams', MT.cheap_bolt(0.085).move(u0 + d.x * f, v0 + d.y * f, h - 0.035)))
    g.merge(B.add('tiles', T([(0.32, 1.72), (4.02, 1.72), (4.16, 2.1), (4.16, 3.32), (0.32, 3.32)], th=0.2, seam=0.52)))
    g.merge(B.add('tiles', T([(0.32, 3.84), (4.16, 3.84), (4.16, 5.7), (3.75, 6.1), (0.32, 6.1)], 'paint_secondary', th=0.27)))
    g.merge(B.add('tiles', T([(0.32, 6.62), (1.72, 6.62), (1.72, 8.0), (1.4, 8.42), (0.32, 8.42)], th=0.2)))
    g.merge(B.add('tiles', T([(1.88, 6.62), (4.16, 6.62), (4.16, 8.24), (1.88, 9.1)], th=0.26)))
    g.merge(B.add('tiles', T([(4.76, 2.66), (6.22, 2.76), (6.72, 3.3), (6.72, 4.75), (4.76, 4.4)], th=0.16)))
    g.merge(B.add('tiles', T([(4.76, 4.56), (6.72, 4.92), (6.72, 6.42), (5.42, 7.78), (4.76, 7.95)], th=0.2, seam=0)))
    beam(4.46, 1.75, 4.46, 8.05, 0.44, 0.46, 'paint_dark', 7)
    beam(0.28, 3.58, 4.25, 3.58, 0.34, 0.4, 'paint_dark', 5)
    beam(0.28, 6.36, 4.25, 6.36, 0.34, 0.4, 'paint_dark', 5)
    for (u, v, su, sv) in ((4.24, 3.76, -1, 1), (4.24, 6.18, -1, -1), (4.24, 3.4, -1, -1), (4.24, 6.54, -1, 1)):   # gussets
        gp = [(u, v), (u + su * 0.62, v), (u, v + sv * 0.62)]
        if P.poly_area(gp) < 0:
            gp.reverse()
        g.merge(B.add('beams', P.plate(gp, 0.34, bevel=0.0, segs=1, mat='paint_dark', inset=0.03)))
    # scorch louvres let furnace heat out of the upper slab, tow eyes on the lower transom
    lv = P.louvres(1.5, 0.95, count=5, depth=0.08, angle=30, thickness=0.05, mat='steel_dark', side_mat='paint_dark')
    g.merge(B.add('tiles', lv.move(3.05, 7.45, 0.25)))
    for u in (0.95, 3.4):
        g.merge(B.add('beams', K.lug(0.24, 0.16, mat='paint_accent').rotate((90, 0, 0)).move(u, 3.58, 0.36)))
    # rim bar along the split edge (interlocking lip) + yellow ID course
    g.merge(B.add('rim', box(0.2, 7.9, 0.5, 0.12, 4.6, 0.0, 'steel', 0.03)))
    for v in (1.6, 3.58, 6.36, 8.1):
        g.merge(B.add('rim', box(0.4, 0.5, 0.7, 0.24, v, 0.0, 'paint_dark', 0.04)))
    g.merge(B.add('rim', K.strip((5.0, 4.36, 0.2), (6.6, 4.62, 0.2), 0.18, 0.025, (0, 0, 1), mat='paint_accent')))
    # dozer lip: curved cutting edge with replaceable teeth, hazard band above it
    lip = P.prism([(-0.36, 1.62), (0.12, 1.62), (0.34, 1.05), (0.82, 0.38), (0.9, 0.18), (0.62, 0.22), (0.02, 0.7), (-0.36, 0.9)], 3.85,
                  bevel=0.03, segs=1, mat='steel_dark', axis='X')
    # prism axis X extrudes the (y, z) outline: y -> plate normal w, z -> plate height v
    M = Matrix(((1, 0, 0, 2.05), (0, 0, 1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
    lip.transform(M)
    lip.fix_normals()
    g.merge(B.add('lip', lip))
    g.merge(B.add('lip', K.strip((0.3, 1.42, 0.2), (3.8, 1.42, 0.2), 0.34, 0.03, (0, 0.1, 1), mat='hazard')))
    for i in range(5):
        t = P.frustum((0.52, 0.34), (0.4, 0.12), 0.62, bevel=0.02, segs=1, mat='steel').rotate((62, 0, 0))
        g.merge(B.add('teeth', t.move(0.45 + i * 0.8, 0.34, 0.72)))
        g.merge(B.add('teeth', MT.cheap_bolt(0.07).move(0.45 + i * 0.8, 0.62, 0.62)))
    # back: ribs, hinge spine, two rams' lugs
    for u in (0.9, 2.4, 3.9):
        g.merge(B.add('ribs', box(0.24, 6.0 if u < 3 else 5.2, 0.42, u, 4.9, -0.54, 'paint_dark', 0.03)))
    for v in (3.0, 5.2, 7.2):
        g.merge(B.add('ribs', box(5.6 if v < 7 else 4.0, 0.3, 0.5, 3.2 if v < 7 else 2.6, v, -0.58, 'paint_dark', 0.03)))
    g.transform(shield_mat())
    # hinge arms back to the hull pivot (stay with the mantlet)
    hx, hy, hz = HINGE
    for z in (4.6, 6.5):
        p = shield_pt(5.2, z, -0.6)
        g.merge(B.add('arms', K.ram((hx, hy, z), tuple(p), r=0.24, frac=0.7, segs=12)))
        g.merge(B.add('arms', cyl(0.34, 0.6, (0, 0, 1), (hx, hy, z - 0.3), 16, 'paint_dark')))
        q = shield_pt(3.0, z, -0.7)
        g.merge(B.add('arms', K.ram((hx - 0.1, hy, z), tuple(q), r=0.17, frac=0.6, segs=12)))
    B.report()
    return g


def build_hinge():
    """Hull-side hinge brackets of the mantlet (merged with the body; survive the shield break)."""
    g = Geo()
    hx, hy, hz = HINGE
    for s in (1, -1):
        g.merge(cyl(0.2, 3.4, (0, 0, 1), (s * hx, hy, 3.95), 14, 'steel'))
        for z in (4.05, 5.55, 7.1):
            g.merge(cyl(0.38, 0.4, (0, 0, 1), (s * hx, hy, z), 16, 'steel_dark'))
            d = Vector((s * hx, hy, z + 0.2)) - Vector((s * 3.9, -4.9, z + 0.2))
            b = P.box((0.5, 0.36, d.length), bevel=0.03, segs=1, mat='paint_dark')
            from iwkit.core import look_rotation
            b.transform(Matrix.Translation(Vector((s * 3.9, -4.9, z + 0.2)) + d * 0.5) @ look_rotation(d, (0, 0, 1)).to_4x4())
            g.merge(b)
    return g


# ============================================================================ radiator bank (weak spot)
def build_radiator():
    B = K.Budget('radiator')
    g = Geo()
    x, y, z = RAD
    # frame: four chunky members, hoses in and out; nothing covers the fins
    for zz in (z - 1.95, z + 1.75):
        g.merge(B.add('frame', box(6.7, 1.5, 0.36, 0, y + 0.55, zz, 'paint_dark', 0.04, 0.1, 'X')))
    for s in (1, -1):
        g.merge(B.add('frame', box(0.4, 1.5, 3.9, s * 3.2, y + 0.55, z - 0.1, 'paint_dark', 0.04, 0.1, 'Z')))
        g.merge(B.add('frame', P.bolt_row((s * 3.2, y + 1.31, z - 1.6), (s * 3.2, y + 1.31, z + 1.4), 5, (0, 1, 0), r=0.06)))
        g.merge(B.add('frame', cyl(0.42, 3.4, (0, 0, 1), (s * 1.08, y + 1.0, z - 1.8), 18, 'steel', 0.03)))   # header tanks
        for dz in (-1.2, -0.1, 1.0):
            g.merge(B.add('frame', ringa(0.48, 0.38, 0.16, (0, 0, 1), (s * 1.08, y + 1.0, z + dz), 18, 'steel_dark', 0.0)))
    # fins: broad dark plates between glowing cores
    n = 19
    for i in range(n):
        fx = -2.85 + 5.7 * i / (n - 1)
        if abs(abs(fx) - 1.08) < 0.34:
            continue
        g.merge(B.add('fins', box(0.07, 1.25, 3.3, fx, y + 0.72, z - 0.1, 'steel_dark', 0.0)))
    for zz in (z - 1.0, z + 0.0, z + 1.0):
        g.merge(B.add('fins', box(5.9, 0.12, 0.12, 0, y + 1.38, zz, 'steel', 0.015)))
    # circulation pipes over the top, expansion tank, hazard kick plate
    for s in (1, -1):
        g.merge(B.add('pipes', P.pipe_run([(s * 1.08, y + 1.0, z + 1.5), (s * 1.08, y + 1.0, z + 2.5), (s * 1.08, y - 0.2, z + 2.5)], 0.2,
                                          bend=0.35, segs=12, mat='steel', flanges=False)))
        g.merge(B.add('pipes', K.tube([(s * 2.6, y + 0.9, z - 1.9), (s * 2.5, y + 1.0, z - 2.6), (s * 1.6, y + 0.1, z - 2.9),
                                       (s * 1.2, y - 0.8, z - 2.8)], 0.16, 8, mat='rubber', rib_amp=0.015, rib_freq=6.0, subdiv=3)))
    g.merge(B.add('pipes', cyl(0.4, 1.5, (1, 0, 0), (-0.75, y + 0.8, z + 2.35), 18, 'paint_accent', 0.05)))
    g.merge(B.add('frame', box(6.4, 0.05, 0.3, 0, y + 1.33, z - 1.95, 'hazard', 0.0)))
    B.report()
    return g


def build_radcore():
    """Glowing exchanger core between the fins."""
    x, y, z = RAD
    g = Geo()
    g.merge(box(5.7, 0.06, 3.3, 0, y + 0.3, z - 0.1, 'glow', 0.0))
    # exchanger tubes just under the fin tips: the glow has to read from any angle behind it
    for k in range(4):
        g.merge(box(5.7, 0.3, 0.36, 0, y + 1.05, z - 1.35 + k * 0.82, 'glow', 0.0))
    return g


# ============================================================================ leg (front left)
def leg_axis():
    d = Vector(ANKLE) - Vector(HIP)
    return d.normalized(), d.length


def build_leg():
    """Outer sleeve: hip knuckle, armoured column, guide shoes. The strut slides inside it."""
    B = K.Budget('leg')
    g = Geo()
    d, L = leg_axis()
    H = Vector(HIP)
    # knuckle: a drum in the flank socket with a yoke wrapped round it
    g.merge(B.add('hip', K.drum((HIP[0] - 0.02, HIP[1], HIP[2]), (1, 0, 0), 1.2, 1.5, mat='paint_dark', hub=False, segs=28,
                                profile='ring', accent='paint_dark')))
    g.merge(B.add('hip', ringa(0.86, 0.5, 0.14, (1, 0, 0), (HIP[0] + 0.72, HIP[1], HIP[2]), 24, 'steel')))
    g.merge(B.add('hip', P.bolt_circle((HIP[0] + 0.76, HIP[1], HIP[2]), (1, 0, 0), 1.0, 10, r=0.065)))
    g.merge(B.add('hip', cyl(0.42, 0.22, (1, 0, 0), (HIP[0] + 0.72, HIP[1], HIP[2]), 20, 'paint_accent')))
    p0, p1 = H + d * 0.35, H + d * 3.25
    col = K.limb(p0, p1, [(0.0, -0.85, 0.85, -0.95, 0.95, 0.24), (0.35, -0.98, 0.98, -1.1, 1.1, 0.26),
                          (0.88, -0.98, 0.98, -1.1, 1.1, 0.26), (1.0, -0.88, 0.88, -1.0, 1.0, 0.22)], mat='paint_primary', bevel=0.04)
    g.merge(B.add('column', col))
    M, _ = K.frame_along(p0, p1)

    def pt(a, b, t):      # a = outboard, b across the sagittal plane, t metres down the column
        return tuple(M @ Vector((a, b, t)))
    for (a, m, sm) in ((1.0, 'paint_primary', 0.42), (-1.0, 'paint_primary', 0)):      # outer / inner slabs
        g.merge(B.add('slabs', tile([pt(a, -0.72, 0.95), pt(a, 0.72, 0.95), pt(a, 0.72, 2.6), pt(a, -0.72, 2.6)], 0.14, m,
                                    M.to_3x3() @ Vector((a, 0, 0)), seam=sm)))
    for b in (1.12, -1.12):
        g.merge(B.add('slabs', tile([pt(-0.62, b, 0.9), pt(0.62, b, 0.9), pt(0.62, b, 2.6), pt(-0.62, b, 2.6)], 0.14,
                                    'paint_secondary' if (M.to_3x3() @ Vector((0, b, 0))).y < 0 else 'paint_primary',
                                    M.to_3x3() @ Vector((0, b, 0)), ridge=0.06)))
    # collar at the sleeve mouth (yellow band, wiper ring)
    g.merge(B.add('collar', K.limb(H + d * 3.02, H + d * 3.4, [(0, -1.08, 1.08, -1.2, 1.2, 0.3), (1, -1.08, 1.08, -1.2, 1.2, 0.3)],
                                   mat='steel_dark', bevel=0.035)))
    # jacking cylinders: barrels ride the sleeve at both sagittal edges (rods in the strut)
    for b in (1.42, -1.42):
        a0, a1 = Vector(pt(0.0, b, 0.5)), Vector(pt(0.0, b, 2.95))
        g.merge(B.add('jacks', cyl(0.25, (a1 - a0).length, a1 - a0, a0, 14, 'paint_dark')))
        for t in (0.75, 2.6):
            g.merge(B.add('jacks', ringa(0.31, 0.22, 0.2, a1 - a0, Vector(pt(0.0, b, t)), 14, 'steel')))
            g.merge(B.add('jacks', box(0.36, 0.3, 0.3, *pt(0.0, b * 0.86, t + 0.1), 'steel_dark', 0.02)))
    # hydraulic feed down the inner side
    for j, (a, r) in enumerate(((-0.35, 0.07), (-0.1, 0.055), (0.12, 0.055))):
        g.merge(B.add('hoses', K.tube([tuple(H + Vector((-0.4, 1.0, -0.5 - j * 0.1))), pt(a, 1.32, 1.0), pt(a, 1.3, 2.9)], r, 6, mat='rubber',
                                      subdiv=3)))
    B.report()
    return g


def build_strut():
    """Inner column (bare machined steel) + jack rods + the ankle fork."""
    g = Geo()
    d, L = leg_axis()
    H, A = Vector(HIP), Vector(ANKLE)
    g.merge(K.limb(H + d * 1.35, A - d * 0.35, [(0, -0.68, 0.68, -0.74, 0.74, 0.2), (1, -0.68, 0.68, -0.74, 0.74, 0.2)], mat='steel',
                   bevel=0.04))
    M, _ = K.frame_along(H, A)
    for b in (1.42, -1.42):
        a0, a1 = M @ Vector((0, b, 1.6)), M @ Vector((0, b * 0.8, L - 0.55))
        g.merge(cyl(0.13, (a1 - a0).length, a1 - a0, a0, 14, 'chrome', 0.0))
        g.merge(box(0.44, 0.44, 0.44, *a1, 'steel_dark', 0.03))
    for k in range(4):          # rack teeth down the outer face (mechanical scale read)
        g.merge(box(0.1, 0.9, 0.14, *(M @ Vector((0.7, 0, 3.55 + k * 0.28))), 'steel_dark', 0.0))
    for s in (1, -1):
        g.merge(box(0.3, 1.3, 1.25, A.x + s * 0.72, A.y, A.z + 0.1, 'paint_dark', 0.04, 0.3, 'X'))
        g.merge(P.bolt_circle((A.x + s * 0.88, A.y, A.z), (s, 0, 0), 0.4, 6, r=0.06))
    g.merge(box(1.7, 1.45, 0.4, A.x, A.y, A.z + 0.72, 'paint_dark', 0.04, 0.1, 'Z'))
    return g


def track_loop(xc, yc, L, H, w, n_seg=5):
    """Crawler belt: a stadium prism with grouser bars on the outside."""
    g = Geo()
    r = H * 0.5
    pts = []
    for k in range(n_seg + 1):
        a = -math.pi / 2 + math.pi * k / n_seg
        pts.append((yc + L * 0.5 - r + math.cos(a) * r, r + math.sin(a) * r))
    for k in range(n_seg + 1):
        a = math.pi / 2 + math.pi * k / n_seg
        pts.append((yc - L * 0.5 + r + math.cos(a) * r, r + math.sin(a) * r))
    g.merge(P.prism(pts, w, bevel=0.0, segs=1, mat='rubber', axis='X').move(xc, 0, 0))
    # grousers
    per = 2 * (L - H) + math.tau * r
    n = int(per / 0.42)
    for i in range(n):
        s = per * i / n
        if s < L - H:
            p, a = (yc - (L - H) * 0.5 + s, H), 0.0
        elif s < L - H + math.pi * r:
            a = -(s - (L - H)) / r
            p = (yc + (L - H) * 0.5 - math.sin(a) * r, r + math.cos(a) * r)
        elif s < 2 * (L - H) + math.pi * r:
            p, a = (yc + (L - H) * 0.5 - (s - (L - H) - math.pi * r), 0.0), math.pi
        else:
            a = math.pi - (s - 2 * (L - H) - math.pi * r) / r
            p = (yc - (L - H) * 0.5 - math.sin(a) * r, r + math.cos(a) * r)
        b = P.box((w + 0.06, 0.2, 0.09), bevel=0.0, segs=1, mat='steel_dark').rotate((math.degrees(a), 0, 0))
        g.merge(b.move(xc, p[0], p[1]))
    return g


def build_foot():
    B = K.Budget('foot')
    g = Geo()
    ax, ay, az = ANKLE
    H = 1.24
    g.merge(B.add('ankle', cyl(0.5, 1.9, (1, 0, 0), (ax - 0.95, ay, az), 22, 'steel')))
    g.merge(B.add('ankle', box(1.05, 1.9, 0.9, ax, ay, 0.62, 'paint_dark', 0.05, 0.16, 'X')))
    for s in (1, -1):
        xc = ax + s * 0.92
        g.merge(B.add('belt', track_loop(xc, ay, 4.3, H, 0.72)))
        # outer frame: skirt with road-wheel hubs peeking out
        xs = xc + s * 0.4
        g.merge(B.add('skirt', tile([(xs, ay - 1.45, 0.52), (xs, ay + 1.45, 0.52), (xs, ay + 1.2, 1.12), (xs, ay - 1.2, 1.12)][::s], 0.08,
                                    'paint_primary' if s > 0 else 'paint_dark', (s, 0, 0), chamfer=0.08, bolts=4 if s > 0 else 0)))
        for y in (-1.5, -0.5, 0.5, 1.5):
            g.merge(B.add('wheels', cyl(0.3, 0.12, (s, 0, 0), (xc + s * 0.34, ay + y, 0.4 if abs(y) < 1 else 0.62), 14, 'steel')))
        # mudguard over the belt
        g.merge(B.add('guard', box(0.8, 3.1, 0.1, xc, ay, H + 0.12, 'paint_primary' if s > 0 else 'paint_dark', 0.02)))
    g.merge(B.add('guard', K.strip((ax + 0.55, ay - 1.52, H + 0.17), (ax + 1.3, ay - 1.52, H + 0.17), 0.3, 0.02, (0, 0, 1), mat='hazard')))
    # claws: three forward spades on a hinge bar, two at the heel
    for fy, xs, m in ((-1, (-0.95, 0.0, 0.95), 1.0), (1, (-0.5, 0.5), 0.8)):
        y0 = ay + fy * 2.05
        g.merge(B.add('claws', cyl(0.18, 2.6 if m == 1.0 else 1.7, (1, 0, 0), (ax - (1.3 if m == 1.0 else 0.85), y0 + fy * 0.12, 0.78), 14, 'steel')))
        for x in xs:
            cl = P.prism([(y0 - fy * 0.12, 1.12), (y0 + fy * 0.5 * m, 1.02), (y0 + fy * 0.98 * m, 0.5), (y0 + fy * 1.08 * m, 0.0),
                          (y0 + fy * 0.62 * m, 0.24), (y0 + fy * 0.34, 0.5), (y0 - fy * 0.12, 0.52)][::fy], 0.5, bevel=0.025, segs=1,
                         mat='paint_dark', axis='X')
            cl.fix_normals()
            g.merge(B.add('claws', cl.move(ax + x, 0, 0)))
            g.merge(B.add('claws', K.ram((ax + x, ay + fy * 1.2, 1.06), (ax + x, y0 + fy * 0.42, 1.1), r=0.12, frac=0.5, segs=10, boot=False)))
    B.report()
    return g


def build_beacon():
    g = Geo()
    g.merge(P.dome(0.17, 0.26, 14, 3, mat='lens').move(-3.55, 4.0, 13.17))
    return g


# ============================================================================ debris
DEBRIS = [(2.6, 1.9, 0.2, 'paint_secondary', 14), (2.2, 1.5, 0.18, 'paint_primary', 0), (1.7, 1.2, 0.16, 'paint_primary', 26),
          (1.4, 1.0, 0.14, 'paint_dark', -20), (1.5, 0.8, 0.16, 'hazard', 22), (1.1, 0.9, 0.3, 'steel_dark', 0)]


def debris_home(k):
    return (15.0 + (k % 3) * 3.4, 1.0 + (k // 3) * 3.4, 4.0)


def build_debris(k, rng):
    w, h, th, mat, bend = DEBRIS[k]
    g = Geo()
    g.merge(P.plate(MT._torn_plate(rng, w, h), th, bevel=0.0, segs=1, mat=mat, inset=0.05))
    for x, y in ((-0.36, -0.32), (-0.36, 0.3), (0.2, -0.32)):
        g.merge(MT.cheap_bolt(0.06).move(w * x, h * y, th - 0.005))
    g.merge(box(w * 0.7, 0.14, 0.14, 0, 0, -0.07, 'steel_dark', 0.0))
    MT._bare_edges(g)
    if bend:
        MT._bend(g, bend, at_x=w * 0.14)
    return g


# ============================================================================ assembly
MIRROR = []     # (source part, new part, parent pivot, scale) instanced after the bake


def build(a):
    import random
    MIRROR.clear()
    a.pivot('hull', (0, 0, 0))
    a.pivot('body', BODY, parent='hull')
    a.pivot('vents', (0, -5.4, 7.0), parent='body', iw_eye_color='#FF7A1A', iw_eye_strength=5.0)
    a.pivot('head', HEAD, parent='body')
    a.pivot('eye', (0, HEAD[1] - 1.7, HEAD[2] + 0.62), parent='head', iw_eye_color='#FF2A2A', iw_eye_strength=9.0)
    a.pivot('lamps', (0, HEAD[1] - 1.1, HEAD[2] + 0.8), parent='head', iw_eye_color='#DCE8F0', iw_eye_strength=9.0)
    a.pivot('mortar', MORTAR, parent='body')
    a.pivot('tubes', TUBES, parent='mortar')
    d, _u = tube_frame()
    for i, s in enumerate((1, -1)):
        p = Vector(TUBES) + Vector((s * TUBE_X, 0, 0)) + d * TUBE_L
        a.muzzle(f'muzzle_M{i}', tuple(p), fire=tuple(d), parent='tubes')
    a.pivot('radiator', RAD, parent='body')
    a.pivot('radcore', RAD, parent='radiator', iw_eye_color='#FF6A1A', iw_eye_strength=5.0)
    a.pivot('beacon', (-3.55, 4.0, 13.2), parent='body', iw_eye_color='#FF2A2A', iw_eye_strength=18.0)
    for S, m in (('L', lambda p: p), ('R', mx)):
        a.pivot('gun_' + S, m(GUN), parent='body')
        a.pivot('spin_' + S, m(GUN), parent='gun_' + S)
        a.muzzle('muzzle_G' + S, m((GUN[0], GUN[1] - GUN_L, GUN[2])), fire=(0, -1, 0), parent='gun_' + S)
        a.pivot('shield_' + S, m(HINGE), parent='body')
        a.muzzle('muzzle_S' + S, m((3.35, 2.5, 11.4)), fire=(0, -0.37, 0.93), parent='body')
    for F, fy in (('F', 1), ('R', -1)):
        for S, sx in (('L', 1), ('R', -1)):
            n = F + S
            a.pivot('leg_' + n, (HIP[0] * sx, HIP[1] * fy, HIP[2]), parent='body')
            a.pivot('strut_' + n, (HIP[0] * sx, HIP[1] * fy, HIP[2]), parent='leg_' + n)
            a.pivot('foot_' + n, (ANKLE[0] * sx, ANKLE[1] * fy, ANKLE[2]), parent='strut_' + n)
    for k in range(len(DEBRIS)):
        a.pivot(f'debris_{k}', debris_home(k), iw_debris=1, iw_debris_speed=0.5 if k < 2 else 1.0, iw_half=round(DEBRIS[k][2] * 0.5 + 0.02, 3))
    tris = {}

    def put(name, g, parent):
        g.cull_inside()
        K.drop_hidden(g)
        ob = a.part(name, g, parent=parent)
        tris[name] = iw.tri_count([ob])
        return ob

    def inst(src, parent, sx=1, sy=1):
        MIRROR.append((src, parent + '_geo', parent, (sx, sy, 1)))

    with iw.timed('model'):
        body = build_body()
        body.merge(build_louvres(), build_hinge())
        put('body_geo', body, 'body')
        put('vents_geo', build_vents(), 'vents')
        put('head_geo', build_head(), 'head')
        put('eye_geo', build_eye(), 'eye')
        put('lamps_geo', build_lamps(), 'lamps')
        put('mortar_geo', build_mortar(), 'mortar')
        put('tubes_geo', build_tubes(), 'tubes')
        put('radiator_geo', build_radiator(), 'radiator')
        put('radcore_geo', build_radcore(), 'radcore')
        put('beacon_geo', build_beacon(), 'beacon')
        put('gun_L_geo', build_gun(), 'gun_L')
        put('spin_L_geo', build_spin(), 'spin_L')
        put('shield_L_geo', build_shield(), 'shield_L')
        put('leg_FL_geo', build_leg(), 'leg_FL')
        put('strut_FL_geo', build_strut(), 'strut_FL')
        put('foot_FL_geo', build_foot(), 'foot_FL')
        for n in ('gun', 'spin', 'shield'):
            inst(f'{n}_L_geo', f'{n}_R', sx=-1)
        for n in ('leg', 'strut', 'foot'):
            inst(f'{n}_FL_geo', f'{n}_FR', sx=-1)
            inst(f'{n}_FL_geo', f'{n}_RL', sy=-1)
            inst(f'{n}_FL_geo', f'{n}_RR', sx=-1, sy=-1)
        rng = random.Random(909)
        for k in range(len(DEBRIS)):
            put(f'debris_{k}_geo', build_debris(k, rng).move(*debris_home(k)), f'debris_{k}')
    return tris


def add_instances(a):
    """Mirrored copies share the baked mesh (materials + UVs) of the left-hand part."""
    have = {o.name: o for o in a.parts}
    for src, name, parent, sc in MIRROR:
        if name in have:
            continue
        s = have[src]
        o = bpy.data.objects.new(name, s.data)
        a.col.objects.link(o)
        o.parent = a.pivots[parent]
        o.matrix_parent_inverse = Matrix.Identity(4)
        o.matrix_basis = Matrix.Diagonal((sc[0], sc[1], sc[2], 1.0)) @ s.matrix_basis
        a.parts.append(o)
    bpy.context.view_layer.update()


def post_bake(a):
    for k in range(len(DEBRIS)):
        ob = a.pivots.get(f'debris_{k}')
        for o in (ob.children if ob else []):
            o.hide_render = True
    add_instances(a)


def add_decals(a):
    C, BK = (189, 179, 154), D.BLACK
    n = (shield_mat().to_3x3() @ Vector((0, 0, 1)))
    up = (shield_mat().to_3x3() @ Vector((0, 1, 0)))
    nR, upR = Vector((-n.x, n.y, n.z)), Vector((-up.x, up.y, up.z))
    # mantlet: unit number on one leaf, company mark on the other
    p = shield_pt(2.1, 4.95, 0.3)
    K.card(a, D.text_decal('HV-9', px=420, color=BK, worn=0.3), mx(p), nR, up=upR, size=(2.9, None), parent='shield_R', density=150)
    K.card(a, K.grauwerk_mark(512), tuple(p), n, up=up, size=(1.55, None), parent='shield_L', density=170)
    p = shield_pt(5.7, 3.75, 0.2)
    K.card(a, D.warning_label('DANGER', '接近禁止', ('KEEP CLEAR 30 m', '作動半径内立入禁止'), w=720, colors=(D.YELLOW, BK)), tuple(p), n,
           up=up, size=(1.1, None), parent='shield_L', density=240)
    K.card(a, D.text_decal(['MAX 90t', '荷重注意'], px=170, color=C, worn=0.35), mx(p), nR, up=upR, size=(1.0, None), parent='shield_R',
           density=240)
    for s in (1, -1):
        X = s * (HW + 0.2)
        K.card(a, D.text_decal('HV-9', px=420, color=BK, worn=0.3), (X, -0.72, 8.36), (s, 0, 0), size=(1.85, None), parent='body', density=200)
        K.card(a, D.text_decal(['BULWARK', 'GC-SEC  PIER 7'], px=170, color=C, worn=0.35), (X, -3.12, 8.36), (s, 0, 0), size=(1.3, None),
               parent='body', density=220)
        K.card(a, K.id_bars(256, 64, seed=71 + s), (X, 0.05, 7.05), (s, 0, 0), size=(1.0, None), parent='body', density=150)
        K.card(a, D.warning_label('HOT', '高温注意', ('COOLING PLANT', '接触厳禁'), w=720), (s * 3.2, RAD[1] + 1.32, RAD[2] + 0.75), (0, 1, 0),
               size=(0.36, None), parent='radiator', density=300)
        K.card(a, D.text_decal(['NO STEP', '踏むな'], px=150, color=BK, worn=0.35), (s * 2.6, -1.95, 10.13), (0, 0, 1), up=(0, -1, 0),
               size=(0.8, None), parent='body', density=200)
        a.decal(MT.rust_streaks(seed=90 + s, n=14), (X, -0.5, 8.1), (s, 0, 0), up=(0, 0, 1), size=(2.6, 1.8), depth=0.3)
        a.decal(MT.rust_streaks(seed=95 + s, n=16), (X, -0.5, 6.4), (s, 0, 0), up=(0, 0, 1), size=(2.8, 2.0), depth=0.3)
    K.card(a, D.text_decal('HV-9', px=360, color=BK, worn=0.3), (0, -5.12, 9.62), (0, -1, 1.2), up=(0, 1.2, 1), size=(1.5, None), parent='body',
           density=200)
    K.card(a, D.serial_plate(('GC-SEC HV-9  SN 0009-A', 'HALVARD YARD  GVW 640t')), (0, RAD[1] + 1.42, RAD[2] + 1.72), (0, 1, 0),
           size=(1.2, None), parent='radiator', density=250)
    dd, uu = tube_frame()
    p = Vector(TUBES) + dd * 0.55 + uu * 0.75
    K.card(a, D.text_decal(['380 mm', 'SIEGE'], px=160, color=BK, worn=0.3), tuple(p), tuple(uu), up=tuple(dd), size=(0.8, None), parent='tubes',
           density=220)
    # leg pads (visible flank of every leg: one card per leg, never mirrored)
    ld, _L = leg_axis()
    M, _ = K.frame_along(Vector(HIP) + ld * 0.35, Vector(HIP) + ld * 3.25)
    q, qn, qu = M @ Vector((1.16, 0, 1.4)), M.to_3x3() @ Vector((1, 0, 0)), M.to_3x3() @ Vector((0, 0, -1))
    for F, fy in (('F', 1), ('R', -1)):
        for S, sx in (('L', 1), ('R', -1)):
            f = (lambda v: (v.x * sx, v.y * fy, v.z))
            K.card(a, D.text_decal([f'{F}{S}', 'MAX 160t'], px=170, color=C, worn=0.35, seed=11 + sx + 3 * fy), f(q), f(qn), up=f(qu),
                   size=(0.9, None), parent=f'leg_{F}{S}', density=200)
    # soot: stacks, muzzles, radiator frame, door
    a.decal(K.soot(256, 20, 0.85, 1.4), (1.9, 3.6, 10.0), (0, 0, 1), up=(0, 1, 0), size=(2.2, 2.0), depth=0.4)
    a.decal(K.soot(256, 21, 0.85, 1.4), (-1.9, 3.6, 10.0), (0, 0, 1), up=(0, 1, 0), size=(2.2, 2.0), depth=0.4)
    a.decal(K.soot(256, 22, 0.8, 1.0), (0, -5.5, 8.6), (0, -1, 0), up=(0, 0, 1), size=(4.2, 1.8), depth=0.6)
    p = shield_pt(2.4, 2.4, 0.25)
    a.decal(K.soot(256, 24, 0.6, 1.0), tuple(p), tuple(n), up=tuple(up), size=(4.4, 2.6), depth=0.5)
    for k in range(len(DEBRIS)):
        hx, hy, hz = debris_home(k)
        a.decal(K.soot(256, 60 + k, 0.8, 1.2), (hx + 0.3, hy, hz + DEBRIS[k][2]), (0, 0, 1), up=(0, 1, 0),
                size=(DEBRIS[k][0] * 0.7, DEBRIS[k][1] * 0.8), depth=0.4, opacity=0.8)


T0 = (0, -0.8, 7.4)
VIEWS = {
    'hero': dict(azimuth=-36, elevation=4, lens=38, distance=40, target=T0),
    'front': dict(azimuth=0, elevation=5, lens=45, distance=46, target=T0),
    'back': dict(azimuth=152, elevation=14, lens=45, distance=44, target=T0),
    'close': dict(azimuth=-30, elevation=2, lens=60, distance=20, target=(-1.5, -4.5, 8.4)),
}
CLAY = dict(VIEWS, side=dict(azimuth=-90, elevation=4, lens=45, distance=46, target=T0),
            legs=dict(azimuth=42, elevation=6, lens=55, distance=20, target=(5.6, -3.4, 3.6)),
            top=dict(azimuth=20, elevation=50, lens=45, distance=34, target=(0, 0, 9)))
COLORS = {'paint_primary': {'color': '#55291F', 'rough': 0.58},
          'paint_secondary': {'color': '#B8AE95', 'rough': 0.6, 'grime': 1.6, 'dust': 1.0},
          'paint_accent': {'color': '#D8A31A'}, 'paint_dark': {'color': '#2B2624'}, 'steel_dark': {'color': '#3A3836'},
          'steel': {'color': '#7C7F81', 'rough': 0.42}, 'hazard': {'stripe': 0.34}, 'glow': '#FF7A1A',
          'glass': {'color': '#07090B', 'metal': 0.0, 'rough': 0.05, 'wear': 0.0, 'grime': 0.15, 'rust': 0.0, 'dust': 0.1, 'var': 0.0,
                    'decals': False}}
OBJ_WEIGHT = {'body_geo': 0.95, 'head_geo': 1.35, 'shield_L_geo': 1.2, 'leg_FL_geo': 1.1, 'foot_FL_geo': 0.95, 'tubes_geo': 1.05,
              'eye_geo': 1.0, 'spin_L_geo': 0.7, 'radcore_geo': 0.2, 'vents_geo': 0.3, 'lamps_geo': 0.4, 'strut_FL_geo': 0.75,
              **{f'debris_{k}_geo': 0.4 for k in range(6)}}
WEATHER = iw.Weathering(edge_wear=1.4, grime=1.55, streaks=1.7, rust=1.15, dust=0.6, chip_threshold=0.52, flat_chips=0.5, macro=0.13,
                        ground_dirt=1.1, ao_in_albedo=0.28, rough_breakup=0.24)
NEED = ['hull', 'body', 'vents', 'head', 'eye', 'lamps', 'mortar', 'tubes', 'muzzle_M0', 'muzzle_M1', 'radiator', 'radcore', 'beacon',
        'gun_L', 'gun_R', 'spin_L', 'spin_R', 'muzzle_GL', 'muzzle_GR', 'shield_L', 'shield_R', 'muzzle_SL', 'muzzle_SR'] + \
       [f'{n}_{F}{S}' for n in ('leg', 'strut', 'foot') for F in 'FR' for S in 'LR'] + ['debris_0', 'debris_5']


def main():
    clay_only = '--blockout' in sys.argv
    bfn = (lambda a: (build(a), add_instances(a))[0]) if clay_only else build
    K.run(NAME, bfn, add_decals, NEED, scheme='grauwerk', colors=COLORS, seed=33, obj_weight=OBJ_WEIGHT, weathering=WEATHER,
          views=VIEWS, clay=CLAY, res=2048, sizes={'normal': 1280, 'orm': 640, 'emissive': 256}, small=0.16, card_atlas=1024,
          bake_kw=dict(edge=0.07, cavity=0.16, ao_dist=2.2, bevel_radius=0.035),
          tex_quality={'basecolor': 64, 'normal': 68, 'orm': 58, 'decals': 60}, post_bake=post_bake)


if __name__ == '__main__':
    main()
    K.finish()
