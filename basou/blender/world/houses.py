from bfurn import *
from bfurn import _j
BUILDERS = {}
def B(id, *tags):
    def d(f): BUILDERS[id] = (f, tags); return f
    return d
def W_(x0, x1, y0, y1, kind='alu', **k): return dict(x0=x0, x1=x1, y0=y0, y1=y1, kind=kind, **k)
@B('house_a', 'house')
def house_a(m):
    # 総二階ではない昭和の瓦屋根。漆喰+焼杉腰壁、玄関庇、縁側掃き出し
    W, D, h = 10.9, 7.3, 2.95; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; f = .4; k = dict(koshi=(1.25, 'yakisugi')); foundation(m, x0, x1, z0, z1, f)
    wall(m, (x0, z1), (x1, z1), f, h, opens=[W_(.9, 3.4, .5, 2.35, back='win_shoji', n=4), W_(4.1, 6.6, .5, 2.35, back='win_curtain', n=4), W_(7.9, 9.7, .42, 2.4, 'door', grid=(3, 2), back='win_lace', c=(1, 1, 1))], **k)
    wall(m, (x1, z1), (x1, z0), f, h, opens=[W_(1.2, 2.8, 1.1, 2.2, back='win_curtain2'), W_(4.6, 5.4, 1.5, 2.2, back='win_lace')], **k); wall(m, (x1, z0), (x0, z0), f, h, opens=[W_(1, 2.6, 1.1, 2.2, back='win_dark'), W_(4.2, 5.0, 1.5, 2.2, back='win_lace'), W_(7.6, 9.2, 1.0, 2.2)], **k); wall(m, (x0, z0), (x0, z1), f, h, opens=[W_(2.4, 4.2, 1.0, 2.2, back='win_shoji')], **k)
    shinkabe(m, x0, x1, z1, f, h, [.05, .8, 3.75, 6.75, 7.75, 9.85, W - .05], 1, rails=(h - .08,)); shinkabe(m, x0, x1, z0, f, h, [.05, 1.55, 3.6, 6.5, 8.1, W - .05], -1, rails=(h - .08,))
    gable_roof(m, 0, 0, W, D, h, .48, .85, .7)
    # 玄関庇
    shed_roof(m, x0 + 7.5, x0 + 10.1, z1, z1 + 1.15, 2.95, 2.55, 'kawara', side=.2, gutter=False); posts(m, (x0 + 7.45, x0 + 10.15), z1 + 1.0, .1, 2.58, col=True); m.bx(x0 + 7.3, x0 + 10.3, 0, .18, z1, z1 + 1.3, 'concrete', skip='-y'); m.COL(x0 + 7.3, x0 + 10.3, 0, .18, z1, z1 + 1.3)
    m.bx(x0 + .7, x0 + 6.9, .36, .42, z1, z1 + .55, 'wplank'); posts(m, [x0 + .8 + i * 1.5 for i in range(5)], z1 + .48, 0, .37, .09); m.COL(x0 + .7, x0 + 6.9, 0, .42, z1, z1 + .55); m.box(x0 + 3.7, .1, z1 + .85, .9, .2, .4, 'granite', bev=.03)
    downspout(m, x1 + .55, z1 + .72, 2.62, z1 + .06); downspout(m, x0 - .55, z0 - .72, 2.62, z0 - .06); ac_unit(m, x0 + 7.15 - .4, z1 + .75); meter(m, x1 + .0, 1.8, 1.6, PI / 2); lpg(m, x1 + .3, -2.6, PI / 2)
    m.COL(x0, x1, 0, h, z0, z1)

