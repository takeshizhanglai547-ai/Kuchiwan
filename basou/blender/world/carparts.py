"""乗り物の共通部品: 車輪・座席・ハンドル・灯火・鏡・ワイパー・ナンバー・遠景用の簡略形"""
from carkit import *
from contextlib import contextmanager
RUBB = (.55, .55, .56); TYR = (.62, .62, .63); SEATG = (.20, .205, .22); DASH = (.115, .117, .122)
def se(c, e): return np.sign(c) * np.abs(c) ** e
_sc = {}
def sup(e, n, half=False):
    """超楕円の点列。曲がりの強い所へ点を寄せる(少ない点でも角が滑らか)"""
    if (e, n, half) in _sc: return _sc[e, n, half]
    q = np.linspace(-PI / 2, PI / 2, 2001) if half else np.linspace(0, 2 * PI, 4001); r = (np.abs(np.cos(q)) ** (2 / e) + np.abs(np.sin(q)) ** (2 / e)) ** (-e / 2); p = np.stack([r * np.cos(q), r * np.sin(q)], 1); d = np.diff(p, axis=0); L = np.linalg.norm(d, axis=1); a = np.unwrap(np.arctan2(d[:, 1], d[:, 0])); w = L * .35 + np.abs(np.gradient(a)); w = np.r_[0, np.cumsum(w)]; t = np.interp(np.linspace(0, w[-1], n + 1), w, np.arange(len(w))); i = np.round(t).astype(int); o = p[i] if half else p[i][:-1]; _sc[e, n, half] = o; return o
def pad(m, cx, cy, cz, w, h, d, e=.38, n=20, k=8, rot=None, c=SEATG, sw='vinyl', mat='M_plastic', e2=None, taper=0, belly=0):
    """詰め物: 角の丸い超楕円体"""
    A = sup(e, n); B = sup(e2 or e, k, True); G = np.array([np.stack([A[:, 0] * r * w / 2, np.full(n, y * h / 2), A[:, 1] * r * d / 2], 1) for r, y in B])
    if belly: G[..., 1] += belly * (1 - (2 * G[..., 0] / w) ** 2) * (1 - (2 * G[..., 2] / d) ** 2) * (G[..., 1] > 0)
    if taper: G[..., 0] *= 1 - taper * (G[..., 2] / d + .5)
    g = G.reshape(-1, 3); fl = (vnorm(g, _gr(G)) * (g - g.mean(0))).sum() < 0
    with m.at(cx, cy, cz, rot): m.grid(G, close_u=True, mat=mat, c=c, sw=sw, flip=bool(fl))
def rivets(m, pts, n=(0, 1, 0), r=.006, h=.003, seg=6, c=CHR, sw='metal', mat='M_plastic'):
    R = frame(n, (0, 0, 1) if abs(n[1]) > .9 else (0, 1, 0))
    for p in pts:
        with m.at(*p, r=R): m.lathe([(r, 0), (r * .8, h), (0, h * 1.2)], n=seg, ax='z', mat=mat, c=c, sw=sw)
def on(p, n, up=(0, 1, 0)): return dict(x=p[0], y=p[1], z=p[2], r=frame(n, up))
RINGE = 2 * PI - 1e-5
def tyre(m, r, w, ri, n=24, tread='tread', reps=None, grooves=(-.22, 0, .22), side='tside', flat=.40, gd=.012, bulge=.03):
    fx = getattr(m, 'wside', 1) > 0; U = lambda i, t: AT.uv(side, 1 - t if fx else t, [0, .12, .45, .8, 1][i]); hw = w / 2; b = hw * (1 + bulge)
    m.lathe([(ri, -hw * .84), (ri + (r - ri) * .5, -b), (r - .10 * (r - ri), -hw * .93)], n=n, ax='x', arc=RINGE, uvf=lambda i, t: AT.uv(side, t, [0, .45, 1][i]), mat='M_tire', c=TYR)
    for s in (1,): m.lathe([(ri, s * hw * .84), (ri + (r - ri) * .16, s * hw * .97), (ri + (r - ri) * .5, s * b), (ri + (r - ri) * .82, s * hw * .985), (r - .10 * (r - ri), s * hw * .93)], n=n, ax='x', arc=RINGE, uvf=lambda i, t: U(i, t), mat='M_tire', c=TYR, flip=s > 0)
    pr = [(r - .10 * (r - ri), -hw * .93), (r - .022 * r / .28 * .5, -w * .43)]
    for g in grooves: pr += [(r, w * (g - .022)), (r - gd, w * (g - .015)), (r - gd, w * (g + .015)), (r, w * (g + .022))]
    pr += [(r - .022 * r / .28 * .5, w * .43), (r - .10 * (r - ri), hw * .93)]; reps = reps or max(2, round(2 * PI * r / (w * 1.5))); nn = max(4, round(n / reps)); us = [p[1] / w + .5 for p in pr]
    for k in range(reps): m.lathe(pr, n=nn, ax='x', a0=k * 2 * PI / reps, arc=2 * PI / reps, uvf=lambda i, t: AT.uv(tread, us[i], t), mat='M_tire', c=TYR)
