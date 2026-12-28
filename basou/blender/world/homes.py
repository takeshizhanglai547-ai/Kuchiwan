"""村の民家 house_a〜f と土蔵 kura。当たり判定の位置は第1期(houses.py)と同じ。互いに輪郭・色・傷み方を変える"""
from bfurn import *
from bfurn import _j
from barch import _h
BUILDERS = {}
def B(id, *tags):
    def d(f): BUILDERS[id] = (f, tags); return f
    return d
def W_(x0, x1, y0, y1, kind='alu', **k): return dict(x0=x0, x1=x1, y0=y0, y1=y1, kind=kind, **k)
def pots(m, x0, z, n=4, seed=0, step=.36):
    r = np.random.default_rng(seed)
    for i in range(n): s = r.uniform(.10, .16); pot(m, x0 + i * step + r.uniform(-.05, .05), z + r.uniform(-.08, .08), s, s * 1.4, [(.62, .34, .24), (.40, .40, .38), (.55, .42, .30), (.30, .36, .48)][int(r.integers(0, 4))])
def umbrellas(m, x, z, y=0, cs=((.12, .18, .34), (.50, .12, .12))):
    m.lathe([(.10, 0), (.12, .02), (.12, .46), (.105, .46), (.10, .03), (0, .03)], x, y, z, 12, 'tile', c=(.42, .52, .58)); [umbrella(m, x + .03 * i - .02, y + .02, z, .10 - .16 * i, .10 - .15 * i, c) for i, c in enumerate(cs)]
@B('house_a', 'house')
def house_a(m):
    """白漆喰と焼杉の平屋。いぶし瓦、妻入りの玄関庇、濡れ縁と戸袋"""
    W, D, h = 10.9, 7.3, 2.95; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; f = .4; T = (1.03, 1.01, .96); k = dict(koshi=(1.25, 'yakisugi'), tint=T); m.kstep = .31
    foundation(m, x0, x1, z0, z1, f); inubashiri(m, x0, x1, z0, z1, .55); dodai(m, x0, x1, z0, z1, f, .10)
    wall(m, (x0, z1), (x1, z1), f, h, opens=[W_(.95, 3.4, .5, 2.35, 'wood', back='win_shoji', n=4, grid=(1, 3)), W_(4.1, 6.6, .5, 2.35, back='win_curtain', n=4), W_(7.9, 9.7, .42, 2.4, 'door', grid=(3, 2), back='win_lace', c=(1, .95, .9))], **k)
    wall(m, (x1, z1), (x1, z0), f, h, opens=[W_(1.2, 2.8, 1.1, 2.2, back='win_curtain2'), W_(4.6, 5.4, 1.5, 2.2, back='win_lace', lattice=True)], **k); wall(m, (x1, z0), (x0, z0), f, h, opens=[W_(1, 2.6, 1.1, 2.2, back='win_dark', lattice=True), W_(4.2, 5.0, 1.5, 2.2, back='win_lace'), W_(7.6, 9.2, 1.0, 2.2)], **k); wall(m, (x0, z0), (x0, z1), f, h, opens=[W_(2.4, 4.2, 1.0, 2.2, 'wood', back='win_shoji', grid=(1, 2))], **k)
    shinkabe(m, x0, x1, z1, f, h, [.05, 3.75, 6.75, 7.75, 9.85, W - .05], 1, rails=(h - .08,)); shinkabe(m, x0, x1, z0, f, h, [.05, 3.6, 6.5, W - .05], -1, rails=(h - .08,))
    gable_roof(m, 0, 0, W, D, h, .48, .85, .7, wtint=T); tobukuro(m, x0 + .10, x0 + .88, .46, 2.38, z1 + .03, c=(.62, .58, .54)); tobukuro(m, x0 + 6.86, x0 + 7.62, .46, 2.38, z1 + .03, c=(.62, .58, .54))
    porch(m, x0 + 8.8, z1, 2.7, 1.3, 2.42, wt=T); engawa(m, x0 + .7, x0 + 6.9, .42, z1, .55); m.COL(x0 + .7, x0 + 6.9, 0, .42, z1, z1 + .55); m.box(x0 + 3.7, .1, z1 + .85, .9, .2, .4, 'granite', bev=.03); geta(m, x0 + 3.6, .2, z1 + .85, .1)
    with side(m, 'f', x0, x1, z0, z1): genkanset(m, 10.15, 1.75, .02); postbox(m, 7.24, 1.30, .22); windchime(m, 5.3, 2.42, .40); crack(m, 10.45, 2.7, .7, seed=1)
    with side(m, 'r', x0, x1, z0, z1): hisashi(m, 1.05, 2.95, 2.42); blob(m, 6.55, 1.55, .85, .48, .004, 'juraku', (.86, .74, .56), seed=3, rim=(.92, .9, .85)); crack(m, 3.5, 2.8, 1.1, seed=2); meter(m, 6.1, 1.95, .0)
    with side(m, 'b', x0, x1, z0, z1): hisashi(m, .85, 2.75, 2.42); hood(m, 3.2, 2.2); kyutoki(m, 5.6, 1.55, .02); tinpatch(m, 9.5, 10.7, .45, 1.32, .02, (.72, .62, .54)); crack(m, 6.9, 2.8, 1.2, seed=7)
    with side(m, 'l', x0, x1, z0, z1): hisashi(m, 2.2, 4.4, 2.42); blob(m, .75, 1.5, .7, .36, .004, 'juraku', (.84, .72, .55), seed=9, rim=(.92, .9, .85)); [tool(m, 5.2 + i * .28, .07, .30, t, -.16, .03) for i, t in enumerate(('kuwa', 'suki'))]
    downspout(m, x1 - .12, z1 + .72, 2.62, z1 + .06); downspout(m, x0 + .12, z0 - .72, 2.62, z0 - .06); ac_unit(m, x0 + 6.75, z1 + .75); lpg(m, x1 + .3, -2.6, PI / 2); faucet(m, x0 + .35, z1 + .72); pots(m, x0 + 9.95, z1 + 1.55, 2, 4); umbrellas(m, x0 + 7.72, z1 + .3, .13); antenna(m, x1 - 1.6, h + 1.2, -.4)
    m.COL(x0, x1, 0, h, z0, z1)
