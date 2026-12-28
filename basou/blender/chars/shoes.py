"""靴。CC0 の靴の形(MakeHuman システム素材・Poly Haven rubber_boots)を体に合わせ、底・縫い目の細部は塗りで足す。地下足袋とサンダルは自作。"""
import os, json, numpy as np, geo
from functools import lru_cache
from PIL import Image
from scipy.spatial import cKDTree
from core import Part
from human import BI
from prev import normals, tri
import paint as PT
CC0 = os.environ.get('CC0_DIR', '/tmp/basou_work/cc0')
ss = PT.ss; nz = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)

@lru_cache(None)
def clo(path):
    d = f'{CC0}/mh/{path}'; fn = [f for f in os.listdir(d) if f.endswith('.mhclo')][0]; sc = {}; I, W, O = [], [], []; on = False; obj = None
    for l in open(f'{d}/{fn}', encoding='utf-8', errors='replace'):
        p = l.split()
        if not p or l[0] == '#': continue
        if p[0] in ('x_scale', 'y_scale', 'z_scale'): sc[p[0][0]] = (int(p[1]), int(p[2]), float(p[3])); continue
        if p[0] == 'obj_file': obj = p[1]; continue
        if p[0] == 'verts': on = True; continue
        if p[0] == 'delete_verts': on = False
        if on:
            try: q = [float(x) for x in p]
            except ValueError: continue
            if len(q) == 1: I.append([int(q[0])] * 3); W.append([1, 0, 0]); O.append([0, 0, 0])
            elif len(q) >= 9: I.append([int(x) for x in q[:3]]); W.append(q[3:6]); O.append(q[6:9])
    v, vt, f, fu = [], [], [], []
    for l in open(f'{d}/{obj}'):
        if l.startswith('v '): v.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('vt '): vt.append([float(x) for x in l.split()[1:3]])
        elif l.startswith('f '):
            a = [t.split('/') for t in l.split()[1:]]; i = [int(t[0]) - 1 for t in a]; j = [int(t[1]) - 1 if len(t) > 1 and t[1] else 0 for t in a]
            for k in range(2, len(i), 2): q = [0, k - 1, k, min(k + 1, len(i) - 1)]; f.append([i[x] for x in q]); fu.append([j[x] for x in q])
    return np.array(I), np.array(W), np.array(O), sc, np.array(vt or [[0, 0]]), np.array(f), np.array(fu)
def fit(path, H):
    I, W, O, sc, vt, f, fu = clo(path); k = np.array([abs(H.V[sc[a][0], i] - H.V[sc[a][1], i]) / sc[a][2] for i, a in enumerate('xyz')]); V = (H.V[I] * W[:, :, None]).sum(1) + O * k; return V, f, vt[fu]
@lru_cache(8)
def img(p): return np.asarray(Image.open(p).convert('RGBA'), np.float32) / 255
def tex(p, uv):
    from scipy.ndimage import map_coordinates as mc
    a = img(p); h, w = a.shape[:2]; c = [((1 - uv[:, 1]) % 1) * h - .5, (uv[:, 0] % 1) * w - .5]; return np.stack([mc(a[..., i], c, order=1, mode='wrap') for i in range(3)], 1)
@lru_cache(None)
def phboot():
    d = CC0 + '/ph/rubber_boots'; j = json.load(open(d + '/rubber_boots_1k.gltf')); B = open(d + '/rubber_boots.bin', 'rb').read(); out = []
    def acc(i): a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; n = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)[a['type']]; return np.frombuffer(B, {5126: np.float32, 5123: np.uint16, 5125: np.uint32}[a['componentType']], a['count'] * n, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n)
    for n in j['nodes']:
        if 'mesh' not in n: continue
        p = j['meshes'][n['mesh']]['primitives'][0]; out.append((n.get('name'), acc(p['attributes']['POSITION']).astype(float), acc(p['attributes']['TEXCOORD_0']) * [1, -1] + [0, 1], acc(p['indices']).reshape(-1, 3).astype(int)))
    return out

