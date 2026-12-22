"""細部アトラス: 看板文字・障子・商品・灯火・プレート等。すべて自作の架空表示。"""
import numpy as np, json, os, math
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from common import *
SS = 2
def fpath(n):
    pk, f = {'mg': ('yusei-magic', 'yusei-magic-japanese-400-normal.woff'), 'dela': ('dela-gothic-one', 'dela-gothic-one-japanese-400-normal.woff'),
             'no': ('noto-sans-jp', 'noto-sans-jp-japanese-900-normal.woff'), 'nb': ('noto-sans-jp', 'noto-sans-jp-japanese-600-normal.woff'), 'yj': ('yuji-boku', 'yuji-boku-japanese-400-normal.woff'),
             'mn': ('shippori-mincho-b1', 'shippori-mincho-b1-japanese-800-normal.woff'), 'ipa': (None, None)}[n]
    if pk is None: return '/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf'
    for d in os.listdir(FONTS):
        if d.startswith('x_') and pk in d: return os.path.join(FONTS, d, 'package', 'files', f)
_fc = {}
def font(n, s):
    k = (n, int(s))
    if k not in _fc: _fc[k] = ImageFont.truetype(fpath(n), int(s))
    return _fc[k]
class C:
    """描画キャンバス(SS倍)"""
    def __init__(s, w, h, bg): s.w = w; s.h = h; s.im = Image.new('RGB', (w * SS, h * SS), bg); s.d = ImageDraw.Draw(s.im)
    def r(s, x0, y0, x1, y1, f, rad=0, ol=None, lw=1):
        b = [x0 * SS, y0 * SS, x1 * SS - 1, y1 * SS - 1]
        if b[2] < b[0] or b[3] < b[1]: return
        if rad: s.d.rounded_rectangle(b, rad * SS, f, ol, int(lw * SS))
        else: s.d.rectangle(b, f, ol, int(lw * SS))
    def e(s, cx, cy, rx, ry, f, ol=None, lw=1): s.d.ellipse([(cx - rx) * SS, (cy - ry) * SS, (cx + rx) * SS, (cy + ry) * SS], f, ol, int(lw * SS))
    def p(s, pts, f): s.d.polygon([(x * SS, y * SS) for x, y in pts], f)
    def l(s, pts, f, w=1): s.d.line([(x * SS, y * SS) for x, y in pts], f, max(1, int(w * SS)), joint='curve')
    def t(s, txt, x0, y0, x1, y1, f, fn='no', v=False, st=0, sc=None, sp=1.0):
        """枠いっぱいに文字。v=縦書き"""
        bw, bh = (x1 - x0) * SS, (y1 - y0) * SS
        if v:
            n = len(txt); z = min(bw, bh / n * sp); F = font(fn, z * .98); step = bh / n
            for i, ch in enumerate(txt):
                if ch == 'ー': ch = '｜'
                s.d.text((x0 * SS + bw / 2, y0 * SS + step * (i + .5)), ch, f, F, anchor='mm', stroke_width=int(st * SS), stroke_fill=sc or f)
        else:
            F = font(fn, bh * .96); L = s.d.textlength(txt, F)
            z = bh * .96
            if L > bw: z *= bw / L; F = font(fn, z)
            s.d.text(((x0 + x1) / 2 * SS, (y0 + y1) / 2 * SS), txt, f, F, anchor='mm', stroke_width=int(st * SS), stroke_fill=sc or f)
    def out(s, wear=.3, seed=1, dirt=(110, 98, 80)):
        a = np.asarray(s.im.resize((s.w, s.h), Image.LANCZOS), float) / 255; h, w = a.shape[:2]
        if wear > 0:
            n = noise(h, w, 5, 4, seed); st = noise(h, w, max(6, w / 10), .6, seed + 1); g = noise(h, w, w / 6, h / 6, seed + 2, 1.0)
            a = mix(a, a.mean(axis=2, keepdims=True) * .5 + a * .5 + .06, n * wear * .7); a = mix(a, col(*dirt), smooth(.55, .85, st) * wear * .8); a = mix(a, col(dirt[0], dirt[1] * .85, dirt[2] * .7), smooth(.72, .85, g) * wear * .8); a = mul(a, 1 - wear * .15 * g)
        return np.clip(a, 0, 1)
CELLS = []
def cell(name, w, h):
    def d(f): CELLS.append((name, w, h, f)); return f
    return d
def sign(name, w, h, txt, bg, fg, fn='no', v=False, wear=.35, border=None, sub=None, st=0, sc=None, pad=.12):
    def f():
        c = C(w, h, bg)
        if border: c.r(2, 2, w - 2, h - 2, None, ol=border, lw=2)
        p = pad * min(w, h)
        if sub and not v: c.t(txt, p * 1.5, p, w - p * 1.5, h * .70, fg, fn, st=st, sc=sc); c.t(sub, p * 2, h * .72, w - p * 2, h - p * .8, fg, 'nb')
        else: c.t(txt, p * 1.4, p, w - p * 1.4, h - p, fg, fn, v, st, sc)
        return c.out(wear, hash(name) % 1 + sum(map(ord, name)))
    CELLS.append((name, w, h, f))