@B('house_b', 'house')
def house_b(m):
    """総二階の入母屋。青みの釉薬瓦、板の腰、二階の木の手すりに布団"""
    W, D, h = 9.1, 7.3, 2.85; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; f = .4; T = hexc('#efe3c8'); RC = (.66, .80, 1.02); k = dict(koshi=(1.1, 'shitami'), tint=T); m.kstep = .32
    foundation(m, x0, x1, z0, z1, f); inubashiri(m, x0, x1, z0, z1, .5); dodai(m, x0, x1, z0, z1, f)
    wall(m, (x0, z1), (x1, z1), f, h, opens=[W_(.6, 2.6, .43, 2.35, 'door', back='win_lace', grid=(4, 1)), W_(3.4, 8.4, .5, 2.35, n=6, back='win_shoji')], **k); wall(m, (x1, z1), (x1, z0), f, h, opens=[W_(1.5, 3.2, 1.1, 2.2)], **k); wall(m, (x1, z0), (x0, z0), f, h, opens=[W_(1.2, 2.8, 1.1, 2.2, back='win_dark', lattice=True), W_(5.8, 7.4, 1.1, 2.2)], **k); wall(m, (x0, z0), (x0, z1), f, h, opens=[W_(2.6, 4.2, 1.1, 2.2)], **k)
    w2, d2 = 7.3, 5.4; y2 = 3.35; H2 = 5.75
    for sg in (1, -1):
        hw = W / 2 + .8; R = D / 2 + .8; r = R - d2 / 2; pt = .45; L = r * math.hypot(1, pt); ye = 2.62; slope(m, (0, ye, sg * R), (sg, 0, 0), (0, pt, -sg), L, pw((0, -hw), (L, -w2 / 2)), pw((0, hw), (L, w2 / 2)), 'kawara', RC, .85, rafters=.6)
        rx = hw - w2 / 2; L2 = math.hypot(rx, r * pt); slope(m, (sg * hw, ye, 0), (0, 0, -sg), (-sg, r * pt / rx, 0), L2, pw((0, -R), (L2, -d2 / 2)), pw((0, R), (L2, d2 / 2)), 'kawara', RC, .85, rafters=.6)
        for sz in (1, -1): ridge(m, (sg * hw, ye + .02, sz * R), (sg * w2 / 2, ye + r * pt + .02, sz * d2 / 2), RC, .13, .22, (True, False), lod=False)
    xa, xb, za, zb = -w2 / 2, w2 / 2, -d2 / 2, d2 / 2; k2 = dict(tint=T, lod=True, koshi=(3.82, 'shitami'))
    wall(m, (xa, zb), (xb, zb), y2, H2, opens=[W_(.6, 3.2, 3.85, 5.3, n=4, back='win_curtain2'), W_(4.1, 6.7, 3.85, 5.3, n=4)], **k2); wall(m, (xb, zb), (xb, za), y2, H2, opens=[W_(1.8, 3.4, 4.1, 5.2)], **k2); wall(m, (xb, za), (xa, za), y2, H2, opens=[W_(1, 2.6, 4.1, 5.2, back='win_dark')], **k2); wall(m, (xa, za), (xa, zb), y2, H2, **k2)
    shinkabe(m, xa, xb, zb, y2, H2, [.05, 3.65, w2 - .05], 1, rails=(H2 - .06,)); shinkabe(m, x0, x1, z1, f, h, [.05, 2.95, W - .05], 1); hip_roof(m, 0, 0, w2, d2, H2, .5, .75, c=RC, gable=1.35, rafters=.6)
    tesuri(m, xa + .35, xb - .35, 3.66, zb + .34, .70, ends=.34); futon_hang(m, xa + 1.5, 4.40, zb + .34, 1.05, .82, 'cloth_flower', seed=1); futon_hang(m, xb - 1.7, 4.40, zb + .34, .95, .74, 'cloth_blue', seed=2); tobukuro(m, x0 + 8.44, x0 + 9.0, .46, 2.38, z1 + .03)
    with side(m, 'f', x0, x1, z0, z1): genkanset(m, .32, 1.75, .02); postbox(m, 2.98, 1.3, .04)
    with side(m, 'r', x0, x1, z0, z1): hisashi(m, 1.35, 3.35, 2.42); crack(m, 4.6, 2.7, 1.0, seed=3)
    with side(m, 'b', x0, x1, z0, z1): kyutoki(m, 4.2, 1.55, .02); hood(m, 3.2, 2.2); hisashi(m, 5.65, 7.55, 2.42)
    with side(m, 'l', x0, x1, z0, z1): hisashi(m, 2.45, 4.35, 2.42); crack(m, 1.4, 2.7, 1.3, seed=5, c=(.82, .78, .70), fill=True)
    m.box(x0 + 1.6, .1, z1 + .55, 2.4, .2, 1.0, 'granite'); m.COLc(x0 + 1.6, .1, z1 + .55, 2.4, .2, 1); umbrellas(m, x0 + .55, z1 + .25, .2); pots(m, x0 + 3.3, z1 + .32, 4, 11); ac_unit(m, x1 - .6, z1 + .4); lpg(m, x1 + .3, -2, PI / 2); meter(m, x1, 1.8, -.4, PI / 2); m.COL(x0, x1, 0, h, z0, z1); m.COL(xa, xb, h, H2, za, zb); downspout(m, x1 - .12, z1 + .75, 2.6, z1 + .07); parabola(m, xb + .20, 5.0, 1.0, .5)
