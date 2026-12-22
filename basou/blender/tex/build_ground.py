# 地表テクスチャ8層を 2048x1024 のアトラス2枚（色 / 法線RG+高さB）にまとめる。
# 入力: CC0 (ambientCG Ground037/Rock023, cc0textures grass/leaves/Rocks07/sand)。出典は docs/LICENSES_W.md
import sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
SRC, OUT = sys.argv[1], sys.argv[2]
S = 512
def rgb(f, s=S): return np.asarray(Image.open(f'{SRC}/{f}').convert('RGB').resize((s, s), Image.LANCZOS)).astype(np.float32) / 255
def lum(a): return a @ np.array([.3, .59, .11], np.float32)
def blur(a, s): return nd.gaussian_filter(a, (s, s) + (0,) * (a.ndim - 2), mode='wrap')
def norm(h, k):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.stack([-dx, -dy, np.ones_like(h)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)
def n01(h): lo, hi = np.percentile(h, 1), np.percentile(h, 99); return np.clip((h - lo) / (hi - lo + 1e-6), 0, 1)
def flat(a, s=70, k=.85): m = blur(a, s); return np.clip(a - (m - m.mean((0, 1))) * k, 0, 1)      # 低周波のムラを除き繰り返しを目立たせない
def tone(a, mean, sat=1., con=1.):
    m = a.mean((0, 1)); a = (a - m) * con; g = a.mean(-1, keepdims=True); a = g + (a - g) * sat; return np.clip(a + np.array(mean, np.float32), 0, 1)
rng = np.random.default_rng(7)
def tnoise(f):  # 周期ノイズ
    n = rng.standard_normal((S, S)).astype(np.float32); return n01(nd.gaussian_filter(n, f, mode='wrap'))
def stones(n, seed, jitter=1):
    r = np.random.default_rng(seed); p = r.random((n, 2)) * S; from scipy.spatial import cKDTree
    q = np.concatenate([p + [i * S, j * S] for i in (-1, 0, 1) for j in (-1, 0, 1)]); t = cKDTree(q); yy, xx = np.mgrid[0:S, 0:S]
    d, i = t.query(np.stack([yy, xx], -1).reshape(-1, 2), k=2); d = d.reshape(S, S, 2); i = i[:, 0].reshape(S, S) % n; return d[..., 0], d[..., 1] - d[..., 0], r.random(n)[i], i
L, H = [], []
nh = lambda f: Image.open(f'{SRC}/{f}').resize((S, S), Image.LANCZOS)
ht = lambda f: n01(np.asarray(nh(f).convert('L')).astype(np.float32))
# 0 草地
g = flat(rgb('ground037_alb_ht.png')); L.append(tone(g, (.335, .375, .185), .72, .95)); H.append((n01(blur(lum(g), .6)), 3.0))
# 1 雑草まじりの土
g = flat(rgb('grass_albedo.png')); L.append(tone(g, (.345, .345, .205), .72, .95)); H.append((n01(.5 * ht('grass_depth.png') + .5 * n01(lum(g))), 3.2))
# 2 土
g = flat(rgb('sand_albedo.png')); g2 = tone(g, (.44, .37, .28), .8, 1.25); L.append(g2); H.append((n01(ht('sand_depth.png') * .6 + n01(lum(g)) * .4), 1.8))
# 3 砂利（ボロノイの小石に実写の石色を割り当てる）
d, e, v, i = stones(2600, 3); dome = np.clip(e / 4.2, 0, 1) ** .6; src = flat(rgb('Rocks07_col.png')); g = tone(src, (.47, .455, .43), .5, .9)
v = v[..., None]; g = g * (.62 + .62 * v) * (.38 + .62 * dome[..., None]); g += (v - .5) * np.array([.05, .01, -.05]); L.append(np.clip(g, 0, 1)); H.append((dome * (.55 + .45 * v[..., 0]), 5.))
# 4 岩
g = flat(rgb('rock023_alb_ht.png')); L.append(tone(g, (.40, .385, .345), 1.05, 1.1)); H.append((n01(blur(lum(g), .7)), 3.4))
# 5 林床の落ち葉
g = flat(rgb('leaves_albedo.png')); L.append(tone(g, (.235, .175, .115), 1.25, .75)); H.append((n01(.6 * ht('leaves_depth.png') + .4 * n01(lum(g))), 3.4))
# 6 舗装（骨材・汚れ）
d, e, v, i = stones(9000, 5); ag = np.clip(e / 2.2, 0, 1); fine = rng.random((S, S)).astype(np.float32); m = tnoise(26); col = .315 + (v - .5) * .13 * (v > .35) + (fine - .5) * .05 + (m - .5) * .045 - (1 - ag) * .06
g = np.stack([col * 1.01, col, col * .975], -1); L.append(np.clip(g, 0, 1)); H.append((ag * .7 + v * .3, 1.5))
# 7 畑の土（団粒）
d, e, v, i = stones(420, 9); d2, e2, v2, _ = stones(2600, 10); f = n01(blur(rng.random((S, S)).astype(np.float32), 1.1)); lf = n01(lum(flat(rgb('Rocks07_col.png')))); h = n01(blur((np.clip(e / 16, 0, 1) ** .7) * (.3 + .7 * v), 2.2) * .8 + blur(np.clip(e2 / 7, 0, 1) * v2, 1.2) * .45 + f * .35 + tnoise(14) * .5 + lf * .35)
g = np.array([.335, .262, .195]) * (.52 + .78 * h[..., None]) * (.88 + .24 * f[..., None]) + (tnoise(9)[..., None] - .5) * np.array([.03, .026, .02]); L.append(np.clip(g, 0, 1)); H.append((h, 3.6))
A, B = Image.new('RGB', (S * 4, S * 2)), Image.new('RGB', (S * 4, S * 2))
for k, (a, (h, s)) in enumerate(zip(L, H)):
    n = norm(h.astype(np.float32), s); q = np.stack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, h], -1)
    P = (k % 4 * S, k // 4 * S); A.paste(Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1')), P); B.paste(Image.fromarray((np.clip(q, 0, 1) * 255).astype('u1')), P)
A.save(f'{OUT}/ground_col.webp', quality=66, method=6); B.save(f'{OUT}/ground_nrm.webp', quality=18, method=6)
A.save(f'{SRC}/../ground_col.png')
