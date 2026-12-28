"""葉・草・花のカードアトラス leaf_base.png(2048×2304, RGBA) / leaf_n.png(法線) と、樹皮 bark_base.png / bark_n.png。
CC0の写真の葉(docs/CREDITS_CC0.md)を1枚ずつ切り出し、小枝に立体的に付けて真上から Cycles で焼く。針葉・花穂は形から作る。
  python leaf.py cell [名前,…]  → OUT/cell_*.png を焼く    python leaf.py pack → アトラスに詰める    python leaf.py bark"""
import sys, os, math, json, numpy as np
from common import *
from PIL import Image, ImageDraw, ImageFilter
PHD = os.environ.get('BASOU_CC0', '/tmp/claude-0/s/591176821164/scratchpad/cc0/ph'); SRC = os.environ.get('BASOU_LEAFSRC', '/tmp/claude-0/s/591176821164/scratchpad/A3/leafsrc'); SZ, SH = 2048, 2304
# 名前: (x, y, w, h) px。512角=枝先、縦長=草
CELL = {}
for i, n in enumerate(['broad_a', 'broad_b', 'momiji', 'kaki', 'sakura', 'sugi', 'hinoki', 'matsu', 'take', 'hedge', 'shrub']): CELL[n] = ((i % 4) * 512, (i // 4) * 512, 512, 512)
for i, n in enumerate(['cabbage', 'daikon']): CELL[n] = (1536 + i * 256, 1024, 256, 512)
for i, n in enumerate(['fern', 'reed', 'susuki', 'rice', 'cosmos', 'higan']): CELL[n] = (i * 256, 1536, 256, 512)
for i, n in enumerate(['wild_a', 'wild_b', 'grass_a', 'grass_b']): CELL[n] = (1536 + (i % 2) * 256, 1536 + (i // 2) * 256, 256, 256)
for i, n in enumerate(['hiru', 'mugi', 'clover', 'ooba', 'enoko', 'suge', 'litter', 'needles']): CELL[n] = (i * 256, 2048, 256, 256)     # 野の草・浜の草・林床。veg.js の CELLS と同じ並び
# 小物用の小さなアトラス pleaf(1024²): 鉢花・松の枝棚・わかめ・藁の房・漁網・干物
PCELL = {n: ((i % 4) * 256, (i // 4) * 256, 256, 256) for i, n in enumerate(['p_mari', 'p_geran', 'p_pansy', 'p_pine', 'p_wakame', 'p_straw', 'p_net', 'p_fish', 'p_squid', 'p_asagao', 'p_shiso', 'p_float'])}
RECT = {k: (x / SZ, y / SH, w / SZ, h / SH) for k, (x, y, w, h) in CELL.items()}
BARKS = ['sugi', 'matsu', 'keyaki', 'sakura', 'kaki', 'take', 'dead', 'hinoki']   # 縦列。vは繰り返せる
BARK = {n: (i / 8, 1 / 8) for i, n in enumerate(BARKS)}
# ---- 葉の切り出し: 名前: (画像, 付け根xy, 先端xy, 幅/長さ)
LV = {
 'ser1': ('shrub_01__Diffuse', (.59, .385), (.565, .0), .66), 'ser2': ('shrub_01__Diffuse', (.36, .775), (.335, .405), .74), 'ser3': ('shrub_01__Diffuse', (.815, .74), (.855, .385), .62), 'ser4': ('shrub_01__Diffuse', (.822, .335), (.785, .12), .64), 'serY': ('shrub_01__Diffuse', (.155, .905), (.13, .585), .72),
 'ov1': ('tree_small_02__leaves_diff', (.19, .215), (.02, .27), .50), 'ov2': ('tree_small_02__leaves_diff', (.665, .225), (.55, .165), .62), 'ov3': ('tree_small_02__leaves_diff', (.42, .455), (.235, .455), .52), 'ov4': ('tree_small_02__leaves_diff', (.445, .92), (.285, .945), .54), 'ov5': ('tree_small_02__leaves_diff', (.70, .285), (.83, .18), .55), 'ov6': ('tree_small_02__leaves_diff', (.425, .81), (.265, .805), .52),
 'el1': ('island_tree_01__leaves_diff', (.095, .405), (.085, .015), .34), 'el2': ('island_tree_01__leaves_diff', (.275, .395), (.265, .02), .46), 'el3': ('island_tree_01__leaves_diff', (.595, .365), (.595, .045), .44), 'el4': ('island_tree_01__leaves_diff', (.315, .995), (.275, .575), .33), 'el5': ('island_tree_01__leaves_diff', (.755, .415), (.705, .015), .34), 'el6': ('island_tree_01__leaves_diff', (.09, .97), (.075, .625), .48),
 'lan1': ('shrub_02__Diffuse', (.575, .845), (.563, .315), .19), 'lan2': ('shrub_02__Diffuse', (.775, .825), (.685, .405), .17), 'lan3': ('shrub_02__Diffuse', (.93, .82), (.825, .37), .16), 'lan4': ('shrub_02__Diffuse', (.265, .85), (.235, .295), .235),
 'dock1': ('weed_plant_02__Diffuse', (.655, .625), (.145, .71), .50), 'dock2': ('weed_plant_02__Diffuse', (.90, .88), (.34, .955), .36), 'dockY': ('weed_plant_02__Diffuse', (.122, .14), (.135, .58), .50),
 'pin1': ('flower_gazania__Diffuse', (.03, .59), (.545, .375), .36), 'pin2': ('flower_gazania__Diffuse', (.74, .665), (.28, .615), .33), 'dan1': ('dandelion_01__Diffuse', (.14, .925), (.095, .215), .20), 'dan2': ('dandelion_01__Diffuse', (.95, .945), (.305, .90), .27), 'dan3': ('dandelion_01__Diffuse', (.50, .765), (.965, .80), .30),
 'fern1': ('fern_02__Diffuse', (.165, .95), (.18, .105), .17), 'fern2': ('fern_02__Diffuse', (.40, .77), (.373, .02), .20), 'fern3': ('fern_02__Diffuse', (.79, .90), (.775, .10), .17), 'fern4': ('fern_02__Diffuse', (.57, .97), (.57, .505), .27),
 'gr1': ('grass_medium_02__Diffuse', (.045, .965), (.17, .015), .13), 'gr2': ('grass_medium_02__Diffuse', (.15, .80), (.30, .16), .26), 'gr3': ('grass_medium_02__Diffuse', (.37, .725), (.375, .225), .16), 'gr4': ('grass_medium_02__Diffuse', (.69, .895), (.70, .165), .10), 'gr5': ('grass_medium_02__Diffuse', (.95, .995), (.935, .10), .10), 'grD': ('grass_medium_02__dry_diff', (.95, .995), (.935, .10), .10), 'grD2': ('grass_medium_02__dry_diff', (.37, .725), (.375, .225), .16),
 'petP': ('flower_gazania__Diffuse', (.17, .036), (.02, .042), .26), 'petO': ('flower_ursinia__Diffuse', (.29, .80), (.29, .65), .26),
 'sor1': ('shrub_sorrel_01__Diffuse', (.645, .565), (.62, .425), .74), 'sor2': ('shrub_sorrel_01__Diffuse', (.61, .60), (.465, .60), .72), 'sor3': ('shrub_sorrel_01__Diffuse', (.665, .625), (.79, .70), .62),
 'dFl': ('dandelion_01__Diffuse', (.685, .25), (.685, .015), .95), 'dFl2': ('dandelion_01__Diffuse', (.905, .24), (.905, .015), .85), 'uFl': ('flower_ursinia__Diffuse', (.625, .49), (.625, .22), 1.12), 'seed1': ('grass_medium_01__dry_diff', (.86, .20), (.865, .015), .42), 'seed2': ('grass_medium_01__dry_diff', (.945, .26), (.945, .01), .30),
}
_c = {}
def im_(n):
    if n not in _c:
        a = np.asarray(Image.open(f'{SRC}/{n}.jpg').convert('RGB')).astype('f4'); al = n.replace('dry_diff', 'Alpha').replace('leaves_diff', 'leaves_alpha').replace('Diffuse', 'Alpha'); m = np.asarray(Image.open(f'{SRC}/{al}.jpg').convert('L').resize(a.shape[1::-1])).astype('f4'); _c[n] = np.dstack([a, m])
    return _c[n]
def cut(name, w=256, h=512):
    """葉1枚を 付け根=下中央、先端=上中央 に正規化。孤立した切れ端は落とす"""
    from scipy import ndimage as nd
    f, b, t, k = LV[name]; A = im_(f); S = A.shape[0]; b, t = np.array(b) * S, np.array(t) * S; d = t - b; L = np.hypot(*d); d /= L; s = np.array([-d[1], d[0]]); W = k * L * 1.06
    v, u = np.mgrid[0:h, 0:w]; v = 1.02 - (v + .5) / h * 1.04; u = (u + .5) / w - .5; P = b[:, None, None] + d[:, None, None] * L * v + s[:, None, None] * W * u
    o = np.stack([nd.map_coordinates(A[..., i], [P[1], P[0]], order=1, mode='constant') for i in range(4)], -1); m = o[..., 3] > 110
    l, n = nd.label(nd.binary_opening(m, structure=np.hypot(*np.mgrid[-13:14, -13:14]) <= 13.2) if name.startswith('ov') else nd.binary_opening(m, iterations=2) if not name.startswith(('fern', 'seed', 'gr', 'dFl')) else m)
    if n > 1 and not name.startswith(('seed', 'fern', 'dFl')): z = nd.sum(np.ones_like(l), l, range(1, n + 1)); q = nd.binary_dilation(l == 1 + int(np.argmax(z)), iterations=3 if not name.startswith('ov') else 2); o[..., 3] *= q
    return bleed(o)
def bleed(o, th=100):
    from scipy import ndimage as nd
    m = o[..., 3] > th
    if m.any(): i = nd.distance_transform_edt(~m, return_distances=False, return_indices=True); o[..., :3] = o[..., :3][i[0], i[1]]
    return o
def lum(o, tint, sat=1.0, gain=1.0, keep=.75):
    """写真の濃淡を残して色味だけ寄せる"""
    g = o[..., :3].mean(-1, keepdims=True); m = max(1, g[o[..., 3] > 100].mean() if (o[..., 3] > 100).any() else 1); t = np.array(tint, 'f4'); c = o[..., :3] / m * 0 + (g / m) ** keep * t; o[..., :3] = np.clip((c * sat + o[..., :3] * (1 - sat)) * gain, 0, 255); return o
def maple(w=512, h=512):
    """モミジ葉: 7裂・重鋸歯。表面の濃淡は写真の葉から"""
    S = 4; I = Image.new('L', (w * 2, h * 2)); D = ImageDraw.Draw(I); C = np.array([w, h * 1.42]); V = Image.new('L', (w * 2, h * 2)); DV = ImageDraw.Draw(V); lob = [(-2.35, .42), (-1.55, .70), (-.80, .92), (0, 1.0), (.80, .92), (1.55, .70), (2.35, .42)]; R_ = h * 1.30
    pts = []
    for i, (a, r) in enumerate(lob):
        tip = np.array([math.sin(a), -math.cos(a)]); s = np.array([-tip[1], tip[0]]); L = r * R_; n = 16; hw = L * .165; l, q = [], []
        for j in range(n + 1): t = j / n; e = hw * math.sin(min(1, t * 1.15 + .12) * PI_) ** .8 * (1 - t * .25) * (1 + .13 * (1 if j % 2 else -1)); e = max(e, 1); l.append(C + tip * L * t - s * e); q.append(C + tip * L * t + s * e)
        q[-1] = l[-1] = C + tip * L; D.polygon([tuple(p) for p in l + q[::-1]], fill=255); DV.line([tuple(C), tuple(C + tip * L * .96)], fill=200, width=5); 
        for j in range(3, 14, 2): p = C + tip * L * j / n; [DV.line([tuple(p), tuple(p + (tip * .8 + s * z) * hw * .9)], fill=100, width=3) for z in (1, -1)]
    D.line([tuple(C), (w, h * 2)], fill=255, width=9); a = np.asarray(I.resize((w, h), Image.LANCZOS)).astype('f4'); v = np.asarray(V.filter(ImageFilter.GaussianBlur(1.5)).resize((w, h), Image.LANCZOS)).astype('f4') / 255
    t = cut('ser2', w, h)[..., :3]; g = t.mean(-1); g = g / g.mean(); g = np.asarray(Image.fromarray(np.uint8(np.clip(g * 128, 0, 255))).resize((w, h))).astype('f4') / 128; c = np.array([112, 142, 52.])[None, None] * (.8 + .2 * g[..., None]) * (1 + .5 * v[..., None]); return np.dstack([np.clip(c, 0, 255), a])
def cabbage_(w=256, h=512):
    """キャベツ外葉: 青みの葉に白い太い葉脈、縁は波打つ"""
    x, y = np.meshgrid((np.arange(w) + .5) / w * 2 - 1, 1 - (np.arange(h) + .5) / h); th = np.arctan2(x, y - .02); r = np.hypot(x * .5, y - .5) * 2; e = .93 + .035 * np.sin(np.arctan2(x, y - .5) * 11) + .02 * np.sin(np.arctan2(x, y - .5) * 23 + 1); wd = np.sqrt(np.clip(1 - ((y - .56) / .44) ** 2, 0, 1)) * e * (1); wd = np.where(y < .2, np.maximum(wd, .16), wd); a = smooth(.03, -.01, np.abs(x) - wd * .96) * (y > .01) * (y < .985)
    ve = np.exp(-(np.abs(x) / (.075 * (1.05 - y))) ** 2); 
    for i in range(7): 
        for s in (1, -1): y0 = .10 + i * .11; k = y0 + np.abs(x) * (.62 - .03 * i) + .05 * np.sin(np.abs(x) * 5 + i); ve = np.maximum(ve, np.exp(-((y - k) / (.012 + .010 * (1 - np.abs(x)))) ** 2) * (x * s > 0) * smooth(1.0, .5, np.abs(x)) * .85)
    fn = np.abs(noise(h, w, 22, 40, 3) - .5); fv = smooth(.03, 0, fn) * .28; n = noise(h, w, 5, 8, 4); c = mix(mix(col(86, 122, 84), col(128, 158, 112), n), col(196, 212, 176), np.clip(ve * .9 + fv, 0, 1)); c = mix(c, col(150, 172, 120), smooth(.75, 1, r) * .35); return np.dstack([c * 255, a * 255])
PI_ = math.pi
# ---- 小さな3D場面
class Scene:
    def __init__(s, seed): s.B = {}; s.r = np.random.default_rng(seed)
    def add(s, tex, P, U, F, C): s.B.setdefault(tex, []).append((np.asarray(P, 'f4'), np.asarray(U, 'f4'), np.asarray(F), np.broadcast_to(np.asarray(C, 'f4'), (len(P), 3))))
    def leaf(s, tex, o, d, n, L, k=None, fold=.25, curl=.25, c=(1, 1, 1), seg=5, twist=0):
        """付け根o・先端方向d・面の向きn・長さL。中肋で谷折り、先端は垂れる"""
        o, d, n = np.array(o, float), unit(d), np.array(n, float); w = np.cross(d, n); w = unit(w if np.linalg.norm(w) > 1e-3 else np.cross(d, [.3, .1, 1])); n = np.cross(w, d); W = L * (LV[tex][3] if k is None and tex in LV else (k or .5)) * 1.06; P = []; U = []; F = []
        for i in range(seg + 1):
            t = i / seg; a = curl * t * t; q = o + d * L * (t - .25 * a * a) - n * L * a * .5; ww = w * math.cos(twist * t) + n * math.sin(twist * t); nn = np.cross(ww, d)
            for j, x in enumerate((-.5, 0, .5)): P.append(q + ww * W * x + nn * abs(x) * W * fold); U.append((.5 + x, (t * 1.0 + .0192) / 1.04))
        for i in range(seg):
            for j in (0, 1): a = i * 3 + j; F.append((a, a + 1, a + 4, a + 3))
        s.add(tex, P, U, F, c)
    def stick(s, P, r0, r1, c, n=5, tex='_plain'):
        P = np.asarray(P, float); m = len(P); V = []; F = []; up = np.array([.12, .33, .94])
        for i in range(m):
            t = unit(P[min(i + 1, m - 1)] - P[max(i - 1, 0)]); a = unit(np.cross(up, t)); b = np.cross(t, a); r = r0 + (r1 - r0) * i / (m - 1)
            for k in range(n): q = 2 * PI_ * k / n; V.append(P[i] + (a * math.cos(q) + b * math.sin(q)) * r)
        for i in range(m - 1):
            for k in range(n): F.append((i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k))
        s.add(tex, V, np.zeros((len(V), 2)), F, c)
    def needle(s, o, d, L, w, c, c2=None):
        o, d = np.array(o, float), unit(d); a = unit(np.cross(d, s.r.normal(0, 1, 3))) * w / 2; P = [o - a, o + a, o + d * L * .7 + a * .7, o + d * L, o + d * L * .7 - a * .7]; C = np.array([c, c, c2 or c, c2 or c, c2 or c]); s.add('_plain', P, np.zeros((5, 2)), [(0, 1, 2, 3), (0, 3, 4, 4)], C)
def unit(v): v = np.asarray(v, float); return v / (np.linalg.norm(v) + 1e-12)
def curve(o, d, L, n=6, bend=(0, 0, 0), wob=0, r=None):
    P = [np.array(o, float)]; d = unit(d)
    for i in range(n): d = unit(d + np.array(bend) / n + (r.normal(0, wob, 3) if r is not None and wob else 0)); P.append(P[-1] + d * L / n)
    return np.array(P)
WOOD = (.20, .14, .09)
def jit(r, k=.1, warm=0): v = 1 + r.normal(0, k); return (v * (1 + warm * r.random()), v, v * (1 - .3 * warm * r.random()))
def rnd_n(r, k=.45): return unit(np.array([0, .12, 1]) + r.normal(0, k, 3))
def spray(s, leaves, L, step, sub=5, spread=.75, sublen=.8, cj=.12, warm=.0, tint=(1, 1, 1), droop=.25, tipk=1.0, k=None, base=-1.0, wood=WOOD):
    """互生の葉をつけた小枝"""
    r = s.r; M = curve((0, base, -.1), (0, 1, .05), .88 - L * .5 - base, 10, (.12, 0, .1), .06, r); s.stick(M, .017, .006, wood); T = [(M, .30)]
    for i in range(sub):
        t = .10 + .74 * i / max(1, sub - 1); p = M[int(t * 10)]; sg = 1 if i % 2 else -1; a = spread * (1.12 - .45 * t) + r.normal(0, .08); l = sublen * (1 - .42 * abs(t - .38)) * r.uniform(.88, 1.1); l = min(l, (.90 - L * .4 - p[1]) / max(.3, math.cos(a)), (.97 - L * .5 - abs(p[0])) / max(.3, abs(math.sin(a)))); B = curve(p, (sg * math.sin(a), math.cos(a), r.uniform(-.12, .25)), l, 7, (0, .15, -.1), .06, r); s.stick(B, .010, .004, wood); T.append((B, .06))
        if l > .55: 
            for qi, q in enumerate((.28, .45, .62, .8)): p2 = B[int(q * 7)]; sg2 = 1 if qi % 2 else -1; a2 = math.atan2(*(B[-1] - B[0])[:2]) + sg2 * r.uniform(.5, .8); B2 = curve(p2, (math.sin(a2), math.cos(a2), r.uniform(-.2, .3)), l * r.uniform(.32, .5), 4, (0, 0, -.1), .05, r); s.stick(B2, .006, .003, wood); T.append((B2, .05))
    for B, t0 in T:
        l = np.linalg.norm(np.diff(B, axis=0), axis=1).sum(); n = max(2, int(l * (1 - t0) / step))
        for i in range(n + 1):
            t = t0 + (1 - t0) * i / n; f = t * (len(B) - 1); j = min(int(f), len(B) - 2); p = B[j] + (B[j + 1] - B[j]) * (f - j); d = unit(B[j + 1] - B[j]); sd = np.array([d[1], -d[0], 0]) * (1 if i % 2 else -1); a = 0 if i == n else r.uniform(.75, 1.1); nn = rnd_n(r); dd = d * math.cos(a) + sd * math.sin(a) + np.array([0, -droop * r.random(), r.uniform(-.3, .25)]); z = L * r.uniform(.72, 1.1) * (tipk if i == n else 1); q = jit(r, cj, warm); s.leaf(leaves[int(r.integers(len(leaves)))], p, dd, nn, z, k=k, fold=r.uniform(.1, .35), curl=r.uniform(0, .6), c=[q[m] * tint[m] for m in range(3)])
def fit(p, a, l, m): return min(l, (1 - m - p[1]) / max(.3, math.cos(a)), (1 - m - abs(p[0])) / max(.3, abs(math.sin(a))))
def c_broad_a(s): spray(s, ['ser1', 'ser2', 'ser3', 'ser4', 'ser1', 'ser2'], .155, .062, 10, .88, .90, .20, .16, (.54, .60, .42))
def c_broad_b(s): spray(s, ['el1', 'el2', 'el3', 'el4', 'el6'], .185, .062, 10, .9, .88, .20, .12, (.80, .92, .72), .3)
def c_kaki(s): spray(s, ['el2', 'el3', 'el6', 'el2'], .27, .10, 8, .95, .84, .18, .25, (1.0, 1.05, .85), .45, k=.55)
def c_momiji(s):
    r = s.r; M = curve((0, -1, 0), (0, 1, 0), 1.6, 8, (0, 0, .1), .08, r); s.stick(M, .014, .005, (.25, .12, .08)); T = [M]
    for i in range(11):
        t = .12 + .76 * i / 10; p = M[int(t * 8)]; sg = 1 if i % 2 else -1; a = r.uniform(.7, 1.1); l = fit(p, a, r.uniform(.6, .95) * (1.1 - .4 * t), .12); B = curve(p, (sg * math.sin(a), math.cos(a), r.uniform(-.1, .1)), l, 7, (0, -.1, 0), .07, r); s.stick(B, .007, .003, (.25, .12, .08)); T.append(B)
        for q in (2, 4): a2 = math.atan2(*(B[-1] - B[0])[:2]) + (1 if q == 2 else -1) * r.uniform(.45, .8); B2 = curve(B[q], (math.sin(a2), math.cos(a2), r.uniform(-.2, .2)), l * .45, 4, (0, -.1, 0), .06, r); s.stick(B2, .004, .002, (.25, .12, .08)); T.append(B2)
    for B in T:
        for i in range(1, len(B)):
            for k in (1, -1):
                d = unit(B[i] - B[i - 1]); a = k * r.uniform(.5, 1.2); dd = np.array([d[0] * math.cos(a) + d[1] * math.sin(a), d[1] * math.cos(a) - d[0] * math.sin(a), 0]) + np.array([0, -.35, r.uniform(-.1, .2)]); z = r.uniform(.135, .20); h = r.random(); c = (1.0, .95, .8) if h < .72 else (1.35, .92, .6) if h < .9 else (1.7, .68, .5); v = 1 + r.normal(0, .17); s.leaf('_maple', B[i], dd, rnd_n(r, .3), z, k=.94, fold=.06, curl=r.uniform(.1, .6), c=[x * v * .8 for x in c])
def c_hedge(s):
    r = s.r
    for i in range(1150): z = r.uniform(-.7, .2); p = np.array([*r.uniform(-1.0, 1.0, 2), z]); a = r.uniform(0, 2 * PI_); q = (.55 + .45 * (z + .7) / .9) * (1 + r.normal(0, .16)); y = r.random() < .16; d = np.array([math.cos(a), math.sin(a) * .8 + .25, r.uniform(-.1, .5)]); L_ = r.uniform(.10, .15); p = np.clip(p, -.97 + L_ * .0, .97) - d * L_ * .5; s.leaf(['ov1', 'ov3', 'ov4', 'ov6', 'el3'][int(r.integers(5))], p * [.93, .93, 1], d, rnd_n(r, .55), L_, fold=.2, curl=.3, c=(q * (1.15 if y else .72), q * (1.15 if y else .85), q * (.5 if y else .55)))
def c_shrub(s): spray(s, ['ov1', 'ov2', 'ov3', 'ov4', 'ov5', 'ov6'], .155, .058, 10, .9, .88, .18, .12, (.92, 1.0, .72), .1)
def c_sakura(s):
    r = s.r; M = curve((0, -1, 0), (0, 1, 0), 1.72, 9, (0, 0, .1), .07, r); s.stick(M, .019, .007, (.13, .08, .07)); T = [M[2:]]
    for i in range(11):
        t = .05 + .82 * i / 10; p = M[int(t * 9)]; sg = 1 if i % 2 else -1; a = r.uniform(.6, 1.0); l = fit(p, a, r.uniform(.65, 1.0) * (1.1 - .45 * t), .12); B = curve(p, (sg * math.sin(a), math.cos(a), r.uniform(-.1, .2)), l, 9, (0, .1, 0), .07, r); s.stick(B, .010, .004, (.13, .08, .07)); T.append(B[1:])
        for q in (3, 6): a2 = math.atan2(*(B[-1] - B[0])[:2]) + (1 if q == 3 else -1) * r.uniform(.45, .8); B2 = curve(B[q], (math.sin(a2), math.cos(a2), r.uniform(-.2, .2)), l * .38, 4, (0, .1, 0), .06, r); s.stick(B2, .005, .003, (.13, .08, .07)); T.append(B2[1:])
    for B in T:
        for q in B:
            for _ in range(r.integers(5, 8)):
                v = unit(r.normal(0, 1, 3) + np.array([0, .1, .55])); o = q + v * r.uniform(.03, .095); s.stick([q, (q + o) / 2 + [0, .01, 0], o], .0025, .0018, (.35, .30, .12), 3); f = unit(v + np.array([0, -.15, .5]) + r.normal(0, .25, 3)); a = unit(np.cross(f, [.3, .9, .2])); b = np.cross(f, a); c0 = r.uniform(.94, 1.06); z = r.uniform(.042, .054); pk = r.uniform(.86, .97)
                for k in range(5): an = k * 2 * PI_ / 5 + _; d = a * math.cos(an) + b * math.sin(an); s.leaf('_petal', o + d * .006, d + f * .28, f, z, k=.92, fold=.12, curl=-.15, c=(1.02 * c0, pk * c0, (pk + .035) * c0), seg=3)
                for k in range(6): an = k * 1.05; s.needle(o, f + (a * math.cos(an) + b * math.sin(an)) * .5, .020, .003, (.75, .35, .30), (.9, .75, .3))
        if r.random() < .5: s.leaf('ser4', B[-1], B[-1] - B[-2], rnd_n(r), .16, c=(.95, .55, .35))
def cord(s, P, r0, c0, c1, L, step, w, lay=.55, fl=1.0):
    """針葉が螺旋に密生したひも状の小枝(杉)"""
    r = s.r; P = np.asarray(P); s.stick(P, r0 * .45, r0 * .25, tuple(v * .5 for v in c0), 4); l = np.linalg.norm(np.diff(P, axis=0), axis=1).sum(); n = int(l / step); m = len(P) - 1
    for i in range(n):
        t = i / n; f = t * m; j = min(int(f), m - 1); p = P[j] + (P[j + 1] - P[j]) * (f - j); d = unit(P[j + 1] - P[j]); a = unit(np.cross(d, [.2, .3, .93])); b = np.cross(d, a); q = i * 2.4; o = a * math.cos(q) + b * math.sin(q) * fl; k = (1 - .45 * t) * r.uniform(.85, 1.15); v = 1 + r.normal(0, .10); cc = [(c0[z] + (c1[z] - c0[z]) * t ** 1.5) * v for z in range(3)]; s.needle(p + o * r0 * .3, d * (1 - lay * .5) + o * lay, L * k, w, [x * .8 for x in cc], cc)
def c_sugi(s):
    r = s.r; M = curve((0, -1, -.05), (0, 1, 0), 1.5, 8, (0, 0, .05), .06, r); s.stick(M, .02, .008, (.24, .15, .08)); g0, g1 = (.055, .085, .028), (.115, .155, .045)
    for i in range(34):
        t = i / 34; p = M[min(8, int(t * 8.6))] + (M[min(8, int(t * 8.6) + 1)] - M[min(8, int(t * 8.6))]) * ((t * 8.6) % 1); sg = 1 if i % 2 else -1; a = r.uniform(.45, 1.0) * (1.15 - .75 * t); l = (.40 + .52 * math.sin(PI_ * min(1, t * .9 + .28))) * r.uniform(.75, 1.05); B = curve(p, (sg * math.sin(a), math.cos(a), r.uniform(-.35, .45)), l, 6, (0, .30, .0), .10, r); w = r.uniform(.85, 1.15); cord(s, B, .020, [x * w for x in g0], [x * w for x in g1], .052, .0072, .011)
        for q in (.30, .5, .68): b0 = B[int(q * 6)]; sg2 = r.choice([1, -1]); d = unit(B[-1] - B[0]); a2 = sg2 * r.uniform(.4, .75); dd = np.array([d[0] * math.cos(a2) + d[1] * math.sin(a2), d[1] * math.cos(a2) - d[0] * math.sin(a2), r.uniform(-.3, .4)]); cord(s, curve(b0, dd, l * r.uniform(.3, .48), 4, (0, .2, 0), .08, r), .017, [x * w for x in g0], [x * w for x in g1], .046, .0078, .010)
def c_hinoki(s):
    r = s.r; g0, g1 = (.05, .085, .035), (.12, .175, .055)
    def fan(p, d, l, lv, z):
        P = curve(p, (*d, z), l, 5, (r.normal(0, .1), r.normal(-.05, .1), 0), .03, r); q = 1 + r.normal(0, .08); cord(s, P, .010, [v * q for v in g0], [v * q for v in g1], .024, .0085, .014, .45, .3)
        if lv:
            n = 7 if lv == 2 else 6
            for i in range(n): t = .12 + .8 * i / n; j = min(4, int(t * 5)); sg = 1 if i % 2 else -1; a = sg * r.uniform(.55, .75); d1 = unit(P[j + 1] - P[j])[:2]; dd = (d1[0] * math.cos(a) + d1[1] * math.sin(a), d1[1] * math.cos(a) - d1[0] * math.sin(a)); fan(P[j] + (P[j + 1] - P[j]) * (t * 5 - j), dd, l * (.62 if lv == 2 else .5) * (1.05 - .6 * t), lv - 1, r.uniform(-.1, .12))
    M = curve((0, -1, -.1), (0, 1, 0), 1.35, 8, (0, -.0, .05), .04, r); s.stick(M, .018, .007, (.28, .16, .09))
    for i in range(12): t = i / 11; p = M[min(8, int(t * 8))]; sg = 1 if i % 2 else -1; a = sg * (1.05 - .8 * t) if i < 11 else 0; fan(p, (math.sin(a), math.cos(a)), r.uniform(.62, .8) * (1.02 - .2 * t), 2, r.uniform(-.25, .25))
def c_matsu(s):
    r = s.r; bk = (.26, .17, .11); M = curve((0, -1, -.1), (0, 1, .05), 1.25, 7, (0, 0, .1), .08, r); s.stick(M, .030, .014, bk); T = [(M[-1], M[-1] - M[-2])]
    for i in range(8): t = .12 + .78 * i / 7; p = M[min(6, int(t * 7))]; sg = 1 if i % 2 else -1; a = r.uniform(.75, 1.15) * (1.1 - .3 * t); l = r.uniform(.42, .68) * (1.1 - .3 * t); B = curve(p, (sg * math.sin(a), math.cos(a), r.uniform(-.2, .35)), l, 5, (0, .35, .1), .08, r); s.stick(B, .015, .010, bk); T.append((B[-1], B[-1] - B[-2])); T.append((B[3], B[3] - B[2])) if l > .5 else None
    for p, d in T:
        d = unit(d); a = unit(np.cross(d, [.1, .2, .97])); b = np.cross(d, a); s.stick([p, p + d * .09], .012, .006, (.42, .30, .16), 5); w = r.uniform(.85, 1.15)
        for i in range(120):
            t = r.random(); q = r.uniform(0, 2 * PI_); o = a * math.cos(q) + b * math.sin(q); e = p - d * .10 * (1 - t) + d * .05 * t; k = r.uniform(.25, 1.05) * (1.1 - .45 * t); v = w * r.uniform(.75, 1.2); y = r.random() < .04; c = (.075 * v, .115 * v, .045 * v) if not y else (.22, .16, .06)
            for z in (0, 1): s.needle(e, d + o * k + r.normal(0, .05, 3), r.uniform(.24, .34), .0095, c, tuple(x * 1.35 for x in c))
def c_take(s):
    r = s.r; M = curve((0, -1, 0), (0, 1, 0), 1.45, 8, (.1, -.1, .1), .06, r); s.stick(M, .012, .005, (.32, .38, .14)); T = [M]
    for i in range(9): t = .08 + .82 * i / 8; p = M[min(7, int(t * 8))]; sg = 1 if i % 2 else -1; a = r.uniform(.55, 1.05); B = curve(p, (sg * math.sin(a), math.cos(a), r.uniform(-.2, .3)), r.uniform(.45, .8) * (1.1 - .3 * t), 6, (0, -.35, .05), .07, r); s.stick(B, .006, .003, (.32, .38, .14), 4); T.append(B)
    for B in T:
        for i in range(2, len(B)):
            for k in range(4 if i < len(B) - 1 else 7): d = unit(B[i] - B[i - 1]); a = r.uniform(-1.0, 1.0); dd = np.array([d[0] * math.cos(a) + d[1] * math.sin(a), d[1] * math.cos(a) - d[0] * math.sin(a), 0]) + np.array([0, -.45, r.uniform(-.2, .35)]); v = 1 + r.normal(0, .12); y = r.random() < .07; s.leaf(['_bam1', '_bam2', '_bam3'][int(r.integers(3))], B[i], dd, rnd_n(r, .5), r.uniform(.20, .34), k=.13, fold=.25, curl=r.uniform(.1, .7), c=(1.5 * v, 1.2 * v, .8) if y else (v, v, v))
# ---- 草花(縦長: x±.5, y±1) 地際 y=-1
def blades(s, n, tex, L, W, spread, lean, c, curl=(.2, 1.0), x0=.10, y0=-1.0, zr=.3):
    r = s.r
    for i in range(n): a = r.normal(0, lean); x = r.uniform(-x0, x0) + a * .05; v = 1 + r.normal(0, .12); q = c[int(r.integers(len(c)))]; l = L * r.uniform(.55, 1.05); z = r.uniform(-zr, zr); s.leaf(tex[int(r.integers(len(tex)))], (x, y0 - .02, z), (math.sin(a), math.cos(a), r.normal(0, .25)), unit(np.array([-math.sin(a) * .8 + r.normal(0, .7), .35, 1.0])), l, k=W / l, fold=.18, curl=r.uniform(*curl) * (1 if r.random() < .8 else -.4), c=[q[m] * v for m in range(3)], seg=8, twist=r.normal(0, .5))
def plume(s, p, d, L, w, c0, c1, n=260, droop=.6, k=1.0):
    """穂: 細い小花柄を多数"""
    r = s.r; A = curve(p, d, L, 8, (0, -.25 * droop, 0), .02, r)
    for i in range(n): t = r.random() ** .8; f = t * 7.99; j = int(f); q = A[j] + (A[j + 1] - A[j]) * (f - j); dd = unit(A[j + 1] - A[j]); o = unit(np.array([r.normal(0, 1), r.normal(0, .2), r.normal(0, 1)])); v = r.uniform(.75, 1.2); c = [(c0[m] + (c1[m] - c0[m]) * r.random()) * v for m in range(3)]; h = w * (1 - .55 * t) * r.uniform(.5, 1.1); e = q + dd * h * 1.6 + o * h; s.needle(q, e - q, np.linalg.norm(e - q), .0055 * k, c); 
    s.stick(A, .006, .002, c0, 4)
def c_fern(s):
    for i, (n, x) in enumerate((('fern1', -.25), ('fern2', .25))): s.leaf(n, (x, -1, 0), (0, 1, 0), (0, 0, 1), 1.98, k=.245, fold=0, curl=0, c=(.95, 1.05, .85), seg=2)
G1, G2, DR = (.62, .80, .38), (.85, .95, .50), (1.0, .82, .55)
def c_reed(s):
    r = s.r; blades(s, 26, ['gr3', 'gr5', 'gr4'], 1.15, .030, 0, .22, [(.60, .78, .36), (.72, .84, .42), (.95, .82, .50)], (.4, 1.4), .30)
    for i in range(9):
        x = -.34 + i * .085 + r.normal(0, .02); a = r.normal(0, .07); h = r.uniform(1.15, 1.70); S = curve((x, -1, r.uniform(-.2, .2)), (math.sin(a), 1, 0), h, 9, (a, 0, 0), .014, r); s.stick(S, .0075, .004, (.44, .47, .22)); 
        for k in range(1, 9): sg = 1 if (k + i) % 2 else -1; y = r.random(); s.leaf(['gr3', 'gr5', 'gr4'][k % 3], S[k], (sg * r.uniform(.30, .62), .9, r.uniform(-.25, .3)), (-sg * .72, .40, r.uniform(.35, .75)), r.uniform(.42, .74) * (1.08 - .04 * k), k=.043, fold=.15, curl=r.uniform(.7, 1.9), c=(.62, .80, .38) if y < .7 else (.80, .88, .46) if y < .9 else (1.0, .84, .5), seg=8)
        if i in (0, 2, 3, 5, 8): plume(s, S[-1], (a + r.normal(0, .15) + .12, 1, 0), .27, .034, (.34, .28, .20), (.58, .50, .39), 170, 1.5, .8)
def c_susuki(s):
    r = s.r; blades(s, 105, ['gr1', 'gr4', 'gr5', 'gr2'], 1.55, .032, 0, .40, [(.50, .68, .27), (.60, .77, .33), (.55, .72, .30), (.95, .82, .46)], (.6, 1.6), .10)
    for i in range(5): x = r.uniform(-.06, .06); a = r.normal(0, .16); S = curve((x, -1, 0), (math.sin(a), math.cos(a), 0), r.uniform(1.42, 1.62), 8, (a * .5, 0, 0), .01, r); s.stick(S, .005, .003, (.50, .46, .22)); [plume(s, S[-1] - (S[-1] - S[-2]) * .5 * q, (math.sin(a * 1.6 + e) + .10, math.cos(a * 1.6 + e), 0), r.uniform(.24, .33), .013, (.40, .32, .22), (.66, .58, .47), 46, 2.2, .7) for q, e in ((0, 0), (.3, .13), (.5, -.12), (.8, .20))]
def c_rice(s):      # 稲1株: 細くまっすぐ立つ葉の束。穂は止葉の下から出て、細かな籾が弓なりに垂れる
    r = s.r; blades(s, 100, ['gr3', 'gr4', 'gr5', 'gr1'], 1.86, .027, 0, .10, [(.60, .84, .32), (.72, .94, .38), (.66, .88, .34), (.92, .90, .46)], (.05, .40), .14); blades(s, 20, ['gr3', 'gr4', 'gr5'], 1.88, .046, 0, .065, [(.66, .88, .36), (.74, .92, .42)], (.0, .22), .11, zr=.45)     # 穂より上へ立つ止葉
    for i in range(10):
        a = r.normal(0, .085); S = curve((r.uniform(-.12, .12), -1, r.uniform(-.1, .25)), (math.sin(a), 1, 0), r.uniform(.92, 1.42), 7, (0, 0, 0), .01, r); s.stick(S, .0055, .004, (.42, .54, .20)); sg = -1 if S[-1][0] > .10 else 1 if S[-1][0] < -.10 else 1 if r.random() < .5 else -1
        s.leaf(['gr3', 'gr5'][i % 2], S[5], (-sg * r.uniform(.04, .20), 1, r.uniform(-.1, .2)), (sg * .5, .2, .9), r.uniform(.66, .92), k=.032, fold=.2, curl=r.uniform(.05, .35), c=(.66, .90, .34), seg=7)
        A = curve(S[-1], (sg * r.uniform(.06, .16), 1, .1), r.uniform(.42, .58), 12, (sg * .22, -3.9, .1), .015, r); s.stick(A, .0035, .002, (.54, .54, .24), 4)
        for t in r.uniform(.12, 1, 150): f = t * 10.99; j = int(f); q = A[j] + (A[j + 1] - A[j]) * (f - j); s.needle(q + r.normal(0, .011, 3) * (1.15 - .5 * t), unit(A[j + 1] - A[j]) * .8 + r.normal(0, .30, 3) + np.array([0, -.35, .1]), .026, .0105, *(((.60, .55, .22), (.72, .66, .30)) if r.random() < .75 else ((.48, .56, .20), (.56, .64, .26))))
def flower(s, o, f, R_, n, tex, c, k, cen=None, cr=.2, curl=.1, cup=.12, seg=3, jitc=.05):
    r = s.r; f = unit(f); a = unit(np.cross(f, [.31, .9, .2])); b = np.cross(f, a); a0 = r.random() * 6
    for i in range(n): q = a0 + i * 2 * PI_ / n; d = a * math.cos(q) + b * math.sin(q); v = 1 + r.normal(0, jitc); s.leaf(tex, np.array(o) + d * R_ * cr * .4, d + f * cup, f, R_, k=k, fold=.08, curl=curl, c=[x * v for x in c], seg=seg)
    if cen: 
        V = [np.array(o) + f * R_ * .03] + [np.array(o) + f * R_ * .015 + (a * math.cos(q) + b * math.sin(q)) * R_ * cr * 1.05 for q in np.arange(10) * PI_ / 5]; s.add('_plain', V, np.zeros((11, 2)), [(0, 1 + i, 1 + (i + 1) % 10, 1 + (i + 1) % 10) for i in range(10)], tuple(x * .7 for x in cen))
        for i in range(70): q, h = r.uniform(0, 6.28), math.sqrt(r.random()); e = np.array(o) + (a * math.cos(q) + b * math.sin(q)) * h * R_ * cr + f * R_ * (.10 - .06 * h * h); s.needle(e, f + r.normal(0, .3, 3), R_ * .10, R_ * .05, tuple(x * r.uniform(.8, 1.15) for x in cen))
def c_cosmos(s):
    r = s.r; cs = [(.95, .50, .72), (1.0, .93, .97), (.80, .22, .48), (.98, .66, .82), (1.0, .95, .98), (.9, .42, .66)]
    for i in range(9):
        x = r.uniform(-.13, .13); a = r.normal(0, .16) + x * .9; h = r.uniform(.95, 1.72); S = curve((x, -1, r.uniform(-.2, .2)), (math.sin(a), math.cos(a), 0), h, 9, (0, 0, .1), .035, r); s.stick(S, .007, .004, (.22, .32, .12))
        for k in range(1, 8):
            for g in (1, -1):    # 羽状の糸葉
                B = curve(S[k], (g * .8, .6, r.uniform(-.2, .4)), .22 * (1.1 - k * .08), 5, (0, .3, 0), .1, r); s.stick(B, .004, .002, (.22, .34, .12), 3)
                for j in range(1, 6): [s.needle(B[j], (g * .4 + z * .6, .8, r.uniform(-.2, .3)), .085, .006, (.20, .34, .11)) for z in (1, -1)]
        if i < 7: flower(s, S[-1], (r.normal(0, .4), .55, 1), r.uniform(.105, .14), 8, '_petal2', cs[i % 6], .62, (.85, .62, .10), .22, .05)
def c_higan(s):
    r = s.r; RD, RD2 = (.62, .025, .03), (.80, .06, .05)
    for i, (x, h) in enumerate(((-.17, 1.38), (.12, 1.55), (.0, 1.1))):
        S = curve((x * .5, -1, .1 * i), (x * .35, 1, 0), h, 6, (0, 0, 0), .01, r); s.stick(S, .013, .010, (.30, .42, .14)); o = S[-1]
        for k in range(7):
            q = k * 2 * PI_ / 7; d = unit((math.cos(q), .42, math.sin(q))); b = o + d * .05; s.stick([o, b], .006, .006, (.35, .3, .1), 3)
            for j in range(6): v = r.uniform(.8, 1.15); e = unit(d + r.normal(0, .42, 3)); P = curve(b, e, .20, 7, tuple(-e * 2.1 + np.array([0, .8, 0])), .03, r); up = unit(np.cross(P[-1] - P[0], [.2, .1, 1])); w = [.004, .010, .012, .012, .011, .010, .008, .004]; V = np.array([P[m] + z * up * w[m] for m in range(8) for z in (-1, 1)]); s.add('_plain', V, np.zeros((16, 2)), [(m * 2, m * 2 + 1, m * 2 + 3, m * 2 + 2) for m in range(7)], [c * v for c in (RD if j % 2 else RD2)])
            for j in range(6): e = unit(d + np.array([0, .3, 0]) + r.normal(0, .16, 3)); P = curve(b, e, .31, 6, (0, .75, 0), .02, r); s.stick(P, .0032, .0024, RD2, 3); s.needle(P[-1], (1, 0, 0), .02, .010, (.55, .15, .1))
def c_wild_a(s):
    r = s.r
    for i in range(17): a = r.uniform(-1.35, 1.35); v = r.uniform(.75, 1.1); s.leaf(['dan1', 'dan2', 'dan3'][i % 3], (a * .06, -.97, r.uniform(-.1, .1)), (math.sin(a), math.cos(a) * .85, .35), (-.3 * a, .5, .8), r.uniform(.8, 1.15), curl=r.uniform(.3, .9), c=(.85 * v, 1.0 * v, .65 * v))
    for x, y, z in ((-.52, .32, .30), (.10, .70, .33), (.55, .15, .30), (-.12, .05, .26), (.62, .72, .2)): S = curve((x * .15, -.95, .2), (x - x * .15, y + .95, 0), math.hypot(x * .85, y + .95), 5); s.stick(S, .018, .014, (.45, .32, .16)); s.leaf(['dFl', 'dFl2'][int(x > 0)], S[-1] + np.array([0, -z * .5, .15]), (0, 1, .05), (0, .1, 1), z, k=.95, fold=0, curl=0, c=(1.05, 1.0, .7), seg=2)
def c_wild_b(s):
    r = s.r; blades(s, 26, ['lan2', 'lan3', 'gr3'], 1.0, .10, 0, .55, [(.7, .85, .42), (.6, .75, .36)], (.3, 1), .25)
    for i in range(9):     # ヒメジョオン: 茎の先で枝分かれし、2cmほどの小花が散る
        x = r.uniform(-.32, .32); a = x * .9 + r.normal(0, .12); S = curve((x * .5, -1, 0), (math.sin(a), math.cos(a), 0), r.uniform(.95, 1.45), 7, (0, 0, 0), .04, r); s.stick(S, .010, .006, (.32, .42, .18)); [s.leaf('lan1', S[k], ((1 if k % 2 else -1) * .8, .6, .2), (0, .3, 1), .26, c=(.7, .85, .42)) for k in range(1, 6)]
        for q in range(4): b = a + r.normal(0, .55); T = curve(S[-1 - q % 3], (math.sin(b), math.cos(b), r.uniform(-.2, .3)), r.uniform(.12, .36), 4, (0, .4, 0), .03, r); s.stick(T, .005, .004, (.36, .46, .20), 3); flower(s, T[-1] + [0, 0, .06], (r.normal(0, .5), .6, .9), r.uniform(.046, .062), 16, '_petal', (.92, .91, .93), .20, (.82, .62, .10), .42, .02, .05)
def c_grass_a(s): blades(s, 95, ['gr1', 'gr3', 'gr4', 'gr5', 'gr2'], 1.7, .066, 0, .42, [(.58, .76, .32), (.72, .88, .40), (.50, .68, .28)], (.2, 1.2), .42)
def c_grass_b(s):
    blades(s, 70, ['gr1', 'gr3', 'gr4', 'gr5'], 1.45, .062, 0, .5, [(.66, .80, .36), (1.05, .90, .55), (1.2, 1.0, .68)], (.3, 1.4), .42); r = s.r
    for i in range(9): a = r.normal(0, .28); S = curve((r.uniform(-.3, .3), -1, 0), (math.sin(a), 1, 0), r.uniform(1.2, 1.55), 6, (a, 0, 0), .02, r); s.stick(S, .010, .007, (.60, .50, .26)); plume(s, S[-1], S[-1] - S[-2], .36, .05, (.50, .42, .24), (.72, .62, .40), 90, .8, 2)
def disc(s, o, n, up, R_, c, notch=.0, sag=.0, tex='ov4'):
    """丸〜腎形の葉。o=付け根, up=葉先の向き, n=面"""
    n, up = unit(n), np.array(up, float); up = unit(up - n * np.dot(up, n)); w = np.cross(up, n); V = [np.array(o, float) + up * R_ * .55]; U = [(.5, .5)]; m = 14
    for i in range(m): q = 2 * PI_ * i / m; r = R_ * (1 - notch * math.exp(-((abs(q - PI_)) / .38) ** 2)); V.append(V[0] + (up * math.cos(q) + w * math.sin(q) * 1.08) * r - n * sag * R_ * (abs(math.sin(q)) ** 2)); U.append((.5 + .26 * math.sin(q), .5 + .30 * math.cos(q)))
    s.add(tex, V, U, [(0, 1 + i, 1 + (i + 1) % m, 1 + (i + 1) % m) for i in range(m)], c)
def c_hiru(s):      # ハマヒルガオ: 這う茎・厚い丸葉・淡紅のろうと形の花
    r = s.r
    for i in range(9): a = r.uniform(-1.25, 1.25); S = curve((r.uniform(-.25, .25), -1, r.uniform(-.2, .1)), (math.sin(a), .55 + .4 * math.cos(a), .1), r.uniform(.9, 1.6), 9, (0, -.55, 0), .10, r); s.stick(S, .012, .007, (.34, .30, .14)); [disc(s, S[k] + np.array([0, .02, r.uniform(0, .15)]), (r.normal(0, .45), .55 + r.normal(0, .2), .9), (r.normal(0, .7), .8, .1), r.uniform(.085, .125), tuple(x * r.uniform(.8, 1.15) for x in (1.05, 1.28, .72)), .30, .12) for k in range(1, 10) for _ in range(2)]
    for x, y in ((-.50, -.22), (.05, .08), (.42, -.40)):
        o = np.array([x, y, .42]); f = unit((r.normal(0, .35), .45, 1)); a = unit(np.cross(f, [.3, .9, .2])); b = np.cross(f, a); R_ = r.uniform(.105, .125); s.stick([o - f * .22 + [0, -.1, 0], o - f * .10], .010, .014, (.45, .5, .2)); m = 20
        for j, (r0, h0, r1, h1, c0) in enumerate(((.0, -.05, .30, -.035, (.86, .80, .50)), (.30, -.035, .52, -.018, (.92, .84, .86)), (.52, -.018, .82, -.002, (.86, .56, .68)), (.82, -.002, 1.0, .004, (.84, .46, .62)))): V = [o + (a * math.cos(q) + b * math.sin(q)) * R_ * rr * (1 + (.035 * math.cos(q * 5) if rr > .9 else 0)) + f * hh for rr, hh in ((r0, h0), (r1, h1)) for q in np.arange(m) * 2 * PI_ / m]; C = np.array([[z * (1.03 if (i % 4) == 0 else .97) for z in c0] for _ in (0, 1) for i in range(m)]); s.add('_plain', V, np.zeros((2 * m, 2)), [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)], C)
def c_mugi(s):      # コウボウムギ: 硬い黄緑の葉と太い穂
    r = s.r; blades(s, 58, ['gr3', 'gr4', 'gr5'], 1.45, .058, 0, .62, [(.80, .92, .42), (.92, .95, .46), (1.05, .92, .52)], (.4, 1.5), .22)
    for i in range(5): a = r.normal(0, .28); S = curve((a * .3, -1, .15), (math.sin(a), 1, 0), r.uniform(.72, 1.05), 5, (a * .3, 0, 0), .01, r); s.stick(S, .020, .017, (.50, .54, .24)); A = curve(S[-1], S[-1] - S[-2], .40, 6, (0, 0, 0), .01, r); [s.needle(A[min(5, int(t * 6))] + (A[min(6, int(t * 6) + 1)] - A[min(5, int(t * 6))]) * ((t * 6) % 1), unit(np.array([math.cos(q), 1.5, math.sin(q)])), .10, .030, (.46 * v, .40 * v, .18 * v), (.66 * v, .54 * v, .28 * v)) for t, q, v in zip(r.random(190), r.uniform(0, 6.28, 190), r.uniform(.7, 1.15, 190))]
def c_clover(s):    # シロツメクサ: 三つ葉のじゅうたんと白い毬花
    r = s.r
    for i in range(80):
        x, y, z = r.uniform(-.88, .88), r.uniform(-.95, .40), r.uniform(-.2, .35); o = np.array([x, y - .10 * abs(x), z]); s.stick([o + [r.normal(0, .05), -.35, -.2], o], .007, .006, (.40, .52, .24), 3); n = (r.normal(0, .4), .55, 1); a0 = r.random() * 2; v = r.uniform(.7, 1.12)
        for k in range(3): q = a0 + k * 2.094; disc(s, o, n, (math.sin(q), math.cos(q) * .8, .1), r.uniform(.070, .088), (.92 * v, 1.22 * v, .62 * v), -.05, .15)
    for x, y in ((-.55, .42), (.10, .62), (.52, .30), (-.18, .12), (.72, -.10)):
        o = np.array([x, y, .42]); s.stick([o + [r.normal(0, .06), -.7, -.2], o], .010, .009, (.45, .55, .26), 4); [s.needle(o + unit(v) * .02, v, .085, .034, (.66, .66, .52), (.90, .88, .82)) for v in (unit(r.normal(0, 1, 3) + [0, .35, .4]) for _ in range(110))]
def c_ooba(s):      # オオバコ: 広い根生葉と細い穂
    r = s.r
    for i in range(15): a = r.uniform(-1.45, 1.45); v = r.uniform(.78, 1.12); s.leaf(['el3', 'el2', 'ser1'][i % 3], (a * .05, -.97, r.uniform(-.1, .1)), (math.sin(a), math.cos(a) * .8, .35), (-.35 * a, .55, .8), r.uniform(.72, 1.02), k=.50, curl=r.uniform(.3, .9), c=(1.02 * v, 1.25 * v, .72 * v))
    for i in range(6): a = r.normal(0, .30); S = curve((a * .1, -.95, .15), (math.sin(a), 1, 0), r.uniform(1.2, 1.7), 7, (0, 0, 0), .02, r); s.stick(S, .011, .010, (.45, .50, .24)); [s.needle(S[3] + (S[-1] - S[3]) * t, unit(r.normal(0, 1, 3) + [0, .5, 0]), .034, .016, (.48, .46, .24), (.60, .54, .34)) for t in r.random(170)]
def c_enoko(s):     # エノコログサ: 緑の毛の穂が垂れる
    r = s.r; blades(s, 46, ['gr1', 'gr3', 'gr4', 'gr5'], 1.35, .058, 0, .46, [(.62, .82, .36), (.74, .90, .42), (.55, .72, .30)], (.3, 1.4), .28)
    for i in range(9): a = r.normal(0, .30); S = curve((a * .4, -1, r.uniform(-.1, .2)), (math.sin(a), 1, 0), r.uniform(1.05, 1.5), 6, (a * .4, 0, 0), .02, r); s.stick(S, .010, .007, (.46, .58, .26)); A = curve(S[-1], S[-1] - S[-2], .36, 8, ((1 if a > 0 else -1) * .9, -.7, .1), .02, r); y = r.random() < .3; [s.needle(A[min(7, int(t * 8))] + (A[min(8, int(t * 8) + 1)] - A[min(7, int(t * 8))]) * ((t * 8) % 1), unit(np.array([math.cos(q), .9, math.sin(q)])), r.uniform(.055, .085) * (1.1 - .6 * t), .009, (.50, .56, .22) if not y else (.66, .54, .28), (.72, .76, .40) if not y else (.85, .74, .48)) for t, q in zip(r.random(330), r.uniform(0, 6.28, 330))]
def c_suge(s): blades(s, 120, ['gr3', 'gr4', 'gr5'], 1.75, .046, 0, .30, [(.42, .62, .24), (.52, .72, .30), (.60, .74, .32), (.90, .78, .44)], (.4, 1.6), .26)     # スゲ: 濃い緑の細葉の株
def c_litter(s):    # 落ち葉(真上から)
    r = s.r; T = ['ser1', 'ser2', 'el1', 'el2', 'el3', 'ser3', '_maple']; cs = [(1.50, .78, .62), (1.80, 1.00, .72), (1.20, .66, .58), (2.0, 1.28, .80), (1.0, .62, .58), (1.75, .68, .50)]
    for i in range(190): q, d = r.uniform(0, 6.28), min(.88, abs(r.normal(0, .48))); a = r.uniform(0, 6.28); v = r.uniform(.6, 1.1); c = cs[int(r.integers(6))]; t = T[int(r.integers(7))]; s.leaf(t, (math.cos(q) * d, math.sin(q) * d, r.uniform(0, .3)), (math.cos(a), math.sin(a), r.normal(0, .12)), (r.normal(0, .3), r.normal(0, .3), 1), r.uniform(.17, .30), fold=.15, curl=r.uniform(-.6, .8), c=[x * v * .85 for x in c])
    for i in range(12): a = r.uniform(0, 6.28); P = curve((r.uniform(-.6, .6), r.uniform(-.6, .6), .2), (math.cos(a), math.sin(a), 0), r.uniform(.3, .7), 5, (0, 0, 0), .2, r); s.stick(P, .012, .006, (.26, .20, .15), 4)
def c_needles(s):   # 杉の枯れ枝葉・松葉(真上から)
    r = s.r
    for i in range(26): q, d, a = r.uniform(0, 6.28), min(.7, abs(r.normal(0, .42))), r.uniform(0, 6.28); v = r.uniform(.7, 1.15); P = curve((math.cos(q) * d, math.sin(q) * d, r.uniform(0, .25)), (math.cos(a), math.sin(a), 0), r.uniform(.3, .55), 6, (r.normal(0, .6), r.normal(0, .6), 0), .1, r); cord(s, P, .032, (.34 * v, .19 * v, .09 * v), (.56 * v, .33 * v, .16 * v), .085, .0045, .008)
    for i in range(420): q, d, a = r.uniform(0, 6.28), min(.92, abs(r.normal(0, .5))), r.uniform(0, 6.28); v = r.uniform(.6, 1.15); s.needle((math.cos(q) * d, math.sin(q) * d, r.uniform(0, .3)), (math.cos(a), math.sin(a), r.normal(0, .1)), r.uniform(.14, .26), .010, (.52 * v, .33 * v, .17 * v))
def c_cabbage(s): s.leaf('_cab', (0, -1, 0), (0, 1, 0), (0, 0, 1), 1.98, k=.485, fold=0, curl=0, seg=2)
def c_daikon(s):
    r = s.r
    for i in range(1): s.leaf('pin1', (0, -1, 0), (0, 1, 0), (0, 0, 1), 1.96, k=.46, fold=0, curl=0, c=(1.0, 1.45, .75), seg=2)
def c_p_mari(s):     # マリーゴールド
    r = s.r; T = ['ser1', 'ser2', 'ser3', 'lan2']
    for i in range(16): a = r.uniform(-1.1, 1.1); S = curve((r.uniform(-.5, .5), -1, r.uniform(-.2, .2)), (math.sin(a) * .7, 1, 0), r.uniform(.55, 1.15), 7, (0, .2, 0), .05, r); s.stick(S, .012, .008, (.32, .44, .18)); [s.leaf(T[(i + k) % 4], S[k], ((1 if q else -1) * .8, .55, r.uniform(-.2, .5)), rnd_n(r, .5), r.uniform(.20, .30), c=tuple(v * r.uniform(.75, 1.15) for v in (.50, .66, .30))) for k in range(2, 7) for q in (0, 1)]
    for i in range(9):
        x = -.72 + i * .18 + r.normal(0, .04); o = np.array([x, r.uniform(-.05, .62), .55 + .02 * i]); s.stick([o + [0, -.35, -.3], o], .012, .010, (.32, .44, .18), 3); c = [(.98, .46, .03), (1.0, .66, .05), (.88, .30, .02)][i % 3]
        for R_, h, n in ((.150, 0, 14), (.115, .03, 11), (.075, .06, 8), (.040, .08, 5)): flower(s, o + [0, 0, h], (r.normal(0, .3), .45, 1), R_, n, '_petal2', c, .75, None, .1, .3, .25, 3, .12)
def c_p_geran(s):    # ゼラニウム
    r = s.r
    for i in range(46): o = np.array([r.uniform(-.80, .80), r.uniform(-.92, .10), r.uniform(-.2, .35)]); s.stick([o + [-o[0] * .3, -.35, -.2], o], .009, .008, (.36, .48, .22), 3); v = r.uniform(.7, 1.1); disc(s, o, (r.normal(0, .35), .6, 1), (r.normal(0, .5), 1, .1), r.uniform(.11, .15), (.72 * v, .98 * v, .52 * v), .35, .18)
    for i in range(7):
        o = np.array([-.66 + i * .22 + r.normal(0, .04), r.uniform(.25, .72), .5]); s.stick([o + [0, -.6, -.3], o], .012, .010, (.40, .50, .24), 3); c = (.86, .05, .06) if i % 3 else (.95, .42, .50)
        for k in range(15): q = unit(r.normal(0, 1, 3) + [0, .3, .7]); flower(s, o + q * .10, q + [0, 0, .5], .052, 5, '_petal', tuple(z * r.uniform(.85, 1.1) for z in c), .8, None, .1, .1, .1, 2)
def c_p_pansy(s):    # パンジー
    r = s.r
    for i in range(60): a = r.uniform(-1.4, 1.4); s.leaf(['ov1', 'ov3', 'ov4', 'ov6'][i % 4], (r.uniform(-.7, .7), r.uniform(-1, -.45), r.uniform(-.2, .3)), (math.sin(a), .8, .3), rnd_n(r, .5), r.uniform(.24, .36), c=tuple(v * r.uniform(.75, 1.1) for v in (.55, .75, .36)))
    for i in range(12):
        o = np.array([-.75 + (i % 6) * .30 + r.normal(0, .04), -.30 + (i // 6) * .34 + r.normal(0, .06), .5 + .02 * i]); s.stick([o + [0, -.4, -.3], o], .010, .009, (.40, .52, .24), 3); c, d = [((.30, .10, .55), (.20, .05, .36)), ((.98, .80, .10), (.40, .10, .10)), ((.92, .90, .95), (.35, .16, .55)), ((.70, .12, .18), (.25, .03, .08))][int(r.integers(4))]
        for k, (q, R_) in enumerate(((.5, .125), (-.5, .125), (1.55, .125), (-1.55, .125), (3.14, .14))): dd = np.array([math.sin(q), math.cos(q), 0]); disc(s, o + [0, 0, .012 * k], (r.normal(0, .1), .1, 1), dd, R_ * .72, c, 0, -.05, '_petal2'); disc(s, o + [0, 0, .012 * k + .008], (0, .1, 1), dd, R_ * .34, d, 0, 0, '_petal2')
        s.needle(o + [0, 0, .09], (0, 0, 1), .02, .03, (.98, .75, .1))
def c_p_pine(s):     # 盆栽の松の棚
    r = s.r
    for i in range(11): x = -.8 + i * .16; s.stick(curve((0, -.62, 0), (x, .30 + .1 * abs(x), 0), abs(x) + .1, 6, (0, .1, 0), .03, r), .022, .010, (.30, .22, .16))
    for i in range(150):
        x = r.uniform(-.84, .84); o = np.array([x, -.52 + (.62 * math.sqrt(max(0, 1 - (x / .95) ** 2))) * r.random(), r.uniform(-.3, .4)]); L = r.uniform(.16, .27); v = r.uniform(.6, 1.15)
        for k in range(11): s.needle(o, unit(np.array([r.normal(0, .55) + x * .3, 1.0, r.normal(0, .55)])), L, .013, (.09 * v, .17 * v, .065 * v), (.20 * v, .34 * v, .11 * v))
def c_p_wakame(s):   # 吊るしたわかめ・昆布
    r = s.r
    for i in range(24):
        x = -.88 + i * .077 + r.normal(0, .02); L = r.uniform(1.2, 1.9); n = 26; w = r.uniform(.045, .095); ph = r.uniform(0, 6, 3); V = []; C = []; v = r.uniform(.6, 1.2); c = [(.085, .080, .030), (.13, .11, .045), (.055, .062, .028)][i % 3]
        for j in range(n): t = j / (n - 1); y = .97 - L * t; k = w * (.35 + 1.0 * math.sin(3.0 * min(1, t * 1.1 + .05)) ** .7) * (1 + .22 * math.sin(t * 34 + ph[0])); cx = x + .04 * math.sin(t * 5 + ph[1]); z = .10 * math.sin(t * 21 + ph[2]); V += [(cx - k, y, z), (cx, y, -z * .6), (cx + k, y, z * 1.2)]; q = v * (1 + .35 * math.sin(t * 40 + ph[1])); C += [[m * q for m in c], [m * q * .55 for m in c], [m * q * 1.1 for m in c]]
        s.add('_plain', np.array(V), np.zeros((len(V), 2)), [(j * 3 + a, j * 3 + a + 1, j * 3 + a + 4, j * 3 + a + 3) for j in range(n - 1) for a in (0, 1)], np.array(C))
def c_p_straw(s):    # 藁の房(上でくくる)
    r = s.r
    for i in range(330): x = r.uniform(-.9, .9); L = r.uniform(1.0, 1.9); v = r.uniform(.6, 1.1); s.stick(curve((x, 1.0, r.uniform(-.2, .2)), (r.normal(0, .10), -1, r.normal(0, .1)), L, 5, (r.normal(0, .15), 0, 0), .02, r), .011, .006, (.56 * v, .46 * v, .25 * v), 3)
def c_p_shiso(s):    # 青じそ・菜っ葉の鉢
    r = s.r
    for i in range(9): a = r.normal(0, .25); S = curve((-.7 + i * .175, -1, 0), (math.sin(a), 1, 0), r.uniform(1.0, 1.65), 7, (0, 0, 0), .03, r); s.stick(S, .015, .010, (.36, .46, .22)); [s.leaf(['ser1', 'ser2', 'ser3'][k % 3], S[k], ((1 if q else -1), .35, r.uniform(-.1, .5)), rnd_n(r, .45), r.uniform(.26, .40) * (1.1 - .05 * k), k=.72, c=tuple(v * r.uniform(.8, 1.1) for v in (.62, .86, .40))) for k in range(1, 7) for q in (0, 1)]
def c_p_asagao(s):   # 朝顔の棚
    r = s.r
    for i in range(7): S = curve((-.8 + i * .27, -1, 0), (0, 1, 0), 1.95, 14, (0, 0, 0), .05, r); s.stick(S, .010, .008, (.34, .44, .20))
    for i in range(190): o = np.array([r.uniform(-.9, .9), r.uniform(-.95, .9), r.uniform(-.2, .3)]); v = r.uniform(.65, 1.1); disc(s, o, (r.normal(0, .4), .3, 1), (r.normal(0, .5), -1, .1), r.uniform(.075, .11), (.72 * v, 1.0 * v, .52 * v), .45, .1)
    for i in range(13):
        o = np.array([r.uniform(-.8, .8), r.uniform(-.8, .8), .45]); f = unit((r.normal(0, .3), .1, 1)); a = unit(np.cross(f, [.3, .9, .2])); b = np.cross(f, a); m = 20; c = [(.12, .16, .62), (.52, .10, .52), (.75, .20, .42)][i % 3]
        for r0, h0, r1, h1, c0 in ((0, -.05, .45, -.02, (.95, .93, .95)), (.45, -.02, 1, .01, c)): V = [o + (a * math.cos(q) + b * math.sin(q)) * .105 * rr + f * hh for rr, hh in ((r0, h0), (r1, h1)) for q in np.arange(m) * 2 * PI_ / m]; s.add('_plain', V, np.zeros((2 * m, 2)), [(k, (k + 1) % m, m + (k + 1) % m, m + k) for k in range(m)], c0)
def draw_p():
    """描いて作るセル: 漁網・開き干し・するめ・浮き玉の網"""
    r = np.random.default_rng(3); S = 1024; y, x = np.mgrid[0:S, 0:S] / S; n1 = noise(S, S, 8, 8, 5); n2 = noise(S, S, 60, 60, 6)
    def put(n, c, a): c = np.clip(c, 0, 255); Image.fromarray(np.dstack([c, a * 255]).clip(0, 255).astype('u1')).save(OUT + f'/cell_{n}.png'); h = n1 * 6 + n2 * 3; dx = np.roll(h, -1, 1) - np.roll(h, 1, 1); dy = np.roll(h, -1, 0) - np.roll(h, 1, 0); v = np.dstack([-dx * 2, dy * 2, np.ones((S, S))]); v /= np.linalg.norm(v, axis=-1, keepdims=True); Image.fromarray((v * 127.5 + 127.5).astype('u1')).save(OUT + f'/cell_{n}_n.png')
    k = 12; d = np.minimum(np.abs(((x + y) * k) % 1 - .5), np.abs(((x - y) * k) % 1 - .5)); kn = np.maximum(np.abs(((x + y) * k) % 1 - .5), np.abs(((x - y) * k) % 1 - .5)); a = np.maximum(smooth(.075, .05, d), smooth(.17, .13, kn)); put('p_net', mix(np.ones((S, S, 3)) * [46, 104, 96], np.array([96, 140, 124.]), n1), a)
    c = np.zeros((S, S, 3)) + [150, 120, 92]; a = np.zeros((S, S))
    for i in range(3):        # 開きの魚: 2枚身・尾
        cx = (i + .5) / 3; u = (x - cx) * 3; v = 1 - (y - .03) / .94; w = .40 * np.clip(np.sin(np.clip((v - .16) / .84, 0, 1) ** .8 * 3.1), 0, 1) ** .62 * (1 - .12 * np.exp(-((v - .98) / .06) ** 2)); body = (np.abs(u) < w) & (v > .16) & (v < 1); tail = (np.abs(u) < .05 + .20 * np.clip((.2 - v) / .2, 0, 1)) & (v > 0) & (v < .22) & (np.abs(u) > .10 * np.clip((.10 - v) / .10, 0, 1)); m = body | tail; e = np.clip(np.abs(u) / (w + 1e-3), 0, 1)
        q = mix(np.ones((S, S, 3)) * [206, 164, 122], np.array([176, 118, 82.]), n1); q = mix(q, np.array([232, 206, 170.]), (np.exp(-((e - .5) / .22) ** 2) * .7)); q = mix(q, np.array([112, 116, 122.]), smooth(.78, .92, e)); q = mix(q, np.array([92, 60, 46.]), np.exp(-(u / .02) ** 2) * .8 * (v < .86)); q *= (1 - .10 * (np.abs(((v + np.abs(u) * .4) * 26) % 1 - .5) < .08))[..., None]; hd = v > .86; q = mix(q, np.array([104, 94, 90.]) * (.7 + .6 * n2[..., None]), hd * .8); q = mix(q, np.array([24, 22, 22.]), smooth(.05, .035, np.hypot(np.abs(u) - .17, (v - .91) * 2.8)) * 1.0); q = mix(q, np.array([120, 104, 84.]), tail * (v < .17) * .9); c = np.where(m[..., None], q, c); a = np.maximum(a, m)
    put('p_fish', c, a); c = np.zeros((S, S, 3)) + [190, 140, 96]; a = np.zeros((S, S))
    for i in range(3):        # するめ: ひれ・胴・足
        cx = (i + .5) / 3; u = (x - cx) * 3; v = 1 - (y - .02) / .96; b = (np.abs(u) < .26 * np.clip((1.0 - v) / .22, 0, 1) ** .6) & (v > .42); f = (np.abs(u) < .44 * np.clip(np.sin(np.clip((v - .72) / .28, 0, 1) * 3.14), 0, 1) ** .8) & (v > .72); hd = (np.abs(u) < .13) & (v > .34) & (v < .44); lg = (v < .38) & (v > .02) & (np.abs(((u + .03 * np.sin(v * 22)) / (.10 + .10 * (1 - v)) + 50.5) % 1 - .5) < .30) & (np.abs(u) < .30 + .1 * (.38 - v)) & (v > .02 + .14 * np.abs(np.sin(u * 23))); m = b | f | hd | lg; q = mix(np.ones((S, S, 3)) * [214, 160, 112], np.array([170, 98, 66.]), smooth(.35, .75, n1)); q = mix(q, np.array([120, 70, 52.]), smooth(.62, .72, n2) * .6); q *= (.82 + .25 * np.exp(-(u / .16) ** 2))[..., None]; c = np.where(m[..., None], q, c); a = np.maximum(a, m)
    put('p_squid', c, a); k = 5; d = np.minimum(np.abs(((x + y) * k) % 1 - .5), np.abs(((x - y) * k) % 1 - .5)); put('p_float', mix(np.ones((S, S, 3)) * [120, 104, 74], np.array([164, 148, 110.]), n1), smooth(.085, .06, d))
def ppack():
    A = np.zeros((1024, 1024, 4), 'f4')
    for n, (x, y, w, h) in PCELL.items():
        f = OUT + f'/cell_{n}.png'
        if not os.path.exists(f): print('無し', n); continue
        a = np.asarray(Image.open(f).convert('RGBA')).astype('f4'); al = a[..., 3] / 255; c = bleed(np.dstack([a[..., :3], a[..., 3]]), 60)[..., :3]; p = 0 if n in ('p_net', 'p_float') else 2; rs = lambda z: np.asarray(Image.fromarray(z.astype('f4')).resize((w - 2 * p, h - 2 * p), Image.LANCZOS)); o = np.dstack([rs(c[..., i]) for i in range(3)] + [np.clip(rs(al), 0, 1) * 255]); A[y:y + h, x:x + w] = np.pad(o, ((p, p), (p, p), (0, 0)))
    Image.fromarray(np.clip(A, 0, 255).astype('u1')).save(OUT + '/pleaf_base.png')
def tex_(n):
    if n == '_maple': return maple()
    if n == '_cab': return cabbage_()
    if n == '_petal': o = cut('sor1'); g = o[..., :3].mean(-1, keepdims=True); g = g / np.median(g[o[..., 3] > 100]); o[..., :3] = np.clip(np.array([250, 232, 238.]) * np.clip(g, .75, 1.08), 0, 255); o[..., 3] *= (np.arange(512)[:, None] < 440); return bleed(o)
    if n == '_petal2': o = cut('sor2'); g = o[..., :3].mean(-1, keepdims=True); g = g / np.median(g[o[..., 3] > 100]); o[..., :3] = np.clip(np.array([252, 250, 252.]) * np.clip(g, .72, 1.05), 0, 255); return bleed(o)
    if n[:4] == '_bam': return lum(cut({'1': 'lan1', '2': 'lan2', '3': 'lan3'}[n[4]]), (112, 142, 52), .9, 1.0, .5)
    return cut(n)
def bake(name, res=1.75, spp=40):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; S = Scene(sum(map(ord, name)) * 31); globals()['c_' + name](S); x, y, w, h = {**CELL, **PCELL}[name]; asp = w / h; mats = []
    for tex, L in S.B.items():
        k = 0; P = []; U = []; F = []; C = []
        for p, u, f, c in L: P.append(p); U.append(u); C.append(c); F += [tuple(dict.fromkeys(int(i) + k for i in q)) for q in f]; k += len(p)
        P, U, C = np.concatenate(P), np.concatenate(U), np.concatenate(C); me = bpy.data.meshes.new(tex); me.from_pydata(P.tolist(), [], F); li = np.zeros(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', li); ul = me.uv_layers.new(name='U'); ul.data.foreach_set('uv', U[li].ravel()); ca = me.color_attributes.new('C', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.c_[C, np.ones(len(C))].astype('f4').ravel()); me.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); ob = bpy.data.objects.new(tex, me); sc.collection.objects.link(ob)
        m = bpy.data.materials.new(tex); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); N = nt.nodes.new; lk = nt.links.new; vc = N('ShaderNodeVertexColor'); vc.layer_name = 'C'; out = N('ShaderNodeOutputMaterial'); tr = N('ShaderNodeBsdfTransparent'); mx = N('ShaderNodeMixShader'); df = N('ShaderNodeBsdfDiffuse'); tl = N('ShaderNodeBsdfTranslucent'); ad = N('ShaderNodeMixShader'); ad.inputs[0].default_value = .25; lk(df.outputs[0], ad.inputs[1]); lk(tl.outputs[0], ad.inputs[2]); mc = N('ShaderNodeMix'); mc.data_type = 'RGBA'; mc.blend_type = 'MULTIPLY'; mc.inputs[0].default_value = 1; lk(vc.outputs[0], mc.inputs[7]); mc.inputs[6].default_value = (1, 1, 1, 1)
        if tex != '_plain':
            a = np.clip(tex_(tex), 0, 255).astype('u1'); fn = OUT + f'/lt_{tex}.png'; Image.fromarray(a).save(fn); t = N('ShaderNodeTexImage'); t.image = bpy.data.images.load(fn); t.image.alpha_mode = 'CHANNEL_PACKED'; t.extension = 'CLIP'; lk(t.outputs[0], mc.inputs[6]); lk(t.outputs[1], mx.inputs[0])
        else: mx.inputs[0].default_value = 1
        for q in (df, tl): lk(mc.outputs[2], q.inputs[0])
        g = N('ShaderNodeNewGeometry'); vm = N('ShaderNodeVectorMath'); vm.operation = 'MULTIPLY_ADD'; vm.inputs[1].default_value = (.5, .5, .5); vm.inputs[2].default_value = (.5, .5, .5); lk(g.outputs['Normal'], vm.inputs[0]); em = N('ShaderNodeEmission'); lk(vm.outputs[0], em.inputs[0]); lk(tr.outputs[0], mx.inputs[1]); lk(ad.outputs[0], mx.inputs[2]); lk(mx.outputs[0], out.inputs[0]); me.materials.append(m); mats.append((nt, mx, em, ad))
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 2.0; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); co.location = (0, 0, 10); sc.camera = co; W = bpy.data.worlds.new('w'); sc.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); W.node_tree.nodes['Background'].inputs[1].default_value = 1.0
    sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; cy.samples = spp; cy.use_denoising = False; cy.max_bounces = 3; cy.diffuse_bounces = 2; cy.transmission_bounces = 2; cy.transparent_max_bounces = 24; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .05; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'; sc.render.resolution_x = int(w * res); sc.render.resolution_y = int(h * res); sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
    sc.render.filepath = OUT + f'/cell_{name}.png'; bpy.ops.render.render(write_still=True)
    for nt, mx, em, ad in mats: nt.links.new(em.outputs[0], mx.inputs[2])
    cy.samples = 10; sc.view_settings.view_transform = 'Raw'; sc.render.filepath = OUT + f'/cell_{name}_n.png'; bpy.ops.render.render(write_still=True); print(name, sum(len(p[0]) for l in S.B.values() for p in l), flush=True)
GAIN = dict(sugi=1.18, hinoki=1.12, matsu=1.15, broad_a=1.05, broad_b=1.22, kaki=1.5)
def pack():
    A = np.zeros((SH, SZ, 4), 'f4'); N = np.zeros((SH, SZ, 3), 'f4'); N[...] = (128, 128, 255)
    for n, (x, y, w, h) in CELL.items():
        f = OUT + f'/cell_{n}.png'
        if not os.path.exists(f): continue
        p = 3 if w > 256 else 2; a = np.asarray(Image.open(f).convert('RGBA')).astype('f4'); m = np.asarray(Image.open(OUT + f'/cell_{n}_n.png').convert('RGB')).astype('f4'); al = a[..., 3:] / 255
        def rs(z): return np.stack([np.asarray(Image.fromarray(z[..., i]).resize((w - 2 * p, h - 2 * p), Image.LANCZOS)) for i in range(z.shape[-1])], -1)
        al2 = np.clip(rs(al), 0, 1); c = rs(bleed(np.dstack([a[..., :3], a[..., 3]]), 60)[..., :3]); nn = rs(bleed(np.dstack([m, a[..., 3]]), 60)[..., :3]); 
        if n not in ('fern', 'cabbage', 'daikon', 'higan'): pass
        c = c * GAIN.get(n, 1); L = c.mean(-1); mk = al2[..., 0] > .5; o = np.dstack([c, al2 * 255]); o = np.pad(o, ((p, p), (p, p), (0, 0)), 'edge'); o[:p, :, 3] = o[-p:, :, 3] = 0; o[:, :p, 3] = o[:, -p:, 3] = 0; A[y:y + h, x:x + w] = o; N[y:y + h, x:x + w] = np.pad(nn, ((p, p), (p, p), (0, 0)), 'edge'); print(n, 'cover', round(float(mk.mean()), 2), 'mean', np.round(c[mk].mean(0)) if mk.any() else None)
    A[..., 3] = np.clip((A[..., 3] - 20) * 1.09, 0, 255); Image.fromarray(np.clip(A, 0, 255).astype('u1')).save(OUT + '/leaf_base.png'); Image.fromarray(np.clip(N, 0, 255).astype('u1')).save(OUT + '/leaf_n.png')
BW, BPAD = 4096, 8     # 樹皮シートの幅 と 列の左右の余白(巻き込み)
def bark():
    """樹皮8列 4096×1024。1列=写真1枚ぶん(横も縦も継ぎ目なし)。左右8pxは反対側の続き"""
    cw = BW // 8; A = np.zeros((1024, BW, 3), 'f4'); N = A.copy(); src = dict(sugi='japanese_cedar_bark', matsu='pine_bark', keyaki='japanese_zelkova_bark', sakura='sakura_bark', kaki='jolcham_oak_bark_01', dead='metasequoia_bark', hinoki='japanese_cedar_bark'); adj = dict(sugi=((1.0, .90, .80), .92, .42), hinoki=((1.10, .88, .74), 1.02, .50), matsu=((1.05, .92, .82), 1.0, .40), keyaki=((1, 1, .98), 1.0, .62), sakura=((.95, .88, .86), .9, .85), kaki=((.92, .92, .92), .9, .85), dead=((1.05, 1.02, .98), 1.35, .45))
    for i, n in enumerate(BARKS):
        x0 = i * cw
        if n == 'take':     # 竹の稈: 節・白い粉
            x, y = np.meshgrid(np.arange(cw) / cw, np.arange(1024) / 1024); ny = (y * 3) % 1; nd_ = np.exp(-((ny - .5) / .010) ** 2); wh = np.exp(-(np.clip(ny - .512, 0, 1) / .03) ** 2) * (ny > .512); g = noise(1024, cw, 80, 3, 5); fi = noise(1024, cw, 160, 2, 9); c = mix(mix(col(92, 118, 52), col(128, 146, 72), noise(1024, cw, 3, 3, 6)), col(150, 150, 96), smooth(.6, .8, g) * .35); c = c * (.92 + .16 * fi[..., None]); c = mix(c, col(206, 210, 190), wh * .6); c = mix(c, col(74, 72, 44), nd_ * .75); c = mix(c, col(110, 104, 70), smooth(.68, .8, noise(1024, cw, 12, 16, 8)) * .3); A[:, x0:x0 + cw] = c * 255; hh = nd_ * 3; dy = np.gradient(hh, axis=0); N[:, x0:x0 + cw] = np.dstack([np.full_like(dy, 128), 128 + np.clip(dy * 60, -90, 90), np.full_like(dy, 240)]); continue
        f = src[n]; w = cw - 2 * BPAD; pad = lambda z: np.concatenate([z[:, -BPAD:], z, z[:, :BPAD]], 1); a = np.asarray(Image.open(f'{PHD}/{f}/{f}_diff_2k.jpg').convert('RGB').resize((w, 1024), Image.LANCZOS)).astype('f4'); nm = np.asarray(Image.open(f'{PHD}/{f}/{f}_nor_gl_2k.jpg').convert('RGB').resize((w, 1024), Image.LANCZOS)).astype('f4')
        if n == 'hinoki': a, nm = np.roll(a[::-1], 700, 0), np.roll(nm[::-1] * [1, -1, 1] + [0, 255, 0], 700, 0)
        t, g, k = adj[n]; m = a.mean(); a = (a / m) * np.clip(m, 78, 120) * np.array(t) * g; a = a * k + a.mean(-1, keepdims=True) * (1 - k); from scipy import ndimage as nd; l = a.mean(-1); lo = nd.gaussian_filter(l, 40, mode='wrap'); a = a * np.clip(1 + dict(matsu=1.5, sugi=.9, hinoki=.7, keyaki=.8).get(n, .5) * (l - lo) / lo, .35, 1.3)[..., None]; A[:, x0:x0 + cw] = pad(a); N[:, x0:x0 + cw] = pad(nm)
    Image.fromarray(np.clip(A, 0, 255).astype('u1')).save(OUT + '/bark_base.png'); Image.fromarray(np.clip(N, 0, 255).astype('u1')).resize((2048, 512), Image.LANCZOS).save(OUT + '/bark_n.png')
if __name__ == '__main__':
    a = sys.argv[1:] or ['cell', 'pack', 'bark']
    if a[0] == 'cell':
        for n in (a[1].split(',') if len(a) > 1 else CELL): bake(n)
        a = a[2:] if len(a) > 2 else (['pack', 'bark'] if len(a) == 1 and len(sys.argv) == 1 else [])
    if a and a[0] == 'props': draw_p(); [bake(n) for n in PCELL if 'c_' + n in globals()]; ppack(); a = []
    if a and a[0] == 'pcell': [bake(n) for n in a[1].split(',')] if len(a) > 1 else draw_p(); ppack(); a = []
    if 'pack' in a: pack()
    if 'bark' in a: bark()