# ---------- 足に合わせて置く
def _weld(V, t, tol=1e-5):
    k = np.round(V / tol).astype(np.int64); _, i, inv = np.unique(k, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); t2 = inv[t]; ok = (t2[:, 0] != t2[:, 1]) & (t2[:, 1] != t2[:, 2]) & (t2[:, 0] != t2[:, 2]); return V[i], t2[ok], ok
def bodyw(H, V, k=24, sig=.012):
    """体の重みを写す。足首から下は foot/ball、上は calf に滑らかに"""
    if not hasattr(H, '_ft'): u = np.unique(H.group('helper-tights')); u = u[H.V[u, 1] < H.J['calf_l'][1] + .1]; H._ft = (cKDTree(H.V[u]), u)
    T, u = H._ft; d, i = T.query(V, k=k); w = np.exp(-(d - d[:, :1]) / sig); w /= w.sum(1, keepdims=True); W = (H.W[u[i]] * w[..., None]).sum(1); return W / W.sum(1, keepdims=True)
def footframe(H, sd):
    J = H.J; u = np.unique(H.group('helper-tights')); P = H.V[u]; sg = 1 if sd == 'l' else -1; P = P[(P[:, 0] * sg > 0) & (P[:, 1] < J['foot_' + sd][1] + .01)]; f = J['ball_' + sd] - J['foot_' + sd]; f = nz(f * [1, 0, 1]); r = np.cross([0, 1., 0], f); lo = P[P[:, 1] < P[:, 1].min() + .05]; a = lo @ f; b = lo @ r; return dict(f=f, r=r, a0=a.min(), a1=a.max(), b0=b.min(), b1=b.max(), y0=P[:, 1].min(), P=P)
def cornered(name, V, t, W, cuv, paint, lod, attr=None, density=1.):
    """三角形網＋角ごとのUV → 細分割しない Part"""
    f = np.concatenate([t, t[:, 2:]], 1); cu = cuv[:, [0, 1, 2, 2]]; q = np.round(cu.reshape(-1, 2), 6); _, k = np.unique(q, axis=0, return_inverse=True); k = k.reshape(-1, 4)
    def uvf(f2, src, V_, at): o = np.zeros((len(src), 2)); o[f2.ravel()] = cu.reshape(-1, 2); return o, np.zeros(len(src), int)
    p = Part(name, V, f, W, paint, lod, key=k, uv=uvf, sub=False, attr=attr or {}, density=density); return p

