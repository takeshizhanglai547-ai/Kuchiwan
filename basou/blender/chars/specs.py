"""登場人物の仕様。build(name) → dict(H, parts, variants, lens, meta)"""
import numpy as np
import garments as GM, hair as HR, skinparts as SP, props as PR, paint as PT
from human import Human, BI
from garments import Suit
from paint import C, cl, seams, ss, mix, noise, fbm

T_ = lambda s: [(a if '/' in a else a, float(b)) for a, b in (q.split(':') for q in s.split())]
def F(s):
    """'hair/x:0.5' 形式の顔ターゲット列"""
    return T_(s)

OLD = 'head/head-age-incr:.7 eyes/{lr}-eye-bag-incr:.6 mouth/mouth-laugh-lines-in:.7 mouth/mouth-upperlip-volume-decr:.5 '
FEET = 'feet/{lr}-foot-scale-decr:.2 '

def flesh(H, S, lod0, lod1, hero=False, hands=True, teethlow=False, chest=5.05, handlod=None):
    ps = SP.head(H, S, (lod0, lod1), chest); ps.append(SP.hands(H, S, handlod or ((1500, 150) if hero else (640, 90)))); ps.append(SP.eyes(H, S, (120, 0) if hero else (76, 0))); ps.append(SP.teeth(H, S, (120, 0) if hero else (36, 0), lower=hero or teethlow)); ps.append(plug(H)); return ps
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
    H = Human(dict(gender=0, age=.95, muscle=.35, weight=.60, height=.2), F(OLD + 'neck/neck-double-incr:.35 cheek/{lr}-cheek-trans-down:.35 cheek/{lr}-cheek-volume-incr:.45 head/head-round:.6 nose/nose-scale-horiz-incr:.2 nose/nose-scale-vert-decr:.45 eyes/{lr}-eye-height2-incr:.35 eyes/{lr}-eye-scale-incr:.15 chin/chin-width-decr:.35 chin/chin-height-decr:.3 eyebrows/eyebrows-angle-down:.2 mouth/mouth-angles-up:.35 ears/{lr}-ear-lobe-incr:.6 hands/{lr}-hand-scale-incr:.35'), 1.48, lift=.018)
    S = dict(tone='#d0a081', age=1.0, spots=.4, red=1.35, brow='#75695f', browa=.85, browk=.85, seed=3, lip='#a85f55', lipk=.62, lashk=.7, hair='#bfbcb6', hair2='#eceae4', scalp=HR.field('normal'), facedens=1.3, handdens=.38)
    s = Suit(H); h = H.height; b_ = GM.shoes(s, H, up=.29, off=.008, shaft=.012, paint=P_boot); p_ = GM.pants(s, H, end=.245, gather=.006, ease=lambda t, G: .010 + .014 * ss(0, .4, t), grow=lambda t: 1.05 + .035 * t, paint=P_kasuri, lod=(1100, 230), density=.8); p_.lod = (1100, 230)
    inner = GM.top(s, H, neck='v', sleeve=.05, ease=.0015, steps=0, collide=False, name='inner', only=lambda b: (b[:, 1] > 4.35 + 1.15 * (b[:, 2] < .1)) & (np.abs(b[:, 0]) < .95), paint=P_kasuri, lod=(170, 40), density=.45, skirt=None); cr = GM.ring(s, H, inner, .002, .026, off=.0015, lean=-.1, paint=flat('collar', '#d8d6cf', .85), lod=(130, 26), density=.45)
    t_ = GM.top(s, H, skirt=H.J['calf_l'][1] + .125, neck='square', sleeve=1.95, ease=.014, sl_ease=.020, flare=.055, gather=[(1.93, .010, .045)], sl_grow=1.04, paint=P_kappo, lod=(2300, 430), density=.82)
    hr = [HR.cap(H, S, lambda b, q: .007 + .006 * ss(.2, .8, q), (640, 90), pole=(0, 7.95, -.55), freq=70), HR.bun(H, S, (0, 8.02, -.42), .036, (240, 34)), fringe(H, S, 22, .030, .013, cond=lambda b, s: (s < .09) & (s > -.02) & (b[:, 1] > 6.5) & (np.abs(b[:, 0]) < .62), sign=-1, lift=.14, droop=.1, dens=.09)]
    hm = HR.headmap(H); bc = hm((0, 8.02, -.42))[0]; ax = bc - hm([0, 7.55, .35])[0]; ax /= np.linalg.norm(ax); trim = flat('trim', '#b5432b', .85, fz=2e-4); hr += [PR.torus(bc - ax * .006, ax, .027, .0085, paint=trim)]
    bk = lambda y: (lambda q: np.array([0, y, q[(np.abs(q[:, 1] - y) < .02) & (np.abs(q[:, 0]) < .03), 2].min() - .002]))(t_.hiw); ny = H.J['neck_01'][1] - .045; hr += [PR.bow(bk(s.waist + .015), (0, .05, -1), .088, dict(pelvis=.5, spine_01=.5), paint=trim), PR.bow(bk(ny), (0, .35, -1), .050, dict(spine_03=1), name='bow2', paint=trim, lod=(130, 18), tail=1.2)]
    g, lens = PR.glasses(H, r=.0235, col='#2f2621', lod=(420, 0)); vs = [dict()]
    return dict(H=H, S=S, parts=flesh(H, S, 4600, 520, True) + [b_, p_, inner, cr, t_] + hr + [g], variants=vs, lens=lens, hero=True, stoop=.20, blink=.62)

def kiyo():
    H = Human(dict(gender=0, age=.93, muscle=.35, weight=.78, height=.25, cup=.7), F('head/head-age-incr:.5 eyes/{lr}-eye-bag-incr:.35 mouth/mouth-laugh-lines-in:.55 neck/neck-double-incr:.7 cheek/{lr}-cheek-volume-incr:.5 head/head-round:.6 nose/nose-width2-incr:.4 nose/nose-point-width-incr:.4 mouth/mouth-scale-horiz-incr:.4 mouth/mouth-angles-up:.3 eyes/{lr}-eye-height2-incr:.35 chin/chin-width-incr:.3 eyebrows/eyebrows-angle-up:.2 mouth/mouth-scale-vert-incr:.2'), 1.52, lift=.018)
    S = dict(tone='#d3a585', age=.8, spots=.3, brow='#4a2f33', browa=.75, browk=.5, seed=8, lip='#a3323a', lipk=.85, lashk=.8, hair='#77588c', hair2='#a98dbb', gray=0, scalp=HR.field('normal'), scalpk=.8, facedens=1.3, handdens=.38)
    def neckl(x, V, o):
        o = ribs(x, o, (x.a['bd'] < .022)); b = x.a['b']; d = np.abs(np.hypot(b[:, 0] * 1.0, b[:, 1] - 5.5) - .78); k = (b[:, 2] > .3) & (b[:, 1] < 5.35); u = np.arctan2(b[:, 0], 5.5 - b[:, 1]) * 26; pe = ss(.055, .035, np.hypot(d, (u - np.round(u)) / 26 * .8)) * k; o['col'] = mix(o['col'], C('#d9b45a'), pe); o['h'] = o['h'] + 2e-3 * pe; o['rough'] = np.where(pe > .4, .3, o['rough']); return o
    s = Suit(H); sh = GM.shoes(s, H, off=.004, paint=lambda x, V: dict(PT.rubber(x, dict(shoe=V.get('shoe', '#5a1f2b'), sole='#2a2422', mud=.1)), ), lod=(420, 90)); pn = GM.pants(s, H, ease=.012, grow=1.045, paint=fab('pants', '#1b1b1f', .8, 1.6), lod=(1250, 230), density=.6)
    t_ = GM.top(s, H, hem=s.crotch + .05, neck='boat', sleeve=2.00, ease=.016, sl_ease=.014, belly=.01, grow=1.04, sl_grow=1.06, gather=[(1.97, .009, .03)], paint=fab('top', lambda x: PT.leopard(x.uv), .9, 1.7, neckl, fuzz=2e-4), lod=(2200, 430), density=.9); hr = curlhair(H, S, .026, (900, 130), 90, dens=.5, L=.028); er = []
    lep = lambda bg: (lambda x: PT.leopard(x.uv, bg)); vs = [dict()]
    return dict(H=H, S=S, parts=flesh(H, S, 4600, 520, True) + [sh, pn, t_] + hr, variants=vs, hero=True, stoop=.07, blink=.8)