# ---- 看板
sign('sg_store', 512, 96, 'よろず屋 八重マート', (236, 226, 196), (170, 34, 26), 'dela', border=(40, 84, 52), wear=.45)
sign('sg_store2', 256, 48, '酒・たばこ・切手・なんでも', (40, 84, 52), (240, 232, 206), 'nb', wear=.4)
sign('sg_koban', 256, 60, '八重咲駐在所', (240, 240, 236), (30, 30, 34), 'no', wear=.15)
sign('sg_ja', 512, 96, '農産物直売所', (32, 110, 62), (250, 246, 226), 'mg', wear=.3, sub='八重咲の畑から 毎朝とれたて')
sign('sg_clinic', 384, 64, '八重咲診療所', (232, 238, 240), (28, 84, 120), 'nb', wear=.2)
sign('sg_pawn', 256, 80, '質屋 まるふく', (44, 34, 28), (224, 186, 92), 'mn', wear=.25)
sign('sg_station', 256, 60, '八重咲駅', (92, 66, 46), (244, 238, 220), 'mn', wear=.3)
sign('sg_shrine', 60, 180, '八重咲神社', (70, 50, 36), (226, 186, 90), 'yj', True, wear=.25)
sign('sg_school', 48, 256, '八重咲村立八重咲分校', (178, 150, 112), (30, 24, 20), 'yj', True, wear=.35)
sign('sg_race', 512, 72, '八重咲草競馬場', (30, 78, 56), (246, 240, 214), 'dela', wear=.25)
sign('sg_bath', 320, 72, '銭湯 八重の湯', (232, 224, 204), (28, 52, 104), 'yj', wear=.35)
sign('sg_bath_v', 64, 256, '八重の湯', (222, 218, 206), (28, 52, 104), 'no', True, wear=.45)
sign('sg_garage', 512, 80, '丸山モータース', (232, 206, 60), (26, 40, 120), 'dela', wear=.5, sub='車検・板金・農機修理 まかせろ')
sign('sg_gas', 320, 64, '八重咲給油所', (216, 60, 34), (250, 246, 236), 'dela', wear=.3)
sign('sg_shopa', 256, 56, '理容 みどりや', (228, 236, 232), (22, 100, 84), 'mg', wear=.55)
sign('sg_shopb', 256, 56, '鈴村時計眼鏡店', (222, 210, 180), (120, 30, 30), 'mg', wear=.65)
sign('sg_site', 256, 160, '八重咲リゾート計画', (244, 244, 240), (196, 34, 30), 'no', wear=.25, border=(196, 34, 30), sub='村の未来を一括造成  西園寺開発')
sign('sg_yakisoba', 256, 64, 'やきそば', (206, 36, 26), (252, 236, 90), 'dela', wear=.12, st=1, sc=(60, 10, 6))
sign('sg_tako', 256, 64, 'たこやき', (226, 150, 24), (150, 20, 14), 'dela', wear=.12)
sign('sg_race_gate', 256, 48, '投票所', (244, 240, 226), (150, 26, 26), 'no', wear=.25)
sign('sg_mujin', 192, 96, 'やさい 一ふくろ百円', (214, 190, 150), (40, 28, 22), 'mg', wear=.4, sub='お代は箱へ。見てるぞ。')
sign('sg_gomi', 160, 112, 'ゴミ集積所', (238, 238, 230), (24, 96, 60), 'no', wear=.4, border=(24, 96, 60), sub='もえるゴミ 月・木 朝八時まで')
sign('sg_kakashi', 64, 64, 'へのへの', (228, 214, 184), (30, 26, 24), 'mg', wear=.2)
sign('sg_police', 256, 44, '八重咲警察', (26, 27, 30), (240, 240, 238), 'no', wear=.0)
sign('sg_police_w', 256, 44, '八重咲警察', (236, 237, 238), (24, 24, 28), 'no', wear=.0)
sign('sg_garbage', 256, 44, '八重咲村 清掃', (108, 172, 196), (250, 250, 246), 'no', wear=.1)
sign('sg_bus', 320, 44, '八重咲村営バス', (238, 234, 220), (170, 52, 34), 'no', wear=.05)
sign('sg_van', 160, 40, '丸山モータース', (238, 238, 236), (30, 50, 130), 'mg', wear=.05)
sign('sg_drug', 128, 40, '内科・外科・腰', (232, 238, 240), (40, 70, 90), 'nb', wear=.2)
@cell('sg_bus_led', 160, 32)
def _():
    c = C(160, 32, (14, 14, 14)); c.t('八重咲駅前', 6, 3, 154, 29, (255, 150, 30), 'no'); return c.out(0)
@cell('sg_welcome', 384, 192)
def _():
    c = C(384, 192, (126, 178, 206)); c.p([(0, 120), (60, 70), (110, 104), (170, 44), (240, 108), (300, 66), (384, 112), (384, 192), (0, 192)], (74, 122, 92)); c.p([(0, 138), (384, 126), (384, 192), (0, 192)], (142, 168, 74))
    for i in range(8): c.l([(0, 146 + i * 6), (384, 135 + i * 7)], (112, 142, 58), 1.2)
    c.e(330, 34, 17, 17, (240, 190, 70)); c.t('ようこそ', 24, 16, 170, 52, (255, 252, 240), 'mg', st=2, sc=(40, 60, 70)); c.t('八重咲村', 40, 58, 344, 130, (255, 252, 240), 'dela', st=3, sc=(160, 40, 30)); c.t('人口 二百十四人  うち元気 八十二人', 40, 152, 344, 178, (40, 44, 30), 'nb'); return c.out(.45, 5)
@cell('sg_eki', 256, 128)
def _():
    c = C(256, 128, (244, 244, 240)); c.t('やえざき', 40, 12, 216, 60, (24, 24, 26), 'no'); c.t('八重咲', 90, 60, 166, 82, (24, 24, 26), 'nb'); c.r(0, 88, 256, 104, (46, 116, 92)); c.t('かみさわ', 12, 107, 70, 124, (24, 24, 26), 'nb'); c.t('おくやま', 186, 107, 244, 124, (24, 24, 26), 'nb'); return c.out(.3, 6)
@cell('sg_busstop', 128, 128)
def _():
    c = C(128, 128, (70, 74, 70)); c.e(64, 64, 62, 62, (240, 238, 228)); c.r(4, 46, 124, 82, (198, 70, 40)); c.t('分校前', 18, 48, 110, 80, (250, 248, 240), 'no'); c.t('村営バス', 36, 20, 92, 40, (60, 50, 44), 'nb'); c.t('一日三本', 38, 88, 90, 108, (60, 50, 44), 'nb'); return c.out(.4, 7)
@cell('sg_table', 80, 128)
def _():
    c = C(80, 128, (240, 238, 228)); c.t('時刻表', 14, 4, 66, 22, (40, 40, 60), 'no')
    for i, (a, b) in enumerate([('7', '12'), ('12', '40'), ('17', '05')]): y = 32 + i * 28; c.r(6, y, 74, y + 22, (224, 226, 224)); c.t(a, 8, y + 2, 34, y + 20, (190, 50, 30), 'no'); c.t(b, 42, y + 2, 72, y + 20, (40, 40, 44), 'nb')
    return c.out(.35, 8)
@cell('sg_gas_price', 96, 192)
def _():
    c = C(96, 192, (246, 244, 238)); c.r(0, 0, 96, 34, (216, 60, 34)); c.t('給油所', 10, 4, 86, 31, (255, 250, 240), 'no')
    for i, (a, b, f) in enumerate([('並', '198', (200, 40, 30)), ('高', '209', (210, 140, 20)), ('軽', '177', (30, 120, 60))]): y = 42 + i * 50; c.r(5, y, 91, y + 44, (24, 24, 28)); c.t(a, 8, y + 8, 34, y + 36, f, 'no'); c.t(b, 38, y + 6, 89, y + 38, (255, 236, 160), 'no')
    return c.out(.25, 9)
@cell('odds', 256, 160)
def _():
    c = C(256, 160, (18, 26, 22)); c.t('八重咲賞  単勝オッズ', 20, 6, 236, 28, (255, 210, 90), 'no'); nm = ['オクヤマシグレ', 'ドロンコスター', 'ハヤメノヒルネ', 'カカシノイトコ', 'ナガネギロード', 'ユウヤケチャイム']; od = ['2.4', '3.8', '6.1', '12.5', '28.0', '99.9']; cc = [(240, 240, 240), (40, 40, 44), (210, 50, 40), (50, 90, 200), (230, 200, 50), (50, 150, 80)]
    for i in range(6): y = 34 + i * 20; c.r(12, y, 30, y + 17, cc[i]); c.t(nm[i], 38, y, 184, y + 17, (238, 238, 230), 'nb'); c.t(od[i], 196, y, 246, y + 17, (120, 255, 150), 'no')
    return c.out(0)