def disc(m, r, h, n=20, c=BLK, sw='rubber', ax='x', mat='M_plastic', both=False):
    if h >= 0 or both: m.lathe([(r, h), (0, h)], n=n, ax=ax, c=c, sw=sw, mat=mat)
    if h < 0 or both: m.lathe([(0, h), (r, h)], n=n, ax=ax, c=c, sw=sw, mat=mat)
def nuts(m, n, R, h, r=.008, c=CHR, L=.012, sw='metal', a0=0):
    for i in range(n): a = a0 + i * 2 * PI / n; m.lathe([(r, h), (r, h + L), (r * .6, h + L * 1.15), (0, h + L * 1.15)], y=R * math.cos(a), z=R * math.sin(a), n=6, ax='x', hard='all', c=c, sw=sw)
@contextmanager
def wpart(m, name, x, y, z, r, **ex):
    with m.part(name, (x, y, z), dict(wheel=1, radius=round(r, 3), **ex), ao=False):
        m.wside = 1 if x >= 0 else -1
        with m.at(x, y, z), m.at(sc=(1 if x >= 0 else -1, 1, 1)): yield
def rim_steel(m, ri, w, c=CHR, sw='metal', holes=8, cap=(.72, .73, .74), n=24, nut=4, dish=.10):
    hw = w / 2; P = [(ri * 1.03, hw * .82), (ri * 1.045, hw * .93), (ri * 1.0, hw * .97), (ri * .95, hw * .90), (ri * .90, hw * .55), (ri * .86, hw * (dish + .16)), (ri * .80, hw * (dish + .14)), (ri * .70, hw * (dish + .24)), (ri * .56, hw * (dish + .34)), (ri * .50, hw * (dish + .20)), (ri * .20, hw * (dish + .22))]
    m.lathe(P, n=n, ax='x', hard=(3, 5, 9), c=c, sw=sw); m.lathe([(ri * .24, hw * (dish + .2)), (ri * .235, hw * (dish + .40)), (ri * .20, hw * (dish + .46)), (0, hw * (dish + .48))], n=14, ax='x', hard=(1,), c=cap, sw='chrome' if cap[0] > .5 else 'metal'); nuts(m, nut, ri * .37, hw * (dish + .2), r=ri * .055, L=ri * .08)
    for i in range(holes):
        a = (i + .5) * 2 * PI / holes; e = ri * .085; y, z = ri * .74 * math.cos(a), ri * .74 * math.sin(a)
        with m.at(hw * (dish + .185), y, z, rx(a) @ rz(.30), sc=(1, .72, 1.25)): m.lathe([(e * 1.15, .0005), (e, .003), (e * .9, -.002)], n=9, ax='x', c=tuple(v * .8 for v in c), sw=sw); disc(m, e * .93, .0015, 9, (.008, .008, .009))
    m.lathe([(ri * 1.0, -hw * .8), (ri * .93, -hw * .3), (ri * .93, hw * .1)], n=n, ax='x', c=(.10, .095, .09), sw='rust', flip=True); disc(m, ri * .95, -hw * .28, 16, (.05, .048, .046), 'rust')
def rim_spoke(m, ri, w, k=5, twin=.20, c=(.62, .63, .65), sw='gloss', n=28, sp=.13, hub=.24, out=.90, inn=.55, disk=True, cap='emblem', back=(.035, .035, .037)):
    hw = w / 2; m.lathe([(ri * 1.035, hw * .84), (ri * 1.045, hw * .95), (ri * 1.0, hw * .99), (ri * .955, hw * .93), (ri * .93, hw * .55), (ri * .90, -hw * .75)], n=n, ax='x', hard=(3,), c=c, sw=sw)
    for i in range(k):
        for t in ((-twin, twin) if twin else (0,)):
            a = i * 2 * PI / k; R0, R1 = ri * hub * .6, ri * .945; p = [V(hw * inn, R0 * math.cos(a + t * .2), R0 * math.sin(a + t * .2)), V(hw * (inn * .5 + out * .5), (R0 + R1) / 2 * math.cos(a + t * .75), (R0 + R1) / 2 * math.sin(a + t * .75)), V(hw * out, R1 * math.cos(a + t), R1 * math.sin(a + t))]; u = V(1, 0, 0); b = ri * sp * (.55 if twin else 1)
            m.sweep(p, [(-b, -b * 1.1), (b, -b * 1.1), (b * .82, b * .25), (b * .5, b * .5), (-b * .5, b * .5), (-b * .82, b * .25)], up=u, smooth_path=4, scale=[1.05, .85, 1.1], c=c, sw=sw)
    m.lathe([(ri * hub * 1.15, hw * (inn - .3)), (ri * hub * 1.1, hw * (inn + .1)), (ri * hub * .9, hw * (inn + .2)), (0, hw * (inn + .22))], n=16, ax='x', c=c, sw=sw); nuts(m, 5, ri * hub * .78, hw * (inn + .16), r=ri * .035, L=.004, c=(.2, .2, .2))
    if cap: s = ri * .10; h = hw * (inn + .23) + .001; q = np.arange(10) * PI / 5; P = np.stack([np.full(10, h), s * np.cos(q), s * np.sin(q)], 1); m.add(P, tess_fan(10), uv=[AT.uv(cap, .5 - .5 * math.sin(t), .5 + .5 * math.cos(t)) for t in q], N=np.tile([1, 0, 0], (10, 1)))
    if disk: m.lathe([(ri * .80, hw * .0), (ri * .80, hw * .1), (ri * .36, hw * .1)], n=20, ax='x', hard='all', c=(.55, .53, .51), sw='metal')
    disc(m, ri * .92, -hw * .5, 18, back, both=True)
