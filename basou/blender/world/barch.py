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
    c = V(c if c is not None else m.tint); k *= 1 - m.__dict__.get('clean', 0)
    def f(p):
        y = p[1]; n = vn(p[0] * .8 + 9, y * .5, p[2] * .8 + 5); n2 = vn(p[0] * 2.3, y * 1.1 + 7, p[2] * 2.3); a = max(0, 1 - (y - y0) / (.35 + .5 * n)) * (.35 + .5 * n2) * k; b = max(0, 1 - (y1 - y) / .55) * .22 * k; q = c * (1 - b) * (.9 + .17 * n * k + .03)
        q = q * (1 - a * .75) + q * V(.62, .52, .40) * a * .75; g = max(0, n - .55) * 1.1 * k * max(0, 1 - (y - y0) / 1.7) * (1.0 if p[2] < 0 else .35); return tuple(q * (1 - g) + q * V(.74, .80, .58) * g)
    return f
def grid(m, x0, x1, a, b, z, band, c, rev=False, off=(0, 0), ys=(), dx=1.1, lod=False):
    if x1 - x0 < 1e-3 or b - a < 1e-3: return
    X = np.linspace(x0, x1, 1 if False else max(1, int(round((x1 - x0) / dx))) + 1); Y = [a] + [y for y in sorted(ys) if a + .05 < y < b - .05] + [b]
    for xa, xb in zip(X[:-1], X[1:]):
        for ya, yb in zip(Y[:-1], Y[1:]):
            q = [(xa, ya, z), (xb, ya, z), (xb, yb, z), (xa, yb, z)]; m.poly(q if not rev else [q[1], q[0], q[3], q[2]], band, u=(1, 0, 0) if not rev else (-1, 0, 0), c=c, off=off)
