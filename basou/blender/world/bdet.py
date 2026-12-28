"""建物専用の細部アトラス(4096幅)。detail.py の架空表示を2倍解像度で描き直し、布・紙・板・商品札は写真や描き込みの新区画に差し替える。"""
import numpy as np, os, math, sys
from PIL import Image, ImageFilter
from common import *
import detail as D, arch_tex as A
from detail import C as K, font
W = 4096; SIZEH = 2688
CELLS = []
def cell(n, w, h):
    def d(f): CELLS.append((n, w, h, f)); return f
    return d
def add(n, w, h, f): CELLS.append((n, w, h, f))
def ph(id, w, h, size, seed=0, ppm=None, rot=False):
    """写真から w×h px を切り出す。size=1枚の実寸m, ppm=px/m"""
    T = A.load(id, ppm or 512, size, rot); r = np.random.default_rng(seed); oy, ox = r.integers(0, T.shape[0], 2); return T[np.ix_((np.arange(h) + oy) % T.shape[0], (np.arange(w) + ox) % T.shape[1])].copy()
def tn(a, t, k=1.0, s=1.0): return np.asarray(A.tone(a, t, k, s), float)
def hires(f, w, h):
    """detail.py の描画関数を2倍で実行。配列直書きの区画は引き伸ばす"""
    o = D.SS, D.C.out
    def out2(s, wear=.3, seed=1, dirt=(110, 98, 80)):
        a = np.asarray(s.im.resize((s.w * 2, s.h * 2), Image.LANCZOS), float) / 255; hh, ww = a.shape[:2]
        if wear > 0:
            n = noise(hh, ww, 5, 4, seed); st = noise(hh, ww, max(8, ww / 14), .6, seed + 1); g = noise(hh, ww, ww / 6, hh / 6, seed + 2, 1.0); P = ph('worn_mossy_plasterwall', ww, hh, 1.8, seed, 300); l = A.lum(P); l = np.clip(l / l.mean(), .3, 1)
            a = mix(a, a.mean(axis=2, keepdims=True) * .5 + a * .5 + .05, n * wear * .6); a = mix(a, col(*dirt), smooth(.55, .85, st) * wear * .55); a = mul(a, 1 - (1 - l) * wear * .7); a = mul(a, 1 - wear * .12 * g)
        return np.clip(a, 0, 1)
    try:
        D.SS = 4; D.C.out = out2; a = f()
        if a.shape[:2] != (h * 2, w * 2): raise ValueError
    except ValueError: D.SS, D.C.out = o; a = f(); a = np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((w * 2, h * 2), Image.LANCZOS), float) / 255
    finally: D.SS, D.C.out = o
    return a
D.CELLS and None
# ---------------------------------------------------------------- 布
def cloth(t, seed, pat=None, lace=False):
    def f():
        w = h = 256; a = tn(ph('rough_linen', w, h, .2707, seed, 1100), col(*t), 1.2, .3); y, x = np.mgrid[0:h, 0:w]
        if pat: a = pat(a, x, y)
        if lace: g = (np.sin(x * .42) * np.sin(y * .42) > .1) * .12 + .12 * ((np.sin(x * .05) * np.sin(y * .05)) > .35); a = np.clip(a * (.86 + g[..., None]), 0, 1)
        return mul(a, .9 + .2 * noise(h, w, 6, 6, seed + 9))
    return f
