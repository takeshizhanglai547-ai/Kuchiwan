"""小物用の材質帯。CC0の写真材質を1枚(2048×3072, 横4m周期)に並べる。帯の名前は trim.py と同じなので kit の band 指定がそのまま使える → prop_base/normal/orm.png"""
import os, json, numpy as np
from PIL import Image
from common import *
PH = os.environ.get('BASOU_CC0', '/tmp/claude-0/s/591176821164/scratchpad/cc0/ph'); W, HT, PER, PAD = 2048, 3072, 4.0, 4; PX = W / PER
# 名前: 高さm
B_ = dict(concrete=.5, cblock=.6, granite=.5, beam=.25, whitewood=.25, straw=.25, rust=.25, galva=.25, paint=.25, tin=.4, wplank=.4, ashlar=.6, yakisugi=.3, tatami=.125, rubber=.1, tile=.125, plaster=.2, bamboo=.12, oldpaint=.2)
def grid():
    y = 0; o = {}
    for n, m in B_.items(): h = int(round(m * PX)); o[n] = dict(y=y + PAD, h=h, m=m, W=HT); y += h + 2 * PAD
    assert y <= HT, y; o['kawara'] = o['slate'] = o['tile']; o['shitami'] = o['yakisugi']; o['siding'] = o['plaster']; return o
LAY = grid()
def tex(n, k):
    import glob; f = glob.glob(f'{PH}/{n}/{n}_{k}_1k.*') or glob.glob(f'{PH}/{n}/*{k}*'); return np.asarray(Image.open(f[0]).convert('RGB')).astype('f4')