def jiji():
    H = Human(dict(gender=1, age=.97, muscle=.35, weight=.36, height=.3), F(OLD + 'head/head-oval:.4 nose/nose-scale-depth-incr:.4 nose/nose-hump-incr:.4 cheek/{lr}-cheek-inner-decr:.5 ears/{lr}-ear-scale-incr:.45 ears/{lr}-ear-lobe-incr:.7 chin/chin-jaw-drop-incr:.2 mouth/mouth-lowerlip-volume-decr:.3'), 1.60, lift=.018)
    S = dict(tone='#b28a6a', age=1.0, spots=.8, brow='#b9b3a8', browa=.8, browk=1.35, seed=5, lip='#95604f', lipk=.45, lashk=.3, hair='#a9a59d', hair2='#dcdad4', scalp=HR.field('bald'), scalpk=.8, stubble=.35, beard='#8f8b86', cullscalp=False)
    s = Suit(H); sh = GM.shoes(s, H, off=.005, paint=lambda x, V: PT.rubber(x, dict(shoe=V.get('shoe', '#3b4a3a'), sole='#c9c2b0', mud=.6))); pn = GM.pants(s, H, ease=.016, grow=1.05, paint=fab('pants', '#6b665a', .9, 2.0, stain=.35), lod=(850, 170))
    def polo(x, V, o): b = x.a['b']; o = placket(x, V, o, 5.6, 3.6, .1, (5.1, 4.5, 3.9)); return PT.pocket(x, o, .35, 1.0, 3.5, 4.35)
    t_ = GM.top(s, H, neck='crew', sleeve=1.98, ease=.018, sl_ease=.018, grow=1.045, sl_grow=1.04, gather=[(1.95, .010, .035)], paint=fab('top', lambda x: PT.check(x.uv, '#8d9688', [('#4d5a55', 0, .006, .55), ('#c9c4a8', .5, .002, .8)], .05), .9, 1.9, polo), lod=(1500, 300)); cr = GM.ring(s, H, t_, .004, .024, lean=-.2, paint=flat('collar', '#7d877a'), lod=(140, 26)); tn = GM.ring(s, H, t_, .013, .045, off=.004, lean=.25, rows=4, name='tenugui', paint=lambda x, V: cl_plain(x, V.get('towel', '#dcd9cf')), lod=(150, 30))
    capp = PR.lathe(H, [(1.09, 7.60), (1.10, 7.8), (1.08, 8.1), (.98, 8.42), (.70, 8.64), (.36, 8.72), (.06, 8.74)], paint=P_cap, name='cap', lod=(300, 50), scale=(1.03, 1.02), density=.5); br = PR.brim(H, y=7.68, out=.62, drop=.10, paint=flat('cap', '#3f5a46'), r0=1.10); hr = [HR.cap(H, S, lambda b, q: .004 + .004 * ss(.0, .3, q), (300, 40), pole=(0, 8.6, .2), density=.3, taper=.1), fringe(H, S, 24, .022, .014, lift=.4, dens=.05, seg=2)]
    chk = lambda bg, a, b, p=.05: (lambda x: PT.check(x.uv, bg, [(a, 0, .006, .55), (b, .5, .002, .8)], p)); vs = [dict(), dict(top='#b9b09a', collar='#a89f88', pants='#4a4f58', cap='#c9c2b0', towel='#9db4c4'), dict(top=chk('#7c5a4a', '#3c2f2c', '#c8a878'), collar='#6b4d40', pants='#5b5a45', cap='#2c3a58', towel='#e6e0d0')]
    return dict(H=H, S=S, parts=flesh(H, S, 2300, 420) + [sh, pn, t_, cr, tn, capp, br] + hr, variants=vs, stoop=.24, blink=.62, alt=F('nose/nose-scale-horiz-incr:.7 cheek/{lr}-cheek-volume-incr:.8 mouth/mouth-scale-horiz-incr:.5 chin/chin-width-incr:.7 eyes/{lr}-eye-trans-out:.4'))
def P_cap(x, V):
    th, l = x.a['th'], x.a['l']; o = dict(col=np.tile(C(V.get('cap', '#3f5a46')), (x.n, 1)) * (1 + .08 * fbm(x.P, 50, 3))[:, None] * PT.fold_shade(x), rough=.88, skin=0, h=PT.weave(x) * 5e-5); s = np.abs(np.sin(th * 3)); k = ss(.06, .0, s) * (x.a['j'] > .6); o['h'] -= 6e-4 * k; o['col'] = o['col'] * (1 - .25 * k)[:, None]; b = ss(.55, .45, x.a['j']); o['col'] = o['col'] * (1 - .12 * b)[:, None]
    e = np.hypot(np.sin(th) * .095 / .021, (x.a['j'] - 1.75) / .42) if True else 0; m = (e < 1) & (np.cos(th) > .6); o['col'] = mix(o['col'], C(V.get('capmark', '#d9d2b8')), m * .85); return o

