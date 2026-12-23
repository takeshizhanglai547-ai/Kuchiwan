"""Helpers of the CARACAL redesign concept (own small layer over blender/mech/mechkit.py)."""
import math, os, sys
sys.dont_write_bytecode = True
MECH = '/home/user/Kuchiwan/ironwake/blender/mech'
sys.path.insert(0, MECH)
import bpy, bmesh
import mechkit as K
from mechkit import P, Geo
from iwkit import core
from iwkit.materials import NB, hexlin
from mathutils import Matrix, Vector, Euler
from types import SimpleNamespace
V = Vector; T = Matrix.Translation; Rot = Matrix.Rotation; rad = math.radians
SAND, BLK, FRM, STEEL, CHR, RUB, TEAL, AMB, GLOW, NOZ, BLADE, EDGE, MARK, DUST, EG = (
    'camo', 'black', 'frame', 'steel', 'chrome', 'rubber', 'teal', 'amber', 'glow', 'nozzle', 'blade', 'edge', 'mark', 'sandflat', 'edgeglow')
NAMES = [SAND, BLK, FRM, STEEL, CHR, RUB, TEAL, AMB, GLOW, NOZ, BLADE, EDGE, MARK, DUST, EG]
# mechkit's own names -> ours
ALIAS = {'paint_primary': SAND, 'paint_dark': BLK, 'steel_dark': FRM, 'steel': STEEL, 'chrome': CHR, 'rubber': RUB,
         'paint_accent': TEAL, 'glow': GLOW, 'glow_rim': GLOW, 'nozzle_inner': NOZ, 'bell_heat': FRM, 'paint_secondary': BLK, '__hidden': BLK}


def hull(pts, bevel=0.03, mat=SAND, cham=0.0):
    """Convex faceted armour block through points."""
    g = Geo()
    g.mi(mat)
    for p in pts:
        g.bm.verts.new(V(p))
    r = bmesh.ops.convex_hull(g.bm, input=list(g.bm.verts), use_existing_faces=False)
    loose = [v for v in g.bm.verts if not v.link_faces]
    bmesh.ops.delete(g.bm, geom=loose, context='VERTS')
    bmesh.ops.dissolve_limit(g.bm, angle_limit=rad(1.2), verts=list(g.bm.verts), edges=list(g.bm.edges))
    g.fix_normals()
    if cham:
        g.chamfer(cham, min_angle=30)
    if bevel:
        g.bevel(bevel * .5, 1, min_angle=8.0)
    return g


def sx(pts):
    return [tuple(p) for p in pts] + [(-p[0], p[1], p[2]) for p in pts]


def slab(outline, x0, x1, bevel=0.025, mat=SAND, taper=0.0):
    """Side profile outline [(y, z)] extruded in X from x0 to x1."""
    return P.prism(outline, x1 - x0, bevel=bevel, segs=1, mat=mat, axis='X', taper=taper).move((x0 + x1) / 2, 0, 0)


def box(c, s, bevel=0.02, mat=SAND, rot=None, cham=0.0):
    g = P.box(s, bevel=bevel, segs=1, mat=mat, chamfer=cham)
    if rot:
        g.rotate(rot)
    return g.move(*c)


def skin(g, n, th=0.07, margin=0.07, mat=SAND, cham=0.09, bolts=0, angle=8, gap=0.015, u=None, br=0.022, amin=0.15, ol=None, one=True):
    """Stand-off armour plate on the largest face of g along n (one=False: on every face)."""
    out = Geo()
    fs = sorted([f for f in g.faces_facing(V(n).normalized(), angle) if f.calc_area() > amin], key=lambda f: -f.calc_area())
    for f in fs[:1] if one else fs:
        out.merge(P.armor_on_face(g, f, margin=margin, thickness=th, gap=gap, chamfer=cham, bevel=0.008, segs=1, mat=mat,
                                  bolts=bolts, bolt_r=br, bolt_spacing=0.55, u_axis=u, inset=th * 0.3, outline=ol))
    return out