def wall(m, p0, p1, y0, y1, ext='plaster', inn=None, th=.12, opens=(), koshi=None, tint=None, itint=None, col=True, kcolor=None, lod=True, backs=True, cornercap=False, cap=True):
    """p0→p1: 外から見て左→右。opens=[dict(x0,x1,y0,y1,kind,...)]。koshi=(高さ,帯)"""
    ptint, pk = tint, kcolor; tint = dirt(m, tint, y0, y1); kcolor = dirt(m, kcolor, y0, y0 + 9) if koshi else kcolor; p0, p1 = V(p0), V(p1); d = p1 - p0; L = float(np.hypot(*d)); ry = math.atan2(-d[1], d[0]); ops = sorted(opens, key=lambda o: o['x0']); col = col and not m.solidbody
    of = (float(m.rng.uniform(0, 8)), float(m.rng.integers(0, 4)) * TL[ext]['m'] / 4 if ext in ('plaster', 'mortar', 'juraku', 'concrete') else -y0); ys = (y0 + .16, y0 + .5, y0 + 1.1, y1 - .55, y1 - .2)
    ik = dirt(m, itint, y0, y1, .45) if inn else None
    def rect(x0, x1, a, b, z, band, c, rev=False): grid(m, x0, x1, a, b, z, band, c, rev, (of[0], of[1] if band == ext else -y0), ys if not rev else (y0 + .5, y1 - .4), 1.1 if not rev else 1.3)
    with m.at(p0[0], 0, p0[1], ry):
        rs = []; x = 0
        for o in ops: rs += [(x, o['x0'], y0, y1), (o['x0'], o['x1'], y0, o['y0']), (o['x0'], o['x1'], o['y1'], y1)]; x = o['x1']
        rs.append((x, L, y0, y1))
        for x0, x1, a, b in rs:
            if x1 - x0 < 1e-3 or b - a < 1e-3: continue
            if koshi and a < koshi[0] - 1e-3: k = min(b, koshi[0]); rect(x0, x1, a, k, .018, koshi[1], kcolor); rect(x0, x1, k, b, 0, ext, tint)
            else: rect(x0, x1, a, b, 0, ext, tint)
            if inn: rect(x0, x1, a, b, -th, inn, ik, True)
            if col: m.COL(x0, x1, a, b, -th, 0)
        if koshi and cap:     # 腰壁の見切り(水切り)
            x = 0
            for o in [*ops, None]:
                e = o['x0'] - .05 if o and o['y0'] < koshi[0] else (None if o else L)
                if e is None: continue
                if e - x > .1: m.bx(x, e, koshi[0] - .02, koshi[0] + .035, 0, .05, 'beam' if koshi[1] not in ('tile', 'tin', 'cblock', 'metal') else 'galva', c=(.72, .68, .64), skip='-z')
                x = o['x1'] + .05 if o else L
        for o in ops:
            dp = th if inn else o.get('dp', .1); a, b, c, e = o['x0'], o['x1'], o['y0'], o['y1']; f = 'beam' if o.get('fr', 1) else ext; fc = (.8, .75, .7) if f == 'beam' else ptint
            m.poly([(a, c, 0), (a, c, -dp), (a, e, -dp), (a, e, 0)][::-1], f, u=(0, 1, 0), c=fc); m.poly([(b, c, 0), (b, c, -dp), (b, e, -dp), (b, e, 0)], f, u=(0, 1, 0), c=fc); m.poly([(a, e, 0), (b, e, 0), (b, e, -dp), (a, e, -dp)][::-1], f, u=(1, 0, 0), c=fc)
            if c > y0 + .02: m.poly([(a, c, 0), (b, c, 0), (b, c, -dp), (a, c, -dp)], f, u=(1, 0, 0), c=fc)
            with m.at(a, c, 0): opening(m, b - a, e - c, sy=c - y0, solid_=not inn, **{k: v for k, v in o.items() if k not in ('x0', 'x1', 'y0', 'y1', 'dp', 'fr', 'solid')})
            if col and o.get('solid', not inn or c > y0 + .3): m.COL(a, b, c, e, -th, -th * .3)
        if lod and m.lod is not None:
            with m.lod1():
                if koshi: grid(m, 0, L, y0, koshi[0], .018, koshi[1], kcolor, off=(of[0], -y0), ys=(y0 + .5,), dx=3); grid(m, 0, L, koshi[0], y1, 0, ext, tint, off=of, ys=(y1 - .5,), dx=3)
                else: grid(m, 0, L, y0, y1, 0, ext, tint, off=of, ys=(y0 + .5, y1 - .5), dx=3)
                for o in ops:
                    q = [(o['x0'], o['y0'], .03), (o['x1'], o['y0'], .03), (o['x1'], o['y1'], .03), (o['x0'], o['y1'], .03)]; kd = o.get('kind', 'alu')
                    if kd == 'none': m.plain(q, 'M_plastic', (.06, .055, .05)); continue
                    if kd in ('steel', 'shutter'): m.cellq(*q, 'door_steel' if kd == 'steel' else 'shutter', c=o.get('c') or (.8, .8, .8)); continue
                    if kd == 'shoji': m.cellq(*q, 'shoji', c=(.8, .8, .8)); continue
                    n = o.get('n', 2); w = o['x1'] - o['x0']; fr = _frc(kd, o.get('c'), o.get('band')); m.cellq(*q, 'win_far', mat='M_window', c=(.8, .8, .8)); bd = 'galva' if kd == 'alu' else 'beam'
                    for i in range(n + 1): x = o['x0'] + w * i / n; m.poly([(x - .035, o['y0'], .04), (x + .035, o['y0'], .04), (x + .035, o['y1'], .04), (x - .035, o['y1'], .04)], bd, u=(0, 1, 0), c=fr)
                    for y in (o['y0'], o['y1']): m.poly([(o['x0'] - .04, y - .035, .045), (o['x1'] + .04, y - .035, .045), (o['x1'] + .04, y + .035, .045), (o['x0'] - .04, y + .035, .045)], bd, c=fr)
