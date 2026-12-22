"""和風建築の部品: 壁・建具・瓦屋根・棟・雨樋・縁側・室外機"""
from kit import *
DARK = hexc('#8a7a6c'); BROWN_AL = hexc('#5a4438'); SILVER = hexc('#c4c8ca'); WOOD = hexc('#d8c4a8')
def dirt(m, c, y0, y1, k=1.0):
    """外壁の経年: 裾の泥はねと軒下の陰りを頂点色で。m.clean で弱める"""
    c = V(c if c is not None else m.tint); k *= 1 - m.__dict__.get('clean', 0)
    def f(p):
        y = p[1]; a = max(0, 1 - (y - y0) / .55) ** 1.0 * .34; b = max(0, 1 - (y1 - y) / .5) * .10; s = .5 + .5 * math.sin(p[0] * 1.7 + p[2] * 2.3 + y0); a = round(a * (.55 + .45 * s) * k * 10) / 10 if a > 0 else 0
        return tuple(c * (1 - b * k) * (V(1, 1, 1) * (1 - a) + V(.66, .58, .46) * a))
    return f
def wall(m, p0, p1, y0, y1, ext='plaster', inn=None, th=.12, opens=(), koshi=None, tint=None, itint=None, col=True, kcolor=None, lod=True, backs=True, cornercap=False):
    """p0→p1: 外から見て左→右。opens=[dict(x0,x1,y0,y1,kind,...)]。koshi=(高さ,帯)"""
    ptint, pk = tint, kcolor; tint = dirt(m, tint, y0, y1); kcolor = dirt(m, kcolor, y0, y0 + 9) if koshi else kcolor; p0, p1 = V(p0), V(p1); d = p1 - p0; L = float(np.hypot(*d)); ry = math.atan2(-d[1], d[0]); ops = sorted(opens, key=lambda o: o['x0']); col = col and not m.solidbody
    def rect(x0, x1, a, b, z, band, c, rev=False):
        if x1 - x0 < 1e-3 or b - a < 1e-3: return
        q = [(x0, a, z), (x1, a, z), (x1, b, z), (x0, b, z)]; m.poly(q if not rev else [q[1], q[0], q[3], q[2]], band, u=(1, 0, 0) if not rev else (-1, 0, 0), c=c, t0=None)
    with m.at(p0[0], 0, p0[1], ry):
        rs = []; x = 0
        for o in ops: rs += [(x, o['x0'], y0, y1), (o['x0'], o['x1'], y0, o['y0']), (o['x0'], o['x1'], o['y1'], y1)]; x = o['x1']
        rs.append((x, L, y0, y1))
        for x0, x1, a, b in rs:
            if x1 - x0 < 1e-3 or b - a < 1e-3: continue
            if koshi and a < koshi[0] - 1e-3: k = min(b, koshi[0]); rect(x0, x1, a, k, 0, koshi[1], kcolor); rect(x0, x1, k, b, 0, ext, tint)
            else: rect(x0, x1, a, b, 0, ext, tint)
            if inn: rect(x0, x1, a, b, -th, inn, itint, True)
            if col: m.COL(x0, x1, a, b, -th, 0)
        for o in ops:
            dp = th if inn else o.get('dp', .1); a, b, c, e = o['x0'], o['x1'], o['y0'], o['y1']; f = 'beam' if o.get('fr', 1) else ext
            m.poly([(a, c, 0), (a, c, -dp), (a, e, -dp), (a, e, 0)][::-1], f, u=(0, 1, 0)); m.poly([(b, c, 0), (b, c, -dp), (b, e, -dp), (b, e, 0)], f, u=(0, 1, 0)); m.poly([(a, e, 0), (b, e, 0), (b, e, -dp), (a, e, -dp)][::-1], f, u=(1, 0, 0))
            if c > y0 + .02: m.poly([(a, c, 0), (b, c, 0), (b, c, -dp), (a, c, -dp)], f, u=(1, 0, 0))
            with m.at(a, c, 0): opening(m, b - a, e - c, **{k: v for k, v in o.items() if k not in ('x0', 'x1', 'y0', 'y1', 'dp', 'fr')})
            if col and o.get('solid', not inn or c > y0 + .3): m.COL(a, b, c, e, -th, -th * .3)
        if lod and m.lod is not None:
            with m.lod1():
                if koshi: rect(0, L, y0, koshi[0], 0, koshi[1], kcolor); rect(0, L, koshi[0], y1, 0, ext, tint)
                else: rect(0, L, y0, y1, 0, ext, tint)
                for o in ops:
                    if o.get('kind') == 'none': m.plain([(o['x0'], o['y0'], .01), (o['x1'], o['y0'], .01), (o['x1'], o['y1'], .01), (o['x0'], o['y1'], .01)], 'M_plastic', (.06, .055, .05)); continue
                    m.cellq((o['x0'], o['y0'], .012), (o['x1'], o['y0'], .012), (o['x1'], o['y1'], .012), (o['x0'], o['y1'], .012), {'door': 'win_dark', 'shoji': 'win_shoji', 'steel': 'door_steel', 'shutter': 'shutter'}.get(o.get('kind'), o.get('back') or 'win_dark'), c=(.75, .75, .75))
