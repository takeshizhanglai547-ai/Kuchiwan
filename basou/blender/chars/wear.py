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
    def rose(e, r3, r4): a = np.arctan2(e[:, 1], e[:, 0]); e2 = e * [1, 1.25]; r = np.hypot(*e2.T); R = .30 + .10 * r3 + .035 * np.sin(a * 3 + r4 * 6); wd = .085 + .045 * np.sin(a * 2 + r4 * 9); gap = np.cos(a * (3 + (r4 > .5)) + r3 * 6) > -.62; ring = ss(wd, wd - .035, np.abs(r - R)) * gap; inn = ss(R, R - .06, r); return np.maximum(ring, inn * .38), np.where((ring > .4)[:, None], C(dark), C(mid))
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
def vonly(p, x=1.12):
    """重ね着の内側は、襟元の開きから見える所だけ残す（脇や背中で上着を突き抜けない）"""
    b = p.at['b']; h = (np.abs(b[:, 0]) > x) | ((b[:, 2] < .0) & (b[:, 1] < 5.35)); p.hide = h if not hasattr(p, 'hide') else p.hide | h; return p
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
def topart(C_, name, paint, lod, density=1., key=None, **k): p = GM.to_part(C_, name, paint, lod, density, key=key or (GM.key_top(C_.S, C_) if C_.kind == 'top' else GM.key_pants(C_.S, C_)), **k); p.edge = True; p.cull = True if C_.kind == 'top' else (lambda q, y=C_.S.crotch - .02: q.V[:, 1] > y); return p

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
    rg = [p for p in P if hasattr(p, 'ringinfo')]
    if rg: [GM.tuck(s, p, rg) for p in P if getattr(p, 'C', None) is rg[0].host]
    return s, P

def ume(H, S):
    s = Suit(H); h = H.height; J = H.J
    bt = SH.boots(H, SH.P_boot('#1f2937', sole='#a39a80', mud=.30, gloss=.28), lod=(3000, 260), up=.275)
    pn = GM.pants(s, end=.225, ease=lambda t, G: .010 + .020 * ss(0, .35, t), balloon=lambda t: .022 * np.exp(-((t - .80) / .16) ** 2), grow=lambda t: 1.03 + .05 * t, cuff=.004)
    s.add_layer(bt.hiw, bt.W[np.argsort(bt.src)][:0], bt.f) if False else None
    inn = GM.top(s, hem=s.waist - .07, neck='shirt', sleeve=0., ease=.007, thick=.005, hold=.05, steps=(24, 24), vy=5.05, vw=1.0)
    kp = GM.top(s, hem=J['calf_l'][1] + .10, neck='boat', sleeve=1.86, ease=.020, sl_ease=.030, sq=(.92, 4.70), bslit=lambda y: np.where(y > s_b(s, .06), .10 + .10 * np.sin(np.clip((y - 2.) / 3.4, 0, 1) * 3.14), .10 + .22 * np.clip((s_b(s, .06) - y) / 4, 0, 1)), flare=lambda t, d: t * (.032 + .016 * np.sin(np.arctan2(d[:, 0], d[:, 2]) * 9 + .7) + .010 * np.sin(np.arctan2(d[:, 0], d[:, 2]) * 5 + 2)), grow=1.035, sl_grow=1.05, cuff=.006, bend=.05, waistin=(.024, .022, .0))
    pk = lambda x, V: cloth(x, kasuri(x.uv, '#1c2844', '#b4c0cf', .040), 'hemp', .92, dirt=.12)
    trim = plain('trim', '#a03c2b', 'cotton', .84, seam=False); body0 = lambda x, V: cloth(x, camellia(x.uv, '#d9cfba', ['#8f3a30', '#a4603f', '#7d4354', '#46546d'], .058), 'linen', .90, dirt=.10)
    y0 = s_b(s, -.01); body = binding(body0, trim, lambda x: (x.a['b'][:, 1] > y0) & (x.a['sa'] < .3)); bt.cull = True; bt.sink = .0
    P = [bt, arms(H, S, 1.74, (300, 30)), GM.under(s, topart(pn, 'pants', pk, (2000, 420, 170), .85), kp, margin=.085, far=.16), GM.under(s, topart(inn, 'inner', pk, (1000, 90, 0), .6), kp, margin=.035), topart(kp, 'top', body, (5700, 1400, 400), 1.)]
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
    pn = GM.pants(s, end=J['foot_l'][1] - .008, ease=lambda t, G: .010 + .015 * ss(0, .5, t), grow=1.035)
    tp = GM.top(s, hem=s.crotch + .015, neck='boat', sleeve=1.96, ease=.022, sl_ease=.020, belly=.012, flare=.012, grow=1.04, sl_grow=1.08, bend=.06)
    lep = lambda x, V: (lambda o: ribh(x, o))(cloth(x, leopard(x.uv, '#bf8c4c', .031), 'jersey', .80, dirt=.0))
    blk = plain('pants', '#1a191d', 'velvet', .74, dirt=.04)
    P = sh + [GM.under(s, topart(pn, 'pants', blk, (2200, 420, 170), .7), tp, margin=.06, far=.12), topart(tp, 'top', lep, (5100, 1400, 400), 1.)]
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

# ---------- ほかの11人の仕立てに使う道具
def button_front(base, y0, y1, w=.13, open_=False):
    """前立て: 重ねた布の段と2本のステッチ。b座標[dm]の y0(上)→y1(下)"""
    def p(x, V):
        o = base(x, V); b = x.a['b']; k = (b[:, 2] > .2) * ss(y0 + .1, y0, b[:, 1]) * ss(y1 - .05, y1 + .02, b[:, 1]) * (x.a['sa'] < .02); u = b[:, 0]; e = np.exp(-((u - w) / .012) ** 2) * k; st = (np.exp(-((np.abs(u) - w * .80) / .008) ** 2)) * (noise(x.uv, (430, 430), 6) > -.3) * k; o['h'] = o['h'] + 1.1e-3 * ss(w + .008, w - .008, np.abs(u)) * k - 9e-4 * e - 2.5e-4 * st; o['col'] = o['col'] * (1 - .42 * e - .12 * st)[:, None]; return o
    return p
