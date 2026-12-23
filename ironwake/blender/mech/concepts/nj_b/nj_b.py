"""RIG-13 NIGHTJAR redesign, direction B "SIEGE PREDATOR": concept block model. ORIGINAL IRONWAKE design.
usage: python nj_b.py <round> <w> <samples> view[,view...]   (views: hero front left rear sil_front sil_left boost top)
World: metres, +Z up, faces -Y, right side = -X."""
import math, os, sys
sys.dont_write_bytecode = True
sys.path.insert(0, '/home/user/Kuchiwan/ironwake/blender/mech')
sys.path.insert(0, '/home/user/Kuchiwan/ironwake/blender')
import bpy, bmesh
import mechkit as K
from mechkit import Geo, P, look_rotation
from iwkit.geo import merged
from mathutils import Matrix, Vector
V = Vector
OUT = os.path.dirname(os.path.abspath(__file__))
FONT = '/home/user/Kuchiwan/ironwake/blender/iwkit/fonts/BigShoulders-Bold.ttf'

# ------------------------------------------------------------------ materials
BLK, BLK2, GRY, CRM, GUN, DRK, STL, CHR = ('paint_primary', 'black_satin', 'paint_secondary', 'paint_dark',
                                           'steel_dark', 'void', 'steel', 'chrome')
RED, RUB, WHT, EDG = 'eye', 'rubber', 'marking', 'edge'
MATS = {  # base, metallic, rough, coat, emission
    BLK: ((.0105, .0115, .015), .0, .30, .5, 0), BLK2: ((.020, .022, .027), .1, .48, 0, 0),
    GRY: ((.082, .094, .115), .35, .42, 0, 0), CRM: ((.235, .008, .014), .45, .36, .2, 0),
    GUN: ((.070, .072, .078), .9, .40, 0, 0), DRK: ((.008, .008, .009), .2, .7, 0, 0),
    STL: ((.33, .34, .36), 1, .30, 0, 0), CHR: ((.78, .79, .82), 1, .10, 0, 0),
    RED: ((.6, .01, .01), 0, .4, 0, 9.0), RUB: ((.012, .012, .012), 0, .65, 0, 0),
    WHT: ((.62, .62, .60), 0, .5, 0, 0), EDG: ((.060, .068, .082), .3, .33, 0, 0), 'edge2': ((.06, .066, .08), .3, .4, 0, 0), 'edge3': ((.20, .22, .255), .5, .35, 0, 0), 'edge4': ((.42, .03, .035), .5, .35, 0, 0),
    'nozzle_inner': ((.05, .035, .03), .8, .5, 0, 0), 'glow_rim': ((.5, .06, .01), 0, .5, 0, 2.0),
    'glow': ((.8, .15, .03), 0, .5, 0, 5.0), 'ember': ((.5, .02, .01), 0, .5, 0, 2.2),
    'human': ((.80, .33, .06), 0, .6, 0, 0),
}


def make_mats():
    out = []
    for n, (c, m, r, coat, em) in MATS.items():
        mt = bpy.data.materials.new(n)
        mt.use_nodes = True
        b = mt.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*c, 1)
        b.inputs['Metallic'].default_value = m
        b.inputs['Roughness'].default_value = r
        b.inputs['Coat Weight'].default_value = coat
        b.inputs['Coat Roughness'].default_value = .18
        if em:
            b.inputs['Emission Color'].default_value = (*c, 1)
            b.inputs['Emission Strength'].default_value = em
        out.append(mt)
    return out


# ------------------------------------------------------------------ forms
TRIM = {BLK: EDG, BLK2: 'edge2', GRY: 'edge3', CRM: 'edge4'}


def fb(g, w, mat, ang=10.0):
    """Final bevel: facets take the worn-edge tone of their paint."""
    if w <= 0:
        return g
    es = g.hard_edges(ang)
    if not es:
        return g
    mi = g.mi(TRIM[mat]) if mat in TRIM and w >= .01 else -1
    bmesh.ops.bevel(g.bm, geom=es, offset=w, offset_type='OFFSET', segments=1, profile=.5, affect='EDGES', clamp_overlap=True,
                    loop_slide=True, miter_outer='SHARP', miter_inner='SHARP', material=mi)
    bmesh.ops.dissolve_degenerate(g.bm, dist=1e-6, edges=list(g.bm.edges))
    g.bm.normal_update()
    return g


def ccw(p):
    p = [tuple(q[:2]) for q in p]
    return p if P.poly_area(p) > 0 else p[::-1]


