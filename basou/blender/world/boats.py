"""漁船(boat_fishing 9.5m)と和船(boat_small 5.6m)。原点=喫水線の中央、舳先=+Z。形は carkit の道具で組む。
props 群へは props.py の1行 `import boats` 経由で、kit.Model に移し替えて渡す(BUILDERS)。
単体で見る: python boats.py atlas / python boats.py boat_fishing,boat_small → A2/out/b/*.glb → carpack.mjs --dir=b --atlas=boat"""
import os, sys, math, json, time, contextlib
import carkit, carparts, car_atlas as CA
from carparts import *
SCR = CA.SCR; OUTB = os.path.join(SCR, 'out')
# ================= 絵 =================
def pack2(L, w, h, q=16):
    """段差詰め(空いた所へ低い位置から置く)"""
    sk = np.zeros(w // q, int); o = {}
    for n, a, b, *_ in sorted(L, key=lambda e: (-e[2], -e[1])):
        k = -(-a // q); t = [int(sk[i:i + k].max()) for i in range(len(sk) - k + 1)]; i = int(np.argmin(t)); assert t[i] + b <= h, ('atlas full', n); o[n] = (i * q, t[i], a, b); sk[i:i + k] = t[i] + b
    return o
class Atlas:
    """car_atlas と同じ使い方の、船だけの小さなアトラス"""
    W = H = 1024; DW, DH = 512, 512
    LIST = [('hull', 512, 512, 2.0), ('plank', 512, 256, 1.6), ('gel', 256, 256, 1.2), ('deck', 256, 256, 1.0), ('wood', 256, 128, .8), ('fbox', 256, 128, .5), ('tarp', 128, 128, .5), ('rust', 128, 128, .5), ('rustpaint', 128, 128, .5), ('galv', 128, 128, .6), ('metal', 128, 128, .5), ('rubber', 128, 128, .5), ('plastic', 128, 128, .5), ('net', 128, 128, .16), ('weave', 128, 128, .4), ('tread', 128, 128, .3), ('kago', 128, 64, .3), ('rope', 64, 64, .10), ('scr', 128, 96, .3), ('gauge', 128, 64, .3), ('vinyl', 64, 64, .3), ('refl', 64, 64, .22), ('lens', 64, 64, .2), ('lensr', 64, 64, .13), ('lensg', 64, 64, .13), ('gloss', 32, 32, .5), ('chrome', 32, 32, .5), ('radiator', 64, 64, .3), ('moq', 64, 64, .3)]
    DLIST = [('t_name', 512, 128), ('t_reg', 256, 48), ('t_port', 128, 64), ('rustrun', 128, 128), ('streak', 256, 128), ('scuff', 256, 96), ('weed', 512, 96)]
    def __init__(s): s.CELL = pack2(s.LIST, s.W, s.H); s.DCELL = pack2(s.DLIST, s.DW, s.DH); s.SW = {e[0]: (e[3] or .5) for e in s.LIST}
    def cell(s, n): return s.CELL[n]
    def uv(s, n, u, v, alpha=False):
        x, y, w, h = s.DCELL[n] if alpha else s.CELL[n]; W, H = (s.DW, s.DH) if alpha else (s.W, s.H); return ((x + 1.5 + (w - 3) * u) / W, 1 - (y + 1.5 + (h - 3) * (1 - v)) / H)
BA = Atlas()
@contextlib.contextmanager
def atlas():
    o = carkit.AT, carparts.AT; carkit.AT = carparts.AT = BA
    try: yield
    finally: carkit.AT, carparts.AT = o
def paint():
    from PIL import Image
    from scipy.ndimage import gaussian_filter
    from common import noise, smooth
    ph, acg, lum, nrm, Cv = CA.ph, CA.acg, CA.lum, CA.nrm, CA.Cv; W = BA.W; src = {k: Image.open(os.path.join(OUTB, f'car_atlas_{k}.png')).convert('RGB') for k in ('base', 'orm', 'normal')}; o = {k: np.asarray(Image.new('RGB', (W, W), (128, 180, 255) if k == 'normal' else (128, 128, 128)), float) / 255 for k in src}; o['orm'] = np.ones((W, W, 3)) * [1, .7, 0]
    def put(n, b, rough=.6, metal=0., nm=None):
        x, y, w, h = BA.CELL[n]; b = np.asarray(b, float); o['base'][y:y + h, x:x + w] = np.clip(b if b.ndim == 3 else b[..., None], 0, 1); o['orm'][y:y + h, x:x + w, 1] = np.clip(rough, .02, 1); o['orm'][y:y + h, x:x + w, 2] = np.clip(metal, 0, 1); o['normal'][y:y + h, x:x + w] = (.5, .5, 1) if nm is None else nm
    for n, a, b, _ in BA.LIST:     # 車のアトラスから写す
        if n in CA.CELL:
            X, Y, w0, h0 = CA.CELL[n]; x, y, w, h = BA.CELL[n]
            for k in o: o[k][y:y + h, x:x + w] = np.asarray(src[k].crop((X, Y, X + w0, Y + h0)).resize((w, h), Image.LANCZOS), float) / 255
    s = 512; gr = lum(acg('SurfaceImperfections003', 'Color', s)); gr = gr / gr.max(); lk = lum(acg('Leaking003', 'Opacity', s)); lk = np.clip(lk / np.percentile(lk, 99), 0, 1); l5 = lum(acg('Leaking005', 'Opacity', s)); l5 = np.clip(l5 / np.percentile(l5, 99), 0, 1)
    # 船側: 縦は実寸(下端 y=-0.5m, 上端 y=+1.5m)。喫水のぬめり・縁から垂れる汚れ・白い塗膜の粉吹き
    yy = 1 - (np.arange(s)[:, None] + .5) / s; Y = yy * 2 - .5; n1 = noise(s, s, 5, 5, 3); n2 = noise(s, s, 40, 30, 4, 1.2); nh = noise(s, s, 120, 60, 5, 1.); b = np.ones((s, s, 3)) * (.95 - .10 * gr[..., None] * [.8, 1, 1.25] - .05 * n1[..., None])
    dr = np.clip(np.roll(l5, 40, 0) * .8 + lk * .35, 0, 1) * smooth(.0, .5, Y) * .34; b = b * (1 - dr[..., None]) + np.array([.42, .38, .31]) * dr[..., None]
    wl = smooth(.26, .04, Y + (n2 - .5) * .16 + (n1 - .5) * .10); b = b * (1 - wl[..., None] * .62) + np.array([.36, .37, .24]) * wl[..., None] * .62; wd = smooth(.10, .02, Y + (n2 - .5) * .10) * smooth(.34, .62, nh * .5 + n2 * .5); b = b * (1 - .55 * wd[..., None]) + np.array([.17, .20, .11]) * .55 * wd[..., None]
    un = smooth(.02, -.02, Y); bar = smooth(.66, .72, noise(s, s, 60, 60, 6, 1.1)) * un; b = b * (1 - bar[..., None] * .7) + np.array([.72, .70, .62]) * bar[..., None] * .7; put('hull', b, .34 + .30 * gr + .3 * wl, 0, nrm(gaussian_filter(n1 * .35 + bar * .22 + wl * nh * .10, 1.), .22))
    g = gr[::2, ::2]; m1 = noise(256, 256, 4, 4, 7); d2 = l5[::2, ::2]; put('gel', .94 - .12 * g[..., None] * [.8, 1, 1.25] - .16 * (d2 * (.4 + .6 * m1))[..., None] * [.8, 1, 1.3], .34 + .3 * g, 0, nrm(noise(256, 256, 4, 4, 8), .12))
    # 甲板: 滑り止めの粒 + 踏み跡・魚の汚れ
    q = noise(256, 256, 128, 128, 9, 1.); f = noise(256, 256, 4, 4, 10); f2 = noise(256, 256, 22, 22, 11, 1.3); st = smooth(.48, .75, f * .6 + f2 * .4); put('deck', .90 - .10 * g[..., None] - .30 * st[..., None] * [.8, 1, 1.3] - .06 * q[..., None], .72 + .15 * st, 0, nrm(gaussian_filter(q, .7), .55))
    # 風雪にさらされた杉板(木目は横)。継ぎ目の槙肌と釘頭は幾何で足す
    rw = np.asarray(Image.open(f'{CA.CC}/ph/weathered_planks/weathered_planks_diff_1k.jpg').convert('RGB').rotate(90).resize((512, 512), Image.LANCZOS), float)[:256] / 255; r2 = np.rot90(ph('rough_wood', s=512))[:256]; L = lum(r2); L = L / L.mean(); gn = noise(256, 512, 90, 4, 12, 1.4); pb = np.array([.56, .485, .40]) * (L[..., None] ** 1.15) * (.86 + .28 * gn[..., None]); w1 = smooth(.5, .8, noise(256, 512, 3, 5, 13)); pb = pb * (1 - .38 * w1[..., None]) + np.array([.60, .60, .57]) * lum(pb)[..., None] / .49 * .38 * w1[..., None]; put('plank', pb, .82, 0, np.rot90(ph('rough_wood', 'nor_gl', 512))[:256][..., [1, 0, 2]])
    c = Cv(128, 128, (52, 104, 176), 2); [c.l([(0, i * 4), (128, i * 4)], (40, 86, 156), 1.4) for i in range(32)]; [c.l([(i * 4, 0), (i * 4, 128)], (66, 122, 194), 1.2) for i in range(32)]; a = c.a(); t = noise(128, 128, 5, 5, 14); a = a * (1 - .35 * t[..., None]) + np.array([.62, .66, .70]) * .28 * t[..., None]; put('tarp', a, .55, 0, nrm(gaussian_filter(lum(a), .6), .6))
    c = Cv(256, 128, (238, 240, 238)); c.r(6, 6, 250, 122, None, 5, (214, 218, 216), 2); c.t('八重咲漁協', 128, 44, 36, (30, 84, 160), 'no', 220); c.t('鮮魚  取扱注意', 128, 92, 22, (30, 84, 160), 'nb', 200); a = c.a(); put('fbox', a * (1 - .16 * noise(128, 256, 8, 5, 15)[..., None] * [.8, 1, 1.3]), .72, 0, nrm(noise(128, 256, 50, 26, 16, 1.), .12))
    c = Cv(128, 64, (60, 110, 178), 3); [c.r(4 + i * 12, 14 + j * 11, 13 + i * 12, 21 + j * 11, (18, 30, 48), 1.5) for i in range(10) for j in range(4)]; c.r(0, 0, 128, 8, (74, 128, 198)); a = c.a(); put('kago', a * (1 - .25 * noise(64, 128, 6, 4, 17)[..., None]), .5, 0, nrm(gaussian_filter(lum(a), .8), 1.4))
    x, y, w, h = BA.CELL['lensa'] if 'lensa' in BA.CELL else BA.CELL['lensr']; R = o['base'][y:y + h, x:x + w]; X, Y0, w2, h2 = BA.CELL['lensg']; o['base'][Y0:Y0 + h2, X:X + w2] = np.clip(R[..., [1, 0, 1]] * [1., .85, .9] + [.0, .04, .02], 0, 1); o['orm'][Y0:Y0 + h2, X:X + w2] = o['orm'][y:y + h, x:x + w]; o['normal'][Y0:Y0 + h2, X:X + w2] = o['normal'][y:y + h, x:x + w]
    sv = lambda a, n: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(os.path.join(OUTB, n), compress_level=3); [sv(v, f'boat_{k}.png') for k, v in o.items()]
    D = np.zeros((BA.DH, BA.DW, 4)); D[..., :3] = .4; C = np.asarray(Image.open(os.path.join(OUTB, 'car_decal.png')).convert('RGBA'), float) / 255
    def dp(n, rgb, a): x, y, w, h = BA.DCELL[n]; a = np.asarray(a).copy(); a[:2] = a[-2:] = 0; a[:, :2] = a[:, -2:] = 0; D[y:y + h, x:x + w, :3] = rgb; D[y:y + h, x:x + w, 3] = np.clip(a, 0, 1)
    def tx(n, t, fg, k, wear, sd):
        from PIL import ImageDraw
        x, y, w, h = BA.DCELL[n]; im = Image.new('L', (w * 4, h * 4)); d = ImageDraw.Draw(im); F = CA.font(k, h * 4 * .86); q = d.textlength(t, F); F = CA.font(k, h * 4 * .86 * min(1, w * 4 * .96 / q)); d.text((w * 2, h * 2), t, 255, F, anchor='mm'); a = np.asarray(im.resize((w, h), Image.LANCZOS), float) / 255; dp(n, np.array(fg, float) / 255 * np.ones((h, w, 1)), a * (1 - wear * smooth(.50, .70, noise(h, w, h / 5, w / 5, sd, 1.1))))
    tx('t_name', '第八梅丸', (22, 26, 40), 'yj', .45, 1); tx('t_reg', 'YE3-4182', (20, 24, 34), 'la', .30, 2); tx('t_port', '八重咲', (22, 26, 40), 'yj', .45, 3)
    for n in ('rustrun',): X, Y0, w0, h0 = CA.DCELL[n]; x, y, w, h = BA.DCELL[n]; D[y:y + h, x:x + w] = np.asarray(Image.fromarray((C[Y0:Y0 + h0, X:X + w0] * 255).astype(np.uint8), 'RGBA').resize((w, h), Image.LANCZOS), float) / 255
    x, y, w, h = BA.DCELL['streak']; yy, xx = np.mgrid[0:h, 0:w]; ex = np.minimum(1, np.minimum(xx, w - 1 - xx) / 18); a = l5[::4, ::2][:h, :w]; dp('streak', np.array([.22, .20, .16]) * np.ones((h, w, 1)), smooth(.1, .9, a) * ex * .6)
    x, y, w, h = BA.DCELL['scuff']; n = noise(h, w, 30, 3, 21, 1.2); e = np.minimum(1, np.minimum(np.minimum(np.arange(w), w - 1 - np.arange(w)) / 30., 1)) * np.minimum(1, np.minimum(np.arange(h), h - 1 - np.arange(h)) / 16.)[:, None]; dp('scuff', np.array([.13, .13, .13]) * np.ones((h, w, 1)), smooth(.55, .72, n) * e * .7)
    x, y, w, h = BA.DCELL['weed']; v = 1 - np.arange(h)[:, None] / h; n = noise(h, w, 12, 40, 22, 1.2); n3 = noise(h, w, 30, 130, 23, 1.); e = np.minimum(1, np.minimum(np.arange(w), w - 1 - np.arange(w)) / 24.); dp('weed', np.array([.20, .235, .10]) * (.55 + .9 * n3[..., None]), smooth(.42, .60, n * .55 + n3 * .30 + (.62 - v) * .62) * e * smooth(0, .12, v) * .92)
    Image.fromarray((np.clip(D, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(os.path.join(OUTB, 'boat_decal.png')); print('boat atlas ok')
# ================= 道具 =================
ident = __import__('builtins').id
def pp(t): t = abs(t) % 2; return 2 - t if t > 1 else t      # 折り返しの繰り返し(継ぎ目を割らずに模様を続ける)
def gt(m, G, cell, U, Vv, close=False, **k):
    """格子+実寸の模様。U,Vv=各点の(枠の幅を1とした)座標"""
    G = np.asarray(G, float); U = np.broadcast_to(np.asarray(U, float), G.shape[:2]); Vv = np.broadcast_to(np.asarray(Vv, float), G.shape[:2]); m.grid(G, uvg=[[BA.uv(cell, pp(u), pp(v)) for u, v in zip(a, b)] for a, b in zip(U, Vv)], **k)
def orient(G, out):
    """格子の面の向きを out 側に"""
    G = np.asarray(G, float); g = G.reshape(-1, 3); n = vnorm(g, carkit._gridf(G.shape[0], G.shape[1], False)); return bool((n * out).sum() < 0)
def coil(m, x, y, z, r, turns, th=.012, c=(.80, .74, .58), seed=1, flat=.35, n=12, sg=4, sw='rope', rot=None):
    """巻いた綱"""
    turns = min(turns, 4); g = np.random.default_rng(seed); k = int(turns * n) + 1; a = np.arange(k) * 2 * PI / n; ph_ = g.uniform(0, 6, 4); R = r * (1 + .10 * np.sin(a * .73 + ph_[0]) + .05 * np.sin(a * 1.9 + ph_[1])) * (1 - .18 * (np.arange(k) / k)); Y = th + (np.arange(k) / n) * th * flat * 2 + th * .5 * (1 + np.sin(a * 1.31 + ph_[2]))
    with m.at(x, y, z, rot): m.tube(np.stack([R * np.cos(a), Y, R * np.sin(a)], 1), th, sg, c=c, sw=sw)
def rope(m, P, r=.010, c=(.80, .74, .58), sg=5, k=10, sw='rope'): m.tube(P, r, sg, c=c, sw=sw, smooth_path=k, caps=False)
def oldtyre(m, x, y, z, r=.27, w=.15, c=(.60, .60, .61), rot=None, n=20):
    q = np.linspace(0, 2 * PI, 9)[:-1]; ri = r * .60; mid = (r + ri) / 2; pr = [(mid + (r - ri) / 2 * (abs(math.cos(a)) ** .7) * (1 if math.cos(a) > 0 else -1), w / 2 * (abs(math.sin(a)) ** .7) * (1 if math.sin(a) > 0 else -1)) for a in q]
    with m.at(x, y, z, rot): m.lathe(pr[::-1] + [pr[-1]], n=n, ax='x', c=c, sw='tread', uvf=lambda i, t: BA.uv('tread', i / 8, pp(t * 6)))
def crate_(m, x, y, z, t=0, w=.52, h=.28, d=.36, c=WHITE, cell='kago', fill=None):
    with m.at(x, y, z, ry(t)):
        e = .012; [m.bx(*q, r=.004, c=c, sw=cell) for q in ((-w / 2, w / 2, 0, h, d / 2 - e, d / 2), (-w / 2, w / 2, 0, h, -d / 2, -d / 2 + e), (w / 2 - e, w / 2, 0, h, -d / 2 + e, d / 2 - e), (-w / 2, -w / 2 + e, 0, h, -d / 2 + e, d / 2 - e), (-w / 2 + e, w / 2 - e, .004, .016, -d / 2 + e, d / 2 - e))]
        m.sweep([(-w / 2, h, d / 2), (w / 2, h, d / 2), (w / 2, h, -d / 2), (-w / 2, h, -d / 2), (-w / 2, h, d / 2)], [(-.010, -.016), (.010, -.016), (.010, .004), (-.010, .004)], hard=True, c=np.array(c) * .95, sw='plastic')
        if fill: mound(m, 0, .02, 0, w * .47, h * .80, d * .46, **fill)
def mound(m, x, y, z, a, h, b, c=(.55, .62, .58), sw='net', seed=2, n=20, k=6, amp=.22, floats=0, fc=(.92, .40, .10), tile=.16):
    """網の山"""
    g = np.random.default_rng(seed); f1, f2, f3 = g.uniform(0, 6, 3); G = []; q = np.arange(n + 1) * 2 * PI / n
    for i in range(k + 1): t = i / k; r = math.cos(t * PI / 2) ** .62; w = 1 + amp * (np.sin(q * 3 + f1 + t * 2) * .5 + np.sin(q * 5 + f2 + t * 5) * .32 + np.sin(q * 8 + f3) * .18) * (1 - t * .4); G.append(np.stack([x + a * r * w * np.cos(q), y + h * math.sin(t * PI / 2) ** .8 * (1 + amp * .5 * np.sin(q * 2 + f3) * r) + 0 * q, z + b * r * w * np.sin(q)], 1))
    G = np.array(G); gt(m, G, sw, G[..., 0] / tile + G[..., 1] / tile * .6, G[..., 2] / tile + G[..., 1] / tile * .8, c=c, flip=orient(G, G.reshape(-1, 3) - V(x, y, z)))
    if floats:
        for i in range(floats): t = i / floats * 2 * PI * .8 + f1; r = .72 + .2 * math.sin(i * 2.2); s = V(x + a * r * math.cos(t), y + h * math.sqrt(max(0, 1 - r * r * .85)) + .02, z + b * r * math.sin(t)); m.ball(*s, .042, 7, 5, sc=(1, 1, 1.35), rot=ry(t), c=fc, sw='plastic')
def fbox_(m, x, y, z, w, h, d, a):
    """発泡の魚箱。四方と上に刷り文字(裏返らない)"""
    with m.at(x, y, z, ry(a)):
        m.rbox(0, 0, 0, w, h, d, r=.012, c=(.96, .965, .96), sw='gel'); e = .0012
        for k, (u, t) in enumerate(((w, d), (d, w), (w, d), (d, w))):
            with m.at(0, 0, 0, ry(k * PI / 2)): u2, h2 = u / 2 - .014, h / 2 - .014; m.plate((-u2, -h2, t / 2 + e), (u2, -h2, t / 2 + e), (u2, h2, t / 2 + e), (-u2, h2, t / 2 + e), 'fbox', c=WHITE)
def lite(m):
    """小物の数を絞る: 細い管・小さい回転体・箱を初めから少ない面で作らせる(漁船の上限 1万5千三角形に収めるため)"""
    T, L, R, B, D = m.tube, m.lathe, m.rbox, m.ball, carkit.decal
    m.tube = lambda path, r, n=8, smooth_path=0, **k: T(path, r, min(n, 4 if np.max(r) < .008 else 6 if np.max(r) < .022 else 8), smooth_path=min(smooth_path, 9), **k)
    m.lathe = lambda pr, x=0, y=0, z=0, n=16, **k: L(pr, x, y, z, min(n, 9 if max(a for a, _ in pr) < .08 else 14 if max(a for a, _ in pr) < .20 else 20), **k)
    m.ball = lambda x, y, z, r, n=10, m_=6, **k: B(x, y, z, r, min(n, 6 if r < .06 else 14), min(m_, 4 if r < .06 else 9), **k)
    def rbox(cx, cy, cz, w, h, d, r=.008, rot=None, skip='', top=None, **k):
        if r > .02 or skip or top: return R(cx, cy, cz, w, h, d, r=r, rot=rot, skip=skip, top=top, **k)
        if max(w, h, d) < .03: return     # 見えない金具は省く
        P, N, F = [], [], []; H = V(w, h, d) / 2
        for ax in range(3):
            for sg in (1, -1):
                n = np.zeros(3); n[ax] = sg; u = np.roll(n, 1) * sg; v = np.cross(n, u); b = len(P); P += [(n + a * u + c * v) * H for a, c in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; N += [n] * 4; F += [(b, b + 1, b + 2), (b, b + 2, b + 3)]
        with m.at(cx, cy, cz, rot): m.add(np.array(P), np.array(F), N=np.array(N), **k)
    m.rbox = rbox
# ================= 漁船 =================
def fishing(m):
    """小型のFRP漁船 全長9.5m 幅2.6m。喫水線 y=0"""
    lite(m); m.aolift = .018; m.ground = -4; WG = (.95, .955, .95); BL = (.13, .30, .50); RED = (.47, .175, .13); DK = (.62, .74, .74); GR = (.30, .31, .32); INOX = (.80, .81, .82)
    yk = spl([(-4.60, -.30), (-3.0, -.38), (0, -.42), (1.6, -.42), (2.5, -.36), (3.15, -.17), (3.65, .14), (4.08, .52), (4.45, .98), (4.75, 1.47)]); ys = spl([(-4.60, .80), (-3.0, .70), (-1.0, .66), (1.0, .72), (2.4, .90), (3.6, 1.17), (4.75, 1.48)]); ych = spl([(-4.60, -.08), (-2.0, -.12), (0, -.09), (1.4, .0), (2.4, .17), (3.2, .42), (3.8, .68), (4.2, .86), (4.75, 1.25)]); bch = spl([(-4.60, 1.02), (-2, 1.12), (0, 1.11), (1.2, 1.0), (2.2, .75), (3.0, .45), (3.7, .18), (4.2, .02), (4.75, 0)])
    yc = lambda z: np.maximum(ych(z), yk(z) + .002); bs = lambda z: np.where(np.asarray(z) < 0, 1.28 - .0074 * np.asarray(z) ** 2, 1.28 * np.maximum(1 - (np.clip(np.asarray(z, float), 0, 4.75) / 4.75) ** 2.7, 0) ** .86); bc = lambda z: np.minimum(np.maximum(bch(z), 0), bs(z) * .97); pw = lambda z: .72 + .95 * sm(1.0, 3.7, z)
    def half(y, z):
        k, c, s_ = yk(z), yc(z), ys(z); w1 = (y - k) / np.maximum(c - k, 2e-3); lo = bc(z) * np.sign(w1) * np.abs(w1) ** .85; w2 = np.clip((y - c) / np.maximum(s_ - c, 2e-3), 0, 1.3); return np.where(y < c, np.where(w1 < 0, w1 * bc(z), lo), bc(z) + (bs(z) - bc(z)) * w2 ** pw(z))
    fh = lambda P: (np.abs(P[:, 0]) - half(P[:, 1], P[:, 2])); Sh = Surf(lambda P: np.maximum(np.maximum(fh(P), P[:, 1] - 1.6), np.maximum(-4.56 - P[:, 2], P[:, 1] - ys(P[:, 2]))))
    Z = np.unique(np.round(np.r_[-4.56, np.arange(-4, 1.8, .5), np.arange(2.0, 4.01, .25), np.linspace(4.15, 4.75, 6)], 3)); Z = Z[np.r_[True, np.diff(Z) > .05]]; Z[-1] = 4.75
    nl, nu = 6, 10; low = np.array([[(bc(z) * u ** .85, yk(z) + (yc(z) - yk(z)) * u, z) for z in Z] for u in np.linspace(0, 1, nl)]); up = np.array([[(bc(z) + (bs(z) - bc(z)) * w ** pw(z), yc(z) + (ys(z) - yc(z)) * w, z) for z in Z] for w in np.linspace(0, 1, nu) ** 1.15])
    pts = np.vstack([low.reshape(-1, 3), up.reshape(-1, 3)]); nz = len(Z); F = np.vstack([carkit._gridf(nl, nz, False), carkit._gridf(nu, nz, False) + nl * nz]); _, i0, inv = np.unique(np.round(pts, 4), axis=0, return_index=True, return_inverse=True); F = inv.ravel()[F]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; T = Tri(pts[i0], F, fh, True); T.solve = lambda P, ax, it=6: P      # 切り口は三角形の上に置く
    zz = np.linspace(-4.7, 4.76, 40); yrub = lambda z: ys(z) - .10; T.region('red', [(-9, -9), (9, -9), (9, .02), (-9, .02)], 0, ANY); T.region('boot', [(-9, .02), (9, .02), (9, .075), (-9, .075)], 0, ANY, only='body'); T.region('band', [(z, yrub(z) - .17) for z in zz] + [(z, 9) for z in zz[::-1]], 0, ANY, only='body')
    for sg in (1, -1):
        with m.at(sc=(sg, 1, 1)):
            for nm, c in (('body', WG), ('red', RED), ('boot', (.07, .11, .20)), ('band', BL)): P, f = T.sub(nm); m.add(P, f, c=c, N=T.grad(P, 4e-3), uv=[BA.uv('hull', pp(p[2] / 2.0), np.clip(.01 + .24 * (abs(p[0]) + p[1] + .5) / 1.5, 0, .25) if nm == 'red' else np.clip((p[1] + .5) / 2, 0, 1)) for p in P])
    # 船尾の板・竜骨・舵・推進器
    Yt = np.linspace(-.30, .80, 12); tr = np.array([(float(half(np.array([y]), np.array([-4.56]))[0]), y) for y in Yt]); tr = [(float(q[0]), float(q[1])) for q in np.vstack([low[:, 0], up[1:, 0]])]; yt_ = tr[-1][1]; O = np.array([(-x, y) for x, y in tr[::-1]] + tr[1:] if tr[0][0] < 1e-3 else [(-x, y) for x, y in tr[::-1]] + tr); O = O if np.sum(O[:, 0] * np.roll(O[:, 1], -1) - np.roll(O[:, 0], -1) * O[:, 1]) > 0 else O[::-1]
    Oi = O * [.90, 1] + (np.array([0, .30]) - O) * [0, .10]; n_ = len(O); P = np.column_stack([np.vstack([Oi, O]), np.full(2 * n_, -4.56)]); k_ = np.arange(n_); k2 = (k_ + 1) % n_     # 内側にもう1周(縁の頂点だけだと縁取りの陰で全面が暗くなる)
    Ft = np.vstack([tess(Oi), np.stack([k_, n_ + k_, n_ + k2], 1), np.stack([k_, n_ + k2, k2], 1)])[:, ::-1]; m.add(P, Ft, c=[RED if p[1] < .02 else WG for p in P], N=np.tile([0, 0, -1.], (len(P), 1)), uv=[BA.uv('hull', pp(p[0] / 2 + .5), np.clip((p[1] + .5) / 2, 0, 1)) for p in P]); m.rbox(0, .05, -4.585, 2.06, .055, .035, r=.012, c=GR, sw='rubber')
    kp = [(-.030, -.15), (.030, -.15), (.036, .06), (-.036, .06)]; m.sweep([(0, float(yk(z)) - (.0 if z > 2.2 else .0), z) for z in np.linspace(-3.5, 1.7, 9)], [(-.032, -.13), (.032, -.13), (.050, .05), (-.050, .05)], c=RED, sw='gel'); st = [(0, float(yk(z)), z) for z in np.linspace(1.7, 4.72, 16)]; m.sweep(st + [(0, 1.60, 4.86)], [(-.022, -.050), (.022, -.050), (.050, .040), (-.050, .040)], up=(0, .5, -1), scale=[1.] * 4 + [.95, .9], c=WG, sw='gel')
    m.sweep([(0, 1.28, 4.62), (0, 1.62, 4.83), (0, 1.70, 4.86)], [(-.055, -.05), (.055, -.05), (.055, .05), (-.055, .05)], up=(0, .4, -1), hard=True, caps=True, c=(.62, .52, .40), sw='wood')
    m.tube([(0, -.30, -3.3), (0, -.36, -4.10)], .028, 8, c=(.55, .50, .42), sw='metal'); m.lathe([(0, .10), (.035, .06), (.048, 0), (.040, -.07), (0, -.09)], 0, -.36, -4.12, n=10, ax='z', flip=False, c=(.62, .47, .26), sw='metal')
    for k in range(3):
        with m.at(0, -.36, -4.12, rz(k * 2 * PI / 3 + .4)): G = [[(r_ * math.sin(a), r_ * math.cos(a), .055 * (a / .5) * (1.2 - r_ * 3)) for a in np.linspace(-.5, .5, 5) * (1 if r_ < .15 else .8 if r_ < .18 else .35)] for r_ in (.04, .10, .15, .18, .19)]; m.grid(G, c=(.62, .47, .26), sw='metal'); m.grid(np.array(G) - [0, 0, .008], flip=True, c=(.55, .42, .24), sw='metal')
    m.poly([(-4.56, -.52), (-4.30, -.54), (-4.26, -.10), (-4.52, -.06)], -.014, .028, ax=0, r=.008, c=RED, sw='gel')
    for sg in (1, -1):     # 船尾の角の縁取り(外板と船尾板の合わせ目を覆う)
        E = [(sg * x, y, -4.56) for x, y in tr]; a = [q for q in E if q[1] <= .03]; b = [q for q in E if q[1] >= -.12]
        for q, c in ((a, RED), (b, WG)): m.sweep(q, [(-.020, -.014), (.016, -.014), (.016, .022), (-.020, .022)], up=(0, 0, -1), hard=True, caps=True, c=c, sw='gel') if len(q) > 1 else None
    # 舷(ブルワーク): 防舷材・笠木・内側
    Zr = np.r_[-4.56, -4.2, np.arange(-3.6, 1.9, .6), np.arange(2.1, 4.0, .3), np.linspace(4.1, 4.74, 6)]; C = np.stack([bs(Zr), ys(Zr), Zr], 1); tn = np.gradient(C[:, [0, 2]], axis=0); nn = unit(np.stack([tn[:, 1], -tn[:, 0]], 1)); nn[-1] = (0, 1); fd = lambda z: np.where(np.asarray(z) < 2.62, .28, ys(z) - .15)
    def rail_(S_, close=False, **k):
        G = []
        for a, b in S_: q = C + np.stack([nn[:, 0] * a, np.full(len(C), b), nn[:, 1] * a], 1); q[:, 0] = np.maximum(q[:, 0], 0); G.append(q)
        G = np.array(G); gt(m, G, k.pop('cell', 'gel'), Zr / 1.2, np.arange(len(S_))[:, None] * .09, flip=orient(G, (G - G.mean(0)).reshape(-1, 3)), **k)
    for sg in (1, -1):
        with m.at(sc=(sg, 1, 1)):
            rail_([(0, -.145), (.022, -.142), (.040, -.122), (.044, -.10), (.040, -.078), (.022, -.058), (0, -.055)], c=(.40, .40, .41), cell='rubber'); rail_([(.0, -.055), (.026, -.030), (.024, .018), (.010, .032), (-.10, .034), (-.118, .015), (-.088, -.030)], c=DK)
            q = C - np.stack([nn[:, 0] * .088, np.full(len(C), .03), nn[:, 1] * .088], 1); q[:, 0] = np.maximum(q[:, 0], 0); b = q.copy(); b[:, 1] = fd(Zr); b[:, 0] = np.maximum(np.minimum(b[:, 0] - .03, half(b[:, 1], Zr) - .035), 0); G = np.array([q * (1 - t) + b * t for t in (0, 1)]); gt(m, G, 'gel', Zr / 1.2, np.array([0, .5])[:, None], c=WG, flip=orient(G, np.tile([-1., 0, 0], (G.size // 3, 1))))
            for z in np.arange(-4.0, 1.7, .72):     # 肋材と排水口(舳先は外板が絞れて突き出るので付けない)
                x = min(float(bs(z)) - .10, float(half(np.array([.28]), np.array([z]))[0]) - .03); m.bx(x - .055, x + .01, .28, float(ys(z)) - .03, z - .022, z + .022, r=.010, c=WG, sw='gel')
                if abs(z + .4) > .1: xo = float(half(np.array([.31]), np.array([z + .35]))[0]); m.bx(xo - .03, xo + .010, .285, .335, z + .27, z + .43, r=.004, c=(.03, .03, .032), sw='rubber')
    # 甲板と前甲板
    Zd = np.r_[-4.52, np.arange(-4, 2.1, .5), 2.62]; w = np.minimum(bs(Zd) - .115, half(np.full(len(Zd), .28), Zd) - .03); X = np.linspace(-1, 1, 5); G = np.array([[(x * a, .28 + .018 * (1 - x * x), z) for x in X] for a, z in zip(w, Zd)]); gt(m, G, 'deck', G[..., 0] / 1.0, G[..., 2] / 1.0, c=DK, flip=orient(G, np.tile([0, 1., 0], (G.size // 3, 1))))
    Zf = np.r_[2.62, 3.0, 3.3, 3.65, 4.0, 4.25, 4.5, 4.70]; w = np.maximum(np.minimum(bs(Zf) - .095, half(fd(Zf + 1e-6) * 1., Zf) - .03), .002); X = np.linspace(-1, 1, 3); G = np.array([[(x * a, float(fd(z + 1e-6)) + .02 * (1 - x * x), z) for x in X] for a, z in zip(w, Zf)]); gt(m, G, 'deck', G[..., 0] / 1.0, G[..., 2] / 1.0, c=DK, flip=orient(G, np.tile([0, 1., 0], (G.size // 3, 1))))
    x = float(bs(2.62)) - .10; yb_ = float(fd(2.7)) + .012; hx = lambda y: min(x, float(half(np.array([y]), np.array([2.62]))[0]) - .09); m.add([(-hx(.28), .28, 2.585), (hx(.28), .28, 2.585), (hx(yb_), yb_, 2.585), (-hx(yb_), yb_, 2.585)], [(0, 2, 1), (0, 3, 2)], c=WG, N=np.tile([0, 0, -1.], (4, 1)), sw='gel'); x = hx(yb_); m.bx(-x, x, float(fd(2.7)) - .03, float(fd(2.7)) + .024, 2.565, 2.64, r=.012, c=(.55, .45, .34), sw='wood'); m.rbox(0, .56, 2.578, .62, .40, .02, r=.012, c=(.86, .88, .88), sw='gel'); m.rbox(.24, .56, 2.56, .03, .09, .02, r=.008, c=INOX, sw='metal'); [m.rbox(-.29, .56 + k * .12, 2.565, .05, .035, .014, r=.004, c=INOX, sw='metal') for k in (1, -1)]
    m.keep = {ident(g) for p in m.parts for g in p.g if g[4] == 'M_plastic' and float(np.ptp(g[0], 0).max()) > 1.9}     # 船体・舷・甲板は間引かない(船尾の板との合わせ目を開かせない)
    # 魚倉のふた・置き物
    for i, (x, z) in enumerate([(-.42, 1.98), (.42, 1.98), (-.42, 1.18), (.42, 1.18), (0, .42)]):
        a, b = (.74, .70) if i < 4 else (1.10, .56); m.rbox(x, .335, z, a + .05, .10, b + .05, r=.016, c=WG, sw='gel'); m.rbox(x, .408, z, a, .055, b, r=.022, c=(.50, .66, .72), sw='deck'); m.rbox(x, .437, z, a - .12, .008, b - .12, r=.004, c=(.46, .62, .69), sw='deck'); [m.rbox(x + s * a * .30, .4385, z, .12, .008, .045, r=.004, c=(.04, .04, .042), sw='rubber') for s in (1, -1)]
    mound(m, -.43, .435, 1.30, .36, .30, .40, c=(.36, .74, .62), seed=4, floats=9, amp=.30); crate_(m, .44, .437, 2.02, .06, c=WHITE); crate_(m, .46, .437, 1.20, -.10, c=WHITE, fill=dict(c=(.62, .60, .52), sw='net', seed=7, n=8, k=2)); fbox_(m, -.44, .555, 2.02, .50, .24, .34, .12); fbox_(m, -.43, .790, 2.01, .50, .22, .34, -.05); m.rbox(-.43, .905, 2.01, .505, .03, .345, r=.008, rot=ry(-.05), c=(.97, .97, .97), sw='plastic')
    m.lathe([(.12, 0), (.145, .25), (.150, .255), (.150, .262), (.140, .262), (.115, .02), (0, .02)], .82, .29, .10, n=16, hard=(1, 3, 4, 5), c=(.20, .42, .68), sw='plastic'); m.tube([(.82 + .148 * math.cos(a), .55 - .07 * math.sin(a), .10 + .02) for a in np.linspace(0, PI, 8)], .004, 5, c=INOX, sw='metal'); coil(m, -.86, .29, .48, .17, 4, .012, seed=5)
    # 舳先: 綱止め・錨・巻き綱
    yf = float(fd(3.35)); [m.lathe([(.040, 0), (.036, .02), (.036, .20), (.050, .215), (.046, .245), (0, .25)], s * .13, yf + .01, 3.42, n=10, c=(.52, .50, .48), sw='rust') for s in (1, -1)]; m.tube([(-.22, yf + .14, 3.42), (.22, yf + .14, 3.42)], .020, 8, c=(.52, .50, .48), sw='rust'); m.rbox(0, yf + .018, 3.42, .44, .02, .22, r=.006, c=(.50, .48, .46), sw='rust');  rope(m, [(.13, yf + .12, 3.42), (.22, yf + .07, 3.30), (.36, yf + .05, 3.12)], .013)
    with m.at(-.34, yf + .06, 3.00, ry(.5) @ rx(1.45)):     # 四爪の錨
        m.tube([(0, -.02, 0), (0, .52, 0)], .017, 8, c=(.50, .46, .42), sw='rust'); m.lathe([(.034, .52), (.034, .545), (.018, .545), (.018, .52)], 0, 0, 0, n=10, hard='all', c=(.50, .46, .42), sw='rust')
        for a in range(4): d = V(math.cos(a * PI / 2 + .4), 0, math.sin(a * PI / 2 + .4)); m.tube([(0, 0, 0), d * .10 + V(0, -.03, 0), d * .18 + V(0, .03, 0), d * .21 + V(0, .13, 0)], [.018, .017, .014, .004], 6, c=(.50, .46, .42), sw='rust', smooth_path=7)
    y0 = float(ys(4.55)); m.rbox(0, y0 + .055, 4.60, .16, .05, .26, r=.01, c=(.62, .62, .62), sw='galv'); m.lathe([(.034, -.05), (.024, -.02), (.024, .02), (.034, .05)], 0, y0 + .10, 4.70, n=10, ax='x', c=(.55, .54, .52), sw='metal'); [m.rbox(s * .06, y0 + .095, 4.69, .012, .07, .09, r=.004, c=(.62, .62, .62), sw='galv') for s in (1, -1)]
    for s in (1, -1):     # 舷の綱止め
        for z in (-4.05, -.15, 2.45): x = float(bs(z)) - .045; y = float(ys(z)) + .034; m.rbox(s * x, y + .012, z, .05, .025, .10, r=.006, c=(.55, .54, .52), sw='galv'); m.tube([(s * x, y + .045, z - .11), (s * x, y + .038, z), (s * x, y + .045, z + .11)], .014, 7, c=(.60, .59, .57), sw='galv', smooth_path=5)
        for z, a in ((-3.15, .1), (-.75, -.15), (1.55, .1)):     # 防舷の古タイヤ
            x = float(bs(z)); y = float(ys(z)) - .42; oldtyre(m, s * (x + .095), y, z, .25, .13, rot=rz(-s * .06) @ rx(a)); rope(m, [(s * (x - .05), float(ys(z)) + .04, z + .02), (s * (x + .055), float(ys(z)) - .02, z + .01), (s * (x + .085), y + .24, z), (s * (x + .10), y + .18, z)], .009, k=7)
    house(m, WG, BL, INOX)
    # 右舷の揚げ網機
    x, z = -.92, .92
    with m.at(x, .28, z): m.rbox(0, .02, 0, .24, .03, .24, r=.006, c=(.42, .56, .52), sw='rustpaint'); m.tube([(0, .03, 0), (0, .80, 0)], .045, 10, c=(.42, .56, .52), sw='rustpaint'); m.rbox(.02, .86, 0, .20, .18, .18, r=.02, c=(.42, .56, .52), sw='rustpaint'); m.lathe([(.05, -.10), (.215, -.115), (.225, -.10), (.13, -.02), (.13, .02), (.225, .10), (.215, .115), (.05, .10)], -.19, .88, 0, n=18, ax='x', hard=(1, 2, 5, 6), c=(.70, .70, .71), sw='rubber'); m.lathe([(0, -.13), (.05, -.13), (.05, -.10)], -.19, .88, 0, n=12, ax='x', c=INOX, sw='metal'); rope(m, [(.08, .80, .05), (.12, .5, .12), (.10, .15, .10), (.05, .02, -.2)], .012, (.06, .06, .062), k=9, sw='rubber'); rope(m, [(.08, .82, -.04), (.16, .5, .02), (.14, .15, .04), (.08, .02, -.26)], .012, (.06, .06, .062), k=9, sw='rubber')
    # 船尾: 日よけの幌・網・浮き
    for s in (1, -1):
        for z, h in ((-4.36, 2.02), (-2.98, 2.16)): x = float(bs(z)) - .05; m.tube([(s * x, float(ys(z)) + .02, z), (s * x, h - .10, z), (s * (x - .10), h, z), (0, h + .10, z)], .017, 7, c=INOX, sw='galv', smooth_path=0)
        x = float(bs(-3.7)) - .06; m.tube([(s * x, 1.98, -4.36), (s * x, 2.12, -2.98)], .013, 6, c=INOX, sw='galv')
    Xa, Za = np.linspace(-1, 1, 11), np.linspace(0, 1, 8); G = np.array([[(x * (1.17 + .02 * math.sin(t * 9 + x * 3)), 2.16 + .14 * t - .115 * abs(x) ** 2.2 - .035 * math.sin(PI * t) * (1 - x * x) + .010 * math.sin(x * 11 + t * 7) - (.10 * ((abs(x) - .8) / .2) if abs(x) > .8 else 0), -4.44 + 1.55 * t + .012 * math.sin(x * 14)) for x in Xa] for t in Za]); [gt(m, G - [0, k, 0], 'tarp', G[..., 0] / .5, G[..., 2] / .5, c=(1, 1, 1) if not k else (.72, .72, .74), flip=orient(G, np.tile([0, 1. if not k else -1., 0], (G.size // 3, 1)))) for k in (0, .006)]
    for s in (1, -1): [rope(m, [(s * 1.17, 2.0 + .1 * t, -4.40 + 1.5 * t), (s * 1.20, 1.90 + .1 * t, -4.40 + 1.5 * t), (s * (float(bs(-3.7)) - .05), 1.90 + .1 * t, -4.40 + 1.5 * t)], .005, (.9, .9, .88), 4, 4) for t in (.05, .35, .65, .95)]
    mound(m, .38, .29, -3.78, .52, .42, .50, c=(.30, .62, .52), seed=11, n=26, k=8, amp=.26, floats=14); [m.ball(x, .29 + r, z, r, 12, 8, c=c, sw='plastic') or m.lathe([(r * .22, r * .93), (r * .20, r * 1.16), (r * .10, r * 1.18)], x, .29 + r, z, n=8, c=np.array(c) * .8, sw='plastic') for x, z, r, c in ((-.72, -4.10, .17, (.93, .42, .12)), (-.40, -4.22, .14, (.93, .42, .12)), (-.78, -3.72, .15, (.93, .80, .20)))]; crate_(m, -.62, .29, -3.24, .1, c=(1.25, .75, .45)); coil(m, .72, .29, -3.02, .19, 5, .012, seed=13)
    m.rbox(0, .47, -2.62, .95, .38, .58, r=.03, c=WG, sw='gel'); m.rbox(0, .67, -2.62, 1.0, .03, .63, r=.012, c=(.50, .66, .72), sw='deck'); m.tube([(.36, .66, -2.62), (.36, 1.45, -2.62), (.36, 1.52, -2.70)], .042, 9, c=(.40, .36, .33), sw='rust', smooth_path=8)      # 機関室の覆いと煙突
    # 汚れと文字
    for s in (1, -1):
        q = lambda z0, z1, y0, y1: [(s * 3 * 0 + s * 1.6, y0, a) for a in ((z1, z0) if s > 0 else (z0, z1))] + [(s * 1.6, y1, a) for a in ((z0, z1) if s > 0 else (z1, z0))]
        decal(m, Sh, 't_name', *q(2.55, 3.65, .56, .84), (-s, 0, 0), 6, 2, off=.008); decal(m, Sh, 't_reg', *q(-3.6, -2.6, .33, .45), (-s, 0, 0), 3, 1, off=.008)
        for z in (-3.9, -1.9, .3, 1.75): decal(m, Sh, 'rustrun', *q(z, z + .30, .22, float(yrub(z)) - .05), (-s, 0, 0), 1, 2, off=.010, op=.8)
        [decal(m, Sh, 'streak', *q(z, z + 1.5, .10, float(yrub(z)) - .04), (-s, 0, 0), 3, 2, off=.010, flip=i % 2 > 0, op=.8) for i, z in enumerate((-4.4, -2.7, -1.0, .7))]; [decal(m, Sh, 'weed', *q(z, z + 1.7, -.13, .13), (-s, 0, 0), 4, 2, off=.010, flip=i % 2 > 0) for i, z in enumerate((-4.5, -2.8, -1.1, .6))]; [decal(m, Sh, 'scuff', *q(z, z + .6, .28, .50), (-s, 0, 0), 2, 1, off=.010) for z in (-3.45, -1.05, 1.25)]
    with m.at(0, .52, -4.563, ry(PI)): m.plate((-.27, -.13, .002), (.27, -.13, .002), (.27, .13, .002), (-.27, .13, .002), uv=None) if False else m.add([(-.30, -.14, .002), (.30, -.14, .002), (.30, .14, .002), (-.30, .14, .002)], [(0, 1, 2), (0, 2, 3)], 'M_detail', uv=[(*BA.uv('t_port', a, b, True), 1) for a, b in ((0, 0), (1, 0), (1, 1), (0, 1))])
    m.COL(-1.3, 1.3, -.55, 1.15, -4.6, 4.6); m.COL(-.85, .85, .95, 2.85, -2.3, -.1)
    # 遠景
    with m.lod1():
        Zl = np.r_[np.linspace(-4.56, 2.2, 7), 3.2, 4.0, 4.5, 4.75]; rows = [(lambda z: 0 * z, yk), (bc, yc), (lambda z: half(np.full_like(z, .05), z) * (yk(z) < .05) + 0 * z, lambda z: np.maximum(.05, yk(z)))]; L = [np.stack([np.zeros(len(Zl)), yk(Zl), Zl], 1), np.stack([bc(Zl), yc(Zl), Zl], 1), np.stack([bc(Zl) + (bs(Zl) - bc(Zl)) * .5 ** pw(Zl), (yc(Zl) + ys(Zl)) / 2, Zl], 1), np.stack([bs(Zl), ys(Zl) - .12, Zl], 1), np.stack([bs(Zl) + .02, ys(Zl) + .03, Zl], 1), np.stack([np.maximum(bs(Zl) - .10, 0), ys(Zl) + .03, Zl], 1), np.stack([np.maximum(bs(Zl) - .12, 0), fd(Zl), Zl], 1), np.stack([0 * Zl, fd(Zl), Zl], 1)]
        for sg in (1, -1):
            with m.at(sc=(sg, 1, 1)): [m.grid([L[i], L[i + 1]], flip=orient([L[i], L[i + 1]], np.tile(o_, (2 * len(Zl), 1))), c=c, sw='gel') for i, (c, o_) in enumerate([(RED, (0, -1, 0)), ((.80, .78, .74), (1, 0, 0)), (WG, (1, 0, 0)), (BL, (1, 0, 0)), (DK, (0, 1, 0)), ((.75, .78, .77), (-1, 0, 0)), (np.array(DK) * .75, (0, 1, 0))])]
        P = np.array([(-.98, -.08), (.98, -.08), (1.12, .8), (-1.12, .8)]); m.add(np.column_stack([P, np.full(4, -4.56)]), [(0, 2, 1), (0, 3, 2)], c=WG, sw='gel'); m.bx(-.80, .80, .28, 2.44, -2.24, -.24, r=.05, c=WG, sw='gel'); m.bx(-.92, .92, 2.44, 2.52, -2.40, -.05, r=.02, c=BL, sw='gel'); m.bx(-.72, .72, 1.42, 2.12, -.29, -.235, r=.01, c=(.05, .06, .065), sw='gloss'); [m.bx(s * .79, s * .815, 1.42, 2.12, -1.95, -.38, r=.004, c=(.05, .06, .065), sw='gloss') for s in (1, -1)]; m.grid(G[::7][:, ::2], flip=orient(G[::7][:, ::2], np.tile([0, 1., 0], (G[::7][:, ::2].size // 3, 1))), c=(.22, .42, .68), sw='tarp')
        m.tube([(0, 2.4, -2.62), (0, 4.0, -2.62)], .035, 4, c=INOX, sw='metal'); m.tube([(-.75, 3.05, -2.62), (.75, 3.05, -2.62)], .025, 4, c=INOX, sw='metal'); m.rbox(0, .36, 1.3, 1.5, .16, 1.9, r=.01, c=(.50, .64, .68), sw='deck'); m.rbox(.38, .45, -3.78, 1.0, .34, .9, r=.12, c=(.12, .26, .22), sw='net'); m.rbox(-.43, .62, 1.6, .6, .38, 1.1, r=.1, c=(.5, .62, .6), sw='gel')
def house(m, WG, BL, INOX):
    """操舵室"""
    def f(P): x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; zf = -.17 - .10 * (y - .3) - .06 * (x / .8) ** 2; return rmax(rmax(x - (.80 - .016 * (y - .3)), np.maximum(z - zf, -2.22 - z), .075), np.maximum(y - 2.44, .22 - y), .05)
    T = hull(f, (0, .16, -2.34), (.90, 2.54, -.04), .022, 2600); S = Surf(f); fr = lambda c, n: n[:, 2] > .3; sd = lambda c, n: n[:, 0] > .3; bk = lambda c, n: n[:, 2] < -.3; q = lambda a, b, c, d, r=.05: rpoly([(a, c), (b, c), (b, d), (a, d)], r, 4)
    W0, W1, W2, W3, W4 = q(-.22, .22, 1.42, 2.12), q(.285, .700, 1.42, 2.12), q(-1.02, -.40, 1.42, 2.12), q(-1.88, -1.26, 1.42, 2.12), q(-.40, .40, 1.45, 2.10); DR = q(-1.98, -1.16, .44, 2.26, .04)
    T.region('w0', W0, 2, fr); T.region('w1', W1, 2, fr); T.region('w2', W2, 0, sd); T.region('door', DR, 0, sd, only='body'); T.region('w3', W3, 0, sd, only='door'); T.region('w4', W4, 2, bk); T.thin(.0015); panel(m, T, "body", "M_plastic", WG, gap=.0, bev=.002, depth=.02, sw='gel'); panel(m, T, 'door', 'M_plastic', (.90, .925, .93), gap=.010, bev=.004, depth=.03, off=.010, sw='gel')
    [glass(m, T, k, seal=.024, sealc=(.60, .61, .62), sealsw='gel', seal_h=.006) for k in ('w0', 'w1', 'w2', 'w3', 'w4')]; liner(m, T, [('a', W0, 2, fr), ('b', W1, 2, fr), ('c', W2, 0, sd), ('d', W3, 0, sd), ('e', W4, 2, bk)], off=.030, tris=420, col=(.66, .60, .48))
    # 屋根・上のもの
    G = []; X = np.linspace(-1, 1, 9)
    m.poly(rpoly([(-.93, -2.42), (.93, -2.42), (.93, -.24), (.70, -.06), (-.70, -.06), (-.93, -.24)], .10, 4), 2.425, .055, ax=1, r=.016, c=BL, sw='gel'); m.poly(rpoly([(-.86, -2.34), (.86, -2.34), (.86, -.26), (.66, -.13), (-.66, -.13), (-.86, -.26)], .10, 4), 2.483, .024, ax=1, r=.010, c=WG, sw='gel')
    m.lathe([(.05, 0), (.05, .10), (.075, .11), (.075, .135)], .0, 2.50, -.98, n=10, c=INOX, sw='galv'); m.lathe([(.05, 0), (.25, .015), (.285, .05), (.285, .11), (.25, .15), (.12, .175), (0, .18)], .0, 2.635, -.98, n=14, c=(.95, .95, .95), sw='gloss'); m.lathe([(.287, .066), (.290, .070), (.290, .078), (.287, .082)], .0, 2.635, -.98, n=14, c=(.25, .26, .28), sw='plastic')      # レーダー
    m.lathe([(.02, 0), (.02, .16), (.055, .165), (.060, .185), (.040, .215), (0, .225)], .55, 2.50, -1.45, n=12, c=(.95, .95, .95), sw='gloss'); [m.tube([(x, 2.50, z), (x, 2.60, z), (x + .02, y, z - .10)], [.012, .011, .003], 6, c=(.93, .93, .93), sw='gloss') for x, z, y in ((-.70, -2.05, 3.95), (.72, -2.15, 3.70))]
    m.tube([(-.52, 2.50, -.42), (-.52, 2.62, -.42)], .018, 8, c=INOX, sw='metal'); round_lamp(m, (-.52, 2.70, -.34), (0, -.05, 1), .085, .07, shell=(.12, (.86, .87, .88), 'M_plastic'), rim=.008, bulge=.10); [m.lathe([(.055, .16), (.032, .10), (.018, .04), (.015, 0), (.024, -.05), (0, -.06)], .46 + i * .11, 2.56, -.44, n=12, ax='z', c=(.80, .80, .78), sw='chrome') for i in range(2)]; m.rbox(.515, 2.515, -.45, .20, .03, .10, r=.006, c=INOX, sw='metal')
    m.lathe([(0, -.36), (.10, -.355), (.17, -.33), (.18, -.30), (.18, .30), (.17, .33), (.10, .355), (0, .36)], .0, 2.70, -1.82, n=12, ax='x', c=(.94, .95, .94), sw='gel'); [m.lathe([(.183, -.012), (.185, -.008), (.185, .008), (.183, .012)], x, 2.70, -1.82, n=12, ax='x', c=(.25, .25, .26), sw='metal') for x in (-.22, 0, .22)]; [m.bx(x - .02, x + .02, 2.50, 2.58, -2.0, -1.64, r=.006, c=INOX, sw='galv') for x in (-.22, .22)]      # 救命いかだの筒
    for s in (1, -1):
        m.tube([(s * .83, 2.48, -.42), (s * .83, 2.56, -.42), (s * .83, 2.56, -2.24), (s * .83, 2.48, -2.24)], .012, 7, c=INOX, sw='metal'); p, n = S.side(-.62, 2.28, s)
        with m.at(p[0] + s * .05, 2.27, -.62): m.rbox(0, 0, 0, .09, .13, .13, r=.01, c=(.04, .04, .042)); m.rbox(s * .012, 0, .030, .075, .09, .08, r=.025, c=WHITE, sw='lensr' if s > 0 else 'lensg')
        m.tube([S.side(-.34, y, s)[0] + V(s * .055 * (0 < i < 5), 0, 0) for i, y in enumerate(np.linspace(.62, 1.36, 6))], .011, 7, c=INOX, sw='metal', smooth_path=12); p, n = S.side(-1.24, 1.18, s); m.rbox(p[0] + s * .025, 1.18, -1.24, .03, .13, .035, r=.010, c=INOX, sw='metal'); [m.bx(s * .795 - .012, s * .795 + .022, y, y + .022, -2.12, -.34, r=.005, c=(.72, .73, .74), sw='metal') for y in (.418, 2.268)]
        decal(m, S, 'streak', *qside(-2.05, -1.05, .50, 1.36, s), 3, 2, off=.013, op=.7); decal(m, S, 'streak', *qside(-1.05, -.40, .40, 1.40, s), 3, 2, op=.6); decal(m, S, 'rustrun', *qside(-1.14, -.98, .75, 1.40, s), 2, 2, op=.7)
    decal(m, S, 't_reg', *qfront(-.42, .42, 1.18, 1.30), 4, 1); decal(m, S, 'streak', *qfront(-.6, .6, .40, 1.40), 5, 3, op=.6)
    [wiper(m, S, (a, 2.16), (b, 1.86), .40) for a, b in ((-.02, .06), (-.48, -.42))]
    # 救命浮環
    p = V(0, 1.02, -2.27); q = np.arange(18) * 2 * PI / 18; g_ = np.arange(7) * 2 * PI / 7; Gt = np.array([[(p[0] + (.235 + .055 * math.cos(b)) * math.cos(a), p[1] + (.235 + .055 * math.cos(b)) * math.sin(a), p[2] + .045 * math.sin(b)) for b in np.r_[g_, 0]] for a in np.r_[q, 0]]); [m.grid(Gt[i:i + 3], flip=orient(Gt[i:i + 3], (Gt[i:i + 3] - np.array([[(p[0] + .235 * math.cos(a), p[1] + .235 * math.sin(a), p[2])] * 8 for a in np.r_[q, 0][i:i + 3]])).reshape(-1, 3)), c=(.93, .30, .08) if (i // 2) % 3 else (.95, .95, .93), sw='plastic') for i in range(0, 18, 2)]
    # 帆柱と灯
    zm = -2.60; [m.tube([(s * .52, .30, zm - .05), (s * .10, 3.02, zm), (0, 3.20, zm)], [.026, .022, .020], 8, c=INOX, sw='galv', smooth_path=0) for s in (1, -1)]; m.tube([(0, 3.10, zm), (0, 3.92, zm)], [.024, .014], 8, c=INOX, sw='galv'); m.tube([(-.82, 3.05, zm), (.82, 3.05, zm)], .018, 7, c=INOX, sw='galv'); m.tube([(-.30, 2.30, zm - .02), (.30, 2.30, zm - .02)], .015, 7, c=INOX, sw='galv')
    m.lathe([(.032, 0), (.034, .015), (.030, .02), (.030, .08), (.034, .085), (.020, .10), (0, .105)], 0, 3.90, zm, n=10, c=WHITE, sw='lens'); m.lathe([(.036, -.005), (.036, .014)], 0, 3.90, zm, n=10, c=(.05, .05, .05))
    for s in (1, -1):
        with m.at(s * .62, 2.95, zm + .02, ry(PI if s > 0 else 0) @ rx(.55)): m.rbox(0, 0, 0, .22, .15, .07, r=.012, c=(.20, .21, .22)); m.plate((-.095, -.06, .036), (.095, -.06, .036), (.095, .06, .036), (-.095, .06, .036), 'lens', c=(.95, .96, .97)); m.tube([(-.12, 0, 0), (-.12, .09, 0), (.12, .09, 0), (.12, 0, 0)], .007, 5, c=(.2, .2, .21), sw='metal')
        m.tube([(s * .80, 3.05, zm), (s * 1.12, .84, -4.40)], .0035, 4, c=(.45, .46, .47), sw='metal', caps=False); m.tube([(s * .02, 3.80, zm), (s * .14, 1.36, 3.42)], .0035, 4, c=(.45, .46, .47), sw='metal', caps=False)
    G = np.array([[(.02 + .34 * u, 3.72 - .10 * u + (.13 - .11 * u) * v + .015 * math.sin(u * 8), zm - .02 - .05 * math.sin(u * 5 + v)) for u in np.linspace(0, 1, 7)] for v in (0, .5, 1)]); [m.grid(G + [0, 0, k * .002], flip=orient(G, np.tile([0, 0, k * 1.], (21, 1))), c=(.82, .18, .14), sw='weave') for k in (1, -1)]
    # 室内: 操舵台・舵輪・魚探・計器・てこ・椅子
    m.bx(-.74, .74, .28, .31, -2.16, -.30, r=.004, c=(.50, .42, .32), sw='wood'); m.sweep([(-.74, 1.0, -.62), (.74, 1.0, -.62)], rpoly([(-.24, -.70), (.12, -.70), (.12, .28), (-.02, .33), (-.24, .20)], .02, 2), c=(.62, .52, .38), sw='wood', caps=True)
    with m.at(-.36, 1.22, -.735, rx(-.30) @ ry(PI)): m.rbox(0, .10, -.02, .30, .24, .06, r=.012, c=(.06, .06, .062)); face_cell(m, 'scr', .25, .18, .012); m.plate((-.125, .01, .0115), (.125, .01, .0115), (.125, .19, .0115), (-.125, .19, .0115), 'scr')
    with m.at(.30, 1.27, -.745, rx(-.30) @ ry(PI)): m.rbox(0, .04, -.02, .30, .15, .05, r=.010, c=(.10, .10, .105)); m.plate((-.13, -.025, .006), (.13, -.025, .006), (.13, .105, .006), (-.13, .105, .006), 'gauge')
    with m.at(-.05, 1.06, -.90, rx(-1.25)):
        q = np.arange(12) * 2 * PI / 12; m.tube(np.stack([.20 * np.cos(q), 0 * q, .20 * np.sin(q)], 1), .013, 4, closed=True, c=(.42, .25, .14), sw='wood'); [m.tube([(0, 0, 0), (.27 * math.cos(a), 0, .27 * math.sin(a))], [.012, .011], 6, c=(.42, .25, .14), sw='wood') for a in np.arange(6) * PI / 3]; m.lathe([(.05, -.03), (.05, .02), (.03, .035), (0, .037)], n=12, c=(.66, .52, .28), sw='metal')
    [lever(m, (.42 + i * .07, 1.20, -.80), (.42 + i * .07, 1.36, -.88 + i * .05), .007, .020, kc=((.75, .12, .10), (.1, .1, .1))[i]) for i in range(2)]; m.rbox(-.05, .62, -1.42, .40, .04, .34, r=.015, c=(.30, .18, .12), sw='vinyl'); m.tube([(-.05, .31, -1.42), (-.05, .60, -1.42)], .03, 8, c=INOX, sw='metal'); m.rbox(-.05, .68, -1.42, .38, .08, .32, r=.03, c=(.30, .14, .10), sw='vinyl'); m.rbox(.52, 1.55, -2.10, .36, .02, .18, r=.004, c=(.55, .45, .33), sw='wood'); [m.lathe([(.035, 0), (.035, .11), (.02, .13), (.02, .15), (0, .15)], .42 + i * .10, 1.56, -2.10, n=8, c=c, sw='plastic') for i, c in enumerate(((.2, .5, .3), (.85, .82, .7)))]
    m.rbox(.10, 1.84, -.46, .05, .08, .008, r=.003, c=(.75, .12, .10), sw='weave'); m.tube([(.10, 2.20, -.45), (.10, 1.88, -.46)], .002, 4, c=(.9, .85, .6))
# ================= 和船 =================
def small(m):
    """木の和船 全長5.6m 幅1.5m"""
    m.ground = -4; WD = (1., .97, .92); DKW = (.62, .58, .52); yb = spl([(-2.62, -.10), (-1.6, -.17), (-.2, -.20), (1.2, -.175), (2.05, -.06), (2.5, .10)]); bb = spl([(-2.62, .40), (-1.6, .48), (-.2, .52), (.9, .45), (1.7, .27), (2.3, .075), (2.5, .018)]); ym = spl([(-2.62, .08), (-1.4, .015), (0, .0), (1.2, .04), (2.0, .17), (2.5, .30)]); bm = spl([(-2.62, .56), (-1.5, .655), (0, .69), (1.1, .60), (1.9, .36), (2.35, .13), (2.5, .02)]); yt = spl([(-2.62, .36), (-1.4, .285), (0, .27), (1.2, .315), (2.0, .41), (2.5, .50)]); bt = spl([(-2.62, .60), (-1.5, .705), (0, .735), (1.1, .655), (1.9, .42), (2.35, .17), (2.5, .022)]); th = .026
    Z = np.r_[np.linspace(-2.62, 1.2, 15), np.linspace(1.42, 2.5, 9)]; c0 = lambda b, y, z: np.stack([b(z), y(z), z], 1); U = Z / 1.6
    def cl(P, dry):   # 喫水から下はぬめり、上は白け、内側は湿り
        y = P[..., 1]; k = np.clip((y - .01) / .06, 0, 1)[..., None]; q = np.clip((y - .10) / .25, 0, 1)[..., None]; a = np.array([.40, .42, .30]) * (1 - k) + np.array(WD) * (.80 + .20 * q) * k; return (a if dry else a * np.array([.70, .68, .66]) * (.55 + .45 * np.clip((y + .15) / .40, 0, 1)[..., None])).reshape(-1, 3)
    def board(A, B, n, out, v0, v1, bow=.012):
        """外板1枚: A,B=下縁と上縁の点列。厚み付き"""
        t = np.linspace(0, 1, n)[:, None, None]; O = A[None] * (1 - t) + B[None] * t; N = unit(np.cross(np.gradient(O, axis=1), np.gradient(O, axis=0))); N = N * np.sign((N * out).sum(-1, keepdims=True)); O = O + N * (bow * 4 * t * (1 - t)); I_ = O - N * th; I_[..., 0] = np.maximum(I_[..., 0], 0); Vv = v0 + (v1 - v0) * t[..., 0]
        gt(m, O, 'plank', U, Vv, c=cl(O, True), flip=orient(O, N.reshape(-1, 3))); gt(m, I_, 'plank', U + .37, Vv + .2, c=cl(I_, False), flip=orient(I_, -N.reshape(-1, 3)))
        for j, s in ((0, -1), (-1, 1)): E = np.array([O[j], I_[j]]); gt(m, E, 'plank', U, np.array([[0], [.06]]), c=cl(E, True) * .9, flip=orient(E, np.tile((B - A).mean(0) * s, (E.size // 3, 1))))
        return O, N
    for sg in (1, -1):
        with m.at(sc=(sg, 1, 1)):
            O1, N1 = board(c0(bb, yb, Z), c0(bm, ym, Z), 4, (1, -.6, 0), .02, .30); O2, N2 = board(c0(lambda z: bm(z) + .008, lambda z: ym(z) + .003, Z), c0(bt, yt, Z), 4, (1, 0, 0), .34, .66)
            P = c0(bt, yt, Z); G = []      # 小べり(縁の角材)
            nn = unit(np.stack([np.gradient(P[:, 2]), 0 * Z, -np.gradient(P[:, 0])], 1))
            for a, b in ((.026, -.045), (.030, .004), (.026, .010), (-.034, .010), (-.038, .004), (-.034, -.030)): q = P + nn * a + V(0, b, 0); q[:, 0] = np.maximum(q[:, 0], 0); G.append(q)
            G = np.array(G); gt(m, G, 'plank', U, np.array([.70, .78, .79, .88, .89, .95])[:, None], c=np.array(WD) * 1.04, flip=orient(G, (G - G.mean(0)).reshape(-1, 3)))
            m.tube(c0(lambda z: bm(z) + .006, ym, Z), .0055, 5, c=(.10, .09, .08), sw='rope'); m.tube(c0(lambda z: bb(z) + .004, yb, Z), .0055, 5, c=(.10, .09, .08), sw='rope')      # 槙肌
            for z in np.arange(-2.45, 2.2, .235):      # 釘頭
                for O, N, tt in ((O1, N1, .84), (O2, N2, .16)): j = tt * (len(O) - 1); i = np.searchsorted(Z, z) - 1; f = (z - Z[i]) / (Z[i + 1] - Z[i]); a, b = int(j), min(int(j) + 1, len(O) - 1); g = lambda Q: ((Q[a, i] * (1 - f) + Q[a, i + 1] * f) * (1 - j + a) + (Q[b, i] * (1 - f) + Q[b, i + 1] * f) * (j - a)); p, n = g(O), unit(g(N)); rivets(m, [p + n * .0005], n, .0085, .0016, 4, (.30, .42, .36), 'metal')
    # 船底・戸立て・水押し
    for k, yo in ((0, 0), (1, th)):
        G = np.array([[(x * (float(bb(z)) - (.01 if k else -.004)), float(yb(z)) + yo, z) for x in np.linspace(-1, 1, 7)] for z in Z]); gt(m, G.transpose(1, 0, 2), 'plank', U, np.linspace(0, 1, 7)[:, None] * .7, c=(.40, .42, .32) if not k else (.52, .47, .40), flip=orient(G.transpose(1, 0, 2), np.tile([0, -1. if not k else 1., 0], (G.size // 3, 1))))
    zt = -2.44; O = np.array([(float(bb(zt)), float(yb(zt))), (float(bm(zt)), float(ym(zt))), (float(bt(zt)) - .01, float(yt(zt)) - .01)]); m.poly(np.vstack([O - [th * .6, 0], (O * [-1, 1] + [th * .6, 0])[::-1]]), zt - .018, .036, ax=2, r=.004, c=(.86, .82, .76), sw='plank'); m.bx(-.60, .60, float(yt(zt)) - .035, float(yt(zt)) + .022, zt - .035, zt + .035, r=.010, c=WD, sw='plank')
    st = [(0, -.10, 1.98), (0, .02, 2.32), (0, .16, 2.52), (0, .34, 2.66), (0, .54, 2.78)]; m.sweep(st, [(-.030, -.060), (.030, -.060), (.044, .060), (-.044, .060)], up=(0, .5, -1), smooth_path=9, hard=True, caps=True, c=(.92, .86, .76), sw='plank'); m.rbox(0, .53, 2.775, .075, .09, .11, r=.012, rot=rx(-.45), c=(.30, .34, .32), sw='metal')
    # 船梁・腰掛け・すのこ
    for z, y, d in ((1.36, .235, .11), (.18, .185, .12), (-1.12, .205, .12)): x = float(bt(z)) - .035; m.rbox(0, y, z, 2 * x, .040, d, r=.006, c=WD, sw='plank'); [m.rbox(s * (x - .03), y - .06, z, .05, .10, .05, r=.006, c=DKW, sw='plank') for s in (1, -1)]
    x = float(bt(-2.05)) - .05; m.rbox(0, .195, -2.10, 2 * x, .028, .46, r=.005, c=(.94, .90, .84), sw='plank'); [m.rbox(0, .211, -2.10 + i * .155, 2 * x, .004, .006, r=.001, c=(.12, .10, .08)) for i in (-1, 0, 1)]; x = .30; m.poly([(-.30, 1.62), (.30, 1.62), (.07, 2.28), (-.07, 2.28)], .27, .024, ax=1, r=.004, c=(.94, .90, .84), sw='plank')
    for z0, z1 in ((-1.00, .06), (.30, 1.26)):
        w = min(float(bb(z0)), float(bb(z1))) - .04; n = max(3, int(2 * w / .115)); [m.rbox(-w + (i + .5) * 2 * w / n, -.128 + .004 * (i % 2), (z0 + z1) / 2, 2 * w / n - .014, .018, z1 - z0, r=.004, c=np.array(WD) * (.82 + .10 * ((i * 7) % 3) / 2), sw='plank') for i in range(n)]; [m.rbox(0, -.146, z, 2 * w, .02, .05, r=.004, c=DKW, sw='plank') for z in (z0 + .12, z1 - .12)]
    # 櫓(ろ)・櫓べそ・竹ざお・手桶・綱・箱
    a, b = V(.20, .262, -2.50), V(.10, .300, 1.55); d = b - a; m.sweep([a, a + d * .20, a + d * .46], [(-.060, -.006), (.060, -.006), (.050, .010), (-.050, .010)], scale=[1.05, 1, .55], hard=True, caps=True, c=(.86, .76, .60), sw='plank'); m.tube([a + d * .40 + V(0, .012, 0), a + d * .55 + V(0, .02, 0), a + d * .96 + V(0, .03, 0)], [.030, .032, .024], 9, c=(.88, .78, .62), sw='plank'); [rope(m, [a + d * t + V(.036 * math.cos(q), .02 + .030 * math.sin(q), .05 * q / 6) for q in np.linspace(0, 6 * PI, 22)], .005, sg=4, k=0) for t in (.42, .47)]
    m.lathe([(.020, 0), (.020, .05), (.028, .06), (.024, .085), (0, .09)], float(bt(-2.3)) - .02, float(yt(-2.3)) + .008, -2.30, n=9, c=(.45, .42, .38), sw='metal'); P = [V(-.44, .325, -2.42), V(-.40, .300, 2.02)]; m.tube([P[0] + (P[1] - P[0]) * t for t in np.linspace(0, 1, 9)], [.017] * 9, 7, c=(.78, .72, .44), sw='wood'); [m.lathe([(.0175, -.006), (.0205, 0), (.0175, .006)], *(P[0] + (P[1] - P[0]) * t), n=7, ax='z', c=(.62, .56, .32), sw='wood') for t in np.linspace(.06, .94, 11)]
    with m.at(-.18, -.108, .78, ry(.4)): m.lathe([(.115, 0), (.135, .20), (.122, .20), (.104, .018), (0, .018)], n=16, hard=(1, 2, 3), c=(.95, .86, .70), sw='wood'); [m.lathe([(.119 + h * .09, h - .008), (.123 + h * .09, h), (.121 + h * .09, h + .008)], n=16, c=(.55, .42, .22), sw='metal') for h in (.035, .150)]; m.tube([(-.128, .19, 0), (-.128, .30, 0), (.128, .30, 0), (.128, .19, 0)], .009, 6, c=(.90, .80, .64), sw='wood')
    coil(m, .14, -.108, .66, .15, 4, .012, seed=21); mound(m, -.05, -.11, -.48, .36, .22, .34, c=(.46, .60, .52), seed=23, n=20, k=6, amp=.28, floats=7, fc=(.80, .62, .40)); fbox_(m, .02, .315, -2.12, .44, .20, .32, .10); coil(m, 0, .295, 1.86, .12, 3, .011, seed=25); rope(m, [(.06, .31, 1.92), (.04, .34, 2.2), (.02, .47, 2.60), (.05, .50, 2.72)], .011)
    with m.at(.26, -.115, -.86): m.ball(0, .07, 0, .11, 10, 7, sc=(1, .72, 1.15), c=(.45, .45, .43), sw='rust'); rope(m, [(-.10, .05, .02), (-.02, .155, .0), (.09, .06, -.03)], .010, k=8)
    Sh = Surf(lambda P: np.maximum(np.maximum(np.abs(P[:, 0]) - np.where(P[:, 1] < ym(P[:, 2]), bb(P[:, 2]) + (bm(P[:, 2]) - bb(P[:, 2])) * (P[:, 1] - yb(P[:, 2])) / np.maximum(ym(P[:, 2]) - yb(P[:, 2]), .01), bm(P[:, 2]) + .008 + (bt(P[:, 2]) - bm(P[:, 2])) * (P[:, 1] - ym(P[:, 2])) / np.maximum(yt(P[:, 2]) - ym(P[:, 2]), .01)) - .011, P[:, 1] - yt(P[:, 2])), np.maximum(-2.62 - P[:, 2], P[:, 2] - 2.5)))
    for s in (1, -1): q = lambda z0, z1, y0, y1: [(s * 1.4, y0, a) for a in ((z1, z0) if s > 0 else (z0, z1))] + [(s * 1.4, y1, a) for a in ((z0, z1) if s > 0 else (z1, z0))]; [decal(m, Sh, 'weed', *q(z, z + 1.3, -.10, .085), (-s, 0, 0), 6, 3, off=.004, flip=i % 2 > 0) for i, z in enumerate((-2.55, -1.25, .05))]
    m.COL(-.75, .75, -.2, .5, -2.8, 2.8)
    with m.lod1():
        Zl = np.array([-2.62, -1.4, 0, 1.2, 2.0, 2.5]); R = [c0(lambda z: 0 * z, yb, Zl), c0(bb, yb, Zl), c0(bm, ym, Zl), c0(bt, yt, Zl), c0(lambda z: np.maximum(bt(z) - .05, 0), yt, Zl), c0(lambda z: np.maximum(bb(z) - .03, 0), lambda z: yb(z) + .05, Zl), c0(lambda z: 0 * z, lambda z: yb(z) + .05, Zl)]
        for sg in (1, -1):
            with m.at(sc=(sg, 1, 1)): [m.grid([R[i], R[i + 1]], flip=orient([R[i], R[i + 1]], np.tile(o_, (12, 1))), c=c, sw='plank') for i, (c, o_) in enumerate([((.40, .42, .32), (0, -1, 0)), ((.55, .54, .46), (1, -.5, 0)), ((.90, .87, .82), (1, 0, 0)), (WD, (0, 1, 0)), ((.55, .52, .47), (-1, 0, 0)), ((.50, .46, .40), (0, 1, 0))])]
        m.bx(-.56, .56, -.08, .36, zt - .02, zt + .02, r=.004, c=(.8, .76, .7), sw='plank'); [m.bx(-x, x, y - .02, y + .02, z - .06, z + .06, r=.004, c=WD, sw='plank') for z, y, x in ((1.36, .235, .55), (.18, .185, .69), (-1.12, .205, .67))]; m.bx(-.6, .6, .18, .21, -2.33, -1.87, r=.004, c=WD, sw='plank'); m.tube([(0, .02, 2.32), (0, .54, 2.78)], .05, 4, c=WD, sw='plank'); m.rbox(-.05, 0, -.48, .6, .2, .6, r=.08, c=(.16, .22, .2), sw='net'); m.bx(-.2, .24, .21, .41, -2.28, -1.96, r=.01, c=(.92, .93, .92), sw='gel')
DEFS = {'boat_fishing': fishing, 'boat_small': small}
MAP = {'M_plastic': 'M_boat', 'M_lamp': 'M_boat', 'M_tire': 'M_boat', 'M_detail': 'M_boatdecal', 'M_carglass': 'M_boatglass', 'M_glass': 'M_boatglass'}
def slim(m, w=.004):
    """部品ごとに間引いて cap 三角形に収める。許す誤差は部品の大きさに比例(大きな船体ほど粗くてよいが 6mm まで)。頂点は減らすだけで動かさない"""
    cap = 14600 if m.id == 'boat_fishing' else 5850; K = [g for p in m.parts for g in p.g if len(g[1]) > 12 and ident(g) not in getattr(m, 'keep', ()) and g[4] in ('M_plastic', 'M_tire', 'M_enamel', 'M_paint')]; al = sum(len(g[1]) for p in m.parts for g in p.g); fx = al - sum(len(g[1]) for g in K); sz = [float(np.ptp(g[0], 0).max()) for g in K]; kp = [ident(g) in getattr(m, 'keep', ()) for g in K]
    def run(e): return carkit.mopt([(g[0], g[2], g[1], min(.010, e * .12) if q else float(np.clip(e * z, e * .25, max(.006, e * .35))), w) for g, z, q in zip(K, sz, kp)])
    a, b = 0., .13
    for _ in range(9):
        c = (a + b) / 2; R = run(c)
        if fx + sum(map(len, R)) > cap: a = c
        else: b = c
    R = run(b); print(f'   slim {m.id} {al} -> {fx + sum(map(len, R))} (固定 {fx}) 誤差率 {b:.4f}', flush=True)
    for r, g in zip(R, K):
        if not len(r): g[1] = r.reshape(-1, 3); continue
        u, inv = np.unique(r, return_inverse=True); g[1] = inv.reshape(-1, 3)
        for i in (0, 2, 3): g[i] = g[i][u]
        if g[6] is not None: g[6] = g[6][u]
    return m
def geom(id):
    """組んで (Model, [(部品, {材質:(頂点配列, 三角形)})]) を返す。配列は 位置3 法線3 色3(線形) UV2 透け1"""
    with atlas(): m = Model(id, ('harbor',)); DEFS[id](m); slim(m); carkit.bake_ao(m); return m, [(p, carkit.finish(m, p)) for p in (*m.parts, m.lod)]
def bridge(id):
    """kit.Model(props 群)へ移す"""
    def f(k):
        import kit
        if not os.path.exists(os.path.join(OUTB, 'boat_base.png')): paint()
        import shutil; [shutil.copy(os.path.join(OUTB, n), os.path.join(kit.OUT, n)) for n in ('boat_base.png', 'boat_normal.png', 'boat_orm.png', 'boat_decal.png')]
        kit.MATDEF.update({'M_boat': dict(base='boat_base.png', normal='boat_normal.png', orm='boat_orm.png'), 'M_boatdecal': dict(base='boat_decal.png', alpha=True, rough=.8), 'M_boatglass': dict(color=(.10, .13, .135), rough=.06, opacity=.45)}); m, L = geom(id); un = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055)
        for p, G in L:
            t = k.lod if p is m.lod else k.cur
            for mt, (A, F) in G.items(): n = MAP[mt]; C = un(A[:, 6:9]); [t.faces.append(([A[i, :3] for i in q], [tuple(A[i, 9:11]) for i in q], n + '!', 1, [tuple(C[i]) for i in q], [A[i, 3:6] for i in q])) for q in F]
        k.cols += m.cols
    return f
BUILDERS = {i: (bridge(i), ('harbor',)) for i in DEFS}
if __name__ == '__main__':
    if sys.argv[1] == 'atlas': paint(); sys.exit()
    D = os.path.join(OUTB, 'b'); os.makedirs(D, exist_ok=True); json.dump({k: v for k, v in carkit.MATS.items()}, open(os.path.join(D, '_mats.json'), 'w'))
    for id in sys.argv[1].split(','):
        t = time.time()
        with atlas(): m = Model(id, ('harbor',)); DEFS[id](m); slim(m); g = Glb(); r = dict(carkit.emit(m, g), file='props'); g.save(os.path.join(D, id + '.glb')); json.dump(r, open(os.path.join(D, id + '.json'), 'w')); print(f'   {time.time() - t:.1f}s', r['size'], r['min'], r['max'], flush=True)