@cell('noren_yu', 256, 128)
def _():
    c = C(256, 128, (32, 54, 106)); c.e(128, 62, 52, 52, (236, 232, 218)); c.t('ゆ', 90, 22, 166, 102, (32, 54, 106), 'yj')
    for x in (64, 128, 192): c.l([(x, 34), (x, 128)], (16, 26, 54), 2)
    return c.out(.2, 10)
@cell('noren_shop', 256, 80)
def _():
    c = C(256, 80, (112, 38, 34)); c.t('いらっしゃいませ', 20, 18, 236, 62, (240, 228, 200), 'mg')
    for x in (52, 103, 154, 205): c.l([(x, 26), (x, 80)], (66, 18, 16), 2)
    return c.out(.3, 11)
@cell('chochin_a', 192, 96)
def _():
    c = C(192, 96, (236, 214, 176)); c.t('祭', 20, 14, 88, 84, (180, 30, 22), 'yj'); c.t('祭', 116, 14, 184, 84, (180, 30, 22), 'yj')
    for i in range(12): c.l([(0, i * 8 + 4), (192, i * 8 + 4)], (200, 172, 130), .7)
    return c.out(.12, 12)
@cell('chochin_b', 192, 96)
def _():
    c = C(192, 96, (196, 40, 28)); c.t('八重咲', 8, 22, 92, 72, (30, 20, 18), 'yj'); c.t('八重咲', 102, 22, 186, 72, (30, 20, 18), 'yj')
    for i in range(12): c.l([(0, i * 8 + 4), (192, i * 8 + 4)], (150, 24, 18), .7)
    return c.out(.1, 13)
@cell('jihanki', 128, 236)
def _():
    c = C(128, 236, (216, 44, 34)); c.t('ヤエドリンク', 8, 4, 120, 26, (255, 252, 240), 'dela'); c.r(7, 30, 121, 148, (244, 246, 240)); P = [(200, 40, 30), (40, 120, 60), (240, 200, 60), (60, 90, 180), (120, 70, 40), (240, 240, 236), (230, 120, 40)]
    for r in range(3):
        y = 34 + r * 38
        for i in range(8): x = 11 + i * 13.4; k = P[(i * 3 + r * 2) % 7]; c.r(x, y, x + 9.5, y + 27, k, 2); c.r(x, y + 9, x + 9.5, y + 17, (250, 248, 236)); c.r(x + 2, y - 1, x + 7.5, y + 2, (190, 190, 190))
        c.r(9, y + 28, 119, y + 34, (190, 194, 192)); [c.r(12 + i * 13.4, y + 29, 20 + i * 13.4, y + 33, (30, 90, 190) if (i + r) % 5 else (200, 40, 30)) for i in range(8)]
    c.r(7, 156, 74, 186, (236, 236, 230)); c.t('つめた〜い', 10, 158, 72, 184, (30, 90, 190), 'mg'); c.r(80, 154, 121, 200, (180, 182, 184), 2); c.r(96, 160, 100, 172, (20, 20, 22)); c.r(86, 180, 116, 192, (30, 30, 34)); c.r(12, 204, 116, 230, (30, 30, 32), 3); c.r(16, 208, 112, 226, (66, 68, 72), 2); return c.out(.2, 14)
@cell('post_face', 96, 128)
def _():
    c = C(96, 128, (196, 34, 28)); c.r(14, 14, 82, 34, (28, 24, 24), 2); c.r(12, 10, 84, 16, (220, 70, 60)); c.t('ゆうびん', 14, 40, 82, 62, (246, 240, 230), 'no'); c.r(20, 70, 76, 116, (240, 236, 226)); c.t('午前十時ごろ', 24, 74, 72, 88, (40, 40, 40), 'nb'); c.t('午後は気分', 24, 94, 72, 108, (40, 40, 40), 'nb'); return c.out(.25, 15)
@cell('clock', 96, 96)
def _():
    c = C(96, 96, (60, 44, 34)); c.e(48, 48, 45, 45, (242, 238, 226), (60, 60, 60), 2)
    for i in range(12): a = i * math.pi / 6; c.l([(48 + 38 * math.sin(a), 48 - 38 * math.cos(a)), (48 + 43 * math.sin(a), 48 - 43 * math.cos(a))], (30, 30, 30), 2.4 if i % 3 == 0 else 1.2)
    c.l([(48, 48), (30, 30)], (20, 20, 20), 3.4); c.l([(48, 48), (62, 20)], (20, 20, 20), 2.2); c.e(48, 48, 3, 3, (20, 20, 20)); return c.out(.15, 16)
@cell('barber', 32, 128)
def _():
    c = C(32, 128, (240, 240, 238))
    for i in range(-1, 6): y = i * 26; c.p([(0, y + 20), (32, y), (32, y + 8), (0, y + 28)], (200, 40, 36)); c.p([(0, y + 33), (32, y + 13), (32, y + 21), (0, y + 41)], (40, 70, 160))
    return c.out(.1, 17)
for i, (a, b, bg, fg) in enumerate([('八重咲 50', 'あ 82-14', (240, 206, 40), (20, 20, 20)), ('八重咲 30', 'さ 11-08', (242, 243, 240), (20, 80, 50)), ('八重咲 88', 'わ 00-04', (242, 243, 240), (20, 80, 50)), ('八重咲村', 'う 3-21', (240, 240, 240), (30, 60, 150))]):
    def f(a=a, b=b, bg=bg, fg=fg, i=i):
        c = C(96, 48, bg); c.r(1.5, 1.5, 94.5, 46.5, None, 3, fg, 1); c.t(a, 22, 3, 74, 15, fg, 'nb'); c.t(b, 6, 15, 90, 45, fg, 'no'); return c.out(.06, 20 + i)
    CELLS.append((f'plate{i}', 96, 48, f))
# ---- 灯火・車部品
def lampbg(w, h): return C(w, h, (120, 124, 128))
@cell('lamp_round', 96, 96)
def _():
    c = C(96, 96, (70, 72, 74)); c.e(48, 48, 47, 47, (176, 180, 184)); c.e(48, 48, 42, 42, (224, 230, 236))
    for i in range(-5, 6): c.l([(48 + i * 7.4, 6), (48 + i * 7.4, 90)], (188, 196, 206), 1.4)
    c.e(48, 48, 24, 24, (244, 248, 252)); c.e(48, 48, 9, 9, (255, 250, 226)); c.e(34, 30, 9, 5, (255, 255, 255)); return c.out(0)
@cell('lamp_rect', 128, 80)
def _():
    c = C(128, 80, (60, 62, 64)); c.r(3, 3, 125, 77, (206, 212, 218), 8); c.r(94, 3, 125, 77, (232, 150, 50), 8); c.e(48, 40, 34, 34, (236, 240, 246)); c.e(48, 40, 22, 22, (180, 190, 202)); c.e(48, 40, 12, 12, (255, 252, 234))
    for i in range(6): c.l([(96, 10 + i * 12), (124, 10 + i * 12)], (200, 116, 30), 1.4)
    c.e(30, 18, 12, 5, (255, 255, 255)); return c.out(0)