@B('house_c', 'house')
def house_c(m):
    """昭和後期の二階建て。窯業サイディング+化粧スレート、洗濯物のベランダ、太陽熱温水器"""
    W, D, h = 8.2, 7.0, 5.5; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; f = .4; T = (.98, .93, .82); k = dict(ext='siding', tint=T, koshi=(2.82, 'tile'), kcolor=(.86, .74, .62)); a = SILVER; foundation(m, x0, x1, z0, z1, f); inubashiri(m, x0, x1, z0, z1, .45)
    wall(m, (x0, z1), (x1, z1), f, h, opens=[W_(.7, 3.1, .5, 2.4, c=a, back='win_lace'), W_(5.6, 6.6, .42, 2.45, 'steel', c=(.6, .42, .32))], **k); k2 = dict(ext='siding', tint=T)
    for (x, w, b) in ((x0 + .8, 2.4, 'win_curtain2'), (x0 + 5.2, 1.8, 'win_curtain')):
        with m.at(x, 3.3, z1 + .03): opening(m, w, 1.5, 'alu', c=a, back=b, z=.0)
    wall(m, (x1, z1), (x1, z0), f, h, opens=[W_(1.2, 2.8, 1.2, 2.3, c=a), W_(4.2, 5.8, 3.6, 4.7, c=a, back='win_lace')], **k2); wall(m, (x1, z0), (x0, z0), f, h, opens=[W_(1, 2.6, 1.2, 2.3, c=a, back='win_dark', lattice=True), W_(5, 5.8, 1.5, 2.2, c=a, back='win_lace', lattice=True)], **k2); wall(m, (x0, z0), (x0, z1), f, h, opens=[W_(2.2, 3.8, 3.6, 4.7, c=a)], **k2)
    for s, L in (('r', D), ('b', W), ('l', D)):
        with side(m, s, x0, x1, z0, z1): m.bx(0, L, 2.80, 2.94, 0, .035, 'paint', c=(.62, .55, .46), skip='-z-x+x', bev=.006)
    corners(m, x0, x1, z0, z1, f, h, .07, 'paint', (.80, .74, .64)); m.gutc = (.80, .77, .70); gable_roof(m, 0, 0, W, D, h, .42, .55, .5, 'slate', (.80, .74, .74), 'siding', T, oni=False, rafters=0)
    P = (.90, .87, .80); X0, X1 = x0 + .3, x0 + 3.9; m.bx(X0, X1, 2.85, 2.95, z1, z1 + 1.1, 'concrete', c=(.9, .88, .84)); m.bx(X0, X1, 2.70, 2.86, z1 + 1.02, z1 + 1.12, 'paint', c=P)
    for i in range(9): x = X0 + .03 + i * (X1 - X0 - .06) / 8; m.bx(x - .02, x + .02, 2.95, 3.95, z1 + 1.05, z1 + 1.09, 'paint', c=P, skip='-y+y'); 
    for i in range(6): m.bx(X0, X1, 3.02 + i * .15, 3.14 + i * .15, z1 + 1.09, z1 + 1.105, 'paint', c=tuple(v * (.95 + .02 * (i % 3)) for v in P), skip='-x+x'); [m.bx(x, x + .015, 3.02 + i * .15, 3.14 + i * .15, z1, z1 + 1.09, 'paint', c=P) for x in (X0, X1 - .015)]
    m.bx(X0 - .05, X1 + .05, 3.95, 4.02, z1 + 1.0, z1 + 1.14, 'galva', bev=.01); posts(m, (X0 + .1, X1 - .1), z1 + 1.0, 0, 2.85, .09, 'galva', col=True); m.COL(X0, X1, 2.8, 2.95, z1, z1 + 1.1); laundry_bar(m, X0 + .2, X1 - .2, 4.62, z1 + .72, 4); [m.tube([(x, 3.95, z1 + 1.05), (x, 4.62, z1 + .72)], .012, 5, 'galva') for x in (X0 + .2, X1 - .2)]
    with m.lod1(): m.bx(X0, X1, 2.8, 3.95, z1, z1 + 1.1, 'paint', c=P, skip='-z+y')
    m.bx(x0 + 5.0, x0 + 7.2, 2.6, 2.7, z1, z1 + 1.1, 'paint', c=(.62, .52, .43)); m.box(x0 + 6.1, .15, z1 + .7, 2.0, .3, 1.3, 'tile', c=(.75, .6, .5)); m.COLc(x0 + 6.1, .15, z1 + .7, 2, .3, 1.3); m.box(x0 + 6.1, .07, z1 + 1.5, 1.8, .14, .4, 'tile', c=(.75, .6, .5)); ac_unit(m, x1 - .55, z1 + .3); ac_unit(m, x0 + 3.4, z1 + .4, y=2.95, col=False); m.COL(x0, x1, 0, h, z0, z1); lpg(m, x0 - .28, 1, -PI / 2); meter(m, x0, 1.8, 2.2, -PI / 2)
    with side(m, 'f', x0, x1, z0, z1): genkanset(m, 6.95, 1.72, .02); postbox(m, 5.2, 1.3, .02, (.36, .38, .40)); m.bx(.65, 3.15, 2.42, 2.66, .02, .20, 'paint', c=(.84, .81, .74), bev=.012, skip='-z')
    with side(m, 'b', x0, x1, z0, z1): kyutoki(m, 3.6, 1.55, .02); hood(m, 2.95, 2.25); [m.tube([(7.3, .1, .05), (7.3, h - .3, .05)], .038, 8, 'paint', c=(.78, .75, .68))]
    with side(m, 'l', x0, x1, z0, z1): crack(m, 5.4, 2.75, 1.6, seed=4, c=(.40, .36, .32))
    pots(m, x0 + 7.35, z1 + .95, 2, 21); umbrellas(m, x0 + 5.35, z1 + .3, .3); parabola(m, X1 + .05, 4.05, z1 + 1.05, .3); downspout(m, x1 - .12, z1 + .5, 5.1, z1 + .06); downspout(m, x0 + .12, z0 - .5, 5.1, z0 - .06)
    # 太陽熱温水器(集熱板+貯湯槽+配管)
    with m.at(-1.6, h + .55 + .78, 1.9, 0, math.atan(.42)): m.box(0, 0, 0, 2, .10, 1.7, 'galva', bev=.01); [m.box(sx * .49, .054, .05, .94, .012, 1.5, mat='M_glass', c=(.5, .62, .8)) for sx in (1, -1)]; [m.box(sx * .49, .045, .05, .94, .008, 1.5, mat='M_plastic', c=(.03, .045, .07)) for sx in (1, -1)]; m.tube([(-1.02, .20, -.98), (1.02, .20, -.98)], .21, 14, 'galva', c=(.95, .95, .94)); m.tube([(.95, .1, -.98), (1.15, .0, -.6), (1.15, -.02, 1.0)], .018, 6, 'rubber')