def zipper(base, y0, y1, col='#8d8f90'):
    def p(x, V):
        o = base(x, V); b = x.a['b']; k = (b[:, 2] > .2) * (b[:, 1] < y0) * (b[:, 1] > y1) * (x.a['sa'] < .02); a = np.abs(b[:, 0]); z = (a < .035) * k; t = np.sin(b[:, 1] * 190) * np.sign(b[:, 0]); o['h'] = o['h'] + 1.4e-3 * ss(.14, .11, a) * ss(.03, .05, a) * k + 5e-4 * z * t; o['col'] = mix(o['col'], C(col) * (.7 + .3 * (t > 0))[:, None], z * 1.); o['metal'] = np.where(z, .8, 0.); o['rough'] = np.where(z, .38, o['rough']); g = np.exp(-((a - .045) / .012) ** 2) * k; o['col'] = o['col'] * (1 - .45 * g)[:, None]; return o
    return p
def ribbed(base, cond, w=.035, p_=.0042, col=None, key=None):
    """裾・袖口のリブ編み（縁から w）"""
    def p(x, V):
        o = base(x, V); bd = x.a['bd']; k = ss(w + .0015, w - .0015, bd) * cond(x); r = np.sin(x.uv[:, 0] / p_ * 6.283); c = o['col'] if col is None else np.tile(C(V.get(key, col) if key else col), (x.n, 1)) * (.25 + .75 * np.clip(x.ao, 0, 1))[:, None]; g = np.exp(-((bd - w) / .0018) ** 2) * cond(x); o['col'] = mix(o['col'], c * (.88 + .12 * r)[:, None], k) * (1 - .30 * g)[:, None]; o['h'] = o['h'] + 6e-4 * r * k - 1.0e-3 * g; return o
    return p
hem_ = lambda x: (x.a['b'][:, 1] < 2.6) * (x.a['sa'] < .3) * 1.
neck_ = lambda x: (x.a['b'][:, 1] > 4.2) * (x.a['sa'] < .3) * 1.
opening = lambda x: (x.a['sa'] < .02) * 1.
def denim(key='pants', col='#33435c'):
    def p(x, V):
        q = V.get(key, col); o = cloth(x, q if isinstance(q, str) else q(x), 'denim', .88, dirt=.10, lum=.22, stitch='#a88350'); f = fbm(x.P, 14, 3, 4); y = x.P[:, 1]; h = x.part.meta['h']; fr = ss(.2, .9, x.N[:, 2]); w = fr * (np.exp(-((y / h - .37) / .10) ** 2) + .8 * np.exp(-((y / h - .28) / .035) ** 2)) * (.35 + .4 * f); wh = PT.ridge(np.stack([x.uv[:, 0] * .4, x.uv[:, 1]], 1), 48, 9) * np.exp(-((y / h - .45) / .03) ** 2) * fr; o['col'] = mix(o['col'], C('#94a6bc'), np.clip(w * .45 + wh * .30, 0, .5)) if isinstance(q, str) else o['col']; return o
    return p
def shirt_buttons(C_, ys, col='#e8e2d4', r=.0052, metal=0., x0=0.): return GM.buttons(C_, C_.at([(x0, y) for y in ys], 'f'), r=r, paint=solid(None, col, .35, metal), seg=8)
def pockets(C_, at, w, h, paint, flap=None, lod=(200, 18), side='f', fpaint=None, **k):
    """縫い付けポケット。flap: ふたの高さ[m]"""
    P = []
    for q in at:
        P.append(GM.upatch(C_, q, w, h, paint=paint, lod=lod, nx=7, ny=7, side=side, puff=.0035, gape=.004, **k))
        if flap: P.append(GM.upatch(C_, (q[0], q[1] + (h / 2 - flap * .30) * 10 / C_.S.H.k / 10), w * 1.05, flap, paint=fpaint or paint, lod=(110, 10), nx=6, ny=4, side=side, off=.0055, puff=.002, gape=0., open_=False, shape=lambda g: np.stack([g[:, 0], g[:, 1] - .18 * (1 - np.abs(g[:, 0])) * (g[:, 1] < 0) * -g[:, 1]], 1)))
    return P
def gear(C_, belt, items, name='gear', lod=(500, 60)):
    """帯に付ける箱物。items: (角度[度], (幅,高,奥), 上下のずれ, 塗り)"""
    out = {}
    for ang, sz, dy, pt in items:
        t = np.radians(ang); c = belt.ring(t, dy, sz[2] / 2 + .002); R = np.array([[np.cos(t), 0, np.sin(t)], [0, 1, 0], [-np.sin(t), 0, np.cos(t)]]); v, f = PR.box(c, sz, R, .22); _, _, w, _ = C_.proj(c[None]); out.setdefault(id(pt), [pt, [], [], [], 0]); q = out[id(pt)]; q[1].append(v); q[2].append(f + q[4]); q[3].append(np.tile(w, (len(v), 1))); q[4] += len(v)
    P = []
    for i, (pt, V, F, W, n) in enumerate(out.values()): V, F, W = map(np.concatenate, (V, F, W)); P.append(GM.attach(C_, name + str(i), V, F, W, pt, lod, key=np.arange(len(F)), sub=False, density=.7, flat=False))
    return P
def leatherette(key, col, rough=.5): 
    def p(x, V): o = cloth(x, V.get(key, col) if key else col, 'leather', rough, seam=False, hem=0, crease=.3); return o
    return p