def bar(m, x0, x1, y0, y1, z0, z1, band, c, skip='-z'): m.bx(x0, x1, y0, y1, z0, z1, band, c=c, skip=skip)
_bn = [0]
def opening(m, w, h, kind='alu', n=2, back='win_curtain', c=None, brk=True, z=-.045, grid=(0, 0), lintel=True, glass=True, band=None, sill=True):
    """建具一式。ローカル: 左下原点、z=0が外壁面"""
    if kind == 'none': return
    if kind == 'shutter': m.cellq((0, 0, z), (w, 0, z), (w, h, z), (0, h, z), 'shutter'); m.bx(-.05, w + .05, h - .03, h + .28, -.02, .14, 'galva', c=(.8, .8, .78)); return
    if kind == 'steel': m.cellq((0, 0, z), (w, 0, z), (w, h, z), (0, h, z), 'door_steel', c=c); return
    if kind == 'panel': m.cellq((0, 0, z), (w, 0, z), (w, h, z), (0, h, z), back, mat='M_window', c=c); return
    if kind == 'shoji':
        for i in range(n): a, b = w * i / n, w * (i + 1) / n; zz = z - .03 * (i % 2); m.cellq((a, 0, zz), (b, 0, zz), (b, h, zz), (a, h, zz), 'shoji')
        return
    band = band or ('galva' if kind == 'alu' else 'beam'); c = c or (BROWN_AL if kind == 'alu' else (1, 1, 1)); t = .035 if kind == 'alu' else .05
    if lintel: bar(m, -.03, w + .03, h - .01, h + .05, -.02, .035, band, c); 
    if sill: bar(m, -.03, w + .03, -.05, .01, -.02, .05, band, c)
    bar(m, -.03, .02, 0, h, -.03, .02, band, c); bar(m, w - .02, w + .03, 0, h, -.03, .02, band, c)
    for i in range(n):
        a = w * i / n - (.02 if i else 0); b = w * (i + 1) / n + (.02 if i < n - 1 else 0); zz = z - .028 * (i % 2)
        for x in (a, b - t): bar(m, x, x + t, .01, h - .01, zz - .02, zz + .01, band, c)
        kb = t * (3 if kind == 'door' else 1.3)
        for y0, y1 in ((.01, kb), (h - t - .01, h - .01)): bar(m, a + t, b - t, y0, y1, zz - .02, zz + .01, band, c, '-z-x+x')
        for g in range(1, grid[0] + 1): x = a + t + (b - a - 2 * t) * g / (grid[0] + 1); bar(m, x - .011, x + .011, kb, h - t, zz - .014, zz + .008, band, c, '-z+y-y')
        for g in range(1, grid[1] + 1): y = kb + (h - t - kb) * g / (grid[1] + 1); bar(m, a + t, b - t, y - .011, y + .011, zz - .014, zz + .006, band, c, '-z+x-x')
    if glass:
        q = [(.02, .03, z - .012), (w - .02, .03, z - .012), (w - .02, h - .03, z - .012), (.02, h - .03, z - .012)]
        if brk:
            k = sum(1 for p in m.parts if p.name.startswith('BRK_glass'))
            with m.part(f'BRK_glass_{k}', (w / 2, h / 2, z), dict(brk='glass'), ao=False): m.plain(q, 'M_glass')
        else: m.plain(q, 'M_glass')
    if back: b = -.2 if m.__dict__.get('deepwin') else z - .055; m.cellq((0, 0, b), (w, 0, b), (w, h, b), (0, h, b), back, mat='M_window')