@cell('lamp_led', 128, 56)
def _():
    c = C(128, 56, (22, 24, 28)); [c.r(8 + i * 24, 14, 26 + i * 24, 32, (232, 240, 252), 3) for i in range(4)]; c.l([(4, 44), (104, 44), (122, 10)], (250, 252, 255), 4); return c.out(0)
@cell('lamp_tail', 80, 96)
def _():
    c = C(80, 96, (50, 10, 10)); c.r(2, 2, 78, 58, (188, 20, 18), 5); c.r(2, 59, 78, 76, (226, 130, 30), 3); c.r(2, 77, 78, 94, (226, 226, 226), 3)
    for i in range(7): c.l([(4, 8 + i * 8), (76, 8 + i * 8)], (226, 60, 50), 1.6)
    c.e(40, 30, 13, 13, (236, 70, 56)); return c.out(0)
@cell('lamp_tail_h', 160, 40)
def _():
    c = C(160, 40, (36, 8, 10)); c.r(2, 2, 158, 38, (170, 16, 18), 6); [c.r(8 + i * 18, 9, 22 + i * 18, 21, (240, 56, 46), 2) for i in range(5)]; c.r(104, 6, 128, 34, (230, 136, 34), 3); c.r(131, 6, 154, 34, (228, 228, 228), 3); return c.out(0)
@cell('lamp_amber', 48, 48)
def _():
    c = C(48, 48, (90, 50, 10)); c.r(2, 2, 46, 46, (232, 140, 30), 6); [c.l([(4, 8 + i * 8), (44, 8 + i * 8)], (250, 180, 70), 1.4) for i in range(5)]; return c.out(0)
@cell('siren', 64, 64)
def _():
    c = C(64, 64, (150, 10, 14)); [c.r(i * 8, 0, i * 8 + 4, 64, (222, 30, 30)) for i in range(8)]; c.r(0, 26, 64, 40, (250, 90, 70)); return c.out(0)
@cell('grille', 160, 48)
def _():
    c = C(160, 48, (20, 21, 23)); [c.r(3, 4 + i * 9, 157, 8 + i * 9, (74, 77, 82)) for i in range(5)]; [c.r(18 + i * 31, 2, 20 + i * 31, 46, (46, 48, 52)) for i in range(5)]; c.r(0, 0, 160, 48, None, 3, (150, 154, 158), 2); return c.out(0)
@cell('mesh', 64, 64)
def _():
    c = C(64, 64, (16, 17, 18)); [c.l([(-64 + i * 8, 0), (i * 8, 64)], (70, 73, 77), 1.3) for i in range(17)]; [c.l([(i * 8, 0), (-64 + i * 8, 64)], (70, 73, 77), 1.3) for i in range(17)]; return c.out(0)
@cell('gauge', 128, 56)
def _():
    c = C(128, 56, (24, 25, 27)); 
    for x, n in ((34, 9), (92, 7)):
        c.e(x, 29, 25, 25, (12, 12, 14), (120, 122, 126), 1.5)
        for i in range(n): a = -2.2 + 4.4 * i / (n - 1); c.l([(x + 17 * math.sin(a), 29 - 17 * math.cos(a)), (x + 22 * math.sin(a), 29 - 22 * math.cos(a))], (236, 236, 230), 1.4)
        c.l([(x, 29), (x - 12, 40)], (240, 70, 40), 2)
    return c.out(0)
@cell('tread', 64, 64)
def _():
    c = C(64, 64, (46, 45, 43)); [c.r(0, i * 16, 64, i * 16 + 6, (92, 88, 82)) or c.r(0, i * 16 + 6, 64, i * 16 + 9, (26, 25, 24)) for i in range(4)]; return c.out(.3, 30, (120, 92, 62))
@cell('tyre_side', 96, 96)
def _():
    c = C(96, 96, (30, 30, 31)); c.e(48, 48, 47, 47, (44, 44, 45)); c.e(48, 48, 40, 40, (36, 36, 37)); return c.out(.2, 31)
@cell('hub', 96, 96)
def _():
    c = C(96, 96, (40, 41, 42)); c.e(48, 48, 47, 47, (172, 175, 178)); c.e(48, 48, 40, 40, (128, 131, 135)); 
    for i in range(8): a = i * math.pi / 4; c.e(48 + 29 * math.cos(a), 48 + 29 * math.sin(a), 7, 7, (26, 27, 28))
    c.e(48, 48, 15, 15, (188, 190, 193)); [c.e(48 + 10 * math.cos(i * math.pi / 2), 48 + 10 * math.sin(i * math.pi / 2), 2, 2, (80, 80, 84)) for i in range(4)]; return c.out(.25, 32)
@cell('alloy', 96, 96)
def _():
    c = C(96, 96, (18, 18, 20)); c.e(48, 48, 47, 47, (196, 199, 203)); c.e(48, 48, 41, 41, (24, 24, 26)); c.e(48, 48, 26, 26, (92, 94, 98))
    for i in range(5):
        a = i * 2 * math.pi / 5 - math.pi / 2; q = lambda r, d: (48 + r * math.cos(a + d), 48 + r * math.sin(a + d)); c.p([q(8, -.7), q(44, -.16), q(44, .16), q(8, .7)], (206, 209, 213)); c.l([q(12, 0), q(42, 0)], (150, 153, 158), 2)
    c.e(48, 48, 9, 9, (170, 173, 178)); return c.out(.05, 33)
# ---- 建具・室内
def shoji(w, h, nx, ny, koshi=0):
    c = C(w, h, (120, 86, 56)); b = 5; k = int(h * koshi)
    c.r(b, b, w - b, h - b - k, (240, 234, 216)); 
    if k: c.r(b, h - k, w - b, h - b, (150, 110, 72))
    for i in range(1, nx): x = b + (w - 2 * b) * i / nx; c.r(x - .9, b, x + .9, h - b - k, (150, 114, 78))
    for i in range(1, ny): y = b + (h - 2 * b - k) * i / ny; c.r(b, y - .9, w - b, y + .9, (150, 114, 78))
    return c