def boots(H, paint, lod=(2400, 260), up=.32, slim=.0, wide=1.04, name='boots', density=1., long_=1.02, trimtop=None):
    """ゴム長靴。写真測量由来の形(CC0)を足の長さ・向き・すねの太さに合わせる"""
    B = phboot(); Vs, Ts, Us, Ws, Zs, o = [], [], [], [], [], 0
    for sd, nm in (('l', 'rubber_boots_l'), ('r', 'rubber_boots_r')):
        v, uv, t = [b[1:] for b in B if b[0] == nm][0]; V, t2, ok = _weld(v, t); cu = uv[t][ok]; F = footframe(H, sd); c = V.mean(0); lo = V[V[:, 1] < .1]; L = np.ptp(lo[:, 2]); k = (F['a1'] - F['a0'] + .020) / L * long_; cx = (lo[:, 0].min() + lo[:, 0].max()) / 2; q = V - [cx, 0, lo[:, 2].min()]; h0 = V[:, 1].max(); kw = max(k * wide, (F['b1'] - F['b0'] + .012) / np.ptp(lo[:, 0])); ky = np.where(q[:, 1] < .12, k, 0) ; y = q[:, 1] * k; top = up; y = np.where(y > .12, .12 + (y - .12) * (top - .12) / (h0 * k - .12), y); base = F['y0'] - .016 * k
        P = F['f'][None] * (F['a0'] - .010 + q[:, 2:3] * k) + F['r'][None] * ((F['b0'] + F['b1']) / 2 + q[:, :1] * kw); P[:, 1] = base + y
        # 筒は下腿の軸に沿わせ、体より外へ
        J = H.J; A, K = J['foot_' + sd], J['calf_' + sd]; s = ss(.09, .20, P[:, 1] - base); ax = A + (K - A) * ((P[:, 1] - A[1]) / (K[1] - A[1]))[:, None]; m = (P[:, 1] - base) > .16; cc = P[m].mean(0); axm = A + (K - A) * ((cc[1] - A[1]) / (K[1] - A[1])); rings = np.stack([P[:, 0] - cc[0], P[:, 2] - cc[2]], 1); dst = np.stack([ax[:, 0] + rings[:, 0], ax[:, 2] - .008 + rings[:, 1]], 1); P[:, [0, 2]] = P[:, [0, 2]] * (1 - s[:, None]) + dst * s[:, None]
        u = np.unique(H.group('helper-tights')); b = H.V[u]; b = b[(b[:, 0] * (1 if sd == 'l' else -1) > 0) & (b[:, 1] < up + .06)]; th = np.arctan2(P[:, 0] - ax[:, 0], P[:, 2] - ax[:, 2] + .008); r = np.hypot(P[:, 0] - ax[:, 0], P[:, 2] - ax[:, 2] + .008); axb = A + (K - A) * ((b[:, 1] - A[1]) / (K[1] - A[1]))[:, None]; tb = np.arctan2(b[:, 0] - axb[:, 0], b[:, 2] - axb[:, 2] + .008); rb = np.hypot(b[:, 0] - axb[:, 0], b[:, 2] - axb[:, 2] + .008); T = cKDTree(np.stack([np.sin(tb), np.cos(tb), b[:, 1] * 12], 1)); d, i = T.query(np.stack([np.sin(th), np.cos(th), P[:, 1] * 12], 1), k=4); need = rb[i].max(1) + .010 + slim; r2 = np.maximum(r, need); r2 = r * (1 - s) + r2 * s; g = r2 / (r + 1e-9); inside = np.zeros(len(P)); P[:, 0] = ax[:, 0] + (P[:, 0] - ax[:, 0]) * np.where(s > 0, g, 1); P[:, 2] = ax[:, 2] - .008 + (P[:, 2] - ax[:, 2] + .008) * np.where(s > 0, g, 1)
        # 靴底の縁（ウェルト）: 接地から 24mm までを外へ張り出し、甲との間に段を付ける
        yy = P[:, 1] - base; nn = normals(P, t2) * [1, 0, 1]; hn = np.linalg.norm(nn, axis=1); P[:, [0, 2]] += (nn / (hn[:, None] + 1e-9))[:, [0, 2]] * (.0048 * ss(.30, .70, hn) * ss(.027, .0235, yy))[:, None]
        Vs.append(P); Ts.append(t2 + o); Us.append(cu * [1, 1] + [0, 0] if sd == 'l' else cu + [1.2, 0]); Ws.append(bodyw(H, P)); Zs.append(np.stack([P[:, 1] - base, q[:, 2] / L, q[:, 0] / np.ptp(lo[:, 0])], 1)); o += len(P)
    V, t, cu, W, Z = map(np.concatenate, (Vs, Ts, Us, Ws, Zs)); cu0 = cu.copy(); cu0[..., 0] -= np.where(cu[..., :1].max(1) > 1.1, 1.2, 0) if cu0.ndim == 3 else 0
    # 筒の内張りは口元だけ残す（すねに合わせて広げると外皮と重なってちらつく）
    ct = V[t].mean(1); fn = np.cross(V[t[:, 1]] - V[t[:, 0]], V[t[:, 2]] - V[t[:, 0]]); hy_ = Z[:, 0][t].mean(1); inn = np.zeros(len(t), bool)
    for sd in 'lr': A, K = H.J['foot_' + sd], H.J['calf_' + sd]; m = (ct[:, 0] > 0) == (A[0] > 0); q = A + (K - A) * ((ct[:, 1] - A[1]) / (K[1] - A[1]))[:, None]; inn |= m & (((ct - q) * [1, 0, 1] * fn).sum(1) < 0) & (np.abs(fn[:, 1]) < .7 * np.linalg.norm(fn, axis=1))
    kp = ~(inn & (hy_ > .15) & (hy_ < Z[:, 0].max() - .022)); t, cu, cu0 = t[kp], cu[kp], cu0[kp]
    e = np.linalg.norm(V[t[:, 1]] - V[t[:, 0]], axis=1).sum() / np.linalg.norm(cu[:, 1] - cu[:, 0], axis=1).sum()   # UV→実寸
    p = cornered(name, V, t, W, cu * e, paint, lod, attr=dict(hy=Z[:, 0], hz=Z[:, 1], hx=Z[:, 2]), density=density)
    a = np.zeros((len(p.V), 2)); f3 = p.f[:, :3]; a[f3.ravel()] = cu0.reshape(-1, 2); p.at['pu'], p.at['pv'] = a[:, 0], a[:, 1]; p.hat['pu'], p.hat['pv'] = a[:, 0], a[:, 1]; p.edge = False; return p

