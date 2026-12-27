# 動物の造形: 骨ごとのテーパー付きカプセルを滑らかに合成(SDF)→マーチングキューブ→Blenderで減面・スキニング→GLB
# 使い方: python animals.py OUT.glb [species,...]   座標は glTF 系(Y上, +Z 前)で記述
import sys, math, numpy as np, bpy
from skimage import measure
from mathutils import Vector
OUT = sys.argv[1]; ONLY = sys.argv[2].split(',') if len(sys.argv) > 2 else None
V = lambda *a: np.array(a, float)

def rcone(P, a, b, ra, rb, sx):
    """丸テーパー円柱までの距離。sx<1 で左右に薄い"""
    Q = P.copy(); cx = (a[0] + b[0]) / 2; Q[..., 0] = (Q[..., 0] - cx) / sx + cx
    ba = b - a; l2 = max(ba @ ba, 1e-9); t = np.clip(((Q - a) @ ba) / l2, 0, 1)
    d = np.linalg.norm(Q - (a + t[..., None] * ba), axis=-1) - (ra + (rb - ra) * t)
    return d * min(1, sx)

class Animal:
    def __init__(s, name, vox, tris): s.name, s.vox, s.tris = name, vox, tris; s.bones = []; s.prims = []; s.extra = []; s.eyes = []; s.color = None; s.snap = {}
    def bone(s, n, head, parent=None): s.bones.append((n, V(*head), parent)); return n
    def p(s, bone, a, b, ra, rb, sx=1., k=None): s.prims.append((bone, V(*a), V(*b), ra, rb, sx, k))
    def pair(s, bone, a, b, ra, rb, sx=1., k=None):
        for t, m in (('L', 1), ('R', -1)): s.p(bone.replace('#', t), (a[0] * m, a[1], a[2]), (b[0] * m, b[1], b[2]), ra, rb, sx, k)
    def bpair(s, n, h, parent):
        for t, m in (('L', 1), ('R', -1)): s.bone(n.replace('#', t), (h[0] * m, h[1], h[2]), parent.replace('#', t))
    # 追加メッシュ（耳・目・牙・翼など） verts, faces, bone(or list), rgba
    def add(s, v, f, bone, col): s.extra.append((np.array(v, float), f, bone, col))
    def hug(s, n, off, lim):
        """直前に足した n 個の追加メッシュを、体の表面から off(頂点ごと可)の高さへ寄せる。動かすのは lim まで"""
        for i in range(n): s.snap[len(s.extra) - n + i] = (off[i] if isinstance(off, (list, tuple)) else off, lim)
    def ball(s, bone, c, r, col, seg=8, sc=(1, 1, 1)):
        v, f = [], []; n = seg // 2 + 1
        if bone == 'head' and col[3] == 0 and r < .025: s.eyes.append((V(*c), r))
        for i in range(n + 1):
            th = math.pi * i / n
            for j in range(seg): ph = 2 * math.pi * j / seg; v.append((c[0] + r * sc[0] * math.sin(th) * math.cos(ph), c[1] + r * sc[1] * math.cos(th), c[2] + r * sc[2] * math.sin(th) * math.sin(ph)))
        for i in range(n):
            for j in range(seg): a, b = i * seg + j, i * seg + (j + 1) % seg; f += [(a, b, b + seg), (a, b + seg, a + seg)]
        s.add(v, f, bone, col)
    def leaf(s, bone, base, tip, w, nrm, col, col2=None, cup=.25, seg=5):
        """耳・羽根: 反った葉形（表裏2枚）"""
        base, tip, nrm = V(*base), V(*tip), V(*nrm); ax = tip - base; side = np.cross(ax / np.linalg.norm(ax), nrm / np.linalg.norm(nrm)); side /= np.linalg.norm(side); up = np.cross(side, ax); up /= np.linalg.norm(up)
        for sgn in (1, -1):
            v, f, c = [], [], []
            for i in range(seg + 1):
                t = i / seg; ww = w * (1 - t) ** .6 * (.55 + 1.3 * t) if t < 1 else 0
                for j in (-1, 0, 1): v.append(base + ax * t + side * ww * j + up * (cup * w * (abs(j) - .5) * (1 - t) - sgn * .012 * w)); c.append(col if sgn > 0 or col2 is None else col2)
            for i in range(seg):
                for j in range(2):
                    a = i * 3 + j; q = [(a, a + 1, a + 4), (a, a + 4, a + 3)]; f += q if sgn > 0 else [x[::-1] for x in q]
            s.add(v, f, bone, c)
    def strand(s, bones, pts, w, col, tw=0., n=5):
        """先細りの毛束(三角断面)。bones=骨名 か (骨a, 骨b, tでの切り替え位置)"""
        pts = np.array(pts, float); t = np.linspace(0, 1, n + 1); q = 1 - t; C = (q ** 3)[:, None] * pts[0] + (3 * q * q * t)[:, None] * pts[1] + (3 * q * t * t)[:, None] * pts[2] + (t ** 3)[:, None] * pts[3]; v, f, c = [], [], []
        for i in range(n + 1):
            d = C[min(n, i + 1)] - C[max(0, i - 1)]; d /= np.linalg.norm(d) + 1e-9; a = np.cross(d, V(math.sin(tw), .2, math.cos(tw))); a /= np.linalg.norm(a) + 1e-9; b = np.cross(d, a); r = w * (.65 + .5 * math.sin(math.pi * t[i] * .8)) * (1 - .92 * t[i] ** 3)
            for k in range(3): v.append(C[i] + a * r * math.cos(k * 2.0944) * 1.0 + b * r * math.sin(k * 2.0944) * .5); c.append(col * V(*[.75 + .5 * t[i]] * 3, 1))
        for i in range(n):
            for k in range(3): a, b = i * 3 + k, i * 3 + (k + 1) % 3; f += [(a, b, b + 3), (a, b + 3, a + 3)]
        v = np.array(v); m = v[[x[1] for x in f]] - v[[x[0] for x in f]]; o = np.cross(m, v[[x[2] for x in f]] - v[[x[0] for x in f]]); cen = v[[list(x) for x in f]].mean(1); ax = np.repeat((C[:-1] + C[1:]) / 2, 6, 0)
        if (o * (cen - ax)).sum() < 0: f = [x[::-1] for x in f]
        s.add(v, f, bones if isinstance(bones, str) else (bones[0], bones[1], [min(1, max(0, (x - bones[2]) / .25 + .5)) for x in np.repeat(t, 3)]), c)
    def toes4(s, bone, x, y, z, r, L, claw=None, spread=.9):
        """足先: 指4本と肉のふくらみ、爪"""
        for i, a in enumerate((-1.5, -.5, .5, 1.5)):
            dx = a * r * spread; dz = L * (1 - .10 * a * a)
            s.pair(bone, (x + dx * .7, y * 1.05, z + dz * .35), (x + dx, y * .80, z + dz), r * .92, r * .80, 1, r * .35)
            if claw is not None:
                for t, m in (('L', 1), ('R', -1)): cyl(s, bone.replace('#', t), ((x + dx) * m, y * .72, z + dz + r * .55), ((x + dx) * m, y * .30, z + dz + r * 1.35), r * .26, r * .05, claw, 5)
    def wing(s, side, bones, pts_l, chord_l, y, col_fn, n=9):
        """翼: 前縁点列と翼弦長から羽先の分かれた平面を張る。bones=[内,外]"""
        m = 1 if side == 'L' else -1; v, f, c, bw = [], [], [], []; L = len(pts_l)
        for i in range(L):
            t = i / (L - 1)
            for k in range(4):
                u = k / 3; z = pts_l[i][1] - chord_l[i] * u; v.append((m * pts_l[i][0], y + pts_l[i][2] - .06 * u * u * chord_l[i] + .02 * math.sin(u * math.pi), z)); c.append(col_fn(t, u)); bw.append(min(1, max(0, (t - .38) / .12)))
        for i in range(L - 1):
            for k in range(3):
                a = i * 4 + k; q = [(a, a + 4, a + 5), (a, a + 5, a + 1)]; f += q if m < 0 else [x[::-1] for x in q]
        # 風切羽
        L0 = L * 4
        for i in range(n):
            t0, t1 = i / n, (i + .92) / n
            def lead(t):
                x = t * (L - 1); j = min(L - 2, int(x)); g = x - j
                return [pts_l[j][q] + (pts_l[j + 1][q] - pts_l[j][q]) * g for q in range(3)], chord_l[j] + (chord_l[j + 1] - chord_l[j]) * g
            (p0, c0), (p1, c1) = lead(t0), lead(t1); fan = max(0, (t0 - .5) * 2); ext = (.35 + .25 * fan) * max(c0, .1)
            b0 = len(v); 
            for p, ch, dx in ((p0, c0, 0), (p1, c1, 0)): v.append((m * p[0], y + p[2] - .06 * ch, p[1] - ch * .95)); c.append(col_fn(t0, 1)); bw.append(min(1, max(0, (t0 - .38) / .12)))
            for p, ch, w in ((p1, c1, .9), (p0, c0, .25)): v.append((m * (p[0] + fan * ext * .9), y + p[2] - .07 * ch, p[1] - ch - ext * (1 - .35 * fan) * w)); c.append(col_fn(t0, 1.3)); bw.append(min(1, max(0, (t0 - .38) / .12)))
            q = [(b0, b0 + 1, b0 + 2), (b0, b0 + 2, b0 + 3)]; f += q if m < 0 else [x[::-1] for x in q]
        s.extra.append((np.array(v), f, (bones[0], bones[1], bw), c))

    def build(s):
        allp = np.array([q for p in s.prims for q in (p[1] - max(p[3], p[4]) * 1.3, p[1] + max(p[3], p[4]) * 1.3, p[2] - max(p[3], p[4]) * 1.3, p[2] + max(p[3], p[4]) * 1.3)])
        lo, hi = allp.min(0) - s.vox * 2, allp.max(0) + s.vox * 2; n = np.ceil((hi - lo) / s.vox).astype(int) + 1
        g = np.stack(np.meshgrid(*[lo[i] + np.arange(n[i]) * s.vox for i in range(3)], indexing='ij'), -1)
        def field(P):
            d = None
            for (_, a, b, ra, rb, sx, k) in s.prims:
                e = rcone(P, a, b, ra, rb, sx); kk = k or min(ra, rb) * .9 + .004
                if d is None: d = e; continue
                h = np.clip(.5 + .5 * (d - e) / kk, 0, 1); d = d * (1 - h) + e * h - kk * h * (1 - h)
            return d
        v, f, _, _ = measure.marching_cubes(field(g), 0, spacing=(s.vox,) * 3); v += lo
        me = bpy.data.meshes.new(s.name); me.from_pydata([(p[0], -p[2], p[1]) for p in v], [], [tuple(int(x) for x in t) for t in f]); ob = bpy.data.objects.new(s.name, me); bpy.context.collection.objects.link(ob)
        bpy.context.view_layer.objects.active = ob; ob.select_set(True)
        m = ob.modifiers.new('sm', 'SMOOTH'); m.factor = .5; m.iterations = 3
        m = ob.modifiers.new('dec', 'DECIMATE'); m.ratio = min(1, s.tris / len(f)); m.use_symmetry = True; m.symmetry_axis = 'X'
        for q in ('sm', 'dec'): bpy.ops.object.modifier_apply(modifier=q)
        me = ob.data; vb = np.array([q.co for q in me.vertices]); P = np.stack([vb[:, 0], vb[:, 2], -vb[:, 1]], 1); F = [tuple(p.vertices) for p in me.polygons]
        # 減面と平滑でやせた所を場の表面へ戻す。法線も場の勾配から取り、三角形の角を見せない
        def grad(Q, e=None): e = e or s.vox * .7; g_ = np.stack([field(Q + d) - field(Q - d) for d in np.eye(3) * e], -1); return g_ / (np.linalg.norm(g_, axis=1)[:, None] + 1e-9)
        for _ in range(2): P = P - grad(P) * np.clip(field(P), -s.vox * 1.5, s.vox * 1.5)[:, None]
        a, b, c = (P[[t[i] for t in F]] for i in range(3)); cen = (a + b + c) / 3; nn = np.cross(b - a, c - a); nn /= np.linalg.norm(nn, axis=1)[:, None] + 1e-9
        if np.mean(field(cen + nn * s.vox) - field(cen)) < 0: F = [t[::-1] for t in F]
        # 重み: 各骨までの距離のソフト最大
        names = [q[0] for q in s.bones]; D = np.full((len(P), len(names)), 9.)
        for (bn, pa, pb, ra, rb, sx, k) in s.prims: i = names.index(bn); D[:, i] = np.minimum(D[:, i], rcone(P, pa, pb, ra, rb, sx))
        sc = np.ptp(P[:, 1]) * .028; W = np.exp(-(D - D.min(1, keepdims=True)) / sc)
        # 位相的に遠い骨の混入を切る
        W[W < .06] = 0; keep = np.argsort(-W, 1)[:, :4]; M = np.zeros_like(W); np.put_along_axis(M, keep, np.take_along_axis(W, keep, 1), 1); W = M / M.sum(1, keepdims=True)
        # 頂点法線で陰影AO: 下向き・股を暗く
        nv = grad(P)
        ao = np.ones(len(P))
        for r in (.03, .08, .16): h = r * np.ptp(P[:, 1]) * 1.2; ao -= .33 * np.clip(1 - np.maximum(field(P + nv * h), 0) / h, 0, 1) * .75
        C = np.array([s.color(p, nn_, names[int(np.argmax(w))]) for p, nn_, w in zip(P, nv, W)]); C[:, :3] *= (ao[:, None] * .75 + .25)
        for ec, er in s.eyes: d = np.linalg.norm(P - ec, axis=1) / er; e = np.clip((d - 1.1) / 1.3, 0, 1); C[:, 3] *= e; C[:, :3] *= (.45 + .55 * np.clip((d - .9) / .9, 0, 1))[:, None]     # 目のまわりは毛を寝かせ、縁を暗く
        for xi, (ev, ef, bn, col) in enumerate(s.extra):
            if xi in s.snap:
                off, lim = s.snap[xi]
                for _ in range(3): d = field(ev); to = np.maximum(off, d - lim); lim = np.maximum(0, lim - np.maximum(0, d - to)); ev = ev - grad(ev) * (d - to)[:, None]
            o = len(P); P = np.vstack([P, ev]); F += [tuple(int(x) + o for x in t) for t in ef]; w = np.zeros((len(ev), len(names)))
            if isinstance(bn, tuple): bw = np.array(bn[2]); w[:, names.index(bn[0])] = 1 - bw; w[:, names.index(bn[1])] = bw
            else: w[:, names.index(bn)] = 1
            W = np.vstack([W, w]); cc = np.array(col if isinstance(col, list) else [col] * len(ev), float); C = np.vstack([C, cc])
        # 後付けの部品(耳・目・毛束)は面から法線を作る
        nb = len(nv); Fa = np.array(F); fx = Fa[(Fa >= nb).all(1)]; n2 = np.zeros_like(P); cr = np.cross(P[fx[:, 1]] - P[fx[:, 0]], P[fx[:, 2]] - P[fx[:, 0]])
        for i in range(3): np.add.at(n2, fx[:, i], cr)
        n2 /= np.linalg.norm(n2, axis=1)[:, None] + 1e-9; n2[:nb] = nv; n2[np.linalg.norm(n2, axis=1) < .5] = (0, 1, 0)
        old = ob.data; bpy.data.objects.remove(ob); bpy.data.meshes.remove(old); me = bpy.data.meshes.new(s.name); me.from_pydata([(p[0], -p[2], p[1]) for p in P], [], F); assert len(me.polygons) == len(F)
        ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.clip(C, 0, 1).astype(np.float32).ravel()); me.color_attributes.active_color = ca; me.color_attributes.render_color_index = 0
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.normals_split_custom_set_from_vertices([(q[0], -q[2], q[1]) for q in n2])
        ob = bpy.data.objects.new(s.name, me); bpy.context.collection.objects.link(ob); me.materials.append(MAT)
        for i, nme in enumerate(names):
            vg = ob.vertex_groups.new(name=nme); idx = np.nonzero(W[:, i] > 0)[0]
            for j in idx: vg.add([int(j)], float(W[j, i]), 'REPLACE')
        # 骨格
        ad = bpy.data.armatures.new(s.name + '_rig'); ao_ = bpy.data.objects.new(s.name + '_rig', ad); bpy.context.collection.objects.link(ao_); bpy.context.view_layer.objects.active = ao_; bpy.ops.object.mode_set(mode='EDIT'); eb = {}
        for (n_, h, par) in s.bones:
            b = ad.edit_bones.new(n_); b.head = (h[0], -h[2], h[1]); b.tail = b.head + Vector((0, 0, .05)); eb[n_] = b
            if par: b.parent = eb[par]
        bpy.ops.object.mode_set(mode='OBJECT'); ob.parent = ao_; md = ob.modifiers.new('arm', 'ARMATURE'); md.object = ao_
        print(s.name, 'verts', len(P), 'tris', len(F), 'bones', len(names), flush=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
MAT = bpy.data.materials.new('fur'); MAT.use_nodes = True
vc = MAT.node_tree.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Color'; MAT.node_tree.links.new(vc.outputs['Color'], MAT.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
def rgb(h, a=1.): h = h.lstrip('#'); return V(*[(int(h[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)], a)
def mix(a, b, t): t = min(1, max(0, t)); return a * (1 - t) + b * t
def st(a, b, x): t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
def noise(p, f): return math.sin(p[0] * f * 1.7 + 1.3) * math.sin(p[1] * f * 2.1 + .7) * math.sin(p[2] * f * 1.3 + 2.1)
EYE = rgb('#0b0806', 0.); HORN = rgb('#1c1612', .02)

def cyl(s, bone, a, b, r0, r1, col, n=6):
    a, b = V(*a), V(*b); d = (b - a) / np.linalg.norm(b - a); u = np.cross(d, V(0, 0, 1) if abs(d[2]) < .9 else V(1, 0, 0)); u /= np.linalg.norm(u); w = np.cross(d, u); v, f = [], []
    for c, r in ((a, r0), (b, r1)):
        for i in range(n): q = 2 * math.pi * i / n; v.append(c + (u * math.cos(q) + w * math.sin(q)) * r)
    for i in range(n): j = (i + 1) % n; f += [(i, j, j + n), (i, j + n, i + n)]
    s.add(v, f, bone, col)
def quad(s, j):
    """四足骨格。j: hips, chest, neck, head, tail + F1..F3,H1..H3 の関節(左側)"""
    s.bone('hips', j['hips']); s.bone('chest', j['chest'], 'hips'); s.bone('neck', j['neck'], 'chest'); s.bone('head', j['head'], 'neck'); s.bone('tail', j['tail'], 'hips'); s.bone('tail2', j['tail2'], 'tail')
    for i in (1, 2, 3): s.bpair(f'F{i}#', j[f'F{i}'], 'chest' if i == 1 else f'F{i-1}#')
    for i in (1, 2, 3): s.bpair(f'H{i}#', j[f'H{i}'], 'hips' if i == 1 else f'H{i-1}#')

def boar():
    s = Animal('boar', .0082, 6400)
    quad(s, dict(hips=(0, .56, -.28), chest=(0, .58, .06), neck=(0, .58, .3), head=(0, .53, .5), tail=(0, .62, -.58), tail2=(0, .52, -.63), F1=(.13, .5, .22), F2=(.125, .29, .25), F3=(.12, .1, .22), H1=(.12, .52, -.36), H2=(.135, .31, -.3), H3=(.12, .18, -.44)))
    s.p('hips', (0, .555, -.42), (0, .56, -.12), .20, .235, .82, .08); s.p('chest', (0, .56, -.1), (0, .60, .24), .24, .262, .8, .1)
    s.p('chest', (0, .74, .24), (0, .70, -.2), .10, .08, .5, .08); s.p('neck', (0, .62, .3), (0, .555, .52), .225, .165, .82, .1)
    s.p('head', (0, .545, .5), (0, .455, .70), .155, .092, .82, .07); s.p('head', (0, .452, .70), (0, .405, .86), .086, .056, .9, .05); s.p('head', (0, .404, .846), (0, .402, .856), .050, .050, 1.12, .010); s.p('head', (0, .425, .868), (0, .385, .870), .030, .028, 1.55, .006); s.p('head', (0, .40, .58), (0, .37, .78), .07, .036, .8, .05)
    s.pair('head', (.07, .50, .62), (.055, .46, .72), .042, .03, 1, .04)
    s.pair('F1#', (.12, .52, .2), (.125, .29, .25), .115, .058, .85, .07); s.pair('F2#', (.125, .29, .25), (.12, .1, .22), .052, .032, 1, .03); s.pair('F3#', (.12, .1, .22), (.12, .035, .25), .034, .033, 1, .02)
    s.pair('H1#', (.105, .52, -.38), (.135, .31, -.3), .155, .078, .8, .08); s.pair('H2#', (.135, .31, -.3), (.12, .18, -.44), .066, .036, 1, .04); s.pair('H3#', (.12, .18, -.44), (.12, .035, -.42), .034, .032, 1, .02)
    s.p('tail', (0, .62, -.57), (0, .52, -.63), .022, .015); s.p('tail2', (0, .52, -.63), (0, .38, -.65), .015, .018)
    # 肩と腿の張り、頬、まぶた、割れたひづめ
    s.pair('chest', (.13, .60, .16), (.165, .46, .24), .095, .06, .7, .05); s.pair('hips', (.11, .62, -.36), (.165, .46, -.36), .11, .075, .7, .06); s.pair('head', (.085, .47, .52), (.06, .43, .64), .060, .040, .9, .035)
    s.pair('head', (.088, .552, .622), (.083, .545, .655), .021, .016, 1, .016); s.pair('head', (.028, .43, .74), (.03, .412, .84), .030, .028, 1, .02); s.p('head', (0, .487, .70), (0, .452, .845), .040, .034, 1, .025)
    for b_, z_ in (('F3#', .255), ('H3#', -.415)):
        for d_ in (-.017, .017): s.pair(b_, (.12 + d_, .055, z_), (.12 + d_ * 1.15, .016, z_ + .030), .021, .0165, .85, .004)
        s.pair(b_, (.12, .085, z_ - .035), (.12, .062, z_ - .048), .014, .010, 1, .006)
    g_ = np.random.default_rng(3)
    for i in range(46):     # 背のたてがみ(剛毛)
        t = i / 45; z = .50 - .80 * t; y = .685 + .115 * math.sin(min(1, t * 1.7) * math.pi / 2) - .045 * max(0, t - .55); bn = 'neck' if z > .28 else 'chest' if z > -.12 else 'hips'
        x = g_.normal(0, .016); h = .085 * (1 - .55 * t) * g_.uniform(.75, 1.2); s.strand(bn, [(x, y - .02, z), (x * 1.3, y + h * .5, z - .01), (x * 1.8, y + h * .85, z - h * .45), (x * 2.4, y + h * .9, z - h * 1.05)], .0075, rgb('#1d1612', .5) * V(*[g_.uniform(.8, 1.5)] * 3, 1), g_.uniform(0, 3), 4)
    for i in range(9): x = g_.normal(0, .008); s.strand('tail2', [(x, .40, -.65), (x * 2, .36, -.655), (x * 3, .31, -.66 + g_.normal(0, .01)), (x * 3.5, .265, -.655)], .006, rgb('#1d1612', .5), i, 4)
    dk, md, lt = rgb('#2a211b'), rgb('#5a4634'), rgb('#8b7355')
    def col(p, n, b):
        c = mix(md, dk, st(.6, .82, p[1])); c = mix(c, lt, st(.35, .1, abs(p[1] - .5)) * st(0, .3, p[2]) * .35); c = mix(c, dk, st(.24, .1, p[1])); c = mix(c, lt, st(.62, .72, p[2]) * st(.46, .4, p[1]) * .7)
        c = c * (1 + .18 * noise(p, 23)); c[3] = 1
        c[3] = .62 + .38 * st(.16, .34, p[1]) * st(.78, .6, p[2])
        if p[1] < .045: c = HORN.copy()
        if p[2] > .885: c = rgb('#4a3a36', .1)
        elif p[2] > .84: c = mix(c, rgb('#3a2d28', .3), .7)
        return c
    s.color = col
    s.ball('head', (0, .404, .896), .046, rgb("#6a4f47", .05), 16, (1.02, 1.10, .34))
    for m in (1, -1):
        s.leaf('head', (.085 * m, .635, .50), (.165 * m, .80, .44), .062, (.25 * m, .1, 1), rgb('#2c221b'), rgb('#6a5140')); s.ball('head', (.0935 * m, .532, .632), .0175, EYE)
        s.ball('head', (.019 * m, .409, .9095), .0118, rgb('#0c0807', .01), 8, (.85, 1.35, .5))
        tk = rgb('#e6dcc2', 0.); cyl(s, 'head', (.046 * m, .392, .775), (.078 * m, .425, .795), .0115, .0085, tk); cyl(s, 'head', (.078 * m, .425, .795), (.076 * m, .475, .79), .0085, .0012, tk)
    return s

def monkey():
    s = Animal('monkey', .0044, 6000)
    quad(s, dict(hips=(0, .37, -.17), chest=(0, .39, 0), neck=(0, .43, .15), head=(0, .47, .2), tail=(0, .38, -.27), tail2=(0, .36, -.3), F1=(.075, .4, .12), F2=(.085, .22, .1), F3=(.08, .05, .13), H1=(.07, .34, -.18), H2=(.095, .2, -.1), H3=(.085, .05, -.19)))
    s.p('hips', (0, .35, -.18), (0, .37, -.02), .098, .102, .9, .05); s.p('chest', (0, .37, 0), (0, .40, .12), .108, .105, .95, .05); s.p('neck', (0, .42, .13), (0, .46, .19), .085, .078, 1, .05)
    s.p('head', (0, .50, .20), (0, .495, .235), .082, .078, .96, .03); s.p('head', (0, .463, .255), (0, .455, .292), .044, .036, .95, .022); s.p('head', (0, .528, .262), (0, .528, .268), .036, .034, 1.5, .02)
    s.pair('F1#', (.075, .40, .11), (.085, .22, .1), .05, .032, 1, .035); s.pair('F2#', (.085, .22, .1), (.08, .05, .13), .031, .019, 1, .02); s.pair('F3#', (.08, .045, .13), (.08, .018, .185), .018, .014, 1.3, .012)
    s.pair('H1#', (.07, .33, -.18), (.095, .2, -.1), .068, .042, 1, .04); s.pair('H2#', (.095, .2, -.1), (.085, .05, -.19), .038, .021, 1, .02); s.pair('H3#', (.085, .045, -.19), (.085, .018, -.1), .02, .016, 1.3, .012)
    s.p('tail', (0, .38, -.265), (0, .36, -.32), .022, .02); s.p('tail2', (0, .36, -.32), (0, .35, -.35), .02, .014)
    # 眉の張り、頬毛、口もと、鼻、肩・腿、手足の指
    s.pair('head', (.022, .531, .272), (.040, .526, .262), .0135, .011, 1, .010); s.pair('head', (.052, .47, .225), (.058, .44, .19), .034, .024, 1, .02); s.pair('head', (.016, .456, .285), (.020, .450, .290), .021, .018, 1, .012); s.p('head', (0, .505, .285), (0, .480, .300), .0095, .0125, 1.1, .008); s.p('head', (0, .432, .268), (0, .430, .284), .019, .015, 1.2, .012)
    s.pair('chest', (.07, .41, .10), (.088, .33, .11), .044, .030, .9, .025); s.pair('hips', (.06, .36, -.17), (.09, .27, -.13), .062, .045, .9, .03)
    for b_, z_ in (('F3#', .185), ('H3#', -.10)):
        for i_ in range(4): d_ = (i_ - 1.5) * .0085; s.pair(b_, (.08 + d_ + .002, .016, z_ - .004), (.08 + d_ * 1.35 + .002, .0085, z_ + .036 - abs(i_ - 1.5) * .003), .0066, .0052, 1, .0025)
        s.pair(b_, (.068, .016, z_ - .025), (.055, .010, z_ + .002), .0068, .0052, 1, .003)
    fur, pale, face = rgb('#8a7a63'), rgb('#b9ad98'), rgb('#a9604f', .05)
    def col(p, n, b):
        c = mix(fur, pale, st(.1, -.7, n[1]) * .9); c = c * (1 + .15 * noise(p, 40)); c[3] = 1
        if b == 'head':
            fx = (p[0] / (.047 if p[1] > .47 else .040)) ** 2 + ((p[1] - .489) / .058) ** 2 + .10 * noise(p, 60)
            if p[2] > .25 and fx < 1.12: c = mix(face, rgb('#7d443b', .05), max(st(.006, .0, abs(p[1] - .447)) * st(.03, .02, abs(p[0])), st(.012, .004, math.hypot(abs(p[0]) - .0245, p[1] - .511))))
        if c[3] > .2: c[3] = .7 + .3 * st(.06, .2, p[1])
        if b[:2] in ('F3', 'H3') and p[1] < .035: c = rgb('#5a443c', .1)
        if b in ('hips', 'tail') and p[2] < -.255 and p[1] < .37 and abs(p[0]) < .05: c = rgb('#b06a5e', .05)
        return c
    s.color = col
    for m in (1, -1):   # 口の線と鼻の穴
        s.strand('head', [(0, .4465, .335), (m * .013, .445, .33), (m * .026, .449, .305), (m * .036, .458, .28)], .0026, rgb('#2c1411', .02), 0, 6); s.hug(1, .0006, .06)
        s.ball('head', (.0062 * m, .487, .312), .0030, rgb('#3a1a16', .02), 6); s.hug(1, .0005, .02)
    for m in (1, -1): s.ball('head', (.0245 * m, .511, .3), .0098, rgb('#7a4a18', 0.)); s.ball('head', (.0245 * m, .511, .3062), .0058, EYE, 8); s.leaf('head', (.072 * m, .485, .215), (.1 * m, .53, .2), .022, (.5 * m, 0, 1), rgb('#a5685a', .1))
    return s

def cat():
    s = Animal('cat', .0033, 5600)
    quad(s, dict(hips=(0, .235, -.13), chest=(0, .235, .03), neck=(0, .25, .13), head=(0, .3, .175), tail=(0, .25, -.2), tail2=(0, .28, -.33), F1=(.038, .22, .1), F2=(.04, .125, .085), F3=(.038, .035, .1), H1=(.04, .22, -.13), H2=(.048, .13, -.09), H3=(.042, .075, -.165)))
    s.p('hips', (0, .232, -.135), (0, .225, 0), .058, .06, .85, .03); s.p('chest', (0, .225, 0), (0, .232, .1), .062, .058, .82, .03); s.p('neck', (0, .245, .115), (0, .29, .165), .044, .038, .95, .025)
    s.p('head', (0, .312, .175), (0, .308, .2), .047, .044, 1.06, .02); s.p('head', (0, .295, .222), (0, .293, .232), .021, .018, 1.25, .012); s.pair('head', (.022, .294, .21), (.02, .293, .218), .02, .018, 1, .014)
    s.pair('F1#', (.036, .22, .1), (.04, .125, .085), .034, .02, 1, .02); s.pair('F2#', (.04, .125, .085), (.038, .035, .1), .0175, .0125, 1, .01); s.pair('F3#', (.038, .025, .1), (.038, .016, .122), .0145, .0145, 1.05, .008)
    s.pair('H1#', (.036, .215, -.135), (.048, .13, -.09), .049, .027, .9, .025); s.pair('H2#', (.048, .13, -.09), (.042, .075, -.165), .023, .0135, 1, .012); s.pair('H3#', (.042, .075, -.165), (.042, .016, -.13), .013, .0145, 1, .008)
    s.p('tail', (0, .25, -.18), (0, .275, -.33), .017, .0145); s.p('tail2', (0, .275, -.33), (0, .35, -.44), .0145, .0115)
    s.pair('head', (.026, .300, .196), (.032, .288, .188), .024, .017, 1, .012); s.pair('head', (.0085, .2905, .234), (.0105, .289, .2385), .0112, .0098, 1, .005); s.p('head', (0, .305, .225), (0, .3015, .242), .0095, .0062, 1, .006); s.p('head', (0, .281, .222), (0, .280, .232), .0098, .0075, 1.1, .005); s.pair('head', (.0205, .3275, .2235), (.027, .3245, .2185), .0075, .006, 1, .007)
    s.pair('chest', (.036, .262, .085), (.047, .195, .10), .026, .021, .8, .016); s.pair('hips', (.034, .245, -.15), (.052, .175, -.115), .036, .028, .8, .018)
    s.toes4('F3#', .038, .0125, .108, .0066, .027); s.toes4('H3#', .042, .0125, -.150, .0066, .029)
    for m in (1, -1):
        for i_ in range(4): a_ = (i_ - 1.4) * .22; s.strand('head', [(.012 * m, .290 + i_ * .0022, .241), (.035 * m, .292 + a_ * .02, .249), (.062 * m, .291 + a_ * .05, .243), (.090 * m, .284 + a_ * .10, .226)], .00055, V(1.1, 1.1, 1.05, 0.), 0, 4)
    def col(p, n, b):   # 縞は明暗のみ（個体色は instanceColor）
        stripe = .5 + .5 * math.sin((p[2] * 1.0 + abs(p[0]) * .5) * 105 + math.sin(p[1] * 40) * .8); g = 1 - .52 * st(.52, .85, stripe) * (1 if n[1] > -.5 else .1)
        if b in ('tail', 'tail2'): g = 1 - .5 * st(.45, .7, .5 + .5 * math.sin((p[2] * .8 - p[1]) * 90))
        if b[:1] in 'FH' and b != 'head' and b != 'hips': g = 1 - .4 * st(.5, .8, .5 + .5 * math.sin(p[1] * 130))
        if b == 'head': g = 1 - .45 * st(.55, .8, .5 + .5 * math.sin(p[0] * 260 + 1.57)) * st(.325, .345, p[1])
        w = max(st(-.45, -.8, n[1]), st(.222, .235, p[2]) * st(.312, .3, p[1]), st(.028, .02, p[1]))
        c = mix(V(g, g, g, 1), V(1.25, 1.25, 1.25, 1), w); c *= .75; c[3] = 1
        if p[2] > .245 and abs(p[0]) < .008 and .294 < p[1] < .308: c = rgb('#c98078', 0.)
        return c
    s.color = col
    for m in (1, -1):
        s.leaf('head', (.028 * m, .342, .178), (.041 * m, .392, .17), .021, (.15 * m, .1, 1), V(.55, .55, .55, 1), rgb('#d59a90', .3)); s.ball('head', (.02 * m, .3185, .2345), .0098, rgb('#b9b23a', 0.), 8, (1, 1, .7)); s.ball('head', (.0205 * m, .3185, .2405), .0055, EYE, 6, (.45, 1.25, .5))
    return s

def dog():
    s = Animal('dog', .0052, 5600)
    quad(s, dict(hips=(0, .37, -.17), chest=(0, .37, .05), neck=(0, .42, .17), head=(0, .52, .23), tail=(0, .43, -.25), tail2=(0, .52, -.27), F1=(.065, .35, .15), F2=(.07, .2, .13), F3=(.066, .05, .15), H1=(.065, .35, -.18), H2=(.078, .21, -.12), H3=(.07, .12, -.23)))
    s.p('hips', (0, .36, -.18), (0, .355, .02), .092, .1, .85, .05); s.p('chest', (0, .355, .02), (0, .365, .14), .112, .112, .82, .05); s.p('neck', (0, .41, .15), (0, .51, .22), .09, .078, .92, .05)
    s.p('head', (0, .545, .235), (0, .535, .275), .078, .068, 1.02, .03); s.p('head', (0, .513, .3), (0, .505, .365), .038, .024, .95, .03)
    s.pair('F1#', (.06, .35, .15), (.07, .2, .13), .056, .033, .9, .035); s.pair('F2#', (.07, .2, .13), (.066, .05, .15), .029, .021, 1, .015); s.pair('F3#', (.066, .035, .15), (.066, .022, .18), .023, .021, 1, .01)
    s.pair('H1#', (.06, .34, -.19), (.078, .21, -.12), .078, .042, .85, .04); s.pair('H2#', (.078, .21, -.12), (.07, .12, -.23), .034, .021, 1, .02); s.pair('H3#', (.07, .12, -.23), (.07, .023, -.19), .02, .022, 1, .01)
    s.p('tail', (0, .43, -.25), (0, .55, -.255), .034, .042, 1, .03); s.p('tail2', (0, .55, -.255), (.02, .565, -.17), .042, .036, 1, .03); s.p('tail2', (.02, .565, -.17), (.03, .5, -.15), .034, .02, 1, .03)
    s.pair('head', (.045, .525, .262), (.052, .500, .245), .036, .028, 1, .018); s.pair('head', (.014, .505, .335), (.013, .500, .372), .0205, .0165, 1, .009); s.p('head', (0, .487, .30), (0, .484, .358), .0205, .0135, 1.05, .010); s.pair('head', (.030, .572, .307), (.041, .567, .298), .0135, .011, 1, .011); s.p('head', (0, .532, .30), (0, .520, .372), .018, .013, 1, .012)
    s.pair('chest', (.058, .40, .13), (.084, .30, .15), .050, .034, .8, .03); s.pair('hips', (.052, .40, -.20), (.088, .28, -.16), .060, .042, .8, .03); s.p('chest', (0, .40, .195), (0, .32, .205), .060, .045, .9, .035)
    s.toes4('F3#', .066, .0195, .158, .0108, .042, rgb('#1a1512', 0.)); s.toes4('H3#', .07, .0195, -.215, .0108, .044, rgb('#1a1512', 0.))
    tan, cream = rgb('#b9783c'), rgb('#efe2c8')
    def col(p, n, b):
        w = max(st(-.1, -.6, n[1]), st(.3, .335, p[2]) * st(.53, .505, p[1]), st(.12, .04, p[1]) * .8, st(.2, .7, n[2]) * st(.46, .4, p[1]) * st(.12, .2, p[2]))
        if b == 'tail2': w = max(w, st(-.18, -.15, p[2]))
        if b == 'head': w = max(w, st(.045, .062, abs(p[0])) * st(.53, .5, p[1]))
        c = mix(tan, cream, w) * (1 + .1 * noise(p, 34)); c[3] = 1; return c
    s.color = col
    s.ball('head', (0, .512, .392), .0135, rgb('#0d0a09', 0.), 8, (1.15, .9, .8))
    for m in (1, -1): s.leaf('head', (.048 * m, .598, .232), (.066 * m, .685, .245), .036, (.2 * m, .15, 1), tan * .8 + V(0, 0, 0, .2), cream); s.ball('head', (.033 * m, .554, .325), .0108, EYE)
    return s

def horse():
    s = Animal('horse', .0125, 9000)
    quad(s, dict(hips=(0, 1.28, -.48), chest=(0, 1.26, .15), neck=(0, 1.38, .52), head=(0, 1.98, .98), tail=(0, 1.42, -.82), tail2=(0, 1.1, -.95), F1=(.2, 1.15, .45), F2=(.19, .82, .47), F3=(.17, .44, .47), H1=(.18, 1.2, -.56), H2=(.21, .88, -.44), H3=(.19, .58, -.74)))
    s.p('hips', (0, 1.26, -.56), (0, 1.22, -.1), .30, .305, .86, .12); s.p('chest', (0, 1.21, -.1), (0, 1.2, .38), .32, .29, .8, .12); s.p('chest', (0, 1.44, .28), (0, 1.38, -.05), .12, .12, .6, .12)
    s.p('neck', (0, 1.33, .45), (0, 1.66, .75), .24, .165, .62, .14); s.p('neck', (0, 1.66, .75), (0, 1.94, .96), .165, .115, .66, .08)
    s.p('head', (0, 1.92, 1.0), (0, 1.74, 1.24), .125, .082, .74, .06); s.p('head', (0, 1.74, 1.24), (0, 1.585, 1.42), .078, .062, .86, .04); s.p('head', (0, 1.80, 1.02), (0, 1.62, 1.33), .085, .046, .62, .05); s.p('head', (0, 1.575, 1.40), (0, 1.56, 1.432), .06, .052, .95, .02)
    s.pair('F1#', (.15, 1.2, .38), (.19, .82, .47), .165, .078, .75, .1); s.pair('F2#', (.19, .82, .47), (.17, .46, .47), .07, .048, 1, .04); s.pair('F3#', (.17, .47, .47), (.17, .2, .46), .049, .036, 1, .03); s.pair('F3#', (.17, .2, .46), (.17, .1, .51), .038, .046, 1, .02); s.pair('F3#', (.17, .1, .51), (.17, .035, .535), .05, .062, 1, .01)
    s.pair('H1#', (.13, 1.24, -.56), (.21, .88, -.44), .225, .115, .75, .12); s.pair('H2#', (.21, .88, -.44), (.19, .58, -.74), .098, .054, .9, .05); s.pair('H3#', (.19, .59, -.74), (.18, .2, -.69), .052, .037, 1, .03); s.pair('H3#', (.18, .2, -.69), (.18, .1, -.64), .039, .046, 1, .02); s.pair('H3#', (.18, .1, -.64), (.18, .035, -.615), .05, .062, 1, .01)
    s.pair('chest', (.12, 1.34, .30), (.185, 1.05, .46), .115, .095, .7, .06); s.pair('chest', (.11, 1.10, .52), (.07, 1.22, .56), .10, .09, 1, .05); s.pair('hips', (.11, 1.38, -.50), (.15, 1.18, -.72), .175, .16, .85, .07); s.pair('F2#', (.165, .95, .53), (.18, .72, .52), .058, .045, .9, .04)
    s.pair('F3#', (.174, .56, .474), (.174, .47, .474), .058, .046, 1, .03); s.pair('F3#', (.172, .45, .440), (.170, .22, .432), .021, .021, .9, .018); s.pair('H3#', (.19, .62, -.765), (.19, .53, -.735), .050, .046, .85, .03); s.pair('H3#', (.188, .60, -.785), (.182, .22, -.722), .021, .021, .9, .02)
    s.pair('head', (.050, 1.80, 1.05), (.044, 1.74, 1.12), .072, .060, .55, .03); s.pair('head', (.066, 1.905, 1.082), (.064, 1.880, 1.125), .031, .026, 1, .02); s.pair('head', (.047, 1.78, 1.24), (.030, 1.66, 1.38), .023, .017, 1, .03); s.pair('head', (.036, 1.602, 1.448), (.038, 1.598, 1.452), .024, .022, 1, .012); s.p('head', (0, 1.532, 1.395), (0, 1.528, 1.42), .032, .029, 1.1, .015)
    s.p('tail', (0, 1.42, -.80), (0, 1.20, -.95), .045, .035, 1, .04)
    g_ = np.random.default_rng(12); hair = lambda: rgb('#241b17', .55) * V(*[g_.uniform(.6, 1.5)] * 3, 1); crest = [V(0, 1.60, .335), V(0, 1.80, .52), V(0, 2.00, .735), V(0, 2.075, .90), V(0, 2.06, .985)]
    for i in range(64):
        t = i / 63 * 3.999; q_ = crest[int(t)] * (1 - t % 1) + crest[int(t) + 1] * (t % 1) + V(g_.normal(0, .010), -.02, g_.normal(0, .01)); m_ = 1 if g_.random() < .9 else -1; L_ = g_.uniform(.18, .31) * (.72 + .5 * math.sin(math.pi * t / 4)); s.strand('neck' if t < 3.5 else 'head', [q_, q_ + V(m_ * .06, .035, 0), q_ + V(m_ * .115, -L_ * .45, -.03), q_ + V(m_ * (.09 + g_.uniform(0, .035)), -L_, -.05 + g_.normal(0, .03))], .021, hair(), g_.normal(0, .4))
    for i in range(10): x = (i - 4.5) * .010; s.strand('head', [(x, 2.055, .99), (x * 1.6, 2.08, 1.07), (x * 1.8, 1.98, 1.14), (x * 1.4 + g_.normal(0, .012), 1.875 - g_.uniform(0, .05), 1.19)], .015, hair(), 1.57)
    for i in range(60):
        t = g_.uniform(0, .8); a_ = g_.uniform(0, 6.283); q_ = V(math.cos(a_) * .03, 1.42 - .22 * t, -.86 - .10 * t + math.sin(a_) * .03); r_ = g_.uniform(.03, .09); L_ = g_.uniform(.58, .86) - .25 * t; s.strand(('tail', 'tail2', .42), [q_, q_ + V(math.cos(a_) * r_ * .7, 0, -.06), q_ + V(math.cos(a_) * r_ * 1.2, -L_ * .5, -.09 + math.sin(a_) * r_ * .8), q_ + V(math.cos(a_) * r_ * .8, -L_, -.04 + math.sin(a_) * r_ * .6)], .021, hair(), a_, 6)
    def col(p, n, b):   # 明暗マスク。毛色は instanceColor
        g = 1 - .75 * st(.62, .4, p[1]) + .0; g *= 1 + .08 * noise(p, 9)
        if b in ('tail', 'tail2') and p[2] < -.82: g = .12
        if b == 'head': g *= 1 - .7 * st(1.32, 1.42, p[2])
        c = V(g * .40, g * .235, g * .15, .45)   # 茶の下地。instanceColor を掛けて個体差にする
        if p[1] < .085: c = rgb('#1a1512', 0.)
        elif p[1] < .3 and p[0] > 0 and p[2] < 0: c = V(.62, .57, .50, .45)
        return c
    s.color = col
    for m in (1, -1): s.leaf('head', (.055 * m, 2.02, .98), (.075 * m, 2.17, 1.0), .034, (.35 * m, 0, 1), V(.34, .20, .13, .45), V(.10, .07, .055, .4)); s.ball('head', (.076 * m, 1.885, 1.105), .021, EYE); s.ball('head', (.038 * m, 1.605, 1.462), .013, EYE, 6, (.7, 1.2, .6))
    return s

def bird(name, vox, tris, o):
    s = Animal(name, vox, tris); s.bone('body', o['body']); s.bone('neck', o['neck'], 'body'); s.bone('neck2', o['neck2'], 'neck'); s.bone('head', o['head'], 'neck2'); s.bone('tail', o['tail'], 'body'); s.bone('fold', o['body'], 'body')
    for t, m in (('L', 1), ('R', -1)): s.bone('W1' + t, (m * o['w'][0], o['w'][1], o['w'][2]), 'body'); s.bone('W2' + t, (m * o['w2'][0], o['w2'][1], o['w2'][2]), 'W1' + t); s.bone('L1' + t, (m * o['leg'][0], o['leg'][1], o['leg'][2]), 'body'); s.bone('L2' + t, (m * o['knee'][0], o['knee'][1], o['knee'][2]), 'L1' + t)
    return s
def beak(s, y, z, w, h, L, col, hook=0., n=8, m=6):
    """上下に分かれた丸いくちばし"""
    for up in (1, 0):
        v, f = [], []
        for i in range(m + 1):
            t = i / m; r = (1 - t ** 1.6) + .04; dy = -hook * t ** 3 * h
            for j in range(n): a = math.pi * j / (n - 1); v.append((math.cos(a) * w * r, y + dy + (math.sin(a) * h * r if up else -math.sin(a) * h * .55 * r - .0006), z + L * t * (1 if up else .93)))
        for i in range(m):
            for j in range(n - 1): a = i * n + j; q = [(a, a + n + 1, a + 1), (a, a + n, a + n + 1)]; f += q if up else [x[::-1] for x in q]
        s.add(v, f, 'head', col if up else col * V(.72, .72, .72, 1))
def plumage(s, x0, y0, z0, x1, y1, z1, rows, L, w, col):
    """たたんだ翼に重なる羽(前から後ろへ、下の列ほど長い)"""
    for m in (1, -1):
        for r in range(rows):
            u = r / max(1, rows - 1); k = 4 + r
            for i in range(k):
                t = i / k + .1; b = V((x0 + (x1 - x0) * t + .004 * (1 - u)) * m, y0 + (y1 - y0) * t + L * (.34 - .72 * u) * (1 - .35 * t), z0 + (z1 - z0) * t * .62); ln = L * (.55 + .85 * u) * (.8 + .5 * t); c = col * V(*[.80 + .32 * ((i + r) % 3) / 2] * 3, 1); s.leaf('fold', b, b + V(-m * .010 * t, -ln * (.22 + .10 * u), -ln), w * (.75 + .4 * u), (m, .25, 0), c, c * V(.6, .6, .6, 1), .30, 4); h = .0022 + (rows - 1 - r) * .0011 + (k - i) * .0003; s.hug(2, [h, h - .0007], L * .36)
def fan(s, y, z, n, L, w, spread, drop, col, bone='tail'):
    for i in range(n): a = (i - (n - 1) / 2) / n * spread; s.leaf(bone, (math.sin(a) * .01, y - abs(a) * .006, z), (math.sin(a) * L, y - drop - abs(a) * .012, z - math.cos(a) * L), w, (0, 1, .1), col * V(*[.85 + .3 * (i % 2)] * 3, 1), None, .15, 4)
def toes(s, y0, x, z, r, L, col):
    for t, m in (('L', 1), ('R', -1)):
        for a in (-.5, 0, .5, math.pi): s.ball('L2' + t, (x * m + math.sin(a) * L * .5, y0, z + math.cos(a) * L * .5), L * .5, col, 6, (.16 + abs(math.sin(a)) * .5, .14, .2 + abs(math.cos(a)) * .8))
def crow():
    s = bird('crow', .0036, 2400, dict(body=(0, .17, -.02), neck=(0, .2, .06), neck2=(0, .23, .085), head=(0, .255, .105), tail=(0, .165, -.13), w=(.035, .2, .05), w2=(.2, .205, .06), leg=(.028, .12, 0), knee=(.03, .07, -.012)))
    s.p('body', (0, .165, -.09), (0, .185, .04), .042, .06, .9, .03); s.p('neck', (0, .2, .05), (0, .235, .09), .05, .042, .9, .03); s.p('head', (0, .255, .1), (0, .258, .125), .036, .032, .9, .02); s.p('tail', (0, .165, -.09), (0, .150, -.20), .022, .009, 2.0, .025)
    s.pair('fold', (.042, .19, .035), (.034, .165, -.13), .032, .016, .45, .008); s.pair('L1#', (.028, .13, 0), (.03, .075, -.01), .025, .012, 1, .015)
    bk = rgb('#0d0d12', .5); s.color = lambda p, n, b: mix(bk, rgb('#23263a', .5), st(.2, .9, n[1]) * .6)
    beak(s, .254, .146, .0115, .0165, .064, rgb('#101012', .05), .55); fan(s, .160, -.115, 9, .165, .0165, .62, .024, bk); plumage(s, .056, .195, .05, .036, .160, -.15, 4, .085, .0135, bk * V(1.25, 1.25, 1.35, 1))
    for m, t in ((1, 'L'), (-1, 'R')): s.ball('head', (.03 * m, .266, .128), .0058, rgb('#201810', 0.), 6); cyl(s, 'L2' + t, (.03 * m, .078, -.01), (.03 * m, .008, .0), .0055, .0045, rgb('#17171a', 0.)); s.wing(t, ['W1' + t, 'W2' + t], [(.03, .07, 0), (.12, .1, .01), (.22, .1, .008), (.33, .06, 0), (.43, 0, -.005)], [.13, .14, .13, .1, .05], .2, lambda a, u: bk * (1 - .2 * u) + V(0, 0, 0, .1))
    toes(s, .006, .03, .005, .004, .035, rgb('#17171a', 0.)); return s
def egret():
    s = bird('egret', .0050, 2600, dict(body=(0, .5, -.02), neck=(0, .55, .1), neck2=(0, .7, .16), head=(0, .86, .13), tail=(0, .48, -.17), w=(.045, .54, .06), w2=(.32, .55, .08), leg=(.035, .42, -.02), knee=(.035, .25, -.035)))
    s.p('body', (0, .475, -.13), (0, .535, .05), .05, .078, .8, .04); s.p('neck', (0, .55, .07), (0, .62, .155), .045, .027, .9, .03); s.p('neck', (0, .62, .155), (0, .7, .165), .026, .021, 1, .015); s.p('neck2', (0, .7, .165), (0, .79, .12), .021, .02, 1, .012); s.p('neck2', (0, .79, .12), (0, .86, .125), .02, .022, 1, .012); s.p('head', (0, .87, .135), (0, .868, .165), .026, .02, .85, .015); s.p('tail', (0, .48, -.13), (0, .455, -.24), .035, .014, 1.2, .02)
    s.pair('fold', (.05, .53, .045), (.036, .47, -.2), .045, .014, .42, .01); s.pair('L1#', (.035, .44, -.02), (.035, .33, -.03), .034, .012, 1, .015)
    wt = rgb('#f2f2ee', .4); s.color = lambda p, n, b: mix(wt, rgb('#c9ccd2', .4), st(-.2, -.9, n[1]) * .5)
    beak(s, .868, .176, .0082, .0085, .108, rgb('#e0a52c', .05), .25); fan(s, .475, -.15, 7, .115, .019, .45, .025, wt); plumage(s, .066, .53, .055, .040, .475, -.17, 4, .115, .019, wt * V(.96, .96, .96, 1))
    for i in range(14): x = (i - 6.5) * .006; s.strand('body', [(x, .565, -.10), (x * 1.6, .575, -.17), (x * 2.2, .53, -.25), (x * 2.8, .445, -.31 - .01 * (i % 3))], .0022, wt, 0, 5)
    for x in (-.004, .004): s.strand('head', [(x, .888, .14), (x, .897, .10), (x * 2, .875, .06), (x * 3, .82, .035)], .0018, wt, 0, 5)
    lg = rgb('#15150f', 0.)
    for m, t in ((1, 'L'), (-1, 'R')): s.ball('head', (.019 * m, .876, .165), .005, rgb('#e8d23a', 0.), 6); s.ball('head', (.0215 * m, .876, .1665), .003, EYE, 6); cyl(s, 'L1' + t, (.035 * m, .34, -.03), (.035 * m, .25, -.035), .0075, .007, lg); cyl(s, 'L2' + t, (.035 * m, .25, -.035), (.035 * m, .012, -.015), .007, .0055, lg); s.wing(t, ['W1' + t, 'W2' + t], [(.04, .09, 0), (.18, .13, .015), (.34, .13, .015), (.5, .07, .005), (.64, -.01, 0)], [.2, .21, .2, .16, .08], .54, lambda a, u: wt)
    toes(s, .006, .035, -.01, .004, .06, lg); return s
def chicken():
    s = bird('chicken', .0045, 3000, dict(body=(0, .22, -.02), neck=(0, .27, .07), neck2=(0, .32, .1), head=(0, .37, .115), tail=(0, .28, -.13), w=(.06, .25, .04), w2=(.14, .25, .04), leg=(.04, .15, 0), knee=(.042, .085, -.015)))
    s.p('body', (0, .215, -.09), (0, .225, .04), .078, .092, .85, .04); s.p('neck', (0, .26, .05), (0, .32, .1), .062, .038, .9, .03); s.p('neck2', (0, .32, .1), (0, .36, .112), .036, .03, .95, .02); s.p('head', (0, .378, .115), (0, .378, .13), .028, .024, .9, .015); s.p('tail', (0, .25, -.13), (0, .35, -.2), .05, .03, .4, .03); s.p('tail', (0, .33, -.17), (0, .38, -.24), .03, .012, .35, .03)
    s.pair('fold', (.068, .24, .035), (.06, .22, -.12), .05, .022, .5, .01); s.pair('L1#', (.04, .17, 0), (.042, .1, -.01), .04, .015, 1, .02)
    def col(p, n, b): c = V(1, 1, 1, .6) * (1 - .16 * st(.4, .8, .5 + .5 * math.sin(p[2] * 150 + p[1] * 90))); c[3] = .6; c[:3] *= .3 if b == 'tail' and p[1] > .33 else 1; return c
    s.color = col; red = rgb('#b81f18', 0.); yl = rgb('#d8a03a', 0.)
    beak(s, .377, .147, .0082, .0095, .030, yl, .5); plumage(s, .088, .245, .055, .066, .230, -.10, 4, .085, .0165, V(.93, .93, .93, .6))
    for i in range(11): a = (i - 5) * .10; s.strand('tail', [(a * .10, .285, -.145), (a * .16, .345, -.18), (a * .22, .395 - abs(a) * .05, -.215 - .01 * (i % 2)), (a * .30, .375 - abs(a) * .10, -.275)], .0125, V(.26, .27, .30, .5) * V(*[.8 + .3 * (i % 3)] * 3, 1), 0, 6)
    for i in range(4): s.ball('head', (0, .402 + .012 * math.sin((i + 1) * .8), .137 - i * .015), .0125, red, 6, (.32, 1.1, .7))
    for m, t in ((1, 'L'), (-1, 'R')): s.ball('head', (.008 * m, .352, .143), .009, red, 6, (.5, 1.5, .7)); s.ball('head', (.0235 * m, .385, .133), .0042, EYE, 6); cyl(s, 'L2' + t, (.042 * m, .1, -.012), (.042 * m, .008, .0), .0075, .006, yl); s.wing(t, ['W1' + t, 'W2' + t], [(.05, .05, 0), (.13, .07, .01), (.2, .04, .005), (.26, -.01, 0)], [.12, .12, .1, .05], .25, lambda a, u: V(.85, .85, .85, .5), 6)
    toes(s, .006, .042, .005, .004, .05, yl); return s

for fn in (boar, monkey, cat, dog, horse, crow, egret, chicken):
    if not ONLY or fn.__name__ in ONLY: fn().build()
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_animations=False, export_skins=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_texcoords=False, export_normals=True, export_def_bones=False)