CELLS.append(('shoji', 128, 256, lambda: shoji(128, 256, 4, 8, .16).out(.14, 40, (170, 140, 90))))
CELLS.append(('shoji_low', 128, 128, lambda: shoji(128, 128, 4, 4).out(.14, 41, (170, 140, 90))))
@cell('fusuma', 256, 256)
def _():
    c = C(256, 256, (222, 210, 180)); 
    for i, (y, k) in enumerate([(150, (196, 186, 154)), (176, (170, 164, 134)), (204, (140, 138, 112))]):
        r = np.random.default_rng(42 + i); x = np.linspace(0, 256, 14); c.p([(0, 256)] + [(a, y + r.uniform(-18, 12)) for a in x] + [(256, 256)], k)
    for q in range(5): x = 24 + q * 9; c.l([(x, 236), (x + 9, 150 - q * 9)], (74, 84, 56), 2.2)
    for q in range(26): r = np.random.default_rng(80 + q); x = 28 + r.uniform(0, 50); y = 110 + r.uniform(0, 90); c.p([(x, y), (x + 14, y + 6), (x + 3, y + 3)], (84, 96, 62))
    c.e(196, 58, 17, 17, (206, 168, 96)); 
    for x in (0, 126): c.r(x, 0, x + 4, 256, (36, 26, 22)); c.r(x + 126 if x else 126, 0, x + 130 if x else 130, 256, (36, 26, 22))
    c.r(0, 0, 256, 4, (36, 26, 22)); c.r(0, 252, 256, 256, (36, 26, 22)); c.e(112, 138, 5, 5, (60, 50, 40)); c.e(144, 138, 5, 5, (60, 50, 40)); return c.out(.15, 43)
def curtain(k, k2, seed, lace=False):
    w = h = 128; x = np.arange(w) / w; f = .5 + .5 * np.sin(x * 2 * np.pi * 11 + 1.4 * np.sin(x * 2 * np.pi * 3)); f = np.broadcast_to(f, (h, w)); a = mix(col(*k2), col(*k), f); y = np.arange(h)[:, None] / h
    g = np.abs(x - .5)[None]; a = mix(col(34, 30, 28), a, smooth(.012, .02, np.broadcast_to(g, (h, w)) - .012 * y) if not lace else .9); a = mul(a, np.broadcast_to(.72 + .3 * y, (h, w))); return np.clip(a, 0, 1)
CELLS.append(('win_curtain', 128, 128, lambda: curtain((206, 186, 150), (140, 118, 88), 1)))
CELLS.append(('win_curtain2', 128, 128, lambda: curtain((150, 170, 150), (90, 112, 96), 2)))
CELLS.append(('win_lace', 128, 128, lambda: curtain((214, 214, 208), (160, 162, 160), 3, True)))
@cell('win_dark', 128, 128)
def _():
    c = C(128, 128, (30, 30, 30)); c.r(0, 90, 128, 128, (52, 42, 34)); c.r(10, 46, 48, 96, (66, 50, 38)); c.r(14, 50, 44, 70, (40, 34, 30)); c.r(84, 20, 116, 60, (76, 74, 68)); c.r(60, 84, 104, 100, (58, 44, 34)); return c.out(.2, 44)
@cell('win_shoji', 128, 128)
def _():
    c = shoji(128, 128, 6, 4); c.r(62, 0, 66, 128, (120, 86, 56)); return c.out(.12, 45)
@cell('shutter', 128, 128)
def _():
    c = C(128, 128, (150, 156, 156)); [c.r(0, i * 8, 128, i * 8 + 2, (96, 100, 102)) or c.r(0, i * 8 + 2, 128, i * 8 + 4, (186, 190, 190)) for i in range(16)]; return c.out(.75, 46, (124, 78, 48))
@cell('door_steel', 80, 160)
def _():
    c = C(80, 160, (162, 158, 146)); c.r(4, 4, 76, 156, (174, 170, 158), 0, (140, 136, 124), 1.5); c.r(14, 16, 66, 74, (120, 140, 146)); c.r(14, 16, 66, 74, None, 0, (210, 210, 206), 2); c.r(66, 84, 72, 98, (90, 90, 92)); [c.r(16, 118 + i * 6, 64, 121 + i * 6, (130, 126, 116)) for i in range(5)]; return c.out(.3, 47)
@cell('ac_front', 128, 96)
def _():
    c = C(128, 96, (222, 220, 210)); c.r(4, 5, 92, 91, (196, 194, 184), 6)
    for i in range(5): c.e(48, 48, 40 - i * 8, 40 - i * 8, None, (110, 110, 106), 1.4)
    c.e(48, 48, 40, 40, None, (70, 70, 68), 2); [c.l([(48, 48), (48 + 40 * math.cos(a), 48 + 40 * math.sin(a))], (80, 80, 78), 1.2) for a in np.arange(0, 6.28, .52)]; c.e(48, 48, 7, 7, (120, 120, 114)); [c.r(98, 14 + i * 7, 122, 17 + i * 7, (150, 148, 140)) for i in range(6)]; return c.out(.4, 48)
@cell('meter', 64, 96)
def _():
    c = C(64, 96, (176, 176, 168)); c.e(32, 36, 26, 26, (206, 214, 212), (90, 90, 88), 2); c.r(16, 26, 48, 36, (240, 240, 234)); c.t('08214', 17, 26, 47, 36, (20, 20, 20), 'nb'); c.e(32, 46, 9, 4, (150, 150, 150)); c.r(20, 70, 44, 90, (140, 140, 134)); return c.out(.3, 49)
# ---- 商品棚
def goods(seed, kind):
    w, h = 256, 72; c = C(w, h, (46, 42, 38)); r = np.random.default_rng(seed); x = 2
    nm = {'bag': ['村せん', '芋チップ', 'あられ', '黒豆菓子', 'しけせん'], 'can': ['鯖', '桃', '蜜柑', '味噌煮'], 'bottle': ['醤油', '酢', '麦茶', '清酒 八重', 'みりん'], 'box': ['洗剤', '線香', '湿布', '腰薬', '電池']}[kind]
    P = [(206, 50, 38), (236, 180, 40), (40, 110, 70), (60, 86, 160), (236, 228, 208), (150, 60, 90), (232, 120, 40), (90, 60, 44)]
    while x < w - 8:
        k = P[r.integers(8)]; k2 = P[r.integers(8)]; n = int(r.integers(2, 4)); t = nm[r.integers(len(nm))]
        bw = {'bag': 27, 'can': 15, 'bottle': 14, 'box': 23}[kind]; bh = {'bag': 50, 'can': 26, 'bottle': 58, 'box': 40}[kind] + r.uniform(-4, 5)
        for q in range(n):
            if x + bw > w - 2: x = w; break
            y0 = h - 4 - bh
            if kind == 'bag': c.r(x, y0, x + bw - 1, h - 4, k, 3); c.r(x + 1, y0 + 1, x + bw - 2, y0 + 5, tuple(int(v * .7) for v in k)); c.e(x + bw / 2, y0 + bh * .68, bw * .34, bh * .2, k2); c.t(t, x + 2, y0 + 8, x + bw - 3, y0 + 25, (252, 248, 236), 'dela', st=.6, sc=(40, 24, 20))
            elif kind == 'can':
                for st in (0, 1): yy = h - 4 - bh * (st + 1) - st; c.r(x, yy, x + bw - 1, yy + bh, k, 1.5); c.r(x, yy, x + bw - 1, yy + 2.5, (190, 192, 194)); c.r(x, yy + bh - 2.5, x + bw - 1, yy + bh, (170, 172, 174)); c.t(t[:2], x + 1, yy + 6, x + bw - 2, yy + 19, (252, 248, 236), 'no'); c.r(x, yy, x + 2, yy + bh, tuple(int(v * .6) for v in k))
            elif kind == 'bottle': c.r(x + 1, y0 + 14, x + bw - 1, h - 4, tuple(int(v * .55) for v in k), 3); c.r(x + 4, y0, x + bw - 4, y0 + 16, tuple(int(v * .5) for v in k)); c.r(x + 4, y0, x + bw - 4, y0 + 4, k2); c.r(x + 1, y0 + 26, x + bw - 1, h - 12, (240, 234, 216)); c.t(t[:2], x + 2, y0 + 27, x + bw - 2, h - 13, (60, 30, 20), 'mn', True); c.l([(x + 3, y0 + 16), (x + 3, h - 8)], (200, 200, 200), .8)
            else: c.r(x, y0, x + bw - 1, h - 4, k); c.r(x + 2, y0 + 5, x + bw - 3, y0 + 21, (250, 246, 234)); c.t(t, x + 3, y0 + 6, x + bw - 4, y0 + 20, k, 'no'); c.r(x + bw - 3, y0, x + bw - 1, h - 4, tuple(int(v * .6) for v in k))
            x += bw + .8
        x += r.uniform(0, 3)
    c.r(0, h - 4, w, h, (206, 200, 184)); [c.r(8 + i * 32, h - 4, 26 + i * 32, h, (252, 240, 120)) for i in range(8)]; return c.out(.05, seed)