def fplate(face_g, n, uv, th=0.06, mat=SAND, gap=0.01, u=None, angle=14, bolts=0, bevel=0.01, cham=0.0):
    """Plate with a custom outline (u, v metres about the face centre) on the largest face facing n."""
    f = face_g.largest_face(n, angle)
    if f is None:
        return Geo()
    return P.armor_on_face(face_g, f, outline=uv, thickness=th, gap=gap, mat=mat, u_axis=u, bolts=bolts, bevel=bevel, segs=1,
                           chamfer=cham, bolt_r=0.022, bolt_spacing=0.4, inset=th * 0.6)


def drum(c, r, w, axis=(1, 0, 0), mat=BLK, accent=None, segs=22, bolts=8, rim=FRM):
    return K.drum(c, axis, r, w, mat=mat, rim=rim, accent=accent, segs=segs, bolts=min(bolts, 8), step=0.0)


def cyl(p0, p1, r, mat=FRM, segs=16, bevel=0.012):
    p0, p1 = V(p0), V(p1)
    g = P.cylinder(r, (p1 - p0).length, segs, bevel=bevel, bsegs=1, mat=mat, z0=0.0)
    d = p1 - p0
    return g.align(d, up=(0, 0, 1) if abs(d.normalized().z) < 0.9 else (0, 1, 0), loc=p0)


def ram(p0, p1, r=0.1, frac=0.55, eyes=True):
    d = (V(p1) - V(p0)).normalized()
    up = V((1, 0, 0)).cross(d)
    return K.ram(p0, p1, r=r, frac=frac, up=up, segs=10, eyes=eyes, sleeve_mat=FRM, boot=False)


def coil(p0, p1, r=0.17, wire=0.035, turns=6, mat=STEEL, core_r=None, seg=9):
    """Coil-over damper: spring + damper body + end cups."""
    p0, p1 = V(p0), V(p1)
    L = (p1 - p0).length
    n = turns * seg
    pts = [(r * math.cos(math.tau * i / seg), r * math.sin(math.tau * i / seg), L * (0.14 + 0.72 * i / n)) for i in range(n + 1)]
    g = P.sweep(pts, wire, 5, mat=mat, smooth_path=False)
    g.merge(P.cylinder(core_r or r * 0.55, L, 14, bevel=0.01, bsegs=1, mat=CHR, z0=0))
    g.merge(P.cylinder(r * 0.72, L * 0.5, 14, bevel=0.01, bsegs=1, mat=FRM, z0=0))
    for z in (0.08, 0.86):
        g.merge(P.cylinder(r * 1.28, L * 0.06, 18, bevel=0.012, bsegs=1, mat=FRM, z0=L * z))
    for z in (0, L):
        g.merge(P.cylinder(r * 0.8, r * 1.5, 14, bevel=0.012, bsegs=1, mat=BLK).rotate((0, 90, 0)).move(0, 0, z))
    d = p1 - p0
    x = V((1, 0, 0)); x = (x - d.normalized() * x.dot(d.normalized())).normalized(); z = d.normalized(); y = z.cross(x)
    M = Matrix(((x.x, y.x, z.x, p0.x), (x.y, y.y, z.y, p0.y), (x.z, y.z, z.z, p0.z), (0, 0, 0, 1)))
    return g.transform(M)


def hose(pts, r=0.045, mat=RUB):
    return P.sweep(pts, r, 8, mat=mat, subdiv=5)


def louv(c, w, h, n, normal, up=(0, 0, 1), depth=0.09, mat=BLK, slat=FRM):
    """Framed louvre block lying on a surface (centre c on the surface)."""
    g = P.box((w, h, .16), bevel=.015, segs=1, mat=mat).move(0, 0, -.02)
    g.recess(g.faces_facing((0, 0, 1), 3), .055, depth, floor_mat=RUB, wall_mat=mat)
    p = (h - .11) / n
    for i in range(n):
        g.merge(P.box((w - .115, p * .95, .022), bevel=0, segs=1, mat=slat).rotate((38, 0, 0)).move(0, -h / 2 + .055 + p * (i + .5), .02))
    f = V(normal).normalized(); y = V(up); y = (y - f * y.dot(f)).normalized(); x = y.cross(f)
    M = Matrix(((x.x, y.x, f.x, c[0]), (x.y, y.y, f.y, c[1]), (x.z, y.z, f.z, c[2]), (0, 0, 0, 1)))
    return g.transform(M)