def _frc(kind, c, band=None): return c or (BROWN_AL if kind == 'alu' else (.95, .9, .85))
def bar(m, x0, x1, y0, y1, z0, z1, band, c, skip='-z', bev=0): m.bx(x0, x1, y0, y1, z0, z1, band, c=c, skip=skip, bev=bev)
CUR = dict(win_curtain='cloth_beige', win_curtain2='cloth_green', win_lace='cloth_lace')
def curtain(m, x0, x1, y0, y1, z, cell, c=(.95, .95, .95), amp=.028, pitch=.12, seed=0, back=False):
    """ひだのある布。上は揃い、下ほど乱れる"""
    n = max(3, int((x1 - x0) / pitch * 2)); r = np.random.default_rng(int(abs(x0 * 97 + y0 * 31 + z * 53) * 10) + seed); T = []; B = []; g = m.gid(); jx = r.uniform(-.25, .25, n + 1) * (x1 - x0) / n; jz = r.uniform(.6, 1.4, n + 1)
    for i in range(n + 1): x = x0 + (x1 - x0) * i / n; s = (amp if i % 2 else -amp); T.append((x, y1, z + s * .6)); B.append((x + jx[i], y0 + r.uniform(0, .015), z + s * jz[i]))
    tw = (x1 - x0) / .9
    for i in range(n):
        u0, u1 = (i / n * tw) % 1, ((i + 1) / n * tw) % 1; u1 = u1 if u1 > u0 else 1; sh = [tuple(v * (.82 if j % 2 == 0 else 1.06) for v in c) for j in (i, i + 1)]; cc = [sh[0], sh[1], sh[1], sh[0]]; v1 = min(1, (y1 - y0) / 1.5); m.cellq(B[i], B[i + 1], T[i + 1], T[i], cell, mat='M_window', c=cc, sub=(u0, 1 - v1, u1, 1), smooth=g)
        if back: m.cellq(B[i + 1], B[i], T[i], T[i + 1], cell, mat='M_window', c=cc[::-1], sub=(u0, 1 - v1, u1, 1), smooth=g + 5000)
_rn = [0]
def room(m, w, h, sy, D_=1.25, k=None, dx=.3, z0=-.1):
    """窓の奥の小部屋(5面)。奥の壁に室内の絵"""
    _rn[0] += 1; k = k if k is not None else int(m.rng.integers(0, 4)); y0 = -min(sy, 1.3); y1 = max(h + .12, y0 + 2.35); a, b = -dx, w + dx; z1 = z0 - D_; W_m = 3.1; n = max(1, int(math.ceil((b - a) / W_m))); s = (b - a) / n; u0 = m.rng.uniform(0, 1 - min(1, s / W_m)) if s < W_m else 0
    P = lambda x0, x1, ya, yb: [(x0, ya, z1), (x1, ya, z1), (x1, yb, z1), (x0, yb, z1)]
    for i in range(n): m.cellq(*P(a + s * i, a + s * (i + 1), y0, y1), f'room{(k + i) % 4}', mat='M_window', sub=(u0, 0, min(1, u0 + s / W_m), 1))
    m.cellq((a, y0, z0), (b, y0, z0), (b, y0, z1), (a, y0, z1), 'rm_floor'); m.cellq((a, y1, z1), (b, y1, z1), (b, y1, z0), (a, y1, z0), 'rm_board'); m.cellq((a, y0, z0), (a, y0, z1), (a, y1, z1), (a, y1, z0), 'rm_wall'); m.cellq((b, y0, z1), (b, y0, z0), (b, y1, z0), (b, y1, z1), 'rm_wall')
def pane(m, x0, x1, y0, y1, z, seed=0):
    """1枚ごとに僅かに傾いたガラス(反射がずれる)"""
    r = np.random.default_rng(int(abs(x0 * 1000 + y0 * 100 + z * 10)) + seed); t = r.uniform(-.014, .014, 2); n = m.M[-1][:3, :3] @ unit((t[0], t[1], 1)); q = [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)]; m.face(q, [(0, 0)] * 4, 'M_glass', 0, (1, 1, 1), normals=[n] * 4)