@B('house_ume', 'house', 'enterable')
def house_ume(m):
    X0, X1, Z0, Z1 = -7.28, 7.28, -4.55, 4.55; F = .38; H = 3.05; xd = 2.73; zb = -.95; zi = 3.5; hd = 2.42; m.aodist = 1.8; m.aomin = .34
    kw = dict(koshi=(1.2, 'yakisugi'), inn='plaster', itint=(.93, .88, .76)); foundation(m, X0, X1, Z0, Z1, .3, 'granite')
    # 外壁: 正面=縁側は開放、土間部は壁+引戸
    wall(m, (xd, Z1), (X1, Z1), .0, H, opens=[W_(.55, 2.75, .06, hd, 'none'), W_(3.25, 4.15, 1.15, 2.15, 'wood', n=2, back=None, grid=(1, 2), band='beam')], **kw)
    wall(m, (X0, Z1), (xd, Z1), hd, H, inn='plaster', itint=(.93, .88, .76)); wall(m, (X1, Z1), (X1, Z0), 0, H, opens=[W_(1.6, 3.2, 1.1, 2.2, 'wood', back=None, grid=(1, 2), band='beam'), W_(5.7, 7.7, 1.15, 2.15, 'wood', back=None, grid=(2, 1), band='beam')], **kw)
    wall(m, (X1, Z0), (X0, Z0), 0, H, opens=[W_(1.3, 2.5, .06, 2.2, 'none'), W_(6.2, 8.0, 1.1, 2.2, back='win_dark', dp=.12), W_(10.4, 12.2, 1.1, 2.2, back='win_shoji')], **{**kw}); wall(m, (X0, Z0), (X0, Z1), 0, H, opens=[W_(4.6, 6.4, 1.0, 2.2, 'wood', back='win_shoji', grid=(1, 2), band='beam')], **kw)
    shinkabe(m, xd, X1, Z1, 0, H, [.06, .45, 2.85, 4.48], 1, .13, rails=(H - .1,)); shinkabe(m, X0, X1, Z0, .1, H, [.06, 2.2, 4.4, 6.5, 8.5, 10.7, 14.5], -1, .13, rails=(H - .1,))
    for z in (Z1 - .05,): posts(m, [X0 + .065, -4.6, -.95, xd - .06], z, .0, H, .13, col=True)
    m.bx(X0, xd, hd - .02, hd + .14, Z1 - .13, Z1 + .02, 'beam')
    # 床
    m.poly([(X0, F, zi), (xd, F, zi), (xd, F, zb), (X0, F, zb)], 'tatami', u=(1, 0, 0), c=(1, .98, .92))
    for x in np.arange(X0 + .91, xd, .91): m.bx(x - .025, x + .025, F, F + .004, zb, zi, 'rubber', c=(.8, 1.0, .75), skip='-y+x-x+z-z')
    for z in (zb + 1.5, zb + 3.0): m.bx(X0, xd, F, F + .0045, z - .025, z + .025, 'rubber', c=(.8, 1.0, .75), skip='-y+x-x+z-z')
    m.poly([(X0, F - .02, Z1 + .02), (xd, F - .02, Z1 + .02), (xd, F - .02, zi), (X0, F - .02, zi)], 'wplank', u=(1, 0, 0), c=(.92, .8, .7)); m.bx(X0, xd, F - .16, F - .02, Z1 - .02, Z1 + .05, 'beam', skip='+y-z'); m.bx(X0, xd, 0, F - .1, Z1 - .5, Z1 - .45, 'plaster', c=(.4, .36, .3))
    m.poly([(xd, .06, Z1), (X1, .06, Z1), (X1, .06, Z0), (xd, .06, Z0)], 'concrete', c=(.82, .74, .62)); m.bx(xd - .12, xd + .02, .0, F + .002, zb, Z1, 'beam', skip='-x-y'); m.bx(xd + .02, xd + .5, .06, .22, .6, 2.6, 'beam', c=(1.2, 1.1, 1)); m.COL(xd, xd + .5, 0, .22, .6, 2.6)
    m.COL(X0, xd, 0, F, zb, Z1); m.COL(xd, X1, -.1, .06, Z0, Z1); m.box(-1.0, .12, Z1 + .4, 1.3, .24, .5, 'granite', bev=.05); m.COLc(-1, .12, Z1 + .4, 1.3, .24, .5); m.box(4.35, .05, Z1 + .5, 1.8, .1, .7, 'granite', bev=.03)
    # 天井
    m.poly([(X0, 2.75, zb), (xd, 2.75, zb), (xd, 2.75, Z1), (X0, 2.75, Z1)], 'wplank', u=(1, 0, 0), c=(.72, .6, .5)); m.poly([(xd, H, Z0), (X1, H, Z0), (X1, H, Z1), (xd, H, Z1)], 'wplank', u=(0, 0, 1), c=(.4, .34, .3))
    for z in (-2.6, 0, 2.6): m.box((xd + X1) / 2, 2.78, z, X1 - xd, .24, .2, 'beam', skip='+x-x')
    # 間仕切り: 奥(納戸)、仏間境、土間境の垂れ壁
    iw = dict(ext='plaster', tint=(.86, .8, .66), inn='plaster', itint=(.93, .88, .76), th=.09, lod=False); wall(m, (X0, zb), (xd, zb), F, 2.75, **iw); wall(m, (xd, zb), (xd, Z0), 0, H, **iw)
    m.COL(X0, xd, 0, H, Z0, zb - .3)
    for x in (-2.73,): wall(m, (x + .045, zi), (x + .045, zb), F, 2.75, opens=[W_(1.0, 3.4, F, hd, 'none')], **{**iw, 'tint': (.93, .88, .76)})
    wall(m, (xd, Z1), (xd, zb), hd, H, **{**iw, 'tint': (.93, .88, .76)}); m.bx(xd - .1, xd + .02, hd - .02, hd + .12, zb, Z1, 'beam'); posts(m, (xd - .05,), zi, F, H, .14, col=True); posts(m, (xd - .05,), zb, 0, H, .15); posts(m, (-2.73,), zi, F, 2.75, .13, col=True)
    # 縁側-座敷の障子: 中央開き、両脇に壊れる障子
    m.bx(X0, xd, hd - .02, hd + .08, zi - .06, zi + .06, 'beam'); wall(m, (X0, zi + .04), (xd, zi + .04), hd + .06, 2.75, col=False, **iw)
    k = 0
    for a, b in ((X0 + .1, X0 + 1.12), (-3.85, -2.8), (-2.66, -1.75), (1.6, 2.62)):
        with m.part(f'BRK_shoji_{k}', ((a + b) / 2, F, zi), dict(brk='shoji')):
            m.cellq((a, F, zi + .012), (b, F, zi + .012), (b, hd, zi + .012), (a, hd, zi + .012), 'shoji'); m.cellq((b, F, zi - .012), (a, F, zi - .012), (a, hd, zi - .012), (b, hd, zi - .012), 'shoji')
        m.COL(a, b, F, hd, zi - .02, zi + .02); k += 1
    # 仏間境の襖
    for z0, s in ((zi - 1.0 + .02, 1), (zi - 3.4 - .02, -1)): pass
    with m.part('INT_fusuma', (0, 0, 0)):
        x = -2.73 - .06; m.cellq((x + .13, F, zb + .05), (x + .13, F, zb - .05 + 1.1), (x + .13, hd, zb - .05 + 1.1), (x + .13, hd, zb + .05), 'fusuma', sub=(0, 0, .5, 1)) if False else None
        z = zb + .012; 
        for a, b in ((-2.4, -.6), (.2, 2.0)): m.cellq((a, F, z), (b, F, z), (b, F + 1.85, z), (a, F + 1.85, z), 'fusuma'); m.bx(a - .05, b + .05, F + 1.85, F + 1.93, z - .01, z + .02, 'beam')
        # 床の間
        m.bx(-7.2, -5.3, F, F + .12, zb, zb + .8, 'beam', c=(1.3, 1.1, .95)); m.bx(-5.35, -5.2, F, 2.75, zb + .66, zb + .8, 'beam', c=(1.4, 1.2, 1)); m.bx(-7.2, -5.2, 2.3, 2.75, zb + .68, zb + .76, 'plaster', c=(.86, .8, .66)); m.cellq((-6.5, .85, zb + .02), (-5.95, .85, zb + .02), (-5.95, 2.35, zb + .02), (-6.5, 2.35, zb + .02), 'kakejiku')
        with m.at(-6.85, F + .12, zb + .35): vase(m)
    with m.part('INT_ima', (0, 0, 0)):
        with m.at(0, F, 1.2): kotatsu(m); mikan(m, .1, .435, -.1)
        for x, z, r, c in ((0, 2.5, 0, 'fab_navy'), (-1.3, 1.2, 0, 'fab_green'), (0, -.1, 0, 'fab_navy')):
            with m.at(x, F, z, r): zabuton(m, c)
        with m.at(2.1, F, zb + .35, 0): m.box(0, .2, 0, .95, .4, .4, 'beam', skip='-y'); 
        with m.at(2.1, F + .4, zb + .33, 0): tv(m, .85)
        with m.at(-1.75, F, zb + .26): chadansu(m)
        with m.at(-3.4, F, zb + .32): butsudan(m)
        with m.at(-7.0, F, 2.6, PI / 2): tansu(m)
        with m.at(-4.6, F, 1.2): chabudai(m)
        with m.at(-.0, 0, 1.2): lamp_pendant(m, 2.74)
        with m.at(-4.9, 0, 1.4): lamp_pendant(m, 2.74)
        m.cellq((.0, 1.7, zb + .015), (.4, 1.7, zb + .015), (.4, 2.3, zb + .015), (.0, 2.3, zb + .015), 'calendar') if False else None; m.box(-.2, 2.55, zb + .03, .32, .32, .05, 'beam', cells={'+z': 'clock'})
    for x, z, w, d, h in ((0, 1.2, 1.4, 1.4, .43), (2.1, zb + .33, .95, .45, 1), (-1.75, zb + .26, 1.1, .4, 1.55), (-3.4, zb + .3, .85, .5, 1.6), (-7.0, 2.6, .42, .95, 1.1), (-4.6, 1.2, .8, .8, .33)): m.COLc(x, F + h / 2, z, w, h, d)
    with m.part('INT_daidoko', (0, 0, 0)):
        with m.at(5.4, .06, Z0 + .45): kitchen(m)
        with m.at(3.15, .06, -2.6, PI / 2): fridge(m)
        m.box(6.75, .45, -.2, .7, .06, 1.4, 'beam', c=(1.2, 1, .9)); [m.box(6.75 + a, .24, -.2 + b, .06, .36, .06, 'beam') for a in (-.28, .28) for b in (-.6, .6)]; crate_veg(m, 'veg_tomato', 6.75, .48, -.55); crate_veg(m, 'veg_kyuri', 6.75, .48, .05)
        m.lathe([(.2, 0), (.27, .1), (.3, .45), (.26, .6), (.28, .62), (.24, .62), (0, .5)], 6.8, .06, 1.4, 12, 'tile', c=(.42, .26, .2)); m.lathe([(.16, 0), (.2, .1), (.22, .35), (.18, .45), (0, .42)], 6.85, .06, 2.0, 10, 'tile', c=(.36, .3, .24)); m.box(6.2, .95, Z1 - .35, .5, 1.75, .35, 'beam', c=(1.1, 1, .9)); m.tube([(5.95, .06, 3.95), (6.0, 1.3, 4.35)], .012, 5, 'beam')
    m.COLc(5.4, .45, Z0 + .45, 2.6, .9, .6); m.COLc(3.15, .8, -2.6, .6, 1.6, .6); m.COLc(6.75, .3, -.2, .7, .6, 1.4); m.COLc(6.8, .35, 1.6, .6, .7, 1.0)
    # 玄関引戸(可動)と固定側
    y0, y1 = .06, hd; xa = xd + .55; w = 1.12
    def leaf(a, z):
        with m.at(a, y0, z): opening(m, w, y1 - y0 - .02, 'door', n=1, back=None, grid=(4, 3), lintel=False, sill=False, band='beam', brk=False, z=0)
    leaf(xa + 1.08, Z1 - .08); m.COL(xa + 1.1, xa + 2.2, y0, y1, Z1 - .1, Z1 - .05)
    with door_node(m, 'genkan', xa, y0, Z1 - .04, 0, slide=(1.06, 0, 0)): leaf(xa, Z1 - .04)
    with door_node(m, 'katte', X1 - 1.3, .06, Z0 + .06, 0, slide=(-1.16, 0, 0)):
        with m.at(X1 - 1.3, .06, Z0 + .06, PI): m.box(.6, 1.06, 0, 1.2, 2.12, .035, 'shitami', cells=None, grain=(1, 0, 0))
    # 雨戸の戸袋、屋根、雨樋、付属物
    m.bx(X0 - .02, X0 + .95, F - .05, hd, Z1 + .02, Z1 + .2, 'yakisugi'); hip_roof(m, 0, 0, X1 - X0, Z1 - Z0, H, .5, .95, gable=1.9, rafters=.9, rh=.32)
    m.cellq((3.2, 1.35, Z1 + .03), (3.38, 1.35, Z1 + .03), (3.38, 1.95, Z1 + .03), (3.2, 1.95, Z1 + .03), 'sg_kakashi') if False else None
    for x, z, wz in ((X1 + .8, Z1 + .85, Z1 + .08), (X0 - .8, Z0 - .85, Z0 - .08)): downspout(m, x, z, 2.68, wz)
    ac_unit(m, X0 - .3, -1.6, -PI / 2); lpg(m, X1 + .3, -3.2, PI / 2); meter(m, X1, 1.8, -.6, PI / 2)
    m.EMP('LIGHT_ima', 0, 2.1, 1.2); m.EMP('LIGHT_butsuma', -4.9, 2.1, 1.4); m.EMP('LIGHT_doma', 5, 2.5, 0); m.EMP('SPAWN_player', .3, F, 2.6); m.EMP('SPAWN_sit', 0, F, -.1); m.EMP('SPAWN_kairanban', 2.0, F, 3.0); m.EMP('SPAWN_bed', -5.8, F, 2.0)