@B('house_d', 'house')
def house_d(m):
    """赤茶の石州ふう瓦のL字平屋。黄土のモルタル壁、ひび補修、テラス屋根の物干し"""
    W, D, h = 12.0, 6.4, 2.85; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; f = .4; T = (.98, .84, .62); R = (1.50, .84, .58); k = dict(ext='mortar', tint=T, koshi=(.95, 'shitami')); m.kstep = .30; za = z0 + 9.2; xm = x1 - 4.2
    foundation(m, x0, x1, z0, z1, f); foundation(m, xm, x1, z1 - .08, za, f)
    wall(m, (x0, z1), (xm, z1), f, h, opens=[W_(.6, 3.6, .5, 2.35, n=4, lit='warm'), W_(5.0, 7.2, .43, 2.4, 'door', back='win_lace', grid=(5, 1), lit='warm')], **k); wall(m, (x1, za), (x1, z0), f, h, opens=[W_(1.0, 2.8, 1.0, 2.2), W_(5, 6.6, 1.1, 2.2, back='win_dark', lattice=True)], **k); wall(m, (x1, z0), (x0, z0), f, h, opens=[W_(1.4, 3.0, 1.1, 2.2, back='win_dark', lattice=True), W_(6, 7.6, 1.1, 2.2), W_(9.4, 11, 1.1, 2.2, back='win_lace')], **k); wall(m, (x0, z0), (x0, z1), f, h, opens=[W_(2.2, 4, 1.0, 2.2, back='win_shoji')], **k)
    wall(m, (xm, z1), (xm, za), f, h, opens=[W_(.6, 2.2, 1, 2.2, back='win_shoji')], **k); wall(m, (xm, za), (x1, za), f, h, opens=[W_(.7, 3.5, .5, 2.35, 'wood', n=4, back='win_shoji', grid=(0, 3), lit='warm')], **k)
    gable_roof(m, 0, 0, W, D, h, .45, .75, .6, c=R, wallband='mortar', wtint=T); gable_roof(m, x1 - 2.1, (0 + za) / 2 + .2, 4.2, za - .4, h, .45, .7, .5, c=R, axis='z', wallband='mortar', wtint=T)
    corners(m, x0, xm, z0, z1, f, h, .10); m.box(x0 + 6.1, .1, z1 + .6, 2.4, .2, 1.1, 'granite'); m.COLc(x0 + 6.1, .1, z1 + .6, 2.4, .2, 1.1); ac_unit(m, x0 + 4.4, z1 + .4); lpg(m, x1 + .28, -1.6, PI / 2); meter(m, x1, 1.8, -.4, PI / 2); m.COL(x0, x1, 0, h, z0, z1); m.COL(xm, x1, 0, h, z1, za)
    engawa(m, x0 + .5, x0 + 3.7, .42, z1, .5); m.COL(x0 + .5, x0 + 3.7, 0, .42, z1, z1 + .5); downspout(m, x0 + .12, z1 + .75, 2.5, z1 + .07); downspout(m, x1 - .12, za + .3, 2.5, za - .1)
    shed_roof(m, x0 + .15, x0 + 3.95, z1 + .1, z1 + 1.75, 2.46, 2.18, 'tin', (1.05, 1.08, 1.0), .03, side=.05); posts(m, (x0 + .2, x0 + 3.9), z1 + 1.65, 0, 2.16, .06, 'galva', col=True); laundry_bar(m, x0 + .25, x0 + 3.85, 1.98, z1 + 1.35, 9)
    with side(m, 'f', x0, x1, z0, z1): genkanset(m, 4.62, 1.8, .02); postbox(m, 7.48, 1.3, .02); hisashi(m, 4.75, 7.45, 2.62, 0, .8, 'tin', (.70, .60, .50), .10)
    with side(m, 'f', xm, x1, z1, za): hisashi(m, .55, 3.65, 2.5, 0, .45, 'tin', (.70, .60, .50)); crack(m, 3.85, 2.7, 1.2, seed=2, c=(.86, .80, .70), fill=True, w=.012)
    with side(m, 'r', x0, x1, z0, za): crack(m, 3.6, 2.75, 1.5, seed=6, c=(.86, .80, .70), fill=True, w=.013); crack(m, 7.4, 2.7, 1.1, seed=8); hisashi(m, .85, 2.95, 2.42, c=(.70, .60, .50))
    with side(m, 'l', x0, x1, z0, z1): crack(m, 1.2, 2.7, 1.6, seed=1, c=(.86, .80, .70), fill=True, w=.013); hisashi(m, 2.0, 4.2, 2.42, c=(.70, .60, .50)); blob(m, 5.4, 1.35, .7, .6, .004, 'mortar', (.70, .66, .58), seed=4)
    with side(m, 'b', x0, x1, z0, z1): kyutoki(m, 4.0, 1.55, .02); hood(m, 3.5, 2.25); hisashi(m, 5.8, 7.8, 2.42, c=(.70, .60, .50)); tinpatch(m, 8.1, 9.1, .42, 1.4, .02, (.60, .66, .70))
    shutotsu(m, x0 - .18, z0 + .8, 3.35); faucet(m, xm - .35, z1 + .35, 0); pots(m, xm + .4, za + .35, 5, 31); umbrellas(m, x0 + 7.05, z1 + .28, .2); antenna(m, -2.2, h + 1.25, 0)
