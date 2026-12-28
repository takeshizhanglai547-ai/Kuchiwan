from houses import *
from bfurn import _j
def rail(m, x0, x1, z, y, h=1.0, n=None, band='galva', c=None, r=.022):
    n = n or max(1, int(abs(x1 - x0) / 1.8)); [m.box(x0 + (x1 - x0) * i / n, y + h / 2, z, .045, h, .045, band, c=c, skip='-y') for i in range(n + 1)]; [m.bx(min(x0, x1), max(x0, x1), y + h * q - .02, y + h * q + .02, z - .02, z + .02, band, c=c) for q in (.45, 1)]
@B('koban', 'police')
def koban(m):
    m.kstep = 0.33; W, D, h = 7.2, 5.4, 3.3; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; T = (.98, .96, .92); k = dict(ext='siding', tint=T); foundation(m, x0, x1, z0, z1, .15); a = SILVER; m.deepwin = False
    wall(m, (x0, z1), (x1, z1), .15, h, opens=[W_(.6, 2.9, 1.0, 2.3, c=a, back='office', n=2, lit='white'), W_(3.5, 5.5, .17, 2.4, c=a, back='office', n=2, sill=False, grid=(0, 1), lit='white')], **k); wall(m, (x1, z1), (x1, z0), .15, h, opens=[W_(1.2, 3, 1.0, 2.2, c=a)], **k); wall(m, (x1, z0), (x0, z0), .15, h, opens=[W_(1.2, 2.8, 1.1, 2.2, c=a), W_(4.8, 5.7, .17, 2.2, 'steel')], **k); wall(m, (x0, z0), (x0, z1), .15, h, opens=[W_(1.8, 3.6, 1.0, 2.2, c=a)], **k)
    m.bx(x0 - .4, x1 + .4, h, h + .45, z0 - .3, z1 + 1.1, 'paint', c=(.95, .95, .93)); m.bx(x0 - .42, x1 + .42, h + .16, h + .3, z0 - .32, z1 + 1.12, 'paint', c=(.16, .22, .42)); m.COL(x0 - .4, x1 + .4, h, h + .45, z0 - .3, z1 + 1.1)
    with m.lod1(): m.bx(x0 - .4, x1 + .4, h, h + .45, z0 - .3, z1 + 1.1, 'paint', c=(.95, .95, .93))
    sign(m, 'sg_koban', .3, h + .23, z1 + 1.14, 2.5, .42); posts(m, (x0 - .2, x1 + .2), z1 + .95, 0, h, .12, 'galva', col=True); RL = [(.1, 0), (.12, .03), (.16, .12), (.15, .24), (.08, .32), (0, .34)]; m.box(2.3, 2.50, z1 + .1, .1, .06, .22, 'galva'); m.box(2.3, 2.52, z1 + .20, .22, .03, .22, 'galva', c=(.3, .3, .3)); m.lathe(RL, 2.3, 2.53, z1 + .20, 12, mat='M_paint', c=(.62, .05, .04)); m.lathe([(.07, 0), (.10, .03), (.10, .10), (.06, .15), (0, .16)], .9, 2.60, z1 + .12, 12, mat='M_paint', c=(.92, .90, .84))
    with m.lamp('night'): m.lathe([(r * 1.05 + .004, y * 1.03) for r, y in RL], 2.3, 2.528, z1 + .20, 12, mat='M_window', cell='white', c=(.42, .008, .005))
    signlit(m, 'sg_koban', .3, h + .23, z1 + 1.14, 2.5, .42, c=(1, .98, .92), k=(0, .72))
    m.box(x0 + 1.75, 1.0, z1 + .06, .0 + 1.6, .02, .1, 'galva'); m.box(x1 - 1.0, 1.55, z1 + .06, 1.3, 1.0, .06, 'galva', c=(.7, .7, .7)); m.cellq((x1 - 1.55, 1.12, z1 + .095), (x1 - 1.05, 1.12, z1 + .095), (x1 - 1.05, 1.95, z1 + .095), (x1 - 1.55, 1.95, z1 + .095), 'poster_bohan'); m.cellq((x1 - .98, 1.12, z1 + .095), (x1 - .48, 1.12, z1 + .095), (x1 - .48, 1.95, z1 + .095), (x1 - .98, 1.95, z1 + .095), 'poster_bon')
    m.bx(-.4, 2.2, 0, .15, z1, z1 + 1.0, 'concrete', skip='-y-z'); m.COL(-.4, 2.2, 0, .15, z1, z1 + 1); ac_unit(m, x0 - .25, -1.2, -PI / 2); m.COL(x0, x1, 0, h, z0, z1); m.tube([(x1 - .3, h + .4, -1.6), (x1 - .3, h + 3.4, -1.6)], .025, 6); [m.tube([(x1 - .3 - .5, h + 2.6 + i * .3, -1.6), (x1 + .2, h + 2.6 + i * .3, -1.6)], .01, 4) for i in range(3)]; m.EMP('LIGHT_front', .9, 2.7, z1 + .6); m.EMP('SPAWN_police', .9, .1, z1 + 1.6)
