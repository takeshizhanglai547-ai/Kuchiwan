"""小物用の材質帯。CC0の写真材質を1枚(2048×3072, 横4m周期)に並べる。帯の名前は trim.py と同じなので kit の band 指定がそのまま使える → prop_base/normal/orm.png"""
import os, json, numpy as np
from PIL import Image
from common import *
PH = os.environ.get('BASOU_CC0', '/tmp/claude-0/s/591176821164/scratchpad/cc0/ph'); W, HT, PER, PAD = 2048, 3072, 4.0, 4; PX = W / PER
# 名前: 高さm
B_ = dict(concrete=.5, cblock=.6, granite=.38, beam=.25, whitewood=.25, straw=.25, rust=.25, galva=.25, paint=.25, tin=.4, wplank=.4, ashlar=.6, yakisugi=.3, tatami=.125, rubber=.1, tile=.125, plaster=.2, bamboo=.12, oldpaint=.2, clean=.1)
def grid():
    y = 0; o = {}
    for n, m in B_.items(): h = int(round(m * PX)); o[n] = dict(y=y + PAD, h=h, m=m, W=HT); y += h + 2 * PAD
    assert y <= HT, y; o['kawara'] = o['slate'] = o['tile']; o['shitami'] = o['yakisugi']; o['siding'] = o['plaster']; return o
LAY = grid()
def tex(n, k):
    import glob; f = glob.glob(f'{PH}/{n}/{n}_{k}_1k.*') or glob.glob(f'{PH}/{n}/*{k}*'); return np.asarray(Image.open(f[0]).convert('RGB')).astype('f4')