def baba():
    H = Human(dict(gender=0, age=.99, muscle=.3, weight=.5, height=.2), F(OLD + 'head/head-oval:.4 cheek/{lr}-cheek-bones-incr:.5 cheek/{lr}-cheek-inner-decr:.4 nose/nose-scale-vert-decr:.3 mouth/mouth-scale-horiz-decr:.3 chin/chin-prominent-incr:.4 eyes/{lr}-eye-corner2-down:.6 mouth/mouth-angles-up:.2'), 1.46, lift=.018)
    S = dict(tone='#c4946f', age=1.0, spots=.8, brow='#9a9288', browa=.55, browk=.7, seed=14, lip='#9a6353', lipk=.45, lashk=.35, hair='#8f8b86', hair2='#cfccc6', gray=.4, scalp=HR.field('normal'), scalpk=.8)
    s = Suit(H); sh = GM.shoes(s, H, off=.005, paint=lambda x, V: PT.rubber(x, dict(shoe=V.get('shoe', '#6a5a72'), sole='#d8d2c4', mud=.4))); pn = GM.pants(s, H, end=H.J['foot_l'][1] + .035, gather=.006, ease=lambda t, G: .012 + .016 * ss(0, .4, t), grow=1.06, paint=fab('pants', lambda x: PT.kasuri(x.uv, '#3a3346', '#a89cb0', .036), .92, 1.8), lod=(850, 170))
    vest = lambda x, V, o: vestq(x, V, o)
    t_ = GM.top(s, H, hem=s.crotch + .07, neck='crew', sleeve=1.98, ease=.016, sl_ease=.016, grow=1.045, sl_grow=1.04, gather=[(1.95, .010, .035)], paint=fab('top', lambda x: PT.floral(x.uv, '#5b4a66', ['#c98ca0', '#d9c3cf', '#a56a86'], .04), .9, 1.7, lambda x, V, o: placket(x, V, o, 5.6, -.5, .1)), lod=(1450, 290)); vt = GM.top(s, H, hem=s.crotch + .075, neck='v', sleeve=.22, ease=.026, sl_ease=.024, steps=30, name='vest', paint=P_hanten, lod=(700, 150), density=.7, grow=1.01)
    hr = curlhair(H, S, .017, (560, 90), 50, lump=.008, dens=.42); fl = lambda bg, *c: (lambda x: PT.floral(x.uv, bg, c, .04)); vs = [dict(), dict(top=fl('#4f6470', '#d8d2c0', '#b0607a', '#c9a35a'), vest='#6a3f3a', hair='#c9c6c0', hair2='#efede8', pants=lambda x: PT.kasuri(x.uv, '#22304a', '#93a4ba', .036)), dict(top=fl('#c9b9a4', '#8c5a6a', '#6f7f5a', '#b98a4a'), vest='#40543f', hair='#6d655f', hair2='#a29a93', pants='#4d4550')]
    return dict(H=H, S=S, parts=flesh(H, S, 2300, 420) + [sh, pn, t_, vt] + hr, variants=vs, stoop=.30, blink=.6, alt=F('head/head-round:.8 cheek/{lr}-cheek-volume-incr:.9 nose/nose-width2-incr:.7 mouth/mouth-scale-horiz-incr:.5 chin/chin-width-incr:.5'))
def vestq(x, V, o): return o
def P_hanten(x, V):
    c = V.get('vest', '#5a3340'); q = x.uv / .055; r = np.abs(q[:, 0] + q[:, 1] - np.round(q[:, 0] + q[:, 1])), np.abs(q[:, 0] - q[:, 1] - np.round(q[:, 0] - q[:, 1])); d = np.minimum(*r); o = cl(x, PT.floral(x.uv, c, ['#a88a70', '#c0a98a'], .03, 3, size=.6), .92, .8); k = np.exp(-(d / .07) ** 2); o['h'] = o['h'] - 2.2e-3 * k; o['col'] = o['col'] * (1 - .22 * k)[:, None]; o = openline(x, o); e = ss(.018, .015, x.a['bd']); o['col'] = mix(o['col'], C(c) * .6, e * .8); return o

def oyaji():
    H = Human(dict(gender=1, age=.74, muscle=.55, weight=.80, height=.45), F('head/head-square:.5 neck/neck-double-incr:.6 eyes/{lr}-eye-bag-incr:.4 mouth/mouth-laugh-lines-in:.4 nose/nose-width2-incr:.5 nose/nose-volume-incr:.4 cheek/{lr}-cheek-volume-incr:.4 stomach/stomach-pregnant-incr:.35 eyebrows/eyebrows-angle-down:.3'), 1.69, lift=.02)
    S = dict(tone='#bd8a66', age=.55, spots=.12, red=1.35, brow='#241d1a', browk=1.25, seed=21, lip='#9a5f50', lipk=.5, lashk=.45, stubble=.55, hair='#1f1b19', hair2='#3f3833', gray=.12, scalp=HR.field('recede'))
    s = Suit(H); sh = GM.shoes(s, H, off=.005, paint=lambda x, V: PT.rubber(x, dict(shoe=V.get('shoe', '#2a2624'), sole='#3a332c', mud=.35))); pn = GM.pants(s, H, ease=.014, grow=1.05, paint=fab('pants', '#5c5f58', .88, 2.0, stain=.25), lod=(850, 170))
    def wk(x, V, o): o = openline(x, o); o = PT.pocket(x, o, .38, 1.15, 3.1, 4.05, flap=.22); o = PT.pocket(x, o, -1.15, -.38, 3.1, 4.05, flap=.22); return ribs(x, o, (x.P[:, 1] < x.a['y'].min() + .05) * 1.0 if False else (x.a['bd'] < .02) * (x.a['sa'] > 1.5), 500)
    t_ = GM.top(s, H, neck='crew', sleeve=2.01, ease=.018, sl_ease=.020, belly=.008, grow=1.045, sl_grow=1.05, gather=[(1.98, .011, .035)], paint=fab('top', '#7f8a86', .86, 2.0, wk, stain=.2), lod=(1500, 300)); cr = GM.ring(s, H, t_, .004, .027, lean=-.25, paint=flat('collar', '#76817d'), lod=(150, 26)); hr = shorthair(H, S, .006, (420, 70), 40, W=.016, L=.026, top=.006, lift=.25, dens=.38)
    vs = [dict(), dict(top=lambda x: PT.stripes(x.uv, ['#d9d6cc', '#5c7390'], [.022, .006]), collar='#d9d6cc', pants='#3a3d46', hair='#4a4540', hair2='#8a847c'), dict(top='#6d5641', collar='#5f4b39', pants='#2f3138', tone='#c4936f')]
    return dict(H=H, S=S, parts=flesh(H, S, 2350, 420) + [sh, pn, t_, cr] + hr, variants=vs, stoop=.05, blink=.75, alt=F('head/head-oval:.7 cheek/{lr}-cheek-volume-decr:.7 nose/nose-scale-depth-incr:.6 nose/nose-width2-decr:.5 mouth/mouth-scale-horiz-incr:.4 chin/chin-width-decr:.5'))

