"""登場人物の仕様。build(name) → dict(H, parts, variants, lens, meta)"""
import numpy as np
import garments as GM, hair as HR, skinparts as SP, props as PR, paint as PT, faces as FC, wear as WR
from human import Human, BI
from garments import Suit
from paint import C, cl, seams, ss, mix, noise, fbm

T_ = lambda s: [(a if '/' in a else a, float(b)) for a, b in (q.split(':') for q in s.split())]
def F(s):
    """'hair/x:0.5' 形式の顔ターゲット列"""
    return T_(s)

OLD = 'head/head-age-incr:.7 eyes/{lr}-eye-bag-incr:.6 mouth/mouth-laugh-lines-in:.7 mouth/mouth-upperlip-volume-decr:.5 '
FEET = 'feet/{lr}-foot-scale-decr:.2 '

def flesh(H, S, lod0=0, lod1=0, hero=False, hands=True, teethlow=False, chest=5.05, handlod=None):
    """頭・髪（grp='head'/'hair' で headpack が抜き取る）＋遠景用の簡易頭＋手"""
    FC.setalt(H, S); S['hero'] = hero; ps, S['lens'] = SP.headset(H, S, hero, S['id'] == 'ume'); ps += FC.hairset(H, S, hero); ps.append(WR.hands(H, S, handlod or ((2700, 240) if hero else (1800, 170)))); return ps
def plug(H):
    """口の奥の暗がり（開けた口から頭の内側が見えるのを防ぐ）"""
    from core import Part
    t = H.V[np.unique(H.group('helper-upper-teeth'))]; v, f = PR.blob(np.array([0, t[:, 1].min() - .004, t[:, 2].max() - .024]), np.array([.025, .023, .009]), nu=8, nv=5); W = np.zeros((len(v), H.W.shape[1])); W[:, BI['head']] = 1
    return Part('plug', v, f, W, lambda x, V: dict(col=np.tile(C('#2a0d0b'), (x.n, 1)), rough=.95, skin=0), (60, 0), density=.1, lod0only=True)

def fringe(H, S, n, L, W, cond=None, sign=1, lift=.35, droop=.25, seed=3, curlk=0, dens=.10, seg=3, name=None):
    p, nn, b = HR.scatter(S, cond or (lambda b, s: (s < .09) & (s > -.02) & (b[:, 1] > 6.5)), n, seed); k = ~((np.abs(b[:, 0]) > .72) & (b[:, 2] < .85) & (b[:, 2] > .2) & (b[:, 1] < 7.6)); p, nn = p[k], nn[k]; return HR.cards(H, S, p, HR.flow(S, p, nn, sign), nn, L, W, None, lift=lift, droop=droop, curlk=curlk, seed=seed, density=dens, seg=seg)

# ---- 服の塗り。V は変種の辞書
def P_boot(x, V): return PT.rubber(x, V)
def P_kappo(x, V):
    """花柄の割烹着。衿・袖口・紐は柿色。背中は合わせが開いて下の絣が見える"""
    b = x.a['b']; J = x.part.meta; y = x.P[:, 1]; arm = x.a['sa'] > -.02; tr = C(V.get('trim', '#b5432b')); o = cl(x, PT.floral(x.uv, V.get('top', '#e9ddc6'), V.get('flo', ['#c2452f', '#35507c', '#d08a2e', '#b5576a']), .047, 5, V.get('leaf', '#5d7a52'), 1.15), .88, 2.0, wear=.03, stain=.10); o = seams(x, o)
    for s in (-1, 1): o = PT.pocket(x, o, .45 if s > 0 else -1.55, 1.55 if s > 0 else -.45, -2.0, -.7)
    k = np.exp(-((y - J['wy'] - .015) / .014) ** 4) * ~arm; o['h'] = o['h'] + 1.6e-3 * k; o['col'] = mix(o['col'], tr * PT.fold_shade(x), k * .95)
    e = x.a['bd']; t = ss(.017, .015, e) * (arm | (y > J['wy'] + .1)); o['col'] = mix(o['col'], tr * PT.fold_shade(x), t); o['h'] = o['h'] + 8e-4 * t
    bk = (x.P[:, 2] < J['cz'] - .03) & ~arm; d = y - J['wy'] - .015; g = np.where(d > 0, .012 + .040 * np.sin(np.clip(d / .27, 0, 1) * np.pi), .012 + .26 * np.clip(-d, 0, 1)); q = np.abs(x.P[:, 0]) - g; op = ss(.0015, -.0015, q) * bk * (k < .5); ed = np.exp(-((q - .010) / .0016) ** 2) * bk; u = PT.kasuri(x.uv, V.get('kas', '#1b2640'), V.get('kas2', '#aab6c4'), .030) * PT.fold_shade(x) * (1 - .45 * ss(-.018, 0, q))[:, None]
    o['col'] = mix(o['col'] * (1 - .3 * ed)[:, None], u, op); o['h'] = o['h'] - 2.2e-3 * op; return o
def P_kasuri(x, V): return cl(x, PT.kasuri(x.uv, V.get('kas', '#1b2640'), V.get('kas2', '#aab6c4'), V.get('kasp', .042)), .92, 1.7, stain=.15)
def P_collar(x, V):
    t = x.a.get('t'); o = cl_plain(x, V.get('collar', '#1b2640')); return o
