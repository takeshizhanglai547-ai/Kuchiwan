"""窓の奥に貼る室内の絵を、自前の家具から焼く。 python rooms.py [番号...] → OUT/rooms/room{0..4}.png (次に bdet.py)
0=茶の間 1=台所 2=事務所(駐在所) 3=洋間 4=診療所の待合。1枚は幅3.1m×高さ2.35m、正面からの遠近つき"""
import sys, os, math
from bfurn import *
from bfurn import _j
import kit
def shell(m, wall_, floor_, wc, fc, dado=None):
    m.poly([(-3, 0, 0), (3, 0, 0), (3, 2.6, 0), (-3, 2.6, 0)], wall_, c=wc); m.poly([(-3, 0, 3), (3, 0, 3), (3, 0, 0), (-3, 0, 0)], floor_, c=fc); m.poly([(-3, 2.42, 0), (3, 2.42, 0), (3, 2.42, 3), (-3, 2.42, 3)], 'wplank' if floor_ == 'tatami' else 'plaster', c=(.8, .7, .6) if floor_ == 'tatami' else (1, 1, 1))
    if dado: m.bx(-3, 3, 0, dado, 0, .03, 'wplank', c=(.75, .58, .46)); m.bx(-3, 3, dado, dado + .04, 0, .05, 'beam')
def r0(m):
    shell(m, 'juraku', 'tatami', (1.0, .92, .76), (1, 1, 1)); [m.bx(x - .055, x + .055, 0, 2.42, 0, .07, 'beam', c=(.8, .66, .55)) for x in (-1.5, .36, 1.5)]; m.bx(-3, 3, 1.86, 1.95, 0, .06, 'beam', c=(.8, .66, .55))
    for i in range(2): a = .42 + i * .53; m.cellq((a, .02, .03 + .02 * i), (a + .54, .02, .03 + .02 * i), (a + .54, 1.86, .03 + .02 * i), (a, 1.86, .03 + .02 * i), 'fusuma', c=(.95, .93, .88), sub=(i / 2, 0, (i + 1) / 2, 1))
    with m.at(-.98, 0, .30): tansu(m, .92, 1.06, .42)
    with m.at(-1.12, 1.08, .28): radio(m)
    kokeshi(m, -.80, 1.08, .30); kokeshi(m, -.72, 1.08, .34, .17, (.2, .3, .16)); doily(m, -.95, 1.085, .32)
    with m.at(-.18, 0, .34): lowcab(m, .72, .42, .36)
    with m.at(-.18, .43, .36): tv(m, .72)
    frame(m, -.95, 1.62, .04, .42, .30, 'calendar'); frame(m, -.30, 1.62, .04, .34, .26, 'poster_bon')
    with m.at(-.18, 2.10, .03): kabeclock(m)
    with m.at(.62, 0, 1.0): chabudai(m); tea = m.at(0, .326, 0); tea.__enter__(); tea_set(m); tea.__exit__()
    with m.at(1.05, 0, .78): zabuton(m)
def r1(m):
    shell(m, 'plaster', 'wplank', (.98, .96, .88), (.9, .75, .62)); [m.bx(x - .055, x + .055, 0, 2.42, 0, .06, 'beam', c=(.8, .66, .55)) for x in (-1.52, 1.52)]
    with m.at(-.62, 0, .32): kitchen(m, 1.65)
    with m.at(.60, 0, .24): chadansu(m)
    with m.at(1.20, 0, .34): fridge(m)
    frame(m, .30, 1.98, .04, .30, .26, 'calendar') if False else None