def opening(m, w, h, kind='alu', n=2, back='win_curtain', c=None, brk=True, z=-.045, grid=(0, 0), lintel=True, glass=True, band=None, sill=True, sy=.9, solid_=True, rm=None, lattice=False, amado=False):
    """建具一式。ローカル: 左下原点、z=0が外壁面"""
    if kind == 'none': return
    if kind == 'shutter':
        m.cellq((0, 0, z), (w, 0, z), (w, h, z), (0, h, z), 'shutter', c=c); m.bx(-.05, w + .05, h - .03, h + .3, -.02, .16, 'metal', c=(.8, .8, .78), bev=.02); [m.bx(x - .05, x + .05, 0, h, -.05, .03, 'galva', c=(.8, .8, .8), skip='-z') for x in (0, w)]; m.box(w / 2, .06, z + .02, w - .1, .1, .03, 'galva'); m.box(w / 2, .5, z + .015, .16, .05, .03, 'galva', c=(.5, .5, .5)); return
    if kind == 'steel':
        m.cellq((0, 0, z), (w, 0, z), (w, h, z), (0, h, z), 'door_steel', c=c); [m.bx(x - .03, x + .03, 0, h, -.05, .02, 'galva', c=(.85, .85, .83), skip='-z') for x in (0, w)]; m.bx(-.03, w + .03, h - .03, h + .03, -.05, .02, 'galva', c=(.85, .85, .83), skip='-z'); m.tube([(w * .86, h * .46, z), (w * .86, h * .46, z + .05), (w * .74, h * .46, z + .05)], .012, 6, 'galva'); return
    if kind == 'panel': m.cellq((0, 0, z), (w, 0, z), (w, h, z), (0, h, z), back, mat='M_window', c=c); return
    if kind == 'shoji':
        for i in range(n): a, b = w * i / n, w * (i + 1) / n; zz = z - .03 * (i % 2); m.cellq((a, 0, zz), (b, 0, zz), (b, h, zz), (a, h, zz), 'shoji')
        return
    band = band or ('galva' if kind == 'alu' else 'beam'); c = _frc(kind, c); t = .032 if kind == 'alu' else .045; bv = .004 if kind == 'alu' else .006
    if lintel: bar(m, -.05, w + .05, h - .012, h + .05, -.03, .045, band, c, bev=bv); m.poly([(-.07, h + .05, .0), (-.07, h + .05, .0), (w + .07, h + .05, .0)], band) if False else None
    if kind == 'alu' and lintel: m.bx(-.06, w + .06, h + .05, h + .062, -.0, .075, band, c=tuple(v * .8 for v in c), skip='-z')
    if sill: bar(m, -.05, w + .05, -.045, .012, -.03, .075, band, c, bev=bv)
    bar(m, -.045, .014, 0, h, -.04, .03, band, c, bev=bv); bar(m, w - .014, w + .045, 0, h, -.04, .03, band, c, bev=bv)
    G = []
    for i in range(n):
        a = w * i / n - (.02 if i else 0); b = w * (i + 1) / n + (.02 if i < n - 1 else 0); zz = z - .03 * (i % 2)
        for x in (a, b - t): bar(m, x, x + t, .01, h - .01, zz - .018, zz + .012, band, c)
        kb = t * (3.2 if kind == 'door' else 1.5); kp = 0
        if kind == 'door' and h > 1.9: kp = .42; m.bx(a + t, b - t, kb, kp, zz - .008, zz + .002, 'whitewood' if band != 'galva' else 'galva', c=tuple(v * .8 for v in c), skip='-z'); bar(m, a + t, b - t, kp, kp + t, zz - .016, zz + .01, band, c, '-z-x+x')
        for y0, y1 in ((.01, kb), (h - t - .01, h - .01)): bar(m, a + t, b - t, y0, y1, zz - .016, zz + .01, band, c, '-z-x+x')
        yb = kp + t if kp else kb; tw = .008 if kind == 'alu' else .010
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
def _kh(fx): return float(np.interp(fx, (*KF, 1.0), (*KH, KH[0])))
def roofc(m, c, p, k=1.0):
    n = vn(p[0] * .45 + 3, p[1] * .6, p[2] * .45); n2 = vn(p[0] * 1.6, p[1] * 1.3 + 5, p[2] * 1.6); q = V(c) * (.86 + .26 * n); g = max(0, n2 * .6 + n * .5 - .62) * 1.3 * k; g = min(.4, g); return tuple(q * (1 - g) + q * V(.92, .96, .72) * g)
