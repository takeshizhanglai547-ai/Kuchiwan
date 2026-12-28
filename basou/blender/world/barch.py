"""建物専用の部品(第2期)。arch.py と同じ呼び方で、写真ベースの帯・実形状の瓦・奥行きのある窓に置き換える。"""
import kit
kit.use_arch()
from arch import *
import arch_tex
from arch_tex import kprof
_h = lambda *a: (math.sin(sum(v * k for v, k in zip(a, (127.1, 311.7, 74.7, 191.3)))) * 43758.5453) % 1
def vn(x, y, z):
    """滑らかな値ノイズ 0..1"""
    i, j, k = math.floor(x), math.floor(y), math.floor(z); u, v, w = x - i, y - j, z - k; u, v, w = (q * q * (3 - 2 * q) for q in (u, v, w)); r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): r += _h(i + a, j + b, k + c) * (u if a else 1 - u) * (v if b else 1 - v) * (w if c else 1 - w)
    return r
def lerp(a, b, t): return a + (b - a) * t
def dirt(m, c, y0, y1, k=1.0, base='mud'):
    """外壁の経年を頂点色で: 足元の泥はね、軒下の煤、雨筋、日焼け、北側の苔"""
    cb = c if callable(c) else None; c = V(1, 1, 1) if cb else V(c if c is not None else m.tint); k *= 1 - m.__dict__.get('clean', 0)
    def f(p, c=c):
        c = V(cb(p)) if cb else c
        y = p[1]; n = vn(p[0] * .8 + 9, y * .5, p[2] * .8 + 5); n2 = vn(p[0] * 2.3, y * 1.1 + 7, p[2] * 2.3); a = max(0, 1 - (y - y0) / (.35 + .5 * n)) * (.35 + .5 * n2) * k; b = max(0, 1 - (y1 - y) / .55) * .22 * k; q = c * (1 - b) * (.9 + .17 * n * k + .03)
        q = q * (1 - a * .75) + q * V(.62, .52, .40) * a * .75; g = max(0, n - .55) * 1.1 * k * max(0, 1 - (y - y0) / 1.7) * (1.0 if p[2] < 0 else .35); return tuple(q * (1 - g) + q * V(.74, .80, .58) * g)
    return f
LITE = bool(__import__('os').environ.get('BASOU_LITE'))
def grid(m, x0, x1, a, b, z, band, c, rev=False, off=(0, 0), ys=(), dx=1.1, lod=False):
    if x1 - x0 < 1e-3 or b - a < 1e-3: return
    if LITE: dx, ys = 9, [y for y in ys if y < a + .7][:1]
    X = np.linspace(x0, x1, 1 if False else max(1, int(round((x1 - x0) / dx))) + 1); Y = [a] + [y for y in sorted(ys) if a + .05 < y < b - .05] + [b]
    for xa, xb in zip(X[:-1], X[1:]):
        for ya, yb in zip(Y[:-1], Y[1:]):
            q = [(xa, ya, z), (xb, ya, z), (xb, yb, z), (xa, yb, z)]; m.poly(q if not rev else [q[1], q[0], q[3], q[2]], band, u=(1, 0, 0) if not rev else (-1, 0, 0), c=c, off=off)
def wall(m, p0, p1, y0, y1, ext='plaster', inn=None, th=.12, opens=(), koshi=None, tint=None, itint=None, col=True, kcolor=None, lod=True, backs=True, cornercap=False, cap=True):
    """p0→p1: 外から見て左→右。opens=[dict(x0,x1,y0,y1,kind,...)]。koshi=(高さ,帯)"""
    for a in opens:      # 上下に重なる開口は壁を段に分けて張る
        for b in opens:
            if a is not b and a['x0'] < b['x1'] and b['x0'] < a['x1'] and a['y1'] <= b['y0']:
                ys = (a['y1'] + b['y0']) / 2; k_ = dict(ext=ext, inn=inn, th=th, tint=tint, itint=itint, col=col, lod=lod, backs=backs, cornercap=cornercap, cap=cap); lo = [o for o in opens if o['y0'] < ys]; hi = [o for o in opens if o['y0'] >= ys]
                wall(m, p0, p1, y0, ys, opens=lo, koshi=koshi, kcolor=kcolor, **k_); m._dy = m.__dict__.get('_dy', None) or y0; wall(m, p0, p1, ys, y1, opens=hi, **k_); m._dy = None; return
    ptint, pk = tint, kcolor; tint = dirt(m, tint, m.__dict__.get('_dy', None) or y0, y1); kcolor = dirt(m, kcolor, y0, y0 + 9) if koshi else kcolor; p0, p1 = V(p0), V(p1); d = p1 - p0; L = float(np.hypot(*d)); ry = math.atan2(-d[1], d[0]); ops = sorted(opens, key=lambda o: o['x0']); col = col and not m.solidbody
    of = (float(m.rng.uniform(0, 8)), float(m.rng.integers(0, 4)) * TL[ext]['m'] / 4 if ext in ('plaster', 'mortar', 'juraku', 'concrete') else -y0); ys = (y0 + .16, y0 + .5, y0 + 1.1, y1 - .55, y1 - .2)
    ik = dirt(m, itint, y0, y1, .45) if inn else None
    def rect(x0, x1, a, b, z, band, c, rev=False): grid(m, x0, x1, a, b, z, band, c, rev, (of[0], of[1] if band == ext else -y0), ys if not rev else (y0 + .5, y1 - .4), 1.1 if not rev else 1.3)
    with m.at(p0[0], 0, p0[1], ry):
        rs = []; x = 0
        for o in ops: rs += [(x, o['x0'], y0, y1), (o['x0'], o['x1'], y0, o['y0']), (o['x0'], o['x1'], o['y1'], y1)]; x = o['x1']
        rs.append((x, L, y0, y1))
        for x0, x1, a, b in rs:
            if x1 - x0 < 1e-3 or b - a < 1e-3: continue
            if koshi and a < koshi[0] - 1e-3: k = min(b, koshi[0]); rect(x0 - (.018 if x0 == 0 else 0), x1 + (.018 if x1 == L else 0), a, k, .018, koshi[1], kcolor); rect(x0, x1, k, b, 0, ext, tint)
            else: rect(x0, x1, a, b, 0, ext, tint)
            if inn: rect(x0, x1, a, b, -th, inn, ik, True)
            if col: m.COL(x0, x1, a, b, -th, 0)
        if koshi and cap:     # 腰壁の見切り(水切り)
            x = 0
            for o in [*ops, None]:
                e = o['x0'] - .05 if o and o['y0'] < koshi[0] else (None if o else L)
                if e is None: continue
                if e - x > .1: m.bx(x, e + (.05 if not o else 0), koshi[0] - .02, koshi[0] + .035, 0, .05, 'beam' if koshi[1] not in ('tile', 'tin', 'cblock', 'metal') else 'galva', c=(.72, .68, .64), skip='-z')
                x = o['x1'] + .05 if o else L
        for o in ops:
            dp = th if inn else o.get('dp', .1); a, b, c, e = o['x0'], o['x1'], o['y0'], o['y1']; f = 'beam' if o.get('fr', 1) else ext; fc = (.8, .75, .7) if f == 'beam' else ptint
            m.poly([(a, c, 0), (a, c, -dp), (a, e, -dp), (a, e, 0)][::-1], f, u=(0, 1, 0), c=fc); m.poly([(b, c, 0), (b, c, -dp), (b, e, -dp), (b, e, 0)], f, u=(0, 1, 0), c=fc); m.poly([(a, e, 0), (b, e, 0), (b, e, -dp), (a, e, -dp)][::-1], f, u=(1, 0, 0), c=fc)
            if c > y0 + .02: m.poly([(a, c, 0), (b, c, 0), (b, c, -dp), (a, c, -dp)], f, u=(1, 0, 0), c=fc)
            with m.at(a, c, 0): opening(m, b - a, e - c, sy=c - y0, solid_=not inn, **{k: v for k, v in o.items() if k not in ('x0', 'x1', 'y0', 'y1', 'dp', 'fr', 'solid')})
            if col and o.get('solid', not inn or c > y0 + .3): m.COL(a, b, c, e, -th, -th * .3)
        if lod and m.lod is not None:
            with m.lod1():
                if koshi: grid(m, 0, L, y0, koshi[0], .018, koshi[1], kcolor, off=(of[0], -y0), ys=(y0 + .5,), dx=4.5); grid(m, 0, L, koshi[0], y1, 0, ext, tint, off=of, ys=(y1 - .5,), dx=4.5)
                else: grid(m, 0, L, y0, y1, 0, ext, tint, off=of, ys=(y0 + .5, y1 - .5), dx=4.5)
                for o in ops:
                    q = [(o['x0'], o['y0'], .03), (o['x1'], o['y0'], .03), (o['x1'], o['y1'], .03), (o['x0'], o['y1'], .03)]; kd = o.get('kind', 'alu')
                    if kd == 'none': m.plain(q, 'M_plastic', (.06, .055, .05)); continue
                    if kd in ('steel', 'shutter'): m.cellq(*q, 'door_steel' if kd == 'steel' else 'shutter', c=o.get('c') or (.8, .8, .8)); continue
                    if kd == 'shoji': m.cellq(*q, 'shoji', c=(.8, .8, .8)); continue
                    n = o.get('n', 2); w = o['x1'] - o['x0']; fr = _frc(kd, o.get('c'), o.get('band')); 
                    with m.lamp(o.get('lit') or ('warm' if o.get('back', 1) is None else None)): m.cellq(*q, 'win_far', mat='M_window', c=(.8, .8, .8), out=True)
                    bd = 'galva' if kd == 'alu' else 'beam'
                    for i in range(n + 1): x = o['x0'] + w * i / n; m.poly([(x - .035, o['y0'], .04), (x + .035, o['y0'], .04), (x + .035, o['y1'], .04), (x - .035, o['y1'], .04)], bd, u=(0, 1, 0), c=fr)
                    for y in (o['y0'], o['y1']): m.poly([(o['x0'] - .04, y - .035, .045), (o['x1'] + .04, y - .035, .045), (o['x1'] + .04, y + .035, .045), (o['x0'] - .04, y + .035, .045)], bd, c=fr)
def _frc(kind, c, band=None): return c or (BROWN_AL if kind == 'alu' else (.95, .9, .85))
def bar(m, x0, x1, y0, y1, z0, z1, band, c, skip='-z', bev=0):
    if LITE and skip.startswith('-z') and z1 - z0 < .08 and min(x1 - x0, y1 - y0) < .2: skip = '-z+x-x+y-y'      # 桟は正面だけ
    m.bx(x0, x1, y0, y1, z0, z1, band, c=c, skip=skip, bev=bev)
CUR = dict(win_curtain='cloth_beige', win_curtain2='cloth_green', win_lace='cloth_lace')
def curtain(m, x0, x1, y0, y1, z, cell, c=(.95, .95, .95), amp=.014, pitch=.12, seed=0, back=False):
    """ひだのある布。上は揃い、下ほど乱れる。波は浅く(斜めから見ても裏返る面を作らない)、後ろに平らな布を1枚置いて隙間を塞ぐ"""
    n = max(3, int((x1 - x0) / pitch * (.8 if LITE else 2))); r = np.random.default_rng(int(abs(x0 * 97 + y0 * 31 + z * 53) * 10) + seed); T = []; B = []; g = m.gid(); jx = r.uniform(-.25, .25, n + 1) * (x1 - x0) / n; jx[0] = jx[-1] = 0; jz = r.uniform(.6, 1.2, n + 1)
    for i in range(n + 1): x = x0 + (x1 - x0) * i / n; s = (amp if i % 2 else -amp); T.append((x, y1, z + s * .6)); B.append((x + jx[i], y0 + r.uniform(0, .015), z + s * jz[i]))
    tw = (x1 - x0) / .9; v1 = min(1, (y1 - y0) / 1.5)
    for i in range(n):
        u0, u1 = (i / n * tw) % 1, ((i + 1) / n * tw) % 1; u1 = u1 if u1 > u0 else 1; sh = [tuple(v * (.72 if j % 2 == 0 else 1.08) for v in c) for j in (i, i + 1)]; m.cellq(B[i], B[i + 1], T[i + 1], T[i], cell, mat='M_window', c=[sh[0], sh[1], sh[1], sh[0]], sub=(u0, 1 - v1, u1, 1), smooth=g, out=True)
        if back: m.cellq(B[i + 1], B[i], T[i], T[i + 1], cell, mat='M_window', c=[sh[1], sh[0], sh[0], sh[1]], sub=(u0, 1 - v1, u1, 1), smooth=g + 5000)
    zz = z - amp * 1.2 - .003; m.cellq((x0, y0 + .01, zz), (x1, y0 + .01, zz), (x1, y1, zz), (x0, y1, zz), cell, mat='M_window', c=tuple(v * .72 for v in c), sub=(0, 1 - v1, min(1, tw), 1), out=True)
_rn = [0]
def room(m, w, h, sy, D_=1.25, k=None, dx=.002, z0=-.1, office=False):
    """窓の奥の小部屋(5面)。奥の壁に室内の絵"""
    _rn[0] += 1; q_ = int(m.rng.integers(0, 4)); clin = k == 4 or office == 'clinic'; office = bool(office) or k in (2, 4); k = 4 if clin else 2 if office else k if k is not None else (0, 1, 3, 0)[q_]; KS = (4, 4) if clin else (2, 2) if office else (0, 1, 3); y0 = -min(sy, 1.3); y1 = max(h + .12, y0 + 2.35); a, b = -dx, w + dx; z1 = z0 - D_; W_m = 3.1; n = max(1, int(math.ceil((b - a) / W_m))); s = (b - a) / n; u0 = m.rng.uniform(0, 1 - min(1, s / W_m)) if s < W_m else 0
    if clin and h > 1.7: u0 = min(u0, .21) if s >= W_m else min(.21, 1 - s / W_m)      # 受付・薬棚・身長計・貼り紙が入る位置
    P = lambda x0, x1, ya, yb: [(x0, ya, z1), (x1, ya, z1), (x1, yb, z1), (x0, yb, z1)]
    for i in range(n): m.cellq(*P(a + s * i, a + s * (i + 1), y0, y1), f'room{KS[(KS.index(k) + i) % len(KS)]}', mat='M_window', sub=(u0, 0, min(1, u0 + s / W_m), 1), out=True)
    m.cellq((a, y0, z0), (b, y0, z0), (b, y0, z1), (a, y0, z1), 'rm_wall' if office else 'rm_floor', mat='M_window', c=(.62, .66, .66) if office else None, out=True); m.cellq((a, y1, z1), (b, y1, z1), (b, y1, z0), (a, y1, z0), 'rm_wall' if office else 'rm_board', mat='M_window', c=(1.4, 1.5, 1.6) if office else None, out=True); m.cellq((a, y0, z0), (a, y0, z1), (a, y1, z1), (a, y1, z0), 'rm_wall', mat='M_window', c=(1.3, 1.36, 1.5) if office else None, out=True); m.cellq((b, y0, z1), (b, y0, z0), (b, y1, z0), (b, y1, z1), 'rm_wall', mat='M_window', c=(1.3, 1.36, 1.5) if office else None, out=True)
    if clin and h > 1.7:     # 手前の長椅子(緑のビニール張り)とスリッパ
        f = y0; bx = lambda x, y, z, w_, h_, d_, cc: [m.box(x, y, z, w_, h_, d_, mat='M_window', cells={k_: 'white' for k_ in ks}, c=tuple(v * q for v in cc), skip=sk) for ks, q, sk in ((('+z',), 1, '-x+x-y+y-z'), (('+y',), 1.35, '-x+x-y-z+z'), (('+x', '-x'), .68, '-y+y-z+z'))]
        L_ = min(1.25, w * .6); x = w - L_ / 2 - .04; bx(x, f + .40, z0 - .78, L_, .10, .40, (.10, .32, .26)); bx(x, f + .68, z0 - .95, L_, .34, .07, (.12, .36, .30)); [bx(x + a, f + .17, z0 - .70, .035, .35, .035, (.42, .44, .44)) for a in (-L_ * .43, L_ * .43)]; [bx(.24 + i * .15, f + .03, z0 - .42, .09, .05, .22, (.34, .17, .10)) for i in range(4)]; bx(.30, f + .24, z0 - .88, .30, .48, .24, (.62, .50, .36)); [bx(.22 + i * .08, f + .50, z0 - .88, .05, .02, .18, ((.66, .24, .18), (.20, .36, .52), (.74, .66, .40))[i]) for i in range(3)]
    elif office and not clin:     # 受付の台と、その上の物・椅子の背・観葉植物
        f = y0; W4 = lambda c: {'+z': c, '+y': c, '+x': c, '-x': c}; bx = lambda x, y, z, w_, h_, d_, cc: m.box(x, y, z, w_, h_, d_, mat='M_window', cells={'+z': 'white'}, c=cc, skip='-x+x-y+y-z') or m.box(x, y, z, w_, h_, d_, mat='M_window', cells={'+y': 'white'}, c=tuple(v * 1.25 for v in cc), skip='-x+x-y-z+z') or m.box(x, y, z, w_, h_, d_, mat='M_window', cells={'+x': 'white', '-x': 'white'}, c=tuple(v * .68 for v in cc), skip='-y+y-z+z')
        cw = min(1.5, w * .62); cx = w * .30 if w > 1.6 else w * .5; bx(cx, f + .44, z0 - .82, cw, .88, .36, (.40, .33, .24)); bx(cx, f + .895, z0 - .82, cw + .06, .03, .42, (.56, .50, .40)); bx(cx - cw * .28, f + 1.02, z0 - .84, .26, .20, .05, (.10, .11, .12)); bx(cx + cw * .10, f + .95, z0 - .80, .20, .07, .17, (.12, .20, .16)); bx(cx + cw * .34, f + .97, z0 - .80, .10, .12, .10, (.55, .16, .12)); bx(w - .26, f + .16, z0 - .7, .26, .30, .26, (.42, .22, .15)); [bx(w - .26 + dx_, f + .42 + dy_, z0 - .7 + dz_, .17, .20, .10, (.08, .20, .07)) for dx_, dy_, dz_ in ((-.07, .0, .02), (.06, .12, -.02), (-.02, .26, .03))]
    a -= .06; b += .06; y1 += .03
    for q in ((a, 0, y0, y1), (w, b, y0, y1), (0, w, y0, 0), (0, w, h, y1)):      # 壁のすぐ裏の暗い枠: 壁や窓枠の継ぎ目から部屋の明かりが漏れないように
        if q[1] - q[0] > .01 and q[3] - q[2] > .01: m.plain([(q[0], q[2], -.03), (q[1], q[2], -.03), (q[1], q[3], -.03), (q[0], q[3], -.03)], 'M_plastic', (.03, .028, .025))
