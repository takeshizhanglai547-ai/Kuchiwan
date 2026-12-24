"""各人の服・靴一式。体 H と肌設定 S から Part の列を返す。仕立ては garments、靴は shoes。"""
import os, numpy as np, geo
from functools import lru_cache
from PIL import Image
import garments as GM, shoes as SH, props as PR, paint as PT
from garments import Suit, nz, lbs
from human import BI
from paint import C, ss, mix, noise, fbm, _lat
from core import Part

# ---------- 生地: Poly Haven(CC0) の凹凸と明暗
FAB = dict(cotton=('stretch_poplin', .27, .25), linen=('rough_linen', .27, .5), hemp=('hessian_230', .27, .7), jersey=('cotton_jersey', .27, .4), fleece=('knitted_fleece', .27, .9), twill=('terlenka', .27, .45), denim=('denim_fabric', .27, .6), cord=('ribbed_corduroy', .27, .8), towel=('terry_cloth', .37, 1.4), leather=('fabric_leather_01', .40, .5), satin=('crepe_satin', .27, .3), melange=('jogging_melange', .27, .4), velvet=('velour_velvet', .27, .3))
@lru_cache(None)
def _fab(name, px):
    d = f'{SH.CC0}/ph/{name}/{name}_'; o = []
    for k in ('disp', 'diff'):
        a = np.asarray(Image.open(d + k + '_1k.jpg').convert('L').resize((px, px), Image.BOX), np.float32) / 255; a = a - a.mean(); a /= a.std() * 2.5 + 1e-6; o.append(np.clip(a, -1, 1))
    return o
def fabric(x, kind, scale=1.):
    from scipy.ndimage import map_coordinates as mc
    n, size, h = FAB[kind]; size = size * scale; px = int(np.clip(size / max(x.mm, 2e-4), 48, 1024)); H, D = _fab(n, px); c = [(-x.uv[:, 1] / size % 1) * px, (x.uv[:, 0] / size % 1) * px]; return mc(H, c, order=1, mode='wrap') * h * 1e-3, mc(D, c, order=1, mode='wrap')

def cloth(x, c, kind='cotton', rough=.86, k=1., seam=True, hem=.014, dirt=0., wear=.05, lum=.10, hk=1., crease=1., stitch=None):
    """布の基本塗り: 生地の凹凸, 影, 折り山の擦れ, 縫い目(島の縁), 裾のステッチ"""
    c = np.tile(C(c), (x.n, 1)) if isinstance(c, str) else np.asarray(c, float); hf, d = fabric(x, kind); b = fbm(x.P, 13, 3, 3); c = c * (1 + lum * d + wear * b)[:, None]; h = hf * hk * .6
    fw = PT.ridge(np.stack([x.uv[:, 0] + .01 * noise(x.P, 20, 2), x.uv[:, 1] * 1.4], 1), 55, 7) * .5 + PT.ridge(x.uv, 24, 8) * .5; h = h + crease * 5e-4 * fw * (.6 + .6 * noise(x.P, 9, 4))   # 細かい着じわ
    cv = x.a.get('cv')
    if cv is not None: q = np.clip(cv / .0018, -1.2, 1.2); c = c * (1 + .07 * q)[:, None]; c = mix(c, c * .8 + .16, np.clip(q - .5, 0, 1) * .10)
    ed = getattr(x, 'ed', None); bd = x.a.get('bd'); sd = C(stitch) if stitch else None
    if ed is not None and seam:
        g = np.exp(-(ed / .0014) ** 2); h = h - 9e-4 * g + 5e-4 * np.exp(-((ed - .0035) / .003) ** 2); c = c * (1 - .28 * g)[:, None]; pit = noise(x.uv, (430, 430), 5); s = np.exp(-((ed - .0052) / .0009) ** 2) * (pit > -.25); h = h - 3e-4 * s; c = c * (1 - .12 * s)[:, None] if sd is None else mix(c, sd, s * .75)
    if bd is not None and hem:
        s = np.exp(-((bd - hem) / .0011) ** 2) * (noise(x.uv, (430, 430), 6) > -.3); h = h + 4e-4 * ss(hem + .001, hem - .001, bd) - 4e-4 * s; c = c * (1 - .14 * s)[:, None] if sd is None else mix(c, sd, s * .75); c = c * (1 + .06 * ss(.004, .0, bd))[:, None]
    if dirt: q = ss(.1, .7, fbm(x.P, 9, 4, 8)) * dirt + dirt * .6 * ss(.45, .1, x.P[:, 1]) * ss(-.3, .5, fbm(x.P, 24, 3, 9)); c = mix(c, c * [.74, .64, .50], np.clip(q, 0, .9))
    ao = .22 + .78 * np.clip(x.ao, 0, 1) ** .8; return dict(col=np.clip(c * ao[:, None], 0, 1), rough=np.clip(rough + .05 * d + .03 * b, .15, 1), skin=0, h=h, metal=0.)