def rim_cap(m, ri, w, k=9, c=(.70, .71, .73), n=26):
    """樹脂キャップ(飾り穴)"""
    hw = w / 2; m.lathe([(ri * 1.03, hw * .82), (ri * 1.045, hw * .94), (ri * 1.0, hw * .97), (ri * .97, hw * .93)], n=n, ax='x', c=(.55, .55, .56), sw='metal'); m.lathe([(ri * .975, hw * .92), (ri * .955, hw * 1.0), (ri * .86, hw * 1.02)], n=n, ax='x', c=c, sw='gloss'); m.lathe([(ri * .42, hw * .98), (ri * .36, hw * 1.05), (ri * .14, hw * 1.08), (0, hw * 1.08)], n=20, ax='x', c=c, sw='gloss')
    for i in range(k):
        a = i * 2 * PI / k; d = PI / k * .62; e = PI / k * .50; P = []
        for R, t, h in ((.40, d, 1.0), (.62, d * .8, 1.05), (.88, e * 1.35, 1.015)): P.append([V(hw * (h - .09), ri * R * math.cos(a - t * 1.12), ri * R * math.sin(a - t * 1.12)), V(hw * h, ri * R * math.cos(a - t * .8), ri * R * math.sin(a - t * .8)), V(hw * h, ri * R * math.cos(a + t * .8), ri * R * math.sin(a + t * .8)), V(hw * (h - .09), ri * R * math.cos(a + t * 1.12), ri * R * math.sin(a + t * 1.12))])
        G = np.array(P); f = _outN(G, V(1, 0, 0)); m.grid(G, flip=f, c=c, sw='gloss')
    disc(m, ri * .95, hw * .72, 18, (.02, .02, .021)); s = ri * .12; q = np.arange(10) * PI / 5; m.add(np.stack([np.full(10, hw * 1.085), s * np.cos(q), s * np.sin(q)], 1), tess_fan(10), uv=[AT.uv('emblem', .5 - .5 * math.sin(t), .5 + .5 * math.cos(t)) for t in q], N=np.tile([1, 0, 0], (10, 1))); disc(m, ri * .95, -hw * .5, 14, (.04, .038, .036))
def _outN(G, o):
    n = vnorm(G.reshape(-1, 3), _gridf_(G)); return (n @ o).sum() < 0
def _gridf_(G):
    from carkit import _gridf
    return _gridf(G.shape[0], G.shape[1], False)
def wheels4(m, L, fn):
    for nm, (x, y, z, r, w) in zip(('FL', 'FR', 'RL', 'RR'), L):
        with wpart(m, 'WHEEL_' + nm, x, y, z, r): fn(m, r, w, nm)
def arch(m, x0, x1, y, z, r, n=12, c=(.028, .028, .03), a0=-.20, a1=PI + .20):
    """タイヤハウスの内張り(両側)"""
    q = np.linspace(a0, a1, n + 1)
    for s in (1, -1):
        G = np.array([[(s * x, y + r * math.sin(t), z + r * math.cos(t)) for t in q] for x in (x0, x1)]); f = _outN(G, V(0, 0, 0)); N = np.array([[(0, -math.sin(t), -math.cos(t)) for t in q]] * 2).reshape(-1, 3); m.grid(G, N=N, c=c, sw='rubber')
        P = np.vstack([[(s * x0, y, z)], G[0]]); m.add(P, [(0, i, i + 1) for i in range(1, n + 1)], N=np.tile([s, 0, 0], (n + 2, 1)), c=c, sw='rubber')
# ---- 車内
def steering(m, x, y, z, tilt=-.95, r=.188, c=(.05, .05, .052), spokes=((90, 1), (210, 1), (330, 1)), th=.0125, col=.34, horn=.055, n=24, wheelc=None):
    with m.part('STEER', (x, y, z), dict(steer=1, tilt=round(tilt, 3)), ao=False):
        with m.at(x, y, z, rx(tilt)):
            q = np.arange(n) * 2 * PI / n; m.tube(np.stack([r * np.sin(q), 0 * q, r * np.cos(q)], 1), th, 7, closed=True, c=c, sw='vinyl')
            for a, k in spokes: a = math.radians(a - 90); d = V(math.cos(a), 0, math.sin(a)); m.sweep([d * .03 - V(0, .022, 0), d * r * .5 - V(0, .018, 0), d * r * .97], [(-.016, -.004), (.016, -.004), (.013, .005), (-.013, .005)], scale=[1.4, 1, .75], c=c, sw='plastic')
            m.lathe([(horn * .95, -.045), (horn, -.012), (horn * .86, .0), (0, .006)], n=14, c=c, sw='plastic'); m.lathe([(horn * .45, .002), (horn * .4, .0085), (0, .010)], n=12, c=(.3, .3, .31), sw='gloss')
            if col: m.tube([(0, -.03, 0), (0, -col, 0)], [.026, .030], 8, c=(.06, .06, .062), sw='plastic')
