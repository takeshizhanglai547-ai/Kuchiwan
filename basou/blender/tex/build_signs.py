"""店の看板の一覧画像 assets/tex/signs.webp（2048x1024）。屋号はすべて架空。使い方: python build_signs.py
左 1752px = 3列x12段の横看板(584x84)、右 296px = 4列x4段の袖看板(74x252)。src/world/signs.js と対。"""
import os, sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); sys.path.insert(0, R + '/blender/world')
from detail import font
rng = np.random.default_rng(31); S = 2; OUT = Image.new('RGB', (2048, 1024), (90, 84, 76))
# 地色, 文字色, 書体
ST = [((226, 220, 200), (34, 44, 92), 'mg'), ((36, 84, 66), (240, 232, 205), 'nb'), ((150, 46, 38), (246, 236, 212), 'dela'), ((104, 74, 48), (238, 222, 184), 'yj'), ((232, 228, 214), (150, 34, 30), 'no'), ((40, 62, 108), (240, 238, 226), 'nb'), ((216, 178, 74), (60, 30, 20), 'dela'), ((92, 66, 44), (236, 222, 184), 'mn'), ((214, 224, 226), (26, 78, 96), 'mg'), ((66, 60, 54), (226, 210, 170), 'yj')]
H = [('大矢酒店', '地酒 味噌 醤油'), ('食堂 やまびこ', '定食 丼 うどん'), ('海野鮮魚店', '朝どれ 仕出し'), ('畳 北沢', '表替え 裏返し'), ('ふじの洋品店', '作業着 学生服'), ('坂上電器', '修理うけたまわります'), ('ひばり屋菓子店', '最中 饅頭'), ('中沢金物店', '刃物 農具 荒物'), ('八百源', '青果 乾物'), ('仕立て おぎの', 'なおし 裾上げ'), ('写真の日の出館', '記念写真 現像'), ('豆腐 わたなべ屋', '油揚げ 厚揚げ'),
     ('自転車 タムラヤ', '空気入れ どうぞ'), ('喫茶 みなと', 'コーヒー 軽食'), ('理容 みどりや', '調髪 顔そり'), ('鈴村時計眼鏡店', '電池交換'), ('文具 ことり堂', '帳面 筆 はんこ'), ('そば処 山路', '手打ち'), ('釣具 いそかぜ', 'えさ 仕掛け 氷'), ('種苗 みのり園', '野菜苗 花苗 肥料'), ('はり灸 おだやか堂', '腰 ひざ 肩'), ('茶舗 つゆくさ', '煎茶 ほうじ茶'), ('毛糸と布 まつば', '手芸用品'), ('美容室 カトレア', 'パーマ 着付け'),
     ('肉のさかい', 'コロッケ 揚げたて'), ('下駄 はきもの 角屋', '長靴 地下足袋'), ('クリーニング しらさぎ', '布団 毛布'), ('米 もちづき商店', '精米 灯油'), ('居酒屋 舟歌', '磯料理 地酒'), ('薬の 千寿堂', 'しっぷ 目薬'), ('表具 もり川', 'ふすま 障子'), ('古道具 からすや', '買います 売ります'), ('木工 とんてん', '建具 まな板'), ('おやき まるや', '野沢菜 あんこ'), ('農機 いなほ商会', '販売 修理'), ('湯のしの 白鷺', '染み抜き')]
V = ['酒', '食堂', '鮮魚', '畳', '洋品', '電器', '菓子', '金物', '青果', '喫茶', '文具', '薬', '米', '釣具', '修理', '営業中']
def wear(im, k, bg):
    a = np.asarray(im).astype(np.float32); h, w = a.shape[:2]
    lo = lambda q: np.asarray(Image.fromarray((rng.random((max(2, h // q), max(2, w // q))) * 255).astype(np.uint8)).resize((w, h), 3)).astype(np.float32) / 255
    n = lo(40) * .5 + lo(12) * .3 + lo(4) * .2; y = np.linspace(0, 1, h)[:, None]; st = np.asarray(Image.fromarray((rng.random((3, w // 5)) * 255).astype(np.uint8)).resize((w, h), 3)).astype(np.float32) / 255
    a *= (.86 + .24 * n)[..., None]; fade = np.clip((n - .56) * 5, 0, 1) * k; a = a * (1 - fade[..., None] * .55) + np.array(bg, np.float32) * .92 * fade[..., None] * .55
    drip = np.clip(st - .62, 0, 1) * 1.7 * y * k; a = a * (1 - drip[..., None]) + np.array((96, 66, 42), np.float32) * drip[..., None]
    e = np.minimum.reduce([np.arange(h)[:, None].repeat(w, 1), np.arange(h)[::-1, None].repeat(w, 1), np.arange(w)[None].repeat(h, 0), np.arange(w)[::-1][None].repeat(h, 0)]).astype(np.float32); r = np.clip(1 - (e + lo(6) * 10) / 12, 0, 1) * .75; a = a * (1 - r[..., None]) + np.array((88, 60, 42), np.float32) * r[..., None]
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
def fit(d, t, f, w, h):
    s = h
    while s > 8 and d.textlength(t, font=font(f, s)) > w: s -= 2
    return font(f, s)
for i, (t, sub) in enumerate(H):
    w, h = 584 * S, 84 * S; bg, fg, f = ST[(i * 7 + i // 10) % 10]; im = Image.new('RGB', (w, h), bg); d = ImageDraw.Draw(im)
    if i % 3 == 0: d.rectangle([12, 12, w - 13, h - 13], outline=fg, width=4)
    if f in ('yj', 'mn'): [d.line([(0, y), (w, y + int(rng.integers(-5, 6)))], fill=tuple(int(c * .88) for c in bg), width=int(rng.integers(1, 4))) for y in range(6, h, 11)]
    sw = int(w * (.27 if i % 4 != 1 else .0)); F = fit(d, t, f, w - sw - 90, int(h * .70)); left = i % 2 == 0; x0 = 36 if left else sw + 46; d.text((x0 + (w - sw - 90) / 2, h * .5), t, font=F, fill=fg, anchor='mm')
    if sw:
        G = fit(d, sub, 'nb', sw - 24, 40); cx = w - sw / 2 - 26 if left else sw / 2 + 26; d.rectangle([cx - sw / 2, h * .24, cx + sw / 2, h * .76], fill=fg); d.text((cx, h * .5), sub, font=G, fill=bg, anchor='mm')
    im = wear(im, rng.uniform(.4, .95), bg).resize((584, 84), 1); OUT.paste(im, ((i % 3) * 584, (i // 3) * 84))
for i, t in enumerate(V):
    w, h = 74 * S, 252 * S; bg, fg, f = ST[(i * 3 + 1) % 10]; im = Image.new('RGB', (w, h), bg); d = ImageDraw.Draw(im); n = len(t); s = min(w * .72, h * .84 / n); [d.text((w / 2, h / 2 + (k - (n - 1) / 2) * s * 1.12), c, font=font(f, int(s)), fill=fg, anchor='mm') for k, c in enumerate(t)]; d.rectangle([8, 8, w - 9, h - 9], outline=fg, width=3)
    OUT.paste(wear(im, rng.uniform(.4, .9), bg).resize((74, 252), 1), (1752 + (i % 4) * 74, (i // 4) * 252))
OUT.save(R + '/assets/tex/signs.webp', quality=84, method=6); OUT.resize((1024, 512), 1).save(R + '/assets/lo/signs.webp', quality=82, method=6); OUT.save(sys.argv[1]) if len(sys.argv) > 1 else None
print(os.path.getsize(R + '/assets/tex/signs.webp'))