def plain(key, col, kind='cotton', rough=.86, **k): return lambda x, V: cloth(x, col if key is None else (lambda q: q(x) if callable(q) else q)(V.get(key, col)), V.get(key + '_f', kind) if key else kind, rough, **k)
def solid(key, col, rough=.4, metal=0., k=.06): return lambda x, V: dict(col=np.tile(C(V.get(key, col) if key else col), (x.n, 1)) * (1 + k * fbm(x.P, 60, 3))[:, None] * (np.clip(x.ao, .15, 1) ** .7)[:, None], rough=np.clip(rough + .08 * fbm(x.P, 45, 3, 4), .05, 1), metal=metal, skin=0)

# ---------- 柄（独自）
def cellpat(uv, p, seed, jit, fn, dens=1.):
    """格子の近傍9マスに模様を置く。fn(局所座標[p単位,回転済], 乱数3つ)→(被覆, 色)。戻り 被覆, 色"""
    q = uv / p; i0 = np.floor(q).astype(int); A = np.zeros(len(uv)); K = np.zeros((len(uv), 3)); L = [_lat(200 + seed * 7 + j, 2) for j in range(6)]
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            i = i0 + [a, b]; u, v = i[:, 0] & 31, i[:, 1] & 31; r = [l[u, v] for l in L]; d = q - i - .5 - np.stack([r[0] - .5, r[1] - .5], 1) * jit; t = r[2] * 6.283; e = np.stack([d[:, 0] * np.cos(t) + d[:, 1] * np.sin(t), -d[:, 0] * np.sin(t) + d[:, 1] * np.cos(t)], 1); m, c = fn(e, r[3], r[4]); m = m * (r[5] < dens); w = m > A; A = np.where(w, m, A); K[w] = c[w]
    return A, K
def camellia(uv, bg, cols, p=.075, leaf='#5b7350', leaf2='#7f9468', small=True, seed=0):
    """椿と小花の散らし柄"""
    cs = np.array([C(z) for z in cols]); lf, l2 = C(leaf), C(leaf2); n = len(uv); u = uv + .0012 * np.stack([noise(uv, 130, 1), noise(uv, 130, 2)], 1); c = np.tile(C(bg), (n, 1))
    def flower(e, r3, r4):
        s = .25 + .13 * r3; r = np.hypot(*e.T) / s; a = np.arctan2(e[:, 1], e[:, 0]); k = np.abs(((a / 6.2832 * 5) % 1) - .5) * 2; rim = .82 + .20 * np.sqrt(np.clip(1 - k ** 2, 0, 1)) ; m = ss(1.02, .97, r / rim); base = cs[(r4 * 7.99).astype(int) % len(cs)]; sh = (1 - .30 * ss(.55, .15, r)) * (1 - .32 * np.exp(-((1 - k) / .10) ** 2) * ss(.2, .5, r)) * (1 + .14 * ss(.5, .95, r / rim)); q = base * sh[:, None]; q = mix(q, C('#fbf3dc'), .55 * np.exp(-((r / rim - .93) / .045) ** 2)); st = ss(.27, .22, r); q = mix(q, C('#e9bd49') * (1 - .25 * (np.sin(a * 13) > .2))[:, None], st); return m, q
    def leaves(e, r3, r4):
        m = np.zeros(len(e)); q = np.tile(lf, (len(e), 1))
        for g in (-1, 1):
            t = .5 + .25 * r3; x = e[:, 0] * np.cos(t) * g + e[:, 1] * np.sin(t); y = -e[:, 0] * g * np.sin(t) + e[:, 1] * np.cos(t); v = (x - .30) / .24; w = .105 * np.clip(1 - v ** 2, 0, 1) * (1 - .25 * v); k = ss(.0, -.010, np.abs(y) - w) * (np.abs(v) < 1); vein = np.exp(-(y / .009) ** 2) + .5 * np.exp(-((((x * 14 + np.abs(y) * 9) % 1) - .5) / .09) ** 2); z = mix(np.tile(lf, (len(e), 1)), l2, np.clip(vein, 0, 1) * .8); q[k > m] = z[k > m]; m = np.maximum(m, k)
        return m, q
    def bud(e, r3, r4):
        r = np.hypot(*e.T) / .17; a = np.arctan2(e[:, 1], e[:, 0]); pet = .72 + .28 * np.cos(a * 5); m = ss(1.05, .9, r / pet); q = mix(np.tile(cs[-1], (len(e), 1)), C('#e9bd49'), ss(.32, .2, r)); return m, q
    if small: a, k = cellpat(u, p * .52, seed + 3, .5, bud, .55); c = mix(c, 0, 0) if False else c * (1 - a[:, None]) + k * a[:, None]
    a, k = cellpat(u, p, seed, .62, leaves, .86); c = c * (1 - a[:, None]) + k * a[:, None]; a, k = cellpat(u, p, seed, .62, flower, .86); return c * (1 - a[:, None]) + k * a[:, None]