def band(n, h, rep=2, rot=False, y0=0):
    """写真材質から横に周期、縦は上下をなじませた帯を切る → 色, 法線, ORM"""
    out = []; S = W // rep
    for k in ('diff', 'nor_gl', 'arm'):
        try: a = tex(n, k)
        except IndexError: a = np.zeros((1024, 1024, 3), 'f4') + np.array([255, 200, 0] if k == 'arm' else [128, 128, 255], 'f4')
        if rot:
            a = np.rot90(a)
            if k == 'nor_gl': a = np.stack([255 - a[..., 1], a[..., 0], a[..., 2]], -1)
        a = np.asarray(Image.fromarray(a.astype('u1')).resize((S, S), Image.LANCZOS)).astype('f4'); a = np.tile(a, (3, rep, 1)); m = min(24, h // 6); b = a[y0:y0 + h].copy(); c = a[y0 + h:y0 + h + m]; t = np.linspace(1, 0, m)[:, None, None]; b[:m] = b[:m] * (1 - t) + c * t; out.append(b[:h])
    return out
def grade(c, mean, con=1.0, sat=1.0): g = c.mean(-1, keepdims=True); c = g + (c - g) * sat; m = c.mean((0, 1)); return (c - m) * con * (np.array(mean).mean() / max(m.mean(), 1)) + np.array(mean, 'f4')
def orm(h, r, m=0, ao=255): return np.zeros((h, W, 3), 'f4') + np.array([ao, r * 255, m * 255], 'f4')
def joints(h, cols, rows, jw):
    y, x = np.mgrid[0:h, 0:W].astype('f4'); fx = (x / W * cols) % 1; fy = (y / h * rows) % 1; pw, ph = W / cols, h / rows; dx = np.minimum(fx, 1 - fx) * pw; dy = np.minimum(fy, 1 - fy) * ph; return np.minimum(dx, dy), (x / W * cols).astype(int), (y / h * rows).astype(int)
def nor_from(H, k=1.0): dx = np.roll(H, -1, 1) - np.roll(H, 1, 1); dy = np.roll(H, -1, 0) - np.roll(H, 1, 0); n = np.stack([-dx * k, dy * k, np.ones_like(H)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); return n * 127.5 + 127.5
def nmix(a, b): return np.clip(a + b - 128, 0, 255)
def main():
    A = np.zeros((HT, W, 3), 'f4') + 120; N = np.zeros((HT, W, 3), 'f4') + [128, 128, 255]; R = np.zeros((HT, W, 3), 'f4') + [255, 200, 0]; r = np.random.default_rng(4)
    def put(n, c, nn, o):
        b = LAY[n]; y, h = b['y'], b['h']
        for D, s in ((A, c), (N, nn), (R, o)): D[y:y + h] = s[:h]; D[y - PAD:y] = D[y]; D[y + h:y + h + PAD] = D[y + h - 1]
    H = lambda n: LAY[n]['h']
    c, n, o = band('dirty_concrete', H('concrete')); m = band('grey_plaster', H('concrete'))[0]; c = grade(c, (152, 150, 143), .75, .7) * (.72 + .28 * m / m.mean()); put('concrete', c, n, o)
    # ブロック塀: 390×190の空洞ブロック3段
    h = H('cblock'); c, n, o = band('granular_concrete', h, 4); d, cx, cy = joints(h, 10, 3, 5); v = r.random((3, 10))[cy % 3, cx % 10]; c = grade(c, (146, 145, 140), 1.35, .4) * (.90 + .2 * v)[..., None]; j = smooth(2.2, 4.5, d); c = c * (.74 + .26 * j)[..., None]; m = band('worn_mossy_plasterwall', h)[0]; c = c * (.55 + .45 * np.clip(m / m.mean(), .4, 1.25)); hj = smooth(1, 6, d) * 5; put('cblock', c, nmix(n, nor_from(hj, .55)), orm(h, .93))
    h = H('granite'); c, n, o = band('granular_concrete', h, 4); m, mn, _ = band('worn_mossy_plasterwall', h); q = band('lichen_rock', h)[0].mean(-1); q = smooth(np.percentile(q, 82), np.percentile(q, 96), q); c = grade(c, (134, 133, 128), 1.7, .5) * (.60 + .40 * np.clip(m / m.mean(), .45, 1.3)); c = mix(c, np.array([168, 172, 156.]), q * .45); put('granite', c, nmix(n, (mn - 128) * .8 + 128), orm(h, .92))
    c, n, o = band('rough_wood', H('beam'), 2, True, 300); put('beam', grade(c, (96, 76, 60), .95, 1.2), n, orm(H('beam'), .86)); c, n, o = band('rough_wood', H('whitewood'), 2, True, 560); put('whitewood', grade(c, (170, 148, 120), .62, 1.3), n, orm(H('whitewood'), .84))
    c, n, o = band('thatch_roof_angled', H('straw'), 4, True); put('straw', grade(c, (172, 150, 108), 1.35, .62), n, orm(H('straw'), .95))
    c, n, o = band('rusty_metal_04', H('rust'), 2); g = grade(c, (112, 72, 50), .8, .9); put('rust', g, n, orm(H('rust'), .9, .1))
    h = H('galva'); c, n, o = band('white_plaster_02', h); q = band('rusty_metal_02', h)[0]; k = smooth(70, 150, q[..., 0] - q[..., 2]) * smooth(.62, .85, noise(h, W, 5, 2, 9)) * .7; c = grade(c, (158, 162, 164), 1.3, .2) * (.9 + .16 * noise(h, W, 160, 20, 3))[..., None]; c = mix(c, np.array([124, 88, 62.]), k * .75); o = orm(h, .46, .65); o[..., 1] += k * 90; o[..., 2] *= 1 - k; put('galva', c, n * .5 + np.array([128, 128, 255.]) * .5, o)
    # 塗装: 色は頂点色で掛ける。白地+薄い汚れ+縁から出た錆の点
    for nm, t0, t1 in (('paint', .74, .86), ('oldpaint', .48, .66)):
        h = H(nm); c = band('white_plaster_02', h)[0]; q = band('rusty_metal_02', h)[0]; k = smooth(85, 140, q[..., 0] - q[..., 2]) * smooth(t0, t1, noise(h, W, 9, 2, 12)); st = noise(h, W, 90, 2, 14); g = grade(c, (232, 231, 227), .8, .3) * (.90 + .13 * st)[..., None]; g = mix(g, np.array([118, 74, 48.]), k * .85); hh = -k * 2.5; o = orm(h, .40); o[..., 1] += k * 120 + (st - .5) * 40; put(nm, g, nor_from(hh, .5), o)
    c, n, o = band('worn_corrugated_iron', H('tin')); put('tin', grade(c, (146, 148, 147), 1.0, .8), n, orm(H('tin'), .55, .4)); c, n, o = band('hinoki_planks', H('wplank')); put('wplank', grade(c, (166, 138, 104), 1.0, .8), n, orm(H('wplank'), .8)); c, n, o = band('japanese_stone_wall', H('ashlar')); put('ashlar', grade(c, (128, 127, 121), 1.0, .6), n, o); c, n, o = band('wood_trunk_wall', H('yakisugi')); put('yakisugi', grade(c, (70, 58, 50), .9, .7), n, orm(H('yakisugi'), .9)); c, n, o = band('tatami_mat_borderless', H('tatami'), 4); put('tatami', grade(c, (168, 160, 98), .8, 1.0), n, orm(H('tatami'), .9))
    h = H('rubber'); c, n, o = band('granular_concrete', h, 8); put('rubber', grade(c, (44, 44, 45), .5, .1), n * .4 + np.array([128, 128, 255.]) * .6, orm(h, .82)); h = H('tile'); d, cx, cy = joints(h, 80, 2, 2); j = smooth(.6, 1.6, d); v = r.random((2, 80))[cy % 2, cx % 80]; put('tile', (np.array([226, 228, 224.]) * (.93 + .08 * v)[..., None]) * (.7 + .3 * j)[..., None], nor_from(j * 2, .4), orm(h, .22)); c, n, o = band('plastered_wall', H('plaster')); put('plaster', grade(c, (214, 208, 196), .9, .7), n, orm(H('plaster'), .92))
    h = H('bamboo'); im = np.asarray(Image.open(OUT + '/bark_base.png').convert('RGB')).astype('f4'); im = np.rot90(im[:, 5 * 256 + 4:6 * 256 - 4]); im = np.asarray(Image.fromarray(im.astype('u1').copy()).resize((W // 2, h), Image.LANCZOS)).astype('f4'); put('bamboo', grade(np.tile(im, (1, 2, 1)), (176, 156, 106), .8, .5), np.zeros((h, W, 3)) + [128, 128, 255], orm(h, .5))
    for a, f in ((A, 'prop_base'), (N, 'prop_normal'), (R, 'prop_orm')): Image.fromarray(np.clip(a, 0, 255).astype('u1')).save(f'{OUT}/{f}.png')
    json.dump({k: {q: v[q] for q in v} for k, v in LAY.items()}, open(OUT + '/prop.json', 'w'))
if __name__ == '__main__': main()
