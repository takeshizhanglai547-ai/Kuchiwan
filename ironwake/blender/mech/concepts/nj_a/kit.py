"""Concept helpers for nj_a: convex-hull / slab modelling, nodes, studio, renders."""
import sys, math, os
sys.path[:0] = ['/home/user/Kuchiwan/ironwake/blender/mech', '/home/user/Kuchiwan/ironwake/blender']
sys.dont_write_bytecode = True
import bpy, bmesh
from mathutils import Vector as V, Matrix, Euler
import mechkit as mk
from mechkit import P, Geo, merged, look_rotation

HERE = os.path.dirname(os.path.abspath(__file__))
FONT = '/home/user/Kuchiwan/ironwake/blender/iwkit/fonts/BigShoulders-Bold.ttf'


def edgeify(g, mat, bevel):
    """Bevel strips of painted parts get the worn-edge tone: planes stay calm, edges draw the form."""
    em = {'blk': 'blk_e', 'gry': 'gry_e'}.get(mat)
    if not em or not bevel: return g
    mi = g.mi(em); src = g.mi(mat)
    for f in g.bm.faces:
        if f.material_index == src and len(f.verts) <= 5 and min(e.calc_length() for e in f.edges) < bevel * 2.2:
            per = f.calc_perimeter()
            if f.calc_area() / per < bevel * .75: f.material_index = mi
    return g


def hull(pts, mat='blk', bevel=0.03):
    g = Geo(); g.mi(mat)
    vs = [g.bm.verts.new(p) for p in pts]
    r = bmesh.ops.convex_hull(g.bm, input=vs)
    junk = [e for e in set(r['geom_interior']) | set(r['geom_unused']) if isinstance(e, bmesh.types.BMVert) and e.is_valid]
    if junk:
        bmesh.ops.delete(g.bm, geom=junk, context='VERTS')
    bmesh.ops.dissolve_limit(g.bm, angle_limit=math.radians(1.5), verts=list(g.bm.verts), edges=list(g.bm.edges))
    g.fix_normals()
    return edgeify(g.bevel(bevel, 1, min_angle=8.0), mat, bevel) if bevel else g


def inset(ol, d):
    """Miter inset of a CCW polygon, keeps the point count."""
    n = len(ol); out = []
    for i in range(n):
        a, b, c = V(ol[i - 1]), V(ol[i]), V(ol[(i + 1) % n])
        e0, e1 = (b - a).normalized(), (c - b).normalized()
        n0, n1 = V((-e0.y, e0.x)), V((-e1.y, e1.x)); k = 1 + n0.dot(n1)
        q = b + (n0 + n1) * (d / max(.35, k)); out.append((q.x, q.y))
    return out


def slab(outline, x0, x1, c=0.08, c0=None, mat='blk', bevel=0.022, axis='X'):
    """Side-profile slab: outline (y, z) between x0 and x1; c = chamfer on the x1 side, c0 on the x0 side."""
    c0 = c if c0 is None else c0
    ol = [tuple(p) for p in outline]
    if P.poly_area(ol) < 0:
        ol.reverse()
    s = 1 if x1 > x0 else -1
    secs = []
    if c0 > 0: secs.append((inset(ol, c0), x0))
    secs.append((ol, x0 + s * c0))
    secs.append((ol, x1 - s * c))
    if c > 0: secs.append((inset(ol, c), x1))
    g = P.loft(secs, bevel=0.0, segs=1, mat=mat, axis=axis)
    return edgeify(g.bevel(bevel, 1, min_angle=8.0), mat, bevel) if bevel else g


def box(cx, cy, cz, sx, sy, sz, mat='frm', bevel=0.02, ch=0.0, rot=None):
    g = P.box((sx, sy, sz), bevel=bevel, segs=1, chamfer=ch, mat=mat)
    if rot: g.rotate(rot)
    return g.move(cx, cy, cz)