def seat(m, x, y, z, w=.46, back=.56, c=SEATG, sw='moq', side='vinyl', head=True, d=.46, tilt=.22, th=.13, low=False):
    """車の座席。y=座面の高さ, z=尻の位置"""
    pad(m, x, y - .055, z + .02, w, th, d, e=.42, e2=.55, c=c, sw=side, belly=-.012); pad(m, x, y - .035, z + .02, w * .62, th * .92, d * .92, e=.4, e2=.5, c=WHITE if sw in ('moq', 'zab') else c, sw=sw, belly=-.02, n=16, k=6)
    R = rx(-PI / 2 - tilt)
    with m.at(x, y - .02, z - d * .43, rx(-tilt)):
        pad(m, 0, back / 2, -.02, w * .96, back, .13, e=.45, e2=.5, c=c, sw=side); pad(m, 0, back / 2 - .01, .008, w * .58, back * .86, .10, e=.42, e2=.5, c=WHITE if sw in ('moq', 'zab') else c, sw=sw, n=16, k=6)
        if head: pad(m, 0, back + .11, -.015, w * .55, .17, .085, e=.5, e2=.6, c=c, sw=side, n=14, k=6); [m.tube([(s * .05, back - .02, -.02), (s * .05, back + .05, -.018)], .006, 5, c=CHR, sw='chrome', caps=False) for s in (1, -1)]
    m.rbox(x, y - .15, z + .02, w * .8, .09, d * .8, r=.02, c=BLK)
def belt(m, x, y0, z, y1, w=.045): m.sweep([(x, y0, z), (x * .99, (y0 + y1) / 2, z - .01), (x * .97, y1, z)], [(-w / 2, 0), (w / 2, 0), (w / 2, .003), (-w / 2, .003)], up=(1, 0, 0), c=(.05, .05, .055), sw='weave')
def dash(m, prof_, x0, x1, n=5, c=DASH, bow=0):
    """ダッシュボード: (z,y)断面を横へ通す。両端は少し奥へ"""
    P = rpoly(prof_, .02, 3); X = np.linspace(x0, x1, n); G = [[(x, p[1], p[0] - bow * (2 * (x - (x0 + x1) / 2) / (x1 - x0)) ** 2) for p in P] for x in X]; G = np.array(G); f = _outN(np.concatenate([G, G[:, :1]], 1), V(0, 0, 0)); g = G.reshape(-1, 3); o = (vnorm(g, _gr(G)) * (G - G.mean(1, keepdims=True)).reshape(-1, 3)).sum() < 0; m.grid(G, close_u=True, flip=bool(o), c=c, sw='vinyl')
    T = tess(P); [m.add(np.array(G[i]), T, c=c, sw='vinyl', N=np.tile([s, 0, 0], (len(P), 1))) for i, s in ((0, -1), (-1, 1))]
def _gr(G):
    from carkit import _gridf
    return _gridf(G.shape[0], G.shape[1], True)
def lever(m, a, b, r=.007, knob=.018, c=GRY, kc=BLK, bend=None): m.tube([a, *( [bend] if bend else []), b], r, 6, c=c, sw='metal', smooth_path=6 if bend else 0); m.ball(*b, knob, 9, 6, sc=(1, 1.25, 1), c=kc, sw='gloss')
def doorcard(m, x, y0, y1, z0, z1, s, c=(.17, .172, .18)):
    m.rbox(s * x, (y0 + y1) / 2, (z0 + z1) / 2, .03, y1 - y0, z1 - z0, r=.014, c=c, sw='vinyl'); m.rbox(s * (x - .03), y0 + (y1 - y0) * .62, (z0 + z1) / 2 - .02, .06, .05, (z1 - z0) * .5, r=.02, c=tuple(v * .7 for v in c), sw='vinyl'); m.rbox(s * (x - .02), y1 - .05, z1 - .16, .02, .022, .10, r=.006, c=CHR, sw='chrome'); m.rbox(s * (x - .018), y0 + .07, (z0 + z1) / 2, .02, .10, (z1 - z0) * .7, r=.01, c=tuple(v * .8 for v in c))
# ---- 車外の部品
def face_cell(m, cell, w, h, z=0, mat='M_plastic', c=WHITE, sub=(0, 0, 1, 1)): m.plate((-w / 2, -h / 2, z), (w / 2, -h / 2, z), (w / 2, h / 2, z), (-w / 2, h / 2, z), cell, sub, mat=mat, c=c)
def nplate(m, p, n, i, w=.33, h=.165):
    with m.at(**on(p, n)): m.rbox(0, 0, 0, w + .008, h + .008, .006, r=.002, c=(.7, .7, .7), sw='metal'); face_cell(m, f'plate{i}', w, h, .0035); [m.lathe([(.006, .0035), (.0055, .007), (0, .008)], x=s * w * .30, y=h * .333, n=6, ax='z', c=CHR, sw='metal') for s in (1, -1)]