def P_boot(col='#20242b', sole='#8b8570', mud=.5, gloss=.30, key='shoe', tex_='rubber_boots_dirty', toe=None):
    d = CC0 + '/ph/rubber_boots/textures/'
    def f(x, V):
        uv = np.stack([x.a['pu'], x.a['pv']], 1); t = tex(d + tex_ + '_diff_1k.jpg', uv); c0 = tex(d + 'rubber_boots_diff_1k.jpg', uv); r = tex(d + tex_ + '_arm_1k.jpg', uv)[:, 1]; up = ss(.02, .07, c0[:, 1] - c0[:, 0]); hy = x.a['hy']; up = np.maximum(up, ss(.10, .13, hy) * (hy < hy.max() * .955)); wl = ss(.0232, .0246, hy); up = np.where(hy < .045, wl, up); g = PT.C(V.get(key, col)); s = PT.C(V.get('sole', sole)); dirt = np.clip(1 - up, 0, 1) * 0 + ss(.05, .16, t[:, 0] - t[:, 1] + .10 * (1 - up)) * mud; c = PT.mix(np.tile(s, (x.n, 1)) * (.75 + .5 * PT.fbm(x.P, 60, 3))[:, None], g * (1 + .07 * PT.fbm(x.P, 25, 3))[:, None], up); ao = np.clip(x.ao, .12, 1) ** .7
        k = ss(.09, .0, hy + .04 * PT.fbm(x.P, 28, 4, 5)) * mud; c = PT.mix(c, PT.C('#8a7657') * (1 + .15 * PT.fbm(x.P, 120, 3))[:, None], np.clip(k * .75, 0, .85)); sc = ss(.45, .7, PT.fbm(x.P * [1, .4, 1], 110, 3, 9)) * .18 * up; c = PT.mix(c, c * .6 + .25, sc)
        # 足首の屈曲じわ・筒口の補強・土踏まずの縁
        b = np.exp(-((hy - .115) / .028) ** 2); w = PT.ridge(np.stack([x.a['hx'] * .25, hy], 1), (5, 34), 3) * b * up; h = 2.2e-3 * w + 1.6e-3 * ss(.965, .97, hy / hy.max()) - 1.2e-3 * np.exp(-((hy - .036) / .0025) ** 2)
        side = 1 - wl; q = np.where(np.abs(x.N[:, 0]) > np.abs(x.N[:, 2]), x.P[:, 2], x.P[:, 0]); rib = np.cos(q * 2 * np.pi / .0062) * ss(.004, .006, hy) * ss(.017, .015, hy) * ss(.5, .2, np.abs(x.N[:, 1])); h = h * wl + side * 5e-4 * rib - 1.1e-3 * np.exp(-((hy - .0238) / .0011) ** 2) - 6e-4 * side * np.exp(-((hy - .0195) / .0009) ** 2); c = c * (1 - .38 * np.exp(-((hy - .0242) / .0016) ** 2) - .14 * side * np.clip(-rib, 0, 1))[:, None]
        return dict(col=c * ao[:, None], rough=np.clip(gloss + .10 * PT.fbm(x.P, 40, 3) + .5 * k + .25 * (1 - up), .15, .95), skin=0, h=h)
    return f