def okami():
    H = Human(dict(gender=0, age=.72, muscle=.45, weight=.62, height=.4, cup=.6), F('head/head-round:.4 eyes/{lr}-eye-bag-incr:.2 mouth/mouth-laugh-lines-in:.3 cheek/{lr}-cheek-volume-incr:.35 nose/nose-scale-vert-decr:.2 mouth/mouth-angles-up:.25 eyes/{lr}-eye-height2-incr:.3'), 1.58, lift=.02)
    S = dict(tone='#d6aa88', age=.42, spots=.08, brow='#33251f', browk=.75, seed=33, lip='#b0605a', lipk=.7, lashk=.8, hair='#2a1e19', hair2='#5a4236', scalp=HR.field('normal'))
    s = Suit(H); sh = GM.shoes(s, H, off=.004, paint=lambda x, V: PT.rubber(x, dict(shoe=V.get('shoe', '#d2ccc0'), sole='#efebe2', mud=.15))); pn = GM.pants(s, H, ease=.009, grow=1.035, paint=P_jeans, lod=(850, 170)); pn2 = None
    t_ = GM.top(s, H, hem=s.crotch + .06, neck='crew', sleeve=1.6, ease=.012, sl_ease=.012, grow=1.03, sl_grow=1.05, paint=fab('top', lambda x: PT.stripes(x.uv, ['#e6e2d8', '#39496b'], [.016, .009], 1), .9, 1.5, lambda x, V, o: ribs(x, o, (x.a['bd'] < .014) * 1.0)), lod=(1150, 230)); 
    fa = skinarm(H, S)
    ap = GM.top(s, H, hem=s.crotch + .1, skirt=H.J['calf_l'][1] + .10, neck='v', neckdrop=-.35, sleeve=.02, ease=.016, sl_ease=.016, steps=60, name='apron', flare=.035, paint=P_apron, lod=(950, 200), density=.75)
    hr = [HR.cap(H, S, lambda b, q: .010 + .006 * ss(.2, .8, q), (430, 70), pole=(0, 7.55, -.65), density=.42, freq=80), HR.bun(H, S, (0, 7.55, -.50), .030, (90, 20), squash=(1, 1.5, .9), density=.4), fringe(H, S, 26, .05, .016, sign=-1, lift=.2, droop=.35, dens=.06, seg=2)]
    vs = [dict(), dict(top='#8a5a5f', apron='#4a5a4d', apron2='#c9bd9a', hair='#4a3426', hair2='#7d5c44', shoe='#6a7a88'), dict(top=lambda x: PT.check(x.uv, '#c9d2d8', [('#6a86a0', 0, .008, .6), ('#ffffff', .5, .002, .7)], .045), apron='#8a4a3a', apron2='#e2cfa8', hair='#171210', hair2='#3a2e28')]
    return dict(H=H, S=S, parts=flesh(H, S, 2350, 420) + [fa, sh, pn, t_, ap] + hr, variants=vs, stoop=.0, blink=.85, alt=F('head/head-oval:.8 cheek/{lr}-cheek-bones-incr:.7 cheek/{lr}-cheek-volume-decr:.6 nose/nose-scale-vert-incr:.5 mouth/mouth-scale-horiz-decr:.3 eyes/{lr}-eye-corner2-up:.6'))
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
    H = Human(dict(gender=1, age=.52, muscle=.5, weight=.42, height=.6), F('head/head-oval:.3 eyes/{lr}-eye-corner2-up:.3 mouth/mouth-angles-down:.2 cheek/{lr}-cheek-volume-decr:.3 eyebrows/eyebrows-angle-down:.15'), 1.74, lift=.028)
    S = dict(tone='#d0a07c', age=.1, spots=0, brow='#1f1815', browk=1.0, seed=41, lip='#ad6a5c', lipk=.5, lashk=.6, stubble=.12, hair='#171311', hair2='#38302b', scalp=HR.field('low'))
    s = Suit(H); sh = GM.shoes(s, H, off=.007, sole=.028, paint=P_sneaker, lod=(280, 70)); pn = GM.pants(s, H, ease=.014, grow=lambda t: 1.04 + .05 * t, paint=P_jeans, lod=(850, 170))
    def hd(x, V, o): b = x.a['b']; o = ribs(x, o, ((x.a['bd'] < .035) & ((x.a['sa'] > 1.5) | (b[:, 1] < 1.5))) * 1.0, 460); o = PT.pocket(x, o, -.85, .85, .55, 1.75, open_=False); k = (b[:, 2] > .4) * ss(.028, .02, np.abs(np.abs(b[:, 0]) - .16 - .02 * np.sin(b[:, 1] * 9))) * (b[:, 1] < 5.4) * (b[:, 1] > 4.0); o['col'] = mix(o['col'], C('#d8d4ca'), k); o['h'] = o['h'] + 1.5e-3 * k; g = V.get('print'); 
    def hd2(x, V, o):
        b = x.a['b']; o = ribs(x, o, ((x.a['bd'] < .035) & ((x.a['sa'] > 1.5) | (b[:, 1] < 1.5))) * 1.0, 460); o = PT.pocket(x, o, -.85, .85, .55, 1.75, open_=False); k = (b[:, 2] > .4) * ss(.028, .02, np.abs(np.abs(b[:, 0]) - .16 - .02 * np.sin(b[:, 1] * 9))) * (b[:, 1] < 5.4) * (b[:, 1] > 4.0); o['col'] = mix(o['col'], C('#d8d4ca'), k); o['h'] = o['h'] + 1.5e-3 * k; return o
    t_ = GM.top(s, H, neck='crew', sleeve=2.02, ease=.024, sl_ease=.024, grow=1.05, sl_grow=1.07, gather=[(1.98, .010, .04)], paint=fab('top', '#4d5560', .93, 2.2, hd2, fuzz=1e-4), lod=(1500, 300)); hood = GM.ring(s, H, t_, .028, .055, off=.006, lean=-.15, back=.9, rows=4, name='hood', paint=fabring('top', '#4d5560'), lod=(200, 40)); hr = shorthair(H, S, .016, (520, 80), 84, cond=lambda b, s: (s > -.02) & ((s < .10) | (b[:, 1] > 7.9)) & ~((b[:, 2] > .3) & (s < .22)), L=.052, W=.026, pole=(.12, 8.5, -.05), top=.012, lift=.35, cd=.5, dens=.42)
    vs = [dict(), dict(top='#8c2f2a', hair='#a87a3c', hair2='#d9b573', brow='#5a3f22', pants='#23262d', shoe='#22242a'), dict(top='#d7d2c6', hair='#4a2f22', hair2='#7c5640', pants=lambda x: np.tile(C('#6b6a4e'), (x.n, 1)), shoe='#b8443a')]
    return dict(H=H, S=S, parts=flesh(H, S, 2350, 420) + [sh, pn, t_, hood] + hr, variants=vs, stoop=.04, blink=.85, alt=F('head/head-square:.8 nose/nose-width2-incr:.6 cheek/{lr}-cheek-volume-incr:.7 mouth/mouth-scale-horiz-incr:.4 chin/chin-width-incr:.6'))