def leopard(uv, bg='#c9954f', p=.036, dark='#1d120d', mid='#8a5426'):
    """豹柄: いびつな輪を3〜4片に割り、すき間に小さな斑"""
    n = len(uv); w = uv + .0035 * np.stack([noise(uv, 60, 1), noise(uv, 60, 2)], 1); c = np.tile(C(bg), (n, 1)) * (1 + .10 * fbm(uv, 25, 3, 3))[:, None]
    def rose(e, r3, r4): a = np.arctan2(e[:, 1], e[:, 0]); e2 = e * [1, 1.25]; r = np.hypot(*e2.T); R = .30 + .10 * r3 + .035 * np.sin(a * 3 + r4 * 6); wd = .085 + .045 * np.sin(a * 2 + r4 * 9); gap = np.cos(a * (3 + (r4 > .5)) + r3 * 6) > -.62; ring = ss(wd, wd - .035, np.abs(r - R)) * gap; inn = ss(R, R - .06, r); return np.maximum(ring, inn * .5), np.where((ring > .4)[:, None], C(dark), C(mid))
    a, k = cellpat(w, p, 5, .55, rose, .97); q = np.where(a > .5, 1, a * 1.5); c = c * (1 - q[:, None]) + k * q[:, None]
    def dot(e, r3, r4): r = np.hypot(e[:, 0], e[:, 1] * 1.5); return ss(.20, .13, r) * (1 - np.minimum(a * 3, 1) if False else 1), np.tile(C(dark), (len(e), 1))
    a2, k2 = cellpat(w + .5 * p, p * .62, 6, .7, dot, .35); a2 = a2 * (a < .05); return c * (1 - a2[:, None]) + k2 * a2[:, None]
kasuri = PT.kasuri