def cl_plain(x, c, r=.9): return dict(col=PT.fold_shade(x) * np.tile(C(c), (x.n, 1)) * (1 + .06 * fbm(x.P, 60, 3))[:, None], rough=r, skin=0, h=PT.weave(x) * 5e-5)
def fab(key, dflt, rough=.86, f=1.6, extra=None, **k):
    """V[key] が色なら無地、関数なら柄"""
    def p(x, V):
        q = V.get(key, dflt); o = cl(x, q(x) if callable(q) else q, rough, f, **k); o = seams(x, o) if ('sa' in x.a or 'ang' in x.a) else o; return extra(x, V, o) if extra else o
    return p
def flat(key, dflt, rough=.8, metal=0, fz=0): return lambda x, V: dict(col=PT.fold_shade(x) * np.tile(C(V.get(key, dflt)), (x.n, 1)) * (1 + .06 * fbm(x.P, 45, 3))[:, None], rough=rough, metal=metal, skin=0, h=fz * noise(x.P, 300, 2))
def placket(x, V, o, y0=5.6, y1=-1.0, w=.13, ys=(5.2, 4.3, 3.4, 2.5, 1.6, .7), bc='#e8e2d4', r=.055):
    b = x.a['b']; fr = b[:, 2] > .25; k = fr & (b[:, 1] < y0) & (b[:, 1] > y1); e = np.exp(-((np.abs(b[:, 0]) - w) / .018) ** 2) * k; o['col'] = o['col'] * (1 - .25 * e)[:, None]; o['h'] = o['h'] + 5e-4 * (np.abs(b[:, 0]) < w) * k; return PT.buttons(x, r, ys, 0, V.get('btn', bc))(o)
def openline(x, o, y0=5.4, y1=-1.2, depth=1.): b = x.a['b']; k = (b[:, 2] > .25) & (b[:, 1] < y0) & (b[:, 1] > y1); e = np.exp(-(b[:, 0] / .022) ** 2) * k; o['col'] = o['col'] * (1 - .6 * e * depth)[:, None]; o['h'] = o['h'] - 1.4e-3 * e; return o
def ribs(x, o, cond, f=520): k = cond * 1.0; r = np.sin((x.uv[:, 0]) * f * 1.0) * k; o['h'] = o['h'] + 4e-4 * r; o['col'] = o['col'] * (1 + .06 * r)[:, None]; return o

def curlhair(H, S, thick, lod, cards=90, lump=.012, dens=.55, L=.03, W=.022, line='normal'):
    c = HR.cap(H, S, lambda b, s: thick * (.55 + .45 * ss(0, .5, s)), lod, lump=lump, pole=(0, 8.5, .1), curl=.8, density=dens, taper=.16); return [c, fringe(H, S, cards, L, W, cond=lambda b, s: (s > -.01), lift=.42, droop=.6, curlk=1.6, dens=.08, seg=2, sign=1)]
def shorthair(H, S, thick, lod, cards=60, L=.045, W=.022, pole=(0, 8.45, -.05), top=.012, lift=.4, dens=.45, side=None, cond=None, cd=.3):
    fn = lambda b, s: (thick + top * ss(7.7, 8.3, b[:, 1])) * (.6 + .4 * ss(0, .4, s)); c = HR.cap(H, S, fn, lod, lump=.004, pole=pole, density=dens, freq=60, taper=.2); return [c, fringe(H, S, cards, L, W, cond=cond or (lambda b, s: (s > -.02) & ((s < .10) | (b[:, 1] > 7.9))), lift=lift, droop=cd, dens=.13, seg=2, seed=S.get('seed', 3))]

def ume():
    H = Human(dict(gender=0, age=.95, muscle=.35, weight=.60, height=.2), FC.targets('ume'), 1.48, lift=.018)
    S = FC.skin('ume')
    s, wr = WR.ume(H, S)
    return dict(H=H, S=S, parts=flesh(H, S, hero=True) + wr, variants=[dict()], lens=S['lens'], hero=True, stoop=.20, blink=.62)

def kiyo():
    H = Human(dict(gender=0, age=.93, muscle=.35, weight=.78, height=.25, cup=.7), FC.targets('kiyo'), 1.52, lift=.018)
    S = FC.skin('kiyo')
    s, wr = WR.kiyo(H, S)
    return dict(H=H, S=S, parts=flesh(H, S, hero=True) + wr, variants=[dict()], hero=True, stoop=.07, blink=.8)

def jiji():
    H = Human(dict(gender=1, age=.97, muscle=.35, weight=.36, height=.3), FC.targets('jiji'), 1.60, lift=.018)
    S = FC.skin('jiji')
    s, wr = WR.jiji(H, S)
    capp = PR.lathe(H, [(1.09, 7.60), (1.10, 7.8), (1.08, 8.1), (.98, 8.42), (.70, 8.64), (.36, 8.72), (.06, 8.74)], paint=P_cap, name='cap', lod=(420, 50), scale=(1.03, 1.02), density=1.0); br = PR.brim(H, y=7.68, out=.62, drop=.10, paint=P_visor, r0=1.10, density=.8); hr = []
    chk = lambda bg, a, b, p=.05: (lambda x: PT.check(x.uv, bg, [(a, 0, .006, .55), (b, .5, .002, .8)], p)); vs = [dict(), dict(top='#b9b09a', collar='#a89f88', pants='#4a4f58', cap='#c9c2b0', towel='#9db4c4'), dict(top=chk('#7c5a4a', '#3c2f2c', '#c8a878'), collar='#6b4d40', pants='#5b5a45', cap='#2c3a58', towel='#e6e0d0')]
    return dict(H=H, S=S, parts=flesh(H, S) + wr + [capp, br], variants=vs, stoop=.24, blink=.62, alt=FC.alt('jiji'))