def r2(m):
    shell(m, 'paint', 'tile', (.86, .87, .84), (.7, .72, .70)); m.bx(-3, 3, 0, .09, 0, .02, 'rubber'); G = (.50, .53, .52)
    for i, x in enumerate((-1.28, -.86)): m.box(x, .92, .24, .41, 1.84, .42, 'paint', c=G, bev=.008); [m.box(x, .24 + j * .45, .455, .37, .41, .012, 'paint', c=tuple(v * 1.08 for v in G), bev=.004) or m.box(x, .33 + j * .45, .468, .13, .02, .02, 'galva') or m.box(x, .40 + j * .45, .464, .10, .045, .004, 'paint', c=(.95, .95, .9)) for j in range(4)]
    cardboard(m, -1.08, 1.84, .24, .42, .26, .30)
    m.box(-.02, 1.52, .025, 1.08, .78, .03, 'paint', c=(.93, .94, .93), bev=.004); [m.box(-.02, y, .035, 1.12, .025, .03, 'galva') for y in (1.13, 1.91)]
    r = np.random.default_rng(4); [m.box(-.46 + (i % 4) * .25 + r.uniform(-.02, .02), 1.74 - (i // 4) * .20, .044, r.uniform(.12, .20), .012, .002, mat='M_plastic', c=((.12, .16, .4), (.55, .1, .08), (.1, .1, .1))[i % 3]) for i in range(12)]; m.box(.30, 1.36, .046, .24, .30, .002, 'paint', c=(.95, .92, .78), cells={'+z': 'news'})
    m.cellq((.68, 1.12, .012), (1.10, 1.12, .012), (1.10, 1.76, .012), (.68, 1.76, .012), 'poster_bohan'); m.cellq((1.18, 1.10, .012), (1.50, 1.10, .012), (1.50, 1.66, .012), (1.18, 1.66, .012), 'calendar')
    with m.at(.98, 2.05, .03): kabeclock(m)
    with m.at(.42, 0, .62): desk(m, 1.5, .62, (.56, .58, .57)); q = m.at(-.55, .73, .02); q.__enter__(); phone(m); q.__exit__(); books(m, -.12, .73, -.12, 5); newspaper(m, .12, .735, .10); yunomi(m, .36, .73, .05); m.lathe([(.07, 0), (.075, .012), (.02, .02), (.014, .30), (.10, .36), (.11, .33)], .60, .73, -.08, 14, mat='M_paint', c=(.16, .30, .26))
    with m.at(.42, 0, 1.22, PI): chair(m, (.20, .30, .36))
    [m.box(1.36, .36 + .36 * j, .18, .34, .02, .30, 'galva') for j in range(2)]; m.lathe([(.10, 0), (.13, .22), (.14, .22), (.12, .20), (0, .20)], 1.36, .73, .20, 14, 'rust', c=(.9, .5, .35)); [m.tube([(1.36, .93, .20), (1.36 + .10 * math.cos(a), 1.12, .20 + .08 * math.sin(a)), (1.36 + .20 * math.cos(a), 1.16, .20 + .14 * math.sin(a))], [.012, .03, .004], 5, mat='M_plastic', c=(.09, .24, .07)) for a in np.arange(9) * .7]
def r3(m):
    shell(m, 'plaster', 'wplank', (.92, .84, .70), (.95, .75, .60), .82)
    with m.at(-.45, 0, .52): sofa(m, 1.75, (.70, .52, .40))
    m.box(1.10, .95, .22, .78, 1.90, .36, 'beam', c=(.72, .55, .44), bev=.006); r = np.random.default_rng(9)
    for j in range(4):
        y = .16 + j * .44; m.box(1.10, y + .20, .41, .70, .40, .01, mat='M_plastic', c=(.06, .045, .035)); x = .78
        while x < 1.42:
            w = r.uniform(.025, .055); h = r.uniform(.22, .34)
            if r.random() < .88: m.box(x + w / 2, y + h / 2 + .005, .425, w * .94, h, .03, mat='M_plastic', c=((.42, .10, .08), (.10, .20, .34), (.55, .48, .34), (.14, .28, .18), (.60, .36, .12), (.30, .22, .18))[int(r.integers(0, 6))])
            x += w
        m.box(1.10, y - .01, .42, .72, .025, .06, 'beam', c=(.85, .66, .52))
    frame(m, -.80, 1.62, .04, .58, .42, 'poster_race'); frame(m, -.10, 1.66, .04, .32, .40, 'calendar')
    m.lathe([(.13, 0), (.14, .015), (.02, .03), (.015, 1.30)], .55, 0, .30, 16, 'galva', c=(.7, .6, .4)); m.lathe([(.20, 0), (.12, .24)], .55, 1.28, .30, 18, 'paint', c=(.95, .86, .66))
    with m.at(-.45, 0, 1.45): m.box(0, .36, 0, 1.0, .04, .46, 'beam', c=(.85, .62, .48), bev=.006); [m.box(sx * .44, .17, sz * .18, .05, .34, .05, 'beam') for sx in (1, -1) for sz in (1, -1)]; mikan(m, .1, .38, 0); newspaper(m, -.28, .385, .02)
def r4(m):
    shell(m, 'paint', 'tile', (.93, .94, .90), (.80, .84, .80)); m.bx(-3, 3, 0, .95, 0, .012, 'tile', c=(.74, .90, .86)); m.bx(-3, 3, .95, .985, 0, .03, 'wplank', c=(.9, .75, .6)); G = (.90, .92, .90)
    # 受付の窓口: 台と小窓、札
    m.box(-.98, .50, .30, 1.10, 1.0, .46, 'whitewood', c=(.95, .84, .70), bev=.008); m.box(-.98, 1.02, .32, 1.18, .045, .54, 'beam', c=(1.0, .8, .62), bev=.008); m.box(-.98, 1.44, .035, 1.0, .72, .03, mat='M_plastic', c=(.10, .13, .13)); [m.box(x, 1.44, .064, .035, .78, .03, 'galva') for x in (-1.50, -.98, -.46)]; [m.box(-.98, y, .06, 1.08, .035, .03, 'galva') for y in (1.06, 1.82)]; m.box(-.98, 1.98, .05, .62, .18, .02, 'paint', c=(.16, .42, .36)); m.box(-1.14, 1.98, .064, .18, .05, .004, 'paint', c=(.95, .96, .92)); m.box(-.88, 1.98, .064, .24, .05, .004, 'paint', c=(.95, .96, .92))
    q = m.at(-1.32, 1.045, .36); q.__enter__(); phone(m); q.__exit__(); m.box(-.72, 1.08, .40, .24, .07, .18, 'paint', c=(.80, .86, .88)); m.lathe([(.035, 0), (.045, .10), (.03, .11)], -.98, 1.045, .44, 12, mat='M_paint', c=(.9, .92, .95))
    # 薬棚: 硝子戸と瓶
    m.box(.06, .94, .20, .78, 1.88, .36, 'paint', c=G, bev=.01); m.box(.06, 1.30, .385, .68, 1.02, .004, mat='M_plastic', c=(.55, .62, .60)); r = np.random.default_rng(6)
    for j in range(4):
        y = .82 + j * .25; m.box(.06, y, .40, .68, .018, .05, 'galva'); x = -.24
        while x < .34: w = r.uniform(.045, .075); h = r.uniform(.10, .18); m.box(x + w / 2, y + .01 + h / 2, .405, w * .86, h, .04, mat='M_plastic', c=((.42, .20, .06), (.88, .90, .90), (.12, .34, .30), (.80, .82, .70), (.16, .26, .46))[int(r.integers(0, 5))]); x += w + .008
    [m.box(.06 + s * .345, 1.30, .434, .03, 1.06, .02, 'paint', c=G) for s in (1, 0, -1)]; [m.box(.06, y, .43, .72, .03, .02, 'paint', c=G) for y in (.78, 1.82)]; [m.box(.06 + s * .17, .40, .39, .32, .62, .015, 'paint', c=(.84, .87, .85), bev=.004) for s in (1, -1)]
    # 身長計と体重計
    m.box(.74, .035, .36, .36, .07, .40, 'paint', c=(.86, .90, .88), bev=.01); m.box(.74, 1.02, .20, .07, 2.0, .04, 'whitewood', c=(1.05, .95, .78)); [m.box(.74, .30 + i * .10, .222, .05 if i % 5 == 0 else .028, .007, .003, mat='M_plastic', c=(.1, .1, .1)) for i in range(17)]; m.box(.74, 1.66, .32, .10, .025, .26, 'beam', c=(.8, .6, .45))
    m.cellq((.92, 1.14, .012), (1.30, 1.14, .012), (1.30, 1.66, .012), (.92, 1.66, .012), 'poster_kenko'); m.cellq((1.36, 1.20, .012), (1.54, 1.20, .012), (1.54, 1.50, .012), (1.36, 1.50, .012), 'calendar')
    with m.at(1.22, 2.02, .03): kabeclock(m)
    # 待合の長椅子(緑のビニール張り)
    m.box(1.34, .42, .62, 1.5, .12, .44, mat='M_plastic', c=(.10, .30, .25), bev=.04); m.box(1.34, .70, .40, 1.5, .40, .09, mat='M_plastic', c=(.12, .34, .28), bev=.035); [m.box(1.34 + a, .18, .62 + b, .035, .36, .035, 'galva') for a in (-.66, .66) for b in (-.17, .17)]
    [m.box(.42 + i * .16, .035, 1.15, .10, .05, .25, mat='M_plastic', c=(.42, .22, .12), bev=.015) for i in range(4)]
def render(i):
    kit.reset(); m = Model(f'room{i}', ()); m.rng = np.random.default_rng(40 + i); m.lod = None; (r0, r1, r2, r3, r4)[i](m); sc = bpy.context.scene; r = emit(m, sc.collection)
    for o in sc.objects:
        n = o.get('node', '') or o.name
        if n.startswith(('COL', 'LOD')): o.hide_render = True
    bl = kit.bl
    def area(p, sx, sy, e, c): L = bpy.data.lights.new('a', 'AREA'); L.shape = 'RECTANGLE'; L.size = sx; L.size_y = sy; L.energy = e; L.color = c; o = bpy.data.objects.new('a', L); o.location = bl(p); o.rotation_euler = (bl((0, .9, .2)) - bl(p)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
    area((0, 2.36, 1.3), 1.0, .5, 46, (1, .95, .88)); area((-1.2, 1.7, 3.2), 2.2, 1.6, 34, (1, .97, .93)); w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, .96, .9, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .16
    c = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', c); sc.collection.objects.link(co); sc.camera = co; D_ = 4.6; co.location = bl((0, 1.25, D_)); co.rotation_euler = (math.pi / 2, 0, 0); c.sensor_width = 36; c.lens = 36 * D_ / 3.1; c.shift_y = (1.175 - 1.25) / 3.1
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 5; sc.render.resolution_x = 1024; sc.render.resolution_y = 776; sc.render.threads_mode = 'FIXED'; sc.render.threads = 3; sc.view_settings.view_transform = 'Standard'; sc.view_settings.exposure = float(os.environ.get('EV', '0')); sc.render.image_settings.file_format = 'PNG'
    d = os.path.join(OUT, 'rooms'); os.makedirs(d, exist_ok=True); sc.render.filepath = os.path.join(d, f'room{i}.png'); bpy.ops.render.render(write_still=True); print('room', i, r['tris'])
if __name__ == '__main__': [render(int(a)) for a in (sys.argv[1:] or '01234')]