def slab(prof, x0, x1, ins=(0.0, .1), dep=(0.0, .1), mat=BLK, bev=.02):
    """Side-profile (y, z) plate/block between x0 and x1; ins/dep = facet inset & depth on the (x0, x1) faces."""
    prof = ccw(P.simplify(ccw(prof)))
    s = []
    if dep[0] > 0:
        s.append((P.offset_poly(prof, ins[0]), x0))
    s.append((prof, x0 + dep[0]))
    s.append((prof, x1 - dep[1]))
    if dep[1] > 0:
        s.append((P.offset_poly(prof, ins[1]), x1))
    return fb(P.loft(s, bevel=0, segs=1, mat=mat, axis='X'), bev, mat)


def clip(poly, p, n):
    out = []
    p, n = V(p), V(n)
    m = len(poly)
    for i in range(m):
        a, b = V(poly[i]), V(poly[(i + 1) % m])
        da, db = (a - p).dot(n), (b - p).dot(n)
        if da >= 0:
            out.append(tuple(a))
        if (da >= 0) != (db >= 0):
            out.append(tuple(a + (b - a) * (da / (da - db))))
    return out


def tiles(prof, cuts, margin=.05, gap=.035):
    """Split a profile into panels along cut lines [(point, normal), ...]."""
    ps = [P.offset_poly(prof, margin)]
    for p, n in cuts:
        n = V(n).normalized()
        nx = []
        for q in ps:
            for s in (1, -1):
                r = clip(q, V(p) + n * s * gap / 2, n * s)
                if len(r) > 2 and abs(P.poly_area(r)) > .012:
                    nx.append(ccw(P.simplify(r)))
        ps = nx
    return ps


def skin(prof, x, cuts, t=.035, side=1, mats=(BLK,), margin=.05, gap=.035, skip=()):
    """Raised armour panels on the face of a slab at x (outward = side)."""
    g = Geo()
    for i, q in enumerate(tiles(prof, cuts, margin, gap)):
        if i in skip:
            continue
        a, b = (x, x + t) if side > 0 else (x - t, x)
        d = ((0, 0), (0, t * .8)) if side > 0 else ((0, 0), (t * .8, 0))
        e = t * .8
        g.merge(slab(q, a, b, ins=(e if side < 0 else 0, e if side > 0 else 0),
                     dep=(e if side < 0 else 0, e if side > 0 else 0), mat=mats[i % len(mats)], bev=0))
    return g


def hull(pts, mat=BLK, bev=.025, ch=0.0):
    g = Geo()
    g.set_mat(mat)
    for p in pts:
        g.bm.verts.new(p)
    r = bmesh.ops.convex_hull(g.bm, input=list(g.bm.verts))
    bmesh.ops.delete(g.bm, geom=[v for v in g.bm.verts if not v.link_faces], context='VERTS')
    bmesh.ops.dissolve_limit(g.bm, angle_limit=math.radians(1.5), verts=list(g.bm.verts), edges=list(g.bm.edges))
    g.fix_normals()
    g.set_mat(mat)
    if ch:
        g.chamfer(ch, min_angle=35)
    return fb(g, bev, mat)


def sym(pts):
    return list(pts) + [(-x, y, z) for x, y, z in pts]


def bx(x0, x1, y0, y1, z0, z1, mat=GUN, bev=.02, ch=0.0, axes='XYZ'):
    return P.box((x1 - x0, y1 - y0, z1 - z0), bevel=bev, segs=1, chamfer=ch, chamfer_axes=axes, mat=mat,
                 center=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))


def drumx(c, r, w, mat=GUN, accent=None, segs=28, axis=(1, 0, 0), bolts=8, step=.02):
    return K.drum(c, axis, r, w, mat=mat, rim=DRK, accent=accent, segs=segs, bolts=bolts, step=step)


def hubcap(x, y, z, r, side=1, mat=CRM):
    """Big bolted bearing cap on a joint side: stepped ring + centre boss."""
    g = P.banded_cylinder([(.06, r, mat), (.05, r * .8, GUN), (.05, r * .42, STL)], segs=24, step=.012, mat=mat)
    g.merge(P.bolt_circle((0, 0, .06), (0, 0, 1), r * .9, 8, r=.03, washer=False))
    return g.align((side, 0, 0), loc=(x, y, z))


def vent(center, normal, w, h, n=5, up=(0, 0, 1), frame=GUN, glow=None, depth=.12):
    g = P.vent(w, h, depth=depth, slats=n, angle=32, frame=.045, mat=frame, slat_mat=GUN, back_mat=glow or DRK, bevel=.01)
    return g.align(normal, up=up, loc=center)