def cyl(p0, p1, r, mat='frm', segs=24, bevel=0.015):
    p0, p1 = V(p0), V(p1); d = p1 - p0
    up = (0, 0, 1) if abs(d.normalized().z) < 0.9 else (0, 1, 0)
    return P.cylinder(r, d.length, segs, bevel=bevel, bsegs=1, mat=mat, z0=0.0).align(d, up=up, loc=p0)


def bell(loc, ex, rt, re, L, shroud=None, segs=28):
    """Thruster bell: exit centre at loc, exhaust direction ex."""
    d = V(ex).normalized()
    g = mk.bell(rt, re, L, segs=segs, bolts=0, collar=True, ribs=2)
    up = (0, 0, 1) if abs(d.z) < 0.9 else (0, 1, 0)
    return g.align(-d, up=up, loc=V(loc) - d * L)


def louv(c, n, up, w, h, cnt=5, mat='frm', back='dark', glow=None):
    """Louvre bank set in a dark tray, normal n, slats stacked along up."""
    n, up = V(n).normalized(), V(up)
    up = (up - n * up.dot(n)).normalized(); r = up.cross(n).normalized()
    M = Matrix(((r.x, up.x, n.x, c[0]), (r.y, up.y, n.y, c[1]), (r.z, up.z, n.z, c[2]), (0, 0, 0, 1)))
    g = P.box((w, h, 0.05), bevel=0.0, segs=1, mat=glow or back)
    fr = 0.05
    for sx, sy, bx, by in ((0, 1, w + fr, fr), (0, -1, w + fr, fr), (1, 0, fr, h + fr), (-1, 0, fr, h + fr)):
        g.merge(P.box((bx, by, 0.13), bevel=0.012, segs=1, mat=mat).move(sx * w / 2, sy * h / 2, 0.03))
    p = h / cnt
    for i in range(cnt):
        g.merge(P.box((w, p * 0.72, 0.03), bevel=0.0, segs=1, mat=mat).rotate((-38, 0, 0)).move(0, -h / 2 + p * (i + .5), 0.05))
    return g.transform(M)


def skin(g, n, area=0.3, ang=20, margin=0.07, t=0.035, mat=None, ch=0.0, where=None, limit=9):
    """Raised armour panels on the big planar faces of g facing n (merged into g)."""
    fs = [f for f in g.faces_facing(n, ang, min_area=area) if (where is None or where(f.calc_center_median()))]
    fs.sort(key=lambda f: -f.calc_area())
    pl = []
    for f in fs[:limit]:
        m = mat or g.mat_of(f)
        try:
            pl.append(P.armor_on_face(g, f, margin=margin, thickness=t, gap=-0.004, chamfer=ch, bevel=0.008, segs=1, mat=m))
        except Exception as e:
            print('skin', e)
    for q in pl: g.merge(q)
    return g


def seam(g, n, co, no, ang=30, gap=0.03, depth=0.03):
    try: g.groove_cut(g.faces_facing(n, ang), V(co), V(no).normalized(), gap=gap, depth=depth)
    except Exception as e: print('seam', e)
    return g


def shear_x(z0, x0, z1, x1):
    k = (x1 - x0) / (z1 - z0)
    M = Matrix.Identity(4); M[0][2] = k; M[0][3] = x0 - k * z0
    return M


def rot_about(p, axis, deg):
    return Matrix.Translation(V(p)) @ Matrix.Rotation(math.radians(deg), 4, axis) @ Matrix.Translation(-V(p))


# ------------------------------------------------------------------ materials
def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c) + (1,)


