# 地表テクスチャ16層を 4x4 のアトラス2枚（色 / 法線RG+高さB）にまとめる。1層1024px。
# 入力: CC0 (Poly Haven, ambientCG)。出典は docs/CREDITS_CC0.md の「地形・水」
# python -I build_ground.py <cc0 dir> <out dir>
import sys, glob, numpy as np
from PIL import Image
from scipy import ndimage as nd
SRC, OUT = sys.argv[1], sys.argv[2]; S = 1024
def img(p, mode): return Image.open(p).convert(mode).resize((S, S), Image.LANCZOS)
def load(k):
    if k[0].isupper():
        g = lambda t: next(iter(glob.glob(f'{SRC}/acg/{k}/*_{t}.jpg')), None)
        c, n, h, ao = g('Color'), g('NormalGL'), g('Displacement'), g('AmbientOcclusion')
    else:
        g = lambda t: next(iter(glob.glob(f'{SRC}/ph/{k}/{k}_{t}_1k.*')), None)
        c, n, h, ao = g('diff'), g('nor_gl'), g('disp'), g('arm')
    c = np.asarray(img(c, 'RGB'), np.float32) / 255; n = np.asarray(img(n, 'RGB'), np.float32) / 255 * 2 - 1
    h = Image.open(h) if h else None
    h = c.mean(-1) if h is None else np.asarray(h.convert('F').resize((S, S), Image.LANCZOS), np.float32)
    a = np.asarray(img(ao, 'RGB'), np.float32)[..., 0] / 255 if ao else np.ones((S, S), np.float32); return c, n, h, a
def blur(a, s): return nd.gaussian_filter(a, (s, s) + (0,) * (a.ndim - 2), mode='wrap')
def n01(h): lo, hi = np.percentile(h, 1), np.percentile(h, 99); return np.clip((h - lo) / (hi - lo + 1e-6), 0, 1)
def lin(a): return np.where(a < .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
def srgb(a): return np.where(a < .0031308, a * 12.92, 1.055 * np.clip(a, 1e-6, 1) ** (1 / 2.4) - .055)
# 名前, 目標平均色(sRGB), 彩度, 明暗差, 低周波除去, 法線倍率, 高さ低周波除去
L = [
 ('Grass004', (.372, .412, .215), .62, 1.05, .9, 1.0), ('Ground003', (.418, .408, .285), .72, 1.0, .8, 1.0),
 ('brown_mud', (.455, .395, .315), .9, 1.0, .8, 1.0), ('low_tide_rocks', (.520, .500, .460), .75, 1.0, .8, 1.0),
 ('rock_face_03', (.455, .445, .415), .45, 1.15, .75, 1.1), ('forest_leaves_03', (.330, .265, .185), 1.0, 1.0, .6, 1.0),
 ('asphalt_04', (.365, .365, .365), .6, 1.15, .85, 1.1), ('farm_soil', (.335, .265, .200), .75, 1.0, .85, 1.2),
 ('dirty_concrete', (.590, .582, .552), .6, .7, .92, .9), ('coast_sand_01', (.625, .565, .460), .9, .9, .85, 1.0),
 ('damp_beach_sand', (.430, .372, .290), .9, 1.0, .8, 1.0), ('ganges_river_pebbles', (.500, .485, .455), .8, 1.0, .6, 1.0),
 ('cliff_side', (.400, .372, .325), .38, 1.05, .6, 1.1), ('brown_mud_03', (.270, .235, .190), .8, .9, .75, 1.0),
 ('Ground037', (.352, .355, .205), .62, .95, .75, 1.0), ('japanese_stone_wall', (.450, .452, .430), .8, 1.0, .5, 1.0)]
A, B = Image.new('RGB', (S * 4, S * 4)), Image.new('RGB', (S * 4, S * 4))
for i, (k, mean, sat, con, fl, ns) in enumerate(L):
    c, n, h, ao = load(k); c = lin(c) * (.45 + .55 * ao[..., None]); m = blur(c, 110); c = c / (m + 1e-3) ** fl * c.mean((0, 1)) ** fl  # 大きなムラを割り戻す
    g = c @ np.array([.3, .59, .11], np.float32); g = g[..., None]; c = g + (c - g) * sat; mu = c.mean((0, 1)); c = np.clip(c / mu, 0, 6) ** con; c = c / c.mean((0, 1)) * lin(np.array(mean, np.float32)); c = srgb(c)
    h = h - blur(h, 140) * .8; h = n01(h); n = n * np.array([ns, -ns, 1]); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    q = np.stack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, h], -1); P = (i % 4 * S, i // 4 * S); f = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1')); A.paste(f(c), P); B.paste(f(q), P)
A.save(f'{OUT}/ground_col.webp', quality=56, method=6); B.save(f'{OUT}/ground_nrm.webp', quality=40, method=6)