@B('house_kiyo', 'house')
def house_kiyo(m):
    # トタン張りの平屋。青い瓦棒屋根、増築だらけ
    W, D, h = 8.6, 6.4, 2.75; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; f = .3; tn = hexc('#9fb4a8'); foundation(m, x0, x1, z0, z1, f, 'cblock'); k = dict(ext='shitami', koshi=(1.0, 'tin'), kcolor=tn)
    wall(m, (x0, z1), (x1, z1), f, h, opens=[W_(.6, 3.3, .45, 2.25, 'wood', n=4, back='win_shoji', grid=(0, 2), band='beam'), W_(4.1, 5.8, .32, 2.25, 'door', back='win_lace', grid=(3, 1)), W_(6.4, 7.9, 1.05, 2.15, back='win_curtain2')], **k); wall(m, (x1, z1), (x1, z0), f, h, opens=[W_(1.0, 2.5, 1.1, 2.1, back='win_curtain'), W_(3.8, 5.4, 1.1, 2.1, back='win_dark')], **k); wall(m, (x1, z0), (x0, z0), f, h, opens=[W_(1.2, 2.8, 1.1, 2.1), W_(5.2, 6.8, 1.1, 2.1, back='win_dark')], **k); wall(m, (x0, z0), (x0, z1), f, h, opens=[W_(2, 3.6, 1.1, 2.1)], **k)
    gable_roof(m, 0, 0, W, D, h, .36, .65, .5, 'tin', hexc('#6f8fb0'), 'shitami', oni=False)
    for x in np.arange(-W / 2 - .3, W / 2 + .4, .455):
        for s in (1, -1): a = V(x, h - .65 * .36 + .16, s * (D / 2 + .65)); b = V(x, h + D / 2 * .36 + .16, 0); m.tube([a, b], .022, 4, 'paint', c=hexc('#6f8fb0'), caps=False)
    # 増築物置
    m.bx(x1, x1 + 2.1, 0, 2.15, -2.6, 1.2, 'tin', c=hexc('#b58a6a'), skip='-x-y'); shed_roof(m, x1 - .1, x1 + 2.2, -2.7, 1.45, 2.55, 2.15, 'tin', hexc('#8d8a80'), side=.05); m.bx(x1, x1 + 2.1, 2.1, 2.5, -2.6, -2.5, 'tin', c=hexc('#b58a6a')); m.cellq((x1 + .5, .02, 1.205), (x1 + 1.5, .02, 1.205), (x1 + 1.5, 1.95, 1.205), (x1 + .5, 1.95, 1.205), 'door_steel'); m.COL(x1, x1 + 2.1, 0, 2.2, -2.6, 1.2)
    shed_roof(m, x0 + 3.9, x0 + 6.0, z1, z1 + .95, 2.62, 2.4, 'tin', hexc('#c9c4b4'), .04); m.box(x0 + 4.95, .1, z1 + .5, 1.8, .2, .9, 'concrete'); m.COLc(x0 + 4.95, .1, z1 + .5, 1.8, .2, .9)
    ac_unit(m, x0 + 1.4, z1 + .5); lpg(m, x0 - .28, -1.2, -PI / 2); meter(m, x0 + 3.75, 1.7, z1); downspout(m, x0 - .45, z1 + .7, 2.4, z1 + .08); m.COL(x0, x1, 0, h, z0, z1); m.bx(x0 + .3, x0 + 3.6, .02, .4, z1 + .02, z1 + .4, 'whitewood', skip='-y-z') if False else None
    for i, (x, c) in enumerate(((-3.9, (.6, .3, .2)), (-3.5, (.7, .35, .2)), (-3.05, (.45, .42, .4)))): m.lathe([(.1, 0), (.15, .22), (.16, .24), (.13, .24), (0, .2)], x, 0, z1 + .85, 8, 'tile', c=c); m.sphere(x, .34, z1 + .85, .17, 7, 4, mat='M_plastic', c=(.2, .36, .14))
@B('house_b', 'house')
def house_b(m):
    # 総二階の入母屋
    W, D, h = 9.1, 7.3, 2.85; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; f = .4; T = hexc('#efe3c8'); k = dict(koshi=(1.1, 'shitami'), tint=T); foundation(m, x0, x1, z0, z1, f)
    wall(m, (x0, z1), (x1, z1), f, h, opens=[W_(.6, 2.6, .43, 2.35, 'door', back='win_lace', grid=(4, 1)), W_(3.4, 8.4, .5, 2.35, n=6, back='win_shoji')], **k); wall(m, (x1, z1), (x1, z0), f, h, opens=[W_(1.5, 3.2, 1.1, 2.2)], **k); wall(m, (x1, z0), (x0, z0), f, h, opens=[W_(1.2, 2.8, 1.1, 2.2, back='win_dark'), W_(5.8, 7.4, 1.1, 2.2)], **k); wall(m, (x0, z0), (x0, z1), f, h, opens=[W_(2.6, 4.2, 1.1, 2.2)], **k)
    # 下屋
    hip2 = dict(rafters=.8, gutter=True); w2, d2 = 7.3, 5.4; y2 = 3.35; H2 = 5.75
    for sg in (1, -1):
        hw = W / 2 + .8; R = D / 2 + .8; r = R - d2 / 2; pt = .45; L = r * math.hypot(1, pt); ye = 2.62; slope(m, (0, ye, sg * R), (sg, 0, 0), (0, pt, -sg), L, pw((0, -hw), (L, -w2 / 2)), pw((0, hw), (L, w2 / 2)), 'kawara', None, .85, rafters=.6)
        rx = hw - w2 / 2; p2 = r * pt / rx; L2 = math.hypot(rx, r * pt); slope(m, (sg * hw, ye, 0), (0, 0, -sg), (-sg, p2, 0), L2, pw((0, -R), (L2, -d2 / 2)), pw((0, R), (L2, d2 / 2)), 'kawara', None, .85, rafters=.6)
        for sz in (1, -1): ridge(m, (sg * hw, ye + .02, sz * R), (sg * w2 / 2, ye + r * pt + .02, sz * d2 / 2), WHITE, .13, .22, (True, False), lod=False)
    xa, xb, za, zb = -w2 / 2, w2 / 2, -d2 / 2, d2 / 2; k2 = dict(tint=T, lod=True)
    wall(m, (xa, zb), (xb, zb), y2, H2, opens=[W_(.6, 3.2, 3.85, 5.3, n=4, back='win_curtain2'), W_(4.1, 6.7, 3.85, 5.3, n=4)], **k2); wall(m, (xb, zb), (xb, za), y2, H2, opens=[W_(1.8, 3.4, 4.1, 5.2)], **k2); wall(m, (xb, za), (xa, za), y2, H2, opens=[W_(1, 2.6, 4.1, 5.2, back='win_dark')], **k2); wall(m, (xa, za), (xa, zb), y2, H2, **k2)
    shinkabe(m, xa, xb, zb, y2, H2, [.05, 3.65, w2 - .05], 1, rails=(H2 - .06, 3.7)); shinkabe(m, x0, x1, z1, f, h, [.05, 2.95, W - .05], 1); hip_roof(m, 0, 0, w2, d2, H2, .5, .75, gable=1.35, rafters=.6)
    # 手すり
    for x in np.arange(xa + .5, xb - .4, .2): m.bx(x - .012, x + .012, 3.75, 4.3, zb + .16, zb + .185, 'galva', skip='+y-y-z')
    m.bx(xa + .4, xb - .4, 4.28, 4.32, zb + .15, zb + .2, 'galva'); m.box(x0 + 1.6, .1, z1 + .55, 2.4, .2, 1.0, 'granite'); m.COLc(x0 + 1.6, .1, z1 + .55, 2.4, .2, 1); ac_unit(m, x1 - .6, z1 + .4); lpg(m, x1 + .3, -2, PI / 2); meter(m, x1, 1.8, -.4, PI / 2); m.COL(x0, x1, 0, h, z0, z1); m.COL(xa, xb, h, H2, za, zb); downspout(m, x1 + .75, z1 + .75, 2.6, z1 + .07)
