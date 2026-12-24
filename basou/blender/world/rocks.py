"""岩・倒木・切株: CC0スキャンを組み合わせ、隙間を芯で埋めて1つの閉じた形に巻き直し→縮約→色・陰・法線を焼く。
  python rocks.py bake [id,…] → OUT/rk_<id>.npz, rk_<id>_{c,n}.png    python rocks.py pack → rock_base.png / rock_n.png / rocks.npz"""
import sys, os, math, numpy as np
from common import *
PH = os.environ.get('BASOU_CC0', '/tmp/claude-0/s/591176821164/scratchpad/cc0/ph')
AW, AH = 2048, 2560
C5 = lambda i: ((i % 4) * 512, 1024 + (i // 4) * 512, 512)
CELL = dict(cliff_a=(0, 0, 1024), sea_stack=(1024, 0, 1024), **{n: C5(i) for i, n in enumerate(['cliff_b', 'boulder_a', 'boulder_b', 'boulder_c', 'rock_b', 'rock_flat', 'deadwood', 'stump', 'rock_a', 'moss_rock', 'pebbles'])})
# 部品: (スキャン, 物体名の一部, 拡大, 回転z, 位置(x,y,z), 彩度)
N_ = 'namaqualand_'
SPEC = {
 'boulder_a': dict(size=(2.7, 1.95, 2.45), parts=[(N_ + 'boulder_04', '', 1.05, .4, (0, 0, 0), .30)], tris=(1500, 150), moss=.25),
 'boulder_b': dict(size=(2.0, 1.2, 1.5), parts=[('boulder_01', '', 1.1, 0, (0, 0, 0), .45)], tris=(1500, 140), moss=.15),
 'boulder_c': dict(size=(3.3, 1.75, 2.7), parts=[('rock_moss_set_01', 'rock02', 1.15, 1.2, (0, 0, 0), .6)], tris=(1500, 150), moss=.3),
 'rock_b': dict(size=(3.0, 2.0, 2.5), parts=[('rock_moss_set_01', 'rock04', 1.3, .3, (0, 0, 0), .6)], tris=(1300, 130), moss=.35),
 'rock_a': dict(size=(1.55, .85, 1.25), parts=[('rock_moss_set_02', 'rock10', .75, .2, (0, 0, 0), .7)], tris=(800, 80), moss=.25),
 'moss_rock': dict(size=(1.65, .95, 1.35), parts=[('rock_moss_set_02', 'rock11', .9, 1.4, (0, 0, 0), .7)], tris=(1100, 110), moss=1.0),
 'rock_flat': dict(size=(3.3, .8, 2.7), parts=[(N_ + 'boulder_05', '', 2.4, .2, (0, 0, 0), .35)], tris=(1200, 120), moss=.1),
 'cliff_a': dict(size=(9.4, 7.0, 5.4), parts=[(N_ + 'cliff_01', '', 1.15, 0, (0, -.4, 0), .5), ('rock_face_01', '', 1.25, 0, (-2.4, .3, 1.9), .6), ('rock_face_02', '', 1.5, .2, (1.9, .5, 2.4), .55), ('rock_face_01', '', 1.4, 3.14, (0, 2.0, .4), .6), ('rock_face_02', '', 1.6, 1.7, (4.0, 1.0, .5), .55), ('rock_face_02', '', 1.6, -1.6, (-4.0, 1.0, .5), .55), (N_ + 'boulder_03', '', 1.2, .5, (.2, .9, 4.9), .4)], core=(7.4, 3.4, 5.6), corey=.9, tris=(4200, 330), moss=.55),
 'cliff_b': dict(size=(6.2, 5.0, 3.7), parts=[('rock_face_02', '', 1.5, 0, (-1.0, -.5, 0), .55), ('rock_face_01', '', 1.0, .15, (1.7, -.4, .2), .6), ('rock_face_01', '', 1.15, 3.2, (.2, 1.2, .2), .6), ('rock_face_02', '', 1.2, 1.6, (2.5, .3, 0), .55), ('rock_face_02', '', 1.3, -1.5, (-2.4, .4, .1), .55), (N_ + 'boulder_04', '', .9, .5, (.3, .2, 3.3), .3)], core=(4.6, 2.2, 3.8), corey=.4, tris=(2800, 240), moss=.6),
 'sea_stack': dict(size=(6.2, 11.0, 5.6), parts=[('rock_face_02', '', 1.9, 0, (0, -1.5, 0), .4), ('rock_face_01', '', 1.3, 2.1, (1.6, .9, 0), .5), ('rock_face_02', '', 1.9, -2.0, (-1.6, .8, .2), .4), ('rock_face_01', '', 1.0, .1, (.1, -1.0, 4.3), .5), ('rock_face_02', '', 1.5, 2.2, (.9, .7, 4.2), .4), ('rock_face_02', '', 1.4, -2.1, (-.9, .6, 4.4), .4), (N_ + 'boulder_03', '', 1.1, .9, (0, 0, 7.6), .3), (N_ + 'boulder_04', '', .9, 2., (.4, .2, 8.9), .3)], core=(3.0, 2.6, 8.4), corey=0, taper=.45, tris=(3800, 300), moss=.35),
 'deadwood': dict(size=(4.2, .75, 1.1), parts=[('dead_tree_trunk_02', '', 1.0, 0, (0, 0, 0), .8)], tris=(1800, 160), moss=.5, vox=150, skirt=0, sink=.10),
 'stump': dict(size=(1.5, .62, 1.6), parts=[('tree_stump_01', '', 1.0, 0, (0, 0, 0), .85)], tris=(1300, 120), moss=.4, vox=110, sink=.02),
 'pebbles': dict(size=(2.5, .16, 2.1), tris=(0, 0), moss=0)}
def charts(me):
    """展開の縫い目: 強くならした形の面の向きで5方向に分け、小さな飛び地は周りに吸収させる(細切れの島を作らない)"""
    import bmesh
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bm.verts.ensure_lookup_table(); P = np.array([tuple(v.co) for v in bm.verts]); E = np.array([(e.verts[0].index, e.verts[1].index) for e in bm.edges]); dg = np.bincount(E.ravel(), minlength=len(P))[:, None].clip(1); Q = P.copy()
    for _ in range(60): m = np.zeros_like(Q); np.add.at(m, E[:, 0], Q[E[:, 1]]); np.add.at(m, E[:, 1], Q[E[:, 0]]); Q = Q * .4 + m / dg * .6
    F = [[v.index for v in f.verts] for f in bm.faces]; N = np.array([np.cross(Q[f[1]] - Q[f[0]], Q[f[2]] - Q[f[0]]) for f in F]); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12; ex = P.max(0) - P.min(0); D = np.array([(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1)], float); W = N @ D.T; W[:, 4] *= .92; lab = W.argmax(1); nb = [[(e.link_faces[0].index if e.link_faces[1].index == f.index else e.link_faces[1].index, e.calc_length()) for e in f.edges if len(e.link_faces) == 2] for f in bm.faces]
    def comps():
        c = np.full(len(F), -1); k = 0
        for i in range(len(F)):
            if c[i] >= 0: continue
            st = [i]; c[i] = k
            while st:
                x = st.pop()
                for y, _ in nb[x]:
                    if c[y] < 0 and lab[y] == lab[x]: c[y] = k; st.append(y)
            k += 1
        return c, np.bincount(c)
    for _ in range(14):
        new = lab.copy()
        for i, L in enumerate(nb):
            w = np.zeros(5); w[lab[i]] += .35 * sum(l for _, l in L)
            for j, l in L: w[lab[j]] += l
            new[i] = w.argmax()
        lab = new
    for _ in range(40):
        c, n = comps(); k = int(n.argmin())
        if n[k] >= max(24, len(F) * .02) or len(n) < 4: break
        w = np.zeros(5); own = lab[np.flatnonzero(c == k)[0]]
        for i in np.flatnonzero(c == k): [w.__setitem__(lab[j], w[lab[j]] + l) for j, l in nb[i] if c[j] != k]
        if w.max() <= 0: break
        lab[c == k] = w.argmax()
    for e in bm.edges: e.seam = bool(len(e.link_faces) == 2 and lab[e.link_faces[0].index] != lab[e.link_faces[1].index])
    print('charts', len(comps()[1]), flush=True); bm.to_mesh(me); bm.free()
def bake(id):
    import bpy, bmesh
    from mathutils import Vector, Matrix
    sp = SPEC[id]; bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 1; hi = []; cache = {}
    def bbox(obs): P = np.concatenate([np.array([tuple(o.matrix_world @ v.co) for v in o.data.vertices][::max(1, len(o.data.vertices) // 20000)]) for o in obs]); return P.min(0), P.max(0)
    def mat(img, sat, scale=None):
        m = bpy.data.materials.new('h'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); N = nt.nodes.new; lk = nt.links.new; t = N('ShaderNodeTexImage'); t.image = img
        if scale: t.projection = 'BOX'; t.projection_blend = .3; g = N('ShaderNodeTexCoord'); mp = N('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (scale,) * 3; lk(g.outputs['Object'], mp.inputs[0]); lk(mp.outputs[0], t.inputs[0])
        hs = N('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value = sat; lk(t.outputs[0], hs.inputs['Color']); ge = N('ShaderNodeNewGeometry'); sx = N('ShaderNodeSeparateXYZ'); lk(ge.outputs['Normal'], sx.inputs[0]); ns = N('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 2.2; ns.inputs['Detail'].default_value = 8; tc = N('ShaderNodeNewGeometry'); lk(tc.outputs['Position'], ns.inputs['Vector'])
        ad = N('ShaderNodeMath'); ad.operation = 'MULTIPLY_ADD'; ad.inputs[1].default_value = .75; lk(sx.outputs[2], ad.inputs[0]); lk(ns.outputs[0], ad.inputs[2]); rp = N('ShaderNodeMapRange'); mo = sp['moss']; rp.inputs[1].default_value = 1.32 - .55 * mo; rp.inputs[2].default_value = 1.50 - .55 * mo; rp.inputs[4].default_value = min(.92, .35 + .6 * mo) if mo else 0; lk(ad.outputs[0], rp.inputs[0]); mt = N('ShaderNodeTexImage'); mt.image = moss; mt.projection = 'BOX'; mt.projection_blend = .3; g2 = N('ShaderNodeMapping'); g2.inputs['Scale'].default_value = (.7,) * 3; lk(tc.outputs['Position'], g2.inputs[0]); lk(g2.outputs[0], mt.inputs[0]); mc = N('ShaderNodeHueSaturation'); mc.inputs['Saturation'].default_value = 1.0; mc.inputs['Value'].default_value = .85; lk(mt.outputs[0], mc.inputs['Color'])
        mx = N('ShaderNodeMix'); mx.data_type = 'RGBA'; lk(rp.outputs[0], mx.inputs[0]); lk(hs.outputs[0], mx.inputs[6]); lk(mc.outputs[0], mx.inputs[7]); e = N('ShaderNodeEmission'); lk(mx.outputs[2], e.inputs[0]); o = N('ShaderNodeOutputMaterial'); lk(e.outputs[0], o.inputs[0]); return m
    img = lambda p: bpy.data.images.load(p, check_existing=True); moss = img(f'{PH}/mossy_rock/mossy_rock_diff_1k.jpg'); grey = f'{PH}/rock_face_03/rock_face_03_diff_1k.jpg'
    if id == 'pebbles':
        r = np.random.default_rng(3)
        for k in range(6):
            bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1); ph = r.uniform(0, 6, 6)
            for v in bm.verts: c = v.co.copy(); f = 1 + .07 * math.sin(3 * c.x + ph[0]) + .06 * math.sin(4 * c.y + ph[1] + c.z * 2) + .05 * math.sin(5 * c.z + ph[2]); v.co = Vector((c.x * 1.0, c.y * (.62 + .05 * k), c.z * (.42 + .04 * (k % 3)))) * f * .5 + Vector((k * 1.3, 0, 0))
            me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('p', me); sc.collection.objects.link(o); me.materials.append(mat(img(f'{PH}/{["rock_boulder_dry", "rock_face_03", "lichen_rock"][k % 3]}/{["rock_boulder_dry", "rock_face_03", "lichen_rock"][k % 3]}_diff_1k.jpg'), [.35, .2, .5][k % 3], .8)); hi.append(o)
            lw = me.copy(); l = bpy.data.objects.new('l', lw); sc.collection.objects.link(l); lw.materials.clear(); d = l.modifiers.new('d', 'DECIMATE'); d.ratio = 40 / len(lw.polygons); cache[k] = l
        bpy.context.view_layer.update(); lows = list(cache.values()); bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in lows]; bpy.context.view_layer.objects.active = lows[0]; [setattr(bpy.context.view_layer.objects, 'active', o) or bpy.ops.object.modifier_apply(modifier='d') for o in lows]; bpy.context.view_layer.objects.active = lows[0]; bpy.ops.object.join(); lo = lows[0]; K = None
    else:
        for f, sub, s, rz, loc, sat in sp['parts']:
            old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{PH}/{f}/{f}_1k.gltf'); new = [o for o in bpy.data.objects if o not in old]; ms = [o for o in new if o.type == 'MESH' and sub in o.name]; bpy.context.view_layer.update()
            for o in ms: mw = o.matrix_world.copy(); o.parent = None; o.data = o.data.copy(); o.data.transform(mw); o.matrix_world = Matrix()
            [bpy.data.objects.remove(o) for o in new if o not in ms]; a, b = bbox(ms); c = (a + b) / 2; M = Matrix.Translation(Vector(loc)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Scale(s, 4) @ Matrix.Translation(Vector((-c[0], -c[1], -a[2])))
            for o in ms:
                o.data.transform(M)
                for i, m in enumerate(o.data.materials): im = next(n.image for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and 'diff' in n.image.name); o.data.materials[i] = mat(im, sat)
                hi.append(o)
        if sp.get('core'):
            w, d, h = sp['core']; bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1); tp = sp.get('taper', .75); r = np.random.default_rng(1); ph = r.uniform(0, 6, 6)
            for v in bm.verts: c = v.co; q = max(abs(c.x), abs(c.y), abs(c.z)) ** .7; z = (c.z / q * .5 + .5); k = (1 + (tp - 1) * z) * (1 + .12 * math.sin(c.x * 6 + ph[0] + z * 5) + .1 * math.sin(c.y * 7 + ph[1] - z * 8)); v.co = Vector((c.x / q * w / 2 * k, c.y / q * d / 2 * k + sp['corey'], z * h))
            me = bpy.data.meshes.new('core'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('core', me); sc.collection.objects.link(o); me.materials.append(mat(img(grey), .5, .35)); hi.append(o)
        bpy.context.view_layer.update()
        # 全体を目標寸法へ
        a, b = bbox(hi); S = sp['size']; k = Vector((S[0] / (b[0] - a[0]), S[2] / (b[1] - a[1]), S[1] / (b[2] - a[2]))); M = Matrix.Diagonal((*k, 1)) @ Matrix.Translation(Vector((-(a[0] + b[0]) / 2, -(a[1] + b[1]) / 2, -a[2]))); [o.data.transform(M) for o in hi]
        dup = []; 
        for o in hi: q = o.copy(); q.data = o.data.copy(); q.data.materials.clear(); sc.collection.objects.link(q); dup.append(q)
        bpy.ops.object.select_all(action='DESELECT'); [q.select_set(True) for q in dup]; bpy.context.view_layer.objects.active = dup[0]; (bpy.ops.object.join() if len(dup) > 1 else None); lo = dup[0]
        bm = bmesh.new(); bm.from_mesh(lo.data); bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=max(S) * .0005); bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0); bm.to_mesh(lo.data); bm.free()
        md = lo.modifiers.new('r', 'REMESH'); md.mode = 'VOXEL'; md.voxel_size = max(S) / sp.get('vox', 100); md.adaptivity = 0; bpy.ops.object.modifier_apply(modifier='r')
        bm = bmesh.new(); bm.from_mesh(lo.data)      # 最大の塊だけ残す
        seen = set(); best = []
        for v in bm.verts:
            if v in seen: continue
            st = [v]; seen.add(v); g = []
            while st:
                x = st.pop(); g.append(x)
                for e in x.link_edges:
                    y = e.other_vert(x)
                    if y not in seen: seen.add(y); st.append(y)
            if len(g) > len(best): best = g
        B = set(best); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v not in B], context='VERTS')
        z0 = S[1] * sp.get('sink', .06); bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, z0), plane_no=(0, 0, 1), clear_inner=True); bm.to_mesh(lo.data); bm.free()    # 底は見えないので捨てる
        d = lo.modifiers.new('d', 'DECIMATE'); d.ratio = sp['tris'][0] / (len(lo.data.polygons) * 2); d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d'); K = z0
    print(id, 'low', len(lo.data.polygons), flush=True); me = lo.data; [me.uv_layers.remove(u) for u in list(me.uv_layers)]; me.uv_layers.new(name='U'); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo; charts(me); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=.002) if id != 'pebbles' else bpy.ops.uv.smart_project(angle_limit=math.radians(75), island_margin=.004, area_weight=.3, scale_to_bounds=False); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=.006, rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
    R = CELL[id][2] * (1 if CELL[id][2] > 600 else 2); res = {}; m = bpy.data.materials.new('bk'); m.use_nodes = True; me.materials.clear(); me.materials.append(m); tn = m.node_tree.nodes.new('ShaderNodeTexImage'); m.node_tree.nodes.active = tn; ds = max(sp['size']) if id != 'pebbles' else .5
    for typ, spp in (('EMIT', 4), ('NORMAL', 4), ('AO', 24)):
        im = bpy.data.images.new(typ, R, R, float_buffer=typ != 'EMIT', alpha=True); im.colorspace_settings.name = 'sRGB' if typ == 'EMIT' else 'Non-Color'; tn.image = im; sc.cycles.samples = spp; bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in hi]; lo.select_set(True); bpy.context.view_layer.objects.active = lo
        bpy.ops.object.bake(type=typ, use_selected_to_active=True, cage_extrusion=ds * .035, max_ray_distance=ds * .10, margin=int(R / 64), margin_type='EXTEND', normal_space='TANGENT'); q = np.zeros(R * R * 4, 'f4'); im.pixels.foreach_get(q); res[typ] = q.reshape(R, R, 4)[::-1]
    ao = np.clip(res['AO'][..., 0], 0, 1); c = np.clip(res['EMIT'][..., :3], 0, 1) * (.45 + .55 * ao[..., None]); from PIL import Image
    Image.fromarray((np.clip(c, 0, 1) * 255).astype('u1')).save(OUT + f'/rk_{id}_c.png'); Image.fromarray((np.clip(res['NORMAL'][..., :3], 0, 1) * 255).astype('u1')).save(OUT + f'/rk_{id}_n.png')
    out = {}
    def dump(ob, s):
        me = ob.data; me.calc_loop_triangles(); n = len(me.loops); li = np.zeros(n, 'i4'); me.loops.foreach_get('vertex_index', li); P = np.zeros(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3)[li]; N = np.zeros(n * 3, 'f4'); me.corner_normals.foreach_get('vector', N); N = N.reshape(-1, 3); U = np.zeros(n * 2, 'f4'); me.uv_layers[0].data.foreach_get('uv', U); T = np.zeros(len(me.loop_triangles) * 3, 'i4'); me.loop_triangles.foreach_get('loops', T); out.update({s + 'P': np.c_[P[:, 0], P[:, 2], -P[:, 1]], s + 'N': np.c_[N[:, 0], N[:, 2], -N[:, 1]], s + 'U': U.reshape(-1, 2), s + 'F': T.reshape(-1, 3)})
    dump(lo, '')
    if id != 'pebbles':
        d = lo.modifiers.new('d', 'DECIMATE'); d.ratio = sp['tris'][1] / len(me.polygons); d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d'); dump(lo, 'l'); out['z0'] = K
    np.savez(OUT + f'/rk_{id}.npz', **out); print(id, 'done', len(out['F']), flush=True)