def make_mats(wear=True):
    M = {}
    def m(n, col, rough=.4, metal=0., coat=0., emit=None, es=0., edge=None):
        a = bpy.data.materials.new(n); a.use_nodes = True
        nt = a.node_tree; b = nt.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = lin(col); b.inputs['Roughness'].default_value = rough
        b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat
        b.inputs['Coat Roughness'].default_value = .12
        if emit:
            b.inputs['Emission Color'].default_value = lin(emit); b.inputs['Emission Strength'].default_value = es
        if wear:
            nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1.7; nz.inputs['Detail'].default_value = 5
            tc = nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
            mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = .35; mr.inputs['From Max'].default_value = .68
            mr.inputs['To Min'].default_value = max(.05, rough - .03); mr.inputs['To Max'].default_value = rough + .05
            nt.links.new(nz.outputs[0], mr.inputs['Value']); nt.links.new(mr.outputs[0], b.inputs['Roughness'])
            if edge:
                ge = nt.nodes.new('ShaderNodeNewGeometry'); r2 = nt.nodes.new('ShaderNodeMapRange')
                r2.inputs['From Min'].default_value = .52; r2.inputs['From Max'].default_value = .6
                nt.links.new(ge.outputs['Pointiness'], r2.inputs['Value'])
                mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'
                mx.inputs['A'].default_value = lin(col); mx.inputs['B'].default_value = lin(edge)
                nt.links.new(r2.outputs[0], mx.inputs['Factor']); nt.links.new(mx.outputs['Result'], b.inputs['Base Color'])
        M[n] = a
    m('blk', '#0b0c0f', .36, .0, .35)
    m('blk_e', '#3b424c', .35, .3)
    m('gry', '#2e3641', .44, .0, .2)
    m('gry_e', '#6b7683', .38, .3)
    m('crm', '#7c0e1c', .36, .35, .2)
    m('frm', '#191b1f', .42, .7)
    m('dark', '#08090a', .7)
    m('steel', '#6a6e74', .32, 1.); m('steel_dark', '#2a2c30', .4, .9); m('paint_dark', '#1b1d21', .45, .4)
    m('chrome', '#c3c7cc', .14, 1.); m('rubber', '#0c0c0d', .75)
    m('bone', '#c9c2b0', .55); m('nozzle_inner', '#1a1210', .55, .6)
    m('glow', '#ff5a20', .5, emit='#ff6a28', es=5.); m('glow_rim', '#7a2010', .6, emit='#b02808', es=1.4)
    m('eye', '#ff1020', .3, emit='#ff1424', es=5.); m('blade', '#ff2030', .4, emit='#ff1020', es=3.)
    m('bell_heat', '#4a3a34', .35, .9)
    m('flame', '#ff7a30', .5, emit='#ff4208', es=4.); m('flame2', '#ffe0b0', .5, emit='#ff9a3a', es=14.)
    M['paint_primary'] = M['blk']; M['paint_accent'] = M['crm']; M['paint_secondary'] = M['gry']
    return M


class Rig:
    def __init__(self):
        self.geo = {}; self.piv = {}; self.par = {}; self.marks = []
    def pivot(self, n, p, parent=None): self.piv[n] = V(p); self.par[n] = parent
    def add(self, n, *gs):
        g = self.geo.setdefault(n, Geo())
        for x in gs: g.merge(x)
    def both(self, n, g):
        """g built on the +X (left) side; mirrored copy to the right."""
        self.add(n + '_R', g.copy().mirror('X')); self.add(n + '_L', g)
    def mark(self, node, text, loc, n, up, size, mat='bone', shear=0.0):
        self.marks.append((node, text, V(loc), V(n).normalized(), V(up), size, mat, shear))
    def finish(self):
        M = make_mats(); self.mats = M
        self.E = {}; self.obs = []; tris = 0
        col = bpy.data.collections.new('mech'); bpy.context.scene.collection.children.link(col); self.col = col
        for n, p in self.piv.items():
            e = bpy.data.objects.new(n, None); col.objects.link(e); self.E[n] = e
            pa = self.par[n]
            if pa: e.parent = self.E[pa]; e.location = p - self.piv[pa]
            else: e.location = p
        for n, g in self.geo.items():
            tris += g.tris() if callable(g.tris) else g.tris
            pal = [M[x] for x in dict.fromkeys(g.mats) if x in M]
            names = [x for x in dict.fromkeys(g.mats) if x in M]
            miss = [x for x in g.mats if x not in M]
            if miss: print('missing mats', n, miss)
            # to_object matches by material name: unify aliases
            g.mats = [M[x].name if x in M else 'blk' for x in g.mats]
            pal = list(dict.fromkeys(M[x] for x in names)) or [M['blk']]
            ob = g.to_object('g_' + n, pal, col=col, sharp_angle=30)
            ob.parent = self.E[n]; ob.location = -self.piv[n]
            self.obs.append(ob)
        font = bpy.data.fonts.load(FONT)
        for i, (n, text, loc, nn, up, size, mat, sh) in enumerate(self.marks):
            cu = bpy.data.curves.new('t%d' % i, 'FONT'); cu.body = text; cu.font = font; cu.size = size
            cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.extrude = .003; cu.shear = sh
            cu.materials.append(M[mat])
            ob = bpy.data.objects.new('t%d' % i, cu); col.objects.link(ob)
            u = (up - nn * up.dot(nn)).normalized(); r = u.cross(nn).normalized()
            ob.parent = self.E[n]
            ob.matrix_local = Matrix.Translation(-self.piv[n]) @ Matrix(((r.x, u.x, nn.x, loc.x), (r.y, u.y, nn.y, loc.y), (r.z, u.z, nn.z, loc.z), (0, 0, 0, 1)))
            self.obs.append(ob)
        self.tris = tris
        print('TRIS', tris)
    def pose(self, d, root=(0, 0, 0)):
        for n, e in self.E.items(): e.rotation_euler = (0, 0, 0)
        for n, r in d.items():
            if n in self.E: self.E[n].rotation_euler = tuple(math.radians(a) for a in r)
        self.E['root'].location = root