@B('house_c', 'house')
def house_c(m):
    # 昭和後期の二階建て: サイディング+スレート、カーポート
    W, D, h = 8.2, 7.0, 5.5; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; f = .4; k = dict(ext='siding', c=None) if False else dict(ext='siding', tint=(1, .97, .9)); foundation(m, x0, x1, z0, z1, f); a = SILVER
    wall(m, (x0, z1), (x1, z1), f, h, opens=[W_(.7, 3.1, .5, 2.4, c=a, back='win_lace'), W_(5.6, 6.6, .42, 2.45, 'steel', c=(.6, .42, .32))], **k)
    k2 = dict(k, col=False)
    with m.at(0, 0, 0): pass
    for (x, w, b) in ((x0 + .8, 2.4, 'win_curtain2'), (x0 + 5.2, 1.8, 'win_curtain')):
        with m.at(x, 3.3, z1 + .03): opening(m, w, 1.5, 'alu', c=a, back=b, z=.0)
    wall(m, (x1, z1), (x1, z0), f, h, opens=[W_(1.2, 2.8, 1.2, 2.3, c=a), W_(4.2, 5.8, 3.6, 4.7, c=a, back='win_lace')], **k); wall(m, (x1, z0), (x0, z0), f, h, opens=[W_(1, 2.6, 1.2, 2.3, c=a, back='win_dark'), W_(5, 5.8, 1.5, 2.2, c=a, back='win_lace')], **k); wall(m, (x0, z0), (x0, z1), f, h, opens=[W_(2.2, 3.8, 3.6, 4.7, c=a)], **k)
    m.gutc = (.85, .83, .78); gable_roof(m, 0, 0, W, D, h, .42, .55, .5, 'slate', (.95, .8, .75), 'siding', (1, .97, .9), oni=False, rafters=0)
    # ベランダ
    m.bx(x0 + .3, x0 + 3.9, 2.85, 2.95, z1, z1 + 1.1, 'concrete'); m.bx(x0 + .3, x0 + 3.9, 2.95, 3.95, z1 + 1.05, z1 + 1.1, 'paint', c=(.86, .84, .78)); [m.bx(x, x + .05, 2.95, 3.95, z1, z1 + 1.1, 'paint', c=(.86, .84, .78)) for x in (x0 + .3, x0 + 3.85)]; m.bx(x0 + .25, x0 + 3.95, 3.95, 4.02, z1 + 1.0, z1 + 1.14, 'galva'); posts(m, (x0 + .4, x0 + 3.8), z1 + 1.0, 0, 2.85, .09, 'galva', col=True); m.COL(x0 + .3, x0 + 3.9, 2.8, 2.95, z1, z1 + 1.1); m.tube([(x0 + .5, 4.5, z1 + .7), (x0 + 3.7, 4.5, z1 + .7)], .015, 5, 'galva')
    m.bx(x0 + 5.0, x0 + 7.2, 2.6, 2.7, z1, z1 + 1.1, 'paint', c=(.7, .6, .5)); m.box(x0 + 6.1, .15, z1 + .7, 2.0, .3, 1.3, 'tile', c=(.75, .6, .5)); m.COLc(x0 + 6.1, .15, z1 + .7, 2, .3, 1.3); m.box(x0 + 6.1, .07, z1 + 1.5, 1.8, .14, .4, 'tile', c=(.75, .6, .5)); ac_unit(m, x1 - .55, z1 + .3); ac_unit(m, x0 + 3.4, z1 + .4, y=2.95, col=False); m.COL(x0, x1, 0, h, z0, z1); lpg(m, x0 - .28, 1, -PI / 2); meter(m, x0, 1.8, 2.2, -PI / 2)
    # 屋根の太陽熱温水器
    sl = .42; m.box(-1.6, h + .55 + .75, 1.9, 2, .1, 1.7, 'rubber', c=(1.2, 1.5, 2.2), rx=math.atan(sl)); m.tube([(-2.7, h + 1.75, .95), (-.5, h + 1.75, .95)], .22, 10, 'galva')
@B('house_d', 'house')
def house_d(m):
    # 赤茶瓦のL字平屋+物干し
    W, D, h = 12.0, 6.4, 2.85; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; f = .4; T = hexc('#e9dcc2'); R = (1.55, .92, .68); k = dict(tint=T, koshi=(.95, 'shitami')); foundation(m, x0, x1, z0, z1, f)
    wall(m, (x0, z1), (x1 - 4.2, z1), f, h, opens=[W_(.6, 3.6, .5, 2.35, n=4), W_(5.0, 7.2, .43, 2.4, 'door', back='win_lace', grid=(5, 1))], **k); wall(m, (x1, z0 + 9.2), (x1, z0), f, h, opens=[W_(1.0, 2.8, 1.0, 2.2), W_(5, 6.6, 1.1, 2.2, back='win_dark')], **k); wall(m, (x1, z0), (x0, z0), f, h, opens=[W_(1.4, 3.0, 1.1, 2.2, back='win_dark'), W_(6, 7.6, 1.1, 2.2), W_(9.4, 11, 1.1, 2.2, back='win_lace')], **k); wall(m, (x0, z0), (x0, z1), f, h, opens=[W_(2.2, 4, 1.0, 2.2, back='win_shoji')], **k)
    za = z0 + 9.2; wall(m, (x1 - 4.2, z1), (x1 - 4.2, za), f, h, opens=[W_(.6, 2.2, 1, 2.2, back='win_shoji')], **k); wall(m, (x1 - 4.2, za), (x1, za), f, h, opens=[W_(.7, 3.5, .5, 2.35, n=4, back='win_shoji')], **k); foundation(m, x1 - 4.2, x1, z1, za, f)
    gable_roof(m, 0, 0, W, D, h, .45, .75, .6, c=R, wtint=T); gable_roof(m, x1 - 2.1, (0 + za) / 2 + .2, 4.2, za - .4, h, .45, .7, .5, c=R, axis='z', wtint=T, oni=True)
    shinkabe(m, x0, x1 - 4.2, z1, f, h, [.05, 4.3, 7.75], 1, rails=(h - .08,)); shinkabe(m, x1 - 4.2, x1, za, f, h, [.05, 4.15], 1, rails=(h - .08,)); m.box(x0 + 6.1, .1, z1 + .6, 2.4, .2, 1.1, 'granite'); m.COLc(x0 + 6.1, .1, z1 + .6, 2.4, .2, 1.1); ac_unit(m, x0 + 4.4, z1 + .4); lpg(m, x1 + .28, -1.6, PI / 2); meter(m, x1, 1.8, -.4, PI / 2); m.COL(x0, x1, 0, h, z0, z1); m.COL(x1 - 4.2, x1, 0, h, z1, za); m.bx(x0 + .5, x0 + 3.7, .36, .42, z1, z1 + .5, 'wplank'); posts(m, (x0 + .6, x0 + 2.1, x0 + 3.6), z1 + .43, 0, .37, .08); downspout(m, x0 - .5, z1 + .75, 2.5, z1 + .07)
def back_room(m, x0, x1, z0, z1, F):
    """裏側の部屋(入れないが窓から見える): 板の間・じゅうたん・寝台・箪笥・机"""
    m.poly([(x0, F, z1), (x1, F, z1), (x1, F, z0), (x0, F, z0)], 'wplank', u=(1, 0, 0), c=(1.0, .82, .70)); m.poly([(x0, 3.3, z0), (x1, 3.3, z0), (x1, 3.3, z1), (x0, 3.3, z1)], 'flat', c=(.90, .87, .80))
    wall(m, (1.2, z1), (1.2, z0), F, 3.3, ext='flat', inn='flat', tint=(.88, .84, .75), itint=(.88, .84, .75), th=.12, lod=False, col=False); m.cellq((-7.4, F + .01, z1 - .5), (-2.6, F + .01, z1 - .5), (-2.6, F + .01, z0 + .6), (-7.4, F + .01, z0 + .6), 'rug')
    with m.part('INT_back', (0, 0, 0)):
        for x in (-6.1, -3.9):      # 寝台2つ
            m.box(x, F + .20, -3.2, 1.10, .22, 2.0, 'beam', c=(.72, .5, .4), bev=.015); m.box(x, F + .42, -3.2, 1.06, .22, 1.96, 'flat' if False else 'paint', c=(.93, .92, .88), bev=.05, cells={'+y': 'cloth_beige', '+z': 'cloth_beige', '+x': 'cloth_beige', '-x': 'cloth_beige'}); m.box(x, F + .55, -2.42, .72, .13, .38, 'paint', c=(.96, .95, .92), bev=.05); m.box(x, F + .62, -2.10, 1.16, 1.0, .06, 'beam', c=(.72, .5, .4), bev=.015)
        m.box(-5.0, F + .28, -2.3, .5, .56, .42, 'beam', c=(.72, .5, .4), bev=.01); m.lathe([(.07, 0), (.02, .03), (.015, .24), (.13, .25), (.08, .44)], -5.0, F + .56, -2.3, 16, mat='M_paint', c=(.86, .74, .52))
        with m.at(-9.1, F, -3.6, PI / 2): tansu(m, 1.2, 1.5, .46)
        with m.at(-1.2, F, -2.1, PI): desk(m, 1.2, .6, (.42, .28, .20))
        with m.at(5.2, F, -2.1, PI): tansu(m, 1.4, 1.2, .46)
        def pic(x, y, w, h, c):     # 部屋の表側の壁(-Z向き)の額
            with m.at(x, y, z1 - .03, PI): m.box(0, 0, 0, w + .12, h + .12, .04, mat='M_metal', c=(.62, .46, .20), bev=.012); m.cellq((-w / 2, -h / 2, .022), (w / 2, -h / 2, .022), (w / 2, h / 2, .022), (-w / 2, h / 2, .022), c)
        pic(-8.2, 1.95, 1.1, .82, 'painting'); pic(.35, 1.95, .60, .84, 'painting2'); pic(6.9, 1.95, 1.0, .75, 'painting')
        with m.at(-1.2, F, -2.72): chair(m, (.30, .16, .12))
        with m.at(-1.9, F, z0 + .52): sofa(m, 1.8, (.62, .66, .60))
        m.box(-1.9, F + .38, z0 + 1.45, .95, .04, .50, 'beam', c=(.72, .5, .4), bev=.01); [m.box(-1.9 + a, F + .18, z0 + 1.45 + b, .045, .36, .045, 'beam', c=(.72, .5, .4)) for a in (-.42, .42) for b in (-.2, .2)]; yunomi(m, -1.7, F + .40, z0 + 1.42); newspaper(m, -2.15, F + .405, z0 + 1.46)
        m.lathe([(.14, 0), (.15, .02), (.02, .035), (.015, 1.38)], -.62, F, z0 + .42, 14, mat='M_metal', c=(.62, .46, .20)); m.lathe([(.21, 0), (.13, .25)], -.62, F + 1.36, z0 + .42, 18, mat='M_paint', c=(.90, .80, .58))
        m.cellq((3.4, F + .01, z1 - .9), (8.2, F + .01, z1 - .9), (8.2, F + .01, z0 + .6), (3.4, F + .01, z0 + .6), 'rug')
        with m.at(8.6, F, -4.0, -PI / 2): sofa(m, 1.9, (.95, .93, .9))
        m.box(6.7, F + .40, -4.0, .8, .04, .8, 'beam', c=(.72, .5, .4), bev=.01); m.lathe([(.22, 0), (.22, .02), (.04, .05), (.035, .38)], 6.7, F, -4.0, 14, 'beam', c=(.72, .5, .4))
        with m.at(3.0, F, -2.1, PI): m.box(0, 1.0, 0, 1.3, 2.0, .5, 'beam', c=(.68, .48, .38), bev=.01); m.box(0, 1.0, .26, .012, 1.8, .01, 'rubber'); [m.box(q * .07, 1.0, .27, .02, .16, .02, 'galva', c=(1, .85, .5)) for q in (1, -1)]