def round_lamp(m, p, n, r, depth=.05, rimc=CHR, sw='chrome', rim=.010, lens='M_glass', nseg=22, bulge=.18, bulb=True, bezel=True, shell=None):
    """丸い前照灯: 鏡・電球・レンズ・縁"""
    with m.at(**on(p, n)):
        m.lathe([(0, -depth), (r * .45, -depth * .86), (r * .8, -depth * .45), (r, 0)], n=nseg, ax='z', flip=True, sw='refl', uvf=lambda i, t: AT.uv('refl', .5 + (.0, .22, .4, .5)[i] * math.cos(2 * PI * t), .5 + (.0, .22, .4, .5)[i] * math.sin(2 * PI * t)))
        if bulb: m.ball(0, 0, -depth * .55, r * .16, 8, 5, sc=(1, 1, 1.4), c=(1, .97, .86), sw='gloss')
        m.lathe([(r, .001), (r * .8, r * bulge * .5), (r * .45, r * bulge * .85), (0, r * bulge)], n=nseg, ax='z', mat=lens, c=WHITE); [m.sweep([(x, -math.sqrt(max(0, 1 - (x / r / .97) ** 2)) * r * .93, .002 + r * bulge * .4 * (1 - (x / r) ** 2) - .003), (x, 0, r * bulge * (1 - (x / r) ** 2) * .9 - .002), (x, math.sqrt(max(0, 1 - (x / r / .97) ** 2)) * r * .93, .002 + r * bulge * .4 * (1 - (x / r) ** 2) - .003)], [(-.0012, 0), (.0012, 0), (0, .0015)], up=(1, 0, 0), smooth_path=5, mat='M_glass', c=(.8, .85, .9)) for x in np.linspace(-r * .7, r * .7, 7)] if r > .05 else None
        if bezel: m.lathe([(r * .97, -.004), (r * .985, .004), (r + rim * .5, .006), (r + rim, .0), (r + rim, -.012)], n=nseg, ax='z', c=rimc, sw=sw, flip=True)
        if shell: L, sc, smat = shell; m.lathe([(r + rim, -.010), (r + rim * .9, -L * .35), (r * .7, -L * .8), (r * .35, -L), (0, -L * 1.02)], n=nseg, ax='z', mat=smat, c=sc, flip=True)
def box_lamp(m, p, n, w, h, sw='lensr', d=.02, frame_=(.04, .04, .042), r=.008, up=(0, 1, 0), div=None):
    """四角い灯: 台座+色レンズ。div=[(幅の割合, レンズ)…]"""
    with m.at(**on(p, n, up)):
        m.rbox(0, 0, d * .2, w + .012, h + .012, d * .7, r=.004, c=frame_); x = -w / 2; L = div or [(1, sw)]
        for f, s in L: a = w * f; m.rbox(x + a / 2, 0, d * .6, a - .003, h, d * .8, r=min(r, d * .39), mat='M_lamp', c=WHITE, sw=s); x += a
def mirror(m, p, base, w=.10, h=.17, c=BLK, mat='M_plastic', sg=1, arm=.008, d=.05, sw='plastic'):
    """ドアミラー。p=鏡筒の中心(後ろ向きの鏡), base=取付点"""
    m.tube([base, (np.array(base) + p) / 2 + V(0, -.012, .012), V(p) + (0, -h * .2, .01)], [arm * 1.6, arm, arm * 1.2], 7, c=BLK, sw='plastic', smooth_path=5)
    with m.at(*p, ry(-sg * .10)): pad(m, 0, 0, .008, w, h, d, e=.55, e2=.6, n=18, k=8, c=c, mat=mat, sw=sw, rot=rx(0)); P = rpoly([(-w * .43, -h * .43), (w * .43, -h * .43), (w * .43, h * .43), (-w * .43, h * .43)], .02, 3); Q = np.hstack([P, np.full((len(P), 1), -d * .46)]); m.add(Q * [1.07, 1.05, 1], tess(P), N=np.tile([0, 0, -1], (len(P), 1)), c=(.02, .02, .021), sw='rubber'); m.add(Q - [0, 0, .003], tess(P), N=np.tile([0, 0, -1], (len(P), 1)), c=(.88, .92, .95), sw='chrome')
def wiper(m, S, pv, tip, blade, dirn=(0, 0, -1), off=.012, c=(.03, .03, .032)):
    """腕+ゴム。pv/tip=面上の(x,y)→投影。blade=長さ"""
    h0, n0 = S.hit(*[(pv[0], pv[1], 9), (0, 0, -1)], 18); h1, n1 = S.hit((tip[0], tip[1], 9), (0, 0, -1), 18)
    if h0 is None or h1 is None: print('  wiper miss', m.id); return
    m.lathe([(.013, 0), (.012, .016), (.006, .02), (0, .02)], *h0, n=8, c=c); m.sweep([h0 + n0 * .016, (h0 + h1) / 2 + n1 * (off + .012), h1 + n1 * (off + .004)], [(-.005, -.002), (.005, -.002), (.004, .003), (-.004, .003)], up=n1, smooth_path=5, scale=[1.3, 1, .7], c=c); d = unit(h1 - h0); a = unit(d * 1 + np.cross(n1, d) * .12); P = []
    for t in np.linspace(-.5, .5, 6): q = h1 + a * t * blade; g, n = S.hit((q[0], q[1], 9), (0, 0, -1), 18); P.append((g if g is not None else q) + n1 * .004)
    m.sweep(P, [(-.003, -.003), (.003, -.003), (.004, .008), (-.004, .008)], up=n1, c=c, sw='rubber')