def fabring(key, d): return lambda x, V: cl_plain(x, V.get(key, d) if not callable(V.get(key, d)) else '#888888', .92)
def P_sneaker(x, V):
    y = x.P[:, 1]; o = PT.rubber(x, dict(shoe=V.get('shoe', '#e2ded4'), sole='#eeebe2', mud=.2)); k = ss(.040, .036, y); o['col'] = mix(o['col'], C('#e9e6dd') * PT.fold_shade(x), k * .8); b = x.a['b']; z = x.a['z']; ax = np.abs(np.abs(b[:, 0]) - 2.2); l = (ax < .28) & (y > .055) & (z > z.max() - .15) & (np.abs(np.sin(z * 340)) > .75); o['col'] = mix(o['col'], C('#f4f2ec'), l * .8); o['rough'] = np.maximum(o['rough'], .6); return o

def musume():
    H = Human(dict(gender=0, age=.52, muscle=.45, weight=.45, height=.5, cup=.5), F('head/head-oval:.4 eyes/{lr}-eye-height2-incr:.35 eyes/{lr}-eye-scale-incr:.2 mouth/mouth-angles-up:.2 cheek/{lr}-cheek-volume-incr:.2 chin/chin-width-decr:.3 nose/nose-width2-decr:.2'), 1.60, lift=.022)
    S = dict(tone='#e0b697', age=.05, spots=0, brow='#3a2a22', browk=.7, seed=52, lip='#c0686a', lipk=.75, lashk=1.0, hair='#241a17', hair2='#574238', scalp=HR.field('normal'))
    s = Suit(H); sh = GM.shoes(s, H, off=.005, sole=.022, paint=P_sneaker, lod=(260, 60)); pn = GM.pants(s, H, ease=.007, grow=1.03, paint=P_jeans, lod=(850, 170)); t_ = GM.top(s, H, hem=s.crotch + .055, neck='crew', sleeve=2.02, ease=.015, sl_ease=.017, grow=1.045, sl_grow=1.05, gather=[(1.98, .010, .04)], paint=fab('top', '#c9a24b', .93, 1.9, lambda x, V, o: ribs(x, placketk(x, V, o), (x.a['bd'] < .025) * 1.0, 480), fuzz=1.5e-4), lod=(1450, 290))
    hr = longhair(H, S); vs = [dict(), dict(top='#7f9db0', hair='#6b4630', hair2='#a5765a', pants='#1f2127', shoe='#c8b8a0'), dict(top=lambda x: PT.floral(x.uv, '#e9e2d6', ['#b86a6f', '#7f9a8a', '#d3a86a'], .05), hair='#120e0d', hair2='#332a27', pants='#5d7390')]
    return dict(H=H, S=S, parts=flesh(H, S, 2400, 420) + [sh, pn, t_] + hr, variants=vs, stoop=.0, blink=.9, alt=F('head/head-round:.8 cheek/{lr}-cheek-volume-incr:.6 nose/nose-width2-incr:.5 mouth/mouth-scale-horiz-incr:.4 eyes/{lr}-eye-corner2-down:.5'))
def placketk(x, V, o): return placket(x, V, o, 5.6, 0, .09, (4.9, 4.1, 3.3, 2.5, 1.7, .9))
def longhair(H, S):
    """肩までのボブ"""
    def ex(hi, hb, hs, hm):
        k = ss(7.5, 6.5, hb[:, 1]) * (hb[:, 2] < .75); d = hi.copy(); d[:, 1] -= k * .085; d[:, 0] += np.sign(hi[:, 0]) * k * .016; d[:, 2] -= k * .010 * (hb[:, 2] < 0); return d
    c = HR.cap(H, S, lambda b, q: .013 + .006 * ss(.1, .6, q) + .012 * ss(7.4, 6.6, b[:, 1]), (620, 100), pole=(.05, 8.5, .15), extra=ex, density=.5, taper=.14, freq=70, minfield=-.02); p, n, b = HR.scatter(S, lambda b, q: ((q < .12) & (b[:, 1] < 7.1)) | ((q < .10) & (b[:, 1] > 7.7) & (b[:, 2] > .8)) | ((np.abs(b[:, 0]) > .6) & (b[:, 1] > 7.0) & (b[:, 1] < 7.6)), 84, 4); d = HR.flow(S, p, n, 1); d[:, 1] -= .8; front = (b[:, 1] > 7.7) & (b[:, 2] > .8); d[front] += [0, -.6, .25]; q = HR.cards(H, S, p, d, n, np.where(front, .036, np.where(b[:, 1] > 7.0, .05, .085)), .030, None, seg=3, lift=.12, droop=1.2, density=.12, seed=4); return [c, q]

def officer(riot=False):
    H = Human(dict(gender=1, age=.62, muscle=.65, weight=.5, height=.6), F('head/head-square:.35 eyebrows/eyebrows-angle-down:.3 mouth/mouth-angles-down:.25 nose/nose-scale-depth-incr:.2 chin/chin-prominent-incr:.3 ' + ('' if not riot else 'cheek/{lr}-cheek-bones-incr:.4')), 1.74 if not riot else 1.78, lift=.026)
    S = dict(tone='#c69470', age=.32, spots=0, brow='#1d1714', browk=1.2, seed=61 + riot, lip='#a0665a', lipk=.45, lashk=.5, stubble=.28, hair='#141110', hair2='#2c2623', scalp=HR.field('male')); return H, S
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
    H, S = officer(); s = Suit(H); sh = GM.shoes(s, H, off=.005, sole=.024, paint=lambda x, V: dict(PT.rubber(x, dict(shoe='#17171a', sole='#101012', mud=.12)), rough=.32)); pn = GM.pants(s, H, ease=.013, grow=1.045, paint=fab('pants', '#1e2636', .84, 1.8), lod=(850, 170)); t_ = GM.top(s, H, neck='crew', sleeve=2.00, ease=.014, sl_ease=.015, grow=1.04, sl_grow=1.04, gather=[(1.96, .010, .035)], paint=P_shirt, lod=(1200, 260)); vt = GM.top(s, H, hem=s.hip + .035, neck='v', sleeve=.06, ease=.030, sl_ease=.026, steps=20, name='vest', paint=P_vestpol, lod=(620, 140), density=.75, grow=1.0); cr = GM.ring(s, H, t_, .003, .024, lean=-.2, paint=flat('collar', '#94aec6'), lod=(120, 24))
    bl = belt(H, s, s.hip + .02, extra=[(75, (.045, .075, .035), -.03), (100, (.05, .12, .04), -.05), (-80, (.04, .08, .03), -.03), (-110, (.05, .06, .035), -.02)])
    cap_ = PR.lathe(H, [(1.10, 7.72), (1.115, 7.95), (1.14, 8.03), (1.42, 8.30), (1.40, 8.38), (.9, 8.47), (.05, 8.50)], paint=P_polcap, name='cap', lod=(280, 50), tilt=0, mod=lambda j, th, p, k: p + np.stack([0 * th, (.10 * k * (1 - np.cos(th + np.pi)) / 2 * (j >= 3)) + .06 * k * (np.cos(th) > .5) * (j >= 3), 0 * th], 1)); br = PR.brim(H, y=7.74, out=.42, drop=.26, width=66, paint=flat('vis', '#0e0f12', .22), r0=1.09, lod=(80, 20)); hr = shorthair(H, S, .004, (300, 50), 26, L=.02, top=0, lift=.15, dens=.3)
    vs = [dict(), dict(top='#b9c6d2', collar='#aebccb', tone='#bb875f', hair='#4a4642', hair2='#827d77')]
    return dict(H=H, S=S, parts=flesh(H, S, 2350, 420) + [sh, pn, t_, vt, cr, bl, cap_, br] + hr, variants=vs, stoop=0, blink=.8, alt=F('head/head-round:.8 cheek/{lr}-cheek-volume-incr:.8 nose/nose-width2-incr:.6 chin/chin-width-incr:.5 eyes/{lr}-eye-bag-incr:.6 mouth/mouth-laugh-lines-in:.6'))