def bell(c, d, rt, re, L, segs=28):
    """Thruster: exit centre c, exhaust d."""
    g = K.bell(rt, re, L, segs=segs, collar=True, bolts=0, ribs=2, rib_mat=FRM, mat=FRM)
    d = V(d).normalized()
    return g.align(-d, up=(0, 0, 1) if abs(d.z) < 0.9 else (0, 1, 0), loc=V(c) - d * L)


def text(s, size, loc, normal, up=(0, 0, 1), mat=MARK, th=0.006):
    cu = bpy.data.curves.new('t', 'FONT')
    cu.font = bpy.data.fonts.load('/home/user/Kuchiwan/ironwake/blender/iwkit/fonts/BigShoulders-Bold.ttf', check_existing=True)
    cu.body, cu.size, cu.extrude, cu.align_x, cu.align_y, cu.resolution_u = s, size, th, 'CENTER', 'CENTER', 3
    ob = bpy.data.objects.new('t', cu); bpy.context.collection.objects.link(ob)
    me = ob.to_mesh().copy() if False else bpy.data.meshes.new_from_object(ob)
    bpy.data.objects.remove(ob)
    g = Geo(); g.mi(mat); g.bm.from_mesh(me); g.set_mat(mat)
    f = V(normal).normalized(); y = V(up); y = (y - f * y.dot(f)).normalized(); x = y.cross(f)
    p = V(loc)
    return g.transform(Matrix(((x.x, y.x, f.x, p.x), (x.y, y.y, f.y, p.y), (x.z, y.z, f.z, p.z), (0, 0, 0, 1))))


def limb_frame(U, L):
    U, L = V(U), V(L)
    z = (U - L).normalized(); x = V((1, 0, 0)); x = (x - z * x.dot(z)).normalized(); y = z.cross(x)
    return Matrix(((x.x, y.x, z.x, U.x), (x.y, y.y, z.y, U.y), (x.z, y.z, z.z, U.z), (0, 0, 0, 1)))


# ------------------------------------------------------------------ rig
class Rig:
    def __init__(self):
        core.reset_scene()
        self.pal = [make_mat(n) for n in NAMES]
        self.pivots, self.geo, self.parts = {}, {}, []

    def pivot(self, name, loc, parent=None):
        self.pivots[name] = core.empty(name, loc, parent=self.pivots.get(parent))
        self.geo[name] = Geo()

    def add(self, node, *gs, M=None):
        for g in gs:
            if M is not None:
                g.transform(M)
            self.geo[node].merge(g)

    def finish(self):
        bpy.context.view_layer.update()
        for n, g in self.geo.items():
            if not len(g.bm.faces):
                continue
            g.mats = [ALIAS.get(m, m) for m in g.mats]
            for v in g.bm.verts:
                pass
            piv = self.pivots[n]
            ob = g.to_object('g_' + n, self.pal, sharp_angle=35)
            at = ob.data.attributes.new('rest', 'FLOAT_VECTOR', 'POINT')
            buf = [0.0] * (len(ob.data.vertices) * 3)
            ob.data.vertices.foreach_get('co', buf)
            at.data.foreach_set('vector', buf)
            core.set_parent(ob, piv)
            self.parts.append(ob)
        bpy.context.view_layer.update()
        print({o.name[2:]: core.tri_count([o]) for o in self.parts})
        return core.tri_count(self.parts)


SPEC = {  # color, metal, rough
    SAND: ('#B99D73', 0, .62), DUST: ('#B99D73', 0, .62), BLK: ('#242628', .15, .5), FRM: ('#4A4D4F', .9, .36), STEEL: ('#77797A', 1, .36),
    CHR: ('#C9CCCE', 1, .14), RUB: ('#121212', 0, .8), TEAL: ('#12A59A', 0, .45), AMB: ('#FF9A1E', 0, .3), GLOW: ('#FF8A30', 0, .4), EG: ('#1FE0CF', 0, .3),
    NOZ: ('#3A2A20', .8, .45), BLADE: ('#4A4F53', 1, .3), EDGE: ('#D5DADC', 1, .22), MARK: ('#EFE6D0', 0, .6)}