def slope(m, O, u, up, L, xl, xr, band='kawara', c=None, over=.7, eave=True, rafters=.6, gutter=True, th=.11, step=.25, soffit=True, vergeL=False, vergeR=False, lod=True, colm=True, eavec=None):
    """屋根面。O=軒先中央, u=水平右向き(外から見て), up=流れ方向単位(上向き), xl(a),xr(a)=左右端"""
    O, u, up = V(O), unit(u), unit(up); n = unit(np.cross(u, up)); P = lambda x, a, h=0: O + u * x + up * a + n * h; brk = sorted({0, L} | {a for a in getattr(xl, 'k', ())}); N = max(1, round(L / step)); c = c or WHITE
    if band in ('kawara', 'slate'):
        lift = .016 if band == 'kawara' else .012; bd = TL[band]; nr = 1; rh = bd['m']; N = max(1, round(L / rh))
        nt = 30 if band == 'kawara' else 18
        for i in range(N):
            a0, a1 = L * i / N, L * (i + 1) / N; k = i % nr; sh = ((i * 7 + (i // 3) * 11) % nt) * PER / nt; w_ = (1.0, .96, 1.03, .98, 1.02)[(i * 3 + i // 5) % 5]; cr = tuple(v * w_ for v in c); cd = tuple(v * .62 for v in c)
            for q, tr in (([P(xl(a0), a0, lift), P(xr(a0), a0, lift), P(xr(a1), a1, 0), P(xl(a1), a1, 0)], (k * rh, rh)), ([P(xl(a0), a0, 0), P(xr(a0), a0, 0), P(xr(a0), a0, lift), P(xl(a0), a0, lift)], (k * rh, .02))):
                if xr(a0) - xl(a0) < .02: continue
                _strip(m, q, band, u, tr, cd if tr[1] == .02 else cr, 0, sh)
    else: m.poly([P(xl(0), 0), P(xr(0), 0)] + [P(xr(a), a) for a in brk[1:]] + [P(xl(a), a) for a in brk[:0:-1]], band, u=u, c=c)
    w0, w1 = xl(0), xr(0)
    if soffit: m.poly([P(xr(0), 0, -th), P(xl(0), 0, -th)] + [P(xl(a), a, -th) for a in brk[1:]] + [P(xr(a), a, -th) for a in brk[:0:-1]], 'beam', u=u, c=eavec or (.95, .9, .82))
    m.poly([P(w0, 0, -th), P(w1, 0, -th), P(w1, 0, .0), P(w0, 0, .0)], 'beam' if band == 'kawara' else 'paint', u=u, c=eavec)
    if rafters:
        k = int((w1 - w0) / rafters); 
        for i in range(k + 1):
            x = w0 + .08 + (w1 - w0 - .16) * i / k; a1 = over + .1
            if a1 > L: continue
            if x < xl(a1 * .5) or x > xr(a1 * .5): continue
            q = lambda dx, a, h: P(x + dx, a, h - th); w = .03; hh = -.07
            m.quad(q(w, .04, hh), q(-w, .04, hh), q(-w, a1, hh), q(w, a1, hh), 'beam', u=up); m.quad(q(w, .04, hh), q(w, a1, hh), q(w, a1, 0), q(w, .04, 0), 'beam', u=up); m.quad(q(-w, a1, hh), q(-w, .04, hh), q(-w, .04, 0), q(-w, a1, 0), 'beam', u=up)
    if band == 'kawara' and eave:
        tw = PER / 30; x = math.ceil((w0) / tw) * tw
        s0 = float(np.dot(O, u)); first = math.ceil((s0 + w0) / tw); gd = m.gid
        for i in range(first, int((s0 + w1) / tw) + 1):     # 軒瓦: テクスチャの山に合わせた丸瓦当
            xc = (i + .85) * tw - s0
            if xc > w1 - .04: break
            r = .052; ang = [PI / 2 + PI * 2 * j / 6 for j in range(6)]; g = m.gid(); f = [P(xc + r * math.cos(t), -.042, .012 + r * math.sin(t)) for t in ang]; b = [P(xc + r * math.cos(t), .10, .022 + r * math.sin(t)) for t in ang]
            f = f[:]; m.poly(f, 'kawara', u=u, c=tuple(v * (.82 if i % 3 else .95) for v in c), t0=.1)
        m.poly([P(w0, -.03, -.05), P(w1, -.03, -.05), P(w1, -.03, lift), P(w0, -.03, lift)], 'kawara', u=u, c=c, t0=.0); _strip(m, [P(w0, -.03, lift), P(w1, -.03, lift), P(w1, .0, lift), P(w0, .0, lift)], 'kawara', u, (.0, .03), c)
    for f, xx, sg in ((vergeL, xl, -1), (vergeR, xr, 1)):
        if not f: continue
        tp = lambda x, a, h: P(xx(0) + sg * x, a, h)
        for a0, a1 in zip(brk[:-1], brk[1:]):
            if f is not True and a0 < f - 1e-6: continue
            if f is not True: a0 = min(a0 + .42, a1 - .1)
            x = lambda a, dx, h: P(xx(a) + sg * dx, a, h); Q = [(0, -.26), (.035, -.26), (.035, -.03), (0, -.03)]
            q = [x(a0, .035, -.26), x(a1, .035, -.26), x(a1, .035, -.02), x(a0, .035, -.02)]; m.poly(q if sg > 0 else q[::-1], 'beam', u=up); q = [x(a0, -.02, -.26), x(a1, -.02, -.26), x(a1, .035, -.26), x(a0, .035, -.26)]; m.poly(q if sg > 0 else q[::-1], 'beam', u=up)
            q = [x(a0, .0, -.26), x(a0, .035, -.26), x(a0, .035, -.02), x(a0, 0, -.02)]; m.poly(q if sg > 0 else q[::-1], 'beam')
            if band == 'kawara':
                k = max(1, round((a1 - a0) / step))
                for i in range(k):
                    b0, b1 = a0 + (a1 - a0) * i / k, a0 + (a1 - a0) * (i + 1) / k; lf = .05; A = [x(b0, .075, -.07), x(b1, .075, -.09), x(b1, .075, .015), x(b0, .075, lf)]; B = [x(b0, .075, lf), x(b1, .075, .015), x(b1, -.09, .02), x(b0, -.09, lf + .015)]; C_ = [x(b0, -.09, -.02), x(b0, .075, -.07), x(b0, .075, lf), x(b0, -.09, lf + .015)]; D_ = [x(b0, -.09, .0), x(b1, -.09, .0), x(b1, -.09, .02), x(b0, -.09, lf + .015)][::-1]
                    for q, t in ((A, (.02, .1)), (B, (.02, .16)), (C_, (.05, .1)), (D_, (.0, .03))): _strip(m, q if sg > 0 else q[::-1], 'kawara', up if t[0] < .05 else u, t, c)
    if gutter:
        a = P(w0, -.09, -.04); b = P(w1, -.09, -.04); m.tube([a, b], .055, 6, 'paint', c=m.__dict__.get('gutc', hexc('#6b5a4c')))
    if colm:
        pts = [P(xl(0), 0), P(xr(0), 0)] + [P(xr(a), a) for a in brk[1:]] + [P(xl(a), a) for a in brk[:0:-1]]; t = []
        for i in range(1, len(pts) - 1): t += [pts[0], pts[i], pts[i + 1]]
        m.COLM(t)
    if lod and m.lod is not None:
        with m.lod1():
            m.poly([P(xl(0), 0, .02), P(xr(0), 0, .02)] + [P(xr(a), a, .02) for a in brk[1:]] + [P(xl(a), a, .02) for a in brk[:0:-1]], band, u=u, c=c); m.poly([P(xr(0), 0, -th), P(xl(0), 0, -th), P(xl(over), over, -th), P(xr(over), over, -th)], 'beam', u=u, c=(.6, .6, .6)); m.poly([P(w0, 0, -th), P(w1, 0, -th), P(w1, 0, .02), P(w0, 0, .02)], band, u=u, c=c)
def _strip(m, q, band, u, tr, c, g=0, sh=0):
    """帯のt範囲(tr=開始,高さ)に高さ方向を伸縮させて貼り、横は周期で分割"""
    P = [V(p) for p in q]; n = np.cross(P[1] - P[0], P[2] - P[0]); 
    if len(P) == 4: n = n + np.cross(P[2] - P[0], P[3] - P[0])
    n = unit(n); u = V(u); u = unit(u - n * np.dot(u, n)); v = np.cross(n, u); b = TL[band]; S = [float(p @ u) + sh for p in P]; T = [float(p @ v) for p in P]; t0, t1 = min(T), max(T)
    pl = [(P[i], S[i], tr[0] + (T[i] - t0) / max(t1 - t0, 1e-9) * tr[1]) for i in range(len(P))]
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
        if len(f) >= 3: m.face([x[0] for x in f], [(x[1] / PER - i, 1 - (b['y'] + b['h'] * (1 - x[2] / b['m'])) / TW) for x in f], 'M_trim', g, c)
def pw(*kv):
    """区分線形 (a,x) → 関数"""
    A = [k[0] for k in kv]; X = [k[1] for k in kv]
    f = lambda a: float(np.interp(a, A, X)); f.k = A[1:-1]; return f
def ridge(m, a, b, c=WHITE, h=.24, w=.30, ends=(True, True), cap=True, lod=True):
    """棟: 熨斗積み+冠瓦+鬼瓦"""
    a, b = V(a), V(b); d = unit(b - a); s = unit(np.cross([0, 1, 0], d)); up = np.cross(d, s); L = np.linalg.norm(b - a); pf = []
    nl = max(1, int(round(h / .08)))
    for i in range(nl): x = w / 2 * (1 - .12 * i); y = h * i / nl; pf += [(x, y), (x - .012, y + h / nl)]
    pf = [(w / 2, -.12)] + pf; rr = w * .32; pf += [(rr * math.cos(t), h + rr * .9 * math.sin(t)) for t in np.linspace(.0, PI / 2, 4)]; pf = pf + [(-x, y) for x, y in pf[-2::-1]]
    A = [a + s * x + up * y for x, y in pf]; B = [b + s * x + up * y for x, y in pf]; ks = max(1, int(math.ceil(L / PER)))
    for i in range(len(pf) - 1): _strip(m, [A[i], B[i], B[i + 1], A[i + 1]][::-1] if False else [B[i], A[i], A[i + 1], B[i + 1]][::-1] if False else [A[i], A[i + 1], B[i + 1], B[i]], 'kawara', d, (.03 + .012 * (i % 3), .05), tuple(v * (.72 if i % 2 == 0 and i < 2 * nl else 1.0) for v in c))
    for e, (p, sg) in zip(ends, ((a, -1), (b, 1))):
        if not e: continue
        # 鬼瓦
        H = h + .24; prof = [(-w * .75, -.2), (-w * .85, .02), (-w * .62, h * .7), (-w * .72, h * 1.05), (-w * .42, h * 1.2), (-w * .2, H), (0, H + .05), (w * .2, H), (w * .42, h * 1.2), (w * .72, h * 1.05), (w * .62, h * .7), (w * .85, .02), (w * .75, -.2)]; o = p + d * sg * .02; F = [o + s * x + up * y + d * sg * .07 for x, y in prof]; G_ = [o + s * x + up * y for x, y in prof]
        f = F if np.dot(np.cross(F[3] - F[0], F[8] - F[0]), d * sg) > 0 else F[::-1]; m.poly(f, 'kawara', u=s, c=tuple(v * 1.1 for v in c), t0=.05)
        for i in range(len(prof)):
            j = (i + 1) % len(prof); q = [F[i], G_[i], G_[j], F[j]]; nn = np.cross(q[1] - q[0], q[2] - q[0]); cen = o + up * h * .4
            if np.dot(nn, (F[i] + F[j]) / 2 - cen) < 0: q = q[::-1]
            _strip(m, q, 'kawara', d, (.02, .06), c)
        ct = o + d * sg * .07 + up * h * .62; m.tube([ct - d * sg * .02, ct + d * sg * .045], [.085, .06], 8, 'kawara', c=tuple(v * 1.15 for v in c))
    if lod and m.lod is not None:
        with m.lod1():
            q = [a + s * w / 2, b + s * w / 2, b + up * (h + .1), a + up * (h + .1)]; _strip(m, q[::-1], 'kawara', d, (0, .2), c); q = [b - s * w / 2, a - s * w / 2, a + up * (h + .1), b + up * (h + .1)]; _strip(m, q[::-1], 'kawara', d, (0, .2), c)
def gable_roof(m, cx, cz, W, D, y, pitch=.45, over=.7, side=.55, band='kawara', c=None, wallband='plaster', wtint=None, axis='x', gables=True, rafters=.6, gutter=True, rh=.24, th=.11, oni=True, wallth=.12):
    """切妻。axis='x': 棟がX方向。y=軒桁高(壁上端)。W,D=壁の外寸"""
    with m.at(cx, 0, cz, 0 if axis == 'x' else PI / 2):
        if axis != 'x': W, D = D, W
        cs = 1 / math.hypot(1, pitch); H = D / 2 * pitch; ye = y - over * pitch + .02; L = (D / 2 + over) / cs; hw = W / 2 + side; f = lambda sg: pw((0, sg * hw), (L, sg * hw))
        for sg in (1, -1): slope(m, (0, ye + th, sg * (D / 2 + over)), (sg, 0, 0), (0, pitch, -sg), L, f(-1), f(1), band, c, over / cs, rafters=rafters, gutter=gutter, th=th, vergeL=True, vergeR=True)
        yr = ye + th + (D / 2 + over) * pitch
        if band == 'kawara': ridge(m, (-hw - .03, yr - .02, 0), (hw + .03, yr - .02, 0), c or WHITE, rh, ends=(oni, oni))
        else: 
            m.box(0, yr + .01, 0, 2 * hw, .05, .3, 'paint', c=c); 
        if gables:
            for sg in (1, -1): 
                q = [(sg * W / 2, y, sg * D / 2), (sg * W / 2, y, -sg * D / 2), (sg * W / 2, y + H + .02, 0)]; m.poly(q, wallband, c=wtint)
                if m.lod is not None:
                    with m.lod1(): m.poly(q, wallband, c=wtint)
                if band == 'kawara':
                    g = [(0, 0), (.16, -.04), (.2, -.2), (.08, -.24), (0, -.42), (-.08, -.24), (-.2, -.2), (-.16, -.04)]; x = sg * (hw + .05); m.poly([(x, yr - .24 + b, -sg * a) for a, b in g][::-1], 'beam')
        return yr
def hip_roof(m, cx, cz, W, D, y, pitch=.45, over=.7, band='kawara', c=None, gable=0, rafters=.6, gutter=True, rh=.24, th=.11, wallband='plaster', axis='x'):
    """寄棟。gable>0 で入母屋(妻の立ち上がり位置: 棟端からの水平距離)"""
    with m.at(cx, 0, cz, 0 if axis == 'x' else PI / 2):
        if axis != 'x': W, D = D, W
        cs = 1 / math.hypot(1, pitch); R = D / 2 + over; ye = y - over * pitch + .02 + th; L = R / cs; hw = W / 2 + over; yr = ye + R * pitch; co = c or WHITE
        # 正背面: 軒幅hw→ gable位置で縮みが止まる
        r = R - gable; xg = hw - r     # xg=妻面のx
        for sg in (1, -1):
            f = lambda s: pw((0, s * hw), (r / cs, s * xg), (L, s * xg)) if gable else pw((0, s * hw), (L, s * (hw - R)))
            slope(m, (0, ye, sg * R), (sg, 0, 0), (0, pitch, -sg), L, f(-1), f(1), band, c, over / cs, rafters=rafters, gutter=gutter, th=th, vergeL=(r / cs if gable else False), vergeR=(r / cs if gable else False))
            Ls = r / cs; g = lambda s: pw((0, s * R), (Ls, s * gable)); slope(m, (sg * hw, ye, 0), (0, 0, -sg), (-sg, pitch, 0), Ls, g(-1), g(1), band, c, over / cs, rafters=rafters, gutter=gutter, th=th)
            if gable:
                yg = ye + r * pitch; x = sg * (xg - .5); q = [(x, yg - .15, sg * gable), (x, yg - .15, -sg * gable), (x, yr - .1, 0)]; m.poly(q, wallband)
                sl = V(-sg, pitch, 0)
                x2 = sg * (xg + .03); m.poly([(x2, yr - .3 + b, -sg * a) for a, b in [(0, 0), (.16, -.04), (.2, -.2), (.08, -.24), (0, -.42), (-.08, -.24), (-.2, -.2), (-.16, -.04)]][::-1], 'beam')
                m.poly([(sg * xg, yg, sg * gable), (sg * xg, yg, -sg * gable), (x, yg + .02, -sg * gable), (x, yg + .02, sg * gable)], band, c=c)
                if m.lod is not None:
                    with m.lod1(): m.poly(q, wallband)
            for sz in (1, -1): ridge(m, (sg * (hw + .02), ye + .02, sz * (R + .02)), (sg * (hw - r + .02), ye + r * pitch + .02, sz * (R - r + .02)), co, rh * .55, .22, ends=(True, False), lod=False)
        xe = xg if gable else hw - R; ridge(m, (-xe - .03, yr - .02, 0), (xe + .03, yr - .02, 0), co, rh)
        return yr
def shed_roof(m, x0, x1, zb, zf, yb, yf, band='tin', c=None, th=.06, side=.15, rafters=0, gutter=False):
    """片流れ(庇)。zb/yb=奥高い側, zf/yf=手前軒先"""
    d = V(0, yb - yf, zb - zf); L = np.linalg.norm(d); sg = 1 if zf > zb else -1; hw = (x1 - x0) / 2 + side; f = lambda s: pw((0, s * hw), (L, s * hw))
    slope(m, ((x0 + x1) / 2, yf, zf), (sg, 0, 0), d / L, L, f(-1), f(1), band, c, L * .9, rafters=rafters, gutter=gutter, th=th, vergeL=band == 'kawara', vergeR=band == 'kawara', eave=True)
    if band != 'kawara':
        n = unit(np.cross(V(sg, 0, 0), d / L)) * -th
        for s in (1, -1): x = (x0 + x1) / 2 + s * hw; q = [V(x, yf, zf), V(x, yb, zb), V(x, yb, zb) + n, V(x, yf, zf) + n]; q = q if s * sg < 0 else q[::-1]; m.poly(q, 'paint', c=c)
def posts(m, xs, z, y0, y1, w=.11, band='beam', c=None, col=False):
    for x in xs: 
        m.bx(x - w / 2, x + w / 2, y0, y1, z - w / 2, z + w / 2, band, c=c, skip='-y+y')
        if col: m.COL(x - w / 2, x + w / 2, y0, y1, z - w / 2, z + w / 2)
def shinkabe(m, x0, x1, z, y0, y1, n, sg=1, w=.11, rails=()):
    """外壁の柱見せ(真壁)"""
    for x in ([x0 + (x1 - x0) * i / n for i in range(n + 1)] if isinstance(n, int) else [x0 + q for q in n]): m.bx(x - w / 2, x + w / 2, y0, y1, z - .02, z + .025, 'beam', skip='-y+y' + ('-z' if sg > 0 else '+z'))
    for y in rails: m.bx(x0, x1, y - .05, y + .05, z - .02, z + .018, 'beam', skip='-x+x' + ('-z' if sg > 0 else '+z'))
def downspout(m, x, z, y1, wallz=None, c=None):
    c = c or m.__dict__.get('gutc', hexc('#6b5a4c')); z2 = wallz if wallz is not None else z; m.tube([(x, y1, z), (x, y1 - .12, z), (x, y1 - .4, z2), (x, .1, z2)], .032, 5, 'paint', c=c, caps=False)
def ac_unit(m, x, z, ry=0, y=0, col=True):
    with m.at(x, y, z, ry):
        m.box(0, .37, 0, .80, .58, .28, 'paint', c=(.9, .89, .84), cells={'+z': 'ac_front'}, skip='-y'); [m.box(q, .04, 0, .08, .08, .34, 'concrete') for q in (-.28, .28)]; m.tube([(.42, .3, -.05), (.52, .32, -.1), (.52, .9, -.17), (.52, 2.0, -.17)], .03, 5, 'paint', c=(.86, .83, .74))
        if col: m.COLc(0, .33, 0, .8, .66, .3)
def lpg(m, x, z, ry=0, n=2):
    with m.at(x, 0, z, ry):
        for i in range(n): q = (i - (n - 1) / 2) * .42; m.lathe([(.17, .0), (.185, .06), (.185, .95), (.15, 1.08), (.06, 1.14), (.06, 1.22), (0, 1.22)], q, 0, 0, 10, 'paint', c=(.62, .63, .62)); m.tube([(q - .09, 1.1, 0), (q - .09, 1.26, 0), (q + .09, 1.26, 0), (q + .09, 1.1, 0)], .012, 4, 'paint', c=(.6, .6, .6))
        m.tube([(-.4 * n / 2, .8, -.16), (.4 * n / 2, .8, -.16)], .01, 4, 'galva'); m.COLc(0, .6, 0, .42 * n, 1.2, .38)
def meter(m, x, y, z, ry=0):
    with m.at(x, y, z, ry): m.box(0, 0, .05, .18, .28, .1, 'paint', c=(.75, .75, .72), cells={'+z': 'meter'}, skip='-z')
def sign(m, cell, x, y, z, w, h, ry=0, d=.05, frame=None, back=False, c=None, posts_=None):
    with m.at(x, y, z, ry):
        m.box(0, 0, 0, w, h, d, 'paint', c=frame or (.5, .48, .44), cells={'+z': cell, **({'-z': cell} if back else {})})
        if m.lod is not None:
            with m.lod1(): m.cellq((-w / 2, -h / 2, d / 2 + .02), (w / 2, -h / 2, d / 2 + .02), (w / 2, h / 2, d / 2 + .02), (-w / 2, h / 2, d / 2 + .02), cell)
def foundation(m, x0, x1, z0, z1, h=.35, band='concrete', c=None): m.bx(x0 - .03, x1 + .03, 0, h, z0 - .03, z1 + .03, band, c=c, skip='-y+y'); 
def door_node(m, name, x, y, z, ry, slide=None, hinge=None):
    ex = dict(door=name); 
    if slide is not None: ex['slide'] = list(slide)
    if hinge is not None: ex['hinge'] = hinge
    return m.part('DOOR_' + name, (x, y, z), ex)