def P_polcap(x, V):
    j, th = x.a['j'], x.a['th']; c = np.tile(C(V.get('cap', '#1c2435')), (x.n, 1)); band = (j < 1.3); c = mix(c, C('#0f141f'), band * 1.); e = np.hypot(np.sin(th) * .1 / .016, (j - 1.45) / .75); m = (e < 1) & (np.cos(th) > .5); c = mix(c, C('#c9a648'), m * 1.); o = dict(col=c * PT.fold_shade(x) * (1 + .05 * fbm(x.P, 50, 3))[:, None], rough=np.where(m, .3, .8), metal=np.where(m, .9, 0), skin=0, h=m * 1.5e-3); return o

def riot():
    H, S = officer(True); s = Suit(H); sh = GM.shoes(s, H, up=.27, off=.010, shaft=.006, sole=.028, paint=lambda x, V: dict(PT.rubber(x, dict(shoe='#16171a', sole='#0f0f11', mud=.3))), lod=(300, 70)); pn = GM.pants(s, H, end=.24, gather=.012, ease=.018, grow=1.07, paint=fab('pants', '#1b2130', .9, 2.2), lod=(700, 150)); t_ = GM.top(s, H, neck='high', sleeve=2.00, ease=.018, sl_ease=.018, grow=1.045, sl_grow=1.05, gather=[(1.96, .011, .035)], paint=fab('top', '#1b2130', .9, 2.0), lod=(1000, 220))
    vt = GM.top(s, H, hem=s.hip + .02, neck='crew', sleeve=.10, ease=.044, sl_ease=.034, steps=12, name='vest', paint=P_vestriot, lod=(640, 140), density=.75, grow=1.0, smooth_t=18); hv = [PR.lathe(H, [(1.32, 7.35), (1.36, 7.7), (1.33, 8.1), (1.16, 8.5), (.82, 8.78), (.40, 8.92), (.05, 8.95)], paint=P_helm, name='helm', lod=(300, 56), arc=None, scale=(1.02, 1.0)), PR.lathe(H, [(1.33, 7.42), (1.34, 7.0), (1.24, 6.62)], paint=flat('neckg', '#14181f', .85), name='neckguard', lod=(80, 16), arc=lambda t, j: np.abs((t + np.pi) % (2 * np.pi) - np.pi) > 1.15, density=.3), PR.lathe(H, [(1.46, 7.88), (1.50, 8.06), (1.42, 8.28), (1.34, 8.36)], paint=lambda x, V: dict(col=np.tile(C('#59656c'), (x.n, 1)), rough=.08, metal=.55, skin=0), name='visor', lod=(90, 20), arc=lambda t, j: np.abs((t + np.pi) % (2 * np.pi) - np.pi) < 1.25, density=.3)]
    pads = pad(H, s); vs = [dict(), dict(tone='#b98560', vest='#23281f', pants='#262b22', top='#262b22', helm='#2b3026')]
    return dict(H=H, S=S, parts=flesh(H, S, 2200, 380) + [sh, pn, t_, vt, pads] + hv, variants=vs, stoop=0, blink=.8, alt=F('head/head-oval:.7 cheek/{lr}-cheek-volume-decr:.5 nose/nose-width2-incr:.6 mouth/mouth-scale-horiz-incr:.4'))
def pad(H, s):
    """肩・すね・膝の防具"""
    from core import Part; V, Fc, W, o = [], [], [], 0
    for sd in 'lr':
        for bone, a, b, t0, t1, off, half in (('upperarm_', 'upperarm_', 'lowerarm_', .04, .55, .040, 1.25), ('calf_', 'calf_', 'foot_', .10, .72, .040, 1.1), ('thigh_', 'thigh_', 'calf_', .88, 1.04, .046, 1.0)):
            A, B_ = H.J[a + sd], H.J[b + sd]; ax = (B_ - A) / np.linalg.norm(B_ - A); fw = np.array([0, 0, 1.]) if bone != 'upperarm_' else np.array([1. if sd == 'l' else -1, .9, .15]); fw = fw - ax * (fw @ ax); fw /= np.linalg.norm(fw); sdv = np.cross(ax, fw); n = 7; v = []
            for t in np.linspace(t0, t1, 4):
                for u in np.linspace(-half, half, n): r = off + .022 * (bone != 'upperarm_') + .012 * np.sin((t - t0) / (t1 - t0) * np.pi) - .012 * (bone == 'calf_') * (t - t0); v.append(A + ax * np.linalg.norm(B_ - A) * t + r * (np.cos(u) * fw + np.sin(u) * sdv))
            f = np.array([[j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i] for j in range(3) for i in range(n - 1)]); v = np.array(v); f = PR.outward(v, f, A + (B_ - A) * (t0 + t1) / 2); w = np.zeros((len(v), len(BI))); w[:, BI[bone + sd]] = 1 if bone != 'thigh_' else .6; w[:, BI['calf_' + sd]] += .4 if bone == 'thigh_' else 0; V.append(v); Fc.append(f + o); W.append(w); o += len(v)
    return Part('pads', np.concatenate(V), np.concatenate(Fc), np.concatenate(W), flat('pad', '#101215', .42), (216, 40), density=.3)
def P_vestriot(x, V):
    b = x.a['b']; o = cl(x, V.get('vest', '#151a24'), .75, .5); y = b[:, 1]
    for k in (3.0, 2.0, 1.0): e = np.exp(-((y - k) / .03) ** 2); o['h'] = o['h'] - 2.5e-3 * e; o['col'] = o['col'] * (1 - .4 * e)[:, None]
    o = PT.pocket(x, o, -.95, .95, 3.35, 4.7, open_=False); bk = b[:, 2] < .1; t = (np.abs(b[:, 0]) < 1.05) & (np.abs(y - 4.0) < .2) & bk; o['col'] = mix(o['col'], C('#c9ccc8'), t * .9); return o
def P_helm(x, V):
    j, th = x.a['j'], x.a['th']; c = np.tile(C(V.get('helm', '#1d2534')), (x.n, 1)); m = (np.abs(j - 2.0) < .09); c = mix(c, C('#c9ccc8'), m * .9); scr = ss(.35, .5, fbm(x.P, 60, 3)) * .15; return dict(col=mix(c, C('#8a8f96'), scr), rough=.28 + scr, skin=0, h=-6e-4 * scr)