for i, k in enumerate(['bag', 'can', 'bottle', 'box']): CELLS.append((f'goods{i}', 256, 72, lambda i=i, k=k: goods(60 + i, k)))
def veg(seed, base, k1, k2, rr, el=1.0, n=130):
    c = C(128, 128, base); r = np.random.default_rng(seed)
    for i in range(n):
        x, y = r.uniform(0, 128, 2); a = rr * r.uniform(.85, 1.15); t = r.random(); k = tuple(int(k1[j] * (1 - t) + k2[j] * t) for j in range(3)); d = tuple(int(v * .55) for v in k); hi = tuple(min(255, int(v * 1.25 + 26)) for v in k)
        if el > 1.5: an = r.uniform(-.3, .3); dx = math.cos(an) * a * el; dy = math.sin(an) * a * el; c.l([(x - dx, y - dy + 1.5), (x + dx, y + dy + 1.5)], d, a * 1.5); c.l([(x - dx, y - dy), (x + dx, y + dy)], k, a * 1.2); c.l([(x - dx * .8, y - dy - a * .3), (x + dx * .8, y + dy - a * .3)], hi, a * .25)
        else: c.e(x, y + 1.5, a, a, d); c.e(x, y, a * .94, a * .94, k); c.e(x - a * .3, y - a * .35, a * .28, a * .2, hi)
    return c.out(.05, seed)
CELLS += [('veg_tomato', 128, 128, lambda: veg(70, (90, 20, 14), (206, 40, 26), (226, 84, 36), 10)), ('veg_kyuri', 128, 128, lambda: veg(71, (24, 46, 20), (48, 104, 44), (82, 138, 60), 5.4, 4.5)), ('veg_nasu', 128, 128, lambda: veg(72, (20, 12, 26), (54, 30, 70), (78, 44, 92), 7, 2.2)), ('veg_imo', 128, 128, lambda: veg(73, (70, 50, 30), (176, 138, 86), (150, 112, 70), 9)), ('veg_negi', 128, 128, lambda: veg(74, (60, 90, 50), (226, 230, 206), (120, 168, 92), 4, 7))]
@cell('fridge', 128, 176)
def _():
    c = C(128, 176, (226, 234, 238)); r = np.random.default_rng(75)
    for s in range(4):
        y = 8 + s * 42; x = 5
        while x < 118: k = [(60, 130, 70), (236, 236, 230), (200, 60, 40), (236, 170, 50), (70, 60, 50), (90, 150, 200)][r.integers(6)]; c.r(x, y + 8, x + 9, y + 36, k, 2); c.r(x + 2.5, y + 3, x + 6.5, y + 9, (240, 240, 240)); c.r(x, y + 17, x + 9, y + 27, (250, 246, 230)); x += 10.4
        c.r(2, y + 36, 126, y + 39, (150, 158, 162)); c.r(2, y + 39, 126, y + 42, (110, 120, 126))
    return c.out(0)
@cell('tv', 160, 92)
def _():
    c = C(160, 92, (96, 150, 190)); c.p([(0, 60), (40, 34), (80, 54), (120, 28), (160, 52), (160, 92), (0, 92)], (70, 116, 80)); c.r(20, 40, 58, 92, (50, 54, 80), 8); c.e(39, 32, 12, 14, (226, 190, 160)); c.e(39, 24, 13, 9, (40, 34, 32)); c.r(0, 70, 160, 88, (20, 40, 110)); c.t('暴走シニアカー 目撃相次ぐ', 6, 72, 154, 87, (255, 240, 90), 'no'); c.r(110, 6, 154, 20, (200, 40, 34)); c.t('八重咲ニュース', 112, 7, 152, 19, (255, 255, 255), 'nb'); return c.out(0)
@cell('butsudan', 128, 160)
def _():
    c = C(128, 160, (32, 22, 18)); c.r(8, 6, 120, 150, (150, 110, 44)); c.r(14, 12, 114, 148, (196, 152, 66)); c.p([(14, 40), (64, 12), (114, 40), (114, 12), (14, 12)], (110, 74, 30)); c.r(46, 34, 82, 100, (60, 40, 26)); c.r(50, 38, 78, 96, (222, 200, 150)); c.e(64, 58, 9, 9, (196, 150, 60)); c.r(56, 66, 72, 92, (168, 126, 52)); [c.r(x, 60, x + 10, 104, (40, 28, 22)) or c.r(x + 2, 64, x + 8, 98, (206, 170, 90)) for x in (24, 94)]; c.r(14, 108, 114, 114, (92, 60, 32)); c.r(14, 128, 114, 134, (92, 60, 32)); [c.e(x, 122, 5, 6, k) for x, k in ((34, (230, 140, 40)), (46, (230, 140, 40)), (84, (240, 230, 220)), (96, (240, 230, 220)))]; return c.out(.1, 76)
@cell('kakejiku', 64, 192)
def _():
    c = C(64, 192, (96, 84, 60)); c.r(6, 26, 58, 164, (232, 222, 196)); c.p([(6, 120), (22, 84), (32, 104), (44, 66), (58, 110), (58, 164), (6, 164)], (150, 150, 140)); c.t('腰は大事', 38, 34, 56, 100, (24, 22, 20), 'yj', True); c.e(18, 48, 7, 7, (190, 60, 40)); return c.out(.15, 77)
