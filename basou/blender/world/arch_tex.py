"""建物専用の写真ベース帯シート2枚(4096x4096, 横8m周期=512px/m)。CC0写真(docs/CREDITS_CC0.md)を板1枚・1区画ごとに組み替えて繰り返しを消す。
python arch_tex.py [帯名…]  帯ごとに OUT/bands/*.npz へ保存し、最後にシートへ詰める。"""
import sys, os, numpy as np
from PIL import Image
from common import *
W = 4096; PER = 8.0; PAD = 8; PPM = 512
CC0 = os.environ.get('BASOU_CC0', '/tmp/claude-0/s/591176821164/scratchpad/cc0/ph')
# name: (px高, m高)
S1 = [('plaster', 640, 1.25), ('yakisugi', 512, 1.0), ('shitami', 512, 1.0), ('tateita', 512, 1.0), ('tin', 512, 1.0), ('mortar', 384, .75), ('ashlar', 512, 1.0), ('cblock', 384, .8)]
S2 = [('kawara_g', 512, 1.0), ('kawara', 384, .75), ('wplank', 384, .75), ('concrete', 384, .75), ('juraku', 320, .625), ('siding', 256, .5), ('slate', 256, .5), ('tatami', 192, .375), ('beam', 192, .3), ('whitewood', 160, .3), ('granite', 160, .3), ('tile', 144, .4), ('metal', 128, .25), ('rust', 96, .2), ('straw', 96, .25), ('paint', 64, .15), ('galva', 48, .15), ('rubber', 32, .1)]
def grid(B, sheet):
    y = 0; o = {}
    for n, h, m in B: o[n] = dict(y=y + PAD, h=h, m=m, mat=sheet, W=W); y += h + 2 * PAD
    assert y <= W, (sheet, y); return o
LAY = {**grid(S1, 'M_arch'), **grid(S2, 'M_arch2')}
# ---------------------------------------------------------------- 写真の読み込みと組み替え
_c = {}
def load(id, ppm=PPM, size=None, rot=False):
    """diff3+nor3+arm3 を ppm へ縮尺。size=実寸m"""
    k = (id, ppm, size, rot)
    if k in _c: return _c[k]
    o = []
    for s in ('diff', 'nor_gl', 'arm'):
        p = [f'{CC0}/{id}/{id}_{s}_{r}.jpg' for r in ('2k', '1k')]; p = [q for q in p if os.path.exists(q)][0]; im = Image.open(p).convert('RGB'); t = max(8, int(round(size * ppm))); im = im.resize((t, t), Image.LANCZOS if t < im.width else Image.BICUBIC); o.append(np.asarray(im, np.float32) / 255)
    A = np.concatenate(o, -1)
    if rot: A = np.rot90(A).copy(); nx, ny = A[..., 3].copy(), A[..., 4].copy(); A[..., 3] = 1 - ny; A[..., 4] = nx
    _c[k] = A; return A
def feather(B, h, w):
    """余白つき画像を周期化"""
    oh, ow = B.shape[0] - h, B.shape[1] - w
    if ow > 0: t = np.linspace(0, 1, ow, dtype=np.float32)[None, :, None]; B[:, :ow] = B[:, :ow] * t + B[:, w:w + ow] * (1 - t); B = B[:, :w]
    if oh > 0: t = np.linspace(0, 1, oh, dtype=np.float32)[:, None, None]; B[:oh] = B[:oh] * t + B[h:h + oh] * (1 - t); B = B[:h]
    return B
def iso(A, h, seed, w=W, ov=72):
    """一様素材: 2枚をずらして重ね、雑音の境界で混ぜる"""
    r = np.random.default_rng(seed); t = A.shape[0]; L = []
    for i in range(2): oy, ox = r.integers(0, t, 2); L.append(feather(A[np.ix_((np.arange(h + ov) + oy) % t, (np.arange(w + ov) + ox) % A.shape[1])].copy(), h, w))
    m = smooth(.44, .56, noise(h, w, 9, 1.4, seed + 5, 1.8))[..., None].astype(np.float32); return L[0] * m + L[1] * (1 - m)
