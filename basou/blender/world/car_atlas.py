"""乗り物のテクスチャ。 python car_atlas.py で out/car_*.png を作る。CC0写真(docs/CREDITS_CC0.md)+自作の絵。文字はすべて架空の表記。"""
import os, math, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy.ndimage import gaussian_filter, sobel
from common import noise, smooth
SCR = os.environ.get('BASOU_CARS', '/tmp/claude-0/s/591176821164/scratchpad/A2'); OUT = os.path.join(SCR, 'out'); os.makedirs(OUT, exist_ok=True)
CC = os.environ.get('BASOU_CC0', '/tmp/claude-0/s/591176821164/scratchpad/cc0'); FONTS = os.environ.get('BASOU_FONTS', '/tmp/claude-0/s/591176821164/scratchpad/A/fonts')
W, H = 2048, 1280; DW, DH = 1024, 1152
# 名前: (幅, 高さ, 模様なら実寸m / 絵なら0)
LIST = [('bed', 512, 512, 1.3), ('plastic', 256, 256, .5), ('rubber', 256, 256, .5), ('metal', 256, 256, .6), ('galv', 256, 256, .7), ('rust', 256, 256, .6), ('rustpaint', 256, 256, .8), ('vinyl', 256, 256, .5), ('moq', 256, 256, .45), ('zab', 256, 256, .42), ('wood', 256, 256, .6), ('diamond', 256, 256, .5), ('weave', 256, 256, .4), ('engine', 256, 256, 0), ('radiator', 256, 256, 0),
        ('tside', 1024, 96, 0), ('tread', 256, 256, 0), ('tread2', 256, 256, 0), ('shoe', 256, 256, 0), ('gauge', 256, 128, 0), ('gauge2', 256, 128, 0), ('radio', 256, 96, 0), ('led', 256, 64, 0), ('hazard', 256, 64, 0), ('chrome', 64, 64, .5), ('gloss', 64, 64, .5), ('refl', 128, 128, .22), ('lens', 128, 128, .2), ('lensr', 128, 128, .13), ('lensa', 128, 128, .13), ('lensw', 128, 128, .13), ('mesh', 128, 128, .13), ('emblem', 96, 96, 0), ('crate', 256, 128, 0), ('plate0', 192, 96, 0), ('plate1', 192, 96, 0), ('plate2', 192, 96, 0), ('plate3', 192, 96, 0), ('btn', 128, 96, 0), ('scr', 128, 96, 0), ('cert', 64, 64, 0), ('net', 128, 128, .12), ('rope', 64, 64, .1), ('hull', 256, 256, 1.2)]
DLIST = [('mudlow', 1024, 176), ('mudarch', 256, 256), ('rustrun', 256, 256), ('rustspot', 256, 256), ('streak', 256, 256), ('wiper', 512, 256), ('scratch', 256, 128), ('dust', 256, 256), ('t_police', 384, 64), ('t_policew', 384, 64), ('t_garbage', 384, 64), ('t_bus', 384, 64), ('t_van', 256, 64), ('t_farm', 256, 64), ('t_boat', 256, 64), ('t_senior', 256, 48), ('t_mod', 256, 48), ('t_en', 256, 48), ('t_num', 128, 64), ('flame', 256, 96), ('t_train', 256, 64), ('t_one', 128, 64)]
def pack(L, w, h, g=4):
    o = {}; x = y = rowh = 0
    for e in sorted(L, key=lambda e: (-e[2], -e[1])):
        n, a, b = e[:3]
        if x + a > w: x = 0; y += rowh; rowh = 0
        assert y + b <= h, ('atlas full', n)
        o[n] = (x, y, a, b); x += a; rowh = max(rowh, b)
    return o
CELL = pack(LIST, W, H); DCELL = pack(DLIST, DW, DH); SW = {e[0]: (e[3] or .5) for e in LIST}
def cell(n): return CELL[n]
def uv(n, u, v, alpha=False):
    if alpha: x, y, w, h = DCELL[n]; return ((x + 1.5 + (w - 3) * u) / DW, 1 - (y + 1.5 + (h - 3) * (1 - v)) / DH)
    x, y, w, h = CELL[n]; return ((x + 2 + (w - 4) * u) / W, 1 - (y + 2 + (h - 4) * (1 - v)) / H)

def font(k, s):
    pk, f = {'no': ('noto-sans-jp', 'noto-sans-jp-japanese-900-normal.woff'), 'nb': ('noto-sans-jp', 'noto-sans-jp-japanese-600-normal.woff'), 'mg': ('yusei-magic', 'yusei-magic-japanese-400-normal.woff'), 'yj': ('yuji-boku', 'yuji-boku-japanese-400-normal.woff'), 'dela': ('dela-gothic-one', 'dela-gothic-one-japanese-400-normal.woff'), 'la': ('noto-sans-jp', 'noto-sans-jp-latin-900-normal.woff')}[k]
    for d in os.listdir(FONTS):
        if d.startswith('x_') and pk in d: return ImageFont.truetype(os.path.join(FONTS, d, 'package', 'files', f), int(s))