def saionji():
    H = Human(dict(gender=1, age=.82, muscle=.4, weight=.55, height=.6), F('head/head-oval:.5 eyebrows/eyebrows-angle-up:.4 nose/nose-scale-depth-incr:.6 nose/nose-hump-incr:.5 nose/nose-point-down:.3 mouth/mouth-scale-horiz-decr:.2 mouth/mouth-angles-down:.3 cheek/{lr}-cheek-bones-incr:.6 mouth/mouth-laugh-lines-in:.5 eyes/{lr}-eye-bag-incr:.4 eyes/{lr}-eye-corner2-up:.4'), 1.72, lift=.022)
    S = dict(tone='#cfa07c', age=.72, spots=.15, brow='#5a544e', browk=1.1, seed=71, lip='#985f55', lipk=.5, lashk=.45, hair='#8c8a88', hair2='#d2d0cd', scalp=HR.field('recede'), mustache='#8f8a84')
    s = Suit(H); sh = GM.shoes(s, H, off=.005, sole=.02, paint=lambda x, V: dict(PT.rubber(x, dict(shoe='#2a1512', sole='#17100d', mud=0)), rough=.2)); pn = GM.pants(s, H, ease=.012, grow=1.035, paint=fab('pants', '#2a2c33', .8, 1.5), lod=(650, 140)); inn = GM.top(s, H, neck='crew', sleeve=.05, ease=.006, steps=0, collide=False, name='inner', only=lambda b: ((b[:, 1] > 4.3) & (np.abs(b[:, 0]) < .10 + .30 * (b[:, 1] - 4.3)) & (b[:, 2] > .25)) | (b[:, 1] > 5.75), paint=P_ascot, lod=(180, 40), density=.5)
    t_ = GM.top(s, H, skirt=H.J['calf_l'][1] - .12, neck='v', neckdrop=.0, sleeve=1.98, ease=.018, sl_ease=.024, flare=.05, grow=1.04, sl_grow=1.07, paint=P_gown, lod=(1650, 320), density=.85); lap = GM.ring(s, H, t_, .012, .055, off=.004, lean=.05, paint=P_shawl, name='shawl', lod=(200, 40), rows=3); hr = [HR.cap(H, S, lambda b, q: .010 + .006 * ss(.1, .6, q), (380, 70), pole=(0, 7.9, -.6), density=.42, freq=80), fringe(H, S, 24, .04, .016, sign=-1, lift=.15, droop=.05, dens=.06, seg=2)]
    vs = [dict(), dict(gown='#1f3352', shawl='#101a2c', ascot='#c9b46a')]
    return dict(H=H, S=S, parts=flesh(H, S, 2400, 420) + [sh, pn, inn, t_, lap] + hr, variants=vs, stoop=.0, blink=.75, alt=F('head/head-round:.6 cheek/{lr}-cheek-volume-incr:.8 nose/nose-width2-incr:.5'))
def P_ascot(x, V): d = PT.cells(x.uv, 55, 3, 0)[0]; return cl(x, mix(np.tile(C(V.get('ascot', '#8f7a3c')), (x.n, 1)), C('#e6dcc0'), ss(.22, .16, d)), .5, 2.2)
def P_gown(x, V):
    q = x.uv / .06; c = C(V.get('gown', '#5a1220')); d = np.abs(np.sin(q[:, 0] * np.pi) * np.cos(q[:, 1] * np.pi * .7) + .35 * np.sin(q[:, 1] * 5 + q[:, 0] * 3)); o = cl(x, np.tile(c, (x.n, 1)) * (1 + .35 * ss(.35, .45, d))[:, None], .62, 1.8); o['rough'] = o['rough'] - .14 * ss(.35, .45, d); b = x.a['b']; o = openline(x, o, 4.6, -9, .8); y = x.P[:, 1]; m = np.abs(y - x.part.meta['wy']) < .026; o['col'] = mix(o['col'], C(V.get('shawl', '#241015')), m * 1.); o['h'] = o['h'] + 2.5e-3 * m; cu = (x.a['sa'] > 1.72); o['col'] = mix(o['col'], C(V.get('shawl', '#241015')), cu * .95); return o
def P_shawl(x, V): return dict(col=np.tile(C(V.get('shawl', '#241015')), (x.n, 1)) * PT.fold_shade(x), rough=.38, skin=0)

def worker():
    H = Human(dict(gender=1, age=.63, muscle=.75, weight=.55, height=.55), F('head/head-square:.6 nose/nose-width2-incr:.4 cheek/{lr}-cheek-bones-incr:.5 chin/chin-width-incr:.4 eyebrows/eyebrows-angle-down:.4 mouth/mouth-scale-horiz-incr:.3'), 1.71, lift=.018)
    S = dict(tone='#a8734c', age=.45, spots=.1, red=1.3, brow='#1b1512', browk=1.0, seed=81, lip='#8f5747', lipk=.45, lashk=.5, stubble=.6, hair='#15110f', hair2='#2e2723', scalp=HR.field('male'))
    s = Suit(H); sh = GM.shoes(s, H, up=.30, off=.005, shaft=.004, paint=P_jikatabi, lod=(280, 64)); pn = GM.pants(s, H, end=.27, gather=.010, ease=lambda t, G: .014 + .05 * ss(.1, .6, t), balloon=lambda t: .035 * np.exp(-((t - .72) / .25) ** 2), grow=lambda t: 1.05 + .06 * t, thick=.006, paint=fab('pants', '#4a3a5c', .9, 2.4, stain=.35), lod=(1000, 190), g=8); t_ = GM.top(s, H, neck='crew', sleeve=2.00, ease=.010, sl_ease=.010, grow=1.03, sl_grow=1.03, gather=[(1.96, .009, .035)], paint=fab('top', '#23262c', .9, 1.6, lambda x, V, o: ribs(x, o, (x.a['bd'] < .02) * 1.0), stain=.3), lod=(1000, 220))
    vt = GM.top(s, H, hem=s.hip + .02, neck='v', sleeve=.06, ease=.024, sl_ease=.022, steps=30, name='vest', paint=P_hivis, lod=(520, 120), density=.65, grow=1.01); bl = belt(H, s, s.hip + .01, extra=[(95, (.07, .13, .05), -.06), (-95, (.06, .10, .045), -.05), (150, (.05, .08, .04), -.03)], paint=flat('belt', '#5a4028', .75)); hv = [PR.lathe(H, [(1.22, 7.72), (1.24, 7.86), (1.22, 8.15), (1.10, 8.48), (.80, 8.74), (.40, 8.88), (.05, 8.92)], paint=P_hard, name='hardhat', lod=(300, 54)), PR.brim(H, y=7.74, out=.30, drop=.08, width=80, r0=1.2, paint=flat('hat', '#e8e6df', .35), lod=(70, 18))]; hr = shorthair(H, S, .004, (260, 40), 22, L=.02, top=0, lift=.15, dens=.28); tw = GM.ring(s, H, t_, .010, .040, off=.012, lean=.2, name='towel', paint=lambda x, V: cl_plain(x, V.get('towel', '#d8d5ca')), lod=(120, 24))
    vs = [dict(), dict(pants='#5f6a55', top='#6b6f74', hat='#d8b22a', vest='#d9531e'), dict(pants='#2f3947', top='#8a3a30', hat='#3b6ea8', tone='#b5805a')]
    return dict(H=H, S=S, parts=flesh(H, S, 2250, 380) + [sh, pn, t_, vt, bl, tw] + hv + hr, variants=vs, stoop=.02, blink=.8, alt=F('head/head-round:.8 cheek/{lr}-cheek-volume-incr:.7 nose/nose-scale-depth-incr:.4 mouth/mouth-laugh-lines-in:.8'))