def handle(m, S, z, y, L=.13, h=.028, sgs=(1, -1), c=BLK, mat='M_plastic', sw='plastic', key=True):
    """彫り込み+取っ手"""
    for s in sgs:
        p, n = S.side(z, y, s)
        if p is None: continue
        with m.at(**on(p, n)):
            m.rbox(0, 0, 0, L * 1.12, h * 1.7, .004, r=.0018, c=(.03, .03, .032)); pad(m, 0, .004, .014, L, h, .018, e=.35, e2=.6, n=14, k=6, c=c, mat=mat, sw=sw)
            if key: m.lathe([(.009, .002), (.009, .005), (0, .005)], x=-s * L * .72, n=8, ax='z', c=CHR, sw='metal')
def pipe(m, P, r=.022, c=(.28, .25, .22), sw='rust', n=10, hollow=True, k=8):
    m.tube(P, r, n, c=c, sw=sw, smooth_path=k, caps=False); a, b = V(P[-2]), V(P[-1]); d = unit(b - a)
    with m.at(**on(b, d, (0, 1, 0) if abs(d[1]) < .9 else (0, 0, 1))): m.lathe([(r, 0), (r * .82, 0), (r * .8, -.05)], n=n, ax='z', hard='all', c=(.03, .028, .026), sw='rubber')
def lamps(m, hx, hy, hz, tx, ty, tz):
    for s, n in ((1, 'L'), (-1, 'R')): m.EMP('LIGHT_HEAD_' + n, s * hx, hy, hz); m.EMP('LIGHT_TAIL_' + n, s * tx, ty, tz, PI)
def SEAT(m, i, x, y, z): m.EMP(f'SEAT_{i}', x, y, z, seat=i)
def lodhull(m, f, lo, hi, tris=420, colfn=None, h=.05, mat='M_paint'):
    """遠景: 同じ陰関数を粗く。colfn(重心,法線)->(材質,色)の番号 → 分けて登録"""
    P, F = nets(f, lo, hi, h); P, F = decimate(P, F, tris); g = np.stack([f(P + d) - f(P - d) for d in np.eye(3) * 6e-4], -1) / 1.2e-3; P = P - g * (np.clip(f(P), -.06, .06) / np.maximum((g ** 2).sum(-1), .05))[:, None]; ct = P[F].mean(1); a, b, c = (P[F[:, i]] for i in range(3)); n = unit(np.cross(b - a, c - a)); N = unit(np.stack([f(P + d) - f(P - d) for d in np.eye(3) * .02], -1)); lab = np.array([colfn(x, y) for x, y in zip(ct, n)], dtype=object); key = [str(tuple(l)) for l in lab]
    for k in sorted(set(key)): i = [j for j, q in enumerate(key) if q == k]; mt, cc = lab[i[0]]; u, inv = np.unique(F[i], return_inverse=True); m.add(P[u], inv.reshape(-1, 3), mt, cc, N=N[u], sw='plastic' if mt == 'M_plastic' else 'gloss')
def lodwheel(m, x, y, z, r, w, n=10, c=(.5, .5, .51)):
    s = 1 if x >= 0 else -1; m.lathe([(r * .6, s * w * .4), (r, s * w * .42), (r, -s * w * .42)], x, y, z, n=n, ax='x', mat='M_plastic', c=(.035, .035, .036), sw='rubber'); m.lathe([(r * .62, s * w * .38), (0, s * w * .3)], x, y, z, n=n, ax='x', c=c, sw='metal')
