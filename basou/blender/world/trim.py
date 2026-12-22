"""トリムシート生成: 2048x2048。1枚の横8m周期の帯に建材を全部詰め、建物を1マテリアルで描けるようにする。"""
import numpy as np, json, os
from PIL import Image
from common import *
W = 2048; PER = 8.0; PAD = 4
# name: (px高, m高)
BANDS = [('kawara', 192, .75), ('plaster', 128, .5), ('yakisugi', 128, .5), ('shitami', 128, .48), ('tin', 128, .5), ('concrete', 128, .5),
         ('cblock', 128, .6), ('wplank', 128, .5), ('ashlar', 128, .8), ('beam', 64, .25), ('whitewood', 64, .25), ('tatami', 64, .25), ('granite', 64, .25),
         ('straw', 48, .25), ('siding', 64, .4), ('tile', 64, .4), ('slate', 64, .5), ('rust', 48, .2), ('galva', 32, .2), ('paint', 32, .2), ('rubber', 32, .2)]

def grid():
    y = 0; out = {}
    for n, h, m in BANDS: out[n] = dict(y=y + PAD, h=h, m=m); y += h + 2 * PAD
    assert y <= W, y
    return out
LAY = grid()

def xy(h): return np.meshgrid(np.arange(W) / W, np.arange(h) / h)   # x:0..1(8m), y:0..1 上→下

def b_kawara(h, m):
    x, y = xy(h); nt = 30; nc = 3; tx = x * nt; ix = np.floor(tx).astype(int); fx = tx - ix; ty = y * nc; iy = np.floor(ty).astype(int); fy = ty - iy
    r = np.random.default_rng(1).random((nc, nt)); r2 = np.random.default_rng(2).random((nc, nt)); v = r[iy, ix]; v2 = r2[iy, ix]
    prof = np.where(fx < .7, -.32 * np.sin(np.pi * fx / .7), .75 * np.sin(np.pi * (fx - .7) / .3))
    gap = smooth(.0, .035, fx) * smooth(1.0, .975, fx)
    edge = smooth(1.0, .95, fy)
    H = prof * 26 + (fy * 5) + (gap - 1) * 6 + (edge - 1) * 4 + noise(h, W, 200, 40, 3) * 2 + (v - .5) * 5 * (fx - .5)
    n = noise(h, W, 60, 10, 4); n2 = noise(h, W, 400, 50, 5)
    c = mix(col(74, 78, 84), col(118, 121, 125), np.clip(.5 * v + .5 * n, 0, 1)); c = mix(c, col(104, 98, 90), smooth(.62, .95, v2) * .55); c = mul(c, .84 + .3 * noise(h, W, 9, .8, 8)); c = mix(c, col(120, 118, 110), smooth(.6, .85, noise(h, W, 30, .7, 9)) * .3)
    c = mul(c, .78 + .32 * np.clip(prof + .35, 0, 1)); c = mul(c, .42 + .58 * smooth(-.02, .20, fy)); c = mul(c, .62 + .38 * gap)
    c = mix(c, col(150, 152, 152), (1 - smooth(1, .93, fy)) * .10)                       # 欠けた縁の明るさ
    li = smooth(.62, .75, noise(h, W, 120, 14, 6)) * smooth(.45, .6, n2); c = mix(c, col(142, 146, 128), li * .55)
    mo = smooth(.62, .8, noise(h, W, 24, 4, 7)) * (prof < -.1); c = mix(c, col(66, 72, 48), mo * .5)
    c = mul(c, .76 + .13 * n2); return c, H, .72 + .2 * n, 0

def b_plaster(h, m):
    n = noise(h, W, 14, 1.2, 10); n2 = noise(h, W, 220, 16, 11, 1.2); st = noise(h, W, 90, .35, 12)
    c = mix(col(229, 225, 215), col(219, 214, 201), smooth(.35, .85, n)); c = mix(c, col(184, 176, 158), smooth(.6, .88, st) * .24); c = mix(c, col(176, 158, 128), smooth(.68, .8, noise(h, W, 26, 2.2, 15)) * .14); c = mul(c, .95 + .1 * n2)
    cr = np.abs(noise(h, W, 10, 1.2, 13) - .5); crk = smooth(.0035, .0, cr) * smooth(.52, .7, noise(h, W, 8, 1, 14)); c = mix(c, col(120, 112, 98), crk * .6)
    return c, n2 * 3 - crk * 5 + n * 4, .9 - .05 * n2, 0

def boards(h, n, seed, vertical=False):
    x, y = xy(h)
    if vertical: t = x * n
    else: t = y * n
    i = np.floor(t).astype(int) % n; f = t - np.floor(t); r = np.random.default_rng(seed).random(n)[i]; return i, f, r