# ---------- 手（形は MakeHuman、しわ・腱・血管は凹凸で足す）
def hands(H, S, lod=(2600, 200)):
    import skinparts as SP; p = SP.hands(H, S, lod); base = p.paint; J = H.J; A = S.get('age', .5); fr = {}; joints = []
    for s in 'lr':
        f = nz(J[f'middle_01_{s}'] - J[f'hand_{s}']); a = nz(J[f'index_01_{s}'] - J[f'pinky_01_{s}']); a = nz(a - f * (a @ f)); n = np.cross(a, f) * (-1 if s == 'l' else 1); fr[s] = (f, a, -n)   # -n = 手の甲
        for g in ('index', 'middle', 'ring', 'pinky'):
            for k, w in (('02', 1.), ('03', .8)): c = J[f'{g}_{k}_{s}']; q = f'{g}_01_{s}' if k == '02' else f'{g}_02_{s}'; joints.append((c, nz(c - J[q]), w, -n))
    def paint(x, V):
        o = base(x, V); P = x.P; h = np.zeros(x.n); dk = np.zeros(x.n); L = x.P[:, 0] > 0
        for c, d, w, bk in joints:   # 指の関節の横じわ（甲側は3本、腹側は1本の深い線）
            r = P - c; m = (r ** 2).sum(1) < .016 ** 2
            if not m.any(): continue
            t = r[m] @ d + .0008 * noise(P[m], 220, 3); up = ss(-.2, .5, x.N[m] @ bk); g = sum(np.exp(-((t - z) / .00055) ** 2) for z in (-.0030, -.0012, .0008, .0027)) * up * (.5 + .9 * A) + 1.2 * np.exp(-(t / .0007) ** 2) * (1 - up); g = g * (.55 + .7 * noise(P[m], 260, 9)); h[m] -= 2.0e-4 * w * g; dk[m] = np.maximum(dk[m], g * .32 * w); h[m] += 5e-4 * np.exp(-(t / .005) ** 2) * up * A
        for s, sd in (('l', L), ('r', ~L)):   # 手の甲: 腱と血管
            f, a, bk = fr[s]; r = P - J['hand_' + s]; up = ss(.15, .6, x.N @ bk) * sd
            for g in ('index', 'middle', 'ring', 'pinky'): e = J[f'{g}_01_{s}'] - J['hand_' + s]; l = np.linalg.norm(e); e = e / l; t = r @ e / l; dd = np.linalg.norm(r - np.outer(r @ e, e) - bk * ((r - np.outer(r @ e, e)) @ bk)[:, None], axis=1); h += 9e-4 * (.35 + .9 * A) * np.exp(-(dd / .0024) ** 2) * ss(.25, .5, t) * ss(1.05, .92, t) * up
            uv = np.stack([r @ a, r @ f], 1) + .004 * np.stack([noise(P, 60, 7), noise(P, 60, 8)], 1); v = np.exp(-(noise(uv, (55, 26), 21) / .10) ** 2) * ss(.02, .04, uv[:, 1]) * ss(.085, .07, uv[:, 1]) * up; h += 5e-4 * v * (.3 + A); o['col'] = mix(o['col'], o['col'] * [.86, .93, .99], v * .5 * (.4 + A))
        o['col'] = o['col'] * (1 - np.clip(dk, 0, 1) * .22)[:, None]; b = o.get('h'); o['h'] = h if b is None else b + h; return o
    X = p.V; q = geo.arap(X, p.f, p.uv, 30); p.uv = q; p.huv = p.M2 @ q; p.uvm = q.copy(); p.huvm = p.huv.copy(); p.density = 1.5 if S.get('hero') else 1.05; p.paint = paint; return p

# ---------- 共通の部品
def skirt_ease(a, b): return lambda t, d: a * t + b * t * np.abs(d[:, 0])
def edgeband(C_, loop, w, paint, name, lod, th=.0018, shift=0., closed=True, **k):
    """縁取りの帯（バイアステープ・ゴム通し）"""
    return GM.ribbon(C_, C_.X[loop], w, th=th, closed=closed, paint=paint, name=name, lod=lod, shift=shift, **k)
def binding(base, trim, cond, w=.0115, h=1.3e-3):
    """縁をくるんだバイアステープ。cond(x) の縁だけ"""
    def p(x, V):
        o = base(x, V); bd = x.a['bd']; k = ss(w + .0006, w - .0006, bd) * cond(x)
        if not k.any(): return o
        q = trim(x, V); g = np.exp(-((bd - w) / .0012) ** 2) * cond(x); s_ = np.exp(-((bd - w + .0022) / .0006) ** 2) * (noise(x.uv, (430, 430), 6) > -.3) * cond(x)
        o['col'] = mix(o['col'], q['col'], k) * (1 - .30 * g * (1 - k) - .15 * s_)[:, None]; o['rough'] = o['rough'] * (1 - k) + q['rough'] * k; o['h'] = (o['h'] * (1 - k) + q['h'] * k) + h * k * np.sqrt(np.clip(1 - (bd / w - .5) ** 2 * 2.6, 0, 1)) - 3e-4 * s_; return o
    return p