def P_visor(x, V):   # つば: 外周に沿う5本のステッチ
    c = np.tile(C(V.get('cap', '#3f5a46')), (x.n, 1)) * (1 + .08 * fbm(x.P, 50, 3))[:, None]; q = x.P - x.P[x.P[:, 2].argmax()] * [0, 1, 1] + [0, 0, .5]; r = np.hypot(q[:, 0], q[:, 2]); f = ((.5 - r) / .0085) % 1; st = np.exp(-((f - .5) / .11) ** 2) * ((.5 - r) < .045) * (np.sin(np.arctan2(q[:, 0], q[:, 2]) * 700) > -.3); return dict(col=c * (1 + .28 * st)[:, None], rough=.88, skin=0, h=PT.weave(x) * 5e-5 - 3e-4 * np.exp(-((f - .5) / .2) ** 2) * ((.5 - r) < .045))
def P_cap(x, V):
    th, l = x.a['th'], x.a['l']; o = dict(col=np.tile(C(V.get('cap', '#3f5a46')), (x.n, 1)) * (1 + .08 * fbm(x.P, 50, 3))[:, None] * PT.fold_shade(x), rough=.88, skin=0, h=PT.weave(x) * 5e-5); s = np.abs(np.sin(th * 3)); k = ss(.06, .0, s) * (x.a['j'] > .6); o['h'] -= 6e-4 * k; o['col'] = o['col'] * (1 - .25 * k)[:, None]; b = ss(.55, .45, x.a['j']); o['col'] = o['col'] * (1 - .12 * b)[:, None]
    u, w = np.sin(th) * 95., (x.a['j'] - 1.75) * 50.; front = np.cos(th) > .6; e = np.hypot(u / 25., w / 19.); m = front * ss(1.02, .98, e); rim = m * ss(.84, .88, e)   # 刺繍のワッペン[mm]: 稲穂
    st = np.abs(u - .010 * (w + 12) ** 2 * .5); g = (np.abs(w) < 14) * (st < .9); k_ = np.round((w + 1) / 5.); a_ = (w - (k_ * 5 - 1)); q = np.abs(u - .005 * (k_ * 5 + 11) ** 2); gr = (k_ > -2) * (k_ < 3) * (np.hypot((q - 4.2) / 3.6, (a_ - (q - 4.2) * .7) / 1.5) < 1); ink = m * (1 - rim) * np.maximum(g, gr)
    o['col'] = mix(o['col'], C(V.get('capmark', '#d9d2b8')), m * .92); o['col'] = mix(o['col'], C('#2f4a35'), rim * .9); o['col'] = mix(o['col'], C('#b98a2c'), ink * .95); o['h'] = o['h'] + m * 7e-4 + m * 1.2e-4 * np.sin((u + w) * 5.)
    d2 = np.abs(s - .075); dash = np.sin(x.a['j'] * 95) > -.35; stt = np.exp(-(d2 / .012) ** 2) * dash * (x.a['j'] > .6) * (1 - m); o['col'] = o['col'] * (1 + .35 * stt)[:, None]; o['h'] += 3e-4 * stt   # 縫い目の両側のステッチ
    t6 = np.abs((th * 3 / np.pi + .5) % 1 - .5) * np.pi / 3 * 90.; ey = np.hypot(t6, (x.a['j'] - 3.1) * 42.); o['col'] = o['col'] * (1 - .75 * (ey < 1.9) + .25 * ((ey >= 1.9) & (ey < 3.2)))[:, None]; o['h'] = o['h'] + 4e-4 * ((ey >= 1.9) & (ey < 3.2)) - 8e-4 * (ey < 1.9); bt = ss(5.65, 5.75, x.a['j']); o['h'] = o['h'] + 1.5e-3 * bt; o['col'] = o['col'] * (1 - .18 * np.exp(-((x.a['j'] - 5.6) / .08) ** 2))[:, None]; return o

def baba():
    H = Human(dict(gender=0, age=.99, muscle=.3, weight=.5, height=.2), FC.targets('baba'), 1.46, lift=.018)
    S = FC.skin('baba')
    s, wr = WR.baba(H, S)
    hr = []; fl = lambda bg, *c: (lambda x: PT.floral(x.uv, bg, c, .04)); vs = [dict(), dict(top=fl('#4f6470', '#d8d2c0', '#b0607a', '#c9a35a'), vest='#6a3f3a', hair='#c9c6c0', hair2='#efede8', pants=lambda x: PT.kasuri(x.uv, '#22304a', '#93a4ba', .036)), dict(top=fl('#c9b9a4', '#8c5a6a', '#6f7f5a', '#b98a4a'), vest='#40543f', hair='#6d655f', hair2='#a29a93', pants='#4d4550')]
    return dict(H=H, S=S, parts=flesh(H, S) + wr, variants=vs, stoop=.30, blink=.6, alt=FC.alt('baba'))
def vestq(x, V, o): return o
def P_hanten(x, V):
    c = V.get('vest', '#5a3340'); q = x.uv / .055; r = np.abs(q[:, 0] + q[:, 1] - np.round(q[:, 0] + q[:, 1])), np.abs(q[:, 0] - q[:, 1] - np.round(q[:, 0] - q[:, 1])); d = np.minimum(*r); o = cl(x, PT.floral(x.uv, c, ['#a88a70', '#c0a98a'], .03, 3, size=.6), .92, .8); k = np.exp(-(d / .07) ** 2); o['h'] = o['h'] - 2.2e-3 * k; o['col'] = o['col'] * (1 - .22 * k)[:, None]; o = openline(x, o); e = ss(.018, .015, x.a['bd']); o['col'] = mix(o['col'], C(c) * .6, e * .8); return o