def b_yakisugi(h, m):
    n = 52; i, f, r = boards(h, n, 20, True); g = noise(h, W, 700, 1.4, 21, 1.1); g2 = noise(h, W, 120, 3, 22)
    c = mix(col(38, 33, 30), col(74, 64, 56), np.clip(.55 * r + .6 * g2 - .2, 0, 1)); c = mul(c, .72 + .55 * g)
    ck = smooth(.66, .74, noise(h, W, 260, 9, 23)); c = mix(c, col(96, 86, 77), ck * .35)      # 焼け肌が落ちて木地
    gap = np.minimum(f, 1 - f); s = smooth(.0, .045, gap); c = mul(c, .35 + .65 * s); return c, g * 7 + s * 9 + ck * -2, .82 - .12 * g, 0

def b_shitami(h, m):
    n = 3; i, f, r = boards(h, n, 30); x, y = xy(h); seg = np.floor(x * 4 + i * .37).astype(int) % 4; rr = np.random.default_rng(31).random((n, 4))[i, seg]
    g = noise(h, W, 10, 60, 32, 1.1); st = noise(h, W, 160, .5, 33); n2 = noise(h, W, 20, 2, 34)
    c = mix(col(98, 80, 62), col(138, 120, 98), np.clip(.6 * rr + .5 * n2 - .1, 0, 1)); c = mix(c, col(142, 138, 130), smooth(.45, .8, st) * .5); c = mul(c, .7 + .55 * g)
    c = mul(c, .42 + .58 * smooth(0, .12, f)); c = mul(c, 1 - .35 * smooth(.95, 1, f))
    j = np.abs((x * 4 + i * .37) % 1); s = smooth(0, .0025, np.minimum(j, 1 - j)); c = mul(c, .5 + .5 * s)
    bat = np.abs((x * 17.6) % 1 - .5); ba = smooth(.03, .024, bat); c = mix(c, mul(col(120, 104, 84) * np.ones_like(c), .7 + .5 * noise(h, W, 700, 2, 35)), ba)   # 押縁
    sh = smooth(.045, .03, np.abs((x * 17.6 - .02) % 1 - .5)) * (1 - ba); c = mul(c, 1 - .45 * sh)
    return c, f * 16 + g * 4 + s * 3 + ba * 14, .85 - .08 * g, 0

def b_tin(h, m):
    x, y = xy(h); p = .5 + .5 * np.cos(x * 2 * np.pi * 105); st = noise(h, W, 200, .3, 40); n = noise(h, W, 18, 1.5, 41); n2 = noise(h, W, 300, 30, 42)
    c = mix(col(196, 198, 196), col(168, 170, 168), n); ru = smooth(.66, .78, .55 * st + .45 * noise(h, W, 30, 2.2, 43)); ru = np.clip(ru + smooth(.74, .84, n2 * .5 + n * .5) * .5, 0, 1)
    c = mix(c, mix(col(128, 74, 42), col(84, 50, 34), n2), ru * .9); c = mix(c, col(150, 118, 92), smooth(.55, .7, st) * .3 * (1 - ru)); c = mul(c, .7 + .34 * p)
    return c, p * 22 + n2 * 1.5, .5 + .4 * ru, 0

def b_concrete(h, m):
    n = noise(h, W, 16, 1.2, 50); n2 = noise(h, W, 500, 34, 51, 1.0); st = noise(h, W, 110, .4, 52); sp = white(h, W, 53)
    c = mix(col(164, 161, 153), col(128, 125, 117), n); c = mix(c, col(92, 90, 82), smooth(.62, .9, st) * .1); c = mul(c, .9 + .2 * n2); c = mul(c, 1 - .22 * (sp > .985))
    cr = smooth(.003, 0, np.abs(noise(h, W, 12, 1.4, 54) - .5)) * smooth(.5, .6, n); c = mul(c, 1 - .4 * cr); return c, n2 * 4 - cr * 5 - (sp > .985) * 3, .92 - .06 * n, 0

def b_cblock(h, m):
    x, y = xy(h); nr = 3; nc = 20; ty = y * nr; iy = np.floor(ty).astype(int); fy = ty - iy; tx = x * nc; fx0 = tx + 0 * iy; ix = np.floor(fx0).astype(int) % nc; fx = fx0 % 1
    r = np.random.default_rng(60).random((nr, nc))[iy, ix]; gx = np.minimum(fx, 1 - fx) * .4; gy = np.minimum(fy, 1 - fy) * .2; j = smooth(.003, .008, np.minimum(gx, gy))
    n2 = noise(h, W, 520, 40, 61, 1.0); n = noise(h, W, 14, 1.2, 62); st = noise(h, W, 80, .4, 63)
    c = mix(col(148, 146, 139), col(120, 118, 111), np.clip(r * .6 + n * .5, 0, 1)); c = mul(c, .84 + .3 * n2); c = mix(c, col(84, 84, 75), smooth(.6, .9, st) * .4); c = mix(col(108, 106, 98), c, j)
    mo = smooth(.62, .78, noise(h, W, 30, 3, 64)); c = mix(c, col(84, 92, 62), mo * .35); return c, n2 * 6 + j * 9, .93, 0