def bell(center, d, rt, re, L, mat=GUN):
    g = K.bell(rt, re, L, segs=24, mat=mat, bolts=0)
    d = V(d).normalized()
    return g.align(-d, up=(0, 0, 1) if abs(d.z) < .9 else (0, 1, 0), loc=center)


def text(s, size, M, mat=WHT, depth=.008):
    cu = bpy.data.curves.new('t', 'FONT')
    cu.body, cu.size, cu.extrude = s, size, depth
    cu.align_x, cu.align_y = 'CENTER', 'CENTER'
    cu.font = bpy.data.fonts.load(FONT, check_existing=True)
    cu.resolution_u = 2
    ob = bpy.data.objects.new('t', cu)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    g = Geo()
    g.bm.from_mesh(me)
    g.set_mat(mat)
    bpy.data.objects.remove(ob)
    return g.transform(M)


def mark(s, size, loc, normal, up=(0, 0, 1), **k):
    R = look_rotation(normal, up).to_4x4()
    return text(s, size, Matrix.Translation(V(loc)) @ R, **k)


def LF(p0, p1):
    """Limb frame: origin p0, +Z to p1, +X = world X, +Y = front/up side of the limb."""
    return K.frame_along(p0, p1, (1, 0, 0))


def flipx(g):
    return g.copy().mirror('X')


# ------------------------------------------------------------------ skeleton (left = +X)
VIEWS = {  # az, el, dist, target z, lens, (w, h) aspect
    'hero': (33, -1.5, 27, 5.45, 72, (1.12, 1)), 'front': (0, 3, 34, 5.7, 82, (.9, 1)),
    'left': (90, 3, 34, 5.7, 82, (1, 1)), 'rear': (205, 12, 28, 5.6, 72, (1, 1)),
    'chase': (180, 12, 28, 5.6, 72, (1, 1)), 'boost': (52, 3, 28, 5.4, 70, (1.2, 1)),
    'sil_front': (0, 3, 34, 5.7, 82, (.9, 1)), 'sil_left': (90, 3, 34, 5.7, 82, (1, 1)),
    'sil_hero': (33, -1.5, 27, 5.45, 72, (1.12, 1)), 'hero2': (-35, 0, 27, 5.4, 72, (1.12, 1)),
    'head': (22, 2, 12, 7.6, 75, (1.2, 1)), 'leg': (60, 6, 15, 2.6, 75, (1.2, 1)),
}


exec(open(os.path.join(OUT, 'design.py')).read())

# ------------------------------------------------------------------ assembly
def assemble(palette):
    root = bpy.data.objects.new('root', None)
    bpy.context.scene.collection.objects.link(root)
    N = {'root': root}
    piv = {'root': V((0, 0, 0))}
    tris = 0
    for name, (parent, pivot) in NODES.items():
        e = bpy.data.objects.new(name, None)
        bpy.context.scene.collection.objects.link(e)
        e.parent = N[parent]
        e.location = V(pivot) - piv[parent]
        N[name], piv[name] = e, V(pivot)
    per = {}
    for name, g in PARTS.items():
        unk = {m for m in g.mats if m not in MATS and m != '__hidden'}
        if unk:
            print('unknown mats', name, unk)
        K.drop_hidden(g)
        t = g.tris() if callable(g.tris) else g.tris
        per[name] = t
        tris += t
        g.transform(Matrix.Translation(-piv[name]))
        ob = g.to_object(name + '_geo', palette, weighted=True)
        ob.parent = N[name]
    print('TRIS', tris, per)
    return N


def pose(N, p):
    for n, r in p.items():
        if n == '_root':
            N['root'].location = r
            continue
        N[n].rotation_euler = [math.radians(a) for a in r]


# ------------------------------------------------------------------ studio
def human(palette, loc):
    g = Geo()
    g.merge(bx(-.24, .24, -.13, .13, .92, 1.48, 'human', .06), bx(-.1, .1, -.12, .12, 1.52, 1.8, 'human', .06))
    for s in (1, -1):
        g.merge(bx(*sorted((s * .03, s * .2)), -.1, .1, 0, .92, 'human', .04), bx(*sorted((s * .26, s * .37)), -.08, .08, .8, 1.45, 'human', .04))
    ob = g.to_object('human', palette)
    ob.location = loc
    return ob