def runs(C_, cond):
    """縁のうち cond(b) を満たす続きの点列"""
    out = []
    for l in C_.loops():
        l = np.array(l); m = cond(C_.hb[l], C_.X[l])
        if m.all(): out.append((l, True)); continue
        if not m.any(): continue
        i = np.where(~m)[0][0]; l = np.roll(l, -i); m = np.roll(m, -i); e = np.flatnonzero(np.diff(np.r_[0, m.astype(int), 0]))
        for a, b in zip(e[::2], e[1::2]):
            if b - a > 5: out.append((l[a:b], False))
    return sorted(out, key=lambda q: -len(q[0]))
def topart(C_, name, paint, lod, density=1., key=None, **k): p = GM.to_part(C_, name, paint, lod, density, key=key or (GM.key_top(C_.S, C_) if C_.kind == 'top' else GM.key_pants(C_.S, C_)), **k); p.edge = True; p.cull = True; return p

def bow(C_, at, out, s, paint, name='bow', lod=(420, 40), tail=1.6, w=.020):
    """蝶結び（立ち姿の座標）。帯の輪2つ・垂れ2本・結び目"""
    o = nz(np.array(out, float)); u = nz(np.array([0, 1., 0]) - o * o[1]); x = np.cross(u, o); V, F, U, n0 = [], [], [], 0
    def strip(P, W_, T, w_, u0):
        nonlocal n0
        m = len(P); a = np.concatenate([P - W_ * w_[:, None] / 2, P + W_ * w_[:, None] / 2, P + W_ * w_[:, None] / 2 - T * .0016, P - W_ * w_[:, None] / 2 - T * .0016]); I = np.arange(m - 1); f = np.concatenate([np.stack([p * m + I, p * m + I + 1, q * m + I + 1, q * m + I], 1) for p, q in ((0, 1), (1, 2), (2, 3), (3, 0))] + [[[0, m, 2 * m, 3 * m], [4 * m - 1, 3 * m - 1, 2 * m - 1, m - 1]]]); fn = np.cross(a[f[0, 2]] - a[f[0, 0]], a[f[0, 3]] - a[f[0, 1]])
        if fn @ T[0] < 0: f = f[:, ::-1]
        s_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; V.append(a); F.append(f + n0); U.append(np.concatenate([np.stack([s_, np.full(m, z)], 1) for z in (u0, u0 + w, u0 + w + .002, u0 - .002)])); n0 += len(a)
    for g in (1, -1):
        t = np.linspace(0, 1, 15); lp = 2 * np.pi * t; ex = nz(x * g + u * .18 - .12 * u * (g < 0)); L = s * (1 if g > 0 else .92); r = np.sin(np.pi * t) ; P = at + ex * (L * r ** .8)[:, None] + u * (-.26 * L * np.sin(lp) * -1)[:, None] + o * (.010 + .010 * np.sin(np.pi * t))[:, None] - u * (.10 * L * r ** 2)[:, None]; W_ = nz(np.outer(np.ones(15), o) + ex * .25 * np.sin(lp)[:, None] + u * .12); T = nz(np.cross(np.gradient(P, axis=0), W_)); wd = w * (.45 + .55 * np.clip(r * 1.6, 0, 1)); strip(P, W_, T, wd, g * .03)
        t = np.linspace(0, 1, 9); d = nz(-u + x * g * .30); P = at + d * (s * tail * (1 if g > 0 else .84) * t)[:, None] + o * (.006 + .006 * np.sin(t * 6 + g))[:, None] + x * (g * .008 * np.sin(t * 5))[:, None]; W_ = nz(np.outer(np.ones(9), np.cross(d, o)) + o * (.35 * np.sin(t * 4 + g))[:, None]); T = nz(np.cross(np.outer(np.ones(9), d), W_)); T = T * np.sign(T @ o)[:, None]; strip(P, W_, T, w * (.5 + .5 * np.clip(t * 3, 0, 1)), g * .03 + .1)
    v, f = PR.blob(at + o * .012, (w * .42, w * .55, w * .40), np.stack([x, u, o], 1), 10, 6); V.append(v); F.append(f + n0); U.append(np.stack([v @ x, v @ u + .2], 1)); V, F, U = map(np.concatenate, (V, F, U)); _, _, W, _ = C_.proj(at[None]); return GM.attach(C_, name, V, F, np.tile(W, (len(V), 1)), paint, lod, uv=lambda f_, src, V_, A: (U[src], np.zeros(len(src), int)), sub=False)