def b_wplank(h, m):
    n = 4; i, f, r = boards(h, n, 70); x, y = xy(h); sg = np.random.default_rng(72).random(n)[i]; seg = np.floor(x * 3 + sg).astype(int) % 3; rr = np.random.default_rng(71).random((n, 3))[i, seg]
    g = noise(h, W, 9, 70, 73, 1.15); g2 = noise(h, W, 24, 4, 74); c = mix(col(122, 86, 54), col(164, 124, 82), np.clip(.7 * rr + .4 * g2 - .1, 0, 1)); c = mul(c, .74 + .5 * g)
    s = smooth(0, .05, np.minimum(f, 1 - f)); j = (x * 3 + sg) % 1; s = s * smooth(0, .0012, np.minimum(j, 1 - j)); c = mul(c, .38 + .62 * s); return c, g * 2.5 + s * 7, .5 - .12 * g2, 0

def b_beam(h, m, a=(66, 47, 34), b=(112, 82, 58), seed=80, r=.68):
    g = noise(h, W, 7, 34, seed, 1.15); g2 = noise(h, W, 30, 3, seed + 1); c = mix(col(*a), col(*b), np.clip(g * .9 + g2 * .3 - .1, 0, 1)); ck = smooth(.012, 0, np.abs(noise(h, W, 6, 14, seed + 2) - .56)) * .22
    c = mul(c, 1 - ck); return c, g * 5 - ck * 8, r - .1 * g, 0
def b_whitewood(h, m): return b_beam(h, m, (176, 142, 100), (212, 182, 138), 84, .6)

def b_tatami(h, m):
    x, y = xy(h); a = .5 + .5 * np.sin(y * 2 * np.pi * 16); b = .5 + .5 * np.sin(x * 2 * np.pi * 512 + (np.floor(y * 16) % 2) * np.pi); n = noise(h, W, 40, 2, 90); n2 = noise(h, W, 6, 40, 91)
    c = mix(col(150, 146, 92), col(182, 172, 116), np.clip(.5 * n + .5 * n2, 0, 1)); c = mul(c, .82 + .13 * a + .08 * b); return c, a * 3 + b * 1.5, .75, 0

def b_granite(h, m):
    n = noise(h, W, 900, 28, 95, .6); n2 = noise(h, W, 20, 1, 96); w = white(h, W, 97); c = mix(col(150, 148, 143), col(118, 116, 112), n2); c = mul(c, .82 + .36 * n); c = mul(c, np.where(w > .93, .62, 1)); c = mix(c, col(202, 200, 195), (w < .06) * .45)
    li = smooth(.6, .72, noise(h, W, 60, 2.4, 98)); c = mix(c, col(126, 132, 100), li * .4); return c, n * 5 + n2 * 3, .88, 0

def b_ashlar(h, m):
    from scipy.spatial import cKDTree
    rng = np.random.default_rng(100); nr = 3; pts = []
    for r_ in range(nr):
        k = 22
        for q in range(k): pts.append(((q + .5 * (r_ % 2) + rng.uniform(-.22, .22)) / k * PER, (r_ + .5 + rng.uniform(-.16, .16)) / nr * m))
    P = np.array(pts); A = np.concatenate([P + [dx * PER, dy * m] for dx in (-1, 0, 1) for dy in (-1, 0, 1)]); x, y = xy(h); t = cKDTree(A)
    q = np.stack([x * PER, y * m], -1); q = q + (np.stack([noise(h, W, 60, 5, 101), noise(h, W, 60, 5, 102)], -1) - .5) * .05; d, i = t.query(q.reshape(-1, 2), k=2); e = (d[:, 1] - d[:, 0]).reshape(h, W); i = i[:, 0].reshape(h, W) % len(P)
    r_ = rng.random(len(P))[i]; j = smooth(.008, .05, e); n2 = noise(h, W, 420, 36, 103, .9); c = mix(col(112, 110, 104), col(150, 146, 136), r_); c = mix(c, col(136, 124, 106), (np.random.default_rng(104).random(len(P))[i] > .7) * .5); c = mul(c, .78 + .42 * n2)
    c = mix(col(52, 50, 42), c, j); mo = smooth(.5, .72, noise(h, W, 40, 3, 105)) * (1 - .6 * smooth(.04, .12, e)); c = mix(c, col(78, 90, 50), mo * .6); return c, j * 26 + n2 * 7 + smooth(0, .16, e) * 14, .93, 0