@B('villa', 'villa', 'enterable')
def villa(m):
    X0, X1, Z0, Z1 = -10, 10, -6.5, 6.5; H1 = 3.6; H2 = 6.9; F = .3; WH = (1.06, 1.05, 1.03); m.aodist = 2; m.aomin = .4; g = SILVER; BK = (.16, .16, .17); IW = (.93, .89, .81); k = dict(tint=WH, inn='flat', itint=IW, th=.2); al = dict(c=(.2, .2, .21), sill=False)
    # 居間 x -9.8..3, z -1.5..6.3 / 玄関ホール x 3..10
    wall(m, (X0, Z1), (X1, Z1), 0, H1, opens=[W_(1.2, 5.4, F, 2.9, n=4, back=None, **al), W_(6.2, 10.4, F, 2.9, n=4, back=None, **al), W_(13.6, 16.0, F, 2.75, 'none')], **k); wall(m, (X1, Z1), (X1, Z0), 0, H1, opens=[W_(2, 4, .9, 2.7, back=None, **al), W_(8.4, 11, 1.0, 2.6, back='win_lace', **al)], **k); wall(m, (X1, Z0), (X0, Z0), 0, H1, lod=False, opens=[W_(2, 4.4, 1.0, 2.6, back='win_dark', **al), W_(8, 10.4, 1.0, 2.6, **al), W_(14, 17, 1.0, 2.6, back='win_curtain2', **al)], **k); wall(m, (X0, Z0), (X0, Z1), 0, H1, opens=[W_(7.0, 10.6, .8, 2.7, n=2, back=None, **al)], **k)
    zb = -1.5; wall(m, (X0 + .2, zb), (X1 - .2, zb), F, H1, ext='flat', tint=(.90, .85, .75), inn='flat', th=.15, lod=False); m.COL(X0, X1, 0, H1, Z0, zb - .4); wall(m, (3, Z1 - .2), (3, zb), F, H1, ext='flat', tint=IW, inn='flat', itint=IW, th=.15, lod=False, opens=[W_(2.2, 5.4, F, 2.75, 'none')])
    m.poly([(X0, F, Z1 - .2), (3, F, Z1 - .2), (3, F, zb), (X0, F, zb)], 'wplank', u=(1, 0, 0), c=(1.1, .95, .85)); [m.plain([(3 + i * .875, F, zb + (j + 1) * .8889), (3 + (i + 1) * .875, F, zb + (j + 1) * .8889), (3 + (i + 1) * .875, F, zb + j * .8889), (3 + i * .875, F, zb + j * .8889)], 'M_paint', _j(m, (.70, .63, .52) if (i + j) % 2 else (.80, .75, .66), .035)) for i in range(8) for j in range(9)]; m.poly([(X0, 3.3, zb), (X1, 3.3, zb), (X1, 3.3, Z1), (X0, 3.3, Z1)], 'flat', c=(.90, .87, .80)); back_room(m, X0 + .2, X1 - .2, Z0 + .2, zb - .15, F); m.COL(X0, X1, 0, F, zb, Z1)
    # 二階とベランダ
    xa, xb, za, zc = -10, 6.5, -6.5, 4.2; k2 = dict(tint=WH, th=.2); wall(m, (xa, zc), (xb, zc), H1, H2, opens=[W_(1.2, 5.2, H1 + .25, 6.2, n=4, back='win_lace', **al), W_(7, 9, H1 + .9, 6.2, back='win_curtain', **al), W_(11.5, 15, H1 + .25, 6.2, n=4, back='win_lace', **al)], **k2); wall(m, (xb, zc), (xb, za), H1, H2, lod=False, opens=[W_(3, 5.4, H1 + .9, 6.1, **al)], **k2); wall(m, (xb, za), (xa, za), H1, H2, lod=False, opens=[W_(2, 4.6, H1 + .9, 6.1, back='win_dark', **al), W_(9, 11.6, H1 + .9, 6.1, **al)], **k2); wall(m, (xa, za), (xa, zc), H1, H2, lod=False, opens=[W_(4, 7, H1 + .9, 6.1, **al)], **k2); m.COL(xa, xb, H1, H2, za, zc)
    m.bx(X0 - .35, X1 + .35, H1 - .05, H1 + .2, Z0 - .35, Z1 + .5, 'plaster', c=WH); m.COL(X0 - .35, X1 + .35, H1 - .1, H1 + .2, Z0 - .35, Z1 + .5)
    m.bx(xa - .5, xb + .5, H2, H2 + .22, za - .5, zc + .7, 'plaster', c=WH); m.COL(xa - .5, xb + .5, H2, H2 + .25, za - .5, zc + .7)
    with m.lod1(): m.bx(xa, xb, H1, H2, za, zc - .02, 'plaster', c=WH, skip='+y-y+z'); m.poly([(X1, 0, Z0), (X0, 0, Z0), (X0, H1, Z0), (X1, H1, Z0)], 'plaster', c=WH); m.bx(X0 - .35, X1 + .35, H1 - .05, H1 + .2, Z0 - .35, Z1 + .5, 'plaster', c=WH); m.bx(xa - .5, xb + .5, H2, H2 + .22, za - .5, zc + .7, 'plaster', c=WH); m.bx(6.8, 9.2, H1, H1 + .3, Z1, Z1 + 3.4, 'plaster', c=WH)
    # ガラス手すり
    for (a, b, c, d) in ((X0, Z1 + .3, X1, Z1 + .3), (X1 + .15, Z1 + .3, X1 + .15, zc - 1)):
        n = int(math.hypot(c - a, d - b) / 1.6)
        for i in range(n + 1): x = a + (c - a) * i / n; z = b + (d - b) * i / n; m.box(x, H1 + .7, z, .05, 1.0, .05, 'galva', skip='-y')
        m.plain([(a, H1 + .25, b), (c, H1 + .25, d), (c, H1 + 1.1, d), (a, H1 + 1.1, b)], 'M_glass'); m.tube([(a, H1 + 1.2, b), (c, H1 + 1.2, d)], .035, 6, 'galva'); 
    # 車寄せ: 円柱
    m.bx(2.6, 7.2, 3.55, 3.95, Z1, Z1 + 3.6, 'plaster', c=WH); m.COL(2.6, 7.2, 3.5, 4, Z1, Z1 + 3.6)
    for x in (3.0, 6.8): m.lathe([(.32, F - .1), (.32, .5), (.24, .55), (.21, .6), (.19, 3.2), (.24, 3.3), (.3, 3.4), (.3, 3.56)], x, 0, Z1 + 3.1, 14, 'plaster', c=WH); m.COLc(x, 1.8, Z1 + 3.1, .45, 3.6, .45)
    for i in range(2): m.bx(2.2 + i * .3, 7.6 - i * .3, 0, F * (i + 1) / 2, Z1, Z1 + 4.2 - i * .4, 'tile', c=(1, .97, .92), skip='-y-z'); m.COL(2.2 + i * .3, 7.6 - i * .3, 0, F * (i + 1) / 2, Z1, Z1 + 4.2 - i * .4)
    # 玄関扉(蝶番)
    with door_node(m, 'main', 3.62, F, Z1 - .1, 0, hinge=-95): m.box(3.62 + .59, F + 1.21, Z1 - .1, 1.16, 2.42, .07, 'beam', c=(.8, .55, .42), bev=.01); m.tube([(4.68, 1.0, Z1 - .03), (4.68, 1.0, Z1 + .03), (4.68, 1.8, Z1 + .03), (4.68, 1.8, Z1 - .03)], .018, 6, 'galva', c=(1, .85, .5)); [m.box(4.21, F + .65 + i * 1.15, Z1 - .06, .7, .8, .03, 'beam', c=(.9, .62, .48), skip='-z') for i in (0, 1)]
    with door_node(m, 'main2', 5.98, F, Z1 - .1, 0, hinge=95): m.box(5.98 - .59, F + 1.21, Z1 - .1, 1.16, 2.42, .07, 'beam', c=(.8, .55, .42), bev=.01); m.tube([(4.92, 1.0, Z1 - .03), (4.92, 1.0, Z1 + .03), (4.92, 1.8, Z1 + .03), (4.92, 1.8, Z1 - .03)], .018, 6, 'galva', c=(1, .85, .5)); [m.box(5.39, F + .65 + i * 1.15, Z1 - .06, .7, .8, .03, 'beam', c=(.9, .62, .48), skip='-z') for i in (0, 1)]
    with m.part('INT_living', (0, 0, 0)):
        m.cellq((-7.6, F + .01, 4.2), (-2.6, F + .01, 4.2), (-2.6, F + .01, .4), (-7.6, F + .01, .4), 'rug')
        with m.at(-5.1, F, .1): sofa(m, 2.6, (.95, .93, .9))
        with m.at(-8.2, F, 2.3, PI / 2): sofa(m, 1.9, (.95, .93, .9))
        m.box(-5.1, F + .36, 2.3, 1.5, .05, .8, 'beam', c=(.7, .5, .4), bev=.01); [m.box(-5.1 + a, F + .17, 2.3 + b, .06, .34, .06, 'galva', c=(1, .85, .5)) for a in (-.65, .65) for b in (-.32, .32)]
        m.box(1.0, F + .25, zb + .3, 2.6, .5, .45, 'beam', c=(.55, .4, .34), bev=.01); m.box(-9.2, F + .45, -.9, .7, .9, .5, 'beam', c=(1, .8, .6), bev=.02); m.box(2.55, F + .45, 5.4, .5, .9, .5, 'granite', c=(1.3, 1.3, 1.3), bev=.02)
        # 暖炉
        m.bx(-1.9, -.1, F, F + 1.2, zb + .0, zb + .35, 'granite', c=(1.35, 1.33, 1.3)); m.bx(-2.05, .05, F + 1.2, F + 1.3, zb, zb + .45, 'granite', c=(1.4, 1.38, 1.35)); m.bx(-1.5, -.5, F, F + .8, zb + .34, zb + .36, 'rubber', c=(.5, .5, .5))
        for i in range(3): m.lathe([(.0, 0), (.25 - i * .0, .02), (.0, .3)], -5.1 + [-.5, .5, 0][i], 2.7, 2.3 + [.3, .3, -.5][i], 20, mat='M_paint', c=(1.2, 1.1, .8)); m.tube([(-5.1 + [-.5, .5, 0][i], 2.95, 2.3 + [.3, .3, -.5][i]), (-5.1, 3.3, 2.3)], .012, 4, 'galva', c=(1, .85, .5))
        for x, z in ((-9.3, 5.6), (9.2, 5.6)): m.lathe([(.18, 0), (.25, .45), (.27, .46), (.22, .46), (0, .4)], x, F, z, 16, mat='M_paint', c=(1, 1, 1)); [m.sphere(x + a, F + b, z + d, .28, 7, 5, mat='M_plastic', c=(.16, .32, .12)) for a, b, d in ((0, .8, 0), (.12, 1.15, .05), (-.1, 1.4, -.05))]
        # 階段: 天井の開口まで続く。側桁と手すりつき
        for i in range(15): m.bx(7.84, 9.8, F + i * .2 + .14, F + (i + 1) * .2, 3.0 - i * .28, 3.0 - i * .28 + .32, 'wplank', c=(.8, .68, .58))
        for x in (7.8, 9.76): q = [(x, F, 3.4), (x, F + .28, 3.4), (x, 3.3, -1.0), (x, 2.95, -1.0)]; [m.poly([(px + d, y, z) for px, y, z in (q if d else q[::-1])], 'beam', u=(0, .6, -.8), c=(.8, .6, .5)) for d in (0, .05)]
        m.tube([(7.82, F + .95, 3.3), (7.82, 3.28, .15)], .025, 6, 'galva', c=(1, .85, .5)); [m.tube([(7.82, F + .1 + i * .4, 3.2 - i * .56), (7.82, F + .97 + i * .4, 3.2 - i * .56)], .012, 5, 'galva', c=(1, .85, .5)) for i in range(5)]
        m.plain([(7.7, 3.295, -1.45), (9.8, 3.295, -1.45), (9.8, 3.295, .9), (7.7, 3.295, .9)], 'M_plastic', (.05, .045, .04)); [m.bx(x0_, x1_, 3.2, 3.3, z0_, z1_, 'beam', c=(.8, .6, .5)) for x0_, x1_, z0_, z1_ in ((7.6, 7.7, -1.5, .98), (7.6, 9.8, .9, .98))]
        # 巾木・額・カーテン・ホールの丸敷物
        for x0_, x1_ in ((-9.8, -2.1), (.1, 2.85), (3.05, 7.7)): m.bx(x0_, x1_, F, F + .14, zb, zb + .025, 'beam', c=(.8, .6, .5), skip='-y-z')
        for x, y, w, h, c in ((-8.0, 1.95, .9, 1.15, 'kakejiku'), (4.6, 1.9, 1.3, .95, 'painting')): m.box(x, y, zb + .03, w + .14, h + .14, .05, 'galva', c=(1, .82, .42), bev=.015); m.cellq((x - w / 2, y - h / 2, zb + .062), (x + w / 2, y - h / 2, zb + .062), (x + w / 2, y + h / 2, zb + .062), (x - w / 2, y + h / 2, zb + .062), c)
        for x, w in ((X0 + 1.0, .5), (X0 + 5.2, .75), (X0 + 10.2, .45)):
            for i in range(int(w / .11)): xx = x + i * .11; m.plain([(xx, F + .02, Z1 - .30), (xx, 3.2, Z1 - .30), (xx + .055, 3.2, Z1 - .36), (xx + .055, F + .02, Z1 - .36)], 'M_plastic', (.40, .07, .09)); m.plain([(xx + .055, F + .02, Z1 - .36), (xx + .055, 3.2, Z1 - .36), (xx + .11, 3.2, Z1 - .30), (xx + .11, F + .02, Z1 - .30)], 'M_plastic', (.30, .05, .07))
        m.tube([(X0 + .7, 3.2, Z1 - .33), (2.9, 3.2, Z1 - .33)], .02, 6, 'galva', c=(1, .85, .5)); m.cellq((4.0, F + .008, 5.4), (7.0, F + .008, 5.4), (7.0, F + .008, 3.0), (4.0, F + .008, 3.0), 'rug')
    for x, z, w, d, h in ((-5.1, .1, 2.6, .85, .5), (-8.2, 2.3, .85, 1.9, .5), (-5.1, 2.3, 1.5, .8, .4), (1.0, zb + .3, 2.6, .45, .5), (-9.2, -.9, .7, .5, .9), (2.55, 5.4, .5, .5, .9), (-1, zb + .2, 2, .4, 1.3)): m.COLc(x, F + h / 2, z, w, h, d)
    m.COLM([(7.8, F, 3.42), (9.8, F, 3.42), (9.8, 3.25, -1.05), (7.8, F, 3.42), (9.8, 3.25, -1.05), (7.8, 3.25, -1.05)]); m.COL(7.8, 9.8, F, F + 1.5, zb, .9)
    for n, x, y, z, r in (('vase', 2.55, F + .9, 5.4, 0), ('painting', -5.1, F + 1.35, zb + .06, 0), ('tv', 1.0, F + .5, zb + .3, 0), ('tea_set', -5.1, F + .39, 2.3, 0), ('goldbar', -9.2, F + .9, -.9, .3), ('safe', 8.8, F, -.9, -PI / 2)): m.EMP('SPAWN_loot_' + n, x, y, z, r, loot=n)
    m.EMP('LIGHT_living', -5, 2.8, 2.3); m.EMP('LIGHT_hall', 6, 2.9, 2); m.EMP('LIGHT_porch', 4.8, 3.3, Z1 + 2); m.EMP('SPAWN_guard', 5, F, 3.5); m.EMP('SPAWN_owner', -4, F, 1.2)