def kawara_field(m, P, xl, xr, L, s0, u, c, rows, z0=0.0):
    """桟瓦を1枚ずつの波と重なりで葺く。面と小口は頂点を共有し、法線は波の式から与える"""
    N = rows; b = TL['kawara_g']; W_ = b['W']; Vv = lambda t: 1 - (b['y'] + b['h'] * (1 - t)) / W_; lf = .030; mt = 'M_arch2!'; U_ = P(1, 0) - P(0, 0); A_ = P(0, 1) - P(0, 0); N_ = P(0, 0, 1) - P(0, 0); q_ = len(KF); fx = [KF[-1] - 1, *KF, 1.0]; hx = [KH[-1], *KH, KH[0]]
    nm = [unit(N_ - U_ * ((hx[i + 2] - hx[i]) / ((fx[i + 2] - fx[i]) * TWK))) for i in range(q_)]; nf = [unit(n * .35 - A_) for n in nm]
    for i in range(N):
        a0, a1 = L * i / N, L * (i + 1) / N; xa, xb, ya, yb = xl(a0), xr(a0), xl(a1), xr(a1)
        if xb - xa < .03: continue
        X0, X1 = min(xa, ya), max(xb, yb); k0, k1 = math.floor((s0 + X0) / TWK), math.ceil((s0 + X1) / TWK); xs = [(k + f) * TWK - s0 for k in range(k0, k1) for f in KF] + [k1 * TWK - s0]; fr = [(k, t) for k in range(k0, k1) for t in range(q_)] + [(k1, 0)]; sh = (i * 7 + (i // 3) * 11) % 30; r = i % 4; v0, v1 = Vv(r / 4 + .006), Vv((r + 1) / 4 - .006); A = []; B = []; F = []; CA = []; CB = []
        for x, (k, t) in zip(xs, fr):
            h = KH[t]; j = (_h(k, i, 3) - .5) * .007; x0 = min(max(x, xa), xb); x1 = min(max(x, ya), yb); A.append((P(x0, a0 - .012, h + lf + j + z0), x0)); B.append((P(x1, a1 + .004, h + .002 + z0), x1)); F.append(P(x0, a0 - .008, h + j - .004 + z0)); CA.append(roofc(m, c, m.X(A[-1][0]))); CB.append(tuple(v * .72 for v in roofc(m, c, m.X(B[-1][0]))))
        for q in range(len(xs) - 1):
            wa, wb = A[q + 1][1] - A[q][1], B[q + 1][1] - B[q][1]
            if wa < 1e-4 and wb < 1e-4: continue
            k, t = fr[q]; f0 = KF[t]; f1 = KF[t + 1] if t + 1 < q_ else 1.0; t1 = fr[q + 1][1]; uu = lambda f: ((k + sh) % 30 + f) / 30; m.face([A[q][0], A[q + 1][0], B[q + 1][0], B[q][0]], [(uu(f0), v0), (uu(f1), v0), (uu(f1), v1), (uu(f0), v1)], mt, 1, [CA[q], CA[q + 1], CB[q + 1], CB[q]], normals=[nm[t], nm[t1], nm[t1], nm[t]])
            if wa > 1e-4: d0, d1 = (tuple(v * .13 for v in CA[w]) for w in (q, q + 1)); m.face([F[q], F[q + 1], A[q + 1][0], A[q][0]], [(uu(f0), v0), (uu(f1), v0), (uu(f1), v0), (uu(f0), v0)], mt, 1, [d0, d1, CA[q + 1], CA[q]], normals=[nf[t], nf[t1], nm[t1], nm[t]])
def slope(m, O, u, up, L, xl, xr, band='kawara', c=None, over=.7, eave=True, rafters=.455, gutter=True, th=.11, step=.25, soffit=True, vergeL=False, vergeR=False, lod=True, colm=True, eavec=None, geo=True):
    """屋根面。O=軒先中央, u=水平右向き(外から見て), up=流れ方向単位(上向き), xl(a),xr(a)=左右端"""
    O, u, up = V(O), unit(u), unit(up); n = unit(np.cross(u, up)); P = lambda x, a, h=0: O + u * x + up * a + n * h; brk = sorted({0, L} | {a for a in getattr(xl, 'k', ())}); c = c or WHITE; w0, w1 = xl(0), xr(0); nm = getattr(m, 'nami', False)
    s0 = float(np.dot(O, u))
    if band == 'kawara':
        rows = max(2, round(L / m.__dict__.get('kstep', .275)))
        for i in range(1):
            m.poly([P(xl(0), 0, -.03), P(xr(0), 0, -.03)] + [P(xr(a), a, -.03) for a in brk[1:]] + [P(xl(a), a, -.03) for a in brk[:0:-1]], 'rubber', u=u, c=(.5, .5, .5))
        kawara_field(m, P, xl, xr, L, s0, u, c, rows)
        if eave:       # 軒瓦: 垂れと万十の瓦当
            k0, k1 = math.ceil((s0 + w0) / TWK), math.floor((s0 + w1) / TWK); bt = TL['kawara_g']; g = m.gid()
            xs = [(k + f) * TWK - s0 for k in range(k0, k1) for f in KF] + [k1 * TWK - s0]; hs = [_kh(f) for k in range(k0, k1) for f in KF] + [KH[0]]
            for q in range(len(xs) - 1): h0, h1 = hs[q], hs[q + 1]; m.poly([P(xs[q], -.028, h0 - .045), P(xs[q + 1], -.028, h1 - .045), P(xs[q + 1], -.030, h1 + .032), P(xs[q], -.030, h0 + .032)], 'kawara_g', u=u, c=tuple(v * .92 for v in c), smooth=g, mat='M_arch2!'); m.poly([P(xs[q], -.030, h0 + .032), P(xs[q + 1], -.030, h1 + .032), P(xs[q + 1], .0, h1 + .034), P(xs[q], .0, h0 + .034)], 'kawara_g', u=u, c=c, mat='M_arch2!')
            for k in range(k0, k1):
                xc = (k + .85) * TWK - s0; cv = tuple(v * (.9 + .2 * _h(k, 5)) for v in c); g = m.gid(); R_ = lambda r, a, z: [P(xc + r * math.cos(t), a, .005 + r * math.sin(t)) for t in [PI * 2 * j / 9 for j in range(9)]]; A, B_, C_ = R_(.047, -.03, 0), R_(.047, -.052, 0), R_(.034, -.052, 0); D = R_(.032, -.044, 0)
                for a, b in ((A, B_), (B_, C_), (C_, D)):
                    for j in range(9): j2 = (j + 1) % 9; m.poly([a[j2], a[j], b[j], b[j2]], 'kawara_g', c=cv if b is not D else tuple(v * .5 for v in cv), smooth=g if b is B_ else 0, mat='M_arch2!')
                m.poly(D[::-1] if np.dot(np.cross(D[1] - D[0], D[2] - D[0]), up) > 0 else D, 'kawara_g', c=tuple(v * .8 for v in cv), mat='M_arch2!')
    elif band == 'slate':
        rh = .228; N = max(1, round(L / rh))
        for i in range(N):
            a0, a1 = L * i / N, L * (i + 1) / N; sh = (i % 2) * PER / 18 + (i // 2 % 3) * PER / 9; t0 = (i % 2) * .25
            if xr(a0) - xl(a0) < .02: continue
            cr = roofc(m, c, m.X(P(0, a0)), .6); _strip(m, [P(xl(a0), a0 - .006, .011), P(xr(a0), a0 - .006, .011), P(xr(a1), a1, .001), P(xl(a1), a1, .001)], 'slate', u, (t0, .25), cr, 0, sh); _strip(m, [P(xl(a0), a0 - .006, -.002), P(xr(a0), a0 - .006, -.002), P(xr(a0), a0 - .006, .011), P(xl(a0), a0 - .006, .011)], 'slate', u, (t0, .03), tuple(v * .4 for v in c), 0, sh)
    elif band == 'tin' and geo:       # 波板: 本物の波
        pt_ = PER / 105; k0, k1 = math.floor((s0 + min(w0, xl(L))) / pt_), math.ceil((s0 + max(w1, xr(L))) / pt_); b = TL['tin']; g = m.gid(); nr = max(1, int(math.ceil(L / 1.8))); of = m.rng.integers(0, 105); hv = (.0, .009, .0, -.009)
        for r in range(nr):
            a0, a1 = L * r / nr - (.03 if r == 0 else .08), L * (r + 1) / nr; lv = np.linspace(a0, a1, 3); zf = lambda a: .012 * (1 - (a - a0) / (a1 - a0)) + r * 0; tc = tuple(v * (.93 + .14 * _h(r, 7)) for v in c)
            for la, lb in zip(lv[:-1], lv[1:]):
                for k in range(k0, k1):
                    for q in range(4):
                        x0, x1 = (k + q / 4) * pt_ - s0, (k + (q + 1) / 4) * pt_ - s0; e = lambda x, a: min(max(x, xl(min(max(a, 0), L))), xr(min(max(a, 0), L))); xa, xb, xc, xd = e(x0, la), e(x1, la), e(x1, lb), e(x0, lb)
                        if xb - xa < 1e-4 and xc - xd < 1e-4: continue
                        h0, h1 = hv[q], hv[(q + 1) % 4]; uu = lambda f: ((k + of) % 105 + f) / 105; vv = lambda a: 1 - (b['y'] + b['h'] * (1 - ((a - a0) / (a1 - a0)) * .995)) / b['W']; pts = [P(xa, la, h0 + zf(la)), P(xb, la, h1 + zf(la)), P(xc, lb, h1 + zf(lb)), P(xd, lb, h0 + zf(lb))]; sd = [roofc(m, tc, m.X(p), .5) for p in pts]; m.face(pts, [(uu(q / 4), vv(la)), (uu((q + 1) / 4), vv(la)), (uu((q + 1) / 4), vv(lb)), (uu(q / 4), vv(lb))], 'M_arch!', g + r * 10000, sd)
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
        k = max(1, int((w1 - w0) / rafters))
        for i in range(k + 1):
            x = w0 + .08 + (w1 - w0 - .16) * i / k + (_h(i, L) - .5) * .02; a1 = over + .1
            if a1 > L: continue
            if x < xl(a1 * .5) or x > xr(a1 * .5): continue
            q = lambda dx, a, h: P(x + dx, a, h - th); w = .024; hh = -.062 - .008 * _h(i, 2); cr = tuple(v * (.8 + .35 * _h(i, 9)) for v in ec); a0 = .05
            m.quad(q(w, a0, hh), q(-w, a0, hh), q(-w, a1, hh), q(w, a1, hh), 'beam', u=up, c=cr); m.quad(q(w, a0, hh), q(w, a1, hh), q(w, a1, 0), q(w, a0, 0), 'beam', u=up, c=cr); m.quad(q(-w, a1, hh), q(-w, a0, hh), q(-w, a0, 0), q(-w, a1, 0), 'beam', u=up, c=cr); m.quad(q(-w, a0, hh), q(w, a0, hh), q(w, a0, 0), q(-w, a0, 0), 'whitewood', c=tuple(v * .75 for v in cr))
    for f, xx, sg in ((vergeL, xl, -1), (vergeR, xr, 1)):
        if not f: continue
        for a0, a1 in zip(brk[:-1], brk[1:]):
            if f is not True and a0 < f - 1e-6: continue
            if f is not True: a0 = min(a0 + .42, a1 - .1)
            x = lambda a, dx, h: P(xx(a) + sg * dx, a, h); bb = tuple(v * .95 for v in ec); H = .2
            for q in ([x(a0, .03, -H - .05), x(a1, .03, -H - .05), x(a1, .03, -.02), x(a0, .03, -.02)], [x(a0, -.012, -H - .05), x(a1, -.012, -H - .05), x(a1, .03, -H - .05), x(a0, .03, -H - .05)], [x(a0, -.012, -H - .05), x(a0, .03, -H - .05), x(a0, .03, -.02), x(a0, -.012, -.02)], [x(a0, .045, -.1), x(a1, .045, -.1), x(a1, .045, -.0), x(a0, .045, -.0)], [x(a0, .03, -.1), x(a1, .03, -.1), x(a1, .045, -.1), x(a0, .045, -.1)]): m.poly(q if sg > 0 else q[::-1], 'beam' if fb == 'beam' else 'paint', u=up, c=bb)
            if band == 'kawara':
                rr = max(2, round(L / m.__dict__.get('kstep', .275))); pr = [(-.105, -.004), (-.085, .030), (-.03, .046), (.045, .040), (.078, .012), (.080, -.085)]
                for i in range(rr):
                    b0, b1 = L * i / rr, L * (i + 1) / rr
                    if b1 < a0 + .05 or b0 > a1 - .02: continue
                    b0 = max(b0, a0); g = m.gid(); cv = tuple(v * (.88 + .24 * _h(i, sg, 4)) for v in c); A = [x(b0 - .012, d, h + .026) for d, h in pr]; B = [x(b1, d, h) for d, h in pr]
                    for j in range(5): q = [A[j], A[j + 1], B[j + 1], B[j]]; m.poly(q if sg > 0 else q[::-1], 'kawara_g', u=up, c=cv, smooth=g, mat='M_arch2!')
                    f_ = [x(b0 - .012, -.105, -.02), x(b0 - .012, .08, -.059)] + [x(b0 - .012, d, h + .026) for d, h in pr[4::-1]]; m.poly(f_ if sg > 0 else f_[::-1], 'kawara_g', c=tuple(v * .55 for v in cv), mat='M_arch2!')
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
    """鬼瓦: 雲形の鰭+厚み+縁取り+丸い瓦当"""
    d = unit(d); s = unit(np.cross([0, 1, 0], d)); up = np.cross(d, s); up = up if up[1] > 0 else -up; k = h + .16; R = [(0, 1.42), (.16, 1.40), (.30, 1.25), (.36, 1.02), (.50, 1.05), (.60, .92), (.56, .76), (.70, .70), (.82, .55), (.78, .38), (.90, .26), (1.02, .06), (.98, -.14), (.80, -.26), (.55, -.20), (.42, -.42)]; pf = [(x * w * .72, y * k * .8) for x, y in R]; pf = pf + [(-x, y) for x, y in pf[:0:-1]]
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
        for r in (.215, .17, .125, .08): m.tube([(-.095 + r * math.cos(t), .37 + r * math.sin(t), .155) for t in np.arange(12) * PI / 6], .0035, 3, 'rubber', c=(1.5, 1.5, 1.5), closed=True)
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
        nx, nz = max(1, int((b - a) / 1.3)), max(1, int((e - d) / 1.3))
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
    r = m.rng
    for i in range(n):
        a = r.uniform(0, 6.283); l = h * r.uniform(.55, 1.1); d = V(math.cos(a), 0, math.sin(a)); s = V(-d[2], 0, d[0]); o = V(x, y, z) + d * w * r.uniform(0, .3); t = r.uniform(.7, 1.35); k = tuple(v * t for v in c); bw = l * r.uniform(.08, .14); p1 = o + V(0, l * .6, 0) + d * w * .45; p2 = o + V(0, l * r.uniform(.55, .95), 0) + d * w * r.uniform(.8, 1.2); q = [o - s * bw * .3, o + s * bw * .3, p1 + s * bw, p1 - s * bw]; m.plain(q, 'M_plastic', k); m.plain(q[::-1], 'M_plastic', k); q = [p1 - s * bw, p1 + s * bw, p2]; m.plain(q, 'M_plastic', tuple(v * 1.2 for v in k)); m.plain(q[::-1], 'M_plastic', k)
def bucket(m, x, z, c=(.25, .45, .65), y=0): m.lathe([(0, .01), (.10, 0), (.13, .22), (.14, .22), (.14, .235), (.125, .235), (.10, .02), (0, .02)], x, y, z, 12, mat='M_plastic', c=c); m.tube([(x - .13, y + .22, z), (x - .10, y + .30, z + .05), (x + .10, y + .30, z + .05), (x + .13, y + .22, z)], .004, 4, 'galva')
def broom(m, x, z, y=0, rz=.12, rx=-.12):
    with m.at(x, y, z, 0, rx, rz): m.tube([(0, .25, 0), (0, 1.45, 0)], .012, 6, 'whitewood', c=(.9, .8, .6)); m.lathe([(.075, 0), (.05, .2), (.02, .34)], 0, 0, 0, 9, 'straw')
def woodpile(m, x0, x1, z0, z1, y0, h, r=.055):
    """薪の山(小口が見える)"""
    q = m.rng; y = y0 + r; row = 0
    while y < y0 + h:
        x = x0 + r + (row % 2) * r
        while x < x1 - r * .5: rr = r * q.uniform(.75, 1.12); a = q.uniform(-.03, .03); m.tube([(x, y, z0 + a), (x + q.uniform(-.02, .02), y, z1 + a)], rr, int(q.integers(4, 7)), 'beam', c=tuple(v * q.uniform(.9, 1.4) for v in (1.2, 1.1, 1)), capc='woodend' if 'woodend' in DL else None); x += r * 2.05
        y += r * 1.75; row += 1
def lodbox(m, *a, **k):
    if m.lod is not None:
        with m.lod1(): m.bx(*a, **k)