def fin(s, P):
    for p in P:
        if p.name.startswith(('trim', 'cuff', 'rib', 'btn')): p.noocc = True
    return s, P

def ume(H, S):
    s = Suit(H); h = H.height; J = H.J
    bt = SH.boots(H, SH.P_boot('#1f2937', sole='#a39a80', mud=.45, gloss=.26), lod=(2600, 260), up=.275)
    pn = GM.pants(s, end=.225, ease=lambda t, G: .010 + .020 * ss(0, .35, t), balloon=lambda t: .022 * np.exp(-((t - .80) / .16) ** 2), grow=lambda t: 1.03 + .05 * t, cuff=.004)
    s.add_layer(bt.hiw, bt.W[np.argsort(bt.src)][:0], bt.f) if False else None
    inn = GM.top(s, hem=s.waist - .07, neck='shirt', sleeve=0., ease=.007, thick=.005, hold=.05, steps=(24, 24), vy=5.05, vw=1.0)
    kp = GM.top(s, hem=J['calf_l'][1] + .10, neck='boat', sleeve=1.86, ease=.020, sl_ease=.030, sq=(.92, 4.70), bslit=lambda y: np.where(y > s_b(s, .06), .10 + .10 * np.sin(np.clip((y - 2.) / 3.4, 0, 1) * 3.14), .10 + .22 * np.clip((s_b(s, .06) - y) / 4, 0, 1)), flare=lambda t, d: t * (.032 + .016 * np.sin(np.arctan2(d[:, 0], d[:, 2]) * 9 + .7) + .010 * np.sin(np.arctan2(d[:, 0], d[:, 2]) * 5 + 2)), grow=1.035, sl_grow=1.05, cuff=.006, bend=.05, waistin=(.024, .022, .0))
    pk = lambda x, V: cloth(x, kasuri(x.uv, '#1c2844', '#b4c0cf', .040), 'hemp', .92, dirt=.12)
    trim = plain('trim', '#a03c2b', 'cotton', .84, seam=False); body0 = lambda x, V: cloth(x, camellia(x.uv, '#d9cfba', ['#8f3a30', '#a4603f', '#7d4354', '#46546d'], .058), 'linen', .90, dirt=.10)
    y0 = s_b(s, -.01); body = binding(body0, trim, lambda x: (x.a['b'][:, 1] > y0) & (x.a['sa'] < .3)); bt.cull = True; bt.sink = .0
    P = [bt, topart(pn, 'pants', pk, (2900, 420, 170), .85), GM.follow(s, topart(inn, 'inner', pk, (1500, 90, 0), .6), kp), topart(kp, 'top', body, (7800, 1500, 460), 1.)]
    for sd in 'lr': P.append(GM.cuffring(kp, sd, w=.030, th=.0035, paint=trim, name='cuff_' + sd, lod=(260, 24), flare=.004, ruffle=.0018))
    for g in (1, -1): P.append(GM.upatch(kp, (g * .92, s_b(s, -.115)), .120, .130, paint=body0, lod=(260, 24), nx=10, ny=10, puff=.004, gape=.007))
    kp.only(True)
    # 前の胴ひも→後ろで蝶結び
    y = lbs(np.array([[0, s.waist, 0]]), np.eye(len(BI))[[BI['spine_01']]], s.M)[0, 1]; sash = GM.girdle(kp, y, .020, paint=trim, name='sash', a0=-172, a1=172, th=.0025, lod=(420, 60)); P.append(sash); P.append(bow(kp, sash.ring(np.pi, 0, .004), (0, .05, -1), .085, trim))
    return fin(s, P)
def s_b(s, dy): 
    """腰線からの高さ[m] → b座標のy[dm]"""
    H = s.H; m = np.abs(s.V1[:, 1] - (s.waist + dy)) < .012; m &= s.sa1 < 0; return float(s.b1[m, 1].mean())