def shoe(H, kind, paint, lod=(1500, 200), sock=True, name='shoes', density=1., wide=1.0, wtop=None):
    """MakeHuman システム素材の靴 shoes0x（CC0）。靴下の筒つき"""
    V, f, cu = fit('sys/clothes/shoes0%d' % kind, H); 
    k = np.round(cu.reshape(-1, 2), 6); _, k = np.unique(k, axis=0, return_inverse=True); k = k.reshape(-1, 4); lb = np.where(V[f].mean(1)[:, 0] > 0, 0, 1); k = k * 2 + lb[:, None]; nc, l = geo.components(len(V), f); hi = np.zeros(nc); np.maximum.at(hi, l, V[:, 1]); lo = np.full(nc, 9.); np.minimum.at(lo, l, V[:, 1]); issock = (lo[l] > V[:, 1].min() + .03).astype(float); V = V.copy()
    for sd in (-1, 1):   # 靴の中に隠れる靴下は細くする（土踏まずから白く突き出すのを防ぐ）
        m = (issock > 0) & (V[:, 0] * sd > 0); y = V[m, 1] - V[:, 1].min(); w = ss(.098, .075, y)[:, None]; ce = V[m].mean(0) * [1, 0, 1]; q = V[m]; V[m] = q + ((ce - q * [1, 0, 1]) * [.45, 0, .22]) * w
    e = np.linalg.norm(V[f[:, 1]] - V[f[:, 0]], axis=1).sum() / np.linalg.norm(cu[:, 1] - cu[:, 0], axis=1).sum()
    def uvf(f2, src, V_, at): o = np.zeros((len(src), 2)); o[f2.ravel()] = (cu * e + np.where(lb[:, None, None] > 0, [1.5, 0.], [0., 0.])).reshape(-1, 2); return o, np.zeros(len(src), int)
    p = Part(name, V, f, bodyw(H, V), paint, lod, key=k, uv=uvf, cc=True, attr=dict(sock=issock, hy=V[:, 1] - V[:, 1].min()), density=density); a = np.zeros((len(p.V), 2)); a[p.f.ravel()] = cu.reshape(-1, 2)
    for i, n in enumerate(('pu', 'pv')): p.at[n] = a[:, i]; p.hat[n] = p.M2 @ a[:, i]
    p.kind = kind; return p
def P_shoe(kind, col=None, sole=None, sock='#d9d6cc', mud=.15, gloss=.45, key='shoe', sat=1.):
    """元の写真の明暗(縫い目・ひも・継ぎ目)だけ使い、色は自前"""
    fp = f'{CC0}/mh/sys/clothes/shoes0{kind}/shoes0{kind}_diffuse.png'
    def f(x, V):
        uv = np.stack([x.a['pu'], x.a['pv']], 1); t = tex(fp, uv); l = t @ [.35, .5, .15]; a = img(fp)[..., :3] @ np.array([.35, .5, .15]); sk = ss(.3, .7, x.a['sock']); hy = x.a['hy']; md = max(np.median(l[sk < .5]), .04); g = PT.C(V.get(key, col or '#2a2a2c')); r = np.clip(l / md, .25, 2.2); c = g * (r ** (.75 - .45 * ss(.35, .75, g.mean())))[:, None]; c = np.clip(c + np.clip(l - md * 1.8, 0, 1)[:, None] * .5 * (g.mean() < .5), 0, 1)
        if sole: s = ss(.024, .019, hy); c = PT.mix(c, PT.C(V.get('sole', sole)) * (.8 + .25 * r)[:, None], s)
        c = PT.mix(c, PT.C(V.get('sock', sock)) * (.55 + .5 * np.clip(l / max(np.median(l[sk > .5]) if (sk > .5).any() else 1, .1), .3, 1.4))[:, None], sk); m = ss(.05, .0, hy + .02 * PT.fbm(x.P, 40, 3, 5)) * mud; c = PT.mix(c, PT.C('#85745a'), m); return dict(col=c * (np.clip(x.ao, .15, 1) ** .7)[:, None], rough=np.clip(gloss + .4 * sk + .4 * m + .08 * PT.fbm(x.P, 60, 2), .1, .95), skin=0, h=np.clip(l - md, -.3, .3) * 2.2e-3 * (1 - sk) + sk * 6e-4 * np.sin(x.uv[:, 0] * 2200))
    return f