def pane(m, x0, x1, y0, y1, z, seed=0):
    """1枚ごとに僅かに傾いたガラス(反射がずれる)"""
    r = np.random.default_rng(int(abs(x0 * 1000 + y0 * 100 + z * 10)) + seed); t = r.uniform(-.014, .014, 2); n = m.M[-1][:3, :3] @ unit((t[0], t[1], 1)); q = [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)]; m.face(q, [(0, 0)] * 4, 'M_glass', 0, (1, 1, 1), normals=[n] * 4)
def opening(m, w, h, kind='alu', n=2, back='win_curtain', c=None, brk=True, z=-.045, grid=(0, 0), lintel=True, glass=True, band=None, sill=True, sy=.9, solid_=True, rm=None, lattice=False, amado=False, lit=None):
    """建具一式。ローカル: 左下原点、z=0が外壁面。lit=夜の点き方(kit の lamp)"""
    if lit:
        with m.lamp(lit): return opening(m, w, h, kind, n, back, c, brk, z, grid, lintel, glass, band, sill, sy, solid_, rm, lattice, amado)
    if kind == 'none': return
    if kind == 'shutter':
        m.cellq((0, 0, z), (w, 0, z), (w, h, z), (0, h, z), 'shutter', c=c); m.bx(-.05, w + .05, h - .03, h + .3, -.02, .16, 'metal', c=(.8, .8, .78), bev=.02); [m.bx(x - .05, x + .05, 0, h, -.05, .03, 'galva', c=(.8, .8, .8), skip='-z') for x in (0, w)]; m.box(w / 2, .06, z + .02, w - .1, .1, .03, 'galva'); m.box(w / 2, .5, z + .015, .16, .05, .03, 'galva', c=(.5, .5, .5)); return
    if kind == 'steel':
        m.cellq((0, 0, z), (w, 0, z), (w, h, z), (0, h, z), 'door_steel', c=c); [m.bx(x - .03, x + .03, 0, h, -.05, .02, 'galva', c=(.85, .85, .83), skip='-z') for x in (0, w)]; m.bx(-.03, w + .03, h - .03, h + .03, -.05, .02, 'galva', c=(.85, .85, .83), skip='-z'); m.tube([(w * .86, h * .46, z), (w * .86, h * .46, z + .05), (w * .74, h * .46, z + .05)], .012, 6, 'galva'); return
    if kind == 'panel': m.cellq((0, 0, z), (w, 0, z), (w, h, z), (0, h, z), back, mat='M_window', c=c); return
    if kind == 'shoji':
        for i in range(n): a, b = w * i / n, w * (i + 1) / n; zz = z - .03 * (i % 2); m.cellq((a, 0, zz), (b, 0, zz), (b, h, zz), (a, h, zz), 'shoji')
        return
    band = band or ('galva' if kind == 'alu' else 'beam'); c = _frc(kind, c); t = (.032 if kind == 'alu' else .045) * (1.3 if LITE else 1); bv = .004 if kind == 'alu' else .006
    if lintel: bar(m, -.05, w + .05, h - .012, h + .05, -.03, .045, band, c, bev=bv); m.poly([(-.07, h + .05, .0), (-.07, h + .05, .0), (w + .07, h + .05, .0)], band) if False else None
    if kind == 'alu' and lintel: m.bx(-.06, w + .06, h + .05, h + .062, -.0, .075, band, c=tuple(v * .8 for v in c), skip='-z')
    if sill: bar(m, -.05, w + .05, -.045, .012, -.03, .075, band, c, bev=bv)
    bar(m, -.045, .014, 0, h, -.04, .03, band, c, bev=bv); bar(m, w - .014, w + .045, 0, h, -.04, .03, band, c, bev=bv)
    G = []
    for i in range(n):
        a = w * i / n - (.02 if i else 0); b = w * (i + 1) / n + (.02 if i < n - 1 else 0); zz = z - .03 * (i % 2)
        for x in (a, b - t): bar(m, x, x + t, -.001, h + .001, zz - .018, zz + .012, band, c)
        kb = t * (3.2 if kind == 'door' else 1.5); kp = 0
        if kind == 'door' and h > 1.9: kp = .42; m.bx(a + t, b - t, kb, kp, zz - .008, zz + .002, 'whitewood' if band != 'galva' else 'galva', c=tuple(v * .8 for v in c), skip='-z'); bar(m, a + t, b - t, kp, kp + t, zz - .016, zz + .01, band, c, '-z-x+x')
        for y0, y1 in ((-.001, kb), (h - t - .01, h + .001)): bar(m, a + t, b - t, y0, y1, zz - .016, zz + .01, band, c, '-z-x+x')
        yb = kp + t if kp else kb; tw = (.008 if kind == 'alu' else .010) * (2 if LITE else 1)
        for g in range(1, grid[0] + 1): x = a + t + (b - a - 2 * t) * g / (grid[0] + 1); bar(m, x - tw, x + tw, yb, h - t, zz - .014, zz + .008, band, c, '-z+y-y')
        for g in range(1, grid[1] + 1): y = yb + (h - t - yb) * g / (grid[1] + 1); bar(m, a + t, b - t, y - tw, y + tw, zz - .014, zz + .006, band, c, '-z+x-x')
        if kind == 'alu' and n > 1: m.bx((b - t) if i % 2 == 0 else a + .004, (b - .006) if i % 2 == 0 else a + t - .004, h * .42, h * .42 + .13, zz + .012, zz + .018, 'rubber', c=(.6, .6, .6), skip='-z')
        G.append((a + t * .6, b - t * .6, yb * .9, h - t, zz - .004))
    if glass:
        if brk:
            k = sum(1 for p in m.parts if p.name.startswith('BRK_glass'))
            with m.part(f'BRK_glass_{k}', (w / 2, h / 2, z), dict(brk='glass'), ao=False): [pane(m, *q) for q in G]
        else: [pane(m, *q) for q in G]
    if lattice:     # 面格子
        [m.bx(x - .009, x + .009, -.02, h + .02, .07, .088, 'galva', c=c) for x in np.linspace(.06, w - .06, max(3, int(w / .11)))]; [m.bx(-.02, w + .02, y - .012, y + .012, .06, .072, 'galva', c=c) for y in (.12, h - .12)]
    if back in ('office', 'clinic') and solid_:
        room(m, w, h, sy, office=back)
        if h < 1.7:     # 巻き上げ途中のブラインド
            yb = h * .74; k = 5 if LITE else 9; [m.cellq((.0, yb + (h - yb) * i / k, -.135), (w, yb + (h - yb) * i / k, -.135), (w, yb + (h - yb) * (i + .82) / k, -.125), (.0, yb + (h - yb) * (i + .82) / k, -.125), 'white', mat='M_window', c=[(.40, .42, .40)] * 2 + [(.66, .67, .64)] * 2, out=True) for i in range(k)]
        return
    if back and solid_:
        if back == 'win_shoji':
            q = max(2, 2 * int(round(w / 1.8))) if w > 1.2 else 2; op = int(m.rng.integers(0, q + 2)); 
            if op < q: room(m, w, h, sy)
            for i in range(q):
                if i == op: continue
                a, b = w * i / q, w * (i + 1) / q; zz = -.14 - .035 * (i % 2); hh = min(h + .05, 1.85); m.cellq((a, -.02, zz), (b, -.02, zz), (b, h + .03, zz), (a, h + .03, zz), 'shoji' if h > 1.4 else 'win_shoji', mat='M_window', c=(.95, .94, .92), sub=(0, 0, 1, 1) if h > 1.4 else (0, 0, .5, 1))
            return
        room(m, w, h, sy, k=rm); cl = CUR.get(back); y0 = -.03 if h > 1.7 else -.06
        if cl == 'cloth_lace': curtain(m, .0, w, y0, h - .01, -.16, cl, (.9, .9, .88))
        elif cl:
            cl = ('cloth_beige', 'cloth_green', 'cloth_blue', 'cloth_flower')[int(m.rng.integers(0, 4))] if m.rng.random() < .5 else cl; f = m.rng.uniform(.18, .46); g = m.rng.uniform(.18, .46); curtain(m, .0, w * f, y0, h - .01, -.15, cl, pitch=.1); curtain(m, w * (1 - g), w, y0, h - .01, -.15, cl, pitch=.1)
            if m.rng.random() < .55: curtain(m, w * f * .8, w * (1 - g * .8), y0, h - .01, -.19, 'cloth_lace', (.86, .86, .84))
# ---------------------------------------------------------------- 屋根
KF = (0, .42, .83); KH = (-.002, -.013, .031); TWK = PER / 30
KF2 = (0, .22, .46, .66, .81, .92); KH2 = (.002, -.012, -.0135, .003, .031, .021)      # 軒先1段目用の細かい断面
def _kn(F, H, sl=1.0):
    """断面の各点の傾き(周期 TWK)"""
    fx = [F[-1] - 1, *F, 1.0]; hx = [H[-1], *H, H[0]]; return [(hx[i + 2] - hx[i]) / ((fx[i + 2] - fx[i]) * TWK) * sl for i in range(len(F))]
def _kh(fx): return float(np.interp(fx, (*KF2, 1.0), (*KH2, KH2[0])))
def roofc(m, c, p, k=1.0):
    n = vn(p[0] * .45 + 3, p[1] * .6, p[2] * .45); n2 = vn(p[0] * 1.6, p[1] * 1.3 + 5, p[2] * 1.6); q = V(c) * (.86 + .26 * n); g = max(0, n2 * .6 + n * .5 - .62) * 1.3 * k; g = min(.4, g); return tuple(q * (1 - g) + q * V(.92, .96, .72) * g)