def towel(C_, col='#dcd9cf', key='towel', h=.034, r=.010, out=.012, **k): return GM.tube_collar(C_, h=h, r=r, out=out, lean=-.10, paint=lambda x, V: cloth(x, V.get(key, col), 'towel', .96, seam=False, crease=2.2), name='towel', lod=(520, 50), rows=5, **k)
def reflect(o, m, x): t = np.sin(x.uv[:, 0] * 2600) * np.sin(x.uv[:, 1] * 2600); o['col'] = mix(o['col'], C('#c9ccd0') * (.55 + .45 * np.clip(x.ao, 0, 1))[:, None] * (1 + .10 * t)[:, None], m * .96); o['rough'] = o['rough'] * (1 - m) + .30 * m; o['h'] = o['h'] + 5e-4 * m + 1e-4 * t * m; return o
def gum(H, col, sole, mud, up=.27, gloss=.3, lod=(1700, 220), **k): b = SH.boots(H, SH.P_boot(col, sole=sole, mud=mud, gloss=gloss), lod=lod, up=up, **k); b.cull = True; b.sink = 0.; b.density = .8; return b
def foot(s, p):
    return p   # 靴は衝突の相手にしない（開いた形なので布が荒れる）。裾は足首で止める
def arms(H, S, s0, lod=(420, 70)): import specs; p = specs.skinarm(H, S, s0, lod); p.density = .8; return p

def jiji(H, S):
    s = Suit(H); J = H.J; bt = gum(H, '#34463a', '#b5ab90', .6, up=.265)
    pn = GM.pants(s, end=.235, ease=lambda t, G: .012 + .018 * ss(0, .35, t), balloon=lambda t: .012 * np.exp(-((t - .82) / .13) ** 2), grow=lambda t: 1.03 + .05 * t, cuff=.004)
    tp = GM.top(s, hem=s.crotch + .01, neck='shirt', sleeve=1.93, ease=.022, sl_ease=.020, vy=4.75, vw=1.6, grow=1.04, sl_grow=1.06, cuff=.008, bend=.06)
    chk = lambda x: PT.check(x.uv, '#8d9688', [('#4d5a55', 0, .006, .55), ('#c9c4a8', .5, .002, .8)], .05); sh = plain('top', chk, 'cotton', .90, dirt=.10); body = button_front(sh, 4.8, -2.)
    P = [bt, GM.under(s, topart(pn, 'pants', plain('pants', '#6b665a', 'twill', .90, dirt=.35), (2100, 340, 160), .8), tp, margin=.05, far=.12), topart(tp, 'top', body, (4300, 900, 330), 1.), GM.collar(tp, open_=.045, paint=sh, lod=(420, 50))]
    P.append(shirt_buttons(tp, (4.3, 3.4, 2.5, 1.6, .7))); P += pockets(tp, [(.72, 3.75)], .095, .105, sh)
    for d in 'lr': P.append(GM.cuffring(tp, d, w=.045, th=.003, paint=sh, name='cuff_' + d, lod=(170, 16)))
    P.append(towel(tp)); return fin(s, P)

def baba(H, S):
    s = Suit(H); J = H.J; sh = [foot(s, SH.shoe(H, 2, SH.P_shoe(2, '#6a5a72', '#d8d2c4', mud=.35), lod=(1300, 150)))]
    pn = GM.pants(s, end=J['foot_l'][1] + .03, ease=lambda t, G: .012 + .020 * ss(0, .4, t), balloon=lambda t: .016 * np.exp(-((t - .82) / .15) ** 2), grow=lambda t: 1.03 + .05 * t, cuff=.006)
    tp = GM.top(s, hem=s.crotch + .035, neck='shirt', sleeve=1.93, ease=.016, sl_ease=.022, vy=5.0, vw=1.2, grow=1.035, sl_grow=1.06, cuff=.007, bend=.06)
    vt = GM.top(s, hem=s.crotch + .045, neck='wide', sleeve=.0, ease=.022, vy=2.6, vw=3.4, slit=lambda y: .05 + 0 * y, grow=1.02, bend=.14, hold=.05, thick=.006)
    fl = plain('top', lambda x: PT.floral(x.uv, '#5b4a66', ['#c98ca0', '#d9c3cf', '#a56a86'], .04), 'cotton', .90, dirt=.06); ks = plain('pants', lambda x: PT.kasuri(x.uv, '#3a3346', '#a89cb0', .036), 'hemp', .92, dirt=.2)
    def quilt(x, V):
        c = V.get('vest', '#5a3340'); q = x.uv / .050; a, b = q[:, 0] + q[:, 1], q[:, 0] - q[:, 1]; d = np.minimum(np.abs(a - np.round(a)), np.abs(b - np.round(b))); o = cloth(x, PT.floral(x.uv, c, ['#a88a70', '#c0a98a'], .03, 3, size=.6), 'cotton', .92, crease=.6); o['h'] = o['h'] + 3.0e-3 * np.sqrt(np.clip(d / .5, 0, 1)); g = np.exp(-(d / .05) ** 2); o['col'] = o['col'] * (1 - .28 * g)[:, None]; return o
    tr = lambda x, V: cloth(x, C(V.get('vest', '#5a3340')) * np.full((x.n, 1), .55), 'velvet', .85, seam=False)
    P = sh + [GM.under(s, topart(pn, 'pants', ks, (2100, 340, 160), .8), tp, margin=.024, far=.12), GM.under(s, topart(tp, 'top', fl, (3000, 640, 200), .9), vt, margin=.04), topart(vt, 'vest', binding(quilt, tr, opening, w=.016, h=2.2e-3), (2100, 460, 170), .9), GM.collar(tp, open_=.03, stand=.018, fall=.036, point=.012, paint=fl, lod=(360, 40))]
    for d in 'lr': P.append(GM.cuffring(tp, d, w=.022, th=.003, paint=fl, name='cuff_' + d, lod=(170, 16), ruffle=.0012, flare=.002))
    P += pockets(vt, [(g * .85, 1.35) for g in (1, -1)], .105, .110, quilt); return fin(s, P)