@B('house_e', 'house')
def house_e(m):
    """茅葺きにトタンをかぶせた古民家。軒に茅の小口、煙出し、板壁と土壁、薪と玉ねぎ"""
    W, D, h = 11.6, 7.6, 2.9; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; f = .35; T = (.80, .74, .64); RC = hexc('#8a4a38'); KC = (.92, .9, .88); m.rng = np.random.default_rng(5); k = dict(ext='juraku', tint=T, koshi=(1.5, 'shitami'), kcolor=(.80, .74, .68)); m.kstep = .32; m.clean = 0
    foundation(m, x0, x1, z0, z1, f, 'ashlar'); dodai(m, x0, x1, z0, z1, f, .14, (.62, .55, .48))
    wall(m, (x0, z1), (x1, z1), f, h, opens=[W_(.8, 5.6, .5, 2.35, n=4, back='win_shoji', kind='wood', band='beam', grid=(0, 3)), W_(6.6, 8.6, .4, 2.4, 'door', grid=(4, 2), back='win_dark', band='beam'), W_(9.4, 10.9, 1.1, 2.1, 'wood', back='win_lace', grid=(1, 1), band='beam')], **k)
    wall(m, (x1, z1), (x1, z0), f, h, opens=[W_(1.6, 3.2, 1.1, 2.1, 'wood', back='win_dark', grid=(1, 1)), W_(5, 6.2, 1.3, 2.1, back='win_lace')], **k); wall(m, (x1, z0), (x0, z0), f, h, opens=[W_(1.6, 2.8, .4, 2.2, 'steel', c=(.62, .56, .48)), W_(6.4, 8.2, 1.1, 2.1, back='win_dark')], **k); wall(m, (x0, z0), (x0, z1), f, h, opens=[W_(3, 4.8, 1.0, 2.1, 'wood', back='win_shoji', grid=(1, 2))], **k)
    shinkabe(m, x0, x1, z1, f, h, [.06, .7, 5.7, 6.5, 8.7, W - .06], 1, .14, rails=(h - .08,)); shinkabe(m, x0, x1, z0, f, h, [.06, 3.0, 6.2, 8.4, W - .06], -1, .13, rails=(h - .08,))
    w2, d2 = W - 1.7, D - 1.7; pt = .42; o = .95; ye = 2.62
    for sg in (1, -1):
        hw = W / 2 + o; R = D / 2 + o; r = R - d2 / 2; L = r * math.hypot(1, pt); slope(m, (0, ye, sg * R), (sg, 0, 0), (0, pt, -sg), L, pw((0, -hw), (L, -w2 / 2)), pw((0, hw), (L, w2 / 2)), 'kawara', KC, o, rafters=.9)
        rx = hw - w2 / 2; L2 = math.hypot(rx, r * pt); slope(m, (sg * hw, ye, 0), (0, 0, -sg), (-sg, r * pt / rx, 0), L2, pw((0, -R), (L2, -d2 / 2)), pw((0, R), (L2, d2 / 2)), 'kawara', KC, o, rafters=.9)
        for sz in (1, -1): ridge(m, (sg * hw, ye + .02, sz * R), (sg * w2 / 2, ye + r * pt + .02, sz * d2 / 2), KC, .13, .22, (True, False), lod=False)
    yb = ye + r * pt + .22; ht = 3.08; xr = w2 / 2 - 2.3; a, b = w2 / 2 + .5, d2 / 2 + .5; sk = lambda t: (a + (xr - a) * t, b * (1 - t)); lv = [(0, yb), (.22, yb + ht * .195), (.5, yb + ht * .465), (.78, yb + ht * .75), (1, yb + ht)]; rc = lambda p: tuple(V(RC) * (.72 + .5 * vn(p[0] * .7, p[1] * .5, p[2] * .7))) if vn(p[0] * 1.6, p[1] * .9, p[2] * 1.6) < .66 else (.50, .30, .20)
    for (t0, y0), (t1, y1) in zip(lv[:-1], lv[1:]):
        (xa, za), (xb, zb_) = sk(t0), sk(t1)
        for sg in (1, -1):
            for q, u in (([(-xa * sg, y0, za * sg), (xa * sg, y0, za * sg), (xb * sg, y1, zb_ * sg), (-xb * sg, y1, zb_ * sg)], (1, 0, 0)), ([(sg * xa, y0, sg * za), (sg * xa, y0, -sg * za), (sg * xb, y1, -sg * zb_), (sg * xb, y1, sg * zb_)], (0, 0, 1))):
                q = [p for i, p in enumerate(q) if np.linalg.norm(V(p) - V(q[i - 1])) > .02]; m.poly(q, 'tin', u=u, c=rc); m.COLM([q[0], q[1], q[2]] + ([q[0], q[2], q[3]] if len(q) > 3 else []))
                with m.lod1(): m.poly(q, 'tin', u=u, c=rc)
    # 軒先: トタンの下に覗く茅の小口(厚さ30cm)
    ai, bi = a - .34, b - .34
    for lod in (0, 1):
        with (m.lod1() if lod else m.at()):
            for p, q, r_, s in ((( -ai, yb - .32, bi), (ai, yb - .32, bi), (a - .04, yb - .01, b - .04), (-a + .04, yb - .01, b - .04)), ((ai, yb - .32, -bi), (-ai, yb - .32, -bi), (-a + .04, yb - .01, -b + .04), (a - .04, yb - .01, -b + .04)), ((ai, yb - .32, bi), (ai, yb - .32, -bi), (a - .04, yb - .01, -b + .04), (a - .04, yb - .01, b - .04)), ((-ai, yb - .32, -bi), (-ai, yb - .32, bi), (-a + .04, yb - .01, b - .04), (-a + .04, yb - .01, -b + .04))): m.poly([p, q, r_, s], 'straw', u=(0, 1, 0), c=(.62, .50, .36))
    m.poly([(-ai, yb - .32, bi), (ai, yb - .32, bi), (ai, yb - .32, -bi), (-ai, yb - .32, -bi)][::-1], 'straw', c=(.42, .34, .25)); rd = tuple(v * .8 for v in RC)
    for sg in (1, -1):
        for sz in (1, -1): m.tube([(sg * sk(t)[0], y + .03, sz * sk(t)[1]) for t, y in lv], .07, 6, 'paint', c=rd, caps=False)
        for i in range(-3, 4): x = i * 1.25; te = min(1, (a - abs(x)) / (a - xr)); m.tube([(x, yb + float(np.interp(t, [q[0] for q in lv], [q[1] - yb for q in lv])) + .02, sg * sk(t)[1]) for t in np.linspace(0, te, 5)], .028, 5, 'paint', c=rd, caps=False)
        for i in (-1, 0, 1): m.tube([(sg * sk(t)[0], y + .02, i * 1.1 * (1 - t)) for t, y in lv], .028, 5, 'paint', c=rd, caps=False)
    yt = yb + ht; m.box(0, yt + .04, 0, 2 * xr + .7, .22, .6, 'paint', c=tuple(v * .75 for v in RC), bev=.05); [m.box(x, yt + .2, 0, .16, .16, 1.0, 'beam', bev=.02) for x in np.linspace(-xr, xr, 5)]
    m.bx(-1.1, 1.1, yt + .1, yt + .62, -.32, .32, 'shitami', skip='-y', c=(.7, .65, .6)); [m.bx(-1.0 + i * .2, -.94 + i * .2, yt + .22, yt + .56, s * .33 - .012, s * .33 + .012, 'beam', c=(.6, .55, .5)) for i in range(11) for s in (1, -1)]; [m.poly([(-1.35 * s, yt + .58, .55 * s), (1.35 * s, yt + .58, .55 * s), (1.35 * s, yt + .92, 0), (-1.35 * s, yt + .92, 0)], 'tin', u=(1, 0, 0), c=RC) for s in (1, -1)]; [m.poly([(s * 1.1, yt + .6, .32 * s), (s * 1.1, yt + .6, -.32 * s), (s * 1.1, yt + .9, 0)], 'shitami') for s in (1, -1)]; m.poly([(-1.35, yt + .57, .55), (1.35, yt + .57, .55), (1.35, yt + .57, -.55), (-1.35, yt + .57, -.55)][::-1], 'beam', c=(.4, .35, .3))
    engawa(m, x0 + .6, x0 + 5.8, .46, z1, .75, (.72, .66, .58)); m.COL(x0 + .6, x0 + 5.8, 0, .46, z1, z1 + .75); m.box(x0 + 3.2, .11, z1 + 1.1, 1.2, .22, .45, 'granite', bev=.04); geta(m, x0 + 3.1, .22, z1 + 1.1); m.box(x0 + 7.6, .09, z1 + .55, 2.5, .18, 1.0, 'granite'); m.COLc(x0 + 7.6, .09, z1 + .55, 2.5, .18, 1.0)
    for i in range(4): onions(m, x0 + 9.3 + i * .42, 2.05, z1 + .55, 9)
    m.tube([(x0 + 9.0, 2.56, z1 + .55), (x0 + 11.0, 2.56, z1 + .55)], .02, 6, 'whitewood', c=(.9, .85, .6)); woodpile(m, x1 - 2.6, x1 - .5, z0 - .78, z0 - .25, .05, .95, .075); m.COLc(x1 - 1.5, .35, z0 - .5, 2.1, .7, .55); lpg(m, x1 + .3, -1.4, PI / 2); meter(m, x1, 1.8, 1.2, PI / 2); downspout(m, x1 - .12, z1 + .85, 2.5, z1 + .08); m.COL(x0, x1, 0, h, z0, z1)
    with side(m, 'f', x0, x1, z0, z1): genkanset(m, 9.02, 1.75, .02, 'sg_hyosatsu2'); [tool(m, 11.1 + i * .16, .05, .22, t, -.14, .04 * i) for i, t in enumerate(('kuwa', 'fork'))]
    with side(m, 'r', x0, x1, z0, z1): blob(m, 4.1, 2.2, .8, .55, .004, 'juraku', (.66, .52, .36), seed=2); crack(m, .7, 2.8, .8, seed=3)
    with side(m, 'l', x0, x1, z0, z1): tinpatch(m, 5.6, 7.0, .4, 1.55, .02, (.62, .50, .42)); blob(m, 1.6, 2.15, 1.1, .6, .004, 'juraku', (.66, .52, .36), seed=5); [m.box(.5 + i * .5, 1.75, .14, .44, .04, .26, 'whitewood', c=(.7, .6, .5)) for i in range(1)]