def make_mat(n):
    c, me, ro = SPEC[n]
    m = bpy.data.materials.new(n)
    b = NB(m)
    s = b.n('ShaderNodeBsdfPrincipled')
    s.inputs['Metallic'].default_value = me
    s.inputs['Roughness'].default_value = ro
    s.inputs['Base Color'].default_value = hexlin(c)
    if n in (AMB, GLOW, EG):
        s.inputs['Emission Color'].default_value = hexlin(c)
        s.inputs['Emission Strength'].default_value = 9.0 if n == AMB else 3.0 if n == EG else 2.2
    nt = m.node_tree
    L = nt.links.new
    def N(t, **k):
        x = nt.nodes.new(t)
        for a, v in k.items():
            setattr(x, a, v)
        return x
    if n in (SAND, BLK, FRM, BLADE, TEAL, DUST, MARK):
        at = N('ShaderNodeAttribute', attribute_name='rest')
        col = N('ShaderNodeRGB'); col.outputs[0].default_value = hexlin(c); cur = col.outputs[0]
        if n == SAND:
            mp = N('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0.5, 0.35, 0.6); mp.inputs['Scale'].default_value = (.95, .55, .62)
            L(at.outputs['Vector'], mp.inputs[0])
            vo = N('ShaderNodeTexVoronoi', voronoi_dimensions='3D'); vo.inputs['Scale'].default_value = 1.0
            L(mp.outputs[0], vo.inputs['Vector'])
            sp = N('ShaderNodeSeparateColor'); L(vo.outputs['Color'], sp.inputs[0])
            ra = N('ShaderNodeValToRGB'); ra.color_ramp.interpolation = 'CONSTANT'
            e = ra.color_ramp.elements
            e[0].position, e[0].color = 0, hexlin('#BBA67C')
            e[1].position, e[1].color = .56, hexlin('#8E7550')
            q = e.new(.80); q.color = hexlin('#43382A')
            L(sp.outputs[0], ra.inputs[0]); cur = ra.outputs[0]
        # soft dirt
        no = N('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 2.2; no.inputs['Detail'].default_value = 7; no.inputs['Roughness'].default_value = .65
        L(at.outputs['Vector'], no.inputs['Vector'])
        mr = N('ShaderNodeMapRange'); mr.inputs[1].default_value = .35; mr.inputs[2].default_value = .7; mr.inputs[3].default_value = .74; mr.inputs[4].default_value = 1.1
        L(no.outputs[0], mr.inputs[0])
        mu = N('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); mu.inputs[0].default_value = 1
        L(cur, mu.inputs[6]); L(mr.outputs[0], mu.inputs[7]); cur = mu.outputs[2]
        ao = N('ShaderNodeAmbientOcclusion', samples=4); ao.inputs['Distance'].default_value = .5
        am = N('ShaderNodeMapRange'); am.inputs[1].default_value = .25; am.inputs[2].default_value = .85; am.inputs[3].default_value = .5; am.inputs[4].default_value = 1
        L(ao.outputs['AO'], am.inputs[0])
        m2 = N('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); m2.inputs[0].default_value = 1
        L(cur, m2.inputs[6]); L(am.outputs[0], m2.inputs[7]); cur = m2.outputs[2]
        # edge wear: bevelled normal vs true normal
        bv = N('ShaderNodeBevel', samples=3); bv.inputs[0].default_value = .022
        ge = N('ShaderNodeNewGeometry')
        dt = N('ShaderNodeVectorMath', operation='DOT_PRODUCT'); L(bv.outputs[0], dt.inputs[0]); L(ge.outputs['Normal'], dt.inputs[1])
        w = N('ShaderNodeMapRange'); w.inputs[1].default_value = .985; w.inputs[2].default_value = .90; w.inputs[3].default_value = 0; w.inputs[4].default_value = .55 if n == SAND else .4
        L(dt.outputs['Value'], w.inputs[0])
        wm = N('ShaderNodeMath', operation='MULTIPLY'); L(w.outputs[0], wm.inputs[0]); L(no.outputs[0], wm.inputs[1])
        mx = N('ShaderNodeMix', data_type='RGBA'); L(wm.outputs[0], mx.inputs[0]); L(cur, mx.inputs[6]); mx.inputs[7].default_value = hexlin('#D8CDB4' if n == SAND else '#8D8E8E')
        L(mx.outputs[2], s.inputs['Base Color'])
        rr = N('ShaderNodeMapRange'); rr.inputs[3].default_value = max(.2, ro - .13); rr.inputs[4].default_value = ro + .14; L(no.outputs[0], rr.inputs[0]); L(rr.outputs[0], s.inputs['Roughness'])
    o = N('ShaderNodeOutputMaterial'); L(s.outputs[0], o.inputs[0])
    return m


# ------------------------------------------------------------------ render
def look(cam, frm, to):
    d = V(to) - V(frm)
    cam.location = frm
    cam.rotation_mode = 'QUATERNION'; cam.rotation_quaternion = d.to_track_quat('-Z', 'Y')


def studio():
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
    sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
    sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    sc.cycles.max_bounces = 4; sc.cycles.diffuse_bounces = 2; sc.cycles.glossy_bounces = 2
    sc.render.use_persistent_data = True
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    w = sc.world; w.use_nodes = True
    bg = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground')
    ou = w.node_tree.nodes.get('World Output') or w.node_tree.nodes.new('ShaderNodeOutputWorld')
    w.node_tree.links.new(bg.outputs[0], ou.inputs[0])
    bg.inputs[0].default_value = (.36, .39, .43, 1); bg.inputs[1].default_value = .55
    me = bpy.data.meshes.new('floor'); me.from_pydata([(-80, -80, 0), (80, -80, 0), (80, 80, 0), (-80, 80, 0)], [], [(0, 1, 2, 3)])
    fl = bpy.data.objects.new('floor', me); sc.collection.objects.link(fl)
    m = bpy.data.materials.new('floor'); m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.2, .21, .22, 1); m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .7
    me.materials.append(m)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    lights = []
    for nm in ('key', 'rim', 'rim2', 'fill'):
        li = bpy.data.lights.new(nm, 'AREA'); o = bpy.data.objects.new(nm, li); sc.collection.objects.link(o); lights.append(o)
    return SimpleNamespace(cam=cam, lights=lights, floor=fl, bg=bg)


def shot(st, path, az, el, dist, tgt, lens=70, res=(1000, 1000), spp=24, sil=False):
    """az: 0 = front (-Y), 90 = the rig's left (+X), 180 = rear."""
    sc = bpy.context.scene
    a, e = rad(az), rad(el)
    def at(az_, el_, d):
        a_, e_ = rad(az_), rad(el_)
        return V((math.sin(a_) * math.cos(e_), -math.cos(a_) * math.cos(e_), math.sin(e_))) * d + V(tgt)
    look(st.cam, at(az, el, dist), tgt)
    st.cam.data.lens = lens; st.cam.data.clip_end = 300
    key, rim, rim2, fill = st.lights
    for o, da, el_, d, size, en, c in ((key, -48, 42, 17, 5, 4600, (1, .95, .87)), (rim, 152, 38, 17, 4, 6500, (.85, .93, 1)),
                                      (rim2, -140, 25, 17, 3, 3600, (.9, .95, 1)), (fill, 55, 8, 20, 9, 900, (.8, .88, 1))):
        look(o, at(az + da, el_, d), tgt); o.data.size = size; o.data.energy = en; o.data.color = c
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.cycles.samples = spp
    if sil:
        st.floor.hide_render = True
        ov = bpy.data.materials.get('_sil')
        if not ov:
            ov = bpy.data.materials.new('_sil'); ov.use_nodes = True; nt = ov.node_tree; nt.nodes.clear()
            em = nt.nodes.new('ShaderNodeEmission'); em.inputs[0].default_value = (0, 0, 0, 1); o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(em.outputs[0], o.inputs[0])
        bpy.context.view_layer.material_override = ov
        st.bg.inputs[0].default_value = (1, 1, 1, 1); st.bg.inputs[1].default_value = 6; sc.cycles.samples = 6
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    if sil:
        st.floor.hide_render = False; bpy.context.view_layer.material_override = None
        st.bg.inputs[0].default_value = (.36, .39, .43, 1); st.bg.inputs[1].default_value = .55


def human(loc):
    """1.8 m figure for scale."""
    g = Geo()
    g.merge(P.dome(.12, .24, 12, 6, mat=RUB).move(0, 0, 1.56), box((0, 0, 1.22), (.42, .24, .62), .05, 'mark'),
            box((-.11, 0, .46), (.16, .2, .92), .04, RUB), box((.11, 0, .46), (.16, .2, .92), .04, RUB),
            box((-.28, 0, 1.2), (.11, .15, .66), .04, 'mark'), box((.28, 0, 1.2), (.11, .15, .66), .04, 'mark'))
    ob = g.to_object('human', [bpy.data.materials[n] for n in NAMES]); ob.location = loc
    return ob


def cut(lo, hi, planes, bevel=0.03, mat=SAND, sym=False):
    """Armour block with exactly planar facets: a box trimmed by half spaces [(point, outward normal), ...].
    sym: every plane with an x component is mirrored too."""
    g = Geo(); g.mi(mat)
    bmesh.ops.create_cube(g.bm, size=1.0)
    lo, hi = V(lo), V(hi)
    for v in g.bm.verts:
        v.co = V([lo[i] + (v.co[i] + .5) * (hi[i] - lo[i]) for i in range(3)])
    ps = list(planes)
    if sym:
        ps += [((-p[0], p[1], p[2]), (-n[0], n[1], n[2])) for p, n in planes if abs(n[0]) > 1e-6]
    for p, n in ps:
        r = bmesh.ops.bisect_plane(g.bm, geom=list(g.bm.verts) + list(g.bm.edges) + list(g.bm.faces), dist=1e-5, plane_co=p, plane_no=n, clear_outer=True)
        ed = [e for e in g.bm.edges if len(e.link_faces) == 1]
        if ed:
            bmesh.ops.contextual_create(g.bm, geom=ed)
    bmesh.ops.remove_doubles(g.bm, verts=list(g.bm.verts), dist=1e-4)
    bmesh.ops.dissolve_limit(g.bm, angle_limit=rad(.8), verts=list(g.bm.verts), edges=list(g.bm.edges))
    g.fix_normals()
    g.bevel(bevel * .5, 1, min_angle=8.0)
    return g


def face_text(g, n, s, size, uv=(0, 0), up=(0, 0, 1), lift=.02, angle=14, mat=MARK):
    f = g.largest_face(n, angle)
    if f is None:
        return Geo()
    nn = f.normal.copy(); y = V(up); y = (y - nn * y.dot(nn)).normalized(); x = y.cross(nn)
    return text(s, size, f.calc_center_median() + x * uv[0] + y * uv[1] + nn * lift, nn, up, mat)


def line(g, normals, co, no, gap=.022, depth=.022):
    """Panel line cut across the faces along `normals`."""
    try:
        K.grooves(g, normals, co, no, gap=gap, depth=depth, angle=6)
    except Exception as e:
        print('line', e)
    return g


def stripe(g, n, uv, mat=TEAL, u=(1, 0, 0), th=.012, angle=8, lift=0.0):
    f = g.largest_face(n, angle)
    if f is None:
        return Geo()
    return P.armor_on_face(g, f, outline=uv, thickness=th, gap=.002 + lift, mat=mat, u_axis=u, bevel=0, segs=1, inset=.001)


def handle(c, w, n, u, mat=FRM, h=.09, r=.022):
    c, n, u = V(c), V(n).normalized(), V(u).normalized()
    return P.sweep([c - u * w / 2, c - u * w / 2 + n * h, c + u * w / 2 + n * h, c + u * w / 2], r, 6, mat=mat, smooth_path=False)