def oyaji():
    H = Human(dict(gender=1, age=.74, muscle=.55, weight=.80, height=.45), FC.targets('oyaji'), 1.69, lift=.02)
    S = FC.skin('oyaji')
    s, wr = WR.oyaji(H, S)
    vs = [dict(), dict(top=lambda x: PT.stripes(x.uv, ['#d9d6cc', '#5c7390'], [.022, .006]), collar='#d9d6cc', pants='#3a3d46', hair='#4a4540', hair2='#8a847c'), dict(top='#6d5641', collar='#5f4b39', pants='#2f3138', tone='#c4936f')]
    return dict(H=H, S=S, parts=flesh(H, S) + wr, variants=vs, stoop=.05, blink=.75, alt=FC.alt('oyaji'))

def okami():
    H = Human(dict(gender=0, age=.72, muscle=.45, weight=.62, height=.4, cup=.6), FC.targets('okami'), 1.58, lift=.02)
    S = FC.skin('okami')
    s, wr = WR.okami(H, S)
    vs = [dict(), dict(top='#8a5a5f', apron='#4a5a4d', apron2='#c9bd9a', hair='#4a3426', hair2='#7d5c44', shoe='#6a7a88'), dict(top=lambda x: PT.check(x.uv, '#c9d2d8', [('#6a86a0', 0, .008, .6), ('#ffffff', .5, .002, .7)], .045), apron='#8a4a3a', apron2='#e2cfa8', hair='#171210', hair2='#3a2e28')]
    return dict(H=H, S=S, parts=flesh(H, S) + wr, variants=vs, stoop=.0, blink=.85, alt=FC.alt('okami'))
def P_apron(x, V):
    b = x.a['b']; c = V.get('apron', '#34507a'); c2 = V.get('apron2', '#e2d9c2'); o = cl(x, c, .88, 1.8, stain=.15); e = x.a['bd']; k = ss(.018, .016, e) * ss(.010, .012, e); o['col'] = mix(o['col'], C(c2), k * .9); o = PT.pocket(x, o, -.75, .75, -.9, .5); y = x.P[:, 1]; w = np.exp(-(np.abs(y - x.part.meta['wy']) / .016) ** 4); o['h'] = o['h'] + 1.2e-3 * w; o['col'] = o['col'] * (1 - .12 * w)[:, None]; return o
def P_jeans(x, V):
    c = V.get('pants', '#33435c')
    if callable(c): return seams(x, cl(x, c(x), .86, 1.8))
    o = cl(x, PT.denim(x.uv, x.P, c), .88, 1.9); t, an = x.a['t'], x.a['ang']; f = np.clip(np.sin(an), 0, 1) * np.exp(-((t - .25) / .28) ** 2) + .7 * np.exp(-((t - .5) / .1) ** 2) * np.clip(np.sin(an), 0, 1); q = ss(.2, 1, PT.ridge(x.P, (30, 60, 30), 3)); o['col'] = mix(o['col'], C('#93a5bb'), np.clip(f * (.18 + .25 * q), 0, .5)); s = np.exp(-((np.abs(an) - .03) / .012) ** 2); o['col'] = mix(o['col'], C('#a88350'), s * .35); return o
def skinarm(H, S, s0=1.2, lod=(180, 36)):
    """袖から出る前腕"""
    from human import body_islands; f, u = H.island('torso'); st = {}; sa = np.full(len(H.Pb), -1.)
    for sd in 'lr': a, e, w = H.J['upperarm_' + sd], H.J['lowerarm_' + sd], H.J['hand_' + sd]; m = H.W[:, [BI['lowerarm_' + sd], BI['hand_' + sd], BI['upperarm_' + sd]]].sum(1) > .6; l2 = w - e; l1 = e - a; t2 = (H.V[m] - e) @ l2 / (l2 @ l2); sa[m] = np.where(t2 > 0, 1 + t2, (H.V[m] - a) @ l1 / (l1 @ l1))
    m = (sa[f].min(1) > s0); f = f[m]
    from core import Part
    def key(V, ff, at): c = V[ff].mean(1); sd = np.where(c[:, 0] > 0, 0, 2); return sd + (c[:, 2] > np.interp(np.abs(c[:, 0]), [H.J['lowerarm_l'][0], H.J['hand_l'][0]], [H.J['lowerarm_l'][2], H.J['hand_l'][2]]))
    return Part('arms', H.V, f, H.W, PT.skin, lod, key=key, cc=True, attr=dict(Pb=H.Pb * 0), density=.35)

def wakamono():
    H = Human(dict(gender=1, age=.52, muscle=.5, weight=.42, height=.6), FC.targets('wakamono'), 1.74, lift=.028)
    S = FC.skin('wakamono')
    s, wr = WR.wakamono(H, S)
    vs = [dict(), dict(top='#8c2f2a', hair='#a87a3c', hair2='#d9b573', brow='#5a3f22', pants='#23262d', shoe='#22242a'), dict(top='#d7d2c6', hair='#4a2f22', hair2='#7c5640', pants=lambda x: np.tile(C('#6b6a4e'), (x.n, 1)), shoe='#b8443a')]
    return dict(H=H, S=S, parts=flesh(H, S) + wr, variants=vs, stoop=.04, blink=.85, alt=FC.alt('wakamono'))