def sock(H, paint, top=.12, name='socks', lod=(700, 90), th=.0025, split=False):
    """靴下・足袋の足。全身タイツの足先を使う"""
    f = H.group('helper-tights'); y = H.V[f][..., 1].mean(1); f = f[y < H.J['foot_l'][1] + top]; f, u, (V, W) = geo.compact(f, H.V, H.W); M, f1 = geo.subdiv(len(V), f, True); V, W = M @ V, M @ W; N = normals(V, tri(f1)); V = V + N * th; W = W / W.sum(1, keepdims=True); hy = V[:, 1] - V[:, 1].min()
    def key(V_, ff, at): c = V_[ff].mean(1); nn = normals(V_, tri(ff))[ff].mean(1); return np.where(c[:, 0] > 0, 0, 2) + (nn[:, 1] < -.5) * (c[:, 1] < V_[:, 1].min() + .035)
    p = Part(name, V, f1, W, paint, lod, key=key, cc=True, attr=dict(hy=hy), density=.5); p.edge = True; p.cull = True; return p
def _outline(H, sd, n=48):
    """足の裏の輪郭（足の座標 a=前後, b=左右）"""
    F = footframe(H, sd); P = F['P']; P = P[P[:, 1] < F['y0'] + .05]; a, b = P @ F['f'], P @ F['r']; c = np.array([(a.min() + a.max()) / 2, (b.min() + b.max()) / 2]); th = np.linspace(0, 2 * np.pi, n, endpoint=False); q = np.stack([a, b], 1) - c; r = np.array([(q @ [np.cos(t), np.sin(t)]).max() for t in th]); d = np.stack([np.cos(th), np.sin(th)], 1); L = np.stack([np.interp(th, th, r)], 1) * d
    # 支持関数→凸な輪郭
    pts = []
    for i in range(n): t0, t1 = th[i], th[(i + 1) % n]; A = np.array([[np.cos(t0), np.sin(t0)], [np.cos(t1), np.sin(t1)]]); pts.append(np.linalg.solve(A, [r[i], r[(i + 1) % n]]))
    return F, c, np.array(pts)