@cell('painting', 192, 144)
def _():
    c = C(192, 144, (150, 116, 52)); c.r(4, 4, 188, 140, (206, 170, 84)); c.r(9, 9, 183, 135, (110, 80, 34)); c.r(14, 14, 178, 130, (214, 186, 140)); c.r(14, 14, 178, 60, (226, 150, 90)); c.e(130, 52, 16, 16, (250, 220, 140)); c.p([(14, 74), (60, 40), (100, 72), (178, 50), (178, 130), (14, 130)], (80, 70, 96)); c.p([(14, 100), (178, 84), (178, 130), (14, 130)], (52, 82, 88)); c.p([(66, 130), (74, 88), (86, 72), (98, 88), (106, 130)], (40, 34, 44)); c.e(86, 64, 10, 12, (222, 190, 160)); c.e(86, 56, 12, 8, (200, 200, 204)); r = np.random.default_rng(3); a = c.out(0); n = noise(144, 192, 60, 20, 78); return np.clip(mul(a, .82 + .36 * n), 0, 1)
@cell('calendar', 64, 96)
def _():
    c = C(64, 96, (244, 242, 234)); c.r(0, 0, 64, 40, (110, 156, 176)); c.p([(0, 40), (20, 14), (34, 30), (50, 8), (64, 40)], (70, 110, 84)); c.t('八月', 4, 42, 40, 56, (190, 40, 34), 'no'); [c.r(4 + i * 8.2, 60 + j * 7, 9 + i * 8.2, 63 + j * 7, (190, 50, 40) if i == 0 else (90, 90, 96)) for i in range(7) for j in range(5)]; return c.out(.1, 79)
def poster(name, bg, big, sub, fg, k): 
    def f(): c = C(96, 128, bg); c.t(big, 6, 8, 90, 48, fg, 'dela', st=1, sc=k); c.e(48, 78, 26, 24, k); c.t(sub[0], 20, 62, 76, 94, bg, 'yj'); c.t(sub[1], 5, 108, 91, 122, fg, 'nb'); return c.out(.3, 81)
    CELLS.append((name, 96, 128, f))
poster('poster_race', (30, 90, 64), '草競馬', ('馬', '毎週日曜 八重咲草競馬場'), (250, 236, 170), (150, 40, 30)); poster('poster_bon', (36, 40, 90), '盆踊り', ('祭', '今年こそ朝まで踊る'), (255, 220, 120), (200, 60, 40)); poster('poster_bohan', (246, 236, 90), '防犯', ('目', '怪しい婆を見たら駐在所へ'), (190, 30, 30), (40, 40, 60))
@cell('paper', 128, 96)
def _():
    c = C(128, 96, (226, 222, 208)); c.t('八重咲新報', 88, 6, 104, 70, (30, 30, 30), 'mn', True); c.r(8, 8, 52, 40, (120, 120, 116)); [c.l([(8 + i * 4.4, 46), (8 + i * 4.4, 90)], (110, 108, 104), 1.4) for i in range(18)]; [c.l([(58 + i * 4.4, 8), (58 + i * 4.4, 40)], (110, 108, 104), 1.4) for i in range(6)]; return c.out(.1, 82)
def fabric(name, w, f, seed=90): CELLS.append((name, w, w, lambda: np.clip(mul(f(), .86 + .24 * noise(w, w, w / 2, w / 2, seed, .5)), 0, 1)))
def kasuri(bg, k1, k2):
    def f():
        c = C(128, 128, bg)
        for i in range(4):
            for j in range(4): x = i * 32 + 16 * (j % 2) ; y = j * 32 + 14; [c.e((x + 7 * math.cos(a)) % 128, y + 7 * math.sin(a), 4.6, 4.6, k1) for a in np.arange(0, 6.2, 1.257)]; c.e(x, y, 3, 3, k2); c.l([(x + 14, y + 12), (x + 20, y + 18)], k2, 2)
        return np.asarray(c.im.resize((128, 128), Image.LANCZOS), float) / 255
    return f
fabric('fab_futon', 128, kasuri((150, 52, 48), (232, 200, 170), (240, 180, 60)), 91); fabric('fab_navy', 128, kasuri((40, 52, 88), (206, 210, 220), (150, 170, 210)), 92); fabric('fab_flower', 128, kasuri((206, 190, 206), (150, 96, 150), (226, 210, 120)), 93); fabric('fab_green', 128, kasuri((92, 112, 72), (220, 216, 180), (190, 160, 70)), 94)
def stripe(ks, n):
    def f(): c = C(64, 64, ks[0]); [c.r(0, i * 64 / n, 64, (i + .5) * 64 / n, ks[1 + i % (len(ks) - 1)]) for i in range(n)]; return np.asarray(c.im.resize((64, 64), Image.LANCZOS), float) / 255
    return f
fabric('fab_stripe', 64, stripe([(240, 240, 238), (120, 160, 190)], 6), 95); fabric('fab_towel', 64, stripe([(246, 244, 236), (232, 180, 180), (246, 244, 236), (180, 206, 220)], 8), 96); fabric('fab_white', 64, stripe([(240, 239, 234), (236, 235, 230)], 4), 97)
@cell('rug', 192, 128)
def _():
    c = C(192, 128, (112, 34, 32)); c.r(6, 6, 186, 122, None, 0, (214, 178, 100), 3); c.r(14, 14, 178, 114, (52, 44, 74)); c.r(18, 18, 174, 110, (128, 40, 36)); c.e(96, 64, 46, 34, (206, 170, 100)); c.e(96, 64, 36, 26, (60, 50, 86)); c.e(96, 64, 18, 14, (206, 90, 60)); [c.e(x, y, 11, 9, (206, 170, 100)) for x in (36, 156) for y in (34, 94)]; return np.clip(mul(c.out(.08, 98), .8 + .35 * noise(128, 192, 96, 64, 99, .4)), 0, 1)
# ---- 小物ラベル
@cell('kairanban', 96, 128)
def _():
    c = C(96, 128, (54, 98, 74)); c.r(10, 14, 86, 118, (240, 236, 220)); c.t('回覧', 18, 20, 78, 58, (180, 34, 28), 'no'); [c.l([(16, 66 + i * 9), (80, 66 + i * 9)], (110, 110, 108), 1.1) for i in range(5)]; [c.e(24 + i * 14, 110, 4, 4, None, (190, 40, 34), 1) for i in range(4)]; c.r(34, 4, 62, 16, (170, 172, 176), 2); return c.out(.2, 100)
@cell('melon', 128, 80)
def _():
    c = C(128, 80, (196, 160, 112)); c.e(30, 42, 22, 22, (116, 158, 84)); [c.e(30, 42, 22, r, None, (206, 216, 170), 1) or c.e(30, 42, r, 22, None, (206, 216, 170), 1) for r in (6, 13)]; c.t('八重メロン', 54, 12, 124, 42, (40, 104, 52), 'dela'); c.t('取扱注意', 62, 50, 118, 68, (180, 40, 30), 'nb'); return c.out(.25, 101)