def b_straw(h, m):
    g = noise(h, W, 24, 60, 110, .8); g2 = noise(h, W, 80, 8, 111); c = mix(col(142, 112, 62), col(214, 186, 122), np.clip(g * 1.3 - .15, 0, 1)); c = mul(c, .7 + .5 * g2); return c, g * 9, .95, 0
def b_siding(h, m):
    x, y = xy(h); nr = 2; ty = y * nr; iy = np.floor(ty).astype(int); fy = ty % 1; tx = x * 18 + iy * .5; fx = tx % 1; j = smooth(.0, .035, np.minimum(fy, 1 - fy)) * smooth(0, .018, np.minimum(fx, 1 - fx)); n2 = noise(h, W, 420, 24, 120, .9); r_ = np.random.default_rng(121).random((nr, 18))[iy, np.floor(tx).astype(int) % 18]
    st = noise(h, W, 100, .4, 122); c = mix(col(206, 198, 184), col(188, 178, 162), r_ * .6 + n2 * .4); c = mul(c, .9 + .2 * n2); c = mix(c, col(140, 132, 118), smooth(.6, .85, st) * .4); c = mul(c, .6 + .4 * j); return c, j * 7 + n2 * 4, .85, 0
def b_tile(h, m):
    x, y = xy(h); fx = x * 80 % 1; fy = y * 4 % 1; j = smooth(.02, .07, np.minimum(np.minimum(fx, 1 - fx), np.minimum(fy, 1 - fy))); r_ = np.random.default_rng(130).random((4, 80))[np.floor(y * 4).astype(int), np.floor(x * 80).astype(int)]; c = mix(col(218, 224, 222), col(204, 212, 212), r_); c = mix(col(142, 138, 128), c, j); return c, j * 8, .9 - .72 * j, 0
def b_slate(h, m):
    x, y = xy(h); nr = 2; ty = y * nr; iy = np.floor(ty).astype(int); fy = ty % 1; tx = x * 18 + iy * .5; fx = tx % 1; r_ = np.random.default_rng(140).random((nr, 18))[iy, np.floor(tx).astype(int) % 18]; n = noise(h, W, 200, 14, 141); s = smooth(0, .012, np.minimum(fx, 1 - fx)); c = mix(col(84, 86, 90), col(112, 113, 115), r_ * .5 + n * .5); c = mul(c, (.45 + .55 * smooth(0, .12, fy)) * (.6 + .4 * s)); return c, fy * 7 + s * 2 + n * 3, .85, 0
def b_rust(h, m):
    n = noise(h, W, 60, 3, 150); n2 = noise(h, W, 400, 20, 151, .9); c = mix(col(112, 62, 36), col(72, 46, 34), n); c = mix(c, col(150, 92, 52), smooth(.55, .8, n2) * .6); return mul(c, .8 + .35 * n2), n2 * 6, .92, 0
def b_galva(h, m):
    n = noise(h, W, 200, 6, 155); st = noise(h, W, 60, .6, 156); c = mix(col(168, 172, 174), col(140, 144, 147), n); c = mix(c, col(120, 104, 88), smooth(.68, .85, st) * .45); return c, n, .42 + .2 * n, .55
def b_paint(h, m):
    n = noise(h, W, 60, 2, 160); sp = noise(h, W, 260, 8, 161); c = mix(col(238, 238, 236), col(216, 215, 210), n); c = mix(c, col(150, 130, 108), smooth(.74, .84, sp) * .4); return c, sp * 1.2, .5 + .15 * n, 0
def b_rubber(h, m):
    n = noise(h, W, 200, 8, 165); c = mix(col(42, 42, 43), col(60, 59, 58), n); return c, n * 2, .82, 0

def build():
    B = np.zeros((W, W, 3)); N = np.zeros((W, W, 3)); N[:] = (.5, .5, 1); R = np.ones((W, W)) * .8; M = np.zeros((W, W)); A = np.ones((W, W))
    for n, h, m in BANDS:
        c, H, r, me = globals()['b_' + n](h, m); y = LAY[n]['y']; r = np.broadcast_to(np.asarray(r, float), (h, W)); me = np.broadcast_to(np.asarray(me, float), (h, W))
        gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * .5; gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * .5; k = .2
        nn = np.stack([-gx * k, gy * k, np.ones_like(H)], -1); nn /= np.linalg.norm(nn, axis=-1, keepdims=True); nn = nn * .5 + .5
        idx = np.arange(-PAD, h + PAD) % h; s = slice(y - PAD, y + h + PAD)
        B[s] = c[idx]; N[s] = nn[idx]; R[s] = r[idx]; M[s] = me[idx]
    sv = lambda a, f, m='RGB': Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), m).save(os.path.join(OUT, f))
    sv(B, 'trim_base.png'); sv(N, 'trim_normal.png'); sv(np.stack([A, R, M], -1), 'trim_orm.png')
if __name__ == '__main__': build(); print('trim ok')