def _tinblocks(m, P, x0, x1, pt_, s0, a0, a1, c, tc, hv, zf, b, r, K=15):
    """波板の端に掛からない所は15山ずつの写しで張る"""
    k, ke, cov = math.ceil((s0 + x0) / pt_ - 1e-6), math.floor((s0 + x1) / pt_ + 1e-6), set(); Ln = a1 - a0; lum = lambda v: .3 * v[0] + .59 * v[1] + .11 * v[2]; ex = P(0, 0); U_, A_, N_ = P(1, 0) - ex, P(0, 1) - ex, P(0, 0, 1) - ex
    while k + K <= ke:
        cc = roofc(m, tc, m.X(P((k + K / 2) * pt_ - s0, (a0 + a1) / 2)), .5); lv = min(3, max(-3, round((lum(cc) / lum(tc) - 1) / .08))); sh = int(_h(k, r, 3) * 7) * 15
        def draw(q):
            g = q.gid(); vv = lambda t: 1 - (b['y'] + b['h'] * (1 - t * .995)) / b['W']
            for i in range(K):
                for j in range(4): xa, xb = (i + j / 4) * pt_, (i + (j + 1) / 4) * pt_; h0, h1 = hv[j], hv[(j + 1) % 4]; ua, ub = (i + sh + j / 4) / 105, (i + sh + (j + 1) / 4) / 105; q.face([(xa, 0, h0 + .012), (xb, 0, h1 + .012), (xb, Ln, h1), (xa, Ln, h0)], [(ua, vv(0)), (ub, vv(0)), (ub, vv(1)), (ua, vv(1))], 'M_arch!', g, cc)
        M_ = np.eye(4); M_[:3, 0], M_[:3, 1], M_[:3, 2], M_[:3, 3] = U_, A_, N_, P(k * pt_ - s0, a0); m.stamp(('tin', round(Ln, 2), *(round(float(v), 2) for v in c), lv, sh // 30, r % 2), draw, mat=M_, ao=False); cov.update(range(k, k + K)); k += K
    return cov
def _ktile(m, c, K, R, rh, sh):
    """瓦 K列xR段の組(ローカル: x=横, y=流れ, z=法線)"""
    b = TL['kawara_g']; W_ = b['W']; Vv = lambda t: 1 - (b['y'] + b['h'] * (1 - t)) / W_; nm = [unit(V(-v, 0, 1)) for v in _kn(KF, KH)]; nf = [unit(n * .35 - V(0, 1, 0)) for n in nm]; out = []; n_ = len(KF)
    for i in range(R):
        a0, a1 = rh * i, rh * (i + 1); v0, v1 = Vv(i % 4 / 4 + .006), Vv((i % 4 + 1) / 4 - .006); sr = sh + i * 7; A, B, F, CA, CB = [], [], [], [], []
        for q in range(K * n_ + 1):
            k, t = divmod(q, n_); x = (k + KF[t]) * TWK; h = KH[t]; j = (_h(k + sh, i, 3) - .5) * .007; tj = .93 + .14 * _h(k + sh, i, 8); A.append(V(x, a0 - .012, h + .030 + j)); B.append(V(x, a1 + .004, h + .002)); F.append(V(x, a0 - .008, h + j - .004)); CA.append(tuple(min(1.6, v * 1.06 * tj) for v in c)); CB.append(tuple(v * .52 * tj for v in c))
        for q in range(K * n_):
            k, t = divmod(q, n_); t1 = (t + 1) % n_; f0, f1 = KF[t], KF[t + 1] if t + 1 < n_ else 1.0; uu = lambda f: ((k + sr) % 30 + f) / 30; d0, d1 = (tuple(v * .10 for v in CA[w]) for w in (q, q + 1))
            out.append(([A[q], A[q + 1], B[q + 1], B[q]], [(uu(f0), v0), (uu(f1), v0), (uu(f1), v1), (uu(f0), v1)], 'M_arch2!', 1, [CA[q], CA[q + 1], CB[q + 1], CB[q]], [nm[t], nm[t1], nm[t1], nm[t]]))
            out.append(([F[q], F[q + 1], A[q + 1], A[q]], [(uu(f0), v0), (uu(f1), v0), (uu(f1), v0), (uu(f0), v0)], 'M_arch2!', 1, [d0, d1, CA[q + 1], CA[q]], [nf[t], nf[t1], nm[t1], nm[t]]))
    return out
def _kblocks(m, P, xl, xr, L, s0, c, N, z0):
    """端に掛からない瓦を大きな組で置く(容量の節約)。色のむらは組ごとに5段階"""
    rh = L / N; X = [(max(xl(L * i / N), xl(L * (i + 1) / N)), min(xr(L * i / N), xr(L * (i + 1) / N))) for i in range(N)]; ok = lambda k, i: k * TWK - s0 >= X[i][0] - 1e-4 and (k + 1) * TWK - s0 <= X[i][1] + 1e-4; cov = set(); ko, k1 = math.floor((s0 + min(x[0] for x in X)) / TWK), math.ceil((s0 + max(x[1] for x in X)) / TWK); lum = lambda v: .3 * v[0] + .59 * v[1] + .11 * v[2]; ck = tuple(round(float(v), 2) for v in c)
    for K, Rw in ((8, 4), (4, 3), (2, 2)):
        for i in range(1, N - Rw + 1):
            k = ko
            while k + K <= k1:
                cells = [(a, b) for b in range(i, i + Rw) for a in range(k, k + K)]
                if any(q in cov for q in cells) or not all(ok(*q) for q in cells): k += 1; continue
                cc = roofc(m, c, m.X(P((k + K / 2) * TWK - s0, rh * (i + Rw / 2)))); lv = min(3, max(-3, round((lum(cc) / lum(c) - 1) / .09))); sh = int(_h(k, i, 5) * 2) * 11; key = ('kw', ck, K, Rw, lv, sh)
                key = key if K > 2 else (*key[:5], 0); sh = key[5]; rr = m.__dict__.setdefault('_krh', rh); O = P(k * TWK - s0, rh * i, z0); M_ = np.eye(4); M_[:3, 0] = P(1, 0) - P(0, 0); M_[:3, 1] = (P(0, 1) - P(0, 0)) * (rh / rr); M_[:3, 2] = P(0, 0, 1) - P(0, 0); M_[:3, 3] = O
                m.inst(key, lambda: _ktile(m, cc, K, Rw, rr, sh), M_); cov.update(cells); k += K
    return cov
def kawara_field(m, P, xl, xr, L, s0, u, c, rows, z0=0.0, fine=1, eave=True):
    """桟瓦を1枚ずつの波と重なりで葺く。面と小口は頂点を共有し、法線は波の式から与える"""
    N = rows; b = TL['kawara_g']; W_ = b['W']; Vv = lambda t: 1 - (b['y'] + b['h'] * (1 - t)) / W_; lf = .030; mt = 'M_arch2!'; U_ = P(1, 0) - P(0, 0); A_ = P(0, 1) - P(0, 0); N_ = P(0, 0, 1) - P(0, 0)
    cov = _kblocks(m, P, xl, xr, L, s0, c, N, z0) if fine == 1 and abs(np.linalg.det(m.M[-1][:3, :3]) - 1) < 1e-3 else ()
    for i in range(N):
        a0, a1 = L * i / N, L * (i + 1) / N; xa, xb, ya, yb = xl(a0), xr(a0), xl(a1), xr(a1); kf, kh = (KF2, KH2) if i < fine else (KF, KH); q_ = len(kf); nm = [unit(N_ - U_ * v) for v in _kn(kf, kh)]; ev = eave and i == 0; nf = [unit(n * (.35 if not ev else .12) - A_) for n in nm]
        if xb - xa < .03: continue
        X0, X1 = min(xa, ya), max(xb, yb); k0, k1 = math.floor((s0 + X0) / TWK), math.ceil((s0 + X1) / TWK); xs = [(k + f) * TWK - s0 for k in range(k0, k1) for f in kf] + [k1 * TWK - s0]; fr = [(k, t) for k in range(k0, k1) for t in range(q_)] + [(k1, 0)]; sh = (i * 7 + (i // 3) * 11) % 30; r = i % 4; v0, v1 = Vv(r / 4 + .006), Vv((r + 1) / 4 - .006); A = []; B = []; F = []; CA = []; CB = []
        for x, (k, t) in zip(xs, fr):
            h = kh[t]; j = (_h(k, i, 3) - .5) * .007; x0 = min(max(x, xa), xb); x1 = min(max(x, ya), yb); A.append((P(x0, a0 - (.031 if ev else .012), h + lf + (0 if ev else j) + z0), x0)); B.append((P(x1, a1 + .004, h + .002 + z0), x1)); F.append(P(x0, a0 - .028, h * .7 - .046) if ev else P(x0, a0 - .008, h + j - .004 + z0)); tj = .93 + .14 * _h(k, i, 8); CA.append(tuple(min(1.6, v * 1.06 * tj) for v in roofc(m, c, m.X(A[-1][0])))); CB.append(tuple(v * .52 * tj for v in roofc(m, c, m.X(B[-1][0]))))
        for q in range(len(xs) - 1):
            wa, wb = A[q + 1][1] - A[q][1], B[q + 1][1] - B[q][1]
            if (wa < 1e-4 and wb < 1e-4) or (fr[q][0], i) in cov: continue
            k, t = fr[q]; f0 = kf[t]; f1 = kf[t + 1] if t + 1 < q_ else 1.0; t1 = fr[q + 1][1]; uu = lambda f: ((k + sh) % 30 + f) / 30; m.face([A[q][0], A[q + 1][0], B[q + 1][0], B[q][0]], [(uu(f0), v0), (uu(f1), v0), (uu(f1), v1), (uu(f0), v1)], mt, 1, [CA[q], CA[q + 1], CB[q + 1], CB[q]], normals=[nm[t], nm[t1], nm[t1], nm[t]])
            if wa > 1e-4 and ev: d0, d1 = (tuple(v * .84 for v in CA[w]) for w in (q, q + 1)); m.face([F[q], F[q + 1], A[q + 1][0], A[q][0]], [(uu(f0), v0), (uu(f1), v0), (uu(f1), lerp(v0, v1, .28)), (uu(f0), lerp(v0, v1, .28))], mt, 1, [d0, d1, CA[q + 1], CA[q]], normals=[nf[t], nf[t1], nf[t1], nf[t]])
            elif wa > 1e-4: d0, d1 = (tuple(v * .10 for v in CA[w]) for w in (q, q + 1)); m.face([F[q], F[q + 1], A[q + 1][0], A[q][0]], [(uu(f0), v0), (uu(f1), v0), (uu(f1), v0), (uu(f0), v0)], mt, 1, [d0, d1, CA[q + 1], CA[q]], normals=[nf[t], nf[t1], nm[t1], nm[t]])
def slope(m, O, u, up, L, xl, xr, band='kawara', c=None, over=.7, eave=True, rafters=.455, gutter=True, th=.11, step=.25, soffit=True, vergeL=False, vergeR=False, lod=True, colm=True, eavec=None, geo=True):
    """屋根面。O=軒先中央, u=水平右向き(外から見て), up=流れ方向単位(上向き), xl(a),xr(a)=左右端"""
    O, u, up = V(O), unit(u), unit(up); n = unit(np.cross(u, up)); P = lambda x, a, h=0: O + u * x + up * a + n * h; brk = sorted({0, L} | {a for a in getattr(xl, 'k', ())}); c = c or WHITE; w0, w1 = xl(0), xr(0); nm = getattr(m, 'nami', False)
    s0 = float(np.dot(O, u))
    if LITE and band in ('kawara', 'tin'): m.poly([P(xl(0), 0, .02), P(xr(0), 0, .02)] + [P(xr(a), a, .02) for a in brk[1:]] + [P(xl(a), a, .02) for a in brk[:0:-1]], band, u=u, c=c)     # 軽い画質用: 瓦と波は絵で見せる
    elif band == 'kawara':
        rows = max(2, round(L / m.__dict__.get('kstep', .30)))
        for i in range(1):
            m.poly([P(xl(0), 0, -.03), P(xr(0), 0, -.03)] + [P(xr(a), a, -.03) for a in brk[1:]] + [P(xl(a), a, -.03) for a in brk[:0:-1]], 'rubber', u=u, c=(.5, .5, .5))
        with m.noshadow(soffit): kawara_field(m, P, xl, xr, L, s0, u, c, rows, eave=eave)
        if eave:       # 軒瓦の万十
            k0, k1 = math.ceil((s0 + w0) / TWK), math.floor((s0 + w1) / TWK); bk = TL['kawara_g']; VV = lambda t: 1 - (bk['y'] + bk['h'] * t) / bk['W']
            with m.noshadow(soffit):
                for k in range(k0, k1):      # 丸い瓦当(縁→くぼみ)。頂点は輪の間で共有
                    xc = (k + .85) * TWK - s0; cv = tuple(v * (.9 + .2 * _h(k, 5)) for v in c); g = m.gid(); TH = [PI * 2 * j / 10 for j in range(10)]; R_ = lambda r, a: [P(xc + r * math.cos(t), a, .005 + r * math.sin(t)) for t in TH]; A, B_ = R_(.047, -.03), R_(.047, -.053); ct = P(xc, -.044, .005); dk = tuple(v * .42 for v in cv); u0 = _h(k, 3) * .95; nr = [unit(u * math.cos(t) + n * math.sin(t)) for t in TH]; fn = -up
                    for j in range(10): j2 = (j + 1) % 10; U2 = [(u0 + .004 * w, VV(.3)) for w in (j2, j)]; m.face([A[j], A[j2], B_[j2], B_[j]], [U2[1], U2[0], (U2[0][0], VV(.33)), (U2[1][0], VV(.33))], 'M_arch2!', 1, cv, normals=[nr[j], nr[j2], nr[j2], nr[j]]); m.face([B_[j], B_[j2], ct], [(U2[1][0], VV(.36)), (U2[0][0], VV(.36)), (u0 + .02, VV(.40))], 'M_arch2!', 1, [cv, cv, dk], normals=[fn, fn, fn])
    elif band == 'slate' and LITE: m.poly([P(xl(0), 0, .01), P(xr(0), 0, .01)] + [P(xr(a), a, .01) for a in brk[1:]] + [P(xl(a), a, .01) for a in brk[:0:-1]], band, u=u, c=tuple(v * .9 for v in c))     # 段の線が画面で波紋になるため、軽い版は平らな面と絵だけ
    elif band == 'slate':
        rh = .228; N = max(1, round(L / rh))
        for i in range(N):
            a0, a1 = L * i / N, L * (i + 1) / N; sh = (i % 2) * PER / 18 + (i // 2 % 3) * PER / 9; t0 = (i % 2) * .25
            if xr(a0) - xl(a0) < .02: continue
            cr = roofc(m, c, m.X(P(0, a0)), .6); _strip(m, [P(xl(a0), a0 - .006, .011), P(xr(a0), a0 - .006, .011), P(xr(a1), a1, .001), P(xl(a1), a1, .001)], 'slate', u, (t0, .25), cr, 0, sh); _strip(m, [P(xl(a0), a0 - .006, -.002), P(xr(a0), a0 - .006, -.002), P(xr(a0), a0 - .006, .011), P(xl(a0), a0 - .006, .011)], 'slate', u, (t0, .03), tuple(v * .4 for v in c), 0, sh)
    elif band == 'tin' and geo:       # 波板: 本物の波
        pt_ = PER / 105; k0, k1 = math.floor((s0 + min(w0, xl(L))) / pt_), math.ceil((s0 + max(w1, xr(L))) / pt_); b = TL['tin']; g = m.gid(); nr = max(1, int(math.ceil(L / 1.8))); of = m.rng.integers(0, 105); hv = (.0, .009, .0, -.009); narrow = xr(L) < xr(0) - .01 or xl(L) > xl(0) + .01
        def amx(x):
            if xl(L) - 1e-6 <= x <= xr(L) + 1e-6: return L
            lo, hi = 0.0, L
            for _ in range(22):
                md = (lo + hi) / 2
                if xl(md) <= x <= xr(md): lo = md
                else: hi = md
            return lo
        with m.noshadow(soffit):
            for r in range(nr):
                a0, a1 = L * r / nr - (.03 if r == 0 else .08), L * (r + 1) / nr; lv = (a0, a1); zf = lambda a: .012 * (1 - (a - a0) / (a1 - a0)) + r * 0; tc = tuple(v * (.93 + .14 * _h(r, 7)) for v in c); cv_ = _tinblocks(m, P, xl(L), xr(L), pt_, s0, a0, a1, c, tc, hv, zf, b, r) if not narrow else ()
                for la, lb in zip(lv[:-1], lv[1:]):
                    for k in range(k0, k1):
                        if k in cv_: continue
                        for q in range(4):
                            x0, x1 = (k + q / 4) * pt_ - s0, (k + (q + 1) / 4) * pt_ - s0; e = lambda x, a: min(max(x, xl(min(max(a, 0), L))), xr(min(max(a, 0), L))); xa, xb = e(x0, la), e(x1, la); xc, xd, lc, ld = e(x1, lb), e(x0, lb), lb, lb
                            if narrow and (xc < xb - 1e-6 or xd > xa + 1e-6 or xb < x1 - 1e-6 or xa > x0 + 1e-6): xc, xd = xb, xa; lc, ld = min(lb, max(la, amx(xb))), min(lb, max(la, amx(xa)))      # 隅は流れ方向に切る(波が寄らない)
                            if (xb - xa < 1e-4 and xc - xd < 1e-4) or (lc - la < 1e-4 and ld - la < 1e-4): continue
                            h0, h1 = hv[q], hv[(q + 1) % 4]; uu = lambda f: ((k + of) % 105 + f) / 105; vv = lambda a: 1 - (b['y'] + b['h'] * (1 - ((a - a0) / (a1 - a0)) * .995)) / b['W']; pts = [P(xa, la, h0 + zf(la)), P(xb, la, h1 + zf(la)), P(xc, lc, h1 + zf(lc)), P(xd, ld, h0 + zf(ld))]; sd = [roofc(m, tc, m.X(p), .5) for p in pts]; m.face(pts, [(uu(q / 4), vv(la)), (uu((q + 1) / 4), vv(la)), (uu((q + 1) / 4), vv(lc)), (uu(q / 4), vv(ld))], 'M_arch!', g + r * 10000, sd)
    elif band == 'metal':     # 瓦棒葺き
        for a0, a1 in zip(brk[:-1], brk[1:]):
            ns = max(1, int((a1 - a0) / 1.2)); nx = max(1, int((w1 - w0) / 1.6))
            for i in range(ns):
                b0, b1 = a0 + (a1 - a0) * i / ns, a0 + (a1 - a0) * (i + 1) / ns
                for j in range(nx): f = lambda q, a: lerp(xl(a), xr(a), q / nx); pt = [P(f(j, b0), b0), P(f(j + 1, b0), b0), P(f(j + 1, b1), b1), P(f(j, b1), b1)]; m.poly(pt, 'metal', u=u, c=lambda p: roofc(m, c, p, .5), off=(0, 0))
        for i in range(math.ceil(w0 / .4), math.floor(w1 / .4) + 1):
            x = i * .4; a1 = L
            if not (xl(L) <= x <= xr(L)):
                lo, hi = 0, L
                for _ in range(20): md = (lo + hi) / 2; lo, hi = (md, hi) if xl(md) <= x <= xr(md) else (lo, md)
                a1 = lo
            if a1 < .15: continue
            hw = .02; cc = lambda p: tuple(v * .93 for v in roofc(m, c, p, .3)); q = [(-hw, 0), (-hw, .036), (hw, .036), (hw, 0)]; ns = max(1, int(a1 / 1.6))
            for r in range(ns):
                b0, b1 = a1 * r / ns - (.02 if r == 0 else 0), a1 * (r + 1) / ns
                for (xa, ha), (xb, hb) in zip(q[:-1], q[1:]): m.poly([P(x + xa, b0, ha), P(x + xa, b1, hb if False else ha), P(x + xb, b1, hb), P(x + xb, b0, hb)][::-1], 'metal', u=up, c=cc)
            m.poly([P(x + a, -.02, h) for a, h in ((-hw, -.02), (hw, -.02), (hw, .036), (-hw, .036))], 'metal', c=tuple(v * .8 for v in c))
    else: m.poly([P(xl(0), 0), P(xr(0), 0)] + [P(xr(a), a) for a in brk[1:]] + [P(xl(a), a) for a in brk[:0:-1]], band, u=u, c=c)
    ec = eavec or m.__dict__.get('eavec', (.92, .84, .76))
    if soffit: ov = min(over + .15, L); m.poly([P(xr(0), 0, -th), P(xl(0), 0, -th), P(xl(ov), ov, -th), P(xr(ov), ov, -th)], 'wplank' if rafters else 'paint', u=u, c=ec if rafters else (.82, .8, .74)); (m.poly([P(xr(ov), ov, -th)] + [P(xl(ov), ov, -th)] + [P(xl(a), a, -th) for a in brk[1:] if a > ov] + [P(xr(a), a, -th) for a in brk[:0:-1] if a > ov], 'beam', u=u, c=(.5, .45, .4)) if L > ov + .1 else 0)
    fb = 'beam' if band == 'kawara' or rafters else 'paint'; m.poly([P(w0, 0, -th - .035), P(w1, 0, -th - .035), P(w1, 0, -.0), P(w0, 0, -.0)], fb, u=u, c=ec if fb == 'beam' else m.__dict__.get('gutc', (.8, .78, .72))); m.poly([P(w1, 0, -th - .035), P(w0, 0, -th - .035), P(w0, .03, -th - .035), P(w1, .03, -th - .035)], fb, u=u, c=ec)
    if rafters:
        k = max(1, int((w1 - w0) / (rafters * (2.6 if LITE else 1))))
        for i in range(k + 1):
            x = w0 + .08 + (w1 - w0 - .16) * i / k + (_h(i, L) - .5) * .02; a1 = over + .1
            if a1 > L: continue
            if x < xl(a1 * .5) or x > xr(a1 * .5): continue
            q = lambda dx, a, h: P(x + dx, a, h - th); w = .024; hh = -.062 - .008 * _h(i, 2); cr = tuple(v * (.8 + .35 * _h(i, 9)) for v in ec); a0 = .05
            m.quad(q(w, a0, hh), q(-w, a0, hh), q(-w, a1, hh), q(w, a1, hh), 'beam', u=up, c=cr)
            if LITE: continue
            m.quad(q(w, a0, hh), q(w, a1, hh), q(w, a1, 0), q(w, a0, 0), 'beam', u=up, c=cr); m.quad(q(-w, a1, hh), q(-w, a0, hh), q(-w, a0, 0), q(-w, a1, 0), 'beam', u=up, c=cr); m.quad(q(-w, a0, hh), q(w, a0, hh), q(w, a0, 0), q(-w, a0, 0), 'whitewood', c=tuple(v * .75 for v in cr))
    for f, xx, sg in ((vergeL, xl, -1), (vergeR, xr, 1)):
        if not f: continue
        for a0, a1 in zip(brk[:-1], brk[1:]):
            if f is not True and a0 < f - 1e-6: continue
            if f is not True: a0 = min(a0 + .42, a1 - .1)
            x = lambda a, dx, h: P(xx(a) + sg * dx, a, h); bb = tuple(v * .95 for v in ec); H = .2
            for q in ([x(a0, .03, -H - .05), x(a1, .03, -H - .05), x(a1, .03, -.02), x(a0, .03, -.02)], [x(a0, -.012, -H - .05), x(a1, -.012, -H - .05), x(a1, .03, -H - .05), x(a0, .03, -H - .05)], [x(a0, -.012, -H - .05), x(a0, .03, -H - .05), x(a0, .03, -.02), x(a0, -.012, -.02)], [x(a0, .045, -.1), x(a1, .045, -.1), x(a1, .045, -.0), x(a0, .045, -.0)], [x(a0, .03, -.1), x(a1, .03, -.1), x(a1, .045, -.1), x(a0, .045, -.1)]): m.poly(q if sg > 0 else q[::-1], 'beam' if fb == 'beam' else 'paint', u=up, c=bb)
            if band == 'kawara':
                rr = max(2, round(L / m.__dict__.get('kstep', .30))) if not LITE else max(1, round(L / 1.6)); pr = [(-.105, -.004), (-.03, .046), (.078, .012), (.080, -.085)] if LITE else [(-.105, -.004), (-.085, .030), (-.03, .046), (.045, .040), (.078, .012), (.080, -.085)]
                for i in range(rr):
                    b0, b1 = L * i / rr, L * (i + 1) / rr
                    if b1 < a0 + .05 or b0 > a1 - .02: continue
                    b0 = max(b0, a0); g = m.gid(); cv = tuple(v * (.88 + .24 * _h(i, sg, 4)) for v in c); A = [x(b0 - .012, d, h + .026) for d, h in pr]; B = [x(b1, d, h) for d, h in pr]
                    for j in range(len(pr) - 1): q = [A[j], A[j + 1], B[j + 1], B[j]]; m.poly(q if sg > 0 else q[::-1], 'kawara_g', u=up, c=cv, smooth=g, mat='M_arch2!')
                    f_ = [x(b0 - .012, -.105, -.02), x(b0 - .012, .08, -.059)] + [x(b0 - .012, d, h + .026) for d, h in pr[-2::-1]]; m.poly(f_ if sg > 0 else f_[::-1], 'kawara_g', c=tuple(v * .55 for v in cv), mat='M_arch2!')
                    q = [x(b0, .078, -.085), x(b1, .078, -.085), x(b1, .03, -.085), x(b0, .03, -.085)]; m.poly(q if sg < 0 else q[::-1], 'kawara_g', c=tuple(v * .4 for v in cv), mat='M_arch2!')
            else:
                q = [x(a0, .055, -.06), x(a1, .055, -.06), x(a1, .055, .035), x(a0, .055, .035)]; q2 = [x(a0, .055, .035), x(a1, .055, .035), x(a1, -.05, .04), x(a0, -.05, .04)]; [m.poly(v if sg > 0 else v[::-1], 'metal', u=up, c=tuple(w_ * .85 for w_ in c)) for v in (q, q2)]
    if gutter: _gutter(m, P(w0 + .02, -.085, -.05), P(w1 - .02, -.085, -.05), O + up * 0 - V(0, .1, 0))
    if colm:
        pts = [P(xl(0), 0), P(xr(0), 0)] + [P(xr(a), a) for a in brk[1:]] + [P(xl(a), a) for a in brk[:0:-1]]; t = []
        for i in range(1, len(pts) - 1): t += [pts[0], pts[i], pts[i + 1]]
        m.COLM(t)
    if lod and m.lod is not None:
        with m.lod1():
            lc = tuple(v * m.__dict__.get('lodroof', .95) for v in c) if band == 'kawara' else c; ns = max(1, int(L / 1.4)); A = sorted({*np.linspace(0, L, ns + 1).tolist(), *brk}); nx = max(1, int((w1 - w0) / 3))
            for a0, a1 in zip(A[:-1], A[1:]):
                for j in range(nx):
                    f = lambda q, a: lerp(xl(a), xr(a), q / nx); pt = [P(f(j, a0), a0, .02), P(f(j + 1, a0), a0, .02), P(f(j + 1, a1), a1, .02), P(f(j, a1), a1, .02)]
                    if min(np.linalg.norm(pt[2] - pt[3]), 1) < .01: pt = pt[:3]
                    m.poly(pt, band, u=u, c=lambda p: roofc(m, lc, p), off=(0, 0))
            m.poly([P(xr(0), 0, -th), P(xl(0), 0, -th), P(xl(over), over, -th), P(xr(over), over, -th)], 'wplank', u=u, c=tuple(v * .8 for v in ec)); m.poly([P(w0, -.02, -th - .03), P(w1, -.02, -th - .03), P(w1, -.02, .03), P(w0, -.02, .03)], 'kawara_g' if band == 'kawara' else 'metal', u=u, c=tuple(v * .7 for v in c))
            for f, xx, sg in ((vergeL, xl, -1), (vergeR, xr, 1)):
                if f:
                    a0 = 0 if f is True else f; q = [P(xx(a0) + sg * .07, a0, -.2), P(xx(L) + sg * .07, L, -.2), P(xx(L) + sg * .07, L, .04), P(xx(a0) + sg * .07, a0, .04)]; m.poly(q if sg > 0 else q[::-1], 'beam', u=up, c=tuple(v * .8 for v in ec))
def _gutter(m, a, b, back):
    """半丸の雨樋+吊り金具"""
    c = m.__dict__.get('gutc', hexc('#6b5a4c')); d = unit(b - a); s = unit(np.cross(d, (0, 1, 0))); L = np.linalg.norm(b - a); r = .052; th = [PI + PI * i / 5 for i in range(6)]; g = m.gid(); dy = V(0, -.0025 * L, 0); O_ = lambda p, R: [p + s * R * math.cos(t) + V(0, R * math.sin(t), 0) for t in th]; A, B, A2, B2 = O_(a, r), O_(b + dy, r), O_(a, r * .88), O_(b + dy, r * .88)
    for i in range(5): m.poly([A[i], A[i + 1], B[i + 1], B[i]][::-1], 'paint', u=d, c=c, smooth=g); m.poly([A2[i], A2[i + 1], B2[i + 1], B2[i]], 'paint', u=d, c=tuple(v * .5 for v in c), smooth=g + 7000)
    for i in (0, 5): m.poly([A[i], B[i], B2[i], A2[i]] if i else [A[i], A2[i], B2[i], B[i]], 'paint', u=d, c=c)
    for A_, B_ in ((A, A2), (B, B2)): m.poly(A_ if A_ is A else A_[::-1], 'paint', c=c)
    n = max(1, int(L / .9))
    for i in range(n + 1): p = a + (b - a) * (.03 + .94 * i / n) + dy * i / n; q = O_(p, r * 1.06); q2 = [v + d * .018 for v in q]; [m.poly([q[j], q[j + 1], q2[j + 1], q2[j]][::-1], 'galva', c=tuple(v * .8 for v in c)) for j in range(5)]
def _strip(m, q, band, u, tr, c, g=0, sh=0):
    """帯のt範囲(tr=開始,高さ)に高さ方向を伸縮させて貼り、横は周期で分割"""
    P = [V(p) for p in q]; n = np.cross(P[1] - P[0], P[2] - P[0])
    if len(P) == 4: n = n + np.cross(P[2] - P[0], P[3] - P[0])
    n = unit(n); u = V(u); u = unit(u - n * np.dot(u, n)); v = np.cross(n, u); b = TL[band]; S = [float(p @ u) + sh for p in P]; T = [float(p @ v) for p in P]; t0, t1 = min(T), max(T); pl = [(P[i], S[i], tr[0] + (T[i] - t0) / max(t1 - t0, 1e-9) * tr[1]) for i in range(len(P))]
    for i in range(int(math.floor(min(S) / PER + 1e-6)), int(math.ceil(max(S) / PER - 1e-6))):
        f = pl
        for sg, lim in ((1, i * PER), (-1, (i + 1) * PER)):
            o = []
            for k in range(len(f)):
                A, B = f[k], f[(k + 1) % len(f)]; a = sg * (A[1] - lim); d = sg * (B[1] - lim)
                if a >= -1e-7: o.append(A)
                if (a > 1e-7 and d < -1e-7) or (a < -1e-7 and d > 1e-7): r = a / (a - d); o.append((A[0] + (B[0] - A[0]) * r, A[1] + (B[1] - A[1]) * r, A[2] + (B[2] - A[2]) * r))
            f = o
            if len(f) < 3: break
        if len(f) >= 3: m.face([x[0] for x in f], [(x[1] / PER - i, 1 - (b['y'] + b['h'] * (1 - x[2] / b['m'])) / b['W']) for x in f], b['mat'], g, c)
def onigawara(m, p, d, h, w, c):
    d = unit(d); s = unit(np.cross([0, 1, 0], d)); M_ = np.eye(4); M_[:3, 0], M_[:3, 1], M_[:3, 2], M_[:3, 3] = s, np.cross(d, s), d, V(p); m.stamp(('oni', round(h, 2), round(w, 2), *(round(float(v), 2) for v in c)), lambda q: _oni(q, V(0, 0, 0), V(0, 0, 1), h, w, c), mat=M_, ao=False)
def _oni(m, p, d, h, w, c):
    """鬼瓦: 雲形の鰭+厚み+縁取り+丸い瓦当"""
    d = unit(d); s = unit(np.cross([0, 1, 0], d)); up = np.cross(d, s); up = up if up[1] > 0 else -up; k = h + .16; R = [(0, 1.42), (.20, 1.38), (.34, 1.04), (.54, 1.02), (.56, .76), (.80, .58), (.80, .36), (1.02, .06), (.92, -.22), (.55, -.20), (.42, -.42)]; pf = [(x * w * .72, y * k * .8) for x, y in R]; pf = pf + [(-x, y) for x, y in pf[:0:-1]]
    f = lambda sc, o: [p + s * (x * sc) + up * ((y - k * .4) * sc + k * .4) + d * o for x, y in pf]; A, B, C_, D = f(1, -.02), f(1, .06), f(.84, .075), f(.80, .05); n = len(pf); cd = lambda q: tuple(v * q for v in c); g = m.gid()
    for a, b, q in ((A, B, 1), (B, C_, 1.12), (C_, D, .55)):
        for i in range(n):
            j = (i + 1) % n; q_ = [a[i], a[j], b[j], b[i]]; nn = np.cross(q_[1] - q_[0], q_[2] - q_[0]); ct = p + up * k * .4
            if np.dot(nn, ((a[i] + a[j]) / 2 - ct) + d * .3) < 0: q_ = q_[::-1]
            m.poly(q_, 'kawara_g', c=cd(q), smooth=g if q == 1 else 0)
    ct = p + up * k * .4 + d * .05
    for i in range(n): j = (i + 1) % n; q_ = [D[i], D[j], ct]; nn = np.cross(q_[1] - q_[0], q_[2] - q_[0]); m.poly(q_ if np.dot(nn, d) > 0 else q_[::-1], 'kawara_g', c=cd(.85))
    q = p + up * k * .50; m.tube([q + d * .03, q + d * .10, q + d * .105], [w * .30, w * .27, w * .18], 12, 'kawara_g', c=cd(1.05)); [m.tube([q + s * sg * w * .5 - up * .06 + d * .04, q + s * sg * w * .5 - up * .06 + d * .085], [w * .15, w * .10], 8, 'kawara_g', c=cd(1.05)) for sg in (1, -1)]
def ridge(m, a, b, c=WHITE, h=.24, w=.30, ends=(True, True), cap=True, lod=True):
    """棟: 熨斗瓦の段積み+冠瓦+鬼瓦"""
    if LITE: return ridge_lite(m, a, b, c, h, w, ends, lod)
    a, b = V(a), V(b); d = unit(b - a); s = unit(np.cross([0, 1, 0], d)); up = np.cross(d, s); L = np.linalg.norm(b - a); nl = max(1, int(round(h / .055))); hl = h / nl; cd = lambda k: tuple(v * k for v in c); nsg = max(1, int(round(L / 1.0)))
    q = lambda p, x, y: p + s * x + up * y
    # 台の漆喰(面戸)
    for sg in (1, -1): z = [q(a, sg * w * .5, -.11), q(b, sg * w * .5, -.11), q(b, sg * w * .44, .01), q(a, sg * w * .44, .01)]; m.poly(z if sg > 0 else z[::-1], 'plaster', u=d, c=(.86, .84, .8))
    for i in range(nl):
        x0 = w / 2 * (1.06 - .10 * i); x1 = x0 - .02; y0 = hl * i; y1 = y0 + .026; y2 = hl * (i + 1); sh = m.rng.integers(0, 30) * TWK
        for sg in (1, -1):
            F = lambda A, B, C_, D: (A, B, C_, D) if sg > 0 else (B, A, D, C_)
            _strip(m, F(q(a, sg * x0, y0), q(b, sg * x0, y0), q(b, sg * x0, y1), q(a, sg * x0, y1)), 'kawara_g', d, (.02 + .25 * (i % 4), .06), cd(.98), 0, sh); _strip(m, F(q(a, sg * x0, y1), q(b, sg * x0, y1), q(b, sg * x1 * .5, y2), q(a, sg * x1 * .5, y2)), 'kawara_g', d, (.1 + .25 * (i % 4), .08), cd(.5), 0, sh)
    # 冠瓦
    n = max(1, int(round(L / .30))); r = w * .34; th = [PI * j / 5 for j in range(6)]; ky = h - .01
    for i in range(n):
        a0, a1 = L * i / n - .012, L * (i + 1) / n + .012; g = m.gid(); cv = cd(.88 + .24 * _h(i, L, 2)); A = [q(a + d * a0, r * 1.09 * math.cos(t), ky + r * .95 * math.sin(t) + .008) for t in th]; B = [q(a + d * a1, r * .97 * math.cos(t), ky + r * .82 * math.sin(t)) for t in th]
        for j in range(5): m.poly([A[j], B[j], B[j + 1], A[j + 1]][::-1], 'kawara_g', u=d, c=cv, smooth=g, mat='M_arch2!')
        m.poly(A[::-1], 'kawara_g', c=cd(.5), mat='M_arch2!')
    for e, (p, sg) in zip(ends, ((a, -1), (b, 1))):
        if e: onigawara(m, p + d * sg * .02, d * sg, h, w, c)
    if lod and m.lod is not None:
        with m.lod1():
            for sg in (1, -1): z = [q(a, sg * w / 2, -.06), q(b, sg * w / 2, -.06), q(b, sg * w * .3, h + .02), q(a, sg * w * .3, h + .02)]; _strip(m, z if sg > 0 else [z[1], z[0], z[3], z[2]], 'kawara_g', d, (0, .3), cd(.72)); z = [q(a, sg * w * .3, h + .02), q(b, sg * w * .3, h + .02), q(b, 0, h + .11), q(a, 0, h + .11)]; _strip(m, z if sg > 0 else [z[1], z[0], z[3], z[2]], 'kawara_g', d, (0, .12), cd(.95))
            for e, (p, sg) in zip(ends, ((a, -1), (b, 1))):
                if e: z = [q(p + d * sg * .06, x * w, y) for x, y in ((-.7, -.15), (.7, -.15), (.45, h * .9), (0, h + .22), (-.45, h * .9))]; m.poly(z if np.dot(np.cross(z[1] - z[0], z[2] - z[0]), d * sg) > 0 else z[::-1], 'kawara_g', c=cd(.85))
def ridge_lite(m, a, b, c, h, w, ends, lod):
    a, b = V(a), V(b); d = unit(b - a); s = unit(np.cross([0, 1, 0], d)); up = np.cross(d, s); cd = lambda k: tuple(v * k for v in c); q = lambda p, x, y: p + s * x + up * y
    def f():
        for sg in (1, -1): z = [q(a, sg * w / 2, -.06), q(b, sg * w / 2, -.06), q(b, sg * w * .3, h + .02), q(a, sg * w * .3, h + .02)]; _strip(m, z if sg > 0 else [z[1], z[0], z[3], z[2]], 'kawara_g', d, (0, .3), cd(.72)); z = [q(a, sg * w * .3, h + .02), q(b, sg * w * .3, h + .02), q(b, 0, h + .11), q(a, 0, h + .11)]; _strip(m, z if sg > 0 else [z[1], z[0], z[3], z[2]], 'kawara_g', d, (0, .12), cd(.95))
        for e, (p, sg) in zip(ends, ((a, -1), (b, 1))):
            if e: z = [q(p + d * sg * .06, x * w, y) for x, y in ((-.7, -.15), (.7, -.15), (.45, h * .9), (0, h + .22), (-.45, h * .9))]; m.poly(z if np.dot(np.cross(z[1] - z[0], z[2] - z[0]), d * sg) > 0 else z[::-1], 'kawara_g', c=cd(.85))
    f()
    if lod and m.lod is not None:
        with m.lod1(): f()
def gegyo(m, x, y, z, sg, k=1.0, c=None):
    """懸魚と破風尻"""
    g = [(0, .02), (.10, -.02), (.20, .02), (.26, -.08), (.20, -.17), (.09, -.18), (.11, -.27), (0, -.42)]; g = [(a * k, b * k) for a, b in g]; g = g + [(-a, b) for a, b in g[-2:0:-1]]
    A = [(x + sg * .05, y + b, -sg * a) for a, b in g]; B = [(x, y + b, -sg * a) for a, b in g]; m.poly(A[::-1], 'beam', c=c or (.85, .78, .7)); n = len(g); [m.poly([B[(i + 1) % n], B[i], A[i], A[(i + 1) % n]][::-1], 'beam', c=(.6, .55, .5)) for i in range(n)]; m.tube([(x + sg * .04, y - .12 * k, 0), (x + sg * .075, y - .12 * k, 0)], .032 * k, 6, 'beam', c=(.6, .55, .5))
def gable_roof(m, cx, cz, W, D, y, pitch=.45, over=.7, side=.55, band='kawara', c=None, wallband='plaster', wtint=None, axis='x', gables=True, rafters=.455, gutter=True, rh=.24, th=.11, oni=True, wallth=.12):
    """切妻。axis='x': 棟がX方向。y=軒桁高(壁上端)。W,D=壁の外寸"""
    with m.at(cx, 0, cz, 0 if axis == 'x' else PI / 2):
        if axis != 'x': W, D = D, W
        cs = 1 / math.hypot(1, pitch); H = D / 2 * pitch; ye = y - over * pitch + .02; L = (D / 2 + over) / cs; hw = W / 2 + side; f = lambda sg: pw((0, sg * hw), (L, sg * hw))
        for sg in (1, -1): slope(m, (0, ye + th, sg * (D / 2 + over)), (sg, 0, 0), (0, pitch, -sg), L, f(-1), f(1), band, c, over / cs, rafters=rafters, gutter=gutter, th=th, vergeL=True, vergeR=True)
        yr = ye + th + (D / 2 + over) * pitch
        if band == 'kawara': ridge(m, (-hw - .03, yr + .005, 0), (hw + .03, yr + .005, 0), c or WHITE, rh, ends=(oni, oni))
        else:
            cc = tuple(v * .9 for v in (c or WHITE)); q = [(.17, -.17 * pitch + .055), (.04, .075), (-.04, .075), (-.17, -.17 * pitch + .055)]
            for lod in ((0, 1) if m.lod is not None else (0,)):
                with (m.lod1() if lod else m.at()):
                    for (z0, h0), (z1, h1) in zip(q[:-1], q[1:]): m.poly([(-hw - .05, yr + h0, z0), (hw + .05, yr + h0, z0), (hw + .05, yr + h1, z1), (-hw - .05, yr + h1, z1)], 'metal', u=(1, 0, 0), c=cc)
                    [m.poly([(sg * (hw + .05), yr + b, a) for a, b in (q + [(0, -.05)])][::-sg], 'metal', c=cc) for sg in (1, -1)]
        if gables:
            wt = dirt(m, wtint, y - 9, y + H, .8)
            for sg in (1, -1):
                q = [(sg * W / 2, y, sg * D / 2), (sg * W / 2, y, -sg * D / 2), (sg * W / 2, y + H + .02, 0)]; ns = 3; T = [V(p) for p in q]
                for lod in ((0, 1) if m.lod is not None else (0,)):
                    with (m.lod1() if lod else m.at()): m.poly(q, wallband, c=wt, off=(1.3, .2))
                with m.at(sg * (W / 2 + .01), y + H * .42, 0, sg * PI / 2):     # 妻換気
                    if H > 1.0: m.bx(-.24, .24, -.17, .17, -.02, .03, 'beam', c=(.7, .65, .6), skip='-z', bev=.008); [m.box(0, -.12 + i * .06, .035, .42, .012, .05, 'beam', c=(.8, .75, .7), rx=.6) for i in range(5)]
                if rafters: [m.bx(min(sg * (W / 2 - .05), sg * (hw - .06)), max(sg * (W / 2 - .05), sg * (hw - .06)), yy - .16, yy, zz - .055, zz + .055, 'beam', c=(.85, .78, .7), bev=.008) for zz, yy in ((0, y + H - .03), (D / 2, y - .02), (-D / 2, y - .02), (D / 4, y + H / 2 - .03), (-D / 4, y + H / 2 - .03))]
                if band == 'kawara' and oni: gegyo(m, sg * (hw + .03), yr - .20, 0, sg, .8)
        return yr
def hip_roof(m, cx, cz, W, D, y, pitch=.45, over=.7, band='kawara', c=None, gable=0, rafters=.455, gutter=True, rh=.24, th=.11, wallband='plaster', axis='x'):
    """寄棟。gable>0 で入母屋(妻の立ち上がり位置: 棟端からの水平距離)"""
    with m.at(cx, 0, cz, 0 if axis == 'x' else PI / 2):
        if axis != 'x': W, D = D, W
        cs = 1 / math.hypot(1, pitch); R = D / 2 + over; ye = y - over * pitch + .02 + th; L = R / cs; hw = W / 2 + over; yr = ye + R * pitch; co = c or WHITE; r = R - gable; xg = hw - r
        for sg in (1, -1):
            f = lambda s: pw((0, s * hw), (r / cs, s * xg), (L, s * xg)) if gable else pw((0, s * hw), (L, s * (hw - R)))
            slope(m, (0, ye, sg * R), (sg, 0, 0), (0, pitch, -sg), L, f(-1), f(1), band, c, over / cs, rafters=rafters, gutter=gutter, th=th, vergeL=(r / cs if gable else False), vergeR=(r / cs if gable else False))
            Ls = r / cs; g = lambda s: pw((0, s * R), (Ls, s * gable)); slope(m, (sg * hw, ye, 0), (0, 0, -sg), (-sg, pitch, 0), Ls, g(-1), g(1), band, c, over / cs, rafters=rafters, gutter=gutter, th=th)
            if gable:
                yg = ye + r * pitch; x = sg * (xg - .5); q = [(x, yg - .15, sg * gable), (x, yg - .15, -sg * gable), (x, yr - .1, 0)]; m.poly(q, wallband)
                with m.at(x, yg, 0, sg * PI / 2): hh = yr - yg; [m.bx(-.03 + zz, .03 + zz, 0, max(.05, hh - .12 - abs(zz) * pitch), 0, .03, 'beam', c=(.8, .72, .65), skip='-z-y') for zz in np.arange(-gable + .3, gable - .2, .22)]; m.bx(-gable, gable, .05, .17, 0, .05, 'beam', c=(.8, .72, .65), skip='-z')
                gegyo(m, sg * (xg + .03), yr - .20, 0, sg, .9); m.poly([(sg * xg, yg, sg * gable), (sg * xg, yg, -sg * gable), (x, yg + .02, -sg * gable), (x, yg + .02, sg * gable)], 'kawara_g' if band == 'kawara' else band, c=c)
                if m.lod is not None:
                    with m.lod1(): m.poly(q, 'beam', c=(.5, .46, .42))
            for sz in (1, -1): ridge(m, (sg * (hw + .02), ye + .035, sz * (R + .02)), (sg * (hw - r + .02), ye + r * pitch + .035, sz * (R - r + .02)), co, rh * .5, .22, ends=(True, False), lod=band == 'kawara') if band == 'kawara' else m.tube([(sg * hw, ye + .03, sz * R), (sg * (hw - r), ye + r * pitch + .03, sz * (R - r))], .055, 6, 'metal', c=tuple(v * .9 for v in co))
        xe = xg if gable else hw - R
        if band == 'kawara': ridge(m, (-xe - .03, yr + .005, 0), (xe + .03, yr + .005, 0), co, rh)
        else:
            for lod in ((0, 1) if m.lod is not None else (0,)):
                with (m.lod1() if lod else m.at()): m.box(0, yr + .02, 0, 2 * xe + .3, .09, .24, 'metal', c=tuple(v * .9 for v in co), bev=.03)
        return yr
def shed_roof(m, x0, x1, zb, zf, yb, yf, band='tin', c=None, th=.06, side=.15, rafters=0, gutter=False):
    """片流れ(庇)。zb/yb=奥高い側, zf/yf=手前軒先"""
    d = V(0, yb - yf, zb - zf); L = np.linalg.norm(d); sg = 1 if zf > zb else -1; hw = (x1 - x0) / 2 + side; f = lambda s: pw((0, s * hw), (L, s * hw)); kb = band == 'kawara'
    slope(m, ((x0 + x1) / 2, yf, zf), (sg, 0, 0), d / L, L, f(-1), f(1), band, c, L * .9, rafters=rafters or (.4 if kb else .6), gutter=gutter, th=th, vergeL=kb, vergeR=kb, eave=True)
    if kb: m.bx(x0 - side - .02, x1 + side + .02, yb + .02, yb + .11, min(zb, zb + sg * .10), max(zb, zb + sg * .10), 'kawara_g', c=c, bev=.02)
    else:
        n = unit(np.cross(V(sg, 0, 0), d / L)) * -th
        for s in (1, -1): x = (x0 + x1) / 2 + s * hw; q = [V(x, yf, zf), V(x, yb, zb), V(x, yb, zb) + n, V(x, yf, zf) + n]; q = q if s * sg < 0 else q[::-1]; m.poly(q, 'beam', c=(.7, .64, .58))
        m.bx(x0 - side, x1 + side, yb - .0, yb + .05, min(zb, zb + sg * .06), max(zb, zb + sg * .06), 'metal', c=c)
def posts(m, xs, z, y0, y1, w=.11, band='beam', c=None, col=False, base=False):
    for x in xs:
        t = m.rng.uniform(-.004, .004, 2); ww = w * m.rng.uniform(.96, 1.05); cc = tuple(v * m.rng.uniform(.88, 1.1) for v in (c or WHITE)); m.box(x, (y0 + y1) / 2, z, ww, y1 - y0, ww, band, c=dirt(m, cc, y0, y1, .8) if y0 < .5 else cc, skip='-y+y', bev=min(.012, w * .1), rx=t[0], rz=t[1])
        if y0 < .06 or base: m.box(x, y0 + .04, z, w * 2.1, .14, w * 2.1, 'granite', bev=.025, ry=m.rng.uniform(-.1, .1))
        if m.lod is not None and w > .08:
            with m.lod1(): m.bx(x - w / 2, x + w / 2, y0, y1, z - w / 2, z + w / 2, band, c=cc, skip='-y+y')
        if col: m.COL(x - w / 2, x + w / 2, y0, y1, z - w / 2, z + w / 2)
def shinkabe(m, x0, x1, z, y0, y1, n, sg=1, w=.11, rails=()):
    """外壁の柱見せ(真壁)"""
    xs = [x0 + (x1 - x0) * i / n for i in range(n + 1)] if isinstance(n, int) else [x0 + q for q in n]; sk = '-z' if sg > 0 else '+z'
    for x in xs: ww = w * m.rng.uniform(.95, 1.06); cc = tuple(v * m.rng.uniform(.86, 1.08) for v in (.95, .88, .8)); m.bx(x - ww / 2, x + ww / 2, y0, y1, z - .04, z + .035 if sg > 0 else z + .04, 'beam', c=dirt(m, cc, y0, y1), skip='-y+y' + sk, bev=.008) if sg > 0 else m.bx(x - ww / 2, x + ww / 2, y0, y1, z - .035, z + .04, 'beam', c=dirt(m, cc, y0, y1), skip='-y+y' + sk, bev=.008)
    for y in rails: m.bx(x0, x1, y - .055, y + .055, z - (.02 if sg > 0 else .028), z + (.028 if sg > 0 else .02), 'beam', c=(.9, .83, .76), skip='-x+x' + sk, bev=.006)
    if m.lod is not None:
        with m.lod1():
            for x in xs: m.bx(x - w / 2, x + w / 2, y0, y1, z - .035, z + .035, 'beam', c=(.8, .74, .68), skip='-y+y' + sk + '-x+x')
            for y in rails: m.bx(x0, x1, y - .055, y + .055, z - .028, z + .028, 'beam', c=(.8, .74, .68), skip='-x+x-y+y' + sk)
def nuki(m, x0, x1, z, ys, sg=1):
    for y in ys: m.bx(x0, x1, y - .05, y + .05, z - .02, z + .022, 'beam', skip='-x+x' + ('-z' if sg > 0 else '+z'))
def downspout(m, x, z, y1, wallz=None, c=None):
    """集水器+エルボ+竪樋+つかみ金具+沓石"""
    c = c or m.__dict__.get('gutc', hexc('#6b5a4c')); z2 = wallz if wallz is not None else z; r = .030; y1 += .02; m.box(x, y1 - .05, z, .13, .13, .12, 'paint', c=c, bev=.02); m.tube([(x, y1 - .1, z), (x, y1 - .22, z)] + ([(x, y1 - .28, z + (z2 - z) * .08), (x, y1 - .5, z2 - (z2 - z) * .08), (x, y1 - .56, z2)] if abs(z2 - z) > .1 else []) + [(x, .16, z2), (x, .10, z2 + (.02 if z2 > 0 else -.02)), (x, .07, z2 + (.12 if z2 > 0 else -.12))], r, 8, 'paint', c=c)
    for y in np.arange(.5, y1 - .7, .85): m.tube([(x, y, z2), (x, y + .025, z2)], r * 1.25, 8, 'galva', c=tuple(v * .8 for v in c)); m.box(x, y + .012, z2 - (.04 if z2 > 0 else -.04), .02, .02, .08, 'galva', c=c)
    if m.lod is not None:
        with m.lod1(): m.box(x, y1 / 2, z2, .06, y1 - .3, .06, 'paint', c=c, skip='-y+y')
def ac_unit(m, x, z, ry=0, y=0, col=True):
    with m.at(x, y, z, ry):
        C0 = (.92, .90, .85); m.box(0, .37, 0, .80, .56, .28, 'metal', c=C0, skip='-y', bev=.018); m.box(0, .655, 0, .82, .02, .30, 'metal', c=(.98, .96, .9), bev=.008); m.cellq((-.38, .11, .1415), (.38, .11, .1415), (.38, .63, .1415), (-.38, .63, .1415), 'ac_front')
        for r in (.215, .12): m.tube([(-.095 + r * math.cos(t), .37 + r * math.sin(t), .155) for t in np.arange(12) * PI / 6], .0035, 3, 'rubber', c=(1.5, 1.5, 1.5), closed=True)
        [m.box(-.095, .37, .152, .44, .006, .006, 'rubber', c=(1.5, 1.5, 1.5), rz=a) for a in (0, PI / 3, -PI / 3, PI / 2)]; [m.box(q, .045, 0, .12, .09, .36, 'cblock', bev=.012) for q in (-.28, .28)]
        m.tube([(.40, .25, -.02), (.47, .25, -.03), (.52, .30, -.10), (.52, .9, -.165), (.52, 2.05, -.165), (.52, 2.12, -.22)], .032, 7, 'paint', c=(.84, .80, .70)); m.tube([(.40, .16, .05), (.5, .10, .06), (.55, .03, .16)], .011, 5, 'paint', c=(.7, .7, .68)); [m.box(.52, q, -.17, .09, .025, .05, 'galva') for q in (.95, 1.55)]
        if col: m.COLc(0, .33, 0, .8, .66, .3)
def lpg(m, x, z, ry=0, n=2):
    with m.at(x, 0, z, ry):
        m.box(0, .03, 0, .42 * n + .1, .06, .42, 'concrete', bev=.012, skip='-y')
        for i in range(n): q = (i - (n - 1) / 2) * .42; c = (.60, .62, .60); m.lathe([(.16, .06), (.175, .07), (.175, .13), (.165, .14), (.187, .19), (.187, .92), (.178, 1.00), (.14, 1.09), (.06, 1.14), (.05, 1.18), (0, 1.18)], q, 0, 0, 14, 'paint', c=c); m.lathe([(.10, 1.08), (.10, 1.30), (.094, 1.30), (.094, 1.10)], q, 0, 0, 10, 'paint', c=c); m.lathe([(.03, 1.18), (.03, 1.24), (.045, 1.25), (.045, 1.28), (0, 1.28)], q, 0, 0, 7, 'galva', c=(.8, .7, .4)); m.tube([(q, 1.22, 0), (q, 1.24, -.12), (q * .5, 1.38, -.18), (0, 1.40, -.20)], .010, 5, 'rubber', c=(1.6, .8, .5))
        m.box(0, 1.42, -.19, .16, .14, .07, 'galva', c=(.8, .82, .8), bev=.01); m.tube([(0, 1.35, -.2), (0, .3, -.205), (.42 * n / 2 + .1, .3, -.205)], .011, 5, 'galva'); m.tube([(-.42 * n / 2, .72, .02), (-.2 * n, .70, .19), (.2 * n, .70, .19), (.42 * n / 2, .72, .02)], .006, 4, 'galva', c=(.6, .6, .6)); m.COLc(0, .6, 0, .42 * n, 1.2, .38)
def meter(m, x, y, z, ry=0):
    with m.at(x, y, z, ry): m.box(0, 0, .045, .20, .32, .09, 'whitewood', c=(.6, .55, .5), skip='-z', bev=.006); m.box(0, .02, .10, .15, .22, .06, 'paint', c=(.8, .8, .78), cells={'+z': 'meter'}, skip='-z', bev=.012); m.lathe([(.062, 0), (.062, .04), (.045, .055), (0, .058)], 0, .05, .125, 12, mat='M_glass', c=(1, 1, 1), axis='z'); m.tube([(-.03, .16, .05), (-.03, 1.0, .03)], .010, 5, 'rubber', c=(1.4, 1.4, 1.4)); m.tube([(.03, .16, .05), (.03, .75, .03), (.03, .78, -.02)], .012, 5, 'galva')
def sign(m, cell, x, y, z, w, h, ry=0, d=.05, frame=None, back=False, c=None, posts_=None):
    with m.at(x, y, z, ry):
        f = frame or (.5, .46, .42); m.box(0, 0, -.004, w, h, d, 'whitewood' if h < 1 else 'metal', c=f, skip='-z' if not back else ''); m.cellq((-w / 2 + .012, -h / 2 + .012, d / 2 + .001), (w / 2 - .012, -h / 2 + .012, d / 2 + .001), (w / 2 - .012, h / 2 - .012, d / 2 + .001), (-w / 2 + .012, h / 2 - .012, d / 2 + .001), cell, c=c or (.95, .95, .95)); t = min(.05, h * .09)
        for y_ in (-h / 2, h / 2): m.box(0, y_, 0, w + t, t, d + .03, 'metal', c=(.62, .58, .54), bev=t * .2)
        for x_ in (-w / 2, w / 2): m.box(x_, 0, 0, t, h, d + .03, 'metal', c=(.62, .58, .54), bev=t * .2)
        if back: m.cellq((w / 2, -h / 2, -d / 2 - .001), (-w / 2, -h / 2, -d / 2 - .001), (-w / 2, h / 2, -d / 2 - .001), (w / 2, h / 2, -d / 2 - .001), cell)
        if m.lod is not None:
            with m.lod1(): m.cellq((-w / 2, -h / 2, d / 2 + .02), (w / 2, -h / 2, d / 2 + .02), (w / 2, h / 2, d / 2 + .02), (-w / 2, h / 2, d / 2 + .02), cell)
def signlit(m, cell, x, y, z, w, h, d=.05, lamps=(), c=(1, .86, .62), k=(.16, .95), sx=.62):
    """看板の夜の姿。lamps=看板の中心から見た灯具のx。上から照らされた明るさを頂点色で描く。lamps なしは内照"""
    c = tuple(v * 1.5 for v in c) if LITE and lamps else c; nx, ny = (1, 1) if not lamps else (12, 2) if LITE else (30, 4); X = lambda i: -w / 2 + .012 + (w - .024) * i / nx; Y = lambda j: -h / 2 + .012 + (h - .024) * j / ny
    def L(i, j): t = 1 - j / ny; v = k[0] + k[1] * min(1.05, sum(math.exp(-((X(i) - a) / (sx * (1 + .55 * t))) ** 2) for a in lamps)) * (1 - .55 * t) if lamps else k[1]; return tuple(min(1, q * v) for q in c)
    with m.lamp('night'), m.at(x, y, z): [m.cellq((X(i), Y(j), d / 2 + .012), (X(i + 1), Y(j), d / 2 + .012), (X(i + 1), Y(j + 1), d / 2 + .012), (X(i), Y(j + 1), d / 2 + .012), cell, mat='M_window', c=[L(i, j), L(i + 1, j), L(i + 1, j + 1), L(i, j + 1)], sub=(i / nx, j / ny, (i + 1) / nx, (j + 1) / ny)) for i in range(nx) for j in range(ny)]
def foundation(m, x0, x1, z0, z1, h=.35, band='concrete', c=None):
    """基礎: 立上り+床下換気口+犬走り"""
    cc = dirt(m, c or (.95, .95, .93), 0, h * 1.3, 1.0); e = .035
    for (a, b, l, ry) in ((x0 - e, z1 + e, x1 - x0 + 2 * e, 0), (x1 + e, z1 + e, z1 - z0 + 2 * e, PI / 2), (x1 + e, z0 - e, x1 - x0 + 2 * e, PI), (x0 - e, z0 - e, z1 - z0 + 2 * e, -PI / 2)):
        with m.at(a, 0, b, ry):
            of = (float(m.rng.uniform(0, 8)), 0)
            for lod in ((0, 1) if m.lod is not None else (0,)):
                with (m.lod1() if lod else m.at()): grid(m, 0, l, 0, h, 0, band, cc, off=of, ys=(h * .4,), dx=1.0 if not lod else 4)
            m.poly([(0, h, 0), (l, h, 0), (l, h, -.09), (0, h, -.09)], band, c=c)
            if h > .27 and band in ('concrete', 'mortar'):
                for i in range(int(l / 2.6)): xx = (i + .5) * l / int(l / 2.6); m.bx(xx - .19, xx + .19, h * .38, h * .38 + .13, -.04, .008, 'galva', c=(.45, .45, .45), skip='-z'); [m.bx(xx - .17 + j * .042, xx - .155 + j * .042, h * .4, h * .38 + .12, .006, .014, 'galva', c=(.8, .8, .8), skip='-z') for j in range(9)]
def inubashiri(m, x0, x1, z0, z1, w=.6, c=None, h=.07):
    """犬走り(軒下のコンクリ帯)。踏んでも引っかからない高さ"""
    cc = lambda p: tuple(V(c or (.98, .96, .92)) * (.82 + .3 * vn(p[0] * 1.5, 0, p[2] * 1.5)))
    for a, b, d, e in ((x0 - w, x1 + w, z1, z1 + w), (x0 - w, x1 + w, z0 - w, z0), (x0 - w, x0, z0, z1), (x1, x1 + w, z0, z1)):
        q_ = 5 if LITE else 1.3; nx, nz = max(1, int((b - a) / q_)), max(1, int((e - d) / q_))
        for i in range(nx):
            for j in range(nz): X0, X1, Z0, Z1 = lerp(a, b, i / nx), lerp(a, b, (i + 1) / nx), lerp(d, e, j / nz), lerp(d, e, (j + 1) / nz); m.poly([(X0, h, Z1), (X1, h, Z1), (X1, h, Z0), (X0, h, Z0)], 'concrete', u=(1, 0, 0) if b - a > e - d else (0, 0, 1), c=cc, off=(.7, .1))
        m.bx(a, b, -.05, h, d, e, 'concrete', skip='-y+y', c=(.8, .77, .72))
def tobukuro(m, x0, x1, y0, y1, z, band='tateita', c=(.8, .74, .68)):
    """戸袋+雨戸の端"""
    m.bx(x0, x1, y0, y1, z + .0, z + .15, band, c=c, skip='-z'); [m.bx(x - .025, x + .025, y0 - .02, y1 + .02, z, z + .175, 'beam', c=(.8, .74, .68), skip='-z', bev=.006) for x in (x0, x1)]; [m.bx(x0 - .04, x1 + .04, y - .02, y + .025, z, z + .19, 'beam', c=(.8, .74, .68), skip='-z', bev=.006) for y in (y0, y1)]; m.poly([(x0 - .06, y1 + .05, z + .23), (x1 + .06, y1 + .05, z + .23), (x1 + .06, y1 + .10, z), (x0 - .06, y1 + .10, z)], 'metal', c=(.6, .58, .55))
    if m.lod is not None:
        with m.lod1(): m.bx(x0, x1, y0, y1, z, z + .15, band, c=c, skip='-z')
def engawa(m, x0, x1, y, z, d=.6, c=(.82, .76, .7), n=None, step=None):
    """濡れ縁: 板1枚ずつ(少し反る)+束+束石"""
    k = max(3, int(d / .105)); w = d / k
    for i in range(k): m.box((x0 + x1) / 2, y - .015 + m.rng.uniform(-.003, .003), z + w * (i + .5), x1 - x0 + m.rng.uniform(-.02, .02), .03, w - .008, 'wplank', c=tuple(v * m.rng.uniform(.82, 1.12) for v in c), bev=.004, rx=m.rng.uniform(-.02, .02))
    m.bx(x0 + .03, x1 - .03, y - .12, y - .03, z + d - .1, z + d - .03, 'beam', c=(.8, .74, .68), bev=.005); np_ = n or max(2, int((x1 - x0) / 1.4) + 1); posts(m, np.linspace(x0 + .12, x1 - .12, np_), z + d - .07, 0, y - .1, .085, c=(.85, .8, .74))
    if m.lod is not None:
        with m.lod1(): m.bx(x0, x1, y - .06, y, z, z + d, 'wplank', c=c, skip='-z')
def dodai(m, x0, x1, z0, z1, y, h=.1, c=(.78, .72, .66)):
    """土台(基礎の上の横材)"""
    for a, b, d, e in ((x0 - .02, x1 + .02, z1 - .05, z1 + .03), (x0 - .02, x1 + .02, z0 - .03, z0 + .05), (x0 - .03, x0 + .05, z0, z1), (x1 - .05, x1 + .03, z0, z1)): m.bx(a, b, y - .01, y + h, d, e, 'beam', c=c, bev=.006, skip='-y')
def corners(m, x0, x1, z0, z1, y0, y1, w=.1, band='beam', c=(.85, .8, .74)):
    for x in (x0, x1):
        for z in (z0, z1): m.bx(x - w / 2 - .0, x + w / 2, y0, y1, z - w / 2, z + w / 2, band, c=c, bev=.008, skip='-y+y')
        if m.lod is not None:
            with m.lod1(): [m.bx(x - w / 2, x + w / 2, y0, y1, z - w / 2, z + w / 2, band, c=c, skip='-y+y') for z in (z0, z1)]
def antenna(m, x, y, z, ry=0.4, h=1.9):
    m.tube([(x, y, z), (x, y + h, z)], .016, 6, 'galva'); [m.tube([(x, y + h * .5, z), (x + a, y - .1, z + b)], .003, 3, 'galva') for a, b in ((.7, .5), (-.7, .5), (0, -.8))]
    with m.at(x, y + h - .1, z, ry): m.tube([(-.6, 0, 0), (.6, 0, 0)], .010, 5, 'galva'); [m.tube([(-.55 + i * .16, 0, -.22 + i * .012), (-.55 + i * .16, 0, .22 - i * .012)], .005, 4, 'galva') for i in range(8)]
def cable(m, a, b, sag=.15, r=.008): m.tube([lerp(V(a), V(b), t) - V(0, sag * 4 * t * (1 - t), 0) for t in np.linspace(0, 1, 7)], r, 4, 'rubber', caps=False)
def pot(m, x, z, r=.15, h=.22, c=(.62, .34, .24), plant=True, y=0):
    m.lathe([(0, 0), (r * .66, 0), (r * .94, h * .82), (r * 1.06, h * .84), (r * 1.06, h), (r * .92, h), (r * .9, h * .88), (0, h * .86)], x, y, z, 12, 'mortar', c=c)
    if plant: shrub(m, x, y + h * .85, z, r * 1.5, h * 1.7)
def shrub(m, x, y, z, w, h, c=(.16, .27, .10), n=26, seed=None):
    """鉢の草: 折れた葉を放射状に"""
    m.stamp(('shrub', n // 4, *(round(v, 1) for v in c), int(m.rng.integers(0, 2))), lambda q: _shrub(q, 0, 0, 0, .7, 1, c, n), x, y, z, m.rng.uniform(0, 6.28), sc=(w / .7, h, w / .7))
def _shrub(m, x, y, z, w, h, c, n):
    r = m.rng; n = max(5, n // 5) if LITE else n
    for i in range(n):
        a = r.uniform(0, 6.283); l = h * r.uniform(.55, 1.1); d = V(math.cos(a), 0, math.sin(a)); s = V(-d[2], 0, d[0]); o = V(x, y, z) + d * w * r.uniform(0, .3); t = r.uniform(.7, 1.35); k = tuple(v * t for v in c); bw = l * r.uniform(.08, .14); p1 = o + V(0, l * .6, 0) + d * w * .45; p2 = o + V(0, l * r.uniform(.55, .95), 0) + d * w * r.uniform(.8, 1.2); q = [o - s * bw * .3, o + s * bw * .3, p1 + s * bw, p1 - s * bw]; m.plain(q, 'M_plastic', k); m.plain(q[::-1], 'M_plastic', k); q = [p1 - s * bw, p1 + s * bw, p2]; m.plain(q, 'M_plastic', tuple(v * 1.2 for v in k)); m.plain(q[::-1], 'M_plastic', k)
def bucket(m, x, z, c=(.25, .45, .65), y=0): m.lathe([(0, .01), (.10, 0), (.13, .22), (.14, .22), (.14, .235), (.125, .235), (.10, .02), (0, .02)], x, y, z, 12, mat='M_plastic', c=c); m.tube([(x - .13, y + .22, z), (x - .10, y + .30, z + .05), (x + .10, y + .30, z + .05), (x + .13, y + .22, z)], .004, 4, 'galva')
def broom(m, x, z, y=0, rz=.12, rx=-.12):
    with m.at(x, y, z, 0, rx, rz): m.tube([(0, .25, 0), (0, 1.45, 0)], .012, 6, 'whitewood', c=(.9, .8, .6)); m.lathe([(.075, 0), (.05, .2), (.02, .34)], 0, 0, 0, 9, 'straw')
def _jt(q, c, a=.72, b=1.02): t = q.uniform(a, b); return tuple(v * t for v in c)
def woodpile(m, x0, x1, z0, z1, y0, h, r=.055):
    """薪の山(小口が見える)"""
    r *= 2 if LITE else 1; q = m.rng; y = y0 + r; row = 0
    while y < y0 + h:
        x = x0 + r + (row % 2) * r
        while x < x1 - r * .5: rr = r * q.uniform(.75, 1.12); a = q.uniform(-.03, .03); m.tube([(x, y, z0 + a), (x + q.uniform(-.02, .02), y, z1 + a)], rr, int(q.integers(4, 7)), 'beam', c=_jt(q, (.98, .90, .80)), capc='woodend' if 'woodend' in DL else None); x += r * 2.05
        y += r * 1.75; row += 1
def lodbox(m, *a, **k):
    if m.lod is not None:
        with m.lod1(): m.bx(*a, **k)

# ---------------------------------------------------------------- 床・天井・小屋組
def floor(m, x0, x1, z0, z1, y, band, c=None, step=.8, f=None, u=(1, 0, 0), off=(0, 0), lod=False):
    """床: 頂点ごとに汚れ・擦れを持つ格子。f(p)->倍率"""
    step *= 2.6 if LITE else 1; nx, nz = max(1, int(round((x1 - x0) / step))), max(1, int(round((z1 - z0) / step))); c = V(c or (1, 1, 1)); cc = lambda p: tuple(c * (.86 + .24 * vn(p[0] * 1.1 + 3, 1.7, p[2] * 1.1)) * (f(p) if f else 1))
    for lo in ((0, 1) if lod and m.lod is not None else (0,)):
        with (m.lod1() if lo else m.at()):
            a, b = (1, 1) if lo else (nx, nz)
            for i in range(a):
                for j in range(b): X0, X1, Z0, Z1 = lerp(x0, x1, i / a), lerp(x0, x1, (i + 1) / a), lerp(z0, z1, j / b), lerp(z0, z1, (j + 1) / b); m.poly([(X0, y, Z1), (X1, y, Z1), (X1, y, Z0), (X0, y, Z0)], band, u=u, c=cc, off=off)
def tatami1(m, x0, x1, z0, z1, y, c=(1, .98, .92), along='x', heri=(.20, .27, .17)):
    """畳1枚: 縁の布つき。隙間は下の暗い面が覗く"""
    e = .0025; y += m.rng.uniform(-.0015, .0025); k = m.rng.uniform(.90, 1.06); cc = lambda p: tuple(V(c) * k * (.90 + .18 * vn(p[0] * 1.3, 4.2, p[2] * 1.3))); x0 += e; x1 -= e; z0 += e; z1 -= e; h = .032; of = (float(m.rng.uniform(0, 8)), 0); nx = 2 if along == 'x' else 1; nz = 3 - nx; nx, nz = (1, 1) if LITE else (nx, nz)
    for i in range(nx):
        for j in range(nz): X0, X1, Z0, Z1 = lerp(x0, x1, i / nx), lerp(x0, x1, (i + 1) / nx), lerp(z0, z1, j / nz), lerp(z0, z1, (j + 1) / nz); m.poly([(X0, y, Z1), (X1, y, Z1), (X1, y, Z0), (X0, y, Z0)], 'tatami', u=(1, 0, 0) if along == 'x' else (0, 0, 1), c=cc, off=of)
    hc = tuple(v * k for v in heri); yy = y + .0022
    if along == 'x': [m.cellq((x0, yy, b), (x1, yy, b), (x1, yy, a), (x0, yy, a), 'cloth_green', c=hc, sub=(0, 0, 1, .12)) for a, b in ((z0, z0 + h), (z1 - h, z1))]
    else: [m.cellq((a, yy, z1), (b, yy, z1), (b, yy, z0), (a, yy, z0), 'cloth_green', c=hc, sub=(0, 0, .12, 1)) for a, b in ((x0, x0 + h), (x1 - h, x1))]
def tatami_room(m, x0, x1, z0, z1, y, c=(1, .98, .92)):
    """奥行きに合わせ、縦敷き・横敷き・縦敷きの3段で敷く"""
    m.plain([(x0, y - .006, z1), (x1, y - .006, z1), (x1, y - .006, z0), (x0, y - .006, z0)], 'M_plastic', (.05, .045, .03)); W, D = x1 - x0, z1 - z0; n = max(1, int(round(W / .91))); w = W / n; l = w * 2; a = (D - w) / 2 if D > l * 1.6 else 0; r = [(z0, z0 + a, 0), (z0 + a, z1 - a, 1), (z1 - a, z1, 0)] if a else [(z0 + D * i / max(1, round(D / w)), z0 + D * (i + 1) / max(1, round(D / w)), 1) for i in range(max(1, round(D / w)))]
    for za, zb, hz in r:
        if hz:
            i = 0
            while i < n: k = 2 if i + 2 <= n else 1; tatami1(m, x0 + w * i, x0 + w * (i + k), za, zb, y, c, 'x'); i += k
        else: [tatami1(m, x0 + w * i, x0 + w * (i + 1), za, zb, y, c, 'z') for i in range(n)]
def ceiling(m, x0, x1, z0, z1, y, c=(.72, .60, .50), pitch=.455, along='x', bc=None):
    """竿縁天井: 杉板+細い竿"""
    m.poly([(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], 'wplank', u=(0, 0, 1) if along == 'x' else (1, 0, 0), c=c); bc = bc or tuple(v * .8 for v in c); L = (z1 - z0) if along == 'x' else (x1 - x0); n = max(1, int(round(L / pitch / (2 if LITE else 1))))
    for i in range(1, n):
        if along == 'x': z = z0 + L * i / n; m.bx(x0, x1, y - .032, y, z - .014, z + .014, 'beam', c=bc, skip='+y-x+x')
        else: x = x0 + L * i / n; m.bx(x - .014, x + .014, y - .032, y, z0, z1, 'beam', c=bc, skip='+y-z+z')
def logbeam(m, a, b, r=.15, bow=.10, c=(.55, .46, .38), n=10, seg=7, seed=0):
    """曲がった丸太梁(手斧目の太鼓落とし)"""
    a, b = V(a), V(b); g = np.random.default_rng(seed * 13 + 5); ph = g.uniform(0, 6); P = [lerp(a, b, t) + V(0, bow * math.sin(PI * t) + .02 * math.sin(t * 9 + ph), .025 * math.sin(t * 5 + ph)) for t in np.linspace(0, 1, seg + 1)]; R = [r * (1.08 - .2 * t + .05 * math.sin(t * 11 + ph)) for t in np.linspace(0, 1, seg + 1)]; m.tube(P, R, n, 'beam', c=c, sq=1.1)
def fusuma(m, a, b, z, y0, y1, openr=0.0, cell='fusuma', c=(1, 1, 1), rail=True):
    """引き違いの襖2枚(縁の厚みつき)。openr=右の戸を左へ引いた量"""
    w = (b - a) / 2 + .015
    for k, (x0, zz, u0) in enumerate(((a, z + .010, 0), (b - w - openr, z + .032, .5))):
        x1 = x0 + w; m.cellq((x0, y0, zz), (x1, y0, zz), (x1, y1, zz), (x0, y1, zz), cell, sub=(u0, 0, u0 + .5, 1), c=c); lc = (.16, .11, .09); [m.bx(p, q, r, s, zz - .012, zz + .006, mat='M_paint', c=lc, skip='-z') for p, q, r, s in ((x0, x0 + .018, y0, y1), (x1 - .018, x1, y0, y1), (x0 + .018, x1 - .018, y0, y0 + .02), (x0 + .018, x1 - .018, y1 - .02, y1))]
    if rail: m.bx(a - .04, b + .04, y1, y1 + .10, z - .005, z + .055, 'beam', c=(.85, .76, .68), bev=.005, skip='-z'); m.bx(a - .02, b + .02, y0 - .004, y0 + .008, z, z + .05, 'whitewood', c=(.8, .7, .6), skip='-z-y')
def ranma(m, L, h, c=(.80, .70, .62), pitch=.055, t=.03):
    """筬欄間(原点=左下、Z中心)。細い組子が抜ける"""
    [m.bx(p, q, r, s, -t / 2, t / 2, 'beam', c=c) for p, q, r, s in ((0, .03, 0, h), (L - .03, L, 0, h), (.03, L - .03, 0, .025), (.03, L - .03, h - .025, h))]; n = int((L - .06) / pitch)
    for i in range(1, n): x = .03 + (L - .06) * i / n; m.bx(x - .005, x + .005, .025, h - .025, -.006, .006, 'whitewood', c=c, skip='-y+y')
    [m.bx(.03, L - .03, h * q - .005, h * q + .005, -.009, .009, 'whitewood', c=c, skip='-x+x') for q in (.36, .64)]
def sudare(m, x0, x1, y0, y1, z, c=(.85, .74, .50), roll=.05):
    """巻きかけのすだれ"""
    w = x1 - x0; k = max(1, int(round(w / .9)))
    for s in (1, -1):
        q = [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)]; q = q if s > 0 else [q[1], q[0], q[3], q[2]]; m.poly(q, 'straw', u=(1, 0, 0), c=c)
    n = int((y1 - y0) / (.25 if LITE else .05)); [m.bx(x0, x1, y0 + (y1 - y0) * i / n - .004, y0 + (y1 - y0) * i / n + .004, z - .005, z + .005, 'straw', c=tuple(v * (.75 + .5 * _h(i, 3)) for v in c), skip='-x+x') for i in range(n)]; m.tube([(x0, y0 - roll * .5, z), (x1, y0 - roll * .5, z)], roll, 9, 'straw', c=c); m.bx(x0, x1, y1, y1 + .03, z - .012, z + .012, 'whitewood', c=c)
    for i in range(k + 1): x = lerp(x0 + .06, x1 - .06, i / k); m.bx(x - .012, x + .012, y0 - roll, y1, z - .007, z + .007, mat='M_plastic', c=(.35, .12, .10), skip='-y+y')
# ---------------------------------------------------------------- 回転体(写真ベースの帯を正立で巻く)
def revolve(m, prof, n=32, band='plaster', c=None, x=0, y=0, z=0, mat=None, smooth=True, a0=0, seam=PI):
    """prof=[(半径,高さ)…]下から。u=周長、v=断面に沿う長さ(帯の高さで折り返し)。c は世界座標の関数でもよい"""
    b = TL[band]; W_ = b['W']; mt = mat or b['mat']; g = m.gid() if smooth else 0; rr = max(r for r, _ in prof); circ = 2 * PI * rr; k = circ / PER; k = max(1, round(k * n / PER * 4) / (n / PER * 4)) if False else k; cc = lambda p: (c(p) if callable(c) else (c or m.tint)); t = 0
    ang = [a0 + seam + 2 * PI * i / n for i in range(n + 1)]
    for (r0, y0), (r1, y1) in zip(prof[:-1], prof[1:]):
        L = math.hypot(r1 - r0, y1 - y0)
        if L < 1e-6: continue
        s = 0
        while s < L - 1e-6:      # 帯の高さをまたがないように分ける
            e = min(L, s + b['m'] - (t % b['m'])); v0, v1 = (t % b['m']) / b['m'], ((t % b['m']) + (e - s)) / b['m']; Vv = lambda v: 1 - (b['y'] + b['h'] * (1 - v)) / W_; ra, rb, ya, yb = lerp(r0, r1, s / L), lerp(r0, r1, e / L), lerp(y0, y1, s / L), lerp(y0, y1, e / L); F = lambda r, yy, q: (x + r * math.sin(q), y + yy, z + r * math.cos(q))
            for i in range(n):
                q0, q1 = ang[i], ang[i + 1]; u0, u1 = i / n * k, (i + 1) / n * k; f = math.floor(u0 + 1e-6); u0 -= f; u1 = min(1, u1 - f); pts = [F(ra, ya, q0), F(ra, ya, q1), F(rb, yb, q1), F(rb, yb, q0)]; uv = [(u0, Vv(v0)), (u1, Vv(v0)), (u1, Vv(v1)), (u0, Vv(v1))]
                if rb < 1e-5: pts = pts[:3]; uv = [uv[0], uv[1], ((u0 + u1) / 2, Vv(v1))]
                elif ra < 1e-5: pts = [pts[0], pts[2], pts[3]]; uv = [((u0 + u1) / 2, Vv(v0)), uv[2], uv[3]]
                m.face(pts, uv, mt, g, [cc(m.X(p)) for p in pts])
            t += e - s; s = e
# ---------------------------------------------------------------- 外まわりの小さな設備と傷み
def side(m, s, x0, x1, z0, z1):
    """外壁の局所座標へ(外から見て左→右、z=0が壁面)。s: f=正面 r=右 b=裏 l=左"""
    return m.at(*{'f': (x0, 0, z1, 0), 'r': (x1, 0, z1, PI / 2), 'b': (x1, 0, z0, PI), 'l': (x0, 0, z0, -PI / 2)}[s])
def blob(m, x, y, w, h, z, band, c, n=11, k=.28, seed=0, mat=None, rim=None):
    """不定形の面(漆喰の剥がれ・継ぎ当て・しみ)。rim=縁の色を与えると剥がれ口の段を付ける"""
    r = np.random.default_rng(seed + int(abs(x * 97 + y * 31) * 10)); n = max(n, 36); f = r.uniform(0, 6.28, 4); R_ = lambda t: 1 - k * (.5 + .22 * math.sin(2 * t + f[0]) + .20 * math.sin(3 * t + f[1]) + .16 * math.sin(5 * t + f[2]) + .12 * math.sin(9 * t + f[3])) - .05 * k * r.random(); q = [(x + w / 2 * rr * math.cos(t), y + h / 2 * rr * math.sin(t), z) for t in np.arange(n) * 2 * PI / n for rr in (R_(t),)]; m.poly(q, band, c=c, off=(r.uniform(0, 3), r.uniform(0, 1)), **({'mat': mat} if mat else {}))
    if rim:
        o = [(x + (p[0] - x) * 1.05, y + (p[1] - y) * 1.05, z + .007) for p in q]
        for i in range(n): j = (i + 1) % n; m.poly([q[i], o[i], o[j], q[j]][::-1], 'plaster', c=rim)
def crack(m, x, y, L, z=.003, a=-PI / 2, seed=0, c=(.30, .28, .25), w=.004, fill=False):
    """ひび割れ(枝1本)。fill=補修の筋"""
    r = np.random.default_rng(seed + 5); 
    def run(x, y, L, a, w):
        P = [(x, y)]; n = max(3, int(L / .13)); aa = a
        for i in range(n): aa = a + r.uniform(-.75, .75); P.append((P[-1][0] + math.cos(aa) * L / n, P[-1][1] + math.sin(aa) * L / n))
        for i in range(n):
            (p, q), (s, t) = P[i], P[i + 1]; d = math.hypot(s - p, t - q); nx, ny = -(t - q) / d, (s - p) / d; w0, w1 = w * (1 - i / n * .75), w * (1 - (i + 1) / n * .75); m.poly([(p - nx * w0, q - ny * w0, z), (s - nx * w1, t - ny * w1, z), (s + nx * w1, t + ny * w1, z), (p + nx * w0, q + ny * w0, z)][::-1], 'plaster' if fill else 'rubber', c=c)
        return P
    P = run(x, y, L, a, w); k = len(P) // 2; run(*P[k], L * .45, a + r.choice([-1, 1]) * .9, w * .7)
def tinpatch(m, x0, x1, y0, y1, z=.012, c=(.62, .60, .56), nails=True, band='tin', rz=0):
    """トタンの継ぎ当て: 浮きと釘"""
    with m.at((x0 + x1) / 2, (y0 + y1) / 2, z, 0, 0, rz):
        w, h = (x1 - x0) / 2, (y1 - y0) / 2; m.bx(-w, w, -h, h, 0, .012, band, c=c, skip='-z')
        if nails: [m.box(a * (w - .04), b * (h - .05), .015, .016, .016, .008, 'galva', c=(.45, .36, .3)) for a in (-1, 1) for b in (-1, 0, 1)]
def hisashi(m, x0, x1, y, z=0, d=.42, band='tin', c=(.62, .60, .57), drop=.12):
    """窓の霧除け: 薄い板金+腕木"""
    t = .022; q = [(x0, y, z), (x1, y, z), (x1, y - drop, z + d), (x0, y - drop, z + d)]; m.poly([q[3], q[2], q[1], q[0]], band, u=(1, 0, 0), c=c); m.poly([(p[0], p[1] - t, p[2]) for p in q], 'beam', c=(.62, .58, .52)); m.poly([(x0, y - drop - t, z + d), (x1, y - drop - t, z + d), (x1, y - drop, z + d), (x0, y - drop, z + d)], 'metal', c=c)
    for s, x in ((-1, x0), (1, x1)): e = [(x, y - drop - t, z + d), (x, y - drop, z + d), (x, y, z), (x, y - t, z)]; m.poly(e if s < 0 else e[::-1], 'metal', c=c)
    for x in np.linspace(x0 + .12, x1 - .12, max(2, int((x1 - x0) / .9) + 1)): m.box(x, y - drop * .55 - t - .022, z + d * .45, .035, .04, d * .86, 'beam', c=(.72, .66, .6), rx=math.atan2(drop, d))
    if m.lod is not None:
        with m.lod1(): m.poly([q[3], q[2], q[1], q[0]], band, u=(1, 0, 0), c=c); m.poly(q, 'beam', c=(.4, .37, .33))
def kyutoki(m, x, y, z=0, c=(.86, .85, .80)):
    """ガス給湯器: 前板・排気口・配管(壁の局所座標)"""
    m.box(x, y, z + .10, .36, .58, .20, 'metal', c=c, bev=.014); m.bx(x - .10, x + .10, y + .12, y + .22, z + .198, z + .206, mat='M_plastic', c=(.10, .10, .10), skip='-z'); [m.box(x, y + .13 + i * .022, z + .206, .19, .006, .008, 'galva') for i in range(5)]; m.box(x, y - .22, z + .202, .30, .006, .004, mat='M_plastic', c=(.3, .3, .3))
    for i, (dx, c2, r) in enumerate(((-.12, (.82, .78, .66), .017), (-.05, (.82, .78, .66), .017), (.03, (.62, .60, .56), .010), (.11, (.45, .45, .44), .008))): m.tube([(x + dx, y - .29, z + .10), (x + dx, y - .55, z + .10), (x + dx, y - .62, z + .04 + .01 * i), (x + dx, .10, z + .04)], r, 6, 'paint', c=c2)
def faucet(m, x, z, ry=0, bk=True):
    """立水栓: 角柱・蛇口・受け皿"""
    with m.at(x, 0, z, ry):
        m.box(0, .42, 0, .12, .84, .12, 'granite', c=(1.05, 1.02, .98), bev=.012, skip='-y'); m.tube([(0, .72, .06), (0, .72, .13), (0, .70, .16), (0, .64, .165)], .013, 7, 'galva', c=(1.0, .82, .45)); m.tube([(-.035, .775, .115), (.035, .775, .115)], .007, 5, 'galva', c=(1.0, .82, .45)); m.tube([(0, .73, .115), (0, .775, .115)], .007, 5, 'galva', c=(1.0, .82, .45))
        for a, b, d, e in ((-.26, .26, .52, .58), (-.26, .26, .06, .10), (-.26, -.21, .10, .52), (.21, .26, .10, .52)): m.bx(a, b, 0, .13, d, e, 'concrete', c=(.86, .84, .80), bev=.01, skip='-y')
        m.poly([(-.21, .04, .52), (.21, .04, .52), (.21, .04, .10), (-.21, .04, .10)], 'concrete', c=(.42, .46, .40)); bucket(m, .06, .30, (.18, .36, .62), .04) if bk else None; m.COLc(0, .4, .2, .5, .8, .6)
def parabola(m, x, y, z, ry=0):
    """衛星アンテナ"""
    with m.at(x, y, z, ry):
        m.tube([(0, 0, -.20), (0, 0, -.06), (0, .12, -.04)], .016, 6, 'galva')
        with m.at(0, .16, 0, 0, -.75): m.lathe([(0, 0), (.09, .008), (.17, .032), (.225, .062), (.232, .062), (.172, .022), (.09, -.004), (0, -.012)], 0, 0, 0, 18, mat='M_paint', c=(.88, .88, .86), axis='z'); m.tube([(0, -.21, .05), (0, -.13, .26)], .008, 5, 'galva'); m.box(0, -.11, .27, .045, .06, .07, mat='M_plastic', c=(.80, .80, .78), bev=.01)
def shutotsu(m, x, z, h, c=(.55, .53, .48)):
    """便所の臭突: 塩ビ管+回る頭"""
    m.tube([(x, 0, z), (x, h, z)], .048, 9, 'paint', c=c); m.lathe([(.05, 0), (.075, .02), (.105, .08), (.11, .13), (.085, .19), (.03, .22), (0, .225)], x, h, z, 14, mat='M_paint', c=(.42, .50, .50)); [m.box(x + .10 * math.sin(a), h + .115, z + .10 * math.cos(a), .012, .13, .03, mat='M_paint', c=(.30, .37, .38), ry=a + .6) for a in np.arange(10) * PI / 5]; m.box(x, h * .55, z, .13, .03, .13, 'galva')
def hood(m, x, y, z=0, s=.26):
    """換気扇の屋外フード"""
    q = [(-s / 2, s / 2, 0), (s / 2, s / 2, 0), (s / 2, -s * .2, s * .62), (-s / 2, -s * .2, s * .62)]; T = [(x + a, y + b, z + c_) for a, b, c_ in q]; m.poly([T[3], T[2], T[1], T[0]], 'galva', c=(.80, .80, .76)); m.poly([T[3], (x - s / 2, y - s * .5, z + s * .62), (x + s / 2, y - s * .5, z + s * .62), T[2]], 'galva', c=(.72, .70, .66)); [m.poly([(x + e * s / 2, y - s * .5, z), (x + e * s / 2, y - s * .5, z + s * .62), (x + e * s / 2, y - s * .2, z + s * .62), (x + e * s / 2, y + s / 2, z)][::e], 'galva', c=(.68, .66, .62)) for e in (1, -1)]; m.poly([(x - s / 2, y - s * .5, z), (x + s / 2, y - s * .5, z), (x + s / 2, y - s * .5, z + s * .62), (x - s / 2, y - s * .5, z + s * .62)], mat='M_plastic', band='rubber', c=(.05, .05, .05)) if False else m.plain([(x - s / 2, y - s * .48, z), (x + s / 2, y - s * .48, z), (x + s / 2, y - s * .48, z + s * .6), (x - s / 2, y - s * .48, z + s * .6)], 'M_plastic', (.05, .05, .05))
def postbox(m, x, y, z=0, c=(.62, .10, .07)):
    """壁付けの郵便受け"""
    m.box(x, y, z + .06, .30, .34, .12, 'paint', c=c, bev=.012); m.box(x, y + .11, z + .125, .24, .035, .012, 'galva', c=(.8, .8, .78)); m.box(x, y - .05, z + .124, .20, .16, .006, 'paint', c=tuple(v * .82 for v in c)); m.box(x, y + .182, z + .065, .33, .015, .15, 'paint', c=tuple(v * .9 for v in c), rx=.10)
def genkanset(m, x, y, z=0, cell='sg_hyosatsu2', lamp=True):
    """表札・呼び鈴・玄関灯(壁の局所座標、x=中心)"""
    m.box(x, y, z + .012, .125, .30, .024, 'whitewood', c=(.9, .82, .7), bev=.004); m.cellq((x - .055, y - .14, z + .026), (x + .055, y - .14, z + .026), (x + .055, y + .14, z + .026), (x - .055, y + .14, z + .026), cell); m.box(x, y - .34, z + .015, .07, .11, .03, mat='M_plastic', c=(.78, .76, .70), bev=.006); m.lathe([(.013, 0), (.012, .008), (0, .010)], x, y - .36, z + .030, 9, mat='M_plastic', c=(.25, .24, .22), axis='z')
    if lamp: m.box(x, y + .50, z + .02, .10, .14, .04, 'galva', c=(.42, .38, .34), bev=.006); m.lathe([(.045, 0), (.075, .02), (.08, .11), (.06, .15), (0, .16)], x, y + .38, z + .10, 12, mat='M_glass', c=(1, .97, .88)); m.lathe([(.082, .15), (.05, .18), (0, .185)], x, y + .38, z + .10, 12, 'galva', c=(.42, .38, .34)); m.sphere(x, y + .455, z + .10, .032, 8, 6, mat='M_plastic', c=(1, .96, .84))
def futon_hang(m, x, y, z, w=1.0, l=.85, cell='fab_futon', c=(1, 1, 1), t=.055, seed=0):
    """手すりに干した布団(厚み・縁・垂れ)。手すりはX方向、(x,y,z)=上端中央"""
    r = np.random.default_rng(seed + 3); n = 8; g = m.gid()
    pr = lambda q: [(-l * .86, .045 + .05), (-l * .5, .05 + .03 * math.sin(q * 5)), (-.12, .05), (.0, .052), (.030, .0)]
    X = [x - w / 2 + w * i / n for i in range(n + 1)]; ph = r.uniform(0, 6)
    for s in (1, -1):
        L_ = l if s > 0 else l * .8; F = [[(xx, y + yy, z + s * (zz + .018 * math.sin(i * 1.6 + ph) * (-yy / l))) for i, xx in enumerate(X)] for yy, zz in ((-L_ + r.uniform(-.02, .02), .085), (-L_ * .55, .095), (-.14, .080), (-.02, .062), (.035, .0))]
        for j in range(4):
            v0, v1 = j / 8, (j + 1) / 8
            for i in range(n): q = (F[j][i], F[j][i + 1], F[j + 1][i + 1], F[j + 1][i]); sb = (i / n, v0 if s > 0 else 1 - v0, (i + 1) / n, v1 if s > 0 else 1 - v1); m.cellq(*(q if s > 0 else (q[1], q[0], q[3], q[2])), cell, sub=sb, c=c, smooth=g)
        B = [(xx, F[0][i][1], z + s * .02) for i, xx in enumerate(X)]; [m.plain([B[i], B[i + 1], F[0][i + 1], F[0][i]][::(1 if s > 0 else -1)], 'M_plastic', (.75, .72, .66)) for i in range(n)]
        for i in (0, n): e = [(X[i], F[0][i][1], z + s * .02)] + [f[i] for f in F] + [(X[i], y - .03, z + s * .015)]; e = e if (s > 0) == (i == 0) else e[::-1]; m.plain(e, 'M_plastic', (.75, .72, .66))
def tesuri(m, x0, x1, y, z, h=.72, band='beam', c=(.80, .72, .64), step=.16, ends=0):
    """二階の木の手すり: 笠木・貫・縦格子・持ち送り"""
    m.bx(x0, x1, y + h - .03, y + h + .03, z - .035, z + .035, band, c=c, bev=.008); m.bx(x0, x1, y + .06, y + .10, z - .02, z + .02, band, c=c, skip='-x+x'); m.bx(x0, x1, y + h - .16, y + h - .13, z - .015, z + .015, band, c=c, skip='-x+x')
    for x in np.arange(x0 + .1, x1 - .05, step): m.bx(x - .010, x + .010, y + .10, y + h - .16, z - .010, z + .010, band, c=c, skip='-y+y')
    for x in np.linspace(x0 + .04, x1 - .04, max(2, int((x1 - x0) / 1.8) + 1)): m.bx(x - .035, x + .035, y - .06, y + h - .03, z - .035, z + .035, band, c=c, skip='+y', bev=.006)
    if ends: [m.bx(x - .02, x + .02, yy - .02, yy + .02, z - ends, z, band, c=c, skip='-z+z') for x in (x0 + .04, x1 - .04) for yy in (y + h - .02, y + .08)]
    if m.lod is not None:
        with m.lod1(): m.bx(x0, x1, y + h - .05, y + h + .03, z - .03, z + .03, band, c=c, skip='-z'); m.bx(x0, x1, y + .04, y + .12, z - .02, z + .02, band, c=c, skip='-z')
def porch(m, xc, z1, w=2.3, d=1.35, y=2.42, pitch=.46, c=None, col=True, wallband='plaster', wt=None, side_=.32, over=.0, step=True, pw_=.12, back=.9):
    """玄関の妻入り庇(切妻)。奥は主屋根の下へ差し込む"""
    m_k = m.__dict__.get('kstep', .30); D = d + back; cz = z1 + d - D / 2
    gable_roof(m, xc, cz, w, D, y, pitch, side_, .30, c=c, axis='z', wallband=wallband, wtint=wt, rafters=0, gutter=False, rh=.15, oni=True)
    m.bx(xc - w / 2 - .02, xc + w / 2 + .02, y - .16, y + .02, z1 + d - .14, z1 + d + .02, 'beam', c=(.84, .76, .68), bev=.012); [m.bx(xc + s * (w / 2 - .06) - .06, xc + s * (w / 2 - .06) + .06, y - .15, y + .01, z1, z1 + d - .1, 'beam', c=(.80, .72, .64), bev=.01, skip='+z-z') for s in (1, -1)]
    m.poly([(xc - w / 2, y - .02, z1), (xc + w / 2, y - .02, z1), (xc + w / 2, y - .02, z1 + d - .1), (xc - w / 2, y - .02, z1 + d - .1)], 'whitewood', u=(1, 0, 0), c=(.80, .70, .60)); posts(m, (xc - w / 2 + .06, xc + w / 2 - .06), z1 + d - .06, .12 if step else 0, y - .15, pw_, c=(.92, .84, .76), col=col, base=True)
    # 妻の飾り: 木連格子
    H = w / 2 * pitch; zf = z1 + d + .02; [m.bx(xc + a - .012, xc + a + .012, y + .02, max(y + .06, y + H - .06 - abs(a) * pitch), zf, zf + .03, 'beam', c=(.80, .72, .64), skip='-z-y') for a in np.arange(-w / 2 + .18, w / 2 - .1, .13)]; m.bx(xc - w / 2 + .1, xc + w / 2 - .1, y + H * .38, y + H * .38 + .035, zf + .005, zf + .035, 'beam', c=(.80, .72, .64), skip='-z')
    if step: m.box(xc, .06, z1 + d / 2 + .05, w + .5, .14, d + .3, 'concrete', c=(.95, .93, .88), bev=.02, skip='-y'); m.COLc(xc, .06, z1 + d / 2 + .05, w + .5, .14, d + .3)
if LITE:
    def _gutter(m, a, b, back):
        c = m.__dict__.get('gutc', hexc('#6b5a4c')); d = unit(b - a); s = unit(np.cross(d, (0, 1, 0))); dy = V(0, -.0025 * np.linalg.norm(b - a), 0); O_ = lambda p: [p + s * -.052, p + s * -.03 + V(0, -.05, 0), p + s * .03 + V(0, -.05, 0), p + s * .052]; A, B = O_(a), O_(b + dy)
        for i in range(3): m.poly([A[i], A[i + 1], B[i + 1], B[i]][::-1], 'paint', u=d, c=c)
        m.poly([A[0], A[3], B[3], B[0]], 'paint', u=d, c=tuple(v * .4 for v in c))