def oyaji(H, S):
    s = Suit(H); J = H.J; sh = foot(s, SH.shoe(H, 3, SH.P_shoe(3, '#2a2624', '#3a332c', mud=.35, gloss=.5), lod=(1300, 150)))
    pn = GM.pants(s, end=J['foot_l'][1] + .020, ease=lambda t, G: .012 + .013 * ss(0, .4, t), grow=1.035)
    tp = GM.top(s, hem=s.crotch + .055, neck='shirt', sleeve=1.96, ease=.026, sl_ease=.026, belly=.008, vy=4.95, vw=1.3, grow=1.05, sl_grow=1.08, cuff=.008, bend=.08)
    wk = plain('top', '#7f8a86', 'twill', .86, dirt=.22); hemr = ribbed(zipper(wk, 5.0, -2.), hem_, w=.045, p_=.007)
    P = [sh, GM.under(s, topart(pn, 'pants', plain('pants', '#5c5f58', 'twill', .88, dirt=.25), (2200, 360, 170), .8), tp, margin=.05, far=.12), topart(tp, 'top', hemr, (4600, 960, 360), 1.), GM.collar(tp, open_=.03, stand=.024, fall=.044, point=.012, spread=.5, paint=wk, lod=(440, 50))]
    P += pockets(tp, [(g * .78, 3.55) for g in (1, -1)], .115, .125, wk, flap=.045); P += pockets(tp, [(g * .95, 1.55) for g in (1, -1)], .120, .115, wk)
    for d in 'lr': P.append(GM.cuffring(tp, d, w=.045, th=.0035, paint=wk, name='cuff_' + d, lod=(170, 16)))
    return fin(s, P)

def okami(H, S):
    s = Suit(H); J = H.J; sh = foot(s, SH.shoe(H, 2, SH.P_shoe(2, '#d2ccc0', '#efebe2', mud=.1), lod=(1300, 150)))
    pn = GM.pants(s, end=J['foot_l'][1] - .008, ease=.007, grow=1.03)
    tp = GM.top(s, hem=s.crotch + .04, neck='crew', sleeve=1.50, ease=.014, sl_ease=.013, grow=1.035, sl_grow=1.05, bend=.06)
    hemy = J['calf_l'][1] + .06; bib = lambda b: .1 * np.where(b[:, 2] > .0, np.maximum(b[:, 1] - 4.85, np.where(b[:, 1] > 2.2, np.abs(b[:, 0]) - (.95 + .55 * np.clip((3.1 - b[:, 1]) / .9, 0, 1) ** 2), -.3)), np.where(b[:, 1] > 2.05, .5, .55 - np.abs(b[:, 0])))
    ap = GM.top(s, hem=hemy, neck='crew', sleeve=.0, only=bib, ease=.020, flare=lambda t, d: t * (.030 + .010 * np.sin(np.arctan2(d[:, 0], d[:, 2]) * 7)), grow=1.01, waistin=(.022, .02, .0), bend=.12, flatf=(s.crotch - .12, s.hip + .02))
    tee = plain('top', lambda x: PT.stripes(x.uv, ['#e6e2d8', '#39496b'], [.016, .009], 1), 'jersey', .90); tee = ribbed(tee, lambda x: neck_(x), w=.016); apn = plain('apron', '#34507a', 'denim', .88, dirt=.12, stitch='#d8cda8'); tr = plain('apron2', '#e2d9c2', 'cotton', .85, seam=False)
    P = [arms(H, S, 1.40), sh, GM.under(s, topart(pn, 'pants', denim(), (2100, 340, 160), .8), ap, margin=.10, far=.16), GM.under(s, topart(tp, 'top', tee, (3300, 720, 260), .95), ap, margin=.05), topart(ap, 'apron', binding(apn, tr, lambda x: 1. * (x.a['b'][:, 1] > -20), w=.010), (2300, 480, 180), 1.)]
    P += pockets(ap, [(g * .55, .95) for g in (1, -1)], .125, .135, apn, lod=(200, 16)); tp.only(True); y = lbs(np.array([[0, s.waist, 0]]), np.eye(len(BI))[[BI['spine_01']]], s.M)[0, 1]; sa = GM.girdle(ap, y, .024, paint=tr, name='sash', a0=-88, a1=88, th=.0025, lod=(200, 26)); P.append(sa)
    sb = GM.girdle(tp, y, .024, paint=tr, name='sash2', a0=82, a1=278, th=.0025, lod=(220, 26)); P += [sb, bow(tp, sb.ring(np.pi, 0, .004), (0, .05, -1), .085, tr, lod=(300, 30))]
    for g in (1, -1): a = ap.at([(g * .86, 4.80)], 'f')[0]; P.append(GM.ribbon(tp, np.array([a, tp.at([(g * .86, 5.0, .55)])[0], tp.at([(g * .84, 5.6, .15)])[0], tp.at([(g * .55, 5.5, -.45)])[0], tp.at([(g * .15, 5.1, -.75)])[0]]), .024, th=.0022, paint=tr, name='trims' + str(g), lod=(130, 16), smooth=3, off=.002, closed=False))
    return fin(s, P)