def fill(a, hole):
    from scipy import ndimage as nd
    if not hole.any() or hole.all(): return a
    i = nd.distance_transform_edt(hole, return_distances=False, return_indices=True); return a[i[0], i[1]]
def pack():
    from PIL import Image
    A = Image.new('RGB', (AW, AH), (110, 108, 100)); N = Image.new('RGB', (AW, AH), (128, 128, 255)); Z = {}
    for id, (x, y, s) in CELL.items():
        f = OUT + f'/rk_{id}'
        if not os.path.exists(f + '.npz'): print('無し', id); continue
        a = np.asarray(Image.open(f + '_c.png').convert('RGB')); nm = np.asarray(Image.open(f + '_n.png').convert('RGB')); hole = (a.astype(int).sum(-1) < 6) | (nm.astype(int).sum(-1) < 30); m = a[~hole].mean(); rs = lambda z: np.asarray(Image.fromarray(fill(z, hole)).resize((s, s), Image.LANCZOS)); nm = rs(nm); a = rs(a).astype('f4'); a = a * np.clip(118 / m, .8, 1.5) if id not in ('deadwood', 'stump') else a * np.clip(100 / m, .8, 1.5); print(id, 'mean', round(float(m))); A.paste(Image.fromarray(np.clip(a, 0, 255).astype('u1')), (x, y)); N.paste(Image.fromarray(nm), (x, y)); D = np.load(f + '.npz'); uv = lambda U: np.c_[(x + U[:, 0] * s) / AW, 1 - (y + (1 - U[:, 1]) * s) / AH]; S = SPEC[id]['size']
        if id == 'pebbles':
            P, Nn, U, F = D['P'], D['N'], uv(D['U']), D['F']; k_ = np.round(P[:, 0] / 1.3).astype(int); r = np.random.default_rng(8); pp = {'': [], '_l': []}; pos = []
            for i in range(62):
                k = int(r.integers(6)); rad = 1.15 * math.sqrt(r.random()); a = r.uniform(0, 6.283); sz = r.uniform(.07, .17) * (1.25 - .35 * rad) * (1.8 if r.random() < .08 else 1); ry = r.uniform(0, 6.283); c, s_ = math.cos(ry), math.sin(ry); M = np.array([[c, 0, s_], [0, 1, 0], [-s_, 0, c]]); sel = k_ == k; Q = (P[sel] - [1.3 * k, 0, 0]) @ M.T * sz * 1.6 + [rad * math.cos(a) * 1.1, sz * .10, rad * math.sin(a) * .92]; ft = sel[F[:, 0]]; mp = np.cumsum(sel) - 1; g = r.uniform(.72, 1.05); w = r.normal(0, .035); it = (Q, Nn[sel] @ M.T, U[sel], np.tile([g * (1 + w), g, g * (1 - w)], (sel.sum(), 1)), mp[F[ft]])
                pp[''].append(it)
                if len(pp['_l']) < 14 and sz > .10: n = len(it[4]); pp['_l'].append((*it[:4], it[4][::1]))
            for s_, L in pp.items():
                k = 0; F2 = []
                for it in L: F2.append(it[4] + k); k += len(it[0])
                for j, q in enumerate('PNUC'): Z[f'pebbles{s_}_{q}'] = np.concatenate([it[j] for it in L])
                Z[f'pebbles{s_}_F'] = np.concatenate(F2)
            Z['pebbles_B'] = np.zeros((0, 6)); continue
        z0 = float(D['z0'])
        for s_, t in (('', ''), ('_l', 'l')):
            P = D[t + 'P'].astype(float).copy(); P[:, 1] -= z0; h = S[1]; sk = SPEC[id].get('skirt', 1); q = np.clip(1 - P[:, 1] / (h * .14), 0, 1); wide = 1 + .07 * q ** 1.5 * sk; P[:, 0] *= wide; P[:, 2] *= wide; P[:, 1] -= (q ** 2) * min(.45, h * .16) * sk + (0 if sk else .06); C = np.ones((len(P), 3)) * (1 - .38 * q[:, None] ** 1.3 * sk); Z[id + s_ + '_P'] = P; Z[id + s_ + '_N'] = D[t + 'N']; Z[id + s_ + '_U'] = uv(D[t + 'U']); Z[id + s_ + '_C'] = C; Z[id + s_ + '_F'] = D[t + 'F']
        # 衝突箱: 高さ3段の断面(90%点)
        P = Z[id + '_P']; B = []; n = 1 if S[1] < 1.3 else 2 if S[1] < 3 else 4; H = P[:, 1].max()
        for i in range(n):
            a, b = H * i / n, H * (i + 1) / n * (.93 if i == n - 1 else 1); q = P[(P[:, 1] >= a - .05) & (P[:, 1] <= b + .05)]; lo, hi = np.percentile(q[:, 0], [9, 91]), np.percentile(q[:, 2], [9, 91]); B.append([(lo[0] + lo[1]) / 2, (a + b) / 2, (hi[0] + hi[1]) / 2, (lo[1] - lo[0]) / 2, (b - a) / 2, (hi[1] - hi[0]) / 2])
        Z[id + '_B'] = np.array(B)
    A.save(OUT + '/rock_base.png'); N.save(OUT + '/rock_n.png'); np.savez(OUT + '/rocks.npz', **Z)
if __name__ == '__main__':
    if sys.argv[1] == 'bake': [bake(i) for i in (sys.argv[2].split(',') if len(sys.argv) > 2 else CELL)]
    pack()