@B('store', 'shop', 'enterable')
def store(m):
    X0, X1, Z0, Z1 = -5.4, 5.4, -4.2, 4.2; h = 3.25; F = .12; m.aodist = 1.6; m.aomin = .36; m.kstep = .54; g = dict(tint=hexc('#e8dcc0'), inn='flat', itint=(.86, .82, .70), th=.14); a = SILVER
    foundation(m, X0, X1, Z0, Z1, F)
    wall(m, (X0, Z1), (X1, Z1), 0, h, opens=[W_(.6, 4.0, .55, 2.5, n=3, back=None, c=a), W_(4.4, 6.6, F, 2.45, 'none'), W_(7.0, 10.2, .55, 2.5, n=3, back=None, c=a)], **g); wall(m, (X1, Z1), (X1, Z0), 0, h, opens=[W_(3, 4.8, 1.6, 2.5, back=None, c=a)], **g, koshi=(1.1, 'tin'), kcolor=hexc('#7f9a86')); wall(m, (X1, Z0), (X0, Z0), 0, h, opens=[W_(1.0, 2.2, F, 2.3, 'none')], **g, koshi=(1.1, 'tin'), kcolor=hexc('#7f9a86')); wall(m, (X0, Z0), (X0, Z1), 0, h, opens=[W_(3, 4.8, 1.6, 2.5, back=None, c=a)], **g, koshi=(1.1, 'tin'), kcolor=hexc('#7f9a86'))
    NX, NZ = (6, 5) if LITE else (18, 14); fx, fz = (X1 - X0) / NX, (Z1 - Z0) / NZ; [m.plain([(X0 + i * fx, F, Z0 + (j + 1) * fz), (X0 + (i + 1) * fx, F, Z0 + (j + 1) * fz), (X0 + (i + 1) * fx, F, Z0 + j * fz), (X0 + i * fx, F, Z0 + j * fz)], 'M_plastic', _j(m, (.66, .60, .48) if (i + j) % 2 else (.52, .50, .42), .06)) for i in range(NX) for j in range(NZ)]; m.COL(X0, X1, -.1, F, Z0, Z1); m.poly([(X0, 2.95, Z0), (X1, 2.95, Z0), (X1, 2.95, Z1), (X0, 2.95, Z1)], 'flat', c=(.86, .84, .76)); [m.box(x, 2.948, 0, .03, .004, Z1 - Z0 - .3, mat='M_plastic', c=(.66, .63, .55), skip='+y-z+z') for x in np.arange(X0 + .9, X1 - .2, 1.8)]; [m.box(0, 2.948, z, X1 - X0 - .3, .004, .03, mat='M_plastic', c=(.66, .63, .55), skip='+y-x+x') for z in np.arange(Z0 + .9, Z1 - .2, .91)]
    for x in (-2.7, 0, 2.7):
        for z in (-2.2, 1.5): m.box(x, 2.92, z, .22, .05, 1.3, mat='M_paint', c=(.92, .92, .90)); m.cellq((x - .08, 2.89, z - .6), (x + .08, 2.89, z - .6), (x + .08, 2.89, z + .6), (x - .08, 2.89, z + .6), 'white', mat='M_window')
    for x0_, x1_, z0_, z1_ in ((X0 + .14, X0 + .16, Z0 + .14, Z1 - .14), (X1 - .16, X1 - .14, Z0 + .14, Z1 - .14), (X0 + .14, X0 + 8.4, Z0 + .14, Z0 + .16)): m.bx(x0_, x1_, F, F + .10, z0_, z1_, mat='M_plastic', c=(.22, .16, .12), skip='-y'); m.bx(x0_, x1_, F + .86, F + .92, z0_, z1_, 'beam', c=(.75, .60, .48)); m.bx(x0_ + .002, x1_ - .004, F + .10, F + .86, z0_ + .002, z1_ - .004, 'tateita', c=(1.05, .92, .78), skip='-y+y')
    gable_roof(m, 0, -.2, X1 - X0, Z1 - Z0 - .4, h, .4, .5, .4, c=(1.0, .95, .9), wtint=hexc('#e8dcc0'), rafters=0)
    # 看板建築の正面+テント庇
    m.bx(X0 - .1, X1 + .1, h - .35, h + 1.35, Z1 - .02, Z1 + .14, 'paint', c=hexc('#d9cba4')); m.bx(X0 - .18, X1 + .18, h + 1.35, h + 1.47, Z1 - .06, Z1 + .2, 'galva', c=(.8, .8, .78)); sign(m, 'sg_store', 0, h + .55, Z1 + .2, 7.4, 1.32, d=.1); signlit(m, 'sg_store', 0, h + .55, Z1 + .2, 7.4, 1.32, .1, (-2.8, -.9, .9, 2.8)); sign(m, 'sg_store2', 0, h - .22, Z1 + .18, 5.2, .5) if False else None
    with m.lod1(): m.bx(X0 - .1, X1 + .1, h - .35, h + 1.35, Z1 - .02, Z1 + .14, 'paint', c=hexc('#d9cba4'))
    n = 18
    for i in range(n):
        xa = X0 + (X1 - X0) * i / n; xb = X0 + (X1 - X0) * (i + 1) / n; c = (.86, .22, .16) if i % 2 else (.93, .9, .82); m.poly([(xa, 2.62, Z1 + 1.5), (xb, 2.62, Z1 + 1.5), (xb, 3.05, Z1 + .14), (xa, 3.05, Z1 + .14)], 'paint', c=c); m.poly([(xb, 2.62, Z1 + 1.5), (xa, 2.62, Z1 + 1.5), (xa, 3.05, Z1 + .14), (xb, 3.05, Z1 + .14)], 'paint', c=c); m.poly([(xa, 2.42, Z1 + 1.51), (xb, 2.42, Z1 + 1.51), (xb, 2.62, Z1 + 1.5), (xa, 2.62, Z1 + 1.5)], 'paint', c=c)
    [m.tube([(x, 2.62, Z1 + 1.48), (x, 2.4, Z1 + .1)], .015, 5) for x in (X0 + .05, X1 - .05)]
    with door_node(m, 'front', X0 + 4.4, F, Z1 - .07, 0, slide=(-1.06, 0, 0)):
        with m.at(X0 + 4.4, F, Z1 - .07): opening(m, 1.12, 2.32, 'door', n=1, back=None, grid=(1, 1), band='galva', c=a, lintel=False, sill=False, brk=False, z=0)
    with door_node(m, 'front2', X0 + 6.6, F, Z1 - .07, 0, slide=(1.06, 0, 0)):
        with m.at(X0 + 5.48, F, Z1 - .07): opening(m, 1.12, 2.32, 'door', n=1, back=None, grid=(1, 1), band='galva', c=a, lintel=False, sill=False, brk=False, z=0)
    with door_node(m, 'back', X1 - 1.0, F, Z0 + .07, 0, hinge=100): m.box(X1 - 1.6, F + 1.08, Z0 + .07, 1.18, 2.16, .04, 'paint', cells={'+z': 'door_steel', '-z': 'door_steel'})
    m.bx(X0 + 4.3, X0 + 6.7, 0, .1, Z1, Z1 + .8, 'concrete', skip='-y-z')
    with m.part('INT_store', (0, 0, 0)):
        for x, z, r, w, k in ((-3.4, 1.0, PI / 2, 2.4, (3, 2, 0, 1)), (-1.35, .6, PI / 2, 2.4, (0, 3, 0, 2))):
            with m.at(x, F, z, r): shelf(m, w, 1.5, .5, k)
        for x, w, k in ((-3.7, 2.0, (2, 2, 1, 0)), (-1.5, 2.0, (1, 3, 1, 0)), (.65, 2.0, (3, 1, 0, 0))):
            with m.at(x, F, Z0 + .38): shelf(m, w, 2.0, .42, k, two=False)
        with m.at(X0 + .5, F, -2.0, PI / 2): fridge_case(m, 1.7)
        with m.at(X0 + .5, F, 2.6, PI / 2): m.box(0, .42, 0, 1.6, .84, .7, 'paint', c=(.86, .9, .94)); m.box(0, .86, 0, 1.6, .04, .7, 'galva'); m.cellq((-.7, .885, .28), (.7, .885, .28), (.7, .885, -.28), (-.7, .885, -.28), 'fridge')
        # 帳場
        m.box(3.1, F + .47, .6, .6, .94, 2.8, 'beam', c=(1.15, 1, .85)); m.box(3.1, F + .96, .6, .72, .05, 2.95, 'wplank', c=(1.05, .95, .85)); m.at(3.1, F + .985, 1.2, -PI / 2).__enter__(); register(m); m.M.pop(); crate_veg(m, 'veg_tomato', 3.1, F + .985, -.40, .42, .34, .11); [bag(m, 3.02 + .05 * (i % 2), F + .985, -.05 + i * .17, .15, .20, .06, i, -PI / 2) for i in range(3)]; [can(m, 3.28, F + .985 + .105 * (i // 3), .05 + .08 * (i % 3), .036, .10, i) for i in range(6)]
        with m.at(4.4, F, .6, -PI / 2): chair(m)
        with m.at(X1 - .42, F, -.6, -PI / 2): shelf(m, 2.6, 2.0, .4, (2, 3, 2, 1), two=False)
        with m.at(X1 - .4, F + 1.9, 2.6, -PI / 2): tv(m, .6)
        crate_veg(m, 'veg_tomato', 1.2, F + .3, 2.2, c=(1, .95, .9)); crate_veg(m, 'veg_nasu', 1.2, F + .3, 1.75); crate_veg(m, 'veg_kyuri', 1.2, F + .3, 1.3); crate_veg(m, 'veg_imo', 1.2, F + .3, .85); m.box(1.2, F + .15, 1.55, .6, .3, 1.75, 'whitewood', skip='-y+y')
        for i, p in enumerate(('poster_race', 'poster_bon', 'poster_bohan')): m.cellq((X1 - .15, 1.35, -2.4 + 0 * i - i * .0), (X1 - .15, 1.35, -2.9), (X1 - .15, 2.0, -2.9), (X1 - .15, 2.0, -2.4), p) if i == 0 else None
    for x, z, w, d, hh in ((-3.4, 1.0, .5, 2.4, 1.5), (-1.35, .6, .5, 2.4, 1.5), (-1.5, Z0 + .38, 6.4, .45, 2), (X0 + .5, -2, .7, 1.7, 1.95), (X0 + .5, 2.6, .7, 1.6, .9), (3.1, .6, .7, 2.9, .98), (X1 - .42, -.6, .4, 2.6, 2), (1.2, 1.55, .6, 1.75, .5)): m.COLc(x, F + hh / 2, z, w, hh, d)
    ac_unit(m, X1 + .3, -1, PI / 2); lpg(m, X0 - .3, -2.6, -PI / 2); m.box(-3.3, .25, Z1 + .5, 1.6, .5, .5, 'whitewood', c=(.9, .8, .7)); crate_veg(m, 'veg_negi', -3.7, .5, Z1 + .5); crate_veg(m, 'veg_imo', -2.9, .5, Z1 + .5); m.COLc(-3.3, .35, Z1 + .5, 1.6, .7, .5); m.EMP('LIGHT_store', 0, 2.6, 0); m.EMP('LIGHT_store2', -2.9, 2.5, .3); m.EMP('LIGHT_store3', 2.7, 2.5, .3); m.EMP('SPAWN_clerk', 4.2, F, .6, -PI / 2); m.EMP('SPAWN_register', 2.2, F, 1.2); m.EMP('LIGHT_front', 0, 2.5, Z1 + 1)
@B('ja_market', 'shop')
def ja_market(m):
    W, D, h = 12.6, 7.0, 3.0; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; m.bx(x0 - .3, x1 + .3, 0, .1, z0 - .2, z1 + .4, 'concrete', skip='-y'); m.COL(x0 - .3, x1 + .3, -.1, .1, z0 - .2, z1 + .4)
    for z in (z0 + .1, 0, z1 - .1): posts(m, np.linspace(x0 + .1, x1 - .1, 5), z, .1, h, .16, 'whitewood', c=(.8, .72, .62), col=True)
    for z in (z0 + .1, 0, z1 - .1): m.bx(x0, x1, h - .28, h, z - .08, z + .08, 'whitewood', c=(.8, .72, .62))
    wall(m, (x1, z0 + .05), (x0, z0 + .05), .1, h, 'shitami', 'shitami', .06); gable_roof(m, 0, 0, W, D, h, .34, .9, .7, 'tin', hexc('#5f8a70'), 'shitami', oni=False, gutter=True)
    sign(m, 'sg_ja', 0, h + .55, z1 + .95, 6.6, 1.2, d=.08); [m.box(x, h + .2, z1 + .8, .06, .9, .06, 'galva') for x in (-2.6, 2.6)]
    vs = ['veg_tomato', 'veg_kyuri', 'veg_nasu', 'veg_imo', 'veg_negi']
    for r, z in enumerate((z1 - .9, -.6)):
        for i in range(4):
            x = x0 + 1.9 + i * 2.95; m.box(x, .5, z, 2.3, .05, 1.3, 'whitewood'); [m.box(x + a, .28, z + b, .07, .42, .07, 'whitewood', skip='+y-y') for a in (-1.05, 1.05) for b in (-.55, .55)]; m.COLc(x, .4, z, 2.3, .8, 1.3); m.poly([(x - 1.15, .16, z + .64), (x + 1.15, .16, z + .64), (x + 1.15, .5, z + .64), (x - 1.15, .5, z + .64)], 'paint', c=(.4, .6, .45))
            for q in range(4): crate_veg(m, vs[(i + q // 2 + r * 2) % 5], x - .56 + (q % 2) * 1.12, .54 + (.1 if q > 1 else 0), z + (.33 if q < 2 else -.33), 1.04, .58, .17, .1)
            m.box(x, .95, z - .1, .5, .3, .02, 'whitewood', cells={'+z': 'sg_mujin'}, rx=-.2)
    m.box(x1 - 1.0, .6, z0 + 1.2, 1.2, 1.0, .6, 'whitewood', c=(.85, .75, .65)); m.COLc(x1 - 1, .6, z0 + 1.2, 1.2, 1, .6); m.box(x1 - 1.0, 1.24, z0 + 1.2, .4, .26, .35, 'paint', c=(.7, .68, .6))
    for x in (x0 - .1, x1 + .1): m.tube([(x, 0, z1 + .8), (x, 2.9, z1 + .8)], .018, 5); m.box(x + .32, 1.95, z1 + .8, .56, 1.7, .01, 'paint', cells={'+z': 'banner_veg', '-z': 'banner_veg'})
    m.EMP('LIGHT_a', -3, 2.6, 0); m.EMP('LIGHT_b', 3, 2.6, 0); m.EMP('SPAWN_clerk', x1 - 1, .1, z0 + .6)
@B('clinic', 'clinic')
def clinic(m):
    W, D, h = 10.5, 7.5, 3.4; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; k = dict(ext='plaster', tint=(1.02, 1.02, 1.0), koshi=(.9, 'tile'), kcolor=(.8, .92, .95)); a = SILVER; foundation(m, x0, x1, z0, z1, .15)
    wall(m, (x0, z1), (x1, z1), .15, h, opens=[W_(.7, 3.2, 1.0, 2.4, c=a, back='win_lace', rm=4, n=3), W_(4.3, 6.5, .17, 2.45, c=a, back='clinic', sill=False, grid=(0, 1), lit='white'), W_(7.4, 9.8, 1.0, 2.4, c=a, back='win_lace', rm=4, n=3)], **k); wall(m, (x1, z1), (x1, z0), .15, h, opens=[W_(1.2, 3, 1.1, 2.3, c=a, rm=4), W_(4.5, 6.3, 1.1, 2.3, c=a, back='win_lace', rm=4)], **k); wall(m, (x1, z0), (x0, z0), .15, h, opens=[W_(1.2, 3, 1.1, 2.3, c=a, back='win_lace', rm=4), W_(5, 6, .17, 2.2, 'steel'), W_(7.5, 9.3, 1.1, 2.3, c=a, rm=4)], **k); wall(m, (x0, z0), (x0, z1), .15, h, opens=[W_(1.5, 3.3, 1.1, 2.3, c=a, rm=4), W_(4.8, 6.4, 1.1, 2.3, c=a, back='win_lace', rm=4)], **k)
    m.gutc = (.8, .82, .82); hip_roof(m, 0, 0, W, D, h, .36, .7, 'slate', (.85, 1.05, 1.15), rafters=0, rh=.12); m.bx(-1.9, 1.9, 2.75, 2.95, z1, z1 + 2.0, 'paint', c=(.92, .94, .94)); posts(m, (-1.75, 1.75), z1 + 1.85, 0, 2.75, .11, 'galva', col=True); m.COL(-1.9, 1.9, 2.75, 2.95, z1, z1 + 2)
    sign(m, 'sg_clinic', 0, 3.3, z1 + 1.96, 3.4, .56, d=.08); m.box(3.3, 2.95, z1 + .06, .6, .6, .05, 'paint', c=(.96, .96, .96)); m.box(3.3, 2.95, z1 + .09, .42, .13, .03, 'paint', c=(.2, .55, .4)); m.box(3.3, 2.95, z1 + .09, .13, .42, .032, 'paint', c=(.2, .55, .4)); sign(m, 'sg_drug', -3.3, 2.95, z1 + .05, 1.7, .5)
    m.bx(-1.9, 1.9, 0, .15, z1, z1 + 1.9, 'concrete', skip='-y-z'); m.COL(-1.9, 1.9, 0, .15, z1, z1 + 1.9); m.poly([(1.9, .15, z1), (1.9, .15, z1 + 1.4), (4.0, .0, z1 + 1.4), (4.0, 0, z1)], 'concrete'); rail(m, 2.0, 4.0, z1 + 1.42, .05, .85); ac_unit(m, x1 + .28, 2.4, PI / 2); ac_unit(m, x1 + .28, -.2, PI / 2); m.COL(x0, x1, 0, h, z0, z1); m.box(-4.2, .22, z1 + .5, 1.5, .44, .5, 'granite', c=(1.1, .9, .8)); shrub(m, -4.5, .6 - .32, z1 + .5, .32 * 1.5, .32 * 1.9, n=34); m.sphere(-3.9, .58, z1 + .5, .28, 8, 5, mat='M_plastic', c=(.26, .42, .16)); m.EMP('LIGHT_front', 0, 2.6, z1 + 1); m.EMP('SPAWN_respawn', 0, 0, z1 + 3)
@B('pawn', 'shop')
def pawn(m):
    # 土蔵づくりの質屋: なまこ壁
    m.kstep = 0.33; W, D, h = 6.4, 7.2, 5.0; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; f = .3; foundation(m, x0, x1, z0, z1, f, 'granite'); k = dict(tint=(1.02, 1.01, .98), koshi=(1.5, 'slate'), kcolor=(.8, .82, .86))
    wall(m, (x0, z1), (x1, z1), f, h, opens=[W_(.7, 2.2, 1.0, 2.2, 'wood', back='win_shoji', grid=(3, 0), band='beam'), W_(3.2, 5.4, .32, 2.4, 'door', back='win_dark', grid=(4, 0)), W_(2.4, 4.0, 3.5, 4.4, 'wood', back='win_dark', grid=(2, 0), band='beam')], **k)
    for q in (((x1, z1), (x1, z0), [W_(3, 4, 3.5, 4.3, 'wood', back='win_dark', grid=(2, 0), band='beam')]), ((x1, z0), (x0, z0), [W_(1, 2, .32, 2.3, 'steel')]), ((x0, z0), (x0, z1), [W_(3, 4, 3.5, 4.3, 'wood', back='win_dark', grid=(2, 0), band='beam')])): wall(m, q[0], q[1], f, h, opens=q[2], **k)
    [m.bx(x0 - .1 - i * .07, x1 + .1 + i * .07, h - .3 + i * .1, h - .2 + i * .1, z0 - .1 - i * .07, z1 + .1 + i * .07, 'plaster', c=(1.02, 1.01, .98)) for i in range(3)]
    gable_roof(m, 0, 0, W, D, h + .02, .52, .6, .45, axis='x', rafters=0, rh=.34, wtint=(1.02, 1.01, .98)); shed_roof(m, x0 + .1, x1 - .1, z1, z1 + 1.25, 3.05, 2.65, 'kawara', side=.1, rafters=.5); posts(m, (x0 + .2, x1 - .2), z1 + 1.1, 0, 2.7, .12, col=True)
    sign(m, 'sg_pawn', 0, 3.32, z1 + .75, 2.6, .8, d=.08); m.cellq((.25, 1.95, z1 + .09), (2.05, 1.95, z1 + .09), (2.05, 2.42, z1 + .09), (.25, 2.42, z1 + .09), 'noren_shop'); m.cellq((2.05, 1.95, z1 + .088), (.25, 1.95, z1 + .088), (.25, 2.42, z1 + .088), (2.05, 2.42, z1 + .088), 'noren_shop'); m.box(1.15, .1, z1 + .5, 2.4, .2, .9, 'granite'); m.COLc(1.15, .1, z1 + .5, 2.4, .2, .9); m.COL(x0, x1, 0, h, z0, z1); m.EMP('LIGHT_front', 1, 2.4, z1 + .8); m.EMP('SPAWN_clerk', 1.2, 0, z1 + 1.6)
@B('station', 'station')
def station(m):
    # 駅舎(-4..2)と背後(-Z)のホーム。線路中心 z=-12
    m.kstep = 0.33; W, h = 11, 3.1; x0, x1, z0, z1 = -W / 2, W / 2, -4.0, 2.0; D = z1 - z0; f = .3; k = dict(ext='shitami', tint=(1.0, .94, .88)); foundation(m, x0, x1, z0, z1, f)
    wall(m, (x0, z1), (x1, z1), f, h, opens=[W_(.6, 3.4, 1.0, 2.35, 'wood', n=3, back='win_dark', grid=(1, 2), band='beam'), W_(4.3, 6.7, .32, 2.5, 'door', back='win_lace', grid=(1, 3)), W_(7.6, 10.4, 1.0, 2.35, 'wood', n=3, back='win_lace', grid=(1, 2), band='beam')], **k); wall(m, (x1, z1), (x1, z0), f, h, opens=[W_(1, 2.6, 1.0, 2.35, 'wood', back='win_dark', grid=(1, 2), band='beam')], **k); wall(m, (x1, z0), (x0, z0), f, h, opens=[W_(.7, 3.1, 1, 2.35, 'wood', back='win_dark', grid=(1, 2), band='beam'), W_(4.3, 6.7, .32, 2.5, 'door', back='win_dark', grid=(1, 3)), W_(8, 10.2, 1, 2.35, 'wood', back='win_lace', grid=(1, 2), band='beam')], **k); wall(m, (x0, z0), (x0, z1), f, h, opens=[W_(3, 4.6, 1, 2.35, 'wood', back='win_dark', grid=(1, 2), band='beam')], **k)
    gable_roof(m, 0, -1, W, D, h, .5, .9, .7, c=(1.2, .98, .85), wallband='shitami', wtint=(1, .94, .88)); m.COL(x0, x1, 0, h, z0, z1)
    with m.at(0, 0, 0): gable_roof(m, 0, z1 + 1.1, 4.4, 2.3, 3.05, .62, .4, .4, c=(1.2, .98, .85), axis='z', wallband='plaster', rh=.16, oni=True) if False else None
    # 玄関ポーチ: 妻入り
    with m.at(0, 0, z1 + .6): gable_roof(m, 0, 0, 3.6, 2.2, 2.95, .6, .35, .35, c=(1.2, .98, .85), axis='z', wallband='plaster', rh=.16, rafters=.5)
    posts(m, (-1.7, 1.7), z1 + 1.6, 0, 3.0, .17, col=True); m.bx(-1.8, 1.8, 2.85, 3.02, z1 + 1.5, z1 + 1.7, 'beam'); sign(m, 'sg_station', 0, 2.68, z1 + 1.72, 1.9, .45); m.box(0, 3.42, z1 + 1.74, .5, .5, .06, 'beam', cells={'+z': 'clock'}); m.bx(-2.1, 2.1, 0, .2, z1, z1 + 1.9, 'concrete', skip='-y-z'); m.COL(-2.1, 2.1, 0, .2, z1, z1 + 1.9)
    # ホーム
    px, pz0, pz1, ph = 15, -10.4, -6.4, .9; m.bx(-px, px, 0, ph, pz0, pz1, 'concrete', skip='-y+z'); m.bx(-px, px, 0, ph, pz1, pz1 + .01, 'ashlar'); m.bx(-px, px, ph, ph + .005, pz0, pz0 + .35, 'concrete', c=(1.25, 1.25, 1.25), skip='-y'); m.bx(-px, px, ph, ph + .008, pz0 + .8, pz0 + 1.1, 'paint', c=(.95, .78, .15), skip='-y'); m.COL(-px, px, 0, ph, pz0, pz1)
    with m.lod1(): m.bx(-px, px, 0, ph, pz0, pz1, 'concrete', skip='-y')
    for i in range(3): m.bx(-1.6, 1.6, 0, .3 * (i + 1), pz1, pz1 + .4 * (3 - i), 'concrete', skip='-y-z'); m.COL(-1.6, 1.6, 0, .3 * (i + 1), pz1, pz1 + .4 * (3 - i))
    m.quad((px, ph, pz0), (px, ph, pz1), (px + 5, 0, pz1), (px + 5, 0, pz0), 'concrete', u=(1, 0, 0)) if False else None
    P = [(px, ph, pz1), (px + 5, 0, pz1), (px + 5, 0, pz0), (px, ph, pz0)]; m.poly(P, 'concrete'); m.COLM([P[0], P[1], P[2], P[0], P[2], P[3]]); m.poly([(px, 0, pz1), (px + 5, 0, pz1), (px, ph, pz1)], 'concrete'); m.poly([(px + 5, 0, pz0), (px, 0, pz0), (px, ph, pz0)], 'concrete')
    # 上屋
    for x in (-6, -2, 2, 6): m.box(x, ph + 1.35, -7.4, .16, 2.7, .16, 'beam', skip='-y+y'); m.COLc(x, ph + 1.35, -7.4, .16, 2.7, .16); m.box(x, ph + 2.6, -8.0, .12, .14, 3.2, 'beam'); m.tube([(x, ph + 1.8, -7.4), (x, ph + 2.55, -8.3)], .04, 4, 'beam')
    m.bx(-7, 7, ph + 2.62, ph + 2.78, -7.48, -7.32, 'beam'); shed_roof(m, -7.2, 7.2, -6.3, -9.9, ph + 2.75, ph + 2.95, 'tin', hexc('#8a6a55'), .1) if False else None
    q = [(-7.3, ph + 2.95, -9.9), (7.3, ph + 2.95, -9.9), (7.3, ph + 2.68, -6.2), (-7.3, ph + 2.68, -6.2)]; q2 = [(a, b - .05, c) for a, b, c in q]; shed_roof(m, -7.3, 7.3, -9.9, -6.2, ph + 2.95, ph + 2.68, 'tin', hexc('#a07a62'), .05, side=0, rafters=.9); m.bx(-7.3, 7.3, ph + 2.86, ph + 2.98, -9.95, -9.9, 'beam'); m.bx(-7.3, 7.3, ph + 2.6, ph + 2.72, -6.2, -6.15, 'beam')
    with m.lod1(): m.poly(q[::-1], 'tin', u=(1, 0, 0), c=hexc('#a07a62')); m.poly(q2, 'whitewood', u=(1, 0, 0), c=(.6, .5, .42))
    for x in (-10.5, 10.5): [m.box(x + a, ph + .95, -7.2, .09, 1.9, .09, 'galva', skip='-y') for a in (-.95, .95)]; m.box(x, ph + 1.45, -7.2, 1.9, .95, .06, 'paint', cells={'+z': 'sg_eki', '-z': 'sg_eki'}); m.COLc(x, ph + 1, -7.2, 2, 2, .12)
    for x in (-4, 0, 4): m.box(x, ph + .42, -6.95, 2.4, .05, .42, 'whitewood', c=(.85, .7, .5)); m.box(x, ph + .75, -6.76, 2.4, .4, .04, 'whitewood', c=(.85, .7, .5)); [m.box(x + a, ph + .2, -6.95, .06, .4, .38, 'galva') for a in (-1, 1)]; m.COLc(x, ph + .4, -6.9, 2.4, .8, .45)
    rail(m, -px, -1.8, pz1 + .05, ph, 1.0, 7, 'beam'); rail(m, 1.8, px, pz1 + .05, ph, 1.0, 7, 'beam'); m.COL(-px, -1.8, ph, ph + 1, pz1, pz1 + .1); m.COL(1.8, px, ph, ph + 1, pz1, pz1 + .1); sign(m, 'sg_table', 2.9, 1.7, z1 + .06, .7, 1.1); m.EMP('LIGHT_a', 0, ph + 2.5, -8); m.EMP('LIGHT_front', 0, 2.6, z1 + 1); m.EMP('SPAWN_platform', 3, ph, -8.6)
def shimenawa(m, a, b, r=.09, n=14):
    a, b = V(a), V(b); pt = [a + (b - a) * t + V(0, -.18 * math.sin(PI * t), 0) for t in np.linspace(0, 1, n)]; m.tube(pt, [r * (.55 + .6 * math.sin(PI * t)) for t in np.linspace(0, 1, n)], 7, 'straw')
    for t in (.25, .5, .75):
        p = a + (b - a) * t + V(0, -.18 * math.sin(PI * t) - r, .02); w = .08
        for i in range(3): o = (i % 2) * .06 - .03; q = [(p[0] + o - w / 2, p[1] - .13 * (i + 1), p[2]), (p[0] + o + w / 2, p[1] - .13 * (i + 1), p[2]), (p[0] + o + w / 2, p[1] - .13 * i, p[2]), (p[0] + o - w / 2, p[1] - .13 * i, p[2])]; m.plain(q, 'M_paint!', (.93, .92, .88)); m.plain(q[::-1], 'M_paint!', (.84, .83, .79))
@B('shrine_hall', 'shrine')
def shrine_hall(m):
    m.kstep = 0.3; W, D, h = 7.2, 5.6, 4.2; F = 1.0; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2 - .6, D / 2 - .6; k = dict(ext='tateita', tint=(.92, .80, .70)); m.bx(x0 - 1.5, x1 + 1.5, 0, .25, z0 - 1.4, z1 + 1.6, 'granite', skip='-y'); m.COL(x0 - 1.5, x1 + 1.5, 0, .25, z0 - 1.4, z1 + 1.6)
    wall(m, (x0, z1), (x1, z1), F, h, opens=[W_(.3, 2.2, F + .05, 3.3, 'shoji', n=2), W_(2.5, 4.7, F + .05, 3.3, 'door', back='win_dark', grid=(4, 4), sill=False), W_(5, 6.9, F + .05, 3.3, 'shoji', n=2)], **k); wall(m, (x1, z1), (x1, z0), F, h, **k); wall(m, (x1, z0), (x0, z0), F, h, **k); wall(m, (x0, z0), (x0, z1), F, h, **k)
    for x in (x0, -1.25, 1.25, x1): m.lathe([(.15, 0), (.15, h)], x, 0, z1, 10, 'beam', c=(1.1, .9, .8)); m.lathe([(.15, 0), (.15, h)], x, 0, z0, 8, 'beam', c=(1.1, .9, .8))
    m.bx(x0 - .2, x1 + .2, 3.35, 3.6, z1 - .08, z1 + .14, 'beam', c=(1.1, .9, .8)); [m.bx(x - .22, x + .22, h - .32, h - .08, z1 - .1, z1 + .35, 'beam', c=(1.2, 1, .9)) for x in np.linspace(x0, x1, 6)]
    # 回縁と高欄
    m.bx(x0 - 1.0, x1 + 1.0, F - .12, F, z0 - .9, z1 + 1.0, 'wplank', c=(.85, .78, .72)); m.COL(x0 - 1.0, x1 + 1.0, .25, F, z0 - .9, z1 + 1.0); m.COL(x0, x1, F, h, z0, z1); [m.box(x, .56, z, .14, .64, .14, 'beam', skip='+y-y') for x in np.linspace(x0 - .9, x1 + .9, 6) for z in (z1 + .9,)]; [m.box(x, .56, z, .14, .64, .14, 'beam', skip='+y-y') for x in (x0 - .9, x1 + .9) for z in (-2.5, -.6, 1)]; m.bx(x0 - .6, x1 + .6, .25, F - .12, z0 - .5, z1 + .5, 'rubber', c=(.4, .35, .3))
    for sx in (-1, 1): xx = sx * (W / 2 + .95); rail(m, sx * 1.7, xx, z1 + .95, F, .75, 2, 'beam', (1.5, .75, .6)); m.bx(xx - .03, xx + .03, F + .7, F + .76, z0 - .9, z1 + .95, 'beam', c=(1.5, .75, .6)); m.bx(xx - .03, xx + .03, F + .32, F + .37, z0 - .9, z1 + .95, 'beam', c=(1.5, .75, .6)); [m.box(xx, F + .38, z, .07, .76, .07, 'beam', c=(1.5, .75, .6)) for z in (-3.9, -2.2, -.6)]
    for i in range(4): m.bx(-1.6, 1.6, .25, .25 + .1875 * (4 - i) - .0, z1 + 1.0 + .3 * i, z1 + 1.3 + .3 * i, 'wplank', c=(.95, .86, .78), skip='-y-z'); m.COL(-1.6, 1.6, .25, .25 + .1875 * (4 - i), z1 + 1.0 + .3 * i, z1 + 1.3 + .3 * i)
    hip_roof(m, 0, -.6, W, D, h, .62, 1.35, gable=2.0, rafters=.32, rh=.4, c=(.92, .98, .95), gutter=False)
    # 向拝
    zp = z1 + 2.1; [m.box(x, 1.9, zp, .2, 3.4, .2, 'beam', c=(1.1, .9, .8), skip='-y') or m.COLc(x, 1.9, zp, .22, 3.4, .22) or m.box(x, .3, zp, .4, .12, .4, 'granite') for x in (-1.9, 1.9)]; m.bx(-2.3, 2.3, 3.3, 3.55, zp - .1, zp + .1, 'beam', c=(1.1, .9, .8)); shed_roof(m, -2.3, 2.3, z1 + 1.05, zp + .8, 4.05, 3.5, 'kawara', (.92, .98, .95), .3, rafters=.32); shimenawa(m, (-1.8, 3.32, zp + .16), (1.8, 3.32, zp + .16), .13)
    m.lathe([(.0, 0), (.1, .02), (.15, .1), (.12, .2), (.03, .26), (0, .27)], 0, 2.9, zp - .3, 10, 'galva', c=(1, .8, .4)); m.tube([(0, 3.3, zp - .3), (0, 3.15, zp - .3)], .02, 5, 'straw'); m.tube([(0, 2.92, zp - .3), (.02, 2.2, zp - .27), (0, 1.25, zp - .25)], [.035, .045, .05], 6, 'fab' if False else 'straw', c=(1.1, .5, .45)); m.box(0, 3.85, zp + .0, .01, .01, .01, 'beam') if False else None; m.box(0, 3.75, zp + .85, .55, .9, .06, 'beam', cells={'+z': 'sg_shrine'}, rx=.15) if False else m.box(0, 3.62, z1 + .2, .3, .7, .06, 'beam', cells={'+z': 'sg_shrine'}, rx=.12)
    m.EMP('LIGHT_front', 0, 3, zp); m.EMP('SPAWN_saisen', 0, .25, zp + .55)
@B('torii', 'shrine')
def torii(m):
    R = hexc('#c23a22'); r2 = hexc('#2c2624')
    for s in (-1, 1): m.tube([(s * 2.25, .0, 0), (s * 2.1, 4.4, 0)], [.24, .205], 14, 'paint', c=R); m.lathe([(.36, 0), (.36, .22), (.3, .3), (.27, .45), (.255, .46)], s * 2.24, 0, 0, 14, 'paint', c=r2); m.lathe([(.27, 0), (.3, .06), (.3, .14), (.2, .16)], s * 2.105, 4.3, 0, 12, 'paint', c=r2); m.COLc(s * 2.18, 2.2, 0, .46, 4.4, .46)
    m.box(0, 3.55, 0, 5.4, .3, .17, 'paint', c=R); [m.box(s * 2.4, 3.55, 0, .1, .4, .24, 'paint', c=R) for s in (-1, 1)]
    n = 12; X = np.linspace(-3.35, 3.35, n + 1); f = lambda x: 4.46 + .22 * abs(x / 3.35) ** 2.6
    for (dy, hh, w, c) in ((0, .3, .34, R), (.3, .13, .5, r2)):
        for i in range(n):
            a, b = X[i], X[i + 1]; A, B_ = f(a) + dy, f(b) + dy; m.poly([(a, A, w / 2), (b, B_, w / 2), (b, B_ + hh, w / 2), (a, A + hh, w / 2)], 'paint', c=c); m.poly([(b, B_, -w / 2), (a, A, -w / 2), (a, A + hh, -w / 2), (b, B_ + hh, -w / 2)], 'paint', c=c); m.poly([(a, A + hh, w / 2), (b, B_ + hh, w / 2), (b, B_ + hh, -w / 2), (a, A + hh, -w / 2)], 'paint', c=c); m.poly([(a, A, -w / 2), (b, B_, -w / 2), (b, B_, w / 2), (a, A, w / 2)], 'paint', c=c)
        for s in (-1, 1): x = s * 3.35; q = [(x, f(x) + dy, w / 2), (x, f(x) + dy, -w / 2), (x, f(x) + dy + hh, -w / 2), (x, f(x) + dy + hh, w / 2)]; m.poly(q if s > 0 else q[::-1], 'paint', c=c)
    m.box(0, 4.05, 0, .16, .75, .14, 'paint', c=R); m.box(0, 4.02, .16, .46, .8, .07, 'beam', cells={'+z': 'sg_shrine'}, rx=.1); shimenawa(m, (-1.95, 3.42, .12), (1.95, 3.42, .12), .11); m.COLc(0, 4.5, 0, 6.6, .5, .4); m.COLc(0, 3.55, 0, 5.4, .3, .2)
    with m.lod1(): [m.box(s * 2.18, 2.2, 0, .42, 4.4, .42, 'paint', c=R, skip='-y') for s in (-1, 1)]; m.box(0, 3.55, 0, 5.4, .3, .17, 'paint', c=R); m.box(0, 4.7, 0, 6.7, .42, .42, 'paint', c=r2)
@B('school', 'school')
def school(m):
    m.kstep = 0.42; m.lit = 'off'; W, D, h = 27, 7.6, 3.5; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; f = .5; k = dict(ext='shitami', tint=(1.05, .95, .86)); foundation(m, x0, x1, z0, z1, f); w = dict(kind='wood', n=3, grid=(0, 1), band='whitewood', c=(.9, .88, .82)); bs = ['win_dark', 'win_lace', 'win_dark', 'win_curtain2']
    ops = [W_(a, a + 3.2, 1.2, 2.95, back=bs[i % 4], lit='warm' if i == 5 else None, **w) for i, a in enumerate((.8, 4.6, 8.4 - .2, 15.6, 19.4, 23.0))] + [W_(12.3, 14.7, f + .02, 2.8, 'door', back='win_dark', grid=(1, 3))]
    wall(m, (x0, z1), (x1, z1), f, h, opens=ops, **k); wall(m, (x1, z1), (x1, z0), f, h, opens=[W_(2.6, 4.8, 1.2, 2.9, 'wood', n=2, band='whitewood', back='win_dark')], **k); wall(m, (x1, z0), (x0, z0), f, h, opens=[W_(a, a + 3.2, 1.3, 2.9, back=bs[(i + 1) % 4], **w) for i, a in enumerate((1.2, 7, 13, 19))], **k); wall(m, (x0, z0), (x0, z1), f, h, opens=[W_(2.6, 4.8, 1.2, 2.9, 'wood', n=2, band='whitewood', back='win_dark')], **k)
    gable_roof(m, 0, 0, W, D, h, .5, .8, .6, wallband='shitami', wtint=(1.05, .95, .86), rafters=2.0, rh=.32); m.COL(x0, x1, 0, h, z0, z1)
    with m.at(0, 0, z1 + .9): gable_roof(m, 0, 0, 4.0, 2.6, 3.35, .62, .4, .4, axis='z', wallband='shitami', wtint=(1.05, .95, .86), rh=.2, rafters=1.2)
    posts(m, (-1.85, 1.85), z1 + 2.0, 0, 3.4, .2, col=True); m.bx(-1.95, 1.95, 3.15, 3.4, z1 + 1.9, z1 + 2.1, 'beam'); m.box(0, 4.0, z1 + 2.28, .8, .8, .08, 'beam', cells={'+z': 'clock'}); sign(m, 'sg_school', -1.85, 1.75, z1 + 2.13, .32, 1.7); m.bx(-2.1, 2.1, 0, .25, z1, z1 + 2.5, 'concrete', skip='-y-z'); m.bx(-1.6, 1.6, .25, .5, z1, z1 + 1.2, 'concrete', skip='-y-z'); m.COL(-2.1, 2.1, 0, .25, z1, z1 + 2.5); m.COL(-1.6, 1.6, 0, .5, z1, z1 + 1.2)
    # 屋根上の鐘楼
    yr = 3.5 + (D / 2) * .5 + .1; m.box(0, yr + .55, 0, 1.3, 1.3, 1.3, 'shitami', c=(1.05, .95, .86)); posts(m, (-.55, .55), .55, yr + 1.2, yr + 2.1, .1); posts(m, (-.55, .55), -.55, yr + 1.2, yr + 2.1, .1); hip_roof(m, 0, 0, 1.3, 1.3, yr + 2.1, .7, .3, 'slate', rafters=0, gutter=False, rh=.08); m.lathe([(.24, 0), (.2, .1), (.15, .3), (.06, .38), (0, .39)], 0, yr + 1.5, 0, 10, 'galva', c=(1, .8, .45)); m.EMP('LIGHT_front', 0, 3, z1 + 1.5); m.EMP('SPAWN_gate', 0, 0, z1 + 5)
@B('grandstand', 'race')
def grandstand(m):
    W, n = 30, 7; x0, x1 = -W / 2, W / 2; zf = 5.0; rw, rh = .95, .42; y0 = .9
    for i in range(n): y = y0 + rh * i; z = zf - rw * i; m.poly([(x0, y, z), (x1, y, z), (x1, y, z - rw), (x0, y, z - rw)], 'concrete', u=(1, 0, 0)); m.poly([(x0, y - (rh if i else y0), z), (x1, y - (rh if i else y0), z), (x1, y, z), (x0, y, z)], 'concrete', u=(1, 0, 0)); m.COL(x0, x1, 0, y, z - rw, z)
    zb = zf - rw * n; yt = y0 + rh * (n - 1); m.bx(x0, x1, yt - .15, yt, zb - 1.6, zb, 'concrete'); m.COL(x0, x1, yt - .2, yt, zb - 1.6, zb)
    for i in range(1, n):
        for (a, b) in ((x0 + .6, -8.2), (-6.8, -.7), (.7, 6.8), (8.2, x1 - .6)): y = y0 + rh * i; z = zf - rw * i - .55; m.bx(a, b, y + .36, y + .42, z - .18, z + .18, 'whitewood', c=[(.45, .6, .75), (.8, .5, .4)][i % 2]); [m.box(a + (b - a) * q, y + .18, z, .06, .36, .24, 'galva', skip='-y+y') for q in (.08, .5, .92)]
    # 背壁・側面・柱・屋根
    wall(m, (x1, zb - 1.6), (x0, zb - 1.6), 0, 7.0, 'tin', 'tin', .08, tint=hexc('#a8b4a6'), itint=hexc('#c0c4b8'), opens=[W_(a, a + 1.8, .05, 2.3, 'panel', back='win_dark', dp=.08) for a in (4, 12, 18, 25)])
    for s in (-1, 1): x = s * W / 2; pts = [(zf, 0)] + sum([[(zf - rw * i, y0 + rh * i), (zf - rw * (i + 1), y0 + rh * i)] for i in range(n)], []) + [(zb - 1.6, yt), (zb - 1.6, 0)]; q = [(x, y, z) for z, y in pts]; m.poly(q[::-1] if s < 0 else q, 'concrete') if False else [m.poly((lambda q: q if s > 0 else q[::-1])([(x, 0, zf - rw * i), (x, 0, zf - rw * (i + 1)), (x, y0 + rh * i, zf - rw * (i + 1)), (x, y0 + rh * i, zf - rw * i)]), 'concrete') for i in range(n)]; m.poly((lambda q: q if s > 0 else q[::-1])([(x, 0, zb), (x, 0, zb - 1.6), (x, yt, zb - 1.6), (x, yt, zb)]), 'concrete')
    for x in np.linspace(x0 + .4, x1 - .4, 6): m.tube([(x, 0 if False else yt - .1, zb - 1.2), (x, 6.9, zb - 1.2)], .11, 8, 'galva', c=(.75, .85, .8)); m.tube([(x, 5.0, zb - 1.2), (x, 7.35, zf - 2.6)], .07, 6, 'galva', c=(.75, .85, .8)); m.box(x, 7.3, (zf + zb - 1.6) / 2 + .4, .16, .26, zf - zb + 2.6, 'galva', c=(.75, .85, .8), rx=-.075); m.COLc(x, 4.5, zb - 1.2, .25, 5, .25)
    q = [(x0 - .5, 7.98, zf + .9), (x1 + .5, 7.98, zf + .9), (x1 + .5, 7.1, zb - 2.1), (x0 - .5, 7.1, zb - 2.1)]
    for lod in (0, 1):
        with (m.lod1() if lod else m.at()): m.poly(q, 'tin', u=(1, 0, 0), c=hexc('#8fb09c')); m.poly([(a, b - .06, c) for a, b, c in q][::-1], 'tin', u=(1, 0, 0), c=(.9, .9, .85)); m.bx(x0 - .5, x1 + .5, 7.62, 8.1, zf + .88, zf + .95, 'paint', c=(.2, .42, .32))
    with m.lod1(): m.poly([(x0, y0, zf), (x1, y0, zf), (x1, yt, zb), (x0, yt, zb)], 'concrete', u=(1, 0, 0)); m.poly([(x0, 0, zf), (x1, 0, zf), (x1, y0, zf), (x0, y0, zf)], 'concrete', u=(1, 0, 0))
    sign(m, 'sg_race', 0, 8.0, zf + 1.02, 9.2, 1.3, d=.08); rail(m, x0, x1, zf + .1, .0, 1.05, 12, 'galva', (.9, .95, .9)); rail(m, x0, x1, zf - .05, y0, .9, 12); m.COL(x0, x1, 0, y0 + .9, zf - .08, zf + .1)
    for s in (-1, 1):   # 階段(横)
        for i in range(4): a = s * (W / 2 + .35 * (4 - i) + 0); m.bx(min(s * W / 2, a), max(s * W / 2, a), 0, y0 * (i + 1) / 5, zf - 2.2, zf - .4, 'concrete', skip='-y'); m.COL(min(s * W / 2, a), max(s * W / 2, a), 0, y0 * (i + 1) / 5, zf - 2.2, zf - .4)
    m.EMP('SPAWN_seat', 0, y0 + rh * 3 + .42, zf - rw * 3 - .5); m.EMP('LIGHT_a', -8, 6.8, 0); m.EMP('LIGHT_b', 8, 6.8, 0)
@B('bathhouse', 'bath')
def bathhouse(m):
    m.kstep = 0.37; W, D, h = 11.5, 9.0, 4.2; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; k = dict(koshi=(1.3, 'tile'), kcolor=(.55, .75, .85)); foundation(m, x0, x1, z0, z1, .3)
    wall(m, (x0, z1), (x1, z1), .3, h, opens=[W_(.8, 3.0, 2.1, 3.15, back='win_lace', n=3), W_(4.35, 7.15, .32, 2.6, 'door', back='win_dark', grid=(5, 1)), W_(8.5, 10.7, 2.1, 3.15, back='win_lace', n=3)], **k); wall(m, (x1, z1), (x1, z0), .3, h, opens=[W_(1.5, 4.0, 2.3, 3.15, n=3, back='win_lace'), W_(5, 7.5, 2.3, 3.15, n=3, back='win_lace')], **k); wall(m, (x1, z0), (x0, z0), .3, h, opens=[W_(2, 3, .32, 2.3, 'steel')], **{**k, 'ext': 'tin', 'tint': hexc('#b9b2a2')}); wall(m, (x0, z0), (x0, z1), .3, h, opens=[W_(1.5, 4.0, 2.3, 3.15, n=3, back='win_lace'), W_(5, 7.5, 2.3, 3.15, n=3, back='win_lace')], **k)
    hip_roof(m, 0, 0, W, D, h, .52, .95, gable=2.4, rafters=.6, rh=.36); m.COL(x0, x1, 0, h, z0, z1)
    # 唐破風の玄関
    zp = z1 + 2.0; N = 14; T = np.linspace(-1, 1, N + 1); f = lambda t: 3.35 + .95 * (.5 + .5 * math.cos(PI * t)) ** 1.15 + .16 * max(0, abs(t) - .8) / .2; w = 2.7
    for i in range(N):
        a, b = T[i], T[i + 1]; xa, xb, ya, yb = a * w, b * w, f(a), f(b); m.poly([(xa, ya + .1, zp + .4), (xb, yb + .1, zp + .4), (xb, yb + .1, z1 - .1), (xa, ya + .1, z1 - .1)], 'kawara', u=(1, 0, 0), t0=None); m.poly([(xb, yb - .14, zp + .38), (xa, ya - .14, zp + .38), (xa, ya - .14, z1), (xb, yb - .14, z1)], 'beam', u=(0, 0, 1)); m.poly([(xa, ya - .2, zp + .4), (xb, yb - .2, zp + .4), (xb, yb + .1, zp + .4), (xa, ya + .1, zp + .4)], 'beam', c=(1.3, 1.1, .9)); m.poly([(xa, 3.0, zp), (xb, 3.0, zp), (xb, max(3.0, yb - .14), zp), (xa, max(3.0, ya - .14), zp)], 'plaster')
    ridge(m, (0, f(0) + .08, z1), (0, f(0) + .08, zp + .4), WHITE, .16, .24, (False, True)); posts(m, (-2.2, 2.2), zp, 0, 3.05, .2, col=True); m.bx(-2.5, 2.5, 2.8, 3.05, zp - .1, zp + .1, 'beam', c=(1.2, 1, .9)); m.bx(-2.6, 2.6, 0, .3, z1, zp + .35, 'granite', skip='-y-z'); m.COL(-2.6, 2.6, 0, .3, z1, zp + .35); sign(m, 'sg_bath', 0, 2.62, zp + .13, 2.4, .5)
    for s in (1, -1): q = [(-1.35, 1.75, z1 + .12), (1.35, 1.75, z1 + .12), (1.35, 2.55, z1 + .12), (-1.35, 2.55, z1 + .12)]; m.cellq(*(q if s > 0 else [q[1], q[0], q[3], q[2]]), 'noren_yu')
    # 煙突
    cx, cz = 3.4, z0 - 1.4; H = 16; m.lathe([(.62, 0), (.62, .4), (.55, .45), (.4, H - .3), (.46, H - .28), (.46, H), (.34, H), (.32, H - 1)], cx, 0, cz, 14, 'concrete', c=(1.0, .98, .95)); m.COLc(cx, H / 2, cz, .95, H, .95); [m.lathe([(.56 - y * .0095, 0), (.57 - y * .0095, .02), (.57 - y * .0095, .1), (.56 - y * .0095, .12)], cx, y, cz, 12, 'rust') for y in (4, 8, 12)]
    m.box(cx, 11.2, cz + .58, .95, 4.4, .1, 'paint', cells={'+z': 'sg_bath_v'}); m.box(cx, 11.2, cz - .58, .95, 4.4, .1, 'paint', cells={'-z': 'sg_bath_v'}); [m.box(cx + .5, .6 + i * .5, cz, .06, .03, .4, 'rust') for i in range(29)]
    with m.lod1(): m.tube([(cx, 0, cz), (cx, H, cz)], [.55, .42], 7, 'concrete'); m.cellq((cx - .47, 9, cz + .62), (cx + .47, 9, cz + .62), (cx + .47, 13.4, cz + .62), (cx - .47, 13.4, cz + .62), 'sg_bath_v')
    m.bx(-2.5, 2.5, 0, 3.0, z0 - 2.6, z0, 'tin', c=hexc('#a4886e'), skip='-y'); m.COL(-2.5, 2.5, 0, 3, z0 - 2.6, z0); m.poly([(-2.7, 3.3, z0 + .0), (-2.7, 2.95, z0 - 2.9), (2.7, 2.95, z0 - 2.9), (2.7, 3.3, z0)][::-1], 'tin', u=(1, 0, 0), c=(.8, .7, .6)); [m.tube([(-4.8 + (i % 6) * .3, .15 + (i // 6) * .27, z0 - .1), (-4.8 + (i % 6) * .3, .15 + (i // 6) * .27, z0 - 1.0)], .13, 6, 'beam', c=(1.6, 1.4, 1.2)) for i in range(15)]; m.EMP('LIGHT_front', 0, 2.5, z1 + 1.2); m.EMP('LIGHT_smoke', cx, H, cz)
@B('garage', 'garage')
def garage(m):
    W, D, h = 12, 8.5, 4.4; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; T = hexc('#9db0b8'); k = dict(ext='tin', inn='tin', tint=T, itint=(.9, .9, .86), th=.1); m.bx(x0, x1, 0, .1, z0, z1, 'concrete', skip='-y'); m.COL(x0, x1, -.1, .1, z0, z1); m.bx(x0, x1, .0, .1, z1, z1 + 1.5, 'concrete', skip='-y-z', c=(.85, .85, .85)); m.COL(x0, x1, -.1, .1, z1, z1 + 1.5)
    wall(m, (x0, z1), (x1, z1), .1, h, opens=[W_(.4, 4.0, .1, 3.5, 'none'), W_(4.4, 8.0, .1, 3.5, 'none'), W_(8.6, 9.7, .1, 2.2, 'steel'), W_(10.1, 11.6, 1.1, 2.2, back='win_dark', c=SILVER)], **k); wall(m, (x1, z1), (x1, z0), .1, h, opens=[W_(1, 2.8, 1.2, 2.3, c=SILVER, back='win_dark')], **k); wall(m, (x1, z0), (x0, z0), .1, h, **k); wall(m, (x0, z0), (x0, z1), .1, h, opens=[W_(3, 6, 2.2, 3.3, n=3, c=SILVER, back=None)], **k)
    gable_roof(m, 0, 0, W, D, h, .22, .02, .4, 'tin', hexc('#8a6f62'), 'tin', T, oni=False, rafters=0); m.poly([(x0, h - .02, z0), (x1, h - .02, z0), (x1, h - .02, z1), (x0, h - .02, z1)], 'tin', u=(0, 0, 1), c=(.55, .55, .52)); wall(m, (2.3, z1), (2.3, z0), .1, h, 'plaster', 'plaster', .1, lod=False)
    for a in (.4, 4.4): m.bx(x0 + a, x0 + a + 3.6, 3.5, 3.85, z1 - .35, z1 - .05, 'galva', c=(.8, .8, .8)); m.bx(x0 + a, x0 + a + 3.6, 3.2, 3.5, z1 - .1, z1 - .06, 'galva', c=(.75, .75, .75))
    m.bx(x0 - .1, x1 + .1, h - .55, h + .95, z1 + .02, z1 + .14, 'paint', c=(.9, .85, .55)); m.cellq((x0 + .6, h - .4, z1 + .16), (x1 - .6, h - .4, z1 + .16), (x1 - .6, h + .85, z1 + .16), (x0 + .6, h + .85, z1 + .16), 'sg_garage')
    with m.lod1(): m.cellq((x0 - .1, h - .55, z1 + .16), (x1 + .1, h - .55, z1 + .16), (x1 + .1, h + .95, z1 + .16), (x0 - .1, h + .95, z1 + .16), 'sg_garage')
    with m.part('INT_garage', (0, 0, 0)):
        with m.at(-2, .1, z0 + .45): m.box(0, .45, 0, 3.2, .9, .6, 'rust', c=(.9, 1.1, 1.2)); m.box(0, .92, 0, 3.3, .06, .7, 'wplank', c=(.7, .6, .5)); [m.box(x, 1.06, .05, .35, .22, .3, 'paint', c=c) for x, c in ((-1.1, (.75, .2, .15)), (.2, (.2, .3, .5)), (1.1, (.5, .5, .5)))]; m.box(0, 1.7, -.3, 3.0, 1.0, .04, 'whitewood', c=(.7, .6, .5)); [m.box(-1.3 + i * .22, 1.7 + .12 * math.sin(i * 2), -.26, .035, .4 + .12 * math.cos(i * 3), .02, 'galva') for i in range(12)]
        for i in range(8): x = x0 + .75 + (i % 2) * .75; y = .1 + (i // 4) * .0 + (i // 2) * .22; m.lathe([(.2, 0), (.3, .0), (.33, .04), (.33, .18), (.3, .22), (.2, .22), (.17, .16), (.17, .06), (.2, 0)], x, y, z0 + 1.3 + 0 * i, 14, mat='M_plastic', c=(.06, .06, .06))
        for x in (-4.3, -.9 + .6): m.box(x, .35, -.6, .5, .5, .12, 'paint', c=(.8, .5, .1)) if False else None
        m.lathe([(.29, 0), (.3, .02), (.3, .86), (.29, .88), (0, .87)], 1.6, .1, z0 + .6, 14, 'rust', c=(1.2, .9, .7)); m.lathe([(.29, 0), (.3, .02), (.3, .86), (.29, .88), (0, .87)], 1.6, .1, z0 + 1.3, 14, 'paint', c=(.2, .35, .55)); [m.box(x, 2.0, z, .24, 3.8, .24, 'galva', c=(.9, .6, .2)) for x, z in ((-5.3, 0), (-2.7, 0))]; m.box(-4.0, 3.9, 0, 3.0, .2, .3, 'galva', c=(.9, .6, .2)); m.box(-4, 1.05 - .6, .6, .3, .12, 3.2, 'galva', c=(.9, .6, .2)) if False else None
    m.COLc(-2, .5, z0 + .45, 3.2, 1, .7); m.COLc(x0 + 1.1, .5, z0 + 1.3, 1.5, 1, .7); m.COLc(1.6, .5, z0 + .95, .6, .9, 1.3); [m.COLc(x, 2, 0, .24, 3.8, .24) for x in (-5.3, -2.7)]; m.COL(2.3, x1, 0, h, z0, z1); ac_unit(m, x1 + .28, .5, PI / 2); m.lathe([(.29, 0), (.3, .02), (.3, .86), (.29, .88), (0, .87)], 5.2, .1, z1 + .7, 14, 'rust', c=(1.2, 1, .8)); m.COLc(5.2, .5, z1 + .7, .6, .9, .6); m.EMP('LIGHT_a', -2, 3.6, 0); m.EMP('SPAWN_mechanic', -2, .1, 1.2); m.EMP('SPAWN_car', 0, .1, z1 + 5)
@B('gasstand', 'gas')
def gasstand(m):
    m.bx(-7, 7, 0, .12, -5, 5.2, 'concrete', skip='-y', c=(.95, .95, .95)); m.COL(-7, 7, -.1, .12, -5, 5.2); W = (1.0, 1.0, .98); R = hexc('#c8432c')
    m.bx(-6, 5, 4.4, 4.95, -1.2, 5.0, 'paint', c=W); m.bx(-6.03, 5.03, 4.5, 4.72, -1.23, 5.03, 'paint', c=R); m.COL(-6, 5, 4.4, 4.95, -1.2, 5)
    m.box(-.5, 4.385, 2, .3, .04, 4, 'paint'); [m.cellq((x - .25, 4.38, .9), (x + .25, 4.38, .9), (x + .25, 4.38, 3.1), (x - .25, 4.38, 3.1), 'white', mat='M_window') for x in (-3.6, 0, 3)]; m.cellq((-4.0, 4.38, 5.045), (3.0, 4.38, 5.045), (3.0, 4.98, 5.045), (-4.0, 4.98, 5.045), 'sg_gas') if False else sign(m, 'sg_gas', -.5, 4.95, 5.06, 5.4, 1.0, d=.08)
    for x in (-3.3, 2.3): m.box(x, 2.26, 1.9, .32, 4.28, .32, 'paint', c=W, skip='-y+y'); m.COLc(x, 2.2, 1.9, .34, 4.4, .34); m.box(x, .2, 1.9, 1.0, .18, 3.0, 'concrete', c=(1.2, 1.15, .8)); m.COLc(x, .2, 1.9, 1.0, .18, 3)
    for x in (-3.3, 2.3):
        for z in (.95, 2.9):
            with m.at(x, .29, z, PI / 2 if x < 0 else -PI / 2): m.box(0, .72, 0, .62, 1.4, .42, 'paint', c=(.92, .92, .9), bev=.02); m.box(0, 1.2, .215, .5, .3, .02, 'rubber', cells={'+z': 'gauge'}); m.box(0, .75, .215, .56, .28, .02, 'paint', c=R); m.box(0, 1.45, 0, .62, .1, .44, 'paint', c=R); m.tube([(.33, 1.1, 0), (.5, .7, .1), (.45, .2, .15), (.36, .6, .1), (.36, .95, .06)], .022, 5, 'rubber'); m.box(.37, .98, .05, .05, .2, .12, 'rubber', c=(1.2, .3, .2))
            m.COLc(x, 1.0, z, .5, 1.5, .7)
    # 事務所
    x0, x1, z0, z1 = -5.8, 1.6, -4.8, -1.6; k = dict(ext='siding', tint=(1.04, 1.04, 1.02), koshi=(.7, 'tile')); wall(m, (x0, z1), (x1, z1), .12, 3.1, opens=[W_(.4, 3.6, .8, 2.5, c=SILVER, n=3, back='win_dark'), W_(4.2, 6.2, .14, 2.4, c=SILVER, back='win_dark', sill=False)], **k); wall(m, (x1, z1), (x1, z0), .12, 3.1, **k); wall(m, (x1, z0), (x0, z0), .12, 3.1, opens=[W_(2, 3.6, 1.2, 2.2, c=SILVER)], **k); wall(m, (x0, z0), (x0, z1), .12, 3.1, **k); m.bx(x0 - .2, x1 + .2, 3.1, 3.4, z0 - .2, z1 + .35, 'paint', c=W); m.COL(x0, x1, 0, 3.4, z0, z1)
    with m.lod1(): m.bx(-6, 5, 4.4, 4.95, -1.2, 5.0, 'paint', c=R); m.bx(x0 - .2, x1 + .2, 3.1, 3.4, z0 - .2, z1 + .35, 'paint', c=W); [m.box(x, 2.26, 1.9, .32, 4.28, .32, 'paint', c=W) for x in (-3.3, 2.3)]
    m.box(6.2, 1.9, 4.6, .12, 3.8, .12, 'galva'); m.box(6.2, 2.9, 4.6, 1.1, 2.2, .14, 'paint', cells={'+z': 'sg_gas_price', '-z': 'sg_gas_price'}); m.COLc(6.2, 2, 4.6, .9, 4, .2); [m.lathe([(.2, 0), (.3, .0), (.33, .04), (.33, .18), (.3, .22), (.2, .22), (.17, .16), (.17, .06), (.2, 0)], 2.5, .12 + i * .22, -3.4, 12, mat='M_plastic', c=(.06, .06, .06)) for i in range(4)]; m.COLc(2.5, .55, -3.4, .66, .9, .66); m.EMP('LIGHT_a', -3.6, 4.2, 2); m.EMP('LIGHT_b', 3, 4.2, 2); m.EMP('SPAWN_clerk', 0, .12, -.8)
@B('shed', 'shed')
def shed(m):
    W, D, h = 4.6, 3.6, 2.4; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; k = dict(ext='tin', inn='tin', th=.05); wall(m, (x0, z1), (x1, z1), 0, h + .45, opens=[W_(.5, 3.0, .02, 2.1, 'none')], tint=(.86, .8, .74), **k); wall(m, (x1, z1), (x1, z0), 0, h, tint=hexc('#8ea39a'), **k); wall(m, (x1, z0), (x0, z0), 0, h, tint=(.7, .62, .55), **k); wall(m, (x0, z0), (x0, z1), 0, h, tint=hexc('#8ea39a'), opens=[W_(1, 2.2, 1.1, 1.8, 'wood', back='win_dark', band='beam')], **k)
    for s, x in ((1, x1), (-1, x0)): q = [(x, h, z1), (x, h, z0), (x, h + .45, z1)]; m.poly(q if s > 0 else [q[0], q[2], q[1]], 'tin', c=hexc('#8ea39a'))
    q = [(x0 - .3, h + .52, z1 + .45), (x1 + .3, h + .52, z1 + .45), (x1 + .3, h + .0, z0 - .3), (x0 - .3, h + .0, z0 - .3)]
    for lod in (0, 1):
        with (m.lod1() if lod else m.at()): m.poly(q, 'tin', u=(1, 0, 0), c=(.8, .62, .5)); m.poly([(a, b - .05, c) for a, b, c in q][::-1], 'tin', u=(1, 0, 0), c=(.5, .45, .4))
    t = []; 
    for i in (0, 1, 2, 0, 2, 3): t.append(q[i])
    m.COLM(t); [m.box(x0 + .5 + i * 1.2, h + .62 - (z1 - z) * .125, z, .22, .16, .16, 'concrete') for i, z in ((0, 1.2), (1, .2), (2, 1.0), (3, -.8))]; posts(m, (x0 + .5, x0 + 3.0), z1 - .02, 0, 2.15, .1); m.bx(x0 + .4, x0 + 3.1, 2.05, 2.18, z1 - .08, z1 + .03, 'beam')
    m.poly([(x0, .02, z1), (x1, .02, z1), (x1, .02, z0), (x0, .02, z0)], 'concrete', c=(.7, .58, .45)); m.box(1.5, .5, -1.2, 1.2, 1.0, .7, 'whitewood', c=(.7, .6, .5)); m.COLc(1.5, .5, -1.2, 1.2, 1, .7); [m.lathe([(.18, 0), (.26, .15), (.26, .5), (.2, .6), (0, .62)], -1.8 + i * .55, 0, -1.3, 8, 'straw', c=(1, .95, .85)) for i in range(3)]; m.tube([(-2.15, 0, .9), (-2.2, 1.6, 1.0)], .02, 5, 'beam', c=(1.5, 1.3, 1.1))
@B('greenhouse', 'farm')
def greenhouse(m):
    W, L, h = 5.4, 18, 2.9; n = 10; N = 12; f = lambda t: (-W / 2 * math.cos(PI * t) if True else 0, (h - 1.1) * math.sin(PI * t) + 1.1 if 0 < t < 1 else 1.1); pts = [(-W / 2, 0)] + [f(t) for t in np.linspace(0, 1, n + 1)] + [(W / 2, 0)]
    for i in range(N + 1): z = -L / 2 + L * i / N; m.tube([(x, y, z) for x, y in pts], .022, 4, 'galva', caps=False)
    [m.tube([(x, y - .03, -L / 2), (x, y - .03, L / 2)], .018, 4, 'galva') for x, y in (pts[1], pts[4], pts[6], pts[8], pts[11])]; c = (.92, .97, .98); g = 7
    with m.part('BRK_vinyl_0', (0, 1.4, 0), dict(brk='vinyl'), ao=False):
        for i in range(len(pts) - 1): (xa, ya), (xb, yb) = pts[i], pts[i + 1]; m.plain([(xa, ya + .02, L / 2), (xa, ya + .02, -L / 2), (xb, yb + .02, -L / 2), (xb, yb + .02, L / 2)][::-1], 'M_glass', (1.5, 1.6, 1.6) if False else (1, 1, 1), g)
        for s in (1, -1): q = [(x, y, s * L / 2) for x, y in pts]; m.plain(q if s < 0 else q[::-1], 'M_glass', (1, 1, 1)) if s < 0 else None
    for s in (1, -1): [m.box(x, 1.05, s * L / 2, .05, 2.1, .05, 'galva') for x in (-.7, .7)]; m.box(0, 2.1, s * L / 2, 1.45, .05, .05, 'galva'); m.box(0, 1.0, -L / 2, 1.35, .04, .04, 'galva')
    for s in (-1, 1): m.COL(s * W / 2 - .05, s * W / 2 + .05, 0, 1.6, -L / 2, L / 2); m.bx(s * 1.45 - .75, s * 1.45 + .75, 0, .22, -L / 2 + .6, L / 2 - .8, 'beam', c=(.75, .62, .5), skip='-y')
    m.COL(-W / 2, W / 2, 0, 2.2, -L / 2 - .05, -L / 2 + .05); r = np.random.default_rng(4)
    for s in (-1, 1):
        for k_ in (-.38, .38):
            for i in range(14): z = -L / 2 + 1 + i * 1.2; x = s * 1.45 + k_; hh = r.uniform(.9, 1.3); leafcross(m, x, .2, z, .85, hh, 'tomato')
    with m.lod1(): 
        for i in range(0, len(pts) - 1): (xa, ya), (xb, yb) = pts[i], pts[i + 1]; m.poly([(xa, ya, -L / 2), (xa, ya, L / 2), (xb, yb, L / 2), (xb, yb, -L / 2)], 'galva', u=(0, 0, 1), c=(.95, 1, .95))
def leafcross(m, x, y, z, w, h, cell):
    # 建物GLBに葉テクスチャを増やさないため、低木はベタ色の菱形葉塊で表す
    r = m.rng; m.tube([(x, y, z), (x, y + h, z)], .012, 3, 'paint', c=(.3, .4, .2), caps=False)
    for i in range(5):
        a = r.uniform(0, 6.28); yy = y + h * (.25 + .17 * i); l = w * .5 * r.uniform(.7, 1.1); d = V(math.cos(a), .15, math.sin(a)); s = V(-math.sin(a), 0, math.cos(a)); p = V(x, yy, z); t = r.uniform(.8, 1.2); q = [p, p + d * l * .5 + s * l * .28, p + d * l + V(0, -.08, 0), p + d * l * .5 - s * l * .28]; m.plain(q, 'M_plastic', (.19 * t, .31 * t, .13 * t)); m.plain(q[::-1], 'M_plastic', (.21 * t, .33 * t, .15 * t))
        if i % 2: m.sphere(*(p + d * l * .45 + V(0, -.07, 0)), .045, 4, 2, mat='M_plastic', c=(.75, .14, .08))
@B('warehouse', 'warehouse')
def warehouse(m):
    W, D, h = 13, 10, 5.0; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; T = hexc('#aab6a4'); k = dict(ext='tin', tint=T, koshi=(.9, 'cblock')); wall(m, (x0, z1), (x1, z1), 0, h, opens=[W_(1.0, 5.6, .05, 3.8, 'shutter'), W_(6.6, 11.2, .05, 3.8, 'shutter'), W_(11.8, 12.7, .05, 2.1, 'steel')], **k); wall(m, (x1, z1), (x1, z0), 0, h, opens=[W_(2, 4.4, 2.2, 3.15, c=SILVER, back='win_dark'), W_(6, 8.4, 2.2, 3.15, c=SILVER, back='win_dark')], **k); wall(m, (x1, z0), (x0, z0), 0, h, **k); wall(m, (x0, z0), (x0, z1), 0, h, opens=[W_(2, 4.4, 2.2, 3.15, c=SILVER, back='win_dark'), W_(6, 8.4, 2.2, 3.15, c=SILVER, back='win_dark')], **k)
    gable_roof(m, 0, 0, W, D, h, .28, .5, .4, 'tin', hexc('#7d8f9b'), 'tin', T, oni=False, rafters=0); m.COL(x0, x1, 0, h, z0, z1); downspout(m, x1 - .1, z1 + .5, 4.8, z1 + .06); [m.box(-4.6 + i * 1.15, .08, z1 + .8, 1.05, .14, 1.05, 'whitewood', c=(.8, .7, .6)) for i in range(2)]; m.lathe([(.29, 0), (.3, .02), (.3, .86), (.29, .88), (0, .87)], 5.9, 0, z1 + .5, 12, 'rust'); m.COLc(5.9, .44, z1 + .5, .6, .88, .6); sign(m, 'crate_lab', 0, 4.35, z1 + .05, 2.6, 1.0)
def shotengai(m, cell, W, D, h, T, tentc, extra):
    m.kstep = .36; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; k = dict(ext='tin', tint=hexc('#a59c8c')); fr = dict(ext='plaster', tint=T); H = 5.9
    wall(m, (x0, z1), (x1, z1), 0, H, opens=extra + [W_(.9, W / 2 - .4, 3.7, 4.95, back='win_curtain2', c=SILVER), W_(W / 2 + .4, W - .9, 3.7, 4.95, back='win_dark', c=SILVER)], **fr); wall(m, (x1, z1), (x1, z0), 0, h, opens=[W_(D - 2.4, D - 1, 1.2, 2.2, back='win_dark'), W_(4.0, 5.3, 3.25, 4.25, back='win_curtain2', c=SILVER)], **k); wall(m, (x1, z0), (x0, z0), 0, h, opens=[W_(1, 2, .05, 2.1, 'steel'), W_(3, 4.6, 3.6, 4.6)], **k); wall(m, (x0, z0), (x0, z1), 0, h, opens=[W_(1.0, 2.2, 3.3, 4.2, back='win_dark', c=SILVER), W_(3.6, 4.4, 1.55, 2.15, back='win_dark', c=SILVER)], **k); gable_roof(m, 0, -.15, W, D - .3, h, .35, .35, .15, c=(1, .95, .9), wallband='tin', wtint=hexc('#a59c8c'), rafters=0, axis='x')
    m.bx(x0 - .05, x1 + .05, h, H + .35, z1 - .1, z1 + .12, 'plaster', c=T); m.bx(x0 - .1, x1 + .1, H + .35, H + .45, z1 - .15, z1 + .18, 'galva', c=(.75, .72, .68)); sign(m, cell, 0, 3.19, z1 + .3, W - .9, .68, d=.12)
    with m.lod1(): m.bx(x0 - .05, x1 + .05, h, H + .35, z1 - .1, z1 + .12, 'plaster', c=T)
    q = [(x0 + .1, 2.36, z1 + 1.0), (x1 - .1, 2.36, z1 + 1.0), (x1 - .1, 2.74, z1), (x0 + .1, 2.74, z1)]; 
    with m.part('VAR_tent', (0, 0, 0)):     # 庇は2種(布とトタン)。ゲーム側が1軒ずつどちらかを出し、布の M_paint の色を変える
        m.plain(q, 'M_paint', tentc); m.plain([(a, b - .02, c) for a, b, c in q][::-1], 'M_paint', tentc); m.plain([(x0 + .1, 2.16, z1 + 1.0), (x1 - .1, 2.16, z1 + 1.0), (x1 - .1, 2.36, z1 + 1.0), (x0 + .1, 2.36, z1 + 1.0)], 'M_paint', tentc)
    lo = m.lod; m.lod = None
    with m.part('VAR_eave', (0, 0, 0), ao=False): hisashi(m, x0 + .06, x1 - .06, 2.70, z1, 1.05, 'tin', (.60, .57, .53), .34); [m.tube([(x, 2.02, z1 + .03), (x, 2.36, z1 + .82)], .016, 5, 'galva', c=(.62, .60, .56)) for x in np.linspace(x0 + .5, x1 - .5, 4)]; m.bx(x0 + .06, x1 - .06, 2.29, 2.36, z1 + 1.02, z1 + 1.06, 'beam', c=(.62, .52, .44))
    m.lod = lo; m.COL(x0, x1, 0, h, z0, z1); ac_unit(m, x1 + .28, -1, PI / 2); meter(m, x1, 1.8, 1.4, PI / 2)
@B('shop_a', 'shop')
def shop_a(m):
    shotengai(m, 'sg_shopa', 6.2, 7.2, 5.2, hexc('#dfe4dc'), (.42, .62, .55), [W_(.4, 3.4, .5, 2.4, c=SILVER, n=2, back='win_curtain2'), W_(3.9, 5.7, .06, 2.35, c=SILVER, n=2, back='win_dark', sill=False)]); z = 3.62; m.cyl(2.85, 1.1, z + .25, .1, 1.0, 10, cell='barber'); m.lathe([(.12, 0), (.13, .03), (.1, .08), (0, .1)], 2.85, 2.1, z + .25, 10); m.cyl(2.85, 1.0, z + .25, .13, .1, 10); m.box(2.85, 1.05, z + .1, .06, .06, .25, 'galva'); m.box(-2.4, .3, z + .4, 1.0, .5, .35, 'paint', c=(.7, .72, .68)); [shrub(m, -2.7 + i * .3, .66 - .17, z + .4, .17 * 1.5, .17 * 1.9, n=34) for i in range(3)]; m.EMP('LIGHT_front', 0, 2.3, z + .8)
@B('shop_b', 'shop')
def shop_b(m):
    shotengai(m, 'sg_shopb', 7.0, 7.4, 5.0, hexc('#d6c4a2'), (.72, .46, .40), [W_(.4, 3.5, .06, 2.42, 'shutter'), W_(3.7, 6.6, .06, 2.42, 'shutter')]); z = 3.7; m.box(-2.9, 4.4, z + .5, .7, .7, .3, 'rubber', cells={'-x': 'clock', '+x': 'clock', '+z': 'clock'}); m.box(-2.9, 4.4, z + .2, .08, .08, .4, 'galva'); [m.cellq((-2.5 + i * .6, 1.0, z + -.02), (-2.05 + i * .6, 1.0, z - .02), (-2.05 + i * .6, 1.6, z - .02), (-2.5 + i * .6, 1.6, z - .02), p) for i, p in enumerate(('poster_race', 'poster_bon'))]
@B('stall', 'shop')
def stall(m):
    W, D = 2.7, 1.9
    for x in (-W / 2, W / 2):
        for z, y in ((D / 2, 2.35), (-D / 2, 2.1)): m.tube([(x, 0, z), (x, y, z)], .024, 5)
    R = (.82, .2, .14); n = 8
    for i in range(n): a, b = -W / 2 - .12 + (W + .24) * i / n, -W / 2 - .12 + (W + .24) * (i + 1) / n; c = R if i % 2 == 0 else (.95, .93, .86); q = [(a, 2.4, D / 2 + .3), (b, 2.4, D / 2 + .3), (b, 2.12, -D / 2 - .15), (a, 2.12, -D / 2 - .15)]; m.poly(q, 'paint', c=c); m.poly([(x, y - .015, z) for x, y, z in q][::-1], 'paint', c=c)
    q = [(-W / 2 - .1, 1.92, D / 2 + .31), (W / 2 + .1, 1.92, D / 2 + .31), (W / 2 + .1, 2.44, D / 2 + .31), (-W / 2 - .1, 2.44, D / 2 + .31)]; m.cellq(*q, 'sg_yakisoba'); m.cellq(q[1], q[0], q[3], q[2], 'sg_yakisoba')
    for s in (1, -1): x = s * (W / 2 + .1); q = [(x, 1.92, D / 2 + .3), (x, 1.92, -D / 2 + .3), (x, 2.24, -D / 2 + .3), (x, 2.42, D / 2 + .3)]; m.cellq(*(q if s > 0 else [q[1], q[0], q[3], q[2]]), 'sg_tako')
    m.box(0, .8, D / 2 - .35, W - .1, .05, .75, 'whitewood'); m.cellq((-W / 2 + .05, .08, D / 2 + .03), (W / 2 - .05, .08, D / 2 + .03), (W / 2 - .05, .8, D / 2 + .03), (-W / 2 + .05, .8, D / 2 + .03), 'fab_futon'); m.box(-.45, .86, D / 2 - .4, 1.1, .09, .6, 'rubber'); m.box(-.45, .92, D / 2 - .4, .85, .05, .42, 'straw', c=(.8, .5, .3), bev=.02); m.box(.8, .95, D / 2 - .4, .7, .22, .4, 'whitewood', cells={'+y': 'goods0'}); [m.lathe([(.04, 0), (.045, .12), (.015, .16), (.01, .2), (0, .2)], .35 + i * .1, .83, D / 2 - .2, 6, mat='M_plastic', c=c) for i, c in enumerate(((.7, .1, .05), (.2, .1, .05)))]; m.lathe([(.17, 0), (.18, .02), (.18, .5), (.12, .6), (0, .62)], 1.0, 0, -.6, 8, 'paint', c=(.6, .62, .6)); m.box(-.8, .25, -.6, .7, .5, .5, 'paint', c=(.3, .5, .8)); m.COL(-W / 2, W / 2, 0, .9, D / 2 - .72, D / 2 + .03)
    [m.lathe([(.05, 0), (.14, .06), (.16, .17), (.14, .28), (.05, .34)], x, 1.95 - .36, D / 2 + .28, 10, 'paint', cell='chochin_a') for x in (-1.1, 1.1)]; m.EMP('LIGHT_a', 0, 1.9, .3); m.EMP('SPAWN_clerk', 0, 0, -.4); m.lod = None
@B('yagura', 'festival')
def yagura(m):
    w = 1.9; H1 = 2.3; H2 = 4.7; WD = (1, .92, .8)
    for sx in (-1, 1):
        for sz in (-1, 1): m.box(sx * w, H2 / 2 + .3, sz * w, .16, H2 + .6, .16, 'whitewood', c=WD, skip='-y'); m.COLc(sx * w, H2 / 2, sz * w, .18, H2, .18)
    for y in (H1, ): m.box(0, y, 0, 2 * w + 1.0, .12, 2 * w + 1.0, 'wplank', c=(1.1, 1.05, .95)); m.COLc(0, y, 0, 2 * w + 1, .12, 2 * w + 1)
    for a in range(4):
        with m.at(0, 0, 0, a * PI / 2):
            for i in range(9): m.poly([(-w + i * 2 * w / 9, .15, w + .06), (-w + (i + 1) * 2 * w / 9, .15, w + .06), (-w + (i + 1) * 2 * w / 9, H1 - .1, w + .06), (-w + i * 2 * w / 9, H1 - .1, w + .06)], 'paint', c=(.85, .16, .13) if i % 2 == 0 else (.96, .95, .92)) if a != 2 else None
            z = w + .45; [m.box(x, H1 + .5, z, .08, .95, .08, 'whitewood', c=WD, skip='-y') for x in (-z, 0)]; m.box(0, H1 + .92, z, 2 * z, .08, .08, 'beam', c=(1.7, .6, .45)); m.box(0, H1 + .5, z, 2 * z, .06, .06, 'beam', c=(1.7, .6, .45)); m.COLc(0, H1 + .5, z, 2 * z, .95, .1) if a != 2 else None
            m.box(0, H2 - .1, w, 2 * w, .16, .12, 'whitewood', c=WD); [m.lathe([(.06, 0), (.15, .06), (.18, .19), (.15, .32), (.06, .38)], x, H2 - .62, w + .18, 9, 'paint', cell='chochin_a' if (i + a) % 2 else 'chochin_b') for i, x in enumerate((-1.3, -.43, .43, 1.3))]; [m.lathe([(.06, 0), (.15, .06), (.18, .19), (.15, .32), (.06, .38)], x, H1 - .55, w + .75, 9, 'paint', cell='chochin_b' if (i + a) % 2 else 'chochin_a') for i, x in enumerate((-1.9, -.65, .65, 1.9))]
    hip_roof(m, 0, 0, 2 * w + .1, 2 * w + .1, H2, .5, .7, 'slate', (1.7, .75, .6), rafters=0, gutter=False, rh=.14)
    with m.at(0, H1 + .06, 0, .5): taiko(m)
    for i in range(8): m.box(0, H1 * (i + .5) / 8, -w - 1.75 + i * .2, .9, .05, .24, 'wplank', c=WD); m.COLc(0, H1 * (i + .5) / 8, -w - 1.75 + i * .2, .9, .06, .26)
    [m.quad((x, .0, -w - 1.95), (x, .0, -w - 1.7), (x, H1, -w - .1), (x, H1, -w - .35), 'whitewood') or m.quad((x, .0, -w - 1.7), (x, .0, -w - 1.95), (x, H1, -w - .35), (x, H1, -w - .1), 'whitewood') for x in (-.46, .46)]
    m.EMP('LIGHT_a', 0, 4.2, 0); m.EMP('SPAWN_drum', 0, H1 + .06, 1.0, PI); [m.EMP(f'SPAWN_chochin_{i}', math.cos(i * PI / 4) * 10, 5.2, math.sin(i * PI / 4) * 10) for i in range(8)]
    with m.lod1(): m.box(0, H1 / 2, 0, 2 * w, H1, 2 * w, 'paint', c=(.9, .4, .35)); [m.box(sx * w, 3.5, sz * w, .16, 2.6, .16, 'whitewood') for sx in (-1, 1) for sz in (-1, 1)]