def band(n, h, rep=2, rot=False, y0=0):
    """写真材質から横に周期、縦は上下をなじませた帯を切る → 色, 法線, ORM"""
    out = []; S = W // rep
    for k in ('diff', 'nor_gl', 'arm'):
        try: a = tex(n, k)
        except IndexError: a = np.zeros((1024, 1024, 3), 'f4') + np.array([255, 200, 0] if k == 'arm' else [128, 128, 255], 'f4')
        if rot:
            a = np.rot90(a)
            if k == 'nor_gl': a = np.stack([255 - a[..., 1], a[..., 0], a[..., 2]], -1)
        a = np.asarray(Image.fromarray(a.astype('u1')).resize((S, S), Image.LANCZOS)).astype('f4'); a = np.tile(a, (3, rep, 1)); m = min(24, h // 6); b = a[y0:y0 + h].copy(); c = a[y0 + h:y0 + h + m]; t = np.linspace(1, 0, m)[:, None, None]; b[:m] = b[:m] * (1 - t) + c * t; out.append(b[:h])
    return out
def grade(c, mean, con=1.0, sat=1.0): g = c.mean(-1, keepdims=True); c = g + (c - g) * sat; m = c.mean((0, 1)); return (c - m) * con * (np.array(mean).mean() / max(m.mean(), 1)) + np.array(mean, 'f4')
def orm(h, r, m=0, ao=255): return np.zeros((h, W, 3), 'f4') + np.array([ao, r * 255, m * 255], 'f4')
def joints(h, cols, rows, jw):
    y, x = np.mgrid[0:h, 0:W].astype('f4'); fx = (x / W * cols) % 1; fy = (y / h * rows) % 1; pw, ph = W / cols, h / rows; dx = np.minimum(fx, 1 - fx) * pw; dy = np.minimum(fy, 1 - fy) * ph; return np.minimum(dx, dy), (x / W * cols).astype(int), (y / h * rows).astype(int)
def nor_from(H, k=1.0): dx = np.roll(H, -1, 1) - np.roll(H, 1, 1); dy = np.roll(H, -1, 0) - np.roll(H, 1, 0); n = np.stack([-dx * k, dy * k, np.ones_like(H)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); return n * 127.5 + 127.5
def nmix(a, b): return np.clip(a + b - 128, 0, 255)
def main():
    A = np.zeros((HT, W, 3), 'f4') + 120; N = np.zeros((HT, W, 3), 'f4') + [128, 128, 255]; R = np.zeros((HT, W, 3), 'f4') + [255, 200, 0]; r = np.random.default_rng(4)
    def put(n, c, nn, o):
        b = LAY[n]; y, h = b['y'], b['h']
        for D, s in ((A, c), (N, nn), (R, o)): D[y:y + h] = s[:h]; D[y - PAD:y] = D[y]; D[y + h:y + h + PAD] = D[y + h - 1]
    H = lambda n: LAY[n]['h']
    c, n, o = band('dirty_concrete', H('concrete')); m = band('grey_plaster', H('concrete'))[0]; c = grade(c, (152, 150, 143), .75, .7) * (.72 + .28 * m / m.mean()); put('concrete', c, n, o)
    # ブロック塀: 390×190の空洞ブロック3段
    h = H('cblock'); c, n, o = band('granular_concrete', h, 4); d, cx, cy = joints(h, 10, 3, 5); v = r.random((3, 10))[cy % 3, cx % 10]; c = grade(c, (146, 145, 140), 1.35, .4) * (.90 + .2 * v)[..., None]; j = smooth(2.2, 4.5, d); c = c * (.74 + .26 * j)[..., None]; m = band('worn_mossy_plasterwall', h)[0]; c = c * (.55 + .45 * np.clip(m / m.mean(), .4, 1.25)); hj = smooth(1, 6, d) * 5; put('cblock', c, nmix(n, nor_from(hj, .55)), orm(h, .93))
    h = H('granite'); c, n, o = band('granular_concrete', h, 4); m, mn, _ = band('worn_mossy_plasterwall', h); q = band('lichen_rock', h)[0].mean(-1); q = smooth(np.percentile(q, 82), np.percentile(q, 96), q); c = grade(c, (134, 133, 128), 1.7, .5) * (.60 + .40 * np.clip(m / m.mean(), .45, 1.3)); c = mix(c, np.array([168, 172, 156.]), q * .45); put('granite', c, nmix(n, (mn - 128) * .8 + 128), orm(h, .92))
    c, n, o = band('rough_wood', H('beam'), 2, True, 300); put('beam', grade(c, (96, 76, 60), .95, 1.2), n, orm(H('beam'), .86)); c, n, o = band('rough_wood', H('whitewood'), 2, True, 560); put('whitewood', grade(c, (170, 148, 120), .62, 1.3), n, orm(H('whitewood'), .84))
    c, n, o = band('thatch_roof_angled', H('straw'), 4, True); put('straw', grade(c, (172, 150, 108), 1.35, .62), n, orm(H('straw'), .95))
    c, n, o = band('rusty_metal_04', H('rust'), 2); g = grade(c, (112, 72, 50), .8, .9); put('rust', g, n, orm(H('rust'), .9, .1))
    h = H('galva'); c, n, o = band('white_plaster_02', h); q = band('rusty_metal_02', h)[0]; k = smooth(70, 150, q[..., 0] - q[..., 2]) * smooth(.62, .85, noise(h, W, 5, 2, 9)) * .7; c = grade(c, (158, 162, 164), 1.3, .2) * (.9 + .16 * noise(h, W, 160, 20, 3))[..., None]; c = mix(c, np.array([124, 88, 62.]), k * .75); o = orm(h, .46, .65); o[..., 1] += k * 90; o[..., 2] *= 1 - k; put('galva', c, n * .5 + np.array([128, 128, 255.]) * .5, o)
    # 塗装: 色は頂点色で掛ける。白地+薄い汚れ+縁から出た錆の点
    for nm, t0, t1 in (('paint', .74, .86), ('oldpaint', .48, .66)):
        h = H(nm); c = band('white_plaster_02', h)[0]; q = band('rusty_metal_02', h)[0]; k = smooth(85, 140, q[..., 0] - q[..., 2]) * smooth(t0, t1, noise(h, W, 9, 2, 12)); st = noise(h, W, 90, 2, 14); g = grade(c, (232, 231, 227), .8, .3) * (.90 + .13 * st)[..., None]; g = mix(g, np.array([118, 74, 48.]), k * .85); hh = -k * 2.5; o = orm(h, .40); o[..., 1] += k * 120 + (st - .5) * 40; put(nm, g, nor_from(hh, .5), o)
    c, n, o = band('worn_corrugated_iron', H('tin')); put('tin', grade(c, (146, 148, 147), 1.0, .8), n, orm(H('tin'), .55, .4)); c, n, o = band('hinoki_planks', H('wplank')); put('wplank', grade(c, (166, 138, 104), 1.0, .8), n, orm(H('wplank'), .8)); c, n, o = band('japanese_stone_wall', H('ashlar')); put('ashlar', grade(c, (128, 127, 121), 1.0, .6), n, o); c, n, o = band('wood_trunk_wall', H('yakisugi')); put('yakisugi', grade(c, (70, 58, 50), .9, .7), n, orm(H('yakisugi'), .9)); c, n, o = band('tatami_mat_borderless', H('tatami'), 4); put('tatami', grade(c, (168, 160, 98), .8, 1.0), n, orm(H('tatami'), .9))
    h = H('rubber'); c, n, o = band('granular_concrete', h, 8); put('rubber', grade(c, (44, 44, 45), .5, .1), n * .4 + np.array([128, 128, 255.]) * .6, orm(h, .82)); h = H('tile'); d, cx, cy = joints(h, 80, 2, 2); j = smooth(.6, 1.6, d); v = r.random((2, 80))[cy % 2, cx % 80]; put('tile', (np.array([226, 228, 224.]) * (.93 + .08 * v)[..., None]) * (.7 + .3 * j)[..., None], nor_from(j * 2, .4), orm(h, .22)); c, n, o = band('plastered_wall', H('plaster')); put('plaster', grade(c, (214, 208, 196), .9, .7), n, orm(H('plaster'), .92))
    h = H('bamboo'); im = np.asarray(Image.open(OUT + '/bark_base.png').convert('RGB')).astype('f4'); cw_ = im.shape[1] // 8; im = np.rot90(im[:, 5 * cw_ + 8:6 * cw_ - 8]); im = np.asarray(Image.fromarray(im.astype('u1').copy()).resize((W // 2, h), Image.LANCZOS)).astype('f4'); put('bamboo', grade(np.tile(im, (1, 2, 1)), (176, 156, 106), .8, .5), np.zeros((h, W, 3)) + [128, 128, 255], orm(h, .5))
    h = H('clean'); c = band('white_plaster_02', h)[0]; put('clean', grade(c, (236, 235, 232), .35, .2), np.zeros((h, W, 3)) + [128, 128, 255], orm(h, .5))
    for a, f in ((A, 'prop_base'), (N, 'prop_normal'), (R, 'prop_orm')): Image.fromarray(np.clip(a, 0, 255).astype('u1')).save(f'{OUT}/{f}.png')
    json.dump({k: {q: v[q] for q in v} for k, v in LAY.items()}, open(OUT + '/prop.json', 'w'))
# ---------------------------------------------------------------- 写真スキャンの小物と、彫って焼く石・網
SW, SH = 2048, 2560
SCELL = {n: ((i % 4) * 512, (i // 4) * 512, 512) for i, n in enumerate(['drum', 'tyre', 'lifebuoy', 'buoy', 'crate', 'bag', 'vase', 'carton', 'pcrate', 'jerry', 'tub', 'boots', 'jizo', 'lantern', 'tetrapod', 'net_pile'])}
SCELL.update({n: (i % 8 * 256, 2048 + i // 8 * 256, 256) for i, n in enumerate(['claypot', 'basket', 'bucket', 'wcan', 'stool', 'broom', 'spade', 'can', 'barrel', 'plant', 'ladder'])})
# 名前: (素材, 物体名, LOD0, LOD1, 色の扱い(平均, 対比, 彩度), 回転)
SCAN = dict(drum=('Barrel_01', '', 620, 70, None), tyre=('old_tyre', '', 620, 80, ((58, 57, 56), 1.2, .5)), lifebuoy=('lifebuoy', '', 760, 100, None), buoy=('ocean_buoy', '', 1500, 170, ((168, 92, 66), .85, .62)), crate=('wooden_crate_01', '', 800, 80, ((148, 116, 84), 1.05, .75)),
            bag=('trashbag', '', 760, 90, 'bag'), vase=('antique_ceramic_vase_01', '', 900, 90, None), carton=('cardboard_box_01', '', 900, 70, None), pcrate=('plastic_crate_02', '', 1100, 90, ((196, 188, 160), 1.1, .8)), jerry=('metal_jerrycan', '', 700, 70, None), tub=('industrial_pastic_container', '', 1100, 90, ((66, 104, 160), 1.0, .6)), boots=('rubber_boots', '', 900, 100, None),
            claypot=('planter_pot_clay', '', 320, 50, None), basket=('wicker_basket_01', '', 700, 70, None), bucket=('wooden_bucket_01', '', 700, 80, None), wcan=('watering_can_metal_01', '', 700, 80, None), stool=('wooden_stool_01', '', 600, 70, None), broom=('wooden_broom', '', 600, 60, None), spade=('rusted_spade_01', '', 420, 50, None), can=('can_rusted', '', 260, 40, None), barrel=('barrel_03', '', 620, 70, ((78, 104, 128), 1.0, .8)), plant=('potted_plant_04', '', 900, 120, None), ladder=('wooden_ladder_02', '', 700, 80, None))
def dump(ob, s, out):
    me = ob.data; me.calc_loop_triangles(); n = len(me.loops); li = np.zeros(n, 'i4'); me.loops.foreach_get('vertex_index', li); P = np.zeros(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3)[li]; N = np.zeros(n * 3, 'f4'); me.corner_normals.foreach_get('vector', N); N = N.reshape(-1, 3); U = np.zeros(n * 2, 'f4'); me.uv_layers[0].data.foreach_get('uv', U); T = np.zeros(len(me.loop_triangles) * 3, 'i4'); me.loop_triangles.foreach_get('loops', T); out.update({s + 'P': np.c_[P[:, 0], P[:, 2], -P[:, 1]], s + 'N': np.c_[N[:, 0], N[:, 2], -N[:, 1]], s + 'U': U.reshape(-1, 2), s + 'F': T.reshape(-1, 3)})
def scan(id):
    import bpy, bmesh, glob
    from mathutils import Matrix
    f, sub, t0, t1, tone = SCAN[id]; bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=glob.glob(f'{PH}/{f}/*_1k.gltf')[0]); bpy.context.view_layer.update(); ms = [o for o in bpy.data.objects if o.type == 'MESH' and sub in o.name]
    if id == 'boots': ms = ms[:2]
    if id == 'broom': k = {}; [k.setdefault(o.data.materials[0].name, []).append(o) for o in ms]; ms = max(k.values(), key=lambda l: sum(len(o.data.vertices) for o in l))
    mt = ms[0].data.materials[0]; im = {}
    for n in mt.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image:
            for k in ('diff', 'nor', 'arm'):
                if k in n.image.name.lower(): im[k] = bpy.path.abspath(n.image.filepath)
    if 'diff' in im: q = im['diff'].replace('_diff_', '_arm_'); im.update(arm=q) if os.path.exists(q) else None
    for o in ms: mw = o.matrix_world.copy(); o.parent = None; o.data = o.data.copy(); o.data.transform(mw); o.matrix_world = Matrix()
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in ms]; bpy.context.view_layer.objects.active = ms[0]; (bpy.ops.object.join() if len(ms) > 1 else None); o = ms[0]; bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=.0002); bm.to_mesh(o.data); bm.free()
    if o.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
    while len(o.data.uv_layers) > 1: o.data.uv_layers.remove(o.data.uv_layers[-1])
    P = np.array([tuple(v.co) for v in o.data.vertices]); lo, hi = P.min(0), P.max(0); o.data.transform(Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]))); o.data.calc_loop_triangles(); out = dict(size=np.array([hi[0] - lo[0], hi[2] - lo[2], hi[1] - lo[1]]))
    for s_, t in (('', t0), ('l', t1)):
        n = len(o.data.loop_triangles); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, t / n); d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d'); o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool)); o.data.set_sharp_from_angle(angle=np.radians(50)); dump(o, s_, out); o.data.calc_loop_triangles()
    np.savez(OUT + f'/sc_{id}.npz', **out); rd = lambda k, d: np.asarray(Image.open(im[k]).convert('RGB').resize((1024, 1024), Image.LANCZOS)).astype('f4') if k in im else np.zeros((1024, 1024, 3), 'f4') + d
    a, n, m = rd('diff', [128, 128, 128]), rd('nor', [128, 128, 255]), rd('arm', [255, 200, 0]); 
    if tone == 'bag': l = a.mean(-1, keepdims=True); a = np.clip(178 + (l - 18) * 1.6, 120, 236) * np.array([.96, .99, 1.0]) + (a - l) * 1.3
    elif tone: a = grade(a, *tone)
    if tone == 'bag': n = np.array([128, 128, 255.]) * .5 + n * .5
    if id == 'lifebuoy':     # 英字を消す: 赤い面の白い細字を周りの色で埋める
        from scipy import ndimage as nd
        w = (a.min(-1) > 95); big = nd.binary_dilation(nd.binary_erosion(w, iterations=14), iterations=26); tx = nd.binary_dilation(w & ~big, iterations=5); i = nd.distance_transform_edt(tx, return_distances=False, return_indices=True); a = a[i[0], i[1]]
    if id == 'carton': from scipy import ndimage as nd; l = a.mean(-1); w = l < nd.uniform_filter(l, 61) - 16; big = nd.binary_dilation(nd.binary_erosion(w, iterations=7), iterations=16); tx = nd.binary_dilation(w & ~big, iterations=4); i = nd.distance_transform_edt(tx, return_distances=False, return_indices=True); a = a[i[0], i[1]]
    a = a * (.45 + .55 * m[..., :1] / 255); Image.fromarray(np.clip(a, 0, 255).astype('u1')).save(OUT + f'/sc_{id}_c.png'); Image.fromarray(np.clip(n, 0, 255).astype('u1')).save(OUT + f'/sc_{id}_n.png'); Image.fromarray(np.clip(m, 0, 255).astype('u1')).save(OUT + f'/sc_{id}_m.png'); print(id, len(out['F']), len(out['lF']), out['size'], im.keys(), flush=True)
def net_tex():
    """漁網の布目: 撚り糸の菱目。色と影"""
    y, x = np.mgrid[0:1024, 0:1024] / 1024.; k = 40; a = np.abs(((x + y) * k) % 1 - .5); b = np.abs(((x - y) * k) % 1 - .5); l = np.minimum(a, b); t = smooth(.24, .10, l); n = noise(1024, 1024, 6, 6, 4); c = mix(np.zeros((1024, 1024, 3)) + [16, 24, 22], mix(np.zeros((1024, 1024, 3)) + [40, 92, 84], np.array([92, 128, 110.]), n), t); Image.fromarray(np.clip(c, 0, 255).astype('u1')).save(OUT + '/net_tile.png'); return OUT + '/net_tile.png'
def solids(id):
    """彫る形の部品 [(種類, 位置, 半径/寸法, 回転)]。Y上"""
    L = []; e = lambda x, y, z, a, b, c, rx=0, rz=0: L.append(('e', (x, y, z), (a, b, c), (rx, 0, rz))); bx = lambda x, y, z, a, b, c, ry=0: L.append(('b', (x, y, z), (a, b, c), (0, ry, 0)))
    if id == 'jizo':
        bx(0, .07, 0, .50, .14, .42); bx(0, .16, 0, .40, .05, .33)
        for i in range(14): q = i * 2 * np.pi / 14; e(.165 * np.sin(q), .205, .145 * np.cos(q), .045, .05, .04)
        e(0, .22, 0, .15, .05, .13); L.append(('c', (0, .20, 0), (.150, .118, .42), (0, 0, 0))); e(0, .60, -.005, .142, .115, .105); e(0, .68, 0, .10, .06, .08); e(0, .46, .02, .125, .16, .10)
        for s in (1, -1): e(s * .115, .60, .035, .045, .10, .05, -.35, s * .15); e(s * .070, .545, .095, .045, .055, .045, -.5); e(s * .085, .43, .085, .038, .125, .032, .06, s * .06); e(s * .098, .825, -.008, .014, .045, .022); e(s * .036, .845, .087, .024, .007, .014); e(s * .045, .795, .066, .032, .03, .030); e(s * .036, .863, .086, .026, .006, .013)
        e(0, .585, .125, .020, .055, .020, -.12); e(0, .575, .120, .030, .030, .022); L.append(('c', (0, .68, 0), (.062, .055, .10), (0, 0, 0))); e(0, .835, 0, .100, .118, .100); e(0, .822, .098, .013, .022, .013); e(0, .786, .088, .020, .006, .012); e(0, .762, .074, .026, .016, .02)
        for s in (1, -1):
            for i in range(7): t = i / 6; e(s * (.085 - .085 * t), .70 - .13 * t, .055 + .055 * t, .014, .022, .014)
    if id == 'lantern':
        H = lambda r0, r1, y0, y1: L.append(('h', (0, y0, 0), (r0, r1, y1 - y0), (0, 0, 0)))
        H(.36, .36, -.05, .11); H(.34, .25, .11, .19); L.append(('c', (0, .18, 0), (.135, .120, .24), (0,) * 3)); L.append(('c', (0, .42, 0), (.120, .132, .16), (0,) * 3)); L.append(('t', (0, .60, 0), (.128, .030, 0), (0,) * 3)); L.append(('t', (0, .64, 0), (.122, .022, 0), (0,) * 3)); L.append(('c', (0, .56, 0), (.128, .118, .20), (0,) * 3)); L.append(('c', (0, .74, 0), (.118, .135, .22), (0,) * 3)); H(.15, .27, .94, 1.04); H(.28, .28, 1.04, 1.15); H(.20, .20, 1.14, 1.19); H(.20, .20, 1.40, 1.45)
        for i in range(6): q = i * np.pi / 3; bx(.165 * np.sin(q), 1.29, .165 * np.cos(q), .055, .24, .055, q)
        for i in range(3): q = np.pi / 6 + np.pi / 3 + i * 2 * np.pi / 3; bx(.142 * np.sin(q), 1.29, .142 * np.cos(q), .15, .24, .035, q)
        H(.30, .40, 1.42, 1.47); H(.40, .405, 1.47, 1.51); H(.40, .24, 1.505, 1.59); H(.24, .10, 1.585, 1.68)
        for i in range(6): q = i * np.pi / 3; [e((.40 - .055 * k * k) * np.sin(q), 1.505 + .036 * k, (.40 - .055 * k * k) * np.cos(q), .042 - .008 * k, .03, .042 - .008 * k) for k in range(3)]
        H(.11, .12, 1.66, 1.70); e(0, 1.745, 0, .095, .05, .095); L.append(('c', (0, 1.77, 0), (.07, .05, .04), (0,) * 3)); e(0, 1.85, 0, .072, .07, .072); L.append(('k', (0, 1.88, 0), (.045, .004, .08), (0,) * 3))
    if id == 'tetrapod':
        for i in range(4):
            d = np.array([0, 1, 0.]) if i == 3 else np.array([np.sin(i * 2.0944) * .9428, -.3333, np.cos(i * 2.0944) * .9428]); L.append(('d', tuple(np.array([0, .80, 0.])), (.43, .30, 1.34), tuple(d)))
        e(0, .80, 0, .52, .52, .52)
    if id == 'net_pile':
        r = np.random.default_rng(6)
        for i in range(34): q = r.uniform(0, 6.283); k = np.sqrt(r.random()); h = .46 * (1 - k ** 1.6) + .10; e(.88 * k * np.cos(q), h * .5, .70 * k * np.sin(q), r.uniform(.22, .40), h * r.uniform(.55, .9), r.uniform(.18, .34), r.normal(0, .2), r.normal(0, .25))
    return L
SC = dict(jizo=dict(vox=.0050, tris=(2600, 220), tex='granular_concrete', scale=1.6, tone=.92, moss=.30, chip=.0022), lantern=dict(vox=.0085, tris=(2400, 200), tex='granular_concrete', scale=1.2, tone=.88, moss=.42, chip=.0045), tetrapod=dict(vox=.020, tris=(900, 110), tex='dirty_concrete', scale=.55, tone=1.0, moss=.05, chip=.008), net_pile=dict(vox=.014, tris=(1500, 140), tex='net', scale=1.0, tone=1.0, moss=0, chip=.030))
def sculpt(id):
    import bpy, bmesh, rocks
    from mathutils import Vector, Matrix, Euler
    sp = SC[id]; bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; bm = bmesh.new(); Z = Matrix.Rotation(np.pi / 2, 4, 'X')     # Y上→Z上
    for k, p, d, r in solids(id):
        M = Matrix.Translation(p)
        if k == 'd': a = Vector(r); q = Vector((0, 0, 1)).rotation_difference(a).to_matrix().to_4x4(); bmesh.ops.create_cone(bm, segments=40, radius1=d[0], radius2=d[1], depth=d[2], cap_ends=True, matrix=Z @ M @ q @ Matrix.Translation((0, 0, d[2] / 2))); continue
        M = M @ Euler(r, 'XYZ').to_matrix().to_4x4()
        if k == 'e': bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=18, radius=1, matrix=Z @ M @ Matrix.Diagonal((*d, 1)))
        elif k == 'b': bmesh.ops.create_cube(bm, size=1, matrix=Z @ M @ Matrix.Diagonal((*d, 1)))
        elif k in 'chk': bmesh.ops.create_cone(bm, segments=6 if k == 'h' else 40, radius1=d[0], radius2=d[1], depth=d[2], cap_ends=True, matrix=Z @ M @ Matrix.Rotation(-np.pi / 2, 4, 'X') @ Matrix.Translation((0, 0, d[2] / 2)) @ Matrix.Rotation(np.pi / 2 if k == 'h' else 0, 4, 'Z'))
        elif k == 't':
            n = 28
            for i in range(n): q = i * 2 * np.pi / n; bmesh.ops.create_uvsphere(bm, u_segments=8, v_segments=6, radius=d[1], matrix=Z @ M @ Matrix.Translation((d[0] * np.sin(q), 0, d[0] * np.cos(q))))
    me = bpy.data.meshes.new('h'); bm.to_mesh(me); bm.free(); hi = bpy.data.objects.new('h', me); sc.collection.objects.link(hi); bpy.context.view_layer.objects.active = hi; hi.select_set(True)
    def ap(t, **k): m = hi.modifiers.new('m', t); [setattr(m, a, b) for a, b in k.items()]; bpy.ops.object.modifier_apply(modifier='m')
    ap('REMESH', mode='VOXEL', voxel_size=sp['vox']); ap('SMOOTH', factor=.5, iterations=dict(jizo=3, tetrapod=10, net_pile=5).get(id, 2)); P = np.zeros(len(hi.data.vertices) * 3, 'f4'); hi.data.vertices.foreach_get('co', P); P = P.reshape(-1, 3); N = np.zeros_like(P).ravel(); hi.data.vertex_normals.foreach_get('vector', N); N = N.reshape(-1, 3); r = np.random.default_rng(5); h = np.zeros(len(P)); f0 = 4 / max(np.ptp(P, 0))
    for o in range(5):
        for _ in range(5): w = r.normal(0, 1, 3); w /= np.linalg.norm(w); h += np.sin(P @ w * f0 * 2 ** o * 2.2 + r.uniform(0, 6.28) + 1.3 * np.sin(P @ r.normal(0, 1, 3) * f0 * 2 ** o)) / 1.75 ** o / 5
    if id == 'jizo': q = np.arctan2(P[:, 0], -P[:, 1]); y = P[:, 2]; h = h + 2.6 * np.sin(q * 11 + 2 * np.sin(q * 2)) * np.exp(-((y - .36) / .11) ** 2) * (np.abs(q) > .2)
    if id == 'net_pile': h = np.abs(h) * -1.6 + h * .4 + .5 * np.sin(P[:, 0] * 26 + 5 * np.sin(P[:, 1] * 5) + h * 2)
    P = P + N * (h * sp['chip'])[:, None]; hi.data.vertices.foreach_set('co', P.ravel().astype('f4')); hi.data.update(); lo = hi.copy(); lo.data = hi.data.copy(); sc.collection.objects.link(lo); bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo; b2 = bmesh.new(); b2.from_mesh(lo.data); bmesh.ops.bisect_plane(b2, geom=b2.verts[:] + b2.edges[:] + b2.faces[:], plane_co=(0, 0, 0 if id != 'net_pile' else .03), plane_no=(0, 0, 1), clear_inner=id != 'tetrapod'); b2.to_mesh(lo.data); b2.free()
    lo.data.calc_loop_triangles(); d = lo.modifiers.new('d', 'DECIMATE'); d.ratio = sp['tris'][0] / len(lo.data.loop_triangles); d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d'); me = lo.data; [me.uv_layers.remove(u) for u in list(me.uv_layers)]; me.uv_layers.new(name='U'); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); rocks.charts(me); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=.002); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=.008, rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
    # 石・網の材質: 3面投影。上を向いた所と窪みに苔
    m = bpy.data.materials.new('h'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); Q = nt.nodes.new; lk = nt.links.new; g = Q('ShaderNodeNewGeometry')
    def tri(path, s, val=1, sat=1): mp = Q('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (s,) * 3; lk(g.outputs['Position'], mp.inputs[0]); t = Q('ShaderNodeTexImage'); t.image = bpy.data.images.load(path, check_existing=True); t.projection = 'BOX'; t.projection_blend = .3; lk(mp.outputs[0], t.inputs[0]); hs = Q('ShaderNodeHueSaturation'); hs.inputs['Value'].default_value = val; hs.inputs['Saturation'].default_value = sat; lk(t.outputs[0], hs.inputs['Color']); return hs.outputs[0]
    base = tri(net_tex() if sp['tex'] == 'net' else f"{PH}/{sp['tex']}/{sp['tex']}_diff_1k.jpg", sp['scale'], sp['tone'], 1 if sp['tex'] == 'net' else .55)
    if sp['moss']:
        def mixn(a, b, lo_, hi_, amt, up, ns):
            sx = Q('ShaderNodeSeparateXYZ'); lk(g.outputs['Normal'], sx.inputs[0]); no = Q('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = ns; no.inputs['Detail'].default_value = 8; lk(g.outputs['Position'], no.inputs['Vector']); ad = Q('ShaderNodeMath'); ad.operation = 'MULTIPLY_ADD'; ad.inputs[1].default_value = up; lk(sx.outputs[2], ad.inputs[0]); lk(no.outputs[0], ad.inputs[2]); rp = Q('ShaderNodeMapRange'); rp.inputs[1].default_value = lo_; rp.inputs[2].default_value = hi_; rp.inputs[4].default_value = amt; lk(ad.outputs[0], rp.inputs[0]); mx = Q('ShaderNodeMix'); mx.data_type = 'RGBA'; lk(rp.outputs[0], mx.inputs[0]); lk(a, mx.inputs[6]); lk(b, mx.inputs[7]); return mx.outputs[2]
        base = mixn(base, tri(f'{PH}/lichen_rock/lichen_rock_diff_1k.jpg', 2.2, 1.1, .5), .50, .60, .75, .05, 7); base = mixn(base, tri(f'{PH}/mossy_rock/mossy_rock_diff_1k.jpg', 1.6, .8, .9), 1.0 - .5 * sp['moss'], 1.15 - .5 * sp['moss'], .8, .45, 5)
    em = Q('ShaderNodeEmission'); lk(base, em.inputs[0]); ou = Q('ShaderNodeOutputMaterial'); lk(em.outputs[0], ou.inputs[0]); hi.data.materials.clear(); hi.data.materials.append(m); hi.data.polygons.foreach_set('use_smooth', np.ones(len(hi.data.polygons), bool))
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; m2 = bpy.data.materials.new('bk'); m2.use_nodes = True; me.materials.clear(); me.materials.append(m2); tn = m2.node_tree.nodes.new('ShaderNodeTexImage'); m2.node_tree.nodes.active = tn; R = 1024; res = {}; ds = max(np.ptp(P, 0))
    for typ, spp in (('EMIT', 4), ('NORMAL', 4), ('AO', 24)):
        im = bpy.data.images.new(typ, R, R, float_buffer=typ != 'EMIT', alpha=True); im.colorspace_settings.name = 'sRGB' if typ == 'EMIT' else 'Non-Color'; tn.image = im; sc.cycles.samples = spp; bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo; bpy.ops.object.bake(type=typ, use_selected_to_active=True, cage_extrusion=ds * .012, max_ray_distance=ds * .04, margin=14, margin_type='EXTEND', normal_space='TANGENT'); q = np.zeros(R * R * 4, 'f4'); im.pixels.foreach_get(q); res[typ] = q.reshape(R, R, 4)[::-1]
    c = np.clip(res['EMIT'][..., :3], 0, 1) * (.32 + .68 * np.clip(res['AO'][..., :1], 0, 1)); hole = res['EMIT'][..., :3].sum(-1) < .01; c, n = (rocks.fill(z, hole) for z in (c, res['NORMAL'][..., :3])); Image.fromarray((np.clip(c, 0, 1) * 255).astype('u1')).save(OUT + f'/sc_{id}_c.png'); Image.fromarray((np.clip(n, 0, 1) * 255).astype('u1')).save(OUT + f'/sc_{id}_n.png'); Image.new('RGB', (1024, 1024), (255, 232, 0)).save(OUT + f'/sc_{id}_m.png')
    out = {}; lo_, hi_ = P.min(0), P.max(0); out['size'] = np.array([hi_[0] - lo_[0], hi_[2] - lo_[2], hi_[1] - lo_[1]]); dump(lo, '', out); d = lo.modifiers.new('d', 'DECIMATE'); d.ratio = sp['tris'][1] / len(me.polygons); d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d'); dump(lo, 'l', out); np.savez(OUT + f'/sc_{id}.npz', **out); print(id, 'done', len(out['F']), len(out['lF']), out['size'], flush=True)
def pack_scan():
    A = Image.new('RGB', (SW, SH), (120, 116, 108)); N = Image.new('RGB', (SW, SH), (128, 128, 255)); R = Image.new('RGB', (SW, SH), (255, 210, 0)); Z = {}
    for id, (x, y, s) in SCELL.items():
        f = OUT + f'/sc_{id}'
        if not os.path.exists(f + '.npz'): print('無し', id); continue
        for I, k in ((A, 'c'), (N, 'n'), (R, 'm')): I.paste(Image.open(f + f'_{k}.png').convert('RGB').resize((s, s), Image.LANCZOS), (x, y))
        D = np.load(f + '.npz')
        for k in D.files: v = D[k]; Z[f'{id}_{k}'] = np.c_[(x + 1 + v[:, 0] * (s - 2)) / SW, 1 - (y + 1 + (1 - v[:, 1]) * (s - 2)) / SH] if k in ('U', 'lU') else v
    A.save(OUT + '/scan_base.png'); N.save(OUT + '/scan_normal.png'); R.save(OUT + '/scan_orm.png'); np.savez(OUT + '/scans.npz', **Z)
# ---------------------------------------------------------------- 細部アトラス pdet(2048幅)。detail.py の架空表示を2倍で描き直し、小物だけの区画を足す
DW = 2048; USE = 'henohe sg_busstop sg_table sg_gomi hazard hazard_red siren post_face sg_mujin sg_welcome chochin_a tv butsudan drawer painting safe_face taiko gold black white kairanban soup rocket_lab melon_net lamp_amber fab_futon fab_navy fab_flower fab_green fab_stripe fab_towel fab_white sg_kakashi'.split()
DRINK = [('八重咲サイダー', (52, 128, 176), (244, 246, 244)), ('麦茶', (156, 92, 40), (250, 240, 214)), ('みかん水', (238, 140, 32), (255, 250, 232)), ('緑茶', (46, 112, 60), (240, 246, 220)), ('珈琲', (72, 44, 32), (232, 204, 150)), ('甘酒', (236, 226, 206), (170, 40, 40)), ('しるこ', (120, 28, 40), (246, 226, 200)), ('いちご乳', (240, 190, 196), (190, 40, 60))]
def own():
    from detail import C as K
    L = []; A = lambda n, w, h, f, wear=.25: L.append((n, w, h, f, wear))
    def can(i):
        def f():
            t, b, g = DRINK[i]; c = K(96, 64, b); [c.r(x, 0, x + 48, 5, tuple(int(v * .7) for v in b)) or c.e(x + 24, 34, 21, 24, g) or c.t(t[:2], x + 11, 12, x + 37, 32, b, 'dela') or c.t(t[2:] or 'おいしい', x + 9, 36, x + 39, 50, b, 'nb') or c.r(x, 59, x + 48, 64, (206, 208, 210)) for x in (0, 48)]; return c
        return f
    [A(f'can{i}', 192, 128, can(i), .08) for i in range(8)]
    def head(): c = K(256, 40, (188, 44, 34)); c.r(0, 34, 256, 40, (240, 236, 226)); c.t('冷たい飲みもの', 30, 6, 226, 31, (250, 246, 236), 'dela'); return c
    A('jh_head', 512, 80, head)
    def price():
        c = K(256, 20, (222, 222, 216))
        for i in range(9): x = 4 + i * 27.9; h = i > 5; c.r(x, 2, x + 25, 10, (246, 246, 240), 1); c.t('110円' if i % 3 else '130円', x + 3, 2.5, x + 22, 9.5, (30, 30, 34), 'nb'); c.r(x + 2, 11.5, x + 23, 18, (196, 44, 36) if h else (40, 104, 178), 1); c.t('あったか' if h else 'つめた〜い', x + 3, 12, x + 22, 17.5, (250, 250, 250), 'nb')
        return c
    A('jh_price', 512, 40, price, .1)
    def poster():
        c = K(128, 128, (70, 150, 190)); c.r(0, 80, 128, 128, (232, 214, 160)); [c.e(20 + i * 24, 84 + (i % 2) * 3, 18, 5, (244, 250, 250)) for i in range(5)]; c.e(98, 24, 15, 15, (252, 236, 170)); c.r(46, 34, 82, 112, (52, 128, 176), 6); c.r(46, 34, 82, 42, (208, 212, 214), 4); c.e(64, 74, 15, 20, (246, 246, 240)); c.t('八重', 52, 62, 76, 76, (52, 128, 176), 'dela'); c.t('夏は、これ。', 6, 6, 74, 26, (255, 255, 255), 'mg'); c.t('八重咲サイダー', 8, 114, 120, 126, (150, 40, 34), 'no'); return c
    A('jh_poster', 256, 256, poster, .3)
    def coin(): c = K(96, 104, (196, 198, 196)); c.r(6, 6, 90, 30, (30, 32, 34), 2); c.t('100', 48, 9, 84, 27, (238, 66, 40), 'nb'); c.r(6, 38, 60, 54, (64, 68, 72), 2); c.r(12, 45, 54, 47.5, (12, 12, 12)); c.t('お札', 64, 40, 90, 52, (40, 40, 44), 'nb'); c.e(24, 74, 13, 13, (150, 152, 152), (90, 90, 90), 1); c.r(22.5, 66, 25.5, 82, (14, 14, 14)); c.r(52, 62, 86, 88, (150, 152, 152), 3, (90, 90, 90), 1); c.t('おつり', 54, 91, 84, 101, (40, 40, 44), 'nb'); c.t('硬貨', 10, 91, 38, 101, (40, 40, 44), 'nb'); return c
    A('jh_coin', 192, 208, coin, .3)
    def guard():
        c = K(128, 128, (226, 180, 36)); [c.p([(x, 128), (x + 32, 128), (x + 160, 0), (x + 128, 0)], (34, 34, 34)) for x in range(-160, 128, 64)]; return c
    A('guard', 256, 256, guard, .75)
    def plate(): c = K(28, 72, (236, 236, 228)); c.t('八重咲支線', 5, 4, 23, 48, (30, 34, 40), 'nb', True); c.t('十二', 5, 50, 23, 69, (30, 34, 40), 'nb', True); return c
    A('po_no', 56, 144, plate, .5)
    def ad(): c = K(40, 128, (28, 92, 64)); c.r(2, 2, 38, 126, None, 0, (240, 240, 230), 1.5); c.t('鬼塚商店', 7, 6, 33, 84, (246, 246, 236), 'no', True); c.t('この先', 6, 88, 34, 102, (250, 214, 60), 'nb'); c.t('右へ', 6, 104, 34, 120, (250, 214, 60), 'nb'); return c
    A('po_ad', 80, 256, ad, .5)
    def flag(t, b, g, sub):
        def f():
            c = K(96, 288, b); c.r(0, 0, 96, 34, g); c.t(sub, 8, 6, 88, 28, b, 'mg'); c.t(t, 12, 42, 84, 262, g, 'dela', True); [c.e(8 + i * 16, 276, 7, 5, g) for i in range(6)]; return c
        return f
    A('nb_yasai', 192, 576, flag('朝採れ野菜', (44, 118, 62), (250, 246, 226), '産地直送'), .25); A('nb_umi', 192, 576, flag('海の幸直売', (28, 74, 140), (250, 248, 238), '八重咲港'), .25); A('nb_kori', 192, 320, lambda: (lambda c: (c.r(0, 118, 96, 160, (60, 130, 196)), [c.e(6 + i * 14, 118, 9, 8, (60, 130, 196)) for i in range(7)], c.t('氷', 14, 22, 82, 104, (200, 34, 34), 'yj'), c)[-1])(K(96, 160, (244, 246, 246))), .15)
    A('bt_name', 320, 96, lambda: (lambda c: (c.t('八重丸', 10, 5, 150, 43, (24, 40, 78), 'yj'), c)[-1])(K(160, 48, (230, 231, 228))), .45)
    A('tel', 160, 224, lambda: (lambda c: (c.r(4, 4, 76, 108, None, 0, (150, 34, 30), 2), c.t('火の用心', 24, 10, 56, 102, (176, 30, 26), 'yj', True), c)[-1])(K(80, 112, (240, 234, 214))), .5)
    A('pf_mail', 128, 96, lambda: (lambda c: (c.r(6, 6, 58, 14, (30, 30, 30)), c.t('郵便受', 12, 20, 52, 34, (40, 40, 40), 'mn'), c)[-1])(K(64, 48, (178, 182, 180))), .5)
    A('case', 192, 128, lambda: (lambda c: (c.t('八重咲酒店', 8, 20, 88, 44, (250, 236, 180), 'no'), c)[-1])(K(96, 64, (190, 144, 36))), .5)
    A('fishcase', 256, 96, lambda: (lambda c: (c.t('八重咲漁協', 14, 10, 114, 38, (30, 70, 130), 'no'), c)[-1])(K(128, 48, (222, 226, 226))), .6)
    return L
def sheet(k):
    """塗装板: 0=薄い水垢 1=下と縁から錆 2=ぬれ汚れの濃い板"""
    y, x = np.mgrid[0:256, 0:256] / 255.; c = band('white_plaster_02', 256)[0][:, :256] / 255; c = np.array([.925, .92, .905]) * (.90 + .10 * c.mean(-1) / c.mean())[..., None]; st = noise(256, 256, 34, 1.2, 31); g = noise(256, 256, 5, 5, 32); c = c * (1 - (.10 + .16 * (k == 2)) * smooth(.45, .8, st) - (.08 + .12 * (k == 2)) * smooth(.55, 1, y) - .07 * g)[..., None]
    if k == 1: r = band('rusty_metal_02', 256)[0][:, :256]; m = smooth(80, 140, r[..., 0] - r[..., 2] + 60 * smooth(.62, 1, y) + 40 * smooth(.06, 0, np.minimum(x, 1 - x))) * smooth(.45, .75, noise(256, 256, 7, 7, 33) + .35 * smooth(.6, 1, y)); c = mix(c, np.array([.46, .27, .17]), m * .85); c = mix(c, np.array([.62, .46, .34]), smooth(.55, .8, st) * smooth(.3, 1, y) * .4)
    return np.clip(c, 0, 1)
def dcells():
    import bdet, detail as D
    B = {c[0]: c for c in bdet.CELLS}; F = {n: (w, h, f) for n, w, h, f in D.CELLS}; L = []
    for n in USE:
        if n in B and B[n][3] != 'D': L.append((n, B[n][1], B[n][2], ('b', B[n][3])))
        elif n in F: w, h, f = F[n]; k = 1 if n in ('sg_welcome', 'tv', 'butsudan') else 2; L.append((n, w * 2, h * 2, ('d', f, w, h)))
        else: print('区画なし', n)
    return L + [('sheet', 256, 256, ('b', lambda: sheet(0))), ('sheet_r', 256, 256, ('b', lambda: sheet(1))), ('sheet_w', 256, 256, ('b', lambda: sheet(2)))] + [(n, w, h, ('o', f, wr)) for n, w, h, f, wr in own()]
def dpack():
    L = sorted(dcells(), key=lambda c: (-c[2], -c[1], c[0])); R = {}; g = 8; y = x = rh = 0; free = []
    for n, w, h, f in L:
        W_, H_ = w + g, h + g; ok = False
        for k, (fx, fy, fw, fh) in enumerate(free):
            if W_ <= fw and H_ <= fh: R[n] = (fx + 4, fy + 4, w, h); free[k] = (fx + W_, fy, fw - W_, fh); free.append((fx, fy + H_, W_, fh - H_)); ok = True; break
        if ok: continue
        if x + W_ > DW: free.append((x, y, DW - x, rh)); y += rh; x = rh = 0
        rh = max(rh, H_); R[n] = (x + 4, y + 4, w, h); free.append((x, y + H_, W_, rh - H_)); x += W_
    return R, (y + rh + 63) // 64 * 64, L
def det():
    import bdet, detail as D
    R, H, L = dpack(); print('pdet', len(L), H); S = np.full((H, DW, 3), .4)
    for n, w, h, f in L:
        if f[0] == 'd': a = bdet.hires(f[1], f[2], f[3])
        elif f[0] == 'b':
            o = D.SS; D.SS = 4; a = f[1](); a = np.asarray(a.im.resize((w, h), Image.LANCZOS), float) / 255 if hasattr(a, 'im') else a; D.SS = o
        else: a = bdet.hires(lambda: f[1]().out(f[2], sum(map(ord, n))), w // 2, h // 2)
        x, y = R[n][:2]; S[y - 4:y + h + 4, x - 4:x + w + 4] = np.pad(a, ((4, 4), (4, 4), (0, 0)), 'edge')
    Image.fromarray((np.clip(S, 0, 1) * 255 + .5).astype(np.uint8)).save(OUT + '/pdet_base.png'); json.dump(dict(R=R, H=H), open(OUT + '/pdet.json', 'w'))
if __name__ == '__main__':
    import sys
    a = sys.argv[1:] or ['tex']
    if a[0] == 'tex': main()
    if a[0] == 'scan': [scan(i) for i in (a[1].split(',') if len(a) > 1 else SCAN)]
    if a[0] == 'sculpt': [sculpt(i) for i in (a[1].split(',') if len(a) > 1 else SC)]
    if a[0] == 'det': det()
    elif a[0] != 'tex': pack_scan()