def area(loc, target, size, power, col=(1, 1, 1), sy=None):
    l = bpy.data.lights.new('a', 'AREA')
    l.energy, l.color, l.size = power, col, size
    if sy:
        l.shape, l.size_y = 'RECTANGLE', sy
    o = bpy.data.objects.new('a', l)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (V(target) - V(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o


def camera(az, el, dist, target, lens=70):
    """az: 0 = front (-Y), 90 = the rig's left side (+X), 180 = rear."""
    a, e = math.radians(az), math.radians(el)
    d = V((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    c = bpy.data.cameras.new('c')
    c.lens = lens
    c.clip_end = 500
    o = bpy.data.objects.new('c', c)
    bpy.context.scene.collection.objects.link(o)
    o.location = V(target) + d * dist
    o.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = o
    return d


def studio(d, floor=True):
    sc = bpy.context.scene
    side = V((-d.y, d.x, 0)).normalized()      # camera right
    f = V((d.x, d.y, 0)).normalized()          # towards the camera
    c = V((0, 0, 5))
    L = []
    L.append(area(c + f * 11 - side * 12 + V((0, 0, 11)), c, 6, 3600, (1, .97, .93)))              # key (cam left)
    L.append(area(c - f * 13 + side * 10 + V((0, 0, 8)), c, 4, 6200, (.80, .90, 1), sy=9))         # rim right
    L.append(area(c - f * 13 - side * 11 + V((0, 0, 5)), c, 3, 3200, (.85, .92, 1), sy=9))         # rim left
    L.append(area(c + f * 8 + side * 15 + V((0, 0, 1)), c, 7, 900, (.80, .88, 1), sy=11))          # fill right
    L.append(area(c + V((0, 0, 15)), c, 9, 1500))
    w = bpy.data.worlds.new('w')
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.32, .335, .36, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = .75
    sc.world = w
    if floor:
        me = bpy.data.meshes.new('floor')
        # cyclorama: floor + swept wall facing the camera
        bm = bmesh.new()
        prof = [(-60, 0), (22, 0)] + [(22 + 10 * math.sin(t), 10 - 10 * math.cos(t)) for t in [i * math.pi / 24 for i in range(1, 13)]] + [(32, 70)]
        rows = [[bm.verts.new(V((0, 0, z)) - f * y + side * s) for (y, z) in prof] for s in (-90, 90)]
        for i in range(len(prof) - 1):
            bm.faces.new((rows[0][i], rows[1][i], rows[1][i + 1], rows[0][i + 1])).smooth = True
        bm.to_mesh(me)
        o = bpy.data.objects.new('floor', me)
        m = bpy.data.materials.new('floor')
        m.use_nodes = True
        b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (.29, .30, .32, 1)
        b.inputs['Roughness'].default_value = .75
        me.materials.append(m)
        sc.collection.objects.link(o)
        L.append(o)
    return L


def main():
    rnd, H, spp = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
    views = sys.argv[4].split(',')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    pal = make_mats()
    build()
    N = assemble(pal)
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = spp
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 5
    sc.cycles.glossy_bounces = 3
    sc.render.threads_mode, sc.render.threads = 'FIXED', 2
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.view_settings.exposure = float(os.environ.get('EXPO', '0.35'))
    sc.render.image_settings.color_mode = 'RGB'
    os.makedirs(f'{OUT}/{rnd}', exist_ok=True)
    REST = {n: tuple(e.rotation_euler) for n, e in N.items()}
    for v in views:
        az, el, dist, tz, lens, asp = VIEWS[v]
        for n, e in N.items():
            e.rotation_euler = REST[n]
        N['root'].location = (0, 0, 0)
        ty = 0
        if v == 'boost':
            pose(N, BOOST)
        else:
            pose(N, STAND)
        sc.render.resolution_x, sc.render.resolution_y = int(H * asp[0]), H
        d = camera(az, el, dist, (0, CAMY.get(v, 0), tz), lens)
        tmp = []
        if v.startswith('sil'):
            sc.cycles.samples = 4
            w = bpy.data.worlds.new('sw'); w.use_nodes = True
            w.node_tree.nodes['Background'].inputs[0].default_value = (.9, .9, .9, 1)
            sc.world = w
            blk = bpy.data.materials.new('sil'); blk.use_nodes = True
            b = blk.node_tree.nodes['Principled BSDF']
            b.inputs['Base Color'].default_value = (0, 0, 0, 1); b.inputs['Specular IOR Level'].default_value = 0
            sc.view_layers[0].material_override = blk
        else:
            sc.cycles.samples = spp
            sc.view_layers[0].material_override = None
            tmp = studio(d)
            if v in ('hero', 'hero2'):
                s = 1 if v == 'hero' else -1
                tmp.append(human(pal, (-3.9 * s if v == 'hero2' else 0.2, -3.9, 0) if v == 'hero2' else (-3.4, -2.6, 0)))
        sc.render.filepath = f'{OUT}/{rnd}/{v}.png'
        bpy.ops.render.render(write_still=True)
        for o in tmp:
            bpy.data.objects.remove(o)
        print('DONE', v, flush=True)


main()