def P_hivis(x, V):
    b = x.a['b']; o = cl(x, V.get('vest', '#c8d42a'), .8, 1.0); y = b[:, 1]; m = (np.abs(y - 1.7) < .22) | (np.abs(np.abs(b[:, 0]) - .75) < .17); r = C('#c9ccd0') * (1 + .08 * np.sin(x.uv[:, 0] * 900) * np.sin(x.uv[:, 1] * 900))[:, None]; o['col'] = mix(o['col'], r, m * .95); o['rough'] = np.where(m, .35, o['rough']); return openline(x, o)
def P_hard(x, V): j, th = x.a['j'], x.a['th']; c = np.tile(C(V.get('hat', '#e8e6df')), (x.n, 1)); d = ss(.35, .6, fbm(x.P, 40, 4)); c = mix(c, c * .75, d * .6); rb = np.exp(-(np.sin(th) * .09 / .008) ** 2) * (j > 1.4); st = (np.abs(j - .8) < .12); m = (np.hypot(np.sin(th) * .1 / .013, (j - 1.55) / .33) < 1) & (np.cos(th) > .6); m2 = (np.minimum(np.abs(np.sin(th) * .1) / .013, np.abs(j - 1.55) / .33) < .33) & m; c = mix(c, C('#2f7a48'), m2 * 1.); return dict(col=c, rough=.33 + .3 * d, skin=0, h=rb * 1.5e-3)
def P_jikatabi(x, V): y = x.P[:, 1]; o = PT.rubber(x, dict(shoe='#1b1d22', sole='#8a6a48', mud=.7)); b = x.a['b']; k = np.exp(-((np.abs(np.abs(b[:, 0]) - 2.0)) / .02) ** 2) * (x.a['z'] > x.a['z'].max() - .07); o['col'] = o['col'] * (1 - .6 * k)[:, None]; o['h'] = o['h'] - 3e-3 * k; o['rough'] = np.full(x.n, .85); return o

def jockey():
    H = Human(dict(gender=1, age=.58, muscle=.55, weight=.32, height=.3), F('head/head-oval:.5 cheek/{lr}-cheek-inner-decr:.5 cheek/{lr}-cheek-bones-incr:.4 nose/nose-scale-depth-incr:.2 chin/chin-width-decr:.3'), 1.60, lift=.018)
    S = dict(tone='#c08e69', age=.35, spots=0, brow='#1f1815', browk=1.0, seed=91, lip='#9d6456', lipk=.45, lashk=.5, stubble=.15, hair='#171311', hair2='#2e2723', scalp=HR.field('male'))
    s = Suit(H); pn = GM.pants(s, H, end=.397, ease=.0035, grow=1.01, paint=fab('pants', '#e9e7e0', .7, 1.0), lod=(700, 150)); sh = GM.shoes(s, H, up=.40, off=.006, shaft=.012, paint=lambda x, V: dict(PT.rubber(x, dict(shoe='#121114', sole='#1c1614', mud=.25, trim=(.40, '#6b3f26'))), ), lod=(300, 70)); t_ = GM.top(s, H, neck='high', sleeve=2.01, ease=.020, sl_ease=.024, grow=1.05, sl_grow=1.05, gather=[(1.97, .010, .04)], paint=P_silk, lod=(1500, 300)); hv = [PR.lathe(H, [(1.12, 7.66), (1.17, 7.9), (1.15, 8.2), (1.02, 8.5), (.72, 8.74), (.36, 8.86), (.05, 8.89)], paint=P_jhelm, name='helm', lod=(300, 54)), PR.brim(H, y=7.68, out=.42, drop=.13, width=62, r0=1.12, paint=flat('cap2', '#b52a2a', .6), lod=(70, 18))]; gg = PR.lathe(H, [(1.21, 7.95), (1.25, 8.0), (1.25, 8.2), (1.19, 8.26)], paint=lambda x, V: dict(col=np.where((np.cos(x.a['th']) > .45)[:, None], C('#2a3036'), C('#17181b')), rough=np.where(np.cos(x.a['th']) > .45, .08, .7), skin=0), name='goggle', lod=(110, 20), density=.3); hr = shorthair(H, S, .003, (240, 40), 18, L=.018, top=0, lift=.1, dens=.26)
    vs = [dict(), dict(silk='#2457a6', silk2='#f0d23c', cap2='#f0d23c'), dict(silk='#e9e7e0', silk2='#2e8b4f', cap2='#2e8b4f'), dict(silk='#1f1f24', silk2='#e9702a', cap2='#e9702a')]
    return dict(H=H, S=S, parts=flesh(H, S, 2250, 380) + [sh, pn, t_] + hv + [gg] + hr, variants=vs, stoop=.0, blink=.8, alt=F('head/head-square:.6 cheek/{lr}-cheek-volume-incr:.6 nose/nose-width2-incr:.6'))
def P_silk(x, V):
    b = x.a['b']; a, c = C(V.get('silk', '#b52a2a')), C(V.get('silk2', '#f1efe8')); th = np.arctan2(b[:, 0], b[:, 2] - .3); arm = x.a['sa'] > .0; q = th / (2 * np.pi) * 8; w = (b[:, 1] - 1.2) / 1.05; dia = (np.abs(q - np.round(q)) + np.abs(w - np.round(w))) < .36; hoop = (np.floor(x.a['sa'] * 3.2) % 2) > 0; k = np.where(arm, hoop, dia); o = cl(x, mix(np.tile(a, (x.n, 1)), c, k * 1.), .42, 2.4); return seams(x, o)
def P_jhelm(x, V): j, th = x.a['j'], x.a['th']; c = np.tile(C(V.get('cap2', '#b52a2a')), (x.n, 1)); s = np.exp(-(np.sin(th * 4) / .09) ** 2); return dict(col=c * (1 - .25 * s)[:, None] * PT.fold_shade(x), rough=.45, skin=0, h=-8e-4 * s)

ALL = dict(ume=ume, kiyo=kiyo, jiji=jiji, baba=baba, oyaji=oyaji, okami=okami, wakamono=wakamono, musume=musume, police=police, riot=riot, saionji=saionji, worker=worker, jockey=jockey)