@B('house_e', 'house')
def house_e(m):
    # 茅葺きにトタンをかぶせた古民家: 急勾配の寄棟+煙出し、下屋は瓦。板壁と漆喰
    W, D, h = 11.6, 7.6, 2.9; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; f = .35; k = dict(koshi=(1.5, 'shitami')); RC = hexc('#8a4a38'); m.rng = np.random.default_rng(5); foundation(m, x0, x1, z0, z1, f, 'ashlar')
    wall(m, (x0, z1), (x1, z1), f, h, opens=[W_(.8, 5.6, .5, 2.35, n=4, back='win_shoji', kind='wood', band='beam', grid=(0, 3)), W_(6.6, 8.6, .4, 2.4, 'door', grid=(4, 2), back='win_dark'), W_(9.4, 10.9, 1.1, 2.1, 'wood', back='win_lace', grid=(1, 1), band='beam')], **k)
    wall(m, (x1, z1), (x1, z0), f, h, opens=[W_(1.6, 3.2, 1.1, 2.1, back='win_dark'), W_(5, 6.2, 1.3, 2.1, back='win_lace')], **k); wall(m, (x1, z0), (x0, z0), f, h, opens=[W_(1.6, 2.8, .4, 2.2, 'steel', c=(.62, .56, .48)), W_(6.4, 8.2, 1.1, 2.1, back='win_dark')], **k); wall(m, (x0, z0), (x0, z1), f, h, opens=[W_(3, 4.8, 1.0, 2.1, back='win_shoji')], **k)
    shinkabe(m, x0, x1, z1, f, h, [.06, .7, 3.2, 5.7, 6.5, 8.7, W - .06], 1, .14, rails=(h - .08,)); shinkabe(m, x0, x1, z0, f, h, [.06, 3.0, 6.2, 8.4, W - .06], -1, .13, rails=(h - .08,))
    # 下屋(瓦)の庇をぐるりと
    w2, d2 = W - 1.7, D - 1.7; pt = .42; o = .95; ye = 2.62
    for sg in (1, -1):
        hw = W / 2 + o; R = D / 2 + o; r = R - d2 / 2; L = r * math.hypot(1, pt); slope(m, (0, ye, sg * R), (sg, 0, 0), (0, pt, -sg), L, pw((0, -hw), (L, -w2 / 2)), pw((0, hw), (L, w2 / 2)), 'kawara', (.92, .9, .88), o, rafters=.9)
        rx = hw - w2 / 2; L2 = math.hypot(rx, r * pt); slope(m, (sg * hw, ye, 0), (0, 0, -sg), (-sg, r * pt / rx, 0), L2, pw((0, -R), (L2, -d2 / 2)), pw((0, R), (L2, d2 / 2)), 'kawara', (.92, .9, .88), o, rafters=.9)
        for sz in (1, -1): ridge(m, (sg * hw, ye + .02, sz * R), (sg * w2 / 2, ye + r * pt + .02, sz * d2 / 2), (.92, .9, .88), .13, .22, (True, False), lod=False)
    # 大屋根(トタン)。わずかに反らせ、継ぎ目の桟を立てる
    yb = ye + r * pt - .05; ht = 3.35; xr = w2 / 2 - 2.3; a, b = w2 / 2 + .5, d2 / 2 + .5; ym = yb + ht * .46; ka = .50
    def sk(t): return a + (xr - a) * t, b * (1 - t)
    lv = [(0, yb), (.43, yb + ht * .40), (1, yb + ht)]
    for (t0, y0), (t1, y1) in zip(lv[:-1], lv[1:]):
        (xa, za), (xb, zb_) = sk(t0), sk(t1)
        for sg in (1, -1):
            for q, u in (([(-xa * sg, y0, za * sg), (xa * sg, y0, za * sg), (xb * sg, y1, zb_ * sg), (-xb * sg, y1, zb_ * sg)], (1, 0, 0)), ([(sg * xa, y0, sg * za), (sg * xa, y0, -sg * za), (sg * xb, y1, -sg * zb_), (sg * xb, y1, sg * zb_)], (0, 0, 1))):
                q = [p for i, p in enumerate(q) if np.linalg.norm(V(p) - V(q[i - 1])) > .02]; m.poly(q, 'tin', u=u, c=RC); m.COLM([q[0], q[1], q[2]] + ([q[0], q[2], q[3]] if len(q) > 3 else []))
                with m.lod1(): m.poly(q, 'tin', u=u, c=RC)
    m.poly([(-a, yb, b), (a, yb, b), (a, yb, -b), (-a, yb, -b)][::-1], 'beam', c=(.6, .55, .5))
    for sg in (1, -1):
        for sz in (1, -1): m.tube([(sg * sk(t)[0], y + .03, sz * sk(t)[1]) for t, y in lv], .07, 5, 'paint', c=tuple(v * .8 for v in RC), caps=False)
        for i in range(-3, 4): x = i * 1.25; m.tube([(x * (sk(t)[0] / a) if abs(x) > xr else x, y + .02, sg * sk(t)[1]) for t, y in lv], .028, 4, 'paint', c=tuple(v * .85 for v in RC), caps=False)
    yt = yb + ht; m.box(0, yt + .04, 0, 2 * xr + .7, .22, .6, 'paint', c=tuple(v * .75 for v in RC), bev=.05); [m.box(x, yt + .2, 0, .16, .16, 1.0, 'beam') for x in np.linspace(-xr, xr, 5)]
    # 煙出しの小屋根
    m.bx(-1.1, 1.1, yt + .1, yt + .62, -.32, .32, 'shitami', skip='-y'); [m.poly([(-1.35 * s, yt + .58, .55 * s), (1.35 * s, yt + .58, .55 * s), (1.35 * s, yt + .92, 0), (-1.35 * s, yt + .92, 0)], 'tin', u=(1, 0, 0), c=RC) for s in (1, -1)]; [m.poly([(s * 1.1, yt + .6, .32 * s), (s * 1.1, yt + .6, -.32 * s), (s * 1.1, yt + .9, 0)], 'shitami') for s in (1, -1)]
    # 縁側、沓脱石、薪、付属物
    m.bx(x0 + .6, x0 + 5.8, .40, .46, z1, z1 + .75, 'wplank', c=(.8, .74, .68)); posts(m, [x0 + .7 + i * 1.65 for i in range(4)], z1 + .66, 0, .41, .1); m.COL(x0 + .6, x0 + 5.8, 0, .46, z1, z1 + .75); m.box(x0 + 3.2, .11, z1 + 1.1, 1.2, .22, .45, 'granite', bev=.04); m.box(x0 + 7.6, .09, z1 + .55, 2.5, .18, 1.0, 'granite'); m.COLc(x0 + 7.6, .09, z1 + .55, 2.5, .18, 1.0)
    r = m.rng
    for i in range(3):
        for j in range(8 - i): x = x1 - 2.4 + (j + i * .5) * .24; m.tube([(x, .13 + i * .2, z0 - .75), (x, .13 + i * .2, z0 - .25)], .115 + r.uniform(-.02, .01), 6, 'beam', c=(1.5 + r.uniform(-.2, .3), 1.35, 1.1))
    m.COLc(x1 - 1.5, .35, z0 - .5, 2.1, .7, .55); lpg(m, x1 + .3, -1.4, PI / 2); meter(m, x1, 1.8, 1.2, PI / 2); downspout(m, x1 + .85, z1 + .85, 2.5, z1 + .08); m.COL(x0, x1, 0, h, z0, z1)