def fabring(key, d): return lambda x, V: cl_plain(x, V.get(key, d) if not callable(V.get(key, d)) else '#888888', .92)
def P_sneaker(x, V):
    y = x.P[:, 1]; o = PT.rubber(x, dict(shoe=V.get('shoe', '#e2ded4'), sole='#eeebe2', mud=.2)); k = ss(.040, .036, y); o['col'] = mix(o['col'], C('#e9e6dd') * PT.fold_shade(x), k * .8); b = x.a['b']; z = x.a['z']; ax = np.abs(np.abs(b[:, 0]) - 2.2); l = (ax < .28) & (y > .055) & (z > z.max() - .15) & (np.abs(np.sin(z * 340)) > .75); o['col'] = mix(o['col'], C('#f4f2ec'), l * .8); o['rough'] = np.maximum(o['rough'], .6); return o

def musume():
    H = Human(dict(gender=0, age=.52, muscle=.45, weight=.45, height=.5, cup=.5), FC.targets('musume'), 1.60, lift=.022)
    S = FC.skin('musume')
    s, wr = WR.musume(H, S)
    hr = []; vs = [dict(), dict(top='#7f9db0', hair='#6b4630', hair2='#a5765a', pants='#1f2127', shoe='#c8b8a0'), dict(top=lambda x: PT.floral(x.uv, '#e9e2d6', ['#b86a6f', '#7f9a8a', '#d3a86a'], .05), hair='#120e0d', hair2='#332a27', pants='#5d7390')]
    return dict(H=H, S=S, parts=flesh(H, S) + wr, variants=vs, stoop=.0, blink=.9, alt=FC.alt('musume'))
def placketk(x, V, o): return placket(x, V, o, 5.6, 0, .09, (4.9, 4.1, 3.3, 2.5, 1.7, .9))
def longhair(H, S):
    """肩までのボブ"""
    def ex(hi, hb, hs, hm):
        k = ss(7.5, 6.5, hb[:, 1]) * (hb[:, 2] < .75); d = hi.copy(); d[:, 1] -= k * .085; d[:, 0] += np.sign(hi[:, 0]) * k * .016; d[:, 2] -= k * .010 * (hb[:, 2] < 0); return d
    c = HR.cap(H, S, lambda b, q: .013 + .006 * ss(.1, .6, q) + .012 * ss(7.4, 6.6, b[:, 1]), (620, 100), pole=(.05, 8.5, .15), extra=ex, density=.5, taper=.14, freq=70, minfield=-.02); p, n, b = HR.scatter(S, lambda b, q: ((q < .12) & (b[:, 1] < 7.1)) | ((q < .10) & (b[:, 1] > 7.7) & (b[:, 2] > .8)) | ((np.abs(b[:, 0]) > .6) & (b[:, 1] > 7.0) & (b[:, 1] < 7.6)), 84, 4); d = HR.flow(S, p, n, 1); d[:, 1] -= .8; front = (b[:, 1] > 7.7) & (b[:, 2] > .8); d[front] += [0, -.6, .25]; q = HR.cards(H, S, p, d, n, np.where(front, .036, np.where(b[:, 1] > 7.0, .05, .085)), .030, None, seg=3, lift=.12, droop=1.2, density=.12, seed=4); return [c, q]

def officer(riot=False):
    H = Human(dict(gender=1, age=.62, muscle=.65, weight=.5, height=.6), FC.targets('riot' if riot else 'police'), 1.74 if not riot else 1.78, lift=.026)
    S = FC.skin('riot' if riot else 'police'); return H, S
def P_shirt(x, V):
    o = cl(x, V.get('top', '#9db7cf'), .84, 1.7); o = placket(x, V, o); o = seams(x, o); o = PT.pocket(x, o, .38, 1.1, 3.3, 4.2, flap=.24); o = PT.pocket(x, o, -1.1, -.38, 3.3, 4.2, flap=.24); b = x.a['b']; k = (np.abs(b[:, 0]) > 1.0) & (np.abs(b[:, 0]) < 1.65) & (b[:, 1] > 5.35) & (np.abs(b[:, 2] - .25) < .16); o['col'] = mix(o['col'], C('#1c2536'), k * 1.0); sa = x.a['sa']; pa = ss(.05, .04, np.abs(np.abs(x.a['ang']) - 0) * .06) * (np.abs(sa - .38) < .13) * (sa > 0); o['col'] = mix(o['col'], C('#1c2536'), pa); return o
def P_vestpol(x, V):
    b = x.a['b']; o = cl(x, V.get('vest', '#1d2532'), .82, .8); o = openline(x, o, 5.2, -1); 
    for r in ((.3, 1.15, 3.2, 4.1), (-1.15, -.3, 3.2, 4.1), (.25, 1.3, .9, 2.1), (-1.3, -.25, .9, 2.1)): o = PT.pocket(x, o, *r, flap=.3)
    y = b[:, 1]; bk = b[:, 2] < .1; k = np.abs(y - 4.35) < .17; t = (np.abs(b[:, 0]) < .95) & k & bk; o['col'] = mix(o['col'], C('#c9ccc8'), t * .9); return o
