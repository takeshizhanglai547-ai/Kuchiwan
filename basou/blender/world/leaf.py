"""葉アトラス leaf.png(2048², 4×4) と樹皮 bark.png(1024×512, 縦列)"""
from common import *
from PIL import Image, ImageDraw, ImageFilter
import math
SZ = 1024; R = np.random.default_rng(7)       # セル作画解像度(最終512)
CELLS = ['broad_a', 'broad_b', 'sakura', 'kaki', 'sugi', 'matsu', 'take', 'hedge', 'grass', 'rice', 'susuki', 'cosmos', 'higan', 'cabbage', 'daikon', 'wall']
RECT = {n: ((i % 4) / 4, (i // 4) / 4, .25, .25) for i, n in enumerate(CELLS)}      # x,y(上から),w,h
BARK = {'sugi': (0, .25), 'broad': (.25, .25), 'sakura': (.5, .125), 'take': (.625, .125), 'rock': (.75, .25)}
def jit(c, k): z = 1 + R.normal(0, k); w = R.normal(0, k * .32); return tuple(int(max(0, min(255, v * z * (1 + h)))) for v, h in zip(c, (w, 0, -w)))
class Cv:
    def __init__(s): s.im = Image.new('RGBA', (SZ, SZ), (0, 0, 0, 0)); s.d = ImageDraw.Draw(s.im)
    def leaf(s, x, y, a, l, w, c, fold=.25, tip=1.6, vein=True):
        """葉1枚: 基部(x,y)から角度a。左右で明暗を変えて折れを表現"""
        dx, dy = math.cos(a), math.sin(a); nx, ny = -dy, dx; n = 9; L = []; Q = []; M = []; bend = R.normal(0, .12)
        for i in range(n + 1): t = i / n; ww = w * math.sin(math.pi * t ** .8) ** .9 * (1 - t * .25); o = bend * l * t * t; cx, cy = x + dx * l * t + nx * o, y + dy * l * t + ny * o; M.append((cx, cy)); L.append((cx + nx * ww, cy + ny * ww)); Q.append((cx - nx * ww, cy - ny * ww))
        sh = 1 + fold * (-ny); s2 = 1 + fold * ny; f = lambda k: tuple(int(min(255, v * k)) for v in c) + (255,)
        s.d.polygon(L + M[::-1], fill=f(sh)); s.d.polygon(Q + M[::-1], fill=f(s2))
        if vein: s.d.line(M, fill=f(1.28), width=max(1, int(w * .09)))
    def stem(s, P, w0, w1, c):
        for i in range(len(P) - 1): t = i / (len(P) - 1); w = w0 + (w1 - w0) * t; s.d.line([P[i], P[i + 1]], fill=(*c, 255), width=max(1, int(w))); s.d.ellipse([P[i + 1][0] - w / 2, P[i + 1][1] - w / 2, P[i + 1][0] + w / 2, P[i + 1][1] + w / 2], fill=(*c, 255))
def curve(x, y, a, l, b, n=8):
    P = [(x, y)]
    for i in range(n): a += b / n; x += math.cos(a) * l / n; y += math.sin(a) * l / n; P.append((x, y))
    return P, a
def cluster(cv, cols, ll, lw, n, twig=(92, 74, 52), rad=.46, droop=0, dark=.55):
    """枝先の葉塊(中央から放射)。奥の暗い葉→手前の明るい葉"""
    c = SZ / 2
    for k in range(9): P, _ = curve(c, c, k * .7 + R.normal(0, .2), SZ * rad * .8, R.normal(0, .5)); cv.stem(P, 12, 3, twig)
    pts = []
    for i in range(n): q = R.uniform(0, 6.283); r = SZ * rad * (R.uniform(0, 1) ** .55) * (.82 + .18 * math.sin(q * 5 + 1)); pts.append((r, q))
    R.shuffle(pts)
    for i, (r, q) in enumerate(pts):
        t = i / n; x, y = c + math.cos(q) * r * .86, c + math.sin(q) * r * .86; a = q + R.normal(0, .8); a += droop * math.sin(math.pi / 2 - a) * .5; k = dark + (1.12 - dark) * t ** .8; k *= 1 - .12 * (y - c) / c; col_ = jit(cols[R.integers(len(cols))], .08); cv.leaf(x - math.cos(a) * ll * .5, y - math.sin(a) * ll * .5, a, ll * R.uniform(.75, 1.15), lw * R.uniform(.8, 1.1), tuple(int(v * k) for v in col_))
def spray(cv, cols, ll, lw, tw, per, twig=(88, 74, 56), rad=.47, dark=.5, droop=.25):
    """枝先の茂み: 小枝tw本に葉をper枚ずつ。奥は暗く、房ごとに明度が違う"""
    c = SZ / 2; S = []
    for k in range(tw): q = k * 2.399 + R.normal(0, .3); r = SZ * rad * R.uniform(.25, 1) ** .6; S.append((k / tw, q, r))
    for t, q, r in S:
        o = R.uniform(-.25, .22); bx, by = c + math.cos(q) * r * o, c + math.sin(q) * r * o; P, e = curve(bx, by, q + R.normal(0, .5), r * (.98 - o), R.normal(droop * math.cos(q), .3), 8); k0 = dark + (1.06 - dark) * t ** .9; k0 *= R.uniform(.86, 1.12); cv.stem(P, 6, 2, tuple(int(v * k0) for v in twig))
        for j in range(per): u = R.uniform(.15, 1.05); b = min(7.99, u * 8); i = int(b); x = P[i][0] + (P[i + 1][0] - P[i][0]) * (b - i); y = P[i][1] + (P[i + 1][1] - P[i][1]) * (b - i); s_ = 1 if j % 2 else -1; a = e + s_ * R.uniform(.3, 1.2) + R.normal(0, .25); L = ll * R.uniform(.7, 1.2); k = k0 * R.uniform(.82, 1.12) * (1 - .10 * (y - c) / c); g = jit(cols[R.integers(len(cols))], .07); cv.leaf(x + R.normal(0, ll * .35), y + R.normal(0, ll * .35), a, L, lw * R.uniform(.8, 1.15), tuple(int(v * k) for v in g), .18, vein=ll > 60)
def make(name):
    cv = Cv(); c = SZ / 2; d = cv.d
    if name == 'broad_a': spray(cv, [(80, 98, 56), (90, 108, 62), (70, 88, 52), (104, 114, 70), (86, 96, 58)], 50, 14, 46, 26)
    if name == 'broad_b': spray(cv, [(104, 122, 68), (114, 130, 72), (94, 114, 64), (126, 134, 80), (112, 116, 70)], 54, 15, 42, 24)
    if name == 'sakura': spray(cv, [(94, 108, 60), (104, 116, 64), (86, 102, 58), (112, 122, 68), (100, 114, 62), (128, 112, 64)], 60, 17, 38, 21, (84, 64, 56), droop=.5)
    if name == 'kaki': spray(cv, [(94, 110, 58), (106, 118, 62), (84, 102, 54), (98, 112, 60), (130, 114, 60)], 84, 27, 30, 13)
    if name == 'hedge': spray(cv, [(76, 98, 54), (86, 108, 60), (68, 88, 50), (100, 118, 68), (90, 98, 60)], 36, 11, 56, 30, rad=.52)
    if name == 'wall':     # 生垣の面: すき間なく葉で埋めたタイル
        d.rectangle([0, 0, SZ, SZ], fill=(44, 54, 34, 255)); cs = [(76, 98, 54), (86, 108, 60), (68, 88, 50), (100, 118, 68), (90, 98, 60), (104, 104, 66)]
        for i in range(5200):
            t = i / 5200; x, y = R.uniform(0, SZ), R.uniform(0, SZ); cl = .5 + .5 * math.sin(x / SZ * 12.566 + 1.3 * math.sin(y / SZ * 12.566)) * math.sin(y / SZ * 18.85 + 1); k = (.62 + .52 * t ** .8) * (.84 + .24 * cl); g = tuple(int(v * k) for v in jit(cs[R.integers(6)], .08)); a = R.uniform(0, 6.283); L = 34 * R.uniform(.75, 1.2)
            for ox in (0, SZ if x < 60 else -SZ if x > SZ - 60 else 0): cv.leaf(x + ox, y, a, L, 10.5, g, .22, vein=False)
    if name == 'sugi':     # 杉の枝: 主軸(上辺)から房が垂れ、先は反って丸い
        cs = [(66, 88, 56), (74, 97, 60), (58, 80, 52), (86, 102, 62), (100, 94, 60)]
        for layer in range(4):
            kk = (.55, .74, .92, 1.1)[layer]
            for k in range((20, 19, 17, 13)[layer]):
                x0 = SZ * R.uniform(.05, .95); w = 1 - abs(x0 / SZ - .5) * 1.1; y0 = SZ * R.uniform(.02, .16 + .22 * (layer > 1)); P, _ = curve(x0, y0, math.pi / 2 + (x0 / SZ - .5) * -.7, SZ * R.uniform(.34, .72) * (.45 + .55 * w), R.normal(0, .5), 16); k1 = kk * R.uniform(.88, 1.12); cv.stem(P, 12, 5, tuple(int(v * k1) for v in (62, 66, 40)))
                for i, (x, y) in enumerate(P):
                    for s in (1, -1, .5, -.5, 0):
                        a = math.pi / 2 + s * R.uniform(.5, 1.15); L = R.uniform(40, 84) * (1.2 - i / 22); g = jit(cs[R.integers(5)] if R.random() < .85 else cs[3], .08); q, _ = curve(x, y, a, L, -s * 1.1, 4); cv.stem(q, 9, 4, tuple(int(v * k1 * (.9 + .02 * i)) for v in g))
    if name == 'matsu':
        for layer in range(3):
            for k in range(16):
                q = R.uniform(0, 6.28); r = SZ * .34 * R.uniform(0, 1) ** .5; x, y = c + math.cos(q) * r, c + math.sin(q) * r * .8; kk = (.5, .78, 1.08)[layer]; d.line([(c, c + 60), (x, y)], fill=(78, 58, 42, 255), width=7) if layer == 0 else None
                for i in range(64): a = R.uniform(0, 6.283); L = R.uniform(80, 128); g = jit(((58, 74, 48), (68, 84, 52), (84, 94, 58))[R.integers(3)], .08); e = (x + math.cos(a) * L, y + math.sin(a) * L * .9 - 14); d.line([(x, y), e], fill=(*(int(v * kk) for v in g), 255), width=5)
    if name == 'take':
        for layer in range(3):
            for k in range(9):
                P, _ = curve(SZ * R.uniform(.1, .5), SZ * R.uniform(.05, .5), R.uniform(-.2, .8), SZ * R.uniform(.35, .6), R.uniform(.2, .9), 9); kk = (.55, .82, 1.1)[layer]; cv.stem(P, 6, 3, (110, 116, 58))
                for x, y in P[1:]:
                    for s in range(3): a = R.uniform(.2, 2.6); cv.leaf(x, y, a, R.uniform(95, 165), R.uniform(9, 14), tuple(int(v * kk) for v in jit(((104, 116, 64), (118, 128, 70), (90, 104, 58), (142, 134, 82))[R.integers(4)], .07)), .18)
    def blades(n, cols, w, h, lean, heads=None, spread=.34):
        for i in range(n):
            t = i / n; x = c + R.normal(0, SZ * .07); a = -math.pi / 2 + R.normal(0, lean); L = SZ * R.uniform(.55, 1) * h; P, e = curve(x, SZ * .995, a, L, R.normal(0, .5) + (a + math.pi / 2) * 1.2, 12); g = jit(cols[R.integers(len(cols))], .08); k = .55 + .55 * t
            for j in range(12): u = j / 12; ww = w * (1 - u ** 2.2) + 1.5; kk = k * (.55 + .6 * u); d.line([P[j], P[j + 1]], fill=(*(int(min(255, v * kk)) for v in g), 255), width=max(2, int(ww)))
            if heads: heads(P, e, i, k)
    if name == 'grass': blades(70, [(96, 112, 58), (110, 122, 62), (130, 132, 74), (160, 148, 94)], 15, .92, .34)
    if name == 'rice':
        def h(P, e, i, k):
            if i % 3 == 0:
                Q, _ = curve(*P[-3], e, SZ * .24, 1.5 if math.cos(e) >= 0 else -1.5, 14)
                for x, y in Q[2:]: cv.leaf(x, y, e + R.normal(.9, .5), 24, 8, jit((196, 176, 84), .08), .2, vein=False)
        blades(62, [(122, 146, 52), (138, 158, 58), (150, 160, 66)], 12, .8, .26, h)
    if name == 'susuki':
        blades(40, [(112, 128, 62), (134, 140, 74), (158, 146, 90)], 10, .7, .4)
        for i in range(9):
            P, e = curve(c + R.normal(0, 40), SZ * .99, -math.pi / 2 + R.normal(0, .2), SZ * R.uniform(.68, .8), R.normal(0, .35), 12); cv.stem(P, 6, 4, (170, 156, 100)); sg = 1 if math.cos(e) >= 0 else -1
            for k in range(9):
                Q, _ = curve(*P[-1], e + sg * (k - 3) * .07, SZ * .2, sg * .9, 10)
                for x, y in Q:
                    for _i in range(3): a = R.uniform(0, 6.28); d.line([(x, y), (x + math.cos(a) * 15, y + math.sin(a) * 15)], fill=(*jit((214, 200, 172), .05), 255), width=3)
    if name == 'cosmos':
        for i in range(26):
            P, e = curve(c + R.normal(0, 90), SZ * .99, -math.pi / 2 + R.normal(0, .3), SZ * R.uniform(.4, .78), R.normal(0, .4), 10); cv.stem(P, 6, 4, jit((82, 116, 54), .1))
            for x, y in P[1:-1]:
                for _i in range(5): a = R.uniform(-2.8, -.3); d.line([(x, y), (x + math.cos(a) * 60, y + math.sin(a) * 60)], fill=(*jit((84, 118, 56), .12), 255), width=4)
            x, y = P[-1]; col_ = [(226, 120, 164), (238, 178, 206), (246, 236, 240), (188, 48, 104)][i % 4]; q = R.uniform(.55, 1)
            for k in range(8): cv.leaf(x, y, k * math.pi / 4, 62, 19, jit(col_, .04), .08, vein=False)
            d.ellipse([x - 13, y - 13, x + 13, y + 13], fill=(226, 178, 48, 255))
    if name == 'higan':
        for i in range(11):
            P, e = curve(c + R.normal(0, 100), SZ * .99, -math.pi / 2 + R.normal(0, .2), SZ * R.uniform(.5, .74), R.normal(0, .2), 8); cv.stem(P, 11, 9, jit((104, 134, 66), .06)); x, y = P[-1]
            for k in range(26): a = -math.pi / 2 + (k / 25 - .5) * 4.4 + R.normal(0, .1); sg = 1 if math.cos(a) > 0 else -1; Q, _ = curve(x, y, a, R.uniform(64, 128), -sg * 2.2 if k % 2 else sg * -.9, 7); cv.stem(Q, 11 if k % 2 else 4, 3, jit((204, 36, 30) if k % 2 else (232, 84, 66), .06))
    if name == 'cabbage':
        P = [(c + math.cos(q) * SZ * (.44 + .025 * math.sin(q * 9) + .015 * math.sin(q * 17)), c + math.sin(q) * SZ * (.46 + .02 * math.sin(q * 11))) for q in np.linspace(0, 6.283, 90)]; d.polygon(P, fill=(104, 130, 88, 255)); d.line(P, fill=(136, 156, 114, 255), width=12); d.line([(c, SZ * .97), (c, SZ * .12)], fill=(170, 184, 148, 255), width=26)
        for k in range(7):
            for s in (1, -1): Q, _ = curve(c, SZ * (.9 - k * .11), -math.pi / 2 + s * .75, SZ * (.36 - .02 * k), s * .5, 8); cv.stem(Q, 13, 4, (152, 170, 130)); [cv.stem(curve(*Q[j], -math.pi / 2 + s * (1.4 if j % 2 else .1), SZ * .11, 0, 4)[0], 5, 2, (138, 158, 116)) for j in range(2, 8)]
    if name == 'daikon':
        N = 13 if name == 'daikon' else 9
        for i in range(N):
            a = -math.pi / 2 + (i / (N - 1) - .5) * 2.0 + R.normal(0, .06); L = SZ * R.uniform(.7, .92); P, e = curve(c, SZ * .99, a, L, (a + math.pi / 2) * .9, 14); cv.stem(P, 16, 6, (150, 176, 96)); k0 = .7 + .4 * R.uniform()
            for j in range(4, 15):
                for s in (1, -1): x, y = P[j]; w = 34 + 20 * (j / 14) if name == 'daikon' else 54; cv.leaf(x, y, a + (a + math.pi / 2) * .9 * j / 14 + s * (1.15 if j < 14 else .3), 78 + j * 4, w * .62, tuple(int(v * k0) for v in jit(((70, 92, 50), (82, 104, 56))[j % 2] if name == 'daikon' else ((70, 104, 44), (84, 118, 50))[j % 2], .06)), .22)
    if name == 'wall': cv.im.putalpha(255)
    im = cv.im.resize((512, 512), Image.LANCZOS); a = np.asarray(im).astype(float); al = a[..., 3:] / 255; rgb = a[..., :3]
    n = noise(512, 512, 40, 40, hash(name) % 999 if False else CELLS.index(name) + 40)[..., None]; rgb = rgb * (.88 + .24 * n)
    # 縁の色を外へ滲ませる
    w = al.copy(); acc = rgb * w
    out = rgb.copy(); flag = al < .5
    for r in (2, 5, 12, 40):
        def f(z):
            for ax in (0, 1):
                q = np.concatenate([np.repeat(z.take([0], ax), r + 1, ax), z, np.repeat(z.take([-1], ax), r, ax)], ax).cumsum(ax); n = z.shape[ax]; z = (q.take(range(2 * r + 1, 2 * r + 1 + n), ax) - q.take(range(n), ax)) / (2 * r + 1)
            return z
        W = f(w); A = f(acc);  fill = flag & (W > 1e-3); out = np.where(fill, A / np.maximum(W, 1e-3), out); flag = flag & ~fill
    al = np.clip((al - .5) * 1.7 + .55, 0, 1); 
    if name != 'wall': al[:3] = al[-3:] = 0; al[:, :3] = al[:, -3:] = 0
    if name in ('grass', 'rice', 'susuki', 'cosmos', 'higan', 'daikon'): al[-3:] = al[-4:-3]
    return np.concatenate([np.clip(out, 0, 255), al * 255], -1).astype('u1')
def bark():
    H, W = 512, 1024; im = np.zeros((H, W, 3))
    def put(k, f): x, w = BARK[k]; x0, x1 = int(x * W), int((x + w) * W); im[:, x0:x1] = f(H, x1 - x0)
    def sugi(h, w): a = noise(h, w, 26, 3, 1); b = noise(h, w, 9, 2, 2); c = noise(h, w, 60, 8, 3); g = smooth(.38, .5, a); return mul(mix(col(58, 38, 28), mix(col(118, 82, 60), col(146, 116, 92), b), g), .72 + .5 * c)
    def broad(h, w): a = noise(h, w, 16, 7, 4); r = 1 - np.abs(a - .5) * 6; c = noise(h, w, 50, 40, 5); m = smooth(.56, .68, noise(h, w, 5, 4, 6)); return mix(mul(mix(col(108, 98, 84), col(48, 42, 36), smooth(.1, .9, r)), .7 + .6 * c), col(92, 104, 66), m * .55)
    def sak(h, w): a = noise(h, w, 3, 46, 7); c = noise(h, w, 30, 30, 8); return mix(mul(mix(col(92, 72, 64), col(120, 98, 88), c), .75 + .5 * c), col(156, 132, 116), smooth(.6, .68, a) * .8)
    def take(h, w):
        c = noise(h, w, 30, 2, 9); b = noise(h, w, 5, 4, 10); y = np.arange(h)[:, None] / h; i = mul(mix(col(98, 124, 58), col(142, 152, 82), b), .8 + .4 * c)
        for yy in (.0, .5, 1.0): d = np.abs(y - yy); i = mix(i, np.broadcast_to(col(206, 206, 172), i.shape), np.broadcast_to(np.exp(-(d / .012) ** 2) * .85, (h, w))); i = mul(i, np.broadcast_to(1 - .4 * np.exp(-((y - yy - .008) / .005) ** 2), (h, w)))
        return i
    def rock(h, w): a = noise(h, w, 5, 9, 11); c = noise(h, w, 40, 40, 12, 1.1); r = 1 - np.abs(noise(h, w, 6, 6, 13) - .5) * 14; m = smooth(.55, .66, noise(h, w, 4, 6, 14)); i = mul(mix(col(126, 122, 114), col(168, 162, 150), a), .62 + .72 * c); i = mix(i, col(64, 60, 56), smooth(.5, 1, r) * .6); return mix(i, col(92, 102, 62), m * .6)
    for k, f in dict(sugi=sugi, broad=broad, sakura=sak, take=take, rock=rock).items(): put(k, f)
    Image.fromarray((np.clip(im, 0, 1) * 255).astype('u1')).save(OUT + '/bark.png')
if __name__ == '__main__':
    A = np.zeros((2048, 2048, 4), 'u1')
    for i, n in enumerate(CELLS): A[(i // 4) * 512:(i // 4 + 1) * 512, (i % 4) * 512:(i % 4 + 1) * 512] = make(n)
    Image.fromarray(A).save(OUT + '/leaf.png'); bark(); print('leaf ok')