def kiyo(H, S):
    s = Suit(H); h = H.height; J = H.J
    sh = SH.sandals(H, SH.P_band('#6d1f33'), solid('sole', '#2b2422', .7), up_h=.0)
    pn = GM.pants(s, end=J['foot_l'][1] + .012, ease=lambda t, G: .010 + .014 * ss(0, .5, t), grow=1.04, cuff=.012)
    tp = GM.top(s, hem=s.crotch + .015, neck='boat', sleeve=1.96, ease=.022, sl_ease=.020, belly=.012, flare=.012, grow=1.04, sl_grow=1.08, bend=.06)
    lep = lambda x, V: (lambda o: ribh(x, o))(cloth(x, leopard(x.uv, '#bf8c4c', .040), 'jersey', .80, dirt=.0))
    blk = plain('pants', '#1a191d', 'velvet', .74, dirt=.04)
    P = sh + [topart(pn, 'pants', blk, (2700, 420), .7), topart(tp, 'top', lep, (7200, 1500), 1.)]
    P.append(GM.tube_collar(tp, h=.012, r=.0035, paint=lambda x, V: rib(x, cloth(x, '#241712', 'jersey', .8, seam=False)), name='rib', lod=(520, 60), out=-.004))
    for sd in 'lr': P.append(GM.cuffring(tp, sd, w=.040, th=.003, paint=lambda x, V: rib(x, cloth(x, '#241712', 'jersey', .8, seam=False)), name='cuff_' + sd, lod=(300, 30)))
    P.append(pearls(tp, y=4.95, r=.0050)); return fin(s, P)
def ribh(x, o): return o
def rib(x, o, p=.0042, d=5e-4): s_ = np.sin(x.uv[:, 0] / p * 6.283); o['h'] = o['h'] + d * s_; o['col'] = o['col'] * (.90 + .10 * s_)[:, None]; return o
def pearls(C_, y=4.9, r=.005, col='#e6d9bd', n=64, w=.86, drop=.95):
    """真珠風の首飾り（首の後ろから胸へ）"""
    H = C_.S.H; t = np.linspace(-1, 1, n); b = np.stack([np.sin(t * np.pi / 2) * w * .75 * (1 + .25 * np.cos(t * np.pi / 2)), 5.62 - drop * np.cos(t * np.pi / 2) ** .8], 1); T = GM.cKDTree(np.c_[C_.S.cb[:, :2]][C_.S.cb[:, 2] > .15]); X0 = lbs(C_.S.cV, C_.S.cW, C_.S.M)[C_.S.cb[:, 2] > .15]; d, i = T.query(b, k=6); q = 1 / (d + .01); q /= q.sum(1, keepdims=True); P = (X0[i] * q[..., None]).sum(1); P = GM.csmooth(P, 6, False); Q, N, W, _ = C_.proj(P); on = ((P - Q) * N).sum(1) < .006; P = np.where(on[:, None], Q + N * .006, P + [0, 0, .004]); P = GM.csmooth(P, 5, False); P, s_ = GM.resample(P, step=r * 2.02); bd = C_.S.cW; dd, ii = GM.cKDTree(lbs(C_.S.cV, C_.S.cW, C_.S.M)).query(P, k=30); wt = bd[ii].mean(1); wt = GM.csmooth(wt, 10, False); wt /= wt.sum(1, keepdims=True)
    V, F, Wt, U, o = [], [], [], [], 0
    for i, p in enumerate(P): v, f = PR.blob(p, (r, r, r), np.eye(3), 6, 4); V.append(v); F.append(f + o); o += len(v); Wt.append(np.tile(wt[i], (len(v), 1))); U.append((v - p)[:, :2] + [.02, .02])
    V, F, Wt, U = map(np.concatenate, (V, F, Wt, U)); pt = lambda x, V_: dict(col=np.tile(C(col), (x.n, 1)) * (.55 + .45 * np.clip(x.ao, 0, 1))[:, None], rough=.22, skin=0, metal=0.); p = GM.attach(C_, 'pearl', V, F, Wt, pt, (min(len(F) * 2, 1900), 0), uv=lambda f_, src, V_, A: (U[src], np.zeros(len(src), int)), sub=False, density=.8); p.noocc = True; return p