def sandals(H, pband, psole, up_h=0., hgt=.024, sockp=None, lod=(820, 60)):
    """つっかけ: 小判形の底 + 甲の幅広バンド。中に靴下の足"""
    parts = [sock(H, sockp or P_sock('#b9a893'), .10)]; Vs, Fs, Ws, As, o = [], [], [], [], 0; Vb, Fb, Wb, Ub, ob = [], [], [], [], 0; Lb = []
    for sd in 'lr':
        F, c, q = _outline(H, sd); q = q * [1.03, 1.10]; n = len(q); f, r = F['f'], F['r']; sg = 1 if sd == 'l' else -1; y0 = F['y0'] - .003; rows = []
        P = lambda k, y: (c + q * k)[:, :1] * f + (c + q * k)[:, 1:] * r + np.outer(y, [0, 1., 0])
        z = q[:, 0]; heel = ss(.0, -.05, z) * .010; one = np.ones(n); prof = [(.0, -.001), (.60, -.001), (.93, .001), (1.0, .0045), (1.022, .002), (1.022, -.006), (.995, -.008), (1.0, -.012), (1.0, -hgt), (.96, -hgt - .002), (.55, -hgt - .002), (.0, -hgt - .002)]
        for k, y in prof: rows.append(P(max(k, .02), y0 + y * one - (heel if y < -.010 else 0) + .0 * z))
        V = np.concatenate(rows); K = len(prof); I = np.arange(n); fa = np.concatenate([np.stack([j * n + I, j * n + (I + 1) % n, (j + 1) * n + (I + 1) % n, (j + 1) * n + I], 1) for j in range(K - 1)]); fn = np.cross(V[fa[:, 2]] - V[fa[:, 0]], V[fa[:, 3]] - V[fa[:, 1]])
        if fn[n:2 * n, 1].sum() < 0: fa = fa[:, ::-1]
        lam = ss(.02, .05, V @ f - F['a0'] - (F['a1'] - F['a0']) * .55); W = np.zeros((len(V), len(BI))); W[:, BI['foot_' + sd]] = 1 - lam; W[:, BI['ball_' + sd]] = lam; Vs.append(V); Fs.append(fa + o); Ws.append(W); As.append(np.repeat(np.arange(K), n).astype(float)); o += len(V)
        # 甲のバンド: 足の断面の外を回る
        S_ = parts[0]; X = S_.hiw; X = X[X[:, 0] * sg > 0]; L = F['a1'] - F['a0']; m = 17; na = 8; G = np.zeros((na, m, 3)); xa, xb = X @ f, X @ r
        for i in range(na):
            a = F['a0'] + L * (.50 + .34 * i / (na - 1)); s = np.abs(xa - a) < .012; cb = (xb[s].min() + xb[s].max()) / 2; hb = (xb[s].max() - xb[s].min()) / 2; pt = np.stack([xb[s] - cb, X[s, 1] - y0], 1)
            for j, t in enumerate(np.linspace(0, np.pi, m)):
                d = np.array([np.cos(t), np.sin(t)]); sup = (pt @ d).max(); ang = np.arctan2(pt[:, 1], pt[:, 0]); rr = np.hypot(*pt.T); w = np.exp(-(np.angle(np.exp(1j * (ang - t))) / .15) ** 2); R = max((rr * (w > .4)).max(), .004); e = d * (R + .0045); e[1] = max(e[1], -.002) if 0 < j < m - 1 else -.006; G[i, j] = a * f + (cb + e[0] * (1.02 if j in (0, m - 1) else 1)) * r + np.array([0, y0 + e[1], 0])
        for _ in range(2): G[:, 1:-1] = G[:, 1:-1] * .5 + (G[:, 2:] + G[:, :-2]) * .25
        G[1:-1] = G[1:-1] * .5 + (G[2:] + G[:-2]) * .25; Vg = G.reshape(-1, 3); fg = np.array([[i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j] for i in range(na - 1) for j in range(m - 1)]); fn = np.cross(Vg[fg[:, 2]] - Vg[fg[:, 0]], Vg[fg[:, 3]] - Vg[fg[:, 1]]); ce = X.mean(0)
        if (fn * (Vg[fg].mean(1) - np.array([ce[0], y0, ce[2]]) )).sum() < 0: fg = fg[:, ::-1]
        Nn = normals(Vg, tri(fg)); inn = Vg - Nn * .0032; k = len(Vg); rim = [j for j in range(m)] + [(i + 1) * m - 1 for i in range(1, na)] + [(na - 1) * m + j for j in range(m - 2, -1, -1)] + [i * m for i in range(na - 2, 0, -1)]; rim = np.array(rim); rf = np.stack([rim, np.roll(rim, -1), np.roll(rim, -1) + k, rim + k], 1); fq = np.concatenate([fg, rf]); VV = np.concatenate([Vg, inn]); lam = ss(.02, .05, VV @ f - F['a0'] - L * .55); W = np.zeros((len(VV), len(BI))); W[:, BI['foot_' + sd]] = 1 - lam * .8; W[:, BI['ball_' + sd]] = lam * .8; uu = np.stack(np.meshgrid(np.linspace(0, .16, m), np.linspace(0, L * .34, na)), -1).reshape(-1, 2); Vb.append(VV); Fb.append(fq + ob); Wb.append(W); Ub.append(np.concatenate([uu, uu]) + [0 if sd == 'l' else .2, 0]); Lb.append(np.r_[np.zeros(k), np.ones(k)]); ob += len(VV)
    V, f, W, A = map(np.concatenate, (Vs, Fs, Ws, As)); fg = np.where(A[f].max(1) <= 3, 0, np.where(A[f].min(1) >= 8, 2, 1)); lr = (V[f].mean(1)[:, 0] < 0).astype(int); nn = 48; ix = np.arange(len(V)) % nn; g = ix[f]; wr = (np.ptp(g, 1) > nn // 2)[:, None] * (g < nn // 2); key = (fg * 2 + lr)[:, None] * 2 + wr * (fg == 1)[:, None]; per = np.zeros(len(V)); hv_ = np.zeros(len(V))
    for q in range(0, len(V), nn * 12):
        R = V[q + 6 * nn:q + 7 * nn]; d_ = np.linalg.norm(np.roll(R, -1, 0) - R, axis=1); per[q:q + nn * 12] = np.tile(np.r_[0, np.cumsum(d_)[:-1]], 12); hv_[q:q + nn * 12] = d_.sum()
    prow = np.array([0, 0, 0, .0, .006, .014, .019, .023, .036, .040, .05, .06]); fr_ = [footframe(H, s_) for s_ in 'lr']
    def suv(f2, src, V_, at): k = np.zeros(len(src), int); k[f2.ravel()] = np.asarray(key).ravel(); gr = k // 4; lr_ = k // 2 % 2; w_ = k % 2; pl = np.stack([np.where(lr_ == 0, V_[src] @ fr_[0]['r'], V_[src] @ fr_[1]['r']), np.where(lr_ == 0, V_[src] @ fr_[0]['f'], V_[src] @ fr_[1]['f'])], 1); sd_ = np.stack([per[src] + w_ * hv_[src], prow[at['row'][src].astype(int)]], 1); return np.where((gr == 1)[:, None], sd_, pl), gr * 2 + lr_
    ps = Part('shoes', V, f, W, psole, lod, key=key, uv=suv, attr=dict(row=A, hy=V[:, 1] - V[:, 1].min()), density=.6); ps.edge = True
    V, f, W, U = map(np.concatenate, (Vb, Fb, Wb, Ub)); pb = Part('band', V, f, W, pband, (520, 50), uv=lambda f_, src, V_, at: (np.stack([at['bu'], at['bv']], 1)[src], np.zeros(len(src), int)), density=1., attr=dict(lip=np.concatenate(Lb), bu=U[:, 0], bv=U[:, 1])); pb.edge = True; return parts + [ps, pb]
def P_sock(col, key='sock'):
    def f(x, V): import wear; o = wear.cloth(x, V.get(key, col), 'jersey', .9, crease=.5); r = np.sin(x.uv[:, 0] * 1400); o['h'] = o['h'] + 1.2e-4 * r; return o
    return f
def P_band(col, key='shoe', rough=.42):
    """合皮の甲バンド: 縁の折り返しとステッチ、甲の屈曲じわ"""
    def f(x, V): ed = getattr(x, 'ed', np.ones(x.n)); g = PT.C(V.get(key, col)); w = PT.ridge(x.uv, (18, 60), 3); s = np.exp(-((ed - .005) / .0008) ** 2) * (np.sin((x.uv[:, 0] + x.uv[:, 1]) * 1900) > -.4); e = np.exp(-(ed / .0018) ** 2); c = np.tile(g, (x.n, 1)) * (1 + .10 * PT.fbm(x.P, 50, 3))[:, None] * (1 - .25 * s + .15 * e)[:, None] * (.35 + .65 * np.clip(x.ao, 0, 1) ** .7)[:, None]; return dict(col=c, rough=np.clip(rough + .1 * PT.fbm(x.P, 60, 3) + .08 * w, .2, .9), skin=0, h=-6e-4 * s + 5e-4 * w + 6e-4 * PT.ss(.007, .004, ed))
    return f