def lum(a): return a[..., :3] @ np.array([.3, .59, .11], np.float32)
def tone(A, target, k=1.0, sat=1.0):
    """平均色を target へ。k=明暗の強さ sat=色むらの強さ"""
    c = A[..., :3]; m = c.mean((0, 1)); l = (lum(c) / lum(m[None, None])[0, 0])[..., None]; ch = c / np.maximum(l, 1e-3) / m; return np.clip(np.asarray(target, np.float32) * np.power(np.maximum(l, 1e-3), k) * (1 + (ch - 1) * sat), 0, 1)
def xy(h): return np.meshgrid(np.arange(W, dtype=np.float32) / W, np.arange(h, dtype=np.float32) / h)
def nz(h, fx, fy, s, b=1.6): return noise(h, W, fx, fy, s, b).astype(np.float32)
def nor_of(H, k): gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * .5; gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * .5; n = np.stack([-gx * k, gy * k, np.ones_like(H)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)
def nadd(n, d): 
    a = n * 2 - 1; a = np.stack([a[..., 0] + d[..., 0] / np.maximum(d[..., 2], .2), a[..., 1] + d[..., 1] / np.maximum(d[..., 2], .2), np.maximum(a[..., 2], .2)], -1); a /= np.linalg.norm(a, axis=-1, keepdims=True); return a * .5 + .5
def nscale(n, k): a = n * 2 - 1; a = np.stack([a[..., 0] * k, a[..., 1] * k, a[..., 2]], -1); a /= np.linalg.norm(a, axis=-1, keepdims=True); return a * .5 + .5
def ao(A, k=.7): return 1 - (1 - A[..., 6]) * k
def fin(c, A, rough=None, metal=0.0, n=None): return c, (A[..., 3:6] if n is None else n), (A[..., 7] if rough is None else rough), metal
# ---------------------------------------------------------------- 帯
def b_yakisugi(h, m):
    # 押縁下見の焼杉: 桁(押縁間)×段の1区画ごとに写真から選び直す
    A = load('japanese_wooden_wall', 512 / .993 * 1.0, 1.82); T = A.shape[0]; bw = T / 4; rh = T / 11; nb = 18; nr = 6; r = np.random.default_rng(3); O = np.zeros((h, W, 9), np.float32); X = np.linspace(0, W, nb + 1).astype(int); Y = np.linspace(0, h, nr + 1).astype(int); x0 = .004 * T
    for i in range(nb):
        for j in range(nr):
            sb, sr = r.integers(0, 4), r.integers(0, 11); w_, h_ = X[i + 1] - X[i], Y[j + 1] - Y[j]; xs = (x0 + sb * bw + (np.arange(w_) + .5) * bw / w_).astype(int) % T; ys = (sr * rh + .5 + (np.arange(h_) + .5) * rh / h_).astype(int) % T; q = A[np.ix_(ys, xs)].copy(); q[..., :3] *= r.uniform(.8, 1.25); O[Y[j]:Y[j + 1], X[i]:X[i + 1]] = q
    c = tone(O, col(58, 51, 46), .95, 1.2); st = smooth(.5, .85, nz(h, 90, .5, 7)); c = mix(c, tone(O, col(112, 103, 94), .8), st * .42); c = mix(c, col(120, 96, 70), smooth(.7, .85, nz(h, 60, 5, 8)) * .25); c = mul(c, ao(O, .8)); return fin(c, O, np.clip(O[..., 7] * .5 + .42, 0, 1))
def rows(A, h, nr, srcn, seed, joints=(1.6, 3.2), off=0.0):
    """横板: 段ごとに写真の別の段・別の位置を継ぎ合わせる(突き付け目地つき)"""
    r = np.random.default_rng(seed); T = A.shape[0]; rh = T / srcn; O = np.zeros((h, W, 9), np.float32); Y = np.linspace(0, h, nr + 1).astype(int); J = np.ones((h, W), np.float32); K = np.zeros((h, W), np.float32)
    for j in range(nr):
        x = int(r.integers(0, W // 3)); st = x; ends = []
        while x < st + W - 300: L = int(r.uniform(*joints) * PPM); L = min(L, st + W - x); L = st + W - x if st + W - x - L < 500 else L; ends.append((x, L)); x += L
        for x, L in ends:
            sr = r.integers(0, srcn); ox = r.integers(0, T); h_ = Y[j + 1] - Y[j]; ys = ((sr + off) * rh + (np.arange(h_) + .5) * rh / h_).astype(int) % T; q = A[np.ix_(ys, (np.arange(L) + ox) % T)].copy(); t = r.uniform(.84, 1.16); q[..., :3] *= t * r.uniform(.97, 1.03, 3); xi = (np.arange(L) + x) % W; O[np.ix_(range(Y[j], Y[j + 1]), xi)] = q; K[np.ix_(range(Y[j], Y[j + 1]), xi)] = r.random()
            for d in range(-3, 4): J[Y[j]:Y[j + 1], (x + d) % W] = min(1, .35 + abs(d) * .2)
    return O, J, K
def b_shitami(h, m):
    A = load('weathered_brown_planks', 512 / (1.8 / 13 * 7), 1.8); O, J, K = rows(A, h, 7, 13, 11, off=.5); x, y = xy(h); f = (y * 7) % 1
    c = tone(O, col(122, 103, 84), .9, .75); g = smooth(.35, .8, nz(h, 30, .8, 12)); l = lum(O)[..., None] / lum(O).mean(); c = mix(c, col(150, 146, 138) * np.power(l, .8), g * .5); c = mul(c, ao(O)); c = mul(c, J); sh = 1 - .5 * (1 - smooth(0, .13, f)); c = mul(c, sh)
    n = nadd(O[..., 3:6], nor_of(((f) * 9 + 6 * smooth(0, .03, f)).astype(np.float32), .5)); return fin(c, O, np.clip(O[..., 7] * .4 + .52, 0, 1), n=n)
def cols(A, h, nc, srcn, seed, jit=.16):
    r = np.random.default_rng(seed); T = A.shape[1]; cw = T / srcn; O = np.zeros((h, W, 9), np.float32); X = np.linspace(0, W, nc + 1).astype(int)
    for i in range(nc):
        s = r.integers(0, srcn); w_ = X[i + 1] - X[i]; xs = (s * cw + (np.arange(w_) + .5) * cw / w_).astype(int) % T; ys = (np.arange(h) * A.shape[0] / h + r.integers(0, A.shape[0])).astype(int) % A.shape[0]; q = A[np.ix_(ys, xs)].copy(); q[..., :3] *= r.uniform(1 - jit, 1 + jit) * r.uniform(.97, 1.03, 3); O[:, X[i]:X[i + 1]] = q
    return O
def b_tateita(h, m):
    A = load('wood_planks_grey', 512 / 1.0 * (1 / 1.5), 1.5) if False else load('wood_planks_grey', 683 / 1.0, 1.5); O = cols(A, h, 40, 5, 21); c = tone(O, col(134, 122, 106), .9, .8); w = smooth(.4, .8, nz(h, 40, .5, 22)); l = lum(O)[..., None] / lum(O).mean(); c = mix(c, col(120, 88, 60) * np.power(l, .9), w * .5); return fin(mul(c, ao(O)), O, np.clip(O[..., 7] * .4 + .5, 0, 1))
def b_plaster(h, m):
    A = iso(load('plastered_wall', 512, 2.0), h, 31); B = iso(load('painted_plaster_wall', 512, 2.0), h, 32); D = iso(load('worn_mossy_plasterwall', 512, 1.8), h, 33); c = tone(A, col(226, 221, 209), 1.25, .8); lb = lum(B) / lum(B).mean(); c = mul(c, np.power(lb, 1.3))
    dl = lum(D) / lum(D).mean(); st = smooth(.5, .9, nz(h, 70, .5, 34)); c = mul(c, 1 - (1 - np.clip(dl, .4, 1)) * (.12 + .5 * st)); c = mix(c, col(186, 172, 144), smooth(.55, .85, nz(h, 12, 2, 36)) * .22)
    cr = np.abs(noise(h, W, 10, 1.6, 37) - .5); ck = smooth(.0028, 0, cr) * smooth(.54, .66, nz(h, 9, 1.4, 38)); c = mix(c, col(128, 116, 98), ck * .55); n = nadd(nscale(A[..., 3:6] * .5 + B[..., 3:6] * .5, 1.6), nor_of((-ck * 3 + nz(h, 26, 4, 39) * 5).astype(np.float32), .5)); return fin(c, A, np.clip(.86 + .1 * (1 - lb), 0, 1), n=n)
def b_mortar(h, m):
    A = iso(load('grey_plaster', 512, 1.0), h, 41); B = iso(load('dirty_concrete', 512, 3.0), h, 42); g = nz(h, 1400, 130, 43, .7); c = tone(A, col(214, 210, 200), .8, .35); c = mul(c, .86 + .28 * g); bl_ = lum(B) / lum(B).mean(); c = mul(c, 1 - (1 - np.clip(bl_, .5, 1)) * .5); st = smooth(.52, .85, nz(h, 110, .4, 44)); c = mix(c, col(140, 134, 120), st * .3); return fin(c, A, np.full((h, W), .93), n=nadd(A[..., 3:6], nor_of(g * 9, .6)))
def b_juraku(h, m):
    A = iso(load('clay_plaster', 512, 2.0), h, 46); B = iso(load('yellow_plaster', 512, 2.0), h, 47); g = nz(h, 1500, 140, 48, .5); c = tone(A, col(196, 178, 142), 1.2, .6); c = mul(c, np.power(lum(B) / lum(B).mean(), .8)); c = mul(c, .9 + .2 * g); c = mix(c, col(150, 128, 94), smooth(.6, .9, nz(h, 14, 1.2, 49)) * .25); return fin(c, A, np.full((h, W), .95), n=nadd(A[..., 3:6], nor_of(g * 5, .5)))
def rustmix(c, h, seed, amt, lo=.62):
    R = iso(load('rusty_metal_02', 512, 1.0), h, seed); Q = iso(load('rust_coarse_01', 512, 2.2), h, seed + 1); rl = 1 - np.clip(lum(R) * 1.25, 0, 1); st = nz(h, 190, .4, seed + 2); v = nz(h, 26, 2.0, seed + 3); k = smooth(lo, lo + .14, .4 * st + .35 * v + .3 * rl) * amt; k = np.clip(k + smooth(.45, .75, rl) * smooth(.52, .7, v) * amt * .6, 0, 1); rc = tone(Q, col(122, 70, 42), 1.1, .9); rc = mix(rc, tone(R, col(150, 96, 56), .7, .7), .45); return mix(c, rc, k), k
def b_tin(h, m):
    x, y = xy(h); p = .5 + .5 * np.cos(x * 2 * np.pi * 105); A = iso(load('worn_corrugated_iron', 512, 1.8), h, 51); B = iso(load('white_plaster_02', 512, 1.0), h, 52); c = mix(col(206, 206, 200) * np.ones((h, W, 1), np.float32), col(170, 172, 168), nz(h, 18, 1.5, 53)); c = mul(c, np.power(lum(B) / lum(B).mean(), .9)); c = mul(c, .9 + .2 * nz(h, 420, 5, 54)); c, k = rustmix(c, h, 55, .95, .6)
    sheet = (x * 10) % 1; c = mul(c, 1 - .4 * smooth(.006, 0, np.minimum(sheet, 1 - sheet))); c = mul(c, .66 + .4 * p); n = nor_of((p * 9).astype(np.float32), .28); return c, nadd(np.dstack([np.full((h, W), .5), np.full((h, W), .5), np.ones((h, W))]), n), .46 + .42 * k + .08 * nz(h, 40, 3, 58), 0
def b_metal(h, m):
    B = iso(load('white_plaster_02', 512, 1.0), h, 61); c = mul(col(204, 204, 199) * np.ones((h, W, 1), np.float32), np.power(lum(B) / lum(B).mean(), .8)); c = mul(c, .88 + .24 * nz(h, 160, 3, 62)); c, k = rustmix(c, h, 63, .8, .64); return c, nor_of(nz(h, 60, 3, 64) * 3 + k * 1.5, .4) * .5 + .5, .44 + .45 * k, 0
def b_ashlar(h, m):
    A = load('japanese_stone_wall', 512 / 1.9 * 1.0, 1.9); T = A.shape[0]; O = np.zeros((h, W, 9), np.float32); r = np.random.default_rng(71); B = A[np.arange(h) * T // h]; O = np.concatenate([B] * 9, 1)[:, :W * 1]; O = np.resize(O, (h, W, 9)) if O.shape[1] != W else O
    c = tone(O, col(134, 129, 120), 1.15, 1.4); M = iso(load('concrete_moss', 512, 3.0), h, 72); ms = smooth(.5, .75, nz(h, 26, 3, 73)) * (.35 + .65 * smooth(.95, .7, O[..., 6])); c = mix(c, tone(M, col(84, 92, 58), .9, .5), ms * .55); c = mix(c, col(94, 86, 72), smooth(.5, .8, nz(h, 9, 1, 74)) * .3); return fin(mul(c, ao(O, .85)), O)
def b_cblock(h, m):
    A = load('concrete_block_wall', 480, 2.0); T = A.shape[0]; r = np.random.default_rng(75); O = np.concatenate([np.roll(A, int(r.integers(0, 4)) * T // 5 if False else 0, 1)] * 6, 1)[:h]; O = np.asarray([0]) if False else O
    O = O[:, (np.arange(W) * (4 * T) // W) % (O.shape[1])]; O = O[(np.arange(h) * (T * .4) / h).astype(int)]; c = tone(O, col(150, 147, 139), 1.0, .5); D = iso(load('worn_mossy_plasterwall', 512, 1.8), h, 76); dl = lum(D) / lum(D).mean(); st = smooth(.45, .8, nz(h, 60, .5, 77)); c = mul(c, 1 - (1 - np.clip(dl, .35, 1)) * (.2 + .6 * st)); return fin(mul(c, ao(O, .8)), O)
NT = 30; NC = 4
def kprof(fx): return np.interp(fx, [0, .1, .28, .45, .62, .74, .86, .95, 1.0], [.004, -.008, -.016, -.014, -.004, .016, .031, .022, .008]).astype(np.float32)
def kaw(h, flat):
    NC = 3 if flat else 4; x, y = xy(h); tx = x * NT; ix = np.floor(tx).astype(int); fx = tx - ix; ty = y * NC; iy = np.floor(ty).astype(int); fy = ty - iy; v = np.random.default_rng(1).random((NC, NT)).astype(np.float32)[iy, ix]; v2 = np.random.default_rng(2).random((NC, NT)).astype(np.float32)[iy, ix]
    A = iso(load('dirty_concrete', 512, 3.0), h, 81); B = iso(load('grey_plaster', 512, 1.0), h, 82); G = iso(load('worn_mossy_plasterwall', 512, 1.8), h, 83); c = mix(col(92, 94, 95), col(122, 123, 121), v); c = mix(c, col(114, 107, 97), smooth(.72, .95, v2) * .45); c = mix(c, col(78, 79, 81), smooth(.12, .0, v2) * .6)
    c = mul(c, np.power(np.clip(lum(A) / lum(A).mean(), .7, 1.3), .5)); c = mul(c, np.power(lum(B) / lum(B).mean(), .7)); c = mul(c, .9 + .2 * nz(h, 700, 60, 84, .8)); gl = lum(G) / lum(G).mean(); li = smooth(1.08, 1.3, gl) * smooth(.45, .65, nz(h, 40, 5, 85)); c = mix(c, col(158, 160, 146), li * .6); mo = smooth(.92, .6, gl) * smooth(.5, .66, nz(h, 24, 3, 86)); c = mix(c, col(74, 76, 52), mo * .55); c = mix(c, col(150, 118, 58), smooth(.70, .8, nz(h, 260, 30, 87)) * smooth(.55, .7, nz(h, 18, 3, 88)) * .4)
    st = smooth(.55, .9, nz(h, 200, .8, 89)); c = mul(c, 1 - .18 * st); r = np.clip(.62 + .2 * v + .14 * li, 0, 1); hh = nz(h, 300, 34, 90) * 2.2; e = smooth(.0, .02, fy) if False else 1
    if not flat: return mul(c, 1 - .12 * smooth(.92, 1, fy)), nor_of(hh.astype(np.float32), .5) * .5 + .5, r, 0
    pr = kprof(fx); H = pr * PPM * .92 + fy * 9 + smooth(1, .97, fy) * 5 + hh; sh = np.clip(.86 + (pr + .016) * 5.2, .8, 1.1); c = mul(c, sh); c = mul(c, .34 + .66 * smooth(-.02, .13, fy)); g = np.minimum(fx, 1 - fx); c = mul(c, .7 + .3 * smooth(0, .035, g)); return c, nor_of(H.astype(np.float32), .62) * .5 + .5, r, 0
def b_kawara_g(h, m): return kaw(h, False)
def b_kawara(h, m): return kaw(h, True)
def b_wplank(h, m):
    A = load('dark_wooden_planks', 384 / (2.0 / 12 * 5) * 1.0, 2.0); A2 = load('hinoki_planks', 512, 1.89); O, J, K = rows(A, h, 5, 12, 91, (2.2, 3.8)); c = tone(O, col(136, 106, 78), .9, .45); c = mul(c, ao(O)); c = mul(c, .55 + .45 * J); x, y = xy(h); f = (y * 5) % 1; g = np.minimum(f, 1 - f); c = mul(c, .45 + .55 * smooth(0, .03, g)); return fin(c, O, np.clip(O[..., 7] * .45 + .12, 0, 1), n=nadd(nscale(O[..., 3:6], .7), nor_of((smooth(0, .03, g) * 4).astype(np.float32), .5)))
def b_concrete(h, m):
    A = iso(load('dirty_concrete', 512, 3.0), h, 95); B = iso(load('concrete_wall_006', 512, 2.0), h, 96); c = tone(A, col(158, 154, 145), .5, .5); c = mul(c, np.power(lum(B) / lum(B).mean(), .8)); c = mix(c, col(112, 104, 88), smooth(.55, .85, nz(h, 50, .6, 97)) * .25); cr = smooth(.003, 0, np.abs(noise(h, W, 12, 1.4, 98) - .5)) * smooth(.5, .6, nz(h, 8, 1, 99)); c = mul(c, 1 - .45 * cr); return fin(c, A, np.clip(A[..., 7] * .3 + .62, 0, 1))
def b_siding(h, m):
    x, y = xy(h); B = iso(load('plastered_wall', 512, 2.0), h, 101); nr = 1; tx = x * 17.6; f = y; g1 = nz(h, 500, 30, 102, .9); D = iso(load('worn_mossy_plasterwall', 512, 1.8), h, 103); c = tone(B, col(206, 198, 182), 1.2, .5); br = (y * 4) % 1; bx_ = (x * 40 + .5 * (np.floor(y * 4) % 2)) % 1; rr = np.random.default_rng(104).random((4, 81)).astype(np.float32)[np.floor(y * 4).astype(int), np.floor(x * 40 + .5 * (np.floor(y * 4) % 2)).astype(int)]; j = smooth(0, .06, np.minimum(br, 1 - br)) * smooth(0, .035, np.minimum(bx_, 1 - bx_)); c = mul(c, .86 + .2 * rr); c = mul(c, .84 + .3 * g1); c = mix(c * .78, c, j); dl = lum(D) / lum(D).mean(); c = mul(c, 1 - (1 - np.clip(dl, .5, 1)) * .35); jj = (x * 8 / 3.0 * 1.0) % 1 if False else (x * 3) % 1; c = mul(c, .55 + .45 * smooth(0, .0012, np.minimum(jj, 1 - jj))); return c, nor_of((j * 5 + g1 * 5).astype(np.float32), .5) * .5 + .5, np.full((h, W), .84), 0
def b_slate(h, m):
    x, y = xy(h); nr = 2; ty = y * nr; iy = np.floor(ty).astype(int); fy = ty % 1; tx = x * 9 + iy * .5; fx = tx % 1; ix = np.floor(tx).astype(int) % 9; r_ = np.random.default_rng(140).random((nr, 9)).astype(np.float32)[iy, ix]; A = iso(load('dirty_concrete', 512, 3.0), h, 105); G = iso(load('worn_mossy_plasterwall', 512, 1.8), h, 106); s = smooth(0, .006, np.minimum(fx, 1 - fx)); c = mix(col(96, 97, 100), col(118, 119, 120), r_); c = mul(c, np.power(np.clip(lum(A) / lum(A).mean(), .7, 1.3), .5)); gl = lum(G) / lum(G).mean(); c = mix(c, col(140, 142, 126), smooth(1.05, 1.3, gl) * .4); c = mul(c, (.4 + .6 * smooth(0, .07, fy)) * (.55 + .45 * s)); return c, nor_of((fy * 5 + s * 2 + nz(h, 500, 40, 107) * 2).astype(np.float32), .5) * .5 + .5, np.full((h, W), .82), 0
def b_tatami(h, m):
    A = load('tatami_mat_borderless', 512, 1.8); O = A[np.ix_((np.arange(h) * A.shape[0] * (.375 / 1.8) / h).astype(int), (np.arange(W) * 4.4444 * A.shape[1] / W).astype(int) % A.shape[1])]; O = O.copy(); c = tone(O, col(184, 170, 122), 1.35, .8); c = mix(c, col(160, 150, 92), smooth(.4, .8, nz(h, 10, 1, 111)) * .35); c = mix(c, col(196, 164, 108), smooth(.55, .8, nz(h, 7, 1, 112)) * .35); c = mul(c, .9 + .2 * nz(h, 60, 30, 113)); return fin(c, O, np.full((h, W), .78), n=nscale(O[..., 3:6], 1.3))
def wood1(h, tgt, seed, k=1.0, id='rough_wood', size=.5, gray=.0, ppm=512):
    A = load(id, ppm, size, rot=True); O = iso(A, h, seed, ov=90); c = tone(O, tgt, k, .9); g = nz(h, 8, 1, seed + 6); l = (lum(O) / lum(O).mean())[..., None]; c = mix(c, col(150, 142, 130) * np.power(l, k), smooth(.4, .8, g) * gray); return c, O
def b_beam(h, m): c, O = wood1(h, col(104, 78, 56), 121, .8, gray=.25, size=1.3); return fin(mul(c, ao(O, .6)), O, np.clip(O[..., 7] * .4 + .42, 0, 1), n=nscale(O[..., 3:6], .8))
def b_whitewood(h, m):
    c, O = wood1(h, col(196, 162, 118), 131, .5, 'fine_grained_wood', .9, .0); H = load('rough_wood', 512, .8, rot=True); Q = iso(H, h, 133, ov=40); c = mul(c, np.power(lum(Q) / lum(Q).mean(), .45)); return fin(c, Q, np.full((h, W), .62), n=nscale(Q[..., 3:6], .45))
def b_granite(h, m):
    A = iso(load('dirty_concrete', 512, 3.0), h, 141); G = iso(load('worn_mossy_plasterwall', 512, 1.8), h, 142); n = noise(h, W, 2200, 80, 143, .4); w = white(h, W, 144); w = (w + np.roll(w, 1, 1) + np.roll(w, 1, 0)) / 3; c = tone(A, col(146, 143, 137), .7, .6); c = mul(c, .78 + .44 * n); c = mul(c, np.where(w > .76, .72, 1)); c = mix(c, col(206, 203, 197), (w < .24) * .45); gl = lum(G) / lum(G).mean(); c = mix(c, col(112, 114, 84), smooth(.95, .6, gl) * .45); return c, nadd(A[..., 3:6], nor_of((n * 5).astype(np.float32), .5)), np.full((h, W), .86), 0
def b_tile(h, m):
    x, y = xy(h); fx = x * 80 % 1; fy = y * 4 % 1; g = np.minimum(np.minimum(fx, 1 - fx), np.minimum(fy, 1 - fy)); j = smooth(.022, .055, g); r_ = np.random.default_rng(130).random((4, 80)).astype(np.float32)[np.floor(y * 4).astype(int), np.floor(x * 80).astype(int)]; r2 = np.random.default_rng(131).random((4, 80, 2)).astype(np.float32)[np.floor(y * 4).astype(int), np.floor(x * 80).astype(int)]; B = iso(load('white_plaster_02', 512, 1.0), h, 151); c = mix(col(226, 230, 226), col(208, 215, 213), r_); c = mul(c, np.power(lum(B) / lum(B).mean(), .35)); c = mix(col(146, 138, 124) * np.ones_like(c), c, j); H = smooth(.02, .09, g) * 5 + (fx - .5) * (r2[..., 0] - .5) * 1.5 + (fy - .5) * (r2[..., 1] - .5) * 1.5; return c, nor_of(H.astype(np.float32), .5) * .5 + .5, .92 - .8 * j, 0
def b_rust(h, m): A = iso(load('rust_coarse_01', 512, 2.2), h, 161); R = iso(load('rusty_metal_02', 512, 1.0), h, 162); c = tone(A, col(110, 66, 42), 1.2, .9); c = mul(c, np.power(np.clip(lum(R) / lum(R).mean(), .3, 2), .35)); return fin(c, A, np.full((h, W), .9))
def b_straw(h, m): A = iso(load('thatch_roof_angled', 512, .54), h, 171, ov=30); c = tone(A, col(188, 158, 100), 1.1, .5); return fin(mul(c, ao(A, .7)), A, np.full((h, W), .95))
def b_paint(h, m):
    B = iso(load('white_plaster_02', 512, 1.0), h, 181); c = mul(col(232, 231, 227) * np.ones((h, W, 1), np.float32), np.power(lum(B) / lum(B).mean(), .4)); c, k = rustmix(c, h, 183, .5, .74); return c, nor_of(nz(h, 200, 4, 184) * 1.0, .5) * .5 + .5, .42 + .4 * k, 0
def b_galva(h, m): B = iso(load('white_plaster_02', 512, 1.0), h, 191); c = mul(col(166, 170, 172) * np.ones((h, W, 1), np.float32), np.power(lum(B) / lum(B).mean(), .8)); c = mul(c, .84 + .3 * nz(h, 500, 6, 192)); c, k = rustmix(c, h, 193, .5, .72); return c, nor_of(nz(h, 300, 6, 194), .4) * .5 + .5, .40 + .4 * k, .5 * (1 - k)
def b_rubber(h, m): n = nz(h, 300, 5, 195); return mix(col(44, 44, 45), col(62, 61, 60), n), nor_of(n * 1.5, .4) * .5 + .5, .74 + .1 * n, 0
BD = os.path.join(OUT, 'bands')
def make(n, h, m):
    c, N, r, me = globals()['b_' + n](h, m); r = np.broadcast_to(np.asarray(r, np.float32), (h, W)); me = np.broadcast_to(np.asarray(me, np.float32), (h, W)); q = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8); os.makedirs(BD, exist_ok=True); np.savez(f'{BD}/{n}.npz', b=q(c), n=q(N), o=q(np.dstack([np.ones((h, W), np.float32), r, me])))
def sheet(B, name):
    R = {k: np.full((W, W, 3), v, np.uint8) for k, v in (('b', 128), ('n', 128), ('o', 200))}; R['n'][..., 2] = 255; R['o'][..., 2] = 0; L = {n: LAY[n] for n, _, _ in B}
    for n, h, m in B:
        D = np.load(f'{BD}/{n}.npz'); y = L[n]['y']; idx = np.arange(-PAD, h + PAD) % h
        for k in 'bno': R[k][y - PAD:y + h + PAD] = D[k][idx]
    for k, f in (('b', 'base'), ('n', 'normal'), ('o', 'orm')): im = Image.fromarray(R[k]); (im if k == 'b' else im.resize((W // 2, W // 2) if k == 'n' else (W // 4, W // 4), Image.BOX)).save(f'{OUT}/{name}_{f}.png', compress_level=1)
if __name__ == '__main__':
    import time
    w = sys.argv[1:]
    for n, h, m in S1 + S2:
        if (not w and True) or n in w or not os.path.exists(f'{BD}/{n}.npz'): t = time.time(); make(n, h, m); _c.clear(); print(n, round(time.time() - t, 1), flush=True)
    sheet(S1, 'arch'); sheet(S2, 'arch2'); print('arch ok')