def wakamono(H, S):
    s = Suit(H); J = H.J; sh = foot(s, SH.shoe(H, 2, SH.P_shoe(2, '#e2ded4', '#eeebe2', mud=.12, gloss=.5), lod=(1400, 160)))
    pn = GM.pants(s, end=J['foot_l'][1] + .020, ease=lambda t, G: .012 + .012 * ss(0, .5, t), grow=lambda t: 1.03 + .05 * t)
    tp = GM.top(s, hem=s.crotch + .03, neck='wide', sleeve=1.97, ease=.032, sl_ease=.032, grow=1.055, sl_grow=1.09, cuff=.007, bend=.10, thick=.005)
    fl = plain('top', '#4d5560', 'fleece', .94, hk=.8); body = ribbed(fl, hem_, w=.055, p_=.0060)
    P = [sh, GM.under(s, topart(pn, 'pants', denim(), (2200, 360, 170), .85), tp, margin=.05, far=.12), topart(tp, 'top', body, (4500, 950, 360), 1.)]
    P.append(GM.upatch(tp, (0, 1.75), .300, .175, paint=fl, lod=(280, 24), nx=12, ny=8, puff=.006, gape=0., open_=False, shape=lambda g: np.stack([g[:, 0] * (1 - .28 * np.clip(g[:, 1], 0, 1)), g[:, 1]], 1), name='pouch'))
    back = lambda th: .55 + .75 * ss(1.2, 2.6, np.abs(th)); P.append(GM.tube_collar(tp, h=.052, r=.022, out=.040, lean=-.25, rows=7, puff=back, nseg=48, paint=lambda x, V: cloth(x, V.get('top', '#4d5560'), 'fleece', .94, seam=False, crease=3.), name='hood', lod=(900, 90)))
    for g in (1, -1): a = tp.at([(g * .28, 5.05)], 'f')[0]; b_ = tp.at([(g * .34, 3.9 - .15 * g)], 'f')[0]; P.append(GM.ribbon(tp, np.array([a, (a + b_) / 2 + [g * .004, 0, 0], b_]), .0055, th=.0045, nw=2, paint=solid(None, '#d8d4ca', .85), name='trimc' + str(g), lod=(80, 0), off=.001, density=.6))
    for d in 'lr': P.append(GM.cuffring(tp, d, w=.055, th=.0035, paint=lambda x, V: rib(x, cloth(x, V.get('top', '#4d5560'), 'jersey', .92, seam=False), .006), name='cuff_' + d, lod=(170, 16)))
    return fin(s, P)

def musume(H, S):
    s = Suit(H); J = H.J; sh = foot(s, SH.shoe(H, 2, SH.P_shoe(2, '#e2ded4', '#eeebe2', mud=.08), lod=(1300, 150)))
    pn = GM.pants(s, end=J['foot_l'][1] - .008, ease=lambda t, G: .0025 + .0035 * ss(.10, .35, t), grow=lambda t: 1.012 + .018 * ss(.10, .35, t))
    inn = GM.top(s, hem=s.crotch + .09, neck='crew', sleeve=0., ease=.008, grow=1.02, steps=(24, 24))
    tp = GM.top(s, hem=s.crotch + .045, neck='shirt', sleeve=1.98, ease=.025, sl_ease=.024, vy=3.3, vw=2.6, grow=1.045, sl_grow=1.07, cuff=.006, bend=.05, flatf=(s.crotch + .02, s.hip + .06))
    kn = plain('top', '#c9a24b', 'fleece', .94, hk=.7, crease=.6); band = lambda x, V: rib(x, cloth(x, V.get('top', '#c9a24b') if isinstance(V.get('top', '#c9a24b'), str) else '#cfc3b2', 'jersey', .92, seam=False), .0045)
    P = [sh, GM.under(s, topart(pn, 'pants', denim(), (2100, 340, 160), .85), tp, margin=.06), vonly(GM.under(s, topart(inn, 'inner', plain('inner', '#ece7dc', 'jersey', .88), (900, 160, 0), .7), tp, margin=.035)), topart(tp, 'top', binding(ribbed(kn, hem_, w=.045), band, lambda x: 1. * (x.a['sa'] < .3) * (x.a['b'][:, 1] > .2), w=.020, h=1.6e-3), (4500, 950, 360), 1.)]
    P.append(shirt_buttons(tp, (2.9, 2.2, 1.5, .8), '#6a4a2c', .0068, x0=.10)); P += pockets(tp, [(g * .95, 1.15) for g in (1, -1)], .100, .100, kn)
    for d in 'lr': P.append(GM.cuffring(tp, d, w=.045, th=.003, paint=band, name='cuff_' + d, lod=(170, 16)))
    return fin(s, P)

def police(H, S):
    s = Suit(H); J = H.J; sh = foot(s, SH.shoe(H, 3, SH.P_shoe(3, '#17171a', '#101012', mud=.08, gloss=.28), lod=(1300, 150)))
    tp = GM.top(s, hem=s.waist - .05, neck='shirt', sleeve=1.95, ease=.014, sl_ease=.018, vy=5.15, vw=1.0, grow=1.03, sl_grow=1.06, cuff=.007, waistin=(.010, .03, .0))
    pn = GM.pants(s, end=J['foot_l'][1] + .020, ease=lambda t, G: .011 + .010 * ss(0, .4, t), grow=1.035, wease=.014)
    vt = GM.top(s, hem=s.hip + .055, neck='wide', sleeve=.0, ease=.032, vy=4.5, vw=1.3, grow=1.0, bend=.14, hold=.05, thick=.006)
    st = plain('top', '#9db7cf', 'cotton', .84); body = button_front(st, 5.2, -2.); nv = plain('vest', '#1d2532', 'twill', .82, lum=.16); tr = plain(None, '#10151e', 'cotton', .8, seam=False); v0 = binding(zipper(nv, 4.6, -3., '#3b3f45'), tr, opening, w=.012)
    def vest(x, V): o = v0(x, V); b = x.a['b']; m = ss(.93, .91, np.abs(b[:, 0])) * ss(.17, .155, np.abs(b[:, 1] - 4.25)) * (b[:, 2] < .1); return reflect(o, m, x)
    blk = solid(None, '#15161a', .42); lea = leatherette(None, '#17181b', .42)
    P = [sh, topart(pn, 'pants', plain('pants', '#1e2636', 'twill', .84), (2100, 340, 160), .8), GM.under(s, topart(tp, 'top', body, (3000, 640, 200), .9), vt, margin=.035), topart(vt, 'vest', vest, (1900, 420, 170), .95), GM.collar(tp, open_=.012, paint=st, lod=(560, 44), over=(vt,))]
    P += pockets(vt, [(g * .78, 3.55) for g in (1, -1)], .105, .115, nv, flap=.045, lod=(160, 14)); P += pockets(vt, [(g * .88, 1.75) for g in (1, -1)], .125, .130, nv, flap=.050, lod=(160, 14))
    y = lbs(np.array([[0, s.hip + .045, 0]]), np.eye(len(BI))[[BI['pelvis']]], s.M)[0, 1]; bl = GM.girdle(pn, y - .02, .045, paint=lea, name='belt', th=.004, lod=(300, 40), off=.002); P.append(bl); P += gear(pn, bl, [(72, (.050, .085, .034), -.012, lea), (102, (.055, .150, .044), -.055, lea), (-78, (.042, .090, .034), -.015, lea), (-112, (.055, .070, .036), -.01, lea), (150, (.050, .060, .030), 0, blk)])
    P.append(GM.patch(vt, (-.80, 4.72), .034, .062, th=.016, paint=blk, name='mic', lod=(70, 0), open_=False, puff=.004)); P.append(GM.patch(vt, (.58, 4.34), .052, .020, th=.003, paint=solid(None, '#c9a648', .3, .9), name='badge', lod=(50, 0), open_=False))
    for g in (1, -1): a = tp.at([(g * 1.32, 5.49, .15)])[0]; b_ = tp.at([(g * 1.75, 5.35, .15)])[0]; P.append(GM.ribbon(tp, np.array([a, (a + b_) / 2, b_]), .040, th=.003, paint=plain(None, '#1c2536', 'twill', .8, seam=False), name='epau' + str(g), lod=(70, 10), off=.001))
    for d in 'lr': P.append(GM.cuffring(tp, d, w=.050, th=.003, paint=st, name='cuff_' + d, lod=(170, 16)))
    return fin(s, P)