def leg_ik(hip, knee, ankle, target, pelvis_pitch=0.0, foot=0.0, drop=0.0):
    """Planar two-bone IK (YZ), same idea as rigmotion.js. target = ankle (y, z) relative to the pelvis-moved hip
    in the world frame. Returns local X rotations (deg) for thigh, shin, foot; foot = world pitch (+ toes down)."""
    a = V((knee.y - hip.y, knee.z - hip.z)); b = V((ankle.y - knee.y, ankle.z - knee.z))
    p = math.radians(pelvis_pitch); c, s = math.cos(-p), math.sin(-p)
    d = V((target[0] * c - target[1] * s, target[0] * s + target[1] * c))
    la, lb = a.length, b.length; D = min(d.length, (la + lb) * .999)
    al = math.acos(max(-1, min(1, (la * la + D * D - lb * lb) / (2 * la * D)))); ad = math.atan2(d.y, d.x)
    ks = [V((la * math.cos(ad + q), la * math.sin(ad + q))) for q in (al, -al)]
    k = min(ks, key=lambda v: v.x); ang = lambda v: math.atan2(v.y, v.x)
    w = lambda t: (math.degrees(t) + 180) % 360 - 180
    th = w(ang(k) - ang(a)); sh = w(ang(d.normalized() * D - k) - ang(b))
    return th, w(math.radians(sh - th)), foot - sh - pelvis_pitch


# ------------------------------------------------------------------ studio
def studio():
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.use_denoising = True
    c.max_bounces = 5; c.diffuse_bounces = 2; c.glossy_bounces = 3; c.use_adaptive_sampling = True
    sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
    sc.render.image_settings.file_format = 'PNG'
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.view_settings.exposure = .55
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = lin('#8b9096'); w.node_tree.nodes['Background'].inputs[1].default_value = .42
    me = bpy.data.meshes.new('floor'); s = 70
    prof = [(-50, 0), (22, 0)] + [(22 + 12 * math.sin(t * math.pi / 24), 12 - 12 * math.cos(t * math.pi / 24)) for t in range(1, 13)] + [(34, 70)]
    vs = [(x, y, z) for y, z in prof for x in (-s, s)]
    me.from_pydata(vs, [], [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(prof) - 1)])
    for p in me.polygons: p.use_smooth = True
    fl = bpy.data.objects.new('floor', me); sc.collection.objects.link(fl)
    fm = bpy.data.materials.new('floor'); fm.use_nodes = True
    b = fm.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = lin('#a4a8ad'); b.inputs['Roughness'].default_value = .75
    me.materials.append(fm)
    rig = bpy.data.objects.new('lights', None); sc.collection.objects.link(rig)
    def area(n, loc, tgt, size, power, col):
        l = bpy.data.lights.new(n, 'AREA'); l.energy = power; l.size = size[0]; l.shape = 'RECTANGLE'; l.size_y = size[1]; l.color = lin(col)[:3]
        o = bpy.data.objects.new(n, l); sc.collection.objects.link(o); o.location = loc
        o.rotation_euler = (V(tgt) - V(loc)).to_track_quat('-Z', 'Y').to_euler(); o.parent = rig; o.visible_camera = False
    # camera-relative rig: camera at -Y looking +Y; key = upper left, rim = behind right / left
    area('key', (-9, -12, 14), (0, 0, 5), (5, 5), 4300, '#fff1e0')
    area('fill', (14, -10, 5), (0, 0, 4), (9, 9), 900, '#dfe8ff')
    area('rimR', (8, 13, 13), (0, 0, 5), (2, 9), 3000, '#e6efff')
    area('rimL', (-11, 10, 8), (0, 0, 4), (2, 9), 3000, '#e6efff')
    area('wall', (0, 6, 16), (0, 30, 8), (30, 6), 5200, '#f2f5ff')
    area('low', (0, -14, 1.2), (0, 0, 3), (10, 2), 500, '#ffffff')
    return rig