@cell('crate_lab', 128, 64)
def _(): c = C(128, 64, (178, 140, 92)); c.t('八重咲農協', 10, 6, 118, 34, (40, 70, 50), 'no'); c.t('大根 十五本', 24, 38, 104, 58, (60, 44, 34), 'nb'); return c.out(.45, 102)
@cell('hazard', 128, 32)
def _(): c = C(128, 32, (240, 196, 30)); [c.p([(i * 32, 32), (i * 32 + 16, 32), (i * 32 + 32, 0), (i * 32 + 16, 0)], (26, 26, 28)) for i in range(-1, 4)]; return c.out(.4, 103)
@cell('hazard_red', 128, 32)
def _(): c = C(128, 32, (242, 242, 238)); [c.r(i * 42.7, 0, i * 42.7 + 21, 32, (200, 34, 30)) for i in range(3)]; return c.out(.3, 104)
@cell('gold', 64, 32)
def _(): c = C(64, 32, (232, 186, 70)); c.r(4, 3, 60, 29, None, 2, (196, 146, 40), 1); c.t('純金 八重', 8, 7, 56, 25, (160, 110, 26), 'mn'); return c.out(0)
@cell('soup', 64, 64)
def _():
    c = C(64, 64, (176, 122, 66)); [c.r(x, y, x + 10, y + 10, (246, 238, 214), 1) for x, y in ((12, 16), (34, 30), (20, 40))]; [c.e(x, y, 3, 3, (90, 150, 60), (60, 110, 40), 1) for x, y in ((44, 16), (30, 14), (48, 46), (12, 34))]; c.p([(36, 46), (52, 34), (54, 40), (40, 52)], (30, 52, 36)); return c.out(.15, 105, (120, 70, 30))
@cell('rocket_lab', 64, 96)
def _(): c = C(64, 96, (206, 40, 30)); c.r(0, 0, 64, 14, (240, 200, 60)); c.r(0, 84, 64, 96, (240, 200, 60)); c.t('昇天丸', 16, 18, 48, 80, (255, 240, 120), 'yj', True); return c.out(.05, 106)
@cell('henohe', 96, 96)
def _():
    c = C(96, 96, (226, 212, 180)); k = (32, 28, 26); c.t('へ', 10, 12, 42, 36, k, 'yj'); c.t('へ', 54, 12, 86, 36, k, 'yj'); c.t('の', 14, 32, 40, 54, k, 'yj'); c.t('の', 56, 32, 82, 54, k, 'yj'); c.t('も', 38, 42, 58, 66, k, 'yj'); c.t('へ', 32, 66, 64, 86, k, 'yj'); return c.out(.25, 107)
@cell('safe_face', 96, 96)
def _(): c = C(96, 96, (74, 84, 80)); c.r(6, 6, 90, 90, (88, 100, 94), 3, (50, 56, 54), 2); c.e(40, 46, 16, 16, (190, 192, 190), (40, 40, 40), 2); [c.l([(40 + 11 * math.cos(a), 46 + 11 * math.sin(a)), (40 + 15 * math.cos(a), 46 + 15 * math.sin(a))], (30, 30, 30), 1) for a in np.arange(0, 6.2, .52)]; c.r(64, 36, 80, 56, (180, 180, 176), 2); return c.out(.25, 108)
@cell('drawer', 128, 64)
def _():
    c = C(128, 64, (104, 66, 40)); c.r(3, 3, 125, 61, (128, 84, 52), 0, (70, 44, 28), 1.5); [c.l([(4, 8 + i * 6), (124, 9 + i * 6)], (112, 72, 44), .8) for i in range(9)]; [c.r(x, 24, x + 18, 40, (40, 38, 36), 2) or c.r(x + 3, 32, x + 15, 36, (120, 116, 110)) for x in (26, 84)]; [c.r(x, y, x + 9, y + 9, (44, 42, 40)) for x in (3, 116) for y in (3, 52)]; return c.out(.12, 109)
@cell('taiko', 96, 96)
def _(): c = C(96, 96, (120, 40, 30)); c.e(48, 48, 47, 47, (222, 206, 176)); c.e(48, 48, 32, 32, (214, 196, 162)); [c.e(48 + 43 * math.cos(a), 48 + 43 * math.sin(a), 2, 2, (40, 36, 34)) for a in np.arange(0, 6.28, .2618)]; c.t('八', 24, 22, 72, 74, (60, 40, 34), 'yj'); return c.out(.2, 110)
@cell('banner_red', 64, 192)
def _(): c = C(64, 192, (200, 38, 30)); c.t('大売出し', 10, 14, 54, 178, (252, 244, 220), 'dela', True); return c.out(.12, 111)
@cell('banner_veg', 64, 192)
def _(): c = C(64, 192, (52, 134, 66)); c.t('朝どれ野菜', 10, 10, 54, 182, (252, 244, 180), 'dela', True); return c.out(.12, 112)
@cell('blackboard', 192, 96)
def _(): c = C(192, 96, (34, 66, 52)); c.t('腰を大切に', 20, 12, 172, 50, (232, 232, 220), 'mg'); c.t('日直 鬼塚', 120, 66, 182, 86, (226, 200, 120), 'mg'); return c.out(.35, 113, (120, 140, 130))
@cell('crossing_x', 64, 64)
def _(): c = C(64, 64, (240, 200, 40)); [c.r(i * 16, 0, i * 16 + 8, 64, (24, 24, 26)) for i in range(4)]; return c.out(.25, 114)
@cell('black', 32, 32)
def _(): return np.ones((32, 32, 3)) * .05
@cell('white', 32, 32)
def _(): return np.ones((32, 32, 3)) * .93
@cell('melon_net', 96, 96)
def _(): c = C(96, 96, (112, 150, 86)); r = np.random.default_rng(5); [c.l([(x, y), (x + r.uniform(-22, 22), y + r.uniform(-22, 22)), (x + r.uniform(-34, 34), y + r.uniform(-34, 34))], (204, 212, 172), 1.4) for x, y in r.uniform(0, 96, (70, 2))]; return c.out(0)

SIZE = 2048; SIZEH = 1184
def pack():
    it = sorted(CELLS, key=lambda c: (-c[2], -c[1])); x = y = rowh = 0; L = {}; g = 4
    for n, w, h, f in it:
        if x + w + g > SIZE: x = 0; y += rowh; rowh = 0
        L[n] = (x + g // 2, y + g // 2, w, h); x += w + g; rowh = max(rowh, h + g)
    return L, y + rowh
def build():
    L, used = pack(); print('detail used', used, len(CELLS)); assert used <= SIZEH
    A = np.zeros((SIZEH, SIZE, 3)); A[:] = .4
    for n, w, h, f in CELLS:
        a = f(); x, y, _, _ = L[n]; assert a.shape[:2] == (h, w), (n, a.shape)
        A[y - 2:y + h + 2, x - 2:x + w + 2] = np.pad(a, ((2, 2), (2, 2), (0, 0)), 'edge')
    Image.fromarray((np.clip(A, 0, 1) * 255 + .5).astype(np.uint8)).save(os.path.join(OUT, 'detail_base.png'))
if __name__ == '__main__': build()