def riot(H, S):
    s = Suit(H); J = H.J; bt = gum(H, '#15161a', '#0e0e10', .25, up=.250, gloss=.42, lod=(1300, 170))
    pn = GM.pants(s, end=.235, ease=lambda t, G: .014 + .024 * ss(0, .4, t), balloon=lambda t: .022 * np.exp(-((t - .80) / .14) ** 2), grow=lambda t: 1.03 + .04 * t, cuff=.004)
    tp = GM.top(s, hem=s.crotch + .05, neck='high', sleeve=1.95, ease=.020, sl_ease=.022, grow=1.04, sl_grow=1.07, cuff=.008)
    vt = GM.top(s, hem=s.hip + .035, neck='crew', sleeve=.0, ease=.046, grow=1.0, bend=.14, hold=.05, thick=.008, steps=(30, 30))
    ny = plain('pants', '#1b2130', 'twill', .88, dirt=.10); nt = plain('top', '#1b2130', 'twill', .88); v0 = binding(plain('vest', '#151a24', 'cord', .75, hk=.5, lum=.18), plain(None, '#0c0e13', 'cotton', .75, seam=False), opening, w=.014, h=2.5e-3)
    def vest(x, V):
        o = v0(x, V); b = x.a['b']; y = b[:, 1]
        for k in (3.1, 2.65, 2.2, 1.75, 1.3): e = np.abs(y - k); w = ss(.10, .08, e); o['h'] = o['h'] + 1.6e-3 * w; o['col'] = o['col'] * (1 + .12 * w - .3 * np.exp(-((e - .10) / .02) ** 2))[:, None]
        return reflect(o, ss(1.05, 1.03, np.abs(b[:, 0])) * ss(.20, .185, np.abs(y - 4.1)) * (b[:, 2] < .1), x)
    hard = lambda x, V: dict(col=np.tile(C('#101215'), (x.n, 1)) * (1 + .3 * ss(.3, .6, fbm(x.P, 70, 4)))[:, None] * (.3 + .7 * np.clip(x.ao, 0, 1))[:, None], rough=np.clip(.36 + .25 * fbm(x.P, 60, 4), .2, .8), skin=0, metal=0.)
    P = [bt, GM.under(s, topart(pn, 'pants', ny, (2100, 340, 160), .8), tp, margin=.05, far=.12), GM.under(s, topart(tp, 'top', nt, (2700, 580, 200), .85), vt, margin=.035, far=.10), topart(vt, 'vest', vest, (1700, 380, 160), .9)]
    P += pockets(vt, [(g * .60, 2.2) for g in (1, 0, -1)], .070, .115, hard, flap=.04, lod=(110, 10)); y = lbs(np.array([[0, s.hip + .02, 0]]), np.eye(len(BI))[[BI['pelvis']]], s.M)[0, 1]; bl = GM.girdle(tp, y - .005, .048, paint=leatherette(None, '#101114', .5), name='belt', th=.004, lod=(280, 40), off=.003); P.append(bl); P += gear(tp, bl, [(88, (.055, .15, .044), -.055, hard), (-85, (.05, .09, .04), -.02, hard), (-120, (.06, .08, .04), -.01, hard)])
    for d in 'lr': P.append(GM.cuffring(tp, d, w=.045, th=.003, paint=nt, name='cuff_' + d, lod=(150, 14)))
    import specs; pd = specs.pad(H, s, hard); P.append(pd); return fin(s, P)