def belt(H, s, y, w=.02, off=.024, name='belt', paint=None, lod=(150, 30), extra=()):
    """腰ベルト＋小物箱"""
    m = np.abs(s.V[:, 1] - y) < .035 * H.height; m &= s.sa < -.5; p = s.V[m]; c = np.array([0, y, (p[:, 2].min() + p[:, 2].max()) / 2]); col = np.concatenate([v for v, _ in s.col[1:]] + [s.V]); q = col[(np.abs(col[:, 1] - y) < .02) & (np.abs(col[:, 0]) < H.J['upperarm_l'][0] * 1.25)]; th = np.linspace(0, 2 * np.pi, 24, endpoint=False); a = np.arctan2(q[:, 0], q[:, 2] - c[2]); r = np.hypot(q[:, 0], q[:, 2] - c[2]); R = np.array([r[np.abs((a - t + np.pi) % (2 * np.pi) - np.pi) < .2].max() for t in th]); R = np.maximum(R, (np.roll(R, 1) + np.roll(R, -1)) / 2) + .003; V = [np.stack([np.sin(th) * (R + e), np.full(24, y + o), c[2] + np.cos(th) * (R + e)], 1) for o, e in ((-w, 0), (-w, .004), (w, .004), (w, 0))]; v = np.concatenate(V); f = np.array([[j * 24 + i, j * 24 + (i + 1) % 24, (j + 1) * 24 + (i + 1) % 24, (j + 1) * 24 + i] for j in range(3) for i in range(24)]); L = [(v, PR.outward(v, f, c))]
    for ang, sz, dy in extra: t = np.radians(ang); r_ = np.interp(t % (2 * np.pi), np.r_[th, 2 * np.pi], np.r_[R, R[0]]) + sz[2] / 2; ct = np.array([np.sin(t) * r_, y + dy, c[2] + np.cos(t) * r_]); Rm = np.array([[np.cos(t), 0, np.sin(t)], [0, 1, 0], [-np.sin(t), 0, np.cos(t)]]); L.append(PR.box(ct, sz, Rm))
    v, f = PR.join(L); from core import Part; W = np.zeros((len(v), len(BI))); W[:, BI['pelvis']] = .7; W[:, BI['spine_01']] = .3; return Part(name, v, f, W, paint or flat('belt', '#17181b', .5), lod, density=.12, sub=False, uv=np.stack([v[:, 0] + v[:, 2] * .3, v[:, 1]], 1))

def police():
    H, S = officer(); s, wr = WR.police(H, S)
    cap_ = PR.lathe(H, [(1.105, 7.68), (1.110, 7.92), (1.13, 8.01), (1.29, 8.21), (1.29, 8.29), (.89, 8.41), (.05, 8.45)], paint=P_polcap, name='cap', lod=(400, 50), density=1.0, tilt=0, mod=lambda j, th, p, k: p + np.stack([0 * th, (.10 * k * (1 - np.cos(th + np.pi)) / 2 * (j >= 3)) + .06 * k * (np.cos(th) > .5) * (j >= 3) - .11 * k * (1 - np.cos(th)) / 2 * (j == 0), 0 * th + .050 * k], 1)); br = PR.brim(H, y=7.73, out=.42, drop=.25, width=66, paint=flat('vis', '#0e0f12', .22), r0=1.145, lod=(80, 20)); hr = []
    vs = [dict(), dict(top='#b9c6d2', collar='#aebccb', tone='#bb875f', hair='#4a4642', hair2='#827d77')]
    return dict(H=H, S=S, parts=flesh(H, S) + wr + [cap_, br], variants=vs, stoop=0, blink=.8, alt=FC.alt('police'))
def P_polcap(x, V):
    j, th = x.a['j'], x.a['th']; c = np.tile(C(V.get('cap', '#1c2435')), (x.n, 1)); band = (j < 1.3); c = mix(c, C('#0f141f'), band * 1.); u, w = np.sin(th) * 100., (j - 1.45) * 20.; r_, a_ = np.hypot(u, w), np.arctan2(u, w); m = (r_ < 13.5 + 2. * np.cos(a_ * 10)) & (np.cos(th) > .5); c = mix(c, C('#c9a648') * (.72 + .28 * np.cos(a_ * 20))[:, None], m * (r_ > 7.5) * 1.); c = mix(c, C('#e0c26a'), m * (r_ <= 7.5) * (r_ > 0)); c = mix(c, C('#7d6222'), m * (np.abs(r_ - 7.5) < .9) * 1.); pp = np.exp(-(np.abs(j - 1.28) * 20 / 1.3) ** 2); c = mix(c, C('#8f7a3c'), pp * (~m) * .7); o = dict(col=c * PT.fold_shade(x) * (1 + .05 * fbm(x.P, 50, 3))[:, None], rough=np.where(m, .3, .8), metal=np.where(m, .9, 0), skin=0, h=m * (1.2e-3 + 6e-4 * np.cos(np.arctan2(np.sin(th) * 100., (j - 1.45) * 20.) * 20))); return o

def riot():
    H, S = officer(True); s, wr = WR.riot(H, S)
    hv = [PR.lathe(H, [(1.32, 7.35), (1.36, 7.7), (1.33, 8.1), (1.16, 8.5), (.82, 8.78), (.40, 8.92), (.05, 8.95)], paint=P_helm, name='helm', lod=(300, 56), arc=None, scale=(1.02, 1.0)), PR.lathe(H, [(1.33, 7.42), (1.34, 7.0), (1.24, 6.62)], paint=flat('neckg', '#14181f', .85), name='neckguard', lod=(80, 16), arc=lambda t, j: np.abs((t + np.pi) % (2 * np.pi) - np.pi) > 1.15, density=.3), PR.lathe(H, [(1.46, 7.88), (1.50, 8.06), (1.42, 8.28), (1.34, 8.36)], paint=lambda x, V: dict(col=np.tile(C('#59656c'), (x.n, 1)), rough=.08, metal=.55, skin=0), name='visor', lod=(90, 20), arc=lambda t, j: np.abs((t + np.pi) % (2 * np.pi) - np.pi) < 1.25, density=.3)]
    vs = [dict(), dict(tone='#b98560', vest='#23281f', pants='#262b22', top='#262b22', helm='#2b3026')]
    return dict(H=H, S=S, parts=flesh(H, S) + wr + hv, variants=vs, stoop=0, blink=.8, alt=FC.alt('riot'))