@B('house_f', 'house')
def house_f(m):
    """増築を重ねた平屋。色あせた赤トタン、波板のサンルーム、継ぎはぎ、風呂場の煙突"""
    W, D, h = 9.4, 6.6, 2.8; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; f = .35; T = hexc('#a9b69c'); RC = hexc('#a8604c'); k = dict(ext='mortar', tint=T, koshi=(.9, 'cblock')); m.clean = 0; foundation(m, x0, x1, z0, z1, f)
    wall(m, (x0, z1), (x1, z1), f, h, opens=[W_(.5, 4.3, .45, 2.35, n=4, c=SILVER, back='win_curtain'), W_(5.0, 6.7, .4, 2.35, 'door', back='win_lace', grid=(3, 1), c=(1.2, 1, .85)), W_(7.3, 8.8, 1.0, 2.1, c=SILVER, back='win_curtain2')], **k); wall(m, (x1, z1), (x1, z0), f, h, opens=[W_(.9, 2.5, 1.0, 2.1, c=SILVER), W_(4.2, 5.4, 1.2, 2.1, c=SILVER, back='win_dark')], **k); wall(m, (x1, z0), (x0, z0), f, h, opens=[W_(1.2, 2.8, 1.0, 2.1, c=SILVER, back='win_dark'), W_(5.4, 7.0, 1.0, 2.1, c=SILVER)], **k); wall(m, (x0, z0), (x0, z1), f, h, opens=[W_(2.2, 3.8, 1.0, 2.1, c=SILVER)], **k)
    m.gutc = (.72, .7, .64); hip_roof(m, 0, 0, W, D, h, .40, .65, 'tin', RC, rafters=.9); R = D / 2 + .65; hw = W / 2 + .65; ye = h - .65 * .4 + .15; rr = tuple(v * .9 for v in RC)
    for i in range(-10, 11):
        x = i * .455; t = min(1, (hw - abs(x)) / R)
        if t > .06: [m.tube([(x, ye, s * R), (x, ye + R * t * .4, s * R * (1 - t))], .022, 4, 'paint', c=rr, caps=False) for s in (1, -1)]
    for i in range(-6, 7):
        z = i * .455; t = min(1, (R - abs(z)) / R)
        if t > .06: [m.tube([(s * hw, ye, z), (s * (hw - R * t), ye + R * t * .4, z)], .022, 4, 'paint', c=rr, caps=False) for s in (1, -1)]
    # 屋根の継ぎ当て
    for x, t, w, l, c in ((1.9, .30, 1.3, 1.1, (.56, .60, .64)), (-2.6, .5, .9, .8, (.66, .48, .34))):
        with m.at(x, ye + R * t * .4 + .035, R * (1 - t), 0, math.atan(.4)): m.box(0, 0, 0, w, .02, l, 'tin', c=c); [m.box(a, .02, b, .02, .015, .02, 'galva', c=(.4, .3, .25)) for a in (-w * .45, w * .45) for b in (-l * .4, l * .4)]
    # サンルーム: 木枠+半透明の波板
    XA, XB, ZF = x0 + .2, x0 + 4.6, z1 + 1.85; shed_roof(m, XA, XB, z1, z1 + 2.0, 2.62, 2.25, 'tin', (1.06, 1.06, .90), .03); posts(m, (x0 + .35, x0 + 2.4, x0 + 4.45), ZF, 0, 2.28, .07, 'whitewood', c=(.80, .72, .62), col=True); m.bx(XA, XB, 0, .14, z1, z1 + 1.95, 'concrete', skip='-y'); m.COL(XA, XB, 0, .14, z1, z1 + 1.95)
    m.bx(x0 + .35, x0 + 2.4, .14, .85, ZF - .02, ZF, 'tin', c=(.98, .98, .82)); [m.bx(x0 + .35, x0 + 4.45, y - .03, y + .03, ZF - .03, ZF + .03, 'whitewood', c=(.78, .70, .60)) for y in (2.2,)]; m.bx(x0 + .35, x0 + 2.4, .85, .91, ZF - .035, ZF + .035, 'whitewood', c=(.78, .70, .60)); pane(m, x0 + .39, x0 + 2.36, .92, 2.17, ZF); [m.bx(x - .02, x + .02, .91, 2.17, ZF - .02, ZF + .02, 'whitewood', c=(.78, .70, .60)) for x in (x0 + 1.0, x0 + 1.72)]; m.bx(x0 + .32, x0 + .34, .14, 2.3, z1 + .02, ZF, 'tin', c=(.98, .98, .82)); laundry_bar(m, x0 + .5, x0 + 4.4, 1.98, z1 + 1.1, 12)
    # 風呂場の増築と煙突
    C = hexc('#8fa0a6'); m.bx(x0 - 1.9, x0, 0, 2.2, -2.6, .2, 'tin', c=dirt(m, C, 0, 2.2), skip='+x-y'); m.COL(x0 - 1.9, x0, 0, 2.3, -2.6, .2); m.bx(x0 - 1.93, x0, 0, .45, -2.63, .23, 'cblock', skip='+x-y')
    q = [(x0 - 2.1, 2.2, .35), (x0 + .02, 2.55, .35), (x0 + .02, 2.55, -2.75), (x0 - 2.1, 2.2, -2.75)]; m.poly(q, 'tin', u=(0, 0, 1), c=(.70, .56, .46)); m.poly([V(p) - V(0, .05, 0) for p in q][::-1], 'paint', c=(.5, .48, .45)); [m.poly([p0, p1, V(p1) - V(0, .05, 0), V(p0) - V(0, .05, 0)][::-1], 'metal', c=(.6, .5, .42)) for p0, p1 in ((q[0], q[1]), (q[2], q[3]), (q[3], q[0]))]
    with m.at(x0 - 1.5, 1.15, .2): opening(m, .8, .65, 'alu', c=SILVER, back='win_lace', z=.03, brk=False, lattice=True)
    with m.lod1(): m.bx(x0 - 1.9, x0, 0, 2.35, -2.6, .2, 'tin', c=C, skip='+x-y')
    m.tube([(x0 - 1.4, 1.2, -2.6), (x0 - 1.4, 1.2, -2.78), (x0 - 1.4, 3.5, -2.78)], .06, 9, 'rust', c=(1.1, .95, .85)); m.lathe([(.13, 0), (.02, .12)], x0 - 1.4, 3.53, -2.78, 10, 'rust'); [m.tube([(x0 - 1.4, 2.9, -2.78), (x0 - 1.4 + d, 2.35, -2.2)], .003, 3, 'galva') for d in (-.6, .9)]
    m.box(x0 + 5.85, .09, z1 + .5, 1.9, .18, .9, 'concrete'); m.COLc(x0 + 5.85, .09, z1 + .5, 1.9, .18, .9); shed_roof(m, x0 + 4.9, x0 + 6.8, z1, z1 + .95, 2.7, 2.5, 'tin', (.9, .88, .8), .04); ac_unit(m, x1 - 1.2, z1 + .35); lpg(m, x1 + .28, -2.2, PI / 2); meter(m, x1, 1.8, .4, PI / 2); m.COL(x0, x1, 0, h, z0, z1); antenna(m, -1.2, h + 1.05, -2.2 + 2.0)
    with side(m, 'f', x0, x1, z0, z1): genkanset(m, 6.98, 1.7, .02); postbox(m, 4.72, 1.2, .02, (.62, .56, .20)); tinpatch(m, 7.1, 9.0, .40, .98, .025, (.62, .70, .74)); crack(m, 9.1, 2.6, 1.0, seed=2)
    with side(m, 'r', x0, x1, z0, z1): tinpatch(m, 2.7, 3.9, .5, 2.2, .025, (.70, .54, .42), rz=.012); hisashi(m, .75, 2.65, 2.3); crack(m, 5.8, 2.6, 1.3, seed=4, c=(.80, .80, .72), fill=True, w=.012)
    with side(m, 'b', x0, x1, z0, z1): kyutoki(m, 3.5, 1.5, .02); hood(m, 3.1, 2.3); tinpatch(m, 7.5, 9.2, .4, 1.6, .025, (.52, .60, .66)); tinpatch(m, 7.9, 9.3, 1.5, 2.5, .04, (.72, .62, .50), rz=-.02)
    shutotsu(m, x1 + .16, z0 + .5, 3.2); pots(m, x0 + 7.3, z1 + .85, 5, 41, .32); umbrellas(m, x0 + 4.98, z1 + .3, .18)