def flowers(k1, k2, st):
    def p(a, x, y):
        for i in range(-1, 256 // st + 1):
            for j in range(-1, 256 // st + 1):
                cx, cy = i * st + (j % 2) * st / 2, j * st; r = np.hypot((x - cx + 128) % 256 - 128, (y - cy + 128) % 256 - 128); q = np.arctan2(y - cy, x - cx); a = mix(a, col(*k1), smooth(1, 0, (r - st * .22 * (1 + .3 * np.cos(5 * q))) / 1.5) * .8); a = mix(a, col(*k2), smooth(1, 0, (r - st * .07) / 1.5))
        return a
    return p
def stripes(k, n):
    def p(a, x, y): return mix(a, col(*k), (((x * n / 256) % 1) < .28) * .6)
    return p
add('cloth_lace', 256, 256, cloth((226, 226, 218), 1, None, True)); add('cloth_beige', 256, 256, cloth((184, 160, 124), 2, stripes((150, 122, 88), 8))); add('cloth_green', 256, 256, cloth((122, 140, 112), 3, flowers((168, 178, 146), (90, 110, 84), 64))); add('cloth_blue', 256, 256, cloth((108, 126, 150), 4, stripes((80, 96, 124), 12))); add('cloth_flower', 256, 256, cloth((206, 190, 170), 5, flowers((176, 98, 90), (220, 190, 110), 52))); add('cloth_red', 256, 256, cloth((122, 44, 40), 6))
@cell('washi', 256, 256)
def _():
    a = np.ones((256, 256, 3)) * col(238, 232, 214); r = np.random.default_rng(9); im = Image.fromarray((a * 255).astype(np.uint8)); from PIL import ImageDraw; d = ImageDraw.Draw(im)
    for i in range(260): x, y = r.uniform(0, 256, 2); q = r.uniform(0, 6.3); l = r.uniform(6, 26); d.line([(x, y), (x + l * math.cos(q), y + l * math.sin(q))], (226, 218, 196) if i % 2 else (246, 241, 226), 1)
    return mul(np.asarray(im, float) / 255, .93 + .1 * noise(256, 256, 4, 4, 10))
def shoji(nx, ny, koshi):
    def f():
        w, h = 384, 768; a = np.ones((h, w, 3)) * col(236, 229, 209); a = mul(a, .92 + .12 * noise(h, w, 5, 8, 12)); a = mul(a, .97 + .06 * noise(h, w, 120, 200, 13, .8)); wd = tn(ph('fine_grained_wood', w, h, .6, 3, 700), col(166, 128, 88), .7); sh = np.ones((h, w)); m = np.zeros((h, w), bool); b = 16; k = int(h * koshi)
        def bar(x0, y0, x1, y1): m[int(y0):int(y1), int(x0):int(x1)] = 1; sh[int(y1):int(y1) + 5, int(x0):int(x1)] *= .82; sh[int(y0):int(y1), int(x1):int(x1) + 4] *= .86
        for i in range(1, nx): x = b + (w - 2 * b) * i / nx; bar(x - 3, b, x + 3, h - k)
        for i in range(1, ny): y = b + (h - b - k) * i / ny; bar(b, y - 3, w - b, y + 3)
        bar(0, 0, w, b); bar(0, h - k, w, h); bar(0, 0, b, h); bar(w - b, 0, w, h); a = mul(a, sh); a[m] = wd[m]
        if k: a[h - k + 14:h - 14, b + 8:w - b - 8] *= .9; a[h - k + 12:h - k + 16, b + 8:w - b - 8] *= .6
        a[5 * h // 9 + 40:5 * h // 9 + 70, 60:92] = np.clip(a[5 * h // 9 + 40:5 * h // 9 + 70, 60:92] * 1.05, 0, 1); return a
    return f
add('shoji', 384, 768, shoji(4, 9, .14)); add('win_shoji', 384, 384, lambda: np.asarray(Image.fromarray((shoji(6, 7, 0)() * 255).astype(np.uint8)).resize((384, 384), Image.LANCZOS), float) / 255)
@cell('fusuma', 768, 768)
def _():     # 唐紙: 雲母で刷った五弁の小紋と淡い霞、日焼けと小さなしみ
    w = h = 768; W2 = ph('rough_linen', w, h, .2707, 4, 700); a = tn(W2, col(214, 203, 176), .35, .1); y, x = np.mgrid[0:h, 0:w]; a = mul(a, .95 + .08 * noise(h, w, 260, 200, 20, .7)); st = 58; pat = np.zeros((h, w))
    for i in range(-1, w // st + 2):
        for j in range(-1, h // st + 2): cx, cy = i * st + (j % 2) * st / 2, j * st; x0, x1, y0, y1 = max(0, int(cx - 20)), min(w, int(cx + 20)), max(0, int(cy - 20)), min(h, int(cy + 20)); X, Y = x[y0:y1, x0:x1] - cx, y[y0:y1, x0:x1] - cy; r = np.hypot(X, Y); q = np.arctan2(Y, X) + (i + j) % 2 * .6; pat[y0:y1, x0:x1] = np.maximum(pat[y0:y1, x0:x1], smooth(1, -1, r - 12 * (.72 + .28 * np.abs(np.cos(2.5 * q)))) - smooth(1, -1, r - 3))
    a = mix(a, col(232, 224, 202), pat * (.45 + .3 * noise(h, w, 5, 5, 23))); m = smooth(.45, .75, noise(h, w, 2, 5, 24)); a = mix(a, col(196, 180, 146), m * .28); a = mix(a, col(150, 126, 84), smooth(.66, .82, noise(h, w, 5, 5, 22)) * .22); a = mix(a, col(168, 146, 106), smooth(600, 768, y) * .30); lac = tn(ph('dark_wood', w, h, 2.0, 1, 500), col(42, 28, 24), .3, .5)
    for x0 in (0, w // 2 - 10, w // 2 + 10 - 12, w - 12): a[:, x0:x0 + 12] = lac[:, x0:x0 + 12]
    a[:12] = lac[:12]; a[-12:] = lac[-12:]
    for cx in (w // 2 - 46, w // 2 + 46): e = np.hypot(x - cx, y - 400); a = mix(a, col(38, 30, 26), smooth(16, 14.5, e)); a = mix(a, col(120, 96, 60), smooth(16, 15, e) * smooth(12.5, 14, e))
    return a
@cell('shutter', 512, 512)
def _(): a = ph('painted_metal_shutter', 512, 512, 2.0, 0, 256); c = tn(a, col(170, 174, 172), 1.5, .6); R = ph('rusty_metal_02', 512, 512, 1.0, 1, 512); st = noise(512, 512, 40, .5, 40); k = smooth(.55, .8, st * .6 + .5 * (1 - A.lum(R))) * smooth(-.2, 1, np.mgrid[0:512, 0:512][0] / 512); c = mix(c, tn(R, col(136, 88, 56), .6), k * .75); return mul(c, A.ao(a, .9))
@cell('door_steel', 256, 512)
def _():
    B = ph('white_plaster_02', 256, 512, 1.0, 3, 500); c = tn(B, col(186, 182, 170), .8, .4); y, x = np.mgrid[0:512, 0:256]; e = lambda x0, y0, x1, y1: (x >= x0) & (x < x1) & (y >= y0) & (y < y1)
    for (x0, y0, x1, y1), k in (((14, 14, 242, 498), .9), ((40, 44, 216, 236), .5)): m = e(x0, y0, x1, y1) & ~e(x0 + 3, y0 + 3, x1 - 3, y1 - 3); c[m] *= k
    g = e(46, 50, 210, 230); c[g] = (col(96, 112, 116) * (.8 + .5 * (noise(512, 256, 3, 5, 41))[..., None]))[g]; g = e(212, 262, 232, 306); c[g] = col(92, 92, 92); g = e(216, 268, 228, 280); c[g] = col(190, 188, 182)
    for i in range(7): c[380 + i * 14:386 + i * 14, 50:206] *= .55; c[386 + i * 14:389 + i * 14, 50:206] *= 1.15
    R = ph('rusty_metal_02', 256, 512, 1.0, 5, 512); k = smooth(430, 512, y) * smooth(.35, .7, 1 - A.lum(R)) + smooth(.72, .85, noise(512, 256, 30, .8, 42)) * .5; return np.clip(mix(c, tn(R, col(120, 76, 48), .7), np.clip(k, 0, 1) * .8), 0, 1)
@cell('drawer', 384, 192)
def _():
    c = tn(ph('fine_grained_wood', 384, 192, .6, 6, 900, True), col(112, 70, 42), .8, .8); y, x = np.mgrid[0:192, 0:384]; e = np.minimum(np.minimum(x, 383 - x), np.minimum(y, 191 - y)); c = mul(c, .35 + .65 * smooth(1, 6, e)); c = mul(c, 1 + .2 * smooth(8, 6, e) * smooth(5, 6, e))
    ir = lambda m, k: c.__setitem__(m, (np.ones_like(c) * col(*k) * (.7 + .6 * noise(192, 384, 90, 60, 43))[..., None])[m])
    for cx in (96, 288):
        r = np.hypot((x - cx) / 1.7, y - 84); ir(r < 17, (40, 38, 36)); h = np.hypot((x - cx) / 1.35, y - 92); m = (h < 24) & (h > 18) & (y > 88); c[m] = col(74, 70, 64)
    for a, b in ((0, 0), (0, 1), (1, 0), (1, 1)): xx = 383 - x if a else x; yy = 191 - y if b else y; ir(((xx < 26) & (yy < 26)) & ((xx < 8) | (yy < 8) | (xx + yy < 30)), (46, 43, 40))
    return np.clip(c, 0, 1)
@cell('rm_wall', 256, 256)
def _(): return tn(ph('clay_plaster', 256, 256, 2.0, 7, 200), col(150, 132, 104), 1.3) * np.clip(.75 + .35 * (np.mgrid[0:256, 0:256][0] / 256), 0, 1)[..., None]
@cell('rm_floor', 256, 256)
def _(): return tn(ph('tatami_mat', 256, 256, 1.8, 7, 142), col(138, 124, 82), 1.2)
@cell('rm_board', 256, 256)
def _(): return tn(ph('dark_wooden_planks', 256, 256, 2.0, 7, 256), col(74, 56, 42), 1.0)
@cell('kaki', 256, 256)
def _():     # 土間・囲炉裏の灰
    a = tn(ph('concrete_wall_006', 256, 256, 2.0, 7, 400), col(176, 172, 164), .8, .2); return mul(a, .8 + .35 * noise(256, 256, 20, 20, 44, 1.2))
@cell('win_far', 256, 256)
def _():     # 遠景用: 部屋が暗く透け、端にカーテン
    y, x = np.mgrid[0:256, 0:256] / 256.; a = np.ones((256, 256, 3)) * col(52, 46, 40); a = mul(a, .7 + .6 * noise(256, 256, 3, 3, 50)); w = .5 + .5 * np.sin(x * 120); c = col(150, 134, 110) * (.6 + .4 * w)[..., None]; return mix(a, c, smooth(.24, .2, np.minimum(x, 1 - x)))
@cell('woodend', 128, 128)
def _():
    y, x = np.mgrid[0:128, 0:128]; r = np.hypot(x - 60, y - 66) + 5 * noise(128, 128, 5, 5, 51); a = tn(ph('fine_grained_wood', 128, 128, .6, 8, 400), col(182, 146, 104), .6); a = mul(a, .86 + .14 * np.sin(r * .9)); return mix(a, col(70, 54, 42), smooth(56, 63, r))
@cell('dial', 192, 192)
def _():
    c = K(96, 96, (24, 24, 26)); c.e(48, 48, 46, 46, (38, 38, 40)); c.e(48, 48, 40, 40, (18, 18, 20))
    for i in range(10): a = -1.0 + i * .53; x, y = 48 + 29 * math.sin(a), 48 - 29 * math.cos(a); c.e(x, y, 6.6, 6.6, (226, 222, 208)); c.t(str((i + 1) % 10), x - 4, y - 5, x + 4, y + 5, (20, 20, 22), 'nb')
    c.e(48, 48, 17, 17, (228, 222, 204)); c.t('八重咲', 35, 40, 61, 50, (40, 40, 40), 'nb'); return c
D_S = lambda n, w, h, *a, **k: None
def sg(n, w, h, *a, **k): i = len(D.CELLS); D.sign(n, w, h, *a, **k); CELLS.append((n, w * 2, h * 2, 'D', D.CELLS.pop(i)))
sg('sg_banya', 192, 48, '八重咲漁協 番屋', (170, 146, 110), (30, 24, 20), 'yj', wear=.4); sg('sg_fish', 384, 56, '八重咲漁港 荷さばき所', (232, 236, 238), (24, 70, 130), 'no', wear=.4); sg('sg_nofish', 96, 64, '足もと注意', (240, 206, 50), (24, 24, 26), 'no', wear=.3, sub='海に落ちた人 今月 二名'); sg('sg_kawari', 64, 160, '大漁祈願', (196, 40, 30), (250, 240, 214), 'yj', True, wear=.2); sg('sg_light', 128, 40, '八重咲岬灯台', (60, 70, 74), (236, 236, 230), 'mn', wear=.2)
sg('sg_hyosatsu', 32, 80, '鬼塚', (190, 160, 118), (28, 22, 18), 'yj', True, wear=.2); sg('sg_hyosatsu2', 32, 80, '佐藤', (206, 202, 192), (28, 28, 30), 'mn', True, wear=.15); sg('sg_ema', 96, 64, '腰痛平癒', (196, 160, 112), (120, 30, 24), 'yj', wear=.2)
# ---------------------------------------------------------------- 商品の札(立体の商品に巻く)
P_ = [(196, 44, 34), (226, 168, 40), (36, 104, 66), (48, 76, 146), (226, 218, 198), (140, 52, 84), (222, 112, 40), (84, 56, 42), (70, 140, 170), (240, 240, 236)]
NM = dict(bag=['村せんべい', '芋チップ', 'あられ', '黒豆菓子', 'しけせん', 'こんぶ飴'], can=['鯖みそ', '白桃', '蜜柑', '牛大和煮', 'いわし', '小豆'], bot=['醤油', '米酢', '麦茶', '清酒八重', 'みりん', 'つゆの素'], box=['洗剤', '線香', '湿布', '腰薬', '電池', '番茶'])
def label(k, i):
    w, h = {'bag': (96, 128), 'can': (128, 64), 'bot': (128, 80), 'box': (96, 72)}[k]
    def f():
        r = np.random.default_rng(i * 7 + len(k) * 31); b = P_[(i * 3 + len(k)) % 10]; q = P_[(i * 7 + 4) % 10]; q = q if q != b else (246, 240, 224); fg = (250, 246, 232) if sum(b) < 420 else (150, 30, 26); c = K(w, h, b); t = NM[k][i]
        if k == 'bag': c.r(0, 0, w, 9, tuple(int(v * .6) for v in b)); c.r(0, h - 7, w, h, tuple(int(v * .6) for v in b)); c.e(48, 84, 36, 26, q); [c.e(48 + r.uniform(-24, 24), 84 + r.uniform(-14, 14), 9, 7, (214, 160, 86), (150, 96, 44), 1) for _ in range(7)]; c.t(t, 6, 16, 90, 50, fg, 'dela', st=1.2, sc=(40, 20, 16)); c.t('内容量 百瓦', 20, 112, 76, 120, fg, 'nb')
        elif k == 'can':
            for x in (0, 64): c.r(x + 2, 8, x + 62, 56, q, 3); c.t(t, x + 6, 14, x + 58, 40, (150, 26, 22) if sum(q) > 420 else (250, 246, 232), 'no'); c.e(x + 32, 48, 14, 5, (220, 150, 80))
        elif k == 'bot':
            for x in (0, 64): c.r(x + 3, 3, x + 61, 77, (240, 233, 214)); c.r(x + 6, 6, x + 58, 14, b); c.t(t, x + 12, 18, x + 52, 60, (40, 24, 20), 'yj', len(t) < 3); c.r(x + 6, 66, x + 58, 74, b)
        else: c.r(0, 0, w, 12, q); c.e(76, 50, 14, 14, q); c.t(t, 6, 18, 66, 48, fg, 'no'); c.t('お徳用', 8, 54, 50, 66, fg, 'nb')
        return c
    return w * 2, h * 2, f
for k in NM:
    for i in range(6): w_, h_, f_ = label(k, i); add(f'lab_{k}{i}', w_, h_, f_)
@cell('news', 256, 192)
def _():
    c = K(128, 96, (222, 216, 198)); c.t('八重咲新報', 112, 4, 126, 64, (30, 30, 30), 'mn', True); c.r(60, 6, 104, 44, (120, 118, 112)); c.t('婆 また走る', 8, 6, 54, 22, (20, 20, 20), 'no'); r = np.random.default_rng(3)
    for j in range(4):
        for i in range(24): c.l([(6 + i * 2.2 + (54 if j > 1 else 0) * 0 + (0 if j < 3 else 52), 26 + (j % 3) * 23), (6 + i * 2.2 + (0 if j < 3 else 52), 26 + (j % 3) * 23 + r.uniform(12, 20))], (96, 94, 90), .9)
    return c
@cell('kokuban', 352, 192)
def _():     # 荷さばき所の黒板: 本日の相場(魚名と値は架空の書き付け)
    c = K(176, 96, (38, 62, 52)); r = np.random.default_rng(12); W_ = (226, 228, 218); [c.e(r.uniform(10, 166), r.uniform(10, 86), r.uniform(12, 34), r.uniform(5, 12), (48, 72, 62)) for _ in range(12)]
    c.t('本日の相場', 8, 4, 92, 20, W_, 'yj'); c.t('朝四時半 開始', 104, 8, 170, 19, (236, 206, 120), 'yj'); c.l([(8, 22), (168, 22)], W_, .8)
    for i, (n, v) in enumerate((('あじ', '八百'), ('さば', '六百'), ('真鯛', '三千'), ('いか', '千二百'), ('たこ', '二千'), ('かれい', '休み'))): x, y = 8 + (i % 2) * 84, 27 + (i // 2) * 16; c.t(n, x, y, x + 32, y + 13, W_, 'yj'); c.t(v, x + 40, y, x + 76, y + 13, (244, 170, 150) if v == '休み' else W_, 'yj')
    c.l([(8, 77), (168, 77)], W_, .6); c.t('沖は波高し 無理をせず帰れ', 8, 80, 150, 92, (236, 206, 120), 'yj'); return c
@cell('poster_kenko', 192, 256)
def _():     # 診療所の貼り紙(架空)
    c = K(96, 128, (236, 244, 236)); c.r(0, 0, 96, 26, (40, 128, 104)); c.t('けんこう相談', 5, 5, 91, 22, (248, 250, 244), 'mg'); c.e(48, 58, 23, 23, (250, 214, 130)); c.e(40, 54, 2.4, 3, (60, 50, 40)); c.e(56, 54, 2.4, 3, (60, 50, 40)); c.p([(38, 64), (58, 64), (53, 71), (43, 71)], (200, 70, 60)); c.t('手洗い うがい', 8, 86, 88, 101, (36, 84, 76), 'mg'); c.t('毎朝 血圧をはかろう', 6, 106, 90, 119, (90, 90, 88), 'nb'); return c
@cell('painting2', 192, 272)
def _():     # 玄関広間の縦長の絵: 壺の椿
    c = K(96, 136, (186, 168, 128)); r = np.random.default_rng(21); [c.e(r.uniform(0, 96), r.uniform(0, 96), r.uniform(14, 30), r.uniform(8, 18), tuple(int(v + r.uniform(-9, 9)) for v in (180, 160, 118))) for _ in range(26)]; c.r(0, 104, 96, 136, (112, 74, 48)); c.r(0, 103, 96, 105, (142, 98, 64))
    c.e(48, 110, 22, 4, (74, 48, 34)); c.p([(38, 66), (58, 66), (56, 74), (68, 88), (64, 106), (54, 112), (42, 112), (32, 106), (28, 88), (40, 74)], (54, 84, 112)); c.p([(41, 78), (46, 76), (40, 100), (35, 92)], (116, 146, 168))
    for x, y in ((22, 26), (74, 22), (48, 14), (14, 48), (82, 46)): c.l([(48, 68), ((48 + x) / 2 + 3, (68 + y) / 2), (x, y)], (70, 58, 36), 1.6)
    for i in range(34): a = r.uniform(0, 6.28); d = r.uniform(8, 38); x, y = 48 + d * np.cos(a) * 1.05, 38 + d * np.sin(a) * .72; t = r.uniform(0, 3.1); dx, dy = 7 * np.cos(t), 7 * np.sin(t); g = r.uniform(.7, 1.25); c.p([(x - dx, y - dy), (x + dy * .42, y - dx * .42), (x + dx, y + dy), (x - dy * .42, y + dx * .42)], tuple(int(v * g) for v in (52, 82, 46)))
    for x, y, q in ((22, 26, 9), (74, 23, 10), (47, 32, 12), (14, 49, 7), (80, 47, 8), (50, 13, 7)): c.e(x, y, q, q * .9, (150, 34, 34)); c.e(x - q * .2, y - q * .2, q * .7, q * .6, (196, 56, 50)); c.e(x, y, q * .28, q * .28, (236, 200, 96))
    return c
SKIP = set('plate0 plate1 plate2 plate3 lamp_round lamp_rect lamp_led lamp_tail lamp_tail_h lamp_amber grille mesh tread tyre_side hub alloy sg_police sg_police_w sg_garbage sg_bus sg_bus_led sg_van sg_busstop jihanki post_face kairanban melon melon_net soup rocket_lab henohe crossing_x hazard hazard_red sg_welcome sg_site sg_race_gate sg_gomi odds fab_towel fab_stripe fab_white banner_red'.split())
def pack():
    names = {c[0] for c in CELLS} | SKIP; it = CELLS + [(n, w * 2, h * 2, 'D', (n, w, h, f)) for n, w, h, f in D.CELLS if n not in names]; it = sorted(it, key=lambda c: (-c[2], -c[1], c[0])); L = {}; g = 8; y = 0; free = []; x = rowh = 0
    for c in it:       # 段の右余白・小区画の積み上げで詰める
        w, h = c[1] + g, c[2] + g; ok = False
        for k, (fx, fy, fw, fh) in enumerate(free):
            if w <= fw and h <= fh: L[c[0]] = (fx + g // 2, fy + g // 2, c[1], c[2]); free[k] = (fx + w, fy, fw - w, h) if False else (fx + w, fy, fw - w, fh); free.append((fx, fy + h, w, fh - h)); ok = True; break
        if ok: continue
        if x + w > W: free.append((x, y, W - x, rowh)); y += rowh; x = 0; rowh = 0
        rowh = max(rowh, h); L[c[0]] = (x + g // 2, y + g // 2, c[1], c[2]); free.append((x, y + h, w, rowh - h)); x += w
    return L, y + rowh, it
def build():
    L, used, it = pack(); print('bdet used', used, len(it)); assert used <= SIZEH; S = np.full((SIZEH, W, 3), .4)
    for c in it:
        n, w, h, f = c[:4]
        try:
            if f == 'D': q = c[4]; a = hires(q[3], q[1], q[2])
            else:
                o = D.SS; D.SS = 4; a = f(); 
                if isinstance(a, K): a = np.asarray(a.im.resize((w, h), Image.LANCZOS), float) / 255
                D.SS = o
        except Exception as e: D.SS = 2; print('cell', n, repr(e)); raise
        x, y, _, _ = L[n]; assert a.shape[:2] == (h, w), (n, a.shape); S[y - 4:y + h + 4, x - 4:x + w + 4] = np.pad(a, ((4, 4), (4, 4), (0, 0)), 'edge')
    for n, w, h, p in [(k, *L[k][2:], os.path.join(OUT, 'rooms', k + '.png')) for k in L]:     # Cyclesで焼いた室内写真などの上書き
        if os.path.exists(p): x, y = L[n][:2]; S[y - 4:y + h + 4, x - 4:x + w + 4] = np.pad(np.asarray(Image.open(p).convert('RGB').resize((w, h), Image.LANCZOS), float) / 255, ((4, 4), (4, 4), (0, 0)), 'edge')
    Image.fromarray((np.clip(S, 0, 1) * 255 + .5).astype(np.uint8)).save(os.path.join(OUT, 'bdet_base.png'), compress_level=1)
for i in range(5): add(f'room{i}', 512, 384, lambda: tn(ph('clay_plaster', 512, 384, 2.0, 7, 200), col(110, 96, 76), 1.2))
if __name__ == '__main__': build()