def pad(H, s, paint=None):
    """肩・すね・膝の防具"""
    from core import Part; V, Fc, W, o = [], [], [], 0
    for sd in 'lr':
        for bone, a, b, t0, t1, off, half in (('upperarm_', 'upperarm_', 'lowerarm_', .04, .55, .040, 1.25), ('calf_', 'calf_', 'foot_', .10, .72, .040, 1.1), ('thigh_', 'thigh_', 'calf_', .88, 1.04, .046, 1.0)):
            A, B_ = H.J[a + sd], H.J[b + sd]; ax = (B_ - A) / np.linalg.norm(B_ - A); fw = np.array([0, 0, 1.]) if bone != 'upperarm_' else np.array([1. if sd == 'l' else -1, .9, .15]); fw = fw - ax * (fw @ ax); fw /= np.linalg.norm(fw); sdv = np.cross(ax, fw); n = 7; v = []
            for t in np.linspace(t0, t1, 4):
                for u in np.linspace(-half, half, n): r = off + .022 * (bone != 'upperarm_') + .012 * np.sin((t - t0) / (t1 - t0) * np.pi) - .012 * (bone == 'calf_') * (t - t0); v.append(A + ax * np.linalg.norm(B_ - A) * t + r * (np.cos(u) * fw + np.sin(u) * sdv))
            f = np.array([[j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i] for j in range(3) for i in range(n - 1)]); v = np.array(v); f = PR.outward(v, f, A + (B_ - A) * (t0 + t1) / 2); w = np.zeros((len(v), len(BI))); w[:, BI[bone + sd]] = 1 if bone != 'thigh_' else .6; w[:, BI['calf_' + sd]] += .4 if bone == 'thigh_' else 0; V.append(v); Fc.append(f + o); W.append(w); o += len(v)
    return Part('pads', np.concatenate(V), np.concatenate(Fc), np.concatenate(W), paint or flat('pad', '#101215', .42), (500, 60), density=.3)
def P_vestriot(x, V):
    b = x.a['b']; o = cl(x, V.get('vest', '#151a24'), .75, .5); y = b[:, 1]
    for k in (3.0, 2.0, 1.0): e = np.exp(-((y - k) / .03) ** 2); o['h'] = o['h'] - 2.5e-3 * e; o['col'] = o['col'] * (1 - .4 * e)[:, None]
    o = PT.pocket(x, o, -.95, .95, 3.35, 4.7, open_=False); bk = b[:, 2] < .1; t = (np.abs(b[:, 0]) < 1.05) & (np.abs(y - 4.0) < .2) & bk; o['col'] = mix(o['col'], C('#c9ccc8'), t * .9); return o
def P_helm(x, V):
    j, th = x.a['j'], x.a['th']; c = np.tile(C(V.get('helm', '#1d2534')), (x.n, 1)); m = (np.abs(j - 2.0) < .09); c = mix(c, C('#c9ccc8'), m * .9); scr = ss(.35, .5, fbm(x.P, 60, 3)) * .15; return dict(col=mix(c, C('#8a8f96'), scr), rough=.28 + scr, skin=0, h=-6e-4 * scr)

def saionji():
    H = Human(dict(gender=1, age=.82, muscle=.4, weight=.55, height=.6), FC.targets('saionji'), 1.72, lift=.022)
    S = FC.skin('saionji')
    s, wr = WR.saionji(H, S)
    vs = [dict(), dict(gown='#1f3352', shawl='#101a2c', ascot='#c9b46a')]
    return dict(H=H, S=S, parts=flesh(H, S) + wr, variants=vs, stoop=.0, blink=.75, alt=FC.alt('saionji'))
def P_ascot(x, V): d = PT.cells(x.uv, 55, 3, 0)[0]; return cl(x, mix(np.tile(C(V.get('ascot', '#8f7a3c')), (x.n, 1)), C('#e6dcc0'), ss(.22, .16, d)), .5, 2.2)
def P_gown(x, V):
    q = x.uv / .06; c = C(V.get('gown', '#5a1220')); d = np.abs(np.sin(q[:, 0] * np.pi) * np.cos(q[:, 1] * np.pi * .7) + .35 * np.sin(q[:, 1] * 5 + q[:, 0] * 3)); o = cl(x, np.tile(c, (x.n, 1)) * (1 + .35 * ss(.35, .45, d))[:, None], .62, 1.8); o['rough'] = o['rough'] - .14 * ss(.35, .45, d); b = x.a['b']; o = openline(x, o, 4.6, -9, .8); y = x.P[:, 1]; m = np.abs(y - x.part.meta['wy']) < .026; o['col'] = mix(o['col'], C(V.get('shawl', '#241015')), m * 1.); o['h'] = o['h'] + 2.5e-3 * m; cu = (x.a['sa'] > 1.72); o['col'] = mix(o['col'], C(V.get('shawl', '#241015')), cu * .95); return o
def P_shawl(x, V): return dict(col=np.tile(C(V.get('shawl', '#241015')), (x.n, 1)) * PT.fold_shade(x), rough=.38, skin=0)