def ph(n, w='diff', s=256):
    import glob
    p = f'{CC}/ph/{n}/{n}_{w}_1k.jpg'; return np.asarray(Image.open(p).convert('RGB').resize((s, s), Image.LANCZOS), float) / 255
def acg(n, w, s=256): return np.asarray(Image.open(f'{CC}/acg/{n}/{n}_1K-JPG_{w}.jpg').convert('RGB').resize((s, s), Image.LANCZOS), float) / 255
def lum(a): return a @ [.3, .59, .11]
def nrm(h, k=2.):
    dx = sobel(h, 1, mode='wrap') / 8 * k * 8; dy = sobel(h, 0, mode='wrap') / 8 * k * 8; n = np.stack([-dx, dy, np.ones_like(h)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5
class Cv:
    def __init__(s, w, h, bg, S=3): s.S = S; s.w = w; s.h = h; s.im = Image.new('RGB', (w * S, h * S), bg); s.d = ImageDraw.Draw(s.im)
    def r(s, x0, y0, x1, y1, f=None, rad=0, ol=None, lw=1): S = s.S; s.d.rounded_rectangle([x0 * S, y0 * S, max(x1 * S - 1, x0 * S), max(y1 * S - 1, y0 * S)], rad * S, f, ol, int(lw * S))
    def e(s, x, y, a, b, f=None, ol=None, lw=1): S = s.S; s.d.ellipse([(x - a) * S, (y - b) * S, (x + a) * S, (y + b) * S], f, ol, int(lw * S))
    def l(s, p, f, w=1): s.d.line([(x * s.S, y * s.S) for x, y in p], f, max(1, int(w * s.S)), joint='curve')
    def p(s, p, f): s.d.polygon([(x * s.S, y * s.S) for x, y in p], f)
    def t(s, tx, x, y, z, f, k='no', w=None, an='mm'):
        F = font(k, z * s.S)
        if w and s.d.textlength(tx, F) > w * s.S: F = font(k, z * s.S * w * s.S / s.d.textlength(tx, F))
        s.d.text((x * s.S, y * s.S), tx, f, F, anchor=an)
    def a(s): return np.asarray(s.im.resize((s.w, s.h), Image.LANCZOS), float) / 255
def G(v): return (int(v), int(v), int(v))
def build():
    base = np.ones((H, W, 3)) * .5; orm = np.zeros((H, W, 3)); orm[..., 0] = 1; orm[..., 1] = .7; nor = np.zeros((H, W, 3)); nor[:] = (.5, .5, 1.)
    def put(n, b, rough=.6, metal=0., nm=None):
        x, y, w, h = CELL[n]; b = np.asarray(b, float); base[y:y + h, x:x + w] = np.clip(b if b.ndim == 3 else b[..., None], 0, 1); orm[y:y + h, x:x + w, 1] = np.clip(rough, .02, 1); orm[y:y + h, x:x + w, 2] = np.clip(metal, 0, 1)
        if nm is not None: nor[y:y + h, x:x + w] = nm
    N = lambda s, f, sd, b=1.6, fy=None: noise(s, s, f, fy or f, sd, b)
    gr = lum(acg('SurfaceImperfections003', 'Color')); sc = lum(acg('Scratches004', 'Color')); gr = gr / gr.max(); sc = np.clip(sc / np.percentile(sc, 99.8), 0, 1)
    q = N(256, 60, 1, 1.); put('plastic', .93 + .07 * N(256, 5, 2) - .12 * gr - .05 * q, .62 + .2 * gr - .08 * sc, 0, nrm(gaussian_filter(q, .6), .06))
    put('rubber', .90 + .12 * N(256, 4, 3) - .1 * gr, .80 + .12 * gr, 0, nrm(N(256, 40, 4, 1.2), .07))
    put('metal', .92 - .22 * gr[..., None] * [1, 1.05, 1.15] + .06 * sc[..., None], .42 + .28 * gr - .1 * sc, .85 - .35 * gr, nrm(N(256, 40, 5), .03))
    g = N(256, 14, 6, 3.); put('galv', .80 + .16 * (g - .5) - .12 * gr, .45 + .25 * gr + .1 * (g - .5), .8, nrm(N(256, 30, 7), .04))
    r7 = ph('rust_coarse_01'); r4 = ph('rusty_metal_04'); put('rust', r7 * .55 + r4 * .55, .88, .1, ph('rusty_metal_04', 'nor_gl'))
    pm = acg('PaintedMetal006', 'Color'); mk = smooth(.0, .16, pm[..., 0] - pm[..., 1]); put('rustpaint', (1 - mk)[..., None] * (.95 - .15 * gr[..., None]) + mk[..., None] * pm * .9, .45 + .45 * mk, .0, acg('PaintedMetal006', 'NormalGL'))
    # 荷台の床: 塗装した鋼板。積み荷を引きずった長い傷(縦=前後)、傷と角からにじむ錆、乾いた土
    gm = lum(ph('green_metal_rust', s=512)); gm = gm / gm.mean(); rg = np.random.default_rng(31); im = Image.new('L', (1536, 1536), 0); d = ImageDraw.Draw(im)
    for i in range(260): x, y, l, t = rg.uniform(0, 1536), rg.uniform(-200, 1536), rg.uniform(60, 700) * rg.uniform(.3, 1), rg.normal(0, .035) if i % 6 else rg.uniform(-1.4, 1.4); q = [(x + math.sin(t) * k * l + 5 * math.sin(k * 5 + i), y + math.cos(t) * k * l) for k in np.linspace(0, 1, 7)]; d.line(q, fill=int(rg.uniform(60, 255)), width=int(rg.choice([1, 2, 2, 3, 5])))
    ln = np.asarray(im.resize((512, 512), Image.LANCZOS), float) / 255; ln = np.maximum(ln, np.roll(ln, 256, 0) * .7); nl = noise(512, 512, 4, 4, 21); nm_ = noise(512, 512, 22, 18, 22, 1.4); nh = noise(512, 512, 90, 80, 25, 1.2); w1 = np.clip(ln * smooth(.30, .62, nl) * 1.3, 0, 1)
    w2 = smooth(.585, .640, nl * .42 + nm_ * .40 + nh * .18 + gaussian_filter(ln, 2.2) * .16); halo = gaussian_filter(w2, 5.) * (1 - w2); rr = ph('rust_coarse_01', s=512) * .75 + ph('rusty_metal_02', s=512) * [.22, .16, .10]; pt = np.array([.80, .82, .79]) * (1 - .10 * noise(512, 512, 7, 7, 23)[..., None]) * np.clip(gm, .75, 1.2)[..., None] ** .8
    b = pt * (1 - halo[..., None] * [.12, .34, .55]); b = b * (1 - w1[..., None]) + np.array([.47, .46, .45]) * w1[..., None]; b = b * (1 - w2[..., None]) + rr * w2[..., None]; mu = ph('brown_mud_02', s=512); mu = mu / mu.mean() * [.44, .37, .28]; mud = smooth(.50, .80, noise(512, 512, 3, 3, 24) * .75 + nh * .3) * .62; b = b * (1 - mud[..., None]) + mu * mud[..., None]
    put('bed', b, .50 + .38 * np.maximum(w2, mud), .5 * w1 * (1 - w2) * (1 - mud), nrm(gaussian_filter(-w1 * .7 - w2 * (.6 + .8 * nh), .9), .22))
    lw = ph('leather_white', 'nor_gl'); put('vinyl', .92 + .1 * (N(256, 6, 8) - .5) - .1 * gr, .52 + .2 * gr, 0, lw)
    c = Cv(256, 256, (112, 62, 74)); rg = np.random.default_rng(4)
    for i in range(8):
        for j in range(8): x, y = i * 32 + 16, j * 32 + 16; c.p([(x, y - 11), (x + 8, y), (x, y + 11), (x - 8, y)], (150, 98, 92) if (i + j) % 2 else (86, 66, 108)); c.e(x + 16, y + 16, 2.5, 2.5, (190, 160, 110))
    wn = ph('poly_wool_herringbone', 'nor_gl'); wl = lum(ph('poly_wool_herringbone')); wl = wl / wl.mean(); put('moq', c.a() * (.6 + .4 * wl[..., None]), .95, 0, wn); put('weave', np.clip(.85 * wl, 0, 1), .95, 0, wn)
    # 座布団(絣ふうの花柄)
    c = Cv(256, 256, (54, 40, 92))
    for i in range(5):
        for j in range(5):
            x, y = i * 51.2 + (25 if j % 2 else 0) + 14, j * 51.2 + 25; col = [(226, 214, 196), (206, 92, 104), (222, 172, 80)][(i + j * 2) % 3]
            for k in range(5): a = k * 1.2566 + i; c.e(x + 9 * math.cos(a), y + 9 * math.sin(a), 6.2, 6.2, col)
            c.e(x, y, 4, 4, (240, 210, 110)); c.l([(x + 18, y + 14), (x + 25, y + 21)], (96, 130, 92), 3)
    put('zab', c.a() * (.7 + .3 * wl[..., None]), .95, 0, wn)
    wd = ph('wood_table_worn'); put('wood', np.clip(wd * 1.5 + .05, 0, 1), .7, 0, ph('wood_table_worn', 'nor_gl'))
    dp = acg('DiamondPlate008C', 'Color'); put('diamond', lum(dp)[..., None] / lum(dp).mean() * .62 - .15 * gr[..., None], .45 + .2 * gr, .8, acg('DiamondPlate008C', 'NormalGL'))
    mt = ph('metal_plate_02'); rh = ph('rusty_metal_04'); put('hull', .93 - .25 * gr[..., None] * [.9, 1., 1.1] - .12 * smooth(.6, .8, N(256, 3, 9, 1.6, 9))[..., None], .55 + .25 * gr, 0, nrm(N(256, 5, 10), .15))
    # 機関・放熱器
    c = Cv(256, 256, G(46)); rg = np.random.default_rng(9)
    for i in range(40): x, y = rg.integers(0, 230, 2); w, h = rg.integers(14, 80, 2); v = rg.integers(30, 120); c.r(x, y, x + w, y + h, (v, v, int(v * .96)), 4, G(v * .5), 2)
    for i in range(10): p = rg.integers(0, 256, (4, 2)); c.l(p.tolist(), G(rg.integers(14, 40)), rg.integers(4, 9))
    a = c.a(); put('engine', a * (1 - .35 * gr[..., None] * [.8, 1, 1.3]), .6, .3, nrm(gaussian_filter(lum(a), 1), 1.2))
    y = np.arange(256)[:, None] * np.ones(256); x = y.T; fin = .5 + .5 * np.sin(x * 2 * np.pi / 6); tb = (y % 32) < 6; h = np.where(tb, 1, fin * .6); put('radiator', (.10 + .22 * h), .55, .6, nrm(h, .5))
    # タイヤ側面 (u=周, v=内→外)
    c = Cv(1024, 96, G(64), 2)
    for yv, v in ((2, 90), (10, 48), (12, 84), (60, 52), (62, 80), (90, 44)): c.r(0, yv, 1024, yv + 2, G(v))
    for k in range(4): c.t('YAEZAKI', k * 256 + 70, 36, 26, G(112), 'la'); c.t('145/80 R12  RADIAL', k * 256 + 190, 38, 11, G(96), 'la')
    for i in range(256): c.l([(i * 4, 76), (i * 4 + 2, 90)], G(82 if i % 2 else 54), 1.2)
    a = c.a(); n = noise(96, 1024, 30, 5, 31); dirt = smooth(.35, .8, n) * .6; h = lum(a); a = a * (1 - dirt[..., None]) * .85 + np.array([.36, .30, .22]) * dirt[..., None] * .62; put('tside', a, .86, 0, nrm(gaussian_filter(h, .7), 1.6))
    def tread(fn, dirtk=.6):
        c = Cv(256, 256, G(150)); fn(c); a = lum(c.a()); hh = gaussian_filter(a, 1.); n = noise(256, 256, 8, 8, 33); cc = np.where(a[..., None] > .4, .20, .07) * (1 + .3 * (n[..., None] - .5)); dd = smooth(.3, .8, n) * (1 - smooth(.3, .5, a) * .55) * dirtk; return cc * (1 - dd[..., None]) + np.array([.34, .275, .20]) * dd[..., None], .9, 0, nrm(hh, 1.1)
    def road(c):   # u=幅 v=周
        for x in (52, 104, 152, 204): c.r(x - 4, 0, x + 4, 256, G(20))
        for j in range(8):
            y = j * 32
            for x0, x1, s in ((0, 48, 10), (56, 100, -10), (108, 148, 8), (156, 200, 10), (208, 256, -10)): c.l([(x0, y + 8), (x1, y + 8 + s)], G(26), 3); c.l([(x0 + 8, y + 22), (x1 - 8, y + 22 + s * .6)], G(70), 1.4)
    put('tread', *tread(road))
    def road2(c):
        for x in (64, 128, 192): 
            for j in range(9): c.l([(x + (6 if j % 2 else -6), j * 32), (x + (-6 if j % 2 else 6), j * 32 + 32)], G(20), 9)
        for j in range(8): c.l([(0, j * 32 + 8), (40, j * 32 + 14)], G(20), 8); c.l([(216, j * 32 + 14), (256, j * 32 + 8)], G(20), 8)
    put('tread2', *tread(road2))
    c = Cv(256, 256, G(70)); [c.r(0, j * 64 + 6, 256, j * 64 + 26, G(190), 3) or c.r(0, j * 64 + 40, 256, j * 64 + 44, G(30)) for j in range(4)]; [c.e(x, j * 64 + 50, 6, 6, G(150)) for j in range(4) for x in (40, 90, 166, 216)]; a = lum(c.a()); n = noise(256, 256, 7, 7, 35); dd = smooth(.35, .75, n) * .75; b = (a * .45 + .06)[..., None] * [1.05, 1, .95]; put('shoe', b * (1 - dd[..., None]) + np.array([.33, .26, .185]) * dd[..., None], .75, .35 * (1 - dd), nrm(gaussian_filter(a, 1), 1.4))
    # 計器
    def dial(c, x, y, r, n, mx, lab, val, red=None):
        c.e(x, y, r, r, G(8), G(120), 1.5)
        for i in range(n * 2 + 1):
            a = -2.3 + 4.6 * i / (n * 2); L = .78 if i % 2 == 0 else .86; k = (230, 70, 50) if red and i / (n * 2) > red else G(235); c.l([(x + r * L * math.sin(a), y - r * L * math.cos(a)), (x + r * .93 * math.sin(a), y - r * .93 * math.cos(a))], k, 1.4 if i % 2 == 0 else .8)
            if i % 2 == 0: c.t(str(int(mx * i / (n * 2))), x + r * .6 * math.sin(a), y - r * .6 * math.cos(a), r * .2, k, 'la')
        c.t(lab, x, y + r * .42, r * .17, G(190), 'la'); a = -2.3 + 4.6 * val; c.l([(x, y), (x + r * .8 * math.sin(a), y - r * .8 * math.cos(a))], (255, 90, 40), 2); c.e(x, y, r * .1, r * .1, G(40))
    c = Cv(256, 128, G(22)); c.r(4, 4, 252, 124, G(12), 14, G(70), 1.5); dial(c, 92, 66, 52, 7, 140, 'km/h', .0); dial(c, 188, 46, 28, 4, 4, 'TEMP', .4); dial(c, 188, 98, 22, 2, 2, 'FUEL', .7); c.r(74, 92, 110, 101, G(30)); c.t('184203', 92, 96.5, 8, G(230), 'la'); [c.r(222, 24 + i * 18, 240, 36 + i * 18, [(60, 160, 70), (200, 60, 40), (210, 150, 40), (70, 90, 200), (120, 120, 120)][i], 2) for i in range(5)]; put('gauge', c.a(), .22)
    c = Cv(256, 128, (30, 31, 33)); c.r(6, 6, 250, 122, G(18), 12, G(90), 2); dial(c, 60, 64, 44, 6, 6, '速度', .3, .7); c.r(116, 18, 196, 58, (150, 170, 130), 5, G(80), 1.5); [c.r(122 + i * 14, 28, 133 + i * 14, 48, (36, 46, 34)) for i in range(4)]; c.t('電池', 214, 38, 13, G(220), 'nb', 30); c.r(116, 68, 178, 112, (190, 34, 26), 7); c.t('法定', 147, 90, 20, G(250), 'no'); c.e(214, 90, 20, 20, (236, 190, 40), G(40), 2); c.t('警笛', 214, 90, 13, G(20), 'no'); put('gauge2', c.a(), .3)
    c = Cv(256, 96, G(26)); c.r(4, 6, 252, 58, G(14), 4, G(60), 1); c.r(60, 14, 196, 34, (34, 60, 46), 2); c.t('AM 1206  演歌', 128, 24, 13, (150, 240, 170), 'nb'); c.e(30, 32, 17, 17, G(60), G(110), 1.5); c.e(226, 32, 17, 17, G(60), G(110), 1.5); [c.r(62 + i * 27, 40, 84 + i * 27, 52, G(80), 2) for i in range(5)]
    for i, k in enumerate(((70, 90, 160), (170, 170, 170), (170, 60, 50))): c.r(20 + i * 74, 72, 84 + i * 74, 78, k, 2); c.r(40 + i * 60, 68, 48 + i * 60, 84, G(200), 2)
    put('radio', c.a(), .4)
    c = Cv(256, 64, G(6)); c.t('八重咲駅', 62, 32, 30, (255, 150, 40), 'nb', 108); c.t('神社前', 200, 32, 30, (255, 150, 40), 'nb', 90); c.l([(122, 32), (146, 32)], (255, 150, 40), 3); c.p([(143, 24), (154, 32), (143, 40)], (255, 150, 40)); a = c.a(); yy, xx = np.mgrid[0:64, 0:256]; dots = ((xx % 3) < 2) & ((yy % 3) < 2); put('led', a * np.where(dots, 1, .25)[..., None], .2)
    c = Cv(256, 64, (236, 190, 30)); [c.p([(i * 32, 0), (i * 32 + 16, 0), (i * 32 - 16, 64), (i * 32 - 32, 64)], G(24)) for i in range(11)]; a = c.a(); put('hazard', a * (1 - .3 * noise(64, 256, 20, 5, 41)[..., None]), .5)
    put('chrome', np.full((64, 64), .95), .12, 1.); put('gloss', np.full((64, 64), .98), .16, 0.)
    # 反射鏡とレンズ
    yy, xx = np.mgrid[0:128, 0:128] / 127 * 2 - 1; rad = np.hypot(xx, yy); fac = .5 + .5 * np.cos(np.arctan2(yy, xx) * 16); put('refl', .80 + .15 * fac - .1 * rad, .16, .95, nrm(fac * .5 + .5 * np.cos(rad * 22), .45))
    rib = .5 + .5 * np.cos(np.arange(128) / 128 * 2 * np.pi * 12); R = np.tile(rib, (128, 1)); pr = (.5 + .5 * np.cos(np.mgrid[0:128, 0:128][0] / 128 * 2 * np.pi * 16)) * (.5 + .5 * np.cos(np.mgrid[0:128, 0:128][1] / 128 * 2 * np.pi * 16))
    put('lens', .88 + .1 * R, .12, 0, nrm(R, .5))
    for n, k in (('lensr', (.62, .030, .022)), ('lensa', (.95, .40, .035)), ('lensw', (.86, .87, .88))): put(n, np.array(k) * (.72 + .5 * pr[..., None]), .14, 0, nrm(pr, .7))
    yy, xx = np.mgrid[0:128, 0:128]; hx = np.minimum(np.abs((xx + yy) % 16 - 8), np.abs((xx - yy) % 16 - 8)); mk = smooth(2.4, 1.2, hx); put('mesh', .015 + .30 * mk, .5, .5, nrm(gaussian_filter(mk, .7), 1.)); hx = np.minimum(np.abs((xx + yy) % 32 - 16), np.abs((xx - yy) % 32 - 16)); mk = smooth(3.4, 1.6, hx); put('net', np.array([.09, .30, .28]) * (.25 + mk[..., None]), .9, 0, nrm(gaussian_filter(mk, .7), 1.))
    tw = .5 + .5 * np.sin((np.mgrid[0:64, 0:64][0] + np.mgrid[0:64, 0:64][1]) / 64 * 2 * np.pi * 4); put('rope', .5 + .4 * tw, .95, 0, nrm(tw, .5))
    c = Cv(96, 96, G(30)); c.e(48, 48, 44, 44, G(210), G(250), 3); [c.e(48 + 18 * math.cos(i * math.pi / 4), 48 + 18 * math.sin(i * math.pi / 4), 13, 13, (176, 30, 40)) for i in range(8)]; c.e(48, 48, 9, 9, (236, 190, 60)); put('emblem', c.a(), .2, .4)
    c = Cv(256, 128, (190, 150, 98)); c.t('八重咲りんご', 128, 46, 36, (176, 40, 30), 'mg', 236); c.t('やえざき農協 10kg', 128, 96, 24, (40, 80, 50), 'nb', 236); put('crate', c.a() * (.85 + .15 * noise(128, 256, 5, 40, 44)[..., None]), .85)
    for i, (a, b, bg, fg) in enumerate([('八重咲 50', 'あ 82-14', (240, 206, 40), G(20)), ('八重咲 30', 'さ 11-08', (242, 243, 240), (20, 80, 50)), ('八重咲 88', 'わ 00-04', (242, 243, 240), (20, 80, 50)), ('八重咲村', 'う 3-21', G(240), (30, 60, 150))]):
        c = Cv(192, 96, bg); c.r(3, 3, 189, 93, None, 7, G(150), 2); c.t(a, 96, 20, 26, fg, 'nb', 120); c.t(b, 96, 60, 58, fg, 'no', 172); c.e(38, 16, 5, 5, G(150)); c.e(154, 16, 5, 5, G(150)); A = c.a(); h = lum(A); dz = smooth(.45, .8, noise(96, 192, 6, 5, 46 + i))[..., None] * .35; put(f'plate{i}', A * (1 - dz) + np.array([.42, .34, .25]) * dz, .45, 0, nrm(gaussian_filter(-np.abs(h - h.max()), .8), .6))
    c = Cv(128, 96, G(34)); [c.r(8 + (i % 4) * 29, 8 + (i // 4) * 28, 32 + (i % 4) * 29, 30 + (i // 4) * 28, [G(110), (170, 50, 40), (60, 120, 70), (200, 170, 60), G(70), (60, 90, 160)][i % 6], 4) for i in range(12)]; put('btn', c.a(), .5)
    c = Cv(128, 96, (12, 26, 24)); [c.l([(8, 20 + i * 14), (20 + rg.integers(20, 90), 20 + i * 14)], (90, 230, 170), 2) for i in range(5)]; put('scr', c.a(), .15)
    c = Cv(64, 64, (240, 240, 236)); c.r(3, 3, 61, 61, (60, 130, 180), 3); c.t('8', 32, 34, 44, G(250), 'la'); put('cert', c.a(), .4)
    sv = lambda a, n: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(os.path.join(OUT, n), compress_level=3)
    sv(base, 'car_atlas_base.png'); sv(orm, 'car_atlas_orm.png'); sv(nor, 'car_atlas_normal.png')
    # ===== 塗装のタイル(1.6m): 水あか・細かい擦り傷・点錆
    s = 1024; g1 = lum(acg('SurfaceImperfections003', 'Color', s)); g1 = np.clip(g1 / np.percentile(g1, 99), 0, 1); sp = lum(acg('SurfaceImperfections007', 'Color', s)); sp = np.clip(sp / .8, 0, 1); s4 = lum(acg('Scratches004', 'Color', s)); s4 = np.clip(s4 / np.percentile(s4, 99.7), 0, 1); f = noise(s, s, 3, 3, 51); fine = noise(s, s, 120, 120, 52, 1.)
    stain = np.clip(g1 * (.35 + f), 0, 1); b = 1 - np.array([.10, .125, .165]) * stain[..., None] - .05 * smooth(.5, .8, f)[..., None] * [.8, 1, 1.2]; spk = smooth(.5, .95, sp) * smooth(.60, .74, noise(s, s, 6, 6, 53)) * .7; b = b * (1 - spk[..., None]) + np.array([.42, .25, .13]) * spk[..., None]; b -= .05 * s4[..., None] * smooth(.45, .7, noise(s, s, 4, 4, 54))[..., None]
    o = np.zeros((s, s, 3)); o[..., 0] = 1; o[..., 1] = np.clip(.62 + .3 * stain + .3 * spk, 0, 1); hh = noise(s, s, 6, 6, 55, 3.) * 6 + fine * .05 ; sv(b, 'car_tile_base.png'); sv(o, 'car_tile_orm.png'); sv(nrm(hh, .5), 'car_tile_normal.png')
    # ===== 透過デカール
    D = np.zeros((DH, DW, 4)); D[..., :3] = .4
    def dp_(n, rgb, a): x, y, w, h = DCELL[n]; a = np.asarray(a).copy(); a[:2] = a[-2:] = 0; a[:, :2] = a[:, -2:] = 0; D[y:y + h, x:x + w, :3] = rgb; D[y:y + h, x:x + w, 3] = np.clip(a, 0, 1)
    mu = ph('brown_mud_02', s=1024); mu = mu / mu.mean((0, 1)) * [.36, .285, .20]
    h, w = 176, 1024; v = 1 - np.arange(h)[:, None] / h; n1 = noise(h, w, 24, 4, 61); n2 = noise(h, w, 130, 24, 62, 1.1); sp1 = lum(acg('SurfaceImperfections007', 'Color', 1024))[:h * 3:3, :]; e = np.minimum(1, np.minimum(np.arange(w), w - 1 - np.arange(w)) / 60.); a = smooth(.35, .95, (1.25 - v * 1.35) * .62 + n1 * .5 + (n2 - .5) * .5) * .82 + smooth(.62, .74, n2) * smooth(1.0, .2, v) * .7; dp_('mudlow', mu[:h, :w], a * e * smooth(1., .75, v))
    yy, xx = np.mgrid[0:256, 0:256] / 255.; n2 = noise(256, 256, 40, 40, 63, 1.1); n1 = noise(256, 256, 5, 5, 64); d = np.hypot((xx - .5) * 1.5, (yy - 1.05)); a = smooth(.95, .15, d + (n1 - .5) * .7) * .75 + smooth(.60, .72, n2) * smooth(1.1, .3, d) * .85; ed = np.minimum(1, np.minimum(np.minimum(xx, 1 - xx), yy) * 8); dp_('mudarch', mu[200:456, :256], a * ed)
    lk = lum(acg('Leaking003', 'Opacity')); lk = np.clip(lk / np.percentile(lk, 99), 0, 1); ex = np.minimum(1, np.minimum(xx, 1 - xx) * 6); dp_('rustrun', np.array([.40, .20, .085]) * (.8 + .4 * n1[..., None]), smooth(.12, .85, lk) * ex * smooth(0, .03, yy) * .9); l5 = lum(acg('Leaking005', 'Opacity')); l5 = np.clip(l5 / np.percentile(l5, 99), 0, 1); dp_('streak', np.array([.16, .15, .125]) * np.ones((256, 256, 1)), smooth(.1, .9, l5) * ex * smooth(0, .03, yy) * .55)
    rs = noise(256, 256, 9, 9, 65, 1.4); dc = np.hypot(xx - .5, yy - .5) * 2; m0 = rs * .75 + .55 * (1 - dc); mk = smooth(.63, .66, m0); rim = smooth(.55, .63, m0); rt = ph('rust_coarse_01') * .7 + ph('rusty_metal_04') * .5; dp_('rustspot', rt * mk[..., None] + np.array([.45, .25, .12]) * (1 - mk[..., None]), np.maximum(mk, rim * .5) * smooth(1., .85, dc))
    yy, xx = np.mgrid[0:256, 0:512]; X = xx / 512 * 1.24 - .62; Y = yy[::-1] / 256 * .62; wipe = np.zeros((256, 512), bool)
    for cx in (-.36, .14): r_ = np.hypot(X - cx, Y + .02); an = np.arctan2(Y + .02, X - cx); wipe |= (r_ < .50) & (r_ > .10) & (an > .30) & (an < 2.75)
    dn = noise(256, 512, 6, 6, 66); fl = noise(256, 512, 90, 60, 67, 1.); wf = gaussian_filter(wipe.astype(float), 1.6); a = (.30 + .30 * dn + .12 * fl) * (1 - .93 * wf); arc = np.abs(gaussian_filter(wipe.astype(float), 2.5) - .5) < .25; a += arc * .14; edge = np.minimum(1, np.minimum(np.minimum(xx, 511 - xx) / 20, np.minimum(yy, 255 - yy) / 14)); dp_('wiper', np.array([.62, .56, .46]) * np.ones((256, 512, 1)), a * .55 * edge)
    c = np.zeros((128, 256)); rg = np.random.default_rng(12); im = Image.new('L', (768, 384)); dr = ImageDraw.Draw(im)
    for i in range(34): x, y = rg.integers(20, 748), rg.integers(20, 364); L = rg.integers(40, 320); a = rg.normal(0, .12); dr.line([(x, y), (x + L * math.cos(a), y + L * math.sin(a))], int(rg.integers(70, 255)), int(rg.integers(1, 4)))
    dp_('scratch', np.array([.33, .32, .31]) * np.ones((128, 256, 1)), np.asarray(im.resize((256, 128), Image.LANCZOS), float) / 255 * .75); yy, xx = np.mgrid[0:256, 0:256] / 255.; dc = np.hypot(xx - .5, yy - .5) * 2; dp_('dust', np.array([.60, .52, .40]) * np.ones((256, 256, 1)), smooth(1., .2, dc + (n1 - .5) * .5) * (.45 + .3 * n2))
    def tx(n, s_, fg, k='no', wear=.25, st=None):
        x, y, w, h = DCELL[n]; im = Image.new('L', (w * 4, h * 4)); dr = ImageDraw.Draw(im); z = h * 4 * .80; F = font(k, z); L = dr.textlength(s_, F)
        if L > w * 4 * .96: F = font(k, z * w * 4 * .96 / L)
        dr.text((w * 2, h * 2), s_, 255, F, anchor='mm'); a = np.asarray(im.resize((w, h), Image.LANCZOS), float) / 255; r_ = noise(h, w, w / 9, h / 9, sum(map(ord, n)), 1.1); dp_(n, np.array(fg, float) / 255 * np.ones((h, w, 1)), a * (1 - wear * smooth(.52, .7, r_)))
    tx('t_police', '八 重 咲 警 察', G(20), wear=0.05); tx('t_policew', '八 重 咲 警 察', G(238), wear=0.05); tx('t_garbage', '八重咲村 清掃', (244, 246, 242), wear=.35); tx('t_bus', '八重咲村営バス', (120, 34, 24), wear=.2); tx('t_van', '丸山モータース', (30, 48, 120), 'mg'); tx('t_farm', 'ヤエ農機', G(240)); tx('t_boat', '第八 梅丸', G(24), 'yj', .4); tx('t_senior', 'らくらく号', G(238), 'nb'); tx('t_mod', '婆 疾 風', (250, 214, 60), 'yj', .1); tx('t_en', 'KIWAMI', G(225), 'la', .1); tx('t_num', '82', G(238), 'la', .1); tx('t_train', '八重咲線', G(244), 'nb', .1); tx('t_one', 'ワンマン', (180, 30, 24), 'no', .05)
    x, y, w, h = DCELL['flame']; c = Cv(w, h, G(0)); 
    for i in range(7): y0 = 10 + i * 13; L = 150 + 70 * math.sin(i * 2.1); c.p([(0, y0 - 14), (L * .4, y0 - 9), (L * .7, y0 - 2 - 8 * (i % 2)), (L, y0 - 4), (L * .72, y0 + 5), (L * .35, y0 + 5), (0, y0 + 14)], G(255))
    a = lum(c.a()); t = np.linspace(0, 1, w)[None, :, None]; dp_('flame', np.array([1, .80, .18]) * (1 - t) + np.array([.95, .28, .05]) * t * np.ones((h, w, 1)), a)
    im = Image.fromarray((np.clip(D, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA'); im.save(os.path.join(OUT, 'car_decal.png'))
    # ===== 馬などの短毛(v方向へ流れる毛)
    s = 512; a = noise(s, s, 150, 9, 71, 1.2); b = noise(s, s, 60, 5, 72, 1.5); c = noise(s, s, 4, 4, 73); h = a * .6 + b * .4; sv(np.repeat((.80 + .32 * (h - .5) + .16 * (c - .5))[..., None], 3, 2) + .08, 'car_fur_base.png'); sv(nrm(h, .35), 'car_fur_normal.png')
if __name__ == '__main__':
    build(); print('car textures ok', max(y + h for x, y, w, h in CELL.values()), max(y + h for x, y, w, h in DCELL.values()))