def saionji(H, S):
    s = Suit(H); J = H.J; sh = foot(s, SH.shoe(H, 1, SH.P_shoe(1, '#3a1d17', '#17100d', mud=0, gloss=.20), lod=(1300, 150)))
    pn = GM.pants(s, end=J['foot_l'][1] + .020, ease=lambda t, G: .010 + .010 * ss(0, .4, t), grow=1.035)
    inn = GM.top(s, hem=s.waist - .04, neck='high', sleeve=0., ease=.010, steps=(20, 20), hold=.05)
    gw = GM.top(s, hem=J['calf_l'][1] - .14, neck='shirt', sleeve=1.95, ease=.026, sl_ease=.034, vy=2.5, vw=3.6, slit=lambda y: .012 + .16 * ss(1.6, -6., y), flare=lambda t, d: t * (.050 + .014 * np.sin(np.arctan2(d[:, 0], d[:, 2]) * 7 + .4)), grow=1.04, sl_grow=1.08, waistin=(.026, .03, .0), bend=.06)
    asc = plain('ascot', lambda x: mix(np.tile(C('#8f7a3c'), (x.n, 1)), C('#e6dcc0'), ss(.22, .16, PT.cells(x.uv, 55, 3, 0)[0])), 'satin', .45, crease=3.)
    def brocade(x, V): q = x.uv / .062; c = C(V.get('gown', '#5a1220')); d = np.abs(np.sin(q[:, 0] * np.pi) * np.cos(q[:, 1] * np.pi * .7) + .35 * np.sin(q[:, 1] * 5 + q[:, 0] * 3)); k = ss(.38, .44, d); o = cloth(x, np.tile(c, (x.n, 1)) * (1 + .40 * k)[:, None], 'satin', .55, hem=.02); o['rough'] = o['rough'] - .18 * k; o['h'] = o['h'] + 2.5e-4 * k; return o
    sw = plain('shawl', '#241015', 'velvet', .50, seam=False, lum=.05)
    P = [sh, GM.under(s, topart(pn, 'pants', plain('pants', '#2a2c33', 'twill', .8), (1700, 300, 140), .7), gw, margin=.12, far=.18), vonly(GM.under(s, topart(inn, 'inner', asc, (900, 120, 0), .7), gw, margin=.03)), topart(gw, 'gown', binding(brocade, sw, lambda x: 1. * (x.a['sa'] < .3), w=.020), (5000, 1100, 420), 1.)]
    r = runs(gw, lambda b, X: (b[:, 1] > 2.4)); 
    if r: P.append(GM.ribbon(gw, gw.X[r[0][0]], .072, th=.007, nw=4, closed=r[0][1], paint=sw, name='shawl', lod=(700, 90), shift=0., off=.003, smooth=10, wfn=lambda t: .55 + .45 * np.sin(np.pi * np.clip(t, 0, 1)) ** .5))
    P.append(GM.tube_collar(inn, h=.045, r=.007, lean=.05, rows=5, paint=asc, name='ascot', lod=(380, 40)))
    for d in 'lr': P.append(GM.cuffring(gw, d, w=.085, th=.005, flare=.006, paint=sw, name='cuff_' + d, lod=(200, 20)))
    y = lbs(np.array([[0, s.waist, 0]]), np.eye(len(BI))[[BI['spine_01']]], s.M)[0, 1]; gw.only(True); sa = GM.girdle(gw, y, .045, paint=sw, name='sash', th=.004, lod=(340, 44)); P += [sa, bow(gw, sa.ring(.12, 0, .004), (0, .05, 1), .060, sw, lod=(300, 30), tail=4.2, w=.034)]
    P += pockets(gw, [(g * 1.0, 1.0) for g in (1, -1)], .135, .150, brocade, lod=(160, 14)); return fin(s, P)

def P_jika(col='#1b1d22', sole='#8a6a48'):
    """地下足袋: 指の割れ目、こはぜ、縫い目、ゴム底の段"""
    def f(x, V):
        o = cloth(x, V.get('shoe', col), 'twill', .90, dirt=.35, crease=1.6); hy = x.a['hy']; h = ss(.030, .024, hy); o['col'] = mix(o['col'], C(V.get('sole', sole)) * (.7 + .3 * fbm(x.P, 60, 3))[:, None] * (.4 + .6 * np.clip(x.ao, 0, 1))[:, None], h); o['h'] = o['h'] + 1.8e-3 * h; g = np.exp(-((hy - .031) / .0018) ** 2); o['col'] = o['col'] * (1 - .35 * g)[:, None]; sp = x.a['split']; k = np.exp(-(sp / .0018) ** 2) * (hy < .075); o['col'] = o['col'] * (1 - .75 * k)[:, None]; o['h'] = o['h'] - 4.5e-3 * np.exp(-(sp / .0035) ** 2) * (hy < .075)
        kz = x.a['koh']; m = (np.abs(kz) < .010) * (hy > .10) * (np.abs(((hy - .10) / .024) % 1 - .5) < .16); o['col'] = mix(o['col'], C('#b9b3a2'), m * .9); o['metal'] = m * .8; o['rough'] = np.where(m, .35, o['rough']); o['h'] = o['h'] + 1.2e-3 * m; md = ss(.07, .0, hy + .03 * fbm(x.P, 30, 4, 5)) * .6; o['col'] = mix(o['col'], C('#85745a') * (1 + .15 * fbm(x.P, 110, 3))[:, None], md); return o
    return f
def jikatabi(H, top=.20, lod=(1700, 200)):
    """体の足形に厚みを付け、つま先を二つに割り、底を平らに張り出す"""
    p0 = SH.sock(H, P_jika(), top, name='shoes', lod=lod, th=.0055); V, f, W = p0.hiw[:p0.M.shape[1]].copy(), None, None; g = p0.src; n = g.max() + 1; Vb = np.zeros((n, 3)); Vb[g] = p0.V; Wb = np.zeros((n, p0.W.shape[1])); Wb[g] = p0.W; F0 = g[p0.f]; hy0 = Vb[:, 1].min(); sp = np.full(n, 1.); kz = np.full(n, 1.)
    for sd in 'lr':
        fr = SH.footframe(H, sd); m = (Vb[:, 0] > 0) == (sd == 'l'); a = Vb[m] @ fr['f']; b = Vb[m] @ fr['r']; sg = 1 if sd == 'l' else -1; mid = (fr['b0'] + fr['b1']) / 2 - sg * .008 * 1.; fwd = ss(fr['a1'] - .062, fr['a1'] - .025, a); d = b - mid + 0; sp[m] = np.where(fwd > .02, np.abs(d), 1.); up = Vb[m][:, 1] - hy0; pinch = fwd * np.exp(-(d / .006) ** 2); q = Vb[m]; q[:, 1] -= pinch * np.clip(up - .010, 0, 1) * .55; q -= np.outer(pinch * .010, fr['f']); lo = ss(.028, .012, up); q[:, 1] = np.where(up < .012, hy0 - .008, q[:, 1]); c = np.array([(fr['a0'] + fr['a1']) / 2]); q += np.outer(lo * .003 * np.sign(d), fr['r']); Vb[m] = q; A = H.J['foot_' + sd]; kz[m] = np.where((Vb[m][:, 0] - A[0]) * sg < 0, Vb[m][:, 2] - A[2], 1.)
    hy = Vb[:, 1] - Vb[:, 1].min(); u = np.unique(F0)
    def key(V_, ff, at): c = V_[ff].mean(1); nn = GM.normals(V_, GM.tri(ff))[ff].mean(1); return np.where(c[:, 0] > 0, 0, 2) + (nn[:, 1] < -.5) * (c[:, 1] < V_[:, 1].min() + .035)
    p = Part('shoes', Vb, F0, Wb, P_jika(), lod, key=key, cc=True, attr=dict(hy=hy, split=sp, koh=kz), density=.9); p.edge = True; p.cull = True; return p

