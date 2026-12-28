"""小物。原点=接地中心、+Z正面。手持ち物は握り位置を原点にし長軸を+Yへ(杖/傘/鍬/大根)、銃は+Z向き・原点=グリップ
材質は proptex.py: 写真の帯(prop_*)・細部の区画(pdet)・写真スキャンと彫り物(scan)・鉢花や網の葉カード(pleaf)"""
from furniture import *
import kit, proptex, leaf
kit.TL.clear(); kit.TL.update(proptex.LAY); kit.PER = proptex.PER; kit.ARCH[0] = True
_pd = json.load(open(OUT + '/pdet.json')); kit.DL.clear(); kit.DL.update({k: tuple(v) for k, v in _pd['R'].items()}); kit.CELLW[:] = [proptex.DW, _pd['H']]
_d = dict(base='pdet_base.png'); kit.MATDEF.update(M_trim=dict(base='prop_base.png', normal='prop_normal.png', orm='prop_orm.png'), M_detail=dict(_d, rough=.7), M_window=dict(_d, rough=.5), M_lamp=dict(_d, rough=.3), M_lampsign=dict(_d, rough=.45), M_scan=dict(base='scan_base.png', normal='scan_normal.png', orm='scan_orm.png'), M_leaf=dict(base='pleaf_base.png', alpha=True, rough=.8, double=True))
SCN = np.load(OUT + '/scans.npz'); BUILDERS = {}
def B(id, *tags):
    def d(f): BUILDERS[id] = (f, tags); return f
    return d
def L(m, *boxes):
    """LOD1: (cx,cy,cz,w,h,d,band,c)"""
    with m.lod1(): [m.box(*b[:6], b[6], c=b[7] if len(b) > 7 else None, skip='-y') for b in boxes]
def S_(m, id, x=0, y=0, z=0, ry=0, rx=0, rz=0, sc=1, c=(1, 1, 1), lod=False, lo=None):
    """写真スキャンを置く。sc=数か(x,y,z)。lo=遠景用にも置く / c(P)で場所ごとの色"""
    t = 'l' if lod else ''
    with m.at(x, y, z, ry, rx, rz, sc):
        M = m.M[-1][:3, :3]; P = SCN[f'{id}_{t}P'] @ M.T + m.M[-1][:3, 3]; N = SCN[f'{id}_{t}N'] @ np.linalg.inv(M); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9; U = SCN[f'{id}_{t}U']; C = c(P) if callable(c) else None
    for f in SCN[f'{id}_{t}F']: m.cur.faces.append(([P[i] for i in f], [tuple(U[i]) for i in f], 'M_scan', 1, tuple(c) if C is None else [tuple(C[i]) for i in f], [tuple(N[i]) for i in f]))
    if lo or (lo is None and not lod and m.cur is not m.lod):
        with m.lod1(): S_(m, id, x, y, z, ry, rx, rz, sc, c, True)
def cd(m, cell, x, y, z, w, h, ry=0, rx=0, c=(1, 1, 1), sub=(0, 0, 1, 1), up=.75):
    """葉カード1枚。(x,y,z)=下端中央。法線は上向き寄り"""
    X, Y, W, H = leaf.PCELL[cell]; u = lambda a, b: ((X + 1 + (W - 2) * a) / 1024, 1 - (Y + 1 + (H - 2) * (1 - b)) / 1024)
    with m.at(x, y, z, ry, rx): q = [m.X(p) for p in ((-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, h, 0), (-w / 2, h, 0))]; n = m.M[-1][:3, 2]
    n = unit(n * (1 - up) + V(0, 1, 0) * up); m.cur.faces.append((q, [u(sub[0], sub[1]), u(sub[2], sub[1]), u(sub[2], sub[3]), u(sub[0], sub[3])], 'M_leaf', 1, tuple(c), [tuple(n)] * 4))
def cr(m, cell, x, y, z, w, h, n=2, a=0, **k): [cd(m, cell, x, y, z, w, h, a + i * PI / n, **k) for i in range(n)]
def pb(m, x, y, z, w, h, d, c=(1, 1, 1), cell='sheet', bev=.012, **k): m.box(x, y, z, w, h, d, 'clean', c=c, cells={'*': cell, **k.pop('cells', {})}, bev=bev, **k)
def loft(m, R, n=16, cell=None, band=None, c=None, mat=None, cap=False):
    """輪を積む R=[(cx,y,cz,rx,rz,ひだの深さ,位相,ひだの数)]"""
    g = m.gid(); pv = None
    for cx, y, cz, rx, rz, *f in R:
        a, ph, k = (*f, 0, 0, 5)[:3] if len(f) < 3 else f; q = np.arange(n) * 2 * PI / n; w = 1 + a * np.sin(q * k + ph) + a * .6 * np.sin(q * (k + 2) - ph * 2); rg = [(cx + rx * w[i] * math.sin(q[i]), y + a * .05 * math.sin(q[i] * 3 + ph), cz + rz * w[i] * math.cos(q[i])) for i in range(n)]
        if pv: m.ring(pv, rg, band, mat, c, g, cell=cell)
        pv = rg
    if cap: m.cap(pv, band or 'clean', c=c)
def hexp(m, r0, y0, r1, y1, band, c=None, n=6, a0=0):
    p = lambda r, y, i: (r * math.sin(a0 + i * 2 * PI / n), y, r * math.cos(a0 + i * 2 * PI / n)); [m.poly([p(r0, y0, i), p(r0, y0, i + 1), p(r1, y1, i + 1), p(r1, y1, i)], band, c=c) for i in range(n)]
def insul(m, x, y, z, s=1): m.lathe([(.022 * s, 0), (.052 * s, .012 * s), (.050 * s, .035 * s), (.030 * s, .05 * s), (.044 * s, .062 * s), (.042 * s, .085 * s), (.024 * s, .098 * s), (.030 * s, .115 * s), (.020 * s, .135 * s), (0, .14 * s)], x, y, z, 10, 'clean', c=(.93, .92, .88))
GV, GR, WD = (.86, .88, .90), (.62, .65, .66), (.86, .80, .74)
@B('denchu', 'pole')
def denchu(m):
    H = 9.6; CC = (.84, .88, .92); m.lathe([(.172, -.05), (.17, 0), (.16, 2), (.148, 4.5), (.135, 7), (.12, H), (0, H + .02)], n=16, band='concrete', c=CC); m.lathe([(.171, .45), (.166, 1.95)], n=16, cell='guard', mat='M_detail'); [m.lathe([(.174, y), (.174, y + .03)], n=16, band='galva', c=GV) for y in (.45, 1.93)]
    def arm(y, w, n, zz=.17):
        m.box(0, y, zz, w, .075, .075, 'galva', c=GV, bev=.006); m.lathe([(.139, -.04), (.139, .04)], 0, y, 0, 12, 'galva', c=GR); m.box(0, y, .13, .16, .10, .03, 'galva', c=GR)
        for s in (1, -1): m.tube([(s * w * .33, y - .03, zz + .02), (0, y - .52, .145)], .013, 5, 'galva', c=GV, caps=False)
        for x in n: insul(m, x, y + .038, zz); m.tube([(x - .06, y + .135, zz), (x + .06, y + .135, zz)], .007, 4, 'rubber', caps=False)
    arm(9.2, 1.86, (-.85, -.3, .85)); arm(8.45, 1.50, (-.62, .62))
    for x in (-.40, .40):     # 高圧カットアウト
        m.lathe([(.035, -.30), (.055, -.28), (.055, -.10), (.040, -.06), (.040, 0)], x, 8.42, .27, 10, 'clean', c=(.92, .91, .86)); m.box(x, 8.42, .22, .03, .05, .10, 'galva', c=GR); m.tube([(x, 8.40, .30), (x * 1.1, 8.0, .36), (x * .35, 7.80, .44)], .007, 4, 'rubber', caps=False); m.tube([(x, 8.13, .27), (x * .8, 7.95, .40), (x * .3, 7.86, .43)], .007, 4, 'rubber', caps=False)
    TC = (.70, .73, .73); z = .46; m.lathe([(.20, 0), (.255, .015), (.262, .05), (.262, .60), (.275, .61), (.275, .635), (.24, .665), (.10, .70), (0, .705)], 0, 7.02, z, 20, 'clean', c=TC)
    for i in range(14):       # 放熱ひだ
        q = -2.2 + i * 4.4 / 13; m.box(.285 * math.sin(q), 7.33, z + .285 * math.cos(q), .045, .44, .012, 'clean', c=TC, ry=q + PI / 2, skip='-y')
    for x in (-.11, .11): insul(m, x, 7.68, z, 1.1)
    [insul(m, .262, 7.52, z + d, .7) for d in (-.08, .08)]; m.cellq((-.07, 7.14, z + .265), (.07, 7.14, z + .265), (.07, 7.20, z + .265), (-.07, 7.20, z + .265), 'gold', c=(.8, .8, .8)); [m.box(0, y, .20, .10, .05, .24, 'galva', c=GR) or m.lathe([(.146, -.03), (.146, .03)], 0, y, 0, 14, 'galva', c=GR) for y in (7.10, 7.55)]
    m.box(0, 6.55, -.17, .05, .72, .05, 'galva', c=GV)       # 低圧ラックと引込線
    for y in (6.30, 6.55, 6.80): m.lathe([(.03, 0), (.045, .012), (.028, .03), (.045, .048), (.03, .06)], 0, y - .03, -.225, 9, 'clean', c=(.90, .89, .84)); m.box(0, y, -.2, .03, .09, .06, 'galva', c=GR)
    m.tube([(.262, 7.5, z), (.34, 7.1, .1), (.20, 6.9, -.18), (.02, 6.8, -.225)], .012, 5, 'rubber', caps=False); m.tube([(.262, 7.58, z - .08), (.38, 7.0, .08), (.24, 6.65, -.16), (.02, 6.55, -.225)], .012, 5, 'rubber', caps=False)
    m.tube([(-.15, .02, .08), (-.148, 2, .075), (-.135, 5.75, .07)], .024, 7, 'clean', c=(.60, .62, .62)); [m.lathe([(r, -.012), (r, .012)], 0, y, 0, 14, 'galva', c=GR) for y, r in ((2.3, .163), (3.6, .157), (5.0, .149), (5.7, .145))]
    m.tube([(-.55, 5.93, .16), (.55, 5.93, .16)], .05, 10, 'rubber'); m.tube([(-.9, 5.95, .16), (.9, 5.95, .16)], .012, 5, 'rubber'); m.box(0, 5.93, .13, .08, .16, .08, 'galva', c=GR)   # 通信の接続箱
    for i in range(16):       # 足場ボルト
        y = 1.95 + i * .43; s = 1 if i % 2 else -1; r = .162 - y * .0043; m.tube([(s * r * .9, y, 0), (s * (r + .15), y, 0), (s * (r + .155), y + .025, 0)], .009, 5, 'galva', c=GV)
    m.tube([(.10, 5.35, .10), (.14, 5.62, .45), (.14, 5.72, .9)], .021, 7, 'galva', c=GV); m.lathe([(.153, -.03), (.153, .03)], 0, 5.35, 0, 14, 'galva', c=GR)
    with m.at(.14, 5.72, 1.10, 0, .06): pb(m, 0, 0, 0, .17, .075, .50, (.88, .89, .88), bev=.022, skip='-y'); m.cellq((-.07, -.036, -.21), (.07, -.036, -.21), (.07, -.036, .21), (-.07, -.036, .21), 'white', mat='M_lamp')
    for i, (cell, y0, y1, w) in enumerate((('po_no', 2.35, 2.80, .55), ('po_ad', 2.95, 4.0, .95))):     # 巻き看板
        N = 5; g = m.gid(); r = .164; T = np.linspace(-w, w, N + 1)
        for j in range(N): p = lambda q, y: (r * math.sin(q), y, r * math.cos(q)); m.cellq(p(T[j], y0), p(T[j + 1], y0), p(T[j + 1], y1), p(T[j], y1), cell, sub=(j / N, 0, (j + 1) / N, 1), smooth=g)
    m.EMP('LIGHT_street', .14, 5.6, 1.2); m.EMP('WIRE_0', -.85, 9.4, .15); m.EMP('WIRE_1', -.3, 9.4, .15); m.EMP('WIRE_2', .85, 9.4, .15); m.EMP('WIRE_3', 0, 7.2, -.13); m.COLc(0, 4.8, 0, .3, 9.6, .3)
    with m.lod1(): m.tube([(0, 0, 0), (0, H, 0)], [.17, .12], 6, 'concrete', c=CC, caps=False); m.lathe([(.171, .45), (.166, 1.95)], n=6, cell='guard', mat='M_detail'); m.box(0, 9.2, .17, 1.86, .08, .08, 'galva', c=GV); m.box(0, 8.45, .17, 1.5, .08, .08, 'galva', c=GV); m.lathe([(.27, 0), (.27, .66)], 0, 7.02, z, 7, 'clean', c=TC); m.cap([(.27 * math.sin(q), 7.68, z + .27 * math.cos(q)) for q in np.arange(7) * 2 * PI / 7], 'clean', c=TC); m.box(.14, 5.7, .8, .13, .06, 1.1, 'galva', c=GV); m.box(0, 5.93, .16, 1.1, .1, .1, 'rubber'); [m.box(x, y + .1, .17, .07, .13, .07, 'clean', skip='-y') for x, y in ((-.85, 9.2), (-.3, 9.2), (.85, 9.2), (-.62, 8.45), (.62, 8.45))]
@B('curve_mirror', 'pole')
def curve_mirror(m):
    O = (.93, .42, .06); m.lathe([(.16, -.02), (.16, .05), (.13, .07), (.04, .07)], n=14, band='concrete', c=WD); m.tube([(0, .05, 0), (0, 2.78, 0)], .038, 12, 'oldpaint', c=O); m.lathe([(.042, 0), (.030, .02), (0, .024)], 0, 2.78, 0, 12, 'clean', c=O)
    with m.at(0, 2.45, .10, 0, .12):
        N = 28; m.lathe([(.05, -.05), (.30, -.035), (.385, .0), (.405, .015), (.408, .05), (.385, .058), (.378, .045)], n=N, band='clean', c=O, axis='z'); m.lathe([(.378, .045), (.31, .068), (.22, .088), (.12, .100), (0, .104)], n=N, mat='M_metal', c=(.80, .87, .92), axis='z')
        g = m.gid(); T = np.linspace(.25, PI - .25, 14); f = lambda q, r, z: (r * math.cos(q), r * math.sin(q), z)
        for a, b in zip(T[:-1], T[1:]): m.cellq(f(a, .418, .01), f(b, .418, .01), f(b, .436, .24), f(a, .436, .24), 'sheet', c=(.9, .4, .06), smooth=g + 900); m.cellq(f(b, .414, .01), f(a, .414, .01), f(a, .432, .24), f(b, .432, .24), 'sheet', c=(.5, .22, .05), smooth=g)
        for s in (1, -1): m.box(s * .07, 0, -.06, .02, .22, .05, 'galva', c=GV)
    [m.lathe([(.047, -.02), (.047, .02)], 0, y, 0, 12, 'galva', c=GV) for y in (2.36, 2.54, 1.66, 1.86)]; pb(m, 0, 1.76, .052, .30, .34, .012, bev=.003, cells={'+z': 'tel'}); m.COLc(0, 1.4, 0, .1, 2.8, .1)