def human(x, y):
    g = Geo()
    g.merge(P.dome(.11, .13, 12, 4, mat='bone').move(0, 0, 1.6), P.cylinder(.1, .16, 10, mat='bone').move(0, 0, 1.56))
    g.merge(P.box((.42, .24, .62), bevel=.05, segs=1, mat='bone').move(0, 0, 1.15))
    for s in (-1, 1):
        g.merge(P.box((.15, .18, .84), bevel=.03, segs=1, mat='bone').move(s * .11, 0, .42), P.box((.1, .12, .66), bevel=.03, segs=1, mat='bone').move(s * .28, 0, 1.1))
    ob = g.move(x, y, 0).to_object('human', [bpy.data.materials['bone']]); return ob


def shoot(path, lights, az, el, target, ortho=None, dist=26, lens=76, res=(1000, 1400), samples=16, sil=False, hide=()):
    """az: 0 = camera in front (-Y), + = towards the mech's left (+X)."""
    sc = bpy.context.scene
    cam = bpy.data.objects.get('cam')
    if not cam:
        cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    a, e = math.radians(az), math.radians(el)
    d = V((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    cam.location = V(target) + d * dist; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    cam.data.type = 'ORTHO' if ortho else 'PERSP'
    if ortho: cam.data.ortho_scale = ortho
    else: cam.data.lens = lens
    cam.data.clip_end = 300
    lights.rotation_euler = (0, 0, a); bpy.data.objects['floor'].rotation_euler = (0, 0, a)
    sc.render.resolution_x, sc.render.resolution_y = res; sc.cycles.samples = samples
    sc.render.filepath = path
    vl = bpy.context.view_layer
    fl = bpy.data.objects['floor']
    bg = sc.world.node_tree.nodes['Background']
    if sil:
        mm = bpy.data.materials.get('sil')
        if not mm:
            mm = bpy.data.materials.new('sil'); mm.use_nodes = True; nt = mm.node_tree; nt.nodes.clear()
            em = nt.nodes.new('ShaderNodeEmission'); em.inputs[0].default_value = (0, 0, 0, 1); o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(em.outputs[0], o.inputs[0])
        vl.material_override = mm; fl.hide_render = True
        o1 = bg.inputs[1].default_value, sc.view_settings.view_transform, sc.view_settings.look, sc.view_settings.exposure
        bg.inputs[1].default_value = 3; sc.cycles.samples = 4; sc.view_settings.look = 'None'; sc.view_settings.view_transform = 'Standard'
        bpy.ops.render.render(write_still=True)
        vl.material_override = None; fl.hide_render = False
        bg.inputs[1].default_value, sc.view_settings.view_transform = o1[0], o1[1]; sc.view_settings.look, sc.view_settings.exposure = o1[2], o1[3]
    else:
        bpy.ops.render.render(write_still=True)