def worker(H, S):
    s = Suit(H); J = H.J; bt = jikatabi(H, .21)
    pn = GM.pants(s, end=J['foot_l'][1] + .12, ease=lambda t, G: .014 + .040 * ss(.1, .5, t), balloon=lambda t: .034 * np.exp(-((t - .72) / .22) ** 2), grow=lambda t: 1.05 + .06 * t, cuff=.008, bend=.06)
    tp = GM.top(s, hem=s.crotch + .05, neck='crew', sleeve=1.96, ease=.011, sl_ease=.012, grow=1.03, sl_grow=1.05, cuff=.005)
    vt = GM.top(s, hem=s.hip + .045, neck='wide', sleeve=.0, ease=.030, vy=3.6, vw=2.2, slit=lambda y: .035 + 0 * y, grow=1.01, bend=.14, hold=.05)
    te = ribbed(plain('top', '#23262c', 'jersey', .90, dirt=.25), neck_, w=.018); hv = binding(plain('vest', '#c8d42a', 'cotton', .80, dirt=.12, hk=1.6), plain(None, '#2a2d2e', 'cotton', .8, seam=False), opening, w=.012)
    def vest(x, V): o = hv(x, V); b = x.a['b']; m = np.maximum(ss(.24, .225, np.abs(b[:, 1] - 1.9)), ss(.19, .175, np.abs(np.abs(b[:, 0]) - .86)) * (b[:, 1] > 1.9)); return reflect(o, m, x)
    lea = leatherette(None, '#5a4028', .70); st = solid(None, '#8b8d90', .35, .9)
    P = [bt, GM.under(s, topart(pn, 'pants', plain('pants', '#4a3a5c', 'twill', .90, dirt=.35), (2600, 420, 180), .85), tp, margin=.05, far=.12), GM.under(s, topart(tp, 'top', te, (2700, 580, 200), .85), vt, margin=.035), topart(vt, 'vest', vest, (1800, 400, 170), .9)]
    y = lbs(np.array([[0, s.hip + .03, 0]]), np.eye(len(BI))[[BI['pelvis']]], s.M)[0, 1]; bl = GM.girdle(tp, y - .005, .045, paint=lea, name='belt', th=.0045, lod=(300, 40), off=.003); P.append(bl); P += gear(tp, bl, [(98, (.085, .140, .050), -.055, lea), (-98, (.075, .110, .045), -.045, lea), (150, (.05, .08, .04), -.02, lea), (106, (.018, .17, .018), .01, st), (92, (.014, .15, .014), .02, st)])
    P.append(towel(tp, '#d8d5ca')); 
    for d in 'lr': P.append(GM.cuffring(tp, d, w=.030, th=.0025, paint=lambda x, V: rib(x, cloth(x, V.get('top', '#23262c'), 'jersey', .9, seam=False)), name='cuff_' + d, lod=(150, 14)))
    return fin(s, P)

def jockey(H, S):
    s = Suit(H); J = H.J; bt = gum(H, '#121114', '#1c1614', .12, up=.385, gloss=.20, slim=.001, wide=1.09, lod=(1800, 220))
    pn = GM.pants(s, end=.366, ease=lambda t, G: .0045 - .0035 * ss(.55, .8, t), grow=1.01, cuff=.001)
    tp = GM.top(s, hem=s.hip + .02, neck='high', sleeve=1.96, ease=.024, sl_ease=.028, grow=1.05, sl_grow=1.09, cuff=.005, waistin=(.012, .03, -.03), bend=.04)
    def silk(x, V):
        b = x.a['b']; a, c = C(V.get('silk', '#b52a2a')), C(V.get('silk2', '#f1efe8')); th = np.arctan2(b[:, 0], b[:, 2] - .3); arm = x.a['sa'] > .0; q = th / (2 * np.pi) * 8; w = (b[:, 1] - 1.2) / 1.05; dia = ss(.37, .355, np.abs(q - np.round(q)) + np.abs(w - np.round(w))); hoop = ss(-.03, .03, np.sin(x.a['sa'] * 3.2 * np.pi)); k = np.where(arm, hoop, dia); return cloth(x, mix(np.tile(a, (x.n, 1)), c, k), 'satin', .40, crease=2.2)
    st = plain('silk', '#b52a2a', 'satin', .42, seam=False)
    P = [bt, GM.under(s, topart(pn, 'pants', plain('pants', '#e9e7e0', 'jersey', .72, dirt=.10), (2000, 320, 150), .85), tp, margin=.05, far=.12), topart(tp, 'top', button_front(silk, 5.6, -3., .08), (4600, 960, 360), 1.), GM.tube_collar(tp, h=.030, r=.004, paint=st, name='rib', lod=(360, 40))]
    y = lbs(np.array([[0, s.hip + .035, 0]]), np.eye(len(BI))[[BI['pelvis']]], s.M)[0, 1]; P.append(GM.girdle(tp, y, .030, paint=plain('silk2', '#f1efe8', 'jersey', .8, seam=False), name='belt', th=.003, lod=(260, 36)))
    for d in 'lr': P.append(GM.cuffring(tp, d, w=.032, th=.003, paint=st, name='cuff_' + d, lod=(150, 14)))
    return fin(s, P)