@B('kura', 'storehouse')
def kura(m):
    """土蔵。白漆喰となまこ壁、鉢巻、置き屋根、段つきの観音扉。隅の漆喰が落ちて荒壁が見える"""
    W, D, h = 5.2, 6.4, 4.6; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; T = (1.04, 1.02, .97); PL = (1, .99, .95); k = dict(tint=T, koshi=(1.5, 'slate'), kcolor=(.70, .73, .80), cap=False); m.kstep = .30; foundation(m, x0, x1, z0, z1, .35, 'ashlar')
    wall(m, (x0, z1), (x1, z1), .35, 2.8, opens=[W_(1.7, 3.5, .4, 2.35, 'panel', back='win_dark')], **k); wall(m, (x0, z1), (x1, z1), 2.8, h, opens=[W_(2.15, 3.05, 3.2, 3.9, 'panel', back='win_dark', fr=0)], tint=T); wall(m, (x1, z1), (x1, z0), .35, h, opens=[W_(2.8, 3.5, 3.1, 3.8, 'panel', back='win_dark', fr=0)], **k); wall(m, (x1, z0), (x0, z0), .35, h, **k); wall(m, (x0, z0), (x0, z1), .35, h, opens=[W_(2.8, 3.5, 3.1, 3.8, 'panel', back='win_dark', fr=0)], **k)
    # なまこ: 四半目地を蒲鉾形に盛る
    def nama(L, gaps=()):
        Hn = 1.04; n = int(round((L + Hn) / .40)); free = []; x = 0
        for p, q in [*gaps, (L, L)]: free.append((x, p)); x = q
        for i in range(n + 1):
            for s in (1, -1):
                a = -Hn + (L + Hn) * i / n; A = (a, a + Hn)
                for lo, hi in free:
                    u, v = max(A[0], lo), min(A[1], hi)
                    if v - u < .04: continue
                    Y = lambda xx: .42 + ((xx - a) if s > 0 else (a + Hn - xx)); p, q = V(u, Y(u), 0), V(v, Y(v), 0); d = unit(q - p); t = V(0, .040 * (1 if s > 0 else 1), 0); o = V(0, 0, .02); up = V(0, 0, .042); g = m.gid(); m.poly([p - t + o, q - t + o, q + up, p + up], 'plaster', c=PL, smooth=g); m.poly([p + up, q + up, q + t + o, p + t + o], 'plaster', c=(.93, .92, .88), smooth=g)
        x = 0
        for p, q in [*gaps, (L, L)]:
            if p - x > .1: m.bx(x, p, 1.45, 1.56, 0, .06, 'plaster', c=PL, bev=.015, skip='-z')
            x = q
    for s, L, g in (('f', W, ((1.6, 3.6),)), ('b', W, ()), ('r', D, ()), ('l', D, ())):
        with side(m, s, x0, x1, z0, z1):
            nama(L, g)
            for i in range(3): m.bx(-.02 * (i + 1), L + .02 * (i + 1), h - .42 + i * .12, h - .30 + i * .12, 0, .05 + .045 * i, 'plaster', c=PL, bev=.012, skip='-z')     # 鉢巻
            for x in np.linspace(.7, L - .7, 4 if L > 6 else 3):       # 折れ釘
                if not any(p - .2 < x < q + .2 for p, q in g): m.lathe([(.055, 0), (.045, .02), (0, .03)], x, 2.75, 0, 10, 'plaster', c=PL, axis='z'); m.tube([(x, 2.75, .02), (x, 2.75, .12), (x, 2.83, .13)], .010, 5, 'rust')
    with side(m, 'f', x0, x1, z0, z1): blob(m, 4.75, 1.95, .75, .62, .005, 'juraku', (.60, .57, .54), n=26, k=.62, seed=1, rim=(.9, .88, .82)); crack(m, 4.3, 3.4, 1.0, seed=2)
    with side(m, 'r', x0, x1, z0, z1): blob(m, .6, 2.05, .95, .85, .005, 'juraku', (.60, .57, .54), n=26, k=.62, seed=3, rim=(.9, .88, .82)); crack(m, 4.6, 3.9, 1.6, seed=5)
    with side(m, 'l', x0, x1, z0, z1): blob(m, 5.0, 3.4, .8, .5, .005, 'juraku', (.60, .57, .54), n=26, k=.62, seed=6, rim=(.9, .88, .82)); crack(m, 1.9, 3.8, 1.8, seed=7)
    # 観音扉(開き): 段々の縁と黒漆喰の鏡
    for s in (1, -1):
        for i in range(3): e = i * .055; m.box(s * 1.35, 1.4, z1 + .10 + i * .055, .85 - 2 * e, 2.0 - 2 * e, .06, 'plaster', c=(1.02, 1.01, .97), bev=.012)
        m.box(s * 1.35, 1.4, z1 + .245, .46, 1.6, .02, 'slate', c=(.30, .30, .33), bev=.006); [m.box(s * .90, y, z1 + .15, .14, .09, .05, 'rust', c=(.6, .5, .45)) for y in (.75, 2.05)]
        for i in range(2): e = i * .05; m.box(s * .72, 3.55, z1 + .06 + i * .05, .42 - 2 * e, .72 - 2 * e, .05, 'plaster', c=PL, bev=.01)
        for i in range(3): m.bx(min(s * (.92 - i * .05), s * (.90 - i * .05 - .05)), max(s * (.92 - i * .05), s * (.90 - i * .05 - .05)), .4, 2.38 - i * .05, z1 - .02, z1 + .08 - i * .03, 'plaster', c=PL)
    m.bx(-1.1, 1.1, 2.4, 2.62, z1, z1 + .12, 'plaster', c=PL, bev=.015); m.box(0, .15, z1 + .6, 2.3, .3, 1.0, 'granite', bev=.03); m.COLc(0, .15, z1 + .6, 2.3, .3, 1.0)
    # 中の引戸(板戸と鉄格子)
    [m.bx(-.88 + i * .22, -.67 + i * .22, .42, 2.33, z1 - .05, z1 - .012, 'tateita', c=_j(m, (.80, .70, .60), .15)) for i in range(8)]; [m.bx(-.88, .88, y - .04, y + .04, z1 - .012, z1 + .012, 'beam', c=(.72, .62, .54)) for y in (.6, 1.4, 2.2)]; m.box(.55, 1.40, z1 + .02, .16, .20, .02, 'rust', c=(.5, .42, .38)); [m.bx(-.45 + i * .11, -.435 + i * .11, 3.2, 3.9, z1 - .05, z1 - .03, 'rust', c=(.6, .5, .45)) for i in range(9)]
    gable_roof(m, 0, 0, W, D, h + .1, .52, .65, .6, axis='z', rafters=.9, gutter=False, wtint=T); m.lathe([(.30, 0), (.30, .05), (.26, .07), (.24, .05), (.10, .04), (0, .05)], 0, 5.32, z1 + .02, 20, 'plaster', axis='z', c=PL)
    shed_roof(m, -1.5, 1.5, z1, z1 + 1.2, 3.05, 2.65, 'kawara', side=.15); posts(m, (-1.5, 1.5), z1 + 1.05, 0, 2.7, .12, col=True); m.COL(x0, x1, 0, h, z0, z1); barrel(m, x1 - .45, 0, z1 + .4); woodpile(m, x0 + .05, x0 + .95, z1 + .12, z1 + .5, .02, .5, .05)