# ---- 車体の組み立て
ANY = lambda c, n: np.ones(len(c), bool)
SIDE = lambda c, n: (np.abs(n[:, 0]) > .35)
FRONT = lambda c, n: n[:, 2] > .25
BACK = lambda c, n: n[:, 2] < -.3
def lampbay(m, T, name, depth=.05, bulbs=(), wall=(.86, .87, .88), lens='M_glass', seal=.006, lc=WHITE, back=None, sealc=(.03, .03, .032), rows=5):
    """くりぬいた灯の部屋: 縁から奥へ丸くくぼむ反射鏡+電球+透明レンズ。bulbs=[(x,y,z,r)] は奥に置く小さな丸い鏡"""
    P, F = T.sub(name); N = T.grad(P); d = V(0, 0, 1) if back is None else V(0, 0, -1)
    def go(sg):
        for L, cl in loops(F):
            p = P[L] - N[L] * .004; c = p.mean(0); c = c - d * (c @ d) + d * (p @ d).min(); G = []; t_ = np.linspace(0, 1, rows + 1)
            for t in t_: e = 1 - t ** 1.6; G.append(c + (p - c) * e - d * depth * math.sqrt(max(0, 1 - e ** 2.4)))
            G = np.array(G); g = G.reshape(-1, 3); n = vnorm(g, _gr(G)); n = n if (n @ d).sum() > 0 else -n; q = (p - c); ang = np.arctan2(q[:, 1], q[:, 0]); uvg = [[AT.uv('refl', .5 + .48 * (1 - t) * math.cos(a), .5 + .48 * (1 - t) * math.sin(a)) for a in ang] for t in t_]; m.grid(G, close_u=True, N=n, mat='M_plastic', c=wall, sw='refl', uvg=uvg)
            if not bulbs: m.ball(*(c - d * depth * .55), min(.012, depth * .3), 8, 5, c=(1, .97, .86), sw='gloss')
        for x, y, z, r in bulbs: round_lamp(m, V(x, y, z), d, r, r * .75, lens='M_glass', bezel=True, rim=r * .10)
    from carkit import _mir; _mir(m, T.mirror, go); glass(m, T, name, off=-.0015, mat=lens, c=lc, seal=seal, seal_h=.002, sealc=sealc)
def lenspanel(m, T, name, sw='lensr', gap=.004, off=.004): panel(m, T, name, 'M_lamp', gap=gap, bev=.004, depth=.022, off=off, sw=sw)
def cluster(m, x, y, z, w=.24, h=.12, tilt=.35, cell='gauge', hood=True):
    with m.at(**on((x, y, z), (0, math.sin(tilt), -math.cos(tilt)))): face_cell(m, cell, w, h, .001); m.rbox(0, 0, -.02, w + .03, h + .03, .035, r=.012, c=(.03, .03, .032))
    if hood: m.sweep([(x - w * .62, y - h * .3, z - .03), (x - w * .5, y + h * .62, z - .035), (x, y + h * .78, z - .045), (x + w * .5, y + h * .62, z - .035), (x + w * .62, y - h * .3, z - .03)], [(-.045, -.006), (.045, -.006), (.045, .006), (-.045, .006)], up=(0, 0, 1), smooth_path=12, c=DASH, sw='vinyl')
def shifter(m, x, y, z, h=.26, lean=(0, -.06), boot=.05): m.lathe([(boot, 0), (boot * .9, .02), (boot * .45, .05), (boot * .25, .07)], x, y, z, n=12, c=(.04, .04, .042), sw='rubber'); lever(m, (x, y + .05, z), (x + lean[0], y + h, z + lean[1]), .006, .019)
def pedals(m, x, y, z, n=3): [(m.rbox(x + (i - (n - 1) / 2) * .10, y, z, .062, .062, .010, r=.003, rot=rx(-.5), c=(.05, .05, .05), sw='rubber'), m.tube([(x + (i - (n - 1) / 2) * .10, y + .01, z + .01), (x + (i - (n - 1) / 2) * .10, y + .16, z + .12)], .006, 5, c=GRY, sw='metal')) for i in range(n)]
def rmirror(m, x, y, z, w=.20, h=.055):
    m.tube([(x, y + .06, z + .04), (x, y + .01, z)], .006, 5, c=BLK); pad(m, x, y, z, w, h, .022, e=.5, n=16, k=5, c=BLK, sw='plastic'); m.plate((x + w * .45, y - h * .4, z - .0115), (x - w * .45, y - h * .4, z - .0115), (x - w * .45, y + h * .4, z - .0115), (x + w * .45, y + h * .4, z - .0115), 'chrome', c=(.8, .85, .88))