@B('house_f', 'house')
def house_f(m):
    # 増築を重ねた昭和の平屋: 色あせた赤トタン+波板の縁側サンルーム、緑のモルタル壁
    W, D, h = 9.4, 6.6, 2.8; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; f = .35; T = hexc('#b9c2ac'); RC = hexc('#a8604c'); k = dict(tint=T, koshi=(.9, 'cblock')); foundation(m, x0, x1, z0, z1, f)
    wall(m, (x0, z1), (x1, z1), f, h, opens=[W_(.5, 4.3, .45, 2.35, n=4, c=SILVER, back='win_curtain'), W_(5.0, 6.7, .4, 2.35, 'door', back='win_lace', grid=(3, 1), c=(1.2, 1, .85)), W_(7.3, 8.8, 1.0, 2.1, c=SILVER, back='win_curtain2')], **k); wall(m, (x1, z1), (x1, z0), f, h, opens=[W_(.9, 2.5, 1.0, 2.1, c=SILVER), W_(4.2, 5.4, 1.2, 2.1, c=SILVER, back='win_dark')], **k); wall(m, (x1, z0), (x0, z0), f, h, opens=[W_(1.2, 2.8, 1.0, 2.1, c=SILVER, back='win_dark'), W_(5.4, 7.0, 1.0, 2.1, c=SILVER)], **k); wall(m, (x0, z0), (x0, z1), f, h, opens=[W_(2.2, 3.8, 1.0, 2.1, c=SILVER)], **k)
    m.gutc = (.72, .7, .64); hip_roof(m, 0, 0, W, D, h, .40, .65, 'tin', RC, rafters=0)
    cs = 1 / math.hypot(1, .4); R = D / 2 + .65; hw = W / 2 + .65; ye = h - .65 * .4 + .15
    for i in range(-10, 11):     # 瓦棒
        x = i * .455; t = min(1, (hw - abs(x)) / R)
        if t > .06: [m.tube([(x, ye, s * R), (x, ye + R * t * .4, s * R * (1 - t))], .022, 4, 'paint', c=tuple(v * .9 for v in RC), caps=False) for s in (1, -1)]
    for i in range(-6, 7):
        z = i * .455; t = min(1, (R - abs(z)) / R)
        if t > .06: [m.tube([(s * hw, ye, z), (s * (hw - R * t), ye + R * t * .4, z)], .022, 4, 'paint', c=tuple(v * .9 for v in RC), caps=False) for s in (1, -1)]
    # 物干し場の波板屋根
    shed_roof(m, x0 + .2, x0 + 4.6, z1, z1 + 2.0, 2.62, 2.25, 'tin', (.98, 1.0, .92), .03); posts(m, (x0 + .35, x0 + 2.4, x0 + 4.45), z1 + 1.85, 0, 2.28, .07, 'galva', col=True); m.bx(x0 + .2, x0 + 4.6, 0, .14, z1, z1 + 1.95, 'concrete', skip='-y'); m.COL(x0 + .2, x0 + 4.6, 0, .14, z1, z1 + 1.95); m.tube([(x0 + .3, 1.95, z1 + 1.5), (x0 + 4.5, 1.95, z1 + 1.5)], .015, 5, 'galva')
    [m.cellq((x, 1.2, z1 + 1.5), (x + w, 1.2, z1 + 1.5), (x + w, 1.94, z1 + 1.5), (x, 1.94, z1 + 1.5), c) for x, w, c in ()]
    # 風呂場の増築と煙突
    m.bx(x0 - 1.9, x0, 0, 2.2, -2.6, .2, 'tin', c=hexc('#8fa0a6'), skip='+x-y'); m.COL(x0 - 1.9, x0, 0, 2.3, -2.6, .2)
    q = [(x0 - 2.1, 2.2, .35), (x0 + .02, 2.55, .35), (x0 + .02, 2.55, -2.75), (x0 - 2.1, 2.2, -2.75)]; m.poly(q, 'tin', u=(0, 0, 1), c=(.8, .76, .7)); m.poly([V(p) - V(0, .05, 0) for p in q][::-1], 'paint', c=(.5, .48, .45)); m.cellq((x0 - 1.5, 1.2, .205), (x0 - .7, 1.2, .205), (x0 - .7, 1.8, .205), (x0 - 1.5, 1.8, .205), 'win_lace', mat='M_window')
    with m.lod1(): m.bx(x0 - 1.9, x0, 0, 2.35, -2.6, .2, 'tin', c=hexc('#8fa0a6'), skip='+x-y')
    m.tube([(x0 - 1.4, 1.4, -2.75), (x0 - 1.4, 3.5, -2.75)], .06, 7, 'galva'); m.lathe([(.13, 0), (.02, .12)], x0 - 1.4, 3.5, -2.75, 8, 'galva')
    m.box(x0 + 5.85, .09, z1 + .5, 1.9, .18, .9, 'concrete'); m.COLc(x0 + 5.85, .09, z1 + .5, 1.9, .18, .9); shed_roof(m, x0 + 4.9, x0 + 6.8, z1, z1 + .95, 2.7, 2.5, 'tin', (.9, .88, .8), .04); ac_unit(m, x1 - 1.2, z1 + .35); lpg(m, x1 + .28, -2.2, PI / 2); meter(m, x1, 1.8, .4, PI / 2); m.COL(x0, x1, 0, h, z0, z1)
    m.box(-1.2, h + 1.05, -2.2, .06, 1.9, .06, 'galva'); [m.box(-1.2, h + 1.5 + i * .14, -2.2, .7 - i * .1, .02, .02, 'galva') for i in range(3)]