@B('house_kiyo', 'house')
def house_kiyo(m):
    """キヨの家: 下見板とトタンの平屋。青い瓦棒屋根、物置の増築、鉢植えと漬物樽だらけの軒先"""
    W, D, h = 8.6, 6.4, 2.75; x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2; f = .3; tn = hexc('#9fb4a8'); RC = hexc('#6f8fb0'); m.clean = 0; k = dict(ext='shitami', tint=(.90, .84, .76), koshi=(1.0, 'tin'), kcolor=tn); foundation(m, x0, x1, z0, z1, f, 'cblock')
    wall(m, (x0, z1), (x1, z1), f, h, opens=[W_(.6, 3.3, .45, 2.25, 'wood', n=4, back='win_shoji', grid=(0, 2), band='beam'), W_(4.1, 5.8, .32, 2.25, 'door', back='win_lace', grid=(3, 1)), W_(6.4, 7.9, 1.05, 2.15, 'wood', back='win_curtain2', grid=(1, 1))], **k); wall(m, (x1, z1), (x1, z0), f, h, opens=[W_(1.0, 2.5, 1.1, 2.1, back='win_curtain'), W_(3.8, 5.4, 1.1, 2.1, back='win_dark')], **k); wall(m, (x1, z0), (x0, z0), f, h, opens=[W_(1.2, 2.8, 1.1, 2.1), W_(5.2, 6.8, 1.1, 2.1, back='win_dark', lattice=True)], **k); wall(m, (x0, z0), (x0, z1), f, h, opens=[W_(2, 3.6, 1.1, 2.1)], **k)
    gable_roof(m, 0, 0, W, D, h, .36, .65, .5, 'metal', RC, 'shitami', oni=False, wtint=(.90, .84, .76), rafters=.6); corners(m, x0, x1, z0, z1, f, h, .10, c=(.62, .56, .5))
    # 増築の物置(柱と波板)
    X1 = x1 + 2.1; TC = hexc('#a5836a'); m.bx(x1, X1, 0, 2.15, -2.6, 1.2, 'tin', c=dirt(m, TC, 0, 2.2), skip='-x-y'); shed_roof(m, x1 - .1, x1 + 2.2, -2.7, 1.45, 2.55, 2.15, 'tin', hexc('#8d8a80'), side=.05); m.bx(x1, X1, 2.1, 2.5, -2.6, -2.5, 'tin', c=TC); m.poly([(X1, 2.15, 1.2), (X1, 2.15, -2.6), (X1, 2.5, -2.6)], 'tin', c=TC); m.COL(x1, X1, 0, 2.2, -2.6, 1.2)
    with m.at(x1, 0, 1.2): m.bx(.5, 1.5, .03, 1.95, .02, .05, 'tateita', c=(.72, .66, .60)); [m.bx(.5, 1.5, y - .045, y + .045, .05, .07, 'beam', c=(.6, .54, .48), skip='-z') for y in (.3, 1.65)]; m.box(1.38, 1.0, .07, .05, .10, .02, 'rust'); tinpatch(m, 1.55, 2.08, .1, 1.1, .01, (.55, .62, .66)); [m.box(a, 1.05, .015, .08, 2.1, .03, 'beam', c=(.62, .56, .5)) for a in (.46, 1.54)]
    with m.lod1(): m.bx(x1, X1, 0, 2.3, -2.6, 1.2, 'tin', c=TC, skip='-x-y')
    shed_roof(m, x0 + 3.9, x0 + 6.0, z1, z1 + .95, 2.62, 2.4, 'tin', hexc('#c9c4b4'), .04); m.box(x0 + 4.95, .1, z1 + .5, 1.8, .2, .9, 'concrete', bev=.015); m.COLc(x0 + 4.95, .1, z1 + .5, 1.8, .2, .9); [m.box(x0 + 4.0 + a, 2.28, z1 + .32, .05, .05, .72, 'beam', c=(.7, .64, .58), rx=.62) for a in (0, 1.9)]
    ac_unit(m, x0 + 1.4, z1 + .5); lpg(m, x0 - .28, -1.2, -PI / 2); meter(m, x0 + 3.75, 1.7, z1); downspout(m, x0 + .12, z1 + .7, 2.4, z1 + .08); m.COL(x0, x1, 0, h, z0, z1); pots(m, x0 + .25, z1 + 1.0, 3, 51, .38); pots(m, x0 + 6.3, z1 + .35, 5, 52, .34); pots(m, x0 + 6.5, z1 + .72, 4, 53, .36); barrel(m, x1 + .32, 0, 1.55); barrel(m, x1 + 1.75, 0, 1.5, .17, .36); umbrellas(m, x0 + 4.18, z1 + .28, .2); antenna(m, 1.6, h + 1.0, 0); shutotsu(m, x1 - .5, z0 - .16, 3.1)
    with side(m, 'f', x0, x1, z0, z1): genkanset(m, 6.08, 1.70, .03); postbox(m, 3.62, 1.15, .03, (.30, .42, .56)); tinpatch(m, 6.5, 7.6, .36, .92, .035, (.62, .50, .40)); [onions(m, 6.6 + i * .5, 1.95, .5, 7) for i in range(3)]; sudare(m, .55, 2.0, 1.15, 2.3, .16)
    with side(m, 'l', x0, x1, z0, z1): tinpatch(m, 4.3, 5.4, .5, 1.7, .03, (.52, .60, .68)); hisashi(m, 1.85, 3.75, 2.32); [tool(m, .6 + i * .25, .03, .3, t, -.16, .02) for i, t in enumerate(('kuwa', 'suki', 'fork'))]
    with side(m, 'b', x0, x1, z0, z1): kyutoki(m, 4.4, 1.5, .03); hood(m, 7.2, 2.2); hisashi(m, 1.0, 3.0, 2.32)
    m.tube([(x0 + .3, 2.42, z1 + .62), (x0 + 3.6, 2.42, z1 + .62)], .012, 5, 'whitewood') if False else None