def worker():
    H = Human(dict(gender=1, age=.63, muscle=.75, weight=.55, height=.55), FC.targets('worker'), 1.71, lift=.018)
    S = FC.skin('worker')
    s, wr = WR.worker(H, S); hv = [PR.lathe(H, [(1.22, 7.72), (1.24, 7.86), (1.22, 8.15), (1.10, 8.48), (.80, 8.74), (.40, 8.88), (.05, 8.92)], paint=P_hard, name='hardhat', lod=(400, 54), density=1.0), PR.brim(H, y=7.74, out=.30, drop=.08, width=80, r0=1.2, paint=flat('hatc', '#e8e6df', .35), lod=(70, 18))]
    vs = [dict(), dict(pants='#5f6a55', top='#6b6f74', hatc='#d8b22a', vest='#d9531e'), dict(pants='#2f3947', top='#8a3a30', hatc='#3b6ea8', tone='#b5805a')]
    return dict(H=H, S=S, parts=flesh(H, S) + wr + hv, variants=vs, stoop=.02, blink=.8, alt=FC.alt('worker'))
def P_hivis(x, V):
    b = x.a['b']; o = cl(x, V.get('vest', '#c8d42a'), .8, 1.0); y = b[:, 1]; m = (np.abs(y - 1.7) < .22) | (np.abs(np.abs(b[:, 0]) - .75) < .17); r = C('#c9ccd0') * (1 + .08 * np.sin(x.uv[:, 0] * 900) * np.sin(x.uv[:, 1] * 900))[:, None]; o['col'] = mix(o['col'], r, m * .95); o['rough'] = np.where(m, .35, o['rough']); return openline(x, o)
def P_hard(x, V): j, th = x.a['j'], x.a['th']; c = np.tile(C(V.get('hatc', '#e8e6df')), (x.n, 1)); d = ss(.35, .6, fbm(x.P, 40, 4)); c = mix(c, c * .75, d * .6); rb = np.exp(-(np.sin(th) * .09 / .008) ** 2) * (j > 1.4); st = (np.abs(j - .8) < .12); m = (np.hypot(np.sin(th) * .1 / .013, (j - 1.55) / .33) < 1) & (np.cos(th) > .6); m2 = (np.minimum(np.abs(np.sin(th) * .1) / .013, np.abs(j - 1.55) / .33) < .33) & m; c = mix(c, C('#2f7a48'), m2 * 1.); return dict(col=c, rough=.33 + .3 * d, skin=0, h=rb * 1.5e-3)
def P_jikatabi(x, V): y = x.P[:, 1]; o = PT.rubber(x, dict(shoe='#1b1d22', sole='#8a6a48', mud=.7)); b = x.a['b']; k = np.exp(-((np.abs(np.abs(b[:, 0]) - 2.0)) / .02) ** 2) * (x.a['z'] > x.a['z'].max() - .07); o['col'] = o['col'] * (1 - .6 * k)[:, None]; o['h'] = o['h'] - 3e-3 * k; o['rough'] = np.full(x.n, .85); return o

def jockey():
    H = Human(dict(gender=1, age=.58, muscle=.55, weight=.32, height=.3), FC.targets('jockey'), 1.60, lift=.018)
    S = FC.skin('jockey')
    s, wr = WR.jockey(H, S); hv = [PR.lathe(H, [(1.12, 7.66), (1.17, 7.9), (1.15, 8.2), (1.02, 8.5), (.72, 8.74), (.36, 8.86), (.05, 8.89)], paint=P_jhelm, name='helm', lod=(300, 54)), PR.brim(H, y=7.68, out=.42, drop=.13, width=62, r0=1.12, paint=flat('cap2', '#b52a2a', .6), lod=(70, 18))]; gg = PR.lathe(H, [(1.21, 7.95), (1.25, 8.0), (1.25, 8.2), (1.19, 8.26)], paint=lambda x, V: dict(col=np.where((np.cos(x.a['th']) > .45)[:, None], C('#2a3036'), C('#17181b')), rough=np.where(np.cos(x.a['th']) > .45, .08, .7), skin=0), name='goggle', lod=(110, 20), density=.3); hr = []
    vs = [dict(), dict(silk='#2457a6', silk2='#f0d23c', cap2='#f0d23c'), dict(silk='#e9e7e0', silk2='#2e8b4f', cap2='#2e8b4f'), dict(silk='#1f1f24', silk2='#e9702a', cap2='#e9702a')]
    return dict(H=H, S=S, parts=flesh(H, S) + wr + hv + [gg], variants=vs, stoop=.0, blink=.8, alt=FC.alt('jockey'))
def P_silk(x, V):
    b = x.a['b']; a, c = C(V.get('silk', '#b52a2a')), C(V.get('silk2', '#f1efe8')); th = np.arctan2(b[:, 0], b[:, 2] - .3); arm = x.a['sa'] > .0; q = th / (2 * np.pi) * 8; w = (b[:, 1] - 1.2) / 1.05; dia = (np.abs(q - np.round(q)) + np.abs(w - np.round(w))) < .36; hoop = (np.floor(x.a['sa'] * 3.2) % 2) > 0; k = np.where(arm, hoop, dia); o = cl(x, mix(np.tile(a, (x.n, 1)), c, k * 1.), .42, 2.4); return seams(x, o)
def P_jhelm(x, V): j, th = x.a['j'], x.a['th']; c = np.tile(C(V.get('cap2', '#b52a2a')), (x.n, 1)); s = np.exp(-(np.sin(th * 4) / .09) ** 2); return dict(col=c * (1 - .25 * s)[:, None] * PT.fold_shade(x), rough=.45, skin=0, h=-8e-4 * s)

ALL = dict(ume=ume, kiyo=kiyo, jiji=jiji, baba=baba, oyaji=oyaji, okami=okami, wakamono=wakamono, musume=musume, police=police, riot=riot, saionji=saionji, worker=worker, jockey=jockey)