@B('jihanki', 'machine')
def jihanki(m):
    # M_lampsign = 夜に内側から光る絵(見出し・見本・値札・下の絵)。M_lamp は灯具そのもの
    L = 'M_lampsign'; C, C2 = (.90, .88, .82), (.74, .14, .10); r = m.rng; pb(m, 0, .985, -.08, 1.0, 1.77, .54, C, bev=.018, skip='+z', cells={'+x': 'sheet_r', '-x': 'sheet_r'}); pb(m, 0, 1.885, -.03, 1.02, .035, .70, C, bev=.008)
    for s in (1, -1): pb(m, s * .478, 1.305, .275, .044, .93, .17, C, bev=.01); [m.box(s * .43, .05, z, .09, .10, .09, 'rubber') for z in (-.27, .22)]
    pb(m, 0, 1.79, .275, 1.0, .15, .17, C2, bev=.014, skip='+z'); m.cellq((-.488, 1.725, .3605), (.488, 1.725, .3605), (.488, 1.855, .3605), (-.488, 1.855, .3605), 'jh_head', mat=L); pb(m, 0, .475, .275, 1.0, .75, .17, C, bev=.014, cells={'+z': 'sheet_r'}); m.box(0, .125, .0, .94, .05, .60, 'rubber')
    m.cellq((-.456, .85, .20), (.456, .85, .20), (.456, 1.715, .20), (-.456, 1.715, .20), 'white', mat=L, c=(.80, .86, .90)); m.cellq((-.456, 1.714, .20), (.456, 1.714, .20), (.456, 1.714, .345), (-.456, 1.714, .345), 'white', mat='M_lamp', c=(.8, .82, .85)); [m.cellq((s * .456, .85, z0), (s * .456, .85, z1), (s * .456, 1.715, z1), (s * .456, 1.715, z0), 'white', mat=L, c=(.62, .66, .69)) for s, z0, z1 in ((-1, .345, .20), (1, .20, .345))]
    cp = m.cellpoly; m.cellpoly = lambda pts, cell, uvs, mat=None, **k: cp(pts, cell, uvs, mat=L, **k)     # 缶と瓶の筒は光る絵の材へ
    for j in range(3):        # 見本の缶と瓶
        y = .858 + j * .288; m.box(0, y, .275, .912, .012, .14, 'galva', c=GV); m.cellq((-.456, y + .004, .347), (.456, y + .004, .347), (.456, y + .062, .335), (-.456, y + .062, .335), 'jh_price', mat=L)
        for i in range(9):
            x = -.402 + i * .1005; k = int((i * 5 + j * 3 + i // 3) % 8); b = (i + j) % 3 == 1; z = .272; y1 = y + .064; m.cellq((x - .035, y1, z + .035), (x + .035, y1, z + .035), (x + .035, y1, z - .035), (x - .035, y1, z - .035), 'white', mat=L, c=(.8, .82, .84))
            if b: m.lathe([(.030, 0), (.032, .02), (.032, .11)], x, y1, z, 9, cell=f'can{k}', mat=L); m.lathe([(.032, .11), (.014, .155), (.014, .165)], x, y1, z, 9, cell='white', mat=L, c=[(v / 280) ** 1.6 for v in proptex.DRINK[k][1]]); m.lathe([(.016, .165), (.016, .185), (0, .187)], x, y1, z, 9, cell='white', mat=L, c=(.9, .9, .9))
            else: m.lathe([(.030, .006), (.032, .012), (.032, .125), (.028, .133)], x, y1, z, 9, cell=f'can{k}', mat=L); m.lathe([(.028, .133), (.027, .127), (0, .127)], x, y1, z, 9, cell='white', mat=L, c=(.55, .57, .58))
    del m.cellpoly
    m.plain([(-.456, .85, .353), (.456, .85, .353), (.456, 1.715, .353), (-.456, 1.715, .353)], 'M_glass'); [m.box(0, y, .358, .93, .014, .012, 'galva', c=GV) for y in (.853, 1.712)]
    m.cellq((-.47, .335, .3635), (-.02, .335, .3635), (-.02, .80, .3635), (-.47, .80, .3635), 'jh_poster', mat=L); m.box(-.245, .567, .358, .47, .485, .008, 'galva', c=GV)
    m.box(.255, .60, .36, .40, .42, .012, 'galva', c=(.8, .82, .82), cells={'+z': 'jh_coin'}); m.box(.20, .633, .371, .20, .012, .014, 'rubber'); m.lathe([(.022, 0), (.022, .02), (.012, .028), (0, .028)], .155, .54, .365, 12, 'galva', axis='z'); m.box(.155, .54, .396, .008, .04, .01, 'galva'); m.box(.40, .40, .369, .05, .014, .02, 'galva')
    m.box(0, .225, .362, .66, .20, .012, 'galva', c=(.75, .77, .78)); m.cellq((-.30, .145, .369), (.30, .145, .369), (.30, .305, .369), (-.30, .305, .369), 'black'); m.cellq((-.30, .150, .372), (.30, .150, .372), (.30, .300, .388), (-.30, .300, .388), 'black', c=(.9, .9, .9)); m.box(0, .150, .385, .60, .014, .02, 'galva'); m.box(.488, 1.02, .364, .012, .10, .012, 'galva'); m.box(0, .335 + .5, .362, .99, .006, .004, 'rubber')
    m.COLc(0, .95, 0, 1.0, 1.9, .72); m.EMP('LIGHT_front', 0, 1.2, .8)
    with m.lod1(): m.box(0, .95, 0, 1, 1.9, .70, 'clean', c=C, cells={'*': 'sheet_r'}, skip='-y'); m.cellq((-.456, .85, .352), (.456, .85, .352), (.456, 1.715, .352), (-.456, 1.715, .352), 'white', mat=L, c=(.76, .82, .86)); [m.cellq((x - .034, .92 + j * .288, .355), (x + .034, .92 + j * .288, .355), (x + .034, 1.05 + j * .288, .355), (x - .034, 1.05 + j * .288, .355), f'can{int((i * 5 + j * 3 + i // 3) % 8)}', mat=L, sub=(0, 0, .5, 1)) for j in range(3) for i in range(9) for x in (-.402 + i * .1005,)]; m.cellq((-.5, 1.72, .353), (.5, 1.72, .353), (.5, 1.86, .353), (-.5, 1.86, .353), 'jh_head', mat=L); m.cellq((-.47, .335, .353), (-.02, .335, .353), (-.02, .80, .353), (-.47, .80, .353), 'jh_poster', mat=L); m.cellq((-.30, .145, .353), (.30, .145, .353), (.30, .305, .353), (-.30, .305, .353), 'black')
@B('post', 'street')
def post(m):
    R = (.72, .075, .05); m.lathe([(.29, -.02), (.29, .06), (.27, .08), (0, .08)], n=24, band='concrete'); m.lathe([(.262, .08), (.262, .17), (.235, .19), (.225, .23), (.222, 1.00), (.232, 1.02), (.258, 1.035), (.262, 1.06), (.258, 1.085), (.232, 1.095), (.226, 1.13), (.205, 1.20), (.155, 1.265), (.08, 1.30), (.03, 1.31), (.03, 1.325), (0, 1.33)], n=28, band='clean', c=R)
    [m.lathe([(.2235, y), (.229, y + .006), (.229, y + .018), (.2235, y + .024)], n=28, band='clean', c=R) for y in (.30, .84)]; p = lambda q, y, r=.226: (r * math.sin(q), y, r * math.cos(q))
    def pan(q0, q1, y0, y1, cell, r=.226, c=None, n=6): g = m.gid(); T = np.linspace(q0, q1, n + 1); [m.cellq(p(T[i], y0, r), p(T[i + 1], y0, r), p(T[i + 1], y1, r), p(T[i], y1, r), cell, sub=(i / n, 0, (i + 1) / n, 1), smooth=g, c=c) for i in range(n)]
    pan(-.46, .46, .925, .955, 'black', .2275); pan(-.62, .62, .965, .990, 'sheet', .240, c=(.74, .08, .05)); m.box(0, .985, .232, .27, .012, .035, 'clean', c=R, bev=.004, rx=.35); pan(-.52, .52, .36, .80, 'post_face', .2265)
    m.tube([p(.60, .34, .230), p(.60, .82, .230)], .006, 5, 'clean', c=R); m.lathe([(.014, 0), (.014, .012), (0, .012)], *p(.5, .56, .222), 8, 'galva', axis='z'); [m.box(*p(-.60, y, .230), .02, .05, .02, 'clean', c=R, ry=-.6) for y in (.42, .72)]; m.COLc(0, .65, 0, .5, 1.3, .5)
@B('mailbox', 'street')
def mailbox(m): m.tube([(0, 0, 0), (0, 1.02, 0)], .028, 8, 'beam', c=(.9, .8, .7), sq=1); pb(m, 0, 1.18, 0, .34, .26, .20, (.72, .74, .72), bev=.01, cells={'+z': 'pf_mail', '+x': 'sheet_r', '-x': 'sheet_r'}); m.poly([(-.20, 1.305, .14), (.20, 1.305, .14), (.20, 1.36, -.12), (-.20, 1.36, -.12)], 'galva', c=GR); m.box(0, 1.31, .0, .39, .012, .25, 'galva', c=GR, rx=.2); m.COLc(0, .66, 0, .34, 1.32, .2)
def bag(m, x, y, z, r, c, a=0, lo=None): S_(m, 'bag', x, y, z, a, sc=r / .27, c=c, lo=lo)
@B('gomi_net', 'street')
def gomi_net(m):
    W, D = 2.6, 1.1; m.box(0, .04, 0, W + .3, .12, D + .2, 'concrete', bev=.015); m.box(0, .55, -D / 2 - .02, W + .3, .9, .12, 'cblock', skip='-y'); m.box(0, 1.02, -D / 2 - .02, W + .34, .05, .16, 'concrete', bev=.01); [m.box(s * (W / 2 + .09), .55, 0, .12, .9, D, 'cblock', skip='-y') or m.box(s * (W / 2 + .09), 1.02, 0, .16, .05, D, 'concrete', bev=.01) for s in (1, -1)]
    pb(m, 0, 1.45, -D / 2 - .02, .9, .62, .02, bev=.003, cells={'+z': 'sg_gomi'}); [m.tube([(s * .3, .8, -D / 2 - .05), (s * .3, 1.74, -D / 2 - .05)], .018, 6, 'galva') for s in (1, -1)]; r = m.rng
    for i in range(5): bag(m, -1.0 + (i % 4) * .62 + (.3 if i > 3 else 0), .10 + (.26 if i > 3 else 0), r.uniform(-.2, .2), r.uniform(.25, .31), [(1, 1, 1), (.92, .97, .90), (1, .96, .80)][i % 3], r.uniform(0, 6), lo=i in (0, 2))
    N, K = 8, 5; h = lambda i, k: .13 + .92 * math.sin(PI * min(1, max(0, i / (N - 1)))) ** .5 * (1 - (k / (K - 1)) ** 3 * .95) * (.9 + .14 * math.sin(i * 2.1 + k)); P = [[V(-W / 2 + W * i / (N - 1), h(i, k), -D / 2 + .06 + (D - .04) * k / (K - 1)) for i in range(N)] for k in range(K)]; X, Y, W_, H_ = leaf.PCELL['p_net']; u = lambda a, b: ((X + W_ * a) / 1024, 1 - (Y + H_ * b) / 1024)
    for k in range(K - 1):
        for i in range(N - 1): m.cur.faces.append(([P[k + 1][i], P[k + 1][i + 1], P[k][i + 1], P[k][i]], [u(0, 1), u(1, 1), u(1, 0), u(0, 0)], 'M_leaf', 1, (.35, .75, 1.0), [(0, .9, .4)] * 4))
    m.tube(P[-1], .012, 5, 'clean', c=(.12, .3, .62)); m.COLc(0, .5, -D / 2 - .02, W + .3, 1, .12); m.COLc(0, .3, 0, W, .5, D - .2); [m.COLc(s * (W / 2 + .09), .5, 0, .12, 1, D) for s in (1, -1)]; L(m, (0, .55, -D / 2, W + .3, .9, .12, 'cblock'))
@B('gomi_bag', 'throw')
def gomi_bag(m): bag(m, 0, 0, 0, .27, (1, 1, 1)); m.COLc(0, .2, 0, .5, .42, .5)
@B('jizo', 'stone')
def jizo(m):
    S_(m, 'jizo'); RD = (.70, .085, .06); g = m.gid(); y0 = .845        # 赤い毛糸の帽子とよだれかけ
    m.lathe([(.112, .030), (.121, .034), (.123, .055), (.115, .062), (.112, .085), (.096, .112), (.066, .134), (.028, .146), (0, .148)], 0, y0, -.004, 18, 'straw', c=RD); m.sphere(0, y0 + .158, -.004, .020, 8, 5, band='straw', c=(.86, .80, .70)); m.tube([(.082 * math.sin(q), .725 - .010 * math.cos(q), .072 * math.cos(q) + .004) for q in np.arange(14) * 2 * PI / 14], .012, 5, 'straw', c=RD, closed=True)
    n = 12; T = np.linspace(-1.15, 1.15, n + 1); R = [[((r0 + .010 * math.sin(q * 9 + j)) * math.sin(q), y - .05 * k * math.cos(q * 1.2) ** 2, (r0 * .93 + .012 * math.cos(q * 8) * k) * math.cos(q) + dz) for q in T] for j, (r0, y, k, dz) in enumerate(((.088, .722, 0, .004), (.145, .675, .2, .012), (.172, .600, .6, .020), (.176, .545, 1, .026)))]
    Q = [[(x * .985, y, z - .004) for x, y, z in l] for l in R]
    for j in range(3):
        for i in range(n): a, b, c, d = R[j + 1][i], R[j + 1][i + 1], R[j][i + 1], R[j][i]; m.cellq(a, b, c, d, 'fab_flower' if False else 'fab_white', sub=(i / n, 1 - (j + 1) / 3, (i + 1) / n, 1 - j / 3), smooth=g, c=RD if j < 2 or i % 1 else RD); m.cellq(Q[j + 1][i + 1], Q[j + 1][i], Q[j][i], Q[j][i + 1], 'fab_white', smooth=g + 700, c=(.4, .05, .04))
    for s in (1, -1): m.lathe([(.022, 0), (.030, .03), (.030, .055), (.022, .07), (.020, .066), (0, .06)], s * .205, .14, .150, 10, 'clean', c=(.80, .84, .80)); cr(m, 'p_mari', s * .205, .185, .150, .15, .15, 2, .5 + s)
    m.COLc(0, .45, 0, .42, .9, .4)
    with m.lod1(): m.lathe([(.122, .03), (.10, .11), (0, .15)], 0, y0, -.004, 7, 'straw', c=RD); m.lathe([(.18, .54), (.15, .67), (.09, .72)], 0, 0, .012, 7, 'clean', c=RD)
@B('bench', 'street')
def bench(m):
    C = (.66, .62, .58); [m.box(0, .425, z, 1.6, .035, .085, 'whitewood', c=C, bev=.006) for z in (-.165, -.06, .045, .15)]; [m.box(0, y, -.23 - (y - .5) * .2, 1.6, .085, .03, 'whitewood', c=C, rx=-.2, bev=.006) for y in (.58, .71, .84)]
    for x in (-.62, .62): F = (.30, .36, .33); m.tube(bez([(x, 0, .20), (x, .38, .19), (x, .405, .10), (x, .405, -.16), (x, .46, -.22), (x, .88, -.305)], 14), .017, 8, 'oldpaint', c=F); m.tube([(x, 0, -.25), (x, .40, -.17)], .017, 8, 'oldpaint', c=F); m.tube([(x, .16, .195), (x, .16, -.22)], .010, 6, 'oldpaint', c=F); [m.lathe([(.032, 0), (.028, .012), (0, .012)], x, 0, z, 8, 'rubber') for z in (.20, -.25)]; [m.lathe([(.009, 0), (.006, .006), (0, .006)], x, .4425, z, 6, 'galva') for z in (-.165, -.06, .045, .15)]
    m.COLc(0, .22, 0, 1.6, .44, .42); m.COLc(0, .65, -.27, 1.6, .45, .1)
@B('busstop', 'street')
def busstop(m):
    m.lathe([(.25, -.01), (.25, .07), (.225, .10), (.06, .115), (.05, .15), (0, .15)], n=20, band='concrete'); m.tube([(0, .1, -.045), (0, 2.34, -.045)], .024, 10, 'oldpaint', c=(.80, .82, .80)); m.lathe([(.265, -.014), (.275, -.008), (.275, .008), (.265, .014)], 0, 2.05, .0, 28, 'galva', axis='z')
    [m.cellpoly([(s * .265 * math.cos(q), 2.05 + .265 * math.sin(q), s * .0155) for q in np.arange(28) * PI / 14], 'sg_busstop', [(.5 + .49 * math.cos(q), .5 + .49 * math.sin(q)) for q in np.arange(28) * PI / 14]) for s in (1, -1)]; m.box(0, 1.35, 0, .38, .58, .028, 'galva', c=GR, bev=.006); [m.cellq((-s * .175, 1.08, s * .0155), (s * .175, 1.08, s * .0155), (s * .175, 1.62, s * .0155), (-s * .175, 1.62, s * .0155), 'sg_table') for s in (1, -1)]; [m.lathe([(.030, -.012), (.030, .012)], 0, y, -.045, 10, 'galva') for y in (1.12, 1.58, 1.84, 2.26)]; m.COLc(0, 1.1, 0, .3, 2.3, .2)
@B('signboard', 'street')
def signboard(m):
    for x in (-1.5, 1.5): m.box(x, 1.26, 0, .15, 2.52, .15, 'beam', c=(.95, .88, .8), bev=.012, skip='-y'); m.box(x, .05, 0, .30, .14, .30, 'granite', bev=.02); m.box(x, 1.9, -.38, .07, .07, .9, 'beam', rx=.9)
    m.box(0, 1.72, .03, 3.4, 1.66, .06, 'wplank', bev=.01, cells={'+z': 'sg_welcome'}); [m.box(0, y, .055, 3.46, .07, .05, 'beam', bev=.008) for y in (.90, 2.54)]; [m.box(x, 1.72, .055, .07, 1.7, .05, 'beam', bev=.008) for x in (-1.71, 1.71)]
    for s in (1, -1):         # 小屋根: 杉板の段葺き
        for k in range(4): z0 = .52 - k * .13; y = 2.62 + k * .072; q = [(-1.94, y, z0), (1.94, y, z0), (1.94, y + .085, z0 - .16), (-1.94, y + .085, z0 - .16)]; q = q if s > 0 else [(-a, b, -c) for a, b, c in q]; m.poly(q, 'yakisugi', u=(1, 0, 0), c=(1, .95, .9)); a, b = q[0], q[1]; m.poly([V(a) - V(0, .016, 0), V(b) - V(0, .016, 0), b, a], 'yakisugi', u=(1, 0, 0))
        u = [(-1.94, 2.60, s * .52), (1.94, 2.60, s * .52), (1.94, 2.87, 0), (-1.94, 2.87, 0)]; m.poly(u if s < 0 else u[::-1], 'beam')
    m.box(0, 2.925, 0, 3.94, .05, .16, 'beam', bev=.01); [m.box(x, 2.73, 0, .05, .16, .9, 'beam', skip='+y') for x in (-1.6, 0, 1.6)]; m.COLc(0, 1.4, 0, 3.3, 2.8, .2)
@B('guardrail', 'street')
def guardrail(m):
    W = (.90, .90, .87); pr = [(.010, 0), (.028, .012), (.078, .045), (.086, .065), (.086, .095), (.078, .115), (.022, .150), (.014, .165), (.014, .185), (.022, .200), (.078, .235), (.086, .255), (.086, .285), (.078, .305), (.028, .338), (.010, .350)]; y0, z0 = .42, .055; g = m.gid(); X = np.linspace(-2, 2, 5)
    for (za, ya), (zb, yb) in zip(pr[:-1], pr[1:]):
        va, vb = ya / .35, yb / .35
        for a, b in ((-2, 0), (0, 2)): m.cellq((a, y0 + ya, z0 + za), (b, y0 + ya, z0 + za), (b, y0 + yb, z0 + zb), (a, y0 + yb, z0 + zb), 'sheet_r', sub=(0, va, 1, vb), smooth=g, c=W); m.cellq((b, y0 + ya, z0 + za - .005), (a, y0 + ya, z0 + za - .005), (a, y0 + yb, z0 + zb - .005), (b, y0 + yb, z0 + zb - .005), 'sheet_r', sub=(0, va, 1, vb), smooth=g + 800, c=(.62, .63, .62))
    for x in (-1, 1):
        m.tube([(x, -.02, 0), (x, .80, 0)], .057, 14, 'oldpaint', c=W); m.lathe([(.062, 0), (.062, .02), (.045, .035), (0, .04)], x, .795, 0, 14, 'clean', c=W); m.box(x, .595, .055, .09, .22, .05, 'galva', bev=.006); m.lathe([(.085, 0), (.075, .02), (0, .02)], x, 0, 0, 12, 'concrete')
        for y in (.505, .685): m.lathe([(.017, 0), (.017, .010), (.010, .016), (0, .016)], x, y, z0 + .078, 6, 'rust', axis='z')
    for x in (-1.97, 0.0): [m.lathe([(.012, 0), (.012, .008), (0, .011)], x + dx, y, z0 + z, 6, 'galva', axis='z') for dx in (-.05, .05) for y, z in ((.50, .085), (.69, .085))]; m.box(x, .595, z0 + .017, .006, .33, .01, 'rubber')
    m.box(1, .865, .0, .05, .08, .02, 'clean', c=(.9, .9, .9)); m.cellq((.978, .83, .0105), (1.022, .83, .0105), (1.022, .90, .0105), (.978, .90, .0105), 'lamp_amber'); m.COLc(0, .4, .04, 4, .8, .16)
@B('fence', 'street')
def fence(m):
    for x in (-.96, .96): m.box(x, .62, 0, .08, 1.26, .08, 'beam', c=(1, .94, .86), bev=.01, skip='-y'); m.poly([(x - .05, 1.25, .05), (x + .05, 1.25, .05), (x + .05, 1.27, 0), (x - .05, 1.27, 0)], 'galva')
    [m.box(0, y, -.03, 1.9, .065, .035, 'beam', c=(1, .94, .86), bev=.005) for y in (.32, 1.0)]; r = m.rng
    for i in range(12): v = r.uniform(.72, 1.0); m.box(-.875 + i * .159, .60 + r.normal(0, .008), .010, .146, 1.05 + r.normal(0, .015), .016, 'yakisugi' if False else 'whitewood', c=(v * .72, v * .66, v * .60), rz=r.normal(0, .006), bev=.003, skip='-y'); [m.lathe([(.005, 0), (0, .003)], -.875 + i * .159 + d, y, .018, 5, 'rust', axis='z') for y in (.32, 1.0) for d in (-.04, .04)]
    m.COLc(0, .6, 0, 2, 1.2, .08)
@B('blockwall', 'street')
def blockwall(m):
    t = .06; H_ = [(-.4, 1.0), (.8, 1.0)]     # 透かしブロックの穴 x±.2, y..y+.2
    def f(x0, x1, y0, y1):
        for s in (1, -1): q = [(x0, y0, s * t), (x1, y0, s * t), (x1, y1, s * t), (x0, y1, s * t)]; m.poly(q if s > 0 else q[::-1], 'cblock', u=(s, 0, 0), off=(0, 0))
    f(-1, 1, 0, 1.0); f(-1, 1, 1.2, 1.6); f(-1, -.6, 1.0, 1.2); f(-.2, .6, 1.0, 1.2); 
    for cx, y in H_:
        for a, b, w, h in ((-.19, .10, .02, .20), (.19, .10, .02, .20), (0, .01, .36, .02), (0, .19, .36, .02)): m.box(cx + a, y + b, 0, w, h, .12, 'concrete', c=(.98, .97, .95))
        for k in range(3): x0 = cx - .12 + k * .12; m.lathe([(.060, -.055), (.060, .055), (.042, .055), (.042, -.055), (.060, -.055)], x0, y + .10, 0, 8, 'concrete', axis='z')
        [m.box(cx + a, y + b, 0, .035, .05, .10, 'concrete', skip='-y+y-x+x') for a in (-.06, .06) for b in (.035, .165)]
    for s in (1, -1): m.poly([(s, 0, s * t), (s, 0, -s * t), (s, 1.6, -s * t), (s, 1.6, s * t)], 'concrete')
    m.box(0, 1.635, 0, 2, .07, .17, 'concrete', bev=.012, skip='-x+x'); m.box(0, .03, 0, 2, .14, .20, 'concrete', skip='-y'); m.COLc(0, .83, 0, 2, 1.66, .14)
    with m.lod1(): m.box(0, .8, 0, 2, 1.6, .12, 'cblock', skip='-y+y'); m.box(0, 1.635, 0, 2, .07, .17, 'concrete')
def dryer(m):
    for x in (-1.3, 1.3):
        m.lathe([(.21, -.01), (.21, .09), (.18, .11), (.03, .12)], x, 0, 0, 14, 'concrete'); m.tube([(x, .1, 0), (x, 1.92, 0)], .021, 8, 'oldpaint', c=(.74, .80, .78)); m.lathe([(.025, 0), (.018, .02), (0, .022)], x, 1.92, 0, 8, 'clean', c=(.3, .5, .6))
        for y in (1.80, 1.42): m.tube([(x, y, -.21), (x, y, .21)], .012, 6, 'galva'); [m.tube(bez([(x, y, s * .19), (x, y + .055, s * .20), (x, y + .045, s * .235)], 5), .007, 5, 'galva') for s in (1, -1)]
    [m.tube([(-1.62, y, z), (0, y - .012, z), (1.62, y, z)], .0165, 9, 'bamboo') for y, z in ((1.835, .175), (1.835, -.175))]
@B('bamboo_pole', 'yard')
def bamboo_pole(m): dryer(m); [m.box(x, 1.815, .175, .012, .06, .02, 'clean', c=c) for x, c in ((-.8, (.8, .3, .3)), (-.7, (.3, .5, .8)), (.4, (.9, .8, .3)))]; m.COLc(-1.3, .95, 0, .15, 1.9, .3); m.COLc(1.3, .95, 0, .15, 1.9, .3)
@B('laundry', 'yard')
def laundry(m):
    dryer(m); m.COLc(-1.3, .95, 0, .15, 1.9, .3); m.COLc(1.3, .95, 0, .15, 1.9, .3); r = m.rng
    def cloth(x0, x1, y1, h, z, cell, sway=.05, both=0, c=None, rep=1):
        g = m.gid(); N, K = 10, 5; ph = r.uniform(0, 6)
        def f(i, j, s): t = j / K; w = (x1 - x0); return (x0 + w * i / N + .018 * t * math.sin(i * 1.3 + ph), y1 - h * t + .012 * math.sin(i * 1.9 + ph) * (j > 0), z + s * .017 + sway * t * math.sin(i * 1.55 + ph + t * .8) + .02 * t)
        for i in range(N):
            for j in range(K): q = [f(i, j + 1, 1), f(i + 1, j + 1, 1), f(i + 1, j, 1), f(i, j, 1)]; U = (i / N * rep % 1, 1 - (j + 1) / K, (i / N * rep) % 1 + rep / N, 1 - j / K); m.cellq(*q, cell, sub=U, smooth=g, c=c); q = [f(i, j + 1, 0), f(i + 1, j + 1, 0), f(i + 1, j, 0), f(i, j, 0)]; m.cellq(q[1], q[0], q[3], q[2], cell, sub=(U[2], U[1], U[0], U[3]), smooth=g + 5000, c=c)
        [m.box(x0 + (x1 - x0) * u, y1 - .005, z + .012, .012, .065, .045, 'clean', c=k) for u, k in ((.08, (.85, .3, .3)), (.92, (.3, .5, .8)))]
    Y = 1.85; cloth(-1.12, -.72, Y, .78, .175, 'fab_towel'); cloth(-.62, -.24, Y, .72, .175, 'fab_stripe'); cloth(.42, 1.14, Y, 1.02, .175, 'fab_flower', .06); cloth(-1.08, .02, Y, 1.22, -.175, 'fab_white', .07)
    for x, cell, c in ((.10, 'fab_white', (.95, .95, .92)), (-1.0 + 1.42, 'fab_green', None)):      # 肌着: 肩から袖を通して干す
        z = .175 if x < .2 else -.175; loft(m, [(x, 1.18, z, .225, .055, .10, x, 5), (x, 1.42, z, .20, .050, .06, 1, 5), (x, 1.66, z, .205, .045, .02, 2, 4), (x, 1.78, z, .17, .035, 0, 0, 4)], 14, cell=cell, c=c); [m.tube([(x + s * .16, 1.74, z), (x + s * .30, 1.62, z + .01), (x + s * .36, 1.50, z)], [.055, .06, .062], 8, cell=cell, c=c, sq=.6, caps=False) for s in (1, -1)]
    for x in (.98,): [m.tube(bez([(x + s * .05, 1.82, -.175), (x + s * .085, 1.55, -.17), (x + s * .10, 1.2, -.165), (x + s * .10, .98, -.17)], 7), [.10, .105, .098, .092, .085, .075, .06], 10, cell='fab_navy', sq=.40, caps=False) for s in (1, -1)]; m.tube([(x - .15, 1.815, -.175), (x + .15, 1.815, -.175)], .03, 8, cell='fab_navy')
@B('kakashi', 'field')
def kakashi(m):
    r = m.rng; m.tube([(0, -.05, 0), (.01, 1.70, 0)], .026, 8, 'bamboo'); m.tube([(-.76, 1.27, .0), (.76, 1.30, 0)], .020, 7, 'bamboo')
    loft(m, [(0, 1.375, 0, .045, .045, .08, 0, 6), (0, 1.405, 0, .10, .095, .08, 0, 6), (0, 1.47, 0, .135, .125, .03, 1, 5), (0, 1.56, 0, .145, .135, .02, 2, 4), (0, 1.65, 0, .125, .118, .02, 0, 4), (0, 1.71, 0, .06, .06, 0, 0, 4)], 16, cell='fab_white', c=(.86, .78, .62)); g = m.gid(); q0 = np.linspace(-.85, .85, 7); Y = np.linspace(1.44, 1.67, 5); p = lambda a, y: ((.147 - .3 * (y - 1.555) ** 2 * 3) * math.sin(a), y, (.140 - .3 * (y - 1.555) ** 2 * 3) * math.cos(a))
    for i in range(6):
        for j in range(4): m.cellq(p(q0[i], Y[j]), p(q0[i + 1], Y[j]), p(q0[i + 1], Y[j + 1]), p(q0[i], Y[j + 1]), 'henohe', sub=(i / 6, j / 4, (i + 1) / 6, (j + 1) / 4), smooth=g)
    m.lathe([(.370, .0), (.375, .008), (.26, .070), (.15, .125), (.12, .155), (.05, .205), (0, .212)], 0, 1.625, 0, 20, 'straw', c=(.92, .84, .68)); m.lathe([(0, .11), (.12, .085), (.37, .0)], 0, 1.622, 0, 20, 'straw', c=(.5, .44, .34)); [cd(m, 'p_straw', .335 * math.sin(a), 1.560, .335 * math.cos(a), .26, .08, a, c=(1, .95, .8), sub=(0, .55, 1, 1)) for a in np.arange(8) * PI / 4]
    loft(m, [(0, .70, 0, .275, .20, .13, .4, 6), (0, .86, .01, .245, .175, .10, .8, 6), (0, 1.02, .01, .200, .145, .06, 1.2, 5), (0, 1.16, 0, .195, .125, .03, 0, 4), (0, 1.29, 0, .205, .105, .02, 0, 4), (0, 1.36, 0, .10, .075, 0, 0, 4)], 20, cell='fab_navy'); m.lathe([(.195, -.028), (.206, 0), (.195, .028)], 0, 1.03, .008, 16, 'straw', c=(.8, .7, .5))
    for s in (1, -1): m.tube(bez([(s * .12, 1.295, 0), (s * .34, 1.285, .005), (s * .52, 1.265, 0), (s * .66, 1.255, .01)], 7), [.085, .092, .088, .092, .098, .104, .110], 12, cell='fab_navy', caps=False); m.tube([(s * .655, 1.262, .005), (s * .665, 1.262, .005)], [.10, .02], 10, 'straw', c=(.6, .52, .4)); [cd(m, 'p_straw', s * .74, 1.185, 0, .17, .20, PI / 2 * k + .4, c=(1, .92, .75)) for k in (0, 1)]; m.tube([(s * .60, 1.262, .098), (s * .60, 1.17, .02), (s * .60, 1.262, -.098)], .008, 5, 'straw')
    cr(m, 'p_straw', 0, .40, 0, .50, .36, 3, .2, c=(1, .92, .75)); m.tube([(.115 * math.cos(q), 1.385, .108 * math.sin(q)) for q in np.arange(12) * 2 * PI / 12], .022, 6, cell='fab_flower', c=(.9, .25, .2), closed=True); m.COLc(0, .9, 0, .3, 1.8, .3)
def veg(m, k, x, z, y, w, d, n=8):
    """かごの野菜を1つずつ"""
    r = m.rng; col = dict(tomato=(.80, .10, .05), nasu=(.13, .06, .17), kyuri=(.15, .32, .08), imo=(.52, .30, .28), negi=(.90, .92, .80), daikon=(.93, .92, .86), mikan=(.92, .48, .05), cab=(.52, .68, .32))[k]
    for i in range(n):
        a, b = x + (i % 4 - 1.5) * w / 4.4, z + (i // 4 - (n // 4 - 1) / 2) * d / max(1, n // 4) * .85; c = tuple(v * r.uniform(.85, 1.1) for v in col)
        if k in ('tomato', 'mikan'): R = r.uniform(.036, .046); m.sphere(a, y + R * .8, b, R, 10, 6, sc=(1, .86, 1), mat='M_paint', c=c); (m.lathe([(.018, .0), (.004, .004), (.003, .012)], a, y + R * 1.55, b, 5, 'clean', c=(.16, .34, .08)) if k == 'tomato' else None)
        elif k == 'cab': m.sphere(a, y + .06, b, .085, 10, 6, sc=(1, .8, 1), band='clean', c=c)
        elif k == 'imo': m.sphere(a, y + .03, b, .045, 9, 6, sc=(1.4, .8, .9), band='straw', c=c)
        else: L_, R = dict(nasu=(.13, .026), kyuri=(.20, .015), negi=(.42, .012), daikon=(.32, .035))[k]; q = r.normal(0, .12); u = V(math.sin(q), 0, math.cos(q)); P = [V(a, y + R, b) + u * L_ * t + V(0, .01 * math.sin(t * 3 + 1.5), 0) for t in (-.5, -.35, 0, .35, .5)]; m.tube(P, [R * .4, R, R * 1.02, R * .8, R * .3], 7, mat='M_paint' if k != 'daikon' else None, band='clean', c=c)
def tray(m, x, y, z, w=.46, d=.36, h=.12, tilt=0, k='tomato', n=8):
    with m.at(x, y, z, 0, tilt): [m.box(0, h / 2, s * d / 2, w, h, .014, 'whitewood', c=WD) for s in (1, -1)]; [m.box(s * w / 2, h / 2, 0, .014, h, d, 'whitewood', c=WD) for s in (1, -1)]; m.box(0, .012, 0, w, .012, d, 'whitewood', c=(.6, .55, .5)); veg(m, k, 0, 0, h * .66, w, d, n)
@B('mujin', 'shop')
def mujin(m):
    C = (.88, .82, .74); [m.box(x, .75 + (0 if z > 0 else .1), z, .07, 1.5 + (0 if z > 0 else .2), .07, 'beam', c=C, bev=.008, skip='-y') for x in (-.75, .75) for z in (-.34, .34)]; [m.box(0, y, 0, 1.5, .025, .70, 'wplank', c=C) for y in (.42, .90)]; [m.box(0, y - .05, z, 1.5, .07, .035, 'beam', c=C) for y in (.42, .90) for z in (-.34, .34)]
    P = [[(-.95 + 1.9 * i / 38, 1.52 + .28 * k + .014 * math.sin(i * PI / 1.9 * 1.0), .64 - 1.18 * k) for i in range(39)] for k in (0, 1)]; g = m.gid()
    for i in range(38): m.poly([P[0][i], P[0][i + 1], P[1][i + 1], P[1][i]], 'oldpaint', u=(0, 0, 1), c=(.62, .74, .72), smooth=g); m.poly([P[1][i], P[1][i + 1], P[0][i + 1], P[0][i]], 'galva', u=(0, 0, 1), c=(.4, .38, .36), smooth=g + 900)
    [m.box(x, 1.60, .05, .05, .05, 1.1, 'beam', rx=.23) for x in (-.75, 0, .75)]; [tray(m, x, .93, .06, k=k, tilt=.13, n=n) for x, k, n in ((-.49, 'tomato', 12), (0, 'nasu', 8), (.49, 'kyuri', 8))]; tray(m, -.40, .44, .04, .62, .46, .15, k='imo', n=12); tray(m, .34, .44, .04, .62, .46, .10, k='daikon', n=8)
    m.box(0, 1.37, .40, 1.05, .28, .022, 'wplank', cells={'+z': 'sg_mujin'}, rx=.08, bev=.004); pb(m, .64, 1.02, .37, .15, .18, .12, (.78, .16, .12), bev=.01); m.box(.64, 1.113, .37, .07, .006, .012, 'rubber'); m.box(0, 1.10, -.335, 1.46, 1.30, .015, 'wplank', c=(.72, .66, .6)); m.COLc(0, .8, 0, 1.55, 1.6, .7)
@B('bonsai', 'yard')
def bonsai(m):
    C = (.36, .22, .17); [m.box(s * .14, .012, t * .08, .05, .024, .05, 'clean', c=C) for s in (1, -1) for t in (1, -1)]; loft(m, [(0, .02, 0, .185, .115), (0, .05, 0, .20, .125), (0, .115, 0, .215, .140), (0, .125, 0, .228, .152), (0, .138, 0, .228, .152), (0, .138, 0, .205, .130), (0, .118, 0, .20, .125)], 20, band='tile' if False else 'clean', c=C); m.sphere(0, .10, 0, .195, 14, 6, sc=(1, .28, .62), band='straw', c=(.24, .32, .12)); r = m.rng
    T = bez([(-.03, .10, 0), (.05, .18, .012), (.03, .27, -.005), (-.07, .34, .0), (-.03, .43, .01), (.03, .50, 0)], 14); m.tube(T, np.linspace(.036, .009, 14) * (1 + .12 * np.sin(np.arange(14) * 2.4)), 9, 'beam', c=(1, .88, .76))
    for i, (k, d, w) in enumerate(((3, (.19, .05, .03), .25), (5, (-.17, .03, -.03), .23), (8, (-.10, .05, .06), .21), (9, (.13, .05, -.04), .21), (11, (-.10, .05, -.02), .17), (13, (.0, .03, 0), .22))): e = T[k] + V(d); m.tube(bez([T[k], (T[k] + e) / 2 + V(0, .02, 0), e], 5), [.011, .010, .008, .006, .004], 5, 'beam', c=(1, .88, .76)); [cd(m, 'p_pine', e[0], e[1] - .03, e[2], w, .105, j * PI / 3 + i, c=(.95, 1, .9)) for j in range(3)]; cd(m, 'p_pine', e[0], e[1] + .02, e[2] + w * .32, w, w * .62, i, -PI / 2 + .12, c=(.8, .86, .75))
    m.COLc(0, .25, 0, .42, .5, .28)
def bed(m, x, z, w, y, cells, h=.24, n=3):
    r = m.rng
    for i in range(n): a = x + (i - (n - 1) / 2) * w / n; k = cells[i % len(cells)]; hh = h * r.uniform(.88, 1.12); cr(m, k, a, y, z, w / n * 1.45, hh, 3, r.uniform(0, 1))
@B('planter', 'yard')
def planter(m):
    C = (.58, .30, .21); x = -.115; W, D = .52, .20       # 樹脂の長鉢と素焼き鉢
    q = lambda w, d, y: [(x + s * w / 2, y, t * d / 2) for s, t in ((-1, 1), (1, 1), (1, -1), (-1, -1))]; R = [q(W * .88, D * .80, 0), q(W, D * .97, .165), q(W + .025, D + .025, .165), q(W + .025, D + .025, .19), q(W - .01, D - .01, .19), q(W - .02, D - .02, .15)]
    for a, b in zip(R[:-1], R[1:]): [m.cellq(a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i], 'sheet_w', c=C) for i in range(4)]
    m.poly(q(W - .02, D - .02, .165), 'straw', c=(.27, .20, .14)); [m.box(x + dx, .09, D * .455, .10, .055, .006, 'clean', c=(.52, .26, .18), rx=-.09) for dx in (-.17, 0, .17)]; S_(m, 'claypot', .265, 0, .01, .5, sc=.84); m.lathe([(0, 0), (.09, 0)], .265, .165, .01, 10, 'straw', c=(.27, .20, .14)); m.cap([(.265 + .095 * math.sin(a), .167, .01 + .095 * math.cos(a)) for a in np.arange(10) * PI / 5], 'straw', c=(.27, .20, .14))
    bed(m, x, 0, .54, .15, ['p_mari', 'p_pansy', 'p_mari'], .25); cr(m, 'p_geran', .265, .15, .01, .27, .27, 3, .4); m.COLc(0, .15, 0, .75, .3, .24)
    with m.lod1(): m.box(x, .095, 0, W, .19, D, 'clean', c=C, skip='-y'); cr(m, 'p_mari', x, .15, 0, .60, .25, 2, .15); cr(m, 'p_geran', .265, .15, .01, .26, .26, 2, .4)
@B('pots', 'yard')
def pots(m):
    """玄関先の鉢植えの集まり(1.5×.8m)"""
    r = m.rng; P = [(-.52, .10, 1.25, 'p_geran'), (-.20, .16, 1.0, 'p_pansy'), (.10, .20, .85, 'p_mari'), (.42, .10, 1.2, 'p_shiso'), (-.40, -.20, 1.45, 'p_shiso'), (.02, -.18, 1.3, 'p_mari'), (.62, -.16, 1.0, 'p_geran')]
    for i, (x, z, s, k) in enumerate(P):
        C = [(1, 1, 1), (.62, .70, .78), (.86, .88, .86)][i % 3]
        if i % 3 == 0: S_(m, 'claypot', x, 0, z, i, sc=s)
        else: m.lathe([(.075 * s, 0), (.112 * s, .16 * s), (.125 * s, .16 * s), (.128 * s, .195 * s), (.115 * s, .195 * s), (.108 * s, .16 * s)], x, 0, z, 14, 'clean', c=C)
        m.cap([(x + .108 * s * math.sin(a), .165 * s, z + .108 * s * math.cos(a)) for a in np.arange(10) * PI / 5], 'straw', c=(.25, .19, .13)); h = .30 * s * (1.35 if k == 'p_shiso' else 1); cr(m, k, x, .15 * s, z, .34 * s, h, 3, r.uniform(0, 1))
        with m.lod1(): m.lathe([(.08 * s, 0), (.12 * s, .19 * s)], x, 0, z, 6, 'clean', c=(.6, .36, .28) if i % 3 == 0 else C); cr(m, k, x, .15 * s, z, .34 * s, h, 2, i)
    S_(m, 'wcan', .30, 0, .36, 1.1, c=(.95, .97, 1)); m.COLc(0, .2, 0, 1.4, .4, .6)
@B('asagao', 'yard')
def asagao(m):
    """朝顔の緑のカーテン(幅1.8×高さ2.2)"""
    [m.tube([(x, 0, .25), (x, 2.25, -.05)], .012, 6, 'bamboo') for x in np.linspace(-.85, .85, 5)]; [m.tube([(-.9, y, .25 - y * .133), (.9, y, .25 - y * .133)], .009, 5, 'bamboo') for y in (.6, 1.2, 1.8, 2.2)]
    for i in range(3): m.lathe([(.12, 0), (.16, .22), (.175, .22), (.175, .25), (.15, .25), (.145, .21), (0, .21)], -.6 + i * .6, 0, .27, 14, 'clean', c=(.34, .44, .56))
    for i in range(3):
        for j in range(4): cd(m, 'p_asagao', -.58 + i * .58 + (j % 2) * .06, .20 + j * .47, .27 - j * .0625 + (i % 2) * .05, .72, .62, (i - 1) * .10, -.13, up=.35)
    m.COLc(0, 1.1, .1, 1.8, 2.2, .3)
@B('bucket', 'throw')
def bucket(m):
    C = (.90, .93, .95); m.lathe([(0, .012), (.100, .012), (.100, 0), (.107, 0), (.110, .016), (.124, .115), (.127, .118), (.126, .124), (.143, .245), (.150, .247), (.153, .254), (.149, .261), (.141, .258), (.136, .235), (.103, .02), (0, .02)], n=20, band='galva', c=C)
    for s in (1, -1): m.box(s * .149, .225, 0, .008, .045, .035, 'galva', c=C, bev=.002)
    m.tube(bez([(.150, .235, 0), (.13, .262, .075), (0, .272, .142), (-.13, .262, .075), (-.150, .235, 0)], 12), .0035, 5, 'galva'); m.tube([(-.05, .271, .137), (.05, .271, .137)], .010, 7, 'whitewood'); m.COLc(0, .135, 0, .3, .27, .3)
@B('crate', 'throw', 'breakable')
def crate(m): S_(m, 'crate', sc=(.68, .86, .93)); m.COLc(0, .15, 0, .56, .3, .38)
@B('fish_crates', 'harbor')
def fish_crates(m):
    """積んだ魚箱と発泡箱(1.7×1.0×.9m)"""
    r = m.rng
    for i, (x, y, z, a) in enumerate(((-.50, 0, -.10, .04), (-.49, .245, -.09, -.03), (.10, 0, -.16, -.06), (.04, 0, .34, .5))): S_(m, 'pcrate', x, y, z, a, c=[(1, 1, 1), (.62, .80, 1.0), (1, .86, .55)][i % 3], lo=True)
    for x, y, z, a in ((.62, 0, -.10, .08), (.63, .27, -.12, -.05), (.60, 0, .36, .3)):      # 発泡の箱
        with m.at(x, y, z, a): pb(m, 0, .11, 0, .54, .22, .34, (.96, .97, .97), bev=.018, cells={'+z': 'fishcase'}); pb(m, 0, .24, 0, .56, .045, .36, (.98, .98, .98), bev=.012)
        with m.lod1(), m.at(x, y, z, a): m.box(0, .13, 0, .56, .26, .36, 'clean', c=(.95, .96, .96), skip='-y')
    S_(m, 'crate', -.52, 0, .40, 1.45, sc=.8); m.COLc(-.2, .3, -.1, 1.2, .6, .5); m.COLc(.6, .25, 0, .6, .5, .9)
@B('melon_box', 'throw', 'item')
def melon_box(m):
    S_(m, 'carton', 0, 0, 0, PI / 2, sc=(.88, .75, .82), lo=True)
    for x in (-.1, .1): m.sphere(x, .27, 0, .088, 16, 9, cell='melon_net', mat='M_detail'); m.tube([(x, .35, 0), (x + .004, .378, .004), (x + .035, .383, 0)], [.006, .005, .006], 5, 'clean', c=(.42, .46, .24)); m.tube([(x - .03, .381, .0), (x + .035, .383, 0)], .005, 5, 'clean', c=(.42, .46, .24))
    m.COLc(0, .16, 0, .42, .34, .3)
@B('tire', 'street')
def tire(m): S_(m, 'tyre', 0, .10, 0, .4, -PI / 2, sc=1.04) if False else S_(m, 'tyre', 0, .086, .312, 0, -PI / 2, sc=1.04, c=(.9, .9, .9)); m.COLc(0, .1, 0, .6, .2, .6)
@B('cone', 'street', 'throw')
def cone(m):
    O = (.90, .27, .05); m.box(0, .018, 0, .37, .036, .37, 'rubber', bev=.010); P = [(.145, .034), (.142, .045), (.108, .20), (.108, .20), (.075, .355), (.075, .355), (.050, .47), (.050, .47), (.036, .54), (.036, .54), (.022, .69), (.016, .70), (.012, .69), (.0, .60)]
    for a, b, c in ((0, 3, O), (3, 5, (.93, .93, .90)), (5, 7, O), (7, 9, (.93, .93, .90)), (9, 14, O)): m.lathe(P[a:b] if a == 0 else P[a:b], n=18, band='clean', c=c)
    m.COLc(0, .33, 0, .26, .7, .26)
@B('barricade', 'street')
def barricade(m):
    [m.box(0, y, .02, 1.2, .16, .022, 'clean', cells={'+z': 'hazard', '-z': 'hazard'}, bev=.004) for y in (.72, .45)]
    for x in (-.5, .5): m.tube(bez([(x, .0, -.28), (x, .55, -.10), (x, .84, 0), (x, .55, .09), (x, 0, .28)], 13), .016, 8, 'oldpaint', c=(.92, .70, .08)); m.tube([(x, .22, -.21), (x, .22, .21)], .009, 6, 'oldpaint', c=(.92, .70, .08)); m.lathe([(.042, 0), (.042, .03), (.036, .035), (.036, .085), (.026, .105), (0, .11)], x, .845, 0, 12, cell='lamp_amber', mat='M_lamp')
    m.COLc(0, .45, 0, 1.2, .9, .3)
@B('drum', 'explosive')
def drum(m): S_(m, 'drum', sc=1.01); m.COLc(0, .44, 0, .56, .88, .56)
@B('barrel', 'street')
def barrel(m): S_(m, 'barrel', sc=.94); m.COLc(0, .44, 0, .58, .88, .58)
def cyl50(m, x, z, a=0):
    C = (.70, .72, .71)
    with m.at(x, 0, z, a):
        m.lathe([(.150, 0), (.160, .0), (.160, .055), (.150, .07), (.182, .105), (.185, .13), (.185, .50), (.189, .505), (.189, .52), (.185, .525), (.185, .92), (.170, 1.0), (.115, 1.06), (.05, 1.075), (0, 1.076)], n=20, band='clean', c=C); g = m.gid(); T = np.linspace(.55, 2 * PI - .55, 15)      # 保護枠
        for q0, q1 in zip(T[:-1], T[1:]):
            f = lambda q, y, r: (r * math.sin(q), y, r * math.cos(q)); m.cellq(f(q0, 1.03, .108), f(q1, 1.03, .108), f(q1, 1.22, .100), f(q0, 1.22, .100), 'sheet_r', c=C, smooth=g, sub=(.2, 0, .3, 1)); m.cellq(f(q1, 1.03, .104), f(q0, 1.03, .104), f(q0, 1.22, .096), f(q1, 1.22, .096), 'sheet_r', c=(.5, .5, .5), smooth=g + 600, sub=(.2, 0, .3, 1))
        m.lathe([(.022, 0), (.022, .07), (.012, .08), (.032, .085), (.032, .105), (0, .11)], 0, 1.07, 0, 9, 'galva', c=(.85, .72, .42)); m.cellq((-.075, .62, .187), (.075, .62, .187), (.075, .74, .187), (-.075, .74, .187), 'tel', sub=(0, .2, 1, .8), c=(.9, .9, .9))
@B('lpgas', 'explosive')
def lpgas(m):
    m.box(0, .02, 0, .86, .06, .44, 'concrete', bev=.01); [cyl50(m, s * .20, .02, s * .2) for s in (1, -1)]; [m.tube(bez([(s * .20, 1.13, .02), (s * .14, 1.27, -.06), (s * .03, 1.28, -.13)], 8), .011, 6, 'rubber') for s in (1, -1)]; m.box(0, 1.27, -.15, .13, .10, .07, 'galva', bev=.01); m.tube(bez([(.03, 1.24, -.15), (.05, 1.1, -.17), (.05, .3, -.17), (.05, .0, -.17)], 9), .012, 6, 'galva'); m.tube([(-.40, .78, .12), (-.2, .78, .218), (0, .77, .20), (.2, .78, .218), (.40, .78, .12)], .008, 5, 'galva'); m.COLc(0, .62, 0, .8, 1.24, .38)
@B('lantern', 'stone')
def lantern(m):
    S_(m, 'lantern'); 
    for a in range(3):
        with m.at(0, 0, 0, PI / 6 + a * PI * 2 / 3): m.cellq((-.07, 1.19, .13), (.07, 1.19, .13), (.07, 1.40, .13), (-.07, 1.40, .13), 'white', mat='M_lamp', c=(.30, .24, .15))
    m.EMP('LIGHT_fire', 0, 1.29, 0); m.COLc(0, .95, 0, .5, 1.9, .5)
@B('saisen', 'shrine')
def saisen(m):
    C = (1, .86, .72); m.box(0, .33, 0, 1.08, .54, .54, 'beam', c=C, skip='+y', bev=.008); m.box(0, .035, 0, 1.2, .09, .64, 'beam', bev=.012); [m.box(0, .6, z, 1.18, .055, .055, 'beam', bev=.008) for z in (-.275, .275)]; [m.box(x, .6, 0, .055, .055, .54, 'beam', bev=.008) for x in (-.56, .56)]; [m.box(x, .33, z, .06, .56, .06, 'beam', bev=.008) for x in (-.53, .53) for z in (-.26, .26)]
    [m.box(-.47 + i * .0855, .585, 0, .038, .038, .52, 'beam', c=C, rz=PI / 4) for i in range(12)]; m.poly([(-.53, .46, .26), (.53, .46, .26), (.53, .46, -.26), (-.53, .46, -.26)], 'rubber'); [m.box(x, y, .272, .07, .07, .006, 'galva', c=(.5, .44, .3)) for x in (-.48, .48) for y in (.12, .54)]; m.COLc(0, .32, 0, 1.1, .64, .56)
@B('bell', 'shrine')
def bell(m):
    BR = (.30, .40, .34)
    for x in (-1.0, 1.0):
        for z in (-1.0, 1.0): m.tube([(x * 1.12, .10, z * 1.12), (x, 2.7, z)], .09, 12, 'beam', c=(1, .92, .84)); m.lathe([(.20, -.02), (.19, .06), (.13, .10), (0, .10)], x * 1.12, 0, z * 1.12, 12, 'granite'); m.COLc(x * 1.06, 1.35, z * 1.06, .22, 2.7, .22)
    [m.box(0, 2.6, z, 2.4, .16, .12, 'beam', bev=.01) for z in (-1, 1)]; [m.box(x, 2.6, 0, .12, .16, 2.4, 'beam', bev=.01) for x in (-1, 0, 1)]; [m.box(0, .75, z, 2.2, .08, .05, 'beam') for z in (-1.08,)]; t_ = kit.TL['tile']; kit.TL['tile'] = kit.TL['granite']; hip_roof(m, 0, 0, 2.3, 2.3, 2.75, .55, .55, rafters=0, gutter=False, rh=.16, gable=.5); kit.TL['tile'] = t_; m.colm.clear()
    m.lathe([(0, .12), (.31, .12), (.345, 0), (.372, .0), (.378, .02), (.372, .07), (.352, .085), (.350, .26), (.356, .27), (.356, .29), (.347, .30), (.330, .62), (.334, .63), (.334, .65), (.325, .66), (.305, .88), (.255, .98), (.13, 1.04), (0, 1.05)], 0, 1.15, 0, 22, 'galva', c=BR); [m.lathe([(.013, 0), (.010, .012), (0, .014)], *(V(0, 1.15 + y, 0) + V(math.sin(q), 0, 0) * r_), 4, 'galva', c=BR) for y, r_ in () for q in ()]
    [m.sphere(.316 * math.sin(q), 1.15 + y, .316 * math.cos(q), .014, 5, 3, band='galva', c=BR) for y in (.72, .79, .86) for q in np.arange(12) * PI / 6]; m.tube(bez([(-.08, 2.19, 0), (-.09, 2.30, 0), (0, 2.38, 0), (.09, 2.30, 0), (.08, 2.19, 0)], 9), .026, 7, 'galva', c=BR); m.tube([(0, 2.37, 0), (0, 2.55, 0)], .018, 6, 'rust')
    with m.part('SWING', (0, 2.5, .95), dict(swing=1)): m.tube([(0, 1.45, .5), (0, 1.45, 1.5)], .07, 12, 'whitewood'); [m.tube([(0, 2.55, .95), (0, 1.5, z)], .01, 4, 'straw', caps=False) for z in (.7, 1.3)]
    m.COLc(0, 1.65, 0, .7, 1.0, .7); L(m, (0, 1.7, 0, .7, 1, .7, 'galva', BR), (0, 2.95, 0, 3.0, .4, 3.0, 'kawara', (.4, .42, .44)), *[(x, 1.35, z, .16, 2.7, .16, 'beam') for x in (-1.06, 1.06) for z in (-1.06, 1.06)])
@B('crossing', 'track')
def crossing(m):
    m.box(0, .05, 0, .42, .14, .42, 'concrete', bev=.02); Y_, K_ = (.95, .74, .08), (.13, .13, .13)
    for i in range(12): m.lathe([(.055, .1 + i * .24), (.055, .34 + i * .24)], n=12, band='clean', c=Y_ if i % 2 else K_)
    for a in (.78, -.78): m.box(0, 2.72, .08 + a * .015, 1.0, .15, .018, 'clean', rz=a, cells={'+z': 'hazard', '-z': 'hazard'}, bev=.003)
    y = 2.15; m.box(0, y, .05, .95, .10, .06, 'rubber', bev=.008)
    for s in (1, -1): m.lathe([(0, -.01), (.165, -.01), (.175, .0), (.175, .015), (.165, .02), (0, .02)], s * .34, y, .09, 22, 'rubber', axis='z'); m.lathe([(.092, 0), (.098, .06), (.104, .17), (.100, .17), (.090, .02)], s * .34, y, .11, 16, 'rubber', axis='z'); m.cellpoly([(s * .34 + .085 * math.cos(q), y + .085 * math.sin(q), .125) for q in np.arange(14) * PI / 7], 'siren', [(.5 + .48 * math.cos(q), .5 + .48 * math.sin(q)) for q in np.arange(14) * PI / 7], mat='M_lamp'); m.EMP(f'LIGHT_blink_{0 if s > 0 else 1}', s * .34, y, .3)
    pb(m, 0, 1.0, .28, .34, .62, .3, (.72, .74, .73), cell='sheet_r', bev=.02); pb(m, .0, 1.33, .28, .37, .03, .33, (.72, .74, .73), bev=.01); m.lathe([(.12, 0), (.115, .04), (.10, .12), (.04, .16), (0, .165)], 0, 2.98, 0, 16, 'clean', c=(.84, .84, .78))
    with m.part('BAR', (.2, 1.0, .28), dict(bar=1)):
        for i in range(12): m.tube([(.2 + i * .33, 1.0, .28), (.2 + (i + 1) * .33, 1.0, .28)], .026, 9, 'clean', c=Y_ if i % 2 else K_, caps=i in (0, 11))
        m.box(-.25, 1.0, .28, .3, .16, .06, 'rubber', bev=.01)
    m.COLc(0, 1.4, 0, .3, 2.8, .3); m.COLc(0, .8, .28, .34, 1, .3)
@B('haystack', 'field')
def haystack(m):
    """稲わらを棒のまわりに積んだ「にお」"""
    r = m.rng; P = [(.60, .0), (.74, .20), (.76, .55), (.70, .90), (.58, 1.22), (.40, 1.48), (.20, 1.68), (.10, 1.76)]; loft(m, [(0, y, 0, q, q, .035, i, 9) for i, (q, y) in enumerate(P)], 22, band='straw', c=(.92, .86, .74)); m.lathe([(.045, 1.70), (.10, 1.80), (.12, 1.86), (.05, 1.98), (0, 2.0)], n=10, band='straw', c=(.9, .82, .68)); m.tube([(0, 1.9, 0), (.01, 2.12, 0)], .022, 6, 'bamboo'); m.tube([(.075 * math.sin(q), 1.775, .075 * math.cos(q)) for q in np.arange(8) * PI / 4], .012, 5, 'straw', c=(.7, .6, .44), closed=True)
    for y, q, w, h, n, t in ((-.08, .70, .74, .44, 9, .08), (.12, .735, .74, .44, 9, .04), (.36, .75, .74, .44, 9, .0), (.60, .73, .72, .44, 9, -.06), (.84, .67, .68, .42, 9, -.18), (1.06, .56, .62, .40, 8, -.34), (1.27, .42, .52, .36, 7, -.56), (1.45, .24, .40, .34, 5, -.74)): [cd(m, 'p_straw', (q + .03) * math.sin(a), y, (q + .03) * math.cos(a), w, h, a, t, c=(b_ := r.uniform(.84, 1.06), b_ * .93, b_ * .78), up=.35) for a in np.arange(n) * 2 * PI / n + r.uniform(0, 1)]
    m.COLc(0, .8, 0, 1.2, 1.6, 1.2)
@B('goal_gate', 'sport')
def goal_gate(m): m.tube([(-.11, 0, 0), (-.11, .19, 0), (.11, .19, 0), (.11, 0, 0)], .009, 6, 'paint', c=(.95, .95, .92)); m.box(.0, .26, 0, .1, .12, .008, 'paint', c=(.85, .15, .1)); m.tube([(0, .19, 0), (0, .22, 0)], .005, 4, 'paint')
@B('rail', 'track')
def rail_(m):
    """線路4m。X方向に走る(線路の向き=X軸)"""
    m.poly([(-2, .0, 1.35), (2, 0, 1.35), (2, .16, .95), (-2, .16, .95)], 'granite', c=(.75, .68, .6)); m.poly([(2, 0, -1.35), (-2, 0, -1.35), (-2, .16, -.95), (2, .16, -.95)], 'granite', c=(.75, .68, .6)); m.poly([(-2, .16, .95), (2, .16, .95), (2, .16, -.95), (-2, .16, -.95)], 'granite', c=(.78, .72, .64)); [m.box(-1.67 + i * .667, .18, 0, .2, .1, 2.0, 'beam', c=(1.0, .95, .9), skip='-y') for i in range(6)]
    for s in (1, -1):
        z = s * .5335 + s * .03; p = [(-.055, 0), (.055, 0), (.055, .015), (.01, .03), (.01, .1), (.032, .11), (.032, .14), (-.032, .14), (-.032, .11), (-.01, .1), (-.01, .03), (-.055, .015)]
        for i in range(1, 11): (za, ya), (zb, yb) = p[i], p[(i + 1) % 12]; q = [(-2, .23 + ya, z + za), (2, .23 + ya, z + za), (2, .23 + yb, z + zb), (-2, .23 + yb, z + zb)]; m.poly(q[::1], 'galva' if i == 6 else 'rust', u=(1, 0, 0), c=(1.15, 1.15, 1.15) if i == 6 else None)
    m.COLc(0, .1, 0, 4, .2, 2); m.COLc(0, .3, .56, 4, .14, .07); m.COLc(0, .3, -.56, 4, .14, .07); L(m, (0, .08, 0, 4, .16, 2.2, 'granite', (.75, .68, .6)), (0, .3, .56, 4, .14, .06, 'rust'), (0, .3, -.56, 4, .14, .06, 'rust'))
@B('bridge_rail', 'street')
def bridge_rail(m): m.box(0, .14, 0, 4, .28, .34, 'concrete', skip='-y'); [m.box(x, .68, 0, .22, .8, .24, 'concrete', skip='-y') for x in (-1.89, 0)]; [m.box(0, y, 0, 4, .1, .1, 'paint', c=(.62, .74, .66)) for y in (.55, .8)]; m.box(0, 1.08, 0, 4, .1, .22, 'concrete'); m.COLc(0, .56, 0, 4, 1.13, .3)
@B('scarecrow_net', 'field')
def scarecrow_net(m):
    """防鳥テープ杭2m"""
    [m.tube([(x, 0, 0), (x, 1.35, 0)], .016, 5, 'whitewood', c=(.8, .95, .6)) for x in (-1, 1)]
    for y in (1.25, .95): P = [(-1 + i * .125, y - .06 * math.sin(PI * i / 16), 0) for i in range(17)]; [m.poly([V(P[i]) + V(0, -.012, .008 * (-1) ** i), V(P[i + 1]) + V(0, -.012, -.008 * (-1) ** i), V(P[i + 1]) + V(0, .012, .008 * (-1) ** i), V(P[i]) + V(0, .012, -.008 * (-1) ** i)][::k], 'galva', c=(.95, .3, .25) if i % 2 else (1.2, 1.2, 1.25)) for i in range(16) for k in (1, -1)]
@B('kairanban', 'item')
def kairanban(m): m.box(0, 0, 0, .23, .31, .012, 'paint', c=(.3, .5, .4), cells={'+z': 'kairanban'}); m.box(0, .135, .01, .08, .035, .014, 'galva')
@B('cane', 'weapon')
def cane(m):
    with m.at(0, .76, 0):
        m.tube([(0, -.72, 0), (0, .1, 0), (0, .16, .008), (0, .195, .045), (0, .19, .095), (0, .165, .115)], [.011, .013, .0135, .0135, .013, .012], 8, 'beam', c=(1.7, 1.4, 1.1)); m.tube([(0, -.76, 0), (0, -.715, 0)], .015, 8, 'rubber'); m.tube([(0, .02, 0), (0, .035, 0)], .0145, 8, 'galva', c=(1.1, .9, .5))
def umbrella2(m):
    with m.at(0, 0, 0, 0, PI):
        m.tube([(0, .115, .065), (0, .15, .065), (0, .175, .04), (0, .16, .01), (0, .12, 0), (0, 0, 0)], .011, 7, 'beam', c=(1.4, 1, .8)); prof = [(.022, -.02), (.034, -.08), (.036, -.22), (.028, -.45), (.012, -.62)]; g = m.gid(); prev = None; n = 14
        for r, y in prof[::-1]:
            rg = [((r * (1.12 if i % 2 else .82)) * math.sin(i * 2 * PI / n + y * 2.2), y, (r * (1.12 if i % 2 else .82)) * math.cos(i * 2 * PI / n + y * 2.2)) for i in range(n)]
            if prev: m.ring(prev, rg, 'paint', c=(.42, .10, .16), smooth=g)
            prev = rg
        m.tube([(0, -.74, 0), (0, -.6, 0)], .006, 6, 'galva'); m.lathe([(.037, 0), (.037, .02)], 0, -.2, 0, 10, 'paint', c=(.42, .1, .16))
BUILDERS['umbrella'] = (umbrella2, ('weapon',))
@B('daikon', 'weapon')
def daikon(m):
    with m.at(0, 0, 0, 0, PI):
        m.lathe([(0, 0), (.004, .02), (.018, .07), (.036, .16), (.046, .27), (.047, .36), (.040, .40), (.02, .415)], 0, -.33, 0, 12, 'paint', cs=[(.96, .96, .92)] * 5 + [(.86, .93, .72), (.55, .75, .35), (.5, .7, .3)]); r = m.rng
        for i in range(9):
            a = i * 2.4; l = r.uniform(.2, .32); d = V(math.cos(a), 0, math.sin(a)); s = V(-d[2], 0, d[0]); p = V(0, .075, 0); t = .55 + .3 * (i % 3); q = [p + d * .008, p + d * l * .35 + V(0, l * .8, 0), p + d * l * t + V(0, l * 1.15, 0)]; m.tube(q, .005, 3, 'paint', c=(.75, .88, .55), caps=False)
            for k in range(1, 3): w = .035 - .008 * k; a_, b_ = q[k - 1] * .4 + q[k] * .6, q[k] + (q[k] - q[k - 1]) * .25; mid = (a_ + b_) / 2; f = [a_, mid + s * w, b_, mid - s * w]; m.plain(f, 'M_plastic', (.22, .45, .12)); m.plain(f[::-1], 'M_plastic', (.24, .48, .14))
@B('kuwa', 'weapon')
def kuwa(m):
    with m.at(0, .45, 0): m.tube([(0, -.45, 0), (0, .85, 0)], .016, 8, 'whitewood', c=(.9, .78, .62)); m.tube([(0, .80, 0), (0, .9, 0)], .024, 8, 'rust'); m.poly([(-.06, .87, .02), (.06, .87, .02), (.07, .70, .34), (-.07, .70, .34)], 'rust', c=(.8, .8, .85)); m.poly([(.06, .858, .018), (-.06, .858, .018), (-.07, .688, .338), (.07, .688, .338)], 'rust', c=(.7, .7, .75)); m.poly([(-.07, .70, .34), (.07, .70, .34), (.075, .665, .40), (-.075, .665, .40)], 'galva'); m.poly([(.07, .69, .338), (-.07, .69, .338), (-.075, .663, .40), (.075, .663, .40)], 'galva')
@B('dentures', 'weapon')
def dentures(m):
    PK = (.86, .42, .42); IV = (.96, .94, .86)
    for y, s in ((0, 1), (.03, -1)):
        U = [(.027 * math.cos(q), y, .034 * math.sin(q)) for q in np.linspace(-.25, PI + .25, 11)]; m.tube(U, .0065, 6, mat='M_paint', c=PK, sq=1.4)
        for i in range(10): q = -.1 + (PI + .2) * (i + .5) / 10; m.box(.0275 * math.cos(q), y + s * .0095, .0345 * math.sin(q), .0088, .011, .0055, mat='M_paint', c=IV, ry=-q + PI / 2, bev=.0015)
@B('airgun', 'weapon')
def airgun(m): W = (1.25, .85, .6); m.extr([(-.30, -.115), (-.29, .015), (-.08, .012), (-.02, -.005), (.02, .0), (.32, -.002), (.34, -.03), (.1, -.045), (.03, -.045), (-.005, -.06), (-.035, -.11), (-.075, -.10), (-.06, -.045), (-.12, -.055)], -.019, .019, 'beam', c=W, axis='x', smooth=0); m.box(0, .02, .08, .032, .036, .34, 'rubber', bev=.008); m.tube([(0, .028, .2), (0, .028, .74)], .009, 8, 'galva', c=(.45, .45, .48)); m.tube([(0, .008, .2), (0, .008, .56)], .012, 8, 'galva', c=(.45, .45, .48)); m.tube([(0, .078, -.05), (0, .078, .0), (0, .078, .16), (0, .078, .21)], [.019, .014, .014, .021], 10, 'rubber'); [m.box(0, .052, z, .02, .03, .02, 'rubber') for z in (.02, .13)]; m.tube([(0, -.04, .045), (0, -.055, .02), (0, -.045, -.01)], .003, 4, 'rubber'); m.tube([(.02, .025, .0), (.045, .02, -.01)], .005, 5, 'galva'); m.EMP('MUZZLE', 0, .028, .75)
@B('shotgun', 'weapon')
def shotgun(m): W = (1.05, .66, .45); m.extr([(-.36, -.13), (-.35, -.0), (-.1, .012), (-.02, .005), (.03, -.005), (.03, -.035), (-.01, -.05), (-.045, -.1), (-.08, -.09), (-.075, -.045), (-.14, -.06)], -.021, .021, 'beam', c=W, axis='x'); m.box(0, .01, .05, .046, .058, .15, 'galva', c=(.6, .58, .55), bev=.01); [m.tube([(x, .022, .11), (x, .022, .74)], .0115, 8, 'galva', c=(.32, .33, .36), capc='black') for x in (-.0125, .0125)]; m.extr([(.12, .005), (.36, .008), (.38, -.015), (.3, -.035), (.12, -.035)], -.023, .023, 'beam', c=W, axis='x'); m.box(0, .036, .42, .006, .004, .6, 'rubber'); m.sphere(0, .04, .725, .004, 5, 3, band='galva', c=(1.2, 1, .5)); m.tube([(0, -.02, .07), (0, -.055, .045), (0, -.045, -.0)], .003, 4, 'rubber'); m.EMP('MUZZLE', 0, .022, .75)
@B('rocket', 'weapon')
def rocket(m): m.tube([(0, 0, -.55), (0, 0, .1)], .006, 5, 'whitewood', c=(.8, .7, .5)); m.tube([(.0, .022, -.12), (0, .022, .12)], .022, 10, cell='rocket_lab'); m.tube([(0, .022, .12), (0, .022, .19)], [.026, .002], 10, 'paint', c=(.95, .75, .15)); m.tube([(0, .022, -.12), (.01, .03, -.17), (0, .02, -.2)], .003, 3, 'straw'); m.EMP('MUZZLE', 0, .022, -.13, PI)
@B('geta', 'weapon')
def geta(m): m.box(0, .045, 0, .095, .016, .235, 'whitewood', c=(.9, .78, .62), bev=.006); [m.box(0, .02, z, .09, .04, .022, 'whitewood', c=(.85, .72, .56)) for z in (.045, -.06)]; [m.tube([(0, .055, .07), (s * .025, .085, .03), (s * .042, .055, -.035)], .008, 6, 'paint', c=(.75, .1, .12)) for s in (1, -1)]
@B('soup', 'weapon')
def soup(m): m.lathe([(0, .012), (.03, .012), (.034, 0), (.034, .012), (.052, .028), (.062, .055), (.064, .075), (.058, .073), (.055, .06)], n=16, mat='M_paint', cs=[(.05, .03, .03)] * 4 + [(.07, .03, .03)] * 3 + [(.5, .06, .04)] * 2); m.cellpoly([(.056 * math.cos(q), .064, -.056 * math.sin(q)) for q in np.arange(16) * PI / 8], 'soup', [(.5 + .49 * math.cos(q), .5 + .49 * math.sin(q)) for q in np.arange(16) * PI / 8])
def simple(id, f, col=None, *tags, **k):
    def g(m): f(m, **k); (m.COLc(0, col[1] / 2, 0, *col) if col else None)
    BUILDERS[id] = (g, tags)
def vase2(m): S_(m, 'vase', sc=1.13)
simple('tv', tv, (.92, .56, .2), 'loot'); simple('zabuton', zabuton, None, 'interior'); simple('chabudai', chabudai, (.8, .33, .8), 'interior'); simple('tansu', tansu, (.95, 1.1, .42), 'interior'); simple('butsudan', butsudan, (.85, 1.66, .55), 'interior'); simple('vase', vase2, (.3, .5, .3), 'loot'); simple('painting', painting, None, 'loot'); simple('goldbar', goldbar, (.25, .045, .09), 'loot'); simple('safe', safe, (.6, .7, .55), 'loot'); simple('tea_set', tea_set, (.44, .13, .44), 'loot'); simple('taiko', taiko, (.86, 1.05, .9), 'festival')
@B('kotatsu', 'interior')
def _(m): kotatsu(m); mikan(m, .1, .435, -.1); m.COLc(0, .21, 0, 1.3, .43, 1.3)
@B('chochin', 'festival')
def chochin(m):
    N = 17; P = [(.052 + .124 * math.sin(PI * i / (N - 1)) ** .55 + (.006 if i % 2 else 0), .38 * i / (N - 1)) for i in range(N)]; g = m.gid(); n = 16; f = lambda i, k: (P[i][0] * math.sin(k * 2 * PI / n), P[i][1] - .42, P[i][0] * math.cos(k * 2 * PI / n))
    for i in range(N - 1): [m.cellq(f(i, k), f(i, k + 1), f(i + 1, k + 1), f(i + 1, k), 'chochin_a', sub=(k / n, i / (N - 1), (k + 1) / n, (i + 1) / (N - 1)), smooth=g, mat='M_window') for k in range(n)]
    [m.lathe([(0, y), (.060, y), (.063, y + .005), (.063, y + .028), (.056, y + .032), (0, y + .032)], 0, 0, 0, 14, 'rubber') for y in (-.45, -.05)]; m.tube(bez([(-.05, -.02, 0), (0, .02, 0), (.05, -.02, 0)], 7), .004, 5, 'galva'); m.EMP('LIGHT_glow', 0, -.23, 0)
# ================================================================ 商店前・農具
def nob(cell):
    def f(m):
        m.lathe([(.17, -.01), (.17, .06), (.15, .09), (.03, .10)], n=14, band='concrete'); m.tube([(0, .08, 0), (0, 2.45, 0)], .013, 8, 'clean', c=(.92, .92, .90)); m.tube([(-.02, 2.40, 0), (.60, 2.40, 0)], .007, 6, 'clean', c=(.92, .92, .90)); g = m.gid(); N, K = 6, 12; w, h = .56, 1.72
        def p(i, j, s): t, u = i / N, j / K; return (.015 + w * t, 2.385 - h * u + .015 * math.sin(t * 4 + u * 5) * u, .07 * math.sin(t * 3.4 + u * 4.2) * (.25 + u) * t + s * .005)
        for i in range(N):
            for j in range(K): U = (i / N, 1 - (j + 1) / K, (i + 1) / N, 1 - j / K); m.cellq(p(i, j + 1, 1), p(i + 1, j + 1, 1), p(i + 1, j, 1), p(i, j, 1), cell, sub=U, smooth=g); m.cellq(p(i + 1, j + 1, -1), p(i, j + 1, -1), p(i, j, -1), p(i + 1, j, -1), cell, sub=(U[2], U[1], U[0], U[3]), smooth=g + 900, c=(.8, .8, .8))
        [m.box(.008, 2.30 - j * .40, 0, .03, .02, .006, 'clean') for j in range(4)]; m.COLc(0, 1.1, 0, .1, 2.2, .1)
        with m.lod1(): m.box(0, 1.2, 0, .03, 2.4, .03, 'clean'); [m.cellq((.015, .665, s * .002), (.575, .665, s * .002), (.575, 2.385, s * .002), (.015, 2.385, s * .002), cell) if s > 0 else m.cellq((.575, .665, -.002), (.015, .665, -.002), (.015, 2.385, -.002), (.575, 2.385, -.002), cell, sub=(1, 0, 0, 1)) for s in (1, -1)]
    return f
BUILDERS['nobori'] = (nob('nb_yasai'), ('shop',)); BUILDERS['nobori_b'] = (nob('nb_umi'), ('shop',))
@B('beer_case', 'shop', 'throw')
def beer_case(m):
    C = (.70, .52, .12); W, H, D = .44, .30, .34; pb(m, 0, .02, 0, W, .03, D, C, bev=.006); [pb(m, 0, y, s * D / 2, W, h, .016, C, bev=.004, cells={'+z' if s > 0 else '-z': 'case'} if h > .1 else {}) for s in (1, -1) for y, h in ((.10, .13), (.275, .045))]; [pb(m, s * W / 2, y, 0, .016, h, D, C, bev=.004) for s in (1, -1) for y, h in ((.10, .13), (.275, .045))]; [pb(m, a * (W / 2 - .01), .16, b * (D / 2 - .01), .035, .28, .035, C, bev=.006) for a in (1, -1) for b in (1, -1)]
    for i in range(5):
        for j in range(4):
            if (i * 7 + j * 3) % 9 != 4: m.lathe([(.034, .04), (.034, .20), (.016, .265), (.014, .31), (.016, .315), (.016, .325), (0, .326)], -.164 + i * .082, 0, -.118 + j * .079, 8, 'clean', c=(.26, .12, .05))
    m.COLc(0, .16, 0, W, .33, D)
@B('farm_tools', 'field')
def farm_tools(m):
    """納屋の壁に立てかけた農具と長靴(幅1.5m, 壁は -Z側)"""
    w = (.92, .82, .68); rx = -.20
    def lean(x, a=0): return m.at(x, 0, .22, a, rx)
    with lean(-.55): m.tube([(0, .12, 0), (0, 1.35, 0)], .015, 8, 'whitewood', c=w); m.box(0, .10, .10, .17, .012, .24, 'rust', rx=.35, bev=.003); m.tube([(0, .08, 0), (0, .17, 0)], .023, 8, 'rust')
    with lean(-.32):
        m.tube([(0, .30, 0), (0, 1.42, 0)], .015, 8, 'whitewood', c=w); m.box(0, .30, 0, .20, .02, .03, 'rust'); [m.tube([(x, .30, 0), (x, .10, .02), (x, .0, .05)], [.008, .007, .003], 6, 'rust') for x in (-.09, -.03, .03, .09)]
    S_(m, 'spade', -.08, .50, .11, .2, rx, sc=1.0, lo=False) if False else S_(m, 'spade', -.08, 0, .24, 0, rx, sc=1.05, lo=False); S_(m, 'broom', .22, 0, .22, 0, rx, sc=1.0, lo=False)
    with lean(.46): m.tube([(0, .02, 0), (0, 1.55, 0)], .011, 7, 'bamboo'); cr(m, 'p_straw', 0, .0, 0, .30, .62, 3, .2, c=(.72, .58, .42)); m.lathe([(.035, .55), (.022, .70)], n=8, band='straw', c=(.6, .5, .4))
    S_(m, 'boots', .62, 0, .30, .25, lo=False); S_(m, 'bucket', -.70, 0, .34, .6, sc=.62, lo=False); m.COLc(0, .5, .12, 1.4, 1.0, .35)
@B('firewood', 'field')
def firewood(m):
    """薪の山(2.0×1.1×.45m)と波板の覆い"""
    r = m.rng; y = .09; [m.box(0, .035, z, 2.0, .07, .07, 'beam') for z in (-.14, .14)]; [m.box(s * 1.0, .58, z, .06, 1.16, .06, 'beam', skip='-y') for s in (1, -1) for z in (-.14, .14)]
    while y < .98:
        x = -.93 + r.uniform(0, .06)
        while x < .92:
            R = r.uniform(.042, .070); a = r.uniform(0, 6.28); l = .42 * r.uniform(.92, 1.05); z = r.normal(0, .012); n = 5 if r.random() < .55 else 7; c = r.uniform(.72, 1.0); q = [(x + R * (1 - .28 * (r.random() if n == 5 else .15 * r.random())) * math.cos(a + k * 2 * PI / n), y + R * math.sin(a + k * 2 * PI / n)) for k in range(n)]; A = [(u, v, z - l / 2) for u, v in q]; Bq = [(u, v, z + l / 2) for u, v in q]; m.ring(A[::-1] if False else [A[k] for k in range(n)], [Bq[k] for k in range(n)], 'beam', None, (c, c * .92, c * .84), 0); m.poly(Bq, 'whitewood', c=(c, c * .93, c * .82)); x += R * 1.92
        y += .108
    m.box(0, 1.06, .0, 2.16, .012, .62, 'galva', c=(.75, .7, .66), rx=.10); [m.box(x, 1.10, .1, .16, .12, .12, 'granite', bev=.03) for x in (-.6, .5)]; m.COLc(0, .55, 0, 2.0, 1.1, .45); L(m, (0, .53, 0, 1.98, 1.0, .42, 'yakisugi', (1, .95, .85)), (0, 1.06, 0, 2.16, .02, .62, 'galva'))
@B('parasol', 'beach')
def parasol(m):
    m.tube([(0, 0, 0), (.02, 1.95, 0)], .018, 8, 'clean', c=(.92, .92, .9)); n = 16; R = [(.0, 2.12), (.35, 2.06), (.75, 1.92), (1.05, 1.72), (1.07, 1.62)]; g = m.gid()
    for i in range(n):
        for (r0, y0), (r1, y1) in zip(R[:-1], R[1:]): f = lambda r, y, k: ((r * (1 - .03 * (k % 2))) * math.sin(k * 2 * PI / n), y - (.02 if k % 2 else 0) * r, (r * (1 - .03 * (k % 2))) * math.cos(k * 2 * PI / n)); c = (.80, .16, .12) if (i // 2) % 2 else (.94, .92, .86); q = [f(r1, y1, i), f(r1, y1, i + 1), f(r0, y0, i + 1), f(r0, y0, i)]; q = q[:3] if r0 == 0 else q; U = [(0, 0), (1, 0), (1, 1), (0, 1)][:len(q)]; m.cellpoly(q, 'fab_white', U, c=c, smooth=g); m.cellpoly(q[::-1], 'fab_white', U[::-1], c=tuple(v * .72 for v in c), smooth=g + 900)
    m.lathe([(.03, 0), (.02, .04), (0, .07)], .02, 2.11, 0, 8, 'clean'); [m.box(-.35, .012, .55, .8, .012, 1.7, 'clean', cells={'*': 'fab_stripe'}, ry=.25) for i in (0,)]; m.COLc(0, 1, 0, .1, 2, .1)
# ================================================================ 漁港
@B('tetrapod', 'harbor')
def tetrapod(m):
    def c(P): y = P[:, 1:2]; t = np.clip((.55 - y) / .75, 0, 1) ** .8; w = np.clip((y - 1.3) / .9, 0, 1); return np.clip(np.array([.94, .93, .90]) * (1 + .1 * w) * (1 - t) + np.array([.42, .46, .34]) * t, 0, 1)
    S_(m, 'tetrapod', c=c); m.COLc(0, .55, 0, 1.6, 1.0, 1.6); m.COLc(0, 1.5, 0, .7, 1.2, .7)
@B('buoy', 'harbor')
def buoy(m): S_(m, 'buoy', 0, -.6, 0, sc=.90); m.COLc(0, .4, 0, .9, 2.0, .9)
FL = [(.88, .44, .06), (.90, .74, .10), (.86, .22, .12), (.92, .90, .84), (.10, .36, .52)]
def flt(m, x, y, z, r, c, rx=0, rz=0, n=12):
    if n < 11:
        with m.at(x, y, z, 0, rx, rz): m.lathe([(r * .28, -r * 1.0), (r * .74, -r * .70), (r, 0), (r * .74, r * .70), (r * .28, r * 1.0)], n=n, band='clean', c=c)
        return
    with m.at(x, y, z, 0, rx, rz): m.lathe([(r * .16, -r * 1.05), (r * .30, -r * 1.02), (r * .62, -r * .80), (r * .90, -r * .42), (r, 0), (r * .90, r * .42), (r * .62, r * .80), (r * .30, r * 1.02), (r * .16, r * 1.05)], n=n, band='clean', c=c); m.lathe([(r * 1.012, -r * .05), (r * 1.03, 0), (r * 1.012, r * .05)], n=n, band='clean', c=tuple(v * .7 for v in c))
def glassball(m, x, y, z, r):
    m.sphere(x, y, z, r, 12, 8, mat='M_paint', c=(.10, .30, .26))
    for a in (0, 1, 2): m.tube([(x + r * 1.03 * math.sin(q) * math.cos(a * PI / 3), y + r * 1.03 * math.cos(q), z + r * 1.03 * math.sin(q) * math.sin(a * PI / 3)) for q in np.arange(14) * PI / 7], .007, 4, 'straw', c=(.62, .54, .4), closed=True)
    m.tube([(x + r * 1.04 * math.cos(q), y, z + r * 1.04 * math.sin(q)) for q in np.arange(14) * PI / 7], .008, 4, 'straw', c=(.62, .54, .4), closed=True)
def rope(m, x, y, z, R, k=4, c=(.78, .72, .58), r=.016):
    P = [(x + (R + .012 * math.sin(i * 1.7) - .10 * R * (i // 14 % 2)) * math.sin(i * 2 * PI / 14), y + r + (i / 14) * r * 1.55, z + (R + .012 * math.cos(i * 2.3)) * math.cos(i * 2 * PI / 14)) for i in range(14 * k)]; m.tube(P, r, 5, 'straw', c=c)
@B('net_pile', 'harbor')
def net_pile(m):
    S_(m, 'net_pile'); r = m.rng
    for i in range(20): q = i * 2.399; k = .30 + .62 * (i / 20) ** .7; x, z = .98 * k * math.cos(q), .80 * k * math.sin(q); y = .60 * (1 - k ** 1.7) + .10; flt(m, x, y, z, .062, FL[i % 2 if i % 5 else 2], r.uniform(0, 3), r.uniform(0, 3), 9)
    P = [(.98 * (.30 + .62 * (i / 60) ** .7) * math.cos(i / 3 * 2.399), .60 * (1 - (.30 + .62 * (i / 60) ** .7) ** 1.7) + .09, .80 * (.30 + .62 * (i / 60) ** .7) * math.sin(i / 3 * 2.399)) for i in range(0, 60, 1)]; m.tube(P[24:], .012, 5, 'straw', c=(.75, .70, .56)); rope(m, .85, 0, .72, .20, 4); m.COLc(0, .25, 0, 1.7, .5, 1.3)
@B('floats', 'harbor')
def floats(m):
    """浮き玉の山(1.9×1.0×.9m)"""
    r = m.rng; P = []
    for ly, n in ((0, 9), (1, 5), (2, 2)):
        for i in range(n): q = i * 2.399 + ly; k = math.sqrt((i + .4) / n) * (.72 - .22 * ly); P.append((k * 1.05 * math.cos(q), .155 + ly * .235, k * .62 * math.sin(q), .155))
    for i, (x, y, z, s) in enumerate(P): (glassball(m, x, y, z, s * .98) if i % 4 == 3 else flt(m, x, y, z, s, FL[(i * 2 + i // 4) % 5], r.uniform(0, 3), r.uniform(0, 3), 11))
    P0 = P; X, Y, W_, H_ = leaf.PCELL['p_net']; u = lambda a, b: ((X + W_ * a) / 1024, 1 - (Y + H_ * b) / 1024); hy = lambda x, z: .015 + .74 * max(0, 1 - (((x - .05) / .95) ** 2 + (z / .66) ** 2)) ** .62 + .025 * math.sin(x * 9 + z * 6)      # 山に掛けた網
    P = [[V(x, hy(x, z), z) for x, z in ((-.25 + 1.35 * i / 7 + .05 * math.sin(k * 2.1), -.25 + 1.12 * k / 6 + .05 * math.sin(i * 1.9)) for i in range(8))] for k in range(7)]
    for k in range(6):
        for i in range(7): m.cur.faces.append(([P[k + 1][i], P[k + 1][i + 1], P[k][i + 1], P[k][i]], [u(0, 1), u(1, 1), u(1, 0), u(0, 0)], 'M_leaf', 1, (.8, .95, .85), [(0, .8, .6)] * 4))
    m.tube(P[-1], .010, 5, 'straw', c=(.7, .64, .5)); rope(m, -.75, 0, .52, .22, 5, (.36, .50, .62)); m.COLc(0, .3, 0, 1.6, .6, 1.0)
    with m.lod1(): [m.sphere(x, y, z, q, 6, 4, mat='M_paint', c=(.10, .30, .26) if i % 4 == 3 else FL[(i * 2 + i // 4) % 5]) for i, (x, y, z, q) in enumerate(P0)]; m.lathe([(.24, 0), (.24, .12), (.16, .12)], -.75, 0, .52, 7, 'straw', c=(.36, .50, .62))
@B('net_hang', 'harbor')
def net_hang(m):
    """竿に干した網(幅4m)"""
    for x in (-1.9, 1.9): m.tube([(x, -.1, 0), (x, 2.15, 0)], .045, 9, 'beam', c=(1, .94, .88)); m.tube([(x * 1.0, 1.5, 0), (x, .0, .75)], .025, 6, 'beam')
    m.tube([(-2.05, 2.10, 0), (0, 2.06, 0), (2.05, 2.10, 0)], .032, 9, 'bamboo'); N, K = 16, 4; r = m.rng; X, Y, W_, H_ = leaf.PCELL['p_net']; u = lambda a, b: ((X + W_ * a) / 1024, 1 - (Y + H_ * b) / 1024)
    for s, D in ((1, 1.75), (-1, 1.55)):
        P = [[V(-1.85 + 3.7 * i / N + .05 * math.sin(k * 2 + i), 2.12 - D * k / K * (1 + .05 * math.sin(i * 1.1)), s * (.035 + .10 * (k / K) * (1 + .9 * math.sin(i * 1.7 + s)))) for i in range(N + 1)] for k in range(K + 1)]
        for k in range(K):
            for i in range(N): nz = .6 * math.cos(i * 1.7 + s); m.cur.faces.append(([P[k + 1][i], P[k + 1][i + 1], P[k][i + 1], P[k][i]], [u(0, 1), u(1, 1), u(1, 0), u(0, 0)], 'M_leaf', 1, (.95, 1, .95) if s > 0 else (.75, .85, .8), [tuple(unit(V(nz, .5, s)))] * 4))
        m.tube(P[-1], .010, 5, 'straw', c=(.7, .64, .5)); [flt(m, *P[-1][i], .055, FL[(i // 2) % 2], 0, PI / 2, 9) for i in range(1, N, 2)]
    m.COLc(-1.9, 1, 0, .12, 2.1, .12); m.COLc(1.9, 1, 0, .12, 2.1, .12)
@B('rope_coil', 'harbor')
def rope_coil(m): rope(m, 0, 0, 0, .30, 7, (.80, .74, .60), .022); m.tube(bez([(.28, .02, .1), (.5, .02, .3), (.45, .02, .55), (.75, .02, .6)], 12), .022, 6, 'straw', c=(.80, .74, .60)); m.COLc(0, .1, 0, .6, .2, .6)
@B('fish_rack', 'harbor')
def fish_rack(m):
    """干物台: 斜めの網棚に開き、上の竿にするめ"""
    C = (.92, .86, .78); [m.box(x, h / 2, z, .05, h, .05, 'beam', c=C, bev=.005, skip='-y') for x in (-1.15, 0, 1.15) for z, h in ((.42, .72), (-.42, 1.5))]; a = math.atan2(.18, .84)
    [m.box(0, y, z, 2.36, .05, .035, 'beam', c=C) for y, z in ((.70, .42), (.88, -.42), (1.47, -.42), (.25, -.42), (.25, .42))]; [m.box(x, .79, 0, .035, .04, .88, 'beam', c=C, rx=a) for x in (-1.15, 0, 1.15)]
    X, Y, W_, H_ = leaf.PCELL['p_net']; u = lambda p, q: ((X + W_ * p) / 1024, 1 - (Y + H_ * q) / 1024)
    for i in range(6): x0, x1 = -1.15 + i * .3833, -1.15 + (i + 1) * .3833; m.cur.faces.append(([V(x0, .715, .43), V(x1, .715, .43), V(x1, .895, -.42), V(x0, .895, -.42)], [u(0, 1), u(1, 1), u(1, 0), u(0, 0)], 'M_leaf', 1, (.9, .9, .85), [(0, 1, .2)] * 4))
    for i in range(6):
        for j in range(2): cd(m, 'p_fish', -.97 + i * .39, .755 + j * .085, .37 - j * .40, .36, .34, 0, -PI / 2 + a, c=(1, .97, .92))
    m.tube([(-1.2, 1.53, -.40), (1.2, 1.53, -.40)], .016, 7, 'bamboo'); [cd(m, 'p_squid', -.98 + i * .33, 1.07, -.395 + .02 * math.sin(i * 2), .34, .47, .08 * math.sin(i * 3), c=(1, .95, .9), up=.3) for i in range(7)]; m.COLc(0, .45, 0, 2.4, .9, .9)
@B('ice_box', 'harbor')
def ice_box(m):
    C = (.20, .42, .62); pb(m, 0, .36, 0, 1.06, .54, .66, C, 'sheet_w', bev=.05); pb(m, 0, .655, 0, 1.12, .11, .72, (.88, .90, .90), 'sheet_w', bev=.03); [m.box(x, .05, 0, .16, .10, .60, 'clean', c=tuple(v * .8 for v in C), bev=.01) for x in (-.36, 0, .36)]; [m.box(x, .36, .335, .05, .44, .02, 'clean', c=C, bev=.008) for x in (-.34, -.11, .11, .34)]; m.cellq((-.30, .30, .3365), (.30, .30, .3365), (.30, .50, .3365), (-.30, .50, .3365), 'fishcase', c=(.95, .95, .95)) if False else None
    for s in (1, -1): m.box(s * .56, .52, 0, .03, .04, .22, 'rubber', bev=.008); m.tube(bez([(s * .56, .52, .10), (s * .62, .44, .06), (s * .62, .44, -.06), (s * .56, .52, -.10)], 7), .010, 6, 'straw'); m.box(s * .30, .60, .365, .05, .10, .02, 'galva', bev=.004)
    S_(m, 'pcrate', -.18, .71, .0, .1, c=(.62, .80, 1), lo=False); m.COLc(0, .37, 0, 1.1, .75, .7)
@B('bollard', 'harbor')
def bollard(m): m.box(0, .02, 0, .50, .06, .40, 'rust', bev=.012); [m.lathe([(.022, 0), (.022, .018), (0, .022)], a * .19, .05, b * .14, 6, 'rust') for a in (1, -1) for b in (1, -1)]; m.lathe([(.145, .05), (.115, .09), (.100, .20), (.105, .27), (.150, .32), (.165, .36), (.160, .41), (.12, .44), (0, .45)], n=18, band='rust', c=(.80, .74, .72)); m.tube([(-.24, .35, 0), (.24, .35, 0)], [.045, .045], 10, 'rust', c=(.8, .74, .72)); rope(m, 0, .10, 0, .125, 3, (.80, .75, .62), .017); m.COLc(0, .22, 0, .4, .45, .36)
@B('lifebuoy', 'harbor')
def lifebuoy(m):
    C = (.92, .92, .88); [m.box(x, .78, -.04, .07, 1.56, .07, 'oldpaint', c=C, skip='-y') for x in (-.34, .34)]; m.box(0, 1.52, -.02, .86, .05, .20, 'oldpaint', c=C, bev=.006); m.box(0, 1.02, -.08, .74, 1.0, .02, 'wplank', c=(.9, .9, .88)); S_(m, 'lifebuoy', 0, .66, .06, 0, sc=.90); m.box(0, .60, 0, .76, .05, .16, 'oldpaint', c=C); rope(m, .24, .63, .02, .10, 3); m.COLc(0, .75, 0, .8, 1.5, .25)
@B('driftwood', 'harbor')
def driftwood(m):
    r = m.rng; C = (.72, .74, .76)
    def log(P, R0, R1, n=11): k = len(P); m.tube(P, [(R0 + (R1 - R0) * i / (k - 1)) * (1 + .10 * math.sin(i * 1.9) + .06 * math.sin(i * 4.1)) for i in range(k)], n, 'whitewood', c=C)
    log(bez([(-1.28, .13, .08), (-.55, .16, -.06), (.2, .13, .04), (.8, .17, -.05), (1.28, .10, .0)], 17), .135, .06); log(bez([(-.35, .18, -.03), (-.15, .33, -.20), (.05, .42, -.34)], 7), .05, .012, 7); log(bez([(.45, .17, .02), (.62, .28, .18), (.70, .25, .33)], 7), .042, .010, 7); log(bez([(-1.22, .14, .05), (-1.34, .30, .14), (-1.28, .40, .20)], 6), .055, .010, 7); log(bez([(-1.25, .12, .05), (-1.38, .10, -.14), (-1.30, .05, -.26)], 6), .055, .012, 7)
    m.COLc(0, .13, 0, 2.4, .26, .25)
@B('seaweed_rack', 'harbor')
def seaweed_rack(m):
    C = (.95, .90, .84)
    for x in (-1.9, 0, 1.9): m.tube([(x, -.05, -.42), (x, 1.52, .02)], .026, 7, 'bamboo', c=C); m.tube([(x, -.05, .42), (x, 1.52, -.02)], .026, 7, 'bamboo', c=C); m.tube([(x, .55, -.27), (x, .55, .27)], .018, 6, 'bamboo', c=C); m.tube([(x + .03 * math.cos(q), 1.46, .03 * math.sin(q)) for q in np.arange(8) * PI / 4], .010, 4, 'straw', closed=True)
    for y, z in ((1.49, 0), (.60, -.26), (.60, .26)): m.tube([(-2.0, y, z), (2.0, y, z)], .022, 8, 'bamboo', c=C)
    for i in range(7):
        x = -1.62 + i * .54; cd(m, 'p_wakame', x, .42 - .03 * (i % 2), .035, .58, 1.08, .10 * math.sin(i), up=.2); cd(m, 'p_wakame', x + .1, .50, -.035, .58, 1.0, PI + .1 * math.cos(i), c=(.8, .8, .8), up=.2)
@B('weir_block', 'river')
def weir_block(m): m.box(0, .40, 0, 2.0, 1.0, 1.2, 'concrete', c=(.86, .86, .82), bev=.05); [m.box(x, .92, 0, .10, .06, .9, 'concrete', c=(.7, .72, .64), bev=.015) for x in (-.6, 0, .6)]; [m.tube(bez([(x, .88, -.2), (x, 1.0, 0), (x, .88, .2)], 7), .014, 6, 'rust') for x in (-.3, .3)]; m.COLc(0, .45, 0, 2.0, .9, 1.2)
@B('pier', 'harbor')
def pier(m):
    """桟橋4m(X方向)。原点=水面、床の上面 y=+1.0"""
    r = m.rng
    for i in range(18): v = r.uniform(.72, 1.0); m.box(-1.89 + i * .2225, .97 + r.normal(0, .003), r.normal(0, .02), .205, .055, 2.2, 'whitewood', c=(v * .80, v * .77, v * .74), bev=.007, rz=r.normal(0, .006)); [m.lathe([(.009, 0), (0, .004)], -1.89 + i * .2225 + d, .9985, z, 5, 'rust') for z in (-.85, .85) for d in (-.05, .05)]
    [m.box(0, .83, z, 4, .22, .14, 'beam', bev=.01) for z in (-.85, .85)]
    for x in (-1.4, 1.4):
        m.box(x, .66, 0, .18, .16, 2.3, 'beam', bev=.01)
        for z in (-.9, .9): m.tube([(x, -3.5, z), (x, -.25, z), (x, .10, z), (x, 1.32, z)], [.125, .125, .118, .110], 12, 'beam', c=(.95, .88, .80)); m.lathe([(.128, -.9), (.134, -.4), (.131, .0), (.121, .22)], x, 0, z, 12, 'granite', c=(.50, .56, .40)); m.lathe([(.12, 0), (.11, .03), (0, .035)], x, 1.31, z, 12, 'galva'); m.lathe([(.126, 0), (.126, .05)], x, .86, z, 12, 'rust')
        m.tube([(x, .55, -.85), (x, -.45, .85)], .035, 6, 'beam'); rope(m, x, 1.05, .9, .128, 3)
    [S_(m, 'tyre', x, .28, 1.02, 0, sc=.95, c=(.85, .85, .85), lo=False) for x in (-.7, .7)]; m.COLc(0, .9, 0, 4, .2, 2.2)
    with m.lod1(): m.box(0, .97, 0, 4, .055, 2.2, 'whitewood', c=(.7, .67, .64)); [m.box(0, .83, z, 4, .22, .14, 'beam') for z in (-.85, .85)]; [m.tube([(x, -3.5, z), (x, 1.32, z)], .12, 5, 'beam', caps=False) for x in (-1.4, 1.4) for z in (-.9, .9)]
import boats; BUILDERS.update(boats.BUILDERS)     # 漁船と和船は A2(boats.py)