def omamori(m, x, y, z, c=(.75, .1, .12)): m.tube([(x, y, z), (x + .004, y - .07, z)], .0012, 4, c=(.9, .85, .7)); pad(m, x + .004, y - .10, z, .028, .046, .008, e=.6, n=10, k=4, c=c, sw='weave')
def mudflap(m, x, y, z, w=.17, h=.24, c=(.05, .05, .052)): m.sweep([(x, y, z), (x, y - h * .5, z - .012), (x, y - h, z - .035)], [(-w / 2, -.003), (w / 2, -.003), (w / 2, .003), (-w / 2, .003)], up=(0, 0, -1), smooth_path=4, c=c, sw='rubber')
def qside(z0, z1, y0, y1, s, x=.3): return ((s * x, y0, z0 if s < 0 else z1), (s * x, y0, z1 if s < 0 else z0), (s * x, y1, z1 if s < 0 else z0), (s * x, y1, z0 if s < 0 else z1), (-s, 0, 0))
def qfront(x0, x1, y0, y1, z=1.): return ((x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), (0, 0, -1))
def qback(x0, x1, y0, y1, z=-1.): return ((x1, y0, z), (x0, y0, z), (x0, y1, z), (x1, y1, z), (0, 0, 1))
def boxf(x0, x1, y0, y1, z0, z1): c = V((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); h = V(x1 - x0, y1 - y0, z1 - z0) / 2; return lambda P: (np.abs(P - c) - h).max(-1)
def strip(m, S, cell, z0, z1, y0, y1, s, n=3, nx=8, ny=3, k0=0, **k):
    """横に続く汚れ: 絵を左右反転しながらつなぐ(継ぎ目が出ない)"""
    e = np.linspace(z0, z1, n + 1)
    for i in range(n): decal(m, S, cell, *qside(e[i], e[i + 1], y0, y1, s), nx, ny, flip=((i + k0) % 2 == 1) ^ (s < 0), **{'sub': (.08, 0, .92, 1), 'fade': (.12 * ((i == n - 1) if s > 0 else (i == 0)), 0, .12 * ((i == 0) if s > 0 else (i == n - 1)), 0), **k})
def grime(m, S, wheels, z0, z1, ylo, r=.30, seed=1, rust=1, mud=1., low=.17, col=WHITE, op=1.):
    """泥はね・さび・すり傷(両側で別の配置)"""
    g = np.random.default_rng(seed)
    for s in (1, -1):
        for z, y, *_ in wheels: decal(m, S, 'mudarch', *qside(z - r * 1.6, z + r * 1.6, y - r * .1, y + r * 1.8, s), 14, 9, col=col, flip=s < 0, op=op)
        strip(m, S, 'mudlow', z0, z1, ylo, ylo + low * mud, s, max(2, round((z1 - z0) / .85)), 9, 3, k0=int(s > 0), col=col, op=op)
        for _ in range(rust): z = g.uniform(z0 + .2, z1 - .3); y = g.uniform(ylo + .1, ylo + .35); decal(m, S, 'rustspot', *qside(z, z + .14, y, y + .10, s), 3, 2)
        z = g.uniform(z0 + .1, z1 - .7); y = ylo + g.uniform(.12, .3); decal(m, S, 'scratch', *qside(z, z + .5, y, y + .16, s), 6, 2)
def girth(S, y, cz, a0, a1, n, r=9.):
    """高さ y の輪郭。中心(0,y,cz) へ向けて外から当てる。角度は +Z から +X へ"""
    o = []
    for a in np.linspace(a0, a1, n):
        d = V(math.sin(a), 0, math.cos(a)); h, k = S.hit(V(0, y, cz) + d * 3.2, -d, 3.2, .02)
        if h is not None: o.append((h, k))
    return o
def mould(m, pts, w=.03, h=.010, c=(.035, .035, .037), sw='rubber', mat='M_plastic', smooth=0):
    """面に沿うモール(かまぼこ断面)。pts=[(点,法線)…]"""
    P = np.array([p for p, n in pts]); N = np.array([n for p, n in pts]); T = unit(np.gradient(P, axis=0)); U = unit(np.cross(N, T)); Sx = [(-.5, -.1, (-1, .2)), (-.42, .7, (-.6, .8)), (0, 1, (0, 1)), (.42, .7, (.6, .8)), (.5, -.1, (1, .2))]
    G = np.array([P + U * a * w + N * b * h for a, b, _ in Sx]); Q = np.array([unit(U * q[0] + N * q[1]) for _, _, q in Sx]); m.grid(G, N=Q.reshape(-1, 3), c=c, sw=sw, mat=mat)
    for i, s in ((0, -1), (-1, 1)): m.add(G[:, i], [(0, j, j + 1) for j in range(1, 4)], mat, c, N=np.tile(T[i] * s, (5, 1)), sw=sw)
def shut(m, S, pts, s=1, w=.004, c=(.02, .02, .021)):
    """片側だけの継ぎ目(給油口など): 面上の細い溝に見せる線。pts=[(z,y)…]閉じる"""
    L = [S.side(z, y, s) for z, y in pts]; L = [q for q in L if q[0] is not None]; P = np.array([p + n * .0006 for p, n in L]); N = np.array([n for p, n in L]); T = unit(np.roll(P, -1, 0) - np.roll(P, 1, 0)); U = unit(np.cross(N, T)); m.grid(np.array([P - U * w / 2, P + U * w / 2]), close_u=True, N=np.vstack([N, N]), c=c, sw='rubber')
GLS = (.045, .055, .058)
def carlod(wins, low=.40, sidec=None):
    """遠景の塗り分け: wins=[(多角形, 軸, 向き)] を窓の色に"""
    q = [(psdf(p), ax, d) for p, ax, d in wins]
    def g(c, n):
        for s, ax, d in q:
            u, v = ((c[2], c[1]), (c[0], c[2]), (c[0], c[1]))[ax]; ok = abs(n[0]) > .45 if ax == 0 else n[2] * d > .3
            if ok and s(np.array([u]), np.array([v]))[0] < .015: return ('M_plastic', GLS)
        if c[1] < low: return ('M_plastic', (.06, .06, .062))
        return ('M_paint', WHITE) if sidec is None else sidec(c, n)
    return g
def lodlamp(m, x, y, z, w, h, d, sw): m.plate((x - d * w / 2, y - h / 2, z), (x + d * w / 2, y - h / 2, z), (x + d * w / 2, y + h / 2, z), (x - d * w / 2, y + h / 2, z), sw, mat='M_lamp')