@B('kura', 'storehouse')
def kura(m):
    # 土蔵: 白漆喰となまこ壁、置き屋根、観音扉
    W, D, h = 5.2, 6.4, 4.6; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; k = dict(tint=(1.03, 1.02, 1.0), koshi=(1.5, 'slate'), kcolor=(.8, .82, .86)); foundation(m, x0, x1, z0, z1, .35, 'ashlar')
    wall(m, (x0, z1), (x1, z1), .35, h, opens=[W_(1.7, 3.5, .4, 2.35, 'panel', back='win_dark'), W_(2.15, 3.05, 3.2, 3.9, 'panel', back='win_dark', fr=0)], **k); wall(m, (x1, z1), (x1, z0), .35, h, opens=[W_(2.8, 3.5, 3.1, 3.8, 'panel', back='win_dark', fr=0)], **k); wall(m, (x1, z0), (x0, z0), .35, h, **k); wall(m, (x0, z0), (x0, z1), .35, h, opens=[W_(2.8, 3.5, 3.1, 3.8, 'panel', back='win_dark', fr=0)], **k)
    for sx, z, w, n in ((0, z1, W, 9), (0, z0, W, 9)):     # なまこ壁の目地
        sg = 1 if z > 0 else -1
        for i in range(n):
            a = -w / 2 + w * i / n; b = a + w / n
            if z > 0 and b > x0 + 1.6 and a < x0 + 3.6: continue
            for s in (1, -1): p, q = V(a if s > 0 else b, .42, z + sg * .015), V(b if s > 0 else a, 1.46, z + sg * .015); t = V(.035, 0, 0); m.poly([p - t, p + t, q + t, q - t][::sg], 'plaster', u=(1, 0, 0), c=(1, .99, .96))
    for sg in (1, -1):
        for i in range(11):
            a = z0 + D * i / 11; b = a + D / 11
            for s in (1, -1): p, q = V(sg * (x1 + .015), .42, a if s > 0 else b), V(sg * (x1 + .015), 1.46, b if s > 0 else a); t = V(0, 0, .035); m.poly([p - t, p + t, q + t, q - t][::-sg], 'plaster', u=(0, 0, 1), c=(1, .99, .96))
    m.bx(x0 - .04, x1 + .04, 1.46, 1.56, z0 - .04, z1 + .04, 'plaster', skip='-y') if False else [m.bx(a, b, 1.46, 1.56, c, d, 'plaster', c=(1, .99, .96)) for a, b, c, d in ((x0 - .03, x0 + 1.6, z1, z1 + .05), (x0 + 3.6, x1 + .03, z1, z1 + .05), (x0 - .03, x1 + .03, z0 - .05, z0), (x1, x1 + .05, z0, z1), (x0 - .05, x0, z0, z1))]
    # 観音扉(開き)と窓の土扉
    for s in (1, -1): m.box(s * 1.35 - .0, 1.4, z1 + .16, .85, 2.0, .16, 'plaster', c=(1.02, 1.01, .99), bev=.03); m.box(s * 1.35, 1.4, z1 + .25, .5, 1.6, .03, 'rubber', c=(1.3, 1.3, 1.35)); m.box(s * .72, 3.55, z1 + .1, .42, .72, .1, 'plaster', bev=.02)
    m.bx(-1.1, 1.1, 2.4, 2.62, z1, z1 + .12, 'plaster'); m.box(0, .15, z1 + .6, 2.3, .3, 1.0, 'granite', bev=.03); m.COLc(0, .15, z1 + .6, 2.3, .3, 1.0)
    m.bx(x0 - .1, x1 + .1, h - .18, h + .06, z0 - .1, z1 + .1, 'plaster', c=(.98, .97, .94)); gable_roof(m, 0, 0, W, D, h + .1, .52, .65, .6, axis='z', rafters=.9, gutter=False); m.lathe([(0, 0), (.24, .02), (.24, .05), (0, .06)], 0, 5.35, z1 + .02, 12, 'plaster', axis='z'); m.cellq((-.18, 5.17, z1 + .09), (.18, 5.17, z1 + .09), (.18, 5.53, z1 + .09), (-.18, 5.53, z1 + .09), 'win_dark') if False else None; shed_roof(m, -1.5, 1.5, z1, z1 + 1.2, 3.05, 2.65, 'kawara', side=.15); posts(m, (-1.5, 1.5), z1 + 1.05, 0, 2.7, .12, col=True); m.COL(x0, x1, 0, h, z0, z1)
